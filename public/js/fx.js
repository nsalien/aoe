// Sfeer en effecten: dag/nacht, lichtgloed, deeltjes, vogels, wolken, vlinders en vuurvliegjes.
// Alles in wereldcoördinaten tenzij anders vermeld.
import { onLost } from './canvasloss.js';
import { fbm } from '../shared/worldgen.js';

// Android-gsm's melden 8 kernen en hebben vaak een scherm van 90/120 Hz, maar zijn per kern veel trager dan een iPhone:
// ze krijgen altijd de lichte instellingen (ook liggend, ook op een groot scherm).
export const ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');
export const LOW_POWER = typeof window !== 'undefined' && (window.innerWidth < 800 || (navigator.hardwareConcurrency || 8) <= 4 || ANDROID);

// ---------- beeldsnelheid ----------
// Hooguit ±60 beelden per seconde. Chrome op een Android-gsm met een scherm van 90/120/144 Hz roept
// requestAnimationFrame zo vaak op: dat is 1,5-2,4x zoveel werk (warm, haperen, lege batterij). Safari op een iPhone
// begrenst dat zelf al. Pacer meet het ritme van het scherm en tekent dan elk 2e (of 3e) tikje.
// frameMs = de tijd tussen twee getekende beelden als alles vlot loopt (voor adaptQuality).
export let frameMs = 1000 / 60;
export class Pacer {
  constructor() { this.raw = 0; this.d = []; this.n = 1; this.k = 0; }
  // true = dit tikje tekenen
  ok(t) {
    if (this.raw) {
      const d = t - this.raw;
      if (d > 2 && d < 60) {
        this.d.push(d);
        if (this.d.length >= 40) {
          this.d.sort((a, b) => a - b);
          const med = this.d[20];
          this.n = Math.max(1, Math.ceil(15.5 / med - 0.15));
          frameMs = med * this.n;
          this.d.length = 0;
        }
      }
    }
    this.raw = t;
    this.k = (this.k + 1) % this.n;
    return this.k === 0;
  }
}

// ---------- dag en nacht ----------

let lightMode = 'auto';
try { lightMode = localStorage.getItem('rvs-light') || 'auto'; } catch { /* privévenster */ }

export function getLightMode() { return lightMode; }
export function setLightMode(m) {
  lightMode = m;
  try { localStorage.setItem('rvs-light', m); } catch { /* */ }
}

const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

// Geeft de lichtsituatie: dark (0 = volle dag, 1 = diepe nacht) en warm (avondrood 0..1).
export function daylight(date = new Date()) {
  if (lightMode === 'day') return { dark: 0, warm: 0, hour: 13 };
  if (lightMode === 'night') return { dark: 1, warm: 0, hour: 23 };
  const h = date.getHours() + date.getMinutes() / 60;
  let dark;
  if (h >= 7.5 && h < 18.5) dark = 0;
  else if (h >= 18.5 && h < 21) dark = smooth(clamp01((h - 18.5) / 2.5));
  else if (h >= 5.5 && h < 7.5) dark = 1 - smooth(clamp01((h - 5.5) / 2));
  else dark = 1;
  // avondrood en ochtendgloren
  const warm = Math.max(0, 1 - Math.abs(h - 19.2) / 1.6) * 0.9 + Math.max(0, 1 - Math.abs(h - 6.8) / 1.2) * 0.6;
  return { dark, warm: clamp01(warm), hour: h };
}

