"""Can one closed-form edit learn what the experience labels say? A bounded hypothesis test.

The labels are near-deterministic in the situation group: a group-majority table built on
days < 218 scores 0.76 balanced on the frozen untouched set (days 219-227), while every
Survival version scores ~0.35-0.45. Two explanations, tested here one variable at a time:

  H1 (the regime): each hourly write is too narrow and gentle (2 answers, ~20 rows each,
      strong holds, small doses), so the layer moves slowly. Then ONE edit taught on every
      answer's own rows at once, same layer, same 256 columns, same solver and KL guard,
      should score well above the versions on the frozen set.
  H2 (the mechanism): the edit (256 columns of one down_proj, answer-position targets)
      cannot express the table from these prompts. Then that edit stays near the versions.
  --cols 1024 tests a wider edit (step 4, room to grow) as a separate, labelled condition.

Teaching rows: own experience rows from the experiment's start to --last (217), PER rows per
answer spread over time; every 4th row is held out for choosing the setting (validation).
The frozen set (cumulative_eval.py's manifest) is only scored, never used to choose.

    python capacity_probe.py [--last 217] [--per 40] [--cols 256] [--base unedited|live] [--tag name]
"""
import collections
import json
import os
import sys
import time

if "--layer" not in sys.argv:
    sys.argv += ["--layer", "survival"]
sys.path.insert(0, os.path.dirname(__file__))
import nightly_write as nw  # noqa: E402
import steer_trial as st  # noqa: E402
import decision_write as dw  # noqa: E402
import cumulative_eval as ce  # noqa: E402
import torch  # noqa: E402

arg = nw.arg
LAST = int(arg("last", 217))
PER = int(arg("per", 40))
K = int(arg("cols", 256))
BASE = arg("base", "unedited")
TAG = arg("tag", time.strftime("%Y%m%d-%H%M"))
MANIFEST = arg("manifest", os.path.join(ce.EVAL, "survival-eval-218-227.json"))
SETTINGS = [(10.0, 1.0), (10.0, 2.0), (10.0, 4.0), (1.0, 1.0), (1.0, 2.0), (10.0, 8.0)]
KL_MAX = 0.03  # the write's own guard on plain-English drift


