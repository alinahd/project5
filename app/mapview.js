/* PRESENTATION: the map view of the same results. Real coordinates (from the dataset), Leaflet for the map.
   It holds no state of its own: markers are drawn from the service result and the shared session (selected, saved, compare),
   so the map and the editorial view always agree. Tiles come from OpenStreetMap in this demo (see docs for production options). */
(function () {
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let map = null, markers = {}, last = {}, fitKey = '', errs = 0, box = null;
  const html = (r, st) => `<span class="mk s-${r.status} ${st.saved.has(r.id) ? 'sv' : ''} ${st.selected === r.id ? 'sel' : ''}"><b>${r.rank ? r.rank : '·'}</b></span>`;
  function ensure(el, h) {
    if (map && box === el) return true;
    if (typeof L === 'undefined') { el.parentNode.querySelector('.mapnote').hidden = false; el.parentNode.querySelector('.mapnote').textContent = 'The map library could not be loaded. The list still works.'; return false; }
    box = el; map = L.map(el, { zoomControl: true, worldCopyJump: true, minZoom: 2, zoomSnap: .5, attributionControl: true }).setView([30, 10], 2);
    const tl = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 12, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(map);
    tl.on('tileerror', () => { if (++errs === 4) { const n = el.parentNode.querySelector('.mapnote'); n.hidden = false; n.textContent = 'Map tiles couldn’t load (offline?). Positions are still real; the numbered markers and the list work as usual.'; } });
    markers = {}; last = {}; return true;
  }
  function update(el, res, st, h) {
    if (!ensure(el, h)) return; const live = new Set(res.all.filter(r => !res.dismissed.some(d => d.id === r.id)).map(r => r.id));
    Object.keys(markers).forEach(id => { if (!live.has(id)) { map.removeLayer(markers[id]); delete markers[id]; } });
    res.all.forEach(r => {
      if (!live.has(r.id)) return; const p = r.place, label = `${p.name}, ${r.status === 'ineligible' ? 'set aside' : 'number ' + r.rank}`;
      let m = markers[r.id];
      if (!m) { m = markers[r.id] = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'mkw', html: html(r, st), iconSize: [38, 38], iconAnchor: [19, 19] }), title: label, alt: label, keyboard: true, riseOnHover: true }).addTo(map); m.on('click', () => h.select(r.id)); }
      else { const e = m.getElement(); if (e) { e.innerHTML = html(r, st); if (last[r.id] != null && last[r.id] !== r.rank && !reduce()) { const k = e.firstChild; k.classList.add('bump'); setTimeout(() => k.classList.remove('bump'), 900); } e.title = label; } }
      m.setZIndexOffset(st.selected === r.id ? 2000 : r.rank ? 1000 - r.rank : 0); last[r.id] = r.rank;
    });
    const top = res.eligible.slice(0, 8).map(r => r.id), key = top.join();
    if (key !== fitKey && top.length) { fitKey = key; const b = L.latLngBounds(top.map(id => [markers[id].getLatLng().lat, markers[id].getLatLng().lng])); map.fitBounds(b, { padding: [50, 50], maxZoom: 5, animate: !reduce() }); }
  }
  const focus = id => { const m = markers[id]; if (m && map) { const z = Math.max(map.getZoom(), 5); if (reduce()) map.setView(m.getLatLng(), z, { animate: false }); else map.flyTo(m.getLatLng(), z, { duration: .9 }); } };
  const invalidate = () => { if (map) { map.invalidateSize(); fitKey = ''; } };
  DNA.mapview = { update, focus, invalidate };
})();
