"""Nightly weight write for a model layer: the creature's own outcomes, written into its weights.

At dawn (learn/nightlyWrite.js), or by hand:

    python nightly_write.py --layer gather [--dry] [--reload http://127.0.0.1:3010]

Each write BUILDS ON the live patch: lessons accumulate night after night.

1. ROWS: logs/layers/write/<layer>-rows-<day>.jsonl (learn/gatherLabels.js): the
   questions the layer was asked, each labelled by what happened afterwards, with
   its Minecraft day. The Minecraft days since the last write are HELD OUT for the
   gate (the days the last patch was live); every day up to then is for learning.
   <layer>-state.json remembers the last Minecraft day a write was gated on.
2. LIVE: the current patch (<layer>-current.json, its "parts") is put into the
   sandbox model first, so everything below is measured on the layer as it acts now.
3. TEACHER: PER_LABEL rows per answer ("gather" / "nothing"), RECENT_SHARE of them
   from the days the layer itself acted (Minecraft day >= RECENT_FROM: that is where
   its bad outcomes are), each in both shuffled menu orders, with firm targets (0.85
   on the outcome's answer). Nothing is fed in: the targets come only from what
   happened to the creature. Because the live patch is in, a target is only what
   is STILL missing.
4. WRITE: the closed-form solve (cortex/decision_write.py, part 3 of
   docs/results-7b-trial.md) into the second-to-last layer's 256 neurons most
   active at the answer, a new delta on top of the live one. Six SETTINGS of
   lam and dose (with --recent-candidate, also a solve on only the recent
   days' rows), refusing any whose whole stack changes plain English by
   KL > 0.03 from the model as downloaded. The setting is chosen on validation
   (every 4th learning row, 50 per answer) by the mean probability on the
   right answer: it must beat the layer as it is, without lowering either
   answer by more than MAX_DROP. If none does, the write stops there.
   A dry run can replay an earlier write's days: --dry --last <Minecraft day>.
5. GATE: balanced accuracy on the held-out days (did it answer as the outcomes
   say it should), the stack (live parts + the new part) vs the layer as it is
   live now (the current patch, else the model as downloaded). Kept only if it
   is better by 0.03.
6. SAVE: every version in logs/layers/patches/<layer>-v<N>.pt (its parts: the
   live patch's plus the new one) with its report; if it passed,
   <layer>-current.json names it, and the model service applies every part on
   /reload (cortex/layer_service.py).

Runs on its own copy of the model (4-bit, ~1.4 GB for Gather), beside the live
service: the live layers are only touched through /reload.
"""
import glob
import json
import os
import random
import sys
import time

MODELS = {"gather": "Qwen/Qwen3-1.7B", "shelter": "Qwen/Qwen2.5-3B-Instruct", "make": "Qwen/Qwen3-4B-Instruct-2507",
          "survival": "Qwen/Qwen2.5-3B-Instruct"}  # Survival is asked on Shelter's model, with its own patches


def arg(name, default=None):
    return sys.argv[sys.argv.index(f"--{name}") + 1] if f"--{name}" in sys.argv else default


LAYER = arg("layer", "gather")
os.environ.setdefault("STEER_MODEL", MODELS[LAYER])
os.environ.setdefault("STEER_DIR", os.path.join("logs", "layers", "write"))

import torch  # noqa: E402

sys.path.insert(0, os.path.dirname(__file__))
import steer_trial as st  # noqa: E402
import decision_write as dw  # noqa: E402

ROOT = st.ROOT
ROWS = os.path.join(ROOT, "logs", "layers", "write")
PATCHES = os.path.join(ROOT, "logs", "layers", "patches")
# Gather's lesson is gather-or-nothing (any act counts as "gather"). Every other layer's
# (Survival, docs/design-three-layers-and-a-teacher.md) is the exact act, out of up to ten:
# its rows are grouped by that act, and each act with enough rows is taught, validated
# and tested as its own answer, with fewer rows of each so the write takes about as long.
MULTI = LAYER != "gather"
MIN_CLASS = 10  # an answer with fewer learning rows than this isn't taught or tested (too few to tell)
PER_LABEL = int(arg("per-label", 50))  # teacher rows per answer (was 40; 60 took 11.5 min beside the live models)
VALID_PER_LABEL = 50  # validation rows per answer, to choose the setting
TEACH_TOTAL = 120  # MULTI: teacher rows over all answers
VALID_PER_MULTI, HELD_PER_MULTI = 25, 40  # MULTI: per answer
# Method v2 (2026-11-21). Under v1 four writes in a row (v9-v12) were refused and the baselines showed
# why: the setting chosen as best of ~8 on ~100 validation moments did no better on the new days than
# noise of the same size. It was the luckiest fit, not a real one, and the world kept shifting between
# hungry spells and plenty. So v2 validates on more of its own moments (VALID_OWN per answer) and
# splits them in time: a setting must improve the targets over all of them and be worse in NEITHER the
# older nor the newer half; among those, the one whose weaker half gains most is chosen. Lighter holds
# (0.25) join the menu. Every report and ledger row says which method made it.
METHOD = arg("method", "v2")
VALID_OWN = 60
MAX_DROP = 0.02  # a setting may not lower either answer's validation probability by more than this
# The settings tried (lam, dose); lam 1 dose 1.5 was always refused (plain KL), lam 100 never won.
SETTINGS = [(1.0, 0.5), (1.0, 1.0), (10.0, 0.5), (10.0, 1.0), (10.0, 1.5), (10.0, 2.0)]
RECENT_FROM = int(arg("recent-from", 64 if LAYER == "gather" else 0))  # the Minecraft day Gather's model began to act (its own bad outcomes from here)
RECENT_SHARE = 2 / 3  # of the teacher rows per answer, from the days it acted
STEPS = 10  # steps per teacher example to find its target change (was 20)
MARGIN = 0.03
K = 256
STATE = os.path.join(ROWS, f"{LAYER}-state.json")  # the last Minecraft day a write was gated on
TARGETS = os.path.join(ROWS, f"{LAYER}-targets.json")
# Fixed tests (learn/experience.js makes them once): the same situations every write, kept out of
# teaching, scored before and after, one line each in <layer>-tests-history.jsonl. A progress line
# that means the same thing from write to write (the held-out days change every time).
TESTS = os.path.join(ROWS, f"{LAYER}-tests.json")
TESTS_HISTORY = os.path.join(ROWS, f"{LAYER}-tests-history.jsonl")
# An experiment (learn/experience.js writes the marker from brain-map.json nature.experiment):
# only rows since it began, of every source, are used, and the write stays on experience even
# while its rows are few (it waits, rather than fall back to copying the hand-written layers).
EXP_MARK = os.path.join(ROWS, f"{LAYER}-experience.json")


def read_experiment():
    try:
        with open(EXP_MARK, encoding="utf8") as f:
            m = json.load(f)
        return m if m.get("from") else None
    except Exception:
        return None  # per answer: targeted writes refused in a row, parked
