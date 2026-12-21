/* STATE LAYER: tripIntent, the structured description of the trip the user is imagining.
   Shared across the whole product (home, discovery, itinerary). Separate from Travel DNA (long-term) by design.
   Each field records where its value came from, so the interface can show and the user can correct it. */
(function () {
  const KEY = 'ta.trips.v1', subs = new Set(), now = () => new Date().toISOString();
  const load = () => { try { const r = JSON.parse(localStorage.getItem(KEY)); return r && r.v === 1 ? r : { v: 1, current: null, saved: [] }; } catch (e) { return { v: 1, current: null, saved: [] }; } };
  let S = load();
  const save = () => DNA.persist.write(KEY, S);
  const emit = () => { save(); subs.forEach(f => f(S)); };
  const blank = (raw) => ({
    id: 't' + Date.now(), createdAt: now(), updatedAt: now(), status: 'draft',
    raw: raw || '',                      // what the user wrote, kept alongside the structure
    intentType: null,                    // discover | known-destination | existing-trip | inspiration | similar-to | null (not yet understood)
    origin: null, destinations: [],      // specified or possible
    dates: null, durationDays: null, travelers: null,
    budget: { amount: null, currency: null, flexibility: null },   // flexibility: must | prefer | flexible
    environments: [], climate: [], interests: [], pace: null,
    accommodation: [], transport: [],
    requirements: [], flexible: [], avoid: [],
    sources: {},                         // field -> 'written' | 'dna' | 'edited' | 'asked'
    confirmed: [],                       // fields the user has confirmed or edited
    unresolved: [],                      // fields the system still needs
    existingTripId: null
  });
  DNA.intent = {
    get: () => S,
    current: () => S.current,
    on: f => (subs.add(f), () => subs.delete(f)),
    /* Save what the user is typing as an unfinished trip. Creates the trip on first write. */
    draft(raw) { raw = (raw || '').trim(); if (!raw) { if (S.current && !S.current.raw) { S.current = null; emit(); } return null; } if (!S.current) S.current = blank(raw); S.current.raw = raw; S.current.updatedAt = now(); emit(); return S.current; },
    patch(p) { if (!S.current) S.current = blank(''); Object.assign(S.current, p, { updatedAt: now() }); emit(); },
    /* Start a new trip without losing the existing one: the current trip moves to the saved list. */
    startNew() { if (S.current && S.current.raw) S.saved.unshift(S.current); S.current = null; emit(); },
    resume(id) { const i = S.saved.findIndex(t => t.id === id); if (i < 0) return; const [next] = S.saved.splice(i, 1); if (S.current && S.current.raw) S.saved.unshift(S.current); S.current = next; emit(); },
    discard(id) { if (S.current && S.current.id === id) S.current = null; S.saved = S.saved.filter(t => t.id !== id); emit(); },
    all() { return (S.current && S.current.raw ? [S.current] : []).concat(S.saved); },
    reset() { S = { v: 1, current: null, saved: [] }; try { localStorage.removeItem(KEY); } catch (e) {} subs.forEach(f => f(S)); },
    blank
  };
})();
