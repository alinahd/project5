/* Builds the page guide from every <section data-title> and keeps it in step with scrolling. */
(function () {
  const secs = [...document.querySelectorAll('main > section[data-title]')];
  if (!secs.length) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const items = secs.map((s, i) => `<li><a href="#${s.id}" aria-label="Section ${i + 1} of ${secs.length}: ${s.dataset.title}"><span aria-hidden="true">${s.dataset.title}</span></a></li>`).join('');
  const nav = document.createElement('nav'); nav.className = 'pg'; nav.setAttribute('aria-label', 'Sections'); nav.innerHTML = `<ol>${items}</ol>`;
  const mob = document.createElement('details'); mob.className = 'pg-m';
  mob.innerHTML = `<summary>Contents</summary><ol>${secs.map(s => `<li><a href="#${s.id}">${s.dataset.title}</a></li>`).join('')}</ol>`;
  document.body.prepend(nav, mob);
  const links = [[...nav.querySelectorAll('a')], [...mob.querySelectorAll('a')]];
  let at = -1;
  function mark(i) {
    if (i !== at) { at = i; links.forEach(set => set.forEach((a, n) => n === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'))); }
  }
  /* the section crossing a thin band just above the middle of the screen is the active one */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) mark(secs.indexOf(e.target)); }), { rootMargin: '-45% 0px -54% 0px' });
  secs.forEach(s => io.observe(s));
  mark(0);
  /* white lines only while the big photo is actually behind them; dark green everywhere else */
  const photo = document.querySelector('main .hero');
  const tone = () => { if (!photo) return; const r = photo.getBoundingClientRect(), n = nav.getBoundingClientRect(); nav.classList.toggle('on-dark', r.bottom >= n.bottom && r.top <= n.top); };
  addEventListener('scroll', tone, { passive: true }); addEventListener('resize', tone); tone();
  addEventListener('click', e => {
    const a = e.target.closest('.pg a, .pg-m a'); if (!a) return;
    e.preventDefault(); const s = document.querySelector(a.getAttribute('href'));
    s.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth' });
    s.setAttribute('tabindex', '-1'); s.focus({ preventScroll: true }); history.replaceState(null, '', a.getAttribute('href')); mob.open = false;
  });
})();
