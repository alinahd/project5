/* VIEW: the traveling parts of the itinerary workspace. Pure HTML builders for the workspace, plus one dialog for the essentials and settings.
     nowCard(st)    the next thing, how long there is, and the two taps that matter, above the day
     panel(st)      the right-hand panel while traveling: ask, quiet suggestions, open time, what is left, what is being used
     nearby(st)     ideas that fit the time, with the reasons, the reviews and the ways to use them
     open(t, p, tab) essentials (stay, reservations, references, saved places, notes) and settings (dates, location, suggestions, practice time)
   The workspace owns state and events. Nothing here changes the plan; changes are proposals from DNA.companion. */
(function () {
  const TR = DNA.travel, CP = DNA.companion, X = DNA.exp;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ic = (n, c) => `<svg class="ic ${c || ''}" viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/sprite.svg#i-${n}"/></svg>`;
  const clock = TR.clock12, dur = TR.dur, money = n => '$' + Math.round(n).toLocaleString('en-US');
  const dirUrl = o => `https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lng}&travelmode=walking`;
  const dirLink = (o, label) => o && o.lat != null ? `<a class="td-dir" href="${dirUrl(o)}" target="_blank" rel="noopener">${ic('route')}${label || 'Directions'}<span class="vh"> (opens your maps app in a new tab)</span></a>` : '';
  const TAG = { you: ['You entered', 'td-you'], demo: ['Demonstration data', 'td-demo'] };
  const tag = k => `<span class="td-tag ${TAG[k][1]}">${TAG[k][0]}</span>`;

  /* ---------- the state of a trip, in the header ---------- */
  const stageChip = (st) => {
    const s = st.stage; if (!s) return '';
    const text = s.key === 'traveling' ? `Traveling · day ${s.day} of ${s.days}` : s.key === 'upcoming' ? `Starts in ${s.daysTo} ${s.daysTo === 1 ? 'day' : 'days'}` : s.key === 'completed' ? 'Trip completed' : 'Planning';
    return `<button type="button" class="td-chip k-${s.key}" data-t="settings" aria-haspopup="dialog">${ic(s.key === 'traveling' ? 'compass' : s.key === 'completed' ? 'check' : 'calendar')}<span>${esc(text)}</span><span class="vh">. Open trip settings.</span></button>`;
  };
  const banners = st => {
    const n = TR.now(), off = !DNA.live.online();
    return `${n.practice ? `<p class="td-bn k-practice" role="status">${ic('clock')}<span><b>Practice time:</b> it’s ${clock(n.min)} on ${esc(n.date)} in this trip. Nothing here is live. <button type="button" class="td-lk" data-t="settings">Change or turn off</button></span></p>` : ''}${off ? `<p class="td-bn k-off" role="status">${ic('alert')}<span><b>You’re offline.</b> Your plan and essentials are saved on this device. Maps and anything that needs a connection won’t load.</span></p>` : ''}`;
  };

  /* ---------- now and next ---------- */
  function nowCard(st) {
    const T = st.T; if (!T) return ''; const n = T.now;
    const actions = (a, o) => `<div class="td-acts"><button type="button" class="btn pri" data-t="done" data-id="${esc(a.id)}">${ic('check')}Done</button><button type="button" class="btn sec" data-t="skip" data-id="${esc(a.id)}">Skip</button>${dirLink(a, 'Directions')}<button type="button" class="btn sec" data-a="sel" data-id="${esc(a.id)}">Details</button></div>`;
    let h;
    if (T.unmarked.length && !T.current && T.unmarked[0]) { const a = T.unmarked[0]; h = `<p class="td-k">Did you do this?</p><h2 class="td-n">${esc(a.shortName)}</h2><p class="td-s">It was planned for ${a.start}. Mark it so today stays accurate.</p>${actions(a)}`; }
    else if (T.current) { const a = T.current, left = a.endMin - n.min; h = `<p class="td-k">Now</p><h2 class="td-n">${esc(a.shortName)}</h2><p class="td-s">${esc(a.areaName)} · until ${a.end}, about ${dur(left)} left${T.next ? `. Then ${esc(T.next.shortName)} at ${T.next.start}.` : '.'}</p>${actions(a)}`; }
    else if (T.next) { const a = T.next, until = a.startMin - n.min; h = `<p class="td-k">Next</p><h2 class="td-n">${esc(a.shortName)}<small> at ${a.start}${a.locked && a.timeLocked ? ' · reserved by you' : ''}</small></h2><p class="td-s">In ${dur(until)}${T.usableMin != null ? `. About <b>${dur(T.usableMin)}</b> free before you need to leave, after estimated travel` : ''}.</p>
      <div class="td-acts">${T.usableMin >= 30 ? `<button type="button" class="btn pri" data-t="nearby" data-min="${T.usableMin}">${ic('pin')}What fits in ${dur(T.usableMin)}?</button>` : ''}${dirLink(a, 'Directions')}<button type="button" class="btn sec" data-a="sel" data-id="${esc(a.id)}">Details</button><button type="button" class="btn sec" data-t="skip" data-id="${esc(a.id)}">Skip</button></div>`; }
    else h = `<p class="td-k">Today</p><h2 class="td-n">That’s everything planned</h2><p class="td-s">${T.done.length} done${T.skipped.length ? `, ${T.skipped.length} skipped` : ''}. The evening is yours.</p><div class="td-acts"><button type="button" class="btn pri" data-t="nearby">${ic('pin')}See what’s close by</button></div>`;
    return `${banners(st)}<section class="td-now" aria-labelledby="td-nh" data-has="${T.current ? 'now' : T.next ? 'next' : 'end'}"><span class="vh" id="td-nh">Now and next</span>${h}</section>`;
  }

  /* ---------- reasons the traveler can open ---------- */
  const factHtml = (it) => it.reviews.signals.length || it.reviews.note ? `<ul class="td-rf">${it.reviews.note ? `<li class="${it.reviews.note.tone}">${esc(it.reviews.note.text)}</li>` : ''}${it.reviews.signals.map(s => `<li class="${s.bad ? 'concern' : 'match'}">${esc(s.text)}</li>`).join('')}</ul>` : `<p class="td-ro">${it.reviews.n ? 'Reviews don’t point either way.' : 'No reviews yet.'}</p>`;
  function nearby(st) {
    const N = st.nearby; if (!N) return ''; const R = N.list, T = st.T;
    if (R.reason === 'no-location') return `<section class="td-nb" aria-labelledby="td-nbh"><h3 id="td-nbh">${ic('pin')}${esc(N.title)}</h3><p class="td-ro">I need to know where you are to find what’s close. Share your location, or pick an area. You can use the itinerary without either.</p><button type="button" class="btn pri sm" data-t="settings">Choose where you are</button></section>`;
    const loc = R.origin;
    return `<section class="td-nb" aria-labelledby="td-nbh"><h3 id="td-nbh">${ic('pin')}${esc(N.title)}</h3>
      <p class="td-ro">${R.window ? `Fits in about ${dur(R.window)}${R.nextAct ? `, back for ${esc(R.nextAct.name)} at ${R.nextAct.start}` : ''}. ` : ''}From ${esc(loc.label)}${loc.source === 'plan' || loc.source === 'base' ? ' (from your plan, not your position)' : ''}. ${R.tmp.light ? 'Kept light, as you asked. ' : ''}${R.tmp.cheap ? 'Kept cheap, as you asked. ' : ''}Travel and hours are estimates.</p>
      ${N.text ? `<p class="td-ro">${esc(N.text)}</p>` : ''}
      ${R.items.length ? `<ul class="td-nl">${R.items.map(it => `<li class="td-ni"><div class="td-nh"><b>${esc(it.name)}</b><span>${esc(it.cost)} est.</span></div><p class="td-nw">${esc(it.area || '')} · about ${dur(it.visitMin)} there</p>
        <ul class="td-wy">${it.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul>${factHtml(it)}<p class="td-ro">${esc(it.hoursNote)}</p>
        <div class="td-acts"><button type="button" class="btn pri sm" data-t="${N.replace ? 'nb-replace' : 'nb-add'}" data-id="${esc(it.id)}">${N.replace ? 'Replace ' + esc(TR.short(N.replace)) : 'Add to today'}</button>${N.replace ? `<button type="button" class="btn sec sm" data-t="nb-add" data-id="${esc(it.id)}">Add as well</button>` : ''}<button type="button" class="btn sec sm" data-t="nb-save" data-id="${esc(it.id)}" aria-pressed="${it.saved}">${it.saved ? 'Saved' : 'Save'}</button><button type="button" class="btn sec sm" data-rv="${esc(it.id)}">${ic('info')}Reviews</button>${dirLink(it, 'Directions')}</div></li>`).join('')}</ul>
        <div class="td-acts"><button type="button" class="btn sec sm" data-t="nb-more">${ic('swap')}Show different ideas</button><button type="button" class="btn sec sm" data-t="nb-close">Close</button></div>` : `<p class="td-empty">Nothing close fits in that time${R.window ? ` (${dur(R.window)})` : ''}. ${T && T.next ? 'You could replace your next activity, or take the time to rest.' : ''}</p><div class="td-acts"><button type="button" class="btn sec sm" data-t="nb-close">Close</button></div>`}</section>`;
  }

  /* ---------- the panel ---------- */
  function panel(st) {
    const T = st.T, t = st.t, p = st.place.id, sug = CP.suggest(t.id, p), ctx = TR.context(t.id, p), n = T.now, tmp = TR.temps(t.id, p);
    const last = T.done[T.done.length - 1], fbAsk = last && !TR.rec(t.id, p).fb[last.id] && TR.rec(t.id, p).done[last.id] && n.min - TR.rec(t.id, p).done[last.id].min < 240 ? last : null;
    const left = T.remaining.filter(a => a.status !== 'unmarked'), perDay = ctx.budget.perDay;
    return `<div class="td-pn"><header class="ws-rh"><p class="ws-eye">Day ${T.dayN} of ${T.stage.days} · ${esc(T.day.dowName || '')} ${clock(n.min)}</p><h2 id="ws-rt" tabindex="-1">${T.current ? 'In progress' : T.next ? `Next: ${esc(T.next.shortName)}` : 'Today is done'}</h2></header>
      ${st.done ? `<p class="wp-done" role="status">${ic('check')}<span>${esc(st.done)}</span></p>` : ''}
      ${DNA.planui.ask(st, st.t)}
      ${st.nearby ? nearby(st) : ''}
      ${sug.length ? `<section class="td-sg" aria-labelledby="td-sgh"><h3 id="td-sgh">Worth knowing</h3><ul>${sug.map(s => `<li class="td-sug k-${s.kind}"><b>${esc(s.title)}</b><p>${esc(s.text)}</p><details><summary>Why am I seeing this?</summary><p>${esc(s.why)} You can turn these down in trip settings.</p></details><div class="td-acts">${s.action.t === 'nearby' ? `<button type="button" class="btn pri sm" data-t="nearby" data-min="${s.action.minutes}">See what fits</button>` : s.action.t === 'ask' ? `<button type="button" class="btn pri sm" data-a="ask" data-q="${esc(s.action.q)}">Show me</button>` : s.action.t === 'mark' ? `<button type="button" class="btn pri sm" data-t="done" data-id="${esc(s.action.id)}">Done</button><button type="button" class="btn sec sm" data-t="skip" data-id="${esc(s.action.id)}">Skipped</button>` : dirLink(X.get(s.action.id), 'Directions')}<button type="button" class="btn sec sm" data-t="sug-no" data-k="${esc(s.id)}">Dismiss</button><button type="button" class="btn sec sm" data-t="sug-snooze" data-k="${esc(s.id)}">Later</button></div></li>`).join('')}</ul></section>` : ''}
      ${fbAsk ? `<section class="td-fb" aria-labelledby="td-fbh"><h3 id="td-fbh">How was ${esc(fbAsk.shortName)}?</h3><p class="td-ro">Used for ideas on this trip. It doesn’t change your Travel DNA.</p><div class="td-acts"><button type="button" class="btn sec sm" data-t="fb" data-id="${esc(fbAsk.id)}" data-v="loved">Loved it</button><button type="button" class="btn sec sm" data-t="fb" data-id="${esc(fbAsk.id)}" data-v="ok">It was okay</button><button type="button" class="btn sec sm" data-t="fb" data-id="${esc(fbAsk.id)}" data-v="no">Not for me</button></div></section>` : ''}
      <section class="td-left" aria-labelledby="td-lh"><h3 id="td-lh">${left.length ? 'What’s left today' : 'Today so far'}</h3>
        ${left.length ? `<ol>${left.map(a => `<li><button type="button" class="td-li" data-a="sel" data-id="${esc(a.id)}"><b>${a.start}</b> ${esc(a.shortName)}${a.status === 'now' ? ' <em>now</em>' : ''}${a.locked ? ' <i>reserved by you</i>' : ''}</button><span class="td-lq"><button type="button" class="td-ic" data-t="done" data-id="${esc(a.id)}" aria-label="Mark ${esc(a.shortName)} done">${ic('check')}</button><button type="button" class="td-ic" data-t="skip" data-id="${esc(a.id)}" aria-label="Skip ${esc(a.shortName)}">${ic('x')}</button></span></li>`).join('')}</ol>` : ''}
        ${T.done.length || T.skipped.length ? `<ul class="td-dn">${T.done.map(a => `<li>${ic('check')}<span>${esc(a.shortName)}</span> <button type="button" class="td-lk" data-t="undo" data-id="${esc(a.id)}">Undo</button></li>`).join('')}${T.skipped.map(a => `<li>${ic('x')}<s>${esc(a.shortName)}</s> skipped <button type="button" class="td-lk" data-t="undo" data-id="${esc(a.id)}">Put back</button></li>`).join('')}</ul>` : ''}
        ${T.windows.length ? `<p class="td-ro">Open time: ${T.windows.slice(0, 3).map(w => `${clock(w.from)}–${clock(w.to)}`).join(', ')}.</p>` : ''}
        <p class="td-ro">${perDay ? `Today’s plan is about ${money(T.costDoneUsd[1] + T.costAheadUsd[1])} against roughly ${money(perDay)} a day. ` : ''}Estimates; food and transport aren’t counted.</p></section>
      ${tmp.length ? `<section class="td-tmp" aria-labelledby="td-th"><h3 id="td-th">What you asked for today</h3><ul>${tmp.map(x => `<li>${esc(x.v.label || x.k)} <button type="button" class="td-lk" data-t="tmp-off" data-k="${esc(x.k)}">Turn off</button></li>`).join('')}</ul><p class="td-ro">For today only. Your Travel DNA isn’t changed.</p></section>` : ''}
      <div class="td-row"><button type="button" class="btn sec sm" data-t="ess">${ic('suitcase')}Essentials</button><button type="button" class="btn sec sm" data-t="settings">${ic('sliders')}Trip settings</button><button type="button" class="btn sec sm" data-a="open-day-all">${ic('calendar')}Whole itinerary</button></div>
      <details class="td-ctx"><summary>What I’m using to answer</summary><ul>${ctx.items.map(i => `<li><span class="td-src s-${i.src}">${{ trip: 'Trip', device: 'Device', practice: 'Practice', plan: 'Plan', you: 'You', dna: 'Travel DNA', manual: 'You picked', base: 'Plan' }[i.src] || i.src}</span> ${esc(i.text)}</li>`).join('')}</ul><p class="td-ro">Weather, delays, live opening hours and booking sync are ${DNA.live.providers.weather ? '' : 'not '}connected. I won’t guess at them.</p></details></div>`;
  }

  /* ---------- essentials and settings ---------- */
  let dlg, cur = null, ret = null;
  const field = (id, label, val, attrs) => `<label class="td-f" for="${id}"><span>${label}</span><input id="${id}" type="text" autocomplete="off" value="${esc(val)}" ${attrs || ''}></label>`;
  function essentialsHtml(t, p) {
    const E = TR.essentials(t, p), snap = TR.snapshotOf(t, p); if (!E) return '<p>Nothing planned yet.</p>';
    return `<section aria-labelledby="td-e1"><h3 id="td-e1">${ic('bed')}Where you’re staying</h3>${E.stay ? `<p><b>${esc(E.stay.name)}</b> in ${esc(E.stay.area)}, ${E.stay.nights} nights ${tag('demo')}</p><p class="td-ro">${esc(E.stay.sourceNote)}</p>${field('td-ref-stay', 'Booking reference (you can add one)', E.stay.ref, 'data-td="ref" data-key="stay"')}${field('td-note-stay', 'Address or note', E.stay.note, 'data-td="refnote" data-key="stay"')}${E.stay.lat != null ? dirLink(E.stay, 'Directions to your stay area') : ''}` : '<p class="td-ro">No stay chosen in this plan.</p>'}</section>
      <section aria-labelledby="td-e2"><h3 id="td-e2">${ic('lock')}Reservations</h3>${E.reserved.length ? `<ul class="td-el">${E.reserved.map(r => `<li><b>${esc(r.name)}</b> ${tag('you')}<p class="td-ro">Day ${r.day}${r.dow ? ' · ' + esc(r.dow) : ''}${r.date ? ' · ' + esc(r.date) : ''}${r.start ? ' · ' + esc(r.start) : ' · time not set'} · ${esc(r.area)}</p>${field('td-ref-' + esc(r.id), 'Booking reference', r.ref, `data-td="ref" data-key="${esc(r.id)}"`)}${dirLink(r, 'Directions')}</li>`).join('')}</ul><p class="td-ro">These are reservations you told us about. Nothing is synced, confirmed or checked with the venue.</p>` : '<p class="td-ro">No reservations marked. Mark one as booked on an experience and it appears here.</p>'}</section>
      <section aria-labelledby="td-e3"><h3 id="td-e3">${ic('heart')}Saved places</h3>${E.saved.length ? `<ul class="td-el">${E.saved.map(s => `<li><b>${esc(s.name)}</b> <span class="td-ro">${esc(s.area || '')}</span> ${dirLink(s, 'Directions')} <button type="button" class="td-lk" data-rv="${esc(s.id)}">Reviews</button></li>`).join('')}</ul>` : '<p class="td-ro">Nothing saved yet.</p>'}</section>
      <section aria-labelledby="td-e4"><h3 id="td-e4">${ic('train')}Getting around</h3><p>${E.transport.modes.length ? esc(E.transport.modes.join(', ')) : 'No preference set'} ${tag('demo')}</p><p class="td-ro">${esc(E.transport.note)} Transit lines, timetables and delays aren’t connected.</p></section>
      <section aria-labelledby="td-e5"><h3 id="td-e5">Notes for this trip</h3><label class="vh" for="td-notes">Notes</label><textarea id="td-notes" rows="4" data-td="notes" placeholder="Anything you want at hand: a door code, a phone number, a meeting point.">${esc(E.notes)}</textarea><p class="td-ro">${tag('you')} Kept on this device only.</p></section>
      <section aria-labelledby="td-e6"><h3 id="td-e6">${ic('info')}On this device</h3><p class="td-ro">${snap ? `A copy of these essentials was saved on this device at ${esc(new Date(snap.snapshotAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}. It is there if you lose signal.` : 'No copy saved yet.'} ${DNA.live.online() ? 'You’re online.' : 'You’re offline, so this is the saved copy.'}</p><button type="button" class="btn sec sm" data-td="snap">Save a fresh copy</button><p class="td-ro">${'serviceWorker' in navigator && navigator.serviceWorker.controller ? 'The app’s own files are also saved by your browser, so it can open without signal.' : 'The app’s own files may not open without signal on this browser.'} Everything here is held in this browser. Booking details aren’t verified by any booking service.</p></section>`;
  }
  function settingsHtml(t, p) {
    const s = TR.stage(t, p), r = TR.rec(t, p), set = TR.settings(), loc = TR.location(t, p), pr = DNA.practice.get(), place = DNA.places.get(p), areas = X.areas(p), today = TR.now();
    const prDate = pr ? pr.date : (r.start || today.date), prMin = pr ? DNA.practice.now().min : 9 * 60 + 30;
    return `<section aria-labelledby="td-s1"><h3 id="td-s1">${ic('calendar')}Trip dates</h3><p>Status: <b>${esc(s.label)}</b>${s.key === 'traveling' ? `, day ${s.day} of ${s.days}` : s.key === 'upcoming' ? `, starts in ${s.daysTo} ${s.daysTo === 1 ? 'day' : 'days'}` : ''}.</p>
      <label class="td-f" for="td-start"><span>First day of the trip</span><input id="td-start" type="date" value="${esc(r.start || '')}"></label>
      <div class="td-acts"><button type="button" class="btn pri sm" data-td="start-save">Save the date</button><button type="button" class="btn sec sm" data-td="start-today">Start today</button>${r.start ? `<button type="button" class="btn sec sm" data-td="start-clear">Back to planning</button><button type="button" class="btn sec sm" data-td="end">End the trip</button>` : ''}</div>
      <p class="td-ro">Setting a date changes how the itinerary looks today. If the weekday differs from the plan’s, the plan is re-checked for closing days. Nothing is booked.</p><p class="td-msg" role="status" id="td-msg"></p></section>
      <section aria-labelledby="td-s2"><h3 id="td-s2">${ic('pin')}Where you are</h3><p>${loc ? `Using: <b>${esc(loc.label)}</b> ${loc.source === 'device' ? '(your shared position)' : loc.source === 'manual' ? '(you picked it)' : '(from your plan; this isn’t your actual position)'}` : 'Not set.'}</p>
      <p class="td-ro">Your position is only used to find what’s close and how long it takes to get there. It stays on this device, and the itinerary works fully without it.</p>
      <div class="td-acts"><button type="button" class="btn sec sm" data-td="locate">${ic('pin')}Use my location</button>${r.loc ? '<button type="button" class="btn sec sm" data-td="loc-clear">Stop using it</button>' : ''}</div>
      <label class="td-f" for="td-area"><span>Or pick where you are</span><select id="td-area"><option value="">Choose an area…</option>${areas.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></label></section>
      <section aria-labelledby="td-s3"><h3 id="td-s3">${ic('sliders')}Suggestions while you travel</h3><fieldset class="td-seg"><legend class="vh">How much help</legend>${[['balanced', 'Balanced', 'Leave-by times, free time, tight spots'], ['minimal', 'Only what matters', 'Leave-by times and conflicts'], ['off', 'None', 'I’ll ask when I want something']].map(([v, l, d]) => `<label><input type="radio" name="td-help" value="${v}" ${set.help === v ? 'checked' : ''}><span><b>${l}</b><small>${d}</small></span></label>`).join('')}</fieldset>${Object.keys(r.dismissed).length ? '<button type="button" class="btn sec sm" data-td="undismiss">Show dismissed suggestions again</button>' : ''}</section>
      <section aria-labelledby="td-s4"><h3 id="td-s4">${ic('clock')}Practice time</h3><p class="td-ro">To try the traveling view before a real trip, set a pretend date and time. It only moves the clock. It doesn’t invent weather, delays or closures.</p>
      <div class="td-pr"><label class="td-f" for="td-pd"><span>Pretend date</span><input id="td-pd" type="date" value="${esc(prDate)}"></label><label class="td-f" for="td-pt"><span>Pretend time</span><input id="td-pt" type="time" value="${TR.hm(prMin)}"></label></div>
      <div class="td-acts"><button type="button" class="btn sec sm" data-td="practice-on">${pr ? 'Update practice time' : 'Use practice time'}</button>${pr ? '<button type="button" class="btn sec sm" data-td="practice-off">Use the real clock</button>' : ''}</div></section>`;
  }
  const ensure = () => { if (dlg) return; dlg = document.createElement('dialog'); dlg.className = 'td-dlg'; dlg.setAttribute('aria-labelledby', 'td-title'); document.body.appendChild(dlg);
    dlg.addEventListener('close', () => { if (cur && cur.dirty) cur.onChange && cur.onChange(); const r = ret; cur = null; r && r.isConnected && r.focus && r.focus({ preventScroll: true }); });
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); const tb = e.target.closest('[data-tab]'); if (tb) { cur.tab = tb.dataset.tab; paint(); } if (e.target.closest('[data-td=x]')) dlg.close(); const a = e.target.closest('[data-td]'); if (a && cur) act(a); });
    dlg.addEventListener('change', e => { if (!cur) return; const a = e.target; if (a.name === 'td-help') { TR.setSetting({ help: a.value }); cur.dirty = true; } else if (a.id === 'td-area') { const ar = X.area(cur.p, a.value); if (ar) { TR.setLocation(cur.t, cur.p, { mode: 'manual', lat: ar.lat, lng: ar.lng, label: 'In ' + ar.name }); cur.dirty = true; paint(); } } else if (a.dataset.td === 'ref') { TR.setRef(cur.t, cur.p, a.dataset.key, { ref: a.value }); } else if (a.dataset.td === 'refnote') { TR.setRef(cur.t, cur.p, a.dataset.key, { note: a.value }); } else if (a.dataset.td === 'notes') { TR.setNotes(cur.t, cur.p, a.value); } });
    dlg.addEventListener('keydown', e => { const tb = e.target.closest && e.target.closest('[role=tab]'); if (tb && /Arrow(Left|Right)/.test(e.key)) { cur.tab = cur.tab === 'ess' ? 'set' : 'ess'; paint(); dlg.querySelector('[role=tab][aria-selected=true]').focus(); e.preventDefault(); } });
  };
  const say = m => { const n = dlg.querySelector('#td-msg'); if (n) n.textContent = m; };
  async function act(a) {
    const k = a.dataset.td, { t, p } = cur, v = id => (dlg.querySelector('#' + id) || {}).value;
    if (k === 'snap') { TR.snapshot(t, p); paint(); }
    else if (k === 'start-save' || k === 'start-today') { const d = k === 'start-today' ? TR.now().date : v('td-start'); if (!d) return say('Choose a date first.'); const r = TR.setStart(t, p, d); cur.dirty = true; paint(); say(`Trip starts ${d}.${r.synced != null ? ' The plan’s weekday was updated to match, so closing days are checked correctly.' : ''}`); }
    else if (k === 'start-clear') { TR.setStart(t, p, null); cur.dirty = true; paint(); }
    else if (k === 'end') { TR.endTrip(t, p); cur.dirty = true; paint(); }
    else if (k === 'locate') { say('Asking your device…'); const r = await DNA.live.locate(); if (!cur) return; if (r.ok) { TR.setLocation(t, p, { mode: 'device', lat: r.fix.lat, lng: r.fix.lng, label: 'Your location' }); cur.dirty = true; paint(); say('Using your location. It stays on this device.'); } else say(r.reason === 'denied' ? 'Location was declined. That’s fine: pick an area below instead.' : 'Couldn’t get your location. Pick an area below instead.'); }
    else if (k === 'loc-clear') { TR.setLocation(t, p, null); DNA.live.clearFix(); cur.dirty = true; paint(); }
    else if (k === 'undismiss') { TR.undismissAll(t, p); cur.dirty = true; paint(); }
    else if (k === 'practice-on') { const d = v('td-pd'), m = v('td-pt'); if (!d || !m) return say('Choose a date and a time.'); const [h, mm] = m.split(':').map(Number); DNA.practice.set(d, h * 60 + mm); cur.dirty = true; paint(); say('Practice time is on. It’s labeled wherever it affects what you see.'); }
    else if (k === 'practice-off') { DNA.practice.clear(); cur.dirty = true; paint(); }
  }
  function paint() {
    const { t, p, tab } = cur, s = TR.stage(t, p);
    dlg.innerHTML = `<div class="td-in"><header class="td-hd"><h2 id="td-title" tabindex="-1">${tab === 'ess' ? 'Essentials' : 'Trip settings'}</h2><button type="button" class="rv-x" data-td="x" aria-label="Close">${ic('x')}</button></header>
      <div class="td-tabs" role="tablist" aria-label="Trip information">${[['ess', 'Essentials'], ['set', 'Settings']].map(([k, l]) => `<button type="button" role="tab" id="td-tab-${k}" data-tab="${k}" aria-selected="${tab === k}" aria-controls="td-body" tabindex="${tab === k ? 0 : -1}">${l}</button>`).join('')}</div>
      <div class="td-body" id="td-body" role="tabpanel" aria-labelledby="td-tab-${tab}" tabindex="-1">${tab === 'ess' ? essentialsHtml(t, p) : settingsHtml(t, p)}</div></div>`;
    if (tab === 'ess') TR.snapshot(t, p);
  }
  function open(t, p, tab, onChange) { ensure(); ret = document.activeElement; cur = { t, p, tab: tab || 'ess', onChange }; paint(); if (!dlg.open) dlg.showModal(); const h = dlg.querySelector('#td-title'); h && h.focus({ preventScroll: true }); }

  DNA.todayui = { stageChip, banners, nowCard, panel, nearby, open, dirLink, dirUrl, close() { if (dlg && dlg.open) dlg.close(); } };
})();
