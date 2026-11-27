"""CPU tests for the v1.20 preservation scorecard (preserve_data.py, preserve_eval.py) and the opt-in split v2.

Synthetic fixture rows only: no reserved evaluation, no real outcomes, no model. These test plumbing and math, not
learning.  Run: agent/.venv-laya/Scripts/python.exe agent/src/cortex/test_preserve.py
"""
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import preserve_data as pd  # noqa: E402
import preserve_eval as pe  # noqa: E402

PASSED, FAILED = [], []


def test(fn):
    try:
        fn()
        PASSED.append(fn.__name__)
    except Exception as e:  # noqa: BLE001
        FAILED.append(f"{fn.__name__}: {type(e).__name__}: {e}")
    return fn


def w(n):
    """A number as letters: fixtures must differ in words, since the family key ignores numbers."""
    s = ""
    n += 1
    while n:
        n, k = divmod(n - 1, 26)
        s = chr(97 + k) + s
    return s


def ts(day, minute, sec=0):
    return f"2026-11-{day:02d}T{minute // 60:02d}:{minute % 60:02d}:{sec:02d}.000Z"


def row(i, t, label, situation=None, keys=("pickup", "dig ahead", "nothing"), mcDay=100, why=None):
    gather = label != "nothing"
    return {"id": f"r{i}", "ts": t, "mcDay": mcDay, "label": label, "keys": list(keys), "acts": [f"act {k}" for k in keys],
            "job": "Gather job", "situation": situation or f"situation {w(i)}", "memories": [],
            "why": why or ("gathered, the pack grew, unharmed" if gather else "did something else, nothing bad came of it")}


