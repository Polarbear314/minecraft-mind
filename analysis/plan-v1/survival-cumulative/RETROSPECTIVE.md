# Survival-first cumulative learning — evidence ledger and retrospective (2026-12-01 UTC)

Session "MindBot — cumulative Survival" (new mission owner). Brief:
`C:/Users/hrisch/Documents/mindbot-survival-cumulative-mission-20261130.md`.

## 0. Ownership and state, verified independently at takeover (~01:15Z 12-01)

**Worktree.** `.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`.
- HEAD e1d97f0: the prior owner's "relinquished" commit.
- Dirty state: only three pre-existing untracked paths, which belong to other work and are left alone.

**Processes.** No java (Minecraft), MindBot node, layer_service or trainer is running.
- The only python processes are the unrelated Hermes tool (hermes_cli, browser_harness).
- The GPU (RTX 3060 12 GB) has about 1 GB in use, which is the display, not a trainer.

**Locks.**
- `logs/layers/write/` holds only `write.lock.*-released-*` records. The last one is loop-rethink, released 2026-12-01T01:03:01Z.
- No active `write.lock`.
- Other `*.lock` files are dead or released, or are world `session.lock` files of stopped servers.

**Scheduled tasks.** None found matching mind/minecraft/dream/survival.

**Live pointers** (`logs/layers/patches`; read only):

| Pointer | Points to | sha256 |
|---|---|---|
| `survivala-current.json` | `survival-a0-empty.pt` | 7726510224d6… |
| `gathera-current.json` | `gather-v5.pt` + `gather-a0-empty.pt` | e04be66a… + 7726510224d6… |
| `makea-current.json` | `make-a0-empty.pt` | 7726510224d6… |

- All three a0 files are byte-identical (the empty LoRA, B = 0).
- The legacy steering pointer `survival-current.json` still names v29 (11-24). Whether the live service reads it is irrelevant here: nothing live is touched.

**S1 lineage, by bytes:**

| Checkpoint | Path(s) | sha256 | Parent | Teacher / data |
|---|---|---|---|---|
| a0 | `sandbox/sp4/frozen/a0-survival-empty.pt` | 7726510224d659ce… | — | — |
| **S1** | `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` = `sandbox/sp3/adapters/survival-sp3-a1.pt` | **3706c477aebb98cd…** | a0 | C1 soft targets on Qwen-a0 SP2D states |
| S2 | `sandbox/sp4/s2/survival-sp4-S2.pt` | 424e332d04d62756… | S1 | C2 soft targets on S1's obstacle data + replay |
| S3 | `sandbox/sp5/s3/survival-sp5-S3.pt` | cbf46005eecc2ad7… | S2 | one-hot C2 argmin |
| C1 | `sandbox/sp4/frozen/C1-critic-trained.json` | 3150ffff… | — | SP2 random-behaviour outcomes |
| C2 | `sandbox/sp4/c2/C2.json` | 891502b6… | C1 | — |

- **Base:** Qwen3-1.7B. LoRA r16 / α32 / 8 blocks, served through `layer_service.py` (sha 4eca88fc…, five-rotation `rot` read-out), with layer `gather` and view `survivala`.
- **New sandbox `sandbox/sc/`:** a byte copy of `sandbox/sp5/server-flat` (world) and `sandbox/sp5/code` (service). The patch shas above were re-verified in the copy. SP5 itself is left immutable.

## 1. Evidence ledger: demonstrated vs hypothesis

| Claim | Status | Evidence |
|---|---|---|
| Qwen LoRA learned state-conditioned zombie avoidance (S1) in the flat arena | **Demonstrated** (64 matched; vs a0 −18.1, vs frequency control −6.3) | SP3 verdict |
| S1 transfers to fresh flat and natural (heightmap) arenas | **Demonstrated** (vs a0 and vs control, both p < 1e-3); still guard vs control fails; 2 deaths on natural terrain | SP4 Stage 1 |
| A second Survival update added obstacle (blocked-direction) skill | **Not demonstrated**, twice (S2 −0.62 p = .25; S3 −0.58 p = .20) | SP4E, SP5 |
| Sequential update retains avoidance | **Demonstrated** for S2 (U = −0.22) and S3 (U = +0.40) vs δ 1.5 | SP4E, SP5 |
| The learned critic "knows" obstacle escapes | **Demonstrated** on dev (C2 direct 1.25 vs S2 greedy 4.70) | SP5 DIAGNOSIS |
| Qwen distillation reproduces the critic's decision on obstacle states | **Failed** (argmax agreement 0.60 → 0.65, even with one-hot targets) | SP5 |
| S1 helps the full creature | **Not tested**: gate A STOP (11 % of S1 steps moved the body; 86 % of exposure had > 1.5 block height gap; false motor success) | LA integration |
| Native 3-D act choice changes 6-s harm | **Not detected** (dev p = .37, train p = .96); signal dilution (act fills 16 % of the window) is a likely contributor | native-3D, ACP §1 |
| Forced actions change harm causally | **Demonstrated, only harmful** (attack +10.6, sprintPerp +2.4 at 6 s); 69–81 % of walk/sprint calls blocked; moving-arm benefit not excluded (MDE ≈ 9–10 HP) | ACP |
| Gather candidate learned better gathering | **Not demonstrated** (−0.33, p = .19); objective defect: one constant baseline made every dig negative | loop rethink |
| Whole-creature model share > 70 % | **Never shown** (62.8 / 55.4 / 60.1 % loop rethink; 71.8 % pooled in native collection with 4/10 jobs < 70 % and 62 deaths) | loop rethink, native-3D |

