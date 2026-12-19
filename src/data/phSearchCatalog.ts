// ============================================================================
// Philippines-focused search catalog for the Dialect Map.
// Client-side, zero API keys. Each entry carries WGS-84 coords plus the
// province name used by philippineCentroids.json / dialect stats so results
// can pan the map and open the matching region detail card.
// ============================================================================

export type PhSearchKind =
  | 'place' // city / municipality / province
  | 'region'
  | 'landmark' // malls, churches, terminals, ports, airports
  | 'alias' // colloquial/local names (Bajada, Divisoria...)
  | 'msme' // sari-sari store, carinderia, vulcanizing...
  | 'gov' // LTO, DFA, PSA, SSS, Pag-IBIG, PhilHealth...
  | 'dialect' // language/dialect/slang queries
  | 'food' // delicacies -> origin region
  | 'festival'
  | 'transit' // commute routes / terminals / airports
  | 'emergency'; // hospitals, police, fire, utility

export interface PhSearchEntry {
  id: string;
  name: string;
  kind: PhSearchKind;
  lat: number;
  lng: number;
  /** Province name as it appears in philippineCentroids.json (for stats). */
  province?: string;
  /** Extra match terms: aliases, slang, alternate spellings. */
  keywords?: string[];
  /** Dialect id to highlight when the result is dialect/food-related. */
  dialectId?: string;
  /** Short subtitle shown in the result row. */
  hint?: string;
}

const e = (
  id: string,
  name: string,
  kind: PhSearchKind,
  lat: number,
  lng: number,
  province: string | undefined,
  keywords: string[] = [],
  extra?: Partial<PhSearchEntry>
): PhSearchEntry => ({ id, name, kind, lat, lng, province, keywords, ...extra });

