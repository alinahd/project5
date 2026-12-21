/* runs before anything else: hide pictures that fail to load, and make the skip link work (no inline handlers) */
addEventListener('error', e => { const t = e.target; if (t && t.tagName === 'IMG' && t.hasAttribute('data-drop')) t.remove(); }, true);
addEventListener('click', e => { const a = e.target.closest && e.target.closest('a.skip'); if (!a) return; e.preventDefault(); const v = document.getElementById('view'); v.focus(); v.scrollIntoView(); });
