// Mensen en ruiters: getekend met armen, gereedschap, schilden in teamkleur en een donkere omlijning.
// Elk animatiebeeld wordt één keer getekend en daarna gecachet: per beeld is een figuur dan één kopie.
// Coördinaten: voeten op (0, 0), de figuur kijkt naar rechts; 1 eenheid = 1 wereldpixel bij s = 1.

const TAU = Math.PI * 2;
const FR = 8; // animatiebeelden per stap- of werkcyclus

const SKIN = ['#f1c9a0', '#e0ac7e', '#c98e5f', '#8d5a3b'];
const HAIR = ['#6b4a2b', '#3b2a1a', '#a0703c', '#1f1a16'];
const IRON = '#9aa3ad';
const WOOD = '#7a5129';

function rgb(h) {
  if (h.startsWith('rgb')) return h.match(/\d+/g).slice(0, 3).map(Number);
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex, amt) {
  const [r, g, b] = rgb(hex);
  const t = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  const f = (c) => Math.round(c + (t - c) * p);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

import * as S3 from './sprite3d.js';
import { onLost } from './canvasloss.js';
import { SWORD_ARM, SWORD_ROT, SPEAR_X } from './figmodels.js';
import { MAN } from './gaits.js';

// ---------- cache ----------

const cache = new Map();
const MAX_SPRITES = 2400;
onLost(() => cache.clear()); // bewaarde tekeningen leeg (zie canvasloss.js)

// resolutie van de sprite afstemmen op hoe groot de figuur nu op het scherm staat
// hoeveel schermpixels per wereldpixel krijgt een figuur met grootte s nu (zoom x pixeldichtheid x s)
const needOf = (ctx, s) => { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) * s; };

function resFor(ctx, s) {
  const sc = needOf(ctx, s);
  return sc <= 1.3 ? 1.3 : sc <= 2 ? 2 : sc <= 3 ? 3 : sc <= 4.5 ? 4.5 : 6.5;
}

// figuren staan in de stad en op het slagveld op mensenmaat naast de gebouwen (MAN); op kaartjes in het menu en op de wereldkaart niet
export const FIG_K = MAN;
const sz = (o) => (o.s || 1) * (o.thumb || o.map ? 1 : FIG_K);

function sprite(key, R, box, draw, light = null) {
  let cv = cache.get(key);
  if (cv) return cv;
  if (cache.size >= MAX_SPRITES) {
    let n = 0;
    for (const k of cache.keys()) { cache.delete(k); if (++n >= 500) break; }
  }
  const [x0, y0, x1, y1] = box;
  const w = Math.ceil((x1 - x0) * R); const h = Math.ceil((y1 - y0) * R);
  const src = document.createElement('canvas');
  src.width = w; src.height = h;
  const c = src.getContext('2d');
  c.scale(R, R); c.translate(-x0, -y0);
  c.lineCap = 'round'; c.lineJoin = 'round';
  draw(c);
  // volume: licht van links, schaduw rechts en onderaan (enkel op wat getekend is)
  if (light) {
    const [xa, xb] = light;
    c.save();
    c.globalCompositeOperation = 'source-atop';
    const gx = c.createLinearGradient(xa, 0, xb, 0);
    gx.addColorStop(0, 'rgba(255,244,214,0.26)'); gx.addColorStop(0.38, 'rgba(255,244,214,0)');
    gx.addColorStop(0.6, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(24,12,2,0.3)');
    c.fillStyle = gx; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    const gy = c.createLinearGradient(0, y0, 0, y1);
    gy.addColorStop(0, 'rgba(255,250,235,0.1)'); gy.addColorStop(0.55, 'rgba(0,0,0,0)'); gy.addColorStop(1, 'rgba(10,5,0,0.18)');
    c.fillStyle = gy; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    c.restore();
  }
  // donkere omlijning: figuren blijven leesbaar tegen gras, bos en gebouwen
  cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const o = cv.getContext('2d');
  const px = Math.max(0.9, R * 0.36);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7]]) o.drawImage(src, dx * px, dy * px);
  o.globalCompositeOperation = 'source-in';
  o.fillStyle = 'rgba(36,24,14,0.92)';
  o.fillRect(0, 0, w, h);
  o.globalCompositeOperation = 'source-over';
  o.drawImage(src, 0, 0);
  cache.set(key, cv);
  return cv;
}

function blit(ctx, cv, box, x, y, s) {
  const [x0, y0, x1, y1] = box;
  ctx.drawImage(cv, x + x0 * s, y + y0 * s, (x1 - x0) * s, (y1 - y0) * s);
}

// ---------- richting ----------
// Een figuur kijkt in één van 8 richtingen (o.face): achtsten van een draai in de tegelruimte, zoals de 3D-modellen
// gedraaid worden (render3d.js yawScene). 0 = +x (rechtsonder op het scherm, de richting van de getekende figuren),
// 1 = +x+y (recht naar beneden), 2 = +y (linksonder), 3 = links, 4 = linksboven (-x), 5 = naar boven, 6 = rechtsboven (-y),
// 7 = rechts. Elke richting is een eigen 3D-beeld (met het licht van de stad en het schild aan de juiste arm); de getekende
// figuren en een 3D-beeld dat nog niet klaar is, worden zoals vroeger gespiegeld als de figuur naar links kijkt.
// Zonder o.face: zoals vroeger (richting 0, de oproeper spiegelt zelf).
const OCT = Math.PI / 4;
// richting van een verplaatsing in tegels (dx, dy); prev = de vorige richting: die blijft tot de beweging er duidelijk
// van afwijkt (anders flikkert een figuur die net op de grens tussen twee richtingen loopt)
export function octant(dx, dy, prev = null) {
  if (!(dx * dx + dy * dy > 1e-12)) return prev == null ? 0 : prev;
  const a = Math.atan2(dy, dx);
  if (prev != null) {
    let d = a - prev * OCT; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    if (Math.abs(d) < OCT * 0.5 + 0.14) return prev;
  }
  return ((Math.round(a / OCT) % 8) + 8) % 8;
}
// zelfde voor een verplaatsing op het scherm (wereldpixels: x = (gx - gy) * 32, y = (gx + gy) * 16)
export const octantScreen = (sx, sy, prev = null) => octant(sx / 64 + sy / 32, sy / 32 - sx / 64, prev);
// links (-1) of rechts (1) op het scherm, voor wat gespiegeld getekend wordt
export const sideOf = (d) => (d >= 2 && d <= 4 ? -1 : 1);
// spiegelbeeld links-rechts op het scherm (x en y wisselen)
export const mirrorOct = (d) => (10 - d) % 8;
// eenheidsvector op het scherm in richting d (bv. om een figuur bij een slag naar voren te laten gaan)
export function faceVec(d) {
  const c = Math.cos(d * OCT); const s = Math.sin(d * OCT);
  const x = (c - s) * 32; const y = (c + s) * 16; const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
}

// 3D-beeld (f3, met S3.figFace = zijn richting) of anders de getekende versie (flat), in richting face. Is de gevraagde
// richting nog niet gerenderd, dan een andere (zie sprite3d.js getFig), gespiegeld als dat er dichter bij komt.
const octDist = (a, b) => { const d = (((a - b) % 8) + 8) % 8; return Math.min(d, 8 - d); };
function drawFaced(ctx, x, y, s3, face, f3, flat) {
  const got = S3.figFace;
  const mir = face != null && (f3 ? got !== face && octDist(mirrorOct(got), face) < octDist(got, face) : sideOf(face) < 0);
  if (f3) { // (spiegelen en terug: twee keer dezelfde schaal, goedkoper dan save en restore)
    if (mir) { ctx.scale(-1, 1); ctx.drawImage(f3.cv, -x - f3.ax * s3, y - f3.ay * s3, f3.w * s3, f3.h * s3); ctx.scale(-1, 1); } else ctx.drawImage(f3.cv, x - f3.ax * s3, y - f3.ay * s3, f3.w * s3, f3.h * s3);
    return;
  }
  if (mir) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
  flat();
  if (mir) ctx.restore();
}
// schaduw onder een lang lichaam (paard, olifant, wagen): een ellips op de grond in de tegelruimte, die meedraait met
// de richting (cx = midden langs het lichaam, a = halve lengte, b = halve breedte, in tegels; zon van links)
function footShadow(ctx, x, y, s, face, cx, a, b, col) {
  ctx.fillStyle = col;
  ctx.save(); ctx.translate(x + 0.8 * s, y); ctx.transform(32 * s, 16 * s, -32 * s, 16 * s, 0, 0); if (face) ctx.rotate(face * OCT);
  ctx.beginPath(); ctx.ellipse(cx, 0, a, b, 0, 0, TAU);
  ctx.restore(); ctx.fill();
}

// beeld in de cyclus: 8 hele beelden (getekende figuren, dieren) of 16 (halve stappen, 3D-mensen en ruiters)
// wie valt, ligt achterover: de schaduw wordt lang
// (nooit onder nul: in een slag kan iemand volgens de klok van de browser 'zo meteen' vallen, en een negatieve straal is een fout
// die de rest van het beeld laat wegvallen)
const lyingShadow = (ctx, x, y, s, o) => { const k = Math.max(0, Math.min(1, o.die)); footShadow(ctx, x, y, s, o.face || 0, -0.17 * k, 0.07 + 0.17 * k, 0.07, 'rgba(0,0,0,0.24)'); };
const cyc = (u, n) => (Math.floor((u - Math.floor(u)) * n) % n) * (FR / n);
const frameOf = (phase) => cyc((phase || 0) / TAU, FR);
const FRW = S3.FR16 ? 16 : FR;
// Welke eenheden een aanvalsbeweging hebben, en in welke houding ze wachten op hun volgende slag of schot
// (zwaard omhoog, speer naar achter, boog helemaal aangespannen).
const ATK_KINDS = new Set(['villager', 'barbarian', 'boar', 'spear', 'sword', 'archer', 'rider', 'knight', 'hoplite', 'peltast', 'samurai', 'yabusame', 'lionguard', 'immortal', 'noble', 'elephant', 'ram', 'catapult', 'camel', 'chariot',
  'chukonu', 'firelancer', 'janissary', 'bombard', 'berserker', 'huskarl', 'scout', 'priest', 'stonethrower']);
export const hasAttackAnim = (k) => ATK_KINDS.has(k);
// (ram: stam naar achter getrokken; olifant: kop en slurf omhoog; werpspeer: arm naar achter)
export const attackReady = (k) => (k === 'archer' || k === 'yabusame' || k === 'chariot' || k === 'janissary' ? 0.9
  : k === 'spear' || k === 'hoplite' || k === 'lionguard' || k === 'immortal' || k === 'rider' || k === 'knight' || k === 'elephant' || k === 'camel' || k === 'firelancer' ? 0.6
    : k === 'ram' || k === 'boar' ? 0.55 : k === 'catapult' || k === 'bombard' || k === 'stonethrower' ? 0.75 : k === 'chukonu' ? 0.85 : 0.8);

// Fase van de aanvalsbeweging (0..1), `age` ms na de vorige slag. De beweging zelf duurt `rate` ms, de volgende slag valt `gap` ms na de
// vorige: is dat langer, dan wacht hij in de aanslag en haalt hij pas vlak voor die slag uit. Zo steekt hij per slag maar één keer.
// (Deze beweging is alles wat je van een aanval ziet: verschuif de figuur zelf nooit naar haar doelwit.)
export function attackPhase(k, age, rate, gap = rate) {
  const ready = attackReady(k);
  if (age == null || age < 0 || age >= gap) return ready;
  return Math.max(Math.min(age / rate, ready), 1 - (gap - age) / rate);
}

// mode en beeld van een figuur (n = aantal beelden per cyclus). o.phase = plaats in de cyclus (radialen).
// o.attack = fase in de aanvalscyclus (0..1, 0 = de slag of het schot): 'atk'. o.die = 0..1: valt om en blijft liggen.
// o.run = lopen of galopperen in plaats van stappen (motion.js beslist dat volgens de snelheid).
function modeOf(o, n = FRW) {
  if (o.die != null) return ['die', Math.max(0, Math.min(7, Math.round(o.die * 7)))];
  if (o.attack != null) return ['atk', cyc(o.attack, n)];
  if (o.pose) return [o.pose, cyc(o.pf || 0, n)]; // praten, grazen
  const mode = o.working ? 'work' : o.walking ? (o.run ? 'run' : 'walk') : 'idle';
  return [mode, mode === 'idle' ? (S3.FR16 && o.breath != null ? cyc(o.breath, 8) : 0) : cyc((o.phase || 0) / TAU, n)];
}
// zelfde voor de getekende (2D) figuren: die kennen enkel hele beelden, geen lopen en geen vallen
const flatMode = (mode, f) => (mode === 'die' ? ['idle', 0] : mode === 'talk' || mode === 'graze' ? ['idle', 0] : [mode === 'run' ? 'walk' : mode, Math.floor(f)]);
// gesneuveld zonder 3D-beeld: de getekende figuur kantelt om
function fallen(ctx, x, y, o, draw) {
  if (o.die == null) { draw(); return; }
  ctx.save(); ctx.translate(x, y); ctx.rotate(-sideOf(o.face || 0) * Math.min(1.45, o.die * 1.7)); ctx.translate(-x, -y); draw(); ctx.restore();
}

// ---------- onderdelen ----------

function line(c, x0, y0, x1, y1, col, w) {
  c.strokeStyle = col; c.lineWidth = w;
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
}
function disc(c, x, y, r, col) {
  c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}

// arm vanaf de schouder; hoek 0 = recht omlaag, positief = naar voren (rechts)
function arm(c, sx, sy, ang, sleeve, skin, len = 4.4) {
  const ex = sx + Math.sin(ang) * len; const ey = sy + Math.cos(ang) * len;
  const mx = sx + Math.sin(ang) * len * 0.55; const my = sy + Math.cos(ang) * len * 0.55;
  line(c, sx, sy, mx, my, sleeve, 1.7);
  line(c, mx, my, ex, ey, shade(sleeve, -0.08), 1.45);
  disc(c, ex, ey, 0.78, skin);
  return [ex, ey];
}

// gereedschap in de hand; rot = 0: steel recht omhoog
function tool(c, kind, hx, hy, rot) {
  c.save(); c.translate(hx, hy); c.rotate(rot);
  line(c, 0, 1.6, 0, -6.6, '#8a5f33', 0.95);
  c.fillStyle = IRON;
  if (kind === 'pick') {
    c.strokeStyle = '#7f8892'; c.lineWidth = 1.05;
    c.beginPath(); c.moveTo(-2.8, -5.2); c.quadraticCurveTo(0, -7.6, 2.8, -5.2); c.stroke();
    c.strokeStyle = '#d5dbe2'; c.lineWidth = 0.35;
    c.beginPath(); c.moveTo(-2.2, -5.9); c.quadraticCurveTo(0, -7.6, 2.2, -5.9); c.stroke();
  } else if (kind === 'hoe') {
    c.beginPath(); c.moveTo(0, -6.8); c.lineTo(2.6, -6.2); c.lineTo(2.4, -5.1); c.lineTo(0, -5.6); c.closePath(); c.fill();
  } else if (kind === 'hammer') {
    c.fillRect(-1.6, -7.2, 3.2, 1.7);
  } else { // bijl
    c.beginPath(); c.moveTo(0.2, -6.9); c.quadraticCurveTo(2.9, -7.6, 2.9, -5.6); c.quadraticCurveTo(2.9, -4.1, 0.2, -4.6); c.closePath(); c.fill();
    c.fillStyle = '#e4e9ee'; c.beginPath(); c.moveTo(2.9, -7.2); c.quadraticCurveTo(3.3, -5.6, 2.9, -4.3); c.lineTo(2.5, -4.5); c.quadraticCurveTo(2.8, -5.6, 2.5, -7); c.fill();
  }
  c.restore();
}

