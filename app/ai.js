/* AI PROVIDER: turns app requests into small, cleaned tasks for the sandbox, and checks every answer before use.
   Nothing is sent, and no third-party code is loaded, until the person turns AI on. The app works fully without it. */
(function () {
  const ON = 'ta.ai.on';
  let origin = location.protocol + '//127.0.0.1:' + (+location.port + 1);
  let frame = null, dialog = null, state = { ready: false, signedIn: false }, pending = null, seq = 0, transport = null;
  const waiting = new Map(), cache = new Map(), subs = new Set();
  const wanted = () => { try { return localStorage.getItem(ON) === '1'; } catch { return false; } };
  const remember = v => { try { localStorage.setItem(ON, v ? '1' : '0'); } catch {} };
  const notify = () => subs.forEach(f => f(api.status()));
  const config = DNA.config || {}, mode = config.ai === 'scripted' ? 'scripted' : 'puter';
  if (config.aiOrigin) origin = config.aiOrigin;
  else fetch('/api/status').then(r => r.json()).then(s => { if (s && s.aiOrigin) origin = s.aiOrigin; }).catch(() => {});

  const MESSAGE = {
    needs_auth: 'Turn on AI to do this.', email: 'Confirm your email with Puter first, then try again.', allowance: 'Your Puter free allowance is used up. Everything still works without AI.',
    session_limit: 'AI limit for this visit reached. Everything still works without AI.', busy: 'Still working on your last request.',
    unavailable: 'AI isn’t reachable right now. Everything still works without it.', bad_reply: 'The AI reply didn’t make sense, so nothing changed.',
    rejected: 'That was too much to send to AI.', cancelled: 'AI wasn’t turned on. Your plan is unchanged.'
  };
  const fail = (code, detail) => ({ ok: false, error: code, message: (MESSAGE[code] || MESSAGE.unavailable) + (detail ? ' (Puter said: ' + String(detail).slice(0, 220) + ')' : '') });

  function ensureFrame() {
    if (frame) return;
    dialog = document.createElement('dialog'); dialog.className = 'ai-dlg'; dialog.setAttribute('aria-label', 'AI connection');
    dialog.innerHTML = '<div class="ai-dlg__top"><b>AI</b><button type="button" class="ai-dlg__x">Close</button></div>';
    frame = document.createElement('iframe'); frame.title = 'AI sign-in';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
    frame.src = (config.aiPage || origin + '/ai-bridge/index.html') + '?parent=' + encodeURIComponent(location.origin);
    frame.addEventListener('load', () => frame.contentWindow.postMessage({ ta: 1, type: 'hello' }, origin));
    dialog.appendChild(frame); document.body.appendChild(dialog);
    dialog.querySelector('.ai-dlg__x').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { if (pending && !state.signedIn) { pending.resolve(fail('cancelled')); pending = null; } });
  }
  addEventListener('message', e => {
    if (!frame || e.origin !== origin || e.source !== frame.contentWindow || !e.data || e.data.ta !== 1) return;
    const m = e.data;
    if (m.type === 'state') {
      state = { ready: !!m.ready, signedIn: !!m.signedIn };
      if (state.ready) remember(state.signedIn);
      notify();
      if (state.signedIn && pending) { const p = pending; pending = null; dialog.close(); send(p.task, p.data).then(p.resolve); }
    } else if (m.type === 'result') { const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m.ok ? { ok: true, data: m.data } : fail(m.error, m.detail)); } }
  });

  function send(task, data) {
    if (transport) return Promise.resolve(transport(task, data));
    return new Promise(resolve => {
      const id = 'r' + (++seq), t = setTimeout(() => { waiting.delete(id); resolve(fail('unavailable')); }, 34000);
      waiting.set(id, r => { clearTimeout(t); if (r.error === 'needs_auth') { state.signedIn = false; remember(false); notify(); } resolve(r); });
      frame.contentWindow.postMessage({ ta: 1, type: 'run', id, task, data }, origin);
    });
  }
  const inFlight = new Map();
  let line = Promise.resolve();
  const queued = (task, data) => { const p = line.then(() => send(task, data)); line = p.catch(() => {}); return p; };
  /* run a task; asks for sign-in first when needed and then carries on with the same request */
  function run(task, data) {
    const key = task + JSON.stringify(data);
    if (cache.has(key)) return Promise.resolve(cache.get(key));
    if (inFlight.has(key)) return inFlight.get(key);
    const p = (async () => {
      let r;
      if (transport) r = await send(task, data);
      else {
        ensureFrame();
        if (!state.ready) await new Promise(ok => { const off = api.subscribe(() => { if (state.ready) { off(); ok(); } }); setTimeout(() => { off(); ok(); }, 6000); });
        if (!state.ready) return fail('unavailable');
        if (state.signedIn) r = await queued(task, data);
        else if (wanted()) { remember(false); notify(); r = fail('needs_auth'); }   // was on before: carry on without it rather than interrupt
        else r = await new Promise(resolve => { pending = { task, data, resolve }; dialog.showModal(); });
      }
      if (r.ok) { cache.set(key, r); if (cache.size > 30) cache.delete(cache.keys().next().value); }
      return r;
    })().finally(() => inFlight.delete(key));
    inFlight.set(key, p);
    return p;
  }

  /* ---------- checking answers ---------- */
  const isStr = (s, n) => typeof s === 'string' && s.length <= n;
  const names = (a, n) => (Array.isArray(a) ? a : []).filter(s => isStr(s, 60) && /^[\p{L}\p{M}0-9 .,'’()-]+$/u.test(s) && s.trim()).map(s => s.trim()).slice(0, n);
  const INTERESTS = ['food', 'art', 'architecture', 'history', 'nightlife', 'beaches', 'outdoors', 'adventure', 'wellness', 'shopping', 'markets', 'culture', 'music', 'photography', 'relaxation'];
  function checkUnderstanding(d) {
    if (!d || typeof d !== 'object') return null;
    const b = d.budget || {}, int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi ? v : null;
    return {
      destinations: names(d.destinations, 4), avoid: names(d.avoid, 6), suggestions: names(d.suggestions, 4),
      days: int(d.days, 1, DNA.understand.MAX_DAYS), travelers: int(d.travelers, 1, 20),
      startDate: /^20\d\d-\d\d-\d\d$/.test(d.startDate || '') && !isNaN(Date.parse(d.startDate)) ? d.startDate : null,
      origin: names([d.origin], 1)[0] || null,
      budget: int(b.amount, 1, 1000000) && /^[A-Z]{3}$/.test(b.currency || '') ? { amount: b.amount, currency: b.currency, per: ['person', 'group'].includes(b.per) ? b.per : null } : null,
      interests: (d.interests || []).filter(x => INTERESTS.includes(x)), climate: (d.climate || []).filter(x => ['warm', 'mild', 'cold', 'tropical'].includes(x)),
      pace: ['slow', 'mid', 'fast'].includes(d.pace) ? d.pace : null,
      question: isStr(d.question, 160) ? d.question : ''
    };
  }
  /* only approved changes, only to things that exist, never to booked or must-do items */
  function checkActions(d, ctx) {
    const locked = id => { const x = ctx.plan.find(p => p.id === id); return !x || x.level === 'booked' || x.level === 'must'; };
    const has = id => ctx.options.some(o => o.id === id), day = n => Number.isInteger(n) && n >= 1 && n <= ctx.days;
    const out = [], rejected = [];
    (Array.isArray(d && d.actions) ? d.actions : []).slice(0, 8).forEach(a => {
      let ok = null;
      if (!a || typeof a !== 'object') return;
      if (a.op === 'move' && !locked(a.id) && day(a.day)) ok = { op: 'move', id: a.id, day: a.day, start: /^([01]\d|2[0-3]):[0-5]\d$/.test(a.start || '') ? a.start : null };
      else if (a.op === 'remove' && !locked(a.id)) ok = { op: 'remove', id: a.id };
      else if (a.op === 'add' && has(a.id) && day(a.day)) ok = { op: 'add', id: a.id, day: a.day };
      else if (a.op === 'replace' && !locked(a.id) && has(a.with)) ok = { op: 'replace', id: a.id, with: a.with };
      else if (a.op === 'pace' && ['slow', 'balanced', 'fast'].includes(a.v)) ok = { op: 'pace', v: a.v };
      else if (a.op === 'walk' && ['low', 'normal'].includes(a.v)) ok = { op: 'walk', v: a.v };
      else if (a.op === 'budget' && Number.isInteger(a.n) && a.n > 0 && a.n < 1000000) ok = { op: 'constraint', patch: { budget: a.n } };
      if (ok) out.push(Object.assign(ok, { why: 'Suggested by AI' })); else rejected.push(a.op);
    });
    return { actions: out, rejected, explain: isStr(d && d.explain, 400) ? d.explain : '' };
  }

  const api = {
    status: () => ({ on: transport ? true : state.signedIn || (!state.ready && wanted()), ready: state.ready, signedIn: state.signedIn }),
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
    /* opening the panel from the nav */
    open() { if (mode === 'scripted') return; ensureFrame(); if (!dialog.open) dialog.showModal(); },
    mode,
    async understand(text) {
      const c = DNA.privacy.scrub(text, 500), r = await run('understand', { request: c.text, today: new Date().toISOString().slice(0, 10) });
      if (!r.ok) return r;
      const data = checkUnderstanding(r.data);
      return data ? { ok: true, data, removed: c.removed } : fail('bad_reply');
    },
    async edit(text, ctx) {
      const c = DNA.privacy.scrub(text, 300);
      const data = { request: c.text, days: ctx.days, pace: ctx.pace, budgetUsdPerPerson: ctx.budget, needsNote: ctx.needs ? 'Traveler has access or food needs: keep changes easy and check places.' : '', plan: ctx.plan.slice(0, 40), options: ctx.options.slice(0, 30) };
      const r = await run('edit', data);
      if (!r.ok) return r;
      return Object.assign({ ok: true, removed: c.removed }, checkActions(r.data, ctx));
    },
    async pick(data) {
      const r = await run('pick', data);
      if (!r.ok) return r;
      const ok = new Set(data.options.map(o => o.id)), ids = [...new Set((r.data && Array.isArray(r.data.ids) ? r.data.ids : []).filter(id => ok.has(id)))];
      return ids.length ? { ok: true, ids, note: isStr(r.data.note, 200) ? r.data.note : '' } : fail('bad_reply');
    },
    async rank(data) {
      const r = await run('rank', data);
      if (!r.ok) return r;
      const ok = new Set(data.places.map(p => p.id)), best = (r.data && Array.isArray(r.data.best) ? r.data.best : []).filter(b => b && ok.has(b.id) && isStr(b.why, 200)).slice(0, 3);
      return best.length ? { ok: true, best } : fail('bad_reply');
    },
    async patterns(data, keys) {
      const r = await run('patterns', Object.assign({ keys }, data));
      if (!r.ok) return r;
      return { ok: true, patterns: (r.data && r.data.patterns || []).filter(p => p && keys.includes(p.key) && isStr(p.reason, 160)).slice(0, 3) };
    },
    check: { understanding: checkUnderstanding, actions: checkActions },
    /* tests replace the sandbox with a stand-in; never used in the product */
    useTestTransport(f) { transport = f; cache.clear(); notify(); },
    /* the scripted demo copy answers on this device; never loads Puter */
    useScripted(f) { if (mode === 'scripted') { transport = f; notify(); } }
  };
  DNA.ai = api;
  if (mode === 'puter' && wanted()) addEventListener('load', ensureFrame);
})();
