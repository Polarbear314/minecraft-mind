// Run an offline GPU evaluation the way the weight write runs: hold the write lock, pause the
// model service, run the script, start the service again and wait for it to answer.
//   node src/tools/pausedEval.js -- <python script under agent/src/cortex> [args...]
// The lock means a write that comes due meanwhile is skipped (logged "another write is
// running"), so time it between writes. Output: logs/layers/eval/paused-eval.log.
const fs = require('fs');
const path = require('path');
const { pausedWrite, live, run } = require('../learn/nightlyWrite');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const LOG = path.join(ROOT, 'logs', 'layers', 'eval', 'paused-eval.log');
const rest = process.argv.slice(process.argv.indexOf('--') + 1);
fs.mkdirSync(path.dirname(LOG), { recursive: true });
const log = (s) => { const l = `${s}\n`; fs.appendFileSync(LOG, l); process.stdout.write(l); };

const ops = {
  ...live,
  check: null,
  async write(_layer, python) {
    const env = { ...process.env, TRANSFORMERS_VERBOSITY: 'error', HF_HUB_DISABLE_PROGRESS_BARS: '1', PYTHONUNBUFFERED: '1' };
    log(`[eval] ${new Date().toISOString()} running ${rest.join(' ')}`);
    const r = await run(python, [path.join(ROOT, 'agent', 'src', 'cortex', rest[0]), ...rest.slice(1)], { env });
    for (const l of String(r.out || '').split('\n')) if (l.trim()) log(l);
    log(`[eval] ${new Date().toISOString()} exit ${r.code}`);
    return { code: r.code, out: '' };
  },
};

pausedWrite({ layers: ['eval'], ops, log })
  .then((out) => { if (!out.length) log('[eval] not run (a write holds the lock)'); })
  .catch((err) => { log(`[eval] failed: ${err.message}`); process.exitCode = 1; });
