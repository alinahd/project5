/* ONE-TAP ITINERARY and MULTI-CITY TRIPS. Picks are made by rules from the trip and Travel DNA; everything stays editable. */
(function () {
  const I = DNA.intent, PL = DNA.places, X = DNA.exp, CO = DNA.collection, KEY = 'ta.multi.v1';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const write = o => DNA.persist.write(KEY, o);
  const PER_DAY = { slow: 2, mid: 3, fast: 4 };

  function tripFor(placeId) {
    let t = I.current(); const p = PL.get(placeId);
    if (!t || !t.raw) { I.patch({ raw: 'A trip to ' + p.name, destinations: [{ name: p.name }] }); t = I.current(); }
    return t;
  }
  /* choose activities for a place; never replaces what the person already chose */
  function build(tripId, placeId, days, preferred) {
    const place = PL.get(placeId), t = I.current(); if (!place) return [];
    const n = Math.max(1, Math.min(30, days || (t && t.durationDays) || 4));
    const meta = { days: n };
    if (t && t.dates && t.dates.start) meta.startDow = new Date(t.dates.start + 'T00:00:00Z').getUTCDay();
    CO.setMeta(tripId, placeId, meta);
    const had = CO.list(tripId, placeId), mine = new Set(had.filter(e => e.level !== 'saved').map(e => e.id)), liked = new Set(had.filter(e => e.level === 'saved').map(e => e.id));
    const P = DNA.personalize.profile(t), composed = DNA.personalize.compose(place, P), needs = DNA.understand.needsOf(t);
    const first = [].concat(...composed.chapters.map(c => c.items.map(i => i.x)));
    const all = first.concat(X.list(placeId).filter(x => !first.some(f => f.id === x.id)));
    const gentle = needs.some(x => ['wheelchair', 'mobility'].includes(x.key));
    const ok = x => !x.interests.some(k => (P.avoid || []).includes(k)) && !(gentle && (x.access.level === 'limited' || x.effort > 2));
    const rank = id => { const i = (preferred || []).slice(0, Math.max(4, n * 2)).indexOf(id); return i < 0 ? 999 : i; };   // the AI's top choices lead; the rules fill the rest
    const usable = all.filter(x => ok(x) && !mine.has(x.id)).sort((a, b) => (liked.has(b.id) - liked.has(a.id)) || rank(a.id) - rank(b.id)), want = Math.max(0, n * (PER_DAY[P.pace] || 3) - mine.size), picked = usable.slice(0, want);
    picked.forEach(x => CO.set(tripId, x.id, 'interested'));
    /* the scheduler leaves out what doesn't fit (hours, travel), so top up until no day is empty */
    for (const x of usable.slice(want)) {
      const V = DNA.tripview.build(tripId, placeId);
      if (!V || V.days.every(d => d.blocks.some(b => b.kind === 'activity'))) break;
      CO.set(tripId, x.id, 'interested'); picked.push(x);
    }
    /* don't hand over an overfull day: take the lowest-ranked pick out of it, but never leave a day empty */
    for (let i = 0; i < 40; i++) {
      const V = DNA.tripview.build(tripId, placeId); if (!V) break;
      const acts = d => d.blocks.filter(b => b.kind === 'activity');
      const day = V.days.find(d => d.density.key === 'packed' && acts(d).length > 1); if (!day) break;
      const ids = acts(day).map(b => b.id), worst = picked.filter(x => ids.includes(x.id)).pop(); if (!worst) break;
      CO.set(tripId, worst.id, null); picked.splice(picked.indexOf(worst), 1);
      const after = DNA.tripview.build(tripId, placeId);
      if (!after || after.days.some(d => !acts(d).length)) { CO.set(tripId, worst.id, 'interested'); picked.push(worst); break; }
    }
    /* a thin day gets one more if it fits comfortably, so no choice of activities leaves the trip half empty */
    for (const x of usable) {
      const V = DNA.tripview.build(tripId, placeId); if (!V) break;
      const n1 = d => d.blocks.filter(b => b.kind === 'activity').length;
      if (!V.days.some(d => n1(d) < 2)) break;
      if (picked.includes(x) || CO.level(tripId, x.id) && CO.level(tripId, x.id) !== 'saved') continue;
      const was = CO.level(tripId, x.id); CO.set(tripId, x.id, 'interested');
      const W = DNA.tripview.build(tripId, placeId);
      if (W && !W.days.some(d => d.density.key === 'packed') && !(W.unscheduled || []).some(u => u.id === x.id) && W.days.filter(d => n1(d) < 2).length < V.days.filter(d => n1(d) < 2).length) picked.push(x);
      else CO.set(tripId, x.id, was || null);
    }
    /* anything the scheduler had no room for isn't part of the plan, so it shouldn't show as a warning */
    ((DNA.tripview.build(tripId, placeId) || {}).unscheduled || []).forEach(u => { const i = picked.findIndex(x => x.id === u.id); if (i >= 0) { CO.set(tripId, u.id, null); picked.splice(i, 1); } });
    return picked.map(x => x.id);
  }
  /* lighter places fetch their longer activity list first; if offline, carry on with what's here */
  const fuller = id => DNA.world ? Promise.race([DNA.world.enrich(id), new Promise(r => setTimeout(r, 8000))]).catch(() => 0) : Promise.resolve();
  const toast = text => { document.querySelectorAll('.ai-toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'ai-toast'; d.setAttribute('role', 'status'); d.textContent = text; document.body.appendChild(d); setTimeout(() => d.remove(), 8000); };
  /* with AI on, it chooses which activities go in; the rules still schedule them */
  async function choose(id) {
    if (!DNA.ai || !DNA.ai.status().on || !DNA.assist) return null;
    toast('AI is choosing your activities…');
    const r = await DNA.assist.pick(id);
    toast(r.ok ? 'Activities chosen by AI. ' + r.note : r.message + ' Built with the standard rules instead.');
    return r.ok ? r.ids : null;
  }
  let going = false;
  async function go(placeId) {
    if (going) return; going = true;
    let t, ids;
    try { await fuller(placeId); t = tripFor(placeId); ids = await choose(placeId); } finally { going = false; }
    DNA.handoff && DNA.handoff.choose && DNA.handoff.choose(t.id, placeId);
    build(t.id, placeId, undefined, ids);
    if (location.hash === '#/plan/' + placeId) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#/plan/' + placeId;
  }

  /* ---------- multi-city ---------- */
  const km = (a, b) => { const r = Math.PI / 180; return 6371 * Math.acos(Math.min(1, Math.sin(a.lat * r) * Math.sin(b.lat * r) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.cos((a.lng - b.lng) * r))); };
  const order = places => { const out = [places[0]], rest = places.slice(1); while (rest.length) { rest.sort((a, b) => km(out[out.length - 1], a) - km(out[out.length - 1], b)); out.push(rest.shift()); } return out; };
  const find = name => PL.list.find(p => p.name.toLowerCase() === String(name).toLowerCase() || p.name.replace(/^The /, '').toLowerCase() === String(name).toLowerCase());
  function stopsFor(t) {
    const saved = (read()[t.id] || []).filter(s => PL.get(s.id));
    const named = (t.destinations || []).map(d => find(d.name)).filter(Boolean);
    if (saved.length && named.every(p => saved.some(s => s.id === p.id) || (read()['x' + t.id] || []).includes(p.id))) return saved;
    if (!named.length) return saved;
    const places = order([...new Set(named)]), total = Math.max(places.length, t.durationDays || places.length * 3);
    return places.map((p, i) => ({ id: p.id, days: Math.floor(total / places.length) + (i < total % places.length ? 1 : 0), auto: [] }));
  }
  const keep = (t, stops) => { const all = read(); all[t.id] = stops; write(all); };
  const drop = (t, stop) => { (stop.auto || []).forEach(id => { if (CO.level(t.id, id) === 'interested') CO.set(t.id, id, null); }); stop.auto = []; };
  function buildStop(t, stop, ids) {
    const made = build(t.id, stop.id, stop.days, ids);
    if (made.length) stop.auto = made;
  }

  /* the same hand-off as a single city: stays per stop, flights in and between */
  function booking(t, stops) {
    if (!DNA.booking || !stops.some(s => CO.list(t.id, s.id).length)) return '';
    const row = (label, links) => `<li><div><b>${esc(label)}</b></div><div class="bk-ls">${links}</div></li>`;
    const flight = (to, from) => DNA.booking.link(DNA.booking.flightUrl(to, { origin: from }), 'Google Flights');
    const rows = stops.map((s, i) => { const p = PL.get(s.id), from = i ? PL.get(stops[i - 1].id).name : t.origin;
      return row((from ? from + ' to ' : 'Flight to ') + p.name, flight(p.name, from)) + row('Stay in ' + p.name, DNA.booking.stayUrls(p.name, p.country, null, null).map(([n, u]) => DNA.booking.link(u, n)).join('')); }).join('');
    return `<section class="bk" aria-labelledby="bk-h"><h2 id="bk-h">Book your trip</h2><ul>${rows}</ul><p class="bk-note">You pay on the other site. Your itinerary is saved in <a href="#/trips">Trips</a> on this device.</p><button type="button" class="btn sec" data-print>Print or save as PDF</button></section>`;
  }
  let undo = null;
  function render(el) {
    const t = I.current(); el.className = 'page pad';
    const stops = t ? stopsFor(t) : [];
    if (!t || !stops.length) { el.innerHTML = '<div class="wrap fade"><h1>Plan several cities</h1><p>Name two or more cities on the home page, for example “8 days in Paris and Rome”.</p><p><a class="btn pri" href="#/">Describe a trip</a></p></div>'; return; }
    keep(t, stops);
    const total = stops.reduce((a, s) => a + s.days, 0), start = t.dates && t.dates.start;
    const date = n => { if (!start) return ''; const d = new Date(start + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n - 1); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); };
    let day = 0;
    const plan = stops.map((s, i) => {
      const p = PL.get(s.id), V = CO.list(t.id, s.id).some(e => e.level !== 'saved') ? DNA.tripview.build(t.id, s.id) : null;
      const leg = i ? (() => { const d = Math.round(km(PL.get(stops[i - 1].id), p)); return `<li class="mc-leg">Travel to ${esc(p.name)}: about ${d.toLocaleString()} km in a straight line, ${d < 700 ? 'usually a train or bus day' : 'usually a flight'}. Times and prices not checked.</li>`; })() : '';
      const rows = Array.from({ length: s.days }, (_, k) => { day++; const items = V && V.days[k] ? V.days[k].blocks.filter(b => b.kind === 'activity') : []; return `<li class="mc-day"><b>Day ${day}${date(day) ? ' · ' + date(day) : ''} · ${esc(p.name)}</b>${items.length ? `<ul>${items.map(b => `<li><time>${esc(b.start)}</time> ${esc(b.name)}</li>`).join('')}</ul>` : `<p>${V ? 'Free time.' : 'Not built yet.'}</p>`}</li>`; }).join('');
      return leg + rows;
    }).join('');
    el.innerHTML = `<div class="wrap fade mc"><h1>${esc(stops.map(s => PL.get(s.id).name).join(' → '))}</h1><p>${total} days${start ? ' from ' + date(1) : ''}</p>
      <ol class="mc-stops">${stops.map((s, i) => { const p = PL.get(s.id); return `<li><b>${esc(p.name)}</b><span><button type="button" data-mc="less" data-i="${i}" aria-label="One day less in ${esc(p.name)}">−</button> ${s.days} ${s.days === 1 ? 'day' : 'days'} <button type="button" data-mc="more" data-i="${i}" aria-label="One day more in ${esc(p.name)}">+</button></span><span><button type="button" data-mc="up" data-i="${i}" ${i ? '' : 'disabled'}>Earlier</button> <button type="button" data-mc="remove" data-i="${i}" ${stops.length > 1 ? '' : 'disabled'}>Remove</button> <a href="#/plan/${esc(s.id)}">Edit activities</a></span></li>`; }).join('')}</ol>
      <form class="mc-add"><label for="mc-city">Add a city</label> <input id="mc-city" maxlength="60" autocomplete="off"> <button class="btn sec sm">Add</button></form>
      <p><button type="button" class="btn pri" data-mc="build">Build the whole itinerary</button> ${undo && undo.trip === t.id ? '<button type="button" class="btn sec" data-mc="undo">Undo last change</button>' : ''}</p>
      <p role="status" aria-live="polite" id="mc-msg"></p><ol class="mc-plan">${plan}</ol>${booking(t, stops)}</div>`;
    const snapshot = () => { undo = { trip: t.id, stops: JSON.parse(JSON.stringify(stops)) }; };
    const redo = () => { keep(t, stops); render(el); };
    const rebuild = s => { const had = (s.auto || []).length; if (had) { drop(t, s); buildStop(t, s); } else CO.setMeta(t.id, s.id, { days: s.days }); };
    el.onclick = async e => {
      const b = e.target.closest('[data-mc]'); if (!b) return; const i = +b.dataset.i, a = b.dataset.mc;
      if (a === 'undo' && undo) { const prev = undo.stops; undo = null; keep(t, prev); prev.forEach(s => { drop(t, s); buildStop(t, s); }); keep(t, prev); return render(el); }
      snapshot();
      if (a === 'more' && total < 30) { stops[i].days++; rebuild(stops[i]); }
      else if (a === 'less' && stops[i].days > 1) { stops[i].days--; rebuild(stops[i]); }
      else if (a === 'up' && i) stops.splice(i - 1, 0, stops.splice(i, 1)[0]);
      else if (a === 'remove' && stops.length > 1) { const all = read(); all['x' + t.id] = (all['x' + t.id] || []).concat(stops[i].id); write(all); drop(t, stops[i]); stops.splice(i, 1); }
      else if (a === 'build') { b.disabled = true; b.textContent = 'Building…'; await Promise.all(stops.map(s => fuller(s.id))); const picks = []; for (const s of stops) picks.push(await choose(s.id)); if (!el.contains(b)) return; stops.forEach((s, i) => buildStop(t, s, picks[i])); }
      redo();
    };
    el.querySelector('.mc-add').onsubmit = async e => {
      e.preventDefault(); const name = el.querySelector('#mc-city').value.trim(), msg = el.querySelector('#mc-msg'); if (!name) return;
      msg.textContent = 'Looking up ' + name + '…';
      const p = find(name) || await DNA.world.city(name);
      if (!p) { msg.textContent = `Couldn’t find a city called “${name}”.`; return; }
      if (stops.some(s => s.id === p.id)) { msg.textContent = p.name + ' is already in this trip.'; return; }
      if (total >= 30) { msg.textContent = 'This trip is already at 30 days.'; return; }
      snapshot(); const all = read(); all['x' + t.id] = (all['x' + t.id] || []).filter(x => x !== p.id); write(all);
      stops.push({ id: p.id, days: Math.min(2, 30 - total), auto: [] }); redo();
    };
  }

  addEventListener('click', e => { const a = e.target.closest('[data-auto]'); if (a) go(a.dataset.auto); });
  DNA.tripplan = { build, go, render, find, stopsFor };
})();
