"""Apply candidate M (MINDBOT_CONTROL=model) + behaviour-neutral provenance to the control-v2 worktree.
Exact-string replacements; each must match once. Usage: python apply_m.py <agent/src dir>"""
import sys, pathlib
src = pathlib.Path(sys.argv[1])

def patch(rel, pairs):
    p = src / rel
    s = p.read_text(encoding='utf8')
    for old, new in pairs:
        n = s.count(old)
        assert n == 1, (rel, n, old[:80])
        s = s.replace(old, new)
    p.write_text(s, encoding='utf8')
    print('patched', rel, len(pairs))

# ---------------------------------------------------------------- modelLayers.js
patch('brain/modelLayers.js', [
 ("const SURE = 0.35; // in 'on' mode, below this the layer stays quiet\n",
  "const SURE = 0.35; // in 'on' mode, below this the layer stays quiet\n"
  "// Control-authority v2 candidate M (MINDBOT_CONTROL=model; sandbox only, default off = unchanged): the acting\n"
  "// controller executes each layer's own argmax: no programmed second-choice exploration, no SURE gate handing the\n"
  "// tick to the hand-written wander; a pick no longer on the current menu is replaced by the answer's highest-ranked\n"
  "// option that IS on it (logged as valid_argmax). 'nothing' still yields. Read when the layers are created.\n"
  "const controlModel = () => (process.env.MINDBOT_CONTROL || '').trim().toLowerCase() === 'model';\n"),
 ("  const modeOf = (layer) => modes[layer] || mode;\n",
  "  const modeOf = (layer) => modes[layer] || mode;\n"
  "  const M = controlModel();\n"
  "  if (M) explore = 0; // programmed exploration OFF in the acting controller (not moved elsewhere)\n"),
 ("      const best = menu.reduce((b, m) => (total[m.key] > total[b.key] ? m : b), menu[0]);\n",
  "      const best = menu.reduce((b, m) => (total[m.key] > total[b.key] ? m : b), menu[0]);\n"
  "      const tops = Object.values(total).sort((x, y) => y - x);\n"
  "      const tie = tops.length > 1 && Math.abs(tops[0] - tops[1]) < 1e-9; // menu order broke it\n"),
 ("memories: memories.length, patch, ranked };\n",
  "memories: memories.length, patch, ranked, tie, uses: 0 };\n"),
 ("    if (modeOf(layer) === 'off' || !state[layer]) return null;\n    const st = state[layer];\n",
  "    if (modeOf(layer) === 'off' || !state[layer]) return null;\n    const st = state[layer];\n"
  "    st.status = null;\n"),
 ("    const a = st.answer;\n    if (!a || now() - a.at >= FRESH_MS) return null;\n",
  "    const a = st.answer;\n    if (!a || now() - a.at >= FRESH_MS) { st.status = a ? 'stale' : 'none'; return null; }\n"
  "    st.status = 'answered';\n"),
 ("    tick() { ticks += 1; },\n",
  "    tick() { ticks += 1; },\n"
  "    control: M ? 'model' : 'hybrid',\n"
  "    /** Provenance (behaviour-neutral): why the layer had no standing answer this tick ('none' | 'stale' | 'answered'). */\n"
  "    statusOf(layer) { return (state[layer] && state[layer].status) || 'none'; },\n"),
 # actFor: record what was picked and why it yielded; M routing
 ("    actFor(answer, layer = answer && answer.layer) {\n      if (!answer || modeOf(layer) !== 'on') return undefined;\n",
  "    actFor(answer, layer = answer && answer.layer) {\n      if (!answer || modeOf(layer) !== 'on') return undefined;\n"
  "      answer.uses = (answer.uses || 0) + 1;\n"
  "      answer.pickInfo = null; answer.yieldWhy = null;\n"
  "      if (M) return actForModel(answer);\n"),
 ("      const pick = answer.explored ? answer.ranked[1] : answer;\n      if (pick.key === 'nothing' || (!answer.explored && answer.p < SURE)) return null;\n      // The act as it stands now (consider() re-read the current menu); gone = quiet.\n      if (answer.unsafe) return null;\n      if (answer.current) {\n        if (!(pick.key in answer.current)) return null;\n        const act = answer.current[pick.key];\n        return act ? { ...act } : null;\n      }\n      return pick.act ? { ...pick.act } : null;\n    },\n",
  "      const pick = answer.explored ? answer.ranked[1] : answer;\n"
  "      const how = answer.explored ? 'explored' : 'argmax';\n"
  "      if (pick.key === 'nothing') { answer.yieldWhy = answer.explored ? 'explored_nothing' : 'nothing'; return null; }\n"
  "      if (!answer.explored && answer.p < SURE) { answer.yieldWhy = 'lowp'; return null; }\n"
  "      // The act as it stands now (consider() re-read the current menu); gone = quiet.\n"
  "      if (answer.unsafe) { answer.yieldWhy = 'unsafe'; return null; }\n"
  "      if (answer.current) {\n"
  "        if (!(pick.key in answer.current)) { answer.yieldWhy = 'gone'; return null; }\n"
  "        const act = answer.current[pick.key];\n"
  "        if (act) answer.pickInfo = { how, key: pick.key, argmax: answer.key, p: pick.p, tie: how === 'argmax' && !!answer.tie };\n"
  "        else answer.yieldWhy = 'nothing';\n"
  "        return act ? { ...act } : null;\n"
  "      }\n"
  "      if (pick.act) answer.pickInfo = { how, key: pick.key, argmax: answer.key, p: pick.p, tie: how === 'argmax' && !!answer.tie };\n"
  "      return pick.act ? { ...pick.act } : null;\n"
  "    },\n"),
 ("  return {\n    mode,\n    modes,\n    consider,\n",
  "  /** Candidate M: the layer's own argmax, re-read on the current menu; no exploration, no SURE gate. */\n"
  "  function actForModel(answer) {\n"
  "    if (answer.unsafe) { answer.yieldWhy = 'unsafe'; return null; }\n"
  "    let key = answer.key; let how = 'argmax'; let p = answer.p; let tie = !!answer.tie;\n"
  "    if (answer.current && !(key in answer.current)) {\n"
  "      const valid = (answer.ranked || []).filter((r) => r.key in answer.current);\n"
  "      if (!valid.length) { answer.yieldWhy = 'gone'; return null; }\n"
  "      key = valid[0].key; p = valid[0].p; how = 'valid_argmax';\n"
  "      tie = valid.length > 1 && Math.abs(valid[0].p - valid[1].p) < 1e-9;\n"
  "    }\n"
  "    if (key === 'nothing') { answer.yieldWhy = how === 'valid_argmax' ? 'gone' : 'nothing'; return null; }\n"
  "    const act = answer.current ? answer.current[key] : ((answer.ranked || []).find((r) => r.key === key) || answer).act;\n"
  "    if (!act) { answer.yieldWhy = 'nothing'; return null; }\n"
  "    answer.pickInfo = { how, key, argmax: answer.key, p, tie };\n"
  "    return { ...act };\n"
  "  }\n\n"
  "  return {\n    mode,\n    modes,\n    consider,\n"),
])

