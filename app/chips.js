/* PRESENTATION: the interpreted trip as editable interface, plus contextual questions.
   Chips are views of tripIntent; every control writes through DNA.intentOps, so text, chips and answers stay in agreement.
   The question component is chosen by the kind of information needed (stepper, slider, months, photographs, scale). */
(function () {
  const I = DNA.intent, O = DNA.intentOps;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SYM = { USD: '$', EUR: '€', GBP: '£' };
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const fmtDur = d => d === 1 ? '1 day' : d % 7 === 0 ? (d / 7 === 1 ? '1 week' : d / 7 + ' weeks') : d + ' days';
  const fmtBudget = b => b && b.amount != null ? (b.flexibility === 'must' ? 'Up to ' : b.flexibility === 'prefer' ? 'About ' : '') + DNA.understand.format(b.amount, b.currency) + (b.per === 'person' ? ' each' : b.per === 'group' ? ' total' : '') : b && b.tier === 'low' ? 'Keeping costs low' : b && b.tier === 'high' ? 'Happy to spend more' : 'Budget';
  const fmtTrav = (n, party) => n === 1 ? 'Traveling alone' : n ? (party === 'couple' ? 'Two travelers' : n + ' travelers') : party === 'family' ? 'Family trip' : party === 'friends' ? 'With friends' : 'Travelers';
  const fmtDates = d => d.label ? d.label : d.month ? (d.year ? d.month + ' ' + d.year : d.month) : (d.text || '').replace(/^./, c => c.toUpperCase());
  const fmtPace = p => p === 'slow' ? 'Unhurried pace' : p === 'fast' ? 'Full days' : 'Balanced pace';
  const state = { open: null, host: null, panel: null, onChange: () => {}, qid: null, lastKey: '' };

  function chips(t) {
    const out = [], src = (f) => (t.sources || {})[f], isrc = (a, k) => (t.itemSources || {})[a + ':' + k];
    if (t.origin) out.push({ f: 'origin', label: 'From ' + t.origin, src: src('origin'), x: ['scalar', 'origin'] });
    (t.destinations || []).forEach(d => out.push({ f: 'destinations', label: O.labelOf('destinations', d), src: isrc('destinations', d.name), x: ['item', 'destinations', d.name] }));
    if (t.reference) out.push({ f: 'reference', label: 'Like ' + t.reference, src: src('reference'), x: ['scalar', 'reference'] });
    if (t.durationDays) out.push({ f: 'durationDays', label: fmtDur(t.durationDays), src: src('durationDays'), edit: 'duration', x: ['scalar', 'durationDays'] });
    if (t.dates) out.push({ f: 'dates', label: fmtDates(t.dates), src: src('dates'), edit: 'dates', x: ['scalar', 'dates'] });
    if (t.budget) out.push({ f: 'budget', label: fmtBudget(t.budget), src: src('budget'), edit: 'budget', x: ['scalar', 'budget'] });
    if (t.travelers || t.party) out.push({ f: 'travelers', label: fmtTrav(t.travelers, t.party), src: src('travelers'), edit: 'travelers', x: ['scalar', 'travelers'] });
    ['climate', 'environments', 'interests'].forEach(a => (t[a] || []).forEach(v => out.push({ f: a, label: DNA.labels[v] || v, src: isrc(a, v), x: ['item', a, v] })));
    if (t.pace) out.push({ f: 'pace', label: fmtPace(t.pace), src: src('pace'), edit: 'pace', x: ['scalar', 'pace'] });
    (t.avoid || []).forEach(v => out.push({ f: 'avoid', label: 'Not ' + v.label.toLowerCase(), av: true, src: isrc('avoid', v.key), x: ['item', 'avoid', v.key] }));
    DNA.understand.needsOf(t).forEach(n => out.push({ f: 'needs', label: n.label, src: 'written', x: ['need', n.key] }));
    return out;
  }

  /* ---- reusable input components (also used for editing a chip) ---- */
  const stepper = (val, unit, min, max, picks) => `<div class="cmp"><div class="step"><button type="button" data-c="dec" aria-label="Less">−</button><output>${val == null ? '–' : val} ${unit}${val === 1 ? '' : 's'}</output><button type="button" data-c="inc" aria-label="More">+</button></div>${picks ? `<div class="picks">${picks.map(([l, v]) => `<button type="button" class="opt ${val === v ? 'on' : ''}" data-c="pick" data-v="${v}">${l}</button>`).join('')}</div>` : ''}</div>`;
  const budgetCmp = b => { const a = b && b.amount != null ? b.amount : 1000, f = b && b.flexibility === 'must' ? 'must' : 'prefer', sym = SYM[(b && b.currency) || 'USD'] || '$'; return `<div class="cmp"><div class="big"><output id="bv">${sym}${Number(a).toLocaleString()}</output></div><input type="range" min="100" max="5000" step="50" value="${a}" data-c="budget" aria-label="Budget"><div class="picks"><button type="button" class="opt ${f === 'prefer' ? 'on' : ''}" data-c="flex" data-v="prefer">About this</button><button type="button" class="opt ${f === 'must' ? 'on' : ''}" data-c="flex" data-v="must">A firm limit</button></div></div>`; };
  const datesCmp = d => { const now = new Date(), items = []; for (let i = 0; i < 12; i++) { const dt = new Date(now.getFullYear(), now.getMonth() + i, 1); items.push([MON[dt.getMonth()], dt.getFullYear()]); } return `<div class="cmp"><div class="months">${items.map(([m, y]) => `<button type="button" class="opt ${d && d.month === m ? 'on' : ''}" data-c="month" data-m="${m}" data-y="${y}">${m.slice(0, 3)}${y !== now.getFullYear() ? ' ’' + String(y).slice(2) : ''}</button>`).join('')}</div></div>`; };
  const paceCmp = p => `<div class="cmp"><div class="lab2"><span>Slow</span><span>Packed</span></div><input type="range" min="0" max="100" value="${p === 'slow' ? 15 : p === 'fast' ? 85 : 50}" data-c="pace" aria-label="Pace"><div class="say" id="pv">${fmtPace(p || 'mid')}</div></div>`;
  const photoCmp = (opts, picked) => `<div class="cmp"><div class="ptiles">${opts.map(o => `<button type="button" class="pt2 ${picked.includes(o.v) ? 'on' : ''}" data-c="photo" data-v="${o.v}" data-a="${o.a}" aria-pressed="${picked.includes(o.v)}"><img src="assets/images/photos/${o.img}.jpg" alt="" loading="lazy" data-drop><span>${esc(o.l)}</span></button>`).join('')}</div></div>`;

  /* ---- contextual questions: only what is missing, one at a time, with the control that fits ---- */
  const ENV_OPTS = [{ l: 'Coast', v: 'coastal', a: 'environments', img: 'coast' }, { l: 'City', v: 'city', a: 'environments', img: 'city' }, { l: 'Mountains', v: 'mountains', a: 'environments', img: 'mountain' }, { l: 'Countryside', v: 'countryside', a: 'environments', img: 'country' }];
  const BEACH_OPTS = [{ l: 'Secluded and quiet', v: 'secluded-beaches', a: 'interests', img: 'coast-secluded' }, { l: 'Lively, with people', v: 'lively-beaches', a: 'interests', img: 'coast-clubs' }, { l: 'Resort comfort', v: 'resort-beaches', a: 'interests', img: 'coast-resorts' }];
  function allQuestions(t) {
    if (!t || !t.raw || t.raw.length < 14 || !t.intentType || t.intentType === 'existing-trip') return [];
    const has = a => (t[a] || []).length;
    const q = [];
    if (t.intentType !== 'known-destination' && !has('environments') && !has('interests') && !has('climate') && !(t.destinations || []).length) q.push({ id: 'env', title: 'What kind of place pulls you in?', kind: 'photos', opts: ENV_OPTS });
    if (!t.durationDays) q.push({ id: 'duration', title: 'How long are you thinking?', kind: 'duration' });
    if (!t.budget && t.intentType !== 'known-destination') q.push({ id: 'budget', title: 'Roughly what would you like to spend?', kind: 'budget' });
    if (!t.dates) q.push({ id: 'dates', title: 'When are you thinking of going?', kind: 'dates' });
    if (!t.travelers) q.push({ id: 'travelers', title: t.party === 'family' ? 'How many of you are going?' : t.party === 'friends' ? 'How many of you are going?' : 'Who’s coming?', kind: 'travelers' });
    if ((t.interests || []).includes('beaches') && !(t.interests || []).some(v => /-beaches$/.test(v))) q.push({ id: 'beachstyle', title: 'What kind of beach?', kind: 'photos', opts: BEACH_OPTS });
    const dnaPace = DNA.store.has() && DNA.engine.scale('pace') != null && t.useDNA !== false && !(t.dnaOff || []).includes('dna:style.pace');
    if (!t.pace && !dnaPace) q.push({ id: 'pace', title: 'How do you like your days?', kind: 'pace' });
    return q;
  }
  function nextQuestion(t) { if (!t || (t.asked || 0) >= 4) return null; const sk = t.skipped || []; return allQuestions(t).find(x => !sk.includes(x.id)) || null; }

  const comp = (kind, t) => kind === 'duration' ? stepper(t.durationDays, 'day', 1, 30, [['Weekend', 2], ['4 days', 4], ['1 week', 7], ['10 days', 10], ['2 weeks', 14]]) : kind === 'travelers' ? stepper(t.travelers || 1, 'traveler', 1, 12, [['Just me', 1], ['Two', 2], ['Small group', 4]]) : kind === 'budget' ? budgetCmp(t.budget) : kind === 'dates' ? datesCmp(t.dates) : kind === 'pace' ? paceCmp(t.pace) : '';

  function render(t, ctx) {
    const h = state.host, p = state.panel; if (!h) return;
    if (!t || !t.raw) { h.innerHTML = ''; p.innerHTML = ''; p.classList.remove('in'); state.open = null; state.qid = null; state.paneKey = null; return; }
    const cs = chips(t), prev = state.lastKey.split('|');
    h.innerHTML = (cs.length ? '<span class="lbl">Picking up on</span>' : '') + cs.map((c, i) => { const key = c.f + ':' + c.label; const isNew = !prev.includes(key); return `<span class="pill ${c.av ? 'av' : ''} ${c.src && c.src !== 'written' ? 'ed' : ''} ${isNew ? 'new' : ''}" title="${c.src === 'written' ? 'From what you wrote' : c.src === 'asked' ? 'You answered this' : 'You set this'}">${c.edit ? `<button type="button" class="lab" data-edit="${c.edit}">${esc(c.label)}</button>` : `<span class="lab">${esc(c.label)}</span>`}<button type="button" class="x" data-rm="${i}" aria-label="Remove ${esc(c.label)}">✕</button></span>`; }).join('') + (cs.length ? '<button type="button" class="pill add" data-add="1">+ Add</button>' : (ctx && ctx.text && ctx.text.length > 14 && ctx.text.split(' ').length > 2 && !ctx.understood ? '<span class="dim">I can’t pick anything out of that yet. Try adding where, when, how long, a budget or what you’d like to do.</span>' : ''));
    state.lastKey = cs.map(c => c.f + ':' + c.label).join('|'); state.chips = cs;
    // panel: an open editor wins; a question stays until answered or skipped; otherwise the next relevant question
    const sk = t.skipped || [];
    if (state.open) { if (state.open.kind === 'add') { /* add panel manages itself */ } else if (state.paneKey !== 'edit:' + state.open.kind) { state.paneKey = 'edit:' + state.open.kind; panelHTML(state.open.kind, state.open.title, t, true); } return; }
    let q = null;
    if (ctx && ctx.noQuestions) q = null;
    else if (state.qid && state.cur && state.cur.q && !sk.includes(state.cur.id) && (state.qTouched || allQuestions(t).some(x => x.id === state.cur.id))) q = state.cur.q;
    else q = nextQuestion(t);
    if (q) { if (state.qid !== q.id || state.paneKey !== 'q:' + q.id) { state.qid = q.id; state.paneKey = 'q:' + q.id; state.qTouched = false; panelHTML(q.kind, q.title, t, false, q); } }
    else if (state.qid || p.innerHTML) { state.qid = null; state.paneKey = null; p.classList.remove('in'); setTimeout(() => { if (!state.qid && !state.open) p.innerHTML = ''; }, 500); }
  }
  function panelHTML(kind, title, t, editing, q) {
    const p = state.panel; state.cur = { kind, id: q && q.id, editing, q };
    const picked = kind === 'photos' ? [].concat(...q.opts.map(o => (t[o.a] || []).includes(o.v) ? [o.v] : [])) : [];
    const body = kind === 'photos' ? photoCmp(q.opts, picked) : comp(kind, t);
    p.innerHTML = `<div class="card2"><div class="qh"><b>${esc(title)}</b>${editing ? '<button type="button" class="lnk" data-c="close">Done</button>' : '<span><button type="button" class="lnk" data-c="skip">Skip</button></span>'}</div>${body}${!editing ? '<div class="qf"><button type="button" class="go" data-c="done">Continue</button></div>' : ''}</div>`;
    requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add('in')));
  }
  function addPanel(t) {
    const have = a => new Set((t[a] || []));
    const groups = [['Interests', 'interests', ['beaches', 'nightlife', 'food', 'art', 'architecture', 'history', 'outdoors', 'wellness', 'adventure', 'social', 'photography', 'music', 'markets', 'shopping', 'hidden-gems']], ['Places', 'environments', ['coastal', 'city', 'mountains', 'countryside', 'forest', 'desert']], ['Weather', 'climate', ['warm', 'mild', 'cold', 'tropical']]];
    state.panel.innerHTML = `<div class="card2"><div class="qh"><b>Add to your trip</b><button type="button" class="lnk" data-c="close">Done</button></div>${groups.map(([n, a, vals]) => `<div class="grp2"><small>${n}</small><div class="picks">${vals.filter(v => !have(a).has(v)).map(v => `<button type="button" class="opt" data-c="additem" data-a="${a}" data-v="${v}">${esc(DNA.labels[v] || v)}</button>`).join('')}</div></div>`).join('')}</div>`;
    requestAnimationFrame(() => requestAnimationFrame(() => state.panel.classList.add('in')));
  }

  function bind() {
    const cur = () => I.current(), change = () => state.onChange();
    state.host.addEventListener('click', e => {
      const t = cur(); if (!t) return;
      const rm = e.target.closest('[data-rm]'), ed = e.target.closest('[data-edit]'), ad = e.target.closest('[data-add]');
      if (rm) { const c = state.chips[+rm.dataset.rm]; const [kind, f, k] = c.x; if (kind === 'need') { const t = I.current(); I.patch({ needsOff: (t.needsOff || []).concat(f), needsExtra: (t.needsExtra || []).filter(x => x !== f) }); } else if (kind === 'scalar') O.clearScalar(f); else O.removeItem(f, k); state.qid = null; change(); }
      else if (ed) { state.paneKey = null; state.open = { kind: ed.dataset.edit, title: { duration: 'How long?', dates: 'When?', budget: 'Budget', travelers: 'Who’s going?', pace: 'Pace' }[ed.dataset.edit] }; state.qid = 'edit'; state.panel.classList.remove('in'); change(); }
      else if (ad) { state.paneKey = null; state.open = { kind: 'add' }; state.qid = 'add'; state.panel.classList.remove('in'); addPanel(t); }
    });
    state.panel.addEventListener('click', e => {
      const b = e.target.closest('[data-c]'); if (!b) return; const t = cur(); if (!t) return; const c = b.dataset.c, C = state.cur || {}; state.qTouched = true;
      const field = { duration: 'durationDays', travelers: 'travelers' }[C.editing ? (state.open || {}).kind : C.kind];
      const how = C.editing ? 'edited' : 'asked';
      if (c === 'close') { state.open = null; state.qid = null; state.paneKey = null; state.panel.classList.remove('in'); change(); return; }
      if (c === 'skip') { O.skip(C.id); state.qid = null; state.panel.classList.remove('in'); setTimeout(change, 250); return; }
      if (c === 'done') { if (C.kind === 'budget' && !t.budget) O.setScalar('budget', { amount: 1000, currency: 'USD', flexibility: 'prefer' }, 'asked'); if (C.kind === 'travelers' && !t.travelers) O.setScalar('travelers', 1, 'asked'); O.answered(C.id); state.qid = null; state.panel.classList.remove('in'); setTimeout(change, 250); return; }
      if (c === 'additem') { O.addItem(b.dataset.a, b.dataset.v, 'edited'); b.classList.add('on'); b.disabled = true; setTimeout(() => { addPanelRefresh(); change(); }, 0); return; }
      if (c === 'inc' || c === 'dec') { const d = c === 'inc' ? 1 : -1, v = Math.max(1, Math.min(field === 'travelers' ? 12 : 30, (t[field] || (field === 'travelers' ? 1 : 3)) + d)); O.setScalar(field, v, how); change(); reopen(); return; }
      if (c === 'pick') { O.setScalar(field, +b.dataset.v, how); if (!C.editing) { O.answered(C.id); state.qid = null; state.panel.classList.remove('in'); setTimeout(change, 350); } else { change(); reopen(); } return; }
      if (c === 'month') { O.setScalar('dates', { month: b.dataset.m, year: +b.dataset.y, text: b.dataset.m }, how); if (!C.editing) { O.answered(C.id); state.qid = null; state.panel.classList.remove('in'); setTimeout(change, 350); } else { change(); reopen(); } return; }
      if (c === 'flex') { const bd = Object.assign({ amount: 1000, currency: 'USD' }, t.budget || {}, { flexibility: b.dataset.v }); O.setScalar('budget', bd, how); change(); reopen(); return; }
      if (c === 'photo') { const a = b.dataset.a, v = b.dataset.v; const on = b.classList.toggle('on'); b.setAttribute('aria-pressed', on); if (on) { O.addItem(a, v, 'asked'); } else O.removeItem(a, v); change(); return; }
    });
    state.panel.addEventListener('input', e => {
      const r = e.target.closest('[data-c]'); if (!r) return; state.qTouched = true; const t = cur(), C = state.cur || {}, how = C.editing ? 'edited' : 'asked';
      if (r.dataset.c === 'budget') { const old = t.budget || {}; const bd = { amount: +r.value, currency: old.currency || 'USD', flexibility: old.flexibility || 'prefer' }; const out = state.panel.querySelector('#bv'); out.textContent = (SYM[bd.currency] || '$') + bd.amount.toLocaleString(); clearTimeout(state._bt); O.setScalar('budget', bd, how); state._bt = setTimeout(change, 200); }
      if (r.dataset.c === 'pace') { const v = +r.value, pc = v < 34 ? 'slow' : v > 66 ? 'fast' : 'mid'; state.panel.querySelector('#pv').textContent = fmtPace(pc); O.setScalar('pace', pc, how); clearTimeout(state._bt); state._bt = setTimeout(change, 200); }
    });
    function reopen() { const t = cur(); if (!t) return; if (state.open && state.open.kind !== 'add') panelHTML(state.open.kind, state.open.title, t, true); else if (state.cur && state.cur.q) panelHTML(state.cur.kind, state.cur.q.title, t, false, state.cur.q); state.panel.classList.add('in'); }
    function addPanelRefresh() { const t = cur(); if (state.open && state.open.kind === 'add') { addPanel(t); state.panel.classList.add('in'); } }
  }

  DNA.chipsUI = { openEdit(kind) { if (!state.host) return; state.paneKey = null; state.open = { kind, title: { duration: 'How long?', dates: 'When?', budget: 'Budget', travelers: 'Who’s going?', pace: 'Pace' }[kind] }; state.qid = 'edit'; state.panel.classList.remove('in'); state.onChange(); }, mount(host, panel, onChange) { state.host = host; state.panel = panel; state.onChange = onChange; state.lastKey = ''; state.open = null; state.qid = null; state.paneKey = null; bind(); }, render, nextQuestion, chips };
})();
