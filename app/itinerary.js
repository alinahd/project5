/* SERVICE: itinerary drafting. Pure functions of their inputs: no storage, no rendering, no clock, no network.
     generate(inputs)  -> a structured draft (days, timed items, travel legs, totals), schema v1
     validate(draft, inputs) -> issues, each with a severity, a code, the items involved and a plain sentence
     propose(inputs, draft, issues) -> conflict proposals; every proposal is re-generated and re-validated before it is offered
     build(inputs) -> { draft, issues, proposals }
   inputs = { place, profile, entries:[{id, level, slot}], meta:{base, stayType, startDow}, days? }
   PROTECTED RESERVATIONS: an experience the traveler marked Booked is never moved, dropped or re-timed by the generator, and no proposal
   touches it; when it clashes with something, the proposal changes the OTHER item, or says plainly that nothing can be done automatically.
   Booked is the traveler's own statement: nothing here books, holds or verifies a reservation.
   HONESTY: times come from approximate travel estimates (DNA.geo) and typical, unverified opening hours (DNA.exp). It is a draft, not a schedule.
   This is the service behind a draft, not the Living Itinerary (editing, live changes, sharing): it only produces and checks one. */
(function () {
  const X = DNA.exp, G = DNA.geo;
  const PLAN = ['interested', 'must', 'booked'], RANK = { booked: 3, must: 2, interested: 1 };
  const TRIPX = 360;   // a trip out of the city is a whole day: it may hold this much more than a city day
  const HPD = { slow: 3.5, fast: 6.5, mid: 5 }, DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const tm = s => { if (!s) return null; const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
  const fmt = n => { n = Math.max(0, Math.round(n)); return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'); };
  const snap = n => Math.round(n / 15) * 15, mid = r => (r[0] + r[1]) / 2;
  const hrs = x => x.duration.h.length === 2 ? x.duration.h : [x.duration.h[0], x.duration.h[0]];
  const dur = x => Math.max(30, snap(mid(hrs(x)) * 60));
  const openMin = x => x.hours.open ? tm(x.hours.open) : 0, closeMin = x => { if (!x.hours.close) return 1440; const c = tm(x.hours.close), o = openMin(x); return !c || c <= o ? (c || 0) + 1440 : c; };   // a close time at or before the opening time is after midnight (20:00 to 04:00)
  const isEve = x => x.when === 'evening' || x.interests.includes('nightlife');
  const dowOf = (inp, n) => inp.meta && inp.meta.startDow != null ? (inp.meta.startDow + n - 1) % 7 : null;
  const areaOf = x => X.area(x.place, x.area) || {};
  const paceKey = P => P && P.pace === 'slow' ? 'slow' : P && P.pace === 'fast' ? 'fast' : 'mid';
  const limitMin = P => HPD[paceKey(P)] * 60 + 60;                         // activity time a day holds, plus an hour of getting about
  const dayStart = P => paceKey(P) === 'slow' ? 570 : 540;                  // slower days start later
  const opts = P => ({ slow: P && P.pace === 'slow', walkOk: P ? P.walkOk : true });
  const baseOf = inp => inp.meta && inp.meta.base ? X.area(inp.place.id, inp.meta.base) : null;

  /* the entries that make up the plan, with their experience records */
  function planItems(inp) {
    return (inp.entries || []).filter(e => PLAN.includes(e.level)).map(e => ({ e, x: X.get(e.id) })).filter(r => r.x && r.x.place === inp.place.id)
      .map(r => ({ id: r.x.id, x: r.e.dur ? Object.assign({}, r.x, { duration: { h: [r.e.dur / 60, r.e.dur / 60] } }) : r.x, level: r.e.level, slot: r.e.slot || null, protected: r.e.level === 'booked' }));
  }
  function daysFor(inp, items) {
    const P = inp.profile || {}, n = inp.days || P.days;
    if (n) return { n, assumed: false };
    const total = items.reduce((s, i) => s + dur(i.x), 0) / 60;
    return { n: Math.max(1, Math.ceil(total / HPD[paceKey(P)])), assumed: true };
  }
  const travelLeg = (a, b, P) => { const e = G.estimate(a, b, opts(P)); return { mode: e.mode, min: e.min, text: e.text, mid: mid(e.min) }; };

  /* ---------- generate ---------- */
  function generate(inp) {
    const P = inp.profile || {}, items = planItems(inp), dn = daysFor(inp, items), N = dn.n, base = baseOf(inp), basePt = base ? G.pt(base) : null, lim = limitMin(P), start0 = dayStart(P);
    const days = Array.from({ length: N }, (_, i) => ({ n: i + 1, dow: dowOf(inp, i + 1), list: [], load: 0, dayTrip: false }));
    const unscheduled = [], put = (d, it, fixed) => { d.list.push(Object.assign({ fixed: !!fixed }, it)); };
    const closedOn = (it, d) => d.dow != null && it.x.hours.closed.includes(d.dow);
    const legLoad = (it, prev) => it.x && (prev || basePt) ? travelLeg(G.pt(prev ? prev.x : basePt), it.x, P).mid : 0;
    const loadOf = it => dur(it.x) * (isEve(it.x) ? .6 : 1);

    /* 1. things the traveler has fixed: booked (with a time) and pinned */
    const floating = [];
    items.forEach(it => {
      const s = it.slot; if (s && s.day >= 1 && s.day <= N) { const d = days[s.day - 1]; put(d, it, !!s.start); d.load += loadOf(it) + (basePt ? travelLeg(basePt, it.x, P).mid : 20); if (areaOf(it.x).outside) d.dayTrip = true; } else floating.push(it);
    });
    /* 2. everything else, in groups that sit together, most important first */
    const cl = G.cluster(floating.map(f => f.x)), by = new Map(floating.map(f => [f.x, f]));
    const groups = cl.map(c => ({ c, its: c.items.map(x => by.get(x)), pr: Math.max(...c.items.map(x => RANK[by.get(x).level])) * 100 + c.items.length }))
      .sort((a, b) => b.pr - a.pr || a.c.label.localeCompare(b.c.label));
    groups.forEach(g => {
      const ordered = G.order(g.c.items).map(x => by.get(x)); let chunk = [];
      const flush = () => {
        if (!chunk.length) return; const trip = g.c.outside, inner = G.order(chunk.map(i => i.x)).reduce((s, x, k, a) => k ? s + travelLeg(G.pt(a[k - 1]), x, P).mid : s, 0), toBase = basePt ? travelLeg(basePt, g.c.centroid, P).mid : 20;
        const need = chunk.reduce((s, it) => s + loadOf(it), 0) + inner + (trip ? 2 * (basePt ? toBase : 60) : toBase);
        const areas = new Set(chunk.map(it => it.x.area));
        const cand = days.filter(d => !chunk.some(it => closedOn(it, d)) && (trip ? !d.list.length || d.dayTrip && d.list.every(i => areaOf(i.x).outside) : !d.dayTrip) && d.load + need <= (trip ? lim + TRIPX : lim) + (chunk.some(it => isEve(it.x)) ? 90 : 0));
        if (!cand.length) { chunk.forEach(it => unscheduled.push({ id: it.id, name: it.x.name, level: it.level, reason: days.every(d => chunk.some(i => closedOn(i, d))) ? 'closed' : 'no-room' })); chunk = []; return; }
        const score = d => d.load - (d.list.some(i => areas.has(i.x.area)) ? 250 : 0) + (trip ? 0 : 0) + d.n * .01;
        const d = cand.sort((a, b) => score(a) - score(b))[0]; chunk.forEach(it => put(d, it, false)); d.load += need; if (trip) d.dayTrip = true; chunk = [];
      };
      ordered.forEach(it => {
        const next = chunk.concat(it).reduce((s, i) => s + loadOf(i), 0);
        if (chunk.length && next > lim - 30) flush();
        chunk.push(it);
      });
      flush();
    });

    /* 3. put each day in order and give it times */
    const out = days.map(d => {
      const fixedL = d.list.filter(i => i.fixed).sort((a, b) => tm(a.slot.start) - tm(b.slot.start)), fl = d.list.filter(i => !i.fixed);
      const grp = it => it.x.when === 'morning' ? 0 : isEve(it.x) ? 2 : 1, seq = [];
      [0, 1, 2].forEach(k => { const pool = fl.filter(i => grp(i) === k); let from = seq.length ? seq[seq.length - 1].x : basePt; while (pool.length) { let bi = 0, bd = 1e9; pool.forEach((c, i) => { const dd = from ? G.km(G.pt(from), G.pt(c.x)) : i; if (dd < bd) { bd = dd; bi = i; } }); const c = pool.splice(bi, 1)[0]; seq.push(c); from = c.x; } });
      const rows = []; let cur = start0, prev = null, lunch = false;
      const place1 = (it, atFixed) => {
        const pt = prev ? G.pt(prev.x) : basePt, leg = pt ? travelLeg(pt, it.x, P) : null, d1 = dur(it.x), tr = leg ? leg.mid : 0;
        let s = atFixed ? tm(it.slot.start) : Math.max(cur + snap(tr), openMin(it.x)); if (!atFixed && isEve(it.x)) s = Math.max(s, 1110);
        s = atFixed ? s : snap(s); if (!atFixed && s + d1 > closeMin(it.x) && closeMin(it.x) - d1 >= cur + snap(tr)) s = closeMin(it.x) - d1;
        rows.push({ it, start: s, end: s + d1, leg, fromId: prev ? prev.id : base ? 'base' : null }); cur = s + d1; prev = it;
      };
      const addLunch = () => { if (lunch) return; lunch = true; const s = Math.max(cur, 750); rows.push({ meal: true, start: s, end: s + 60 }); cur = s + 60; };
      let fi = 0, si = 0;
      while (fi < fixedL.length || si < seq.length) {
        const nf = fixedL[fi], ns = seq[si];
        if (nf && (!ns || cur + dur(ns.x) + 20 > tm(nf.slot.start))) { if (!lunch && cur < 750 && tm(nf.slot.start) > 810 && ns) { addLunch(); continue; } place1(nf, true); fi++; }
        else { if (!lunch && cur >= 735 && cur < 870 && ns && !isEve(ns.x) && rows.some(r => !r.meal)) addLunch(); place1(ns, false); si++; }
      }
      const its = rows.filter(r => !r.meal);
      const trav = its.reduce((a, r) => r.leg ? [a[0] + r.leg.min[0], a[1] + r.leg.min[1]] : a, [0, 0]);
      let back = [0, 0]; if (d.dayTrip && its.length && basePt) { const l = travelLeg(its[its.length - 1].it.x, basePt, P); back = l.min; }
      const labels = {}; its.forEach(r => { const a = areaOf(r.it.x); if (a.name) labels[a.name] = (labels[a.name] || 0) + 1; });
      const label = Object.entries(labels).sort((a, b) => b[1] - a[1]).slice(0, 2).map(e => e[0]).join(' and ');
      return {
        n: d.n, dow: d.dow, dowName: d.dow != null ? DOW[d.dow] : null, label, dayTrip: d.dayTrip,
        items: rows.map(r => r.meal ? { kind: 'meal', name: 'Lunch', startMin: r.start, endMin: r.end, start: fmt(r.start), end: fmt(r.end) } : {
          kind: 'experience', id: r.it.id, name: r.it.x.name, level: r.it.level, protected: r.it.protected, confirmed: !!(r.it.slot && r.it.slot.start), slotKind: r.it.slot ? r.it.slot.kind : null,
          area: r.it.x.area, areaName: areaOf(r.it.x).name || '', reservation: r.it.x.reservation, costUsd: r.it.x.cost.usd.slice(),
          startMin: r.start, endMin: r.end, start: fmt(r.start), end: fmt(r.end), durMin: r.end - r.start,
          travel: r.leg ? { from: r.fromId, mode: r.leg.mode, min: r.leg.min, text: r.leg.text, approx: true } : null }),
        activityMin: its.reduce((s, r) => s + (r.end - r.start), 0), travelMin: [trav[0] + back[0], trav[1] + back[1]], returnMin: back
      };
    });
    out.forEach(d => { d.loadMin = d.activityMin + mid(d.travelMin); d.limitMin = lim + (d.dayTrip ? TRIPX : 0); });
    const sched = out.flatMap(d => d.items.filter(i => i.kind === 'experience')), cost = sched.reduce((a, i) => [a[0] + i.costUsd[0], a[1] + (i.costUsd[1] || 0)], [0, 0]);
    let stay = null;
    if (base && DNA.stays && DNA.stays.has(inp.place.id)) { const ty = DNA.stays.typesFor(inp.place, base.id, P, { type: inp.meta.stayType }), t = ty.find(x => x.key === inp.meta.stayType) || ty[0]; stay = { area: base.name, type: t.key, name: t.name, nights: Math.max(1, N - 1), nightly: t.nightly, total: [t.nightly[0] * Math.max(1, N - 1), t.nightly[1] * Math.max(1, N - 1)] }; }
    return {
      v: 1, kind: 'itinerary-draft', place: inp.place.id,
      inputs: { days: N, assumedDays: dn.assumed, pace: paceKey(P), base: base ? base.id : null, startDow: inp.meta && inp.meta.startDow != null ? inp.meta.startDow : null, month: P.monthName || null, dayStartMin: start0, limitMin: lim },
      days: out, unscheduled,
      totals: { activityMin: out.reduce((s, d) => s + d.activityMin, 0), travelMin: out.reduce((a, d) => [a[0] + d.travelMin[0], a[1] + d.travelMin[1]], [0, 0]), costUsd: cost.map(Math.round), stay },
      provenance: { approx: true, verified: false, draft: true, note: 'Travel times are approximate. Opening hours and costs are typical, unverified prototype estimates. Nothing is booked, held or checked for availability.' }
    };
  }

  /* ---------- validate ---------- */
  const SEV = { error: 0, warn: 1, info: 2 };
  function validate(draft, inp) {
    const P = inp.profile || {}, issues = [], add = (severity, code, text, o) => issues.push(Object.assign({ id: code + ':' + ((o && o.ids || []).join('+') || '') + ((o && o.day) || ''), severity, code, text }, o || {}));
    const nm = id => (X.get(id) || {}).name || id, short = id => nm(id).split(/[:,]/)[0], lim = draft.inputs.limitMin;
    const seen = new Set(), exps = draft.days.flatMap(d => d.items.filter(i => i.kind === 'experience').map(i => Object.assign({ day: d.n }, i)));
    exps.forEach(i => { if (seen.has(i.id)) add('error', 'duplicate', `${short(i.id)} appears more than once.`, { ids: [i.id] }); seen.add(i.id); });
    draft.days.forEach(d => {
      const its = d.items.filter(i => i.kind === 'experience').sort((a, b) => a.startMin - b.startMin);
      its.forEach((i, k) => {
        const x = X.get(i.id), o = openMin(x), c = closeMin(x);
        if (d.dow != null && x.hours.closed.includes(d.dow)) add('error', 'closed-day', `${short(i.id)} is typically closed on ${DOW[d.dow]}s, which is day ${d.n}.`, { ids: [i.id], day: d.n });
        if (i.startMin < o) add('error', 'outside-hours', `${short(i.id)} starts at ${i.start}, before it typically opens at ${x.hours.open}.`, { ids: [i.id], day: d.n });
        else if (i.endMin > c && c < 1440) add('error', 'outside-hours', `${short(i.id)} runs to ${i.end}, after it typically closes at ${x.hours.close}.`, { ids: [i.id], day: d.n });
        const nx = its[k + 1];
        if (nx) {
          const l = nx.travel ? mid(nx.travel.min) : 0, gap = nx.startMin - i.endMin;
          if (gap < 0) add('error', 'overlap', `${short(i.id)} runs until ${i.end}, but ${short(nx.id)} starts at ${nx.start}.`, { ids: [i.id, nx.id], day: d.n });
          else if (gap + 0.01 < l) add('error', 'overlap', `Only ${gap} min between ${short(i.id)} and ${short(nx.id)}, and getting there takes about ${Math.round(l)} (approximate).`, { ids: [i.id, nx.id], day: d.n });
          else if (gap - l < 10 && (i.protected || nx.protected)) add('warn', 'tight', `${short(i.id)} to ${short(nx.id)} leaves almost no slack: allow for delays.`, { ids: [i.id, nx.id], day: d.n });
        }
        if (i.travel && i.travel.mode !== 'trip' && mid(i.travel.min) >= 45) add('warn', 'long-transfer', `Getting to ${short(i.id)} takes about ${i.travel.min[0]}–${i.travel.min[1]} min (approximate).`, { ids: [i.id], day: d.n });
      });
      const dl = d.limitMin || lim;
      if (d.loadMin > dl * 1.35) add('error', 'overloaded', `Day ${d.n} holds about ${Math.round(d.loadMin / 60 * 10) / 10} h of activity and travel, well past a comfortable ${Math.round(dl / 60 * 10) / 10} h at your pace.`, { ids: its.map(i => i.id), day: d.n });
      else if (d.loadMin > dl * 1.05) add('warn', 'overloaded', `Day ${d.n} is full: about ${Math.round(d.loadMin / 60 * 10) / 10} h of activity and travel against a comfortable ${Math.round(dl / 60 * 10) / 10} h.`, { ids: its.map(i => i.id), day: d.n });
      if (d.dayTrip && its.some(i => !(areaOf(X.get(i.id)).outside))) add('warn', 'day-trip-mixed', `Day ${d.n} mixes a trip out of the city with things in the city. Both will feel rushed.`, { ids: its.map(i => i.id), day: d.n });
      const last = its[its.length - 1]; if (last && last.endMin > 1350) add('warn', 'late', `Day ${d.n} runs until about ${last.end}.`, { ids: [last.id], day: d.n });
    });
    draft.unscheduled.forEach(u => add('error', 'unplaced', u.reason === 'closed' ? `${short(u.id)} is closed on every day of the trip, so it couldn’t be placed.` : `There wasn’t room for ${short(u.id)} in ${draft.inputs.days} days at your pace.`, { ids: [u.id] }));
    /* protected reservations must be exactly where the traveler said */
    (inp.entries || []).filter(e => e.level === 'booked' && e.slot).forEach(e => {
      if (e.slot.day > draft.inputs.days || e.slot.day < 1) { add('error', 'booked-outside-trip', `${short(e.id)} is booked for day ${e.slot.day}, which is outside a ${draft.inputs.days}-day trip.`, { ids: [e.id], protectedItem: true }); return; }
      const f = exps.find(i => i.id === e.id);
      if (!f || f.day !== e.slot.day || (e.slot.start && f.start !== e.slot.start)) add('error', 'protected-changed', `${short(e.id)} is booked by you for day ${e.slot.day}${e.slot.start ? ' at ' + e.slot.start : ''}, and the draft doesn’t keep it there.`, { ids: [e.id], protectedItem: true });
    });
    (inp.entries || []).filter(e => e.level === 'booked' && !(e.slot && e.slot.start) && X.get(e.id) && X.get(e.id).place === inp.place.id).forEach(e => add('info', 'booked-time-missing', `${short(e.id)} is marked as booked, but we don’t have its day and time. Add them so the rest can be planned around it.`, { ids: [e.id] }));
    const need = exps.filter(i => i.level !== 'booked' && (i.reservation === 'required' || i.reservation === 'advised'));
    if (need.length) add(need.some(i => i.reservation === 'required') ? 'warn' : 'info', 'needs-booking', `${need.map(i => short(i.id)).join(', ')} ${need.length > 1 ? 'are' : 'is'} easier with a booking. Nothing has been reserved here.`, { ids: need.map(i => i.id) });
    if (draft.inputs.startDow == null) { const cl = exps.filter(i => X.get(i.id).hours.closed.length); if (cl.length) add('info', 'closing-unchecked', `Some picks close on certain days (${cl.slice(0, 3).map(i => short(i.id)).join(', ')}). Choose the weekday your trip starts and closing days will be checked.`, { ids: cl.map(i => i.id) }); }
    if (!draft.inputs.base && exps.length) add('info', 'no-base', 'No neighborhood chosen as your base, so the first stop of each day has no travel time from your door.', {});
    if (draft.inputs.assumedDays) add('info', 'assumed-days', `Your trip has no length yet, so this draft assumes ${draft.inputs.days} day${draft.inputs.days > 1 ? 's' : ''}, the fewest that hold your picks.`, {});
    const b = P.budget && P.budget.amount && (P.budget.currency || 'USD') === 'USD' ? +P.budget.amount : null;
    if (b) {
      const lo = draft.totals.costUsd[0] + (draft.totals.stay ? draft.totals.stay.total[0] : 0), hi = draft.totals.costUsd[1] + (draft.totals.stay ? draft.totals.stay.total[1] : 0);
      if (lo > b) add('error', 'over-budget', `Experiences and the stay come to at least $${lo} per person, above your $${b} budget, before flights and food.`, { ids: exps.map(i => i.id) });
      else if (hi > b) add('warn', 'over-budget', `Experiences and the stay could reach $${hi} per person, above your $${b} budget, before flights and food.`, { ids: exps.map(i => i.id) });
      else if (draft.totals.costUsd[0] / b > .3) add('warn', 'budget-share', `The experiences alone are over 30% of your $${b} budget.`, { ids: exps.map(i => i.id) });
    }
    return issues.sort((a, b) => SEV[a.severity] - SEV[b.severity]);
  }

  /* ---------- proposals ---------- */
  /* a change is one of: pin {id, day, start?} | demote {id} | days {n} | stay {type}. They are applied to inputs, never to stored data, here. */
  function patch(inp, changes) {
    const o = Object.assign({}, inp, { entries: inp.entries.map(e => Object.assign({}, e)), meta: Object.assign({}, inp.meta), profile: Object.assign({}, inp.profile) });
    changes.forEach(c => {
      const e = o.entries.find(x => x.id === c.id);
      if (c.op === 'pin' && e && e.level !== 'booked') e.slot = { day: c.day, start: c.start || null, kind: 'pinned' };
      else if (c.op === 'demote' && e && e.level !== 'booked') e.level = 'saved';
      else if (c.op === 'days') { o.days = c.n; o.profile.days = c.n; }
      else if (c.op === 'pace') { o.profile.pace = c.v; }
      else if (c.op === 'stay') o.meta.stayType = c.type;
    });
    return o;
  }
  const count = (issues, sev) => issues.filter(i => i.severity === sev).length;
  const sig = i => i.code + ':' + (i.ids || []).slice().sort().join('+');

  function propose(inp, draft, issues) {
    const out = [], P = inp.profile || {}, short = id => (X.get(id) || {}).name ? X.get(id).name.split(/[:,]/)[0] : id;
    const base = { e: count(issues, 'error'), w: count(issues, 'warn') }, prot = new Set((inp.entries || []).filter(e => e.level === 'booked').map(e => e.id));
    const test = (changes, fixes) => {
      const np = patch(inp, changes), d2 = generate(np), is2 = validate(d2, np), left = new Set(is2.map(sig));
      const newErr = is2.filter(i => i.severity === 'error' && !issues.some(o => sig(o) === sig(i)));
      const kept = (inp.entries || []).filter(e => e.level === 'booked' && e.slot).every(e => { const f = d2.days.flatMap(d => d.items.map(i => Object.assign({ day: d.n }, i))).find(i => i.id === e.id); return f && f.day === e.slot.day && (!e.slot.start || f.start === e.slot.start); });
      const resolved = fixes.filter(f => !left.has(sig(f)));
      if (!resolved.length || newErr.length || !kept || count(is2, 'error') > base.e) return null;
      return { changes, draft: d2, effect: { errors: [base.e, count(is2, 'error')], warnings: [base.w, count(is2, 'warn')], resolved: resolved.map(r => r.code), costUsd: d2.totals.costUsd, days: d2.inputs.days } };
    };
    const seen = new Set(), push = (p) => { const k = JSON.stringify(p.changes); if (!seen.has(k)) { seen.add(k); out.push(p); } };
    const movable = id => !prot.has(id) && (inp.entries.find(e => e.id === id) || {}).level !== 'booked';
    const problems = issues.filter(i => ['overlap', 'closed-day', 'outside-hours', 'overloaded', 'unplaced', 'long-transfer', 'day-trip-mixed', 'tight'].includes(i.code) && (i.severity !== 'info'));
    problems.forEach(is => {
      const cands = (is.ids || []).filter(movable), fixes = [is];
      if (!cands.length) {
        if ((is.ids || []).length && is.ids.every(id => prot.has(id))) push({ id: 'tell:' + is.id, kind: 'tell', for: is.id, severity: is.severity, title: is.ids.length > 1 ? 'Both are fixed by you' : 'This one is fixed by you', text: `${(is.ids || []).map(short).join(' and ')} ${is.ids.length > 1 ? 'are' : 'is'} marked as booked, so we haven’t moved ${is.ids.length > 1 ? 'either' : 'it'}. If the day or time is wrong, update it under “When is it booked?”.`, changes: [], effect: null });
        return;
      }
      const ranked = cands.slice().sort((a, b) => RANK[(inp.entries.find(e => e.id === a) || {}).level] - RANK[(inp.entries.find(e => e.id === b) || {}).level] || (a < b ? -1 : 1));
      ranked.forEach(id => {
        const lvl = (inp.entries.find(e => e.id === id) || {}).level, cur = draft.days.find(d => d.items.some(i => i.id === id));
        let made = 0;
        draft.days.filter(d => !cur || d.n !== cur.n).forEach(d => {
          if (made >= 1) return; const r = test([{ op: 'pin', id, day: d.n }], fixes);
          if (r) { made++; push({ id: `move:${id}:${d.n}`, kind: 'move', for: is.id, severity: is.severity, title: `Move ${short(id)} to day ${d.n}`, text: `Day ${d.n} has room, and it avoids ${is.code === 'unplaced' ? 'leaving it out' : 'the problem on day ' + (is.day || (cur && cur.n))}.`, changes: r.changes, effect: r.effect }); }
        });
        if (lvl === 'interested') { const r = test([{ op: 'demote', id }], fixes); if (r) push({ id: `demote:${id}`, kind: 'demote', for: is.id, severity: is.severity, title: `Move ${short(id)} to Saved`, text: 'It stays in your collection as an idea, out of the plan. You can bring it back.', changes: r.changes, effect: r.effect }); }
      });
      if (['overloaded', 'unplaced'].includes(is.code) && !draft.inputs.assumedDays) { const r = test([{ op: 'days', n: draft.inputs.days + 1 }], fixes); if (r) push({ id: `days:${draft.inputs.days + 1}`, kind: 'days', for: is.id, severity: is.severity, title: `Make it ${draft.inputs.days + 1} days`, text: 'Adds a day to the trip length. Stay and flight costs will change with it.', changes: r.changes, effect: r.effect }); }
    });
    /* a lot is wrong at once: offer the smallest trim, and the smallest number of extra days, that gets rid of the errors */
    if (base.e >= 2) {
      let cur = inp, cd = draft, ci = issues; const dropped = [];
      for (let k = 0; k < 8 && count(ci, 'error') > 0; k++) {
        const cands = cd.days.flatMap(d => d.items).filter(i => i.kind === 'experience' && i.level === 'interested' && !prot.has(i.id)).map(i => i.id).concat(cd.unscheduled.filter(u => u.level === 'interested').map(u => u.id));
        let best = null; cands.forEach(id => { const np = patch(cur, [{ op: 'demote', id }]), d2 = generate(np), is2 = validate(d2, np), sc = count(is2, 'error') * 10 + count(is2, 'warn'); if (!best || sc < best.sc) best = { id, np, d2, is2, sc }; });
        if (!best || count(best.is2, 'error') >= count(ci, 'error') && best.sc >= count(ci, 'error') * 10 + count(ci, 'warn')) break; dropped.push(best.id); cur = best.np; cd = best.d2; ci = best.is2;
      }
      if (dropped.length && count(ci, 'error') < base.e) push({ id: 'trim:' + dropped.join('+'), kind: 'trim', for: 'many', severity: 'error', title: `Trim to fit: move ${dropped.length} ${dropped.length === 1 ? 'pick' : 'picks'} to Saved`, text: `${dropped.map(short).join(', ')}. ${count(ci, 'error') ? `This leaves ${count(ci, 'error')} problem${count(ci, 'error') > 1 ? 's' : ''}.` : 'This clears every problem.'} They stay in your collection as ideas.`, changes: dropped.map(id => ({ op: 'demote', id })), effect: { errors: [base.e, count(ci, 'error')], warnings: [base.w, count(ci, 'warn')], resolved: ['trim'], costUsd: cd.totals.costUsd, days: cd.inputs.days } });
      if (!draft.inputs.assumedDays) { let bestN = null; for (let n = draft.inputs.days + 1; n <= draft.inputs.days + 3; n++) { const np = patch(inp, [{ op: 'days', n }]), d2 = generate(np), is2 = validate(d2, np); if (!bestN || count(is2, 'error') < bestN.e) bestN = { n, e: count(is2, 'error'), w: count(is2, 'warn'), d2 }; if (!count(is2, 'error')) break; }
        if (bestN && bestN.e < base.e) push({ id: 'days+:' + bestN.n, kind: 'days', for: 'many', severity: 'error', title: `Make it ${bestN.n} days`, text: `${bestN.e ? `Leaves ${bestN.e} problem${bestN.e > 1 ? 's' : ''}.` : 'Clears every problem.'} Adds ${bestN.n - draft.inputs.days} ${bestN.n - draft.inputs.days > 1 ? 'days' : 'day'} to the trip length; stay and flight costs will change with it.`, changes: [{ op: 'days', n: bestN.n }], effect: { errors: [base.e, bestN.e], warnings: [base.w, bestN.w], resolved: ['days'], costUsd: bestN.d2.totals.costUsd, days: bestN.n } }); }
    }
    issues.filter(i => i.code === 'over-budget' && i.severity !== 'info').forEach(is => {
      if (draft.totals.stay && DNA.stays) { const ty = DNA.stays.typesFor(inp.place, inp.meta.base, P, {}), cheap = ty.slice().sort((a, b) => a.nightly[0] - b.nightly[0])[0]; if (cheap && cheap.key !== draft.totals.stay.type) { const r = test([{ op: 'stay', type: cheap.key }], [is]); if (r) push({ id: 'stay:' + cheap.key, kind: 'stay', for: is.id, severity: is.severity, title: `Choose a ${cheap.name.toLowerCase()}`, text: `Estimated $${cheap.nightly[0]}–${cheap.nightly[1]} a night, the lowest in ${draft.totals.stay.area}.`, changes: r.changes, effect: r.effect }); } }
      const dem = draft.days.flatMap(d => d.items).filter(i => i.kind === 'experience' && movable(i.id) && i.level === 'interested').sort((a, b) => b.costUsd[1] - a.costUsd[1])[0];
      if (dem && dem.costUsd[1] > 0) { const r = test([{ op: 'demote', id: dem.id }], [is]); if (r) push({ id: 'demote:' + dem.id, kind: 'demote', for: is.id, severity: is.severity, title: `Move ${short(dem.id)} to Saved`, text: `The most expensive pick that isn’t a Must-do or booked, about $${dem.costUsd[0]}–${dem.costUsd[1]}.`, changes: r.changes, effect: r.effect }); }
    });
    const bundled = out.some(p => p.kind === 'trim' || p.id.startsWith('days+:')), cap = { move: 3, demote: bundled ? 1 : 3, days: bundled ? 0 : 1 }, used = {};
    const trimmed = out.filter(p => { if (!(p.kind in cap) || p.id.startsWith('days+:')) return true; used[p.kind] = (used[p.kind] || 0) + 1; return used[p.kind] <= cap[p.kind]; });
    return trimmed.sort((a, b) => ({ error: 0, warn: 1, info: 2 }[a.severity] - { error: 0, warn: 1, info: 2 }[b.severity]) || (a.kind === 'tell') - (b.kind === 'tell') || (a.effect ? a.effect.errors[1] + a.effect.warnings[1] : 99) - (b.effect ? b.effect.errors[1] + b.effect.warnings[1] : 99)).slice(0, 8);
  }

  function build(inp) { const draft = generate(inp), issues = validate(draft, inp); return { draft, issues, proposals: propose(inp, draft, issues) }; }
  DNA.itinerary = { generate, validate, propose, patch, build, tm, fmt, HPD, DOW, SCHEMA: 1 };
})();
