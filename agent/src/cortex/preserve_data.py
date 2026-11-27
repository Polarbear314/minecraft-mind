"""v1.20 preservation scorecard, data half: frozen, provenance-aware manifests and the opt-in split v2. Pure; CPU only.

Authorization: C:/Users/hrisch/Documents/mindbot-preservation-scorecard-execution-authorization-20261127.md.
Reuses, not replaces:
  - gatherPreflight.js: the exact-duplicate key (situation, keys, label) and the 10-minute encounter gap, plus its
    support rule (>= 30 unique rows from >= 3 encounters), applied here per skill bucket BEFORE any scoring;
  - cumulative_eval.py: frozen ids, duplicates dropped, clustered uncertainty (clusters are encounters here).

Definitions (declared before any model was scored):
  - Encounter: consecutive rows less than 10 minutes apart. A death or rescue time also starts a new encounter.
    This is a HEURISTIC: a timestamp grouping does not prove independence; it is the best provenance we log.
  - Duplicate family ("near" key): label + sorted keys + situation lowercased, every number replaced by '#',
    whitespace collapsed. The earliest row of a family represents it; later members are dropped (counted), so
    repeated abstentions cannot create support.
  - Skill buckets (no others are invented):
      gather.gathering  label = a gathering act ("gathered, the pack grew, unharmed" within 30 s);
      gather.restraint  label = "nothing" (either "gathered, then hurt" or the 1-in-5 quiet convention, broken down);
      make.craft        label = a craft/place act with a recorded outcome (the row's `outcome` field).
    Survival is NOT a bucket until v1.15's protected score has closed under its own rule.
  - Observation schema: v1 before 2026-11-26T14:14:18Z (the v1.8 switch), v2 from then.
"""
import collections
import hashlib
import json
import os
import re
from datetime import datetime

GAP_MS = 10 * 60 * 1000
OBS_V2_FROM = "2026-11-26T14:14:18Z"
SUPPORT = {"unique": 30, "encounters": 3}
BUCKETS = {"gather": ["gather.gathering", "gather.restraint"], "make": ["make.craft"]}


def ms(t):
    return datetime.fromisoformat(t.replace("Z", "+00:00")).timestamp() * 1000


def read_jsonl(p):
    out = []
    with open(p, encoding="utf8") as f:
        for line in f:
            try:
                out.append(json.loads(line))
            except Exception:  # noqa: BLE001  (a torn last line)
                pass
    return out


def read_rows(dir_, prefix):
    rows = {}
    files = sorted(f for f in os.listdir(dir_) if f.startswith(prefix) and f.endswith(".jsonl"))
    for f in files:
        for r in read_jsonl(os.path.join(dir_, f)):
            if r.get("mcDay"):
                rows[r["id"]] = r
    return sorted(rows.values(), key=lambda r: (r["ts"], r["id"])), [os.path.join(dir_, f) for f in files]


