# SP4 status (transfer → added skill and retention → conditional integration)

- **19:46Z:** brief read in full; execution authority accepted.
- **19:47Z, freeze:** `sandbox/sp4/frozen/` (read-only, `MANIFEST.sha256`). S1 = 3706c477…, C1 = 3150ffff…; read back and identical to the sources.
- **19:49–19:53Z, worlds prepared:**
  - `server-flat` (copy of the SP2 arena world plus RA and a fresh RB with 847 pillars, seed 20261201);
  - `server-nat` (default terrain, seed 4404; heightmap 43,681 columns, about 72 % water).
- **19:57Z, incident:** one probe job ran on the flat server (a shell loop read an empty world name). It was voided (`probe-void-wrong-world/`). The fixes: the runner reads the world from the job, and `sp4env` refuses a job for the other world.
- **19:58–20:08Z, pilot probes (engineering controls):** valid.
  - N: unflagged walks 1.85 blocks per step, flagged 0.
  - RB: 1.90 and 0.
  - About 70 s per 4-episode job.
- **20:09Z:** Stage 1 protocol frozen (commit a69ce9a). Eligibility for O: 64 scenarios kept from 395 draws.
- **20:09Z → now:** `node sp4.js`, Stage 1, 42 jobs (R: 18 flat jobs, O: 24 natural jobs); about 140 s per job.
- **Stage 2 code is prepared but not run.** It starts only through `STAGE2-AUTHORIZED.json` after the Stage 1 branch rule, plus its own protocol freeze.
