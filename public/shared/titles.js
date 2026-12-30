// Titels die een speler verdient en over de seizoenen heen houdt (accounts.titles). Hij kiest er één, die iedereen bij zijn naam ziet:
// 'Mohammed - de Onvermoeibare'. Gedeeld door server en browser.
//
// Drie soorten:
//   - uit een slag: battleTitles(rapport) kijkt naar het rapport van een gevecht (functions/lib/titles.js deelt ze uit)
//   - onderweg: stateTitles(...) kijkt bij elke peiling naar de stad en de tellers (stat + goal: ook te zien hoe ver je bent)
//   - bij het einde van een seizoen: SEASON_TITLES, de eerste plaats per statistiek, en seasonLegends (functions/lib/season.js)
// Legendarische titels (legend: true, groep 'legend') zijn heel moeilijk en overal goud: in het venster, achter een naam en op de kaart.
// Titels van een volk (civ, CIV_TITLES): vier per volk, enkel te verdienen terwijl je dat volk speelt. Elk volk komt maar één keer voor
// (vaste clans), dus niemand anders kan ze dat seizoen halen. Ze hangen nooit af van een ander volk: een rivaal kan in je eigen clan zitten.
// stateTitles loopt bij elke peiling op de server: houd de tests hier gratis (enkel tellers en niveaus, zie context.md §7 punt 202).
// Een nieuwe titel: een sleutel die nooit meer verandert (ze staat in de database), enkel letters en _.
import { UNITS, BUILDINGS, CIVS, CIV_IDS, beastOf, LAND, FISH, TECHS, MAX_AGE, unitValue, withoutNobles } from './rules.js';
import { age, bLevel, capacity, wallEnclosed, unitsPop } from './sim.js';
import { exDecode, T_W } from './territory.js';

// In een versnelde testwereld verdien je niets: titels blijven voor altijd op je account staan.
export const TITLE_SPEED = 10;
export const titlesOn = (world) => !!world && world.speed <= TITLE_SPEED;

export const TITLE_RULES = {
  flawlessKills: 5, fodder: 10, giant: 1.5, giantFoes: 20, holdFoes: 20, loot: 10000, wall: 4, close: 0.95,
  soldiers: 200, seen: 0.95, fullAge: 3, seasons: 3,
  // legendarisch (nagerekend op 29/12: haalbaar, maar enkel met een groot leger en een heel goed plan)
  L: { flawless: 25, hold: 50, giant: 3, giantFoes: 50, loot: 40000, attacks: 10, held: 8, firsts: 8, wins: 3, titles: 35 },
  civ: { hunt: 25, army: 60, battle: 30, share: 0.5, wonder: 3 }, // per volk: wild, elite (bevolking), elite in een gewonnen slag, wereldwonder
};
const TR = TITLE_RULES;
const nf = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');

export const TITLE_GROUPS = { legend: 'Legendarisch', civ: 'Per volk', fight: 'Op het slagveld', power: 'Macht en eer', shame: 'Met schade en schande', build: 'Je rijk', season: 'Einde van het seizoen' };

