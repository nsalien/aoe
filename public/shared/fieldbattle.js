// Belegering die je zelf bestuurt. De slag speelt zich af in de echte stad van de verdediger: zijn gebouwen,
// bos en water, zijn muren, poorten en wachttorens (of rond een roverskamp op de wereldkaart).
//   1. Opstelling: de aanvaller staat aan de kant waar hij vandaan komt, de verdediger binnen zijn stad.
//      Beide kanten zetten hun troepen waar ze willen en drukken op 'Start' (of de tijd is om).
//   2. Slag: troepen lopen rond gebouwen, door poorten (enkel de verdediger) en over de muren (schutters en
//      voetvolk van de verdediger). De aanvaller slaat een bres met rammen of zijn voetvolk. Wie het plein voor
//      het stadscentrum lang genoeg houdt, of alle verdedigers verslaat, wint.
// Wie niet zelf bestuurt, wordt door de computer geleid: de verdediger zet zijn schutters op de muur aan de kant
// van de aanval en zijn voetvolk achter de bedreigde poort; de aanvaller ramt de dichtstbijzijnde poort.
// Troepen vechten in regimenten (zoals in Rome: Total War): een eenheid loopt als één blok in een formatie
// (linie, blok, wig, los of kring) achter haar vaandel aan, houdt haar richting aan en vecht samen. Flanken,
// stormlopen en de formatie veranderen de schade.
// Vaste tikken van 100 ms en volledig deterministisch (geen Math.random, Math.hypot of goniometrie), zodat de
// server (gezaghebbend) en de browser (vloeiend, rekent zelf verder) exact hetzelfde verloop zien.
import { UNITS, BUILDINGS, FIELD, TOWER, TC_POS, TECH_IDS, TECH_LIVE, REPLAY, PRIEST, CATAPULT, ELITE, WALL_HP, UPGRADES, eliteOf, towerRange, withoutNobles, noblesAfter, costValue } from './rules.js';
import { subtractUnits, tendWounded } from './battle.js';
import { hitDamage } from './skirmish.js';
import { territory, tileIndex, tileOf, ringOf, ringForAge, tileAt, waterAt, T_MIN, T_MAX, TILE } from './territory.js';
import { occupied, isBuildable, clearedSet, insideSet, bLevel, wallCond, age as townAge } from './sim.js';

export const FB = {
  v: 5, // versie van de toestand (oudere slagen worden automatisch afgerond)
  tick: 100,
  deployMs: 75000, // opstelling: hooguit zo lang, of tot beide kanten klaar zijn
  maxMs: 10 * 60000, // na 10 minuten slag trekt de aanvaller zich terug
  // niemand kijkt nog mee: de server rekent de rest automatisch uit. Niet te kort: wie op zijn gsm even een bericht
  // beantwoordt of het scherm op slot laat gaan, moet nog terug in zijn slag kunnen (was 30 s)
  staleMs: 90000,
  // hooguit 1 s slag per verzoek (CPU-limiet van de server, ±10 ms op het gratis plan; een gewone peiling heeft er ±6 nodig).
  // Was 30: een verzoek dat een achterstand inhaalde, ging dan over de limiet, werd afgebroken (niets bewaard) en het
  // volgende had nog meer in te halen. Loopt de server achter, dan haalt hij zo ±4 tikken per peiling in; de browser rekent
  // zelf verder en laat de verschillen bijglijden.
  maxTicksPerCall: 10,
  delay: 700, // de server rekent zo ver achter op de klok: bevelen komen zo op tijd aan
  lead: 2, // een bevel gaat zoveel tikken na de tik in (de tegenstander hoort het zo meestal vóór het gebeurt)
  // zo vaak vraagt de browser tijdens een slag de stand op: de server speelt dan telkens 4 tikken. Was 600 (6 tikken): vaker en korter
  // houdt elk verzoek verder van de CPU-limiet (±10 ms), en verzoeken zijn er genoeg (een slag van 2 minuten = 300 van de 100.000 per dag)
  pollMs: 400,
  maxPerSide: 64, // grote legers: één figuur staat dan voor meerdere soldaten
  squad: 12, // hooguit zoveel figuren per regiment (kaartje onderaan)
  siegeSolo: 16, // belegeringstuig (rammen, katapulten, stenenwerpers): tot zoveel per kant elk een eigen figuur en regiment
  priestSolo: 8, // priesters lopen apart: tot zoveel per kant elk een eigen figuur en regiment (meer: een figuur staat voor meerdere)
  margin: 13, // zoveel tegels rond de stad horen bij het slagveld
  campMargin: 12, // ... en rond een roverskamp (was 5: bij een groot leger stonden de regimenten door elkaar, 1/1)
  zone: 12, // hooguit zo diep is de opstelplaats van de aanvaller (en minstens 4 tegels van de stad)
  // opstelling van de aanvaller: ruimte tussen twee regimenten naast elkaar en tussen twee rijen; past een rij niet in de breedte
  // van de opstelplaats, dan komt er een rij bij (groupPlan)
  deployGap: 1.5, deployRow: 1.3,
  melee: 0.85, ranged: 4.4, siegeRange: 5.6,
  // schutters op de muur (eender welk type): even ver als op de grond, maar ze doen minder schade (ze schieten schuin naar
  // beneden, tussen de kantelen door). De muur geeft hen wel dekking (wallCover).
  wallShot: 0.7,
  // plaats op de muur: hooguit zoveel soldaten per muurtegel (en 2 figuren). Een figuur die voor meer soldaten staat
  // (grote legers), neemt ook de plaats van de muurtegels ernaast in. Wie er niet meer op past, staat achter de muur.
  wallCap: 4,
  // zonder belegeringstuig op een muur of poort hakken gaat heel traag: voetvolk doet wallMelee.inf x zijn schade, ruiters
  // wallMelee.cav, schutters wallMelee.rng (pijlen op steen; vuurpijlen x1,6). 1 ram = ±24 zwaardvechters of ±32 ridders.
  // En er staat maar zoveel volk tegelijk aan één muurstuk: samen hooguit wallCrowd levens per seconde (6 zwaardvechters halen
  // dat; een ram alleen doet er 6,4). Een poort van muur 5 (457 levens) houdt zo bijna 4 minuten stand tegen enkel soldaten.
  wallMelee: { inf: 0.06, cav: 0.03, rng: 0.02 },
  wallCrowd: 2,
  // zelf besturen: voetvolk en ruiters die zo lang beschoten worden terwijl ze stilstaan en zelf niemand raken, doen iets
  // (de schutter aanvallen als ze erbij kunnen, anders de dichtste muur of poort rammen, anders buiten bereik wijken)
  fireMs: 5000,
  fieldGap: 4, // open veldslag: de aanvaller stelt zich op vanaf zoveel tegels voorbij het midden (de verdediger erachter)
  aggro: 4, // de computer: zo dicht bij een vijand begint hij te vechten
  hold: 1.5, leash: 2.6, // wie op zijn plek staat, slaat vijanden binnen 'hold' en loopt hooguit 'leash' van zijn plek
  contact: 1.7, // zo dicht bij het doelwit begint een regiment echt te vechten (elk zoekt dan een tegenstander)
  catchUp: 1.3, // wie achterop raakt in de formatie, loopt zoveel sneller
  // Een live slag in een stad (st.hm, sinds 28/12; niet in een replay). De automatische berekening telt de dorpelingen en het
  // stadscentrum mee en laat de winnaar veel verliezen; zonder dit won een aanvaller live met 30-40% te weinig leger, en hield hij de helft over.
  // home: wie zijn eigen stad verdedigt, doet zoveel keer meer schade en krijgt er zoveel keer minder (niet op muren en torens),
  // homeRout: en slaat pas onder die moed op de vlucht. grit: hoe minder een kant overheeft, hoe feller ze vecht (schade
  // / wortel van wat er nog leeft, hooguit x grit; beide kanten): winnen kost zo ±een derde minder dan automatisch, niet de helft of meer.
  // Gemeten met de computer aan beide kanten: wie op papier even sterk is, wint 1 op de 2 keer. Het voordeel komt van wie goed stuurt.
  home: 1.2, homeRout: 15, grit: 3,
  rout: 30, rally: 50, rallyMs: 8000, // moed: eronder slaat een regiment op de vlucht; na 8 s rust (en genoeg moed) hergroepeert het
  pace: 0.35, // gevechten trager dan de ruwe schade: een slag duurt minuten, geen seconden
  capR: 2.4, capMs: 30000, // het plein: zo lang houden zonder verdedigers in de buurt = gewonnen
  forestSlow: 0.6, forestCover: 0.7, wallCover: 0.5,
  paths: 6, // hooguit zoveel routes per tik uitrekenen
  ai: 10, // de computer denkt om de zoveel tikken na
};

// Replay van een automatisch uitgerekende slag: de uitslag ligt al vast (resolveBattle in battle.js). De computer speelt
// de slag voor beide kanten na en ze moet daar precies uitkomen: per soort (en groep) sneuvelen er exact zoveel soldaten
// als in het rapport, voor beide kanten. Dat moet er natuurlijk uitzien:
//   1. Kalibratie (calibrate): vóór de replay speelt de browser de slag een paar keer onzichtbaar na (proefrondes zonder
//      bijsturing) en zoekt zo één vaste sterkte voor de verliezer (zijn schade maal x) waarbij de winnaar vanzelf ongeveer
//      zoveel soldaten verliest als in het rapport. Die sterkte blijft de hele slag (bijna) dezelfde.
//   2. Lichte bijsturing (setFate, fateTick): wat dan nog afwijkt, wordt langzaam rechtgezet (de sterkte van de verliezer
//      schuift hooguit FATE.drift per seconde, binnen de helft en het dubbele; per soort van de winnaar hooguit 3x). Een klap die er meer zou doden dan het rapport
//      zegt, verwondt enkel; de verliezer blijft overeind tot de winnaar zijn verliezen heeft (en mikt op wie nog moet vallen);
//      enkel de echte winnaar kan winnen. De winnaar vlucht nooit; de verliezer vecht tot de winnaar zijn verliezen heeft,
//      breekt dan en vlucht, en de winnaar zet de achtervolging in (wie nog moet sneuvelen, wordt opgezocht en neergehaald).
//   3. Een klein restje verliezen van de winnaar (FATE.wounds) houdt de laatste vijanden niet kunstmatig overeind: zij vallen,
//      en wie van de winnaar nog moest sneuvelen, bezwijkt na de slag aan zijn verwondingen (de zwaarst gewonden; het eindscherm
//      zegt het, st.fate.wounds).
//   4. Vangnetten voor een slag die toch vastloopt (zelden): de regimenten van de winnaar die nog moeten bloeden trekken naar
//      de vijand (stall), daarna één gerichte klap per seconde (stuck), en op het einde bezwijkt wie nog moest vallen (end).
export const FATE = {
  ramp: 120000, rampK: 30000, maxM: 3, // pas na 2 min slag wordt de winnaar sterker (+1x per 30 s, hooguit 3x)
  push: 40000, // zolang de winnaar nog verliezen moet lijden, valt de verliezer na 40 s zelf aan (wie stilstaat)
  stall: 8000, // ... en lijdt hij 8 s lang geen verliezen meer, dan trekken zijn regimenten die nog moeten bloeden naar de vijand
  hunt: 0.8, // is de verliezer zo ver (deel van zijn verliezen) of duurt het langer dan 'push': hij gaat af op wie nog moet vallen
  aim: 4, // de verliezer mikt liefst op soorten die nog achterlopen op hun verliezen: + aim tegels voor een soort die al rond is
  pace: 120000, // de winnaar heeft zijn verliezen liefst binnen 2 min nadat ze begonnen (in de proefronde), en niet trager dan de verliezer
  lead: 0.3, // voorlopen mag de winnaar wel (dan vlucht de verliezer wat vroeger), maar niet meer dan dit deel van zijn verliezen
  drift: 0.06, // zoveel mag de sterkte van de verliezer per seconde veranderen (binnen de helft en het dubbele van de kalibratie)
  mop: 3000, // de winnaar heeft zijn verliezen: elke 3 s gaan zijn vrije regimenten naar wie van de verliezer nog moet vallen
  chase: 3, // ... en ze slaan dan 3x zo hard (wie vlucht of alleen overblijft, valt snel)
  corner: 12000, // ... raken ze 12 s lang niemand meer, dan draaien de vluchters zich om en vechten ze terug (ingesloten)
  // een klein restje verliezen van de winnaar (hooguit dit deel van zijn verliezen, en per soort hooguit 'woundsK' daarvan of 1)
  // houdt de laatste vijanden niet meer overeind: wie dan nog moet vallen, bezwijkt na de slag aan zijn wonden (zwaarst gewond eerst)
  wounds: 0.15, woundsK: 0.34,
  stuck: 45000, // zit het daarna nog vast, dan valt er elke seconde één soldaat die nog moet sneuvelen (klap of pijl van de dichtste vijand)
  end: 240000, // laatste vangnet: dan is de slag sowieso voorbij (wie dan nog moest sneuvelen, bezwijkt aan zijn wonden)
  // hakken op een muur zonder belegeringstuig (FB.wallCrowd): in een replay mag dat crowd x zo snel (x de sterkte van die kant),
  // anders duurt de naspeling van een bestorming zonder rammen langer dan het laatste vangnet
  crowd: 2.5,
};
// Kalibratie: hooguit 'tries' proefrondes van hooguit 'ms' slag; x (verliezer t.o.v. winnaar) tussen 2^lo en 2^hi, in
// stappen van 2^(step/4) tot het doel ingesloten is; onder 2^floor wordt de winnaar sterker in plaats van de verliezer
// zwakker; goed genoeg binnen 'tol' (deel van het leger van de winnaar); een proefronde stopt al als de winnaar 'over'
// meer verloor dan het doel. v: verhoog bij een wijziging (de browser bewaart kalibraties, zie battleview.js).
export const CAL = { v: 10, tries: 6, ms: 150000, lo: -6, hi: 3, floor: -3, step: 8, tol: 0.05, over: 0.25 };

const SQ = (v) => v * v;
const dist = (a, b) => Math.sqrt(SQ(a.x - b.x) + SQ(a.y - b.y));
const R3 = (v) => Math.round(v * 1000) / 1000;
const K = (k) => UNITS[k] || {};
export const isRangedK = (k) => k === 'tower' || !!K(k).ranged;
const isSiege = (k) => k === 'ram' || !!K(k).siege;
// geschut: katapult en stenenwerper schieten van op afstand op muren, poorten en torens
const isArt = (k) => !!K(k).artillery;
// schutters (bogen, werpsperen, kruisbogen, buksen, schutters te paard), geen geschut
const shooter = (k) => !!K(k).ranged && !isSiege(k);
const isCav = (k) => K(k).type === 'cav';
// Welke elite-upgrades spelen mee? [aanvaller, verdediger], elk een id of null, of undefined als er geen enkele meespeelt. Enkel van wie zelf het
// bevel voert en die eenheid op het slagveld had (rapport en eindscherm).
export function eliteUsed(st) {
  const on = [0, 1].map((s) => { const id = liveUpgrade(st, s); return id && st.units.some((u) => u.s === s && u.k === UPGRADES[id].unit) ? id : null; });
  return on[0] || on[1] ? on : undefined;
}
// geschut dat muren van ver beschiet en afstand houdt: de katapult (CATAPULT) en de bombarde (wallRange, afstand 1,6 minder)
// (en de stenenwerper van wie Lange arm koos)
const farGun = (st, s, k) => {
  if (k === 'catapult') return CATAPULT;
  const x = UP(st, s, k); const r = (x && x.wallRange) || K(k).wallRange;
  return r ? { range: r, keep: r - 1.6 } : null;
};
// mag op de muur: enkel wie op twee benen loopt (geen ruiters, olifanten, wagens, schutters te paard of belegeringstuig)
export const climbs = (k) => !isCav(k) && !isSiege(k) && !K(k).mount;
const meleeK = (k) => !isRangedK(k) && k !== 'ram';
export const mobile = (u) => u.k !== 'tower';
const speedOf = (st, u) => { const x = UP(st, u.s, u.k); return (FIELD.speed[u.k] || 1) * ((x && x.speed) || 1); };
// Elite-upgrade (UPGRADES in rules.js): st.el = [aanvaller, verdediger], de keuze van wie aan die kant het bevel heeft. Ze werkt enkel zolang
// die speler zelf bestuurt (niet als de computer leidt, dus ook niet voor hij de slag opent) en nooit in een replay. UP = wat ze doet voor
// eenheid k van kant s, of null. elAll: enkel voor de tests, die computer tegen computer meten.
let elAll = false;
function UP(st, s, k) {
  const id = st.el && st.el[s];
  if (!id || st.fate || (st.ai[s] && !elAll)) return null;
  const U = UPGRADES[id];
  return U && U.unit === k ? U.fx : null;
}
// (voor het beeld: wat de upgrade van deze eenheid doet)
export const upgradeFx = UP;
// welke upgrade werkt er nu aan kant s? (id of null; voor het scherm en het rapport)
export const liveUpgrade = (st, s) => { const id = st.el && st.el[s]; return id && UPGRADES[id] && UP(st, s, UPGRADES[id].unit) ? id : null; };
// onderzoek van de Academie: st.tk = [aanvaller, verdediger], elk { id: 1 }
const TK = (st, s, id) => !!(st.tk && st.tk[s] && st.tk[s][id]);
const pickTech = (t) => { const o = {}; for (const id of TECH_IDS) if (t && t[id]) o[id] = 1; return o; };
// priesters (steun): vechten amper, geven regimenten in de buurt moed (r.bl, zie blessTick)
const isSup = (k) => !!K(k).support;
// moedverlies van een regiment (krijgsdrill: voetvolk verliest een kwart minder; bij een priester nog minder)
const moLoss = (st, r, v) => (role(r.k) === 'inf' && TK(st, r.s, 'drill') ? v * 0.75 : v) * (r.bl ? PRIEST.moLoss : 1) * (r.fear ? ELITE.mo : 1)
  / (r.s === 1 && K(r.k).defMult ? K(r.k).defMult : 1); // angst voor een olifant; de leeuwenwacht houdt stand als verdediger
export const aliveN = (u) => Math.max(0, Math.min(u.n || 1, Math.ceil(u.hp / u.hp0 - 1e-9)));
export const wallHp = (L) => 160 + 90 * Math.max(1, L);

const ORDER = ['ram', 'elephant', 'samurai', 'hoplite', 'lionguard', 'immortal', 'huskarl', 'berserker', 'sword', 'spear', 'villager', 'barbarian',
  'knight', 'chariot', 'camel', 'firelancer', 'rider', 'scout', 'yabusame', 'peltast', 'janissary', 'chukonu', 'archer', 'stonethrower', 'bombard', 'catapult'];
const rank = (k) => { const i = ORDER.indexOf(k); return i < 0 ? 10 : i; };
export const role = (k) => (k === 'ram' || isArt(k) ? 'siege' : isRangedK(k) ? 'rng' : isCav(k) ? 'cav' : 'inf');

// ---------- formaties ----------
// gap = tussenruimte (tegels); de effecten: dealt = schade die ze doen, taken = schade die ze krijgen in een
// gevecht van man tegen man, missile = schade van pijlen, stenen en torens, cav = schade van ruiters,
// speed = looptempo, charge = extra bij een stormloop, flank = hoe erg een aanval in de flank is
// Schilddak: enkel voor wie te voet gaat en een schild draagt (UNITS[k].shield): de schilden omhoog en rondom.
export const FORMS = {
  line: { name: 'Linie', gap: 0.74, desc: 'Breed en ondiep: veel soldaten tegelijk in het gevecht.', fx: {} },
  block: { name: 'Blok', gap: 0.62, desc: 'Dicht opeen: minder schade in een gevecht en moeilijk te flankeren, iets trager.', fx: { taken: 0.8, flank: 0.5, speed: 0.9 } },
  wedge: { name: 'Wig', gap: 0.72, desc: 'Puntig: harde stormloop (vooral ruiters), maar zwakker in de verdediging.', fx: { dealt: 1.15, charge: 0.6, taken: 1.15 } },
  loose: { name: 'Los', gap: 1.25, desc: 'Verspreid: veel minder last van pijlen, stenen en torens, zwakker van man tegen man.', fx: { missile: 0.5, taken: 1.2 } },
  ring: { name: 'Kring', gap: 0.7, desc: 'Naar alle kanten gericht: niet te flankeren en sterk tegen ruiters, maar traag.', fx: { flank: 0, cav: 0.6, speed: 0.6 } },
  roof: { name: 'Schilddak', gap: 0.58, desc: 'Schilden omhoog: veel minder last van pijlen, stenen en torens, maar traag en zwakker in een gevecht.', fx: { missile: 0.25, speed: 0.55, dealt: 0.6, flank: 0.5 } },
};
export const FORM_IDS = Object.keys(FORMS);
// welke formaties een soort kan aannemen (belegeringstuig heeft er geen)
export function formsFor(k) {
  const r = role(k);
  const roof = K(k).shield && !K(k).mount ? ['roof'] : [];
  if (r === 'inf') return ['line', 'block', 'wedge', 'loose', 'ring', ...roof];
  if (r === 'rng') return ['line', 'loose', 'block', ...roof];
  if (r === 'cav') return ['line', 'wedge', 'loose'];
  return [];
}
const fxOf = (r) => (r && FORMS[r.f] ? FORMS[r.f].fx : {});

// plaatsen in een formatie voor m figuren: a = naar voren, b = naar rechts (tegels, rond het midden).
// Enkel optellen en vermenigvuldigen (geen goniometrie): overal exact dezelfde uitkomst.
const SLOTS = new Map();
export function slotOffsets(f, m, wid = null) {
  const key = `${f}|${m}|${wid || 0}`;
  let out = SLOTS.get(key);
  if (out) return out;
  out = [];
  const g = (FORMS[f] || FORMS.line).gap;
  if (f === 'wedge') {
    // rijen van 1, 2, 3, ... met de punt vooraan
    const rowsN = []; let left = m;
    for (let r = 1; left > 0; r++) { const k = Math.min(r, left); rowsN.push(k); left -= k; }
    const R = rowsN.length;
    rowsN.forEach((k, r) => { for (let j = 0; j < k; j++) out.push({ a: R3(((R - 1) / 2 - r) * g * 0.8), b: R3((j - (k - 1) / 2) * g) }); });
  } else if (f === 'ring') {
    // een holle vierkant, gelijk verdeeld over de rand
    const L = Math.max(2, Math.ceil(m / 4) + 1); const h = (L - 1) / 2; const P = 4 * (L - 1);
    const pts = [];
    for (let t = 0; t < L - 1; t++) pts.push([h, -h + t]);
    for (let t = 0; t < L - 1; t++) pts.push([h - t, h]);
    for (let t = 0; t < L - 1; t++) pts.push([-h, h - t]);
    for (let t = 0; t < L - 1; t++) pts.push([-h + t, -h]);
    for (let i = 0; i < m; i++) { const p = pts[Math.floor((i * P) / m)]; out.push({ a: R3(p[0] * g), b: R3(p[1] * g) }); }
  } else {
    let R;
    if (wid) R = Math.ceil(m / Math.max(1, Math.min(m, wid)));
    else if (f === 'block' || f === 'roof') R = Math.max(1, Math.ceil(Math.sqrt(m)));
    else if (f === 'loose') R = m <= 8 ? 1 : 2;
    else R = m <= 5 ? 1 : m <= 16 ? 2 : 3;
    const files = Math.ceil(m / R);
    for (let i = 0; i < m; i++) {
      const r = Math.floor(i / files); const inRow = Math.min(files, m - r * files);
      out.push({ a: R3(((R - 1) / 2 - r) * g), b: R3(((i % files) - (inRow - 1) / 2) * g) });
    }
  }
  SLOTS.set(key, out);
  return out;
}
// breedte en diepte van een formatie (tegels)
export function formDims(f, m, wid = null) {
  const o = slotOffsets(f, Math.max(1, m), wid); const g = (FORMS[f] || FORMS.line).gap;
  let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity;
  for (const p of o) { a0 = Math.min(a0, p.a); a1 = Math.max(a1, p.a); b0 = Math.min(b0, p.b); b1 = Math.max(b1, p.b); }
  return { w: b1 - b0 + g, d: a1 - a0 + g };
}
const defaultForm = () => 'line';

// ---------- slagveld: raster van tegels ----------
// grid: '.' vrij, 'f' bos (trager, dekking), '~' water, 'b' gebouw, 'x' tent, 'w' muur, 'g' poort
export const cellOf = (st, x, y) => {
  const i = Math.floor(x); const j = Math.floor(y); const b = st.box;
  return i < b.x0 || j < b.y0 || i >= b.x0 + b.w || j >= b.y0 + b.h ? -1 : (j - b.y0) * b.w + (i - b.x0);
};
const cellXY = (st, c) => ({ i: st.box.x0 + (c % st.box.w), j: st.box.y0 + Math.floor(c / st.box.w) });
const proj = (st, x, y) => (x - st.plaza.x) * st.dir.x + (y - st.plaza.y) * st.dir.y;

// afgeleide gegevens (niet bewaard): wie waar door kan, en welke tegels met elkaar verbonden zijn
const NAV = new WeakMap();
// De server leest de slag bij elke peiling opnieuw in (een nieuw object, dezelfde muren): wat enkel van het raster, de muren en het puin
// afhangt, blijft daarom bewaard voor de laatste slagvelden (navBase). De rest (nv.op, nv.zl0) hoort bij deze ene stand.
const BASES = [];
function navBase(st) {
  let up = ''; for (const wl of st.walls) up += wl.hp > 0 ? '1' : '0';
  let ruin = ''; for (const u of st.units || []) if (u.k === 'tower' && u.hp <= 0) ruin += `${cellOf(st, u.x, u.y)},`;
  const b = st.box; const w0 = st.walls[0]; const key = `${b.x0},${b.y0},${b.w},${b.h}|${st.enc ? 1 : 0}|${w0 ? `${w0.i},${w0.j}` : ''}|${up}|${ruin}`;
  for (let i = 0; i < BASES.length; i++) {
    const m = BASES[i];
    if (m.key === key && m.grid === st.grid && m.ins === st.ins) { if (i) { BASES.splice(i, 1); BASES.unshift(m); } return m; }
  }
  const m = { key, grid: st.grid, ins: st.ins, ...navGrid(st), l0: null, l1: null };
  BASES.unshift(m); if (BASES.length > 4) BASES.pop();
  return m;
}
export function nav(st) {
  let n = NAV.get(st);
  if (n && n.nv === st.nv) return n;
  const { w, h } = st.box; const m = navBase(st);
  // welke tegels met elkaar verbonden zijn, per kant: pas uitgerekend als iemand het vraagt
  n = { nv: st.nv, wallAt: m.wallAt, p0: m.p0, p1: m.p1, ins: st.ins, w, h, N: w * h,
    get lab0() { return m.l0 || (m.l0 = labels(n, 0)); },
    get lab1() { return m.l1 || (m.l1 = labels(n, 1)); } };
  NAV.set(st, n);
  return n;
}
function navGrid(st) {
  const { w, h } = st.box; const N = w * h;
  const wallAt = new Int16Array(N).fill(-1);
  st.walls.forEach((wl, k) => { if (wl.hp > 0) { const c = cellOf(st, wl.i + 0.5, wl.j + 0.5); if (c >= 0) wallAt[c] = k; } });
  // 0 geblokkeerd, 1 vrij, 2 bos, 3 op de muur, 4 poort (enkel verdediger). Op de muur klim je enkel van binnenuit:
  // de verdediger altijd, de aanvaller pas als hij binnen is (na een bres), en enkel voetvolk (zie canStep en climbs).
  const p0 = new Uint8Array(N); const p1 = new Uint8Array(N);
  // een gesloopte toren is een hoop puin: daar loop je over (st.grid blijft zoals bij het begin)
  const ruin = new Set();
  for (const u of st.units || []) if (u.k === 'tower' && u.hp <= 0) ruin.add(cellOf(st, u.x, u.y));
  for (let c = 0; c < N; c++) {
    const ch = st.grid[c] === 'b' && ruin.has(c) ? '.' : st.grid[c];
    if (ch === '~' || ch === 'b' || ch === 'x') continue;
    if ((ch === 'w' || ch === 'g') && wallAt[c] >= 0) { p1[c] = ch === 'g' ? 4 : st.enc ? 3 : 0; p0[c] = ch === 'w' && st.enc ? 3 : 0; continue; }
    p0[c] = p1[c] = ch === 'f' ? 2 : 1;
  }
  return { wallAt, p0, p1 };
}
const inside = (nv, c) => !!nv.ins && nv.ins.charCodeAt(c) === 49;