// wat een dorpeling naar huis draagt
function load(c, kind, x, y) {
  if (kind === 'wood') {
    for (const [dx, dy] of [[0, 0.7], [-0.4, -0.4], [0.5, -0.5]]) {
      c.fillStyle = '#8b5a2b'; c.beginPath(); c.ellipse(x + dx, y + dy, 4, 0.9, -0.28, 0, TAU); c.fill();
      c.fillStyle = '#e0b47a'; c.beginPath(); c.ellipse(x + dx + 3.8, y + dy - 1.05, 0.55, 0.85, -0.28, 0, TAU); c.fill();
    }
  } else if (kind === 'stone') {
    c.fillStyle = '#a7a297'; c.beginPath(); c.moveTo(x - 2.6, y + 1.2); c.lineTo(x - 2, y - 1.3); c.lineTo(x + 0.6, y - 2); c.lineTo(x + 2.7, y - 0.4); c.lineTo(x + 2.2, y + 1.4); c.closePath(); c.fill();
    c.fillStyle = '#cdc9bf'; c.beginPath(); c.moveTo(x - 2, y - 1.3); c.lineTo(x + 0.6, y - 2); c.lineTo(x + 0.2, y - 0.2); c.lineTo(x - 1.8, y); c.closePath(); c.fill();
  } else if (kind === 'gold') {
    c.fillStyle = '#b08850'; c.beginPath(); c.ellipse(x, y + 0.2, 2.7, 2, 0, 0, TAU); c.fill();
    c.fillStyle = '#8a6a3c'; c.fillRect(x - 0.8, y - 2.2, 1.6, 1.2);
    for (const [dx, dy] of [[-1, -0.6], [0.6, -0.9], [1.3, 0.2]]) disc(c, x + dx, y + dy, 0.6, '#f6d046');
  } else if (kind === 'food') {
    c.fillStyle = '#b5864a'; c.beginPath(); c.moveTo(x - 2.8, y - 0.6); c.lineTo(x + 2.8, y - 0.6); c.lineTo(x + 2.1, y + 1.8); c.lineTo(x - 2.1, y + 1.8); c.closePath(); c.fill();
    c.strokeStyle = '#8a6334'; c.lineWidth = 0.35; c.beginPath(); c.moveTo(x - 2.5, y + 0.4); c.lineTo(x + 2.5, y + 0.4); c.stroke();
    for (const [dx, col] of [[-1.5, '#d9483b'], [0, '#e9b93a'], [1.4, '#d9483b'], [-0.6, '#6ba33a'], [0.8, '#e9b93a']]) disc(c, x + dx, y - 1 + (dx % 1 ? -0.4 : 0), 0.85, col);
  } else {
    c.fillStyle = kind; c.beginPath(); c.ellipse(x, y, 2.9, 1.9, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(x - 0.8, y - 0.6, 1.1, 0.6, 0, 0, TAU); c.fill();
  }
}

function roundShield(c, x, y, r, col, wood) {
  disc(c, x, y, r, wood ? '#6b4a2b' : shade(col, -0.35));
  disc(c, x, y, r * 0.84, wood ? '#8a6238' : col);
  if (wood) { line(c, x - r * 0.8, y, x + r * 0.8, y, '#6b4a2b', 0.3); line(c, x, y - r * 0.8, x, y + r * 0.8, '#6b4a2b', 0.3); }
  else { c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.25, r * 0.5, 0, TAU); c.fill(); }
  disc(c, x, y, r * 0.28, IRON);
  c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(x - r * 0.08, y - r * 0.1, r * 0.1, 0, TAU); c.fill();
  c.fillStyle = 'rgba(210,215,222,0.85)';
  for (let k = 0; k < 6; k++) { const an = (k / 6) * TAU + 0.3; c.beginPath(); c.arc(x + Math.cos(an) * r * 0.9, y + Math.sin(an) * r * 0.9, r * 0.07, 0, TAU); c.fill(); }
}

function kiteShield(c, x, y, col) {
  const path = () => { c.beginPath(); c.moveTo(x - 2.3, y - 3.4); c.quadraticCurveTo(x, y - 4.2, x + 2.3, y - 3.4); c.lineTo(x + 2.1, y + 0.6); c.quadraticCurveTo(x + 1.2, y + 3.2, x, y + 4.4); c.quadraticCurveTo(x - 1.2, y + 3.2, x - 2.1, y + 0.6); c.closePath(); };
  path(); c.fillStyle = shade(col, -0.35); c.fill();
  c.save(); c.translate(x, y); c.scale(0.84, 0.86); c.translate(-x, -y); path(); c.fillStyle = col; c.fill(); c.restore();
  c.fillStyle = 'rgba(255,248,225,0.85)'; c.fillRect(x - 0.35, y - 3.2, 0.7, 6.4); c.fillRect(x - 1.8, y - 1.2, 3.6, 0.7);
  c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(x - 1, y - 2, 0.8, 1.4, 0.2, 0, TAU); c.fill();
  disc(c, x, y - 0.85, 0.55, '#c9a23a');
  c.strokeStyle = '#c9a23a'; c.lineWidth = 0.3; path(); c.stroke();
}

// Schilddak: het schild dat de figuur anders opzij draagt, plat boven het hoofd. Dezelfde tekening (draw, rond sx, sy),
// gedraaid (rot: de lange kant naar voren) en platgedrukt zoals je een liggend schild schuin van boven ziet, met een
// donkere onderkant als dikte. rx, ry = halve lengte en breedte van het schild (voor die onderkant), k = vergroting.
function overheadShield(c, draw, sx, sy, x, y, rx, ry, rot = 0, k = 1) {
  const F = 0.42;
  c.fillStyle = 'rgba(20,12,4,0.3)'; c.beginPath(); c.ellipse(x - 0.3, y + 2.2, rx * k * 0.9, ry * k * F * 0.8, 0, 0, TAU); c.fill(); // schaduw op het hoofd
  c.fillStyle = '#2e1f12'; c.beginPath(); c.ellipse(x, y + 0.75, rx * k * 0.98, ry * k * F + 0.15, 0, 0, TAU); c.fill(); // onderkant
  c.save(); c.translate(x, y); c.scale(k, k * F); if (rot) c.rotate(rot); c.translate(-sx, -sy);
  draw();
  c.restore();
}

// opgeheven arm die het schild boven het hoofd vasthoudt (vanaf de schouder sx, sy tot de hand onder het schild)
function raisedArm(c, sx, sy, hx, hy, sleeve, skin) {
  const ex = Math.min(sx, hx) - 2.1; const ey = (sy + hy) / 2 + 0.6; // elleboog naar buiten
  line(c, sx, sy, ex, ey, sleeve, 1.7);
  line(c, ex, ey, hx, hy, shade(sleeve, -0.08), 1.45);
  disc(c, hx, hy, 0.8, skin);
}

// hoofd met haar, oog en hoofddeksel
// capped = schilddak: het schild ligt op de helm, dus geen pluim
function head(c, o, hx, hy, capped = false) {
  const skin = SKIN[o.skin || 0];
  const hair = HAIR[(o.skin || 0) % HAIR.length];
  if (!o.helmet && !o.barb && !(o.hat && o.weapon === 'bow')) {
    c.fillStyle = hair; c.beginPath(); c.arc(hx - 0.5, hy - 0.2, 2.75, 0, TAU); c.fill();
  }
  disc(c, hx, hy, 2.55, skin);
  c.fillStyle = 'rgba(0,0,0,0.12)'; c.beginPath(); c.arc(hx, hy, 2.55, -0.9, 1.6); c.lineTo(hx, hy); c.fill();
  disc(c, hx + 1.35, hy - 0.15, 0.36, '#2a1a10');
  line(c, hx + 0.8, hy - 0.95, hx + 1.9, hy - 0.85, hair, 0.32);
  disc(c, hx + 2.35, hy + 0.35, 0.42, shade(skin, -0.1));
  disc(c, hx + 1.05, hy + 1.05, 0.55, 'rgba(225,95,75,0.28)');
  line(c, hx + 1.2, hy + 1.65, hx + 1.9, hy + 1.55, 'rgba(120,50,40,0.45)', 0.25);
  if (o.barb) {
    c.fillStyle = '#7a4a24'; c.beginPath(); c.moveTo(hx - 1.2, hy + 0.8); c.quadraticCurveTo(hx + 0.6, hy + 4.4, hx + 2.4, hy + 0.9); c.closePath(); c.fill();
    c.fillStyle = '#5c5f63'; c.beginPath(); c.arc(hx, hy - 0.6, 2.75, Math.PI, 0); c.fill();
    c.fillRect(hx - 2.9, hy - 0.9, 5.8, 0.9);
    c.strokeStyle = '#efe6d2'; c.lineWidth = 0.9;
    c.beginPath(); c.moveTo(hx - 2.4, hy - 1.6); c.quadraticCurveTo(hx - 4.4, hy - 3, hx - 3.4, hy - 5.4); c.stroke();
    c.beginPath(); c.moveTo(hx + 2.4, hy - 1.6); c.quadraticCurveTo(hx + 4.4, hy - 3, hx + 3.4, hy - 5.4); c.stroke();
    return;
  }
  if (o.look === 'priest') { // priester: kap en witte baard
    c.fillStyle = '#ebe7df'; c.beginPath(); c.moveTo(hx - 1, hy + 0.6); c.quadraticCurveTo(hx + 0.8, hy + 4.4, hx + 2.4, hy + 0.7); c.closePath(); c.fill();
    // kap over het achterhoofd tot op de schouders; het gezicht (rechts) blijft vrij
    c.fillStyle = shade(o.body || '#ece4d0', -0.1); c.beginPath(); c.arc(hx - 0.4, hy - 0.3, 3.2, -0.35, Math.PI * 0.75, true);
    c.lineTo(hx - 3.6, hy + 3.2); c.lineTo(hx - 0.7, hy + 2.8); c.quadraticCurveTo(hx - 0.7, hy - 0.4, hx + 0.9, hy - 1.8); c.closePath(); c.fill();
    c.strokeStyle = shade(o.body || '#ece4d0', -0.32); c.lineWidth = 0.35; c.beginPath(); c.arc(hx - 0.4, hy - 0.3, 3.2, -0.35, -Math.PI * 0.95, true); c.stroke();
    return;
  }
  if (o.look === 'noble') { // edelman: gouden kroon
    c.fillStyle = hair; c.beginPath(); c.arc(hx - 0.5, hy - 0.4, 2.8, Math.PI, 0); c.fill();
    c.fillStyle = '#e0b23a'; c.fillRect(hx - 2.7, hy - 2.7, 5.4, 1.2);
    c.beginPath(); for (const px of [-2.4, 0, 2.4]) { c.moveTo(px + hx - 0.9, hy - 2.6); c.lineTo(px + hx, hy - 4.6); c.lineTo(px + hx + 0.9, hy - 2.6); } c.fill();
    disc(c, hx, hy - 2.1, 0.45, '#c0392b');
    return;
  }
  if (o.helmet) {
    if (o.team && (o.armor || (o.kit && o.kit.includes('P'))) && !capped) { // pluim in teamkleur (krijgsdrill: een grotere, met goud)
      if (o.kit && o.kit.includes('P')) { c.fillStyle = '#e0b23a'; c.beginPath(); c.moveTo(hx - 0.2, hy - 3.6); c.quadraticCurveTo(hx - 3.4, hy - 8, hx - 6.4, hy - 4.2); c.quadraticCurveTo(hx - 3.4, hy - 5.6, hx - 1.2, hy - 2.6); c.closePath(); c.fill(); }
      c.fillStyle = shade(o.team, -0.15);
      c.beginPath(); c.moveTo(hx - 0.2, hy - 3.2); c.quadraticCurveTo(hx - 2.6, hy - 6.2, hx - 5.2, hy - 3.6); c.quadraticCurveTo(hx - 3, hy - 4.2, hx - 1.2, hy - 2.4); c.closePath(); c.fill();
      c.fillStyle = o.team; c.beginPath(); c.moveTo(hx, hy - 3.2); c.quadraticCurveTo(hx - 2.2, hy - 5.8, hx - 4.6, hy - 4); c.quadraticCurveTo(hx - 2.4, hy - 4.2, hx - 0.8, hy - 2.6); c.closePath(); c.fill();
    }
    c.fillStyle = o.helmet; c.beginPath(); c.arc(hx, hy - 0.5, 2.85, Math.PI, 0); c.fill();
    c.fillStyle = shade(o.helmet, -0.25); c.fillRect(hx - 3, hy - 0.8, 6, 0.85);
    c.fillStyle = shade(o.helmet, -0.1); c.fillRect(hx + 1.3, hy - 0.7, 0.6, 2.3);
    c.strokeStyle = shade(o.helmet, -0.3); c.lineWidth = 0.3; c.beginPath(); c.moveTo(hx - 0.4, hy - 3.3); c.quadraticCurveTo(hx + 1.6, hy - 2.8, hx + 2.6, hy - 1); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(hx - 1, hy - 2.1, 1.0, 0.6, -0.5, 0, TAU); c.fill();
    c.fillStyle = 'rgba(60,65,75,0.8)'; for (const rx of [-2.2, -0.4, 1.4]) c.fillRect(hx + rx, hy - 0.55, 0.4, 0.4);
    return;
  }
  if (o.hat && o.weapon === 'bow') { // kap
    c.fillStyle = o.hat; c.beginPath();
    c.moveTo(hx - 3.1, hy + 2.2); c.quadraticCurveTo(hx - 3.6, hy - 3.6, hx + 0.6, hy - 3.2);
    c.quadraticCurveTo(hx + 3.2, hy - 2.6, hx + 2.6, hy - 0.4); c.lineTo(hx + 0.8, hy - 1.3); c.lineTo(hx - 1.2, hy + 2.6); c.closePath(); c.fill();
    return;
  }
  if (o.hat) { // hoed met brede rand
    c.fillStyle = shade(o.hat, -0.18); c.beginPath(); c.ellipse(hx, hy - 1.5, 4.1, 1.15, -0.05, 0, TAU); c.fill();
    c.fillStyle = o.hat; c.beginPath(); c.ellipse(hx - 0.1, hy - 2.3, 2.2, 1.6, 0, Math.PI, 0); c.fill();
    c.fillRect(hx - 2.3, hy - 2.4, 4.6, 0.9);
    c.fillStyle = 'rgba(120,60,30,0.55)'; c.fillRect(hx - 2.25, hy - 2, 4.5, 0.45);
  }
}

// ---------- mens ----------

const P_BOX = [-9, -31, 10, 3];
const WORK_ARM = [-0.2, -1.1, -2.1, -2.6, -1.5, 0.3, 1.05, 0.55];

