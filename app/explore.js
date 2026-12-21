/* PRESENTATION: the first step into discovery. The trip brief travels with the person: the same editable
   summary stays on screen while a first set of places responds to it. Matching here is deliberately small
   (interests, setting, weather, pace, with the brief's priorities as weights) and sits behind one function,
   `rank(brief)`, so a full recommendation engine can replace it without touching the interface. */
(function () {
  const I = DNA.intent, O = DNA.intentOps, C = DNA.catalog;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const W = { must: 4, prefer: 1.6, flexible: .5, avoid: -4 };
  const INT = { beaches: 'beaches', outdoors: 'outdoor', 'hidden-gems': 'hidden', design: 'art' };
  const ENV = { coastal: 'coast', city: 'city', mountains: 'mountain', countryside: 'country', forest: 'forest' };
  const CLI = { warm: 'warm', mild: 'mild', cold: 'cool', tropical: 'tropical' };
  const norm = s => String(s).toLowerCase().replace(/[^a-z]/g, '');

  /* brief (from DNA.brief.forEngine) -> ordered places, each with the reasons and the gaps */
  function rank(g) {
    const items = [];
    ['must', 'prefer', 'flexible', 'avoid'].forEach(p => g[p].forEach(x => items.push(Object.assign({ prio: p }, x))));
    const named = items.filter(x => x.field === 'destinations');
    const out = C.dests.map(d => {
      let sc = 0; const yes = [], no = [], miss = [];
      items.forEach(x => {
        let has = null, label = x.label.replace(/^Not /, '').toLowerCase();
        if (x.field === 'interests') has = d.i.includes(INT[x.value] || x.value);
        else if (x.field === 'environments') has = d.env.includes(ENV[x.value] || x.value);
        else if (x.field === 'climate') has = d.clim.includes(CLI[x.value] || x.value);
        else if (x.field === 'pace') has = x.value === 'slow' ? d.pace < 45 : x.value === 'fast' ? d.pace > 65 : d.pace >= 35 && d.pace <= 70;
        else if (x.field === 'avoid') { const k = x.value; has = k === 'touristy' || k === 'crowds' ? d.crowd < 35 : d.i.includes(INT[k] || k) || d.env.includes(ENV[k] || k); if (has === undefined) has = null; if (has) { sc += W.avoid; no.push(label); } return; }
        else if (x.field === 'destinations') { const hit = norm(d.n).includes(norm(x.value.replace(/^somewhere in /i, ''))) || norm(x.value).includes(norm(d.pk)) || norm(d.c).includes(norm(x.value.replace(/^somewhere in /i, ''))) || (/tuscan|tuscany/i.test(x.value) && d.pk === 'tuscany') || (/sicil/i.test(x.value) && d.pk === 'sicily') || (/amalfi/i.test(x.value) && d.pk === 'amalfi'); has = hit; }
        if (has === null) return;
        if (x.prio === 'avoid') return;
        if (has) { sc += W[x.prio]; yes.push(label); } else if (x.prio === 'must') { sc -= 3; miss.push(label); }
      });
      return { d, sc, yes: [...new Set(yes)], no: [...new Set(no)], miss: [...new Set(miss)] };
    });
    out.sort((a, b) => b.sc - a.sc);
    const unlisted = named.filter(x => !C.dests.some(d => norm(d.n).includes(norm(x.value.replace(/^somewhere in /i, ''))) || norm(x.value).includes(norm(d.pk)) || norm(d.c).includes(norm(x.value.replace(/^somewhere in /i, ''))) || (/tuscan/i.test(x.value) && d.pk === 'tuscany') || (/sicil/i.test(x.value) && d.pk === 'sicily'))).map(x => x.label);
    return { list: out.slice(0, 6), unlisted, hasSignal: items.length > 0 };
  }

  const photo = pk => `assets/images/photos/d-${pk}.jpg`, hero = pk => `assets/images/hero/d-${pk}.jpg`;
  const HEROS = new Set(['amalfi', 'lofoten', 'kyoto', 'dolomites', 'lisbon']);

  function results(host, t) {
    const g = DNA.brief.forEngine(t), r = rank(g);
    const dn = g.dna.used.length ? ` Your Travel DNA is helping at the edges: ${esc(g.dna.used.slice(0, 3).join(', ').toLowerCase())}.` : '';
    host.innerHTML = `<p class="lede">${r.hasSignal ? 'A first look at places that match your brief, in order.' + dn : 'Tell me a little more about the trip and these will start to fit.'}</p>
    ${r.unlisted.length ? `<p class="xnote">${esc(r.unlisted.join(', '))} isn’t in this first selection yet, so these are nearby ideas.</p>` : ''}
    <div class="xgrid">${r.list.map((x, i) => `<article class="xc ${i === 0 ? 'lead' : ''}" style="--i:${i}"><div class="xp">${i === 0 && HEROS.has(x.d.pk) ? `<img src="${hero(x.d.pk)}" alt="" data-drop>` : `<img src="${photo(x.d.pk)}" alt="" loading="lazy" data-drop>`}</div><div class="xb"><small>${esc(x.d.c)}</small><h3>${esc(x.d.n)}</h3>
      ${x.yes.length ? `<p class="why"><b>Fits:</b> ${esc(x.yes.slice(0, 4).join(', '))}</p>` : ''}${x.miss.length ? `<p class="gap"><b>Doesn’t offer:</b> ${esc(x.miss.slice(0, 3).join(', '))}</p>` : ''}${x.no.length ? `<p class="gap"><b>You’d rather skip:</b> ${esc(x.no.join(', '))} is part of it</p>` : ''}</div></article>`).join('')}</div>
    <p class="xnote">This first look matches on interests, setting, weather and pace. Prices and availability aren’t included yet. Change any priority above and the order updates.</p>`;
  }

  function render(el, ctx) {
    const t = I.current();
    if (!t || !t.raw) { el.className = 'page pad'; el.innerHTML = `<div class="wrap fade"><h1>Nothing to explore yet</h1><p style="color:var(--text-secondary);font-size:1.1rem;max-width:50ch">Describe a trip first and the places that fit will show up here.</p><p><a class="btn pri" href="#/">Describe a trip</a></p></div>`; return; }
    el.className = 'page xpage';
    const comp = DNA.imagery.compose(O.view(t, null)) || { primary: ['d-amalfi'] };
    el.innerHTML = `<header class="xhead"><img src="assets/images/hero/${comp.primary[0]}.jpg" alt=""><div class="xs"></div><div class="xin fade"><a class="back" href="#/">← Back to your trip</a><h1>Places that could fit.</h1><div class="reads" id="xreads" aria-live="polite"></div><div class="panel" id="xpanel"></div></div></header>
    <section class="sec"><div id="xres"></div></section>
    <section class="sec brief" id="xbrief"></section>`;
    const res = el.querySelector('#xres'), br = el.querySelector('#xbrief');
    const draw = () => { const cur = I.current(); if (!cur) return; DNA.chipsUI.render(cur, { noQuestions: true }); DNA.brief.render(br, cur, { explore: false }); results(res, cur); };
    DNA.chipsUI.mount(el.querySelector('#xreads'), el.querySelector('#xpanel'), draw);
    DNA.brief.mount(br, { change: draw, edit: k => { DNA.chipsUI.openEdit(k); window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } });
    draw();
    if (t.status !== 'exploring') I.patch({ status: 'exploring' });
  }
  DNA.explore = { render, rank };
})();