const HOUR = 3600000;
export const TITLES = {
  // ---------- legendarisch ----------
  onsterfelijke: { g: 'legend', legend: true, icon: 'star', name: 'De Onsterfelijke', desc: `Win een aanval op een andere speler zonder één soldaat te verliezen, tegen minstens ${TR.L.flawless} verdedigers.` },
  onbreekbare: { g: 'legend', legend: true, icon: 'shield', name: 'De Onbreekbare', desc: `Sla een aanval van minstens ${TR.L.hold} soldaten op je stad af zonder zelf iemand te verliezen.` },
  godendoder: { g: 'legend', legend: true, icon: 'swords', name: 'De Godendoder', desc: `Win een slag tegen een andere speler met een leger dat minstens ${TR.L.giant} keer zoveel waard is als dat van jou (${TR.L.giantFoes} soldaten of meer).` },
  meesterdief: { g: 'legend', legend: true, icon: 'cart', name: 'De Koning der Dieven', desc: `Steel ${nf(TR.L.loot)} grondstoffen of meer in één aanval op een andere speler.` },
  keizer: { g: 'legend', legend: true, icon: 'crown', name: 'De Keizer', stat: 'vassals', goal: 10, desc: 'Maak 10 keer een stad je vazal, over alle seizoenen samen.' },
  maarschalk: { g: 'legend', legend: true, icon: 'flag', name: 'De Grootmaarschalk', stat: 'cmdWon', goal: 50, desc: 'Win 50 slagen tegen andere spelers of om de heuvelstad die je zelf bestuurde.' },
  doodsengel: { g: 'legend', legend: true, icon: 'cross', name: 'De Doodsengel', stat: 'killed', goal: 25000, desc: 'Versla in totaal 25.000 vijandelijke soldaten en rovers.' },
  relikwieheer: { g: 'legend', legend: true, icon: 'relic', name: 'De Heer der Relikwieën', stat: 'relics', goal: 5, desc: 'Steel in totaal 5 relikwieën uit monumenten van andere spelers.' },
  eeuwigebouwer: { g: 'legend', legend: true, icon: 'castle', name: 'De Bouwer van de Eeuwigheid', desc: 'Breng je monument, je kathedraal en je muur naar het hoogste niveau.' },
  onoverwinnelijke: { g: 'legend', legend: true, icon: 'trophy', name: 'De Onoverwinnelijke', desc: `Sluit een seizoen af met minstens ${TR.L.attacks} aanvallen op steden of de heuvelstad, en win ze allemaal.` },
  onaantastbare: { g: 'legend', legend: true, icon: 'shield', name: 'De Onaantastbare', desc: `Krijg in één seizoen minstens ${TR.L.held} aanvallen op je stad en sla ze allemaal af.` },
  allesheerser: { g: 'legend', legend: true, icon: 'crown', name: 'De Allesheerser', desc: `Sta bij de afsluiting van een seizoen op minstens ${TR.L.firsts} eerste plaatsen tegelijk.` },
  dynastie: { g: 'legend', legend: true, icon: 'trophy', name: 'De Stichter van een Dynastie', desc: `Win ${TR.L.wins} seizoenen met je clan.` },
  legende: { g: 'legend', legend: true, icon: 'medal', name: 'De Levende Legende', desc: `Verdien ${TR.L.titles} andere titels.` },
  // ---------- op het slagveld ----------
  ongeschonden: { g: 'fight', icon: 'star', name: 'De Ongeschondene', desc: `Win een aanval op een andere speler zonder één soldaat te verliezen, en versla er minstens ${TR.flawlessKills}.` },
  reuzendoder: { g: 'fight', icon: 'swords', name: 'De Reuzendoder', desc: `Win een slag tegen een andere speler met een leger dat minstens anderhalve keer zoveel waard is als dat van jou (${TR.giantFoes} soldaten of meer).` },
  onneembaar: { g: 'fight', icon: 'shield', name: 'De Onneembare', desc: `Sla een aanval van minstens ${TR.holdFoes} soldaten op je stad af zonder zelf iemand te verliezen.` },
  strateeg: { g: 'fight', icon: 'flag', name: 'De Strateeg', desc: 'Win een slag die je zelf bestuurt en die je in de automatische berekening verloren had.' },
  onderschepper: { g: 'fight', icon: 'target', name: 'De Onderschepper', desc: 'Ga een vijandelijk leger tegemoet en versla het in het open veld.' },
  bondgenoot: { g: 'fight', icon: 'team', name: 'De Trouwe Bondgenoot', desc: 'Je versterking helpt een aanval op de stad van een clanlid afslaan.' },
  muurbreker: { g: 'fight', icon: 'hammer', name: 'De Muurbreker', desc: `Leg in één aanval minstens ${TR.wall} muurstukken van een andere speler in puin.` },
  veldheer: { g: 'fight', icon: 'flag', name: 'De Veldheer', stat: 'cmdWon', goal: 5, desc: 'Win 5 slagen tegen andere spelers of om de heuvelstad die je zelf bestuurde.' },
  stedendwinger: { g: 'fight', icon: 'castle', name: 'De Stedendwinger', stat: 'attWon', goal: 10, desc: 'Win 10 aanvallen op steden of de heuvelstad.' },
  bolwerk: { g: 'fight', icon: 'shield', name: 'Het Bolwerk', stat: 'held', goal: 10, desc: 'Sla 10 aanvallen op je stad af.' },
  beul: { g: 'fight', icon: 'swords', name: 'De Beul', stat: 'killed', goal: 2500, desc: 'Versla in totaal 2.500 vijandelijke soldaten en rovers.' },
  roversschrik: { g: 'fight', icon: 'tent', name: 'De Roversschrik', stat: 'camps', goal: 25, desc: 'Versla 25 roverskampen.' },
  valleischrik: { g: 'fight', icon: 'tent', name: 'De Schrik van de Vallei', stat: 'camps', goal: 100, desc: 'Versla 100 roverskampen.' },
  // ---------- macht en eer ----------
  onruststoker: { g: 'power', icon: 'crown', name: 'De Onruststoker', desc: 'Breng de trouw van een andere speler onder de 100 met een edelman.' },
  leenheer: { g: 'power', icon: 'crown', name: 'De Leenheer', desc: 'Maak een andere speler je vazal.' },
  overheerser: { g: 'power', icon: 'crown', name: 'De Overheerser', stat: 'vassals', goal: 2, desc: 'Maak 2 keer of vaker een stad je vazal.' },
  bevrijder: { g: 'power', icon: 'dove', name: 'De Bevrijder', desc: 'Bevrijd een clanlid dat vazal is door zijn heer te verslaan.' },
  heuvelkoning: { g: 'power', icon: 'crown', name: 'De Heuvelkoning', desc: 'Verover de heuvelstad en word er koning.' },
  heiligschenner: { g: 'power', icon: 'relic', name: 'De Heiligschenner', desc: 'Steel een relikwie uit het monument van een andere speler.' },
  graaier: { g: 'power', icon: 'cart', name: 'De Graaier', desc: `Steel ${nf(TR.loot)} grondstoffen of meer in één aanval op een andere speler.` },
  gever: { g: 'power', icon: 'cart', name: 'De Gulle Gever', stat: 'gifts', goal: 30000, desc: 'Stuur in totaal 30.000 grondstoffen met karavanen naar andere spelers.' },
  spion: { g: 'power', icon: 'eye', name: 'De Meesterspion', stat: 'spied', goal: 10, desc: 'Laat je verkenners 10 keer een stad van een andere speler bespioneren.' },
  // ---------- met schade en schande ----------
  kanonnenvoer: { g: 'shame', icon: 'cross', name: 'Het Kanonnenvoer', desc: `Verlies een heel leger (${TR.fodder} soldaten of meer) zonder één vijand te doden.` },
  geknechte: { g: 'shame', icon: 'crown', name: 'De Geknechte', desc: 'Word de vazal van een andere speler.' },
  geplukt: { g: 'shame', icon: 'door', name: 'De Geplukte Kip', desc: `Verlies ${nf(TR.loot)} grondstoffen of meer in één plundering.` },
  pechvogel: { g: 'shame', icon: 'scales', name: 'De Pechvogel', desc: 'Verlies een automatische slag tegen een andere speler die bijna gelijk op ging (minder dan 5% verschil).' },
  haas: { g: 'shame', icon: 'back', name: 'De Haas', desc: 'Blaas de aftocht in een live slag tegen een andere speler.' },
  offeraar: { g: 'shame', icon: 'cross', name: 'De Offeraar', stat: 'lost', goal: 2000, desc: 'Verlies in totaal 2.000 eigen soldaten.' },
  // ---------- je rijk ----------
  kroondrager: { g: 'build', icon: 'crown', name: 'De Kroondrager', desc: 'Bereik het laatste tijdperk, dat van de Kroon.' },
  wonderbouwer: { g: 'build', icon: 'castle', name: 'De Wonderbouwer', desc: 'Bouw een monument.' },
  vestingbouwer: { g: 'build', icon: 'castle', name: 'De Vestingbouwer', desc: 'Omring je stad volledig met een muur van niveau 5.' },
  geleerde: { g: 'build', icon: 'book', name: 'De Geleerde', desc: `Voltooi alle ${Object.keys(TECHS).length} onderzoeken van de Academie.` },
  grootgrondbezitter: { g: 'build', icon: 'map', name: 'De Grootgrondbezitter', desc: `Koop alle ${LAND.max} loten grond bij.` },
  admiraal: { g: 'build', icon: 'fish', name: 'De Admiraal', desc: `Laat ${Math.max(...FISH.boats)} vissersbootjes uitvaren.` },
  generaal: { g: 'build', icon: 'swords', name: 'De Generaal', desc: `Heb ${TR.soldiers} soldaten tegelijk, thuis en onderweg samen.` },
  ontdekker: { g: 'build', icon: 'eye', name: 'De Ontdekkingsreiziger', desc: 'Verken je hele eigen gebied, tot in de verste hoek.' },
  barbarentemmer: { g: 'build', icon: 'tent', name: 'De Barbarentemmer', desc: 'Verwoest het barbarenkamp in je eigen gebied.' },
  vrek: { g: 'build', icon: 'scales', name: 'De Vrek', desc: 'Heb van alle vier de grondstoffen een volle opslag, vanaf het Tijdperk van het IJzer.' },
  stamgast: { g: 'build', icon: 'hourglass', name: 'De Stamgast', stat: 'play', goal: 100 * HOUR, unit: HOUR, desc: 'Speel in totaal 100 uur, over alle seizoenen samen.' },
  // ---------- einde van het seizoen ----------
  kampioen: { g: 'season', icon: 'trophy', name: 'De Kampioen', desc: 'Win een seizoen met je clan.' },
  veteraan: { g: 'season', icon: 'medal', name: 'De Veteraan', desc: `Speel ${TR.seasons} seizoenen mee tot het einde.` },
};

