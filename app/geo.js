/* SERVICE: geographic intelligence. Pure functions; no storage, no rendering, no network.
   Travel times here are APPROXIMATIONS: straight-line distance, a detour factor, typical speeds and a waiting allowance, adjusted for hills.
   They are not live routing, timetables or traffic, and every result says so (approx:true, verified:false).
   A routing provider can be plugged in later: set DNA.geo.provider = async (a, b, mode) => ({ min:[lo,hi], verified:true, source:'...' })
   and callers can prefer a verified leg over an estimate. Nothing in the product shows "verified" until that exists. */
(function () {
  const X = DNA.exp, R = 6371, rad = d => d * Math.PI / 180;
  const SPEED = { walk: 4.5, transit: 16, taxi: 24, trip: 45 };      // km/h on the road network
  const WAIT = { transit: 8, taxi: 4, trip: 15 };                      // minutes to start moving
  const DETOUR = 1.3;                                                  // streets are longer than the straight line
  const HILL = { 1: 1, 2: 1.15, 3: 1.4 };                              // walking time multiplier by how steep the area is
  const r5 = n => Math.max(5, Math.round(n / 5) * 5);

  const km = (a, b) => { const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng), h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  /* a point for an experience or an area: coordinates, how steep it is, whether it is a trip out of the city */
  const pt = x => { if (x.walk != null && x.lat != null && !x.place) return { lat: x.lat, lng: x.lng, walk: x.walk, outside: !!x.outside, area: x.id, name: x.name };
    const a = X.area(x.place, x.area) || {}; return { lat: x.lat, lng: x.lng, walk: a.walk || 1, outside: !!a.outside, area: x.area, name: x.name, id: x.id }; };

  /* how long, roughly, and how: { mode, min:[lo,hi], text, km, hilly, approx, verified } */
  function estimate(a, b, o) {
    o = o || {}; a = a.place ? pt(a) : a; b = b.place ? pt(b) : b; const d = km(a, b), r = d * DETOUR, hill = Math.max(a.walk || 1, b.walk || 1);
    const out = { km: Math.round(d * 10) / 10, hilly: hill === 3, approx: true, verified: false };
    if (d < .05) return Object.assign(out, { mode: 'here', min: [0, 5], alt: { walk: 0 }, text: 'right there', km: 0 });
    if (a.outside || b.outside) { const m = WAIT.trip + r / SPEED.trip * 60; return Object.assign(out, { mode: 'trip', min: [r5(m * .85), r5(m * 1.3)], text: `about ${r5(m * .85)}–${r5(m * 1.3)} min by train, bus or car` }); }
    const walk = r / SPEED.walk * 60 * (HILL[hill] || 1), transit = d < .9 ? null : WAIT.transit + r / SPEED.transit * 60, taxi = WAIT.taxi + r / SPEED.taxi * 60;
    const lim = o.walkMax || (!o.walkOk && o.walkOk != null ? 8 : o.slow ? 15 : 22);
    let mode = walk <= lim ? 'walk' : transit != null && transit <= taxi * 1.7 && !o.taxi ? 'transit' : 'taxi', m = { walk, transit, taxi }[mode];
    const lo = r5(m * .85), hi = Math.max(lo + 5, r5(m * 1.25)), how = { walk: 'on foot', transit: 'by metro, tram or bus', taxi: 'by taxi' }[mode];
    return Object.assign(out, { mode, min: [lo, hi], alt: { walk: Math.round(walk), transit: transit && Math.round(transit), taxi: Math.round(taxi) }, text: `about ${lo}–${hi} min ${how}${out.hilly && mode === 'walk' ? ', uphill in places' : ''}` });
  }
  const mid = e => (e.min[0] + e.min[1]) / 2;

  /* picks that sit close together, as groups: single linkage on walking time, trips out of the city kept apart */
  function cluster(items, o) {
    o = o || {}; const lim = o.maxWalk || 18, n = items.length, p = items.map(pt), par = items.map((_, i) => i), f = i => par[i] === i ? i : (par[i] = f(par[i]));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (p[i].outside || p[j].outside) { if (p[i].outside && p[j].outside && p[i].area === p[j].area) par[f(i)] = f(j); continue; }
      if (p[i].area === p[j].area || estimate(p[i], p[j], { walkMax: 99 }).alt.walk <= lim) par[f(i)] = f(j);
    }
    const g = {}; items.forEach((x, i) => { (g[f(i)] = g[f(i)] || []).push(i); });
    return Object.values(g).map(ix => {
      const xs = ix.map(i => items[i]), ps = ix.map(i => p[i]), c = { lat: ps.reduce((s, q) => s + q.lat, 0) / ps.length, lng: ps.reduce((s, q) => s + q.lng, 0) / ps.length, walk: Math.max(...ps.map(q => q.walk)), outside: ps[0].outside };
      const names = {}; xs.forEach(x => { const a = X.area(x.place, x.area); if (a) names[a.name] = (names[a.name] || 0) + 1; });
      const label = Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 2).map(e => e[0]);
      return { items: xs, centroid: c, outside: c.outside, label: label.join(' and ') || 'Nearby', areas: [...new Set(xs.map(x => x.area))], order: order(xs) };
    }).sort((a, b) => b.items.length - a.items.length);
  }
  /* a sensible order inside a group: nearest neighbor from the first. Proximity only, not a schedule. */
  function order(items) {
    if (items.length < 3) return items.slice(); const left = items.slice(), out = [left.shift()];
    while (left.length) { const last = out[out.length - 1]; let bi = 0, bd = 1e9; left.forEach((x, i) => { const d = km(pt(last), pt(x)); if (d < bd) { bd = d; bi = i; } }); out.push(left.splice(bi, 1)[0]); }
    return out;
  }
  /* getting around for a set of picks from a base: one round trip per group plus the legs inside each group. minutes, a range. */
  function around(items, base, o) {
    const cl = cluster(items, o), legs = []; let lo = 0, hi = 0;
    const groups = cl.map(c => {
      let inner = [0, 0]; for (let i = 1; i < c.order.length; i++) { const e = estimate(c.order[i - 1], c.order[i], o); inner[0] += e.min[0]; inner[1] += e.min[1]; }
      const out = base ? estimate(base, c.centroid, o) : null, trip = out ? [out.min[0] * 2, out.min[1] * 2] : [0, 0];
      lo += inner[0] + trip[0]; hi += inner[1] + trip[1];
      return Object.assign({}, c, { inner, fromBase: out, roundTrip: trip });
    });
    return { groups, min: [lo, hi], hasBase: !!base, approx: true, verified: false };
  }
  const API = { km, pt, estimate, cluster, order, around, mid, SPEED, DETOUR, provider: null };
  DNA.geo = API;
})();
