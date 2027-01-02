// Spelregels van "Rijken van de Vallei".
// Dit bestand wordt gedeeld door de server (Pages Functions) en de browser,
// zodat beide exact dezelfde berekeningen maken. Pas hier de balans aan.

export const RES = ['food', 'wood', 'stone', 'gold'];
export const RES_NAMES = { food: 'Voedsel', wood: 'Hout', stone: 'Steen', gold: 'Goud' };

// Productie per dorpeling per uur (bij snelheid 1).
export const GATHER_RATE = { food: 16, wood: 16, stone: 11, gold: 11 };

export const START = {
  res: { food: 300, wood: 300, stone: 150, gold: 100 },
  villagers: { idle: 0, food: 3, wood: 3, stone: 0, gold: 0 },
};

export const TOWN_GRID = 12; // bouwgebied is 12 x 12 tegels
export const TC_POS = { x: 5, y: 5 }; // stadscentrum (2x2) in het midden

export const AGES = [
  null,
  { name: 'Tijdperk van de Vuursteen', short: 'Vuursteen' },
  { name: 'Tijdperk van het Brons', short: 'Brons' },
  { name: 'Tijdperk van het IJzer', short: 'IJzer' },
  { name: 'Tijdperk van de Gilden', short: 'Gilden' },
  { name: 'Tijdperk van de Kroon', short: 'Kroon' },
];
export const MAX_AGE = AGES.length - 1;

// Kosten en bouwtijd (seconden bij snelheid 1) om het stadscentrum naar dat tijdperk te brengen.
export const AGE_UP = {
  2: { cost: { food: 1200, wood: 1000, gold: 300 }, time: 2 * 3600 },
  3: { cost: { food: 6000, wood: 5000, stone: 2500, gold: 3000 }, time: 12 * 3600 },
  4: { cost: { food: 18000, wood: 15000, stone: 10000, gold: 12000 }, time: 36 * 3600 },
  5: { cost: { food: 40000, wood: 32000, stone: 24000, gold: 30000 }, time: 48 * 3600 },
};

// Gebouwen. cost/time gelden voor niveau 1; hogere niveaus schalen met growth/timeGrowth.
export const BUILDINGS = {
  tc: {
    name: 'Stadscentrum', size: 2, max: 1, maxLevel: 5, age: 1, placeable: false,
    desc: 'Het hart van je rijk. Train dorpelingen en breng je volk naar een nieuw tijdperk.',
  },
  house: {
    name: 'Huis', size: 1, max: 14, maxLevel: 5, age: 1, cost: { wood: 50 }, time: 180,
    pop: 5, desc: '+5 bevolking per niveau.',
  },
  farm: {
    name: 'Boerderij', size: 1, max: 10, maxLevel: 5, age: 1, cost: { wood: 75 }, time: 300,
    slots: { food: 4 }, desc: 'Werk voor 4 boeren per niveau.',
  },
  lumber: {
    name: 'Houthakkerskamp', size: 1, max: 4, maxLevel: 5, age: 1, cost: { wood: 100 }, time: 300,
    slots: { wood: 5 }, desc: 'Werk voor 5 houthakkers per niveau.',
  },
  quarry: {
    name: 'Steengroeve', size: 1, max: 4, maxLevel: 5, age: 1, cost: { wood: 100, food: 50 }, time: 360,
    slots: { stone: 4 }, desc: 'Werk voor 4 steenhouwers per niveau.',
  },
  goldmine: {
    name: 'Goudmijn', size: 1, max: 4, maxLevel: 5, age: 1, cost: { wood: 100, food: 50 }, time: 360,
    slots: { gold: 4 }, desc: 'Werk voor 4 goudzoekers per niveau.',
  },
  storage: {
    name: 'Opslagplaats', size: 1, max: 2, maxLevel: 5, age: 1, cost: { wood: 150 }, time: 600,
    storage: 4000, protect: 500, desc: '+4000 opslag per niveau en verbergt 500 per niveau voor plunderaars.',
  },
  barracks: {
    name: 'Kazerne', size: 2, max: 1, maxLevel: 5, age: 1, cost: { wood: 150, stone: 50 }, time: 900,
    trains: true, desc: 'Train voetvolk. Elk niveau traint 15% sneller.',
  },
  wall: {
    name: 'Stadsmuur', size: 0, max: 1, maxLevel: 5, age: 1, cost: { wood: 120, stone: 80 }, time: 1200,
    times: [1200, 2700, 5400, 9900, 16200], // bouwtijd per niveau (27/12: 20 min, 45 min, 1 u 30, 2 u 45, 4 u 30); ook de duur van een volledig herstel
    placeable: false, desc: 'Bepaalt hoe sterk je muren zijn. Plaats ze zelf, tegel per tegel. Een volledig gesloten muur verdedigt het best.',
  },
  range: {
    name: 'Schietbaan', size: 2, max: 1, maxLevel: 5, age: 2, cost: { wood: 200, gold: 60 }, time: 1500,
    trains: true, desc: 'Train boogschutters.',
  },
  stable: {
    name: 'Stal', size: 2, max: 1, maxLevel: 5, age: 2, cost: { wood: 200, food: 120, gold: 60 }, time: 1800,
    trains: true, desc: 'Train verkenners, ruiters en ridders.',
  },
  smithy: {
    name: 'Smidse', size: 1, max: 1, maxLevel: 5, age: 2, cost: { wood: 150, stone: 100, gold: 100 }, time: 1800,
    desc: '+5% aanval en verdediging per niveau voor al je troepen.',
  },
  market: {
    name: 'Markt', size: 2, max: 1, maxLevel: 5, age: 2, cost: { wood: 250, stone: 50 }, time: 1800,
    desc: 'Ruil grondstoffen en stuur karavanen naar bondgenoten.',
  },
  tower: {
    name: 'Wachttoren', size: 1, max: 4, maxLevel: 5, age: 2, cost: { stone: 250, wood: 80 }, time: 2400,
    defense: 80, desc: 'Schiet tijdens een veldslag op de dichtstbijzijnde vijand. Elk niveau geeft meer schade en levens. Aanvallers kunnen hem slopen.',
  },
  workshop: {
    name: 'Belegwerkplaats', size: 2, max: 1, maxLevel: 3, age: 2, cost: { wood: 350, gold: 200, stone: 100 }, time: 3600,
    trains: true, desc: 'Bouw stormrammen om muren en monumenten te slopen.',
  },
  monument: {
    name: 'Monument', size: 3, max: 1, maxLevel: 5, age: 5, cost: { food: 6000, wood: 6000, stone: 8000, gold: 8000 },
    time: 8 * 3600, growth: 1.35, score: 1500, loyalty: 0.5,
    desc: 'Een wereldwonder. Elk niveau levert 1500 extra punten op, en je volk is er trots op: de trouw herstelt per niveau 0,5 per uur sneller. Rammen kunnen het beschadigen!',
  },
  harbor: {
    name: 'Havenhuis', size: 1, max: 1, maxLevel: 5, age: 2, cost: { wood: 260, food: 100, stone: 40 }, time: 1800, shore: true,
    desc: 'Ligt aan het water. Bouw vissersbootjes en laat dorpelingen vissen: dat brengt sneller voedsel op dan de boerderij. Elk niveau: een bootje meer (hooguit 4) en sneller vissen.',
  },
  mill: {
    name: 'Molen', size: 1, max: 1, maxLevel: 5, age: 2, cost: { wood: 200, stone: 60 }, time: 1500,
    boost: { food: 0.05 }, desc: 'Werkt vanzelf (je maakt hier niets): +5% voedsel per niveau.',
  },
  academy: {
    name: 'Academie', size: 2, max: 1, maxLevel: 3, age: 3, cost: { wood: 400, stone: 200, gold: 300 }, time: 3600,
    levelAges: [3, 4, 5], research: true,
    desc: 'Onderzoek nieuwe vaardigheden voor je troepen en je stad. Elk niveau opent een nieuwe rij onderzoek.',
  },
  guild: {
    name: 'Gildehuis', size: 2, max: 1, maxLevel: 5, age: 4, cost: { wood: 2500, stone: 1500, gold: 2000 }, time: 4 * 3600,
    boost: { food: 0.03, wood: 0.03, stone: 0.03, gold: 0.03 }, desc: 'Werkt vanzelf (je maakt hier niets): +3% voedsel, hout, steen en goud per niveau.',
  },
  lodge: {
    name: 'Bouwloods', size: 2, max: 1, maxLevel: 3, age: 4, cost: { wood: 3000, stone: 2000, food: 1000 }, time: 3 * 3600,
    builders: 1, buildSpeed: 0.05, desc: 'Eén bouwer extra, en elk niveau bouwt 5% sneller.',
  },
  court: {
    name: 'Adelshof', size: 2, max: 1, maxLevel: 3, age: 5, cost: { food: 8000, wood: 8000, stone: 10000, gold: 12000 },
    time: 8 * 3600, growth: 1.5, trains: true, nobles: [2, 3, 3], // zoveel edelmannen per niveau
    desc: 'Train edelmannen om andere steden te onderwerpen. Niveau 1: 2 edelmannen, niveau 2: 3 edelmannen, niveau 3: elke edelman stookt het volk harder op.',
  },
  cathedral: {
    name: 'Kathedraal', size: 3, max: 1, maxLevel: 3, age: 4, cost: { food: 4000, wood: 6000, stone: 15000, gold: 12000 },
    time: 12 * 3600, growth: 1.5, score: 600, loyalty: 1, trains: true,
    desc: 'Leidt priesters op die je leger moed geven en na een gewonnen slag gewonden verzorgen (hoe hoger het niveau, hoe meer). Je volk blijft je trouw: de trouw herstelt per niveau 1 per uur sneller. Elk niveau levert 600 extra punten op.',
  },
};

// Verzamelstukken van het kerstverhaal (XMAS): een cadeau dat je in je stad zet. Het staat tussen de gebouwen (zo werken plaatsen,
// verplaatsen en draaien vanzelf), maar kost niets, doet niets en telt niet mee voor je punten. gift: true = geen echt gebouw.
const gift = (name, desc) => ({ name, size: 1, max: 1, maxLevel: 1, age: 1, cost: {}, time: 0, placeable: false, gift: true, desc });
export const GIFTS = {
  gifttree: gift('Kerstboom', 'Een versierde spar met kaarsjes en een gouden ster. Geschenk van de Kerstman.'),
  giftsnowman: gift('Sneeuwpop', 'Smelt nooit, ook niet in de woestijn. Geschenk van de Kerstman.'),
  giftsleigh: gift('Arrenslee', 'Een kleine versie van de slee, volgeladen met pakjes. Geschenk van de Kerstman.'),
  giftdeer: gift('Gouden rendier', 'Een verguld beeld van het rendier dat je bevrijdde. Geschenk van de Kerstman.'),
  giftcracker: gift('Notenkraker', 'Een houten wachter die nooit slaapt. Geschenk van de Kerstman.'),
  giftbread: gift('Peperkoekhuis', 'Met suikerglazuur op het dak. Afblijven! Geschenk van de Kerstman.'),
  giftglobe: gift('Sneeuwbol', 'Een dorpje onder glas waar het altijd sneeuwt. Geschenk van de Kerstman.'),
  giftstar: gift('Kerstster', 'Een stralende ster op een zuil. Je ziet ze van ver. Geschenk van de Kerstman.'),
};
export const GIFT_IDS = Object.keys(GIFTS);
Object.assign(BUILDINGS, GIFTS);
export const isGift = (type) => !!(BUILDINGS[type] && BUILDINGS[type].gift);

export const BUILD_ORDER = ['house', 'farm', 'lumber', 'quarry', 'goldmine', 'storage', 'barracks', 'range',
  'stable', 'smithy', 'market', 'tower', 'mill', 'harbor', 'workshop', 'academy', 'guild', 'lodge', 'cathedral', 'court', 'monument'];

export const TC_SLOTS = { food: 5, wood: 5, stone: 2, gold: 2, fish: 0 };
// Taken van dorpelingen: de vier grondstoffen en vissen (levert voedsel op, enkel met een havenhuis en bootjes)
export const JOBS = ['food', 'wood', 'stone', 'gold', 'fish'];
// Vissen vanuit het havenhuis. Per bootje 'crew' vissers; elke visser vangt 'rate' voedsel per uur (de boerderij: 16),
// +levelBonus per niveau van het havenhuis boven 1 (en zoals alles +10% per tijdperk). Hooguit boats[niveau] bootjes.
// Een bootje kost boatCost en is na boatTime seconden klaar (spelsnelheid 1). Het havenhuis staat op een vrije tegel naast
// water, tot reach ringen voorbij je bouwgrond (de vijver ligt net buiten het dorp).
// sight = zoveel tegels rond het havenhuis (een vierkant) is er nooit mist
export const FISH = { rate: 24, crew: 2, levelBonus: 0.08, boats: [0, 1, 2, 3, 4, 4], boatCost: { wood: 120, food: 40 }, boatTime: 900, reach: 4, sight: 3 };
export const TC_POP_PER_AGE = 10;
export const TC_STORAGE_PER_AGE = 3000;
export const BASE_PROTECT = 300;

