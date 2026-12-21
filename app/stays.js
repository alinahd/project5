/* SERVICE: where to stay. Ranks a destination's neighborhoods as a base for one traveler, and says which kinds of stay suit them there.
   It recommends AREAS and STAY STYLES, not properties: there are no hotel names, no live prices and no availability in this prototype.
   Nightly figures are the destination's lodging tiers scaled by a per-area factor: demonstration estimates (verified:false, as of 2026-12), per person.
   Inputs: the traveler profile (DNA.personalize.profile), optional collected picks (so proximity can count), optional chosen style.
   Order is by fit with the person; closeness to their picks is reported alongside, so the order doesn't jump while they collect. */
(function () {
  const X = DNA.exp, G = DNA.geo;
  const r5 = n => Math.round(n / 5) * 5;
  /* per area: price factor against the destination's tiers, stay styles that exist there, practical notes. Hand-written, unverified. */
  const DATA = {
    lisbon: {
      airport: { lat: 38.7742, lng: -9.1342 },
      baixa: { price: 1.1, types: ['hotel', 'boutique', 'hostel', 'apartment'], luggage: 'easy', transit: 'Metro, trams and trains meet here', note: 'Flat in parts and central, so luggage is easy. Streets stay busy late.' },
      alfama: { price: .95, types: ['guesthouse', 'apartment', 'boutique'], luggage: 'steep', transit: 'Tram 28 and a short walk down to the metro', note: 'Steep stairs and lanes too narrow for cars. Taxis stop at the edge, so pack light.' },
      'bairro-alto': { price: .9, types: ['hostel', 'guesthouse', 'apartment'], luggage: 'steps', transit: 'Short walk to the metro at Baixa-Chiado', note: 'Cheaper, close to the bars. Expect noise until the early hours.' },
      cais: { price: 1.05, types: ['hotel', 'boutique', 'hostel'], luggage: 'easy', transit: 'Metro, trains west and ferries from the station', note: 'Flat, with the station on the doorstep. Lively at night, quieter on the side streets.' },
      'principe-real': { price: 1.25, types: ['boutique', 'apartment', 'hotel'], luggage: 'steps', transit: 'Taxis and a hilly walk; bus and a metro stop nearby', note: 'Leafy and calm, with the best independent shops. Hilly, and less direct for public transport.' },
      belem: { price: .9, types: ['guesthouse', 'hotel', 'apartment'], luggage: 'easy', transit: 'Tram 15 and the train; far from the city’s nightlife', note: 'Flat, spacious, museums on foot. Quiet in the evening, 20–30 minutes from the center.' },
      alcantara: { price: .9, types: ['apartment', 'boutique', 'guesthouse'], luggage: 'easy', transit: 'Tram 15 and the train', note: 'Creative and a little industrial. Not much choice to eat late.' },
      avenidas: { price: 1, types: ['hotel', 'apartment', 'boutique'], luggage: 'easy', transit: 'Two metro lines', note: 'Wide avenues, large museums, mostly residential. Easy to reach, quiet at night.' },
      east: { price: .8, types: ['apartment', 'guesthouse', 'hostel'], luggage: 'easy', transit: 'Buses, with the metro some way off', note: 'Local and low-cost, with fewer visitors. You’ll rely on buses and taxis.' }
    },
    oaxaca: {
      airport: { lat: 16.9999, lng: -96.7266 },
      centro: { price: 1.1, types: ['hotel', 'boutique', 'hostel', 'guesthouse'], luggage: 'easy', transit: 'Everything within walking distance', note: 'Walkable grid with markets and plazas. Loud on festival and weekend nights.' },
      jalatlaco: { price: .95, types: ['guesthouse', 'boutique', 'apartment'], luggage: 'easy', transit: 'A 10–15 minute walk to the zócalo', note: 'Painted low houses and quiet streets. Fewer restaurants open late.' }
    }
  };
  /* what each style is, how it is priced (a tier of the destination's lodging range times a multiplier), and who it tends to suit */
  const TYPES = {
    hostel: { name: 'Hostel or shared house', tier: 'budget', m: [.6, .9], social: 1, quiet: 0, design: 0, why: 'Cheap, and the easiest way to meet people.' },
    guesthouse: { name: 'Small guesthouse', tier: 'budget', m: [1, 1.5], social: .3, quiet: .8, design: .3, why: 'Local, personal and usually quiet.' },
    apartment: { name: 'Apartment', tier: 'mid', m: [.7, 1], social: 0, quiet: .9, design: .3, long: 1, why: 'Space and a kitchen. Better value on longer stays.' },
    boutique: { name: 'Boutique hotel', tier: 'mid', m: [.95, 1.35], social: .4, quiet: .4, design: 1, why: 'Character and good design, with some service.' },
    hotel: { name: 'Hotel', tier: 'mid', m: [1.05, 1.6], social: .2, quiet: .3, design: .2, easy: 1, why: 'Predictable and easy with luggage, at a higher price.' },
    design: { name: 'Design hotel', tier: 'high', m: [.55, .9], social: .3, quiet: .3, design: 1, why: 'The stay is part of the trip.' }
  };
  /* places without hand-written notes: the same price estimate from the destination's own lodging range,
     common stay styles, and nothing we can't know (transport, airport) is filled in */
  const gen = id => { const p = DNA.places.get(id), areas = X.areas(id); if (!p || !p.cost || !p.cost.lodging || !areas.length) return null;
    const d = { airport: null }; areas.forEach(a => { d[a.id] = { price: 1, types: ['hotel', 'boutique', 'apartment', 'guesthouse', 'hostel', 'design'], luggage: a.walk === 3 ? 'steps' : 'easy', transit: '', note: '' }; }); return d; };
  const dataOf = id => DATA[id] || gen(id);
  const has = id => !!dataOf(id);
  const nightsOf = (P, place) => P && P.days ? Math.max(1, P.days - 1) : Math.max(1, place.durations.min - 1);
  const nightly = (place, areaId, type) => { const t = TYPES[type], d = dataOf(place.id)[areaId], base = place.cost.lodging[t.tier]; return [r5(base[0] * t.m[0] * d.price), r5(base[1] * t.m[1] * d.price)]; };
  /* what a traveler can reasonably put toward a night, per person: 40% of the stated budget spread over the nights (a rule of thumb, shown as such) */
  const allowance = (P, place) => P && P.budget && P.budget.amount && (P.budget.currency || 'USD') === 'USD' ? Math.round(P.budget.amount * .4 / nightsOf(P, place)) : null;

  function typesFor(place, areaId, P, o) {
    const d = dataOf(place.id)[areaId], al = allowance(P, place), n = nightsOf(P, place), design = (P.weights.shopping || 0) + (P.weights.art || 0) + (P.weights.architecture || 0);
    return d.types.map(k => {
      const t = TYPES[k], r = nightly(place, areaId, k); let s = 0; const why = [];
      if (P.social && t.social >= .8) { s += 1; why.push('easy to meet people'); } else if (P.social) s += t.social * .5;
      if ((P.quiet || P.pace === 'slow') && t.quiet >= .7) { s += .8; why.push('quiet'); }
      if (design >= 1.2 && t.design >= .8) { s += .8; why.push('good design'); }
      if (t.long && n >= 4) { s += .5; why.push(`good value over ${n} nights`); }
      if ((P.noCar || !P.walkOk || d.luggage === 'steep') && t.easy) { s += .4; why.push('easy with luggage'); }
      let fit = 'unknown'; if (al != null) { fit = r[1] <= al ? 'within' : r[0] <= al ? 'stretch' : 'over'; s += fit === 'within' ? .6 : fit === 'stretch' ? 0 : -1; }
      if (o && o.type === k) s += .01;
      return { key: k, name: t.name, nightly: r, total: [r[0] * n, r[1] * n], nights: n, fit, why: why.length ? why : [t.why.replace(/\.$/, '').toLowerCase()], blurb: t.why, s };
    }).sort((x, y) => y.s - x.s);
  }
  /* neighborhoods for this person, in order of fit, each with reasons, honest trade-offs, stay styles and minutes to their picks */
  function rank(place, P, ctx) {
    if (!has(place.id)) return []; ctx = ctx || {}; const base = DNA.personalize.areasFor(place, P), picks = (ctx.picks || []).filter(e => X.get(e.id) && X.get(e.id).place === place.id);
    const w = x => ({ must: 2, booked: 2, interested: 1, saved: .5 }[x.level] || 1);
    const out = base.map((a, i) => {
      const D = dataOf(place.id), d = D[a.id], types = typesFor(place, a.id, P, ctx), reasons = [], weigh = [];
      const hit = Object.entries(P.weights).filter(([k, v]) => v >= .7 && (a.fit[k] || 0) >= .7).map(([k]) => DNA.personalize.label(k).toLowerCase()).slice(0, 2);
      if (hit.length && !P.general) reasons.push(`Strong for ${hit.length > 1 ? hit.slice(0, -1).join(", ") + " and " + hit[hit.length - 1] : hit[0]}`);
      if (P.quiet && a.noise <= .35) reasons.push('Calm in the evening');
      if (P.social && a.noise >= .6) reasons.push('Lively after dark');
      if (P.pace === 'slow' && a.walk === 1) reasons.push('Flat, so unhurried days stay easy');
      if (!reasons.length) reasons.push(a.feel.split(',')[0]);
      if (P.quiet && a.noise >= .7) weigh.push('Noisy at night, which is against what you asked for');
      if (P.social && a.noise <= .3) weigh.push('Quiet in the evening, so nightlife means a trip out');
      if ((P.pace === 'slow' || !P.walkOk) && a.walk === 3) weigh.push('Steep streets, and luggage on stairs');
      if (d.luggage === 'steep' && !weigh.some(t => /Steep/.test(t))) weigh.push('Hard with luggage: taxis stop at the edge');
      const t0 = types[0], al = allowance(P, place); if (t0 && t0.fit === 'over') weigh.push(`Above the roughly $${al} a night your budget points to`);
      const gp = G.pt(a), air = D.airport ? G.estimate(gp, D.airport, { taxi: true }) : null;
      let near = null;
      if (picks.length) { let tw = 0, tm = 0; const per = picks.map(x => { const e = G.estimate(gp, X.get(x.id), { slow: P.pace === 'slow', walkOk: P.walkOk }); tw += w(x); tm += w(x) * G.mid(e); return { id: x.id, level: x.level, e }; }); near = { avg: Math.round(tm / tw), per }; }
      return { area: a, id: a.id, name: a.name, feel: a.feel, blurb: a.blurb, fit: a.fitScore, order: i, reasons: reasons.slice(0, 3), weigh: weigh.slice(0, 2), types, transit: d.transit, luggage: d.luggage, note: d.note, airport: air, near, nearest: false };
    });
    if (picks.length) { const m = out.filter(r => r.near).sort((a, b) => a.near.avg - b.near.avg)[0]; if (m) m.nearest = true; }
    return out;
  }
  DNA.stays = { rank, typesFor, nightly, allowance, nightsOf, has, TYPES, DATA };
})();
