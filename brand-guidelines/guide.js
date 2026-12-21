(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('still') || $('#rm').checked;
  const press = (group, btn) => group.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));

  $('#theme').addEventListener('click', e => { const d = document.documentElement, dark = d.dataset.theme !== 'dark'; d.dataset.theme = dark ? 'dark' : 'light'; e.target.textContent = dark ? 'Light' : 'Dark'; e.target.setAttribute('aria-pressed', String(dark)); });

  /* color: copy on select, and real contrast ratios */
  $$('.sw').forEach(b => b.addEventListener('click', () => { (navigator.clipboard ? navigator.clipboard.writeText(b.dataset.hex) : Promise.reject()).then(() => { $('#copied').textContent = 'Copied ' + b.dataset.hex; }, () => { $('#copied').textContent = b.dataset.hex; }); }));
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  $$('.con li').forEach(li => { const a = lum(li.dataset.f), b = lum(li.dataset.b), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); li.querySelector('.ratio').textContent = r.toFixed(1) + ' : 1 · ' + (r >= 4.5 ? 'text' : r >= 3 ? 'large text only' : 'not for text'); });

  $('#try').addEventListener('input', e => { $('#spec').textContent = e.target.value || 'Somewhere warm in December'; });

  const grid = $('#gridbox'), gb = $$('[data-grid]');
  gb.forEach(b => b.addEventListener('click', () => { press(gb, b); grid.dataset.n = b.dataset.grid; grid.querySelector('.cols').innerHTML = '<i></i>'.repeat(+b.dataset.grid); }));
  const cr = $$('[data-crop]'); cr.forEach(b => b.addEventListener('click', () => { press(cr, b); const c = $('#crop'); c.style.aspectRatio = b.dataset.crop; const [w, h] = b.dataset.crop.split('/').map(Number); c.style.maxWidth = w / h < 1.2 ? '420px' : '100%'; }));

  $('#isize').addEventListener('input', e => { $('#icons').style.setProperty('--is', e.target.value + 'px'); e.target.nextElementSibling.textContent = e.target.value; });
  $('#istroke').addEventListener('input', e => { $('#icons').style.setProperty('--iw', e.target.value); e.target.nextElementSibling.textContent = e.target.value; });

  $$('#filters .chip, [data-toggle]').forEach(b => b.addEventListener('click', () => b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'))));
  const budget = () => { const limit = +$('#bl').value || 0, spent = 420; $('#bf').style.width = Math.min(100, limit ? spent / limit * 100 : 100) + '%'; $('#bn').textContent = limit >= spent ? '$' + (limit - spent) + ' left. Flights not included.' : '$' + (spent - limit) + ' over. Try a cheaper dinner.'; };
  $('#bl').addEventListener('input', budget);
  $('#odlg').addEventListener('click', () => $('#dlg').showModal());
  let tt; $('#otoast').addEventListener('click', () => { const t = $('#toast'); t.innerHTML = '<div>Hidden from this trip <button type="button">Undo</button></div>'; clearTimeout(tt); tt = setTimeout(() => { t.innerHTML = ''; }, 4000); t.querySelector('button').onclick = () => { t.innerHTML = ''; }; });

  /* reorder with movement from the old place to the new one */
  function flip(list, change) {
    const before = new Map([...list.children].map(el => [el.dataset.k || el.textContent, el.getBoundingClientRect()]));
    change();
    if (still()) return;
    [...list.children].forEach(el => { const a = before.get(el.dataset.k || el.textContent), b = el.getBoundingClientRect(); if (!a) return el.animate([{ opacity: 0 }, { opacity: 1 }], 300); const x = a.left - b.left, y = a.top - b.top; if (x || y) el.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.3,0,0,1)' }); });
  }

  /* adaptive demo: a small local rule over made-up data */
  const chosen = new Set(), rank = $('#rank'); let intent = 'dream';
  const facts = { lisbon: '4 days · about $620 · mild in April', kyoto: '4 days · about $780 · blossom in April', oaxaca: '5 days · about $540 · warm and dry', lofoten: '5 days · about $1,100 · cold and bright', dolomites: '4 days · about $880 · trails open June', sicily: '7 days · about $900 · warm from May' };
  const days = { food: ['13:00', 'Market lunch'], art: ['15:00', 'Contemporary gallery'], history: ['09:30', 'Old quarter on foot'], coast: ['16:00', 'Swim and late lunch'], outdoors: ['08:00', 'Ridge walk'], quiet: ['17:00', 'Garden, nothing booked'] };
  function paint() {
    const score = d => d.tags.filter(t => chosen.has(t)).length;
    const list = DEST.map((d, i) => ({ d, i })).sort((a, b) => score(b.d) - score(a.d) || a.i - b.i);
    rank.classList.toggle('decide', intent === 'decide');
    flip(rank, () => { rank.innerHTML = list.map(({ d }) => `<li data-k="${d.id}"><img src="img/${d.img}.jpg" alt=""><div><h4>${d.name}</h4><p>${intent === 'decide' ? facts[d.id] : d.line}</p></div></li>`).join(''); });
    const items = [...chosen].map(k => days[k]).slice(0, 4);
    if (items.length < 2) items.push(['10:00', 'Morning open'], ['19:00', 'Dinner nearby']);
    $('#day').innerHTML = items.sort((a, b) => a[0].localeCompare(b[0])).map(([t, n]) => `<li><time>${t}</time><div><h4>${n}</h4></div></li>`).join('');
  }
  $$('#interests .chip').forEach(b => b.addEventListener('click', () => { const on = !chosen.has(b.dataset.k); on ? chosen.add(b.dataset.k) : chosen.delete(b.dataset.k); b.setAttribute('aria-pressed', String(on)); paint(); }));
  const ib = $$('[data-intent]'); ib.forEach(b => b.addEventListener('click', () => { press(ib, b); intent = b.dataset.intent; paint(); }));
  paint();

  $('#rm').addEventListener('change', e => $('#motion').classList.toggle('still', e.target.checked));
  $$('[data-m]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.m;
    if (k === 'page') $('#m-page').classList.toggle('on');
    else if (k === 'image') $('#m-img').classList.toggle('on');
    else { const l = $(k === 'reorder' ? '#m-list' : '#m-it'); flip(l, () => l.prepend(l.lastElementChild)); }
  }));
})();

/* added specs: slider, tabs, easing */
(function () {
  const sl = document.getElementById('sl');
  sl.addEventListener('input', () => { document.getElementById('slv').textContent = '$' + sl.value; sl.style.setProperty('--fill', (sl.value - sl.min) / (sl.max - sl.min) * 100 + '%'); });
  const tabs = [...document.querySelectorAll('[role=tab]')];
  tabs.forEach(t => t.addEventListener('click', () => tabs.forEach(x => x.setAttribute('aria-selected', String(x === t)))));
  document.getElementById('ease-go').addEventListener('click', () => document.getElementById('ease').classList.toggle('on'));
})();