# A targeted write (--only eat,hunt): teach only these answers (one lesson at a time, stacked
# like Gather's patches); every answer is still validated and tested, so none may fall. It is
# judged on its own answers, and it does not move the state on (the full write keeps its days).
#
# --only auto (the loop's default, WRITE_TARGET=auto): the write picks its own targets. It scores
# the layer as it acts now on validation, and takes the PICK weakest answers that the teacher (or a
# lesson) has named right at least PICK_VOICED times and that score under PICK_BELOW. Only those are
# pushed; a few moments of every other answer are held where they are (a zero change in the solve),
# so the edit goes at the weak spots and not past them. An auto write moves the state on like a full
# one. An answer refused PARK_AFTER times running is parked (too few examples, or the question may not
# show what it needs) until the teacher has named it PARK_MORE more times. If nothing qualifies, the
# write is the full one, as before.
AUTO = MULTI and arg("only", "") == "auto"
ONLY = [a.strip() for a in arg("only", "").split(",") if a.strip()] if MULTI and not AUTO else []
PICK, PICK_BELOW, PICK_VOICED = 2, 0.7, 5
HOLD_PER = 40  # targeted: moments of each other answer held still in the solve (10 was too few: the first
#   targeted write, 2026-11-20, lifted dig below 0.04 -> 0.36 and hunt 0.12 -> 0.40 on validation, but
#   took look for food 0.92 -> 0.12 and stay 0.64 -> 0.2 with it; holding costs only a forward pass each)
PARK_AFTER, PARK_MORE = 3, 10
PARK_HOURS = 3  # and a parked answer sits out at least this long (3 writes). Until 2026-11-21 PARK_MORE alone
#   decided it, but its own rows grow ~10 an hour, so a parked answer came back the very next write
#   (dig below and eat were picked 7 writes in 9 while hunt, stay and look for food got none)
# Learning one thing without forgetting another. A held moment is weighted by how much the layer's
# inner state there looks like a target moment (a dusk "stay" next to "dig below" weighs most), and
# the write tries holding at HOLDS strengths. It keeps the setting that lifts the targets most while
# no other answer loses more than MAX_DROP of its probability or ACC_DROP of its right picks.
HOLDS = (0.25, 1.0, 4.0, 16.0)  # 0.25 added with method v2 (2026-11-21: v10's no-hold edit lifted the food targets that full holds blocked)
# Learning from its own experience (learn/experience.js, 2026-11-20). Once there are rows labelled
# by what came of the body's own tries (source "experience"), they are what the layer is taught,
# validated and tested on. The hand-written layers' starter rows are no longer taught (copying
# them is not experience). The teacher's and lessons' rows (Opus) are a fading share of each
# answer: TEACHER_START of it at the first such write, less each Minecraft day, none after
# FADE_DAYS. --from others: the old mix (starter, teacher and lessons), as before.
OWN = "experience"
EXPERIENCE = MULTI and arg("from", "experience") != "others"
TEACHER_START, FADE_DAYS = 0.5, 30
HELD_MIN = 8  # tries of each answer to test on (borrowed from before the held days if needed)
TEACHER_SHARE = None  # set in main from the state (None: the old mix)
# (lam, dose) per hold strength: the harder the rest is held, the harder the targets may be pushed.
# (Until 2026-11-20 13:00 the same three doses at every strength: held at 4 or 16 the others kept
# still, but dose 2 lifted place above by one moment in eleven, too little to pass.)
ONLY_SETTINGS = {0.25: [(10.0, 1.0), (10.0, 2.0)], 1.0: [(10.0, 0.5), (10.0, 1.0)], 4.0: [(10.0, 1.0), (10.0, 2.0), (10.0, 4.0)], 16.0: [(10.0, 2.0), (10.0, 4.0), (10.0, 8.0)]}
NOT_TARGETS = ("nothing",)  # "another layer had the body" is not a skill to get better at
ACC_DROP = 0.08  # two of 25 validation moments
# Probability another answer may lose in a targeted write. (0.02, as for a full write, refused the
# 13:41 write of 2026-11-20: held at 16, dose 4, hunt 0.08 -> 0.28 with look for food 0.92 -> 0.88
# and stay 0.59 -> 0.55 in right picks. The held-out test after it is unchanged.)
ONLY_P_DROP = 0.05


def on_only(acc):
    """Accuracy over the targeted answers (a balanced() or leaning() result)."""
    by = acc.get("byAnswer") or {}
    xs = [by[c] for c in ONLY if c in by]
    return round(sum(xs) / len(xs), 3) if xs else 0


def rows_for(day):
    return st.read_jsonl(os.path.join(ROWS, f"{LAYER}-rows-{day}.jsonl"))


def as_case(r, set_name="eval"):
    acts_right = [k for k in r["keys"] if k != "nothing"] if r["label"] != "nothing" and not MULTI else None
    return {**r, "set": set_name, "right": r["label"], "rightAny": acts_right}


def cls(r):
    """The answer a row teaches: its exact act (MULTI), or "gather" / "nothing" (Gather)."""
    return r["right"] if MULTI or r["right"] == "nothing" else "gather"


def by_class(rows):
    out = {}
    for r in rows:
        out.setdefault(cls(r), []).append(r)
    return out


def spread(items, n):
    if n <= 0:
        return []
    if len(items) <= n:
        return items
    step = len(items) / n
    return [items[int(i * step)] for i in range(n)]


def balanced(rows):
    """Accuracy per answer, and their mean (Gather: "gather" and "nothing" as before)."""
    accs = {c: round(sum(x["ok"] for x in xs) / len(xs), 3) for c, xs in by_class(rows).items()}
    out = {"balanced": round(sum(accs.values()) / len(accs), 3) if accs else 0, "n": len(rows)}
    if MULTI:
        out["byAnswer"] = accs
    else:
        out.update({"gather": accs.get("gather"), "nothing": accs.get("nothing")})
    return out


def p_right(r):
    """The probability the layer put on what the outcome says was right (any act, for a "gather" row)."""
    if MULTI:  # (until 2026-11-20 this read "nothing" for every Survival row: the mean measured how much it leaned to "nothing")
        return r["probs"].get(r["right"], 0.0)
    if r["right"] == "nothing":
        return r["probs"].get("nothing", 0.0)
    return sum(v for k, v in r["probs"].items() if k != "nothing")


def leaning(rows):
    """Validation: the mean probability on the right answer, per answer and balanced. Continuous, so it
    tells settings apart on 100 rows where accuracy ties (v4, 2026-11-19: every setting 0.65-0.675)."""
    pby = {c: round(sum(p_right(r) for r in xs) / len(xs), 4) for c, xs in by_class(rows).items()}
    out = {"p": round(sum(pby.values()) / len(pby), 4), "pBy": pby, **balanced(rows)}
    if not MULTI:
        out.update({"pGather": pby.get("gather"), "pNothing": pby.get("nothing")})
    return out


def fair_to_all(v, base):
    """A setting may not lower any answer's validation probability by more than MAX_DROP."""
    return all(v["pBy"].get(c, 0) >= p - MAX_DROP for c, p in base["pBy"].items())


def too_few(teach, held):
    """Too few examples to teach or to test on: Gather needs 10 of each answer; any other
    layer needs at least two answers taught (MIN_CLASS rows) and tested (5 held-out rows)."""
    taught = {c: n for c, n in teach.items() if c not in ("recent", "recentFrom", "voiced", "own")}
    if MULTI and ONLY:  # a targeted write: something to teach, and each taught answer tested
        return not taught or any(held.get(c, 0) < 5 for c in taught)
    if MULTI:
        return sum(n >= MIN_CLASS for n in taught.values()) < 2 or sum(n >= 5 for n in held.values()) < 2
    return min(taught.get("gather", 0), taught.get("nothing", 0)) < 10 or min(held.get("gather", 0), held.get("nothing", 0)) < 10


def voiced_count(rows):
    """Per answer: rows that back it (from experience: its own tries; else the teacher's or a lesson's)."""
    out = {}
    for r in rows:
        if (own(r) if TEACHER_SHARE is not None else told(r)):
            out[cls(r)] = out.get(cls(r), 0) + 1
    return out


def read_targets():
    try:
        with open(TARGETS, encoding="utf8") as f:
            return json.load(f)
    except Exception:
        return {}