// de eerste plaats per statistiek (dezelfde lijst als het seizoensoverzicht in het eindscherm, SEASON_STATS in ui.js)
export const SEASON_TITLES = [
  ['play', 'De Onvermoeibare', 'hourglass', 'de meeste speeltijd'],
  ['att', 'De Oorlogszuchtige', 'flag', 'de meeste aanvallen op steden'],
  ['hit', 'Het Mikpunt', 'target', 'de meeste aanvallen op je stad'],
  ['lost', 'De Grafdelver', 'cross', 'de meeste gesneuvelde soldaten'],
  ['killed', 'De Slachter', 'swords', 'de meeste verslagen vijanden'],
  ['loot', 'De Plunderaar', 'cart', 'de meeste gestolen buit'],
  ['looted', 'De Melkkoe', 'door', 'de meeste buit verloren'],
  ['attWon', 'De Veroveraar', 'star', 'de meeste gewonnen aanvallen'],
  ['held', 'De Rots', 'shield', 'de meeste afgeslagen aanvallen'],
  ['camps', 'De Roversjager', 'tent', 'de meeste verslagen roverskampen'],
  ['score', 'De Grootvorst', 'trophy', 'de hoogste eindscore'],
  ['vassals', 'De Opperheer', 'crown', 'de meeste vazallen gemaakt'],
  ['relics', 'De Relikwieënrover', 'relic', 'de meeste relikwieën gestolen'],
].map(([k, name, icon, what]) => {
  const id = `s_${k}`;
  TITLES[id] = { g: 'season', icon, name, desc: `Sluit een seizoen af op de eerste plaats voor ${what}.` };
  return { k, id };
});

