/* SERVICE: the accepted trip as the workspace reads it. Pure functions of their inputs: no storage writes, no rendering, no clock.
     view(inputs, constraints) -> { days[], budget, fit[], issues[], counts, provenance }
     build(tripId, placeId)    -> the same, gathered from the stores (null when there is no trip or nothing planned)
   It takes the itinerary draft the destination page produced (DNA.itinerary) and describes it as the traveler needs to see it:
   each day as an ordered run of blocks (activity, travel, meal, open time), commitment levels, cost lines counted once, and how the plan
   measures up against what the traveler said the trip needs to be (DNA.constraints). Everything is derived; nothing is invented.
   HONESTY: travel is approximate; costs and hours are typical, unverified prototype estimates; food, flights and local transport are not in
   the estimate and are listed as not included. "Booked" is the traveler's own statement. Nothing here books, holds or verifies anything. */
(function () {
  const X = DNA.exp, IT = DNA.itinerary, mid = r => (r[0] + r[1]) / 2;
  const DAY_END = 1290;            // 21:30: after this an empty evening is not shown as open time
  const FREE_MIN = 30;             // a gap shorter than this is not "open time"
  const hm = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h} h ${r}` : `${h} h`) : `${r} min`; };
  const range = (a, b, f) => Math.round(a) === Math.round(b) ? f(a) : `${f(a)}–${f(b)}`;
  const usd = r => !r || !r[1] ? 'Free' : r[0] === r[1] ? `$${r[0]}` : `$${r[0]}–${r[1]}`;
  const short = s => String(s || '').split(/[:,]/)[0];
  const PACE_OF = { slow: 'slow', mid: 'balanced', fast: 'fast' };
  const WORD = { slow: 'relaxed', balanced: 'balanced', fast: 'full' };

  function density(d) {
    const r = d.limitMin ? d.loadMin / d.limitMin : 0;
    return { ratio: Math.round(r * 100) / 100, key: r < .5 ? 'light' : r < .85 ? 'easy' : r <= 1.05 ? 'full' : 'packed', label: r < .5 ? 'Light' : r < .85 ? 'Easy' : r <= 1.05 ? 'Full' : 'Over your pace' };
  }
  const commitOf = i => i.protected ? (i.confirmed ? 'reserved' : 'booked') : i.level === 'must' ? 'must' : i.slotKind === 'pinned' ? 'kept' : 'flexible';

  function dayView(d, D, inp, issuesByItem, areaPt) {
    const blocks = [], start = D.inputs.dayStartMin; let cur = start, seq = 0;
    const free = (from, to, tail) => {
      from = Math.ceil(from / 5) * 5; const len = to - from; if (len < (tail ? 45 : FREE_MIN)) return;
      const label = from < 720 && !blocks.some(b => b.kind === 'activity') ? 'Morning open' : from >= 1020 ? 'Evening open' : tail && len > 240 ? 'Rest of the day open' : 'Open time';
      blocks.push({ kind: 'free', startMin: from, endMin: to, durMin: len, start: IT.fmt(from), end: IT.fmt(to), label, tail: !!tail, dinner: from < 1140 && to > 1200 || (tail && from < 1200) });
    };
    d.items.forEach(it => {
      if (it.kind === 'meal') { free(cur, it.startMin); blocks.push({ kind: 'meal', name: it.name, startMin: it.startMin, endMin: it.endMin, durMin: it.endMin - it.startMin, start: it.start, end: it.end }); cur = Math.max(cur, it.endMin); return; }
      const tr = it.travel, tmid = tr ? Math.round(mid(tr.min)) : 0;
      if (tr) { blocks.push({ kind: 'travel', mode: tr.mode, min: tr.min.slice(), text: tr.text, approx: true, fromBase: tr.from === 'base', toId: it.id, startMin: cur, durMin: tmid }); }
      free(cur + tmid, it.startMin);
      const x = X.get(it.id), c = commitOf(it);
      blocks.push({
        kind: 'activity', id: it.id, seq: ++seq, name: it.name, shortName: short(it.name), commitment: c, level: it.level, locked: !!it.protected, timeLocked: !!it.confirmed, pinned: it.slotKind === 'pinned',
        startMin: it.startMin, endMin: it.endMin, durMin: it.durMin, start: it.start, end: it.end, area: it.area, areaName: it.areaName, costUsd: it.costUsd.slice(), free: !it.costUsd[1],
        reservation: it.reservation, issues: (issuesByItem[it.id] || []).slice(), type: x ? x.type : null, lat: x ? x.lat : null, lng: x ? x.lng : null
      });
      cur = Math.max(cur, it.endMin);
    });
    const acts = blocks.filter(b => b.kind === 'activity');
    if (acts.length) {
      if (d.returnMin && d.returnMin[1]) { blocks.push({ kind: 'travel', mode: 'trip', min: d.returnMin.slice(), text: `about ${d.returnMin[0]}–${d.returnMin[1]} min`, approx: true, ret: true, startMin: cur, durMin: Math.round(mid(d.returnMin)) }); cur += Math.round(mid(d.returnMin)); }
      free(cur, DAY_END, true);
    } else free(start, DAY_END, true);
    /* open time that comes before the first activity belongs to the morning, not to "the rest of the day" */
    /* open time that counts is the part of the day before dinner (to 20:00): that is the time a traveler can actually use */
    const freeMin = blocks.filter(b => b.kind === 'free').reduce((s, b) => s + Math.max(0, Math.min(b.endMin, 1200) - Math.max(b.startMin, start)), 0);
    const walkMin = blocks.filter(b => b.kind === 'travel' && b.mode === 'walk').reduce((a, b) => [a[0] + b.min[0], a[1] + b.min[1]], [0, 0]);
    const cost = acts.reduce((a, b) => [a[0] + b.costUsd[0], a[1] + (b.costUsd[1] || 0)], [0, 0]);
    const modes = {}; blocks.filter(b => b.kind === 'travel').forEach(b => { modes[b.mode] = (modes[b.mode] || 0) + 1; });
    return {
      n: d.n, dow: d.dow, dowName: d.dowName, label: d.label, dayTrip: d.dayTrip, density: density(d), blocks, lead: acts.slice().sort((a, b) => ({ reserved: 0, booked: 1, must: 2, kept: 3, flexible: 4 }[a.commitment] - { reserved: 0, booked: 1, must: 2, kept: 3, flexible: 4 }[b.commitment]) || a.startMin - b.startMin)[0] || null,
      activityMin: d.activityMin, travelMin: d.travelMin.slice(), walkMin, freeMin, loadMin: Math.round(d.loadMin), limitMin: d.limitMin, costUsd: cost, modes,
      points: acts.map(a => ({ id: a.id, seq: a.seq, lat: a.lat, lng: a.lng, name: a.shortName })), basePt: areaPt, startMin: start, endMin: DAY_END
    };
  }

  /* costs counted once: experiences by day, the stay once for all its nights. Food, flights and local transport are not in the data. */
  function budgetOf(D, cons, es) {
    const exp = D.totals.costUsd, stay = D.totals.stay, lo = exp[0] + (stay ? stay.total[0] : 0), hi = exp[1] + (stay ? stay.total[1] : 0);
    const bookedIds = new Set(es.filter(e => e.level === 'booked').map(e => e.id)), sched = D.days.flatMap(d => d.items.filter(i => i.kind === 'experience'));
    const booked = sched.filter(i => bookedIds.has(i.id)).reduce((a, i) => [a[0] + i.costUsd[0], a[1] + (i.costUsd[1] || 0)], [0, 0]);
    const target = cons.budget.amount, st = !target ? 'unknown' : lo > target ? 'over' : hi > target ? 'tight' : 'within';
    return {
      target, strict: cons.budget.strict, src: cons.budget.src, foreign: cons.budget.foreign, unit: 'per person', estimateUsd: [lo, hi], experiencesUsd: exp.slice(), stay: stay ? { name: stay.name, area: stay.area, nights: stay.nights, nightly: stay.nightly.slice(), totalUsd: stay.total.slice() } : null,
      bookedUsd: booked, bookedCount: bookedIds.size, remainingUsd: target ? [target - hi, target - lo] : null, status: st,
      notIncluded: ['Flights', 'Food and drink', 'Local transport', 'Souvenirs'], paid: 'Not tracked: “booked” is your own statement and nothing here sees payments or refund terms.'
    };
  }

  /* how the plan measures up against what the traveler said the trip needs to be. Nothing is changed here: this is only the measurement. */
  function fitOf(D, days, cons, budget) {
    const out = [], P = cons.pace.value, drawn = PACE_OF[D.inputs.pace] || 'balanced', lbl = { slow: 'a relaxed', balanced: 'a balanced', fast: 'a full' };
    if (cons.budget.amount) out.push({ key: 'budget', state: budget.status === 'over' ? 'over' : budget.status === 'tight' ? 'tight' : 'ok', title: 'Budget', text: budget.status === 'over' ? `Experiences and the stay come to at least $${budget.estimateUsd[0]}, above your $${cons.budget.amount}.` : budget.status === 'tight' ? `Could reach $${budget.estimateUsd[1]}, above your $${cons.budget.amount}, depending on the real prices.` : `About $${budget.estimateUsd[1]} at most, inside your $${cons.budget.amount} before flights and food.` });
    else out.push({ key: 'budget', state: 'unknown', title: 'Budget', text: 'No budget set, so spending isn’t checked.' });
    out.push({ key: 'pace', state: P === drawn ? 'ok' : 'drift', title: 'Pace', text: P === drawn ? `${lbl[drawn].replace(/^a /, '').replace(/^./, c => c.toUpperCase())} pace.` : `Planned at ${lbl[drawn]} pace, not ${lbl[P]} one.` });
    const lim = DNA.constraints.WALK_MIN[cons.walking.value], over = days.filter(d => d.walkMin[1] > lim);
    out.push({ key: 'walking', state: over.length ? 'drift' : 'ok', title: 'Walking', text: over.length ? `${over.map(d => 'Day ' + d.n).join(', ')} ${over.length > 1 ? 'have' : 'has'} up to ${Math.max(...over.map(d => d.walkMin[1]))} min of walking between stops, above about ${lim} min.` : `Walking between stops stays within about ${lim} min a day.` });
    const need = DNA.constraints.FREE_MIN[cons.freeTime.value], thin = days.filter(d => d.activityMin && d.freeMin < need);
    out.push({ key: 'freeTime', state: thin.length ? 'drift' : 'ok', title: 'Open time', text: thin.length ? `${thin.map(d => 'Day ' + d.n).join(', ')} ${thin.length > 1 ? 'leave' : 'leaves'} less than about ${hm(need)} unplanned.` : need ? `Every day keeps about ${hm(need)} or more unplanned.` : 'Packed days are fine with you.' });
    const used = new Set(days.flatMap(d => Object.keys(d.modes))), off = ['walk', 'transit', 'taxi'].filter(m => !cons.modes.value.includes(m) && used.has(m));
    if (off.length) out.push({ key: 'modes', state: 'drift', title: 'Getting around', text: `The plan uses ${off.map(m => ({ walk: 'walking', transit: 'public transport', taxi: 'taxis or rides' }[m])).join(' and ')}, which you’ve turned off.` });
    return out;
  }

  function view(inp, cons) {
    const R = IT.build(inp), D = R.draft, P = inp.profile || {}, place = inp.place;
    cons = cons || DNA.constraints.get(P.tripId, place.id, P);
    const byItem = {}; R.issues.forEach(i => (i.ids || []).forEach(id => { (byItem[id] = byItem[id] || []).push({ code: i.code, severity: i.severity, day: i.day || null }); }));
    const base = D.inputs.base ? X.area(place.id, D.inputs.base) : null, basePt = base ? { lat: base.lat, lng: base.lng, name: base.name } : null;
    const days = D.days.map(d => dayView(d, D, inp, byItem, basePt)), budget = budgetOf(D, cons, inp.entries || []);
    const acts = days.flatMap(d => d.blocks.filter(b => b.kind === 'activity')), tl = D.totals;
    return {
      v: 1, kind: 'trip-view', place: place.id, draft: D,
      trip: { days: D.inputs.days, assumedDays: D.inputs.assumedDays, month: D.inputs.month, startDow: D.inputs.startDow, pace: PACE_OF[D.inputs.pace] || 'balanced', paceWord: WORD[PACE_OF[D.inputs.pace]] || 'balanced', base: base ? { id: base.id, name: base.name } : null, stay: tl.stay ? { type: tl.stay.type, name: tl.stay.name, nights: tl.stay.nights, area: tl.stay.area } : null },
      days, budget, fit: fitOf(D, days, cons, budget), constraints: cons, issues: R.issues, unscheduled: D.unscheduled,
      counts: { activities: acts.length, reserved: acts.filter(a => a.commitment === 'reserved').length, booked: acts.filter(a => a.locked).length, must: acts.filter(a => a.level === 'must').length, flexible: acts.filter(a => a.commitment === 'flexible').length, kept: acts.filter(a => a.commitment === 'kept').length, free: acts.filter(a => a.free).length },
      totals: { activityMin: tl.activityMin, travelMin: tl.travelMin.slice(), freeMin: days.reduce((s, d) => s + d.freeMin, 0) },
      provenance: D.provenance
    };
  }

  /* gather what the traveler has chosen across the stores. Read-only. */
  function build(tripId, placeId, opts) {
    opts = opts || {}; const t = opts.trip || DNA.intent.all().find(q => q.id === tripId); if (!t) return null; const place = DNA.places.get(placeId); if (!place) return null;
    const P = DNA.personalize.profile(t), es = DNA.collection.list(t.id, placeId), meta = DNA.collection.meta(t.id, placeId);
    if (!es.some(e => ['interested', 'must', 'booked'].includes(e.level))) return null;
    const inp = DNA.planner ? DNA.planner.inputs({ place, P }, { entries: es, meta }) : { place, profile: P, entries: es, meta };
    const v = view(inp, DNA.constraints.get(t.id, placeId, P));
    v.profile = P; v.entries = es; v.meta = meta; v.tripId = t.id; return v;
  }
  DNA.tripview = { view, build, density, hm, usd, range, short, commitOf };
})();
