/* SERVICE: the developing trip preview. Pure function of (place, collection entries, profile): no storage, no rendering.
   It turns a collection into totals and plain-language insights so the traveler sees what their picks add up to before any itinerary exists.
   Everything is an estimate from prototype experience data (verified:false). Nothing is scheduled, booked or checked for availability.
   "Plan" = interested + must-do + booked. "Saved" ideas are shown separately and never counted in totals unless asked ("withSaved"). */
(function () {
  const X = DNA.exp, PL = DNA.places;
  const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const PLAN = ['interested', 'must', 'booked'];
  const HPD = { slow: 3.5, fast: 6.5, mid: 5 };   // hours of planned activity a day is comfortable at each pace
  const round = n => Math.round(n * 2) / 2, r10 = n => Math.round(n / 5) * 5;
  const hr = x => x.duration.h.length === 2 ? x.duration.h : [x.duration.h[0], x.duration.h[0]];
  const sumH = xs => xs.reduce((a, x) => [a[0] + hr(x)[0], a[1] + hr(x)[1]], [0, 0]);
  const sumC = xs => xs.reduce((a, x) => [a[0] + (x.cost.usd[0] || 0), a[1] + (x.cost.usd[1] || 0)], [0, 0]);
  const list = (a, max) => { const n = a.slice(0, max || 3); return n.length < 2 ? n.join('') : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]; };
  const tot = xs => ({ n: xs.length, h: sumH(xs).map(round), usd: sumC(xs).map(r10) });

  function build(place, entries, P, ctx) {
    P = P || {}; ctx = ctx || {}; const items = entries.map(e => ({ e, x: X.get(e.id) })).filter(r => r.x && r.x.place === place.id);
    const by = Object.fromEntries(DNA.collection.order.map(k => [k, items.filter(r => r.e.level === k).map(r => r.x)]));
    const plan = items.filter(r => PLAN.includes(r.e.level)).map(r => r.x), saved = by.saved;
    const out = { place: place.id, empty: !items.length, counts: Object.fromEntries(DNA.collection.order.map(k => [k, by[k].length])), by,
      plan: tot(plan), saved: tot(saved), all: tot(items.map(r => r.x)), withSaved: null, capacity: null, budget: null, areas: [], insights: [] };
    out.withSaved = tot(plan.concat(saved));
    if (out.empty) return out;
    const ins = out.insights, push = (id, tone, title, text) => ins.push({ id, tone, title, text });

    /* getting around: approximate, from the chosen base when there is one */
    const baseArea = ctx.base ? X.area(place.id, ctx.base) : null, gopt = { slow: P.pace === 'slow', walkOk: P.walkOk };
    out.base = baseArea ? { id: baseArea.id, name: baseArea.name } : null;
    out.getting = plan.length ? DNA.geo.around(plan, baseArea ? DNA.geo.pt(baseArea) : null, gopt) : null;
    out.groups = out.getting ? out.getting.groups : [];
    const gH = out.getting ? [out.getting.min[0] / 60, out.getting.min[1] / 60] : [0, 0], gT = out.getting && out.getting.min[1] ? ` plus roughly ${round(gH[0])}–${round(gH[1])} h getting around${baseArea ? '' : ' between them'} (approximate)` : '';
    if (baseArea && DNA.stays && DNA.stays.has(place.id)) {
      const ty = DNA.stays.typesFor(place, baseArea.id, P, { type: ctx.stayType }), t = ty.find(x => x.key === ctx.stayType) || ty[0];
      out.stay = { area: baseArea.name, type: t.key, name: t.name, nights: t.nights, nightly: t.nightly, total: t.total, fit: t.fit };
    }

    /* time: planned hours against what the days allow at this pace */
    const hpd = HPD[P.pace] || HPD.mid;
    if (P.days) {
      const cap = P.days * hpd, mid = (out.plan.h[0] + out.plan.h[1]) / 2, must = sumH(by.must.concat(by.booked)), mm = (must[0] + must[1]) / 2;
      out.capacity = { days: P.days, perDay: hpd, hours: cap, ratio: cap ? (mid + (gH[0] + gH[1]) / 2) / cap : 0 };
      const pace = P.pace === 'slow' ? 'an unhurried pace' : P.pace === 'fast' ? 'full days' : 'a balanced pace';
      if (!plan.length) push('time', 'note', 'Nothing in the plan yet', `You’ve saved ideas but not added any to your itinerary, so there’s no time estimate. ${P.days} days at ${pace} leaves room for about ${round(cap)} h of activities.`);
      else if (out.capacity.ratio > 1.05) push('time', 'watch', 'More than fits', `Your picks need about ${out.plan.h[0]}–${out.plan.h[1]} h${gT}; ${P.days} days at ${pace} allows about ${round(cap)} h. Moving a few to Saved, or adding a day, would ease it.${mm > cap ? ' Even the Must-dos alone are more than that.' : ''}`);
      else if (out.capacity.ratio > .75) push('time', 'note', 'A full but workable plan', `About ${out.plan.h[0]}–${out.plan.h[1]} h${gT} across ${P.days} days at ${pace}. There’s little slack for a slow morning or a rainy afternoon.`);
      else push('time', 'ok', 'Room to breathe', `About ${out.plan.h[0]}–${out.plan.h[1]} h${gT} across ${P.days} days at ${pace}, which leaves room for what you haven’t planned.`);
    } else if (plan.length) push('time', 'note', 'Add your dates for a time check', `Your picks take about ${out.plan.h[0]}–${out.plan.h[1]} h. Once the trip has a length, this compares it with the days you have.`);

    /* cost: activities only, per person, against the stated budget */
    const b = P.budget && P.budget.amount != null && (P.budget.currency || 'USD') === 'USD' ? +P.budget.amount : null;
    if (b && plan.length) {
      const sh = [out.plan.usd[0] / b, out.plan.usd[1] / b]; out.budget = { amount: b, share: sh };
      if (sh[0] > .3) push('cost', 'watch', 'A large share of your budget', `These come to about $${out.plan.usd[0]}–${out.plan.usd[1]} per person, roughly ${Math.round(sh[0] * 100)}–${Math.round(sh[1] * 100)}% of your $${b} before flights, stay and food.`);
      else push('cost', 'ok', 'Comfortable against your budget', `About $${out.plan.usd[0]}–${out.plan.usd[1]} per person for the experiences, roughly ${Math.max(1, Math.round(sh[0] * 100))}–${Math.round(sh[1] * 100)}% of your $${b} budget. Stay, food and flights are separate.`);
    } else if (plan.length && out.plan.usd[1]) push('cost', 'note', 'Experience costs', `About $${out.plan.usd[0]}–${out.plan.usd[1]} per person for the experiences, not including stay, food or flights.`);

    /* booking: what still needs doing, and what the traveler says is done */
    const need = plan.filter(x => x.reservation !== 'none' && !by.booked.includes(x));
    const req = need.filter(x => x.reservation === 'required'), adv = need.filter(x => x.reservation === 'advised');
    if (need.length) push('book', req.length ? 'watch' : 'note', req.length ? 'Needs booking ahead' : 'Worth booking ahead', `${list((req.length ? req : adv).map(x => x.name))} ${(req.length ? req : adv).length > 1 ? 'are' : 'is'} ${req.length ? 'usually booked in advance' : 'easier with a booking'}. Nothing has been reserved here${by.booked.length ? '' : ', and we don’t check availability'}.`);
    if (by.booked.length) push('fixed', 'ok', 'Booked picks stay fixed', `${list(by.booked.map(x => x.name))} ${by.booked.length > 1 ? 'are' : 'is'} marked as booked by you. We haven’t verified that, and everything else will be planned around ${by.booked.length > 1 ? 'them' : 'it'}.`);

    /* closing days */
    const closed = {}; plan.forEach(x => x.hours.closed.forEach(d => { (closed[d] = closed[d] || []).push(x.name); }));
    const cd = Object.entries(closed).sort((a, b) => b[1].length - a[1].length)[0];
    if (cd && cd[1].length >= 2) push('closed', 'note', `${cd[1].length} picks close on ${DAYS[cd[0]]}`, `${list(cd[1])} typically close on ${DAYS[cd[0]]}, so they’ll need to fall on other days. Hours are typical, not verified.`);
    else if (cd && by.must.concat(by.booked).some(x => x.hours.closed.length)) { const m = by.must.concat(by.booked).find(x => x.hours.closed.length); push('closed', 'note', 'Check closing days', `${m.name} is typically closed ${m.hours.closed.map(d => DAYS[d]).join(' and ')}. Hours are typical, not verified.`); }

    /* geography: where the picks cluster, and what is a day out */
    const ar = {}; plan.concat(saved).forEach(x => { (ar[x.area] = ar[x.area] || []).push(x); });
    out.areas = Object.entries(ar).map(([id, xs]) => { const a = X.area(place.id, id); return { id, name: a ? a.name : id, outside: !!(a && a.outside), n: xs.length, plan: xs.filter(x => plan.includes(x)).length, h: sumH(xs.filter(x => plan.includes(x))).map(round), names: xs.map(x => x.name) }; }).sort((a, b) => b.n - a.n);
    const dense = out.areas.find(a => !a.outside && a.plan >= 3);
    if (dense) push('cluster', 'ok', `${dense.plan} picks around ${dense.name}`, `${list(plan.filter(x => x.area === dense.id).map(x => x.name))} sit close together, so they can share a day without much travel.`);
    const outside = out.areas.filter(a => a.outside && a.plan);
    if (outside.length) { const o = plan.filter(x => outside.some(a => a.id === x.area)); push('trip-out', 'note', `${list(o.map(x => x.name))} ${o.length > 1 ? 'are' : 'is'} outside the city`, `${o.length > 1 ? 'These take' : 'This takes'} most of a day with travel each way, more than the hours listed.`); }
    const inCity = out.areas.filter(a => !a.outside && a.plan);
    if (inCity.length >= 4 && P.days && P.days <= 5) push('spread', 'note', `Spread over ${inCity.length} areas`, `${list(inCity.map(a => a.name), 4)}: expect time on transit between them. Grouping by area will matter when days are built.`);

    /* distance from where you'd stay */
    if (baseArea && out.getting) {
      const far = []; plan.forEach(x => { const e = DNA.geo.estimate(DNA.geo.pt(baseArea), x, gopt); if (e.mode !== 'trip' && DNA.geo.mid(e) >= 35) far.push({ x, e }); });
      if (far.length) push('far', 'watch', `${far.length === 1 ? 'One pick is' : far.length + ' picks are'} far from ${baseArea.name}`, `${list(far.map(f => f.x.name))}: ${far[0].e.text}, one way. Approximate.`);
      const late = plan.filter(x => x.interests.some(i => i === 'nightlife' || i === 'music') && (x.when === 'evening' || x.when === 'night' || x.interests.includes('nightlife')));
      const lateFar = late.filter(x => { const e = DNA.geo.estimate(DNA.geo.pt(baseArea), x, gopt); return e.mode !== 'trip' && DNA.geo.mid(e) >= 30; });
      if (lateFar.length) push('late', 'note', 'Late nights are a trip home', `${list(lateFar.map(x => x.name))} ${lateFar.length > 1 ? 'are' : 'is'} about half an hour or more from ${baseArea.name}. Public transport thins out after midnight, so plan for a taxi.`);
      if (DNA.stays && DNA.stays.has(place.id) && plan.length >= 2) {
        const rk = DNA.stays.rank(place, P, { picks: entries }), cur = rk.find(r => r.id === baseArea.id), best = rk.filter(r => r.near).sort((a, b) => a.near.avg - b.near.avg)[0];
        if (cur && cur.near && best && best.id !== cur.id && cur.near.avg - best.near.avg >= 12) push('better-base', 'note', `${best.name} is closer to your picks`, `On average your picks are about ${best.near.avg} min from ${best.name} and ${cur.near.avg} min from ${cur.name} (approximate). It may not suit you in other ways: see its notes.`);
      }
    } else if (plan.length >= 2 && DNA.stays && DNA.stays.has(place.id)) push('base', 'note', 'Choose where you’ll stay', 'Pick a neighborhood under “Where to stay” and this will show how far each pick is from your door.');

    /* what the picks say about what you asked for */
    const lens = (P.lenses || []).slice(0, 3), picked = plan.concat(saved);
    if (picked.length >= 2 && !P.general) { const miss = lens.filter(l => !picked.some(x => x.interests.includes(l.k))); if (miss.length) push('gap', 'note', `Nothing yet for ${list(miss.map(l => l.label.toLowerCase()))}`, `You asked for ${miss.length > 1 ? 'these' : 'this'}, and none of your picks cover ${miss.length > 1 ? 'them' : 'it'}. They’re in the chapters above if you want to add one.`); }
    if (P.pace === 'slow' && plan.filter(x => x.effort >= 3).length >= 2) push('effort', 'watch', 'Several demanding picks', `${list(plan.filter(x => x.effort >= 3).map(x => x.name))} are physically demanding, which sits against the unhurried pace you asked for.`);
    if (P.month != null && place.climate && place.climate.wet.includes(P.month + 1)) { const o = plan.filter(x => x.env === 'outdoor'); if (o.length >= 2) push('weather', 'note', `${MON[P.month]} can be wet`, `${o.length} of your picks are outdoors. Keep an indoor option in mind for each.`); }
    const nope = plan.filter(x => x.access.level === 'limited' || x.access.level === 'mixed');
    if (P.input && P.input.items && P.input.items.some(i => i.field === 'accessibility') && nope.length) push('access', 'watch', 'Access varies', `${list(nope.map(x => x.name))}: ${nope.map(x => x.access.note).filter(Boolean)[0] || 'access is mixed or limited'}`);
    out.insights = ins.sort((a, b) => ({ watch: 0, note: 1, ok: 2 }[a.tone] - { watch: 0, note: 1, ok: 2 }[b.tone]));
    return out;
  }
  const fmtH = h => h[0] === h[1] ? `${h[0]} h` : `${h[0]}–${h[1]} h`, fmtC = c => !c[1] ? 'Free' : c[0] === c[1] ? `$${c[0]}` : `$${c[0]}–${c[1]}`;
  DNA.preview = { build, GET: null, fmtH, fmtC, PLAN, HPD };
})();
