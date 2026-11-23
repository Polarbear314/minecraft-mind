"""Does a rebuilt label snapshot reproduce the frozen R15b set? And what would a no-exclusion set be?
  python check_rebuild.py <rebuilt write dir> <frozen manifest> [min_ts]"""
import json, sys, glob, os, collections
wd, frozen = sys.argv[1], sys.argv[2]
min_ts = sys.argv[3] if len(sys.argv) > 3 else '2026-11-23T18:26'
rows = []
for f in sorted(glob.glob(os.path.join(wd, 'survival-rows-experience-*.jsonl'))):
    rows += [json.loads(l) for l in open(f, encoding='utf8') if l.strip()]
man = json.load(open(frozen, encoding='utf8'))
byid = {r['id']: r for r in rows}
fc = man['cases']
missing = [c['id'] for c in fc if c['id'] not in byid]
same = sum(1 for c in fc if c['id'] in byid and byid[c['id']]['label'] == c['label'] and byid[c['id']]['situation'] == c['situation'])
print('frozen', len(fc), 'missing', len(missing), 'identical label+situation', same)
fresh = [r for r in rows if r.get('mcDay') and r['mcDay'] >= man['fromDay'] and r['mcDay'] <= man['toDay'] and r['ts'] >= min_ts]
print('rows since', min_ts, 'mcDay', man['fromDay'], '-', man['toDay'], ':', len(fresh), 'latest', max(r['ts'] for r in fresh))
ids = set(c['id'] for c in fc)
extra = [r for r in fresh if r['id'] not in ids]
print('not in frozen set:', len(extra), collections.Counter(r['label'] for r in extra))
