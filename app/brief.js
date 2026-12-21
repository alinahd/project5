/* SERVICE + PRESENTATION: the living trip brief.
   The trip as the user sees it: what is fixed, what is wanted, what is flexible, what to avoid.
   Explicit intent comes from tripIntent; Travel DNA is carried in as a quiet starting point and can be
   switched off for one trip without touching the profile. Today's request always outranks stored preferences.
   `DNA.brief.forEngine(t)` is the structured contract a recommendation engine reads later. */
(function () {
  const S = DNA.store, E = DNA.engine, I = DNA.intent, O = DNA.intentOps, C = DNA.catalog;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PRIO = [['must', 'Must'], ['prefer', 'Prefer'], ['flex', 'Flexible'], ['avoid', 'Avoid']];
  const COLS = { must: ['Must have', 'Fixed. Anything that doesn’t fit is left out.'], prefer: ['Would like', 'Shapes what comes first.'], flex: ['Open to change', 'Happy to be talked out of it.'], avoid: ['Rather not', 'Kept out of what you see.'] };
  const T2D = { outdoors: 'outdoor', 'hidden-gems': 'hidden' }, D2T = { outdoor: 'outdoors', hidden: 'hidden-gems' };
  const ENV_D2T = { coast: 'coastal', city: 'city', mountain: 'mountains', country: 'countryside', forest: 'forest' };
  const lab = (a, v) => O.labelOf(a, v);
  const fmtDur = d => d === 1 ? '1 day' : d % 7 === 0 ? (d / 7 === 1 ? '1 week' : d / 7 + ' weeks') : d + ' days';
  const SYM = { USD: '$', EUR: '€', GBP: '£' };

  /* ---- Travel DNA carry-over: starting point only ---- */
  function carry(t) {
    const res = { has: S.has(), on: t.useDNA !== false, items: [], off: [], setAside: [] };
    if (!res.has) return res;
    const off = new Set(t.dnaOff || []), man = t.manual || {}, rem = man.remove || {};
    const stated = a => new Set((t[a] || []).map(v => typeof v === 'string' ? v : v.key));
    const ints = stated('interests'), envs = stated('environments'), avoid = stated('avoid');
    const userRemoved = (a, k) => rem[a] && k in rem[a];
    const push = it => { (off.has(it.id) ? res.off : res.items).push(it); };
    // interests the person likes
    E.interests().slice(0, 4).forEach(p => {
      const dk = p.key.split('.')[1], k = D2T[dk] || dk;
      if (ints.has(k)) return;
      if (avoid.has(k) || userRemoved('interests', k)) { res.setAside.push({ label: p.label, why: 'you said you don’t want it on this trip' }); return; }
      push({ id: 'dna:' + p.key, a: 'interests', k, label: DNA.labels[k] || p.label, prio: 'prefer', kind: 'interest' });
    });
    // kinds of place: only when nothing about the setting is stated today
    const settingStated = envs.size || (t.destinations || []).length || (t.climate || []).length;
    E.envs().slice(0, 2).forEach(p => {
      const dk = p.key.split('.')[1], k = ENV_D2T[dk]; if (!k) return;
      if (settingStated) { if (!envs.has(k)) res.setAside.push({ label: p.label, why: (t.destinations || []).length ? 'you named a place' : 'you asked for something else today' }); return; }
      push({ id: 'dna:' + p.key, a: 'environments', k, label: DNA.labels[k] || p.label, prio: 'prefer', kind: 'env' });
    });
    // pace: only if not stated
    const pace = E.scale('pace');
    if (pace != null && !t.pace) push({ id: 'dna:style.pace', a: 'pace', k: pace < 34 ? 'slow' : pace > 66 ? 'fast' : 'mid', label: pace < 34 ? 'Unhurried pace' : pace > 66 ? 'Full days' : 'Balanced pace', prio: 'prefer', kind: 'pace' });
    // things to avoid
    S.list('int.').concat(S.list('env.')).filter(p => p.polarity === 'avoid' && p.key.split('.').length === 2).forEach(p => {
      const dk = p.key.split('.')[1], k = D2T[dk] || ENV_D2T[dk] || dk;
      if (ints.has(k) || envs.has(k)) { res.setAside.push({ label: 'Avoiding ' + p.label.toLowerCase(), why: 'you asked for it today' }); return; }
      push({ id: 'dna:' + p.key, a: 'avoid', k, label: 'Not ' + p.label.toLowerCase(), prio: 'avoid', kind: 'avoid' });
    });
    // requirements are must-haves, not preferences
    S.get().requirements.forEach(r => push({ id: 'dna:req.' + r.id, a: 'requirements', k: r.id, label: r.label, prio: 'must', kind: 'req', locked: true }));
    return res;
  }

  /* ---- priorities ---- */
  const defPrio = { budget: t => ({ must: 'must', prefer: 'prefer', flexible: 'flex' }[t.budget && t.budget.flexibility] || 'prefer'), travelers: () => 'must', destinations: () => 'must', avoid: () => 'avoid' };
  const prioOf = (t, row) => (t.prio && t.prio[row.id]) || (defPrio[row.f] ? defPrio[row.f](t) : 'prefer');

  function rows(t) {
    const out = [], src = f => (t.sources || {})[f] || 'written', isrc = (a, k) => (t.itemSources || {})[a + ':' + k] || 'written';
    const add = r => out.push(Object.assign({ prio: null }, r));
    if (t.durationDays) add({ id: 'durationDays', f: 'durationDays', label: fmtDur(t.durationDays), cat: 'When', src: src('durationDays'), edit: 'duration', scalar: 'durationDays' });
    if (t.dates) add({ id: 'dates', f: 'dates', label: t.dates.label || (t.dates.month ? t.dates.month + (t.dates.year ? ' ' + t.dates.year : '') : (t.dates.text || '').replace(/^./, c => c.toUpperCase())), cat: 'When', src: src('dates'), edit: 'dates', scalar: 'dates' });
    if (t.budget) add({ id: 'budget', f: 'budget', label: t.budget.amount != null ? DNA.understand.format(t.budget.amount, t.budget.currency) : t.budget.tier === 'low' ? 'Keeping costs low' : 'Happy to spend more', cat: 'Budget', src: src('budget'), edit: 'budget', scalar: 'budget' });
    if (t.travelers || t.party) add({ id: 'travelers', f: 'travelers', label: t.travelers === 1 ? 'Traveling alone' : t.travelers ? t.travelers + ' travelers' : t.party === 'family' ? 'Family trip' : t.party === 'friends' ? 'With friends' : 'Travelers', cat: 'Who', src: src('travelers'), edit: 'travelers', scalar: 'travelers' });
    (t.destinations || []).forEach(d => add({ id: 'destinations:' + d.name, f: 'destinations', k: d.name, label: lab('destinations', d), cat: 'Where', src: isrc('destinations', d.name), x: ['item', 'destinations', d.name] }));
    ['environments', 'climate', 'interests'].forEach(a => (t[a] || []).forEach(v => add({ id: a + ':' + v, f: a, a, k: v, label: lab(a, v), cat: a === 'interests' ? 'Likes' : 'Where', src: isrc(a, v), x: ['item', a, v], movable: true })));
    if (t.pace) add({ id: 'pace', f: 'pace', k: t.pace, label: t.pace === 'slow' ? 'Unhurried pace' : t.pace === 'fast' ? 'Full days' : 'Balanced pace', cat: 'Pace', src: src('pace'), edit: 'pace', scalar: 'pace' });
    (t.avoid || []).forEach(v => add({ id: 'avoid:' + v.key, f: 'avoid', a: 'avoid', k: v.key, label: 'Not ' + v.label.toLowerCase(), cat: 'Rather not', src: isrc('avoid', v.key), x: ['item', 'avoid', v.key], movable: !!DNA.kindOf[v.key], avoidRow: true }));
    out.forEach(r => { r.prio = r.avoidRow && !(t.prio && t.prio[r.id]) ? 'avoid' : prioOf(t, r); });
    const c = carry(t);
    if (c.on) c.items.forEach(it => add({ id: it.id, f: 'dna', label: it.label, cat: 'Travel DNA', src: 'dna', dna: it, locked: it.locked, prio: (t.prio && t.prio[it.id]) || it.prio, movable: !it.locked }));
    return { rows: out, dna: c };
  }

  /* ---- structured output for later stages ---- */
  function forEngine(t) {
    const { rows: rs, dna } = rows(t), g = { must: [], prefer: [], flexible: [], avoid: [], dna: { used: [], off: dna.off.map(i => i.label), setAside: dna.setAside, enabled: dna.on } };
    rs.forEach(r => { const o = { id: r.id, field: r.dna ? r.dna.a : r.f, value: r.dna ? r.dna.k : r.k != null ? r.k : r.label, label: r.label, source: r.src }; (r.prio === 'flex' ? g.flexible : g[r.prio]).push(o); if (r.src === 'dna') g.dna.used.push(r.label); });
    g.trip = { intentType: t.intentType, durationDays: t.durationDays, dates: t.dates, budget: t.budget, travelers: t.travelers, destinations: t.destinations };
    return g;
  }

  function summary(t) {
    const bits = [];
    const dur = t.durationDays ? (t.durationDays % 7 === 0 ? t.durationDays / 7 + '-week' : t.durationDays + '-day') : null;
    const des = (t.destinations || []).map(d => lab('destinations', d));
    const mood = ['climate', 'environments', 'interests'].reduce((a, k) => a.concat((t[k] || []).slice(0, 2).map(v => lab(k, v).toLowerCase() + (k === 'climate' ? ' weather' : ''))), []).slice(0, 3);
    let s = (dur ? 'A ' + dur : 'A') + ' trip' + (des.length ? ' to ' + des.join(' or ') : '');
    if (mood.length) s += ' with ' + (mood.length > 1 ? mood.slice(0, -1).join(', ') + ' and ' + mood[mood.length - 1] : mood[0]);
    if (t.dates) s += ', ' + (t.dates.label || (t.dates.month ? 'in ' + t.dates.month : t.dates.text || ''));
    if (t.travelers === 1) s += ', on your own'; else if (t.travelers) s += ', for ' + t.travelers; else if (t.party === 'family') s += ', as a family'; else if (t.party === 'friends') s += ', with friends';
    if (t.budget && t.budget.amount != null) s += ', ' + (t.budget.flexibility === 'must' ? 'up to ' : 'around ') + DNA.understand.format(t.budget.amount, t.budget.currency);
    return s + '.';
  }
  const missing = t => [['durationDays', 'How long', 'duration'], ['dates', 'When', 'dates'], ['budget', 'Budget', 'budget'], ['travelers', 'Who’s going', 'travelers']].filter(([f]) => !t[f] && !(f === 'travelers' && t.party));

  /* ---- operations ---- */
  const ops = {
    setPrio(t, row, p) {
      if (row.f === 'budget') { O.setScalar('budget', Object.assign({ amount: 1000, currency: 'USD' }, t.budget, { flexibility: p === 'flex' ? 'flexible' : p === 'avoid' ? 'prefer' : p }), 'edited'); return; }
      if (row.movable && row.a && row.f !== 'dna') {
        const k = row.k, kind = DNA.kindOf[k];
        if (p === 'avoid' && row.a !== 'avoid') { O.removeItem(row.a, k); O.addItem('avoid', { key: k, label: DNA.labels[k] || k }, 'edited'); const pr = Object.assign({}, t.prio); delete pr[row.id]; I.patch({ prio: pr }); return; }
        if (p !== 'avoid' && row.a === 'avoid' && kind) { O.removeItem('avoid', k); O.addItem(kind, k, 'edited'); const pr = Object.assign({}, I.current().prio); pr[kind + ':' + k] = p; I.patch({ prio: pr }); return; }
      }
      const pr = Object.assign({}, t.prio); pr[row.id] = p; I.patch({ prio: pr });
    },
    offForTrip(t, id) { I.patch({ dnaOff: (t.dnaOff || []).concat([id]) }); },
    restore(t, id) { I.patch({ dnaOff: (t.dnaOff || []).filter(x => x !== id) }); },
    useDNA(t, on) { I.patch({ useDNA: on }); },
    /* Explicit, opt-in: write something the person chose on this trip into their Travel DNA. */
    remember(row) {
      const k = row.k; if (row.a === 'interests' || row.a === 'avoid') { const dk = T2D[k] || k, ci = C.interests.find(x => x.k === dk); if (!ci) return false; S.set('int.' + dk, { dimension: 'int', label: ci.l, weight: .5, polarity: row.a === 'avoid' ? 'avoid' : 'like', status: 'confirmed' }, { type: 'trip', evidence: 'You chose it while planning a trip' }); return true; }
      if (row.a === 'environments') { const dk = Object.keys(ENV_D2T).find(x => ENV_D2T[x] === k), ce = C.envs.find(x => x.k === dk); if (!ce) return false; S.set('env.' + dk, { dimension: 'env', label: ce.l, weight: .5, polarity: 'like', status: 'confirmed' }, { type: 'trip', evidence: 'You chose it while planning a trip' }); return true; }
      return false;
    },
    remembered(row) { const k = row.k; if (row.a === 'interests' || row.a === 'avoid') return !!S.pref('int.' + (T2D[k] || k)); if (row.a === 'environments') { const dk = Object.keys(ENV_D2T).find(x => ENV_D2T[x] === k); return !!(dk && S.pref('env.' + dk)); } return false; }
  };

  /* ---- presentation ---- */
  const tag = r => r.src === 'dna' ? '<span class="tg dna" title="From your Travel DNA. Only a starting point for this trip.">Travel DNA</span>' : r.src === 'asked' ? '<span class="tg" title="You answered this">Answered</span>' : r.src === 'edited' ? '<span class="tg" title="You set this">Set by you</span>' : '<span class="tg" title="From what you wrote">You wrote</span>';
  function render(host, t, ctx) {
    ctx = ctx || {};
    if (!t || !t.raw) { host.innerHTML = ''; host.hidden = true; return; }
    host.hidden = false;
    const { rows: rs, dna } = rows(t), m = missing(t), by = { must: [], prefer: [], flex: [], avoid: [] };
    rs.forEach(r => (by[r.prio] || by.prefer).push(r));
    const remember = r => r.src !== 'dna' && !r.locked && (r.a === 'interests' || r.a === 'environments' || r.a === 'avoid') ? (ops.remembered(r) ? '<span class="rm done">In your Travel DNA</span>' : `<button type="button" class="rm" data-b="remember" data-id="${esc(r.id)}" title="Use this as a starting point on future trips">Remember for next time</button>`) : '';
    const rowH = r => `<li class="brow ${r.src === 'dna' ? 'isdna' : ''}"><div class="bl"><b>${esc(r.label)}</b>${tag(r)}</div><div class="bm">${r.locked ? '<span class="lock">Required for you</span>' : `<div class="seg" role="radiogroup" aria-label="Priority for ${esc(r.label)}">${PRIO.filter(([p]) => p !== 'avoid' || r.movable || r.prio === 'avoid').map(([p, l]) => `<button type="button" role="radio" aria-checked="${r.prio === p}" class="${r.prio === p ? 'on' : ''}" data-b="prio" data-id="${esc(r.id)}" data-p="${p}"${r.avoidRow && !r.movable ? ' disabled' : ''}>${l}</button>`).join('')}</div>`}${r.src === 'dna' ? `<button type="button" class="rm" data-b="off" data-id="${esc(r.dna.id)}">Not on this trip</button>` : (r.edit ? `<button type="button" class="rm" data-b="edit" data-e="${r.edit}">Change</button>` : '') + remember(r)}</div></li>`;
    const col = p => `<section class="bcol c-${p}" aria-label="${COLS[p][0]}"><header><h3>${COLS[p][0]}</h3><small>${COLS[p][1]}</small></header><ul>${by[p].length ? by[p].map(rowH).join('') : '<li class="bempty">Nothing here yet</li>'}</ul></section>`;
    const dnaNote = dna.has ? `<div class="bdna"><div><b>${dna.on ? 'Using your Travel DNA as a starting point.' : 'Your Travel DNA is not used on this trip.'}</b> ${dna.on ? 'It adds ' + (dna.items.length ? dna.items.length + (dna.items.length > 1 ? ' things' : ' thing') : 'nothing new') + ' here and never overrides what you ask for today.' : 'Nothing from your profile is applied here.'}${dna.setAside.length ? `<ul class="aside">${dna.setAside.map(a => `<li>Set aside <b>${esc(a.label.toLowerCase())}</b>: ${esc(a.why)}.</li>`).join('')}</ul>` : ''}${dna.off.length ? `<ul class="aside">${dna.off.map(i => `<li>Turned off for this trip: <b>${esc(i.label.toLowerCase())}</b> <button type="button" class="rm" data-b="restore" data-id="${esc(i.id)}">Put back</button></li>`).join('')}</ul>` : ''}</div><button type="button" class="btn sec sm" data-b="usedna" data-on="${dna.on ? 0 : 1}">${dna.on ? 'Don’t use it for this trip' : 'Use my Travel DNA'}</button></div>` : '<div class="bdna"><div><b>No Travel DNA yet.</b> That’s fine. Anything you choose here can be remembered for next time, one item at a time.</div><a class="btn sec sm" href="#/dna">Create my Travel DNA</a></div>';
    host.innerHTML = `<div class="bhead"><div><small class="eyebrow">Your trip so far</small><h2>${esc(summary(t))}</h2></div>${ctx.explore !== false ? '<button type="button" class="btn pri" data-b="explore">See places that could fit</button>' : ''}</div>
    ${m.length ? `<div class="bopen"><span>Still open</span>${m.map(([f, l, e]) => `<button type="button" class="opt" data-b="edit" data-e="${e}">${l}</button>`).join('')}</div>` : ''}
    <div class="bcols">${['must', 'prefer', 'flex', 'avoid'].map(col).join('')}</div>${dnaNote}`;
  }

  function mount(host, handlers) {
    host.addEventListener('click', e => {
      const b = e.target.closest('[data-b]'); if (!b) return; const t = I.current(); if (!t) return; const act = b.dataset.b, id = b.dataset.id;
      const { rows: rs } = rows(t), row = rs.find(r => r.id === id);
      if (act === 'prio' && row) ops.setPrio(t, row, b.dataset.p);
      else if (act === 'off') ops.offForTrip(t, id);
      else if (act === 'restore') ops.restore(t, id);
      else if (act === 'usedna') ops.useDNA(t, b.dataset.on === '1');
      else if (act === 'remember' && row) { ops.remember(row); }
      else if (act === 'edit') { handlers.edit && handlers.edit(b.dataset.e); return; }
      else if (act === 'explore') { handlers.explore && handlers.explore(); return; }
      handlers.change && handlers.change();
    });
  }
  DNA.brief = { rows, carry, forEngine, summary, missing, render, mount, ops };
})();