// ---------- waar geeft een bres doorgang? ----------
const near4 = (nv, c) => [c + 1, c - 1, c + nv.w, c - nv.w].filter((b) => b >= 0 && b < nv.N && Math.abs((b % nv.w) - (c % nv.w)) <= 1);
// Een hoek van de muur raakt binnen en buiten enkel schuin, en schuin tussen twee muurstukken door kan niemand. Valt een hoek,
// dan stort daarom ook een muurstuk ernaast mee in (partner): zo is elke bres een echte opening. Geeft dat stuk, of null
// (geen hoek, een open stad, er ligt al een bres naast, of er staat toch een gebouw achter).
function cornerPartner(st, nv, w) {
  if (!st.enc || !nv.ins || w.g) return null;
  const c = cellOf(st, w.i + 0.5, w.j + 0.5);
  if (c < 0) return null;
  const isWall = (b) => st.grid[b] === 'w' || st.grid[b] === 'g';
  const around = near4(nv, c);
  const has = (list, ins) => list.some((b) => !isWall(b) && inside(nv, b) === ins);
  if (has(around, true) && has(around, false)) return null; // een recht stuk: binnen en buiten liggen ernaast
  if (around.some((b) => isWall(b) && nv.wallAt[b] < 0)) return null; // de bres ernaast is er al
  // achter het stuk ernaast: vrije grond (2), een toren die nog kan vallen (1) of een gebouw (0)
  const room = (b) => (nv.p0[b] === 1 || nv.p0[b] === 2 ? 2 : st.units.some((u) => u.k === 'tower' && !u.tc && cellOf(st, u.x, u.y) === b) ? 1 : 0);
  let best = null; let bs = 0;
  for (const b of around) {
    const k = nv.wallAt[b];
    if (k < 0 || st.walls[k].g) continue;
    const list = [...around, ...near4(nv, b)].filter((q) => !isWall(q));
    if (!has(list, false)) continue;
    const s = Math.max(0, ...list.filter((q) => inside(nv, q)).map(room));
    if (s > bs || (s === bs && best && s > 0 && st.walls[k].hp < best.hp)) { bs = s; best = st.walls[k]; }
  }
  return best;
}
// Kan de aanvaller tot op het plein als dit muurstuk (st.walls[k]) valt? Niet als er een gebouw, een toren of water achter of
// voor ligt. Bewaard in nav (per toestand van de muren).
export function breachOpens(st, nv, k) {
  if (!nv.op) nv.op = new Int8Array(st.walls.length).fill(-1);
  if (nv.op[k] >= 0) return !!nv.op[k];
  const w = st.walls[k]; const pc = cellOf(st, st.plaza.x, st.plaza.y); const pl = pc >= 0 ? nv.lab0[pc] : -1;
  const o = cornerPartner(st, nv, w);
  const list = [w, ...(o ? [o] : []), ...(w.g ? st.walls.filter((x) => x.g && Math.abs(x.i - w.i) + Math.abs(x.j - w.j) === 1) : [])]
    .flatMap((x) => { const c = cellOf(st, x.i + 0.5, x.j + 0.5); return c >= 0 ? near4(nv, c) : []; })
    .filter((b) => nv.p0[b] === 1 || nv.p0[b] === 2);
  nv.op[k] = pl >= 0 && list.some((b) => nv.lab0[b] === pl) && list.some((b) => nv.lab0[b] !== pl && !inside(nv, b)) ? 1 : 0;
  return !!nv.op[k];
}
// Wat houdt je tegen achter een muurstuk dat geen doorgang geeft: 'tower' (sloop die ook), 'building' of 'water' (voor de browser)
export function breachBlock(st, nv, k) {
  if (breachOpens(st, nv, k)) return null;
  const w = st.walls[k]; const c = cellOf(st, w.i + 0.5, w.j + 0.5); const o = cornerPartner(st, nv, w);
  const cells = [...near4(nv, c), ...(o ? near4(nv, cellOf(st, o.i + 0.5, o.j + 0.5)) : [])];
  if (!o && st.enc) cells.push(...[c + nv.w + 1, c + nv.w - 1, c - nv.w + 1, c - nv.w - 1].filter((b) => b >= 0 && b < nv.N && inside(nv, b)));
  if (st.units.some((u) => u.k === 'tower' && !u.tc && u.hp > 0 && cells.includes(cellOf(st, u.x, u.y)))) return 'tower';
  return cells.some((b) => st.grid[b] === '~') && !cells.some((b) => st.grid[b] === 'b') ? 'water' : 'building';
}

// mag een eenheid van kant 'side' van tegel a naar tegel b stappen?
function canStep(nv, side, k, a, b) {
  const p = side ? nv.p1 : nv.p0;
  const pb = p[b];
  if (!pb) return false;
  const pa = p[a];
  if (pb === 3) {
    if (!climbs(k)) return false;
    // van buiten op de muur klimmen kan niet (enkel via de binnenkant)
    if (pa !== 3 && pa !== 4 && !inside(nv, a)) return false;
  }
  // van de muur naar buiten springen kan niet
  if (pa === 3 && pb !== 3 && pb !== 4 && !inside(nv, b)) return false;
  return true;
}
const standable = (nv, side, k, c) => c >= 0 && !!(side ? nv.p1 : nv.p0)[c] && ((side ? nv.p1 : nv.p0)[c] !== 3 || climbs(k));
// staat deze soldaat (van eender welke kant) bovenop de muur?
const onWall = (st, nv, u) => { if (u.k === 'tower') return false; const c = cellOf(st, u.x, u.y); return c >= 0 && (u.s ? nv.p1 : nv.p0)[c] === 3; };
// staat u (voetvolk, geen schutter) op de muur en vijand e beneden? Dan kan u hem niet slaan: van boven vechten enkel schutters
// (bogen, werpsperen, ...). Een toren naast de muur kan wel.
const offLevel = (st, nv, u, e) => meleeK(u.k) && mobile(e) && onWall(st, nv, u) && !onWall(st, nv, e);

// Welke tegels hangen aan elkaar (voor voetvolk van deze kant)? Een volgnummer per stuk, -1 = geblokkeerd. Op vrije grond, in bos en in
// een poort mag je altijd verder (dat is bijna alles); enkel als er een muur bij komt, beslist canStep.
function labels(nv, side) {
  const lab = new Int16Array(nv.N).fill(-1);
  const p = side ? nv.p1 : nv.p0;
  const { w, N } = nv;
  let next = 0; let qh = 0; let qt = 0;
  const q = new Int32Array(N);
  const step = (a, b) => {
    if (lab[b] >= 0 || !p[b] || ((p[a] === 3 || p[b] === 3) && !canStep(nv, side, 'spear', a, b))) return;
    lab[b] = next; q[qt++] = b;
  };
  for (let s = 0; s < N; s++) {
    if (!p[s] || lab[s] >= 0) continue;
    qh = 0; qt = 1; q[0] = s; lab[s] = next;
    while (qh < qt) {
      const a = q[qh++]; const x = a % w;
      if (x + 1 < w) step(a, a + 1);
      if (x > 0) step(a, a - 1);
      if (a + w < N) step(a, a + w);
      if (a >= w) step(a, a - w);
    }
    next++;
  }
  return lab;
}

// ---------- routes ----------
// rechte lijn zonder obstakels (in stapjes van een kwart tegel, ook geen hoeken afsnijden)
function clearLine(st, nv, side, k, ax, ay, bx, by) {
  const d = Math.sqrt(SQ(bx - ax) + SQ(by - ay));
  const n = Math.ceil(d / 0.25);
  const { x0, y0, w, h } = st.box; const p = side ? nv.p1 : nv.p0;
  let pi = Math.floor(ax) - x0; let pj = Math.floor(ay) - y0;
  if (pi < 0 || pj < 0 || pi >= w || pj >= h) return false;
  for (let s = 1; s <= n; s++) {
    const i = Math.floor(ax + ((bx - ax) * s) / n) - x0; const j = Math.floor(ay + ((by - ay) * s) / n) - y0;
    if (i === pi && j === pj) continue; // zolang hij in dezelfde tegel blijft, is er niets na te kijken
    if (i < 0 || j < 0 || i >= w || j >= h) return false;
    const prev = pj * w + pi; const c = j * w + i;
    // zonder muur in de buurt telt enkel of de tegel vrij is (zie canStep)
    if (!p[c] || ((p[c] === 3 || p[prev] === 3) && !canStep(nv, side, k, prev, c))) return false;
    if (i !== pi && j !== pj && (!canStep(nv, side, k, prev, pj * w + i) || !canStep(nv, side, k, prev, j * w + pi))) return false;
    pi = i; pj = j;
  }
  return true;
}

const SCR = {};
export const STATS = { paths: 0 };
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];

// De tegel van stuk l het dichtst bij tegel goal (even ver: het kleinste nummer). In ringen rond het doel: meestal ligt hij ernaast, en wie op
// een muur mikt, vraagt dit heel vaak (heel het raster aflopen was de helft van de rekentijd van een route).
function nearestLab(nv, lab, l, goal) {
  const { w, h } = nv; const gi = goal % w; const gj = (goal / w) | 0;
  let bd = Infinity; let bc = -1; const R = Math.max(w, h);
  for (let r = 0; r <= R && r * r <= bd; r++) {
    const j0 = Math.max(0, gj - r); const j1 = Math.min(h - 1, gj + r);
    for (let j = j0; j <= j1; j++) {
      const edge = j === gj - r || j === gj + r; const dj = (j - gj) * (j - gj);
      for (let i = gi - r; i <= gi + r; i += edge || !r ? 1 : 2 * r) {
        if (i < 0 || i >= w) continue;
        const c = j * w + i;
        if (lab[c] !== l) continue;
        const d = (i - gi) * (i - gi) + dj;
        if (d < bd || (d === bd && c < bc)) { bd = d; bc = c; }
      }
    }
  }
  return bc;
}

// A*: route van u naar (gx, gy) als lijst tussenstops. Kan het doel niet bereikt worden, dan tot zo dicht mogelijk
// (blk = true). Deterministisch: bij gelijke kosten wint het kleinste tegelnummer.
function findPath(st, nv, side, k, sx, sy, gx, gy) {
  const start = cellOf(st, sx, sy); let goal = cellOf(st, gx, gy);
  if (start < 0 || goal < 0) return null;
  if (start === goal) return { pts: [[R3(gx), R3(gy)]], blk: false };
  const { w, N } = nv; const p = side ? nv.p1 : nv.p0;
  // onbereikbaar doel (andere kant van de muur): mik op de bereikbare tegel die er het dichtst bij ligt
  const lab = side ? nv.lab1 : nv.lab0;
  let unreachable = false;
  if (lab[start] >= 0 && lab[goal] !== lab[start]) {
    unreachable = true;
    goal = nearestLab(nv, lab, lab[start], goal);
    if (goal === start) return { pts: [], blk: true };
  }
  const gi = goal % w; const gj = (goal / w) | 0;
  const hf = (c) => { const dx = Math.abs((c % w) - gi); const dy = Math.abs(((c / w) | 0) - gj); return dx > dy ? dx + 0.4142 * dy : dy + 0.4142 * dx; };
  if (!SCR.g || SCR.g.length < N) {
    SCR.g = new Float64Array(N); SCR.from = new Int32Array(N); SCR.closed = new Uint8Array(N);
    SCR.hf = new Float64Array(N * 8 + 8); SCR.hc = new Int32Array(N * 8 + 8);
  }
  const g = SCR.g; const from = SCR.from; const closed = SCR.closed; const HF = SCR.hf; const HC = SCR.hc;
  g.fill(Infinity, 0, N); from.fill(-1, 0, N); closed.fill(0, 0, N);
  STATS.paths++;
  let hn = 0;
  // de hoop (kleinste schatting eerst, bij gelijke schatting het kleinste tegelnummer): opschuiven in plaats van omwisselen
  const push = (f, c) => {
    let i = hn++;
    while (i > 0) { const pi = (i - 1) >> 1; const pf = HF[pi]; if (!(f < pf || (f === pf && c < HC[pi]))) break; HF[i] = pf; HC[i] = HC[pi]; i = pi; }
    HF[i] = f; HC[i] = c;
  };
  const pop = () => {
    const top = HC[0]; hn--;
    if (hn > 0) {
      const f = HF[hn]; const c = HC[hn]; let i = 0;
      for (;;) {
        let m = 2 * i + 1;
        if (m >= hn) break;
        const r = m + 1;
        if (r < hn && (HF[r] < HF[m] || (HF[r] === HF[m] && HC[r] < HC[m]))) m = r;
        if (!(HF[m] < f || (HF[m] === f && HC[m] < c))) break;
        HF[i] = HF[m]; HC[i] = HC[m]; i = m;
      }
      HF[i] = f; HC[i] = c;
    }
    return top;
  };
  g[start] = 0; push(hf(start), start);
  let best = start; let bestH = hf(start);
  let found = false;
  const H = nv.h;
  while (hn > 0) {
    const a = pop();
    if (closed[a]) continue;
    closed[a] = 1;
    if (a === goal) { found = true; break; }
    const ha = hf(a);
    if (ha < bestH || (ha === bestH && g[a] < g[best])) { best = a; bestH = ha; }
    const x = a % w; const y = (a / w) | 0; const ga = g[a]; const pa = p[a];
    for (let d = 0; d < 8; d++) {
      const D = DIRS[d]; const dx = D[0]; const dy = D[1];
      const nx = x + dx; const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= H) continue;
      const b = ny * w + nx; const pb = p[b];
      if (!pb || closed[b]) continue;
      const ng = ga + D[2] * (pb === 2 ? 1.6 : pb === 3 && side === 0 ? 3 : 1);
      if (!(ng < g[b])) continue;
      // zonder muur in de buurt telt enkel of de tegel vrij is (zie canStep)
      if ((pa === 3 || pb === 3) && !canStep(nv, side, k, a, b)) continue;
      if (dx && dy) {
        const c1 = a + dx; const c2 = a + dy * w;
        if (!p[c1] || !p[c2]) continue;
        if ((pa === 3 || p[c1] === 3 || p[c2] === 3) && (!canStep(nv, side, k, a, c1) || !canStep(nv, side, k, a, c2))) continue;
      }
      g[b] = ng; from[b] = a; push(ng + hf(b), b);
    }
  }
  const end = found ? goal : best;
  const cells = [];
  for (let c = end; c >= 0; c = from[c]) { cells.push(c); if (c === start) break; }
  cells.reverse();
  // tussenstops uitdunnen: zo ver mogelijk in een rechte lijn
  const pts = [];
  const ctr = (c) => { const { i, j } = cellXY(st, c); return [i + 0.5, j + 0.5]; };
  let cx = sx; let cy = sy; let idx = 0;
  while (idx < cells.length - 1) {
    // zo ver mogelijk vooruit in een rechte lijn (hooguit 14 tegels, stoppen bij het eerste obstakel)
    let far = idx + 1;
    for (let t = idx + 2; t < cells.length && t <= idx + 14; t++) {
      const [tx, ty] = ctr(cells[t]);
      if (!clearLine(st, nv, side, k, cx, cy, tx, ty)) break;
      far = t;
    }
    const [tx, ty] = ctr(cells[far]);
    pts.push([tx, ty]); cx = tx; cy = ty; idx = far;
  }
  if (found && !unreachable) {
    if (pts.length) pts[pts.length - 1] = [R3(gx), R3(gy)]; else pts.push([R3(gx), R3(gy)]);
  }
  if (!pts.length) pts.push(ctr(end));
  return { pts, blk: unreachable || !found };
}

// dichtstbijzijnde tegel rond (x, y) waar deze eenheid kan staan (en die nog plaats heeft)
function nearestStand(st, nv, side, k, x, y, ok = null, maxR = 8) {
  const c0 = cellOf(st, x, y);
  const i0 = Math.floor(x); const j0 = Math.floor(y);
  let best = -1; let bd = Infinity;
  for (let r = 0; r <= maxR; r++) {
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const c = cellOf(st, i0 + di + 0.5, j0 + dj + 0.5);
        if (c < 0 || !standable(nv, side, k, c) || (ok && !ok(c))) continue;
        const d = SQ(i0 + di + 0.5 - x) + SQ(j0 + dj + 0.5 - y);
        if (d < bd || (d === bd && c < best)) { bd = d; best = c; }
      }
    }
    if (best >= 0 && r >= 1) break;
  }
  return best >= 0 ? best : c0;
}

// ---------- replay: de vaste uitslag van een automatisch uitgerekende slag (zie FATE) ----------
// Per pool (kant|groep|soort, zoals battleOutcome telt) ligt vast hoeveel soldaten sneuvelen (q); d = hoeveel al.
// Gewonden tellen als levend (zoals de figuren op het scherm), dus wat je ziet, klopt met het rapport.
const poolKey = (u) => `${u.s}|${u.s ? u.g : ''}|${u.k}`; // zoals battleOutcome telt
const soldiers = (u, hp = u.hp) => (hp <= 0 ? 0 : Math.min(u.n || 1, Math.ceil(hp / u.hp0 - 1e-9))); // = aliveN

// fate: { win: 0 (aanvaller wint) | 1, left: { poolKey: overlevenden } }
// cal: { m: [sterkte aanvaller, sterkte verdediger], trial } (zie calibrate); trial = proefronde zonder bijsturing
export function setFate(st, fate, cal = null) {
  const n0 = {};
  for (const u of st.units) {
    if (u.k === 'tower') continue;
    u.pk = poolKey(u);
    n0[u.pk] = (n0[u.pk] || 0) + (u.n || 1);
  }
  const q = {}; const d = {}; const r = {};
  for (const k of Object.keys(n0)) {
    const left = Math.max(0, Math.round(Number(fate.left && fate.left[k]) || 0));
    q[k] = n0[k] - Math.min(n0[k], left); d[k] = 0; r[k] = 1;
  }
  const m = cal && Array.isArray(cal.m) ? [Number(cal.m[0]) || 1, Number(cal.m[1]) || 1] : [1, 1];
  const c0 = cal && Number(cal.c) > 0 ? Math.min(FATE.ramp, Number(cal.c)) : 0; // wanneer de winnaar in de proefronde begon te verliezen
  st.fate = { win: fate.win ? 1 : 0, n0, q, d, m: [...m], m0: [...m], r, c0, hk: {}, ow: 1, dn: 0, tr: cal && cal.trial ? 1 : 0 };
  return st;
}

const fateSum = (f, s, fighters = false) => {
  let q = 0; let d = 0;
  for (const k of Object.keys(f.q)) if (k.charCodeAt(0) === 48 + s && !(fighters && isSiege(k.slice(k.lastIndexOf('|') + 1)))) { q += f.q[k]; d += f.d[k]; }
  return { q, d };
};
const fateProg = (f, s, only = null) => {
  if (only) return f.q[only] ? Math.min(1, f.d[only] / f.q[only]) : 1;
  const t = fateSum(f, s);
  return t.q ? Math.min(1, t.d / t.q) : 1;
};
const fateOwes = (f, s) => Object.keys(f.q).some((k) => k.charCodeAt(0) === 48 + s && f.d[k] < f.q[k]);
const fateFull = (f, u) => !!u.pk && f.d[u.pk] >= f.q[u.pk]; // deze soort verliest niemand meer
// replay: zolang de winnaar nog verliezen moet lijden, slaat de verliezer niet op wie niet meer kan sneuvelen; daarna
// mikt de winnaar op wie nog moet vallen (bv. rammen die bij de bres bleven staan) en laat hij wie ontkomt lopen
// hoe ongraag de verliezer op e mikt (in tegels, bij de afstand opgeteld): liefst op wie nog het meest moet verliezen
const fateAim = (st, u, e) => { const f = st.fate; if (!f || f.tr || !f.ow || u.s === f.win || !e.pk || !f.q[e.pk]) return 0; return FATE.aim * Math.min(1, f.d[e.pk] / f.q[e.pk]); };
const fateSkip = (st, u, e) => !!st.fate && !st.fate.tr && fateFull(st.fate, e) && (st.fate.ow ? u.s !== st.fate.win : u.s === st.fate.win);

// moet de winnaar nog maar een klein restje verliezen (FATE.wounds)? Dat mag na de slag aan de wonden bezwijken. Verliest
// hij volgens het rapport al zijn soldaten, dan is dat zeker zo voor de laatste (die bleef staan tot de verliezer op was).
function fateWounds(f) {
  const W = f.win; let q = 0; let owe = 0; let left = 0;
  for (const k of Object.keys(f.q)) {
    if (k.charCodeAt(0) !== 48 + W) continue;
    const o = f.q[k] - f.d[k];
    q += f.q[k];
    if (!isSiege(k.slice(k.lastIndexOf('|') + 1))) left += f.n0[k] - f.d[k];
    if (o <= 0) continue;
    if (o > Math.max(1, Math.floor(f.q[k] * FATE.woundsK))) return false;
    owe += o;
  }
  return owe <= Math.floor(q * FATE.wounds) || (owe === 1 && left === 1) || fateLeft(f, 1 - W) === 0;
}
// hoeveel strijders (geen belegeringstuig) kant s nog heeft
function fateLeft(f, s) {
  let n = 0;
  for (const k of Object.keys(f.q)) if (k.charCodeAt(0) === 48 + s && !isSiege(k.slice(k.lastIndexOf('|') + 1))) n += f.n0[k] - f.d[k];
  return n;
}
// is de verliezer verslagen? De winnaar heeft zijn verliezen, of de verliezer kan ze hem niet meer toebrengen: hij heeft
// enkel nog belegeringstuig, of van de winnaar moet enkel nog de laatste vallen (die blijft staan tot de verliezer op is)
function fateBeaten(f) {
  if (!f.ow) return true;
  const W = f.win;
  if (fateLeft(f, 1 - W) === 0) return true;
  let owe = 0;
  for (const k of Object.keys(f.q)) if (k.charCodeAt(0) === 48 + W) owe += Math.max(0, f.q[k] - f.d[k]);
  return owe === 1 && fateLeft(f, W) === 1;
}

// hoeveel soldaten van pool k nu nog mogen sneuvelen. De verliezer blijft overeind zolang de winnaar zijn verliezen nog
// niet heeft (hooguit 35% voor op de winnaar, en nooit de laatste): zo kan hij ze toebrengen. Rammen tellen daarbij niet
// mee (die raken geen soldaten). Moet de winnaar nog maar een restje verliezen (fateWounds), dan mag de verliezer vallen.
// Omgekeerd houdt de winnaar altijd één strijder over zolang er van de verliezer nog moeten vallen (wie zou hen anders
// verslaan?), ook als hij volgens het rapport iedereen verliest.
function fateRoom(st, k) {
  const f = st.fate;
  let room = f.q[k] - f.d[k];
  if (room <= 0) return 0;
  const L = 1 - f.win;
  if (k.charCodeAt(0) === 48 + f.win && !isSiege(k.slice(k.lastIndexOf('|') + 1)) && fateOwes(f, L)) {
    let left = 0;
    for (const j of Object.keys(f.q)) if (j.charCodeAt(0) === 48 + f.win && !isSiege(j.slice(j.lastIndexOf('|') + 1))) left += f.n0[j] - f.d[j];
    room = Math.min(room, left - 1);
  }
  if (k.charCodeAt(0) === 48 + L && !isSiege(k.slice(k.lastIndexOf('|') + 1)) && !fateWounds(f)) {
    const w = fateSum(f, f.win);
    if (w.d < w.q) {
      const l = fateSum(f, L, true);
      room = Math.min(room, Math.min(l.q - 1, Math.floor(l.q * (w.d / w.q + 0.35))) - l.d);
    }
  }
  return Math.max(0, room);
}

// hoeveel levens e verliest bij een klap van dmg: wie niet meer mag sneuvelen, raakt enkel gewond
function fateCap(st, e, dmg) {
  const f = st.fate;
  if (f.tr || !e.pk || f.q[e.pk] == null || dmg <= 0) return dmg;
  const a0 = soldiers(e);
  let nh = R3(e.hp - dmg);
  let die = a0 - soldiers(e, nh);
  if (die > 0) {
    const room = fateRoom(st, e.pk);
    if (die > room) {
      const keep = a0 - room; // zoveel soldaten blijven leven (gewond)
      nh = R3(Math.max(nh, (keep - 1) * e.hp0 + Math.min(2, e.hp0 * 0.1)));
      die = room;
    }
  }
  nh = Math.min(e.hp, nh);
  if (die > 0) f.d[e.pk] += die;
  return e.hp - nh;
}

// schade van kant s aan doelwit e in een replay
function fateDmg(st, s, e, d) {
  const f = st.fate;
  const win = s === f.win;
  if (e.tc) return 0; // het stadscentrum (pijlen van de bezetting) valt niet
  if (e.k === 'tower') return win ? d * f.m[s] : 0; // de verliezer sloopt geen torens (die bleven echt staan)
  if (e.wall || f.tr) return d * f.m[s];
  if (win && f.dn) return fateCap(st, e, d * f.m[s] * FATE.chase); // de verliezer is verslagen: wie nog rondloopt, valt snel
  if (!win && e.pk) { f.hl = st.n; f.hk[e.pk] = st.n; } // de verliezer raakt de winnaar (zie fateTick: enkel dan bijsturen)
  return fateCap(st, e, d * f.m[s] * (f.r[e.pk] || 1));
}

// één soldaat van de winnaar die nog moet sneuvelen, valt door een klap of pijl van de dichtstbijzijnde vijand
function fateStrike(st) {
  const f = st.fate; const bt = st.n * FB.tick;
  const foes = st.units.filter((u) => u.s !== f.win && u.hp > 0 && u.k !== 'ram');
  let best = null; let by = null; let bd = Infinity;
  for (const e of st.units) {
    if (e.s !== f.win || e.hp <= 0 || !e.pk || fateRoom(st, e.pk) <= 0) continue;
    for (const a of foes) { const d = SQ(a.x - e.x) + SQ(a.y - e.y); if (d < bd || (d === bd && e.id < best.id)) { bd = d; best = e; by = a; } }
  }
  if (!best) return;
  const a = soldiers(best);
  best.hp = a > 1 ? R3((a - 1.5) * best.hp0) : 0;
  if (best.hp <= 0) best.died = bt;
  f.d[best.pk]++; f.sk = (f.sk || 0) + 1;
  by.at = bt; by.ax = R3(best.x); by.ay = R3(best.y); // het slaan of schieten tonen
}

// iedereen die nog moest sneuvelen, bezwijkt aan zijn wonden (de zwaarst gewonden eerst); geeft het aantal (per kant in
// f.wn, voor het eindscherm)
function fateSettle(st) {
  let n = 0;
  const f = st.fate; const bt = st.n * FB.tick;
  if (!f.wn) f.wn = [0, 0];
  for (const k of Object.keys(f.q)) {
    let owe = f.q[k] - f.d[k];
    if (owe <= 0) continue;
    const s = k.charCodeAt(0) - 48;
    const list = st.units.filter((u) => u.pk === k && u.hp > 0).sort((a, b) => a.hp - b.hp || a.id - b.id);
    for (const u of list) {
      while (owe > 0 && u.hp > 0) {
        const a = soldiers(u);
        u.hp = a > 1 ? R3((a - 1) * u.hp0 - 0.5 * u.hp0) : 0;
        owe--; f.d[k]++; n++; f.wn[s]++;
        if (u.hp <= 0) u.died = bt;
      }
      if (owe <= 0) break;
    }
  }
  return n;
}

// elke tik: tellen wie er sneuvelde, schade bijsturen, de verliezer laten aanvallen of vluchten als het moet
// tellen wie er al sneuvelde (per pool)
function fateCount(st) {
  const f = st.fate;
  const alive = {};
  for (const u of st.units) if (u.pk && u.hp > 0) alive[u.pk] = (alive[u.pk] || 0) + soldiers(u);
  for (const k of Object.keys(f.q)) f.d[k] = f.n0[k] - (alive[k] || 0);
}

