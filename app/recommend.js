/* SERVICE: the recommendation engine. Pure, deterministic and free of any interface code.
   input  = DNA.recommend.inputFrom(trip)   (living brief + Travel DNA, already prioritized)
   output = DNA.recommend.run(input)        (structured result for every destination)

   Pipeline, kept as separate functions so each can be tested alone:
     1. checkRequirements  strict checks (must-haves, avoid, budget limit, accessibility, dietary). pass | fail | unknown
     2. scorePreferences   weighted components, today's trip first and Travel DNA as a smaller supplement
     3. rank               eligible places ordered by score; uncertain places carry a small penalty and are flagged
     4. explain            sentences built ONLY from components that contributed to the score
     5. tradeoffs          meaningful downsides computed from the data and the brief
     6. diff               what moved after a change, and why, from the components that actually changed
   Scores are internal ordering values. They are never shown as a percentage. */
(function () {
  const S = DNA.store, PL = DNA.places;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const PRIO_W = { must: 1.2, prefer: 1, flexible: .35 };
  const DNA_W = .6;                                   // Travel DNA supplements the trip; it never leads it
  const ALIAS = { design: ['art', 'architecture'] };
  const PACE_T = { slow: 20, mid: 50, fast: 80 };
  const fmt = n => '$' + (Math.round(n / 10) * 10).toLocaleString();
  const list = a => a.length < 2 ? (a[0] || '') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

  /* ---------- input ---------- */
  function inputFrom(t) {
    const g = DNA.brief.forEngine(t), items = [];
    ['must', 'prefer', 'flexible', 'avoid'].forEach(p => g[p].forEach(x => items.push(Object.assign({ prio: p }, x))));
    const prioOf = id => (items.find(x => x.id === id) || {}).prio || null;
    const b = t.budget && t.budget.amount != null ? { amount: +t.budget.amount, currency: t.budget.currency || 'USD', prio: prioOf('budget') || 'prefer' } : null;
    const mi = t.dates && MONTHS.indexOf(t.dates.month) >= 0 ? MONTHS.indexOf(t.dates.month) : null;
    const use = t.useDNA !== false && S.has(), extras = [], sess = DNA.session ? DNA.session.get(t.id) : {};
    if (use) {
      const stays = S.list('stay.').filter(p => p.value === 1).map(p => p.key.split('.')[1]);
      if (stays.length) extras.push({ id: 'x:stays', kind: 'stays', label: 'Places to stay you like', value: stays });
      if (!S.list('move.').some(p => p.key === 'move.car' && p.value === 1) && S.list('move.').some(p => p.value === 1)) extras.push({ id: 'x:nocar', kind: 'nocar', label: 'Getting around without a car' });
      const cr = DNA.engine.scale('crowd'); if (cr != null && cr > 66) extras.push({ id: 'x:crowd', kind: 'crowd', label: 'Away from the crowds' });
    }
    const needs = DNA.understand.needsOf(t);
    const reqs = S.get().requirements.concat(needs.map(n => ({ id: 'said-' + n.key, kind: n.kind === 'diet' ? 'dietary' : ['hearing', 'vision'].includes(n.key) ? 'other' : 'accessibility', label: n.label })));
    needs.forEach(n => items.push({ id: 'req:' + n.key, field: 'requirements', value: 'said-' + n.key, label: n.label, prio: 'must', source: 'trip' }));
    if (b && t.budget.per === 'group' && t.travelers > 1) b.amount = Math.round(b.amount / t.travelers);
    return { tripId: t.id, items, budget: b, days: t.durationDays || null, daysPrio: prioOf('durationDays') || 'prefer', month: mi, monthName: mi == null ? null : MONTHS[mi], origin: t.origin || null, originRegion: PL.originRegion(t.origin), extras, travelers: t.travelers || null,
      named: (t.destinations || []).map(d => d.name), reqs, dnaOn: use,
      refs: (t.refs || []).slice(), dismissed: sess.dismissed || [], inferred: sess.inferred && sess.inferred.status === 'pending' ? sess.inferred : null };
  }

  /* ---------- helpers on the dataset ---------- */
  const strength = (p, k) => (ALIAS[k] || [k]).reduce((m, a) => Math.max(m, p.interests[a] || 0), 0);
  const tempAt = (p, mi) => mi == null ? null : p.climate.temp[mi];
  const climateMatch = (p, v, mi) => {
    const f = c => v === 'warm' ? (c >= 4 ? 1 : c === 3 ? .35 : 0) : v === 'tropical' ? (c >= 5 ? 1 : c === 4 ? .35 : 0) : v === 'mild' ? (c === 3 ? 1 : (c === 2 || c === 4) ? .4 : 0) : v === 'cold' ? (c <= 2 ? 1 : c === 3 ? .3 : 0) : 0;
    if (mi != null) return { m: f(p.climate.temp[mi]), month: true };
    const best = p.climate.best.map(i => f(p.climate.temp[i - 1])); return { m: Math.max(...best), month: false };
  };
  const nightsFor = (p, input) => input.days ? Math.max(1, input.days - 1) : Math.max(1, p.durations.min - 1);
  function cost(p, input) {
    const n = nightsFor(p, input), c = p.cost, lo = c.lodging.budget[0] + c.food[0] + c.activities[0], mid = [c.lodging.mid[0] + c.food[0] + c.activities[0], c.lodging.mid[1] + c.food[1] + c.activities[1]];
    const fl = input.originRegion ? p.transport.flights[input.originRegion] : null, minFlightAny = Math.min(...Object.values(p.transport.flights).map(f => f.usd[0]));
    return { nights: n, assumedNights: !input.days, minPlausible: lo * n + (fl ? fl.usd[0] : 0), minNoFlight: lo * n, mid: [mid[0] * n, mid[1] * n], perDay: mid, flights: fl ? Object.assign({ region: input.originRegion }, fl) : null, minFlightAny, tier: c.tier };
  }
  function budgetFit(p, input, cs) {
    const b = input.budget; if (!b) return null;
    if (b.currency !== 'USD') return { fit: 'unknown', why: `Estimates are in USD and your budget is in ${b.currency}, so they can’t be compared yet.` };
    const lim = b.amount;
    if (cs.minPlausible > lim) return { fit: 'over', why: `Even a budget stay here usually costs about ${fmt(cs.minPlausible)} for ${cs.nights} night${cs.nights > 1 ? 's' : ''}${cs.flights ? ' with flights' : ''}, above your ${fmt(lim)}.` };
    if (!cs.flights && cs.minNoFlight + cs.minFlightAny > lim) return { fit: 'unknown', why: `The stay alone fits, but flights depend on where you’re leaving from and could take it past ${fmt(lim)}.` };
    const midLow = cs.mid[0] + (cs.flights ? cs.flights.usd[0] : 0);
    const worstFlight = Math.max(...Object.values(p.transport.flights).map(f => f.usd[0]));
    if (!cs.flights && cs.minNoFlight + worstFlight > lim) return { fit: 'unknown', why: `The stay fits, but flights depend on where you’re leaving from and, from some places, would take it past ${fmt(lim)}.` };
    if (!cs.flights && midLow + cs.minFlightAny > lim) return { fit: 'unknown', why: `A mid-range stay costs about ${fmt(cs.mid[0])}, but flights depend on where you’re leaving from and could take it past ${fmt(lim)}.` };
    return midLow <= lim ? { fit: 'comfortable', why: `A mid-range trip starts around ${fmt(midLow)}${cs.flights ? ' with flights' : ', before flights'}.` } : { fit: 'tight', why: `Possible, but mainly with budget stays: mid-range starts around ${fmt(midLow)}.` };
  }

  /* ---------- 1. strict requirement checks ---------- */
  function reqKind(r) { const s = (r.kind + ' ' + r.label).toLowerCase(); return /accessib|wheelchair|step-free|mobility/.test(s) ? 'access' : /vegan|vegetarian|gluten|halal|kosher|dietary|allerg/.test(s) ? 'diet' : 'other'; }
  function check(p, it, input, cs) {
    const R = (result, detail) => ({ id: it.id, label: it.label, result, detail, src: it.source === 'dna' ? 'dna' : 'trip' });
    const f = it.field, v = it.value;
    if (f === 'interests') { const s = strength(p, v); return s >= .6 ? R('pass') : s >= .35 ? R('pass', `Only a moderate strength here for ${it.label.toLowerCase()}.`) : R('fail', `${it.label} isn’t a strength of ${p.name}.`); }
    if (f === 'environments') return p.environments.includes(v) ? R('pass') : R('fail', `${p.name} isn’t really a ${it.label.toLowerCase()} destination.`);
    if (f === 'climate') { const c = climateMatch(p, v, input.month); return c.m >= .9 ? R('pass') : c.m >= .3 ? R('pass', `Only partly ${it.label.toLowerCase()}${input.monthName ? ' in ' + input.monthName : ''}.`) : R('fail', `Not ${it.label.toLowerCase()}${input.monthName ? ' in ' + input.monthName : ' in its best months'}.`); }
    if (f === 'pace') return Math.abs(p.atmosphere.pace - PACE_T[v]) <= 30 ? R('pass') : R('fail', `${p.name} runs ${p.atmosphere.pace < 40 ? 'slower' : 'faster'} than the pace you asked for.`);
    if (f === 'requirements') {
      const r = input.reqs.find(x => x.id === v); if (!r) return null; const k = reqKind(r);
      if (k === 'access') return p.access.level === 'good' ? R('pass') : p.access.level === 'limited' ? R('fail', p.access.note) : R('unknown', p.access.level === 'unknown' ? 'No accessibility information for this place yet.' : 'Mixed accessibility: ' + p.access.note);
      if (k === 'diet') { const veg = /vegan/i.test(r.label) ? p.dietary.vegan : /vegetarian/i.test(r.label) ? p.dietary.vegetarian : null; if (veg == null) return R('unknown', 'There’s no data on this dietary need yet.'); return veg === 'hard' ? R('fail', `${r.label} is difficult to find here.`) : veg === 'moderate' ? R('pass', `${r.label}: fewer choices than elsewhere.`) : R('pass'); }
      return R('unknown', 'This requirement can’t be checked against the data yet.');
    }
    if (f === 'avoid' && String(v).startsWith('place:')) { const n = v.slice(6).toLowerCase(); return (p.country.toLowerCase() === n || p.name.toLowerCase().includes(n)) ? R('fail', `You asked to leave out ${v.slice(6)}.`) : R('pass'); }
    if (f === 'avoid') {
      const s = strength(p, v), env = p.environments.includes(v), crowdy = (v === 'touristy' || v === 'crowds');
      if (crowdy) return p.atmosphere.busy >= 70 ? R('fail', `${p.name} is among the busier, more visited places here.`) : p.atmosphere.busy >= 60 ? R('pass', 'Fairly busy in peak months.') : R('pass');
      if (s >= .6 || env) return R('fail', `${it.label.replace(/^Not /, '')} is a big part of ${p.name}.`);
      if (s >= .4) return R('pass', `${it.label.replace(/^Not /, '')} is present, though not central.`);
      return R('pass');
    }
    return null;
  }
  function checkRequirements(p, input, cs) {
    const checks = [];
    input.items.forEach(it => {
      if (it.prio === 'must' || it.prio === 'avoid') { if (!['durationDays', 'dates', 'budget', 'travelers'].includes(it.id) && it.field !== 'destinations') { const c = check(p, it, input, cs); if (c) checks.push(c); } }
    });
    // budget limit (a must), duration (a must)
    const bi = input.items.find(x => x.id === 'budget');
    const bf = budgetFit(p, input, cs);
    if (bf && input.budget.prio === 'must') checks.push({ id: 'budget', label: 'Budget limit', result: bf.fit === 'over' ? 'fail' : bf.fit === 'unknown' ? 'unknown' : 'pass', detail: bf.fit === 'tight' || bf.fit === 'over' || bf.fit === 'unknown' ? bf.why : undefined, src: 'trip' });
    if (input.days && input.daysPrio === 'must') checks.push({ id: 'duration', label: 'Trip length', result: (input.days < p.durations.min || input.days > p.durations.max) ? 'fail' : 'pass', detail: input.days < p.durations.min ? `${p.name} needs at least ${p.durations.min} days to be worthwhile.` : input.days > p.durations.max ? `More than ${p.durations.max} days is more than most people spend here.` : undefined, src: 'trip' });
    const failed = checks.filter(c => c.result === 'fail'), unknown = checks.filter(c => c.result === 'unknown');
    return { status: failed.length ? 'ineligible' : unknown.length ? 'uncertain' : 'eligible', checks, failed, unknown, budget: bf };
  }

  /* ---------- 2. preference scoring ---------- */
  function scorePreferences(p, input, cs, bf) {
    const comps = [], add = (c) => { if (c.match == null) return; c.weight = c.weight * (c.src === 'dna' ? DNA_W : 1); c.contribution = c.weight * c.match; comps.push(c); };
    input.items.forEach(it => {
      if (it.prio === 'avoid' || ['dates', 'travelers', 'budget', 'durationDays'].includes(it.id) || it.field === 'destinations' || it.field === 'requirements') return;
      const w = PRIO_W[it.prio] || 1, base = { id: it.id, label: it.label, field: it.field, value: it.value, prio: it.prio, src: it.source === 'dna' ? 'dna' : 'trip', weight: w };
      let m = null;
      if (it.field === 'interests') m = strength(p, it.value);
      else if (it.field === 'environments') m = p.environments.includes(it.value) ? 1 : 0;
      else if (it.field === 'climate') m = climateMatch(p, it.value, input.month).m;
      else if (it.field === 'pace') m = Math.max(0, 1 - Math.abs(p.atmosphere.pace - PACE_T[it.value]) / 60);
      add(Object.assign(base, { match: m }));
    });
    if (input.budget && bf && bf.fit !== 'unknown') { const m = { comfortable: 1, tight: .5, over: 0 }[bf.fit]; add({ id: 'budget', label: 'Budget', field: 'budget', prio: input.budget.prio, src: 'trip', weight: PRIO_W[input.budget.prio] || 1, match: m, detail: bf.why }); }
    if (input.days) { const [a, b] = p.durations.ideal; add({ id: 'duration', label: 'Trip length', field: 'duration', prio: input.daysPrio, src: 'trip', weight: (PRIO_W[input.daysPrio] || 1) * .6, match: input.days >= a && input.days <= b ? 1 : input.days >= p.durations.min && input.days <= p.durations.max ? .55 : .1 }); }
    input.extras.forEach(x => {
      if (x.kind === 'stays') add({ id: x.id, label: x.label, field: 'stays', prio: 'prefer', src: 'dna', weight: .4, match: p.stays.some(s => x.value.includes(s)) ? 1 : 0 });
      if (x.kind === 'nocar') add({ id: x.id, label: x.label, field: 'transport', prio: 'prefer', src: 'dna', weight: .5, match: p.transport.car ? 0 : 1 });
      if (x.kind === 'crowd') add({ id: x.id, label: x.label, field: 'crowd', prio: 'prefer', src: 'dna', weight: .5, match: 1 - p.atmosphere.busy / 100 });
    });
    input.refs.concat(dismissRefs(input)).forEach(ref => add({ id: 'ref:' + ref.id, label: ref.label, field: 'ref', value: ref.mode, from: ref.from, prio: 'prefer', src: 'disc', weight: ref.weight || .9, match: refMatch(p, ref, input) }));
    if (input.inferred) { const k = input.inferred.key; add({ id: 'inf:' + k, label: (DNA.labels[k] || k), field: input.inferred.a || 'interests', value: k, prio: 'prefer', src: 'inferred', weight: .35, match: input.inferred.a === 'environments' ? (p.environments.includes(k) ? 1 : 0) : strength(p, k) }); }
    // partial penalties for avoids that are present but not central (hard ones already filtered)
    input.items.filter(it => it.prio === 'avoid').forEach(it => { const s = strength(p, it.value); if (s >= .4 && s < .6) add({ id: it.id, label: it.label, field: 'avoid', prio: 'avoid', src: it.source === 'dna' ? 'dna' : 'trip', weight: .6, match: -s }); });
    const anchor = input.named.some(n => p.world ? n.toLowerCase() === p.name.toLowerCase() || n.toLowerCase() === p.country.toLowerCase() : new RegExp(p.name.split(' ')[0].replace(/[’']s$/, ''), 'i').test(n) || new RegExp('\\b' + p.country + '\\b', 'i').test(n) || (/tuscan/i.test(n) && p.id === 'tuscany') || (/sicil/i.test(n) && p.id === 'sicily') || (/amalfi/i.test(n) && p.id === 'amalfi') || (/dolomit/i.test(n) && p.id === 'dolomites'));
    // Discovery references ("like X", "cheaper than X") are additive nudges, not part of the averaged score: averaging would punish
    // every place whose match is merely good (below the running average) and quietly favour the place the reference came from.
    const core = comps.filter(c => c.src !== 'disc'), refs = comps.filter(c => c.src === 'disc');
    const wsum = core.reduce((a, c) => a + Math.abs(c.weight), 0) || 1, base = core.reduce((a, c) => a + c.contribution, 0) / wsum + .25 * refs.reduce((a, c) => a + c.contribution, 0);
    // naming a place is a separate bonus outside the normalised score, so it can never be outvoted by a perfect match elsewhere
    if (anchor) comps.push({ id: 'named', label: 'You named it', field: 'destinations', prio: 'must', src: 'trip', weight: 0, match: 1, contribution: 1 });
    return { comps, score: base + (anchor ? 1 : 0), anchor };
  }

  /* ---------- references: "like X", "cheaper than X", dismissal reasons ---------- */
  const simAtmos = (p, r) => { const a = p.atmosphere, b = r.atmosphere; return Math.max(0, 1 - ((Math.abs(a.pace - b.pace) + Math.abs(a.busy - b.busy) + Math.abs(a.social - b.social) + Math.abs(a.polish - b.polish)) / 400) * 2.2); };
  const clamp01 = x => Math.max(0, Math.min(1, x)), mid = x => (x.h[0] + x.h[1]) / 2;
  const nm = id => (PL.get(id) || {}).name || id;
  function refMatch(p, ref, input) {
    const r = ref.from ? PL.get(ref.from) : null; if (r && r.id === p.id) return null;   // the source never boosts itself
    switch (ref.mode) {
      case 'like': {
        const as = ref.aspects || [], parts = [];
        if (r && as.includes('atmosphere')) parts.push(simAtmos(p, r));
        if (r && as.includes('landscape')) { const A = new Set(p.environments), B = new Set(r.environments), u = new Set([...A, ...B]); parts.push([...A].filter(x => B.has(x)).length / u.size); }
        if (r && as.includes('architecture')) { const f = q => Math.max(strength(q, 'architecture'), strength(q, 'history') * .8); parts.push(Math.min(1, f(p) / Math.max(.5, f(r)))); }
        if (r && as.includes('experiences')) { const ks = Object.keys(r.interests).filter(k => r.interests[k] >= .7), den = ks.reduce((a, k) => a + r.interests[k], 0) || 1; parts.push(ks.reduce((a, k) => a + Math.min(p.interests[k] || 0, r.interests[k]), 0) / den); }
        if (ref.ints && ref.ints.length) parts.push(ref.ints.reduce((a, k) => a + strength(p, k), 0) / ref.ints.length);
        if (ref.envs && ref.envs.length) parts.push(ref.envs.filter(e => p.environments.includes(e)).length / ref.envs.length);
        return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null; }
      case 'cheaper': return r ? (p.cost.tier < r.cost.tier ? clamp01(.55 + .25 * (r.cost.tier - p.cost.tier)) : p.cost.tier === r.cost.tier ? .3 : 0) : 1 - (p.cost.tier - 1) / 3;
      case 'quieter': return r ? clamp01((r.atmosphere.busy - p.atmosphere.busy) / 40 + .35) : 1 - p.atmosphere.busy / 100;
      case 'nightlife': return r ? clamp01((strength(p, 'nightlife') - strength(r, 'nightlife')) / .5 + .3) : strength(p, 'nightlife');
      case 'slower': return r ? clamp01((r.atmosphere.pace - p.atmosphere.pace) / 40 + .3) : 1 - p.atmosphere.pace / 100;
      case 'closer': { if (!input.originRegion) return null; const h = p.transport.flights[input.originRegion]; if (!h) return null; if (!r) return clamp01(1 - mid(h) / 20); const rr = r.transport.flights[input.originRegion]; return clamp01((mid(rr) - mid(h)) / 6 + .3); }
      case 'vibe': return clamp01(1 - Math.abs((p.atmosphere.busy + p.atmosphere.social) / 2 - ref.target) / 60);
      case 'different': return r ? clamp01((1 - simAtmos(p, r)) * 1.8) : null;
    } return null;
  }
  const dismissRefs = input => input.dismissed.filter(d => ['expensive', 'atmosphere', 'far'].includes(d.reason)).map(d => ({ id: 'dis:' + d.id, mode: { expensive: 'cheaper', atmosphere: 'different', far: 'closer' }[d.reason], from: d.id, weight: .7, label: { expensive: 'Costs less than ' + nm(d.id), atmosphere: 'Different atmosphere from ' + nm(d.id), far: 'Closer than ' + nm(d.id) }[d.reason] }));

  /* ---------- 5. trade-offs from data + brief ---------- */
  function tradeoffs(p, input, cs, bf, chk) {
    const out = [];
    if (bf && (bf.fit === 'tight' || bf.fit === 'over')) out.push({ kind: 'cost', text: bf.why });
    else if (!input.budget && p.cost.tier >= 4) out.push({ kind: 'cost', text: 'One of the more expensive places here.' });
    chk.checks.filter(c => c.result === 'pass' && c.detail).forEach(c => out.push({ kind: 'requirement', text: c.detail }));
    if (input.month != null) { const crowd = p.crowd[input.month], t = p.climate.temp[input.month]; if (crowd >= 3) out.push({ kind: 'crowds', text: `${input.monthName} is peak season here.` }); if (p.climate.wet.includes(input.month + 1)) out.push({ kind: 'weather', text: `${input.monthName} is in the wetter part of the year.` }); if (t >= 5 && !input.items.some(i => i.field === 'climate' && i.value === 'tropical')) out.push({ kind: 'weather', text: `Very hot in ${input.monthName}.` }); }
    if (p.transport.car && input.dnaOn && input.extras.some(x => x.kind === 'nocar')) out.push({ kind: 'transport', text: 'Works best with a hire car, and you prefer not to drive.' });
    else if (p.transport.car) out.push({ kind: 'transport', text: 'Easiest with a hire car.' });
    if (cs.flights && cs.flights.h[1] >= 14) out.push({ kind: 'distance', text: `Long journey: about ${cs.flights.h[0]}–${cs.flights.h[1]} hours of flying.` });
    if (input.days && input.days < p.durations.ideal[0]) out.push({ kind: 'duration', text: `${input.days} days is short; ${p.durations.ideal[0]}–${p.durations.ideal[1]} suits it better.` });
    if (input.days && input.days > p.durations.ideal[1]) out.push({ kind: 'duration', text: `${input.days} days is long for ${p.name}; most people stay ${p.durations.ideal[0]}–${p.durations.ideal[1]}.` });
    if (!out.length && p.cons[0]) out.push({ kind: 'general', text: p.cons[0] });
    return out.slice(0, 3);
  }

  /* ---------- 4. explanation: only from components that contributed ---------- */
  function explain(p, input, comps, bf, anchor) {
    const pos = comps.filter(c => c.contribution > 0 && c.field !== 'avoid' && c.id !== 'duration').sort((a, b) => b.contribution - a.contribution);
    const trip = pos.filter(c => c.src === 'trip'), dna = pos.filter(c => c.src === 'dna');
    const ints = trip.filter(c => c.field === 'interests' && c.match >= .5), envs = trip.filter(c => (c.field === 'environments' || c.field === 'climate') && c.match >= .9), pace = trip.find(c => c.field === 'pace' && c.match >= .6);
    const parts = [];
    if (anchor) parts.push(`You asked about ${p.name}.`);
    if (ints.length) { const top = ints.slice(0, 3); parts.push(`${top.some(c => c.match >= .85) ? 'Particularly strong' : 'Strong'} on ${list(top.map(c => c.label.toLowerCase()))}${envs.length ? `, in a ${list(envs.slice(0, 2).map(c => c.label.toLowerCase()))} setting` : ''}.`); }
    else if (envs.length) parts.push(`A ${list(envs.slice(0, 2).map(c => c.label.toLowerCase()))} place, as you asked.`);
    if (pace) parts.push(`${p.atmosphere.pace <= 40 ? 'An unhurried' : p.atmosphere.pace >= 65 ? 'A fast-moving' : 'A balanced'} pace, which suits what you wanted.`);
    const b = comps.find(c => c.id === 'budget' && c.match >= .5); if (b && bf) parts.push(bf.fit === 'comfortable' ? 'Likely to fit your budget.' : 'Can fit your budget with simpler stays.');
    const disc = pos.filter(c => c.src === 'disc' && c.match >= .5);
    if (disc.length) { const by = {}; disc.forEach(c => { (by[c.from || '_'] = by[c.from || '_'] || []).push(c); }); Object.entries(by).slice(0, 2).forEach(([f, cs]) => parts.push(`${cs.slice(0, 2).map(c => c.label).join(' and ')}.`)); }
    const inf = pos.find(c => c.src === 'inferred' && c.match >= .6); if (inf) parts.push(`Fits a pattern in what you’ve saved: ${inf.label.toLowerCase()}.`);
    if (dna.length) parts.push(`Your Travel DNA adds ${list(dna.slice(0, 2).map(c => c.label.toLowerCase()))}.`);
    return { summary: parts.length ? parts.join(' ') : p.line, drivers: pos.slice(0, 5).map(c => ({ id: c.id, label: c.label, src: c.src, prio: c.prio, contribution: +c.contribution.toFixed(3) })) };
  }

  /* ---------- run ---------- */
  function run(input) {
    const results = PL.list.map((p, i) => {
      const cs = cost(p, input), chk = checkRequirements(p, input, cs), sp = scorePreferences(p, input, cs, chk.budget);
      const unresolved = chk.unknown.map(c => ({ id: c.id, label: c.label, why: c.detail }));
      if (input.budget && !cs.flights && chk.budget && chk.budget.fit !== 'unknown') unresolved.push({ id: 'flights', label: 'Flights', why: 'Add where you’re traveling from to include flights.' });
      if (cs.assumedNights) unresolved.push({ id: 'nights', label: 'Trip length', why: `Costs assume ${cs.nights} night${cs.nights > 1 ? 's' : ''}, the shortest sensible stay.` });
      const ex = explain(p, input, sp.comps, chk.budget, sp.anchor);
      return { id: p.id, i, place: p, status: chk.status, checks: chk.checks, failed: chk.failed, unresolved, comps: sp.comps, score: sp.score * (chk.status === 'uncertain' ? .92 : 1), cost: Object.assign({ fit: chk.budget ? chk.budget.fit : null, fitNote: chk.budget ? chk.budget.why : null }, cs),
        explanation: ex, tradeoffs: tradeoffs(p, input, cs, chk.budget, chk), matched: sp.comps.filter(c => c.contribution > 0).map(c => c.id), experiences: p.activities.filter(a => sp.comps.some(c => c.field === 'interests' && c.contribution > 0 && (ALIAS[c.value] || [c.value]).includes(a.i))).map(a => a.n), hasSignal: sp.comps.length > 0, source: { facts: 'curated', costs: 'estimate', verified: false } };
    });
    const dis = new Set(input.dismissed.map(d => d.id)), dismissed = results.filter(r => dis.has(r.id));
    const eligible = results.filter(r => r.status !== 'ineligible' && !dis.has(r.id)).sort((a, b) => b.score - a.score || a.i - b.i);
    eligible.forEach((r, k) => r.rank = k + 1);
    const setAside = results.filter(r => r.status === 'ineligible' && !dis.has(r.id)).sort((a, b) => b.score - a.score || a.i - b.i);
    const blockers = {}; setAside.forEach(r => r.failed.forEach(c => { blockers[c.label] = (blockers[c.label] || 0) + 1; }));
    return { input, eligible, setAside, dismissed, all: results, blockers: Object.entries(blockers).sort((a, b) => b[1] - a[1]).map(([label, n]) => ({ label, n })), unlisted: input.named.filter(n => !PL.list.some(p => p.world ? n.toLowerCase() === p.name.toLowerCase() || n.toLowerCase() === p.country.toLowerCase() : new RegExp(p.name.split(' ')[0].replace(/[’']s$/, ''), 'i').test(n) || new RegExp('\\b' + p.country + '\\b', 'i').test(n) || (/tuscan|sicil|amalfi|dolomit/i.test(n)))) };
  }

  /* ---------- 6. what changed and why ---------- */
  const snapshot = res => { const m = {}; res.eligible.forEach(r => { m[r.id] = { rank: r.rank, status: r.status, comps: Object.fromEntries(r.comps.map(c => [c.id, c.contribution])), labels: Object.fromEntries(r.comps.map(c => [c.id, c.label])) }; }); res.setAside.forEach(r => { m[r.id] = { rank: null, status: 'ineligible', why: r.failed[0] && r.failed[0].detail, check: r.failed[0] && r.failed[0].label, comps: {}, labels: {} }; }); return m; };
  const labelOf = i => i.id === 'budget' ? 'budget' : i.id === 'durationDays' ? 'trip length' : i.id === 'dates' ? 'dates' : i.id === 'travelers' ? 'travelers' : i.label.toLowerCase();
  function inputChanges(a, b) {
    if (!a) return []; const out = [], A = Object.fromEntries(a.items.map(i => [i.id, i])), B = Object.fromEntries(b.items.map(i => [i.id, i]));
    Object.keys(B).forEach(id => { if (!A[id]) out.push(`added ${labelOf(B[id])}`); else if (A[id].prio !== B[id].prio) out.push(`${labelOf(B[id])} is now ${B[id].prio === 'flexible' ? 'flexible' : B[id].prio === 'avoid' ? 'something to avoid' : 'a ' + B[id].prio.replace('prefer', 'preference').replace('must', 'must-have')}`); });
    Object.keys(A).forEach(id => { if (!B[id]) out.push(`removed ${labelOf(A[id])}`); });
    if (a.budget && b.budget && (a.budget.amount !== b.budget.amount)) out.push(`budget ${fmt(a.budget.amount)} to ${fmt(b.budget.amount)}`);
    if (!a.budget && b.budget) out.push(`budget ${fmt(b.budget.amount)}`); if (a.budget && !b.budget) out.push('budget removed');
    if (a.days !== b.days) out.push(b.days ? `${b.days} days` : 'length removed'); if (a.monthName !== b.monthName) out.push(b.monthName ? `travel in ${b.monthName}` : 'dates removed');
    if (a.origin !== b.origin) out.push(b.origin ? `leaving from ${b.origin}` : 'origin removed');
    const ra = new Set((a.refs || []).map(x => x.label)), rb = (b.refs || []).map(x => x.label); rb.filter(x => !ra.has(x)).forEach(x => out.push(x.charAt(0).toLowerCase() + x.slice(1))); [...ra].filter(x => !rb.includes(x)).forEach(x => out.push('removed: ' + x.toLowerCase()));
    if (a.dnaOn !== b.dnaOn) out.push(b.dnaOn ? 'Travel DNA is on' : 'Travel DNA is off for this trip');
    return out;
  }
  function diff(prevSnap, prevInput, res) {
    const cur = snapshot(res), moves = {};
    /* Why did it move? Use the component that moved the way the rank moved. If none did, the cause is the other places. */
    const why = (id, pv, nw) => {
      if (nw.status === 'ineligible') return nw.why || 'it no longer meets a requirement';
      const up = pv.rank != null && nw.rank != null && nw.rank < pv.rank, ids = new Set([...Object.keys(pv.comps || {}), ...Object.keys(nw.comps || {})]); let best = null, bd = 0;
      ids.forEach(c => { const d = (nw.comps[c] || 0) - (pv.comps[c] || 0); if ((up ? d > bd : d < bd)) { bd = d; best = c; } });
      if (best && Math.abs(bd) > .02) { const lab0 = (nw.labels[best] || pv.labels[best] || best), lab = lab0.charAt(0).toLowerCase() + lab0.slice(1); return up ? `${lab} counts for more now` : `${lab} counts for less now`; }
      const ahead = Object.keys(prevSnap).filter(o => o !== id && prevSnap[o].rank != null && prevSnap[o].rank < pv.rank && cur[o] && cur[o].status === 'ineligible').length;
      return up ? (ahead ? `${ahead} place${ahead > 1 ? 's' : ''} ahead of it no longer meet${ahead > 1 ? '' : 's'} a requirement` : 'others fit your brief less well now') : 'other places fit your brief better now';
    };
    if (prevSnap) Object.keys(cur).forEach(id => { const a = prevSnap[id], b = cur[id]; if (!a) return; if (a.rank !== b.rank || a.status !== b.status) moves[id] = { from: a.rank, to: b.rank, delta: a.rank && b.rank ? a.rank - b.rank : 0, out: !!(b.status === 'ineligible' && a.status !== 'ineligible'), back: !!(a.status === 'ineligible' && b.status !== 'ineligible'), why: why(id, a, b) }; });
    return { snap: cur, moves, changes: inputChanges(prevInput, res.input) };
  }

  DNA.recommend = { strength, inputFrom, run, check, checkRequirements, scorePreferences, tradeoffs, explain, diff, snapshot, cost, budgetFit };
})();