// Eenheden. def = verdediging tegen voetvolk (inf), ruiterij (cav) en schutters (rng).
export const UNITS = {
  villager: {
    name: 'Dorpeling', building: 'tc', bl: 1, age: 1, cost: { food: 50 }, time: 120, pop: 1,
    type: 'inf', atk: 3, def: { inf: 6, cav: 4, rng: 5 }, carry: 10,
  },
  spear: {
    name: 'Speerdrager', type: 'inf', building: 'barracks', bl: 1, age: 1, cost: { food: 40, wood: 25 }, time: 150,
    // antiCav: als aanvaller in de automatische slag +80% tegen ruiters (live: counter in fieldbattle.js, voor aanvaller en
    // verdediger). Enkel de speerdrager: kregen hopliet en leeuwenwacht het ook, dan waren ze te sterk; bij +90% of meer zakt Egypte
    // onder de grens (tests/elite.test.js).
    atk: 12, def: { inf: 20, cav: 45, rng: 18 }, speed: 9, carry: 40, pop: 1, antiCav: 0.8,
    desc: 'Goedkoop en sterk tegen ruiters: verdedigt goed tegen hen en doet +80% aanval tegen hen.',
  },
  sword: {
    name: 'Zwaardvechter', type: 'inf', building: 'barracks', bl: 2, age: 2, cost: { food: 60, gold: 30 }, time: 220,
    atk: 32, def: { inf: 28, cav: 18, rng: 22 }, speed: 8, carry: 50, pop: 1,
    desc: 'Stevige aanvaller te voet.',
  },
  archer: {
    name: 'Boogschutter', type: 'rng', building: 'range', bl: 1, age: 2, cost: { wood: 50, gold: 35 }, time: 240,
    atk: 26, def: { inf: 32, cav: 12, rng: 40 }, speed: 9, carry: 30, pop: 1,
    desc: 'Verdedigt goed tegen voetvolk en schutters.',
  },
  scout: {
    name: 'Verkenner', type: 'cav', building: 'stable', bl: 1, age: 2, cost: { food: 120, gold: 80 }, time: 600,
    was: { food: 70 }, // de prijs tot 2/1/2027: wat toen besteld werd, geeft bij annuleren dat terug (trainCancelRefund)
    atk: 0, def: { inf: 4, cav: 4, rng: 4 }, speed: 24, carry: 0, pop: 1, scout: true, spy: true,
    desc: 'Bespioneert een stad zonder dat de vijand hem ziet komen, en brengt een foto mee. Spionnenvangers kunnen hem betrappen. Hij vecht niet mee in een slag.',
  },
  // de spionnenvanger (2/1): per volk een eigen naam en uiterlijk, zie CATCHERS hieronder. Blijft altijd thuis.
  catcher: {
    name: 'Spionnenvanger', type: 'inf', building: 'barracks', bl: 1, age: 2, cost: { food: 70 }, time: 180,
    atk: 0, def: { inf: 4, cav: 4, rng: 4 }, speed: 9, carry: 0, pop: 1, catcher: true, spy: true,
    desc: 'Blijft thuis en betrapt vijandelijke verkenners: elke vanger dobbelt tegen een verkenner. Hij vecht niet mee in een slag.',
  },
  rider: {
    name: 'Ruiter', type: 'cav', building: 'stable', bl: 1, age: 2, cost: { food: 90, gold: 50 }, time: 300,
    atk: 45, def: { inf: 18, cav: 28, rng: 22 }, speed: 16, carry: 100, pop: 2,
    desc: 'Snel, draagt veel buit.',
  },
  knight: {
    name: 'Ridder', type: 'cav', building: 'stable', bl: 2, age: 3, cost: { food: 140, gold: 110 }, time: 480,
    atk: 70, def: { inf: 50, cav: 45, rng: 35 }, speed: 13, carry: 80, pop: 2,
    desc: 'Zwaar gepantserde elite.',
  },
  ram: {
    name: 'Stormram', type: 'inf', building: 'workshop', bl: 1, age: 2, cost: { wood: 220, gold: 100 }, time: 720,
    // wallsOnly (gevraagd 22/12): vecht niet tegen soldaten, als aanvaller noch als verdediger; enkel muren, poorten en torens
    // (en het monument na een gewonnen aanval). def telt enkel nog als pantser in een live slag.
    atk: 0, def: { inf: 20, cav: 10, rng: 60 }, speed: 5, carry: 0, pop: 3, siege: true, wallsOnly: true,
    desc: 'Traag, en slaat enkel op muren, poorten en torens. Hij vecht niet tegen soldaten: stuur altijd een leger mee.',
  },
  // katapult: vraagt het onderzoek 'Katapult' in de Academie (tech); schiet van op afstand op muren, poorten en torens
  catapult: {
    name: 'Katapult', type: 'rng', building: 'workshop', bl: 1, age: 3, tech: 'catapult', cost: { wood: 320, stone: 80, gold: 160 }, time: 900,
    atk: 40, def: { inf: 10, cav: 6, rng: 35 }, speed: 4, carry: 0, pop: 3, siege: true, artillery: true, walls: 2,
    desc: 'Heel traag, maar schiet van ver muren, poorten en torens kapot: verder dan de schutters op de muur en de torens reiken. Bescherm hem tegen een uitval.',
  },
  priest: {
    name: 'Priester', type: 'inf', building: 'cathedral', bl: 1, age: 4, cost: { food: 100, gold: 180 }, time: 600,
    atk: 2, def: { inf: 8, cav: 8, rng: 10 }, speed: 8, carry: 0, pop: 1, support: true,
    desc: 'Vecht zelf amper, maar zijn geloof geeft je soldaten moed: wie bij hem staat, slaat pas veel later op de vlucht. Win je de slag en leeft hij nog, dan verzorgt hij een deel van je gewonden. Hij blijft vlak achter je troepen en sneuvelt dus minder snel.',
  },
  noble: {
    name: 'Edelman', type: 'cav', building: 'court', bl: 1, age: 5, cost: { food: 4000, wood: 3000, stone: 2000, gold: 5000 },
    time: 4 * 3600, atk: 8, def: { inf: 20, cav: 20, rng: 20 }, speed: 6, carry: 0, pop: 5, noble: true,
    desc: 'Blijft achter de linies en vecht niet mee. Wint je leger, dan komt hij de stad in en daalt de trouw: de eerste aanval met een edelman op een trouwe stad doet −50, elke volgende −30 (−35 met een Adelshof op niveau 3). Eén edelman per aanval: om de trouw verder te verlagen, stuur je een nieuwe aanval. Daarna 12 uur onrust: de trouw herstelt dan niet. Bij 0 wordt de stad je vazal. Verliest je leger, dan sneuvelt hij.',
  },
};

// wilde tegenstanders in je eigen gebied (niet trainbaar)
UNITS.boar = { name: 'Wild dier', type: 'inf', atk: 22, def: { inf: 10, cav: 8, rng: 8 }, carry: 0, pop: 0, cost: {}, wild: true };
UNITS.barbarian = { name: 'Barbaar', type: 'inf', atk: 15, def: { inf: 9, cav: 7, rng: 7 }, carry: 25, pop: 0, cost: {}, wild: true };

// ---------- grond bijkopen en muren ----------
// Grond koop je per lot van 4 x 4 tegels, aansluitend op je bouwgrond. Elk lot wordt duurder.
export const LAND = { size: 4, max: 12, cost: { wood: 250, food: 200, gold: 40 }, growth: 0.4 };
export const landCost = (n) => {
  const o = {};
  for (const r of Object.keys(LAND.cost)) o[r] = Math.round((LAND.cost[r] * (1 + LAND.growth * n)) / 5) * 5;
  return o;
};
// Muren plaats je tegel per tegel; hun sterkte en uitzicht volgen het niveau van de stadsmuur.
// cost[L] = prijs per muurstuk op niveau L: om er een te plaatsen, én om er een van L - 1 naar L te brengen. De stadsmuur
// verbeteren kost dus haar eigen prijs (levelCost) + cost[L] voor élk muurstuk en elke poorttegel die er staat (wallUpCost in
// sim.js): alle muren worden immers tegelijk beter. Omdat het dezelfde prijs is, win je niets door ze eerst af te breken en
// daarna terug te plaatsen; tijdens een verbetering plaats je al aan de prijs van het nieuwe niveau (wallTileCost).
// Een volle ring verbeteren (22/12/2026, gevraagd: "veel duurder"): niveau 2 ±2.400, 3 ±5.400, 4 ±11.200, 5 ±21.400
// grondstoffen (vroeger 340 tot 1.700, los van hoeveel muur er stond).
// time[L] = seconden (bij snelheid 1) om een muurstuk op niveau L te metselen, een voor een (s.wq in sim.js; 27/12, gevraagd: een
// aangetaste muur mag niet op 1 seconde terug staan). Een poort in een gat duurt even lang als de tegels die ze dicht.
export const WALL_TILE = {
  cost: [null, { wood: 20 }, { wood: 30, stone: 10 }, { stone: 60, wood: 20 }, { stone: 120, wood: 30 }, { stone: 200, wood: 50, gold: 40 }], time: [0, 60, 120, 240, 360, 600], maxPerOrder: 60,
};
// Poort: in een recht stuk muur. Is je stad helemaal dicht, dan gaan je troepen enkel via een poort binnen en buiten.
// Komt ze (deels) in een gat, dan betaal je ook het muurstuk van elke nieuwe tegel (gateCost in sim.js).
export const GATE = { cost: { wood: 150, stone: 80 }, max: 4 };
// Hoeveel muur (wallCap in sim.js): genoeg voor één ring langs de rand van je bouwgrond (het vierkant van je tijdperk plus
// gekochte loten), hoeken en poorten inbegrepen, en niet meer. Zonder loten per niveau van het stadscentrum: base. Gemeten
// (nov. 2026, 40 uitgebouwde steden per niveau): de kleinste ring rond alle gebouwen is altijd korter (hooguit 25/46/54/62/64).
// Eén ring: elk muurstuk moet (ook schuin) aan de buitenkant grenzen, dus geen tweede muur binnen of tegen een andere.
// v = versie: oudere steden met meer muur of met lagen houden enkel hun buitenste ring (trimWalls, kosten terug).
export const WALLS = { base: [0, 44, 52, 60, 68, 68], v: 1 };
// Afbreken: dit deel van wat het gebouw kostte, krijg je terug (een lopende bouw krijg je voor de helft terug)
// Groottes van gebouwen veranderden. SIZE_V = versie van de groottes; GREW_AT = per versie wat toen groter werd:
//   2 (nov. 2026): kazerne, schietbaan, stal, markt, belegwerkplaats, academie, gildehuis en bouwloods 2x2, monument 4x4;
//   3 (dec. 2026): Adelshof 2x2, kathedraal 3x3 (het monument werd 3x3: kleiner, dat past altijd op zijn oude plek).
// Een oude stad met zo'n gebouw dat op zijn plek niet meer past, moet het opnieuw plaatsen (gratis, zie growBuildings in sim.js).
export const SIZE_V = 3;
export const GREW_AT = {
  2: ['barracks', 'range', 'stable', 'market', 'workshop', 'academy', 'guild', 'lodge', 'monument'],
  3: ['court', 'cathedral'],
};
export const GREW = new Set(Object.values(GREW_AT).flat());
// wat groter werd na versie v (een stad op versie v moet dat nakijken)
export const grewSince = (v) => new Set(Object.entries(GREW_AT).filter(([k]) => Number(k) > v).flatMap(([, l]) => l));
export const DEMOLISH = { built: 0.25, job: 0.5 };
// Troepen en dorpelingen ontslaan (thuis): hun plaats in de bevolking komt vrij en je krijgt een deel van hun kosten terug.
// Van de dorpelingen hou je er minstens minVillagers over (in totaal, ook wie in je gebied rondloopt), anders loopt je stad vast.
export const DISMISS = { refund: 0.25, minVillagers: 5 };
// Een training annuleren (troepen of dorpelingen die nog in de wachtrij staan): dit deel van de kosten komt terug.
// Wat niet meer in je opslag past, gaat verloren (zoals alles wat binnenkomt).
export const TRAIN_CANCEL = { refund: 1 };
// Torens in een veldslag: levenspunten en schade per niveau
// range = bereik per niveau (tegels): een hogere toren ziet en schiet verder (torenkruisbogen: +1). Een katapult schiet op
// soldaten van CATAPULT.men ver; een toren vlak achter de muur raakt hem pas vanaf niveau 2 à 3.
export const TOWER = { hp: [0, 220, 320, 450, 600, 780], dmg: [0, 9, 13, 18, 23, 29], range: [0, 6, 6.5, 7, 7.5, 8], rate: 2000 };
export const towerRange = (L, xbow = false) => TOWER.range[Math.max(1, Math.min(TOWER.range.length - 1, L || 1))] + (xbow ? 1 : 0);

// ---------- volkeren ----------
// Elk volk heeft een eigen bouwstijl en twee eigen eenheden. Die train je in het kasteel: het stadscentrum
// vanaf het IJzertijdperk (niveau 3). Speciale eigenschappen, in de automatische slag (battle.js) én de live slag
// (fieldbattle.js, sterkte in ELITE hieronder):
//   bonus { inf|cav|rng|unique: x }  extra aanval (en wat extra verdediging) tegen dat soort vijand
//   tough x    verliest x minder manschappen     defMult x  sterker als verdediger
//   walls n    telt als n stormrammen tegen muren  fear x  maakt vijandelijke soldaten bang (niet: torens, muur, belegeringstuig)
export const CASTLE_LEVEL = 3;
export const CIVS = {
  egypt: {
    name: 'Egyptenaren', short: 'Egypte', color: '#d9a441', units: ['chariot', 'camel'],
    desc: 'Zandstenen tempels met platte daken, obelisken en palmen langs de Nijl.',
  },
  greek: {
    name: 'Grieken', short: 'Griekenland', color: '#3f7fd9', units: ['hoplite', 'peltast'],
    desc: 'Witte marmeren zuilen, frontons en rode pannendaken.',
  },
  yamato: {
    name: 'Yamato', short: 'Yamato', color: '#c0392b', units: ['samurai', 'yabusame'],
    desc: 'Pagodes met gebogen daken, donker hout en rode poorten.',
  },
  babylon: {
    name: 'Babyloniërs', short: 'Babylon', color: '#2b6cb0', units: ['lionguard', 'stonethrower'],
    desc: 'Blauw geglazuurde baksteen, gouden leeuwen en een trapvormige ziggurat.',
  },
  persia: {
    name: 'Perzen', short: 'Perzië', color: '#1fa3a3', units: ['elephant', 'immortal'],
    desc: 'Paleizen met turquoise koepels en sierlijke bogen.',
  },
  chinese: {
    name: 'Chinezen', short: 'China', color: '#2f9e5b', units: ['chukonu', 'firelancer'],
    desc: 'Rode zuilen, gebogen daken met geglazuurde pannen en de ronde Tempel van de Hemel.',
  },
  turks: {
    name: 'Turken', short: 'Turkije', color: '#9b1c31', units: ['janissary', 'bombard'],
    desc: 'Loden koepels, potloodminaretten, gestreepte bogen en houten erkers.',
  },
  vikings: {
    name: 'Vikingen', short: 'Vikingen', color: '#5a6f86', units: ['berserker', 'huskarl'],
    desc: 'Langhuizen met graszoden en drakenkoppen, palissaden en houten staafkerken.',
  },
};
export const CIV_IDS = Object.keys(CIVS);
// Steden van vóór de volkeren kregen een vast volk uit hun id (ensureTerritory in sim.js). Die keuze moet dezelfde blijven,
// ook nu er meer volkeren zijn: daarom uit deze vaste lijst van de eerste vijf.
export const LEGACY_CIVS = ['egypt', 'greek', 'yamato', 'babylon', 'persia'];

