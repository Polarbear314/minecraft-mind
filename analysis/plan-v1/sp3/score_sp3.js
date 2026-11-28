// SP3 one-score rule (PROTOCOL-SP3.md, frozen before gameplay). Reuses the frozen SP2 rule (sp2/score.js verdictOf).
//   node score_sp3.js <eval-dir>    writes <eval-dir>/../verdict.json (refuses if one exists)
// Primary: trained vs init (Qwen a0), SP2 rule incl. death and still guards.
// Secondary: trained vs ctrl (action-frequency-matched, state-independent), same test.
// Classification (protocol): situational = primary PASS + secondary (mean<0, p<0.05) + mirror "same" < 32 of 64;
// fixed/marginal policy improved = primary significant but secondary or mirror fails; no reliable effect; insufficient.
const fs = require('fs');
const path = require('path');
const { verdictOf, RULE } = require(path.join(__dirname, '..', 'sp2', 'score'));

function classify(primary, secondary, mirrorSame) {
  if (!primary.gates.support) return 'INSUFFICIENT SUPPORT';
  const sig = primary.meanDiff < 0 && primary.signFlipP < RULE.ALPHA;
  const sec = secondary.gates.support && secondary.meanDiff < 0 && secondary.signFlipP < RULE.ALPHA;
  if (primary.verdict === 'PASS' && sec && mirrorSame != null && mirrorSame < 32) return 'QWEN LEARNED A SITUATIONAL CHOICE';
  if (sig) return primary.verdict === 'PASS' ? 'FIXED/MARGINAL POLICY IMPROVED (situational test not met)' : 'SIGNIFICANT HARM REDUCTION BUT A GUARD FAILED';
  return 'NO RELIABLE EFFECT';
}
function scoreAll(eps, mirrorSame) {
  const primary = verdictOf(eps.filter((e) => e.arm === 'trained' || e.arm === 'init'));
  const sec = verdictOf(eps.filter((e) => e.arm === 'trained' || e.arm === 'ctrl').map((e) => (e.arm === 'ctrl' ? { ...e, arm: 'init', id: e.id.replace(/-ctrl$/, '-init') } : e)));
  return { classification: classify(primary, sec, mirrorSame), mirrorSameOf64: mirrorSame, primary, secondary: sec };
}
if (require.main === module) {
  const dir = process.argv[2]; const out = path.join(dir, '..', 'verdict.json');
  if (fs.existsSync(out)) { console.log(`already scored once: ${out}`); process.exit(0); }
  const eps = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const rep = JSON.parse(fs.readFileSync(path.join(dir, '..', 'train-report.json'), 'utf8'));
  const v = scoreAll(eps, rep.cand && rep.cand.mirror ? rep.cand.mirror.same : null); v.scoredAt = new Date().toISOString();
  fs.writeFileSync(out, JSON.stringify(v, null, 1));
  const strip = ({ pairs, ...h }) => h;
  console.log(`VERDICT ${JSON.stringify({ classification: v.classification, primary: { verdict: v.primary.verdict, gates: v.primary.gates, meanDiff: v.primary.meanDiff, p: v.primary.signFlipP, pairs: v.primary.validPairs }, secondary: { meanDiff: v.secondary.meanDiff, p: v.secondary.signFlipP } })}`);
}
module.exports = { scoreAll, classify };
