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
import { onLost, addProbe, blank } from './canvasloss.js';

const SCALE = typeof window !== 'undefined' && (window.devicePixelRatio || 1) > 1.5 && window.innerWidth > 900 ? 3 : 2;
const cache = new Map();
// sleutels die geladen of gerenderd worden; basePending = hoeveel daarvan gewone (geen scherpe '@') versies zijn
const pending = new Set();
let basePending = 0;
// (tussenbeelden van een beweging, `soft`, tellen ook niet mee: zonder hen toont het spel gewoon het beeld ervoor)
const soft = new Set();
const addPending = (k) => { if (!pending.has(k)) { pending.add(k); if (!k.includes('@') && !soft.has(k)) basePending++; } };
const delPending = (k) => { if (pending.delete(k) && !k.includes('@') && !soft.delete(k)) basePending--; };
let worker = null;
let failed = false;
let ready = 0;
const LOW = typeof window !== 'undefined' && (window.innerWidth < 800 || (navigator.hardwareConcurrency || 8) <= 4 || /Android/i.test(navigator.userAgent || ''));
// eenmaal gerenderde gebouwen bewaren in de browser (Cache Storage), zodat dat maar één keer gebeurt.
// Verhoog VERSION als de modellen of de renderer veranderen. (10: figuren worden mét hun rand bewaard; 11: grotere gebouwen)
const VERSION = 25; // 25: Vikingen met een eigen bouwstijl (vikings3d.js), metselwerk dat rond een toren loopt; 24: 3D-bomen met blad en naalden, nieuwe daken, metselwerk en akkers; 23: mensen en dieren die echt stappen, lopen en vallen (gaits.js); 13: gildehuis met trapgevel vanaf niveau 1; 14: nieuwe renderer (reliëf, metaal, halfschaduw); 15: figuren met echte lichaamsvormen; 16: Adelshof 2x2, kathedraal en monument 3x3; 17: gebouwen in 4 richtingen, grote gebouwen hoger, figuren en vlaggen gedetailleerder; 18: elke kant van een gebouw afgewerkt (ramen achteraan, wonderen rondom); 19: Chinezen, Turken en Vikingen; 20: ramen als lichtpunt met hun vorm en zichtbaarheid (nacht); 21: eigen gebouwen, muren en poorten per volk; 22: wild per volk
const STORE = 'rvs-3d-v' + VERSION;
const hasStore = typeof caches !== 'undefined' && typeof window !== 'undefined' && window.isSecureContext;
const urlOf = (key) => `/__3d/${VERSION}/${SCALE}/${encodeURIComponent(key)}`;
let storeP = null;
const openStore = () => storeP || (storeP = caches.open(STORE).catch(() => null));

// Figuren in meerdere resoluties: eerst de gewone (SCALE), bij inzoomen een scherpere (HI). Zolang de scherpe niet
// klaar is, tekent het spel de beste die er al is. Scherpe beelden nemen veel geheugen: hooguit HI_BUDGET pixels.
const HI = [4, 6].filter((x) => x > SCALE + 0.5);
// geheugen voor scherpe beelden, in pixels (gebouwen op 6x zijn groot): de langst niet gebruikte gaan eerst weg.
// Wat de laatste HI_KEEP ms nog getekend werd, gaat nooit weg: anders zouden beelden die samen in beeld staan elkaar
// blijven verdringen (telkens opnieuw laden, en ondertussen wazig). Is alles in gebruik en het geheugen vol, dan
// worden er even geen nieuwe scherpe beelden aangevraagd (hiFull) en tekent het spel de beste die er al is.
const HI_BUDGET = (LOW ? 26 : 56) * 1e6;
const HI_KEEP = 1500;
const hiKeys = new Set();
const hiUse = new Map(); // sleutel -> laatst getekend (performance.now)
let hiPx = 0;
let hiFull = 0; // tot wanneer er geen nieuwe scherpe beelden aangevraagd worden
function trimHi() {
  const now = performance.now();
  while (hiPx > HI_BUDGET && hiKeys.size > 1) {
    const old = hiKeys.values().next().value;
    if (now - (hiUse.get(old) || 0) < HI_KEEP) { hiFull = now + 1000; return; }
    hiKeys.delete(old); hiUse.delete(old);
    const o = cache.get(old);
    if (o && o.cv) hiPx -= o.cv.width * o.cv.height;
    cache.delete(old);
  }
}

