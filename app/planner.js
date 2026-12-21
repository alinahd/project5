/* SERVICE: planning on the accepted itinerary. Edits, consequences, proposals, history, undo, natural language, alternatives.
   The ACCEPTED itinerary is the shared state: the traveler's collection (levels, day/time slots, durations), the plan settings in its
   meta (pace, walking, length, stay) and their constraints. Nothing else holds a copy of the trip.
   Everything proposed is DATA first: a proposal lists structured actions (move, remove, add, replace, dur, stay, pace, walk, days),
   each with a reason and its own estimated effect. A proposal is applied to a COPY, checked with the same generator and validator
   as the Stage D draft, and only then offered; accepting writes all chosen changes at once and keeps the previous state for undo.
   Whoever produced the actions (the rules below, or a live model through DNA.planner.provider) goes through the same checks.
   HONESTY: the planning logic here is deterministic and rule-based (simulated); no live model is connected. Costs, hours and
   travel times are prototype estimates. A reservation marked "booked" is the traveler's own statement: unlocking one here changes
   this plan only and does not cancel, refund or change anything real. */
(function () {
  const X = DNA.exp, IT = DNA.itinerary, CO = DNA.collection, CS = DNA.constraints, PL = DNA.places, KEY = 'ta.ver.v1';
  const short = id => String((X.get(id) || {}).name || id || '').split(/[:,]/)[0];
  const mid = r => (r[0] + r[1]) / 2, subs = new Set(), emit = () => subs.forEach(f => f());
  const vall = () => { const o = DNA.persist.read(KEY, {}); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; };
  const rec = (t, p) => Object.assign({ rev: 0, history: [] }, (vall()[t] || {})[p] || {});
  const save = (t, p, r) => { const o = vall(); o[t] = o[t] || {}; o[t][p] = r; DNA.persist.write(KEY, o); };
  let uid = 0; const nid = k => k + (++uid) + Date.now().toString(36).slice(-3);

  /* ---------- state ---------- */
  const clone = S => ({ entries: S.entries.map(e => Object.assign({}, e, { slot: e.slot ? Object.assign({}, e.slot) : null })), meta: Object.assign({}, S.meta), cons: Object.assign({}, S.cons) });
  const ctxOf = (tid, pid, trip) => { trip = trip || DNA.intent.all().find(t => t.id === tid); if (!trip) return null; const place = PL.get(pid); if (!place) return null; const P = DNA.personalize.profile(trip); return { tid, pid, place, P, trip, get cons() { return CS.get(tid, pid, P); } }; };
  const stateOf = c => ({ entries: CO.list(c.tid, c.pid).map(e => ({ id: e.id, level: e.level, slot: e.slot, dur: e.dur, at: e.at })), meta: CO.meta(c.tid, c.pid), cons: CS.raw(c.tid, c.pid) });
  const PACE_IN = { slow: 'slow', balanced: 'mid', fast: 'fast' };
  const inputs = (c, S) => { const m = S.meta || {}, o = { place: c.place, profile: Object.assign({}, c.P, m.pace ? { pace: PACE_IN[m.pace] } : {}, m.walk === 'low' ? { walkOk: false } : {}), entries: S.entries, meta: m }; if (m.days) o.days = m.days; return o; };
  const consOf = (c, S) => { const cc = CS.get(c.tid, c.pid, c.P); Object.entries(S.cons || {}).forEach(([k, v]) => { if (k === 'budget') { cc.budget.amount = v; cc.budget.src = 'you'; } else if (k === 'strict') cc.budget.strict = !!v; else if (cc[k] && typeof cc[k] === 'object') cc[k] = Object.assign({}, cc[k], { value: v, src: 'you' }); }); return cc; };
  const evalS = (c, S) => DNA.tripview.view(inputs(c, S), consOf(c, S));
  const sig = i => i.code + ':' + (i.ids || []).slice().sort().join('+');
  const bad = v => v.issues.filter(i => i.severity !== 'info');
  const entry = (S, id) => S.entries.find(e => e.id === id);
  const lensW = (c, x) => (c.P.weights ? x.interests.reduce((s, k) => s + (c.P.weights[k] || 0), 0) : 0) + (c.cons.priorities.value.some(k => x.interests.includes(k)) ? 1 : 0);
  const isPrio = (c, id) => { const x = X.get(id); return !!x && c.cons.priorities.value.some(k => x.interests.includes(k)); };
  const costMid = id => mid(X.get(id).cost.usd);
  const push = (acts, a) => { a.key = 'a' + (acts.length + 1); a.needs = a.needs || []; acts.push(a); return a; };

  /* ---------- actions: pure, on a copy ---------- */
  function applyAction(S, a) {
    const e = a.id ? entry(S, a.id) : null, prot = e && e.level === 'booked' && !a.force;
    switch (a.op) {
      case 'move': if (e && !prot) e.slot = { day: a.day, start: a.start || null, kind: 'pinned' }; break;
      case 'remove': if (e && !prot) { e.level = 'saved'; e.slot = null; } break;
      case 'add': { let n = e || (S.entries.push({ id: a.id, level: 'saved', slot: null, at: Date.now() }), S.entries[S.entries.length - 1]); if (n.level === 'saved') n.level = a.level || 'interested'; if (a.day) n.slot = { day: a.day, start: a.start || null, kind: 'pinned' }; break; }
      case 'replace': { if (e && !prot) { const d = e.slot && e.slot.day; e.level = 'saved'; e.slot = null; applyAction(S, { op: 'add', id: a.with, level: e.level === 'saved' ? 'interested' : e.level, day: a.day || d }); } break; }
      case 'dur': if (e && !prot) e.dur = a.min; break;
      case 'level': if (e && (!prot)) e.level = a.level; break;
      case 'protect': if (e) { if (a.mode === 'time') e.slot = { day: a.day, start: a.start, kind: 'pinned' }; else if (e.level === 'interested') e.level = 'must'; } break;
      case 'unprotect': if (e && !prot) { if (a.mode === 'time') e.slot = e.slot && e.slot.day ? { day: e.slot.day, start: null, kind: 'pinned' } : null; else if (e.level === 'must') e.level = 'interested'; } break;
      case 'unbook': if (e && e.level === 'booked') { e.level = 'must'; e.slot = e.slot ? { day: e.slot.day, start: e.slot.start, kind: 'pinned' } : null; } break;
      case 'stay': S.meta.stayType = a.type; break;
      case 'pace': S.meta.pace = a.v; break;
      case 'walk': S.meta.walk = a.v; break;
      case 'days': S.meta.days = a.n; break;
      case 'constraint': Object.assign(S.cons, a.patch); break;
    }
    return S;
  }
  const applyAll = (S, acts) => acts.reduce((s, a) => applyAction(s, a), clone(S));
  const timeLocked = e => e.level === 'booked' || (e.slot && e.slot.start);
  const protectedIds = S => S.entries.filter(e => e.level === 'booked' || (e.slot && e.slot.start && e.slot.kind === 'pinned')).map(e => e.id);

  /* ---------- measuring ---------- */
  function metrics(v) {
    const t = v.trip, b = v.budget, wk = Math.max(0, ...v.days.map(d => d.walkMin[1]));
    return { cost: b.estimateUsd.slice(), exp: b.experiencesUsd.slice(), stay: b.stay ? b.stay.totalUsd.slice() : [0, 0], stayName: b.stay ? b.stay.name : null, activities: v.counts.activities, activityMin: v.totals.activityMin, travelMin: v.totals.travelMin.slice(), freeMin: v.totals.freeMin, days: t.days, errors: v.issues.filter(i => i.severity === 'error').length, warns: v.issues.filter(i => i.severity === 'warn').length, walkMax: wk, perDay: v.days.map(d => ({ n: d.n, act: d.activityMin, travel: Math.round(mid(d.travelMin)), free: d.freeMin, walk: d.walkMin[1], density: d.density.key, ratio: d.density.ratio })), pace: t.pace };
  }
  function diff(v0, v1) {
    const s0 = new Set(bad(v0).map(sig)), s1 = new Set(bad(v1).map(sig));
    return { newIssues: bad(v1).filter(i => !s0.has(sig(i))), resolved: bad(v0).filter(i => !s1.has(sig(i))) };
  }
  /* what changed between two itineraries, per experience: for previews in the timeline */
  function compare(v0, v1) {
    const at = v => { const m = {}; v.days.forEach(d => d.blocks.filter(b => b.kind === 'activity').forEach(b => { m[b.id] = { day: d.n, start: b.start, name: b.shortName, durMin: b.durMin }; })); return m; }, a = at(v0), b = at(v1), ch = [];
    Object.keys(a).forEach(id => { if (!b[id]) ch.push({ id, kind: 'removed', from: a[id] }); else if (a[id].day !== b[id].day) ch.push({ id, kind: 'moved', from: a[id], to: b[id] }); else if (a[id].start !== b[id].start) ch.push({ id, kind: 'retimed', from: a[id], to: b[id] }); else if (a[id].durMin !== b[id].durMin) ch.push({ id, kind: 'resized', from: a[id], to: b[id] }); });
    Object.keys(b).forEach(id => { if (!a[id]) ch.push({ id, kind: 'added', to: b[id] }); });
    return ch;
  }

  /* ---------- history, commit, undo ---------- */
  function commit(c, label, S1, o) {
    o = o || {}; const S0 = stateOf(c), r = rec(c.tid, c.pid);
    r.history.push({ id: nid('h'), at: Date.now(), label, kind: o.kind || 'edit', rev: r.rev + 1, before: { entries: S0.entries, meta: S0.meta, cons: S0.cons }, after: protectedIds(S1) }); if (r.history.length > 25) r.history.shift();
    r.rev += 1; save(c.tid, c.pid, r);
    CO.replace(c.tid, c.pid, S1.entries, S1.meta); CS.replace(c.tid, c.pid, S1.cons); emit(); return r.rev;
  }
  function undo(tid, pid, o) {
    const c = ctxOf(tid, pid), r = rec(tid, pid), h = r.history[r.history.length - 1]; if (!c || !h) return { ok: false, reason: 'Nothing to undo.' };
    const now = stateOf(c), keep = new Set((h.after || []).concat(protectedIds({ entries: h.before.entries }))), lost = protectedIds(now).filter(id => !keep.has(id)).map(short);
    if (lost.length && !(o && o.force)) return { ok: false, conflict: lost, label: h.label, reason: `Undoing “${h.label}” would drop what you locked since: ${lost.join(', ')}.` };
    r.history.pop(); r.rev += 1; save(tid, pid, r); CO.replace(tid, pid, h.before.entries, h.before.meta); CS.replace(tid, pid, h.before.cons); emit(); return { ok: true, label: h.label };
  }
  const history = (tid, pid) => rec(tid, pid).history.slice().reverse().map(h => ({ id: h.id, at: h.at, label: h.label, kind: h.kind }));

  /* ---------- direct edits: applied at once if they cost nothing, otherwise a proposal that says what they cost ---------- */
  function edit(tid, pid, action, label) {
    const c = ctxOf(tid, pid), S0 = stateOf(c), v0 = evalS(c, S0), S1 = applyAll(S0, [action]), v1 = evalS(c, S1);
    const d = diff(v0, v1), booked = entry(S0, action.id) && entry(S0, action.id).level === 'booked' && !action.force && !['protect', 'unprotect', 'unbook'].includes(action.op);
    if (booked) return { status: 'blocked', reason: `${short(action.id)} is marked as booked by you. Unlock it first if the booking has changed (this doesn’t change a real reservation).` };
    if (!d.newIssues.length) { commit(c, label || describe(action), S1, { kind: 'edit' }); return { status: 'applied', label: label || describe(action) }; }
    return { status: 'consequences', proposal: editProposal(c, S0, v0, action, label || describe(action), S1, v1, d) };
  }
  function describe(a) {
    const n = a.id ? short(a.id) : '';
    return { move: `Moved ${n}${a.day ? ' to day ' + a.day : ''}${a.start ? ' at ' + a.start : ''}`, remove: `Removed ${n}`, add: `Added ${n}${a.day ? ' on day ' + a.day : ''}`, replace: `Replaced ${n} with ${short(a.with)}`, dur: `Changed ${n} to ${a.min} min`, protect: `Locked ${n}${a.mode === 'time' ? ' (time)' : ''}`, unprotect: `Unlocked ${n}`, unbook: `Unlocked ${n} in this plan`, level: `Marked ${n} as ${a.level}`, stay: 'Changed where you stay', pace: 'Changed the pace', walk: 'Changed walking', days: `Changed trip length to ${a.n} days` }[a.op] || 'Changed the plan';
  }
  /* suggestions that would remove the problems an edit creates: the Stage D proposals, plus grouping by neighborhood */
  function editProposal(c, S0, v0, action, label, S1, v1, d) {
    const acts = [], first = push(acts, Object.assign({}, action, { why: 'The change you made.' }));
    const R = IT.build(inputs(c, S1)), movable = id => { const e = entry(S1, id); return e && e.level !== 'booked' && !(e.slot && e.slot.start); };
    R.proposals.filter(p => p.kind === 'move' || p.kind === 'demote').slice(0, 3).forEach(p => p.changes.forEach(ch => { if (!movable(ch.id)) return; push(acts, Object.assign({ op: ch.op === 'pin' ? 'move' : 'remove', id: ch.id, why: p.text, needs: [first.key], optional: true }, ch.op === 'pin' ? { day: ch.day } : {})); }));
    group(c, S1, v1, action).forEach(g => push(acts, Object.assign({ needs: [first.key], optional: true }, g)));
    return finish(c, S0, v0, { kind: 'edit', text: label, params: {} }, acts, { component: 'conflict', source: 'rules', allowIssues: true, explain: `${label} creates ${d.newIssues.length} ${d.newIssues.length === 1 ? 'problem' : 'problems'}. You can apply it as it is, or with the adjustments below.`, problems: d.newIssues.map(i => i.text) });
  }
  /* a flexible experience in the same neighborhood as the one just moved, on another day: could it go to the same day? */
  function group(c, S1, v1, a) {
    if (!a.id || !['move', 'add'].includes(a.op) || !a.day) return []; const x = X.get(a.id), out = [], base = metrics(v1);
    S1.entries.filter(e => ['interested'].includes(e.level) && e.id !== a.id && !(e.slot && e.slot.start) && X.get(e.id) && X.get(e.id).area === x.area).forEach(e => {
      const cur = v1.days.find(d => d.blocks.some(b => b.id === e.id)); if (!cur || cur.n === a.day) return;
      const S2 = applyAll(S1, [{ op: 'move', id: e.id, day: a.day }]), v2 = evalS(c, S2), m2 = metrics(v2), dd = diff(v1, v2);
      const saved = Math.round(mid(base.travelMin) - mid(m2.travelMin)); if (!dd.newIssues.length && saved >= 10) out.push({ op: 'move', id: e.id, day: a.day, why: `${short(e.id)} is in ${((X.area(x.place, x.area) || {}).name || 'the same area')}, like ${short(a.id)}. Together on day ${a.day} they save about ${saved} min of getting around.` });
    });
    return out.slice(0, 2);
  }

  /* ---------- proposals ---------- */
  function finish(c, S0, v0, intent, acts, o) {
    o = o || {}; const rev = rec(c.tid, c.pid).rev, S1 = applyAll(S0, acts.filter(a => !a.optional)), v1 = evalS(c, S1), m0 = metrics(v0), m1 = metrics(v1), d = diff(v0, v1);
    acts.forEach(a => { const pre = closure({ actions: acts }, a.needs || []).map(k => acts.find(q => q.key === k)).filter(Boolean), Sb = applyAll(S0, pre), mb = pre.length ? metrics(evalS(c, Sb)) : m0, m = metrics(evalS(c, applyAll(Sb, [a])));
      a.impact = { costUsd: [m.cost[0] - mb.cost[0], m.cost[1] - mb.cost[1]], activityMin: m.activityMin - mb.activityMin, travelMin: Math.round(mid(m.travelMin) - mid(mb.travelMin)), freeMin: m.freeMin - mb.freeMin }; a.name = a.id && X.get(a.id) ? short(a.id) : null; });
    const keep = S0.entries.filter(e => e.level === 'booked' || e.level === 'must' || (e.slot && e.slot.start)).map(e => ({ id: e.id, name: short(e.id), why: e.level === 'booked' ? 'Booked by you' : e.level === 'must' ? 'Must-do' : 'Time you set' })).filter(k => !acts.some(a => a.id === k.id && ['remove', 'replace'].includes(a.op)));
    const p = {
      id: nid('p'), tripId: c.tid, placeId: c.pid, baseRev: rev, source: o.source || 'rules', intent, constraintChanges: acts.filter(a => a.op === 'constraint').reduce((r, a) => Object.assign(r, a.patch), {}),
      actions: acts, affected: [...new Set(acts.map(a => a.id).filter(id => id && X.get(id)))], deps: acts.flatMap(a => (a.needs || []).map(n => [n, a.key])), baseMetrics: m0, metrics: m1, delta: { costUsd: [m1.cost[0] - m0.cost[0], m1.cost[1] - m0.cost[1]], activityMin: m1.activityMin - m0.activityMin, travelMin: Math.round(mid(m1.travelMin) - mid(m0.travelMin)), freeMin: m1.freeMin - m0.freeMin, activities: m1.activities - m0.activities, days: m1.days - m0.days },
      preserved: keep, tradeoffs: o.tradeoffs || [], validation: { status: m1.errors > m0.errors || d.newIssues.some(i => i.severity === 'error') ? 'invalid' : d.newIssues.length ? 'warnings' : 'valid', newIssues: d.newIssues.map(i => i.text), resolved: d.resolved.map(i => i.text) },
      unresolved: o.unresolved || [], component: o.component || 'multi', explain: o.explain || '', goalMet: o.goalMet !== false, goalNote: o.goalNote || '', problems: o.problems || [], status: 'proposed', choices: o.choices || null, allowIssues: !!o.allowIssues
    };
    if (v1.issues.some(i => i.code === 'booked-time-missing')) p.unresolved.push('A booking has no day and time, so the plan can’t be fully checked around it.');
    return p;
  }
  const lowestPrio = (c, S, v, only) => v.days.flatMap(d => d.blocks.filter(b => b.kind === 'activity' && b.commitment === 'flexible' && !(only && !only(b)))).map(b => ({ id: b.id, prio: (isPrio(c, b.id) ? 5 : 0) + lensW(c, X.get(b.id)), cost: costMid(b.id) })).sort((a, b) => a.prio - b.prio || b.cost - a.cost);
  const tryActs = (c, S, v, acts) => { const S1 = applyAll(S, acts), v1 = evalS(c, S1); return { S1, v1, d: diff(v, v1) }; };

  /* BUDGET: spend less, in an order that follows what matters. Booked costs are committed and never counted as savings. */
  function budget(c, o) {
    o = o || {}; const S0 = stateOf(c), v0 = evalS(c, S0), m0 = metrics(v0), cur = m0.cost[1], target = o.target != null ? o.target : Math.max(0, cur - (o.delta || 0));
    const accomPrio = (c.cons.priorities.value.includes('accommodation') || o.keepStay) && !o.allowStay, acts = []; let S = S0, v = v0, rot = (o.variant || 0) % 3;
    const sc = n => Math.round(n);
    for (let step = 0; step < 14 && metrics(v).cost[1] > target; step++) {
      const cands = [], hi = metrics(v).cost[1];
      if (!accomPrio && v.budget.stay) { const ty = DNA.stays.typesFor(c.place, S.meta.base, inputs(c, S).profile, {}).filter(t => t.nightly[1] < v.budget.stay.nightly[1]).sort((a, b) => b.nightly[1] - a.nightly[1]); ty.slice(0, 2).forEach(t => cands.push({ a: { op: 'stay', type: t.key, why: `${t.name}: about $${t.nightly[0]}–${t.nightly[1]} a night instead of $${v.budget.stay.nightly[0]}–${v.budget.stay.nightly[1]}.` }, dmg: 1 })); }
      v.days.flatMap(d => d.blocks.filter(b => b.kind === 'activity' && b.commitment === 'flexible' && b.costUsd[1] > 0)).forEach(b => {
        const x = X.get(b.id), pr = isPrio(c, b.id), alts = X.list(c.pid).filter(y => !S.entries.some(e => e.id === y.id && e.level !== 'saved') && y.cost.usd[1] < x.cost.usd[1] - 5 && y.interests.some(k => x.interests.includes(k)) && !(y.hours.closed.length > 3));
        alts.sort((p, q) => q.interests.filter(k => x.interests.includes(k)).length - p.interests.filter(k => x.interests.includes(k)).length || p.cost.usd[1] - q.cost.usd[1]).slice(0, 2).forEach(y => cands.push({ a: { op: 'replace', id: b.id, with: y.id, why: `${short(y.id)} costs about $${y.cost.usd[0]}–${y.cost.usd[1]}, not $${x.cost.usd[0]}–${x.cost.usd[1]}, and shares ${y.interests.filter(k => x.interests.includes(k)).join(', ')}.${(n => n ? ' Reviews: ' + n.text + '.' : '')(DNA.reviews && DNA.reviews.note(y.id))}` }, dmg: .8 }));
        if (!pr || o.allowPrio) cands.push({ a: { op: 'remove', id: b.id, why: `${short(b.id)} is optional${pr ? ' but it matches what matters to you, so it goes last' : ''}; it stays in your saved ideas.` }, dmg: pr ? 6 : 2 });
      });
      if ((c.cons.flexibility.value === 'open' || o.allowDays) && !S.meta.days && v.trip.days > 2) cands.push({ a: { op: 'days', n: v.trip.days - 1, why: 'One night fewer, since you’re open to bigger changes.' }, dmg: 8 });
      let best = null; const need = hi - target;
      cands.forEach((cd, i) => { const r = tryActs(c, S, v, [cd.a]), save = hi - metrics(r.v1).cost[1]; if (save <= 0 || r.d.newIssues.some(q => q.severity === 'error')) return;
        const reach = save >= need, score = reach ? 1000 - (cd.dmg + (save - need) / 400) + ((i + rot) % 3) * 0.001 : save / cd.dmg; if (!best || score > best.score) best = { cd, r, save, score }; });
      if (!best) break; push(acts, Object.assign({}, best.cd.a)); S = best.r.S1; v = best.r.v1;
    }
    const m1 = metrics(v), met = m1.cost[1] <= target, committed = v.budget.bookedUsd;
    const unresolved = met ? [] : [`The lowest I can reach without touching your booked, pinned or locked items is about $${m1.cost[1]} (target $${target}).`];
    const choices = met ? null : [{ k: 'days', label: 'Allow a shorter trip' }, { k: 'prio', label: 'Allow cutting things that matter to you' }, { k: 'stay', label: 'Allow changing where I stay' }].filter(ch => !(ch.k === 'stay' && !accomPrio));
    const p = finish(c, S0, v0, { kind: 'budget', text: o.text || `Spend less: about $${target} per person`, params: { target, keepStay: !!accomPrio && !o.allowStay, allowDays: !!o.allowDays, allowPrio: !!o.allowPrio, allowStay: !!o.allowStay } }, acts, { component: 'budget', goalMet: met, goalNote: met ? `Brings the high estimate to $${m1.cost[1]}, inside $${target}.` : `Doesn’t reach $${target}: about $${m1.cost[1]} at most.`, unresolved, choices, tradeoffs: acts.filter(a => a.op === 'remove').map(a => `${short(a.id)} leaves the plan`).concat(acts.filter(a => a.op === 'stay').map(() => 'A simpler place to stay')),
      explain: acts.length ? `To bring estimated spending toward $${target}, I ${[acts.some(a => a.op === 'stay') && 'chose a lower-cost stay', acts.filter(a => a.op === 'replace').length && `swapped ${acts.filter(a => a.op === 'replace').length} paid ${acts.filter(a => a.op === 'replace').length > 1 ? 'experiences' : 'experience'} for cheaper ones`, acts.filter(a => a.op === 'remove').length && `dropped ${acts.filter(a => a.op === 'remove').length} optional ${acts.filter(a => a.op === 'remove').length > 1 ? 'items' : 'item'}`, acts.some(a => a.op === 'days') && 'shortened the trip'].filter(Boolean).join(', ')}. ${committed[1] ? 'Booked costs are treated as committed.' : ''}` : (v0.budget.stay ? `Experiences add up to about $${m0.exp[0]}–${m0.exp[1]}; the stay is about $${m0.stay[0]}–${m0.stay[1]} of the estimate${accomPrio ? ', and you asked me to keep it' : ''}. What’s left to cut is booked, a must-do or something that matters most to you.` : 'Nothing could be reduced without touching what you’ve locked.') });
    return p;
  }

  /* PACE and OPEN TIME: draw the plan for a different pace, then ease any day that is still over it. day = one day only. */
  function pace(c, o) {
    o = o || {}; const S0 = stateOf(c), v0 = evalS(c, S0), acts = []; let S = S0, v = v0;
    const flexOn = (vv, n) => vv.days[n - 1].blocks.filter(b => b.kind === 'activity' && b.commitment === 'flexible').sort((x, y) => isPrio(c, x.id) - isPrio(c, y.id));
    if (o.day) {
      const d0 = v0.days[o.day - 1]; if (!d0) return null;
      for (let k = 0; k < 6; k++) {
        const d = v.days[o.day - 1], flex = flexOn(v, o.day); if (d.density.ratio <= .85 || !flex.length) break; let done = false;
        for (const b of flex) { for (const t of v.days.filter(q => q.n !== o.day && q.density.ratio < .7)) { const r = tryActs(c, S, v, [{ op: 'move', id: b.id, day: t.n }]); if (!r.d.newIssues.length && r.v1.days[o.day - 1].density.ratio < d.density.ratio) { push(acts, { op: 'move', id: b.id, day: t.n, why: `Day ${t.n} has more room, so day ${o.day} gets lighter.` }); S = r.S1; v = r.v1; done = true; break; } } if (done) break; }
        if (!done) { const b = flex[0], r = tryActs(c, S, v, [{ op: 'remove', id: b.id }]); push(acts, { op: 'remove', id: b.id, why: `${short(b.id)} is the optional item that matters least to you on day ${o.day}.` }); S = r.S1; v = r.v1; }
      }
      const d1 = v.days[o.day - 1], met = d1.density.ratio <= .85;
      return finish(c, S0, v0, { kind: 'pace-day', text: o.text || `Make day ${o.day} more relaxed`, params: { day: o.day } }, acts, { component: 'timeline', goalMet: met, goalNote: met && !acts.length ? `Day ${o.day} is already ${d1.density.label.toLowerCase()}, so nothing needs to move.` : met ? `Day ${o.day} goes from ${d0.density.label.toLowerCase()} to ${d1.density.label.toLowerCase()}.` : `Nothing moved: everything on day ${o.day} is marked Must-do or Booked, so it’s kept. Change one to Interested, then ask again.`, explain: acts.length ? `To make day ${o.day} lighter I moved or removed flexible items only. Your reservations and Must-dos stay where they are.` : (met ? 'Your plan stays as it is.' : `Day ${o.day} has nothing flexible left to move.`), unresolved: met ? [] : ['The remaining items on that day are booked, time-pinned or Must-dos.'], tradeoffs: acts.filter(a => a.op === 'remove').map(a => `${short(a.id)} leaves the plan`) });
    }
    const target = o.pace || 'slow', set = push(acts, { op: 'pace', v: target, why: `Draws every day for ${{ slow: 'a relaxed', balanced: 'a balanced', fast: 'a full' }[target]} pace.` });
    push(acts, { op: 'constraint', patch: { pace: target }, why: 'Records it as what this trip needs to be.', needs: [set.key] });
    S = applyAll(S0, acts); v = evalS(c, S);
    if (target === 'slow') for (let k = 0; k < 8; k++) { const over = v.days.filter(d => d.density.ratio > 1.05); if (!over.length) break; const pick = lowestPrio(c, S, v, b => over.some(d => d.blocks.includes(b)))[0]; if (!pick) break; const r = tryActs(c, S, v, [{ op: 'remove', id: pick.id }]); push(acts, { op: 'remove', id: pick.id, needs: [set.key], why: `Still over a relaxed pace on a day with ${short(pick.id)}, the optional item that matters least.` }); S = r.S1; v = r.v1; }
    if (target === 'fast') { const cap = c.cons.budget.amount; for (let k = 0; k < 3; k++) { const ad = rankAdds(c, S, v)[0]; if (!ad) break; const pl = placements(c, S, v, ad.id).filter(q => q.ok)[0]; if (!pl) break; const r = tryActs(c, S, v, [{ op: 'add', id: ad.id, day: pl.day }]); if (r.d.newIssues.length || (cap && metrics(r.v1).cost[1] > cap)) break; push(acts, { op: 'add', id: ad.id, day: pl.day, needs: [set.key], why: `${short(ad.id)} fits on day ${pl.day}: ${pl.note}` }); S = r.S1; v = r.v1; } }
    const over0 = v0.days.filter(d => d.density.ratio > 1.05).length, over1 = v.days.filter(d => d.density.ratio > 1.05).length;
    return finish(c, S0, v0, { kind: 'pace', text: o.text || `Change the pace to ${target}`, params: { pace: target } }, acts, { component: 'timeline', goalNote: `Over-full days ${over0} → ${over1}. Open time ${Math.round(v0.totals.freeMin / 60)} h → ${Math.round(v.totals.freeMin / 60)} h.`, goalMet: metrics(v).errors === 0, explain: target === 'slow' ? 'Slowing the pace gives each day fewer hours of activity and more open time. If a day is still over it, I drop the optional item that matters least to you there.' : target === 'fast' ? 'A fuller pace holds more per day, so I looked for experiences that fit your interests, the days with room and your budget.' : 'Draws each day for a balanced pace.', tradeoffs: acts.filter(a => a.op === 'remove').map(a => `${short(a.id)} leaves the plan`) });
  }

  /* WALKING: draw the plan for little walking (rides and public transport between stops), then group the stops that are still far apart. */
  function walking(c, o) {
    o = o || {}; const S0 = stateOf(c), v0 = evalS(c, S0), lvl = o.level || 'low', lim = CS.WALK_MIN[lvl], acts = [];
    const set = push(acts, { op: 'walk', v: 'low', why: 'Plans rides and public transport between stops instead of long walks.' }); push(acts, { op: 'constraint', patch: { walking: lvl }, why: 'Records it as what this trip needs to be.', needs: [set.key] });
    let S = applyAll(S0, acts), v = evalS(c, S);
    for (let k = 0; k < 6; k++) {
      const day = v.days.find(d => d.walkMin[1] > lim); if (!day) break; let done = false;
      for (const b of day.blocks.filter(b => b.kind === 'activity' && b.commitment === 'flexible')) { for (const t of v.days.filter(q => q.n !== day.n)) { const r = tryActs(c, S, v, [{ op: 'move', id: b.id, day: t.n }]); if (!r.d.newIssues.length && r.v1.days[day.n - 1].walkMin[1] < day.walkMin[1] && Math.max(...r.v1.days.map(d => d.walkMin[1])) <= Math.max(...v.days.map(d => d.walkMin[1]))) { push(acts, { op: 'move', id: b.id, day: t.n, needs: [set.key], why: `Day ${t.n} keeps it closer to the other stops, so day ${day.n} walks less.` }); S = r.S1; v = r.v1; done = true; break; } } if (done) break; }
      if (!done) break;
    }
    const m0 = metrics(v0), m1 = metrics(v), met = m1.walkMax <= lim;
    return finish(c, S0, v0, { kind: 'walking', text: o.text || 'Walk less', params: { level: lvl } }, acts, { component: 'geo', goalMet: met, goalNote: `Most walking in a day: about ${m0.walkMax} → ${m1.walkMax} min (approximate).`, unresolved: met ? [] : [`A day still has about ${m1.walkMax} min of walking, above about ${lim}: the stops are fixed by your reservations or are far apart.`], explain: 'To walk less I switched between-stop travel to rides and public transport, then moved flexible stops to days where they sit closer to the rest. Reservations stay where they are.', tradeoffs: ['Rides and public transport can cost more than walking (not priced here).'] });
  }

  /* ADD: where could a new experience go? Evaluated on every day with the real generator and validator. */
  function rankAdds(c, S, v, filter) {
    return X.list(c.pid).filter(x => !S.entries.some(e => e.id === x.id && e.level !== 'saved') && (!filter || filter(x))).map(x => ({ id: x.id, score: lensW(c, x) + (x.cost.free ? .2 : 0) })).sort((a, b) => b.score - a.score);
  }
  function placements(c, S, v, id) {
    const x = X.get(id), base = metrics(v), out = [];
    v.days.forEach(d => { const r = tryActs(c, S, v, [{ op: 'add', id, day: d.n }]), m = metrics(r.v1), nb = d.blocks.find(b => b.kind === 'activity' && b.area === x.area), freeBefore = d.freeMin, issues = r.d.newIssues.length;
      const fit = r.v1.days[d.n - 1].blocks.some(b => b.id === id); if (!fit) return;
      const hrs = Math.round(r.v1.days[d.n - 1].freeMin / 60 * 10) / 10;
      out.push({ day: d.n, issues, newIssues: r.d.newIssues.map(i => i.text), travel: Math.round(mid(m.travelMin) - mid(base.travelMin)), cost: m.cost[1] - base.cost[1], note: issues ? `it would add ${issues} ${issues === 1 ? 'problem' : 'problems'}.` : nb ? `it’s close to ${nb.shortName} on that day${freeBefore >= 120 ? ' and there is open time' : ''}.` : freeBefore >= 180 ? `there is open time that day (about ${Math.round(freeBefore / 60)} h).` : 'there is room for it.', ok: !issues }); });
    return out.sort((a, b) => a.issues - b.issues || a.travel - b.travel);
  }
  function addProposal(c, id, day, text) {
    const S0 = stateOf(c), v0 = evalS(c, S0), pls = placements(c, S0, v0, id), pl = pls.find(p => p.day === day) || pls[0], acts = [];
    push(acts, Object.assign({ op: 'add', id, why: pl ? `Day ${pl.day}: ${pl.note}` : 'There isn’t room on any day.' }, pl ? { day: pl.day } : {}));
    const cap = c.cons.budget.amount, over = !!cap && metrics(evalS(c, applyAll(S0, acts))).cost[1] > cap;
    return finish(c, S0, v0, { kind: 'add', text: text || `Add ${short(id)}`, params: { id } }, acts, { component: pl && !pl.ok ? 'conflict' : 'replace', allowIssues: true, goalMet: !!pl, explain: pl ? `${short(id)} would fit best on day ${pl.day}: ${pl.note}${over ? ` This takes the estimate above your $${cap} budget.` : ''}` : `${short(id)} has no day it fits.`, problems: pl ? pl.newIssues : [], unresolved: over ? [`Adding it takes the estimate above your $${cap} budget.`] : [] });
  }

  /* FOOD / BEACH / OUTSIDE THE CITY: bring in what was asked for, taking the room from what matters least */
  /* a food request should add a food place, not a design market that happens to sell lunch */
  const isFood = x => x.interests.includes('food') && (['food', 'market', 'tour', 'restaurant', 'drink'].includes(x.type) || x.interests[0] === 'food');
  function bring(c, o) {
    const S0 = stateOf(c), v0 = evalS(c, S0), acts = []; let S = S0, v = v0; const want = o.want || (x => x.interests.includes(o.lens)), cap = c.cons.budget.amount;
    let overCap = false; let lens = null; if (o.lens) lens = push(acts, { op: 'constraint', patch: { priorities: [o.lens].concat(c.cons.priorities.value.filter(k => k !== o.lens)).slice(0, 4) }, why: `Makes ${o.label} a priority for this trip.` });
    for (let k = 0; k < (o.count || 2); k++) {
      const cand = rankAdds(c, S, v, want)[0]; if (!cand) break; let pl = placements(c, S, v, cand.id).filter(p => p.ok)[0], rem = null;
      if (!pl) { const lo = lowestPrio(c, S, v, b => !want(X.get(b.id)))[0]; if (lo) { const r = tryActs(c, S, v, [{ op: 'remove', id: lo.id }]), p2 = placements(c, r.S1, r.v1, cand.id).filter(p => p.ok)[0]; if (p2) { rem = push(acts, { op: 'remove', id: lo.id, why: `Makes room: ${short(lo.id)} matters least to you of the optional items.` }); pl = p2; S = r.S1; v = r.v1; } } }
      if (!pl) break; const r = tryActs(c, S, v, [{ op: 'add', id: cand.id, day: pl.day }]); if (cap && metrics(r.v1).cost[1] > cap) { overCap = true; break; }
      push(acts, { op: 'add', id: cand.id, day: pl.day, needs: rem ? [rem.key] : [], why: `Day ${pl.day}: ${pl.note}` }); S = r.S1; v = r.v1;
    }
    const added = acts.filter(a => a.op === 'add'); if (!added.length) acts.length = 0;
    return finish(c, S0, v0, { kind: o.kind || 'bring', text: o.text, params: { lens: o.lens } }, acts, { component: 'multi', goalMet: added.length > 0, goalNote: added.length ? `Adds ${added.map(a => short(a.id)).join(' and ')}.` : !X.list(c.place.id).some(want) ? `There’s no ${o.label} experience listed for ${c.place.name}.` : overCap ? `Adding ${o.label} would go over your $${cap} budget. Raise the budget, then ask again.` : `Your days are full. Remove something or add a day, then ask again.`, explain: added.length ? `I looked for ${o.label} experiences that fit your free time and budget, and made room only from optional items.` : `I couldn’t find a ${o.label} experience that fits without creating problems.` });
  }

  /* ---------- natural language: the same planner, a different way in ---------- */
  function interpret(tid, pid, text) {
    const c = ctxOf(tid, pid), t = String(text || '').toLowerCase().trim(), S = stateOf(c), v = evalS(c, S), num = (t.match(/\$?\s?(\d[\d,]*)/) || [])[1]; const n = num ? +num.replace(/,/g, '') : null;
    const keepStay = /(without|don.t|do not|not).{0,20}(chang|mov).{0,12}(hotel|stay|accommodation)|keep (the |my )?(hotel|stay)|don.t (want to )?move hotels/.test(t), dayM = t.match(/\bday (\d)\b/), dowM = DAYS.findIndex(d => t.includes(d)), proposals = [], q = (qtext, choices) => ({ kind: 'question', text: qtext, choices });
    let day = dayM ? +dayM[1] : null; if (!day && dowM >= 0 && v.trip.startDow != null) { const d = v.days.find(d => d.dow === dowM); if (d) day = d.n; }
    const out = {};
    if (day != null && (day < 1 || day > v.days.length)) return q(`This trip has ${v.days.length} ${v.days.length === 1 ? 'day' : 'days'}, so there’s no day ${day}.`, [{ label: 'Make the whole trip more relaxed', text: 'make the trip more relaxed' }]);
    if (!t) return q('Tell me what you’d like to change about the trip.', []);
    const lighter = /\b(lighter|lighten|easier|chill(er)?|calmer|fewer|less (activities|things|stuff))\b/.test(t);
    const wanted = [['museum', 'art'], ['art|galler', 'art'], ['histor|temple|ruin', 'history'], ['cultur', 'culture'], ['nightlife|bars?\\b|club', 'nightlife'], ['shop', 'shopping'], ['market', 'markets'], ['outdoor|hik|nature', 'outdoors'], ['architect', 'architecture'], ['photo', 'photography']].find(([re]) => new RegExp(re).test(t));
    if (/cheap|less expensive|save|spend less|under \$?\d|budget/.test(t)) {
      if (/\d/.test(t) && /(cheaper|less|save|reduce)/.test(t) && n) out.p = budget(c, { delta: n, keepStay, text });
      else if (n && /(under|budget|around|about|max|\$)/.test(t)) out.p = budget(c, { target: n, keepStay, text });
      else return q('How much cheaper? Pick one, or tell me a number.', [{ label: 'About $100 less', text: 'make it $100 cheaper' + (keepStay ? ' without changing the hotel' : '') }, { label: 'About $200 less', text: 'make it $200 cheaper' + (keepStay ? ' without changing the hotel' : '') }, { label: 'Stay under a budget I type', fill: 'Keep it under $' }]);
    } else if ((lighter || /(too (much|busy|packed|full)|more relax|relax|slow|calm|less (busy|rushed))/.test(t)) && day) out.p = pace(c, { day, text });
    else if (lighter) out.p = pace(c, { pace: 'slow', text });
    else if (/(too (much|busy|packed|full)|more relax|relaxed|slower|slow down|take it easy|spontaneous|free time|open time)/.test(t)) {
      if (/(spontaneous|free time|open time|more time to explore)/.test(t) || /(too (much|busy|packed))/.test(t) && !day) out.p = pace(c, { pace: 'slow', text });
      else out.p = pace(c, { pace: 'slow', text });
    } else if (/walk(ing)? (less|a lot less)|less walking|no walking|too much walking|hills?/.test(t)) out.p = walking(c, { level: 'low', text });
    else if (/(more|pack|busier|faster|fuller|more to do)/.test(t) && /(activit|pack|busier|faster|more to do|fuller|see more)/.test(t)) out.p = pace(c, { pace: 'fast', text });
    else if (/\b(food|foodie|eat|eats|eating|restaurants?|cuisine|local flavou?rs?)\b/.test(t)) out.p = bring(c, { lens: 'food', label: 'local food', want: isFood, text, count: 2 });
    else if (/beach|swim|coast|\bsea\b/.test(t)) out.p = bring(c, { lens: 'beaches', label: 'beach', text, count: 1, want: x => x.interests.includes('beaches') || x.type === 'beach' });
    else if (/(outside|out of|leave) the city|day trip|excursion/.test(t)) out.p = bring(c, { label: 'day-trip', text, count: 1, kind: 'trip-out', want: x => (X.area(x.place, x.area) || {}).outside });
    else if (wanted) out.p = bring(c, { lens: wanted[1], label: wanted[1], text, count: 1 });
    else if (/morning.*(evening|night)|evenings? free/.test(t)) return q('I can’t plan around parts of the day yet. I can make the whole trip more relaxed, or move a particular day. Which would you like?', [{ label: 'Make the whole trip more relaxed', text: 'make the trip more relaxed' }, { label: 'Lighten one day', text: 'day 2 is too busy' }]);
    else return q('I’m not sure what to change. I can work on budget, pace, walking, a particular day, or add something you’d like to do.', [{ label: 'Make it cheaper', text: 'make the trip cheaper' }, { label: 'More relaxed', text: 'make the trip more relaxed' }, { label: 'Walk less', text: 'I want to walk less' }]);
    if (out.p && keepStay) out.p.preserved.unshift({ id: 'stay', name: 'Where you stay', why: 'You asked to keep it' });
    if (/(keep|protect).{0,20}reservation|reservation.*(keep|stay)/.test(t) && out.p) out.p.explain = 'Your reservation stays where it is. ' + out.p.explain;
    return out.p ? Object.assign(out.p, { source: 'rules', intent: Object.assign(out.p.intent, { text }) }) : q('I couldn’t turn that into a change.', []);
  }
  const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  /* ---------- accepting, rejecting, reassessing ---------- */
  const closure = (p, keys) => { const set = new Set(keys), add = k => { const a = p.actions.find(x => x.key === k); if (a && !set.has(k)) { set.add(k); (a.needs || []).forEach(add); } }; [...set].forEach(k => { const a = p.actions.find(x => x.key === k); ((a && a.needs) || []).forEach(add); }); return [...set]; };
  const dependents = (p, key) => p.actions.filter(a => (a.needs || []).includes(key)).map(a => a.key);
  /* try a chosen subset on today's accepted state: what would it do, and is it still sound? */
  function evaluate(p, selected) {
    const c = ctxOf(p.tripId, p.placeId); if (!c) return { ok: false, reasons: ['This trip no longer exists.'] };
    const r = rec(p.tripId, p.placeId); if (r.rev !== p.baseRev) return { ok: false, stale: true, reasons: ['The itinerary has changed since this was suggested.'] };
    const keys = closure(p, selected || p.actions.filter(a => !a.optional).map(a => a.key)), acts = p.actions.filter(a => keys.includes(a.key)), S0 = stateOf(c), v0 = evalS(c, S0), S1 = applyAll(S0, acts), v1 = evalS(c, S1), d = diff(v0, v1), reasons = [];
    const own = new Set(p.intent.kind === 'edit' ? acts.slice(0, 1).map(a => a.id) : []);
    const lost = protectedIds(S0).filter(id => { if (own.has(id)) return false; const a = entry(S0, id), b = entry(S1, id); return !b || b.level === 'saved' || !b.slot || !a.slot || a.slot.day !== b.slot.day || a.slot.start !== b.slot.start || (a.level === 'booked' && b.level !== 'booked'); });
    if (lost.length && !acts.some(a => a.op === 'unbook')) reasons.push('It would change something you protected: ' + lost.map(short).join(', ') + '.');
    const errs = d.newIssues.filter(i => i.severity === 'error'); if (errs.length && !p.allowIssues) reasons.push(...errs.map(i => i.text));
    const m1 = metrics(v1), tg = p.intent.kind === 'budget' ? p.intent.params.target : null, goalMet = tg == null ? p.goalMet : m1.cost[1] <= tg;
    return { ok: !reasons.length, reasons, keys, acts, S1, v0, v1, m0: metrics(v0), m1, diff: d, goalMet, goalLost: p.goalMet && !goalMet && tg != null, changes: compare(v0, v1) };
  }
  function accept(p, selected) {
    if (p.status === 'accepted' || p.status === 'partial') return { ok: false, already: true, reasons: ['Already applied.'] };
    const ev = evaluate(p, selected); if (!ev.ok) return ev; const c = ctxOf(p.tripId, p.placeId), all = p.actions.every(a => a.optional ? !ev.keys.includes(a.key) : ev.keys.includes(a.key));
    const rev = commit(c, p.intent.kind === 'edit' ? p.intent.text : (p.label ? 'Applied “' + p.label + '”' : (all ? '' : 'Partly applied: ') + p.intent.text), ev.S1, { kind: p.intent.kind });
    p.status = all ? 'accepted' : 'partial'; learn(p); return Object.assign(ev, { rev });
  }
  const reject = p => { p.status = 'rejected'; return p; };
  /* the plan moved on: ask for a fresh suggestion for the same intention instead of applying the old one */
  function reassess(p) { const c = ctxOf(p.tripId, p.placeId), k = p.intent.kind, pr = p.intent.params; const n = k === 'budget' ? budget(c, { target: pr.target, keepStay: pr.keepStay, allowDays: pr.allowDays, allowPrio: pr.allowPrio, allowStay: pr.allowStay, text: p.intent.text }) : k === 'pace' ? pace(c, { pace: pr.pace, text: p.intent.text }) : k === 'pace-day' ? pace(c, { day: pr.day, text: p.intent.text }) : k === 'walking' ? walking(c, { text: p.intent.text }) : k === 'add' ? addProposal(c, pr.id, null, p.intent.text) : null; if (n && p.label) n.label = p.label; return n; }
  /* ask again for a different way of meeting the same goal */
  function another(p) { const c = ctxOf(p.tripId, p.placeId), k = p.intent.kind, pr = p.intent.params, v = (p.variant || 0) + 1; let n = null; if (k === 'budget') n = budget(c, { target: pr.target, keepStay: !pr.keepStay, allowDays: pr.allowDays, allowPrio: pr.allowPrio, text: p.intent.text, variant: v }); else if (k === 'pace' && pr.pace === 'slow') n = pace(c, { day: null, pace: 'balanced', text: 'A middle way: a balanced pace' }); else if (k === 'pace-day') n = pace(c, { pace: 'slow', text: p.intent.text }); else n = reassess(p); if (n) n.variant = v; return n; }

  /* ---------- versions of the same trip ---------- */
  const VERSIONS = [
    { key: 'cheaper', label: 'More affordable', make: c => budget(c, { delta: Math.max(100, Math.round(metrics(evalS(c, stateOf(c))).cost[1] * .2 / 50) * 50), text: 'A more affordable version', keepStay: false }) },
    { key: 'keepstay', label: 'Cheaper, same stay', make: c => budget(c, { delta: Math.max(100, Math.round(metrics(evalS(c, stateOf(c))).cost[1] * .12 / 50) * 50), text: 'A cheaper version that keeps where you stay', keepStay: true }) },
    { key: 'relaxed', label: 'More relaxed', make: c => pace(c, { pace: 'slow', text: 'A more relaxed version' }) },
    { key: 'packed', label: 'More packed', make: c => pace(c, { pace: 'fast', text: 'A more activity-packed version' }) },
    { key: 'food', label: 'Food and culture', make: c => bring(c, { lens: 'food', label: 'local food', want: isFood, text: 'A version that prioritizes food', count: 2 }) },
    { key: 'lesswalk', label: 'Less walking', make: c => walking(c, { text: 'A version with less walking' }) }
  ];
  const version = (tid, pid, key) => { const c = ctxOf(tid, pid), d = VERSIONS.find(x => x.key === key); if (!c || !d) return null; const p = d.make(c); p.label = d.label; p.kind = 'alternative'; return p; };

  /* ---------- what the traveler keeps doing: a suggestion for Travel DNA, never a silent write ---------- */
  const LEARN = {
    pace: { signal: 'plan.slower', label: 'You’ve slowed the pace of your plans more than once. Remember slower travel for future trips?', set: ['style.pace', { dimension: 'style', label: 'An unhurried pace', value: 25, weight: .6, polarity: 'like' }] },
    walking: { signal: 'plan.lesswalk', label: 'You’ve cut walking in more than one plan. Remember that you prefer getting around by public transport?', set: ['move.transit', { dimension: 'move', label: 'Public transport', value: 1, weight: .6, polarity: 'like' }] },
    budget: { signal: 'plan.cheaper', label: 'You’ve brought your budget down more than once. Remember that cost matters to you?', set: ['spend.general', { dimension: 'spend', label: 'Lower-cost choices', value: 0, weight: .5, polarity: 'like' }] }
  };
  const learnKey = p => ({ pace: p.intent.params.pace === 'slow' ? 'pace' : null, 'pace-day': 'pace', walking: 'walking', budget: 'budget' }[p.intent.kind] || null);
  function learn(p) { const k = learnKey(p); if (k && DNA.store) { DNA.store.signal(LEARN[k].signal, 1, 'itinerary:' + p.tripId); DNA.store.ui({}); } }
  function suggestion() {
    if (!DNA.store) return null; const sig = DNA.store.get().signals, dis = new Set(sig.filter(s => /\.declined$/.test(s.key)).map(s => s.key.replace('.declined', '')));
    for (const k of Object.keys(LEARN)) { const L = LEARN[k]; if (dis.has(L.signal) || DNA.store.pref(L.set[0])) continue; if (sig.filter(s => s.key === L.signal).length >= 2) return { key: k, text: L.label }; } return null;
  }
  const answer = (k, yes) => { const L = LEARN[k]; if (!L) return; if (yes) DNA.store.set(L.set[0], L.set[1], { type: 'itinerary', evidence: 'You confirmed it after changing several plans.' }); else { DNA.store.signal(L.signal + '.declined', 1, 'itinerary'); DNA.store.ui({}); } };

  DNA.planner = {
    ctx: ctxOf, state: stateOf, inputs, evalS, metrics, compare, applyAction, applyAll, edit, commit, undo, history, rev: (t, p) => rec(t, p).rev,
    budget: (t, p, o) => budget(ctxOf(t, p), o), pace: (t, p, o) => pace(ctxOf(t, p), o), walking: (t, p, o) => walking(ctxOf(t, p), o), add: (t, p, id, day) => addProposal(ctxOf(t, p), id, day), placements: (t, p, id) => { const c = ctxOf(t, p), S = stateOf(c); return placements(c, S, evalS(c, S), id); },
    candidates: (t, p, f) => { const c = ctxOf(t, p), S = stateOf(c); return rankAdds(c, S, evalS(c, S), f); },
    widen(p, k) { const c = ctxOf(p.tripId, p.placeId), pr = p.intent.params, n = budget(c, { target: pr.target, keepStay: pr.keepStay, allowDays: pr.allowDays || k === 'days', allowPrio: pr.allowPrio || k === 'prio', allowStay: pr.allowStay || k === 'stay', text: p.intent.text }); return n; },
    setting(t, p, patch, label, unset) { const c = ctxOf(t, p), S0 = stateOf(c), S1 = clone(S0); (unset || []).forEach(k => delete S1.cons[k]); Object.assign(S1.cons, patch); return commit(c, label, S1, { kind: 'setting' }); },
    /* the accepted itinerary as plain data: what a future Travel Mode would read. No proposals, no drafts, nothing simulated except estimates. */
    accepted(tid, pid) {
      const V = DNA.tripview.build(tid, pid); if (!V) return null; const c = ctxOf(tid, pid), cons = c.cons;
      return { schema: 'accepted-itinerary/1', tripId: tid, placeId: pid, rev: rec(tid, pid).rev, days: V.trip.days, month: V.trip.month, stay: V.trip.stay ? { name: V.trip.stay.name, area: V.trip.stay.area, nights: V.trip.stay.nights } : null,
        constraints: { budgetUsd: cons.budget.amount, pace: cons.pace.value, walking: cons.walking.value, modes: cons.modes.value.slice() },
        plan: V.days.map(d => ({ day: d.n, weekday: d.dowName || null, items: d.blocks.filter(b => b.kind === 'activity').map(b => ({ id: b.id, name: b.name, start: b.start, end: b.end, commitment: b.commitment, reservedByUser: !!b.locked, timeFixed: !!b.timeLocked, reservation: b.reservation, area: b.areaName, costUsd: b.costUsd.slice() })) })),
        costUsd: { estimate: V.budget.estimateUsd.slice(), bookedByUser: V.budget.bookedUsd.slice(), notIncluded: V.budget.notIncluded.slice() }, unscheduled: V.unscheduled.map(u => u.id || u),
        note: 'Estimates only. Reserved means the traveler said so; nothing was booked or verified.' };
    },
    interpret, evaluate, accept, reject, reassess, another, closure, dependents, version, VERSIONS, suggestion, answer, describe,
    /* a live model plugs in here: it returns a proposal-shaped object ({intent, actions}); it is checked exactly like the rules' own */
    provider: null,
    fromProvider(t, p, raw) { const c = ctxOf(t, p), S0 = stateOf(c), v0 = evalS(c, S0), acts = []; (raw.actions || []).filter(a => a && typeof a.op === 'string').forEach(a => { const x = Object.assign({}, a); delete x.force; push(acts, x); }); return finish(c, S0, v0, raw.intent || { kind: 'ai', text: 'Suggested change', params: {} }, acts, { source: 'ai', component: raw.component || 'multi', explain: raw.explain || '' }); },
    drop(tid) { const o = vall(); delete o[tid]; DNA.persist.write(KEY, o); }, reset() { DNA.persist.remove(KEY); }, on: f => (subs.add(f), () => subs.delete(f))
  };
})();
