// HTML-sjablonen voor panelen, vensters en de bovenbalk.
import * as A from './art.js';
import * as FIG from './figures.js';
import * as S3 from './sprite3d.js';
import { SHIP_NAMES, shipV, SAIL } from './boats3d.js';
import { kindOf, fleetCiv } from './fleet.js';
import {
  isGift, RES, RES_NAMES, BUILDINGS, BUILD_ORDER, UNITS, ARMY_UNITS, MARCH_UNITS, FIELD_UNITS, CATCHERS, unitName, catcherWord, soldiers, AGES, AGE_UP, MARKET, shipMax, shipMult, BONUS, WILD, FIELD, CIVS, CIV_IDS, beastOf, RIVAL, RIVALS, CASTLE_LEVEL, levelCost, levelTime,
  JOBS, FISH, GATHER_RATE, TC_SLOTS, TC_POP_PER_AGE, TC_STORAGE_PER_AGE, BASE_PROTECT,
  LAND, landCost, WALL_TILE, TOWER, TECHS, TECH_IDS, TECH_LINES, TECH_LINE_IDS, techAt, towerRange, LOYALTY, VASSAL, nobleHit, loyaltyAfterNobles, MAX_AGE, gearOf,
  fmtDuration, campNow, CAMP, unitValue, unitTime, COMBAT, levelAge, WAR, carryMult, bountyOf, REPLAY, CLAN, DISMISS, PRIEST, CATAPULT, INTERCEPT, WALLS, RECALL_KINDS, buffMult,
  HILL, FRIENDLY, seasonRules, WALL_HP, healPer, UPGRADES, ELITE_UP, upgradesOf, eliteOf, unitLow, CURFEW, curfewEnd, curfewFor, nextCurfew, hourText, SKIRMISH,
} from '../shared/rules.js';
import {
  age, slots, popCap, capacity, homePop, rates, checkBuild, checkUpgrade, checkTrain, findType, bLevel,
  canAfford, protectAmount, totalVillagers, marketRate, tradeRate, maxBuilds, checkHarvest, homeVillagers,
  depositById, depLeft, depositInfo, depGrowth, gatherPerHour, depTotal, campAlive, campSize, exploredNow, wallEnclosed, campGrowth, raidChance, raidNow,
  checkDemolish, demolishRefund, checkPlaceGate, buildTime, checkResearch, checkElite, researchTime, techDone, loyalty, loyaltyRegen, trainSlowed, trainFactor, drillFactor,
  isVassal, noblesOwned, noblesMax, boost, townScore, townBaseDef, towerDefense, effectiveWall, wallRun, tooBig,
  maxBoats, boatsReady, checkBoat, boatTime, fishMult, dismissRefund, trainCancelRefund, toPlace, VILL_JOBS, tradeWait, wallCount, wallCap,
  unitsPop, canRotate, wallCond, wallRepairCost, checkRepairWall, preyLies,
  wallWork, wallQueue, wallJobAt, wallTileTime, wallFixTime, wallWholeIn, wallMoveBlock, breachCost, checkFixBreach, plannedWalls,
  wallTileCost, gateCost, upgradeCost, gateSpan, newVillagerJob,
} from '../shared/sim.js';
import { wallHp, FB } from '../shared/fieldbattle.js';
import { territory, exHas, MAX_RING, ringForAge, tileIndex } from '../shared/territory.js';
import { attackPower, carryCapacity, slowestSpeed, interceptPlan, averageDefense, spyOdds, resolveBattle, countUnits, tendWounded, healedText } from '../shared/battle.js';
import { icon } from './icons.js';
import { catcherOpts } from './troops.js';
import { filmHtml, chapterBtn } from './films.js';
import { paperHtml, sendModeHtml, commandersHtml, whyHtml, recordHtml, eliteNote, BTN_SELF, WHY, CHOICE_MIN } from './command.js';

import {
  questCardHtml, questPanelHtml, questSendHtml, questSummaryHtml, questReportHtml, questRulesHtml, myBuffsHtml, myField, shipBuffNote,
} from './questui.js';
export { icon };
import { xmasCardHtml, xmasPanelHtml, xmasSendHtml, xmasSummaryHtml, xmasReportHtml } from './xmasui.js';
export { xmasBarHtml, xmasFirst, xmasHtml, xmasLive, deerTeam, fillPics } from './xmasui.js';
export { questBoardHtml, questBarHtml, questById, siteStageName, needLeader, fieldOpen, leadHtml } from './questui.js';
import { titleTag, titleCardHtml } from './titlesui.js';
import { titleName } from '../shared/titles.js';
export { titlesHtml, newTitles } from './titlesui.js';
export const AGES_NAME = (a) => AGES[a].name;

// een lang woord op een smal kaartje mag breken waar het hoort: Houthakkers-kamp, Opslag-plaats (een onzichtbaar streepje)
export const shy = (s) => String(s).replace(/^(Hout|Beleg)(?=hakkers|werk)/u, '$1\u00AD').replace(/(\p{L}{4,}?)(kamp|plaats|centrum|schutter|vechter|drager|werper|wagen|ruiter|olifant|wacht|groeve|toren|loods|felijke)(?!\p{L})/gu, '$1\u00AD$2');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = (n) => Math.floor(n || 0).toLocaleString('nl-BE');
// getal met hooguit één decimaal, op zijn Belgisch (2,5)
const dec = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
// wie helpt de trouw herstellen (kathedraal, monument)
const loyaltyHelpers = (s) => { const n = ['cathedral', 'monument'].filter((t) => bLevel(s, t) > 0).map((t) => (t === 'cathedral' ? 'je kathedraal' : 'je monument')); return n.length ? ` (dankzij ${n.join(' en ')})` : ''; };

// ---------- iconen ----------
const svg = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`)}`;
export const ICON = {
  food: svg('<path d="M12 22V9" stroke="#8a6a1c" stroke-width="1.6"/><g fill="#e9b93a" stroke="#a8781c" stroke-width=".6"><ellipse cx="12" cy="5" rx="2" ry="3.2"/><ellipse cx="9" cy="9" rx="1.8" ry="3" transform="rotate(-30 9 9)"/><ellipse cx="15" cy="9" rx="1.8" ry="3" transform="rotate(30 15 9)"/><ellipse cx="8.6" cy="13.5" rx="1.8" ry="3" transform="rotate(-35 8.6 13.5)"/><ellipse cx="15.4" cy="13.5" rx="1.8" ry="3" transform="rotate(35 15.4 13.5)"/></g><circle cx="17.5" cy="18" r="3.6" fill="#d9483b"/><path d="M17.5 14.6c.4-1 1.2-1.5 2-1.6" stroke="#4a7a2a" stroke-width="1" fill="none"/>'),
  wood: svg('<rect x="2.5" y="8" width="15" height="9" rx="2" fill="#8b5a2b"/><path d="M4 10.5h12M4 14.5h11" stroke="#6b4220" stroke-width=".8"/><ellipse cx="17.5" cy="12.5" rx="3.6" ry="4.5" fill="#e0b47a" stroke="#8b5a2b" stroke-width="1"/><ellipse cx="17.5" cy="12.5" rx="1.9" ry="2.5" fill="none" stroke="#b5864f" stroke-width=".8"/>'),
  stone: svg('<path d="M3 18l2.5-7 5-4 6 1.5 4.5 5-1 5.5z" fill="#9e998e" stroke="#6d685e" stroke-width=".8"/><path d="M5.5 11l5-4 6 1.5-3 4-6 .5z" fill="#c4c0b6"/><path d="M13 19l1.5-5 6 0" stroke="#6d685e" stroke-width=".7" fill="none"/>'),
  fish: svg('<path d="M3 12c3-5 9-6.5 13-3l4-3v12l-4-3c-4 3.5-10 2-13-3z" fill="#6fa3c8" stroke="#2f5f86" stroke-width="1"/><path d="M8 9.5c1.5 1.5 1.5 3.5 0 5" stroke="#2f5f86" stroke-width=".9" fill="none"/><circle cx="6" cy="11" r="1" fill="#1d2f3f"/><path d="M11 9l1.5-2.5M13 9.3l1.2-2" stroke="#cfe3f2" stroke-width=".8"/>'),
  gold: svg('<circle cx="12" cy="12" r="8.5" fill="#f2c230" stroke="#b5861a" stroke-width="1.2"/><circle cx="12" cy="12" r="5.8" fill="none" stroke="#d9a523" stroke-width="1"/><path d="M10.2 9.2h3.2l-1.6 5.6" stroke="#b5861a" stroke-width="1.3" fill="none"/><path d="M7.5 8.5a6 6 0 0 1 3-2.6" stroke="#fff6c8" stroke-width="1.2" fill="none"/>'),
  pop: svg('<circle cx="12" cy="7" r="3.6" fill="#f1c9a0" stroke="#8b6a43" stroke-width=".8"/><path d="M5 21c0-5 3.2-8 7-8s7 3 7 8z" fill="#8b6a43"/>'),
  atk: svg('<path d="M5 19L18 6l1-3-3 1L3 17z" fill="#c9ced6" stroke="#6b717c" stroke-width=".8"/><path d="M4 15l5 5M3 21l3-3" stroke="#6b4a2b" stroke-width="2"/>'),
  def: svg('<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="#3f7fd9" stroke="#26518f" stroke-width="1"/><path d="M12 5v14" stroke="#f2c230" stroke-width="2"/>'),
  time: svg('<circle cx="12" cy="12" r="9" fill="#fff6e0" stroke="#6b5535" stroke-width="1.6"/><path d="M12 7v5l3.5 2" stroke="#3a2a18" stroke-width="1.6" fill="none" stroke-linecap="round"/>'),
  carry: svg('<path d="M5 9h14l-1.5 11h-11z" fill="#b8874c" stroke="#7a5129" stroke-width="1"/><path d="M9 9V6a3 3 0 0 1 6 0v3" stroke="#7a5129" stroke-width="1.5" fill="none"/>'),
  speed: svg('<path d="M4 16a8 8 0 1 1 16 0" fill="none" stroke="#6b5535" stroke-width="2"/><path d="M12 16l5-6" stroke="#b2372a" stroke-width="2" stroke-linecap="round"/>'),
};
export const resImg = (r, cls = 'ico') => `<img class="${cls}" src="${ICON[r]}" alt="${RES_NAMES[r] || r}">`;

// ---------- miniatuurafbeeldingen (één keer gerenderd) ----------
// Niet meer meteen getekend: bij het opstarten kostte dat ±0,2 s op pc en ±1 s op een gsm (elk gebouw in 2D tekenen).
// De eerste keer komt er een leeg plaatje met een eigen adres; de tekening volgt kort daarna op de achtergrond (een paar
// per 6 ms) en dan krijgen alle <img> met dat adres de echte afbeelding, waar ze ook staan (paneel, venster, rapport).
const thumbs = new Map();
const thumbsTodo = new Map(); // sleutel -> { make, ph }
let thumbTimer = null;
function lazyThumb(key, make) {
  const u = thumbs.get(key);
  if (u) return u;
  let p = thumbsTodo.get(key);
  if (!p) {
    p = { make, ph: `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1' height='1' data-k='${encodeURIComponent(key).replace(/'/g, '%27')}'/%3E` };
    thumbsTodo.set(key, p);
    if (!thumbTimer) thumbTimer = setTimeout(makeThumbs, 0);
  }
  return p.ph;
}
function makeThumbs() {
  thumbTimer = null;
  const t0 = performance.now();
  for (const [key, p] of thumbsTodo) {
    if (performance.now() - t0 > 6) break;
    thumbsTodo.delete(key);
    let url = '';
    try { url = p.make().toDataURL(); } catch { /* geen canvas (bv. tests) */ }
    if (!url) continue;
    thumbs.set(key, url);
    if (typeof document !== 'undefined') for (const img of document.images) if (img.getAttribute('src') === p.ph) img.setAttribute('src', url);
  }
  if (thumbsTodo.size) thumbTimer = setTimeout(makeThumbs, 16);
}
// ---------- volkeren ----------
const EMBLEM = {
  egypt: '<circle cx="12" cy="12" r="10.5" fill="#2f5fa8" stroke="#d4a017" stroke-width="1.6"/><path d="M12 13v7M8.5 13.2h7" stroke="#f2c230" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="12" cy="8.6" rx="2.6" ry="3.4" fill="none" stroke="#f2c230" stroke-width="2"/>',
  greek: '<circle cx="12" cy="12" r="10.5" fill="#2e5fa8" stroke="#f3efe5" stroke-width="1.6"/><path d="M6 8.2h12l-6-3.4z" fill="#f3efe5"/><path d="M7.4 9.6h1.8v7.4H7.4zM11.1 9.6h1.8v7.4h-1.8zM14.8 9.6h1.8v7.4h-1.8z" fill="#f3efe5"/><path d="M6 17.6h12v1.6H6z" fill="#f3efe5"/>',
  yamato: '<circle cx="12" cy="12" r="10.5" fill="#f6f1e6" stroke="#2e2018" stroke-width="1.6"/><circle cx="12" cy="12" r="5" fill="#c0392b"/>',
  babylon: '<circle cx="12" cy="12" r="10.5" fill="#244e8f" stroke="#e0b23a" stroke-width="1.6"/><path d="M12 4.5l1.6 4.6 4.8-1.6-3 4 3 4-4.8-1.6L12 19.5l-1.6-4.6-4.8 1.6 3-4-3-4 4.8 1.6z" fill="#e0b23a"/>',
  persia: '<circle cx="12" cy="12" r="10.5" fill="#f0e6ce" stroke="#1f9a9a" stroke-width="1.6"/><path d="M6 17.5h12v-3H6z" fill="#e2d4b6" stroke="#8a6a3a" stroke-width=".8"/><path d="M7.5 14.5c0-4 2-6.6 4.5-6.6s4.5 2.6 4.5 6.6z" fill="#29a9a9"/><path d="M12 4.6v3.3" stroke="#d4a017" stroke-width="1.4"/><circle cx="12" cy="4.4" r="1" fill="#d4a017"/>',
  chinese: '<circle cx="12" cy="12" r="10.5" fill="#a8281e" stroke="#e0b23a" stroke-width="1.6"/><circle cx="12" cy="12" r="6.2" fill="#e0b23a"/><path d="M9.8 9.8h4.4v4.4H9.8z" fill="#a8281e"/>',
  turks: '<circle cx="12" cy="12" r="10.5" fill="#9b1c31" stroke="#efe7d6" stroke-width="1.6"/><path d="M13.4 6.4a6 6 0 1 0 0 11.2 4.8 4.8 0 1 1 0-11.2z" fill="#f6f1e6"/><path d="M16.2 9.6l.7 1.6 1.7.1-1.3 1.1.4 1.7-1.5-.9-1.5.9.4-1.7-1.3-1.1 1.7-.1z" fill="#f6f1e6"/>',
  vikings: '<circle cx="12" cy="12" r="10.5" fill="#5a6f86" stroke="#d4a24a" stroke-width="1.6"/><path d="M10.7 5.8h2.6v6h-2.6z" fill="#e8dcc0"/><circle cx="12" cy="4.9" r="1.1" fill="none" stroke="#e8dcc0" stroke-width=".9"/><path d="M7.6 11.6h8.8l1.4 6.2c-1.8-.8-3.8-1.1-5.8-1.1s-4 .3-5.8 1.1z" fill="#e8dcc0"/>',
};
export function civEmblem(civ, size = 18) {
  const e = EMBLEM[civ];
  return e ? `<svg class="civ-emblem" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${e}</svg>` : '';
}
export const civName = (civ) => (CIVS[civ] ? CIVS[civ].name : '');
// oude rivalen (RIVALS in rules.js): tegen wie is dit volk iets sterker, en wie is iets sterker tegen hem
const RIV = Math.round(RIVAL * 100);
const nemesis = (civ) => CIV_IDS.find((c) => RIVALS[c] && RIVALS[c].foe === civ);
const rivalText = (civ) => (RIVALS[civ] ? `+${RIV}% tegen ${civName(RIVALS[civ].foe)} · ${civName(nemesis(civ))} +${RIV}% tegen jou` : '');
// jouw volk tegenover dat van een ander (wereldkaart, vertrekken): enkel als er een voordeel is
export function rivalNoteHtml(mine, theirs) {
  if (RIVALS[mine] && RIVALS[mine].foe === theirs) return `<p class="small rival good">${icon('scales')} <b>Oude rivalen:</b> jouw ${civName(mine)} zijn ${RIV}% sterker tegen ${civName(theirs)}. <span class="muted">${RIVALS[mine].why}</span></p>`;
  if (RIVALS[theirs] && RIVALS[theirs].foe === mine) return `<p class="small rival bad">${icon('scales')} <b>Oude rivalen:</b> ${civName(theirs)} zijn ${RIV}% sterker tegen jouw ${civName(mine)}. <span class="muted">${RIVALS[theirs].why}</span></p>`;
  return '';
}
// in een rapport: welk volk had een voordeel (civs = [aanvaller, verdediger])
const rivalReportHtml = (civs) => {
  const w = civs && [[civs[0], civs[1]], [civs[1], civs[0]]].find(([a, b]) => RIVALS[a] && RIVALS[a].foe === b);
  return w ? `<p class="small">${icon('scales')} Oude rivalen: ${civName(w[0])} vochten ${RIV}% sterker tegen ${civName(w[1])}.</p>` : '';
};

// keuze van een volk bij het stichten van een rijk
export function civPickerHtml() {
  return CIV_IDS.map((c, i) => {
    const v = CIVS[c];
    return `<label class="civ-card"><input type="radio" name="civ" value="${c}" ${i === 0 ? 'checked' : ''}>
      <img src="${buildingThumb('tc', CASTLE_LEVEL, v.color, c)}" alt="">
      <span class="civ-name">${civEmblem(c, 16)} ${v.name}</span>
      <span class="civ-desc">${v.desc}</span>
      <span class="civ-units">${v.units.map((k) => `<img src="${unitThumb(k, v.color)}" alt="" title="${esc(uName(k))}">`).join('')}${v.units.map((k) => uName(k)).join(' · ')}</span>
      <span class="civ-rival">${rivalText(c)}</span>
    </label>`;
  }).join('');
}

// inschrijven met loting (rules.drawCiv): de 8 volkeren waaruit je er een krijgt
export function civDrawHtml() {
  return `<p class="small">Er zijn ${CIV_IDS.length} volkeren en elk volk komt maar <b>één keer</b> voor. Je krijgt er vanzelf een dat nog niemand heeft:</p>
    <div class="civ-chips">${CIV_IDS.map((c) => `<span class="civ-chip">${civEmblem(c, 16)} ${civName(c)}</span>`).join('')}</div>
    <p class="small">Speelde je vorig seizoen mee? Gebruik <b>dezelfde login</b>: dan hou je je titels en krijg je zeker een ander volk dan toen.</p>`;
}

// bovenaan de hulp (die een nieuwe speler meteen ziet): welk volk heb ik, en wat is er bijzonder aan
function myCivHtml(sr) {
  const v = CIVS[myCiv];
  if (!v) return '';
  return `<div class="card my-civ"><img src="${buildingThumb('tc', CASTLE_LEVEL, v.color, myCiv)}" alt="">
    <div class="grow"><h3>${civEmblem(myCiv, 18)} Jouw volk: ${v.name}</h3>
    <p class="small">${sr.drawCiv ? 'Elke speler heeft dit seizoen een ander volk. ' : ''}${v.desc}</p>
    <p class="civ-units">${v.units.map((k) => `<span><img src="${unitThumb(k, v.color)}" alt="">${uName(k)}</span>`).join('')}</p>
    <p class="small muted">${rivalText(myCiv)}</p></div></div>`;
}

// volk van de eigen stad (bepaalt de bouwstijl van de afbeeldingen in de panelen)
let myCiv = null;
export function setCiv(civ) { myCiv = civ; }
// naam van een eenheid (de spionnenvanger heet bij elk volk anders), ook midden in een zin: 'zwaardvechter', maar 'Medjay'
export const uName = (k, civ = myCiv) => unitName(k, civ);
export const uLow = (k, civ = myCiv) => (k === 'catcher' ? unitName(k, civ) : UNITS[k].name.toLowerCase());

// Kaartje van een gebouw: eerst de getekende versie, daarna het echte 3D-gebouw van het volk (zoals het in de stad staat). Dat komt
// één voor één op de achtergrond, en enkel als de stad zelf geen beelden meer nodig heeft.
export function buildingThumb(type, level = 1, team = '#c0392b', civ = myCiv) {
  const lv = Math.max(1, level); const key = `${type}:${lv}:${team}:${civ || ''}:${S3.lookCiv(civ) || ''}`;
  const url = lazyThumb(key, () => {
    const t = type === 'wall' ? 'tower' : type;
    const spr = A.buildingSprite(t, lv, team, civ);
    const big = A.artSize(t) === 2;
    const sc = big ? 1.05 : t === 'tower' ? 1.15 : 1.85;
    const cv = document.createElement('canvas');
    cv.width = 160; cv.height = 140;
    const ctx = cv.getContext('2d');
    A.drawSprite(ctx, spr, 80, big ? 104 : 108, sc);
    return cv;
  });
  if (S3.has(type) && !thumb3d.has(key)) { thumb3d.set(key, { type, lv, civ, n: 0 }); if (!thumb3dT) thumb3dT = setTimeout(nextThumb3d, 1200); }
  return url;
}
const thumb3d = new Map(); // sleutel -> wat nog gevraagd moet worden, of null als het klaar is
let thumb3dT = null;
function nextThumb3d() {
  thumb3dT = null;
  let key = null; let q = null; for (const [k, v] of thumb3d) if (v && (!q || v.ship !== undefined || v.fig)) { key = k; q = v; if (v.ship !== undefined || v.fig) break; } // (de boten in het open paneel eerst)
  if (!q || !S3.enabled()) return;
  let wait = 400;
  if ((q.asked || !S3.busy()) && thumbs.has(key)) { // (eerst moet de getekende versie er staan)
    q.asked = true;
    const s = q.fig ? S3.getFig('p', q.fig, 'idle', 0, 4, 1) : q.ship !== undefined ? S3.getProp('ship', q.ship) : S3.get(q.type, q.lv, q.civ);
    if (s && (s.d3 || q.fig)) { thumb3d.set(key, null); try { showThumb(key, (q.fig ? drawFigThumb(s) : q.ship !== undefined ? drawShipThumb(s) : draw3d(s, q.type)).toDataURL()); } catch { /* geen canvas */ } wait = 40; } else if (++q.n > 80) thumb3d.set(key, null);
  }
  thumb3dT = setTimeout(nextThumb3d, wait);
}
// kaartje van een vissersboot van jouw volk (boats3d.js): leeg tot het 3D-beeld klaar is
export function shipThumb(kind, civ = myCiv) {
  const c = fleetCiv(civ); const key = `s:${c}:${kind}`;
  const url = lazyThumb(key, () => { const cv = document.createElement('canvas'); cv.width = 150; cv.height = 110; return cv; });
  if (S3.enabled() && !thumb3d.has(key)) { thumb3d.set(key, { ship: shipV(c, kind, SAIL, 0), n: 0 }); if (!thumb3dT) thumb3dT = setTimeout(nextThumb3d, 300); }
  return url;
}
function drawShipThumb(s) {
  const cv = document.createElement('canvas'); cv.width = 150; cv.height = 110; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; const w = Math.min(s.w, s.ax + 30); // (de slagschaduw rechts mag eraf)
  const k = Math.min(146 / w, 106 / s.h, 2.4); g.drawImage(s.cv, 75 - (w * k) / 2, 55 - (s.h * k) / 2, s.w * k, s.h * k); return cv;
}
// het 3D-beeld passend op het kaartje: het grondvlak in het midden, de slagschaduw mag eraf vallen
function draw3d(s, type) {
  const n = BUILDINGS[type].size || 1; const cv = document.createElement('canvas'); cv.width = 160; cv.height = 140;
  const sea = type === 'harbor'; // (de steiger steekt rechts vooraan uit)
  const below = n * 16 + (sea ? 24 : 5); const k = Math.min(146 / (n * 64 + (sea ? 24 : 8)), 136 / (s.ay + below), 2.1); const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(s.cv, (sea ? 65 : 80) - s.ax * k, 70 + ((s.ay + below) * k) / 2 - below * k - s.ay * k, s.w * k, s.h * k);
  const f = g.createLinearGradient(138, 0, 160, 0); f.addColorStop(0, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = f; g.fillRect(0, 0, 160, 140); // de schaduw loopt zacht uit aan de rand
  return cv;
}
// een kaartje vervangen, ook waar het nu op het scherm staat
function showThumb(key, url) {
  const old = thumbs.get(key); thumbs.set(key, url);
  if (old && typeof document !== 'undefined') for (const img of document.images) if (img.getAttribute('src') === old) img.setAttribute('src', url);
}

export function unitThumb(unit, team = '#3f7fd9', civ = myCiv) {
  if (unit !== 'catcher') return lazyThumb(`u:${unit}:${team}`, () => makeUnitThumb(unit, team));
  // de spionnenvanger ziet er bij elk volk anders uit: eerst de getekende versie, daarna zijn 3D-figuur
  const C = CATCHERS[civ] || CATCHERS.vikings; const key = `u:${unit}:${C.look}:${team}`;
  const url = lazyThumb(key, () => {
    const cv = document.createElement('canvas'); cv.width = 88; cv.height = 88; const ctx = cv.getContext('2d'); ctx.scale(2, 2);
    A.person(ctx, 20, 40, { ...catcherOpts(civ), s: 2.1, team, thumb: true }); return cv;
  });
  if (S3.enabled() && !thumb3d.has(key)) { thumb3d.set(key, { fig: { ...catcherOpts(civ), team }, n: 0 }); if (!thumb3dT) thumb3dT = setTimeout(nextThumb3d, 300); }
  return url;
}
// een figuur van op zijn hoed tot aan zijn knieën, met de lantaarn in beeld
function drawFigThumb(s) {
  const cv = document.createElement('canvas'); cv.width = 88; cv.height = 88; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
  const k = 88 / 20; g.drawImage(s.cv, 42 - s.ax * k, 88 - (s.ay - 4.5) * k, s.w * k, s.h * k); return cv; // (20 beeldpunten hoog, vanaf 4,5 boven de voeten)
}

function makeUnitThumb(unit, team) {
  const cv = document.createElement('canvas');
  cv.width = 88; cv.height = 88;
  const ctx = cv.getContext('2d');
  ctx.scale(2, 2);
  const o = { s: 2.1, team, thumb: true };
  const big = { elephant: 1.0, chariot: 1.4, camel: 1.12, yabusame: 1.24, firelancer: 1.85 };
  if (FIG.uniqueUnit(ctx, unit, 22, 42, { s: big[unit] || 2.1, team, thumb: true })) return cv;
  switch (unit) {
    case 'villager': A.person(ctx, 22, 40, { ...o, team: null, body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'axe' }); break;
    case 'spear': A.person(ctx, 20, 40, { ...o, body: '#7b5a3a', helmet: '#8e959f', weapon: 'spear' }); break;
    case 'sword': A.person(ctx, 22, 40, { ...o, body: '#5b6b85', helmet: '#aab1bb', armor: true, weapon: 'sword' }); break;
    case 'archer': A.person(ctx, 20, 40, { ...o, body: '#4f7a3a', hat: '#3f5a2a', weapon: 'bow' }); break;
    case 'scout': A.horseman(ctx, 20, 40, { s: 1.6, team, thumb: true, body: '#8a6a43', horse: '#a0703c', hat: '#6b4a2b' }); break;
    case 'rider': A.horseman(ctx, 20, 40, { s: 1.6, team, thumb: true, body: '#7a2b2b', helmet: '#8e959f', weapon: 'spear' }); break;
    case 'knight': A.horseman(ctx, 20, 40, { s: 1.6, team, thumb: true, body: '#9aa1ab', helmet: '#c9ced6', armor: true, weapon: 'spear', horse: '#3d3530' }); break;
    case 'ram': A.ram(ctx, 21, 34, 1.5); break;
    case 'catapult': A.catapult(ctx, 23, 36, 1.45, { team, thumb: true }); break;
    case 'bombard': A.bombard(ctx, 22, 36, 1.5, { team, thumb: true }); break;
    case 'noble': A.horseman(ctx, 20, 40, { s: 1.6, team, thumb: true, body: '#5b2a7a', look: 'noble', horse: '#efe6d6', kit: 'B' }); break;
    case 'priest': A.person(ctx, 21, 40, { ...o, body: '#ece4d0', look: 'priest', weapon: 'staff' }); break;
    case 'stonethrower': A.stoneThrower(ctx, 22, 38, 1.5); break;
    default:
  }
  return cv;
}

// ---------- kleine bouwstenen ----------
export function costHtml(cost, res, mult = 1) {
  if (!cost) return '';
  return `<div class="cost">${RES.filter((r) => cost[r]).map((r) => {
    const need = cost[r] * mult;
    const no = res && (res[r] || 0) + 1e-6 < need;
    return `<span class="${no ? 'no' : ''}">${resImg(r, '')}${fmt(need)}</span>`;
  }).join('')}</div>`;
}

export const timer = (end, start) => `<span class="timer" data-end="${end}"${start ? ` data-start="${start}"` : ''}></span>`;
export const bar = (start, end) => `<div class="bar"><i data-bstart="${start}" data-bend="${end}" style="width:0"></i></div>`;
const ageWord = (a) => ['', 'eerste', 'tweede', 'derde', 'vierde', 'vijfde'][a];

export const capacityOf = (live) => capacity(live);

export function resBarHtml(live, speed, bumps = []) {
  const cap = capacity(live);
  const r = rates(live, speed);
  const used = homePop(live) + (live._away || 0);
  const pc = popCap(live);
  return RES.map((k) => `
    <div class="res ${live.res[k] >= cap - 0.5 ? 'full' : ''} ${bumps.includes(k) ? 'bump' : ''}" title="${RES_NAMES[k]}: ${fmt(live.res[k])} / ${fmt(cap)} (+${fmt(r[k])} per uur)">
      ${resImg(k)}<span class="amt">${fmt(live.res[k])}</span><span class="sub"><span>/${fmt(cap)}</span><span>+${fmt(r[k])}/u</span></span>
    </div>`).join('') + `
    <div class="res ${used >= pc ? 'full' : ''}" title="Bevolking: ${used} van ${pc}">
      ${resImg('pop')}<span class="amt">${used}/${pc}</span>
    </div>`;
}

// '24 uur', '30 min', …
export function peaceText(ms) {
  const m = Math.round(ms / 60000);
  return m >= 60 && m % 60 === 0 ? `${m / 60} uur` : m >= 60 ? `${(m / 60).toFixed(1).replace('.', ',')} uur` : `${m} min`;
}

// avondklok (CURFEW, enkel waar een echte speler verdedigt): uitleg zolang ze loopt, en een aankondiging in de laatste uren ervoor
const CURFEW_SOON = 3 * 3600000;
export function curfewHtml(app) {
  const now = app.now();
  const end = curfewEnd(now);
  if (end) {
    return `<p class="req">${icon('moon')} Avondklok tot ${hourText(CURFEW.to)} (nog ${timer(end)}): spelers kunnen elkaar nu niet aanvallen. Roverskampen kan je wel aanvallen. Legers die al onderweg zijn, komen gewoon aan.</p>`;
  }
  const next = nextCurfew(now);
  if (next - now > CURFEW_SOON) return '';
  return `<p class="small muted">${icon('moon')} Avondklok over ${timer(next)}: van ${hourText(CURFEW.from)} tot ${hourText(CURFEW.to)} kunnen spelers elkaar niet aanvallen. Roverskampen altijd wel.</p>`;
}
// zit er een echte speler in de heuvelstad (niet de Wachters, niet leeg)?
const hillHuman = (h) => !!(h && !h.bot && h.king && !h.king.bot);
// verdedigt er een echte speler bij dit doelwit? Enkel dan geldt de avondklok
function humanDefends(app, target) {
  if (target.kind === 'hill') return hillHuman(app.map && app.map.hill && app.map.hill.hill);
  const t = target.kind === 'town' && app.map && app.map.towns.find((x) => x.id === target.id);
  return target.kind === 'town' && !(t && t.bot);
}

// balk bovenaan: aftellen tot de start of tot het einde van je vrede; daarna niets (het seizoen heeft geen einde)
export function phaseHtml(w, now, peaceEnd) {
  if (w.phase === 'lobby') return { cls: 'lobby', html: `${icon('hourglass')} Start over <span class="timer" data-end="${w.startAt}"></span>` };
  if (now < peaceEnd) return { cls: 'prep', html: `${icon('dove')} Vrede · nog <span class="timer" data-end="${peaceEnd}"></span>` };
  return null;
}

// balk bovenaan na je vrede: de heuvelstad (aftellen tot ze verschijnt, of wie ze houdt en hoe lang nog), of de winnaar
export function hillBarHtml(app) {
  const hs = app.data && app.data.hill;
  const w = app.data && app.data.world;
  if (w && w.ended) {
    return w.ended.name ? { cls: 'hill won', html: `${icon('trophy')} ${esc(w.ended.name)} won het spel met ${HILL.relics} ${relicWord(w)}!`, action: 'hillEnd' }
      : { cls: 'hill won', html: `${icon('scroll')} Het seizoen is afgesloten, zonder winnaar`, action: 'hillEnd' };
  }
  if (!hs) return null;
  if (hs.id) {
    const who = hs.bot ? 'de Wachters' : hs.king ? `koning ${esc(hs.king)}${hs.team ? ` (${esc(hs.team)})` : ''}` : 'leeg!';
    return { cls: 'hill', action: 'hillGo', html: `${icon('crown')} ${esc(hs.name)}: ${who}${hs.endAt ? ` · nog <span class="timer" data-end="${hs.endAt}"></span>` : ''}` };
  }
  if (hs.next) return { cls: 'hill', action: 'hillGo', html: `${icon('crown')} Nieuwe heuvelstad over <span class="timer" data-end="${hs.next}"></span>` };
  if (hs.monument) return { cls: 'hill', action: 'hillGo', html: `${icon('crown')} Heuvelstad: ${HILL.afterMonumentMs / 3600000} u na het eerste monument` }; // de eerste wacht op het eerste monument
  if (hs.relic) return { cls: 'hill', action: 'hillGo', html: `${icon('crown')} Nieuwe heuvelstad: ${HILL.afterRelicMs / 3600000} u na aankomst van de relikwie` };
  return null;
}

// de regels van dit seizoen (eerste heuvelstad, verplaatsen van relikwieën, verborgen of niet), uit de peiling
export const rulesOf = (app) => seasonRules(app && app.data && app.data.world);
// seizoen 4: wie 24 uur een relikwie houdt, krijgt een vast punt; daarvoor telden de relikwieën zelf
const relicWord = (world) => (seasonRules(world).relicScoreMs ? 'relikwiepunten' : 'relikwieën');
const hrsTxt = (ms) => `${ms / 3600000} uur`;

// ---------- bouwbalk ----------
// kleine tekeningen voor de muur- en grondkaart in de bouwbalk
function specialThumb(kind, level = 1) {
  return lazyThumb(`sp:${kind}:${level}`, () => makeSpecialThumb(kind, level));
}

function makeSpecialThumb(kind, level) {
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 140;
  const ctx = cv.getContext('2d');
  ctx.translate(80, 92); ctx.scale(1.7, 1.7);
  if (kind === 'wall') {
    const stone = level >= 3;
    const col = stone ? '#b9b1a1' : '#9a6a38';
    A.box(ctx, -0.6, -0.08, 0.6, 0.08, 0, stone ? 20 : 16, col);
    A.box(ctx, -0.16, -0.16, 0.16, 0.16, 0, stone ? 28 : 22, stone ? '#a39a89' : '#7a5129');
    if (stone) for (const x of [-0.55, -0.35, 0.25, 0.45]) A.box(ctx, x, -0.08, x + 0.1, 0.08, 20, 24, '#a39a89');
  } else {
    A.diamond(ctx, 0, 0, 64 * 1.1, 32 * 1.1, '#8cc45a', 'rgba(60,90,30,0.6)');
    ctx.strokeStyle = '#7a5129'; ctx.lineWidth = 1.6;
    for (const [x, y] of [[-34, 0], [0, -17], [34, 0], [0, 17]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 9); ctx.stroke(); }
    ctx.fillStyle = '#f2c230'; ctx.beginPath(); ctx.moveTo(4, -26); ctx.lineTo(16, -22); ctx.lineTo(4, -18); ctx.fill();
    ctx.strokeStyle = '#5a3a1e'; ctx.beginPath(); ctx.moveTo(4, -10); ctx.lineTo(4, -27); ctx.stroke();
  }
  return cv;
}

export function buildBarHtml(app, live, placing, team) {
  const wallL = bLevel(live, 'wall');
  const wallCost = wallTileCost(live);
  const lots = ((live.terr && live.terr.lots) || []).length;
  const lc = landCost(lots);
  const special = `<button class="bcard special ${placing === 'wall' ? 'active' : ''} ${wallL ? '' : 'locked'}" data-action="wallMode" title="${esc(wallL ? 'Muren plaatsen: klik een begin- en een eindtegel' : 'Bouw eerst de stadsmuur (niveau 1) via het muurpaneel')}">
      <span class="cnt">${wallCount(live)}/${wallCap(live)}</span>
      <img src="${specialThumb('wall', wallL)}" alt="">
      <span class="bn">Muur</span>
      <span class="bc">${RES.filter((r) => wallCost[r]).map((r) => `<span>${resImg(r, '')}${wallCost[r]}</span>`).join('')}<span class="muted">/tegel</span></span>
    </button>
    <button class="bcard special ${placing === 'land' ? 'active' : ''} ${lots >= LAND.max ? 'locked' : ''}" data-action="landMode" title="Grond bijkopen: een lot van ${LAND.size} x ${LAND.size} tegels">
      <span class="cnt">${lots}/${LAND.max}</span>
      <img src="${specialThumb('land')}" alt="">
      <span class="bn">Grond kopen</span>
      <span class="bc">${RES.filter((r) => lc[r]).map((r) => `<span>${resImg(r, '')}${fmt(lc[r])}</span>`).join('')}</span>
    </button>`;
  return special + BUILD_ORDER.map((type) => {
    const def = BUILDINGS[type];
    const have = findType(live, type).length;
    const err = checkBuild(live, type);
    const later = age(live) < def.age; // komt pas in een later tijdperk: zeg welk (ook zichtbaar op een gsm, zonder muis)
    const locked = later || have >= def.max;
    const poor = !canAfford(live.res, levelCost(type, 1));
    const cost = levelCost(type, 1);
    const title = err ? `${def.name}: ${err}` : `${def.name} — ${def.desc}`;
    return `<button class="bcard ${locked ? 'locked' : ''} ${later ? 'later' : ''} ${poor ? 'poor' : ''} ${placing === type ? 'active' : ''}" data-action="place" data-type="${type}" title="${esc(title)}">
      ${later ? `<span class="cnt agetag">${AGES[def.age].short}tijd</span>` : `<span class="cnt">${have}/${def.max}</span>`}
      <img src="${buildingThumb(type, 1, team)}" alt="">
      <span class="bn">${shy(def.name)}</span>
      <span class="bc">${RES.filter((r) => cost[r]).map((r) => `<span>${resImg(r, '')}${fmt(cost[r])}</span>`).join('')}</span>
    </button>`;
  }).join('');
}

// ---------- tabbladen onder de stad: mijn leger en bouwadvies ----------

// Hoeveel soldaten van elke soort en waar: thuis, in je gebied (groepen in het veld), onderweg op de wereldkaart of
// bij een bondgenoot (away), en in opleiding (train, telt niet mee in het totaal). Dorpelingen niet.
export function armySummary(live, data) {
  const rows = new Map();
  const add = (k, where, n) => {
    if (!(n > 0) || k === 'villager' || !UNITS[k]) return;
    let r = rows.get(k);
    if (!r) { r = { k, home: 0, field: 0, away: 0, train: 0, total: 0 }; rows.set(k, r); }
    r[where] += n;
    if (where !== 'train') r.total += n;
  };
  for (const [k, n] of Object.entries(live.units || {})) add(k, 'home', n);
  for (const g of live.field || []) for (const [k, n] of Object.entries(g.units || {})) add(k, 'field', n);
  for (const m of (data && data.marches) || []) if (m.own && m.units) for (const [k, n] of Object.entries(m.units)) add(k, 'away', n);
  for (const sp of (data && data.mySupport) || []) for (const [k, n] of Object.entries(sp.units || {})) add(k, 'away', n);
  if (data && data.myHill) for (const [k, n] of Object.entries(data.myHill.units || {})) add(k, 'away', n); // in de heuvelstad
  for (const q of (data && data.quests && data.quests.cur) || []) for (const t of q.troops || []) if (data.me && t.playerId === data.me.id) for (const [k, n] of Object.entries(t.units)) add(k, 'away', n); // op het veld (Slag om de Vallei)
  for (const q of Object.values(live.queues || {})) for (const it of q) add(it.unit, 'train', it.n - it.done);
  const order = (k) => { const i = ARMY_UNITS.indexOf(k); return i < 0 ? 99 : i; };
  return [...rows.values()].sort((a, b) => order(a.k) - order(b.k));
}

const ARMY_WHERE = [['home', 'thuis'], ['field', 'in je gebied'], ['away', 'onderweg of elders'], ['train', 'in opleiding']];

// ---------- waar is je leger? ----------
// Elk leger dat niet thuis is: onderweg op de wereldkaart (aanval, verkenning, versterking, tegemoet, op de terugweg), bij een
// bondgenoot, in de heuvelstad, of als groep soldaten in je eigen gebied. act = de knop om het terug te halen (null: kan niet,
// bv. al op de terugweg of midden in een veldslag); go = waar het staat (tik op het kaartje: de kaart erheen).
const soldierCount = (u) => Object.entries(u || {}).reduce((a, [k, n]) => a + (k !== 'villager' && UNITS[k] && n > 0 ? n : 0), 0);

export function awayArmies(app, live) {
  const d = app.data;
  const now = app.now();
  const out = [];
  const ms = (d.marches || []).filter((m) => m.own && m.units && soldierCount(m.units)).sort((a, b) => a.arriveAt - b.arriveAt);
  for (const m of ms) {
    const [ic, nm] = KIND[m.kind] || ['flag', 'Leger'];
    const to = m.to.kind === 'march' ? 'open veld' : m.to.name;
    const a = { key: `m${m.id}`, units: m.units, n: soldierCount(m.units), go: { what: 'march', id: m.id }, act: null, end: null };
    if (m.status === 'back') Object.assign(a, { icon: 'home', tone: 'back', label: 'Op de terugweg', dest: `van ${to}`, note: 'thuis over', end: m.arriveAt });
    else if (m.status === 'battle') Object.assign(a, { icon: ic, tone: 'fight', label: `${nm}: veldslag`, dest: to, note: 'veldslag bezig' });
    else {
      const soon = m.arriveAt > now;
      Object.assign(a, { icon: ic, tone: m.kind, label: nm, dest: to, note: soon ? 'aankomst over' : 'komt nu aan', end: soon ? m.arriveAt : null });
      if (soon && RECALL_KINDS.includes(m.kind)) a.act = { action: 'turnback', id: m.id, label: m.fought ? 'Terugkeren' : 'Terugroepen' };
    }
    out.push(a);
  }
  for (const sp of d.mySupport || []) {
    out.push({ key: `s${sp.id}`, icon: 'team', tone: 'support', label: 'Bij een bondgenoot', dest: sp.host, note: 'verdedigt mee', units: sp.units, n: soldierCount(sp.units),
      act: { action: 'recall', id: sp.id, label: 'Terugroepen' }, go: { what: 'town', x: sp.x, y: sp.y } });
  }
  if (d.myHill) {
    out.push({ key: 'hill', icon: 'crown', tone: 'hill', label: 'Heuvelstad', dest: d.myHill.name, note: 'verdedigt mee', units: d.myHill.units, n: soldierCount(d.myHill.units),
      act: { action: 'hillRecall', label: 'Terugroepen' }, go: { what: 'hill' } });
  }
  const mf = myField(app);
  if (mf) {
    out.push({ key: 'quest', icon: 'swords', tone: 'hill', label: 'Slag om de Vallei', dest: mf.q.status === 'open' ? 'wacht op het veld' : 'in de slag', note: mf.q.status === 'open' ? 'slag over' : '', end: mf.q.status === 'open' ? mf.q.startAt : null,
      units: mf.units, n: soldierCount(mf.units), act: mf.q.status === 'open' ? { action: 'questRecall', label: 'Terugroepen' } : null, go: { what: 'quest', id: mf.q.id } });
  }
  for (const g of live.field || []) {
    const n = soldierCount(g.units);
    if (!n) continue;
    const moving = g.pending && now < g.t1;
    const home = moving && g.order && g.order.type === 'home';
    const dest = home ? 'keert terug' : g.fight ? 'vecht' : moving ? 'onderweg' : 'wacht op een bevel';
    out.push({ key: `g${g.id}`, icon: 'map', tone: 'field', label: 'In je gebied', dest, note: home ? 'thuis over' : moving ? 'aankomst over' : '', units: g.units, n,
      end: moving ? g.t1 : null, act: home ? null : { action: 'fieldHome', id: g.id, label: g.fight ? 'Terugtrekken' : 'Naar huis' }, go: { what: 'field', id: g.id } });
  }
  return out;
}

// Versterking van anderen voor jouw stad: wie er al staat (rij in supportHere, knop Terugsturen = venster om te kiezen
// welke troepen naar huis gaan) en wie onderweg is (mars van een clanlid naar je stad; terugroepen kan enkel de eigenaar).
export function guestArmies(app) {
  const d = app.data;
  const now = app.now();
  const out = [];
  for (const s of d.supportHere || []) {
    const n = soldierCount(s.units);
    if (!n) continue;
    out.push({ key: `h${s.id}`, icon: 'team', tone: 'guest', label: 'In je stad', what: 'Versterking in je stad', dest: `van ${s.player}`, note: 'verdedigt je stad', units: s.units, n,
      end: null, act: { action: 'sendBack', id: s.id, label: 'Terugsturen' }, go: null });
  }
  const town = d.town && d.town.id;
  const coming = (d.marches || []).filter((m) => !m.own && m.kind === 'support' && m.status === 'out' && m.to.kind === 'town' && m.to.id === town && m.units && soldierCount(m.units))
    .sort((a, b) => a.arriveAt - b.arriveAt);
  for (const m of coming) {
    const soon = m.arriveAt > now;
    out.push({ key: `c${m.id}`, icon: 'shield', tone: 'guest', label: 'Op komst', what: 'Versterking op komst', dest: `van ${m.player}`, note: soon ? 'aankomst over' : 'komt nu aan', units: m.units,
      n: soldierCount(m.units), end: soon ? m.arriveAt : null, act: null, go: { what: 'march', id: m.id } });
  }
  return out;
}

// wanneer: 'aankomst over 12:34' (de tekst valt weg op een smalle strook, de tijd blijft)
const awayWhen = (app, a) => (a.end ? `<span class="aw-note">${a.note} </span><span data-end="${a.end}">${fmtDuration(a.end - app.now())}</span>` : `<span class="aw-note">${a.note}</span>`);

// de troepen van een leger als kleine figuurtjes met een getal (hooguit `max` soorten, de rest als +n)
function unitChips(units, team, max = 3) {
  const ks = ARMY_UNITS.filter((k) => units[k] > 0);
  const rest = ks.slice(max).reduce((a, k) => a + units[k], 0);
  return ks.slice(0, max).map((k) => `<span class="uc" title="${esc(uName(k))}"><img src="${unitThumb(k, team)}" alt="">${fmt(units[k])}</span>`).join('')
    + (rest ? `<span class="uc more">+${fmt(rest)}</span>` : '');
}

const awayGo = (a) => Object.entries(a.go).map(([k, v]) => `data-${k}="${esc(String(v))}"`).join(' ');
const awayBtn = (app, a, cls = 'small') => (a.act ? `<button class="btn ${cls}" data-action="${a.act.action}"${a.act.id != null ? ` data-id="${a.act.id}"` : ''} ${app.canAct ? '' : 'disabled'}>${icon('home')} ${a.act.label}</button>` : '');

// kaartje in de strook Mijn leger: wat, waar, hoeveel, wanneer en de knop om het terug te halen
// (zonder `go`, bv. versterking die al in je stad staat: geen tik op het kaartje, enkel de knop)
function awayCardHtml(app, a, team) {
  const tap = a.go ? `data-action="armyGo" ${awayGo(a)}` : '';
  return `<div class="bcard away tone-${a.tone}${a.go ? '' : ' still'}" ${tap} title="${esc(`${a.what || a.label}: ${a.dest} · ${unitsText(a.units)}.${a.go ? ' Tik om te tonen waar.' : ''}`)}">
    <span class="aw-k">${icon(a.icon)}<span>${esc(a.label)}</span></span>
    <span class="aw-d">${esc(a.dest)}</span>
    <span class="aw-u"><b class="aw-n">${fmt(a.n)}</b>${unitChips(a.units, team)}</span>
    <span class="aw-w">${awayWhen(app, a)}</span>
    ${a.act ? awayBtn(app, a, 'tiny') : ''}
  </div>`;
}

// versterking van anderen voor je stad (in de strook Mijn leger, na je eigen legers): hoeveel in totaal, dan een kaartje per speler
function guestCardsHtml(app, team) {
  const guests = guestArmies(app);
  if (!guests.length) return '';
  const here = guests.filter((a) => a.act).reduce((s, a) => s + a.n, 0);
  const coming = guests.filter((a) => !a.act).reduce((s, a) => s + a.n, 0);
  const head = `<div class="bcard static wide army-sum guest-sum"><span class="bn">${icon('team')} Versterking</span>
    <span class="as-grid">${here ? `<span class="as guest">${icon('shield')}<b>${fmt(here)}</b>in je stad</span>` : ''}${coming ? `<span class="as coming">${icon('flag')}<b>${fmt(coming)}</b>op komst</span>` : ''}</span>
    <span class="where"><span>van je bondgenoten</span></span></div>`;
  return head + guests.map((a) => awayCardHtml(app, a, team)).join('') + '<span class="bb-sep" aria-hidden="true"></span>';
}

export function armyBarHtml(app, live) {
  const rows = armySummary(live, app.data);
  const team = app.data.team.color;
  if (!rows.length) return `<div class="bb-note">${icon('swords')} Je hebt nog geen soldaten. Train ze in de kazerne, de schietbaan of de stal.</div>${guestCardsHtml(app, team)}`;
  const sum = (f) => rows.reduce((a, r) => a + r[f], 0);
  const away = awayArmies(app, live);
  // bovenaan: thuis en weg als twee grote getallen (gebied en opleiding enkel als er iets is)
  const stat = (cls, ic, n, l) => `<span class="as ${cls}">${icon(ic)}<b>${fmt(n)}</b>${l}</span>`;
  const head = `<div class="bcard static wide army-sum"><span class="bn">${icon('swords')} Mijn leger <b class="as-total">${fmt(sum('total'))}</b></span>
    <span class="as-grid">${stat('home', 'home', sum('home'), 'thuis')}${stat('away', 'flag', sum('away') + sum('field'), 'weg')}</span>
    ${sum('field') || sum('train') ? `<span class="where">${[sum('field') && `waarvan ${fmt(sum('field'))} in je gebied`, sum('train') && `+${fmt(sum('train'))} in opleiding`].filter(Boolean).map((t) => `<span>${t}</span>`).join('')}</span>` : ''}</div>`;
  const awayHtml = away.length ? `${away.map((a) => awayCardHtml(app, a, team)).join('')}<span class="bb-sep" aria-hidden="true"></span>` : '';
  return head + awayHtml + guestCardsHtml(app, team) + rows.map((r) => {
    const parts = ARMY_WHERE.filter(([f]) => r[f]).map(([f, l]) => `${fmt(r[f])} ${l}`);
    const short = [r.home && `${fmt(r.home)} thuis`, r.field && `${fmt(r.field)} veld`, r.away && `${fmt(r.away)} weg`].filter(Boolean).join(' · ');
    return `<div class="bcard static unit" title="${esc(`${uName(r.k)}: ${parts.join(', ')}`)}">
      ${r.train ? `<span class="cnt">+${fmt(r.train)}</span>` : ''}
      <img src="${unitThumb(r.k, team)}" alt="">
      <span class="bn">${shy(uName(r.k))}</span>
      <b class="bnum">${fmt(r.total)}</b>
      <span class="where">${short || 'in opleiding'}</span>
    </div>`;
  }).join('') + (rows.some((r) => r.home) || villDismissable(live) ? `<button class="bcard dismiss-card" data-action="dismissOpen" title="Troepen of dorpelingen die thuis zijn ontslaan: plaats in je bevolking">
      ${icon('minus')}<span class="bn">Ontslaan</span><span class="where">plaats maken</span></button>` : '');
}

// Welke gebouwen kan je in dit tijdperk nog verbeteren? Gelijke gebouwen (soort + niveau) samen. err = waarom het nu
// (nog) niet kan (geen bouwer vrij, te weinig grondstoffen, ...) of null. Wat nu kan eerst, dan het stadscentrum,
// dan wat het minst tekort komt.
export function upgradeAdvice(live) {
  const busyIds = new Set(live.builds.map((j) => j.bid));
  const a = age(live);
  const groups = new Map();
  for (const b of live.buildings) {
    const def = BUILDINGS[b.type];
    if (!def || busyIds.has(b.id) || b.level >= def.maxLevel) continue;
    if (b.level < 1 && b.type !== 'wall') continue; // (een nieuw gebouw staat altijd in de bouwlijst)
    const to = b.level + 1;
    if (a < levelAge(b.type, to)) continue;
    const key = `${b.type}|${b.level}`;
    let g = groups.get(key);
    if (!g) {
      const cost = upgradeCost(live, b, to);
      if (!cost) continue;
      let short = 0;
      for (const r of RES) short += Math.max(0, (cost[r] || 0) - (live.res[r] || 0));
      g = { type: b.type, level: b.level, to, ids: [], cost, short, err: checkUpgrade(live, b.id) };
      groups.set(key, g);
    }
    g.ids.push(b.id);
  }
  const costSum = (c) => RES.reduce((t, r) => t + (c[r] || 0), 0);
  return [...groups.values()].sort((x, y) => (!!x.err - !!y.err) || ((y.type === 'tc') - (x.type === 'tc')) || (x.short - y.short) || (costSum(x.cost) - costSum(y.cost)));
}

// gebouwen die je in dit tijdperk kan zetten maar nog helemaal niet hebt (bv. een nieuw gebouw van een nieuw tijdperk)
export function newBuildAdvice(live) {
  const a = age(live);
  const out = [];
  for (const type of BUILD_ORDER) {
    const def = BUILDINGS[type];
    if (!def || def.placeable === false || a < def.age || findType(live, type).length) continue;
    const cost = levelCost(type, 1);
    let short = 0;
    for (const r of RES) short += Math.max(0, (cost[r] || 0) - (live.res[r] || 0));
    out.push({ type, cost, short, err: checkBuild(live, type) });
  }
  return out.sort((x, y) => (!!x.err - !!y.err) || (x.short - y.short));
}

// hoeveel gebouwen je nu meteen kan verbeteren of nieuw zetten (voor het bolletje op het tabblad)
export const adviceReady = (live) => upgradeAdvice(live).reduce((n, g) => n + (g.err ? 0 : g.ids.length), 0)
  + newBuildAdvice(live).filter((g) => !g.err).length;

const upName = (type, to) => (type === 'tc' ? `${AGES[to].short}tijd` : BUILDINGS[type].name);

export function adviceBarHtml(app, live) {
  const team = app.data.team.color;
  const builds = [...live.builds].sort((x, y) => x.end - y.end);
  const max = maxBuilds(live);
  const free = Math.max(0, max - builds.length);
  // eerst de bouwers: hoeveel bezig en vrij, dan elke lopende bouw als kaartje (tik = naar het gebouw)
  let html = `<div class="bcard static wide builders ${free ? 'has-free' : ''}"><span class="bn">${icon('hammer')} Bouwers</span><b class="bnum">${builds.length}/${max}</b>
    <span class="where"><span>${builds.length ? 'bezig' : 'niemand bezig'}</span>${free ? `<span class="free">${free === 1 ? '1 bouwer' : `${free} bouwers`} vrij</span>` : '<span>allemaal bezig</span>'}</span></div>`;
  for (const j of builds) {
    const b = live.buildings.find((x) => x.id === j.bid);
    if (!b) continue;
    const name = b.type === 'tc' ? `${AGES[j.to].short}tijd` : BUILDINGS[b.type].name;
    html += `<button class="bcard job" data-action="adviceGo" data-id="${b.id}" title="${esc(`${name}${b.type === 'tc' ? '' : ` → niveau ${j.to}`}: naar het gebouw`)}">
      <span class="cnt">${icon('hammer')}</span>
      <img src="${buildingThumb(b.type, j.to, team)}" alt="">
      <span class="bn">${shy(name)}</span>
      <span class="lv">${b.type === 'tc' ? 'nieuw tijdperk' : `→ niveau ${j.to}`}</span>
      <span class="t" data-end="${j.end}">${fmtDuration(j.end - app.now())}</span>${bar(j.start, j.end)}
    </button>`;
  }
  for (const m of masonJobs(app, live)) {
    html += `<button class="bcard job" data-action="adviceGo" data-id="${live.buildings.find((x) => x.type === 'wall').id}" title="${esc(`${m.name}: naar de muur`)}">
      <span class="cnt">${icon('hammer')}</span>
      <img src="${buildingThumb('wall', Math.max(1, bLevel(live, 'wall')), team)}" alt="">
      <span class="bn">Metselaars</span>
      <span class="lv">${m.short}</span>
      <span class="t" data-end="${m.end}">${fmtDuration(m.end - app.now())}</span>${m.start ? bar(m.start, m.end) : ''}
    </button>`;
  }
  html += '<span class="bb-sep" aria-hidden="true"></span>';
  const list = upgradeAdvice(live);
  // nieuwe gebouwen die je nog niet hebt (tik = meteen plaatsen, zoals in het bouwmenu)
  const fresh = newBuildAdvice(live);
  const freshHtml = fresh.length ? `<span class="bb-sep" aria-hidden="true"></span>${fresh.map((g) => {
    const def = BUILDINGS[g.type];
    const title = g.err ? `${def.name}: ${g.err}` : `${def.name} (nieuw): ${def.desc} Tik om het te plaatsen.`;
    return `<button class="bcard adv new ${g.err ? 'poor' : 'ready'}" data-action="place" data-type="${g.type}" title="${esc(title)}">
      <span class="cnt newtag">nieuw</span>
      <img src="${buildingThumb(g.type, 1, team)}" alt="">
      <span class="bn">${shy(def.name)}</span>
      <span class="lv">nog te bouwen</span>
      <span class="bc">${RES.filter((r) => g.cost[r]).map((r) => `<span class="${(live.res[r] || 0) + 1e-6 < g.cost[r] ? 'no' : ''}">${resImg(r, '')}${fmt(g.cost[r])}</span>`).join('')}</span>
    </button>`;
  }).join('')}` : '';
  if (!list.length) return `${html}<div class="bb-note">${icon('star')} Alles staat op het hoogste niveau dat dit tijdperk toelaat.${age(live) < MAX_AGE ? ' Verbeter je stadscentrum voor een nieuw tijdperk.' : ''}</div>${freshHtml}`;
  return html + list.map((g) => {
    const n = g.ids.length;
    const title = `${BUILDINGS[g.type].name} van niveau ${g.level} naar ${g.to}${n > 1 ? ` (${n} gebouwen)` : ''}: ${g.err || 'kan nu!'} Tik om er naartoe te gaan.`;
    return `<button class="bcard adv ${g.err ? 'poor' : 'ready'}" data-action="adviceGo" data-type="${g.type}" data-level="${g.level}" title="${esc(title)}">
      ${n > 1 ? `<span class="cnt">×${n}</span>` : ''}
      <img src="${buildingThumb(g.type, g.to, team)}" alt="">
      <span class="bn">${shy(upName(g.type, g.to))}</span>
      <span class="lv">${g.type === 'tc' ? 'nieuw tijdperk' : `niveau ${g.level} → ${g.to}`}</span>
      <span class="bc">${RES.filter((r) => g.cost[r]).map((r) => `<span class="${(live.res[r] || 0) + 1e-6 < g.cost[r] ? 'no' : ''}">${resImg(r, '')}${fmt(g.cost[r])}</span>`).join('')}</span>
    </button>`;
  }).join('') + freshHtml;
}

// ---------- stadsoverzicht ----------
export const grown = (live) => toPlace(live).filter((b) => !isGift(b.type)); // (een geschenk van de Kerstman heeft zijn eigen kaartje)
// gebouwen die groter werden en opnieuw geplaatst moeten worden (gratis, meteen klaar)
function placeListHtml(live, team) {
  const list = grown(live);
  return list.map((b) => {
    const z = BUILDINGS[b.type].size;
    return `<div class="row"><img src="${buildingThumb(b.type, Math.max(1, b.level), team, live.civ)}" alt=""><span class="grow"><b>${BUILDINGS[b.type].name}</b> (niveau ${b.level})<br>
      <span class="small muted">nu ${z}x${z} tegels</span></span><button class="btn small primary" data-action="placeNext" data-id="${b.id}">${icon('move')} Plaatsen</button></div>`;
  }).join('');
}

export function grewHtml(live, team) {
  const list = grown(live);
  return `<h2>${icon('move')} Gebouwen zijn groter geworden</h2>
    <p class="desc">Het <b>Adelshof</b> neemt nu <b>2x2 tegels</b> in, de <b>kathedraal</b> en het monument <b>3x3</b>
    (net als eerder de kazerne, schietbaan, stal, markt, belegwerkplaats, academie, het gildehuis en de bouwloods: 2x2).
    Ze zijn ook opnieuw ontworpen.</p>
    ${list.length ? `<p>${list.length === 1 ? 'Dit gebouw past' : 'Deze gebouwen passen'} niet meer op ${list.length === 1 ? 'zijn' : 'hun'} plek. Zet ${list.length === 1 ? 'het' : 'ze'}
    opnieuw neer: dat is <b>gratis en meteen klaar</b>, zonder bouwtijd. Tot dan ${list.length === 1 ? 'werkt het' : 'werken ze'} gewoon verder.</p>
    <div class="card grew-list">${placeListHtml(live, team)}</div>
    <div class="actions"><button class="btn primary big" data-action="placeNext">${icon('move')} Nu plaatsen</button><button class="btn" data-action="closeModal">Later</button></div>`
    : '<p>Al je gebouwen passen nog op hun plek.</p>'}`;
}

// Zit de taak die je voor nieuwe dorpelingen koos vol, zeg dan waar ze wel heen gaan en hoe je plaats bijmaakt
const MORE_ROOM = { food: 'een boerderij', wood: 'een houthakkerskamp', stone: 'een steengroeve', gold: 'een goudmijn', fish: 'een bootje' };
function rallyNoteHtml(live, alloc, jobs, sl, idle) {
  const name = (k) => (k === 'fish' ? 'Vissen' : RES_NAMES[k]);
  const want = jobs.includes(live.rally) ? live.rally : null; // null = automatisch
  const to = newVillagerJob({ ...live, villagers: alloc });
  if (!to) return idle > 0 ? '' : '<p class="small muted rally-note">Alle werkplekken zijn bezet: nieuwe dorpelingen hebben pas werk als je plaats bijmaakt.</p>';
  if (!want || to === want) return '';
  return `<p class="small muted rally-note">${name(want)} zit vol (${alloc[want] || 0}/${sl[want]}): nieuwe dorpelingen gaan zolang naar <b>${name(to)}</b>. Meer plaats krijg je met ${MORE_ROOM[want]}${want === 'fish' ? '' : ' (bouwen of verbeteren)'}.</p>`;
}

export function townOverviewHtml(app, live) {
  const d = app.data;
  const sl = slots(live);
  const r = rates(live, d.world.speed);
  const total = homeVillagers(live);
  const away = totalVillagers(live) - total;
  const alloc = app.pendingAlloc || live.villagers;
  const harbor = bLevel(live, 'harbor') > 0;
  const jobs = harbor ? JOBS : RES; // vissers enkel met een havenhuis
  const assigned = JOBS.reduce((a, k) => a + (alloc[k] || 0), 0);
  const idle = total - assigned;
  const canAct = app.canAct;
  const a = age(live);
  const wall = live.buildings.find((b) => b.type === 'wall');

  let html = `<div class="ph"><img class="thumb" src="${buildingThumb('tc', a, d.team.color)}" alt="">
    <div><h2>${esc(d.town.name)}</h2><div class="lvl">${AGES[a].name}${live.civ ? ` · <span class="civ-tag">${civEmblem(live.civ, 14)} ${civName(live.civ)}</span>` : ''}</div>
    <div class="small muted">Positie (${d.town.x}, ${d.town.y}) · <span class="pill" style="background:${d.team.color}">${esc(d.team.name)}</span></div></div></div>`;

  html += xmasCardHtml(app, live);
  if (grown(live).length) {
    html += `<div class="card clan-ask grew-list"><h3>${icon('move')} Opnieuw plaatsen (gratis)</h3>
      <p class="small muted" style="margin:0 0 4px">Deze gebouwen werden groter en passen niet meer op hun plek. Ze werken gewoon verder tot je ze neerzet.</p>
      ${placeListHtml(live, d.team.color)}</div>`;
  }
  html += titleCardHtml(app);
  html += relicCardHtml(app);
  html += myBuffsHtml(app, live);
  html += loyaltyCardHtml(app, live);
  html += bonusCardHtml(app, live);
  html += `<div class="card"><h3>${icon('people')} Dorpelingen <span class="right">${total + away} totaal · ${idle} vrij${away ? ` · ${away} op pad` : ''}</span></h3>`;
  const fishRate = (n) => n * FISH.rate * (1 + 0.1 * (a - 1)) * d.world.speed * (1 + boost(live).food) * fishMult(live);
  for (const k of jobs) {
    const nm = k === 'fish' ? 'Vissers' : RES_NAMES[k];
    const per = k === 'fish' ? `${alloc.fish || 0}/${sl.fish} op ${boatsReady(live)} bootje${boatsReady(live) === 1 ? '' : 's'} · +${fmt(fishRate(alloc.fish || 0))}/u`
      : `${alloc[k]}/${sl[k]} plaatsen · +${fmt(k === 'food' ? r.food - fishRate(live.villagers.fish || 0) : r[k])}/u`;
    html += `<div class="vrow"><img src="${ICON[k]}" alt="">
      <div class="nm">${nm}<small>${per}</small></div>
      <div class="stepper">
        <button data-action="vill" data-res="${k}" data-d="-5" ${!canAct || !(alloc[k] > 0) ? 'disabled' : ''} title="-5">«</button>
        <button data-action="vill" data-res="${k}" data-d="-1" ${!canAct || !(alloc[k] > 0) ? 'disabled' : ''}>−</button>
        <b>${alloc[k] || 0}</b>
        <button data-action="vill" data-res="${k}" data-d="1" ${!canAct || idle <= 0 || (alloc[k] || 0) >= sl[k] ? 'disabled' : ''}>+</button>
        <button data-action="vill" data-res="${k}" data-d="5" ${!canAct || idle <= 0 || (alloc[k] || 0) >= sl[k] ? 'disabled' : ''} title="+5">»</button>
      </div><span></span></div>`;
  }
  html += `<div class="row small" style="margin-top:8px"><span class="grow muted">Nieuwe dorpelingen gaan naar</span>
    <select class="field" data-change="rally" ${canAct ? '' : 'disabled'} style="width:auto">
      ${[['auto', 'Automatisch'], ...jobs.map((k) => [k, k === 'fish' ? 'Vissen' : RES_NAMES[k]])].map(([v, n]) => `<option value="${v}" ${live.rally === v ? 'selected' : ''}>${n}</option>`).join('')}
    </select></div>
    ${rallyNoteHtml(live, alloc, jobs, sl, idle)}
    ${idle > 0 ? `<p class="req">${idle} dorpeling(en) doen niets! Bouw werkplaatsen (boerderij, kampen) of verdeel ze.</p>` : ''}
    ${villDismissable(live) ? `<div class="actions"><button class="btn small" data-action="dismissOpen" data-first="vill" ${canAct ? '' : 'disabled'} title="Plaats maken in je bevolking, bv. voor soldaten">${icon('minus')} Dorpelingen ontslaan</button></div>` : ''}
  </div>`;

  html += fieldCardHtml(app, live);
  html += queuesHtml(app, live);

  // je leger: wie thuis is, en waar de rest zit (onderweg, bij een bondgenoot, in de heuvelstad, in je gebied) met een knop om
  // het terug te halen (je troepen bij een bondgenoot en in de heuvelstad stonden vroeger bij 'Versterkingen')
  const units = ARMY_UNITS.filter((k) => live.units[k]);
  const homeN = units.reduce((s, k) => s + live.units[k], 0);
  const gone = awayArmies(app, live);
  const awayN = gone.reduce((s, a) => s + a.n, 0);
  html += `<div class="card army-card"><h3>${icon('shield')} Leger <span class="right"><span class="ac-home">${fmt(homeN)} thuis</span>${awayN ? ` · <span class="ac-away">${fmt(awayN)} weg</span>` : ''}</span></h3>`;
  html += units.length ? `<div class="unitgrid">${units.map((k) => `<div class="ucell"><img src="${unitThumb(k, d.team.color)}" alt=""><b>${fmt(live.units[k])}</b>${uName(k)}</div>`).join('')}</div>
    <div class="actions"><button class="btn small" data-action="dismissOpen" ${canAct ? '' : 'disabled'} title="Plaats maken in je bevolking">${icon('minus')} Troepen ontslaan</button></div>`
    : `<p class="empty">${awayN ? 'Er zijn geen soldaten thuis.' : 'Nog geen soldaten. Bouw een kazerne!'}</p>`;
  if (gone.length) {
    html += `<div class="away-list"><div class="small muted">${icon('flag')} Niet thuis</div>${gone.map((a) => {
      return `<div class="row small away-row tone-${a.tone}"><span class="aw-ic">${icon(a.icon)}</span>
        <span class="grow"><span class="aw-h"><span><b>${esc(a.label)}</b> · ${esc(a.dest)}</span><b class="aw-n">${fmt(a.n)}</b></span>
        <span class="muted">${unitsText(a.units)}</span>${a.note || a.end ? `<span class="aw-w">${awayWhen(app, a)}</span>` : ''}</span>
        <span class="aw-btns"><button class="btn small" data-action="armyGo" ${awayGo(a)} title="Toon waar dit leger is">${icon('target')} Toon</button>${awayBtn(app, a)}</span></div>`;
    }).join('')}</div>`;
  }
  html += '</div>';

  if (d.supportHere.length) {
    html += `<div class="card"><h3>${icon('team')} Versterking in je stad</h3>`;
    for (const s of d.supportHere) {
      html += `<div class="row small"><span class="grow">Van <b>${esc(s.player)}</b>: ${unitsText(s.units)}</span>
        <button class="btn small" data-action="sendBack" data-id="${s.id}" ${canAct ? '' : 'disabled'}>${icon('home')} Terugsturen</button></div>`;
    }
    html += '</div>';
  }

  html += `<div class="card"><h3>${icon('castle')} Verdediging</h3>
    <dl class="kv"><dt>Stadsmuur</dt><dd>${wall.level ? `niveau ${wall.level} · ${(live.walls || []).length || live.wq ? `${wallEnclosed(live) ? 'gesloten' : 'nog open'}${live.wq ? ', in aanbouw' : ''}` : 'nog geen muren'}` : 'geen'}</dd>
    <dt>Wachttorens</dt><dd>${findType(live, 'tower').filter((b) => b.level).length}</dd>
    <dt>Verborgen in opslag</dt><dd>${fmt(protectAmount(live))} per grondstof</dd>
    ${live.terr ? `<dt>Barbarenkamp</dt><dd>${campText(live, app.now())}</dd>` : ''}</dl>
    <div class="actions"><button class="btn" data-action="selectWall">Stadsmuur bekijken</button></div></div>`;
  // meldingen op je gsm (aanval op je stad, bouwer vrij, ...): ook hier, niet enkel bij de wereldkaart
  html += pushCardHtml(app);
  return html;
}

// wat weet je over het barbarenkamp?
function campText(live, now) {
  const c = territory(live.terr.seed).camp;
  if (!c) return 'geen';
  if (!exHas(exploredNow(live, now), Math.floor(c.x), Math.floor(c.y))) return 'nog niet gevonden';
  if (!campAlive(live, now)) return `verwoest (herbouwd over <span data-end="${live.terr.camp.down}"></span>)`;
  const raid = raidNow(live);
  const grow = campGrowth(live, now);
  const more = grow > 1.04 ? `, ${Math.round((grow - 1) * 100)}% sterker dan eerst` : '';
  if (raid && !raid.battle) return `ongeveer ${Math.max(1, campSize(live))} barbaren${more}. <b>${raid.n} van hen trekken naar je dorp!</b>`;
  return `ongeveer ${Math.max(1, campSize(live))} barbaren${more}. Kans op een overval: ${raidRisk(live, now)}`;
}

// hoe groot is de kans dat de barbaren binnenkort je dorp overvallen? (groeit zolang je hun kamp met rust laat)
export function raidRisk(live, now) {
  const p = raidChance(live, now);
  return p >= 0.3 ? 'groot' : p >= 0.12 ? 'gemiddeld' : 'klein';
}

// keuzevenster: de barbaren trekken naar je dorp (15 minuten om de slag zelf te spelen)
export function raidAskHtml(live, raid, now) {
  const left = Math.max(0, Math.ceil((raid.at - now) / 1000));
  const men = countUnits(soldiers(live.units)); // (verkenners en spionnenvangers verdedigen niet)
  const wall = bLevel(live, 'wall'); const towers = findType(live, 'tower').length;
  const def = [men ? `${men} soldaten thuis` : 'geen soldaten thuis', wall ? `muur niveau ${wall}` : 'geen muur', towers ? `${towers} ${towers === 1 ? 'toren' : 'torens'}` : ''].filter(Boolean).join(' · ');
  return `<div class="bt-ask-card" role="dialog" aria-modal="true">
    <div class="bt-ask-crest">${icon('swords')}</div>
    <h2>${raid.n} barbaren vallen je dorp aan!</h2>
    <p>Ze verzamelen bij hun kamp en trekken dan naar je stad. Verdedig je dorp zelf: zet je schutters op de muur en je soldaten
    voor de poort. Of laat je soldaten, muur en torens het gevecht automatisch uitvechten.</p>
    <p class="small"><b>Jouw verdediging:</b> ${def}</p>
    <div class="bt-ask-btns">
      <button class="btn primary big" data-bact="raid" data-mode="manual"${men ? '' : ' disabled'}>${icon('flag')} Zelf verdedigen</button>
      <button class="btn big" data-bact="raid" data-mode="auto">${icon('hourglass')} Automatisch</button>
    </div>
    ${men ? '' : '<p class="small muted">Zelf verdedigen kan enkel met soldaten thuis.</p>'}
    <p class="small muted">Nog <b data-askend="${raid.at}">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b> om te kiezen, daarna verloopt het gevecht automatisch.</p>
  </div>`;
}

// waar is een groep in het veld mee bezig?
export function groupStatus(live, g, now, speed = 0) {
  const o = g.order ? g.order.type : null;
  if (g.fight) {
    const f = ((live.terr && live.terr.fights) || []).find((x) => x.id === g.fight); const foe = f && f.foe.type === 'boar' ? beastOf(live.civ).het : 'de barbaren';
    return g.mv ? `wijkt uit voor ${foe}` : `vecht met ${foe}`;
  }
  if (g.pending && now < g.t1) {
    const eta = ` <span class="muted">(<span data-end="${g.t1}"></span>)</span>`;
    if (o === 'home') return `keert terug naar huis${eta}`;
    if (o === 'boar') return `op jacht naar ${beastOf(live.civ).een}${eta}`;
    if (o === 'prey') return `op weg om ${beastOf(live.civ).het} te slachten${eta}`;
    if (o === 'deer') return `op weg om het rendier te bevrijden${eta}`;
    if (o === 'camp') return `trekt naar het barbarenkamp${eta}`;
    if (o === 'chop') return `op weg om een boom te kappen${eta}`;
    if (o === 'gather') { const d = depositById(live, g.order.id); return `op weg naar ${d ? WILD.deposits[d.kind].name.toLowerCase() : 'een bron'}${eta}`; }
    return `onderweg${eta}`;
  }
  if (g.work && g.work.type === 'chop') return `kapt een boom <span class="muted">(<span data-end="${g.work.end}"></span>)</span>`;
  if (g.work && g.work.type === 'cut') return `slacht ${beastOf(live.civ).het} <span class="muted">(<span data-end="${g.work.end}"></span>)</span>`;
  if (g.work && g.work.type === 'gather') {
    const d = depositById(live, g.work.id);
    if (d) {
      const res = WILD.deposits[d.kind].res;
      if (!speed) return `verzamelt ${RES_NAMES[res].toLowerCase()} · nog ${fmt(depLeft(live, d))}`;
      // opbrengst van deze groep; 'leeg over' rekent met iedereen die aan deze bron werkt
      const info = depositInfo(live, d, speed);
      return `verzamelt ${RES_NAMES[res].toLowerCase()} · +${fmt(gatherPerHour(live, speed)(res) * (g.units.villager || 0))}/u<br>`
        + `nog ${fmt(Math.ceil(info.left))} van ${fmt(info.total)}${info.end ? ` · leeg over <span data-end="${info.end}">${fmtDuration(info.end - live.t)}</span>` : ''}`;
    }
  }
  return 'wacht op een opdracht';
}

// Gedode dieren die nog geslacht moeten worden (of al geslacht worden).
function preyHtml(app, live, now) {
  const list = territory(live.terr.seed).boars.filter((b) => preyLies(live, b.id, now));
  if (!list.length) return '';
  const B = beastOf(live.civ);
  return `<div class="field-deps"><div class="small muted">Gedood wild</div>${list.map((b) => {
    const g = (live.field || []).find((x) => (x.work && x.work.type === 'cut' && x.work.id === b.id) || (x.pending && x.order && x.order.type === 'prey' && x.order.id === b.id));
    return `<div class="row small dep-row">${resImg('food')}<span class="grow"><b>${B.name}</b> · +${fmt(WILD.boar.loot.food)} voedsel<br><span class="muted">${g ? groupStatus(live, g, now) : 'nog te slachten'}</span></span>
      ${g ? '' : `<button class="btn small green" data-action="preyCut" data-id="${b.id}" ${app.canAct ? '' : 'disabled'}>Slachten</button>`}
      <button class="btn small" data-action="preyShow" data-id="${b.id}" title="Toon op de kaart">${icon('target')}</button></div>`;
  }).join('')}</div>`;
}

// na hoeveel tijd groeit een lege bron terug? bv. '24 tot 48 uur' (in een snelle wereld '15 tot 30 minuten')
function regrowText(kind, speed) {
  const [a, b] = WILD.deposits[kind].regrow.map((h) => h / speed);
  return a >= 2 ? `${Math.round(a)} tot ${Math.round(b)} uur` : `${Math.max(1, Math.round(a * 60))} tot ${Math.max(1, Math.round(b * 60))} minuten`;
}

// De wilde bronnen die je al ontdekte: hoeveel er nog in zit (balk), wie er verzamelt en wanneer ze leeg is.
function depositsHtml(app, live, now) {
  const deps = territory(live.terr.seed).deposits;
  const ex = exploredNow(live, now);
  const found = deps.filter((d) => exHas(ex, Math.floor(d.x), Math.floor(d.y)));
  const bare = found.filter((d) => depLeft(live, d) <= 0);
  const growing = bare.map((d) => ({ d, g: depGrowth(live, d, now) })).filter((r) => r.g).sort((a, b) => a.g.at - b.g.at);
  const empty = bare.length - growing.length;
  let html = `<div class="field-deps"><div class="small muted">Bronnen in je gebied · ${found.length} van ${deps.length} ontdekt${growing.length ? `, ${growing.length} aan het groeien` : ''}${empty ? `, ${empty} op` : ''}</div>`;
  if (!found.length) return `${html}<p class="small muted" style="margin:2px 0 0">Verken je gebied: in de mist liggen goudaders, rotswanden, oude eikenbossen en bessenstruiken.</p></div>`;
  const coming = (d) => (live.field || []).filter((g) => g.pending && g.order && g.order.type === 'gather' && g.order.id === d.id)
    .reduce((n, g) => n + (g.units.villager || 0), 0);
  // eerst waar gewerkt wordt, dan waar dorpelingen naartoe lopen, dan de rest (zoals ontdekt)
  const rows = found.map((d) => ({ d, info: depositInfo(live, d, app.data.world.speed), coming: coming(d) }))
    .filter((r) => r.info.left > 0)
    .sort((a, b) => (b.info.n > 0) - (a.info.n > 0) || (b.coming > 0) - (a.coming > 0) || a.d.id - b.d.id);
  for (const { d, info, coming: n } of rows) {
    const res = WILD.deposits[d.kind].res;
    const pct = Math.max(2, Math.round((info.left / info.total) * 100));
    const coming = n;
    const who = info.n
      ? `<span class="good">${info.n} dorpeling${info.n === 1 ? '' : 'en'} · +${fmt(info.rate)}/u · leeg over <span data-end="${info.end}">${fmtDuration(info.end - live.t)}</span></span>`
      : coming ? `${coming} dorpeling${coming === 1 ? '' : 'en'} onderweg` : 'niemand aan het werk';
    html += `<div class="row small dep-row">${resImg(res)}<span class="grow"><b>${WILD.deposits[d.kind].name}</b> · nog ${fmt(Math.ceil(info.left))} van ${fmt(info.total)}
      <div class="bar dep-bar dep-${d.kind}"><i style="width:${pct}%"></i></div><span class="muted">${who}</span></span>
      <button class="btn small" data-action="depPick" data-id="${d.id}" title="Toon op de kaart">${icon('target')}</button></div>`;
  }
  for (const { d, g } of growing) { // leeg, maar het groeit terug (hout en voedsel)
    html += `<div class="row small dep-row">${resImg(WILD.deposits[d.kind].res)}<span class="grow"><b>${WILD.deposits[d.kind].name}</b> · leeg, groeit terug
      <div class="bar dep-bar dep-grow"><i style="width:${Math.max(2, Math.round(g.p * 100))}%"></i></div><span class="muted">weer ${fmt(depTotal(d))} over <span data-end="${g.at}">${fmtDuration(g.at - now)}</span></span></span>
      <button class="btn small" data-action="depPick" data-id="${d.id}" title="Toon op de kaart">${icon('target')}</button></div>`;
  }
  return `${html}</div>`;
}

// groepen die in je eigen gebied rondtrekken, en nieuwe groepen op pad sturen
function fieldCardHtml(app, live) {
  if (!live.terr) return '';
  const now = app.now();
  const groups = live.field || [];
  const canAct = app.canAct;
  let html = `<div class="card field-card"><h3>${icon('map')} Op pad in je gebied <span class="right">${groups.length}/${FIELD.maxGroups} groepen</span></h3>`;
  if (!groups.length) {
    const calm = app.views && app.views.town && app.views.town.calm; // rustige stad: geen figuren om aan te tikken
    html += `<p class="small muted" style="margin:0 0 6px">${calm
      ? 'Rustige stad: dorpelingen en soldaten zijn verborgen. Stel hieronder een groep samen, of houd de kaart ingedrukt om je hele leger te kiezen, en tik dan op de grond.'
      : 'Tik op een dorpeling of soldaat in je stad en daarna op de grond om hem te verplaatsen.'} Waar hij komt, verdwijnt de mist.
      Dorpelingen kunnen bomen kappen en bronnen ontginnen; soldaten jagen op ${beastOf(live.civ).many} en vallen barbaren aan.</p>`;
  }
  for (const g of groups) {
    const sel = app.selGroup === g.id;
    html += `<div class="row field-row${sel ? ' sel' : ''}"><span class="grow"><b>${esc(unitsText(g.units))}</b><br><span class="small">${groupStatus(live, g, now, app.data.world.speed)}</span></span>
      <button class="btn small" data-action="fieldPick" data-id="${g.id}" title="Kies en toon op de kaart">${icon('target')}</button>
      ${g.order && g.order.type === 'home' && g.pending ? '' : `<button class="btn small" data-action="fieldHome" data-id="${g.id}" ${canAct ? '' : 'disabled'}>${icon('home')} Naar huis</button>`}</div>`;
  }
  if (groups.length >= FIELD.maxGroups) html += `<p class="small muted">Meer dan ${FIELD.maxGroups} groepen kan niet. Groepen die naast elkaar staan, trekken vanzelf samen verder als er plaats nodig is.</p>`;
  if (canAct && groups.length < FIELD.maxGroups) {
    const home = FIELD_UNITS.filter((k) => live.units[k]);
    html += `<details class="field-send"><summary>${icon('plus')} Een groep samenstellen</summary><div class="field-send-body">`;
    html += `<div class="row small"><span class="grow">Dorpeling (kapt en ontgint)</span><button class="btn small" data-action="fieldVillager" ${homeVillagers(live) > 0 ? '' : 'disabled'}>Stuur 1</button></div>`;
    for (const k of home) {
      html += `<div class="row small"><img src="${unitThumb(k, app.data.team.color)}" alt="" class="ico"><span class="grow">${uName(k)} <span class="muted">(${fmt(live.units[k])} thuis)</span></span>
        <input class="field num" type="number" min="0" max="${live.units[k]}" value="0" data-field-unit="${k}" inputmode="numeric"></div>`;
    }
    html += home.length ? `<div class="actions"><button class="btn primary small" data-action="fieldSend">Soldaten op pad</button></div>` : '<p class="small muted">Geen soldaten thuis.</p>';
    html += '</div></details>';
  }
  html += preyHtml(app, live, now);
  html += depositsHtml(app, live, now);
  const log = (live.terr.log || []).slice(-5).reverse();
  if (log.length) {
    html += `<div class="field-log"><div class="small muted">Laatste gebeurtenissen</div>`;
    for (const e of log) {
      const bad = /lost/.test(e.kind);
      const rp = e.rp && e.t + REPLAY.ms > Date.now() ? ` <button class="btn small log-replay" data-action="raidReplay" data-id="${e.id}" title="Bekijk hoe de overval verliep">${icon('play')} Replay</button>` : '';
      html += `<div class="small log-row${bad ? ' bad' : ''}"><span class="muted">${new Date(e.t).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })}</span> ${esc(e.text)}${rp}</div>`;
    }
    html += '</div>';
  }
  return html + '</div>';
}

// vondsten rond de stad die je kan laten oogsten
function bonusCardHtml(app, live) {
  const nodes = live.nodes || [];
  if (!nodes.length && !(live.harvests || []).length) return '';
  let html = `<div class="card bonus-card"><h3>${icon('star')} Vondsten <span class="right">${nodes.length} rond je stad</span></h3>
    <p class="small muted" style="margin:0 0 6px">Klik op een dorpeling en dan op de vondst, of gebruik de knop. De dorpeling komt daarna terug naar zijn werk.</p>`;
  for (const n of nodes) {
    const def = BONUS.kinds[n.kind];
    const hv = (live.harvests || []).find((h) => h.node === n.id);
    const err = n.claimed ? null : checkHarvest(live, n.id);
    html += `<div class="row bonus-row">${n.xm ? icon('gift', 'ico') : `<img src="${ICON[n.res]}" alt="" class="ico">`}<span class="grow"><b>${def.name}</b><br><span class="small muted">+${fmt(n.amount)} ${RES_NAMES[n.res].toLowerCase()}</span></span>
      ${hv ? `<span class="small timer" data-end="${hv.end}"></span>` : `<button class="btn small primary" data-action="harvest" data-id="${n.id}" ${!app.canAct || err ? `disabled title="${esc(err || '')}"` : ''}>Oogsten</button>`}</div>`;
  }
  return html + '</div>';
}

export function unitsText(units) {
  const parts = Object.keys(units || {}).filter((k) => units[k] > 0 && UNITS[k]).map((k) => `${fmt(units[k])} ${k === 'catcher' ? catcherWord(myCiv, units[k]) : uLow(k)}`);
  return parts.length ? parts.join(', ') : '—';
}

function queuesHtml(app, live) {
  return buildQueueHtml(app, live) + researchQueueHtml(app, live) + trainQueueHtml(app, live.queues);
}

function researchQueueHtml(app, live) {
  const r = live.research;
  if (!r) return '';
  const U = UPGRADES[r.id];
  return `<div class="card"><h3>${icon('book')} Onderzoek</h3><div class="qitem"><span class="qicon">${icon(U ? 'star' : LINE_ICON[TECHS[r.id].line])}</span>
    <div><div class="nm">${U ? `${U.name}: elite-upgrade` : TECHS[r.id].name} <span class="muted small">(Academie)</span></div>${bar(r.start, r.end)}</div>${timer(r.end)}</div></div>`;
}

// ---------- trouw en vazallen ----------
const TRAIN_SLOW = `${Math.round(LOYALTY.trainSpeed * 100)}%`; // tempo van het trainen zolang de trouw niet vol is
// is deze stad (nog) vazal? until = 0: tot ze bevrijd wordt (oude vazallen hebben nog een einddatum)
const vasOn = (v, now) => !!(v && (!v.until || v.until > now));
export const loyBar = (v, cls = '', label = 'Trouw') => `<div class="loybar ${cls}" title="${label} ${Math.floor(v)}/100"><i style="width:${Math.max(0, Math.min(100, v))}%"></i><span>${Math.floor(v)}</span></div>`;

// Waarom kunnen edelmannen bij deze stad (t van de kaart) niets doen? null = ze kunnen er de trouw verlagen.
// Dezelfde regels als nobleBlock op de server (geen grens op de grootte van de stad).
export function nobleWhy(app, t) {
  const now = app.now();
  if (vasOn(t.vassal, now)) return 'deze stad is al vazal';
  if (t.shield && t.shield > now) return 'deze stad is net bevrijd';
  if ((app.data.vassals || []).length >= VASSAL.maxPerLord) return `je hebt al ${VASSAL.maxPerLord} vazallen`;
  return null;
}


function loyaltyCardHtml(app, live) {
  const d = app.data;
  const now = app.now();
  const v = loyalty(live);
  const vas = isVassal(live, now) ? live.vas : null;
  const mine = d.vassals || [];
  let html = '';
  if (vas) {
    html += `<div class="card vassal-card"><h3>${icon('crown')} Vazal van ${esc(vas.lname)}${vas.until ? ` <span class="right">nog ${timer(vas.until)}</span>` : ''}</h3>
      <p class="small" style="margin:0 0 6px">Je stad betaalt schatting: om de ${VASSAL.tributeMs / 3600000} uur vertrekt een karavaan met ${Math.round(VASSAL.tribute * 100)}% van je productie naar ${esc(vas.ltname || vas.lname)}.
      Je kan je heer en zijn clanleden niet aanvallen. Je leger traint op ${TRAIN_SLOW} van de gewone snelheid.</p>
      <p class="small muted" style="margin:0">${vas.until ? `Over <b>${timer(vas.until)}</b> ben je vanzelf vrij. ` : ''}Sneller vrij? Een <b>clanlid van jou</b> kan je bevrijden, door een aanval op ${esc(vas.ltname || vas.lname)} te winnen. Vrijkopen kan niet.</p></div>`;
  } else if (v < LOYALTY.max || (live.loyShield && live.loyShield > now)) {
    html += `<div class="card"><h3>${icon('crown')} Trouw van je volk</h3>${loyBar(v, v < 50 ? 'low' : '')}
      <p class="small muted" style="margin:6px 0 0">${v < LOYALTY.max ? `Edelmannen van een vijand hebben je volk opgestookt. ${live.unrest && live.unrest > now
        ? `<b>Onrust</b>: de trouw herstelt pas weer over ${timer(live.unrest)}, daarna met ${dec(loyaltyRegen(live))} per uur${loyaltyHelpers(live)}.`
        : `De trouw herstelt met ${dec(loyaltyRegen(live))} per uur${loyaltyHelpers(live)}.`} Bij 0 word je vazal.
      Tot de trouw weer ${LOYALTY.max} is, traint je leger op <b>${TRAIN_SLOW}</b> van de gewone snelheid (dorpelingen niet).` : ''}
      ${live.loyShield && live.loyShield > now ? `Je bent net bevrijd: nog ${timer(live.loyShield)} beschermd tegen edelmannen.` : ''}</p></div>`;
  }
  if (mine.length) {
    html += `<div class="card"><h3>${icon('crown')} Je vazallen <span class="right">${mine.length}/${VASSAL.maxPerLord}</span></h3>
      ${mine.map((m) => `<div class="row small"><span class="grow"><b>${esc(m.town)}</b> (${esc(m.player)})${m.until ? ` · vrij over ${timer(m.until)}` : ''}</span>
        <button class="btn small" data-action="mapTo" data-x="${m.x}" data-y="${m.y}" data-id="${m.townId}">Op kaart</button></div>`).join('')}
      <p class="small muted" style="margin:6px 0 0">Ze sturen je om de ${VASSAL.tributeMs / 3600000} uur ${Math.round(VASSAL.tribute * 100)}% van hun productie en je krijgt ${Math.round(VASSAL.scoreShare * 100)}% van hun punten.
      Ze blijven je vazal tot een clanlid van hen jou verslaat.</p></div>`;
  }
  return html;
}

// ---------- Academie ----------
const LINE_ICON = { inf: 'shield', rng: 'target', cav: 'horse', town: 'castle', siege: 'hammer', faith: 'star', trade: 'cart' };
// onderzoeken van één soort, rij per rij (Belegering en Handel hebben er maar 2, Geloof maar 1)
const lineTechs = (line) => TECH_IDS.filter((id) => TECHS[id].line === line).sort((a, b) => TECHS[a].row - TECHS[b].row);
// namen van de onderzoeken in rij 'row' (enkel de soorten die zo'n rij hebben)
const rowNames = (row) => TECH_LINE_IDS.map((line) => techAt(line, row)).filter(Boolean).map((id) => TECHS[id].name).join(', ');
// wat een onderzoek doet: in een live slag en in een automatisch uitgerekende slag (en soms daarbuiten); handel: enkel desc
const techFx = (T) => (T.live
  ? `<div class="tfx"><span class="tfx-k">${icon('swords')} Live slag</span> ${T.live}</div>
    <div class="tfx"><span class="tfx-k">${icon('scales')} Automatisch</span> ${T.autoTxt}</div>
    ${T.note ? `<div class="tfx"><span class="tfx-k">${icon('map')} Wereldkaart</span> ${T.note}</div>` : ''}`
  : `<div class="small">${T.desc}</div>`);

function academyHtml(app, live, b) {
  const d = app.data;
  const L = b.level;
  let html = `<div class="card"><h3>${icon('book')} Onderzoek <span class="right">${TECH_IDS.filter((id) => techDone(live, id)).length}/${TECH_IDS.length}</span></h3>
    <p class="small muted" style="margin:0 0 8px">Eén onderzoek tegelijk. Elke rij vraagt een hoger niveau van de Academie; per soort werk je van links naar rechts.
    Wat je onderzoekt, zie je aan je troepen (en aan de Academie). Elk onderzoek voor de strijd werkt in een live slag én in een
    automatisch uitgerekende slag: bij elk onderzoek staat wat het in beide doet.</p><div class="techgrid">`;
  for (const line of TECH_LINE_IDS) {
    const ids = lineTechs(line);
    html += `<div class="techline${ids.length < 3 ? ' short' : ''}${ids.length < 2 ? ' one' : ''}"><div class="tl-head">${icon(LINE_ICON[line] || 'book')} ${TECH_LINES[line].name}</div>`;
    for (const id of ids) {
      const T = TECHS[id]; const row = T.row;
      const done = techDone(live, id);
      const busy = live.research && live.research.id === id;
      const err = done || busy ? null : checkResearch(live, id);
      const locked = !done && !busy && err && !/grondstoffen|loopt al/.test(err);
      html += `<div class="tech ${done ? 'done' : busy ? 'busy' : locked ? 'locked' : ''}">
        <div class="tn">${done ? icon('star') : ''}${T.name} <span class="muted small">rij ${row}</span></div>
        ${techFx(T)}
        ${done ? '<div class="small ok">Onderzocht</div>' : busy ? `${bar(live.research.start, live.research.end)}<div class="small">klaar over ${timer(live.research.end)}</div>`
        : `${costHtml(T.cost, live.res)}<div class="small muted">${icon('clock')} ${fmtDuration(researchTime(id, d.world.speed))}</div>
          ${locked ? `<p class="req">${err}</p>` : `<button class="btn small primary" data-action="research" data-id="${id}" ${!app.canAct || err ? 'disabled' : ''}>Onderzoeken</button>`}`}
      </div>`;
    }
    html += '</div>';
  }
  html += '</div>';
  if (L < 3) html += `<p class="small muted" style="margin:8px 0 0">Rij ${L + 1} komt vrij met Academie niveau ${L + 1} (${AGES[L + 3].name}).</p>`;
  return html + '</div>' + eliteUpHtml(app, live);
}

// De elite-upgrade (UPGRADES in rules.js): één van de vier van je volk, voor de rest van het seizoen, en ze werkt enkel als je zelf bestuurt.
const UP_KIND = { att: ['swords', 'Aanval'], def: ['shield', 'Verdediging'] };
function eliteUpHtml(app, live) {
  const ids = upgradesOf(live.civ);
  if (!ids.length) return '';
  const d = app.data; const mine = eliteOf(live.tech); const busy = live.research && UPGRADES[live.research.id] ? live.research.id : null;
  const need = [[age(live) >= ELITE_UP.age, AGES[ELITE_UP.age].name], [bLevel(live, 'academy') >= ELITE_UP.academy, `Academie ${ELITE_UP.academy}`], [bLevel(live, 'smithy') >= ELITE_UP.smithy, `Smidse ${ELITE_UP.smithy}`]];
  const open = need.every(([ok]) => ok);
  let html = `<div class="card elite-up"><h3>${icon('star')} Elite-upgrade <span class="right">${mine ? 'gekozen' : busy ? 'bezig' : 'kies 1 van 4'}</span></h3>
    <p class="small" style="margin:0 0 6px">Werkt <b>enkel als jij de slag zelf bestuurt</b>, als aanvaller én als verdediger. In een automatische slag, of zolang de computer je troepen leidt, doet ze niets.</p>`;
  if (!mine && !busy) {
    html += `<p class="small muted" style="margin:0 0 6px">Je kiest er <b>één</b>, voor de rest van het seizoen. Denk dus na over hoe je graag vecht.${d.me.cmd ? ` ${recordHtml(d.me.cmd)}` : ''}</p>
      <div class="row small eu-need">${need.map(([ok, t]) => `<span class="${ok ? 'ok' : 'req'}">${icon(ok ? 'check' : 'lock')} ${t}</span>`).join('')}</div>
      <div class="row small" style="margin:4px 0 8px">${costHtml(ELITE_UP.cost, live.res)}<span class="muted">${icon('clock')} ${fmtDuration(researchTime(ids[0], d.world.speed))}</span></div>`;
  }
  for (const unit of CIVS[live.civ].units) {
    html += `<div class="eu-unit"><img src="${unitThumb(unit, d.team.color)}" alt=""><b>${UNITS[unit].name}</b></div><div class="techgrid eu-grid">`;
    for (const id of ids.filter((i) => UPGRADES[i].unit === unit)) {
      const U = UPGRADES[id]; const [ic, kind] = UP_KIND[U.kind];
      const err = mine || busy ? null : checkElite(live, id);
      html += `<div class="tech ${mine === id ? 'done' : busy === id ? 'busy' : mine || busy || !open ? 'locked' : ''}">
        <div class="tn">${mine === id ? icon('star') : ''}${U.name}</div>
        <div class="small eu-kind">${icon(ic)} ${kind}</div>
        <div class="small">${U.desc}</div>
        <div class="small eu-gain">${icon('flag')} ${U.gain[0].toUpperCase()}${U.gain.slice(1)}</div>
        ${mine === id ? '<div class="small ok">Jouw keuze</div>' : busy === id ? `${bar(live.research.start, live.research.end)}<div class="small">klaar over ${timer(live.research.end)}</div>`
        : mine || busy || !open ? '' : `<button class="btn small primary" data-action="eliteUp" data-id="${id}" ${!app.canAct || err ? 'disabled' : ''}>Kiezen</button>${err ? `<p class="req">${err}</p>` : ''}`}
      </div>`;
    }
    html += '</div>';
  }
  return html + '</div>';
}

// ---------- Adelshof ----------
function awayNobles(app) {
  let n = 0;
  for (const m of app.data.marches || []) if (m.own && m.units) n += m.units.noble || 0;
  for (const sp of app.data.mySupport || []) n += sp.units.noble || 0;
  if (app.data.myHill) n += app.data.myHill.units.noble || 0;
  return n;
}

// Wat heb je nodig voor een edelman? Een lijstje met vinkjes, en bij wat ontbreekt precies hoeveel en wat je eraan doet.
// (zelfde voorwaarden als checkTrain in sim.js)
export function nobleNeeds(app, live) {
  const d = app.data;
  const u = UNITS.noble;
  const now = app.now();
  const out = [];
  const add = (ok, label, why = '') => out.push({ ok, label, why });
  add(age(live) >= u.age, `${AGES[u.age].name}`, age(live) >= u.age ? '' : `Je zit nog in het ${AGES[age(live)].name}.`);
  const L = bLevel(live, 'court');
  const job = live.builds.find((j) => live.buildings.some((x) => x.id === j.bid && x.type === 'court'));
  add(L >= u.bl, 'Adelshof gebouwd', L >= u.bl ? '' : job ? `Het Adelshof wordt nog gebouwd: klaar over ${fmtDuration(job.end - now)}.` : 'Bouw eerst een Adelshof.');
  const q = (live.queues.court || [])[0];
  add(!q, 'Geen edelman in opleiding', q ? `Er wordt al een edelman opgeleid${q.start ? `: klaar over ${fmtDuration(q.start + q.dur - now)}` : ''}. Je leidt er één tegelijk op.` : '');
  const have = noblesOwned(live, awayNobles(app)); const max = noblesMax(live);
  add(have < max || !L, `Plaats voor een edelman (${have}/${max || BUILDINGS.court.nobles[0]})`, have >= max && L ? `Je Adelshof laat ${max} edelmannen toe (ook wie onderweg is of in opleiding telt mee).${max < Math.max(...BUILDINGS.court.nobles) ? ' Verbeter je Adelshof voor een extra edelman.' : ''}` : '');
  const free = popCap(live) - homePop(live) - (d.awayPop || 0);
  add(free >= u.pop, `${u.pop} plaatsen in je bevolking (${Math.max(0, free)} vrij)`, free >= u.pop ? '' : `Een edelman neemt ${u.pop} plaatsen in. Bouw of verbeter huizen, of ontsla troepen of dorpelingen.`);
  const miss = {}; let wait = 0;
  const r = rates(live, d.world.speed);
  for (const k of RES) {
    const m = (u.cost[k] || 0) - live.res[k];
    if (m > 0) { miss[k] = Math.ceil(m); wait = Math.max(wait, r[k] > 0 ? (m / r[k]) * 3600000 : Infinity); }
  }
  const short = Object.keys(miss).length;
  const cap = capacity(live);
  const tooBig = RES.filter((k) => (u.cost[k] || 0) > cap);
  add(!short, 'Grondstoffen', !short ? '' : `Nog nodig: ${costHtml(miss)}${tooBig.length ? ` Je opslag (${fmt(cap)}) is te klein: bouw een opslagplaats.` : Number.isFinite(wait) ? ` (± ${fmtDuration(wait)} bij je huidige opbrengst, of ruil op de markt)` : ''}`);
  return out;
}

function nobleNeedsHtml(app, live) {
  const list = nobleNeeds(app, live);
  const ok = list.every((x) => x.ok);
  return `<div class="card noble-needs"><h3>${icon('crown')} ${ok ? 'Je kan een edelman opleiden' : 'Wat heb je nodig voor een edelman?'}</h3>
    ${list.map((x) => `<div class="need ${x.ok ? 'ok' : 'no'}">${icon(x.ok ? 'check' : 'cross')}<div><b>${x.label}</b>${x.why ? `<div class="small">${x.why}</div>` : ''}</div></div>`).join('')}
    ${!ok && list.find((x) => !x.ok && x.label.includes('bevolking')) ? `<div class="actions"><button class="btn small" data-action="dismissOpen" data-need="noble" ${app.canAct ? '' : 'disabled'}>${icon('minus')} Troepen of dorpelingen ontslaan</button></div>` : ''}
  </div>`;
}

// hoeveel trouw een aanval met een edelman wegneemt (kort, voor panelen)
const nobleHitText = (L) => `de eerste aanval op een stad met volle trouw −${LOYALTY.first}, elke volgende aanval −${nobleHit(L)}`;

function courtHtml(app, live, b) {
  const have = noblesOwned(live, awayNobles(app));
  const L = bLevel(live, 'court');
  const top = BUILDINGS.court.maxLevel;
  return nobleNeedsHtml(app, live) + `<div class="card"><dl class="kv"><dt>Edelmannen</dt><dd>${have}/${noblesMax(live)}</dd>
    <dt>Trouw per aanval</dt><dd>−${LOYALTY.first} (de eerste) · −${nobleHit(L)}${L < top && nobleHit(top) > nobleHit(L) ? ` <span class="small muted">(−${nobleHit(top)} op niveau ${top})</span>` : ''}</dd>
    <dt>Je vazallen</dt><dd>${(app.data.vassals || []).length}/${VASSAL.maxPerLord}</dd></dl>
    <p class="small muted" style="margin:6px 0 0">Stuur <b>één edelman per aanval</b> mee op een speler. Hij blijft achter de linies en vecht niet mee. Wint je leger, dan komt hij de stad in en stookt hij het volk op (verliest je leger, dan sneuvelt hij):
    ${nobleHitText(L)}. Wil je de trouw verder verlagen, stuur dan een <b>nieuwe aanval</b> met een edelman: meer edelmannen in hetzelfde leger helpen niet.
    Na elke aanval die de trouw verlaagt, is er ${LOYALTY.unrestMs / 3600000} uur <b>onrust</b>: zolang herstelt de trouw niet (elke nieuwe edelman begint opnieuw).
    Zolang de trouw onder ${LOYALTY.max} staat, traint die stad haar leger maar op <b>${TRAIN_SLOW}</b> van de gewone snelheid.
    Bij 0 wordt de stad je <b>vazal</b>, ook als anderen er eerder edelmannen op stuurden: wie de trouw op 0 brengt, wint.
    Een vazal stuurt je om de ${VASSAL.tributeMs / 3600000} uur ${Math.round(VASSAL.tribute * 100)}% van zijn productie en je krijgt ${Math.round(VASSAL.scoreShare * 100)}% van zijn punten,
    tot een clanlid van hem jou verslaat. Dat kan tegen elke stad, groot of klein, behalve een stad die net bevrijd werd.</p></div>`
    + trainHtml(app, live, b, ['noble']);
}

// wat de metselaars doen: muurstukken in aanbouw, en het betaalde herstel van de muur
function masonJobs(app, live) {
  const out = []; const w = wallWork(live);
  if (w.length) out.push({ name: `Muur: ${wallWorkText(w)}`, short: `${w.length} in aanbouw`, start: w[0].start, end: w[w.length - 1].end });
  if (live.wallFix) out.push({ name: 'Muur herstellen', short: 'herstel', end: app.now() + wallFixTime(live, live.wallFix, app.data.world.speed) });
  return out;
}

function buildQueueHtml(app, live) {
  const builds = [...live.builds].sort((a, b) => a.end - b.end);
  let html = `<div class="card"><h3>${icon('hammer')} Bouwplaats <span class="right">${builds.length}/${maxBuilds(live)} bouwers bezig</span></h3>`;
  if (!builds.length) html += '<p class="empty">Je bouwers wachten op opdrachten. Kies een gebouw onderaan.</p>';
  for (const j of builds) {
    const b = live.buildings.find((x) => x.id === j.bid);
    const name = b.type === 'tc' ? `Naar ${AGES[j.to].short}tijd` : `${BUILDINGS[b.type].name} → niv. ${j.to}`;
    html += `<div class="qitem"><img src="${buildingThumb(b.type, j.to, app.data.team.color)}" alt="">
      <div><div class="nm">${name}</div>${bar(j.start, j.end)}</div>${timer(j.end)}</div>`;
  }
  // de metselaars werken naast je bouwers
  for (const m of masonJobs(app, live)) {
    html += `<div class="qitem"><img src="${buildingThumb('wall', Math.max(1, bLevel(live, 'wall')), app.data.team.color)}" alt="">
      <div><div class="nm">${m.name}</div>${m.start ? bar(m.start, m.end) : '<div class="small muted">door je metselaars, geen bouwer nodig</div>'}</div>${timer(m.end)}</div>`;
  }
  if (age(live) < 3) html += `<p class="small muted" style="margin:6px 0 0">Meer bouwers? In het ${AGES[3].name} (stadscentrum niveau 3) krijg je er een derde bij.</p>`;
  return html + '</div>';
}

function trainQueueHtml(app, queues) {
  const qs = Object.entries(queues || {});
  if (!qs.length) return '';
  let html = `<div class="card"><h3>${icon('target')} Training</h3>`;
  for (const [key, q] of qs) {
    let t = q[0].start;
    for (let i = 0; i < q.length; i++) {
      const it = q[i];
      const startNext = i === 0 ? it.start + it.done * it.dur : t;
      const end = startNext + (it.n - it.done) * it.dur;
      const left = it.n - it.done;
      const ref = (n) => { const o = trainCancelRefund(it.unit, n, it); return RES.filter((r) => o[r]).map((r) => `${fmt(o[r])} ${RES_NAMES[r].toLowerCase()}`).join(', '); };
      const qa = `data-key="${key}" data-id="${it.id || 0}" data-i="${i}" data-unit="${it.unit}" ${app.canAct ? '' : 'disabled'}`;
      html += `<div class="qitem qcancel"><img src="${unitThumb(it.unit, app.data.team.color)}" alt="">
        <div><div class="nm">${left}× ${uName(it.unit)} <span class="muted small">(${key === 'castle' ? 'Kasteel' : BUILDINGS[key].name})</span></div>
        ${i === 0 ? `<div class="small muted">volgende over ${timer(it.start + (it.done + 1) * it.dur)}</div>` : '<div class="small muted">wacht in de rij</div>'}</div>
        ${timer(end)}<span class="qx">${left > 1 ? `<button class="btn small" data-action="trainCancel" data-n="1" ${qa} title="Eén minder (${ref(1)} terug)">−1</button>` : ''}<button class="btn small" data-action="trainCancel" ${qa} title="${left > 1 ? `Alle ${left} annuleren` : 'Annuleren'} (${ref(left)} terug)" aria-label="Annuleren">${icon('cross')}</button></span></div>`;
      t = end;
    }
  }
  return html + '</div>';
}

// grondstoffen die je terugkrijgt (geen kleur voor 'te duur')
function refundHtml(res) {
  const parts = RES.filter((r) => res[r] > 0).map((r) => `<span class="chip">${resImg(r)} ${fmt(res[r])}</span>`);
  return parts.length ? parts.join(' ') : 'niets';
}

// ---------- wat een niveau erbij oplevert ----------
// Rekent de stad uit met dit gebouw één niveau hoger (zelfde functies als de simulatie) en toont wat verandert.
const pct = (x) => `${Math.round(x * 100)}%`;
const per = (n) => `${fmt(n)}/u`;

// trainingstijden (elk niveau 15% sneller) en eenheden die op het nieuwe niveau vrijkomen
function trainRows(rows, notes, live, nx, units, lvlNow, lvlNext, speed) {
  for (const k of units) {
    const u = UNITS[k];
    if (!u || (u.civ && u.civ !== live.civ)) continue;
    if (u.bl > lvlNext) continue;
    if (u.bl > lvlNow) {
      // het stadscentrum toont nieuwe eenheden al bij 'Ontgrendelt'
      if (u.building !== 'tc') notes.push(`<b>Nieuw:</b> ${uName(k)}${age(nx) < u.age ? ` (vraagt het ${AGES[u.age].name})` : ''}.`);
      continue;
    }
    if (age(live) < u.age) continue;
    const lv = (x) => (u.queue === 'castle' ? x - CASTLE_LEVEL + 1 : x);
    rows.push([`${uName(k)} trainen`, fmtDuration(unitTime(k, lv(lvlNow), speed) * drillFactor(live, k)), fmtDuration(unitTime(k, lv(lvlNext), speed) * drillFactor(live, k))]);
  }
}

export function gainsHtml(app, live, b, to) {
  const d = app.data;
  const speed = d.world.speed;
  const L = b.level;
  const nx = { ...live, buildings: live.buildings.map((x) => (x.id === b.id ? { ...x, level: to } : x)) };
  const rows = [];
  const notes = [];
  const add = (label, a, z) => { if (a !== z) rows.push([label, a, z]); };

  // productiegebouwen: werkplekken en wat ze opbrengen als ze bezet zijn
  const sl = BUILDINGS[b.type].slots;
  if (sl) {
    const r = Object.keys(sl)[0];
    const one = rates({ ...live, villagers: { food: 0, wood: 0, stone: 0, gold: 0, idle: 0, [r]: 1 } }, speed)[r];
    const s0 = slots(live)[r];
    const s1 = slots(nx)[r];
    const name = RES_NAMES[r].toLowerCase();
    add(`Werkplekken ${name}`, fmt(s0), fmt(s1));
    add(`${RES_NAMES[r]} als alles bezet is`, per(s0 * one), per(s1 * one));
    const free = s0 - live.villagers[r];
    if (free > 0) notes.push(`Je hebt nu al <b>${free} vrije werkplek${free === 1 ? '' : 'ken'}</b> voor ${name}. Meer plekken helpen pas als je ook meer dorpelingen hebt.`);
    else if (live.villagers.idle > 0) notes.push(`Je hebt ${live.villagers.idle} dorpeling${live.villagers.idle === 1 ? '' : 'en'} zonder werk: die kunnen hier meteen aan de slag (+${per(Math.min(live.villagers.idle, s1 - s0) * one)}).`);
    else notes.push(`Alle werkplekken voor ${name} zijn bezet: met extra dorpelingen haal je hier tot +${per((s1 - s0) * one)}.`);
  }

  // algemene getallen van de stad: enkel wat verandert
  add('Bevolking (ruimte)', fmt(popCap(live)), fmt(popCap(nx)));
  if (b.type === 'house') {
    const used = homePop(live) + (d.awayPop || 0);
    notes.push(used >= popCap(live) - 2 ? `Je stad zit vol (${fmt(used)}/${fmt(popCap(live))}): zonder extra ruimte kun je niemand meer trainen.`
      : `Je gebruikt nu ${fmt(used)} van ${fmt(popCap(live))} plaatsen.`);
  }
  add('Opslag per grondstof', fmt(capacity(live)), fmt(capacity(nx)));
  add('Verborgen voor plunderaars', fmt(protectAmount(live)), fmt(protectAmount(nx)));
  if (b.type === 'storage') {
    const cap = capacity(live);
    const top = RES.reduce((m, r) => (live.res[r] > live.res[m] ? r : m), RES[0]);
    notes.push(live.res[top] >= cap * 0.9 ? `Je ${RES_NAMES[top].toLowerCase()} zit (bijna) aan de grens: wat je daarboven verdient, gaat verloren.`
      : `Je grootste voorraad (${RES_NAMES[top].toLowerCase()}) is ${fmt(live.res[top])} van ${fmt(cap)}.`);
  }
  add('Bouwers tegelijk', String(maxBuilds(live)), String(maxBuilds(nx)));
  if (b.type === 'tc') add('Muurstukken (hooguit)', String(wallCap(live)), String(wallCap(nx)));
  if (b.type === 'harbor') {
    add('Plaats voor bootjes', String(maxBoats(live)), String(maxBoats(nx)));
    const one = (st) => FISH.rate * (1 + 0.1 * (age(st) - 1)) * speed * (1 + boost(st).food) * fishMult(st);
    add('Vangst per visser', per(one(live)), per(one(nx)));
    if (maxBoats(nx) > maxBoats(live)) notes.push('Na de verbetering kan je een bootje meer bouwen (en 2 vissers meer laten varen).');
  }
  if (!sl) {
    const r0 = rates(live, speed); const r1 = rates(nx, speed);
    for (const r of RES) if (Math.floor(r0[r]) !== Math.floor(r1[r])) add(`${RES_NAMES[r]} per uur`, per(r0[r]), per(r1[r]));
  }
  add('Basisverdediging van de stad', fmt(townBaseDef(live)), fmt(townBaseDef(nx)));
  add('Verdediging van je torens', fmt(towerDefense(live)), fmt(towerDefense(nx)));
  add('Herstel van de trouw', `${dec(loyaltyRegen(live))} per uur`, `${dec(loyaltyRegen(nx))} per uur`);
  add('Edelmannen', String(noblesMax(live)), String(noblesMax(nx)));
  if (bLevel(nx, 'court') && nobleHit(bLevel(nx, 'court')) !== nobleHit(bLevel(live, 'court'))) add('Trouw per aanval met een edelman (na de eerste)', `−${nobleHit(bLevel(live, 'court'))}`, `−${nobleHit(bLevel(nx, 'court'))}`);

  // per soort gebouw
  switch (b.type) {
    case 'tc':
      trainRows(rows, notes, live, nx, ['villager', ...(CIVS[live.civ] ? CIVS[live.civ].units : [])], L, to, speed);
      break;
    case 'barracks': case 'range': case 'stable': case 'workshop': case 'cathedral':
      if (b.type === 'cathedral' && L) add('Gewonden verzorgd per priester (na een gewonnen slag)', pct1(healPer(L, live.tech)), pct1(healPer(to, live.tech)));
      trainRows(rows, notes, live, nx, Object.keys(UNITS).filter((k) => UNITS[k].building === b.type), L, to, speed);
      break;
    case 'smithy': {
      add('Aanval en verdediging van al je troepen', `+${5 * L}%`, `+${5 * to}%`);
      const names = ['leer en brons', 'ijzer en maliën', 'plaatharnas'];
      if (gearOf(to) !== gearOf(L)) notes.push(`<b>Nieuwe uitrusting:</b> je soldaten krijgen ${names[gearOf(to)]}.`);
      break;
    }
    case 'market':
      add('Handelaars geven (van de waarde)', `${fmt(marketRate(live) * 100)}%`, `${fmt(marketRate(nx) * 100)}%`);
      add('Max. per karavaan', fmt(shipMax(L, live.tech, live.buffs)), fmt(shipMax(to, live.tech, live.buffs)));
      break;
    case 'tower': {
      const n = Math.max(1, L);
      if (L) { add('Schade per pijl', String(TOWER.dmg[n]), String(TOWER.dmg[to])); add('Levens', String(TOWER.hp[n]), String(TOWER.hp[to])); add('Bereik (tegels)', dec(towerRange(n)), dec(towerRange(to))); }
      break;
    }
    case 'wall': {
      delete nx.wallHp; // een verbeterde muur is weer helemaal heel
      const e0 = effectiveWall(live); const e1 = effectiveWall(nx);
      const txt = (e) => (e ? `+${Math.round(e * COMBAT.wallBonus * 100)}% en +${fmt(e * COMBAT.wallFlat)}` : '—');
      const cav = (e) => (e ? `−${Math.round(Math.min(COMBAT.wallMaxPen, e * COMBAT.wallAtk.cav) * 100)}%` : '—');
      add('Verdedigingsbonus', txt(e0), txt(e1));
      add('Aanval van ruiters zonder rammen', cav(e0), cav(e1));
      if (wallCond(live) < 100) notes.push(`Je muur staat nu op ${Math.floor(wallCond(live))}%: na de verbetering is ze weer <b>helemaal heel</b>.`);
      add('Levens per muurstuk (veldslag)', L ? fmt(wallHp(L)) : '—', fmt(wallHp(to)));
      if (L < 3 && to >= 3) notes.push('Je houten palissade wordt een <b>stenen muur</b>.');
      if (!(live.walls || []).length) notes.push('Je hebt nog geen muurstukken geplaatst: de bonus telt pas zodra je muren zet.');
      else if (!wallEnclosed(live)) notes.push('Je stad is nog niet helemaal ommuurd: zolang er een gat is, krijg je maar 30% van de bonus.');
      else notes.push('Al je muurstukken en poorten worden meteen sterker.');
      break;
    }
    case 'lodge':
      add('Sneller bouwen', `${5 * L}%`, `${5 * to}%`);
      break;
    case 'mill': case 'guild': {
      const bo = BUILDINGS[b.type].boost;
      const all = Object.keys(bo).length === RES.length;
      const r = Object.keys(bo)[0];
      add(`Bonus van ${b.type === 'mill' ? 'de molen' : 'het gildehuis'} (${all ? 'alle grondstoffen' : RES_NAMES[r].toLowerCase()})`, `+${pct(bo[r] * L)}`, `+${pct(bo[r] * to)}`);
      break;
    }
    case 'academy':
      notes.push(`<b>Nieuwe rij onderzoek:</b> ${rowNames(to)}.`);
      break;
    default: break;
  }

  const pts = townScore(nx) - townScore(live);
  if (pts > 0) rows.push(['Punten', fmt(townScore(live)), `${fmt(townScore(nx))} <span class="muted">(+${fmt(pts)})</span>`]);

  if (!rows.length && !notes.length) return '';
  return `<div class="gains"><div class="gh">Wat levert het op?</div>
    ${rows.length ? `<dl class="kv">${rows.map(([l, a, z]) => `<dt>${l}</dt><dd><span class="was">${a}</span> → <b class="up">${z}</b></dd>`).join('')}</dl>` : ''}
    ${notes.map((n) => `<p class="small gnote">${n}</p>`).join('')}</div>`;
}

// ---------- gebouwpaneel ----------
// andere gebouwen op de plek waar je tikte (bv. een klein gebouw achter het stadscentrum): één tik om ze te kiezen
export function alsoHereHtml(app, live, b) {
  const ids = app.pickStack || [];
  if (ids.length < 2 || !ids.includes(b.id)) return '';
  const others = ids.filter((id) => id !== b.id).map((id) => live.buildings.find((x) => x.id === id)).filter(Boolean);
  if (!others.length) return '';
  return `<div class="also-here">${icon('magnifier')}<span>Ook op deze plek:</span>${others.map((o) => `<button class="btn small" data-action="pickBuilding" data-id="${o.id}">${BUILDINGS[o.type].name}${o.level ? ` <small>niv. ${o.level}</small>` : ''}</button>`).join('')}</div>`;
}

export function buildingPanelHtml(app, live, b) {
  const d = app.data;
  const def = BUILDINGS[b.type];
  const job = live.builds.find((j) => j.bid === b.id);
  const canAct = app.canAct;
  const lvl = b.level;
  let html = `<div class="ph"><img class="thumb" src="${buildingThumb(b.type, Math.max(1, lvl), d.team.color)}" alt="">
    <div><h2>${def.name}</h2><div class="lvl">${def.gift ? 'Verzamelstuk' : lvl ? `Niveau ${lvl} van ${def.maxLevel}` : 'In aanbouw'}${b.type === 'tc' ? ` · ${AGES[lvl].short}tijd` : ''}</div></div></div>`;
  html += alsoHereHtml(app, live, b);
  html += `<p class="desc">${def.desc}</p>`;
  // verplaatsen: meteen bovenaan, zodat je de knop ook op een gsm direct ziet
  // draaien: een kwartslag met de klok mee, meteen en gratis (ook het stadscentrum; niet het havenhuis, dat kijkt naar het water)
  const mv = b.type !== 'tc' && b.type !== 'wall';
  const rot = canRotate(b.type) && !b.rp;
  if (mv || rot) {
    html += `<div class="actions move-row">${mv ? `<button class="btn" data-action="moveBuilding" data-id="${b.id}" ${canAct ? '' : 'disabled'}>${icon('move')} Verplaatsen</button>` : ''}${rot ? `<button class="btn" data-action="rotateBuilding" data-id="${b.id}" title="Een kwartslag draaien" ${canAct ? '' : 'disabled'}>${icon('rotate')} Draaien</button>` : ''}</div>`;
  }
  if (job) {
    html += `<div class="card"><h3>${icon('hammer')} ${lvl ? (b.type === 'tc' ? `Naar het ${AGES[job.to].name}` : `Verbeteren naar niveau ${job.to}`) : 'In aanbouw'}</h3>${bar(job.start, job.end)}
      <div class="row small" style="margin-top:6px"><span class="grow muted">Klaar over</span>${timer(job.end)}</div>${gainsHtml(app, live, b, job.to)}${b.type === 'tc' ? unlocksHtml(app, live, job.to) : ''}</div>`;
  }
  if (def.gift) return `${html}<p class="small muted">${icon('gift')} Enkel voor de sier: niemand kan het stelen of slopen, en het telt niet mee voor je punten.</p><div class="actions"><button class="btn ghost" data-action="deselect">← Terug naar overzicht</button></div>`;
  html += buildingInfo(app, live, b);
  if (!job && lvl < def.maxLevel) {
    const to = lvl + 1;
    const cost = upgradeCost(live, b, to);
    const err = checkUpgrade(live, b.id);
    const title = b.type === 'tc' ? `Naar het ${AGES[to].name}` : (lvl === 0 ? 'Bouwen' : `Verbeteren naar niveau ${to}`);
    html += `<div class="card"><h3>${icon('up')} ${title}</h3>${gainsHtml(app, live, b, to)}${b.type === 'tc' ? unlocksHtml(app, live, to) : ''}
      <div class="gcost">${costHtml(cost, live.res)}${b.type === 'wall' ? wallUpNoteHtml(live, to) : ''}
      <div class="small muted" style="margin-top:4px">${icon('clock')} ${fmtDuration(buildTime(live, b.type, to, d.world.speed))}</div></div>`;
    if (err && err !== 'Niet genoeg grondstoffen.') html += `<p class="req">${err}</p>`;
    html += `<div class="actions"><button class="btn primary" data-action="upgrade" data-id="${b.id}" ${!canAct || err ? 'disabled' : ''}>${b.type === 'tc' ? 'Nieuw tijdperk' : (lvl === 0 ? 'Bouwen' : 'Verbeteren')}</button></div></div>`;
  } else if (lvl >= def.maxLevel) {
    html += `<p class="small muted">${icon('star')} Maximaal niveau bereikt.</p>`;
  }
  if (b.type !== 'tc' && b.type !== 'wall') {
    // afbreken (of een bouw stoppen): een deel van de grondstoffen komt terug
    const err = checkDemolish(live, b.id);
    const back = demolishRefund(live, b);
    const stop = lvl === 0;
    html += `<div class="card demolish"><h3>${icon('hammer')} ${stop ? 'Bouw stoppen' : 'Afbreken'}</h3>
      <div class="small muted">Je krijgt terug: ${refundHtml(back)}</div>
      ${err ? `<p class="req">${err}</p>` : ''}
      <div class="actions"><button class="btn danger small" data-action="demolish" data-id="${b.id}" data-name="${esc(def.name)}" data-stop="${stop ? 1 : 0}" ${!canAct || err ? 'disabled' : ''}>${stop ? 'Bouw stoppen' : `${def.name} afbreken`}</button></div></div>`;
  }
  html += '<div class="actions"><button class="btn ghost" data-action="deselect">← Terug naar overzicht</button></div>';
  return html;
}

// eigen eenheden van het volk, getraind in het kasteel (stadscentrum vanaf niveau 3)
function castleHtml(app, live, b) {
  const civ = CIVS[live.civ];
  if (!civ) return '';
  const castle = b.level >= CASTLE_LEVEL;
  const head = `${civEmblem(live.civ, 18)} ${castle ? 'Kasteel' : 'Eenheden van je volk'} <span class="right">${civ.name}</span>`;
  if (!castle) {
    return `<div class="card castle-card"><h3>${head}</h3>
      <p class="small muted" style="margin:0 0 6px">Zodra je stadscentrum een kasteel wordt (${AGES[CASTLE_LEVEL].name}), train je hier de elite van je volk:</p>
      ${civ.units.map((k) => `<div class="row small castle-preview"><img src="${unitThumb(k, app.data.team.color)}" alt=""><span class="grow"><b>${uName(k)}</b><br><span class="muted">${UNITS[k].desc}</span></span></div>`).join('')}</div>`;
  }
  return trainHtml(app, live, b, civ.units, head, 'castle-card');
}

// Wat een nieuw tijdperk brengt (stadscentrum verbeteren): nieuwe gebouwen en eenheden met een plaatje, en de rest als lijstje.
// Rekent alles uit de regels, zodat het klopt als de balans verandert. (Bevolking, opslag, productie per uur en punten
// staan al in 'Wat levert het op?'.)
function unlocksHtml(app, live, a) {
  const civ = live.civ;
  const team = app.data.team.color;
  const row = (img, name, desc) => `<div class="row small castle-preview unlock-row"><img src="${img}" alt=""><span class="grow"><b>${name}</b><br><span class="muted">${desc}</span></span></div>`;
  const rows = BUILD_ORDER.filter((t) => BUILDINGS[t].age === a).map((t) => row(buildingThumb(t, 1, team, civ), BUILDINGS[t].name, BUILDINGS[t].desc));
  for (const k of Object.keys(UNITS)) {
    const u = UNITS[k];
    if (u.age === a && u.building && !u.unique && !u.civ) rows.push(row(unitThumb(k, team, civ), k === 'catcher' ? `${uName(k, civ)} <span class="muted small">(spionnenvanger)</span>` : u.name, `${u.tech ? `Na het onderzoek ${TECHS[u.tech].name} in de Academie. ` : ''}${u.desc || ''}`));
  }
  if (a === CASTLE_LEVEL && CIVS[civ]) {
    for (const k of CIVS[civ].units) rows.push(row(unitThumb(k, team), `${uName(k)} <span class="elite-tag">elite</span>`, `In het kasteel. ${UNITS[k].desc}`));
  }
  const more = [];
  more.push(`Gebouwen kunnen naar <b>niveau ${a}</b> (bv. huizen +${BUILDINGS.house.pop} bevolking, meer werkplekken, sterkere muren en torens)`);
  const acad = BUILDINGS.academy.levelAges.indexOf(a);
  if (acad >= 0) {
    const L = acad + 1;
    more.push(`<b>Academie niveau ${L}</b>: ${L === 1 ? 'eerste' : L === 2 ? 'tweede' : 'derde'} rij onderzoek (${rowNames(L)})`);
  }
  if (a === ELITE_UP.age) more.push(`één <b>elite-upgrade</b> voor wie zelf bestuurt (in de Academie, met Academie ${ELITE_UP.academy} en Smidse ${ELITE_UP.smithy})`);
  more.push('+10% opbrengst van al je dorpelingen');
  if (a === 3) more.push('een derde bouwer');
  if (ringForAge(a) > ringForAge(a - 1)) more.push('meer <b>bouwgrond</b> (een ring rond je stad)');
  if (WAR.carry[a] > WAR.carry[a - 1]) more.push(`je troepen dragen meer <b>buit</b> (×${String(WAR.carry[a - 1]).replace('.', ',')} → ×${String(WAR.carry[a]).replace('.', ',')})`);
  more.push('<b>vondsten</b> rond je stad (schapen, eiken, rotsblokken, goud) brengen meer op');
  const warn = 'Let op: het barbarenkamp en de overvallen op je dorp worden ook groter.';
  return `<div class="gains unlocks"><div class="gh">Nieuw in het ${AGES[a].name}</div>
    ${rows.join('')}
    <ul class="small unlock-list">${more.map((m) => `<li>${m}</li>`).join('')}</ul>
    <p class="small muted gnote">${warn}</p></div>`;
}

// hoeveel muur je nog mag zetten (één ring langs de rand van je bouwgrond)
export const wallCountText = (live) => `${wallCount(live)}/${wallCap(live)}`;

// muren van vroeger die ingekort werden (trimWalls in sim.js)
export function wallCutText(cut) {
  const res = RES.filter((r) => cut.res && cut.res[r]).map((r) => `${fmt(cut.res[r])} ${RES_NAMES[r].toLowerCase()}`).join(' en ');
  return `Je stad had meer muur dan één ring: ${cut.n} overbodige muurstukken werden weggehaald, de buitenste ring (${cut.k} stukken) bleef staan, op hetzelfde niveau.${res ? ` Je kreeg ${res} terug.` : ''}`;
}

export function wallCutHtml(live) {
  const cut = live.wcut || { n: 0, k: 0 };
  return `<h2>${icon('castle')} Je muren zijn aangepast</h2>
    <p class="desc">Muren kunnen niet langer in lagen: elke stad krijgt genoeg muur voor <b>één ring</b> langs de rand van haar bouwgrond
    (nu ${wallCap(live)} muurstukken, met de poorten erbij). Een hoger tijdperk of gekochte grond geeft meer.</p>
    <p>${wallCutText(cut)}</p>
    <p class="small muted">Het niveau van je stadsmuur blijft hetzelfde: je ring is even sterk als voordien.</p>
    <div class="actions"><button class="btn primary" data-action="closeModal">Begrepen</button></div>`;
}

// waarom een muur verbeteren kost wat het kost: je betaalt voor elk muurstuk dat er staat
function wallUpNoteHtml(live, to) {
  const n = wallCount(live); const c = WALL_TILE.cost[to];
  if (!c) return '';
  const each = RES.filter((r) => c[r]).map((r) => `${c[r]} ${RES_NAMES[r].toLowerCase()}`).join(', ');
  return `<div class="small muted" style="margin-top:4px">${n ? `Al je ${n} muurstukken worden mee verbeterd: ${each} per stuk.` : `Later plaats je muurstukken aan ${each} per stuk.`}</div>
    ${live.wallTop && to <= live.wallTop ? `<div class="small" style="margin-top:4px">${icon('hammer')} <b>Herbouwen:</b> dit niveau ging in een slag verloren, dus je betaalt maar ${Math.round(WALL_HP.rebuild * 100)}% van de prijs.</div>` : ''}`;
}

// het muurstuk of de poort die je aantikte
// staat van de muur (levens): zakt na een verloren verdediging, herstelt vanzelf (traag) of sneller voor grondstoffen
function wallStateHtml(app, live) {
  if (!bLevel(live, 'wall')) return '';
  const speed = app.data.world.speed;
  const c = wallCond(live);
  const cost = wallRepairCost(live);
  const err = checkRepairWall(live);
  const fix = live.wallFix || 0;
  const done = app.now() + wallWholeIn(live, speed); // het betaalde herstel, en de rest vanzelf
  return `<div class="card"><h3>${icon('castle')} Staat van de muur <span class="right">${Math.floor(c)}%</span></h3>
    ${loyBar(c, c < 35 ? 'low' : '', 'Staat van de muur')}
    <p class="small muted" style="margin:6px 0 0">Verlies je een verdediging, dan verliest je muur levens (rammen kosten veel meer dan een bestorming zonder).
    Op 0% zakt ze een niveau (dat herbouw je voor ${Math.round(WALL_HP.rebuild * 100)}% van de prijs); muurstukken die kapot gingen, liggen in puin tot je de bres dicht.
    Een beschadigde muur verdedigt minder.</p>
    ${fix ? `<div class="row small" style="margin-top:6px"><span class="grow">${icon('hammer')} Je metselaars herstellen de muur${cost ? ` tot ${Math.floor(c + fix)}%` : ''}, klaar over</span>${timer(app.now() + wallFixTime(live, fix, speed))}</div>` : ''}
    ${cost ? `<div class="row small" style="margin-top:6px"><span class="grow">${fix ? 'Ook de nieuwe schade herstellen' : 'Laten herstellen'}: ${costHtml(cost, live.res)} <span class="muted">${icon('clock')} ${fmtDuration(wallWholeIn(live, speed, true))}</span></span>
      <button class="btn small primary" data-action="repairWall" ${app.canAct && !err ? '' : 'disabled'}>${icon('hammer')} Herstellen</button></div>
      <p class="small muted" style="margin:4px 0 0">Ze wordt geleidelijk sterker. Of wacht: je dorpelingen herstellen ze vanzelf (${WALL_HP.regen}% per speluur, helemaal over <span data-end="${done}">${fmtDuration(done - app.now())}</span>).</p>` : ''}
  </div>`;
}

const pieces = (n) => `${n} muurstuk${n > 1 ? 'ken' : ''}`;
// '4 muurstukken en 1 poort'
const wallWorkText = (w) => {
  const g = w.filter((x) => x.q.g).length; const n = w.length - g;
  return [n ? pieces(n) : '', g ? `${g} poort${g > 1 ? 'en' : ''}` : ''].filter(Boolean).join(' en ');
};

// een bres: alle vernielde muurstukken en poorten in één keer terug laten metselen, op hun oude plaats
function wallBreachHtml(app, live) {
  const b = breachCost(live, app.data.world.speed);
  if (!b) return '';
  const err = checkFixBreach(live);
  return `<div class="card"><h3>${icon('swords')} Bres in je muur <span class="right">${pieces(b.n)}</span></h3>
    <p class="small muted" style="margin:0">Dit deel van je muur ligt in puin. Je metselaars bouwen het stuk voor stuk weer op; tot dan is je stad open.</p>
    <div class="row small" style="margin-top:6px"><span class="grow">${costHtml(b.cost, live.res)} <span class="muted">${icon('clock')} ${fmtDuration(b.ms)}</span></span>
      <button class="btn small primary" data-action="fixBreach" ${app.canAct && !err ? '' : 'disabled'}>${icon('hammer')} Bres dichten</button></div>
    ${err && !/grondstoffen/.test(err) ? `<p class="req">${err}</p>` : ''}</div>`;
}

// muurstukken (en poorten) in aanbouw: waar ze aan bezig zijn, en wanneer alles klaar is
function wallWorkHtml(app, live) {
  const w = wallWork(live);
  if (!w.length) return '';
  return `<div class="card"><h3>${icon('hammer')} In aanbouw <span class="right">${wallWorkText(w)}</span></h3>${bar(w[0].start, w[0].end)}
    <div class="row small" style="margin-top:6px"><span class="grow muted">Nu bezig aan een ${w[0].q.g ? 'poort' : 'muurstuk'}, klaar over</span>${timer(w[0].end)}</div>
    ${w.length > 1 ? `<div class="row small"><span class="grow muted">Alles klaar over</span>${timer(w[w.length - 1].end)}</div>` : ''}
    <p class="small muted" style="margin:4px 0 0">Je metselaars werken stuk voor stuk; ze bezetten geen bouwer. Wat nog niet klaar is, telt niet mee in een slag.</p>
    <div class="actions"><button class="btn small" data-action="wallCancelAll" ${app.canAct ? '' : 'disabled'}>Alles annuleren</button></div></div>`;
}

function wallTileHtml(app, live) {
  const w = app.selWall;
  if (!w) return '';
  const canAct = app.canAct;
  const idx = tileIndex(w.i, w.j);
  const job = wallJobAt(live, idx);
  if (job) {
    const x = wallWork(live).find((y) => y.q === job);
    const busy = x.start <= app.now();
    return `<div class="card"><h3>${icon('hammer')} ${job.g ? 'Deze poort' : 'Dit muurstuk'} <span class="right">in aanbouw</span></h3>
      ${busy ? bar(x.start, x.end) : ''}<div class="row small" style="margin-top:6px"><span class="grow muted">${busy ? '' : 'Wacht op zijn beurt. '}Klaar over</span>${timer(x.end)}</div>
      <div class="actions"><button class="btn small" data-action="wallTileRemove" data-i="${w.i}" data-j="${w.j}" ${canAct ? '' : 'disabled'}>Annuleren (alles terug)</button></div></div>`;
  }
  const gate = (live.gates || []).includes(idx);
  if (!gate && !(live.walls || []).includes(idx)) return ''; // intussen verdwenen
  const block = wallMoveBlock(live); // beschadigd, een bres of nog in aanbouw: niet verplaatsen
  const mvOff = canAct && !block ? '' : 'disabled';
  if (gate) {
    return `<div class="card"><h3>${icon('castle')} Deze poort</h3>
      <p class="small muted" style="margin:0">2 tegels breed. Gaat vanzelf open als je troepen erdoor willen en weer dicht als ze voorbij zijn.</p>
      <div class="actions move-row"><button class="btn" data-action="moveWall" data-what="gate" data-i="${w.i}" data-j="${w.j}" ${mvOff}>${icon('move')} Poort verplaatsen</button></div>${block ? `<p class="small muted" style="margin:4px 0 0">${block}</p>` : ''}
      <div class="actions"><button class="btn danger small" data-action="wallTileRemove" data-i="${w.i}" data-j="${w.j}" ${canAct ? '' : 'disabled'}>Poort afbreken</button></div></div>`;
  }
  const err = checkPlaceGate(live, w.i, w.j);
  const run = wallRun(live, w.i, w.j).length;
  const plan = plannedWalls(live); const span = gateSpan(plan, w.i, w.j); const std = new Set(plan.walls || []); const built = new Set(live.walls || []);
  const gCost = gateCost(live, span ? span.tiles.filter(([a, b]) => !std.has(tileIndex(a, b))).length : 0);
  const gOpen = span ? span.tiles.filter(([a, b]) => !built.has(tileIndex(a, b))).length : 0; // nog te metselen tegels van de poort
  return `<div class="card"><h3>${icon('hammer')} Dit muurstuk</h3>
    <div class="small muted" style="margin-bottom:4px">Verplaatsen (gratis):</div>
    <div class="actions move-row" style="margin-top:0"><button class="btn" data-action="moveWall" data-what="one" data-i="${w.i}" data-j="${w.j}" ${mvOff}>${icon('move')} Dit muurstuk</button>
      ${run > 1 ? `<button class="btn" data-action="moveWall" data-what="run" data-i="${w.i}" data-j="${w.j}" ${mvOff}>${icon('move')} Rechte muur (${run})</button>` : ''}</div>
    ${block ? `<p class="small muted" style="margin:0 0 6px">${block}</p>` : ''}
    <div class="small muted">Poort maken (2 tegels breed, met het muurstuk ernaast): ${costHtml(gCost, live.res)}${gOpen ? ` ${icon('clock')} ${fmtDuration(wallTileTime(live, app.data.world.speed, gOpen))}` : ''}</div>
    ${err && !/grondstoffen/.test(err) ? `<p class="req">${err}</p>` : ''}
    <div class="actions"><button class="btn small" data-action="gateHere" data-i="${w.i}" data-j="${w.j}" ${canAct && !err ? '' : 'disabled'}>Poort van maken</button>
      <button class="btn danger small" data-action="wallTileRemove" data-i="${w.i}" data-j="${w.j}" ${canAct ? '' : 'disabled'}>Afbreken</button></div></div>`;
}

// havenhuis: bootjes (bouwen, hoeveel bemand) en wat de vissers opbrengen
function harborHtml(app, live, b) {
  const d = app.data;
  const max = maxBoats(live); const boats = live.boats || 0; const ready = boatsReady(live);
  const fish = live.villagers.fish || 0;
  const per = FISH.rate * (1 + 0.1 * (age(live) - 1)) * d.world.speed * (1 + boost(live).food) * fishMult(live);
  const farm = GATHER_RATE.food * (1 + 0.1 * (age(live) - 1)) * d.world.speed * (1 + boost(live).food);
  const job = live.boatJob;
  const err = checkBoat(live);
  const kind = kindOf(b.level); const names = SHIP_NAMES[fleetCiv(live.civ)]; const img = `<img src="${shipThumb(kind, live.civ)}" alt="">`;
  const boatIcons = Array.from({ length: FISH.boats[FISH.boats.length - 1] }, (_, k) => `<span class="boat-slot ${k < ready ? (k < Math.ceil(fish / FISH.crew) ? 'on' : 'idle') : k < max ? 'free' : 'locked'}" title="${k < ready ? (k < Math.ceil(fish / FISH.crew) ? 'vaart uit' : 'ligt aan de steiger: geef vissers') : k < max ? 'plaats voor een bootje' : 'meer bootjes op een hoger niveau'}">${img}</span>`).join('');
  const next = kind < 2 ? `<span class="muted">· vanaf niveau ${kind ? 5 : 3}: ${names[kind + 1]}</span>` : '';
  return `<div class="card"><h3>${icon('fish')} Vissersbootjes <span class="right">${boats}/${max}</span></h3>
    <div class="boat-slots">${boatIcons}</div>
    <p class="small boat-name"><b>${names[kind][0].toUpperCase() + names[kind].slice(1)}</b> ${next}</p>
    <dl class="kv"><dt>Vissers</dt><dd>${fish}/${ready * FISH.crew} (${FISH.crew} per bootje)</dd>
      <dt>Vangst per visser</dt><dd>${fmt(per)} voedsel/u <span class="muted">(boer: ${fmt(farm)})</span></dd>
      <dt>Vangst in totaal</dt><dd>+${fmt(per * fish)} voedsel/u</dd></dl>
    ${job ? `<div class="job"><span>Bootje in aanbouw</span> <span data-end="${job.end}"></span><div class="bar"><i data-start="${job.start}" data-end="${job.end}"></i></div></div>`
      : `<div class="row small" style="margin-top:6px"><span class="grow">Nieuw bootje: ${costHtml(FISH.boatCost, live.res)} <span class="muted">${fmtDuration(boatTime(live, d.world.speed))}</span></span>
      <button class="btn small primary" data-action="buildBoat" ${app.canAct && !err ? '' : 'disabled'}>${icon('hammer')} Bootje bouwen</button></div>
      ${err && !/grondstoffen/.test(err) ? `<p class="small muted" style="margin:4px 0 0">${err}</p>` : ''}`}
    ${ready && fish < ready * FISH.crew ? `<p class="small" style="margin:6px 0 0">Er is nog plaats aan boord: geef dorpelingen de taak <b>Vissers</b>.</p>` : ''}
    <div class="actions"><button class="btn" data-action="deselect">Dorpelingen verdelen</button></div>
    <p class="small muted" style="margin:6px 0 0">Elk niveau: een bootje meer (hooguit ${FISH.boats[FISH.boats.length - 1]}) en ${Math.round(FISH.levelBonus * 100)}% sneller vissen. Op niveau 3 en 5 krijg je grotere boten, op niveau 5 ook een vuurtoren.</p></div>`;
}

// Ram of katapult? (belegwerkplaats) In gewone taal, met de getallen uit de regels.
function siegeHelpHtml(live) {
  const R = dec(CATAPULT.range);
  const cat = techDone(live, 'catapult'); const fire = techDone(live, 'firestones');
  return `<div class="card"><h3>${icon('hammer')} Ram of katapult?</h3>
    <ul class="small unlock-list">
      <li><b>Stormram</b>: moet tot tegen de muur of de poort rijden, maar slaat er hard op. Hij vecht <b>niet</b> tegen soldaten en verdedigt ook niet: stuur altijd een leger mee. (Een katapult schiet wel op soldaten.)</li>
      <li><b>Katapult</b>: heel traag, maar schiet van ${R} tegels ver op muren, poorten en torens: verder dan de schutters op de muur
        (${dec(FB.ranged)} tegels, met taxusboog ${dec(FB.ranged + 1)}; op de muur even ver) en de hoogste toren (${dec(towerRange(5))}, met torenkruisbogen ${dec(towerRange(5, true))}).
        Hij blijft zelf buiten hun bereik. Bescherm hem tegen een uitval van de verdediger.</li>
      <li>${cat ? `${icon('check')} Katapult onderzocht.` : `Eerst onderzoeken in de <b>Academie</b> (soort Belegering): <b>${TECHS.catapult.name}</b>.`}
        ${fire ? `${icon('check')} Brandende projectielen: ${Math.round((CATAPULT.fire - 1) * 100)}% meer schade aan muren, en de vlammen raken ook wie ernaast staat.`
    : `Daarna: <b>${TECHS.firestones.name}</b> (${Math.round((CATAPULT.fire - 1) * 100)}% meer schade aan muren, poorten en torens; vlammen raken ook wie ernaast staat).`}</li>
      <li><b>Zonder rammen of katapulten</b> moeten je soldaten een poort met hun zwaarden openhakken: heel traag, en er kan maar een handvol
        tegelijk aan één muurstuk staan (meer soldaten helpt niet). In een automatische slag telt je aanval dan minder (tegen muur 5: ruiters
        −${Math.round(Math.min(COMBAT.wallMaxPen, 4.5 * COMBAT.wallAtk.cav) * 100)}%, voetvolk −${Math.round(Math.min(COMBAT.wallMaxPen, 4.5 * COMBAT.wallAtk.inf) * 100)}%) en verdedigt de stad beter.
        Elke ram heft één muurniveau op, een katapult twee. Wie wint, kost de muur levens; met rammen veel meer en ligt er ook een stuk muur in puin.</li>
    </ul></div>`;
}

// een percentage met hooguit één cijfer na de komma (2,5%)
const pct1 = (v) => `${dec(v * 100)}%`;

// Wat een priester doet (kathedraal): in gewone taal, met de getallen uit de regels en van deze stad
function priestHelpHtml(live) {
  const per = healPer(bLevel(live, 'cathedral'), live.tech); const top = healPer(PRIEST.heal.length, { healing: 1 });
  return `<div class="card"><h3>${icon('star')} Wat doet een priester?</h3>
    <p class="small" style="margin:0 0 4px">Stuur priesters mee met je leger (of hou ze thuis bij je verdedigers). Ze vechten zelf amper, maar hun geloof geeft je soldaten moed:</p>
    <ul class="small unlock-list">
      <li>In een slag die je <b>zelf bestuurt</b>: elk regiment binnen ${PRIEST.aura} tegels van een priester verliest ${Math.round((1 - PRIEST.moLoss) * 100)}% minder moed,
        slaat pas op de vlucht onder ${PRIEST.rout}% moed (anders ${FB.rout}%) en krijgt zijn moed ${PRIEST.regen}× zo snel terug. Je ziet het aan een <b>gouden zonnetje</b> boven de vlag.
        Elke priester loopt apart, met zijn eigen kaartje. Laat je de computer sturen, dan verdeelt hij ze over je regimenten.</li>
      <li>In een <b>automatische</b> slag: één priester per ${PRIEST.per} soldaten geeft volle steun: +${Math.round(PRIEST.auto * 100)}% kracht, en je soldaten zijn niet bang van olifanten.</li>
      <li><b>Gewonden verzorgen</b>: win je een slag, als aanvaller of als verdediger, dan komt per priester die overleeft <b>${pct1(per)}</b> van je gesneuvelden terug.
        Hooguit ${PRIEST.healMax} priesters tellen: nu dus tot <b>${pct1(per * PRIEST.healMax)}</b>. Belegeringstuig en edelmannen kunnen ze niet helpen.</li>
      <li><b>Achter de troepen</b>: priesters blijven vlak achter je soldaten. Win je een automatische slag, dan verlies je er maar een derde zoveel van als gemiddeld van je leger. Verlies je, dan sneuvelen ze mee.</li>
    </ul>
    <p class="small muted" style="margin:4px 0 0">Per priester: ${PRIEST.heal.map((v, i) => `${pct1(v)} met een kathedraal op niveau ${i + 1}`).join(', ')}. Het onderzoek <b>${TECHS.healing.name}</b> in de Academie${techDone(live, 'healing') ? ' (heb je al)' : ''} doet er ${pct1(TECHS.healing.auto.heal)} bij.
      Met alles erop en eraan: ${pct1(top)} per priester, dus tot ${pct1(top * PRIEST.healMax)}.</p></div>`;
}

// Molen en gildehuis werken vanzelf: je maakt of traint er niets. Toon wat ze nu per uur opleveren (de stad met en
// zonder dit gebouw uitgerekend) en wanneer het volgende niveau kan.
function boostHtml(app, live, b) {
  const def = BUILDINGS[b.type];
  const bo = def.boost;
  const L = b.level;
  const rs = RES.filter((r) => bo[r]);
  const all = rs.length === RES.length;
  const speed = app.data.world.speed;
  const now = rates(live, speed);
  const without = rates({ ...live, buildings: live.buildings.filter((x) => x.id !== b.id) }, speed);
  const extra = `<div class="cost" style="justify-content:flex-end">${rs.map((r) => `<span>${resImg(r, '')}+${fmt(now[r] - without[r])}/u</span>`).join('')}</div>`;
  const tot = boost(live);
  const what = all ? 'voedsel, hout, steen en goud' : rs.map((r) => RES_NAMES[r].toLowerCase()).join(', ');
  const who = b.type === 'guild' ? 'Je handelaars en ambachtslieden laten' : 'De molen laat';
  let next = '';
  if (L < def.maxLevel) {
    const a = levelAge(b.type, L + 1);
    next = `Niveau ${L + 1}: +${pct(bo[rs[0]] * (L + 1))}${age(live) < a ? ` (kan pas in het ${AGES[a].name})` : ''}.`;
  }
  return `<div class="card"><h3>${icon('star')} Werkt vanzelf</h3>
    <p class="small" style="margin:0 0 6px">Hier maak of train je niets. ${who} al je werkende dorpelingen in de stad (ook
    vissers) meer opbrengen: <b>+${pct(bo[rs[0]])} ${what} per niveau</b>. Hoe meer dorpelingen aan het werk, hoe meer het oplevert.</p>
    <dl class="kv"><dt>Bonus van dit gebouw</dt><dd>+${pct(bo[rs[0]] * L)} ${all ? 'van alles' : what}</dd>
      <dt>Levert je nu op</dt><dd>${extra}</dd>
      ${b.type === 'guild' ? `<dt>Alle bonussen samen</dt><dd><div class="cost" style="justify-content:flex-end">${RES.map((r) => `<span>${resImg(r, '')}+${Math.round(tot[r] * 100)}%</span>`).join('')}</div></dd>` : ''}</dl>
    ${next ? `<p class="small muted" style="margin:6px 0 0">${next}</p>` : ''}</div>`;
}

function buildingInfo(app, live, b) {
  const d = app.data;
  const L = b.level;
  switch (b.type) {
    case 'tc': return trainHtml(app, live, b, ['villager']) + castleHtml(app, live, b);
    case 'barracks': case 'range': case 'stable': case 'workshop':
      return trainHtml(app, live, b, Object.keys(UNITS).filter((k) => UNITS[k].building === b.type)) + (b.type === 'workshop' ? siegeHelpHtml(live) : '');
    case 'house': return `<div class="card"><dl class="kv"><dt>Bevolking door dit huis</dt><dd>+${5 * L}</dd><dt>Totale ruimte</dt><dd>${popCap(live)}</dd></dl></div>`;
    case 'farm': case 'lumber': case 'quarry': case 'goldmine': {
      const r = Object.keys(BUILDINGS[b.type].slots)[0];
      return `<div class="card"><dl class="kv"><dt>Werkplekken (${RES_NAMES[r].toLowerCase()})</dt><dd>+${BUILDINGS[b.type].slots[r] * L}</dd>
        <dt>In totaal</dt><dd>${live.villagers[r]}/${slots(live)[r]} bezet</dd></dl>
        <div class="actions"><button class="btn" data-action="deselect">Dorpelingen verdelen</button></div></div>`;
    }
    case 'storage': return `<div class="card"><dl class="kv"><dt>Opslag per grondstof</dt><dd>${fmt(capacity(live))}</dd><dt>Verborgen voor plunderaars</dt><dd>${fmt(protectAmount(live))}</dd></dl></div>`;
    case 'smithy': return `<div class="card"><dl class="kv"><dt>Bonus aanval en verdediging</dt><dd>+${5 * L}%</dd>
      <dt>Uitrusting van je troepen</dt><dd>${['leer en brons', 'ijzer en maliën', 'plaatharnas'][gearOf(L)]}</dd></dl>
      <p class="small muted" style="margin:6px 0 0">Op niveau 3 krijgen je soldaten ijzeren helmen en maliën, op niveau 5 een glanzend plaatharnas.</p></div>`;
    case 'mill': case 'guild': return boostHtml(app, live, b);
    case 'harbor': return harborHtml(app, live, b);
    case 'lodge': return `<div class="card"><dl class="kv"><dt>Bouwers</dt><dd>${maxBuilds(live)} (+${BUILDINGS.lodge.builders})</dd><dt>Sneller bouwen</dt><dd>${L * 5}%</dd></dl></div>`;
    case 'academy': return academyHtml(app, live, b);
    case 'court': return courtHtml(app, live, b);
    case 'cathedral': return trainHtml(app, live, b, ['priest']) + priestHelpHtml(live) + `<div class="card"><dl class="kv"><dt>Trouw van je volk</dt><dd>${Math.floor(loyalty(live))}/100</dd>
      <dt>Herstel</dt><dd>${dec(loyaltyRegen(live))} per uur</dd><dt>Punten</dt><dd>+${fmt(600 * L)}</dd></dl></div>`;
    case 'tower': {
      const top = TOWER.hp.length - 1;
      const n = Math.max(1, Math.min(top, L));
      return `<div class="card"><dl class="kv"><dt>Schade per pijl</dt><dd>${TOWER.dmg[n]}</dd>
        <dt>Levens</dt><dd>${TOWER.hp[n]}</dd><dt>Bereik</dt><dd>${dec(towerRange(n, techDone(live, 'xbow')))} tegels</dd>
        <dt>Schiet om de</dt><dd>${TOWER.rate / 1000} s</dd><dt>Verdediging (automatisch)</dt><dd>+${80 * L}</dd></dl>
      <p class="small muted" style="margin:6px 0 0">Tijdens een veldslag schiet de toren op de dichtstbijzijnde vijand. Wordt hij gesloopt, dan verliest hij een niveau.
      Een hogere toren schiet verder. Een katapult schiet van ${dec(CATAPULT.range)} tegels ver op je muur en torens, buiten het bereik van elke toren:
      daartegen helpt enkel een uitval door je poort.</p>
      <p class="small muted" style="margin:6px 0 0">In een automatische slag schakelen rammen en katapulten die over zijn na je muur, een deel van je torens uit: één torenniveau per ram, hooguit ${Math.round(COMBAT.towerMaxCut * 100)}%.</p></div>`;
    }
    case 'wall': {
      const n = wallCount(live); const cap = wallCap(live);
      const closed = n && wallEnclosed(live);
      const cut = live.wcut;
      const eff = effectiveWall(live);
      // een aanval zonder rammen of katapulten verliest tot zoveel (per soort, zie wallPenalty in battle.js)
      const pen = (t) => `−${Math.round(Math.min(COMBAT.wallMaxPen, eff * COMBAT.wallAtk[t]) * 100)}%`;
      return `${wallTileHtml(app, live)}${wallBreachHtml(app, live)}${wallWorkHtml(app, live)}${wallStateHtml(app, live)}<div class="card"><dl class="kv"><dt>Muurstukken (met poorten)</dt><dd>${n} / ${cap}</dd>
        <dt>Je stad is</dt><dd>${!n ? 'niet ommuurd' : closed ? '<b style="color:#3f8f3c">volledig ommuurd</b>' : '<b style="color:#b2372a">nog open</b>'}</dd>
        ${L ? `<dt>Een muurstuk plaatsen</dt><dd>${fmtDuration(wallTileTime(live, app.data.world.speed))}</dd>` : ''}
        <dt>Verdedigingsbonus</dt><dd>${eff ? `+${Math.round(eff * COMBAT.wallBonus * 100)}% en +${fmt(eff * COMBAT.wallFlat)}${closed ? '' : ' (30% zolang er een gat is)'}` : '—'}</dd>
        ${eff ? `<dt>Aanval zonder rammen</dt><dd>ruiters ${pen('cav')}, voetvolk ${pen('inf')}, schutters ${pen('rng')}</dd>` : ''}</dl>
      <p class="small muted" style="margin:6px 0 0">Komt een vijand <b>zonder rammen of katapulten</b>, dan moet hij je poort traag openhakken:
      zijn aanval is zwakker en je verdediging sterker. Elke ram (een katapult telt als 2) heft één niveau van je muur op.</p>
      <p class="small muted" style="margin:6px 0 0">Plaats muren zelf, tegel per tegel. Je metselaars bouwen ze een voor een: hoe hoger het niveau, hoe langer een stuk duurt. Een gesloten ring rond je stadscentrum verdedigt volledig.
      Je krijgt genoeg muur voor <b>één ring</b> langs de rand van je bouwgrond (hoeken en poorten inbegrepen): nu ${cap} muurstukken.
      Een hoger tijdperk of gekochte grond geeft meer. Een tweede muur binnen je muur kan niet.
      Is je stad helemaal ommuurd, dan gaan je troepen enkel via een <b>poort</b> naar binnen en buiten.
      Vanaf niveau 3 worden houten palissades stenen muren; een hoger tijdperk laat sterkere muren toe.</p>
      ${cut && cut.n ? `<p class="small" style="margin:6px 0 0">${icon('check')} ${wallCutText(cut)}</p>` : ''}
      <div class="actions" style="flex-wrap:wrap"><button class="btn primary" data-action="wallMode" ${L && app.canAct ? '' : 'disabled'}>${icon('hammer')} Muren plaatsen</button>
        <button class="btn" data-action="gateMode" ${L && app.canAct ? '' : 'disabled'}>Poort maken</button></div></div>`;
    }
    case 'monument': return `<div class="card"><dl class="kv"><dt>Punten van dit monument</dt><dd>${fmt(1500 * L)}+</dd>
      <dt>Trouw herstelt sneller</dt><dd>+${dec(BUILDINGS.monument.loyalty * L)} per uur</dd><dt>Herstel in totaal</dt><dd>${dec(loyaltyRegen(live))} per uur</dd></dl>
      <p class="small muted" style="margin:6px 0 0">Bescherm het goed: vijandelijke rammen kunnen het afbreken.</p></div>
      ${relicCardHtml(app, true)}`;
    case 'market': return marketHtml(app, live);
    default: return '';
  }
}

export function maxTrain(live, unit, away) {
  const u = UNITS[unit];
  let n = 500;
  for (const r of RES) if (u.cost[r]) n = Math.min(n, Math.floor((live.res[r] + 1e-6) / u.cost[r]));
  n = Math.min(n, Math.floor((popCap(live) - homePop(live) - away) / u.pop));
  return Math.max(0, n);
}

// is de bevolking te vol voor nog één van deze eenheid?
const popFull = (app, live, u) => homePop(live) + (app.data.awayPop || 0) + u.pop > popCap(live);

// De cijfers van een soldaat, elk met een woord erbij (een tooltip zie je niet op een gsm).
// Verdediging krijgt een eigen regel: één getal per soort vijand.
function unitStatsHtml(u) {
  const st = (ic, label, val, tip) => `<span class="us" title="${tip}">${icon(ic)} ${label} <b>${val}</b></span>`;
  const df = (label, val) => `<span class="us">${label} <b>${val}</b></span>`;
  return `<div class="stats">
    ${st('heart', 'Leven', u.hp, 'Levenspunten: zoveel schade kan hij hebben voor hij valt')}
    ${u.wallsOnly ? st('swords', 'Aanval', 'enkel muren', 'Slaat op muren, poorten en torens, niet op soldaten') : st('swords', 'Aanval', u.atk, 'Hoe hard hij toeslaat')}
    ${st('horse', 'Snelheid', u.speed, 'Vakjes per uur op de wereldkaart: hoe hoger, hoe sneller')}
    ${st('cart', 'Draagt', u.carry, 'Zoveel grondstoffen draagt hij na een gewonnen aanval mee naar huis')}
    ${u.pop > 1 ? st('people', 'Bevolking', u.pop, 'Zoveel plaatsen van je bevolking neemt hij in') : ''}
    ${u.wallsOnly ? st('shield', 'Verdedigt', 'niet', 'Helpt niet mee als je stad wordt aangevallen')
    : `<div class="us-def" title="Hoe goed hij zich verweert tegen elk soort vijand: hoe hoger, hoe minder verlies">
      <span class="us">${icon('shield')} Verdediging tegen:</span>
      <span class="us-vs">${df('voetvolk', u.def.inf)}<i>·</i>${df('ruiters', u.def.cav)}<i>·</i>${df('schutters', u.def.rng)}</span></div>`}
  </div>`;
}

// verkenner en spionnenvanger: geen gevechtscijfers, want ze vechten niet mee
const spyStatsHtml = (u) => `<div class="stats">${u.scout ? `<span class="us" title="Vakjes per uur op de wereldkaart">${icon('horse')} Snelheid <b>${u.speed}</b></span>` : `<span class="us">${icon('home')} Blijft <b>altijd thuis</b></span>`}
    <span class="us" title="Hij doet niet mee in een slag en sneuvelt er ook niet">${icon('shield')} Vecht <b>niet mee</b></span></div>`;

// bij de eenheid zelf: welke elite-upgrade heeft ze?
function eliteUnitHtml(live, k) {
  const U = UPGRADES[eliteOf(live.tech)];
  return U && U.unit === k ? `<div class="small elite-note">${icon('star')} <span><b>${U.name}</b>: ${U.desc} <span class="muted">(enkel als je zelf bestuurt)</span></span></div>` : '';
}

function trainHtml(app, live, b, units, title = null, cls = '') {
  const d = app.data;
  const canAct = app.canAct;
  let html = `<div class="card ${cls}"><h3>${title || `${icon('target')} Trainen`}</h3>`;
  if (trainSlowed(live) && units.some((k) => k !== 'villager')) html += `<p class="small req">${icon('crown')} Je volk is niet helemaal trouw (${Math.floor(loyalty(live))}/${LOYALTY.max}): je leger traint op ${TRAIN_SLOW} van de gewone snelheid.</p>`;
  for (const k of units) {
    const u = UNITS[k];
    const err = checkTrain(live, k, 1, d.awayPop, u.noble ? awayNobles(app) : 0);
    const locked = age(live) < u.age || bLevel(live, u.building) < u.bl;
    const max = u.noble ? (err ? 0 : 1) : maxTrain(live, k, d.awayPop);
    const lvl = u.queue === 'castle' ? b.level - CASTLE_LEVEL + 1 : b.level;
    const t = Math.round((u.time * Math.pow(0.85, Math.max(0, lvl - 1))) / d.world.speed * trainFactor(live, k) * drillFactor(live, k));
    html += `<div class="urow"><img src="${unitThumb(k, d.team.color)}" alt="">
      <div><div class="nm">${uName(k)}${k === 'catcher' ? ' <span class="muted small">(spionnenvanger)</span>' : ''}${u.unique ? ` <span class="elite-tag">${icon('star')} elite</span>` : ''}</div>
      ${u.spy ? spyStatsHtml(u) : u.atk !== undefined && ARMY_UNITS.includes(k) ? unitStatsHtml(u) : ''}
      ${u.desc ? `<div class="small muted">${u.desc}</div>` : ''}${eliteUnitHtml(live, k)}
      <div class="row small" style="margin-top:3px">${costHtml(u.cost, live.res)}<span class="muted">${icon('clock')} ${fmtDuration(t * 1000)}</span></div>
      ${locked ? `<p class="req">${err}</p>` : `<div class="trainrow">
        <input class="num" type="number" min="1" max="${Math.max(1, max)}" value="${Math.min(Math.max(1, max), k === 'villager' ? 5 : 10)}" id="tn-${k}">
        <button class="btn small" data-action="setmax" data-unit="${k}" data-max="${max}">max ${max}</button>
        <button class="btn primary small" data-action="train" data-unit="${k}" ${!canAct || max < 1 ? 'disabled' : ''}>Trainen</button>
      </div>${max < 1 && err ? `<p class="req">${err}</p>` : ''}${max < 1 && popFull(app, live, u) && (ARMY_UNITS.some((x) => live.units[x]) || (k !== 'villager' && villDismissable(live))) ? `<p class="small">
        <button class="btn small" data-action="dismissOpen" data-need="${k}" ${canAct ? '' : 'disabled'}>${icon('minus')} ${k === 'villager' ? 'Troepen' : 'Troepen of dorpelingen'} ontslaan om plaats te maken</button></p>` : ''}`}
      </div></div>`;
  }
  html += '</div>';
  // de wachtrij(en) van deze eenheden: elite van je volk staat in de rij van het kasteel, niet in die van het stadscentrum
  const qs = {};
  for (const k of units) {
    const key = UNITS[k].queue || UNITS[k].building;
    if ((live.queues[key] || []).length) qs[key] = live.queues[key];
  }
  if (Object.keys(qs).length) html += trainQueueHtml(app, qs);
  return html;
}

// grotere karavanen dankzij onderzoek (Handel in de Academie), of een tip als je het nog niet hebt
function shipNote(live) {
  const m = shipMult(live.tech);
  if (m > 1) return ` (+${Math.round((m - 1) * 100)}% dankzij ${TECH_IDS.filter((id) => TECHS[id].ship && live.tech[id]).map((id) => TECHS[id].name).join(' en ')})${shipBuffNote(live)}`;
  return shipBuffNote(live) || (bLevel(live, 'academy') ? ' (meer met het onderzoek Handel in de Academie)' : '');
}

// de laatste ruilen met de handelaars (s.trades, zie doTrade): wanneer, wat je gaf en wat je kreeg
function tradeLogHtml(app, live) {
  const list = live.trades || [];
  if (!list.length) return '<p class="small muted trade-none">Hier komen je laatste ruilen te staan.</p>';
  const when = (t) => {
    const d = new Date(t - (app.offset || 0));
    const day = new Date().toDateString() === d.toDateString() ? '' : `${d.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' })} `;
    return `${day}${d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })}`;
  };
  return `<div class="trade-log"><div class="small muted">Je laatste ruilen</div><div class="trade-rows">${list.map((r) => `<div class="small trade-row">
      <span class="muted">${when(r.t)}</span><span title="${RES_NAMES[r.give]} gegeven">−${fmt(r.n)} ${resImg(r.give)}</span><span title="${RES_NAMES[r.get]} gekregen">+${fmt(r.m)} ${resImg(r.get)}</span>
      ${r.x ? `<span class="lost">${fmt(r.x)} verloren: je opslag was vol</span>` : ''}</div>`).join('')}</div></div>`;
}

function marketHtml(app, live) {
  const rate = marketRate(live);
  const canAct = app.canAct;
  const L = bLevel(live, 'market');
  const opts = (sel) => RES.map((r) => `<option value="${r}" ${r === sel ? 'selected' : ''}>${RES_NAMES[r]}</option>`).join('');
  return `<div class="card"><h3>${icon('scales')} Ruilen met handelaars</h3>
    <p class="small muted" style="margin:0 0 6px">Handelaars geven <b>${Math.round(rate * 100)}%</b> van wat je dorpelingen er zelf in dezelfde tijd van zouden maken.
      Zelf verzamelen levert dus altijd meer op dan ruilen. Voor 100 krijg je:</p>
    <table class="trade-tbl"><tr><th>je geeft</th>${RES.map((r) => `<th title="${RES_NAMES[r]}">${resImg(r)}</th>`).join('')}</tr>
      ${RES.map((g) => `<tr><td>100 ${resImg(g)}</td>${RES.map((r) => `<td>${g === r ? '<span class="muted">·</span>' : Math.floor(tradeRate(live, g, r) * 100 + 1e-6)}</td>`).join('')}</tr>`).join('')}</table>
    <div class="trainrow"><select class="field" id="tr-give" style="width:auto">${opts('food')}</select> →
      <select class="field" id="tr-get" style="width:auto">${opts('gold')}</select></div>
    <div class="trainrow"><input class="num" id="tr-amount" type="number" min="10" step="10" value="1000">
      <button class="btn primary small" data-action="trade" ${canAct ? '' : 'disabled'}>Ruilen</button></div>
    ${tradeLogHtml(app, live)}</div>
    <div class="card"><h3>${icon('cart')} Karavaan naar bondgenoot</h3>
    <p class="small muted" style="margin:0 0 6px">Max. ${fmt(shipMax(L, live.tech, live.buffs))} grondstoffen per karavaan${shipNote(live)}, naar eenzelfde speler één karavaan per ${MARKET.tradeGapMs / 3600000} uur. Kies je bondgenoot op de wereldkaart of hieronder.</p>
    <div id="allyList" class="small muted">Bondgenoten laden…</div></div>`;
}

// ---------- wereldpaneel ----------
// een leger onderweg (aangetikt op de wereldkaart): wie, waarheen, wanneer; een aanval op je stad kan je tegemoet gaan
function marchPanelHtml(app, m) {
  const d = app.data;
  const back = m.status === 'back';
  const [ic, nm] = KIND[m.kind] || ['flag', m.kind];
  const mineTown = m.to.kind === 'town' && m.to.id === d.town.id;
  const title = m.kind === 'intercept' ? (m.ally ? 'Je troepen gaan een leger tegemoet' : `${esc(m.player)} gaat je leger tegemoet`)
    : !m.ally ? `${m.betray ? 'Verraad: ' : ''}${nm} van ${esc(m.player)}` : `${m.own ? 'Jouw' : esc(m.player)} ${nm.toLowerCase()}${back ? ' (terug)' : ''}`;
  const where = m.kind === 'intercept' ? `vanuit ${esc(m.from.name)} · open veldslag` : `${esc(m.from.name)} → ${esc(m.to.name)}`;
  let html = `<div class="ph"><div><h2>${icon(ic)} ${title}</h2><div class="lvl">${where}</div></div></div>
    <div class="card">${marchItem(m, app, !canIntercept(app, m))}</div>`;
  if (!m.ally && m.kind === 'attack' && mineTown && m.status !== 'back') {
    const mine = myIntercept(app, m);
    if (mine) {
      html += `<div class="card"><h3>${icon('shield')} Je troepen zijn onderweg</h3><p class="small" style="margin:0">Ze ontmoeten dit leger
        ${clockTime(mine.arriveAt - (app.offset || 0))} (over ${timer(mine.arriveAt)}) voor een open veldslag. ${marchCargo(mine)}</p></div>`;
    } else if (canIntercept(app, m)) {
      html += `<div class="card"><h3>${icon('shield')} Open veldslag</h3>
        <p class="small" style="margin:0 0 6px">Ga dit leger tegemoet met troepen van thuis. Win je, dan keert het terug en blijft je voorraad
        gespaard. Verlies je, dan kan het met wat overblijft verder naar je stad, waar je muren en torens nog wachten.</p>
        <div class="actions"><button class="btn primary" data-action="intercept" data-id="${m.id}" ${app.canAct ? '' : 'disabled'}>${icon('shield')} Tegemoet gaan</button></div></div>`;
    } else if (m.status === 'out' && m.fought) {
      html += `<p class="small muted">${icon('shield')} Je ging dit leger al tegemoet en verloor: een tweede keer kan niet. Je muren, torens en
        de troepen die thuis bleven, wachten het op.</p>`;
    } else if (m.status === 'out') {
      html += `<p class="small muted">${icon('clock')} Te laat om dit leger nog tegemoet te gaan: het staat bijna aan je poort.</p>`;
    }
  }
  return html + `<div class="actions"><button class="btn ghost" data-action="deselect">← Overzicht</button></div>`;
}

// Een roverskamp zoals het nu is (of op tijdstip at), precies zoals de server het rekent: gegroeid sinds het ontstond, zonder de
// rovers die in een afgeslagen aanval sneuvelden (hurt; ze vullen aan tot healAt) en met de extra buit.
export function roverCamp(app, c, at = app.now()) {
  return campNow(c.level, { born: c.born, hurt: c.hurt, extra: c.extra }, at, app.data.world.speed);
}

const growTxt = (g) => `troepen ×${dec(g.troops)} · buit ×${dec(g.loot)}`;
const sumOf = (r) => RES.reduce((a, k) => a + (r[k] || 0), 0);

function campPanelHtml(app, c) {
  const me = app.data.town;
  const now = app.now();
  const dist = Math.hypot(c.x - me.x, c.y - me.y);
  const cn = roverCamp(app, c, now);
  const speed = app.data.world.speed;
  const day = 86400000 / speed;
  const next = roverCamp(app, c, now + day);
  const maxed = cn.grow.troops >= CAMP.growMax && cn.grow.loot >= CAMP.lootMax;
  const u = cn.units;
  const weak = cn.healAt > 0; // na een afgeslagen aanval: de verslagen rovers zijn weg, tot het kamp hersteld is
  const bounty = bountyOf(u);
  // past de buit in je opslag?
  const live = app.live;
  const room = live ? Math.max(0, Math.min(...RES.map((r) => capacity(live) - (live.res[r] || 0)))) : Infinity;
  const most = Math.max(...RES.map((r) => cn.res[r] + bounty[r]));
  return `<div class="ph"><div><h2>Roverskamp</h2><div class="lvl">Niveau ${c.level} · positie (${c.x}, ${c.y}) · ${dist.toFixed(1)} tegels</div></div></div>
    <p class="desc">Rovers plunderen de vallei: aan te vallen, ook tijdens je vrede. Hoe langer niemand ze verslaat, hoe groter
      en vooral <b>hoe rijker</b> het kamp: de buit groeit sneller dan de troepen. Wie wint, neemt <b>de hele schat</b> mee op de karren van de
      rovers (niet enkel wat je troepen dragen). Daarna verdwijnt het kamp en duiken er elders nieuwe rovers op.</p>
    ${targetMarchesHtml(app, 'camp', c.id)}
    <div class="card"><dl class="kv">
      <dt>Hier sinds</dt><dd>${fmtDuration(Math.max(0, now - cn.born))}${cn.grow.days * 24 < CAMP.newHours ? ' · <b>nieuw</b>' : ''}</dd>
      <dt>Gegroeid</dt><dd>${growTxt(cn.grow)}</dd>
      <dt>Over een dag</dt><dd>${maxed ? 'niet groter meer: het kamp is op zijn sterkst en rijkst' : growTxt(next.grow)}</dd>
    </dl>
    ${weak ? `<p class="small">${icon('shield')} <b>Verzwakt</b> door een afgeslagen aanval: nog ${fmt(countUnits(u))} van de ${fmt(countUnits(cn.full))} rovers. Ze vullen hun rangen weer aan (volle sterkte over ${timer(cn.healAt)}).</p>` : ''}
    ${c.extra && sumOf(c.extra) ? `<p class="small muted">De rovers raapten de uitrusting van gesneuvelde aanvallers op: die zit nu ook in de buit.</p>` : ''}</div>
    <div class="card"><h3>Bezetting nu</h3><div class="unitgrid">${Object.keys(cn.full).filter((k) => cn.full[k]).map((k) => `<div class="ucell"><img src="${unitThumb(k, '#333333')}" alt=""><b>${fmt(u[k])}${weak ? `<small> / ${fmt(cn.full[k])}</small>` : ''}</b>${uName(k)}</div>`).join('')}</div>
      <p class="small muted" style="margin:8px 0 2px">Buit (alles gaat mee als je wint):</p>${costHtml(cn.res)}
      <p class="small muted" style="margin:8px 0 2px">Plus krijgsbuit als je alle rovers verslaat (${Math.round(WAR.bounty * 100)}% van hun uitrusting):</p>${costHtml(bounty)}
      ${most > room ? `<p class="req small">${icon('cart')} Je opslag heeft nog maar plaats voor ${fmt(room)} per grondstof: wat te veel is, gaat verloren als je leger thuiskomt.</p>` : ''}</div>
    <div class="actions"><button class="btn danger" data-action="send" data-kind="attack" ${app.canAct ? '' : 'disabled'}>${icon('swords')} Aanvallen</button>
    <button class="btn" data-action="send" data-kind="scout" ${app.canAct ? '' : 'disabled'}>${icon('magnifier')} Verkennen</button></div>`;
}

// een relikwie in deze stad: wat jij (of je clan) erover weet
function relicNoteHtml(app, t) {
  const hs = app.map && app.map.hill;
  if (!hs || !(hs.relicTowns || []).includes(t.id)) return '';
  const seen = hs.seen && hs.seen[t.id];
  if (seen) {
    const when = new Date(seen.at - (app.offset || 0)).toLocaleString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return `<p class="small relic-note">${icon('relic')} Je clan zag hier een <b>relikwie</b> (${when}${seen.by ? `, ${esc(seen.by)}` : ''}). Misschien is ze intussen verplaatst: enkel een nieuwe aanval of verkenning toont het.</p>`;
  }
  return `<p class="small relic-note">${icon('relic')} Hier ligt een <b>relikwie</b>.${hs.hidden ? ' Enkel jullie clan ziet dat.' : ''}</p>`;
}

export function worldPanelHtml(app, sel) {
  const d = app.data;
  const now = app.now();
  if (!sel) return worldOverviewHtml(app);
  if (sel.kind === 'xmas') return xmasPanelHtml(app);
  if (sel.kind === 'quest' || (sel.kind === 'march' && sel.obj.kind === 'royal')) return questPanelHtml(app, sel.kind === 'quest' ? sel.obj : { id: sel.obj.to.id });
  if (sel.kind === 'march') return marchPanelHtml(app, sel.obj);
  if (sel.kind === 'hill') return hillPanelHtml(app, sel.obj);
  const me = d.town;
  if (sel.kind === 'camp') return campPanelHtml(app, sel.obj);
  const t = sel.obj;
  const team = app.map && app.map.teams.find((x) => x.id === t.teamId);
  const mine = t.id === me.id;
  const ally = t.teamId === d.me.teamId;
  const dist = Math.hypot(t.x - me.x, t.y - me.y);
  let html = `<div class="ph"><img class="thumb" src="${buildingThumb('tc', t.age, team ? team.color : '#888', t.civ)}" alt="">
    <div><h2>${esc(t.name)}</h2><div class="lvl">${esc(t.player)}${titleTag(t.title)} ${t.bot ? `· <span class="bot-tag" title="Een computerspeler: bouwt zijn rijk uit en valt aan zoals een echte speler. Sterkte: ${t.botTier || 'gemiddeld'} (t.o.v. de echte spelers)">computer${t.botTier ? ` · ${t.botTier}` : ''}</span>` : t.online ? '· <span style="color:#3f8f3c">● online</span>' : ''}</div>
    ${t.civ ? `<div class="small">${civEmblem(t.civ, 14)} ${civName(t.civ)}</div>` : ''}
    ${team ? `<span class="pill" style="background:${team.color}">${esc(team.name)}</span>` : ''}</div></div>
    ${vasOn(t.vassal, now) ? `<p class="vassal-tag">${icon('crown')} Vazal van <b>${esc(t.vassal.lname)}</b>${t.vassal.until ? ` · nog ${timer(t.vassal.until)}` : ''}</p>` : ''}
    <div class="card"><dl class="kv"><dt>Tijdperk</dt><dd>${AGES[t.age].short}</dd><dt>Punten</dt><dd>${fmt(t.score)}</dd>
    <dt>Trouw</dt><dd>${loyBar(t.loyalty ?? 100, (t.loyalty ?? 100) < 50 ? 'low' : '')}${t.shield && t.shield > now ? `<span class="small muted">beschermd nog ${timer(t.shield)}</span>` : ''}${t.unrest && t.unrest > now && (t.loyalty ?? 100) < LOYALTY.max ? `<span class="small muted" title="Na een edelman herstelt de trouw ${LOYALTY.unrestMs / 3600000} uur lang niet">onrust nog ${timer(t.unrest)}</span>` : ''}</dd>${(t.loyalty ?? 100) < LOYALTY.max ? `<dt>Leger</dt><dd>traint op ${TRAIN_SLOW} <span class="small muted">(trouw onder ${LOYALTY.max})</span></dd>` : ''}
    <dt>Gebouwen</dt><dd>${t.buildings}</dd><dt>Muur</dt><dd>${t.wall ? `niveau ${t.wall}` : 'geen'}</dd>
    ${t.monument ? `<dt>Monument</dt><dd>niveau ${t.monument}</dd>` : ''}
    <dt>Positie</dt><dd>(${t.x}, ${t.y})</dd>${mine ? '' : `<dt>Afstand</dt><dd>${dist.toFixed(1)} tegels</dd>`}</dl></div>
    ${relicNoteHtml(app, t)}${mine || ally ? '' : rivalNoteHtml(app.live && app.live.civ, t.civ)}
    ${targetMarchesHtml(app, 'town', t.id)}`;
  // heer en vazal: elkaar helpen mag, aanvallen niet
  const myVassal = vasOn(t.vassal, now) && t.vassal.lord === d.me.id;
  const myLord = app.live && vasOn(app.live.vas, now) && app.live.vas.ltown === t.id;
  if (mine) {
    html += `<div class="actions"><button class="btn primary" data-action="view" data-view="town">${icon('castle')} Naar mijn stad</button></div>`;
  } else if (myVassal || myLord) {
    html += `<p class="desc">${icon('crown')} ${myVassal ? 'Dit is je vazal: je valt hem niet aan, maar je kan hem helpen.' : 'Dit is je heer: je kan hem niet aanvallen. Enkel een clanlid van jou kan je bevrijden, door hem te verslaan.'}</p>
      <div class="actions"><button class="btn green" data-action="send" data-kind="support" ${app.canAct ? '' : 'disabled'}>${icon('shield')} Troepen sturen</button>
      <button class="btn" data-action="send" data-kind="trade" ${app.canAct ? '' : 'disabled'}>${icon('cart')} Grondstoffen</button></div>
      ${tradeNoteHtml(app, t)}`;
  } else if (ally) {
    const peace = now < d.me.peaceEnd || now < (t.peaceEnd || 0);
    html += `<p class="desc">${icon('team')} Dit is je bondgenoot. Help elkaar met troepen en grondstoffen!</p>
      <div class="actions wrapbtns"><button class="btn primary" data-action="visit" data-id="${t.id}">${icon('eye')} Dorp bezoeken</button><button class="btn green" data-action="send" data-kind="support" ${app.canAct ? '' : 'disabled'}>${icon('shield')} Troepen sturen</button>
      <button class="btn" data-action="send" data-kind="trade" ${app.canAct ? '' : 'disabled'}>${icon('cart')} Grondstoffen</button>
      <button class="btn" data-action="dmOpen" data-id="${t.playerId}">${icon('chat')} Bericht</button></div>
      ${tradeNoteHtml(app, t)}${rulesOf(app).clans ? '' : `
      <details class="betray"><summary>${icon('swords')} Verraad…</summary>
      <p class="small muted">Je kan je bondgenoot ook aanvallen terwijl hij nog in je clan zit. Hij en je clan zien je leger aankomen, en de clan kan je daarna ${CLAN.traitorMs / 86400000} dagen lang buitenzetten.</p>
      <div class="actions wrapbtns"><button class="btn danger" data-action="send" data-kind="attack" data-betray="1" ${!peace && app.canAct && !curfewEnd(now) ? '' : 'disabled'}>${icon('swords')} Bondgenoot aanvallen</button>
      <button class="btn" data-action="send" data-kind="scout" data-betray="1" ${!peace && app.canAct ? '' : 'disabled'}>${icon('magnifier')} Verkennen</button></div>
      ${curfewHtml(app)}
      ${peace ? `<p class="small req">${icon('dove')} Nog vrede: aanvallen kan pas na ${clockTime((Math.max(d.me.peaceEnd, t.peaceEnd || 0)) - (app.offset || 0))}.</p>` : ''}</details>`}`;
  } else {
    // vrede: een aanval mag pas aankomen als de vrede van beide spelers voorbij is
    const mine = now < d.me.peaceEnd;
    const theirs = now < (t.peaceEnd || 0);
    if (mine) html += `<p class="req">${icon('dove')} Je hebt nog vrede (nog ${timer(d.me.peaceEnd)}): tot dan kan je geen spelers aanvallen, en zij jou niet.</p>`;
    else if (theirs) html += `<p class="req">${icon('dove')} ${esc(t.player)} heeft nog vrede (nog ${timer(t.peaceEnd)}, tot ${clockTime(t.peaceEnd - (app.offset || 0))}). Je leger mag pas daarna aankomen.</p>`;
    // als vazal val je ook de clanleden van je heer niet aan
    const lordTown = app.live && vasOn(app.live.vas, now) && app.map ? app.map.towns.find((x) => x.id === app.live.vas.ltown) : null;
    const lordClan = !!(lordTown && lordTown.teamId && lordTown.teamId === t.teamId);
    if (lordClan) html += `<p class="req">${icon('crown')} ${esc(t.player)} zit in de clan van je heer: zolang je vazal bent, kan je die niet aanvallen.</p>`;
    const nob = (app.live && app.live.units.noble) || 0;
    if (nob && !mine) {
      const why = nobleWhy(app, t);
      html += `<p class="small ${why ? 'req' : 'muted'}">${icon('crown')} ${why ? `Edelmannen kunnen hier niets doen: ${why}.` : `Stuur een edelman mee (hij blijft achteraan): wint je leger, dan zakt de trouw (${nobleHitText(bLevel(app.live, 'court'))}). Eén edelman per aanval.`}</p>`;
    }
    html += `${t.bot ? '' : curfewHtml(app)}<div class="actions"><button class="btn danger" data-action="send" data-kind="attack" ${!mine && !lordClan && app.canAct && !curfewFor(now, !t.bot) ? '' : 'disabled'}>${icon('swords')} Aanvallen</button>
      <button class="btn" data-action="send" data-kind="scout" ${!mine && !lordClan && app.canAct ? '' : 'disabled'}>${icon('magnifier')} Verkennen</button></div>`;
    // onderhandelen en clans: een bericht sturen, uitnodigen in je clan of vragen om bij de zijne te komen
    if (!t.bot) {
      html += `<div class="actions wrapbtns"><button class="btn" data-action="dmOpen" data-id="${t.playerId}">${icon('chat')} Bericht</button>
        <button class="btn" data-action="clanInvite" data-id="${t.playerId}" data-name="${esc(t.player)}">${icon('plus')} In je clan uitnodigen</button>
        ${team ? `<button class="btn" data-action="clanRequest" data-id="${team.id}" data-name="${esc(team.name)}">${icon('flag')} Vraag om bij ${esc(team.name)} te komen</button>` : ''}</div>`;
    }
  }
  return html + `<div class="actions"><button class="btn ghost" data-action="deselect">← Overzicht</button></div>`;
}

const KIND = { attack: ['swords', 'Aanval'], scout: ['magnifier', 'Verkenning'], support: ['shield', 'Versterking'], trade: ['cart', 'Karavaan'], tribute: ['crown', 'Schatting'], return: ['home', 'Terugkeer'], intercept: ['shield', 'Tegemoet'] };

// Open veldslag: een aanval op je eigen stad die je nog tegemoet kan gaan (en de troepen die je er al naartoe stuurde)
export const myIntercept = (app, m) => (app.data.marches || []).find((x) => x.own && x.kind === 'intercept' && x.to.kind === 'march' && x.to.id === m.id && x.status !== 'back');
// (maar één keer per leger: wie het al ontmoette, `fought`, kan het niet opnieuw tegemoet gaan)
export const canIntercept = (app, m) => !m.ally && m.kind === 'attack' && m.status === 'out' && m.to.kind === 'town' && m.to.id === app.data.town.id
  && !m.fought && m.arriveAt - app.now() > INTERCEPT.minMs && !myIntercept(app, m);
// het leger waartegen een onderschepping onderweg is (in de lijst van legers)
const interceptTarget = (app, m) => (app.data.marches || []).find((x) => x.id === m.to.id && x.kind === 'attack');

export function marchesHtml(app) {
  const d = app.data;
  const ms = [...d.marches].sort((a, b) => a.arriveAt - b.arriveAt);
  if (!ms.length) return '<p class="empty">Er zijn geen legers onderweg.</p>';
  return ms.map((m) => marchItem(m, app, true, true)).join('');
}

// go: tikken toont het leger op de wereldkaart. Het bolletje heeft de kleur van zijn lijn op die kaart (world.lineColor).
function marchItem(m, app = null, btns = true, go = false) {
  const [ic, nm] = KIND[m.kind] || ['•', m.kind];
  const hostile = !m.ally;
  const back = m.status === 'back';
  const foe = m.kind === 'intercept' && app ? interceptTarget(app, m) : null;
  const label = m.kind === 'intercept' && !back
    ? (hostile ? `<b style="color:var(--red)">${esc(m.player)} gaat je leger tegemoet</b> (open veldslag)`
      : `Tegemoet: ${foe ? `het leger van ${esc(foe.player)}` : 'een vijandelijk leger'} (open veldslag)`)
    : hostile && back ? (m.recalled ? `<b>${esc(m.player)} trok zich terug</b>: geen aanval op ${esc(m.to.name)}` : `Het leger van ${esc(m.player)} keert terug van ${esc(m.to.name)}`)
    : hostile ? `<b style="color:var(--red)">${m.betray ? 'Verraad! ' : ''}${nm} van ${esc(m.player)}</b> op ${esc(m.to.name)}`
    : m.betray && !back ? `<b style="color:var(--red)">Verraad:</b> ${m.own ? '' : `${esc(m.player)}: `}${nm} → ${esc(m.to.name)}`
    : back ? `${m.own ? '' : `${esc(m.player)}: `}Terug van ${esc(m.to.name)}` : `${m.own ? '' : `${esc(m.player)}: `}${nm} → ${esc(m.to.name)}`;
  const fight = m.status === 'battle' ? ` <b style="color:var(--red)">· veldslag bezig</b>` : '';
  // open veldslag: tegemoet gaan (verdediger) of na een open slag terugkeren (aanvaller)
  let btn = '';
  if (!btns) btn = '';
  else if (app && canIntercept(app, m)) btn = `<button class="btn small" data-action="intercept" data-id="${m.id}" ${app.canAct ? '' : 'disabled'}>${icon('shield')} Tegemoet gaan</button>`;
  // je eigen troepen onderweg terugroepen (na een open veldslag: terugkeren in plaats van door te stoten)
  else if (app && m.own && RECALL_KINDS.includes(m.kind) && m.status === 'out' && m.arriveAt > app.now()) {
    btn = `<button class="btn small" data-action="turnback" data-id="${m.id}" ${app.canAct ? '' : 'disabled'}>${icon('home')} ${m.fought ? 'Terugkeren' : 'Terugroepen'}</button>`;
  }
  const col = app && app.views && app.views.world ? app.views.world.lineColor(m) : null;
  // de slag die eraan komt: zelf besturen of automatisch (niet bij een roverskamp: dat vraagt het spel 5 minuten vooraf)
  const pre = !go && app && m.status === 'out' && m.arriveAt > app.now() && m.to.kind !== 'camp' && m.to.kind !== 'quest' && m.to.kind !== 'xmas' && canPreChoose(app, m)
    ? `<div class="march-pre"><span class="small">${m.kind === 'intercept' ? 'Bij de ontmoeting' : 'Bij aankomst'}:</span> ${preBtns(m)}</div>` : '';
  return `<div class="qitem${go ? ' qgo' : ''}"${go ? ` data-action="armyGo" data-what="march" data-id="${m.id}" title="Toon dit leger op de wereldkaart"` : ''}><span class="qicon">${icon(back ? 'home' : ic)}${col ? `<i class="mdot" style="background:${col}"></i>` : ''}</span>
    <div><div class="nm">${label}${fight}</div><div class="small muted">${marchCargo(m)}</div>
    ${bar(m.departAt, m.arriveAt)}${btn ? `<div class="actions" style="margin-top:4px">${btn}</div>` : ''}${pre}</div>${m.status === 'battle' ? '' : timer(m.arriveAt)}</div>`;
}

// karavaan naar deze stad: nog even wachten? (één per MARKET.tradeGapMs naar eenzelfde speler)
function tradeNoteHtml(app, t) {
  const wait = app.live && t.playerId ? tradeWait(app.live, t.playerId, app.now()) : 0;
  return wait > 0 ? `<p class="small muted">${icon('cart')} Volgende karavaan naar ${esc(t.player || 'deze speler')} kan ${clockTime(Date.now() + wait)} (nog ${fmtDuration(wait)}).</p>` : '';
}

// klokuur (en dag als het niet vandaag is), bv. 'om 14:05' of 'ma om 09:30'
export function clockTime(t) {
  const d = new Date(t);
  const hm = d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
  return new Date().toDateString() === d.toDateString() ? `om ${hm}` : `${d.toLocaleDateString('nl-BE', { weekday: 'short' })} om ${hm}`;
}

// legers die op weg zijn naar deze stad of dit kamp (je eigen aanvallen, die van bondgenoten en vijandelijke)
export function targetMarchesHtml(app, kind, id) {
  const ms = app.data.marches.filter((m) => m.to.kind === kind && m.to.id === id && m.status !== 'back').sort((a, b) => a.arriveAt - b.arriveAt);
  if (!ms.length) return '';
  const first = ms[0];
  const head = first.status === 'battle' ? 'Veldslag bezig' : `Aankomst ${clockTime(first.arriveAt - (app.offset || 0))} · over ${timer(first.arriveAt)}`;
  return `<div class="card march-target"><h3>${icon('flag')} Onderweg hierheen <span class="right">${head}</span></h3>${ms.map((m) => marchItem(m, app)).join('')}</div>`;
}

function marchCargo(m) {
  const res = m.res && RES.filter((r) => m.res[r] > 0).map((r) => `${fmt(m.res[r])} ${RES_NAMES[r].toLowerCase()}`).join(', ');
  if (m.kind === 'trade' || m.kind === 'tribute') return `lading: ${res || '—'}`;
  const units = m.units ? unitsText(m.units) : 'onbekende troepen';
  return res ? `${units} · buit: ${res}` : units;
}

// soorten meldingen, elk apart aan/uit op dit toestel (zelfde namen als NOTIFY_KINDS op de server)
const PUSH_KINDS = [
  ['now', 'shield', 'Aanval op je stad', 'meteen als iemand een leger naar je stad stuurt, en als hij zich terugtrekt'],
  ['ally', 'team', 'Aanval op een clanlid', 'meteen als iemand een leger naar de stad van een clanlid stuurt: tijd om versterking te sturen (en als de aanvaller zich terugtrekt)'],
  ['attack', 'hourglass', 'Aanval komt bijna aan', '±5 minuten voor een aanval op je stad aankomt, om te kiezen: zelf verdedigen of automatisch. Ook bij een overval van de barbaren'],
  ['build', 'hammer', 'Een bouwer is vrij', 'als een bouwwerk klaar is (niet als je het spel open hebt)'],
  ['march', 'swords', 'Je leger komt bijna aan', '±5 minuten vooraf, om te kiezen: zelf besturen of automatisch'],
  ['chat', 'chat', 'Nieuw chatbericht', 'een privébericht, in de clanchat of aan iedereen (niet als je het spel open hebt)'],
  ['relic', 'relic', 'Koning van de Heuvel en clanuitdagingen', 'een heuvelstad is op komst, verschijnt of valt, een relikwie wordt verdiend, verplaatst of gestolen, en als een clanuitdaging aangekondigd wordt, begint of gewonnen is'],
];

function pushPrefsHtml(app) {
  const p = app.pushPrefs;
  if (!p) return '';
  return `<div class="push-prefs">${PUSH_KINDS.map(([k, ic, label, sub]) => `
    <button class="push-pref ${p[k] ? 'on' : ''}" data-action="pushPref" data-k="${k}" role="switch" aria-checked="${!!p[k]}">
      <span class="pp-ic">${icon(ic)}</span><span class="pp-tx"><b>${label}</b><span>${sub}</span></span><i class="tgl" aria-hidden="true"></i>
    </button>`).join('')}</div>`;
}

// meldingen op je gsm: aanval op je stad of op een clanlid, bouwer vrij, je leger komt aan, chat (elk apart aan/uit)
export function pushCardHtml(app) {
  const st = app.pushState;
  if (st === 'unsupported') return '';
  const head = `<h3>${icon('bell')} Meldingen op je gsm</h3>`;
  const note = (t, cls) => (t ? `<p class="push-msg ${cls}">${icon(cls === 'ok' ? 'star' : 'bell')}<span>${esc(t)}</span></p>` : '');
  if (app.pushBusy) {
    return `<div class="card push-card">${head}<p class="small muted" style="margin:0">Bezig met aanzetten… Tik op <b>Toestaan</b> als je gsm het vraagt.</p>
      <div class="actions"><button class="btn primary small" disabled><span class="spin"></span> Bezig…</button></div></div>`;
  }
  if (st === 'on') {
    return `<div class="card push-card on">${head}${note(app.pushNote, 'ok')}<p class="small muted" style="margin:0">Staan aan op dit toestel. Kies welke meldingen je wil krijgen:</p>
      ${pushPrefsHtml(app)}
      <div class="actions"><button class="btn small" data-action="pushTest">Proefmelding</button><button class="btn small ghost" data-action="pushOff">Alles uitzetten</button></div></div>`;
  }
  if (st === 'ios-home') {
    return `<div class="card push-card">${head}<p class="small muted" style="margin:0">Op een iPhone kan dat enkel vanuit de app op je beginscherm:
      tik in Safari op <b>Delen</b> › <b>Zet op beginscherm</b>, open het spel van daar en zet hier de meldingen aan.</p></div>`;
  }
  if (st === 'denied') {
    const how = app.inApp && app.inApp()
      ? 'Ga op je gsm naar <b>Instellingen › Apps › Rijken van de Vallei › Meldingen</b> en zet ze aan. Werkt dat niet, installeer dan de nieuwste app (1.1) over de oude heen.'
      : app.onAndroid
        ? 'Tik in Chrome op het <b>slotje</b> (of ⋮ › Site-instellingen) naast het adres › <b>Meldingen</b> › <b>Toestaan</b>. In de app: <b>Instellingen › Apps › Rijken van de Vallei › Meldingen</b>.'
        : 'Klik op het <b>slotje</b> naast het adres › <b>Meldingen</b> › <b>Toestaan</b>.';
    return `<div class="card push-card err">${head}${note('Meldingen zijn geblokkeerd voor dit spel.', 'err')}<p class="small muted" style="margin:0">${how} Kom daarna terug en tik op <b>Opnieuw proberen</b>.</p>
      <div class="actions"><button class="btn small" data-action="pushOn">${icon('bell')} Opnieuw proberen</button></div></div>`;
  }
  return `<div class="card push-card${app.pushErr ? ' err' : ''}">${head}${note(app.pushErr, 'err')}<p class="small muted" style="margin:0">Krijg een melding op je gsm bij een aanval op je stad of op een clanlid, als een bouwer vrij is, als je leger bijna aankomt en bij een nieuw chatbericht. Daarna kies je zelf welke.</p>
    <div class="actions"><button class="btn primary small" data-action="pushOn">${icon('bell')} ${app.pushErr ? 'Opnieuw proberen' : 'Meldingen aanzetten'}</button></div></div>`;
}

// oefenslag: meteen 30 tegen 30 tegen de computer, zonder gevolgen
export function practiceCardHtml() {
  return `<div class="card practice-card"><h3>${icon('swords')} Oefenslag</h3><p class="small muted" style="margin:0">Oefen een belegering van 30 tegen 30 tegen de computer: meteen, zonder mars en zonder gevolgen voor je stad of leger.</p>
    <div class="actions"><button class="btn primary small" data-action="practice" data-role="att">${icon('swords')} Een stad aanvallen</button><button class="btn small" data-action="practice" data-role="def">${icon('shield')} Je stad verdedigen</button></div></div>`;
}

// Mag je voor dit leger vooraf kiezen (zelf besturen of automatisch)? Je eigen aanval, een aanval die je tegemoet gaat, of een
// aanval op jouw stad (m.mine: dan kies je als verdediger, m.defPref).
export function canPreChoose(app, m) {
  if (m.mine) return m.kind === 'attack' && !m.own;
  if (!m.own || m.status === 'back') return false;
  if (m.kind === 'attack') return true;
  const foe = m.kind === 'intercept' ? interceptTarget(app, m) : null;
  return !!foe && foe.kind === 'attack';
}
export const preChoiceOf = (m) => (m.mine && !m.own ? m.defPref : m.pref);
const preBtns = (m, big = false) => {
  const pref = preChoiceOf(m);
  const btn = (mode, ic, tx) => `<button class="btn ${big ? 'big' : 'small'} ${pref === mode || (big && mode === 'manual') ? 'primary' : ''}" data-action="prechoose" data-id="${m.id}" data-mode="${mode}" aria-pressed="${pref === mode}">${icon(ic)} ${tx}</button>`;
  return `${btn('manual', 'flag', m.mine && !m.own ? 'Zelf verdedigen' : BTN_SELF)}
      ${btn('auto', 'hourglass', 'Automatisch')}`;
};
// waar gaat het om? (aftelbalk en venster)
const arrivalText = (m) => (m.mine && !m.own ? `<b>${esc(m.player)}</b> valt <b>${m.to.kind === 'hill' ? esc(m.to.name) : 'je stad'}</b> aan`
  : m.kind === 'intercept' ? 'Je troepen ontmoeten het vijandelijke leger' : `Je leger komt aan bij <b>${esc(m.to.name)}</b>`);

// venster ±5 minuten voor de aankomst, voor wie nog niet koos: hoe moet de slag verlopen?
export function arrivalAskHtml(app, m) {
  const def = m.mine && !m.own;
  const left = Math.max(0, Math.ceil((m.arriveAt - app.now()) / 1000));
  const text = def ? 'Zet je schutters op de muur aan de kant van de aanval en je soldaten achter de poort, of laat de computer verdedigen.'
    : m.kind === 'intercept' ? 'Een open veldslag, zonder muren of torens. Win je, dan keert de vijand terug en blijft je stad gespaard.'
      : m.to.kind === 'camp' ? 'Stel je regimenten op en val het kamp zelf aan, of laat het gevecht automatisch uitrekenen.'
        : m.to.kind === 'xmas' ? 'Bestorm de schuilplaats van Grimbaard. Kerstbarbaren die sneuvelen, komen niet terug: ook een nederlaag helpt je clan.'
        : m.to.kind === 'quest' ? 'Een open veldslag tegen de Koninklijke Wacht. Wachters die sneuvelen, komen niet terug: ook een nederlaag helpt je clan.'
          : 'Stel je regimenten op, ram de poort of sla een bres in de muur en verover het plein, of laat de slag automatisch uitrekenen.';
  return `<div class="bt-ask-card" role="dialog" aria-modal="true">
    <div class="bt-ask-crest">${icon(def ? 'bell' : 'swords')}</div>
    <h2>${arrivalText(m)}</h2>
    <p>Over <b data-askend="${m.arriveAt}">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b> begint de slag. ${text}</p>
    ${whyHtml(app.data.me.cmd)}${eliteNote(app.live && app.live.tech)}
    <div class="bt-ask-btns">${preBtns(m, true)}</div>
    <p class="small muted">Zelf besturen? Zorg dat je in het spel bent als de slag begint: er wordt niet gewacht. Kies je niets, dan verloopt ze automatisch.</p>
    <button class="btn small" data-action="askLater">Later kiezen</button>
  </div>`;
}

// aftelbalk: binnen 5 minuten begint een slag (jouw leger, of een vijand bij jou). Zolang je niet koos groot, daarna een smalle strook.
export function arrivalHtml(app, m, more) {
  const pref = preChoiceOf(m);
  const def = m.mine && !m.own;
  const left = m.arriveAt - app.now();
  const slim = pref && left > 60000;
  const time = `<span data-end="${m.arriveAt}">${fmtDuration(left)}</span>`;
  const note = pref === 'manual' ? 'De slag opent vanzelf bij aankomst. Hou het spel open.' : pref === 'auto' ? (def ? 'De computer verdedigt.' : 'De slag wordt automatisch uitgerekend.')
    : 'Kies je niets, dan verloopt de slag automatisch.';
  return `<div class="arr-head">${icon(def ? 'bell' : 'swords')} <span>${arrivalText(m)}</span>${slim ? ` <b class="arr-t">${time}</b>` : ''}</div>
    ${slim ? '' : `<div class="arr-count">${time}</div>`}
    <div class="arr-choose">${preBtns(m)}</div>
    ${slim && !more ? '' : `<div class="small arr-note">${slim ? '' : note}${more ? `${slim ? '' : ' · '}+${more} andere ${more > 1 ? 'slagen' : 'slag'}` : ''}</div>`}`;
}

function worldOverviewHtml(app) {
  const d = app.data;
  return `<div class="ph"><div><h2>De Vallei</h2><div class="lvl">Wereldkaart</div></div></div>
    <p class="desc">Klik op een stad of roverskamp. Bondgenoten herken je aan de kleur van hun gebied: <span class="pill" style="background:${d.team.color}">${esc(d.team.name)}</span></p>
    ${curfewHtml(app)}
    ${xmasCardHtml(app, app.live)}
    ${questCardHtml(app)}
    ${hillCardHtml(app)}
    <div class="card"><h3>${icon('flag')} Onderweg</h3>${marchesHtml(app)}</div>
    ${pushCardHtml(app)}
    ${practiceCardHtml()}
    <div class="card small"><b>Legende</b><br>${icon('castle')} steden met teamkleur · ${icon('tent')} roverskampen (ook tijdens je vrede aan te vallen) · gestippelde lijnen: legers onderweg (rood = vijandelijke aanval)</div>
    <div class="actions"><button class="btn" data-action="home">⌂ Naar mijn stad op de kaart</button></div>`;
}

// ---------- leger sturen ----------
// Een verkenning: enkel verkenners, en je kiest zelf hoeveel. Hoe groot je kans is, staat eronder (sendSummaryHtml): hoeveel
// spionnenvangers er echt staan, weet enkel de server.
function scoutSendHtml(app, live, target) {
  const n = live.units.scout || 0; const town = target.kind === 'town';
  const how = town ? `<p class="small">${icon('eye')} De verdediger krijgt <b>geen melding</b> en ziet je verkenners niet komen. Heeft hij <b>spionnenvangers</b> thuis, dan dobbelen ze tegen je verkenners, één tegen één:
      de hoogste worp wint, bij gelijk wint de vanger. Blijft er een verkenner over, dan krijg je een rapport van het leger en een <b>foto</b> van de stad. Anders keert niemand terug.</p>
      <p class="small"><button class="btn small" data-action="guide" data-id="spy">Hoe werkt verkennen?</button></p>` : `<p class="small">${icon('eye')} Hier staan geen spionnenvangers: één verkenner volstaat, en ze keren allemaal terug.</p>`;
  if (!n) return `${how}<p class="req">Je hebt geen verkenners thuis (train ze in de stal).</p>`;
  const v = Math.min(n, town ? 5 : 1);
  return `${how}<div class="sendrow spy-row"><img src="${unitThumb('scout', app.data.team.color)}" alt=""><div><b>Verkenners</b><div class="small muted">${fmt(n)} thuis</div></div>
      <input class="num" type="number" min="1" max="${n}" value="${v}" data-send-unit="scout" aria-label="Aantal verkenners">
      <button class="btn small" data-action="sendall" data-unit="scout" data-n="${n}">alle</button>
      ${n > 1 ? `<input class="spy-range" type="range" min="1" max="${n}" value="${v}" data-send-range="scout" aria-label="Aantal verkenners">` : ''}</div>
    <div id="sendSummary" class="summary"></div>
    <div class="actions"><button class="btn primary big" data-action="dosend" data-kind="scout">Vertrekken</button></div>`;
}
const pctOdds = (p) => (p >= 0.995 && p < 1 ? '>99%' : p > 0 && p < 0.005 ? '<1%' : `${Math.round(p * 100)}%`);
// 'zonder vangers 100% · tegen 2: 86% …' (spyOdds: exact uitgerekend)
const oddsHtml = (n) => `<span class="spy-odds">${icon('eye')} Je kans met ${fmt(n)} verkenner${n === 1 ? '' : 's'}: ${[[0, 'zonder vangers'], [2, 'tegen 2'], [5, 'tegen 5'], [10, 'tegen 10'], [20, 'tegen 20']].map(([d, l]) => `<i>${l} <b>${pctOdds(spyOdds(Math.min(n, 400), d))}</b></i>`).join(' ')}</span>`;

// Kies je bij het vertrek al hoe de slag verloopt? 'town' (een stad), 'hill' (de heuvelstad), 'field' (een leger tegemoet) of null
// (roverskampen: dan komt de vraag 5 minuten voor de aankomst)
export const sendModeFor = (t, kind) => (kind === 'attack' && (t.kind === 'town' || t.kind === 'hill') ? t.kind
  : kind === 'intercept' ? 'field' : null);
export { sendModeHtml };

// Hoeveel kan er mee met een karavaan? Het maximum geldt voor alles samen: staat groot boven de grondstoffen en telt mee terwijl je kiest
// (updateSendSummary in main.js). maxBtn = zoveel mogelijk van deze soort, tot de karavaan vol is.
export function cargoHtml(total, cap) {
  const left = cap - total;
  return `<div class="cargo-t"><span>${icon('cart')} Lading <b>${fmt(total)}</b> van <b>${fmt(cap)}</b></span><b class="cargo-n">${left < 0 ? `${fmt(-left)} te veel` : left ? `nog ${fmt(left)} vrij` : 'vol'}</b></div>
    <div class="bar"><i style="width:${Math.min(100, cap ? (total / cap) * 100 : 0).toFixed(1)}%"></i></div>`;
}
export const cargoBox = (cap) => `<div id="sendCargo" class="cargo" data-cap="${cap}">${cargoHtml(0, cap)}</div>`;
export const maxBtn = (r, off = false) => `<button class="btn small" data-action="sendmax" data-r="${r}" ${off ? 'disabled' : ''}>max</button>`;

export function sendHtml(app, live, target, kind, mode = 'manual') {
  if (target.kind === 'xmas') return xmasSendHtml(app, live); // kerstverhaal
  if (target.kind === 'quest') return questSendHtml(app, live, target); // clanuitdagingen
  const d = app.data;
  const me = d.town;
  const dist = Math.hypot(target.x - me.x, target.y - me.y);
  const titles = { attack: `${icon('swords')} Aanvallen`, scout: `${icon('magnifier')} Verkennen`, support: `${icon('shield')} Troepen sturen`, trade: `${icon('cart')} Grondstoffen sturen`, intercept: `${icon('shield')} Tegemoet gaan` };
  let html = kind === 'intercept'
    ? `<h2>${titles[kind]}: ${esc(target.name)}</h2>
      <p class="desc">Stuur troepen het leger tegemoet voor een <b>open veldslag</b>, zonder muren of torens. Win je, dan keert het vijandelijke
      leger terug en blijft je stad (en je voorraad) gespaard. Verlies je, dan kan de vijand met wat overblijft verder naar je stad:
      daar staan je muren, torens en de troepen die thuis bleven nog klaar.</p>`
    : `<h2>${titles[kind]}: ${esc(target.name)}</h2><p class="desc">Afstand: ${dist.toFixed(1)} tegels.</p>`;
  if (kind === 'attack' && humanDefends(app, target)) {
    html += curfewHtml(app);
    if (curfewEnd(app.now())) return html;
  }
  if (target.kind === 'hill' && kind === 'attack') {
    const out = myHillAttacks(app, target.id).length;
    if (out >= HILL.maxAttacks) return html + hillFullHtml(out, target.name);
    html += `<p class="small muted">${icon('hourglass')} Op ${esc(target.name)} komt hooguit om de ${HILL.attackGapMs / 60000} minuten een aanval aan. Is het moment van jouw leger
      al bezet, dan schuift het op naar het volgende vrije moment (je leger loopt dan trager). Win je en is het laatste leger verslagen, dan blijven je overlevenden in de stad en ben jij koning.
      Je kan hooguit <b>${HILL.maxAttacks} aanvallen tegelijk</b> onderweg hebben${out ? ` (nu ${out})` : ''}.</p>`;
  }
  if (target.kind === 'hill' && kind === 'support') {
    html += `<p class="small muted">${icon('shield')} Je troepen blijven in ${esc(target.name)} en verdedigen de stad mee. De koning bestuurt ze in een live slag. Je kan ze altijd terughalen, allemaal of een deel.</p>`;
    const g = hillGarrison(app);
    html += `<p class="small hill-gar">${icon('team')} ${g.total != null ? `Nu in de stad: <b>${fmt(g.total)}</b> troepen${g.mine ? `, waarvan <b>${fmt(g.mine)}</b> van jou` : ''}.`
      : g.mine ? `Van jou zitten er al <b>${fmt(g.mine)}</b> troepen in de stad.` : 'Je hebt nog geen troepen in de stad.'}${g.coming ? ` Nog <b>${fmt(g.coming)}</b> onderweg als versterking.` : ''}</p>`;
  }
  if (target.betray) html += `<p class="req">${icon('swords')} <b>Verraad.</b> ${esc(target.player || 'Deze speler')} is je bondgenoot. Hij en je clan zien je leger aankomen${kind === 'attack' ? `, en de clan kan je ${CLAN.traitorMs / 86400000} dagen lang buitenzetten` : ''}.</p>`;
  if (kind === 'trade') {
    const L = bLevel(live, 'market');
    if (!L) return html + '<p class="req">Je hebt een markt nodig om karavanen te sturen.</p>';
    // naar eenzelfde speler hooguit één karavaan per 8 uur (de server controleert het ook)
    const gap = MARKET.tradeGapMs / 3600000;
    const wait = target.playerId ? tradeWait(live, target.playerId, app.now()) : 0;
    if (wait > 0) {
      return html + `<p class="req">${icon('clock')} Je stuurde ${esc(target.player || 'deze speler')} al een karavaan. Naar dezelfde speler kan je
        maar één karavaan per ${gap} uur sturen: de volgende kan <b>${clockTime(Date.now() + wait)}</b> (nog ${fmtDuration(wait)}).</p>`;
    }
    html += `${cargoBox(shipMax(L, live.tech, live.buffs))}<p class="small muted">Dit maximum geldt voor alles samen${shipNote(live)}. Naar eenzelfde speler kan maar één karavaan per ${gap} uur.</p>`;
    for (const r of RES) {
      html += `<div class="sendrow"><img src="${ICON[r]}" alt=""><div><b>${RES_NAMES[r]}</b><div class="small muted">${fmt(live.res[r])} beschikbaar</div></div>
        <input class="num" type="number" min="0" value="0" data-send-res="${r}" max="${Math.floor(live.res[r])}">${maxBtn(r, live.res[r] < 1)}</div>`;
    }
  } else {
    if (kind === 'scout') return html + scoutSendHtml(app, live, target);
    const list = kind === 'intercept' || target.kind === 'hill' ? MARCH_UNITS.filter((k) => k !== 'noble') : MARCH_UNITS;
    const avail = list.filter((k) => live.units[k] > 0);
    if (!avail.length) return html + `<p class="req">Je hebt geen troepen thuis.</p>`;
    for (const k of avail) {
      // één edelman per aanval (LOYALTY.perAttack): de trouw verder verlagen = een nieuwe aanval
      const one = kind === 'attack' && UNITS[k].noble;
      const max = one ? Math.min(live.units[k], LOYALTY.perAttack) : live.units[k];
      html += `<div class="sendrow"><img src="${unitThumb(k, d.team.color)}" alt=""><div><b>${uName(k)}</b><div class="small muted">${fmt(live.units[k])} thuis${one ? ' · één per aanval' : ''}</div></div>
        <input class="num" type="number" min="0" max="${max}" value="0" data-send-unit="${k}">
        <button class="btn small" data-action="sendall" data-unit="${k}" data-n="${max}">${one ? 'één' : 'alle'}</button></div>`;
    }
  }
  const slag = sendModeFor(target, kind);
  html += `<div id="sendSummary" class="summary"></div>
    ${slag ? `<div id="sendMode">${sendModeHtml(mode, slag, live.tech)}</div>` : ''}
    ${kind === 'attack' && (app.pushState !== 'on' || app.pushNote) ? pushCardHtml(app) : ''}
    <div class="actions"><button class="btn ${kind === 'attack' ? 'danger' : 'primary'} big" data-action="dosend" data-kind="${kind}">${kind === 'intercept' ? 'Tegemoet gaan' : 'Vertrekken'}</button></div>`;
  return html;
}

// ---------- troepen en dorpelingen ontslaan ----------
// opt.need = de eenheid die je wilde trainen (bv. een ram): toont hoeveel plaats daarvoor nodig is
// opt.first = 'vill': dorpelingen bovenaan (geopend vanuit de kaart Dorpelingen)
const VILL_NAMES = { idle: 'Zonder werk', fish: 'Vissers' };
const villName = (k) => VILL_NAMES[k] || RES_NAMES[k];
// hoeveel dorpelingen kan je nog ontslaan (je houdt er DISMISS.minVillagers over)
export const villDismissable = (live) => Math.max(0, Math.min(homeVillagers(live), totalVillagers(live) - DISMISS.minVillagers));

export function dismissHtml(app, live, opt = {}) {
  const d = app.data;
  const need = opt.need || null;
  const list = ARMY_UNITS.filter((k) => live.units[k] > 0);
  const free = popCap(live) - homePop(live) - (d.awayPop || 0);
  const nu = need && UNITS[need];
  const canV = need !== 'villager' ? villDismissable(live) : 0;
  const jobs = VILL_JOBS.filter((k) => live.villagers[k] > 0);
  let html = `<h2>${icon('minus')} Ontslaan</h2>
    <p class="desc">Soldaten en dorpelingen die je ontslaat, gaan naar huis: hun plaats in je bevolking komt meteen vrij en ze geven
    ${Math.round(DISMISS.refund * 100)}% van hun kosten terug. Enkel wie thuis is.</p>
    <p class="small">${icon('people')} Bevolking: <b class="${free < 0 ? 'lost' : ''}">${fmt(popCap(live) - free)}/${fmt(popCap(live))}</b>${nu ? ` · een ${uLow(need)} vraagt <b>${nu.pop}</b> plaats${nu.pop > 1 ? 'en' : ''}` : ''}</p>`;
  let army = `<h3>${icon('shield')} Soldaten</h3>`;
  if (!list.length) army += '<p class="small muted">Je hebt geen soldaten thuis.</p>';
  for (const k of list) {
    const u = UNITS[k];
    army += `<div class="sendrow"><img src="${unitThumb(k, d.team.color)}" alt=""><div><b>${u.name}</b><div class="small muted">${fmt(live.units[k])} thuis${u.pop > 1 ? ` · ${u.pop} plaatsen per stuk` : ''}</div></div>
      <input class="num" type="number" min="0" max="${live.units[k]}" value="0" data-dismiss-unit="${k}">
      <button class="btn small" data-action="dismissAll" data-unit="${k}" data-n="${live.units[k]}">alle</button></div>`;
  }
  let vill = '';
  if (need !== 'villager') {
    vill = `<h3>${icon('people')} Dorpelingen</h3><p class="small muted">Je houdt er altijd minstens ${DISMISS.minVillagers} over (ook wie in je gebied rondloopt telt mee).</p>`;
    if (!canV) vill += `<p class="small muted">${homeVillagers(live) ? `Je hebt maar ${fmt(totalVillagers(live))} dorpelingen: die heb je nodig.` : 'Er zijn geen dorpelingen thuis.'}</p>`;
    else {
      for (const k of jobs) {
        const n = Math.min(live.villagers[k], canV);
        vill += `<div class="sendrow"><img src="${k === 'idle' ? unitThumb('villager', d.team.color) : ICON[k]}" alt=""><div><b>${villName(k)}</b><div class="small muted">${fmt(live.villagers[k])} ${k === 'idle' ? 'doen niets' : 'aan het werk'}</div></div>
          <input class="num" type="number" min="0" max="${n}" value="0" data-dismiss-vill="${k}">
          <button class="btn small" data-action="dismissAll" data-vill="${k}" data-n="${n}">alle</button></div>`;
      }
    }
  }
  html += opt.first === 'vill' || !list.length ? vill + army : army + vill;
  html += `<div id="dismissSummary" class="summary">${dismissSummaryHtml(app, live, {}, need)}</div>
    <div class="actions"><button class="btn danger big" data-action="dodismiss" ${app.canAct && (list.length || canV) ? '' : 'disabled'}>Ontslaan</button></div>`;
  return html;
}

// ---------- troepen terughalen bij een bondgenoot of uit de heuvelstad: alles of een deel ----------
// arg = { kind: 'support', id } (rij in mySupport), { kind: 'hill' } (myHill) of { kind: 'host', id } (versterking van een
// ander in je stad, rij in supportHere: jij stuurt ze terug naar hun stad)
export function recallSource(app, arg) {
  const d = app.data;
  if (!arg) return null;
  if (arg.kind === 'hill') return d.myHill ? { where: d.myHill.name, x: d.myHill.x, y: d.myHill.y, units: d.myHill.units || {}, hill: true } : null;
  if (arg.kind === 'quest') { const f = myField(app); return f ? { where: 'het veld', x: f.q.x, y: f.q.y, units: f.units, quest: true } : null; }
  if (arg.kind === 'host') {
    const s = (d.supportHere || []).find((x) => x.id === arg.id);
    return s ? { where: 'je stad', x: s.x, y: s.y, units: s.units || {}, hill: false, host: true, player: s.player, from: s.from } : null;
  }
  const sp = (d.mySupport || []).find((x) => x.id === arg.id);
  return sp ? { where: sp.host, x: sp.x, y: sp.y, units: sp.units || {}, hill: false } : null;
}

export function recallHtml(app, arg) {
  const d = app.data;
  const src = recallSource(app, arg);
  const host = !!(arg && arg.kind === 'host');
  const head = host ? `<h2>${icon('team')} Versterking terugsturen</h2>` : `<h2>${icon('home')} Troepen terughalen</h2>`;
  const none = `${head}<p class="empty">${host ? 'Die versterking staat niet meer in je stad.' : 'Je hebt daar geen troepen meer.'}</p>`;
  if (!src) return none;
  const list = Object.keys(UNITS).filter((k) => (src.units[k] || 0) > 0);
  if (!list.length) return none;
  // terugsturen: alles staat al aangevinkt (zoals vroeger met één knop), zelf terughalen begint op 0
  const pre = host ? src.units : {};
  const desc = host
    ? `Troepen van <b>${esc(src.player)}</b>${src.from ? ` (uit ${esc(src.from)})` : ''} in je stad. Kies welke je naar huis stuurt: de rest blijft en verdedigt je stad mee.`
    : `Je troepen in <b>${esc(src.where)}</b>. Kies welke naar huis gaan: de rest blijft er en ${src.quest ? 'vecht mee in de Slag om de Vallei' : `verdedigt mee${src.hill ? ' (de koning bestuurt ze in een live slag)' : ''}`}.`;
  let html = `${head}<p class="desc">${desc}</p>
    <div class="actions recall-quick"><button class="btn small" data-action="recallFill" data-all="1">${icon('check')} Alles</button>
      <button class="btn small" data-action="recallFill">Niets</button></div>`;
  for (const k of list) {
    const n = src.units[k];
    html += `<div class="sendrow"><img src="${unitThumb(k, d.team.color)}" alt=""><div><b>${uName(k)}</b><div class="small muted">${fmt(n)} in ${esc(src.where)}</div></div>
      <input class="num" type="number" min="0" max="${n}" value="${pre[k] || 0}" data-recall-unit="${k}">
      <button class="btn small" data-action="recallUnit" data-unit="${k}" data-n="${n}">alle</button></div>`;
  }
  const kind = arg.kind === 'hill' || arg.kind === 'quest' ? arg.kind : host ? 'host' : 'support';
  html += `<div id="recallSummary" class="summary">${recallSummaryHtml(app, arg, pre)}</div>
    <div class="actions"><button class="btn primary big" data-action="doRecall" data-kind="${kind}"${arg.id == null ? '' : ` data-id="${arg.id}"`} ${app.canAct ? '' : 'disabled'}>${icon('home')} ${host ? 'Terugsturen' : 'Terughalen'}</button></div>`;
  return html;
}

export function recallSummaryHtml(app, arg, units) {
  const d = app.data;
  const src = recallSource(app, arg);
  if (!src) return '';
  const n = soldierCount(units);
  if (!n) return '<span class="muted">Kies welke troepen naar huis gaan.</span>';
  const stay = soldierCount(src.units) - n;
  const speed = (slowestSpeed(units, src.host || !app.live ? null : app.live.tech) || 6) * (src.host ? 1 : buffMult(app.live && app.live.buffs, 'roads')); // (met hoefijzers, zoals de server)
  const ms = Math.max(10000, (Math.hypot(src.x - d.town.x, src.y - d.town.y) / speed) * 3600000 / d.world.speed);
  // (terugsturen: de reistijd naar hun stad; zonder hun stad, bv. verdwenen, geen tijd)
  const known = Number.isFinite(src.x) && Number.isFinite(src.y);
  let html = `<span>${icon('home')} Naar huis <b>${fmt(n)}</b></span><span>${icon('shield')} Blijven <b>${fmt(stay)}</b></span>
    ${known ? `<span>${icon('clock')} ${src.host ? `Bij ${esc(src.player)} over` : 'Thuis over'} <b>${fmtDuration(ms)}</b> (${clockTime(Date.now() + ms)})</span>` : ''}`;
  if (src.hill && stay <= 0) {
    const h = hillOf(app);
    const others = h && h.garrison ? h.garrison.reduce((a, g) => a + (g.playerId === d.me.id ? 0 : soldierCount(g.units)), 0) : null;
    if (others === 0) html += `<span class="req">${icon('flag')} Daarna staat de heuvelstad leeg: je clan houdt ze niet meer, en wie er eerst aankomt, wordt koning.</span>`;
    else if (h && h.king && h.king.id === d.me.id) html += `<span class="small muted">Je bent koning: het clanlid met de meeste troepen in de stad wordt koning.</span>`;
  }
  return html;
}

// Je account: wachtwoord wijzigen, andere toestellen afmelden, afmelden (knop onderaan het menu)
export function accountHtml(app) {
  const login = app.data.me.login;
  return `<h2>${icon('lock')} Je account</h2>
    <p class="desc">${login ? `Je meldt je aan met de login <b>${esc(login)}</b>. Die blijft in elk seizoen dezelfde, samen met je titels. ` : ''}In het spel heet je <b>${esc(app.data.me.name)}</b>.</p>
    <div class="card"><h3>${icon('lock')} Wachtwoord wijzigen</h3>
      <form id="passForm" class="auth-form" autocomplete="on">
        <input type="text" name="username" autocomplete="username" value="${esc(login || app.data.me.name)}" hidden>
        <label>Je huidige wachtwoord<input class="field" type="password" name="old" autocomplete="current-password" required></label>
        <label>Nieuw wachtwoord (minstens 8 tekens)<input class="field" type="password" name="password" autocomplete="new-password" minlength="8" maxlength="100" required></label>
        <label>Nog eens het nieuwe<input class="field" type="password" name="again" autocomplete="new-password" minlength="8" maxlength="100" required></label>
        <p class="req" id="passErr" hidden></p>
        <button class="btn primary" type="submit">${icon('check')} Wijzigen</button>
        <p class="small muted">Je andere toestellen worden dan afgemeld. Wachtwoord kwijt? Vraag de spelleider een tijdelijk.</p>
      </form></div>
    <div class="card"><h3>${icon('door')} Afmelden</h3>
      <div class="actions acc-out"><button class="btn" data-action="logoutOthers">Andere toestellen</button><button class="btn danger" data-action="logout">Hier afmelden</button></div></div>`;
}

export function dismissSummaryHtml(app, live, units, need = null, vill = {}) {
  const n = ARMY_UNITS.reduce((a, k) => a + (units[k] || 0), 0);
  const v = VILL_JOBS.reduce((a, k) => a + (vill[k] || 0), 0);
  if (!n && !v) return '<span class="muted">Kies wie je wil ontslaan.</span>';
  const freed = ARMY_UNITS.reduce((a, k) => a + (units[k] || 0) * UNITS[k].pop, 0) + v;
  const free = popCap(live) - homePop(live) - (app.data.awayPop || 0) + freed;
  const nu = need && UNITS[need];
  // wat je dorp minder opbrengt
  let lossHtml = '';
  if (v) {
    const next = { ...live.villagers };
    for (const k of VILL_JOBS) next[k] = (next[k] || 0) - (vill[k] || 0);
    const r0 = rates(live, app.data.world.speed);
    const r1 = rates({ ...live, villagers: next }, app.data.world.speed);
    const lost = {};
    for (const r of RES) if (r0[r] - r1[r] >= 0.5) lost[r] = r0[r] - r1[r];
    if (Object.keys(lost).length) lossHtml = `<span class="refund">Per uur minder: ${costHtml(lost)}</span>`;
  }
  const short = v && totalVillagers(live) - v < DISMISS.minVillagers;
  return `<span>${icon('people')} <b>${fmt(freed)}</b> plaats${freed === 1 ? '' : 'en'} vrij (dan ${fmt(Math.max(0, free))} vrij)</span>
    <span class="refund">Terug: ${costHtml(dismissRefund(units, vill))}</span>
    ${lossHtml}
    ${short ? `<span class="req">Hou minstens ${DISMISS.minVillagers} dorpelingen over.</span>` : ''}
    ${nu ? `<span class="${free >= nu.pop ? 'ok' : 'req'}">${free >= nu.pop ? `Genoeg plaats voor ${Math.floor(free / nu.pop) > 1 ? `${Math.floor(free / nu.pop)} ${uLow(need)}s` : `een ${uLow(need)}`}` : `Nog ${nu.pop - free} plaats${nu.pop - free > 1 ? 'en' : ''} te weinig voor een ${uLow(need)}`}</span>` : ''}`;
}

// Zit er iemand bij die tegen soldaten vecht? (niet: stormram, priester, edelman)
const canFight = (units) => Object.keys(units || {}).some((k) => units[k] > 0 && UNITS[k] && UNITS[k].atk > 0 && !UNITS[k].noble && !UNITS[k].support);
// stormrammen zonder soldaten verliezen altijd, en als versterking helpen ze niet
// priesters mee: hoeveel gewonden verzorgen ze als dit leger wint (hooguit, als ze het allemaal overleven)?
const healNote = (units, live) => {
  const n = Math.min(PRIEST.healMax, units.priest || 0);
  return n ? `<span>${icon('star')} Priesters: win je, dan komt tot <b>${pct1(n * healPer(bLevel(live, 'cathedral'), live.tech))}</b> van je gesneuvelden terug (${pct1(healPer(bLevel(live, 'cathedral'), live.tech))} per priester die overleeft${units.priest > n ? `; hooguit ${PRIEST.healMax} tellen` : ''})</span>` : '';
};
const ramNote = (units, kind) => {
  if (!(units && units.ram > 0)) return '';
  if (kind === 'support') return `<span class="req">${icon('shield')} Stormrammen verdedigen niet: ze slaan enkel op muren en torens.</span>`;
  return canFight(units) ? '' : `<span class="req">${icon('swords')} Stormrammen vechten niet tegen soldaten: stuur ook een leger mee, anders verlies je ze.</span>`;
};

export function sendSummaryHtml(app, live, target, kind, units, res) {
  if (target.kind === 'xmas') return xmasSummaryHtml(app, live, units);
  if (target.kind === 'quest') return questSummaryHtml(app, live, target, units, res);
  const d = app.data;
  const me = d.town;
  if (kind === 'intercept') {
    const m = target.march;
    const speed = slowestSpeed(units, live.tech || null) * buffMult(live.buffs, 'roads');
    if (!speed || !m) return '<span class="muted">Kies welke troepen het leger tegemoet gaan.</span>';
    const now = app.now();
    const p = interceptPlan({ fx: m.from.x, fy: m.from.y, tx: m.to.x, ty: m.to.y, dep: m.departAt, arr: m.arriveAt }, me, speed, now, d.world.speed);
    const far = Math.hypot(p.x - me.x, p.y - me.y);
    let html = `<span>${icon('clock')} Ontmoeting <b>${clockTime(p.at - (app.offset || 0))}</b> (over ${fmtDuration(p.at - now)})</span>
      <span>${icon('flag')} Op <b>${far.toFixed(1)}</b> tegels van je stad</span>`;
    const pw = attackPower(units, bLevel(live, 'smithy'), live.tech || null);
    html += `<span>${icon('swords')} Aanvalskracht <b>${fmt(pw.total)}</b></span>
      <span>${icon('shield')} Verdediging <b>${fmt(averageDefense(units))}</b></span>`;
    html += ramNote(units, kind) + healNote(units, live);
    if (p.left < INTERCEPT.minMs) html += `<span class="req">Te laat: het leger staat al bijna aan je poort.</span>`;
    return html;
  }
  const dist = Math.hypot(target.x - me.x, target.y - me.y);
  const speed = (kind === 'trade' ? MARKET.merchantSpeed : slowestSpeed(units, live.tech || null)) * buffMult(live.buffs, 'roads'); // met hoefijzers en Snelle wegen, zoals de server
  if (!speed) return '<span class="muted">Kies wat je wil sturen.</span>';
  const ms = Math.max(10000, (dist / speed) * 3600000 / d.world.speed);
  let arrive = new Date(app.now() + ms);
  let queued = 0;
  if (target.kind === 'hill' && kind === 'attack') {
    const h = hillOf(app);
    const at = slotAfter((h && h.queue) || [], app.now() + ms);
    queued = at - (app.now() + ms);
    arrive = new Date(at);
  }
  let html = `<span>${icon('clock')} Reistijd <b>${fmtDuration(ms + queued)}</b></span><span>${icon('clock')} Aankomst <b>${arrive.toLocaleString('nl-BE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</b></span>`;
  if (kind === 'scout' && target.kind === 'town') html += oddsHtml(units.scout || 0);
  // hoeveel troepen je stuurt (en bij versterking van de heuvelstad: hoeveel er daarna in de stad zitten)
  if (kind !== 'trade' && kind !== 'scout') {
    const n = soldierCount(units);
    html += `<span>${icon('people')} Troepen <b>${fmt(n)}</b></span>`;
    if (target.kind === 'hill' && kind === 'support') {
      const g = hillGarrison(app);
      html += g.total != null ? `<span>${icon('shield')} Daarna in de stad <b>${fmt(g.total + n)}</b>${g.mine + n ? ` (van jou ${fmt(g.mine + n)})` : ''}</span>`
        : `<span>${icon('shield')} Daarna van jou in de stad <b>${fmt(g.mine + n)}</b></span>`;
    }
  }
  if (queued > 1000) html += `<span class="req">${icon('hourglass')} Wachtrij: ${fmtDuration(queued)} later dan normaal (hooguit één aanval per ${HILL.attackGapMs / 60000} minuten)</span>`;
  if (kind === 'attack') {
    const p = attackPower(units, bLevel(live, 'smithy'), live.tech || null); // met je onderzoek, zoals in de slag
    const cm = carryMult(age(live));
    html += `<span>${icon('swords')} Aanvalskracht <b>${fmt(p.total)}</b></span>`;
    html += target.kind === 'camp'
      ? `<span>${icon('cart')} Win je, dan gaat <b>de hele schat</b> mee (op de karren van de rovers)</span>`
      : `<span title="Je troepen dragen ×${String(cm).replace('.', ',')} door je tijdperk (karren en lastdieren)">${icon('cart')} Draagvermogen <b>${fmt(carryCapacity(units, age(live)))}</b></span>`;
    if (target.kind === 'camp' && target.camp) html += campForecastHtml(app, live, target.camp, units, app.now() + ms);
  }
  if (kind === 'attack' || kind === 'support') html += ramNote(units, kind);
  if (kind === 'attack') html += healNote(units, live);
  if ((kind === 'attack' || kind === 'scout') && target.kind === 'town') {
    const peace = Math.max(d.me.peaceEnd, target.peaceEnd || 0);
    if (app.now() + ms < peace) html += `<span class="req">${icon('dove')} Komt aan tijdens de vrede (die eindigt ${clockTime(peace - (app.offset || 0))}): dat mag niet.</span>`;
  }
  // edelmannen mee: kunnen ze hier iets doen, en hoeveel trouw kost het de stad?
  const t = kind === 'attack' && target.kind === 'town' && units.noble && app.map ? app.map.towns.find((x) => x.id === target.id) : null;
  if (t) {
    const why = nobleWhy(app, t);
    const n = units.noble;
    const v = t.loyalty ?? LOYALTY.max;
    const after = loyaltyAfterNobles(v, n, bLevel(live, 'court'));
    if (n > LOYALTY.perAttack) html += `<span class="req">${icon('crown')} Eén edelman per aanval: elke aanval verlaagt de trouw één keer. Stuur je volgende edelman in een aparte aanval.</span>`;
    html += why ? `<span class="req">${icon('crown')} Je edelm${n > 1 ? 'annen kunnen' : 'an kan'} hier niets doen: ${why}.</span>`
      : `<span>${icon('crown')} Trouw van ${esc(t.name)}: <b>${Math.floor(v)}</b> → <b>${Math.floor(after)}</b>${after < 1 ? ' = je vazal' : ''} als je leger wint (verlies je, dan ${n > 1 ? `sneuvelen je ${n} edelmannen` : 'sneuvelt je edelman'})${after < 1 ? '' : `; daarna ${LOYALTY.unrestMs / 3600000} uur geen herstel (onrust)`}, en de stad traint haar leger op ${TRAIN_SLOW} tot de trouw weer ${LOYALTY.max} is</span>`;
    // edelmannen vechten niet mee: zonder soldaten verlies je de slag altijd
    if (!why && !canFight(units)) {
      html += `<span class="req">${icon('crown')} Edelmannen vechten niet mee: stuur ook soldaten, anders verlies je en ${n > 1 ? 'sneuvelen ze' : 'sneuvelt hij'}.</span>`;
    }
  }
  return html;
}

// Loont het? De slag tegen het kamp zoals het bij aankomst zal zijn (automatisch uitgerekend, zoals de server doet):
// je verliezen tegenover de buit en de krijgsbuit.
function campForecastHtml(app, live, c, units, at) {
  if (!countUnits(units)) return '';
  const cn = roverCamp(app, c, at);
  const b = tendWounded(resolveBattle({ attUnits: units, attSmithy: bLevel(live, 'smithy'), attTech: live.tech || null, baseDef: cn.def, groups: [{ key: 'camp', units: cn.units }] }),
    [healPer(bLevel(live, 'cathedral'), live.tech), 0]);
  const lost = unitValue(b.attLost);
  const nLost = countUnits(b.attLost);
  if (!b.attWins) {
    const weak = cn.healAt ? ` Het kamp herstelt nog van een afgeslagen aanval: bij aankomst staan er ${fmt(countUnits(cn.units))} van de ${fmt(countUnits(cn.full))} rovers.` : '';
    return `<span class="req">${icon('cross')} Verwacht: <b>nederlaag</b> tegen het kamp bij aankomst (${fmt(b.A)} tegen ${fmt(b.D)}). Stuur meer troepen.${weak}</span>`;
  }
  const gain = sumOf(cn.res) + sumOf(bountyOf(cn.units));
  const net = gain - lost;
  return `<span>${icon('check')} Verwacht: <b>overwinning</b>, je verliest ±${fmt(nLost)} troep${nLost === 1 ? '' : 'en'} (waarde ${fmt(lost)})</span>
    <span>${icon('star')} Buit + krijgsbuit <b>${fmt(gain)}</b> · netto <b style="color:${net >= 0 ? '#3f8f3c' : 'var(--red)'}">${net >= 0 ? '+' : ''}${fmt(net)}</b>${lost > 0 ? ` (×${dec(gain / lost)} je verliezen)` : ''}</span>`;
}

// hoe lang een roverskamp er al stond (in speldagen)
const roverAge = (days) => (days >= 1 ? `${dec(days)} dag${days >= 1.05 ? 'en' : ''}` : `${Math.max(1, Math.round(days * 24))} uur`);

// rapport van een slag bij een roverskamp: hoe gegroeid het was en wat er nu gebeurt
function roverReportHtml(d) {
  const r = d.rovers;
  let html = `<p class="small">${icon('tent')} Het kamp stond er ${roverAge(r.days)}: ${growTxt(r)}.</p>`;
  if (d.attWins) {
    html += `<p class="small muted">De hele schat ging mee op de karren van de rovers. Het kamp is verdwenen${r.spawn
      ? `; elders slaan nieuwe rovers (niveau ${r.spawn.level}) hun tenten op, rond (${r.spawn.x}, ${r.spawn.y})` : ''}.</p>`;
  } else {
    const dead = countUnits(d.defLost);
    html += `<p class="small muted">De rovers hielden stand${dead ? `, maar <b>de ${fmt(dead)} die je versloeg, ${dead === 1 ? 'is' : 'zijn'} weg</b> uit het kamp: er bleven er ${fmt(countUnits(d.defUnits) - dead)} over. Die vullen hun rangen in ${CAMP.healHours} speluren weer aan: val je eerder opnieuw aan, dan staan er minder` : ''}. De uitrusting van je gesneuvelde troepen komt bij hun buit.</p>`;
  }
  return html;
}

// ---------- rapporten ----------
const RICON = { attack: 'swords', defense: 'shield', scout: 'magnifier', support: 'team', trade: 'cart', info: 'bell', vassal: 'crown' };

export function reportsHtml(list, activeId, detail, teamId = null) {
  // nog niets: één uitleg in plaats van een lege lijst en een leeg leesvak
  if (!list.length) {
    return `<h2>${icon('scroll')} Rapporten</h2>
      <p class="empty">Nog geen rapporten. Hier komen de verslagen van je aanvallen en verdedigingen, verkenningen,
        versterkingen en karavanen, met de verliezen en de buit. Een slag die automatisch verliep, kan je 24 uur lang herbekijken.</p>`;
  }
  return `<h2>${icon('scroll')} Rapporten</h2>
    <div class="split"><div class="rlist">
      ${list.map((r) => `<button class="ritem ${r.seen ? '' : 'unseen'} ${r.id === activeId ? 'active' : ''}" data-action="openReport" data-id="${r.id}">
        <span class="ricon">${icon(RICON[r.kind] || 'scroll')}</span>${esc(r.title)}<small>${new Date(r.created_at).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></button>`).join('')}
      ${list.some((r) => !r.seen) ? '<button class="btn small" data-action="readAll">Alles gelezen</button>' : ''}
    </div><div>${detail ? `${reportDetailHtml(detail)}${shareRowHtml(detail, teamId)}` : '<p class="empty">Kies een rapport.</p>'}</div></div>`;
}

// onder een rapport: delen met je clan (met een korte opmerking), of 'al gedeeld'
function shareRowHtml(r, teamId) {
  if (r.shared != null && r.shared === teamId) {
    return `<div class="share-row done">${icon('check')}<span class="grow">Gedeeld in de clanchat.</span>
      <button class="btn small" data-action="openChat" data-chan="team">${icon('chat')} Naar de clanchat</button></div>`;
  }
  return `<form class="share-row" id="shareForm" data-id="${r.id}">
    <span class="share-lbl">${icon('team')} Deel dit rapport met je clan</span>
    <input class="field grow" name="note" maxlength="200" placeholder="Opmerking (mag leeg)" autocomplete="off">
    <button class="btn small green">${icon('team')} Delen</button></form>`;
}

// een rapport dat een clanlid deelde (geopend vanuit de clanchat)
export function sharedReportHtml(r) {
  const at = new Date(r.sharedAt).toLocaleString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `<h2>${icon(RICON[r.kind] || 'scroll')} ${esc(r.title)}</h2>
    <p class="shared-by">${icon('team')} <span>${r.mine ? 'Jij deelde' : `<b>${esc(r.by)}</b> deelde`} dit rapport in de clanchat · ${at}</span></p>
    ${r.note ? `<p class="share-note">${esc(r.note)}</p>` : ''}
    <div class="shared-report">${reportDetailHtml(r, { share: r.msg, who: r.mine ? null : r.by })}</div>
    <div class="actions"><button class="btn" data-action="openChat" data-chan="team">${icon('back')} Terug naar de clanchat</button></div>`;
}

const bountySum = (b) => (b ? RES.reduce((a, r) => a + (b[r] || 0), 0) : 0);

// rapport: gewonden die de priesters van de winnaar verzorgden (zitten al niet meer bij de verliezen in de tabel)
function healedHtml(d, kind) {
  const h = d.healed;
  if (!h) return '';
  const mine = (kind === 'attack') === (h.side === 0) && !(h.side && d.supporters && d.supporters.length);
  return `<p class="small">${icon('star')} ${healedText(h, mine ? null : esc(h.side ? d.defender.name : d.attacker.name))} Dat is ${pct1(h.pct)} van de gesneuvelden: ${unitsText(h.units)}. Ze tellen hierboven niet meer mee als verloren.</p>`;
}

export function unitTable(rows, teamColor) {
  return `<table class="bt"><tr><th>Eenheid</th><th>Aantal</th><th>Verloren</th></tr>${rows.map(([k, n, l]) => `<tr><td><img src="${unitThumb(k, teamColor)}" alt="">${uName(k)}</td><td>${fmt(n)}</td><td class="${l ? 'lost' : ''}">${l ? fmt(l) : '0'}</td></tr>`).join('')}</table>`;
}

// knop 'Bekijk de replay' bij een automatisch verlopen slag (24 uur lang)
function replayBtnHtml(id, at, attrs = `data-action="replay" data-id="${id}"`) {
  if (!id) return '';
  const left = at + REPLAY.ms - Date.now();
  if (left <= 0) return '<p class="small muted">De replay van deze slag is niet meer beschikbaar (24 uur).</p>';
  const h = Math.floor(left / 3600000); const m = Math.floor((left % 3600000) / 60000);
  return `<div class="replay-row"><button class="btn small" ${attrs}>${icon('play')} Bekijk de replay</button>
    <button class="btn primary small" ${attrs} data-self="1">${icon('swords')} Speel deze slag zelf</button>
    <span class="small muted">De slag verliep automatisch. Kon jij het beter? Speel ze zelf over, zonder gevolgen, en vergelijk je verliezen. Kan nog ${h ? `${h} u ` : ''}${m} min.</span></div>`;
}

// Wat je zelf verloor in een verdediging met meer legers: je versterking bij een clanlid, je troepen in de heuvelstad, of (gastheer)
// je eigen troepen naast die van je helpers. who = wie het rapport deelde (null = je kijkt naar je eigen rapport).
function ownLossHtml(d, who) {
  if (!d.mine) return '';
  const { units, lost, away } = d.mine;
  const n = soldierCount(units); const l = soldierCount(lost); const left = n - l;
  const place = esc(d.defender.town);
  const army = away && !d.hill ? 'versterking' : 'troepen';
  const title = `${who ? `${army === 'troepen' ? 'Troepen' : 'Versterking'} van ${esc(who)}` : `Jouw ${army}`} in ${place}`;
  const all = who ? 'alle' : 'al je'; // 'al je 40 troepen', of in een gedeeld rapport 'alle 40 troepen'
  // wie de heuvelstad verliest, trekt met de overlevenden naar huis; anders blijven ze staan waar ze staan
  const stay = (k) => (d.hill && d.attWins ? `${k === 1 ? 'keerde' : 'keerden'} terug naar huis` : `${k === 1 ? 'bleef' : 'bleven'} in ${place}`);
  let text;
  if (n === 1 && l) text = `${who ? 'De' : 'Je'} enige soldaat is <b>gesneuveld</b>.`;
  else if (!n) text = `${who ? `${esc(who)} had` : 'Je had'} zelf geen troepen in de stad.`;
  else if (!l) text = `Geen verliezen: ${all} <b>${fmt(n)}</b> troepen ${stay(n)}.`;
  else if (!left) text = `${all[0].toUpperCase()}${all.slice(1)} <b>${fmt(n)}</b> troepen zijn <b>gesneuveld</b>.`;
  else text = `<b>${fmt(l)}</b> van ${who ? 'de' : 'je'} <b>${fmt(n)}</b> troepen ${l === 1 ? 'is' : 'zijn'} <b>gesneuveld</b>. De ${left === 1 ? 'laatste' : `andere <b>${fmt(left)}</b>`} ${stay(left)}.`;
  const rows = Object.keys(units).filter((k) => units[k] > 0 && UNITS[k]).map((k) => {
    const x = lost[k] || 0;
    return `<tr><td><img src="${unitThumb(k, '#3f7fd9')}" alt="">${uName(k)}</td><td>${fmt(units[k])}</td><td class="${x ? 'lost' : ''}">${fmt(x)}</td><td>${fmt(units[k] - x)}</td></tr>`;
  }).join('');
  const helpers = (d.helpers || []).map((h) => {
    const hn = soldierCount(h.units); const hl = soldierCount(h.lost);
    return `<li><b>${esc(h.name)}</b>: ${hl ? `<b>${fmt(hl)}</b> van ${fmt(hn)} troepen verloren (${unitsText(h.lost)})` : `geen verliezen (${fmt(hn)} troepen)`}</li>`;
  }).join('');
  return `<div class="ownloss${l ? ' hurt' : ''}"><h3>${icon('shield')} ${title}</h3><p>${text}</p>
    ${rows ? `<table class="bt"><tr><th>Eenheid</th><th>Aantal</th><th>Verloren</th><th>Over</th></tr>${rows}</table>` : ''}
    ${helpers ? `<p class="ownhelp">Troepen van clanleden die meevochten:</p><ul>${helpers}</ul>` : ''}</div>`;
}

// de muur in een rapport: zwakkere aanval zonder (genoeg) rammen, en wat de verliezer aan zijn muur verloor
function wallReportHtml(d, kind) {
  const att = kind === 'attack';
  const guest = !!(d.mine && d.mine.away); // je vocht mee in de stad van een ander: het is niet jouw muur
  let html = '';
  if (d.wallPen != null && d.wallPen < 1) {
    html += `<p class="small">${icon('castle')} ${att ? 'Je had te weinig rammen of katapulten' : 'De aanvaller had te weinig rammen of katapulten'}:
      tegen de muur telde ${att ? 'je' : 'zijn'} aanval maar <b>${Math.round(d.wallPen * 100)}%</b>.</p>`;
  }
  if (d.towerCut > 0) {
    html += `<p class="small">${icon('swords')} ${att ? 'Je rammen of katapulten' : 'Zijn rammen of katapulten'} die over waren na de muur, schakelden <b>${Math.round(d.towerCut * 100)}%</b> van de torens uit tijdens de slag.</p>`;
  }
  if (d.wallHit == null) return html + (d.wallDamage ? `<p class="req">De muur werd ${d.wallDamage} niveau(s) beschadigd.</p>` : ''); // oud rapport
  if (!d.wallHit && !d.wallDamage && !d.wallLost) return html;
  const lvl = d.wallDamage ? ` en zakte <b>${d.wallDamage} niveau${d.wallDamage > 1 ? 's' : ''}</b>` : '';
  const ruin = d.wallLost ? ` <b>${d.wallLost} muurstuk${d.wallLost > 1 ? 'ken' : ''}</b> ${d.wallLost > 1 ? 'liggen' : 'ligt'} in puin.` : '';
  html += `<p class="req">${icon('castle')} De muur van ${att || guest ? esc(d.defender.town) : 'je stad'} verloor <b>${d.wallHit}%</b> van haar levens${lvl}.${ruin}</p>`;
  if (!att && !guest) html += `<p class="small muted">Laat ze herstellen in het muurpaneel${d.wallLost ? ' en dicht er de bres' : ''}${d.wallDamage ? `; een verloren niveau herbouw je voor ${Math.round(WALL_HP.rebuild * 100)}% van de prijs` : ''}. Dat kost tijd: begin er dus snel aan. De levens herstellen ook vanzelf, traag.</p>`;
  return html;
}

// een live slag: wat had de automatische berekening ervan gemaakt? (onder de titel van het rapport; who = wie het deelde)
function reportPaperHtml(r, who) {
  const d = r.data;
  if (!d.paper) return '';
  const side = r.kind === 'attack' ? 0 : 1;
  // je troepen vochten mee bij een ander: die voerde het bevel, de cijfers zijn die van alle verdedigers samen
  const guest = !!(d.mine && d.mine.away && !d.mine.host);
  return paperHtml({
    paper: d.paper, side, units: side ? d.defUnits : d.attUnits, lost: side ? d.defLost : d.attLost, won: side ? !d.attWins : !!d.attWins,
    kind: d.type === 'field' ? 'field' : 'town', self: !guest && !!(d.paper.cmd && d.paper.cmd[side]), who,
    retreat: d.type === 'field' ? d.fled === (side ? 'def' : 'att') : !side && !!d.retreat,
  });
}

export function reportDetailHtml(r, opts = {}) {
  const d = r.data;
  const when = new Date(r.created_at).toLocaleString('nl-BE');
  // gedeeld rapport: de replay gaat via het bericht in de clanchat (zo mag een clanlid ze ook bekijken)
  const replayBtn = (id, at) => replayBtnHtml(id, at, opts.share ? `data-action="replay" data-id="${id}" data-share="${opts.share}"` : undefined);
  if (d.type === 'battle') {
    const win = (r.kind === 'attack') === d.attWins;
    const guest = !!(d.mine && d.mine.away); // je troepen vochten mee bij een ander
    const attRows = Object.keys(d.attUnits).filter((k) => d.attUnits[k]).map((k) => [k, d.attUnits[k], (d.attLost || {})[k] || 0]);
    const defRows = Object.keys(d.defUnits || {}).filter((k) => d.defUnits[k]).map((k) => [k, d.defUnits[k], (d.defLost || {})[k] || 0]);
    return `<p class="outcome ${win ? 'win' : 'lose'}">${win ? 'Overwinning!' : d.retreat ? 'Teruggetrokken' : 'Nederlaag'}</p>
      <p class="small muted">${when}${d.live ? ' · live uitgevochten' : ''}</p>${replayBtn(d.replay, r.created_at)}
      ${reportPaperHtml(r, opts.who || null)}
      ${d.retreat ? `<p>${r.kind === 'attack' ? 'Je blies zelf de aftocht: wie nog leefde, keerde terug naar huis.' : `<b>${esc(d.attacker.name)}</b> trok zich terug uit de slag en keerde met de rest van het leger naar huis.`}</p>` : ''}
      ${ownLossHtml(d, opts.who || null)}
      <h3>Aanvaller: ${esc(d.attacker.name)} <span class="muted small">(${esc(d.attacker.town)})</span></h3>
      ${unitTable(attRows, '#d64545')}${d.live ? '' : `<p class="small">Aanvalskracht: <b>${fmt(d.A)}</b></p>`}
      <h3>Verdediger: ${esc(d.defender.name)} <span class="muted small">(${esc(d.defender.town)})</span></h3>
      ${defRows.length ? unitTable(defRows, '#3f7fd9') : '<p class="empty">Geen troepen aanwezig.</p>'}
      <p class="small">${[d.live ? '' : `Verdedigingskracht: <b>${fmt(d.D)}</b>`, d.supporters && d.supporters.length ? `met steun van ${d.supporters.map(esc).join(', ')}` : ''].filter(Boolean).join(' · ')}</p>
      ${healedHtml(d, r.kind)}
      ${d.attWins ? `<h3>Buit</h3>${costHtml(d.loot)}` : ''}
      ${d.rovers ? roverReportHtml(d) : ''}
      ${bountySum(d.bounty) ? `<h3>Krijgsbuit</h3><p class="small muted">${d.attWins ? 'De aanvaller' : 'De verdediger'} hield het slagveld en raapte de wapens en uitrusting van de gesneuvelde ${d.attWins ? 'verdedigers' : 'aanvallers'} op (${Math.round(WAR.bounty * 100)}% van hun waarde).</p>${costHtml(d.bounty)}` : ''}
      ${rivalReportHtml(d.civs)}
      ${wallReportHtml(d, r.kind)}
      ${d.monumentDamage ? `<p class="req">Het monument werd beschadigd!</p>` : ''}
      ${d.noble ? `<h3>${icon('crown')} Trouw van ${esc(d.defender.town)}</h3>${d.noble.blocked ? `<p class="small">${esc(d.noble.blocked)}</p>`
        : `<div class="row small"><span>${d.noble.before}</span><span class="grow">${loyBar(d.noble.after, d.noble.after < 50 ? 'low' : '')}</span></div>
        <p class="small">${d.noble.conquered ? `<b>${esc(d.defender.town)} is nu vazal van ${esc(d.attacker.name)}!</b>` : `De edelm${(d.noble.used ?? d.noble.nobles) > 1 ? 'annen' : 'an'} verlaagde${(d.noble.used ?? d.noble.nobles) > 1 ? 'n' : ''} de trouw van ${d.noble.before} naar ${d.noble.after}.`}${d.noble.first ? ` De eerste edelman zorgde voor extra veel onrust (−${LOYALTY.first}).` : ''}${d.noble.used != null && d.noble.nobles > d.noble.used ? ` Er telt maar één edelman per aanval: de ${d.noble.nobles - d.noble.used === 1 ? 'andere keert' : `${d.noble.nobles - d.noble.used} andere keren`} terug naar huis.` : ''}${d.noble.unrest ? ` ${LOYALTY.unrestMs / 3600000} uur onrust: de trouw herstelt pas weer vanaf ${new Date(d.noble.unrest).toLocaleString('nl-BE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}.` : ''}${d.noble.slow ? ` Tot de trouw weer ${LOYALTY.max} is, traint de stad haar leger op ${TRAIN_SLOW} van de gewone snelheid.` : ''}</p>`}` : ''}
      ${d.freed ? `<p class="outcome win">${icon('crown')} ${d.freed > 1 ? `${d.freed} vazallen zijn` : 'Een vazal is'} bevrijd!</p>` : ''}
      ${d.relics && d.relics.stolen ? `<p class="outcome ${r.kind === 'attack' ? 'win' : 'lose'}">${icon('relic')} ${r.kind === 'attack' ? `Je troepen nemen ${d.relics.stolen > 1 ? `${d.relics.stolen} relikwieën` : 'een relikwie'} mee naar je monument!` : `${esc(d.attacker.name)} versloeg ${guest ? 'de verdedigers' : 'al je troepen'} en neemt ${guest ? 'de' : 'je'} relikwie${d.relics.stolen > 1 ? 'ën' : ''} mee.`}</p>` : ''}
      ${d.relics && d.relics.noMonument ? `<p class="small">${icon('relic')} ${r.kind === 'attack' ? 'Er lag een relikwie, maar je hebt geen monument: je kon ze niet meenemen.' : 'De aanvaller had geen monument en kon ' + (guest ? 'de' : 'je') + ' relikwie niet meenemen.'}</p>` : ''}
      ${r.kind === 'attack' && d.relicSeen != null && !(d.relics && (d.relics.stolen || d.relics.noMonument)) ? `<p class="small">${icon('relic')} ${d.relicSeen
        ? `Je troepen zagen een <b>relikwie</b> in ${esc(d.defender.town)}. Je clan ziet ze nu op de kaart (tot jullie die stad opnieuw aanvallen of verkennen).`
        : `Je troepen zagen geen relikwie in ${esc(d.defender.town)}.`}</p>` : ''}
      ${d.hill ? `<p class="small muted">${icon('crown')} ${d.attWins ? `${esc(d.attacker.name)} is nu koning van ${esc(d.defender.town)}. Zijn overlevenden blijven in de stad.` : `${esc(d.defender.town)} hield stand.`}</p>` : ''}`;
  }
  if (d.type === 'xmas') return xmasReportHtml(r, replayBtn); // kerstverhaal
  if (d.type === 'quest') return questReportHtml(r, replayBtn); // clanuitdagingen
  if (d.type === 'field') { // open veldslag: een aanval die onderweg tegengehouden werd
    const att = r.kind === 'attack';
    const win = att === d.attWins;
    const attRows = Object.keys(d.attUnits || {}).filter((k) => d.attUnits[k]).map((k) => [k, d.attUnits[k], (d.attLost || {})[k] || 0]);
    // wat je troepen van het vijandelijke leger zagen: alles, een vluchtige blik of niets (niemand keerde terug)
    const attHtml = d.intel === 'none'
      ? `<p class="empty">Niemand van je troepen keerde terug: je weet niet wat voor leger het was.</p>`
      : d.intel === 'partial'
        ? `<table class="bt"><tr><th>Eenheid</th><th>Aantal</th><th>Verloren</th></tr>${attRows.map(([k, n]) => `<tr><td><img src="${unitThumb(k, '#d64545')}" alt="">${uName(k)}</td><td>${n === '?' ? '?' : `±${fmt(n)}`}</td><td>?</td></tr>`).join('')}</table>
          <p class="small muted">Je troepen zagen het leger maar vluchtig, in paniek: dit is een ruwe schatting en er kunnen nog meer troepen bij geweest zijn.</p>`
        : unitTable(attRows, '#d64545');
    const defRows = Object.keys(d.defUnits || {}).filter((k) => d.defUnits[k]).map((k) => [k, d.defUnits[k], (d.defLost || {})[k] || 0]);
    const next = d.attWins
      ? (d.cont ? `Het leger van ${esc(d.attacker.name)} trekt met wat overbleef verder naar ${esc(d.cont.town)}${att ? '. Je kan het nog terugroepen op de wereldkaart (Terugkeren).' : `: daar wachten je muren, torens en de troepen die thuis bleven.`}` : 'Het leger keert terug.')
      : `Het leger van ${esc(d.attacker.name)} keert terug naar huis: ${esc(d.defender.town)} blijft gespaard.`;
    return `<p class="outcome ${win ? 'win' : 'lose'}">${win ? 'Overwinning!' : 'Nederlaag'} <span class="small">· open veldslag</span></p>
      <p class="small muted">${when}${d.live ? ' · live uitgevochten' : ''}</p>${replayBtn(d.replay, r.created_at)}
      ${reportPaperHtml(r, opts.who || null)}
      ${d.fled ? `<p>${(d.fled === 'att') === att ? 'Je trok je terug uit de slag.' : `<b>${esc(att ? d.defender.name : d.attacker.name)}</b> trok zich terug uit de slag.`}</p>` : ''}
      <p>${next}</p>
      <h3>Aanvaller: ${esc(d.attacker.name)} <span class="muted small">(${esc(d.attacker.town)})</span></h3>
      ${attHtml}
      <h3>Tegemoet: ${esc(d.defender.name)} <span class="muted small">(${esc(d.defender.town)})</span></h3>
      ${defRows.length ? unitTable(defRows, '#3f7fd9') : '<p class="empty">Geen troepen.</p>'}
      ${healedHtml(d, r.kind)}
      ${rivalReportHtml(d.civs)}
      ${bountySum(d.bounty) ? `<h3>Krijgsbuit</h3><p class="small muted">${d.attWins ? 'De aanvaller' : 'De verdediger'} hield het slagveld en neemt de wapens en uitrusting van de gesneuvelden mee naar huis (${Math.round(WAR.bounty * 100)}% van hun waarde).</p>${costHtml(d.bounty)}` : ''}`;
  }
  if (d.type === 'scout') {
    // sinds 2/1 (v 2): gedobbeld tegen de spionnenvangers, en een foto van de stad; oudere rapporten blijven leesbaar
    if (d.v === 2 && !d.success) {
      return `<p class="outcome lose">Niemand keerde terug</p><p class="small muted">${when} · ${esc(d.target)}</p>
        <p>${d.sent === 1 ? 'Je verkenner is dood' : `Je ${d.sent} verkenners zijn dood`}: er staan spionnenvangers in ${esc(d.target)}. Hoeveel het er zijn en of er sneuvelden, weet je niet.</p>`;
    }
    let html = `<p class="outcome ${d.success ? 'win' : 'lose'}">${d.success ? 'Verkenning geslaagd' : 'Verkenners gevangen'}</p><p class="small muted">${when} · ${esc(d.target)} · ${d.left}/${d.sent} verkenners terug${d.slain ? ` · ${d.slain} ${esc(catcherWord(d.civ, d.slain))} uitgeschakeld` : ''}</p>`;
    if (d.photo) html += `<button class="spy-photo" data-action="photo" aria-label="Foto van ${esc(d.target)} groot bekijken"><span class="sp-wait">De foto wordt ontwikkeld…</span></button>`;
    if (d.success) {
      const u = d.units || {};
      const keys = Object.keys(u).filter((k) => u[k]);
      html += `<h3>Troepen</h3>${keys.length ? `<div class="unitgrid">${keys.map((k) => `<div class="ucell"><img src="${unitThumb(k, '#888888')}" alt=""><b>${fmt(u[k])}</b>${uName(k)}</div>`).join('')}</div>` : '<p class="empty">Geen troepen.</p>'}`;
      if (d.support && Object.keys(d.support).length) html += `<p class="small">Plus versterking: ${unitsText(d.support)}</p>`;
      if (d.res) html += `<h3>Grondstoffen</h3>${costHtml(d.res)}${d.protect ? `<p class="small muted">Waarvan ${fmt(d.protect)} per soort verborgen in de opslag.</p>` : ''}`;
      if (d.levels) html += `<h3>Gebouwen</h3><p class="small">${Object.keys(d.levels).map((k) => `${BUILDINGS[k].name} ${d.levels[k]}`).join(' · ')}</p>`;
      if (UPGRADES[d.elite]) html += `<p class="small">${icon('star')} Elite-upgrade: <b>${UPGRADES[d.elite].name}</b> (${unitLow(UPGRADES[d.elite].unit)}), enkel als die speler zelf bestuurt.</p>`;
      if (d.villagers) html += `<p class="small">Dorpelingen: ${d.villagers}</p>`;
      if (d.relic != null) html += `<p class="small">${icon('relic')} ${d.relic ? '<b>Er ligt een relikwie</b> in het monument. Je clan ziet ze nu op de kaart (tot jullie die stad opnieuw aanvallen of verkennen).' : 'Er ligt geen relikwie.'}</p>`;
      if (d.rovers) html += `<p class="small">${icon('tent')} Het kamp staat er ${roverAge(d.rovers.days)} en groeide: ${growTxt(d.rovers)}.${d.rovers.healAt && d.rovers.healAt > Date.now() ? ` Het herstelt nog van een afgeslagen aanval (vol over ${timer(d.rovers.healAt)}).` : ''} Win je, dan gaat alles mee.</p>`;
    }
    return html;
  }
  if (d.type === 'campgone') {
    return `<p class="outcome">${icon('tent')} Roverskamp verdwenen</p><p class="small muted">${when}</p>
      <p>${d.winner ? `${esc(d.winner)} versloeg de rovers` : 'Iemand anders versloeg de rovers'} vóór ${d.scout ? 'je verkenners' : 'je leger'} er ${d.early ? 'was' : 'aankwam'}:
      het kamp is weg. ${d.early ? 'Je troepen keerden meteen om' : 'Je troepen keren'} ongedeerd terug. Elders op de kaart doken nieuwe rovers op.</p>`;
  }
  if (d.type === 'scoutfield') { // verkenners onderweg tegemoet gegaan (kon tot 2/1)
    const att = d.side === 'att';
    const all = !d.left;
    const head = att ? (all ? 'Verkenners gevangen' : 'Verkenners opgewacht') : (all ? 'Spionnen gevangen!' : 'Spionnen deels gevangen');
    const txt = att
      ? `Troepen van ${esc(d.defender)} wachtten je verkenners onderweg naar ${esc(d.town)} op. ${all ? `Ze vingen ze alle ${d.sent}.`
        : `Ze vingen er ${d.caught} van de ${d.sent}; de ${d.left} andere trekken verder naar ${esc(d.town)}.`}`
      : `Je troepen gingen de verkenners van ${esc(d.attacker)} tegemoet en vingen er ${d.caught} van de ${d.sent}.${all ? ` ${esc(d.attacker)} ziet niets van ${esc(d.town)}.`
        : ` De ${d.left} andere trekken verder naar ${esc(d.town)}: verkenners in je stad kunnen ze nog vangen.`}`;
    return `<p class="outcome ${att ? 'lose' : 'win'}">${head}</p><p class="small muted">${when}</p><p>${txt}</p>
      ${!att && d.units ? `<p class="small">Tegemoet: ${unitsText(d.units)} (allemaal terug naar huis).</p>` : ''}`;
  }
  if (d.type === 'retreat') { // een aanval op je stad die onderweg teruggeroepen werd (turnBack in game.js)
    return `<p class="outcome win">${icon('shield')} De aanval gaat niet door</p><p class="small muted">${when}</p>
      <p><b>${esc(d.attacker)}</b>${d.from ? ` (${esc(d.from)})` : ''} trok zich terug: het leger dat onderweg was naar <b>${esc(d.town)}</b>, keerde ${d.fought ? 'na de open veldslag alsnog om' : 'om'} naar huis.</p>`;
  }
  if (d.type === 'scouted' && d.v === 2) { // enkel wie vangers had, hoort iets: betrapt met naam, gelukt zonder
    const w = (n) => `${fmt(n)} ${esc(catcherWord(d.civ, n))}`;
    return d.success ? `<p class="outcome lose">${icon('eye')} Iemand bespioneerde je stad</p><p class="small muted">${when}</p>
        <p>Je ${w(d.lost)} werd${d.lost === 1 ? '' : 'en'} dood gevonden. Wie de verkenners stuurde, weet je niet, maar die kent nu je leger en de opbouw van je stad.</p>
        <p class="small muted">Je hebt geen spionnenvangers meer: train er nieuwe in de kazerne, anders lukt de volgende verkenning zeker.</p>`
      : `<p class="outcome win">${icon('eye')} Spionnen gevangen!</p><p class="small muted">${when}</p>
        <p>Je ${esc(catcherWord(d.civ, d.lost + d.left))} ving${d.lost + d.left === 1 ? '' : 'en'} ${d.sent === 1 ? 'een verkenner' : `alle ${fmt(d.sent)} verkenners`} van <b>${esc(d.attacker)}</b>. Die krijgt niets te zien.</p>
        <p class="small muted">${d.lost ? `Je verloor ${w(d.lost)}; er ${d.left === 1 ? 'blijft' : 'blijven'} nog ${w(d.left)} over.` : 'Je verloor niemand.'}</p>`;
  }
  if (d.type === 'scouted') return `<p class="outcome ${d.success ? 'lose' : 'win'}">${d.success ? 'Je werd bespioneerd' : 'Spionnen gevangen!'}</p><p>${esc(d.attacker)} stuurde ${d.sent} verkenners.</p>`;
  if (d.type === 'support') return `<p class="outcome win">Versterking aangekomen</p><p>${esc(d.from)} stuurde: ${unitsText(d.units)}.</p>`;
  if (d.type === 'trade') return `<p class="outcome win">${d.tribute ? 'Schatting aangekomen' : 'Karavaan aangekomen'}</p><p>${esc(d.from)} stuurde${d.tribute ? ' (als vazal)' : ''}:</p>${costHtml(d.res)}`;
  if (d.type === 'vassal') {
    const why = { time: 'De tijd als vazal is voorbij.', ransom: 'Er werd losgeld betaald.', attack: 'Een clanlid versloeg de heer.', gone: 'De heer of de vazal speelt niet meer mee.' }[d.why] || '';
    return `<p class="outcome win">${icon('crown')} ${esc(d.town)} is vrij</p><p>${why} Heer was: ${esc(d.lord)}.</p>
      <p class="small muted">De stad is nu ${LOYALTY.shieldMs / 3600000} uur beschermd tegen edelmannen.</p>`;
  }
  if (d.type === 'info') return `<p class="outcome">Bericht van de spelleider</p><p>${esc(d.text)}</p>`;
  if (d.type === 'hill') return `<p class="outcome">${icon('crown')} Koning van de Heuvel</p><p class="small muted">${when}</p><p>${esc(d.text)}</p>`;
  if (d.type === 'clan') return `<p class="outcome">${icon('flag')} Clan</p><p>${esc(d.text)}</p>`;
  return '<p>Onbekend rapport.</p>';
}

// ---------- team en chat ----------
export const agoText = (t) => {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 5) return '<span style="color:var(--green)">● online</span>';
  if (m < 60) return `${m} min geleden`;
  if (m < 1440) return `${Math.floor(m / 60)} u geleden`;
  return `${Math.floor(m / 1440)} d geleden`;
};
const clanPill = (t) => (t ? `<span class="pill" style="background:${t.color || '#888'}">${esc(t.name)}</span>` : '');

// bevolking van een clanlid: gebruikt / ruimte (vol = 400/400; net een oorlog verloren = bv. 10/400)
export function memberPopHtml(p) {
  if (!p || !p.cap) return '';
  const pct = Math.max(0, Math.min(100, (p.used / p.cap) * 100));
  const tip = `Bevolking: ${p.used} van ${p.cap} plaatsen gebruikt${p.away ? `, waarvan ${p.away} buiten de stad (onderweg of als versterking)` : ''}`;
  return `<div class="mpop${pct < 25 ? ' low' : ''}${p.used >= p.cap ? ' full' : ''}" title="${tip}">
    <div class="small">${icon('people')} Bevolking <b>${fmt(p.used)}/${fmt(p.cap)}</b>${p.away ? ` <span class="muted">· ${fmt(p.away)} buiten de stad</span>` : ''}</div>
    <div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div></div>`;
}

export function teamHtml(app, team, chan, clan) {
  const d = app.data;
  const c = clan || { clans: [], invites: [], requests: [], sent: [], max: 4, alone: (team || []).length <= 1, switchAt: 0 };
  return `<h2>${icon('team')} <span style="color:${d.team.color}">${esc(d.team.name)}</span></h2>
    <p class="desc">Bondgenoten helpen elkaar met troepen en grondstoffen. ${rulesOf(app).clans
    ? 'De clans liggen vast: je blijft het hele seizoen bij deze clan en valt je bondgenoten niet aan. Je kan iedereen een privébericht sturen.'
    : 'Je kan je clan verlaten, andere spelers uitnodigen of vragen om bij hun clan te komen, en iedereen een privébericht sturen.'}</p>
    <div id="clanAsk">${clanAskHtml(c)}</div>
    <div id="friendlyAsk">${friendlyAskHtml(app)}</div>
    <div class="members">${(team || []).map((m) => `<div class="card${m.traitor ? ' traitor' : ''}" style="margin:0">
      <h3>${esc(m.player)}${m.me ? ' (jij)' : ''}${titleTag(m.title)}${m.traitor ? ` <span class="traitor-tag" title="Viel de laatste dagen een clanlid aan">${icon('swords')} verrader</span>` : ''}<span class="right">${agoText(m.lastSeen)}</span></h3>
      <div class="small">${esc(m.town)} · (${m.x}, ${m.y}) · ${AGES[m.age].short}tijd · ${fmt(m.score + m.killPts)} ptn</div>
      ${costHtml(m.res)}
      <div class="small muted" style="margin-top:4px">${m.villagers} dorpelingen · ${unitsText(m.units)}</div>
      ${memberPopHtml(m.pop)}
      <div class="actions wrapbtns">${m.me ? '' : `<button class="btn small primary" data-action="visit" data-id="${m.townId}">${icon('eye')} Bezoeken</button>
        <button class="btn small" data-action="mapTo" data-x="${m.x}" data-y="${m.y}" data-id="${m.townId}">Op kaart</button>
        <button class="btn small green" data-action="sendTo" data-kind="support" data-id="${m.townId}">Troepen</button>
        <button class="btn small" data-action="sendTo" data-kind="trade" data-id="${m.townId}">Karavaan</button>
        <button class="btn small" data-action="dmOpen" data-id="${m.playerId}">${icon('chat')} Bericht</button>
        ${m.traitor ? `<button class="btn small danger" data-action="clanKick" data-id="${m.playerId}" data-name="${esc(m.player)}">Uit de clan zetten</button>` : ''}`}</div>
      ${friendlyMemberHtml(team, m)}
    </div>`).join('')}</div>
    <div class="chat"><div class="tabs">
      <button class="tab ${chan === 'team' ? 'active' : ''}" data-action="chatTab" data-chan="team">Clanchat</button>
      <button class="tab ${chan === 'world' ? 'active' : ''}" data-action="chatTab" data-chan="world">Iedereen</button>
      <button class="tab ${chan === 'dm' ? 'active' : ''}" data-action="chatTab" data-chan="dm">Privé</button></div>
      <div class="msgs" id="chatMsgs"><p class="empty">Laden…</p></div>
      <form id="chatForm"><input class="field" name="text" maxlength="300" placeholder="Schrijf een bericht…" autocomplete="off"><button class="btn primary">Stuur</button></form>
    </div>
    <div id="clanList">${clanListHtml(app, c)}</div>`;
}

// ---------- vriendschappelijke slag (clanleden dagen elkaar uit, zie functions/lib/friendly.js) ----------
const troopCount = (u) => Object.entries(u || {}).reduce((a, [k, n]) => a + (UNITS[k] && n > 0 ? n : 0), 0);

// in de kaart van een clanlid: uitdagen als aanvaller of als verdediger
function friendlyMemberHtml(team, m) {
  if (m.me || m.bot) return '';
  const me = (team || []).find((x) => x.me);
  const myN = me ? troopCount(me.units) : 0; const hisN = troopCount(m.units);
  return `<details class="friendly"><summary>${icon('swords')} Vriendschappelijke slag…</summary>
    <p class="small muted" style="margin:4px 0 6px">Oefen een belegering met jullie legers van nu, in de echte stad van wie verdedigt (muren, poorten en torens).
      Zonder gevolgen: niemand verliest troepen, grondstoffen of punten. ${esc(m.player)} moet eerst aanvaarden; jij bestuurt zelf
      (ben je even weg, dan wacht de slag op jou).</p>
    <div class="actions wrapbtns">
      <button class="btn small" data-action="friendlyChallenge" data-id="${m.playerId}" data-role="att" ${myN ? '' : 'disabled title="Je hebt geen soldaten thuis"'}>${icon('swords')} Ik val ${esc(m.town)} aan</button>
      <button class="btn small" data-action="friendlyChallenge" data-id="${m.playerId}" data-role="def" ${hisN ? '' : `disabled title="${esc(m.player)} heeft geen soldaten thuis"`}>${icon('shield')} ${esc(m.player)} valt mij aan</button>
    </div></details>`;
}

// uitdagingen die nog openstaan (bovenaan het Team-venster): antwoorden of je eigen uitdaging intrekken
export function friendlyAskHtml(app) {
  const now = app.now();
  const list = ((app.data && app.data.battles) || []).filter((b) => b.kind === 'friendly' && b.status === 'invite' && b.chooseUntil > now);
  if (!list.length) return '';
  const rows = list.map((b) => {
    const mine = b.role === 'att' ? b.attMode : b.defMode;
    const other = esc(b.role === 'att' ? b.defName : b.attName);
    const what = b.role === 'att' ? `jij valt ${esc(b.title)} aan` : `${other} valt jouw stad aan`;
    const left = `<span class="small muted">nog <span data-end="${b.chooseUntil}">${fmtDuration(b.chooseUntil - now)}</span></span>`;
    if (mine) {
      return `<div class="row"><span class="grow">Je daagde <b>${other}</b> uit: ${what} · wacht op antwoord · ${left}</span>
        <button class="btn small" data-action="friendlyAnswer" data-id="${b.id}">Intrekken</button></div>`;
    }
    return `<div class="row"><span class="grow"><b>${other}</b> daagt je uit: ${what} · ${left}</span>
      <button class="btn small green" data-action="friendlyAnswer" data-id="${b.id}" data-accept="1" data-mode="manual">${icon('flag')} Zelf besturen</button>
      <button class="btn small" data-action="friendlyAnswer" data-id="${b.id}" data-accept="1" data-mode="auto">Computer</button>
      <button class="btn small" data-action="friendlyAnswer" data-id="${b.id}">Weigeren</button></div>`;
  }).join('');
  return `<div class="card clan-ask friendly-ask"><h3>${icon('swords')} Vriendschappelijke slag</h3>${rows}</div>`;
}

// venstertje als een clanlid je uitdaagt (zoals de keuze bij een echte aanval)
export function friendlyInviteHtml(b, now) {
  const att = b.role === 'att';
  const other = esc(att ? b.defName : b.attName);
  const left = Math.max(0, Math.ceil((b.chooseUntil - now) / 1000));
  return `<div class="bt-ask-card" role="dialog" aria-modal="true">
    <div class="bt-ask-crest">${icon('swords')}</div>
    <h2>${other} daagt je uit!</h2>
    <p>${att ? `Een vriendschappelijke slag: jij valt <b>${esc(b.title)}</b> (${other}) aan met het leger dat nu thuis staat.`
    : `Een vriendschappelijke slag: ${other} valt jouw stad aan met het leger dat nu thuis staat. Jij verdedigt met je troepen, muren en torens.`}
      Zonder gevolgen: niemand verliest troepen, grondstoffen of punten.</p>
    <div class="bt-ask-btns">
      <button class="btn primary big" data-action="friendlyAnswer" data-id="${b.id}" data-accept="1" data-mode="manual">${icon('flag')} Zelf besturen</button>
      <button class="btn big" data-action="friendlyAnswer" data-id="${b.id}" data-accept="1" data-mode="auto" title="De computer leidt je troepen (je kan het later nog overnemen)">${icon('hourglass')} Computer</button>
    </div>
    <div class="bt-ask-btns"><button class="btn small" data-action="friendlyAnswer" data-id="${b.id}">Weigeren</button><button class="btn small ghost" data-action="friendlyLater">Later</button></div>
    <p class="small muted">Nog <b data-askend="${b.chooseUntil}">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b> om te antwoorden (ook in het Team-venster).</p>
  </div>`;
}

// bovenaan het Team-venster: uitnodigingen voor jou en verzoeken om bij jouw clan te komen
export function clanAskHtml(c) {
  const left = (r) => `<span class="small muted">nog ${fmtDuration(Math.max(0, r.until - Date.now()))}</span>`;
  let html = '';
  if (c.invites.length) {
    html += `<div class="card clan-ask"><h3>${icon('flag')} Uitnodiging${c.invites.length > 1 ? 'en' : ''}</h3>
      <p class="small muted" style="margin:0 0 6px">Aanvaarden = je verlaat je huidige clan en komt meteen bij de nieuwe.</p>
      ${c.invites.map((r) => `<div class="row"><span class="grow">${clanPill(r.team)} nodigt je uit${r.by ? ` (door ${esc(r.by)})` : ''} · ${r.team ? r.team.count : '?'}/${c.max} leden · ${left(r)}</span>
        <button class="btn small green" data-action="clanAnswer" data-id="${r.id}" data-accept="1">Aanvaarden</button>
        <button class="btn small" data-action="clanAnswer" data-id="${r.id}">Weigeren</button></div>`).join('')}</div>`;
  }
  if (c.requests.length) {
    html += `<div class="card clan-ask"><h3>${icon('people')} Wil${c.requests.length > 1 ? 'len' : ''} bij jullie clan komen</h3>
      ${c.requests.map((r) => `<div class="row"><span class="grow"><b>${esc(r.player.name)}</b> vraagt om toe te treden · ${left(r)}</span>
        <button class="btn small" data-action="dmOpen" data-id="${r.player.id}">${icon('chat')}</button>
        <button class="btn small green" data-action="clanAnswer" data-id="${r.id}" data-accept="1">Aanvaarden</button>
        <button class="btn small" data-action="clanAnswer" data-id="${r.id}">Weigeren</button></div>`).join('')}</div>`;
  }
  return html;
}

// twee vaste clans (seizoen 4): wie zit er in de andere clan, en een privébericht sturen; niemand wisselt
function fixedClansHtml(app, c) {
  const foes = c.clans.filter((x) => x.id !== app.data.me.teamId);
  const size = app.data.world.teamSize || c.max;
  return `<div class="card"><h3>${icon('flag')} De tegenstander</h3>
    <p class="small muted" style="margin:0 0 4px">Twee clans van ${size} spelers, elk in hun eigen helft van de vallei. Wie inschrijft, komt willekeurig in de kleinste clan. Niemand wisselt van clan.</p>
    ${foes.map((t) => `<div class="clan-row"><div class="row"><span class="grow">${clanPill(t)} <span class="small muted">${t.members.length}/${size}</span></span></div>
      <div class="clan-members">${t.members.map((m) => `<span class="clan-mem">${m.online ? '<i class="on"></i>' : ''}${esc(m.name)}
        <button class="btn tiny" data-action="dmOpen" data-id="${m.id}" title="Privébericht">${icon('chat')}</button></span>`).join('') || '<span class="small muted">Nog niemand.</span>'}</div></div>`).join('') || '<p class="empty">Er is nog geen tegenstander.</p>'}</div>`;
}

// onderaan: alle clans in de vallei (toetreding vragen, uitnodigen, bericht), wat je stuurde, en je clan verlaten
export function clanListHtml(app, c) {
  const d = app.data;
  const now = Date.now();
  if (rulesOf(app).clans) return fixedClansHtml(app, c);
  const mine = c.clans.find((x) => x.id === d.me.teamId);
  const full = mine && mine.members.length >= c.max;
  const invited = new Set(c.sent.filter((r) => r.kind === 'invite').map((r) => r.player.id));
  const asked = new Set(c.sent.filter((r) => r.kind === 'request').map((r) => r.team && r.team.id));
  const wait = c.switchAt > now;
  const others = c.clans.filter((x) => x.id !== d.me.teamId).sort((a, b) => a.bot - b.bot || a.name.localeCompare(b.name));
  let html = `<div class="card"><h3>${icon('flag')} Clans in de vallei</h3><p class="small muted" style="margin:0 0 4px">Hooguit ${c.max} leden per clan. Vraag om toe te treden, nodig spelers uit of stuur ze een bericht om te onderhandelen.</p>`;
  html += others.length ? others.map((t) => {
    const tFull = t.members.length >= c.max;
    const btn = t.bot ? '<span class="small muted">computerclan</span>'
      : asked.has(t.id) ? '<span class="small muted">gevraagd</span>'
        : `<button class="btn small" data-action="clanRequest" data-id="${t.id}" data-name="${esc(t.name)}" ${tFull ? 'disabled title="Deze clan is vol"' : ''}>Vraag toetreding</button>`;
    return `<div class="clan-row"><div class="row"><span class="grow">${clanPill(t)} <span class="small muted">${t.members.length}/${c.max}</span></span>${btn}</div>
      <div class="clan-members">${t.members.map((m) => `<span class="clan-mem">${m.online ? '<i class="on"></i>' : ''}${esc(m.name)}${m.bot ? ' <span class="bot-tag">computer</span>' : `
        <button class="btn tiny" data-action="dmOpen" data-id="${m.id}" title="Privébericht">${icon('chat')}</button>${invited.has(m.id) ? '<span class="small muted">uitgenodigd</span>'
          : `<button class="btn tiny" data-action="clanInvite" data-id="${m.id}" data-name="${esc(m.name)}" ${full ? 'disabled title="Je clan is vol"' : ''}>${icon('plus')} Uitnodigen</button>`}`}</span>`).join('')}</div></div>`;
  }).join('') : '<p class="empty">Er zijn nog geen andere clans.</p>';
  html += '</div>';
  if (c.sent.length) {
    html += `<div class="card"><h3>${icon('hourglass')} Wacht op antwoord</h3>${c.sent.map((r) => `<div class="row"><span class="grow">${r.kind === 'invite'
      ? `Jullie nodigden <b>${esc(r.player.name)}</b> uit${r.by ? ` (${esc(r.by)})` : ''}` : `Je vroeg om bij ${clanPill(r.team)} te komen`}</span>
      <button class="btn small" data-action="clanAnswer" data-id="${r.id}">Intrekken</button></div>`).join('')}</div>`;
  }
  html += `<div class="card"><h3>${icon('door')} Clan verlaten</h3>${c.alone
    ? '<p class="small muted" style="margin:0">Je bent alleen in je clan. Vraag om bij een andere clan te komen, of nodig spelers uit.</p>'
    : `<p class="small muted" style="margin:0 0 6px">Je sticht dan je eigen clan. Je troepen bij je bondgenoten komen naar huis (en die van hen bij jou). Wil je naar een andere clan, aanvaard dan gewoon een uitnodiging: dan wissel je meteen.</p>
      <div class="row"><input class="field grow" id="clanNewName" maxlength="24" placeholder="Naam nieuwe clan (mag leeg)"><button class="btn danger small" data-action="clanLeave" ${wait ? 'disabled' : ''}>Verlaten</button></div>`}
    ${wait ? `<p class="small req" style="margin:6px 0 0">Je wisselde net van clan: opnieuw wisselen kan over ${fmtDuration(c.switchAt - now)}.</p>` : ''}
    <p class="small muted" style="margin:6px 0 0">Je kan ook een bondgenoot aanvallen (verraad): tik zijn stad aan op de wereldkaart. De clan kan een verrader daarna ${CLAN.traitorMs / 86400000} dagen lang buitenzetten.</p></div>`;
  return html;
}

const RES_LBL = { win: 'Overwinning', lose: 'Nederlaag' };
const RES_SCOUT = { win: 'Geslaagd', lose: 'Mislukt' };

// een gedeeld rapport in de chat: tik = het rapport openen
function sharedCardHtml(m) {
  const r = m.rep;
  const lbl = r.res ? (r.kind === 'scout' ? RES_SCOUT : RES_LBL)[r.res] : '';
  const at = r.at ? new Date(r.at).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  return `${r.note ? `<br>${esc(r.note)}` : ''}<button class="rshare" data-action="openShared" data-id="${m.id}">
    <span class="ricon">${icon(RICON[r.kind] || 'scroll')}</span>
    <span class="grow"><b>${esc(r.title)}</b><small>Rapport${at ? ` · ${at}` : ''}</small></span>
    ${lbl ? `<span class="rres ${r.res}">${lbl}</span>` : ''}<span class="ropen">Bekijk</span></button>`;
}

export function chatMsgsHtml(msgs) {
  if (!msgs.length) return '<p class="empty">Nog geen berichten. Zeg hallo!</p>';
  return msgs.map((m) => (m.player_id === 0
    ? `<div class="msg sys"><time>${new Date(m.created_at).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })}</time> ${m.name !== 'Clan' ? `<b>${esc(m.name)}</b>: ` : ''}${esc(m.text)}</div>`
    : `<div class="msg${m.me ? ' me' : ''}${m.rep ? ' share' : ''}"><b>${esc(m.name)}</b><time>${new Date(m.created_at).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })}</time>${m.rep
      ? sharedCardHtml(m) : `<br>${esc(m.text)}`}</div>`)).join('');
}

// privé: de lijst met gesprekken en alle spelers om een nieuw gesprek te beginnen
export function dmListHtml(list) {
  const day = (t) => { const x = new Date(t); return new Date().toDateString() === x.toDateString() ? x.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }) : x.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' }); };
  const talked = new Set(list.convs.map((c) => c.with));
  const rest = list.players.filter((p) => !talked.has(p.id));
  return `${list.convs.length ? list.convs.map((c) => `<button class="dm-conv${c.unread ? ' unread' : ''}" data-action="dmOpen" data-id="${c.with}">
      <span class="grow"><b>${esc(c.name)}</b> ${clanPill(c.team ? { name: c.team, color: c.color } : null)}<br><span class="small muted">${c.me ? 'Jij: ' : ''}${esc(c.text)}</span></span>
      <span class="small muted">${day(c.at)}</span>${c.unread ? `<b class="bdg">${c.unread}</b>` : ''}</button>`).join('')
    : '<p class="empty">Nog geen privégesprekken. Onderhandel met een speler: kies hieronder met wie.</p>'}
    ${rest.length ? `<p class="small muted" style="margin:8px 0 2px">Nieuw gesprek met:</p><div class="dm-new">${rest.map((p) => `<button class="btn tiny" data-action="dmOpen" data-id="${p.id}"><i class="dot" style="background:${p.color || '#888'}"></i>${esc(p.name)}</button>`).join('')}</div>` : ''}`;
}

// privé: één gesprek
export function dmConvHtml(conv) {
  const w = conv.with;
  return `<div class="dm-head"><button class="btn tiny" data-action="dmBack">${icon('back')} Gesprekken</button>
    <span class="grow">met <b>${esc(w.name)}</b> ${clanPill(w.team ? { name: w.team, color: w.color } : null)}${w.ally ? ' <span class="small muted">bondgenoot</span>' : ''}</span></div>
    ${conv.messages.length ? chatMsgsHtml(conv.messages) : `<p class="empty">Nog geen berichten met ${esc(w.name)}. Alleen jullie twee lezen dit gesprek.</p>`}`;
}

// ---------- ranglijst ----------
export function leaderboardHtml(app, lb) {
  const d = app.data;
  const max = Math.max(1, ...lb.teams.map((t) => t.score));
  return `<h2>${icon('trophy')} Ranglijst</h2>
    <p><button class="btn" data-action="titles">${icon('medal')} Titels en erelijst</button></p>
    ${lb.season ? `<p><button class="btn primary" data-action="hillEnd">${icon('scroll')} Seizoensoverzicht</button></p>` : ''}
    ${lb.hill ? hillBoardHtml(app, lb.hill) : ''}
    <h3>Teams</h3>
    ${lb.teams.map((t, i) => `<div class="teambar"><b>${i + 1}.</b><div class="tb" title="${esc(t.name)} — ${t.members.map(esc).join(' & ')}"><i style="width:${(t.score / max) * 100}%;background:${t.color}"></i><span>${esc(t.name)} — ${t.members.map(esc).join(' & ')}</span></div><b>${fmt(t.score)}</b></div>`).join('')}
    <h3>Spelers</h3>
    <div class="lb-wrap"><table class="lb"><tr><th>#</th><th>Speler</th><th class="c-town">Burcht</th><th class="n">Opbouw</th><th class="n">Gevecht</th><th class="n">Totaal</th></tr>
    ${lb.players.map((p, i) => `<tr class="${p.name === d.me.name ? 'me' : ''}"><td>${i + 1}</td><td><span class="pill" style="background:${(lb.teams.find((t) => t.id === p.teamId) || {}).color || '#888'}">${esc(p.name)}</span>${titleTag(p.title)}${p.bot ? ` <span class="bot-tag">computer${p.botTier ? ` · ${p.botTier}` : ''}</span>` : ''}${p.lord ? ` <span class="vassal-mini" title="Vazal van ${esc(p.lord)}">${icon('crown')} vazal van ${esc(p.lord)}</span>` : ''}${p.vassals ? ` <span class="vassal-mini lord" title="${p.vassals} vazal(len): +${fmt(p.vassalPts)} punten">${icon('crown')} ${p.vassals}</span>` : ''}</td><td class="c-town">${esc(p.town)}</td><td class="n">${fmt(p.build + (p.vassalPts || 0))}</td><td class="n">${fmt(p.kills)}</td><td class="n">${fmt(p.score)}</td></tr>`).join('')}
    </table></div>
    <p class="small muted">Opbouwpunten komen uit gebouwen, onderzoek, dorpelingen, troepen, het Monument en de Kathedraal, plus ${Math.round(VASSAL.scoreShare * 100)}% van de punten van je vazallen. Gevechtspunten verdien je door vijanden en rovers te verslaan.</p>
    ${commandersHtml(lb.players, d.me.name)}`;
}

// ---------- wiki: alle gebouwen ----------
// Per gebouw: wat het doet en waarom je het bouwt (getallen komen uit rules.js, zodat ze kloppen met het spel).
const pctW = (x) => `${Math.round(x * 100)}%`;
function buildingWiki() {
  const B = BUILDINGS;
  const slotTxt = (t) => Object.entries(B[t].slots || {}).map(([r, n]) => `${n} ${{ food: 'boeren', wood: 'houthakkers', stone: 'steenhouwers', gold: 'goudzoekers' }[r]}`).join(', ');
  return {
    tc: `Het hart van je rijk en het enige gebouw dat je vanaf het begin hebt. Hier train je <b>dorpelingen</b>, die alle grondstoffen verzamelen.
      Het biedt zelf werk aan ${TC_SLOTS.food} boeren, ${TC_SLOTS.wood} houthakkers, ${TC_SLOTS.stone} steenhouwers en ${TC_SLOTS.gold} goudzoekers, plus ${TC_POP_PER_AGE} bevolking en ${fmt(TC_STORAGE_PER_AGE)} opslag per tijdperk.
      Een niveau hoger = een <b>nieuw tijdperk</b>: nieuwe gebouwen en troepen, hogere niveaus voor al je gebouwen, meer bouwgrond (tot en met het ${AGES[MAX_RING + 1].name}), +10% productie en vanaf het IJzer een bouwer extra.
      Vanaf het ${AGES[CASTLE_LEVEL].name} wordt het een <b>kasteel</b>, waar je de elite-eenheden van je volk traint. Wie het plein ervoor 30 seconden houdt in een belegering, verovert de stad.`,
    house: `${B.house.pop} bevolking per niveau (hooguit ${B.house.max} huizen). Elke dorpeling en elke soldaat telt mee voor je bevolking (ruiters en belegeringstuig meer dan één).
      Zit je bevolking vol, dan kan je niemand meer trainen: bouw er dan een huis bij of verbeter er een.`,
    farm: `Werk voor ${slotTxt('farm')} per niveau (hooguit ${B.farm.max}). Een boer haalt ${GATHER_RATE.food} voedsel per uur. Voedsel heb je nodig voor dorpelingen, troepen en elk nieuw tijdperk.
      Een werkplek levert pas iets op als er ook een dorpeling werkt: meer boerderijen dan boeren helpen niet.`,
    lumber: `Werk voor ${slotTxt('lumber')} per niveau (hooguit ${B.lumber.max}), elk ${GATHER_RATE.wood} hout per uur. Hout gebruik je voor bijna elk gebouw, muren en schutters.
      Extra hout vind je ook door bomen aan de rand van je bouwgrond te kappen (daar komt meteen bouwgrond bij).`,
    quarry: `Werk voor ${slotTxt('quarry')} per niveau (hooguit ${B.quarry.max}), elk ${GATHER_RATE.stone} steen per uur. Steen is nodig voor stenen muren (vanaf muurniveau 3), torens, de latere tijdperken en de grote gebouwen.`,
    goldmine: `Werk voor ${slotTxt('goldmine')} per niveau (hooguit ${B.goldmine.max}), elk ${GATHER_RATE.gold} goud per uur. Goud betaalt de betere troepen, onderzoek in de Academie en de latere tijdperken.`,
    storage: `${fmt(B.storage.storage)} opslag per niveau (hooguit ${B.storage.max}). Is je opslag vol, dan gaat wat je dorpelingen verzamelen verloren.
      Ze verbergt ook ${B.storage.protect} van elke grondstof per niveau voor plunderaars (bovenop de ${BASE_PROTECT} die altijd veilig is).`,
    barracks: `Train <b>voetvolk</b>: speerdragers (sterk tegen ruiters) en vanaf niveau 2 zwaardvechters. Elk niveau traint 15% sneller.
      Vanaf het ${AGES[UNITS.catcher.age].name} train je hier ook <b>spionnenvangers</b>: zij betrappen vijandelijke verkenners.
      Voetvolk is het enige dat in een belegering op een muur kan klimmen (na een bres) en de schutters daar aanvallen.`,
    wall: `Bepaalt hoe sterk je muur is (niveau 1-2 een houten palissade, vanaf 3 steen); de muurstukken en <b>poorten</b> (2 tegels breed) plaats je zelf, tegel per tegel, in één ring rond je stad. Verbeteren maakt alle muurstukken tegelijk sterker: je betaalt voor elk stuk dat er staat.
      Een helemaal gesloten ring verdedigt volledig, een open muur maar 30%. Je eigen troepen gaan enkel via een poort naar binnen en buiten.
      In een belegering staan je schutters en voetvolk <b>op de muur</b>: de aanvaller geraakt pas aan hen als hij een bres slaat of de poort ramt, en dan klimt enkel zijn voetvolk naar boven (geen ruiters, olifanten of rammen).`,
    range: `Train <b>boogschutters</b>: sterk in de verdediging. Op de muur zijn ze moeilijker te raken, maar ze schieten er minder hard en er is maar plaats voor een paar per muurtegel. Betere bogen en vuurpijlen onderzoek je in de Academie.`,
    stable: `Train <b>verkenners</b> (bespioneren andere steden en brengen een foto mee), <b>ruiters</b> en (vanaf niveau 2) <b>ridders</b>: snel en hard in de aanval, maar ze kunnen niet op een muur.`,
    smithy: `+5% aanval en verdediging per niveau voor al je troepen, en betere uitrusting die je ook ziet: leer en brons, dan ijzer en maliën (niveau 3), dan plaatharnas (niveau 5).`,
    market: `Ruil een overschot voor wat je mist: handelaars geven ${pctW(MARKET.rate)} (+${pctW(MARKET.ratePerLevel)} per niveau) van wat je dorpelingen er zelf in dezelfde tijd van zouden maken. Zelf verzamelen levert dus altijd meer op dan ruilen. Stuur ook <b>karavanen</b> met grondstoffen naar bondgenoten (tot ${fmt(MARKET.shipPerLevel)} per niveau per karavaan; met het onderzoek <b>Handel</b> in de Academie tot ${fmt(shipMax(1, { carts: 1, oxwagons: 1 }))} per niveau).`,
    tower: `Hooguit ${B.tower.max}. Schiet in een veldslag op de dichtstbijzijnde vijand (bereik ${dec(TOWER.range[1])} tot ${dec(TOWER.range[5])} tegels) en versterkt je verdediging in een automatische slag.
      Hogere niveaus doen meer schade en hebben meer levens. Een gesloopte toren verliest een niveau. Om een slag te winnen hoeft de aanvaller de torens niet te slopen: zijn de verdedigers verslagen, dan is de slag gewonnen.`,
    mill: `Werkt vanzelf (je maakt er niets): +${pctW(B.mill.boost.food)} voedsel per niveau.`,
    harbor: `Bouw het op een blauwe plek aan de vijver bij je dorp. Maak er vissersbootjes (één per niveau, hooguit ${FISH.boats[FISH.boats.length - 1]}) en geef dorpelingen de taak <b>Vissers</b> (${FISH.crew} per bootje):
      een visser vangt ${FISH.rate} voedsel per uur, een boer ${GATHER_RATE.food}. Elk niveau vist ${Math.round(FISH.levelBonus * 100)}% sneller.`,
    workshop: `Bouw <b>stormrammen</b> (slaan bressen in muren en poorten en beschadigen monumenten) en, na onderzoek in de Academie, <b>katapulten</b> die van ${dec(CATAPULT.range)} tegels ver op muren, poorten en torens schieten.`,
    academy: `Onderzoek in zeven soorten (voetvolk, schutters, ruiterij, stad, belegering, geloof, handel): geen ruwe kracht maar nieuwe vaardigheden, zoals ${Object.values(TECHS).slice(0, 6).map((T) => `<b>${T.name}</b>`).join(', ')} en meer, en grotere karavanen (<b>${TECHS.carts.name}</b>, <b>${TECHS.oxwagons.name}</b>).
      Elk onderzoek voor de strijd werkt in een live slag én in een automatische slag (daar als wat extra kracht). Elk niveau (in het IJzer, de Gilden en de Kroon) opent een nieuwe rij onderzoek.`,
    guild: `Werkt vanzelf (je maakt er niets): +${pctW(B.guild.boost.food)} van alle grondstoffen per niveau.`,
    lodge: `${B.lodge.builders === 1 ? 'Eén bouwer' : `${B.lodge.builders} bouwers`} extra (je bouwt één ding meer tegelijk) en elk niveau bouwt ${pctW(B.lodge.buildSpeed)} sneller.`,
    monument: `Een wereldwonder: ${fmt(B.monument.score)} punten per niveau, en de trouw van je volk herstelt per niveau ${dec(B.monument.loyalty)} per uur sneller. Duur, maar wint seizoenen. Rammen kunnen het beschadigen.`,
    court: `Train <b>edelmannen</b> (${B.court.nobles.map((n, i) => `${n} op niveau ${i + 1}`).join(', ')}). Stuur er één mee met een aanval (hij blijft achteraan): wint je leger, dan daalt de trouw van die stad en herstelt ze ${LOYALTY.unrestMs / 3600000} uur lang niet (onrust). Verder verlagen = een nieuwe aanval met een edelman. Bij 0 wordt ze je <b>vazal</b>.`,
    cathedral: `Train <b>priesters</b>: ze vechten amper, maar wie bij hen staat, houdt langer moed (in een automatische slag tot +${Math.round(PRIEST.auto * 100)}% kracht). Win je, dan verzorgt elke priester die overleeft ${pct1(PRIEST.heal[0])} van je gesneuvelden (niveau 2: ${pct1(PRIEST.heal[1])}, niveau 3: ${pct1(PRIEST.heal[2])}; hooguit ${PRIEST.healMax} priesters tellen).
      De trouw van je volk herstelt per niveau ${dec(B.cathedral.loyalty)} per uur sneller, en elk niveau levert ${fmt(B.cathedral.score)} punten op.`,
  };
}

function buildingWikiHtml() {
  const W = buildingWiki();
  const order = ['tc', ...BUILD_ORDER.filter((t) => t !== 'tower'), 'wall', 'tower'].filter((t, i, a) => BUILDINGS[t] && a.indexOf(t) === i);
  return `<div class="wiki-b">${order.map((t) => {
    const b = BUILDINGS[t];
    const meta = [`vanaf ${AGES[b.age].short}`, b.max > 1 ? `hooguit ${b.max}` : 'één per stad', `${b.maxLevel} niveaus`].join(' · ');
    return `<div class="wiki-item"><img src="${buildingThumb(t, Math.min(3, b.maxLevel))}" alt="" loading="lazy">
      <div><b>${esc(b.name)}</b> <span class="small muted">${meta}</span><p>${W[t] || esc(b.desc || '')}</p></div></div>`;
  }).join('')}</div>`;
}

// ---------- hulp ----------
export function helpHtml(w, peaceEnd, rounds) {
  const sr = seasonRules(w); // regels van dit seizoen
  const f = (t) => new Date(t).toLocaleString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const pt = peaceText(w.peaceMs);
  return `<div class="help"><h2>${icon('book')} Hoe speel je?</h2>
    <p class="small"><button class="btn small" data-action="news">${icon('news')} Nieuws: wat is er onlangs veranderd?</button>
    <button class="btn small" data-action="helpJump" data-to="wiki-gebouwen">${icon('castle')} Wiki: alle gebouwen</button>
    <button class="btn small" data-action="helpJump" data-to="help-heuvel">${icon('crown')} Koning van de Heuvel</button></p>
    ${filmHtml('seizoen-2-overzicht', { id: 'help-film' })}
    ${myCivHtml(sr)}
    ${w.peaceMs > 0 ? `<div class="timeline"><div class="tp">${icon('dove')} Vrede (${pt})<br><small>${f(peaceEnd - w.peaceMs)}</small></div><div class="tw">${icon('swords')} Oorlog<br><small>${f(peaceEnd)}</small></div></div>` : ''}
    ${sr.clans ? `<h3>Twee clans</h3>
    <p>Dit seizoen spelen <b>twee clans van ${w.teamSize || 4}</b> tegen elkaar. Wie inschrijft, komt willekeurig in een van beide (altijd in de kleinste), en
    alle steden liggen op een cirkel rond het midden: elke clan heeft haar eigen helft, zodat je bondgenoten dichtbij wonen. De clans liggen vast: van clan
    wisselen of een bondgenoot aanvallen kan niet.</p>` : ''}
    ${sr.drawCiv ? `<p>Je <b>volk</b> kies je niet zelf: het wordt geloot als je inschrijft. Elk van de ${CIV_IDS.length} volkeren komt één keer voor, dus geen twee spelers
    hebben hetzelfde, en je krijgt nooit het volk dat je vorig seizoen had.</p>` : ''}
    <p>Het seizoen heeft <b>geen vaste einddatum</b>: het loopt tot een clan <b>${HILL.relics} ${sr.relicScoreMs ? 'relikwiepunten' : 'relikwieën'}</b> heeft (zie Koning van de Heuvel).</p>
    <h3 id="help-titels">${icon('medal')} Je account en je titels</h3>
    <p>Je login blijft bestaan in elk nieuw seizoen. Je begint dan opnieuw met een lege stad, en je kiest opnieuw hoe je in het spel heet en hoe je stad heet.
    Wat je wel meeneemt, zijn je <b>titels</b>. Die verdien je met wat je doet (een aanval winnen zonder verlies, een vazal maken, alle onderzoek voltooien, maar ook een heel leger verliezen zonder iemand te raken) en als je
    bij de afsluiting van een seizoen ergens eerste staat. Elk volk heeft ook <b>vier eigen titels</b>, die niemand anders dat seizoen kan halen. Kies er één in het venster <b>Titels</b>: iedereen ziet ze achter je naam op de kaart.</p>
    <p><button class="btn small" data-action="titles">${icon('medal')} Bekijk alle titels</button></p>
    <h3>1. Bouw je economie</h3>
    <ul><li>Je <b>dorpelingen</b> verzamelen voedsel, hout, steen en goud — ook als je offline bent.</li>
    <li>Elke grondstof heeft <b>werkplekken</b>: bouw boerderijen, houthakkerskampen, steengroeves en goudmijnen.</li>
    <li>Bouw <b>huizen</b> voor meer bevolking en een <b>opslagplaats</b> zodat je niets verspilt.</li>
    <li>Breng je stadscentrum naar een nieuw <b>tijdperk</b> om nieuwe gebouwen en troepen te ontgrendelen.
    Tot en met het ${AGES[MAX_RING + 1].name} wordt je <b>bouwgrond</b> elk tijdperk groter (de stippellijn rond je stad).</li></ul>
    <h3>Volkeren</h3>
    <p>Elk rijk hoort bij een volk met een eigen bouwstijl. Zodra je stadscentrum een <b>kasteel</b> wordt (${AGES[CASTLE_LEVEL].name}),
    train je daar twee elite-eenheden die enkel jouw volk heeft:</p>
    <ul>${CIV_IDS.map((c) => `<li>${civEmblem(c, 15)} <b>${CIVS[c].name}</b>: ${CIVS[c].units.map((k) => `<b>${uName(k)}</b> (${UNITS[k].desc.charAt(0).toLowerCase()}${UNITS[k].desc.slice(1).replace(/\.$/, '')})`).join(' en ')}.</li>`).join('')}</ul>
    <p>Die eigenschappen werken in elke slag: automatisch én als je zelf bestuurt. Een <b>rood bolletje</b> bij een vaandel betekent:
    dat regiment is bang voor een olifant (minder verdediging, sneller op de vlucht). Bij taaie eenheden blijkt na de slag een deel
    van de gevallenen enkel gewond.</p>
    <h3 id="help-upgrade">${icon('star')} Elite-upgrade</h3>
    <p>In het ${AGES[ELITE_UP.age].name} kies je in de Academie (niveau ${ELITE_UP.academy}, met een smidse op niveau ${ELITE_UP.smithy}) <b>één van de vier</b> upgrades van je volk: voor elk van je twee elite-eenheden een
    aanvallende en een verdedigende. De keuze geldt voor de rest van het seizoen. Een upgrade werkt <b>enkel als jij de slag zelf bestuurt</b>, als aanvaller én als verdediger: in een automatische slag, of zolang de computer
    je troepen leidt, doet ze niets. Een <b>gouden ster</b> bij een vaandel betekent dat ze meevecht, ook bij je tegenstander. Verkenners zien welke upgrade een stad koos.</p>
    ${CIV_IDS.map((c) => `<details class="eu-help"><summary>${civEmblem(c, 15)} <b>${CIVS[c].name}</b>: ${upgradesOf(c).map((id) => UPGRADES[id].name).join(', ')}</summary><ul>${upgradesOf(c).map((id) => `<li><b>${UPGRADES[id].name}</b> (${unitLow(UPGRADES[id].unit)}, ${UPGRADES[id].kind === 'att' ? 'aanval' : 'verdediging'}): ${UPGRADES[id].desc}</li>`).join('')}</ul></details>`).join('')}
    <p><b>Oude rivalen:</b> elk volk is ${RIV}% sterker tegen één ander volk en ${RIV}% zwakker tegen nog een ander, naar wat er echt gebeurde. Dat telt voor het volk van de
    aanvaller tegen het volk van de stad (alle troepen, aanval én verdediging), automatisch én als je zelf bestuurt, ook in een open veldslag. Niet tegen rovers, barbaren of de heuvelstad.</p>
    <ul>${CIV_IDS.map((c) => `<li>${civEmblem(c, 15)} <b>${civName(c)}</b> tegen ${civEmblem(RIVALS[c].foe, 15)} <b>${civName(RIVALS[c].foe)}</b>. ${RIVALS[c].why}</li>`).join('')}</ul>
    <h3>Vijf tijdperken</h3>
    <ul>${AGES.slice(1).map((a, i) => `<li><b>${a.name}</b>${['', ': schietbaan, stal, smidse, markt, wachttorens, de <b>molen</b>, het <b>havenhuis</b> en de <b>belegwerkplaats</b> (stormrammen)', ': het kasteel, ridders, de <b>Academie</b> en (na onderzoek) de <b>katapult</b>', ': de <b>kathedraal</b> (priesters), het <b>gildehuis</b> en de <b>bouwloods</b>', ': het <b>Adelshof</b> (edelmannen) en het <b>monument</b>'][i] || ': je begint met huizen, werkplekken, een opslagplaats en een kazerne'}.</li>`).join('')}</ul>
    <p><b>Verplaatsen:</b> tik op een gebouw en kies <b>Verplaatsen</b>. Tik daarna op de nieuwe plek (of sleep het gebouw)
    en kies <b>Zet hier</b>; met een muis klik je gewoon op de nieuwe plek. Dat is gratis. Het stadscentrum blijft in het midden.</p>
    <p><b>Draaien:</b> tik op een gebouw en kies <b>Draaien</b> (een kwartslag, gratis), of draai het al bij het neerzetten of verplaatsen
    met de knop Draaien in de balk (op een pc ook met de toets <b>R</b>). Een pijltje toont waar de deur komt. De muur en het havenhuis draai je niet.</p>
    <p>Gebouwen verbeter je <b>één niveau per tijdperk</b> (niveau 4 vraagt het Tijdperk van de Gilden, niveau 5 de Kroon). Hoge niveaus zie je ook: vaandels, gouden pieken, aanbouwen.</p>
    <h3 id="wiki-gebouwen">${icon('castle')} Wiki: alle gebouwen</h3>
    <p class="small muted">Wat elk gebouw doet en waarom je het bouwt. Tik in je stad op een gebouw en kies Verbeteren: daar zie je precies wat het volgende niveau oplevert.</p>
    ${buildingWikiHtml()}
    <p><b>Academie</b>, alle onderzoeken: ${Object.values(TECHS).map((T) => `<b>${T.name}</b>`).join(', ')}. Je ziet het aan je troepen: grotere schilden, gouden pluimen, brandende pijlen, lange bogen, kleden en lansen. Elk onderzoek voor de strijd werkt in een live slag én in een automatische slag; in de Academie staat bij elk onderzoek wat het in beide doet.
    <b>Priesters</b> (kathedraal): wie bij een priester staat, verliest minder moed, slaat veel later op de vlucht en is niet bang voor olifanten.
    Win je een slag, als aanvaller of als verdediger, dan verzorgen ze gewonden: per priester die overleeft komt ${pct1(PRIEST.heal[0])} tot ${pct1(healPer(PRIEST.heal.length, { healing: 1 }))} van je gesneuvelden terug (betere kathedraal, onderzoek ${TECHS.healing.name}). Hooguit ${PRIEST.healMax} priesters tellen.
    Ze blijven vlak achter je troepen: win je een automatische slag, dan verlies je er maar een derde zoveel van als gemiddeld van je leger.</p>
    <h3>Edelmannen en vazallen</h3>
    ${chapterBtn('seizoen-2-overzicht', 'De edelman')}
    <p>In de Kroon train je in het <b>Adelshof</b> <b>edelmannen</b>: ${BUILDINGS.court.nobles.map((n, i) => `${n} op niveau ${i + 1}`).join(', ')}. Stuur er <b>één per aanval</b> mee op een speler.
    Een edelman <b>wacht buiten</b> tot de vijand verslagen is en vecht niet mee. Wint je leger, dan komt hij de stad in; verliest het, dan sneuvelt hij.
    Zo ook als je zelf aangevallen wordt: hou je stand, dan leven al je edelmannen thuis nog.
    Na een overwinning daalt de <b>trouw</b> van die stad: de <b>eerste</b> aanval met een edelman op een stad met volle trouw (100) zorgt voor veel onrust (−${LOYALTY.first}),
    elke volgende aanval doet −${nobleHit(1)} (−${nobleHit(BUILDINGS.court.maxLevel)} met een Adelshof op niveau ${BUILDINGS.court.maxLevel}). Meer edelmannen in hetzelfde leger helpen niet:
    om een trouwe stad te onderwerpen, heb je dus <b>${1 + Math.ceil((LOYALTY.max - LOYALTY.first) / nobleHit(BUILDINGS.court.maxLevel))} gewonnen aanvallen</b> met een edelman nodig (je edelman overleeft een overwinning en kan opnieuw mee).
    Na elke aanval die de trouw verlaagt, is er ${LOYALTY.unrestMs / 3600000} uur <b>onrust</b>: zolang herstelt de trouw niet (een nieuwe edelman begint de ${LOYALTY.unrestMs / 3600000} uur opnieuw).
    Daarna herstelt ze vanzelf met ${LOYALTY.regen} per uur, sneller met een <b>kathedraal</b> (+${dec(BUILDINGS.cathedral.loyalty)} per niveau) en een <b>monument</b> (+${dec(BUILDINGS.monument.loyalty)} per niveau).
    Zolang de trouw onder ${LOYALTY.max} staat, traint de stad haar <b>leger trager</b>: op ${TRAIN_SLOW} van de gewone snelheid, ook wat al in de wachtrij staat. Dorpelingen, bouwen en onderzoek gaan gewoon door.
    Wie de trouw op 0 brengt, maakt de stad zijn <b>vazal</b>, ook als andere spelers er eerder edelmannen op stuurden. Niemand verliest zijn stad, maar een vazal</p>
    <ul><li>stuurt om de ${VASSAL.tributeMs / 3600000} uur een karavaan met <b>schatting</b> (${Math.round(VASSAL.tribute * 100)}% van zijn productie);</li>
    <li>kan zijn heer en diens clanleden niet aanvallen (en de heer hem niet); een computerspeler helpt zijn heer ook met versterking;</li>
    <li>geeft zijn heer ${Math.round(VASSAL.scoreShare * 100)}% van zijn punten.</li></ul>
    <p>Een vazal is na <b>${VASSAL.ms / 86400000} dagen</b> vanzelf vrij, of eerder als een <b>clanlid van hem de heer verslaat</b> (een gewonnen aanval op de stad van de heer). Vrijkopen kan niet.
    Daarna is de stad ${LOYALTY.shieldMs / 3600000} uur beschermd. Je hebt hooguit ${VASSAL.maxPerLord} vazallen. Edelmannen werken tegen elke stad, hoe klein ook.
    Stuur je een edelman mee, dan zie je in het venster <b>Vertrekken</b> meteen of hij er iets kan doen en hoeveel trouw het kost. Een vazal doet niet mee om de heuvelstad.</p>
    ${w.quests ? `<h3 id="help-uitdagingen">${icon('medal')} Clanuitdagingen</h3>
    ${chapterBtn('seizoen-2-overzicht', 'De drie uitdagingen')}
    <p>Zes rondes, zes buffs voor je hele clan. Elke buff is maar één keer te winnen. Je vindt ze op het <b>buffbord</b> (knop <b>Buffs</b> in het menu) en op de wereldkaart.</p>${questRulesHtml(rounds)}` : ''}
    <h3 id="help-heuvel">${icon('crown')} Koning van de Heuvel en relikwieën</h3>
    ${chapterBtn('seizoen-2-overzicht', 'De heuvelstad')}
    <p>Op een willekeurige plek op de kaart verschijnt een volledig uitgebouwde <b>heuvelstad</b> (bovenaan zie je de aftelling). De <b>Wachters</b> verdedigen ze met
    een vol leger: <b>${unitsPop(HILL.garrison)} bevolking</b> aan soldaten (zoveel als een volle stad met een stadscentrum op niveau 5), achter een muur, torens en onderzoek op het hoogste niveau; wat sneuvelt, groeit heel traag terug.
    Werk samen met je clan: er komt hooguit om de <b>${HILL.attackGapMs / 60000} minuten</b> een aanval aan (de rest schuift op in de wachtrij), zodat je elke slag zelf kan spelen.
    Elke speler heeft hooguit <b>${HILL.maxAttacks} aanvallen tegelijk</b> onderweg naar de heuvelstad: zo houdt niemand de hele wachtrij bezet.</p>
    <ul><li>Wie het <b>laatste leger</b> in de stad verslaat, wordt <b>koning</b>. Zijn overlevenden blijven als garnizoen; clanleden sturen <b>versterking</b>, en de koning bestuurt alles in een live slag. Je kan je troepen altijd terughalen: allemaal of enkel de soorten en aantallen die je kiest.</li>
    <li>Troepen in de heuvelstad zijn weg uit je eigen stad: verdeel je leger slim.</li>
    <li>Elke clan spaart tijd zolang ze de stad houdt (ook in stukken). <b>${HILL.holdMs / 3600000} uur</b> in één ronde = een <b>relikwie</b>. Dan verdwijnt de heuvelstad.</li>
    <li>${sr.firstOnMonument ? `De <b>eerste heuvelstad</b> verschijnt <b>${HILL.afterMonumentMs / 3600000} uur nadat</b> een speler het <b>eerste monument</b> van de wereld heeft gebouwd (computerspelers tellen niet). Vanaf dan ziet iedereen de aftelling. Het blijft een race naar het monument, want enkel wie er een heeft, kan een relikwie bewaren. ` : ''}Een <b>nieuwe heuvelstad</b> verschijnt <b>${HILL.afterRelicMs / 3600000} uur nadat de relikwie</b> van de vorige in het monument van haar eigenaar aankomt
      (gaat ze verloren: ${HILL.afterRelicMs / 3600000} uur na het einde van die ronde), ${sr.clans ? 'eender waar op de kaart, maar om beurten in de helft van elke clan.' : 'eender waar op de kaart, maar telkens in de andere helft (links of rechts) dan de vorige.'}${sr.hiddenRelics ? ' Zolang de relikwie onderweg is, ziet niemand wanneer: de aftelling verschijnt pas als ze aangekomen is.' : ''}</li>
    <li>De relikwie gaat in het <b>monument</b> van de koning. Heeft hij er geen, dan kiest hij een clanlid met een monument; heeft niemand er een, dan gaat ze verloren.</li>
    ${sr.relicScoreMs ? `<li>Ligt een relikwie daarna <b>${hrsTxt(sr.relicScoreMs)} onafgebroken</b> in een stad van dezelfde clan, dan wordt ze een <b>vast punt</b>: ze verdwijnt uit het spel en
      dat punt raakt de clan nooit meer kwijt. Verdedig die stad dus samen! Wordt de relikwie in die tijd gestolen, dan begint de klok van ${hrsTxt(sr.relicScoreMs)} opnieuw, bij de dief.
      Een aanval die op tijd aankomt, telt nog mee, ook als de slag wat later gedaan is. Zelf een relikwie verplaatsen kan niet.</li>
    <li>${sr.hiddenRelics ? `<b>Relikwieën zijn verborgen.</b> Enkel je eigen clan ziet op de kaart waar haar relikwieën liggen. Val je een stad aan (ook als je verliest) of lukt een verkenning,
      dan zie je of er een relikwie ligt, en vanaf dan ziet je hele clan daar een glinstering met een vraagteken, tot je die stad opnieuw aanvalt of verkent of tot de relikwie een punt werd.
      Bij een diefstal hoort iedereen welke clan ze stal, maar niet bij wie of waarheen.` : 'Iedereen ziet op de kaart <b>wie</b> een relikwie heeft (een gouden glinstering), niet hoeveel.'}</li>`
    : sr.hiddenRelics ? `<li><b>Relikwieën zijn verborgen.</b> Enkel je eigen clan ziet op de kaart waar haar relikwieën liggen. Val je een stad aan (ook als je verliest) of lukt een verkenning,
      dan zie je of er een relikwie ligt, en vanaf dan ziet je hele clan daar een glinstering met een vraagteken. Wordt de relikwie intussen verplaatst, dan blijf je ze
      daar zien tot je die stad opnieuw aanvalt of verkent. Zo kan je elkaar om de tuin leiden. De ranglijst toont wel hoeveel relikwieën elke clan heeft.</li>
    <li>Verplaatsen kan naar een clanlid met een monument: iedereen hoort <b>${hrsTxt(sr.relicPrepMs)} vooraf</b> dat er een relikwie verplaatst wordt, maar niet wie of waarheen
      ${sr.relicCancel ? '(annuleren hoort niemand)' : '(afblazen kan dan niet meer)'}. Een relikwie die in een monument aankomt (verdiend, verplaatst of gestolen), blijft daar eerst
      <b>${hrsTxt(sr.relicStayMs)}</b> voor ze opnieuw verplaatst kan worden. Bij een diefstal hoort iedereen welke clan ze stal, maar niet bij wie of waarheen.
      Wie een relikwie heeft, wisselt niet van clan.</li>`
    : `<li>Iedereen ziet op de kaart <b>wie</b> een relikwie heeft (een gouden glinstering), niet hoeveel. Verplaatsen kan naar een clanlid met een monument: dat wordt
      ${hrsTxt(sr.relicPrepMs)} vooraf aan iedereen aangekondigd${sr.relicCancel ? '' : ' (afblazen kan dan niet meer)'}. Een relikwie die in een monument aankomt (verdiend, verplaatst of gestolen), blijft daar eerst
      <b>${hrsTxt(sr.relicStayMs)}</b> voor ze opnieuw verplaatst kan worden. Wie een relikwie heeft, wisselt niet van clan.</li>`}
    <li>Win je een <b>aanval</b> op een stad en heb je zelf een monument, dan neem je al haar relikwieën mee, ook als er nog gewonde verdedigers overblijven.</li>
    <li>Een vazal kan de heuvelstad niet aanvallen of versterken. Wordt de koning vazal, dan trekt alles weg en staat de stad leeg: wie er eerst aankomt, wordt koning zonder slag.</li>
    <li>Er blijven heuvelsteden (en dus relikwieën) komen tot een clan ${sr.relicScoreMs ? `<b>${HILL.relics} vaste punten</b> heeft` : `er <b>${HILL.relics}</b> in haar monumenten heeft`}: die clan wint het spel. De stand zie je in de <b>Ranglijst</b>.</li>
    <li>Is het spel gedaan, dan volgt een <b>seizoensoverzicht</b>: wie speelde het meest, deed de meeste aanvallen, kreeg er de meeste binnen, verloor en versloeg het grootste leger, stal en verloor de meeste buit, … Tot dan blijven die cijfers geheim.</li></ul>
    <h3>Gevechten</h3>
    <p>Elke eenheid heeft <b>levenspunten</b> (${icon('heart')}): een dorpeling ${UNITS.villager.hp}, een speerdrager ${UNITS.spear.hp},
    een ridder ${UNITS.knight.hp}, een oorlogsolifant ${UNITS.elephant.hp}. In je eigen gebied zie je elk gevecht gebeuren: de mannetjes
    slaan om de beurt toe, verliezen bij elke klap levens (de balk boven hun hoofd) en vallen als die leeg is.
    Barbaren vallen <b>meteen aan</b> wie hun dorp nadert, ook dorpelingen. Gewonde eenheden genezen zodra ze terug thuis zijn.</p>
    <p><b>Schieten en wegstappen.</b> In je eigen gebied loopt, mikt en slaat iedereen apart. Met schutters kan je een vijand dus voor blijven:</p>
    <ul><li>Tik op het dier of het kamp: je schutters komen binnen bereik (de stippellijn) en schieten.</li>
    <li>Na elk schot herladen ze. De <b>ring onder hun voeten</b> loopt dan vol. Tik intussen <b>op de grond</b>: ze stappen weg, met de vijand achter zich aan.</li>
    <li>Is de ring vol, tik dan weer op de vijand (of laat ze gewoon staan: wie dichtbij komt, krijgt vanzelf een pijl). Haalt een klap je net niet, dan zie je <b>Mis!</b></li>
    <li>Loop je weg terwijl ze nog mikken, dan gaat dat schot niet door.</li>
    <li>Wie van dichtbij vecht, kan ook weglopen, maar moet binnen het bereik van de vijand komen om te slaan. Die klap ontwijk je dus niet.</li>
    <li>Is er iemand zwaar gewond? Tik op die ene soldaat en daarna op de grond: enkel hij stapt weg.</li>
    <li>De vijand <b>houdt zijn wonden</b>. Trek je je terug, dan heb je <b>${Math.round(SKIRMISH.healMs / 60000)} minuten</b> om terug te komen. Pas als er zo lang niemand hem raakt, is hij weer gezond. Barbaren die sneuvelden, komen niet terug.</li></ul>
    <p>Zodra je het barbarenkamp ontdekt hebt, staat erboven hoeveel barbaren er wonen: een handvol, iets meer in een later tijdperk.
    Ongeveer evenveel soldaten volstaan om het te verwoesten. Stuur je leger liefst samen: wie alleen aankomt, vecht alleen.
    Wacht niet te lang: <b>het kamp groeit elke dag</b> dat je het met rust laat (tot drie keer zo sterk), en hoe groter het wordt,
    hoe groter en vaker de overvallen op je dorp. Een groot kamp verwoesten levert wel meer buit op.</p>
    <p><b>Oefenen:</b> op de wereldkaart start je een <b>oefenslag</b> van 30 tegen 30 tegen de computer. Met een clanlid speel je een
    <b>vriendschappelijke slag</b> (Team-venster, bij zijn naam): jullie echte legers, in de echte stad van wie verdedigt, zonder gevolgen.
    Wie uitdaagt, bestuurt zelf; wie aanvaardt, kiest zelf besturen of de computer. De slag wacht tot jullie er allebei zijn
    (wie uitdaagde, krijgt een melding; na ${Math.round(FRIENDLY.waitMs / 60000)} minuten of met <b>Niet wachten</b> leidt de computer zijn troepen, overnemen kan nog).
    Op het eindscherm zie je ook wat de automatische berekening had gezegd.</p>
    <h3>Overvallen op je dorp</h3>
    <p>Komen de barbaren je dorp overvallen, dan krijg je een melding (ook op je gsm, bij 'aanval op je stad'). Je hebt dan
    <b>${Math.round(WILD.raid.warnMs / 60000)} minuten</b> om te kiezen: <b>zelf verdedigen</b> (een veldslag in je eigen stad, met je
    soldaten die thuis zijn) of het gevecht <b>automatisch</b> laten verlopen. Kies je niets, dan gaat het automatisch. Winnen de
    barbaren, dan stelen ze grondstoffen (tot wat je opslagplaats beschermt).</p>
    <h3>Je eigen gebied verkennen</h3>
    <p>Rond je stad ligt een stuk wildernis dat enkel van jou is, verborgen in de mist. Kies troepen en tik daarna op de grond:
    ze lopen er meteen naartoe en de mist verdwijnt waar ze komen. Tik op het stadscentrum of op <b>Naar huis</b> om ze terug te roepen.</p>
    <ul><li><b>1 klik</b>: één troep (ook één uit een groep in het veld).</li>
    <li><b>Dubbelklik</b>: alle troepen van die soort, thuis en in het veld.</li>
    <li><b>Ingedrukt houden</b>: je hele leger, om samen te verplaatsen. Thuis vertrekken ze samen, aan het tempo van de traagste.</li>
    <li>Je kan hooguit <b>${FIELD.maxGroups} groepen</b> tegelijk op pad hebben. Zit je daaraan en is er plaats nodig, dan gaan groepen die naast elkaar staan vanzelf samen verder als één groep.</li></ul>
    <ul><li><b>Bomen kappen</b>: stuur een dorpeling naar een boom aan de rand van je bouwgrond. Gekapte grond wordt bouwgrond en levert hout op.</li>
    <li><b>Bronnen</b>: in de wildernis liggen goudaders, rotswanden, oude eikenbossen en bessenstruiken. Stuur er dorpelingen heen om ze leeg te halen: daar verzamelen ze ${FIELD.gatherEff} keer zo snel als in de stad, tot de bron op is.
      Een <b>goudader</b> of <b>rotswand</b> die leeg is, blijft leeg. <b>Bessenstruiken</b> (na ${regrowText('food', w.speed)}) en een <b>eikenbos</b> (na ${regrowText('wood', w.speed)}) groeien vanzelf terug zodra ze helemaal leeg zijn.
      Boven elke ontdekte bron staat hoeveel er nog in zit (en hoe lang het nog duurt als er iemand werkt); onder <b>Op pad in je gebied</b> staan ze allemaal op een rij.</li>
    <li><b>Wilde dieren</b>: elk volk heeft een eigen dier in zijn gebied (${CIV_IDS.map((c) => `${civName(c)}: ${beastOf(c).name.toLowerCase()}`).join(', ')}). Kies een paar soldaten (twee à drie speerdragers volstaan) en tik op het dier om het te doden. Tik daarna nog eens op het gedode dier om het te slachten, met dezelfde soldaten of met een dorpeling: +${WILD.boar.loot.food} voedsel. Na een tijd komt er een nieuw dier.</li>
    <li><b>Barbarenkamp</b>: ergens in je gebied woont een bende barbaren die af en toe je stad overvalt en grondstoffen steelt.
    Vind hun kamp en val het aan met een paar soldaten (ongeveer evenveel als er barbaren zijn): dat levert buit op en de overvallen stoppen een tijd.
    Hoe langer je wacht, hoe sterker het kamp en hoe vaker ze komen. Muren en torens helpen ook tegen overvallen.</li></ul>
    <h3>Vondsten</h3>
    <p>Af en toe duikt er rond je stad iets op: een <b>verdwaald schaap</b>, een <b>eik vol brandhout</b>, <b>losse rotsblokken</b> of een <b>goudader</b>
    (ze gloeien en hebben een icoontje). Klik op een dorpeling en daarna op de vondst — of tik gewoon op de vondst. De dorpeling legt even zijn werk neer,
    haalt de buit op en gaat daarna terug aan zijn vorige taak. Vondsten blijven liggen tot je ze ophaalt (maximaal 4 tegelijk).</p>
    ${w.peaceMs > 0 ? `<h3>2. Vrede (je eerste ${pt})</h3>
    <p>De eerste ${pt} nadat je begint, kan niemand je aanvallen en kan jij zelf geen spelers aanvallen. Gebruik die tijd om je economie op te bouwen,
    een muur te zetten en troepen te trainen.` : `<h3>2. Geen vrede</h3>
    <p>In deze wereld is er <b>geen vrede</b>: je mag meteen vijandelijke steden aanvallen, en zij jou. Zorg dus snel voor een muur en soldaten.`}
    <b>Roverskampen</b> mag je ${w.peaceMs > 0 ? 'ook tijdens je vrede' : 'ook'} aanvallen: dat levert buit en punten op. Kampen dicht bij het midden zijn sterker. Hoe langer niemand een kamp verslaat, hoe groter en vooral hoe rijker het wordt (na een week tot ×${dec(CAMP.growMax)} troepen en ×${CAMP.lootMax} buit). Wie wint, neemt de hele schat mee; het kamp verdwijnt en elders duiken nieuwe rovers op. Verlies je, dan zijn de rovers die je versloeg toch weg: het kamp heeft ${CAMP.healHours} speluren nodig om weer aan te vullen. Zwakke kampen verschijnen bij de zwakste steden.</p>
    <h3>3. Oorlog</h3>
    <p>${w.peaceMs > 0 ? 'Na je vrede mag je' : 'Je mag'} vijandelijke steden aanvallen en plunderen, en zij jou (niet tijdens de avondklok).${w.peaceMs > 0 ? ` Wie later begint, krijgt ook ${pt} vrede:
    zo'n stad toont op de kaart hoelang nog.` : ''} Stuur eerst <b>verkenners</b>. Rammen beschadigen muren en monumenten. Een opslagplaats verbergt een deel van je grondstoffen.</p>
    <h3 id="help-spy">${icon('eye')} Verkennen en spionnenvangers</h3>
    <p>Met <b>Verkennen</b> stuur je enkel verkenners, zoveel je wil. De verdediger krijgt geen melding, ziet ze niet op de kaart en kan ze niet tegemoet gaan. Of het lukt, beslissen de
    <b>spionnenvangers</b> die hij thuis heeft (kazerne, vanaf het ${AGES[UNITS.catcher.age].name}): verkenner en vanger gooien elk een dobbelsteen, de hoogste wint en <b>bij gelijk wint de vanger</b>. Wie verliest, is dood; wie wint,
    neemt de volgende. Dat gaat door tot een kant op is.</p>
    <ul><li><b>Gelukt</b>: je krijgt een rapport van het leger en de voorraad, en een <b>foto</b> van de stad. Zonder vangers lukt het altijd.</li>
    <li><b>Mislukt</b>: geen enkele verkenner keert terug, en de verdediger hoort wie ze stuurde.</li>
    <li>Werd je zelf bespioneerd, dan merk je dat enkel aan je vangers: die werden dan dood gevonden. Wie het was, weet je niet.</li>
    <li>Verkenners en spionnenvangers vechten nooit mee in een slag en sneuvelen er ook niet. Vangers blijven altijd thuis.</li></ul>
    <p>Bij elk volk heten ze anders: ${CIV_IDS.map((c) => `<b>${CATCHERS[c].name}</b> (${civName(c)})`).join(', ')}. Je herkent ze aan hun lantaarn.</p>
    <div class="actions"><button class="btn" data-action="guide" data-id="spy">${icon('eye')} Bekijk de uitleg met beelden</button></div>
    <p>${icon('moon')} <b>Avondklok:</b> van zondag- tot en met donderdagavond kunnen spelers elkaar niet aanvallen tussen <b>${hourText(CURFEW.from)} en ${hourText(CURFEW.to)}</b> de volgende ochtend
    (Belgische tijd). Dat geldt ook voor de heuvelstad zolang er een speler koning is. <b>Roverskampen</b> kan je dag en nacht aanvallen, net als de Wachters in de heuvelstad: daar verdedigt de computer.
    Op vrijdag- en zaterdagavond is er geen avondklok. Een leger dat al onderweg is, komt gewoon aan.
    Verkennen, troepen en grondstoffen sturen, een vijandelijk leger tegemoet gaan en terugroepen kan altijd.</p>
    <p><b>Wie valt wie aan?</b> Op de wereldkaart heeft elke speler die onderweg is zijn eigen kleur: vijanden rood, oranje, roze of paars, clanleden blauw of groen, jijzelf goud.
    Lopen legers over dezelfde weg, dan liggen hun lijnen naast elkaar, en een bordje zegt wie naar wie trekt. Tik op een stad, een leger of een lijn: de andere lijnen vervagen.
    Trekt een aanvaller zich terug, dan krijg je een melding en een rapport.</p>
    <p><b>Aanvallen loont</b>: je troepen dragen meer buit naarmate je tijdperk stijgt (×${String(WAR.carry[1]).replace('.', ',')} in de Vuursteen tot ×${String(WAR.carry[MAX_AGE]).replace('.', ',')} in de Kroon: karren en lastdieren).
    Wie de slag wint, raapt de wapens en uitrusting van de gesneuvelde vijanden op: <b>krijgsbuit</b> = ${Math.round(WAR.bounty * 100)}% van hun waarde, bovenop de gewone buit.
    Ook een verdediger die standhoudt, krijgt die krijgsbuit. Verslagen vijanden en geplunderde grondstoffen leveren gevechtspunten op.</p>
    <h3>4. Bondgenoten</h3>
    <p>Je wordt automatisch aan een bondgenoot gekoppeld. Stuur elkaar <b>versterking</b> (die verdedigt mee) en <b>karavanen</b> met grondstoffen via de markt. Overleg in de clanchat!
    Je versterking haal je terug met <b>Terugroepen</b> (tabblad Mijn leger of het stadsoverzicht): kies zelf welke troepen naar huis gaan, alles of een deel. De rest blijft.
    Versterking van anderen in je stad (en wie onderweg is naar je stad) zie je ook in het tabblad Mijn leger; met <b>Terugsturen</b> stuur je ze naar huis, alles of een deel.</p>
    <p><b>Op bezoek</b>: met <b>Bezoeken</b> (venster Team) of <b>Dorp bezoeken</b> (tik op zijn stad op de wereldkaart) wandel je door het dorp van een clanlid: zijn gebouwen, muren, volk en leger thuis,
    en waar zijn bouwers mee bezig zijn. Je kan enkel kijken. Dorpen van een andere clan kan je niet bezoeken.</p>
    ${sr.clans ? '<p>De clans liggen vast dit seizoen: niemand wisselt van clan, en je bondgenoten kan je niet aanvallen.</p>' : `<ul><li><b>Van clan wisselen</b> (Team-venster): vraag om bij een andere clan te komen, of nodig spelers uit in de jouwe (hooguit ${CLAN.maxMembers} leden).
    Aanvaard je een uitnodiging, dan wissel je meteen. Je kan je clan ook <b>verlaten</b>: dan sticht je je eigen clan. Na een wissel wacht je ${CLAN.switchMs / 3600000} uur voor de volgende.
    Troepen bij je oude bondgenoten komen dan naar huis.</li>
    <li><b>Privéberichten</b>: stuur iedere speler een bericht om te onderhandelen (tabblad Privé in de chat, of 'Bericht' bij zijn stad).</li>
    <li><b>Verraad</b>: je kan een bondgenoot aanvallen terwijl hij nog in je clan zit. Hij en je clan zien je leger aankomen, en de clan kan je daarna ${CLAN.traitorMs / 86400000} dagen lang uit de clan zetten.</li></ul>`}
    <h3>Veldslagen: zelf besturen of automatisch</h3>
    ${chapterBtn('seizoen-2-overzicht', 'Zelf of automatisch')}
    <p>Val je een andere speler aan, dan kies je al <b>bij het vertrek</b>: <b>zelf besturen</b> of <b>automatisch</b>. <b>${CHOICE_MIN} minuten voor de aankomst</b> krijgen aanvaller en verdediger
    een melding en een aftelling in het spel: tot dan kies je nog, of verander je je keuze. <b>Komt het leger aan, dan begint de slag meteen.</b> Er wordt op niemand gewacht:
    ben je er dan niet, of koos je niets, dan vecht je leger automatisch.
    Bestuurt één van beiden zelf, dan wordt de slag live uitgevochten; wie niet zelf bestuurt, laat de computer zijn troepen leiden. Kiest niemand om zelf te besturen, dan rekent het spel de slag automatisch uit.</p>
    <p><b>Waarom zelf besturen?</b> ${WHY} Soms win je zelfs een slag die je op papier verliest, en ook wie verliest, redt vaak een deel van zijn leger (automatisch sneuvelt de verliezer helemaal).
    Na elke live slag zie je in de uitslag en in het rapport wat de automatische berekening ervan gemaakt had. Let op als <b>verdediger</b>: tegen een aanvaller die zelf bestuurt, is een stad die op papier sterk genoeg is niet zeker veilig. Sta er dus zelf.</p>
    <p><b>Een stad vecht terug</b>: in een slag die je zelf bestuurt, vecht wie een stad verdedigt <b>${Math.round((FB.home - 1) * 100)}% sterker</b>. Zijn soldaten slaan harder, krijgen minder schade en slaan minder snel op de vlucht.
    En hoe minder soldaten een kant overheeft, hoe <b>feller</b> de rest vecht. Dat geldt voor aanvaller en verdediger: winnen kost dus altijd troepen, en met een veel te klein leger neem je zelden een stad in.
    Dit geldt niet in het open veld en tegen roverskampen.</p>
    <p><b>Eerst eens proberen?</b> In het rapport van een automatische slag staat <b>Speel deze slag zelf</b>: dezelfde legers en dezelfde stad, tegen de computer en zonder gevolgen (tot 24 uur erna). Of speel een <b>oefenslag</b> op de wereldkaart.</p>
    <p>Je vecht met <b>regimenten</b>, zoals in Rome: Total War: elk kaartje onderaan en elk vaandel boven het slagveld is één eenheid die samen loopt en samen vecht.</p>
    <ul><li><b>Kiezen</b> gaat zoals in je stad: <b>1 tik</b> op een soldaat = enkel die troep (geef je hem een bevel, dan gaat hij apart als eigen regiment),
    <b>2 keer tikken</b> = alle troepen van die soort, <b>ingedrukt houden</b> = je hele leger. Een kaartje onderaan of een vaandel kiest een heel regiment.
    <b>Klaar</b> laat je gekozen troepen staan waar ze staan en wist de keuze. Met Shift of Ctrl voeg je er een toe. Op een gsm veeg je om rond te kijken.</li>
    <li><b>Bevelen</b>: tik (of klik rechts) op de <b>grond</b> om er in formatie heen te lopen, op een <b>vijand</b> om dat regiment aan te vallen, op een <b>muur of poort</b> om een bres te slaan.
    Meerdere regimenten stellen zich op in slagorde: voetvolk vooraan, schutters erachter, ruiters op de flanken.
    Ze <b>voeren je bevel uit tot het klaar is</b>: wie je op een vijand afstuurt, valt enkel die aan, en wie je ergens heen stuurt,
    loopt door. Onderweg laten ze zich niet ophouden door andere vijanden (ook niet als die hen aanvallen). Is het bevel klaar
    (aangekomen of het doelwit verslagen), dan vechten ze weer tegen wie in de buurt komt.
    <b>Stormloop</b> = op de dichtstbijzijnde vijand af, <b>Halt</b> = blijven staan en in formatie gaan (en vechten tegen wie dichtbij komt).</li>
    <li><b>Lijn trekken</b>: sleep met de rechtermuisknop (op een gsm: knop <b>Lijn</b>, dan met je vinger). Daar komen ze te staan, zo breed als de lijn, met het front naar de vijand.
    De groene stippen tonen waar elke soldaat komt te staan.</li>
    <li><b>Formaties</b> (knoppen onderaan, of de toetsen 1 tot 6): <b>Linie</b> (breed, veel soldaten tegelijk in het gevecht), <b>Blok</b> (minder schade, moeilijk te flankeren, iets trager),
    <b>Wig</b> (harde stormloop, vooral voor ruiters), <b>Los</b> (veel minder last van pijlen en torens), <b>Kring</b> (niet te flankeren, sterk tegen ruiters, traag)
    en <b>Schilddak</b> (enkel voor wie te voet gaat met een schild: speerdragers, zwaardvechters, hoplieten, leeuwenwacht, onsterfelijken en peltasten.
    De schilden gaan omhoog: een kwart van de schade van pijlen, stenen en torens, maar traag en zwakker in een gevecht. Zo geraak je tot aan de muur.)</li>
    <li><b>Flanken en stormlopen</b>: wie een regiment van opzij of in de rug aanvalt, doet meer schade en breekt zijn moed. De eerste klap na een aanloop is extra hard.</li>
    <li><b>Moed</b>: het gouden balkje onder je vaandel. Een regiment dat zwaar verliest of omsingeld wordt, <b>slaat op de vlucht</b> (witte vlag) en luistert even niet;
    na wat rust hergroepeert het. Slaat een heel leger op de vlucht, dan is de slag verloren.</li>
    <li>Tactieken: stuur speerdragers op ruiters, laat schutters achter je voetvolk, val met ruiters in de flank, sloop torens met rammen of stenenwerpers, zoek een gat in de muur.
    Een <b>katapult</b> schiet van ${dec(CATAPULT.range)} tegels ver op muren, poorten en torens: verder dan de schutters op de muur en de torens reiken. Hij houdt zelf afstand.
    Als verdediger hou je hem enkel tegen met een <b>uitval</b>: stuur ruiters of voetvolk door je poort op hem af.
    Als aanvaller kan je je op elk moment <b>terugtrekken</b>; na 10 minuten trekt je leger zich vanzelf terug.</li>
    <li><b>Wachttorens</b> (vanaf het Tijdperk van het Brons) schieten op de dichtstbijzijnde vijand. Hogere niveaus doen meer schade en hebben meer levens. Een gesloopte toren verliest een niveau.</li>
    <li><b>Muren</b> houden aanvallers tegen tot ze een bres slaan; verdedigers kunnen er net overheen vechten. Schutters en voetvolk van de verdediger staan <b>op de muur</b>:
    zolang de muur heel is, geraakt het voetvolk van de aanvaller niet aan hen (schutters schieten wel, maar de muur geeft dekking). Is er een bres of een kapotte poort,
    dan klimt het voetvolk van de aanvaller via de binnenkant op de muur als je die verdedigers aanvalt. Enkel wie op twee benen loopt, kan dat: ruiters, ridders,
    kamelen, strijdwagens, olifanten, schutters te paard en belegeringstuig blijven beneden.
    Schutters op de muur schieten even ver als op de grond en doen er minder schade; er is plaats voor ${FB.wallCap} soldaten per muurstuk, de rest staat erachter.</li>
    <li><b>Onder vuur</b> (als je zelf bestuurt): worden je soldaten ${FB.fireMs / 1000} seconden beschoten terwijl ze stilstaan en zelf niemand raken, dan vallen ze de schutter aan
    als ze erbij kunnen. Anders slaat je voetvolk een bres in de dichtste muur of poort (en stormt daarna door), of wijken ze tot buiten bereik.</li>
    <li><b>Rammen en katapulten</b> zijn elk een eigen regiment: stuur ze los van elkaar naar verschillende muurstukken.</li>
    <li><b>Winnen</b>: zodra alle verdedigers verslagen zijn (of op de vlucht slaan), is de slag gewonnen. Torens of gebouwen slopen hoeft niet.
    Heeft de verdediger geen leger, dan moet je tot op het plein voor het stadscentrum geraken. Het plein ${FB.capMs / 1000} seconden houden wint ook.</li></ul>
    <h3>Gevechten</h3>
    <p>Speerdragers zijn sterk tegen ruiters, boogschutters verdedigen goed tegen voetvolk. Muren, torens en de smidse versterken je verdediging. De sterkste kant wint; de winnaar verliest minder naarmate zijn overmacht groter is.</p>
    <p>In een <b>automatische</b> slag weegt het spel soort tegen soort. Elke aanvaller telt met zijn aanval, elke verdediger met zijn verdediging tegen net dat soort vijand:
    200 speerdragers zijn ${fmt(200 * UNITS.spear.def.cav)} waard tegen ridders, maar ${fmt(200 * UNITS.spear.def.inf)} tegen zwaardvechters. In een gemengd leger levert elke soort haar deel.
    Vallen speerdragers zelf ruiters aan, dan telt hun aanval ${Math.round(UNITS.spear.antiCav * 100)}% zwaarder. Een bonus (zoals de strijdwagen tegen schutters) telt enkel tegen wie hij geldt, niet tegen torens en muren. Stormrammen tellen enkel tegen muren en torens, niet tegen soldaten: elke ram heft één muurniveau op, en wat daarna over is, schakelt torens uit (één torenniveau per ram, hooguit ${Math.round(COMBAT.towerMaxCut * 100)}% van de torens; een katapult telt als 2 rammen).
    Olifanten maken vijandelijke soldaten en ruiters bang (tot ${Math.round(UNITS.elephant.fear * 100)}% zwakker), ook als de olifanten verdedigen; torens en muren nooit. Er is geen toeval.</p>
    <p>Ook bij de <b>verliezen</b> van de winnaar telt wie zwak staat tegen wie: vallen ridders en zwaardvechters samen boogschutters aan, dan sneuvelen er vooral zwaardvechters.
    De verliezen samen blijven even groot, maar de soort die het zwakst staat tegen deze vijand, verliest het grootste deel.</p>
    <h3>Open veldslag</h3>
    <p>Komt er een aanval op je stad af, tik dan het leger aan op de <b>wereldkaart</b> (of kies <b>Tegemoet gaan</b> bij de aanval) en stuur
    troepen van thuis het leger tegemoet. Ze ontmoeten het onderweg voor een slag in open veld, zonder muren of torens (zelf besturen of
    automatisch). Win je, dan keert het vijandelijke leger terug en blijft je voorraad gespaard. Verlies je, dan kan de vijand met wat
    overblijft verder naar je stad, waar je muren, torens en de troepen die thuis bleven nog wachten; zijn rammen en katapulten zijn dan
    misschien al kapot. Je gaat een leger maar <b>één keer</b> tegemoet: verloor je, dan kan je het geen tweede keer onderweg opwachten.
    Wie een open veldslag won, kan zijn leger daarna ook nog laten <b>terugkeren</b> in plaats van door te stoten.</p>
    <h3>Meldingen op je gsm</h3>
    <p>Zet op de wereldkaart (of bij een aanval) de <b>meldingen</b> aan. ±${CHOICE_MIN} minuten voor je leger aankomt, krijg je een melding op je gsm,
    ook als het spel dicht is; de verdediger krijgt er ook een. Kies meteen met de knoppen in de melding, of open het spel:
    <b>zelf besturen</b> of <b>automatisch</b>. Bestuur je zelf, dan krijg je er 1 minuut vooraf nog een. Op een iPhone werkt dit enkel vanuit de app op je beginscherm (zonder knoppen: tik op de melding).</p>
    <h3>Muren, poorten en afbreken</h3>
    <p>Muren plaats je tegel per tegel. Je krijgt genoeg muur voor <b>één ring</b> langs de rand van je bouwgrond, hoeken en poorten
    inbegrepen: ${WALLS.base.slice(1).join(', ')} muurstukken in de vijf tijdperken (het Kroontijdperk geeft geen extra bouwgrond), en meer
    als je grond bijkoopt. Een tweede muur binnen je muur kan niet: wil je een grotere ring, verplaats je muur dan (gratis, maar niet zolang ze beschadigd is) of breek ze af.
    Je metselaars zetten de stukken <b>een voor een</b>: per stuk ${WALL_TILE.time.slice(1).map((t, i) => `${t / 60} min op niveau ${i + 1}`).join(', ')}. Tot een stuk klaar is, telt het niet mee. Annuleren geeft alles terug.
    Een hoger <b>niveau</b> maakt je hele muur in één keer sterker, dus je betaalt voor <b>elk muurstuk</b> dat er staat (poorten tellen als twee): ${WALL_TILE.cost.slice(2).map((c, i) => `niveau ${i + 2}: ${RES.filter((r) => c[r]).map((r) => `${c[r]} ${RES_NAMES[r].toLowerCase()}`).join(' + ')}`).join('; ')} per stuk.
    Een nieuw muurstuk plaatsen kost evenveel. Een niveau dat je in een slag verloor, herbouw je voor ${Math.round(WALL_HP.rebuild * 100)}% van de prijs.
    De hele muur een niveau hoger brengen duurt ${BUILDINGS.wall.times.map((t, i) => `${fmtDuration(t * 1000)} (niveau ${i + 1})`).join(', ')}.</p>
    <p><b>Na een verloren verdediging</b> is je muur beschadigd en ligt er soms een stuk in puin. In het muurpaneel laat je ze <b>herstellen</b>: helemaal herstellen duurt
    even lang als dat niveau bouwen, een kleine beschadiging evenredig korter, en ze wordt geleidelijk sterker. Met <b>Bres dichten</b> metselen ze alle vernielde stukken terug op hun plaats.
    Werd je muur net verbeterd, dan loopt die verbetering vertraging op. Herstellen en metselen bezetten geen bouwer.</p>
    <p>Een <b>poort</b> is <b>2 tegels breed</b> en komt in een recht stuk muur: tik op een muurstuk en kies
    <b>Poort van maken</b> (het muurstuk ernaast wordt mee de poort), of laat een gat van twee tegels en kies <b>Poort maken</b> (in een gat duurt dat even lang als twee muurstukken). Is je stad helemaal ommuurd, dan gaan je troepen enkel via een poort naar binnen
    en buiten; die gaat vanzelf open en dicht. Een gebouw of muurstuk dat je aantikt, krijgt een gouden pijl; in het paneel kan je het
    ook <b>afbreken</b> (je krijgt een deel van de grondstoffen terug).</p>
    <h3>Op je gsm als app</h3>
    <p><b>Android:</b> <a href="/rijken-van-de-vallei.apk" download>download de app</a>, open het bestand en kies <b>Installeren</b>
    (de eerste keer vraagt je gsm om installaties uit je browser toe te staan: <b>zet dat daarna weer uit</b> bij
    Instellingen › Apps › Chrome › Onbekende apps installeren). De app opent het spel volledig scherm;
    updates van het spel krijg je vanzelf. Download de app <b>enkel via deze site</b>: de echte app vraagt alleen toestemming
    voor meldingen, kan zelf niets downloaden en draait niet op de achtergrond. <b>iPhone of iPad:</b> open de site in <b>Safari</b>, tik onderaan op <b>Delen</b> en kies
    <b>Zet op beginscherm</b>. Het spel krijgt dan een eigen icoon en opent volledig scherm, net als een app.</p>
    <h3>Loopt het spel traag?</h3>
    <p>Tik rechts in je stad op de knop met het <b>lopende mannetje</b> (${icon('motion')}): dat is de <b>rustige stad</b>. Je ziet dan
    geen dorpelingen of soldaten meer rondlopen, geen dieren, vlinders of eendjes, geen rook uit de schoorstenen, en wieken en vlaggen
    staan stil. Vondsten, groepen in je gebied, gevechten en overvallen blijven gewoon. Kies je je leger (kaart ingedrukt houden), dan
    zie je je soldaten wel. Nog eens tikken zet alles weer aan; je toestel onthoudt je keuze.</p>
    <h3>Punten</h3>
    <p>Gebouwen, onderzoek, dorpelingen en troepen geven opbouwpunten; het <b>Monument</b> levert per niveau 1500 extra punten en de <b>Kathedraal</b> 600.
    Vazallen geven je ${Math.round(VASSAL.scoreShare * 100)}% van hun punten. Verslagen vijanden en rovers geven gevechtspunten.</p></div>`;
}

export { fmtDuration };


// ---------- Koning van de Heuvel ----------
// de vroegste aankomst die minstens HILL.attackGapMs van elke andere aanval ligt (zoals slotAfter in functions/lib/hill.js)
export function slotAfter(taken, natural, gap = HILL.attackGapMs) {
  const list = (taken || []).filter((x) => x > 0).sort((a, b) => a - b);
  let at = natural;
  for (let moved = true; moved;) {
    moved = false;
    for (const x of list) if (Math.abs(at - x) < gap) { at = x + gap; moved = true; }
  }
  return at;
}

export const hillOf = (app) => (app.map && app.map.hill && app.map.hill.hill) || null;
// je eigen aanvallen die onderweg zijn naar (of vechten in) de heuvelstad: hooguit HILL.maxAttacks tegelijk (de server controleert het ook)
export const myHillAttacks = (app, hillId) => (app.data.marches || [])
  .filter((m) => m.own && m.kind === 'attack' && m.to.kind === 'hill' && m.to.id === hillId && (m.status === 'out' || m.status === 'battle'));
const hillFullHtml = (n, name) => `<p class="req">${icon('hourglass')} Je hebt al <b>${n} aanvallen</b> onderweg naar ${esc(name)}. Meer dan ${HILL.maxAttacks} tegelijk kan niet,
  zodat iedereen een plaats in de wachtrij krijgt. Zodra een ervan aangekomen en uitgevochten is, kan je een nieuwe sturen.</p>`;

// hoeveel troepen er nu in de heuvelstad zitten: total = het hele garnizoen (enkel de clan van de koning ziet dat; anders null),
// mine = die van jou (uit de peiling, verser dan de kaart)
export function hillGarrison(app) {
  const h = hillOf(app);
  const d = app.data;
  const myUnits = (d.myHill && (!h || d.myHill.id === h.id) ? d.myHill.units : null) || (h && h.mine) || null;
  const mine = soldierCount(myUnits);
  let total = null;
  if (h && h.garrison) total = h.garrison.reduce((a, g) => a + (g.playerId === d.me.id ? 0 : soldierCount(g.units)), 0) + mine;
  else if (h && !h.bot && !h.king) total = mine; // de stad staat leeg
  // versterking van jou en je clan die er nog naartoe trekt
  const coming = h ? (d.marches || []).filter((m) => m.kind === 'support' && m.status === 'out' && m.to.kind === 'hill' && m.to.id === h.id && m.ally && m.units)
    .reduce((a, m) => a + soldierCount(m.units), 0) : 0;
  return { total, mine, coming };
}
const teamOf = (app, id) => (app.map && app.map.teams.find((t) => t.id === id)) || null;
const hrs = (ms) => {
  const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000);
  return `${h}u ${String(m).padStart(2, '0')}m`;
};

function hillTimesHtml(app, h) {
  if (!h.times || !h.times.length) return '<p class="small muted">Nog geen enkele clan hield deze stad.</p>';
  return h.times.map((t) => `<div class="hill-time"><div class="ht-row"><span class="pill" style="background:${t.color}">${esc(t.name)}</span><b>${hrs(t.ms)} <span class="muted">van ${h.holdMs / 3600000}u</span></b></div>
    <div class="ht-bar"><i style="width:${Math.min(100, (t.ms / h.holdMs) * 100)}%;background:${t.color}"></i></div></div>`).join('');
}

// kaartje in het overzicht van de wereldkaart (en de countdown tot de volgende heuvelstad)
export function hillCardHtml(app) {
  const hs = app.map && app.map.hill;
  if (!hs) return '';
  if (hs.ended) {
    return hs.ended.name ? `<div class="card hill-card"><h3>${icon('trophy')} ${esc(hs.ended.name)} won het spel!</h3><p class="small">Deze clan verzamelde ${HILL.relics} ${relicWord(app.data.world)}.</p></div>`
      : `<div class="card hill-card"><h3>${icon('scroll')} Seizoen afgesloten</h3><p class="small">Geen enkele clan verzamelde ${HILL.relics} ${relicWord(app.data.world)}: het seizoen is afgesloten zonder winnaar.</p></div>`;
  }
  const h = hs.hill;
  const relics = relicWatchHtml(app, hs);
  if (!h) {
    return `${relics}<div class="card hill-card"><h3>${icon('crown')} Koning van de Heuvel</h3>
      ${hs.next ? `<p class="hill-count">Nieuwe heuvelstad over <b>${timer(hs.next)}</b></p>` : ''}
      ${hs.monument ? `<p style="margin:0 0 6px">De eerste heuvelstad verschijnt <b>${HILL.afterMonumentMs / 3600000} uur nadat</b> een speler <b>het eerste monument</b> van de wereld heeft gebouwd.</p>` : ''}
      ${hs.relic ? `<p style="margin:0 0 6px">De volgende heuvelstad verschijnt <b>${HILL.afterRelicMs / 3600000} uur nadat de relikwie</b> van de vorige in een monument aankomt.</p>` : ''}
      <p class="small muted" style="margin:0">Ergens op de kaart verschijnt een volledig uitgebouwde stad. Wie haar ${HILL.holdMs / 3600000} uur houdt, verdient een relikwie, maar enkel een clan met een monument kan ze bewaren. ${HILL.afterRelicMs / 3600000} uur nadat de relikwie in het monument aankomt, verschijnt de volgende. ${rulesOf(app).relicScoreMs ? `Houdt de clan ze ${hrsTxt(rulesOf(app).relicScoreMs)} onafgebroken, dan is dat een vast punt. De eerste clan met ${HILL.relics} punten wint.` : `De clan met ${HILL.relics} relikwieën wint.`}</p>
      <div class="actions"><button class="btn" data-action="lbOpen">${icon('trophy')} Ranglijst</button></div></div>`;
  }
  const who = h.bot ? '<b>De Wachters</b> houden de stad' : h.king ? `Koning <b>${esc(h.king.name)}</b>` : '<b>Leeg</b>: wie er eerst aankomt, wordt koning';
  return `${relics}<div class="card hill-card"><h3>${icon('crown')} ${esc(h.name)}</h3><p class="small" style="margin:0 0 6px">${who}${h.endAt ? ` · nog ${timer(h.endAt)} tot de relikwie` : ''}</p>
    <div class="actions"><button class="btn primary" data-action="hillGo">${icon('map')} Op de kaart</button><button class="btn" data-action="lbOpen">${icon('trophy')} Ranglijst</button></div></div>`;
}

// seizoen 4: de stand (vaste punten per clan) en, voor de eigen clan, waar haar relikwieën liggen en wanneer ze een punt worden
function relicWatchHtml(app, hs) {
  if (!rulesOf(app).relicScoreMs) return '';
  const pts = hs.points || {};
  const teams = (app.map.teams || []).filter((t) => pts[t.id] || rulesOf(app).clans);
  const list = Object.entries(hs.scoreAt || {}).map(([id, at]) => ({ tw: app.map.towns.find((x) => x.id === Number(id)), at })).filter((r) => r.tw && r.tw.teamId === app.data.me.teamId).sort((a, b) => a.at - b.at);
  if (!teams.length && !list.length) return '';
  return `<div class="card relic-card"><h3>${icon('relic')} Relikwiepunten</h3>
    ${teams.map((t) => `<div class="row small relic-pts"><span class="grow"><span class="pill" style="background:${t.color}">${esc(t.name)}</span></span>${relicDots(pts[t.id] || 0)} <b>${pts[t.id] || 0}/${HILL.relics}</b></div>`).join('')}
    ${list.map((r) => `<p class="small" style="margin:6px 0 0">${icon('hourglass')} Relikwie bij <b>${esc(r.tw.player)}</b> (${esc(r.tw.name)}): een vast punt over <b>${timer(r.at)}</b>. Verdedig die stad!</p>`).join('')}</div>`;
}
const relicDots = (n) => `<span class="relics">${Array.from({ length: Math.min(n, HILL.relics) }, () => icon('relic')).join('')}</span>`;

export function hillPanelHtml(app, h) {
  const d = app.data;
  const now = app.now();
  const me = d.town;
  const dist = Math.hypot(h.x - me.x, h.y - me.y);
  const mineClan = !h.bot && h.teamId === d.me.teamId;
  const empty = !h.bot && !h.teamId;
  const vassal = app.live && app.live.vas && (!app.live.vas.until || app.live.vas.until > now);
  const peace = now < d.me.peaceEnd;
  const team = h.teamId ? teamOf(app, h.teamId) : null;
  // mijn troepen in de stad: uit de peiling (/state, elke 20 s), anders uit de kaart (die kan wat ouder zijn)
  const mine = (d.myHill && d.myHill.id === h.id ? d.myHill.units : null) || h.mine || null;
  let html = `<div class="ph"><img class="thumb" src="${buildingThumb('tc', 5, team ? team.color : '#5a5a5a', h.civ)}" alt="">
    <div><h2>${icon('crown')} ${esc(h.name)}</h2><div class="lvl">Koning van de Heuvel · ronde ${h.round}</div>
    <div class="small muted">Positie (${h.x}, ${h.y}) · ${dist.toFixed(1)} tegels</div></div></div>`;
  if (h.bot) {
    html += `<div class="card"><h3>${icon('shield')} De Wachters houden de stad</h3><p class="small" style="margin:0">Een groot leger (bij het begin ${h.start || unitsPop(HILL.garrison)} bevolking aan soldaten), achter een muur van niveau ${HILL.level},
      4 torens en al het onderzoek. Wat sneuvelt, groeit heel traag terug (${Math.round(HILL.regrow * 100)}% per uur). Hoeveel er nog over zijn, weet niemand.
      Werk samen met je clan: wie het <b>laatste</b> leger verslaat, wordt koning.</p></div>`;
  } else if (h.king) {
    html += `<div class="card"><h3>${icon('crown')} Koning: ${esc(h.king.name)} ${team ? `<span class="pill" style="background:${team.color}">${esc(team.name)}</span>` : ''}</h3>
      <p class="small" style="margin:0">${h.endAt ? `Houdt de clan de stad nog <b>${timer(h.endAt)}</b>, dan verdient ze een relikwie.` : ''}</p></div>`;
  } else {
    html += `<div class="card"><h3>${icon('flag')} De stad staat leeg</h3><p class="small" style="margin:0">Wie er als eerste met een leger aankomt, wordt koning, zonder slag.</p></div>`;
  }
  html += `<div class="card"><h3>${icon('hourglass')} Tijd per clan (deze ronde)</h3>${hillTimesHtml(app, h)}</div>`;
  if (mineClan && h.garrison) {
    const tot = h.garrison.reduce((a, g) => a + soldierCount(g.units), 0);
    html += `<div class="card"><h3>${icon('team')} Garnizoen van je clan <span class="right">${fmt(tot)} troepen</span></h3>${h.garrison.map((g) => `<p class="small" style="margin:2px 0"><b>${esc(g.player)}</b> (${fmt(soldierCount(g.units))}): ${unitsText(g.units)}</p>`).join('') || '<p class="small muted">Niemand.</p>'}</div>`;
  }
  // geen teller van de aanvallen die onderweg zijn: anderen mogen niet zien hoeveel spelers op de stad afkomen
  html += targetMarchesHtml(app, 'hill', h.id);
  if (vassal) html += `<p class="req">${icon('crown')} Je bent vazal: je kan de heuvelstad niet aanvallen of versterken.</p>`;
  const can = app.canAct && !vassal;
  if (mineClan) {
    html += `<div class="actions wrapbtns"><button class="btn green" data-action="send" data-kind="support" ${can ? '' : 'disabled'}>${icon('shield')} Versterking sturen</button>
      ${mine ? `<button class="btn" data-action="hillRecall" ${app.canAct ? '' : 'disabled'}>${icon('home')} Mijn troepen terughalen</button>` : ''}</div>
      ${mine ? `<p class="small muted">Jouw troepen in de stad: ${unitsText(mine)}</p>` : ''}`;
  } else {
    // (kaart nog niet bijgewerkt na een wissel van koning) je troepen staan er nog: ook hier terug te halen
    if (mine) html += `<p class="small muted">Jouw troepen in de stad: ${unitsText(mine)}</p><div class="actions"><button class="btn" data-action="hillRecall" ${app.canAct ? '' : 'disabled'}>${icon('home')} Mijn troepen terughalen</button></div>`;
    if (peace) html += `<p class="req">${icon('dove')} Je hebt nog vrede (nog ${timer(d.me.peaceEnd)}): tot dan kan je de heuvelstad niet aanvallen.</p>`;
    const out = myHillAttacks(app, h.id).length;
    const full = out >= HILL.maxAttacks;
    if (full && !peace) html += hillFullHtml(out, h.name);
    const human = hillHuman(h);
    html += `${human ? curfewHtml(app) : ''}<div class="actions wrapbtns"><button class="btn danger" data-action="send" data-kind="attack" ${can && !peace && !full && !curfewFor(now, human) ? '' : 'disabled'}>${icon('swords')} ${empty ? 'Innemen' : 'Aanvallen'}</button>
      ${empty ? `<button class="btn green" data-action="send" data-kind="support" ${can ? '' : 'disabled'}>${icon('shield')} Troepen sturen</button>` : ''}
      <button class="btn" data-action="send" data-kind="scout" ${app.canAct ? '' : 'disabled'}>${icon('magnifier')} Verkennen</button></div>`;
  }
  html += `<details class="hill-rules"><summary>${icon('scroll')} Hoe werkt het?</summary><ul class="small">
    <li>Wie het <b>laatste leger</b> in de stad verslaat, wordt koning. Zijn overlevenden blijven als garnizoen; clanleden sturen versterking (de koning bestuurt alles in een live slag).</li>
    <li>Er komt hooguit om de <b>${HILL.attackGapMs / 60000} minuten</b> een aanval aan: tijd genoeg om elke slag zelf te spelen.
      Elke speler heeft hooguit <b>${HILL.maxAttacks} aanvallen tegelijk</b> onderweg.</li>
    <li>Elke clan spaart tijd. Hield je clan de stad in totaal <b>${HILL.holdMs / 3600000} uur</b> (ook in stukken), dan verdient ze een <b>relikwie</b> en verdwijnt de stad.
      ${HILL.afterRelicMs / 3600000} uur nadat die relikwie in een monument aankomt, verschijnt de volgende heuvelstad, ${rulesOf(app).clans ? 'om beurten in de helft van elke clan' : 'telkens in de andere helft van de kaart'}.</li>
    <li>De relikwie gaat in het <b>monument</b> van de koning. Heeft hij er geen, dan kiest hij een clanlid met een monument. Heeft niemand er een, dan gaat ze verloren.</li>
    <li>Wie een <b>aanval</b> op een stad wint, neemt haar relikwieën mee, als hij zelf een monument heeft.${rulesOf(app).relicScoreMs ? `</li>
    <li>Ligt een relikwie <b>${hrsTxt(rulesOf(app).relicScoreMs)} onafgebroken</b> in een stad van dezelfde clan, dan verdwijnt ze en krijgt die clan een <b>vast punt</b>. Na een diefstal begint die tijd opnieuw.</li>` : ` Verplaatsen naar een clanlid kan, maar iedereen hoort het ${hrsTxt(rulesOf(app).relicPrepMs)} vooraf${rulesOf(app).relicCancel ? '' : ' (en je kan het niet meer afblazen)'},
      en een relikwie blijft eerst ${hrsTxt(rulesOf(app).relicStayMs)} in het monument waar ze aankwam.</li>`}
    ${rulesOf(app).hiddenRelics ? `<li><b>Relikwieën zijn verborgen</b>: enkel je eigen clan ziet waar ze liggen. Een andere clan ziet een relikwie pas als ze je stad aanvalt of verkent, en blijft ze daar zien tot ze die stad opnieuw aanvalt of verkent.</li>` : ''}
    <li>Een clan met <b>${HILL.relics} ${relicWord(app.data.world)}</b> wint het spel. Een vazal doet niet mee; wordt de koning vazal, dan staat de stad leeg.</li></ul></details>`;
  return html + `<div class="actions"><button class="btn ghost" data-action="deselect">← Overzicht</button></div>`;
}

// je relikwieën (in je monument, onderweg, of wachtend op je keuze als koning zonder monument)
export function relicCardHtml(app, inMonument = false) {
  const d = app.data;
  const list = d.relics || [];
  if (!list.length) {
    return inMonument ? `<div class="card"><h3>${icon('relic')} Relikwieën</h3><p class="small muted" style="margin:0">In een monument bewaar je relikwieën: je verdient ze door
      ${HILL.holdMs / 3600000} uur een heuvelstad te houden, of je steelt ze door een stad volledig te verslaan. ${rulesOf(app).relicScoreMs ? `Hou je ze ${hrsTxt(rulesOf(app).relicScoreMs)} onafgebroken, dan krijgt je clan een vast punt. De eerste clan met ${HILL.relics} punten wint.` : `Een clan met ${HILL.relics} wint het spel.`}</p></div>` : '';
  }
  const now = app.now();
  const rules = rulesOf(app);
  const mates = ((app.map && app.map.towns) || []).filter((t) => t.teamId === d.me.teamId && t.playerId !== d.me.id && t.monument > 0);
  const here = list.filter((r) => r.here && r.status === 'stored');
  let html = `<div class="card relic-card"><h3>${icon('relic')} ${here.length ? `${here.length} relikwie${here.length > 1 ? 'ën' : ''} in je monument` : 'Relikwieën'}</h3>`;
  if (here.length) {
    html += rules.hiddenRelics
      ? `<p class="small muted" style="margin:0 0 6px">Enkel je clan ziet op de kaart waar ze ligt. Een andere clan ziet ze pas als ze je stad aanvalt of verkent, en blijft dan denken dat ze hier ligt tot ze je opnieuw aanvalt of verkent. Wie je aanval wint en zelf een monument heeft, neemt ze allemaal mee.</p>`
      : `<p class="small muted" style="margin:0 0 6px">Iedereen ziet op de kaart dát je een relikwie hebt (niet hoeveel). Wie al je troepen verslaat en zelf een monument heeft, neemt ze allemaal mee.</p>`;
    // een relikwie die net aankwam, blijft eerst HILL.relicStayMs in je monument
    const free = here.filter((r) => !r.freeAt || r.freeAt <= now);
    const wait = here.filter((r) => r.freeAt && r.freeAt > now).map((r) => r.freeAt).sort((a, b) => a - b);
    const stay = hrsTxt(rules.relicStayMs);
    if (rules.relicScoreMs) {
      for (const at of here.map((r) => r.scoreAt).filter(Boolean).sort((a, b) => a - b)) {
        html += `<p class="small">${icon('hourglass')} Wordt een <b>vast punt</b> over <b>${timer(at)}</b>, als ze zo lang bij jou blijft. Vraag je clan om versterking!</p>`;
      }
    } else if (!mates.length) html += '<p class="small muted" style="margin:0">Verplaatsen kan naar een clanlid met een monument (nu heeft niemand er een).</p>';
    else if (free.length) {
      html += `<div class="row small"><select id="relicTo">${mates.map((t) => `<option value="${t.playerId}">${esc(t.player)} (${esc(t.name)})</option>`).join('')}</select>
        <button class="btn small" data-action="relicMove">${icon('relic')} Verplaatsen</button></div><p class="small muted" style="margin:4px 0 0">Vertrekt pas na ${hrsTxt(rules.relicPrepMs)}, en iedereen krijgt er een melding van${rules.hiddenRelics ? ` (niet van wie of waarheen${rules.relicCancel ? '; annuleren hoort niemand' : ''})` : ''}.${rules.relicCancel ? '' : ' Afblazen kan daarna niet meer.'} In het nieuwe monument blijft ze eerst ${stay}.</p>`;
    }
    if (!rules.relicScoreMs && mates.length && wait.length) {
      html += `<p class="small">${icon('hourglass')} ${free.length ? `${wait.length > 1 ? `${wait.length} andere relikwieën kwamen` : 'Een andere relikwie kwam'}` : `${wait.length > 1 ? 'Je relikwieën kwamen' : 'Je relikwie kwam'}`} pas aan:
        een relikwie blijft eerst ${stay} in het monument waar ze aankwam. Verplaatsen kan over <b>${timer(wait[0])}</b>.</p>`;
    }
  }
  for (const r of list) {
    if (r.status === 'prep' && r.here) {
      const to = mates.find((t) => t.playerId === r.toPlayer);
      html += `<p class="small">${icon('hourglass')} Een relikwie vertrekt over <b>${timer(r.until)}</b> naar ${to ? esc(to.player) : 'een clanlid'}.${rules.relicCancel ? ` <button class="btn small" data-action="relicCancel" data-id="${r.id}">Annuleren</button>` : ''}</p>`;
    } else if (r.status === 'choose') {
      html += `<div class="clan-ask"><p class="small" style="margin:0 0 4px"><b>Je clan verdiende een relikwie!</b> Je hebt zelf geen monument: kies wie ze krijgt (nog ${timer(r.until)}, daarna gaat ze naar het grootste monument).</p>
        <div class="actions wrapbtns">${mates.map((t) => `<button class="btn small primary" data-action="relicChoose" data-id="${r.id}" data-to="${t.playerId}">${esc(t.player)} (monument ${t.monument})</button>`).join('') || '<span class="small req">Niemand van je clan heeft een monument.</span>'}</div></div>`;
    } else if (r.status === 'moving' && r.incoming) {
      html += `<p class="small">${icon('relic')} Een relikwie is onderweg naar je monument: aankomst over <b>${timer(r.arriveAt)}</b>.</p>`;
    } else if (r.status === 'moving' && !r.incoming && !r.here) {
      html += `<p class="small">${icon('relic')} Je relikwie is onderweg naar een clanlid (aankomst ${timer(r.arriveAt)}).</p>`;
    } else if (r.status === 'carried') {
      html += `<p class="small">${icon('relic')} Je leger brengt een gestolen relikwie mee naar huis.</p>`;
    }
  }
  return html + '</div>';
}

// ranglijst: tijd per clan en relikwieën
export function hillBoardHtml(app, hb) {
  const rows = hb.rows || [];
  const star = (n) => (n ? Array.from({ length: n }, () => icon('relic')).join('') : '<span class="muted">—</span>');
  return `<div class="card hill-board"><h3>${icon('crown')} Koning van de Heuvel</h3>
    ${hb.ended ? (hb.ended.name ? `<p class="outcome win">${icon('trophy')} ${esc(hb.ended.name)} won het spel!</p>` : `<p class="small" style="margin:0 0 6px">${icon('scroll')} <b>Seizoen afgesloten, zonder winnaar.</b></p>`) : ''}
    ${hb.current ? `<p class="small" style="margin:0 0 6px">Nu: <b>${esc(hb.current.name)}</b> · ${hb.current.bot ? 'de Wachters' : hb.current.king ? `koning ${esc(hb.current.king)}` : 'leeg'}</p>` : ''}
    ${rows.length ? `<table class="lb"><tr><th>Clan</th>${hb.scoreMs ? '<th>Punten</th>' : ''}<th>Relikwieën</th><th class="n">Deze ronde</th><th class="n">Alle rondes</th></tr>
    ${rows.map((r) => `<tr class="${r.id === app.data.me.teamId ? 'me' : ''}"><td><span class="pill" style="background:${r.color}">${esc(r.name)}</span></td>
      ${hb.scoreMs ? `<td><b>${r.points}/${hb.need}</b></td>` : ''}<td class="relics">${star(r.relics)}</td><td class="n">${r.round ? hrs(r.round) : '—'}</td><td class="n">${r.total ? hrs(r.total) : '—'}</td></tr>`).join('')}</table>`
    : '<p class="small muted">Nog geen enkele clan hield een heuvelstad.</p>'}
    <p class="small muted" style="margin:6px 0 0">${hb.holdMs / 3600000} uur in één ronde = een relikwie. ${hb.scoreMs ? `Een relikwie ${hrsTxt(hb.scoreMs)} onafgebroken houden = een vast punt. De eerste clan met ${hb.need} punten wint.` : `De clan met ${hb.need} relikwieën wint.`}</p></div>`;
}

// eindscherm: een clan heeft alle relikwieën, of de spelleider sloot het seizoen af zonder winnaar (ended.name leeg)
export function endHtml(app, lb) {
  const w = app.data.world;
  const won = !!w.ended.name;
  return `<div class="end-screen"><div class="end-crown">${icon(won ? 'trophy' : 'scroll')}</div><h2>${won ? `${esc(w.ended.name)} wint!` : 'Seizoen afgesloten'}</h2>
    <p>${won ? `Deze clan verzamelde ${HILL.relics} ${relicWord(w)}${seasonRules(w).relicScoreMs ? '' : ' in haar monumenten'}.` : `Er is geen winnaar: geen enkele clan verzamelde ${HILL.relics} ${relicWord(w)}.`} Het spel is gedaan: je kan nog rondkijken en chatten, maar niets meer bouwen of aanvallen.</p>
    ${lb && lb.hill ? hillBoardHtml(app, lb.hill) : ''}
    ${lb && lb.season ? seasonHtml(app, lb) : lb ? '' : '<p class="empty">Seizoensoverzicht laden…</p>'}</div>`;
}

// ---------- seizoensoverzicht (eindscherm) ----------
// Per statistiek een kaart: het podium (de eerste krijgt een eretitel), jouw plaats en de volledige ranglijst.
// De tellers staan in players.stats (functions/lib/stats.js) en komen pas mee met /leaderboard als het spel gedaan is.
const playTime = (ms) => {
  const m = Math.floor((ms || 0) / 60000); const h = Math.floor(m / 60);
  return h ? `${fmt(h)} u ${m % 60} min` : `${m} min`;
};
const SEASON_STATS = [
  { k: 'play', ic: 'hourglass', label: 'Meeste speeltijd', desc: 'tijd met het spel open (en iets doen)', humans: true, show: playTime },
  { k: 'att', ic: 'flag', label: 'Meeste aanvallen gedaan', desc: 'op steden van spelers en op de heuvelstad', sub: (s) => `${fmt(s.attWon)} gewonnen` },
  { k: 'hit', ic: 'target', label: 'Meeste aanvallen binnengekregen', desc: 'aanvallen op je eigen stad', sub: (s) => `${fmt(s.held)} afgeslagen` },
  { k: 'lost', ic: 'cross', label: 'Meeste leger kwijtgeraakt', desc: 'eigen troepen gesneuveld', unit: 'troepen' },
  { k: 'killed', ic: 'swords', label: 'Meeste leger verslagen', desc: 'troepen van spelers, rovers en Wachters', unit: 'troepen' },
  { k: 'loot', ic: 'cart', label: 'Meeste buit gestolen', desc: 'grondstoffen geroofd uit steden' },
  { k: 'looted', ic: 'door', label: 'Meeste buit verloren', desc: 'grondstoffen kwijt aan plunderaars' },
  { k: 'attWon', ic: 'star', label: 'Meeste aanvallen gewonnen', desc: 'gewonnen aanvallen op steden en de heuvelstad' },
  { k: 'held', ic: 'shield', label: 'Meeste aanvallen afgeslagen', desc: 'aanvallen op je stad die je tegenhield' },
  { k: 'camps', ic: 'tent', label: 'Meeste roverskampen verslagen', desc: 'kampen op de wereldkaart' },
  { k: 'score', ic: 'trophy', label: 'Hoogste eindscore', desc: 'punten op de ranglijst' },
  { k: 'vassals', ic: 'crown', label: 'Meeste vazallen gemaakt', desc: 'steden onderworpen met edelmannen', optional: true },
  { k: 'relics', ic: 'relic', label: 'Meeste relikwieën gestolen', desc: 'uit het monument van een ander', optional: true },
];
const statVal = (p, k) => (k === 'score' ? p.score || 0 : ((p.stats || {})[k] || 0));
const nth = (n) => `${n}e`;

// spelers gerangschikt op één statistiek: wie gelijk staat, deelt de plaats; wie 0 heeft, krijgt geen plaats
function statRanking(players, k) {
  const list = players.map((p) => ({ p, v: statVal(p, k) })).sort((a, b) => b.v - a.v || (a.p.name < b.p.name ? -1 : 1));
  let last = null; let rank = 0;
  list.forEach((r, i) => { if (r.v !== last) { rank = i + 1; last = r.v; } r.rank = r.v > 0 ? rank : null; });
  return list;
}

function statCardHtml(app, lb, def, players) {
  const list = statRanking(def.humans ? players.filter((p) => !p.bot) : players, def.k);
  const pos = list.filter((r) => r.rank);
  if (def.optional && !pos.length) return '';
  const color = (p) => (lb.teams.find((t) => t.id === p.teamId) || {}).color || '#888';
  const pill = (p) => `<span class="pill" style="background:${color(p)}">${esc(p.name)}</span>${p.bot ? ' <span class="bot-tag">computer</span>' : ''}`;
  const show = (v) => (def.show ? def.show(v) : fmt(v));
  const me = app.data.me.name;
  const top = pos.filter((r) => r.rank <= 3).slice(0, 5);
  const mine = list.find((r) => r.p.name === me);
  return `<div class="card stat-card">
    <div class="sc-head">${icon(def.ic)}<div><b>${def.label}</b>${def.desc ? `<small>${def.desc}</small>` : ''}</div></div>
    ${top.length ? `<ol class="sc-pod">${top.map((r) => `<li class="r${r.rank}${r.p.name === me ? ' me' : ''}"><span class="medal">${r.rank}</span>
      <span class="who">${pill(r.p)}${r.rank === 1 ? `<span class="sc-title">${titleName(`s_${def.k}`)}</span>` : ''}</span>
      <span class="v">${show(r.v)}${def.unit ? ` <i>${def.unit}</i>` : ''}${def.sub ? `<small>${def.sub(r.p.stats || {})}</small>` : ''}</span></li>`).join('')}</ol>`
    : '<p class="small muted sc-none">Niemand.</p>'}
    ${mine && !top.includes(mine) && (mine.rank || !def.optional) ? `<p class="sc-me">Jij: ${mine.rank ? `${nth(mine.rank)} met <b>${show(mine.v)}</b>` : `<b>${show(0)}</b>`}</p>` : ''}
    ${list.length > top.length ? `<details class="sc-all"><summary>Volledige ranglijst</summary><table class="lb sc-lb">
      ${list.map((r) => `<tr class="${r.p.name === me ? 'me' : ''}"><td>${r.rank || '—'}</td><td>${pill(r.p)}</td><td class="n">${r.v ? show(r.v) : '—'}</td></tr>`).join('')}</table></details>` : ''}
  </div>`;
}

export function seasonHtml(app, lb) {
  const all = lb.players || [];
  const players = app.seasonAll ? all : all.filter((p) => !p.bot);
  const sum = (k, list = all) => list.reduce((a, p) => a + statVal(p, k), 0);
  const day = (t) => new Date(t).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long' });
  const se = lb.season || {};
  const notes = [se.fightsFrom ? `gevechten sinds ${day(se.fightsFrom)}` : '', se.playFrom ? `speeltijd sinds ${day(se.playFrom)}` : ''].filter(Boolean);
  const hasBots = all.some((p) => p.bot);
  return `<div class="season">
    <div class="season-head"><h3>${icon('scroll')} Seizoensoverzicht</h3>
      ${hasBots ? `<div class="season-who"><button class="${app.seasonAll ? '' : 'on'}" data-action="seasonWho" data-who="humans">Spelers</button><button class="${app.seasonAll ? 'on' : ''}" data-action="seasonWho" data-who="all">Met computerspelers</button></div>` : ''}</div>
    <div class="season-sum">
      <div class="ss">${icon('flag')}<b>${fmt(sum('att'))}</b><span>aanvallen</span></div>
      <div class="ss">${icon('cross')}<b>${fmt(sum('lost'))}</b><span>troepen gesneuveld</span></div>
      <div class="ss">${icon('cart')}<b>${fmt(sum('loot'))}</b><span>grondstoffen geroofd</span></div>
      <div class="ss">${icon('hourglass')}<b>${fmt(Math.floor(sum('play', all.filter((p) => !p.bot)) / 3600000))} u</b><span>samen gespeeld</span></div>
    </div>
    <div class="season-grid">${SEASON_STATS.map((d) => statCardHtml(app, lb, d, players)).join('')}</div>
    ${notes.length ? `<p class="small muted season-note">Geteld: ${notes.join(', ')} (deze tellers kwamen er pas tijdens dit seizoen bij).</p>` : ''}
  </div>`;
}