// figuren krijgen een zachte donkere rand (beter leesbaar op het gras); even dik bij elke resolutie
// (enkel nog als de werker geen OffscreenCanvas kent; anders doet de werker dit zelf)
function outlined(cv, scale) {
  const o = document.createElement('canvas');
  o.width = cv.width; o.height = cv.height;
  const g = o.getContext('2d');
  const r = Math.max(1, Math.round(scale / 2));
  const dirs = r === 1 ? [[-1, 0], [1, 0], [0, -1], [0, 1]] : [[-r, 0], [r, 0], [0, -r], [0, r], [-r * 0.7, -r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, r * 0.7]];
  for (const [dx, dy] of dirs) g.drawImage(cv, dx, dy);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = 'rgba(24,16,8,0.55)'; g.fillRect(0, 0, o.width, o.height);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(cv, 0, 0);
  return o;
}

// img = canvas of ImageBitmap (beide gaan rechtstreeks in drawImage)
// stored: uit Cache Storage (in het gewone geheugen gedecodeerd); anders deze sessie gemaakt door een werker (of hier)
function finish(key, img, meta, stored = false) {
  const sc = meta.sc || SCALE;
  // lichtpunten: [x, y, 1, ux, vh, zicht] (zie render3d.js); ramen die de kijker niet ziet, vallen weg
  const lights = meta.lights.filter((l) => !(l[4] < 0.2)).map(([x, y, ux = 0, vh = 0, v = 1]) => [x, y, 1, ux, vh, v]);
  cache.set(key, { cv: img, w: img.width / sc, h: img.height / sc, ax: -meta.ox, ay: -meta.oy, lights, anchors: meta.anchors, d3: true, stored });
  if (!stored) addWitness(key, img, meta);
  if (key.includes('@')) {
    hiKeys.add(key);
    hiUse.set(key, performance.now());
    hiPx += img.width * img.height;
    trimHi();
  }
  ready++;
}

// één beeld uit Cache Storage (al afgewerkt: figuren hebben hun rand al)
async function loadStored(c, key) {
  const r = await c.match(urlOf(key));
  if (!r) return false;
  const meta = JSON.parse(r.headers.get('x-meta'));
  const bmp = await createImageBitmap(await r.blob());
  finish(key, bmp, meta, true);
  return true;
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
    cache.delete(k);
    if (hiKeys.delete(k)) { hiUse.delete(k); hiPx -= v.cv.width * v.cv.height; }
  }
});

async function fromStore(key) {
  if (!hasStore) return false;
  try {
    const c = await openStore();
    return c ? await loadStored(c, key) : false;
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
const MAX_USED = 1400;
let usedBefore = [];
try { usedBefore = JSON.parse(localStorage.getItem(USED_KEY)) || []; } catch { /* privévenster */ }
const usedNow = new Set();
let usedDirty = false;
function saveUsed() {
  if (!usedDirty) return;
  usedDirty = false;
  const list = [...usedNow];
  for (const k of usedBefore) { if (list.length >= MAX_USED) break; if (!usedNow.has(k)) list.push(k); }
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
async function preloadAll(keys) {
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
  await Promise.all(Array.from({ length: 8 }, next));
}
export const preloaded = hasStore && usedBefore.length
  ? preloadAll(usedBefore.filter((k) => typeof k === 'string' && !k.includes('@'))).catch(() => {})
  : Promise.resolve();

// een paar werkers naast elkaar (gebouwen en figuren tegelijk), elk met hun eigen wachtrij
const POOL = typeof navigator !== 'undefined' ? Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1)) : 1;
let workers = [];
function onMsg(e) {
  const m = e.data;
  delPending(m.id);
  if (e.target) e.target.busy = Math.max(0, (e.target.busy || 0) - 1);
  pump();
  if (m.error) { console.warn('3D-model mislukt', m.id, m.error); cache.set(m.id, false); return; }
  const meta = { ox: m.ox, oy: m.oy, lights: m.lights, anchors: m.anchors, sc: m.scale };
  // de werker maakte het beeld zelf af en bewaarde het al
  if (m.bmp) { finish(m.id, m.bmp, meta); return; }
  let cv = document.createElement('canvas');
  cv.width = m.w; cv.height = m.h;
  cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.data.buffer), m.w, m.h), 0, 0);
  if (m.id.startsWith('f|')) cv = outlined(cv, m.scale);
  finish(m.id, cv, meta);
  toStore(m.id, cv, meta);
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
export const busy = () => basePending > 0 && enabled();

