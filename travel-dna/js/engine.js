/* SERVICES LAYER: deterministic, clearly SIMULATED logic. Each function has a stable input/output shape so a server-side model
   can replace it later (no API keys ever live in the frontend). Nothing here touches the DOM. */
(function () {
  const C = DNA.catalog, S = DNA.store, slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const E = DNA.engine = { slug, SIMULATED: true };
  const intLabel = k => (C.interests.find(i => i.k === k) || {}).l || k;
  const band = v => v < 34 ? 0 : v < 67 ? 1 : 2;

  /* A photo reaction: kind = like | no | clear. Reactions are SIGNALS (status inferred), never permanent facts. */
  E.react = function (key, label, dim, kind, parent) {
    const cur = S.pref(key), prev = cur && cur.polarity === 'avoid' ? 'no' : cur ? 'like' : 'clear';
    if (kind === prev) kind = 'clear';
    if (kind === 'clear') { S.remove(key); S.signal(key, -.4, 'image'); if (parent && S.pref(parent)) S.set(parent, { weight: S.pref(parent).weight - .2 }, { type: 'image', evidence: 'removed ' + label }); return 'clear'; }
    S.signal(key, kind === 'like' ? .4 : -.3, 'image');
    S.set(key, { dimension: dim, label, weight: kind === 'like' ? (parent ? .5 : .4) : .3, polarity: kind === 'like' ? 'like' : 'avoid', status: 'inferred' }, { type: 'image', evidence: label });
    if (kind === 'like' && parent && !(cur && prev === 'like')) { const p = S.pref(parent); if (p) S.set(parent, { weight: p.weight + .2 }, { type: 'image', evidence: label }); }
    return kind;
  };

  /* Which interests do the user's photo reactions point toward? Used ONLY to order suggestions. Not saved. */
  E.suggestedInterests = function () {
    const sc = {};
    C.envs.forEach(env => env.kids.forEach(kid => { const p = S.pref('env.' + env.k + '.' + kid.k); if (p && p.polarity === 'like') Object.entries(kid.i).forEach(([i, w]) => sc[i] = (sc[i] || 0) + w); }));
    return sc;
  };

  E.interests = () => S.list('int.').filter(p => p.key.split('.').length === 2 && p.polarity === 'like').sort((a, b) => b.weight - a.weight);
  E.subs = k => S.list('int.' + k + '.');
  E.envs = () => S.list('env.').filter(p => p.key.split('.').length === 2 && p.polarity === 'like').sort((a, b) => b.weight - a.weight);
  E.scale = k => { const p = S.pref('style.' + k); return p ? p.value : null; };

  /* Interest ranking -> weights (1.0, .88, .76 ...). */
  E.rank = function (orderKeys) { orderKeys.forEach((k, i) => { const p = S.pref('int.' + k); if (p) S.set('int.' + k, { weight: Math.max(.3, 1 - i * .12) }, { type: 'edited', evidence: 'ranked #' + (i + 1) }); }); };

  E.exampleDay = function () {
    const pace = E.scale('pace'), st = E.scale('structure'), so = E.scale('social'), ni = S.pref('int.nightlife');
    const pd = C.scales[0].day[band(pace == null ? 50 : pace)], hint = E.interests()[0];
    const struct = st == null ? '' : st < 34 ? 'Nothing booked: follow what looks good.' : st > 66 ? 'Reservations made ahead.' : '';
    return [
      ['Morning', pd.m + (hint ? ' Leaning toward ' + intLabel(hint.key.split('.')[1]).toLowerCase() + '.' : '')],
      ['Afternoon', pd.a + (so != null && so > 66 ? ' Shared with other travelers.' : so != null && so < 34 ? ' On your own.' : '')],
      ['Evening', (ni && ni.polarity === 'like' ? 'Out late: ' + (S.list('int.nightlife.')[0] || { label: 'bars or live music' }).label.toLowerCase() + '.' : pd.e) + (struct ? ' ' + struct : '')]];
  };

  /* Text that explains what a scale position means. */
  E.scaleNote = function (sc, v) {
    if (sc.k === 'pace') return C.scales[0].day[band(v)].m;
    return sc.note[band(v)].t;
  };

  /* Description is assembled from existing records only. Each sentence lists the records it comes from. */
  E.describe = function () {
    const out = [], ints = E.interests(), envs = E.envs(), av = S.list('avoid.').concat(S.list('int.').concat(S.list('env.')).filter(p => p.polarity === 'avoid'));
    const names = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0];
    if (ints.length) { const t = ints.slice(0, 3); out.push({ text: 'Your trips centre on ' + names(t.map(p => p.label.toLowerCase())) + (t.length > 1 ? ', in that order of importance' : '') + '.', refs: t.map(p => p.key) }); }
    if (envs.length) out.push({ text: 'You are drawn to ' + names(envs.slice(0, 3).map(p => p.label.toLowerCase())) + (S.list('climate.').length ? ', in ' + names(S.list('climate.').filter(p => p.polarity === 'like').map(p => p.label.toLowerCase())) + ' weather' : '') + '.', refs: envs.slice(0, 3).map(p => p.key) });
    const bits = [], refs = [];
    const sc = k => { const v = E.scale(k); if (v != null) refs.push('style.' + k); return v; };
    const pace = sc('pace'), st = sc('structure'), cr = sc('crowd'), so = sc('social');
    if (pace != null) bits.push(pace < 34 ? 'an unhurried pace' : pace > 66 ? 'a full schedule' : 'a balanced pace');
    if (st != null) bits.push(st < 34 ? 'room to improvise' : st > 66 ? 'plans made ahead' : 'a few fixed points');
    if (so != null) bits.push(so < 34 ? 'time on your own' : so > 66 ? 'company and shared experiences' : 'a mix of solo and shared time');
    if (cr != null) bits.push(cr > 66 ? 'less-visited places' : cr < 34 ? 'the well-known sights' : 'a few classics plus quieter corners');
    if (bits.length) out.push({ text: 'You tend to prefer ' + names(bits) + '.', refs });
    const stays = S.list('stay.').filter(p => p.value === 1), moves = S.list('move.').filter(p => p.value === 1), sp = S.pref('spend.general');
    if (stays.length || moves.length || sp) { const parts = []; if (stays.length) parts.push('For places to stay you lean toward ' + names(stays.map(p => p.label.toLowerCase()))); if (moves.length) parts.push((stays.length ? 'and ' : 'You like ') + 'getting around by ' + names(moves.map(p => p.label.toLowerCase()))); let t = parts.join(' ').replace('and getting', ', and getting'); if (t) t += '.'; if (sp) t += (t ? ' ' : '') + 'You usually spend ' + C.spendBands[sp.value][0].toLowerCase() + ' a night (' + C.spendBands[sp.value][1].toLowerCase() + '). Each trip’s own budget is set separately.'; out.push({ text: t, refs: stays.concat(moves).map(p => p.key).concat(sp ? ['spend.general'] : []) }); }
    if (av.length) out.push({ text: 'You would rather avoid ' + names(av.slice(0, 4).map(p => p.label.toLowerCase())) + '.', refs: av.map(p => p.key) });
    if (S.get().requirements.length) out.push({ text: 'You told us about ' + S.get().requirements.length + (S.get().requirements.length > 1 ? ' requirements, which are' : ' requirement, which is') + ' treated as a must-have, not a preference.', refs: ['req'] });
    return out;
  };

  /* Preview: scores the SAMPLE destinations against the real profile. Returns reasons, never percentages. */
  E.recommend = function (n = 3) {
    const ints = E.interests(), envs = E.envs(), cl = S.list('climate.').filter(p => p.polarity === 'like').map(p => p.key.split('.')[1]);
    const avoids = S.list('avoid.').map(p => p.key.replace('avoid.', '')).concat(S.list('int.').filter(p => p.polarity === 'avoid').map(p => p.key.replace('int.', '')));
    const pace = E.scale('pace'), crowd = E.scale('crowd'), soc = E.scale('social');
    const stays = S.list('stay.').filter(p => p.value === 1).map(p => p.key.split('.')[1]);
    if (!S.has()) return C.dests.slice(0, n).map(d => ({ d, reasons: [], stay: null, sample: true }));
    return C.dests.map(d => {
      let sc = 0, reasons = [];
      ints.forEach(p => { const k = p.key.split('.')[1]; if (d.i.includes(k)) { sc += p.weight * 2; reasons.push(intLabel(k)); } });
      envs.forEach(p => { const k = p.key.split('.')[1]; if (d.env.includes(k)) { sc += p.weight * 1.5; reasons.push(p.label); } });
      if (cl.length) { if (d.clim.some(c => cl.includes(c))) { sc += .8; reasons.push(cl.find(c => d.clim.includes(c)) + ' climate'); } else sc -= .5; }
      if (pace != null) { const f = 1 - Math.abs(d.pace - pace) / 100; sc += f * 1.2 - .5; if (f > .8) reasons.push(pace < 34 ? 'slow pace' : pace > 66 ? 'high energy' : 'balanced pace'); }
      if (crowd != null) { const want = crowd; const f = 1 - Math.abs((100 - d.crowd) - want) / 100; sc += f * 1.2 - .5; if (f > .8 && want > 66) reasons.push('off the main path'); }
      if (soc != null) { const f = 1 - Math.abs(d.soc - soc) / 100; sc += f * .8 - .3; if (f > .85) reasons.push(soc > 66 ? 'social' : soc < 34 ? 'independent-friendly' : ''); }
      avoids.forEach(a => { if (a === 'nightlife' && d.i.includes('nightlife')) sc -= 1.5; if (a === 'touristy' && d.crowd < 35) sc -= 1.2; if (a === 'crowds' && d.crowd < 40) sc -= 1; });
      const stay = d.stays.find(s => stays.includes(s));
      if (stay) { sc += .6; reasons.push(C.stays.find(x => x[0] === stay)[1].toLowerCase()); }
      return { d, sc, reasons: [...new Set(reasons.filter(Boolean))].slice(0, 4), stay: stay || d.stays[0] };
    }).sort((a, b) => b.sc - a.sc).slice(0, n);
  };

  /* Clarity: what the system understands so far, and what it knows least about. */
  E.clarity = function () {
    const areas = [['where you like to go', S.list('env.').length + S.list('climate.').length], ['what you like to do', E.interests().length], ['how you like to travel', S.list('style.').length], ['how you stay and move', S.list('stay.').length + S.list('move.').length + (S.pref('spend.general') ? 1 : 0)]];
    const total = areas.reduce((a, b) => a + Math.min(b[1], 3), 0), weak = areas.filter(a => a[1] === 0).map(a => a[0]), known = areas.filter(a => a[1] > 0).map(a => a[0]);
    return { level: total / 12, text: !S.has() ? 'I know nothing about you yet. Everything you see is a general selection.' : (known.length ? 'I have a sense of ' + known.join(' and ') : '') + (weak.length ? (known.length ? '; ' : '') + 'I know least about ' + weak[0] + '.' : '. Tell me anything else in your own words.') };
  };

  /* ───────── Natural language (SIMULATED rule-based interpreter). Same output shape a live model would return. ───────── */
  const TOPICS = [
    [/(spend|explor\w*)[^.,;]*(neighbou?rhoods?)|neighbou?rhoods?/i, 'int.neighborhoods', 'Neighborhood exploration', 'int'],
    [/restaurants?|local food|street food|good food|\bfood\b|eating|cuisine/i, 'int.food', 'Local food', 'int'],
    [/go out at night|go out|nightlife|\bbars?\b|\bclubs?\b|late nights?/i, 'int.nightlife', 'Nightlife', 'int'],
    [/museums?|galler(y|ies)/i, 'int.art', 'Museums and galleries', 'int'],
    [/markets?/i, 'int.markets', 'Local markets', 'int'],
    [/beach(es)?|seaside|coast\w*/i, 'int.beaches', 'Beaches', 'int'],
    [/hik(e|ing)|trek\w*|outdoors?/i, 'int.outdoor', 'Outdoor activities', 'int'],
    [/architecture|buildings/i, 'int.architecture', 'Architecture', 'int'],
    [/\bhistory\b|historic\w*|ruins/i, 'int.history', 'History', 'int'],
    [/\bspa\b|wellness|yoga/i, 'int.wellness', 'Wellness', 'int'],
    [/relax\w*|do nothing|unwind/i, 'int.relaxation', 'Relaxation', 'int'],
    [/meet(ing)? (new )?people|social|make friends/i, 'int.social', 'Meeting new people', 'int'],
    [/photograph\w*/i, 'int.photography', 'Photography', 'int'],
    [/live music|concerts?|gigs?/i, 'int.music', 'Live music', 'int'],
    [/hidden gems?|off the beaten|lesser[- ]known/i, 'int.hidden', 'Hidden gems', 'int'],
    [/touristy|tourist traps?|tourist/i, 'avoid.touristy', 'Overly touristy places', 'avoid'],
    [/crowds?|crowded/i, 'avoid.crowds', 'Crowds', 'avoid'],
    [/(every|each)[^.]*(hour|minute)[^.]*(planned|scheduled)|too (much )?planned|rigid|schedules?|itinerar(y|ies)|\bplanned\b/i, 'avoid.fixed-schedule', 'Fully scheduled days', 'avoid'],
    [/early (mornings?|starts?)/i, 'avoid.early-starts', 'Early starts', 'avoid'],
    [/\bexpensive\b|pricey/i, 'avoid.expensive', 'Expensive options', 'avoid']
  ];
  const NEG = /\b(don'?t|do not|dont|not|no|never|dislike|hate|avoid|without|can'?t stand|rather not)\b|n't\b/i;
  E.interpret = function (text, ctx) {
    const clauses = text.split(/[.;!?\n]|,| but | although /i).map(s => s.trim()).filter(Boolean), out = [], seen = new Set();
    const scope = /next trip|this trip|this time|this summer|this winter|for (my|our) trip|this holiday/i.test(text) ? 'trip' : 'always';
    clauses.forEach(cl => {
      const neg = NEG.test(cl);
      TOPICS.forEach(([re, key, label, dim]) => { const m = cl.match(re); if (!m) return; const avoid = dim === 'avoid' || neg; const k = avoid && key.startsWith('int.') ? 'avoid.' + key.slice(4) : key; if (seen.has(k)) return; seen.add(k);
        out.push({ id: 'c' + out.length, key: k, label, dim: avoid ? 'avoid' : 'int', pol: avoid ? 'avoid' : 'like', ev: m[0], scope, w: .6 }); });
    });
    if (out.some(c => c.key === 'avoid.fixed-schedule') && !seen.has('style.structure')) out.push({ id: 'c' + out.length, key: 'style.structure', label: 'Flexible scheduling', dim: 'style', pol: 'like', ev: 'derived from “' + out.find(c => c.key === 'avoid.fixed-schedule').ev + '”', scope: 'always', w: .5, value: 20, derived: true });
    if (/\b(on my own|by myself|independent\w*|solo)\b/i.test(text)) out.push({ id: 'c' + out.length, key: 'style.social', label: 'Independent exploration', dim: 'style', pol: 'like', ev: text.match(/on my own|by myself|independent\w*|solo/i)[0], scope: 'always', w: .5, value: 20 });
    const clarify = out.some(c => c.key === 'int.nightlife' && c.pol === 'like') && out.some(c => c.key === 'int.relaxation' && c.pol === 'like') ? { q: 'You mentioned both nightlife and relaxing. Should nightlife count on every trip or only some?', key: 'int.nightlife' } : null;
    return { chips: out, clarify, unrecognized: out.length === 0, simulated: true };
  };
  E.commitChip = function (c) {
    if (c.dim === 'style') return S.set(c.key, { dimension: 'style', label: c.label, value: c.value, weight: c.w, scope: c.scope, status: 'confirmed' }, { type: 'written', evidence: c.ev });
    const ex = S.pref(c.key); S.set(c.key, { dimension: c.dim === 'avoid' ? 'avoid' : 'int', label: c.label, weight: Math.max(c.w, ex ? ex.weight : 0), polarity: c.pol, scope: c.scope, status: 'confirmed' }, { type: 'written', evidence: c.ev });
  };
})();
