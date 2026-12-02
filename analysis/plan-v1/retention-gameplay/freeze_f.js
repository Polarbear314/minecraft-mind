// RG Stage C freeze: design shas BEFORE rows/fit/play (`node freeze_f.js design`); candidate sha appended after integrity (`node freeze_f.js candidate`).
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const out = path.join(__dirname, 'F-FROZEN.json'); const cmd = process.argv[2];
if (cmd === 'design') {
  if (fs.existsSync(out)) { console.log('already frozen'); process.exit(2); }
  const files = ['PROTOCOL.md', 'rows_f.js', 'train_f.py', 'rg_genf.js', 'plans/f1.json', 'freeze_f.js', 'rg.js', 'rg_ret.js', 'rg_score.js'];
  const v = { designFrozenAt: new Date().toISOString(), files: Object.fromEntries(files.map((f) => [f, sha(path.join(__dirname, f))])),
    parent: { path: 'sandbox/exu/fit/survival-exu-d1.pt', sha: sha(path.join(M, 'sandbox/exu/fit/survival-exu-d1.pt')) }, replayTeacherS1: sha(path.join(M, 'sandbox/sp4/frozen/S1-survival-sp3-a1.pt')),
    stageA: sha(path.join(__dirname, 'GAMEPLAY-SCORE-d1.json')), stageB: sha(path.join(__dirname, 'RETENTION-SCORE-d1.json')), seeds: { gameplay: '1202401-1202410', arena: 8383 } };
  fs.writeFileSync(out, JSON.stringify(v, null, 1)); console.log(JSON.stringify(v, null, 1));
} else if (cmd === 'candidate') {
  const v = JSON.parse(fs.readFileSync(out, 'utf8')); if (v.sha) { console.log('candidate already registered'); process.exit(2); }
  const rep = JSON.parse(fs.readFileSync(path.join(M, 'sandbox/rg/f1/fit/fit-report.json'), 'utf8')); if (!rep.integrity || !rep.integrity.PASS) throw new Error('integrity did not pass');
  for (const [d, h] of Object.entries(rep.servedCopies)) if (sha(path.join(d, 'survival-rg-f1.pt')) !== rep.adapter.sha || h !== rep.adapter.sha) throw new Error(`served copy ${d} mismatch`);
  v.candidateSha = rep.adapter.sha; v.sha = rep.adapter.sha; v.candidateRegisteredAt = new Date().toISOString(); v.fitReportSha = sha(path.join(M, 'sandbox/rg/f1/fit/fit-report.json'));
  fs.writeFileSync(out, JSON.stringify(v, null, 1)); console.log(JSON.stringify(v, null, 1));
} else console.log('usage: node freeze_f.js design | candidate');
