"""One GPU pause, three jobs in turn (run by <main>/agent/src/tools/pausedEval.js, which pauses the live model service):
  1. R15b no-exclusion sensitivity rescore (confirm_noexcl.py, writes NEW manifest/report only);
  2. Gather G1 write in the sandbox root (the worktree's nightly_write.py; ROOT = worktree; no --reload);
  3. G1's retention and water checks (g1_checks.py).
Each job's output goes to stdout (pausedEval logs it) and to <worktree>/analysis/whole-agent/gpu-chain-<job>.out."""
import os, sys, subprocess, glob, time
HERE = os.path.dirname(os.path.abspath(__file__))
WT = os.path.normpath(os.path.join(HERE, "..", ".."))
MAIN = r"C:\Users\hrisch\Documents\minecraft-mind"
PY = sys.executable


def run(tag, args):
    print(f"[chain] {time.strftime('%H:%M:%S')} {tag}: {' '.join(args)}", flush=True)
    env = {**os.environ, "PYTHONUNBUFFERED": "1", "TRANSFORMERS_VERBOSITY": "error", "HF_HUB_DISABLE_PROGRESS_BARS": "1"}
    with open(os.path.join(HERE, f"gpu-chain-{tag}.out"), "w", encoding="utf8") as f:
        p = subprocess.run([PY] + args, cwd=os.path.join(WT, "agent"), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf8", errors="replace")
        f.write(p.stdout)
    for line in p.stdout.splitlines():
        if line.startswith(("[noexcl]", "[confirm]", "[write]", "[g1]", "[eval]")) or "Error" in line or "Traceback" in line:
            print(line[:1500], flush=True)
    print(f"[chain] {tag} exit {p.returncode}", flush=True)
    return p.returncode


only = sys.argv[1].split(",") if len(sys.argv) > 1 else ["noexcl", "g1write", "g1checks"]
if "noexcl" in only:
    run("noexcl", [os.path.join(HERE, "confirm_noexcl.py"), "--rows", os.path.join(MAIN, "logs", "layers", "eval", "r15b-noexcl-rows-rebuilt-225030")])
if "g1write" in only:
    run("g1write", [os.path.join(WT, "agent", "src", "cortex", "nightly_write.py"), "--layer", "gather"])
if "g1checks" in only:
    pts = sorted(glob.glob(os.path.join(WT, "logs", "layers", "patches", "gather-v*.pt")), key=lambda f: int(os.path.basename(f).split("-v")[1].split(".")[0]))
    newest = os.path.basename(pts[-1])
    if newest in ("gather-v6.pt",):
        print("[chain] no new Gather version was saved (the write chose nothing): checks skipped", flush=True)
    else:
        run("g1checks", [os.path.join(HERE, "g1_checks.py"), newest, os.path.join(MAIN, "logs"), os.path.join(HERE, "g1-checks.json")])