const castle = (civ, o) => ({ building: 'tc', queue: 'castle', bl: CASTLE_LEVEL, age: CASTLE_LEVEL, civ, unique: true, ...o });
Object.assign(UNITS, {
  chariot: castle('egypt', {
    name: 'Strijdwagen', type: 'cav', cost: { wood: 90, gold: 75 }, time: 360, pop: 2,
    atk: 65, def: { inf: 48, cav: 44, rng: 54 }, speed: 18, carry: 90, bonus: { rng: 0.6 },
    desc: 'Razendsnel. Rijdt boogschutters omver: +60% aanval tegen schutters.',
  }),
  camel: castle('egypt', {
    name: 'Kamelenruiter', type: 'cav', cost: { food: 85, gold: 70 }, time: 300, pop: 2,
    atk: 57, def: { inf: 44, cav: 69, rng: 44 }, speed: 15, carry: 70, bonus: { cav: 0.8 },
    desc: 'Paarden schrikken van kamelen: +80% aanval tegen ruiterij.',
  }),
  hoplite: castle('greek', {
    name: 'Hopliet', type: 'inf', cost: { food: 70, gold: 45 }, time: 260, pop: 1,
    atk: 33, def: { inf: 35, cav: 42, rng: 25 }, speed: 8, carry: 40, tough: 0.25,
    desc: 'Falanx: schild aan schild, verliest 25% minder manschappen.',
  }),
  peltast: castle('greek', {
    name: 'Peltast', type: 'rng', cost: { food: 50, wood: 55 }, time: 220, pop: 1,
    atk: 32, def: { inf: 26, cav: 21, rng: 36 }, speed: 11, carry: 30, bonus: { inf: 0.5 },
    desc: 'Lichte speerwerper: +50% aanval tegen voetvolk.',
  }),
  samurai: castle('yamato', {
    name: 'Samoerai', type: 'inf', cost: { food: 75, gold: 55 }, time: 280, pop: 1,
    atk: 41, def: { inf: 32, cav: 25, rng: 25 }, speed: 9, carry: 50, bonus: { unique: 0.35 },
    desc: 'Meester van het zwaard: +35% aanval tegen de elite van andere volkeren.',
  }),
  yabusame: castle('yamato', {
    name: 'Yabusame', type: 'rng', cost: { wood: 70, gold: 80 }, time: 320, pop: 2, mount: true, // te paard: kan niet op een muur
    atk: 70, def: { inf: 51, cav: 46, rng: 59 }, speed: 17, carry: 140,
    desc: 'Boogschutter te paard en snelle plunderaar: draagt bijzonder veel buit.',
  }),
  lionguard: castle('babylon', {
    name: 'Leeuwenwacht', type: 'inf', cost: { food: 75, gold: 55 }, time: 280, pop: 1,
    atk: 38, def: { inf: 31, cav: 31, rng: 31 }, speed: 8, carry: 45, defMult: 1.3,
    desc: 'Paleiswacht van Babylon: 30% sterker wanneer ze je stad verdedigen.',
  }),
  stonethrower: castle('babylon', {
    name: 'Stenenwerper', type: 'rng', cost: { wood: 200, gold: 120 }, time: 600, pop: 3, siege: true,
    atk: 55, def: { inf: 12, cav: 8, rng: 40 }, speed: 5, carry: 0, walls: 2,
    desc: 'Slingert keien over de muur: telt als twee stormrammen tegen muren.',
  }),
  elephant: castle('persia', {
    name: 'Oorlogsolifant', type: 'cav', cost: { food: 200, gold: 120 }, time: 600, pop: 3,
    atk: 90, def: { inf: 71, cav: 65, rng: 51 }, speed: 7, carry: 120, fear: 0.3,
    desc: 'Een reus die angst zaait: vijandelijke soldaten en ruiters vechten tot 30% zwakker. Torens en muren zijn niet bang.',
  }),
  immortal: castle('persia', {
    name: 'Onsterfelijke', type: 'inf', cost: { food: 70, gold: 60 }, time: 280, pop: 1,
    atk: 38, def: { inf: 31, cav: 29, rng: 38 }, speed: 9, carry: 45, tough: 0.3,
    desc: 'Elitegarde die nooit lijkt te slinken: verliest 30% minder manschappen.',
  }),
  chukonu: castle('chinese', {
    name: 'Chu Ko Nu', type: 'rng', cost: { wood: 55, gold: 50 }, time: 250, pop: 1,
    atk: 41, def: { inf: 33, cav: 23, rng: 40 }, speed: 9, carry: 30, multi: 0.5, range: -0.4,
    desc: 'Repeteerkruisboog: schiet heel snel salvo\'s pijlen die ook een buurman raken, maar minder ver en kwetsbaar.',
  }),
  firelancer: castle('chinese', {
    name: 'Vuurlansier', type: 'cav', cost: { food: 80, wood: 30, gold: 50 }, time: 300, pop: 2,
    atk: 72, def: { inf: 49, cav: 49, rng: 49 }, speed: 17, carry: 90, charge: 1.5,
    desc: 'Ruiter met een vuurlans: de eerste stoot na een aanloop brandt meer dan drie keer zo hard (een gewone ruiter: bijna twee keer).',
  }),
  janissary: castle('turks', {
    name: 'Janitsaar', type: 'rng', cost: { food: 60, gold: 65 }, time: 280, pop: 1,
    atk: 37, def: { inf: 37, cav: 27, rng: 35 }, speed: 8, carry: 35, pierce: 0.5,
    desc: 'Elitesoldaat met een handkanon: traag herladen, maar de kogels gaan door pantser (de verdediging telt maar half).',
  }),
  bombard: castle('turks', {
    name: 'Grote bombarde', type: 'rng', cost: { wood: 240, stone: 60, gold: 240 }, time: 900, pop: 4, siege: true,
    atk: 120, def: { inf: 14, cav: 8, rng: 50 }, speed: 3, carry: 0, walls: 5, wallRange: 11, menRange: 7, ball: { r: 1.2, k: 0.5 }, load: 6000,
    desc: 'Reusachtig bronzen kanon, het zwaarste geschut van het spel: telt als 5 stormrammen, schiet verder dan een katapult en haar kogel rolt door hele rijen soldaten. Wel loodzwaar en traag: bescherm haar tegen een uitval.',
  }),
  berserker: castle('vikings', {
    name: 'Berserker', type: 'inf', cost: { food: 70, gold: 50 }, time: 260, pop: 1,
    atk: 42, def: { inf: 31, cav: 26, rng: 24 }, speed: 10, carry: 60, regen: 0.6,
    desc: 'Vecht in razernij: geneest zijn wonden tijdens de slag (een kwart van de gesneuvelden staat weer op) en plundert snel.',
  }),
  huskarl: castle('vikings', {
    name: 'Huiskarel', type: 'inf', cost: { food: 70, gold: 45 }, time: 260, pop: 1,
    atk: 34, def: { inf: 34, cav: 26, rng: 44 }, speed: 9, carry: 45, bonus: { rng: 0.35 },
    desc: 'Lijfwacht met een groot rond schild en een Deense bijl: pijlen deren hem amper, +35% aanval tegen schutters.',
  }),
});
UNITS.ram.walls = 1;
// wie te voet gaat met een schild, kan in een live slag een schilddak vormen (formatie 'roof' in fieldbattle.js)
for (const k of ['spear', 'sword', 'hoplite', 'lionguard', 'immortal', 'peltast', 'huskarl']) UNITS[k].shield = true;

// De eigenschappen van de elite in de live slag (fieldbattle.js), zo sterk als in de automatische slag:
//   bonus    pantser x (1 + def x bonus) tegen dat soort vijand (de aanval zit al in hitDamage)
//   tough    na de slag blijkt een deel x van de gesneuvelden enkel gewond: ze leven nog (zoals survivors in battle.js)
//   defMult  als verdediger: pantser, schade en moed x defMult (een paleiswacht vlucht niet snel)
//   fear     vijandelijke regimenten binnen aura tegels van een olifant zijn bang (niet als een priester hen zegent):
//            pantser x (1 - fear) en moedverlies x mo
//   walls    muurschade per seconde = walls x die van een stormram (de katapult heeft zijn eigen CATAPULT.wall)
//   multi    salvo (Chu Ko Nu): elk schot raakt ook de dichtste andere vijand binnen multiR tegels, met multi x de schade
//   range    tegels verder (+) of minder ver (-) dan een gewone schutter; wallRange = bereik op muren, poorten en torens (geschut)
//   menRange  (bombarde) bereik op soldaten; ball { r, k } = de kogel rolt door: wie binnen r tegels van de inslag staat, krijgt k x de schade;
//             load = zoveel ms laden vóór het eerste schot (anders ligt een muur al open voor de verdediger iets kan doen)
//   charge   extra bij een stormloop (bovenop de x1,8 van ruiters): de vuurlans
//   pierce   (Janitsaar) het pantser van wie hij raakt telt voor 1 - pierce; in de automatische slag: de verdediging van de
//            troepen daalt met pierceK x het aandeel van de aanval met kogels x pierce
//   regen    (Berserker) levenspunten per seconde terug tijdens de slag (enkel gewonden, wie dood is blijft dood; niet in
//            een replay); in de automatische slag: regenTough van de gesneuvelden staat weer op (zoals tough)
//   counter  hoeveel van de extra klap tegen ruiters de elite te voet krijgt (de speerdrager alles, zie counter in fieldbattle.js)
export const ELITE = { def: 0.5, aura: 4, mo: 1.5, multiR: 1.2, pierceK: 0.5, regenTough: 0.25, counter: 0.5 };
UNITS.stonethrower.artillery = true; // schiet van op afstand op muren (zoals de katapult)
UNITS.bombard.artillery = true;

// Levenspunten (hp), schade per slag (dmg) en tijd tussen twee slagen (rate, ms) voor gevechten in je eigen gebied.
// Hoe beter de eenheid, hoe meer levenspunten. ranged = schiet van op afstand.
const HP = {
  villager: [25, 3, 1500], spear: [45, 5, 1500], sword: [60, 8, 1500], archer: [35, 6, 1800, true], scout: [45, 2, 1500], catcher: [45, 2, 1500],
  rider: [75, 9, 1600], knight: [120, 13, 1600], ram: [150, 2, 2500], catapult: [110, 12, 3400, true],
  chariot: [125, 12.4, 1600], camel: [123, 10.4, 1500], hoplite: [66, 6.3, 1500], peltast: [63, 9.1, 1700, true],
  samurai: [62, 8.7, 1400], yabusame: [104, 13, 1700, true], lionguard: [78, 7.4, 1500], stonethrower: [100, 14, 3000, true],
  elephant: [250, 18, 2000], immortal: [68, 7.7, 1500], noble: [110, 4, 1800], priest: [45, 2, 2000],
  chukonu: [69, 4, 750, true], firelancer: [119, 12.3, 1600], janissary: [76, 15.4, 2800, true], bombard: [200, 45, 4200, true],
  berserker: [60, 7.7, 1400], huskarl: [69, 7, 1500],
  boar: [75, 7, 1400], barbarian: [32, 5, 1500],
};
for (const [k, [hp, dmg, rate, ranged]] of Object.entries(HP)) Object.assign(UNITS[k], { hp, dmg, rate, ranged: !!ranged });

// Oude rivalen: elk volk is iets sterker tegen één volk en iets zwakker tegen een ander, naar wat er echt gebeurde. Alle troepen
// van het sterkere volk slaan en verdedigen dan RIVAL sterker, automatisch (resolveBattle, edge) en live (createBattle, edge).
// Telt in een slag om een stad (het volk van de aanvaller tegen dat van de stad), in een open veldslag en in een
// vriendschappelijke slag; niet bij kampen, overvallen, de oefenslag en de heuvelstad.
export const RIVAL = 0.06;
export const RIVALS = {
  greek: { foe: 'persia', why: 'Marathon, 490 v.Chr.: de Atheners verslaan het veel grotere leger van de Perzische koning.' },
  persia: { foe: 'babylon', why: '539 v.Chr.: Cyrus de Grote neemt Babylon in, bijna zonder slag.' },
  babylon: { foe: 'egypt', why: 'Karkemish, 605 v.Chr.: Nebukadnezar verdrijft het leger van de farao uit Syrië.' },
  egypt: { foe: 'turks', why: 'Konya, 1832: het Egyptische leger van Ibrahim Pasja verslaat de Ottomanen.' },
  turks: { foe: 'chinese', why: 'Talas, 751: Turkse ruiters kiezen de kant van de vijand en het leger van de Tang verliest.' },
  chinese: { foe: 'yamato', why: 'Baekgang, 663: de vloot van de Tang verslaat die van Yamato voor de kust van Korea.' },
  yamato: { foe: 'vikings', why: 'Ze ontmoetten elkaar nooit, maar in 1019 sloegen samoerai zeerovers af die Kyushu plunderden.' },
  vikings: { foe: 'greek', why: '860: tweehonderd schepen van de Noormannen plunderen de streek rond het Griekse Constantinopel.' },
};
// [voordeel van de aanvaller, voordeel van de verdediger]
export const rivalEdge = (a, b) => [RIVALS[a] && RIVALS[a].foe === b ? RIVAL : 0, RIVALS[b] && RIVALS[b].foe === a ? RIVAL : 0];

export const UNIQUE_UNITS = CIV_IDS.flatMap((c) => CIVS[c].units);
export const ARMY_UNITS = ['spear', 'sword', 'archer', 'scout', 'catcher', 'rider', 'knight', 'ram', 'catapult', ...UNIQUE_UNITS, 'priest', 'noble'];
// Verkenners en spionnenvangers (spy): hun enige strijd is het dobbelduel (spyDuel in battle.js). In een slag doen ze niet mee en sneuvelen ze nooit.
export const SPY_UNITS = ARMY_UNITS.filter((k) => UNITS[k].spy);
// MARCH_UNITS = wie met een leger mee kan naar een andere plek op de wereldkaart; FIELD_UNITS = wie je door je eigen gebied kan sturen
export const MARCH_UNITS = ARMY_UNITS.filter((k) => !UNITS[k].spy);
export const FIELD_UNITS = ARMY_UNITS.filter((k) => !UNITS[k].catcher);
// het leger zonder verkenners en spionnenvangers, en enkel die twee: wat in een stad vecht, en wat daar buiten blijft
export const soldiers = (units) => { const o = { ...(units || {}) }; for (const k of SPY_UNITS) delete o[k]; return o; };
export const spies = (units) => { const o = {}; for (const k of SPY_UNITS) if (units && units[k] > 0) o[k] = units[k]; return o; };

// Hoe de spionnenvanger bij elk volk heet en eruitziet. look = het figuur (figmodels.js), body/skin = kledij en huid (ook voor de getekende
// terugval), who = wie dat echt waren (hulp en uitleg). Allemaal dragen ze een lantaarn: daaraan herken je de rol.
export const CATCHERS = {
  egypt: { look: 'medjay', name: 'Medjay', many: 'Medjay', body: '#ece4d0', skin: 3, who: 'Verkenners uit Nubië die de politie en de wacht van de farao werden.' },
  greek: { look: 'kryptes', name: 'Kryptes', many: 'Kryptai', body: '#6a5a46', skin: 0, who: 'Jonge Spartanen van de Krypteia, die zich overdag verborgen. Vaak een geheime politie genoemd.' },
  yamato: { look: 'shinobi', name: 'Shinobi', many: 'Shinobi', body: '#22314a', leg: '#22314a', skin: 0, who: 'De mannen uit Iga bewaakten het kasteel van Edo.' },
  babylon: { look: 'bairu', name: 'Ba’iru', many: 'Ba’iru', body: '#a8642e', skin: 1, who: 'Een soort soldaat in de wetten van Hammurabi, in vertalingen meestal ‘visser’. Vandaar zijn net.' },
  persia: { look: 'kingseye', name: 'Oog van de Koning', many: 'Ogen van de Koning', body: '#5a3a78', skin: 1, who: 'De inspecteurs die de grote koning onverwacht langs stuurde.' },
  chinese: { look: 'jinyiwei', name: 'Jinyiwei', many: 'Jinyiwei', body: '#d9a62e', skin: 0, who: '‘Wacht in brokaat’: de geheime politie van de Ming-keizers.' },
  turks: { look: 'bostanci', name: 'Bostancı', many: 'Bostancı’s', body: '#8a1f1c', skin: 1, who: '‘Tuinman’: de wacht van het paleis van de sultan.' },
  vikings: { look: 'gestr', name: 'Gestr', many: 'Gestir', body: '#4f6258', skin: 0, who: '‘Gast’: verkenners en geheime politie van de Noorse koning. Aan zijn tafel mochten ze enkel met Kerstmis en Pasen.' },
};
// de naam van een eenheid bij een volk: 'Zwaardvechter', 'Medjay' (enkel de spionnenvanger heet overal anders; zonder volk gewoon 'Spionnenvanger')
export const unitName = (k, civ = null) => (k === 'catcher' && CATCHERS[civ] ? CATCHERS[civ].name : UNITS[k].name);
// 'Je Medjay vingen …', 'Je 4 Kryptai …' (n = hoeveel; eigennamen houden hun hoofdletter)
export const catcherWord = (civ, n) => (CATCHERS[civ] ? CATCHERS[civ][n === 1 ? 'name' : 'many'] : n === 1 ? 'spionnenvanger' : 'spionnenvangers');

// Priesters (kathedraal): steun voor het leger. In een live slag krijgen regimenten van hun kant binnen `aura` tegels
// van een levende priester moed: ze verliezen minder moed (`moLoss`), slaan pas onder `rout` op de vlucht (normaal 30)
// en krijgen hun moed sneller terug (`regen`). In een automatisch uitgerekende slag: `faith` = priesters × `per` / soldaten
// (hooguit 1) geeft tot `auto` extra aanval of verdediging en neemt evenveel van de angst (olifanten) weg.
// Sinds 17/12 per 30 soldaten en tot +15% (was 15 en +10%: spelers namen 1-5 priesters mee, ±+1,6% in de praktijk).
// Gewonden verzorgen (gevraagd 23/12): wie een slag wint, als aanvaller of als verdediger, krijgt per priester die de slag
// overleeft een deel van zijn gesneuvelden terug; hooguit healMax priesters tellen. heal = dat deel volgens het niveau van
// de kathedraal (1, 2, 3); het onderzoek Geneeskunde (TECHS.healing) doet er 1% bij, dus samen hooguit 4 x 5% = 20%.
// Live en automatisch gelijk (healPer hieronder, tendWounded in battle.js).
// Ze blijven vlak achter de troepen (live: aiFollow in fieldbattle.js): wie een automatische slag wint, verliest er maar autoLoss x zoveel als
// gemiddeld van zijn leger (gevraagd 25/12: "gelijkaardig aan de edelman, maar iets kwetsbaarder"; een edelman wacht buiten en overleeft altijd).
export const PRIEST = { aura: 5, moLoss: 0.6, rout: 15, regen: 2, per: 30, auto: 0.15, heal: [0.025, 0.03, 0.04], healMax: 4, autoLoss: 1 / 3 };

// Troepen onderweg terugroepen (turnBack in game.js): deze soorten legers kunnen omkeren zolang ze niet aankwamen of vechten.
export const RECALL_KINDS = ['attack', 'scout', 'support', 'intercept'];

