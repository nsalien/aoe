// Steden en roverskampen op de wereldkaart: kleine versies van de echte 3D-stad (dezelfde beelden als in de stad, dus elk
// volk en elk tijdperk herkenbaar): stadscentrum, huizen, monument, muurring met torens en poorten, plein en straten.
// Elke stad wordt één keer samengesteld en als afbeelding bewaard (per resolutie); zolang de 3D-beelden nog niet klaar zijn,
// geeft `mini` null en tekent world.js de oude, getekende versie.
import * as A from './art.js';
import * as S3 from './sprite3d.js';
import { hashInt } from './iso.js';
import { onLost } from './canvasloss.js';
import { CIV_TREES } from './nature.js';
import { Cover, maskOf } from './occlude.js';

const minis = new Map(); // stad -> samengestelde afbeelding
onLost(() => minis.clear()); // bewaarde tekeningen leeg (zie canvasloss.js)

const P = (x, y) => [(x - y) * (A.TW / 2), (x + y) * (A.TH / 2)];
// grond onder de stad, per volk: aarde en bestrating
export const EARTH = { egypt: ['#c9ab74', '#dcc596'], persia: ['#d0b588', '#e6d5ae'], babylon: ['#b3976a', '#c9b088'], greek: ['#a89a70', '#d6cdb4'], yamato: ['#7f7a5c', '#a9a594'], vikings: ['#7a7450', '#a39c84'], chinese: ['#94835a', '#bdb6a6'], turks: ['#b29a68', '#d8ccb2'] };

// wat staat er waar? (tegels van de kleine stad, het midden = 0,0; muurring op ±3)
function plan(tw, age, wall, mon) {
  const seed = (tw.id || 0) * 13 + 7; const list = [];
  const L = Math.min(5, Math.max(1, age));
  list.push({ t: 'tc', L, x: 0, y: 0, k: 1.12 });
  const houses = Math.min(16, Math.max(2, Math.floor((tw.buildings || 4) / 2)));
  const cells = [];
  const block = (x0, y0) => { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) cells.push([x0 + a, y0 + b]); };
  if (mon) list.push({ t: 'monument', L: mon, x: 1.95, y: -1.95, k: 0.62 }); else block(1.45, -2.45);
  if (age >= 3 && houses >= 6) list.push({ t: seed % 3 ? 'market' : 'barracks', L: Math.min(5, age), x: -1.95, y: 1.95, k: 0.95 }); else block(-2.45, 1.45);
  block(-2.45, -2.45); block(1.45, 1.45);
  cells.sort((a, b) => hashInt(a[0] * 10 | 0, a[1] * 10 | 0, seed) - hashInt(b[0] * 10 | 0, b[1] * 10 | 0, seed));
  cells.forEach(([x, y], i) => {
    if (i < houses) list.push({ t: 'house', L, x, y, k: 1, id: i + seed });
    else if (hashInt(i, 3, seed) < 0.6) list.push({ t: 'tree', x, y, k: 0.8, id: i });
  });
  if (wall > 0) {
    const w = Math.min(5, wall); const e = 3;
    // dezelfde muurstukken als in de stad: hoektorens en per kant twee stukken tussen de hoek en de poort
    for (const x of [-e, e]) for (const y of [-e, e]) list.push({ t: 'w', L: w, x, y, w: { m: [x < 0 ? 1 : 0, y < 0 ? 1 : 0, x < 0 ? 0 : 1, y < 0 ? 0 : 1], o: [Math.sign(y), Math.sign(x)], t: 2 } });
    for (const c of [-e, e]) for (const q of [-2, -1.5, 1.5, 2]) { const g = q === 1.5 ? 2 : 1; list.push({ t: 'w', L: w, x: q, y: c, w: { m: [1, 0, g, 0], o: [Math.sign(c), 0], t: 0 } }); list.push({ t: 'w', L: w, x: c, y: q, w: { m: [0, 1, 0, g], o: [0, Math.sign(c)], t: 0 } }); }
    for (const c of [-e, e]) { list.push({ t: 'gate', ax: 'x', L: w, x: 0, y: c }); list.push({ t: 'gate', ax: 'y', L: w, x: c, y: 0 }); }
  }
  // dieptevolgorde: van achter naar voor (de achterste muren eerst, de voorste het laatst)
  const dep = (o) => (o.t[0] === 'w' || o.t === 'gate' ? (o.x === -3 || o.y === -3 ? -50 : 50) : 0) + o.x + o.y;
  return list.sort((a, b) => dep(a) - dep(b));
}

