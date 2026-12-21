/* SECTION BARS: small marks on the left that show where you are on a page and jump between its parts. */
(function () {
  const view = document.getElementById('view');
  const rail = document.createElement('nav');
  rail.className = 'rail'; rail.setAttribute('aria-label', 'Parts of this page'); rail.hidden = true;
  document.body.appendChild(rail);
  let marks = [], timer = null, frame = null;

  const name = h => (h.closest('.x-hero, .hero, .dhead') && h.tagName === 'H1' ? 'Top' : h.textContent.replace(/\s+/g, ' ').trim()).slice(0, 42);
  function build() {
    const heads = [...view.querySelectorAll('h1, h2')].filter(h => h.offsetParent && !h.closest('dialog, .vh, .x-bar') && h.textContent.trim()).slice(0, 14);
    const long = document.documentElement.scrollHeight > innerHeight * 1.6;
    if (location.hash.startsWith('#/plan') || heads.length < 3 || !long) { rail.hidden = true; marks = []; return; }
    const same = marks.length === heads.length && marks.every((m, i) => m.el === heads[i]);
    if (!same) {
      rail.textContent = '';
      marks = heads.map(el => {
        const b = document.createElement('button'), label = document.createElement('span');
        b.type = 'button'; label.textContent = name(el); b.setAttribute('aria-label', 'Go to ' + label.textContent); b.appendChild(label);
        b.addEventListener('click', () => scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - 100), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
        rail.appendChild(b); return { el, b };
      });
    }
    rail.hidden = false; spot();
  }
  function spot() {
    frame = null; if (!marks.length) return;
    /* stay out of the way while the big top photo is on screen */
    const hero = view.querySelector('.x-hero, .hero, .dhead, .home-hero, header.page-hero');
    rail.classList.toggle('off', !!hero && hero.getBoundingClientRect().bottom > innerHeight * .35);
    let at = 0; marks.forEach((m, i) => { if (m.el.getBoundingClientRect().top < innerHeight * .45) at = i; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) at = marks.length - 1;
    marks.forEach((m, i) => { if (i === at) m.b.setAttribute('aria-current', 'true'); else m.b.removeAttribute('aria-current'); });
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(build, 250); };
  new MutationObserver(later).observe(view, { childList: true, subtree: true });
  addEventListener('hashchange', () => { marks = []; rail.hidden = true; later(); });
  addEventListener('resize', later);
  addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(spot); }, { passive: true });
  later();
})();
