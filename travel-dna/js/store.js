/* STATE LAYER: single shared store for the Travel DNA, persisted to localStorage. Nothing else owns a copy. */
(function () {
  const KEY = 'ta.travelDNA.v1', subs = new Set();
  const blank = () => ({ v: 1, createdAt: null, mode: null, prefs: {}, requirements: [], signals: [], history: [], ui: { step: 'intro' } });
  let S = load();
  function load() { try { const r = JSON.parse(localStorage.getItem(KEY)); return r && r.v === 1 ? r : blank(); } catch (e) { return blank(); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  const now = () => new Date().toISOString();
  const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
  function emit(why) { save(); subs.forEach(f => f(S, why)); }
  function log(action, key, before, after) { S.history.push({ action, key, before, after, at: now() }); if (S.history.length > 300) S.history.shift(); }
  DNA.store = {
    get: () => S,
    has: () => Object.keys(S.prefs).length > 0 || S.requirements.length > 0,
    on: f => (subs.add(f), () => subs.delete(f)),
    pref: k => S.prefs[k],
    list: (prefix) => Object.values(S.prefs).filter(p => !prefix || p.key.startsWith(prefix)),
    // Write or update a preference. patch fields: dimension,label,weight,value,polarity,scope,status,flexible; src {type,evidence}
    set(key, patch, src) {
      const before = S.prefs[key] ? JSON.parse(JSON.stringify(S.prefs[key])) : null;
      const p = S.prefs[key] || { key, dimension: key.split('.')[0], label: key, weight: .5, value: null, polarity: 'like', scope: 'always', status: 'confirmed', flexible: false };
      Object.assign(p, patch); p.source = Object.assign({ at: now() }, src || p.source || { type: 'selection' });
      if (p.weight != null) p.weight = clamp(p.weight);
      S.prefs[key] = p; if (!S.createdAt) S.createdAt = now();
      log(before ? 'edit' : 'add', key, before, JSON.parse(JSON.stringify(p))); emit(key); return p;
    },
    remove(key) { if (!S.prefs[key]) return; log('remove', key, S.prefs[key], null); delete S.prefs[key]; emit(key); },
    signal(key, delta, source) { S.signals.push({ key, delta, source, at: now() }); if (S.signals.length > 500) S.signals.shift(); },
    addRequirement(kind, label) { S.requirements.push({ id: 'r' + Date.now() + Math.random().toString(36).slice(2, 6), kind, label, strict: true, at: now() }); log('add', 'req.' + kind, null, label); emit('req'); },
    removeRequirement(id) { S.requirements = S.requirements.filter(r => r.id !== id); log('remove', 'req', id, null); emit('req'); },
    ui(patch) { Object.assign(S.ui, patch); save(); },
    setMode(m) { S.mode = m; if (!S.createdAt) S.createdAt = now(); emit('mode'); },
    reset() { S = blank(); try { localStorage.removeItem(KEY); } catch (e) {} subs.forEach(f => f(S, 'reset')); },
    clamp
  };
})();