// Per volk vier titels: jagen (het eigen wild), een leger van de eigen elite, een slag winnen met die elite, en het eigen wereldwonder
const CIV_NAMES = {
  egypt: ['De Harpoenier van de Nijl', 'De Wagenmenner van de Farao', 'De Held van Kadesh', 'De Farao'],
  greek: ['De Jager van Artemis', 'De Polemarch', 'De Leeuw van Sparta', 'De Bouwmeester van het Parthenon'],
  yamato: ['De Jager van Nara', 'De Daimyo', 'De Shogun', 'De Meester van de Pagode'],
  babylon: ['De Stierendoder', 'De Leeuw van Babylon', 'De Uitverkorene van Marduk', 'De Hoeder van de Hangende Tuinen'],
  persia: ['De Luipaardjager', 'De Satraap', 'De Koning der Koningen', 'De Heer van Persepolis'],
  chinese: ['De Tijgerdoder', 'De Aanvoerder van het Terracottaleger', 'De Leerling van Sun Tzu', 'De Hoeder van de Hemeltempel'],
  turks: ['De Berenworstelaar', 'De Aga der Janitsaren', 'De Veroveraar van Constantinopel', 'De Sultan'],
  vikings: ['De Elandjager van het Noorden', 'De Jarl', 'De Held van Walhalla', 'De Meester van de Staafkerk'],
};
const WONDERS = {
  egypt: 'je piramide', greek: 'je tempel', yamato: 'je pagode', babylon: 'je ziggurat', persia: 'je koepelpaleis', chinese: 'je Hemeltempel', turks: 'je grote moskee', vikings: 'je staafkerk',
};
const CP = TR.civ;
export const CIV_PARTS = ['hunt', 'army', 'battle', 'wonder'];
export const civTitles = (civ) => CIV_PARTS.map((p) => `v_${civ}_${p}`).filter((id) => TITLES[id]);
for (const c of CIV_IDS) {
  const [a, b] = CIVS[c].units.map((k) => UNITS[k].name); const of = `<b>${a}</b> en <b>${b}</b>`;
  const T = [
    { icon: 'target', goal: CP.hunt, desc: `Dood ${CP.hunt} ${beastOf(c).many} in je eigen gebied, in één seizoen.` },
    { icon: 'swords', goal: CP.army, desc: `Heb een leger van je eigen elite (${of}) dat samen ${CP.army} plaatsen in je bevolking inneemt, thuis en onderweg.` },
    { icon: 'flag', desc: `Win een slag tegen een andere speler met een leger dat voor minstens de helft uit je eigen elite bestaat (${of}, samen ${CP.battle} plaatsen of meer).` },
    { icon: 'castle', goal: CP.wonder, desc: `Bouw ${WONDERS[c]}, het wereldwonder van je volk (het monument), en breng het naar niveau ${CP.wonder}.` },
  ];
  CIV_PARTS.forEach((p, i) => { TITLES[`v_${c}_${p}`] = { g: 'civ', civ: c, part: p, name: CIV_NAMES[c][i], ...T[i] }; });
}