# ---------------------------------------------------------------- layers.js
patch('brain/layers.js', [
 # stage-4 learned layers: mark own-distribution samples and fallbacks past the argmax
 ("    if (random() < learnedSalt) { // sample one by its probability, then the rest in order\n",
  "    let sampled = false;\n"
  "    if (random() < learnedSalt) { // sample one by its probability, then the rest in order\n"
  "      sampled = true;\n"),
 ("    for (const [cls, p] of order) {\n      const act = resolve(layer, cls, drives, o, rx);\n      if (act === undefined) continue;\n      return { act, cls, p };\n    }\n",
  "    for (const [i, [cls, p]] of order.entries()) {\n      const act = resolve(layer, cls, drives, o, rx);\n      if (act === undefined) continue;\n      return { act, cls, p, sampled: sampled && i === 0, rank: i };\n    }\n"),
 ("      proposals[layerName] = pick.act;\n      out.learnedBy.push(layerName);\n",
  "      proposals[layerName] = pick.act;\n      out.learnedBy.push(layerName);\n"
  "      if (pick.act) out.info[layerName] = { how: pick.sampled ? 'sample' : pick.rank > 0 ? 'valid_argmax' : 'argmax', key: pick.cls, p: pick.p, tie: false, stage4: true };\n"),
 ("    const learnedOut = { shadow: {}, learnedBy: [] };\n",
  "    const learnedOut = { shadow: {}, learnedBy: [], info: {}, roles: {} };\n"
  "    // provenance (behaviour-neutral): each model role's state this tick\n"
  "    const noteRole = (name, ans) => {\n"
  "      if (!ans) { learnedOut.roles[name] = { status: modelLayers.statusOf ? modelLayers.statusOf(name) : 'none' }; return; }\n"
  "      const r = { status: 'answered', key: ans.key, p: ans.p, q: ans.q || null, ageMs: ans.at != null ? now() - ans.at : null, uses: ans.uses || 0 };\n"
  "      if (ans.pickInfo) Object.assign(r, { acts: true, how: ans.pickInfo.how, pick: ans.pickInfo.key, tie: ans.pickInfo.tie }); else r.yieldWhy = ans.yieldWhy || null;\n"
  "      learnedOut.roles[name] = r;\n"
  "      if (ans.pickInfo) learnedOut.info[name] = { ...ans.pickInfo, q: r.q, ageMs: r.ageMs, uses: r.uses };\n"
  "    };\n"),
 ("        if (modelLayers.gone && modelLayers.gone(ans)) learnedOut.shadow.survival.gone = true;\n        survival = swap;\n",
  "        if (modelLayers.gone && modelLayers.gone(ans)) learnedOut.shadow.survival.gone = true;\n        noteRole('survival', ans);\n        survival = swap;\n"),
 ("else if (DUSK_PREP) { const prep = duskPrep(o); if (prep) { learnedOut.shadow.survival.duskPrep = prep.type; survival = prep; prepped = true; } }\n      }\n    }\n",
  "else if (DUSK_PREP) { const prep = duskPrep(o); if (prep) { learnedOut.shadow.survival.duskPrep = prep.type; survival = prep; prepped = true; } }\n      } else noteRole('survival', null);\n    }\n"),
 ("        const ans = modelLayers.consider(name, o, drives, { planStep: name === 'make' && proposals.make && proposals.make.plan ? proposals.make : null });\n        if (!ans) continue;\n",
  "        const ans = modelLayers.consider(name, o, drives, { planStep: name === 'make' && proposals.make && proposals.make.plan ? proposals.make : null });\n        if (!ans) { noteRole(name, null); continue; }\n"),
 ("        if (swap === undefined) continue; // shadow mode: logged only\n        if (name === 'make' && inhibited) continue; // Brooks's wires still hold over a model layer\n",
  "        noteRole(name, ans);\n"
  "        if (swap === undefined) continue; // shadow mode: logged only\n"
  "        if (name === 'make' && inhibited) { if (swap) learnedOut.roles.make.inhibited = true; delete learnedOut.info.make; continue; } // Brooks's wires still hold over a model layer\n"),
 ("    if (learnedOut.learnedBy.includes(layer)) act.learned = layer;\n",
  "    if (learnedOut.learnedBy.includes(layer)) act.learned = layer;\n"
  "    act.prov = provenance(act, layer, voices, proposals, learnedOut);\n"),
 ("  /** decide(drives, o): every layer proposes; the highest that speaks wins. */\n",
  "  /** Control-authority v2 provenance, identical in both arms: which kind of source executed this tick. */\n"
  "  function provenance(act, layer, voices, proposals, out) {\n"
  "    const proposed = {};\n"
  "    for (const [n, pr] of Object.entries(proposals)) if (pr) proposed[n] = keyOf(pr);\n"
  "    const base = { control: modelLayers && modelLayers.control || 'hybrid', proposed, preempted: voices.slice(1), roles: out.roles };\n"
  "    if (act.learned) {\n"
  "      const i = out.info[layer];\n"
  "      if (!i) return { ...base, cat: 'unknown', role: layer };\n"
  "      const cat = i.how === 'explored' ? 'explored' : i.tie ? 'tie' : i.how === 'sample' ? 'model_sample' : i.how === 'valid_argmax' ? 'model_valid_argmax' : 'model_argmax';\n"
  "      return { ...base, cat, role: layer, key: i.key, argmax: i.argmax || i.key, p: i.p, q: i.q || null, ageMs: i.ageMs ?? null, uses: i.uses ?? null, fresh: i.uses != null ? i.uses === 1 : null };\n"
  "    }\n"
  "    if (layer === 'survive') return { ...base, cat: ['returnInside', 'flee', 'avoid'].includes(act.type) || act.reflex ? 'hand_emergency' : 'hand_survive' };\n"
  "    if (layer === 'wander') {\n"
  "      const rs = ['survival', 'make', 'gather'].map((n) => out.roles[n]).filter(Boolean);\n"
  "      const why = (r) => (r.inhibited ? 'inhibited' : r.status !== 'answered' ? r.status : r.yieldWhy || 'other');\n"
  "      const ws = rs.map(why);\n"
  "      const pre = ws.find((w) => ['lowp', 'explored_nothing', 'gone', 'unsafe', 'inhibited', 'other'].includes(w));\n"
  "      const reason = !rs.length ? 'none' : pre || (ws.every((w) => w === 'nothing') ? 'all_nothing' : ws.includes('stale') ? 'stale' : ws.includes('none') ? 'none' : 'all_nothing');\n"
  "      return { ...base, cat: 'hand_wander_fallback', reason };\n"
  "    }\n"
  "    return { ...base, cat: 'hand_other' };\n"
  "  }\n\n"
  "  /** decide(drives, o): every layer proposes; the highest that speaks wins. */\n"),
])

# ---------------------------------------------------------------- bodyJournal.js: keep prov in the tick log
patch('reflection/bodyJournal.js', [
 ("...(action.learned ? { learned: action.learned } : {}) },",
  "...(action.learned ? { learned: action.learned } : {}), ...(action.prov ? { prov: action.prov } : {}) },"),
])
