/* SERVICE: finds requirements that work against each other and PROPOSES ways out, with the consequences worked out first.
   Nothing here changes the trip. Each option carries `mods` (a hypothetical change) and `apply` (what accepting would do).
   The consequence text comes from actually re-running the recommendation service with the change, so it is never guessed. */
(function () {
  const R = DNA.recommend, PL = DNA.places;
  const list = a => a.length < 2 ? (a[0] || '') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const usd = n => '$' + (Math.ceil(n / 50) * 50).toLocaleString();
  const clone = input => Object.assign({}, input, { items: input.items.map(i => Object.assign({}, i)), budget: input.budget ? Object.assign({}, input.budget) : null });
  function whatIf(input, mods) { const c = clone(input); (mods.prio || []).forEach(([id, pr]) => { const it = c.items.find(x => x.id === id); if (it) it.prio = pr; }); if (mods.budget && c.budget) c.budget.amount = mods.budget; (mods.prio || []).forEach(([id, pr]) => { if (id === 'budget' && c.budget) c.budget.prio = pr; }); return R.run(c); }
  function consequence(base, alt) {
    const ids = r => r.eligible.map(x => x.id), B = ids(base), A = ids(alt), nm = id => PL.get(id).name;
    const back = A.filter(i => !B.includes(i)), gone = B.filter(i => !A.includes(i));
    const moved = A.filter(i => B.includes(i)).map(i => [i, B.indexOf(i) - A.indexOf(i)]).filter(([, d]) => Math.abs(d) >= 2).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2);
    const parts = [];
    if (back.length) parts.push(`${list(back.slice(0, 3).map(nm))}${back.length > 3 ? ` and ${back.length - 3} more` : ''} ${back.length > 1 ? 'come' : 'comes'} back into your results.`);
    if (gone.length) parts.push(`${list(gone.slice(0, 3).map(nm))} would drop out.`);
    moved.forEach(([i, d]) => parts.push(`${nm(i)} moves ${d > 0 ? 'up' : 'down'} ${Math.abs(d)}.`));
    if (A[0] && A[0] !== B[0]) parts.push(`${nm(A[0])} would lead your list${B[0] ? ` instead of ${nm(B[0])}` : ''}.`); else if (A[0]) parts.push(`${nm(A[0])} still leads.`);
    return { back, gone, top: A.slice(0, 3), count: [B.length, A.length], text: parts.join(' ') || 'Your results would stay the same.' };
  }
  const has = (p, it, input) => { if (it.field === 'environments') return p.environments.includes(it.value); if (it.field === 'interests') return R.strength(p, it.value) >= .6; if (it.field === 'climate') { const c = R.check(p, Object.assign({}, it, { prio: 'must' }), input, R.cost(p, input)); return !!c && c.result === 'pass'; } return null; };
  const relax = it => it.prio === 'must' ? ['prefer', 'prefer', 'a preference'] : it.prio === 'avoid' ? ['flexible', 'flex', 'flexible'] : ['flexible', 'flex', 'flexible'];

  function detect(input, res, ignored) {
    const out = [], ign = new Set(ignored || []);
    // 1. the must-haves leave too little
    if (res.eligible.length < 3 && res.setAside.length) {
      const opts = [];
      input.items.filter(i => (i.prio === 'must' || i.prio === 'avoid') && !['durationDays', 'dates', 'travelers'].includes(i.id) && i.field !== 'destinations').forEach(it => {
        const [mp, ap] = relax(it), alt = whatIf(input, { prio: [[it.id, mp]] }); if (alt.eligible.length >= res.eligible.length + 2) opts.push({ id: 'relax:' + it.id, label: it.id === 'budget' ? 'Treat the budget as a guide, not a limit' : it.prio === 'avoid' ? `Allow ${it.label.replace(/^Not /, '').toLowerCase()} if it’s the best fit` : `Make “${it.label.toLowerCase()}” a preference instead of a must-have`, apply: { type: 'prio', id: it.id, prio: ap }, c: consequence(res, alt) });
      });
      if (input.budget && input.budget.prio === 'must' && input.budget.currency === 'USD') {
        const need = [...new Set(res.setAside.filter(r => r.failed.some(f => /budget/i.test(f.label))).map(r => r.cost.minPlausible))].sort((a, b) => a - b).filter(n => n > input.budget.amount);
        for (const n of need) { const amt = Math.ceil(n / 50) * 50, alt = whatIf(input, { budget: amt }); if (alt.eligible.length >= Math.min(3, res.eligible.length + 2)) { opts.push({ id: 'budget:' + amt, label: `Raise the budget to ${usd(amt)}`, apply: { type: 'budget', amount: amt }, c: consequence(res, alt) }); break; } }
      }
      opts.sort((a, b) => b.c.count[1] - a.c.count[1]);
      if (opts.length) out.push({ id: 'scarce', kind: 'scarce', title: res.eligible.length ? `Your must-haves leave only ${res.eligible.length} place${res.eligible.length > 1 ? 's' : ''}.` : 'Nothing meets every must-have.', text: `${res.setAside.length} places are set aside by what you marked as required. Here are ways to open it up. Nothing changes unless you choose one.`, options: opts.slice(0, 3) });
    }
    // 2. two wishes that rarely go together
    const wish = input.items.filter(i => ['must', 'prefer'].includes(i.prio) && ['interests', 'environments', 'climate'].includes(i.field));
    const everyone = res.all, pairs = [];
    // 3. what you want is exactly what a must-have rules out
    wish.forEach(W => {
      const hw = everyone.filter(r => has(r.place, W, input) && !res.dismissed.some(d => d.id === r.id)); if (hw.length < 2 || !hw.every(r => r.status === 'ineligible') || !res.eligible.length) return;
      const f0 = hw[0].failed[0], B = f0 && input.items.find(i => i.id === f0.id), opts = [], lw = W.label.toLowerCase();
      if (B) { const [mp, ap] = relax(B), alt = whatIf(input, { prio: [[B.id, mp]] }); opts.push({ id: 'relax:' + B.id, label: B.id === 'budget' ? 'Treat the budget as a guide, not a limit' : `Make “${B.label.toLowerCase()}” a preference instead of a must-have`, apply: { type: 'prio', id: B.id, prio: ap }, c: consequence(res, alt) }); }
      if (B && B.id === 'budget' && input.budget && input.budget.currency === 'USD') { const amt = Math.ceil(Math.min(...hw.map(r => r.cost.minPlausible)) / 50) * 50; if (amt > input.budget.amount) opts.push({ id: 'budget:' + amt, label: `Raise the budget to ${usd(amt)}`, apply: { type: 'budget', amount: amt }, c: consequence(res, whatIf(input, { budget: amt })) }); }
      out.push({ id: 'blocked:' + W.id, kind: 'blocked', title: `Every ${lw} place is ruled out by your ${f0 ? f0.label.toLowerCase() : 'must-haves'}.`, text: `You asked for ${lw}, but ${hw.length} places with it don’t pass something you marked as required. Choose what gives; nothing changes until you do.`, options: opts });
    });
    for (let a = 0; a < wish.length; a++) for (let b = a + 1; b < wish.length; b++) {
      const A = wish[a], B = wish[b], ha = everyone.filter(r => has(r.place, A, input)), hb = everyone.filter(r => has(r.place, B, input));
      if (ha.length >= 2 && hb.length >= 2 && !ha.some(r => hb.includes(r))) pairs.push([A, B, ha.length + hb.length]);
    }
    pairs.sort((x, y) => y[2] - x[2]).slice(0, 2).forEach(([A, B]) => {
      const la = A.label.toLowerCase(), lb = B.label.toLowerCase(), base = res;
      const first = whatIf(input, { prio: [[B.id, 'flexible']] }), second = whatIf(input, { prio: [[A.id, 'flexible']] });
      out.push({ id: `pair:${A.id}|${B.id}`, kind: 'pair', items: [A.id, B.id], title: `${A.label} and ${B.label.toLowerCase()} rarely go together here.`, text: `None of the places in this collection is strong on both${input.monthName ? ' in ' + input.monthName : ''}. Pick which matters more, or keep both and accept a compromise.`, options: [
        { id: 'first:' + A.id, label: `${A.label} comes first (${lb} becomes flexible)`, apply: { type: 'prio', id: B.id, prio: 'flex' }, c: consequence(base, first) },
        { id: 'first:' + B.id, label: `${B.label} comes first (${la} becomes flexible)`, apply: { type: 'prio', id: A.id, prio: 'flex' }, c: consequence(base, second) },
        { id: 'keep', label: 'Keep both as they are', apply: null, c: { text: `You’d see the closest compromises: ${list(base.eligible.slice(0, 3).map(r => r.place.name))}. They’re each strong on one and partial on the other.`, top: base.eligible.slice(0, 3).map(r => r.id) } }] });
    });
    return out.filter(c => !ign.has(c.id));
  }
  DNA.conflicts = { detect, whatIf, consequence };
})();