function fateTick(st, nv, M) {
  const f = st.fate;
  fateCount(st);
  const bt = (st.n - st.ph1) * FB.tick;
  const W = f.win; const L = 1 - W;
  f.ow = fateOwes(f, W) ? 1 : 0;
  f.dn = fateBeaten(f) ? 1 : 0;
  if ((st.n - st.ph1) % 10 !== 0) return;
  // (een proefronde speelt dezelfde bewegingen, maar zonder bijsturing van de schade)
  const pl = fateProg(f, L);
  if (!f.tr) {
    // een slag die blijft hangen: de winnaar wordt pas na 2 min (langzaam) sterker
    f.m[W] = R3(f.m0[W] * Math.min(FATE.maxM, 1 + Math.max(0, bt - FATE.ramp) / FATE.rampK));
    // de winnaar verliest zijn soldaten in hetzelfde tempo als de verliezer, en hoe dan ook binnen ±2 min; loopt het uit
    // de pas, dan schuift de sterkte van de verliezer langzaam bij (de kalibratie zette ze al ongeveer goed)
    const pw = fateProg(f, W);
    const want = Math.min(1, Math.max(pl, (bt - f.c0) / FATE.pace));
    const up = 1 + FATE.drift;
    // (enkel sterker als de verliezer hen ook echt raakt: anders stapelt het zich op tot ze elkaar treffen)
    const hit = (t) => t != null && st.n - t <= 30;
    if (pw < want - 0.08) { if (hit(f.hl)) f.m[L] = R3(Math.min(f.m0[L] * 2, f.m[L] * up)); }
    else if (pw > want + FATE.lead) f.m[L] = R3(Math.max(f.m0[L] / 2, f.m[L] / up));
    // en per soort: wie achterloopt op zijn verliezen, krijgt wat meer schade (schutters achteraan, ruiters, ...)
    for (const k of Object.keys(f.r)) {
      if (k.charCodeAt(0) !== 48 + W) continue;
      const p = fateProg(f, W, k);
      if (p < want - 0.08) { if (hit(f.hk[k])) f.r[k] = R3(Math.min(3, f.r[k] * up)); }
      else if (p > want + FATE.lead) f.r[k] = R3(Math.max(0.5, f.r[k] / up));
    }
  }
  // geen vooruitgang meer bij de winnaar (de verliezer raakt ze niet: schutters op de muur, ruiters achteraan, ...):
  // zijn regimenten die nog verliezen moeten lijden, trekken naar de dichtstbijzijnde vijand
  // (geteld vanaf het moment dat de verliezer op hen afgaat, f.hs: tot dan is er geen reden om vooruit te gaan)
  const wd = fateSum(f, W).d - (f.sk || 0); // vooruitgang zonder de klappen van het vangnet (fateStrike)
  if (f.wd !== wd) { f.wd = wd; f.wt = st.n; }
  if (!f.dn && f.hs == null && (pl >= FATE.hunt || bt >= FATE.push)) f.hs = st.n;
  const still = f.hs == null ? 0 : st.n - Math.max(f.wt ?? st.ph1, f.hs);
  if (!f.dn && still >= FATE.stall / FB.tick && st.n - (f.wm ?? 0) >= FATE.stall / FB.tick) {
    f.wm = st.n;
    const foes = st.units.filter((u) => u.s === L && u.hp > 0); // ook torens en het stadscentrum: die schieten
    if (foes.length) {
      for (const r of st.regs) {
        if (r.s !== W || r.st === 'rout') continue;
        const list = M.get(r.id);
        if (!list || !list.length || fateFull(f, list[0])) continue;
        const c = centroid(list); const e = nearestTo(foes, c);
        const fv = unitVec(e.x - c.x, e.y - c.y, { x: r.fx, y: r.fy });
        regMove(st, nv, r, list, e.x, e.y, fv.x, fv.y, regSpeed(st, r), null);
      }
    }
  }
  // zit het echt vast: elke seconde één soldaat die nog moet sneuvelen, geraakt door de dichtstbijzijnde vijand
  if (!f.tr && !f.dn && still >= FATE.stuck / FB.tick && st.n - (f.ws ?? 0) >= 10) {
    f.ws = st.n;
    fateStrike(st);
  }
  // wie van de winnaar nog moet vallen (de verliezer gaat daarop af als hij bijna op is of het lang duurt)
  const hunt = !f.dn && (pl >= FATE.hunt || bt >= FATE.push) ? st.units.filter((u) => u.s === W && u.hp > 0 && mobile(u) && !fateFull(f, u)) : null;
  for (const r of st.regs) {
    if (r.s !== L || r.st === 'rout' || role(r.k) === 'siege') continue;
    const list = M.get(r.id);
    if (!list || !list.length) continue;
    if (!f.dn) {
      // de winnaar moet nog verliezen lijden: de verliezer valt aan wie nog moet vallen (de dichtste), of anders gewoon aan
      if (hunt && hunt.length && !r.eng && !r.spread && st.n - (r.ht ?? -99) >= 30) { r.ht = st.n; regAttack(r, aimAt(st, r, hunt, centroid(list))); }
      else if (bt >= FATE.push && r.st === 'hold' && !r.spread) regCharge(r);
      continue;
    }
    // de winnaar heeft zijn verliezen: de verliezer breekt en vlucht (de winnaar zet de achtervolging in, zie hieronder);
    // wie ingesloten raakte en zich omdraaide (r.cn), vecht door
    if (f.tr) continue;
    if (!r.cn) regRout(st, r, list, M);
    else if (!r.eng && st.n - (r.ht ?? -99) >= 30) {
      const foes = st.units.filter((u) => u.s === W && u.hp > 0 && mobile(u));
      if (foes.length) { r.ht = st.n; regAttack(r, nearestTo(foes, centroid(list))); }
    }
  }
  if (f.tr) return;
  // geraakt de winnaar niet meer bij wie nog moet vallen (vluchters op een plek waar hij niet komt), dan draaien die zich
  // na een tijdje om en vechten ze terug
  const ld = fateSum(f, L).d;
  if (f.ld !== ld) { f.ld = ld; f.lt = st.n; }
  if (f.dn && f.od == null) f.od = st.n;
  if (f.dn && fateOwes(f, L) && st.n - Math.max(f.lt ?? st.n, f.od, f.cn ?? 0) >= FATE.corner / FB.tick) {
    f.cn = st.n;
    const foes = st.units.filter((u) => u.s === W && u.hp > 0 && mobile(u));
    for (const r of st.regs) {
      if (r.s !== L || r.st !== 'rout' || role(r.k) === 'siege' || !foes.length) continue;
      const list = M.get(r.id);
      if (!list || !list.length) continue;
      r.cn = 1; r.mo = Math.max(r.mo ?? 0, 50); r.ht = st.n;
      regAttack(r, nearestTo(foes, centroid(list)));
    }
  }
  // achtervolgen en opruimen: de winnaar heeft zijn verliezen, maar van de verliezer moeten er nog vallen (wie vlucht, een
  // katapult die buiten bereik blijft, schutters achter een muur): zijn vrije regimenten gaan erop af
  if (f.dn && st.n - (f.wo ?? st.ph1) >= FATE.mop / FB.tick && fateOwes(f, L)) {
    f.wo = st.n;
    const owe = st.units.filter((u) => u.s === L && u.hp > 0 && mobile(u) && !fateFull(f, u));
    if (owe.length) {
      for (const r of st.regs) {
        if (r.s !== W || (r.st !== 'hold' && r.st !== 'move') || r.spread || isSup(r.k)) continue;
        const list = M.get(r.id);
        if (!list || !list.length || role(r.k) === 'siege') continue;
        regAttack(r, nearestTo(owe, centroid(list)));
      }
    }
  }
}

// Het slagveld uit een recept (saveReplay in game.js, raidReplay hieronder): dezelfde stad, legers en richting.
// ai = [aanvaller, verdediger] door de computer geleid, extra = wat enkel voor een echte slag telt (voordeel, geen plein).
function recipeBattle(rec, ai, extra = {}) {
  const v = rec.view || {};
  const camp = rec.kind === 'camp' || rec.kind === 'field'; // geen stad: roverskamp of open veld
  const town = camp ? null : {
    buildings: (v.buildings || []).map((b) => ({ ...b })), walls: [...(v.walls || [])], gates: [...(v.gates || [])], civ: v.civ || null, wallHp: v.wallHp ?? null,
    terr: { seed: v.seed, cl: v.cl || [], lots: v.lots || [] }, tech: rec.techD || null,
  };
  const st = createBattle({
    kind: rec.kind === 'field' ? 'field' : camp ? 'camp' : 'town', att: rec.att, defGroups: rec.defGroups, town, townId: v.seed, campSeed: rec.campSeed,
    dir: rec.dir, aiAtt: ai[0], aiDef: ai[1], now: 0, techA: rec.techA, techD: rec.techD, smithyA: rec.smithyA, smithyD: rec.smithyD,
    civA: rec.civA, civD: rec.civD, ...extra,
  });
  st.meta = {
    attInit: rec.att, defInit: Object.fromEntries(rec.defGroups.map((g) => [g.key, g.units])), style: rec.style || null,
    level: rec.level || 0, view: v, att: rec.side.att, def: rec.side.def,
  };
  return st;
}

// Een automatisch uitgerekende slag zelf overspelen (enkel in de browser, zonder gevolgen): jij voert het bevel over jouw kant
// (rec.role), de computer over de andere. Zoals een echte live slag: er ligt niets vast.
export function duelBattle(rec) {
  const def = rec.role === 'def';
  return recipeBattle(rec, [def, !def], { edge: rec.edge || null, even: rec.convoy ? 2 : 0 });
}
// de uitslag van zo'n slag, in dezelfde vorm als battles.result (edelmannen en verzorgde gewonden zoals in een echte slag)
export function duelResult(rec, st) {
  const o = battleOutcome(st);
  const attLeft = noblesAfter(o.attLeft, rec.att, o.attWins);
  const groupsLeft = rec.defGroups.map((g) => ({ key: g.key, units: noblesAfter(o.defLeft[g.key] || {}, g.units, !o.attWins) }));
  const r = tendWounded({
    attWins: o.attWins, attLeft, attLost: subtractUnits(rec.att, attLeft), groupsLeft,
    groupsLost: rec.defGroups.map((g, i) => ({ key: g.key, units: subtractUnits(g.units, groupsLeft[i].units) })),
  }, rec.heal || [0, 0]);
  const defLost = {};
  for (const g of r.groupsLost) for (const k of Object.keys(g.units)) if (g.units[k] > 0) defLost[k] = (defLost[k] || 0) + g.units[k];
  return { attWins: r.attWins, attLost: r.attLost, defLost, healed: r.healed || null, retreat: o.retreat, dretreat: o.dretreat };
}

// De slag van een replay: de computer aan beide kanten, en de vaste uitslag.
export function replayBattle(rec, cal = null) {
  const st = recipeBattle(rec, [true, true], { home: false }); // de uitslag ligt vast: geen thuisvoordeel nodig
  const camp = rec.kind === 'camp' || rec.kind === 'field';
  // het stadscentrum schiet mee (de bezetting en de dorpelingen: in het automatische gevecht een deel van de verdediging)
  const tc = camp ? null : ((rec.view || {}).buildings || []).find((b) => b.type === 'tc');
  if (tc) {
    const z = (BUILDINGS.tc && BUILDINGS.tc.size) || 2;
    st.units.push({ id: st.uid++, s: 1, k: 'tower', b: 0, tc: 1, L: 1, x: tc.x + z / 2, y: tc.y + z / 2, hp: TOWER.hp[1], hp0: TOWER.hp[1], n: 1, cd: 600, tg: null, tw: -1, at: -1 });
  }
  setFate(st, rec.fate, cal);
  st.meta.replay = true;
  return st;
}

// ---------- kalibratie van een replay (zie FATE en CAL) ----------
// welk deel van zijn soldaten (zonder belegeringstuig, tenzij hij enkel dat heeft) kant s al verloor (key 'd') of
// volgens het rapport verliest (key 'q')
function fateShare(f, s, key) {
  let a = 0; let n = 0; let a2 = 0; let n2 = 0;
  for (const k of Object.keys(f.q)) {
    if (k.charCodeAt(0) !== 48 + s) continue;
    a2 += f[key][k]; n2 += f.n0[k];
    if (isSiege(k.slice(k.lastIndexOf('|') + 1))) continue;
    a += f[key][k]; n += f.n0[k];
  }
  return n ? a / n : n2 ? a2 / n2 : 0;
}

// x = 2^(i/4), enkel met vierkantswortels en vermenigvuldigen: overal (elke browser) exact hetzelfde getal
function calX(i) {
  const b = i < 0 ? 1 / Math.sqrt(Math.SQRT2) : Math.sqrt(Math.SQRT2);
  let v = 1;
  for (let k = Math.abs(i); k > 0; k--) v *= b;
  return R3(v);
}
// sterktes [aanvaller, verdediger] voor stap i: de verliezer x = 2^(i/4) keer zo sterk; onder 2^floor wordt in de plaats
// de winnaar sterker (een verdediger die volgens het rapport won dankzij wat de slag niet toont, bv. de bezetting)
function calM(W, i) {
  const F = CAL.floor * 4;
  const l = calX(Math.max(i, F)); const w = calX(Math.max(i, F) - i);
  return W ? [l, w] : [w, l];
}

// Eén proefronde met de verliezer x keer zo sterk, zonder bijsturing en zonder dat iemand vlucht. Uitkomst g: het deel van
// zijn soldaten dat de winnaar verloor; boven 1 als de verliezer won (1 + het deel dat hij overhield).
// Generator: geeft om de 40 tikken de beurt terug (met hoe ver de proefronde is), zodat de browser in stukjes kan rekenen.
function* calTrial(rec, i, T) {
  const W = rec.fate.win ? 1 : 0; const L = 1 - W;
  const st = replayBattle(rec, { trial: true, m: calM(W, i) });
  const lim = CAL.ms / FB.tick;
  let c = 0; // slagtijd van het eerste verlies van de winnaar
  while (st.over == null) {
    stepTo(st, st.t + 40 * FB.tick, 40);
    fateCount(st);
    if (!c && st.ph1 != null && fateShare(st.fate, W, 'd') > 0) c = (st.n - st.ph1) * FB.tick;
    if (st.ph1 != null && st.n - st.ph1 >= lim) break;
    if (fateShare(st.fate, W, 'd') > T + CAL.over) break; // de winnaar verloor al veel te veel: x is te groot
    yield st.ph1 == null ? 0 : (st.n - st.ph1) / lim;
  }
  fateCount(st);
  const lw = fateShare(st.fate, W, 'd');
  if (st.over === W) return { g: lw, c };
  if (st.over === L) return { g: 1 + (1 - fateShare(st.fate, L, 'd')), c };
  // nog niet beslist: doortrekken (verliest de winnaar in dit tempo alles vóór de verliezer op is, dan wint de verliezer)
  const g = lw / Math.max(0.05, fateShare(st.fate, L, 'd'));
  return { g: g <= 1 ? Math.max(lw, g) : Math.min(2, 1 + (g - 1) / g), c };
}

// Zoek de sterkte x van de verliezer waarbij de winnaar in een proefronde ongeveer zoveel verliest als in het rapport
// (T). x op een vast rooster (2^(i/4), tussen 2^lo en 2^hi); hooguit CAL.tries proefrondes. Deterministisch: elke browser
// vindt hetzelfde. Geeft { m: [sterkte aanvaller, sterkte verdediger], x, g, T, c, n } (voor setFate / replayBattle; c =
// slagtijd waarop de winnaar in die proefronde begon te verliezen: vanaf dan telt FATE.pace).
// Geeft tussendoor de geschatte voortgang (0..1) terug.
export function* calibrateSteps(rec) {
  const W = rec.fate.win ? 1 : 0;
  const T = fateShare(replayBattle(rec, { trial: true }).fate, W, 'q');
  const seen = new Map();
  const tryI = function* (i) {
    if (!seen.has(i)) {
      const it = calTrial(rec, i, T); const k = seen.size;
      for (;;) { const r = it.next(); if (r.done) { seen.set(i, r.value); break; } yield Math.min(0.99, (k + r.value) / CAL.tries); }
    }
    return seen.get(i);
  };
  let lo = null; let hi = null; // hoogste i met g < T, laagste i met g > T
  let best = null;
  let i = 0;
  for (let n = 0; n < CAL.tries; n++) {
    const { g, c } = yield* tryI(i);
    // het beste tot nu: de juiste winnaar en zo dicht mogelijk bij T
    const err = Math.abs(g - T) + (g > 1 ? 1 : 0);
    if (!best || err < best.err || (err === best.err && Math.abs(i) < Math.abs(best.i))) best = { i, g, c, err };
    if (Math.abs(g - T) <= CAL.tol) break;
    if (g < T) { if (lo == null || i > lo.i) lo = { i, g }; } else if (hi == null || i < hi.i) hi = { i, g };
    let next;
    if (lo && hi) {
      if (hi.i - lo.i <= 1) break; // zo fijn gaat het rooster niet
      const fr = Math.min(0.75, Math.max(0.25, (T - lo.g) / ((hi.g - lo.g) || 1)));
      next = Math.max(lo.i + 1, Math.min(hi.i - 1, Math.round(lo.i + (hi.i - lo.i) * fr)));
    } else if (lo) next = Math.min(CAL.hi * 4, lo.i + CAL.step);
    else next = Math.max(CAL.lo * 4, hi.i - CAL.step);
    if (seen.has(next)) break;
    i = next;
  }
  return { m: calM(W, best.i), x: calX(best.i), g: R3(best.g), T: R3(T), c: best.c, n: seen.size };
}

// hetzelfde in één keer (tests, Node)
export function calibrate(rec) {
  const it = calibrateSteps(rec);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

const replayLook = (s) => ({
  seed: s.terr.seed, civ: s.civ || null, buildings: s.buildings.filter((q) => !q.rp).map((b) => ({ id: b.id, type: b.type, x: b.x, y: b.y, level: b.level })),
  walls: s.walls || [], gates: s.gates || [], cl: s.terr.cl || [], lots: s.terr.lots || [], wallHp: s.wallHp ?? null,
});

// replay van een overval van de barbaren die automatisch verliep (het recept e.rp staat in het logboek van je stad,
// raidAuto in sim.js); de stad zoals ze nu is. me = { town, name, color }
export function raidReplay(s, e, me) {
  const rp = e.rp;
  const camp = territory(s.terr.seed).camp;
  const left = rp.fate.left || {};
  const defLost = {};
  for (const [k, n] of Object.entries(rp.home || {})) if (n > 0) defLost[k] = Math.max(0, n - (left[`1|home|${k}`] || 0));
  const tc = s.buildings.find((b) => b.type === 'tc');
  return {
    kind: 'raid', title: me.town, role: 'def', at: e.t, until: e.t + REPLAY.ms,
    att: { barbarian: rp.n }, defGroups: [{ key: 'home', units: rp.home || {} }], smithyD: rp.smithy || 0, techD: s.tech || null,
    dir: camp ? { x: camp.x - (TC_POS.x + 1), y: camp.y - (TC_POS.y + 1) } : { x: -1, y: 0 },
    view: replayLook(s), style: { civ: s.civ, age: tc ? tc.level : 1 },
    side: { att: { name: 'Barbaren', color: '#6b4a2b' }, def: { name: me.name, color: me.color || '#2e6fb5' } },
    fate: rp.fate, res: { attWins: rp.fate.win === 0, attLost: { barbarian: Math.max(0, rp.n - (left['0||barbarian'] || 0)) }, defLost, loot: rp.loot || {}, healed: rp.healed || null },
  };
}

// het doelwit uit list waar de verliezer het liefst op afgaat (dichtbij en van een soort die nog moet verliezen)
function aimAt(st, r, list, c) {
  let best = list[0]; let bd = Infinity;
  for (const e of list) { const d = Math.sqrt(SQ(e.x - c.x) + SQ(e.y - c.y)) + fateAim(st, r, e); if (d < bd) { bd = d; best = e; } }
  return best;
}

// replay: de winnaar vlucht nooit, de verliezer pas als de winnaar zijn verliezen heeft (proefronde: niemand)
const fateMayRout = (st, r) => !st.fate.tr && r.s !== st.fate.win && !!st.fate.dn && !r.cn;

// ---------- een nieuw slagveld ----------
// o: { kind: 'town'|'camp', att, defGroups: [{key, units}], town (staat van de stad), townId, campSeed, level,
//      dir: {x, y} (vanuit het doel naar waar de aanvaller vandaan komt), smithyA, smithyD, aiAtt, aiDef, now,
//      civA, civD (volk van elke kant: kledij van de soldaten; civD valt terug op het volk van de stad),
//      edge: voordeel van een oude rivaal (rivalEdge in rules.js), bovenop de smidse,
//      wait: [aanvaller, verdediger] = die speler zit nog niet in de slag (vriendschappelijke slag: de uitdager) }
// st.wait: zolang een kant nog niet aanwezig is, staat de opstelling stil (st.dw telt de tikken dat er gewacht werd). Een
// bevel van die kant (ook { join: true } van de server zodra de speler de slag opent, of { ai: true }) maakt hem aanwezig.
export function createBattle(o) {
  const p = buildStart(o);
  while (!buildStep(p));
  return p.st;
}

// Een slagveld opbouwen in stappen. In één keer kost dat een pas gestarte server 15-35 ms, en Cloudflare telt de rekentijd per verzoek (±10 ms):
// de server doet daarom per peiling enkele stappen (prepBattle in game.js) en bewaart p ertussen als JSON; de browser (replay) doet ze in één keer.
// p = { o: de opdracht, st: het slagveld tot nu toe, k: de volgende stap, j: de volgende rij van het raster, n: gedane stappen, all: alle stappen }.
// Elke stap mag enkel lezen wat in p staat: zo is de uitkomst dezelfde, hoe je ze ook verdeelt (tests/battlecpu.test.js).
const ROWS = 14; // zoveel rijen van het raster per stap
const STEPS = { open: openStep, rows: rowsStep, close: closeStep, edge: edgeStep, troops: troopsStep, att: (p) => deployAttack(p.st, nav(p.st)), def: (p) => deployDefense(p.st, nav(p.st)) };
const NEXT = ['open', 'rows', 'close', 'edge', 'troops', 'att', 'def'];
export function buildStart(o) {
  // edelmannen wachten buiten, aan beide kanten: ze staan niet op het slagveld (zie withoutNobles; hun leger wint = ze leven)
  return { o: { ...o, att: withoutNobles(o.att), defGroups: o.defGroups.map((g) => ({ ...g, units: withoutNobles(g.units) })) }, st: null, k: 0, j: 0, n: 0, all: NEXT.length };
}
// Hoe zwaar is de volgende stap ongeveer (ms op een pas gestarte server)? De server stopt voor dit verzoek zodra hij aan BUILD.load zit.
const COST = { open: 2, rows: 3, close: 1.5, edge: 1.5, troops: 1, att: 3, def: 3 };
export const BUILD = { load: 3 }; // (Infinity = alles in één verzoek: tests/clock.js)
export const buildCost = (p) => COST[NEXT[p.k]];
// één stap; true = het slagveld (p.st) is klaar
export function buildStep(p) {
  if (STEPS[NEXT[p.k]](p) !== false) p.k++; // false = deze stap is nog niet af (rowsStep)
  p.n++;
  return p.k >= NEXT.length;
}

function openStep(p) {
  const { o } = p;
  const st = {
    v: FB.v, kind: o.kind, t0: o.now, t: o.now, n: 0, phase: 'deploy', ph1: null, nv: 0,
    ma: (1 + 0.05 * (o.smithyA || 0)) * (1 + ((o.edge && o.edge[0]) || 0)), md: (1 + 0.05 * (o.smithyD || 0)) * (1 + ((o.edge && o.edge[1]) || 0)),
    units: [], regs: [], walls: [], q: [], ack: [], ai: [!!o.aiAtt, !!o.aiDef], ready: [!!o.aiAtt, !!o.aiDef],
    cap: 0, over: null, retreat: false, uid: 1, aiF: -1, tk: [pickTech(o.techA), pickTech(o.techD)], el: [eliteOf(o.techA), eliteOf(o.techD)],
    cv: [o.civA || null, o.civD || (o.town && o.town.civ) || null], // volk van elke kant (enkel voor het uitzicht van de soldaten)
  };
  // geen plein te veroveren: 1 = twee gelijke kanten (Slag om de Vallei), na maxMs wint het leger dat het meest waard is; 2 = de
  // Koninklijke Karavaan, de aanvaller moet alle wachters verslaan of verjagen
  if (o.even) st.even = Number(o.even) || 1;
  if (o.kind === 'town' && o.home !== false) st.hm = 1; // thuisvoordeel en felheid (FB.home, FB.grit); een slag van vroeger heeft dit niet
  if (o.wait && (o.wait[0] || o.wait[1])) { st.wait = [!!o.wait[0], !!o.wait[1]]; st.dw = 0; }
  st.grid = '';
  if (o.kind === 'town' && o.town) townBox(st, o.town);
  else if (o.kind === 'field') fieldBox(st);
  else campBox(st);
  p.st = st; p.j = st.box.y0; p.all += Math.ceil(st.box.h / ROWS) - 1;
}

// het raster, een aantal rijen per keer
function rowsStep(p) {
  const { o, st } = p; const j1 = Math.min(st.box.y0 + st.box.h, p.j + ROWS);
  if (o.kind === 'town' && o.town) townRows(st, o.town, o.townId, p.j, j1);
  else if (o.kind === 'field') fieldRows(st, o.campSeed || 1, p.j, j1);
  else campRows(st, o.campSeed || 1, p.j, j1);
  p.j = j1;
  return j1 >= st.box.y0 + st.box.h;
}

// muren, torens en het plein
function closeStep(p) {
  const { o, st } = p;
  if (o.kind === 'town' && o.town) townWalls(st, o.town);
  else st.towerDefs = [];
  delete o.town; // (vanaf hier niet meer nodig: dat spaart lezen en bewaren)
}

// de opstelplaats van de aanvaller en het veld ervoor
function edgeStep(p) {
  const { o, st } = p;
  let dx = Number(o.dir && o.dir.x) || 0; let dy = Number(o.dir && o.dir.y) || 0;
  const dl = Math.sqrt(dx * dx + dy * dy);
  if (dl < 1e-6) { dx = -1; dy = 0; } else { dx /= dl; dy /= dl; }
  st.dir = { x: R3(dx), y: R3(dy) };
  const nv = nav(st);
  // opstelplaats van de aanvaller: de strook aan de kant waar hij vandaan komt
  let pmax = -Infinity; let edge = -Infinity;
  for (let c = 0; c < nv.N; c++) {
    const { i, j } = cellXY(st, c);
    const pr = proj(st, i + 0.5, j + 0.5);
    const ch = st.grid[c];
    if (ch === 'w' || ch === 'g' || ch === 'b' || ch === 'x' || inside(nv, c)) edge = Math.max(edge, pr);
    if (nv.p0[c] && nv.p0[c] !== 3 && !inside(nv, c)) pmax = Math.max(pmax, pr);
  }
  // een brede strook aan de kant van de aanvaller, niet tegen de muur aan
  st.zmin = st.kind === 'field' ? FB.fieldGap : R3(Math.min(pmax - 3, Math.max(pmax - FB.zone, edge + 4)));
  // het leger kapte het bos tussen zijn kamp en de stad: een open veld voor de muur aan die kant
  let cut = '';
  for (let c = 0; c < nv.N; c++) {
    const ch = st.grid[c];
    if (ch === 'f') {
      const { i, j } = cellXY(st, c);
      const x = i + 0.5 - st.plaza.x; const y = j + 0.5 - st.plaza.y;
      const along = x * st.dir.x + y * st.dir.y; const lat = Math.abs(-x * st.dir.y + y * st.dir.x);
      if (along > edge - 1 && lat <= 12 + Math.max(0, along - edge) * 0.4) { cut += '.'; continue; }
    }
    cut += ch;
  }
  st.grid = cut;
  NAV.delete(st);
}

function troopsStep(p) {
  const { o, st } = p;
  // troepen: grote legers krijgen figuren die voor meerdere soldaten staan; per soort regimenten van hooguit
  // FB.squad figuren, zo gelijk mogelijk verdeeld (13 figuren = 7 + 6). Belegeringstuig niet: elke ram, katapult of
  // stenenwerper is een eigen figuur en een eigen regiment (tot FB.siegeSolo per kant), zodat je ze los van elkaar stuurt.
  // Priesters idem (tot FB.priestSolo per kant): elk loopt bij een ander regiment (aiFollow), of waar jij hem stuurt.
  const kindOf = (k) => (isSiege(k) ? 'ss' : isSup(k) ? 'sp' : 's');
  const total = (groups, t) => groups.reduce((n, u) => n + Object.keys(u || {}).reduce((a, k) => a + (kindOf(k) === t ? u[k] || 0 : 0), 0), 0);
  const scales = (groups) => {
    const sg = total(groups, 'ss'); const pr = total(groups, 'sp');
    const ss = Math.max(1, Math.ceil(sg / FB.siegeSolo));
    const solo = Math.ceil(sg / ss) + Math.min(pr, FB.priestSolo);
    return { ss, pr, s: Math.max(1, Math.ceil(total(groups, 's') / Math.max(FB.maxPerSide / 2, FB.maxPerSide - solo))) };
  };
  const att = o.att;
  const sA = scales([att]);
  const sD = scales(o.defGroups.map((g) => g.units));
  const face0 = (side) => (side ? { x: st.dir.x, y: st.dir.y } : { x: -st.dir.x, y: -st.dir.y });
  const add = (side, units, g, sc) => {
    const kinds = Object.keys(units || {}).filter((k) => units[k] > 0 && UNITS[k]).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
    for (const k of kinds) {
      const figs = []; let n = units[k];
      const solo = isSiege(k) || isSup(k); const scale = isSiege(k) ? sc.ss : sc.s;
      if (isSup(k)) {
        // meer dan FB.priestSolo: gelijk verdeeld over de figuren (elke groep van de verdediger krijgt haar deel)
        const m = sc.pr > FB.priestSolo ? Math.max(1, Math.floor((FB.priestSolo * n) / sc.pr)) : n;
        for (let i = 0; i < m; i++) figs.push(Math.floor(((i + 1) * n) / m) - Math.floor((i * n) / m));
        n = 0;
      }
      while (n > 0) { const m = Math.min(scale, n); n -= m; figs.push(m); }
      const nr = solo ? figs.length : Math.ceil(figs.length / FB.squad);
      for (let r = 0; r < nr; r++) {
        const lo = Math.floor((r * figs.length) / nr); const hi = Math.floor(((r + 1) * figs.length) / nr);
        const f0 = face0(side);
        const reg = { id: st.regs.length + 1, s: side, k, g, f: defaultForm(k), wid: null, fx: R3(f0.x), fy: R3(f0.y), x: st.plaza.x, y: st.plaza.y, st: 'hold', m: hi - lo, m0: hi - lo, ml: hi - lo, mo: 100, eng: 0, tr: 0, tu: 0, tw: -1, path: null, spread: 0 };
        if (isCav(k) && k !== 'noble' && TK(st, side, 'horseshoes')) reg.sp = 1.1; // hoefijzers
        st.regs.push(reg);
        for (let i = lo; i < hi; i++) {
          const hp0 = K(k).hp || 30;
          const id = st.uid++;
          st.units.push({ id, s: side, k, g, n: figs[i], hp: hp0 * figs[i], hp0, x: st.plaza.x, y: st.plaza.y, cd: (K(k).load || 0) + 400 + ((id * 137) % 700), hx: st.plaza.x, hy: st.plaza.y, oa: 0, ob: 0, tg: null, tw: -1, at: -1, sq: reg.id, mv: 0 });
        }
      }
    }
  };
  add(0, att, 'att', sA);
  for (const grp of o.defGroups) add(1, grp.units, grp.key, sD);
  // had de verdediger een leger? (dan is de slag gewonnen zodra dat verslagen is; torens slopen hoeft niet)
  st.d0 = st.units.filter((u) => u.s === 1).length;
  // wachttorens van de verdediger
  for (const tw of st.towerDefs || []) {
    const L = Math.max(1, Math.min(TOWER.hp.length - 1, tw.level));
    st.units.push({ id: st.uid++, s: 1, k: 'tower', b: tw.id, L, x: tw.x, y: tw.y, hp: TOWER.hp[L], hp0: TOWER.hp[L], n: 1, cd: 600, tg: null, tw: -1, at: -1 });
  }
  delete st.towerDefs;
}

function townBox(st, s) {
  const k = ringForAge(townAge(s));
  let i0 = -k; let j0 = -k; let i1 = 11 + k; let j1 = 11 + k;
  const grow = (i, j) => { i0 = Math.min(i0, i); j0 = Math.min(j0, j); i1 = Math.max(i1, i); j1 = Math.max(j1, j); };
  for (const idx of [...(s.walls || []), ...(s.gates || [])]) { const p = tileOf(idx); grow(p.i, p.j); }
  const M = FB.margin;
  const x0 = Math.max(T_MIN, i0 - M); const y0 = Math.max(T_MIN, j0 - M);
  const x1 = Math.min(T_MAX, i1 + 1 + M); const y1 = Math.min(T_MAX, j1 + 1 + M);
  st.box = { x0, y0, w: x1 - x0, h: y1 - y0 };
  st.ring = k + 1;
  // de binnenkant van een volledig ommuurde stad (insideSet bevat zelf geen muren of poorten)
  const ins = insideSet(s);
  st.enc = !!ins; st.ins = null;
  if (!ins) return;
  let t = '';
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) t += ins.has(`${i},${j}`) ? '1' : '0';
  st.ins = t;
}
function townRows(st, s, seed, j0, j1) {
  const terr = territory(seed); const x0 = st.box.x0; const x1 = x0 + st.box.w;
  const occ = occupied(s); const cl = clearedSet(s);
  const walls = new Set(s.walls || []); const gates = new Set(s.gates || []);
  let t = '';
  for (let j = j0; j < j1; j++) {
    for (let i = x0; i < x1; i++) {
      const idx = tileIndex(i, j);
      if (walls.has(idx)) t += 'w';
      else if (gates.has(idx)) t += 'g';
      else if (occ.has(`${i},${j}`)) t += 'b';
      else if (waterAt(terr, i, j)) t += '~';
      else t += !isBuildable(s, i, j, cl) && tileAt(terr, i, j) === TILE.FOREST ? 'f' : '.';
    }
  }
  st.grid += t;
}
function townWalls(st, s) {
  const { x0, y0 } = st.box; const x1 = x0 + st.box.w; const y1 = y0 + st.box.h;
  const L = Math.max(1, bLevel(s, 'wall'));
  st.wallL = L;
  const ib = !!(s.tech && s.tech.ironbound); // ijzerbeslag: poorten houden langer stand
  // een beschadigde muur (staat < 100%) heeft minder levens per muurstuk: op 0% nog 1 - WALL_HP.live
  const cf = 1 - WALL_HP.live * (1 - wallCond(s) / 100);
  for (const idx of s.walls || []) addWall(st, idx, L, false, false, cf);
  for (const idx of s.gates || []) addWall(st, idx, L, true, ib, cf);
  // het plein voor de deur van het stadscentrum
  const tc = s.buildings.find((b) => b.type === 'tc') || { x: TC_POS.x, y: TC_POS.y };
  st.plaza = { x: tc.x + 1, y: tc.y + 2.5 };
  st.towerDefs = s.buildings.filter((b) => b.type === 'tower' && b.level > 0 && b.x >= x0 && b.y >= y0 && b.x < x1 && b.y < y1)
    .slice(0, 6).map((b) => ({ id: b.id, level: b.level, x: b.x + 0.5, y: b.y + 0.5 }));
  st.nv = 0;
  const nv = nav(st);
  const pc = nearestStand(st, nv, 0, 'spear', st.plaza.x, st.plaza.y);
  const pp = cellXY(st, pc);
  st.plaza = { x: pp.i + 0.5, y: pp.j + 0.5 };
  NAV.delete(st);
}

