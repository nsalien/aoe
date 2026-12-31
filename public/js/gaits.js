// Gangen: hoe benen bewegen en hoe ver een figuur per pas vooruit komt. Gedeeld door de 3D-modellen (figmodels.js, in de
// werker) en het spel (motion.js), zodat de voet die op de grond staat ook echt op zijn plaats blijft terwijl het lijf
// eroverheen gaat. Alles in tegels; het model van een mens is ±0,46 hoog.

// Hoe groot mensen en dieren in het spel staan t.o.v. hun model (sinds 31/12: naast de gebouwen waren ze veel te groot). Alles wat figuren
// tekent of plaatst, rekent hiermee: figures.js, de erven (models3d.js), de lengte van een pas (CYCLE). Een mens is dus ±0,39 hoog.
export const MAN = 0.84;

// Een been: u = plaats in de cyclus (0..1). Van 0 tot D staat de voet op de grond en schuift hij gelijkmatig van f (voor de
// heup) naar -b (erachter): precies even snel als het lichaam vooruit gaat. Daarna zwaait hij terug naar voren.
//   D = welk deel van de cyclus de voet staat, f/b = hoe ver voor en achter de heup, up = hoe hoog de voet opzwaait,
//   pk = wanneer (0..1 van de zwaai), heel = hoe ver de hiel loskomt bij het afzetten, tu/td = hoek van de voet bij het
//   neerkomen (tenen omhoog) en bij het afzetten (tenen omlaag), k = hoe hard de voet nog doorzwaait
export const GAITS = {
  walk: { D: 0.6, f: 0.09, b: 0.09, up: 0.03, pk: 0.36, heel: 0.03, tu: 0.32, td: 0.95, k: 1 },
  run: { D: 0.34, f: 0.08, b: 0.135, up: 0.07, pk: 0.34, heel: 0.036, tu: 0.12, td: 1.1, k: 0.3 },
  trot: { D: 0.42, f: 0.125, b: 0.135, up: 0.06, pk: 0.45, heel: 0.022, tu: 0, td: 0.9, k: 0.5 },
  gallop: { D: 0.27, f: 0.15, b: 0.15, up: 0.085, pk: 0.45, heel: 0.03, tu: 0, td: 1, k: 0.3 },
  pace: { D: 0.56, f: 0.13, b: 0.14, up: 0.055, pk: 0.45, heel: 0.012, tu: 0, td: 0.4, k: 0.8 }, // kameel, telgang
  plod: { D: 0.68, f: 0.09, b: 0.09, up: 0.045, pk: 0.45, heel: 0.008, tu: 0, td: 0.2, k: 0.9 }, // olifant
  amble: { D: 0.6, f: 0.045, b: 0.045, up: 0.022, pk: 0.45, heel: 0.004, tu: 0, td: 0.2, k: 0.9 }, // schaap
};
export const strideOf = (g) => (g.f + g.b) / g.D;

const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// de voet van een been op plaats u: [x (voor de heup), z (boven zijn gewone hoogte), hoek (+ = tenen omhoog)]
export function legAt(u, g) {
  u -= Math.floor(u);
  if (u < g.D) {
    const s = u / g.D;
    const roll = s > 0.68 ? (s - 0.68) / 0.32 : 0; // afrollen over de tenen
    return [g.f - (g.f + g.b) * s, g.heel * roll * roll, s < 0.16 ? g.tu * (1 - s / 0.16) : -g.td * roll * roll];
  }
  const q = (u - g.D) / (1 - g.D);
  const m = (-(g.f + g.b) / g.D) * (1 - g.D) * g.k; // de voet verlaat en raakt de grond met de snelheid van de grond
  const q2 = q * q; const q3 = q2 * q;
  const x = (2 * q3 - 3 * q2 + 1) * -g.b + (q3 - 2 * q2 + q) * m + (3 * q2 - 2 * q3) * g.f + (q3 - q2) * m;
  const lift = q < g.pk ? sm(q / g.pk) : 1 - sm((q - g.pk) / (1 - g.pk));
  return [x, g.heel * (1 - q) * (1 - q) + g.up * lift, -g.td + (g.tu + g.td) * sm(q * 1.15)];
}

// Hoe ver een figuur per cyclus van zijn beelden vooruit komt, per soort (zelfde letters als figureScene) en gang.
// Wielen (r, c, g) draaien per cyclus RIM vakken van hun spaken door: zo zie je de draairichting nog.
export const SPOKE = Math.PI / 4;
const STEP = {
  p: { walk: strideOf(GAITS.walk), run: strideOf(GAITS.run) },
  h: { walk: strideOf(GAITS.trot), run: strideOf(GAITS.gallop) },
  k: { walk: strideOf(GAITS.pace), run: strideOf(GAITS.pace) },
  w: { walk: strideOf(GAITS.trot), run: strideOf(GAITS.gallop) },
  e: { walk: strideOf(GAITS.plod), run: strideOf(GAITS.plod) },
  s: { walk: strideOf(GAITS.amble), run: strideOf(GAITS.amble) },
  a: { walk: 0.42, run: 0.6 },
  r: { walk: strideOf(GAITS.walk), run: strideOf(GAITS.walk) }, // de mannen die duwen, stappen gewoon
  c: { walk: strideOf(GAITS.walk), run: strideOf(GAITS.walk) },
  g: { walk: strideOf(GAITS.walk), run: strideOf(GAITS.walk) },
};
export const CYCLE = Object.fromEntries(Object.entries(STEP).map(([k, c]) => [k, { walk: c.walk * MAN, run: c.run * MAN }]));
// vanaf welke snelheid (tegels per seconde) een soort begint te lopen of te galopperen
export const RUN_AT = { p: 0.72, h: 1.45, w: 1.45, k: 9, e: 9, s: 9, a: 1.1, r: 9, c: 9, g: 9 };
