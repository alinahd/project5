/* PRESENTATION: destination discovery as a personal travel editorial.
   The trip brief carries over from the homepage and stays editable. Every change re-runs the recommendation service
   (DNA.recommend) and the editorial grid reflows with a View Transition, so each destination visibly moves to where
   its new rank puts it. Places that no longer meet a must-have move into "Set aside" and can be seen there with the reason.
   Layout follows rank: feature, split, wide and compact tiles on one 12-column grid. */
(function () {
  const I = DNA.intent, O = DNA.intentOps, PL = DNA.places, R = DNA.recommend;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const list = a => a.length < 2 ? (a[0] || '') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const usd = n => '$' + (Math.round(n / 10) * 10).toLocaleString();
  const coord = p => `${Math.abs(p.lat).toFixed(2)}° ${p.lat >= 0 ? 'N' : 'S'}, ${Math.abs(p.lng).toFixed(2)}° ${p.lng >= 0 ? 'E' : 'W'}`;
  const ENV_THEME = { coastal: 'coast', city: 'city', mountains: 'mountains', countryside: 'countryside', forest: 'nature', desert: 'markets' };
  const LAYOUT = ['feature', 'split', 'wide', 'wide', 'compact', 'compact', 'compact', 'compact'];
  const S = DNA.session, RF = DNA.refine;
  const slim = inp => ({ items: inp.items.map(i => ({ id: i.id, label: i.label, prio: i.prio })), budget: inp.budget, days: inp.days, monthName: inp.monthName, origin: inp.origin, dnaOn: inp.dnaOn, refs: (inp.refs || []).map(r => ({ label: r.label })) });
  const ST = { saved: new Set(), compare: [], selected: null };                         // saved ids for the trip on screen (read by the tiles)
  const REASON = { expensive: 'Too expensive', far: 'Too far', atmosphere: 'Not the atmosphere', visited: 'Been before', uninterested: 'Just not for me' };
  const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/sprite.svg#i-${n}"/></svg>`;
  const acts = p => { const sv = ST.saved.has(p.id), cm = ST.compare.includes(p.id), n = esc(p.name); return `<div class="acts"><button type="button" class="act pri" data-a="choose" data-pid="${p.id}" aria-label="Explore ${n}">Explore</button><button type="button" class="act ico" data-a="save" data-pid="${p.id}" aria-pressed="${sv}" aria-label="Save ${n}" title="${sv ? 'Saved' : 'Save'}">${ic('heart')}</button><button type="button" class="act quiet" data-a="cmp" data-pid="${p.id}" aria-pressed="${cm}" aria-label="Compare ${n}">${cm ? 'Comparing' : 'Compare'}</button><details class="mm"><summary class="act ico" aria-label="More options for ${n}">&#8943;</summary><div><button type="button" data-a="like" data-pid="${p.id}">More like this</button><button type="button" data-a="no" data-pid="${p.id}">Not for this trip</button></div></details></div>`; };

  /* ---------- per-destination presentation, all derived from the service result ---------- */
  const wantFor = r => { const pos = r.comps.filter(c => c.contribution > 0).sort((a, b) => b.contribution - a.contribution); return { ints: pos.filter(c => c.field === 'interests').map(c => c.value), setting: pos.filter(c => c.field === 'environments').map(c => ENV_THEME[c.value]).filter(Boolean) }; };
  const photoOf = r => { const w = wantFor(r); return PL.photoFor(r.place, w.ints, w.setting); };
  const img = ph => ph ? `<img src="${ph.photo.src}" alt="" loading="lazy" data-drop>` : '';
  const pickBadge = p => { const t = I.current(), n = t && DNA.collection ? DNA.collection.count(t.id, p.id) : 0; return n ? `<p class="pickbadge">${n} ${n === 1 ? 'pick' : 'picks'}</p>` : ''; };
  const kicker = p => `<p class="ephemera kick">${esc(p.country)}</p>`;
  function spend(r, input) {
    const c = r.cost, fl = c.flights, tag = c.fit === 'over' ? ' · over budget' : c.fit === 'tight' ? ' · tight' : '';
    if (c.assumedNights) return `<span class="est">${usd(c.perDay[0])}–${usd(c.perDay[1])} <i>a day, est.</i></span>`;
    const lo = c.mid[0] + (fl ? fl.usd[0] : 0), hi = c.mid[1] + (fl ? fl.usd[1] : 0);
    return `<span class="est">${usd(lo)}–${usd(hi)} <i>${c.nights} night${c.nights > 1 ? 's' : ''}, est.${fl ? ' with flights' : ', no flights'}${tag}</i></span>`;
  }
  const mvBadge = (m) => !m ? '' : m.back ? `<span class="mv up" title="${esc(m.why || 'Back in your results')}">Back in</span>` : m.delta > 0 ? `<span class="mv up" title="${esc(m.why || '')}">↑ ${m.delta}</span>` : m.delta < 0 ? `<span class="mv dn" title="${esc(m.why || '')}">↓ ${-m.delta}</span>` : '';
  /* only what helps decide: name, one line, up to three highlights, a price, and a warning when it matters */
  function tile(r, k, tpl, input, mv) {
    const p = r.place, ph = photoOf(r);
    const cs = (r.experiences.length ? r.experiences : p.activities.map(a => a.n)).slice(0, 3);
    const open = r.unresolved.filter(u => u.id !== 'flights' && u.id !== 'nights').map(u => u.label.toLowerCase())[0];
    const unc = r.status === 'uncertain' && open ? `<p class="unc">Not confirmed: ${esc(open)}</p>` : '';
    const body = `<h3>${esc(p.name)}</h3><p class="why">${esc(p.line)}</p>`;
    const meta = `<ul class="hl">${cs.map(c => `<li>${esc(c)}</li>`).join('')}</ul>${pickBadge(p)}${unc}<div class="foot2">${spend(r, input)}</div>`;
    const vt = `style="--k:${k};view-transition-name:p-${p.id}"`, ds = `data-id="${p.id}" data-rank="${r.rank}"`;
    if (tpl === 'feature') return `<article class="dt t-feature" ${ds} ${vt}><div class="pic">${img(ph)}</div><div class="ov"><div class="top">${kicker(p)}</div><div class="txt">${body}${meta}${acts(p)}</div></div></article>`;
    if (tpl === 'split') return `<article class="dt t-split" ${ds} ${vt}><div class="pic">${img(ph)}</div><div class="txt">${kicker(p)}${body}${meta}${acts(p)}</div></article>`;
    if (tpl === 'wide') return `<article class="dt t-wide ${k % 2 ? 'flip' : ''}" ${ds} ${vt}><div class="pic">${img(ph)}</div><div class="txt">${kicker(p)}${body}${meta}${acts(p)}</div></article>`;
    return `<article class="dt t-compact" ${ds} ${vt}><div class="pic">${img(ph)}</div><div class="txt">${kicker(p)}${body}${unc}<div class="foot2">${spend(r, input)}</div>${acts(p)}</div></article>`;
  }
  function strip(r, k, mv) {
    const p = r.place, ph = photoOf(r);
    return `<article class="dt t-strip" data-id="${p.id}" data-rank="${r.rank}" style="--k:${k};view-transition-name:p-${p.id}"><div class="pic">${img(ph)}</div><div class="txt"><b>${esc(p.name)}</b><small>${esc(p.country)}</small><p>${esc(p.line)}</p>${acts(p)}</div></article>`;
  }
  function aside(r, k) {
    const p = r.place, ph = PL.photos(p)[0], why = r.failed[0] ? (r.failed[0].detail || r.failed[0].label) : '';
    return `<article class="dt t-aside" data-id="${p.id}" style="--k:${k};view-transition-name:p-${p.id}"><div class="pic">${ph ? `<img src="${ph.src}" alt="" loading="lazy" data-drop>` : ''}</div><div class="txt"><b>${esc(p.name)}</b><small>${esc(p.country)}</small><p>${esc(why)}</p></div></article>`;
  }
  function gridHTML(res, mv) {
    const el = res.eligible, main = el.slice(0, LAYOUT.length), rest = el.slice(LAYOUT.length), input = res.input;
    const rows = [[0, 2], [2, 4], [4, 8]].filter(([a]) => a < main.length);
    let h = rows.map(([a, b]) => { const part = main.slice(a, b); return `<div class="drow r${a} n${part.length}">${part.map((r, j) => tile(r, a + j, LAYOUT[a + j], input, mv)).join('')}</div>`; }).join('');
    if (rest.length) h += `<h2 class="dh">Also worth a look</h2><div class="dstrip">${rest.map((r, j) => strip(r, LAYOUT.length + j, mv)).join('')}</div>`;
    if (!el.length) h = `<div class="dempty"><h2>Nothing meets every must-have right now.</h2><p>${res.blockers.length ? 'The requirements setting most places aside: ' + list(res.blockers.slice(0, 3).map(b => `${b.label.toLowerCase()} (${b.n})`)) + '.' : ''} Review your must-haves in the brief below. Nothing has been changed for you.</p></div>`;
    if (res.setAside.length) h += `<h2 class="dh">Doesn’t fit this trip</h2><div class="dstrip aside">${res.setAside.map((r, j) => aside(r, 20 + j)).join('')}</div>`;
    return h;
  }
  function changeSummary(d, res) {
    const name = id => PL.get(id).name, ms = Object.entries(d.moves);
    const out = ms.filter(([, m]) => m.out).map(([id]) => name(id)), back = ms.filter(([, m]) => m.back).map(([id]) => name(id));
    const t = [out.length ? 'Removed: ' + list(out.slice(0, 3)) + '.' : '', back.length ? 'Back: ' + list(back.slice(0, 3)) + '.' : ''].filter(Boolean).join(' ');
    return t ? `<p>${esc(t)}</p><button type="button" class="link" data-x="dismiss">Dismiss</button>` : '';
  }
  const creditsFor = res => { const out = []; res.eligible.concat(res.setAside).forEach(r => PL.photos(r.place).forEach(x => { if (x.credit && !out.some(o => o.page === x.credit.page)) out.push(x.credit); })); return out; };
  /* ---------- map list, conflicts, comparison ---------- */
  function mapList(res) {
    const card = r => { const p = r.place, ph = PL.photos(p)[0], off = r.status === 'ineligible', why = off ? ((r.failed[0] && (r.failed[0].detail || r.failed[0].label)) || '') : p.line; const on = ST.selected === r.id;
      return `<li class="mc ${on ? 'sel' : ''} ${off ? 'off' : ''}" data-id="${r.id}"><button type="button" class="mh" data-a="select" data-pid="${r.id}" aria-pressed="${on}" aria-label="${esc(p.name)}, ${off ? 'set aside' : 'number ' + r.rank}. Show on map"><span class="mr">${r.rank ? String(r.rank).padStart(2, '0') : '–'}</span><span class="mp">${ph ? `<img src="${ph.src}" alt="" loading="lazy" data-drop>` : ''}</span><span class="mt"><b>${esc(p.name)}</b><small>${esc(p.country)}</small></span></button><p>${esc(why)}</p>${off ? '' : `<div class="ms">${spend(r, res.input)}</div>`}${acts(p)}</li>`; };
    return res.eligible.map(card).join('') + (res.setAside.length ? `<li class="mdiv">Set aside for this trip</li>` + res.setAside.map(card).join('') : '');
  }
  function confHTML(cs) {
    return cs.map(c => `<section class="conf" aria-label="Can’t have all of these"><div class="ct"><span class="ephemera">Worth a look</span><h2>${esc(c.title)}</h2><p>${esc(c.text)}</p></div><ul class="opts">${c.options.map(o => `<li class="opt"><div><b>${esc(o.label)}</b><p>${esc(o.c.text)}</p></div>${o.apply ? `<button type="button" class="btn sec" data-a="cf-apply" data-cf="${esc(c.id)}" data-opt="${esc(o.id)}">Apply</button>` : `<button type="button" class="btn sec" data-a="cf-keep" data-cf="${esc(c.id)}">Keep both</button>`}</li>`).join('')}</ul>${c.kind === 'scarce' ? `<button type="button" class="link" data-a="cf-keep" data-cf="${esc(c.id)}">Keep my requirements as they are</button>` : ''}</section>`).join('');
  }
  function cmpBar(res) {
    if (!ST.compare.length) return '';
    const by = Object.fromEntries(res.all.map(r => [r.id, r]));
    return `<span class="cl">Comparing</span>${ST.compare.map(id => `<span class="cp">${esc(PL.get(id).name)}<button type="button" data-a="cmp" data-pid="${id}" aria-label="Remove ${esc(PL.get(id).name)} from comparison">×</button></span>`).join('')}<button type="button" class="btn pri" data-a="cmp-open" ${ST.compare.length < 2 ? 'disabled' : ''}>${ST.compare.length < 2 ? 'Add one more' : 'Compare ' + ST.compare.length}</button><button type="button" class="link" data-a="cmp-clear">Clear</button>`;
  }
  function cmpTable(res, t) {
    const m = DNA.compare.build(ST.compare, res, t);
    return `<form method="dialog"><header class="ch"><div><h2 id="cmh">${esc(m.cols.map(c => c.name).join(' · '))}</h2>${m.summary ? `<p class="cs">${esc(m.summary)}</p>` : ''}</div><button class="btn sec" value="x">Close</button></header><div class="cscroll"><table class="ctab"><thead><tr><th scope="col"><span class="vh">Aspect</span></th>${m.cols.map(c => `<th scope="col">${c.photo ? `<img src="${c.photo}" alt="">` : ''}<b>${esc(c.name)}</b><small>${esc(c.country)}</small><button type="button" class="btn pri" data-a="choose" data-pid="${c.id}">Explore</button></th>`).join('')}</tr></thead><tbody>${m.rows.map(r => `<tr><th scope="row">${esc(r.label)}${r.tag ? `<small>${r.tag}</small>` : ''}</th>${r.cells.map((c, i) => `<td class="${r.best === i ? 'best' : ''}"><span>${esc(c.t)}</span>${c.s ? `<small>${esc(c.s)}</small>` : ''}${r.best === i ? '<em class="vh"> (best here)</em>' : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="small">Costs are estimates, not quotes.</p></form>`;
  }
  const sel = el => { if (!el || !el.dataset) return null; const k = ['b', 'id', 'p', 'e', 'rm', 'edit', 'add', 'c', 'a', 'pid', 'v', 'ref', 'photo', 'focus', 'cf', 'opt'].filter(x => el.dataset[x] != null).map(x => `[data-${x === 'e' ? 'e' : x}="${el.dataset[x]}"]`).join(''); return k || null; };

  /* ---------- saved and set-aside-by-you ---------- */
  function trayHTML(res, sess) {
    const by = Object.fromEntries(res.all.map(r => [r.id, r]));
    const sv = sess.saved.map(id => by[id]).filter(Boolean), ds = sess.dismissed.map(d => ({ d, r: by[d.id] })).filter(x => x.r);
    if (!sv.length && !ds.length) return '';
    const status = r => r.status === 'ineligible' ? esc(((r.failed[0] && (r.failed[0].detail || r.failed[0].label)) || '')) : '';
    const card = r => { const ph = PL.photos(r.place)[0]; return `<li class="sv" data-id="${r.id}"><div class="pic">${ph ? `<img src="${ph.src}" alt="" loading="lazy" data-drop>` : ''}</div><div class="st"><b>${esc(r.place.name)}</b> <small>${esc(r.place.country)}</small><p>${status(r)}</p></div><div class="acts"><button type="button" class="act" data-a="like" data-pid="${r.id}" aria-label="More like ${esc(r.place.name)}">More like this</button><button type="button" class="act" data-a="save" data-pid="${r.id}" aria-pressed="true" aria-label="Remove ${esc(r.place.name)} from saved">Remove</button></div></li>`; };
    const hid = x => `<li class="hd" data-id="${x.r.id}"><span><b>${esc(x.r.place.name)}</b> <small>${esc(x.r.place.country)}</small></span><label class="rs"><span class="vh">Reason for hiding ${esc(x.r.place.name)}</span><select data-a="reason" data-pid="${x.r.id}"><option value="">No reason given</option>${Object.entries(REASON).map(([k, l]) => `<option value="${k}" ${x.d.reason === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><button type="button" class="act" data-a="restore" data-pid="${x.r.id}" aria-label="Bring ${esc(x.r.place.name)} back">Bring back</button></li>`;
    return `<section class="tray" aria-label="Saved and hidden places">${sv.length ? `<h2 class="dh">Saved for this trip <span class="ct">${sv.length}</span></h2><ul class="svl">${sv.map(card).join('')}</ul>` : ''}${ds.length ? `<details class="hdn"><summary>Hidden from this trip (${ds.length})</summary><ul>${ds.map(hid).join('')}</ul></details>` : ''}</section>`;
  }
  function suggHTML(sess) {
    const i = sess.inferred; if (!i || i.status !== 'pending') return '';
    return `<section class="sugg" aria-label="A possible preference"><div><b>You keep saving places for ${esc(i.label.toLowerCase())}. Show more like that?</b></div><div class="sa"><button type="button" class="btn sec" data-a="sg-keep">Yes</button><button type="button" class="btn sec" data-a="sg-dna">Always</button><button type="button" class="link" data-a="sg-no">No</button></div></section>`;
  }

  /* ---------- contextual controls: only what matters right now, two at most ---------- */
  const CITIES = ['New York', 'Chicago', 'Los Angeles', 'London'];
  function ctxItems(t, res) {
    const inp = res.input, out = [], refs = t.refs || [], bm = t.budget && t.budget.amount != null && (!t.budget.currency || t.budget.currency === 'USD');
    const tight = res.all.filter(r => r.cost.fit === 'tight' || r.cost.fit === 'over').length + res.setAside.filter(r => r.failed.some(f => /budget/i.test(f.label))).length;
    if (bm && tight) { const v = t.budget.amount; out.push({ id: 'budget', html: `<label for="cb">Budget <output id="cbo">${usd(v)}</output> per person</label><input id="cb" type="range" min="300" max="6000" step="50" value="${Math.min(6000, Math.max(300, v))}" data-a="budget">` }); }
    if (!t.origin && (t.budget && t.budget.amount != null || refs.some(r => r.mode === 'closer'))) out.push({ id: 'origin', html: `<span class="cl">Where are you leaving from?</span><div class="oc">${CITIES.map(c => `<button type="button" class="chip" data-a="origin" data-v="${c}">${c}</button>`).join('')}<form class="of" id="oform"><label class="vh" for="oin">Another city</label><input id="oin" placeholder="Another city" autocomplete="off"><button class="chip" type="submit">Add</button></form></div>` });
    if (!t.durationDays && t.budget && t.budget.amount != null) out.push({ id: 'dur', html: `<span class="cl">How long?</span><div class="sg" role="group" aria-label="Trip length">${[[3, 'A long weekend'], [7, 'A week'], [14, 'Two weeks']].map(([d, l]) => `<button type="button" class="chip" data-a="dur" data-v="${d}">${l}</button>`).join('')}</div>` });
    const vb = refs.find(r => r.mode === 'vibe'), want = refs.some(r => ['quieter', 'nightlife'].includes(r.mode)) || vb || (t.avoid || []).some(a => /touristy|crowds/.test(a.key || ''));
    if (want) out.push({ id: 'vibe', html: `<span class="cl">Atmosphere</span><div class="sg" role="group" aria-label="Atmosphere">${[['quiet', 'Quieter'], ['any', 'Either'], ['lively', 'Livelier']].map(([v, l]) => `<button type="button" class="chip" data-a="vibe" data-v="${v}" aria-pressed="${(vb ? (vb.target < 50 ? 'quiet' : 'lively') : 'any') === v}">${l}</button>`).join('')}</div>` });
    if (t.pace) out.push({ id: 'pace', html: `<span class="cl">Pace</span><div class="sg" role="group" aria-label="Pace">${[['slow', 'Unhurried'], ['balanced', 'Balanced'], ['fast', 'Full days']].map(([v, l]) => `<button type="button" class="chip" data-a="pace" data-v="${v}" aria-pressed="${t.pace === v}">${l}</button>`).join('')}</div>` });
    return out.slice(0, 2);
  }
  const refsHTML = t => (t.refs || []).length ? `<span class="lbl">Looking for</span>${t.refs.map(r => `<span class="pill ref" data-ref="${r.id}"><span class="lab">${esc(r.label)}</span><button type="button" class="x" data-a="rmref" data-ref="${r.id}" aria-label="Remove: ${esc(r.label)}">×</button></span>`).join('')}` : '';

  function render(el, ctx) {
    const t = I.current();
    if (!t || !t.raw) { el.className = 'page pad'; el.innerHTML = `<div class="wrap fade"><h1>Nothing to explore yet</h1><p style="color:var(--text-secondary);font-size:1.1rem;max-width:50ch">Describe a trip first and the places that fit will show up here.</p><p><a class="btn pri" href="#/">Describe a trip</a></p></div>`; return; }
    el.className = 'page dpage';
    const comp = DNA.imagery.compose(O.view(t, null)) || { primary: ['d-amalfi'] };
    el.innerHTML = `<header class="dhead" id="dhead"><img class="a on" src="assets/images/hero/${comp.primary[0]}.jpg" alt=""><img class="b" alt=""><div class="dscrim"></div><div class="din"><a class="back" href="#/">← Back to your trip</a><h1 id="dline"></h1><div class="reads" id="xreads" aria-live="polite"></div><div class="panel" id="xpanel"></div><div class="reads refs" id="xrefs"></div>
      <form class="rbar" id="rbar"><label class="vh" for="rin">Refine these results in your own words</label><input id="rin" type="text" placeholder="Try “quieter” or “like Lisbon but cheaper”" autocomplete="off"><button class="btn pri" type="submit">Refine</button></form><div class="rres" id="rres" role="status" aria-live="polite" hidden></div></div></header>
    <div class="dmain" id="dmain"><div class="dchange" id="dchange" role="status" aria-live="polite" hidden></div><div class="vbar" id="vbar"><div class="vtog" role="group" aria-label="How to view these places"><button type="button" data-a="view" data-v="editorial">Editorial</button><button type="button" data-a="view" data-v="map">Map</button></div><div class="cbar" id="cbar" aria-live="polite"></div></div><div class="xctx" id="xctx"></div><p class="xnote"><button type="button" class="btn sec sm" data-ai-choose>Suggest my top 3</button></p><div id="ai-choice" class="xnote" aria-live="polite"></div><div id="dunlisted"></div><div id="dconf"></div><div id="dsugg"></div><div id="dgrid"></div><div id="dmap" hidden><div class="mapgrid"><div class="mapwrap"><div class="mapbox" id="mapbox" role="application" aria-label="Map of the places in your results. Each numbered marker is a destination."></div><p class="mapnote" hidden></p></div><ol class="mlist" id="mlist" aria-label="Places, in the order that fits your trip"></ol></div></div><div id="dsaved"></div></div><section class="sec brief" id="xbrief"></section>
    <footer class="foot"><p class="sim">Prices are estimates. Check availability before you book.</p><details><summary>Photo credits</summary><ul id="dcred"></ul><p>Photographs via Wikimedia Commons under the licenses shown.</p></details></footer>
    <dialog class="lsheet" id="lsheet" aria-labelledby="lsh"></dialog><dialog class="lsheet cmpd" id="cmpd" aria-labelledby="cmh"></dialog><div class="dtoast" id="dtoast" role="status" aria-live="polite" hidden></div>`;
    const $ = q => el.querySelector(q), gridEl = $('#dgrid'), br = $('#xbrief'), head = $('#dhead'), line = $('#dline'), chg = $('#dchange'), main = $('#dmain'), rres = $('#rres'), toast = $('#dtoast'), dlg = $('#lsheet'), cx = $('#xctx'), cmpd = $('#cmpd'); let lastRes = null, lastSel = null;
    const gaveUp = new Set(), others = new Set(); const rec = S.get(t.id); let prevSnap = rec.snap, prevInput = rec.input, lastLead = null, first = true, lastUndo = null, toastT = null, shownCtx = new Set();
    const say = h => { rres.innerHTML = h; rres.hidden = !h; };
    const note = (h, ms) => { clearTimeout(toastT); toast.innerHTML = h; toast.hidden = !h; if (h && ms) toastT = setTimeout(() => { if (!toast.matches(':hover,:focus-within')) toast.hidden = true; else toastT = setTimeout(() => { toast.hidden = true; }, ms); }, ms); };
    chg.addEventListener('click', e => { if (e.target.closest('[data-x=dismiss]')) chg.hidden = true; });

    const draw = () => {
      const cur = I.current(); if (!cur) return;
      // preference inferred from what is saved: proposed, never applied
      S.update(cur.id, r => { const inf = RF.inferFromSaves(r.saved, cur, r.rejected); if (!inf) { if (r.inferred && r.inferred.status === 'pending') r.inferred = null; } else if (!r.inferred || r.inferred.status !== 'pending' || r.inferred.sig !== inf.sig) r.inferred = inf; else { r.inferred.count = inf.count; r.inferred.of = inf.of; } });
      const sess = S.get(cur.id); ST.saved = new Set(sess.saved); ST.compare = sess.compare.slice(); ST.selected = sess.selected; const view = sess.view === 'map' ? 'map' : 'editorial';
      const input = R.inputFrom(cur), res = R.run(input), d = R.diff(first ? null : prevSnap, first ? null : prevInput, res), changed = !first && (d.changes.length || Object.keys(d.moves).length);
      const ae = document.activeElement, host = ae && ae.closest ? ae.closest('#xbrief,#xreads,#dgrid,#dsaved,#xctx,#xrefs,#dsugg') : null, fs = host ? { id: host.id, s: sel(ae) } : null;
      const items = ctxItems(cur, res), confs = DNA.conflicts.detect(input, res, sess.ignored).slice(0, 2); lastRes = res;
      const apply = () => {
        line.textContent = DNA.brief.summary(cur);
        DNA.chipsUI.render(cur, { noQuestions: true });
        $('#xrefs').innerHTML = refsHTML(cur);
        DNA.brief.render(br, cur, { explore: false });
        $('#dsugg').innerHTML = suggHTML(sess);
        const want = res.unlisted.filter(n => !gaveUp.has(n));
        const named = (cur.destinations || []).filter(d => !d.region).length, nothing = res.unlisted.length && res.unlisted.length >= named && !others.has(cur.id);
        const notes = DNA.understand.problemsOf(cur).map(x => `<p class="xnote" role="alert">${esc(x)}</p>`).join('');
        const ai = (cur.aiSuggest || []).length ? `<p class="xnote">AI suggests: ${cur.aiSuggest.map(n => `<button type="button" class="btn sec sm" data-suggest="${esc(n)}">${esc(n)}</button>`).join(' ')}</p>` : '';
        const ask = cur.aiQuestion ? `<p class="xnote">${esc(cur.aiQuestion)}</p>` : '';
        $('#dunlisted').innerHTML = notes + ask + ai + (!res.unlisted.length ? '' : `<p class="xnote" role="status">${want.length ? 'Looking up ' + esc(list(want)) + '…' : 'I couldn’t find ' + esc(list(res.unlisted)) + '. Check the spelling or your connection, then try again.'}${!want.length && nothing ? ' <button type="button" class="btn sec sm" data-others>Show other ideas</button> <button type="button" class="btn sec sm" data-retry>Retry</button>' : ''}</p>`);
        gridEl.style.display = nothing ? 'none' : ''; $('#vbar').style.display = nothing ? 'none' : '';
        if (want.length && DNA.world) DNA.world.ensure(want).then(added => { want.forEach(n => gaveUp.add(n)); if (el.contains(gridEl)) draw(); });
        const keep = cx.contains(document.activeElement) && document.activeElement.type === 'range' ? document.activeElement : null;
        if (!keep) cx.innerHTML = items.map(c => `<div class="cx ${shownCtx.has(c.id) ? '' : 'new'}" data-c="${c.id}">${c.html}</div>`).join(''); else { const o = $('#cbo'); if (o) o.textContent = usd(+keep.value); }
        shownCtx = new Set(items.map(c => c.id));
        gridEl.innerHTML = gridHTML(res, d.moves);
        gridEl.hidden = view === 'map'; $('#dmap').hidden = view !== 'map';
        $('#dconf').innerHTML = confHTML(confs); $('#cbar').innerHTML = cmpBar(res);
        el.querySelectorAll('.vtog button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === view)));
        if (sess.selected) { const tl = gridEl.querySelector(`.dt[data-id="${sess.selected}"]`); if (tl) tl.classList.add('sel'); }
        if (view === 'map') { $('#mlist').innerHTML = mapList(res); DNA.mapview.update($('#mapbox'), res, { saved: ST.saved, selected: sess.selected }, { select: id => { S.update(I.current().id, r => { r.selected = id; }); draw(); DNA.mapview.focus(id); } }); if (sess.selected !== lastSel) { lastSel = sess.selected; const c = el.querySelector(`.mc[data-id="${sess.selected}"]`); if (c) c.scrollIntoView({ block: 'nearest', behavior: reduce() ? 'auto' : 'smooth' }); } }
        $('#dsaved').innerHTML = trayHTML(res, sess);
        if (!first && changed) { const s = changeSummary(d, res); chg.innerHTML = s; chg.hidden = !s; }
        $('#dcred').innerHTML = creditsFor(res).map(c => `<li><a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.title.replace('File:', ''))}</a> · ${esc(c.author)} · ${esc(c.license)}</li>`).join('');
        if (fs && fs.s) { const n = el.querySelector('#' + fs.id + ' ' + fs.s); if (n) n.focus({ preventScroll: true }); }
      };
      if (changed && view === 'editorial' && document.startViewTransition && !reduce() && !document.hidden) { const vt = document.startViewTransition(apply); vt.finished.catch(() => {}); vt.ready.catch(() => {}); } else apply();
      if (first) setTimeout(() => main.classList.add('settled'), 1400);
      const lead = res.eligible[0], lp = lead && photoOf(lead);
      if (lp && lead.id !== lastLead) { lastLead = lead.id; const b = head.querySelector('img.b'), a = head.querySelector('img.a'); b.onload = () => { requestAnimationFrame(() => { b.classList.add('on'); a.classList.remove('on'); setTimeout(() => { a.src = b.src; a.classList.add('on'); b.classList.remove('on'); }, 1600); }); }; setTimeout(() => { b.src = lp.photo.src; }, reduce() || !first ? 0 : 700); }
      prevSnap = d.snap; prevInput = slim(input); S.update(cur.id, r => { r.snap = prevSnap; r.input = prevInput; }); first = false;
    };

    /* a set of concrete changes, applied together and undoable as one step */
    const doOps = (ops, text, extra) => {
      lastUndo = RF.applyAll(ops, text); draw();
      say(`<p>${esc(ops.map(o => o.label).join('; '))}.${extra ? ' ' + esc(extra) : ''} <button type="button" class="link" data-a="undo">Undo</button></p>`);
    };
    const hide = (pid, reason) => { const p = PL.get(pid); S.dismiss(I.current().id, pid, reason); draw(); note(`<p>${esc(p.name)} hidden. <button type="button" class="link" data-a="restore" data-pid="${p.id}">Undo</button></p>`, 7000); };
    function openSheet(pid, photoId, focus, opener) {
      const p = PL.get(pid), photo = photoId ? PL.photos(p).find(x => x.id === photoId) : null, as = RF.aspects(p, photo), cur = I.current();
      if (focus === 'experiences') as.forEach(a => { a.on = a.k === 'experiences'; });
      dlg._opener = opener || null;
      dlg.innerHTML = `<form method="dialog" id="lform" data-pid="${p.id}" data-photo="${photo ? photo.id : ''}"><header>${photo ? `<img src="${photo.src}" alt="">` : ''}<div><span class="ephemera">More like this</span><h2 id="lsh">${esc(p.name)}${photo ? ', this photograph' : ''}</h2></div></header>
        <fieldset><legend>What do you like about ${esc(p.name)}?</legend>${as.map(a => `<label class="chk"><input type="checkbox" name="as" value="${a.k}" ${a.on ? 'checked' : ''}> ${esc(a.label)}</label>`).join('')}</fieldset>
        <fieldset><legend>But…</legend>${Object.entries(RF.MODS).map(([k, l]) => `<label class="chk"><input type="checkbox" name="mod" value="${k}"> ${esc(l)}</label>`).join('')}</fieldset>
        <div class="orig" hidden><label>Where are you leaving from? <input name="origin" placeholder="e.g. New York" autocomplete="off"></label><small>“Closer” can’t be worked out without it.</small></div>
        
        <div class="lrow"><button class="btn sec" value="cancel" formnovalidate>Cancel</button><button class="btn pri" value="ok">Show these</button></div></form>`;
      dlg.showModal(); const f = dlg.querySelector('input[name=as]'); if (f) f.focus();
    }
    dlg.addEventListener('change', e => { if (e.target.value === 'closer' && !I.current().origin) dlg.querySelector('.orig').hidden = !e.target.checked; });
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('submit', e => {
      if (!e.submitter || e.submitter.value !== 'ok') return;
      const f = e.target, fd = new FormData(f), p = PL.get(f.dataset.pid), photo = f.dataset.photo ? PL.photos(p).find(x => x.id === f.dataset.photo) : null, cur = I.current(), org = (fd.get('origin') || '').trim();
      const as = fd.getAll('as'), mods = fd.getAll('mod'); if (!as.length && !mods.length) return;
      const okMods = mods.filter(m => m !== 'closer' || cur.origin || org), ops = [];
      if (org && !cur.origin) ops.push({ label: `Leaving from ${org}`, run: () => O.setScalar('origin', org, 'asked') });
      RF.makeLike(p, as, okMods, photo).forEach(r => ops.push({ label: r.label, run: () => RF.addRef(r) }));
      doOps(ops, 'More like ' + p.name, mods.includes('closer') && !okMods.includes('closer') ? 'Closer was left out because it needs where you’re leaving from.' : '');
    });

    el.addEventListener('click', e => {
      const sg = e.target.closest('[data-suggest]'), cur = I.current(); if (!cur) return;
      if (e.target.closest('[data-others]')) { others.add(cur.id); draw(); }
      if (e.target.closest('[data-retry]')) { gaveUp.clear(); draw(); }
      if (sg) { sg.disabled = true; DNA.world.city(sg.dataset.suggest).then(p => { if (p) location.hash = '#/place/' + p.id; else sg.textContent = sg.dataset.suggest + ': not found'; }); }
    }, { signal: DNA.viewEvents && DNA.viewEvents.signal });
    el.addEventListener('submit', e => {
      if (e.target.id === 'rbar') { e.preventDefault(); const inp = $('#rin'), text = inp.value.trim(); if (!text) return; if (DNA.world && DNA.world.guesses(text).length) DNA.world.resolve(text).then(w => { if (w.names.length) { w.names.forEach(n => O.addItem('destinations', { name: n }, 'asked')); draw(); } }); const r = RF.parse(text, I.current());
        if (!r.understood) say(`<p>Didn’t catch that. Try “quieter” or “cheaper”.</p>`); else { doOps(r.ops, text); inp.value = ''; } }
      if (e.target.id === 'oform') { e.preventDefault(); const v = $('#oin').value.trim(); if (v) { lastUndo = RF.applyAll([{ label: 'Leaving from ' + v, run: () => O.setScalar('origin', v, 'asked') }], 'origin'); draw(); } }
    }, { signal: DNA.viewEvents && DNA.viewEvents.signal });
    el.addEventListener('change', e => {
      const a = e.target.dataset && e.target.dataset.a, cur = I.current();
      if (a === 'budget') { O.setScalar('budget', Object.assign({}, cur.budget, { amount: +e.target.value }), 'edited'); draw(); }
      if (a === 'reason') { S.setReason(cur.id, e.target.dataset.pid, e.target.value || null); draw(); }
    }, { signal: DNA.viewEvents && DNA.viewEvents.signal });
    el.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.a === 'budget') { const o = $('#cbo'); if (o) o.textContent = usd(+e.target.value); } }, { signal: DNA.viewEvents && DNA.viewEvents.signal });
    el.addEventListener('click', e => {
      el.querySelectorAll('details.mm[open]').forEach(m => { if (!m.contains(e.target) || e.target.closest('[data-a]')) m.open = false; });
      const b = e.target.closest('[data-a]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT' || b.tagName === 'FORM') return;
      const a = b.dataset.a, pid = b.dataset.pid, cur = I.current(), id = cur.id;
      if (a === 'save') { if (ST.saved.has(pid)) { S.unsave(id, pid); S.log(id, 'Removed ' + PL.get(pid).name + ' from saved'); } else { S.save(id, pid); S.log(id, 'Saved ' + PL.get(pid).name); } draw(); }
      else if (a === 'choose') { if (cmpd.open) cmpd.close(); DNA.lastPlace = pid; document.querySelectorAll('.vt-dest').forEach(n => n.classList.remove('vt-dest')); const tl = el.querySelector(`.dt[data-id="${pid}"] .pic, .mc[data-id="${pid}"] .mp`); if (tl) tl.classList.add('vt-dest'); location.hash = '#/place/' + pid; }
      else if (a === 'no') hide(pid, null);
      else if (a === 'why') { S.setReason(id, pid, b.dataset.v); draw(); }
      else if (a === 'restore') { S.restore(id, pid); note(''); draw(); }
      else if (a === 'like') openSheet(pid, b.dataset.photo, b.dataset.focus, b);
      else if (a === 'rmref') { const r = (cur.refs || []).find(x => x.id === b.dataset.ref); RF.removeRef(b.dataset.ref); S.log(id, 'Removed: ' + (r ? r.label : '')); draw(); }
      else if (a === 'undo') { RF.undo(lastUndo); lastUndo = null; draw(); say('<p>Undone.</p>'); setTimeout(() => say(''), 2500); }
      else if (a === 'rres-x') say('');
      else if (a === 'view') { S.update(id, r => { r.view = b.dataset.v; }); draw(); if (b.dataset.v === 'map') { setTimeout(() => { DNA.mapview.invalidate(); draw(); const s = S.get(id).selected; if (s) DNA.mapview.focus(s); }, 60); } }
      else if (a === 'onmap') { S.update(id, r => { r.view = 'map'; r.selected = pid; }); draw(); setTimeout(() => { DNA.mapview.invalidate(); draw(); DNA.mapview.focus(pid); window.scrollTo({ top: $('#vbar').getBoundingClientRect().top + scrollY - 70, behavior: reduce() ? 'auto' : 'smooth' }); }, 60); }
      else if (a === 'select') { S.update(id, r => { r.selected = pid; }); draw(); DNA.mapview.focus(pid); }
      else if (a === 'cmp') { const cur2 = S.get(id).compare; if (cur2.includes(pid)) S.update(id, r => { r.compare = r.compare.filter(x => x !== pid); }); else if (cur2.length >= 3) { note('<p>You can compare up to three places. Remove one first.</p>', 4000); return; } else S.update(id, r => { r.compare.push(pid); }); draw(); }
      else if (a === 'cmp-clear') { S.update(id, r => { r.compare = []; }); draw(); }
      else if (a === 'cmp-open') { cmpd.innerHTML = cmpTable(lastRes, I.current()); cmpd.showModal(); }
      else if (a === 'cf-keep') { S.update(id, r => { if (!r.ignored.includes(b.dataset.cf)) r.ignored.push(b.dataset.cf); }); draw(); }
      else if (a === 'cf-apply') { const c = DNA.conflicts.detect(lastRes.input, lastRes, S.get(id).ignored).find(x => x.id === b.dataset.cf), o = c && c.options.find(x => x.id === b.dataset.opt); if (!o || !o.apply) return;
        doOps([{ label: o.label, run: () => { const t2 = I.current(); if (o.apply.type === 'prio') { const row = DNA.brief.rows(t2).rows.find(r => r.id === o.apply.id); if (row) DNA.brief.ops.setPrio(t2, row, o.apply.prio); } else O.setScalar('budget', Object.assign({}, t2.budget, { amount: o.apply.amount }), 'edited'); } }], o.label); }
      else if (a === 'origin') { lastUndo = RF.applyAll([{ label: 'Leaving from ' + b.dataset.v, run: () => O.setScalar('origin', b.dataset.v, 'asked') }], 'origin'); draw(); }
      else if (a === 'dur') { O.setScalar('durationDays', +b.dataset.v, 'edited'); draw(); }
      else if (a === 'pace') { O.setScalar('pace', b.dataset.v, 'edited'); draw(); }
      else if (a === 'vibe') { const v = b.dataset.v, keep = (cur.refs || []).filter(r => r.mode !== 'vibe'); I.patch({ refs: keep }); if (v !== 'any') RF.addRef({ mode: 'vibe', from: null, target: v === 'quiet' ? 30 : 75, label: v === 'quiet' ? 'A quieter atmosphere' : 'A livelier atmosphere' }); draw(); }
      else if (a === 'sg-keep' || a === 'sg-dna') { const i = S.get(id).inferred; if (!i) return; O.addItem(i.a, i.key, 'asked'); if (a === 'sg-dna') DNA.brief.ops.remember({ a: i.a, k: i.key }); S.update(id, r => { r.inferred = null; }); S.log(id, (a === 'sg-dna' ? 'Remembered ' : 'Kept for this trip: ') + i.label); draw(); }
      else if (a === 'sg-no') { S.update(id, r => { if (r.inferred) r.rejected.push(r.inferred.sig); r.inferred = null; }); draw(); }
    }, { signal: DNA.viewEvents && DNA.viewEvents.signal });
    cmpd.addEventListener('click', e => { if (e.target === cmpd) cmpd.close(); });
    DNA.chipsUI.mount($('#xreads'), $('#xpanel'), draw);
    DNA.brief.mount(br, { change: draw, edit: k => { DNA.chipsUI.openEdit(k); window.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' }); } });
    draw();
    if (t.status !== 'exploring') I.patch({ status: 'exploring' });
  }
  DNA.discover = { render };
  DNA.explore = DNA.discover;
})();