function addWall(st, idx, L, gate, iron = false, cf = 1) {
  const { i, j } = tileOf(idx);
  if (i < st.box.x0 || j < st.box.y0 || i >= st.box.x0 + st.box.w || j >= st.box.y0 + st.box.h) return;
  const hp = Math.round(wallHp(L) * (gate ? 0.75 : 1) * (gate && iron ? 1.5 : 1) * cf);
  st.walls.push({ i, j, g: gate ? 1 : 0, hp, hp0: hp, wall: 1 });
}

// roverskamp: een open plek in het bos met tenten rond een kampvuur
const TENTS = [[3, 3], [8, 2], [10, 7], [7, 10], [2, 8], [4, 6]];
function campBox(st) {
  const M = FB.campMargin; const x0 = -M; const y0 = -M; const x1 = 12 + M; const y1 = 12 + M;
  st.box = { x0, y0, w: x1 - x0, h: y1 - y0 };
  st.plaza = { x: 6, y: 6 };
  st.tents = TENTS.map(([i, j]) => ({ i, j }));
  st.ins = null; st.enc = false; st.ring = 2; st.wallL = 0;
}
function campRows(st, seed, j0, j1) {
  const terr = territory(seed); const x0 = st.box.x0; const x1 = x0 + st.box.w; let t = '';
  for (let j = j0; j < j1; j++) {
    for (let i = x0; i < x1; i++) {
      let ch = '.';
      if (TENTS.some(([a, b]) => a === i && b === j)) ch = 'x';
      else if (waterAt(terr, i, j)) ch = '~';
      else if (ringOf(i, j) > 2 && tileAt(terr, i, j) === TILE.FOREST) ch = 'f';
      t += ch;
    }
  }
  st.grid += t;
}

// open veldslag (een leger dat een aanval onderweg tegemoet gaat): een open plek in het landschap, zonder muren of
// gebouwen; de verdediger staat aan de ene kant van het midden, de aanvaller komt van de andere kant
function fieldBox(st) {
  const x0 = -10; const y0 = -10; const x1 = 22; const y1 = 22;
  st.box = { x0, y0, w: x1 - x0, h: y1 - y0 };
  st.plaza = { x: 6, y: 6 };
  st.tents = [];
  st.ins = null; st.enc = false; st.ring = 4; st.wallL = 0;
}
function fieldRows(st, seed, j0, j1) {
  const terr = territory(seed); const x0 = st.box.x0; const x1 = x0 + st.box.w; let t = '';
  for (let j = j0; j < j1; j++) {
    for (let i = x0; i < x1; i++) {
      let ch = '.'; const ring = ringOf(i, j);
      if (ring > 3 && waterAt(terr, i, j)) ch = '~';
      else if (ring > 5 && tileAt(terr, i, j) === TILE.FOREST) ch = 'f';
      t += ch;
    }
  }
  st.grid += t;
}

// ---------- opstelling ----------
// waar mag deze kant zich opstellen?
// (geen eilandjes: enkel de grootste samenhangende strook van de aanvaller, en wat de verdediger vanaf het plein bereikt)
export function inZone(st, nv, side, c) {
  if (c < 0) return false;
  if (side === 0) return zone0(st, nv, c) && nv.lab0[c] === zoneLab0(st, nv);
  const { i, j } = cellXY(st, c);
  const cx = i + 0.5; const cy = j + 0.5;
  if (!nv.p1[c]) return false;
  if (st.enc) return inside(nv, c) || nv.p1[c] === 3 || nv.p1[c] === 4;
  const pc = cellOf(st, st.plaza.x, st.plaza.y);
  if (pc >= 0 && nv.lab1[pc] >= 0 && nv.lab1[c] !== nv.lab1[pc]) return false;
  if (st.kind === 'camp') return SQ(cx - st.plaza.x) + SQ(cy - st.plaza.y) <= 36;
  if (st.kind === 'field') return SQ(cx - st.plaza.x) + SQ(cy - st.plaza.y) <= 100 && proj(st, cx, cy) < 0.5;
  return ringOf(i, j) <= st.ring && proj(st, cx, cy) < st.zmin - 2;
}
function zone0(st, nv, c) {
  if (!nv.p0[c] || nv.p0[c] === 3 || inside(nv, c)) return false;
  const { i, j } = cellXY(st, c);
  return proj(st, i + 0.5, j + 0.5) >= st.zmin;
}
function zoneLab0(st, nv) {
  if (nv.zl0 != null) return nv.zl0;
  const cnt = new Map();
  for (let c = 0; c < nv.N; c++) if (zone0(st, nv, c)) cnt.set(nv.lab0[c], (cnt.get(nv.lab0[c]) || 0) + 1);
  let best = -1; let bn = 0;
  for (const [l, n] of cnt) if (n > bn || (n === bn && l < best)) { best = l; bn = n; }
  nv.zl0 = best;
  return best;
}

const clampX = (st, x) => Math.min(st.box.x0 + st.box.w - 0.2, Math.max(st.box.x0 + 0.2, x));
const clampY = (st, y) => Math.min(st.box.y0 + st.box.h - 0.2, Math.max(st.box.y0 + 0.2, y));
const unitVec = (x, y, fb) => { const d = Math.sqrt(x * x + y * y); return d < 1e-6 ? fb : { x: R3(x / d), y: R3(y / d) }; };
const centroid = (list) => { let x = 0; let y = 0; for (const u of list) { x += u.x; y += u.y; } return { x: x / list.length, y: y / list.length }; };
const nearestTo = (list, p) => { let b = list[0]; let bd = Infinity; for (const u of list) { const d = SQ(u.x - p.x) + SQ(u.y - p.y); if (d < bd) { bd = d; b = u; } } return b; };
// recent nog geslagen (of geschoten)
const fought = (st, u, ms = 1600) => u.at >= 0 && st.n * FB.tick - u.at < ms;

// het regiment van een soldaat, en de levende soldaten per regiment (op volgorde van id)
export const regOf = (st, u) => (u && u.sq ? st.regs[u.sq - 1] || null : null);
export function membersMap(st) {
  const M = new Map();
  for (const u of st.units) {
    if (u.hp <= 0 || !u.sq) continue;
    let l = M.get(u.sq);
    if (!l) { l = []; M.set(u.sq, l); }
    l.push(u);
  }
  return M;
}
const regSpeed = (st, r) => speedOf(st, r) * (fxOf(r).speed || 1) * (r.sp || 1);
// waar een soldaat in de formatie hoort, rond het vaandel van zijn regiment
export const slotPos = (r, u) => ({ x: r.x + r.fx * u.oa - r.fy * u.ob, y: r.y + r.fy * u.oa + r.fx * u.ob });

// soldaten aan plaatsen in de formatie koppelen: de huidige vorm (t.o.v. het midden) zo goed mogelijk behouden,
// zodat ze elkaar niet kruisen. Vooraan eerst.
function assignSlots(r, list, fx, fy) {
  const offs = slotOffsets(r.f, list.length, r.wid);
  const px = -fy; const py = fx;
  const c = centroid(list);
  const free = list.map((u) => ({ u, a: (u.x - c.x) * fx + (u.y - c.y) * fy, b: (u.x - c.x) * px + (u.y - c.y) * py }));
  const out = [];
  for (const o of offs) {
    let bi = 0; let bd = Infinity;
    for (let i = 0; i < free.length; i++) { const d = SQ(free[i].a - o.a) + SQ(free[i].b - o.b); if (d < bd - 1e-9) { bd = d; bi = i; } }
    out.push({ u: free[bi].u, o });
    free.splice(bi, 1);
  }
  return out;
}

// bezette plekken van de andere regimenten van deze kant (tegel → aantal)
function usedHomes(st, side, skip) {
  const used = new Map();
  for (const u of st.units) {
    if (u.s !== side || u.hp <= 0 || !u.sq || skip.has(u.sq)) continue;
    const c = cellOf(st, u.hx, u.hy); used.set(c, (used.get(c) || 0) + 1);
  }
  return used;
}

// thuisplek van een soldaat: precies zijn plaats in de formatie als hij daar kan staan, anders de dichtstbijzijnde
// vrije tegel (in de opstelling: binnen het eigen gebied)
// binnen of buiten de muren? (muur- en poorttegels tellen als binnen)
const inner = (nv, c) => inside(nv, c) || nv.p1[c] === 3 || nv.p1[c] === 4;

function setHome(st, nv, u, x, y, used, zone, side = null) {
  x = clampX(st, x); y = clampY(st, y);
  let c = cellOf(st, x, y);
  // side: true = de formatie hoort binnen de muren, false = erbuiten (nooit langs de verkeerde kant van de muur)
  const sideOk = (cc) => side == null || !nv.ins || inner(nv, cc) === side;
  // een formatie staat nooit op de weergang: op de muur komt enkel wie er verspreid op gezet wordt (putOnWall, met plaats)
  const ground = (cc) => (u.s ? nv.p1 : nv.p0)[cc] !== 3;
  if (!standable(nv, u.s, u.k, c) || !ground(c) || (zone && !inZone(st, nv, u.s, c)) || !sideOk(c)) {
    const ok = (cc) => standable(nv, u.s, u.k, cc) && ground(cc) && (!zone || inZone(st, nv, u.s, cc)) && sideOk(cc) && (used.get(cc) || 0) < 2;
    c = nearestStand(st, nv, u.s, u.k, x, y, ok, 10);
    if (!ok(c)) c = nearestStand(st, nv, u.s, u.k, x, y, ok, 40);
    if (!ok(c)) c = nearestStand(st, nv, u.s, u.k, x, y, (cc) => standable(nv, u.s, u.k, cc) && ground(cc) && (!zone || inZone(st, nv, u.s, cc)), 40);
    const m = used.get(c) || 0; const { i, j } = cellXY(st, c);
    const off = m % 2 ? [0.7, 0.66] : [0.32, 0.36];
    x = i + off[0]; y = j + off[1];
  }
  used.set(c, (used.get(c) || 0) + 1);
  u.hx = R3(x); u.hy = R3(y);
}

// po = bevel van de speler (lopen, een vijand of een muur aanvallen): dat volgen ze tot het klaar is, zonder zich onderweg
// door andere vijanden te laten ophouden. atr = het doelwit waar ze naar terugkeren na een bres (zie chase).
function resetReg(r) {
  r.eng = 0; r.tr = 0; r.tu = 0; r.tw = -1; r.path = null; r.res = 0; r.chg = 0; r.rgx = null; r.rgy = null; r.spread = 0; r.pace = 0;
  r.po = 0; r.atr = 0;
}

// een regiment meteen op zijn plaats zetten (opstelling): vaandel op (x, y), kijkend naar (fx, fy)
function placeReg(st, nv, r, list, x, y, fx, fy, used, zone) {
  resetReg(r);
  r.fx = R3(fx); r.fy = R3(fy); r.x = R3(x); r.y = R3(y); r.st = 'hold'; r.gx = null; r.gy = null; r.m = list.length;
  const side = zone ? null : sideAt(st, nv, r.x, r.y);
  for (const { u, o } of assignSlots(r, list, r.fx, r.fy)) {
    u.oa = o.a; u.ob = o.b;
    setHome(st, nv, u, r.x + r.fx * o.a - r.fy * o.b, r.y + r.fy * o.a + r.fx * o.b, used, zone, side);
    u.x = u.hx; u.y = u.hy; u.tg = null; u.tw = -1; u.path = null; u.np = 0; u.mv = 0;
  }
}

// waar elk regiment van een groep komt, zoals een slagorde: voetvolk vooraan, schutters erachter,
// belegeringstuig achteraan en ruiters op de flanken. Regimenten blijven links of rechts zoals ze nu staan.
// o (bij de opstelling): gap en row = de ruimte ertussen, max = zo breed mag een rij zijn (past ze niet, dan komt er een rij bij)
function groupPlan(regs, M, cx, cy, fx, fy, o = null) {
  if (regs.length === 1) return [{ r: regs[0], x: cx, y: cy }];
  const px = -fy; const py = fx;
  const info = regs.map((r) => {
    const list = M.get(r.id) || [];
    const c = list.length ? centroid(list) : { x: r.x, y: r.y };
    const d = formDims(r.f, list.length, r.wid);
    return { r, w: d.w, d: d.d, lat: (c.x - cx) * px + (c.y - cy) * py, ro: isSup(r.k) ? 'sup' : role(r.k) };
  }).sort((a, b) => a.lat - b.lat || a.r.id - b.r.id);
  let lines = [info.filter((i) => i.ro === 'inf'), info.filter((i) => i.ro === 'rng'), info.filter((i) => i.ro === 'sup'), info.filter((i) => i.ro === 'siege')].filter((l) => l.length);
  let cav = info.filter((i) => i.ro === 'cav');
  if (!lines.length) { lines = [cav]; cav = []; }
  const GAP = o ? o.gap : 0.9; const ROW = o ? o.row : 1.1; const out = [];
  if (o) {
    const wide = (l) => l.reduce((s, i) => s + i.w, 0) + GAP * (l.length - 1);
    // de ruiters passen niet meer naast de eerste rij: een eigen rij erachter
    if (cav.length && wide([...lines[0], ...cav]) > o.max) { lines.splice(1, 0, cav); cav = []; }
    lines = lines.flatMap((l) => {
      const n = Math.min(l.length, Math.ceil(wide(l) / o.max)); // in zoveel rijen, zo gelijk mogelijk
      return Array.from({ length: n }, (_, k) => l.filter((_2, i) => i % n === k));
    });
  }
  let a = 0; let prevD = 0;
  const put = (i, b, aa) => out.push({ r: i.r, x: cx + fx * aa + px * b, y: cy + fy * aa + py * b });
  lines.forEach((line, li) => {
    const depth = Math.max(...line.map((i) => i.d));
    if (li > 0) a -= prevD / 2 + ROW + depth / 2;
    const total = line.reduce((s, i) => s + i.w, 0) + GAP * (line.length - 1);
    let b = -total / 2;
    for (const i of line) { put(i, b + i.w / 2, a); b += i.w + GAP; }
    if (li === 0 && cav.length) {
      const nl = Math.ceil(cav.length / 2);
      let bl = -total / 2 - GAP;
      for (let k = nl - 1; k >= 0; k--) { put(cav[k], bl - cav[k].w / 2, a); bl -= cav[k].w + GAP; }
      let br = total / 2 + GAP;
      for (let k = nl; k < cav.length; k++) { put(cav[k], br + cav[k].w / 2, a); br += cav[k].w + GAP; }
    }
    prevD = depth;
  });
  return out;
}

// Hoe breed is de opstelplaats van de aanvaller vooraan (w, tegels), en waar ligt haar midden (mid, opzij van de lijn naar het plein)?
// Bij een stad schuift hij niet opzij: dan komt hij schuin op de muur af, weg van de poort, en wint hij zonder rammen te vaak (gemeten 1/1 over 144
// richtingen, 24 zwaardvechters tegen 20 man achter muur 5: 29% in plaats van 21%; zo 24%).
function zoneFront(st, nv) {
  let lo = Infinity; let hi = -Infinity;
  for (let c = 0; c < nv.N; c++) {
    if (!inZone(st, nv, 0, c)) continue;
    const { i, j } = cellXY(st, c); const x = i + 0.5; const y = j + 0.5;
    if (proj(st, x, y) > st.zmin + 5) continue;
    const lat = (y - st.plaza.y) * st.dir.x - (x - st.plaza.x) * st.dir.y;
    lo = Math.min(lo, lat); hi = Math.max(hi, lat);
  }
  return hi > lo ? { w: R3(Math.max(6, hi - lo - 1)), mid: st.kind === 'town' ? 0 : R3((lo + hi) / 2) } : { w: 99, mid: 0 };
}

function deployAttack(st, nv) {
  const M = membersMap(st);
  const regs = st.regs.filter((r) => r.s === 0 && M.has(r.id));
  if (!regs.length) return;
  const f = { x: -st.dir.x, y: -st.dir.y }; // vooraan = naar de stad
  const Z = zoneFront(st, nv);
  const plan = groupPlan(regs, M, 0, 0, f.x, f.y, { gap: FB.deployGap, row: FB.deployRow, max: Z.w });
  // de voorste rij net achter de rand van de opstelplaats
  let lead = -Infinity;
  for (const p of plan) lead = Math.max(lead, p.x * f.x + p.y * f.y + formDims(p.r.f, M.get(p.r.id).length, p.r.wid).d / 2);
  const front = st.zmin + 0.6 + lead;
  const base = { x: st.plaza.x + st.dir.x * front - st.dir.y * Z.mid, y: st.plaza.y + st.dir.y * front + st.dir.x * Z.mid };
  const used = new Map();
  // katapulten (en bombardes) achteraan, buiten het bereik van de muur en de torens (de opstelplaats begint 4 tegels voor de muur)
  for (const p of plan) {
    let x = base.x + p.x; let y = base.y + p.y;
    const gun = farGun(st, p.r.s, p.r.k);
    if (gun && st.kind === 'town') {
      const far = st.zmin - 4 + gun.keep + 0.8;
      const back = far - ((x - st.plaza.x) * st.dir.x + (y - st.plaza.y) * st.dir.y);
      if (back > 0) { x += st.dir.x * back; y += st.dir.y * back; }
    }
    placeReg(st, nv, p.r, M.get(p.r.id), x, y, f.x, f.y, used, true);
  }
}

// de verdediger stelt zich op naar de kant van de aanval: schutters op de muur, voetvolk achter de poort
function deployDefense(st, nv) {
  const M = membersMap(st);
  const regs = st.regs.filter((r) => r.s === 1 && M.has(r.id));
  if (!regs.length) return;
  const used = new Map();
  const P = st.plaza; const d = st.dir;
  const place = (list, x, y, fx = d.x, fy = d.y) => {
    for (const p of groupPlan(list, M, x, y, fx, fy)) placeReg(st, nv, p.r, M.get(p.r.id), p.x, p.y, fx, fy, used, true);
  };
  const by = (ro) => regs.filter((r) => role(r.k) === ro);
  const inf = by('inf'); const rng = by('rng'); const cav = [...by('cav'), ...by('siege')];
  if (st.kind === 'camp') { place([...inf, ...rng, ...cav], P.x + d.x * 1.8, P.y + d.y * 1.8); return; }
  if (st.kind === 'field') { place([...inf, ...rng, ...cav], P.x - d.x * 2.5, P.y - d.y * 2.5); return; } // tegenover de aanvaller
  const alive = st.walls.map((w, k) => ({ w, k })).filter(({ w }) => w.hp > 0);
  const wallCells = st.enc ? alive.filter(({ w }) => !w.g).sort((a, b) => proj(st, b.w.i + 0.5, b.w.j + 0.5) - proj(st, a.w.i + 0.5, a.w.j + 0.5) || a.k - b.k) : [];
  if (wallCells.length) {
    // schutters op de muur aan de kant van de aanvaller (de voorste 60% van de muur, de dichtste tegels eerst; FB.wallCap
    // soldaten per tegel). Wie er niet op past, staat er een eind achter.
    const room = wallRoom(st, nv, 1, new Set(regs.map((r) => r.id)));
    const cells = wallCells.slice(0, Math.max(1, Math.ceil(wallCells.length * 0.6))).map(({ w }) => cellOf(st, w.i + 0.5, w.j + 0.5));
    const rest = [];
    for (const r of rng) {
      if (!climbs(r.k)) { rest.push(r); continue; }
      const left = putOnWall(st, nv, r, M, room, cells, true);
      if (left) rest.push(left);
      if (left !== r) { r.fx = d.x; r.fy = d.y; for (const u of M.get(r.id)) used.set(cellOf(st, u.hx, u.hy), (used.get(cellOf(st, u.hx, u.hy)) || 0) + 1); }
    }
    // voetvolk achter de bedreigde poort(en), anders achter de muur aan die kant
    const gates = alive.filter(({ w }) => w.g).sort((a, b) => proj(st, b.w.i + 0.5, b.w.j + 0.5) - proj(st, a.w.i + 0.5, a.w.j + 0.5) || a.k - b.k);
    const spots = [];
    const top = proj(st, wallCells[0].w.i + 0.5, wallCells[0].w.j + 0.5);
    for (const { w } of gates) {
      if (proj(st, w.i + 0.5, w.j + 0.5) < top - 4 || spots.length >= 2) continue;
      const b = behind(st, nv, w);
      if (!spots.some((p) => SQ(p.x - b.x) + SQ(p.y - b.y) < 9)) spots.push({ ...b, w });
    }
    if (!spots.length) spots.push({ ...behind(st, nv, wallCells[0].w), w: wallCells[0].w });
    spots.forEach((sp, n) => {
      const part = inf.filter((_, i) => i % spots.length === n);
      if (!part.length) return;
      // naar de poort gekeerd
      const f = unitVec(sp.w.i + 0.5 - sp.x, sp.w.j + 0.5 - sp.y, d);
      // een stap verder van de poort, zodat het blok er volledig achter staat
      const dd = formDims(part[0].f, M.get(part[0].id).length, part[0].wid).d / 2;
      place(part, sp.x - f.x * dd, sp.y - f.y * dd, f.x, f.y);
    });
    if (rest.length) { const back = Math.max(1.5, top - 2.6); place(rest, P.x + d.x * back, P.y + d.y * back); }
    if (cav.length) place(cav, P.x - d.x * 0.6, P.y - d.y * 0.6);
    return;
  }
  // open stad: een slagorde voor het plein
  place([...inf, ...rng, ...cav], P.x + d.x * 3, P.y + d.y * 3);
}

// een plek net binnen de muur achter muurstuk w (richting het plein)
function behind(st, nv, w) {
  const cx = w.i + 0.5; const cy = w.j + 0.5;
  const dx = st.plaza.x - cx; const dy = st.plaza.y - cy; const dl = Math.sqrt(dx * dx + dy * dy) || 1;
  for (const f of [1.6, 2.4, 3.2, 1.0]) {
    const x = cx + (dx / dl) * f; const y = cy + (dy / dl) * f;
    const c = cellOf(st, x, y);
    if (c >= 0 && nv.p1[c] && nv.p1[c] !== 3 && (!st.enc || inside(nv, c))) return { x, y };
  }
  return { x: st.plaza.x, y: st.plaza.y };
}

// aaneengesloten muurstukken rond tegel c (breedte eerst), voor schutters op de muur
function wallRun(st, nv, c, max) {
  const out = [c]; const seen = new Set([c]); const w = st.box.w;
  for (let k = 0; k < out.length && out.length < max; k++) {
    const a = out[k];
    for (const b of [a + 1, a - 1, a + w, a - w]) {
      if (b < 0 || b >= nv.N || seen.has(b) || nv.p1[b] !== 3) continue;
      if ((b === a + 1 || b === a - 1) && Math.floor(b / w) !== Math.floor(a / w)) continue;
      seen.add(b); out.push(b);
      if (out.length >= max) break;
    }
  }
  return out;
}

