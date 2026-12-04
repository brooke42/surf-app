// Spot settings. Tune these as real surf reports come in.
// lat/lon: model point just offshore. beach: the beach itself (wind, directions).
// facing: compass direction the beach faces (degrees). minDir: smallest share of swell
// that still reaches the beach when it comes from a poor angle (wrap, refraction).
// zones[].short: one-letter label in lists. zones[].k: multiplier from estimated open-coast surf to what breaks there.
// tide: NOAA station id. tideBest: tide range in feet (MLLW) that works best.
// drive: rough minutes from San Francisco.
window.SPOTS = [
  {id:'linda', name:'Linda Mar', area:'Pacifica', drive:25, lat:37.60, lon:-122.53, beach:[37.5945,-122.5045],
   facing:285, minDir:0.3, tide:'9414275', tideBest:[2,5], brk:'Beach',
   boards:['long','mid','short'], skills:['beg','int','adv'],
   zones:[{name:'North end',short:'N',k:0.62},{name:'South end',short:'S',k:0.44}], tuned:true,
   note:'Crescent beach. The south end is sheltered by Pedro Point and runs smaller.'},
  {id:'ob', name:'Ocean Beach', area:'San Francisco', drive:15, lat:37.76, lon:-122.53, beach:[37.7594,-122.5107],
   facing:265, minDir:0.3, tide:'9414275', tideBest:[1,4], brk:'Beach',
   boards:['mid','short'], skills:['adv'],
   // Ocean Beach calibrated Dec 4 2026 ~11:40 am from a surfer report: north 8–12 ft, central/south 10–15 ft,
   // on the same swell that put Linda Mar north at 6–8 ft.
   zones:[{name:'North (Kelly\'s Cove to Fulton)',short:'N',k:1.0},{name:'Central (Judah to Noriega)',short:'C',k:1.2},{name:'South (Sloat)',short:'S',k:1.25}], tuned:true,
   note:'Powerful beach break with strong currents and long paddles. Kelly\'s Cove at the north end usually runs smaller; Sloat at the south end usually runs bigger. For experienced surfers.'},
  {id:'bolinas', name:'Bolinas', area:'Marin', drive:70, lat:37.88, lon:-122.69, beach:[37.9035,-122.6845],
   facing:200, minDir:0.25, tide:'9415020', tideBest:[2,5], brk:'Beach',
   boards:['long','mid'], skills:['beg','int'],
   zones:[{name:'Bolinas',k:0.9}], tuned:false,
   note:'Faces south, so it stays small and clean when big northwest swell and north wind hit the open coast.'},
  {id:'salmon', name:'Salmon Creek', area:'Sonoma Coast', drive:90, lat:38.35, lon:-123.10, beach:[38.3527,-123.0670],
   facing:260, minDir:0.3, tide:'9415020', tideBest:[2,5], brk:'Beach',
   boards:['mid','short'], skills:['int','adv'],
   zones:[{name:'Salmon Creek',k:0.6}], tuned:false,
   note:'Open beach that picks up more swell than spots to the south. Shifty peaks.'},
  {id:'cowells', name:"Cowell's", area:'Santa Cruz', drive:95, lat:36.93, lon:-122.03, beach:[36.9620,-122.0240],
   facing:200, minDir:0.3, tide:'9413745', tideBest:[2,5], brk:'Point',
   boards:['long','mid'], skills:['beg','int'],
   zones:[{name:"Cowell's",k:0.9}], tuned:false,
   note:'Slow, peeling point waves in the lee of Steamer Lane. A classic longboard wave.'},
  {id:'steamer', name:'Steamer Lane', area:'Santa Cruz', drive:95, lat:36.93, lon:-122.03, beach:[36.9515,-122.0262],
   facing:225, minDir:0.4, tide:'9413745', tideBest:[1,4], brk:'Point',
   boards:['mid','short'], skills:['adv'],
   zones:[{name:'Steamer Lane',k:1.2}], tuned:false,
   note:'Powerful point waves over rock, with a crowded lineup. For experienced surfers.'}
];

// Seasonal trip guide. Approximate, from general surf knowledge (not computed yet).
window.TRIPS = [
  {name:'Santa Cruz', where:'California, USA', water:'cold', temp:'13°C / 55°F', brk:['Point','Reef'], region:'americas', season:'Best Oct–Mar', size:'3–6 ft', note:'Northwest swells and offshore mornings. Bring a 4/3 wetsuit.'},
  {name:'Scorpion Bay', where:'Baja California Sur, Mexico', water:'warm', temp:'24°C / 75°F', brk:['Point'], region:'americas', season:'Best Jun–Sep', size:'2–5 ft', note:'Long right-hand points that light up on south swells.'},
  {name:'Nicoya Peninsula', where:'Costa Rica', water:'warm', temp:'28°C / 82°F', brk:['Beach','Point'], region:'americas', season:'Year-round', size:'2–4 ft', note:'Warm, friendly beach breaks with a few points nearby.'},
  {name:'Bukit Peninsula', where:'Bali, Indonesia', water:'warm', temp:'27°C / 81°F', brk:['Reef'], region:'asia', season:'Best Apr–Oct', size:'4–8 ft', note:'Dry season brings steady swell and offshore trade winds.'},
  {name:'Ericeira', where:'Portugal', water:'cold', temp:'16°C / 61°F', brk:['Reef','Point','Beach'], region:'europe', season:'Best Sep–Nov', size:'3–8 ft', note:'Autumn Atlantic swells with lighter winds.'},
  {name:'Raglan', where:'New Zealand', water:'cold', temp:'15°C / 59°F', brk:['Point'], region:'asia', season:'Best Mar–Aug', size:'3–6 ft', note:'Long left-hand point waves on southwest swells.'}
];
