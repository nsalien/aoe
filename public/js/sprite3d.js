// 3D-gebouwen als afbeeldingen: worden op de achtergrond gerenderd (render-worker.js) en daarna bewaard.
// Zolang een gebouw nog niet klaar is, geeft get() null en tekent het spel de gewone (getekende) versie.
//
// Vlot laden:
// - de werkers maken het afgewerkte beeld (ImageBitmap, figuren met hun rand) en bewaren het zelf in Cache Storage;
// - de beelden die vorige keer gebruikt werden (lijst in localStorage) worden bij het opstarten in één keer uit de
//   cache gehaald (`preloaded`), zodat het spel meteen in 3D start in plaats van eerst alles in 2D te tekenen;
// - een figuur waarvan een beeld van de animatie nog niet klaar is, toont een ander beeld van dezelfde figuur.
import { HAS_3D, GATE_STATES } from './models3d.js';
export { GATE_STATES };
import { HAS_PROP } from './propmodels.js';
import { SPRITES } from './build.js';
import { onLost, addProbe, blank } from './canvasloss.js';
import { hasLife, ready as readyLife } from './yardlife.js';

// een gsm (kleinste kant van het scherm), ook als hij plat ligt: anders maakt hij rechtop en liggend elk een eigen reeks van alle beelden
const PHONE = typeof screen !== 'undefined' && Math.min(screen.width || 9999, screen.height || 9999) < 600;
const SCALE = typeof window !== 'undefined' && (window.devicePixelRatio || 1) > 1.5 && window.innerWidth > 900 && !PHONE ? 3 : 2;
const cache = new Map();
// sleutels die geladen of gerenderd worden; basePending = welke daarvan nog helemaal ontbreken (dus geen scherpere versie van iets
// dat er al is)
const pending = new Set();
const basePending = new Set();
// (tussenbeelden van een beweging, `soft`, tellen ook niet mee: zonder hen toont het spel gewoon het beeld ervoor)
const soft = new Set();
const addPending = (k, base = false) => { if (!pending.has(k)) { pending.add(k); if (base || (!k.includes('@') && !soft.has(k))) basePending.add(k); } };
const delPending = (k) => { pending.delete(k); basePending.delete(k); soft.delete(k); };
let worker = null;
let failed = false;
let ready = 0;
const LOW = typeof window !== 'undefined' && (window.innerWidth < 800 || (navigator.hardwareConcurrency || 8) <= 4 || /Android/i.test(navigator.userAgent || ''));
// eenmaal gerenderde gebouwen bewaren in de browser (Cache Storage), zodat dat maar één keer gebeurt.
// Verhoog VERSION als de modellen of de renderer veranderen. (10: figuren worden mét hun rand bewaard; 11: grotere gebouwen)
const VERSION = 26; // (de nieuwe muren en poorten van 22/12 kregen eigen sleutels, wt| en gt|: zo moest geen enkel toestel de rest opnieuw maken) 26: mensen, paarden, olifant, kameel en schaap als één vloeiende huid, met echte anatomie, kledij en wapens; 25: Vikingen met een eigen bouwstijl (vikings3d.js), metselwerk dat rond een toren loopt; 24: 3D-bomen met blad en naalden, nieuwe daken, metselwerk en akkers; 23: mensen en dieren die echt stappen, lopen en vallen (gaits.js); 13: gildehuis met trapgevel vanaf niveau 1; 14: nieuwe renderer (reliëf, metaal, halfschaduw); 15: figuren met echte lichaamsvormen; 16: Adelshof 2x2, kathedraal en monument 3x3; 17: gebouwen in 4 richtingen, grote gebouwen hoger, figuren en vlaggen gedetailleerder; 18: elke kant van een gebouw afgewerkt (ramen achteraan, wonderen rondom); 19: Chinezen, Turken en Vikingen; 20: ramen als lichtpunt met hun vorm en zichtbaarheid (nacht); 21: eigen gebouwen, muren en poorten per volk; 22: wild per volk
const STORE = 'rvs-3d-v' + VERSION;
const hasStore = typeof caches !== 'undefined' && typeof window !== 'undefined' && window.isSecureContext;
const urlOf = (key) => `/__3d/${VERSION}/${SCALE}/${encodeURIComponent(key)}`;
let storeP = null;
const openStore = () => storeP || (storeP = caches.open(STORE).catch(() => null));

// Figuren in meerdere resoluties: eerst de gewone (SCALE), bij inzoomen een scherpere (HI). Zolang de scherpe niet
// klaar is, tekent het spel de beste die er al is. Scherpe beelden nemen veel geheugen: hooguit HI_BIG en HI_FIG pixels.
// (een gsm heeft ook een stap van 3: op de gewone zoom volstaat die, en ze kost de helft van 4)
const HI = (LOW ? [3, 4, 6] : [4, 6]).filter((x) => x > SCALE + 0.5);
// Geheugen voor scherpe beelden, in pixels (gebouwen op 6x zijn groot): de langst niet gebruikte gaan eerst weg.
// Wat de laatste HI_KEEP ms nog getekend werd, gaat nooit weg: anders zouden beelden die samen in beeld staan elkaar
// blijven verdringen (telkens opnieuw laden, en ondertussen wazig). Is alles in gebruik en het geheugen vol, dan
// worden er even geen nieuwe scherpe beelden aangevraagd (full) en tekent het spel de beste die er al is.
// Figuren hebben een eigen deel: zo verdringt een stad vol grote gebouwen de mannetjes niet.
const HI_KEEP = 1500;
const pool = (mpx) => ({ budget: mpx * 1e6, keys: new Set(), px: 0, full: 0 }); // full = tot wanneer geen nieuwe
const HI_BIG = pool(LOW ? 24 : 52);
const HI_FIG = pool(LOW ? 12 : 24);
const poolOf = (key) => (key.startsWith('f|') || key.startsWith('p|critter') ? HI_FIG : HI_BIG);
const hiUse = new Map(); // sleutel -> laatst getekend (performance.now)
// (per beeld opnieuw vooraan zetten hoeft niet: ruim binnen HI_KEEP volstaat)
const touch = (P, key, now) => { if (now - hiUse.get(key) < 300) return; P.keys.delete(key); P.keys.add(key); hiUse.set(key, now); };
// de sleutel van de scherpe versie (x px per wereldpixel); bewaard, want teksten plakken kostte per beeld meer dan het tekenen
const hiKeys = new Map();
function at(key, x) {
  let a = hiKeys.get(key);
  if (!a) hiKeys.set(key, a = []);
  return a[x] || (a[x] = `${key}@${x}`);
}
function dropHi(P, key) {
  if (!P.keys.delete(key)) return;
  hiUse.delete(key);
  const o = cache.get(key);
  if (o && o.cv) P.px -= o.cv.width * o.cv.height + (o.front ? o.front.width * o.front.height : 0);
}
function trimHi(P) {
  const now = performance.now();
  while (P.px > P.budget && P.keys.size > 1) {
    const old = P.keys.values().next().value;
    if (now - (hiUse.get(old) || 0) < HI_KEEP) { P.full = now + 1000; return; }
    dropHi(P, old);
    cache.delete(old);
  }
}