def sha256_file(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def source_entries(files):
    return [{"path": os.path.abspath(f).replace("\\", "/"), "sha256": sha256_file(f), "bytes": os.path.getsize(f),
             "rows": sum(1 for r in read_jsonl(f) if r.get("mcDay"))} for f in sorted(files)]


def obs_version(t):
    return "v2" if ms(t) >= ms(OBS_V2_FROM) else "v1"


def exact_key(r):
    return f"{r.get('situation')}\u0000{'|'.join(r.get('keys') or [])}\u0000{r.get('label')}"


def near_key(r):
    s = re.sub(r"\s+", " ", re.sub(r"-?\d+(\.\d+)?", "#", str(r.get("situation", "")).lower())).strip()
    return f"{r.get('label')}\u0000{'|'.join(sorted(r.get('keys') or []))}\u0000{s}"


def family_id(r):
    return "F" + hashlib.md5(near_key(r).encode()).hexdigest()[:10]


def encounters(rows, breaks=()):
    """Encounter id per row (rows sorted by ts): a new one after a > 10-min gap or a death/rescue time in between."""
    br = sorted(ms(b) for b in breaks)
    out, n, prev, j = [], 0, None, 0
    for r in rows:
        t = ms(r["ts"])
        assert prev is None or t >= prev, "rows must be sorted by ts"
        new = prev is None or t - prev > GAP_MS
        while j < len(br) and br[j] <= t:
            if prev is not None and br[j] > prev:
                new = True
            j += 1
        if new:
            n += 1
        out.append(f"E{n:04d}")
        prev = t
    return out


def bucket_of(role, r):
    if role == "gather":
        return "gather.restraint" if r.get("label") == "nothing" else "gather.gathering"
    if role == "make":
        return "make.craft" if r.get("label") != "nothing" and r.get("outcome") is not None else None
    return None


def case_of(role, r, bucket, enc):
    gather_any = [k for k in r["keys"] if k != "nothing"] if (role == "gather" and r["label"] != "nothing") else None
    return {"id": r["id"], "ts": r["ts"], "mcDay": r["mcDay"], "bucket": bucket, "family": family_id(r), "encounter": enc,
            "obs": obs_version(r["ts"]), "source": r.get("source"), "why": r.get("why"), "outcome": r.get("outcome"), "label": r["label"],
            "right": r["label"], "rightAny": gather_any, "keys": r["keys"], "promptKeys": list(r["keys"]), "acts": r["acts"],
            "job": r.get("job", ""), "situation": r.get("situation", ""), "memories": r.get("memories") or [], "set": bucket}


def support_of(cases):
    u, e = len(cases), len({c["encounter"] for c in cases})
    return {"unique": u, "encounters": e, "required": dict(SUPPORT), "ok": u >= SUPPORT["unique"] and e >= SUPPORT["encounters"]}


def spread_by_encounter(cases, cap):
    """Round-robin over encounters (time order), each encounter's cases in time order, up to `cap`."""
    by = collections.OrderedDict()
    for c in sorted(cases, key=lambda c: (c["ts"], c["id"])):
        by.setdefault(c["encounter"], []).append(c)
    queues = [list(v) for v in by.values()]
    out = []
    while len(out) < cap and any(queues):
        for q in queues:
            if q and len(out) < cap:
                out.append(q.pop(0))
    return sorted(out, key=lambda c: (c["ts"], c["id"]))


def build_manifest(rows, role, sources, cap=400, mcday_min=None, exclude_from=None, confirm_from=None, breaks=(),
                   exclusions_note=None):
    rows = sorted({r["id"]: r for r in rows}.values(), key=lambda r: (r["ts"], r["id"]))
    excluded = {"beforeMcDayMin": 0, "afterExcludeFrom": 0, "noBucket": 0}
    kept = []
    for r in rows:
        if mcday_min is not None and r["mcDay"] < mcday_min:
            excluded["beforeMcDayMin"] += 1
        elif exclude_from is not None and ms(r["ts"]) >= ms(exclude_from):
            excluded["afterExcludeFrom"] += 1
        else:
            kept.append(r)
    enc = encounters(kept, breaks)
    seen_exact, seen_near, reps = set(), set(), []
    exact_d = near_d = 0
    for r, e in zip(kept, enc):
        b = bucket_of(role, r)
        if b is None:
            excluded["noBucket"] += 1
            continue
        ek, nk = exact_key(r), near_key(r)
        if nk in seen_near:
            near_d += 1
            exact_d += ek in seen_exact
            continue
        seen_exact.add(ek)
        seen_near.add(nk)
        reps.append(case_of(role, r, b, e))
    conf = [c for c in reps if confirm_from is not None and ms(c["ts"]) >= ms(confirm_from)]
    dev = [c for c in reps if not (confirm_from is not None and ms(c["ts"]) >= ms(confirm_from))]
    buckets = {}
    for b in BUCKETS[role]:
        cs = [c for c in dev if c["bucket"] == b]
        sup = support_of(cs)
        entry = {"status": "SUPPORTED" if sup["ok"] else "NOT SUPPORTED", "support": sup, "cases": spread_by_encounter(cs, cap) if sup["ok"] else []}
        if b == "gather.restraint":
            entry["byWhy"] = dict(collections.Counter(re.sub(r"\d", "#", str(c["why"])) for c in cs))
        entry["obs"] = dict(collections.Counter(c["obs"] for c in cs))
        # source authority: "asked" = the question the live layer was really asked; "rebuilt" = reconstructed for days
        # before questions were logged (its prompt may differ from what the live layer saw); "experience" = Make's own.
        entry["source"] = dict(collections.Counter(str(c.get("source")) for c in cs))
        entry["selectedSource"] = dict(collections.Counter(str(c.get("source")) for c in entry["cases"]))
        buckets[b] = entry
    return {"schema": "preserve-manifest/1", "role": role, "sources": sources, "rowsIn": len(rows),
            "boundaries": {"mcDayMin": mcday_min, "excludeFrom": exclude_from, "confirmFrom": confirm_from, "obsV2From": OBS_V2_FROM},
            "definitions": {"encounterGapMs": GAP_MS, "breaks": len(breaks), "family": "label + sorted keys + situation (lowercase, numbers -> #)",
                            "support": SUPPORT, "selection": f"round-robin over encounters in time order, cap {cap} per bucket"},
            "excluded": excluded, "exclusionsNote": exclusions_note,
            "dedup": {"nearDuplicatesDropped": near_d, "ofWhichExact": exact_d, "families": len(reps)},
            "buckets": buckets,
            "confirmation": {"ids": sorted(c["id"] for c in conf), "scored": False,
                             "support": {b: support_of([c for c in conf if c["bucket"] == b]) for b in BUCKETS[role]},
                             "note": "kept untouched: never scored while building or debugging this harness"}}


def manifest_hash(m):
    m = {k: v for k, v in m.items() if k not in ("builtAt", "hash")}
    return hashlib.sha256(json.dumps(m, sort_keys=True).encode()).hexdigest()


def save_manifest(m, path):
    m = dict(m, hash=manifest_hash(m))
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "w", encoding="utf8") as f:
        json.dump(m, f, indent=1)
    return m["hash"]