// Plaats op de muur: hooguit FB.wallCap soldaten per muurtegel en 2 figuren (twee plekjes per tegel). Wie er al staat (of
// naartoe loopt), telt mee, behalve de regimenten in skip. room = { load: tegel → soldaten, spots: tegel → bezette plekjes }
function wallRoom(st, nv, side, skip) {
  const room = { load: new Map(), spots: new Map() };
  for (const u of st.units) {
    if (u.s !== side || u.hp <= 0 || !mobile(u) || !u.sq || skip.has(u.sq)) continue;
    const c = cellOf(st, u.hx, u.hy);
    if (c < 0 || nv.p1[c] !== 3) continue;
    room.spots.set(c, (room.spots.get(c) || 0) | (u.hx - Math.floor(u.hx) < 0.5 ? 1 : 2));
    spill(st, nv, room.load, c, aliveN(u), false);
  }
  return room;
}

// n soldaten op muurtegel c: wat daar niet meer past, neemt de plaats in op de muurtegels ernaast. need = enkel als ze er
// allemaal op passen (anders verandert er niets en geeft het false)
function spill(st, nv, load, c, n, need) {
  const cap = FB.wallCap;
  const run = wallRun(st, nv, c, Math.ceil(n / cap) + 6);
  let left = n; const add = [];
  for (const b of run) {
    const free = cap - (load.get(b) || 0);
    if (free <= 0) continue;
    const t = Math.min(free, left); add.push(b, t); left -= t;
    if (left <= 0) break;
  }
  if (need && left > 0) return false;
  for (let k = 0; k < add.length; k += 2) load.set(add[k], (load.get(add[k]) || 0) + add[k + 1]);
  return true;
}

// een plek op de muur voor figuur u: de eerste tegel uit cells waar hij (samen met de tegels ernaast) nog past, of null
function wallSpot(st, nv, room, u, cells) {
  const n = aliveN(u);
  for (const c of cells) {
    const sp = room.spots.get(c) || 0;
    if (sp === 3 || (room.load.get(c) || 0) >= FB.wallCap || !spill(st, nv, room.load, c, n, true)) continue;
    const b = sp & 1 ? 2 : 1;
    room.spots.set(c, sp | b);
    const { i, j } = cellXY(st, c);
    return b === 1 ? { x: R3(i + 0.32), y: R3(j + 0.36) } : { x: R3(i + 0.68), y: R3(j + 0.64) };
  }
  return null;
}

// regiment r op de muur zetten (tegels in cells, de beste eerst). Wie er niet meer op past, gaat apart (splitRegs) en wordt
// teruggegeven om achter de muur te gaan staan: dat nieuwe regiment, of r zelf als er niemand op past (anders null).
function putOnWall(st, nv, r, M, room, cells, tele) {
  const on = []; const off = [];
  for (const u of M.get(r.id)) { const p = wallSpot(st, nv, room, u, cells); if (p) on.push([u, p]); else off.push(u); }
  if (!on.length) return r;
  let rest = null;
  if (off.length) { splitRegs(st, r.s, off.map((u) => u.id), M); rest = regOf(st, off[0]); }
  resetReg(r);
  for (const [u, p] of on) {
    u.hx = p.x; u.hy = p.y; u.oa = 0; u.ob = 0; u.tg = null; u.path = null; u.np = 0;
    if (tele) { u.x = u.hx; u.y = u.hy; }
  }
  const c = centroid(on.map(([, p]) => p));
  r.st = 'hold'; r.spread = 1; r.x = R3(c.x); r.y = R3(c.y); r.gx = null; r.gy = null; r.m = on.length;
  return rest;
}

// verdedigers op de muur: verspreid over de muur rond het aangeklikte stuk. Wie niet op de muur kan (of er niet meer op
// past), gaat erachter staan.
function spreadOnWall(st, nv, regs, M, tc, x, y, tele) {
  const climbers = regs.filter((r) => climbs(r.k));
  const behindRegs = regs.filter((r) => !climbs(r.k));
  const n = climbers.reduce((a, r) => a + M.get(r.id).reduce((s, u) => s + aliveN(u), 0), 0);
  const cells = wallRun(st, nv, tc, 2 * Math.ceil(n / FB.wallCap) + 6);
  const room = wallRoom(st, nv, regs[0].s, new Set(climbers.map((r) => r.id)));
  for (const r of climbers) { const rest = putOnWall(st, nv, r, M, room, cells, tele); if (rest) behindRegs.push(rest); }
  if (behindRegs.length) {
    const b = behind(st, nv, { i: Math.floor(x), j: Math.floor(y) });
    const f = unitVec(x - b.x, y - b.y, { x: st.dir.x, y: st.dir.y });
    const used = usedHomes(st, regs[0].s, new Set(behindRegs.map((r) => r.id)));
    for (const p of groupPlan(behindRegs, M, b.x, b.y, f.x, f.y)) {
      if (tele) placeReg(st, nv, p.r, M.get(p.r.id), p.x, p.y, f.x, f.y, used, true);
      else regMove(st, nv, p.r, M.get(p.r.id), p.x, p.y, f.x, f.y, regSpeed(st, p.r), sideAt(st, nv, b.x, b.y));
    }
  }
}

// ---------- regimenten bevelen ----------
// verplaatsen in formatie: het vaandel volgt één route, de soldaten houden hun plaats rond het vaandel
// side: aan welke kant van de muur het regiment moet uitkomen (true = binnen); standaard die van het doel
function regMove(st, nv, r, list, gx, gy, fx, fy, pace, side) {
  gx = clampX(st, gx); gy = clampY(st, gy);
  let gc = cellOf(st, gx, gy);
  if (side === undefined) side = sideAt(st, nv, gx, gy);
  const okG = (c) => standable(nv, r.s, r.k, c) && (side == null || inner(nv, c) === side);
  if (!okG(gc)) { const c = nearestStand(st, nv, r.s, r.k, gx, gy, okG, 12); if (okG(c)) gc = c; else gc = nearestStand(st, nv, r.s, r.k, gx, gy, null, 6); const q = cellXY(st, gc); gx = q.i + 0.5; gy = q.j + 0.5; }
  const c = centroid(list);
  // vertrek bij de soldaat die het dichtst bij het midden staat (het midden zelf kan in een gebouw liggen)
  const lead = nearestTo(list, c);
  const lp = findPath(st, nv, r.s, r.k, lead.x, lead.y, gx, gy);
  const keep = { rgx: null, rgy: null, res: 0 };
  if (lp && lp.blk) {
    // onbereikbaar (achter de muur): zo dicht mogelijk, daarna een bres slaan en verder
    const e = lp.pts.length ? lp.pts[lp.pts.length - 1] : [lead.x, lead.y];
    if (r.s === 0 && st.walls.some((w) => w.hp > 0)) { keep.res = 1; keep.rgx = R3(gx); keep.rgy = R3(gy); }
    gx = e[0]; gy = e[1];
  }
  resetReg(r);
  Object.assign(r, keep);
  r.gx = R3(gx); r.gy = R3(gy); r.fx = R3(fx); r.fy = R3(fy);
  r.x = R3(lead.x); r.y = R3(lead.y);
  r.path = lp && lp.pts.length ? lp.pts.map((p) => [p[0], p[1]]) : [];
  const last = r.path[r.path.length - 1];
  if (!last || last[0] !== r.gx || last[1] !== r.gy) r.path.push([r.gx, r.gy]);
  r.st = 'move'; r.pace = R3(Math.min(pace || regSpeed(st, r), regSpeed(st, r)));
  const used = usedHomes(st, r.s, new Set([r.id]));
  side = sideAt(st, nv, r.gx, r.gy);
  for (const { u, o } of assignSlots(r, list, r.fx, r.fy)) {
    u.oa = o.a; u.ob = o.b;
    setHome(st, nv, u, r.gx + r.fx * o.a - r.fy * o.b, r.gy + r.fy * o.a + r.fx * o.b, used, false, side);
    u.tg = null; u.tw = -1; u.path = null; u.np = 0;
  }
}

// ligt dit punt binnen de muren (true), erbuiten (false), of is er geen ommuurde stad (null)?
function sideAt(st, nv, x, y) {
  if (!nv.ins) return null;
  const c = cellOf(st, x, y);
  return c >= 0 ? inner(nv, c) : false;
}

// opnieuw in formatie gaan waar het regiment nu staat (na een gevecht, bij 'Halt' of als er soldaten vielen)
function reform(st, nv, r, list, at = null) {
  const c = at || centroid(list);
  const spread = r.spread;
  resetReg(r);
  r.x = R3(c.x); r.y = R3(c.y); r.st = 'hold'; r.gx = null; r.gy = null; r.m = list.length;
  if (spread && list.every((u) => SQ(u.x - u.hx) + SQ(u.y - u.hy) < 2.5)) { r.spread = 1; return; } // op de muur: blijven staan
  const used = usedHomes(st, r.s, new Set([r.id]));
  const side = sideAt(st, nv, r.x, r.y);
  for (const { u, o } of assignSlots(r, list, r.fx, r.fy)) {
    u.oa = o.a; u.ob = o.b;
    setHome(st, nv, u, r.x + r.fx * o.a - r.fy * o.b, r.y + r.fy * o.a + r.fx * o.b, used, false, side);
  }
}

function regCharge(r) { resetReg(r); r.st = 'charge'; }
function regAttack(r, e) { resetReg(r); r.st = 'attack'; if (e.k === 'tower') r.tu = e.id; else r.tr = e.sq; }
// chg: 0 = na de bres verder naar het oude doel, 1 = daarna stormlopen, 2 = bevel van de speler (daarna halt)
function regWall(r, k, chg) { const keep = { res: r.res, rgx: r.rgx, rgy: r.rgy }; resetReg(r); r.st = 'wall'; r.tw = k; r.chg = chg === 1 ? 1 : 0; if (chg !== 2) Object.assign(r, keep); }

// Een bevel wordt in de wachtrij gezet voor tik 'at' (zodat server en browser het op exact dezelfde tik uitvoeren).
export function queueOrder(st, side, ids, o, at = st.n, cid = null) {
  const n = Math.max(st.n, Math.min(st.n + 120, Math.floor(Number(at) || st.n)));
  st.q.push({ n, s: side, ids: ids ? ids.slice(0, 300) : null, o, cid });
  st.q.sort((a, b) => a.n - b.n);
  if (cid) { st.ack.push(cid); if (st.ack.length > 30) st.ack.shift(); }
  return n;
}

// Soldaten die apart van de rest van hun regiment een bevel krijgen (je tikte één troep aan), vormen vanaf nu een eigen
// regiment, met de soort, formatie, richting en moed van het oude. Wie achterblijft, sluit de rijen.
function splitRegs(st, side, ids, M) {
  const want = new Set(ids);
  const n0 = st.regs.length;
  for (let i = 0; i < n0; i++) {
    const r = st.regs[i];
    const list = r.s === side && r.st !== 'rout' ? M.get(r.id) : null;
    if (!list) continue;
    const pick = list.filter((u) => want.has(u.id));
    if (!pick.length || pick.length === list.length) continue;
    const rest = list.filter((u) => !want.has(u.id));
    const c = centroid(pick);
    const nr = {
      id: st.regs.length + 1, s: r.s, k: r.k, g: r.g, f: r.f, wid: null, fx: r.fx, fy: r.fy, x: R3(c.x), y: R3(c.y), st: 'hold',
      m: pick.length, m0: pick.length, ml: pick.length, mo: r.mo ?? 100, eng: 0, tr: 0, tu: 0, tw: -1, path: null, spread: r.spread ? 1 : 0,
    };
    if (r.sp) nr.sp = r.sp;
    if (r.bl) nr.bl = r.bl;
    if (r.fear) nr.fear = r.fear;
    st.regs.push(nr);
    for (const u of pick) { u.sq = nr.id; u.tg = null; u.path = null; u.np = 0; }
    // het oude regiment telt de vertrekkers niet als gesneuveld (geen verlies van moed)
    r.m0 = Math.max(rest.length, (r.m0 ?? list.length) - pick.length); r.ml = rest.length;
    M.set(nr.id, pick); M.set(r.id, rest);
  }
}

// meteen uitvoeren (voor tests en de wachtrij). ids = soldaten; het bevel geldt voor hun hele regiment, behalve als je
// maar een deel van een regiment koos: dan gaat dat deel apart (splitRegs). Een formatie geldt altijd voor het hele regiment.
export function giveOrder(st, side, ids, o) {
  // een bevel van een kant waarop de slag nog wachtte: die speler (of de computer) is er nu
  if (st.wait && st.wait[side]) { st.wait[side] = false; if (!st.wait[0] && !st.wait[1]) delete st.wait; }
  if (o.join) return;
  const nv = nav(st);
  if (o.ready) { st.ready[side] = true; return; }
  // wie zelf wou besturen maar er bij het begin niet was (de computer leidde zolang), neemt het bevel: hij mag nog opstellen
  if (o.take) { st.ai[side] = false; if (st.phase === 'deploy') st.ready[side] = false; return; }
  if (o.ai != null) { st.ai[side] = !!o.ai; if (st.ai[side]) st.ready[side] = true; return; }
  // terugtrekken: de aanvaller altijd; in een open veldslag ook wie het leger tegemoet ging (de vijand trekt dan verder)
  if (o.retreat) {
    if (st.over != null) return;
    if (side === 0) { st.over = 1; st.retreat = true; } else if (st.kind === 'field') { st.over = 0; st.dretreat = true; }
    return;
  }
  const M = membersMap(st);
  if (ids && o.form == null) splitRegs(st, side, ids, M);
  const pick = new Set();
  for (const u of st.units) if (u.s === side && u.hp > 0 && u.sq && (!ids || ids.includes(u.id))) pick.add(u.sq);
  const regs = [...pick].sort((a, b) => a - b).map((id) => st.regs[id - 1]).filter((r) => r && r.s === side && M.has(r.id) && r.st !== 'rout');
  if (!regs.length) return;
  const deploy = st.phase === 'deploy';
  // formatie kiezen
  if (o.form != null) {
    if (!FORMS[o.form]) return;
    for (const r of regs) {
      if (!formsFor(r.k).includes(o.form) || r.spread) continue; // op de muur staan ze verspreid
      r.f = o.form; r.wid = null;
      const list = M.get(r.id);
      if (deploy) placeReg(st, nv, r, list, r.x, r.y, r.fx, r.fy, usedHomes(st, side, new Set([r.id])), true);
      else if (r.st === 'move') regMove(st, nv, r, list, r.gx, r.gy, r.fx, r.fy, r.pace);
      else if (r.st === 'hold') reform(st, nv, r, list, { x: r.x, y: r.y });
      // in een gevecht: de nieuwe formatie geldt zodra ze weer in formatie staan
    }
    return;
  }
  const all = regs.flatMap((r) => M.get(r.id));
  if (deploy) {
    if (!(Number.isFinite(o.x) && Number.isFinite(o.y))) return;
    const x = clampX(st, o.x); const y = clampY(st, o.y);
    const tc = cellOf(st, x, y);
    if (side === 1 && tc >= 0 && nv.p1[tc] === 3) { spreadOnWall(st, nv, regs, M, tc, x, y, true); return; }
    const f = Number.isFinite(o.fx) && Number.isFinite(o.fy) ? unitVec(o.fx, o.fy, null) : null;
    const face = f || (side ? { x: st.dir.x, y: st.dir.y } : { x: -st.dir.x, y: -st.dir.y });
    if (Number.isFinite(o.w) && o.w > 0) fitWidth(regs, M, o.w);
    const used = usedHomes(st, side, new Set(regs.map((r) => r.id)));
    const room = side ? null : { gap: FB.deployGap, row: FB.deployRow, max: zoneFront(st, nv).w }; // (de aanvaller: zoals deployAttack)
    for (const p of groupPlan(regs, M, x, y, face.x, face.y, room)) placeReg(st, nv, p.r, M.get(p.r.id), p.x, p.y, face.x, face.y, used, true);
    return;
  }
  if (o.stop) { for (const r of regs) reform(st, nv, r, M.get(r.id)); return; }
  if (o.charge) { for (const r of regs) regCharge(r); return; }
  // vanaf hier: lopen, een vijand of een muur aanvallen. Dat volgen ze tot het klaar is (r.po), zonder onderweg te blijven
  // hangen bij andere vijanden; wie nog met iemand anders bezig was, laat die los.
  const obey = (r) => { r.po = 1; for (const u of M.get(r.id)) u.tg = null; };
  if (o.wall != null) {
    const w = st.walls[o.wall];
    if (!w || w.hp <= 0 || side !== 0) return;
    for (const r of regs) { regWall(r, o.wall, 2); obey(r); }
    return;
  }
  if (o.target != null) {
    const e = st.units.find((x) => x.id === o.target && x.hp > 0 && x.s !== side);
    if (!e) return;
    for (const r of regs) { regAttack(r, e); obey(r); }
    return;
  }
  if (!(Number.isFinite(o.x) && Number.isFinite(o.y))) return;
  const x = clampX(st, o.x); const y = clampY(st, o.y);
  const tc = cellOf(st, x, y);
  if (side === 1 && tc >= 0 && nv.p1[tc] === 3) { spreadOnWall(st, nv, regs, M, tc, x, y, false); return; }
  const c0 = centroid(all);
  let face = Number.isFinite(o.fx) && Number.isFinite(o.fy) ? unitVec(o.fx, o.fy, null) : null;
  if (!face) face = SQ(x - c0.x) + SQ(y - c0.y) < 1 ? { x: regs[0].fx, y: regs[0].fy } : unitVec(x - c0.x, y - c0.y, { x: regs[0].fx, y: regs[0].fy });
  if (Number.isFinite(o.w) && o.w > 0) fitWidth(regs, M, o.w);
  // samen op pad: in het tempo van de traagste (belegeringstuig volgt op zijn eigen tempo)
  const mob = regs.filter((r) => role(r.k) !== 'siege');
  const pace = mob.length ? Math.min(...mob.map(regSpeed)) : null;
  const wside = sideAt(st, nv, x, y);
  for (const p of groupPlan(regs, M, x, y, face.x, face.y)) {
    regMove(st, nv, p.r, M.get(p.r.id), p.x, p.y, face.x, face.y, role(p.r.k) === 'siege' ? regSpeed(st, p.r) : pace, wside);
    obey(p.r);
  }
}

// een getrokken lijn: de voorste linie (zoals groupPlan ze opstelt) wordt zo breed als de lijn
function fitWidth(regs, M, w) {
  const lines = ['inf', 'rng', 'siege', 'cav'].map((ro) => regs.filter((r) => role(r.k) === ro && (r.f === 'line' || r.f === 'block' || r.f === 'loose' || r.f === 'roof')));
  const front = lines.find((l) => l.length);
  if (!front) return;
  if (regs.length === 1) { const r = regs[0]; r.wid = Math.max(1, Math.min(30, Math.round(w / FORMS[r.f].gap) + 1)); return; }
  const dims = front.map((r) => formDims(r.f, M.get(r.id).length, r.wid).w);
  const sum = dims.reduce((a, b) => a + b, 0);
  const avail = Math.max(front.length, w - 0.9 * (front.length - 1));
  front.forEach((r, i) => { r.wid = Math.max(1, Math.min(30, Math.round(((dims[i] / sum) * avail) / FORMS[r.f].gap))); });
}

// ---------- de slag zelf ----------
function reachOf(st, nv, u, e) {
  let r; const x = UP(st, u.s, u.k);
  if (u.k === 'tower') r = towerRange(u.L, TK(st, u.s, 'xbow')); // hogere torens schieten verder
  else if (u.k === 'catapult') return e && (e.wall || e.k === 'tower') ? CATAPULT.range : CATAPULT.men; // muren en torens van ver, soldaten minder ver
  else if (e && (e.wall || e.k === 'tower') && ((x && x.wallRange) || K(u.k).wallRange)) return (x && x.wallRange) || K(u.k).wallRange; // bombarde: muren en torens van ver
  else if (isArt(u.k)) r = (x && x.menRange) || K(u.k).menRange || FB.siegeRange; // stenenwerper, bombarde (menRange)
  else if (isRangedK(u.k)) r = FB.ranged + (TK(st, u.s, 'yew') ? 1 : 0) + (K(u.k).range || 0) + ((x && x.range) || 0); // op de muur even ver als op de grond
  else r = FB.melee;
  if (e && (e.k === 'tower' || e.wall)) r += 0.55; // groot doelwit
  return r;
}

function cover(st, nv, e) {
  const c = cellOf(st, e.x, e.y);
  if (c < 0) return 1;
  if (onWall(st, nv, e)) return FB.wallCover;
  return nv.p0[c] === 2 ? FB.forestCover : 1;
}

// een stormram doet aan een muur dmg x RAM_WALL per slag. Wie 'walls' heeft (de stenenwerper), telt als zoveel rammen:
// dezelfde muurschade per seconde, met zijn eigen schade en tempo.
const RAM_WALL = 8;
const asRams = (k) => (K(k).walls * K('ram').dmg * RAM_WALL * (K(k).rate || 1500)) / ((K('ram').rate || 2500) * (K(k).dmg || 2));

// Pantser van e tegen een slag van u: de eigenschappen van de elite (ELITE in rules.js, zoals in battle.js). Een bonus tegen
// dat soort vijand geeft ook wat verdediging, de leeuwenwacht is sterker als verdediger, en wie bang is voor een olifant
// (re.fear, zie fearTick) verliest een deel van zijn verdediging.
function eliteArm(u, e, re) {
  const a = K(u.k); const b = K(e.k);
  let m = 1;
  if (b.bonus) {
    let x = 0;
    for (const t of Object.keys(b.bonus)) if (t === a.type || (t === 'unique' && a.unique)) x += b.bonus[t];
    if (x) m *= 1 + ELITE.def * x;
  }
  if (e.s === 1 && b.defMult) m *= b.defMult;
  if (re && re.fear) m *= 1 - re.fear;
  return m;
}

// Lange speren tegen ruiters: wie te voet (of met een boog) goed tegen ruiters verdedigt, slaat ze ook harder. De speerdrager
// (antiCav) x3; de elite half zo sterk (ELITE.counter): een hopliet deed anders x3,9 en geen ruiter kon hem aan (23/12/2026).
function counter(ka, kb) {
  const a = UNITS[ka]; const b = UNITS[kb];
  if (!a || !b || !a.def || b.type !== 'cav' || a.type === 'cav') return 1;
  return 1 + (Math.max(0, (a.def.cav || 0) - 25) / 10) * (a.antiCav ? 1 : ELITE.counter);
}

// Moed per klap (flank, rug, strijdkreet) telt per plaats in de bevolking: een regiment van 8 olifanten krijgt evenveel klappen
// als een van 24 zwaardvechters en sloeg anders al op de vlucht met nog 80% van zijn levens.
const bulk = (k) => Math.max(1, K(k).pop || 1);
// onderzoek dat elke klap of elk schot sterker maakt (niet voor belegeringstuig)
function techHit(st, u) {
  const L = TECH_LIVE; const has = (t) => TK(st, u.s, t);
  const ro = role(u.k);
  if (ro === 'cav') return (has('lances') ? L.cav : 1) * (has('flank') ? L.cav : 1);
  if (ro === 'rng') return has('yew') ? L.yew : 1;
  if (ro === 'inf') return (has('drill') ? L.inf : 1) * (has('warcry') ? L.inf : 1);
  return 1;
}

// Felheid (FB.grit): elke seconde, per kant: wat er nog leeft (in waarde) tegenover het begin. Stormrammen tellen niet, ze vechten niet.
function gritTick(st) {
  const v = [0, 0];
  for (const u of st.units) if (u.k !== 'tower' && u.k !== 'ram' && UNITS[u.k] && u.hp > 0) v[u.s] += (u.hp / u.hp0) * (u.n || 1) * costValue(UNITS[u.k].cost || {});
  if (!st.gr0) st.gr0 = v.map((x) => Math.round(x));
  st.gr = v.map((x, s) => (x > 0 && st.gr0[s] > 0 ? R3(Math.max(1, Math.min(FB.grit, 1 / Math.sqrt(x / st.gr0[s])))) : 1));
}
// onder zoveel moed slaat een regiment op de vlucht: later bij een priester, en later in je eigen stad
const routAt = (st, r) => ((UP(st, r.s, r.k) || {}).brave ? 0 : Math.min(r.bl ? PRIEST.rout : FB.rout, st.hm && r.s === 1 ? FB.homeRout : FB.rout));

// Wat de elite-upgrades met een klap of schot doen: die van wie slaat (punch) en die van wie geraakt wordt (soak). miss = van ver.
function punch(st, u, e) {
  let m = 1; const x = UP(st, u.s, u.k); const ru = regOf(st, u);
  if (x) {
    if (x.dmg && e.k !== 'tower') m *= x.dmg;
    if (x.vs && x.vs[K(e.k).type]) m *= x.vs[K(e.k).type];
    if (x.form && ru && (ru.f === 'line' || ru.f === 'block')) m *= x.form;
    if (x.blood) m *= 1 + x.blood * (1 - u.hp / (u.hp0 * (u.n || 1)));
    if (x.lead && u.s === 0) m *= x.lead;
    if (x.hold && u.s === 1) m *= x.hold / K(u.k).defMult;
  }
  if (ru && ru.fc) m *= ru.fc; // een ruiter die schrikt van kamelen
  if (u.sl > st.n) m *= poison(st, u).hit; // gifpijlen
  return m;
}
function soak(st, ku, e, miss) {
  let m = 1; const x = UP(st, e.s, e.k); const re = regOf(st, e);
  if (x) {
    if (x.taken) m *= x.taken;
    if (miss && x.miss) m *= x.miss;
    if (!miss && x.melee) m *= x.melee;
    if (x.from && x.from[K(ku).type]) m *= x.from[K(ku).type];
    if (x.lead && e.s === 0) m /= 1 + (x.lead - 1) * 0.6;
    if (x.hold && e.s === 1) m /= 1 + (x.hold / K(e.k).defMult - 1) * 0.6;
  }
  if (miss && re && re.sb) m *= re.sb; // schildburcht
  return m;
}
const poison = (st, u) => UPGRADES[st.el[1 - u.s]].fx.slow; // (enkel gifpijlen zetten u.sl)
const cooled = (st, u, x) => u.cv == null || st.n - u.cv >= (x.cool || 0); // is de speciale stormloop herladen?

function damage(st, nv, u, e) {
  const d = rawDamage(st, nv, u, e);
  if (!st.el || (!st.el[0] && !st.el[1])) return d;
  if (e.wall) {
    const x = UP(st, u.s, u.k); // muurbreker: bovenop zijn eigen klap zoveel als x.walls stormrammen
    return x && x.walls ? d + (x.walls * K('ram').dmg * RAM_WALL * (K(u.k).rate || 1500) * aliveN(u) * (u.s ? st.md : st.ma)) / K('ram').rate : d;
  }
  if (u.k === 'tower') return d * soak(st, u.k, e, true);
  return d * punch(st, u, e) * (e.k === 'tower' ? 1 : soak(st, u.k, e, isRangedK(u.k)));
}
function rawDamage(st, nv, u, e) {
  const mult = u.s ? st.md : st.ma;
  // een priester loopt alleen: van een figuur die voor meer soldaten staat, slaan er hooguit zoveel op hem als er priesters staan
  const n = !e.wall && isSup(e.k) ? Math.min(aliveN(u), aliveN(e)) : aliveN(u);
  // vuurpijlen: schutters doen veel meer schade aan muren, poorten, torens en rammen
  const fire = isRangedK(u.k) && !isSiege(u.k) && u.k !== 'tower' && TK(st, u.s, 'firearrows') ? 1.6 : 1;
  // brandende projectielen (onderzoek): geschut doet meer schade aan muren, poorten en torens
  const burn = isArt(u.k) && TK(st, u.s, 'firestones') ? CATAPULT.fire : 1;
  if (e.wall) {
    const base = K(u.k).dmg || 2;
    const f = u.k === 'ram' ? RAM_WALL : u.k === 'catapult' ? CATAPULT.wall * burn : K(u.k).walls ? asRams(u.k) * burn : isArt(u.k) ? 1.6 * burn
      : isRangedK(u.k) ? FB.wallMelee.rng * fire : isCav(u.k) ? FB.wallMelee.cav : FB.wallMelee.inf;
    return base * f * n * mult;
  }
  const re = regOf(st, e); const fe = fxOf(re);
  // schildmuur: voetvolk in linie of blok krijgt minder schade van pijlen en torens
  const shield = re && role(e.k) === 'inf' && (re.f === 'line' || re.f === 'block') && TK(st, e.s, 'shieldwall') ? TECH_LIVE.shield : 1;
  if (u.k === 'tower') {
    const def = K(e.k).def ? K(e.k).def.rng : 10;
    return TOWER.dmg[u.L] * (TK(st, u.s, 'xbow') ? 1.2 : 1) * (FIELD.armorK / (FIELD.armorK + def)) * cover(st, nv, e) * (fe.missile || 1) * shield;
  }
  if (e.k === 'tower') return (K(u.k).dmg || 2) * n * mult * (isSiege(u.k) ? 6 * burn : isRangedK(u.k) ? 0.15 * fire : 0.5);
  const xu = UP(st, u.s, u.k); const xe = UP(st, e.s, e.k);
  const arm = eliteArm(u, e, re) * (xu && xu.pierce ? (1 - xu.pierce) / (1 - (K(u.k).pierce || 0)) : 1); // lange loop, Deense bijl
  let d = hitDamage(u.k, e.k, mult, arm) * counter(u.k, e.k) * n * FB.pace;
  if (st.hm) d *= (u.s ? FB.home : 1 / FB.home) * (st.gr ? st.gr[u.s] : 1); // thuisvoordeel en felheid (zie FB)
  if (u.s === 1 && K(u.k).defMult) d *= K(u.k).defMult; // leeuwenwacht als verdediger: meer schade (en pantser, moed)
  d *= techHit(st, u);
  const ru = regOf(st, u); const fu = fxOf(ru);
  // schutters: dekking, schutters op de muur, formatie van het doelwit (los, schilddak) en van de schutter zelf (schilddak)
  if (isRangedK(u.k)) return d * cover(st, nv, e) * (onWall(st, nv, u) ? FB.wallShot : 1) * (fe.missile || 1) * (fu.dealt || 1) * shield * (e.k === 'ram' ? fire : 1);
  d *= (fu.dealt || 1) * (fe.taken || 1);
  if (isCav(u.k) && fe.cav) d *= fe.cav;
  // flank en rug: wie van opzij of van achter komt, doet meer schade
  const steady = xe && xe.steady && re && (re.f === 'line' || re.f === 'block'); // gesloten falanx
  if (re && !re.spread && !steady) {
    const vx = u.x - e.x; const vy = u.y - e.y; const vl = Math.sqrt(vx * vx + vy * vy) || 1;
    const dot = (vx * re.fx + vy * re.fy) / vl;
    const fl = (fe.flank ?? 1) * (isCav(u.k) && TK(st, u.s, 'flank') ? TECH_LIVE.flank : 1); // flankrit
    if (dot < -0.45) d *= 1 + 0.5 * fl; else if (dot < 0.3) d *= 1 + 0.2 * fl;
  }
  // stormloop: de eerste klap na een aanloop (lansen: sterker; strijdkreet: kost de vijand moed)
  if (u.mv >= 0.8) {
    if (!(xe && xe.nocharge)) d *= ((isCav(u.k) ? 1.8 : 1.3) + (fu.charge || 0) + (K(u.k).charge || 0) + (xu && xu.charge && cooled(st, u, xu) ? xu.charge : 0)) * (isCav(u.k) && TK(st, u.s, 'lances') ? TECH_LIVE.charge : 1);
    if (!isCav(u.k) && re && re.st !== 'rout' && TK(st, u.s, 'warcry')) re.mo = R3(Math.max(0, (re.mo ?? 100) - TECH_LIVE.warcry / bulk(e.k)));
    u.mv = 0;
  }
  return d;
}