function image(o, civ) {
  if (o.t === 'tree') { const ct = CIV_TREES[S3.lookCiv(civ)]; return S3.getProp('tree', ct ? ct.leafy[o.id % ct.leafy.length] : [0, 1, 8, 2][o.id & 3]); } // bomen van het volk
  if (o.w) return S3.getWallTile(o.w, o.L, 0, civ);
  if (o.t === 'gate') return S3.getGate(o.L, o.ax, S3.GATE_STATES, 0, civ);
  return S3.get(o.t, o.L, civ, o.id || 0);
}

function ground(c, wall, civ, seed) {
  const [e0, e1] = EARTH[S3.lookCiv(civ)] || ['#8f7f58', '#b3aa96'];
  const R = wall > 0 ? 3.05 : 3.3;
  c.save(); c.transform(A.TW / 2, A.TH / 2, -A.TW / 2, A.TH / 2, 0, 0);
  // aangestampte aarde met een zachte, onregelmatige rand
  c.fillStyle = e0;
  for (let q = 0; q < 5; q++) { c.globalAlpha = 0.3; const r = R + 0.75 - q * 0.17; c.beginPath(); for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2; const sq = Math.min(1.24, 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))); const rr = r * sq * (0.95 + hashInt(i % 28, q, seed) * 0.1); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.fill(); }
  c.globalAlpha = 0.95; c.fillRect(-R + 0.1, -R + 0.1, 2 * R - 0.2, 2 * R - 0.2);
  // straten en plein: kasseien
  c.globalAlpha = 1; c.fillStyle = e1;
  c.fillRect(-0.55, -R - 0.7, 1.1, 2 * R + 1.4); c.fillRect(-R - 0.7, -0.55, 2 * R + 1.4, 1.1); c.fillRect(-1.35, -1.35, 2.7, 2.7);
  c.fillStyle = 'rgba(60,46,28,0.16)';
  for (let i = 0; i < 260; i++) { const along = hashInt(i, 1, seed) * 2 - 1; const w = hashInt(i, 2, seed) - 0.5; const x = i & 1 ? along * (R + 0.6) : w * 1.05; const y = i & 1 ? w * 1.05 : along * (R + 0.6); c.fillRect(x, y, 0.13, 0.13); }
  c.restore();
}

