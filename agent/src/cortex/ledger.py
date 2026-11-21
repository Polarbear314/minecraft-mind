"""The evidence ledger (2026-11-21): one row per weight write of a layer, for the paper.

Rebuilt from every write's own report (logs/layers/patches/runs/<layer>-<time>.json, kept by
nightly_write.py, never overwritten), so it also covers the writes made before it existed.
Only the writes of the current experiment count (brain-map.json nature.experiment, the
<layer>-experience.json marker), and dry runs never do.

Each row: when, which version, passed or refused and why, the targets and their held-out score
before and after, all answers' held-out score (unedited, live, with the new part), what the
layer that serves afterwards scores on the held-out days (its agreement with what worked: the
handover bar is 0.7), the fixed tests before and after, the plain-English drift, the teacher's
share, and the baselines (random, shuffled, no-hold, teacher-only edits; see nightly_write.py).

Written to:
  logs/layers/write/<layer>-ledger.jsonl                  the rows
  <vault>/Lab/<Layer> Evidence Ledger.md (+ .svg chart)   for reading in Obsidian (MindBot never reads Lab/)

  python agent/src/cortex/ledger.py --layer survival      (rebuild by hand)
"""
import glob
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[sys.argv.index("--root") + 1]) if "--root" in sys.argv else os.path.abspath(os.path.join(HERE, "..", "..", ".."))
WRITE = os.path.join(ROOT, "logs", "layers", "write")
RUNS = os.path.join(ROOT, "logs", "layers", "patches", "runs")
HANDOVER = 0.7


def vault_path():
    v = os.environ.get("VAULT_PATH")
    if v:
        return v
    try:
        with open(os.path.join(ROOT, "agent", ".env"), encoding="utf8") as f:
            for line in f:
                if line.startswith("VAULT_PATH="):
                    return line.split("=", 1)[1].strip().strip('"')
    except Exception:
        pass
    return None


def experiment(layer):
    try:
        with open(os.path.join(WRITE, f"{layer}-experience.json"), encoding="utf8") as f:
            m = json.load(f)
        return m.get("experiment"), m.get("from")
    except Exception:
        return None, None


def bal(x):
    return (x or {}).get("balanced")


def row_of(r, when):
    """One ledger row from a write's report."""
    only = r.get("only")
    targets = only.get("answers") if isinstance(only, dict) else only
    live, unedited, edited = bal(r.get("heldLive")), bal(r.get("heldUnedited")), bal(r.get("heldEdited"))
    was = live if live is not None else unedited
    rb = r.get("rollback") or {}
    if rb.get("done"):  # set back before the write: what serves now, if this write did not pass
        was = (rb.get("scores") or {}).get("unedited" if rb.get("to") == "unedited" else f"v{rb.get('to')}", was)
    served = edited if r.get("passed") else was
    tests = r.get("tests") or {}
    chosen = r.get("chosen") or {}
    return {
        "ts": when, "run": r.get("run"), "method": r.get("method") or "v1", "version": r.get("version"), "passed": bool(r.get("passed")),
        "liveBefore": r.get("liveVersion"), "reason": r.get("reason") or r.get("skipped"),
        "targets": targets, "targetsBefore": only.get("before") if isinstance(only, dict) else None,
        "targetsAfter": only.get("after") if isinstance(only, dict) else None,
        "heldDays": r.get("heldDays"), "heldN": (r.get("heldEdited") or r.get("heldLive") or r.get("heldUnedited") or {}).get("n"),
        "heldUnedited": unedited, "heldLive": live, "heldEdited": edited,
        "served": served, "handover": HANDOVER,
        "testsBefore": (tests.get("before") or {}).get("mean"), "testsAfter": (tests.get("after") or {}).get("mean"),
        "plainKL": r.get("plainKL"), "teacherShare": r.get("teacherShare"),
        "setting": f"{chosen.get('sample')} lam {chosen.get('lam')} dose {chosen.get('dose')}" if chosen else None,
        "baselines": r.get("baselines"),
        "rollback": {k: rb.get(k) for k in ("done", "from", "to", "scores", "why")} if rb else None,
    }


