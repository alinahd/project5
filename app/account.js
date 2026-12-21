/* UI: account panel and AI status indicator in the nav.
   Renders a small status chip showing whether AI is connected, and an account dropdown for sign in/up/out.
   Data syncs to the server when signed in. */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let el = null, dropEl = null;

  const aiBtn = () => `<button type="button" class="ai-toggle" data-a="ai-open" aria-label="AI ${DNA.ai.status().on ? 'is on' : 'is off'}">${DNA.ai.status().on ? 'AI on' : 'Use AI'}</button>`;

  function accountBtn() {
    const u = DNA.cloud.user();
    if (u) return `<button type="button" class="ac-btn" data-a="ac-toggle" aria-expanded="false" aria-label="Account: ${esc(u.email)}">${esc((u.name || u.email).charAt(0).toUpperCase())}</button>`;
    return `<button type="button" class="ac-btn ac-sign" data-a="ac-toggle" aria-expanded="false" aria-label="Sign in">Sign in</button>`;
  }

  function dropdownHtml() {
    const u = DNA.cloud.user();
    if (u) return `<div class="ac-drop" role="dialog" aria-modal="true" aria-label="Account"><div class="ac-head"><svg class="ac-logo" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="11" fill="#103C35"/><g transform="translate(24 24) scale(.7) translate(-24 -24)" style="color:#F7F5EE"><use href="assets/logo/logo-sprite.svg?v=owl1#logo-mark"/></g></svg><div><h2 class="ac-title">Your account</h2><p class="ac-sub">Saved on this computer only.</p></div><button type="button" class="ac-x" data-a="ac-close" aria-label="Close">✕</button></div>
      <p class="ac-name">${esc(u.name || u.email)}</p>
      <p class="ac-email">${esc(u.email)}</p>
      <p class="ac-sync">Your trips are saved to this account on this computer. Signing out removes them from this browser.</p>
      <button type="button" class="ac-out" data-a="ac-logout">Sign out</button><form class="ac-form ac-del"><label>Password, to delete this account<input type="password" name="password" required autocomplete="current-password"></label><p class="ac-err" aria-live="polite"></p><button type="submit">Delete account and its data</button></form></div>`;
    return `<div class="ac-drop" role="dialog" aria-modal="true" aria-label="Sign in"><div class="ac-head"><svg class="ac-logo" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="11" fill="#103C35"/><g transform="translate(24 24) scale(.7) translate(-24 -24)" style="color:#F7F5EE"><use href="assets/logo/logo-sprite.svg?v=owl1#logo-mark"/></g></svg><div><h2 class="ac-title">Sign in</h2><p class="ac-sub">Keep your trips in an account on this computer.</p></div><button type="button" class="ac-x" data-a="ac-close" aria-label="Close">✕</button></div>
      <form class="ac-form" data-a="ac-submit">
        <label>Email<input type="email" name="email" required autocomplete="email"></label>
        <label>Password<input type="password" name="password" required minlength="8" autocomplete="current-password"></label>
        <label>Name <small>(for new accounts)</small><input type="text" name="name" autocomplete="name"></label>
        <p class="ac-err" aria-live="polite"></p>
        <button type="submit">Sign in or create account</button>
        <p class="ac-hint">New here? The same button makes an account.</p>
      </form></div>`;
  }

  function render() {
    if (!el) { el = document.createElement('div'); el.className = 'ai-status'; }
    const nav = document.getElementById('nav');
    if (nav && !nav.contains(el)) nav.appendChild(el);
    el.innerHTML = (DNA.config && DNA.config.accounts === false ? '' : accountBtn());
  }

  function toggleDrop(anchor) {
    if (dropEl) { dropEl.remove(); dropEl = null; return; }
    dropEl = document.createElement('div');
    dropEl.className = 'ac-overlay';
    dropEl.innerHTML = dropdownHtml();
    document.body.appendChild(dropEl);
    const close = () => { if (dropEl) { dropEl.remove(); dropEl = null; removeEventListener('keydown', esc_); } };
    const esc_ = e => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', esc_);
    dropEl.addEventListener('click', e => { if (e.target === dropEl || e.target.closest('[data-a="ac-close"]')) close(); });
    const first = dropEl.querySelector('input'); if (first) setTimeout(() => first.focus(), 30);

    const del = dropEl.querySelector('.ac-del');
    if (del) del.addEventListener('submit', async e => { e.preventDefault(); if (!confirm('Delete this account and its saved trips? This cannot be undone.')) return; const r = await DNA.cloud.remove(new FormData(del).get('password')); if (r.error) del.querySelector('.ac-err').textContent = 'That password didn’t match.'; });
    const form = dropEl.querySelector('form:not(.ac-del)');
    if (form) form.addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData(form), err = dropEl.querySelector('.ac-err');
      const email = fd.get('email'), pw = fd.get('password'), name = fd.get('name');
      err.textContent = '';
      let r = await DNA.cloud.login(email, pw);
      if (r && r.error === 'invalid_credentials') {
        r = await DNA.cloud.register(email, pw, name);
      }
      if (r && r.error) { err.textContent = r.error === 'rate_limit' ? 'Too many attempts, try again soon.' : r.error.replace(/_/g, ' '); return; }
      if (dropEl) { dropEl.remove(); dropEl = null; }
      render();
    });

    const logout = dropEl.querySelector('[data-a="ac-logout"]');
    if (logout) logout.addEventListener('click', async () => {
      await DNA.cloud.logout();
      if (dropEl) { dropEl.remove(); dropEl = null; }
      render();
    });
  }

  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-a="ac-toggle"]');
    if (btn) { toggleDrop(btn); return; }
  });

  DNA.cloud.subscribe(() => render()); DNA.ai.subscribe(() => render());
  addEventListener('click', e => { if (e.target.closest('[data-a="ai-open"]')) DNA.ai.open(); });
  render();
  addEventListener('hashchange', () => setTimeout(render, 50));
  addEventListener('scroll', () => { if (!document.getElementById('nav').contains(el)) render(); }, { passive: true, once: true });
  setTimeout(render, 200);
})();
