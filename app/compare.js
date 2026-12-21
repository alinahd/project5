/* SERVICE: a personalised comparison. Rows are built from THIS trip's brief (what you asked for, your month, your origin,
   your budget), not a generic spec sheet, and every cell is computed from the same result the ranking uses. */
(function () {
  const PL = DNA.places, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const usd = n => '$' + (Math.round(n / 10) * 10).toLocaleString();
  const TEMP = ['', 'Cold', 'Cool', 'Mild', 'Warm', 'Hot'], CROWD = ['', 'Quiet', 'Moderate', 'Busy', 'Very busy'];
  const word = m => m == null ? 'No data' : m >= .85 ? 'Strong' : m >= .6 ? 'Good' : m >= .35 ? 'Partial' : 'Not a strength';
  const best = (vals, low) => { const v = vals.filter(x => x != null); if (v.length < 2) return -1; const t = low ? Math.min(...v) : Math.max(...v); return vals.every(x => x === t) ? -1 : vals.indexOf(t); };
  function build(ids, res, t) {
    const by = Object.fromEntries(res.all.map(r => [r.id, r])), rs = ids.map(i => by[i]).filter(Boolean), inp = res.input, mi = inp.month;
    const cols = rs.map(r => ({ id: r.id, name: r.place.name, country: r.place.country, photo: (PL.photos(r.place)[0] || {}).src, rank: r.rank, status: r.status }));
    const rows = [], row = (label, cells, o) => rows.push(Object.assign({ label, cells }, o));
    row('Fit for this trip', rs.map(r => ({ t: r.status === 'ineligible' ? 'Set aside' : `No. ${r.rank} of ${res.eligible.length}`, s: r.status === 'ineligible' ? ((r.failed[0] && (r.failed[0].detail || r.failed[0].label)) || '').replace(/\.$/, '') : r.status === 'uncertain' ? 'Something still to check' : 'Meets your must-haves' })), { best: best(rs.map(r => r.rank), true) });
    row('Why it fits', rs.map(r => ({ t: r.hasSignal && r.explanation.drivers.length ? r.explanation.drivers.slice(0, 2).map(d => d.label).join(', ') : 'Nothing specific to match yet', s: '' })));
    // one row per thing you actually asked for
    inp.items.filter(i => ['must', 'prefer'].includes(i.prio) && ['interests', 'environments', 'climate'].includes(i.field)).slice(0, 5).forEach(it => {
      const ms = rs.map(r => { const c = r.comps.find(x => x.id === it.id); return c ? c.match : null; });
      row(it.label, ms.map(m => ({ t: word(m), s: '' })), { tag: it.prio === 'must' ? 'must have' : 'preference', best: best(ms) });
    });
    (inp.refs || []).forEach(rf => { const ms = rs.map(r => { const c = r.comps.find(x => x.id === 'ref:' + rf.id); return c ? c.match : null; }); row(rf.label, ms.map(m => ({ t: m == null ? 'The reference itself' : word(m), s: '' })), { tag: 'this trip only', best: best(ms) }); });
    const mids = rs.map(r => { const c = r.cost, fl = c.flights; return c.assumedNights ? (c.perDay[0] + c.perDay[1]) / 2 : (c.mid[0] + c.mid[1]) / 2 + (fl ? (fl.usd[0] + fl.usd[1]) / 2 : 0); });
    row(rs[0] && rs[0].cost.assumedNights ? 'Spending per day' : `Estimated total, ${rs[0] ? rs[0].cost.nights : ''} nights`, rs.map(r => { const c = r.cost, fl = c.flights; return c.assumedNights ? { t: `${usd(c.perDay[0])}–${usd(c.perDay[1])} a day`, s: 'est., before flights' } : { t: `${usd(c.mid[0] + (fl ? fl.usd[0] : 0))}–${usd(c.mid[1] + (fl ? fl.usd[1] : 0))}`, s: (fl ? 'with flights' : 'before flights') + ', est.' + (c.fit === 'tight' ? ' · tight for your budget' : c.fit === 'over' ? ' · above your budget' : '') }; }), { best: best(mids, true) });
    const hrs = rs.map(r => r.cost.flights ? (r.cost.flights.h[0] + r.cost.flights.h[1]) / 2 : null);
    row(inp.origin ? `Flying from ${inp.origin}` : 'Flights', rs.map(r => r.cost.flights ? { t: `${r.cost.flights.h[0]}–${r.cost.flights.h[1]} hours`, s: `${usd(r.cost.flights.usd[0])}–${usd(r.cost.flights.usd[1])} return, est.` } : { t: 'Not known', s: 'Add where you’re leaving from' }), { best: best(hrs, true) });
    row(mi != null ? `Weather in ${MONTHS[mi]}` : 'Best months', rs.map(r => mi != null ? { t: TEMP[r.place.climate.temp[mi]], s: r.place.climate.wet.includes(mi + 1) ? 'Rainy season' : 'Mostly dry' } : { t: r.place.climate.best.map(m => MONTHS[m - 1].slice(0, 3)).join(', '), s: '' }));
    const cr = rs.map(r => mi != null ? r.place.crowd[mi] : null);
    if (mi != null) row(`Crowds in ${MONTHS[mi]}`, cr.map(c => ({ t: CROWD[c] || '—', s: '' })), { best: best(cr, true) });
    row('Feel', rs.map(r => { const a = r.place.atmosphere; return { t: a.tags.slice(0, 2).join(', '), s: a.pace <= 40 ? 'Slow pace' : a.pace >= 65 ? 'Fast pace' : 'Balanced pace' }; }));
    row('Time needed', rs.map(r => { const d = r.place.durations; return { t: `${d.ideal[0]}–${d.ideal[1]} days ideal`, s: inp.days ? (inp.days < d.min ? `Tight for ${inp.days} days` : inp.days > d.max ? `More than enough for ${inp.days} days` : `Works for ${inp.days} days`) : '' }; }));
    row('Worth knowing', rs.map(r => ({ t: r.tradeoffs[0] ? r.tradeoffs[0].text : '—', s: r.unresolved.length ? 'To check: ' + r.unresolved.filter(u => u.id !== 'flights' && u.id !== 'nights').map(u => u.label.toLowerCase()).slice(0, 2).join(', ') : '' })));
    // one honest sentence
    const lead = rs.filter(r => r.rank).sort((a, b) => a.rank - b.rank)[0], cheap = rs[mids.indexOf(Math.min(...mids))], near = hrs.some(h => h != null) ? rs[hrs.indexOf(Math.min(...hrs.filter(h => h != null)))] : null;
    const bits = []; if (lead) bits.push(`${lead.place.name} fits your brief best`); if (cheap && cheap !== lead && rs.length > 1) bits.push(`${cheap.place.name} is the cheapest`); if (near && near !== lead && near !== cheap && rs.length > 1) bits.push(`${near.place.name} is the shortest flight`);
    return { cols, rows, summary: bits.length ? bits.join('; ') + '.' : '' };
  }
  DNA.compare = { build };
})();
