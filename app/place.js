/* PRESENTATION: the destination as a personal editorial guide.
   Everything on the page comes from DNA.personalize.compose(place, profile): the hero photograph, what is introduced first,
   the order and wording of the chapters, which trade-offs and practical facts are surfaced, and how neighborhoods are ordered.
   One modular layout system is used for everyone (hero, intro + trade-offs, photo sequence, chapters, practical, neighborhoods);
   the content and hierarchy change, the design system doesn't. "Made for you / Overview" always lets someone step outside their interests. */
(function () {
  const I = DNA.intent, PL = DNA.places, X = DNA.exp, PZ = DNA.personalize, S = DNA.session, CO = DNA.collection, PV = DNA.preview, ST = DNA.stays, IT = DNA.itinerary;
  let CUR = null, LAST = null, MAP = null, MAPIO = null, OFF = null;
  const DIS = new Set();   // proposals the traveler chose to keep as they are, for this visit   // the trip this page is built for (null = overview only, no collecting)
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const D = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
  const SRC = { dna: 'Travel DNA', trip: 'your trip', disc: 'what you picked while exploring', place: 'what it’s known for' };
  const TYPE = { museum: 'Museum', architecture: 'Architecture', historic: 'Historic site', food: 'Food', market: 'Market', cafe: 'Café', beach: 'Beach', nightlife: 'Nightlife', outdoor: 'Outdoors', adventure: 'Adventure', wellness: 'Wellness', shopping: 'Shopping', event: 'Event', tour: 'Local tour', offbeat: 'Off the route', viewpoint: 'Viewpoint', music: 'Live music', neighborhood: 'Neighborhood' };
  const hrs = h => h.length === 2 && h[0] !== h[1] ? `${h[0]}–${h[1]} h` : `${h[0]} h`;
  const cost = c => c.free && !c.usd[1] ? 'Free' : c.free ? `Free to $${c.usd[1]}` : `$${c.usd[0]}–${c.usd[1]}`;
  const envL = e => ({ indoor: 'Indoors', outdoor: 'Outdoors', mixed: 'In and out' }[e]);
  const without = (P, ks) => { if (!ks.length) return P; const w = Object.assign({}, P.weights); ks.forEach(k => delete w[k]); const lenses = P.lenses.filter(l => !ks.includes(l.k)); return Object.assign({}, P, { weights: w, lenses, empty: !lenses.length }); };

  /* the four collection levels: one pressed at a time, pressing it again removes the pick */
  function lv(x) {
    if (!CUR) return ''; const cur = CO.level(CUR.id, x.id);
    return `<div class="x-lv" role="group" aria-label="${esc(x.name)}">${['saved', 'interested', 'booked', 'must'].map(k => { const l = CO.meta && CO.LEVELS.find(q => q.k === k); return `<button type="button" data-a="lvl" data-id="${x.id}" data-v="${k}" aria-pressed="${cur === k}"${k === 'must' ? ` aria-label="Pin ${esc(x.name)} as a priority" title="Pin as a priority"` : ''}>${l.label}</button>`; }).join('')}</div>`;
  }
  const photoOf = x => { const pl = PL.get(x.place); return PL.photos(pl).find(p => p.id === x.photo) || PL.photoFor(pl, x.interests, []).photo; };
  function bar(placeId) {
    if (!CUR) return ''; const es = CO.list(CUR.id, placeId); const V = PV.build(PL.get(placeId), es, PZ.profile(CUR), CO.meta(CUR.id, placeId));
    const warn = DNA.persist.failed() ? '<p class="x-warn" role="alert">We couldn’t save your picks on this device. Storage may be full or blocked, so they’ll be lost when you leave this page.</p>' : '';
    /* one small sticky button: start or open the itinerary */
    const n = es.length, label = V.plan.n ? 'Open itinerary' : 'Start itinerary';
    return `<div class="x-bar x-go${warn ? ' has-warn' : ''}" id="x-bar" role="region" aria-label="Your itinerary">${warn}<a class="btn pri" href="#/plan/${esc(placeId)}">${label}${n ? ` <span class="x-n" aria-label="${n} ${n === 1 ? 'pick' : 'picks'}">${n}</span><span class="x-sr">${n} ${n === 1 ? 'pick' : 'picks'}</span>` : '<span class="x-sr">Pick what you like</span>'}</a></div>`;
  }
  function panel(placeId) {
    const place = PL.get(placeId), P = PZ.profile(CUR), es = CO.list(CUR.id, placeId), V = PV.build(place, es, P, CO.meta(CUR.id, placeId));
    const nDays = P.days || 7;
    const bk = x => { const e = es.find(q => q.id === x.id), sl = e && e.slot; return `<div class="x-bk" role="group" aria-label="When is ${esc(x.name)} booked?"><b>When is it booked?</b><label>Day <select data-f="day">${Array.from({ length: nDays }, (_, i) => `<option value="${i + 1}" ${sl && sl.day === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label><label>Time <input type="time" data-f="start" value="${sl && sl.start ? sl.start : ''}"></label><button type="button" class="btn sec" data-a="bk-save" data-id="${x.id}">${sl ? 'Update' : 'Save'}</button>${sl ? `<button type="button" class="btn sec" data-a="bk-clear" data-id="${x.id}">Clear</button>` : ''}</div>`; };
    const row = (x, lvl) => { const ph = photoOf(x), a = X.area(x.place, x.area); return `<li data-level="${lvl}"><span class="x-pth">${ph ? `<img src="${esc(ph.src)}" alt="">` : ''}</span><div><b>${esc(x.name)}</b><small>${esc(a ? a.name : '')} · ${hrs(x.duration.h)} · ${cost(x.cost)} est.</small></div>${lv(x)}${lvl === 'booked' ? bk(x) : ''}</li>`; };
    const groups = CO.LEVELS.slice().reverse().filter(l => V.by[l.k].length).map(l => `<section aria-label="${l.name}"><h3>${l.name} <small>${V.by[l.k].length}</small></h3><ul class="x-pl">${V.by[l.k].map(x => row(x, l.k)).join('')}</ul></section>`).join('');
    const cap = V.capacity, pct = cap ? Math.min(100, Math.round(V.plan.h[1] / cap.hours * 100)) : 0, lo = cap ? Math.min(100, Math.round(V.plan.h[0] / cap.hours * 100)) : 0;
    return `<div class="x-pvh"><div><p class="x-eye">Your trip so far</p><h2 id="x-pvt">${esc(place.name)}</h2></div><button type="button" class="btn sec" data-a="pv-close">Close</button></div>
      <p class="x-pvnote">${V.plan.n ? `<a class="btn pri" href="#/plan/${esc(placeId)}">Open your itinerary</a>` : 'Add something to start your itinerary.'}</p>
      ${V.empty ? '<p class="x-big">Nothing picked yet.</p>' : `<dl class="x-pvs"><div><dt>In the plan</dt><dd>${V.plan.n}</dd></div><div><dt>Time</dt><dd>${V.plan.n ? PV.fmtH(V.plan.h) : '–'}</dd></div><div><dt>Cost per person</dt><dd>${V.plan.n ? PV.fmtC(V.plan.usd) : '–'}<small>est., experiences only</small></dd></div>${V.stay ? `<div><dt>Stay</dt><dd>${PV.fmtC(V.stay.total)}<small>${esc(V.stay.name)} in ${esc(V.stay.area)}, ${V.stay.nights} nights, est.</small></dd></div>` : ''}${cap ? `<div><dt>Days available</dt><dd>${cap.days}<small>about ${Math.round(cap.hours)} h at your pace</small></dd></div>` : ''}</dl>
      ${cap && V.plan.n ? `<div class="x-meter" role="img" aria-label="Planned time ${PV.fmtH(V.plan.h)} of about ${Math.round(cap.hours)} hours available"><span class="lo" style="width:${lo}%"></span><span class="hi" style="width:${Math.max(0, pct - lo)}%"></span></div>` : ''}
      ${V.counts.saved ? `<p class="x-pvnote">${V.counts.saved} saved ${V.counts.saved === 1 ? 'idea isn’t' : 'ideas aren’t'} counted. Adding ${V.counts.saved === 1 ? 'it' : 'them'} would make ${PV.fmtH(V.withSaved.h)} and ${PV.fmtC(V.withSaved.usd)}.</p>` : ''}
      ${V.insights.length ? `<section class="x-ins" aria-labelledby="x-pi"><h3 id="x-pi">Worth keeping in mind</h3><ul>${V.insights.map(i => `<li class="${i.tone}"><b>${esc(i.title)}</b><p>${esc(i.text)}</p></li>`).join('')}</ul></section>` : ''}
      ${V.groups && V.groups.length ? `<section class="x-gt" aria-labelledby="x-gtt"><h3 id="x-gtt">Getting around <small>approximate</small></h3><p class="x-hint">${V.base ? `Times are from ${esc(V.base.name)}, where you’d stay.` : 'Choose where you’ll stay, under “Where to stay”, to see times from your door.'} Picks that sit close together are grouped.</p><ul class="x-gl">${V.groups.map(g => `<li><b>${esc(g.label)}</b>${g.outside ? ' <small>day trip</small>' : ''}<span>${g.items.length} ${g.items.length === 1 ? 'pick' : 'picks'}</span><p>${g.order.map(x => esc(x.name.split(/[:,]/)[0])).join(' → ')}</p>${g.fromBase ? `<p class="x-leg">From ${esc(V.base.name)}: ${esc(g.fromBase.text)}</p>` : ''}${g.inner[1] ? `<p class="x-leg">Between these: about ${g.inner[0]}–${g.inner[1]} min in all</p>` : ''}</li>`).join('')}</ul><p class="x-src">Estimated from straight-line distance, a detour allowance and typical speeds. Not live routing, timetables or traffic.</p></section>` : ''}
      ${V.plan.n || V.counts.booked ? draftHtml(place, P, es, CO.meta(CUR.id, placeId)) : ''}
      ${groups}
      ${V.areas.length > 1 ? `<section class="x-pa" aria-labelledby="x-pat"><h3 id="x-pat">By area</h3><ul>${V.areas.map(a => `<li><b>${esc(a.name)}</b>${a.outside ? ' <small>day trip</small>' : ''}<span>${a.n} ${a.n === 1 ? 'pick' : 'picks'}${a.plan ? ' · ' + PV.fmtH(a.h) : ''}</span></li>`).join('')}</ul></section>` : ''}`}
      <p class="x-src">Prototype data as of ${esc(X.asOf)}. Times, costs and hours are estimates; “Booked” is your own statement and isn’t verified.</p>`;
  }

  /* ---- where to stay: neighborhoods as a base, with approximate times to the picks ---- */
  const short = n => n.split(/[:,]/)[0];
  const FILTER = { type: '', max: 0, vibe: '' };   // for this visit only
  const traits = a => [a.walk === 1 ? 'Walkable' : a.walk === 3 ? 'Hilly' : '', a.noise <= .35 ? 'Quiet' : a.noise >= .6 ? 'Nightlife' : ''].filter(Boolean);
  /* a photo of something that is really in this neighborhood, named so nobody mistakes what it shows; otherwise a plain color block */
  /* real pictures of the neighborhood, from its Wikipedia page. Otherwise a picture only if it belongs to this area alone. */
  const WIKI = { lisbon: { baixa: 'Lisbon Baixa', alfama: 'Alfama', 'bairro-alto': 'Bairro Alto', belem: 'Belém (Lisbon)', alcantara: 'Alcântara (Lisbon)', avenidas: 'Avenidas Novas', east: 'Marvila, Lisbon' } };
  Object.assign(WIKI, {"kyoto": {"center": "Kyoto", "gion": "Gion", "arashiyama": "Arashiyama"}, "berlin": {"center": "Mitte", "kreuzberg": "Kreuzberg", "prenzlauer": "Prenzlauer Berg", "charlottenburg": "Charlottenburg"}, "copenhagen": {"center": "Indre By", "vesterbro": "Vesterbro, Copenhagen", "norrebro": "Nørrebro", "frederiksberg": "Frederiksberg"}, "cdmx": {"center": "Historic center of Mexico City", "roma": "Colonia Roma", "coyoacan": "Coyoacán", "polanco": "Polanco, Mexico City"}, "marrakech": {"center": "Jemaa el-Fnaa", "medina": "Medina of Marrakesh", "gueliz": "Gueliz", "kasbah": "Kasbah of Marrakesh"}, "hoian": {"center": "Japanese Covered Bridge", "oldtown": "Hội An", "anbang": "An Bàng Beach", "camthanh": "Cẩm Thanh"}, "ubud": {"center": "Ubud Palace", "penestanan": "Ubud", "tegallalang": "Tegallalang"}, "amalfi": {"center": "Amalfi Coast", "amalfi-town": "Amalfi", "positano": "Positano", "ravello": "Ravello"}, "tuscany": {"center": "Tuscany", "siena": "Siena", "lucca": "Lucca", "pienza": "Pienza"}, "dolomites": {"center": "Dolomites", "bolzano": "Bolzano", "ortisei": "Urtijëi", "cortina": "Cortina d'Ampezzo"}, "sicily": {"center": "Val di Noto", "ortigia": "Ortygia", "noto": "Noto", "ragusa": "Ragusa, Sicily"}, "lofoten": {"center": "Lofoten", "svolvaer": "Svolvær", "reine": "Reine", "henningsvaer": "Henningsvær"}, "w-2988507": {"center": "1st arrondissement of Paris", "marais": "Le Marais", "saint-germain": "Saint-Germain-des-Prés", "montmartre": "Montmartre"}, "w-3169070": {"center": "Historic centre of Rome", "trastevere": "Trastevere", "monti": "Monti (rione of Rome)", "prati": "Prati"}, "w-1850147": {"center": "Tokyo", "shinjuku": "Shinjuku", "asakusa": "Asakusa", "shibuya": "Shibuya"}, "w-2643743": {"center": "City of Westminster", "soho": "Soho", "south-bank": "South Bank", "bloomsbury": "Bloomsbury"}});
  const PICK = {};   // stay type chosen on each card, for this visit
  const SHOTS = {};
  const areaShot = (placeId, areaId) => {
    if (WIKI[placeId]) return null; const all = X.list(placeId);
    for (const x of all) { if (x.area !== areaId || all.some(y => y.photo === x.photo && y.area !== areaId)) continue; const ph = PL.photos(PL.get(placeId)).find(p => p.id === x.photo); if (ph) return { src: ph.src, of: x.name.split(/[:,]/)[0] }; }
    return null;
  };
  const shotHtml = (s, name, placeId, areaId) => { const w = placeId && WIKI[placeId] && WIKI[placeId][areaId]; return `<div class="nb-pic"${w ? ` data-wiki="${esc(w)}"` : ''}>${s ? `<img src="${esc(s.src)}" alt="${esc(s.of)}" loading="lazy" data-drop><span>${esc(s.of)}</span>` : `<i aria-hidden="true">${esc(name.charAt(0))}</i>`}</div>`; };
  function loadShots(root) {
    root.querySelectorAll('.nb-pic[data-wiki]').forEach(async box => {
      const title = box.dataset.wiki; box.removeAttribute('data-wiki');
      try {
        SHOTS[title] = SHOTS[title] || fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title)).then(r => r.json());
        const d = await SHOTS[title], src = d.thumbnail && d.thumbnail.source, page = d.content_urls && d.content_urls.desktop.page;
        if (!src || !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(src) || !/^https:\/\/en\.wikipedia\.org\//.test(page || '')) return;
        box.innerHTML = `<img src="${esc(src)}" alt="${esc(d.title)}"><a href="${esc(page)}" target="_blank" rel="noopener noreferrer">Wikipedia</a>`;
      } catch (e) { delete SHOTS[title]; }
    });
  }
  const stayLinks = (place, area, kind) => DNA.booking ? DNA.booking.stayUrls(place.name, place.country, area, CUR, kind).map(([n, u]) => DNA.booking.link(u, n)).join('') : '';
  function stayCard(r, i, ov, m) {
    const place = LAST.place, isBase = m.base === r.id, types = r.types, low = Math.min(...types.map(t => t.nightly[0])), want = PICK[r.id] || FILTER.type || (isBase && m.stayType) || '', top = types.find(t => t.key === want) || types[0];
    const tags = traits(r.area), from = r.near ? r.near.per.slice(0, 3).map(q => `<li>${esc(short(X.get(q.id).name))}: ${esc(q.e.text.replace('about ', '~'))}</li>`).join('') : '';
    return `<li class="x-st nb ${isBase ? 'base' : ''}" id="x-st-${r.id}" data-types="${types.map(t => t.key).join(' ')}" data-min="${low}" data-tags="${tags.join(' ')}">${shotHtml(areaShot(place.id, r.id), r.name, place.id, r.id)}<div class="nb-tx">
      ${!ov && i === 0 ? '<p class="x-bd"><span>Best for you</span></p>' : ''}<b class="nb-n">${esc(r.name)}</b><p class="nb-d">${esc(r.blurb)}</p>
      <ul class="hl">${tags.map(t => `<li>${t}</li>`).join('')}</ul>
      <p class="nb-pr">$${top.nightly[0]}–${top.nightly[1]} <i>a night, ${esc(top.name.toLowerCase())}, est.</i></p>${r.transit ? `<p class="nb-tr">${esc(r.transit)}</p>` : ''}
      <button type="button" class="btn ${isBase ? 'pri' : 'sec'}" data-a="base" data-id="${r.id}" aria-pressed="${isBase}">${isBase ? '✓ Staying here' : 'Stay in this area'}</button>
      <details class="nb-more"><summary>Places to stay</summary>
        <div class="x-sty" role="group" aria-label="Type of stay in ${esc(r.name)}">${types.map(t => `<button type="button" data-a="stype" data-area="${r.id}" data-v="${t.key}" aria-pressed="${top.key === t.key}"><b>${esc(t.name)}</b><span>$${t.nightly[0]}–${t.nightly[1]} est.</span></button>`).join('')}</div>
        ${r.weigh.length ? `<ul class="x-sw">${r.weigh.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${from ? `<ul class="nb-from">${from}</ul>` : ''}
        ${r.airport ? `<p class="nb-air">Airport: ${esc(r.airport.text.replace('about ', '~'))}</p>` : ''}<p class="nb-for">Links for: ${esc(top.name.toLowerCase())} in ${esc(r.name)}</p><div class="bk-ls">${stayLinks(place, r.name, top.key)}</div></details></div></li>`;
  }
  const opt = (v, label, cur) => `<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${label}</option>`;
  const filterBar = () => `<div class="nb-f" role="group" aria-label="Filter neighborhoods"><label>Type <select data-nb="type">${opt('', 'Any', FILTER.type)}${Object.entries(ST.TYPES).map(([k, t]) => opt(k, t.name, FILTER.type)).join('')}</select></label><label>Nightly <select data-nb="max">${opt(0, 'Any', FILTER.max)}${[50, 100, 150, 250].map(n => opt(n, 'From under $' + n, FILTER.max)).join('')}</select></label><label>Feel <select data-nb="vibe">${opt('', 'Any', FILTER.vibe)}${['Walkable', 'Quiet', 'Nightlife'].map(v => opt(v, v, FILTER.vibe)).join('')}</select></label></div>`;
  function filterStays(root) {
    let shown = 0;
    root.querySelectorAll('.x-stl > li').forEach(li => { const ok = (!FILTER.type || li.dataset.types.split(' ').includes(FILTER.type)) && (!FILTER.max || +li.dataset.min < FILTER.max) && (!FILTER.vibe || li.dataset.tags.split(' ').includes(FILTER.vibe)); li.hidden = !ok; if (ok) shown++; });
    const none = root.querySelector('.nb-none'); if (none) none.hidden = shown > 0;
  }
  addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.nb; if (!k) return; FILTER[k] = k === 'max' ? +e.target.value : e.target.value; if (k === 'type') { Object.keys(PICK).forEach(x => delete PICK[x]); dispatchEvent(new CustomEvent('ta:stays')); } else filterStays(e.target.closest('#x-stay')); });
  function staysSection(place, P, ov, C) {
    LAST = { place, P, ov, C };
    if (!ST.has(place.id)) return C.areas.length ? `<section class="x-areas x-stay" aria-labelledby="x-at"><h2 id="x-at">Where to stay</h2><ul class="x-stl">${C.areas.slice(0, 6).map(a => `<li class="x-st nb">${shotHtml(areaShot(place.id, a.id), a.name)}<div class="nb-tx"><b class="nb-n">${esc(a.name)}</b><p class="nb-d">${esc(a.blurb || a.feel)}</p><details class="nb-more"><summary>Places to stay</summary><div class="bk-ls">${stayLinks(place, a.name)}</div></details></div></li>`).join('')}</ul></section>` : `<section class="x-areas" aria-labelledby="x-at"><h2 id="x-at">Where to stay</h2><div class="bk-ls">${stayLinks(place, null)}</div></section>`;
    const es = CUR ? CO.list(CUR.id, place.id) : [], m = CUR ? CO.meta(CUR.id, place.id) : { base: null, stayType: null }, rk = ST.rank(place, P, { picks: es, type: m.stayType }).slice(0, 6);
    setTimeout(() => { const s = document.getElementById('x-stay'); if (s) { filterStays(s); loadShots(s); } }, 0);
    return `<section class="x-areas x-stay" id="x-stay" aria-labelledby="x-at"><h2 id="x-at">Where to stay</h2>${filterBar()}
      <ul class="x-stl">${rk.map((r, i) => stayCard(r, i, ov, m)).join('')}</ul><p class="nb-none" hidden>No neighborhood matches. Try “Any”.</p>
      <div class="x-stmap" id="x-stmap" role="region" aria-label="Map of neighborhoods and your picks"></div></section>`;
  }
  function drawMap(el) {
    if (MAPIO) { MAPIO.disconnect(); MAPIO = null; } if (MAP) { MAP.remove(); MAP = null; }
    const box = el.querySelector('#x-stmap'); if (!box || !LAST || !ST.has(LAST.place.id)) return;
    if (typeof L === 'undefined') { box.innerHTML = '<p class="x-mapnote">The map couldn’t be loaded. The list below has the same information.</p>'; return; }
    const build = () => {
      const { place, P } = LAST, es = CUR ? CO.list(CUR.id, place.id) : [], m = CUR ? CO.meta(CUR.id, place.id) : {}, rk = ST.rank(place, P, { picks: es, type: m.stayType }).slice(0, 6), pts = [];
      MAP = L.map(box, { scrollWheelZoom: false, zoomSnap: .5 }); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 16, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(MAP);
      rk.forEach((r, i) => { const label = `${i + 1}. ${r.name}${m.base === r.id ? ', your base' : ''}`; pts.push([r.area.lat, r.area.lng]);
        L.marker([r.area.lat, r.area.lng], { icon: L.divIcon({ className: 'mkw', html: `<span class="mk ${m.base === r.id ? 'sel' : ''}"><b>${i + 1}</b></span>`, iconSize: [38, 38], iconAnchor: [19, 19] }), title: label, alt: label, keyboard: true, zIndexOffset: m.base === r.id ? 1000 : 0 }).addTo(MAP).on('click', () => { const c = el.querySelector('#x-st-' + r.id); if (c) c.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'center' }); }); });
      es.forEach(e => { const x = X.get(e.id); if (!x || x.place !== place.id) return; const A = X.area(x.place, x.area); if (A && A.outside) return; pts.push([x.lat, x.lng]);
        L.marker([x.lat, x.lng], { icon: L.divIcon({ className: 'mkw', html: `<span class="pd l-${e.level}"></span>`, iconSize: [16, 16], iconAnchor: [-8, -6] }), title: `${x.name} (${CO.meta ? e.level : ''})`, alt: x.name, keyboard: false }).addTo(MAP); });
      if (pts.length) MAP.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 14, animate: false });
    };
    if ('IntersectionObserver' in window) { MAPIO = new IntersectionObserver(en => { if (en.some(x => x.isIntersecting)) { MAPIO.disconnect(); MAPIO = null; build(); } }, { rootMargin: '300px' }); MAPIO.observe(box); } else build();
  }

  /* ---- draft plan: days with times, problems, and proposals that only apply when the traveler says so ---- */
  const SEVL = { error: 'Needs attention', warn: 'Worth a look', info: 'Good to know' };
  function draftHtml(place, P, es, m) {
    if (!m.draft) return `<section class="x-dr" aria-labelledby="x-dr-h"><h3 id="x-dr-h" tabindex="-1">Draft plan</h3><p class="x-hint">A first draft of your days. Nothing is booked.</p><button type="button" class="btn pri" data-a="dr-on">Build a draft plan</button></section>`;
    const R = IT.build({ place, profile: P, entries: es, meta: m }), D = R.draft, byS = s => R.issues.filter(i => i.severity === s), props = R.proposals.filter(p => !DIS.has(p.id));
    const tl = D.totals, hh = n => `${Math.round(n / 6) / 10} h`, tr = tl.travelMin[1] ? `about ${hh(tl.travelMin[0])}–${hh(tl.travelMin[1])} getting around` : '';
    const pinned = id => { const e = es.find(q => q.id === id); return e && e.slot && e.slot.kind === 'pinned' ? e.slot : null; };
    return `<section class="x-dr" aria-labelledby="x-dr-h"><div class="x-drh"><h3 id="x-dr-h" tabindex="-1">Draft plan <small>approximate</small></h3><span class="x-drb"><a class="btn pri" href="#/plan/${esc(place.id)}" data-a="open-plan">Open your itinerary</a><button type="button" class="btn sec" data-a="dr-off">Hide draft</button></span></div>
      <p class="x-hint">${D.inputs.days} days${D.inputs.assumedDays ? ' (assumed: your trip has no length yet)' : ''} at ${D.inputs.pace === 'slow' ? 'an unhurried' : D.inputs.pace === 'fast' ? 'a full' : 'a balanced'} pace${D.inputs.base ? ', from ' + esc(X.area(place.id, D.inputs.base).name) : ', with no base chosen'}. ${hh(tl.activityMin)} of activities${tr ? ', ' + tr : ''}; experiences about ${PV.fmtC(tl.costUsd)}${tl.stay ? ` and the stay ${PV.fmtC(tl.stay.total)}` : ''} per person, estimated.</p>
      <label class="x-dow">Your trip starts on a <select data-f="dow" data-a="dow"><option value="">I’m not sure yet</option>${IT.DOW.map((d, i) => `<option value="${i}" ${m.startDow === i ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      ${['error', 'warn', 'info'].map(sv => byS(sv).length ? `<div class="x-is ${sv}"><h4>${SEVL[sv]}</h4><ul>${byS(sv).map(i => `<li>${esc(i.text)}</li>`).join('')}</ul></div>` : '').join('')}
      ${props.length ? `<div class="x-pr"><h4>Ways to fix it <small>nothing changes until you choose</small></h4><ul>${props.map(p => `<li><b>${esc(p.title)}</b><p>${esc(p.text)}</p>${p.effect ? `<p class="x-eff">${p.effect.errors[1] < p.effect.errors[0] ? `Clears ${p.effect.errors[0] - p.effect.errors[1]} of ${p.effect.errors[0]} ${p.effect.errors[0] === 1 ? 'problem' : 'problems'}${p.effect.warnings[1] < p.effect.warnings[0] ? ' and ' + (p.effect.warnings[0] - p.effect.warnings[1]) + (p.effect.warnings[0] - p.effect.warnings[1] === 1 ? ' warning' : ' warnings') : ''}` : p.effect.warnings[1] < p.effect.warnings[0] ? `Clears ${p.effect.warnings[0] - p.effect.warnings[1]} ${p.effect.warnings[0] - p.effect.warnings[1] === 1 ? 'warning' : 'warnings'}` : 'Resolves this one'}.</p>` : ''}${p.kind === 'tell' ? '' : `<div class="x-pa2"><button type="button" class="btn pri" data-a="prop" data-id="${esc(p.id)}">Apply this</button><button type="button" class="btn sec" data-a="prop-keep" data-id="${esc(p.id)}">Keep as it is</button></div>`}</li>`).join('')}</ul></div>` : ''}
      <ol class="x-days">${D.days.map(d => `<li class="x-day ${d.dayTrip ? 'trip' : ''}"><h4>Day ${d.n}${d.dowName ? ' · ' + d.dowName : ''}${d.label ? ' · ' + esc(d.label) : ''}${d.dayTrip ? ' <small>day trip</small>' : ''}</h4>${d.items.length ? `<ul>${d.items.map(i => i.kind === 'meal' ? `<li class="meal"><time>${i.start}–${i.end}</time> Lunch <small>free time</small></li>` : `<li class="${i.protected ? 'prot' : ''}">${i.travel ? `<p class="x-trv">${esc(i.travel.text.replace('about ', '~'))}${i.travel.from === 'base' ? ' from your base' : ''}</p>` : ''}<div><time>${i.start}–${i.end}</time> <b>${esc(i.name)}</b>${i.protected ? ` <span class="x-tag">Booked by you${i.confirmed ? '' : ' · time needed'}</span>` : i.level === 'must' ? ' <span class="x-tag m">Pinned</span>' : ''}${pinned(i.id) ? ' <span class="x-tag">Pinned</span>' : ''}</div>${i.protected ? '' : pinned(i.id) ? `<button type="button" class="x-lk" data-a="unpin" data-id="${i.id}">Unpin</button>` : `<button type="button" class="x-lk" data-a="pin" data-id="${i.id}" data-day="${d.n}">Keep on day ${d.n}</button>`}</li>`).join('')}</ul>` : '<p class="x-hint">Nothing planned. Room for whatever you find.</p>'}</li>`).join('')}</ol>
      ${D.unscheduled.length ? `<div class="x-is error"><h4>Left out for now</h4><ul>${D.unscheduled.map(u => `<li>${esc(u.name.split(/[:,]/)[0])}</li>`).join('')}</ul></div>` : ''}
      <p class="x-src">${esc(D.provenance.note)}</p></section>`;
  }
  function card(x, why, o) {
    const pl = PL.get(x.place), ph = PL.photos(pl).find(p => p.id === x.photo) || PL.photoFor(pl, x.interests, []).photo, area = X.area(x.place, x.area);
    const hrsT = x.hours.open ? `${x.hours.open}–${x.hours.close}${x.hours.closed.length ? ', closed ' + x.hours.closed.map(d => D[d]).join(' and ') : ''}` : '';
    return `<article class="x-card ${o && o.cls || ''}" id="x-${x.id}" data-exp="${x.id}" data-level="${CUR ? CO.level(CUR.id, x.id) || '' : ''}"><div class="x-pic">${ph ? `<img src="${esc(ph.src)}" alt="" loading="lazy" data-drop>` : ''}<span class="x-type">${TYPE[x.type] || x.type}</span></div>
      <div class="x-tx"><h3>${esc(x.name)}</h3>${why ? `<p class="x-why">${esc(why)}</p>` : ''}<p class="x-d">${esc(x.description)}</p>
      ${lv(x)}<ul class="x-f" aria-label="Key facts"><li><span>Time</span>${hrs(x.duration.h)}</li><li><span>Cost</span>${cost(x.cost)} <i>est.</i></li><li><span>Area</span>${esc(area ? area.name : '')}</li></ul>
      ${DNA.booking ? DNA.booking.link(DNA.booking.reviewUrl(x.name.split(/[:,]/)[0], pl.name), 'Reviews', 'x-rv') : ''}
      <details class="x-more"><summary>Hours, booking and getting there</summary><dl>
        <dt>Typical hours</dt><dd>${esc(hrsT)}</dd><dt>Booking</dt><dd>${{ none: 'Usually no booking needed', advised: 'Booking ahead is advisable', required: 'Needs booking in advance' }[x.reservation]}</dd>
        ${x.season !== 'year-round' ? `<dt>Season</dt><dd>${esc(x.season)}</dd>` : ''}<dt>Accessibility</dt><dd>${{ good: 'Generally good', mixed: 'Mixed', limited: 'Limited', unknown: 'Unknown' }[x.access.level]}${x.access.note ? '. ' + esc(x.access.note) : ''}</dd><dt>Getting there</dt><dd>${esc(x.transport)}</dd></dl>
        <p class="x-src">Estimates. Check before you go.</p></details></div></article>`;
  }
  function chapter(c, i, cls) {
    const n = c.items.length, lay = n === 1 ? 'one' : i % 3 === 0 ? 'lead' : i % 3 === 1 ? 'trio' : 'rows';
    return `<section class="x-ch c${i % 3} ${cls || ''}" style="--k:${i}" aria-labelledby="ch-${i}"><header><span class="x-no" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><div><h2 id="ch-${i}">${esc(c.headline)}</h2></div></header><div class="x-items ${lay}">${c.items.map((it, j) => card(it.x, it.why, { cls: j === 0 && lay === 'lead' ? 'first' : '' })).join('')}</div></section>`;
  }
  function html(C, st, opts) {
    const p = C.place, P = C.profile, ov = P.general, hero = C.hero && C.hero.photo, wow = C.unexpected;
    const lensChips = (opts.lenses || []).map(l => `<button type="button" class="x-chip" data-a="lens" data-k="${l.k}" aria-pressed="${!st.off.includes(l.k)}">${esc(l.label)}</button>`).join('');
    const facts = C.practical.slice(0, 3).map(f => `<li><span>${esc(f.label)}</span>${esc(f.value)}</li>`).join('');
    return `<section class="x-hero" aria-label="${esc(p.name)}"><div class="x-media" id="x-media">${hero ? `<img src="${esc(hero.src)}" alt="">` : ''}</div><div class="x-scrim"></div>
      <div class="x-hin"><a class="x-back" href="#/explore">← Back to places</a><p class="x-kick">${esc(p.country)} · ${esc(p.area)}</p><h1 class="x-name" id="x-name" tabindex="-1">${esc(p.name)}</h1><p class="x-sub">${esc(p.line)}</p>${C.plannable ? `<p class="x-autow"><button type="button" class="btn pri x-auto" data-auto="${p.id}">Build my itinerary</button></p>` : ''}
        <div class="x-ctl"><div class="x-seg" role="group" title="Made for you follows your trip. Overview shows the place as it is." aria-label="How to present ${esc(p.name)}"><button type="button" data-a="mode" data-v="you" aria-pressed="${st.mode !== 'overview'}" ${opts.noTrip ? 'disabled' : ''}>Made for you</button><button type="button" data-a="mode" data-v="overview" aria-pressed="${st.mode === 'overview'}">Overview</button></div>
        ${!ov && lensChips ? `<details class="x-tune"><summary>Adjust</summary><div class="x-lenses" role="group" aria-label="What this page shows first">${lensChips}</div></details>` : ''}</div></div>
      <ul class="x-facts">${facts}</ul></section>
    <section class="x-intro"><div class="x-itx"><p class="x-big">${esc(C.intro.text)}</p>${C.intro.lead ? `<p class="x-lead">${esc(C.intro.lead)}</p>` : ''}</div>
      ${C.tradeoffs.length ? `<aside class="x-weigh" aria-labelledby="x-wt"><h2 id="x-wt">Worth knowing</h2>${C.tradeoffs.map(t => `<div class="x-tr">${t.title === 'Worth knowing' ? '' : `<b>${esc(t.title)}</b>`}<p>${esc(t.text)}</p>${t.help ? `<p class="x-help">${esc(t.help)}</p>` : ''}</div>`).join('')}</aside>` : ''}</section>
    ${C.photos.length > 2 ? `<section class="x-seq n${Math.min(5, C.photos.length)}" aria-label="Photographs">${C.photos.slice(0, 5).map((f, i) => { const e = X.all.find(x => x.photo === f.id && x.place === p.id); return `<figure class="s${i}"><img src="${esc(f.src)}" alt="" loading="lazy" data-drop>${e ? `<figcaption><a href="#x-${e.id}" data-a="jump" data-id="${e.id}">${esc(e.name)}</a></figcaption>` : ''}</figure>`; }).join('')}</section>` : ''}
    ${C.plannable ? C.chapters.map((c, i) => chapter(c, i)).join('') : fallback(p, P)}
    ${wow.length ? `<section class="x-ch x-wild" aria-labelledby="ch-wild"><header><span class="x-no" aria-hidden="true">+</span><div><h2 id="ch-wild">Something different</h2></div></header><div class="x-items ${wow.length === 1 ? 'one' : 'duo'}">${wow.map(w => card(w.x, '', {})).join('')}</div></section>` : ''}
    <section class="x-prac" aria-labelledby="x-pt"><h2 id="x-pt">Good to know</h2><dl>${C.practical.map(f => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl><p class="x-src">Typical conditions, not live.</p></section>
    ${staysSection(p, P, ov, C)}
    <footer class="x-foot"><div class="x-cta"><a class="btn sec" href="#/explore">Back to places</a>${opts.noTrip ? '' : `<button type="button" class="btn pri" data-a="choose" data-pid="${p.id}">${opts.chosen ? 'Chosen for this trip' : 'Choose ' + esc(p.name) + ' for this trip'}</button>`}</div><p class="x-src">Prices and hours are estimates.</p>
      <details><summary>Photo credits</summary><ul>${[...new Map(PL.photos(p).filter(f => f.credit).map(f => [f.credit.page, f.credit])).values()].map(c => `<li><a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.title.replace('File:', ''))}</a> · ${esc(c.author)} · ${esc(c.license)}</li>`).join('')}</ul></details></footer>
    ${CUR && C.plannable ? bar(p.id) + '<dialog class="x-pv" id="x-pv" aria-labelledby="x-pvt"></dialog>' : ''}`;
  }
  function fallback(p, P) {
    const acts = p.activities.slice().sort((a, b) => (P.weights[b.i] || 0) - (P.weights[a.i] || 0));
    return `<section class="x-ch c0 x-plain"><header><span class="x-no" aria-hidden="true">01</span><div><h2>What people come for</h2></div></header><ul class="x-list">${acts.map(a => `<li>${esc(a.n)}</li>`).join('')}</ul></section>`;
  }

  function build(place, t, st, opts) {
    const P0 = t ? PZ.profile(t) : PZ.general(place), P = st.mode === 'overview' || !t ? PZ.general(place) : without(P0, st.off);
    const C = PZ.compose(place, P); return { C, P0 };
  }
  function render(el, id, opts) {
    opts = opts || {}; const place = PL.get(id), t = opts.trip !== undefined ? opts.trip : I.current();
    el.className = 'page placepage'; if (!place) { el.innerHTML = `<div class="wrap fade pad"><h1>We couldn’t find that place</h1><p><a class="btn pri" href="#/explore">Back to places</a></p></div>`; return; }
    const rec = t && S && !opts.preview ? (S.get(t.id).explore || {})[id] : null, st = Object.assign({ mode: t ? 'you' : 'overview', off: [] }, opts.state || rec || {});
    CUR = t || null;
    const dlg = () => el.querySelector('#x-pv');
    const refreshStay = () => {
      const cur = el.querySelector('#x-stay'); if (!cur || !LAST) return; const ae = document.activeElement, k = ae && cur.contains(ae) ? ae.dataset.a + (ae.dataset.id || '') + (ae.dataset.v || '') : '';
      cur.outerHTML = staysSection(LAST.place, LAST.P, LAST.ov, LAST.C); drawMap(el);
      if (k) { const n = [...el.querySelectorAll('#x-stay [data-a]')].find(x => x.dataset.a + (x.dataset.id || '') + (x.dataset.v || '') === k); if (n) n.focus({ preventScroll: true }); }
    };
    const reDialog = () => {
      const d = dlg(); if (!d || !d.open) return; const ae = document.activeElement, k = ae && ae.dataset && ae.dataset.a ? ae.dataset.a + (ae.dataset.id || '') + (ae.dataset.v || '') : '', top = d.scrollTop;
      d.innerHTML = panel(place.id); const n = k && [...d.querySelectorAll('[data-a]')].find(x => x.dataset.a + (x.dataset.id || '') + (x.dataset.v || '') === k);
      (n || (/^(prop|pin|unpin|dr|dow|bk)/.test(k) && d.querySelector('#x-dr-h')) || d.querySelector('[data-a="pv-close"]')).focus({ preventScroll: true }); d.scrollTop = top;
    };
    let pvFrom = null;
    const openPv = from => { pvFrom = from; const d = dlg(); d.innerHTML = panel(place.id); d.dataset.from = ''; if (!d.open) d.showModal(); d.querySelector('[data-a="pv-close"]').focus({ preventScroll: true }); };
    const backTo = () => { const ob = pvFrom && el.querySelector(pvFrom); if (ob) ob.focus({ preventScroll: true }); };
    if (window.__taStays) removeEventListener('ta:stays', window.__taStays);
    addEventListener('ta:stays', window.__taStays = () => { if (el.querySelector('#x-stay')) refreshStay(); });
    const refreshBar = () => { const b = el.querySelector('#x-bar'); if (b) b.outerHTML = bar(place.id); reDialog(); };
    /* what a proposal asks for, applied to the stored trip only when the traveler chose it. Booked picks are never touched. */
    const applyChanges = (changes) => {
      const touched = [];
      changes.forEach(c => {
        const lvl = c.id ? CO.level(CUR.id, c.id) : null;
        if (c.op === 'pin' && lvl && lvl !== 'booked') { CO.setSlot(CUR.id, c.id, { day: c.day, start: c.start || null }); touched.push(c.id); }
        else if (c.op === 'demote' && lvl && lvl !== 'booked' && lvl !== 'saved') { CO.set(CUR.id, c.id, 'saved'); touched.push(c.id); }
        else if (c.op === 'days') { DNA.intentOps.setScalar('durationDays', c.n, 'edited'); CUR = I.current() || CUR; }
        else if (c.op === 'stay') CO.setMeta(CUR.id, place.id, { stayType: c.type });
      });
      touched.forEach(id => { el.querySelectorAll(`[data-a="lvl"][data-id="${id}"]`).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === CO.level(CUR.id, id)))); const c = el.querySelector('#x-' + id); if (c) c.dataset.level = CO.level(CUR.id, id) || ''; });
      refreshStay(); refreshBar();
    };
    const sync = (id) => {
      const lvl = CO.level(CUR.id, id);
      el.querySelectorAll(`[data-a="lvl"][data-id="${id}"]`).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === lvl)));
      const c = el.querySelector(`#x-${id}`); if (c) c.dataset.level = lvl || '';
      refreshStay();
      const b = el.querySelector('#x-bar'); if (b) b.outerHTML = bar(id && X.get(id) ? X.get(id).place : place.id);
      reDialog();
    };
    const paint = (first) => {
      const { C, P0 } = build(place, t, st, opts), chosen = t && t.chosen && t.chosen.id === id;
      el.innerHTML = html(C, st, { lenses: P0.lenses.slice(0, 5), noTrip: !t, chosen });
      el.classList.toggle('in', true); drawMap(el);
      const nm = el.querySelector('#x-name'); if (first && !opts.preview) { nm.focus({ preventScroll: true }); }
    };
    const save = () => { if (t && S && !opts.preview) S.update(t.id, r => { r.explore = r.explore || {}; r.explore[id] = { mode: st.mode, off: st.off.slice() }; }); };
    el.onchange = e => { const t2 = e.target; if (t2 && t2.dataset && t2.dataset.a === 'dow' && CUR) { CO.setMeta(CUR.id, place.id, { startDow: t2.value === '' ? null : +t2.value }); reDialog(); } };
    const syncAll = () => { el.querySelectorAll('[data-a="lvl"]').forEach(b => { if (!b.closest('#x-pv')) b.setAttribute('aria-pressed', String(b.dataset.v === CO.level(CUR.id, b.dataset.id))); }); el.querySelectorAll('.x-card').forEach(c => { c.dataset.level = CO.level(CUR.id, c.dataset.exp) || ''; }); refreshStay(); refreshBar(); };
    if (OFF) OFF(); OFF = DNA.persist.on(ev => {
      if (!el.isConnected || !el.querySelector('.x-hero')) { if (OFF) { OFF(); OFF = null; } return; }
      if (!CUR) return; if (ev.type === 'external') { CUR = I.current() || CUR; syncAll(); } else if (ev.type === 'error' || ev.type === 'ok') refreshBar();
    });
    paint(true); save();
    el.onclick = e => {
      if (e.target.id === 'x-pv') { e.target.close(); backTo(); return; }
      const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, ae = document.activeElement, key = ae && ae.dataset ? ae.dataset.a + (ae.dataset.k || ae.dataset.v || '') : '';
      const re = () => { const y = scrollY; const doit = () => { paint(false); if (key) { const n = [...el.querySelectorAll('[data-a]')].find(x => x.dataset.a + (x.dataset.k || x.dataset.v || '') === key); if (n) n.focus({ preventScroll: true }); } window.scrollTo(0, y); }; if (document.startViewTransition && !reduce() && !document.hidden) { const vt = document.startViewTransition(doit); vt.finished.catch(() => {}); vt.ready.catch(() => {}); } else doit(); };
      if (a === 'mode') { st.mode = b.dataset.v; save(); re(); }
      else if (a === 'lens') { const k = b.dataset.k; st.off = st.off.includes(k) ? st.off.filter(x => x !== k) : st.off.concat(k); save(); re(); }
      else if (a === 'jump') { e.preventDefault(); const n = el.querySelector('#x-' + b.dataset.id); if (n) { n.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'center' }); n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 1600); } }
      else if (a === 'lvl' && CUR) { const id = b.dataset.id; CO.set(CUR.id, id, b.dataset.v); sync(id);
        /* marking something as booked asks when it is booked */
        if (b.dataset.v === 'booked' && CO.level(CUR.id, id) === 'booked') openPv(`[data-a="lvl"][data-id="${CSS.escape(id)}"][data-v="booked"]`); }
      else if (a === 'base') { /* no trip yet: start one for this place, so the choice is kept */
        if (!CUR) { DNA.intent.patch({ raw: 'A trip to ' + place.name, destinations: [{ name: place.name }] }); CUR = DNA.intent.current(); } const m = CO.meta(CUR.id, place.id); CO.setMeta(CUR.id, place.id, { base: m.base === b.dataset.id ? null : b.dataset.id, stayType: m.base === b.dataset.id ? null : m.stayType }); refreshStay(); refreshBar(); }
      else if (a === 'stype') { const area = b.dataset.area; PICK[area] = b.dataset.v; if (CUR && CO.meta(CUR.id, place.id).base === area) CO.setMeta(CUR.id, place.id, { stayType: b.dataset.v }); refreshStay(); refreshBar(); const card = el.querySelector('#x-st-' + area + ' .nb-more'); if (card) card.open = true; }
      else if (a === 'dr-on' || a === 'dr-off') { CO.setMeta(CUR.id, place.id, { draft: a === 'dr-on' }); reDialog(); }
      else if (a === 'bk-save' && CUR) { const w = b.closest('.x-bk'), day = +w.querySelector('[data-f="day"]').value, start = w.querySelector('[data-f="start"]').value || null; CO.setSlot(CUR.id, b.dataset.id, { day, start }); reDialog(); }
      else if (a === 'bk-clear' && CUR) { CO.setSlot(CUR.id, b.dataset.id, null); reDialog(); }
      else if (a === 'pin' && CUR) { CO.setSlot(CUR.id, b.dataset.id, { day: +b.dataset.day, start: null }); reDialog(); }
      else if (a === 'unpin' && CUR) { CO.setSlot(CUR.id, b.dataset.id, null); reDialog(); }
      else if (a === 'prop-keep') { DIS.add(b.dataset.id); reDialog(); }
      else if (a === 'prop' && CUR) { const es = CO.list(CUR.id, place.id), R = IT.build({ place, profile: PZ.profile(CUR), entries: es, meta: CO.meta(CUR.id, place.id) }), p = R.proposals.find(x => x.id === b.dataset.id); if (p) applyChanges(p.changes); }
      else if (a === 'pv-open' && CUR) openPv(null);
      else if (a === 'pv-close') { const d = dlg(); if (d && d.open) d.close(); backTo(); }
      else if (a === 'choose' && t) { DNA.handoff.choose(b.dataset.pid); paint(false); }
    };
  }
  DNA.place = { render };
})();