function drawPerson(c, o, mode, f) {
  const a = (f / FR) * TAU;
  const walk = mode === 'walk';
  const atk = mode === 'atk';
  const work = mode === 'work' || (atk && o.weapon === 'tool');
  if (atk && o.weapon === 'tool') f = (f + 6) % FR; // slag met de bijl valt op beeld 0
  const sw = walk ? Math.sin(a) : 0;
  const bob = walk ? Math.abs(Math.cos(a)) * 0.55 : work ? Math.max(0, Math.sin(a)) * 0.35 : 0;
  const skin = SKIN[o.skin || 0];
  const body = o.body || '#8b6a43';
  const pants = o.leg || shade(body, -0.42);
  const hipY = -5.4 - bob;
  const ty = -11.9 - bob; // schouders
  const hx = 0.3; const hy = ty - 2.9;
  const roof = !!o.roof && (o.weapon === 'spear' || o.weapon === 'sword') && !o.barb; // formatie Schilddak

  // pijlkoker op de rug
  if (o.weapon === 'bow') {
    const kit = o.kit || '';
    for (const q of kit.includes('Q') ? [1, 0] : [0]) {
      c.save(); c.translate(-2.3 - q * 1.6, ty + 1.5 + q * 0.6); c.rotate(-0.35 - q * 0.25);
      c.fillStyle = q ? '#5a3a1e' : '#6b4523'; c.fillRect(-0.9, -1, 1.8, 6);
      for (const dx of [-0.5, 0.1, 0.6]) {
        line(c, dx, -1, dx, -3, '#d8cfb8', 0.3);
        if (kit.includes('F')) { c.fillStyle = 'rgba(255,150,40,0.45)'; c.beginPath(); c.arc(dx, -3.6, 1, 0, TAU); c.fill(); c.fillStyle = '#ffb347'; c.fillRect(dx - 0.3, -4, 0.6, 1.1); }
        else { c.fillStyle = '#d24a3a'; c.fillRect(dx - 0.3, -3.6, 0.6, 1); }
      }
      c.restore();
    }
  }

  // benen: achterste donkerder, voeten met laarsjes
  const leg = (dx, s, col) => {
    const fx = dx + s * 2.3;
    const lift = walk ? Math.max(0, s) * 0.7 : 0;
    const kx = dx * 0.7 + s * 1.4; const ky = hipY + 2.6 - lift * 0.5;
    c.strokeStyle = col; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(dx * 0.7, hipY); c.lineTo(kx, ky); c.lineTo(fx, -1 - lift); c.stroke();
    // laars tot halverwege het onderbeen, met een lichte rand
    const bx = kx + (fx - kx) * 0.42; const by = ky + (-1 - lift - ky) * 0.42;
    c.strokeStyle = '#3a2a1c'; c.lineWidth = 1.95;
    c.beginPath(); c.moveTo(bx, by); c.lineTo(fx, -1 - lift); c.stroke();
    line(c, bx - 0.8, by, bx + 0.8, by, '#6b5038', 0.45);
    c.fillStyle = '#3a2a1c'; c.beginPath(); c.ellipse(fx + 0.55, -0.65 - lift, 1.35, 0.72, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,235,200,0.25)'; c.beginPath(); c.ellipse(fx + 0.9, -0.95 - lift, 0.6, 0.25, 0, 0, TAU); c.fill();
  };
  leg(-0.8, -sw, shade(pants, -0.18));
  leg(0.8, sw, pants);
  // priester: een lange pij tot op de voeten
  if (o.look === 'priest') {
    c.fillStyle = shade(body, -0.06);
    c.beginPath(); c.moveTo(-3.1, hipY); c.lineTo(3.3, hipY); c.lineTo(3.9 + sw * 0.4, -1.4); c.quadraticCurveTo(0.4, -0.6, -3.6 + sw * 0.4, -1.4); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(1.2, hipY, 2.6, 4);
    c.fillStyle = shade(body, -0.3); c.fillRect(-3.6 + sw * 0.4, -1.9, 7.5, 0.6);
  }
  // mantel in teamkleur (soldaten), wappert mee bij het stappen
  if (o.team && !o.barb && (o.weapon === 'spear' || o.weapon === 'sword')) {
    const sway = walk ? sw * 0.7 : 0;
    const capeCol = shade(o.team, -0.22);
    c.fillStyle = capeCol;
    c.beginPath(); c.moveTo(-1.8, ty - 0.3);
    c.quadraticCurveTo(-4.6 - sway, hipY - 1, -4.9 - sway * 1.4, hipY + 3.6);
    c.quadraticCurveTo(-2.6 - sway, hipY + 4.4, -0.4, hipY + 3);
    c.lineTo(0.9, ty + 0.2); c.closePath(); c.fill();
    c.strokeStyle = shade(o.team, -0.48); c.lineWidth = 0.35;
    c.beginPath(); c.moveTo(-2.2, ty + 1.2); c.quadraticCurveTo(-3.6 - sway, hipY, -3.9 - sway * 1.3, hipY + 3.4);
    c.moveTo(-1.1, ty + 1.6); c.quadraticCurveTo(-2.0 - sway, hipY, -2.1 - sway, hipY + 3.6); c.stroke();
    c.fillStyle = shade(o.team, 0.15); c.fillRect(-4.9 - sway * 1.4, hipY + 3.3, 4.6, 0.35);
  }

  const carry = o.carry;
  const onBack = carry === 'stone' || carry === 'gold';
  // zak op de rug
  if (onBack) load(c, carry, -3.3, ty + 2.4);
  // achterste arm
  let backAng = walk ? -sw * 0.55 : 0.12;
  if (carry === 'wood') backAng = Math.PI - 0.35;
  if (o.weapon === 'bow') backAng = 0.2;
  if (!roof) arm(c, -1.9, ty + 1.1, backAng, shade(body, -0.3), shade(skin, -0.12)); // (schilddak: die arm houdt het schild omhoog)
  // stammen op de schouder (achter het hoofd)
  if (carry === 'wood') load(c, 'wood', -1.9, ty - 0.9);

  // romp: tuniek met schaduw rechts en licht links
  const torso = () => {
    c.beginPath();
    c.moveTo(-2.8, ty + 1.3);
    c.quadraticCurveTo(-2.9, ty - 0.2, -1.3, ty - 0.45);
    c.lineTo(1.5, ty - 0.45);
    c.quadraticCurveTo(3.0, ty - 0.2, 2.9, ty + 1.3);
    c.lineTo(3.35, hipY + 1.5);
    c.quadraticCurveTo(0.2, hipY + 2.3, -3.15, hipY + 1.5);
    c.closePath();
  };
  torso(); c.fillStyle = body; c.fill();
  c.save(); torso(); c.clip();
  if (o.armor && o.plate) { // plaatharnas: glanzend staal met banden
    c.fillStyle = '#d3d9e1'; c.fillRect(-3.5, ty - 1, 7, 6.6);
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(-2.6, ty - 0.6, 1.6, 5.6);
    c.fillStyle = 'rgba(70,78,90,0.45)'; for (let yy = ty + 1.2; yy < ty + 5.5; yy += 1.4) c.fillRect(-3.5, yy, 7, 0.35);
  } else if (o.armor) {
    c.fillStyle = 'rgba(205,212,222,0.55)'; c.fillRect(-3.5, ty - 1, 7, 6.2);
    c.fillStyle = 'rgba(80,90,100,0.35)';
    for (let yy = ty; yy < ty + 5; yy += 1) for (let xx = -3 + ((yy - ty) % 2) * 0.5; xx < 3.4; xx += 1) c.fillRect(xx, yy, 0.45, 0.45);
  }
  if (o.barb) { c.fillStyle = '#d4c3a0'; c.beginPath(); c.ellipse(0, ty + 0.2, 3.6, 1.9, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(120,90,50,0.5)'; for (let i = -3; i < 4; i++) c.fillRect(i * 0.9, ty + 0.6, 0.35, 1.3); }
  if (o.team && !o.barb && o.weapon && o.weapon !== 'tool') { c.fillStyle = o.team; c.fillRect(-1.25, ty - 0.2, 2.5, hipY - ty + 1.9); c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(-1.25, ty + 1.6, 2.5, 0.45); }
  // plooien en een zoom onderaan de tuniek
  c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 0.32;
  c.beginPath(); c.moveTo(-1.6, hipY + 0.4); c.lineTo(-1.9, hipY + 2); c.moveTo(0.9, hipY + 0.5); c.lineTo(1.3, hipY + 2); c.moveTo(2.2, ty + 1); c.quadraticCurveTo(1.6, ty + 3, 2.4, hipY - 0.6); c.stroke();
  c.fillStyle = 'rgba(255,240,205,0.22)'; c.fillRect(-3.4, hipY + 1.2, 7, 0.45);
  c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(1.0, ty - 1, 4, 12);
  c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(-3.6, ty - 1, 1.3, 12);
  c.restore();
  c.fillStyle = '#3e2a18'; c.fillRect(-3.0, hipY - 0.45, 6.3, 0.95);
  c.fillStyle = '#c9a23a'; c.fillRect(0.4, hipY - 0.45, 0.9, 0.95);
  c.fillStyle = 'rgba(255,240,180,0.6)'; c.fillRect(0.55, hipY - 0.35, 0.3, 0.3);
  if (o.weapon && o.weapon !== 'bow') { c.fillStyle = '#5a3d22'; c.beginPath(); c.ellipse(2.4, hipY + 0.9, 0.85, 1.05, 0.2, 0, TAU); c.fill(); }

  // schild (vooraan, aan de linkerkant)
  // schildmuur: een groter schild met ijzeren rand; op het hoogste niveau een gouden rand
  const kit = o.kit || '';
  const sideShield = () => {
    if (o.weapon === 'spear' && kit.includes('S')) { c.save(); c.translate(-2.6, ty + 3.4); c.scale(1.18, 1.12); kiteShield(c, 0, 0, o.team || '#7a8696'); c.restore(); }
    else if (o.weapon === 'spear') roundShield(c, -2.5, ty + 3.6, 2.9, o.team || '#8a6238', !o.team);
    if (o.weapon === 'sword') {
      if (o.barb) roundShield(c, -2.6, ty + 3.4, 2.8, '#8a6238', true);
      else { c.save(); c.translate(-2.6, ty + 3.4); if (kit.includes('S')) c.scale(1.15, 1.12); kiteShield(c, 0, 0, o.team || '#7a8696'); c.restore(); }
    }
    if (kit.includes('G') && (o.weapon === 'spear' || o.weapon === 'sword') && !o.barb) {
      c.strokeStyle = '#e0b23a'; c.lineWidth = 0.6; c.beginPath(); c.ellipse(-2.6, ty + 3.6, 2.9, 4.4, 0, 0, TAU); c.stroke();
    }
  };
  if (!roof) sideShield();

  // nek en hoofd
  c.fillStyle = shade(skin, -0.12); c.fillRect(-0.6, ty - 1.5, 1.4, 1.3);
  head(c, o, hx, hy, roof);
  // schilddak: de linkerarm omhoog naar de greep onder het schild
  const shX = hx - 0.5; const shY = hy - 3.6;
  if (roof) raisedArm(c, -1.9, ty + 1.1, shX - 1.4, shY + 1.3, shade(body, -0.12), skin);

  // voorste arm met wapen of gereedschap
  const sleeve = shade(body, -0.06);
  if (o.weapon === 'spear' && atk) {
    // steken: speer vooruit, hand naar achter en dan vooruit
    const dx = SPEAR_X[f] * 28;
    const [ex, ey] = arm(c, 2.1, ty + 1.1, 1.25 + SPEAR_X[f] * 1.5, sleeve, skin, 4);
    line(c, ex - 9 + dx * 0.3, ey + 1.2, ex + 15 + dx, ey - 1.6, '#7a5129', 0.95);
    c.fillStyle = '#c9d0d8'; c.beginPath(); c.moveTo(ex + 19 + dx, ey - 2.1); c.lineTo(ex + 14.6 + dx, ey - 2.4); c.lineTo(ex + 14.8 + dx, ey - 0.8); c.closePath(); c.fill();
    disc(c, ex, ey, 0.8, skin);
  } else if (o.weapon === 'spear') {
    const [ex, ey] = arm(c, 2.1, ty + 1.1, walk ? 0.45 + sw * 0.1 : 0.5, sleeve, skin, 4);
    line(c, ex + 0.2, 1.2, ex + 1.3, -27.5, '#7a5129', 0.95);
    line(c, ex + 0.05, 1.0, ex + 1.15, -27.3, 'rgba(255,225,180,0.35)', 0.3);
    c.fillStyle = '#c9d0d8'; c.beginPath(); c.moveTo(ex + 1.5, -31.2); c.quadraticCurveTo(ex + 0.3, -29, ex + 1.25, -27); c.quadraticCurveTo(ex + 2.5, -29, ex + 1.5, -31.2); c.closePath(); c.fill();
    line(c, ex + 1.5, -30.8, ex + 1.3, -27.4, 'rgba(255,255,255,0.75)', 0.25);
    c.fillStyle = '#5a3a1e'; c.fillRect(ex + 0.85, -27.2, 0.9, 0.8);
    disc(c, ex, ey, 0.8, skin);
  } else if (o.weapon === 'sword' && roof && atk) { // onder het schilddak: steken in plaats van zwaaien
    const [ex, ey] = arm(c, 2.1, ty + 1.1, 1.2 + SPEAR_X[f] * 1.6, sleeve, skin, 4.2);
    c.save(); c.translate(ex, ey); c.rotate(1.5);
    c.fillStyle = '#e6eaef'; c.beginPath(); c.moveTo(-0.45, -1); c.lineTo(0.45, -1); c.lineTo(0.3, -7.6); c.lineTo(0, -8.4); c.lineTo(-0.3, -7.6); c.closePath(); c.fill();
    c.fillStyle = '#b08a3a'; c.fillRect(-1.5, -1.3, 3, 0.65);
    c.fillStyle = '#5a3a1e'; c.fillRect(-0.35, -0.7, 0.7, 1.6);
    c.restore();
    disc(c, ex, ey, 0.8, skin);
  } else if (o.weapon === 'sword') {
    const [ex, ey] = arm(c, 2.1, ty + 1.1, atk ? SWORD_ARM[f] : walk ? 0.7 + sw * 0.15 : 0.75, sleeve, skin, 4.2);
    if (o.barb) { // bijl
      c.save(); c.translate(ex, ey); c.rotate(atk ? SWORD_ROT[f] : 0.45);
      line(c, 0, 1.2, 0, -6.4, '#6b4523', 0.9);
      c.fillStyle = '#7d8790'; c.beginPath(); c.moveTo(0.2, -6.6); c.quadraticCurveTo(3.4, -7.2, 3.2, -4.6); c.quadraticCurveTo(2.6, -3.4, 0.2, -4.2); c.closePath(); c.fill();
      c.restore();
    } else {
      c.save(); c.translate(ex, ey); c.rotate(atk ? SWORD_ROT[f] : 0.55);
      c.fillStyle = '#e6eaef'; c.beginPath(); c.moveTo(-0.45, -1); c.lineTo(0.45, -1); c.lineTo(0.3, -7.6); c.lineTo(0, -8.4); c.lineTo(-0.3, -7.6); c.closePath(); c.fill();
      c.fillStyle = '#b08a3a'; c.fillRect(-1.5, -1.3, 3, 0.65);
      c.fillStyle = '#5a3a1e'; c.fillRect(-0.35, -0.7, 0.7, 1.6);
      c.restore();
    }
    disc(c, ex, ey, 0.8, skin);
  } else if (o.weapon === 'bow') {
    const [ex, ey] = arm(c, 2.0, ty + 1.1, 1.35, sleeve, skin, 4.1);
    const br = (o.kit || '').includes('L') ? 6.4 : 4.6; // taxusboog: langer
    c.strokeStyle = (o.kit || '').includes('L') ? '#5a3a1e' : '#7a5129'; c.lineWidth = 0.85;
    c.beginPath(); c.arc(ex - 2.2, ey, br, -0.95, 0.95); c.stroke();
    const bx0 = ex - 2.2 + Math.cos(-0.95) * br; const by0 = ey + Math.sin(-0.95) * br;
    line(c, bx0, by0, bx0, ey + (ey - by0), 'rgba(245,238,215,0.9)', 0.28);
    disc(c, ex, ey, 0.8, skin);
  } else if (o.weapon === 'tool') {
    const kind = o.tool || 'axe';
    if (work) {
      const ang = WORK_ARM[f];
      const [ex, ey] = arm(c, 2.0, ty + 1.1, ang, sleeve, skin, 4.2);
      tool(c, kind, ex, ey, Math.PI - ang);
      disc(c, ex, ey, 0.8, skin);
    } else if (carry === 'food') {
      arm(c, 2.0, ty + 1.1, 0.75, sleeve, skin, 3.8);
    } else {
      const [ex, ey] = arm(c, 2.0, ty + 1.1, walk ? 0.35 + sw * 0.2 : 0.3, sleeve, skin, 4.2);
      tool(c, kind, ex, ey, 0.5);
      disc(c, ex, ey, 0.8, skin);
    }
  } else if (o.weapon === 'staff') { // priester: staf met een gouden zonneschijf
    const [ex, ey] = arm(c, 2.1, ty + 1.1, atk ? [1.5, 1.35, 0.95, 0.65, 0.6, 0.95, 1.35, 1.6][f] : walk ? 0.45 + sw * 0.1 : 0.5, sleeve, skin, 4);
    c.save(); if (atk) { c.translate(ex, ey); c.rotate([1.0, 0.95, 0.55, 0.2, 0.05, -0.2, -0.35, 0.35][f]); c.translate(-ex, -ey); } // slaan met de staf
    line(c, ex + 0.2, 0.8, ex + 0.9, -24, '#6b4523', 0.9);
    disc(c, ex + 0.95, -25.6, 2.1, '#e0b23a');
    disc(c, ex + 1.05, -25.6, 1.1, '#fff1b8');
    c.restore();
    disc(c, ex, ey, 0.8, skin);
  } else if (carry === 'food') {
    arm(c, 2.0, ty + 1.1, 0.75, sleeve, skin, 3.8);
  } else {
    arm(c, 2.0, ty + 1.1, walk ? sw * 0.55 : -0.08, sleeve, skin);
  }
  // schouderstuk bij een harnas
  if (o.armor) {
    disc(c, 2.0, ty + 0.9, o.plate ? 1.9 : 1.55, o.plate ? '#c3cad3' : '#8e98a4');
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(1.6, ty + 0.4, 0.8, 0.45, -0.4, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(40,45,55,0.6)'; c.lineWidth = 0.3; c.beginPath(); c.arc(2.0, ty + 0.9, 1.0, 0.2, Math.PI - 0.2); c.stroke();
  }
  // mand met eten voor de buik
  if (carry === 'food') load(c, 'food', 3.4, hipY - 1.2);
  else if (carry && !onBack && carry !== 'wood') load(c, carry, -3.3, ty + 2.4);
  // schilddak: hetzelfde schild plat boven het hoofd (een vlieger met de punt naar voren, of rond)
  if (roof) {
    const kite = o.weapon === 'sword' || kit.includes('S');
    const big = kit.includes('S') ? 1.15 : 1;
    if (kite) overheadShield(c, sideShield, -2.6, ty + 3.4, shX, shY, 4.4 * 1.12, 2.3 * big, -Math.PI / 2, 1.1);
    else overheadShield(c, sideShield, -2.5, ty + 3.6, shX, shY, 2.9, 2.9, 0, 1.25);
  }
}

export function person(ctx, x, y, o = {}) {
  const s = sz(o);
  const [m3, f3i] = modeOf(o);
  const f3 = S3.getFig('p', o, m3, f3i, needOf(ctx, s), o.face);
  if (!f3 && o.only3d && S3.enabled()) return; // enkel als het 3D-beeld er is
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  if (o.die != null) lyingShadow(ctx, x, y, s, o); else { ctx.beginPath(); ctx.ellipse(x + 0.4 * s, y, 4.4 * s, 1.9 * s, 0, 0, TAU); ctx.fill(); }
  drawFaced(ctx, x, y, s, o.face, f3, () => fallen(ctx, x, y, o, () => {
    const R = resFor(ctx, s); const [mode, f] = flatMode(m3, f3i);
    const key = `p|${mode}${f}|${R}|${o.body || ''}|${o.leg || ''}|${o.armor ? 1 : 0}|${o.skin || 0}|${o.helmet || ''}|${o.hat || ''}|${o.weapon || ''}|${o.tool || ''}|${o.carry || ''}|${o.team || ''}|${o.barb ? 1 : 0}|${o.plate ? 1 : 0}|${o.kit || ''}|${o.look || ''}|${o.roof ? 1 : 0}`;
    blit(ctx, sprite(key, R, P_BOX, (c) => drawPerson(c, o, mode, f), [-4.6, 4.4]), P_BOX, x, y, s);
  }));
}

// ---------- paard met ruiter ----------

const H_BOX = [-12, -36, 15.5, 3];

function drawHorse(c, o, mode, f) {
  const a = (f / FR) * TAU;
  const walk = mode === 'walk';
  const coat = o.horse || '#7b4f2c';
  const dark = shade(coat, -0.32);
  const bob = walk ? Math.abs(Math.sin(a)) * 0.7 : 0;
  const by = -10 - bob;

  // benen: verre kant eerst (donkerder)
  const legs = [[-4.4, 0, true], [4.6, Math.PI, true], [-3.2, Math.PI, false], [5.6, 0, false]];
  for (const [lx, ph, far] of legs) {
    const sw = walk ? Math.sin(a + ph) : 0;
    const lift = walk ? Math.max(0, Math.cos(a + ph)) * 1.1 : 0;
    const col = far ? shade(coat, -0.42) : shade(coat, -0.12);
    const kx = lx + sw * 1.2; const ky = by + 4.6 - lift * 0.6;
    c.strokeStyle = col; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(lx, by + 1.5); c.lineTo(kx, ky); c.lineTo(lx + sw * 2.1, -0.9 - lift); c.stroke();
    c.fillStyle = '#2a1f17'; c.fillRect(lx + sw * 2.1 - 0.8, -1.2 - lift, 1.6, 1.1);
  }
  // staart
  c.strokeStyle = dark; c.lineWidth = 1.9;
  c.beginPath(); c.moveTo(-7.4, by - 1.2); c.quadraticCurveTo(-10.6, by + 0.4, -9.6 + (walk ? Math.sin(a) * 0.6 : 0), by + 6.2); c.stroke();
  // lijf
  const bodyPath = () => {
    c.beginPath();
    c.ellipse(-0.2, by, 7.2, 3.4, 0, 0, TAU);
    c.moveTo(8, by - 0.4); c.arc(4.6, by - 0.4, 3.3, 0, TAU);
    c.moveTo(-1.4, by - 0.2); c.arc(-4.8, by - 0.2, 3.4, 0, TAU);
  };
  bodyPath(); c.fillStyle = coat; c.fill('nonzero');
  c.save(); bodyPath(); c.clip('nonzero');
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(-9, by + 1, 18, 4);
  c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(-9, by - 4, 18, 1.6);
  if (o.armor && o.team) { // kleed van de ridder
    c.fillStyle = o.team; c.fillRect(-9, by - 1.4, 18, 6);
    c.fillStyle = 'rgba(255,240,200,0.6)';
    for (let i = -8; i < 9; i += 2.2) { c.beginPath(); c.arc(i, by + 3.3, 1, 0, Math.PI); c.fill(); }
  }
  c.restore();
  // ridder: kleed dat tot over de benen hangt, met gouden zoom
  if (o.armor && o.team) {
    const sway = walk ? Math.sin(a) * 0.4 : 0;
    c.fillStyle = shade(o.team, -0.12);
    c.beginPath(); c.moveTo(-7.6, by + 0.6); c.lineTo(7.0, by + 0.6); c.lineTo(7.4 + sway, by + 5.4);
    for (let i = 7; i >= -8; i -= 1.5) c.quadraticCurveTo(i - 0.75 + sway, by + 6.4, i - 1.5 + sway, by + 5.4);
    c.closePath(); c.fill();
    c.strokeStyle = '#e0b23a'; c.lineWidth = 0.45;
    c.beginPath(); c.moveTo(-7.8 + sway, by + 5.2); c.lineTo(7.4 + sway, by + 5.2); c.stroke();
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 0.35;
    for (const xx of [-5, -1.5, 2, 5]) { c.beginPath(); c.moveTo(xx, by + 1.2); c.lineTo(xx + sway, by + 5); c.stroke(); }
    c.fillStyle = 'rgba(255,245,210,0.8)'; c.beginPath(); c.arc(-1, by + 2.8, 1.1, 0, TAU); c.fill();
    c.fillStyle = o.team; c.beginPath(); c.arc(-1, by + 2.8, 0.6, 0, TAU); c.fill();
  }
  // hoefijzers: een kleed in teamkleur; flankrit: een pluim op het hoofd
  const hk = o.kit || '';
  if (hk.includes('B') && o.team && !o.armor) {
    c.fillStyle = shade(o.team, -0.1);
    c.beginPath(); c.moveTo(-5.4, by - 2.4); c.lineTo(3.4, by - 2.4); c.lineTo(3.8, by + 3.2); c.quadraticCurveTo(-0.8, by + 4.2, -5.8, by + 3.2); c.closePath(); c.fill();
    c.strokeStyle = '#e0b23a'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(-5.8, by + 3.1); c.quadraticCurveTo(-0.8, by + 4.1, 3.8, by + 3.1); c.stroke();
  }
  // hals en hoofd
  c.fillStyle = coat;
  c.beginPath(); c.moveTo(2.8, by - 2.4); c.quadraticCurveTo(5.2, by - 7.4, 7.2, by - 9.4); c.lineTo(10.2, by - 8.2); c.quadraticCurveTo(8.4, by - 4.4, 8.4, by - 0.4); c.closePath(); c.fill();
  c.save(); c.translate(9.9, by - 8.4); c.rotate(0.72);
  c.fillStyle = coat; c.beginPath(); c.ellipse(1.8, 0, 3.9, 1.8, 0, 0, TAU); c.fill();
  c.fillStyle = dark; c.beginPath(); c.ellipse(4.6, 0.25, 1.35, 1.4, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.ellipse(1.2, -0.8, 2.2, 0.5, 0, 0, TAU); c.fill();
  if (o.armor) { c.fillStyle = IRON; c.beginPath(); c.ellipse(1.3, -0.3, 2.5, 1.35, 0, 0, TAU); c.fill(); }
  c.restore();
  c.fillStyle = dark; c.beginPath(); c.moveTo(8.5, by - 10.2); c.lineTo(8.9, by - 12.3); c.lineTo(9.8, by - 10); c.closePath(); c.fill();
  if (hk.includes('H') && o.team) { c.fillStyle = o.team; c.beginPath(); c.moveTo(8.8, by - 10.4); c.quadraticCurveTo(7.2, by - 15, 5.2, by - 14.2); c.quadraticCurveTo(7, by - 13, 8.2, by - 10.2); c.fill(); }
  disc(c, 10.5, by - 8.9, 0.42, '#140d08');
  disc(c, 10.35, by - 9.05, 0.14, 'rgba(255,255,255,0.8)');
  // hoofdstel en teugels
  c.strokeStyle = '#3a2414'; c.lineWidth = 0.4;
  c.beginPath(); c.moveTo(9.4, by - 9.6); c.lineTo(12.6, by - 6.3); c.moveTo(10.2, by - 7.0); c.lineTo(12.0, by - 7.6); c.stroke();
  c.beginPath(); c.moveTo(12.2, by - 6.6); c.quadraticCurveTo(7.5, by - 5.6, 2.6, by - 6.4); c.stroke();
  disc(c, 12.2, by - 6.6, 0.35, '#b9bec6');
  // manen
  c.strokeStyle = dark; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(3.0, by - 3.2); c.quadraticCurveTo(5.2, by - 7.4, 8.5, by - 9.9); c.stroke();
  c.lineWidth = 0.7;
  for (let i = 0; i < 4; i++) { const t = i / 4; c.beginPath(); c.moveTo(3.4 + t * 4.6, by - 3.6 - t * 5.6); c.lineTo(2.8 + t * 4.6, by - 2.4 - t * 5.4); c.stroke(); }
  // zadeldek en zadel
  c.fillStyle = o.team || '#8a6a43';
  c.beginPath(); c.moveTo(-2.8, by - 3.2); c.lineTo(2.4, by - 3.2); c.lineTo(2.8, by + 1.4); c.lineTo(-3.2, by + 1.4); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,240,200,0.5)'; c.fillRect(-3.1, by + 0.8, 5.8, 0.5);
  c.fillStyle = '#5a3a1e'; c.beginPath(); c.ellipse(-0.2, by - 3.3, 2.6, 0.9, 0, 0, TAU); c.fill();

  // ruiter
  if (o.noRider) return;
  const skin = SKIN[o.skin || 0];
  const body = o.body || '#8b6a43';
  const sy = by - 3.6; // zadel
  line(c, 0.2, sy + 0.4, 1.6, sy + 3.6, shade(body, -0.42), 1.7);
  c.fillStyle = '#3a2a1c'; c.beginPath(); c.ellipse(2.1, sy + 4.1, 1.2, 0.65, 0, 0, TAU); c.fill();
  const ty = sy - 5.6;
  if ((o.weapon === 'spear' || o.weapon === 'lance') && o.team) roundShield(c, -2.3, ty + 3.4, 2.6, o.team);
  if (o.look === 'noble') { // mantel van de edelman
    c.fillStyle = shade(o.body || '#5b2a7a', -0.2);
    c.beginPath(); c.moveTo(-1.6, ty - 0.2); c.quadraticCurveTo(-5.2, ty + 3, -6.4, sy + 3.4); c.lineTo(-2.2, sy + 2.6); c.closePath(); c.fill();
    c.strokeStyle = '#e0b23a'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(-6.4, sy + 3.4); c.lineTo(-2.2, sy + 2.6); c.stroke();
  }
  const torso = () => {
    c.beginPath();
    c.moveTo(-2.4, ty + 1.2); c.quadraticCurveTo(-2.5, ty - 0.3, -1.1, ty - 0.45); c.lineTo(1.4, ty - 0.45);
    c.quadraticCurveTo(2.7, ty - 0.3, 2.6, ty + 1.2); c.lineTo(2.8, sy + 0.6); c.lineTo(-2.6, sy + 0.6); c.closePath();
  };
  torso(); c.fillStyle = body; c.fill();
  c.save(); torso(); c.clip();
  if (o.armor) { c.fillStyle = o.plate ? '#d3d9e1' : 'rgba(205,212,222,0.55)'; c.fillRect(-3, ty - 1, 6, 7); }
  if (o.team && !o.armor) { c.fillStyle = o.team; c.fillRect(-1.1, ty - 0.2, 2.2, 6); }
  if (o.look === 'noble') { c.fillStyle = '#e0b23a'; c.fillRect(-2.6, ty + 2.2, 5.4, 0.6); }
  c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(0.9, ty - 1, 3, 8);
  c.restore();
  c.fillStyle = shade(skin, -0.12); c.fillRect(-0.6, ty - 1.5, 1.4, 1.3);
  head(c, { ...o, weapon: null, helmet: o.look === 'yabusame' || o.look === 'firelancer' ? '#000' : o.helmet }, 0.3, ty - 2.9);
  if (o.look === 'firelancer') eliteHead(c, 'chukonu', 0.3, ty - 2.9, o.team, skin);
  if (o.look === 'yabusame') {
    eliteHead(c, 'samurai', 0.3, ty - 2.9, o.team, skin);
    line(c, -2, ty + 2, -2.4, ty - 9, '#3a2a1a', 0.6); c.fillStyle = o.team || '#c0392b'; c.fillRect(-2.3, ty - 9, 3, 4.6);
  }
  const sleeve = shade(body, -0.06);
  if (o.weapon === 'bow') {
    const [ex, ey] = arm(c, 1.9, ty + 1, 1.35, sleeve, skin, 4);
    c.strokeStyle = '#3a2a1a'; c.lineWidth = 0.85; c.beginPath(); c.arc(ex - 2.6, ey - 1, 6.4, -1.05, 1.05); c.stroke();
    disc(c, ex, ey, 0.75, skin);
  } else if (o.weapon === 'lance') { // lans met wimpel, schuin naar voren
    const [ex, ey] = arm(c, 1.9, ty + 1, 1.2, sleeve, skin, 3.8);
    line(c, ex - 4.5, ey + 2.2, ex + 13, ey - 9.5, '#7a5129', 1.0);
    c.fillStyle = '#d5dbe2'; c.beginPath(); c.moveTo(ex + 15.2, ey - 11); c.lineTo(ex + 12.4, ey - 9.6); c.lineTo(ex + 13.4, ey - 8.6); c.closePath(); c.fill();
    if (o.team) { c.fillStyle = o.team; c.beginPath(); c.moveTo(ex + 10.6, ey - 8.3); c.lineTo(ex + 14.6, ey - 6.6); c.lineTo(ex + 9.8, ey - 6.9); c.closePath(); c.fill(); }
    if (o.look === 'firelancer') line(c, ex + 9.4, ey - 7, ex + 12.2, ey - 9.2, '#3a2a1c', 1.5); // vuurbuis onder de punt
    disc(c, ex, ey, 0.75, skin);
  } else if (o.weapon === 'spear') {
    const [ex, ey] = arm(c, 1.9, ty + 1, 0.9, sleeve, skin, 3.8);
    line(c, ex - 1.4, ey + 5, ex + 2.4, ey - 17, '#7a5129', 0.9);
    c.fillStyle = '#d5dbe2'; c.beginPath(); c.moveTo(ex + 2.75, ey - 19.6); c.lineTo(ex + 1.75, ey - 16.6); c.lineTo(ex + 3.2, ey - 16.8); c.closePath(); c.fill();
    if (o.armor && o.team) { c.fillStyle = o.team; c.beginPath(); c.moveTo(ex + 2.2, ey - 15); c.lineTo(ex + 5.4, ey - 14.2); c.lineTo(ex + 2.05, ey - 13); c.closePath(); c.fill(); }
    disc(c, ex, ey, 0.75, skin);
  } else {
    // verkenner: hand aan de teugels, hoorn aan de riem
    arm(c, 1.9, ty + 1, 1.2, sleeve, skin, 3.8);
    c.fillStyle = '#e8dcc0'; c.beginPath(); c.moveTo(-2.6, sy - 0.6); c.quadraticCurveTo(-3.8, sy + 0.8, -2.2, sy + 1.4); c.lineTo(-1.8, sy + 0.6); c.closePath(); c.fill();
  }
}

export function horseman(ctx, x, y, o = {}) {
  const s = sz(o);
  const [m3, f3i] = modeOf(o);
  const f3 = S3.getFig('h', o, m3, f3i, needOf(ctx, s), o.face);
  if (!f3 && o.only3d && S3.enabled()) return;
  if (o.face != null) footShadow(ctx, x, y, s, o.face, -0.04, 0.3, 0.1, 'rgba(0,0,0,0.24)');
  else { ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.beginPath(); ctx.ellipse(x + 0.8 * s, y, 9 * s, 2.6 * s, 0, 0, TAU); ctx.fill(); }
  drawFaced(ctx, x, y, s, o.face, f3, () => fallen(ctx, x, y, o, () => {
    const R = resFor(ctx, s); const [mode, f] = flatMode(m3, f3i);
    const key = `h|${mode}${f}|${R}|${o.body || ''}|${o.horse || ''}|${o.armor ? 1 : 0}|${o.skin || 0}|${o.helmet || ''}|${o.hat || ''}|${o.weapon || ''}|${o.team || ''}|${o.look || ''}|${o.plate ? 1 : 0}|${o.kit || ''}`;
    blit(ctx, sprite(key, R, H_BOX, (c) => drawHorse(c, o, mode, f), [-9, 11]), H_BOX, x, y, s);
  }));
}

// ---------- dieren ----------

const S_BOX = [-9, -13, 11, 2];

function drawSheepFig(c, o, mode, f) {
  const a = (f / FR) * TAU;
  const walk = mode === 'walk';
  const graze = mode === 'graze';
  const bob = walk ? Math.abs(Math.sin(a)) * 0.7 : 0;
  const wool = o.black ? '#4f4844' : '#f2eee6';
  const woolDark = o.black ? '#36302c' : '#d4cdbf';
  for (const [lx, ph, far] of [[-3.6, 0, true], [2.2, Math.PI, true], [-2.2, Math.PI, false], [3.8, 0, false]]) {
    const sw = walk ? Math.sin(a + ph) * 1.1 : 0;
    line(c, lx, -3.4 - bob, lx + sw, -0.4, far ? '#2a2420' : '#3a3330', 1.15);
  }
  const blobs = [[-3.4, -6, 3.3], [0, -7.3, 3.8], [3.2, -6.2, 3.3], [-0.4, -4.4, 3.5], [2.6, -4.3, 3]];
  for (const [bx, by, r] of blobs) disc(c, bx + 0.5, by - bob + 0.7, r, woolDark);
  for (const [bx, by, r] of blobs) disc(c, bx, by - bob, r * 0.92, wool);
  c.fillStyle = o.black ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.9)';
  for (const [bx, by] of [[-3.6, -8], [-0.6, -9.8], [2.4, -8.6], [-1.8, -6.4]]) { c.beginPath(); c.arc(bx, by - bob, 1.3, 0, TAU); c.fill(); }
  const hx = graze ? 6.3 : 6.1; const hy = graze ? -2.6 : -7.4 - bob;
  c.fillStyle = '#2d2724';
  c.beginPath(); c.ellipse(hx, hy, 2.3, 1.75, graze ? 0.9 : 0.25, 0, TAU); c.fill();
  c.fillStyle = '#4a403a'; c.beginPath(); c.ellipse(hx - 1.6, hy - 1.2, 1.3, 0.55, -0.5, 0, TAU); c.fill();
  disc(c, hx + 0.6, hy - 0.5, 0.35, '#d8d0c0');
  disc(c, hx - 1.4, hy - 1.6, 1.3, wool);
}

// Schapen: o.kind = 'ewe' | 'ram' | 'lamb', o.coat = vacht (0 crème met donkere kop, 1 crème met lichte kop, 2 bruin, 3 grijs, 4 zwart).
// o.walking, o.graze (plukt gras: fase o.phase), o.lie (ligt), o.look (-1/1: kijkt opzij)
const FLEECE = [['#e8dfcc', '#4a4038'], ['#ece3cf', '#e4d6bf'], ['#7a5f49', '#33281f'], ['#b6ada0', '#4d463f'], ['#4d443d', '#241e1a']];
export function sheepOpts(kind = 'ewe', coat = 0) { const [body, skin] = FLEECE[coat] || FLEECE[0]; return { look: kind, body, skin }; }
export function sheep(ctx, x, y, o = {}) {
  const s = sz(o); const coat = o.black ? 4 : o.coat || 0; const lamb = o.kind === 'lamb'; const k = lamb ? 0.62 : 1;
  if (o.face != null) footShadow(ctx, x, y, s, o.face, 0, 0.21 * k, 0.13 * k, 'rgba(20,35,10,0.24)');
  else { ctx.fillStyle = 'rgba(20,35,10,0.24)'; ctx.beginPath(); ctx.ellipse(x + 1 * s, y, 7 * s * k, 2.4 * s * k, 0, 0, TAU); ctx.fill(); }
  const mode = o.walking ? 'walk' : o.lie ? 'lie' : o.graze ? 'graze' : 'idle';
  const f = mode === 'walk' || mode === 'graze' ? frameOf(o.phase) : mode === 'idle' && o.look ? (o.look > 0 ? 2 : 6) : 0;
  const q = sheepOpts(o.kind, coat); if (o.thumb) q.thumb = true;
  const f3 = S3.getFig('s', q, mode, f, needOf(ctx, s), o.face);
  drawFaced(ctx, x, y, s, o.face, f3, () => {
    const R = resFor(ctx, s); const m2 = mode === 'lie' ? 'idle' : mode; const f2 = m2 === 'walk' ? f : 0;
    const key = `s|${m2}${f2}|${R}|${coat === 4 || coat === 2 ? 1 : 0}`;
    blit(ctx, sprite(key, R, S_BOX, (c) => drawSheepFig(c, { ...o, black: coat === 4 || coat === 2 }, m2, f2)), S_BOX, x, y, s * (lamb ? 0.68 : 1));
  });
}

// Wild per volk (beastmodels.js). Getekend zolang het 3D-beeld nog niet klaar is: lijf, poten, hals en kop met wat het dier
// herkenbaar maakt. bz = hoogte van het lijf, r = dikte, l = halve lengte, lw = dikte van de poten, nx/ny = kop t.o.v. de borst.
const WILD_BOX = [-18, -36, 24, 7];
const BEAST2D = {
  hippo: { c: '#8f7a80', c2: '#c48f8a', leg: '#6f5c63', bz: 7.6, r: 5, l: 8.4, lw: 3, nx: 5, ny: -1, hl: 6, hr: 3 },
  ibex: { c: '#a3794a', c2: '#dcc8a4', leg: '#4a3420', bz: 9.4, r: 2.9, l: 5.6, lw: 1.3, nx: 2.6, ny: -5, hl: 4.2, hr: 1.4, horn: 'ibex' },
  sika: { c: '#99562c', c2: '#e2d0b0', leg: '#7a4724', bz: 10.8, r: 2.7, l: 5.8, lw: 1.1, nx: 2.4, ny: -6.2, hl: 4.2, hr: 1.25, horn: 'antler', pat: 'spots' },
  aurochs: { c: '#4a2f20', c2: '#6a4830', leg: '#2a1a11', bz: 11, r: 4.4, l: 7.6, lw: 2, nx: 4, ny: -1.6, hl: 5.4, hr: 2.2, horn: 'bull', tail: 6 },
  leopard: { c: '#cc9c56', c2: '#f0e2c2', leg: '#c89a58', bz: 7.6, r: 2.5, l: 5.8, lw: 1.5, nx: 3.2, ny: -2, hl: 2.4, hr: 1.9, pat: 'dots', tail: 'cat' },
  tiger: { c: '#cf7424', c2: '#f5e6cc', leg: '#cc7a30', bz: 8.8, r: 3, l: 6.8, lw: 1.9, nx: 3.6, ny: -2, hl: 2.8, hr: 2.3, pat: 'stripes', tail: 'cat' },
  bear: { c: '#61401f', c2: '#7a5330', leg: '#3f2615', bz: 9, r: 4.4, l: 6.4, lw: 2.6, nx: 3.8, ny: -0.6, hl: 4.4, hr: 2.5, snout: '#c79a66' },
  elk: { c: '#553a27', c2: '#6e5038', leg: '#a59480', bz: 14.2, r: 3.7, l: 7, lw: 1.5, nx: 4, ny: -4.6, hl: 6, hr: 1.9, horn: 'palm' },
};
function drawBeastFig(c, look, mode, f) {
  const B = BEAST2D[look] || BEAST2D.ibex;
  const a = (f / FR) * TAU; const walk = mode === 'walk'; const atk = mode === 'atk'; const dead = mode === 'dead';
  const lunge = atk ? [1.4, 0.9, 0.2, -0.3, -0.6, -0.5, 0.3, 1.2][f] : 0;
  const by = dead ? -B.r * 0.9 : -B.bz - (walk ? Math.abs(Math.sin(a)) * 0.4 : 0); const bx = lunge;
  const hoof = look === 'hippo' || B.pat === 'dots' || B.pat === 'stripes' ? B.leg : '#17110c';
  for (const [k, ph, far] of [[-0.62, 0, true], [0.66, Math.PI, true], [-0.72, Math.PI, false], [0.56, 0, false]]) {
    const lx = k * B.l; const sw = walk ? Math.sin(a + ph) * B.bz * 0.2 : 0;
    const col = far ? shade(B.leg, -0.25) : B.leg;
    if (dead) { line(c, lx, by + 1, lx + (far ? 1.6 : -1.6), by + 1 + B.bz * 0.5 + (far ? -1 : 0), col, B.lw); continue; }
    line(c, lx + bx * 0.5, by, lx + sw * 0.5, by * 0.45, shade(B.c, far ? -0.3 : -0.1), B.lw * 1.7);
    line(c, lx + sw * 0.5, by * 0.48, lx + sw, -0.6, col, B.lw);
    c.fillStyle = hoof; c.fillRect(lx + sw - B.lw * 0.55, -1.3, B.lw * 1.3, 1.3);
  }
  if (B.tail === 'cat') { c.strokeStyle = B.c; c.lineWidth = 1.3; c.beginPath(); c.moveTo(bx - B.l, by - 0.6); c.bezierCurveTo(bx - B.l - 4, by + 2, bx - B.l - 5, by + 3, bx - B.l - 7, dead ? -1 : by - 3); c.stroke(); disc(c, bx - B.l - 7, dead ? -1 : by - 3, 0.9, '#17100b'); }
  else if (B.tail && !dead) { line(c, bx - B.l, by - 2, bx - B.l - 1, by + B.tail, B.c, 0.8); disc(c, bx - B.l - 1, by + B.tail + 0.6, 0.9, '#17110c'); }
  // lijf met een lichtere buik en licht op de rug
  c.fillStyle = B.c; c.beginPath(); c.ellipse(bx, by, B.l, B.r, 0, 0, TAU); c.fill();
  if (look === 'bear' || look === 'elk' || look === 'aurochs') { c.beginPath(); c.ellipse(bx + B.l * 0.45, by - B.r * 0.45, B.l * 0.42, B.r * 0.75, 0, 0, TAU); c.fill(); }
  c.save(); c.beginPath(); c.ellipse(bx, by, B.l, B.r, 0, 0, TAU); c.clip();
  c.fillStyle = B.c2; c.globalAlpha = 0.6; c.beginPath(); c.ellipse(bx, by + B.r * 0.95, B.l * 0.85, B.r * 0.55, 0, 0, TAU); c.fill(); c.globalAlpha = 1;
  if (B.pat === 'stripes') { c.strokeStyle = '#17100b'; c.lineWidth = 0.8; for (let i = 0; i < 8; i++) { const x = bx - B.l + 1.2 + i * 1.7; c.beginPath(); c.moveTo(x, by - B.r); c.quadraticCurveTo(x + 0.7, by, x - 0.1, by + B.r * 0.6); c.stroke(); } }
  if (B.pat === 'dots' || B.pat === 'spots') for (let i = 0; i < 24; i++) disc(c, bx - B.l + 1 + (i % 8) * 1.45 + (i >> 3) * 0.6, by - B.r * 0.62 + (i >> 3) * B.r * 0.55, B.pat === 'dots' ? 0.42 : 0.34, B.pat === 'dots' ? '#21150c' : '#f3e9d2');
  c.fillStyle = 'rgba(255,240,210,0.16)'; c.beginPath(); c.ellipse(bx, by - B.r * 0.7, B.l * 0.75, B.r * 0.35, 0, 0, TAU); c.fill();
  c.restore();
  // hals en kop
  const nod = walk ? Math.sin(a * 2) * 0.2 : dead ? 0 : Math.sin(a) * 0.5;
  const nx = bx + B.l * 0.75; const hx = nx + B.nx + (atk ? 0.6 : 0); const hy = dead ? -B.hr - 0.2 : by + B.ny * (atk && B.horn ? 0.35 : 1) + nod;
  line(c, nx, by - B.r * 0.1, hx, hy, B.c, B.hr * 2.1);
  const th = dead ? 0.05 : atk && B.horn ? 0.9 : 0.45; const dx = Math.cos(th); const dy = Math.sin(th);
  line(c, hx, hy, hx + dx * B.hl * 0.55, hy + dy * B.hl * 0.55, B.c, B.hr * 1.9);
  line(c, hx + dx * B.hl * 0.5, hy + dy * B.hl * 0.5, hx + dx * B.hl, hy + dy * B.hl, B.snout || B.c, look === 'hippo' ? B.hr * 2 : B.hr * 1.25);
  disc(c, hx + dx * (B.hl + B.hr * 0.45), hy + dy * B.hl, 0.55, '#17100c');
  disc(c, hx + dx * B.hl * 0.35 + dy * B.hr * 0.5, hy + dy * B.hl * 0.35 - B.hr * 0.45, 0.5, '#0d0907');
  c.fillStyle = shade(B.c, -0.2); c.beginPath(); c.ellipse(hx - 0.8, hy - B.hr, 0.8, 1.2, -0.4, 0, TAU); c.fill();
  c.lineCap = 'round';
  if (B.horn === 'ibex') { c.strokeStyle = '#66543f'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(hx, hy - 1.2); c.bezierCurveTo(hx + 0.4, hy - 6.5, hx - 4.6, hy - 8.4, hx - 7.4, hy - 4); c.stroke(); }
  if (B.horn === 'antler') { c.strokeStyle = '#c0a273'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(hx, hy - 1); c.quadraticCurveTo(hx - 3, hy - 5, hx - 1, hy - 9.4); c.moveTo(hx - 0.8, hy - 3); c.lineTo(hx + 2, hy - 4.6); c.moveTo(hx - 1.7, hy - 5.6); c.lineTo(hx + 1.6, hy - 7.4); c.moveTo(hx - 1.6, hy - 6.4); c.lineTo(hx - 3.6, hy - 9); c.stroke(); }
  if (B.horn === 'bull') { c.strokeStyle = '#d6c9a8'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(hx + 0.6, hy - 1.8); c.bezierCurveTo(hx + 0.6, hy - 5, hx + 4, hy - 5.4, hx + 5.4, hy - 3.6); c.stroke(); }
  if (B.horn === 'palm') { line(c, hx, hy - 1.4, hx - 1, hy - 4, '#c8ad80', 1); c.fillStyle = '#c8ad80'; c.beginPath(); c.ellipse(hx - 2.4, hy - 6.2, 3.7, 2.1, -2.2, 0, TAU); c.fill(); c.strokeStyle = '#d8c39a'; c.lineWidth = 0.6; c.beginPath(); for (let i = 0; i < 5; i++) { const q = -2.7 + i * 0.42; c.moveTo(hx - 2.4 + Math.cos(q) * 2.4, hy - 6.2 + Math.sin(q) * 2.6); c.lineTo(hx - 2.4 + Math.cos(q) * 4.6, hy - 6.2 + Math.sin(q) * 5); } c.stroke(); }
  c.lineCap = 'butt';
}

// Een wild dier. o.look = soort (BEASTS in rules.js), o.walking, o.attack (0..1, 0 = de klap), o.dead = gedood (ligt), anders
// grazen of rondkijken (o.phase). De schaduw volgt de lengte van het dier.
export function beast(ctx, x, y, o = {}) {
  const s = sz(o); const B = BEAST2D[o.look] || BEAST2D.ibex; const len = B.l / 26;
  if (o.face != null) footShadow(ctx, x, y, s, o.face, 0.02, len + 0.06, Math.max(0.08, B.r / 34), 'rgba(15,25,8,0.3)');
  else { ctx.fillStyle = 'rgba(15,25,8,0.3)'; ctx.beginPath(); ctx.ellipse(x + 1 * s, y, B.l * 1.3 * s, B.r * 0.7 * s, 0, 0, TAU); ctx.fill(); }
  let [mode, f] = modeOf(o, FR);
  if (mode === 'run') mode = 'walk';
  if (o.dead) { mode = 'dead'; f = 0; } else if (mode === 'idle') f = frameOf(o.phase);
  const f3 = S3.getFig('a', { look: o.look, thumb: o.thumb }, mode, f, needOf(ctx, s), o.face);
  drawFaced(ctx, x, y, s, o.face, f3, () => {
    const R = resFor(ctx, s); const f2 = mode === 'idle' ? 0 : f;
    blit(ctx, sprite(`w|${o.look}|${mode}${f2}|${R}`, R, WILD_BOX, (c) => drawBeastFig(c, o.look, mode, f2)), WILD_BOX, x, y, s);
  });
}

// ---------- eenheden van de volkeren ----------

const BRONZE = '#c8963e';

// helm of hoofddeksel van een elite-eenheid
function eliteHead(c, look, hx, hy, team, skin, capped = false) {
  if (look === 'immortal' || look === 'lionguard' || look === 'berserker' || look === 'huskarl') { // baard (Vikingen: ros en vol)
    c.fillStyle = look === 'berserker' ? '#a8642c' : look === 'huskarl' ? '#7a4a22' : '#2a1a10';
    c.beginPath(); c.moveTo(hx - 1.6, hy + 0.4); c.quadraticCurveTo(hx + 0.4, hy + (look === 'berserker' || look === 'huskarl' ? 5.4 : 4.6), hx + 2.6, hy + 0.6); c.closePath(); c.fill();
  }
  if (look === 'janissary') { c.fillStyle = '#1f1a16'; c.beginPath(); c.ellipse(hx + 1.5, hy + 1, 1.4, 0.45, 0.15, 0, TAU); c.fill(); } // snor
  if (look === 'hoplite') { // Korinthische helm met dwarse kam
    c.fillStyle = BRONZE; c.beginPath(); c.arc(hx, hy - 0.2, 2.95, Math.PI * 0.9, Math.PI * 2.25); c.lineTo(hx + 1.2, hy + 2.6); c.lineTo(hx - 2.6, hy + 2.2); c.closePath(); c.fill();
    c.fillStyle = '#2a1a10'; c.fillRect(hx + 0.6, hy - 0.6, 2.2, 0.7); c.fillRect(hx + 1, hy - 0.2, 0.5, 2.2);
    c.fillStyle = 'rgba(255,240,200,0.5)'; c.beginPath(); c.arc(hx - 1, hy - 1.6, 0.9, 0, TAU); c.fill();
    if (!capped) { // kam (niet onder een schilddak)
      c.fillStyle = team || '#b03a2e'; c.beginPath(); c.ellipse(hx - 0.4, hy - 3.6, 3.6, 1.6, -0.15, Math.PI, 0); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.2)'; for (let i = -3; i < 3; i++) c.fillRect(hx - 0.4 + i * 1.1, hy - 4.6, 0.35, 1.2);
    }
  } else if (look === 'samurai') { // kabuto met gouden hoorns
    c.fillStyle = '#25242a'; c.beginPath(); c.arc(hx, hy - 0.4, 3, Math.PI, 0); c.fill();
    c.fillStyle = '#3a3840'; c.beginPath(); c.moveTo(hx - 3.6, hy - 0.5); c.lineTo(hx + 3.4, hy - 0.5); c.lineTo(hx + 4, hy + 1.2); c.lineTo(hx - 4.2, hy + 1.2); c.closePath(); c.fill();
    c.strokeStyle = '#e0b23a'; c.lineWidth = 0.7;
    c.beginPath(); c.moveTo(hx + 0.6, hy - 2.6); c.quadraticCurveTo(hx - 1.4, hy - 5.4, hx - 1.8, hy - 7); c.moveTo(hx + 0.6, hy - 2.6); c.quadraticCurveTo(hx + 2.6, hy - 5.4, hx + 3, hy - 7); c.stroke();
    c.fillStyle = '#b8322a'; c.fillRect(hx + 0.8, hy + 0.4, 1.8, 1.2);
  } else if (look === 'peltast') { // vilten muts
    c.fillStyle = '#7a5129'; c.beginPath(); c.arc(hx, hy - 0.6, 2.7, Math.PI, 0); c.fill();
    c.beginPath(); c.moveTo(hx - 1, hy - 3); c.quadraticCurveTo(hx + 0.4, hy - 6, hx + 2, hy - 4.6); c.lineTo(hx + 1.6, hy - 2.4); c.fill();
  } else if (look === 'lionguard') { // hoge kegelmuts met gouden band
    c.fillStyle = '#244e8f'; c.beginPath(); c.moveTo(hx - 2.7, hy - 0.8); c.lineTo(hx - 1.8, hy - 6.4); c.lineTo(hx + 1.9, hy - 6.4); c.lineTo(hx + 2.8, hy - 0.8); c.closePath(); c.fill();
    c.fillStyle = '#e0b23a'; c.fillRect(hx - 2.7, hy - 1.6, 5.5, 0.9); c.fillRect(hx - 1.9, hy - 6.8, 3.8, 0.6);
  } else if (look === 'immortal') { // stoffen tiara
    c.fillStyle = '#e8dcc0'; c.beginPath(); c.moveTo(hx - 2.8, hy - 0.4); c.lineTo(hx - 2.2, hy - 4.6); c.quadraticCurveTo(hx, hy - 5.6, hx + 2.2, hy - 4.6); c.lineTo(hx + 2.8, hy - 0.4); c.closePath(); c.fill();
    c.fillStyle = '#1f9a9a'; c.fillRect(hx - 2.6, hy - 2.2, 5.2, 0.8);
    c.fillStyle = '#e8dcc0'; c.beginPath(); c.moveTo(hx - 2.8, hy - 0.4); c.lineTo(hx - 3.3, hy + 2.6); c.lineTo(hx - 1.6, hy + 2.6); c.lineTo(hx - 1.4, hy); c.fill();
  } else if (look === 'chukonu') { // gelakte helm met nekscherm en een rode kwast
    c.fillStyle = '#3a3436'; c.beginPath(); c.arc(hx, hy - 0.5, 2.9, Math.PI, 0); c.fill();
    c.fillStyle = '#2a2628'; c.fillRect(hx - 3.3, hy - 0.7, 2.2, 3.2); c.fillRect(hx - 3.1, hy - 0.7, 6.2, 0.8);
    c.fillStyle = '#e0b23a'; c.fillRect(hx - 0.3, hy - 3.6, 0.6, 0.8);
    if (!capped) disc(c, hx, hy - 4.2, 0.9, '#c0392b');
  } else if (look === 'janissary') { // hoge witte börk die naar achter valt, met een gouden lepelhouder vooraan
    c.fillStyle = '#efe8d8'; c.beginPath(); c.moveTo(hx - 2.6, hy - 1); c.lineTo(hx - 2, hy - 7.4); c.quadraticCurveTo(hx - 0.2, hy - 8.4, hx + 1.6, hy - 7.2); c.lineTo(hx + 2.7, hy - 1); c.closePath(); c.fill();
    c.fillStyle = '#ddd3bf'; c.beginPath(); c.moveTo(hx - 2, hy - 6.8); c.quadraticCurveTo(hx - 4.4, hy - 4, hx - 4, hy + 1.6); c.lineTo(hx - 2.6, hy + 1.2); c.lineTo(hx - 2.3, hy - 2); c.closePath(); c.fill();
    c.fillStyle = '#c9a24a'; c.fillRect(hx - 2.7, hy - 1.7, 5.4, 0.8); c.fillRect(hx + 0.6, hy - 4.4, 1, 2.8);
  } else if (look === 'berserker') { // berenkop als kap, met oren en snuit boven het voorhoofd
    c.fillStyle = '#5a3e28'; c.beginPath(); c.arc(hx - 0.2, hy - 0.6, 3.2, Math.PI * 0.85, Math.PI * 2.1); c.lineTo(hx - 3.6, hy + 4); c.lineTo(hx - 2.6, hy + 0.6); c.closePath(); c.fill();
    disc(c, hx - 2, hy - 3.4, 0.9, '#4a3220'); disc(c, hx + 1.4, hy - 3.6, 0.9, '#4a3220');
    c.fillStyle = '#6b4a30'; c.beginPath(); c.ellipse(hx + 2.4, hy - 1.6, 1.6, 0.9, 0.1, 0, TAU); c.fill();
    disc(c, hx + 3.7, hy - 1.7, 0.4, '#140d08');
  } else if (look === 'huskarl') { // spangenhelm met neusstuk
    c.fillStyle = '#9aa3ad'; c.beginPath(); c.arc(hx, hy - 0.4, 3, Math.PI, 0); c.lineTo(hx + 3, hy + 0.1); c.lineTo(hx - 3, hy + 0.1); c.fill();
    c.fillStyle = '#6a7078'; c.fillRect(hx - 0.3, hy - 3.4, 0.6, 3.4); c.fillRect(hx - 3, hy - 0.5, 6, 0.6); c.fillRect(hx + 1.7, hy - 0.4, 0.6, 2.4);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(hx - 1.2, hy - 1.8, 0.8, 0, TAU); c.fill();
  }
}

// volken-elite zonder schild (geen schilddak) en hun huidskleur
const NO_SHIELD = new Set(['samurai', 'chukonu', 'janissary', 'berserker']);
const E_SKIN = { samurai: 1, immortal: 2, lionguard: 2, chukonu: 1, janissary: 1 };
const eSkin = (o) => o.skin || E_SKIN[o.look] || 0;

// bijl in 2D: steel van (x0,y0) naar (x1,y1), blad aan het einde
function axe2d(c, x0, y0, x1, y1, big) {
  line(c, x0, y0, x1, y1, '#6b4523', big ? 0.9 : 0.75);
  const dx = x1 - x0; const dy = y1 - y0; const l = Math.hypot(dx, dy) || 1; const ux = dx / l; const uy = dy / l;
  const nx = uy; const ny = -ux; const k = big ? 1.5 : 1;
  c.fillStyle = '#c9d0d8'; c.beginPath();
  c.moveTo(x1 - ux * 0.4 * k, y1 - uy * 0.4 * k);
  c.lineTo(x1 + nx * 2.4 * k + ux * 1.4 * k, y1 + ny * 2.4 * k + uy * 1.4 * k);
  c.lineTo(x1 + nx * 2.6 * k - ux * 1.8 * k, y1 + ny * 2.6 * k - uy * 1.8 * k);
  c.lineTo(x1 - ux * 1.6 * k, y1 - uy * 1.6 * k); c.closePath(); c.fill();
}

const LOOK = {
  hoplite: { body: '#8a2f22', leg: '#5a3a24', armor: BRONZE },
  peltast: { body: '#c9a24a', leg: '#6b4a2b' },
  samurai: { body: '#2b2a30', leg: '#1e1d22', armor: '#7a1f1f' },
  lionguard: { body: '#2c5fae', leg: '#6b4a2b', armor: '#e0b23a' },
  immortal: { body: '#e8dcc0', leg: '#e8dcc0', armor: '#1f9a9a' },
  chukonu: { body: '#9c3a2a', leg: '#2a2a30', armor: '#6e3f22' },
  janissary: { body: '#2f4f9a', leg: '#e8dcc0', armor: '#c9a24a' },
  berserker: { body: '#5a4636', leg: '#5a4a3a', armor: '#5a3e28' },
  huskarl: { body: '#7a2a24', leg: '#5a4a3a', armor: '#8a9098' },
};

function drawElite(c, o, mode, f) {
  const look = o.look;
  const L = LOOK[look];
  const a = (f / FR) * TAU;
  const walk = mode === 'walk';
  const sw = walk ? Math.sin(a) : 0;
  const bob = walk ? Math.abs(Math.cos(a)) * 0.55 : 0;
  const skin = SKIN[eSkin(o)];
  const team = o.team || '#c0392b';
  const hipY = -5.4 - bob; const ty = -11.9 - bob; const hx = 0.3; const hy = ty - 2.9;
  const roof = !!o.roof && !NO_SHIELD.has(look); // formatie Schilddak (enkel wie een schild draagt)
  const long = look === 'immortal' || look === 'janissary'; // lang kleed
  // rugvlag (samoerai) of pijlkoker (onsterfelijke)
  if (look === 'samurai') { line(c, -2.2, ty + 2, -2.6, ty - 11, '#3a2a1a', 0.6); c.fillStyle = team; c.fillRect(-2.5, ty - 11, 3.4, 5.6); c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.arc(-0.8, ty - 8.2, 0.9, 0, TAU); c.fill(); }
  if (look === 'immortal' || look === 'chukonu') { c.save(); c.translate(-2.4, ty + 1.4); c.rotate(-0.3); c.fillStyle = look === 'chukonu' ? '#5a3a22' : '#6b4523'; c.fillRect(-0.9, -1, 1.8, 6); c.restore(); }
  if (look === 'berserker') { // berenvel over de rug, tot aan de knieën
    c.fillStyle = L.armor; c.beginPath(); c.moveTo(-1.4, ty - 2); c.quadraticCurveTo(-4.6, ty + 2, -4.4, hipY + 3.6); c.lineTo(-2.6, hipY + 3); c.lineTo(-1.8, hipY + 4); c.lineTo(-0.6, ty + 2); c.closePath(); c.fill();
  }
  // benen
  const leg = (dx, s, col) => {
    const fx = dx + s * 2.3; const lift = walk ? Math.max(0, s) * 0.7 : 0;
    c.strokeStyle = col; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(dx * 0.7, hipY); c.lineTo(dx * 0.7 + s * 1.4, hipY + 2.6 - lift * 0.5); c.lineTo(fx, -1 - lift); c.stroke();
    c.fillStyle = look === 'hoplite' ? BRONZE : '#3a2a1c'; c.beginPath(); c.ellipse(fx + 0.55, -0.65 - lift, 1.35, 0.72, 0, 0, TAU); c.fill();
  };
  leg(-0.8, -sw, shade(L.leg, -0.18)); leg(0.8, sw, L.leg);
  if (!roof) arm(c, -1.9, ty + 1.1, walk ? -sw * 0.4 : 0.15, shade(L.body, -0.3), shade(skin, -0.12));
  // romp
  const torso = () => {
    c.beginPath(); c.moveTo(-2.8, ty + 1.3); c.quadraticCurveTo(-2.9, ty - 0.2, -1.3, ty - 0.45); c.lineTo(1.5, ty - 0.45);
    c.quadraticCurveTo(3.0, ty - 0.2, 2.9, ty + 1.3);
    if (long) { c.lineTo(3.6, -1.6); c.quadraticCurveTo(0.2, -0.8, -3.4, -1.6); } else { c.lineTo(3.35, hipY + 1.5); c.quadraticCurveTo(0.2, hipY + 2.3, -3.15, hipY + 1.5); }
    c.closePath();
  };
  torso(); c.fillStyle = look === 'berserker' ? skin : L.body; c.fill();
  c.save(); torso(); c.clip();
  if (look === 'hoplite') { c.fillStyle = BRONZE; c.fillRect(-3.2, ty - 0.6, 6.4, 5.4); c.fillStyle = 'rgba(255,240,200,0.35)'; c.fillRect(-2.4, ty + 0.4, 1.2, 3.6); c.fillStyle = 'rgba(80,50,20,0.5)'; for (let i = -2; i < 3; i++) c.fillRect(i * 1.2, hipY - 0.4, 0.5, 2.4); }
  if (look === 'samurai') { c.fillStyle = L.armor; for (let yy = ty; yy < hipY + 1.5; yy += 1.3) c.fillRect(-3.4, yy, 6.8, 0.65); c.fillStyle = '#e0b23a'; c.fillRect(-0.4, ty, 0.8, 5); }
  if (look === 'lionguard') { c.fillStyle = L.armor; c.fillRect(-3.3, ty + 3.4, 6.6, 0.8); c.fillRect(-0.5, ty, 1, 3.4); c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(-3, ty + 1, 1.2, 4); }
  if (look === 'immortal') { c.fillStyle = L.armor; for (let yy = ty + 1.5; yy < -2; yy += 2.2) for (let xx = -3 + ((yy | 0) % 2); xx < 3.4; xx += 1.6) c.fillRect(xx, yy, 0.7, 0.7); c.fillStyle = '#d4a017'; c.fillRect(-3.4, -2.6, 7, 0.7); }
  if (look === 'peltast') { c.fillStyle = team; c.fillRect(-3.4, ty + 3.6, 6.8, 0.8); }
  if (look === 'chukonu') { // leren lamellen met een koord in de teamkleur
    c.fillStyle = L.armor; for (let yy = ty + 0.4; yy < hipY + 0.6; yy += 1.25) c.fillRect(-3.4, yy, 6.8, 0.6);
    c.fillStyle = team; c.fillRect(-3.4, ty + 3.2, 6.8, 0.5);
  }
  if (look === 'janissary') { // gouden boord en een sjerp in de teamkleur
    c.fillStyle = L.armor; c.fillRect(0.4, ty, 0.7, 14); c.fillStyle = team; c.fillRect(-3.4, hipY - 0.8, 7, 1.3);
  }
  if (look === 'berserker') { // blote borst, broek en een gordel van bont
    c.fillStyle = 'rgba(120,70,40,0.25)'; c.fillRect(-0.6, ty + 1.2, 0.5, 3); c.fillStyle = L.leg; c.fillRect(-3.4, hipY + 0.2, 7, 3);
    c.fillStyle = L.armor; c.fillRect(-3.2, ty - 0.6, 6.6, 1.4);
  }
  if (look === 'huskarl') { // lange maliënkolder
    c.fillStyle = L.armor; c.fillRect(-3.4, ty - 0.6, 6.9, hipY - ty + 2.6);
    c.fillStyle = 'rgba(40,44,50,0.45)'; for (let yy = ty; yy < hipY + 1.8; yy += 0.9) for (let xx = -3.2 + ((yy * 2 | 0) % 2) * 0.45; xx < 3.4; xx += 0.9) c.fillRect(xx, yy, 0.4, 0.4);
  }
  c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(1, ty - 1, 4, 14);
  c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(-3.6, ty - 1, 1.3, 14);
  c.restore();
  if (!long) { c.fillStyle = '#3e2a18'; c.fillRect(-3.0, hipY - 0.45, 6.3, 0.95); }
  // schilden
  const sideShield = () => {
  if (look === 'hoplite') {
    disc(c, -2.4, ty + 4, 4.1, shade(BRONZE, -0.3)); disc(c, -2.4, ty + 4, 3.6, BRONZE);
    c.fillStyle = team; c.beginPath(); c.moveTo(-3.8, ty + 6); c.lineTo(-2.4, ty + 1.8); c.lineTo(-1, ty + 6); c.lineTo(-1.7, ty + 6); c.lineTo(-2.4, ty + 3.6); c.lineTo(-3.1, ty + 6); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,240,200,0.35)'; c.beginPath(); c.arc(-3.3, ty + 3, 1.3, 0, TAU); c.fill();
  } else if (look === 'peltast') {
    c.fillStyle = '#8a6238'; c.beginPath(); c.arc(-2.4, ty + 4, 3, 0.2, Math.PI - 0.2); c.quadraticCurveTo(-2.4, ty + 4.6, 0.4, ty + 4.6); c.fill();
    c.fillStyle = team; c.beginPath(); c.arc(-2.4, ty + 4.2, 1.2, 0, TAU); c.fill();
  } else if (look === 'lionguard') {
    roundShield(c, -2.6, ty + 3.8, 3.2, '#2c5fae');
    c.fillStyle = '#e0b23a'; c.beginPath(); c.ellipse(-2.6, ty + 3.9, 1.6, 0.9, 0, 0, TAU); c.fill(); c.beginPath(); c.arc(-1.4, ty + 3.2, 0.8, 0, TAU); c.fill();
  } else if (look === 'immortal') {
    c.fillStyle = '#a07a46'; c.fillRect(-4.8, ty + 0.4, 3.4, 7.4);
    c.strokeStyle = 'rgba(80,55,25,0.6)'; c.lineWidth = 0.35; for (let yy = ty + 1; yy < ty + 7.6; yy += 1) { c.beginPath(); c.moveTo(-4.8, yy); c.lineTo(-1.4, yy); c.stroke(); }
    c.fillStyle = team; c.fillRect(-3.6, ty + 3, 1, 1.4);
  } else if (look === 'huskarl') { // rond houten schild in de teamkleur met de hamer van Thor
    roundShield(c, -2.6, ty + 4, 3.5, team);
    c.fillStyle = '#e0b23a'; c.fillRect(-2.9, ty + 2.6, 0.6, 2.2); c.fillRect(-3.7, ty + 4.5, 2.2, 1);
  }
  };
  if (!roof) sideShield();
  // hoofd
  c.fillStyle = shade(skin, -0.12); c.fillRect(-0.6, ty - 1.5, 1.4, 1.3);
  head(c, { skin: eSkin(o), helmet: look === 'hoplite' || look === 'samurai' || look === 'chukonu' || look === 'huskarl' ? '#000' : null, hat: null }, hx, hy);
  eliteHead(c, look, hx, hy, team, skin, roof);
  // schilddak: boven de helm (hopliet), de muts (peltast) of de hoge muts/tiara (leeuwenwacht, onsterfelijke)
  const shX = hx - 0.5; const shY = hy - (look === 'lionguard' ? 7.6 : look === 'immortal' ? 6.1 : look === 'peltast' ? 4.6 : 3.8);
  if (roof) raisedArm(c, -1.9, ty + 1.1, shX - 1.4, shY + 1.3, shade(L.body, -0.12), skin);
  // wapen in de voorste hand
  const sleeve = shade(L.body, -0.06);
  if (look === 'samurai') {
    const [ex, ey] = arm(c, 2.1, ty + 1.1, walk ? 0.8 + sw * 0.1 : 0.9, sleeve, skin, 4.2);
    c.save(); c.translate(ex, ey); c.rotate(0.35);
    c.strokeStyle = '#e8edf2'; c.lineWidth = 0.75; c.beginPath(); c.moveTo(0, -1); c.quadraticCurveTo(0.8, -5, 0.2, -9.5); c.stroke();
    c.fillStyle = '#e0b23a'; c.fillRect(-1, -1.3, 2, 0.6); c.fillStyle = '#1e1d22'; c.fillRect(-0.4, -0.7, 0.8, 2.4);
    c.restore(); disc(c, ex, ey, 0.8, skin);
  } else if (look === 'peltast') {
    const [ex, ey] = arm(c, 2.1, ty + 1.1, walk ? 2.4 : 2.6, sleeve, skin, 4.2);
    for (const d of [0, 0.9]) { line(c, ex - 3 + d, ey + 2.6, ex + 3.6 + d, ey - 4, '#7a5129', 0.6); c.fillStyle = '#d5dbe2'; c.beginPath(); c.moveTo(ex + 4.4 + d, ey - 4.8); c.lineTo(ex + 3.2 + d, ey - 4.2); c.lineTo(ex + 3.8 + d, ey - 3.4); c.fill(); }
    disc(c, ex, ey, 0.8, skin);
  } else if (look === 'chukonu') { // herhaalkruisboog voor de borst, met de pijlenbak bovenop
    const [ex, ey] = arm(c, 2.1, ty + 1.1, walk ? 1.4 + sw * 0.1 : 1.45, sleeve, skin, 3.6);
    line(c, ex - 3.4, ey + 0.6, ex + 3.6, ey - 0.4, '#6b4523', 1.1);
    c.fillStyle = '#5a3a22'; c.fillRect(ex - 1.6, ey - 2.4, 3, 1.9); c.fillStyle = '#e0b23a'; c.fillRect(ex - 1.6, ey - 2.6, 3, 0.4);
    line(c, ex + 3.2, ey - 3, ex + 3.8, ey + 2.2, '#4a3020', 0.7);
    disc(c, ex, ey, 0.8, skin);
  } else if (look === 'janissary') { // lang roer met de kolf in de hand, de loop schuin over de schouder
    const [ex, ey] = arm(c, 2.1, ty + 1.1, walk ? 0.55 + sw * 0.1 : 0.6, sleeve, skin, 4);
    line(c, ex + 0.4, ey + 2.6, ex - 0.6, ty - 3.4, '#7a4a22', 1.2);
    line(c, ex - 0.6, ty - 3.4, ex - 2.2, -30, '#3e3a38', 0.7);
    c.fillStyle = '#c9a24a'; c.fillRect(ex - 0.5, ey - 1.6, 1.1, 0.6);
    disc(c, ex, ey, 0.8, skin);
  } else if (look === 'berserker') { // twee bijlen
    const [ex, ey] = arm(c, 2.1, ty + 1.1, walk ? 2 + sw * 0.2 : 2.3, sleeve, skin, 4.2);
    axe2d(c, ex - 1.2, ey + 1.6, ex + 2.2, ey - 4.2);
    disc(c, ex, ey, 0.8, skin);
    if (!roof) axe2d(c, -4.2, ty + 4.2, -5.6, ty + 9.6);
  } else if (look === 'huskarl') { // grote Deense bijl met een lange steel
    const [ex, ey] = arm(c, 2.1, ty + 1.1, walk ? 0.7 + sw * 0.1 : 0.75, sleeve, skin, 4);
    axe2d(c, ex - 0.4, ey + 3.4, ex + 1.8, ty - 9, true);
    disc(c, ex, ey, 0.8, skin);
  } else {
    // speer (hopliet, leeuwenwacht, onsterfelijke)
    const [ex, ey] = arm(c, 2.1, ty + 1.1, walk ? 0.45 + sw * 0.1 : 0.5, sleeve, skin, 4);
    line(c, ex + 0.2, 1.2, ex + 1.3, -28, '#7a5129', 0.95);
    c.fillStyle = look === 'hoplite' ? BRONZE : '#d5dbe2'; c.beginPath(); c.moveTo(ex + 1.45, -30.6); c.lineTo(ex + 0.55, -27.4); c.lineTo(ex + 2.2, -27.5); c.closePath(); c.fill();
    if (look === 'immortal') disc(c, ex + 0.2, 1.4, 0.9, '#e0b23a'); // granaatappel onderaan de speer
    disc(c, ex, ey, 0.8, skin);
  }
  // schilddak: hetzelfde schild plat boven het hoofd
  if (roof) {
    if (look === 'hoplite') overheadShield(c, sideShield, -2.4, ty + 4, shX, shY, 4.1, 4.1, 0, 1);
    else if (look === 'lionguard') overheadShield(c, sideShield, -2.6, ty + 3.8, shX, shY, 3.2, 3.2, 0, 1.15);
    else if (look === 'immortal') overheadShield(c, sideShield, -3.1, ty + 4.1, shX, shY, 3.7, 1.7, -Math.PI / 2, 1.1);
    else if (look === 'huskarl') overheadShield(c, sideShield, -2.6, ty + 4, shX, shY, 3.5, 3.5, 0, 1.1);
    else overheadShield(c, sideShield, -2.4, ty + 4.4, shX, shY, 3, 1.8, 0, 1.2);
  }
}

