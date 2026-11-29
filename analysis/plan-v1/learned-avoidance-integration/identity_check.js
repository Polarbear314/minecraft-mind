// Served-identity and influence check for the sandbox service :3015 (COMPATIBILITY.md, gate A4/A5). Read-only against the service.
//   node identity_check.js [out.json]
// 1. /health names survivala=a0, survivals1=S1, gathera=v5+a0, makea=a0.
// 2. Replays logged SP4 Stage-1 Qwen steps (trained = S1, init = a0; rot read-out, the exact logged situation and acts) through the
//    bridge's own request builder: probabilities must match the logged ones (|diff| <= 0.02 per act; argmax equal) -> the frozen bytes are
//    what answers, through the same prompt/read-out.
// 3. Influence: on the same situations S1 and a0 differ (mean TV > 0.05), so the adapter is not an alias serving empty weights.
// 4. Isolation: a0 answers asked before and after a burst of S1 requests are identical (swapping views cannot mutate the other).
// 5. The live service :3010 /health is read before and after and must be unchanged.
const fs = require('fs');
const path = require('path');
const SVC = 'http://127.0.0.1:3015'; const LIVE = 'http://127.0.0.1:3010';
process.env.MINDBOT_AVOID_BRIDGE = 's1';
const ml = require('C:/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/la-bridge/agent/src/brain/modelLayers');
const EVAL = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp4/eval';
const health = async (u) => { try { return await (await fetch(`${u}/health`)).json(); } catch (e) { return { error: e.message }; } };
async function ask(view, situation) {
  const body = { layer: 'gather', view, scoring: 'rot', job: ml.QJOB, situation, memories: [], acts: ml.QACTS };
  const j = await (await fetch(`${SVC}/choose`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  if (j.error) throw new Error(j.error); return j;
}
function steps(file, n) {
  const out = [];
  for (const line of fs.readFileSync(path.join(EVAL, file), 'utf8').split('\n')) {
    if (!line.trim()) continue; const ep = JSON.parse(line);
    for (const s of ep.steps || []) if (s.qprobs && s.raw && s.raw.zombie) { out.push({ ep: ep.id, t: s.t, raw: s.raw, qprobs: s.qprobs, patch: s.patch }); break; }
    if (out.length >= n) break;
  }
  return out;
}
const argmax = (p) => p.indexOf(Math.max(...p));
const tv = (p, q) => 0.5 * p.reduce((s, x, i) => s + Math.abs(x - q[i]), 0);
(async () => {
  const out = { at: new Date().toISOString(), live0: await health(LIVE), sandbox0: await health(SVC) };
  const P = out.sandbox0.patches || {};
  out.servedOk = P.survivala === 'a0' && P.survivals1 === 'S1' && P.gathera === 'v5+a0' && P.makea === 'a0';
  const rows = [];
  const files = fs.readdirSync(EVAL).sort(); const pickF = (arm) => files.filter((f) => f.endsWith(`-${arm}.jsonl`)).slice(0, 3);
  for (const [file, view, want] of [...pickF('trained').map((f) => [f, 'survivals1', 'S1']), ...pickF('init').map((f) => [f, 'survivala', 'a0'])]) {
    for (const s of steps(file, 8)) {
      const situation = ml.s1Situation(s.raw); const j = await ask(view, situation);
      const md = Math.max(...j.probs.map((x, i) => Math.abs(x - s.qprobs[i])));
      rows.push({ file, view, ep: s.ep, t: s.t, loggedPatch: s.patch, servedPatch: j.patch, maxDiff: Math.round(md * 1e4) / 1e4, argmaxSame: argmax(j.probs) === argmax(s.qprobs), want });
    }
  }
  out.replay = rows;
  out.replayOk = rows.length >= 20 && rows.every((r) => r.maxDiff <= 0.02 && r.argmaxSame && r.servedPatch === r.want);
  // influence + isolation on the S1 replay situations
  const sits = steps('evalO-01-trained.jsonl', 12).map((s) => ml.s1Situation(s.raw));
  const a0before = []; const s1 = []; const a0after = [];
  for (const x of sits) a0before.push((await ask('survivala', x)).probs);
  for (const x of sits) s1.push((await ask('survivals1', x)).probs);
  for (const x of sits) a0after.push((await ask('survivala', x)).probs);
  out.meanTV_S1_vs_a0 = Math.round((s1.reduce((s, p, i) => s + tv(p, a0before[i]), 0) / sits.length) * 1e4) / 1e4;
  out.argmaxDiffers = s1.filter((p, i) => argmax(p) !== argmax(a0before[i])).length;
  out.isolationMaxDiff = Math.max(...a0after.map((p, i) => Math.max(...p.map((x, k) => Math.abs(x - a0before[i][k])))));
  out.influenceOk = out.meanTV_S1_vs_a0 > 0.05; out.isolationOk = out.isolationMaxDiff <= 1e-3;
  out.live1 = await health(LIVE); out.sandbox1 = await health(SVC);
  out.liveUnchanged = JSON.stringify(out.live0.patches) === JSON.stringify(out.live1.patches);
  out.PASS = out.servedOk && out.replayOk && out.influenceOk && out.isolationOk && out.liveUnchanged;
  const f = process.argv[2] || path.join(__dirname, 'identity-check.json'); fs.writeFileSync(f, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ PASS: out.PASS, servedOk: out.servedOk, replayOk: out.replayOk, nReplay: rows.length, worstDiff: Math.max(...rows.map((r) => r.maxDiff)), meanTV: out.meanTV_S1_vs_a0, argmaxDiffers: out.argmaxDiffers, isolationMaxDiff: out.isolationMaxDiff, liveUnchanged: out.liveUnchanged, sandboxPatches: out.sandbox0.patches }));
})().catch((e) => { console.error(e); process.exit(1); });
