/* STATE LAYER: one place that every store writes through, so a failed save is never silent.
   Everything lives in this browser's localStorage under versioned keys (ta.*.v1). Nothing is sent anywhere.
     write(key, value)  -> true | false. On failure (storage full, blocked, private mode) it records the error, and `failed()` turns true
                           until a later write succeeds; the interface shows a calm notice instead of pretending the picks were saved.
     read(key, fallback, check) -> parsed value, or the fallback if it is missing, unreadable or fails `check`. Never throws.
     on(fn)             -> fn({type:'error'|'ok'|'external', key}) for failed saves and for changes made in another tab.
     integrity()        -> a report: which stores parse, orphans (data for trips that no longer exist), unknown experience ids.
     prune()            -> removes orphans. Safe to call at any time: it only deletes data whose trip is gone.
   Stores: ta.trips.v1 (DNA.intent), ta.travelDNA.v1 (DNA.store), ta.disc.v1 (DNA.session), ta.handoff.v1 (DNA.handoff), ta.collection.v1 (DNA.collection), ta.plan.v1 (DNA.constraints: what the trip needs to be). */
(function () {
  const KEYS = ['ta.trips.v1', 'ta.travelDNA.v1', 'ta.disc.v1', 'ta.handoff.v1', 'ta.collection.v1', 'ta.plan.v1', 'ta.ver.v1', 'ta.travel.v1', 'ta.travelset.v1'], subs = new Set();
  let err = null;
  const emit = e => subs.forEach(f => { try { f(e); } catch (x) {} });
  const P = {
    KEYS,
    read(key, fallback, check) { try { const raw = localStorage.getItem(key); if (raw == null) return fallback; const v = JSON.parse(raw); return check && !check(v) ? fallback : v; } catch (e) { return fallback; } },
    write(key, value) {
      try { localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value)); if (err) { err = null; emit({ type: 'ok', key }); } return true; }
      catch (e) { err = { key, name: e && e.name || 'Error', at: Date.now() }; emit({ type: 'error', key, error: err }); return false; }
    },
    remove(key) { try { localStorage.removeItem(key); } catch (e) {} },
    failed: () => !!err, lastError: () => err, clearError() { err = null; },
    on: f => (subs.add(f), () => subs.delete(f)),
    /* the same user in another tab changed something: tell whoever is listening */
    _storage(e) { if (e && e.key && KEYS.includes(e.key)) emit({ type: 'external', key: e.key }); },
    integrity() {
      const out = { ok: true, stores: {}, orphans: { collection: 0, session: 0, handoff: 0, plan: 0 }, unknownExperiences: 0, slotsOutsideTrip: 0, bytes: 0 };
      KEYS.forEach(k => { let raw = null, ok = true; try { raw = localStorage.getItem(k); if (raw != null) JSON.parse(raw); } catch (e) { ok = false; out.ok = false; } out.stores[k] = { present: raw != null, ok, bytes: raw ? raw.length : 0 }; out.bytes += raw ? raw.length : 0; });
      const ids = new Set(DNA.intent ? DNA.intent.all().map(t => t.id) : []), col = P.read('ta.collection.v1', {}), ses = P.read('ta.disc.v1', {}), hand = P.read('ta.handoff.v1', {}), pln = P.read('ta.plan.v1', {});
      Object.keys(col).forEach(id => { if (!ids.has(id)) out.orphans.collection++; });
      Object.keys(ses).forEach(id => { if (!ids.has(id)) out.orphans.session++; });
      Object.keys(hand).forEach(id => { if (!ids.has(id)) out.orphans.handoff++; });
      Object.keys(pln).forEach(id => { if (!ids.has(id)) out.orphans.plan++; });
      Object.values(col).forEach(rec => Object.entries((rec && rec.items) || {}).forEach(([id]) => { if (DNA.exp && !DNA.exp.get(id)) out.unknownExperiences++; }));
      return out;
    },
    prune() {
      const ids = new Set(DNA.intent ? DNA.intent.all().map(t => t.id) : []), removed = { collection: 0, session: 0, handoff: 0, plan: 0, ver: 0, travel: 0 };
      [['ta.collection.v1', 'collection'], ['ta.disc.v1', 'session'], ['ta.handoff.v1', 'handoff'], ['ta.plan.v1', 'plan'], ['ta.ver.v1', 'ver'], ['ta.travel.v1', 'travel']].forEach(([k, n]) => {
        const o = P.read(k, null); if (!o || typeof o !== 'object') return; let ch = false;
        Object.keys(o).forEach(id => { if (!ids.has(id)) { delete o[id]; removed[n]++; ch = true; } }); if (ch) P.write(k, o);
      });
      return removed;
    }
  };
  addEventListener('storage', P._storage);
  DNA.persist = P;
})();
