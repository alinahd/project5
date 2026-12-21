/* SERVICE: imagery selection. Chooses which curated photographs reflect what the user has described.
   Pure: composition = f(interpretation). It only changes when a recognized intention changes; otherwise the current imagery is kept. */
(function () {
  // theme -> ordered photograph keys (see assets/images/photos.json for credit and license)
  const THEME = {
    beach: ['int-relaxation', 'coast-secluded', 'tropical-islands', 'tropical'], tropical: ['tropical', 'tropical-islands'],
    nightlife: ['city-nightlife', 'int-culture', 'coast-clubs'], social: ['int-culture', 'coast-clubs', 'int-social'],
    city: ['city', 'd-cdmx', 'd-lisbon'], architecture: ['city-architecture', 'int-art'], art: ['int-art', 'city-neighborhoods'],
    food: ['int-food', 'city-markets', 'country-farms'], history: ['history-old-quarters', 'history-castle', 'd-kyoto'],
    mountain: ['mountain', 'd-dolomites', 'mountain-lakes', 'mountain-villages'], quiet: ['remote-islands', 'mountain-lakes', 'remote-desert', 'forest-trails'],
    countryside: ['country', 'd-tuscany', 'country-farms'], forest: ['forest', 'forest-trails', 'forest-wildlife'], wellness: ['coast-resorts', 'mountain-lakes'],
    adventure: ['remote-wilderness', 'int-adventure']
  };
  const LABEL = { beach: 'Beach', tropical: 'Tropical', nightlife: 'After dark', social: 'Good company', city: 'City', architecture: 'Architecture', art: 'Art', food: 'Food', history: 'History', mountain: 'Mountains', quiet: 'Quiet', countryside: 'Countryside', forest: 'Forest', wellness: 'Wellness', adventure: 'Adventure' };
  const DEFAULT = ['d-amalfi', 'd-lofoten', 'd-kyoto', 'd-dolomites', 'd-lisbon', 'coast'];
  /* compose(interp) -> { mode: 'default' | 'themed', primary: [keys], insets: [{key, label}], signature }  */
  function compose(it) {
    const dflt = { mode: 'default', primary: DEFAULT, insets: [], signature: 'default' };
    if (!it || !it.text) return dflt;
    if (!it.themes.length && !(it.destination && it.destination.img)) return it.understood ? dflt : null;   // understood but nothing visual: return to the default; not understood at all: keep what is on screen
    const themes = it.themes.slice(0, 3);
    if (it.destination && it.destination.img) { const rest = themes.slice(0, 2); return { mode: 'themed', primary: [it.destination.img], label: it.destination.name, insets: rest.map(t => ({ key: THEME[t.k][0], label: LABEL[t.k] })), signature: 'd:' + it.destination.img + '|' + rest.map(t => t.k).join(',') }; }
    if (!themes.length) return dflt;
    const [p, ...rest] = themes;
    return { mode: 'themed', primary: THEME[p.k], label: LABEL[p.k], insets: rest.slice(0, 2).map(t => ({ key: THEME[t.k][0] === THEME[p.k][0] ? THEME[t.k][1] : THEME[t.k][0], label: LABEL[t.k] })), signature: themes.map(t => t.k).join(',') };
  }
  const allKeys = () => [...new Set(Object.values(THEME).flat().concat(DEFAULT, ['city-architecture', 'int-food', 'history-old-quarters', 'remote-wilderness', 'd-oaxaca', 'd-hoian', 'd-cdmx', 'd-tuscany', 'd-sicily', 'd-amalfi']))];
  DNA.imagery = { compose, THEME, LABEL, DEFAULT, allKeys };
})();