// Open veldslag: een aanval op je stad onderweg tegemoet gaan. Niet meer als het leger binnen `minMs` (echte tijd) aankomt.
// Een verkenning zie je niet komen: die kan je dus niet tegemoet gaan (tot 2/1 wel).
export const INTERCEPT = { minMs: 60000, seed: 80000 };

// Katapult (live slag): brandende projectielen (onderzoek 'firestones') doen `fire`× zoveel schade aan muren, poorten en torens;
// bij een treffer op soldaten krijgt wie binnen `splash` tegels van de inslag staat `splashK` van die schade (vlammen).
// range = zo ver schiet hij op muren, poorten en torens: verder dan schutters (4,4, met taxusboog 5,4; op de muur even ver) en
// dan de hoogste toren (8, met torenkruisbogen 9). Hij komt tot op 0,9 × range van zijn doel en wijkt terug als hij dichter dan
// `keep` bij het dichtste muurstuk staat, zodat niets op de muur of erachter hem raakt. Op soldaten schiet hij `men` ver.
// Elke katapult is in een live slag een eigen regiment (je stuurt ze los van elkaar).
// Automatische slag: wint de aanvaller, dan verliest de katapult maar `safe` van wat de rest verliest (hij stond buiten bereik).
// wall = schade aan muren en poorten per schot (× de gewone schade; de stenenwerper 1,6).
export const CATAPULT = { fire: 1.5, splash: 1, splashK: 0.35, range: 10, keep: 8.4, safe: 0.4, wall: 2, men: 6 };
export function faith(units) {
  const p = (units && units.priest) || 0;
  if (p <= 0) return 0;
  let n = 0;
  for (const k of Object.keys(units)) if (k !== 'priest' && UNITS[k] && !UNITS[k].spy && !UNITS[k].noble && !UNITS[k].wallsOnly) n += units[k] || 0;
  return n > 0 ? Math.min(1, (p * PRIEST.per) / n) : 0;
}

// Edelmannen wachten buiten tot de vijand verslagen is: ze vechten niet mee (niet in de kracht van een automatische slag, niet op het
// slagveld van een live slag), ook niet wie thuis is als de stad aangevallen wordt (sinds 25/12). Wint hun leger, dan leven ze allemaal
// (na een aanval komen ze de stad in en verlagen ze de trouw); verliest het, dan sneuvelen ze allemaal.
// withoutNobles = het leger dat echt vecht; noblesAfter = de overlevenden met de edelmannen erbij (won = dit leger won).
// Ook verkenners en spionnenvangers (spy) vechten niet mee; die leven altijd, ook als hun leger verliest (sinds 2/1).
export function withoutNobles(units) {
  if (!units || !(units.noble || SPY_UNITS.some((k) => units[k]))) return units || {};
  const out = soldiers(units);
  delete out.noble;
  return out;
}
export function noblesAfter(left, init, won) {
  const n = (init && init.noble) || 0;
  const out = n > 0 ? { ...left, noble: won ? n : 0 } : left;
  const safe = spies(init);
  return Object.keys(safe).length ? { ...out, ...safe } : out;
}

// Eenheden die je zelf door je gebied stuurt (echte tijd: dit is je eigen terrein, er zijn geen andere spelers).
export const FIELD = {
  speed: {
    villager: 1.1, spear: 1.1, sword: 1.0, archer: 1.1, scout: 2.4, rider: 2.0, knight: 1.6, ram: 0.6, catapult: 0.5,
    chariot: 2.2, camel: 1.8, hoplite: 1.0, peltast: 1.3, samurai: 1.1, yabusame: 2.1, lionguard: 1.0, stonethrower: 0.6, elephant: 0.9, immortal: 1.1,
    chukonu: 1.1, firelancer: 2.1, janissary: 1.0, bombard: 0.45, berserker: 1.25, huskarl: 1.05,
    noble: 0.8, priest: 1.0,
  }, // tegels per seconde
  vision: { villager: 2.6, scout: 5, rider: 3.6, knight: 3.4, chariot: 3.6, camel: 3.6, yabusame: 4, elephant: 3.8, firelancer: 3.6 }, // tegels; anders 3
  maxGroups: 8,
  joinReach: 2.5, // zit je aan maxGroups, dan gaan groepen die zo dicht bij elkaar staan (tegels) samen als er plaats nodig is (fieldRoom)
  chopMs: 12000, // bos kappen duurt 12 echte seconden per boom
  chopWood: 25,
  clearReach: 3, // tot zoveel ringen voorbij het bouwvierkant kan je bos kappen
  homeSight: 3.2, // zo ver (tegels) rond je bouwgrond en je muren zie je altijd; daarbuiten begint de oorlogsmist
  // wilde bronnen: zoveel keer zo snel als een dorpeling in de stad (molen en gildehuis tellen mee). Ze raken op, je moet
  // ze eerst vinden en de dorpelingen laten hun werk in de stad liggen, dus moet het duidelijk lonen.
  gatherEff: 3,
  aggro: 3.4, // wie zo dicht bij het barbarenkamp komt, wordt meteen aangevallen (tegels)
  armorK: 40, // schade x armorK / (armorK + verdediging)
  fightPace: 1.5, // gevechten in je gebied iets trager dan de ruwe aanvalssnelheid: beter te volgen
};

// Gevechten in je eigen gebied (skirmish.js), sinds 30/12 met echte plaatsen: iedereen staat, loopt en slaat apart. Wie van ver schiet,
// kan dus schieten, wegstappen terwijl hij herlaadt en opnieuw schieten ('kiten', gevraagd 30/12). Een vijand die je even met rust laat,
// houdt zijn wonden: pas na healMs zonder treffer is hij weer gezond (wie dood is, blijft dood).
//   tick       alles gebeurt op vaste tikken van zoveel ms (de klok van de server): browser en server rekenen exact hetzelfde uit
//   near       zo dicht (tegels) bij het doelwit van een aanval gaan je soldaten elk apart vechten
//   run        in een gevecht lopen je soldaten zoveel sneller dan op weg (FIELD.speed): een boogschutter haalt dan 1,43
//   speed      zo snel zijn het dier en de barbaren (tegels per seconde): iets trager dan een boogschutter, sneller dan de meeste zwaardvechters
//              onderweg. Een schutter die goed stuurt, blijft hen voor; staat hij te lang stil, dan halen ze hem in
//   range      zo ver schieten ze (tegels); wie hier niet staat, moet tot vlak bij de vijand (reach + de dikte van beide, zie skirmish.js)
//   aim, swing zo lang staat een schutter stil voor hij loslaat, en iemand met een zwaard of speer voor hij raakt. Loop je eerder weg,
//              dan gaat de slag niet door (maar je verliest er ook geen herlaadtijd mee)
//   foeSwing   zo lang haalt een dier of een barbaar uit. Stapt een schutter in die tijd weg (verder dan het bereik + slack tegels), dan slaat de
//              vijand in het ijle ('Mis!') en moet hij opnieuw uithalen. Wie zelf van dichtbij vecht, kan die klap niet ontwijken (gevraagd 30/12).
//              rest = na zijn slag staat hij even stil
//   guard      soldaten zonder aanvalsbevel slaan een vijand die zo dicht komt; join = een groep die niets doet, helpt vanaf hier mee
//   sight      zo ver jaagt een vijand; giveUp = zo lang na de laatste klap (van eender wie) geeft hij de jacht op als hij verder dan
//              `home` tegels van huis is (vlak bij huis blijft hij proberen)
//   shun       kan hij niet bij je (een dichte muur, water rondom), dan trekt hij zich zo lang niets meer van je pijlen aan
//   idle       gebeurt er zo lang niets, dan is het gevecht gedaan (vangnet)
// Rekentijd (de server heeft ±10 ms per verzoek, en net gestart gaat alles er tien keer trager):
//   big        met meer man dan dit (beide kanten samen) duurt een tik dubbel zo lang
//   work       zoveel werk (tikken x man) doet de server hooguit in één verzoek: het spel stuurt daarom om de syncMs (of vaker bij een groot
//              gevecht, syncEvery) een seintje, en een peiling rekent gevechten helemaal niet uit (dat doet de browser). Is er toch meer bij
//              te rekenen (het spel ging dicht, en iemand valt je stad aan), dan beslist een korte formule (quickFight) in plaats van alle tikken
export const SKIRMISH = {
  v: 2, tick: 100, slow: 500, near: 5.5, run: 1.3, speed: { boar: 1.1, barbarian: 1.05 },
  range: { archer: 4, peltast: 3.2, yabusame: 3.8, chukonu: 3.7, janissary: 4.2, stonethrower: 5, catapult: 5, bombard: 5 },
  aim: 500, swing: 300, foeSwing: 400, slack: 0.35, rest: 350, reach: 0.42,
  guard: 1.7, join: 3.2, wake: 1.5, sight: 9, giveUp: 7000, home: 6, shun: 8000, idle: 45000,
  big: 60, work: 2000, syncMs: 6000,
  healMs: 5 * 60000,
};

// De wildernis: wilde dieren, een barbarenkamp en wilde bronnen.
// Wild: elk volk heeft een eigen dier in zijn gebied (sleutel 'boar' in de staat van de stad: van toen het overal een everzwijn
// was). Enkel naam en uitzicht verschillen (beastmodels.js); kracht, buit en terugkeer zijn voor iedereen gelijk.
// Soldaten doden het, daarna moet een groep (soldaten of een dorpeling) het nog slachten (cutMs echte tijd) voor het voedsel.
export const BEASTS = {
  egypt: { look: 'hippo', name: 'Nijlpaard', een: 'een nijlpaard', het: 'het nijlpaard', dat: 'dat nijlpaard', many: 'nijlpaarden' },
  greek: { look: 'ibex', name: 'Steenbok', een: 'een steenbok', het: 'de steenbok', dat: 'die steenbok', many: 'steenbokken' },
  yamato: { look: 'sika', name: 'Sikahert', een: 'een sikahert', het: 'het sikahert', dat: 'dat sikahert', many: 'sikaherten' },
  babylon: { look: 'aurochs', name: 'Oeros', een: 'een oeros', het: 'de oeros', dat: 'die oeros', many: 'oerossen' },
  persia: { look: 'leopard', name: 'Perzische luipaard', een: 'een luipaard', het: 'de luipaard', dat: 'die luipaard', many: 'luipaarden' },
  chinese: { look: 'tiger', name: 'Tijger', een: 'een tijger', het: 'de tijger', dat: 'die tijger', many: 'tijgers' },
  turks: { look: 'bear', name: 'Bruine beer', een: 'een beer', het: 'de beer', dat: 'die beer', many: 'beren' },
  vikings: { look: 'elk', name: 'Eland', een: 'een eland', het: 'de eland', dat: 'die eland', many: 'elanden' },
};
export const beastOf = (civ) => BEASTS[civ] || BEASTS.greek;

export const WILD = {
  boar: { loot: { food: 250 }, respawnHours: 10, cutMs: 8000 },
  // het kamp groeit elke dag dat je het met rust laat (growPerDay, tot growMax keer zo sterk); verwoesten = opnieuw klein
  // (en een groter kamp geeft ook meer buit)
  camp: { name: 'Barbarenkamp', respawnHours: 36, loot: { food: 320, wood: 320, stone: 180, gold: 180 }, growPerDay: 0.35, growMax: 3 },
  // Overvallen op je dorp: om de checkHours een kans (chance + chancePerDay per dag dat het kamp groeit, hooguit maxChance),
  // nooit binnen quietHours na de vorige overval of het heropbouwen van het kamp; in een nieuwe stad pas na firstHours.
  // warnMs = zo lang (echte tijd) trekken de barbaren naar je dorp: zolang kan je kiezen om de slag zelf te spelen,
  // daarna gaat ze automatisch. liveMs = vangnet: een zelf gespeelde slag die nooit afgerond werd, gaat daarna automatisch.
  raid: { firstHours: 30, quietHours: 10, checkHours: 2, chance: 0.02, chancePerDay: 0.06, maxChance: 0.4, warnMs: 15 * 60000, liveMs: 30 * 60000, carry: 25, max: 60 },
  // Wilde bronnen: leeg is leeg voor goud en steen, maar wat leeft, groeit terug: regrow = [min, max] speluren nadat de bron helemaal leeg is
  // (toeval uit de seed, zie sprout in sim.js). Telkens dezelfde plek en dezelfde voorraad. gone/back = wat er dan in het logboek komt.
  deposits: {
    gold: { name: 'Goudader', res: 'gold', amount: 500 },
    stone: { name: 'Rotswand', res: 'stone', amount: 600 },
    wood: { name: 'Oud eikenbos', res: 'wood', amount: 800, regrow: [36, 72], gone: 'Het oude eikenbos is gekapt. De eikels liggen al in de grond: het groeit terug.', back: 'Het eikenbos is teruggegroeid: er valt weer hout te kappen.' },
    food: { name: 'Bessenstruiken', res: 'food', amount: 600, regrow: [24, 48], gone: 'De bessenstruiken zijn kaalgeplukt. Geef ze wat tijd: ze groeien terug.', back: 'De bessenstruiken hangen weer vol: tijd om te plukken.' },
  },
};

// Vondsten: kleine extraatjes die af en toe rond je stad opduiken en die een dorpeling kan oogsten.
export const BONUS = {
  kinds: {
    sheep: { name: 'Verdwaald schaap', res: 'food', amount: 90 },
    tree: { name: 'Eik vol brandhout', res: 'wood', amount: 90 },
    stone: { name: 'Losse rotsblokken', res: 'stone', amount: 70 },
    gold: { name: 'Glinsterende goudader', res: 'gold', amount: 55 },
    present: { name: 'Verloren cadeau', res: 'food', amount: 60 }, // enkel tijdens het kerstverhaal (XMAS), nooit vanzelf
  },
  order: ['sheep', 'tree', 'stone', 'gold'],
  weights: [0.3, 0.3, 0.22, 0.18],
  ageBonus: 0.6, // +60% per tijdperk boven het eerste
  maxNodes: 4, // nooit meer dan zoveel tegelijk
  maxHarvesters: 3, // zoveel dorpelingen mogen tegelijk op pad
  firstMinutes: 10, // eerste vondst (spelsnelheid 1)
  minMinutes: 35, // tijd tussen twee vondsten (spelsnelheid 1)
  maxMinutes: 100,
  gatherMs: 6000, // echte seconden: oogsten blijft een snel klikmomentje, ook bij lage spelsnelheid
  walkTilesPerSec: 0.9,
};

