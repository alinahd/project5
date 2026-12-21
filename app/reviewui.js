/* VIEW: reviews for one experience or property, read for one traveler. One reusable dialog, opened from anywhere:
     DNA.reviewui.open(entityId)        any element with data-rv="<id>" opens it (delegated, installed once)
     DNA.reviewui.teaser(entityId)      one quiet line plus a button, for cards and lists
   Four views, no separate page: For you (what it means for you, and why), Themes (select one to read the reviews behind it),
   Reviews (the originals, filterable), Ask (questions answered only from the reviews). Every claim has a way back to its reviews.
   Filters and priorities here are for THIS decision only until the traveler explicitly keeps one in their Travel DNA.
   HONESTY: the reviews here are demonstration data, and answers and summaries are composed by rules, not by a live language model. */
(function () {
  const RV = DNA.reviews, TH = RV.TH, I = DNA.intent;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ic = (n, c) => `<svg class="ic ${c || ''}" viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/sprite.svg#i-${n}"/></svg>`;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], when = d => MON[+d.slice(5) - 1] + ' ' + d.slice(0, 4);
  const TYPE = { hotel: 'Hotel', boutique: 'Boutique hotel', guesthouse: 'Guesthouse', hostel: 'Hostel', apartment: 'Apartment' };
  const TONE = { match: ['check', 'Match'], concern: ['alert', 'Concern'], mixed: ['swap', 'Mixed'], unknown: ['info', 'Not enough evidence'] };
  const EXAMPLES = ['Is this suitable for a solo traveler?', 'Is it quiet at night?', 'Is it worth the price?', 'What are the most common complaints?', 'Are there any hidden fees mentioned?', 'Is it suitable for someone visiting for the first time?'];
  let dlg = null, st = null, ret = null, off = null;

  /* ---------- small pieces ---------- */
  const stars = n => `<span class="rv-st" role="img" aria-label="${n} out of 5 stars">${'★'.repeat(n)}<span aria-hidden="true">${'☆'.repeat(5 - n)}</span></span>`;
  const srcBtn = (ids, label, n) => ids && ids.length ? `<button type="button" class="rv-src" data-a="rv-src" data-ids="${ids.join(',')}" data-label="${esc(label)}">${ic('search')}${n || ids.length} ${(n || ids.length) === 1 ? 'review' : 'reviews'}</button>` : '';
  function reviewCard(r, A, o) {
    o = o || {}; const e = o.theme;
    return `<li class="rv-r${st && st.hl === r.id ? ' hl' : ''}" id="rv-${r.id.replace(/[^\w-]/g, '_')}"><article aria-label="Review by a ${esc(RV.WHO1[r.who] || r.who)}, ${esc(when(r.date))}">
      <header><span>${stars(r.stars)}</span><span class="rv-w">${esc(cap(RV.WHO1[r.who] || r.who))} · ${esc(when(r.date))}</span></header>
      <p class="rv-tx">${esc(r.text)}</p>
      <ul class="rv-as" aria-label="What it mentions">${r.aspects.map(a => `<li class="${a.s > 0 ? 'p' : 'n'}${e && a.theme === e ? ' on' : ''}"><span class="vh">${a.s > 0 ? 'Positive: ' : 'Negative: '}</span>${a.s > 0 ? '+' : '−'} ${esc(TH[a.theme].label)}</li>`).join('')}</ul>
      <p class="rv-id">Traveler review · demonstration data · <span>${esc(r.id)}</span></p></article></li>`;
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const chips = (why, o) => why && why.length ? `<span class="rv-why"><span class="vh">Because </span>${[...new Set(why)].slice(0, 3).map(w => `<span class="${/this view/.test(w) ? 'tmp' : /Travel DNA/.test(w) ? 'dna' : ''}">${esc(w)}</span>`).join('')}</span>` : '';

  /* ---------- the four views ---------- */
  function forYou(A) {
    const R = A.relevance, e = A.entity, L = A.lens, l = e.listing;
    const stmt = (s, kind) => `<li class="rv-s"><div><b>${esc(s.label)}</b> <span class="rv-str">${esc(s.text)}${s.mentions < RV.MIN ? ' (few mentions)' : ''}</span>${s.evidence ? `<blockquote><q>${esc(s.evidence.excerpt)}</q><cite>${esc(cap(RV.WHO1[s.evidence.who]))}, ${esc(when(s.evidence.date))}</cite></blockquote>` : ''}${s.caveat ? `<small class="rv-cv">Personal experiences, not a guarantee. Confirm anything you depend on with the ${e.kind === 'stay' ? 'property' : 'venue'}.</small>` : ''}${chips(s.boosted ? s.why : [])}</div>${srcBtn(s.ids, s.label + ': ' + (kind === 'pos' ? 'positive' : 'negative') + ' mentions')}</li>`;
    return `<section aria-labelledby="rv-h-fit" class="rv-fit k-${R.tone}"><p class="rv-cap">Interpreted for you from your trip and Travel DNA</p><h3 id="rv-h-fit">${ic(TONE[R.tone][0])}${esc(R.label)}</h3>
      ${R.items.length ? `<ul class="rv-ri">${R.items.map(i => `<li class="k-${i.tone}"><span class="rv-tn">${ic(TONE[i.tone][0])}<span class="vh">${TONE[i.tone][1]}: </span></span><div><p>${esc(i.text)}</p>${chips(i.why)}</div>${srcBtn(i.ids, i.text)}</li>`).join('')}</ul>` : `<p class="rv-ro">${L.has ? 'Nothing in your trip or Travel DNA points to a particular priority yet.' : 'Describe a trip and this will read against what you asked for.'}</p>`}
      <details class="rv-how"><summary>How this is worked out</summary><p>${esc(R.method)}</p></details></section>
    <section aria-labelledby="rv-h-sum"><p class="rv-cap">Summary of the reviews · composed by rules, sources linked</p><h3 id="rv-h-sum">What reviewers say</h3><p class="rv-ov">${esc(A.summary)}</p>
      ${A.thin && A.total ? `<p class="rv-note">${ic('info')}${A.filtered ? 'These filters leave too few reviews for a summary. Loosen one, or read them directly.' : 'There are too few reviews to find a pattern.'}</p>` : ''}
      ${A.positives.length ? `<h4>What stands out as good</h4><ul class="rv-sl">${A.positives.map(s => stmt(s, 'pos')).join('')}</ul>` : ''}
      ${A.concerns.length ? `<h4>What to weigh</h4><ul class="rv-sl">${A.concerns.map(s => stmt(s, 'neg')).join('')}</ul>` : ''}
      ${A.disagree.length ? `<h4>Where reviewers disagree</h4><ul class="rv-sl">${A.disagree.map(d => `<li class="rv-s"><div><p>${esc(d.text)}</p></div>${srcBtn(d.pos.concat(d.neg), d.label + ': both views')}</li>`).join('')}</ul>` : ''}
      ${A.tradeoffs.length ? `<h4>Trade-offs</h4><ul class="rv-sl">${A.tradeoffs.map(t => `<li class="rv-s"><div><p>${esc(t.text)}</p></div>${srcBtn(t.ids, 'Trade-off')}</li>`).join('')}</ul>` : ''}</section>
    <section aria-labelledby="rv-h-lst"><p class="rv-cap">From the listing · demonstration estimates, not verified</p><h3 id="rv-h-lst">About ${e.kind === 'stay' ? 'the property' : 'the experience'}</h3>${listing(e)}</section>`;
  }
  function listing(e) {
    const l = e.listing; if (e.kind === 'stay') return `<dl class="rv-ls"><div><dt>Type</dt><dd>${TYPE[l.type] || l.type}</dd></div><div><dt>Rooms</dt><dd>${l.rooms}</dd></div><div><dt>Room estimate</dt><dd>$${l.room[0]}–${l.room[1]} a night${l.bed ? `; beds from $${l.bed[0]}` : ''}</dd></div><div><dt>Listed</dt><dd>${esc(l.listing.join(', '))}</dd></div><div><dt>Access, as listed</dt><dd>${esc(l.access)}</dd></div></dl><p class="rv-ro">This property is invented for the prototype. Nothing here is checked or bookable.</p>`;
    const c = l.cost; return `<dl class="rv-ls"><div><dt>Cost</dt><dd>${c.free && !c.usd[1] ? 'Free' : '$' + c.usd[0] + '–' + c.usd[1]} per person, estimate</dd></div><div><dt>Hours</dt><dd>${l.hours.open ? l.hours.open + '–' + l.hours.close : 'No fixed hours'}, typical</dd></div><div><dt>Access, as listed</dt><dd>${esc(l.access.note || 'Not listed')}</dd></div></dl>`;
  }
  function themes(A) {
    const open = st.theme;
    const rows = A.themes.map(o => { const sel = open === o.k, rs = sel ? A.reviews.concat(RV.revs(A.id).filter(r => !A.reviews.includes(r))).filter(r => r.aspects.some(a => a.theme === o.k)) : [], tag = o.status === 'consistent' ? (o.lean === 'pos' ? 'Consistently positive' : o.lean === 'neg' ? 'Consistently negative' : 'Even') : o.status === 'mixed' ? 'Mixed' : 'Few mentions';
      return `<li class="rv-th${sel ? ' open' : ''}"><button type="button" class="rv-thb" data-a="rv-theme" data-k="${o.k}" aria-expanded="${sel}" aria-controls="rv-thp-${o.k}"><span class="rv-tl"><b>${esc(o.label)}</b>${o.boosted ? `<span class="rv-pri">${o.why.some(w => /this view/.test(w)) ? 'Prioritized for now' : 'Matters to you'}</span>` : ''}</span><span class="rv-tc">${count(o.n)} · ${o.pos.length} positive, ${o.neg.length} negative</span><span class="rv-tg k-${o.status === 'few' ? 'few' : o.status === 'mixed' ? 'mixed' : o.lean}">${tag}</span>${ic('chevron-down', 'rv-chev')}</button>
        <div id="rv-thp-${o.k}" role="region" aria-label="${esc(o.label)} reviews" ${sel ? '' : 'hidden'}>${sel ? `${o.boosted ? `<p class="rv-ro">Shown high because of: ${esc([...new Set(o.why)].join('; '))}.</p>` : ''}${TH[o.k].caveat ? '<p class="rv-note">' + ic('info') + 'Personal experiences, not a guarantee. Confirm anything you depend on directly.</p>' : ''}${o.status === 'few' ? `<p class="rv-ro">${o.n === 1 ? 'Mentioned by one reviewer, so treat it as one person’s view.' : 'Mentioned by only ' + o.n + ' reviewers, too few to call a pattern.'}</p>` : ''}<ul class="rv-rl">${rs.map(r => reviewCard(r, A, { theme: o.k })).join('')}</ul>` : ''}</div></li>`; });
    const sui = A.suitability.length ? `<section class="rv-su" aria-labelledby="rv-h-su"><h3 id="rv-h-su">Who it suits, by who reviewed it</h3><ul>${A.suitability.map(s => `<li><b>${esc(cap(RV.WHO[s.who]))}</b> ${s.n < 2 ? `<span>1 review, too few to say</span>` : `<span>${s.high} of ${s.n} gave 4 or 5 stars</span>`}${srcBtn(s.ids, 'Reviews from ' + RV.WHO[s.who])}</li>`).join('')}</ul></section>` : '';
    return `<p class="rv-cap">Reviews grouped by what they mention. Select a theme to read them.</p><ul class="rv-tl2">${rows.join('')}</ul>
      ${A.missing.length ? `<p class="rv-ro rv-miss">${ic('info')}Nothing in the reviews about ${A.missing.map(m => esc(m.label.toLowerCase())).join(', ')}, which you have said matters.</p>` : ''}${sui}`;
  }
  const count = n => n + (n === 1 ? ' mention' : ' mentions');
  function reviewsView(A) {
    let list = A.reviews, banner = '';
    if (st.src) { const set = new Set(st.src.ids), all = RV.revs(A.id); list = all.filter(r => set.has(r.id)); banner = `<p class="rv-bn" role="status">${ic('search')}<span>Showing the ${list.length} ${list.length === 1 ? 'review' : 'reviews'} behind “${esc(st.src.label)}”.</span><button type="button" class="rv-lnk" data-a="rv-clear">Show all reviews</button></p>`; }
    return `<p class="rv-cap">Original traveler reviews${A.filtered && !st.src ? ` · ${A.n} of ${A.total} match your filters` : ''}</p>${banner}
      ${list.length ? `<ol class="rv-rl">${list.map(r => reviewCard(r, A)).join('')}</ol>` : `<div class="rv-empty"><p>${A.total ? 'No reviews match these filters.' : 'There are no reviews yet.'}</p>${A.filtered ? '<button type="button" class="btn sec sm" data-a="rv-reset">Clear filters</button>' : ''}</div>`}`;
  }
  function askView(A) {
    const a = st.ans;
    return `<form class="rv-ask" data-f="rv-ask"><label for="rv-q">Ask the reviews about ${esc(A.entity.name)}</label><div class="rv-qr"><input id="rv-q" type="text" autocomplete="off" placeholder="For example: is it quiet at night?" value="${esc(st.q || '')}"><button class="btn pri sm" type="submit">Ask</button></div></form>
      <ul class="rv-ex">${EXAMPLES.map(q => `<li><button type="button" data-a="rv-ex" data-q="${esc(q)}">${esc(q)}</button></li>`).join('')}</ul>
      ${a ? answerHtml(a, A) : `<p class="rv-ro">Answers use only the ${A.total} reviews here. If they don’t say, the answer will say so.</p>`}`;
  }
  function answerHtml(a, A) {
    return `<section class="rv-ans k-${a.kind}" role="status" aria-label="Answer"><p class="rv-cap">Answer composed by rules from the reviews, not a live AI model</p><p class="rv-d">${esc(a.direct)}</p>
      ${a.evidence.length ? `<h4>What reviewers wrote</h4><ul class="rv-ev">${a.evidence.map(e => evHtml(e)).join('')}</ul>` : ''}
      ${a.conflicts.length ? `<h4>A different view</h4><ul class="rv-ev">${a.conflicts.map(e => evHtml(e)).join('')}</ul>` : ''}
      ${a.caveat ? `<p class="rv-note">${ic('info')}${esc(a.caveat)}</p>` : ''}</section>`;
  }
  const evHtml = e => `<li class="${e.tone}"><blockquote><q>${esc(e.excerpt)}</q><cite>${esc(cap(RV.WHO1[e.who]))}, ${esc(when(e.date))} · ${e.stars} of 5</cite></blockquote><button type="button" class="rv-lnk" data-a="rv-read" data-id="${esc(e.id)}">Read the full review</button></li>`;

  /* ---------- tuning: for this decision, or for good ---------- */
  function tune(A) {
    const L = A.lens, f = L.temp, party = L.party, pri = ['cln', 'noi', 'acc', 'val', 'saf', 'loc'];
    const active = f.who !== 'all' || f.recent || f.boost.length || f.concerns;
    return `<details class="rv-tune" ${st.tuneOpen || active ? 'open' : ''}><summary>${ic('sliders')}Adjust what matters${active ? ' <span class="rv-on">on for this decision</span>' : ''}</summary>
      <p class="rv-ro">These change what you see right now. They don’t change your Travel DNA unless you choose to keep one.</p>
      <div class="rv-tr"><label for="rv-who">Reviews from</label><select id="rv-who" data-f="rv-who"><option value="all"${f.who === 'all' ? ' selected' : ''}>Everyone</option>${party ? `<option value="similar"${f.who === 'similar' ? ' selected' : ''}>Travelers like me (${esc(RV.WHO[party])})</option>` : ''}${Object.keys(RV.WHO).map(w => `<option value="${w}"${f.who === w ? ' selected' : ''}>${esc(cap(RV.WHO[w]))}</option>`).join('')}</select></div>
      <div class="rv-tr rv-ck"><label><input type="checkbox" data-f="rv-recent"${f.recent ? ' checked' : ''}><span>Recent only (last 12 months)</span></label><label><input type="checkbox" data-f="rv-conc"${f.concerns ? ' checked' : ''}><span>Concerns first</span></label></div>
      <fieldset class="rv-pf"><legend>Prioritize</legend>${pri.map(k => `<button type="button" data-a="rv-boost" data-k="${k}" aria-pressed="${f.boost.includes(k)}">${esc(TH[k].label)}</button>`).join('')}</fieldset>
      ${f.boost.map(k => RV.kept(k) ? '' : st.keepAsk === k ? `<div class="rv-keep" role="group" aria-label="Keep ${esc(TH[k].label)}"><p>Add “${esc(TH[k].label)} matters most” to your Travel DNA, so it shapes future trips? You can remove it any time in your profile.</p><button type="button" class="btn pri sm" data-a="rv-keep" data-k="${k}" data-y="1">Yes, keep it</button><button type="button" class="btn sec sm" data-a="rv-keep" data-k="${k}" data-y="0">Not now</button></div>` : `<button type="button" class="rv-lnk" data-a="rv-keepask" data-k="${k}">Keep ${esc(TH[k].label.toLowerCase())} in my Travel DNA</button>`).join(' ')}
      ${active ? '<button type="button" class="rv-lnk" data-a="rv-reset">Back to my profile</button>' : ''}</details>`;
  }

  /* ---------- the dialog ---------- */
  const TABS = [['you', 'For you'], ['themes', 'Themes'], ['reviews', 'Reviews'], ['ask', 'Ask']];
  function paint() {
    if (!dlg || !st) return; const A = RV.analyze(st.id, RV.lens(st.tripId)), e = A.entity, y = dlg.querySelector('.rv-body') ? dlg.querySelector('.rv-body').scrollTop : 0, f = document.activeElement, fk = f && dlg.contains(f) ? (f.id || '') + (f.dataset.a || '') + (f.dataset.k || '') + (f.dataset.f || '') : '';
    const body = st.tab === 'you' ? forYou(A) : st.tab === 'themes' ? themes(A) : st.tab === 'reviews' ? reviewsView(A) : askView(A);
    dlg.innerHTML = `<div class="rv-in"><header class="rv-hd"><div><p class="rv-eye">${e.kind === 'stay' ? TYPE[e.listing.type] + ' · ' + esc(((DNA.exp.area(e.place, e.area) || {}).name) || '') : 'Experience'}${e.kind === 'stay' ? '' : ' · ' + esc(((DNA.exp.area(e.place, e.area) || {}).name) || '')}</p><h2 id="rv-t" tabindex="-1">${esc(e.name)}</h2>
      <p class="rv-meta">${A.total ? `${A.total} demonstration ${A.total === 1 ? 'review' : 'reviews'}${A.avg && !A.filtered ? ` · average ${A.avg} of 5` : ''}` : 'No reviews yet'}</p></div><button type="button" class="rv-x" data-a="rv-close" aria-label="Close reviews">${ic('x')}</button></header>
      <details class="rv-key"><summary>How to read this</summary><ul><li><b>Traveler review</b> is what someone wrote, unchanged.</li><li><b>Summary</b> is composed by rules from those reviews, with sources linked.</li><li><b>Interpreted for you</b> compares them with your trip and Travel DNA.</li><li><b>Listing</b> is what the property or venue lists, shown as unverified.</li><li><b>Not enough evidence</b> means the reviews can’t tell. Nothing is guessed.</li></ul><p class="rv-ro">Reviews and properties here are demonstration data. </p></details>
      ${tune(A)}
      <div class="rv-tabs" role="tablist" aria-label="Review views">${TABS.map(([k, l]) => `<button type="button" role="tab" id="rv-tab-${k}" aria-selected="${st.tab === k}" aria-controls="rv-panel" tabindex="${st.tab === k ? 0 : -1}" data-a="rv-tab" data-k="${k}">${l}${k === 'reviews' ? ` <small>${A.n}</small>` : ''}</button>`).join('')}</div>
      <div class="rv-body" id="rv-panel" role="tabpanel" aria-labelledby="rv-tab-${st.tab}" tabindex="0">${body}</div>
      <p class="vh" role="status" aria-live="polite" id="rv-live">${esc(st.live || '')}</p></div>`;
    const b = dlg.querySelector('.rv-body'); if (b) b.scrollTop = st.keepScroll === false ? 0 : y; st.keepScroll = true;
    if (fk) { const n = [...dlg.querySelectorAll('button,select,input,summary')].find(q => ((q.id || '') + (q.dataset.a || '') + (q.dataset.k || '') + (q.dataset.f || '')) === fk); if (n) n.focus({ preventScroll: true }); }
  }
  const say = m => { st.live = m; const n = dlg && dlg.querySelector('#rv-live'); if (n) n.textContent = m; };
  function ensure() {
    if (dlg) return dlg; dlg = document.createElement('dialog'); dlg.className = 'rv-dlg'; dlg.setAttribute('aria-labelledby', 'rv-t'); document.body.appendChild(dlg);
    dlg.addEventListener('close', () => { if (off) { off(); off = null; } const r = ret; ret = null; if (r && r.isConnected) r.focus({ preventScroll: true }); st = null; });
    dlg.addEventListener('click', e => {
      if (e.target === dlg) return dlg.close(); const b = e.target.closest('[data-a]'); if (!b || !st) return; const a = b.dataset.a, tid = st.tripId, T = () => RV.temp(tid);
      if (a === 'rv-close') dlg.close();
      else if (a === 'rv-tab') { st.tab = b.dataset.k; if (st.tab !== 'reviews') st.src = null; st.keepScroll = false; paint(); const t = dlg.querySelector('#rv-tab-' + st.tab); t && t.focus({ preventScroll: true }); }
      else if (a === 'rv-theme') { st.theme = st.theme === b.dataset.k ? null : b.dataset.k; paint(); }
      else if (a === 'rv-src') { st.src = { ids: b.dataset.ids.split(','), label: b.dataset.label }; st.tab = 'reviews'; st.keepScroll = false; paint(); say(`Showing the ${st.src.ids.length} reviews behind this.`); const h = dlg.querySelector('.rv-bn .rv-lnk'); h && h.focus({ preventScroll: true }); }
      else if (a === 'rv-clear') { st.src = null; paint(); }
      else if (a === 'rv-read') { st.hl = b.dataset.id; st.tab = 'reviews'; st.src = null; st.keepScroll = false; paint(); const n = dlg.querySelector('.rv-r.hl'); if (n) { n.scrollIntoView({ block: 'center' }); const a2 = n.querySelector('article'); a2.tabIndex = -1; a2.focus({ preventScroll: true }); } }
      else if (a === 'rv-boost') { const k = b.dataset.k, cur = T().boost; RV.setTemp(tid, { boost: cur.includes(k) ? cur.filter(x => x !== k) : cur.concat(k) }); st.tuneOpen = true; paint(); say(T().boost.includes(k) ? `${TH[k].label} is prioritized for this decision.` : `${TH[k].label} is back to normal.`); }
      else if (a === 'rv-reset') { RV.resetTemp(tid); st.src = null; st.keepAsk = null; paint(); say('Back to your profile.'); }
      else if (a === 'rv-keepask') { st.keepAsk = b.dataset.k; st.tuneOpen = true; paint(); }
      else if (a === 'rv-keep') { const k = b.dataset.k; st.keepAsk = null; if (b.dataset.y === '1') { RV.keep(k, true); RV.setTemp(tid, { boost: T().boost.filter(x => x !== k) }); st.tuneOpen = true; paint(); say(`Saved to your Travel DNA: ${TH[k].label} matters most.`); } else { paint(); say('Okay. It stays for this decision only.'); } }
      else if (a === 'rv-ex') { st.q = b.dataset.q; ask(); }
    });
    dlg.addEventListener('change', e => { const n = e.target, f = n.dataset.f; if (!st || !f) return; const tid = st.tripId; st.tuneOpen = true; if (f === 'rv-who') RV.setTemp(tid, { who: n.value }); else if (f === 'rv-recent') RV.setTemp(tid, { recent: n.checked }); else if (f === 'rv-conc') RV.setTemp(tid, { concerns: n.checked }); st.src = null; paint(); const A = RV.analyze(st.id, RV.lens(tid)); say(`${A.n} of ${A.total} reviews match. Summary and themes updated.`); });
    dlg.addEventListener('submit', e => { if (e.target.dataset.f === 'rv-ask') { e.preventDefault(); st.q = dlg.querySelector('#rv-q').value; ask(); } });
    dlg.addEventListener('keydown', e => { const t = e.target.closest && e.target.closest('[role=tab]'); if (t && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { const ks = TABS.map(x => x[0]), i = ks.indexOf(t.dataset.k), j = e.key === 'Home' ? 0 : e.key === 'End' ? ks.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + ks.length) % ks.length; e.preventDefault(); st.tab = ks[j]; st.keepScroll = false; paint(); dlg.querySelector('#rv-tab-' + ks[j]).focus(); } });
    return dlg;
  }
  function ask() {
    const A = RV.analyze(st.id, RV.lens(st.tripId));
    const result = RV.answer(st.id, st.q, A.lens);
    const show = ans => { st.ans = ans; st.tab = 'ask'; paint(); say(ans.direct || ans.text || ''); const q = dlg.querySelector('#rv-q'); q && q.focus({ preventScroll: true }); };
    if (result && typeof result.then === 'function') {
      st.ans = { direct: 'Looking through the reviews...', simulated: false, source: 'loading', evidence: [], conflicts: [], caveat: '' };
      st.tab = 'ask'; paint();
      result.then(show).catch(() => show({ direct: 'Could not get an answer right now. Try again.', simulated: true, source: 'error', evidence: [], conflicts: [], caveat: '' }));
    } else show(result);
  }
  function open(id, o) {
    o = o || {}; if (!RV.entity(id)) return; const t = o.tripId ? { id: o.tripId } : I.current(); ensure();
    st = { id, tripId: t ? t.id : null, tab: o.tab || 'you', theme: o.theme || null, src: null, hl: null, ans: null, q: o.q || '', keepScroll: false };
    ret = o.returnFocus || document.activeElement; paint(); if (!dlg.open) dlg.showModal(); const h = dlg.querySelector('#rv-t'); h && h.focus({ preventScroll: true });
    off = RV.on(() => { if (dlg && dlg.open) paint(); });
    if (o.q) ask();
  }

  /* ---------- the quiet line other pages place on a card ---------- */
  function teaser(id, o) {
    const e = RV.entity(id); if (!e) return ''; const T = RV.teaser(id); if (!T.n) return ''; const icn = { match: 'check', concern: 'alert', mixed: 'swap', unknown: 'info' }[T.tone];
    return `<div class="rv-tz k-${T.tone}"><button type="button" class="rv-tzb" data-rv="${esc(id)}" aria-haspopup="dialog">${ic(icn)}<span><b>${T.n ? esc(T.text) : 'No reviews yet'}</b>${T.n ? `<small>${T.n} demonstration ${T.n === 1 ? 'review' : 'reviews'} · see what they mean for you</small>` : ''}</span></button></div>`;
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-rv]'); if (b && !(dlg && dlg.contains(b))) { e.preventDefault(); open(b.dataset.rv, { returnFocus: b, tab: b.dataset.tab }); } });
  DNA.reviewui = { open, teaser, close() { if (dlg && dlg.open) dlg.close(); } };
})();