// de samengestelde stad: { cv, x, y, w, h (in tekenpixels van de wereldkaart, t.o.v. het midden van de stad), top, lights, flag, smoke }
// need = schermpixels per wereldpixel; size = hoe groot (1 = een gewone stad)
export function mini(tw, need, size = 1) {
  const age = Math.min(5, Math.max(1, tw.age || 1)); const wall = tw.wall || 0; const mon = tw.monument || 0;
  const Q = need > 3.2 ? 4 : need > 1.6 ? 2.6 : 1.6;
  const key = `${tw.key || tw.id}|${Q}`;
  const state = `${age}|${tw.buildings}|${wall}|${mon}|${tw.civ}|${size}|${S3.lookCiv(tw.civ)}`;
  let m = minis.get(key);
  const now = performance.now();
  if (m && m.state === state && (m.full || now < m.next)) return m.cv ? m : null;
  const list = plan(tw, age, wall, mon);
  const imgs = list.map((o) => image(o, tw.civ));
  const got = imgs.filter(Boolean).length;
  if (m && m.state === state && m.got === got) { m.next = now + 900; return m.cv ? m : null; }
  // pas tonen als het stadscentrum en de huizen er zijn (anders springt er telkens een stukje bij)
  const main = list.every((o, i) => imgs[i] || (o.t !== 'tc' && o.t !== 'house'));
  if (!main) { minis.set(key, { state, got, next: now + 900, cv: m && m.state === state ? m.cv : null, full: false }); return null; }
  const k = (0.215 + age * 0.012) * size;
  let x0 = -128; let y0 = -70; let x1 = 128; let y1 = 70;
  list.forEach((o, i) => {
    const s = imgs[i]; if (!s) return; const [px, py] = P(o.x, o.y); const z = o.k || 1;
    x0 = Math.min(x0, px - s.ax * z); y0 = Math.min(y0, py - s.ay * z); x1 = Math.max(x1, px + (s.w - s.ax) * z); y1 = Math.max(y1, py + (s.h - s.ay) * z);
  });
  x0 -= 4; y0 -= 4; x1 += 4; y1 += 4;
  const cv = document.createElement('canvas'); cv.width = Math.ceil((x1 - x0) * k * Q); cv.height = Math.ceil((y1 - y0) * k * Q);
  const c = cv.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  c.scale(k * Q, k * Q); c.translate(-x0, -y0);
  ground(c, wall, tw.civ, tw.id || 0);
  let lights = []; let flag = null; let smoke = null; let top = 0;
  list.forEach((o, i) => {
    const s = imgs[i]; if (!s) return; const [px, py] = P(o.x, o.y); const z = o.k || 1;
    c.drawImage(s.cv, px - s.ax * z, py - s.ay * z, s.w * z, s.h * z);
    // een raam dat nu achter dit gebouw (of dit stuk muur) verdwijnt, geeft geen licht meer
    if (lights.length && o.t !== 'tree') { const cov = new Cover([{ spr: s, x: px, y: py, sc: z, d: 0 }], maskOf); lights = lights.filter((l) => !cov.hit(l[0] / k, l[1] / k)); }
    const a = s.anchors || {};
    if (o.t === 'tc') { flag = a.flag ? [(px + a.flag[0] * z) * k, (py + a.flag[1] * z) * k] : [0, (py - s.ay * z * 0.86) * k]; top = Math.min(top, (py - s.ay * z) * k); }
    if (o.t === 'monument') top = Math.min(top, (py - s.ay * z) * k * 0.75);
    if (!smoke && o.t === 'house' && a.smoke) smoke = [(px + a.smoke[0]) * k, (py + a.smoke[1]) * k];
    const ls = s.lights || []; for (let q = 0; q < ls.length && lights.length < 40; q += 3) if ((ls[q][5] ?? 1) > 0.5) lights.push([(px + ls[q][0] * z) * k, (py + ls[q][1] * z) * k, (i * 7 + q) % 97]);
  });
  m = { state, got, full: got === list.length, next: now + 900, cv, x: x0 * k, y: y0 * k, w: cv.width / Q, h: cv.height / Q, top, lights, flag, smoke, k };
  minis.set(key, m);
  if (minis.size > 90) for (const kk of minis.keys()) { if (kk !== key) { minis.delete(kk); break; } }
  return m;
}

// Een roverskamp: het 3D-barbarenkamp uit je eigen gebied, kleiner; tussen de twee lagen komt wat between() tekent.
export function camp(ctx, x, y, s, between) {
  const b = S3.getProp('campback', 0); const f = b && S3.getProp('campfront', 0);
  if (!b || !f) return false;
  ctx.drawImage(b.cv, x - b.ax * s, y - b.ay * s, b.w * s, b.h * s);
  between();
  ctx.drawImage(f.cv, x - f.ax * s, y - f.ay * s, f.w * s, f.h * s);
  return true;
}