// figuren krijgen een zachte donkere rand (beter leesbaar op het gras); even dik bij elke resolutie
// (enkel nog als de werker geen OffscreenCanvas kent; anders doet de werker dit zelf)
function outlined(cv, scale) {
  const o = document.createElement('canvas');
  o.width = cv.width; o.height = cv.height;
  const g = o.getContext('2d');
  const r = Math.max(1, Math.round(scale * 0.3));
  const dirs = r === 1 ? [[-1, 0], [1, 0], [0, -1], [0, 1]] : [[-r, 0], [r, 0], [0, -r], [0, r], [-r * 0.7, -r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, r * 0.7]];
  for (const [dx, dy] of dirs) g.drawImage(cv, dx, dy);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = 'rgba(24,16,8,0.5)'; g.fillRect(0, 0, o.width, o.height);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(cv, 0, 0);
  return o;
}

// img = canvas of ImageBitmap (beide gaan rechtstreeks in drawImage)
// stored: uit Cache Storage (in het gewone geheugen gedecodeerd); anders deze sessie gemaakt door een werker (of hier)
// front = tweede beeld bij een gebouw met figuren op het erf (meta.life): wat er voor hen staat (yardlife.js, yard.js)
function finish(key, img, meta, stored = false, front = null) {
  const sc = meta.sc || SCALE;
  // lichtpunten: [x, y, 1, ux, vh, zicht] (zie render3d.js); ramen die de kijker niet ziet, vallen weg
  const lights = meta.lights.filter((l) => !(l[4] < 0.2)).map(([x, y, ux = 0, vh = 0, v = 1]) => [x, y, 1, ux, vh, v]);
  cache.set(key, { cv: img, w: img.width / sc, h: img.height / sc, ax: -meta.ox, ay: -meta.oy, lights, anchors: meta.anchors, d3: true, stored, life: meta.life ? readyLife(meta.life) : null, front });
  if (!stored) addWitness(key, img, meta);
  if (key.includes('@')) {
    const P = poolOf(key);
    P.px += img.width * img.height + (front ? front.width * front.height : 0);
    touch(P, key, performance.now());
    trimHi(P);
  }
  ready++;
}

// één beeld uit Cache Storage (al afgewerkt: figuren hebben hun rand al)
async function loadStored(c, key) {
  const r = await c.match(urlOf(key));
  if (!r) return false;
  await show(key, await r.blob(), JSON.parse(r.headers.get('x-meta')));
  return true;
}
async function show(key, blob, meta) {
  const bmp = await createImageBitmap(blob);
  if (meta.fh) { // gebouw en 'wat ervoor staat' zitten samen in één beeld
    const [a, b] = await Promise.all([createImageBitmap(bmp, 0, 0, meta.mw, meta.mh), createImageBitmap(bmp, 0, meta.mh, meta.fw, meta.fh)]);
    bmp.close(); finish(key, a, meta, true, b);
  } else finish(key, bmp, meta, true);
}

// ---------- verloren beelden (zie canvasloss.js) ----------
// Wat een werker deze sessie maakte, kan op de GPU staan en dan leeg raken als de gsm het spel lang op de achtergrond
// hield. Twee 'getuigen' (gebouwen of muren met een pixel die zeker gekleurd is: net boven het ankerpunt staat de gevel)
// tonen of dat gebeurd is. Dan laden we al die beelden opnieuw (uit Cache Storage, waar de werker ze bewaarde).
// Beelden die uit Cache Storage kwamen, blijven goed.
let witnesses = [];
let witnessTries = 0;
function addWitness(key, img, meta) {
  if (witnesses.length >= 2 || witnessTries >= 12 || key.startsWith('f|') || key.includes('@')) return;
  witnessTries++;
  const sc = meta.sc || SCALE;
  const x = -meta.ox * sc; const y = (-meta.oy - 3) * sc;
  if (!blank(img, x, y)) witnesses.push({ key, img, x, y });
}
const witnessGone = () => witnesses.some((w) => cache.get(w.key) && cache.get(w.key).cv === w.img && blank(w.img, w.x, w.y));
addProbe(witnessGone);
onLost(() => {
  if (!witnessGone()) return;
  witnesses = []; witnessTries = 0;
  for (const [k, v] of [...cache]) {
    if (!v || v.stored) continue;
    dropHi(poolOf(k), k);
    cache.delete(k);
  }
});

