/* UNDERSTANDING: careful rules for the parts of a sentence that must not be guessed:
   exact dates, currency, whose budget, where you leave from, food and access needs, and lengths we can't plan.
   Wraps DNA.interpret, so every caller gets the same reading. */
(function () {
  const M = 'january february march april may june july august september october november december'.split(' ');
  const MO = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const month = s => M.findIndex(m => m.startsWith(s.toLowerCase().slice(0, 3)));
  const iso = (y, m, d) => { const x = new Date(Date.UTC(y, m, d)); return x.getUTCMonth() === m && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null; };
  const yearFor = (m, d) => { const now = new Date(), y = now.getFullYear(); return new Date(y, m, d, 23, 59) < now ? y + 1 : y; };

  /* ---------- dates ---------- */
  function dates(text) {
    const t = ' ' + text.toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1') + ' ';
    let m, y = null, mo, d1 = null, d2 = null, m2 = null;
    if ((m = t.match(/\b(20\d\d)-(\d\d)-(\d\d)\b(?:\s*(?:to|until|-|–)\s*(20\d\d)-(\d\d)-(\d\d))?/))) {
      const start = iso(+m[1], +m[2] - 1, +m[3]); if (!start) return { problem: `${m[0].trim()} isn’t a real date.` };
      const end = m[4] ? iso(+m[4], +m[5] - 1, +m[6]) : null;
      return make(start, end, m[0].trim());
    }
    if ((m = t.match(new RegExp('\\b(\\d{1,2})\\s*(?:-|–|to|until)\\s*(\\d{1,2})\\s+' + MO + '\\b(?:,?\\s*(20\\d\\d))?')))) { d1 = +m[1]; d2 = +m[2]; mo = month(m[3]); y = m[4]; }
    else if ((m = t.match(new RegExp('\\b' + MO + '\\.?\\s+(\\d{1,2})(?!\\d)(?:\\s*(?:-|–|to|until)\\s*(?:' + MO + '\\.?\\s+)?(\\d{1,2})(?!\\d))?(?:,?\\s*(20\\d\\d))?')))) { mo = month(m[1]); d1 = +m[2]; m2 = m[3] ? month(m[3]) : null; d2 = m[4] ? +m[4] : null; y = m[5]; }
    else if ((m = t.match(new RegExp('\\b(\\d{1,2})\\s+(?:of\\s+)?' + MO + '\\b(?:,?\\s*(20\\d\\d))?')))) { d1 = +m[1]; mo = month(m[2]); y = m[3]; }
    else if ((m = t.match(new RegExp('\\b' + MO + '\\b,?\\s*(20\\d\\d)\\b')))) return { dates: { month: cap(M[month(m[1])]), year: +m[2], text: cap(M[month(m[1])]) + ' ' + m[2] } };
    else return {};
    y = y ? +y : yearFor(mo, d1);
    const start = iso(y, mo, d1); if (!start) return { problem: `${m[0].trim()} isn’t a real date.` };
    let end = null;
    if (d2) { const em = m2 != null ? m2 : mo; end = iso(em < mo ? y + 1 : y, em, d2); if (!end || end < start) return { problem: `I couldn’t read the dates “${m[0].trim()}”. Which day do you start and end?` }; }
    return make(start, end, m[0].trim());
  }
  function make(start, end, ev) {
    const s = new Date(start + 'T00:00:00Z'), mo = s.getUTCMonth(), y = s.getUTCFullYear();
    const fmt = iso => { const d = new Date(iso + 'T00:00:00Z'); return d.getUTCDate() + ' ' + cap(M[d.getUTCMonth()]).slice(0, 3); };
    const out = { dates: { month: cap(M[mo]), year: y, start, end, text: ev, label: (end ? fmt(start) + ' – ' + fmt(end) : fmt(start)) + ' ' + y } };
    if (end) out.days = Math.round((new Date(end) - new Date(start)) / 864e5) + 1;
    return out;
  }

  /* ---------- money ---------- */
  const CUR = [['CAD', /c\$|\bcad\b|canadian dollars?/i], ['AUD', /a\$|\baud\b|australian dollars?/i], ['NZD', /nz\$|\bnzd\b/i], ['EUR', /€|\beur\b|\beuros?\b/i], ['GBP', /£|\bgbp\b|\bpounds?( sterling)?\b|\bquid\b/i], ['INR', /₹|\binr\b|\brupees?\b/i], ['JPY', /¥|\bjpy\b|\byen\b/i], ['CHF', /\bchf\b|swiss francs?/i], ['MXN', /\bmxn\b|mexican pesos?/i], ['CNY', /\bcny\b|\brmb\b|\byuan\b/i], ['BRL', /r\$|\bbrl\b|\breais\b/i], ['USD', /\$|\busd\b|\bdollars?\b|\bbucks\b/i]];
  const SIGN = 'c\\$|a\\$|nz\\$|r\\$|[$€£₹¥]|\\b(?:usd|eur|gbp|cad|aud|nzd|inr|jpy|chf|mxn|cny|brl)\\b';
  const WORD = 'dollars?|bucks|euros?|pounds?|quid|rupees?|yen|yuan|pesos?|francs?|usd|eur|gbp|cad|aud|nzd|inr|jpy|chf|mxn|cny|brl';
  const AMT = '(\\d{1,3}(?:[,\\s]\\d{3})+|\\d+)(?:\\.\\d+)?(\\s?k\\b)?';
  function money(text) {
    const re = new RegExp('(?:(' + SIGN + ')\\s?' + AMT + ')|(?:' + AMT + '\\s?(?:(?:us|canadian|australian|swiss|mexican)\\s)?(' + WORD + ')\\b)', 'i');
    let m = text.match(re), amount, mark;
    if (m) { amount = parseFloat((m[2] || m[4]).replace(/[,\s]/g, '')) * ((m[3] || m[5]) ? 1000 : 1); mark = m[1] || m[0]; }
    else { m = text.match(new RegExp('\\b(?:budget(?: of| is)?|under|up to|around|about|spend)\\s+' + AMT + '(?!\\s?(?:days?|nights?|weeks?|people|of us|travell?ers|adults|km|miles))', 'i')); if (!m) return null; amount = parseFloat(m[1].replace(/[,\s]/g, '')) * (m[2] ? 1000 : 1); if (amount < 50) return null; mark = m[0]; }
    const near = text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30);
    const currency = (CUR.find(([, r]) => r.test(mark)) || CUR.find(([, r]) => r.test(m[0])) || ['USD'])[0];
    const per = /\b(per person|a person|per head|each|pp)\b/i.test(near) ? 'person' : /\b(in total|total|altogether|for all of us|for both of us|for the (family|group|two of us|couple)|between us|all in)\b/i.test(near) ? 'group' : null;
    const before = text.slice(Math.max(0, m.index - 28), m.index + 12);
    const flexibility = /(no more than|at most|max(imum)?|up to|under|limit|can'?t spend more|not more than|strict)/i.test(before) ? 'must' : /(around|about|roughly|approximately|~|ish)/i.test(before) ? 'prefer' : null;
    return { amount, currency, per, flexibility, ev: m[0].trim(), assumed: currency === 'USD' && !/\$|usd|dollar|bucks/i.test(m[0]) };
  }
  const format = (amount, currency) => { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 0 }).format(amount); } catch { return (currency || '') + ' ' + Math.round(amount); } };

  /* ---------- food and access needs ---------- */
  const NEEDS = [
    ['diet', 'vegan', 'Vegan food', /\bvegan\b/i], ['diet', 'vegetarian', 'Vegetarian food', /\b(vegetarian|veggie)\b|don'?t eat meat|no meat\b/i],
    ['diet', 'gluten', 'Gluten-free', /gluten|c(o)?eliac/i], ['diet', 'halal', 'Halal food', /\bhalal\b/i], ['diet', 'kosher', 'Kosher food', /\bkosher\b/i],
    ['diet', 'dairy', 'Dairy-free', /dairy[- ]?free|lactose/i], ['diet', 'nuts', 'Nut allergy', /(nut|peanut)s?[- ]?(allerg|free)|allergic to (pea)?nuts/i], ['diet', 'shellfish', 'Shellfish allergy', /shellfish[- ]?(allerg|free)|allergic to shellfish/i],
    ['access', 'wheelchair', 'Wheelchair access', /wheel\s?chair|step[- ]free|\baccessible\b|accessibility/i], ['access', 'mobility', 'Easy on the legs', /limited mobility|mobility (issues?|aid)|can'?t walk (far|much|a lot|long)|bad (knees?|hips?|back)|\b(cane|walker|crutches)\b|avoid (stairs|steps)|no stairs/i],
    ['access', 'stroller', 'Stroller friendly', /\b(stroller|pram|pushchair)\b/i], ['access', 'hearing', 'Hearing access', /\bdeaf\b|hard of hearing|hearing (loss|impair)/i], ['access', 'vision', 'Low-vision access', /\bblind\b|low vision|visually impaired/i]
  ];
  const parseNeeds = text => NEEDS.filter(n => n[3].test(text || '')).map(([kind, key, label]) => ({ kind, key, label }));
  function needsOf(t) {
    if (!t) return [];
    const have = parseNeeds(t.raw).concat((t.needsExtra || []).map(k => { const n = NEEDS.find(x => x[1] === k); return n && { kind: n[0], key: n[1], label: n[2] }; }).filter(Boolean));
    return have.filter((n, i) => have.findIndex(x => x.key === n.key) === i && !(t.needsOff || []).includes(n.key));
  }
  /* the sentence with needs taken out, so health details never leave this device */
  const withoutNeeds = text => NEEDS.reduce((s, n) => s.replace(new RegExp(n[3].source, 'gi'), ' '), String(text || '')).replace(/\b(i am|i'm|we are|we're|i use|i need|we need|my \w+ (is|uses|has))\b\s*(a|an)?\s*(?=[,.;]|$)/gi, '').replace(/\s+/g, ' ').trim();

  /* ---------- things we can't plan as asked ---------- */
  const MAX_DAYS = 30;
  function lengthProblem(text) {
    const m = String(text || '').match(/(-\s?)?\b(\d+)[\s-]*(day|night|week|month|year)s?\b/i); if (!m) return null;
    const days = +m[2] * ({ day: 1, night: 1, week: 7, month: 30, year: 365 }[m[3].toLowerCase()]);
    if (m[1] || days < 1) return 'A trip needs at least one day. How long would you like?';
    if (days > MAX_DAYS) return `I can plan up to ${MAX_DAYS} days at a time. How long should this part of the trip be?`;
    return null;
  }
  function problemsOf(t) {
    if (!t || !t.raw) return [];
    const out = [], len = !t.durationDays && lengthProblem(t.raw), d = dates(t.raw);
    if (len) out.push(len);
    if (d.problem) out.push(d.problem);
    if (d.days > MAX_DAYS) out.push(`Those dates span ${d.days} days. I can plan up to ${MAX_DAYS} at a time.`);
    const b = t.budget;
    if (b && b.amount != null && t.durationDays && b.currency === 'USD' && b.amount / (b.per === 'group' && t.travelers ? t.travelers : 1) / t.durationDays < 20) out.push('That budget is very low for this length. I’ll show the cheapest options, but they may still cost more.');
    return out;
  }

  /* ---------- wrap the interpreter ---------- */
  const LOWER = 'new york|los angeles|san francisco|chicago|boston|toronto|montreal|vancouver|washington|philadelphia|miami|atlanta|dallas|houston|denver|seattle|austin|portland|london|manchester|dublin|paris|berlin|madrid|rome|amsterdam|lisbon|vienna|zurich|brussels|copenhagen|stockholm|oslo|prague|warsaw|athens|tokyo|osaka|seoul|beijing|shanghai|hong kong|singapore|bangkok|delhi|mumbai|dubai|sydney|melbourne|auckland|mexico city|sao paulo|buenos aires|cairo|nairobi|lagos|karachi|lahore|nyc';
  const base = DNA.interpret;
  function interpret(text, ctx) {
    const r = base(text, ctx), P = r.patch; if (!r.text) return r;
    const drop = f => { r.signals = r.signals.filter(s => s.field !== f); };
    const add = (field, label, value, ev) => r.signals.push({ field, label, value, ev, source: 'written' });
    const d = dates(r.text);
    if (d.dates) { drop('dates'); P.dates = d.dates; add('dates', d.dates.label || d.dates.text, d.dates, d.dates.text); }
    if (d.days && d.days <= MAX_DAYS) { drop('duration'); P.durationDays = d.days; add('duration', d.days + ' days', d.days, d.dates.text); }
    if (lengthProblem(r.text) && !(d.days && d.days <= MAX_DAYS)) { drop('duration'); delete P.durationDays; }
    const b = money(r.text);
    if (b) { drop('budget'); P.budget = b; add('budget', format(b.amount, b.currency), b, b.ev); }
    const o = r.text.match(new RegExp('\\b(?:from|flying out of|leaving|departing(?: from)?|out of)\\s+(' + LOWER + ')\\b', 'i'));
    if (o) {
      const name = o[1].toLowerCase() === 'nyc' ? 'New York' : o[1].replace(/\b\w/g, c => c.toUpperCase());
      drop('origin'); P.origin = name; add('origin', 'From ' + name, name, o[0]);
      const mentions = (r.text.toLowerCase().match(new RegExp('\\b' + o[1].toLowerCase() + '\\b', 'g')) || []).length;
      if (mentions === 1) { P.destinations = (P.destinations || []).filter(x => x.name.toLowerCase() !== name.toLowerCase()); r.signals = r.signals.filter(s => !(s.field === 'destination' && String(s.value).toLowerCase() === name.toLowerCase())); if (r.destination && r.destination.name.toLowerCase() === name.toLowerCase()) r.destination = null; }
    }
    r.understood = r.understood || r.signals.length > 0;
    return r;
  }
  DNA.interpret = interpret;
  DNA.interpretAsync = null;
  DNA.understand = { dates, money, format, needsOf, parseNeeds, withoutNeeds, problemsOf, lengthProblem, MAX_DAYS };
})();
