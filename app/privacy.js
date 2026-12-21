/* PRIVACY: everything the AI receives passes through here first. */
(function () {
  const RULES = [
    ['password', /\b(password|passcode|pin)\b\s*(is|:|=)?\s*\S+/gi],
    ['key', /\b(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|[A-Za-z0-9_-]{32,})\b/g],
    ['email', /[^\s@<>]+@[^\s@<>]+\.[A-Za-z]{2,}/g],
    ['link', /\bhttps?:\/\/\S+|\bwww\.\S+/gi],
    ['ID number', /\b(passport|ssn|social security|national id|driver'?s? licen[cs]e)\b[^,.;]{0,12}?[A-Z0-9-]{5,}/gi],
    ['card or ID number', /\b(?:\d[ -]?){12,19}\b/g],
    ['phone', /(?<![\w$€£])\+?\d[\d ().-]{7,}\d(?![\d-])/g],
    ['address', /\b\d{1,5}\s+(?:[A-Za-z0-9.'-]+\s){0,4}(street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|apartment|apt)\b\.?/gi]
  ];
  const DATE = /^\s*20\d\d-\d\d-\d\d/;
  function scrub(text, max) {
    let out = String(text || '').slice(0, 2000); const removed = [];
    RULES.forEach(([kind, re]) => { out = out.replace(re, m => { if (kind === 'phone' && DATE.test(m)) return m; removed.push(kind); return '[removed]'; }); });
    const before = out; out = DNA.understand.withoutNeeds(out);
    if (before.replace(/\s+/g, ' ').trim() !== out) removed.push('health or diet note');
    return { text: out.slice(0, max || 500), removed: [...new Set(removed)] };
  }
  DNA.privacy = { scrub };
})();
