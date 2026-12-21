/* STATE LAYER: a traveler's collection of experiences for one trip.
   One level per experience, in order of commitment:
     saved       "keep this in view"       (an idea, not part of the plan yet)
     interested  "I'd like to do this"     (part of the plan, can flex)
     must        "this is why I'm going"   (the plan is built around it)
     booked      "I've already booked it"  (the traveler's own statement: nothing here books or verifies anything)
   Stored per trip beside the discovery session; it never writes to Travel DNA. Choosing the same level again removes the pick. */
(function () {
  const KEY = 'ta.collection.v1', subs = new Set();
  const LEVELS = [
    { k: 'saved', label: 'Save', name: 'Saved', hint: 'Bookmarked for later.' },
    { k: 'interested', label: 'Add to itinerary', name: 'In itinerary', hint: 'Part of the plan.' },
    { k: 'must', label: 'Pin', name: 'Pinned', hint: 'A priority. The plan is built around it.' },
    { k: 'booked', label: 'Mark as booked', name: 'Booked', hint: 'Your own reservation, kept fixed.' }
  ];
  /* whatever is stored is cleaned on the way in: unknown levels, malformed slots and non-objects are dropped, never thrown */
  const clean = raw => {
    const out = {}; if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.entries(raw).forEach(([tid, rec]) => {
      if (!rec || typeof rec !== 'object') return; const r = { items: {} };
      Object.entries(rec.items && typeof rec.items === 'object' ? rec.items : {}).forEach(([id, it]) => {
        if (!it || !C_ORDER.includes(it.level)) return; const e = { level: it.level, at: +it.at || 0 };
        if (it.slot && Number.isFinite(+it.slot.day) && +it.slot.day >= 1) e.slot = { day: Math.round(+it.slot.day), start: /^\d\d:\d\d$/.test(it.slot.start || '') ? it.slot.start : null, kind: it.slot.kind === 'booked' ? 'booked' : 'pinned' };
        if (Number.isFinite(+it.dur) && +it.dur >= 15 && +it.dur <= 600) e.dur = Math.round(+it.dur / 15) * 15; r.items[id] = e;
      });
      if (rec.meta && typeof rec.meta === 'object') { r.meta = {}; Object.entries(rec.meta).forEach(([pid, m]) => { if (m && typeof m === 'object') r.meta[pid] = { base: typeof m.base === 'string' ? m.base : null, stayType: typeof m.stayType === 'string' ? m.stayType : null, startDow: Number.isInteger(m.startDow) && m.startDow >= 0 && m.startDow <= 6 ? m.startDow : null, draft: !!m.draft, pace: ['slow', 'balanced', 'fast'].includes(m.pace) ? m.pace : null, walk: m.walk === 'low' ? 'low' : null, days: Number.isInteger(m.days) && m.days >= 1 && m.days <= 30 ? m.days : null }; }); }
      out[tid] = r;
    });
    return out;
  };
  const C_ORDER = ['saved', 'interested', 'must', 'booked'];
  const all = () => clean(DNA.persist.read(KEY, {}));
  const write = o => DNA.persist.write(KEY, o);
  const C = {
    LEVELS, order: LEVELS.map(l => l.k), meta: k => LEVELS.find(l => l.k === k),
    items(tripId) { return (all()[tripId] || {}).items || {}; },
    level(tripId, id) { const r = C.items(tripId)[id]; return r ? r.level : null; },
    /* picking the level the experience already has removes it */
    set(tripId, id, level) {
      if (!tripId || !id) return null; const o = all(), rec = o[tripId] || { items: {} };
      if (!level || rec.items[id] && rec.items[id].level === level) delete rec.items[id]; else if (C.order.includes(level)) { const prev = rec.items[id], keep = prev && prev.slot && (level === 'booked') === (prev.slot.kind === 'booked'); rec.items[id] = { level, at: Date.now() }; if (keep) rec.items[id].slot = prev.slot; if (prev && prev.dur) rec.items[id].dur = prev.dur; }
      o[tripId] = rec; write(o); subs.forEach(f => f(tripId, id)); return rec.items[id] ? rec.items[id].level : null;
    },
    /* when: { day (1-based), start ('HH:MM' or null), kind: 'booked' | 'pinned' }. Booked slots are the traveler's own statement. */
    setSlot(tripId, id, slot) {
      const o = all(), rec = o[tripId]; if (!rec || !rec.items[id]) return null;
      if (!slot) delete rec.items[id].slot; else rec.items[id].slot = { day: Math.max(1, Math.round(slot.day)), start: slot.start || null, kind: rec.items[id].level === 'booked' ? 'booked' : 'pinned' };
      write(o); subs.forEach(f => f(tripId, id)); return rec.items[id].slot || null;
    },
    list(tripId, placeId) {
      return Object.entries(C.items(tripId)).map(([id, r]) => ({ id, level: r.level, at: r.at, slot: r.slot || null, dur: r.dur || null })).filter(r => !placeId || (DNA.exp.get(r.id) || {}).place === placeId)
        .sort((a, b) => C.order.indexOf(b.level) - C.order.indexOf(a.level) || a.at - b.at);
    },
    count(tripId, placeId) { return C.list(tripId, placeId).length; },
    /* planning choices that belong to the trip, per destination: the neighborhood to stay in and the style of stay */
    meta(tripId, placeId) { const m = ((all()[tripId] || {}).meta || {})[placeId]; return Object.assign({ base: null, stayType: null, startDow: null, draft: false, pace: null, walk: null, days: null }, m || {}); },
    setMeta(tripId, placeId, patch) { const o = all(), rec = o[tripId] || { items: {} }; rec.meta = rec.meta || {}; rec.meta[placeId] = Object.assign(C.meta(tripId, placeId), patch); o[tripId] = rec; write(o); subs.forEach(f => f(tripId, null)); return rec.meta[placeId]; },
    /* the traveler's change to how long an experience takes, in minutes (null returns it to the usual) */
    setDur(tripId, id, mins) { const o = all(), rec = o[tripId]; if (!rec || !rec.items[id]) return null; if (!mins) delete rec.items[id].dur; else rec.items[id].dur = Math.min(600, Math.max(15, Math.round(mins / 15) * 15)); write(o); subs.forEach(f => f(tripId, id)); return rec.items[id].dur || null; },
    /* replace everything the plan for one destination holds in one write: used by history, undo and accepted proposals */
    replace(tripId, placeId, entries, meta) {
      const o = all(), rec = o[tripId] || { items: {} };
      Object.keys(rec.items).forEach(id => { if ((DNA.exp.get(id) || {}).place === placeId) delete rec.items[id]; });
      (entries || []).forEach(e => { const r = { level: e.level, at: e.at || Date.now() }; if (e.slot) r.slot = e.slot; if (e.dur) r.dur = e.dur; rec.items[e.id] = r; });
      if (meta) { rec.meta = rec.meta || {}; rec.meta[placeId] = Object.assign(C.meta(tripId, placeId), meta); }
      o[tripId] = clean({ x: rec }).x || { items: {} }; write(o); subs.forEach(f => f(tripId, null)); return true;
    },
    drop(tripId) { const o = all(); delete o[tripId]; write(o); },
    saveFailed: () => DNA.persist.failed(),
    on: f => (subs.add(f), () => subs.delete(f)),
    reset() { DNA.persist.remove(KEY); subs.forEach(f => f(null, null)); },
    clean
  };
  DNA.collection = C;
})();