def rebuild(layer="survival", vault=None):
    name, start = experiment(layer)
    rows = []
    for f in sorted(glob.glob(os.path.join(RUNS, f"{layer}-*.json"))):
        if f.endswith("-dry.json"):
            continue
        when = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(os.path.getmtime(f)))
        if start and when < start:
            continue
        try:
            with open(f, encoding="utf8") as fh:
                r = json.load(fh)
        except Exception:
            continue
        if r.get("skipped") and not r.get("heldLive") and not r.get("heldUnedited"):
            continue  # nothing was scored (too few rows): not a write
        rows.append(row_of(r, when))
    os.makedirs(WRITE, exist_ok=True)
    with open(os.path.join(WRITE, f"{layer}-ledger.jsonl"), "w", encoding="utf8") as fh:
        for x in rows:
            fh.write(json.dumps(x) + "\n")
    vault = vault or vault_path()
    if vault and os.path.isdir(vault):
        lab = os.path.join(vault, "Lab")
        os.makedirs(lab, exist_ok=True)
        title = f"{layer.capitalize()} Evidence Ledger"
        with open(os.path.join(lab, f"{title}.svg"), "w", encoding="utf8") as fh:
            fh.write(chart(rows, layer))
        with open(os.path.join(lab, f"{title}.md"), "w", encoding="utf8") as fh:
            fh.write(note(rows, layer, name, title))
    return rows


def f2(x):
    return "—" if x is None else f"{x:.2f}"


def note(rows, layer, name, title):
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    out = ["---", 'is_a: "[[Lab Note]]"', "for: the people studying MindBot, not MindBot (it never reads Lab/)",
           f'updated: "{now}"', "tags:", "  - type/lab", "  - stage/experience", "---", "",
           f"# {title}", "",
           f"*Rebuilt after every weight write by `agent/src/cortex/ledger.py` (experiment `{name}`). "
           f"The story so far: [[Learning From Experience]].*", "",
           f"![[{title}.svg]]", "",
           f"**Served** is what the layer that serves after the write scores on the held-out Minecraft days "
           f"(balanced over answers). The handover bar is **{HANDOVER}**: held there over several writes, "
           f"{layer.capitalize()} is let act (step 3).", "",
           "**Baselines** (same held-out days, same columns, same strength as the chosen edit): "
           "*random* = noise of the same size; *shuffled* = the same moments with what worked shuffled between them; "
           "*no hold* = without holding the other answers still; *teacher* = Opus's rows only. "
           "Each shows all answers / the targets.", "",
           "**Method** v1: the setting is the best of ~8 on ~100 validation moments. v2 (from 2026-11-21): more validation "
           "moments, and a setting must gain on the targets and be worse in neither the older nor the newer half of them; "
           "lighter holds (0.25) were added. The dashed grey line on the chart marks the switch.", "",
           "| # | When (UTC) | Method | Version | Verdict | Targets | Targets before → after | All answers: live → edited | Served | Fixed tests | Teacher share | Baselines |",
           "|---|---|---|---|---|---|---|---|---|---|---|---|"]
    for i, r in enumerate(rows, 1):
        b = r.get("baselines") or {}
        bs = "; ".join(f"{k} {f2(v.get('balanced'))}/{f2(v.get('targets'))}" if isinstance(v, dict) else f"{k}: {v}"
                       for k, v in b.items()) or "—"
        verdict = f"**passed** v{r['version']}" if r["passed"] else "refused"
        if (r.get("rollback") or {}).get("done"):
            verdict = f"**rolled back** v{r['rollback']['from']} → {r['rollback']['to']}; " + verdict
        live = r["heldLive"] if r["heldLive"] is not None else r["heldUnedited"]
        out.append(f"| {i} | {r['ts'][5:16].replace('T', ' ')} | {r['method']} | {('v' + str(r['liveBefore'])) if r['liveBefore'] else 'unedited'} → "
                   f"{('v' + str(r['version'])) if r['passed'] else 'same'} | {verdict} | {', '.join(r['targets'] or []) or 'all'} | "
                   f"{f2(r['targetsBefore'])} → {f2(r['targetsAfter'])} | {f2(live)} → {f2(r['heldEdited'])} | {f2(r['served'])} | "
                   f"{f2(r['testsBefore'])} → {f2(r['testsAfter'])} | {f2(r['teacherShare'])} | {bs} |")
    out += ["", "**Rollback** (method v2): at each write the live patch is scored beside the unedited model and each "
            "earlier version it was built on; one that beats it by 0.03 two writes in a row becomes live again.", ""]
    out += [f"- #{i}: {r['rollback']['why']}" for i, r in enumerate(rows, 1) if (r.get("rollback") or {}).get("why")]
    out += ["", "Refusal reasons:", ""]
    out += [f"- #{i}: {r['reason']}" for i, r in enumerate(rows, 1) if not r["passed"] and r.get("reason")]
    return "\n".join(out) + "\n"