// kan u vijand e aanvallen (melee: bereikbaar; schutters: altijd)
function canHit(st, nv, u, e, uc) {
  if (e.hp <= 0 || e.s === u.s) return false;
  if (u.k === 'ram') return e.k === 'tower';
  if (u.k === 'tower') return mobile(e);
  if (isRangedK(u.k)) return true;
  const lab = u.s ? nv.lab1 : nv.lab0;
  const l = uc >= 0 ? lab[uc] : -1;
  if (l < 0) return false;
  const ec = cellOf(st, e.x, e.y);
  if (ec < 0) return false;
  // wie op de muur staat, haal je enkel als je zelf naar boven kan: voetvolk, via de binnenkant van de muur.
  // De aanvaller geraakt dus pas aan de verdedigers op de muur als hij binnen kan (een bres of een kapotte poort).
  if (onWall(st, nv, e) && !onWall(st, nv, u)) return climbs(u.k) && lab[ec] === l;
  // en omgekeerd: van op de muur sla je niemand beneden; je moet eerst zelf naar beneden (zie fightUnit)
  if (offLevel(st, nv, u, e)) return lab[ec] === l;
  if (lab[ec] === l) return true;
  // naast een poort, toren of muur: bereikbaar als een buurtegel bij jouw gebied hoort
  // (een tegelnummer buiten het raster geeft undefined, dus nooit l)
  const w = st.box.w; const a = ec - w; const z = ec + w;
  return lab[ec + 1] === l || lab[ec - 1] === l || lab[z] === l || lab[a] === l || lab[z + 1] === l || lab[z - 1] === l || lab[a + 1] === l || lab[a - 1] === l;
}

// dichtstbijzijnde vijand binnen maxD van 'from'. stayIn: verdedigers binnen de muren gaan niet naar buiten.
// keepLevel: voetvolk op de muur kiest enkel vijanden die ook op de muur staan.
function pickEnemy(st, nv, u, alive, maxD, from = u, stayIn = false, keepLevel = false) {
  const uc = cellOf(st, u.x, u.y);
  const stay = stayIn && uc >= 0 && (inside(nv, uc) || nv.p1[uc] === 4);
  // Rekentijd: dit loopt voor elke soldaat om de paar tikken over alle vijanden. Dus eerst de afstand (bijna iedereen valt dan al af) en
  // de rest pas voor wie dichtbij is. far = net iets ruimer dan maxD, de echte vergelijking volgt daarna.
  const fx = from.x; const fy = from.y; const far = maxD * maxD * 1.000001 + 1e-9;
  const list = alive.foes ? alive.foes[u.s] : alive;
  let best = null; let bd = Infinity;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    const dx = e.x - fx; const dy = e.y - fy; const d2 = dx * dx + dy * dy;
    if (d2 > far || e.hp <= 0 || e.s === u.s) continue;
    const d = Math.sqrt(d2);
    if (d > maxD) continue;
    if (stay) { const ec = cellOf(st, e.x, e.y); if (ec < 0 || !inside(nv, ec)) continue; }
    if (e.tc || fateSkip(st, u, e)) continue; // replay: het stadscentrum schiet enkel; zie fateSkip
    if (keepLevel && offLevel(st, nv, u, e)) continue;
    // wie zelf kiest, mikt eerst op soldaten: een priester pas als er niemand anders in de buurt is (een toren nog veel later)
    const score = d + (e.k === 'tower' ? 2.5 : isSup(e.k) ? (u.k === 'tower' ? 6 : 2.5) : 0) + fateAim(st, u, e);
    if (score >= bd) continue;
    if (!canHit(st, nv, u, e, uc)) continue;
    bd = score; best = e;
  }
  return best;
}

// muur waar de aanvaller het best een bres slaat (bereikbaar vanaf zijn kant; rammen kiezen liefst een poort). Stukken waar
// je daarna niet door kan (een toren of gebouw erachter), enkel als er geen ander is.
function breachWall(st, nv, u, toward) {
  const uc = cellOf(st, u.x, u.y);
  const l = uc >= 0 ? nv.lab0[uc] : -1;
  if (l < 0) return -1;
  const w = st.box.w;
  let best = -1; let bd = Infinity; let bo = false;
  st.walls.forEach((wl, k) => {
    if (wl.hp <= 0) return;
    const c = cellOf(st, wl.i + 0.5, wl.j + 0.5);
    if (![c + 1, c - 1, c + w, c - w].some((b) => b >= 0 && b < nv.N && nv.lab0[b] === l)) return;
    const d = Math.sqrt(SQ(wl.i + 0.5 - u.x) + SQ(wl.j + 0.5 - u.y)) + 0.5 * Math.sqrt(SQ(wl.i + 0.5 - toward.x) + SQ(wl.j + 0.5 - toward.y))
      - (wl.g && isSiege(u.k) ? 4 : 0) - (wl.hp < wl.hp0 ? 1.5 : 0);
    const op = breachOpens(st, nv, k);
    if (op === bo ? d < bd : op) { bd = d; best = k; bo = op; }
  });
  return best;
}

// één stap lopen naar (tx, ty) met snelheid spd (tegels per seconde); glijdt langs obstakels. true = aangekomen
function walk(st, nv, u, tx, ty, stop, spd) {
  const dx = tx - u.x; const dy = ty - u.y; const d = Math.sqrt(dx * dx + dy * dy);
  if (d <= stop) return true;
  const c = cellOf(st, u.x, u.y);
  const p = u.s ? nv.p1 : nv.p0;
  const sp = spd * (FB.tick / 1000) * (c >= 0 && p[c] === 2 ? FB.forestSlow : 1) * (u.sl > st.n ? poison(st, u).k : 1);
  const s = Math.min(d, sp);
  const nx = u.x + (dx / d) * s; const ny = u.y + (dy / d) * s;
  if (tryMove(st, nv, u, nx, ny) || tryMove(st, nv, u, nx, u.y) || tryMove(st, nv, u, u.x, ny)) {
    u.gs = st.n; // tik van zijn laatste stap (keepUp)
    u.mv = R3(Math.min(4, (u.mv || 0) + s));
    return d - s <= stop;
  }
  return false;
}

function tryMove(st, nv, u, x, y) {
  // eerst afronden, dan pas de tegel kiezen: anders kan een soldaat vlak voor de muur net op de muurtegel belanden
  const nx = R3(x); const ny = R3(y);
  const b = cellOf(st, nx, ny);
  if (b < 0) return false;
  if (Math.floor(nx) !== Math.floor(u.x) || Math.floor(ny) !== Math.floor(u.y)) {
    const a = cellOf(st, u.x, u.y);
    if (a < 0 || !canStep(nv, u.s, u.k, a, b)) return false;
    const w = st.box.w; const di = (b % w) - (a % w); const dj = Math.floor(b / w) - Math.floor(a / w);
    if (di && dj && (!canStep(nv, u.s, u.k, a, a + di) || !canStep(nv, u.s, u.k, a, a + dj * w))) return false;
  }
  u.x = nx; u.y = ny;
  return true;
}

// route volgen; true = aangekomen op het einde
function follow(st, nv, u, spd) {
  if (!u.path || !u.path.length) return !u.np;
  const [wx, wy] = u.path[0];
  const last = u.path.length === 1;
  const bx = u.x; const by = u.y;
  if (walk(st, nv, u, wx, wy, last ? 0.08 : 0.3, spd)) { u.path.shift(); u.stk = 0; return !u.path.length; }
  if (Math.abs(u.x - bx) + Math.abs(u.y - by) < 0.02) {
    u.stk = (u.stk || 0) + 1;
    if (u.stk === 12) { u.np = 1; u.pgx = u.path[u.path.length - 1][0]; u.pgy = u.path[u.path.length - 1][1]; }
    if (u.stk > 40) { u.path = null; return true; } // vastgelopen: hier blijven
  } else u.stk = 0;
  return false;
}

// naar een doel toe lopen tot op afstand 'stop' (rechtdoor als het kan, anders met een route)
// geeft 'blocked' terug als het doel onbereikbaar blijkt
function approach(st, nv, u, x, y, stop, spd) {
  const d = Math.sqrt(SQ(x - u.x) + SQ(y - u.y));
  if (d <= stop) return 'there';
  const f = Math.max(0, (d - stop * 0.9) / d);
  const ax = u.x + (x - u.x) * f; const ay = u.y + (y - u.y) * f;
  if (clearLine(st, nv, u.s, u.k, u.x, u.y, ax, ay)) { u.path = null; walk(st, nv, u, ax, ay, 0.05, spd); return 'walk'; }
  const end = u.path && u.path.length ? u.path[u.path.length - 1] : null;
  if (!u.np && (!end || SQ(end[0] - ax) + SQ(end[1] - ay) > 2.2) && (u.pt == null || st.n - u.pt > 8)) {
    u.np = 1; u.pgx = R3(ax); u.pgy = R3(ay); u.path = null;
  }
  if (u.path && u.path.length) { follow(st, nv, u, spd); return 'walk'; }
  if (!u.np && u.blk && u.pt != null && st.n - u.pt <= 8) return 'blocked';
  return 'wait';
}

// Op een muur of poort hakken zonder belegeringstuig: er staat maar zoveel volk tegelijk aan één muurstuk, dus samen doen ze
// hooguit FB.wallCrowd levens per seconde (wie daarboven nog slaat, doet niets meer). Rammen en geschut tellen hier niet.
function crowdCap(st, s, w, bt, d) {
  const sec = Math.floor(bt / 1000);
  if (w.ms !== sec) { w.ms = sec; w.mh = 0; }
  const cap = FB.wallCrowd * (st.fate ? FATE.crowd * (st.fate.m[s] || 1) : 1);
  const ok = Math.max(0, Math.min(d, cap - w.mh));
  w.mh = R3(w.mh + ok);
  return ok;
}

function hit(st, nv, u, e, bt) {
  const x = UP(st, u.s, u.k); const ran = u.mv >= 0.8 && mobile(e) && !e.wall && !isRangedK(u.k); // een stormloop (damage zet u.mv op 0)
  let dmg = damage(st, nv, u, e);
  if (st.fate) dmg = fateDmg(st, u.s, e, dmg);
  if (e.wall && !isSiege(u.k) && !(x && x.walls)) dmg = crowdCap(st, u.s, e, bt, dmg);
  e.hp = R3(Math.max(0, e.hp - dmg));
  u.cd = u.k === 'tower' ? TOWER.rate : K(u.k).rate || 1500;
  if (isRangedK(u.k) && u.k !== 'tower' && !isSiege(u.k) && TK(st, u.s, 'volley')) u.cd = Math.round(u.cd * TECH_LIVE.volley); // pijlenregen
  if (x && x.rate) u.cd = Math.round(u.cd * x.rate);
  u.at = bt; u.ax = R3(e.wall ? e.i + 0.5 : e.x); u.ay = R3(e.wall ? e.j + 0.5 : e.y);
  if (isArt(u.k) && TK(st, u.s, 'firestones')) burnSplash(st, nv, u, e, bt);
  if (K(u.k).ball) burnSplash(st, nv, u, e, bt, K(u.k).ball.r, K(u.k).ball.k);
  if (e.wall) { if (e.hp <= 0) breakWall(st, e, bt); return; }
  if (K(u.k).multi && e.k !== 'tower') multiShot(st, nv, u, e, bt, x && x.more);
  const re = regOf(st, e);
  if (x && !e.wall) {
    if (x.ball) burnSplash(st, nv, u, e, bt, x.ball.r, x.ball.k); // hagelschot
    if (x.splash && mobile(e)) burnSplash(st, nv, u, e, bt, x.splash.r, x.splash.k); // zeiswielen
    if (x.cool && ran && cooled(st, u, x)) { u.cv = st.n; if (x.fire) burnSplash(st, nv, u, e, bt, x.fire.r, x.fire.k); } // vuurzee, eerste snede
    if (x.slow && mobile(e)) e.sl = st.n + x.slow.ms / FB.tick; // gifpijlen: tot die tik
    if (x.moHit && re && re.st !== 'rout') re.mo = R3(Math.max(0, (re.mo ?? 100) - (x.moHit * aliveN(u)) / bulk(e.k))); // fluitende pijlen
  }
  // beschoten (pijlen, stenen, torens): het regiment onthoudt wanneer en door wie (zie underFire)
  if (re && isRangedK(u.k)) { re.uf = bt; re.ush = u.id; }
  if (e.hp <= 0) { e.died = bt; return; }
  // wie geraakt wordt terwijl hij op zijn plek staat, slaat terug
  if (mobile(e) && re && re.st === 'hold' && e.tg == null && meleeK(e.k) && meleeK(u.k)) e.tg = u.id;
  // in de flank of de rug aangevallen worden kost moed
  if (re && !re.spread && re.st !== 'rout' && meleeK(u.k) && FORMS[re.f] && (FORMS[re.f].fx.flank ?? 1) > 0) {
    const vx = u.x - e.x; const vy = u.y - e.y; const vl = Math.sqrt(vx * vx + vy * vy) || 1;
    const dot = (vx * re.fx + vy * re.fy) / vl;
    if (dot < 0.3) re.mo = R3(Math.max(0, (re.mo ?? 100) - moLoss(st, re, (dot < -0.45 ? 1.2 : 0.5) / bulk(e.k))));
  }
}

// brandende projectielen: de vlammen raken ook vijanden vlak bij de inslag (ook schutters op het geraakte muurstuk)
// en de zware kogel van een bombarde (ball) rolt door de rijen rond de inslag
function burnSplash(st, nv, u, e, bt, r = CATAPULT.splash, k = CATAPULT.splashK) {
  const x = u.ax; const y = u.ay; const R2 = r * r;
  for (const o of st.units) {
    if (o === e || o.s === u.s || o.hp <= 0 || !mobile(o) || SQ(o.x - x) + SQ(o.y - y) > R2) continue;
    const sd = damage(st, nv, u, o) * k;
    if (sd <= 0) continue;
    o.hp = R3(Math.max(0, o.hp - (st.fate ? fateCap(st, o, sd) : sd)));
    if (o.hp <= 0) o.died = bt;
  }
}

// salvo (Chu Ko Nu): de pijlenregen raakt ook de dichtste andere vijand vlak bij het doelwit (multi x de schade)
// more (dubbel magazijn): ook de tweede dichtste, met more x de schade
function multiShot(st, nv, u, e, bt, more = 0) {
  let best = null; let bd = ELITE.multiR * ELITE.multiR;
  let next = null; let nd = bd * 1.4;
  for (const o of st.units) {
    if (o === e || o.s === u.s || o.hp <= 0 || !mobile(o)) continue;
    const d2 = SQ(o.x - e.x) + SQ(o.y - e.y);
    if (d2 < bd) { next = best; nd = best ? bd : nd; bd = d2; best = o; } else if (d2 < nd) { nd = d2; next = o; }
  }
  if (!best) return;
  for (const [o, k] of more && next ? [[best, K(u.k).multi], [next, more]] : [[best, K(u.k).multi]]) {
    const sd = damage(st, nv, u, o) * k;
    if (sd <= 0) continue;
    o.hp = R3(Math.max(0, o.hp - (st.fate ? fateCap(st, o, sd) : sd)));
    if (o.hp <= 0) o.died = bt;
  }
}

// berserkers genezen tijdens de slag: enkel hun wonden (een figuur die voor meer soldaten staat, wekt geen doden op), niet in
// een replay (daar ligt vast hoeveel er sneuvelen)
function regenTick(st, alive) {
  if (st.fate || !st.regs.some((r) => K(r.k).regen)) return;
  for (const u of alive) {
    const r = (UP(st, u.s, u.k) || {}).heal || K(u.k).regen;
    if (!r || u.hp <= 0) continue;
    const cap = aliveN(u) * u.hp0;
    if (u.hp < cap) u.hp = R3(Math.min(cap, u.hp + r * aliveN(u) * (FB.tick / 1000)));
  }
}

function breakWall(st, w, bt) {
  const pal = cornerPartner(st, nav(st), w); // een hoek: het stuk ernaast stort mee in
  w.hp = 0; w.died = bt;
  if (pal) { pal.hp = 0; pal.died = bt; }
  // een poort valt in zijn geheel (2 tegels breed)
  if (w.g) for (const o of st.walls) if (o.g && o.hp > 0 && Math.abs(o.i - w.i) + Math.abs(o.j - w.j) === 1) { o.hp = 0; o.died = bt; }
  st.nv++;
  for (const u of st.units) {
    if (u.hp <= 0 || !mobile(u)) continue;
    // wie op dit muurstuk stond, valt naar beneden
    if ([w, pal].some((x) => x && Math.floor(u.x) === x.i && Math.floor(u.y) === x.j)) { u.hp = R3(u.hp - (st.fate ? fateCap(st, u, u.hp * 0.3) : u.hp * 0.3)); u.hx = u.x; u.hy = u.y; }
    u.path = null; u.np = 0; // de weg is veranderd
  }
  for (const r of st.regs) if (r.st === 'move' && r.gx != null) r.rp = 1; // route van het vaandel opnieuw zoeken
}

// Loopt het doelwit zelf (op de vlucht, of voorbij), dan loopt hij even snel mee en slaat hij ondertussen. Bleef hij staan zodra hij erbij
// kon, dan was het doelwit de volgende tik weer te ver: ruiters (sneller dan wie vlucht) stonden zo om de tik stil. Idem wie net aankomt:
// hij loopt door tot zijn gewone afstand (die van approach) in plaats van op de rand te stoppen, waar één duwtje hem weer te ver zet.
const walked = (st, u) => u.gs != null && st.n - u.gs <= 1;
function keepUp(st, nv, u, e, r, spd) {
  if (e.hp <= 0 || !(walked(st, e) || walked(st, u))) return;
  const d = dist(u, e); const gap = d - r * 0.828;
  if (gap > 0.001) walk(st, nv, u, u.x + ((e.x - u.x) / d) * gap, u.y + ((e.y - u.y) / d) * gap, 0, spd);
}

function fightUnit(st, nv, u, e, leash, bt, spd) {
  // man tegen man enkel op dezelfde hoogte: staat de vijand op de muur (en jij niet), dan eerst zelf de muur op;
  // sta jij op de muur en hij beneden, dan eerst naar beneden (enkel schutters schieten van de muur naar beneden)
  const up = (meleeK(u.k) && onWall(st, nv, e) && !onWall(st, nv, u)) || offLevel(st, nv, u, e);
  const r = reachOf(st, nv, u, e);
  if (!up && dist(u, e) <= r) {
    u.path = null; if (u.cd <= 0) hit(st, nv, u, e, bt);
    if (leash === Infinity) keepUp(st, nv, u, e, r, spd);
    return 'hit';
  }
  if (leash !== Infinity && SQ(e.x - u.hx) + SQ(e.y - u.hy) > leash * leash) return 'blocked';
  return approach(st, nv, u, e.x, e.y, up ? 0.05 : r * 0.92, spd);
}

function fightWall(st, nv, u, w, bt, spd, reg = null) {
  if (farGun(st, u.s, u.k)) { fightWallFar(st, nv, u, w, bt, spd, reg); return; }
  const wx = w.i + 0.5; const wy = w.j + 0.5;
  const r = reachOf(st, nv, u, { wall: true });
  const d2 = SQ(u.x - wx) + SQ(u.y - wy);
  if (d2 <= r * r) { u.path = null; if (u.cd <= 0) hit(st, nv, u, w, bt); return; }
  approach(st, nv, u, wx, wy, r * 0.9, spd);
}

// De katapult schiet van ver (CATAPULT.range) en blijft buiten het bereik van de muur: staat hij dichter dan CATAPULT.keep
// bij het dichtste muurstuk, dan wijkt hij eerst terug (lukt dat niet, dan schiet hij toch). Kan hij zijn muurstuk niet
// veilig raken, dan schiet hij op het stuk binnen bereik dat het dichtst bij zijn doel ligt; anders komt hij dichterbij.
// Het regiment schiet samen op één stuk (reg.ct), zolang dat binnen bereik ligt.
function fightWallFar(st, nv, u, w, bt, spd, reg = null) {
  const gun = farGun(st, u.s, u.k); const r = gun.range;
  const wx = w.i + 0.5; const wy = w.j + 0.5;
  // het dichtste muurstuk (afstand houden) en, binnen bereik, het stuk het dichtst bij zijn doel (zo schieten ze samen)
  let near = null; let nd = Infinity; let alt = null; let ad = Infinity;
  for (const x of st.walls) {
    if (x.hp <= 0) continue;
    const d = SQ(x.i + 0.5 - u.x) + SQ(x.j + 0.5 - u.y);
    if (d < nd) { nd = d; near = x; }
    if (d <= r * r) { const e = SQ(x.i - w.i) + SQ(x.j - w.j); if (e < ad) { ad = e; alt = x; } }
  }
  if (near && nd < SQ(gun.keep)) {
    const nx = near.i + 0.5; const ny = near.j + 0.5;
    const d = Math.sqrt(nd) || 1; const f = (r * 0.9) / d;
    const a = approach(st, nv, u, R3(nx + (u.x - nx) * f), R3(ny + (u.y - ny) * f), 0.3, spd);
    if (a === 'walk' || a === 'wait') return;
  }
  const ct = reg && reg.ct != null && st.walls[reg.ct] && st.walls[reg.ct].hp > 0 ? st.walls[reg.ct] : null;
  if (ct) { // het regiment heeft al een stuk gekozen: wie het niet haalt, schuift wat op
    if (SQ(ct.i + 0.5 - u.x) + SQ(ct.j + 0.5 - u.y) <= r * r) { u.path = null; if (u.cd <= 0) hit(st, nv, u, ct, bt); return; }
    approach(st, nv, u, ct.i + 0.5, ct.j + 0.5, r * 0.9, spd);
    return;
  }
  if (alt) { // het doel zelf als het binnen bereik ligt, anders het stuk het dichtst erbij
    if (reg) reg.ct = st.walls.indexOf(alt);
    u.path = null; if (u.cd <= 0) hit(st, nv, u, alt, bt); return;
  }
  approach(st, nv, u, wx, wy, r * 0.9, spd);
}

// schieten: liefst op het doelwit van het regiment, anders op de dichtstbijzijnde vijand binnen bereik.
// Gaf de speler een doelwit (r.po), dan enkel daarop.
function shoot(st, nv, u, alive, byId, bt, r, M) {
  const only = r.po && r.tr ? r.tr : 0;
  let e = u.tg != null ? byId.get(u.tg) : null;
  if (e && (e.hp <= 0 || dist(u, e) > reachOf(st, nv, u, e) + 0.1 || fateSkip(st, u, e) || (only && e.sq !== only))) e = null;
  if (!e && (st.n + u.id) % 3 === 0) {
    const reach = reachOf(st, nv, u, null);
    const tl = r.tr ? M.get(r.tr) : null;
    if (tl) { let bd = SQ(reach); for (const x of tl) { const d = SQ(x.x - u.x) + SQ(x.y - u.y); if (x.hp > 0 && d <= bd && !fateSkip(st, u, x)) { bd = d; e = x; } } }
    if (!e && !only) e = pickEnemy(st, nv, u, alive, reach + 0.2);
  }
  u.tg = e ? e.id : null;
  if (!e) return false;
  if (dist(u, e) <= reachOf(st, nv, u, e) && u.cd <= 0) hit(st, nv, u, e, bt);
  return true;
}

// tegenstander in een gevecht van man tegen man: liefst iemand van het regiment dat je aanvalt,
// maar wie vlak naast je staat, krijgt eerst een klap. Gaf de speler het doelwit (r.po), dan enkel iemand daarvan.
function pickFoe(st, nv, u, alive, r, M, uc) {
  const tl = r.tr ? M.get(r.tr) : null;
  let best = null; let bd = Infinity;
  if (tl) for (const e of tl) { const dx = e.x - u.x; const dy = e.y - u.y; const d = dx * dx + dy * dy; if (d < bd && e.hp > 0 && !fateSkip(st, u, e) && canHit(st, nv, u, e, uc)) { bd = d; best = e; } }
  if (r.po && r.tr) return best;
  const other = pickEnemy(st, nv, u, alive, 1.2);
  if (other && (!best || SQ(other.x - u.x) + SQ(other.y - u.y) < bd - 0.5)) best = other;
  return best || pickEnemy(st, nv, u, alive, 6);
}

// naar je plaats in de formatie (onderweg rond het vaandel, op je plek: je thuisplek)
function goSlot(st, nv, u, r, spd) {
  let tx; let ty;
  if (r.st === 'hold' || r.spread || r.st === 'wall') { tx = u.hx; ty = u.hy; } else {
    tx = r.x + r.fx * u.oa - r.fy * u.ob; ty = r.y + r.fy * u.oa + r.fx * u.ob;
    const tc = cellOf(st, tx, ty);
    // plaats in een gebouw of aan de andere kant van de muur: het vaandel volgen
    if (!standable(nv, u.s, u.k, tc) || (nv.ins && inner(nv, tc) !== sideAt(st, nv, r.x, r.y))) { tx = r.x; ty = r.y; }
  }
  const d2 = SQ(tx - u.x) + SQ(ty - u.y);
  if (d2 < 0.0036) { u.path = null; return; }
  const cu = FB.catchUp * (role(r.k) === 'inf' && TK(st, r.s, 'drill') ? 1.2 : 1);
  approach(st, nv, u, tx, ty, 0.05, spd * (r.st !== 'hold' && d2 > 0.25 ? cu : 1));
}

