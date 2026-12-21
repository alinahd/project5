/* SERVICE: intent interpretation. SIMULATED (keyword and phrase rules). Contract: interpret(text, ctx) -> Interpretation.
   A live model can replace the body behind a server endpoint (no keys in the frontend) as long as it returns the same shape.
   It never invents: every signal carries the text it came from (`ev`). */
(function () {
  const W = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, a: 1, an: 1 };
  const num = s => /^\d+$/.test(s) ? +s : W[s.toLowerCase()];
  const MONTHS = 'january february march april may june july august september october november december'.split(' ');
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const NEG = /\b(don'?t|do not|dont|not|no|never|dislike|hate|avoid|without|can'?t stand|rather not|less|fewer)\b|n't\b/i;
  const PLACES = { // known destinations; `img` is a destination photo key where one exists
    lisbon: 'Lisbon', oaxaca: 'Oaxaca', kyoto: 'Kyoto', dolomites: 'The Dolomites', 'hoi an': 'Hoi An', amalfi: 'Amalfi Coast', 'mexico city': 'Mexico City', berlin: 'Berlin', tuscany: 'Tuscany', 'tuscan hill towns': 'Tuscan hill towns', tuscan: 'Tuscany', 'small towns in sicily': 'Sicily', ubud: 'Ubud', lofoten: 'Lofoten', sicily: 'Sicily',
    tokyo: 'Tokyo', paris: 'Paris', rome: 'Rome', barcelona: 'Barcelona', copenhagen: 'Copenhagen', london: 'London', 'new york': 'New York', porto: 'Porto', madrid: 'Madrid', athens: 'Athens', istanbul: 'Istanbul', bali: 'Bali', bangkok: 'Bangkok', seoul: 'Seoul', marrakech: 'Marrakech', amsterdam: 'Amsterdam', vienna: 'Vienna', prague: 'Prague', 'cape town': 'Cape Town', cancun: 'Cancún', tulum: 'Tulum', miami: 'Miami', 'puerto rico': 'Puerto Rico', japan: 'Japan', italy: 'Italy', portugal: 'Portugal', spain: 'Spain', greece: 'Greece', mexico: 'Mexico', thailand: 'Thailand', iceland: 'Iceland', norway: 'Norway', vietnam: 'Vietnam' };
  const DESTIMG = { lisbon: 'd-lisbon', oaxaca: 'd-oaxaca', kyoto: 'd-kyoto', dolomites: 'd-dolomites', 'hoi an': 'd-hoian', amalfi: 'd-amalfi', 'mexico city': 'd-cdmx', tuscany: 'd-tuscany', lofoten: 'd-lofoten', sicily: 'd-sicily', 'tuscan hill towns': 'd-tuscany', tuscan: 'd-tuscany', iceland: 'd-lofoten', norway: 'd-lofoten', portugal: 'd-lisbon', japan: 'd-kyoto', italy: 'd-amalfi', mexico: 'd-oaxaca', vietnam: 'd-hoian' };
  const REGIONS = { europe: 'Europe', asia: 'Asia', 'south america': 'South America', 'latin america': 'Latin America', 'central america': 'Central America', africa: 'Africa', caribbean: 'the Caribbean', 'southern europe': 'Southern Europe', scandinavia: 'Scandinavia', 'southeast asia': 'Southeast Asia' };
  // topic rules: [pattern, kind, value, label, theme]
  const TOPICS = [
    [/\bbeach(es)?\b|seaside|sandy|snorkel|swim/i, 'interest', 'beaches', 'Beaches', 'beach'],
    [/\bcoast(al)?\b|\bocean\b|\bsea\b|\bislands?\b/i, 'env', 'coastal', 'Coastal', 'beach'],
    [/nightlife|go(ing)? out (at night|late)|\bat night\b|\bbars?\b|\bclubs?\b|party|partying|late nights?|cocktails?/i, 'interest', 'nightlife', 'Nightlife', 'nightlife'],
    [/meet(ing)? (new )?(people|others|locals)|make friends|social\b|hostel|group/i, 'interest', 'social', 'Meeting people', 'social'],
    [/architecture|buildings?\b/i, 'interest', 'architecture', 'Architecture', 'architecture'],
    [/\bdesign\b/i, 'interest', 'design', 'Design', 'architecture'],
    [/\bart\b|museums?|galler(y|ies)/i, 'interest', 'art', 'Art', 'art'],
    [/\bfood\b|restaurants?|eat(ing)?\b|cuisine|street food|foodie|culinary/i, 'interest', 'food', 'Food', 'food'],
    [/history|historic|ruins|ancient|old town/i, 'interest', 'history', 'History', 'history'],
    [/\bhik(e|ing)\b|trek+ing|outdoors?|trails?/i, 'interest', 'outdoors', 'Outdoors', 'mountain'],
    [/mountains?|\balps\b|alpine|peaks?/i, 'env', 'mountains', 'Mountains', 'mountain'],
    [/countryside|rural|vineyards?|farm|hills/i, 'env', 'countryside', 'Countryside', 'countryside'],
    [/\bforests?\b|woods|jungle/i, 'env', 'forest', 'Forest', 'forest'],
    [/\bdesert\b|dunes/i, 'env', 'desert', 'Desert', 'quiet'],
    [/\bcity\b|cities|urban|downtown/i, 'env', 'city', 'City', 'city'],
    [/\bspa\b|wellness|yoga|retreat/i, 'interest', 'wellness', 'Wellness', 'wellness'],
    [/adventure|adrenaline|climb(ing)?|surf(ing)?|dive|diving|kayak/i, 'interest', 'adventure', 'Adventure', 'adventure'],
    [/photograph/i, 'interest', 'photography', 'Photography', 'mountain'],
    [/live music|concerts?|gigs|festival/i, 'interest', 'music', 'Live music', 'nightlife'],
    [/markets?\b/i, 'interest', 'markets', 'Markets', 'food'],
    [/shopping|boutiques?|vintage/i, 'interest', 'shopping', 'Shopping', 'city'],
    [/hidden gems?|off the beaten|lesser[- ]known|undiscovered|local feel/i, 'interest', 'hidden-gems', 'Hidden gems', 'quiet'],
    [/quiet|peaceful|calm|escape|unwind|relax(ing|ed)?|restful|serene|disconnect|do nothing|slow/i, 'mood', 'quiet', 'Quiet and relaxed', 'quiet'],
    [/tropical|palm|jungle/i, 'climate', 'tropical', 'Tropical', 'tropical'],
    [/\bwarm\b|\bhot\b|\bsunny\b|sunshine|heat|summer|escape the cold/i, 'climate', 'warm', 'Warm', null],
    [/\bcold\b|snow|snowy|ski|skiing|winter wonderland/i, 'climate', 'cold', 'Cold', 'mountain'],
    [/\bmild\b|\bspring\b|\bautumn\b|fall foliage/i, 'climate', 'mild', 'Mild weather', null]
  ];
  const AVOID = [[/touristy|tourist traps?|tourist/i, 'touristy', 'Touristy places'], [/crowds?|crowded|busy/i, 'crowds', 'Crowds'], [/expensive|pricey|overpriced/i, 'expensive', 'Expensive options'], [/early (mornings?|starts?)/i, 'early-starts', 'Early starts'], [/(every|each)[^.]*(hour|minute)[^.]*(planned|scheduled)|too (much )?planned|rigid|itinerar(y|ies)|schedules?|\bplanned\b/i, 'rigid-plans', 'Fully planned days'], [/long (flights?|travel|transfers?)|far from/i, 'long-travel', 'Long journeys']];

  function interpret(text, ctx) {
    text = (text || '').replace(/\s+/g, ' ').trim();
    const low = text.toLowerCase(), out = { text, simulated: true, signals: [], patch: {}, themes: [], destination: null, unresolved: [], understood: false };
    if (!text) return out;
    const push = (field, label, value, ev, extra) => out.signals.push(Object.assign({ field, label, value, ev, source: 'written' }, extra || {}));
    const clauses = text.split(/[.;!?]|,| but | although | though /i).map(s => s.trim()).filter(Boolean);
    const P = out.patch; P.environments = []; P.climate = []; P.interests = []; P.avoid = []; P.flexible = []; P.requirements = []; P.destinations = []; P.accommodation = []; P.transport = [];
    // duration
    let m;
    if ((m = low.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a|an)[\s-]*(day|night)s?\b/)) && num(m[1])) { P.durationDays = Math.min(60, Math.max(1, num(m[1]))); push('duration', P.durationDays + (P.durationDays === 1 ? ' day' : ' days'), P.durationDays, m[0]); }
    else if ((m = low.match(/\b(\d+|one|two|three|four|a)[\s-]*weeks?\b/)) && num(m[1])) { P.durationDays = Math.min(60, Math.max(1, num(m[1]) * 7)); push('duration', num(m[1]) === 1 ? '1 week' : num(m[1]) + ' weeks', P.durationDays, m[0]); }
    else if ((m = low.match(/\b(long weekend|extended weekend)\b/))) { P.durationDays = 3; push('duration', 'Long weekend', 3, m[0]); }
    else if ((m = low.match(/\bweekend\b/))) { P.durationDays = 2; push('duration', 'Weekend', 2, m[0]); }
    else if ((m = low.match(/\b(a|one) week\b/))) { P.durationDays = 7; push('duration', '1 week', 7, m[0]); }
    // dates
    if ((m = low.match(new RegExp('\\b(in|this|next|early|late|mid)?\\s*(' + MONTHS.join('|') + ')\\b')))) { P.dates = { month: cap(m[2]), text: m[0].trim() }; push('dates', cap(m[2]), P.dates, m[0].trim()); }
    else if ((m = low.match(/\b(this weekend|next weekend|next month|this summer|this winter|next week|christmas|new year'?s?|the holidays|spring break|thanksgiving)\b/))) { P.dates = { text: m[0] }; push('dates', cap(m[0]), P.dates, m[0]); }
    // budget
    const cur = /€/.test(text) ? 'EUR' : /£/.test(text) ? 'GBP' : 'USD';
    if ((m = text.match(/(?:[$€£]\s?|\b(?:usd|eur|gbp)\s?)(\d[\d,]*(?:\.\d+)?)\s?(k\b)?|(\d[\d,]*)\s?(?:dollars|bucks|euros|pounds|usd|eur)/i))) {
      let amt = parseFloat((m[1] || m[3]).replace(/,/g, '')); if (m[2]) amt *= 1000; amt = Math.min(1000000, Math.max(1, amt));
      const ctxw = low.slice(Math.max(0, low.indexOf(m[0].toLowerCase()) - 28), low.indexOf(m[0].toLowerCase()));
      const flex = /(no more than|at most|max(imum)?|up to|under|limit|can'?t spend more|not more than|strict)/.test(ctxw) ? 'must' : /(around|about|roughly|approximately|~|ish)/.test(ctxw) ? 'prefer' : null;
      P.budget = { amount: amt, currency: cur, flexibility: flex }; push('budget', (cur === 'USD' ? '$' : cur === 'EUR' ? '€' : '£') + amt.toLocaleString(), P.budget, m[0], { note: flex === 'must' ? 'Looks like a limit' : flex === 'prefer' ? 'Looks approximate' : null });
    } else if ((m = low.match(/\b(cheap|cheaper|budget|affordable|inexpensive|less expensive|low[- ]cost|on a budget)\b/))) { P.budget = { amount: null, currency: null, flexibility: null, tier: 'low' }; push('budget', 'Keeping costs low', P.budget, m[0]); }
    else if ((m = low.match(/\b(luxur(y|ious)|splurge|treat myself|high[- ]end|indulgent)\b/))) { P.budget = { amount: null, currency: null, flexibility: null, tier: 'high' }; push('budget', 'Happy to spend more', P.budget, m[0]); }
    // travelers
    if ((m = low.match(/\b(alone|solo|by myself|on my own|just me|myself)\b/))) { P.travelers = 1; P.party = 'solo'; push('travelers', 'Traveling alone', 1, m[0]); }
    else if ((m = low.match(/\b(my (partner|wife|husband|girlfriend|boyfriend|fianc[eé]e?|spouse)|with (my )?(partner|wife|husband|girlfriend|boyfriend)|couple|honeymoon|romantic|for two|the two of us)\b/))) { P.travelers = 2; P.party = 'couple'; push('travelers', 'Two travelers', 2, m[0]); }
    else if ((m = low.match(/\b(family|kids|children|toddler|baby)\b/))) { P.party = 'family'; push('travelers', 'Family trip', null, m[0], { open: true }); out.unresolved.push('travelers'); }
    else if ((m = low.match(/\b(\d+|three|four|five|six|seven|eight)\s*(of us|people|friends|adults|travell?ers)\b/)) && num(m[1])) { P.travelers = Math.min(20, Math.max(1, num(m[1]))); P.party = 'group'; push('travelers', P.travelers + ' travelers', P.travelers, m[0]); }
    else if ((m = low.match(/\b(with )?(my )?(friends|group|buddies|crew)\b/))) { P.party = 'friends'; push('travelers', 'With friends', null, m[0], { open: true }); out.unresolved.push('travelers'); }
    // origin / reference
    if ((m = text.match(/\b(?:different|far|away|escape|break) from ([A-Z][A-Za-z.]+(?: [A-Z][A-Za-z.]+)?)/)) || (m = text.match(/\bfrom ([A-Z][A-Za-z.]+(?: [A-Z][A-Za-z.]+)?)\b/))) { m[1] = m[1].replace(/\.$/, ''); P.origin = m[1]; push('origin', 'From ' + m[1], m[1], m[0]); if (/different|unlike|away|escape/i.test(m[0])) P.contrastWithOrigin = true; }
    // destinations
    const found = [];
    Object.keys(PLACES).sort((a, b) => b.length - a.length).forEach(k => { const r = new RegExp('\\b' + k.replace(/ /g, '\\s') + '\\b', 'i'); const mm = text.match(r); if (mm && !(P.origin && PLACES[k].toLowerCase() === P.origin.toLowerCase()) && !found.some(f => f.k !== k && f.name.toLowerCase().includes(k))) found.push({ k, name: PLACES[k], ev: mm[0] }); });
    Object.keys(REGIONS).sort((a, b) => b.length - a.length).forEach(k => { const mm = low.match(new RegExp('\\b' + k + '\\b')); if (mm) found.push({ k, name: REGIONS[k], ev: mm[0], region: true }); });
    const ruledOut = f => clauses.some(cl => { const i = cl.toLowerCase().indexOf(f.ev.toLowerCase()); return i >= 0 && /\b(not|no|never|avoid|except|anywhere but|don'?t want)\b[^,]{0,18}$/i.test(cl.slice(0, i)); });
    found.filter(ruledOut).forEach(f => { const key = 'place:' + f.name; if (P.avoid.some(a => a.key === key)) return; P.avoid.push({ key, label: f.name }); push('avoid', f.name, key, f.ev, { avoid: true }); });
    const seen = new Set(); found.filter(f => !ruledOut(f)).forEach(f => { if (seen.has(f.name)) return; seen.add(f.name); P.destinations.push({ name: f.name, region: !!f.region }); push('destination', (f.region ? 'Somewhere in ' : '') + f.name, f.name, f.ev); });
    const known = found.find(f => !f.region && DESTIMG[f.k] && !ruledOut(f)) || found.find(f => !f.region && !ruledOut(f));
    if (known) out.destination = { name: known.name, img: DESTIMG[known.k] || null };
    // topics (with per-clause negation)
    const themeScore = {}, addTheme = (t, w) => { if (t) themeScore[t] = (themeScore[t] || 0) + w; };
    clauses.forEach((cl, ci) => {
      const negAt = mm => { if (/\bless (expensive|crowded|touristy)\b/i.test(cl)) return false; const before = cl.slice(0, mm.index); const last = re => { let at = -1, x; const g = new RegExp(re.source, 'gi'); while ((x = g.exec(before))) at = x.index; return at; }; const no = last(NEG), yes = last(/\b(love|loves|like|likes|want|wants|enjoy|lots of|plenty of|great|good|but|yes to|interested in|into)\b/); if (no >= 0 && no >= yes) return true; return /^\w*\s*(are|is)?\s*(not (my|for)|aren'?t|isn'?t)/i.test(cl.slice(mm.index + mm[0].length)); };
      const w = 1 + ci * .15;
      AVOID.forEach(([re, key, label]) => { const mm = cl.match(re); if (mm && (negAt(mm) || key === 'touristy' || key === 'crowds') && !P.avoid.some(a => a.key === key)) { P.avoid.push({ key, label }); push('avoid', label, key, mm[0], { avoid: true }); } });
      TOPICS.forEach(([re, kind, val, label, theme]) => {
        const mm = cl.match(re); if (!mm) return;
        if (negAt(mm) && kind !== 'climate') { // negated topic -> avoid
          if (!P.avoid.some(a => a.key === val)) { P.avoid.push({ key: val, label }); push('avoid', label, val, mm[0], { avoid: true }); } themeScore[theme] = (themeScore[theme] || 0) - 5; return; }
        if (kind === 'interest' && !P.interests.includes(val)) { P.interests.push(val); push('interest', label, val, mm[0]); addTheme(theme, w); }
        if (kind === 'env' && !P.environments.includes(val)) { P.environments.push(val); push('environment', label, val, mm[0]); addTheme(theme, w); }
        if (kind === 'climate' && !P.climate.includes(val)) { P.climate.push(val); push('climate', label, val, mm[0]); addTheme(theme, w * .7); }
        if (kind === 'mood' && !P.pace) { P.pace = 'slow'; push('pace', label, 'slow', mm[0]); addTheme('quiet', w * 1.2); }
      });
    });
    if (/\b(packed|busy schedule|see (it )?all|as much as possible|action[- ]packed)\b/i.test(text) && !P.pace) { P.pace = 'fast'; push('pace', 'Full days', 'fast', 'packed'); }
    // warm + coast/beach resolves to sun imagery; warm alone also suggests sun
    if (P.climate.includes('warm')) { addTheme(P.environments.includes('city') && !P.environments.includes('coastal') ? 'city' : 'beach', .8); }
    // flexible language
    if ((m = low.match(/\b(flexible|open to|don'?t mind|either way|not fussed|whatever works)\b[^,.]*/))) { P.flexible.push(m[0].trim()); push('flexible', 'Flexible: ' + m[0].trim(), m[0], m[0]); }
    // intent type
    let type = null;
    if (/\b(loved|enjoyed|miss(ed)?|adored)\b/i.test(text) && /\b(trip|time|holiday|vacation)\b/i.test(text) && /\b(similar|like|same|atmosphere|vibe|feel)\b/i.test(text)) type = 'similar-to';
    else if (/\bmy (upcoming|current|existing|next|planned)\b|\bmy (lisbon|[a-z]+) trip\b/i.test(text) && /\b(trip|itinerary|plan)\b/i.test(text) && found.length) type = 'existing-trip';
    else if (known && !/\b(like|similar to|different from|instead of)\b/i.test(text)) type = 'known-destination';
    else if (P.destinations.length && P.destinations.every(d => d.region)) type = 'discover';
    else if (P.interests.length || P.environments.length || P.climate.length || P.durationDays || P.budget || P.pace) type = (P.durationDays || P.budget || P.dates) ? 'discover' : 'inspiration';
    if (/\b(need to get away|get away)\b/i.test(text) && !type) type = 'discover';
    if (type) { P.intentType = type; }
    if (known && type === 'similar-to') { P.destinations = P.destinations.filter(d => d.name !== known.name); out.signals = out.signals.filter(x => !(x.field === 'destination' && x.value === known.name)); out.destination = (DESTIMG[known.k] ? { name: known.name, img: DESTIMG[known.k] } : null); P.reference = known.name; push('reference', 'Like ' + known.name, known.name, known.name); }
    // things worth asking later (Stage C will turn these into questions)
    if (type && type !== 'known-destination' && !P.durationDays) out.unresolved.push('duration');
    if (type === 'discover' && !P.budget) out.unresolved.push('budget');
    if (type === 'discover' && P.travelers == null && !out.unresolved.includes('travelers')) out.unresolved.push('travelers');
    if (type === 'discover' && !P.dates) out.unresolved.push('dates');
    P.unresolved = out.unresolved.slice();
    // themes
    out.themes = Object.entries(themeScore).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ k, w: +v.toFixed(2) }));
    out.understood = out.signals.length > 0 || !!type;
    return out;
  }
  // label and theme lookups shared with the editing layer
  DNA.labels = { 'secluded-beaches': 'Secluded beaches', 'lively-beaches': 'Lively beaches', 'resort-beaches': 'Resort beaches' };
  DNA.valueTheme = { 'secluded-beaches': 'beach', 'lively-beaches': 'social', 'resort-beaches': 'wellness' };
  DNA.kindOf = {};
  TOPICS.forEach(([re, kind, val, label, theme]) => { DNA.labels[val] = label; if (theme) DNA.valueTheme[val] = theme; DNA.kindOf[val] = kind === 'interest' ? 'interests' : kind === 'env' ? 'environments' : kind === 'climate' ? 'climate' : null; });
  AVOID.forEach(([re, key, label]) => { DNA.labels['avoid:' + key] = label; });
  DNA.interpret = interpret;

})();