export const isLegend = (id) => !!(TITLES[id] && TITLES[id].legend);
export const titleName = (id) => (TITLES[id] ? TITLES[id].name : '');
// achter een naam: 'Mohammed - de Onvermoeibare'
export const titleAfter = (id) => titleName(id).replace(/^(De|Het)\b/, (w) => w.toLowerCase());
export const withTitle = (name, id) => (TITLES[id] ? `${name} - ${titleAfter(id)}` : name);

const sum = (o) => Object.values(o || {}).reduce((a, v) => a + (Number(v) || 0), 0);
const men = (u) => Object.entries(withoutNobles(u || {})).reduce((a, [k, n]) => a + (UNITS[k] ? Number(n) || 0 : 0), 0);
const worth = (u) => unitValue(withoutNobles(u || {}));

const eliteIn = (civ, u) => Object.fromEntries((CIVS[civ] ? CIVS[civ].units : []).filter((k) => u && u[k] > 0).map((k) => [k, u[k]]));
// vocht dit leger voor minstens de helft (naar waarde) met de elite van zijn volk?
function eliteArmy(civ, u) {
  const e = eliteIn(civ, u);
  return unitsPop(e) >= CP.battle && unitValue(e) >= worth(u) * CP.share;
}

// Welke titels verdient wie met dit gevecht? d = het volledige rapport (dat van de aanvaller), bots = [aanvaller, verdediger] is een
// computerspeler (rovers en de Wachters ook). Geeft { att, def, help } = lijsten met sleutels; def = de gastheer, de koning of wie het
// leger tegemoet ging, help = wie versterking had staan. Tegen een computerspeler of je eigen clan (verraad) verdien je er weinig.
export function battleTitles(d, bots = [false, false]) {
  const out = { att: [], def: [], help: [] };
  if (!d || (d.type !== 'battle' && d.type !== 'field')) return out;
  const field = d.type === 'field';
  const town = !field && !d.camp && !d.hill;
  const fair = !bots[0] && !bots[1] && !d.betray;
  const ran = d.retreat ? 'att' : d.fled || null; // wie de aftocht blies
  const A = { u: men(d.attUnits), lost: men(d.attLost) }; const D = { u: men(d.defUnits), lost: men(d.defLost) };
  const { att, def, help } = out;

  // een heel leger kwijt en niemand gedood (ook tegen rovers)
  if (!d.attWins && A.u >= TR.fodder && A.lost >= A.u && !D.lost) att.push('kanonnenvoer');
  if (field && d.attWins && D.u >= TR.fodder && D.lost >= D.u && !A.lost) def.push('kanonnenvoer');
  // zelf bestuurd en gewonnen, terwijl de berekening zei dat je zou verliezen
  if (d.paper && !ran && d.paper.cmd) {
    if (d.paper.cmd[0] && d.attWins && !d.paper.attWins) att.push('strateeg');
    if (d.paper.cmd[1] && !d.attWins && d.paper.attWins) def.push('strateeg');
  }
  if (d.hill && d.attWins) att.push('heuvelkoning');
  if (!fair) return out;

  const va = worth(d.attUnits); const vd = worth(d.defUnits);
  if (d.attWins && !ran && D.u >= TR.giantFoes && va > 0 && vd >= va * TR.giant) att.push('reuzendoder');
  if (!d.attWins && !ran && A.u >= TR.giantFoes && D.u >= TR.flawlessKills && va >= vd * TR.giant) def.push('reuzendoder');
  if (d.attWins && !ran && D.u >= TR.L.giantFoes && va > 0 && vd >= va * TR.L.giant) att.push('godendoder');
  if (!d.attWins && !ran && A.u >= TR.L.giantFoes && D.u >= TR.flawlessKills && va >= vd * TR.L.giant) def.push('godendoder');
  // automatisch en op een haar na gewonnen (A en D = de kracht van beide kanten, enkel bij een berekende slag)
  if (!d.live && d.A > 0 && d.D > 0) {
    if (!d.attWins && d.A >= d.D * TR.close) att.push('pechvogel');
    if (d.attWins && d.D >= d.A * TR.close) def.push('pechvogel');
  }
  if (ran === 'att') att.push('haas'); else if (ran === 'def') def.push('haas');
  if (field && !d.attWins && !ran) def.push('onderschepper');
  // met de elite van je eigen volk (civs = [aanvaller, verdediger], enkel bij een stad en in het open veld)
  const w = d.attWins ? 0 : 1; const civ = (d.civs || [])[w];
  if (!ran && civ && eliteArmy(civ, w ? d.defUnits : d.attUnits)) (w ? def : att).push(`v_${civ}_battle`);
  if (!town) return out;

  if (d.attWins) {
    if (!A.lost && D.lost >= TR.flawlessKills) att.push('ongeschonden');
    if (!A.lost && D.lost >= TR.L.flawless) att.push('onsterfelijke');
    if (sum(d.loot) >= TR.L.loot) att.push('meesterdief');
    if (sum(d.loot) >= TR.loot) { att.push('graaier'); def.push('geplukt'); }
    if ((d.wallLost || 0) >= TR.wall) att.push('muurbreker');
    if (d.relics && d.relics.stolen) att.push('heiligschenner');
    if (d.freed) att.push('bevrijder');
    if (d.noble && d.noble.used && d.noble.after < 100) att.push('onruststoker');
    if (d.noble && d.noble.conquered) { att.push('leenheer'); def.push('geknechte'); }
  } else {
    if (!ran && !D.lost && A.u >= TR.holdFoes) def.push('onneembaar');
    if (!ran && !D.lost && A.u >= TR.L.hold) def.push('onbreekbare');
    if (!ran) help.push('bondgenoot');
  }
  return out;
}