// Eigen uitzicht per volk (gebouwen, muren, poorten, grond, bomen, straatversiering): enkel als het seizoen het zegt
// (seasonRules(world).civLook, main.js zet het). Uit = alles zoals vroeger: dezelfde sleutels en dezelfde beelden.
let civLook = false;
export function setCivLook(on) { civLook = !!on; }
// het volk waarvan het eigen uitzicht getoond wordt (null = het gewone uitzicht)
// (de Vikingen hebben altijd hun eigen gebouwen: hun gewone uitzicht was te eentonig, op vraag van de spelers)
export const lookCiv = (civ) => ((civLook || civ === 'vikings') && civ) || null;

// v: variant voor gebouwen die er anders uitzien volgens de stad (Academie: welke soorten onderzoek klaar zijn)
// need = schermpixels per wereldpixel: bij inzoomen een scherpere versie (zoals bij de figuren)
// rot = richting (0-3 kwartslagen met de klok mee, b.r): elk een eigen beeld
export function get(type, level, civ, id = 0, v = null, need = 0, rot = 0) {
  if (!has(type) || level < 1) return null;
  const variant = type === 'house' ? Math.abs(id) % 3 : v || 0;
  const r = rot & 3;
  const own = !!lookCiv(civ); // eigen gebouwen van het volk (civkit.js) of de gewone stijl van het volk
  return tiered(`${type}|${level}|${civ || ''}|${variant}|${r}${own ? '|own' : ''}`, { type, level, civ, variant, rot: r, own }, need);
}

// Wachtrij: gebouwen en gewone figuren eerst (pri 0), scherpe figuren daarna (pri 1). Hooguit 2 opdrachten per werker
// tegelijk, zodat nieuwe dingen niet achter een lange rij scherpe beelden moeten wachten. Een scherp beeld dat al een
// tijdje niet meer gevraagd werd (weer uitgezoomd), valt uit de rij.
const queue = new Map();
function pump() {
  const now = performance.now();
  for (const w of workers) {
    while ((w.busy || 0) < 2 && queue.size) {
      let best = null;
      for (const q of queue.values()) {
        if (q.pri && now - q.t > 2500) { queue.delete(q.key); delPending(q.key); continue; }
        if (!best || q.pri < best.pri) best = q;
        if (!best.pri) break;
      }
      if (!best) return;
      queue.delete(best.key);
      w.busy = (w.busy || 0) + 1;
      w.postMessage({ id: best.key, scale: best.scale, low: LOW, store: hasStore ? STORE : null, url: urlOf(best.key), ...best.job });
    }
  }
}

function request(key, job, scale = SCALE, pri = 0) {
  if (pending.has(key)) { const q = queue.get(key); if (q) q.t = performance.now(); return; }
  ensureWorker();
  if (!worker) return;
  addPending(key);
  fromStore(key).then((hit) => {
    if (hit) { delPending(key); return; }
    queue.set(key, { key, job, scale, pri, t: performance.now() });
    pump();
  });
}