def main():
    t0 = time.time()
    mark = json.load(open(nw.EXP_MARK, encoding="utf8"))
    rows = [r for r in nw.load_rows() if nw.own(r) and mark["fromMcDay"] < r["mcDay"] <= LAST]
    man = json.load(open(MANIFEST, encoding="utf8"))
    byid = {r["id"]: r for r in nw.load_rows()}
    frozen = [nw.as_case(byid[i], "eval") for i in man["ids"]]
    assert max(r["mcDay"] for r in rows) < min(c["mcDay"] for c in frozen), "teaching days overlap the frozen set"
    by = nw.by_class([nw.as_case(r, "train") for r in sorted(rows, key=lambda r: r["ts"])])
    teach, valid = [], []
    for c, xs in sorted(by.items()):
        if len(xs) < nw.MIN_CLASS:
            continue
        v = [x for i, x in enumerate(xs) if i % 4 == 3]
        t = [x for i, x in enumerate(xs) if i % 4 != 3]
        teach += nw.spread(t, PER)
        valid += nw.spread(v, 30)
    for c in teach:
        c["teacher"] = {k: (0.85 if k == c["right"] else 0.15 / (len(c["keys"]) - 1)) for k in c["keys"]}
    answers = sorted(a for a, n in collections.Counter(c["right"] for c in frozen).items() if n >= ce.MIN_ANSWER)
    flab = [c["right"] for c in frozen]
    print(f"[probe] teach {dict(collections.Counter(c['right'] for c in teach))}, valid {len(valid)}, frozen {len(frozen)} "
          f"(days {man['fromDay']}-{man['toDay']}), base {BASE}, cols {K}", flush=True)

    st.load()
    layer = st.model.config.num_hidden_layers - 2
    base_plain = dw.plain_logprobs()
    base_parts = []
    if BASE == "live":
        cur = json.load(open(os.path.join(nw.PATCHES, "survival-current.json"), encoding="utf8"))
        base_parts = ce.parts_of(os.path.join(nw.PATCHES, cur["file"]))
    out = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "tag": TAG, "last": LAST, "per": PER, "cols": K, "base": BASE,
           "manifestSha": man["sha"], "teach": dict(collections.Counter(c["right"] for c in teach)), "valid": len(valid),
           "answers": answers, "settings": []}
    with (dw.MultiWrite(base_parts) if base_parts else nw.Nothing()):
        v0 = nw.leaning(nw.score(valid))
        f0 = [r["ok"] for r in nw.score(frozen)]
        out["baseValid"], out["baseFrozen"] = v0, round(ce.balanced_of(f0, flab, answers)[0], 3)
        print(f"[probe] base: validation {v0['balanced']} p {v0['p']}; frozen {out['baseFrozen']}", flush=True)
        examples = [(c, o) for c in teach for o in st.orders(c)]
        t = time.time()
        T = nw.targets(layer, examples)
        print(f"[probe] targets for {len(examples)} examples in {time.time() - t:.0f}s", flush=True)
        ans = torch.stack([r["key"] for r in T["rows"]]).abs().mean(0)
        rest = torch.cat([torch.cat([r["protect"] for r in T["rows"]]).float(), T["plain"].float()]).abs().mean(0)
        cols = (ans / (rest + 1e-3)).topk(K).indices.sort().values.tolist()
        solved = {}
        results = {"base": f0}
        for lam, dose in SETTINGS:
            if lam not in solved:
                solved[lam] = dw.solve(T, cols, lam)
            with dw.Write(layer, cols, dose * solved[lam]):
                kl = dw.plain_kl(base_plain)
                if kl > KL_MAX:
                    out["settings"].append({"lam": lam, "dose": dose, "plainKL": round(kl, 4), "refused": True})
                    print(f"[probe] lam {lam} dose {dose}: plain KL {kl:.4f} (over the guard)", flush=True)
                    continue
                v = nw.leaning(nw.score(valid))
                f = [r["ok"] for r in nw.score(frozen)]
            name = f"lam {lam:g} dose {dose:g}"
            results[name] = f
            b, accs = ce.balanced_of(f, flab, answers)
            out["settings"].append({"lam": lam, "dose": dose, "plainKL": round(kl, 4), "valid": v, "frozen": round(b, 3),
                                    "frozenByAnswer": {a: round(x, 3) for a, x in accs.items()}})
            print(f"[probe] {name}: plain KL {kl:.4f}, validation {v['balanced']} p {v['p']}, frozen {b:.3f} "
                  f"{({a: round(x, 2) for a, x in accs.items()})}", flush=True)
    ok = [s for s in out["settings"] if not s.get("refused")]
    if ok:
        best = max(ok, key=lambda s: (s["valid"]["balanced"], s["valid"]["p"]))
        out["chosenOnValidation"] = {k: best[k] for k in ("lam", "dose", "frozen")}
        stats = ce.bootstrap({k: v for k, v in results.items()}, flab, [(c["mcDay"], c.get("group")) for c in frozen], answers, ref="base")
        out["vsBase"] = stats
        name = f"lam {best['lam']:g} dose {best['dose']:g}"
        print(f"[probe] chosen on validation: {name}: frozen {best['frozen']} vs base {out['baseFrozen']} "
              f"(diff {stats[name]['diffFromRef']:+.3f}, 95% {stats[name]['diffCi']})", flush=True)
    out["minutes"] = round((time.time() - t0) / 60, 1)
    path = os.path.join(ce.EVAL, f"survival-probe-{TAG}.json")
    with open(path, "w", encoding="utf8") as f:
        json.dump(out, f, indent=1)
    print(f"[probe] saved {path} in {out['minutes']} min", flush=True)


if __name__ == "__main__":
    main()