async function fromStore(key) {
  if (!hasStore) return false;
  try {
    const c = await openStore();
    return c ? await loadStored(c, key) : false;
  } catch { return false; }
}

// ---------- vooraf gemaakte beelden ----------
// scripts/sprites.mjs maakt bij de publicatie de gewone beelden (2 px per wereldpixel) van gebouwen, muren, poorten en bomen: zwaar om te
// rekenen, klein om te downloaden. Een nieuw toestel haalt ze op in plaats van ze zelf te maken. Staat een beeld er niet bij, of lukt het niet, dan
// maakt een werker het, zoals altijd. index.json = de lijst met sleutels; beeld n staat in n.bin: [lengte van de tekst (4 bytes), tekst (x-meta), PNG].
const bakedAt = `/sprites/${SPRITES}/`;
let bakedP = null;
const bakedIndex = () => bakedP || (bakedP = fetch(`${bakedAt}index.json`).then((r) => (r.ok ? r.json() : [])).then((l) => new Map(l.map((k, n) => [k, n]))).catch(() => new Map()));
export function unpackBaked(buf) {
  const n = new DataView(buf).getUint32(0, true);
  return { meta: new TextDecoder().decode(new Uint8Array(buf, 4, n)), png: new Blob([new Uint8Array(buf, 4 + n)], { type: 'image/png' }) };
}
async function fromBaked(key, scale) {
  if (!SPRITES || scale !== 2 || key.includes('@')) return false;
  try {
    const n = (await bakedIndex()).get(key); if (n === undefined) return false;
    const r = await fetch(`${bakedAt}${n}.bin`); if (!r.ok) return false;
    const { meta, png } = unpackBaked(await r.arrayBuffer());
    await show(key, png, JSON.parse(meta));
    // bewaren zoals een zelf gemaakt beeld: volgende keer meteen uit de cache
    if (hasStore) openStore().then((c) => c && c.put(urlOf(key), new Response(png, { headers: { 'content-type': 'image/png', 'x-meta': meta } }))).catch(() => { /* geen plaats: niet erg */ });
    return true;
  } catch { return false; }
}

function toStore(key, cv, meta) {
  if (!hasStore) return;
  cv.toBlob(async (blob) => {
    if (!blob) return;
    try { const c = await openStore(); if (c) await c.put(urlOf(key), new Response(blob, { headers: { 'content-type': 'image/png', 'x-meta': JSON.stringify(meta) } })); } catch { /* geen plaats: niet erg */ }
  }, 'image/png');
}
// oude versies opruimen
if (hasStore) caches.keys().then((ks) => ks.filter((k) => k.startsWith('rvs-3d-') && k !== STORE).forEach((k) => caches.delete(k))).catch(() => {});

// ---------- welke beelden gebruikt het spel? (om ze de volgende keer meteen voor te laden) ----------
const USED_KEY = `rvs-3d-used-${VERSION}-${SCALE}`;
const MAX_USED = LOW ? 900 : 1400;
const MAX_SHARP = LOW ? 400 : 500; // zoveel scherpe beelden van figuren (de laatst gebruikte) onthouden voor de volgende keer
let usedBefore = [];
try { usedBefore = JSON.parse(localStorage.getItem(USED_KEY)) || []; } catch { /* privévenster */ }
// (richtingen naar links zijn op een gsm het spiegelbeeld van rechts, zie LEFT: die van vroeger niet meer laden)
if (LOW) usedBefore = usedBefore.filter((k) => typeof k === 'string' && !(k.startsWith('f|') && /\|d=[234](@|$)/.test(k)));
const usedNow = new Set();
const sharpNow = new Set();
let usedDirty = false;
function saveUsed() {
  if (!usedDirty) return;
  usedDirty = false;
  const list = [...sharpNow].slice(-MAX_SHARP);
  if (sharpNow.size < MAX_SHARP) for (const k of usedBefore) { if (list.length >= MAX_SHARP) break; if (k.includes('@') && !sharpNow.has(k)) list.push(k); }
  for (const k of usedNow) list.push(k);
  for (const k of usedBefore) { if (list.length >= MAX_USED) break; if (!k.includes('@') && !usedNow.has(k)) list.push(k); }
  try { localStorage.setItem(USED_KEY, JSON.stringify(list.slice(0, MAX_USED))); } catch { /* vol of privévenster */ }
}
if (typeof window !== 'undefined') {
  setInterval(saveUsed, 20000);
  addEventListener('pagehide', saveUsed);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveUsed(); });
  // oude lijsten (andere versie of resolutie) opruimen
  try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('rvs-3d-used-') && k !== USED_KEY) localStorage.removeItem(k); } } catch { /* */ }
}

// Bij het opstarten: alles wat vorige keer gebruikt werd in één keer uit de cache halen (een paar tegelijk; het
// decoderen gebeurt buiten de hoofdthread). main.js wacht hier kort op voor het de stad toont.
async function preloadAll(keys, par = 8) {
  const c = await openStore();
  if (!c) return;
  for (const k of keys) addPending(k);
  let i = 0;
  const next = async () => {
    while (i < keys.length) {
      const k = keys[i++];
      try { await loadStored(c, k); } catch { /* beschadigd: wordt opnieuw gemaakt */ }
      delPending(k);
    }
  };
  await Promise.all(Array.from({ length: par }, next));
}
// (een gsm maakt van veel figuren enkel de scherpe versie: die horen er dan meteen bij)
export const preloaded = hasStore && usedBefore.length
  ? preloadAll(usedBefore.filter((k) => typeof k === 'string' && (!k.includes('@') || (LOW && k.startsWith('f|') && !k.endsWith('@6'))))).catch(() => {})
  : Promise.resolve();