export const PH_SEARCH_CATALOG: PhSearchEntry[] = [
  // ---- Major cities / places ----------------------------------------------
  e('manila', 'Manila', 'place', 14.5995, 120.9842, 'Metro Manila', ['capital', ' Maynila']),
  e('quezon-city', 'Quezon City', 'place', 14.676, 121.0437, 'Metro Manila', ['QC', 'Kwidam']),
  e('makati', 'Makati', 'place', 14.5547, 121.0244, 'Metro Manila', ['Ayala', 'Poblacion']),
  e('taguig', 'Taguig', 'place', 14.5176, 121.0509, 'Metro Manila', [
    'BGC',
    'Fort Bonifacio',
    'Market Market',
  ]),
  e('pasig', 'Pasig', 'place', 14.5764, 121.0851, 'Metro Manila', ['Ortigas', 'Santolan']),
  e('muntinlupa', 'Muntinlupa', 'place', 14.4088, 121.0458, 'Metro Manila', ['Alabang', 'Molino']),
  e('cavite', 'Cavite City', 'place', 14.4808, 120.9089, 'Cavite', ['Kawit', 'Bacoor nearby']),
  e('laguna', 'Santa Rosa', 'place', 14.2779, 121.1125, 'Laguna', [
    'Calamba',
    'Los Banos',
    'San Pedro',
  ]),
  e('batangas', 'Batangas City', 'place', 13.7565, 121.0586, 'Batangas', [
    'Lipa',
    'Tanauan',
    'Nasugbu',
  ]),
  e('naga', 'Naga City', 'place', 13.6194, 123.1944, 'Camarines Sur', ['Bicol', 'Partida']),
  e('legazpi', 'Legazpi City', 'place', 13.1399, 123.7295, 'Albay', ['Mayon', 'Daraga', 'Tabaco']),
  e('davao', 'Davao City', 'place', 7.0705, 125.6128, 'Davao del Sur', [
    'Davao',
    'DVO',
    'Toril',
    'Buhangin',
  ]),
  e('davao-del-sur', 'Davao del Sur', 'place', 6.35, 125.6, 'Davao del Sur', [
    'Digos',
    'Matti',
    'Hagonoy',
  ]),
  e('cebu', 'Cebu City', 'place', 10.3157, 123.8854, 'Cebu', ['Lahug', 'Fuente Osmeña', 'Mandaue']),
  e('mandaue', 'Mandaue City', 'place', 10.344, 123.943, 'Cebu', ['Lapu-Lapu nearby', 'Mactan']),
  e('lapu-lapu', 'Lapu-Lapu City', 'place', 10.3075, 123.9783, 'Cebu', [
    'Mactan',
    'shrine',
    'santo niño',
  ]),
  e('iloilo', 'Iloilo City', 'place', 10.7202, 122.5621, 'Iloilo', ['Jaro', 'Molo', 'Arevalo']),
  e('bacolod', 'Bacolod City', 'place', 10.6775, 122.9509, 'Negros Occidental', [
    'sugar capital',
    'La Carlota',
  ]),
  e('tacloban', 'Tacloban City', 'place', 11.2411, 125.0037, 'Leyte', ['Samar nearby', 'Ormoc']),
  e('butuan', 'Butuan City', 'place', 8.9481, 125.5436, 'Agusan del Norte', ['AMP', 'Agusan']),
  e('zamboanga', 'Zamboanga City', 'place', 6.9214, 122.0794, 'Zamboanga del Sur', [
    'bazaar',
    'Fort Pilar',
    'Lamitan',
  ]),
  e('general-santos', 'General Santos City', 'place', 6.1164, 124.2343, 'South Cotabato', [
    'GenSan',
    'Koronadal nearby',
    'Polomolok',
  ]),
  e('cotabato', 'Cotabato City', 'place', 7.2155, 124.2515, 'Maguindanao', [
    'Awang',
    'Sultan Kudarat nearby',
  ]),
  e('pagadian', 'Pagadian City', 'place', 8.5158, 124.4175, 'Zamboanga del Sur', [
    'Naga Zamboanga',
    'Dumingag',
  ]),
  e('dipolog', 'Dipolog City', 'place', 8.3827, 123.3559, 'Zamboanga del Norte', [
    'Rizal',
    'Polanco',
  ]),
  e('roxas', 'Roxas City', 'place', 11.5537, 123.0759, 'Capiz', ['Panay', 'Kalibo nearby']),
  e('kalibo', 'Kalibo', 'place', 11.7067, 122.3656, 'Aklan', ['Boracay gateway', 'Malay nearby']),
  e('boracay', 'Boracay Island', 'place', 11.9674, 121.9244, 'Aklan', [
    'white sand',
    'Malay',
    'puka beach',
  ]),
  e('laoag', 'Laoag', 'place', 18.1972, 120.5963, 'Ilocos Norte', ['Ilocos', 'Paoay nearby']),
  e('vigan', 'Vigan City', 'place', 17.5754, 120.3863, 'Ilocos Sur', [
    'UNESCO',
    'empanada',
    'Burgos',
  ]),
  e('bangued', 'Bangued', 'place', 17.0058, 120.6498, 'Abra', ['Banaue gateway']),
  e('banaue', 'Banaue', 'place', 16.9097, 120.8947, 'Ifugao', ['rice terraces', 'Batad']),
  e('bontoc', 'Bontoc', 'place', 16.9758, 120.5994, 'Mountain Province', ['Sagada nearby']),
  e('sagada', 'Sagada', 'place', 17.0833, 120.75, 'Mountain Province', [
    'Buddha statues',
    'Sumaguing',
  ]),
  e('tuguegarao', 'Tuguegarao', 'place', 17.6108, 121.7267, 'Cagayan', ['Cagayan Valley']),
  e('isabela', 'Ilagan', 'place', 17.5207, 121.8935, 'Isabela', ['Santiago City', 'Cabagan']),
  e('santiago-isabela', 'Santiago City', 'place', 16.981, 121.535, 'Isabela', [
    'Ilocos Sur border',
  ]),
  e('aurora', 'Baler', 'place', 15.75, 121.56, 'Aurora', ['surfing capital', 'Ditacanan']),
  e('naga-camarines', 'Naga', 'place', 13.6194, 123.1944, 'Camarines Sur', ['Bicol hub']),
  e('legazpi-albay', 'Legazpi', 'place', 13.1399, 123.7295, 'Albay', ['Mayon view']),
  e('masbate', 'Masbate City', 'place', 12.3674, 123.6158, 'Masbate', ['Ticao', 'Cataingan']),
  e('catanduanes', 'Virac', 'place', 13.5789, 124.399, 'Catanduanes', ['surfing', 'Bato']),
  e('palawan', 'Puerto Princesa', 'place', 9.7487, 118.7382, 'Palawan', [
    'Underground River',
    'Honda Bay',
  ]),
  e('coron', 'Coron', 'place', 11.9983, 120.2042, 'Palawan', ['kayangan lake', 'island hopping']),
  e('el-nido', 'El Nido', 'place', 11.3053, 120.4307, 'Palawan', ['lagoon', 'island hopping']),
  e('puerto-princesa-puerto', 'Puerto Princesa Port', 'transit', 9.7395, 118.7404, 'Palawan', [
    'PP',
    'ferry port',
  ]),

  // ---- Metro Manila landmarks / transit / aliases --------------------------
  e(
    'sm-mall-of-asia',
    'SM Mall of Asia',
    'landmark',
    14.5358,
    120.9822,
    'Pasay',
    ['MOA', 'Baywalk', 'SMX', 'Pasay'],
    { hint: 'Pasay · Bay Area' }
  ),
  e(
    'divisoria',
    'Divisoria',
    'alias',
    14.5995,
    120.969,
    'Metro Manila',
    ['Bajada', 'vendors', 'Ukay-ukay', '168'],
    { hint: 'Binondo · cheap finds' }
  ),
  e(
    'bajada',
    'Bajada',
    'alias',
    14.5947,
    120.9736,
    'Metro Manila',
    ['Divisoria', 'Escolta', 'Carriedo'],
    { hint: 'Alias of Divisoria' }
  ),
  e(
    'intramuros',
    'Intramuros',
    'landmark',
    14.5896,
    120.975,
    'Manila',
    ['walled city', 'Fort Santiago', 'cathedral'],
    { hint: 'Historic walled city' }
  ),
  e('fort-santiago', 'Fort Santiago', 'landmark', 14.5948, 120.9745, 'Manila', [
    'Intramuros',
    'Rizal shrine',
    'dungeon',
  ]),
  e('san-agustin', 'San Agustin Church', 'landmark', 14.5905, 120.9783, 'Manila', [
    'Intramuros',
    'oldest stone church',
    'UNESCO',
  ]),
  e('bgy-eros', 'Eros Center / Plaza Cervantes', 'landmark', 14.5838, 120.9762, 'Manila', [
    'Luneta',
    'Rizal Park',
    'KG',
  ]),
  e('luneta', 'Luneta / Rizal Park', 'landmark', 14.5797, 120.9763, 'Manila', [
    'Rizal monument',
    'picnic',
    'executive',
  ]),
  e(
    'naia',
    'NAIA Terminal 3',
    'transit',
    14.5086,
    121.0194,
    'Pasay',
    ['airport', 'Ninoy Aquino', 'plane', 'flight'],
    { hint: 'Main airport terminal' }
  ),
  e('naia-t1', 'NAIA Terminal 1', 'transit', 14.5103, 121.0242, 'Pasay', [
    'airport',
    'Cebu Pacific',
    'flight',
  ]),
  e('naia-t2', 'NAIA Terminal 2', 'transit', 14.5079, 121.0182, 'Pasay', [
    'airport',
    'PAL',
    'prayer room',
    'flight',
  ]),
  e(
    'pitx',
    'PITX',
    'transit',
    14.5137,
    120.9794,
    'Parañaque',
    ['bus terminal', 'northbound', 'provincial', 'ALPS'],
    { hint: 'Provincial bus terminal' }
  ),
  e(
    'harbor-square',
    'Harbor Square / SM North EDSA',
    'landmark',
    14.6488,
    121.0386,
    'Quezon City',
    ['North EDSA', 'SM North', 'trinoma nearby']
  ),
  e('sm-mall-of-asia-2', 'SM Megamall', 'landmark', 14.5764, 121.0564, 'Pasig', [
    'Ortigas',
    'Megamall',
    'Capitol Commons nearby',
  ]),
  e('ayala-makati', 'Ayala Center Makati', 'landmark', 14.5546, 121.0242, 'Makati', [
    'Greenbelt',
    'Glorietta',
    'Power Plant',
    'Paseo',
  ]),
  e('bgy-poblacion', 'Poblacion Makati', 'alias', 14.5503, 121.0252, 'Makati', [
    'food street',
    'izakaya',
    'nightlife',
    'watering hole',
  ]),
  e('bonifacio-global', 'Bonifacio Global City', 'landmark', 14.5549, 121.0503, 'Taguig', [
    'BGC',
    'High Street',
    'Serendra',
    'Market Market',
    'Friday market',
  ]),
  e('market-market', 'Market Market', 'landmark', 14.5206, 121.0516, 'Taguig', [
    'BGC',
    'groceries',
    'mall',
  ]),
  e('alabang', 'Alabang', 'alias', 14.4123, 121.0414, 'Muntinlupa', [
    'SLEX',
    'Filinvest',
    'commuter',
    'southbound',
  ]),
  e('marikina', 'Marikina', 'place', 14.6508, 121.0772, 'Metro Manila', [
    'Riverbanks',
    'santolan',
    'footbridge',
  ]),
  e(
    'quezon-av',
    'Quezon Avenue',
    'transit',
    14.676,
    121.0437,
    'Quezon City',
    ['UV Express', 'bus', 'commuter', 'EDSA'],
    { hint: 'Major commuter corridor' }
  ),
  e(
    'edsa',
    'EDSA',
    'transit',
    14.58,
    121.0,
    'Metro Manila',
    ['commuter', 'bus', 'traffic', 'buses', 'ayala'],
    { hint: 'Main thoroughfare' }
  ),
  e('c-5', 'C-5 / C5', 'transit', 14.6, 121.05, 'Metro Manila', [
    'skyway',
    'commuter',
    'bypass',
    'circumferential',
  ]),

  // ---- Cebu / Visayas landmarks ---------------------------------------------
  e('sm-sea-city', 'SM Seaside Cebu', 'landmark', 10.2942, 123.9088, 'Cebu', [
    'Harbor Center',
    'Marco Polo nearby',
    'IT Park',
  ]),
  e('it-park', 'IT Park Cebu', 'landmark', 10.3325, 123.8969, 'Cebu', [
    'Lapu-Lapu',
    'Ayala Center Cebu',
    'tech park',
  ]),
  e('ayala-center-cebu', 'Ayala Center Cebu', 'landmark', 10.3204, 123.9024, 'Cebu', [
    'Century Plaza',
    'SM City Cebu',
    'Archbishop Recto',
  ]),
  e('mactan-shrine', 'Mactan Shrine', 'landmark', 10.3167, 123.9889, 'Cebu', [
    'Lapu-Lapu',
    'Magellan',
    'cross',
    'santo niño',
  ]),
  e('santo-nino', 'Basilica Minore del Santo Niño', 'landmark', 10.3157, 123.8996, 'Cebu', [
    'Cebu City',
    'Sinulog',
    'religious',
  ]),
  e('colon-street', 'Colon Street', 'landmark', 10.3167, 123.9035, 'Cebu', [
    'oldest street',
    'Carbon',
    'walkable',
    'downtown',
  ]),
  e('carbon-market', 'Carbon Market', 'landmark', 10.3055, 123.8989, 'Cebu', [
    'palengke',
    'wet market',
    'oldest market',
    'dried fish',
  ]),
  e('mabolo', 'Mabolo', 'alias', 10.3019, 123.8943, 'Cebu', ['Cebu', 'downtown', 'colon nearby']),
  e('kabukiran', 'Kabukiran / uptown Cebu', 'alias', 10.335, 123.895, 'Cebu', [
    'Kampus',
    'IT Park',
    'university belt',
  ]),
  e('bojo', 'Bojo / downtown Lapu-Lapu', 'alias', 10.3097, 123.975, 'Cebu', [
    'Mactan',
    'public market',
    'barangay',
  ]),

  // ---- Davao / Mindanao landmarks -------------------------------------------
  e('sm-davao', 'SM Lanang / Matina', 'landmark', 7.0623, 125.6289, 'Davao del Sur', [
    'SM Lanang',
    'Toril',
    'Lanang',
  ]),
  e('aldana', 'Aldana / downtown Davao', 'alias', 7.0756, 125.6128, 'Davao del Sur', [
    'San Pedro',
    'Calle',
    'Roxas',
    'downtown',
    'City Mall',
  ]),
  e('davao-city-mall', 'Davao City Mall', 'landmark', 7.0619, 125.6009, 'Davao del Sur', [
    'Roxas',
    'downtown',
    'theme park',
    'clark',
  ]),
  e('samuel-martins', 'Sammy / SM City Davao', 'landmark', 7.0629, 125.607, 'Davao del Sur', [
    'SM City Davao',
    'Aldana',
    'Elizalde',
  ]),
  e('eureka-mall', 'Eureka Mall', 'landmark', 7.0864, 125.6356, 'Davao del Sur', [
    'Toril',
    'Peralta',
    'matina',
  ]),
  e(
    'damosa',
    'Damosa / Lanang',
    'alias',
    7.0417,
    125.6344,
    'Davao del Sur',
    ['Lanang', 'Toril', 'south'],
    { hint: 'Southern Davao' }
  ),
  e(
    'buhangin',
    'Buhangin',
    'alias',
    7.1378,
    125.6417,
    'Davao del Sur',
    ['Toril', 'north', 'golf'],
    { hint: 'Northern Davao City' }
  ),
  e('panabo', 'Panabo', 'place', 7.3, 125.65, 'Davao del Sur', [
    'coconut',
    'santol',
    'durian region',
  ]),

  // ---- Iloilo / Bacolod / Negros ---------------------------------------------
  e('sm-iloilo', 'SM City Iloilo', 'landmark', 10.6987, 122.5647, 'Iloilo', [
    'Jaro',
    'Madia-as',
    'Robinsons nearby',
  ]),
  e('bgy-molo', 'Molo Iloilo', 'alias', 10.7128, 122.5589, 'Iloilo', [
    'Jaro',
    'nearby',
    'molo river',
  ]),
  e('jaro', 'Jaro Iloilo', 'alias', 10.7194, 122.5486, 'Iloilo', [
    'cathedral',
    'downtown',
    'iloilo river',
  ]),
  e('sm-bacolod', 'SM City Bacolod', 'landmark', 10.6675, 122.9511, 'Negros Occidental', [
    'downtown',
    'singcang',
    'Bailan',
  ]),
  e('bgy-singcang', 'Singcang', 'alias', 10.6647, 122.9564, 'Negros Occidental', [
    'Bacolod',
    'tourist',
    'chicken inasal',
    'market',
  ]),
  e('insular-life', 'Insular Life', 'landmark', 10.6672, 122.9639, 'Negros Occidental', [
    'Bacolod',
    'downtown',
    'statue',
  ]),

  // ---- Baguio / north --------------------------------------------------------
  e('sm-baguio', 'SM City Baguio', 'landmark', 16.4108, 120.5964, 'Benguet', [
    'Session Road',
    'Megamall Baguio',
    'Session',
  ]),
  e('session-road', 'Session Road', 'alias', 16.4147, 120.5964, 'Benguet', [
    'Baguio',
    'walkable',
    'shopping',
    'mall strip',
  ]),
  e('bgy-camp4', 'Camp 4', 'alias', 16.4128, 120.605, 'Benguet', [
    'Baguio',
    'student',
    'nightlife',
    'korean town',
  ]),
  e('burnham-park', 'Burnham Park', 'landmark', 16.4128, 120.5942, 'Benguet', [
    'Baguio',
    'lake',
    'park',
    'ice cream',
    'picnic',
  ]),
  e('la-carreria', 'La Carretera', 'alias', 16.4067, 120.6047, 'Benguet', [
    'Baguio',
    'Korean',
    'food',
    'nightlife',
  ]),

  // ---- Generic MSME / gov / emergency anchors --------------------------------
  e(
    'lto-main',
    'LTO (Land Transportation Office)',
    'gov',
    14.676,
    121.0437,
    'Quezon City',
    ['drivers license', 'registration', 'OR/CR', 'DL', 'vehicle registration'],
    { hint: 'License & registration' }
  ),
  e(
    'dfa',
    'DFA (Department of Foreign Affairs)',
    'gov',
    16.4824,
    120.2937,
    'La Union',
    ['passport', 'visa', 'appointment', 'consular'],
    { hint: 'Passport & visas' }
  ),
  e(
    'psa',
    'PSA (Philippine Statistics Authority)',
    'gov',
    14.5995,
    120.9842,
    'Metro Manila',
    ['civil registry', 'birth certificate', 'marriage cert', 'ID'],
    { hint: 'Civil documents' }
  ),
  e(
    'sss',
    'SSS',
    'gov',
    14.6488,
    121.0386,
    'Quezon City',
    ['social security', 'contribution', 'loan', 'benefits'],
    { hint: 'Social security' }
  ),
  e(
    'pagibig',
    'Pag-IBIG Fund',
    'gov',
    14.6488,
    121.0386,
    'Quezon City',
    ['housing loan', 'MP2', 'contribution', 'HDMF'],
    { hint: 'Housing & savings' }
  ),
  e(
    'philhealth',
    'PhilHealth',
    'gov',
    14.6488,
    121.0386,
    'Quezon City',
    ['health insurance', 'premium', 'member', 'hmo'],
    { hint: 'National health insurance' }
  ),
  e('bir', 'BIR', 'gov', 14.5995, 120.9842, 'Metro Manila', ['tax', 'TIN', 'BIR form', 'efiling'], {
    hint: 'Tax office',
  }),
  e(
    'barangay-hall',
    'Barangay Hall',
    'gov',
    14.5995,
    120.9842,
    'Metro Manila',
    ['captain', 'clearance', 'barangay', 'certificate'],
    { hint: 'Local government' }
  ),
  e(
    'police',
    'Police Station',
    'emergency',
    14.5995,
    120.9842,
    'Metro Manila',
    ['pnp', 'crime', 'emergency', 'help', '911'],
    { hint: 'Emergency: 911' }
  ),
  e(
    'fire',
    'BFP Fire Station',
    'emergency',
    14.5995,
    120.9842,
    'Metro Manila',
    ['fire', 'bfp', 'blaze', 'emergency'],
    { hint: 'Fire emergency' }
  ),
  e(
    'hospital',
    'Hospital / ER',
    'emergency',
    14.5995,
    120.9842,
    'Metro Manila',
    ['emergency', 'doctor', 'clinic', 'er', 'sick'],
    { hint: 'Medical emergency' }
  ),
  e(
    'pharmacy',
    'Pharmacy / Botika',
    'msme',
    14.5995,
    120.9842,
    'Metro Manila',
    ['medicine', 'botika', 'drugstore', 'mercury'],
    { hint: 'Medicines' }
  ),
  e(
    'sari-sari',
    'Sari-Sari Store',
    'msme',
    14.5995,
    120.9842,
    'Metro Manila',
    ['sari', 'convenience', 'snacks', 'cold drinks', 'load', 'rescue'],
    { hint: 'Neighborhood store' }
  ),
  e(
    'carinderia',
    'Carinderia',
    'msme',
    14.5995,
    120.9842,
    'Metro Manila',
    ['eatery', 'cheap food', 'rice', 'lutong bahay', 'turo-turo'],
    { hint: 'Local eatery' }
  ),
  e(
    'palengke',
    'Palengke / Wet Market',
    'msme',
    14.5995,
    120.9842,
    'Metro Manila',
    ['market', 'fresh', 'veggies', 'meat', 'fish', 'wet'],
    { hint: 'Public market' }
  ),
  e(
    'vulcanizing',
    'Vulcanizing Shop',
    'msme',
    14.5995,
    120.9842,
    'Metro Manila',
    ['tires', 'puncture', 'flat', 'spare', 'talyer'],
    { hint: 'Tire repair' }
  ),
  e(
    'lakas',
    'Lakas ng Loob / Self-defense',
    'emergency',
    14.5995,
    120.9842,
    'Metro Manila',
    ['help', 'assistance', 'crisis', 'women', 'child'],
    { hint: 'Crisis support' }
  ),
  e(
    'meralco',
    'Meralco',
    'emergency',
    14.6488,
    121.0386,
    'Quezon City',
    ['electricity', 'power outage', 'bill', 'kuryente'],
    { hint: 'Power company' }
  ),
  e(
    'maynilad',
    'Maynilad / Manila Water',
    'emergency',
    14.6488,
    121.0386,
    'Quezon City',
    ['water', 'waterworks', 'metro manila water', 'supply'],
    { hint: 'Water utility' }
  ),
  e(
    'globe',
    'Globe Telecom',
    'msme',
    14.6488,
    121.0386,
    'Quezon City',
    ['load', 'data', 'wifi', 'internet', 'sim', 'signal'],
    { hint: 'Telecom' }
  ),
  e(
    'smart',
    'Smart Communications',
    'msme',
    14.6488,
    121.0386,
    'Quezon City',
    ['load', 'data', 'wifi', 'internet', 'sim', 'signal'],
    { hint: 'Telecom' }
  ),

  // ---- Dialects / slang -------------------------------------------------------
  e(
    'bisaya',
    'Bisaya / Cebuano',
    'dialect',
    10.3157,
    123.8854,
    'Cebu',
    ['cebuano', 'bisalog', 'hVisayan', 'boholano', 'mindanao bisaya'],
    { dialectId: 'cebuano', hint: 'Visayan dialect' }
  ),
  e(
    'tagalog',
    'Tagalog / Filipino',
    'dialect',
    14.5995,
    120.9842,
    'Metro Manila',
    ['filipino', 'taglish', 'tagalista', 'lumad? no'],
    { dialectId: 'tagalog', hint: 'National language' }
  ),
  e(
    'ilocano',
    'Ilocano',
    'dialect',
    18.1972,
    120.5963,
    'Ilocos Norte',
    ['ilokano', 'iloko', 'northern luzon'],
    { dialectId: 'ilocano', hint: 'Northern Luzon' }
  ),
  e(
    'hiligaynon',
    'Hiligaynon / Ilonggo',
    'dialect',
    10.7202,
    122.5621,
    'Iloilo',
    ['ilonggo', 'ilongo', 'negros island'],
    { dialectId: 'hiligaynon', hint: 'Western Visayas' }
  ),
  e(
    'bicolano',
    'Bicolano / Bikol',
    'dialect',
    13.1399,
    123.7295,
    'Albay',
    ['bikol', 'bicol', 'bicolano'],
    { dialectId: 'bicolano', hint: 'Bicol Region' }
  ),
  e(
    'waray',
    'Waray',
    'dialect',
    11.2411,
    125.0037,
    'Leyte',
    ['winaray', 'samar', 'leyte', 'eastern visayas'],
    { dialectId: 'waray', hint: 'Eastern Visayas' }
  ),
  e(
    'kapampangan',
    'Kapampangan / Pampango',
    'dialect',
    15.1829,
    120.5865,
    'Pampanga',
    ['pampango', 'kapampangan', 'central luzon'],
    { dialectId: 'kapampangan', hint: 'Central Luzon' }
  ),
  e(
    'pangasinan',
    'Pangasinan',
    'dialect',
    16.0414,
    120.3158,
    'Pangasinan',
    ['pangasinense', 'pangasinense', 'central luzon'],
    { dialectId: 'pangasinan', hint: 'Central Luzon' }
  ),
  e(
    'taglish',
    'Taglish',
    'dialect',
    14.5995,
    120.9842,
    'Metro Manila',
    ['tagalog english', 'bisaya english mix', 'code switch'],
    { dialectId: 'tagalog', hint: 'Tagalog-English mix' }
  ),
  e(
    'bislish',
    'Bislish',
    'dialect',
    10.3157,
    123.8854,
    'Cebu',
    ['bisaya english', 'cebuano english mix', 'code switch visaya'],
    { dialectId: 'cebuano', hint: 'Bisaya-English mix' }
  ),
  e(
    'english',
    'English',
    'dialect',
    14.5995,
    120.9842,
    'Metro Manila',
    ['ingles', 'english language', 'american', 'british'],
    { dialectId: 'english', hint: 'International' }
  ),

  // ---- Delicacies / food ------------------------------------------------------
  e(
    'lechon',
    'Lechon',
    'food',
    10.3157,
    123.8854,
    'Cebu',
    ['roast pig', 'cebu lechon', 'licca', 'pig'],
    { dialectId: 'cebuano', hint: 'Cebu · Lechon capital' }
  ),
  e(
    'durian',
    'Durian',
    'food',
    7.0705,
    125.6128,
    'Davao del Sur',
    ['fruit', 'smelly fruit', 'davao', 'buko pie'],
    { dialectId: 'cebuano', hint: 'Davao · durian capital' }
  ),
  e(
    'buko-pie',
    'Buko Pie',
    'food',
    7.0705,
    125.6128,
    'Davao del Sur',
    ['coconut pie', 'davao', 'calamansi'],
    { dialectId: 'cebuano', hint: 'Davao delicacy' }
  ),
  e(
    'chicken-inasal',
    'Chicken Inasal',
    'food',
    10.6675,
    122.9511,
    'Negros Occidental',
    ['inasal', 'bacolod', 'chicken', 'pinatubo'],
    { dialectId: 'hiligaynon', hint: 'Bacolod · BBQ chicken' }
  ),
  e(
    'kare-kare',
    'Kare-Kare',
    'food',
    14.5995,
    120.9842,
    'Metro Manila',
    ['peanut stew', 'offal', 'oxtail', 'filipino food'],
    { dialectId: 'tagalog', hint: 'Filipino classic' }
  ),
  e(
    'sinigang',
    'Sinigang',
    'food',
    14.5995,
    120.9842,
    'Metro Manila',
    ['sour soup', 'tamarind', 'gabi', 'filipino soup'],
    { dialectId: 'tagalog', hint: 'Filipino sour soup' }
  ),
  e(
    'halo-halo',
    'Halo-Halo',
    'food',
    14.5995,
    120.9842,
    'Metro Manila',
    ['dessert', 'shaved ice', 'ube', 'sweet'],
    { dialectId: 'tagalog', hint: 'Filipino dessert' }
  ),
  e(
    'sisig',
    'Sisig',
    'food',
    14.5995,
    120.9842,
    'Metro Manila',
    ['pork', 'quezon city', 'angeles', 'sisig lady'],
    { dialectId: 'tagalog', hint: 'Angeles/Pampanga origin' }
  ),
  e(
    'longganisa',
    'Longganisa',
    'food',
    14.5995,
    120.9842,
    'Metro Manila',
    ['sausage', 'filipino', 'garlic', 'breakfast'],
    { dialectId: 'tagalog', hint: 'Filipino sausage' }
  ),
  e(
    'adobo',
    'Adobo',
    'food',
    14.5995,
    120.9842,
    'Metro Manila',
    ['national dish', 'vinegar', 'soy sauce', 'pork', 'chicken'],
    { dialectId: 'tagalog', hint: 'Filipino national dish' }
  ),
  e(
    'kalamansi',
    'Kalamansi',
    'food',
    14.5995,
    120.9842,
    'Metro Manila',
    ['lime', 'citrus', 'juice', 'native lime'],
    { dialectId: 'tagalog', hint: 'Native citrus' }
  ),
  e(
    'turon',
    'Turon',
    'food',
    14.5995,
    120.9842,
    'Metro Manila',
    ['banana', 'spring roll', 'saba', 'dessert', 'caramel'],
    { dialectId: 'tagalog', hint: 'Banana spring roll' }
  ),
  e(
    'chicharon',
    'Chicharon',
    'food',
    14.5995,
    120.9842,
    'Metro Manila',
    ['crispy pork', 'snack', 'chicharron', 'toyo'],
    { dialectId: 'tagalog', hint: 'Crispy pork rind' }
  ),
  e(
    'empanada',
    'Empanada',
    'food',
    17.5754,
    120.3863,
    'Ilocos Sur',
    ['vigan', 'pork', 'ilocos', 'crispy', 'empanada'],
    { dialectId: 'ilocano', hint: 'Vigan · Ilocos pastry' }
  ),
  e(
    'bagnet',
    'Bagnet',
    'food',
    15.1829,
    120.5865,
    'Pampanga',
    ['crispy pork', 'pampanga', 'lechon kawali'],
    { dialectId: 'kapampangan', hint: 'Pampanga · crispy pork' }
  ),
  e(
    'tokwa-tibok',
    'Tokwa’t Tibok',
    'food',
    15.1829,
    120.5865,
    'Pampanga',
    ['tofu', 'pampanga', 'silken tofu'],
    { dialectId: 'kapampangan', hint: 'Pampanga · silken tofu' }
  ),
  e(
    'bicol-express',
    'Bicol Express',
    'food',
    13.1399,
    123.7295,
    'Albay',
    ['ginisáng', 'peppers', 'coconut milk', 'bicol'],
    { dialectId: 'bicolano', hint: 'Bicol · spicy dish' }
  ),
  e(
    'laing',
    'Laing',
    'food',
    13.1399,
    123.7295,
    'Albay',
    ['taro leaves', 'coconut milk', 'bicol', 'gabi'],
    { dialectId: 'bicolano', hint: 'Bicol · taro leaves' }
  ),
  e(
    'papaitan',
    'Papaitan',
    'food',
    13.1399,
    123.7295,
    'Albay',
    ['bile', 'bicol', 'tripe', 'curry'],
    { dialectId: 'bicolano', hint: 'Bicol · offal soup' }
  ),
  e(
    'moriones',
    'Moriones Festival',
    'festival',
    17.5754,
    120.3863,
    'Ilocos Sur',
    ['marinduque', 'masks', 'holy week', 'religious festival'],
    { dialectId: 'ilocano', hint: 'Ilocos Sur · Holy Week' }
  ),
  e(
    'sinulog',
    'Sinulog Festival',
    'festival',
    10.3157,
    123.8854,
    'Cebu',
    ['cebu', 'santo niño', 'january', 'dance', 'religious'],
    { dialectId: 'cebuano', hint: 'Cebu · January festival' }
  ),
  e(
    'ati-atihan',
    'Ati-Atihan Festival',
    'festival',
    14.8589,
    120.2634,
    'Aklan',
    ['kalibo', 'boracay', 'january', 'masks', 'indigenous'],
    { dialectId: 'cebuano', hint: 'Aklan · January festival' }
  ),
  e(
    'dinagyang',
    'Dinagyang Festival',
    'festival',
    10.6675,
    122.9511,
    'Negros Occidental',
    ['bacolod', 'january', 'masks', 'isneg'],
    { dialectId: 'hiligaynon', hint: 'Bacolod · January festival' }
  ),
  e(
    'panagbenga',
    'Panagbenga Festival',
    'festival',
    16.4108,
    120.5964,
    'Benguet',
    ['baguio', 'february', 'flowers', 'parade'],
    { dialectId: 'ilocano', hint: 'Baguio · February festival' }
  ),
  e(
    'masskara',
    'MassKara Festival',
    'festival',
    10.6675,
    122.9511,
    'Negros Occidental',
    ['bacolod', 'october', 'masks', 'carnival'],
    { dialectId: 'hiligaynon', hint: 'Bacolod · October festival' }
  ),

  // ---- Commute / transit hubs --------------------------------------------------
  e(
    'tricycle-terminal',
    'Tricycle Terminal',
    'transit',
    14.5995,
    120.9842,
    'Metro Manila',
    ['tricycle', 'ride', 'commute', 'short ride', 'hike'],
    { hint: 'Local commute' }
  ),
  e(
    'jeepney',
    'Jeepney Terminal',
    'transit',
    14.5995,
    120.9842,
    'Metro Manila',
    ['jeep', 'commute', 'fare', 'route', 'bus'],
    { hint: 'Public transit' }
  ),
  e(
    'ferry',
    'Ferry Port / Port',
    'transit',
    14.5995,
    120.9842,
    'Metro Manila',
    ['boat', 'island', 'port', 'crossing', 'ferry'],
    { hint: 'Sea travel' }
  ),
  e(
    'kalesa',
    'Kalesa / Horse Carriage',
    'transit',
    14.5905,
    120.9783,
    'Manila',
    ['horse', 'carriage', 'intramuros', 'ride'],
    { hint: 'Historic ride' }
  ),
  e(
    'grab',
    'Grab / Ride-hailing',
    'transit',
    14.5995,
    120.9842,
    'Metro Manila',
    ['taxi', 'ride', 'app', 'pickup', 'car'],
    { hint: 'Ride-hailing app' }
  ),
];

// Region-level entries derived dynamically from centroids aren't stored here —
// the component queries philippineCentroids.json directly for province matches.
