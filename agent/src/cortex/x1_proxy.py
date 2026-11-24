"""Sandbox-only model proxy for the specialist experiment X1-S (docs/whole-agent-mission-progress.md, 08:38 UTC 11-24).

    python x1_proxy.py --port 3011 --upstream http://127.0.0.1:3010 --v5 <gather-v5.pt> --a3 <gather-a3.pt>
                       --selector <selector-c.json> --log <usage.jsonl>

The sandbox agent (CORTEX_PORT=3011) talks to this process instead of the live service. Requests for the views
"x1safe" (SAFE = v5 alone) and "x1sel" (the frozen learned selector over SAFE and GATHER = G-a3) are answered here
with the same read-out the specialists were scored with (steer_trial.score_case: the live prompt, 2 shuffled orders);
every other request (Survival/Make shadow, /health, /reload) is forwarded unchanged to the live service. Loads its
own Qwen3-1.7B copy (4-bit); never touches the live service's weights or code. Nothing is trained.
"""
import os, sys, json, time, hashlib, threading, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "..", "..", "analysis", "whole-agent"))


def arg(n, d=None):
    return sys.argv[sys.argv.index(f"--{n}") + 1] if f"--{n}" in sys.argv else d


os.environ.setdefault("STEER_MODEL", "Qwen/Qwen3-1.7B")
import torch  # noqa: E402
import steer_trial as st  # noqa: E402
import adapter as ad  # noqa: E402
import numpy as np  # noqa: E402

PORT = int(arg("port", 3011))
UP = arg("upstream", "http://127.0.0.1:3010")
SEL = json.load(open(arg("selector")))
sys.argv += ["--conf"] if SEL.get("conf") else []
import x1_select as xs  # noqa: E402  (feature code shared with the offline selector)
xs.CONF = bool(SEL.get("conf"))
LOG = arg("log")
VIEWS = {"x1safe", "x1sel"}

st.load()
model = st.model
for p in model.parameters():
    p.requires_grad_(False)
pt = torch.load(arg("v5"), map_location="cpu")
for part in pt["parts"]:
    ci = torch.tensor(part["cols"], device="cuda")
    dW = part["dW"].half().cuda()
    model.model.layers[part["layer"]].mlp.down_proj.register_forward_hook(lambda m, inp, out, ci=ci, dW=dW: out + inp[0][..., ci] @ dW.T)
A = ad.load(model, arg("a3"), name="gather")
model.eval()
lock = threading.Lock()
cache = {}


def keys_of(acts):
    return ["nothing" if a.startswith("nothing") else f"a{i}" for i, a in enumerate(acts)]


def both(req):
    """SAFE and GATHER per-act probabilities for this question (order-independent; cached per question)."""
    acts = sorted(req["acts"])
    qid = hashlib.md5(json.dumps([req.get("situation"), acts, req.get("memories")]).encode()).hexdigest()
    if qid in cache:
        return qid, cache[qid]
    case = {"id": qid, "job": req.get("job", ""), "situation": req.get("situation", ""), "memories": req.get("memories") or [],
            "acts": acts, "keys": keys_of(acts), "right": "nothing", "set": "live"}
    out = {}
    with lock, torch.no_grad():
        for name, on in (("safe", False), ("gather", True)):
            A.enabled = on
            r = st.score_case(case)
            out[name] = {"probs": r["probs"], "pick": r["pick"], "ok": False}
    by_text = {k: a for k, a in zip(case["keys"], acts)}
    res = {"byText": {n: {by_text[k]: v for k, v in out[n]["probs"].items()} for n in out}, "raw": out}
    if len(cache) > 2000:
        cache.clear()
    cache[qid] = res
    return qid, res


def choose(req):
    t0 = time.time()
    qid, res = both(req)
    view = req.get("view")
    use = "safe"
    pG = None
    if view == "x1sel":
        row = {**res["raw"], "situation": req.get("situation", "")}
        pG = float(xs.choose_gather_prob([row], SEL)[0])
        use = "gather" if pG > 0.5 else "safe"
    probs = [res["byText"][use].get(a, 0.0) for a in req["acts"]]
    pick = max(range(len(probs)), key=lambda i: probs[i])
    if LOG:
        with open(LOG, "a", encoding="utf8") as f:
            f.write(json.dumps({"ts": time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime()), "q": qid, "view": view, "use": use, "pGatherSel": pG,
                                "pNothing": {n: res["raw"][n]["probs"].get("nothing") for n in ("safe", "gather")}}) + "\n")
    return {"probs": [round(p, 4) for p in probs], "pick": pick, "p": round(probs[pick], 4), "ms": int((time.time() - t0) * 1000),
            "model": "Qwen/Qwen3-1.7B", "patch": f"{view}:{use}", "view": view}


def forward(method, path, body=None):
    r = urllib.request.Request(UP + path, data=body, method=method, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=30) as resp:
        return resp.status, resp.read()


class Handler(BaseHTTPRequestHandler):
    def _raw(self, code, body):
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        try:
            self._raw(*forward("GET", self.path))
        except Exception as err:
            self._raw(502, json.dumps({"error": str(err)}).encode())

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}"
        try:
            req = json.loads(body)
            if self.path == "/choose" and req.get("view") in VIEWS:
                return self._raw(200, json.dumps(choose(req)).encode())
            if self.path == "/reload":
                return self._raw(403, json.dumps({"error": "the proxy never reloads the live service"}).encode())
            self._raw(*forward("POST", self.path, body))
        except Exception as err:
            self._raw(500, json.dumps({"error": str(err)}).encode())

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"[x1proxy] serving x1safe/x1sel on http://127.0.0.1:{PORT}, forwarding the rest to {UP}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
