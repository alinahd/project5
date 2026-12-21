/* ACCOUNT: the optional Tripadvisor account (separate from Puter) and live weather. */
(function () {
  let user = null;
  const subs = new Set(), notify = () => subs.forEach(f => f(user));
  const KEYS = ['ta.travelDNA.v1', 'ta.trips.v1', 'ta.disc.v1', 'ta.collection.v1', 'ta.plan.v1', 'ta.travelset.v1', 'ta.travel.v1', 'ta.ver.v1', 'ta.tripIntent.v1', 'ta.multi.v1'];
  const OWNER = 'ta.owner';
  async function api(path, body) {
    try {
      const r = await fetch(path, body === undefined ? { credentials: 'same-origin' } : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      return r.ok ? d : { error: d.error || 'request_failed', status: r.status };
    } catch { return { error: 'network' }; }
  }
  /* also empty the copy of the trips held in memory, or it gets written straight back */
  const wipeLocal = () => { DNA.intent.reset(); KEYS.concat('ta.handoff.v1').forEach(k => localStorage.removeItem(k)); ['ta.world.v5', OWNER].forEach(k => localStorage.removeItem(k)); sessionStorage.clear(); };
  async function push() {
    if (!user) return;
    const data = {}; KEYS.forEach(k => { const v = localStorage.getItem(k); if (v) data[k] = v; });
    return api('/api/store/sync', { push: data });
  }
  async function signedIn(u) {
    /* never mix two people's trips on a shared computer */
    const owner = localStorage.getItem(OWNER), switched = owner && owner !== u.id;
    if (switched) wipeLocal();
    user = u; localStorage.setItem(OWNER, u.id);
    const r = await api('/api/store/sync', { pull: true });
    let added = switched;
    if (r && r.data) Object.entries(r.data).forEach(([k, v]) => { if (KEYS.includes(k) && !localStorage.getItem(k) && typeof v === 'string') { localStorage.setItem(k, v); added = true; } });
    await push(); notify();
    if (added) location.reload();
  }
  const enter = path => async (email, password, name) => { const r = await api(path, { email, password, name }); if (r && r.id) await signedIn(r); return r; };
  async function logout() {
    await push(); await api('/api/auth/logout', {});
    user = null; wipeLocal(); history.replaceState(null, '', location.pathname); location.reload();
  }
  async function remove(password) { const r = await api('/api/auth/delete', { password }); if (r.ok) { user = null; wipeLocal(); history.replaceState(null, '', location.pathname); location.reload(); } return r; }

  let timer = null;
  const later = () => { if (user) { clearTimeout(timer); timer = setTimeout(push, 2000); } };
  const write = DNA.persist.write;
  DNA.persist.write = function (k, v) { const out = write.call(DNA.persist, k, v); later(); return out; };
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') push(); });

  const accounts = !(DNA.config && DNA.config.accounts === false);
  /* without our own server, ask the weather service directly */
  async function direct(p) {
    try { const d = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(2)}&longitude=${p.lng.toFixed(2)}&hourly=temperature_2m,precipitation_probability,weathercode&forecast_days=3&timezone=auto`)).json();
      return { asOf: new Date().toISOString(), hours: d.hourly.time.map((t, i) => ({ time: t, tempC: d.hourly.temperature_2m[i], rain: (d.hourly.precipitation_probability[i] || 0) / 100, code: d.hourly.weathercode[i] })) }; }
    catch { return null; }
  }
  async function weather(place) {
    const p = DNA.places.get(place); if (!p) return null;
    const r = accounts ? await api(`/api/weather?lat=${p.lat.toFixed(2)}&lng=${p.lng.toFixed(2)}&days=3`) : await direct(p);
    if (!r || !r.hours) return null;
    const hours = r.hours.map(h => ({ h: new Date(h.time).getHours(), rain: h.rain, tempC: h.tempC, code: h.code }));
    const next = hours.filter(h => h.h >= new Date().getHours()).slice(0, 12);
    const rain = Math.max(0, ...next.map(h => h.rain));
    return { source: 'open-meteo', asOf: r.asOf, hours, summary: next.length ? `${Math.round(next.reduce((s, h) => s + h.tempC, 0) / next.length)}°C, ${rain > .6 ? 'rain likely' : rain > .3 ? 'chance of rain' : 'dry'}` : 'No forecast available' };
  }
  if (DNA.live && DNA.live.providers) DNA.live.providers.weather = weather;

  DNA.cloud = {
    user: () => user, register: enter('/api/auth/register'), login: enter('/api/auth/login'), logout, remove, push, weather,
    geocode: async q => (await api('/api/geocode?q=' + encodeURIComponent(q))).results || [],
    status: () => api('/api/status'),
    subscribe(f) { subs.add(f); return () => subs.delete(f); }
  };
  if (accounts) api('/api/auth/me').then(r => { if (r && r.authenticated) { user = r; notify(); } });
})();
