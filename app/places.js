/* DATA LAYER: the destination dataset. Structured so discovery, comparison, accommodation and itineraries can all read it.
   Provenance is explicit on every group of fields:
     fact      location, country, coordinates, environments. General geographic knowledge.
     curated   atmosphere, interest strengths, pros/cons, descriptions. Editorial judgement written for this prototype.
     estimate  all money and travel times. Simulated bands, NOT quotes, NOT live prices, NOT availability.
   Every estimate carries `asOf` and `verified:false`; flight estimates depend on the departure region and are only
   shown when the origin is known. Interest keys match the interpreter's vocabulary (DNA.labels). */
(function () {
  const ASOF = '2026-12';
  const EST = { verified: false, asOf: ASOF, kind: 'estimate', note: 'Simulated range for planning. Not a quote and not live pricing.' };
  const SRC = [{ label: 'Destination facts', kind: 'fact', note: 'Location and coordinates from public geographic knowledge.', verified: false }, { label: 'Editorial notes', kind: 'curated', note: 'Atmosphere, strengths and trade-offs written for this prototype.', verified: false }, { label: 'Cost bands', kind: 'estimate', note: 'Simulated typical ranges, per person, USD.', verified: false }];
  const M = s => s.split(' ').map(Number);       // 12 month list helper
  /* climate code per month: 5 hot, 4 warm, 3 mild, 2 cool, 1 cold ; crowd per month: 1 quiet, 2 steady, 3 peak */
  const P = (o) => Object.assign({ sources: SRC, provenance: { facts: 'fact', atmosphere: 'curated', costs: 'estimate' } }, o);

  const places = [
    P({ id: 'lisbon', name: 'Lisbon', country: 'Portugal', region: 'Southern Europe', area: 'Atlantic coast city', lat: 38.7223, lng: -9.1393,
      line: 'Hilltop neighborhoods, tiled facades and long lunches above the Tagus.',
      description: 'A hilly capital of tiled facades, tram lines and miradouros, with a food scene that runs from tascas to tasting menus and Atlantic beaches within an hour.',
      environments: ['city', 'coastal'], climate: { temp: M('3 3 3 4 4 5 5 5 4 4 3 3'), wet: [1, 2, 11, 12], best: [4, 5, 6, 9, 10] }, crowd: M('1 1 2 2 3 3 3 3 3 2 1 1'),
      interests: { food: .9, architecture: .8, history: .8, nightlife: .8, art: .7, 'hidden-gems': .5, music: .6, beaches: .4, social: .6, photography: .8, markets: .5, shopping: .6 },
      atmosphere: { pace: 55, busy: 62, social: 70, polish: 55, tags: ['historic', 'lively', 'creative'] },
      cost: { tier: 2, lodging: { budget: [35, 60], mid: [90, 150], high: [220, 400] }, food: [25, 55], activities: [10, 30] },
      transport: { around: ['walking', 'metro and trams', 'trains to Sintra and Cascais'], car: false, notes: 'Steep, cobbled hills. Trams and funiculars help, taxis are inexpensive.', flights: { na: { h: [7, 9], usd: [450, 900] }, eu: { h: [2, 4], usd: [60, 220] }, asia: { h: [14, 20], usd: [800, 1400] } } },
      durations: { min: 2, ideal: [4, 7], max: 10 }, access: { level: 'mixed', note: 'Many steep, cobbled streets and old buildings without lifts. Newer districts and the metro are more step-free.' }, dietary: { vegetarian: 'moderate', vegan: 'moderate' },
      stays: ['boutique', 'apartment', 'hostel', 'guesthouse'], pros: ['Walkable, varied neighborhoods', 'Strong food and nightlife for the price', 'Beaches and day trips close by'], cons: ['Steep hills are tiring', 'Central areas are busy in summer'],
      activities: [{ n: 'Tile and azulejo museum, Alfama walk', i: 'architecture' }, { n: 'Tasca dinners and the Time Out market', i: 'food' }, { n: 'Bairro Alto and Cais do Sodré nights', i: 'nightlife' }, { n: 'Train to Cascais for the coast', i: 'beaches' }],
      photos: [{ id: 'hero:d-lisbon', themes: ['city', 'architecture', 'history'] }, { id: 'place:lisbon-arch', themes: ['architecture', 'art'] }, { id: 'place:lisbon-coast', themes: ['coast', 'beaches'] }, { id: 'place:lisbon-maat', themes: ['architecture', 'art', 'city'] }, { id: 'place:lisbon-gulbenkian', themes: ['art', 'culture', 'nature'] }, { id: 'place:lisbon-tram', themes: ['history', 'village', 'city'] }, { id: 'place:lisbon-market', themes: ['food', 'markets', 'city'] }, { id: 'place:lisbon-night', themes: ['nightlife', 'city'] }, { id: 'place:lisbon-viewpoint', themes: ['city', 'history', 'coast'] }, { id: 'place:lisbon-belem', themes: ['history', 'architecture', 'coast'] }, { id: 'place:lisbon-lx', themes: ['shopping', 'art', 'culture'] }, { id: 'place:lisbon-alfama', themes: ['history', 'village', 'city'] }, { id: 'place:lisbon-beach', themes: ['beaches', 'coast'] }, { id: 'place:lisbon-sintra', themes: ['history', 'architecture', 'nature'] }, { id: 'place:lisbon-pastry', themes: ['food'] }] }),

    P({ id: 'oaxaca', name: 'Oaxaca', country: 'Mexico', region: 'Mexico', area: 'Highland colonial city', lat: 17.0732, lng: -96.7266,
      line: 'Markets, mezcal and craft in a warm colonial city.',
      description: 'A highland city of stone churches and courtyard restaurants, known for its markets, moles and mezcal, with weaving villages and ruins a short drive away.',
      environments: ['city', 'countryside'], climate: { temp: M('3 4 4 5 5 4 4 4 4 4 3 3'), wet: [6, 7, 8, 9], best: [10, 11, 12, 1, 2, 3] }, crowd: M('3 2 2 2 1 1 2 2 1 2 3 3'),
      interests: { food: 1, markets: .9, culture: .9, art: .8, history: .7, 'hidden-gems': .6, architecture: .6, music: .5, social: .5, shopping: .6, photography: .7 },
      atmosphere: { pace: 40, busy: 40, social: 55, polish: 40, tags: ['craft', 'local', 'warm'] },
      cost: { tier: 1, lodging: { budget: [20, 40], mid: [55, 100], high: [150, 280] }, food: [12, 30], activities: [8, 25] },
      transport: { around: ['walking', 'taxis', 'collectivos to villages'], car: false, notes: 'Compact center. Villages and ruins by tour, taxi or hire car.', flights: { na: { h: [5, 8], usd: [350, 750] }, eu: { h: [13, 17], usd: [800, 1400] }, asia: { h: [20, 28], usd: [1200, 2000] } } },
      durations: { min: 3, ideal: [4, 7], max: 10 }, access: { level: 'limited', note: 'Narrow, uneven pavements in the old center. Some restaurants and markets are hard to reach with limited mobility.' }, dietary: { vegetarian: 'moderate', vegan: 'hard' },
      stays: ['boutique', 'guesthouse', 'hostel', 'apartment'], pros: ['Exceptional food for the price', 'Craft and market culture', 'Compact center'], cons: ['Limited beach access (several hours away)', 'Uneven pavements'],
      activities: [{ n: 'Benito Juárez and 20 de Noviembre markets', i: 'markets' }, { n: 'Mole and mezcal tasting', i: 'food' }, { n: 'Weaving villages and Hierve el Agua', i: 'culture' }, { n: 'Monte Albán', i: 'history' }],
      photos: [{ id: 'hero:d-oaxaca', themes: ['city', 'culture'] }, { id: 'place:oaxaca-food', themes: ['food', 'markets'] }, { id: 'place:oaxaca-arch', themes: ['architecture', 'history'] }, { id: 'place:oaxaca-zocalo', themes: ['city', 'culture', 'village'] }, { id: 'place:oaxaca-hierve', themes: ['nature', 'mountains', 'outdoors'] }, { id: 'place:oaxaca-mezcal', themes: ['food', 'culture'] }, { id: 'place:oaxaca-textile', themes: ['culture', 'shopping'] }, { id: 'place:oaxaca-ruins', themes: ['history', 'outdoors'] }] }),

    P({ id: 'kyoto', name: 'Kyoto', country: 'Japan', region: 'East Asia', area: 'Historic inland city', lat: 35.0116, lng: 135.7681,
      line: 'Temples, wooden lanes and an exacting food culture.',
      description: 'Japan’s former capital, with temples and gardens in every district, preserved wooden streets and a food culture built around season and detail.',
      environments: ['city', 'mountains'], climate: { temp: M('2 2 3 3 4 4 5 5 4 3 3 2'), wet: [6, 9], best: [3, 4, 10, 11] }, crowd: M('2 2 3 3 3 2 2 2 2 3 3 2'),
      interests: { history: 1, architecture: .9, culture: .9, photography: .8, food: .8, wellness: .6, art: .7, 'hidden-gems': .4, outdoors: .5, shopping: .5 },
      atmosphere: { pace: 45, busy: 70, social: 35, polish: 80, tags: ['contemplative', 'historic', 'precise'] },
      cost: { tier: 3, lodging: { budget: [35, 60], mid: [110, 180], high: [300, 700] }, food: [30, 70], activities: [15, 40] },
      transport: { around: ['buses', 'subway', 'walking', 'trains to Nara and Osaka'], car: false, notes: 'Excellent rail links. Buses to major temples are crowded in peak seasons.', flights: { na: { h: [13, 17], usd: [900, 1700] }, eu: { h: [13, 16], usd: [800, 1500] }, asia: { h: [2, 6], usd: [150, 600] } } },
      durations: { min: 3, ideal: [5, 8], max: 14 }, access: { level: 'mixed', note: 'Stations are step-free. Many temples have stairs and gravel paths.' }, dietary: { vegetarian: 'moderate', vegan: 'moderate' },
      stays: ['guesthouse', 'unique', 'luxury', 'boutique'], pros: ['Dense, layered heritage', 'Very reliable transport', 'Rewards slow, early starts'], cons: ['Crowded at famous sites', 'Higher costs in cherry-blossom and autumn seasons'],
      activities: [{ n: 'Fushimi Inari at dawn', i: 'photography' }, { n: 'Kaiseki dinner', i: 'food' }, { n: 'Philosopher’s Path and Nanzen-ji', i: 'history' }, { n: 'Machiya townhouse walks in Gion', i: 'architecture' }],
      photos: [{ id: 'hero:d-kyoto', themes: ['history', 'city', 'architecture'] }, { id: 'place:kyoto-street', themes: ['architecture', 'culture'] }, { id: 'place:kyoto-nature', themes: ['nature', 'outdoors'] }] }),

    P({ id: 'dolomites', name: 'The Dolomites', country: 'Italy', region: 'Northern Italy', area: 'Alpine mountains', lat: 46.5405, lng: 12.1357,
      line: 'Pale rock towers, alpine huts and long lunches.',
      description: 'Jagged limestone peaks above green meadows, with hut-to-hut hiking in summer, skiing in winter and a Ladin-Tyrolean food culture in the valleys.',
      environments: ['mountains', 'countryside'], climate: { temp: M('1 1 2 2 3 4 4 4 3 2 1 1'), wet: [6, 7, 8], best: [6, 7, 8, 9, 1, 2] }, crowd: M('3 3 1 1 1 2 3 3 2 1 1 3'),
      interests: { outdoors: 1, adventure: .8, photography: .9, relaxation: .6, food: .6, wellness: .5, 'hidden-gems': .4 },
      atmosphere: { pace: 55, busy: 45, social: 30, polish: 65, tags: ['dramatic', 'outdoorsy', 'quiet valleys'] },
      cost: { tier: 3, lodging: { budget: [50, 80], mid: [120, 200], high: [280, 550] }, food: [40, 80], activities: [20, 60] },
      transport: { around: ['hire car', 'regional buses', 'cable cars'], car: true, notes: 'A car is the practical choice. Buses connect main valleys on limited schedules.', flights: { na: { h: [9, 14], usd: [700, 1300] }, eu: { h: [2, 4], usd: [80, 300] }, asia: { h: [14, 20], usd: [900, 1600] } } },
      durations: { min: 3, ideal: [5, 8], max: 12 }, access: { level: 'mixed', note: 'Cable cars open trails to some visitors. Mountain huts and many trails are not step-free.' }, dietary: { vegetarian: 'moderate', vegan: 'hard' },
      stays: ['unique', 'guesthouse', 'resort', 'luxury'], pros: ['Some of Europe’s most dramatic scenery', 'Strong hiking and skiing infrastructure', 'Quiet outside peak months'], cons: ['Needs a car for flexibility', 'Weather can close high routes', 'Costly in July, August and ski season'],
      activities: [{ n: 'Tre Cime di Lavaredo loop', i: 'outdoors' }, { n: 'Lago di Braies at sunrise', i: 'photography' }, { n: 'Alpine hut lunches', i: 'food' }, { n: 'Via ferrata routes', i: 'adventure' }],
      photos: [{ id: 'hero:d-dolomites', themes: ['mountains', 'nature'] }, { id: 'place:dolomites-lake', themes: ['nature', 'photography'] }, { id: 'place:dolomites-village', themes: ['village', 'food'] }] }),

    P({ id: 'hoian', name: 'Hoi An', country: 'Vietnam', region: 'Southeast Asia', area: 'Historic river port and coast', lat: 15.8801, lng: 108.338,
      line: 'Lantern-lit lanes, tailors and a beach ten minutes away.',
      description: 'A preserved trading port of yellow-walled shophouses and lantern-lit lanes, with cooking schools, tailors and quiet beaches along the central Vietnamese coast.',
      environments: ['coastal', 'city'], climate: { temp: M('4 4 4 5 5 5 5 5 4 4 4 4'), wet: [9, 10, 11], best: [2, 3, 4, 5, 6, 7, 8] }, crowd: M('2 3 2 2 2 2 3 3 2 1 1 2'),
      interests: { food: .9, markets: .8, shopping: .8, culture: .8, photography: .8, beaches: .7, relaxation: .7, history: .6, 'hidden-gems': .4, wellness: .4 },
      atmosphere: { pace: 30, busy: 55, social: 50, polish: 45, tags: ['warm', 'slow', 'lantern-lit'] },
      cost: { tier: 1, lodging: { budget: [15, 30], mid: [40, 80], high: [120, 250] }, food: [8, 20], activities: [5, 20] },
      transport: { around: ['walking', 'bicycle', 'taxis', 'motorbike taxi to Da Nang'], car: false, notes: 'Old town is pedestrianized. Airport is in Da Nang, about 45 minutes away.', flights: { na: { h: [18, 26], usd: [1000, 1800] }, eu: { h: [14, 20], usd: [700, 1300] }, asia: { h: [3, 8], usd: [120, 500] } } },
      durations: { min: 3, ideal: [4, 7], max: 10 }, access: { level: 'unknown', note: 'No reliable accessibility information in this dataset. Verify before booking.' }, dietary: { vegetarian: 'easy', vegan: 'moderate' },
      stays: ['boutique', 'guesthouse', 'apartment', 'resort'], pros: ['Very good value', 'Walkable old town', 'Beach and food in one place'], cons: ['Old town gets crowded in the evening', 'Rainy and flood-prone in autumn', 'Long flights from the Americas and Europe'],
      activities: [{ n: 'Cooking class and market tour', i: 'food' }, { n: 'Tailor-made clothing', i: 'shopping' }, { n: 'An Bang beach', i: 'beaches' }, { n: 'Lantern festival night', i: 'photography' }],
      photos: [{ id: 'hero:d-hoian', themes: ['city', 'culture', 'photography'] }, { id: 'place:hoian-market', themes: ['markets', 'food'] }] }),

    P({ id: 'amalfi', name: 'Amalfi Coast', country: 'Italy', region: 'Southern Italy', area: 'Cliffside coast', lat: 40.634, lng: 14.6027,
      line: 'Pastel villages stacked on cliffs above the sea.',
      description: 'Terraced lemon groves and pastel villages hung on steep cliffs, reached by ferry or winding road, with boutique hotels, seafood and sea swimming.',
      environments: ['coastal'], climate: { temp: M('2 2 3 3 4 5 5 5 4 4 3 2'), wet: [11, 12, 1], best: [5, 6, 9, 10] }, crowd: M('1 1 1 2 3 3 3 3 3 2 1 1'),
      interests: { beaches: .9, food: .8, relaxation: .9, photography: .9, architecture: .6, wellness: .6, history: .4 },
      atmosphere: { pace: 25, busy: 85, social: 40, polish: 90, tags: ['glamorous', 'scenic', 'slow'] },
      cost: { tier: 4, lodging: { budget: [80, 130], mid: [200, 350], high: [500, 1200] }, food: [50, 100], activities: [20, 60] },
      transport: { around: ['ferries', 'SITA buses', 'taxis', 'walking steps'], car: false, notes: 'Roads are narrow and congested in summer. Ferries are the most pleasant option.', flights: { na: { h: [9, 12], usd: [700, 1400] }, eu: { h: [2, 4], usd: [80, 300] }, asia: { h: [14, 20], usd: [900, 1700] } } },
      durations: { min: 3, ideal: [4, 6], max: 9 }, access: { level: 'limited', note: 'Many stairs and steep lanes. Several villages have no step-free routes.' }, dietary: { vegetarian: 'moderate', vegan: 'hard' },
      stays: ['luxury', 'boutique', 'resort', 'unique'], pros: ['Iconic coastal scenery', 'Excellent seafood', 'Ferry links between villages'], cons: ['Among the most expensive options here', 'Very crowded July to August', 'Stairs everywhere'],
      activities: [{ n: 'Ferry-hop Positano, Amalfi and Ravello', i: 'photography' }, { n: 'Path of the Gods hike', i: 'outdoors' }, { n: 'Seafood lunches by the water', i: 'food' }, { n: 'Villa Rufolo gardens', i: 'architecture' }],
      photos: [{ id: 'hero:d-amalfi', themes: ['coast', 'beaches', 'architecture'] }, { id: 'place:amalfi-town', themes: ['village', 'architecture'] }, { id: 'place:amalfi-ravello', themes: ['architecture', 'history'] }] }),

    P({ id: 'cdmx', name: 'Mexico City', country: 'Mexico', region: 'Mexico', area: 'High-altitude capital', lat: 19.4326, lng: -99.1332,
      line: 'Murals, mercados and one of the world’s great food cities.',
      description: 'A vast capital of leafy neighborhoods, modernist buildings and colonial plazas, with street food, mezcalerías and one of the densest museum scenes in the Americas.',
      environments: ['city'], climate: { temp: M('3 3 4 4 4 3 3 3 3 3 3 3'), wet: [6, 7, 8, 9], best: [2, 3, 4, 10, 11] }, crowd: M('2 2 2 2 2 2 2 2 2 2 2 3'),
      interests: { food: 1, art: 1, architecture: .9, nightlife: .8, music: .7, markets: .8, culture: .9, history: .7, shopping: .6, social: .7, 'hidden-gems': .5 },
      atmosphere: { pace: 85, busy: 60, social: 80, polish: 55, tags: ['energetic', 'creative', 'sprawling'] },
      cost: { tier: 1, lodging: { budget: [22, 45], mid: [70, 130], high: [200, 400] }, food: [15, 40], activities: [8, 25] },
      transport: { around: ['metro', 'ride-hailing', 'walking in neighborhoods'], car: false, notes: 'The metro is cheap but crowded. Ride-hailing is the practical choice at night.', flights: { na: { h: [3, 6], usd: [250, 600] }, eu: { h: [11, 13], usd: [700, 1300] }, asia: { h: [16, 24], usd: [1000, 1800] } } },
      durations: { min: 3, ideal: [4, 7], max: 10 }, access: { level: 'mixed', note: 'Uneven pavements in older areas. Larger museums and newer districts are more accessible.' }, dietary: { vegetarian: 'moderate', vegan: 'moderate' },
      stays: ['boutique', 'apartment', 'hostel', 'luxury'], pros: ['Exceptional food, art and nightlife for the price', 'Compact neighborhoods with distinct personalities', 'Year-round'], cons: ['Size and traffic', 'Altitude can tire first-time visitors', 'No beach'],
      activities: [{ n: 'Tacos and markets in Roma and Condesa', i: 'food' }, { n: 'Museo Tamayo and Frida Kahlo house', i: 'art' }, { n: 'Mezcal bars in Juárez', i: 'nightlife' }, { n: 'Luis Barragán house', i: 'architecture' }],
      photos: [{ id: 'hero:d-cdmx', themes: ['city', 'architecture'] }, { id: 'place:cdmx-arch', themes: ['architecture', 'art'] }, { id: 'place:cdmx-neighborhood', themes: ['village', 'culture'] }] }),

    P({ id: 'berlin', name: 'Berlin', country: 'Germany', region: 'Central Europe', area: 'Capital city', lat: 52.52, lng: 13.405,
      line: 'Club nights, galleries and layered history.',
      description: 'A sprawling, informal capital of galleries, clubs and cafés set among reminders of 20th-century history, with parks and lakes for slower days.',
      environments: ['city'], climate: { temp: M('1 1 2 3 3 4 4 4 3 3 2 1'), wet: [6, 7, 8], best: [5, 6, 7, 8, 9] }, crowd: M('1 1 2 2 2 3 3 3 2 2 1 2'),
      interests: { nightlife: 1, music: 1, art: .9, history: .9, social: .9, architecture: .7, food: .6, shopping: .6, culture: .8, 'hidden-gems': .6 },
      atmosphere: { pace: 80, busy: 55, social: 85, polish: 30, tags: ['edgy', 'creative', 'late'] },
      cost: { tier: 2, lodging: { budget: [25, 45], mid: [90, 150], high: [200, 350] }, food: [25, 50], activities: [10, 35] },
      transport: { around: ['U-Bahn and S-Bahn', 'trams', 'bicycle'], car: false, notes: 'Excellent public transport, including night services at weekends.', flights: { na: { h: [8, 10], usd: [450, 900] }, eu: { h: [1, 3], usd: [40, 180] }, asia: { h: [10, 14], usd: [700, 1300] } } },
      durations: { min: 2, ideal: [3, 6], max: 9 }, access: { level: 'good', note: 'Most public transport and major museums are step-free. Some older venues and clubs are not.' }, dietary: { vegetarian: 'easy', vegan: 'easy' },
      stays: ['hostel', 'apartment', 'boutique', 'unique'], pros: ['World-class nightlife and music', 'Good transport and accessibility', 'Good value for a European capital'], cons: ['Cold, gray winters', 'Spread out', 'Not a beach or scenic trip'],
      activities: [{ n: 'Club night with a long queue plan', i: 'nightlife' }, { n: 'Museum Island and Hamburger Bahnhof', i: 'art' }, { n: 'East Side Gallery and Wall memorial', i: 'history' }, { n: 'Tempelhofer Feld and lakes', i: 'relaxation' }],
      photos: [{ id: 'place:berlin-hero', themes: ['city', 'history'] }, { id: 'place:berlin-arch', themes: ['architecture', 'art'] }, { id: 'place:berlin-night', themes: ['nightlife', 'city'] }] }),

    P({ id: 'tuscany', name: 'Tuscan hill towns', country: 'Italy', region: 'Central Italy', area: 'Rolling countryside', lat: 43.0766, lng: 11.6791,
      line: 'Cypress-lined roads, hilltop towns and slow lunches.',
      description: 'Rolling farmland dotted with walled hill towns, vineyards and agriturismi, best explored slowly by car with long lunches and thermal baths.',
      environments: ['countryside'], climate: { temp: M('2 2 3 3 4 5 5 5 4 3 2 2'), wet: [10, 11], best: [4, 5, 6, 9, 10] }, crowd: M('1 1 1 2 3 3 3 3 3 2 1 1'),
      interests: { food: .9, relaxation: .9, history: .8, wellness: .7, architecture: .7, photography: .8, 'hidden-gems': .6, outdoors: .5, art: .6 },
      atmosphere: { pace: 20, busy: 55, social: 35, polish: 70, tags: ['pastoral', 'slow', 'refined'] },
      cost: { tier: 3, lodging: { budget: [50, 80], mid: [120, 200], high: [300, 600] }, food: [35, 70], activities: [15, 40] },
      transport: { around: ['hire car', 'limited regional buses'], car: true, notes: 'A car is practically essential outside Siena and Florence.', flights: { na: { h: [9, 12], usd: [700, 1300] }, eu: { h: [2, 3], usd: [60, 250] }, asia: { h: [13, 18], usd: [900, 1600] } } },
      durations: { min: 3, ideal: [5, 8], max: 12 }, access: { level: 'limited', note: 'Hill towns have steep, cobbled streets. Farm stays often have ground-floor options, which should be checked.' }, dietary: { vegetarian: 'moderate', vegan: 'hard' },
      stays: ['unique', 'guesthouse', 'luxury', 'apartment'], pros: ['Slow, restorative pace', 'Outstanding food and wine', 'Many quiet corners'], cons: ['Needs a car', 'Little nightlife', 'Hot and busy in high summer'],
      activities: [{ n: 'Agriturismo cooking and wine', i: 'food' }, { n: 'Pienza, Montepulciano, San Gimignano', i: 'history' }, { n: 'Bagno Vignoni thermal pools', i: 'wellness' }, { n: 'Val d’Orcia drives at golden hour', i: 'photography' }],
      photos: [{ id: 'hero:d-tuscany', themes: ['countryside', 'food'] }, { id: 'place:tuscany-town', themes: ['history', 'architecture', 'village'] }, { id: 'place:tuscany-land', themes: ['countryside', 'photography', 'nature'] }] }),

    P({ id: 'ubud', name: 'Ubud', country: 'Indonesia', region: 'Southeast Asia', area: 'Tropical highlands', lat: -8.5069, lng: 115.2625,
      line: 'Rice terraces, temples and a quietly serious wellness scene.',
      description: 'A highland Balinese town of rice terraces, temples and craft villages, with yoga, spa and wellness retreats and cafés that cater to long stays.',
      environments: ['forest', 'countryside'], climate: { temp: M('5 5 5 5 5 4 4 4 5 5 5 5'), wet: [11, 12, 1, 2, 3], best: [5, 6, 7, 8, 9] }, crowd: M('2 2 2 2 2 3 3 3 3 2 2 3'),
      interests: { wellness: 1, relaxation: .9, culture: .8, art: .8, outdoors: .6, photography: .8, food: .7, 'hidden-gems': .4, social: .5 },
      atmosphere: { pace: 20, busy: 55, social: 50, polish: 55, tags: ['spiritual', 'green', 'slow'] },
      cost: { tier: 1, lodging: { budget: [15, 30], mid: [45, 100], high: [150, 450] }, food: [10, 25], activities: [10, 35] },
      transport: { around: ['scooter', 'private driver', 'walking in the center'], car: false, notes: 'Traffic is heavy and distances are longer than they look. Drivers are inexpensive by the day.', flights: { na: { h: [22, 30], usd: [1200, 2100] }, eu: { h: [16, 22], usd: [800, 1500] }, asia: { h: [4, 10], usd: [200, 700] } } },
      durations: { min: 4, ideal: [6, 10], max: 21 }, access: { level: 'limited', note: 'Uneven pavements and steps at many sites and villas.' }, dietary: { vegetarian: 'easy', vegan: 'easy' },
      stays: ['resort', 'boutique', 'guesthouse', 'unique'], pros: ['Outstanding for wellness and slow travel', 'Very good value', 'Strong vegetarian and vegan food'], cons: ['Very long flights', 'Traffic and growing crowds', 'No sea on its doorstep'],
      activities: [{ n: 'Yoga and sound-bath studios', i: 'wellness' }, { n: 'Tegalalang and Campuhan ridge walks', i: 'outdoors' }, { n: 'Craft villages: silver, wood and painting', i: 'art' }, { n: 'Temple ceremonies', i: 'culture' }],
      photos: [{ id: 'place:ubud-hero', themes: ['nature', 'countryside', 'wellness'] }, { id: 'place:ubud-temple', themes: ['culture', 'history'] }, { id: 'place:ubud-forest', themes: ['forest', 'nature'] }] }),

    P({ id: 'lofoten', name: 'Lofoten', country: 'Norway', region: 'Arctic Norway', area: 'Island archipelago', lat: 67.9323, lng: 13.0894,
      line: 'Fishing villages under sharp peaks, at the edge of the Arctic.',
      description: 'An archipelago of red fishing cabins beneath steep granite peaks, with white-sand beaches, northern lights in winter and midnight sun in summer.',
      environments: ['coastal', 'mountains', 'remote'], climate: { temp: M('1 1 1 2 2 3 3 3 2 2 1 1'), wet: [9, 10, 11, 12], best: [6, 7, 8, 2, 3] }, crowd: M('1 1 1 1 2 3 3 3 2 1 1 1'),
      interests: { outdoors: 1, photography: 1, adventure: .8, 'hidden-gems': .7, relaxation: .6, food: .4, beaches: .3 },
      atmosphere: { pace: 35, busy: 20, social: 25, polish: 50, tags: ['remote', 'dramatic', 'quiet'] },
      cost: { tier: 4, lodging: { budget: [60, 100], mid: [150, 250], high: [300, 500] }, food: [40, 80], activities: [30, 90] },
      transport: { around: ['hire car', 'bus on the E10', 'ferries'], car: true, notes: 'A car gives freedom. Buses are infrequent and winter roads can be difficult.', flights: { na: { h: [12, 18], usd: [900, 1700] }, eu: { h: [4, 8], usd: [200, 600] }, asia: { h: [16, 24], usd: [1100, 2000] } } },
      durations: { min: 4, ideal: [5, 8], max: 12 }, access: { level: 'mixed', note: 'Roads are good, but trails are rugged and many cabins have steps.' }, dietary: { vegetarian: 'moderate', vegan: 'hard' },
      stays: ['unique', 'guesthouse', 'apartment'], pros: ['Spectacular, uncrowded landscapes', 'Midnight sun and northern lights depending on season', 'Strong outdoor activities'], cons: ['Among the most expensive options', 'Weather is changeable', 'Limited evening life'],
      activities: [{ n: 'Reinebringen and coastal hikes', i: 'outdoors' }, { n: 'Haukland and Uttakleiv beaches', i: 'beaches' }, { n: 'Sea kayaking and fishing trips', i: 'adventure' }, { n: 'Northern lights in winter', i: 'photography' }],
      photos: [{ id: 'hero:d-lofoten', themes: ['mountains', 'coast', 'nature'] }, { id: 'place:lofoten-village', themes: ['village', 'coast'] }, { id: 'place:lofoten-beach', themes: ['beaches', 'coast'] }] }),

    P({ id: 'sicily', name: 'Sicily’s southeast', country: 'Italy', region: 'Southern Italy', area: 'Baroque towns and coast', lat: 37.063, lng: 15.293,
      line: 'Baroque towns, market lunches and warm southern beaches.',
      description: 'A corner of Sicily with honey-colored baroque towns, harbor markets and warm beaches, strong on food and history at a lower price than the mainland coast.',
      environments: ['coastal', 'countryside', 'city'], climate: { temp: M('3 3 3 4 4 5 5 5 5 4 3 3'), wet: [11, 12, 1], best: [4, 5, 6, 9, 10] }, crowd: M('1 1 1 2 2 3 3 3 2 2 1 1'),
      interests: { food: .9, history: .9, beaches: .8, markets: .8, 'hidden-gems': .7, architecture: .7, relaxation: .6, photography: .7 },
      atmosphere: { pace: 35, busy: 40, social: 45, polish: 45, tags: ['sun-baked', 'baroque', 'unhurried'] },
      cost: { tier: 2, lodging: { budget: [30, 55], mid: [80, 140], high: [200, 380] }, food: [22, 50], activities: [8, 25] },
      transport: { around: ['hire car', 'regional trains', 'buses between towns'], car: true, notes: 'A car makes the countryside and beaches easy. Towns themselves are walkable.', flights: { na: { h: [10, 14], usd: [700, 1400] }, eu: { h: [2, 4], usd: [50, 220] }, asia: { h: [14, 20], usd: [900, 1600] } } },
      durations: { min: 4, ideal: [5, 8], max: 12 }, access: { level: 'mixed', note: 'Old centers have uneven stone streets. Some beaches have step-free access.' }, dietary: { vegetarian: 'moderate', vegan: 'moderate' },
      stays: ['boutique', 'apartment', 'unique', 'guesthouse'], pros: ['Great value for Italy', 'History, beaches and food together', 'Quieter than the Amalfi Coast'], cons: ['Car recommended', 'Hot in July and August', 'Public transport is limited'],
      activities: [{ n: 'Ortigia market and harbor', i: 'markets' }, { n: 'Noto and Ragusa baroque towns', i: 'architecture' }, { n: 'Greek theater at Syracuse', i: 'history' }, { n: 'Beaches of the Vendicari reserve', i: 'beaches' }],
      photos: [{ id: 'hero:d-sicily', themes: ['coast', 'history'] }, { id: 'place:sicily-arch', themes: ['architecture', 'history'] }, { id: 'place:sicily-coast', themes: ['coast', 'beaches'] }] }),

    P({ id: 'marrakech', name: 'Marrakech', country: 'Morocco', region: 'North Africa', area: 'Medina city beside the Atlas', lat: 31.6295, lng: -7.9811,
      line: 'Souks, courtyard riads and the Atlas mountains on the horizon.',
      description: 'A walled medina of souks, courtyard riads and palaces, with hammams and rooftop dining, and the Atlas mountains within a day trip.',
      environments: ['city', 'desert'], climate: { temp: M('3 3 4 4 5 5 5 5 5 4 3 3'), wet: [11, 12, 1, 2], best: [3, 4, 5, 10, 11] }, crowd: M('2 2 3 3 2 1 1 1 2 3 3 3'),
      interests: { markets: 1, shopping: .9, architecture: .9, culture: .9, food: .8, wellness: .7, photography: .9, history: .7, adventure: .4, 'hidden-gems': .4 },
      atmosphere: { pace: 70, busy: 75, social: 55, polish: 55, tags: ['sensory', 'intense', 'warm'] },
      cost: { tier: 1, lodging: { budget: [20, 40], mid: [60, 120], high: [200, 600] }, food: [12, 30], activities: [8, 30] },
      transport: { around: ['walking', 'petit taxis', 'private transfers to the Atlas'], car: false, notes: 'The medina is on foot and easy to get lost in. Taxis and transfers from the airport are inexpensive.', flights: { na: { h: [8, 11], usd: [600, 1200] }, eu: { h: [3, 4], usd: [50, 250] }, asia: { h: [14, 20], usd: [900, 1600] } } },
      durations: { min: 3, ideal: [3, 6], max: 9 }, access: { level: 'limited', note: 'Uneven medina lanes, many riads with stairs, and no step-free routes in the souks.' }, dietary: { vegetarian: 'moderate', vegan: 'hard' },
      stays: ['boutique', 'luxury', 'guesthouse', 'hostel'], pros: ['Rich, sensory, great value', 'Riads offer excellent character stays', 'Atlas and desert day trips'], cons: ['Intense, with constant attention in the souks', 'Very hot in summer', 'Not step-free'],
      activities: [{ n: 'Souk shopping and craft workshops', i: 'shopping' }, { n: 'Bahia Palace and Majorelle Garden', i: 'architecture' }, { n: 'Hammam and spa', i: 'wellness' }, { n: 'Jemaa el-Fnaa in the evening', i: 'food' }],
      photos: [{ id: 'place:marrakech-hero', themes: ['city', 'wellness'] }, { id: 'place:marrakech-arch', themes: ['architecture', 'art'] }, { id: 'place:marrakech-souk', themes: ['markets', 'shopping'] }] }),

    P({ id: 'copenhagen', name: 'Copenhagen', country: 'Denmark', region: 'Northern Europe', area: 'Harbor capital', lat: 55.6761, lng: 12.5683,
      line: 'Design, cycling and harbor swims in a very liveable city.',
      description: 'A compact harbor capital known for design, bicycles, bakeries and New Nordic restaurants, with waterside swimming in summer.',
      environments: ['city', 'coastal'], climate: { temp: M('1 1 2 2 3 4 4 4 3 2 2 1'), wet: [8, 9, 10], best: [5, 6, 7, 8, 9] }, crowd: M('1 1 1 2 2 3 3 3 2 1 1 2'),
      interests: { architecture: 1, art: .8, food: .9, 'hidden-gems': .5, outdoors: .5, relaxation: .5, shopping: .7, history: .5, music: .5 },
      atmosphere: { pace: 45, busy: 35, social: 50, polish: 90, tags: ['design-led', 'calm', 'cyclable'] },
      cost: { tier: 4, lodging: { budget: [50, 90], mid: [160, 250], high: [320, 550] }, food: [50, 100], activities: [20, 50] },
      transport: { around: ['bicycle', 'metro', 'harbor buses', 'walking'], car: false, notes: 'Flat and cycle-friendly. Public transport is reliable and step-free.', flights: { na: { h: [7, 9], usd: [500, 1000] }, eu: { h: [1, 3], usd: [50, 200] }, asia: { h: [10, 14], usd: [700, 1300] } } },
      durations: { min: 2, ideal: [3, 5], max: 7 }, access: { level: 'good', note: 'Flat city with step-free metro and widespread accessible facilities. Some historic buildings are exceptions.' }, dietary: { vegetarian: 'easy', vegan: 'easy' },
      stays: ['boutique', 'apartment', 'hostel', 'luxury'], pros: ['Very walkable and cyclable', 'Excellent design and food', 'Highly accessible'], cons: ['Expensive', 'Dark, cold winters', 'Quieter nightlife'],
      activities: [{ n: 'Bike the harbor and Nørrebro', i: 'outdoors' }, { n: 'Louisiana Museum and the Design Museum', i: 'art' }, { n: 'New Nordic dinner and bakeries', i: 'food' }, { n: 'Opera House and Ørestad architecture', i: 'architecture' }],
      photos: [{ id: 'place:copenhagen-hero', themes: ['city', 'coast'] }, { id: 'place:copenhagen-arch', themes: ['architecture', 'design'] }, { id: 'place:copenhagen-bikes', themes: ['city', 'outdoors'] }] })
  ];

  /* ---- photography: resolve ids against the two photo registries; skip anything not available ---- */
  const reg = { hero: {}, place: {} };
  const photoSrc = id => { const [k, n] = id.split(':'); return k === 'hero' ? `assets/images/hero/${n}.jpg` : `assets/images/places/${n}.jpg`; };
  const photoCredit = id => { const [k, n] = id.split(':'); return reg[k] && reg[k][n] || null; };
  const known = id => { const [k, n] = id.split(':'); return !!(reg[k] && reg[k][n]); };
  const THEME_OF_INTEREST = { architecture: ['architecture'], art: ['art', 'architecture'], food: ['food', 'markets'], markets: ['markets', 'food'], nightlife: ['nightlife'], beaches: ['beaches', 'coast'], history: ['history'], culture: ['culture'], outdoors: ['outdoors', 'nature', 'mountains'], adventure: ['mountains', 'nature'], wellness: ['wellness'], photography: ['photography', 'nature'], relaxation: ['coast', 'countryside', 'wellness'], shopping: ['shopping', 'markets'], 'hidden-gems': ['village'], social: ['nightlife', 'city'], music: ['nightlife'] };

  const api = {
    list: places, asOf: ASOF, EST,
    get: id => places.find(p => p.id === id) || null,
    load(heroReg, placeReg) { reg.hero = heroReg || {}; reg.place = placeReg || {}; },
    photos: p => p.photos.filter(x => x.src || known(x.id)).map(x => Object.assign({ src: photoSrc(x.id), credit: photoCredit(x.id) }, x)),
    /* photography that reflects what this person cares about: pick the photo whose themes best match their interests */
    photoFor(p, interests, setting) {
      const ph = api.photos(p); if (!ph.length) return null;
      const want = {}; (interests || []).forEach((k, i) => (THEME_OF_INTEREST[k] || [k]).forEach(t => { want[t] = Math.max(want[t] || 0, 1 - i * .12); })); (setting || []).forEach(t => { want[t] = Math.max(want[t] || 0, .8); });
      let best = ph[0], bs = -1; ph.forEach((x, i) => { const s = x.themes.reduce((a, t) => a + (want[t] || 0), 0) + (i === 0 ? .01 : 0); if (s > bs) { bs = s; best = x; } });
      return { photo: best, matched: bs > .05 && best !== ph[0] || bs > .05 };
    }
  };
  /* simple origin lookup: only used to decide which flight estimate band applies. Unknown origins give null. */
  const ORIGIN = [['na', /new york|nyc|boston|chicago|toronto|montreal|washington|philadelphia|miami|atlanta|dallas|houston|denver|seattle|san francisco|los angeles|vancouver|portland|austin|san diego|usa|united states|canada|mexico|brooklyn|\bny\b|\bla\b|\bsf\b/i], ['eu', /london|paris|berlin|madrid|rome|amsterdam|dublin|lisbon|vienna|zurich|brussels|copenhagen|stockholm|oslo|prague|warsaw|athens|europe|uk|germany|france|spain|italy|ireland/i], ['asia', /tokyo|osaka|seoul|beijing|shanghai|hong kong|singapore|bangkok|manila|jakarta|delhi|mumbai|dubai|sydney|melbourne|auckland|asia|japan|china|india|australia/i]];
  api.originRegion = o => { if (!o) return null; const hit = ORIGIN.find(([, re]) => re.test(o)); return hit ? hit[0] : null; };
  api.REGION_LABEL = { na: 'North America', eu: 'Europe', asia: 'Asia and Oceania' };
  DNA.places = api;
})();
