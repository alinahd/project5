/* INTEGRATION INTERFACES: where live services plug in during a trip. Nothing here is simulated.
   Each service is a slot that stays empty until a real provider is assigned, and the product says "not connected" while it is empty.
   Nothing in the product shows an alert, a forecast, a delay or an opening time as live unless it came through one of these slots.

     DNA.live.providers.weather(place, date)          -> Promise<{ source, asOf, hours:[{h, rain:0..1, tempC}], summary }>
     DNA.live.providers.transit(from, to, atMin)       -> Promise<{ source, asOf, min:[lo,hi], delays:[{line, minutes}] }>
     DNA.live.providers.hours(experienceId, date)      -> Promise<{ source, asOf, open:'HH:MM', close:'HH:MM', closed:boolean }>
     DNA.live.providers.availability(experienceId, d)  -> Promise<{ source, asOf, slots:[{ start, left }] }>
     DNA.live.providers.bookings(tripId)               -> Promise<[{ id, ref, start, source, verified:true }]>
     DNA.live.providers.reason(context, request)       -> Promise<{ actions:[...] }>   a model's reply, checked by DNA.planner.fromProvider
   The device's position is the one service that is real today, through the browser, and only after the traveler agrees. */
(function () {
  const providers = { weather: null, transit: null, hours: null, availability: null, bookings: null, reason: null };
  const NAMES = { weather: 'Weather', transit: 'Transit delays', hours: 'Opening hours', availability: 'Availability', bookings: 'Booking sync', reason: 'AI reasoning' };
  const status = k => providers[k] ? { connected: true, label: NAMES[k] + ' is connected' } : { connected: false, label: NAMES[k] + ' is not connected' };
  /* the device position: asked for only when the traveler chooses it; the answer is never stored beyond this session's last fix */
  let fix = null;
  function locate() {
    return new Promise(res => {
      if (!('geolocation' in navigator)) return res({ ok: false, reason: 'unsupported' });
      navigator.geolocation.getCurrentPosition(p => { fix = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0), at: Date.now() }; res({ ok: true, fix }); },
        e => res({ ok: false, reason: e && e.code === 1 ? 'denied' : e && e.code === 3 ? 'timeout' : 'unavailable' }), { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
    });
  }
  DNA.live = { providers, status, locate, lastFix: () => fix, clearFix() { fix = null; }, online: () => navigator.onLine !== false, NAMES };
})();