// daarna rustig de scherpe figuren van vorige keer: wie meteen inzoomt, ziet ze dan ook meteen scherp
preloaded.then(() => new Promise((ok) => { setTimeout(ok, 1500); })).then(() => {
  const ks = usedBefore.filter((k) => typeof k === 'string' && k.startsWith('f|') && k.includes('@') && !cache.has(k) && !pending.has(k));
  if (hasStore && ks.length) return preloadAll(ks, 2);
  return null;
}).catch(() => {});

// een paar werkers naast elkaar (gebouwen en figuren tegelijk), elk met hun eigen wachtrij
const POOL = typeof navigator !== 'undefined' ? Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1)) : 1;
let workers = [];
function onMsg(e) {
  const m = e.data;
  delPending(m.id);
  const w = e.target;
  if (w) {
    w.busy = Math.max(0, (w.busy || 0) - 1); w.heavy = false;
    if (w.calm) { // (na een klusje van een paar ms hoeft er niet gerust te worden)
      w.calm = false; const now = performance.now(); const ms = Math.min(1500, now - w.t0);
      if (ms > 15) { w.rest = now + ms; setTimeout(pump, ms + 5); }
    }
  }
  pump();
  if (m.error) { console.warn('3D-model mislukt', m.id, m.error); cache.set(m.id, false); return; }
  const meta = { ox: m.ox, oy: m.oy, lights: m.lights, anchors: m.anchors, sc: m.scale, ...(m.life ? { life: m.life, mw: m.mw, mh: m.mh, fw: m.fw, fh: m.fh } : {}) };
  // de werker maakte het beeld zelf af en bewaarde het al
  if (m.bmp) { finish(m.id, m.bmp, meta, false, m.front || null); return; }
  const canvasOf = (data, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer), w, h), 0, 0); return c; };
  let cv = canvasOf(m.data, m.w, m.h);
  if (m.id.startsWith('f|') || m.id.startsWith('p|critter')) cv = outlined(cv, m.scale);
  const front = m.fdata ? canvasOf(m.fdata, m.fw, m.fh) : null;
  finish(m.id, cv, meta, false, front);
  let all = cv;
  if (front) { all = document.createElement('canvas'); all.width = Math.max(m.w, m.fw); all.height = m.h + m.fh; const g = all.getContext('2d'); g.drawImage(cv, 0, 0); g.drawImage(front, 0, m.h); }
  toStore(m.id, all, meta);
}
function ensureWorker() {
  if (workers.length || failed) return;
  try {
    for (let i = 0; i < POOL; i++) {
      const w = new Worker(new URL('./render-worker.js', import.meta.url), { type: 'module' });
      w.onmessage = onMsg;
      w.onerror = () => { failed = true; workers = []; worker = null; };
      workers.push(w);
    }
    worker = workers[0];
  } catch {
    failed = true;
  }
}

// kunnen we 3D-gebouwen maken? (zo niet: gewone tekeningen, met hun eigen schaduw)
export const enabled = () => !failed && typeof Worker !== 'undefined';
export const has = (type) => HAS_3D.has(type) && enabled();
export const readyCount = () => ready;
// is er nog werk bezig (laden uit de cache of renderen)? Dan zegt de beeldsnelheid niets over het toestel.
// (scherpe versies bij het inzoomen tellen niet mee: die komen er tijdens het spelen voortdurend bij)
export const busy = () => basePending.size > 0 && enabled();

// Eigen uitzicht per volk (gebouwen, muren, poorten, grond, bomen, straatversiering): enkel als het seizoen het zegt
// (seasonRules(world).civLook, main.js zet het). Uit = alles zoals vroeger: dezelfde sleutels en dezelfde beelden.
let civLook = false;
export function setCivLook(on) { civLook = !!on; }
// het volk waarvan het eigen uitzicht getoond wordt (null = het gewone uitzicht)
// (de Vikingen hebben altijd hun eigen gebouwen: hun gewone uitzicht was te eentonig, op vraag van de spelers)
export const lookCiv = (civ) => ((civLook || civ === 'vikings') && civ) || null;
// versie van de eigen gebouwen per volk: verhoog ze als enkel dat volk nieuwe modellen krijgt (anders moet elk toestel met een
// nieuwe VERSION alles opnieuw maken)
const OWN_REV = { chinese: 2, turks: 2, egypt: 2, greek: 2, yamato: 2, babylon: 2, persia: 2 };

// Kreeg één soort gebouw nieuwe modellen (bij elk volk)? Verhoog dan enkel dit
const TYPE_REV = { harbor: '|h2' };

// Kreeg elk gebouw een ander model, maar de mensen, bomen en muren niet? Verhoog dan dit (m1: het gelijkvloers op mensenmaat, storey.js)
const BUILD_REV = '|m1';

// Gebouwen met figuren op hun erf: verhoog dit als hun draaiboeken (yardlife.js) veranderen, dan maakt elk toestel enkel die opnieuw
const LIFE_REV = '|y1';

// De sleutels van de beelden (ook voor scripts/sprites.mjs, dat er vooraf maakt)
export const buildKey = ({ type, level, civ, variant, rot, own }) => `${type}|${level}|${civ || ''}|${variant}|${rot}${own ? '|own' + (OWN_REV[civ] || '') : ''}${TYPE_REV[type] || ''}${BUILD_REV}${hasLife(type, civ, own) ? LIFE_REV : ''}`;
export const wallKey = ({ level, m, o, t, v, civ, front }) => `wt|${level}|${m.join('')}|${o.join(',')}|${t}|${v}${civ ? '|' + civ : ''}${front ? '|f' : ''}`;
export const gateKey = ({ level, ax, st, civ }) => `gt|${level}|${ax}|${st}${civ ? '|' + civ : ''}`;
export const propKey = (kind, v) => `p|${kind}|${v}`;

