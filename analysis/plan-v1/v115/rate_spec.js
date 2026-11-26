// v1.15 candidate specification (ONE): exposure-normalised outcome rates with an independent sustained-trap guard.
// Pure functions; used by the development check (dev_check.js) and, frozen, by the prospective validation.
//
// Per try, its window is the up-to-60 min after it, observed until the first death, logged rescue, gap > 30 s,
// unexplained jump or log end (measure_audit.js measure(); never stitched). From it:
//   exposure X = alive observed minutes; hard = a death or a logged rescue ended it; trap = a sustained-trap spell
//   (>= 15 min in a 3-block horizontal box containing >= 5 min of daylight, or a rescue); stuck minutes (old flag);
//   food eaten points.
// Per (group, act), pooled over its tries (Poisson rates per alive hour):
//   hardRate = (sum hard + k0 * g) / (sum X + k0)   g = the group's hardRate over all acts, k0 = 60 alive minutes
//   (the same idea as label()'s PRIOR: a small act borrows one hour of the group's average)
//   trapRate likewise; stuckFrac = sum stuck / sum X; eatRate = sum ate / sum X.
// Recommendation for a try that did A in group G (fine group, else coarse, as label() does): the act B with the
// lowest hardRate among acts on the try's menu with >= 5 tries and >= 60 alive minutes in G, if
//   hardRate(B) <= 0.8 * hardRate(A)    (materially safer: a fifth fewer deaths/rescues per alive hour; the old
//                                        MARGIN was "about one health point", which has no rate analogue)
//   AND trapRate(B) <= trapRate(A)      (no more sustained traps per alive hour: absolute guard, both shrunk)
//   AND stuckFrac(B) <= stuckFrac(A)    (no larger immobile share of alive time)
// -> row label B ("better"). Otherwise, the body's own act A is a "fine" row only if the try's own window had no
//   death, rescue or trap and >= 5 alive minutes were observed. Otherwise no row.
// Mission rationale for the exchange: none is introduced. Death/rescue, trap and immobility are not traded against
// each other: a recommendation must be no worse on every one and materially better on death/rescue.
const K0 = 60; const MIN_TRIES = 5; const MIN_X = 60; const RATIO = 0.8; const FINE_MIN = 5;

function table(eps) {
  const t = new Map();
  const add = (g, act, e) => {
    if (!t.has(g)) t.set(g, { all: z(), acts: new Map() });
    const G = t.get(g); acc(G.all, e); if (!G.acts.has(act)) G.acts.set(act, z()); acc(G.acts.get(act), e);
  };
  for (const e of eps) { add(`F:${e.fine}`, e.chose, e); add(`C:${e.coarse}`, e.chose, e); }
  return t;
}
const z = () => ({ n: 0, X: 0, hard: 0, trap: 0, stuck: 0, ate: 0 });
function acc(a, e) { a.n += 1; a.X += e.L.obsMin; a.hard += +e.L.hard; a.trap += +e.L.trap; a.stuck += e.L.stuckMin; a.ate += e.L.ate; }
function rates(G, a) {
  const gh = G.all.X ? G.all.hard / G.all.X : 0; const gt = G.all.X ? G.all.trap / G.all.X : 0;
  return { n: a.n, X: a.X, hardRate: (a.hard + K0 * gh) / (a.X + K0), trapRate: (a.trap + K0 * gt) / (a.X + K0), stuckFrac: a.X ? a.stuck / a.X : 0, eatRate: a.X ? a.ate / a.X : 0 };
}
function look(tab, e, act) {
  for (const g of [`F:${e.fine}`, `C:${e.coarse}`]) {
    const G = tab.get(g); const a = G && G.acts.get(act);
    if (a && a.n >= MIN_TRIES && a.X >= MIN_X) return { ...rates(G, a), where: g[0] === 'F' ? 'fine' : 'coarse', g: g.slice(2) };
  }
  return null;
}
function label(e, tab) {
  const own = look(tab, e, e.chose);
  if (own) {
    let best = null;
    for (const k of e.q.keys) {
      if (k === e.chose) continue;
      const x = look(tab, e, k);
      if (!x || x.where !== own.where) continue; // compare like with like
      if (x.hardRate <= RATIO * own.hardRate && x.trapRate <= own.trapRate && x.stuckFrac <= own.stuckFrac && (!best || x.hardRate < best.x.hardRate)) best = { k, x };
    }
    if (best) return { label: best.k, kind: 'better', lvl: best.x.where, g: best.x.g, A: e.chose, B: best.k };
  }
  if (!e.L.hard && !e.L.trap && e.L.obsMin >= FINE_MIN) return { label: e.chose, kind: 'fine' };
  return null;
}
module.exports = { table, label, look, rates, K0, MIN_TRIES, MIN_X, RATIO, FINE_MIN };
