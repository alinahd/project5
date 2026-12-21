/* SERVICE: the trip plan as one readable object. Read-only: it gathers what the traveler has chosen across the stores and runs the
   Stage D service on it. It writes nothing. This is the contract the next workstream (the living itinerary) starts from, so it is
   plain data with a version, and it says what is estimated and what the traveler stated.
     summary(tripId)  -> small facts for lists (Trips page): places with picks, counts, base, problems in the draft
     snapshot(tripId, placeId) -> { v:1, trip, destination, picks[], base, stay, draft, issues, proposals, provenance }
   Nothing here is booked, verified or live. "Booked" is the traveler's own statement. */
(function () {
  const I = DNA.intent, CO = DNA.collection, PL = DNA.places, X = DNA.exp, IT = DNA.itinerary, PZ = { profile: t => DNA.personalize.profile(t) };
  const trip = id => I.all().find(t => t.id === id) || null;
  const placesWithPicks = id => [...new Set(CO.list(id).map(e => (X.get(e.id) || {}).place).filter(Boolean))];

  function summary(tripId) {
    const t = trip(tripId); if (!t) return null;
    return placesWithPicks(tripId).map(pid => {
      const place = PL.get(pid), es = CO.list(tripId, pid), m = CO.meta(tripId, pid);
      let errors = 0, warnings = 0;
      if (m.draft && place) { const R = IT.build({ place, profile: PZ.profile(t), entries: es, meta: m }); errors = R.issues.filter(i => i.severity === 'error').length; warnings = R.issues.filter(i => i.severity === 'warn').length; }
      return { placeId: pid, name: place ? place.name : pid, picks: es.length, booked: es.filter(e => e.level === 'booked').length, must: es.filter(e => e.level === 'must').length, base: m.base ? (X.area(pid, m.base) || {}).name || null : null, draft: !!m.draft, errors, warnings };
    });
  }

  function snapshot(tripId, placeId) {
    const t = trip(tripId); if (!t) return null; const pid = placeId || placesWithPicks(tripId)[0] || (t.chosen && t.chosen.id); const place = pid && PL.get(pid); if (!place) return null;
    const P = PZ.profile(t), es = CO.list(tripId, pid), meta = CO.meta(tripId, pid), R = IT.build({ place, profile: P, entries: es, meta });
    return {
      v: 1, kind: 'trip-plan', schema: { itinerary: IT.SCHEMA },
      trip: { id: t.id, summary: DNA.brief.summary(t), days: P.days || null, month: P.monthName || null, budgetUsd: P.budget && P.budget.amount && (P.budget.currency || 'USD') === 'USD' ? +P.budget.amount : null, pace: P.pace || null, lenses: P.lenses.map(l => l.k), usesTravelDNA: !!(P.input && P.input.dnaOn) },
      destination: { id: place.id, name: place.name, country: place.country },
      picks: es.map(e => { const x = X.get(e.id); return x ? { id: x.id, name: x.name, level: e.level, slot: e.slot, area: x.area, lat: x.lat, lng: x.lng, durationH: x.duration.h, costUsd: x.cost.usd, reservation: x.reservation } : null; }).filter(Boolean),
      base: meta.base, stayType: meta.stayType, startDow: meta.startDow,
      draft: R.draft, issues: R.issues, proposals: R.proposals.map(p => ({ id: p.id, kind: p.kind, title: p.title, changes: p.changes })),
      provenance: { prototype: true, experiencesAsOf: X.asOf, verified: false, travelTimes: 'approximate', bookedMeans: 'stated by the traveler, not verified' }
    };
  }
  DNA.plan = { summary, snapshot };
})();
