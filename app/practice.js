/* SIMULATION: a pretend clock, so the traveling experience can be tried before a real trip. Kept apart from DNA.live on purpose:
   when live services exist this file can be removed without touching anything else.
   It only moves the clock the product reads. It never invents weather, delays, closures or alerts. Everything that changes the plan
   still comes from something the traveler says or does. While it is on, the interface says "Practice time" and shows the pretend time. */
(function () {
  const KEY = 'ta.travelset.v1', rd = () => DNA.persist.read(KEY, {}, o => o && typeof o === 'object' && !Array.isArray(o));
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number), t = new Date(y, m - 1, d + n); return ymd(t); };
  const P = {
    active: () => !!rd().practice,
    get: () => rd().practice || null,
    /* the pretend now: set at a date and minute, then it runs forward with the real clock */
    now() { const p = rd().practice; if (!p) return null; const m = p.min + Math.floor((Date.now() - p.setAt) / 60000); return { date: addDays(p.date, Math.floor(m / 1440)), min: m % 1440, practice: true }; },
    set(date, min) { const o = rd(); o.practice = { date, min, setAt: Date.now() }; DNA.persist.write(KEY, o); },
    clear() { const o = rd(); delete o.practice; DNA.persist.write(KEY, o); }
  };
  DNA.practice = P;
})();