function actUnit(st, nv, u, alive, byId, bt, r, M) {
  if (u.cd > 0) u.cd -= FB.tick;
  if (u.mv) u.mv = u.mv > 0.02 ? R3(u.mv * 0.9) : 0;
  if (u.k === 'tower') {
    let e = u.tg != null ? byId.get(u.tg) : null;
    const tr = reachOf(st, nv, u, null);
    if (!e || e.hp <= 0 || dist(u, e) > tr || fateSkip(st, u, e)) e = pickEnemy(st, nv, u, alive, tr);
    u.tg = e ? e.id : null;
    if (e && u.cd <= 0) hit(st, nv, u, e, bt);
    return;
  }
  if (!r) return;
  if (r.st === 'rout') { u.tg = null; approach(st, nv, u, r.x + ((u.id % 5) - 2) * 0.5, r.y + ((u.id % 3) - 1) * 0.5, 0.3, speedOf(st, u) * 1.15 * (r.sp || 1)); return; }
  const uc = cellOf(st, u.x, u.y);
  const ranged = isRangedK(u.k);
  const spd = speedOf(st, u) * (fxOf(r).speed || 1) * (r.sp || 1);
  let e = u.tg != null ? byId.get(u.tg) : null;
  if (e && (e.hp <= 0 || fateSkip(st, u, e))) e = null;
  // een bevel van de speler (lopen, dit doelwit, deze muur) gaat voor: onderweg slaan ze niet op andere vijanden
  const po = !!r.po && r.st !== 'hold';
  if (po && e && r.tr && e.sq !== r.tr) e = null;
  // A. op een muur of poort beuken (wie aangevallen wordt, verweert zich; niet als de speler deze muur aanwees)
  if (r.st === 'wall') {
    const w = st.walls[r.tw];
    if (w && w.hp > 0) {
      if (!ranged && u.k !== 'ram' && !po) {
        if (e && dist(u, e) > FB.melee + 0.4) e = null;
        if (!e && (st.n + u.id) % 3 === 0) e = pickEnemy(st, nv, u, alive, FB.melee + 0.25);
        if (e) { u.tg = e.id; fightUnit(st, nv, u, e, Infinity, bt, spd); return; }
      }
      // schutters aan een muur of poort schieten liever op de verdedigers binnen bereik (op de muur, aan de poort) dan op
      // de stenen: anders stonden ze minutenlang onder vuur zonder terug te schieten
      if (shooter(u.k) && shoot(st, nv, u, alive, byId, bt, r, M)) return;
      u.tg = null;
      fightWall(st, nv, u, w, bt, spd, r);
      return;
    }
  }
  // B. in het gevecht: elk zoekt een tegenstander (schutters schieten)
  if ((r.st === 'attack' || r.st === 'charge') && (r.eng || r.tu)) {
    if (r.tu) {
      const t = byId.get(r.tu);
      if (t && t.hp > 0 && canHit(st, nv, u, t, uc)) { u.tg = t.id; if (fightUnit(st, nv, u, t, Infinity, bt, spd) !== 'blocked') return; }
    } else if (ranged) {
      if (shoot(st, nv, u, alive, byId, bt, r, M)) return;
    } else {
      if (!e || (st.n + u.id) % 6 === 0) e = pickFoe(st, nv, u, alive, r, M, uc) || e;
      if (e) { u.tg = e.id; if (fightUnit(st, nv, u, e, Infinity, bt, spd) !== 'blocked') return; }
      u.tg = null;
    }
  } else if (!ranged && u.k !== 'ram' && !po) {
    // C. op je plek of onderweg: wie te dichtbij komt, krijgt klappen (niet onderweg naar een bevel van de speler)
    const holding = r.st === 'hold';
    const from = holding ? { x: u.hx, y: u.hy } : u;
    const R = holding ? FB.hold : FB.melee + 0.25;
    if (e && SQ(e.x - from.x) + SQ(e.y - from.y) > SQ(holding ? FB.leash : R + 0.5)) e = null;
    // wie op de muur staat, blijft daar: hij vecht enkel met wie zelf op de muur komt (naar beneden gaat hij enkel op bevel)
    if (e && offLevel(st, nv, u, e)) e = null;
    if (!e && (st.n + u.id) % 3 === 0) e = pickEnemy(st, nv, u, alive, R, from, holding && st.enc && u.s === 1, true);
    u.tg = e ? e.id : null;
    if (e && fightUnit(st, nv, u, e, holding ? FB.leash : Infinity, bt, spd) !== 'blocked') return;
    u.tg = null;
  } else if (r.st === 'hold' && ranged) {
    // schutters op hun plek schieten op wie binnen bereik komt
    if ((r.spread || SQ(u.x - u.hx) + SQ(u.y - u.hy) < 0.5) && shoot(st, nv, u, alive, byId, bt, r, M)) return;
  }
  // D. naar je plaats in de formatie
  goSlot(st, nv, u, r, spd);
}

// het vaandel een stap verder langs zijn route (wacht op wie achterop raakt). true = aangekomen
function advanceAnchor(st, r, list) {
  if (!r.path || !r.path.length) { r.path = null; return true; }
  let lag = 0;
  for (const u of list) { const p = slotPos(r, u); lag += Math.sqrt(SQ(u.x - p.x) + SQ(u.y - p.y)); }
  lag /= list.length;
  let sp = (r.pace || regSpeed(st, r)) * (FB.tick / 1000) * (lag > 2.4 ? 0.1 : lag > 1.2 ? 0.55 : 1);
  let x = r.x; let y = r.y;
  while (sp > 1e-9 && r.path.length) {
    const [px, py] = r.path[0]; const dx = px - x; const dy = py - y; const d = Math.sqrt(dx * dx + dy * dy);
    if (d <= sp) { x = px; y = py; r.path.shift(); sp -= d; } else { x += (dx / d) * sp; y += (dy / d) * sp; sp = 0; }
  }
  r.x = R3(x); r.y = R3(y);
  if (!r.path.length) { r.path = null; return true; }
  return false;
}

// het dichtstbijzijnde vijandelijke regiment dat dit regiment kan bereiken
function nearestFoeReg(st, nv, r, list, M, c) {
  const lead = nearestTo(list, c); const lc = cellOf(st, lead.x, lead.y);
  const ranged = isRangedK(r.k);
  let best = null; let bd = Infinity;
  for (const o of st.regs) {
    if (o.s === r.s) continue;
    const ol = M.get(o.id);
    if (!ol || !ol.length) continue;
    if (fateSkip(st, r, ol[0])) continue;
    const oc = centroid(ol); const d = Math.sqrt(SQ(oc.x - c.x) + SQ(oc.y - c.y)) + (o.st === 'rout' ? 6 : 0) + (isSup(o.k) ? 5 : 0) + fateAim(st, r, ol[0]);
    if (d >= bd) continue;
    if (!ranged && !ol.some((e) => e.hp > 0 && canHit(st, nv, lead, e, lc))) continue;
    bd = d; best = { id: o.id, d };
  }
  return best;
}

// het vaandel achter het doelwit aan (route om de 10 tikken opnieuw)
function chase(st, nv, r, list, tc) {
  if (!r.path || r.rt == null || st.n - r.rt >= 10) {
    const a = cellOf(st, r.x, r.y);
    const from = standable(nv, r.s, r.k, a) ? { x: r.x, y: r.y } : nearestTo(list, { x: r.x, y: r.y });
    const lp = findPath(st, nv, r.s, r.k, from.x, from.y, tc.x, tc.y);
    r.rt = st.n;
    if (lp && lp.blk && !isRangedK(r.k) && r.s === 0 && st.walls.some((w) => w.hp > 0)) {
      // achter de muur: eerst een bres slaan
      const k = breachWall(st, nv, nearestTo(list, tc), tc);
      if (k >= 0) { const atr = r.po ? r.tr : 0; regWall(r, k, 1); if (atr) { r.po = 1; r.atr = atr; } return; }
    }
    r.path = lp && lp.pts.length ? lp.pts.map((p) => [p[0], p[1]]) : [[R3(tc.x), R3(tc.y)]];
    if (from !== null && (from.x !== r.x || from.y !== r.y)) { r.x = R3(from.x); r.y = R3(from.y); }
  }
  advanceAnchor(st, r, list);
}

function regFight(st, nv, r, list, M, alive, byId) {
  const c = centroid(list);
  const ranged = isRangedK(r.k);
  if (r.tu) { const t = byId.get(r.tu); if (!t || t.hp <= 0) r.tu = 0; }
  if (r.tr && !(M.get(r.tr) || []).some((e) => e.hp > 0 && !fateSkip(st, r, e))) { r.tr = 0; r.eng = 0; }
  if (r.st === 'charge' && !r.tu && (!r.tr || (st.n + r.id) % 10 === 0)) {
    const nt = nearestFoeReg(st, nv, r, list, M, c);
    if (nt && nt.id !== r.tr) {
      const cur = r.tr ? centroid(M.get(r.tr)) : null;
      if (!cur || nt.d < Math.sqrt(SQ(cur.x - c.x) + SQ(cur.y - c.y)) - 2) { r.tr = nt.id; r.eng = 0; r.path = null; }
    }
  }
  if (!r.tr && !r.tu) {
    if (r.st === 'charge' && r.s === 0) {
      // stormloop zonder bereikbare vijand: naar het plein, en als dat achter de muur ligt eerst een bres slaan
      const lead = nearestTo(list, c); const lc = cellOf(st, lead.x, lead.y); const pc = cellOf(st, st.plaza.x, st.plaza.y);
      if (lc >= 0 && nv.lab0[lc] >= 0 && nv.lab0[lc] === nv.lab0[pc]) {
        if (role(r.k) !== 'siege') { const f = unitVec(st.plaza.x - c.x, st.plaza.y - c.y, { x: r.fx, y: r.fy }); regMove(st, nv, r, list, st.plaza.x, st.plaza.y, f.x, f.y, regSpeed(st, r)); }
        else reform(st, nv, r, list);
        return;
      }
      if (!ranged && st.walls.some((w) => w.hp > 0)) { const k = breachWall(st, nv, lead, st.plaza); if (k >= 0) { regWall(r, k, 1); return; } }
    }
    reform(st, nv, r, list);
    return;
  }
  const tgt = r.tu ? [byId.get(r.tu)] : M.get(r.tr).filter((e) => e.hp > 0);
  const tc = centroid(tgt);
  let near = Infinity;
  for (const u of list) { const ux = u.x; const uy = u.y; for (const e of tgt) { const dx = ux - e.x; const dy = uy - e.y; const d = dx * dx + dy * dy; if (d < near) near = d; } }
  near = Math.sqrt(near);
  const f = unitVec(tc.x - c.x, tc.y - c.y, null);
  if (f && !r.eng) { r.fx = f.x; r.fy = f.y; }
  if (ranged) {
    // dichterbij tot de meeste schutters binnen bereik staan (niet enkel de voorste)
    let ok = 0; const rr = SQ(reachOf(st, nv, list[0], null) - 0.3); // (een regiment = één soort)
    for (const u of list) {
      for (const e of tgt) if (SQ(u.x - e.x) + SQ(u.y - e.y) <= rr) { ok++; break; }
    }
    if (ok * 10 >= list.length * 7 || (r.eng && ok * 10 >= list.length * 3)) {
      if (!r.eng) { r.eng = 1; r.path = null; r.x = R3(c.x); r.y = R3(c.y); }
      return;
    }
    r.eng = 0;
    chase(st, nv, r, list, tc);
    return;
  }
  if (!r.eng && near <= FB.contact + (r.tu ? 0.6 : 0)) { r.eng = 1; r.path = null; }
  else if (r.eng && st.fate && near > FB.contact + 2) r.eng = 0; // replay: het doelwit trok weg (zie fateTick), achterna
  if (r.eng) { r.x = R3(c.x); r.y = R3(c.y); if (f) { r.fx = f.x; r.fy = f.y; } return; }
  chase(st, nv, r, list, tc);
}

// verzamelpunt voor wie vlucht: de aanvaller achter zijn opstelplaats, de verdediger aan de andere kant van de stad
// (binnen de muren als die er zijn)
function rallyPoint(st, r) {
  // replay: wie van de verliezer vlucht, blijft op het slagveld (aan de rand van zijn opstelplaats), zodat de winnaar hem haalt
  const f = r.s === 0 ? (st.fate ? st.zmin : st.zmin + 7) : st.enc ? -3.5 : -8;
  const x = clampX(st, st.plaza.x + st.dir.x * f); const y = clampY(st, st.plaza.y + st.dir.y * f);
  if (r.s === 0 || !st.enc) return { x, y };
  const nv = nav(st);
  const c = nearestStand(st, nv, 1, r.k, x, y, (cc) => inside(nv, cc), 8);
  const q = cellXY(st, c);
  return { x: q.i + 0.5, y: q.j + 0.5 };
}

function regRout(st, r, list, M) {
  const c = centroid(list);
  resetReg(r);
  r.st = 'rout'; r.rq = 0;
  const p = rallyPoint(st, r);
  r.x = R3(p.x); r.y = R3(p.y);
  const f = unitVec(p.x - c.x, p.y - c.y, { x: -r.fx, y: -r.fy }); r.fx = f.x; r.fy = f.y;
  for (const u of list) { u.tg = null; u.path = null; u.np = 0; }
  // wie het ziet gebeuren, verliest ook wat moed
  for (const o of st.regs) {
    if (o === r || o.s !== r.s || o.st === 'rout') continue;
    const ol = M.get(o.id);
    if (!ol || !ol.length) continue;
    const oc = centroid(ol);
    if (SQ(oc.x - c.x) + SQ(oc.y - c.y) < 36) o.mo = R3(Math.max(0, (o.mo ?? 100) - moLoss(st, o, 8)));
  }
}

// Zelf besturen: wie stilstaat onder vuur en zelf niemand raakt, blijft daar niet staan. Na FB.fireMs valt het regiment de
// schutter aan als het erbij kan (de verdediger enkel binnen zijn muren); anders slaat het voetvolk van de aanvaller een bres in
// de dichtste muur of poort (en stormt daarna door), en wie dat niet kan, wijkt buiten bereik. Geldt voor voetvolk en ruiters
// die op hun plek staan of een vijand aanvallen waar ze niet bij kunnen; niet voor wie verspreid op de muur staat.
// r.uf / r.ush: laatste treffer en schutter (zie hit), r.uq: sinds wanneer ze stilstaan onder vuur. true = er is iets gebeurd.
function underFire(st, nv, r, list, M, alive, byId) {
  const bt = st.n * FB.tick;
  const calm = () => { if (r.uq) r.uq = 0; return false; };
  if (r.spread || !meleeK(r.k) || isSup(r.k) || (r.st !== 'hold' && r.st !== 'attack')) return calm();
  if (r.uf == null || bt - r.uf > 2000 || list.some((u) => fought(st, u, 3000))) return calm();
  if (r.st === 'attack') {
    // een vijand waar ze bij kunnen: daar lopen ze naartoe, dat is geen stilstaan
    const tgt = r.tu ? [byId.get(r.tu)] : r.tr ? (M.get(r.tr) || []) : [];
    const ok = tgt.filter((e) => e && e.hp > 0);
    if (ok.length) { const lead = nearestTo(list, centroid(ok)); const lc = cellOf(st, lead.x, lead.y); if (ok.some((e) => canHit(st, nv, lead, e, lc))) return calm(); }
  }
  if (!r.uq) { r.uq = bt || 1; return false; }
  if (bt - r.uq < FB.fireMs) return false;
  r.uq = 0;
  const c = centroid(list);
  // 1. de schutter zelf
  const sh = byId.get(r.ush);
  if (sh && sh.hp > 0) {
    const lead = nearestTo(list, sh); const lc = cellOf(st, lead.x, lead.y); const sc = cellOf(st, sh.x, sh.y);
    if (dist(lead, sh) < 14 && canHit(st, nv, lead, sh, lc) && (r.s === 0 || !nv.ins || (sc >= 0 && inner(nv, sc)))) { regAttack(r, sh); return true; }
  }
  // 2. voetvolk van de aanvaller: een bres slaan in de dichtste muur of poort; daarna verder naar het doelwit, of stormlopen
  if (r.s === 0 && role(r.k) === 'inf' && st.walls.some((w) => w.hp > 0)) {
    const wk = breachWall(st, nv, nearestTo(list, c), c);
    if (wk >= 0) { const atr = r.st === 'attack' ? r.tr : 0; regWall(r, wk, 1); if (atr) { r.atr = atr; r.po = 1; } return true; }
  }
  // 3. buiten bereik van de schutters wijken (aan dezelfde kant van de muur)
  retreatFrom(st, nv, r, list, alive, c);
  return true;
}

// achteruit, weg van de schutters die het regiment raken, tot (zo goed als) buiten hun bereik; met het front naar hen toe
function retreatFrom(st, nv, r, list, alive, c) {
  const sh = alive.filter((e) => e.s !== r.s && e.hp > 0 && isRangedK(e.k) && SQ(e.x - c.x) + SQ(e.y - c.y) <= SQ(reachOf(st, nv, e, null) + 3));
  if (!sh.length) return;
  const sc = centroid(sh);
  const away = unitVec(c.x - sc.x, c.y - sc.y, { x: -r.fx, y: -r.fy });
  const depth = formDims(r.f, list.length, r.wid).d / 2 + 0.8;
  let to = null;
  for (let t = 1; t <= 16; t += 0.5) {
    to = { x: clampX(st, c.x + away.x * t), y: clampY(st, c.y + away.y * t) };
    if (sh.every((e) => SQ(e.x - to.x) + SQ(e.y - to.y) > SQ(reachOf(st, nv, e, null) + depth))) break;
  }
  const f = unitVec(sc.x - to.x, sc.y - to.y, { x: r.fx, y: r.fy });
  regMove(st, nv, r, list, to.x, to.y, f.x, f.y, regSpeed(st, r), sideAt(st, nv, c.x, c.y));
}

function regTick(st, nv, r, list, M, alive, byId) {
  const m = list.length;
  // moed: gesneuvelden kosten moed, rust geeft het langzaam terug
  if (r.mo == null) { r.mo = 100; r.m0 = m; r.ml = m; }
  if (m < r.ml) { r.mo = R3(Math.max(0, r.mo - moLoss(st, r, ((r.ml - m) * 100) / Math.max(1, r.m0)))); r.ml = m; }
  if (r.st === 'rout') {
    if ((st.n + r.id) % 5 === 0) {
      const near = list.some((u) => alive.some((e) => e.s !== r.s && e.hp > 0 && mobile(e) && SQ(e.x - u.x) + SQ(e.y - u.y) < 16));
      r.rq = near ? 0 : (r.rq || 0) + 5;
    }
    if (r.rq > 0) r.mo = R3(Math.min(100, r.mo + 0.25 * (r.bl ? PRIEST.regen : 1)));
    // in een replay komt wie vlucht niet meer terug (de uitslag ligt vast)
    if (r.rq * FB.tick >= FB.rallyMs && r.mo >= FB.rally && !st.fate) { r.rq = 0; reform(st, nv, r, list); }
    r.m = m;
    return;
  }
  if (role(r.k) !== 'siege' && r.mo < routAt(st, r) && (!st.fate || fateMayRout(st, r))) { regRout(st, r, list, M); r.m = m; return; }
  if (r.mo < 100 && !list.some((u) => fought(st, u, 3000))) r.mo = R3(Math.min(100, r.mo + 0.15 * (r.bl ? PRIEST.regen : 1)));
  if (!st.ai[r.s] && !st.fate && underFire(st, nv, r, list, M, alive, byId)) { r.m = m; return; }
  if (r.st === 'move') {
    if (r.rp) { const po = r.po; r.rp = 0; regMove(st, nv, r, list, r.res ? r.rgx : r.gx, r.res ? r.rgy : r.gy, r.fx, r.fy, r.pace); r.po = po; return; }
    // vastgepind: veel soldaten in een gevecht van man tegen man → het regiment blijft staan en vecht
    // (niet als de speler ze hierheen stuurde: dan lopen ze door)
    if (role(r.k) !== 'siege' && !r.po) {
      let pinned = 0;
      for (const u of list) if (u.tg != null && fought(st, u, 1200)) pinned++;
      if (pinned * 5 >= m * 2) { reform(st, nv, r, list); return; }
    }
    if (advanceAnchor(st, r, list)) {
      r.st = 'hold';
      const po = r.po; r.po = 0; // aangekomen: het bevel is uitgevoerd
      if (r.res && r.s === 0 && st.walls.some((w) => w.hp > 0)) {
        // schutters slaan geen bres (pijlen op steen doen bijna niets, zoals bij chase en een stormloop): ze blijven staan
        // en schieten op wie op de muur staat. Voetvolk, ruiters en belegeringstuig beuken op de muur.
        const k = shooter(r.k) ? -1 : breachWall(st, nv, nearestTo(list, { x: r.x, y: r.y }), { x: r.rgx, y: r.rgy });
        if (k >= 0) { regWall(r, k, 0); r.po = po; } else r.res = 0;
      }
    }
  } else if (r.st === 'wall') {
    const w = st.walls[r.tw];
    if (!w || w.hp <= 0) {
      const po = r.po; const atr = r.atr;
      if (r.res && r.rgx != null) { regMove(st, nv, r, list, r.rgx, r.rgy, r.fx, r.fy, r.pace || regSpeed(st, r)); r.po = po; } else if (atr && (M.get(atr) || []).some((x) => x.hp > 0)) {
        // de bres is er: terug naar het doelwit dat de speler aanwees
        regAttack(r, { k: '', sq: atr }); r.po = 1;
      } else if (r.chg) regCharge(r);
      else reform(st, nv, r, list);
      return;
    }
    const c = centroid(list); r.x = R3(c.x); r.y = R3(c.y);
  } else if (r.st === 'attack' || r.st === 'charge') {
    regFight(st, nv, r, list, M, alive, byId);
  } else if (r.st === 'hold' && r.m !== m && !r.spread) {
    // gesneuvelden: de rijen sluiten (niet midden in een gevecht)
    if (!list.some((u) => fought(st, u))) reform(st, nv, r, list, { x: r.x, y: r.y });
    else return;
  }
  r.m = m;
}

// routes uitrekenen voor wie erop wacht (een paar per tik, om de beurt)
// wait = wie er bij het begin van deze tik op een route wachtte (enkel actUnit zet u.np)
function planPaths(st, nv, wait) {
  if (!wait.length) return;
  const need = wait.filter((u) => u.np && u.hp > 0);
  if (!need.length) return;
  const start = st.n % need.length;
  for (let k = 0; k < Math.min(FB.paths, need.length); k++) {
    const u = need[(start + k) % need.length];
    u.np = 0; u.pt = st.n;
    const gx = u.pgx; const gy = u.pgy;
    if (gx == null) continue;
    const r = findPath(st, nv, u.s, u.k, u.x, u.y, gx, gy);
    u.path = r ? r.pts : null; u.blk = !!(r && r.blk);
    u.pgx = null; u.pgy = null;
  }
}

// ---------- priesters ----------
// Welke regimenten staan bij een levende priester van hun kant (binnen PRIEST.aura tegels van hun midden)? r.bl = 1.
function blessTick(st, alive, M) {
  const pri = [[], []];
  if (st.regs.some((r) => isSup(r.k))) for (const u of alive) if (isSup(u.k)) pri[u.s].push(u);
  const A2 = PRIEST.aura * PRIEST.aura;
  for (const r of st.regs) {
    const list = M.get(r.id);
    if (!list || !pri[r.s].length) { if (r.bl) r.bl = 0; continue; }
    const c = centroid(list);
    const bl = pri[r.s].some((p) => SQ(p.x - c.x) + SQ(p.y - c.y) <= A2) ? 1 : 0;
    if (bl !== (r.bl || 0)) r.bl = bl;
  }
}

// Welke regimenten zijn bang? Binnen ELITE.aura tegels van een levende vijand met 'fear' (de olifant) en zonder zegen van
// een priester (zoals in battle.js: geloof neemt de angst weg). r.fear = hoeveel verdediging ze verliezen (de grootste angst).
function fearTick(st, alive, M) {
  const big = [[], []];
  if (st.regs.some((r) => K(r.k).fear)) for (const u of alive) if (K(u.k).fear) big[u.s].push(u);
  const A2 = ELITE.aura * ELITE.aura;
  for (const r of st.regs) {
    const foes = big[1 - r.s]; const list = M.get(r.id);
    let fr = 0;
    if (list && foes.length && !r.bl && role(r.k) !== 'siege') {
      const c = centroid(list);
      for (const e of foes) if (K(e.k).fear > fr && SQ(e.x - c.x) + SQ(e.y - c.y) <= A2) fr = K(e.k).fear;
    }
    if (fr !== (r.fear || 0)) { if (fr) r.fear = fr; else delete r.fear; }
  }
}

// Elite-upgrades die elke tik meespelen: kamelen die ruiters doen schrikken (na fearTick: r.fear, en r.fc = hoeveel schade ze nog doen), de
// schildburcht (r.sb) en de bogen van de onsterfelijken: wie niemand vlakbij heeft, schiet om de zoveel ms een pijl (u.vt, u.vx, u.vy: voor het beeld).
function upgradeTick(st, nv, alive, M, bt) {
  for (const s of [0, 1]) {
    const id = liveUpgrade(st, s); const x = id ? UPGRADES[id].fx : null; const k = id && UPGRADES[id].unit;
    const own = x && (x.scare || x.cover) ? alive.filter((u) => u.s === s && u.k === k && u.hp > 0) : [];
    for (const r of st.regs) {
      if (r.s === s && !(x && x.cover)) { if (r.sb) delete r.sb; continue; }
      if (r.s !== s && !(x && x.scare)) { if (r.fc) delete r.fc; continue; }
      const list = M.get(r.id); const c = list && centroid(list); const R = (r.s === s ? x.cover : x.scare).r;
      const near = !!c && own.some((u) => SQ(u.x - c.x) + SQ(u.y - c.y) <= R * R);
      if (r.s === s) { if (near) r.sb = x.cover.k; else delete r.sb; }
      else if (near && isCav(r.k) && !r.bl) { r.fc = x.scare.k; r.fear = Math.max(r.fear || 0, x.scare.fear); } else delete r.fc;
    }
    if (x && x.volley) volleyTick(st, nv, alive, s, k, x.volley, bt);
  }
}
function volleyTick(st, nv, alive, s, k, v, bt) {
  const R = v.r + (TK(st, s, 'yew') ? 1 : 0); // taxusboog
  for (const u of alive) {
    if (u.s !== s || u.k !== k || u.hp <= 0 || (st.n + u.id) % 2 || (u.vt && bt - u.vt < v.ms) || (u.at >= 0 && bt - u.at < 1600)) continue;
    const r = regOf(st, u);
    if (r && r.st === 'rout') continue;
    let e = null; let bd = R * R; let close = false;
    for (const o of alive) {
      if (o.s === s || o.hp <= 0 || !mobile(o)) continue;
      const d = SQ(o.x - u.x) + SQ(o.y - u.y);
      if (d < 1.2) { close = true; break; }
      if (d < bd) { bd = d; e = o; }
    }
    if (close || !e) continue;
    const re = regOf(st, e); const fe = fxOf(re);
    const shield = re && role(e.k) === 'inf' && (re.f === 'line' || re.f === 'block') && TK(st, e.s, 'shieldwall') ? TECH_LIVE.shield : 1;
    const home = st.hm ? (s ? FB.home : 1 / FB.home) * (st.gr ? st.gr[s] : 1) : 1;
    const d = v.dmg * (s ? st.md : st.ma) * (FIELD.armorK / (FIELD.armorK + ((K(e.k).def || {}).rng || 0))) * aliveN(u) * FB.pace * home
      * cover(st, nv, e) * (onWall(st, nv, u) ? FB.wallShot : 1) * (fe.missile || 1) * shield * soak(st, k, e, true);
    u.vt = bt; u.vx = e.x; u.vy = e.y;
    e.hp = R3(Math.max(0, e.hp - d));
    if (e.hp <= 0) e.died = bt;
  }
}

// De computer verdeelt de priesters over zijn regimenten: elk volgt er één (r.fo) en vecht zelf niet. Eerst het voetvolk (dat
// slaat het vaakst op de vlucht), dan de schutters, dan de ruiters (te snel om bij te houden), telkens de grootste eerst. Een
// priester blijft bij zijn regiment tot het verslagen is of vlucht. Hij staat FOLLOW tegels erachter: weg van de vijanden in de
// buurt, want enkel een priester die de slag overleeft, verzorgt daarna gewonden (tendWounded).
const FOLLOW = 3; const NEED = { inf: 0, rng: 1, cav: 2 };
function aiFollow(st, nv, sup, regs, M) {
  const go = sup.filter((r) => r.st !== 'rout' && r.st !== 'attack' && r.st !== 'charge');
  if (!go.length) return;
  const main = regs.filter((r) => !isSup(r.k) && role(r.k) !== 'siege' && r.st !== 'rout' && M.has(r.id))
    .sort((a, b) => NEED[role(a.k)] - NEED[role(b.k)] || M.get(b.id).length - M.get(a.id).length || a.id - b.id);
  if (!main.length) return;
  const n = new Map(main.map((r) => [r.id, 0]));
  const max = Math.ceil(go.length / main.length); // zoveel priesters hooguit bij één regiment
  const free = go.filter((r) => { const k = n.get(r.fo); if (k == null || k >= max) return true; n.set(r.fo, k + 1); return false; });
  for (const r of free) {
    let best = main[0];
    for (const m of main) if (n.get(m.id) < n.get(best.id)) best = m;
    r.fo = best.id; n.set(best.id, n.get(best.id) + 1);
  }
  const foes = st.units.filter((u) => u.s !== go[0].s && u.hp > 0 && mobile(u) && !(regOf(st, u) && regOf(st, u).st === 'rout'));
  for (const r of go) {
    const mr = st.regs[r.fo - 1]; const c = centroid(M.get(mr.id)); const list = M.get(r.id);
    let f = unitVec(mr.fx, mr.fy, { x: 0, y: 1 });
    const near = foes.filter((e) => SQ(e.x - c.x) + SQ(e.y - c.y) < 81);
    if (near.length) { const e = centroid(near); f = unitVec(e.x - c.x, e.y - c.y, f); }
    const gx = c.x - f.x * FOLLOW; const gy = c.y - f.y * FOLLOW;
    const goal = r.st === 'move' && r.gx != null ? { x: r.gx, y: r.gy } : centroid(list);
    if (SQ(goal.x - gx) + SQ(goal.y - gy) < 2) continue;
    regMove(st, nv, r, list, gx, gy, f.x, f.y, regSpeed(st, r));
  }
}

