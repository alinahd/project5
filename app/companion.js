/* SERVICE: help during the trip. Nearby ideas that fit the time there is, changes when the day goes differently, quiet suggestions,
   and reading a request in the traveler's words.
   It reuses what exists and does not keep a second plan or a second ranking:
     - ideas come from DNA.planner.candidates (Travel DNA and trip lenses), then are filtered by where the traveler is, the time that is free,
       typical opening hours and the budget, and refined by this trip's own record (DNA.travel.insights) and by DNA.reviews;
     - every change is a DNA.planner proposal (DNA.planner.fromProvider), so it is previewed, checked, applied only on the traveler's say-so, and undoable;
     - the questions the reviews can answer go to DNA.reviewui.
   HONESTY: the reasoning is deterministic rules (simulated). A live model plugs in through DNA.live.providers.reason and its actions go
   through the same checks. Nothing here sees weather, delays, closures or live opening hours: those come only from what the traveler says,
   or from DNA.live once a provider is connected. Opening hours are typical, not verified. Travel times are estimates. */
(function () {
  const X = DNA.exp, TR = DNA.travel, PLN = DNA.planner, G = DNA.geo, CO = DNA.collection;
  const mid = e => (e.min[0] + e.min[1]) / 2, short = TR.short, clock = TR.clock12, hm = TR.hm, dur = TR.dur;
  const lo = x => Math.round(x.duration.h[0] * 60 / 5) * 5, least = x => Math.max(30, Math.round(lo(x) * .6 / 5) * 5), hiD = x => Math.round(x.duration.h[1] * 60 / 5) * 5;
  const costMid = x => x.cost.free ? 0 : (x.cost.usd[0] + x.cost.usd[1]) / 2, clockMin = s => { const m = /(\d+):(\d+)/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const FOOD = x => x.type === 'food' || x.type === 'market' || /food|eat|dining|wine|cuisine/.test((x.interests || []).join(' ')), WORDS = { one: 1, two: 2, three: 3, four: 4, an: 1, a: 1, half: .5 };

  /* ---------- nearby: ideas that fit the time, ranked by what the traveler likes ---------- */
  const REV = [[/queue|line\b|wait|waited|long (wait|line)/i, 'wait', 'mention waiting or queues'], [/crowd|busy|packed|tourist/i, 'crowd', 'describe it as crowded'], [/quick|short visit|an hour|brief|in and out|half an hour/i, 'short', 'say a short visit works'], [/steps|stairs|steep|uphill|cobbl/i, 'access', 'mention steps or steep ground']];
  function reviewFacts(id) {
    const RV = DNA.reviews; if (!RV || !RV.revs) return { note: null, signals: [], n: 0 }; const rs = RV.revs(id), signals = [];
    REV.forEach(([re, k, text]) => { const hit = rs.filter(r => re.test(r.text)); if (hit.length) signals.push({ k, text: `${hit.length} of ${rs.length} reviews ${text}`, ids: hit.map(r => r.id), bad: k !== 'short' }); });
    return { note: RV.note ? RV.note(id) : null, signals, n: rs.length };
  }
  function nearby(t, p, o) {
    o = o || {}; const T = TR.today(t, p), loc = o.origin || TR.location(t, p), n = TR.now(), V = T ? T.V : DNA.tripview.build(t, p), ins = TR.insights(t, p), tmp = k => TR.temp(t, p, k);
    if (!V) return { items: [], reason: 'no-plan' }; if (!loc) return { items: [], reason: 'no-location' };
    const from = o.fromMin != null ? o.fromMin : (T && T.current ? Math.max(n.min, T.current.endMin) : n.min), nextA = o.next !== undefined ? o.next : T && T.next;
    let win = o.minutes != null ? o.minutes : T && T.usableMin != null ? T.usableMin : T && T.windows[0] ? T.windows[0].min : 120; if (o.minutes != null && nextA && T && T.usableMin != null) win = Math.min(win, T.usableMin);
    const dow = TR.now().date ? new Date(n.date + 'T12:00:00').getDay() : null, perDay = T && V.budget.target && T.stage.days ? V.budget.target / T.stage.days : null, spentToday = T ? T.costDoneUsd[1] + T.costAheadUsd[1] : 0;
    const prof = V.profile || {}, lenses = prof.lenses || [], walkOk = prof.walkOk;
    const origin = { lat: loc.lat, lng: loc.lng, walk: 1 }, light = !!tmp('lighter'), cheap = !!tmp('cheaper');
    const pool = PLN.candidates(t, p, x => !o.kind || (o.kind === 'food' ? FOOD(x) : x.type === o.kind) ).slice(0, 60);
    const items = pool.map(c => {
      const x = X.get(c.id), go = G.estimate(origin, x, { walkOk }), back = nextA ? G.estimate(x, { lat: nextA.lat, lng: nextA.lng, walk: 1 }, { walkOk }) : null, goM = mid(go), backM = back ? mid(back) : 0, room = win - goM - backM - 10, visit = Math.max(least(x), Math.min(light ? lo(x) : hiD(x), room));
      const total = goM + visit + backM + 10, arrive = from + goM, fits = room >= least(x), op = clockMin(x.hours.open), cl = clockMin(x.hours.close);
      const closedDay = dow != null && (x.hours.closed || []).includes(dow), early = op != null && arrive < op - 10, late = cl != null && arrive + visit > cl, hoursOk = !closedDay && !early && !late;
      const rf = reviewFacts(x.id), concern = rf.note && rf.note.tone === 'concern', wait = rf.signals.find(s => s.k === 'wait' && s.ids.length >= 2);
      let score = c.score + TR.lean(ins, x) - goM / 40 + (rf.note ? (concern ? -1 : .5) : 0) - (wait ? .5 : 0);
      if (cheap && costMid(x) > 12) score -= 2; if (light && lo(x) > 75) score -= 1.2; if (perDay && spentToday + costMid(x) > perDay * 1.15) score -= .6;
      const hit = lenses.filter(l => (x.interests || []).includes(l.k)).slice(0, 2).map(l => l.label.toLowerCase());
      const why = [visit < lo(x) ? `A shorter visit than the usual ${dur(lo(x))}: about ${dur(visit)}` : null, `${Math.round(go.min[0])}–${Math.round(go.min[1])} min ${go.mode === 'walk' ? 'on foot' : go.mode === 'transit' ? 'by metro, tram or bus' : go.mode === 'here' ? 'away' : 'by taxi'}, estimated`, hit.length ? `Fits your interest in ${hit.join(' and ')}` : null, nextA && fits ? `Back for ${short(nextA.id)} with a 10 min buffer and about ${Math.round(win - total)} min to spare` : null, ins.loved[(x.interests || [])[0]] ? 'You enjoyed something similar on this trip' : null].filter(Boolean);
      return { id: x.id, name: short(x.id), area: (X.area(x.place, x.area) || {}).name, type: x.type, go, goMin: Math.round(goM), backMin: Math.round(backM), visitMin: Math.round(visit), totalMin: Math.round(total), spare: Math.round(win - total), fits, hoursOk, hoursNote: `Typical hours ${x.hours.open ? x.hours.open + '–' + x.hours.close : 'not set'}${closedDay ? ', usually closed today' : ''}. Not verified.`, closedDay, cost: x.cost.free ? 'Free' : `$${x.cost.usd[0]}–${x.cost.usd[1]}`, costMid: costMid(x), why, reviews: rf, score, saved: CO.level(t, x.id) === 'saved', lat: x.lat, lng: x.lng, env: x.env };
    }).filter(i => i.fits && i.hoursOk).sort((a, b) => b.score - a.score);
    return { items: items.slice(o.offset || 0, (o.offset || 0) + (o.limit || 6)), window: Math.round(win), from, origin: loc, nextAct: nextA ? { id: nextA.id, name: nextA.shortName, start: nextA.start } : null, more: items.length, kind: o.kind || null, tmp: { light, cheap } };
  }

  /* ---------- changes when the day goes differently: proposals, never edits ---------- */
  const exp = (kind, T, extra) => Object.assign({ kind, source: 'you', day: T.dayN }, extra || {});
  function wrap(t, p, T, kind, text, actions, explain, extra) {
    const pr = PLN.fromProvider(t, p, { intent: { kind: extra && extra.intentKind || 'trip-change', text, params: Object.assign({ day: T.dayN, pace: extra && extra.pace }, extra && extra.params || {}) }, actions, explain, component: 'multi' });
    pr.source = 'rules'; pr.companion = { kind, source: extra && extra.source || 'you', note: (extra && extra.note) || null }; return { kind: 'proposal', proposal: pr };
  }
  const lockedOrNow = a => a.locked || a.timeLocked || a.status === 'now';
  function lowPrio(T, t, p) { const ins = TR.insights(t, p); return T.later.filter(a => !lockedOrNow(a) && a.commitment !== 'must').map(a => ({ a, s: TR.lean(ins, X.get(a.id)) + (a.level === 'must' ? 5 : 0) })).sort((x, y) => x.s - y.s || y.a.costUsd[1] - x.a.costUsd[1]).map(r => r.a); }
  function alts(t, p, T, pred, taken) { return PLN.candidates(t, p, x => pred(x) && !(taken || []).includes(x.id)).map(c => X.get(c.id)); }

  function adapt(t, p, kind, o) {
    o = o || {}; const T = TR.today(t, p); if (!T) return { kind: 'answer', text: 'Your trip isn’t under way, so there is no “today” to change. You can still change the plan from the itinerary.' };
    const left = T.later.filter(a => !a.locked || true);
    if (kind === 'rain') {
      const out = T.later.filter(a => X.get(a.id).env === 'outdoor'), mixed = T.later.filter(a => X.get(a.id).env === 'mixed');
      if (!out.length) return { kind: 'answer', text: T.later.length ? `Nothing left today is fully outdoors${mixed.length ? `. ${mixed.map(a => a.shortName).join(' and ')} ${mixed.length === 1 ? 'is' : 'are'} partly outside, so bring a layer` : ''}. I haven’t changed anything.` : 'Nothing is left in today’s plan. If you want an indoor idea, ask what to do nearby.' };
      const taken = []; const acts = [], unres = [];
      out.forEach(a => { if (a.locked || a.level === 'must') { unres.push(`${a.shortName} is ${a.locked ? 'booked by you' : 'a must-do'} and outdoors. I haven’t touched it; check with the venue if rain changes it.`); return; }
        const alt = alts(t, p, T, x => x.env === 'indoor' && lo(x) <= (a.durMin + 30), taken).sort((x, y) => G.km(X.get(a.id), x) - G.km(X.get(a.id), y))[0];
        if (alt) { taken.push(alt.id); acts.push({ op: 'replace', id: a.id, with: alt.id, day: T.dayN, why: `${short(a.id)} is outdoors. ${short(alt.id)} is indoors, about ${Math.round(G.km(X.get(a.id), alt) * 10) / 10} km away, with a similar kind of experience.` }); }
        else acts.push({ op: 'remove', id: a.id, why: `${short(a.id)} is outdoors and no indoor alternative fits. It stays in your saved ideas.` }); });
      if (!acts.length) return { kind: 'answer', text: unres.join(' ') };
      const r = wrap(t, p, T, 'rain', 'It’s raining: swap outdoor plans for indoor ones', acts, 'You told me it’s raining. Only what is left today changes, and bookings you made are left alone. Nothing is applied until you say so.', { note: 'Weather isn’t connected, so this is based on what you told me.' }); r.proposal.unresolved.push(...unres); return r;
    }
    if (kind === 'late') {
      const m = o.minutes || 30, nextFixed = T.later.find(a => a.timeLocked); if (!nextFixed) return { kind: 'answer', text: `Nothing left today has a time you set or a reservation, so a ${m} min delay doesn’t clash with anything. ${T.next ? T.next.shortName + ' can simply start later.' : ''} If you’d rather drop something to catch up, tell me which.` };
      const leave = T.now.min + m, arrive = leave + (T.travelToNext || 15), slack = nextFixed.startMin - arrive;
      if (slack >= 0) return { kind: 'answer', text: `You would still reach ${nextFixed.shortName} (${nextFixed.start}) ${slack >= 180 ? 'with plenty of time' : 'with about ' + dur(slack) + ' to spare'}, based on estimated travel. I haven’t changed anything.` };
      const deficit = -slack, acts = [], unres = [`${nextFixed.shortName} is at ${nextFixed.start}${nextFixed.locked ? ', a reservation you made' : ', a time you set'}. I can’t change a real booking; if you will be late, contact them directly.`];
      const before = T.later.filter(a => a.startMin < nextFixed.startMin && a.id !== nextFixed.id && !lockedOrNow(a)), cur = T.current && !T.current.locked ? [T.current] : [];
      let need = deficit; cur.concat(before).forEach(a => { if (need <= 0) return; const can = Math.max(0, a.durMin - 45); if (can >= 15) { const cut = Math.min(can, Math.ceil(need / 15) * 15); acts.push({ op: 'dur', id: a.id, min: a.durMin - cut, why: `Shorten ${short(a.id)} by ${cut} min to make up the time.` }); need -= cut; } });
      if (need > 0) { const drop = before.slice().reverse().find(a => a.commitment !== 'must') || before[0]; if (drop) acts.push({ op: 'remove', id: drop.id, why: `There still isn’t enough time. Taking out ${short(drop.id)} makes room; it stays in your saved ideas.` }); }
      if (!acts.length) return { kind: 'answer', text: `Running ${m} min late means you would reach ${nextFixed.shortName} about ${dur(deficit)} after ${nextFixed.start}, and nothing flexible can be shortened. ${unres[0]}` };
      const r = wrap(t, p, T, 'late', `Running ${m} min late`, acts, `With a ${m} min delay you would reach ${nextFixed.shortName} about ${dur(deficit)} late. This makes the time back without moving your booking.`, { note: 'Delays aren’t detected; this uses the delay you told me.' }); r.proposal.unresolved.push(unres[0]); return r;
    }
    if (kind === 'closed') {
      const tgt = o.id ? T.acts.find(a => a.id === o.id) : T.next || T.current; if (!tgt) return { kind: 'answer', text: 'Tell me which place is closed and I’ll look for something else.' };
      if (tgt.locked) return { kind: 'answer', text: `${tgt.shortName} is booked by you. I can’t change a real reservation; contact them, or unlock it in the itinerary if it’s off.` };
      const sim = X.get(tgt.id), alt = alts(t, p, T, x => (x.interests || []).some(k => sim.interests.includes(k)) && lo(x) <= tgt.durMin + 30).sort((a, b) => G.km(sim, a) - G.km(sim, b))[0];
      const acts = alt ? [{ op: 'replace', id: tgt.id, with: alt.id, day: T.dayN, why: `${short(alt.id)} shares ${alt.interests.filter(k => sim.interests.includes(k)).join(', ')} with ${short(tgt.id)}.` }] : [{ op: 'remove', id: tgt.id, why: 'Nothing close and similar fits. It stays in your saved ideas.' }];
      return wrap(t, p, T, 'closed', `${tgt.shortName} is closed`, acts, `You told me ${tgt.shortName} is closed. Opening hours here are typical, not live, so I rely on what you see.`, { note: 'Closures aren’t detected.' });
    }
    if (kind === 'tired') {
      const drop = lowPrio(T, t, p); if (!drop.length && !T.later.length) return { kind: 'answer', text: 'There’s nothing left today to lighten. Rest is a fine plan.' };
      const keepN = Math.max(1, Math.ceil(T.later.length / 2)), cut = drop.slice(0, Math.max(0, T.later.length - keepN)), acts = cut.map(a => ({ op: 'remove', id: a.id, why: `${short(a.id)} is the flexible one that matters least to you today. It stays in your saved ideas, not lost.` }));
      const cur = T.current && !T.current.locked && T.current.durMin > 75 ? T.current : null; if (!acts.length && cur) acts.push({ op: 'dur', id: cur.id, min: Math.max(45, cur.durMin - 45), why: `Cut ${short(cur.id)} short by about 45 min so you can rest.` });
      if (!acts.length) return { kind: 'answer', text: T.later.length ? `What is left today is ${T.later.map(a => a.shortName).join(' and ')}. You marked ${T.later.length === 1 ? 'it' : 'them'} as must-do or set a time, so I haven’t cut anything. You could leave earlier or skip ${T.later.length === 1 ? 'it' : 'one'} yourself.` : 'Nothing else is planned today, so there’s nothing to cut. Rest is a fine plan.' };
      return wrap(t, p, T, 'tired', 'Make today lighter', acts, `You’re tired, so I kept ${keepN === 1 ? 'one thing' : keepN + ' things'} and left the rest open. This is for today. It doesn’t change what you prefer in Travel DNA.`, { intentKind: 'pace-day', pace: 'slow', note: 'Applies to today only.', params: { pace: 'slow' } });
    }
    if (kind === 'cheaper') {
      const perDay = T.V.budget.target && T.stage.days ? T.V.budget.target / T.stage.days : null, ahead = T.costAheadUsd[1], goal = perDay ? Math.max(0, perDay - T.costDoneUsd[1]) : ahead * .6;
      const paid = T.later.filter(a => !a.locked && a.level !== 'must' && !a.free).sort((x, y) => y.costUsd[1] - x.costUsd[1]); if (!paid.length) return { kind: 'answer', text: 'The rest of today is already free or booked by you, so there’s nothing to cut.' };
      const acts = []; let sum = ahead; const taken = [];
      for (const a of paid) { if (sum <= goal && acts.length) break; const sim = X.get(a.id), alt = alts(t, p, T, x => x.cost.free || costMid(x) < a.costUsd[0], taken).filter(x => x.interests.some(k => sim.interests.includes(k))).sort((m, n) => G.km(sim, m) - G.km(sim, n))[0]; if (alt) { taken.push(alt.id); acts.push({ op: 'replace', id: a.id, with: alt.id, day: T.dayN, why: `${short(alt.id)} costs ${alt.cost.free ? 'nothing' : 'about $' + alt.cost.usd[0] + '–' + alt.cost.usd[1]} against ${short(a.id)}’s $${a.costUsd[0]}–${a.costUsd[1]}, and shares your interest in ${alt.interests.filter(k => sim.interests.includes(k)).join(', ')}.` }); sum -= a.costUsd[1] - (alt.cost.free ? 0 : alt.cost.usd[1]); } else { acts.push({ op: 'remove', id: a.id, why: `${short(a.id)} is the costliest flexible item left. It stays in your saved ideas.` }); sum -= a.costUsd[1]; } }
      return wrap(t, p, T, 'cheaper', 'Spend less today', acts, `Aiming for about ${perDay ? '$' + Math.round(perDay) + ' for the day' : 'a lower total today'}. Prices are estimates and food and transport aren’t counted. For today only.`, { intentKind: 'budget', note: 'Applies to today only.', params: { delta: Math.round(ahead - Math.max(sum, 0)) } });
    }
    if (kind === 'ranlong') {
      const a = T.current || T.acts.slice().reverse().find(q => q.status === 'unmarked'); if (!a) return { kind: 'answer', text: 'Tell me which activity ran long.' }; const m = o.minutes || 30, acts = [{ op: 'dur', id: a.id, min: a.durMin + m, why: `Give ${short(a.id)} ${m} more minutes.` }];
      const nxt = T.later.find(q => !lockedOrNow(q) && q.startMin < a.endMin + m + 20); if (nxt && nxt.commitment !== 'must') acts.push({ op: 'remove', id: nxt.id, optional: true, why: `${short(nxt.id)} would collide with the extra time. Optional: take it out for now.` });
      return wrap(t, p, T, 'ranlong', `${short(a.id)} is taking longer`, acts, `${short(a.id)} is running ${m} min long. Choose whether to keep what follows.`, { note: 'Based on what you told me.' });
    }
    return null;
  }
  /* adding or replacing from a nearby idea: through the same planner, with where it lands today */
  function bring(t, p, id, how, targetId, visit) {
    const T = TR.today(t, p); if (!T) return PLN.add(t, p, id); const n = TR.now(), loc = TR.location(t, p), g = loc ? G.estimate({ lat: loc.lat, lng: loc.lng, walk: 1 }, X.get(id), {}) : null, start = Math.ceil((Math.max(n.min, T.current ? T.current.endMin : n.min) + (g ? mid(g) : 10)) / 5) * 5;
    const acts = how === 'replace' && targetId ? [{ op: 'replace', id: targetId, with: id, day: T.dayN, why: `${short(id)} instead of ${short(targetId)}.` }, { op: 'move', id, day: T.dayN, start: hm(start), optional: true, why: 'Keep it at the time you’d go.' }].concat(visit ? [{ op: 'dur', id, min: visit, why: `Plan about ${dur(visit)} there, so it fits.` }] : []) : [{ op: 'add', id, day: T.dayN, start: hm(start), why: `Today around ${clock(start)}.` }].concat(visit ? [{ op: 'dur', id, min: visit, why: `Plan about ${dur(visit)} there, so it fits before what comes next.` }] : []);
    return wrap(t, p, T, how === 'replace' ? 'replace' : 'add', how === 'replace' ? `Replace ${short(targetId)} with ${short(id)}` : `Add ${short(id)} today`, acts, how === 'replace' ? `${short(targetId)} goes back to your saved ideas.` : `${short(id)} is added to today, kept at about ${clock(start)}.`, { note: null }).proposal;
  }

  /* ---------- quiet suggestions: few, relevant, dismissible, each saying why ---------- */
  function suggest(t, p) {
    const level = TR.settings().help, T = TR.today(t, p); if (level === 'off' || !T) return []; const out = [], n = T.now, ok = k => !TR.dismissed(t, p, k + ':' + T.dayN);
    const fixed = T.later.find(a => a.timeLocked); const loc = TR.location(t, p);
    if (fixed) { const go = loc ? G.estimate({ lat: loc.lat, lng: loc.lng, walk: 1 }, fixed, {}) : null, leave = fixed.startMin - (go ? Math.round(mid(go)) : T.travelToNext || 15) - 10, until = leave - n.min;
      if (until <= 90 && until > -15 && ok('leave:' + fixed.id)) out.push({ id: 'leave:' + fixed.id + ':' + T.dayN, kind: 'leave', p: 1, title: until <= 0 ? `Time to head to ${fixed.shortName}` : `Leave by ${clock(leave)} for ${fixed.shortName}`, text: `Your reservation is at ${fixed.start}${go ? `. About ${Math.round(go.min[0])}–${Math.round(go.min[1])} min ${go.mode === 'walk' ? 'on foot' : 'away'}, estimated, plus 10 min to spare.` : '.'}`, why: 'Because you told us you have a reservation at that time. Travel is an estimate.', action: { t: 'dir', id: fixed.id } }); }
    T.unmarked.slice(0, 1).forEach(a => { if (ok('unmarked:' + a.id)) out.push({ id: 'unmarked:' + a.id + ':' + T.dayN, kind: 'unmarked', p: 2, title: `Did you do ${a.shortName}?`, text: `It was planned for ${a.start}. Mark it so the rest of today stays accurate.`, why: 'Because the time has passed and it isn’t marked.', action: { t: 'mark', id: a.id } }); });
    if (level === 'balanced') {
      const w = T.usableMin != null ? { min: T.usableMin, next: T.next } : T.windows[0] ? { min: T.windows[0].min, next: null } : null;
      if (w && w.min >= 60 && !T.current && ok('free') ) { const nb = nearby(t, p, { limit: 3 }); if (nb.items.length) out.push({ id: 'free:' + T.dayN, kind: 'free', p: 3, title: `You have about ${dur(w.min)} free${w.next ? ' before ' + w.next.shortName : ''}`, text: `${nb.items[0].name} is the best fit: ${nb.items[0].why[0].toLowerCase()}.`, why: 'Because there is open time in today’s plan and this matches your Travel DNA.', action: { t: 'nearby', minutes: w.min } }); }
      const issue = T.V.issues.find(i => (i.ids || []).some(id => T.later.some(a => a.id === i.id || a.id === id)) && i.severity !== 'info'); if (issue && ok('conflict')) out.push({ id: 'conflict:' + T.dayN, kind: 'conflict', p: 2, title: 'Something in today’s plan is tight', text: issue.text, why: 'Because the plan check found a problem with what is left.', action: { t: 'ask', q: 'Make today lighter' } });
      const travel = T.day.travelMin[1]; if (T.later.length >= 3 && travel >= 80 && ok('travel')) out.push({ id: 'travel:' + T.dayN, kind: 'travel', p: 4, title: 'Lots of getting around left today', text: `About ${dur(Math.round((T.day.travelMin[0] + T.day.travelMin[1]) / 2))} of travel is planned today, estimated. A lighter afternoon would cut it.`, why: 'Because travel makes up a large share of today.', action: { t: 'ask', q: 'Make today lighter' } });
      const outdoors = T.later.filter(a => X.get(a.id).env === 'outdoor').length;
      if (outdoors >= 2 && ok('weather')) {
        if (DNA.live.providers.weather) {
          const loc = TR.location(t, p) || T.location; if (loc) DNA.live.providers.weather(loc.lat || T.V.place, new Date().toISOString().slice(0, 10)).then(w => {
            if (w && w.hours) { const rainy = w.hours.filter(h => h.rain > 0.5); if (rainy.length >= 3 && ok('rain-forecast')) out.push({ id: 'rain-forecast:' + T.dayN, kind: 'weather', p: 1, title: 'Rain expected this afternoon', text: `${outdoors} of what's left is outdoors. I can suggest indoor alternatives.`, why: 'Based on the Open-Meteo forecast.', action: { t: 'ask', q: 'What should I do if it starts raining?' } }); }
          }).catch(() => {});
        } else out.push({ id: 'weather:' + T.dayN, kind: 'weather', p: 5, title: 'Weather isn\'t connected', text: `${outdoors} of what's left today is outdoors. If it rains, tell me and I'll suggest indoor swaps.`, why: 'Because I can\'t see the forecast and don\'t want to guess.', action: { t: 'ask', q: 'What should I do if it starts raining?' } });
      }
    }
    return out.sort((a, b) => a.p - b.p).slice(0, 3);
  }

  /* ---------- reading what the traveler says on the trip ---------- */
  const NUM = s => { const m = /(\d+(?:\.\d+)?)\s*(h|hr|hour|hours|min|mins|minutes)?/i.exec(s || ''); if (m) { const v = +m[1]; return /^h/i.test(m[2] || '') ? v * 60 : v; } const w = Object.keys(WORDS).find(k => new RegExp('\\b' + k + '\\b', 'i').test(s || '')); return w ? WORDS[w] * (/hour|hr/i.test(s) ? 60 : 1) : null; };
  function interpret(t, p, text) {
    const q = String(text || '').toLowerCase(), T = TR.today(t, p); if (!T) return null;
    const nm = T.acts.find(a => q.includes(a.shortName.toLowerCase().split(/ and | - /)[0]));
    if (/\b(rain|raining|rainy|rains|wet|storm|umbrella)\b/.test(q)) return adapt(t, p, 'rain');
    if (/running late|am late|i.m late|delayed|late by|behind schedule|train.*(late|delay)|bus.*(late|delay)/.test(q)) return adapt(t, p, 'late', { minutes: NUM(q.replace(/.*(late|delayed) (by )?/, '')) || 30 });
    if (/(is|was) closed|closed (today|now)|not open|shut/.test(q)) return adapt(t, p, 'closed', { id: nm && nm.id });
    if (/tired|exhausted|worn out|less busy|slow(er)? (down|today)|take it easy|too much today|lighter/.test(q)) return adapt(t, p, 'tired');
    if (/spend less|cheaper|save money|too expensive|cut costs?/.test(q) && /today|now|rest of|afternoon|tonight|evening/.test(q) || /^spend less/.test(q)) return adapt(t, p, 'cheaper');
    if (/ran long|taking longer|took longer|running over|longer than expected/.test(q)) return adapt(t, p, 'ranlong', { minutes: 30 });
    if (/alternative|something else|instead of|replace/.test(q) && /next|my next|that/.test(q) && T.next) { const nb = nearby(t, p, { limit: 5, minutes: T.usableMin != null ? T.usableMin + T.next.durMin : null, next: T.later[1] || null }); return { kind: 'nearby', title: `Instead of ${T.next.shortName}`, list: nb, replace: T.next.id, text: nb.items.length ? '' : 'Nothing close fits in that time.' }; }
    if (/eat|lunch|dinner|hungry|restaurant|food|coffee|snack/.test(q)) return { kind: 'nearby', title: 'Somewhere to eat', list: nearby(t, p, { kind: 'food', limit: 5 }), text: '' };
    const another = /another (museum|gallery|church|market|garden|viewpoint)|fit .*(museum|gallery)/.exec(q);
    if (another) { const type = (another[1] || 'museum').replace('gallery', 'museum'), nb = nearby(t, p, { kind: type, limit: 3, minutes: T.windows.length ? Math.max(...T.windows.map(w => w.min)) : null }); return nb.items.length ? { kind: 'nearby', title: `A ${type} that fits`, list: nb, text: `Yes, there is room. Here’s what fits without moving anything you’ve set.` } : { kind: 'answer', text: `Not without changing something: no ${type} fits in the open time left today. I can swap out a flexible activity if you tell me which.` }; }
    const hours = /(next|coming)\s+(\w+\s+)?(hours?|hrs?)|in the next (\d+|\w+) ?(hours?|min)/.exec(q) || /(\d+)\s*(hours?|hrs?|min)/.exec(q);
    if (hours || /what can i do|something (interesting )?nearby|near me|nearby|around here|interesting|anything close/.test(q)) { const m = hours ? NUM(hours[0]) : null; const nb = nearby(t, p, { minutes: m, limit: 5 }); return { kind: 'nearby', title: m ? `In the next ${dur(m)}` : 'Close by', list: nb, text: '' }; }
    return null;
  }

  DNA.companion = { nearby, adapt, bring, suggest, interpret, reviewFacts };
})();
