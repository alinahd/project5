/* PRESENTATION LAYER: renders from the store; every interaction writes through DNA.engine / DNA.store. */
(function () {
  const C = DNA.catalog, S = DNA.store, E = DNA.engine;
  let ROOT = null, EMB = false;
  const ASSET = () => (DNA.assetBase || '../assets');
  const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STEPS = [['intro', 'Start'], ['see', 'See'], ['do', 'Do'], ['feel', 'Feel'], ['practical', 'Stay & move'], ['say', 'Say it'], ['portrait', 'Your Travel DNA']];
  let step = S.get().ui.step || 'intro', phase = S.get().ui.phase || 0, nl = { chips: [], clarify: null, ran: false, text: '' };
  let PH = {};
  const pk = k => String(k).replace(/^int\./, 'int-').replace(/^climate\./, 'cl-').replace(/^env\./, '').replace(/\./g, '-');
  const phx = (cls, key, extra) => `<div class="ph ${cls}" ${extra || ''}></div>${PH[pk(key)] ? `<img class="pimg" src="${ASSET()}/images/photos/${pk(key)}.jpg" alt="" loading="lazy" onerror="this.remove()">` : ''}`;
  const hue = i => `style="filter:hue-rotate(${(i * 11) % 30 - 10}deg) saturate(${1 + (i % 3) * .1})"`;
  const vt = k => `view-transition-name:p-${String(k).replace(/[^a-z0-9]/gi, '-')}`;
  const morph = fn => { if (document.startViewTransition && !reduce()) { const t = document.startViewTransition(fn); t.finished.catch(() => {}); t.ready.catch(() => {}); } else fn(); };
  const intL = k => (C.interests.find(i => i.k === k) || { l: k }).l;
  const phFor = k => { const i = C.interests.find(x => x.k === k); if (i) return i.ph; const e = C.envs.find(x => x.k === k); return e ? e.ph : 'ph--coast'; };

  /* ---------- Living portrait ---------- */
  function portraitTiles() {
    const t = [], ints = E.interests(), envs = E.envs();
    ints.slice(0, 5).forEach((p, i) => { const k = p.key.split('.')[1], subs = E.subs(k).filter(s => s.polarity === 'like'); t.push({ key: p.key, ph: phFor(k), label: p.label, sub: i === 0 ? '#1 priority' : subs[0] ? subs[0].label : '', w: p.weight, conf: p.status === 'confirmed' }); });
    envs.slice(0, 2).forEach(p => t.push({ key: p.key, ph: phFor(p.key.split('.')[1]), label: p.label, sub: 'where you are drawn', w: p.weight * .7, conf: p.status === 'confirmed' }));
    const words = []; const sc = k => E.scale(k);
    if (sc('pace') != null) words.push(['style.pace', sc('pace') < 34 ? 'Unhurried days' : sc('pace') > 66 ? 'Full days' : 'Balanced pace']);
    if (sc('structure') != null) words.push(['style.structure', sc('structure') < 34 ? 'Room to improvise' : sc('structure') > 66 ? 'Planned ahead' : 'A few fixed points']);
    if (sc('crowd') != null) words.push(['style.crowd', sc('crowd') > 66 ? 'Off the main path' : sc('crowd') < 34 ? 'The classics' : 'Classics + quiet corners']);
    if (sc('social') != null) words.push(['style.social', sc('social') > 66 ? 'Shared experiences' : sc('social') < 34 ? 'On your own terms' : 'Solo and shared']);
    S.list('stay.').filter(p => p.value === 1).slice(0, 1).forEach(p => words.push([p.key, p.label]));
    S.list('avoid.').slice(0, 1).forEach(p => words.push([p.key, 'Not ' + p.label.toLowerCase()]));
    words.slice(0, 4).forEach(([k, l], i) => t.push({ key: k, block: i % 4, label: l, w: .3 }));
    return t;
  }
  function portraitHTML(wide) {
    const tiles = portraitTiles();
    if (!tiles.length) return `<div class="pgrid">${'<div class="pghost" style="grid-column:span 3;grid-row:span 3">Your portrait forms here as you choose.</div><div class="pghost" style="grid-column:span 3;grid-row:span 2">Each tile will be something you told me.</div><div class="pghost" style="grid-column:span 3">Nothing is guessed.</div>'}</div>`;
    const spans = [[3, 3], [3, 2], [2, 2], [2, 2], [2, 2], [2, 1], [2, 1], [3, 1], [3, 1]];
    return `<div class="pgrid">${tiles.map((t, i) => { const [c, r] = t.block != null ? [2, 1] : spans[Math.min(i, spans.length - 1)]; return `<div class="pc ${t.block != null ? 'b' + t.block : 'ph1'} ${i === 0 ? 'big' : ''} ${t.conf === false ? 'sol' : ''}" style="grid-column:span ${c};grid-row:span ${r};${vt(t.key)}">${t.block == null ? `${phx(t.ph, t.key, hue(i))}` : ''}<span>${esc(t.label)}${t.sub ? `<small>${esc(t.sub)}</small>` : ''}</span></div>`; }).join('')}</div>`;
  }
  function descHTML() { const d = E.describe(); return d.length ? `<div class="desc">${d.map(s => `<p title="From: ${esc(s.refs.join(', '))}">${esc(s.text)}</p>`).join('')}</div>` : '<div class="desc"><p class="note">Nothing to describe yet. I only write sentences from things you have told me.</p></div>'; }
  function clarHTML() { const c = E.clarity(); return `<div class="clar"><span>${esc(c.text)}</span><div class="meter"><i style="width:${Math.round(c.level * 100)}%"></i></div></div>`; }
  function previewHTML() {
    const r = E.recommend(3);
    return `<div class="pv">${r.map(x => `<div class="dc" style="${vt('d-' + x.d.n)}">${phx(x.d.ph, 'd-' + x.d.pk, hue(x.d.n.length))}<div><b>${esc(x.d.n)}</b><small>${x.sample ? 'A general selection' : 'Because: ' + esc(x.reasons.join(' · ') || 'a broad match')}</small></div></div>`).join('')}</div><p class="sample">Sample content to show how your answers change what you see. Not verified recommendations; no scores.</p>`;
  }
  function dayHTML() { if (E.scale('pace') == null && !E.interests().length) return ''; return `<div class="day"><div class="eyebrow" style="color:inherit;opacity:.7">A day, the way you described it</div><dl>${E.exampleDay().map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl></div>`; }
  function paintAside() {
    const a = $('#aside'); if (!a) return;
    a.innerHTML = `<div class="eyebrow">Your Travel DNA · live</div>${portraitHTML()}${clarHTML()}${descHTML()}<div class="eyebrow" style="margin-top:16px">What this changes</div>${previewHTML()}${dayHTML()}`;
  }

  /* ---------- Steps ---------- */
  const view = {
    intro() {
      const resume = S.has();
      return `<div class="intro fade"><div><div class="eyebrow">Travel DNA</div><h1>Everyone travels differently.</h1>
      <p class="lede">Show me what pulls you in, and I'll learn how you like to travel. Your answers become a portrait that you can see forming, and that you can change any time. Nothing is guessed, and you can skip all of it.</p>
      <div class="actions"><button class="btn pri" data-act="start">Create my Travel DNA</button>${resume ? '<button class="btn sec" data-act="resume">Continue with my profile</button>' : ''}<button class="link" data-act="skip">Skip for now</button></div>
      <p class="note" style="margin-top:20px">Stored only in this browser. You can delete it at any time. ${E.SIMULATED ? 'Interpretation here is rule-based and simulated, not live AI.' : ''}</p></div>
      <div class="mos">${[['ph--coast', '1/1/4/3'], ['ph--street', '1/3/3/5'], ['ph--food', '3/3/6/5'], ['ph--ridge', '4/1/6/3']].map(([p, g], i) => `<div style="grid-area:${g}">${phx(p, ['coast', 'city', 'int-food', 'mountain'][i], hue(i * 2))}</div>`).join('')}</div></div>`;
    },
    see() {
      const nav = (back, next, nextLabel) => `<div class="actions"><button class="btn sec" data-act="${back}">Back</button><button class="btn pri" data-act="${next}">${nextLabel}</button></div>`;
      const tile = (key, label, ph, dim, parent, i) => { const p = S.pref(key), st = p ? (p.polarity === 'avoid' ? 'no' : 'like') : ''; return `<div class="tw ${st === 'no' ? 'no' : ''}"><button class="t" aria-pressed="${st === 'like'}" data-act="react" data-kind="like" data-key="${key}" data-label="${esc(label)}" data-dim="${dim}" data-parent="${parent || ''}">${phx(ph, key, hue(i))}<span>${esc(label)}</span></button><button class="x" aria-label="Not for me: ${esc(label)}" title="Not for me" data-act="react" data-kind="no" data-key="${key}" data-label="${esc(label)}" data-dim="${dim}" data-parent="${parent || ''}">✕</button></div>`; };
      if (phase === 0) return `<div class="fade"><div class="eyebrow">See</div><h2>Which of these pull you in?</h2><p class="lede">Tap what draws you. Tap ✕ on anything that doesn't. Choose as many as you like; what you choose changes what I show next.</p>
        <div class="mosaic">${C.envs.map((e, i) => tile('env.' + e.k, e.l, e.ph, 'env', null, i)).join('')}</div>${nav('toIntro', 'next0', E.envs().length ? 'Show me more like these' : 'Skip this part')}</div>`;
      if (phase === 1) {
        const liked = E.envs(), seen = new Set(liked.map(p => p.key.split('.')[1]));
        const wild = C.envs.filter(e => !seen.has(e.k)).map(e => ({ e, kid: e.kids[0] }))[0];
        return `<div class="fade"><div class="eyebrow">See · closer</div><h2>${liked.length ? 'Now, which kind of ' + esc(liked.map(p => p.label.toLowerCase()).join(' and ')) + '?' : 'A few different directions'}</h2><p class="lede">These came from what you chose. Pick any that feel right; a choice is a hint, not a rule.</p>
        ${liked.map(p => { const e = C.envs.find(x => x.k === p.key.split('.')[1]); return `<div class="grp"><h3>${esc(e.l)}</h3><div class="mosaic two">${e.kids.map((k, i) => tile('env.' + e.k + '.' + k.k, k.l, k.ph, 'env', 'env.' + e.k, i + 3)).join('')}</div></div>`; }).join('')}
        ${wild ? `<div class="grp"><h3>Something different</h3><div class="mosaic two">${tile('env.' + wild.e.k + '.' + wild.kid.k, wild.kid.l, wild.kid.ph, 'env', null, 7)}</div></div>` : ''}${nav('back0', 'next1', 'Continue')}</div>`;
      }
      return `<div class="fade"><div class="eyebrow">See · climate</div><h2>What weather do you like to travel in?</h2><p class="lede">Choose any that suit you.</p><div class="mosaic two">${C.climates.map((c, i) => tile('climate.' + c.k, c.l, c.ph, 'climate', null, i + 1)).join('')}</div>${nav('back1', 'toDo', 'Continue to what you like doing')}</div>`;
    },
    do() {
      const sug = E.suggestedInterests(), list = C.interests.slice().sort((a, b) => (sug[b.k] || 0) - (sug[a.k] || 0)), sel = E.interests();
      return `<div class="fade"><div class="eyebrow">Do</div><h2>What do you actually enjoy doing when you travel?</h2><p class="lede">${Object.keys(sug).length ? 'Ordered by what your photos suggested. Nothing is selected for you.' : 'Choose what matters to you.'}</p>
      <div class="ints">${list.map((i, n) => { const p = S.pref('int.' + i.k), on = p && p.polarity === 'like'; return `<button class="int" aria-pressed="${!!on}" data-act="int" data-k="${i.k}">${phx(i.ph, 'int-' + i.k, hue(n))}${sug[i.k] > .5 && !on ? '<small>from your photos</small>' : ''}<span>${i.l}</span></button>`; }).join('')}</div>
      ${sel.length ? `<div class="grp"><h3>Tell me more</h3>${sel.map(p => { const k = p.key.split('.')[1], it = C.interests.find(x => x.k === k); if (!it) return ''; return `<div class="subs"><b>${esc(it.l)}</b>${it.subs.map(s => { const on = S.pref('int.' + k + '.' + E.slug(s)); return `<button class="chip" aria-pressed="${!!on}" data-act="sub" data-k="${k}" data-s="${esc(s)}">${esc(s)}</button>`; }).join('')}</div>`; }).join('')}</div>
      <div class="grp"><h3>What matters most?</h3><p class="note">Drag, or use the arrows, to put them in order. The top one counts the most.</p><ol class="rank" id="rank">${sel.map((p, i) => `<li draggable="true" data-k="${p.key.split('.')[1]}"><span class="n">${i + 1}</span><span style="min-width:150px">${esc(p.label)}</span><span class="bar"><i style="width:${Math.round(p.weight * 100)}%"></i></span><button data-act="up" aria-label="Move up">↑</button><button data-act="down" aria-label="Move down">↓</button></li>`).join('')}</ol></div>` : ''}
      <div class="actions"><button class="btn sec" data-act="toSee">Back</button><button class="btn pri" data-act="toFeel">Continue</button></div></div>`;
    },
    feel() {
      return `<div class="fade"><div class="eyebrow">Feel</div><h2>Where do you sit between these?</h2><p class="lede">Move a slider and watch the day change. You can sit anywhere in between, and you can change it later.</p>
      ${C.scales.map(sc => { const v = E.scale(sc.k), p = S.pref('style.' + sc.k); return `<div class="sc" data-sc="${sc.k}"><div class="lab"><span>${sc.a}</span><span>${sc.b}</span></div><input type="range" min="0" max="100" value="${v == null ? 50 : v}" data-act="scale" data-k="${sc.k}" aria-label="${sc.a} to ${sc.b}" style="${v == null ? 'opacity:.45' : ''}"><p class="say" id="say-${sc.k}">${v == null ? '<span class="note">Not set. Move the slider if this matters to you.</span>' : esc(E.scaleNote(sc, v))}</p><div class="meta"><label><input type="checkbox" data-act="flex" data-k="${sc.k}" ${p && p.flexible ? 'checked' : ''}> I'm flexible about this</label>${v != null ? `<button class="link" data-act="clear-scale" data-k="${sc.k}">Clear</button>` : ''}</div></div>`; }).join('')}
      <div id="dayslot">${dayHTML()}</div>
      <p class="note">These describe your tendencies. They are not a personality test, and they can change.</p>
      <div class="actions"><button class="btn sec" data-act="toDo">Back</button><button class="btn pri" data-act="toPractical">Continue</button></div></div>`;
    },
    practical() {
      const cyc = (pref, key, label) => { const v = S.pref(pref + '.' + key); const val = v ? v.value : null; return `data-v="${val == null ? '' : val}"`; };
      const o = (pref, key, label, ph) => { const p = S.pref(pref + '.' + key); const v = p ? p.value : null; return `<button class="o" ${v != null ? `data-v="${v}"` : ''} data-act="cyc" data-p="${pref}" data-k="${key}" data-l="${esc(label)}">${esc(label)}<small>${v === 1 ? 'Prefer' : v === .5 ? 'Fine with' : v === -1 ? 'Avoid' : 'Tap to set'}</small></button>`; };
      const sp = S.pref('spend.general'), w = S.pref('walk.km');
      return `<div class="fade"><div class="eyebrow">Stay & move</div><h2>How do you like to stay and get around?</h2><p class="lede">Tap once for “prefer”, again for “fine with”, again for “avoid”, and once more to clear. These are general leanings, never strict rules.</p>
      <h3>Where you stay</h3><div class="opt" style="margin:12px 0 24px">${C.stays.map(s => o('stay', s[0], s[1])).join('')}</div>
      <h3>Getting around</h3><div class="opt" style="margin:12px 0 24px">${C.moves.map(s => o('move', s[0], s[1])).join('')}</div>
      <h3>How far will you walk in a day?</h3><div class="sc"><input type="range" min="1" max="15" value="${w ? w.value : 5}" data-act="walk" aria-label="Kilometers walked per day" style="${w ? '' : 'opacity:.45'}"><p class="say" id="walkt">${w ? 'About ' + w.value + ' km a day is fine.' : '<span class="note">Not set.</span>'}</p></div>
      <h3>What you generally spend per night</h3><p class="note">This is your usual leaning. Each trip has its own budget, which can be different.</p>
      <div class="bands" style="margin-top:10px">${C.spendBands.map((b, i) => `<button class="o" ${sp && sp.value === i ? 'data-v="1"' : ''} data-act="spend" data-i="${i}">${b[1]}<small>${b[0]}</small></button>`).join('')}</div>
      <div class="req"><h3>Requirements (optional)</h3><p class="note">Anything essential: accessibility, dietary, or something else. These are treated as must-haves, never as preferences, and are never guessed.</p>
      <ul id="reqs">${S.get().requirements.map(r => `<li><b>${esc(r.kind)}</b> ${esc(r.label)} <button class="link" data-act="delreq" data-id="${r.id}">Remove</button></li>`).join('')}</ul>
      <div class="f"><select id="rk"><option>Accessibility</option><option>Dietary</option><option>Other</option></select><input id="rt" placeholder="For example: step-free entrance"><button class="btn sec" data-act="addreq">Add</button></div></div>
      <div class="actions"><button class="btn sec" data-act="toFeel">Back</button><button class="btn pri" data-act="toSay">Continue</button></div></div>`;
    },
    say() {
      const ch = nl.chips;
      return `<div class="fade"><div class="eyebrow">Say it</div><h2>Describe how you like to travel, in your own words.</h2><p class="lede">I'll turn what you write into pieces you can edit. <span class="simtag">Simulated interpreter</span> It matches known phrases; it is not live AI.</p>
      <textarea id="nltext" placeholder="For example: I like to spend mornings exploring neighborhoods, find great local restaurants and go out at night. I don't like touristy places or having every hour planned.">${esc(nl.text)}</textarea>
      <div class="actions" style="margin-top:12px"><button class="btn pri" data-act="interp">Interpret</button><button class="link" data-act="example">Try an example</button></div>
      ${nl.ran ? `<div class="grp"><div class="eyebrow">What I understood</div>${ch.length ? '' : '<p class="note">I didn\'t recognize anything I can use. I only act on phrases I understand, so nothing was added.</p>'}
      <div class="chips">${ch.map(c => `<span class="ch ${c.pol === 'avoid' ? 'av' : ''} ${c.derived ? 'der' : ''}" title="From: ${esc(c.ev)}${c.derived ? ' (derived; please confirm)' : ''}">${c.pol === 'avoid' ? 'Avoid · ' : ''}${esc(c.label)} <em>${c.scope === 'trip' ? 'this trip' : 'always'}</em><button data-act="chscope" data-id="${c.id}" aria-label="Switch between this trip and always" title="Switch this trip / always">⇄</button><button data-act="chdel" data-id="${c.id}" aria-label="Remove">✕</button></span>`).join('')}</div>
      ${nl.clarify ? `<div class="ask"><b>One question</b><p>${esc(nl.clarify.q)}</p><button class="btn sec" data-act="clar" data-v="always">Every trip</button> <button class="btn sec" data-act="clar" data-v="trip">Only some trips</button></div>` : ''}
      ${ch.length ? '<div class="actions"><button class="btn pri" data-act="commit">Add these to my Travel DNA</button><span class="note">Only what is shown here is saved.</span></div>' : ''}</div>` : ''}
      <div class="actions" style="margin-top:32px"><button class="btn sec" data-act="toPractical">Back</button><button class="btn pri" data-act="toPortrait">See my Travel DNA</button></div></div>`;
    },
    portrait() {
      const has = S.has();
      return `<div class="fade"><div class="eyebrow">Your Travel DNA</div><h2>${has ? 'This is how you travel, so far.' : 'No Travel DNA yet.'}</h2><p class="lede">${has ? 'Every tile and sentence comes from something you told me. Hover a sentence to see its source records.' : 'You skipped this for now. Here is a general selection. Start any time and watch it change.'}</p>
      ${portraitHTML(true)}${clarHTML()}${descHTML()}
      <div class="eyebrow" style="margin-top:20px">What your answers change right now</div>${previewHTML()}${dayHTML()}
      ${has ? `<div class="grp"><h3>Everything I remember</h3><ul class="note" style="padding-left:18px;line-height:1.7">${Object.values(S.get().prefs).sort((a, b) => b.weight - a.weight).map(p => `<li><b>${esc(p.label)}</b> · ${p.polarity === 'avoid' ? 'avoid' : 'like'} · ${p.scope === 'trip' ? 'this trip only' : 'always'} · ${p.status} · from ${esc(p.source.type)}${p.source.evidence ? ' (“' + esc(p.source.evidence) + '”)' : ''}</li>`).join('')}${S.get().requirements.map(r => `<li><b>${esc(r.label)}</b> · requirement (${esc(r.kind)})</li>`).join('')}</ul></div>` : ''}
      <div class="tools"><button class="btn pri" data-act="toSee">${has ? 'Keep shaping it' : 'Create my Travel DNA'}</button>${has ? '<button class="btn sec" data-act="toDo">Edit interests</button><button class="btn sec" data-act="toFeel">Edit travel style</button>' : ''}<button class="btn sec" data-act="del">Delete my Travel DNA</button></div></div>`;
    }
  };

  function creditsHTML() { const k = Object.keys(PH); if (!k.length) return ''; return `<details class="credits"><summary>Photo credits (${k.length})</summary><ul>${k.map(x => `<li><a href="${esc(PH[x].page)}" target="_blank" rel="noopener">${esc(PH[x].title.replace('File:', ''))}</a> · ${esc(PH[x].author)} · ${esc(PH[x].license)}</li>`).join('')}</ul><p>Photographs via Wikimedia Commons under the licenses shown.</p></details>`; }
  /* ---------- Shell ---------- */
  function shell() {
    ROOT.innerHTML = `${EMB ? '' : `<header class="hd"><b>Tripadvisor</b><span class="note">Travel DNA</span><span class="sp"></span>${step !== 'portrait' && step !== 'intro' ? '<button class="link" data-act="toPortrait">See my Travel DNA</button>' : ''}<button class="link" data-act="del">Delete my data</button></header>`}
    <nav class="steps" aria-label="Sections">${STEPS.map(([k, l], i) => `<button data-act="go" data-k="${k}" ${k === step ? 'aria-current="step"' : ''}><i>${i}</i>${l}</button>`).join('')}</nav>
    <main class="app ${step === 'portrait' || step === 'intro' ? 'wide' : ''}"><section id="stage" aria-live="polite"></section>${step === 'portrait' || step === 'intro' ? '' : '<aside class="pt" id="aside" aria-label="Your Travel DNA, updating live"></aside>'}</main>`;
    $('#stage').innerHTML = view[step](); paintAside(); if (!EMB) ROOT.insertAdjacentHTML('beforeend', creditsHTML());
  }
  function go(k, ph) {
    if (!ROOT) return; step = k; if (ph != null) phase = ph; S.ui({ step, phase }); window.scrollTo({ top: 0 }); morph(shell); }
  function refreshLive() { morph(() => { paintAside(); const d = $('#dayslot'); if (d) d.innerHTML = dayHTML(); }); }
  function rerenderStage() { morph(() => { $('#stage').innerHTML = view[step](); paintAside(); }); }

  /* ---------- Events ---------- */
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act, d = b.dataset;
    const A = {
      start() { S.setMode('new'); go('see', 0); }, resume() { go('portrait'); }, skip() { S.setMode('skip'); if (EMB) { location.hash = '#/'; return; } go('portrait'); },
      go() { go(d.k, d.k === 'see' ? 0 : null); }, toIntro() { if (EMB) { location.hash = '#/'; return; } go('intro'); }, toSee() { go('see', 0); }, toDo() { go('do'); }, toFeel() { go('feel'); }, toPractical() { go('practical'); }, toSay() { go('say'); }, toPortrait() { go('portrait'); },
      next0() { go('see', E.envs().length ? 1 : 2); }, back0() { go('see', 0); }, next1() { go('see', 2); }, back1() { go('see', E.envs().length ? 1 : 0); },
      react() { E.react(d.key, d.label, d.dim, d.kind, d.parent || null); rerenderStage(); },
      int() { const k = d.k, p = S.pref('int.' + k); if (p && p.polarity === 'like') { S.remove('int.' + k); S.list('int.' + k + '.').forEach(s => S.remove(s.key)); } else S.set('int.' + k, { dimension: 'int', label: intL(k), weight: .7, polarity: 'like', status: 'confirmed' }, { type: 'selection', evidence: 'tapped ' + intL(k) }); E.rank(E.interests().map(p => p.key.split('.')[1])); rerenderStage(); },
      sub() { const key = 'int.' + d.k + '.' + E.slug(d.s); if (S.pref(key)) S.remove(key); else S.set(key, { dimension: 'int', label: d.s, weight: .6, status: 'confirmed' }, { type: 'selection', evidence: d.s }); rerenderStage(); },
      up() { moveRank(b.closest('li'), -1); }, down() { moveRank(b.closest('li'), 1); },
      'clear-scale'() { S.remove('style.' + d.k); rerenderStage(); },
      cyc() { const key = d.p + '.' + d.k, p = S.pref(key), nxt = !p ? 1 : p.value === 1 ? .5 : p.value === .5 ? -1 : null; if (nxt == null) S.remove(key); else S.set(key, { dimension: d.p, label: d.l, value: nxt, polarity: nxt < 0 ? 'avoid' : 'like', weight: nxt === 1 ? .8 : .4, status: 'confirmed' }, { type: 'selection', evidence: d.l }); rerenderStage(); },
      spend() { S.set('spend.general', { dimension: 'spend', label: 'General nightly spend', value: +d.i, weight: .6, status: 'confirmed' }, { type: 'selection', evidence: C.spendBands[+d.i][0] }); rerenderStage(); },
      addreq() { const t = $('#rt').value.trim(); if (!t) return; S.addRequirement($('#rk').value, t); rerenderStage(); }, delreq() { S.removeRequirement(d.id); rerenderStage(); },
      interp() { nl.text = $('#nltext').value; const r = E.interpret(nl.text); nl.chips = r.chips; nl.clarify = r.clarify; nl.ran = true; $('#stage').innerHTML = view.say(); },
      example() { nl.text = 'I like going somewhere where I can spend the morning exploring different neighborhoods, find really good local restaurants and go out at night. I don\'t really like overly touristy places or having every single hour of my day planned.'; $('#stage').innerHTML = view.say(); },
      chdel() { nl.chips = nl.chips.filter(c => c.id !== d.id); $('#stage').innerHTML = view.say(); },
      chscope() { const c = nl.chips.find(c => c.id === d.id); c.scope = c.scope === 'trip' ? 'always' : 'trip'; $('#stage').innerHTML = view.say(); },
      clar() { const c = nl.chips.find(c => c.key === nl.clarify.key); if (c) c.scope = d.v; nl.clarify = null; $('#stage').innerHTML = view.say(); },
      commit() { nl.chips.forEach(E.commitChip); nl.chips = []; nl.ran = false; nl.text = ''; nl.clarify = null; go('portrait'); },
      del() { if (confirm('Delete your Travel DNA from this browser? This cannot be undone.')) { S.reset(); nl = { chips: [], clarify: null, ran: false, text: '' }; phase = 0; go('intro', 0); } }
    };
    if (A[a]) { e.preventDefault(); A[a](); }
  });
  document.addEventListener('input', e => {
    const t = e.target, a = t.dataset.act;
    if (a === 'scale') { const sc = C.scales.find(s => s.k === t.dataset.k), v = +t.value, ex = S.pref('style.' + sc.k);
      S.set('style.' + sc.k, { dimension: 'style', label: sc.a + ' to ' + sc.b, value: v, weight: .6, status: 'confirmed', flexible: ex ? ex.flexible : false }, { type: 'scale', evidence: v }); t.style.opacity = 1;
      $('#say-' + sc.k).textContent = E.scaleNote(sc, v); refreshLive(); }
    if (a === 'walk') { S.set('walk.km', { dimension: 'walk', label: 'Walking per day', value: +t.value, weight: .5, status: 'confirmed' }, { type: 'scale', evidence: t.value + ' km' }); t.style.opacity = 1; $('#walkt').textContent = 'About ' + t.value + ' km a day is fine.'; }
  });
  document.addEventListener('change', e => { const t = e.target; if (t.dataset.act === 'flex') { const p = S.pref('style.' + t.dataset.k); if (p) S.set('style.' + t.dataset.k, { flexible: t.checked, weight: t.checked ? .35 : .6 }, { type: 'edited', evidence: t.checked ? 'flexible' : 'firm' }); else t.checked = false; } });
  function moveRank(li, dir) { const ol = li.parentNode, kids = [...ol.children], i = kids.indexOf(li), j = i + dir; if (j < 0 || j >= kids.length) return; E.rank(((dir < 0) ? (kids.splice(j, 0, kids.splice(i, 1)[0]), kids) : (kids.splice(j, 0, kids.splice(i, 1)[0]), kids)).map(x => x.dataset.k)); rerenderStage(); }
  let dragEl = null;
  document.addEventListener('dragstart', e => { dragEl = e.target.closest('.rank li'); });
  document.addEventListener('dragover', e => { const li = e.target.closest('.rank li'); if (li && dragEl) { e.preventDefault(); document.querySelectorAll('.rank .over').forEach(x => x.classList.remove('over')); li.classList.add('over'); } });
  document.addEventListener('drop', e => { const li = e.target.closest('.rank li'); if (!li || !dragEl || li === dragEl) return; e.preventDefault(); const ks = [...li.parentNode.children].map(x => x.dataset.k), from = ks.indexOf(dragEl.dataset.k), to = ks.indexOf(li.dataset.k); ks.splice(to, 0, ks.splice(from, 1)[0]); E.rank(ks); dragEl = null; rerenderStage(); });
  DNA.mount = (el, opts) => { ROOT = el; EMB = !!(opts && opts.embedded); if (opts && opts.step) { step = opts.step; } else if (EMB && step === 'intro' && S.has()) { step = 'portrait'; }
    return fetch(ASSET() + '/images/photos.json').then(r => r.json()).catch(() => ({})).then(j => { PH = j; shell(); }); };
  DNA.photos = () => PH;
})();