// ---------- de computer als bevelhebber ----------
function aiDefend(st, nv, alive, M) {
  const att = alive.filter((u) => u.s === 0);
  if (!att.length) return;
  const regs = st.regs.filter((r) => r.s === 1 && M.has(r.id) && r.st !== 'rout');
  const pc = cellOf(st, st.plaza.x, st.plaza.y);
  // de vijand kan tot op het plein (open stad of bres) en komt dichtbij: iedereen in de aanval
  const P = st.plaza; const R = st.kind === 'camp' ? 7 : st.kind === 'field' ? 9 : 8;
  const breach = att.some((a) => { const c = cellOf(st, a.x, a.y); return c >= 0 && nv.lab0[c] >= 0 && nv.lab0[c] === nv.lab0[pc]; })
    && att.some((a) => SQ(a.x - P.x) + SQ(a.y - P.y) <= R * R || (st.enc && inside(nv, cellOf(st, a.x, a.y))));
  const cx = att.reduce((a, u) => a + u.x, 0) / att.length; const cy = att.reduce((a, u) => a + u.y, 0) / att.length;
  // welk muurstuk wordt het hardst aangevallen?
  const hits = new Map();
  for (const a of st.regs) if (a.s === 0 && a.st === 'wall' && st.walls[a.tw] && st.walls[a.tw].hp > 0 && M.has(a.id)) hits.set(a.tw, (hits.get(a.tw) || 0) + M.get(a.id).length * (role(a.k) === 'siege' ? 3 : 1));
  let focus = -1; let fv = 0;
  for (const [k, v] of hits) if (v > fv || (v === fv && k < focus)) { fv = v; focus = k; }
  const inRange = (list) => list.some((u) => { const rr = SQ(reachOf(st, nv, u, null) + 0.5); return att.some((a) => SQ(a.x - u.x) + SQ(a.y - u.y) <= rr); });
  const toMove = [];
  aiFollow(st, nv, regs.filter((r) => isSup(r.k) && !r.spread), regs, M);
  for (const r of regs) {
    const list = M.get(r.id);
    if (r.spread || isSup(r.k)) continue; // schutters op de muur blijven staan; priesters volgen (aiFollow)
    const ranged = isRangedK(r.k);
    if (breach) {
      if (!ranged && r.st !== 'charge' && r.st !== 'attack') regCharge(r);
      else if (ranged && r.st === 'hold' && !inRange(list)) regCharge(r);
      continue;
    }
    if (!ranged && focus >= 0 && r.af !== focus && r.st !== 'move') toMove.push(r);
  }
  if (toMove.length) {
    const w = st.walls[focus]; const b = behind(st, nv, w);
    const f = unitVec(w.i + 0.5 - b.x, w.j + 0.5 - b.y, st.dir);
    const dd = formDims(toMove[0].f, M.get(toMove[0].id).length, toMove[0].wid).d / 2;
    const side = sideAt(st, nv, b.x, b.y);
    for (const p of groupPlan(toMove, M, b.x - f.x * dd, b.y - f.y * dd, f.x, f.y)) { regMove(st, nv, p.r, M.get(p.r.id), p.x, p.y, f.x, f.y, regSpeed(st, p.r), side); p.r.af = focus; }
  }
  if (focus >= 0) st.aiF = focus;
  // schutters op de muur zonder doelwit verhuizen naar de muur waar de vijand is
  if (st.enc && (st.n / FB.ai) % 3 === 0) {
    const idle = regs.filter((r) => r.spread && isRangedK(r.k) && climbs(r.k) && r.st === 'hold' && !inRange(M.get(r.id)));
    for (const r of idle.slice(0, 1)) {
      const list = M.get(r.id);
      const room = wallRoom(st, nv, 1, new Set([r.id]));
      const free = st.walls.filter((w) => w.hp > 0 && !w.g)
        .map((w) => ({ w, d: SQ(w.i + 0.5 - cx) + SQ(w.j + 0.5 - cy) }))
        .filter(({ w }) => (room.load.get(cellOf(st, w.i + 0.5, w.j + 0.5)) || 0) < FB.wallCap)
        .sort((a, b) => a.d - b.d || a.w.i - b.w.i || a.w.j - b.w.j);
      if (free.length && free[0].d < SQ(FB.ranged + 3.6)) {
        const w = free[0].w;
        spreadOnWall(st, nv, [r], M, cellOf(st, w.i + 0.5, w.j + 0.5), w.i + 0.5, w.j + 0.5, false);
        void list;
      }
    }
  }
}

function aiAttack(st, nv, alive, M) {
  const all = st.regs.filter((r) => r.s === 0 && M.has(r.id) && r.st !== 'rout');
  if (!all.length) return;
  aiFollow(st, nv, all.filter((r) => isSup(r.k)), all, M);
  const regs = all.filter((r) => !isSup(r.k));
  if (!regs.length) return;
  const pc = cellOf(st, st.plaza.x, st.plaza.y);
  const open = !st.walls.some((w) => w.hp > 0) || alive.some((a) => { if (a.s !== 0) return false; const c = cellOf(st, a.x, a.y); return c >= 0 && nv.lab0[c] >= 0 && nv.lab0[c] === nv.lab0[pc]; });
  if (open) {
    // staan er nog verdedigers (die niet vluchten)? Dan rijdt het belegeringstuig niet tussen hen door naar het plein:
    // het kan zelf geen soldaten slaan en lokte zo enkel de verdedigers weg van de bres (een lokaas dat niets kost).
    const foes = alive.some((u) => u.s === 1 && mobile(u) && u.hp > 0 && !(regOf(st, u) && regOf(st, u).st === 'rout'));
    for (const r of regs) {
      if (role(r.k) !== 'siege') { if (r.st === 'hold' || r.st === 'wall') regCharge(r); continue; }
      // belegeringstuig zonder muren: de torens slopen, en pas als er niemand meer verdedigt naar het plein
      if (r.st !== 'hold' && !(r.st === 'wall' && st.walls[r.tw] && st.walls[r.tw].hp > 0)) continue;
      const list = M.get(r.id); const c = centroid(list);
      let tw = null; let td = Infinity;
      for (const u of alive) if (u.k === 'tower' && u.hp > 0 && !u.tc) { const d = SQ(u.x - c.x) + SQ(u.y - c.y); if (d < td) { td = d; tw = u; } }
      if (tw) regAttack(r, tw);
      else if (foes) continue; // blijft bij de muur (rammen beuken verder, wie wacht, blijft staan)
      else if (SQ(c.x - st.plaza.x) + SQ(c.y - st.plaza.y) > 4) { const f = unitVec(st.plaza.x - c.x, st.plaza.y - c.y, { x: r.fx, y: r.fy }); regMove(st, nv, r, list, st.plaza.x, st.plaza.y, f.x, f.y, regSpeed(st, r)); }
    }
    return;
  }
  // muren dicht: rammen op de poort, voetvolk ervoor in slagorde (of zelf op de muur beuken), schutters schieten
  const siege = regs.filter((r) => role(r.k) === 'siege');
  let focus = -1;
  for (const r of siege) {
    if (r.st === 'wall' && st.walls[r.tw] && st.walls[r.tw].hp > 0) { if (focus < 0) focus = r.tw; continue; }
    const k = breachWall(st, nv, M.get(r.id)[0], st.plaza);
    if (k >= 0) { regWall(r, k, 1); if (focus < 0) focus = k; }
  }
  // een uitval van de verdediger (buiten de muren, bij het belegeringstuig): wie wacht, valt hen aan
  const sally = focus >= 0 ? sallyReg(st, nv, regs, M, st.walls[focus]) : 0;
  const escort = [];
  for (const r of regs) {
    const ro = role(r.k);
    if (ro === 'siege' || r.st === 'move' || r.st === 'attack' || (r.st === 'wall' && st.walls[r.tw] && st.walls[r.tw].hp > 0)) continue;
    if (ro === 'rng') { if (r.st !== 'charge') regCharge(r); continue; }
    if (r.st === 'charge') continue;
    if (sally) { regAttack(r, { k: '', sq: sally }); r.esc = -1; continue; } // daarna terug naar de wachtplaats
    // voetvolk en ruiters wachten samen op de bres (ruiters op de flanken), buiten bereik van de muur
    if (focus >= 0) { if (r.esc !== focus) escort.push(r); continue; }
    if (ro === 'cav' && siege.length) continue; // ruiters wachten op een bres
    const k = breachWall(st, nv, M.get(r.id)[0], st.plaza);
    if (k >= 0) regWall(r, k, 1);
  }
  if (escort.length) {
    const w = st.walls[focus];
    const guns = siege.filter((r) => farGun(st, r.s, r.k) && r.tw === focus);
    const art = guns.length && !siege.some((r) => !farGun(st, r.s, r.k) && r.tw === focus);
    const f = { x: -st.dir.x, y: -st.dir.y };
    const plan = (off) => groupPlan(escort, M, w.i + 0.5 + st.dir.x * off, w.j + 0.5 + st.dir.y * off, f.x, f.y);
    const off = art ? Math.min(...guns.map((r) => farGun(st, r.s, r.k).keep)) - 0.6 : standoff(st, nv, alive, escort, M, plan);
    for (const p of plan(off)) { regMove(st, nv, p.r, M.get(p.r.id), p.x, p.y, f.x, f.y, regSpeed(st, p.r), nv.ins ? false : null); p.r.esc = focus; }
  }
}

// Waar wacht het voetvolk van de aanvaller op de bres? Zo dicht mogelijk bij het muurstuk (minstens 3 tegels ervoor),
// maar buiten bereik van de schutters en torens van de verdediger: wie daar stilstaat, wordt enkel neergeschoten.
function standoff(st, nv, alive, escort, M, plan) {
  const sh = alive.filter((u) => u.s === 1 && u.hp > 0 && isRangedK(u.k));
  if (!sh.length) return 3;
  const safe = (off) => plan(off).every((p) => {
    const list = M.get(p.r.id) || [];
    const d = formDims(p.r.f, list.length, p.r.wid);
    // de voorste hoeken en het midden van de voorste rij
    const fx = -st.dir.x; const fy = -st.dir.y; const a = d.d / 2;
    return [-d.w / 2, 0, d.w / 2].every((b) => {
      const x = p.x + fx * a - fy * b; const y = p.y + fy * a + fx * b;
      return !sh.some((u) => SQ(u.x - x) + SQ(u.y - y) <= SQ(reachOf(st, nv, u, null) + 0.8));
    });
  });
  for (let off = 3; off < 10; off += 0.5) if (safe(off)) return off;
  return 10;
}

// Een uitval: een regiment van de verdediger dat buiten de muren staat (zijn midden ligt waar de aanvaller bij kan), niet
// verder dan 9 tegels van het muurstuk waar het belegeringstuig op beukt. Geeft het dichtstbijzijnde (id) of 0.
function sallyReg(st, nv, regs, M, w) {
  if (!w) return 0;
  const ref = regs.find((r) => role(r.k) === 'siege') || regs[0];
  const rl = M.get(ref.id);
  const rc = rl && rl.length ? cellOf(st, rl[0].x, rl[0].y) : -1;
  const la = rc >= 0 ? nv.lab0[rc] : -1;
  if (la < 0) return 0;
  const wx = w.i + 0.5; const wy = w.j + 0.5;
  let best = 0; let bd = 81;
  for (const o of st.regs) {
    if (o.s !== 1 || o.st === 'rout' || !M.has(o.id) || isSup(o.k)) continue;
    const c = centroid(M.get(o.id));
    const cc = cellOf(st, c.x, c.y);
    if (cc < 0 || nv.lab0[cc] !== la) continue;
    const d = SQ(c.x - wx) + SQ(c.y - wy);
    if (d < bd) { bd = d; best = o.id; }
  }
  return best;
}

// ---------- een tik ----------
// Wie leeft er nog: alive (met alive.foes[kant] = zijn vijanden), op nummer (byId), per regiment (M, zoals membersMap) en de torens. Sneuvelde
// er niemand en veranderde er geen regiment sinds de vorige tik, dan is dat allemaal nog hetzelfde. wait = wie op een route wacht (planPaths).
const ROLL = new WeakMap();
function roll(st, wait) {
  let r = ROLL.get(st);
  if (r && r.regs === st.regs.length && r.all === st.units.length) {
    let same = true;
    for (const u of r.alive) { if (u.hp <= 0) { same = false; break; } if (u.np) wait.push(u); }
    if (same) return r;
    wait.length = 0;
  }
  const alive = []; const byId = new Map(); const M = new Map(); const towers = []; const foes = [[], []];
  for (const u of st.units) {
    if (u.k === 'tower') towers.push(u);
    if (u.hp <= 0) continue;
    alive.push(u); foes[1 - u.s].push(u); byId.set(u.id, u);
    if (u.np) wait.push(u);
    if (u.sq) { const l = M.get(u.sq); if (l) l.push(u); else M.set(u.sq, [u]); }
  }
  alive.foes = foes;
  r = { alive, byId, M, towers, regs: st.regs.length, all: st.units.length };
  ROLL.set(st, r);
  return r;
}
// Ossenspan: het eerste schot van de bombarde valt vroeger (de klok van u.cd loopt pas vanaf het begin van de slag)
function preload(st) {
  for (const u of st.units) { const x = UP(st, u.s, u.k); if (x && x.load) u.cd = Math.min(u.cd, x.load + 400 + ((u.id * 137) % 700)); }
}
function step(st) {
  const bt = st.n * FB.tick;
  // bevelen die voor deze tik klaarstaan
  while (st.q.length && st.q[0].n <= st.n) {
    const q = st.q.shift();
    giveOrder(st, q.s, q.ids, q.o);
  }
  if (st.over != null) return;
  if (st.phase === 'deploy') {
    st.n++; st.t = st.t0 + st.n * FB.tick;
    if (st.wait) st.dw = (st.dw || 0) + 1; // wachten op een speler: de opstelling begint pas als iedereen er is
    else if ((st.ready[0] && st.ready[1]) || (st.n - (st.dw || 0)) * FB.tick >= FB.deployMs) { st.phase = 'battle'; st.ph1 = st.n; preload(st); }
    return;
  }
  let nv = nav(st);
  // wie leeft er nog (alive.foes[kant] = zijn vijanden), op nummer en per regiment (zoals membersMap): in één keer
  const wait = []; const { alive, byId, M, towers } = roll(st, wait);
  if (st.fate) fateTick(st, nv, M);
  if (st.ai[1] && (st.n - st.ph1) % FB.ai === 0) aiDefend(st, nv, alive, M);
  if (st.ai[0] && (st.n - st.ph1) % FB.ai === 5) aiAttack(st, nv, alive, M);
  blessTick(st, alive, M);
  fearTick(st, alive, M);
  if (st.el && (st.el[0] || st.el[1])) upgradeTick(st, nv, alive, M, bt);
  regenTick(st, alive);
  if (st.hm && (st.n - st.ph1) % 10 === 0) gritTick(st);
  for (const r of st.regs) {
    const list = M.get(r.id);
    if (!list) continue;
    regTick(st, nv, r, list, M, alive, byId);
    if (st.nv !== nv.nv) nv = nav(st);
  }
  planPaths(st, nv, wait);
  if (TK(st, 1, 'pitch') && (st.n - st.ph1) % 20 === 10) pourPitch(st, alive, bt);
  for (const u of alive) {
    if (u.hp <= 0) continue;
    actUnit(st, nv, u, alive, byId, bt, regOf(st, u), M);
    if (st.nv !== nv.nv) nv = nav(st);
  }
  // een gesloopte toren wordt puin waar je over kan: het raster is veranderd (zie nav), wie op weg is, zoekt opnieuw
  let ruins = 0; for (const u of towers) if (u.hp <= 0) ruins++;
  if (ruins !== (st.tr || 0)) {
    st.tr = ruins; st.nv++; nv = nav(st);
    for (const r of st.regs) if (r.st === 'move' && r.gx != null) r.rp = 1;
  }
  separate(st, nv, alive);
  st.n++;
  st.t = st.t0 + st.n * FB.tick;
  judge(st, nv);
}

// kokende pek: om de 2 s krijgt wie (van de aanvaller) tegen een poort staat, schade. g.pt = tijdstip (voor de browser)
function pourPitch(st, alive, bt) {
  for (const g of st.walls) {
    if (!g.g || g.hp <= 0) continue;
    const gx = g.i + 0.5; const gy = g.j + 0.5;
    let any = false;
    for (const u of alive) {
      if (u.s !== 0 || u.hp <= 0 || !mobile(u) || SQ(u.x - gx) + SQ(u.y - gy) > 2.89) continue;
      u.hp = R3(Math.max(0, u.hp - (st.fate ? fateDmg(st, 1, u, 4 * aliveN(u)) : 4 * aliveN(u))));
      if (u.hp <= 0) u.died = bt;
      any = true;
    }
    if (any) g.pt = bt;
  }
}

// een beetje uit elkaar gaan zodat ze niet op één hoop staan
// (van links naar rechts, bij gelijke x op nummer. De volgorde van de vorige tik klopt bijna nog: invoegen kost dan veel minder dan sorteren)
const ROW = new WeakMap();
function separate(st, nv, alive) {
  const last = ROW.get(st); const mob = []; const all = st.units.length;
  if (last && last.all === all) {
    for (const u of last.mob) {
      if (u.hp <= 0) continue;
      let i = mob.length;
      while (i > 0 && (mob[i - 1].x > u.x || (mob[i - 1].x === u.x && mob[i - 1].id > u.id))) { mob[i] = mob[i - 1]; i--; }
      mob[i] = u;
    }
  } else {
    for (const u of alive) if (u.hp > 0 && mobile(u)) mob.push(u);
    mob.sort((a, b) => a.x - b.x || a.id - b.id);
  }
  ROW.set(st, { mob, all });
  const n = mob.length;
  for (let i = 0; i < n; i++) {
    const a = mob[i];
    for (let j = i + 1; j < n; j++) {
      const b = mob[j];
      const dx = b.x - a.x;
      if (dx > 0.42) break;
      const dy = b.y - a.y;
      if (dy > 0.43 || dy < -0.43) continue; // (in een formatie staan er veel achter elkaar op dezelfde x)
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.1764 || d2 === 0) continue;
      const d = Math.sqrt(d2); const push = (0.42 - d) * 0.16;
      const ox = (dx / d) * push; const oy = (dy / d) * push;
      // wie aan het vechten is, laat zich nauwelijks wegduwen (rustiger linies)
      const fa = fought(st, a) ? 0.3 : 1; const fb = fought(st, b) ? 0.3 : 1;
      shove(st, nv, a, -ox * fa, -oy * fa); shove(st, nv, b, ox * fb, oy * fb);
    }
  }
}

function shove(st, nv, u, ox, oy) {
  const nx = R3(u.x + ox); const ny = R3(u.y + oy); // eerst afronden (zie tryMove)
  const b = cellOf(st, nx, ny);
  if (b < 0) return;
  if (Math.floor(nx) !== Math.floor(u.x) || Math.floor(ny) !== Math.floor(u.y)) {
    const a = cellOf(st, u.x, u.y);
    if (a < 0 || !canStep(nv, u.s, u.k, a, b)) return;
    const p = u.s ? nv.p1 : nv.p0;
    if (p[a] === 3 && p[b] !== 3) return; // niet van de muur duwen
    if (p[b] === 3 && p[a] !== 3) return; // en ook niet erop
  }
  u.x = nx; u.y = ny;
}

// wie wint? plein veroverd, alle verdedigers weg, of de aanvaller is verslagen / de tijd is om
function judge(st, nv) {
  let att = 0; let def = 0; let towers = 0; let attNear = 0; let defNear = 0;
  const P = st.plaza;
  let attFled = 0; let defFled = 0;
  for (const u of st.units) {
    if (u.hp <= 0) continue;
    const fled = u.sq && st.regs[u.sq - 1] && st.regs[u.sq - 1].st === 'rout';
    if (u.s === 0) { att++; if (fled) attFled++; else if (SQ(u.x - P.x) + SQ(u.y - P.y) <= SQ(FB.capR)) attNear++; }
    else if (mobile(u)) { def++; if (fled) defFled++; else if (SQ(u.x - P.x) + SQ(u.y - P.y) <= SQ(FB.capR + 1.5)) defNear++; } else towers++;
  }
  void nv;
  if (st.fate && !st.fate.tr) { judgeFate(st, att, attFled, attNear, def, defFled, towers); return; }
  if (attNear && !defNear && !st.even) st.cap += FB.tick; else st.cap = Math.max(0, st.cap - FB.tick);
  // een leger dat helemaal op de vlucht slaat, heeft verloren (zoals in Rome: Total War). Is het leger van de verdediger
  // verslagen (of op de vlucht), dan wint de aanvaller meteen: torens of gebouwen slopen hoeft niet. Had de verdediger
  // geen leger (enkel muren en torens), dan moet de aanvaller tot op het plein geraken.
  if (!att || attFled === att) st.over = 1;
  else if ((!def || defFled === def) && (st.d0 !== 0 || !towers || attNear)) st.over = 0;
  else if (st.cap >= FB.capMs) st.over = 0;
  else if ((st.n - st.ph1) * FB.tick >= FB.maxMs) st.over = st.even === 1 && sideValue(st, 0) > sideValue(st, 1) ? 0 : 1;
}
// wat een kant nog waard is (kosten van wie nog leeft)
export function sideValue(st, side) {
  let v = 0;
  for (const u of st.units) if (u.s === side && u.hp > 0 && u.k !== 'tower' && UNITS[u.k]) v += costValue(UNITS[u.k].cost || {}) * aliveN(u);
  return v;
}

// replay: enkel de echte winnaar kan winnen, en pas als beide kanten precies zoveel verloren als in het rapport (wie vlucht,
// wordt eerst nog neergehaald: zie fateTick). Een klein restje van de winnaar bezwijkt na de slag aan zijn wonden (fateWounds).
function judgeFate(st, att, attFled, attNear, def, defFled, towers) {
  const f = st.fate; const W = f.win;
  const done = !fateOwes(f, 1 - W) && (!fateOwes(f, W) || fateWounds(f));
  if (W === 0) {
    if (done && (!att || ((!def || defFled === def) && (st.d0 !== 0 || !towers || attNear)))) st.over = 0;
  } else if (done && (!att || attFled === att || (!def && !towers))) st.over = 1;
  if (st.over == null && (st.n - st.ph1) * FB.tick >= FATE.end) { f.settled = fateSettle(st); st.over = W; }
  else if (st.over != null && fateOwes(f, W)) f.wounds = fateSettle(st);
}

// Hoeveel tikken speelt de server in dit verzoek? Een pas gestarte server is de eerste tikken veel trager (de code is er nog niet vertaald):
// 6 tikken kosten hem dan 8-14 ms, warm 1-3 ms. Daarom neemt hij de eerste peilingen kleinere happen (ramp) en haalt hij dat daarna rustig in
// (steady; een peiling heeft er 4 nodig), zodat geen enkel verzoek over de CPU-limiet (±10 ms) gaat. Dat verandert niets aan de slag: de browser
// rekent zelf verder, en een bevel gaat in op de tik waarop de speler het gaf. Loopt de server meer dan 'far' tikken achter (elke peiling bij een
// andere, koude server, of een tijd keek er niemand), dan maakt hij grotere stappen (maxTicksPerCall).
export const WARMUP = { ramp: [2, 3, 4], steady: 7, far: 20, spar: 15, n: 0 };
export function serverTicks(st, t) {
  const max = Math.floor((t - st.t) / FB.tick) > WARMUP.far ? FB.maxTicksPerCall : WARMUP.ramp[WARMUP.n] ?? WARMUP.steady;
  if (st.phase === 'battle' && st.over == null) WARMUP.n++; // (de opstelling warmt hem niet op)
  return max;
}

// Opwarmen tijdens de opstelling (een peiling heeft dan bijna niets te doen): de server speelt op een kopie van deze slag, met de computer aan
// beide kanten, telkens één tik. Zo is de code al vertaald en zijn de stukken van het slagveld al berekend (navBase) als het echt begint: de
// eerste tik van een stormloop kostte anders 10-14 ms. De kopie wordt nooit bewaard of getoond, de slag zelf blijft onaangeroerd.
let SPAR = null;
export function warmUp(st) {
  if (st.phase !== 'deploy' || WARMUP.n >= WARMUP.spar) { SPAR = null; return; }
  if (SPAR && SPAR.over == null) { step(SPAR); WARMUP.n++; return; }
  SPAR = structuredClone({ ...st, meta: null, q: [], ai: [true, true], wait: undefined, phase: 'battle', ph1: st.n });
  void nav(SPAR).lab0;
}

// speel de slag af tot tijdstip t (hooguit maxTicks tikken); geeft het aantal gespeelde tikken terug
// maxTicks telt enkel de tikken van de slag zelf: een tik van de opstelling kost bijna niets (zo loopt de server niet achter
// als er een tijd niemand keek terwijl de slag op een speler wachtte)
export function stepTo(st, t, maxTicks = Infinity) {
  let k = 0;
  while (st.over == null && st.t + FB.tick <= t && k < maxTicks) {
    const dep = st.phase === 'deploy' && !st.q.length;
    step(st);
    if (!dep) k++;
  }
  return k;
}

// Overlevenden per kant (en per groep bij de verdediger). Gewonden tellen naar hun levens mee.
// Muren: wallsDown = de tegels die kapot gingen (tegelnummers in de stad), wallWorth = hoeveel muurstukken de aanvaller in
// totaal kapotsloeg (gedeeltelijke schade telt naar verhouding mee), voor de levens van de muur (fieldResult in game.js).
export function battleOutcome(st) {
  const attLeft = {}; const defLeft = {};
  const towersLost = []; let wallsBroken = 0; const wallsDown = []; let wallWorth = 0;
  const pools = new Map();
  for (const w of st.walls || []) {
    if (w.hp <= 0) { wallsBroken++; wallsDown.push(tileIndex(w.i, w.j)); }
    if (w.hp0 > 0) wallWorth += Math.min(1, Math.max(0, (w.hp0 - Math.max(0, w.hp)) / w.hp0));
  }
  for (const u of st.units) {
    if (u.k === 'tower') { if (u.hp <= 0) towersLost.push(u.b); continue; }
    const key = `${u.s}|${u.s ? u.g : ''}|${u.k}`;
    const p = pools.get(key) || { s: u.s, g: u.g, k: u.k, hp: 0, hp0: u.hp0, up: 0, n0: 0 };
    p.hp += Math.max(0, u.hp);
    p.up += aliveN(u);
    p.n0 += u.n || 1;
    pools.set(key, p);
  }
  for (const p of pools.values()) {
    let n = p.up ? Math.min(p.up, Math.max(1, Math.round(p.hp / p.hp0))) : 0;
    // taai (hopliet, onsterfelijke): een deel van de gesneuvelden was enkel gewond (zoals in battle.js). Niet in een replay:
    // daar ligt vast hoeveel er sneuvelen, en dat telt de taaiheid al mee.
    const tough = (UP(st, p.s, p.k) || {}).tough || K(p.k).tough;
    if (tough && !st.fate && n < p.n0) n += Math.round((p.n0 - n) * tough);
    if (p.s === 0) attLeft[p.k] = (attLeft[p.k] || 0) + n;
    else { const g = defLeft[p.g] || (defLeft[p.g] = {}); g[p.k] = (g[p.k] || 0) + n; }
  }
  return { attWins: st.over === 0, attLeft, defLeft, towersLost, wallsBroken, wallsDown, wallWorth: R3(wallWorth), walled: (st.walls || []).length > 0, retreat: !!st.retreat, dretreat: !!st.dretreat };
}

export const battleTime = (st) => (st.ph1 == null ? 0 : (st.n - st.ph1) * FB.tick);
export const deployLeft = (st) => Math.max(0, FB.deployMs - (st.n - (st.dw || 0)) * FB.tick);
export { inside as cellInside, standable, onWall };

// enkel voor de tests
export const _t = { upgradesForAll: (v) => { elAll = !!v; }, hit: (st, u, e) => hit(st, nav(st), u, e, st.n * FB.tick), damage: (st, u, e) => damage(st, nav(st), u, e), reach: (st, u, e) => reachOf(st, nav(st), u, e), fear: (st) => fearTick(st, st.units.filter((u) => u.hp > 0), membersMap(st)), nearestLab };