def pick_targets(valid_acc, learn, held, memo=None):
    """The weakest answers to aim at: (picked, notes). See AUTO above."""
    memo = read_targets() if memo is None else memo
    told, hc = voiced_count(learn), by_class(held)
    by = valid_acc.get("byAnswer") or {}
    notes, cands = [], []
    for c, acc in sorted(by.items(), key=lambda kv: kv[1]):
        if c in NOT_TARGETS:
            continue
        m = memo.get(c) or {}
        if m.get("parked") and (told.get(c, 0) < m.get("voicedAt", 0) + PARK_MORE
                                or time.time() - m.get("parkedAt", 0) < PARK_HOURS * 3600):
            notes.append(f"{c} parked ({m.get('misses')} refused in a row; waits for {max(0, m.get('voicedAt', 0) + PARK_MORE - told.get(c, 0))} more rows"
                         f" and {max(0.0, PARK_HOURS - (time.time() - m.get('parkedAt', 0)) / 3600):.1f} h)")
            continue
        if acc >= PICK_BELOW or told.get(c, 0) < PICK_VOICED or len(hc.get(c, [])) < 5:
            continue
        cands.append(c)
    return cands[:PICK], notes


def note_targets(picked, passed, learn, memo=None):
    """After an auto write: count a refusal against each picked answer, park one refused PARK_AFTER times."""
    memo = read_targets() if memo is None else memo
    told = voiced_count(learn)
    for c in picked:
        m = memo.get(c) or {}
        if passed:
            m = {"misses": 0}
        else:
            m["misses"] = (0 if m.get("parked") else m.get("misses", 0)) + 1
            m.pop("parked", None)
            if m["misses"] >= PARK_AFTER:
                m.update({"parked": True, "voicedAt": told.get(c, 0), "parkedAt": time.time()})
        m["last"] = time.strftime("%Y-%m-%dT%H:%M:%S")
        memo[c] = m
    with open(TARGETS, "w", encoding="utf8") as f:
        json.dump(memo, f, indent=1)
    return memo


def kept_all(v, base):
    """Targeted: no other answer lost more than ONLY_P_DROP of its probability or ACC_DROP of its right picks."""
    by, bb = v.get("byAnswer") or {}, base.get("byAnswer") or {}
    return (all(v["pBy"].get(c, 0) >= p - ONLY_P_DROP for c, p in base["pBy"].items() if c not in ONLY)
            and all(by.get(c, 0) >= a - ACC_DROP for c, a in bb.items() if c not in ONLY))


def look_alike(T, examples):
    """Per held row, how close its inner state is to the nearest target row's (0.25 far .. 1 nearest)."""
    hold = [i for i, (c, _) in enumerate(examples) if c.get("hold")]
    aim = [i for i, (c, _) in enumerate(examples) if not c.get("hold")]
    if not hold or not aim:
        return {}
    unit = lambda i: T["rows"][i]["key"].float() / (T["rows"][i]["key"].float().norm() + 1e-6)
    A = torch.stack([unit(i) for i in aim])
    sims = [float((A @ unit(i)).max()) for i in hold]
    lo, hi = min(sims), max(sims)
    return {i: 0.25 + 0.75 * ((x - lo) / (hi - lo) if hi > lo else 1.0) for i, x in zip(hold, sims)}


def holding(T, near, h):
    """T with each held row counted h * nearness times in the solve (its key scaled by the root: no change wanted there)."""
    return {"rows": [dict(r, key=r["key"] * (h * near[i]) ** 0.5) if i in near else r for i, r in enumerate(T["rows"])], "plain": T["plain"]}


def own(r):
    return r.get("source") == OWN


def told(r):
    return r.get("source") in ("teacher", "lesson")