export function elite(ctx, x, y, o = {}) {
  const s = sz(o);
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  if (o.die != null) lyingShadow(ctx, x, y, s, o); else { ctx.beginPath(); ctx.ellipse(x + 0.4 * s, y, 4.6 * s, 2 * s, 0, 0, TAU); ctx.fill(); }
  const [m3, f3i] = modeOf(o);
  const lk = LOOK[o.look] || {};
  const roof = o.roof && !NO_SHIELD.has(o.look) ? 1 : undefined;
  const f3 = S3.getFig('p', { body: lk.body, leg: lk.leg, look: o.look, team: o.team, skin: eSkin(o), roof, thumb: o.thumb }, m3, f3i, needOf(ctx, s), o.face);
  drawFaced(ctx, x, y, s, o.face, f3, () => fallen(ctx, x, y, o, () => {
    const R = resFor(ctx, s); const [mode, f] = flatMode(m3, f3i);
    blit(ctx, sprite(`e|${o.look}|${mode}${f}|${R}|${o.team || ''}|${o.skin || 0}|${roof ? 1 : 0}`, R, P_BOX, (c) => drawElite(c, o, mode, f), [-4.8, 4.4]), P_BOX, x, y, s);
  }));
}

// ---------- kameel, strijdwagen en olifant ----------