// v: variant voor gebouwen die er anders uitzien volgens de stad (Academie: welke soorten onderzoek klaar zijn)
// need = schermpixels per wereldpixel: bij inzoomen een scherpere versie (zoals bij de figuren)
// rot = richting (0-3 kwartslagen met de klok mee, b.r): elk een eigen beeld
export function get(type, level, civ, id = 0, v = null, need = 0, rot = 0) {
  if (!has(type) || level < 1) return null;
  const variant = type === 'house' ? Math.abs(id) % 3 : v || 0;
  const r = rot & 3;
  const own = !!lookCiv(civ); // eigen gebouwen van het volk (civkit.js) of de gewone stijl van het volk
  const job = { type, level, civ, variant, rot: r, own };
  return tiered(buildKey(job), job, need);
}

// Wachtrij. Voorrang: 0 = gewone beelden, 1 = scherpe figuren die nu in beeld zijn, 2 = scherpe gebouwen en spullen,
// 3 = tussenbeelden. De eerste werker is er voor de figuren (gewoon en scherp): een groot gebouw op 6x kost op een gsm al
// snel een paar seconden, en zolang mag een wandelaar niet wazig blijven. De laatste werker doet eerst de gebouwen: anders
// blijven die wachten tot alle stappen van alle wandelaars klaar zijn. Hooguit 2 opdrachten per werker tegelijk (1 als er een
// zwaar beeld bij zit). Een scherp beeld dat al een tijdje niet meer gevraagd werd (uitgezoomd), valt uit de rij.
// Op een gsm helpt de middelste enkel met wat nog helemaal ontbreekt: drie werkers die lang doorrekenen, nemen de snelle kernen in
// en maken het toestel warm, en dan hapert het spel. Extraatjes (isCalm: de bewegingen op een erf) doet daar enkel de eerste werker, en na elk
// beeld rust hij even lang als hij eraan werkte: ze zijn er dan wat later, maar het toestel blijft koel en het spel vlot.
const queue = new Map();
let pumpT = 0;
const isFig = (key) => key.startsWith('f|') || key.startsWith('p|critter'); // (kleine dieren gaan mee met de figuren)
const isCalm = (q) => LOW && q.pri > 0 && q.pri < 1;
function nextJob(n, held) {
  const now = performance.now();
  const first = n === 0; const last = n > 0 && n === workers.length - 1;
  let got = null; let gp = 9;
  for (const q of queue.values()) {
    if (q.pri && !q.stay && now - q.t > (q.lazy ? 12000 : 2500)) { queue.delete(q.key); delPending(q.key); continue; }
    const fig = isFig(q.key);
    if (held && q.pri && !(first && fig)) continue; // tijdens een gebaar op een gsm: enkel één werker, voor de figuren
    if (first && workers.length > 1 && !fig && q.pri) continue;
    if (LOW && q.pri && !first && !last) continue;
    if (isCalm(q) && (!first || workers[n].busy || now < (workers[n].rest || 0))) continue;
    const p = q.pri + (first && !fig ? 1.5 : last && fig && q.pri ? 1.5 : 0);
    // even dringend: gewone beelden op volgorde, scherpe die nu getekend worden eerst
    if (!got || p < gp || (p === gp && q.pri && q.t > got.t)) { got = q; gp = p; }
  }
  return got;
}
function pump() {
  const held = holdUntil > performance.now();
  workers.forEach((w, n) => {
    while ((w.busy || 0) < 2 && !w.heavy && !w.calm && queue.size) {
      const q = nextJob(n, held);
      if (!q) return;
      const heavy = q.pri > 0 && !isFig(q.key);
      if (heavy && w.busy) return;
      queue.delete(q.key);
      w.busy = (w.busy || 0) + 1; w.heavy = heavy;
      if (isCalm(q)) { w.calm = true; w.t0 = performance.now(); }
      w.postMessage({ id: q.key, scale: q.scale, low: LOW, store: hasStore ? STORE : null, url: urlOf(q.key), ...q.job });
    }
  });
}

// stay = blijft in de rij tot het klaar is, ook als niemand het intussen nog vraagt (stappen op een erf, zie prepareWalk)
function request(key, job, scale = SCALE, pri = 0, stay = false) {
  if (pending.has(key)) { const q = queue.get(key); if (q) { q.t = performance.now(); if (pri < q.pri) q.pri = pri; if (stay) q.stay = true; } return; }
  ensureWorker();
  if (!worker) return;
  addPending(key, pri === 0);
  const t = performance.now(); const wasLazy = lazy;
  fromStore(key).then((hit) => hit || fromBaked(key, scale)).then((hit) => {
    if (hit) { delPending(key); return; }
    queue.set(key, { key, job, scale, pri, t, stay, lazy: wasLazy });
    // alles wat in dit beeld gevraagd wordt eerst verzamelen: dan pas telt de voorrang echt
    if (!pumpT) pumpT = setTimeout(() => { pumpT = 0; pump(); }, 0);
  });
}

// muurstuk op één tegel (wallring.js wallPieces → walls3d.js): anker = midden van de tegel op de grond. civ = volk van de stad.
// front = enkel de borstwering vóór wie op de weergang staat (siegeview.js tekent ze over zijn benen).
export function getWallTile(q, level, need = 0, civ0 = null, front = false) {
  if (!enabled()) return null;
  const civ = lookCiv(civ0); const v = LOW && q.v === 2 ? 1 : q.v || 0; // op een gsm één afwisseling minder
  const wall = { level, m: q.m, o: q.o, t: q.t || 0, v, civ, front };
  return tiered(wallKey(wall), { wall }, need);
}