// Kleurt het hele canvas (schermcoördinaten). Daarna gloed tekenen met drawGlow.
export function applyLight(ctx, w, h, light) {
  if (light.dark <= 0.01 && light.warm <= 0.01) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  const d = light.dark * 0.62;
  const wr = light.warm * (1 - light.dark * 0.6);
  // mengsel van wit (geen effect), avondoranje en nachtblauw
  const r = Math.round(255 * (1 - d) + 40 * d - 20 * wr);
  const g = Math.round(255 * (1 - d) + 60 * d - 70 * wr);
  const b = Math.round(255 * (1 - d) + 130 * d - 110 * wr);
  ctx.fillStyle = `rgb(${Math.max(0, r)},${Math.max(0, g)},${Math.max(0, b)})`;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// Sfeer overdag: warm zonlicht linksboven, iets koeler rechtsonder en zachte donkere randen.
// Eén voorbereide afbeelding per schermgrootte, met 'soft-light' over het beeld gelegd.
let gradeCv = null;
export function grade(ctx, w, h, light) {
  const a = (1 - light.dark) * 0.9;
  if (a < 0.05 || w < 2 || h < 2) return;
  const S = 4; // op lage resolutie: het zijn enkel zachte verlopen
  const gw = Math.ceil(w / S); const gh = Math.ceil(h / S);
  if (!gradeCv || gradeCv.width !== gw || gradeCv.height !== gh) {
    gradeCv = document.createElement('canvas');
    gradeCv.width = gw; gradeCv.height = gh;
    const g = gradeCv.getContext('2d');
    const lin = g.createLinearGradient(0, 0, gw, gh);
    lin.addColorStop(0, 'rgb(255,214,150)'); lin.addColorStop(0.5, 'rgb(128,128,128)'); lin.addColorStop(1, 'rgb(92,104,140)');
    g.fillStyle = lin; g.fillRect(0, 0, gw, gh);
    const r = Math.hypot(gw, gh) / 2;
    const rad = g.createRadialGradient(gw / 2, gh / 2, r * 0.45, gw / 2, gh / 2, r * 1.05);
    rad.addColorStop(0, 'rgba(0,0,0,0)'); rad.addColorStop(1, 'rgba(20,12,4,0.55)');
    g.fillStyle = rad; g.fillRect(0, 0, gw, gh);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = a;
  ctx.drawImage(gradeCv, 0, 0, w, h);
  ctx.restore();
}

// ---------- gloed ----------

const glowCache = new Map();
function glowSprite(color) {
  let cv = glowCache.get(color);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, color);
  grad.addColorStop(0.25, color.replace(/[\d.]+\)$/, '0.55)'));
  grad.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glowCache.set(color, cv);
  return cv;
}

export const WARM = 'rgba(255,190,100,1)';
export const FIRE = 'rgba(255,140,50,1)';
export const COLD = 'rgba(170,210,255,1)';

export function drawGlow(ctx, x, y, r, color = WARM, alpha = 1) {
  if (alpha <= 0.01) return;
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prev;
}