const C_BOX = [-13, -40, 15, 3];

function drawCamel(c, o, mode, f) {
  const a = (f / FR) * TAU; const walk = mode === 'walk';
  const coat = '#c9a46a'; const dark = shade(coat, -0.3);
  const bob = walk ? Math.abs(Math.sin(a)) * 0.8 : 0;
  const by = -14 - bob;
  for (const [lx, ph, far] of [[-5, 0, true], [4.2, Math.PI, true], [-3.6, Math.PI, false], [5.6, 0, false]]) {
    const sw = walk ? Math.sin(a + ph) : 0;
    c.strokeStyle = far ? shade(coat, -0.4) : shade(coat, -0.15); c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(lx, by + 2); c.lineTo(lx + sw * 1.2, by + 7.5); c.lineTo(lx + sw * 2.4, -0.8); c.stroke();
    c.fillStyle = '#5a4630'; c.fillRect(lx + sw * 2.4 - 0.9, -1.1, 1.8, 1);
  }
  c.strokeStyle = dark; c.lineWidth = 1; c.beginPath(); c.moveTo(-7.4, by - 0.4); c.quadraticCurveTo(-9, by + 2, -8.4, by + 5); c.stroke();
  c.fillStyle = coat; c.beginPath(); c.ellipse(-0.4, by, 7.4, 3.6, 0, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(-0.6, by - 3.2, 3.6, 3.2, 0, Math.PI, 0); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(-0.4, by + 1.8, 7, 1.6, 0, 0, Math.PI); c.fill();
  // lange gebogen hals en kop
  c.strokeStyle = coat; c.lineWidth = 2.6;
  c.beginPath(); c.moveTo(5.6, by - 0.6); c.quadraticCurveTo(10.6, by + 1, 10.4, by - 9.4); c.stroke();
  c.fillStyle = coat; c.beginPath(); c.ellipse(11.8, by - 10, 2.6, 1.3, 0.2, 0, TAU); c.fill();
  c.fillStyle = dark; c.beginPath(); c.ellipse(13.6, by - 9.6, 0.9, 0.9, 0, 0, TAU); c.fill();
  disc(c, 11.4, by - 10.6, 0.35, '#140d08');
  // zadeldek met kwasten
  c.fillStyle = o.team || '#b03a2e'; c.beginPath(); c.moveTo(-3.4, by - 4.6); c.lineTo(2.4, by - 4.6); c.lineTo(2.8, by + 1); c.lineTo(-3.8, by + 1); c.closePath(); c.fill();
  c.fillStyle = '#e0b23a'; for (let i = -3; i < 3; i += 1.3) c.fillRect(i, by + 1, 0.5, 1.4);
  // ruiter met hoofddoek en speer
  const skin = SKIN[2]; const sy = by - 5;
  line(c, 0, sy + 0.6, 1.6, sy + 4, '#e8dcc0', 1.7);
  const ty = sy - 5.6;
  c.fillStyle = '#e8dcc0'; c.beginPath(); c.moveTo(-2.4, sy + 0.6); c.lineTo(-2.2, ty); c.lineTo(2.2, ty); c.lineTo(2.6, sy + 0.6); c.closePath(); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0.8, ty, 2, 6);
  disc(c, 0.3, ty - 2.8, 2.5, skin);
  c.fillStyle = '#2f6fb5'; c.beginPath(); c.arc(0.1, ty - 3.2, 2.8, Math.PI * 0.9, Math.PI * 2.1); c.lineTo(-2.6, ty + 0.4); c.closePath(); c.fill();
  c.fillStyle = '#e0b23a'; for (let i = 0; i < 3; i++) c.fillRect(-2.4, ty - 2.6 + i * 1.1, 1.4, 0.5);
  disc(c, 1.6, ty - 2.9, 0.33, '#2a1a10');
  const [ex, ey] = arm(c, 1.9, ty + 1, 0.9, '#d9cdb0', skin, 3.8);
  line(c, ex - 1.4, ey + 5, ex + 2.4, ey - 17, '#7a5129', 0.9);
  c.fillStyle = '#d5dbe2'; c.beginPath(); c.moveTo(ex + 2.75, ey - 19.6); c.lineTo(ex + 1.75, ey - 16.6); c.lineTo(ex + 3.2, ey - 16.8); c.closePath(); c.fill();
}

