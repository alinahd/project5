/* SERVICE: the hand-off from discovery to destination exploration (the next workstream).
   Choosing a place packages everything discovery learned into one plain object, stored per trip, so the next stage starts from it
   instead of asking again. It carries the brief, why this place fits, what to weigh, what is still unverified and what was saved.
   It is read-only context: it never writes to Travel DNA, and it records only what the person chose or saw. */
(function () {
  const KEY = 'ta.handoff.v1', I = DNA.intent, PL = DNA.places, R = DNA.recommend;
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const write = o => DNA.persist.write(KEY, o);
  function build(t, placeId) {
    const input = R.inputFrom(t), res = R.run(input), r = res.all.find(x => x.id === placeId); if (!r) return null; const p = r.place, sess = DNA.session.get(t.id);
    return { v: 1, at: new Date().toISOString(), tripId: t.id,
      destination: { id: p.id, name: p.name, country: p.country, lat: p.lat, lng: p.lng, rank: r.rank || null, status: r.status },
      brief: { summary: DNA.brief.summary(t), budget: input.budget, days: input.days, month: input.monthName, origin: input.origin, travelers: input.travelers, items: input.items.map(i => ({ label: i.label, prio: i.prio, source: i.source })), refs: (t.refs || []).map(x => x.label), usesTravelDNA: input.dnaOn },
      whyItFits: r.explanation.drivers.map(d => ({ label: d.label, source: d.src })), summary: r.hasSignal ? r.explanation.summary : p.line,
      toWeigh: r.tradeoffs.map(x => x.text), toVerify: r.unresolved.filter(u => u.id !== 'nights').map(u => ({ label: u.label, why: u.why })),
      cost: { perDay: r.cost.perDay, nights: r.cost.nights, flights: r.cost.flights ? r.cost.flights.usd : null, fit: r.cost.fit, simulated: true },
      alsoConsidered: sess.saved.filter(id => id !== placeId), compared: sess.compare.filter(id => id !== placeId) };
  }
  function choose(placeId) { const t = I.current(); if (!t) return null; const h = build(t, placeId); if (!h) return null; const o = all(); o[t.id] = h; write(o); I.patch({ chosen: { id: h.destination.id, name: h.destination.name, at: h.at } }); return h; }
  const get = id => all()[id] || null;
  function clear(id) { const o = all(); delete o[id]; write(o); const t = I.current(); if (t && t.id === id && t.chosen) I.patch({ chosen: null }); }
  DNA.handoff = { build, choose, get, clear, reset() { try { localStorage.removeItem(KEY); } catch (e) {} } };
})();