// Lichtbundel van een vuurtoren: vanaf (x, y) naar de kant a (radialen in het vlak van de kaart), lengte r; schuin van boven gezien
export function drawBeam(ctx, x, y, a, r, alpha) {
  if (alpha <= 0.01) return;
  const P = (b, q) => [x + Math.cos(b) * q, y + Math.sin(b) * q * 0.5 + q * 0.14]; // de bundel zakt langzaam naar het water
  const e = P(a, r); const g = ctx.createLinearGradient(x, y, e[0], e[1]); g.addColorStop(0, 'rgba(255,232,170,0.9)'); g.addColorStop(0.35, 'rgba(255,224,150,0.42)'); g.addColorStop(1, 'rgba(255,215,130,0)');
  const prev = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
  for (const [w, k] of [[0.17, 0.6], [0.09, 1]]) { ctx.globalAlpha = Math.min(1, alpha * k); ctx.beginPath(); ctx.moveTo(x, y - 1); ctx.lineTo(...P(a - w, r)); ctx.quadraticCurveTo(...P(a, r * 1.04), ...P(a + w, r)); ctx.lineTo(x, y + 1); ctx.closePath(); ctx.fill(); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = prev;
}

// ---------- verlichte ramen ('s nachts) ----------
// lights = spr.lights van een gebouw: [x, y, r] (getekende versie) of [x, y, 1, ux, vh, zicht] (3D, zie render3d.js).
// Een 3D-raam dat de kijker helemaal ziet, krijgt warm licht achter het glas: vier ruitjes binnen het kozijn en het kruis
// (zelfde verdeling als het materiaal 'win' in render3d.js), plus een kleine zachte gloed. De gloed telt op ('lighter'):
// samen hooguit zoveel als maxGlow ramen, anders wordt een gevel met veel ramen één gele vlek.
// x, y = ankerpunt van het gebouw; kx, k = schaal (kx < 0: gespiegeld); seed = vast per gebouw (id).
export const PANES = [[-0.68, -0.1, -0.74, 0.02], [0.1, 0.68, -0.74, 0.02], [-0.68, -0.1, 0.18, 0.74], [0.1, 0.68, 0.18, 0.74]];
const PANE_COL = ['rgba(255,178,92,', 'rgba(255,192,104,', 'rgba(255,206,122,'];
const hash01 = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
// geheel-getal-hash (0..1), ook voor grote getallen (periodes sinds 1970) exact en overal gelijk
const ihash = (a, b, c) => {
  let x = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};

// Wie is er wakker? Het deel van de ramen dat brandt, volgens het uur: 's avonds bijna alle, na middernacht gaan de meeste
// mensen slapen (om 4 uur nog een derde), tegen de ochtend worden ze weer wakker.
export function litShare(h) {
  if (h >= 22) return 0.85 - ((h - 22) / 2) * 0.3; // 22 u 0,85 → middernacht 0,55
  if (h < 4) return 0.55 - (h / 4) * 0.25; // → 4 u 0,3
  if (h < 6.5) return 0.3 + ((h - 4) / 2.5) * 0.55; // wakker worden → 6.30 u 0,85
  return 0.85;
}
// Elk raam heeft zijn eigen ritme: om de 2,5 tot 10 minuten (per raam anders) beslist het opnieuw of het brandt, met de
// kans van litShare op dat moment. Gaat het aan of uit, dan gebeurt dat in WIN_FADE s (een lamp die aangestoken wordt,
// flakkert even). Enkel afhankelijk van de klok: na herladen brandt hetzelfde, op elk toestel.
// sec = klok in seconden, hour = uur van de dag nu, fixed = vast uur (knop dag/nacht). Geeft 0 (donker) .. 1 (brandt).
export const WIN_FADE = 1.4;
export function windowLit(seed, i, sec, hour, fixed = false) {
  const P = 150 + ihash(seed, i, 11) * 450;
  const s = sec + ihash(seed, i, 12) * P;
  const kk = Math.floor(s / P);
  const since = s - kk * P;
  const h0 = fixed ? hour : (hour - since / 3600 + 24) % 24; // het uur bij het begin van deze periode
  const on = ihash(seed * 31 + 7, i, kk) < litShare(h0);
  if (since >= WIN_FADE) return on ? 1 : 0;
  const h1 = fixed ? hour : (h0 - P / 3600 + 24) % 24;
  const was = ihash(seed * 31 + 7, i, kk - 1) < litShare(h1);
  if (on === was) return on ? 1 : 0;
  const f = since / WIN_FADE; const e = f * f * (3 - 2 * f);
  return on ? e * (0.8 + 0.2 * Math.sin(since * 37)) : 1 - e;
}
let clk = { at: -1e9, hour: 20, fixed: false };
function clockNow() {
  const now = Date.now();
  if (now - clk.at > 500) { const d = daylight(); clk = { at: now, hour: d.hour, fixed: lightMode !== 'auto' }; }
  return now / 1000;
}

const paneQ = [[], [], []];
const litF = [];
// mask = welke van de 4 ruitjes (bits)
function panePath(ctx, px, py, ux, vh, mask = 15) {
  const uy = Math.abs(ux) / 2;
  for (let q = 0; q < 4; q++) {
    if (!(mask & (1 << q))) continue;
    const [u0, u1, v0, v1] = PANES[q];
    ctx.moveTo(px + u0 * ux, py + u0 * uy - v0 * vh);
    ctx.lineTo(px + u1 * ux, py + u1 * uy - v0 * vh);
    ctx.lineTo(px + u1 * ux, py + u1 * uy - v1 * vh);
    ctx.lineTo(px + u0 * ux, py + u0 * uy - v1 * vh);
    ctx.closePath();
  }
}
// straal van de gloed van een raam
export const glowRadius = (ux, vh) => Math.min(14, Math.max(5, Math.max(Math.abs(ux), vh) * 2.2));
// free = { p, g } per raam (windowsFree in occlude.js): wat ervan achter een ander gebouw of de muur zit, geeft geen licht
export function drawWindowLights(ctx, lights, x, y, kx, k, night, seed, maxGlow, t = 0, free = null) {
  if (!lights || !lights.length || night <= 0.02) return;
  const n = lights.length;
  const sec = clockNow();
  // welke ramen branden er nu (en hoe fel, als ze net aan- of uitgaan)?
  let lit = 0;
  for (let i = 0; i < n; i++) { litF[i] = free && !free.p[i] ? 0 : windowLit(seed, i, sec, clk.hour, clk.fixed); lit += litF[i] * (free ? free.g[i] : 1); }
  if (lit <= 0.01 && !free) return;
  const dens = Math.min(1, maxGlow / Math.max(1, lit));
  const pane = Math.min(1, night * 0.88);
  for (const q of paneQ) q.length = 0;
  for (let i = 0; i < n; i++) {
    const on = litF[i];
    if (on <= 0.01) continue;
    const L = lights[i];
    const b = hash01(seed + 7, i); // helderheid van dit raam
    const px = x + L[0] * kx; const py = y + L[1] * k;
    const ux = (L[3] || 0) * kx; const vh = (L[4] || 0) * k; const vis = L[5] ?? 1;
    const mask = free ? free.p[i] : 15; const gl = free ? free.g[i] : 1;
    const fl = 0.9 + Math.sin(t * 0.003 + i * 1.7 + seed) * 0.08;
    if (vh > 0) {
      if (vis >= 0.8) {
        const c = b < 0.33 ? 0 : b < 0.66 ? 1 : 2;
        if (on >= 0.999) paneQ[c].push(px, py, ux, vh, mask);
        else { // gaat net aan of uit: apart, met zijn eigen sterkte
          ctx.beginPath(); panePath(ctx, px, py, ux, vh, mask);
          ctx.fillStyle = `${PANE_COL[c]}${(pane * on).toFixed(3)})`; ctx.fill();
        }
      }
      drawGlow(ctx, px, py, glowRadius(ux, vh), WARM, night * (0.24 + 0.1 * b) * fl * dens * vis * on * gl);
    } else {
      drawGlow(ctx, px, py, 8 * (L[2] || 1) * Math.abs(k), WARM, night * (0.45 + 0.15 * b) * fl * dens * on * gl);
    }
  }
  // de ruitjes die gewoon branden: per helderheid één pad
  for (let c = 0; c < 3; c++) {
    const q = paneQ[c];
    if (!q.length) continue;
    ctx.beginPath();
    for (let j = 0; j < q.length; j += 5) panePath(ctx, q[j], q[j + 1], q[j + 2], q[j + 3], q[j + 4]);
    ctx.fillStyle = `${PANE_COL[c]}${pane.toFixed(3)})`;
    ctx.fill();
  }
}

// ---------- wolkjes (rook, stof, vuur) ----------
// Zachte, bolle wolkjes, één keer getekend: veel kleine bollen door elkaar, boven licht (zon van links) en onder donker.
const PUFF = {
  smoke: { hi: [236, 233, 226], lo: [150, 146, 142] }, dark: { hi: [122, 114, 106], lo: [44, 40, 38] },
  dust: { hi: [226, 204, 164], lo: [150, 122, 84] }, gun: { hi: [250, 248, 242], lo: [184, 180, 176] },
  fire: { hi: [255, 238, 168], lo: [255, 96, 20] },
};
const puffs = new Map();
function puffSprite(kind, v) {
  const key = `${kind}|${v}`;
  let cv = puffs.get(key);
  if (cv) return cv;
  const S = 64; const c = PUFF[kind]; let r = v * 977 + 13;
  const R = () => { r = (r * 16807) % 2147483647; return (r & 0xffff) / 65536; };
  cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2; const d = Math.sqrt(R()) * S * 0.24; const x = S / 2 + Math.cos(a) * d; const y = S / 2 + Math.sin(a) * d * 0.92;
    const q = S * (0.1 + R() * 0.13); const l = Math.min(1, Math.max(0, 0.62 - (y - S / 2) / (S * 0.55) - (x - S / 2) / (S * 1.1)));
    const m = c.hi.map((h, k) => Math.round(c.lo[k] + (h - c.lo[k]) * l));
    const gr = g.createRadialGradient(x - q * 0.2, y - q * 0.25, 0, x, y, q);
    gr.addColorStop(0, `rgba(${m},0.5)`); gr.addColorStop(0.55, `rgba(${m},0.26)`); gr.addColorStop(1, `rgba(${m},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, q, 0, Math.PI * 2); g.fill();
  }
  puffs.set(key, cv);
  return cv;
}
onLost(() => puffs.clear());
export function puff(ctx, kind, x, y, r, alpha = 1, v = 0, rot = 0) {
  if (alpha <= 0.01) return;
  const cv = puffSprite(kind, v & 3); const ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * Math.min(1, alpha);
  if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(cv, -r, -r, r * 2, r * 2); ctx.restore(); } else ctx.drawImage(cv, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = ga;
}

// ---------- deeltjes ----------

export class Particles {
  constructor(max = LOW_POWER ? 220 : 600) {
    this.list = [];
    this.max = max;
  }

  add(p) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ vx: 0, vy: 0, g: 0, age: 0, life: 1000, size: 2, rot: 0, vr: 0, ...p });
  }

  sparkle(x, y, n = 24, colors = ['#ffe28a', '#fff6c8', '#f2c230']) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.03 + Math.random() * 0.09;
      this.add({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 0.06, g: 0.00012, life: 700 + Math.random() * 700, size: 1.2 + Math.random() * 1.8, color: colors[i % colors.length] });
    }
  }

  dust(x, y, n = 3) {
    for (let i = 0; i < n; i++) {
      this.puff('dust', x + (Math.random() - 0.5) * 16, y + (Math.random() - 0.5) * 6, { vx: (Math.random() - 0.5) * 0.02, vy: -0.008 - Math.random() * 0.01, life: 900 + Math.random() * 700, r0: 3, r1: 8 + Math.random() * 5, a: 0.5 });
    }
  }

  // stof onder een voet of een hoef
  step(x, y, k = 1) {
    this.puff('dust', x + (Math.random() - 0.5) * 5, y + (Math.random() - 0.5) * 2, { vx: (Math.random() - 0.5) * 0.012, vy: -0.004 - Math.random() * 0.006, life: 500 + Math.random() * 400, r0: 1.6 * k, r1: (5 + Math.random() * 3) * k, a: 0.42 });
  }

  // een wolkje van een soort (smoke, dark, dust, gun, fire): groeit van r0 naar r1 en vervaagt
  puff(spr, x, y, o = {}) { this.add({ kind: 'puff', spr, x, y, v: Math.floor(Math.random() * 4), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.0012, r0: 3, r1: 12, a: 0.6, drag: 0.0016, ...o }); }

  // brokstukken die opspatten, vallen en even blijven liggen (gy = de grond)
  chips(x, y, n, colors, pow = 1, gy = y) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2; const v = (0.02 + Math.random() * 0.07) * pow;
      this.add({ kind: 'chip', x: x + (Math.random() - 0.5) * 6, y, gy: gy + Math.sin(a) * v * 160, vx: Math.cos(a) * v, vy: -(0.06 + Math.random() * 0.12) * pow, g: 0.00042, life: 1500 + Math.random() * 1300, size: 1 + Math.random() * 2.2 * pow, color: colors[i % colors.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.02 });
    }
  }

  sparks(x, y, n = 5) {
    for (let i = 0; i < n; i++) {
      this.add({ kind: 'spark', x, y, vx: (Math.random() - 0.5) * 0.12, vy: -0.05 - Math.random() * 0.08, g: 0.0003, life: 300 + Math.random() * 300, size: 1 + Math.random(), color: Math.random() < 0.5 ? '#ffb347' : '#ffe08a' });
    }
  }

  confetti(x, y, n = 50) {
    const cols = ['#d64545', '#3f7fd9', '#3fae5a', '#e0b020', '#9455d1', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const sp = 0.12 + Math.random() * 0.18;
      this.add({ kind: 'confetti', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0.00025, life: 1800 + Math.random() * 1200, size: 2 + Math.random() * 2, color: cols[i % cols.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.02 });
    }
  }

  firework(x, y) {
    const cols = ['#ffd166', '#ef476f', '#06d6a0', '#8ecae6', '#ffffff'];
    const c = cols[Math.floor(Math.random() * cols.length)];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const sp = 0.09 + Math.random() * 0.03;
      this.add({ kind: 'spark', glow: true, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0.00006, life: 1200 + Math.random() * 400, size: 1.6, color: c });
    }
  }

  text(x, y, txt, color = '#fff3c4') {
    this.add({ kind: 'text', x, y, vy: -0.025, life: 2200, txt, color });
  }

  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.vy += p.g * dt;
      if (p.drag) { const q = Math.max(0, 1 - p.drag * dt); p.vx *= q; p.vy *= q; }
      if (p.gy != null && p.y >= p.gy && p.vy > 0) { p.y = p.gy; p.vy = p.vy > 0.05 ? -p.vy * 0.3 : 0; p.vx *= 0.45; p.vr *= 0.4; if (!p.vy) { p.g = 0; p.vx = 0; p.vr = 0; } }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(ctx) {
    for (const p of this.list) {
      const t = p.age / p.life;
      const a = 1 - t;
      if (p.wait > p.age) continue;
      if (p.kind === 'puff') {
        const q = 1 - (1 - t) * (1 - t);
        puff(ctx, p.spr, p.x, p.y, p.r0 + (p.r1 - p.r0) * q, p.a * Math.min(1, a * 1.5) * Math.min(1, t * 12 + 0.3), p.v, p.rot);
      } else if (p.kind === 'chip') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, a * 3);
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.moveTo(-p.size, 0); ctx.lineTo(-p.size * 0.2, -p.size * 0.8); ctx.lineTo(p.size, -p.size * 0.1); ctx.lineTo(p.size * 0.3, p.size * 0.7); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.moveTo(p.size, -p.size * 0.1); ctx.lineTo(p.size * 0.3, p.size * 0.7); ctx.lineTo(-p.size, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'flash') {
        drawGlow(ctx, p.x, p.y, p.size * (0.7 + t * 0.6), p.color, a * a);
      } else if (p.kind === 'streak') { // vonk met een spoor in zijn richting
        ctx.strokeStyle = p.color; ctx.globalAlpha = a; ctx.lineWidth = p.size; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 34, p.y - p.vy * 34); ctx.stroke(); ctx.globalAlpha = 1;
      } else if (p.kind === 'spark') {
        if (p.glow) drawGlow(ctx, p.x, p.y, 6, 'rgba(255,220,150,1)', a * 0.6);
        ctx.fillStyle = p.color; ctx.globalAlpha = a;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.globalAlpha = 1;
      } else if (p.kind === 'confetti') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, a * 2);
        ctx.fillStyle = p.color; ctx.fillRect(-p.size, -p.size / 2, p.size * 2, p.size);
        ctx.restore();
      } else if (p.kind === 'text') {
        ctx.globalAlpha = Math.min(1, a * 2.5);
        ctx.font = '800 13px "Cinzel", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(40,25,10,0.85)';
        ctx.strokeText(p.txt, p.x, p.y);
        ctx.fillStyle = p.color; ctx.fillText(p.txt, p.x, p.y);
        ctx.globalAlpha = 1;
      }
    }
  }
}

// ---------- vogels ----------

export class Birds {
  constructor(bounds) {
    this.bounds = bounds; // {x0,x1,y0,y1}
    this.flocks = [];
    this.next = 4000 + Math.random() * 6000;
  }

  update(dt) {
    this.next -= dt;
    if (this.next <= 0) {
      this.next = 14000 + Math.random() * 18000;
      const b = this.bounds;
      const left = Math.random() < 0.5;
      const y = b.y0 + Math.random() * (b.y1 - b.y0);
      const n = 3 + Math.floor(Math.random() * 5);
      const members = [];
      for (let i = 0; i < n; i++) members.push({ dx: -i * 14 + (Math.random() - 0.5) * 6, dy: (i % 2 ? 1 : -1) * i * 7 + (Math.random() - 0.5) * 4, ph: Math.random() * 6 });
      this.flocks.push({ x: left ? b.x0 - 80 : b.x1 + 80, y, vx: (left ? 1 : -1) * (0.05 + Math.random() * 0.03), vy: (Math.random() - 0.5) * 0.015, members });
    }
    for (const f of this.flocks) { f.x += f.vx * dt; f.y += f.vy * dt; }
    const b = this.bounds;
    this.flocks = this.flocks.filter((f) => f.x > b.x0 - 300 && f.x < b.x1 + 300);
  }

  draw(ctx, t, shadowDist = 70) {
    for (const f of this.flocks) {
      const dir = f.vx > 0 ? 1 : -1;
      for (const m of f.members) {
        const x = f.x + m.dx * dir; const y = f.y + m.dy;
        const flap = Math.sin(t * 0.016 + m.ph) * 4;
        // schaduw op de grond
        ctx.fillStyle = 'rgba(20,30,10,0.18)';
        ctx.beginPath(); ctx.ellipse(x + 10, y + shadowDist, 4, 1.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#2a2622'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - 6, y - flap); ctx.quadraticCurveTo(x - 3, y - 2 - flap * 0.3, x, y);
        ctx.quadraticCurveTo(x + 3, y - 2 - flap * 0.3, x + 6, y - flap);
        ctx.stroke();
        ctx.lineCap = 'butt';
      }
    }
  }
}

// ---------- wolken ----------

const cloudSprites = [];
// bewaarde tekeningen leeg (zie canvasloss.js): kleurverloop, gloed en wolken opnieuw maken
onLost(() => { gradeCv = null; glowCache.clear(); cloudSprites.length = 0; });
// Een stapelwolk: bollen met een grillige rand, belicht van linksboven, met een koele, vlakke onderkant. dark = de schaduw.
function makeCloud(seed, dark) {
  const W = 200; const H = 110; const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); const img = g.createImageData(W, H); const d = img.data;
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const blobs = []; const n = 9 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; const m = Math.sin(u * Math.PI); blobs.push([34 + u * 132 + (rnd() - 0.5) * 12, 66 - m * 20 * rnd(), 11 + m * 17 + rnd() * 6]); }
  const F = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const wx = (fbm(x / 15, y / 15, seed, 4) - 0.5) * 20; const wy = (fbm(x / 15 + 40, y / 15, seed + 1, 4) - 0.5) * 16;
    let f = 0;
    for (const [bx, by, r] of blobs) { const dx = x + wx - bx; const dy = (y + wy - by) * (y > by ? 1.7 : 1); const q = 1 - (dx * dx + dy * dy) / (r * r); if (q > 0) f += q; }
    F[y * W + x] = f;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; const f = F[i]; if (f <= 0) continue;
    const a = Math.min(1, f * 1.5); const o = i * 4;
    if (dark) { d[o + 3] = a * 150; continue; }
    const lx = (F[Math.min(W * H - 1, i + 3)] || 0) - F[Math.max(0, i - 3)]; const ly = (F[Math.min(W * H - 1, i + 3 * W)] || 0) - F[Math.max(0, i - 3 * W)];
    const l = Math.max(0, Math.min(1, 0.62 + lx * 0.4 + ly * 0.5 - (y - 52) * 0.009));
    d[o] = 176 + 79 * l; d[o + 1] = 190 + 63 * l; d[o + 2] = 212 + 36 * l; d[o + 3] = a * a * (3 - 2 * a) * 245;
  }
  g.putImageData(img, 0, 0);
  return cv;
}
function clouds() {
  if (!cloudSprites.length) for (let i = 0; i < 4; i++) cloudSprites.push({ light: makeCloud(1234 + i * 977, false), dark: makeCloud(1234 + i * 977, true) });
  return cloudSprites;
}

export class Clouds {
  constructor(bounds, n = LOW_POWER ? 5 : 9) {
    this.bounds = bounds;
    this.items = [];
    for (let i = 0; i < n; i++) this.items.push(this.spawn(true));
  }

  spawn(anywhere) {
    const b = this.bounds;
    return {
      x: anywhere ? b.x0 + Math.random() * (b.x1 - b.x0) : b.x0 - 400,
      y: b.y0 + Math.random() * (b.y1 - b.y0),
      s: 0.9 + Math.random() * 1.4,
      v: 0.006 + Math.random() * 0.008,
      k: Math.floor(Math.random() * 4),
      a: 0.35 + Math.random() * 0.3,
    };
  }

  update(dt) {
    for (const c of this.items) c.x += c.v * dt;
    this.items = this.items.map((c) => (c.x > this.bounds.x1 + 400 ? this.spawn(false) : c));
  }

  drawShadows(ctx, alpha = 0.16) {
    const cs = clouds();
    for (const c of this.items) {
      const spr = cs[c.k].dark;
      ctx.globalAlpha = alpha;
      ctx.drawImage(spr, c.x + 90 * c.s, c.y + 120 * c.s, 400 * c.s, 150 * c.s);
    }
    ctx.globalAlpha = 1;
  }

  draw(ctx, alphaMul = 1) {
    const cs = clouds();
    for (const c of this.items) {
      ctx.globalAlpha = c.a * alphaMul;
      ctx.drawImage(cs[c.k].light, c.x, c.y, 400 * c.s, 220 * c.s);
    }
    ctx.globalAlpha = 1;
  }
}

// ---------- vlinders (dag) en vuurvliegjes (nacht) ----------

export class Flutter {
  constructor(spots, n = LOW_POWER ? 6 : 12) {
    this.items = [];
    for (let i = 0; i < n && spots.length; i++) {
      const s = spots[Math.floor(Math.random() * spots.length)];
      this.items.push({ hx: s.x, hy: s.y, x: s.x, y: s.y, ph: Math.random() * 100, col: ['#ffd84d', '#ffffff', '#ff9ec7', '#9fd3ff'][i % 4] });
    }
  }

  draw(ctx, t, night) {
    for (const f of this.items) {
      const tt = t * 0.0006 + f.ph;
      f.x = f.hx + Math.sin(tt * 1.3) * 26 + Math.sin(tt * 3.1) * 6;
      f.y = f.hy + Math.cos(tt * 1.1) * 14 - 10 + Math.sin(tt * 4.3) * 3;
      if (night > 0.5) {
        const blink = 0.5 + 0.5 * Math.sin(t * 0.004 + f.ph * 7);
        drawGlow(ctx, f.x, f.y, 7, 'rgba(210,255,120,1)', blink * night);
        ctx.fillStyle = `rgba(235,255,170,${blink * night})`;
        ctx.fillRect(f.x - 0.8, f.y - 0.8, 1.6, 1.6);
      } else if (night < 0.3) {
        const w = Math.abs(Math.sin(t * 0.03 + f.ph)) * 2.6 + 0.6;
        ctx.fillStyle = f.col;
        ctx.beginPath(); ctx.ellipse(f.x - w / 2, f.y, w / 2, 1.8, 0, 0, Math.PI * 2); ctx.ellipse(f.x + w / 2, f.y, w / 2, 1.8, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}
