/* SERVICE: the trip while it is happening. Stage, today, progress, essentials, context.
   Everything is derived from the accepted itinerary (DNA.tripview) plus a small record of what the traveler did on the trip
   (ta.travel.v1, per trip and place): when it starts, what is done or skipped, where they say they are, what they typed in, what they asked for today.
   It never edits the itinerary: changes go through DNA.planner (see companion.js), so history, undo and checks stay in one place.
   HONESTY
   - The clock is the device's clock (or the pretend clock in practice.js). It is not the destination's time zone.
   - Where the traveler is: a position they chose to share, a place they picked, or the stop in the plan. Never guessed silently.
   - Hours, costs and travel times are the same prototype estimates as everywhere else. No booking is verified or synced. */
(function () {
  const TV = DNA.tripview, CO = DNA.collection, X = DNA.exp, KEY = 'ta.travel.v1', SKEY = 'ta.travelset.v1', subs = new Set();
  const all = () => DNA.persist.read(KEY, {}, o => o && typeof o === 'object' && !Array.isArray(o));
  const blank = () => ({ start: null, ended: false, done: {}, skipped: {}, fb: {}, temp: {}, dismissed: {}, loc: null, refs: {}, notes: '', log: [], saved: [] });
  const rec = (t, p) => Object.assign(blank(), (all()[t] || {})[p] || {});
  const save = (t, p, r) => { const o = all(); o[t] = o[t] || {}; o[t][p] = r; DNA.persist.write(KEY, o); subs.forEach(f => f(t, p)); };
  const set = () => DNA.persist.read(SKEY, {}, o => o && typeof o === 'object' && !Array.isArray(o));
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const dayDiff = (a, b) => Math.round((parse(a) - parse(b)) / 864e5);
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
  const hm = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(Math.round(m) % 60).padStart(2, '0');
  const clock12 = m => { m = Math.round(m); const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
  const short = id => String((X.get(id) || {}).name || id || '').split(/[:,]/)[0];
  const dur = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`; };

  /* ---- the clock ---- */
  function now() {
    const pr = DNA.practice && DNA.practice.now(); if (pr) return pr;
    const d = new Date(); return { date: ymd(d), min: d.getHours() * 60 + d.getMinutes(), practice: false };
  }

  /* ---- the stage of a trip ---- */
  function stage(t, p) {
    const r = rec(t, p), V = TV.build(t, p), days = V ? V.trip.days : ((DNA.intent.all().find(q => q.id === t) || {}).durationDays || 0);
    if (!r.start) return { key: 'planning', label: 'Planning', days };
    const n = now(), d = dayDiff(n.date, r.start);
    if (r.ended || (days && d >= days)) return { key: 'completed', label: 'Completed', days, start: r.start };
    if (d < 0) return { key: 'upcoming', label: 'Upcoming', daysTo: -d, days, start: r.start };
    return { key: 'traveling', label: 'Traveling', day: Math.min(days || d + 1, d + 1), days, start: r.start };
  }
  function setStart(t, p, date) {
    const r = rec(t, p); r.start = date || null; r.ended = false; save(t, p, r);
    /* the plan's weekday has to be the real weekday, or closing days are checked against the wrong days. Said out loud by the caller. */
    let synced = null; if (date) { const dow = parse(date).getDay(), m = CO.meta(t, p); if (m.startDow !== dow) { CO.setMeta(t, p, { startDow: dow }); synced = dow; } }
    return { synced };
  }
  const endTrip = (t, p) => { const r = rec(t, p); r.ended = true; save(t, p, r); };

  /* ---- today ---- */
  function today(t, p) {
    const st = stage(t, p); if (st.key !== 'traveling') return null;
    const V = TV.build(t, p); if (!V) return null; const d = V.days[st.day - 1]; if (!d) return null; const r = rec(t, p), n = now();
    const acts = d.blocks.filter(b => b.kind === 'activity').map(b => Object.assign({}, b, { status: r.done[b.id] ? 'done' : r.skipped[b.id] ? 'skipped' : n.min >= b.endMin ? 'unmarked' : n.min >= b.startMin ? 'now' : 'later' }));
    const current = acts.find(a => a.status === 'now') || null, later = acts.filter(a => a.status === 'later'), next = later[0] || null, unmarked = acts.filter(a => a.status === 'unmarked');
    const travelTo = id => { const i = d.blocks.findIndex(b => b.id === id), tb = i > 0 ? [d.blocks[i - 1], d.blocks[i - 2]].find(b => b && b.kind === 'travel') : null; return tb ? Math.round(tb.durMin) : 0; };
    const from = current ? Math.max(n.min, current.endMin) : n.min, travel = next ? travelTo(next.id) : 0;
    const usable = next ? Math.max(0, next.startMin - from - travel) : null;
    const windows = d.blocks.filter(b => b.kind === 'free' && b.endMin > n.min).map(b => ({ from: Math.max(b.startMin, n.min), to: b.endMin, min: b.endMin - Math.max(b.startMin, n.min), label: b.label, dinner: b.dinner })).filter(w => w.min >= 45);
    const remaining = acts.filter(a => a.status === 'now' || a.status === 'later' || a.status === 'unmarked');
    const spent = acts.filter(a => a.status === 'done').reduce((s, a) => [s[0] + a.costUsd[0], s[1] + a.costUsd[1]], [0, 0]), ahead = later.concat(current ? [current] : []).reduce((s, a) => [s[0] + a.costUsd[0], s[1] + a.costUsd[1]], [0, 0]);
    return { stage: st, day: d, dayN: st.day, now: n, acts, current, next, later, unmarked, remaining, done: acts.filter(a => a.status === 'done'), skipped: acts.filter(a => a.status === 'skipped'), travelToNext: travel, usableMin: usable, windows, endOfPlan: !next && !current, costDoneUsd: spent, costAheadUsd: ahead, V };
  }

  /* ---- progress: marked by the traveler, never assumed ---- */
  function mark(t, p, id, how, extra) {
    const r = rec(t, p), n = now(); delete r.done[id]; delete r.skipped[id];
    if (how === 'done') r.done[id] = { date: n.date, min: n.min }; else if (how === 'skipped') r.skipped[id] = { date: n.date, min: n.min, why: extra || null };
    r.log.push({ at: Date.now(), type: how === 'reset' ? 'undo' : how, id, date: n.date, min: n.min }); r.log = r.log.slice(-200); save(t, p, r); return r;
  }
  const statusOf = (t, p, id) => { const r = rec(t, p); return r.done[id] ? 'done' : r.skipped[id] ? 'skipped' : null; };
  function feedback(t, p, id, v) { const r = rec(t, p); r.fb[id] = v; r.log.push({ at: Date.now(), type: 'feedback:' + v, id }); save(t, p, r); }

  /* ---- where the traveler is ---- */
  function setLocation(t, p, loc) { const r = rec(t, p); r.loc = loc ? Object.assign({ at: Date.now() }, loc) : null; save(t, p, r); }
  function location(t, p) {
    const r = rec(t, p); if (r.loc && r.loc.lat != null) return { lat: r.loc.lat, lng: r.loc.lng, label: r.loc.label || 'Where you said', source: r.loc.mode === 'device' ? 'device' : 'manual' };
    const T = today(t, p); if (T) { const a = T.current || T.done[T.done.length - 1]; if (a && a.lat != null) return { lat: a.lat, lng: a.lng, label: (T.current ? 'At ' : 'Near ') + a.shortName, source: 'plan', areaId: a.area }; const b = T.day.basePt; if (b) return { lat: b.lat, lng: b.lng, label: 'Near your stay', source: 'base' }; }
    return null;
  }

  /* ---- what the traveler told us today (temporary), separate from Travel DNA ---- */
  function temp(t, p, k) { const r = rec(t, p), v = r.temp[k]; if (!v) return null; if (v.scope === 'day' && v.date !== now().date) return null; return v; }
  function setTemp(t, p, k, val) { const r = rec(t, p); if (val == null) delete r.temp[k]; else r.temp[k] = Object.assign({ date: now().date, scope: 'day', at: Date.now() }, val); save(t, p, r); }
  const temps = (t, p) => Object.keys(rec(t, p).temp).map(k => ({ k, v: temp(t, p, k) })).filter(x => x.v);

  /* ---- what has happened on this trip, used only for this trip's suggestions ---- */
  function insights(t, p) {
    const r = rec(t, p), cnt = (o, key) => Object.keys(o).forEach(id => { const x = X.get(id); if (!x) return; (x.interests || []).concat([x.type]).forEach(k => { out[key][k] = (out[key][k] || 0) + 1; }); });
    const out = { done: {}, skipped: {}, loved: {}, no: {} }; cnt(r.done, 'done'); cnt(r.skipped, 'skipped'); Object.entries(r.fb).forEach(([id, v]) => { const x = X.get(id); if (x && (v === 'loved' || v === 'no')) (x.interests || []).forEach(k => { out[v === 'loved' ? 'loved' : 'no'][k] = (out[v === 'loved' ? 'loved' : 'no'][k] || 0) + 1; }); });
    out.dismissedKinds = Object.keys(r.dismissed).reduce((a, k) => { const w = k.split(':')[0]; a[w] = (a[w] || 0) + 1; return a; }, {}); return out;
  }
  const lean = (ins, x) => { let s = 0; (x.interests || []).concat([x.type]).forEach(k => { s += (ins.loved[k] || 0) * 1.5 + (ins.done[k] || 0) * .3 - (ins.skipped[k] || 0) * .8 - (ins.no[k] || 0) * 1.2; }); return s; };

  /* ---- suggestions the traveler has dismissed ---- */
  function dismiss(t, p, key, snoozeMin) { const r = rec(t, p); r.dismissed[key] = { at: Date.now(), until: snoozeMin ? Date.now() + snoozeMin * 60000 : null, date: now().date }; save(t, p, r); }
  const dismissed = (t, p, key) => { const d = rec(t, p).dismissed[key]; return !!d && (d.until ? Date.now() < d.until : true); };
  const undismissAll = (t, p) => { const r = rec(t, p); r.dismissed = {}; save(t, p, r); };

  /* ---- essentials: what is needed at hand, with where each piece came from ---- */
  function essentials(t, p) {
    const V = TV.build(t, p); if (!V) return null; const r = rec(t, p), trip = DNA.intent.all().find(q => q.id === t) || {}, st = stage(t, p);
    const reserved = V.days.flatMap(d => d.blocks.filter(b => b.kind === 'activity' && b.locked).map(b => ({ id: b.id, name: b.name, day: d.n, dow: d.dowName, date: r.start ? addDays(r.start, d.n - 1) : null, start: b.timeLocked ? b.start : null, area: b.areaName, lat: b.lat, lng: b.lng, ref: (r.refs[b.id] || {}).ref || '', note: (r.refs[b.id] || {}).note || '', source: 'you' })));
    const savedIds = CO.list(t, p).filter(e => e.level === 'saved').map(e => e.id).concat(r.saved || []).filter((v, i, a) => a.indexOf(v) === i);
    const base = V.days[0] && V.days[0].basePt;
    return { place: p, stage: st, stay: V.trip.stay ? { name: V.trip.stay.name, area: V.trip.stay.area, nights: V.trip.stay.nights, lat: base ? base.lat : null, lng: base ? base.lng : null, ref: (r.refs.stay || {}).ref || '', note: (r.refs.stay || {}).note || '', source: 'demo', sourceNote: 'An area and a kind of stay from your plan. No hotel booking is stored.' } : null,
      reserved, saved: savedIds.map(id => ({ id, name: short(id), area: (X.area(X.get(id).place, X.get(id).area) || {}).name, lat: X.get(id).lat, lng: X.get(id).lng })).filter(s => X.get(s.id)),
      transport: { modes: (DNA.constraints.get(t, p, V.profile).modes || {}).value || [], note: 'Travel times are estimates, not timetables.', source: 'demo' }, notes: r.notes, hasBudget: !!V.budget.target,
      start: r.start, trip: { text: trip.raw || '', travelers: trip.travelers || null }, snapshotAt: Date.now() };
  }
  function setRef(t, p, key, patch) { const r = rec(t, p); r.refs[key] = Object.assign(r.refs[key] || {}, patch); save(t, p, r); }
  function setNotes(t, p, text) { const r = rec(t, p); r.notes = String(text || '').slice(0, 2000); save(t, p, r); }
  function saveNearby(t, p, id) { const r = rec(t, p); if (!r.saved.includes(id)) { r.saved.push(id); r.log.push({ at: Date.now(), type: 'save', id }); save(t, p, r); } }

  /* ---- the context the assistant works from, listed so the traveler can see what it is using ---- */
  function context(t, p) {
    const st = stage(t, p), T = today(t, p), V = TV.build(t, p), loc = location(t, p), n = now(), r = rec(t, p), place = DNA.places.get(p);
    const tgt = V && V.budget.target, dayBudget = tgt && st.days ? Math.round(tgt / st.days) : null;
    const items = [{ k: 'place', text: place ? place.name : p, src: 'trip' }, { k: 'time', text: `${clock12(n.min)} on ${n.date}${n.practice ? ' (practice time)' : ', from your device clock'}`, src: n.practice ? 'practice' : 'device' }];
    if (T) { items.push({ k: 'plan', text: `Day ${T.dayN} of ${st.days}, ${T.remaining.length} left today`, src: 'plan' }); if (T.next) items.push({ k: 'next', text: `Next: ${T.next.shortName} at ${T.next.start}`, src: 'plan' }); }
    if (loc) items.push({ k: 'where', text: loc.label + (loc.source === 'device' ? ' (your shared position)' : loc.source === 'manual' ? ' (picked by you)' : ' (from your plan, not your position)'), src: loc.source });
    if (tgt) items.push({ k: 'budget', text: `Budget about $${tgt}${dayBudget ? `, around $${dayBudget} a day` : ''}`, src: 'you' });
    items.push({ k: 'dna', text: 'Your Travel DNA and this trip’s picks', src: 'dna' }); if (temps(t, p).length) items.push({ k: 'temp', text: 'What you asked for today: ' + temps(t, p).map(x => x.v.label || x.k).join(', '), src: 'you' });
    const visited = Object.keys(r.done).map(short); if (visited.length) items.push({ k: 'visited', text: `Done so far: ${visited.slice(0, 3).join(', ')}${visited.length > 3 ? ' and ' + (visited.length - 3) + ' more' : ''}`, src: 'you' });
    return { stage: st, today: T, location: loc, now: n, budget: { target: tgt, perDay: dayBudget }, visited: Object.keys(r.done), saved: essentials(t, p) ? essentials(t, p).saved.map(s => s.id) : [], temp: temps(t, p), items };
  }

  /* ---- a copy of the essentials kept on this device, for when there is no signal ---- */
  const SNAP = 'ta.travel.snap.v1';
  function snapshot(t, p) { const e = essentials(t, p); if (!e) return null; try { const o = JSON.parse(localStorage.getItem(SNAP) || '{}'); o[t + ':' + p] = e; localStorage.setItem(SNAP, JSON.stringify(o)); } catch (x) {} return e; }
  const snapshotOf = (t, p) => { try { return (JSON.parse(localStorage.getItem(SNAP) || '{}'))[t + ':' + p] || null; } catch (x) { return null; } };

  /* ---- settings that belong to the traveler, not the trip ---- */
  const settings = () => Object.assign({ help: 'balanced' }, set());
  function setSetting(patch) { DNA.persist.write(SKEY, Object.assign(set(), patch)); subs.forEach(f => f()); }

  DNA.travel = {
    now, stage, setStart, endTrip, today, mark, statusOf, feedback, setLocation, location, temp, setTemp, temps, insights, lean, dismiss, dismissed, undismissAll,
    essentials, setRef, setNotes, saveNearby, context, snapshot, snapshotOf, settings, setSetting, rec, ymd, addDays, dayDiff, hm, clock12, dur, short,
    on: f => (subs.add(f), () => subs.delete(f)),
    drop(t) { const o = all(); delete o[t]; DNA.persist.write(KEY, o); try { const s = JSON.parse(localStorage.getItem(SNAP) || '{}'); Object.keys(s).forEach(k => { if (k.startsWith(t + ':')) delete s[k]; }); localStorage.setItem(SNAP, JSON.stringify(s)); } catch (e) {} },
    reset() { DNA.persist.remove(KEY); DNA.persist.remove(SKEY); try { localStorage.removeItem(SNAP); } catch (e) {} subs.forEach(f => f()); }
  };
})();
