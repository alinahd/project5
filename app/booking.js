/* BOOKING HAND-OFF: like a travel marketplace, we send people to the site that sells the thing. Nothing is bought here.
   Only place names and dates go into a link, and only when the traveler clicks it. No prices or availability are claimed. */
(function () {
  const enc = encodeURIComponent, esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const iso = d => /^\d{4}-\d\d-\d\d$/.test(d || '') ? d : null;
  const dates = t => { const d = (t && t.dates) || {}; return iso(d.start) && iso(d.end) ? d : null; };
  function stayUrls(city, country, area, t, kind) {
    const word = { hostel: 'hostels', guesthouse: 'guest houses', apartment: 'apartments', boutique: 'boutique hotels', hotel: 'hotels', design: 'design hotels' }[kind] || 'hotels', ht = { hostel: 203, apartment: 201, hotel: 204, guesthouse: 216 }[kind];
    const q = [area, city, country].filter(Boolean).join(', '), d = dates(t);
    return [['Booking.com', 'https://www.booking.com/searchresults.html?ss=' + enc(q) + (d ? '&checkin=' + d.start + '&checkout=' + d.end : '') + (ht ? '&nflt=ht_id%3D' + ht : '')],
      ['Google Hotels', 'https://www.google.com/travel/hotels?q=' + enc(word + ' in ' + q)],
      ['Airbnb', 'https://www.airbnb.com/s/' + enc([area, city, country].filter(Boolean).join('--')) + '/homes' + (d ? '?checkin=' + d.start + '&checkout=' + d.end : '')]];
  }
  const flightUrl = (city, t) => 'https://www.google.com/travel/flights?q=' + enc('flights to ' + city + (t && t.origin ? ' from ' + t.origin : ''));
  const ticketUrl = (name, city) => 'https://www.getyourguide.com/s/?q=' + enc(name + ' ' + city);
  const reviewUrl = (name, city) => 'https://www.tripadvisor.com/Search?q=' + enc(name + ' ' + city);
  const link = (url, label, cls) => `<a class="${cls || 'bk-a'}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} <span aria-hidden="true">↗</span><span class="vh"> (opens another site)</span></a>`;
  /* the end of an itinerary: book the pieces, keep a copy */
  function section(st) {
    const V = st.V, p = st.place, t = st.t, area = V.trip.stay ? V.trip.stay.area : (V.trip.base ? V.trip.base.name : null);
    const acts = V.days.flatMap(d => d.blocks.filter(b => b.kind === 'activity').map(b => ({ b, day: d.n }))).filter(a => !a.b.free || a.b.reservation !== 'none');
    const row = (label, sub, links) => `<li><div><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div><div class="bk-ls">${links}</div></li>`;
    return `<section class="bk" id="bk" aria-labelledby="bk-h"><h2 id="bk-h">Book your trip</h2><ul>
      ${row('Stay', area ? area + ', ' + p.name : p.name, stayUrls(p.name, p.country, area, t).map(([n, u]) => link(u, n)).join(''))}
      ${row('Flights', t && t.origin ? 'From ' + t.origin : '', link(flightUrl(p.name, t), 'Google Flights'))}
      ${acts.map(a => row(a.b.shortName || a.b.name, 'Day ' + a.day + (a.b.locked ? ' · booked' : a.b.reservation === 'required' ? ' · book ahead' : ''), a.b.locked ? '' : link(ticketUrl(a.b.shortName || a.b.name, p.name), 'Tickets'))).join('')}
      </ul><p class="bk-note">You pay on the other site. Your itinerary is saved in <a href="#/trips">Trips</a> on this device.</p>
      <button type="button" class="btn sec" data-print>Print or save as PDF</button></section>`;
  }
  addEventListener('click', e => {
    if (e.target.closest('[data-print]')) print();
    if (e.target.closest('[data-tobook]')) { const n = document.getElementById('bk'); if (n) n.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  });
  DNA.booking = { section, flightUrl, stayUrls, ticketUrl, reviewUrl, link };
})();