// Muren in de automatische slag (resolveBattle in battle.js). wall = het muurniveau dat telt (effectiveWall: lager als de muur
// beschadigd is, 30% met een gat). Belegeringstuig heft een deel op: wallEff = wall - rammen / ramsPerWallLevel (een katapult
// of stenenwerper telt als 2 rammen, de bombarde als 5). Voetvolk hakt traag op een poort: footPerRam soldaten = één ram
// (ruiters de helft), hooguit footRams (er staat maar zoveel volk tegelijk aan een poort).
//   wallFlat / wallBonus   de verdediging krijgt + wallFlat x wallEff en daarna x (1 + wallBonus x wallEff)
//   wallAtk                zonder (genoeg) belegeringstuig verliest de aanval per soort dit deel per overblijvend niveau:
//                          ruiters kunnen niets tegen een muur, voetvolk moet een poort openhakken, schutters schieten er nog over.
//                          Belegeringstuig zelf niet; hooguit wallMaxPen (bij muur 5 zonder rammen: ruiters ±x0,6, voetvolk ±x0,73)
// Belegeringstuig dat over is als de hele muur opgeheven is, beukt op de torens: elke ram schakelt ramTower torenniveaus uit (een
// katapult 2, ...), samen hooguit towerMaxCut van de torens (ze schieten tot ze vallen). Zo gemeten in de live slag: 8 extra rammen
// tegen 4 torens van niveau 5 = ±20 zwaardvechters minder nodig, nog meer rammen helpen amper.
// De winnaar verliest samen lossExponent-gewijs (D/A), maar verdeeld over zijn soorten volgens hun kwetsbaarheid tegen net deze vijand
// (lossSpread in battle.js), hooguit lossSpread keer meer of minder dan gemiddeld.
// Wint de aanvaller, dan verliest de muur 'levens' (wallHit, in % van een niveau, zie damageWall in sim.js): wallWear voor de
// bestorming + ramWear per overlevende ram (en het hakken van het voetvolk), samen hooguit maxWallDamage niveaus: zonder rammen
// ±21%, met 6 rammen ±93% (bijna een niveau). Per 3 overlevende rammen ligt er ook een muurstuk in puin (een bres, de eerste al met 1 ram,
// hooguit maxBreaches). Een live slag: zie fieldResult in game.js.
// ramsPerMonument: zoveel overlevende rammen beschadigen het monument als er geen muur meer tussen staat.
export const COMBAT = {
  smithyBonus: 0.05,
  wallFlat: 40,
  wallBonus: 0.12,
  villagerDef: 3,
  ageDef: 50,
  lossExponent: 1.5,
  ramsPerWallLevel: 1,
  footPerRam: 25,
  footRams: 0.5,
  wallAtk: { inf: 0.06, cav: 0.09, rng: 0.03 },
  wallMaxPen: 0.6,
  ramTower: 1,
  towerMaxCut: 0.5,
  lossSpread: 3,
  wallWear: 15,
  ramWear: 12,
  tileWear: 15, // live slag: % levens per muurstuk dat de aanvaller (in totaal) kapotsloeg
  maxWallDamage: 2,
  maxBreaches: 4,
  ramsPerMonument: 6,
};
// Staat van de muur ('levens', s.wallHp in %, zie sim.js): zakt na een verloren verdediging; op 0% verliest de muur een niveau.
// Herstelt vanzelf (regen % per speluur) of sneller voor grondstoffen (s.wallFix): 100% herstel kost cost x de prijs van het huidige
// niveau (met alle muurstukken, wallUpCost) en duurt even lang als dat niveau bouwen; ze wordt geleidelijk sterker. Een beschadigde muur telt als een lager niveau (niveau - 1 + staat) en heeft in een live
// slag minder levens per muurstuk. Een niveau dat in een slag verloren ging (s.wallTop = tot waar ze ooit stond), bouw je terug
// voor rebuild x de prijs: anders kost één gewonnen aanval met rammen de verdediger tienduizenden grondstoffen.
// rubble = zoveel speluren blijft het puin van een kapotte muur liggen (s.rub): zolang kan je de bres met één knop dichten, en
// kan je geen muurstukken verplaatsen (anders schuif je er gratis en meteen een ander stuk in).
export const WALL_HP = { regen: 4, cost: 0.25, live: 0.4, rebuild: 0.4, rubble: 24 };

// Roverskampen op de wereldkaart (functions/lib/game.js: attackCamp, spawnCamp). Een verslagen kamp verdwijnt van de kaart en
// meteen slaan elders nieuwe rovers (van hetzelfde niveau) hun tenten op. Hoe langer niemand het kamp verslaat, hoe groter
// (troepen) en vooral hoe rijker (buit) het wordt: de buit groeit sneller dan de troepen, dus wachten loont, maar een ander
// kan je voor zijn. Wie wint, neemt de hele schat mee (op de karren van de rovers), niet enkel wat zijn troepen dragen.
// Alle tijden in speltijd (x de snelheid van de wereld).
//   grow/growMax   troepen: +20% per dag sinds het ontstaan, hooguit x2,5 (na 7,5 dagen)
//   loot/lootMax   buit: +50% per dag, hooguit x5 (na 8 dagen)
//   healHours      wie een aanval afslaat, vult zijn gesneuvelde rovers in zoveel uur weer aan (en houdt de uitrusting
//                  van de gesneuvelde aanvallers: die komt bij de buit)
//   newHours       zo lang staat 'nieuw' bij een kamp
//   minTown/minCamp/minHill  een nieuw kamp: zo ver van steden, andere kampen en de heuvelstad
//   near           niveau 1-2: [min, max] tegels van een van de zwakste steden (rovers zoeken zwakke prooien)
//   farTown        niveau 3-5: minstens zo ver van elke stad; center = hoe dicht bij het midden (deel van de halve kaart)
export const CAMP = {
  grow: 0.2, growMax: 2.5,
  loot: 0.5, lootMax: 5,
  healHours: 6,
  newHours: 3,
  minTown: 4, minCamp: 3.5, minHill: 3,
  near: { 1: [5, 9], 2: [6.5, 12] },
  farTown: 8,
  center: { 3: 1, 4: 0.45, 5: 0.25 },
  levels: [1, 2, 3, 4, 5],
};

export const TEAM_NAMES = ['Huis van de Eik', 'Wolvenclan', 'Orde van de Valk', 'Bergkoningen',
  'Hertenbond', 'Rozenwacht', 'IJzeren Beer', 'Zonen van de Zee'];
export const TEAM_COLORS = ['#d64545', '#3f7fd9', '#3fae5a', '#e0b020', '#9455d1', '#e07a2a', '#2cb5b0', '#d6589a'];
export const MAX_TEAMS = 8;
// kleuren voor clans die spelers zelf stichten (bij het verlaten van een clan): de meest verschillende vrije kleur
export const CLAN_COLORS = [...TEAM_COLORS, '#8d5a2b', '#5c6bc0', '#7cb342', '#b0306a', '#00897b', '#f06292', '#6d4c41', '#546e7a', '#b8860b', '#5e2a84', '#1b5e20', '#9e9d24'];

// Clans wisselen, verraad en privéberichten (functions/lib/clan.js)
export const CLAN = {
  maxMembers: 4, // zoveel leden mag een clan hebben (of de teamgrootte van de wereld als die groter is)
  switchMs: 6 * 3600000, // na een wissel van clan (verlaten of toetreden) zo lang wachten voor de volgende (echte tijd)
  inviteMs: 3 * 24 * 3600000, // uitnodigingen en verzoeken vervallen na zoveel tijd
  traitorMs: 3 * 24 * 3600000, // zo lang na een aanval op een clanlid kan de clan de verrader buitenzetten
  nameMin: 3,
  nameMax: 24,
};

// Vriendschappelijke slag tussen clanleden (functions/lib/friendly.js): een uitdaging met je huidige leger, in de echte stad
// van de verdediger, zonder gevolgen (echte tijd).
//   inviteMs: zo lang kan je clanlid antwoorden.
//   waitMs: na het aanvaarden wacht de slag zo lang op de uitdager (de opstelling staat stil); is hij er dan nog niet, dan leidt
//           de computer zijn troepen (hij kan het later nog overnemen). Wie al in de slag zit, kan ook eerder 'niet wachten' kiezen.
//   staleMs: zolang de slag nog op iemand wacht, rondt de server haar pas na zo lang zonder kijkers automatisch af.
export const FRIENDLY = { inviteMs: 15 * 60000, waitMs: 3 * 60000, staleMs: 3 * 60000 };

export const WORLD_SIZE = 56;
export const CAMP_EXTRA = 12; // naast de 3 kampen rond elk startgebied

// tradeGapMs: naar eenzelfde speler hooguit één karavaan per zoveel tijd (echte tijd, ook voor bots)
// Handelaars rekenen in arbeid (tradeRate in sim.js): voor wat één dorpeling in een uur van X maakt, krijg je rate + ratePerLevel
// per niveau van wat hij in dat uur zelf van Y gemaakt had. Altijd minder dan 1, dus zelf verzamelen loont altijd meer dan ruilen.
// logMax: zoveel ruilen met de handelaars onthoudt een stad (de ruilgeschiedenis, s.trades)
export const MARKET = { rate: 0.6, ratePerLevel: 0.07, shipPerLevel: 1000, merchantSpeed: 12, tradeGapMs: 8 * 3600000, logMax: 30 };

// ---------- Academie: onderzoek ----------
// Een raster van 4 soorten x 3 rijen. Rij r vraagt Academie niveau r (= tijdperk r + 2) en het onderzoek ervoor
// in dezelfde soort. Geen ruwe kracht (dat doet de smidse): elk onderzoek verandert hoe je troepen vechten. In een automatische
// slag (waar niemand beweegt) wordt dat een beetje meer kracht voor die soort troepen, of voor je muur en torens.
// Elk onderzoek voor de strijd werkt in beide soorten slag:
// - live = wat het doet in een live slag (fieldbattle.js, TK()), autoTxt = wat het doet in een automatisch uitgerekende slag;
//   beide staan bij het onderzoek in de Academie (ui.js). note = iets buiten de slag (hoefijzers op de wereldkaart).
// - auto = de getallen voor de automatische slag (techMods in battle.js): atk = soort sterker tegen iedereen, def = soort sterker
//   tegen één soort vijand, voor aanvaller en verdediger even veel; burn = torens van de vijand zwakker als je aanvalt met die
//   troepen (rng = schutters, art = geschut); towers/wall/rams = torens, muur en poorten van de verdediger; siegeWalls = geschut
//   breekt muren sneller af. Pas je een getal aan, pas dan ook autoTxt aan (een test controleert de percentages).
// Belegering heeft 2 rijen: de katapult (belegwerkplaats) en daarna brandende projectielen.
// Geloof heeft enkel rij 2 (Academie niveau 2 = Gildentijd, zoals de kathedraal): Geneeskunde voor de priesters (heal, zie healPer).
// Handel heeft 2 rijen: grotere karavanen (ship = extra deel bovenop MARKET.shipPerLevel, zie shipMax); desc = wat het doet.
export const TECH_LINES = {
  inf: { name: 'Voetvolk' }, rng: { name: 'Schutters' }, cav: { name: 'Ruiterij' }, town: { name: 'Stad' }, siege: { name: 'Belegering' },
  faith: { name: 'Geloof' }, trade: { name: 'Handel' },
};
export const TECH_LINE_IDS = ['inf', 'rng', 'cav', 'town', 'siege', 'faith', 'trade'];
const T1 = { food: 800, wood: 600, gold: 900 };
const T2 = { food: 2400, wood: 2000, gold: 3200 };
const T3 = { food: 6000, wood: 5000, stone: 2000, gold: 8000 };
export const TECHS = {
  shieldwall: { line: 'inf', row: 1, name: 'Schildmuur', cost: T1, time: 2 * 3600, auto: { def: { inf: { rng: 0.3 } } },
    live: 'Voetvolk in blok of linie sluit de schilden: 20% minder schade van pijlen en torens.',
    autoTxt: 'Voetvolk 30% sterker tegen schutters, als aanvaller en als verdediger. Valt je voetvolk aan, dan doen de torens ook minder (tot 30%).' },
  drill: { line: 'inf', row: 2, name: 'Krijgsdrill', cost: T2, time: 5 * 3600, auto: { def: { inf: { inf: 0.08, cav: 0.08 } } },
    live: 'Voetvolk doet 7% meer schade, staat 20% sneller in formatie en verliest een kwart minder moed.',
    autoTxt: 'Voetvolk 8% sterker tegen voetvolk en ruiterij, als aanvaller en als verdediger.' },
  warcry: { line: 'inf', row: 3, name: 'Strijdkreet', cost: T3, time: 10 * 3600, auto: { atk: { inf: 0.1 } },
    live: 'Voetvolk doet 7% meer schade, en elke stormloop kost de vijand moed (ruiters en olifanten minder dan voetvolk).',
    autoTxt: 'Voetvolk 10% sterker, als aanvaller en als verdediger.' },
  firearrows: { line: 'rng', row: 1, name: 'Vuurpijlen', cost: { wood: 900, food: 600, gold: 800 }, time: 2 * 3600, auto: { atk: { rng: 0.05 }, burn: { rng: 0.25 } },
    live: 'Brandende pijlen: 60% meer schade tegen rammen, torens, muren en poorten.',
    autoTxt: 'Schutters 5% sterker, als aanvaller en als verdediger. Val je aan met schutters, dan zijn de torens van de vijand 25% zwakker.' },
  yew: { line: 'rng', row: 2, name: 'Taxusboog', cost: T2, time: 5 * 3600, auto: { atk: { rng: 0.1 } },
    live: 'Schutters schieten een tegel verder en 15% harder.',
    autoTxt: 'Schutters 10% sterker, als aanvaller en als verdediger.' },
  volley: { line: 'rng', row: 3, name: 'Pijlenregen', cost: T3, time: 10 * 3600, auto: { atk: { rng: 0.15 } },
    live: 'Schutters schieten 25% sneller.',
    autoTxt: 'Schutters 15% sterker, als aanvaller en als verdediger.' },
  horseshoes: { line: 'cav', row: 1, name: 'Hoefijzers', cost: { food: 1000, wood: 300, gold: 900 }, time: 2 * 3600, auto: { atk: { cav: 0.05 } },
    live: 'Ruiterij is 10% sneller in de slag.',
    autoTxt: 'Ruiterij 5% sterker, als aanvaller en als verdediger.',
    note: 'Op de wereldkaart rijdt ruiterij 10% sneller (een leger gaat zo snel als zijn traagste soldaat).' },
  lances: { line: 'cav', row: 2, name: 'Lansen', cost: T2, time: 5 * 3600, auto: { atk: { cav: 0.1 } },
    live: 'Ruiterij doet 15% meer schade, en haar stormloop is nog eens 25% sterker.',
    autoTxt: 'Ruiterij 10% sterker, als aanvaller en als verdediger.' },
  flank: { line: 'cav', row: 3, name: 'Flankrit', cost: T3, time: 10 * 3600, auto: { atk: { cav: 0.1 } },
    live: 'Ruiterij doet 15% meer schade. Valt ze aan in de flank of de rug, dan is ook de extra schade 50% groter: in de rug +75% in plaats van +50%, in de flank +30% in plaats van +20%.',
    autoTxt: 'Ruiterij 10% sterker, als aanvaller en als verdediger.' },
  pitch: { line: 'town', row: 1, name: 'Kokende pek', cost: { food: 500, wood: 900, stone: 800, gold: 500 }, time: 2 * 3600, auto: { wall: 0.5 },
    live: 'Wie aan je poort staat, krijgt om de 2 seconden kokende pek over zich heen (4 schade per soldaat).',
    autoTxt: 'Als verdediger: je muur telt een half niveau hoger (als je een muur hebt).' },
  xbow: { line: 'town', row: 2, name: 'Torenkruisbogen', cost: { food: 1500, wood: 2500, stone: 3000, gold: 2500 }, time: 5 * 3600, auto: { towers: 0.2 },
    live: 'Wachttorens schieten een tegel verder en 20% harder.',
    autoTxt: 'Als verdediger: je wachttorens zijn 20% sterker.' },
  catapult: { line: 'siege', row: 1, name: 'Katapult', cost: { wood: 1400, stone: 700, gold: 900 }, time: 3 * 3600, auto: {},
    live: 'Je belegwerkplaats bouwt katapulten: ze schieten van op afstand muren, poorten en torens kapot.',
    autoTxt: 'Katapulten vechten mee en breken de muur af (een katapult telt als 2 rammen). Win je tegen een muur, dan verliezen ze minder dan de rest.' },
  firestones: { line: 'siege', row: 2, name: 'Brandende projectielen', cost: { food: 1200, wood: 3000, stone: 1500, gold: 2500 }, time: 5 * 3600,
    auto: { burn: { art: 0.15 }, siegeWalls: 0.5 },
    live: 'Katapulten slingeren brandende keien: 50% meer schade aan muren, poorten en torens, en de vlammen raken ook wie ernaast staat.',
    autoTxt: 'Als aanvaller met geschut: het breekt de muur 50% sneller af en de torens van de vijand zijn 15% zwakker.' },
  ironbound: { line: 'town', row: 3, name: 'IJzerbeslag', cost: { food: 3000, wood: 5000, stone: 8000, gold: 6000 }, time: 10 * 3600, auto: { rams: 0.67 },
    live: 'Poorten hebben 50% meer levens: ze houden langer stand tegen rammen en soldaten.',
    autoTxt: 'Als verdediger: je muur houdt 50% langer stand tegen rammen, geschut en voetvolk.' },
  healing: { line: 'faith', row: 2, name: 'Geneeskunde', cost: { food: 3000, wood: 1500, gold: 3500 }, time: 5 * 3600, auto: { heal: 0.01 },
    live: 'Win je, dan verzorgt elke priester die overleeft nog eens 1% van je gesneuvelden extra (hooguit 4 priesters tellen).',
    autoTxt: 'Precies hetzelfde: 1% extra per priester. Met een kathedraal op niveau 3 geven 4 priesters zo 20% van je gesneuvelden terug.' },
  carts: { line: 'trade', row: 1, name: 'Grote karren', cost: { food: 600, wood: 1200, gold: 600 }, time: 2 * 3600, auto: {}, ship: 0.5,
    desc: 'Je karavanen rijden met grotere karren: 50% meer grondstoffen per karavaan.' },
  oxwagons: { line: 'trade', row: 2, name: 'Ossenwagens', cost: { food: 1800, wood: 3000, stone: 600, gold: 2000 }, time: 5 * 3600, auto: {}, ship: 0.5,
    desc: 'Zware wagens met een span ossen: nog eens 50% meer per karavaan (samen dubbel zoveel als zonder onderzoek).' },
};
// Hoe sterk het onderzoek is in een live slag (fieldbattle.js). Zo gekozen dat alle onderzoek van een soort live ongeveer evenveel
// oplevert, zoals in de automatische slag (gemeten 23/12/2026: vroeger voetvolk +25%, schutters +8%, ruiterij +1%; nu elk ±+20%):
//   shield  schade van pijlen en torens op voetvolk met Schildmuur     inf     schade van voetvolk, per onderzoek (Krijgsdrill, Strijdkreet)
//   warcry  moed die een stormloop te voet de vijand kost (gedeeld door de plaats die de getroffene in de bevolking inneemt)
//   yew     schade van schutters met Taxusboog     volley  tijd tussen twee schoten met Pijlenregen
//   cav     schade van ruiterij, per onderzoek (Lansen, Flankrit)     charge, flank  extra bij een stormloop en in de flank
export const TECH_LIVE = { shield: 0.8, inf: 1.07, warcry: 1.5, yew: 1.15, volley: 0.8, cav: 1.15, charge: 1.25, flank: 1.5 };
export const TECH_IDS = Object.keys(TECHS);
export const techAt = (line, row) => TECH_IDS.find((id) => TECHS[id].line === line && TECHS[id].row === row);
// hoeveel onderzoeken van een soort klaar zijn (0-3): bepaalt ook hoe de troepen eruitzien
export const techTier = (tech, line) => { let n = 0; for (let r = 1; r <= 3; r++) if (tech && tech[techAt(line, r)]) n = r; else break; return n; };
export const hasTech = (tech, id) => !!(tech && tech[id]);
// Welk deel van de gesneuvelden één priester na een gewonnen slag verzorgt: volgens de kathedraal en het onderzoek
// Geneeskunde van wie de slag voert. Staat er (nog of weer) geen kathedraal, dan zoals op niveau 1. In een stad geldt de
// kathedraal van de gastheer ook voor de versterking (zoals zijn smidse en onderzoek).
export const healPer = (cathedral, tech) => PRIEST.heal[Math.max(1, Math.min(PRIEST.heal.length, cathedral || 1)) - 1]
  + (hasTech(tech, 'healing') ? TECHS.healing.auto.heal : 0);
