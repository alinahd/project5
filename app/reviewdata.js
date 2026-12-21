/* DATA: DEMONSTRATION reviews and properties. Nothing here is a real review, a real guest or a real hotel.
   Every property name is invented. Every review was written for this prototype to exercise the review features
   (themes, disagreement, thin evidence, recency, traveler types). It is shaped like a live source would be, so a real reviews
   service can replace it behind DNA.reviews.source without changing anything that reads it.
   Row format:  [traveler type, 'YYYY-MM', stars 1-5, text, aspect tags]
   Traveler types: solo, couple, family, group.  Aspect tags: theme code + (positive) or - (negative):
   loc location, cln cleanliness, svc service, val value, noi noise (+ = quiet), saf safety, acc accessibility, food food and dining,
   fac facilities, atm atmosphere, trn transportation. Listing facts are demonstration estimates (verified:false). */
(function () {
  const AS_OF = '2026-12';
  /* invented properties: area ids match DNA.stays / DNA.exp areas */
  const PROPS = [
    { id: 'p-lis-praca', place: 'lisbon', area: 'baixa', type: 'hotel', name: 'Hotel Praça Nova', room: [120, 170], rooms: 62, listing: ['Breakfast available', 'Air conditioning', 'Lift to all floors', '24-hour front desk', 'Luggage storage'], access: 'Lift to all floors; one step at the entrance with a ramp.' },
    { id: 'p-lis-chiado', place: 'lisbon', area: 'baixa', type: 'boutique', name: 'Casa do Chiado', room: [150, 210], rooms: 14, listing: ['Breakfast included', 'Air conditioning', 'Rooftop terrace', 'Late check-in by arrangement'], access: 'Historic building. Stairs, no lift.' },
    { id: 'p-lis-beco', place: 'lisbon', area: 'alfama', type: 'guesthouse', name: 'Guesthouse Beco Azul', room: [80, 110], rooms: 7, listing: ['Breakfast available', 'Shared terrace', 'Fans in rooms', 'Host on site'], access: 'Steep lane and several flights of stairs. No lift.' },
    { id: 'p-lis-terraco', place: 'lisbon', area: 'bairro-alto', type: 'hostel', name: 'Terraço Hostel', room: [60, 85], bed: [22, 32], rooms: 18, listing: ['Dorms and private rooms', 'Shared kitchen', 'Rooftop bar', 'Lockers', 'Common room events'], access: 'Stairs only.' },
    { id: 'p-lis-cais', place: 'lisbon', area: 'cais', type: 'hotel', name: 'Cais Riverside Hotel', room: [110, 150], rooms: 48, listing: ['Breakfast available', 'Air conditioning', 'Lift', 'Station nearby', 'Bar'], access: 'Lift and step-free entrance.' },
    { id: 'p-lis-jardim', place: 'lisbon', area: 'principe-real', type: 'apartment', name: 'Apartamentos Príncipe Jardim', room: [130, 180], rooms: 9, listing: ['Kitchenette', 'Washing machine', 'Air conditioning', 'Self check-in'], access: 'Second floor, stairs only.' },
    { id: 'p-lis-torre', place: 'lisbon', area: 'belem', type: 'guesthouse', name: 'Pensão Torre Velha', room: [75, 100], rooms: 11, listing: ['Breakfast included', 'Garden', 'Free parking nearby (limited)', 'Family rooms'], access: 'Ground-floor rooms available.' },
    { id: 'p-lis-avenida', place: 'lisbon', area: 'avenidas', type: 'hotel', name: 'Hotel Avenida Parque', room: [100, 140], rooms: 85, listing: ['Breakfast available', 'Air conditioning', 'Lift', 'Gym', 'Family rooms'], access: 'Lift and step-free entrance.' },
    { id: 'p-oax-jacaranda', place: 'oaxaca', area: 'centro', type: 'boutique', name: 'Casa Jacaranda', room: [95, 140], rooms: 12, listing: ['Breakfast included', 'Courtyard', 'Small pool', 'Air conditioning'], access: 'Courtyard rooms on the ground floor; uneven stone floors.' },
    { id: 'p-oax-tinta', place: 'oaxaca', area: 'jalatlaco', type: 'guesthouse', name: 'Posada Tinta Viva', room: [60, 90], rooms: 8, listing: ['Breakfast available', 'Roof terrace', 'Fans'], access: 'Narrow, uneven street; some steps inside.' },
    { id: 'p-oax-cantera', place: 'oaxaca', area: 'centro', type: 'hostel', name: 'Hostal La Cantera', room: [45, 60], bed: [14, 22], rooms: 10, listing: ['Dorms and private rooms', 'Shared kitchen', 'Courtyard', 'Lockers'], access: 'Stairs only.' }
  ];
  const R = {
    /* ---------- properties ---------- */
    'p-lis-praca': [
      ['couple', '2026-10', 5, 'Right on the flat part of Baixa, so we walked to everything. The lift made the luggage easy and the room was spotless.', 'loc+ acc+ cln+'],
      ['solo', '2026-08', 4, 'Safe-feeling street even late and the front desk was always staffed. Rooms facing the street can be loud on weekend nights, so ask for the back.', 'saf+ svc+ noi-'],
      ['family', '2026-06', 4, 'Family room was big enough for four and the breakfast had plenty for children. Lifts were slow at breakfast time.', 'fac+ food+ fac-'],
      ['group', '2026-04', 3, 'Good location but the price jumped at the weekend and breakfast was an extra we had not expected.', 'loc+ val-'],
      ['couple', '2025-11', 5, 'Staff upgraded us without asking and held our bags all afternoon. Very central, metro five minutes away.', 'svc+ trn+ loc+'],
      ['solo', '2025-05', 4, 'Clean and quiet on the courtyard side. A little impersonal but exactly what I wanted for a short stay.', 'cln+ noi+ atm-'],
      ['business', '2025-02', 4, 'Fast wifi and a proper desk. Street noise early on collection days.', 'fac+ noi-']
    ],
    'p-lis-chiado': [
      ['couple', '2026-09', 5, 'Tiny and beautiful, the rooftop at sunset was the best part. Staff remembered our names and booked us a table nearby.', 'atm+ svc+ food+'],
      ['solo', '2026-07', 4, 'Felt safe and looked after, and the host introduced me to other guests at breakfast. Four flights of stairs with a heavy bag though.', 'saf+ svc+ acc-'],
      ['couple', '2026-02', 5, 'Worth the price for the service and the breakfast. Rooms are small but spotless.', 'val+ svc+ cln+'],
      ['family', '2025-10', 2, 'Charming, but there is no lift and our stroller was a struggle. Not set up for small children.', 'acc- fac-'],
      ['group', '2025-06', 3, 'Lovely, but the thin walls meant we heard the street and the next room. Pricey for what it is.', 'noi- val-'],
      ['couple', '2025-03', 4, 'Quiet in the evenings, central, and the terrace is a bonus. Air conditioning was weak on the hottest night.', 'noi+ loc+ fac-']
    ],
    'p-lis-beco': [
      ['solo', '2026-10', 5, 'Hosts were warm and gave me a hand-drawn map. The view from the terrace is why I came. Climbing the lane with a suitcase is hard work.', 'svc+ atm+ acc-'],
      ['couple', '2026-05', 4, 'Atmospheric and quiet at night, with fado drifting from a restaurant below on some evenings. Taxis stop far from the door.', 'atm+ noi+ trn-'],
      ['family', '2026-03', 3, 'Lovely hosts but steep stairs and uneven stone, not great with a toddler.', 'svc+ acc-'],
      ['solo', '2025-09', 4, 'Good value for Alfama and I felt safe walking back after dinner, though the lanes are dark.', 'val+ saf+ saf-'],
      ['group', '2025-04', 3, 'Rooms are small and the single bathroom is shared between two rooms. Fine for the price.', 'fac- val+'],
      ['couple', '2025-01', 5, 'Spotless, with a breakfast that felt homemade. Surrounded by steps, so pack light.', 'cln+ food+ acc-']
    ],
    'p-lis-terraco': [
      ['solo', '2026-09', 5, 'Easiest place to meet people: rooftop nights, a family dinner on Wednesdays, and everyone was friendly. I went out every night with new friends.', 'atm+ svc+ loc+'],
      ['solo', '2026-06', 4, 'Great value, lockers were large and the staff helped me plan the week. You will hear the bars until about 3am.', 'val+ svc+ noi-'],
      ['group', '2026-04', 4, 'Perfect for a group of friends who want to be in the middle of the bars. We did not sleep much.', 'loc+ atm+ noi-'],
      ['couple', '2025-10', 2, 'Booked a private room and could hear the party through the floor every night. Bathroom cleaned only once in four days.', 'noi- cln-'],
      ['solo', '2025-07', 3, 'Good people, but the shared kitchen was often messy and the stairs up are steep. Felt safe inside; late streets outside are busy and you need your wits.', 'cln- acc- saf+'],
      ['solo', '2025-03', 5, 'Beds with curtains and real lockers. Fantastic location for nightlife and an easy walk to the metro.', 'fac+ loc+ trn+']
    ],
    'p-lis-cais': [
      ['couple', '2026-10', 4, 'Train station and ferries a minute away, which made day trips to Cascais simple. Room was clean and big enough.', 'trn+ loc+ cln+'],
      ['solo', '2026-07', 3, 'Convenient but the street below is loud on weekend nights until late. Earplugs were provided, which says it all.', 'trn+ noi-'],
      ['family', '2026-05', 4, 'Step-free from the station and the lift worked every time. Breakfast was good and staff helpful with the pram.', 'acc+ svc+ food+'],
      ['group', '2025-09', 4, 'Right by the bars of Cais do Sodré and fair prices for what you get. Do not expect quiet.', 'loc+ val+ noi-'],
      ['couple', '2025-05', 4, 'Rooftop bar had good river views. Check-in was slow when two coaches arrived.', 'atm+ svc-'],
      ['business', '2025-02', 4, 'Easy airport link by metro and a proper desk. Air conditioning rattled.', 'trn+ fac-']
    ],
    'p-lis-jardim': [
      ['family', '2026-08', 5, 'A kitchen and a washing machine changed everything with two kids. Quiet street, a garden across the road, and a bakery on the corner.', 'fac+ noi+ food+'],
      ['couple', '2026-05', 5, 'Calm and leafy, a short walk to independent shops. Felt like living in the neighborhood.', 'atm+ noi+ loc+'],
      ['solo', '2026-01', 4, 'Self check-in was smooth. Hilly walk back from the metro and the nearest tram is a climb.', 'svc+ trn-'],
      ['group', '2025-09', 3, 'Beds were comfortable but the apartment is on a second floor with no lift, and the hosts charged a cleaning fee we had not seen.', 'acc- val-'],
      ['couple', '2025-04', 4, 'Spotless and well equipped. Quite pricey compared to a hotel nearby.', 'cln+ val-']
    ],
    'p-lis-torre': [
      ['family', '2026-09', 5, 'Spacious family room, a garden for the kids, and breakfast with pastries from down the road. Belém museums were a short walk.', 'fac+ food+ loc+'],
      ['couple', '2026-06', 4, 'Peaceful evenings and generous breakfast. It is a 25 minute ride into the center, so not for late nights out.', 'noi+ food+ trn-'],
      ['solo', '2025-10', 3, 'Quiet and friendly, but I felt a bit isolated after dark with few places open for dinner.', 'noi+ food- atm-'],
      ['group', '2025-07', 4, 'Good price for the area and the owner gave us parking advice. Walls are thin.', 'val+ svc+ noi-'],
      ['family', '2025-03', 4, 'Ground-floor room made the stroller easy. Tram 15 is a short walk.', 'acc+ trn+']
    ],
    'p-lis-avenida': [
      ['family', '2026-10', 5, 'Large rooms, a gym, two metro lines nearby and quiet streets at night. Staff were great with the children.', 'fac+ trn+ noi+ svc+'],
      ['couple', '2026-07', 4, 'Easy base for the Gulbenkian museum and the metro. Not very atmospheric but comfortable.', 'loc+ trn+ atm-'],
      ['solo', '2026-03', 4, 'Safe, residential and quiet. Few restaurants within a short walk in the evening.', 'saf+ noi+ food-'],
      ['business', '2025-11', 4, 'Reliable, clean and well run, with a good breakfast.', 'cln+ food+ svc+'],
      ['group', '2025-05', 3, 'Fair price, but the area feels distant from the old center and the nightlife.', 'val+ loc-']
    ],
    'p-oax-jacaranda': [
      ['couple', '2026-10', 5, 'A courtyard with a jacaranda tree and a fountain, a few minutes from the zócalo. Breakfast was excellent and the staff arranged a mezcal tasting.', 'atm+ food+ svc+'],
      ['solo', '2026-08', 4, 'Safe and calm, I walked everywhere. During a local festival the street drumming and fireworks went on past midnight.', 'saf+ loc+ noi-'],
      ['family', '2026-04', 4, 'The small pool was a hit with the children. Floors are uneven stone, tricky for a stroller.', 'fac+ acc-'],
      ['group', '2025-11', 3, 'Beautiful, but pricey compared to guesthouses nearby, and hot water ran out one morning.', 'val- fac-'],
      ['couple', '2025-07', 5, 'Immaculate rooms and the best breakfast of our trip.', 'cln+ food+']
    ],
    'p-oax-tinta': [
      ['solo', '2026-09', 5, 'Quiet street, painted walls, a roof terrace with coffee in the morning. I felt completely safe walking home at night.', 'noi+ atm+ saf+'],
      ['couple', '2026-05', 4, 'Charming and a good value. A fifteen minute walk to the zócalo and not many places open late for dinner.', 'val+ food- loc-'],
      ['family', '2026-02', 3, 'Sweet hosts, but narrow steps inside and an uneven street make it hard with young children.', 'svc+ acc-'],
      ['solo', '2025-10', 4, 'Hosts gave great tips for markets. Wifi was weak in my room.', 'svc+ fac-'],
      ['group', '2025-04', 4, 'Peaceful and clean, with big rooms for the price.', 'noi+ cln+ val+']
    ],
    'p-oax-cantera': [
      ['solo', '2026-10', 5, 'Great courtyard and easy to meet people at the shared dinners. A short walk to the markets and the zócalo.', 'atm+ loc+ svc+'],
      ['group', '2026-06', 4, 'Cheap and central, ideal for a group. Weekend nights are loud until late because of the bars nearby.', 'val+ loc+ noi-'],
      ['solo', '2026-01', 3, 'Friendly, but the dorm bathrooms were not always clean and lockers were small.', 'cln- fac-'],
      ['couple', '2025-08', 3, 'Private room was basic and noisy from the courtyard. Fine for the price.', 'noi- val+'],
      ['solo', '2025-03', 4, 'Felt safe, with a staffed door in the evening.', 'saf+']
    ],
    /* ---------- Lisbon experiences and food ---------- */
    'lis-maat': [
      ['couple', '2026-09', 5, 'Walking up the roof at sunset was the highlight of our days in Lisbon. The ticket felt cheap for the view and the building.', 'atm+ val+'],
      ['solo', '2026-06', 4, 'Quiet and spacious, easy to spend an hour or two alone. Exhibitions were hit and miss, the riverside walk to Belém makes up for it.', 'atm+ noi+'],
      ['family', '2026-03', 4, 'Ramps on the roof meant the stroller was no problem and the children ran about. Not much for small kids inside.', 'acc+ fac-'],
      ['group', '2025-10', 3, 'Great building, but we arrived on a Tuesday and it was closed. Check the days before you go.', 'svc-'],
      ['couple', '2025-07', 5, 'A flat, step-free route along the water from the train station. Easy for my mother, who uses a cane.', 'acc+ trn+']
    ],
    'lis-gulbenkian': [
      ['solo', '2026-10', 5, 'Calm and uncrowded. I spent a whole afternoon in the garden after the Egyptian rooms. Entrance fee was small.', 'noi+ atm+ val+'],
      ['couple', '2026-05', 5, 'The best museum we visited: well lit, well labeled and level throughout. Café is overpriced.', 'acc+ fac+ val-'],
      ['family', '2026-02', 3, 'Beautiful, but my children were bored within an hour. Rainy day backup only.', 'atm-'],
      ['group', '2025-09', 4, 'Easy by metro. Closed Tuesdays, we lost half a day.', 'trn+ svc-'],
      ['solo', '2025-04', 5, 'Staff were helpful and the garden benches are perfect for reading. Felt very safe.', 'svc+ saf+']
    ],
    'lis-azulejo': [
      ['solo', '2026-08', 4, 'The tile story is wonderful and the final panel of old Lisbon is worth the trip. It is off the metro, so I took a taxi.', 'atm+ trn-'],
      ['couple', '2026-04', 4, 'Quiet, nearly empty on a weekday. Parts of the convent have steps that were hard for my partner’s knee.', 'noi+ acc-'],
      ['family', '2025-11', 3, 'Interesting for adults, little to do for children. Cheap, though.', 'val+ atm-'],
      ['group', '2025-06', 4, 'The café in the old kitchen was lovely.', 'food+'],
      ['solo', '2025-02', 5, 'Hidden gem and very cheap for what it is.', 'val+ atm+']
    ],
    'lis-alfama': [
      ['solo', '2026-10', 4, 'Go early: by midday the lanes are crowded. The views from the castle walls are spectacular and the climb is real, with many steps.', 'atm+ acc- noi-'],
      ['couple', '2026-07', 5, 'We wandered the lanes after the castle and found the best views at a small viewpoint nobody was at. Wear proper shoes.', 'atm+ acc-'],
      ['family', '2026-04', 3, 'Cobbles and stairs everywhere. Pushchair was not workable. Children loved the walls.', 'acc- atm+'],
      ['group', '2025-09', 4, 'Entry was cheap for the views. Pickpocket warnings were all over the trams and viewpoints, so we kept bags in front.', 'val+ saf-'],
      ['solo', '2025-05', 3, 'Beautiful but busy; the queue at the castle gate was about forty minutes.', 'noi- svc-']
    ],
    'lis-belem': [
      ['couple', '2026-09', 5, 'The monastery cloister is astonishing. Go on a weekday at opening, the queue was short and by 11 it was long.', 'atm+ svc-'],
      ['family', '2026-05', 4, 'Mostly level. The tower has narrow stairs and a wait, which the children found hard.', 'acc+ acc-'],
      ['solo', '2026-01', 5, 'Worth every euro. I bought the ticket online and skipped the queue.', 'val+ svc+'],
      ['group', '2025-08', 3, 'Very crowded in summer and it is easy to feel rushed in the cloisters.', 'noi- atm-'],
      ['couple', '2025-03', 4, 'Easy tram from town. Pasteis stand next door is a must.', 'trn+ food+']
    ],
    'lis-pasteis': [
      ['solo', '2026-10', 5, 'The warm custard tart with cinnamon is as good as everyone says. The queue moves fast and I ate at the counter.', 'food+ svc+'],
      ['family', '2026-06', 4, 'Children loved them. Tables fill up and the main room is loud.', 'food+ noi-'],
      ['couple', '2025-12', 5, 'Cheap and delicious. Open all day.', 'val+ food+'],
      ['group', '2025-07', 3, 'Overrated for the queue in summer, and they were sold out of the warm batch.', 'svc-'],
      ['solo', '2025-03', 4, 'Right by the monastery which is handy.', 'loc+']
    ],
    'lis-timeout': [
      ['solo', '2026-10', 4, 'A great place to eat alone: lots of counters, shared tables and I got talking to strangers. Loud at peak times.', 'food+ atm+ noi-'],
      ['group', '2026-07', 5, 'Everyone could order something different and sit together. Easy by metro and train.', 'food+ trn+'],
      ['family', '2026-03', 3, 'Busy and expensive for what it is, and finding seats with a pram was hard.', 'val- acc-'],
      ['couple', '2025-09', 3, 'Food was good but it feels like a tourist hall. Prices are above street restaurants.', 'val- atm-'],
      ['solo', '2025-05', 4, 'Clean, well organized and open late.', 'cln+ svc+']
    ],
    'lis-ourique': [
      ['solo', '2026-09', 5, 'Local and relaxed. I had lunch at a counter with neighbors, nobody spoke English and it was great. Cheap.', 'atm+ val+ food+'],
      ['couple', '2026-04', 4, 'A real neighborhood market and tram 28 passes nearby. Many stalls close by mid afternoon.', 'atm+ trn+ svc-'],
      ['family', '2025-10', 4, 'Flat and manageable with a stroller. Not many tourists.', 'acc+ atm+'],
      ['group', '2025-06', 4, 'We were the only visitors. Wonderful sandwiches.', 'food+ atm+']
    ],
    'lis-lx': [
      ['couple', '2026-10', 4, 'Creative and relaxed on a Sunday market day. Good bookstore, very busy then, so we left after an hour.', 'atm+ noi-'],
      ['solo', '2026-06', 5, 'I loved wandering the studios, each with an interesting owner. Some shops shut on Mondays.', 'atm+ svc-'],
      ['family', '2026-02', 3, 'Little for children, and the old factory floors are uneven.', 'acc-'],
      ['group', '2025-09', 4, 'Good lunch spots, but prices are higher than the city center.', 'food+ val-'],
      ['couple', '2025-04', 3, 'Not near the metro, a bit of a trek.', 'trn-']
    ],
    'lis-design': [
      ['solo', '2026-08', 5, 'Calm, leafy and beautiful shops. The garden café was the best hour of my trip.', 'atm+ noi+ food+'],
      ['couple', '2026-03', 4, 'Hilly walk from the nearest metro, but lovely once there. Prices in the shops are high.', 'trn- val-'],
      ['family', '2025-10', 3, 'Beautiful, but hills and not much for kids.', 'acc- atm-'],
      ['group', '2025-05', 4, 'We browsed for hours, the staff were never pushy.', 'svc+']
    ],
    'lis-viewpoints': [
      ['solo', '2026-09', 4, 'Tram 28 is packed and slow, but the miradouros at golden hour are free and wonderful. Pickpockets operate on the tram, so watch your pockets.', 'atm+ val+ saf- trn-'],
      ['couple', '2026-05', 5, 'We skipped the tram queue, walked up and the sunset view was the best moment of the trip.', 'atm+ val+'],
      ['family', '2026-01', 3, 'The tram is crowded and standing room only. Viewpoint stairs, not stroller friendly.', 'acc- noi-'],
      ['group', '2025-08', 4, 'Beautiful, but you share the view with a hundred people.', 'atm+ noi-'],
      ['solo', '2025-04', 5, 'Felt safe in the evening because there were lots of people about.', 'saf+']
    ],
    'lis-fado': [
      ['couple', '2026-10', 5, 'Absolutely worth it: tiny room, the guitarra, and everyone silent when the singer started. Dinner was fine rather than great.', 'atm+ food-'],
      ['solo', '2026-07', 4, 'A small venue where tables are shared, so I ended up chatting with a couple from Porto. Book ahead, it sells out.', 'atm+ svc-'],
      ['group', '2026-03', 3, 'Beautiful music but pricey: the set menu is the only option and drinks were expensive.', 'val- atm+'],
      ['family', '2025-09', 2, 'Late and quiet, not a place for children, and the stairs to the room are steep.', 'acc- atm-'],
      ['couple', '2025-05', 5, 'Heard fado drifting through Alfama after, magical. A cab back was easy.', 'atm+ trn+']
    ],
    'lis-nights': [
      ['solo', '2026-09', 5, 'Easy to meet people: bars are packed shoulder to shoulder, people talk to you. I stuck to busy streets and felt fine.', 'atm+ saf+'],
      ['group', '2026-06', 5, 'Best nights of our trip, and the drinks are cheap. Bring ID, and watch for street sellers.', 'atm+ val+ saf-'],
      ['couple', '2026-02', 3, 'Fun, but loud and crowded. If you want a quiet drink, go earlier.', 'noi- atm+'],
      ['solo', '2025-08', 2, 'Had my phone lifted in the crush. Stay alert after midnight.', 'saf-'],
      ['family', '2025-05', 1, 'Not for children at all.', 'atm-']
    ],
    'lis-marvila': [
      ['solo', '2026-09', 4, 'Strange and wonderful: a brewery, galleries, no tourists. It is far from the metro, so plan the return trip.', 'atm+ trn-'],
      ['couple', '2026-05', 4, 'Great beer and good food in a converted warehouse. Quiet streets in daylight, empty at night.', 'food+ atm+ saf-'],
      ['group', '2025-10', 4, 'Cheap and relaxed, and easy to chat to locals.', 'val+ atm+'],
      ['family', '2025-04', 2, 'Little to do and few things open on a weekday.', 'svc-']
    ],
    'lis-estrela': [
      ['solo', '2026-10', 5, 'The most peaceful afternoon of my trip: a bench, a book and a coffee. Felt safe and local.', 'noi+ saf+ atm+'],
      ['family', '2026-06', 5, 'A playground, a pond and ducks. Shaded and flat paths made it easy with a pram.', 'fac+ acc+'],
      ['couple', '2026-03', 4, 'Slow and lovely. Café prices are a little high.', 'atm+ val-'],
      ['group', '2025-08', 4, 'Free, lovely and quiet.', 'val+ noi+']
    ],
    'lis-foodwalk': [
      ['solo', '2026-10', 5, 'A small group of eight and the guide made sure everyone talked. The best way to meet people on my first day.', 'atm+ svc+'],
      ['couple', '2026-06', 5, 'We tasted nine things in four hours and learned the history. Easily worth the price.', 'food+ val+'],
      ['family', '2026-02', 3, 'A lot of walking on steep streets for a child. We left early.', 'acc-'],
      ['group', '2025-09', 4, 'Good food. A couple of stops were more tourist than local.', 'food+ atm-'],
      ['solo', '2025-04', 4, 'Dietary needs were handled well and the guide was thoughtful.', 'svc+']
    ],
    'lis-sail': [
      ['couple', '2026-09', 5, 'Sailing under the 25 de Abril bridge at sunset with a glass of wine was the romantic highlight of the week.', 'atm+ food+'],
      ['solo', '2026-06', 4, 'Small group so I chatted with others. The boat leaves from the marina, a walk from the station.', 'atm+ trn-'],
      ['group', '2025-10', 3, 'Pricey and cancelled once because of wind, with a refund offered.', 'val- svc+'],
      ['family', '2025-07', 3, 'Children enjoyed it, but no real shade and life jackets are a squeeze.', 'fac-']
    ],
    'lis-cascais': [
      ['couple', '2026-08', 4, 'The train from Cais do Sodré is easy and the seafront is lovely. Crowded in August.', 'trn+ atm+ noi-'],
      ['family', '2026-07', 4, 'Gentle beach, good fish lunch and step-free promenade.', 'acc+ food+'],
      ['solo', '2025-09', 5, 'Peaceful off season. I swam, ate grilled fish and felt very comfortable alone.', 'noi+ saf+ food+'],
      ['group', '2025-06', 3, 'Expensive restaurants on the front. Walk back a street to save.', 'val-']
    ],
    'lis-caparica': [
      ['group', '2026-08', 5, 'Endless beach, beach bars and surf. The ferry across the river is part of the fun.', 'atm+ trn+'],
      ['solo', '2026-06', 4, 'Easy to meet people at the surf school. The bus from the ferry is slow.', 'atm+ trn-'],
      ['couple', '2025-09', 4, 'Quiet and wide off season.', 'noi+'],
      ['family', '2025-07', 3, 'Strong currents, so keep to the lifeguarded areas. Bus journeys were long with kids.', 'saf- trn-']
    ],
    'lis-sintra': [
      ['couple', '2026-10', 5, 'Pena Palace is a fairy tale. Go at opening and book the ticket online or the queue is brutal.', 'atm+ svc-'],
      ['family', '2026-05', 3, 'Steep climbs and crowds; the shuttle buses were packed, and tickets add up.', 'acc- val- noi-'],
      ['solo', '2026-02', 4, 'Quiet in winter and misty. Easy train from Rossio.', 'noi+ trn+'],
      ['group', '2025-08', 3, 'Wonderful, but August is chaos, and the bus queue took an hour.', 'noi- trn-'],
      ['couple', '2025-04', 4, 'Take comfortable shoes, there is more walking than you expect.', 'acc-']
    ],
    'lis-arrabida': [
      ['solo', '2026-09', 5, 'The guided hike was small and easygoing and the swim afterward was perfect. Clear bays, hardly any people.', 'atm+ noi+ svc+'],
      ['group', '2026-06', 4, 'Beautiful but you need a car or a tour, since public transport is almost non-existent.', 'atm+ trn-'],
      ['couple', '2025-07', 4, 'Steep path down to the bay, so wear shoes with grip.', 'acc-']
    ],
    /* ---------- Oaxaca ---------- */
    'oax-santodomingo': [
      ['couple', '2026-10', 5, 'The gilded church interior is breathtaking. The museum next door tells the region’s history well.', 'atm+ fac+'],
      ['solo', '2026-06', 4, 'Easy to walk to from the zócalo. Museum labels are mostly in Spanish, with an audio guide in English for a fee.', 'loc+ fac- val-'],
      ['family', '2026-02', 4, 'The gardens behind are great for children.', 'fac+'],
      ['group', '2025-09', 3, 'Crowds in the afternoon. Go at opening.', 'noi-']
    ],
    'oax-markets': [
      ['solo', '2026-10', 5, 'Smoky, loud and delicious. I ate at a stall with locals and paid little. Watch your bag in the crowd.', 'food+ val+ atm+ saf-'],
      ['couple', '2026-07', 4, 'The chocolate and mole stalls are unbelievable. The meat hall smoke is not for everyone.', 'food+ atm-'],
      ['family', '2026-03', 3, 'Crowded and hard with a stroller, and the smoke bothered my child.', 'acc- noi-'],
      ['group', '2025-10', 5, 'Best food of the trip. Go before 2pm, stalls close.', 'food+ svc-']
    ],
    'oax-mezcal': [
      ['couple', '2026-09', 5, 'The host explained agave, smoke and how to taste. Small producers and nothing pushy.', 'svc+ atm+'],
      ['solo', '2026-05', 4, 'Good value for the number of pours, easy to fall into conversation with others.', 'val+ atm+'],
      ['group', '2025-11', 4, 'Fun, but a few bottles are expensive and the shop at the end nudges you to buy.', 'val-'],
      ['family', '2025-06', 2, 'An adults-only experience.', 'atm-']
    ],
    'oax-jalatlaco': [
      ['solo', '2026-10', 5, 'Quiet streets, painted walls, galleries and good coffee. I felt very comfortable walking alone.', 'noi+ saf+ atm+'],
      ['couple', '2026-05', 4, 'Charming, and nearly empty on a weekday morning. Uneven pavements.', 'atm+ acc-'],
      ['family', '2025-12', 3, 'Pretty, but little for children, and few places to sit.', 'atm- fac-'],
      ['group', '2025-04', 4, 'Print studios and a great bakery.', 'food+']
    ],
    'oax-cooking': [
      ['couple', '2026-09', 5, 'Market visit with the cook, then mole from scratch. We ate our own lunch and learned a lot.', 'food+ svc+'],
      ['solo', '2026-06', 5, 'A small class where everyone helped each other. Great for meeting people.', 'atm+ svc+'],
      ['family', '2026-01', 3, 'Four hours is long for children, and the kitchen was hot.', 'fac-'],
      ['group', '2025-10', 4, 'Price is high for Oaxaca but lunch is included.', 'val- food+']
    ],
    'oax-monte': [
      ['couple', '2026-10', 5, 'At opening it was nearly empty and the light on the plazas was perfect. Bring a hat, there is no shade.', 'atm+ noi+ fac-'],
      ['family', '2026-04', 3, 'Many steps, hot, and the site is long for little legs. The road takes time too.', 'acc- trn-'],
      ['solo', '2025-11', 4, 'The collective transport from town was easy and cheap. A guide at the gate is worth it.', 'trn+ val+ svc+'],
      ['group', '2025-07', 3, 'Crowded and hot by late morning.', 'noi-']
    ],
    'oax-teotitlan': [
      ['couple', '2026-09', 5, 'We watched natural dyes being made and had lunch at a family’s home. We bought a rug, and it felt fair.', 'atm+ food+ val+'],
      ['solo', '2026-03', 4, 'Easy shared taxi. Some workshops pushed hard to sell.', 'trn+ svc-'],
      ['group', '2025-08', 4, 'Lovely, but the best workshops are not on the main road.', 'atm+']
    ],
    'oax-hierve': [
      ['group', '2026-10', 5, 'The cliffs and mineral pools were stunning. It is a long drive, with a rough road for the last stretch.', 'atm+ trn-'],
      ['solo', '2026-06', 4, 'Cheap to enter, with sellers at the entrance. Go early to avoid crowds.', 'val+ noi-'],
      ['family', '2026-02', 3, 'Slippery rocks and steep paths made it tense with children.', 'saf- acc-'],
      ['couple', '2025-09', 4, 'Beautiful, though the swim spots get crowded by noon.', 'atm+ noi-']
    ]
  };
  /* the product shows none of this: invented data exists only for the developer test pages */
  if (DNA.config && DNA.config.demoData === false) { PROPS.length = 0; Object.keys(R).forEach(k => delete R[k]); }
  DNA.reviewData = { AS_OF, PROPS, R, provenance: { type: 'demonstration', note: 'Invented properties and reviews written for this prototype. Not real guests, not real hotels, not live.' } };
})();
