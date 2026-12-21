/* STATE LAYER: the discovery session for a trip. Saved and dismissed destinations, why something was dismissed,
   preference suggestions inferred from behavior and their status, and the last ranking (for explaining changes).
   Lives beside tripIntent and is keyed by trip id; refinements that change the brief itself (references such as
   "like Lisbon, but cheaper") are stored ON the trip as `trip.refs`, so there is only one copy of the trip's intent. */
(function () {
  const KEY = 'ta.disc.v1', subs = new Set();
  const blank = () => ({ snap: null, input: null, saved: [], dismissed: [], rejected: [], inferred: null, view: 'editorial', selected: null, compare: [], ignored: [], explore: {}, history: [] });
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const write = o => DNA.persist.write(KEY, o);
  const S = {
    get(id) { return Object.assign(blank(), all()[id] || {}); },
    set(id, rec) { const o = all(); o[id] = rec; write(o); subs.forEach(f => f(id, rec)); return rec; },
    update(id, fn) { const r = S.get(id); fn(r); return S.set(id, r); },
    on: f => (subs.add(f), () => subs.delete(f)),
    save(id, pid) { return S.update(id, r => { if (!r.saved.includes(pid)) r.saved.push(pid); r.dismissed = r.dismissed.filter(d => d.id !== pid); }); },
    unsave(id, pid) { return S.update(id, r => { r.saved = r.saved.filter(x => x !== pid); }); },
    dismiss(id, pid, reason) { return S.update(id, r => { r.dismissed = r.dismissed.filter(d => d.id !== pid); r.dismissed.push({ id: pid, reason: reason || null, at: Date.now() }); r.saved = r.saved.filter(x => x !== pid); }); },
    setReason(id, pid, reason) { return S.update(id, r => { const d = r.dismissed.find(x => x.id === pid); if (d) d.reason = reason; }); },
    restore(id, pid) { return S.update(id, r => { r.dismissed = r.dismissed.filter(d => d.id !== pid); }); },
    log(id, text) { return S.update(id, r => { r.history.unshift({ at: Date.now(), text }); r.history = r.history.slice(0, 40); }); },
    drop(id) { const o = all(); delete o[id]; write(o); },
    reset() { try { localStorage.removeItem(KEY); } catch (e) {} }
  };
  DNA.session = S;
})();