// ---------- elite-upgrades (gevraagd 2/1/2027) ----------
// In de Kroontijd kiest elk volk één van vier upgrades: per elite-eenheid een aanvallende (att) en een verdedigende (def). De keuze is
// definitief; ze staat in de stad als s.tech.elite = id, zodat ze overal meereist waar het onderzoek meereist.
// Ze werkt enkel in een live slag en enkel voor wie zelf bestuurt ("Enkel voor wie zelf bestuurt he"): zie UP() in fieldbattle.js. Leidt de
// computer je troepen, is het een automatische slag of een replay, dan doet ze niets. resolveBattle kent ze niet.
// fx = wat ze doet (fieldbattle.js); schade x zoveel, tenzij anders vermeld:
//   dmg   op soldaten                 vs { soort: x }   op dat soort vijand        pierce   zo'n deel van het pantser telt niet
//   form  in Linie of Blok            lead  als aanvaller (schade en pantser)      hold     als verdediger, in plaats van defMult
//   blood tot zoveel extra hoe zwaarder gewond (1 = dubbel)                         moHit    moed die elke treffer de vijand kost (per plaats)
//   range tegels verder   menRange / wallRange  bereik op soldaten / op muren en torens     rate  tijd tussen twee schoten     load  ms voor het eerste schot
//   walls telt als zoveel stormrammen   ball { r, k }  inslag rond het doelwit    splash { r, k }  een gewone klap raakt ook wie ernaast staat
//   more  het salvo raakt nog een tweede buur, met zoveel van de schade           volley { r, ms, dmg }  een pijl om de zoveel ms zolang er niemand vlakbij is
//   charge / fire { r, k }  extra stormloop / vlammen bij een stormloop, hooguit om de cool tikken (van 100 ms)
//   taken / melee / miss / from { soort: x }   schade die ze zelf krijgen: van alles / van dichtbij / van pijlen, stenen en torens / van dat soort
//   steady  niet te flankeren in Linie of Blok     nocharge  een stormloop op hen is een gewone klap     brave  vlucht nooit
//   heal  levens per seconde terug      tough  deel van de gesneuvelden dat na de slag nog leeft     speed  looptempo op het slagveld
//   scare { r, fear, k }  vijandelijke ruiters binnen r zijn bang (fear, zoals bij een olifant) en doen k x de schade
//   cover { r, k }   eigen regimenten binnen r krijgen k x de schade van pijlen, stenen en torens
//   slow { k, ms, hit }   wie geraakt is, loopt zo lang k x zo snel en doet hit x de schade
// gain = hoeveel sterker de eenheid er gemiddeld van wordt (gemeten 2/1/2027: legers van gelijke waarde tegen alle andere elite en de
// gewone troepen, computer tegen computer, alle onderzoek; zie context.md). Pas je een getal aan, meet dan opnieuw (tests/eliteup.test.js
// bewaakt de grenzen) en ook met een speler die goed stuurt: wat afhangt van een stormloop of van wegrijden wordt in goede handen veel sterker.
export const ELITE_UP = { age: 5, academy: 3, smithy: 5, cost: { food: 20000, wood: 15000, stone: 10000, gold: 25000 }, time: 24 * 3600 };
const upgrade = (unit, kind, name, gain, fx, desc) => ({ unit, kind, name, gain, fx, desc });
export const UPGRADES = {
  chariot_att: upgrade('chariot', 'att', 'Zeiswielen', '±14% sterker', { splash: { r: 0.9, k: 0.15 } },
    'Messen aan de wielen: elke klap raakt ook wie naast het doelwit staat, met 15% van de schade.'),
  chariot_def: upgrade('chariot', 'def', 'Schilddrager', '±13% sterker', { from: { inf: 0.68 }, taken: 0.85 },
    'Een derde man met een groot schild: ruim 40% minder schade van voetvolk en 15% minder van al de rest.'),
  camel_att: upgrade('camel', 'att', 'Khopesh', '±9% sterker', { vs: { inf: 1.5 } },
    'Het sikkelzwaard van de farao\'s: 50% meer schade tegen voetvolk, waar een kameel het anders moeilijk mee heeft.'),
  camel_def: upgrade('camel', 'def', 'Paardenschrik', '±13% sterker', { scare: { r: 4, fear: 0.3, k: 0.75 }, taken: 0.85 },
    'Vijandelijke ruiters binnen 4 tegels worden bang: ze verdedigen 30% slechter en doen 25% minder schade. Zelf krijgt hij 15% minder schade.'),
  hoplite_att: upgrade('hoplite', 'att', 'De grote duw', '±13% sterker', { form: 1.33 },
    'Schouder aan schouder duwen: 33% meer schade zolang ze in Linie of Blok vechten.'),
  hoplite_def: upgrade('hoplite', 'def', 'Gesloten falanx', '±13% sterker', { steady: 1, nocharge: 1, melee: 0.77 },
    'In Linie of Blok niet te flankeren. Een stormloop op hen is een gewone klap, en van dichtbij krijgen ze 23% minder schade.'),
  peltast_att: upgrade('peltast', 'att', 'Verre worp', '±13% sterker', { range: 1, taken: 0.83 },
    'Werpt een tegel verder, en krijgt dankzij de losse opstelling 17% minder schade.'),
  peltast_def: upgrade('peltast', 'def', 'Lange speren', '±13% sterker', { vs: { cav: 1.4 }, from: { cav: 0.72 } },
    'De speren van Iphikrates: 40% meer schade tegen ruiterij en 28% minder schade van ruiterij.'),
  samurai_att: upgrade('samurai', 'att', 'Eerste snede', '±15% sterker', { charge: 4.5, cool: 200 },
    'Trekken en snijden in één beweging: de eerste klap na een aanloop is ruim vier keer zo hard. Hooguit om de 20 seconden.'),
  samurai_def: upgrade('samurai', 'def', 'Bushido', '±16% sterker', { brave: 1, taken: 0.79 },
    'Vlucht nooit, hoe slecht het ook gaat, en krijgt 21% minder schade.'),
  yabusame_att: upgrade('yabusame', 'att', 'Fluitende pijlen', '±13% sterker', { moHit: 0.4 },
    'Pijlen die huilen in de lucht: elke treffer kost de vijand moed, dus hij slaat sneller op de vlucht.'),
  yabusame_def: upgrade('yabusame', 'def', 'O-yoroi', '±15% sterker', { taken: 0.75 },
    'Het zware harnas van de bereden samoerai: 25% minder schade van alles.'),
  lionguard_att: upgrade('lionguard', 'att', 'Leeuwen van Ishtar', '±18% sterker als aanvaller', { lead: 1.35 },
    'Ook ver van huis onverschrokken: 35% meer schade en een beter pantser als je aanvalt.'),
  lionguard_def: upgrade('lionguard', 'def', 'Paleiswacht', '±20% sterker als verdediger', { hold: 1.75 },
    'De laatste wacht van de koning: 75% sterker als je verdedigt, in plaats van 30%.'),
  stonethrower_att: upgrade('stonethrower', 'att', 'Hagelschot', 'een stad veroveren lukt met een leger dat ±7% kleiner is', { ball: { r: 1.8, k: 0.6 }, menRange: 8, dmg: 3 },
    'Een lading stenen in plaats van één kei: 3 keer zoveel schade aan soldaten, ook aan wie rond de inslag staat, tot 8 tegels ver.'),
  stonethrower_def: upgrade('stonethrower', 'def', 'Lange arm', 'je stenenwerpers blijven veel vaker heel', { wallRange: 10, rate: 0.7, miss: 0.65 },
    'Schiet van 10 tegels ver op muren, poorten en torens, dus buiten bereik van de schutters. Herlaadt 30% sneller en krijgt 35% minder schade van pijlen en torens.'),
  elephant_att: upgrade('elephant', 'att', 'Muurbreker', '12 olifanten openen een poort in een halve minuut', { walls: 1 / 6 },
    'Beukt muren en poorten: 6 olifanten tellen als 1 stormram. Doet niets in open veld.'),
  elephant_def: upgrade('elephant', 'def', 'Schubbenpantser', '±16% sterker', { miss: 0.5, melee: 0.93 },
    'Een kleed van metalen schubben: de helft minder schade van pijlen, kogels en torens, en 7% minder van dichtbij.'),
  immortal_att: upgrade('immortal', 'att', 'Boog op de rug', '±14% sterker', { volley: { r: 3.5, ms: 1800, dmg: 31 } },
    'Schiet onderweg pijlen, tot 3,5 tegels ver, tot de vijand vlakbij is. Daarna vecht hij met zijn speer.'),
  immortal_def: upgrade('immortal', 'def', 'De Tienduizend', '±12% sterker', { tough: 0.5 },
    'Voor elke gevallen man staat er een nieuwe klaar: na de slag leeft de helft van de gesneuvelden nog, in plaats van 30%.'),
  chukonu_att: upgrade('chukonu', 'att', 'Dubbel magazijn', '±13% sterker', { more: 0.55 },
    'Nog meer pijlen per salvo: het raakt twee buren van het doelwit in plaats van één.'),
  chukonu_def: upgrade('chukonu', 'def', 'Gifpijlen', '±12% sterker', { slow: { k: 0.7, ms: 3000, hit: 0.55 } },
    'Wie geraakt is, loopt 3 seconden lang 30% trager en doet bijna de helft minder schade.'),
  firelancer_att: upgrade('firelancer', 'att', 'Vuurzee', '±11% sterker', { fire: { r: 1.2, k: 1.1 }, cool: 300 },
    'De stormloop zet ook iedereen rond het doelwit in brand. Herladen duurt 30 seconden: rij in, trek terug en rij opnieuw in.'),
  firelancer_def: upgrade('firelancer', 'def', 'Lamellenpantser', '±10% sterker', { melee: 0.65 },
    'IJzeren plaatjes voor man en paard: 35% minder schade van dichtbij.'),
  janissary_att: upgrade('janissary', 'att', 'Lange loop', '±12% sterker', { range: 1, pierce: 0.7 },
    'Schiet een tegel verder, en zijn kogels gaan door 70% van het pantser in plaats van door de helft.'),
  janissary_def: upgrade('janissary', 'def', 'Wagenburg', '±13% sterker', { from: { cav: 0.72 }, nocharge: 1, taken: 0.95 },
    'Achter een kring van wagens: een stormloop op hen is een gewone klap, en ruiters doen ruim 30% minder schade.'),
  bombard_att: upgrade('bombard', 'att', 'Ossenspan', 'een stad veroveren lukt met een leger dat ±11% kleiner is', { speed: 1.8, load: 3000 },
    'Zestig ossen trekken haar: bijna dubbel zo snel op het slagveld, en haar eerste schot valt al na 3 seconden in plaats van 6.'),
  bombard_def: upgrade('bombard', 'def', 'Schanskorven', 'een stad veroveren lukt met een leger dat ±7% kleiner is', { miss: 0.65, rate: 0.7 },
    'Manden vol aarde rond het kanon: 35% minder schade van pijlen, kogels en torens, en de ploeg herlaadt 30% sneller.'),
  berserker_att: upgrade('berserker', 'att', 'Bloedroes', '±15% sterker', { blood: 2.3 },
    'Hoe zwaarder gewond, hoe harder hij slaat: op halve kracht al meer dan dubbel zo hard.'),
  berserker_def: upgrade('berserker', 'def', 'Berenvel', '±14% sterker', { heal: 1.8 },
    'Geneest zijn wonden tijdens de slag drie keer zo snel. Trek hem even terug en hij staat er weer.'),
  huskarl_att: upgrade('huskarl', 'att', 'Deense bijl', '±13% sterker', { pierce: 0.5, vs: { cav: 1.1 } },
    'De lange bijl klieft schild en harnas: de helft van het pantser telt niet, en 10% meer schade tegen ruiters.'),
  huskarl_def: upgrade('huskarl', 'def', 'Schildburcht', '±14% sterker', { cover: { r: 3, k: 0.65 }, taken: 0.84 },
    'Wie binnen 3 tegels van een huiskarel staat, krijgt 35% minder schade van pijlen, stenen en torens. Zelf krijgt hij nog eens 16% minder schade.'),
};
export const UPGRADE_IDS = Object.keys(UPGRADES);
// 'janitsaar', maar 'Chu Ko Nu' blijft met hoofdletters
export const unitLow = (k) => (k === 'chukonu' ? UNITS[k].name : UNITS[k].name.toLowerCase());
export const upgradesOf = (civ) => UPGRADE_IDS.filter((id) => UNITS[UPGRADES[id].unit].civ === civ);
// de gekozen upgrade van een stad (uit haar onderzoek), of null
export const eliteOf = (tech) => (tech && Object.hasOwn(UPGRADES, tech.elite || '') ? tech.elite : null);

