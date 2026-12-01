"""SC python port fixtures: sclib.situation_text == scenv.js situationText on random raws (with/without fire/burning)."""
import json, os, random, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import sclib as S
r = random.Random(5)
raws = []
for i in range(400):
    z = None if r.random() < 0.1 else [r.uniform(-10, 10), -60, r.uniform(-10, 10)]
    raw = {"pos": [0.5, -60, 0.5], "zombie": z, "dist": (0 if z is None else ((z[0] - 0.5) ** 2 + (z[2] - 0.5) ** 2) ** 0.5) if z else 16,
           "health": r.choice([20, 19.5, 13, 7.25, 1]), "blocked": [int(r.random() < .2) for _ in range(4)]}
    if i % 3: raw["fire"] = [int(r.random() < .3) for _ in range(4)]; raw["burning"] = r.random() < .2
    raws.append(raw)
js = subprocess.run(["node", "-e", "const e=require('./scenv.js');const r=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(JSON.stringify(r.map(e.situationText)))"],
                    input=json.dumps(raws), capture_output=True, text=True, cwd=HERE, check=True).stdout
want = json.loads(js); bad = [i for i, (a, b) in enumerate(zip(want, [S.situation_text(x) for x in raws])) if a != b]
print(f"{len(raws) - len(bad)}/{len(raws)} identical"); [print(want[i], "\n", S.situation_text(raws[i])) for i in bad[:3]]
sys.exit(1 if bad else 0)
