/* STATE LAYER: what a trip needs to be, per destination: budget, pace, walking, getting around, open time, flexibility, priorities.
   Defaults are read from the trip the traveler described (budget, pace, "no walking" in Travel DNA); anything the traveler sets in the
   itinerary workspace is stored as an override beside it, and says so (src: 'you' | 'trip' | 'default').
   These are the traveler's constraints, not the itinerary. Changing one never edits the plan by itself: the plan is measured against them
   (DNA.tripview.fit) and the next steps respond to them.
   Stored under ta.plan.v1 through DNA.persist, per trip, per destination. Never writes to Travel DNA. */
(function () {
  const KEY = 'ta.plan.v1', subs = new Set();
  const PACE = ['slow', 'balanced', 'fast'], WALK = ['low', 'medium', 'high'], FREE = ['little', 'some', 'plenty'], FLEX = ['fixed', 'balanced', 'open'], MODES = ['walk', 'transit', 'taxi'];
  const OPTIONS = {
    pace: [['slow', 'Relaxed'], ['balanced', 'Balanced'], ['fast', 'Full']],
    walking: [['low', 'As little as possible'], ['medium', 'Some is fine'], ['high', 'Happy to walk']],
    freeTime: [['little', 'Packed'], ['some', 'Some'], ['plenty', 'Plenty']],
    flexibility: [['fixed', 'Keep it as it is'], ['balanced', 'Flexible things can move'], ['open', 'Open to bigger changes']]
  };
  /* the most walking between stops, per day, that each comfort level means in planning terms (minutes, approximate) */
  const WALK_MIN = { low: 30, medium: 60, high: 120 }, FREE_MIN = { little: 0, some: 90, plenty: 180 };
  const num = v => Number.isFinite(+v) && v !== null && v !== '' ? +v : null;
  const clean = raw => {
    const out = {}; if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.entries(raw).forEach(([tid, places]) => {
      if (!places || typeof places !== 'object') return; const o = {};
      Object.entries(places).forEach(([pid, rec]) => {
        const s = rec && rec.set; if (!s || typeof s !== 'object') return; const c = {};
        if (num(s.budget) !== null && +s.budget > 0 && +s.budget < 1e7) c.budget = Math.round(+s.budget);
        if (typeof s.strict === 'boolean') c.strict = s.strict;
        if (PACE.includes(s.pace)) c.pace = s.pace; if (WALK.includes(s.walking)) c.walking = s.walking;
        if (FREE.includes(s.freeTime)) c.freeTime = s.freeTime; if (FLEX.includes(s.flexibility)) c.flexibility = s.flexibility;
        if (Array.isArray(s.modes)) { const m = s.modes.filter(k => MODES.includes(k)); if (m.length) c.modes = [...new Set(m)]; }
        if (Array.isArray(s.priorities)) c.priorities = [...new Set(s.priorities.filter(k => typeof k === 'string' && k.length < 40))].slice(0, 6);
        if (Object.keys(c).length) o[pid] = { set: c };
      });
      if (Object.keys(o).length) out[tid] = o;
    });
    return out;
  };
  const all = () => clean(DNA.persist.read(KEY, {})), write = o => DNA.persist.write(KEY, o);
  const mine = (tid, pid) => ((all()[tid] || {})[pid] || {}).set || {};

  /* every constraint with its value and where the value came from */
  function get(tripId, placeId, P) {
    P = P || {}; const s = mine(tripId, placeId), src = (k, trip) => k in s ? 'you' : trip ? 'trip' : 'default';
    const b = P.budget && P.budget.amount && (P.budget.currency || 'USD') === 'USD' ? Math.round(+P.budget.amount) : null;
    const foreignBudget = !!(P.budget && P.budget.amount && (P.budget.currency || 'USD') !== 'USD');
    const paceT = P.pace === 'slow' ? 'slow' : P.pace === 'fast' ? 'fast' : null;
    const walkT = P.walkOk === false ? 'low' : null;
    const pace = s.pace || paceT || 'balanced', free = s.freeTime || (pace === 'slow' ? 'plenty' : pace === 'fast' ? 'little' : 'some');
    return {
      budget: { amount: 'budget' in s ? s.budget : b, strict: 'strict' in s ? s.strict : !!(P.budget && P.budget.flexibility === 'must'), src: src('budget', b), foreign: foreignBudget && !('budget' in s) },
      pace: { value: pace, src: src('pace', paceT) },
      walking: { value: s.walking || walkT || 'medium', src: src('walking', walkT) },
      modes: { value: s.modes || MODES.slice(), src: s.modes ? 'you' : 'default' },
      freeTime: { value: free, src: 'freeTime' in s ? 'you' : 'default' },
      flexibility: { value: s.flexibility || 'balanced', src: src('flexibility', null) },
      priorities: { value: s.priorities || (P.lenses || []).slice(0, 3).map(l => l.k), src: s.priorities ? 'you' : (P.lenses || []).length ? 'trip' : 'default' },
      days: P.days || null,
      changed: Object.keys(s)
    };
  }
  const C = {
    KEY, OPTIONS, WALK_MIN, FREE_MIN, MODES, get, clean,
    set(tripId, placeId, patch) {
      if (!tripId || !placeId || !patch) return null; const o = all(), t = o[tripId] || {}, rec = t[placeId] || { set: {} };
      const next = clean({ x: { y: { set: Object.assign({}, rec.set, patch) } } }).x; if (!next) return null;
      t[placeId] = next.y; o[tripId] = t; write(o); subs.forEach(f => f(tripId, placeId)); return next.y.set;
    },
    /* remove an override so the value goes back to what the trip said */
    /* the traveler's own settings as stored, and a way to put a saved copy back (history, undo) */
    raw: (tripId, placeId) => Object.assign({}, mine(tripId, placeId)),
    replace(tripId, placeId, set) { const o = all(); o[tripId] = o[tripId] || {}; o[tripId][placeId] = { set: set || {} }; const c = clean(o); write(c); subs.forEach(f => f(tripId, placeId)); },
    unset(tripId, placeId, key) {
      const o = all(), rec = (o[tripId] || {})[placeId]; if (!rec) return; delete rec.set[key]; if (!Object.keys(rec.set).length) delete o[tripId][placeId]; if (o[tripId] && !Object.keys(o[tripId]).length) delete o[tripId];
      write(o); subs.forEach(f => f(tripId, placeId));
    },
    clear(tripId, placeId) { const o = all(); if (o[tripId]) { delete o[tripId][placeId]; if (!Object.keys(o[tripId]).length) delete o[tripId]; } write(o); subs.forEach(f => f(tripId, placeId)); },
    drop(tripId) { const o = all(); delete o[tripId]; write(o); },
    reset() { DNA.persist.remove(KEY); subs.forEach(f => f(null, null)); },
    on: f => (subs.add(f), () => subs.delete(f))
  };
  DNA.constraints = C;
})();