const bits = (b) => { let n = 0; for (let i = 0; i < b.length; i++) for (let x = b[i]; x; x &= x - 1) n++; return n; };
// Heel je gebied verkend? Dit loopt bij elke peiling (/state), dus enkel tellen wat bewaard is (waar je troepen waren en de rand rond je
// stad). Het zicht rond je muren van nu erbij rekenen (exploredNow) scheelt hooguit een paar tegels en kost de server ±12 ms, elke 20
// seconden opnieuw zolang iemand de titel nog niet heeft: zo gingen verzoeken over hun rekentijd ('de server is even overbelast', 29/12).
const explored = (s) => bits(exDecode(s.terr.ex)) >= T_W * T_W * TR.seen;

const STATE = {
  kroondrager: ({ s }) => age(s) >= MAX_AGE,
  wonderbouwer: ({ s }) => bLevel(s, 'monument') > 0,
  vestingbouwer: ({ s }) => bLevel(s, 'wall') >= 5 && wallEnclosed(s),
  eeuwigebouwer: ({ s }) => ['monument', 'cathedral', 'wall'].every((t) => bLevel(s, t) >= BUILDINGS[t].maxLevel),
  legende: ({ got }) => Object.keys(got).filter((id) => TITLES[id]).length >= TR.L.titles,
  geleerde: ({ s }) => Object.keys(TECHS).every((k) => s.tech && s.tech[k]),
  grootgrondbezitter: ({ s }) => ((s.terr && s.terr.lots) || []).length >= LAND.max,
  admiraal: ({ s }) => (s.boats || 0) >= Math.max(...FISH.boats),
  generaal: ({ army }) => men(army) >= TR.soldiers,
  ontdekker: ({ s }) => !!s.terr && explored(s),
  barbarentemmer: ({ s }) => !!(s.terr && s.terr.camp && s.terr.camp.down > 0),
  vrek: ({ s }) => age(s) >= TR.fullAge && Object.values(s.res).every((v) => v >= capacity(s) - 1),
};

