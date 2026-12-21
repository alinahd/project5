/* PRESENTATION: the homepage. Composition and hierarchy depend on who is arriving:
   first visit, returning with Travel DNA, or continuing an unfinished trip. Reads shared state only. */
(function () {
  const S = DNA.store, E = DNA.engine, I = DNA.intent, C = DNA.catalog, O = DNA.intentOps;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HERO = [['d-amalfi', 'Positano, Italy'], ['d-lofoten', 'Lofoten, Norway'], ['d-kyoto', 'Kyoto, Japan'], ['d-dolomites', 'The Dolomites, Italy'], ['d-lisbon', 'Lisbon, Portugal'], ['coast', 'Baltic coast']];
  const PLACE = ['Four days off in December, somewhere warm, on my own, about $900…', 'A week somewhere that feels completely different from New York…', 'Somewhere like the Amalfi Coast, but cheaper and quieter…', 'A trip built around interesting architecture and design…', 'I need to get away for the weekend…'];
  const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="assets/icons/sprite.svg#i-arrow-right"/></svg>';
  let timers = [];
  const img = (src, alt) => `<img src="${src}" alt="${alt || ''}" loading="lazy" data-drop>`;
  const hero = k => `assets/images/hero/${k}.jpg`, thumb = k => `assets/images/photos/${k}.jpg`;

  function mode() { const cur = I.current(); return cur && cur.raw ? 'continue' : S.has() ? 'returning' : 'first'; }

  function copy(m) {
    if (m === 'continue') return { h: 'Where to <em>next?</em>', s: 'Describe a new trip, or pick up your last one below.' };
    if (m === 'returning') return { h: 'Where to <em>next?</em>', s: 'Tell me what you want this time. What I know about how you travel is a starting point; today’s request always comes first.' };
    return { h: 'Where to <em>next?</em>', s: 'A few days, a budget, a feeling. Start anywhere.' };
  }

  function starters(m) {
    if (m !== 'first') {
      const ints = E.interests().slice(0, 4);
      if (ints.length) return ints.map((p, i) => { const k = p.key.split('.')[1], l = p.label; return { cls: 'abcde'[i], img: thumb('int-' + k), t: l, s: 'Because it matters to you', fill: 'I want a trip with plenty of ' + l.toLowerCase() }; });
    }
    return [
      { cls: 'a', img: hero('coast'), t: 'A long weekend somewhere warm', s: 'Sun, sea and nothing booked', fill: 'I have a long weekend and want to go somewhere warm.' },
      { cls: 'b', img: hero('city-architecture'), t: 'Architecture and design', s: 'Cities worth looking up in', fill: 'I want to plan a trip around really interesting architecture and design.' },
      { cls: 'c', img: hero('remote-wilderness'), t: 'Quiet, far and open', s: '', fill: 'I want to go somewhere quiet and far from everything.' },
      { cls: 'd', img: hero('int-food'), t: 'Eat your way through it', s: '', fill: 'I want a trip built around great local food.' },
      { cls: 'e', img: hero('history-old-quarters'), t: 'Somewhere unlike home', s: 'A week that feels completely different', fill: 'I want to spend a week somewhere that feels completely different from where I live.' }];
  }
  const tiles = m => `<div class="mod">${starters(m).map(t => `<button class="m ${t.cls}" data-fill="${esc(t.fill)}">${img(t.img)}<span>${esc(t.t)}${t.s ? `<small>${esc(t.s)}</small>` : ''}</span></button>`).join('')}</div>`;

  function cards(m) {
    let list;
    if (m !== 'first' && S.has()) list = E.recommend(3).map(x => ({ n: x.d.n, c: x.d.c, pk: x.d.pk, tag: x.reasons.length ? 'Because: ' + x.reasons.slice(0, 3).join(' · ') : 'A broad match' }));
    else list = ['sicily', 'tuscany', 'lofoten'].map(pk => { const d = C.dests.find(x => x.pk === pk); return { n: d.n, c: d.c, pk, tag: 'Worth a second look' }; });
    return `<div class="cards">${list.map(d => `<button class="card" data-fill="I’d like to visit ${esc(d.n)}.">${img(DNA.heroSet.has(d.pk) ? hero('d-' + d.pk) : thumb('d-' + d.pk), d.n)}<div><b>${esc(d.n)}</b><small>${esc(d.c)}</small><i>${esc(d.tag)}</i></div></button>`).join('')}</div>`;
  }
  DNA.heroSet = new Set(['amalfi', 'lofoten', 'kyoto', 'dolomites', 'lisbon']);

  function below(m) {
    const cur = I.current(), dna = S.has();
    let h = '';
    if (m === 'continue') h += `<section class="sec"><div class="resume"><div><small>Your trip · edited ${ago(cur.updatedAt)}</small><q>${esc(cur.raw.length > 140 ? cur.raw.slice(0, 140) + '…' : cur.raw)}</q>${stale(cur) ? `<p class="stale">The dates you chose (${esc(stale(cur))}) have passed. <button type="button" class="link" data-act="dates">Choose new dates</button></p>` : ''}</div><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn pri" data-act="explore">${cur.status === 'exploring' ? 'Back to places' : 'See places that could fit'}</button><button class="btn sec" data-act="new">Start a new trip</button></div></div></section>`;
    if (I.get().saved.length) h += `<section class="sec"><h2>${m === 'continue' ? 'Other trips.' : 'Your trips.'}</h2><p class="lede">Saved as you left them.</p><div class="list2">${I.get().saved.slice(0, 3).map(t => `<div class="row"><div><small>Edited ${ago(t.updatedAt)}${t.status === 'exploring' ? ' · looked at places' : ''}</small><q>${esc(t.raw.length > 110 ? t.raw.slice(0, 110) + '…' : t.raw)}</q></div><button class="btn sec" data-act="resume" data-id="${t.id}">Continue</button></div>`).join('')}</div></section>`;
    if (m === 'first') h += `<section class="sec"><h2>Begin with a feeling.</h2>${tiles(m)}</section>`;
    else if (starters(m)[0].s === 'Because it matters to you') h += `<section class="sec"><h2>Built around what you like.</h2>${tiles(m)}</section>`;
    h += `<section class="sec"><h2>${m !== 'first' && dna ? 'Chosen for how you travel.' : 'Places you might not have considered.'}</h2><p class="lede">${m !== 'first' && dna ? 'Based on your Travel DNA. Adjust it any time in your profile.' : 'Quieter corners and smaller towns, a little off the usual list.'}</p>${cards(m)}</section>`;
    if (!dna) h += `<section class="sec"><div class="soft"><p><b>Want suggestions that fit you?</b> Show me a few photos and tell me what you enjoy. It takes a couple of minutes, and you can skip it and just start planning.</p><a class="btn pri" href="#/dna">Create my Travel DNA</a></div></section>`;
    h += `<div class="band"><div class="in"><h2>Not sure where? Good.</h2><div><button class="btn pri" data-act="focus">Describe your trip</button></div></div></div>`;
    return h;
  }
  const stale = t => { const d = t.dates; if (!d || !d.month || !d.year) return null; const mi = ['January','February','March','April','May','June','July','August','September','October','November','December'].indexOf(d.month), n = new Date(); return d.year * 12 + mi < n.getFullYear() * 12 + n.getMonth() ? d.month + ' ' + d.year : null; };
  const ago = iso => { const m = Math.max(1, Math.round((Date.now() - new Date(iso)) / 60000)); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };

  function render(el, ctx) {
    timers.forEach(t => t && t.stop ? t.stop() : clearInterval(t)); timers = [];
    const m = mode(), c = copy(m), cur = I.current();
    const credits = HERO.map(([k]) => k).concat(starters(m).map(t => (t.img.match(/([^/]+)\.jpg/) || [])[1]).filter(Boolean), ['d-sicily', 'd-tuscany']).filter((v, i, a) => a.indexOf(v) === i).filter(k => ctx.photos[k]);
    el.innerHTML = `<section class="hero" id="hero"><div class="hero__bg" id="hbg"><img class="on" data-k="d-amalfi" src="assets/images/hero/d-amalfi.jpg" alt=""></div><div class="hero__scrim"></div><div class="hero__insets" id="insets" aria-hidden="true"></div>
    <div class="hero__in fade"><h1>${c.h}</h1><p class="sub">${c.s}</p>
    <form class="prompt" id="prompt"><label class="sr" for="q" style="position:absolute;left:-9999px">Describe your trip</label><textarea id="q" rows="2" placeholder="${esc(PLACE[0])}"></textarea><button type="submit" aria-label="Continue">${arrow}</button></form>
    <div class="reads" id="reads" aria-live="polite"></div><div class="panel" id="panel"></div><div class="note" id="note" aria-live="polite"></div><a class="xgo" id="xgo" href="#/explore" hidden>See places that could fit →</a></div>
    <div class="credit" id="credit"></div><div class="cue" aria-hidden="true">Scroll</div></section><section class="sec brief" id="brief" hidden></section>${below(m)}
    <footer class="foot"><details><summary>Photo credits</summary><ul>${credits.map(k => `<li><a href="${esc(ctx.photos[k].page)}" target="_blank" rel="noopener">${esc(ctx.photos[k].title.replace('File:', ''))}</a> · ${esc(ctx.photos[k].author)} · ${esc(ctx.photos[k].license)}</li>`).join('')}</ul><p>Photographs via Wikimedia Commons under the licenses shown.</p></details></footer>`;
    const q = el.querySelector('#q'), note = el.querySelector('#note');
    const fit = () => { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, innerHeight * .4) + 'px'; };
    let fresh = false; const begin = () => { if (fresh || !q.value.trim()) return; fresh = true; const t = I.current(); if (t && t.raw) I.startNew(); };
    fit(); q.addEventListener('input', () => { begin(); fit(); clearTimeout(q._t); q._t = setTimeout(() => { I.draft(q.value); note.textContent = q.value.trim() ? 'Saved to your trips.' : ''; }, 700); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); el.querySelector('#prompt').requestSubmit(); } });
    el.querySelector('#prompt').addEventListener('submit', e => { e.preventDefault(); if (!q.value.trim()) { q.focus(); return; } begin(); I.draft(q.value); note.textContent = 'Added to your trip. Keep describing it whenever you like.'; clearTimeout(q._r); el._respond && el._respond();
      const text = q.value, btn = e.target.querySelector('button'); btn.disabled = true; note.textContent = 'Finding places…';
      const go = w => { btn.disabled = false; if (!el.contains(q)) return;
        if (w.choose) { note.textContent = 'Which one do you mean? '; w.choose.forEach(c => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pill add'; b.textContent = c.label; b.onclick = async () => { note.textContent = 'Looking up ' + c.label + '…'; const p = await DNA.world.city(c.query); if (!p) { note.textContent = 'Couldn’t load that one. Try another.'; return; } DNA.intentOps.addItem('destinations', { name: p.name }, 'asked'); location.hash = '#/place/' + p.id; }; note.appendChild(b); }); return; }
        (w.names || []).forEach(n => DNA.intentOps.addItem('destinations', { name: n }, 'asked'));
        const either = /\b(like|similar|instead of|or)\b/i.test(text), trip = DNA.intent.current(), cities = [...new Set((trip.destinations || []).map(d => DNA.tripplan.find(d.name)).filter(Boolean))];
        const stay = (msg, to) => { note.textContent = msg + ' '; if (to) { const a = document.createElement('a'); a.href = to; a.textContent = 'Continue anyway'; note.appendChild(a); } };
        const issues = DNA.understand.problemsOf(trip), target = !either && cities.length > 1 ? '#/multi' : !either && cities.length === 1 ? '#/place/' + cities[0].id : '#/explore';
        if (issues.length) return stay(issues.join(' '), target);
        const read = DNA.interpret(text), words = DNA.world.guesses(text);
        if (!cities.length && !w.places.length && !read.signals.length && words.length) return stay('I couldn’t find a destination or preference in “' + text.slice(0, 40) + '”. Try a city name, or describe what you want: warm, food, four days, $900.');
        location.hash = !either && cities.length > 1 ? '#/multi' : !either && cities.length === 1 && w.places.length <= 1 ? '#/place/' + cities[0].id : '#/explore'; };
      (DNA.ai.status().on ? DNA.assist.understand(text).then(r => { if (!r.ok) note.textContent = r.message; }) : Promise.resolve()).then(() => DNA.world.resolve(text)).then(go, () => go({ places: [] })); });
    const fill = t => { q.value = t; fit(); begin(); I.draft(t); clearTimeout(q._r); q._r = setTimeout(() => el._respond && el._respond(), 120); window.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' }); setTimeout(() => { q.focus(); q.setSelectionRange(t.length, t.length); }, reduce() ? 0 : 450); note.textContent = 'Add anything else: dates, budget, who is coming.'; };
    el.addEventListener('click', e => { const f = e.target.closest('[data-fill]'); if (f) return fill(f.dataset.fill); const a = e.target.closest('[data-act]'); if (!a) return; if (a.dataset.act === 'focus') { window.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' }); setTimeout(() => q.focus(), 300); } const res = e.target.closest('[data-resume]'); if (a.dataset.act === 'explore') location.hash = '#/explore'; if (a.dataset.act === 'dates') { window.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' }); setTimeout(() => DNA.chipsUI.openEdit('dates'), 300); } if (a.dataset.act === 'resume') { I.resume(a.dataset.id); render(el, ctx); window.scrollTo(0, 0); } if (a.dataset.act === 'new') { I.startNew(); render(el, ctx); window.scrollTo(0, 0); } }, { signal: DNA.viewEvents && DNA.viewEvents.signal });
    // ---- imagery: the hero responds to recognized intentions ----
    const bg = el.querySelector('#hbg'), insetsEl = el.querySelector('#insets'), cr = el.querySelector('#credit'), reads = el.querySelector('#reads');
    const src = k => `assets/images/hero/${k}.jpg`;
    let comp = { signature: 'default', primary: DNA.imagery.DEFAULT, insets: [] }, idx = 0, rot = null, shown = [];
    const credit = k => { const r = ctx.photos[k], d = HERO.find(h => h[0] === k); cr.innerHTML = r ? `${d ? esc(d[1]) + ' · ' : ''}Photo: <a href="${esc(r.page)}" target="_blank" rel="noopener">${esc((r.author || '').slice(0, 40))}</a> · ${esc(r.license)}` : ''; };
    credit('d-amalfi');
    const swap = (host, k, cls) => { if (host.dataset.k === k) return; const im = new Image(); im.onload = () => { if (host.dataset.pending !== k) return; const n = document.createElement('img'); n.src = src(k); n.alt = ''; n.dataset.k = k; host.appendChild(n); requestAnimationFrame(() => requestAnimationFrame(() => { n.classList.add('on'); [...host.querySelectorAll('img')].forEach(c => { if (c !== n) { c.classList.remove('on'); setTimeout(() => c.remove(), 1900); } }); })); host.dataset.k = k; }; host.dataset.pending = k; im.src = src(k); };
    bg.dataset.k = 'd-amalfi';
    const showPrimary = k => { if (bg.dataset.k === k) return; swap(bg, k); credit(k); };
    const renderInsets = list => {
      const slots = [...insetsEl.children];
      list.forEach((it, i) => { let f = slots[i]; if (!f) { f = document.createElement('figure'); f.className = 'inset i' + i; f.innerHTML = '<div class="iw"></div><figcaption></figcaption>'; insetsEl.appendChild(f); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add('in'))); } swap(f.querySelector('.iw'), it.key); f.querySelector('figcaption').textContent = it.label; });
      slots.slice(list.length).forEach(f => { f.classList.remove('in'); setTimeout(() => f.remove(), 900); });
    };
    const setComp = c => { if (!c || c.signature === comp.signature) return; comp = c; idx = 0; el.querySelector('#hero').dataset.mode = c.mode === 'themed' ? 'themed' : 'default'; showPrimary(c.primary[0]); renderInsets(c.insets); clearInterval(rot); if (!reduce() && c.primary.length > 1) rot = setInterval(() => { idx = (idx + 1) % c.primary.length; showPrimary(c.primary[idx]); }, c.mode === 'themed' ? 11000 : 9000); };
    timers.push({ stop: () => clearInterval(rot) });
    if (!reduce()) { clearInterval(rot); rot = setInterval(() => { if (comp.signature !== 'default') return; idx = (idx + 1) % comp.primary.length; showPrimary(comp.primary[idx]); }, 9000); }
    // the interpreted trip as editable interface (chips and contextual questions)
    const panel = el.querySelector('#panel'), hero = el.querySelector('#hero'); let lastIt = null;
    const briefEl = el.querySelector('#brief'), xgo = el.querySelector('#xgo');
    const refresh = () => { const t = I.current(); if (!t) { hero.classList.remove('active'); DNA.chipsUI.render(null, {}); DNA.brief.render(briefEl, null); xgo.hidden = true; return; } setComp(DNA.imagery.compose(O.view(t, lastIt))); hero.classList.toggle('active', true); DNA.chipsUI.render(t, { text: t.raw, understood: !!(lastIt && lastIt.understood) || (t.interests || []).length + (t.environments || []).length > 0 });
      DNA.brief.render(briefEl, t, {}); xgo.hidden = DNA.brief.rows(t).rows.length < 2; };
    DNA.brief.mount(briefEl, { change: refresh, edit: k => { window.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' }); setTimeout(() => DNA.chipsUI.openEdit(k), reduce() ? 0 : 250); }, explore: () => { location.hash = '#/explore'; } });
    DNA.chipsUI.mount(reads, panel, refresh);
    const respond = () => {
      const txt = q.value;
      if (!txt.trim()) { I.draft(''); lastIt = null; hero.classList.remove('active'); setComp(DNA.imagery.compose(null)); DNA.chipsUI.render(null, {}); DNA.brief.render(briefEl, null); xgo.hidden = true; return; }
      I.draft(txt); lastIt = DNA.interpret(txt); O.apply(lastIt); refresh();
      if (DNA.interpretAsync) DNA.interpretAsync(txt).then(r => { if (r && r.source !== 'rules' && q.value === txt) { lastIt = r; O.apply(r); refresh(); } });
    };
    q.addEventListener('input', () => { clearTimeout(q._r); q._r = setTimeout(respond, 500); });
    if (q.value.trim()) respond();
    // fill() above sets the value programmatically, so respond right after
    el._respond = respond;
    ctx.onScroll(() => scrollY > innerHeight * .55);
  }
  /* Merge an interpretation into the shared tripIntent without overriding fields the user has confirmed. */
  DNA.intentPatch = (it, cur) => { const conf = new Set((cur && cur.confirmed) || []), P = {}, src = Object.assign({}, (cur && cur.sources) || {}); Object.keys(it.patch).forEach(k => { if (conf.has(k)) return; P[k] = it.patch[k]; src[k] = 'written'; }); P.sources = src; P.interpretation = it.signals; P.themes = it.themes; return P; };
  DNA.home = { render, stop: () => { timers.forEach(t => t && t.stop ? t.stop() : clearInterval(t)); timers = []; } };
})();
