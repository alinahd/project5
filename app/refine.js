/* SERVICE: refinements made during discovery.
   Everything here changes THIS TRIP's brief (tripIntent and trip.refs), never the long-term Travel DNA.
   - aspects(place)         what could be meant by "more like this", derived from the place's own data
   - addRef / removeRef     references such as "like Lisbon, but cheaper", shown as removable chips
   - parse(text, trip)      follow-up sentences -> a list of concrete, visible, undoable changes.
                            It reuses DNA.interpret (the homepage interpreter) and adds the discovery-only phrases.
   The same contract would let a live model propose changes: it returns operations, and the application applies them. */
(function () {
  const I = DNA.intent, O = DNA.intentOps, PL = DNA.places;
  const ALIASES = [['lisbon', /lisbon/i], ['oaxaca', /oaxaca/i], ['kyoto', /kyoto/i], ['dolomites', /dolomit/i], ['hoian', /hoi an/i], ['amalfi', /amalfi|positano/i], ['cdmx', /mexico city|cdmx/i], ['berlin', /berlin/i], ['tuscany', /tuscan|tuscany/i], ['ubud', /ubud|bali/i], ['lofoten', /lofoten|norway/i], ['sicily', /sicil/i], ['marrakech', /marrak/i], ['copenhagen', /copenhagen/i]];
  const placeIn = text => { const h = ALIASES.find(([, re]) => re.test(text)); return h ? PL.get(h[0]) : null; };
  const list = a => a.length < 2 ? (a[0] || '') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const uid = () => Math.random().toString(36).slice(2, 8);
  const ENV_LABEL = { coastal: 'coastal', city: 'city', mountains: 'mountain', countryside: 'countryside', forest: 'forest', desert: 'desert', remote: 'remote' };
  const strongest = (p, keys) => keys.map(k => [k, p.interests[k] || 0]).sort((a, b) => b[1] - a[1])[0];

  /* ---- what can "more like this" mean for this place (or photograph)? ---- */
  function aspects(p, photo) {
    const a = p.atmosphere, pace = a.pace <= 40 ? 'slow' : a.pace >= 65 ? 'fast-paced' : 'balanced', out = [];
    out.push({ k: 'atmosphere', label: `${a.tags.slice(0, 2).join(', ')} atmosphere, ${pace}`, on: true });
    out.push({ k: 'landscape', label: `${list(p.environments.slice(0, 2).map(e => ENV_LABEL[e] || e))} setting`, on: true });
    const arch = Math.max(p.interests.architecture || 0, (p.interests.history || 0) * .8); if (arch >= .6) out.push({ k: 'architecture', label: 'Architecture and historic streets', on: !!photo && photo.themes.some(t => ['architecture', 'history', 'village'].includes(t)) || !photo });
    const top = Object.entries(p.interests).filter(([k]) => !['architecture', 'history'].includes(k)).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k]) => DNA.labels[k] || k); if (top.length) out.push({ k: 'experiences', label: `Strong on ${list(top.map(x => x.toLowerCase()))}`, on: !photo || photo.themes.some(t => ['food', 'markets', 'nightlife', 'beaches', 'coast', 'nature', 'culture'].includes(t)) });
    if (photo) { out.forEach(x => { x.on = false; }); const th = new Set(photo.themes); if (th.has('coast') || th.has('mountains') || th.has('countryside') || th.has('nature') || th.has('city')) out.find(x => x.k === 'landscape').on = true; if (th.has('architecture') || th.has('history') || th.has('village')) (out.find(x => x.k === 'architecture') || out.find(x => x.k === 'atmosphere')).on = true; if (th.has('food') || th.has('markets') || th.has('nightlife') || th.has('beaches') || th.has('culture')) (out.find(x => x.k === 'experiences') || out.find(x => x.k === 'atmosphere')).on = true; if (!out.some(x => x.on)) out[0].on = true; }
    return out;
  }
  const MODS = { cheaper: 'Something more affordable', quieter: 'Somewhere less crowded', closer: 'Somewhere closer', nightlife: 'Somewhere with more nightlife', slower: 'A slower pace' };
  const modLabel = (mode, from) => ({ cheaper: from ? `Costs less than ${from.name}` : 'Keeping costs low', quieter: from ? `Quieter than ${from.name}` : 'Away from the crowds', closer: from ? `Closer than ${from.name}` : 'Closer to you', nightlife: from ? `More nightlife than ${from.name}` : 'More nightlife', slower: from ? `Slower than ${from.name}` : 'Slower pace' }[mode]);
  const likeLabel = (p, as) => { const names = { atmosphere: 'atmosphere', landscape: 'setting', architecture: 'architecture', experiences: 'experiences' }; return `${list(as.map(x => names[x]))} like ${p.name}`.replace(/^./, c => c.toUpperCase()); };

  /* ---- references on the trip ---- */
  function addRef(ref) { const t = I.current(); if (!t) return; const refs = (t.refs || []).filter(r => !(r.mode === ref.mode && r.from === ref.from)); refs.push(Object.assign({ id: uid() }, ref)); I.patch({ refs }); }
  function removeRef(id) { const t = I.current(); if (!t) return; I.patch({ refs: (t.refs || []).filter(r => r.id !== id) }); }
  function makeLike(p, as, mods, photo) { const out = []; if (as.length) out.push({ mode: 'like', from: p.id, aspects: as, label: likeLabel(p, as), photo: photo ? photo.id : undefined }); (mods || []).forEach(m => out.push({ mode: m, from: p.id, label: modLabel(m, p) })); return out; }

  /* ---- follow-up sentences ---- */
  const SOFT = /\b(a little|a bit|somewhat|slightly|kind of|bit)\b/i;
  function parse(text, t) {
    const lower = text.toLowerCase(), ops = [], it = DNA.interpret(text), ref = placeIn(text);
    const push = (label, run) => ops.push({ label, run });
    const swap = /\b(actually|instead|rather|changed my mind|on second thought)\b/i.test(text);
    // references to a place the person already knows
    if (ref && (/\b(like|love|loved|enjoy|enjoyed|liked)\b/i.test(text) || /similar|same (vibe|feel|atmosphere)|feels? like/i.test(text))) {
      const as = []; if (/atmosphere|vibe|feel|mood/i.test(text)) as.push('atmosphere'); if (/architecture|building|streets/i.test(text)) as.push('architecture'); if (/landscape|scenery|setting|coast|views?/i.test(text)) as.push('landscape'); if (/food|eat|restaurant/i.test(text)) as.push('experiences'); if (!as.length) as.push('atmosphere', 'landscape');
      push(likeLabel(ref, as), () => addRef({ mode: 'like', from: ref.id, aspects: as, label: likeLabel(ref, as) }));
    }
    const R = (mode, re, extra) => { if (re.test(text)) { const from = ref || null, label = modLabel(mode, from); push(SOFT.test(text) && mode === 'quieter' ? label + ' (a little)' : label, () => addRef({ mode, from: from ? from.id : null, label, weight: SOFT.test(text) ? .6 : .9 })); return true; } return false; };
    R('cheaper', /cheaper|more affordable|less expensive|lower cost|save (some )?money|budget[- ]friendly/i);
    const quiet = R('quieter', /less touristy|fewer tourists|less crowded|quieter|not so busy|off the beaten|less busy|away from (the )?crowds/i);
    R('closer', /\b(closer|nearer|shorter flight|less far)\b/i);
    R('nightlife', /more nightlife|livelier|more going out|more lively/i);
    R('slower', /slower|more relaxed|less rushed|more laid[- ]back/i);
    if (/(don'?t|do not) mind spending more|willing to spend more|can spend more|spend a bit more|happy to pay more/i.test(text)) push('Budget is flexible', () => { if (t.budget && t.budget.amount != null) O.setScalar('budget', Object.assign({}, t.budget, { flexibility: 'flexible' }), 'asked'); else I.patch({}); });
    // things the homepage interpreter already understands (places, interests, weather, numbers)
    const seen = new Set();
    it.signals.forEach(s => {
      if (s.field === 'avoid' && /touristy|crowds/.test(String(s.value && s.value.key || s.value))) return;      // handled above, with softness
      if (['environments', 'interests', 'climate'].includes(s.field) || ['environment', 'interest', 'climate'].includes(s.field)) return;
    });
    ['environments', 'interests', 'climate'].forEach(a => (it.patch[a] || []).forEach(v => { const k = a + v; if (seen.has(k) || (t[a] || []).includes(v)) return; seen.add(k); push(`Add ${DNA.labels[v] || v}`.toLowerCase().replace(/^./, c => c.toUpperCase()), () => { O.addItem(a, v, 'asked'); if (swap && a === 'environments') { const pr = Object.assign({}, I.current().prio); (I.current().environments || []).concat(I.current().climate || []).filter(x => x !== v).forEach(x => { pr[(I.current().environments || []).includes(x) ? 'environments:' + x : 'climate:' + x] = 'flex'; }); I.patch({ prio: pr }); } }); }));
    (it.patch.avoid || []).forEach(v => { if (/touristy|crowds/.test(v.key) || (t.avoid || []).some(a => a.key === v.key)) return; push(`Rather not: ${v.label.toLowerCase()}`, () => O.addItem('avoid', v, 'asked')); });
    const sig = f => it.signals.find(s => s.field === f);
    if (it.patch.budget && it.patch.budget.amount != null) push(`Budget about $${Number(it.patch.budget.amount).toLocaleString()}`, () => O.setScalar('budget', it.patch.budget, 'asked'));
    if (it.patch.durationDays) push(`${it.patch.durationDays} days`, () => O.setScalar('durationDays', it.patch.durationDays, 'asked'));
    if (it.patch.dates) push(`Travel in ${it.patch.dates.month || it.patch.dates.text}`, () => O.setScalar('dates', it.patch.dates, 'asked'));
    if (it.patch.origin) push(`Leaving from ${it.patch.origin}`, () => O.setScalar('origin', it.patch.origin, 'asked'));
    if (it.patch.pace && !ops.some(o => /pace|Slower/.test(o.label))) push(it.patch.pace === 'slow' ? 'Unhurried pace' : it.patch.pace === 'fast' ? 'Full days' : 'Balanced pace', () => O.setScalar('pace', it.patch.pace, 'asked'));
    return { ops, understood: ops.length > 0, quiet };
  }

  /* apply a list of operations as one undoable step */
  function applyAll(ops, text) {
    const t = I.current(), snapshot = JSON.parse(JSON.stringify(t));
    ops.forEach(o => o.run());
    if (DNA.session) DNA.session.log(t.id, text || ops.map(o => o.label).join('; '));
    return snapshot;
  }
  const undo = snapshot => { if (snapshot) { I.patch(snapshot); } };

  /* what saved places have in common (a possible preference). Returned only; the person decides what to do with it. */
  function inferFromSaves(savedIds, t, rejected) {
    const ps = savedIds.map(id => PL.get(id)).filter(Boolean); if (ps.length < 3) return null;
    const have = new Set([...(t.interests || []), ...(t.environments || [])]), rej = new Set(rejected || []);
    const cand = {};
    ps.forEach(p => { Object.entries(p.interests).forEach(([k, v]) => { if (v >= .75 && k !== 'photography') { const key = 'i:' + k; cand[key] = (cand[key] || 0) + 1; } }); p.environments.forEach(e => { const key = 'e:' + e; cand[key] = (cand[key] || 0) + 1; }); });
    const best = Object.entries(cand).filter(([k, n]) => n >= 3 && n / ps.length >= .6 && !rej.has(k) && !have.has(k.slice(2)) && !(k[0] === 'i' && have.has(k.slice(2)))).sort((a, b) => b[1] - a[1])[0];
    if (!best) return null; const [k, n] = best, v = k.slice(2);
    return { key: v, a: k[0] === 'i' ? 'interests' : 'environments', sig: k, label: DNA.labels[v] || v, count: n, of: ps.length, status: 'pending' };
  }

  DNA.refine = { aspects, addRef, removeRef, makeLike, parse, applyAll, undo, inferFromSaves, placeIn, MODS, modLabel };
})();
