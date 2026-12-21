/* SERVICE: turns what the product knows about a person into a destination experience.
   profile(trip)            -> weighted lenses (what to lead with) plus pace, budget, avoid, social/quiet leanings and where each came from
   compose(place, profile)  -> the content for the destination page: hero photograph, introduction, trade-offs, ordered chapters,
                               unexpected picks, practical facts and neighborhoods. Everything is derived from the destination data
                               and the profile; there is no per-person template. Pure and deterministic, so it can be tested.
   The same module accepts a general profile (the destination on its own terms) for "overview" mode. */
(function () {
  const R = DNA.recommend, PL = DNA.places, X = DNA.exp, S = DNA.store;
  const W = { must: 1.2, prefer: 1, flexible: .35 };
  const ENV2INT = { coastal: [['beaches', 1], ['relaxation', .4]], mountains: [['outdoors', 1]], forest: [['outdoors', .8]], countryside: [['relaxation', .6], ['outdoors', .4]], desert: [['outdoors', .5]], city: [['culture', .3]] };
  const LABEL = { food: 'Food', architecture: 'Architecture', history: 'History', nightlife: 'Nightlife', art: 'Art', 'hidden-gems': 'Off the beaten path', music: 'Live music', beaches: 'Beaches', social: 'Meeting people', photography: 'Photography', relaxation: 'Slow time', shopping: 'Design and shopping', culture: 'Local culture', wellness: 'Wellness', markets: 'Markets', outdoors: 'Outdoors', adventure: 'Adventure' };
  const ALIAS = { design: [['shopping', .8], ['art', .5], ['architecture', .5]] };
  const label = k => LABEL[k] || DNA.labels[k] || k;
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const pick = (arr, seed) => arr[hash(seed) % arr.length];
  const list = a => a.length < 2 ? (a[0] || '') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const lc = s => s.charAt(0).toLowerCase() + s.slice(1);
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  /* ---------- who is this for? ---------- */
  function profile(t) {
    const input = R.inputFrom(t), w = {}, why = {}, avoid = [], add = (k, v, src) => { if (!k || !v) return; w[k] = (w[k] || 0) + v; (why[k] = why[k] || new Set()).add(src); };
    input.items.forEach(it => {
      const src = it.source === 'dna' ? 'dna' : 'trip', f = it.prio === 'avoid' ? -1 : (W[it.prio] || 0) * (src === 'dna' ? .6 : 1);
      if (it.prio === 'avoid') { avoid.push(it.value); return; }
      if (it.field === 'interests') (ALIAS[it.value] || [[it.value, 1]]).forEach(([k, m]) => add(k, f * m, src));
      if (it.field === 'environments') (ENV2INT[it.value] || []).forEach(([k, m]) => add(k, f * m, src));
    });
    let pace = (input.items.find(i => i.field === 'pace') || {}).value || null, quiet = avoid.some(a => /crowd|tourist/.test(a)), social = false;
    (t.refs || []).forEach(r => {
      if (r.mode === 'nightlife') add('nightlife', .8, 'disc'); if (r.mode === 'slower') pace = 'slow'; if (r.mode === 'quieter' || (r.mode === 'vibe' && r.target < 50)) quiet = true; if (r.mode === 'vibe' && r.target >= 50) social = true;
      if (r.mode === 'like' && r.from) { const p = PL.get(r.from); if (p && (r.aspects || []).includes('experiences')) Object.entries(p.interests).filter(([, v]) => v >= .75).slice(0, 2).forEach(([k]) => add(k, .5, 'disc')); if (p && (r.aspects || []).includes('architecture')) add('architecture', .5, 'disc'); }
    });
    const sess = DNA.session ? DNA.session.get(t.id) : { saved: [] }, tally = {};
    (sess.saved || []).forEach(id => { const p = PL.get(id); if (p) Object.entries(p.interests).filter(([, v]) => v >= .75).forEach(([k]) => { tally[k] = (tally[k] || 0) + 1; }); });
    Object.entries(tally).filter(([, n]) => n >= 2).forEach(([k, n]) => add(k, .2 * n, 'disc'));
    if (input.dnaOn) { const p = S.has() ? DNA.engine.scale('pace') : null, so = S.has() ? DNA.engine.scale('social') : null; if (!pace && p != null) pace = p <= 38 ? 'slow' : p >= 62 ? 'fast' : null; if (so != null && so >= 62) social = true; const cr = DNA.engine.scale('crowd'); if (cr != null && cr > 66) quiet = true; }
    if (w.nightlife >= .8 || w.social >= .8) social = true;
    if (w.relaxation >= .8 || w.wellness >= .8) pace = pace || 'slow';
    avoid.forEach(a => { delete w[a]; });
    const lenses = Object.entries(w).filter(([, v]) => v > .2).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ k, w: v, label: label(k), from: [...why[k]] }));
    const walkOk = !(S.has() && S.list('move.').some(p => p.key === 'move.walk' && p.value === -1));
    return { lenses, weights: w, pace, quiet, social, avoid, input, month: input.month, monthName: input.monthName, days: input.days, budget: input.budget, origin: input.origin, walkOk, noCar: input.extras.some(x => x.kind === 'nocar'), refs: t.refs || [], empty: !lenses.length, tripId: t.id };
  }
  /* the destination on its own terms: no personal lenses, no style adjustments */
  function general(place) {
    const lenses = Object.entries(place.interests).filter(([, v]) => v >= .6).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({ k, w: v, label: label(k), from: ['place'] }));
    return { lenses, weights: Object.fromEntries(lenses.map(l => [l.k, l.w])), pace: null, quiet: false, social: false, avoid: [], input: null, month: null, monthName: null, days: null, budget: null, origin: null, walkOk: true, noCar: false, refs: [], empty: false, general: true };
  }

  /* ---------- scoring an experience for a person ---------- */
  function score(x, P) {
    let s = 0; const hit = [];
    x.interests.forEach((k, i) => { const v = P.weights[k] || 0; if (v > 0) { s += v * (i === 0 ? 1 : .6); hit.push(k); } });
    if (x.interests.some(k => P.avoid.includes(k))) s -= 2;
    if (P.avoid.some(a => /crowd|tourist/.test(a)) || P.quiet) s -= x.social * .4 + (x.reservation === 'advised' && x.interests.includes('history') ? .1 : 0);
    if (P.social) s += x.social * .6;
    if (P.pace === 'slow') s += x.tempo === 'slow' ? .35 : x.tempo === 'active' ? -.45 : 0;
    if (P.pace === 'fast') s += x.tempo === 'active' ? .3 : 0;
    if (!P.walkOk && x.effort >= 3) s -= .6;
    if (P.budget && P.days && P.budget.amount) { const per = P.budget.amount / Math.max(1, P.days) * .25, mid = (x.cost.usd[0] + x.cost.usd[1]) / 2; if (mid > per * 2) s -= .4; if (x.cost.free) s += .1; }
    if (P.monthName != null && x.season && /^best|to /i.test(x.season)) { /* season text is shown, not scored */ }
    return { s, hit };
  }
  const topKey = (x, P) => x.interests.slice().sort((a, b) => (P.weights[b] || 0) - (P.weights[a] || 0))[0];

  /* ---------- the copy: written from data, varied by who it is for ---------- */
  const HEAD = {
    architecture: ['Buildings worth a detour', 'Looking up', 'Where {n} shows its structure'], art: ['Rooms and walls worth the time', 'Art, without the checklist', 'Where {n} keeps its art'], history: ['Centuries, close up', 'The old layers of {n}', 'History you can walk through'],
    food: ['Eating like you live here', 'The table comes first', 'Where {n} is tasted'], markets: ['Markets, early', 'Counters and stalls', 'Where locals shop'], nightlife: ['After dark', 'When {n} stays up', 'Nights that start late'], music: ['Music in small rooms', 'Listening in {n}', 'Songs and late sets'],
    beaches: ['Salt and sand', 'Time by the water', 'The coast beyond {n}'], social: ['Places to meet people', 'Shared tables, easy company', 'Easy to fall into conversation'], relaxation: ['Slow hours', 'Nothing to tick off', 'Room to breathe'], 'hidden-gems': ['Away from the usual route', 'The side of {n} most skip', 'Quieter corners'],
    shopping: ['Independent finds', 'Design you can take home', 'Small shops, good eyes'], culture: ['How {n} lives', 'Local culture, up close', 'Customs and craft'], outdoors: ['Outside', 'Air, trails and water', 'Beyond the city edge'], adventure: ['A little more effort', 'Active days', 'Get moving'], photography: ['Where the light lands', 'Frames worth stopping for', 'Looking through the lens'], wellness: ['Recharge', 'Restful stops', 'Looking after yourself']
  };
  const LEDE = {
    architecture: ['{a} leads, and the rest of the day can follow its lines.', 'Start with {a}; the surrounding streets do the rest.'], art: ['{a} anchors it, with room to wander between.', 'Begin at {a} and let the afternoon run long.'], history: ['{a} gives the clearest sense of how the place was built.', 'Start with {a}, ideally before the crowds.'],
    food: ['{a} is where to begin; everything else is an excuse to sit down.', 'Plan around {a}, then leave gaps for second helpings.'], markets: ['{a} is best early, when it is mostly locals.', 'Go to {a} hungry and without a plan.'], nightlife: ['{a} is the spine of the evenings.', 'Most of it happens around {a}, and later than you think.'],
    music: ['{a} is the one to book first.', 'Small rooms, early booking: {a}.'], beaches: ['{a} is the easiest way to the water.', 'For the sea, start with {a}.'], social: ['{a} is the easiest way to end up talking to someone.', 'Shared tables and open rooms: {a}.'],
    relaxation: ['{a} asks for nothing but time.', 'Start with {a} and see how the day wants to go.'], 'hidden-gems': ['{a} is the one visitors tend to miss.', 'Try {a} when the center feels like too much.'], shopping: ['{a} has the most to look through.', 'Begin at {a} and keep a free hour for the next street.'],
    culture: ['{a} is a good way into everyday life here.', 'Spend time at {a} before anything on a list.'], outdoors: ['{a} is the best use of a clear day.', 'Pick {a} for a day that is mostly outdoors.'], adventure: ['{a} is the most demanding, and the most memorable.', 'Book {a} first; the rest can bend around it.'], photography: ['{a} for the light, ideally early or late.', 'Take {a} at the edges of the day.'], wellness: ['{a} is the gentlest start.', 'Begin with {a} and slow the rest down.']
  };
  const PHR = { architecture: 'architecture you can walk through', art: 'rooms of art', history: 'old streets and monuments', food: 'a serious food scene', markets: 'working food markets', nightlife: 'nights that go late', music: 'live music in small rooms', beaches: 'sea and sand within reach', social: 'easy company', relaxation: 'room to slow down', 'hidden-gems': 'quieter corners', shopping: 'independent shops and design', culture: 'everyday local culture', outdoors: 'proper time outdoors', adventure: 'active days', photography: 'good light and strong views', wellness: 'places to recharge' };
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);

  /* ---------- trade-offs: honest, and tied to why they matter to this person ---------- */
  function tradeoffs(place, P, ex) {
    const out = [], hills = /hill|steep|cobbl/i.test(place.cons.join(' ') + place.transport.notes), eq = k => (P.weights[k] || 0) > .5;
    if (hills && (P.pace === 'slow' || !P.walkOk || eq('relaxation'))) out.push({ k: 'walk', title: 'More walking than you’d like', text: `${place.name} is hilly and cobbled in its most photogenic parts. That sits awkwardly with the unhurried days you’re after.`, help: (X.areas(place.id).filter(a => a.walk === 1 && !a.outside).map(a => a.name).slice(0, 2).join(' and ') || 'The flatter districts') + ' are the easiest on foot.', rel: 3 });
    else if (hills) out.push({ k: 'walk', title: 'Hills', text: 'Its best-known streets are steep and cobbled. Comfortable shoes and the occasional taxi make a difference.', help: '', rel: 1 });
    const mi = P.month; if (mi != null) { const cr = place.crowd[mi]; if ((cr >= 3 || place.atmosphere.busy >= 65) && (P.quiet || eq('hidden-gems'))) out.push({ k: 'crowd', title: `${MON[mi]} is busy`, text: `The best-known places fill up in ${MON[mi]}, and you’ve said you’d rather avoid crowds.`, help: 'Early mornings and the less visited districts stay calmer.', rel: 3 }); }
    if (P.budget && P.budget.amount && P.days) { const per = P.budget.amount / P.days, mid = (place.cost.lodging.mid[0] + place.cost.food[0] + place.cost.activities[0]); if (mid * 1 > per && P.budget.prio === 'must') out.push({ k: 'cost', title: 'Tight for your limit', text: `Even a mid-range day here starts around $${Math.round(mid)}; your limit works out to about $${Math.round(per)} a day before flights.`, help: 'Free experiences and cheaper areas help, but it will be a careful trip.', rel: 3 }); }
    const gaps = P.lenses.slice(0, 3).filter(l => (place.interests[l.k] || 0) < .45 && ex.filter(x => x.interests.includes(l.k)).length < 2); gaps.slice(0, 1).forEach(l => out.push({ k: 'gap', title: `${l.label} ${/s$/.test(l.label) && !/ss$/.test(l.label) ? 'aren’t' : 'isn’t'} its strength`, text: `${place.name} is stronger on other things than ${lc(l.label)}.`, help: ex.length ? `The closest fit: ${ex.filter(x => x.interests.includes(l.k)).slice(0, 1).map(x => x.name).join('') || 'see below'}.` : '', rel: 2 }));
    if (P.lenses.some(l => l.k === 'beaches') && !place.environments.includes('coastal') || (P.lenses.some(l => l.k === 'beaches') && ex.some(x => x.interests.includes('beaches') && x.area && (X.area(place.id, x.area) || {}).outside))) out.push({ k: 'beach', title: 'The beach is a trip out', text: 'The sea is outside the city, so a beach day takes most of a day with travel.', help: '', rel: 2 });
    if (P.social && place.atmosphere.social < 55) out.push({ k: 'social', title: 'Quieter socially', text: `${place.name} is less naturally social than a hostel-and-bars kind of place.`, help: 'Shared-table experiences are the easiest way in.', rel: 2 });
    if (!out.length && place.cons[0]) out.push({ k: 'general', title: 'Worth knowing', text: place.cons[0] + '.', help: '', rel: 0 });
    return out.sort((a, b) => b.rel - a.rel).slice(0, 3);
  }

  /* ---------- practical facts, most relevant first ---------- */
  function practical(place, P, ex) {
    const o = [], temp = ['', 'cold', 'cool', 'mild', 'warm', 'hot'], mi = P.month;
    if (mi != null) o.push({ k: 'weather', label: `Weather in ${MON[mi]}`, value: lc(temp[place.climate.temp[mi]] || ''), note: place.climate.wet.includes(mi + 1) ? 'Rainy season: plan indoor options.' : 'Mostly dry.', rel: 3 });
    else o.push({ k: 'weather', label: 'Best months', value: place.climate.best.map(m => MON[m - 1].slice(0, 3)).join(', '), note: 'Add dates to see your month.', rel: 1 });
    const c = place.cost, mid = [c.lodging.mid[0] + c.food[0] + c.activities[0], c.lodging.mid[1] + c.food[1] + c.activities[1]];
    o.push({ k: 'cost', label: 'A mid-range day', value: `$${Math.round(mid[0] / 10) * 10}–${Math.round(mid[1] / 10) * 10}`, note: 'Per person, stay, food and activities. A simulated range, not a quote.', rel: P.budget ? 3 : 2 });
    const fl = P.input && P.input.originRegion ? place.transport.flights[P.input.originRegion] : null;
    o.push({ k: 'flight', label: P.origin ? `From ${P.origin}` : 'Getting there', value: fl ? `${fl.h[0]}–${fl.h[1]} h` : 'Add your origin', note: fl ? `Return flights about $${fl.usd[0]}–${fl.usd[1]} (estimate).` : 'Flight time and cost depend on where you leave from.', rel: P.origin ? 2 : 1 });
    o.push({ k: 'around', label: 'Getting around', value: place.transport.around.slice(0, 2).join(', '), note: place.transport.notes, rel: P.noCar || !P.walkOk ? 3 : 1 });
    o.push({ k: 'time', label: 'Time to give it', value: `${place.durations.ideal[0]}–${place.durations.ideal[1]} days`, note: P.days ? (P.days < place.durations.min ? `${P.days} days is short here.` : P.days > place.durations.max ? 'You have more time than the city needs; day trips help.' : `${P.days} days works.`) : 'Add your trip length to check.', rel: P.days ? 2 : 1 });
    const closed = [...new Set(ex.filter(x => x.hours.closed.length && (x.type === 'museum' || x.type === 'historic' || x.type === 'architecture')).flatMap(x => x.hours.closed))].sort();
    if (closed.length) { const D = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']; o.push({ k: 'closed', label: 'Museum closing days', value: closed.map(d => D[d]).join(' and '), note: 'Typical, not verified: check once your dates are set.', rel: (P.weights.art || 0) + (P.weights.history || 0) + (P.weights.architecture || 0) > .8 ? 3 : 1 }); }
    if (P.lenses.some(l => l.k === 'nightlife' || l.k === 'social')) o.push({ k: 'late', label: 'Late nights', value: 'Taxis are the easy way home', note: 'Public transport thins out after midnight; areas are noted in each stay.', rel: 3 });
    o.push({ k: 'access', label: 'Accessibility', value: place.access.level === 'good' ? 'Generally good' : place.access.level === 'mixed' ? 'Mixed' : place.access.level === 'limited' ? 'Limited' : 'Unknown', note: place.access.note, rel: P.input && P.input.items.some(i => /access|step-free/i.test(i.label)) ? 3 : 0 });
    return o.sort((a, b) => b.rel - a.rel).slice(0, 6);
  }

  /* ---------- compose the page ---------- */
  function compose(place, P) {
    const detailed = X.has(place.id), all = detailed ? X.list(place.id) : [], seed = place.id + P.lenses.map(l => l.k).join(',') + (P.pace || '');
    const scored = all.map(x => { const r = score(x, P); return { x, s: r.s, hit: r.hit }; }).sort((a, b) => b.s - a.s);
    const used = new Set(), chapters = [];
    const lensList = (P.lenses.length ? P.lenses : general(place).lenses).slice(0, 4);
    const home = {}; scored.forEach(o => { let best = null, bs = 0; lensList.forEach(l => { const i = o.x.interests.indexOf(l.k); if (i < 0) return; const v = l.w * (i === 0 ? 1 : .7); if (v > bs) { bs = v; best = l.k; } }); if (best) home[o.x.id] = best; });
    lensList.forEach((l, i) => {
      const items = scored.filter(o => !used.has(o.x.id) && home[o.x.id] === l.k && o.s > .15).slice(0, i === 0 ? 4 : 3); if (!items.length) return;
      items.forEach(o => used.add(o.x.id));
      const a = items[0].x, nm = place.name;
      chapters.push({ lens: l.k, label: l.label, weight: l.w, headline: fill(pick(HEAD[l.k] || ['{n}'], seed + l.k), { n: nm }), lede: fill(pick(LEDE[l.k] || ['Start with {a}.'], seed + l.k + 'l'), { a: a.name.split(':')[0] }), items: items.map(o => ({ x: o.x, why: whyFor(o.x, o.hit, P) })) });
    });
    // no experience cleared the match threshold for any lens (a very open or new trip): show the top picks anyway, so there is always something to mark
    if (!chapters.length && scored.length) {
      const top = scored.slice(0, X.basic(place.id) || place.world ? 12 : 4);
      top.forEach(o => used.add(o.x.id));
      chapters.push({ lens: null, label: 'Ideas', weight: 0, headline: 'What people come for', lede: `A starting list for ${place.name}.`, items: top.map(o => ({ x: o.x, why: whyFor(o.x, o.hit, P) })) });
    }
    if ((X.basic(place.id) || place.world) && chapters.length) {
      const more = scored.filter(o => !used.has(o.x.id)).slice(0, Math.max(0, 12 - used.size));
      if (more.length) { more.forEach(o => used.add(o.x.id)); chapters.push({ lens: null, label: 'More', weight: 0, headline: 'More to do', lede: `Also in ${place.name}.`, items: more.map(o => ({ x: o.x, why: whyFor(o.x, o.hit, P) })) }); }
    }
    // something unexpected: strong experiences outside every lens, kept honest and few
    const wild = scored.filter(o => !used.has(o.x.id) && !o.x.interests.some(k => (P.weights[k] || 0) > .2) && !o.x.interests.some(k => P.avoid.includes(k)) && o.x.effort <= 2 && !(P.pace === 'slow' && o.x.tempo === 'active')).sort((a, b) => hash(seed + a.x.id) - hash(seed + b.x.id)).slice(0, P.empty || P.general ? 0 : 2);
    wild.forEach(o => used.add(o.x.id));
    const ex = scored.filter(o => used.has(o.x.id)).map(o => o.x);
    const heroIds = lensList.map(l => l.k), hero = PL.photoFor(place, heroIds, P.general ? [] : P.lenses.some(l => l.k === 'beaches') ? ['coast'] : []);
    return { place, detailed: detailed && !X.basic(place.id), plannable: detailed, profile: P, hero, intro: intro(place, P, chapters, seed), tradeoffs: tradeoffs(place, P, all), chapters, unexpected: wild.map(o => ({ x: o.x, why: 'Not matched to your interests. Included so something unexpected can find you.' })), practical: practical(place, P, all), areas: areasFor(place, P), photos: sequence(place, P, chapters), counts: { total: all.length, shown: ex.length } };
  }
  function whyFor(x, hit, P) {
    if (P.general || !hit.length) return '';
    const bits = hit.slice(0, 2).map(k => lc(label(k)));
    const extra = P.pace === 'slow' && x.tempo === 'slow' ? 'gentle pace' : P.social && x.social >= .7 ? 'easy to do with other people' : P.quiet && x.social <= .3 ? 'tends to be calmer' : x.cost.free ? 'costs nothing' : '';
    return `Fits ${bits.join(', ')}${extra ? ' · ' + extra : ''}`;
  }
  function intro(place, P, chapters, seed) {
    const ls = (P.general || P.empty ? general(place).lenses : P.lenses).slice(0, 3), phr = ls.map(l => PHR[l.k]).filter(Boolean);
    const frames = P.general || P.empty
      ? [`${place.name} is best known for ${list(phr)}.`, `${place.name} brings together ${list(phr)}.`]
      : [`${place.name} could be an interesting fit for the kind of trip you’re imagining. It brings together ${list(phr)}${P.pace === 'slow' ? ', and it rewards taking your time' : P.social ? ', with plenty of ways to meet people' : ''}.`,
         `For a trip built around ${list(ls.map(l => lc(l.label)))}, ${place.name} offers ${list(phr)}${P.quiet ? ', if you aim away from the busiest hours' : ''}.`,
         `What you’ve asked for shows up in ${place.name}: ${list(phr)}.${P.pace === 'slow' ? ' It works best at a slower pace.' : ''}`];
    const lead = chapters[0] && chapters[0].items[0] ? chapters[0].items[0].x : null;
    return { text: pick(frames, seed + 'i'), lead: lead ? `A good first move: ${lc(lead.name)}.` : '' };
  }
  function areasFor(place, P) {
    const A = X.areas(place.id).filter(a => !a.outside); if (!A.length) return [];
    return A.map(a => { let s = 0; Object.entries(P.weights).forEach(([k, v]) => { s += v * (a.fit[k] || 0); }); if (P.quiet) s += (1 - a.noise) * .6; if (P.social) s += a.noise * .5; if (P.pace === 'slow') s += a.walk === 1 ? .3 : a.walk === 3 ? -.3 : 0; return { a, s }; }).sort((x, y) => y.s - x.s).map(o => Object.assign({ fitScore: o.s }, o.a));
  }
  function sequence(place, P, chapters) {
    const ph = PL.photos(place), want = new Set(); chapters.forEach(c => c.items.forEach(i => want.add(i.x.photo)));
    const ordered = []; chapters.forEach(c => c.items.forEach(i => { const f = ph.find(p => p.id === i.x.photo); if (f && !ordered.includes(f)) ordered.push(f); }));
    ph.forEach(p => { if (!ordered.includes(p)) ordered.push(p); }); return ordered;
  }
  DNA.personalize = { profile, general, compose, score, label, MON, hash, areasFor };
})();