const W_BOX = [-16, -30, 16, 3];

function drawChariot(c, o, mode, f) {
  const a = (f / FR) * TAU; const walk = mode === 'walk';
  // paard vooraan
  c.save(); c.translate(5, 0); c.scale(0.85, 0.85);
  drawHorse(c, { horse: '#e8e0d0', team: o.team, noRider: true }, mode, f);
  c.restore();
  // disselboom
  line(c, -6, -7, 4, -9, '#6b4523', 0.9);
  // wagenbak met groot wiel
  const team = o.team || '#c0392b';
  c.fillStyle = '#c39563'; c.beginPath(); c.moveTo(-12, -6.5); c.lineTo(-5, -6.5); c.lineTo(-5.6, -12.5); c.quadraticCurveTo(-9, -14.5, -12.4, -12); c.closePath(); c.fill();
  c.fillStyle = team; c.fillRect(-11.6, -11, 5.6, 1.4);
  c.fillStyle = '#e0b23a'; c.fillRect(-11.6, -8.6, 5.6, 0.8);
  const spin = walk ? a : 0;
  c.fillStyle = '#5a3a1e'; c.beginPath(); c.arc(-8.5, -4.6, 4.3, 0, TAU); c.fill();
  c.fillStyle = '#8a6238'; c.beginPath(); c.arc(-8.5, -4.6, 3.4, 0, TAU); c.fill();
  c.strokeStyle = '#5a3a1e'; c.lineWidth = 0.6;
  for (let k = 0; k < 6; k++) { const t = spin + (k / 6) * Math.PI; c.beginPath(); c.moveTo(-8.5 + Math.cos(t) * 3.4, -4.6 + Math.sin(t) * 3.4); c.lineTo(-8.5 - Math.cos(t) * 3.4, -4.6 - Math.sin(t) * 3.4); c.stroke(); }
  disc(c, -8.5, -4.6, 0.8, '#e0b23a');
  // wagenmenner met boog en nemes
  const skin = SKIN[2]; const ty = -19;
  c.fillStyle = '#efe6d0'; c.fillRect(-10.4, ty, 4.6, 7);
  c.fillStyle = team; c.fillRect(-10.4, ty + 3, 4.6, 0.9);
  disc(c, -8, ty - 2.6, 2.4, skin);
  c.fillStyle = '#2f6fb5'; c.beginPath(); c.arc(-8.2, ty - 3, 2.7, Math.PI * 0.9, Math.PI * 2.1); c.lineTo(-10.8, ty + 1.4); c.lineTo(-9.4, ty + 1.4); c.closePath(); c.fill();
  c.fillStyle = '#e0b23a'; for (let i = 0; i < 3; i++) c.fillRect(-10.6, ty - 2.2 + i * 1.2, 1.4, 0.5);
  disc(c, -6.8, ty - 2.6, 0.32, '#2a1a10');
  const [ex, ey] = arm(c, -6.4, ty + 1, 1.35, '#e6dcc4', skin, 4);
  c.strokeStyle = '#7a5129'; c.lineWidth = 0.85; c.beginPath(); c.arc(ex - 2.2, ey, 4.4, -0.95, 0.95); c.stroke();
}