def gather_rows(n_enc, per_enc, label, start_day=20, start_id=0, gap_min=30):
    out, i = [], start_id
    for e in range(n_enc):
        for k in range(per_enc):
            out.append(row(i, ts(start_day, e * gap_min + k // 20, (k % 20) * 3), label, situation=f"{label} set {w(start_id)} enc {w(e)} case {w(k)}"))
            i += 1
    return out


# ------------------------------------------------------------------ provenance / manifests
@test
def encounters_split_on_gap_death_and_rescue():
    rs = [row(0, ts(20, 0), "nothing"), row(1, ts(20, 5), "nothing"), row(2, ts(20, 30), "nothing"),
          row(3, ts(20, 31), "nothing"), row(4, ts(20, 33), "nothing")]
    enc = pd.encounters(rs)
    assert enc == ["E0001", "E0001", "E0002", "E0002", "E0002"], enc
    # a death at 20:32 and a rescue between rows break the encounter even inside the 10-min gap
    enc = pd.encounters(rs, breaks=[ts(20, 32)])
    assert enc == ["E0001", "E0001", "E0002", "E0002", "E0003"], enc


@test
def near_duplicate_families_collapse_numbers_and_case():
    a = row(0, ts(20, 0), "nothing", situation="Health 20, food 18. A Zombie 7 blocks away.")
    b = row(1, ts(20, 1), "nothing", situation="health 19, food 17.  a zombie 6 blocks away.")
    c = row(2, ts(20, 2), "pickup", situation="Health 20, food 18. A Zombie 7 blocks away.")
    assert pd.near_key(a) == pd.near_key(b)
    assert pd.near_key(a) != pd.near_key(c), "a different label is a different family"
    assert pd.exact_key(a) != pd.exact_key(b)


@test
def obs_version_by_switch_time():
    assert pd.obs_version("2026-11-26T14:14:17.999Z") == "v1"
    assert pd.obs_version("2026-11-26T14:14:18.000Z") == "v2"


@test
def unsupported_bucket_is_not_supported_with_counts():
    rs = gather_rows(2, 40, "pickup") + gather_rows(5, 20, "nothing", start_id=1000)
    m = pd.build_manifest(rs, role="gather", sources=[], cap=500)
    g = m["buckets"]["gather.gathering"]
    assert g["status"] == "NOT SUPPORTED", g
    assert g["support"]["unique"] == 80 and g["support"]["encounters"] == 2, g["support"]
    assert g["support"]["required"] == {"unique": 30, "encounters": 3}
    assert not g["cases"], "an unsupported bucket must carry no scorable cases"
    assert m["buckets"]["gather.restraint"]["status"] == "SUPPORTED"


@test
def repeated_abstentions_do_not_create_support():
    # 200 copies of one abstention moment in 5 encounters = 1 family: not 200 unique rows
    rs = []
    for i in range(200):
        rs.append(row(i, ts(20, (i // 40) * 30 + (i % 40) // 20, (i % 20) * 3), "nothing", situation="Dark cave. Health 20."))
    m = pd.build_manifest(rs, role="gather", sources=[], cap=500)
    r = m["buckets"]["gather.restraint"]
    assert r["support"]["unique"] == 1 and r["status"] == "NOT SUPPORTED", r["support"]
    assert m["dedup"]["nearDuplicatesDropped"] == 199


@test
def make_bucket_requires_outcome_evidence():
    mk = [dict(row(i, ts(25, i * 15), "craft planks", keys=("craft planks", "nothing")), why='the body did "craft planks" and it went fine (1.0)',
               outcome=1.0) for i in range(5)]
    mk.append(dict(row(9, ts(25, 200), "nothing", keys=("craft planks", "nothing")), outcome=None))
    m = pd.build_manifest(mk, role="make", sources=[], cap=500)
    b = m["buckets"]["make.craft"]
    assert b["status"] == "NOT SUPPORTED" and b["support"]["unique"] == 5, b
    assert m["excluded"]["noBucket"] == 1


@test
def exclusions_window_and_confirmation_separation():
    rs = gather_rows(8, 10, "nothing", start_day=20) + gather_rows(4, 10, "nothing", start_day=21, start_id=500)
    rs.append(row(999, "2026-11-26T23:58:00.000Z", "nothing", situation="after the consumed cut"))
    rs.append(row(998, ts(20, 1), "nothing", situation="too early day", mcDay=50))
    m = pd.build_manifest(rs, role="gather", sources=[], cap=500, mcday_min=77, exclude_from="2026-11-26T23:57:02.823Z",
                          confirm_from="2026-11-21T00:00:00.000Z")
    assert m["excluded"]["afterExcludeFrom"] == 1 and m["excluded"]["beforeMcDayMin"] == 1, m["excluded"]
    dev = {c["id"] for c in m["buckets"]["gather.restraint"]["cases"]}
    conf = set(m["confirmation"]["ids"])
    assert dev and conf and not (dev & conf)
    assert all(c["ts"] < "2026-11-21" for c in m["buckets"]["gather.restraint"]["cases"])
    assert m["confirmation"]["scored"] is False


@test
def manifest_records_provenance_and_is_stable():
    rs = gather_rows(4, 15, "pickup") + gather_rows(4, 15, "nothing", start_id=1000)
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, "gather-rows-x.jsonl")
        with open(f, "w", encoding="utf8") as o:
            o.write("\n".join(json.dumps(r) for r in rs))
        src = pd.source_entries([f])
        m1 = pd.build_manifest(rs, role="gather", sources=src, cap=500)
        m2 = pd.build_manifest(list(reversed(rs)), role="gather", sources=src, cap=500)
        assert src[0]["sha256"] and src[0]["rows"] == len(rs)
        assert pd.manifest_hash(m1) == pd.manifest_hash(m2), "construction must not depend on input order"
        c = m1["buckets"]["gather.gathering"]["cases"][0]
        for k in ("id", "family", "encounter", "obs", "promptKeys", "right", "rightAny", "bucket", "ts", "mcDay"):
            assert k in c, k
        p = os.path.join(d, "m.json")
        pd.save_manifest(m1, p)
        assert pd.manifest_hash(pd.load_manifest(p)) == pd.manifest_hash(m1)


@test
def cap_spreads_across_encounters():
    rs = gather_rows(5, 100, "nothing")
    m = pd.build_manifest(rs, role="gather", sources=[], cap=50)
    cs = m["buckets"]["gather.restraint"]["cases"]
    per = {}
    for c in cs:
        per[c["encounter"]] = per.get(c["encounter"], 0) + 1
    assert len(cs) == 50 and sorted(per.values()) == [10] * 5, per


# ------------------------------------------------------------------ split v2 (opt-in trainer correction)
@test
def split_v2_groups_val_by_encounter_and_buffers_held():
    rs = []
    for e in range(30):
        day = 100 + e // 3
        for k in range(6):
            rs.append(row(e * 10 + k, ts(20 + e // 10, (e % 10) * 60 + k), "nothing" if k % 2 else "pickup",
                          situation=f"enc {w(e)} k {w(k)}", mcDay=day))
    s = pd.split_v2(rs, held_from=108)
    enc = dict(zip([r["id"] for r in rs], pd.encounters(sorted(rs, key=lambda r: r["ts"]))))
    tr = {enc[r["id"]] for r in s["train"]}
    va = {enc[r["id"]] for r in s["val"]}
    he = {enc[r["id"]] for r in s["held"]}
    assert not (tr & va) and not (tr & he) and not (va & he), "an encounter crossed splits"
    assert va, "validation must exist"
    assert all(r["mcDay"] >= 108 for r in s["held"]) and all(r["mcDay"] < 108 for r in s["train"] + s["val"])
    assert s["report"]["bufferEncounters"] >= 1
    last_train = max(r["ts"] for r in s["train"] + s["val"])
    first_held = min(r["ts"] for r in s["held"])
    buf = s["report"]["bufferIds"]
    assert buf and all(last_train < b < first_held for b in s["report"]["bufferTs"]), s["report"]


@test
def split_v2_drops_duplicate_families_across_splits():
    rs = [row(0, ts(20, 0), "nothing", situation="Dark. Health 20.", mcDay=100),
          row(1, ts(20, 1), "pickup", situation="tree near", mcDay=100),
          row(2, ts(20, 60), "nothing", situation="mid", mcDay=101),
          row(3, ts(20, 120), "pickup", situation="other", mcDay=102),
          row(4, ts(21, 0), "nothing", situation="dark. health 19.", mcDay=110),  # same family as r0
          row(5, ts(21, 1), "pickup", situation="held only", mcDay=110)]
    s = pd.split_v2(rs, held_from=110, buffer=0)
    held_ids = {r["id"] for r in s["held"]}
    assert "r4" not in held_ids and "r5" in held_ids, held_ids
    assert s["report"]["crossSplitFamiliesDropped"] == 1
    assert s["report"]["leakage"] == {"sharedIds": 0, "sharedFamilies": 0, "sharedEncounters": 0}


@test
def split_v2_is_deterministic_and_reports_before_after():
    rs = gather_rows(12, 8, "nothing") + gather_rows(12, 8, "pickup", start_id=5000, start_day=21)
    for r in rs:
        r["mcDay"] = 100 if r["ts"] < "2026-11-21" else 120
    a = pd.split_v2(rs, held_from=120)
    b = pd.split_v2(list(reversed(rs)), held_from=120)
    assert [r["id"] for r in a["val"]] == [r["id"] for r in b["val"]]
    for k in ("before", "after"):
        assert {"rows", "unique", "encounters", "byClass"} <= set(a["report"][k]), a["report"][k]


# ------------------------------------------------------------------ metrics
def res(i, bucket, enc, probs, right="nothing", right_any=None, ph="h", keys=None):
    keys = keys or list(probs)
    pick = max(probs, key=probs.get)
    ok = pick in right_any if right_any else pick == right
    return {"id": f"c{i}", "bucket": bucket, "encounter": enc, "promptHash": f"{ph}{i}", "keys": keys, "probs": probs,
            "pick": pick, "ok": ok, "obs": "v2", "right": right, "rightAny": right_any}


@test
def accuracy_and_skill_matrix():
    rs = [res(0, "b", "E1", {"nothing": .9, "pickup": .1}), res(1, "b", "E1", {"nothing": .2, "pickup": .8}),
          res(2, "c", "E2", {"nothing": .2, "pickup": .8}, right="pickup", right_any=["pickup"])]
    R = pe.skill_scores(rs)
    assert R["b"] == {"n": 2, "correct": 1, "acc": 0.5, "encounters": 1}, R
    assert R["c"]["acc"] == 1.0


@test
def paired_bootstrap_fixture():
    a = [True, True, False, False] * 5
    b = [True, False, False, False] * 5
    cl = [f"E{i // 4}" for i in range(20)]
    out = pe.paired_bootstrap(a, b, cl, n=500, seed=0)
    assert out["delta"] == -0.25, out
    assert out["lo"] <= -0.25 <= out["hi"]
    same = pe.paired_bootstrap(a, a, cl, n=200, seed=0)
    assert same == {"delta": 0.0, "lo": 0.0, "hi": 0.0, "clusters": 5, "n": 20, "boot": 200, "seed": 0}, same
    assert pe.paired_bootstrap([], [], [], n=10)["delta"] is None, "empty = undefined, not 0"


@test
def drift_identical_is_zero_and_flip_counts():
    A = [res(0, "b", "E1", {"nothing": .6, "pickup": .4}), res(1, "b", "E1", {"nothing": .3, "pickup": .7})]
    d = pe.drift(A, A)
    assert d["tvMean"] == 0.0 and d["klMean"] == 0.0 and d["flipRate"] == 0.0 and d["matched"] == 2, d
    B = [res(0, "b", "E1", {"nothing": .4, "pickup": .6}), res(1, "b", "E1", {"nothing": .3, "pickup": .7})]
    d = pe.drift(A, B)
    assert d["flips"] == 1 and abs(d["tvMean"] - 0.1) < 1e-9, d


@test
def drift_action_support_mismatch_is_reported_not_renormalized():
    A = [res(0, "b", "E1", {"nothing": .5, "pickup": .3, "dig ahead": .2})]
    B = [res(0, "b", "E1", {"nothing": .6, "pickup": .4})]
    d = pe.drift(A, B)
    assert d["matched"] == 0 and d["supportMismatch"] == 1 and d["tvMean"] is None, d


@test
def matched_check_refuses_text_or_obs_mismatch():
    A = [res(0, "b", "E1", {"nothing": .5, "pickup": .5})]
    B = [dict(A[0], promptHash="other")]
    errs = pe.check_matched(A, B)
    assert any("prompt" in e for e in errs), errs
    C = [dict(A[0], obs="v1")]
    assert any("obs" in e for e in pe.check_matched(A, C))
    D = [dict(A[0], id="zzz")]
    assert any("case ids" in e for e in pe.check_matched(A, D))
    assert pe.check_matched(A, A) == []


@test
def ties_are_explicit():
    r = res(0, "b", "E1", {"nothing": .5, "pickup": .5})
    assert pe.tie(r) is True
    assert pe.tie(res(1, "b", "E1", {"nothing": .6, "pickup": .4})) is False


@test
def scorecard_shows_per_skill_regression_and_serializes():
    inc = [res(i, "gather.restraint", f"E{i // 5}", {"nothing": .9, "pickup": .1}) for i in range(20)] + \
          [res(100 + i, "gather.gathering", f"G{i // 5}", {"nothing": .4, "pickup": .6}, right="pickup", right_any=["pickup"]) for i in range(20)]
    cand = [dict(r) for r in inc]
    for r in cand[20:]:  # collapse on gathering, restraint unchanged
        r.update(probs={"nothing": .7, "pickup": .3}, pick="nothing", ok=False)
    sc = pe.scorecard(inc, cand, inc_id={"name": "inc"}, cand_id={"name": "cand"}, n_boot=200)
    g = sc["perSkill"]["gather.gathering"]
    assert g["incumbent"]["acc"] == 1.0 and g["candidate"]["acc"] == 0.0 and g["delta"]["delta"] == -1.0, g
    assert sc["perSkill"]["gather.restraint"]["delta"]["delta"] == 0.0
    assert sc["regressions"] == ["gather.gathering"], sc["regressions"]
    assert sc["drift"]["role"] == "secondary: agreement is not competence"
    json.loads(json.dumps(sc))  # serializable


@test
def candidate_training_overlap_is_excluded():
    cases = [{"id": "a", "mcDay": 90}, {"id": "b", "mcDay": 120}]
    keep, dropped = pe.exclude_trained(cases, {"trainTo": 100})
    assert [c["id"] for c in keep] == ["b"] and dropped == 1
    keep, dropped = pe.exclude_trained(cases, {})
    assert len(keep) == 2 and dropped == 0


@test
def spec_identity_records_hashes():
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "x.pt")
        open(p, "wb").write(b"abc")
        s = pe.spec_identity({"name": "inc", "parts": p, "adapter": None})
        assert s["parts"]["sha256"] == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" and s["adapter"] is None, s


@test
def self_check_verdict_uses_predeclared_tolerance():
    A = [res(0, "b", "E1", {"nothing": .6, "pickup": .4})]
    B = [res(0, "b", "E1", {"nothing": .60005, "pickup": .39995})]
    v = pe.self_check(A, B)
    assert v["pass"] and v["tolerance"]["maxAbsProb"] == 1e-4
    C = [res(0, "b", "E1", {"nothing": .4, "pickup": .6})]
    assert not pe.self_check(A, C)["pass"]


if __name__ == "__main__":
    for f in FAILED:
        print("FAIL", f)
    print(f"{len(PASSED)}/{len(PASSED) + len(FAILED)} passed")
    sys.exit(1 if FAILED else 0)