// poortgebouw in de muur (models3d.js gateScene): niveau van de muur, richting van de muur, stand van de deuren
// (0 dicht .. GATE_STATES open). peekGate geeft enkel wat al klaar is (zonder iets te laten renderen).
export function getGate(level, ax, st, need = 0, civ0 = null) {
  if (!enabled()) return null;
  const civ = lookCiv(civ0);
  const gate = { level, ax, st, civ };
  return tiered(gateKey(gate), { gate }, need);
}
export function peekGate(level, ax, st, civ0 = null) {
  if (!enabled()) return null;
  const civ = lookCiv(civ0);
  return cache.get(gateKey({ level, ax, st, civ })) || null;
}

// figuur (mens of ruiter) in 3D; L = de opties van de getekende figuur
// mode = idle/walk/run/work/atk/die (figmodels.js), f = plaats in de cyclus, 0..8. Hele getallen zijn de gewone beelden; de
// halve (tussenbeelden, FR16) maken de beweging twee keer zo vloeiend. Die komen pas aan de beurt als de gewone klaar zijn, en
// tot dan toont het spel het beeld ervoor.
// need = hoeveel schermpixels per wereldpixel de figuur nu krijgt (zoom x pixeldichtheid x grootte): bepaalt de resolutie
// d = richting waarin de figuur kijkt (0..7, achtsten van een draai in de tegelruimte, zie figures.js octant):
// 0 = +x (rechtsonder op het scherm, de oude richting: zelfde sleutel als vroeger), 1 = naar beneden, 2 = linksonder, ...
// Zolang de gevraagde richting niet klaar is, komt een andere terug die er al is (eerst het spiegelbeeld, dan een buur,
// dan richting 0): figFace zegt welke richting het beeld heeft (figures.js spiegelt het als dat dichter bij d komt).
const FIG_KEYS = ['body', 'leg', 'armor', 'skin', 'helmet', 'hat', 'weapon', 'tool', 'carry', 'team', 'barb', 'look', 'horse', 'plate', 'kit', 'fire', 'roof', 'civ', 'noRider', 'xm'];
export const FR16 = !LOW; // op een gsm of een lichte pc enkel de 8 gewone beelden per cyclus
export let figFace = 0;
// Figuren op een erf (yard.js) zijn een extraatje: enkel hun rustige houding komt vlot, hun bewegingen pas als al het andere klaar is
// (en ze tellen niet mee voor `busy` of voor wat bij de volgende start meteen geladen wordt).
// Op een gsm heeft geen enkele figuur aparte beelden voor de richtingen naar links: die zijn het spiegelbeeld van rechts (figures.js
// drawFaced). Zonder dat maakte een gsm alleen al voor de dorpelingen duizenden beelden: minutenlang rekenen, warm en haperen.
export const LEFT = [0, 1, 0, 7, 6, 5, 6, 7];
let lazy = false;
export function setLazy(on) { lazy = !!on; }
// Een hele beweging (8 beelden) van een figuur op een erf in de richtingen dirs: klaar (true) of aanvragen? Wie zijn stappen nog niet
// heeft, mag niet van zijn plaats (yard.js): anders schuift een stilstaand mannetje over de grond. De gewone versie, want die blijft
// altijd in het geheugen; ze gaat voor op alle scherpe beelden en valt niet uit de rij. Eerst wat ze ter plaatse doen (weinig beelden,
// en je ziet meteen leven), dan het stappen.
export function prepare(kind, o, mode, dirs) {
  if (!enabled()) return true;
  const Q = outfit(kind, o); const { L } = Q; let ok = true;
  for (const d0 of dirs) {
    const d = LOW ? LEFT[d0] : d0;
    for (let f = 0; f < 8; f++) {
      const key = Q.key(mode, f, d); if (cache.has(key)) continue;
      ok = false; if (!pending.has(key)) soft.add(key);
      request(key, { fig: { kind, L, mode, f, d } }, SCALE, mode === 'walk' ? 0.6 : 0.5, true);
    }
  }
  return ok;
}
// Eén uitrusting: haar opties (L) en de sleutels van al haar beelden. Ze blijven bewaard: getFig loopt voor elke figuur in elk beeld.
const outfits = new Map();
class Outfit {
  constructor(kind, o, rest) {
    this.head = `f|${kind}|`; this.rest = rest; this.L = {}; this.k = {};
    for (const k of FIG_KEYS) { const v = o[k]; if (v !== undefined && v !== null && v !== false && v !== '') this.L[k] = v; }
  }

