(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  $$('[data-product]').forEach(a => { a.href = window.PRODUCT_URL; });
  const top = $('.top'), solid = () => top.classList.toggle('solid', scrollY > innerHeight * .8);
  addEventListener('scroll', solid, { passive: true }); solid();

  /* photo montage: silent, pausable, still for people who prefer less motion */
  const shots = $$('#reel img'), pause = $('#pause'); let at = 0, timer = null;
  const next = () => { shots[at].classList.remove('on'); at = (at + 1) % shots.length; shots[at].classList.add('on'); };
  const play = on => { clearInterval(timer); if (on && !still()) timer = setInterval(next, 4200); };
  pause.addEventListener('click', () => { const paused = pause.getAttribute('aria-pressed') !== 'true'; pause.setAttribute('aria-pressed', String(paused)); pause.textContent = paused ? 'Play' : 'Pause'; play(!paused); });
  play(true);

  /* the story: the screen follows the step you are reading */
  const steps = $$('.steps li'), screens = $$('.stage img');
  const show = i => { steps.forEach((s, n) => s.classList.toggle('now', n === i)); screens.forEach((s, n) => s.classList.toggle('on', n === i)); };
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) show(+e.target.dataset.i); }), { rootMargin: '-48% 0px -50% 0px' });
  steps.forEach(s => io.observe(s)); show(0);

  const list = $('#places'), original = [...list.children], on = new Set();
  $$('[data-k]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.k; on.has(k) ? on.delete(k) : on.add(k); b.setAttribute('aria-pressed', String(on.has(k)));
    const before = new Map(original.map(li => [li, li.getBoundingClientRect()]));
    const score = li => li.dataset.tags.split(' ').filter(t => on.has(t)).length;
    original.slice().sort((a, c) => score(c) - score(a) || original.indexOf(a) - original.indexOf(c)).forEach(li => list.appendChild(li));
    if (!still()) original.forEach(li => { const a = before.get(li), c = li.getBoundingClientRect(), x = a.left - c.left, y = a.top - c.top; if (x || y) li.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.3,0,0,1)' }); });
  }));
})();