// stuk stadsmuur: anker = midden van het stuk op de grond
// civ = volk van de stad: elk volk heeft zijn eigen muur (civwalls.js)
export function getWall(seg, level, hPx, need = 0, civ0 = null) {
  if (!enabled()) return null;
  const civ = lookCiv(civ0);
  const dx = Math.round((seg.x1 - seg.x0) * 100) / 100; const dy = Math.round((seg.y1 - seg.y0) * 100) / 100;
  const h = Math.round((hPx / 39.19) * 100) / 100;
  return tiered(`wall|${level}|${dx}|${dy}|${h}|${seg.tower ? 1 : 0}${civ ? '|' + civ : ''}`, { wall: { dx, dy, h, level, tower: !!seg.tower, civ } }, need);
}

// poortgebouw in de muur (models3d.js gateScene): niveau van de muur, richting van de muur, stand van de deuren
// (0 dicht .. GATE_STATES open). peekGate geeft enkel wat al klaar is (zonder iets te laten renderen).
export function getGate(level, ax, st, need = 0, civ0 = null) {
  if (!enabled()) return null;
  const civ = lookCiv(civ0);
  return tiered(`gate|${level}|${ax}|${st}${civ ? '|' + civ : ''}`, { gate: { level, ax, st, civ } }, need);
}
export function peekGate(level, ax, st, civ0 = null) {
  if (!enabled()) return null;
  const civ = lookCiv(civ0);
  return cache.get(`gate|${level}|${ax}|${st}${civ ? '|' + civ : ''}`) || null;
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
const FIG_KEYS = ['body', 'leg', 'armor', 'skin', 'helmet', 'hat', 'weapon', 'tool', 'carry', 'team', 'barb', 'look', 'horse', 'plate', 'kit', 'fire', 'roof', 'civ'];
export const FR16 = !LOW; // op een gsm of een lichte pc enkel de 8 gewone beelden per cyclus
export let figFace = 0;
export function getFig(kind, o, mode, f, need = 0, d = 0) {
  if (!enabled() || o.thumb) return null;
  let rest = '';
  const L = {};
  for (const k of FIG_KEYS) { const v = o[k]; if (v !== undefined && v !== null && v !== false && v !== '') { L[k] = v; rest += `|${k}=${v}`; } }
  d = ((d | 0) % 8 + 8) % 8;
  const head = `f|${kind}|`;
  const dk = d ? `|d=${d}` : '';
  figFace = d;
  const job = (n) => ({ fig: { kind, L, mode, f: n, d } });
  const f0 = mode === 'idle' ? 0 : Math.floor(f); // stilstaan: de ademhaling (1-7) is een extraatje
  let got = null;
  const main = tiered(head + mode + f0 + rest + dk, job(f0), need);
  if (main) {
    got = main;
    // de scherpe versie van dit beeld is nog onderweg, maar die van een buur is er al: liever die (anders flikkert het)
    if (mode !== 'idle' && mode !== 'die' && HI.length && need > SCALE * 1.2 && main.cv.width / main.w < SCALE + 0.5) {
      const tier = HI.find((x) => x >= need * 0.85) || HI[HI.length - 1];
      for (const n of [f0 + 7, f0 + 1]) { const q = cache.get(`${head}${mode}${n & 7}${rest}${dk}@${tier}`); if (q) return q; }
    }
    if (f !== f0) {
      // tussenbeeld: enkel als het minstens zo scherp is als het gewone (anders flikkert de figuur tussen scherp en wazig)
      const half = tiered(head + mode + f + rest + dk, job(f), need, true);
      if (half && half.w && half.cv.width / half.w >= main.cv.width / main.w * 0.95) got = half;
    }
    return got;
  }
  // nog niet klaar: een ander beeld van dezelfde figuur (eerst dezelfde beweging, dan stilstaand), zo hoeft het spel
  // de figuur niet eerst in 2D te tekenen; daarna hetzelfde in de oude richting (0)
  const near = (sfx) => {
    if (mode === 'die') { for (let n = f0 - 1; n >= 0; n--) { const a = cache.get(head + 'die' + n + rest + sfx); if (a) return a; } return null; }
    for (let dd = 1; dd < 4; dd++) {
      const a = cache.get(head + mode + ((f0 + dd) & 7) + rest + sfx) || cache.get(head + mode + ((f0 + 8 - dd) & 7) + rest + sfx);
      if (a) return a;
    }
    if (mode === 'run') { const a = cache.get(head + 'walk' + f0 + rest + sfx); if (a) return a; }
    if (mode !== 'idle') return cache.get(head + 'idle0' + rest + sfx) || cache.get(head + mode + ((f0 + 4) & 7) + rest + sfx) || null;
    return null;
  };
  const a = near(dk);
  if (a || !d) return a;
  for (const e of [(10 - d) % 8, (d + 1) % 8, (d + 7) % 8, 0]) {
    if (e === d) continue;
    const sfx = e ? `|d=${e}` : '';
    const b = cache.get(head + mode + f0 + rest + sfx);
    if (b) { figFace = e; return b; }
  }
  figFace = 0;
  return near('');
}

// Tijdens een gebaar (knijpen, slepen) op een gsm geen nieuwe scherpe versies aanvragen: bij elke tussenstap van het
// zoomen zouden de werkers zware beelden beginnen te renderen, en die nemen de snelle kernen in terwijl het spel net vlot
// moet tekenen. Na het gebaar (hold weer false) vraagt het volgende beeld ze vanzelf aan.
// (vervalt vanzelf na 400 ms als niemand het nog vraagt, bv. na een wissel naar de wereldkaart midden in een gebaar)
let holdUntil = 0;
export function setHold(on) { holdUntil = on ? performance.now() + 400 : 0; }

// de gewone versie, en bij inzoomen een scherpere (de beste die er al is, tot de gevraagde klaar is)
// extra = een tussenbeeld: achteraan in de wachtrij, en niet mee in de lijst om bij de start voor te laden
function tiered(key, job, need, extra = false) {
  const s = cache.get(key);
  if (s === undefined) { if (extra && !pending.has(key)) { if (queue.size > 60) return null; soft.add(key); } request(key, job, SCALE, extra ? 2 : 0); }
  if (!extra && !usedNow.has(key)) { usedNow.add(key); usedDirty = true; }
  if (!HI.length || !(need > SCALE * 1.2) || s === false || !s) return s || null;
  // scherpere versie: de kleinste die volstaat (anders de grootste)
  const tier = HI.find((x) => x >= need * 0.85) || HI[HI.length - 1];
  const hk = `${key}@${tier}`;
  const h = cache.get(hk);
  const now = performance.now();
  if (h) { hiKeys.delete(hk); hiKeys.add(hk); hiUse.set(hk, now); return h; }
  if (h === false) return s;
  if (h === undefined && !(holdUntil && now < holdUntil) && !(hiFull > now) && !(extra && (queue.size > 60 || hiPx > HI_BUDGET * 0.65))) request(hk, job, tier, extra ? 3 : 1);
  for (let i = HI.indexOf(tier) - 1; i >= 0; i--) {
    const lk = `${key}@${HI[i]}`; const lo = cache.get(lk);
    if (lo) { hiKeys.delete(lk); hiKeys.add(lk); hiUse.set(lk, now); return lo; }
  }
  return s;
}

// spullen in en rond de stad (propmodels.js): lantaarn, put, tonnen, kar, rots, stronk, ...; met hun eigen slagschaduw
export function getProp(kind, v = 0, need = 0) {
  if (!enabled() || !HAS_PROP.has(kind)) return null;
  return tiered(`p|${kind}|${v}`, { prop: { kind, v } }, need);
}

// voor metingen in de console: wat er klaar is en wat nog wacht
export const stats = () => ({ ready, cached: cache.size, hi: hiKeys.size, hiMpx: Math.round(hiPx / 1e5) / 10, full: hiFull > performance.now(), pending: pending.size, queued: queue.size, workers: workers.length, scale: SCALE, low: LOW, witnesses: witnesses.map((w) => w.key), witnessTries });
