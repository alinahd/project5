/* VIEW: the pieces of the workspace that change the plan. Pure HTML builders; the workspace owns state and events.
     edit(st, block, day)  controls for one activity: day, time, length, importance, protection, remove, replace
     add(st)               experiences that could be added, each with where it would fit
     proposal(st)          a suggestion: what it does, what it costs, each change on its own, what stays, whether it is still sound
     ask(st)               a request in the traveler's own words, versions of the trip, what you changed, undo, a Travel DNA question
   HONESTY: suggestions here come from rules applied to the plan (simulated). A live model would hand over the same structured actions and
   they would be checked the same way. Prices, hours and travel times are prototype estimates. */
(function () {
  const X = DNA.exp, TV = DNA.tripview, PLN = DNA.planner;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ic = (n, c) => `<svg class="ic ${c || ''}" viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/sprite.svg#i-${n}"/></svg>`;
  const money = n => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
  const sgn = n => (n < 0 ? '−$' : '+$') + Math.abs(Math.round(n)).toLocaleString('en-US');
  const rng = r => r[0] === r[1] ? money(r[0]) : `${money(r[0])}–${money(r[1]).replace('$', '')}`;
  const nm = id => String((X.get(id) || {}).name || id || '').split(/[:,]/)[0];
  const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const DENS = { light: 'Light', easy: 'Easy', full: 'Full', packed: 'Over your pace' };

  /* ---------- one activity ---------- */
  function edit(st, b, d) {
    const V = st.V, e = V.entries.find(q => q.id === b.id) || {}, booked = e.level === 'booked', timeSet = !!(e.slot && e.slot.start), N = V.days.length, dis = booked ? ' disabled' : '';
    const alts = X.list(st.place.id).filter(y => y.id !== b.id && !V.entries.some(q => q.id === y.id && q.level !== 'saved') && y.interests.some(k => (X.get(b.id).interests || []).includes(k))).sort((p, q) => Math.abs(p.cost.usd[1] - X.get(b.id).cost.usd[1]) - Math.abs(q.cost.usd[1] - X.get(b.id).cost.usd[1])).slice(0, 4);
    return `<section class="wp-ed" aria-labelledby="wp-edh"><h3 id="wp-edh">${ic('sliders')}Change this</h3>
      ${booked ? `<p class="wp-note">${ic('lock')}<span>You marked this as booked. It stays where it is. If the booking has changed, unlock it here; that only changes this plan, it does not cancel, refund or change a real reservation.</span></p>` : ''}
      <div class="wp-row"><label for="wp-day">Day</label><select id="wp-day" data-e="day"${dis}>${V.days.map(q => `<option value="${q.n}"${q.n === d.n ? ' selected' : ''}>Day ${q.n}${q.dowName ? ' · ' + q.dowName.slice(0, 3) : ''}</option>`).join('')}</select></div>
      <div class="wp-row"><label for="wp-start">Start time</label><input id="wp-start" type="time" step="900" value="${hhmm(b.startMin)}" data-e="start"${dis}>
        <span class="wp-pair"><button type="button" class="wp-b" data-e="shift" data-v="-30"${dis} aria-label="30 minutes earlier">−30</button><button type="button" class="wp-b" data-e="shift" data-v="30"${dis} aria-label="30 minutes later">+30</button></span></div>
      
      <div class="wp-row"><span id="wp-len">Time here</span><span class="wp-pair" role="group" aria-labelledby="wp-len"><button type="button" class="wp-b" data-e="dur" data-v="-15"${dis} aria-label="15 minutes shorter">−15</button><output aria-live="polite">${TV.hm(b.durMin)}</output><button type="button" class="wp-b" data-e="dur" data-v="15"${dis} aria-label="15 minutes longer">+15</button></span></div>
      ${booked ? '' : `<fieldset class="wp-seg"><legend>Importance</legend><label><input type="radio" name="wp-lv" value="interested" data-e="level"${e.level === 'interested' ? ' checked' : ''}><span>Would like</span></label><label><input type="radio" name="wp-lv" value="must" data-e="level"${e.level === 'must' ? ' checked' : ''}><span>Must-do</span></label></fieldset>`}
      <div class="wp-chk"><label><input type="checkbox" data-e="ptime"${timeSet ? ' checked' : ''}${dis}><span>Keep it at this time</span></label></div>
      <div class="wp-btns">${booked ? `<button type="button" class="btn sec sm" data-e="unbook">${ic('lock')}Unlock in this plan</button>` : `<button type="button" class="btn sec sm" data-e="remove">${ic('x')}Take out of the plan</button>`}</div>
      ${!booked && alts.length ? `<details class="wp-rep"><summary>Swap for something else</summary><ul>${alts.map(y => { const dc = ((y.cost.usd[0] + y.cost.usd[1]) - (X.get(b.id).cost.usd[0] + X.get(b.id).cost.usd[1])) / 2; return `<li><button type="button" data-e="replace" data-with="${esc(y.id)}"><b>${esc(nm(y.id))}</b><small>${(n => n ? esc(n.text) + ' · ' : '')(DNA.reviews && DNA.reviews.note(y.id))}${y.cost.free ? 'Free' : (dc < 0 ? 'about $' + Math.round(-dc) + ' less' : dc > 0 ? 'about $' + Math.round(dc) + ' more' : 'similar cost')} · ${esc(y.interests.slice(0, 2).join(', '))}</small></button></li>`; }).join('')}</ul></details>` : ''}
      
      <p class="wp-msg" id="wp-msg" role="status" aria-live="polite">${esc(st.msg || '')}</p></section>`;
  }

  /* ---------- add ---------- */
  function add(st) {
    const L = st.addList || [], N = st.V.days.length;
    return `<div class="wp-add"><button type="button" class="ws-back" data-a="add-close">← Trip overview</button><p class="ws-eye">Add to the plan</p><h2 id="wp-ah" tabindex="-1">Experiences that could fit</h2>
      
      ${L.length ? `<ul class="wp-ul">${L.map(c => `<li class="wp-it"><div class="wp-ih"><b>${esc(nm(c.id))}</b><span>${c.free ? 'Free' : rng(c.cost) + ' est.'}</span></div><p class="wp-tags">${esc(c.tags)}</p>${DNA.reviewui ? DNA.reviewui.teaser(c.id) : ''}
        ${c.best ? `<p class="wp-fit${c.best.ok ? '' : ' bad'}">${ic(c.best.ok ? 'check' : 'alert')}<span><b>Day ${c.best.day}.</b> ${esc(c.best.note.replace(/^./, m => m.toUpperCase()))}</span></p>
        <div class="wp-btns"><button type="button" class="btn pri sm" data-e="add" data-id="${esc(c.id)}" data-day="${c.best.day}">Add to day ${c.best.day}</button>
        ${c.others.length ? `<label class="vh" for="wp-od-${esc(c.id)}">Another day for ${esc(nm(c.id))}</label><select id="wp-od-${esc(c.id)}" data-e="addday" data-id="${esc(c.id)}"><option value="">Another day…</option>${c.others.map(o => `<option value="${o.day}">Day ${o.day}${o.ok ? '' : ' (adds a problem)'}</option>`).join('')}</select>` : ''}</div>` : '<p class="wp-fit bad">' + ic('alert') + '<span>No day has room for it.</span></p>'}</li>`).join('')}</ul>` : '<p class="ws-ro">Nothing else in this place matches yet.</p>'}
      <p class="ws-ro"><a href="#/place/${esc(st.place.id)}">Browse every experience in ${esc(st.place.name)}</a></p></div>`;
  }

  /* ---------- a suggestion ---------- */
  const opText = a => ({ move: `Move ${nm(a.id)} to day ${a.day}${a.start ? ' at ' + a.start : ''}`, remove: `Take out ${nm(a.id)}`, add: `Add ${nm(a.id)}${a.day ? ' on day ' + a.day : ''}`, replace: `Swap ${nm(a.id)} for ${nm(a.with)}`, dur: `${nm(a.id)}: ${a.min} min`, stay: 'Choose a different place to stay', pace: `Plan for a ${{ slow: 'relaxed', balanced: 'balanced', fast: 'full' }[a.v]} pace`, walk: 'Plan for little walking', days: `Make it a ${a.n}-day trip`, constraint: 'Update what this trip needs to be', unbook: `Unlock ${nm(a.id)}`, protect: `Keep ${nm(a.id)}`, level: `${nm(a.id)}: ${a.level}` }[a.op] || a.op);
  const dc = r => r && (r[0] || r[1]) ? `<span class="wp-chip ${r[1] <= 0 && r[0] <= 0 ? 'down' : 'up'}">${r[0] === r[1] ? sgn(r[0]) : sgn(r[0]) + ' to ' + sgn(r[1])}</span>` : '';
  function metricsHtml(ev, p) {
    const a = ev.m0, b = ev.m1, row = (l, x, y, f) => `<div><dt>${l}</dt><dd>${f(x)} <span aria-hidden="true">→</span><span class="vh"> to </span> <b>${f(y)}</b></dd></div>`;
    return `<dl class="wp-met">${row('Estimated cost', a.cost, b.cost, rng)}${p.intent.kind === 'budget' ? `<div><dt>Your target</dt><dd>${money(p.intent.params.target)}</dd></div>` : ''}${row('Activities', a.activities, b.activities, n => n)}${row('Open time', a.freeMin, b.freeMin, m => TV.hm(m))}${row('Getting around', Math.round((a.travelMin[0] + a.travelMin[1]) / 2 / 5) * 5, Math.round((b.travelMin[0] + b.travelMin[1]) / 2 / 5) * 5, m => TV.hm(m))}${a.days !== b.days ? row('Days', a.days, b.days, n => n) : ''}</dl>`;
  }
  function component(ev, p) {
    const days = (f, g) => `<ul class="wp-days">${ev.m1.perDay.map((y, i) => { const x = ev.m0.perDay[i] || y; return f(x, y) ? `<li><b>Day ${y.n}</b> ${g(x, y)}</li>` : ''; }).join('')}</ul>`;
    if (p.component === 'budget') { const B = ev.v1.budget; return `<section class="wp-cmp" aria-label="Budget comparison"><h4>Budget comparison</h4><p class="ws-ro">${B.bookedCount ? `Already booked by you: ${rng(B.bookedUsd)}. That cost stays; it isn’t counted as a saving.` : 'Nothing is booked yet, so every cost can still change.'} ${B.stay ? `The stay is counted once, in ${esc(B.stay.name.toLowerCase())}.` : ''}</p></section>`; }
    if (p.component === 'timeline') { const h = days((x, y) => x.density !== y.density || x.free !== y.free, (x, y) => `${DENS[x.density]} → <b>${DENS[y.density]}</b> · open ${TV.hm(x.free)} → ${TV.hm(y.free)}`); return `<section class="wp-cmp" aria-label="Timeline preview"><h4>What changes day by day</h4>${h.includes('<li>') ? h : '<p class="ws-ro">No day changes.</p>'}</section>`; }
    if (p.component === 'geo') { const h = days((x, y) => x.walk !== y.walk || x.travel !== y.travel, (x, y) => `walking about ${x.walk} → <b>${y.walk} min</b> · getting around ${x.travel} → ${y.travel} min`); return `<section class="wp-cmp" aria-label="Geographic comparison"><h4>Walking and getting around</h4>${h.includes('<li>') ? h : '<p class="ws-ro">No day changes.</p>'}<p class="ws-ro">Approximate, straight-line based.</p></section>`; }
    if (p.component === 'conflict') return `<section class="wp-cmp" aria-label="Scheduling conflict"><h4>What this runs into</h4>${(p.problems || []).length ? `<ul class="wp-pr">${p.problems.map(t => `<li>${ic('alert')}${esc(t)}</li>`).join('')}</ul>` : '<p class="ws-ro">Nothing in conflict.</p>'}</section>`;
    return '';
  }
  /* what the traveler needs to know before saying yes to a change made mid-trip */
  function companion(p, ev, selSet) {
    const c = p.companion, m0 = ev.m0, m1 = ev.m1, acts = p.actions.filter(a => selSet.has(a.key)), moved = acts.filter(a => ['move', 'remove', 'replace', 'dur', 'add'].includes(a.op)).map(a => opText(a));
    const dT = Math.round((m1.travelMin[0] + m1.travelMin[1]) / 2 - (m0.travelMin[0] + m0.travelMin[1]) / 2), dC = [m1.cost[0] - m0.cost[0], m1.cost[1] - m0.cost[1]], kept = (p.preserved || []).filter(k => k.why === 'Booked by you' || k.why === 'Time you set');
    return `<section class="wp-co" aria-label="What this means"><h4>What this means</h4><ul>
      <li><b>What changes:</b> ${moved.length ? esc(moved.join('; ')) : 'Nothing yet.'}</li>
      <li><b>Reservations:</b> ${kept.length ? `${kept.map(k => esc(k.name)).join(', ')} stay${kept.length === 1 ? 's' : ''} as ${kept.length === 1 ? 'it is' : 'they are'}.` : 'None of your reservations are touched.'} Nothing is cancelled or changed with any venue.</li>
      <li><b>Getting around:</b> ${dT === 0 ? 'About the same.' : dT < 0 ? `About ${-dT} min less, estimated.` : `About ${dT} min more, estimated.`}</li>
      <li><b>Cost:</b> ${dC[0] === 0 && dC[1] === 0 ? 'No change.' : dC[1] <= 0 ? `About ${money(-dC[0])}–${money(-dC[1]).replace('$', '')} less, estimated.` : `Up to ${money(dC[1])} more, estimated.`}</li>
      <li><b>Still workable:</b> ${ev.diff && ev.diff.newIssues.length ? 'It adds ' + ev.diff.newIssues.length + (ev.diff.newIssues.length === 1 ? ' problem' : ' problems') + ' (shown below).' : 'Yes, checked against your days.'}</li></ul>
      ${c.note ? `<p class="ws-ro">${ic('info')} ${esc(c.note)} ${c.source === 'practice' ? 'Practice scenario.' : ''}</p>` : ''}</section>`;
  }
  function proposal(st) {
    const p = st.prop, ev = st.ev; if (!p || !ev) return '';
    const stale = ev.stale, sel = st.sel2, edit = p.intent.kind === 'edit', n = p.actions.filter(a => sel.has(a.key)).length, bad = ev.reasons && ev.reasons.length;
    const name = k => { const a = p.actions.find(q => q.key === k); return a ? opText(a) : k; };
    const tone = stale ? 'stale' : p.goalMet === false || ev.goalLost ? 'part' : bad ? 'bad' : 'ok';
    return `<div class="wp-prop"><button type="button" class="ws-back" data-a="reject">← Not now</button>
      <p class="ws-eye">${p.source === 'ai' ? 'AI suggestion' : 'Suggestion'}</p><h2 id="wp-ph" tabindex="-1">${esc(p.label || p.intent.text)}</h2>
      ${stale ? `<p class="wp-banner">${ic('alert')}<span>Your itinerary changed after this was suggested, so it isn’t applied. <button type="button" class="wp-lnk" data-a="refresh">Check it again against the current plan</button></span></p>` : ''}
      ${p.goalNote ? `<p class="wp-goal k-${tone}">${ic(tone === 'ok' ? 'check' : 'info')}<span>${esc(ev.goalLost ? 'With only the changes you picked, it doesn’t reach your goal.' : p.goalNote)}</span></p>` : ''}
      <p class="wp-why">${esc(p.explain)}</p>
      ${p.companion && !stale ? companion(p, ev, st.sel2) : ''}
      ${!stale && p.actions.length ? metricsHtml(ev, p) : ''}${!stale && p.actions.length ? component(ev, p) : ''}
      ${!p.actions.length ? `<p class="wp-un">${ic('info')} Nothing to change within what you asked me to keep.</p>` : `<section aria-labelledby="wp-ah2"><h3 id="wp-ah2">${edit ? 'Your change and adjustments' : 'Changes'} <small>${n} of ${p.actions.length} chosen</small></h3>
      <ul class="wp-al">${p.actions.map(a => { const needs = (a.needs || []).filter(k => p.actions.some(q => q.key === k)), on = sel.has(a.key); return `<li class="${on ? 'on' : ''}"><label><input type="checkbox" data-pa="${a.key}"${on ? ' checked' : ''}${stale ? ' disabled' : ''}><span class="wp-ab"><b>${esc(opText(a))}</b>${a.why && a.why !== 'The change you made.' ? `<small>${esc(a.why)}</small>` : a.why ? '<small>The change you made.</small>' : ''}${needs.length ? `<small class="wp-dep">Goes with: ${needs.map(k => esc(name(k))).join('; ')}</small>` : ''}${a.optional ? '<small class="wp-opt">Optional adjustment</small>' : ''}</span>${a.impact ? dc(a.impact.costUsd) : ''}</label></li>`; }).join('')}</ul></section>`}
      ${p.preserved && p.preserved.length ? `<details class="wp-keep"><summary>${ic('lock')}Stays exactly as it is <small>${p.preserved.length}</small></summary><ul>${p.preserved.map(k => `<li><b>${esc(k.name)}</b> <small>${esc(k.why)}</small></li>`).join('')}</ul></details>` : ''}
      ${p.tradeoffs && p.tradeoffs.length ? `<section class="wp-tr"><h4>What you give up</h4><ul>${p.tradeoffs.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
      ${p.unresolved && p.unresolved.length ? `<section class="wp-un"><h4>${ic('info')}Still open</h4><ul>${p.unresolved.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
      ${p.choices ? `<section class="wp-ch"><h4>To go further, you could</h4><div class="wp-btns">${p.choices.map(c => `<button type="button" class="btn sec sm" data-a="widen" data-k="${c.k}">${esc(c.label)}</button>`).join('')}</div></section>` : ''}
      ${!stale ? `<p class="wp-chk2 k-${ev.v1 && ev.diff.newIssues.length ? 'warn' : 'ok'}" role="status">${bad ? esc(ev.reasons.join(' ')) : ev.diff.newIssues.length ? `Checked against your days: this would add ${ev.diff.newIssues.length === 1 ? 'a problem' : ev.diff.newIssues.length + ' problems'}: ${esc(ev.diff.newIssues.slice(0, 2).map(i => i.text).join(' '))}` : ev.diff.resolved.length ? `Checked against your days: this clears ${ev.diff.resolved.length} ${ev.diff.resolved.length === 1 ? 'problem' : 'problems'} and adds none.` : 'Checked against your days: no new problems.'}</p>` : ''}
      <div class="wp-foot">${n || edit ? `<button type="button" class="btn pri" data-a="accept"${stale || bad || !n ? ' disabled' : ''}>${edit ? (n > 1 ? 'Apply with ' + (n - 1) + (n === 2 ? ' adjustment' : ' adjustments') : 'Apply as it is') : n === p.actions.filter(a => !a.optional).length && p.actions.every(a => !a.optional || !sel.has(a.key)) ? 'Apply all changes' : `Apply ${n} ${n === 1 ? 'change' : 'changes'}`}</button>` : ''}
        <button type="button" class="btn sec" data-a="reject">${edit ? 'Cancel' : 'Not now'}</button>${edit ? '' : '<button type="button" class="btn sec" data-a="another">Show me another way</button>'}</div>
      <p class="ws-ro">You can undo this. Real bookings don’t change.</p></div>`;
  }

  /* ---------- ask, versions, history ---------- */
  const EXT = ['What can I do in the next two hours?', 'Where should I eat before my next reservation?', 'I’m tired. Can we make today less busy?', 'Is there something interesting nearby?', 'I want to spend less money today', 'What should I do if it starts raining?'];
  const EX = ['Make it cheaper without changing the hotel', 'Day 2 is too much', 'I want to walk less', 'More local food'];
  function ask(st, t) {
    const hist = PLN.history(t.id, st.place.id), q = st.question, learn = PLN.suggestion();
    return `<section class="wp-ask" aria-labelledby="wp-qh"><h3 id="wp-qh">${ic('proposal')}${st.T ? 'Ask, or change today' : 'Change anything, just ask'}</h3>
      <form data-f="ask"><label for="wp-q">Say what you’d like to be different</label><div class="wp-qr"><input id="wp-q" type="text" autocomplete="off" placeholder="For example: make it cheaper" value="${esc(st.qtext || '')}"><button class="btn pri sm" type="submit">Suggest</button></div></form>
      <ul class="wp-ex">${(st.T ? EXT : EX).map(e => `<li><button type="button" data-a="ask" data-q="${esc(e)}">${esc(e)}</button></li>`).join('')}</ul>
      ${q ? `<div class="wp-qa" role="status"><p>${esc(q.text)}</p>${q.choices && q.choices.length ? `<div class="wp-btns">${q.choices.map(c => `<button type="button" class="btn sec sm" data-a="${c.fill ? 'fill' : 'ask'}" data-q="${esc(c.fill || c.text)}">${esc(c.label)}</button>`).join('')}</div>` : ''}</div>` : ''}
      <details class="wp-ver"><summary>See a different version of this trip</summary><ul>${PLN.VERSIONS.map(v => `<li><button type="button" data-a="ver" data-k="${v.key}">${esc(v.label)}</button></li>`).join('')}</ul></details>
      ${DNA.ai.mode === 'scripted' ? '<p class="ws-ro">AI suggests, you approve.</p>' : DNA.ai.status().on ? '<p class="wp-ai on">✓ AI is connected. It suggests, you approve.</p>' : '<p class="wp-ai">Using the built-in planner. <button type="button" class="wp-lnk" data-a="ai-open">Connect AI</button></p>'}</section>
      ${learn ? `<section class="wp-learn" aria-label="Travel DNA"><p>${ic('heart')}${esc(learn.text)}</p><div class="wp-btns"><button type="button" class="btn pri sm" data-a="learn" data-k="${learn.key}" data-y="1">Yes, remember it</button><button type="button" class="btn sec sm" data-a="learn" data-k="${learn.key}" data-y="0">No, just for this trip</button></div></section>` : ''}
      ${hist.length ? `<section class="wp-hist" aria-labelledby="wp-hh"><h3 id="wp-hh">${ic('clock')}What you’ve changed</h3>
      ${st.undoConf ? `<div class="wp-banner" role="alert">${ic('alert')}<span>${esc(st.undoConf.reason)} <span class="wp-btns"><button type="button" class="btn sec sm" data-a="undo-force">Undo anyway</button><button type="button" class="btn sec sm" data-a="undo-keep">Keep my changes</button></span></span></div>` : ''}
      <ol>${hist.slice(0, 5).map((h, i) => `<li>${esc(h.label)}${i === 0 ? ' <button type="button" class="wp-lnk" data-a="undo">Undo</button>' : ''}</li>`).join('')}</ol></section>` : ''}`;
  }
  DNA.planui = { edit, add, proposal, ask, opText, hhmm };
})();