// hoeveel grondstoffen één karavaan meekan: per marktniveau, meer met het onderzoek Handel (Grote karren, Ossenwagens)
export const shipMult = (tech) => 1 + TECH_IDS.reduce((a, id) => a + ((tech && tech[id] && TECHS[id].ship) || 0), 0);
// buffs = s.buffs van de stad (clanuitdagingen, zie BUFFS): Grote karavanen
export const shipMax = (level, tech, buffs = null) => Math.round(MARKET.shipPerLevel * (level || 0) * shipMult(tech) * buffMult(buffs, 'ship'));

// uitzicht van de uitrusting volgens de smidse: 0 = leer en brons, 1 = ijzer en maliën, 2 = plaatharnas
export const gearOf = (smithy) => (smithy >= 5 ? 2 : smithy >= 3 ? 1 : 0);

// ---------- edelmannen, trouw en vazallen ----------
export const LOYALTY = {
  max: 100, regen: 2, // trouw per uur (bij snelheid 1)
  first: 50, // de eerste edelman op een stad met volle trouw zorgt voor extra veel onrust
  hit: [30, 30, 35], // elke volgende edelman, volgens het niveau van het Adelshof van de aanvaller (1, 2, 3)
  perAttack: 1, // zoveel edelmannen mogen mee met één aanval (en tellen): de trouw verder verlagen = een nieuwe aanval
  shieldMs: 24 * 3600000, // na een bevrijding: zo lang geen edelmannen tegen die stad
  trainSpeed: 0.7, // zolang de trouw onder max staat, traint de stad haar leger (alles behalve dorpelingen) op deze snelheid
  unrestMs: 12 * 3600000, // onrust: na elke edelman die de trouw verlaagt, herstelt ze zo lang niet (echte tijd, s.unrest)
};
// trouw die één edelman wegneemt bij een aanvaller met dit Adelshofniveau (zonder de eerste −50)
export const nobleHit = (court) => LOYALTY.hit[Math.max(1, Math.min(LOYALTY.hit.length, court || 1)) - 1];
// trouw na een gewonnen aanval met n edelmannen: hooguit LOYALTY.perAttack telt (de eerste op volle trouw −50, anders nobleHit)
export function loyaltyAfterNobles(v, n, court) {
  for (let i = 0; i < Math.min(n, LOYALTY.perAttack) && v > 0; i++) v -= v >= LOYALTY.max ? LOYALTY.first : nobleHit(court);
  return Math.max(0, v);
}
// Een vazal komt vanzelf vrij na VASSAL.ms (3 dagen, echte tijd), of eerder als een clanlid hem bevrijdt door de heer te
// verslaan. Vrijkopen kan niet.
export const VASSAL = {
  ms: 3 * 24 * 3600000, // zo lang blijft een stad vazal (echte tijd)
  maxPerLord: 2,
  tribute: 0.5, // deel van de productie
  tributeMs: 6 * 3600000, // om de zoveel tijd vertrekt een karavaan met schatting
  scoreShare: 0.2, // zoveel van de punten van je vazal tellen mee voor jou
};

// ---------- hulpfuncties ----------

const round5 = (v) => Math.max(5, Math.round(v / 5) * 5);

export function levelCost(type, level) {
  if (type === 'tc') return AGE_UP[level] ? { ...AGE_UP[level].cost } : null;
  const b = BUILDINGS[type];
  const g = b.growth || 1.7;
  const out = {};
  for (const r of RES) if (b.cost[r]) out[r] = round5(b.cost[r] * Math.pow(g, level - 1));
  return out;
}

// bouwduur in ms
export function levelTime(type, level, speed = 1) {
  const own = type !== 'tc' && BUILDINGS[type].times; // een eigen tijd per niveau (de stadsmuur)
  const base = type === 'tc' ? AGE_UP[level].time : own ? own[Math.min(own.length, level) - 1] : BUILDINGS[type].time * Math.pow(1.6, level - 1);
  return Math.max(5000, Math.round((base * 1000) / speed));
}

// welk tijdperk is nodig om een gebouw naar dit niveau te brengen
export function levelAge(type, level) {
  const b = BUILDINGS[type];
  if (type === 'tc') return level - 1;
  if (b.levelAges) return b.levelAges[Math.min(b.levelAges.length, level) - 1];
  return Math.max(b.age, Math.min(MAX_AGE, level));
}

export function unitTime(unit, buildingLevel, speed = 1) {
  const u = UNITS[unit];
  const f = Math.pow(0.85, Math.max(0, buildingLevel - 1));
  return Math.max(1000, Math.round((u.time * f * 1000) / speed));
}

export function costValue(cost) {
  let v = 0;
  for (const r of RES) v += cost[r] || 0;
  return v;
}

// ---------- zelf besturen ----------
// choiceMs: zo lang voor een leger aankomt (echte tijd) krijgen aanvaller en verdediger de vraag: zelf besturen of automatisch (melding
// op de gsm, venster en aftelbalk in het spel). Bij aankomst begint de slag meteen: niemand wacht nog. Koos iemand niets, of is hij er
// dan niet, dan vecht zijn leger automatisch.
export const COMMAND = { choiceMs: 5 * 60000 };

// ---------- oorlog moet lonen ----------
// Een dorpeling brengt ±16-30 per uur op. Een soldaat die plundert, moet per plaats in je bevolking minstens even veel
// opleveren, anders loont aanvallen niet. Daarom:
//   carry   troepen dragen meer naarmate je tijdperk stijgt (karren en lastdieren): draagvermogen x dit, per tijdperk
//           van de aanvaller (1 = Vuursteen ... 5 = Kroon)
//   bounty  krijgsbuit: wie de slag wint, raapt wapens en uitrusting op = dit deel van wat de gesneuvelde vijanden kostten
//           (aanvaller: gaat mee naar huis, bovenop wat hij draagt; verdediger: meteen in zijn opslag)
//   killPts gevechtspunten: 1 punt per zoveel (kostprijs) gedode vijanden; campKillPts idem bij roverskampen
//   lootPts 1 punt per zoveel grondstoffen die je bij een speler buitmaakt
export const WAR = { carry: [1, 2, 2.5, 3, 3.5, 4], bounty: 0.3, killPts: 25, campKillPts: 50, lootPts: 250 };
// Replay van een automatisch uitgerekende slag (achteraf bekijken, zonder zelf te besturen): zo lang na de slag te zien
export const REPLAY = { ms: 24 * 3600000 };
export const carryMult = (age) => WAR.carry[Math.max(1, Math.min(WAR.carry.length - 1, Math.floor(age) || 1))];

// krijgsbuit: frac van de kosten van deze (gesneuvelde) troepen, per grondstof
export function bountyOf(units, frac = WAR.bounty) {
  const out = { food: 0, wood: 0, stone: 0, gold: 0 };
  for (const k of Object.keys(units || {})) {
    const c = UNITS[k] && UNITS[k].cost;
    if (!c || !(units[k] > 0)) continue;
    for (const r of RES) if (c[r]) out[r] += c[r] * units[k] * frac;
  }
  for (const r of RES) out[r] = Math.floor(out[r]);
  return out;
}

export function unitValue(units) {
  let v = 0;
  for (const k of Object.keys(units || {})) if (UNITS[k]) v += costValue(UNITS[k].cost) * (units[k] || 0);
  return v;
}

export function campUnits(level) {
  const L = level;
  const u = { spear: Math.round(4 * Math.pow(L, 1.7)) };
  if (L >= 2) u.archer = Math.round(3 * Math.pow(L, 1.7));
  if (L >= 3) u.sword = Math.round(3 * Math.pow(L, 1.6));
  if (L >= 4) u.knight = Math.round(2 * Math.pow(L, 1.5));
  return u;
}

// buit van een vers kamp, per grondstof: 300 / 1400 / 3350 / 6350 / 10300 (groeit met de tijd tot x5, zie CAMP)
export function campLoot(level) {
  const v = Math.round(300 * Math.pow(level, 2.2) / 50) * 50;
  return { food: v, wood: v, stone: v, gold: v };
}

export function campBaseDef(level) {
  return 20 * level;
}

// groei van een roverskamp na zoveel speldagen: { days, troops, loot } (vermenigvuldigers)
export function roverGrowth(days) {
  const d = Math.max(0, days || 0);
  return { days: d, troops: Math.min(CAMP.growMax, 1 + CAMP.grow * d), loot: Math.min(CAMP.lootMax, 1 + CAMP.loot * d) };
}

// Een roverskamp op tijdstip t (echte ms; speed = snelheid van de wereld). st = de opgeslagen staat:
//   born   wanneer het kamp ontstond
//   hurt   { at, units }: na een afgeslagen aanval bleven deze rovers over; ze vullen aan tot het volle kamp in CAMP.healHours
//   extra  buit die erbij kwam (uitrusting van gesneuvelde aanvallers)
// Geeft { units, res, def, grow, full, healAt }: troepen nu, buit nu, vaste verdediging, groei, het volle kamp en wanneer het
// weer op volle sterkte is (0 = nu al).
export function campNow(level, st, t, speed = 1) {
  const s = st || {};
  const born = s.born == null ? t : s.born;
  const grow = roverGrowth(((t - born) * speed) / 86400000);
  const base = campUnits(level);
  const full = {};
  for (const k of Object.keys(base)) full[k] = Math.round(base[k] * grow.troops);
  let units = full;
  let healAt = 0;
  if (s.hurt && s.hurt.units) {
    const span = (CAMP.healHours * 3600000) / speed;
    const f = Math.min(1, Math.max(0, (t - s.hurt.at) / span));
    if (f < 1) {
      healAt = s.hurt.at + span;
      units = {};
      for (const k of Object.keys(full)) {
        const left = Math.min(full[k], s.hurt.units[k] || 0);
        units[k] = Math.round(left + (full[k] - left) * f);
      }
    }
  }
  const lb = campLoot(level);
  const res = {};
  for (const r of RES) res[r] = Math.floor(lb[r] * grow.loot + ((s.extra && s.extra[r]) || 0));
  return { units, res, def: Math.round(campBaseDef(level) * grow.troops), grow, full, healAt, born };
}

export function fmtDuration(ms) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p2 = (n) => String(n).padStart(2, '0');
  if (d > 0) return `${d}d ${p2(h)}u`;
  if (h > 0) return `${h}u ${p2(m)}m`;
  return `${m}:${p2(sec)}`;
}

// ---------- avondklok ----------
// Belgische tijd: UTC+1, in de zomer UTC+2 (van de laatste zondag van maart tot de laatste zondag van oktober, 1u UTC)
export function brusselsOffset(t) {
  const y = new Date(t).getUTCFullYear();
  const lastSunday = (m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay(), 1); };
  return t >= lastSunday(2) && t < lastSunday(9) ? 2 * 3600000 : 3600000;
}

// Avondklok (gevraagd 23/12/2026: 'om iedereen zijn rust te gunnen 's nachts'): op de avonden in `days` (0 = zondag) kan niemand
// nog een aanval sturen vanaf `from` tot de volgende ochtend `to` (Belgische tijd, uren in ms). Vrijdag- en zaterdagavond niet, dus ook
// zaterdag- en zondagochtend niet. Wat al onderweg is, komt gewoon aan; verkennen, versterken, karavanen, tegemoet gaan en
// terugroepen kunnen altijd.
// Sinds 28/12 enkel nog tussen echte spelers ('rovers mogen 24/7 aangevallen worden'): ze geldt voor een mars van de soort 'attack'
// waar een echte speler verdedigt (zijn stad, of de heuvelstad die spelers houden): curfewFor(t, true). Verdedigt er een computer of
// niemand (roverskamp, de Wachters, een lege heuvelstad, de Koninklijke Karavaan, de stad van een computerspeler), dan mag het altijd.
export const CURFEW = { from: 21.5 * 3600000, to: 6 * 3600000, days: [0, 1, 2, 3, 4] };
const DAY_MS = 86400000;
const fromBrussels = (local) => local - brusselsOffset(local - 3600000);
// het eerste moment vanaf t dat het in België weekdag `day` (0 = zondag) en `at` (ms na middernacht) is
export function nextWeekly(t, day, at) {
  const today = Math.floor((t + brusselsOffset(t)) / DAY_MS) * DAY_MS;
  for (let d = today; ; d += DAY_MS) { const x = fromBrussels(d + at); if (x >= t && new Date(d).getUTCDay() === day) return x; }
}
// de volgende dag (Belgische kalender) na t om `at`
export const nextDayAt = (t, at) => fromBrussels(Math.floor((t + brusselsOffset(t)) / DAY_MS) * DAY_MS + DAY_MS + at);
// het einde van de avondklok die op tijdstip t loopt, of 0 als er dan geen is
export function curfewEnd(t) {
  const local = t + brusselsOffset(t);
  const day = Math.floor(local / DAY_MS) * DAY_MS; // middernacht
  const wd = new Date(day).getUTCDay();
  if (local - day >= CURFEW.from && CURFEW.days.includes(wd)) return fromBrussels(day + DAY_MS + CURFEW.to);
  if (local - day < CURFEW.to && CURFEW.days.includes((wd + 6) % 7)) return fromBrussels(day + CURFEW.to);
  return 0;
}
// hetzelfde voor één aanval: human = verdedigt daar een echte speler?
export const curfewFor = (t, human) => (human ? curfewEnd(t) : 0);
// het begin van de eerstvolgende avondklok na t
export function nextCurfew(t) {
  const today = Math.floor((t + brusselsOffset(t)) / DAY_MS) * DAY_MS;
  for (let day = today; ; day += DAY_MS) {
    const at = fromBrussels(day + CURFEW.from);
    if (at > t && CURFEW.days.includes(new Date(day).getUTCDay())) return at;
  }
}
// '21.30 u'
export const hourText = (ms) => `${Math.floor(ms / 3600000)}.${String(Math.round((ms % 3600000) / 60000)).padStart(2, '0')} u`;