  // f = 0..8 in halve stappen, d = 0..7
  key(mode, f, d) {
    const a = this.k[mode] || (this.k[mode] = []); const i = f * 16 + d;
    return a[i] || (a[i] = this.head + mode + f + this.rest + (d ? `|d=${d}` : ''));
  }
}
function outfit(kind, o) {
  let rest = '';
  for (const k of FIG_KEYS) { const v = o[k]; if (v !== undefined && v !== null && v !== false && v !== '') rest += `|${k}=${v}`; }
  const id = kind + rest; let Q = outfits.get(id);
  if (!Q) outfits.set(id, Q = new Outfit(kind, o, rest));
  return Q;
}
export function getFig(kind, o, mode, f, need = 0, d = 0) {
  if (!enabled() || o.thumb) return null;
  const Q = outfit(kind, o); const { L } = Q;
  d = ((d | 0) % 8 + 8) % 8;
  if (LOW) d = LEFT[d];
  const job = (n) => ({ fig: { kind, L, mode, f: n, d } });
  const f0 = mode === 'idle' ? 0 : Math.floor(f); // stilstaan: de ademhaling (1-7) is een extraatje
  const now = performance.now();
  const tier = tierOf(need); // 0 = de gewone versie volstaat
  // op een gsm meteen de scherpe versie maken in plaats van eerst de gewone (dat was elk beeld twee keer), behalve de zwaarste
  const direct = LOW && tier > 0 && tier <= 4;
  const key = Q.key(mode, f0, d);
  figFace = d;

  // een beweging van iemand op een erf: eerst zijn rustige houding in deze richting, de rest als de werkers niets anders te doen hebben
  const ask = (k, j) => {
    if (!lazy) { request(k, j); return; }
    const later = (key2, j2, pri) => { if (!pending.has(key2)) soft.add(key2); request(key2, j2, SCALE, pri); };
    const ik = Q.key('idle', 0, d); if (!cache.has(ik)) later(ik, { fig: { kind, L, mode: 'idle', f: 0, d } }, 0.4);
    if (k !== ik) later(k, j, 0.7);
  };
  const got = best(key, tier, now);
  if ((!lazy || mode === 'idle') && !usedNow.has(key) && (!tier || cache.has(key))) { usedNow.add(key); usedDirty = true; }
  const sc = got ? got.cv.width / got.w : 0;
  const cycle = mode !== 'idle' && mode !== 'die' && mode !== 'dead' && mode !== 'lie' && !(LOW && mode === 'graze' && kind === 's'); // (grazend schaap op een gsm: 2 beelden, geen 8)
  if (!tier) {
    if (!cache.has(key) && !(got && sc < need * 2)) ask(key, job(f0));
  } else if (sc < tier - 0.5 && cache.get(at(key, tier)) !== false && !(HI_FIG.full > now)) {
    // scherpe versie: dit beeld eerst, en meteen ook de rest van de beweging in deze richting
    const hk = at(key, tier);
    if (!pending.has(hk) && cycle) for (let n = 1; n < 8; n++) { const k = Q.key(mode, (f0 + n) & 7, d); if (!has3(k, tier)) request(at(k, tier), job((f0 + n) & 7), tier, lazy ? 1.5 : 1); }
    request(hk, job(f0), tier, lazy ? (mode === 'idle' ? 1.1 : 1.5) : direct && !got ? 0 : 1);
  }
  const enough = Math.min(need, need * needK) * SHARP; // (needK < 1: het canvas is fijner dan de beelden hoeven te zijn)
  if (got && (!tier || sc >= enough)) {
    if (tier && (!lazy || mode === 'idle')) { const k = at(key, Math.round(sc)); if (!sharpNow.has(k) && hiUse.has(k)) { sharpNow.add(k); usedDirty = true; } }
    if (f !== f0) { // tussenbeeld: enkel als het minstens zo scherp is als het gewone (anders flikkert de figuur)
      const k0 = Q.key(mode, f, d); const hk = tier ? at(k0, tier) : k0;
      const half = cache.get(hk);
      if (half) { if (tier) touch(HI_FIG, hk, now); if (half.cv.width / half.w >= sc * 0.95) return half; }
      else if (half === undefined && sc >= tier - 0.5 && queue.size <= 60 && !(tier && HI_FIG.px > HI_FIG.budget * 0.65)) { if (!tier) soft.add(hk); request(hk, job(f), tier || SCALE, 3); }
    }
    return got;
  }

  // Dit beeld is er nog niet (of enkel wazig). Liever een ander scherp beeld van dezelfde figuur: een buur in de beweging,
  // het spiegelbeeld, of de richting ernaast (hij draait dan een tel later). Pas daarna het wazige.
  // Wie zich verplaatst, mag hooguit één stap verschillen: met telkens hetzelfde scherpe beeld lijkt hij te schuiven. Ook op een erf:
  // daar gaat het om de beweging, dus liever even wazig dan bevroren.
  const moving = mode === 'walk' || mode === 'run' || (lazy && mode !== 'idle');
  const ok = (o) => o && (!tier || o.cv.width / o.w >= enough);
  if (tier && mode !== 'die') {
    for (const e of [d, (10 - d) % 8, (d + 1) % 8, (d + 7) % 8]) {
      for (const dd of moving ? [0, 1, 7] : cycle ? [0, 1, 7, 2, 6, 3, 5, 4] : [0]) {
        const o = best(Q.key(mode, (f0 + dd) & 7, e), tier, now);
        if (ok(o)) { figFace = e; return o; }
      }
    }
  }
  // op een erf, en de beweging is er nog helemaal niet: zijn rustige houding (behalve wie stapt: die zou schuiven)
  if (!got && tier && lazy && mode !== 'walk' && mode !== 'idle') {
    const ik = Q.key('idle', 0, d); const o = best(ik, tier, now);
    if (ok(o)) return o;
    if (!(HI_FIG.full > now)) request(at(ik, tier), { fig: { kind, L, mode: 'idle', f: 0, d } }, tier, 1.1);
  }
  if (got) return got;
  // er is nog niets van dit beeld: de gewone versie is het snelst klaar
  // (op een gsm komt meteen de scherpe, behalve als haar geheugen vol is of als ze mislukte)
  if (tier && !cache.has(key) && !(direct && !lazy && pending.has(at(key, tier)))) ask(key, job(f0));
  const near = (e) => {
    const b = (m, n) => best(Q.key(m, n, e), tier, now);
    if (mode === 'die') { for (let n = f0 - 1; n >= 0; n--) { const a = b('die', n); if (a) return a; } return null; }
    for (let dd = 1; dd < 4; dd++) {
      const a = b(mode, (f0 + dd) & 7) || b(mode, (f0 + 8 - dd) & 7);
      if (a) return a;
    }
    if (mode === 'run') { const a = b('walk', f0); if (a) return a; }
    if (mode !== 'idle') return b('idle', 0) || b(mode, (f0 + 4) & 7);
    return null;
  };
  const a = near(d);
  if (a || !d) return a;
  for (const e of [(10 - d) % 8, (d + 1) % 8, (d + 7) % 8, 0]) {
    if (e === d) continue;
    const b = best(Q.key(mode, f0, e), tier, now);
    if (b) { figFace = e; return b; }
  }
  figFace = 0;
  return near(0);
}

