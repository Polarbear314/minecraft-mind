// EVAL-FROZEN.json (PROTOCOL.md §5): written once, after fit validity PASS and before the first eval/retention episode.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const out = path.join(__dirname, 'EVAL-FROZEN.json'); if (fs.existsSync(out)) { console.log('EVAL-FROZEN exists'); process.exit(0); }
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const FIT = `${M}/sandbox/exu/fit/fit-report.json`;
const rep = JSON.parse(fs.readFileSync(FIT, 'utf8'));
if (!rep.validity || !rep.validity.PASS) { console.log('candidate REJECTED by validity: no evaluation'); process.exit(2); }
const served = `${M}/sandbox/exu/code/logs/layers/patches/survival-exu-d1.pt`; if (sha(served) !== rep.servedCopySha) throw new Error('served D copy differs from fit report');
fs.copyFileSync(served, `${M}/sandbox/exu-ret/code/logs/layers/patches/survival-exu-d1.pt`);
if (sha(`${M}/sandbox/exu-ret/code/logs/layers/patches/survival-exu-d1.pt`) !== rep.servedCopySha) throw new Error('retention D copy differs');
const frozen = JSON.parse(fs.readFileSync(path.join(__dirname, 'PROTOCOL-FROZEN.json'), 'utf8'));
const amended = {}; for (const f of fs.readdirSync(__dirname).filter((x) => /^AMENDMENT-\d+\.json$/.test(x)).sort()) Object.assign(amended, JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')).files);
for (const [f, h0] of Object.entries(frozen.files)) { const h = amended[f] || h0; if (sha(path.join(__dirname, f)) !== h) throw new Error(`frozen file changed: ${f}`); }
fs.writeFileSync(out, JSON.stringify({ frozenAt: new Date().toISOString(), fitReportSha: sha(FIT), candidate: { file: 'survival-exu-d1.pt', sha: rep.servedCopySha, parentSha: rep.parent.sha }, plan: sha(path.join(__dirname, 'plans', 'eval.json')), retentionSeed: 6363, protocolFilesVerified: Object.keys(frozen.files).length }, null, 1));
console.log('EVAL FROZEN', rep.servedCopySha);