const E_BOX = [-18, -46, 20, 3];

function drawElephant(c, o, mode, f) {
  const a = (f / FR) * TAU; const walk = mode === 'walk';
  const skinC = '#8c8a86'; const dark = shade(skinC, -0.3);
  const bob = walk ? Math.abs(Math.sin(a)) * 0.7 : 0;
  const by = -14 - bob;
  for (const [lx, ph, far] of [[-7, 0, true], [5, Math.PI, true], [-4.6, Math.PI, false], [7.4, 0, false]]) {
    const sw = walk ? Math.sin(a + ph) * 1.4 : 0;
    c.fillStyle = far ? shade(skinC, -0.35) : shade(skinC, -0.08);
    c.beginPath(); c.moveTo(lx - 1.9, by + 3); c.lineTo(lx + 1.9, by + 3); c.lineTo(lx + 1.7 + sw, -0.4); c.lineTo(lx - 1.7 + sw, -0.4); c.closePath(); c.fill();
    c.fillStyle = '#e8e0cc'; for (const d of [-0.8, 0.6]) c.fillRect(lx + d + sw - 0.3, -1, 0.7, 0.6);
  }
  c.strokeStyle = dark; c.lineWidth = 1; c.beginPath(); c.moveTo(-10, by - 1); c.quadraticCurveTo(-12.4, by + 2, -11.6, by + 6); c.stroke();
  c.fillStyle = skinC; c.beginPath(); c.ellipse(-1, by, 10.4, 6.6, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(-1, by + 3, 10, 3.2, 0, 0, Math.PI); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.ellipse(-3, by - 4.4, 7, 2, 0, 0, TAU); c.fill();
  // kleed in teamkleur
  const team = o.team || '#c0392b';
  c.fillStyle = team; c.beginPath(); c.moveTo(-7, by - 5.4); c.lineTo(4, by - 5.4); c.lineTo(5, by + 3); c.lineTo(-8, by + 3); c.closePath(); c.fill();
  c.fillStyle = '#e0b23a'; c.fillRect(-8, by + 2.2, 13, 0.9); for (let x = -7.4; x < 4.6; x += 1.6) disc(c, x, by + 3.6, 0.5, '#e0b23a');
  // kop, oor, slurf en slagtanden
  c.fillStyle = skinC; c.beginPath(); c.ellipse(9.4, by - 2.6, 4.6, 4.4, 0, 0, TAU); c.fill();
  c.fillStyle = shade(skinC, -0.15); c.beginPath(); c.ellipse(7.2, by - 2, 2.8, 4.2, -0.2, 0, TAU); c.fill();
  c.strokeStyle = skinC; c.lineWidth = 2.6; c.beginPath(); c.moveTo(12.6, by - 0.6); c.quadraticCurveTo(15.4, by + 5, 13.2 + (walk ? Math.sin(a) : 0), by + 10.4); c.stroke();
  c.strokeStyle = '#f4efe0'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(11.6, by + 1); c.quadraticCurveTo(15.6, by + 3, 16.4, by); c.stroke();
  disc(c, 10.6, by - 4, 0.45, '#140d08');
  c.fillStyle = team; c.beginPath(); c.ellipse(9.2, by - 6.6, 3, 1.2, 0, 0, TAU); c.fill();
  // torentje (howdah) met een boogschutter
  c.fillStyle = '#8a6238'; c.fillRect(-6, by - 13, 9, 7.6);
  c.fillStyle = '#e0b23a'; c.fillRect(-6, by - 13, 9, 1); c.fillRect(-6, by - 7.4, 9, 0.9);
  c.fillStyle = '#29a9a9'; c.beginPath(); c.moveTo(-7, by - 13); c.quadraticCurveTo(-1.5, by - 18, 4, by - 13); c.closePath(); c.fill();
  for (const x of [-6.6, 3.4]) line(c, x, by - 6, x, by - 13, '#6b4523', 0.6);
  const skin = SKIN[2];
  disc(c, -0.6, by - 15.2, 1.9, skin);
  c.fillStyle = '#e8dcc0'; c.beginPath(); c.arc(-0.6, by - 15.6, 2.1, Math.PI, 0); c.fill();
  // mahout op de nek
  disc(c, 6.6, by - 9.4, 1.6, skin);
  c.fillStyle = '#e8dcc0'; c.fillRect(5.4, by - 8, 2.6, 3.4);
}

// kameel en strijdwagen: 3D-model (figmodels.js), anders de getekende versie (de kameel iets kleiner: hij is hoog)
const K3D = 1.05; const C3D = 0.95;
export function camel(ctx, x, y, o = {}) {
  const s = sz(o);
  const s3 = s * C3D;
  if (o.face != null) footShadow(ctx, x, y, s3, o.face, 0, 0.3, 0.1, 'rgba(0,0,0,0.22)');
  else { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(x + 1 * s, y, 9 * s, 2.6 * s, 0, 0, TAU); ctx.fill(); }
  const [m3, f3i] = modeOf(o);
  const f3 = S3.getFig('k', { team: o.team, noRider: o.noRider, thumb: o.thumb }, m3, f3i, needOf(ctx, s3), o.face);
  if (!f3 && o.only3d && S3.enabled()) return;
  drawFaced(ctx, x, y, s3, o.face, f3, () => fallen(ctx, x, y, o, () => {
    const mode = o.walking && o.die == null ? 'walk' : 'idle'; const f = mode === 'idle' ? 0 : frameOf(o.phase); const R = resFor(ctx, s);
    blit(ctx, sprite(`k|${mode}${f}|${R}|${o.team || ''}`, R, C_BOX, (c) => drawCamel(c, o, mode, f), [-11, 12]), C_BOX, x, y, s);
  }));
}
export function chariot(ctx, x, y, o = {}) {
  const s = sz(o);
  const s3 = s * K3D;
  if (o.face != null) footShadow(ctx, x, y, s3, o.face, -0.07, 0.42, 0.22, 'rgba(0,0,0,0.22)');
  else { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(x, y, 13 * s, 3 * s, 0, 0, TAU); ctx.fill(); }
  const [m3, f3i] = modeOf(o);
  const f3 = S3.getFig('w', { team: o.team, thumb: o.thumb }, m3, f3i, needOf(ctx, s3), o.face);
  drawFaced(ctx, x, y, s3, o.face, f3, () => fallen(ctx, x, y, o, () => {
    const mode = o.walking && o.die == null ? 'walk' : 'idle'; const f = mode === 'idle' ? 0 : frameOf(o.phase); const R = resFor(ctx, s);
    blit(ctx, sprite(`w|${mode}${f}|${R}|${o.team || ''}`, R, W_BOX, (c) => drawChariot(c, o, mode, f), [-14, 14]), W_BOX, x, y, s);
  }));
}
export function elephant(ctx, x, y, o = {}) {
  const s = sz(o);
  // 3D-model (figmodels.js), iets groter dan de getekende versie: een olifant torent boven het voetvolk uit
  const s3 = s * E3D;
  if (o.face != null) footShadow(ctx, x, y, s3, o.face, -0.01, 0.34, 0.2, 'rgba(0,0,0,0.26)');
  else { ctx.fillStyle = 'rgba(0,0,0,0.26)'; ctx.beginPath(); ctx.ellipse(x + 1 * s, y, 13 * s, 3.6 * s, 0, 0, TAU); ctx.fill(); }
  const [m3, f3i] = modeOf(o);
  const f3 = S3.getFig('e', { team: o.team, thumb: o.thumb }, m3, f3i, needOf(ctx, s3), o.face);
  drawFaced(ctx, x, y, s3, o.face, f3, () => fallen(ctx, x, y, o, () => {
    const mode = o.walking && o.die == null ? 'walk' : 'idle'; const f = mode === 'idle' ? 0 : frameOf(o.phase); const R = resFor(ctx, s);
    blit(ctx, sprite(`o|${mode}${f}|${R}|${o.team || ''}`, R, E_BOX, (c) => drawElephant(c, o, mode, f), [-15, 17]), E_BOX, x, y, s);
  }));
}

const E3D = 1.12;

// Stormram in 3D (figmodels.js): wielen die draaien, een stam die zwaait bij een aanval, vaandel en schilden in de
// teamkleur. Geeft false als het 3D-beeld (nog) niet klaar is: dan tekent art.js de oude versie.
// s = dezelfde schaal als A.ram (de 3D-ram is iets breder, dus wat kleiner getekend)
export function ram3d(ctx, x, y, s, o = {}) {
  const s3 = s * 0.82 * (o.thumb ? 1 : FIG_K);
  const [mode, f] = modeOf(o);
  const f3 = S3.getFig('r', { team: o.team, thumb: o.thumb }, mode, f, needOf(ctx, s3), o.face);
  if (!f3) return false;
  if (o.face != null) footShadow(ctx, x, y, s3, o.face, 0, 0.42, 0.22, 'rgba(0,0,0,0.24)');
  else { ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.beginPath(); ctx.ellipse(x + 2 * s, y - 1 * s, 15 * s, 4.4 * s, 0, 0, TAU); ctx.fill(); }
  drawFaced(ctx, x, y, s3, o.face, f3, null);
  return true;
}

// katapult in 3D (o.fire = brandende kei in de kom); false als het beeld nog niet klaar is
export function catapult3d(ctx, x, y, s, o = {}) {
  const s3 = s * 0.82 * (o.thumb ? 1 : FIG_K);
  const [mode, f] = modeOf(o);
  const f3 = S3.getFig('c', { team: o.team, fire: o.fire ? 1 : undefined, thumb: o.thumb }, mode, f, needOf(ctx, s3), o.face);
  if (!f3) return false;
  if (o.face != null) footShadow(ctx, x, y, s3, o.face, -0.11, 0.5, 0.21, 'rgba(0,0,0,0.24)');
  else { ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.beginPath(); ctx.ellipse(x + 1 * s, y - 1 * s, 14 * s, 4.2 * s, 0, 0, TAU); ctx.fill(); }
  drawFaced(ctx, x, y, s3, o.face, f3, null);
  return true;
}

// grote bombarde in 3D; false als het beeld nog niet klaar is
export function bombard3d(ctx, x, y, s, o = {}) {
  const s3 = s * 0.82 * (o.thumb ? 1 : FIG_K);
  const [mode, f] = modeOf(o);
  const f3 = S3.getFig('g', { team: o.team, thumb: o.thumb }, mode, f, needOf(ctx, s3), o.face);
  if (!f3) return false;
  if (o.face != null) footShadow(ctx, x, y, s3, o.face, -0.07, 0.42, 0.2, 'rgba(0,0,0,0.24)');
  else { ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.beginPath(); ctx.ellipse(x + 1 * s, y - 1 * s, 13 * s, 4 * s, 0, 0, TAU); ctx.fill(); }
  drawFaced(ctx, x, y, s3, o.face, f3, null);
  return true;
}

// eenheid van een volk tekenen (geeft false terug als het geen eenheid van een volk is)
export function uniqueUnit(ctx, kind, x, y, o = {}) {
  const base = { s: o.s || 1, team: o.team, walking: o.walking, run: o.run, die: o.die, phase: o.phase, thumb: o.thumb, attack: o.attack, roof: o.roof, face: o.face };
  switch (kind) {
    case 'hoplite': case 'peltast': case 'samurai': case 'lionguard': case 'immortal':
    case 'chukonu': case 'janissary': case 'berserker': case 'huskarl':
      elite(ctx, x, y, { ...base, look: kind }); return true;
    case 'firelancer': horseman(ctx, x, y, { ...base, s: base.s * 0.85, look: 'firelancer', weapon: 'lance', body: '#8e2a20', horse: '#5a4030', skin: 1 }); return true;
    case 'chariot': chariot(ctx, x, y, { ...base, s: base.s * 0.85 }); return true;
    case 'camel': camel(ctx, x, y, { ...base, s: base.s * 0.85 }); return true;
    case 'elephant': elephant(ctx, x, y, { ...base, s: base.s * 0.85 }); return true;
    case 'yabusame': horseman(ctx, x, y, { ...base, s: base.s * 0.85, look: 'yabusame', weapon: 'bow', body: '#7a1f1f', horse: '#3d3530', skin: 1 }); return true;
    default: return false;
  }
}
