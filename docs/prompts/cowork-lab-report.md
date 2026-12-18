# Prompt for Cowork: write the MindBot lab report

Copy everything below the line into Cowork. Give Cowork access to the folder `C:\Users\hrisch\Documents\minecraft-mind`.

---

You are writing a formal lab report on the minecraft-mind project (MindBot), a Minecraft creature that learns from its own experience. Write it the way a real scientific lab report is written: in full paragraphs of connected prose, past tense for what was done, present tense for what the results show. Do not use bullet points or numbered lists in the body of the report. Tables and one figure are allowed. Keep the language plain enough for an educated reader who does not know machine learning, and define each technical term the first time you use it.

## What to read first (read only; change nothing in the project)

Everything is under `C:\Users\hrisch\Documents\minecraft-mind`.

1. `docs/lab-report-interim-2026-11-22.md` (in the worktree `.claude/worktrees/keen-ardinghelli-44950b/docs/` if it is not in `docs/`). This is the interim report to rewrite. It has the facts and sources, but in bullet form.
2. `docs/design-three-layers-and-a-teacher.md`: the agreed architecture (three model layers on a reflex floor).
3. `docs/mission-2026-11-21-progress.md`: the offline experiments R1–R10. R4, R8, R9 and R10 matter most.
4. `docs/sandbox-plan-2026-11-22.md`, `docs/sandbox-plan-v2-2026-11-22.md`, and `docs/sandbox-plan-v3-2026-11-22.md` (the v3 plan may only be in `.claude/worktrees/blissful-herschel-b129a7/docs/`). These are the pre-registered sandbox trials and their results.
5. `sandbox/episodes-v3.jsonl` and `sandbox/report-v3.md` if it exists. For v3, ignore lines with `"smoke": true`; only episodes numbered 1 and up count. If v3 has finished (24 episodes), report its pre-registered verdict. If it hasn't, say clearly that it is interim and draw no verdict.
6. `logs/layers/write/survival-ledger.jsonl` (last few lines) and `logs/layers/patches/survival-current.json`: the live hourly writes and the current live patch.

Never open or quote `agent/.env` beyond the `STACK` and `SURVIVAL_MODE` lines, and never print any password.

## The figure

Include the existing diagram `docs/images/lab-report-agent.svg` (in the keen-ardinghelli worktree if not in `docs/images/`) as **Figure 1**, unchanged, with a full caption in prose. The caption should explain the subsumption stack (the Survive reflex floor, the built Survival layer, the planned Exploration and Creation layers, the hand-written fallback), and the sleep-time loop (log, label, write a patch, gate). If you can't embed the SVG, copy it beside the report and link it. Do not redraw it with different content. In particular, never show the old six-layer stack as the current design.

## Structure

Use these sections, in this order, each written as paragraphs:

1. **Title, date and authors** ("minecraft-mind project"; no personal names or emails).
2. **Abstract** (150–250 words): the question, the method in two sentences, the main offline result with its number and interval, the sandbox outcome so far, and the one-sentence conclusion.
3. **Introduction:** what MindBot is, why "learning from its own experience" is the question, and the project's four aims (learn; accumulate and retain; play better once validation reaches 0.7, sandbox first; do it honestly and safely). Mention that the architecture follows Rodney Brooks's subsumption idea.
4. **Methods:**
   - the creature and the three-layer stack (Figure 1), with what is built and what is still planned;
   - the learned Survival layer (Qwen2.5-3B, a weight patch at layer 34, acts scored by their own words, and why the letter read-out could not learn, R4);
   - how labels come from the creature's own logged outcomes, and how writes are gated;
   - the offline evaluation design (frozen fresh days, clustered bootstrap, controls);
   - the sandbox A/B design (arms, order, the fedAlive measure, the pre-registered pass rule).
5. **Results**, in subsections: offline learning and retention (R8, R9); sandbox v1; sandbox v2; sandbox v3; the live hourly writes. Put the key numbers in a small table per subsection and describe them in prose. Give every comparison its 95% interval or p-value where the source has one.
6. **Discussion:** does the creature show signs of learning from experience? Weigh the evidence for and against in paragraphs. Separate "chooses better on logged moments" from "plays better in the world".
7. **Limitations.**
8. **Current work and future directions:** what is running now, and where the project is headed (finish v3; R11, teaching night-shelter moments with replay; re-confirm the 0.7 bar over several writes; build Exploration and Creation; the conditions for any trial on the real creature).
9. **References to project files:** a short list of the source files used. This is the only list allowed.

## Rules

- Every number must come from a file you read. If you can't find a number, leave it out and say it is missing. Don't estimate.
- Report failures as plainly as successes. v1 was stopped and not concluded; v2 did not pass.
- Don't call anything "established" or "proven" unless its pre-registered test passed.
- Target length: about 2,500–3,500 words plus tables.
- Deliver a Word document (`MindBot-lab-report-<date>.docx`) with Figure 1 embedded. Also save a Markdown copy at `docs/lab-report-<date>.md` if you are allowed to write in the project; otherwise give it to me in the chat.