## 2. Root-cause retrospective (what consumed data, and what the failures do and do not imply)

### S1 → full creature (3-D)
- **Observation:** S1 never saw height. Its text says "flat ground" even on the natural arena.
- **Action availability:** the axis walks are mostly blocked by real terrain (1-block rises need a jump; holes).
- **The motor lied:** it reported ok on blocked steps.
- **Priority:** hand flee, border, wander and the "look for food" Survival a0 answer shadow or replace model choices.

So the bridge result is an **interface/body mismatch**, not evidence about S1's weights. A faithful 3-D test would need new inputs (height, step facts), which is new learning, not a bridge.

### Native 3-D signal
- **Horizon:** the scored act fills only 16 % of its 6-s window, the first hit has a median of 10.5 s, and windows overlap. This attenuates any per-act effect to about ±0.25 HP, the size of the observed spread.
- **Body:** escape walks are mostly blocked, and climb lifts the body 3.9 % of the time.
- **What this does not show:** the null does **not** prove that no useful action exists. It shows that the scored contrast had no power on that body.

### SP4E / SP5 obstacle skill (closest relative of the new phase)
- The obstruction cost is real but **conditional and small**: about +2 HP, only for escape-direction moves with the zombie within about 5 blocks.
- Most collection states are not of that kind.
- The critic's per-act differences on typical states are a fraction of 1 HP, so the soft targets are near-flat (entropy 1.46 of max 1.61).
- Even with one-hot targets, Qwen's decisions barely moved (agreement 0.635 → 0.648).
- **Credible mechanism (hypothesis):** the training signal that distinguishes "blocked escape" from "free escape" is a small, rare, zombie-conditional conjunction. In 300 steps × 8 rows, half of them replay, it is too weak or rare for the LoRA to fit.
- **Not shown:** that Qwen cannot learn any direction-specific terrain fact.

### Gather loop rethink
- The objective (r − constant b) rewarded option kinds by their base rate, not by choice quality.
- Control authority was lost to hand Wander (25–32 %) and programmed exploration (11–13 %), not to the Gather adapter.

### Control
- Model share failed for structural reasons:
  - hand layers;
  - exploration slices;
  - the untrained Survival "look for food" holding most ticks.
- Learning a better Survival arbitration policy is relevant to authority but was not attempted here.

## 3. Why the chosen direction discriminates (not a rerun)
The second skill is **fire-hazard-aware evasion**: escape the zombie *without walking into fire* in a flat fire field (§ DESIGN).
1. **Same lineage, same body, same menu, same read-out as S1.** The only change is an observation superset: a factual fire-in-path line, present only when fire is in a path. Hazard-free situations render byte-identically to S1's training/test text, so the old-skill retention test is exactly S1's interface.
2. **The outcome is immediate and act-attributable.** Stepping into fire ignites the body that same step (server `Fire` ticks > 0), and the burn costs several HP inside the critic's 4-step window. This is unlike the obstacle cost, which was zombie-conditional and about +2, and unlike the native 6-s dilution.
3. **It needs a learned choice.** S1's preferred "away" direction is sometimes on fire, so S1 must pick a side step instead. Whether S1 already avoids fire zero-shot is **measured in dev before freezing**. If it already does, the skill is not needed and the line stops.
4. **It is diagnostic either way.**
   - If Qwen learns a strong, direct, direction-specific hazard from own-experience-trained critic targets, the obstacle failure is attributable to signal weakness or rarity.
   - If it does not, the bottleneck is the text-flag-to-direction mapping in distillation. That would be a concrete next decision, not a sweep.
5. **Survival relevance.** Lava, fire and campfire hazards are a real survival need. The creature's real deaths include environment deaths (loop-rethink candidate falls), and the menu is unchanged.

## 4. Scoped amendment record

| Original design | New mechanism | Observed reason | Scope | Rollback |
|---|---|---|---|---|
| S1 situation text (zombie, health, blocked) | + one factual sentence only when fire is in a walk path; + "I am on fire." only while burning | The new hazard must be observable; strict superset keeps old situations byte-identical | `sandbox/sc` env copy only | Delete `sandbox/sc`; S1 and all older envs untouched |
| C1 critic (8 obs + 5 act inputs) | C3 = C1 continued, 5 new zero-initialised inputs (4 fire-path flags, burning) | Credit for fire must be learnable; zero init makes C3 ≡ C1 at start | sandbox | C1 bytes frozen |
| — | Reset waits until the server reports the body not burning | Burn carry-over across episodes would contaminate the next episode | sandbox env | — |

The full-creature (3-D) interface is **not** changed in this phase. See DESIGN §7 for what is and is not tested there.
