/* WHERE AI CHANGES THE PRODUCT: reading open requests, editing the itinerary, spotting preferences.
   Rules always run first and keep priority; AI only fills gaps or proposes changes you approve. */
(function () {
  const O = DNA.intentOps, I = DNA.intent, X = DNA.exp, CO = DNA.collection, PL = DNA.places;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- reading a request ---------- */
  async function understand(text) {
    const r = await DNA.ai.understand(text);
    const t = I.current();
    if (!r.ok || !t || t.raw.trim() !== text.trim()) return r;
    const d = r.data, rules = DNA.interpret(text).patch, said = n => text.toLowerCase().includes(n.toLowerCase());
    if (!(rules.destinations || []).length) d.destinations.filter(said).forEach(name => O.addItem('destinations', { name }, 'ai'));
    d.avoid.filter(said).forEach(name => { if (!(I.current().avoid || []).some(a => a.label.toLowerCase() === name.toLowerCase())) O.addItem('avoid', { key: 'place:' + name, label: name }, 'ai'); });
    if (!rules.durationDays && d.days) O.setScalar('durationDays', d.days, 'ai');
    if (!rules.dates && d.startDate) { const x = DNA.understand.dates(d.startDate); if (x.dates) O.setScalar('dates', x.dates, 'ai'); }
    if (!rules.origin && d.origin && said(d.origin)) O.setScalar('origin', d.origin, 'ai');
    if (!(rules.budget && rules.budget.amount) && d.budget) O.setScalar('budget', d.budget, 'ai');
    if (!rules.travelers && d.travelers) O.setScalar('travelers', d.travelers, 'ai');
    if (!rules.pace && d.pace) O.setScalar('pace', d.pace, 'ai');
    d.interests.filter(v => !(rules.avoid || []).some(a => a.key === v)).forEach(v => { if (!(I.current().interests || []).includes(v)) O.addItem('interests', v, 'ai'); });
    d.climate.forEach(v => { if (!(I.current().climate || []).includes(v)) O.addItem('climate', v, 'ai'); });
    I.patch({ aiSuggest: (rules.destinations || []).length || d.destinations.length ? [] : d.suggestions, aiQuestion: d.question, aiRemoved: r.removed });
    return r;
  }

  /* ---------- changing an itinerary ---------- */
  function context(tid, pid) {
    const t = I.all().find(q => q.id === tid) || I.current(), V = DNA.tripview.build(tid, pid); if (!V) return null;
    const cost = x => x ? x.cost.usd[1] : null, used = new Set();
    const plan = [].concat(...V.days.map(d => d.blocks.filter(b => b.kind === 'activity').map(b => { used.add(b.id); const x = X.get(b.id); return { id: b.id, name: b.name.slice(0, 60), day: d.n, start: b.start, level: b.locked ? 'booked' : CO.level(tid, b.id) || 'interested', type: x && x.type, costUsd: cost(x) }; })));
    const options = X.list(pid).filter(x => !used.has(x.id)).slice(0, 30).map(x => ({ id: x.id, name: x.name.slice(0, 60), type: x.type, interests: x.interests.slice(0, 3), costUsd: cost(x) }));
    const cons = DNA.constraints.get(tid, pid, DNA.personalize.profile(t));
    return { days: V.days.length, pace: V.trip.pace, budget: cons.budget.amount || null, needs: DNA.understand.needsOf(t).length > 0, plan, options };
  }
  async function edit(tid, pid, text) {
    const ctx = context(tid, pid);
    if (!ctx) return { kind: 'question', text: 'There’s no plan to change yet.', choices: [] };
    const before = DNA.planner.rev(tid, pid), r = await DNA.ai.edit(text, ctx);
    if (!r.ok) return { kind: 'error', text: r.message };
    if (DNA.planner.rev(tid, pid) !== before) return { kind: 'question', text: 'Your plan changed while AI was thinking. Ask again.', choices: [] };
    if (!r.actions.length) return { kind: 'question', text: r.explain || 'AI found nothing it could safely change.', choices: [] };
    const p = DNA.planner.fromProvider(tid, pid, { intent: { kind: 'ai', text, params: {} }, actions: r.actions, explain: r.explain, component: 'multi' });
    p.source = 'ai';
    return p;
  }

  /* ---------- preferences from what you do ---------- */
  const KEYS = ['food', 'art', 'architecture', 'history', 'nightlife', 'beaches', 'outdoors', 'adventure', 'wellness', 'shopping', 'markets', 'culture'];
  function signals() {
    const pick = [], saved = [], dismissed = [];
    I.all().forEach(t => {
      Object.entries(CO.items(t.id)).forEach(([id, r]) => { const x = X.get(id); if (x) (r.level === 'saved' ? saved : pick).push(`${x.name.slice(0, 50)} (${x.type})`); });
      const s = DNA.session.get(t.id) || {};
      (s.saved || []).forEach(id => { const p = PL.get(id); if (p) saved.push(p.name); });
      Object.keys(s.dismissed || {}).forEach(k => { const d = s.dismissed[k], p = PL.get((d && d.id) || (typeof d === 'string' ? d : k)); if (p) dismissed.push(p.name); });
    });
    return { chosen: pick.slice(0, 25), saved: saved.slice(0, 15), dismissed: dismissed.slice(0, 10) };
  }
  async function patterns(box) {
    const data = signals();
    if (!data.chosen.length && !data.saved.length) { box.innerHTML = '<p>Save or choose a few things first, then try again.</p>'; return; }
    box.innerHTML = '<p>Looking for patterns…</p>';
    let r = await DNA.ai.patterns(data, KEYS), why = '';
    if (!box.isConnected) return;
    if (!r.ok) { why = r.message; const text = data.chosen.concat(data.saved).join(' | ').toLowerCase(); r = { patterns: KEYS.map(k => ({ key: k, n: text.split(k.replace(/s$/, '')).length - 1 })).filter(x => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 3).map(x => ({ key: x.key, reason: x.n + ' of the things you saved or chose lean this way.' })) }; }
    const head = why ? '<p>' + esc(why) + ' Worked out without AI:</p>' : '<p>Suggested by AI. Nothing is saved until you add it.</p>';
    box.innerHTML = r.patterns.length ? head + r.patterns.map(p => `<p><b>${esc(DNA.labels[p.key] || p.key)}</b>: ${esc(p.reason)} <button type="button" class="btn sec sm" data-add-pattern="${esc(p.key)}">Add to my Travel DNA</button></p>`).join('') : (why ? head : '') + '<p>No clear pattern yet.</p>';
  }
  addEventListener('click', e => {
    const find = e.target.closest('[data-patterns]');
    if (find) return void patterns(document.getElementById('ai-patterns'));
    const add = e.target.closest('[data-add-pattern]');
    if (add) { const k = add.dataset.addPattern; if (!KEYS.includes(k)) return; DNA.store.set('int.' + k, { dimension: 'interest', label: DNA.labels[k] || k, value: 1, weight: .5, polarity: 'like' }, { type: 'ai', evidence: 'Suggested by AI and confirmed by you.' }); add.textContent = 'Added'; add.disabled = true; }
  });

  /* ---------- choosing ---------- */
  const profileFor = t => { const P = DNA.personalize.profile(t); return { interests: Object.keys(P.weights || {}).filter(k => P.weights[k] > .2).slice(0, 8), avoid: (P.avoid || []).slice(0, 8), pace: P.pace || 'balanced', request: DNA.privacy.scrub(DNA.brief.summary(t).replace(/\.\s*$/, '') + '. ' + (t.raw || ''), 300).text, days: t.durationDays || null, budgetUsdPerPerson: (t.budget && t.budget.amount) || null, saved: chosen(t, l => l === 'saved'), alreadyPicked: chosen(t, l => l !== 'saved'), hidden: hidden(t) }; };
  const chosen = (t, ok) => Object.entries(CO.items(t.id)).filter(([, r]) => ok(r.level)).map(([id]) => (X.get(id) || {}).name).filter(Boolean).slice(0, 12).map(n => n.slice(0, 60));
  const hidden = t => Object.values((DNA.session.get(t.id) || {}).dismissed || {}).map(d => (PL.get((d && d.id) || d) || {}).name).filter(Boolean).slice(0, 8);
  async function pick(placeId) {
    const t = I.current(), options = X.list(placeId).slice(0, 40).map(x => ({ id: x.id, name: x.name.slice(0, 60), type: x.type, interests: x.interests.slice(0, 3) }));
    return DNA.ai.pick({ city: PL.get(placeId).name, days: (t && t.durationDays) || 4, traveler: profileFor(t), options });
  }
  async function choose(box) {
    const t = I.current(); if (!t) return;
    box.textContent = 'Choosing…';
    const res = DNA.recommend.run(DNA.recommend.inputFrom(t)), gone = hidden(t);
    const places = res.eligible.filter(r => !gone.includes(r.place.name)).slice(0, 8).map(r => ({ id: r.place.id, name: r.place.name, about: r.place.line, costPerDayUsd: r.place.cost.activities }));
    if (!places.length) { box.textContent = 'There are no places to choose from yet.'; return; }
    let r = await DNA.ai.rank({ request: DNA.privacy.scrub(DNA.brief.summary(t).replace(/\.\s*$/, '') + '. ' + (t.raw || ''), 300).text, traveler: profileFor(t), places }), why = '';
    if (!box.isConnected) return;
    if (!r.ok) { why = r.message; r = { best: places.slice(0, 3).map(p => ({ id: p.id, why: p.about })) }; }
    box.innerHTML = (why ? '<p>' + esc(why) + ' Ranked without AI:</p>' : '<p><b>Chosen by AI for you</b></p>') + r.best.map(b => `<p><a href="#/place/${esc(b.id)}">${esc(PL.get(b.id).name)}</a>: ${esc(b.why)}</p>`).join('');
  }
  addEventListener('click', e => { const b = e.target.closest('[data-ai-choose]'); if (b) choose(document.getElementById('ai-choice')); });

  DNA.assist = { understand, edit, context, pick };
})();
