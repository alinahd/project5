/* SERVICE: review intelligence. Reads reviews for one experience or property and says what they mean for one traveler.
   Pure functions of (reviews, lens, filters): no rendering. The only writes are the temporary filters (session) and a Travel DNA
   preference, and the second happens only when the traveler confirms it (answerKeep).
   MODEL   review {id, entity, who, date, stars, text, aspects:[{theme, s:+1|-1}]}   entity {id, kind, name, place, area, listing}
   SOURCES DNA.reviews.source = { entities(), reviews(id) }. The demonstration source (DNA.reviewData) is the default; a live
           reviews service replaces it by assigning DNA.reviews.source, nothing else changes.
   RULES   Every statement carries the ids of the reviews it comes from. Counts are shown, never invented percentages. A theme
           needs 3 mentions to be called consistent; fewer is reported as "few mentions". Opposing views are shown as disagreement.
           Reviews are personal experiences: safety and accessibility are never presented as guarantees.
   HONESTY All answers are composed by rules from the reviews that exist (simulated, not a live language model). */
(function () {
  const D = DNA.reviewData, X = DNA.exp, PL = DNA.places, I = DNA.intent;
  const THEMES = [
    { k: 'loc', label: 'Location', pos: 'a convenient location', neg: 'an inconvenient location' },
    { k: 'cln', label: 'Cleanliness', pos: 'cleanliness', neg: 'cleanliness problems' },
    { k: 'svc', label: 'Service', pos: 'helpful service', neg: 'service problems' },
    { k: 'val', label: 'Value for money', pos: 'good value', neg: 'poor value or unexpected costs' },
    { k: 'noi', label: 'Noise levels', pos: 'a quiet setting', neg: 'noise', ask: 'noise' },
    { k: 'saf', label: 'Safety', pos: 'feeling safe', neg: 'safety concerns', caveat: true },
    { k: 'acc', label: 'Accessibility', pos: 'easy access', neg: 'difficult access, stairs or slopes', caveat: true },
    { k: 'food', label: 'Food and dining', pos: 'good food', neg: 'disappointing food or limited options' },
    { k: 'fac', label: 'Facilities', pos: 'good facilities', neg: 'weak facilities' },
    { k: 'atm', label: 'Atmosphere', pos: 'a good atmosphere', neg: 'a flat or crowded atmosphere' },
    { k: 'trn', label: 'Transportation', pos: 'easy transport', neg: 'awkward transport' }
  ];
  const TH = Object.fromEntries(THEMES.map(t => [t.k, t]));
  const WHO = { solo: 'solo travelers', couple: 'couples', family: 'families', group: 'groups of friends', business: 'business travelers' };
  const WHO1 = { solo: 'solo traveler', couple: 'couple', family: 'family', group: 'group of friends', business: 'business traveler' };
  const MIN = 3, KEY = 'ta.rv.temp.v1', AS_OF = D.AS_OF;
  const monthsAgo = ym => { const [y, m] = ym.split('-').map(Number), [Y, M] = AS_OF.split('-').map(Number); return (Y - y) * 12 + (M - m); };

  /* ---------- sources: demonstration by default ---------- */
  const demo = {
    id: 'demonstration',
    entities() { return D.PROPS.map(p => ({ id: p.id, kind: 'stay', name: p.name, place: p.place, area: p.area, type: p.type, listing: p })); },
    reviews(id) {
      return (D.R[id] || []).map((r, i) => ({ id: id + '#' + (i + 1), entity: id, who: r[0], date: r[1], stars: r[2], text: r[3], aspects: r[4].split(' ').filter(Boolean).map(t => ({ theme: t.slice(0, -1), s: t.slice(-1) === '+' ? 1 : -1 })).filter(a => TH[a.theme]) }));
    }
  };
  const C = { source: demo };
  const cache = {};
  const revs = id => cache[id] || (cache[id] = C.source.reviews(id));
  function entity(id) {
    const p = D.PROPS.find(q => q.id === id); if (p) return { id, kind: 'stay', name: p.name, place: p.place, area: p.area, type: p.type, listing: p };
    const x = X.get(id); return x ? { id, kind: 'experience', name: x.name.split(/[:,]/)[0], place: x.place, area: x.area, type: x.type, listing: x } : null;
  }
  const propsIn = (place, area) => D.PROPS.filter(p => p.place === place && (!area || p.area === area));

  /* ---------- the traveler: who they are, what matters, and why we think so ---------- */
  const store = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const put = o => { try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };
  const BLANK = { who: 'all', recent: false, boost: [], concerns: false, theme: null };
  const temp = tid => Object.assign({}, BLANK, (store()[tid || '_'] || {}));
  function setTemp(tid, patch) { const o = store(); o[tid || '_'] = Object.assign(temp(tid), patch); put(o); subs.forEach(f => f(tid)); return temp(tid); }
  function resetTemp(tid) { const o = store(); delete o[tid || '_']; put(o); subs.forEach(f => f(tid)); }
  const subs = new Set();

  function lens(tripId) {
    const t = tripId ? I.all().find(q => q.id === tripId) : I.current(), L = { tripId: t ? t.id : null, party: null, weights: {}, why: {}, has: !!t, temp: temp(t ? t.id : null), keep: [] };
    THEMES.forEach(h => { L.weights[h.k] = 1; L.why[h.k] = []; });
    const add = (k, v, why, src) => { L.weights[k] += v; L.why[k].push({ text: why, src: src || 'trip' }); };
    if (t) {
      const P = DNA.personalize.profile(t), S = DNA.store;
      L.party = t.travelers === 1 ? 'solo' : t.party === 'family' ? 'family' : t.party === 'friends' || (t.travelers && t.travelers > 2) ? 'group' : t.travelers === 2 ? 'couple' : null;
      if (L.party === 'solo') { add('saf', 1.5, 'You’re traveling alone'); add('atm', 1, 'You’re traveling alone'); add('loc', 1, 'You’re traveling alone'); add('trn', .5, 'You’re traveling alone'); }
      if (L.party === 'family') { add('fac', 1.5, 'You’re traveling as a family'); add('cln', 1, 'You’re traveling as a family'); add('noi', 1, 'You’re traveling as a family'); add('acc', 1, 'You’re traveling as a family'); }
      if (L.party === 'couple') { add('atm', 1, 'You’re traveling as a couple'); add('svc', .5, 'You’re traveling as a couple'); }
      if (L.party === 'group') { add('val', 1, 'You’re traveling with friends'); add('atm', .5, 'You’re traveling with friends'); }
      if (t.budget && t.budget.amount) add('val', 1.5, 'You set a budget');
      if (P.quiet) add('noi', 2, 'You prefer somewhere quiet');
      if (P.social) add('atm', 1, 'You like a social atmosphere');
      if (P.walkOk === false) { add('acc', 2, 'You’d rather walk less'); add('trn', 1, 'You’d rather walk less'); }
      if (P.noCar) add('trn', 1.5, 'You’re getting around without a car');
      if ((P.weights.food || 0) >= .6) add('food', 1.5, 'Food is one of your interests');
      if (S && S.pref('spend.general')) { const v = +S.pref('spend.general').value; if (v >= 3) { add('svc', 1.5, 'Your Travel DNA leans to comfort', 'dna'); add('fac', 1, 'Your Travel DNA leans to comfort', 'dna'); add('cln', .5, 'Your Travel DNA leans to comfort', 'dna'); } else if (v <= 1) add('val', 1.5, 'Your Travel DNA leans to good value', 'dna'); }
    }
    if (DNA.store) DNA.store.list('rev.').forEach(p => { const k = p.key.split('.')[1]; if (TH[k]) { add(k, 2, 'Saved in your Travel DNA', 'dna'); L.keep.push(k); } });
    L.temp.boost.forEach(k => TH[k] && add(k, 3, 'You asked to prioritize this (this view only)', 'temp'));
    return L;
  }

  /* ---------- reading one entity's reviews ---------- */
  const who = L => (L.party ? L.party : null);
  function filtered(id, L) {
    const f = L.temp; let r = revs(id);
    if (f.who && f.who !== 'all') { const w = f.who === 'similar' ? L.party : f.who; if (w) r = r.filter(x => x.who === w); }
    if (f.recent) r = r.filter(x => monthsAgo(x.date) <= 12);
    return r;
  }
  function themeStats(rs) {
    const out = {};
    rs.forEach(r => r.aspects.forEach(a => { const o = out[a.theme] = out[a.theme] || { k: a.theme, pos: [], neg: [] }; (a.s > 0 ? o.pos : o.neg).push(r.id); }));
    Object.values(out).forEach(o => {
      o.n = o.pos.length + o.neg.length; const top = Math.max(o.pos.length, o.neg.length), minor = Math.min(o.pos.length, o.neg.length);
      o.lean = o.pos.length > o.neg.length ? 'pos' : o.neg.length > o.pos.length ? 'neg' : 'even';
      o.status = o.n < MIN ? 'few' : minor / o.n >= .25 ? 'mixed' : 'consistent';
      o.label = TH[o.k].label;
    });
    return out;
  }
  const take = (t, n) => { t = String(t); return t.length > n ? t.slice(0, t.lastIndexOf(' ', n)) + '…' : t; };
  const count = (n, one, many) => n + ' ' + (n === 1 ? one : many);

  function analyze(id, L) {
    L = L || lens(); const all = revs(id), rs = filtered(id, L), st = themeStats(rs), allSt = themeStats(all), e = entity(id);
    const reviewsById = Object.fromEntries(all.map(r => [r.id, r]));
    const avg = rs.length ? Math.round(rs.reduce((s, r) => s + r.stars, 0) / rs.length * 10) / 10 : null;
    const rank = o => L.weights[o.k] * 10 + o.n;
    const themes = Object.values(st).sort((a, b) => rank(b) - rank(a)).map(o => Object.assign(o, { weight: L.weights[o.k], why: L.why[o.k].map(w => w.text), boosted: L.weights[o.k] > 1.01 }));
    const missing = THEMES.filter(h => L.weights[h.k] > 1.01 && !st[h.k]).sort((a, b) => L.weights[b.k] - L.weights[a.k]).map(h => ({ k: h.k, label: h.label, why: L.why[h.k].map(w => w.text) }));
    /* suitability from who wrote the reviews */
    const suit = Object.keys(WHO).map(w => { const x = all.filter(r => r.who === w); return x.length ? { who: w, n: x.length, high: x.filter(r => r.stars >= 4).length, ids: x.map(r => r.id) } : null; }).filter(Boolean);
    /* statements: positives, concerns, trade-offs, disagreements */
    const ex = (o, s) => { const r = (s > 0 ? o.pos : o.neg).map(i => reviewsById[i]).sort((a, b) => b.date.localeCompare(a.date))[0]; return r ? { id: r.id, who: r.who, date: r.date, excerpt: take(r.text, 150) } : null; };
    const stmt = (o, sign) => { const ids = sign > 0 ? o.pos : o.neg, phrase = sign > 0 ? TH[o.k].pos : TH[o.k].neg, strength = o.status === 'consistent' ? (ids.length >= rs.length * .6 ? 'Most reviewers' : 'Several reviewers') : ids.length === 1 ? 'One reviewer' : 'Some reviewers';
      return { theme: o.k, label: o.label, text: `${strength} mention ${phrase}`, count: ids.length, of: o.n, mentions: o.n, ids, evidence: ex(o, sign), status: o.status, why: L.why[o.k].map(w => w.text), boosted: L.weights[o.k] > 1.01, caveat: !!TH[o.k].caveat }; };
    const positives = themes.filter(o => o.pos.length >= 2 && o.lean !== 'neg').slice(0, 4).map(o => stmt(o, 1));
    const concerns = themes.filter(o => o.neg.length >= 1 && o.lean !== 'pos').slice(0, 4).map(o => stmt(o, -1)).concat(themes.filter(o => o.lean === 'pos' && o.neg.length >= 1 && o.status === 'mixed').map(o => stmt(o, -1)).slice(0, 1));
    const disagree = themes.filter(o => o.status === 'mixed' && o.n >= MIN).map(o => ({ theme: o.k, label: o.label, text: `Reviewers disagree about ${TH[o.k].label.toLowerCase()}: ${o.pos.length} positive, ${o.neg.length} negative.`, pos: o.pos, neg: o.neg }));
    const pairs = {}; rs.forEach(r => { const ps = r.aspects.filter(a => a.s > 0), ns = r.aspects.filter(a => a.s < 0); ps.forEach(p => ns.forEach(n => { const k = p.theme + '|' + n.theme; (pairs[k] = pairs[k] || []).push(r.id); })); });
    const tradeoffs = Object.entries(pairs).filter(([, v]) => v.length >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 3).map(([k, v]) => { const [p, n] = k.split('|'); return { text: `${TH[p].label} comes with ${TH[n].label.toLowerCase()} trade-offs: ${TH[p].pos} and ${TH[n].neg} appear together in ${count(v.length, 'review', 'reviews')}.`, ids: v, themes: [p, n] }; });
    const rel = relevance(id, L, st, rs, suit, all);
    return { id, entity: e, n: rs.length, total: all.length, avg, themes, missing, suitability: suit, positives, concerns, disagree, tradeoffs, relevance: rel, filtered: rs.length !== all.length, thin: rs.length < MIN, reviews: ordered(rs, L), lens: L, summary: summary(e, rs, avg, rel, L) };
  }

  /* how well it lines up with what this traveler said, and why: counts and sentences, not scores */
  function relevance(id, L, st, rs, suit, all) {
    const prio = THEMES.filter(h => L.weights[h.k] > 1.01).sort((a, b) => L.weights[b.k] - L.weights[a.k]).slice(0, 4), items = [];
    prio.forEach(h => {
      const o = st[h.k], why = L.why[h.k].map(w => w.text), src = L.why[h.k].some(w => w.src === 'temp') ? 'temp' : L.why[h.k].some(w => w.src === 'dna') ? 'dna' : 'trip';
      if (!o || o.n < MIN) items.push({ tone: 'unknown', theme: h.k, text: `Not enough review evidence to assess your preference for ${h.label.toLowerCase()}.` + (o ? ` Only ${count(o.n, 'review mentions', 'reviews mention')} it.` : ''), why, ids: o ? o.pos.concat(o.neg) : [], src });
      else if (o.status === 'mixed') items.push({ tone: 'mixed', theme: h.k, text: `Reviews disagree about ${h.label.toLowerCase()}, which matters to you: ${o.pos.length} positive, ${o.neg.length} negative.`, why, ids: o.pos.concat(o.neg), src });
      else if (o.lean === 'pos') items.push({ tone: 'match', theme: h.k, text: `Matches your preference for ${h.label.toLowerCase()}: ${o.pos.length} of ${o.n} reviews that mention it are positive.`, why, ids: o.pos, src });
      else items.push({ tone: 'concern', theme: h.k, text: `Potential concern based on your preference for ${h.label.toLowerCase()}: ${o.neg.length} of ${o.n} reviews that mention it are negative.`, why, ids: o.neg, src });
    });
    if (L.party) { const s = suit.find(q => q.who === L.party); if (!s || s.n < 2) items.push({ tone: 'unknown', theme: 'suit', text: `Few reviews from ${WHO[L.party]} (${s ? s.n : 0}), so it is hard to say how it suits them.`, why: ['Your trip party'], ids: s ? s.ids : [], src: 'trip' }); else if (s.high / s.n >= .75) items.push({ tone: 'match', theme: 'suit', text: `Frequently rated well by ${WHO[L.party]}: ${s.high} of ${s.n} gave 4 or 5 stars.`, why: ['Your trip party'], ids: s.ids, src: 'trip' }); else items.push({ tone: 'mixed', theme: 'suit', text: `Ratings from ${WHO[L.party]} are mixed: ${s.high} of ${s.n} gave 4 or 5 stars.`, why: ['Your trip party'], ids: s.ids, src: 'trip' }); }
    const m = items.filter(i => i.tone === 'match').length, c = items.filter(i => i.tone === 'concern').length, mx = items.filter(i => i.tone === 'mixed').length;
    const label = !L.has ? 'General picture; add a trip to see how it fits you' : !items.length ? 'No stated preferences to compare yet' : rs.length < MIN ? 'Too few reviews to say yet' : c >= 2 || (c >= 1 && m === 0) ? 'Some concerns for your preferences' : m >= 2 && !c && !mx ? 'Strong match for your preferences' : m && (c || mx) ? 'Good match, with something to weigh' : m ? 'Matches what you asked for' : 'Not enough review evidence to assess your preferences';
    const tone = /Strong|Matches what/.test(label) ? 'match' : /concerns/.test(label) ? 'concern' : /Good match/.test(label) ? 'mixed' : 'unknown';
    return { label, tone, items, method: 'Worked out from the preferences listed beside each line. A line is a match or a concern only when at least 3 reviews mention that theme and at least 3 in 4 agree; otherwise it is reported as mixed or as not enough evidence. There is no overall score.' };
  }
  function ordered(rs, L) {
    const f = L.temp, sc = r => r.aspects.reduce((s, a) => s + (L.weights[a.theme] - .9) * (f.concerns ? (a.s < 0 ? 2 : 0) : 1), 0) + (L.party && r.who === L.party ? 1 : 0) + Math.max(0, 1 - monthsAgo(r.date) / 24);
    let x = rs.slice(); if (f.concerns) x = x.filter(r => r.aspects.some(a => a.s < 0)); return x.sort((a, b) => sc(b) - sc(a) || b.date.localeCompare(a.date));
  }
  function summary(e, rs, avg, rel, L) {
    if (!rs.length) return 'No reviews match these filters.';
    const hl = rel.items.filter(i => i.tone === 'match').map(i => TH[i.theme] ? TH[i.theme].label.toLowerCase() : 'its fit for ' + WHO[L.party]), cn = rel.items.filter(i => i.tone === 'concern').map(i => (TH[i.theme] || {}).label.toLowerCase());
    let s = `${count(rs.length, 'demonstration review', 'demonstration reviews')}, average ${avg} of 5. `;
    if (rs.length < MIN) return s + 'That is too few to draw a pattern; read them individually.';
    if (!L.has) return s + 'Add a trip and this reads against what you asked for.';
    s += hl.length ? `For you, reviews support ${hl.slice(0, 2).join(' and ')}.` : 'Reviews do not clearly support any of your top preferences.';
    if (cn.length) s += ` The main thing to weigh is ${cn[0]}.`;
    return s;
  }

  /* ---------- a short supported sentence for other parts of the product ---------- */
  function note(id, L) {
    L = L || lens(); const a = analyze(id, L), c = a.relevance.items.find(i => i.tone === 'concern'), m = a.relevance.items.find(i => i.tone === 'match');
    if (a.n < MIN) return null; const it = c || m; if (!it) return null;
    return { tone: it.tone, text: (c ? 'Concern for you: ' : 'Supported: ') + it.text.replace(/^Matches your preference for /, '').replace(/^Potential concern based on your preference for /, ''), ids: it.ids };
  }
  function teaser(id, L) {
    L = L || lens(); const a = analyze(id, L); if (!a.total) return { tone: 'unknown', text: 'No reviews yet', n: 0 };
    return { tone: a.relevance.tone, text: a.relevance.label, n: a.total, avg: a.avg };
  }

  /* ---------- ask the reviews ---------- */
  const STOP = new Set('is are the a an this that it of for to in on at and or with there any about do does what which how who be been was were can i my me you your have has near around from by as if not no'.split(' '));
  const INTENTS = [
    ['hidden', /hidden|fee|charge|extra cost|surprise|deposit|tax|upsell|overcharg/, null],
    ['complaints', /complain|negative|worst|problem|issue|downside|bad things|go wrong|disappoint|cons\b/, null],
    ['suit', /(suitable|good|ok|okay|right|fine|safe|work) for (a |an )?(solo|alone|couple|famil|kid|child|group|friend|first)|solo|alone|by myself|with (kids|children|my family)|families|first.?time|first visit/, null],
    ['noi', /quiet|noise|noisy|loud|sleep|peaceful|night/, 'noi'],
    ['saf', /safe|safety|danger|crime|pickpocket|scam|theft|unsafe/, 'saf'],
    ['acc', /accessib|wheelchair|stairs|step|mobility|stroller|pram|lift|elevator|cane|hill|steep/, 'acc'],
    ['val', /worth|price|value|expensive|cheap|cost|afford|money/, 'val'],
    ['food', /restaurant|eat|food|dinner|lunch|breakfast|cafe|café|drink|meal/, 'food'],
    ['cln', /clean|dirty|hygien|spotless|tidy/, 'cln'],
    ['svc', /service|staff|host|friendly|helpful|reception/, 'svc'],
    ['loc', /locat|central|close to|near|walking distance|walk to|neighborhood|neighbourhood|area/, 'loc'],
    ['trn', /transport|metro|train|bus|taxi|tram|ferry|get there|airport|parking/, 'trn'],
    ['atm', /atmosphere|vibe|feel|crowd|busy|touristy|romantic/, 'atm'],
    ['fac', /facilit|pool|gym|kitchen|wifi|wi-fi|air con|amenit|room/, 'fac']
  ];
  const ex1 = (r, tone) => ({ id: r.id, who: r.who, date: r.date, stars: r.stars, excerpt: take(r.text, 220), tone });
  function answer(id, question, L) {
    L = L || lens(); const q = String(question || '').toLowerCase().trim(), e = entity(id), all = revs(id), byId = Object.fromEntries(all.map(r => [r.id, r]));
    const base = { entity: id, question, source: 'rules over ' + all.length + ' demonstration reviews', simulated: true, evidence: [], conflicts: [], caveat: '' };
    if (!all.length) return Object.assign(base, { kind: 'insufficient', direct: `There are no reviews for ${e ? e.name : 'this'} yet, so there is nothing to answer from.` });
    if (!q) return Object.assign(base, { kind: 'insufficient', direct: 'Ask something about this place and I’ll look through its reviews.' });
    const hit = INTENTS.find(([, re]) => re.test(q)) || [], kind = hit[0], theme = hit[2];
    const pick = (arr, n) => arr.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, n);
    const conflictsFor = (lean, rs) => pick(rs.filter(r => r.aspects.some(a => a.theme === theme && a.s === -lean)), 2).map(r => ex1(r, lean > 0 ? 'neg' : 'pos'));
    const caveat = (theme && TH[theme].caveat) || kind === 'saf' || kind === 'acc' ? 'Reviews are individual experiences, not checks. They can’t guarantee safety or access, so confirm with the venue or host for anything you rely on.' : '';
    const spec = (q.match(/\b(pool|dogs?|pets?|parking|gym|spa|sauna|balcony|bathtub|kitchen|laundry|shuttle|airport|wheelchair|vegan|gluten|halal|kosher|allerg\w*|smok\w*|child\w*|crib|cot)\b/g) || []).filter(w => !/child|wheelchair/.test(w));
    if (spec.length && !all.some(r => spec.some(w => r.text.toLowerCase().includes(w.replace(/s$/, ''))))) return Object.assign(base, { kind: 'insufficient', direct: `No review mentions ${spec.slice(0, 2).join(' or ')}. The reviews can’t answer this and I won’t guess; the listing or the ${e && e.kind === 'stay' ? 'host' : 'venue'} is the place to check.` });
    if (!kind && /what do .*(say|think)|overall|in general|summar|tell me about|worth (it|the|visiting|booking)|good or bad|should i (go|book|stay|visit)/.test(q)) {
      const A = analyze(id, L), top = A.positives[0], con = A.concerns[0], ev = [top, con].filter(Boolean).map(i => Object.assign({}, ex1(byId[i.evidence.id], i === con ? 'neg' : 'pos')));
      return Object.assign(base, { kind: A.n >= MIN ? 'supported' : 'thin', direct: `${A.summary}${top ? ' Most praised: ' + top.label.toLowerCase() + ` (${top.count} of ${top.of}).` : ''}${con ? ' Most criticized: ' + con.label.toLowerCase() + ` (${con.count} of ${con.of}).` : ''} I don’t decide whether it is worth it for you; the reasons are under “For you”.`, evidence: ev, conflicts: [] });
    }
    if (kind === 'complaints') {
      const neg = all.filter(r => r.aspects.some(a => a.s < 0)), st = themeStats(all), negs = Object.values(st).filter(o => o.neg.length).sort((a, b) => b.neg.length - a.neg.length);
      if (!negs.length) return Object.assign(base, { kind: 'supported', direct: `None of the ${all.length} reviews raises a clear complaint.`, caveat });
      return Object.assign(base, { kind: negs[0].neg.length >= MIN ? 'supported' : 'thin', direct: `The most common complaint is ${TH[negs[0].k].neg} (${count(negs[0].neg.length, 'review', 'reviews')} of ${all.length})` + (negs[1] ? `, then ${TH[negs[1].k].neg} (${negs[1].neg.length}).` : '.') + (negs[0].neg.length < MIN ? ' That is too few to call a pattern.' : ''), evidence: pick(negs[0].neg.map(i => byId[i]), 3).map(r => ex1(r, 'neg')), themeRef: negs[0].k, list: negs.map(o => ({ theme: o.k, n: o.neg.length })), caveat });
    }
    if (kind === 'hidden') {
      const re = /fee|charge|extra|surprise|unexpected|deposit|jumped|expensive|not seen|add up|overpriced|pricey|pushy/, rs = all.filter(r => re.test(r.text.toLowerCase()) && r.aspects.some(a => a.theme === 'val' && a.s < 0) || /fee|charge|extra|deposit|unexpected|jumped/.test(r.text.toLowerCase()));
      if (!rs.length) return Object.assign(base, { kind: 'insufficient', direct: 'No review mentions hidden fees or surprise charges. That is not proof there are none; the reviews just don’t say.', evidence: [] });
      return Object.assign(base, { kind: 'thin', direct: `${count(rs.length, 'review mentions', 'reviews mention')} extra or unexpected costs${rs.length < MIN ? ' (too few to call a pattern)' : ''}. Check what is included before you book.`, evidence: pick(rs, 3).map(r => ex1(r, 'neg')) });
    }
    if (kind === 'suit') {
      const w = /solo|alone|by myself/.test(q) ? 'solo' : /famil|kid|child/.test(q) ? 'family' : /couple|romantic/.test(q) ? 'couple' : /group|friend/.test(q) ? 'group' : /first/.test(q) ? 'first' : L.party;
      if (w === 'first') { const rs = all.filter(r => /first/.test(r.text.toLowerCase())); return rs.length ? Object.assign(base, { kind: 'thin', direct: `${count(rs.length, 'review speaks', 'reviews speak')} to first visits.`, evidence: pick(rs, 3).map(r => ex1(r, 'pos')) }) : Object.assign(base, { kind: 'insufficient', direct: `No review is from someone saying it was their first visit, so the reviews can’t say. The overall average is ${Math.round(all.reduce((s, r) => s + r.stars, 0) / all.length * 10) / 10} of 5 from ${all.length} reviews.` }); }
      const rs = all.filter(r => r.who === w);
      if (!w) return Object.assign(base, { kind: 'insufficient', direct: 'Tell me who is traveling (alone, as a couple, a family or friends) and I’ll look at reviews from similar travelers.' });
      if (rs.length < 2) return Object.assign(base, { kind: 'insufficient', direct: rs.length ? `Only one review is from a ${WHO1[w]}, which is too little to say how it suits ${WHO[w]}.` : `None of the ${all.length} reviews is from a ${WHO1[w]}, so they can’t say how it suits ${WHO[w]}.`, evidence: rs.map(r => ex1(r, r.stars >= 4 ? 'pos' : 'neg')), caveat });
      const hi = rs.filter(r => r.stars >= 4), lo = rs.filter(r => r.stars <= 3), verdict = hi.length / rs.length >= .75 ? 'Reviews from' : hi.length / rs.length >= .5 ? 'Reviews from' : 'Reviews from';
      const lean = hi.length / rs.length >= .75 ? 'mostly positive' : hi.length / rs.length <= .34 ? 'mostly negative' : 'mixed';
      const cs = { pos: pick(hi, 2).map(r => ex1(r, 'pos')), neg: pick(lo, 2).map(r => ex1(r, 'neg')) };
      return Object.assign(base, { kind: lean === 'mixed' ? 'mixed' : 'supported', direct: `${verdict} ${WHO[w]} are ${lean}: ${hi.length} of ${rs.length} gave 4 or 5 stars.`, evidence: lean === 'mostly negative' ? cs.neg : cs.pos, conflicts: lean === 'mostly negative' ? cs.pos : cs.neg, caveat });
    }
    if (theme) {
      const rs = all.filter(r => r.aspects.some(a => a.theme === theme)); let sub = rs, tag = '';
      if (theme === 'noi' && /night|late|evening|sleep/.test(q)) { const n2 = rs.filter(r => /night|late|evening|\bam\b|sleep|early hours|midnight|weekend/.test(r.text.toLowerCase())); if (n2.length) { sub = n2; tag = ' at night'; } }
      const pos = sub.filter(r => r.aspects.some(a => a.theme === theme && a.s > 0)), neg = sub.filter(r => r.aspects.some(a => a.theme === theme && a.s < 0)), n = sub.length;
      const t = TH[theme];
      if (n === 0) return Object.assign(base, { kind: 'insufficient', direct: `No review speaks to ${t.label.toLowerCase()}${tag}. The reviews can’t answer this; try the venue or host directly.`, caveat });
      if (n < MIN) return Object.assign(base, { kind: 'thin', direct: `Only ${count(n, 'review mentions', 'reviews mention')} ${t.label.toLowerCase()}${tag}, too few to call a pattern: ${pos.length} positive, ${neg.length} negative.`, evidence: pick(sub, 3).map(r => ex1(r, r.aspects.find(a => a.theme === theme).s > 0 ? 'pos' : 'neg')), caveat });
      const lean = pos.length / n >= .75 ? 1 : neg.length / n >= .75 ? -1 : 0;
      const verb = theme === 'noi' ? (lean > 0 ? `Reviews mostly describe it as quiet${tag}` : lean < 0 ? `Reviews mostly report noise${tag}` : `Reviews disagree about noise${tag}`) : theme === 'val' ? (lean > 0 ? 'Reviews mostly say it is good value' : lean < 0 ? 'Reviews mostly say it is poor value or has extra costs' : 'Reviews disagree about the value') : lean > 0 ? `Reviews are mostly positive about ${t.label.toLowerCase()}` : lean < 0 ? `Reviews are mostly negative about ${t.label.toLowerCase()}` : `Reviews disagree about ${t.label.toLowerCase()}`;
      return Object.assign(base, { kind: lean ? 'supported' : 'mixed', direct: `${verb}: ${pos.length} positive and ${neg.length} negative among ${n} that mention it.`, evidence: pick(lean < 0 ? neg : pos.length ? pos : neg, 3).map(r => ex1(r, lean < 0 ? 'neg' : 'pos')), conflicts: lean === 0 ? pick(neg, 2).map(r => ex1(r, 'neg')) : conflictsFor(lean, sub), themeRef: theme, caveat });
    }
    /* anything else: look for the words themselves, and say so when nothing is there */
    const words = q.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP.has(w) && !/^reviews?$|^people$|^guests?$|^reviewers?$/.test(w) && !(e && e.name.toLowerCase().includes(w))), stem = w => w.replace(/(ing|ed|es|s)$/, ''), rs = all.filter(r => words.some(w => r.text.toLowerCase().includes(stem(w))));
    if (!rs.length) return Object.assign(base, { kind: 'insufficient', direct: `The reviews don’t mention ${words.length ? '“' + words.slice(0, 2).join(' ') + '”' : 'that'}. I won’t guess; the listing or the venue is the place to check.` });
    return Object.assign(base, { kind: 'thin', direct: `${count(rs.length, 'review mentions', 'reviews mention')} ${words.slice(0, 2).join(' ')}. These are the passages, not a conclusion.`, evidence: pick(rs, 3).map(r => ex1(r, r.stars >= 4 ? 'pos' : r.stars <= 2 ? 'neg' : 'mix')) });
  }

  /* what the traveler can keep: only on their confirmation */
  function keep(theme, yes) { if (!TH[theme] || !DNA.store) return; if (yes) DNA.store.set('rev.' + theme, { dimension: 'reviews', label: 'In reviews, ' + TH[theme].label.toLowerCase() + ' matters most', value: 1, weight: .6, polarity: 'like' }, { type: 'reviews', evidence: 'You asked to keep it after prioritizing it while reading reviews.' }); else DNA.store.remove('rev.' + theme); }
  const kept = theme => !!(DNA.store && DNA.store.pref('rev.' + theme));

  DNA.reviews = Object.assign(C, { THEMES, TH, WHO, WHO1, MIN, entity, propsIn, revs, lens, analyze, note, teaser, answer, temp, setTemp, resetTemp, keep, kept, on: f => (subs.add(f), () => subs.delete(f)), monthsAgo, AS_OF, reset() { try { sessionStorage.removeItem(KEY); } catch (e) {} Object.keys(cache).forEach(k => delete cache[k]); } });
})();