// Scherp genoeg om te tonen: minstens dit deel van de schermresolutie (4x op een scherm van 6 = nog altijd mooi).
const SHARP = 0.6;
// Een stilstaande kaart mag scherper getekend worden dan een bewegende (cam.quality en cam.qStill in iso.js). De resolutie van
// de beelden volgt altijd de scherpste van de twee: anders zou elke veeg over het scherm andere versies laten maken.
let needK = 1;
export function setNeedScale(k) { needK = k > 0 ? k : 1; }
// welke scherpe versie hoort bij deze grootte op het scherm? De kleinste die volstaat (anders de grootste); 0 = de gewone
function tierOf(need) {
  const n = need * needK;
  if (!HI.length || !(n > SCALE * 1.2)) return 0;
  return HI.find((x) => x >= n * 0.85) || HI[HI.length - 1];
}
const has3 = (key, tier) => { for (const x of HI) if (x >= tier && cache.get(at(key, x))) return true; return false; };
// het beste beeld dat er al is voor deze resolutie: de gevraagde versie, een scherpere, anders de scherpste daaronder
function best(key, tier, now) {
  if (tier) {
    const i0 = HI.indexOf(tier);
    for (let n = 0; n < HI.length; n++) {
      const i = n < HI.length - i0 ? i0 + n : HI.length - 1 - n;
      const k = at(key, HI[i]); const o = cache.get(k);
      if (o) { touch(poolOf(k), k, now); return o; }
    }
    return cache.get(key) || null;
  }
  const o = cache.get(key);
  if (o) return o;
  for (const x of HI) { const k = at(key, x); const q = cache.get(k); if (q) { touch(poolOf(k), k, now); return q; } }
  return null;
}

// Tijdens een gebaar (knijpen, slepen) op een gsm geen nieuwe scherpe versies aanvragen: bij elke tussenstap van het
// zoomen zouden de werkers zware beelden beginnen te renderen, en die nemen de snelle kernen in terwijl het spel net vlot
// moet tekenen. Na het gebaar (hold weer false) vraagt het volgende beeld ze vanzelf aan.
// (vervalt vanzelf na 400 ms als niemand het nog vraagt, bv. na een wissel naar de wereldkaart midden in een gebaar)
let holdUntil = 0;
export function setHold(on) {
  const was = holdUntil;
  holdUntil = on ? performance.now() + 400 : 0;
  if (was && !on) pump(); // het gebaar is klaar: verder met wat wachtte
}

// De gewone versie, en bij inzoomen een scherpere (de beste die er al is, tot de gevraagde klaar is).
function tiered(key, job, need) {
  const s = cache.get(key);
  if (s === undefined) request(key, job);
  if (!usedNow.has(key)) { usedNow.add(key); usedDirty = true; }
  const tier = tierOf(need);
  if (!tier || !s) return s || null;
  const now = performance.now();
  const hk = at(key, tier);
  if (cache.get(hk) === undefined && !has3(key, tier) && !(holdUntil > now) && !(HI_BIG.full > now)) request(hk, job, tier, 2);
  return best(key, tier, now);
}

// spullen in en rond de stad (propmodels.js): lantaarn, put, tonnen, kar, rots, stronk, ...; met hun eigen slagschaduw
export function getProp(kind, v = 0, need = 0) {
  if (!enabled() || !HAS_PROP.has(kind)) return null;
  // bomen in twee lagen zijn dubbel zo breed: op een gsm hooguit 4x, dan nemen ze niet meer geheugen dan één laag op 6x
  // (en een boot is een groot model met bemanning: scherper dan 4x kost een gsm te veel tijd)
  if ((kind === 'sway' || kind === 'ship') && LOW) need = Math.min(need, 4.5 / needK);
  if (kind === 'critter') return getCritter(v, need);
  return tiered(propKey(kind, v), { prop: { kind, v } }, need);
}

// Dieren (critters3d.js) zijn een extraatje, zoals de figuren op een erf: ze tellen niet mee voor `busy` en komen na al het andere. Op een
// gsm meteen in één maat (hooguit 4x) in plaats van eerst gewoon en dan scherp: half zoveel werk.
function getCritter(v, need) {
  if (LOW) need = Math.min(need, 4.5 / needK);
  const key = `p|critter|${v}`; const job = { prop: { kind: 'critter', v } }; const tier = tierOf(need); const now = performance.now(); const hold = holdUntil > now || HI_FIG.full > now;
  const ask = (k, scale, pri) => { if (cache.get(k) !== undefined) return; if (!pending.has(k)) soft.add(k); request(k, job, scale, pri); };
  if (LOW && tier) { if (!hold && !has3(key, tier)) ask(at(key, tier), tier, 0.6); } else { ask(key, SCALE, 0.6); if (tier && cache.get(key) && !hold && !has3(key, tier)) ask(at(key, tier), tier, 1.6); }
  if (cache.get(key) && !usedNow.has(key)) { usedNow.add(key); usedDirty = true; }
  return best(key, tier, now);
}

// hetzelfde, maar enkel als het beeld er al is (vraagt niets aan)
export function peekProp(kind, v = 0, need = 0) { if (LOW) need = Math.min(need, 4.5 / needK); const key = `p|${kind}|${v}`; return best(key, tierOf(need), performance.now()); }

// voor metingen in de console: wat er klaar is en wat nog wacht
export const stats = () => ({ ready, cached: cache.size, hi: HI_BIG.keys.size, hiMpx: Math.round(HI_BIG.px / 1e5) / 10, full: HI_BIG.full > performance.now(), figs: HI_FIG.keys.size, figMpx: Math.round(HI_FIG.px / 1e5) / 10, figFull: HI_FIG.full > performance.now(), pending: pending.size, queued: queue.size, workers: workers.length, scale: SCALE, low: LOW, witnesses: witnesses.map((w) => w.key), witnessTries });