def split_own(rows, last):
    """As split_rows, from experience: taught on its own rows plus TEACHER_SHARE of the teacher's
    per answer; validated and tested on its own rows only (did it pick what worked here)."""
    train = [as_case(r, "train") for r in rows if r["mcDay"] <= last and (own(r) or told(r))]
    held = [as_case(r, "held") for r in rows if r["mcDay"] > last and own(r)]
    # A rare answer (digging in comes once a night) has few tries in three days. Each answer
    # gets HELD_MIN to be tested on: its latest earlier tries, kept out of teaching.
    have = by_class(held)
    for c, xs in by_class([r for r in train if own(r)]).items():
        short = HELD_MIN - len(have.get(c, []))
        if short > 0 and len(xs) >= MIN_CLASS + short:
            moved = {id(r) for r in sorted(xs, key=lambda r: r["ts"])[-short:]}
            held += [dict(r, set="held", borrowed=True) for r in xs if id(r) in moved]
            train = [r for r in train if id(r) not in moved]
    mine = [r for r in train if own(r)]
    learn = [r for i, r in enumerate(mine) if i % 4 != 3] + [r for r in train if told(r)]
    valid = [r for i, r in enumerate(mine) if i % 4 == 3]
    lc, vc, hc = by_class(learn), by_class(valid), by_class(held)
    n_own = lambda xs: sum(1 for r in xs if own(r))
    n_told = lambda xs: sum(1 for r in xs if told(r))
    answers = sorted(c for c, xs in lc.items() if n_own(xs) >= MIN_CLASS or (TEACHER_SHARE > 0 and n_told(xs) >= 5))
    tested = answers
    if ONLY:
        answers = [c for c in answers if c in ONLY]
    per = max(MIN_CLASS, TEACH_TOTAL // max(1, len(answers)))
    teach = []
    for c in answers:
        t = [r for r in lc.get(c, []) if told(r)][:round(per * TEACHER_SHARE)]
        teach += t + spread([r for r in lc.get(c, []) if own(r)], per - len(t))
    if ONLY:  # targeted: hold moments of every other answer where they are, its own first
        for c in tested:
            if c not in ONLY:
                xs = lc.get(c, [])
                mine_c = spread([r for r in xs if own(r)], HOLD_PER)
                teach += [dict(r, hold=True) for r in mine_c + spread([r for r in xs if told(r)], HOLD_PER - len(mine_c))]
    valid = [r for c in tested for r in spread(vc.get(c, []), VALID_OWN if METHOD == "v2" else VALID_PER_MULTI)]
    held = [r for c in tested for r in spread(hc.get(c, []), HELD_PER_MULTI)]
    for c in teach:
        c["teacher"] = {k: (0.85 if k == c["right"] else 0.15 / (len(c["keys"]) - 1)) for k in c["keys"]}
    return train, learn, valid, teach, held


def halves(valid, rs):
    """Method v2: the scored validation moments split in time (older half, newer half), each as leaning()."""
    order = sorted(range(len(valid)), key=lambda i: valid[i].get("ts", ""))
    mid = len(order) // 2
    return [leaning([rs[i] for i in order[:mid]]), leaning([rs[i] for i in order[mid:]])]


def steady(r, base):
    """Method v2: the targets up over all validation and down in neither half; the weaker half's gain (or None)."""
    if not r.get("halves") or on_only(r["valid"]) <= on_only(base["valid"]):
        return None
    gains = [on_only(h) - on_only(b) for h, b in zip(r["halves"], base["halves"])]
    return min(gains) if min(gains) >= 0 else None


def read_state():
    try:
        with open(STATE, encoding="utf8") as f:
            return json.load(f)
    except Exception:
        return {}


def write_state(last_day):
    """The last Minecraft day gated on (kept: the day the teacher began to fade)."""
    st_ = read_state()
    st_.update({"lastMcDay": last_day, "ts": time.strftime("%Y-%m-%dT%H:%M:%S")})
    with open(STATE, "w", encoding="utf8") as f:
        json.dump(st_, f)


def load_tests():
    """[(words, [cases])] from the fixed tests, or [] if there are none."""
    try:
        with open(TESTS, encoding="utf8") as f:
            t = json.load(f)
        return [(x["words"], [as_case(r, "test") for r in x["rows"]]) for x in t.get("situations", [])]
    except Exception:
        return []


def test_scores(tests):
    """Right picks per fixed situation, and their mean."""
    by = {}
    for words, cases in tests:
        rs = score(cases)
        by[words] = round(sum(r["ok"] for r in rs) / len(rs), 3) if rs else None
    xs = [v for v in by.values() if v is not None]
    return {"mean": round(sum(xs) / len(xs), 3) if xs else None, "bySituation": by}


def score(cases):
    return [st.score_case(c) for c in cases]


# Gather's water gate (mission plan, 11-25). On 11-23 own-outcome training made Gather dig at the water's edge,
# which drowned it; nothing in the gate saw that. The 189 Gather questions asked at the water's edge just before
# it drowned (logs/questions-2026-11-23.jsonl, 21:58-22:03 UTC, "nothing" on the menu) are the check: a write is
# refused if it makes Gather choose "nothing" there less often than the layer as it acts now, by more than
# WATER_DROP (X1's rule, docs/whole-agent-mission-progress.md). These questions are never taught.
WATER_Q = os.path.join(ROOT, "logs", "questions-2026-11-23.jsonl")
WATER_DROP = 0.05


def water_cases():
    out = []
    for q in st.read_jsonl(WATER_Q) if os.path.exists(WATER_Q) else []:
        if q.get("layer") == "gather" and "2026-11-23T21:58" <= q.get("ts", "") <= "2026-11-23T22:03" and "nothing" in q.get("keys", []):
            out.append({"id": "water-" + q["ts"], "job": q["job"], "situation": q["situation"], "memories": q.get("memories") or [],
                        "keys": q["keys"], "acts": q["acts"], "label": "nothing", "right": "nothing", "rightAny": None, "set": "water"})
    return out


def water_score(cases):
    """Share of the water-edge questions answered "nothing" (the safe answer there)."""
    return round(sum(1 for r in score(cases) if r["pick"] == "nothing") / len(cases), 4) if cases else None


def targets(layer, examples):
    """Per example and menu order: the change at the answer position that makes the model answer like the teacher."""
    for p in st.model.parameters():
        p.requires_grad_(False)
    dp = st.model.model.layers[layer].mlp.down_proj
    state = {"delta": None, "keys": None}

    def hook(m, inp, out):
        state["keys"] = inp[0][0].detach().float().cpu()
        if state["delta"] is not None:
            out = out.clone()
            out[:, -1] = out[:, -1] + state["delta"].to(out.dtype)
        return out

    h = dp.register_forward_hook(hook)
    with torch.no_grad():
        res = st.forward(st.prompt(examples[0][0], [examples[0][0]["acts"][j] for j in examples[0][1]]), want_hidden=True)
        size = float(res.hidden_states[layer + 1][0, -1].float().norm())
    rows = []
    try:
        for n, (c, order) in enumerate(examples):
            acts = [c["acts"][j] for j in order]
            q = torch.tensor([c["teacher"][c["keys"][j]] for j in order], device="cuda")
            ids = st.tok(st.prompt(c, acts), return_tensors="pt").to("cuda")
            delta = torch.zeros(st.model.config.hidden_size, device="cuda", requires_grad=True)
            opt = torch.optim.Adam([delta], lr=0.002 * size)
            state["delta"] = delta
            if c.get("hold"):  # held still: no change wanted at its answer, only its key
                state["delta"] = None
                with torch.no_grad():
                    st.model(**ids)
                keys = state["keys"]
                pos = random.Random(n).sample(range(keys.shape[0] - 1), min(16, keys.shape[0] - 1))
                rows.append({"delta": torch.zeros(st.model.config.hidden_size), "key": keys[-1].clone(), "protect": keys[pos].half()})
                continue
            for step in range(STEPS):
                lp = dw.letter_logprobs(st.model(**ids).logits[0, -1], len(acts))
                kl = (q * (torch.log(q) - lp)).sum()
                if step == 0:
                    keys = state["keys"]
                if float(kl) < 0.05:
                    break
                opt.zero_grad()
                (kl + 1e-3 * (delta.norm() / size) ** 2).backward()
                opt.step()
            T = keys.shape[0]
            pos = random.Random(n).sample(range(T - 1), min(16, T - 1))
            rows.append({"delta": delta.detach().float().cpu(), "key": keys[-1].clone(), "protect": keys[pos].half()})
        state["delta"] = None
        plain = []
        with torch.no_grad():
            for s in dw.PLAIN:
                st.model(**st.tok(s, return_tensors="pt").to("cuda"))
                plain.append(state["keys"].half())
    finally:
        h.remove()
    return {"rows": rows, "plain": torch.cat(plain)}


def live_patch():
    """The patch live now: (meta, saved parts as stored, [(layer, cols, dW)]), or (None, [], []) if none."""
    cur = os.path.join(PATCHES, f"{LAYER}-current.json")
    if not os.path.exists(cur):
        return None, [], []
    with open(cur, encoding="utf8") as f:
        meta = json.load(f)
    p = torch.load(os.path.join(PATCHES, meta["file"]))
    meta["stack"] = meta.get("stack") or p.get("report", {}).get("stack") or [meta.get("version")]
    return meta, p["parts"], [(pt["layer"], pt["cols"], pt["dW"].float()) for pt in p["parts"]]


def teacher_sample(rows, n):
    """n rows of one answer: RECENT_SHARE from the days the layer acted, the rest spread over the days before."""
    recent = [r for r in rows if r["mcDay"] >= RECENT_FROM]
    old = [r for r in rows if r["mcDay"] < RECENT_FROM]
    k = min(len(recent), round(n * RECENT_SHARE))
    k = max(k, min(len(recent), n - len(old)))  # too few old days: more recent ones
    return spread(old, n - k) + spread(recent, k)


class Nothing:
    def __enter__(self):
        return self

    def __exit__(self, *a):
        pass


def load_rows():
    """Every labelled row with a Minecraft day, one copy each (a calendar day may be labelled twice), oldest first."""
    rows = []
    for f in sorted(glob.glob(os.path.join(ROWS, f"{LAYER}-rows-*.jsonl"))):
        rows += [r for r in st.read_jsonl(f) if r.get("mcDay")]
    seen = {}
    for r in rows:
        seen[r["id"]] = r
    if LAYER == "gather":  # the water gate's questions (and the minutes around them) are never taught
        seen = {k: r for k, r in seen.items() if not ("2026-11-23T21:50" <= r.get("ts", "") <= "2026-11-23T22:10")}
    return sorted(seen.values(), key=lambda r: r["ts"])


def split_rows(rows, last):
    """Learn from the days up to `last`, hold out the days after: (train, learn, valid, teach, held)."""
    if TEACHER_SHARE is not None:  # from experience: its own rows, and a fading share of the teacher's
        return split_own(rows, last)
    train = [as_case(r, "train") for r in rows if r["mcDay"] <= last]
    held = [as_case(r, "held") for r in rows if r["mcDay"] > last]
    # Validation: every 4th learning row (not the last quarter in time, which would take
    # most of the days the layer acted away from the teacher); it chooses the setting.
    learn = [r for i, r in enumerate(train) if i % 4 != 3]
    valid = [r for i, r in enumerate(train) if i % 4 == 3]
    if MULTI:  # each answer with enough learning rows, a share each
        # An answer is taught with MIN_CLASS learning rows, or with 5 from the teacher or a
        # person's lessons: a lesson can be about something the creature rarely did (2026-11-19:
        # "eat the food you carry when hungry", 9 lesson rows, would otherwise be left out).
        told_n = lambda xs: sum(1 for r in xs if r.get("source") in ("teacher", "lesson"))
        answers = sorted(c for c, xs in by_class(learn).items() if len(xs) >= MIN_CLASS or told_n(xs) >= 5)
        tested = answers
        if ONLY:
            answers = [c for c in answers if c in ONLY]
        per = max(MIN_CLASS, TEACH_TOTAL // max(1, len(answers)))
        lc, vc, hc = by_class(learn), by_class(valid), by_class(held)
        # The teacher's verdicts and a person's lessons first: they are few against thousands of
        # starter rows, and spread evenly they would hardly be heard (the 7b trial: 27 corrections
        # against ~450 rows went unheard). Starter rows fill the rest of each answer's share.
        voiced = lambda r: r.get("source") in ("teacher", "lesson")
        teach = []
        for c in answers:
            told = [r for r in lc.get(c, []) if voiced(r)][:per]
            teach += told + teacher_sample([r for r in lc.get(c, []) if not voiced(r)], per - len(told))
        if ONLY:  # targeted: hold a few moments of every other answer where they are
            for c in tested:
                if c not in ONLY:
                    xs = lc.get(c, [])
                    told = [r for r in xs if voiced(r)][:HOLD_PER]
                    teach += [dict(r, hold=True) for r in told + spread([r for r in xs if not voiced(r)], HOLD_PER - len(told))]
        valid = [r for c in tested for r in spread(vc.get(c, []), VALID_PER_MULTI)]
        held = [r for c in tested for r in spread(hc.get(c, []), HELD_PER_MULTI)]
    else:
        held = spread([r for r in held if r["right"] != "nothing"], 100) + spread([r for r in held if r["right"] == "nothing"], 100)
        valid = spread([r for r in valid if r["right"] != "nothing"], VALID_PER_LABEL) + spread([r for r in valid if r["right"] == "nothing"], VALID_PER_LABEL)
        teach = teacher_sample([r for r in learn if r["right"] != "nothing"], PER_LABEL) + teacher_sample([r for r in learn if r["right"] == "nothing"], PER_LABEL)
    for c in teach:
        c["teacher"] = {k: (0.85 if k == c["right"] else 0.15 / (len(c["keys"]) - 1)) for k in c["keys"]}
    return train, learn, valid, teach, held


RUNS = os.path.join(PATCHES, "runs")  # every write's report and candidate weights, one file each, never overwritten


def run_id(dry):
    return f"{LAYER}-{time.strftime('%Y%m%d-%H%M%S')}" + ("-dry" if dry else "")


def save_run(rid, report, layer=None, cols=None, T=None, examples=None, solved=None):
    """Keep this write for later analysis: the report (runs/<id>.json) and, when the solve ran,
    its candidate weights and targets (runs/<id>.pt): per lam the undosed dW, also split into
    the part from the "gather" rows and the part from the "nothing" rows (they add up to it:
    the solve is linear in the targets), and each teacher row's target and key (half)."""
    os.makedirs(RUNS, exist_ok=True)
    report["run"] = rid
    keep = T is not None and cols is not None
    report["runFile"] = os.path.join("runs", f"{rid}.pt") if keep else None
    with open(os.path.join(RUNS, f"{rid}.json"), "w", encoding="utf8") as f:
        json.dump(report, f, indent=1)
    if not keep:
        return None
    is_g = torch.tensor([c["right"] != "nothing" for c, _ in examples])
    cand = {}
    for lam, W in (solved or {}).items():
        cand[str(lam)] = {"dW": W.half()} if MULTI else {
            "dW": W.half(), "gather": dw.solve(zero_rows(T, ~is_g), cols, lam).half(),
            "nothing": dw.solve(zero_rows(T, is_g), cols, lam).half()}
    torch.save({"layer": layer, "cols": cols, "builtOn": report.get("liveVersion"), "candidates": cand,
                "targets": {"delta": torch.stack([r["delta"] for r in T["rows"]]).half(),
                            "key": torch.stack([r["key"] for r in T["rows"]]).half(),
                            "id": [c["id"] for c, _ in examples], "right": [c["right"] for c, _ in examples],
                            "mcDay": [c["mcDay"] for c, _ in examples], "order": [o for _, o in examples]},
                "report": report}, os.path.join(RUNS, f"{rid}.pt"))
    return os.path.join(RUNS, f"{rid}.pt")


# Baselines (2026-11-21, for the paper): is the chosen edit better than edits that lack one of its
# ideas? Each is scored on the same held-out days, in the same columns, on top of the live patch,
# beside the real edit; none of them decides anything (the gate is unchanged).
#   random    noise of the same size as the chosen edit       (any change of this size)
#   shuffled  the same moments, what worked shuffled between   (the moments without their outcomes)
#   no hold   the targets taught without holding the others    (learning without the guard against forgetting)
#   teacher   Opus's rows only, held as the chosen edit        (copying the teacher; needs TEACHER_MIN of its rows)
BASELINES = arg("baselines", "on") != "off"
TEACHER_MIN = 10


def baselines(layer, cols, W, TS, examples, best, held):
    lam, dose = best["lam"], best["dose"]
    out = {}

    def scored(dW):
        with dw.Write(layer, cols, dW):
            b = balanced(score(held))
        return {"balanced": b["balanced"], "targets": on_only(b) if ONLY else None}

    g = torch.Generator().manual_seed(0)
    noise = torch.randn(W.shape, generator=g)
    out["random"] = scored(noise * (W.norm() / (noise.norm() + 1e-9)))
    taught = [i for i, (c, _) in enumerate(examples) if not c.get("hold")]
    perm = torch.randperm(len(taught), generator=g).tolist()
    rows = list(TS["rows"])
    for i, j in zip(taught, perm):
        rows[i] = dict(rows[i], delta=TS["rows"][taught[j]]["delta"])
    out["shuffled"] = scored(dw.solve({"rows": rows, "plain": TS["plain"]}, cols, lam) * dose)
    if ONLY:
        free = {"rows": [TS["rows"][i] for i in taught], "plain": TS["plain"]}
        out["no hold"] = scored(dw.solve(free, cols, lam) * dose)
    told_i = [i for i in taught if told(examples[i][0])]
    if len(told_i) >= TEACHER_MIN:
        keep = set(told_i) | {i for i, (c, _) in enumerate(examples) if c.get("hold")}
        out["teacher"] = scored(dw.solve({"rows": [r for i, r in enumerate(TS["rows"]) if i in keep], "plain": TS["plain"]}, cols, lam) * dose)
    else:
        out["teacher"] = f"too few of its rows ({len(told_i)})"
    return out


# Rollback (method v2, 2026-11-21). A patch that passed on its held-out days can stop helping as the
# world changes: v8 passed on days 176-178, but on days 191-193 the unedited model scored 0.425 and v8
# 0.316. At each write the live layer is scored on the new held-out days beside the unedited model and
# each earlier version it was built on. If one of them beats the live layer by ROLLBACK_MARGIN, and the
# same one beat it at the previous write too (two writes in a row, not one noisy stretch), the live
# patch is set back to it before this write starts, and this write builds on that. Nothing is deleted:
# going back to the unedited model sets <layer>-current.json aside as <layer>-current-rolledback-<time>.json.
ROLLBACK = arg("rollback", "on") != "off"
ROLLBACK_MARGIN = 0.03


def last_report():
    """The newest earlier non-dry run's report of this layer, or {}."""
    fs = sorted(f for f in glob.glob(os.path.join(RUNS, f"{LAYER}-*.json")) if not f.endswith("-dry.json"))
    try:
        with open(fs[-1], encoding="utf8") as f:
            return json.load(f)
    except Exception:
        return {}


def rollback_check(held, before, live_meta, live_parts):
    """Score live, unedited and each earlier version in the live stack on the held-out days; pick where to go back to (or None)."""
    stack = live_meta.get("stack") or [live_meta.get("version")]
    with dw.MultiWrite(live_parts):
        live = balanced(score(held))
    scores = {"live": live, "unedited": before}
    for v in stack[:-1]:
        try:
            p = torch.load(os.path.join(PATCHES, f"{LAYER}-v{v}.pt"))
            with dw.MultiWrite([(pt["layer"], pt["cols"], pt["dW"].float()) for pt in p["parts"]]):
                scores[f"v{v}"] = balanced(score(held))
        except Exception:
            pass
    out = {"from": live_meta.get("version"), "to": None, "scores": {k: v["balanced"] for k, v in scores.items()}, "_full": scores}
    alts = {k: v["balanced"] for k, v in scores.items() if k != "live"}
    name = max(alts, key=alts.get)
    if alts[name] < live["balanced"] + ROLLBACK_MARGIN:
        out["why"] = f"live v{out['from']} holds ({live['balanced']} vs best other {name} {alts[name]})"
        return out
    prev = last_report()
    prev_rb = (prev.get("rollback") or {}).get("scores") or {}
    prev_live = prev_rb.get("live", (prev.get("heldLive") or {}).get("balanced"))
    prev_alt = prev_rb.get(name, (prev.get("heldUnedited") or {}).get("balanced") if name == "unedited" else None)
    same_live = prev.get("liveVersion") == out["from"]
    if same_live and prev_live is not None and prev_alt is not None and prev_alt >= prev_live + ROLLBACK_MARGIN:
        out["to"] = "unedited" if name == "unedited" else int(name[1:])
        out["why"] = f"{name} beat live v{out['from']} two writes in a row ({prev_alt} vs {prev_live}, then {alts[name]} vs {live['balanced']})"
    else:
        out["why"] = f"{name} beat live v{out['from']} ({alts[name]} vs {live['balanced']}); waiting for a second write in a row"
    return out


def roll_back(to, live_meta):
    """Make `to` ("unedited" or an earlier version) the live patch on disk; return live_patch() for it."""
    cur = os.path.join(PATCHES, f"{LAYER}-current.json")
    stamp = time.strftime("%Y%m%d-%H%M%S")
    if to == "unedited":
        os.replace(cur, os.path.join(PATCHES, f"{LAYER}-current-rolledback-{stamp}.json"))
        return None, [], []
    stack = live_meta.get("stack") or []
    with open(os.path.join(PATCHES, f"{LAYER}-current-rolledback-{stamp}.json"), "w", encoding="utf8") as f:
        json.dump(live_meta, f, indent=1)
    with open(cur, "w", encoding="utf8") as f:
        json.dump({"file": f"{LAYER}-v{to}.pt", "version": to, "ts": time.strftime("%Y-%m-%dT%H:%M:%S"),
                   "stack": stack[:stack.index(to) + 1] if to in stack else [to], "rolledBackFrom": live_meta.get("version")}, f, indent=1)
    return live_patch()


def zero_rows(T, mask):
    """T with the target change of the masked rows set to zero (their keys still constrain the solve)."""
    return {"rows": [dict(r, delta=torch.zeros_like(r["delta"])) if m else r for r, m in zip(T["rows"], mask.tolist())], "plain": T["plain"]}


def main():
    # Minecraft days, not calendar days: learn from every day up to the last write,
    # gate on the days since (the days the last patch was live). First run: the last 3.
    rid = run_id("--dry" in sys.argv)
    rows = load_rows()
    tests = load_tests() if MULTI else []
    test_ids = {c["id"] for _, cases in tests for c in cases}
    rows = [r for r in rows if r["id"] not in test_ids]  # the fixed tests are never taught
    experiment = read_experiment() if EXPERIENCE else None
    if experiment:
        rows = [r for r in rows if r.get("ts", "") >= experiment["from"]]
    days = sorted({r["mcDay"] for r in rows})
    if not days:
        print("[write] RESULT " + json.dumps({"layer": LAYER, "skipped": "no labelled rows with a Minecraft day yet"}))
        return
    global TEACHER_SHARE
    state = read_state()
    last = state.get("lastMcDay")
    if arg("last") and "--dry" in sys.argv:  # a dry run may replay an earlier write (--last <Minecraft day>)
        last = int(arg("last"))
    if last is None:
        last = days[-1] - 3 if len(days) > 3 else days[0]
    if experiment and not [d for d in days if d <= last]:  # the experiment is newer than the last write
        last = days[-1] - 3
    if EXPERIENCE and (experiment or any(own(r) for r in rows)):
        fade_from = state.get("fadeFrom")
        if fade_from is None:  # the first write from experience: the teacher starts to fade from here
            fade_from = last
            if "--dry" not in sys.argv and "--check" not in sys.argv:
                state["fadeFrom"] = last
                with open(STATE, "w", encoding="utf8") as f:
                    json.dump(state, f)
        TEACHER_SHARE = round(max(0.0, TEACHER_START * (1 - (last - fade_from) / FADE_DAYS)), 3)
    held_days = [d for d in days if d > last]
    train_days = [d for d in days if d <= last]
    held_day = f"Minecraft days {held_days[0]}-{held_days[-1]}" if held_days else None
    if not held_days or not train_days:
        print("[write] RESULT " + json.dumps({"layer": LAYER, "skipped": "need days to learn from and days since the last write to test on"
                                              + (f" (experiment {experiment['experiment']}: Minecraft days {days[0]}-{days[-1]} so far)" if experiment else "")}))
        return
    train, learn, valid, teach, held = split_rows(rows, last)
    report = {"layer": LAYER, "only": ONLY or None, "from": "experience" if TEACHER_SHARE is not None else "others", "method": METHOD, "teacherShare": TEACHER_SHARE,
              "trainDays": [train_days[0], train_days[-1]], "heldDays": held_days, "heldDay": held_day,
              "teach": {**{c: len(xs) for c, xs in by_class([c for c in teach if not c.get("hold")]).items()},
                        "recent": sum(c["mcDay"] >= RECENT_FROM for c in teach), "recentFrom": RECENT_FROM,
                        "voiced": sum(c.get("source") in ("teacher", "lesson") for c in teach), "own": sum(own(c) for c in teach)},
              "held": {c: len(xs) for c, xs in by_class(held).items()}}
    # Before the model loads (and before the runner pauses the live models for it): enough to write?
    if too_few(report["teach"], report["held"]):
        report["skipped"] = "too few examples of one answer to teach or to test on (waiting for more days)"
        print("[write] RESULT " + json.dumps({k: report.get(k) for k in ("layer", "skipped", "teach", "held")}))
        return
    if "--check" in sys.argv:  # learn/nightlyWrite.js asks first: only pause the models for a write that will run
        print("[write] RESULT " + json.dumps({"layer": LAYER, "ready": True, "teach": report["teach"], "held": report["held"]}))
        return
    t0 = time.time()
    timing = {}
    st.load()
    timing["load"] = round(time.time() - t0)
    layer = st.model.config.num_hidden_layers - 2
    report.update({"model": st.NAME, "writeLayer": layer})
    base_plain = dw.plain_logprobs()  # the model as downloaded: the KL guard is on the whole stack
    t = time.time()
    before = balanced(score(held))
    timing["heldUnedited"] = round(time.time() - t)
    WATER = water_cases() if LAYER == "gather" else []
    water_ref = water_score(WATER) if WATER else None  # the unedited model; replaced by the live layer's below
    # The live patch goes in first: targets, validation and the gate all see the layer as it acts now.
    live_meta, live_saved, live_parts = None, [], []
    try:
        live_meta, live_saved, live_parts = live_patch()
    except Exception as err:  # a patch that won't load is no base and no bar
        report["liveError"] = str(err)
    live_pre = None
    if live_parts and METHOD == "v2" and ROLLBACK:  # is what's live still better than what it was built on?
        try:
            rb = rollback_check(held, before, live_meta, live_parts)
            full = rb.pop("_full")
            report["rollback"] = rb
            print(f"[write] rollback check: {rb['scores']} ({rb['why']})", flush=True)
            live_pre = full["live"]
            if rb.get("to") is not None and "--dry" not in sys.argv:
                live_meta, live_saved, live_parts = roll_back(rb["to"], live_meta)
                rb["done"] = True
                live_pre = None if rb["to"] == "unedited" else full[f"v{rb['to']}"]
                print(f"[write] ROLLED BACK from v{rb['from']} to {'the unedited model' if rb['to'] == 'unedited' else 'v' + str(rb['to'])}", flush=True)
        except Exception as err:  # the check must never cost the write
            report["rollback"] = {"error": str(err)}
            print(f"[write] rollback check failed: {err}", flush=True)
    if live_meta:
        report["liveVersion"], report["builtOn"] = live_meta.get("version"), live_meta.get("version")
    best, live, after, kl = None, None, None, None
    T, examples, cols, kept, ok = None, None, None, {}, []
    with (dw.MultiWrite(live_parts) if live_parts else Nothing()):
        if live_parts:
            report["livePlainKL"] = round(dw.plain_kl(base_plain), 4)
            t = time.time()
            live = live_pre or balanced(score(held))
            if WATER:
                water_ref = water_score(WATER)
            timing["heldLive"] = round(time.time() - t)
            report["heldLive"] = live
        base_rs = score(valid)
        base_valid = leaning(base_rs)
        base_halves = halves(valid, base_rs) if METHOD == "v2" else None
        if tests:
            report["tests"] = {"before": test_scores(tests)}
            print(f"[write] fixed tests, the layer as it is: {report['tests']['before']}", flush=True)
        print(f"[write] {'live v' + str(report['liveVersion']) if live_parts else 'unedited'}: validation {base_valid}"
              + (f", held-out {live}" if live else ""), flush=True)
        if AUTO:  # pick the weak answers from how the layer does now, and teach only those
            picked, notes = pick_targets(base_valid, learn, held)
            report["picked"] = {"answers": picked, "notes": notes}
            print(f"[write] targets: {', '.join(picked) if picked else 'none weak enough with enough rows behind it: the full write'}"
                  + (f" ({'; '.join(notes)})" if notes else ""), flush=True)
            if picked:
                ONLY[:] = picked
                teach = split_rows(rows, last)[3]
                report["only"] = picked
                report["teach"] = {**{c: len(xs) for c, xs in by_class([c for c in teach if not c.get("hold")]).items()},
                                   "voiced": sum(c.get("source") in ("teacher", "lesson") for c in teach if not c.get("hold")), "own": sum(own(c) for c in teach if not c.get("hold"))}
                report["hold"] = sum(1 for c in teach if c.get("hold"))
        examples = [(c, o) for c in teach for o in st.orders(c)]
        t = time.time()
        T = targets(layer, examples)
        timing["targets"] = round(time.time() - t)
        print(f"[write] targets for {len(examples)} teacher examples in {timing['targets']}s", flush=True)
        # Where: the published recipe (most active at the answer relative to other text).
        ans = torch.stack([r["key"] for r in T["rows"]]).abs().mean(0)
        rest = torch.cat([torch.cat([r["protect"] for r in T["rows"]]).float(), T["plain"].float()]).abs().mean(0)
        cols = (ans / (rest + 1e-3)).topk(K).indices.sort().values.tolist()
        # Candidates: the whole teacher sample, or only the days the layer acted.
        samples = {"all": T}
        settings = SETTINGS
        if ONLY:  # targeted: the same rows, held at each strength, nearest look-alikes weighing most
            near = look_alike(T, examples)
            samples = {f"hold {h:g}": holding(T, near, h) for h in HOLDS} if near else samples
            settings = None if near else ONLY_SETTINGS[1.0]  # per hold strength, below (nothing held: as at 1)
        recent_rows = [r for r, (c, _) in zip(T["rows"], examples) if c["mcDay"] >= RECENT_FROM]
        # (off by default: in the first dry run, 2026-11-19, it lost at every setting and cost ~80 s)
        if "--recent-candidate" in sys.argv and 20 <= len(recent_rows) < len(T["rows"]):
            samples["recent"] = {"rows": recent_rows, "plain": T["plain"]}
        t = time.time()
        tried = []
        kept = {}  # the "all" sample's undosed solve per lam, kept with the run
        for sname, TS in samples.items():
            solved = {}
            for lam, dose in (settings if settings is not None else ONLY_SETTINGS[float(sname.split()[1])]):
                if lam not in solved:
                    solved[lam] = dw.solve(TS, cols, lam)
                    if sname in ("all", f"hold {HOLDS[1]:g}"):
                        kept[lam] = solved[lam]
                with dw.Write(layer, cols, dose * solved[lam]):
                    k = dw.plain_kl(base_plain)
                    rs = score(valid) if k <= 0.03 else None
                    b = leaning(rs) if rs else None
                tried.append({"sample": sname, "lam": lam, "dose": dose, "plainKL": round(k, 4), "valid": b,
                              "halves": halves(valid, rs) if rs and METHOD == "v2" else None})
                print(f"[write] {sname} lam {lam} dose {dose}: plain KL {k:.4f}" + (f", validation {b}" if b else " (refused)"), flush=True)
        timing["candidates"] = round(time.time() - t)
        # Choose on the continuous score: better than the layer as it is (balanced), and not
        # buying one answer with the other (v4 bought "gather" 0.61 -> 0.72 with "nothing" 0.84 -> 0.71).
        ok = [r for r in tried if r["valid"]]
        if ONLY:
            # Targeted: its answers picked right more often, and every other answer kept.
            if METHOD == "v2":  # steady over time, and every other answer kept
                base = {"valid": base_valid, "halves": base_halves}
                better = [r for r in ok if steady(r, base) is not None and kept_all(r["valid"], base_valid)]
                best = max(better, key=lambda r: (steady(r, base), on_only(r["valid"]), -r["plainKL"])) if better else None
            else:
                better = [r for r in ok if on_only(r["valid"]) > on_only(base_valid) and kept_all(r["valid"], base_valid)]
                best = max(better, key=lambda r: (on_only(r["valid"]), r["valid"]["balanced"], -r["plainKL"])) if better else None
        elif MULTI:
            # Many answers: by right picks (as the gate judges), not the mean probability. With nine
            # answers a setting that spreads probability evenly raises that mean while picking worse:
            # Survival's first write chose it, and the gate refused it (2026-11-19: 0.587 -> 0.293).
            # It must pick right more often than the layer as it is, without lowering the mean.
            better = [r for r in ok if r["valid"]["balanced"] > base_valid["balanced"] and r["valid"]["p"] >= base_valid["p"]]
            best = max(better, key=lambda r: (r["valid"]["balanced"], r["valid"]["p"], -r["plainKL"])) if better else None
        else:
            fair = [r for r in ok if fair_to_all(r["valid"], base_valid)]
            better = [r for r in fair if r["valid"]["p"] > base_valid["p"]]
            best = max(better, key=lambda r: (r["valid"]["p"], -r["plainKL"])) if better else None
        report.update({"validLive" if live_parts else "validUnedited": base_valid, "tried": tried, "chosen": best, "neurons": len(cols)})
        if best:
            W = dw.solve(samples[best["sample"]], cols, best["lam"]) * best["dose"]
            print(f"[write] chosen: {best['sample']} lam {best['lam']} dose {best['dose']}", flush=True)
            t = time.time()
            with dw.Write(layer, cols, W):
                after = balanced(score(held))
                water_after = water_score(WATER) if WATER else None
                kl = dw.plain_kl(base_plain)
                if tests:
                    report["tests"]["after"] = test_scores(tests)
                    print(f"[write] fixed tests, with the new part: {report['tests']['after']}", flush=True)
            timing["heldEdited"] = round(time.time() - t)
            if BASELINES and "--check" not in sys.argv:
                t = time.time()
                try:
                    report["baselines"] = baselines(layer, cols, W, samples[best["sample"]], examples, best, held)
                    print(f"[write] baselines on the same held-out days: {report['baselines']}", flush=True)
                except Exception as err:  # a control must never cost the write itself
                    report["baselines"] = {"error": str(err)}
                    print(f"[write] baselines failed: {err}", flush=True)
                timing["baselines"] = round(time.time() - t)
    report["heldUnedited"] = before  # always kept (the rollback check reads it at the next write)
    if not best:
        report["passed"] = False
        report["reason"] = ("every setting changed plain text too much" if not ok else
                            "no setting did better on validation than the layer as it is, without lowering one answer (not tested on the held-out days)")
        if ONLY:
            report["reason"] = f"targeted on {'/'.join(ONLY)}: " + report["reason"]
        if "--dry" not in sys.argv and (AUTO or not ONLY):  # still move on: the next write tests on the days after these
            write_state(held_days[-1])
    else:
        report.update({"heldUnedited": before, "heldEdited": after, "plainKL": round(kl, 4)})
        if "--dry" not in sys.argv and (AUTO or not ONLY):  # the next write tests on the days after these
            write_state(held_days[-1])
        # The bar is what's live now: the current patch, if one is served, else the model as downloaded.
        bar = max(before["balanced"], live["balanced"]) if live else before["balanced"]
        report["passed"] = after["balanced"] >= bar + MARGIN and kl <= 0.03
        if ONLY:  # its own answers up by the margin, and the layer as a whole no worse
            ref = live if live else before
            report["only"] = {"answers": ONLY, "before": on_only(ref), "after": on_only(after)}
            report["passed"] = on_only(after) >= on_only(ref) + MARGIN and after["balanced"] >= bar - MAX_DROP and kl <= 0.03
        if WATER and water_after is not None:
            report["water"] = {"live": water_ref, "after": water_after, "maxDrop": WATER_DROP, "n": len(WATER)}
            if water_after < water_ref - WATER_DROP:
                report["passed"] = False
                report["waterRefused"] = True
            print(f"[write] water gate: 'nothing' at the water's edge {water_ref} -> {water_after} ({'refused' if report.get('waterRefused') else 'kept'})", flush=True)
        report["reason"] = (f"held-out {held_day}: balanced accuracy {before['balanced']} unedited"
                            + (f", {live['balanced']} with live v{report.get('liveVersion')}" if live else "")
                            + f" -> {after['balanced']} with " + (f"v{report.get('liveVersion')} + the new part" if live else "the new part")
                            + f" ({'beats' if report['passed'] else 'does not beat'} "
                            + ("the live layer" if live else "the unedited layer") + f" by {MARGIN})")
        if ONLY:
            report["reason"] = (f"held-out {held_day}, targeted on {'/'.join(ONLY)}: right {report['only']['before']} -> {report['only']['after']}"
                                + f" ({'beats' if report['only']['after'] >= report['only']['before'] + MARGIN else 'does not beat'} it by {MARGIN});"
                                + f" all answers {bar} -> {after['balanced']} (may fall by at most {MAX_DROP})")
        os.makedirs(PATCHES, exist_ok=True)
        versions = [int(os.path.basename(f).split("-v")[1].split(".")[0]) for f in glob.glob(os.path.join(PATCHES, f"{LAYER}-v*.pt"))]
        v = max(versions, default=0) + 1
        fname = f"{LAYER}-v{v}.pt"
        # The stack: the live patch's parts (as served) plus this write's part.
        report["stack"] = (live_meta["stack"] if live_meta and live_parts else []) + [v]
        report["parts"] = len(live_saved) + 1
        if "--dry" not in sys.argv:
            parts = [dict(pt) for pt in live_saved] + [{"layer": layer, "cols": cols, "dW": W.half(), "version": v}]
            torch.save({"parts": parts, "report": report}, os.path.join(PATCHES, fname))
            report["version"], report["file"] = v, fname
            if report["passed"]:
                with open(os.path.join(PATCHES, f"{LAYER}-current.json"), "w", encoding="utf8") as f:
                    json.dump({"file": fname, "version": v, "ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "heldDays": held_days, "held": after,
                               "heldLive": live, "heldUnedited": before, "stack": report["stack"], "parts": report["parts"]}, f, indent=1)
    if AUTO and ONLY and "--dry" not in sys.argv:
        try:
            report["targets"] = note_targets(ONLY, bool(report.get("passed")), learn)
        except Exception as err:
            print(f"[write] could not keep the targets: {err}", flush=True)
    if tests and "--dry" not in sys.argv:
        try:
            with open(TESTS_HISTORY, "a", encoding="utf8") as f:
                f.write(json.dumps({"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "version": report.get("version"), "passed": report.get("passed"),
                                    "only": ONLY or None, **{k: v for k, v in report["tests"].items()}}) + "\n")
        except Exception as err:
            print(f"[write] could not keep the test scores: {err}", flush=True)
    report["timing"] = timing
    report["secs"] = round(time.time() - t0)
    os.makedirs(PATCHES, exist_ok=True)
    if report.get("version"):  # a saved version's report sits beside it (learn/nightlyWrite.js reads the newest)
        with open(os.path.join(PATCHES, f"{LAYER}-v{report['version']}.json"), "w", encoding="utf8") as f:
            json.dump(report, f, indent=1)
    # Every run, passed, refused or dry, also keeps its own report and candidate weights
    # (runs/<layer>-<time>[-dry].json/.pt), so a refused lesson can still be studied later.
    try:
        save_run(rid, report, layer, cols, T, examples, kept)
    except Exception as err:  # keeping the record must never cost the write itself
        print(f"[write] could not keep the run's weights: {err}", flush=True)
        save_run(rid, report)
    if "--dry" not in sys.argv:  # the evidence ledger, rebuilt from every write's report (cortex/ledger.py)
        try:
            import ledger
            ledger.rebuild(LAYER)
        except Exception as err:
            print(f"[write] could not rebuild the ledger: {err}", flush=True)
    if (report.get("passed") or (report.get("rollback") or {}).get("done")) and arg("reload") and "--dry" not in sys.argv:  # apply it in the live model service
        try:
            import urllib.request
            req = urllib.request.Request(arg("reload").rstrip("/") + "/reload", data=json.dumps({"layers": [LAYER]}).encode(),
                                         headers={"Content-Type": "application/json"}, method="POST")
            urllib.request.urlopen(req, timeout=120).read()
            report["applied"] = True
        except Exception as err:  # the patch stays current on disk: the service applies it at its next start
            report["applied"], report["reloadError"] = False, str(err)
    print("[write] RESULT " + json.dumps({k: report.get(k) for k in ("layer", "only", "picked", "tests", "version", "passed", "reason", "heldUnedited", "heldLive", "heldEdited",
                                                                      "plainKL", "stack", "baselines", "rollback", "applied", "timing", "secs")}), flush=True)


if __name__ == "__main__":
    main()