def load_manifest(path):
    with open(path, encoding="utf8") as f:
        m = json.load(f)
    if "hash" in m:
        assert m["hash"] == manifest_hash(m), f"manifest {path} changed after freezing"
    return m


# ------------------------------------------------------------------ provenance from the live logs (read only)
def death_times(logs):
    """Port of adapterDream.js deathTimes(): a death event, or health <= 6 then 20 within 30 s; de-duplicated in 20 s."""
    out = set()
    for f in sorted(x for x in os.listdir(logs) if re.match(r"^ticks-\d{4}-\d\d-\d\d\.jsonl$", x)):
        p = None
        with open(os.path.join(logs, f), encoding="utf8") as fh:
            for line in fh:
                if '"health"' not in line and '"death"' not in line:
                    continue
                try:
                    t = json.loads(line)
                except Exception:  # noqa: BLE001
                    continue
                if t.get("event") == "death":
                    out.add(t["ts"])
                    continue
                if t.get("health") is None:
                    continue
                if p and p.get("health") is not None and p["health"] <= 6 and t["health"] == 20 and ms(t["ts"]) - ms(p["ts"]) < 30000:
                    out.add(p["ts"])
                p = t
    ts = sorted(out)
    return [t for i, t in enumerate(ts) if i == 0 or ms(t) - ms(ts[i - 1]) > 20000]


def rescue_times(logs):
    """The time of each logged rescue's teleport command (logs/rescue-*.log, '> tp MindBot ...')."""
    out = []
    for f in sorted(x for x in os.listdir(logs) if re.match(r"^rescue-.*\.log$", x)):
        with open(os.path.join(logs, f), encoding="utf8", errors="replace") as fh:
            for line in fh:
                m = re.match(r"^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) > tp MindBot", line)
                if m:
                    out.append(m.group(1))
                    break
    return sorted(out)