// ---------- Koning van de Heuvel ----------
// Op een willekeurige plek verschijnt een volledig uitgebouwde stad (de heuvelstad), bezet door de Wachters (een bot).
// Wie het laatste leger daar verslaat, neemt ze over; zijn clan verdient tijd. Een clan die er in totaal 24 echte uren zat
// (in die ronde), verdient een relikwie voor een monument. Een clan met 4 relikwieën wint het spel.
// Zie functions/lib/hill.js (server) en context.md.
export const HILL = {
  kickoff: Date.parse('2026-12-03T17:00:00+01:00'), // de eerste heuvelstad in de lopende wereld
  firstMs: 10 * 86400000, // een nieuwe wereld: de eerste heuvelstad na 10 dagen
  // Wanneer de volgende verschijnt (sinds 18/12/2026, voor elke wereld): afterRelicMs nadat de relikwie van de vorige ronde
  // in het monument van haar eigenaar aankwam (ging ze verloren: na het einde van die ronde). Tot dan 2 per week (seizoen 2:
  // 3 per week) op een willekeurig moment overdag. Zie afterRelic() in functions/lib/hill.js.
  afterRelicMs: 24 * 3600000,
  // De eerste heuvelstad van een wereld (vanaf seizoen 2): zo lang nadat de eerste echte speler een monument heeft (echte tijd,
  // iedereen ziet de aftelling). Tot 22/12/2026 verschenen ze samen. Niet langer dan afterRelicMs: hillNext() in hill.js
  // verbergt een moment dat verder weg ligt als de relikwieën verborgen zijn.
  afterMonumentMs: 24 * 3600000,
  gapMs: 3600000, // geen plek gevonden voor een nieuwe heuvelstad: een uur later opnieuw proberen
  edge: 2, // zo ver van de rand van de kaart
  holdMs: 24 * 3600000, // zo lang moet een clan de stad in totaal houden (echte tijd)
  attackGapMs: 15 * 60000, // hooguit één aanval per 15 minuten (de rest schuift op in de wachtrij)
  // Per speler hooguit zoveel aanvallen tegelijk onderweg naar de heuvelstad (status out of battle). Sinds 13/12/2026: wie er
  // tien tegelijk stuurde, nam alle plaatsen in de wachtrij in en hield zo anderen uren tegen. Wat al onderweg was, bleef.
  maxAttacks: 2,
  regrow: 0.01, // de Wachters groeien terug: per uur 1% van hun begingarnizoen (nooit meer dan het begin)
  // Waar: eender waar op land, minstens minDist van elke stad, telkens in de andere helft van de kaart dan de vorige
  // (links of rechts zoals je de kaart ziet: x < y of niet; halfOf in hill.js). Tot 12/12 elk kwart om beurten.
  minDist: 6, // minstens zo ver van elke stad
  relics: 4, // een clan met 4 relikwieën in haar monumenten wint (tot dan blijven er heuvelsteden komen)
  relicPrepMs: 2 * 3600000, // een verplaatsing vertrekt pas na 2 uur (aangekondigd aan iedereen)
  // een relikwie die in een monument aankomt (verdiend, verplaatst of gestolen), blijft er eerst 48 uur voor ze verder kan
  // (relics.stored_at). Tot 12/12/2026 was dat 24 uur.
  relicStayMs: 48 * 3600000,
  relicSpeed: 6, // tegels per uur (een relikwie onderweg naar een monument)
  chooseMs: 3600000, // zo lang kiest de koning (zonder eigen monument) het clanlid dat de relikwie krijgt
  // het garnizoen van de Wachters: 400 bevolking aan soldaten (350 troepen; ridders en ruiters tellen dubbel), zoveel als een
  // volle stad met stadscentrum niveau 5. Tot 4/12 was het 800 bevolking (700 troepen). Elke heuvelstad bewaart haar begin
  // (hills.bot_start, migraties 0019/0020: ook de heuvelstad die er op 4/12 al was, kreeg dit garnizoen).
  garrison: { spear: 95, sword: 80, archer: 120, knight: 30, rider: 20, priest: 5 },
  level: 5, // muur, torens, smidse en alle gebouwen op het hoogste niveau; al het onderzoek af
  names: ['De Kroonheuvel', 'De Arendsrots', 'De Zonneburcht', 'De Valkenheuvel', 'De Leeuwenrots', 'De Sterrenburcht', 'De Gouden Kam', 'De Drakenrots'],
  // Seizoen 2 (elke wereld die na 14/12/2026 via /admin.html gemaakt wordt): de eerste heuvelstad verschijnt afterMonumentMs
  // (24 uur) nadat de eerste (echte) speler een monument heeft (ook 's nachts); verplaatsen van een relikwie: 4 uur
  // aangekondigd (en dan niet meer af te blazen), en daarna kan ze al na 24 uur weer verder. Zie seasonRules() hieronder.
  season2: { relicPrepMs: 4 * 3600000, relicStayMs: 24 * 3600000 },
  // Seizoen 4 (elke wereld die na 22/12/2026 via /admin.html gemaakt wordt): een relikwie die zo lang onafgebroken in een stad van
  // dezelfde clan ligt, wordt een vast punt: ze verdwijnt uit het spel en het punt raakt die clan nooit meer kwijt. Wordt ze
  // gestolen, dan begint de klok opnieuw (bij de dief). De eerste clan met HILL.relics punten wint. Verplaatsen kan niet meer.
  season4: { relicScoreMs: 24 * 3600000 },
};

// Regels die per seizoen (wereld) verschillen. world.opts (JSON, migratie 0024) bewaart ze: { v, hiddenRelics }.
// v = versie van de regels: zonder v (de wereld van december 2026) gelden de oude regels van HILL; v >= 2 = HILL.season2.
// v >= 3 (elke wereld die na 18/12/2026 via /admin.html gemaakt wordt): civLook = elk volk zijn eigen uitzicht (gebouwen,
// muren en poorten, grond, bomen, akkers, straatversiering; civkit.js en een bestand per volk). Enkel uitzicht in de browser.
// hiddenRelics = 'Relikwieën verborgen' (keuze bij het maken van de wereld): een vijandelijke clan ziet een relikwie pas als
// ze de stad aanvalt of verkent, en blijft ze daar zien tot ze die stad opnieuw aanvalt (relic_intel). Werkt ook in de browser
// (worldInfo stuurt het resultaat mee als world.rules; opts mag dus ook al een object zijn).
// v >= 4 (elke wereld die na 22/12/2026 gemaakt wordt): relikwiepunten (HILL.season4). Daarnaast een keuze in het beheer:
//   clans   2 = twee vaste clans die tegenover elkaar op een cirkel liggen (elk een helft van de kaart, clanSeats in worldgen.js):
//           wie inschrijft, komt willekeurig in de kleinste clan; niemand wisselt van clan of valt een clanlid aan. 0 = zoals vroeger.
//           Het volk wordt dan geloot (drawCiv): elke speler krijgt er een dat nog niemand heeft (8 spelers = 8 volkeren) en dat
//           hij vorig seizoen niet had (functions/lib/civdraw.js).
// (Tot 22/12/2026 kon het beheer ook de wachttorens uitzetten: opts.towers. Dat was een misverstand: wachttorens doen altijd mee.)
export const SEASON_V = 4;
export function seasonRules(w) {
  if (w && w.rules && typeof w.rules === 'object') return w.rules; // de wereld zoals de browser ze krijgt
  let o = (w && w.opts) || {};
  if (typeof o === 'string') { try { o = JSON.parse(o) || {}; } catch { o = {}; } }
  const v = Number(o.v) || 1;
  const s2 = v >= 2 ? HILL.season2 : null;
  return {
    v,
    hiddenRelics: !!o.hiddenRelics,
    relicPrepMs: s2 ? s2.relicPrepMs : HILL.relicPrepMs,
    relicStayMs: s2 ? s2.relicStayMs : HILL.relicStayMs,
    firstOnMonument: !!s2, // de eerste heuvelstad wacht op het eerste monument (in plaats van HILL.kickoff / HILL.firstMs)
    relicCancel: !s2, // een aangekondigde verplaatsing afblazen (seizoen 2: niet meer)
    civLook: v >= 3, // eigen uitzicht per volk (seizoen 3)
    relicScoreMs: v >= 4 ? HILL.season4.relicScoreMs : 0, // zo lang onafgebroken bij een clan = een vast punt (0 = oude regels)
    clans: Number(o.clans) === 2 ? 2 : 0, // vaste clans (0 = clans naar keuze)
    drawCiv: Number(o.clans) === 2, // het volk wordt geloot bij het inschrijven, elk volk één keer (anders kiest de speler zelf)
  };
}
// ---------- clanuitdagingen: zes rondes, zes buffs (docs/uitdagingen.md) ----------
// Elke ronde heeft haar eigen buff; wie ze wint, houdt die voor de hele clan de rest van het seizoen. Elke buff is maar één keer te
// winnen; doet niemand mee, dan verdwijnt ze. De beheerder zet de rondes aan (world.quests). Server: functions/lib/quest.js.
// In een stad staan de buffs van haar clan in s.buffs = { ship: 1, … } (hasBuff/buffMult): zo rekent de browser hetzelfde uit.
export const BUFFS = {
  ship: { name: 'Grote karavanen', icon: 'cart', mult: 1.2, short: '+20% per karavaan', desc: 'Elke karavaan neemt 20% meer grondstoffen mee, bovenop het onderzoek Handel.' },
  cellar: { name: 'Geheime kelders', icon: 'door', mult: 2, short: 'dubbel zoveel verborgen', desc: 'Er is dubbel zoveel van je voorraad verborgen voor plunderaars. Staat stil zolang je vazal bent.' },
  roads: { name: 'Snelle wegen', icon: 'horse', mult: 1.1, short: 'legers en karavanen +10%', desc: 'Je legers, verkenners, versterking en karavanen stappen 10% sneller, ook op de terugweg.' },
  harvest: { name: 'Rijke oogst', icon: 'sun', mult: 1.1, short: '+10% grondstoffen', desc: 'Je dorpelingen verzamelen 10% meer van alles.' },
  build: { name: 'Vlijtige bouwers', icon: 'hammer', mult: 0.9, short: 'bouwen in 10% minder tijd', desc: 'Alles wat je vanaf nu bouwt of verbetert, is in 10% minder tijd klaar.' },
  drill: { name: 'Strenge drill', icon: 'swords', mult: 0.9, short: 'leger traint in 10% minder tijd', desc: 'Alle soldaten die je vanaf nu traint, zijn in 10% minder tijd klaar.' },
};
export const hasBuff = (buffs, id) => !!(buffs && buffs[id]);
export const buffMult = (buffs, id) => (hasBuff(buffs, id) ? BUFFS[id].mult : 1);

const QH = 3600000;
export const QUEST = {
  // ronde n (1-6) = rounds[n - 1]
  rounds: [
    { kind: 'site', buff: 'ship' }, { kind: 'field', buff: 'cellar' }, { kind: 'convoy', buff: 'roads' },
    { kind: 'site', buff: 'harvest' }, { kind: 'field', buff: 'build' }, { kind: 'convoy', buff: 'drill' },
  ],
  minMs: 3 * 24 * QH, // de eerste ronde begint ten vroegste zo lang na de start van de wereld (je hebt een markt nodig)
  kinds: {
    // day (0 = zondag) en at (Belgische tijd): wanneer de ronde begint; ahead = zo lang vooraf aangekondigd (en opgemeten)
    site: { name: 'Het Koninklijke Bouwwerk', icon: 'hammer', day: 2, at: 18 * QH, ahead: 24 * QH },
    field: { name: 'De Slag om de Vallei', icon: 'swords', day: 4, at: 20 * QH, ahead: 24 * QH },
    convoy: { name: 'De Koninklijke Karavaan', icon: 'cart', day: 6, at: 10 * QH, ahead: 14 * QH },
  },
  // Bouwwerk: elke clan levert `need` van elke grondstof (questNeed). hours = zoveel uur productie van een gemiddelde clan, maar
  // nooit meer dan een clan in `trips` ritten per speler kan brengen; een karavaan ernaartoe laadt `load` keer zoveel als een gewone
  // (siteShip); het einde is de volgende avond om endAt. trips = zoveel keer kan een speler vertrekken voor het gedaan is: ook hier
  // hooguit één karavaan per MARKET.tradeGapMs (siteWait), dus 0, 8, 16 en 24 uur na het begin.
  site: { hours: 16, trips: 4, load: 2, min: 1000, round: 1000, endAt: 21.5 * QH, refund: 0.5 },
  spotGap: 4.6, // zo ver staan het bouwwerk, het veld en een heuvelstad of roverskamp minstens van elkaar (tegels)
  // Slag om de Vallei: na maxMs (FB) wint het leger dat het meest waard is; zo lang wacht de slag op een bevelhebber
  field: { waitMs: 3 * 60000, noUnits: ['noble', 'ram'] },
  // Karavaan: rijdt in rideMs over de grens; ontsnapt ze, dan de volgende dag om backAt terug in backMs. Haar wachters zijn samen
  // zoveel waard als `guards` gemiddelde legers (minstens `min` soldaten); buit = lootHours uur productie van een gemiddelde clan.
  convoy: { rideMs: 14 * QH, backAt: 10 * QH, backMs: 11.5 * QH, guards: 2, min: 40, lootHours: 3 },
};
// Hoeveel van elke grondstof een clan moet leveren. prod = gemiddelde productie per uur van een speler (alles samen), ship = wat zijn
// markt per gewone karavaan meekan (shipMax), n = spelers per clan.
export function questNeed(prod, ship, n) {
  const S = QUEST.site; const per = Math.min(prod * S.hours, ship * S.load * S.trips) * Math.max(1, n) / RES.length;
  return Math.max(S.min, Math.round(per / S.round) * S.round);
}
// zoveel laadt een karavaan naar het bouwwerk (server en browser)
export const siteShip = (level, tech, buffs = null) => shipMax(level, tech, buffs) * QUEST.site.load;
// Zolang moet een speler nog wachten voor zijn volgende karavaan naar het bouwwerk (ms, 0 = het mag): evenveel als naar eenzelfde speler,
// geteld vanaf het vertrek van zijn vorige (sentAt).
export const siteWait = (sentAt, now) => (sentAt ? Math.max(0, sentAt + MARKET.tradeGapMs - now) : 0);
// Hoe ver staat het bouwwerk van een clan? got = wat ze leverde, need = wat er van elke grondstof nodig is. Deel van het geheel (0..1),
// waarbij te veel van één grondstof niet helpt, en de bouwfase: 0 = nog niets, 1-8 onderweg, SITE_DONE = alles geleverd (royal3d.js).
export const SITE_DONE = 9;
export const questPart = (got, need) => RES.reduce((a, r) => a + Math.min(need, (got && got[r]) || 0), 0) / Math.max(1, need * RES.length);
export function questStage(got, need) {
  const f = questPart(got, need);
  return f <= 0 ? 0 : f >= 1 ? SITE_DONE : Math.min(SITE_DONE - 1, 1 + Math.floor(f * (SITE_DONE - 1)));
}
// hoe hoog ligt de stapel van een grondstof bij het bouwwerk? 0 = niets, 1 = een begin, 2 = vanaf een derde, 3 = vanaf twee derde
export const questPile = (n, need) => (n > 0 ? 1 + Math.min(2, Math.floor((3 * n) / Math.max(1, need))) : 0);
// De wachters van de karavaan: soldaten ter waarde van `value`, met de soorten die bij tijdperk a horen.
const GUARD_MIX = { 1: { spear: 1 }, 2: { spear: 0.5, archer: 0.5 }, 3: { spear: 0.3, sword: 0.3, archer: 0.3, knight: 0.1 }, 4: { spear: 0.25, sword: 0.25, archer: 0.25, knight: 0.25 } };
export function questGuards(value, a) {
  const mix = GUARD_MIX[Math.max(1, Math.min(4, Math.round(a) || 1))];
  const val = (k) => unitValue({ [k]: 1 });
  const v = Math.max(value, QUEST.convoy.min / Object.entries(mix).reduce((x, [k, f]) => x + f / val(k), 0)); // minstens `min` soldaten
  return Object.fromEntries(Object.entries(mix).map(([k, f]) => [k, Math.max(1, Math.round((v * f) / val(k)))]));
}

// ---------- het kerstverhaal: de ontvoering van de Kerstman (functions/lib/xmas.js, docs/kerstverhaal.md) ----------
// Elke clan speelt haar eigen verhaal en kan het halen: het is geen wedstrijd. Drie hoofdstukken na elkaar; een hoofdstuk dat te lang duurt,
// gaat vanzelf verder, zodat een speler die er niet is de anderen niet tegenhoudt.
export const XMAS = {
  // Zo lang loopt het verhaal (de beheerder kiest zelf wanneer het begint). Ruim genoeg om het rustig naast de clanuitdagingen te spelen
  // (gevraagd 29/12): ook na de laatste ronde blijft er tijd over. Wie sneller is, mag sneller verder.
  days: 14,
  villain: 'Grimbaard', gang: 'De kerstbarbaren', color: '#bcdcec', // (ijswit: geen enkele clan heeft die kleur)
  trail: { each: 6, need: 4, maxMs: 48 * QH }, // cadeaus rond elke stad; de clan zoekt er samen need x het aantal spelers
  deer: { base: 6, perAge: 4, maxMs: 72 * QH, weaker: 0.1 }, // barbaren bij een rendier; elk bevrijd rendier maakt de schuilplaats zoveel zwakker
  // schuilplaats: haar wachters zijn samen zoveel waard als `perPlayer` gemiddelde legers per clanlid (minstens `min` soldaten); gesneuvelden
  // komen niet terug. share = zoveel van de wachters moet je zelf verslaan om een slot te openen; back = deel van je gesneuvelden dat
  // enkel gewond is en terugkomt (1 = iedereen: je leger blijft heel voor de clanuitdagingen)
  camp: { perPlayer: 0.6, min: 30, share: 0.08, back: 1 },
  cage: { crew: 5, waitMs: 24 * QH }, // wachters weg: wie nog geen slot opende, stuurt crew soldaten; na waitMs gaat de rest vanzelf open
};
export const xmasNeed = (n) => XMAS.trail.need * Math.max(1, n);
export const deerGuards = (a) => XMAS.deer.base + XMAS.deer.perAge * Math.max(1, a);

// heuvelstad: alles op het hoogste niveau en al het onderzoek af
export const HILL_TECH = Object.fromEntries(Object.keys(TECHS).map((k) => [k, 1]));
