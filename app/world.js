/* ANY CITY: looks up places that aren't in the built-in set, using free services that need no key or account.
   Open-Meteo (find the city, last year's weather), Wikivoyage (sights, food, things to do, CC BY-SA),
   Wikipedia and Wikimedia Commons (summary and photos). Times and costs are rough estimates and say so. */
(function () {
  const PL = DNA.places, X = DNA.exp, KEY = 'ta.world.v5';
  const enc = encodeURIComponent;
  const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const get = async url => { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(url, { signal: c.signal }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(t); } };
  const wiki = (site, q) => get(`https://${site}/w/api.php?format=json&formatversion=2&origin=*&${q}`);
  const store = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { places: {}, extra: {} }; } catch { return { places: {}, extra: {} }; } };
  const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };

  /* names people type that differ from the guide's page title */
  const ALIAS = { nyc: 'New York', 'new york city': 'New York', la: 'Los Angeles', sf: 'San Francisco', bombay: 'Mumbai', saigon: 'Ho Chi Minh City' };
  const TITLE = { 'New York': 'Manhattan', Washington: 'Washington, D.C.', hoian: 'Hoi An', cdmx: 'Mexico City', dolomites: 'Dolomites', amalfi: 'Amalfi Coast', tuscany: 'Tuscany', sicily: 'Syracuse (Italy)', lofoten: 'Lofoten' };
  const COUNTRY = { spain: ['Barcelona', 'Madrid', 'Seville'], france: ['Paris', 'Lyon', 'Nice'], japan: ['Tokyo', 'Osaka'], greece: ['Athens', 'Chania', 'Thessaloniki'], thailand: ['Bangkok', 'Chiang Mai'], iceland: ['Reykjavík', 'Akureyri'], england: ['London', 'Bath'], 'united kingdom': ['London', 'Edinburgh'], scotland: ['Edinburgh', 'Glasgow'], ireland: ['Dublin', 'Galway'], usa: ['New York', 'San Francisco'], 'united states': ['New York', 'San Francisco'], canada: ['Montreal', 'Vancouver'], brazil: ['Rio de Janeiro', 'São Paulo'], argentina: ['Buenos Aires'], peru: ['Lima', 'Cusco'], colombia: ['Bogotá', 'Medellín'], india: ['Jaipur', 'Mumbai'], china: ['Beijing', 'Shanghai'], 'south korea': ['Seoul', 'Busan'], korea: ['Seoul', 'Busan'], australia: ['Sydney', 'Melbourne'], 'new zealand': ['Auckland', 'Queenstown'], egypt: ['Cairo', 'Luxor'], turkey: ['Istanbul', 'Antalya'], austria: ['Vienna', 'Salzburg'], switzerland: ['Zurich', 'Lucerne'], netherlands: ['Amsterdam'], belgium: ['Brussels', 'Bruges'], croatia: ['Dubrovnik', 'Split'], 'czech republic': ['Prague'], hungary: ['Budapest'], poland: ['Kraków', 'Warsaw'], sweden: ['Stockholm'], finland: ['Helsinki'], cuba: ['Havana'], jordan: ['Amman'], 'south africa': ['Cape Town'], kenya: ['Nairobi'], philippines: ['Manila'], singapore: ['Singapore'] };
  const NOT_A_CITY = new Set('a an and any anywhere somewhere nowhere the my our me we i it to in on at of for with from not no go going trip travel visit holiday vacation week weekend weeks days day night nights month year next this soon summer winter spring autumn fall warm hot cold mild cheap budget luxury quiet calm relax relaxing beach beaches mountains mountain city cities countryside food art museums history nature family couple solo friends people just want would like love please help hi hello thanks january february march april may june july august september october november december europe asia africa caribbean scandinavia surprise something anything fun cool great good best nice old new romantic adventure adventurous wife husband partner kids children friend hotel hostel flight flights pool sea lake ski skiing hike hiking surfing shopping nightlife wine temples wheelchair accessible vegetarian vegan halal kosher dont know idea ideas maybe some where there here really very more less than around about under over why of or so'.split(' '));

  const known = name => PL.list.find(p => fold(p.name) === fold(name) || fold(p.name.replace(/^The /, '')) === fold(name));

  /* every town of this name, biggest first. "Portland, Maine" narrows it by state or country. */
  async function matches(query) {
    const [name, qualifier] = String(query).split(',').map(s => s.trim());
    const d = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${enc(name)}&count=10&language=en`);
    const n = fold(name), q = fold(qualifier || '');
    return ((d && d.results) || []).filter(r => (fold(r.name) === n || fold(r.name) === n + ' city') && /^PPL/.test(r.feature_code || '') && (q ? fold(r.admin1) === q || fold(r.country) === q || fold(r.country_code) === q : (r.population || 0) >= 1000 || /^PPL(C|A)$/.test(r.feature_code)))
      .sort((a, b) => (b.population || 0) - (a.population || 0));
  }
  async function geocode(query) {
    const list = await matches(query), best = list[0];
    return best ? Object.assign(best, { qualified: /,/.test(query) }) : null;
  }
  /* same name, similar size, different places: ask instead of guessing */
  async function ambiguous(name) {
    if (/,/.test(name) || known(name)) return null;
    const list = await matches(name); if (list.length < 2 || !(list[0].population > 0)) return null;
    const near = list.filter(r => (r.population || 0) >= list[0].population * .35 && (r.admin1 !== list[0].admin1 || r.country !== list[0].country));
    return near.length ? [list[0], ...near.slice(0, 3)].map(r => ({ label: [r.name, r.admin1, r.country].filter(Boolean).join(', '), query: r.name + ', ' + (r.admin1 || r.country) })) : null;
  }

  /* ---------- reading a guide page ---------- */
  function templates(w) {
    const out = [], re = /\{\{\s*(see|do|eat|drink)\s*(?=[|\n])/gi; let m;
    while ((m = re.exec(w))) {
      let depth = 1, i = m.index + 2, link = 0, part = '', parts = [];
      for (; i < w.length && depth; i++) {
        const two = w.substr(i, 2);
        if (two === '{{') { depth++; part += two; i++; }
        else if (two === '}}') { depth--; if (depth) part += two; i++; }
        else if (two === '[[') { link++; part += two; i++; }
        else if (two === ']]') { link--; part += two; i++; }
        else if (w[i] === '|' && depth === 1 && !link) { parts.push(part); part = ''; }
        else part += w[i];
      }
      parts.push(part);
      const o = { kind: m[1].toLowerCase() };
      parts.slice(1).forEach(p => { const k = p.indexOf('='); if (k > 0) o[p.slice(0, k).trim().toLowerCase()] = p.slice(k + 1).trim(); });
      out.push(o);
    }
    return out;
  }
  const clean = s => String(s || '').replace(/<!--[\s\S]*?-->|<ref[\s\S]*?(<\/ref>|\/>)|<[^>]+>/g, '').replace(/\{\{[^{}]*\}\}/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\[https?:\S+\s?([^\]]*)\]/g, '$1').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
  const short = (s, n) => { if (s.length <= n) return s; const cut = s.slice(0, n), dot = cut.lastIndexOf('. '); return dot > n * .4 ? cut.slice(0, dot + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…'; };

  function classify(kind, text) {
    const t = text.toLowerCase();
    if (kind === 'eat') return ['food', ['food'], [1, 1.5], [15, 40]];
    if (kind === 'drink') return ['nightlife', ['nightlife', 'social'], [1, 2], [8, 25]];
    if (/beach/.test(t)) return ['beach', ['beaches', 'relaxation'], [2, 4], [0, 15]];
    if (/market|bazaar|souk/.test(t)) return ['market', ['markets', 'food'], [1, 2], [0, 20]];
    if (/museum|gallery/.test(t)) return ['museum', ['art', 'culture', 'history'], [1.5, 2.5], [5, 25]];
    if (/park|garden|hike|trail|mountain|lake|forest|waterfall/.test(t)) return ['outdoor', ['outdoors', 'relaxation'], [1.5, 3], [0, 15]];
    if (/cathedral|church|temple|mosque|shrine|castle|palace|fort|ruin|abbey|monument|tower|old town|square|bridge/.test(t)) return ['historic', ['history', 'architecture', 'photography'], [1, 2], [0, 25]];
    if (kind === 'do') return ['tour', ['culture'], [2, 3], [10, 45]];
    return ['historic', ['history', 'culture'], [1, 2], [0, 20]];
  }

  function experience(place, o, i) {
    const name = clean(o.name), about = clean(o.content);
    const [type, interests, h, usd] = classify(o.kind, name + ' ' + about.slice(0, 160));
    let lat = parseFloat(o.lat), lng = parseFloat(o.long);
    if (!(Math.abs(lat - place.lat) < 1 && Math.abs(lng - place.lng) < 1.5)) { lat = place.lat; lng = place.lng; }
    const price = short(clean(o.price), 70), hours = short(clean(o.hours), 70), night = type === 'nightlife';
    return {
      id: place.id + '-g' + i, place: place.id, name: short(name, 70), type, area: 'center', lat, lng, interests,
      description: [about ? short(about, 220) : 'Listed in the travel guide for ' + place.name + '.', price && 'Listed price: ' + price + '.', hours && 'Listed hours: ' + hours + '.'].filter(Boolean).join(' ').replace(/\.\./g, '.'),
      cost: /^free\b/i.test(price) ? { free: true, usd: [0, 0] } : { usd }, duration: { h },
      hours: { open: night ? '18:00' : o.kind === 'eat' ? '12:00' : '09:00', close: night ? '23:00' : o.kind === 'eat' ? '22:00' : '18:00', closed: [] },
      reservation: 'none', season: 'year-round', env: type === 'museum' || o.kind === 'eat' || night ? 'indoor' : 'outdoor', effort: 1, social: night ? .8 : .3, tempo: 'balanced', when: night ? 'evening' : 'day',
      access: { level: 'unknown', note: '' }, transport: 'Walk or public transport', photo: null, qid: o.wikidata || null,
      provenance: { verified: false, asOf: X.asOf, coords: 'from the guide', facts: 'Wikivoyage', costs: 'estimate', hours: 'typical, unverified' }
    };
  }

  /* sights, activities, food and drink for a spot: the travel guide first, then notable places nearby */
  async function listings(place, title) {
    const d = await wiki('en.wikivoyage.org', `action=parse&prop=wikitext&redirects=1&page=${enc(title)}`);
    const text = d && d.parse ? d.parse.wikitext : '';
    let all = templates(text).filter(o => clean(o.name));
    /* big cities keep their sights on district pages */
    if (all.filter(o => o.kind === 'see').length < 8 || all.filter(o => o.kind === 'eat').length < 3) {
      const own = (d && d.parse && d.parse.title) || title;
      const subs = [...new Set([...text.matchAll(/\[\[\s*([^\]|#]+\/[^\]|#]+)/g)].map(m => m[1].trim()).filter(t => t.startsWith(own + '/')))].slice(0, 6);
      const pages = await Promise.all(subs.map(t => wiki('en.wikivoyage.org', `action=parse&prop=wikitext&redirects=1&page=${enc(t)}`)));
      const lists = pages.map(p => p && p.parse ? templates(p.parse.wikitext).filter(o => clean(o.name)) : []);
      /* take turns between districts so one doesn't fill the whole list */
      for (let i = 0; i < 12; i++) lists.forEach(l => ['see', 'do', 'eat', 'drink'].forEach(k => { const o = l.filter(x => x.kind === k).sort((a, b) => !!b.wikidata - !!a.wikidata)[i]; if (o) all.push(o); }));
    }
    const take = (k, n) => all.filter(o => o.kind === k && !/embassy|consulate|hospital|police|emergency|information (cent|office)|\bpass\b|citypass|\btickets?\b/i.test(clean(o.name))).sort((a, b) => (!!b.wikidata + !!clean(b.content)) - (!!a.wikidata + !!clean(a.content))).slice(0, n);
    let out = [...take('see', 12), ...take('do', 6), ...take('eat', 5), ...take('drink', 3)];
    if (out.length < 8) {
      const g = await wiki('en.wikipedia.org', `action=query&generator=geosearch&ggscoord=${place.lat}|${place.lng}&ggsradius=10000&ggslimit=80&prop=description|coordinates|pageprops&colimit=80`);
      const near = ((g && g.query && g.query.pages) || []).filter(p => /museum|church|cathedral|temple|mosque|castle|palace|park|garden|square|market|monument|gallery|bridge|beach|tower|theatre|theater|ruins|site|fort|abbey/i.test(p.description || ''))
        .map(p => ({ kind: 'see', name: p.title, content: p.description, lat: p.coordinates && p.coordinates[0].lat, long: p.coordinates && p.coordinates[0].lon, wikidata: p.pageprops && p.pageprops.wikibase_item }));
      const seen = new Set(out.map(o => fold(clean(o.name))));
      out = out.concat(near.filter(o => !seen.has(fold(o.name))).slice(0, 16 - out.length));
    }
    const seen = new Set();
    return out.filter(o => { const k = fold(clean(o.name)); if (!k || seen.has(k)) return false; seen.add(k); return true; }).map((o, i) => experience(place, o, i));
  }

  /* real photographs with their photographer and licence */
  async function images(files) {
    const out = {};
    for (let i = 0; i < files.length; i += 40) {
      const d = await wiki('commons.wikimedia.org', `action=query&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1280&titles=${enc(files.slice(i, i + 40).map(f => 'File:' + f).join('|'))}`);
      ((d && d.query && d.query.pages) || []).forEach(p => {
        const ii = p.imageinfo && p.imageinfo[0]; if (!ii || !/\.(jpe?g|png)$/i.test(p.title)) return;
        const m = ii.extmetadata || {};
        out[p.title.replace(/^File:/, '').replace(/_/g, ' ')] = { src: ii.thumburl || ii.url, credit: { title: p.title, page: ii.descriptionurl, author: clean(m.Artist && m.Artist.value) || 'Wikimedia Commons', license: (m.LicenseShortName && m.LicenseShortName.value) || 'See file page' } };
      });
    }
    return out;
  }
  async function photosFor(xs, lead) {
    const ids = xs.map(x => x.qid).filter(q => /^Q\d+$/.test(q || '')).slice(0, 40), files = {};
    /* places the guide didn't link to a picture: try the encyclopedia article of the same name */
    const bare = xs.filter(x => !/^Q\d+$/.test(x.qid || '')).slice(0, 20);
    if (bare.length) {
      const d = await wiki('en.wikipedia.org', `action=query&prop=pageimages&piprop=name&redirects=1&titles=${enc(bare.map(x => x.name).join('|'))}`);
      const q = (d && d.query) || {}, to = {};
      [...(q.normalized || []), ...(q.redirects || [])].forEach(r => { to[r.from] = r.to; });
      bare.forEach(x => { let t = x.name; while (to[t] && to[t] !== t) t = to[t]; const pg = (q.pages || []).find(p => p.title === t); if (pg && pg.pageimage) { x.qid = 'name:' + x.id; files[x.qid] = pg.pageimage.replace(/_/g, ' '); } });
    }
    if (ids.length) {
      const d = await wiki('www.wikidata.org', `action=wbgetentities&props=claims&ids=${ids.join('|')}`);
      ids.forEach(q => { const c = d && d.entities && d.entities[q] && d.entities[q].claims && d.entities[q].claims.P18; if (c) files[q] = c[0].mainsnak.datavalue.value.replace(/_/g, ' '); });
    }
    const pics = await images([...new Set([lead, ...Object.values(files)].filter(Boolean))]);
    const list = [], add = (id, f, themes) => { if (!pics[f] || !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(pics[f].src) || !/^https:\/\/commons\.wikimedia\.org\//.test(pics[f].credit.page)) return null; if (!list.some(p => p.src === pics[f].src)) list.push({ id, src: pics[f].src, credit: pics[f].credit, themes }); return list.find(p => p.src === pics[f].src).id; };
    if (lead) add('w:lead-' + (xs[0] ? xs[0].place : ''), lead.replace(/_/g, ' '), ['city']);
    xs.forEach(x => { x.photo = add('w:' + x.id, files[x.qid], x.interests); });
    return list;
  }

  async function weather(lat, lng) {
    const year = new Date().getFullYear() - 1;
    const d = await get(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}&start_date=${year}-01-01&end_date=${year}-12-31&daily=temperature_2m_mean,precipitation_sum`);
    const t = Array(12).fill(0), r = Array(12).fill(0), n = Array(12).fill(0);
    if (d && d.daily) d.daily.time.forEach((day, i) => { const m = +day.slice(5, 7) - 1, v = d.daily.temperature_2m_mean[i]; if (v != null) { t[m] += v; n[m]++; r[m] += d.daily.precipitation_sum[i] || 0; } });
    if (!n.every(Boolean)) return { temp: Array(12).fill(3), wet: [], best: [5, 6, 9] };
    const temp = t.map((v, i) => { const a = v / n[i]; return a >= 24 ? 5 : a >= 19 ? 4 : a >= 12 ? 3 : a >= 4 ? 2 : 1; });
    const wet = r.map((v, i) => v > 100 ? i + 1 : 0).filter(Boolean);
    let best = temp.map((c, i) => (c === 3 || c === 4) && !wet.includes(i + 1) ? i + 1 : 0).filter(Boolean);
    return { temp, wet, best: best.length ? best : [5, 6, 9] };
  }

  /* rough flight bands from straight-line distance, so budgets still mean something */
  function flights(lat, lng) {
    const band = (a, b) => { const rad = Math.PI / 180, k = 6371 * Math.acos(Math.min(1, Math.sin(lat * rad) * Math.sin(a * rad) + Math.cos(lat * rad) * Math.cos(a * rad) * Math.cos((lng - b) * rad))); const usd = 80 + k * .06; return { h: [Math.max(1, Math.round(k / 850)), Math.round(k / 700) + 3], usd: [Math.round(usd / 10) * 10, Math.round(usd * 2 / 10) * 10] }; };
    return { na: band(40, -90), eu: band(49, 9), asia: band(30, 110) };
  }

  function register(rec) {
    if (PL.get(rec.place.id)) return PL.get(rec.place.id);
    PL.list.push(rec.place);
    X.add(rec.place.id, [rec.area], rec.xs);
    return rec.place;
  }

  async function build(g) {
    const id = 'w-' + g.id, base = { id, name: g.name, lat: g.latitude, lng: g.longitude };
    let title = TITLE[g.name] || g.name;
    if (g.qualified) base.name = g.name + ', ' + (g.admin1 || g.country);
    let xs = g.qualified ? await listings(base, g.name + ' (' + (g.admin1 || g.country) + ')') : await listings(base, title);
    if (!xs.length && g.qualified) xs = await listings(base, g.name + ', ' + (g.admin1 || g.country));
    if (!xs.length) return null;
    const [sum, climate, img] = await Promise.all([
      get(`https://en.wikipedia.org/api/rest_v1/page/summary/${enc(title)}`),
      weather(base.lat, base.lng),
      wiki('en.wikipedia.org', `action=query&prop=pageimages&piprop=name&redirects=1&titles=${enc(title)}`)
    ]);
    const lead = img && img.query && img.query.pages[0] && img.query.pages[0].pageimage;
    const photos = await photosFor(xs, lead);
    const about = (sum && sum.extract) || `${g.name}, ${g.country || ''}`;
    const count = {}; xs.forEach(x => x.interests.forEach(k => { count[k] = (count[k] || 0) + 1; }));
    const top = Math.max(...Object.values(count)), interests = {};
    Object.entries(count).forEach(([k, v]) => { interests[k] = +Math.max(.3, v / top).toFixed(2); });
    const place = {
      world: true, id, name: base.name, country: g.country || '', region: '', area: g.admin1 || 'City', lat: base.lat, lng: base.lng,
      line: short((sum && sum.description) ? sum.description[0].toUpperCase() + sum.description.slice(1) + '.' : about, 110), description: short(about, 340),
      environments: ['city'].concat(count.beaches ? ['coastal'] : []), climate, crowd: Array(12).fill(2), interests,
      atmosphere: { pace: 50, busy: (g.population || 0) > 2e6 ? 65 : 45, social: 50, polish: 50, tags: [] },
      cost: { tier: 2, lodging: { budget: [30, 70], mid: [90, 180], high: [220, 450] }, food: [25, 60], activities: [0, 30] },
      transport: { around: ['walking', 'public transport'], car: false, notes: '', flights: flights(base.lat, base.lng) },
      durations: { min: 2, ideal: [3, 5], max: 14 }, access: { level: 'unknown', note: '' }, dietary: {},
      stays: ['boutique', 'apartment', 'guesthouse', 'hostel'], pros: [], cons: [],
      activities: xs.slice(0, 4).map(x => ({ n: x.name, i: x.interests[0] })),
      photos,
      sources: [{ label: 'Wikivoyage, Wikipedia and Open-Meteo', kind: 'fact', note: 'CC BY-SA text. Times and costs are rough estimates.', verified: false }],
      provenance: { facts: 'fact', atmosphere: 'estimate', costs: 'estimate' }
    };
    const area = { id: 'center', name: 'Central ' + g.name, lat: base.lat, lng: base.lng, feel: 'A central base', tags: ['central'], fit: {}, noise: .5, walk: 1, blurb: 'A central base that keeps getting around simple.' };
    return { place, area, xs };
  }

  const pending = {};
  /* one city name in, a ready destination out (or null if it isn't a city we can find) */
  function city(name) {
    const n = ALIAS[fold(name)] || name, k = fold(n);
    if (known(n)) return Promise.resolve(known(n));
    return pending[k] || (pending[k] = (async () => {
      const g = await geocode(n); if (!g) return null;
      if (!g.qualified && known(g.name)) return known(g.name);
      const rec = await build(g); if (!rec) return null;
      const s = store(); s.places[rec.place.id] = rec; save(s);
      return register(rec);
    })().catch(() => null).finally(() => { delete pending[k]; }));
  }
  /* several names, where a country stands for its best-known cities */
  async function ensure(names) {
    const want = names.flatMap(n => COUNTRY[fold(n)] && PL.list.filter(p => !p.world && fold(p.country) === fold(n)).length < 2 ? COUNTRY[fold(n)] : PL.list.some(p => !p.world && fold(p.country) === fold(n)) ? [] : [n]).filter(n => !known(ALIAS[fold(n)] || n)).slice(0, 4);
    return (await Promise.all(want.map(city))).filter(Boolean);
  }

  /* words in a sentence that could be a city the interpreter doesn't know */
  function guesses(text) {
    const t = String(text || '').slice(0, 300).replace(/\b(from|leaving|departing|flying out of|out of)\s+[\p{L}'’. -]+?(?=\s+(to|for|in|with|on|under|and)\b|\s*\d|[,.;!?]|$)/giu, ' '), out = [];
    const tidy = s => { const w = s.trim().split(/\s+/); while (w.length && (NOT_A_CITY.has(fold(w[0])) || /\d/.test(w[0]))) w.shift(); const end = w.findIndex(x => NOT_A_CITY.has(fold(x)) || /\d/.test(x)); return (end < 0 ? w : w.slice(0, end)).slice(0, 4).join(' '); };
    const after = /\b(?:to|in|visit|visiting|around|explore|see)\s+([\p{L}][\p{L}'’. -]{1,40})/giu; let m;
    while ((m = after.exec(t))) { const word = m[1].trim().split(/\s+/)[0]; out.push(/^(nice|bath)$/i.test(word) ? word : tidy(m[1])); }
    t.split(/[,;.!?]|\bor\b|\band\b|\d/i).forEach(part => { const c = tidy(part); if (c && c.split(' ').length <= 3) out.push(c); });
    const not = new RegExp("\\b(not|no|never|avoid|except|don'?t want)\\b[^,]{0,18}$", 'i');
    return [...new Set(out.filter(c => c.length > 2))].filter(c => { const i = t.indexOf(c); return i < 0 || !not.test(t.slice(0, i)); }).slice(0, 3);
  }
  /* everything a typed sentence names that we can turn into a destination */
  async function resolve(text) {
    if (DNA.privacy) text = DNA.privacy.scrub(text, 500).text.replace(/\[removed\]/g, ' ');   // personal details never reach the city search
    const it = DNA.interpret(text || ''), named = (it.patch.destinations || []).filter(d => !d.region).map(d => d.name);
    if (named.length) { await ensure(named); return { names: [], places: named.map(n => known(ALIAS[fold(n)] || n)).filter(Boolean) }; }
    if ((it.patch.avoid || []).some(a => String(a.key).startsWith('place:'))) return { names: [], places: [] };
    const words = guesses(text);
    if (words.length === 1) { const choose = await ambiguous(words[0]); if (choose) return { names: [], places: [], choose }; }
    const found = (await Promise.all(words.map(city))).filter(Boolean);
    return { names: found.map(p => p.name), places: found };
  }

  /* built-in places with a short list get the guide's listings added */
  async function enrich(id) {
    const p = PL.get(id); if (!p || !X.basic(id)) return 0;
    const s = store(); if (s.extra[id]) return 0;
    return pending['+' + id] || (pending['+' + id] = (async () => {
      const xs = await listings(p, TITLE[id] || p.name); if (!xs.length) return 0;
      const photos = await photosFor(xs, null);
      s.extra[id] = { xs, photos }; const now = store(); now.extra[id] = s.extra[id]; save(now);
      p.photos.push(...photos); X.add(id, [], xs);
      return xs.length;
    })().catch(() => 0).finally(() => { delete pending['+' + id]; }));
  }

  /* bring back everything looked up before */
  const s = store();
  Object.values(s.places).forEach(register);
  Object.entries(s.extra).forEach(([id, e]) => { const p = PL.get(id); if (p) { p.photos.push(...e.photos); X.add(id, [], e.xs); } });

  DNA.world = { city, ensure, resolve, enrich, guesses, ambiguous };
})();
