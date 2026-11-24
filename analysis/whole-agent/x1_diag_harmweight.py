# DIAGNOSTIC ONLY (not a candidate): does upweighting the creature's own harm rows let the learned selector keep water safety?
import sys, json
sys.argv = ['x', 'fit']
sys.path.insert(0, r'C:\Users\hrisch\Documents\minecraft-mind\.claude\worktrees\whole-agent-204f60\analysis\whole-agent')
import numpy as np, x1_select as xs
X = r'C:\Users\hrisch\Documents\minecraft-mind\sandbox\whole-agent\x1'
rs = xs.join(X + r'\scores-dev.jsonl', X + r'\cases-dev.jsonl')
by = lambda s: [r for r in rs if r['set'] == s]
tr = [r for r in by('train') if xs.disagree(r)]
kinds = np.array([r['kind'] for r in tr]); y = np.array([float(r['gather']['ok']) for r in tr])
labc = np.array([xs.cls(r['label']) for r in tr])
print('train disagreements', len(tr), 'hurt among them', int((kinds == 'hurt').sum()), 'SAFE right on hurt', int(((kinds == 'hurt') & (y == 0)).sum()))
Xm, mu, sd = xs.matrix(tr)
for hw in (1, 3, 10, 30):
    w = np.array([1.0 / (labc == l).sum() for l in labc]) * np.where(kinds == 'hurt', hw, 1)
    th = xs.fit(Xm, y, w, 1.0)
    sel = {'theta': th.tolist(), 'mu': mu.tolist(), 'sd': sd.tolist()}
    out = {}
    for s in ('val', 'water', 'diag_held'):
        e = xs.evaluate(by(s), xs.policies(by(s), sel)['learned'])[0]
        out[s] = (e['balanced'], e['pickedNothing'], e.get('hurtAcc'))
    print('harm weight', hw, json.dumps(out))
