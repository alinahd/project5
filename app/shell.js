/* APPLICATION SHELL: minimal persistent navigation (logo, trips, profile) and routing. One continuous product. */
(function () {
  const S = DNA.store, I = DNA.intent, E = DNA.engine;
  const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let PH = {}, solidFn = null;
  const view = () => $('#view');
  function nav(route) {
    const n = I.all().length, solid = route !== '/';
    $('#nav').className = 'nav' + (solid ? ' solid' : (scrollY > innerHeight * .55 ? ' solid' : ''));
    $('#nav').innerHTML = `<a class="brand" href="#/" aria-label="Tripadvisor home"><svg class="owl" viewBox="0 0 48 48" aria-hidden="true"><use href="assets/logo/logo-sprite.svg?v=owl1#logo-mark"/></svg><svg viewBox="0 0 132 28" aria-hidden="true"><use href="assets/logo/logo-sprite.svg?v=owl1#logo-wordmark"/></svg></a><span class="sp"></span><a class="nl" href="#/trips">Trips${n ? `<span class="dot">${n}</span>` : ''}</a><a class="me" href="#/profile" aria-label="Your profile and preferences"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><use href="assets/icons/sprite.svg#i-user"/></svg></a>`;
  }
  const pages = {
    '/'(el) { el.className = 'page'; DNA.home.render(el, { photos: PH, onScroll: f => { solidFn = f; } }); },
    '/trips'(el) {
      el.className = 'page pad'; const all = I.all();
      el.innerHTML = `<div class="wrap fade"><h1>Your trips</h1><p style="color:var(--text-secondary);font-size:1.1rem;max-width:50ch">${all.length ? 'Pick one up where you left it, or start something new.' : 'Nothing planned yet. Describe a trip and it will be saved here as you go.'}</p>
      <div class="list">${all.map((t, i) => `<div class="row"><div><small>${i === 0 && I.current() && I.current().id === t.id ? ((DNA.plan.summary(t.id) || []).some(x => x.picks) ? 'Current trip' : 'Unfinished search') : 'Saved'} · edited ${new Date(t.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small><q>${esc(t.raw.length > 120 ? t.raw.slice(0, 120) + '…' : t.raw)}</q>${t.chosen ? `<small>Chosen: <a href="#/place/${esc(t.chosen.id)}">${esc(t.chosen.name)}</a></small>` : ''}${(DNA.plan.summary(t.id) || []).map(q => `<small>${esc(q.name)}: ${q.picks} ${q.picks === 1 ? 'pick' : 'picks'}${q.booked ? `, ${q.booked} booked` : ''}${q.base ? `, staying in ${esc(q.base)}` : ''}${q.draft ? (q.errors ? `, draft has ${q.errors} ${q.errors === 1 ? 'problem' : 'problems'} to look at` : ', draft ready') : ''} · <button class="link" data-resume="${t.id}" data-to="/place/${esc(q.placeId)}">Open</button>${q.picks ? ((sg) => ` · ${sg.key !== 'planning' ? `<b>${sg.key === 'traveling' ? 'Traveling, day ' + sg.day + ' of ' + sg.days : sg.key === 'upcoming' ? 'Starts in ' + sg.daysTo + (sg.daysTo === 1 ? ' day' : ' days') : 'Completed'}</b> · ` : ''}<button class="link" data-resume="${t.id}" data-to="/plan/${esc(q.placeId)}">${sg.key === 'traveling' ? 'Open today' : 'Itinerary'}</button>`)(DNA.travel ? DNA.travel.stage(t.id, q.placeId) : { key: 'planning' }) : ''}</small>`).join('')}</div><div>${((q) => q ? `<button class="btn pri" data-resume="${t.id}" data-to="${(DNA.plan.summary(t.id) || []).filter(x => x.picks).length > 1 ? '/multi' : '/plan/' + esc(q.placeId)}">Open itinerary</button>` : `<button class="btn pri" data-resume="${t.id}">Continue</button>`)((DNA.plan.summary(t.id) || []).find(x => x.picks))} <button class="link" data-del="${t.id}">Remove</button></div></div>`).join('')}</div>
      <p style="margin-top:28px"><a class="btn ${all.length ? 'sec' : 'pri'}" href="#/" data-newtrip="1">${all.length ? 'Start a new trip' : 'Describe a trip'}</a></p></div>`;
      el.onclick = e => { const r = e.target.closest('[data-resume]'), d = e.target.closest('[data-del]'), n = e.target.closest('[data-newtrip]'); if (r) { I.resume(r.dataset.resume); location.hash = r.dataset.to ? '#' + r.dataset.to : '#/'; } if (d && confirm('Remove this trip?')) { DNA.session.drop(d.dataset.del); DNA.collection && DNA.collection.drop(d.dataset.del); DNA.constraints && DNA.constraints.drop(d.dataset.del); DNA.planner && DNA.planner.drop(d.dataset.del); DNA.travel && DNA.travel.drop(d.dataset.del); DNA.handoff.clear(d.dataset.del); I.discard(d.dataset.del); DNA.persist.prune(); route(); } if (n && I.current()) { I.startNew(); } };
    },
    '/profile'(el) {
      el.className = 'page pad'; const has = S.has(), d = has ? E.describe() : [], trips = I.all(), live = DNA.ai && DNA.ai.mode !== 'scripted';
      /* photos for the Travel DNA card: the places you're drawn to, or three starting points */
      const PH = { coast: 'coast', cities: 'city', city: 'city', historic: 'history-old-quarters', history: 'history-old-quarters', mountains: 'mountain', mountain: 'mountain', countryside: 'country', country: 'country', forests: 'forest', forest: 'forest', tropical: 'tropical', remote: 'remote-wilderness' };
      const mine = has ? E.envs().slice(0, 3).map(p => PH[p.key.split('.')[1]]).filter(Boolean) : [];
      const pics = [...new Set(mine.concat(['coast', 'city', 'int-food']))].slice(0, 3);
      const planned = trips.filter(t => (DNA.plan.summary(t.id) || []).some(x => x.picks)).length;
      el.innerHTML = `<div class="wrap fade pf">
      <header class="pf-head"><h1>Your profile</h1><p>How you like to travel, and what this browser keeps.</p></header>
      <section class="pf-dna" aria-labelledby="pf-dna-h"><div class="pf-pics" aria-hidden="true">${pics.map(c => `<span class="pf-pic"><img src="assets/images/hero/${c}.jpg" alt="" loading="lazy"></span>`).join('')}</div>
        <div class="pf-dna-tx"><p class="pf-eye">Travel DNA</p><h2 id="pf-dna-h">${has ? 'How you travel' : 'Show us how you travel'}</h2>
        ${has ? `<ul class="pf-lines">${d.slice(0, 4).map(x => `<li>${esc(x.text)}</li>`).join('')}</ul>` : '<p>Optional. Pick photos and a few preferences, and suggestions start to fit you.</p>'}
        <div class="pf-act"><a class="btn pri" href="#/dna">${has ? 'View and edit' : 'Create my Travel DNA'}</a></div></div></section>
      <div class="pf-grid">
        <section class="pf-card pf-ai" aria-labelledby="pf-ai-h"><p class="pf-eye">AI</p><h2 id="pf-ai-h">Patterns in your choices</h2><p>AI looks at what you saved and chose, and suggests preferences. You approve each one.</p>
          <div class="pf-act"><button type="button" class="btn pri" data-patterns>Find patterns</button>${live ? `<button type="button" class="pf-link" data-a="ai-open">${DNA.ai.status().on ? 'AI connected ✓ (manage)' : 'Connect Puter AI'}</button>` : ''}</div><div id="ai-patterns" class="pf-out" aria-live="polite"></div></section>
        <section class="pf-card pf-trips" aria-labelledby="pf-tr-h"><h2 id="pf-tr-h">Your trips</h2>
          <p class="pf-num"><b>${trips.length}</b> ${trips.length === 1 ? 'trip' : 'trips'}${planned ? `<span>${planned} with an itinerary</span>` : ''}</p>
          <div class="pf-act">${trips.length ? '<a class="btn sec" href="#/trips">Open Trips</a>' : '<a class="btn sec" href="#/">Plan a trip</a>'}</div></section>
      </div>
      <section class="pf-data" aria-labelledby="pf-da-h"><div><h2 id="pf-da-h">Your data</h2><p>Stored only in this browser. Deleting can't be undone.</p></div>
        <div class="pf-act">${has ? '<button class="pf-del" data-x="dna">Delete Travel DNA</button>' : ''}${trips.length ? '<button class="pf-del" data-x="trips">Delete trips</button>' : ''}<button class="pf-del" data-x="all">Delete everything</button></div></section></div>`;
      el.onclick = e => { const x = e.target.closest('[data-x]'); if (!x) return; const w = x.dataset.x; if (!confirm('This cannot be undone. Continue?')) return; if (w !== 'trips') S.reset(); if (w !== 'dna') { I.reset(); DNA.session.reset(); DNA.handoff.reset(); DNA.collection.reset(); DNA.constraints.reset(); DNA.planner.reset(); DNA.travel && DNA.travel.reset(); } route(); };
    },
    '/explore'(el) { DNA.explore.render(el, { photos: PH }); },
    '/place'(el, id) { DNA.place.render(el, id); if (DNA.world) DNA.world.enrich(id).then(n => { if (n && location.hash === '#/place/' + id && !el.querySelector('dialog[open]')) { const y = scrollY; DNA.place.render(el, id); scrollTo(0, y); } }); },
    '/plan'(el, id) { DNA.workspace.render(el, id); },
    '/multi'(el) { DNA.tripplan.render(el); },
    '/dna'(el) { el.className = 'page dnaview'; DNA.assetBase = 'assets'; DNA.mount(el, { embedded: true }); }
  };
  let prev = null;
  function route() {
    const r0 = (location.hash.replace(/^#/, '') || '/').split('?')[0], pm = r0.match(/^\/(place|plan)\/([\w-]+)$/), r = pm ? '/' + pm[1] : r0, rid = pm ? pm[2] : null; const page = pages[r] || pages['/'];
    const from = prev; const go = () => { DNA.home.stop(); solidFn = null; if (DNA.viewEvents) DNA.viewEvents.abort(); DNA.viewEvents = new AbortController(); const v = view(); v.onclick = null; v.innerHTML = ''; page(v, rid); if (r === '/explore' && from === '/place' && DNA.lastPlace) { const t = v.querySelector('.dt[data-id="' + DNA.lastPlace + '"] .pic'); if (t) t.classList.add('vt-dest'); } nav(r); if (r !== '/') window.scrollTo(0, 0); else if (from === '/explore') window.scrollTo(0, 0); };
    const both = (r === '/explore' && prev === '/') || (r === '/' && prev === '/explore') || (r === '/place' && prev === '/explore') || (r === '/explore' && prev === '/place') || (r === '/plan' && prev === '/place') || (r === '/place' && prev === '/plan');
    if (both && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) { let ran = false; const run = () => { if (!ran) { ran = true; go(); } }; const vt = document.startViewTransition(run); vt.finished.catch(() => {}); vt.ready.catch(() => {}); setTimeout(run, 500); } else go();
    prev = r;
    document.title = r === '/explore' ? 'Places · Tripadvisor' : r === '/plan' ? 'Itinerary · ' + ((DNA.places.get(rid) || {}).name || 'Your trip') + ' · Tripadvisor' : r === '/place' ? ((DNA.places.get(rid) || {}).name || 'Your place') + ' · Tripadvisor' : r === '/trips' ? 'Your trips · Tripadvisor' : r === '/profile' ? 'Profile · Tripadvisor' : 'Tripadvisor';
  }
  addEventListener('hashchange', route);
  addEventListener('scroll', () => { if (solidFn) $('#nav').classList.toggle('solid', solidFn()); }, { passive: true });
  I.on(() => { const r = (location.hash.replace(/^#/, '') || '/'); const n = I.all().length; const dot = $('#nav .dot'); if (r === '/' || r === '/trips') nav(r); });
  DNA.assetBase = 'assets';
  Promise.all(['assets/images/photos.json', 'assets/images/places.json'].map(u => fetch(u).then(r => r.json()).catch(() => ({})))).then(([j, pj]) => { PH = j; DNA.places.load(j, pj); DNA.persist.prune(); route(); });
})();