def chart(rows, layer):
    """A small hand-drawn SVG: served held-out score, fixed tests and targets after, per write; the handover bar."""
    W, H, L, R, T, B = 720, 320, 50, 150, 20, 40
    n = max(1, len(rows))
    x = lambda i: L + (W - L - R) * (i / max(1, n - 1) if n > 1 else 0.5)
    y = lambda v: T + (H - T - B) * (1 - v)
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" font-family="sans-serif" font-size="11">',
         f'<rect width="{W}" height="{H}" fill="#ffffff"/>']
    for g in (0, 0.25, 0.5, 0.75, 1):
        s.append(f'<line x1="{L}" x2="{W - R}" y1="{y(g):.1f}" y2="{y(g):.1f}" stroke="#e5e5e5"/>'
                 f'<text x="{L - 8}" y="{y(g) + 4:.1f}" text-anchor="end" fill="#666">{g:g}</text>')
    s.append(f'<line x1="{L}" x2="{W - R}" y1="{y(HANDOVER):.1f}" y2="{y(HANDOVER):.1f}" stroke="#c0392b" stroke-dasharray="5 4"/>'
             f'<text x="{W - R + 6}" y="{y(HANDOVER) + 4:.1f}" fill="#c0392b">handover {HANDOVER}</text>')
    series = [("served", "served (held-out)", "#1f6feb"), ("testsAfter", "fixed tests", "#2da44e"),
              ("targetsAfter", "targets, edited", "#bf8700")]
    for j, (key, label, col) in enumerate(series):
        pts = [(x(i), y(r[key] if r[key] is not None else (r["testsBefore"] if key == "testsAfter" else None) or 0))
               for i, r in enumerate(rows) if (r[key] is not None or (key == "testsAfter" and r["testsBefore"] is not None))]
        if len(pts) > 1:
            s.append(f'<polyline fill="none" stroke="{col}" stroke-width="2" points="{" ".join(f"{a:.1f},{b:.1f}" for a, b in pts)}"/>')
        for a, b in pts:
            s.append(f'<circle cx="{a:.1f}" cy="{b:.1f}" r="3" fill="{col}"/>')
        s.append(f'<line x1="{W - R + 6}" x2="{W - R + 22}" y1="{T + 40 + 16 * j}" y2="{T + 40 + 16 * j}" stroke="{col}" stroke-width="2"/>'
                 f'<text x="{W - R + 26}" y="{T + 44 + 16 * j}" fill="#333">{label}</text>')
    for i in range(1, len(rows)):
        if rows[i]["method"] != rows[i - 1]["method"]:
            xm = (x(i) + x(i - 1)) / 2
            s.append(f'<line x1="{xm:.1f}" x2="{xm:.1f}" y1="{T}" y2="{H - B}" stroke="#999" stroke-dasharray="3 3"/>'
                     f'<text x="{xm + 3:.1f}" y="{T + 10}" fill="#666">method {rows[i]['method']}</text>')
    for i, r in enumerate(rows):
        lab = f"v{r['version']}" if r["passed"] else "×"
        if (r.get("rollback") or {}).get("done"):
            lab = "↶" + lab
        s.append(f'<text x="{x(i):.1f}" y="{H - B + 16}" text-anchor="middle" fill="{"#1f6feb" if r["passed"] else "#999"}">{lab}</text>')
    s.append(f'<text x="{L}" y="{H - 6}" fill="#666">each mark is one weight write of {layer} (× refused)</text>')
    s.append("</svg>")
    return "\n".join(s) + "\n"


if __name__ == "__main__":
    layer = sys.argv[sys.argv.index("--layer") + 1] if "--layer" in sys.argv else "survival"
    rows = rebuild(layer)
    print(f"[ledger] {layer}: {len(rows)} writes in the ledger")
