/* SCRIPTED AI (demo copy only). Gives the same kind of answers the live AI would, worked out on this device
   from the built-in rules. Nothing leaves the device. Used only when DNA.config.ai is 'scripted'. */
(function () {
  if (!DNA.ai || (DNA.config || {}).ai !== 'scripted') return;
  const think = ms => new Promise(r => setTimeout(r, ms));
  const KEYS = ['food', 'art', 'architecture', 'history', 'nightlife', 'beaches', 'outdoors', 'adventure', 'wellness', 'shopping', 'markets', 'culture'];
  const WORDS = { food: /food|market|tasting|dinner|lunch|nata|eat|restaurant|kaiseki/i, art: /art|museum|gallery|studio/i, architecture: /architect|palace|monastery|castle|church|cathedral/i, history: /histor|castle|old town|quarter|ruins|temple|shrine/i, nightlife: /night|bar|club|after dark/i, beaches: /beach|coast|sea/i, outdoors: /walk|hike|park|garden|trail|outdoor/i, shopping: /shop|book|design/i, markets: /market/i, culture: /culture|music|theatre|fado|craft/i };

  const tasks = {
    understand() { return { destinations: [], avoid: [], suggestions: [], interests: [], climate: [] }; },
    pick(d) {
      const like = new Set(d.traveler && d.traveler.interests || []), n = Math.max(3, Math.min(d.options.length, d.days * 3));
      const score = o => (o.interests || []).filter(i => like.has(i)).length;
      const ids = d.options.map((o, i) => ({ o, i, s: score(o) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).map(x => x.o.id);
      return { ids, note: like.size ? 'Weighted toward ' + [...like].slice(0, 3).join(', ') + '.' : '' };
    },
    rank(d) {
      return { best: d.places.slice(0, 3).map((p, i) => ({ id: p.id, why: (i === 0 ? 'Closest match to what you asked for. ' : i === 1 ? 'A strong second choice. ' : 'Worth a look if you want something different. ') + (p.about || '').slice(0, 120) })) };
    },
    patterns(d) {
      const text = d.chosen.concat(d.saved).join(' | '), count = k => (text.match(new RegExp(WORDS[k] ? WORDS[k].source : k, 'gi')) || []).length;
      return { patterns: KEYS.filter(k => d.keys.includes(k)).map(k => ({ key: k, n: count(k) })).filter(x => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 3).map(x => ({ key: x.key, reason: `${x.n} of the things you saved or chose lean this way.` })) };
    },
    edit() { return { actions: [], explain: '' }; }
  };
  DNA.ai.useScripted(async (task, data) => { await think(task === 'understand' ? 300 : 900 + Math.random() * 500); return tasks[task] ? { ok: true, data: tasks[task](data) } : { ok: false, error: 'unavailable' }; });
})();
