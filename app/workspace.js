/* PRESENTATION: the itinerary workspace. The trip the traveler has been building becomes something they can read day by day.
   Three regions, one structure: what the trip needs to be (left), the days (center), what the plan means (right).
   The side regions adapt: the left collapses to a rail; the right widens when something needs attention or an activity is open,
   and stays compact when there is nothing to say. Everything shown is read from DNA.tripview (the accepted draft) and DNA.constraints.
   Stage A: reading, selecting and setting constraints. The plan is not edited here yet, and changing a constraint measures the plan
   against it without rewriting the plan. */
(function () {
  const TRV = DNA.travel, CP = DNA.companion, TD = DNA.todayui, I = DNA.intent, PL = DNA.places, X = DNA.exp, TV = DNA.tripview, CS = DNA.constraints, PLN = DNA.planner, UI = DNA.planui;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ic = (n, c) => `<svg class="ic ${c || ''}" viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/sprite.svg#i-${n}"/></svg>`;
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches, small = () => matchMedia('(max-width: 899.98px)').matches;
  const money = n => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
  const rng = (r, f) => r[0] === r[1] ? f(r[0]) : `${f(r[0])}–${f(r[1]).replace('$', '')}`;
  const photoOf = x => { const pl = PL.get(x.place); return PL.photos(pl).find(p => p.id === x.photo) || (PL.photoFor(pl, x.interests, []) || {}).photo || null; };
  const COMMIT = {
    reserved: { label: 'Booked', icon: 'lock', note: 'You told us you’ve booked this, with a day and time. It stays exactly where you put it. Nothing here has booked, held or checked it.' },
    booked: { label: 'Booked · add the time', icon: 'lock', note: 'You told us you’ve booked this but not the day and time. Add them on the destination page so the rest can be planned around it.' },
    must: { label: 'Pinned', icon: 'pin', note: 'The reason for going. The plan is built around it.' },
    kept: { label: 'Kept on this day', icon: 'pin', note: 'You asked to keep it on this day.' },
    flexible: { label: 'Flexible', icon: 'swap', note: 'Part of the plan, but free to move when the rest of the trip needs it to.' }
  };
  const MODE = { walk: ['steps', 'Walk'], transit: ['train', 'Public transport'], taxi: ['route', 'Taxi or ride'], trip: ['route', 'Trip out of the city'] };
  const DOWS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  let MAP = null, MK = {}, BOUND = null;
  const mapOff = () => { if (MAP) { MAP.remove(); MAP = null; } MK = {}; };

  /* ---------- left: shape your trip ---------- */
  const SEG = (key, opts, val, name) => `<fieldset class="ws-seg" data-c="${key}"><legend class="vh">${name}</legend>${opts.map(([v, l]) => `<label><input type="radio" name="cm-${key}" value="${v}" ${val === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>`;
  const SRC = { you: 'Set by you', trip: 'From your trip', default: 'Starting point' };
  function relevance(V) {
    const c = V.constraints, P = V.profile || {}, f = k => V.fit.find(x => x.key === k) || {};
    const s = [
      ['budget', (c.budget.amount ? 3 : 0) + (c.budget.strict ? 2 : 0) + (['over', 'tight'].includes(f('budget').state) ? 1 : 0), c.budget.amount ? (c.budget.strict ? 'You set a firm budget' : 'You set a budget') : 'No budget yet'],
      ['pace', c.pace.src !== 'default' ? 3 : 0, c.pace.src === 'you' ? 'You changed it' : 'You asked for it'],
      ['walking', (c.walking.src !== 'default' ? 3 : 0) + (c.walking.value === 'low' ? 1 : 0), c.walking.src === 'trip' ? 'Walking matters to you' : 'You changed it'],
      ['freeTime', (c.freeTime.src === 'you' ? 3 : 0) + (c.pace.value === 'slow' ? 1 : 0), c.freeTime.src === 'you' ? 'You changed it' : 'Goes with a slower pace'],
      ['modes', (c.modes.src === 'you' ? 3 : 0) + (P.noCar ? 1 : 0), c.modes.src === 'you' ? 'You changed it' : 'No car on this trip'],
      ['flexibility', c.flexibility.src === 'you' ? 3 : 0, 'You changed it']
    ];
    return s.map((r, i) => ({ k: r[0], score: r[1], why: r[2], i })).sort((a, b) => b.score - a.score || a.i - b.i);
  }
  function ctl(V, k) {
    const c = V.constraints, B = V.budget, o = CS.OPTIONS, d = V.days, esrc = (kk, cc) => cc.src === 'you' ? `<span class="ws-src"><button type="button" class="ws-undo" data-a="reset-c" data-k="${kk}">Reset</button></span>` : '';
    if (k === 'budget') {
      const est = B.estimateUsd, tgt = c.budget.amount, max = Math.max(Math.ceil(est[1] * 1.6 / 100) * 100, (tgt || 0) * 1.4, 1000), val = tgt || Math.ceil(est[1] / 50) * 50;
      const pct = n => Math.min(100, Math.max(0, n / max * 100));
      return `<div class="ws-c" data-k="budget"><h3>${ic('wallet')}Budget <small>per person</small></h3>
        <div class="ws-bn"><label class="vh" for="ws-bnum">Budget in US dollars per person</label><span aria-hidden="true">$</span><input id="ws-bnum" type="number" inputmode="numeric" min="100" max="${max}" step="50" value="${tgt || ''}" placeholder="Not set" data-c="budget"></div>
        <div class="ws-bt"><div class="ws-band" aria-hidden="true"><i class="blo" style="width:${pct(est[0])}%"></i><i class="bhi" style="left:${pct(est[0])}%;width:${pct(est[1]) - pct(est[0])}%"></i>${tgt ? `<b style="left:${pct(tgt)}%"></b>` : ''}</div>
        <input type="range" min="0" max="${max}" step="50" value="${val}" data-c="budget" aria-label="Budget slider, US dollars per person" aria-valuetext="${money(val)} per person"></div>
        <p class="ws-ro">${rng(est, money)} so far, without flights or food.</p>
        <label class="ws-chk"><input type="checkbox" data-c="strict" ${c.budget.strict ? 'checked' : ''}><span>Treat this as a firm limit</span></label>
        ${c.budget.foreign ? '<p class="ws-ro">You gave a budget in another currency; set one in US dollars to compare it with these estimates.</p>' : ''}${tgt || c.budget.src === 'you' ? esrc('budget', c.budget) : ''}</div>`;
    }
    if (k === 'pace') return `<div class="ws-c" data-k="pace"><h3>${ic('clock')}Pace</h3>${SEG('pace', o.pace, c.pace.value, 'Pace')}${esrc('pace', c.pace)}</div>`;
    if (k === 'walking') { const mx = d.reduce((a, x) => x.walkMin[1] > a.m ? { m: x.walkMin[1], n: x.n } : a, { m: 0, n: 0 }); return `<div class="ws-c" data-k="walking"><h3>${ic('steps')}Walking between stops</h3>${SEG('walking', o.walking, c.walking.value, 'How much walking between stops')}${(V.fit.find(x => x.key === 'walking') || {}).state === 'drift' ? `<p class="ws-ro">Up to ${mx.m} min on day ${mx.n}.</p>` : ''}${esrc('walking', c.walking)}</div>`; }
    if (k === 'freeTime') { const av = d.length ? Math.round(d.reduce((s, x) => s + x.freeMin, 0) / d.length) : 0; return `<div class="ws-c" data-k="freeTime"><h3>${ic('sun')}Open time</h3>${SEG('freeTime', o.freeTime, c.freeTime.value, 'How much open time')}${esrc('freeTime', c.freeTime)}</div>`; }
    if (k === 'modes') return `<div class="ws-c" data-k="modes"><h3>${ic('route')}Getting around</h3><div class="ws-tg" role="group" aria-label="How you’re happy to get around">${[['walk', 'steps', 'Walking'], ['transit', 'train', 'Public transport'], ['taxi', 'route', 'Taxis and rides']].map(([m, i, l]) => `<button type="button" class="ws-t" data-a="mode" data-v="${m}" aria-pressed="${c.modes.value.includes(m)}">${ic(i)}${l}</button>`).join('')}</div>${esrc('modes', c.modes)}</div>`;
    if (k === 'flexibility') return `<div class="ws-c" data-k="flexibility"><h3>${ic('swap')}How flexible are you?</h3><fieldset class="ws-rad" data-c="flexibility"><legend class="vh">How flexible are you?</legend>${o.flexibility.map(([v, l]) => `<label><input type="radio" name="c-flexibility" value="${v}" ${c.flexibility.value === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>${esrc('flexibility', c.flexibility)}</div>`;
    return '';
  }
  function leftHtml(st) {
    const V = st.V, c = V.constraints, rel = relevance(V), top = rel.slice(0, 3), more = rel.slice(3), P = V.profile || {}, lens = (P.lenses || []).slice(0, 6);
    const fixed = V.days.flatMap(d => d.blocks.filter(b => b.kind === 'activity' && (b.locked || b.level === 'must')).map(b => Object.assign({ day: d.n }, b)));
    const rail = `<div class="ws-rail"><button type="button" class="ws-rb" data-a="toggle-left" aria-label="Show the settings for this trip" aria-expanded="false">${ic('sliders')}</button><ul aria-hidden="true">${c.budget.amount ? `<li>${ic('wallet')}<b>${money(c.budget.amount)}</b></li>` : ''}<li>${ic('clock')}<b>${CS.OPTIONS.pace.find(o => o[0] === c.pace.value)[1]}</b></li></ul></div>`;
    return `${rail}<div class="ws-lc"><header><div><h2 id="ws-lt">Trip settings</h2></div><button type="button" class="ws-ib ws-hide" data-a="toggle-left" aria-expanded="true" aria-label="Hide trip settings">${ic('chevron-down', 'l')}</button><button type="button" class="ws-ib ws-x" data-a="close-drawer" aria-label="Close trip settings">${ic('x')}</button></header>
      
      <section aria-label="Most relevant to this trip">${top.map(r => `<div class="ws-cw">${ctl(V, r.k)}</div>`).join('')}</section>
      <details class="ws-more"><summary>More settings</summary>${more.map(r => ctl(V, r.k)).join('')}
        ${lens.length ? `<div class="ws-c"><h3>${ic('heart')}What matters most</h3><div class="ws-tg" role="group" aria-label="What matters most on this trip">${lens.map(l => `<button type="button" class="ws-t" data-a="prio" data-v="${esc(l.k)}" aria-pressed="${c.priorities.value.includes(l.k)}">${esc(l.label)}</button>`).join('')}</div>${c.priorities.src === 'you' ? `<span class="ws-src"><button type="button" class="ws-undo" data-a="reset-c" data-k="priorities">Reset</button></span>` : ''}</div>` : ''}
        <div class="ws-c"><h3>${ic('bed')}Where you’re staying</h3>${V.trip.stay ? `<p class="ws-ro"><b>${esc(V.trip.stay.name)}</b> in ${esc(V.trip.stay.area)}, ${V.trip.stay.nights} nights, about ${rng(V.budget.stay.nightly, money)} a night (estimate).</p>` : '<p class="ws-ro">No neighborhood chosen yet.</p>'}<a class="ws-lk" href="#/place/${esc(V.place)}">Change it on the ${esc((PL.get(V.place) || {}).name || '')} page</a></div>
        <div class="ws-c"><h3>${ic('calendar')}Trip length</h3><p class="ws-ro"><b>${V.trip.days} ${V.trip.days === 1 ? 'day' : 'days'}</b>${V.trip.assumedDays ? ' (assumed: your trip didn’t say)' : ''}${V.trip.month ? ', in ' + esc(V.trip.month) : ''}${V.trip.startDow != null ? `, starting on a ${DOWS[V.trip.startDow]}` : ''}.</p></div></details>
      <section class="ws-fixed" aria-labelledby="ws-fx"><h3 id="ws-fx">${ic('lock')}Fixed in place</h3>${fixed.length ? `<ul>${fixed.map(b => `<li><button type="button" class="ws-fb" data-a="go" data-d="${b.day}" data-id="${b.id}"><b>${esc(b.shortName)}</b><span>${b.commitment === 'reserved' ? `Reserved · day ${b.day}, ${b.start}` : b.commitment === 'booked' ? 'Booked · time needed' : `Pinned · day ${b.day}`}</span></button></li>`).join('')}</ul>` : '<p class="ws-ro">Nothing is fixed yet. Pin or book something to keep it in place.</p>'}</section></div>`;
  }

  /* ---------- center: the days ---------- */
  const px = (m, k, lo, hi) => Math.max(lo, Math.min(hi, Math.round(m * k)));
  const bars = d => { const n = Math.max(1, Math.min(4, Math.ceil(d.density.ratio * 3))); return `<span class="ws-db k-${d.density.key}" aria-hidden="true">${[1, 2, 3, 4].map(i => `<i class="${i <= n ? 'won' : ''}"></i>`).join('')}</span>`; };
  function tabsHtml(st) {
    const V = st.V;
    return `<div class="ws-tabs" role="tablist" aria-label="Days of the trip"><button type="button" role="tab" id="wt-all" aria-selected="${st.day === 'all'}" tabindex="${st.day === 'all' ? 0 : -1}" data-a="day" data-d="all"><b>All days</b><span>Compare</span></button>${V.days.map(d => `<button type="button" role="tab" id="wt-${d.n}" aria-selected="${st.day === String(d.n)}" tabindex="${st.day === String(d.n) ? 0 : -1}" data-a="day" data-d="${d.n}" data-drop="${d.n}"><b>Day ${d.n}</b><span>${d.dowName ? d.dowName.slice(0, 3) : '&nbsp;'}</span>${bars(d)}<span class="vh">${d.dowName ? ', ' + d.dowName : ''}, ${d.density.label.toLowerCase()}${st.chgDays && st.chgDays.has(d.n) ? ', changed in the suggestion' : ''}</span>${st.chgDays && st.chgDays.has(d.n) ? '<i class="wchd" aria-hidden="true"></i>' : ''}</button>`).join('')}</div>`;
  }
  const legend = () => `<ul class="ws-key" aria-label="Key"><li class="cm-reserved">${ic('lock')}Booked</li><li class="cm-must">${ic('pin')}Pinned</li><li class="cm-flexible">${ic('swap')}Flexible</li><li class="k-free">Open time</li></ul>`;
  const TS = { done: 'Done', skipped: 'Skipped', now: 'Now', unmarked: 'Not marked' };
  const tstat = (st, b, d) => st.T && st.T.dayN === d.n ? (st.T.acts.find(a => a.id === b.id) || {}).status : st.stage && st.stage.key !== 'planning' ? TRV.statusOf(st.t.id, st.place.id, b.id) : null;
  function blockHtml(b, st, d) {
    if (b.kind === 'activity') {
      const ts = tstat(st, b, d);
      const x = X.get(b.id), ph = x && photoOf(x), c = COMMIT[b.commitment], sel = st.sel === b.id, bad = b.issues.filter(i => i.severity !== 'info');
      const ch = st.chg && st.chg[b.id], BADGE = { added: 'New', moved: 'Moved', retimed: 'New time', resized: 'Length changed' };
      return `<li class="tb wa cm-${b.commitment}${ts ? ' ts-' + ts : ''}${sel ? ' is-sel' : ''}${bad.length ? ' has-issue' : ''}${ch ? ' chg-' + ch.kind : ''}" data-id="${esc(b.id)}"${st.prop ? '' : ' draggable="true"'} style="--h:${px(b.durMin, .8, 96, 210)}px"><div class="tt"><time>${b.start}</time><span>${TV.hm(b.durMin)}</span></div>
        <button type="button" class="ac" data-a="sel" data-id="${esc(b.id)}" aria-pressed="${sel}"><span class="wph">${ph ? `<img src="${esc(ph.src)}" alt="" loading="lazy">` : ''}<b class="sq" aria-hidden="true">${b.seq}</b></span>
        <span class="ab">${ch ? `<span class="wchg k-${ch.kind}">${BADGE[ch.kind]}${ch.kind === 'moved' ? ' from day ' + ch.from.day : ch.kind === 'retimed' ? ', was ' + ch.from.start : ''}</span>` : ''}<span class="ak">${TS[ts] ? `<b class="tsb">${TS[ts]}</b>` : ''}${b.commitment === 'flexible' ? '' : ic(c.icon) + c.label}</span><span class="an">${esc(b.name)}</span><span class="am">${esc(b.areaName)} · ${b.free ? 'Free' : TV.usd(b.costUsd) + ' est.'}${b.reservation !== 'none' && !b.locked ? ` · ${b.reservation === 'required' ? 'Needs a booking' : 'Booking advised'}` : ''}</span><span class="vh">${b.start} to ${b.end}${bad.length ? '. Needs attention' : ''}</span></span>${bad.length ? `<span class="ai">${ic('alert')}</span>` : ''}</button></li>`;
    }
    if (b.kind === 'travel') { const m = MODE[b.mode] || MODE.walk; return `<li class="tb trv"><span class="rl" aria-hidden="true"></span><span class="rt">${ic(m[0])}${b.ret ? 'Back to your base' : m[1]} · about ${b.min[0] === b.min[1] ? b.min[0] : b.min[0] + '–' + b.min[1]} min<small>${b.fromBase ? 'from your base · ' : ''}approximate</small></span></li>`; }
    if (b.kind === 'meal') return `<li class="tb wmeal"><div class="tt"><time>${b.start}</time><span>${TV.hm(b.durMin)}</span></div><div class="fb">${ic('utensils')}<b>${esc(b.name)}</b><small>Left open, not planned in detail</small></div></li>`;
    return `<li class="tb free" style="--h:${px(b.durMin, .5, 52, 150)}px"><div class="tt"><time>${b.start}</time><span>${b.durMin > 240 ? '' : TV.hm(b.durMin)}</span></div><div class="fb"><b>${b.label}</b><small>${b.dinner ? 'Dinner isn’t planned. ' : ''}Room to wander, rest or find something.</small></div></li>`;
  }
  const ghostHtml = (st, d) => { const g = (st.ghosts || []).filter(x => x.from.day === d.n); return g.length ? `<section class="ws-gh" aria-label="Taken out by the suggestion"><h3>Taken out by the suggestion</h3><ul>${g.map(x => `<li><s>${esc(x.from.name)}</s> <small>was at ${x.from.start}${x.kind === 'moved' ? ', moves to day ' + x.to.day : ''}</small></li>`).join('')}</ul></section>` : ''; };
  function dayHtml(st, d) {
    const V = st.V, ph = d.lead && X.get(d.lead.id) && photoOf(X.get(d.lead.id)), nights = V.trip.stay && d.n <= V.trip.stay.nights ? V.trip.stay : null;
    const cost = d.costUsd[1] ? `About ${rng(d.costUsd, money)}` : 'No paid activities';
    return `<section class="ws-day" aria-labelledby="ws-dh"><header class="ws-dhd">${ph ? `<img src="${esc(ph.src)}" alt="">` : ''}<div class="ws-dsc"></div><div class="ws-dhi"><p class="ws-eye">${d.dowName ? esc(d.dowName) : 'Day ' + d.n}${d.dayTrip ? ' · Day trip' : ''}</p><h2 id="ws-dh" tabindex="-1">Day ${d.n}${d.label ? `<span class="vh">, </span><span>${esc(d.label)}</span>` : ''}</h2>
      <ul class="ws-ds"><li class="wdn k-${d.density.key}">${bars(d)}${d.density.label}</li><li>${d.blocks.filter(b => b.kind === 'activity').length} ${d.blocks.filter(b => b.kind === 'activity').length === 1 ? 'activity' : 'activities'}</li><li>${TV.hm(d.activityMin)} planned</li>${d.travelMin[1] ? `<li>about ${TV.hm(Math.round((d.travelMin[0] + d.travelMin[1]) / 2 / 5) * 5)} getting around</li>` : ''}<li>${cost}</li></ul></div></header>
      ${nights ? `<p class="ws-night">${ic('bed')}<span>Staying at <b>${esc(nights.name)}</b> in ${esc(nights.area)}</span></p>` : ''}
      ${d.blocks.some(b => b.kind === 'activity') ? '' : '<p class="ws-empty">Nothing planned for this day. It’s all open.</p>'}
      <ol class="ws-tl" aria-label="Day ${d.n} timeline">${d.blocks.map(b => blockHtml(b, st, d)).join('')}</ol>
      ${ghostHtml(st, d)}
      <nav class="ws-dn" aria-label="Move between days">${d.n > 1 ? `<button type="button" class="btn sec sm" data-a="day" data-d="${d.n - 1}">← Day ${d.n - 1}</button>` : '<span></span>'}${d.n < V.days.length ? `<button type="button" class="btn sec sm" data-a="day" data-d="${d.n + 1}">Day ${d.n + 1} →</button>` : '<span></span>'}</nav></section>`;
  }
  function overviewHtml(st) {
    const V = st.V, all = V.days.flatMap(d => d.blocks.filter(b => b.kind !== 'free')), t0 = Math.min(540, ...all.map(b => b.startMin)), t1 = Math.max(1290, ...all.map(b => b.startMin + b.durMin)), k = .46, H = Math.round((t1 - t0) * k);
    const hrs = []; for (let h = Math.ceil(t0 / 180) * 3; h * 60 <= t1; h += 3) hrs.push(h);
    return `<section class="ws-ov" aria-labelledby="ws-ovh"><header class="ws-ovh"><p class="ws-eye">${V.trip.days} days${V.trip.month ? ' in ' + esc(V.trip.month) : ''}</p><h2 id="ws-ovh" tabindex="-1">The whole trip</h2></header>
      <div class="ws-ovg" style="--n:${V.days.length};--H:${H}px"><div class="ws-ax" aria-hidden="true">${hrs.map(h => `<span style="top:${(h * 60 - t0) * k}px">${String(h).padStart(2, '0')}:00</span>`).join('')}</div>
      ${V.days.map(d => `<div class="ws-oc"><button type="button" class="ws-och" data-a="day" data-d="${d.n}"><b>Day ${d.n}</b><span>${d.dowName ? d.dowName.slice(0, 3) : ''}</span>${bars(d)}<em>${d.density.label}</em></button>
        <ol class="ws-ob" aria-label="Day ${d.n}">${hrs.map(h => `<li class="gl" aria-hidden="true" style="top:${(h * 60 - t0) * k}px"></li>`).join('')}${d.blocks.filter(b => b.kind !== 'free').map(b => { const top = (b.startMin - t0) * k, h = Math.max(b.kind === 'travel' ? 3 : 14, b.durMin * k); return b.kind === 'activity' ? `<li class="oa cm-${b.commitment}${st.sel === b.id ? ' is-sel' : ''}" style="top:${top}px;height:${h}px"><button type="button" data-a="go" data-d="${d.n}" data-id="${esc(b.id)}" aria-label="${esc(b.shortName)}, ${b.start}, ${COMMIT[b.commitment].label}"><span>${esc(b.shortName)}</span></button></li>` : b.kind === 'meal' ? `<li class="om" aria-hidden="true" style="top:${top}px;height:${h}px"></li>` : `<li class="ot" aria-hidden="true" style="top:${top}px;height:${h}px"></li>`; }).join('')}</ol>
        <p class="ws-ot">${TV.hm(d.freeMin)} open</p></div>`).join('')}</div></section>`;
  }
  /* while a suggestion is open the traveler can look at the plan as it is, or as it would be */
  function viewOf(st) {
    if (!(st.prop && st.ev && st.ev.v1 && st.view === 'proposed')) return Object.assign({}, st, { chg: null, ghosts: null, chgDays: null });
    const chg = {}, ghosts = [], days = new Set(); st.ev.changes.forEach(c => { if (c.kind === 'removed') ghosts.push(c); else chg[c.id] = c; (c.from ? [c.from.day] : []).concat(c.to ? [c.to.day] : []).forEach(n => days.add(n)); });
    st.ev.m1.perDay.forEach((y, i) => { const x = st.ev.m0.perDay[i]; if (x && (x.density !== y.density || x.free !== y.free)) days.add(y.n); });
    return Object.assign({}, st, { V: st.ev.v1, chg, ghosts, chgDays: days });
  }
  const viewToggle = st => st.prop && st.ev && !st.ev.stale ? `<div class="ws-vt" role="group" aria-label="Which version of the plan to show"><button type="button" data-a="view" data-v="current" aria-pressed="${st.view !== 'proposed'}">Your plan</button><button type="button" data-a="view" data-v="proposed" aria-pressed="${st.view === 'proposed'}">With the suggestion</button></div>` : '';
  const bookHtml = st => DNA.booking && !st.prop ? DNA.booking.section(st) : '';
  const centerHtml = st0 => { const st = viewOf(st0), dd = st.V.days[+st.day - 1] || st.V.days[0]; return `${st0.prop ? '' : '<p class="bk-top"><button type="button" class="btn pri sm" data-tobook>Book this trip</button></p>'}${viewToggle(st0)}${st0.T && !st0.prop ? TD.nowCard(st0) : TD.banners(st0)}${tabsHtml(st)}${legend()}<div class="ws-cv${st.chg ? ' ws-prev' : ''}" role="tabpanel" aria-labelledby="wt-${st.day}" tabindex="-1">${st.day === 'all' ? overviewHtml(st) : dayHtml(st, dd)}</div>${bookHtml(st0)}`; };

  /* ---------- right: what the plan means ---------- */
  const SEV = { error: 'Needs attention', warn: 'Worth a look', info: 'Good to know' };
  function budgetHtml(V) {
    const B = V.budget, est = B.estimateUsd, tgt = B.target, max = Math.max(est[1], tgt || 0) * 1.08 || 1, pct = n => Math.min(100, n / max * 100);
    const verdict = B.status === 'over' ? 'Over your budget' : B.status === 'tight' ? 'Could go over' : B.status === 'within' ? 'Within your budget' : 'No budget set';
    return `<section class="ws-bud${tgt ? ' has' : ''}" aria-labelledby="ws-bh"><h3 id="ws-bh">${ic('wallet')}Estimated cost <small>per person</small></h3>
      <div class="ws-bar" role="img" aria-label="Estimated ${rng(est, money)} against a budget of ${tgt ? money(tgt) : 'none'}"><i class="blo" style="width:${pct(est[0])}%"></i><i class="bhi" style="left:${pct(est[0])}%;width:${pct(est[1]) - pct(est[0])}%"></i>${tgt ? `<b style="left:${pct(tgt)}%"><span>${money(tgt)}</span></b>` : ''}</div>
      <p class="ws-bv k-${B.status}"><b>${verdict}</b>${B.remainingUsd ? ` · ${B.remainingUsd[1] >= 0 ? `up to ${money(B.remainingUsd[1])} left` : `${money(-B.remainingUsd[1])} over at most`}${B.remainingUsd[0] < 0 && B.remainingUsd[1] >= 0 ? `, or ${money(-B.remainingUsd[0])} over at the high end` : ''}` : ''}</p>
      <dl class="ws-bl"><div><dt>Experiences</dt><dd>${rng(B.experiencesUsd, money)}</dd></div>${B.bookedCount ? `<div class="wsub"><dt>of which booked by you</dt><dd>${rng(B.bookedUsd, money)}</dd></div>` : ''}${B.stay ? `<div><dt>Stay · ${B.stay.nights} nights</dt><dd>${rng(B.stay.totalUsd, money)}</dd></div>` : ''}<div class="tot"><dt>Planned so far</dt><dd>${rng(est, money)}</dd></div></dl>
      <p class="ws-ro">Not included: ${B.notIncluded.join(', ').toLowerCase().replace(/^./, c => c.toUpperCase())}. Prototype estimates, not prices. ${esc(B.paid)}</p></section>`;
  }
  function issueList(V, sevs) {
    const list = V.issues.filter(i => sevs.includes(i.severity)); if (!list.length) return '';
    return sevs.map(sv => { const l = list.filter(i => i.severity === sv); return l.length ? `<section class="ws-is s-${sv}" aria-label="${SEV[sv]}"><h3>${ic(sv === 'info' ? 'info' : 'alert')}${SEV[sv]} <small>${l.length}</small></h3><ul>${l.map(i => { const id = (i.ids || [])[0], day = i.day || (id && (V.days.find(d => d.blocks.some(b => b.id === id)) || {}).n); return `<li>${id && day ? `<button type="button" class="ws-ij" data-a="go" data-d="${day}" data-id="${esc(id)}">${esc(i.text)}</button>` : `<p>${esc(i.text)}</p>`}</li>`; }).join('')}</ul></section>` : ''; }).join('');
  }
  function fitHtml(V) {
    const items = V.fit.filter(f => f.key !== 'budget'), off = items.filter(f => f.state === 'drift');
    return `<section class="ws-fit" aria-labelledby="ws-fh"><h3 id="ws-fh">How the plan fits what you asked for</h3><ul>${V.fit.map(f => `<li class="f-${f.state}">${ic(f.state === 'ok' ? 'check' : f.state === 'unknown' ? 'info' : 'alert')}<div><b>${f.title}</b><span>${esc(f.text)}</span></div></li>`).join('')}</ul>${off.length ? '<p class="ws-ro">The plan hasn’t been adjusted to these yet.</p>' : ''}</section>`;
  }
  function detailHtml(st) {
    const V = st.V, id = st.sel, d = V.days.find(q => q.blocks.some(b => b.id === id)); if (!d) return '';
    const b = d.blocks.find(q => q.id === id), x = X.get(id), ph = photoOf(x), c = COMMIT[b.commitment], P = V.profile || {}, lens = (P.lenses || []).filter(l => x.interests.includes(l.k)).slice(0, 3);
    const i = d.blocks.indexOf(b), prev = d.blocks.slice(0, i).reverse().find(q => q.kind === 'activity'), trv = d.blocks[i - 1] && d.blocks[i - 1].kind === 'travel' ? d.blocks[i - 1] : d.blocks[i - 2] && d.blocks[i - 2].kind === 'travel' ? d.blocks[i - 2] : null;
    const hrs = x.hours.open ? `${x.hours.open}–${x.hours.close || 'late'}` : 'No fixed hours', cl = x.hours.closed.length ? ` Typically closed on ${x.hours.closed.map(n => DOWS[n] + 's').join(', ')}.` : '';
    const bad = V.issues.filter(q => (q.ids || []).includes(id) && q.severity !== 'info');
    return `<div class="ws-det"><button type="button" class="ws-back" data-a="desel">← Trip overview</button>
      <div class="ws-dp">${ph ? `<img src="${esc(ph.src)}" alt="">` : ''}<b class="sq" aria-hidden="true">${b.seq}</b></div>
      <p class="ws-eye">Day ${d.n}${d.dowName ? ' · ' + d.dowName : ''}</p><h2 id="ws-det-h" tabindex="-1">${esc(x.name)}</h2>
      <p class="ws-cm cm-${b.commitment}">${ic(c.icon)}<span><b>${c.label}${b.commitment === 'reserved' ? ' · ' + b.start : ''}</b>${esc(c.note)}</span></p>
      ${bad.length ? `<ul class="ws-bad">${bad.map(q => `<li>${ic('alert')}${esc(q.text || '')}</li>`).join('')}</ul>` : ''}
      <p class="ws-desc">${esc(x.description)}</p>
      <dl class="ws-f"><div><dt>When</dt><dd>${b.start}–${b.end} · ${TV.hm(b.durMin)}</dd></div><div><dt>Where</dt><dd>${esc(b.areaName)}${trv ? ` · ${(MODE[trv.mode] || MODE.walk)[1].toLowerCase()}, about ${trv.min[0]}–${trv.min[1]} min ${trv.fromBase ? 'from your base' : prev ? 'from ' + esc(prev.shortName) : ''}, approximate` : ''}</dd></div>
        <div><dt>Cost</dt><dd>${b.free ? 'Free' : TV.usd(b.costUsd) + ' per person'} <small>estimate</small></dd></div><div><dt>Hours</dt><dd>${hrs}<small>Typical, unverified.${cl}</small></dd></div>
        <div><dt>Booking</dt><dd>${b.locked ? 'Booked by you' : x.reservation === 'required' ? 'Needs a booking' : x.reservation === 'advised' ? 'Booking advised' : 'No booking needed'}<small>${b.locked ? 'Your own statement. Not verified.' : 'Nothing has been reserved here.'}</small></dd></div>
        ${x.access && x.access.note ? `<div><dt>Getting in</dt><dd>${esc(x.access.note)}</dd></div>` : ''}</dl>
      ${DNA.reviewui ? DNA.reviewui.teaser(id) : ''}
      ${UI.edit(st, b, d)}
      <p class="ws-why2">${lens.length ? `Here because it matches your interest in ${lens.map(l => esc(l.label.toLowerCase())).join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : b.level === 'booked' ? 'Here because you booked it.' : 'Here because you picked it.'}</p></div>`;
  }
  function glanceHtml(st) {
    const V = st.V, n = V.counts;
    return `<section class="ws-gl" aria-labelledby="ws-gh"><h3 id="ws-gh">${V.place === 'lisbon' ? '' : ''}The plan so far</h3><dl class="ws-st"><div><dt>Activities</dt><dd>${n.activities}</dd></div><div><dt>Reserved</dt><dd>${n.booked}</dd></div><div><dt>Pinned</dt><dd>${n.must}</dd></div><div><dt>Planned time</dt><dd>${TV.hm(V.totals.activityMin)}</dd></div><div><dt>Getting around (est.)</dt><dd>${TV.hm(Math.round((V.totals.travelMin[0] + V.totals.travelMin[1]) / 2 / 15) * 15)}</dd></div><div><dt>Open time</dt><dd>${TV.hm(V.totals.freeMin)}</dd></div></dl></section>`;
  }
  function rightHtml(st) {
    const V = st.V, errs = V.issues.filter(i => i.severity === 'error').length;
    if (st.sel) return detailHtml(st);
    if (st.prop) return UI.proposal(st);
    if (st.adding) return UI.add(st);
    if (st.T) return TD.panel(st);
    const att = issueList(V, ['error']), rest = issueList(V, ['warn', 'info']);
    return `${st.done ? `<p class="wp-done" role="status">${ic('check')}<span>${esc(st.done)}</span></p>` : ''}<header class="ws-rh${errs ? '' : ' calm'}"><p class="ws-eye">Your trip</p><h2 id="ws-rt">${errs ? `${errs} ${errs === 1 ? 'thing needs' : 'things need'} attention` : 'Nothing needs your attention'}</h2></header>${UI.ask(st, st.t)}${att}${glanceHtml(st)}${budgetHtml(V)}${fitHtml(V)}${rest}${V.unscheduled.length ? '' : ''}<p class="ws-prov">${esc(V.provenance.note)}</p>`;
  }
  const mapSection = st => st.day === 'all' ? '' : `<section class="ws-mp" aria-labelledby="ws-mh"><h3 id="ws-mh">${ic('map')}Day ${st.day} on the map</h3><div id="ws-map" role="group" aria-label="Map of day ${st.day}. The list of stops is in the timeline."></div></section>`;

  /* ---------- the page ---------- */
  function shell(st) {
    const V = st.V, pl = st.place, hero = st.hero, f = [`${V.trip.days} days`, V.trip.month, `${V.trip.paceWord[0].toUpperCase() + V.trip.paceWord.slice(1)} pace`, V.trip.base ? `Staying in ${V.trip.base.name}` : null].filter(Boolean);
    return `<div class="ws" id="ws" data-left="rail" data-right="glance" data-drawer="">
      <header class="ws-head"><div class="ws-media">${hero ? `<img src="${esc(hero.src)}" alt="">` : ''}</div><div class="ws-hs"></div><div class="ws-hin"><div class="ws-id"><a class="ws-bk" href="#/place/${esc(pl.id)}">← Back to ${esc(pl.name)}</a><h1 id="ws-name" tabindex="-1">${esc(pl.name)}</h1><span id="ws-stage"></span></div>
        <ul class="ws-facts">${f.map(t => `<li>${esc(t)}</li>`).join('')}</ul><div class="ws-acts"><button type="button" class="btn sec sm ws-shp" data-a="open-left">${ic('sliders')}Shape your trip</button><button type="button" class="btn sec sm" id="ws-undo" data-a="undo" hidden></button><button type="button" class="btn pri sm" data-a="add-open">Add experiences</button></div></div></header>
      <div class="ws-body"><aside class="ws-panel ws-left" id="ws-left" aria-labelledby="ws-lt"></aside><main class="ws-center" id="ws-center" aria-label="Itinerary"></main><aside class="ws-panel ws-right" id="ws-right" aria-label="About your plan"><div id="ws-rp"></div><div id="ws-mapbox"></div></aside></div>
      <div class="ws-sc" data-a="close-drawer"></div>
      <nav class="ws-nav" aria-label="Workspace sections"><button type="button" data-a="close-drawer" data-nav="center" aria-pressed="true">${ic('calendar')}Itinerary</button><button type="button" data-a="open-left" data-nav="left" aria-pressed="false">${ic('sliders')}Shape</button><button type="button" data-a="open-right" data-nav="right" aria-pressed="false">${ic('info')}<span class="wn-l">About your plan</span><i class="wn" id="ws-nn"></i></button></nav>
      <p class="vh" role="status" aria-live="polite" id="ws-live"></p></div>`;
  }
  function empty(el, title, text, href, label) { el.className = 'page pad'; el.innerHTML = `<div class="wrap fade"><h1>${esc(title)}</h1><p style="color:var(--text-secondary);font-size:1.1rem;max-width:52ch">${esc(text)}</p><p style="margin-top:20px"><a class="btn pri" href="${href}">${esc(label)}</a></p></div>`; }

  function render(el, placeId) {
    mapOff(); const t = I.current(), place = PL.get(placeId);
    if (!place) return empty(el, 'We couldn’t find that place', 'It may have moved.', '#/explore', 'Back to places');
    if (!t) return empty(el, 'Start with a trip', 'Describe the trip you’re imagining and pick a few experiences. Your itinerary builds from them.', '#/', 'Describe a trip');
    let V = TV.build(t.id, placeId);
    if (!V) return empty(el, `Nothing planned in ${place.name} yet`, 'Add a few experiences and they’ll be arranged into days here.', '#/place/' + placeId, `Choose experiences in ${place.name}`), void el.querySelector('a.btn, a')?.insertAdjacentHTML('afterend', ` <button type="button" class="btn pri" data-auto="${placeId}">Build it for me</button>`);
    const hero = (DNA.personalize.compose(place, V.profile).hero || {}).photo || null;
    const st = { V, t, place, hero, day: String(V.days.find(d => d.blocks.some(b => b.kind === 'activity')) ? V.days.find(d => d.blocks.some(b => b.kind === 'activity')).n : 1), sel: null, prop: null, ev: null, sel2: new Set(), view: 'proposed', adding: false, addList: [], question: null, undoConf: null, msg: '', done: '', qtext: '' };
    st.stage = TRV.stage(t.id, placeId); st.T = TRV.today(t.id, placeId); if (st.T) st.day = String(st.T.dayN);
    /* a link can open a particular day or activity: #/plan/lisbon?day=2&sel=lis-gulbenkian */
    const qs = new URLSearchParams((location.hash.split('?')[1] || '')), qd = qs.get('day'), qsel = qs.get('sel');
    if (qd === 'all' || V.days[+qd - 1]) st.day = qd; if (qsel && V.days.some(d => d.blocks.some(b => b.id === qsel))) { st.sel = qsel; const dd = V.days.find(d => d.blocks.some(b => b.id === qsel)); if (qd == null) st.day = String(dd.n); }
    el.className = 'page ws-page'; el.innerHTML = shell(st);
    const root = el.querySelector('#ws'), $ = s => root.querySelector(s), live = m => { $('#ws-live').textContent = m; };
    const focusKey = n => n && n.dataset ? (n.id || '') + (n.dataset.pa || '') + (n.dataset.e || '') + (n.dataset.a || n.dataset.c || '') + (n.dataset.v || n.dataset.k || n.dataset.d || n.dataset.id || '') + (n.name || '') + (n.value && n.type === 'radio' ? n.value : '') : '';
    const keep = (box, fn) => { const ae = document.activeElement, k = ae && box.contains(ae) ? focusKey(ae) : null, top = box.scrollTop; fn(); box.scrollTop = top; if (k) { const n = [...box.querySelectorAll('button,input,summary,a,select')].find(q => focusKey(q) === k); if (n) n.focus({ preventScroll: true }); } };
    const mode = () => st.sel ? 'detail' : st.prop ? 'proposal' : st.adding ? 'add' : st.T ? 'today' : V.issues.some(i => i.severity === 'error') ? 'attention' : 'glance';
    const dayObj = () => V.days[+st.day - 1];
    const paintLeft = () => keep($('#ws-left'), () => { $('#ws-left').innerHTML = leftHtml(st); });
    const paintRight = () => { root.dataset.right = mode(); keep($('#ws-right'), () => { $('#ws-rp').innerHTML = rightHtml(st); }); const n = V.issues.filter(i => i.severity !== 'info').length; $('#ws-nn').textContent = n || ''; $('#ws-nn').style.display = n ? '' : 'none'; };
    const paintCenter = (anim) => { const c = $('#ws-center'); c.innerHTML = centerHtml(st); if (anim && !reduce()) { const v = c.querySelector('.ws-cv'); v.classList.remove('ws-in'); void v.offsetWidth; v.classList.add('ws-in'); } };
    const paintMap = () => { const box = $('#ws-mapbox'); mapOff(); box.innerHTML = mapSection(st); drawMap(); };
    const remeasure = () => { const keepSel = st.sel; V = TV.build(t.id, placeId) || V; st.V = V; st.sel = keepSel && V.days.some(d => d.blocks.some(b => b.id === keepSel)) ? keepSel : null; };
    function drawMap() {
      const box = $('#ws-map'), d = st.day === 'all' ? null : dayObj(); if (!box || !d) return;
      if (typeof L === 'undefined') { box.innerHTML = '<p class="ws-mapnote">The map couldn’t be loaded. The timeline lists the same stops in order.</p>'; return; }
      const pts = d.points.filter(p => p.lat != null); if (!pts.length) { box.innerHTML = '<p class="ws-mapnote">No stops on the map for this day.</p>'; return; }
      MAP = L.map(box, { scrollWheelZoom: false, zoomSnap: .5 }); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(MAP);
      const line = []; if (d.basePt) { line.push([d.basePt.lat, d.basePt.lng]); L.marker([d.basePt.lat, d.basePt.lng], { icon: L.divIcon({ className: 'wsmw', html: '<span class="wsb">Base</span>', iconSize: [44, 22], iconAnchor: [22, 11] }), title: 'Your base: ' + d.basePt.name, alt: 'Your base: ' + d.basePt.name, keyboard: false, interactive: false }).addTo(MAP); }
      pts.forEach(p => { line.push([p.lat, p.lng]); MK[p.id] = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'wsmw', html: `<span class="wsm${p.id === st.sel ? ' wsel' : ''}"><b>${p.seq}</b></span>`, iconSize: [30, 30], iconAnchor: [15, 15] }), title: `${p.seq}. ${p.name}`, alt: `${p.seq}. ${p.name}`, keyboard: true, zIndexOffset: p.id === st.sel ? 1000 : 0 }).addTo(MAP).on('click', () => choose(p.id, true)); });
      L.polyline(line, { color: '#103C35', weight: 2, opacity: .7, dashArray: '2 6' }).addTo(MAP); BOUND = L.latLngBounds(line); MAP.fitBounds(BOUND, { padding: [28, 28], maxZoom: 15, animate: false });
      /* the panel can still be changing width: measure again once it has settled */
      const fit = () => { if (MAP) { MAP.invalidateSize(); MAP.fitBounds(BOUND, { padding: [28, 28], maxZoom: 15, animate: false }); } }; setTimeout(fit, 380); setTimeout(fit, 900);
    }
    const hilite = () => { Object.entries(MK).forEach(([id, m]) => { const e = m.getElement && m.getElement(); if (e) e.querySelector('.wsm').classList.toggle('wsel', id === st.sel); m.setZIndexOffset(id === st.sel ? 1000 : 0); }); if (MAP && st.sel && MK[st.sel]) MAP.panTo(MK[st.sel].getLatLng(), { animate: !reduce() }); };
    function setDay(dd, anim) {
      st.day = String(dd); st.sel = null; paintCenter(anim); paintRight(); paintMap();
      const d = dd === 'all' ? null : V.days[+dd - 1]; live(d ? `Day ${d.n}${d.dowName ? ', ' + d.dowName : ''}. ${d.density.label} day with ${d.blocks.filter(b => b.kind === 'activity').length} activities.` : 'All days.');
    }
    function choose(id, fromMap) {
      const d = V.days.find(q => q.blocks.some(b => b.id === id)); if (!d) return;
      if (st.day !== String(d.n)) { st.day = String(d.n); st.sel = id; paintCenter(true); paintRight(); paintMap(); } else { st.sel = id; root.querySelectorAll('.tb.wa').forEach(li => { const on = li.dataset.id === id; li.classList.toggle('is-sel', on); li.querySelector('.ac').setAttribute('aria-pressed', on); }); paintRight(); hilite(); }
      const li = root.querySelector(`.tb.wa[data-id="${CSS.escape(id)}"]`); if (li) li.scrollIntoView({ block: 'nearest', behavior: reduce() ? 'auto' : 'smooth' });
      if (small()) openDrawer('right'); else { const h = $('#ws-det-h'); if (h && !fromMap) { /* focus stays on the card; the region announces */ } }
      live(`${(X.get(id) || {}).name}, selected. Details are in the panel beside the timeline.`);
    }
    function clearSel() { st.sel = null; root.querySelectorAll('.tb.wa.is-sel').forEach(li => { li.classList.remove('is-sel'); li.querySelector('.ac').setAttribute('aria-pressed', 'false'); }); paintRight(); hilite(); }
    function openDrawer(w) { root.dataset.drawer = w; root.querySelectorAll('.ws-nav button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nav === w))); const p = $(w === 'left' ? '#ws-left' : '#ws-right'); p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); const f = p.querySelector('.ws-x,.ws-back,h2'); setTimeout(() => f && f.focus && f.focus({ preventScroll: true }), 30); }
    function closeDrawer(ret) { const w = root.dataset.drawer; root.dataset.drawer = ''; ['#ws-left', '#ws-right'].forEach(s => { $(s).removeAttribute('role'); $(s).removeAttribute('aria-modal'); }); root.querySelectorAll('.ws-nav button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nav === 'center'))); if (w && ret !== false) { const b = root.querySelector(w === 'left' ? '.ws-shp, .ws-nav [data-nav=left]' : '.ws-nav [data-nav=right]'); const vis = [...root.querySelectorAll(w === 'left' ? '.ws-shp, .ws-nav [data-nav=left]' : '.ws-nav [data-nav=right]')].find(q => q.offsetParent); (vis || b) && (vis || b).focus({ preventScroll: true }); } }
    paintLeft(); paintCenter(false); paintRight(); paintMap(); if (qs.get('left') === 'rail') root.dataset.left = 'rail'; if (['left', 'right'].includes(qs.get('drawer')) && small() || qs.get('drawer') === 'left') openDrawer(qs.get('drawer'));

    const LBL = { budget: 'the budget', strict: 'how firm the budget is', pace: 'the pace', walking: 'how much walking is okay', freeTime: 'how much open time', flexibility: 'how much can change', modes: 'ways of getting around', priorities: 'what matters most' };
    const setC = (patch, unset) => { PLN.setting(t.id, placeId, patch, 'Changed ' + Object.keys(patch).map(k => LBL[k] || k).join(' and '), unset); repaintAll(); };
    /* ---------- changing the plan: every route goes through DNA.planner ---------- */
    const hist = () => PLN.history(t.id, placeId), blockOf = id => { for (const d of V.days) { const b = d.blocks.find(q => q.id === id); if (b) return { b, d }; } return null; };
    const paintHead = () => { $('#ws-stage').innerHTML = TD.stageChip(st); root.dataset.travel = st.T ? 'on' : ''; const wl = root.querySelector('.wn-l'); if (wl) wl.textContent = st.T ? 'Today' : 'About your plan'; const b = $('#ws-undo'), h = hist(); b.hidden = !h.length; if (h.length) { b.innerHTML = `${ic('undo')}Undo`; b.title = 'Undo: ' + h[0].label; b.setAttribute('aria-label', 'Undo: ' + h[0].label); } };
    const evalProp = () => { st.ev = st.prop ? PLN.evaluate(st.prop, [...st.sel2]) : null; };
    function repaintAll() {
      remeasure(); st.stage = TRV.stage(t.id, placeId); st.T = TRV.today(t.id, placeId); if (st.day !== 'all' && !V.days[+st.day - 1]) st.day = '1';
      if (st.sel) { const f = blockOf(st.sel); if (f) st.day = String(f.d.n); }
      evalProp(); paintLeft(); paintCenter(false); paintRight(); paintMap(); paintHead();
    }
    function openProposal(p) {
      st.prop = p; st.sel2 = new Set(p.actions.filter(a => !a.optional).map(a => a.key)); st.view = 'proposed'; st.sel = null; st.adding = false; st.question = null; st.done = ''; evalProp();
      paintCenter(false); paintRight(); paintMap(); if (small()) openDrawer('right'); else { const h = $('#wp-ph'); h && h.focus({ preventScroll: true }); }
      live(`${p.label || p.intent.text}. ${p.goalNote || ''} ${p.actions.length} ${p.actions.length === 1 ? 'change' : 'changes'} suggested. Nothing is applied yet.`);
    }
    function closeProposal(msg) { st.prop = null; st.ev = null; paintCenter(false); paintRight(); paintMap(); if (small()) closeDrawer(false); if (msg) live(msg); const h = $('#ws-rt'); h && h.focus && (h.tabIndex = -1, h.focus({ preventScroll: true })); }
    function doEdit(action, label) {
      const r = PLN.edit(t.id, placeId, action, label);
      if (r.status === 'applied') { st.msg = r.label + '.'; st.done = ''; repaintAll(); live(r.label + '. You can undo this.'); }
      else if (r.status === 'blocked') { st.msg = r.reason; paintRight(); live(r.reason); }
      else openProposal(r.proposal);
      return r;
    }
    function openAdd() {
      st.adding = true; st.nearby = null; st.sel = null; st.prop = null; st.ev = null; st.done = '';
      st.addList = addCandidates();
      paintCenter(false); paintRight(); if (small()) openDrawer('right'); else { const h = $('#wp-ah'); h && h.focus({ preventScroll: true }); }
    }
    function reviewTarget(q) {
      if (!DNA.reviewui || !DNA.reviews) return null; const s = q.toLowerCase();
      if (!/review|people say|reviewers|guests say|worth (it|the)|is it (noisy|quiet|safe|clean)|any complaints|complain|what do .* think/.test(s)) return null;
      const ids = [].concat(...st.V.days.map(d => d.blocks.filter(b => b.kind === 'activity').map(b => b.id))), named = ids.concat(DNA.reviews.propsIn(placeId).map(p => p.id)).find(id => { const e = DNA.reviews.entity(id); return e && s.includes(e.name.split(/[:,]| and | - | with /)[0].toLowerCase().trim()); });
      return named || (st.sel && DNA.reviews.entity(st.sel) ? st.sel : null);
    }
    async function ask(q, useAI) {
      q = String(q || '').trim(); st.qtext = ''; let res;
      const rid = reviewTarget(q); if (rid) { live('Opening the reviews to answer that.'); DNA.reviewui.open(rid, { tripId: t.id, tab: 'ask', q }); return; }
      if (st.T) { const cr = CP.interpret(t.id, placeId, q); if (cr) { if (cr.kind === 'proposal') return openProposal(cr.proposal); st.prop = null; st.sel = null; st.adding = false; if (cr.kind === 'nearby') { st.nearby = { title: cr.title, list: cr.list, replace: cr.replace || null, text: cr.text, req: q }; st.question = null; } else { st.question = { text: cr.text, choices: [] }; } paintCenter(false); paintRight(); if (small()) openDrawer('right'); live(cr.kind === 'nearby' ? (cr.list.items.length ? `${cr.list.items.length} ideas that fit.` : 'Nothing close fits in that time.') : cr.text); return; } }
      let note = '';
      const scripted = DNA.ai.mode === 'scripted';
      if (scripted) { st.question = { text: 'Thinking…', choices: [] }; paintRight(); live('Thinking'); await new Promise(r => setTimeout(r, 700 + Math.random() * 500)); }
      else if (useAI || DNA.ai.status().on) {
        st.question = { text: 'Asking AI…', choices: [] }; paintRight(); live('Asking AI');
        const got = await DNA.assist.edit(t.id, placeId, q);
        if (got.kind !== 'error' && got.kind !== 'question') return openProposal(got);
        note = got.kind === 'error' ? got.text : '';
      }
      try { res = PLN.interpret(t.id, placeId, q); } catch (err) { res = { kind: 'question', text: 'I couldn\'t work that out. Try describing one change, like making it cheaper or lighter.', choices: [] }; }
      if (note) { if (res.kind === 'question') res = Object.assign({}, res, { text: note + ' ' + res.text }); else res.goalNote = note + ' This suggestion uses the built-in rules. ' + (res.goalNote || ''); }
      if (scripted && res.kind !== 'question') res.source = 'ai';
      st.lastAsk = q;
      if (res.kind === 'question') { st.question = res; paintRight(); live(res.text); const i = $('#wp-q'); i && i.focus({ preventScroll: true }); } else openProposal(res);
    }
    function toggleAction(key, on) {
      const p = st.prop; if (!p) return; let note = '';
      if (on) PLN.closure(p, [key]).forEach(k => st.sel2.add(k));
      else { const rm = new Set([key]); let more = true; while (more) { more = false; p.actions.forEach(a => { if (!rm.has(a.key) && (a.needs || []).some(n => rm.has(n))) { rm.add(a.key); more = true; } }); } rm.forEach(k => st.sel2.delete(k)); if (rm.size > 1) note = ` ${rm.size - 1} that depend on it ${rm.size === 2 ? 'was' : 'were'} also left out.`; }
      evalProp(); paintCenter(false); paintRight(); live(`${st.sel2.size} of ${p.actions.length} changes chosen.${note}${st.ev && st.ev.reasons && st.ev.reasons.length ? ' ' + st.ev.reasons.join(' ') : ''}`);
    }
    function acceptProp() {
      const p = st.prop; if (!p) return; const r = PLN.accept(p, [...st.sel2]);
      if (r.ok) { if (p.companion && ['tired', 'cheaper'].includes(p.companion.kind)) TRV.setTemp(t.id, placeId, p.companion.kind === 'tired' ? 'lighter' : 'cheaper', { label: p.companion.kind === 'tired' ? 'A lighter day' : 'Spending less' }); st.nearby = null; st.done = `Applied: ${p.label || p.intent.text}. You can undo it.`; st.prop = null; st.ev = null; st.msg = ''; repaintAll(); if (small()) closeDrawer(false); live(st.done); const h = $('#ws-rt'); h && (h.tabIndex = -1, h.focus({ preventScroll: true })); }
      else if (r.already) live('That was already applied.'); else { evalProp(); paintRight(); live(r.stale ? 'The itinerary changed since this was suggested. Check it again before applying.' : (r.reasons || []).join(' ')); }
    }
    function undo(force) {
      const r = PLN.undo(t.id, placeId, { force: !!force });
      if (r.ok) { st.undoConf = null; st.done = `Undid: ${r.label}.`; st.prop = null; st.ev = null; repaintAll(); live(st.done); } else if (r.conflict) { st.undoConf = r; paintRight(); live(r.reason); } else live(r.reason);
    }
    const timeStr = m => UI.hhmm(Math.max(0, Math.min(1380, m)));
    function planClick(e) {
      const el = e.target.closest('[data-e]'), a = e.target.closest('[data-a]');
      if (el && el.dataset.e) {
        const w = el.dataset.e, id = st.sel, f = id && blockOf(id), nmz = x => ((X.get(x) || {}).name || x).split(/[:,]/)[0];
        if (w === 'shift' && f) doEdit({ op: 'move', id, day: f.d.n, start: timeStr(f.b.startMin + (+el.dataset.v)) }, `Moved ${nmz(id)} ${+el.dataset.v < 0 ? 'earlier' : 'later'}`);
        else if (w === 'dur' && f) { const m = f.b.durMin + (+el.dataset.v); if (m >= 30 && m <= 600) doEdit({ op: 'dur', id, min: Math.round(m / 15) * 15 }, `Set ${nmz(id)} to ${TV.hm(m)}`); }
        else if (w === 'remove') doEdit({ op: 'remove', id }, `Took ${nmz(id)} out of the plan`);
        else if (w === 'unbook') doEdit({ op: 'unbook', id }, `Unlocked ${nmz(id)} in this plan`);
        else if (w === 'replace') doEdit({ op: 'replace', id, with: el.dataset.with }, `Swapped ${nmz(id)} for ${nmz(el.dataset.with)}`);
        else if (w === 'add') { doEdit({ op: 'add', id: el.dataset.id, day: +el.dataset.day, level: 'interested' }, `Added ${nmz(el.dataset.id)} on day ${el.dataset.day}`); if (st.adding && !st.prop) { openAddKeep(); } }
        return true;
      }
      if (!a) return false; const w = a.dataset.a;
      if (w === 'add-open') { openAdd(); return true; } if (w === 'add-close') { st.adding = false; paintRight(); if (small()) closeDrawer(false); return true; }
      if (w === 'accept') { acceptProp(); return true; } if (w === 'reject') { const edit = st.prop && st.prop.intent.kind === 'edit'; PLN.reject(st.prop); closeProposal(edit ? 'Cancelled. Your plan is unchanged.' : 'Dismissed. Your plan is unchanged.'); return true; }
      if (w === 'another') { const n = PLN.another(st.prop); if (n) openProposal(n); else live('I couldn’t find another way to meet that.'); return true; }
      if (w === 'refresh') { const n = PLN.reassess(st.prop); if (n) openProposal(n); else closeProposal('That suggestion no longer applies.'); return true; }
      if (w === 'widen') { const n = PLN.widen(st.prop, a.dataset.k); if (n) openProposal(n); return true; }
      if (w === 'view') { st.view = a.dataset.v; paintCenter(false); root.querySelectorAll('.ws-vt button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.view))); live(st.view === 'proposed' ? 'Showing the plan with the suggestion.' : 'Showing your plan as it is.'); const b = root.querySelector(`.ws-vt [data-v="${st.view}"]`); b && b.focus({ preventScroll: true }); return true; }
      if (w === 'ai-ask') { const text = ($('#wp-q') && $('#wp-q').value.trim()) || st.lastAsk; if (!text) { const i = $('#wp-q'); if (i) { i.placeholder = 'Type what you want changed first'; i.focus(); } return true; } ask(text, true); return true; }
      if (w === 'fill') { st.qtext = a.dataset.q; st.question = null; paintRight(); const i = $('#wp-q'); if (i) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } return true; }
      if (w === 'ask') { ask(a.dataset.q); return true; } if (w === 'ver') { const n = PLN.version(t.id, placeId, a.dataset.k); if (n) openProposal(n); return true; }
      if (w === 'undo') { undo(false); return true; } if (w === 'undo-force') { undo(true); return true; } if (w === 'undo-keep') { st.undoConf = null; paintRight(); return true; }
      if (w === 'learn') { PLN.answer(a.dataset.k, a.dataset.y === '1'); paintRight(); live(a.dataset.y === '1' ? 'Saved to your Travel DNA. You can change it in your profile.' : 'Okay. It stays specific to this trip.'); return true; }
      return false;
    }
    function addCandidates() { return PLN.candidates(t.id, placeId).slice(0, 9).map(c => { const x = X.get(c.id), pls = PLN.placements(t.id, placeId, c.id); return { id: c.id, cost: x.cost.usd, free: !!x.cost.free, tags: 'Matches ' + x.interests.slice(0, 3).join(', '), best: pls[0] || null, others: pls.slice(1).map(q => ({ day: q.day, ok: q.ok })) }; }).sort((a, b) => (b.best && b.best.ok ? 1 : 0) - (a.best && a.best.ok ? 1 : 0)).slice(0, 7); }
    function openAddKeep() { st.addList = addCandidates(); paintRight(); }
    function planChange(n) {
      const w = n.dataset.e, id = st.sel, f = id && blockOf(id), nmz = x => ((X.get(x) || {}).name || x).split(/[:,]/)[0];
      if (n.dataset.pa) { toggleAction(n.dataset.pa, n.checked); return true; }
      if (!w) return false;
      if (w === 'day' && f) doEdit({ op: 'move', id, day: +n.value }, `Moved ${nmz(id)} to day ${n.value}`);
      else if (w === 'start' && f && n.value) doEdit({ op: 'move', id, day: f.d.n, start: n.value }, `Set ${nmz(id)} to ${n.value}`);
      else if (w === 'level') doEdit({ op: 'level', id, level: n.value }, `Marked ${nmz(id)} as ${n.value === 'must' ? 'a must-do' : 'something you’d like'}`);
      else if (w === 'ptime' && f) doEdit(n.checked ? { op: 'protect', mode: 'time', id, day: f.d.n, start: UI.hhmm(f.b.startMin) } : { op: 'unprotect', mode: 'time', id }, n.checked ? `Kept ${nmz(id)} at ${f.b.start}` : `${nmz(id)} can move again`);
      else if (w === 'addday' && n.value) { doEdit({ op: 'add', id: n.dataset.id, day: +n.value, level: 'interested' }, `Added ${nmz(n.dataset.id)} on day ${n.value}`); if (st.adding && !st.prop) openAddKeep(); }
      return true;
    }
    function planKey(e) {
      const ac = e.target.closest('.ac[data-id]'); if (!ac || !e.altKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) || st.prop) return false;
      const id = ac.dataset.id, f = blockOf(id); if (!f) return false; e.preventDefault(); st.sel = id; const nmz = ((X.get(id) || {}).name || id).split(/[:,]/)[0];
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const d = f.d.n + (e.key === 'ArrowRight' ? 1 : -1); if (d < 1 || d > V.days.length) return live(`${nmz} is already on the ${d < 1 ? 'first' : 'last'} day.`), true; doEdit({ op: 'move', id, day: d }, `Moved ${nmz} to day ${d}`); }
      else doEdit({ op: 'move', id, day: f.d.n, start: timeStr(f.b.startMin + (e.key === 'ArrowDown' ? 30 : -30)) }, `Moved ${nmz} ${e.key === 'ArrowDown' ? 'later' : 'earlier'}`);
      const nb = root.querySelector(`.ac[data-id="${CSS.escape(id)}"]`); nb && nb.focus({ preventScroll: true }); return true;
    }
    const runNearby = (o) => { st.nearby = Object.assign(st.nearby || {}, { list: CP.nearby(t.id, placeId, Object.assign({ limit: 5 }, o || st.nearby.opts)), opts: o || st.nearby.opts }); };
    function todayClick(e) {
      const a = e.target.closest('[data-t]'); if (!a) return false; const w = a.dataset.t, id = a.dataset.id, nmz = x => TRV.short(x), refresh = m => { st.stage = TRV.stage(t.id, placeId); st.T = TRV.today(t.id, placeId); paintHead(); paintCenter(false); paintRight(); paintMap(); if (m) live(m); };
      if (w === 'done') { TRV.mark(t.id, placeId, id, 'done'); if (st.nearby) runNearby(); refresh(`${nmz(id)} marked done.`); }
      else if (w === 'skip') { TRV.mark(t.id, placeId, id, 'skipped'); if (st.nearby) runNearby(); refresh(`${nmz(id)} skipped. It stays in your itinerary.`); }
      else if (w === 'undo') { TRV.mark(t.id, placeId, id, 'reset'); refresh(`${nmz(id)} is back in today.`); }
      else if (w === 'fb') { TRV.feedback(t.id, placeId, id, a.dataset.v); refresh('Thanks. I’ll use that for the rest of this trip.'); }
      else if (w === 'nearby') { const m = a.dataset.min ? +a.dataset.min : null; st.nearby = { title: m ? `What fits in ${TRV.dur(m)}` : 'Close by', replace: null, text: '', opts: { minutes: m, limit: 5 } }; runNearby(); st.prop = null; st.sel = null; st.adding = false; paintCenter(false); paintRight(); if (small()) openDrawer('right'); live(st.nearby.list.items.length ? `${st.nearby.list.items.length} ideas that fit.` : 'Nothing close fits in that time.'); const h = $('#td-nbh'); h && (h.tabIndex = -1, h.focus({ preventScroll: true })); }
      else if (w === 'nb-more') { const o = Object.assign({}, st.nearby.opts); o.offset = (o.offset || 0) + 5; const l = CP.nearby(t.id, placeId, o); if (!l.items.length) o.offset = 0; st.nearby.opts = o; runNearby(o); paintRight(); live('Showing different ideas.'); }
      else if (w === 'nb-close') { st.nearby = null; paintRight(); live('Closed.'); }
      else if (w === 'nb-save') { const was = DNA.collection.level(t.id, id) === 'saved'; DNA.collection.set(t.id, id, was ? null : 'saved'); runNearby(); paintRight(); live(was ? `${nmz(id)} removed from saved places.` : `${nmz(id)} saved.`); }
      else if (w === 'nb-add') { const it = ((st.nearby && st.nearby.list && st.nearby.list.items) || []).find(q => q.id === id); const pr = CP.bring(t.id, placeId, id, 'add', null, it && it.visitMin); openProposal(pr); }
      else if (w === 'nb-replace') { const it = ((st.nearby && st.nearby.list && st.nearby.list.items) || []).find(q => q.id === id); const pr = CP.bring(t.id, placeId, id, 'replace', st.nearby.replace, it && it.visitMin); openProposal(pr); }
      else if (w === 'sug-no') { TRV.dismiss(t.id, placeId, a.dataset.k); paintRight(); live('Dismissed.'); }
      else if (w === 'sug-snooze') { TRV.dismiss(t.id, placeId, a.dataset.k, 45); paintRight(); live('I’ll leave that for 45 minutes.'); }
      else if (w === 'tmp-off') { TRV.setTemp(t.id, placeId, a.dataset.k, null); refresh('Turned off.'); }
      else if (w === 'settings') TD.open(t.id, placeId, 'set', () => refresh());
      else if (w === 'ess') TD.open(t.id, placeId, 'ess', () => refresh());
      else return false; return true;
    }
    let dragId = null;
    root.ondragstart = e => { const li = e.target.closest && e.target.closest('.tb.wa'); if (!li || st.prop) return; dragId = li.dataset.id; e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; li.classList.add('is-drag'); };
    root.ondragend = () => { dragId = null; root.querySelectorAll('.is-drag,.is-over').forEach(n => n.classList.remove('is-drag', 'is-over')); };
    root.ondragover = e => { if (!dragId) return; const tg = e.target.closest('[data-drop]'); root.querySelectorAll('.is-over').forEach(n => n.classList.remove('is-over')); if (tg) { e.preventDefault(); tg.classList.add('is-over'); } };
    root.ondrop = e => { const tg = e.target.closest('[data-drop]'); if (!tg || !dragId) return; e.preventDefault(); const id = dragId, f = blockOf(id), day = +tg.dataset.drop; root.ondragend(); if (!f) return; if (f.d.n === day) return live('It’s already on that day. Use the time controls to change when.'); st.sel = id; doEdit({ op: 'move', id, day }, `Moved ${((X.get(id) || {}).name || id).split(/[:,]/)[0]} to day ${day}`); };
    root.onsubmit = e => { const f = e.target.closest('[data-f=ask]'); if (!f) return; e.preventDefault(); ask($('#wp-q').value); };
    paintHead();
    if (qs.get('ask')) setTimeout(() => ask(qs.get('ask')), 0); else if (qs.get('add')) setTimeout(openAdd, 0);

    root.onclick = e => {
      if (todayClick(e)) return;
      if (planClick(e)) return;
      const a = e.target.closest('[data-a]'); if (!a) return; const w = a.dataset.a;
      if (w === 'day') setDay(a.dataset.d, true);
      else if (w === 'sel') { if (st.sel === a.dataset.id) clearSel(); else choose(a.dataset.id); }
      else if (w === 'desel') { clearSel(); if (small()) closeDrawer(false); const c = root.querySelector('.tb.wa .ac'); }
      else if (w === 'go') { closeDrawer(false); if (st.day !== a.dataset.d) { st.day = a.dataset.d; paintCenter(true); paintMap(); } choose(a.dataset.id); if (!small()) { const li = root.querySelector(`.tb.wa[data-id="${CSS.escape(a.dataset.id)}"] .ac`); li && li.focus({ preventScroll: true }); } }
      else if (w === 'open-day-all') setDay('all', true);
      else if (w === 'toggle-left') { const open = root.dataset.left !== 'open'; root.dataset.left = open ? 'open' : 'rail'; if (open) setTimeout(() => { const b = $('.ws-hide'); b && b.focus({ preventScroll: true }); }, 30); else setTimeout(() => { const b = $('.ws-rb'); b && b.focus({ preventScroll: true }); }, 30); }
      else if (w === 'open-left') openDrawer('left'); else if (w === 'open-right') openDrawer('right'); else if (w === 'close-drawer') closeDrawer(true);
      else if (w === 'mode') { const cur = V.constraints.modes.value.slice(), v = a.dataset.v, i = cur.indexOf(v); if (i >= 0) { if (cur.length > 1) cur.splice(i, 1); else return live('Keep at least one way of getting around.'); } else cur.push(v); setC({ modes: cur }); }
      else if (w === 'prio') { const cur = V.constraints.priorities.value.slice(), v = a.dataset.v, i = cur.indexOf(v); if (i >= 0) cur.splice(i, 1); else cur.push(v); setC({ priorities: cur }); }
      else if (w === 'reset-c') { setC({}, a.dataset.k === 'budget' ? ['budget', 'strict'] : [a.dataset.k]); }
    };
    root.onchange = e => {
      if (planChange(e.target)) return;
      const n = e.target, c = n.dataset.c || (n.closest('[data-c]') || {}).dataset && n.closest('[data-c]').dataset.c; if (!c) return;
      if (c === 'budget') { const v = Math.round(+n.value / 50) * 50; if (v > 0) setC({ budget: v }); }
      else if (c === 'strict') setC({ strict: n.checked });
      else if (['pace', 'walking', 'freeTime', 'flexibility'].includes(c) && n.type === 'radio') setC({ [c]: n.value });
    };
    root.oninput = e => { const n = e.target; if (n.dataset.c !== 'budget') return; const v = Math.round(+n.value / 50) * 50, c = n.closest('.ws-c'); c.querySelectorAll('[data-c=budget]').forEach(q => { if (q !== n) q.value = v; }); const r = c.querySelector('input[type=range]'); r && r.setAttribute('aria-valuetext', money(v) + ' per person'); const b = c.querySelector('.ws-band b'); if (b) b.style.left = (v / +r.max * 100) + '%'; else if (v) { const band = c.querySelector('.ws-band'); band.insertAdjacentHTML('beforeend', `<b style="left:${v / +r.max * 100}%"></b>`); } };
    root.onkeydown = e => {
      if (planKey(e)) return;
      if (e.key === 'Escape') { if (root.dataset.drawer) { e.preventDefault(); closeDrawer(true); } else if (st.sel) { clearSel(); } return; }
      const tab = e.target.closest('[role=tab]'); if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { const tabs = [...root.querySelectorAll('[role=tab]')], i = tabs.indexOf(tab), j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length; e.preventDefault(); setDay(tabs[j].dataset.d, true); root.querySelector('#wt-' + tabs[j].dataset.d).focus(); }
      if (e.key === 'Tab' && root.dataset.drawer) { const p = $(root.dataset.drawer === 'left' ? '#ws-left' : '#ws-right'), f = [...p.querySelectorAll('button,input,a[href],summary,select')].filter(q => q.offsetParent); if (f.length) { const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } }
    };
    /* the clock moves and the connection changes: refresh what depends on them, quietly, without moving focus */
    const tick = () => { if (!document.body.contains(root)) return; if (!st.T && !(st.stage && st.stage.key === 'traveling')) return; const T0 = st.T, key = T0 ? T0.now.min + ':' + T0.acts.map(a => a.status).join() : ''; st.stage = TRV.stage(t.id, placeId); st.T = TRV.today(t.id, placeId); const T1 = st.T, k1 = T1 ? T1.now.min + ':' + T1.acts.map(a => a.status).join() : ''; if (k1 !== key && !root.contains(document.activeElement && document.activeElement.closest('input,textarea,select'))) { paintHead(); paintCenter(false); if (!st.prop && !st.sel && !st.adding) paintRight(); } };
    const clk = setInterval(tick, 30000), net = () => { paintCenter(false); }; addEventListener('online', net); addEventListener('offline', net); document.addEventListener('visibilitychange', tick);
    addEventListener('hashchange', function gone() { removeEventListener('hashchange', gone); clearInterval(clk); removeEventListener('online', net); removeEventListener('offline', net); document.removeEventListener('visibilitychange', tick); });
    const off = DNA.persist.on(ev => { if (ev.type === 'external' && document.body.contains(root)) { repaintAll(); } });
    addEventListener('hashchange', function once() { removeEventListener('hashchange', once); off(); mapOff(); });
    const h = $('#ws-name'); if (h) h.focus({ preventScroll: true });
  }
  DNA.workspace = { render };
})();