// hoe ver is een speler met een titel van zijn volk (ook voor de balkjes in het venster)
export function civDone(part, s, army) {
  if (part === 'hunt') return (s.terr && s.terr.hunted) || 0;
  return part === 'army' ? unitsPop(eliteIn(s.civ, army)) : part === 'wonder' ? bLevel(s, 'monument') : 0;
}

// Titels die onderweg verdiend zijn en er nog niet bij staan. got = accounts.titles, s = de stad nu, stats = de tellers van alle
// seizoenen samen, army = al zijn troepen samen (thuis, in het veld, onderweg en bij anderen, zie armyOf).
export function stateTitles({ got = {}, s, stats = {}, army = {}, now }) {
  const out = [];
  for (const [id, t] of Object.entries(TITLES)) {
    if (got[id] || (t.civ && t.civ !== s.civ)) continue;
    if (t.civ) { if (t.goal && civDone(t.part, s, army) >= t.goal) out.push(id); continue; }
    if (t.stat ? (stats[t.stat] || 0) >= t.goal : STATE[id] && STATE[id]({ s, army, now, got })) out.push(id);
  }
  return out;
}

// Legendarische titels bij de afsluiting: stats = zijn tellers van dit seizoen, firsts = hoeveel eerste plaatsen, wins = seizoenen gewonnen
export function seasonLegends({ stats = {}, firsts = 0, wins = 0 }) {
  const out = [];
  if ((stats.att || 0) >= TR.L.attacks && stats.attWon >= stats.att) out.push('onoverwinnelijke');
  if ((stats.hit || 0) >= TR.L.held && stats.held >= stats.hit) out.push('onaantastbare');
  if (firsts >= TR.L.firsts) out.push('allesheerser');
  if (wins >= TR.L.wins) out.push('dynastie');
  return out;
}

// een lijst van legers samen: soort -> aantal
export function armyOf(...armies) {
  const out = {};
  for (const u of armies) for (const k of Object.keys(u || {})) if (UNITS[k]) out[k] = (out[k] || 0) + (Number(u[k]) || 0);
  return out;
}