# ------------------------------------------------------------------ opt-in trainer split v2
def _cls(role, r):
    return ("nothing" if r["label"] == "nothing" else "gather") if role == "gather" else r["label"]


def _part(role, rows, enc_of):
    return {"rows": len(rows), "unique": len({near_key(r) for r in rows}), "encounters": len({enc_of[r["id"]] for r in rows}),
            "byClass": dict(collections.Counter(_cls(role, r) for r in rows))}


def split_v2(rows, held_from, held_to=None, breaks=(), val_share=0.1, buffer=1, role="gather"):
    """Encounter-grouped, family-deduplicated split. Chronological: held = encounters wholly on days >= held_from.
    An encounter spanning the boundary is dropped; the last `buffer` training-side encounters before held are dropped
    (separating gap); validation = whole training-side encounters chosen by a hash of their first row id (fixed
    before any model is scored); a duplicate family stays in the split of its earliest row, later members dropped."""
    rows = sorted({r["id"]: r for r in rows}.values(), key=lambda r: (r["ts"], r["id"]))
    enc = encounters(rows, breaks)
    enc_of = {r["id"]: e for r, e in zip(rows, enc)}
    members = collections.OrderedDict()
    for r, e in zip(rows, enc):
        members.setdefault(e, []).append(r)
    hi = held_to if held_to is not None else 10 ** 9
    side = {}
    for e, rs in members.items():
        days = [r["mcDay"] for r in rs]
        if all(held_from <= d <= hi for d in days):
            side[e] = "held"
        elif all(d < held_from for d in days):
            side[e] = "train"
        elif all(d > hi for d in days):
            side[e] = "after"
        else:
            side[e] = "boundary"
    train_encs = [e for e in members if side[e] == "train"]
    buf = train_encs[-buffer:] if buffer > 0 and any(side[e] == "held" for e in members) else []
    for e in buf:
        side[e] = "buffer"
    train_encs = [e for e in train_encs if side[e] == "train"]
    k = max(1, round(val_share * len(train_encs))) if len(train_encs) >= 2 else 0
    val_encs = set(sorted(train_encs, key=lambda e: hashlib.md5(members[e][0]["id"].encode()).hexdigest())[:k])
    for e in val_encs:
        side[e] = "val"
    out = {"train": [], "val": [], "held": []}
    fam_split, near_d, cross = {}, 0, set()
    for r in rows:
        s = side[enc_of[r["id"]]]
        if s not in out:
            continue
        nk = near_key(r)
        if nk in fam_split:
            if fam_split[nk] == s:
                near_d += 1
            else:
                cross.add(nk)
            continue
        fam_split[nk] = s
        out[s].append(r)

    def ids(s):
        return {r["id"] for r in out[s]}, {near_key(r) for r in out[s]}, {enc_of[r["id"]] for r in out[s]}
    sets = {s: ids(s) for s in out}
    pairs = [("train", "val"), ("train", "held"), ("val", "held")]
    leak = {"sharedIds": sum(len(sets[a][0] & sets[b][0]) for a, b in pairs),
            "sharedFamilies": sum(len(sets[a][1] & sets[b][1]) for a, b in pairs),
            "sharedEncounters": sum(len(sets[a][2] & sets[b][2]) for a, b in pairs)}
    report = {"heldFrom": held_from, "heldTo": held_to, "valShare": val_share, "buffer": buffer, "breaks": len(breaks),
              "before": _part(role, rows, enc_of), "after": _part(role, out["train"] + out["val"] + out["held"], enc_of),
              "splits": {s: _part(role, out[s], enc_of) for s in out},
              "boundaryEncountersDropped": sum(1 for e in members if side[e] == "boundary"),
              "afterHeldEncountersDropped": sum(1 for e in members if side[e] == "after"),
              "bufferEncounters": len(buf), "bufferIds": buf, "bufferTs": [r["ts"] for e in buf for r in members[e]],
              "nearDuplicatesDropped": near_d, "crossSplitFamiliesDropped": len(cross), "leakage": leak}
    return {**out, "report": report}
