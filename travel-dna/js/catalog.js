/* DATA LAYER: curated datasets. No logic. Replaceable by a server/model later. */
window.DNA = window.DNA || {};
DNA.catalog = {
  // Level-0 environments, each with narrower level-1 experiences. `i` = interest affinity (used only to ORDER suggestions, never saved as a preference).
  envs: [
    { k: 'coast', l: 'Coast', ph: 'ph--coast', kids: [
      { k: 'secluded', l: 'Secluded beaches', ph: 'ph--coast', i: { beaches: .6, relaxation: .5, hidden: .4 } },
      { k: 'clubs', l: 'Beach clubs', ph: 'ph--people', i: { nightlife: .5, social: .5, music: .3 } },
      { k: 'towns', l: 'Coastal towns', ph: 'ph--street', i: { food: .4, hidden: .4, photography: .3 } },
      { k: 'water', l: 'Water activities', ph: 'ph--coast', i: { outdoor: .5, adventure: .5 } },
      { k: 'resorts', l: 'Luxury resorts', ph: 'ph--arch', i: { wellness: .5, relaxation: .6 } }] },
    { k: 'city', l: 'Cities', ph: 'ph--street', kids: [
      { k: 'architecture', l: 'Architecture', ph: 'ph--arch', i: { architecture: .7, photography: .4 } },
      { k: 'nightlife', l: 'Nightlife', ph: 'ph--street', i: { nightlife: .7, music: .5, social: .4 } },
      { k: 'museums', l: 'Museums', ph: 'ph--arch', i: { art: .6, history: .5, culture: .5 } },
      { k: 'markets', l: 'Local markets', ph: 'ph--food', i: { markets: .7, food: .6, shopping: .3 } },
      { k: 'neighborhoods', l: 'Cultural neighborhoods', ph: 'ph--people', i: { culture: .6, hidden: .5, food: .3 } }] },
    { k: 'history', l: 'Historic towns', ph: 'ph--arch', kids: [
      { k: 'old-quarters', l: 'Old quarters', ph: 'ph--street', i: { history: .6, architecture: .4, photography: .3 } },
      { k: 'ruins', l: 'Ruins and sites', ph: 'ph--arch', i: { history: .7, culture: .4 } },
      { k: 'castle', l: 'Castle towns', ph: 'ph--ridge', i: { history: .5, outdoor: .3 } },
      { k: 'traditions', l: 'Living traditions', ph: 'ph--people', i: { culture: .7, music: .3, markets: .3 } }] },
    { k: 'mountain', l: 'Mountains', ph: 'ph--ridge', kids: [
      { k: 'hikes', l: 'Alpine hikes', ph: 'ph--ridge', i: { outdoor: .7, adventure: .5, photography: .4 } },
      { k: 'villages', l: 'Mountain villages', ph: 'ph--street', i: { relaxation: .4, food: .3, hidden: .4 } },
      { k: 'lakes', l: 'Lakes', ph: 'ph--coast', i: { relaxation: .5, photography: .4 } },
      { k: 'huts', l: 'Huts and slow stays', ph: 'ph--arch', i: { relaxation: .5, wellness: .3 } }] },
    { k: 'country', l: 'Countryside', ph: 'ph--food', kids: [
      { k: 'farms', l: 'Farm and vineyard stays', ph: 'ph--food', i: { food: .6, relaxation: .5 } },
      { k: 'villages', l: 'Small villages', ph: 'ph--street', i: { hidden: .6, culture: .4 } },
      { k: 'cycling', l: 'Cycling routes', ph: 'ph--ridge', i: { outdoor: .6, adventure: .3 } },
      { k: 'spa', l: 'Retreats and spas', ph: 'ph--arch', i: { wellness: .7, relaxation: .6 } }] },
    { k: 'forest', l: 'Forests', ph: 'ph--ridge', kids: [
      { k: 'trails', l: 'Quiet trails', ph: 'ph--ridge', i: { outdoor: .6, relaxation: .4 } },
      { k: 'cabins', l: 'Cabins', ph: 'ph--arch', i: { relaxation: .6, wellness: .4 } },
      { k: 'wildlife', l: 'Wildlife', ph: 'ph--people', i: { outdoor: .5, adventure: .4, photography: .5 } }] },
    { k: 'tropical', l: 'Tropical', ph: 'ph--people', kids: [
      { k: 'islands', l: 'Island hopping', ph: 'ph--coast', i: { beaches: .6, adventure: .4 } },
      { k: 'jungle', l: 'Jungle and waterfalls', ph: 'ph--ridge', i: { outdoor: .6, adventure: .6 } },
      { k: 'night-markets', l: 'Night markets', ph: 'ph--food', i: { markets: .7, food: .6, nightlife: .3 } },
      { k: 'wellness', l: 'Wellness retreats', ph: 'ph--arch', i: { wellness: .7, relaxation: .5 } }] },
    { k: 'remote', l: 'Remote places', ph: 'ph--ridge', kids: [
      { k: 'wilderness', l: 'Wilderness', ph: 'ph--ridge', i: { outdoor: .7, adventure: .6, photography: .4 } },
      { k: 'islands', l: 'Far islands', ph: 'ph--coast', i: { hidden: .7, photography: .5 } },
      { k: 'desert', l: 'Desert and open sky', ph: 'ph--food', i: { photography: .6, adventure: .4 } }] }
  ],
  climates: [{ k: 'warm', l: 'Warm', ph: 'ph--food' }, { k: 'mild', l: 'Mild', ph: 'ph--street' }, { k: 'cool', l: 'Cool', ph: 'ph--ridge' }, { k: 'tropical', l: 'Tropical', ph: 'ph--people' }],
  interests: [
    { k: 'food', l: 'Food and local cuisine', ph: 'ph--food', subs: ['Street markets', 'Independent restaurants', 'Cooking classes', 'Fine dining'] },
    { k: 'art', l: 'Art and design', ph: 'ph--arch', subs: ['Galleries and museums', 'Contemporary design', 'Street art', 'Craft workshops'] },
    { k: 'architecture', l: 'Architecture', ph: 'ph--arch', subs: ['Historic buildings', 'Contemporary architecture', 'Neighborhood walks'] },
    { k: 'history', l: 'History', ph: 'ph--street', subs: ['Ancient sites', 'Old towns', 'Local stories and tours'] },
    { k: 'culture', l: 'Cultural experiences', ph: 'ph--people', subs: ['Festivals and traditions', 'Everyday local life', 'Performing arts'] },
    { k: 'nightlife', l: 'Nightlife', ph: 'ph--street', subs: ['Bars and cocktail rooms', 'Clubs', 'Live music venues', 'Late-night food'] },
    { k: 'shopping', l: 'Shopping', ph: 'ph--people', subs: ['Independent boutiques', 'Vintage and flea markets', 'Local makers'] },
    { k: 'beaches', l: 'Beaches', ph: 'ph--coast', subs: ['Quiet coves', 'Lively beaches', 'Swimming and snorkeling'] },
    { k: 'outdoor', l: 'Outdoor activities', ph: 'ph--ridge', subs: ['Day hikes', 'Cycling', 'Paddling and water sports'] },
    { k: 'adventure', l: 'Adventure', ph: 'ph--ridge', subs: ['Multi-day treks', 'Climbing', 'Off-road and remote'] },
    { k: 'wellness', l: 'Wellness', ph: 'ph--arch', subs: ['Spas and baths', 'Yoga and movement', 'Retreats'] },
    { k: 'relaxation', l: 'Relaxation', ph: 'ph--coast', subs: ['Doing very little', 'Long lunches', 'Reading by the water'] },
    { k: 'photography', l: 'Photography', ph: 'ph--street', subs: ['Landscapes', 'Street scenes', 'Golden-hour spots'] },
    { k: 'music', l: 'Music and entertainment', ph: 'ph--people', subs: ['Live gigs', 'Classical and opera', 'Local folk music'] },
    { k: 'markets', l: 'Local markets', ph: 'ph--food', subs: ['Food markets', 'Craft markets', 'Night markets'] },
    { k: 'social', l: 'Meeting new people', ph: 'ph--people', subs: ['Group tours', 'Shared tables and hostels', 'Local hosts'] },
    { k: 'hidden', l: 'Discovering hidden gems', ph: 'ph--street', subs: ['Off-the-map neighborhoods', 'Small towns', 'Local recommendations'] }
  ],
  scales: [
    { k: 'pace', a: 'Slow-paced', b: 'Activity-packed', day: [
      { max: 33, m: 'No alarm. Coffee, then one neighborhood on foot.', a: 'A long lunch that runs into the afternoon.', e: 'An early, unhurried dinner.' },
      { max: 66, m: 'A relaxed start and one planned stop.', a: 'Two or three things, with a break between.', e: 'Dinner somewhere good, then home.' },
      { max: 101, m: 'Out by 8, three stops before lunch.', a: 'A full afternoon of sights and a tour.', e: 'Evening plans booked back to back.' }] },
    { k: 'structure', a: 'Spontaneous', b: 'Structured', note: [
      { max: 33, t: 'Almost nothing booked. You decide as you go.' }, { max: 66, t: 'One or two fixed points, everything else open.' }, { max: 101, t: 'Tickets and tables reserved ahead of time.' }] },
    { k: 'energy', a: 'Relaxation', b: 'Adventure', note: [
      { max: 33, t: 'Recovery is the point of the trip.' }, { max: 66, t: 'A balance of easy days and a few stretch goals.' }, { max: 101, t: 'You want to be pushed a little.' }] },
    { k: 'social', a: 'Independent', b: 'Social', note: [
      { max: 33, t: 'Mostly on your own terms, in your own company.' }, { max: 66, t: 'Some shared experiences, plenty of room alone.' }, { max: 101, t: 'Shared tables, local hosts, group experiences.' }] },
    { k: 'spend', a: 'Budget-conscious', b: 'Indulgent', note: [
      { max: 33, t: 'Value first; spend where it matters.' }, { max: 66, t: 'A mix of everyday and treat moments.' }, { max: 101, t: 'Comfort and quality come first.' }] },
    { k: 'crowd', a: 'Popular attractions', b: 'Lesser-known', note: [
      { max: 33, t: 'The famous places are famous for a reason.' }, { max: 66, t: 'A few classics, then off the main path.' }, { max: 101, t: 'Away from the crowds wherever possible.' }] },
    { k: 'novelty', a: 'Familiar', b: 'Unfamiliar', note: [
      { max: 33, t: 'Places and food you can feel at home with.' }, { max: 66, t: 'Mostly comfortable, with some surprises.' }, { max: 101, t: 'The less you recognize, the better.' }] }
  ],
  stays: [['boutique', 'Boutique hotels', 'ph--arch'], ['luxury', 'Luxury hotels', 'ph--coast'], ['resort', 'Resorts', 'ph--people'], ['hostel', 'Hostels', 'ph--street'], ['apartment', 'Apartments', 'ph--food'], ['guesthouse', 'Guesthouses', 'ph--street'], ['unique', 'Unique stays', 'ph--ridge']],
  moves: [['walking', 'Walking'], ['transit', 'Public transport'], ['cycling', 'Cycling'], ['car', 'Rental car'], ['taxi', 'Taxis and private']],
  spendBands: [['Under about 80', 'Keep it modest'], ['About 80 to 160', 'Comfortable'], ['About 160 to 300', 'Generous'], ['Above 300', 'Luxury']],
  // sample-content destinations for the real-time preview. Illustrative only, not verified recommendations.
  dests: [
    { n: 'Lisbon', pk: 'lisbon', c: 'Portugal', ph: 'ph--coast', env: ['city', 'coast'], i: ['food', 'history', 'nightlife', 'art', 'architecture', 'hidden'], clim: ['warm', 'mild'], pace: 50, crowd: 55, soc: 60, stays: ['boutique', 'apartment', 'hostel'] },
    { n: 'Oaxaca', pk: 'oaxaca', c: 'Mexico', ph: 'ph--food', env: ['city', 'country'], i: ['food', 'markets', 'culture', 'art', 'hidden'], clim: ['warm'], pace: 40, crowd: 70, soc: 55, stays: ['boutique', 'guesthouse'] },
    { n: 'Kyoto', pk: 'kyoto', c: 'Japan', ph: 'ph--street', env: ['history', 'city'], i: ['history', 'architecture', 'culture', 'photography', 'wellness', 'food'], clim: ['mild'], pace: 50, crowd: 30, soc: 30, stays: ['guesthouse', 'unique', 'luxury'] },
    { n: 'The Dolomites', pk: 'dolomites', c: 'Italy', ph: 'ph--ridge', env: ['mountain', 'country'], i: ['outdoor', 'adventure', 'relaxation', 'photography', 'food'], clim: ['cool', 'mild'], pace: 55, crowd: 60, soc: 30, stays: ['unique', 'guesthouse', 'resort'] },
    { n: 'Hoi An', pk: 'hoian', c: 'Vietnam', ph: 'ph--people', env: ['tropical', 'history', 'coast'], i: ['food', 'markets', 'shopping', 'photography', 'culture', 'beaches'], clim: ['tropical', 'warm'], pace: 35, crowd: 55, soc: 45, stays: ['boutique', 'guesthouse', 'apartment'] },
    { n: 'Amalfi Coast', pk: 'amalfi', c: 'Italy', ph: 'ph--coast', env: ['coast'], i: ['beaches', 'food', 'relaxation', 'photography'], clim: ['warm'], pace: 25, crowd: 15, soc: 40, stays: ['luxury', 'boutique', 'resort'] },
    { n: 'Mexico City', pk: 'cdmx', c: 'Mexico', ph: 'ph--arch', env: ['city'], i: ['art', 'food', 'nightlife', 'architecture', 'markets', 'music', 'culture'], clim: ['mild', 'warm'], pace: 85, crowd: 55, soc: 70, stays: ['boutique', 'apartment', 'hostel'] },
    { n: 'Berlin', pk: 'berlin', c: 'Germany', ph: 'ph--street', env: ['city'], i: ['nightlife', 'music', 'art', 'history', 'social', 'shopping'], clim: ['cool', 'mild'], pace: 80, crowd: 70, soc: 85, stays: ['hostel', 'apartment', 'boutique'] },
    { n: 'Tuscan hill towns', pk: 'tuscany', c: 'Italy', ph: 'ph--food', env: ['country', 'history'], i: ['food', 'history', 'relaxation', 'wellness', 'hidden'], clim: ['mild', 'warm'], pace: 20, crowd: 60, soc: 25, stays: ['guesthouse', 'resort', 'unique'] },
    { n: 'Ubud', pk: 'ubud', c: 'Indonesia', ph: 'ph--arch', env: ['tropical', 'forest'], i: ['wellness', 'art', 'relaxation', 'outdoor', 'culture'], clim: ['tropical'], pace: 20, crowd: 20, soc: 50, stays: ['resort', 'guesthouse', 'unique'] },
    { n: 'Lofoten', pk: 'lofoten', c: 'Norway', ph: 'ph--ridge', env: ['remote', 'coast', 'mountain'], i: ['outdoor', 'photography', 'adventure', 'hidden', 'relaxation'], clim: ['cool'], pace: 40, crowd: 80, soc: 20, stays: ['unique', 'guesthouse'] },
    { n: 'Sicily’s small towns', pk: 'sicily', c: 'Italy', ph: 'ph--street', env: ['history', 'coast', 'country'], i: ['food', 'history', 'hidden', 'beaches', 'markets'], clim: ['warm'], pace: 35, crowd: 75, soc: 35, stays: ['guesthouse', 'boutique', 'apartment'] }
  ]
};
