/* SERVICE: keeps the user's direct edits and the interpreted text in agreement.
   Rule: the text proposes, the user disposes. Edited/answered fields survive re-interpretation unless the text newly says something different.
   resolved tripIntent = apply(manual edits) over interpret(text). */
(function () {
  const I = DNA.intent;
  const SC = { durationDays: 'duration', dates: 'dates', budget: 'budget', travelers: 'travelers', origin: 'origin', pace: 'pace', reference: 'reference' };
  const ARR = { climate: 'climate', environments: 'environment', interests: 'interest', avoid: 'avoid', destinations: 'destination' };
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const keyOf = (a, v) => a === 'avoid' ? v.key : a === 'destinations' ? v.name : v;
  const blankManual = () => ({ set: {}, ev: {}, src: {}, add: {}, addSrc: {}, remove: {} });
  const ensure = t => { t.manual = t.manual || blankManual(); t.skipped = t.skipped || []; t.asked = t.asked || 0; return t.manual; };
  const sigEv = (sig, field, val) => { const s = (sig || []).find(x => x.field === field && (val === undefined || x.value === val || (x.value && x.value.name === val))); return s ? s.ev : null; };

  function resolve(t, P, sig) {
    const m = ensure(t), out = {}, src = {}, item = {};
    Object.keys(SC).forEach(f => {
      const tv = P[f] == null ? null : P[f], ev = sigEv(sig, SC[f]);
      if (f in m.set) {
        if (tv != null && !eq(tv, m.set[f]) && ev !== m.ev[f]) { delete m.set[f]; delete m.ev[f]; delete m.src[f]; out[f] = tv; src[f] = 'written'; }   // the text now says something new: it wins
        else { out[f] = m.set[f]; if (m.set[f] != null) src[f] = m.src[f] || 'edited'; }
      } else { out[f] = tv; if (tv != null) src[f] = 'written'; }
    });
    out.party = 'travelers' in m.set ? (m.set.travelers === 1 ? 'solo' : m.set.travelers ? 'group' : null) : (P.party || null);
    Object.keys(ARR).forEach(a => {
      const base = P[a] || [], rem = m.remove[a] = m.remove[a] || {};
      Object.keys(rem).forEach(k => { const ev = sigEv(sig, ARR[a], k); if (ev === null) delete rem[k]; else if (ev !== rem[k]) delete rem[k]; });   // gone from the text, or newly re-stated: stop suppressing
      const list = base.filter(v => !(keyOf(a, v) in rem)); base.forEach(v => { if (!(keyOf(a, v) in rem)) item[a + ':' + keyOf(a, v)] = 'written'; });
      (m.add[a] || []).forEach(v => { if (!list.some(x => keyOf(a, x) === keyOf(a, v))) list.push(v); item[a + ':' + keyOf(a, v)] = (m.addSrc[a + ':' + keyOf(a, v)]) || 'edited'; });
      out[a] = list;
    });
    out.sources = src; out.itemSources = item; out.intentType = P.intentType || t.intentType || null;
    out.confirmed = Object.keys(m.set).concat(Object.keys(m.add).filter(a => (m.add[a] || []).length));
    return out;
  }
  function recompute() { const t = I.current(); if (!t) return; I.patch(Object.assign(resolve(t, t.lastPatch || {}, t.lastSignals || []), { manual: t.manual, skipped: t.skipped, asked: t.asked })); }
  const ops = {
    /* text changed: interpret result merged with edits */
    apply(it) { const t = I.current(); if (!t) return; ensure(t); t.lastPatch = it.patch; t.lastSignals = it.signals; I.patch({ lastPatch: it.patch, lastSignals: it.signals, interpretation: it.signals, themes: it.themes, destinationHint: it.destination }); recompute(); },
    setScalar(f, v, how) { const t = I.current(); const m = ensure(t); m.set[f] = v; m.ev[f] = sigEv(t.lastSignals, SC[f]); m.src[f] = how || 'edited'; if (f === 'travelers') { /* party handled in resolve */ } recompute(); },
    clearScalar(f) { ops.setScalar(f, null, 'edited'); },
    addItem(a, v, how) { const t = I.current(), m = ensure(t); const k = keyOf(a, v); delete (m.remove[a] || {})[k]; m.add[a] = (m.add[a] || []).filter(x => keyOf(a, x) !== k).concat([v]); m.addSrc[a + ':' + k] = how || 'edited'; recompute(); },
    removeItem(a, k) { const t = I.current(), m = ensure(t); const had = (m.add[a] || []).some(x => keyOf(a, x) === k); m.add[a] = (m.add[a] || []).filter(x => keyOf(a, x) !== k); if (!had || ((t.lastPatch || {})[a] || []).some(x => keyOf(a, x) === k)) { m.remove[a] = m.remove[a] || {}; m.remove[a][k] = sigEv(t.lastSignals, ARR[a], k); } recompute(); },
    skip(id) { const t = I.current(); ensure(t); if (!t.skipped.includes(id)) t.skipped.push(id); I.patch({ skipped: t.skipped, asked: (t.asked || 0) + 1 }); },
    answered(id) { const t = I.current(); ensure(t); I.patch({ asked: (t.asked || 0) + 1 }); if (!t.skipped.includes(id)) { t.skipped.push(id); I.patch({ skipped: t.skipped }); } },
    /* What the imagery should reflect: text themes adjusted by the user's own edits. */
    view(t, it) {
      const sc = {}; (t.themes || []).forEach(x => sc[x.k] = x.w);
      const have = new Set(); ['interests', 'environments', 'climate'].forEach(a => (t[a] || []).forEach(v => have.add(DNA.valueTheme[v])));
      Object.keys(t.manual && t.manual.remove || {}).forEach(a => Object.keys(t.manual.remove[a]).forEach(v => { const th = DNA.valueTheme[v]; if (th && !have.has(th)) delete sc[th]; }));
      (t.manual && t.manual.add && ['interests', 'environments', 'climate'].forEach(a => (t.manual.add[a] || []).forEach(v => { const th = DNA.valueTheme[v]; if (th) sc[th] = (sc[th] || 0) + 1.5; })));
      const themes = Object.entries(sc).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).map(([k, w]) => ({ k, w }));
      let dest = t.destinationHint || (it && it.destination) || null;
      if (dest && !(t.destinations || []).some(d => d.name === dest.name) && t.intentType !== 'similar-to') dest = null;
      const understood = !!(it && it.understood) || (t.interests || []).length + (t.environments || []).length + (t.climate || []).length > 0;
      return { text: t.raw, understood, themes, destination: dest };
    }
  };
  ops.labelOf = (a, v) => a === 'avoid' ? v.label : a === 'destinations' ? (v.region ? 'Somewhere in ' + v.name : v.name) : (DNA.labels[v] || v);
  DNA.intentOps = ops;
})();
