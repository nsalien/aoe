// Puin van een gesloopte muur, poort of toren: op het slagveld (siegeview.js) en daarna in je stad, tot de bres dicht is (town.js).
import * as FX from './fx.js';
import { onLost } from './canvasloss.js';

const TAU = Math.PI * 2;
// hoop puin van een gesloopte muur, poort of toren (bewaard als afbeelding): blokken en brokken die kriskras op elkaar liggen, met
// een lichte bovenkant, een zon- en een schaduwkant. De steen heeft de kleur van de muren van het volk.
const RUB = 3; const rubble = new Map();
onLost(() => rubble.clear());
const RUB_TONE = { egypt: [212, 184, 132], greek: [206, 200, 186], yamato: [176, 170, 156], babylon: [184, 146, 100], persia: [216, 203, 176], chinese: [134, 130, 126], turks: [196, 180, 152], vikings: [146, 140, 130] };
const poly = (ctx, P, col) => { ctx.fillStyle = col; ctx.beginPath(); P.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fill(); };
// een blok (of balk) op de grond: middelpunt (x, y), halve lengte a, halve breedte b, hoogte h, gedraaid over an. De twee kanten
// naar de kijker krijgen licht volgens hun richting (zon van links), dan de bovenkant.
function chunk(ctx, x, y, a, b, h, an, rgb, tilt = 0) {
  const c = Math.cos(an); const s = Math.sin(an); const tone = (k) => `rgb(${rgb.map((v) => Math.min(255, v * k) | 0).join()})`;
  const Q = [[a, b], [-a, b], [-a, -b], [a, -b]].map(([u, v]) => [x + u * c - v * s, y + (u * s + v * c) * 0.5 - (u / a) * tilt]);
  for (let i = 0; i < 4; i++) {
    const p = Q[i]; const q = Q[(i + 1) % 4]; const nx = [0, -1, 0, 1][i]; const ny = [1, 0, -1, 0][i]; // buitenkant van deze zijde
    const wx = nx * c - ny * s; const wy = nx * s + ny * c; if (wy <= 0) continue; // van de kijker weg
    poly(ctx, [p, q, [q[0], q[1] - h], [p[0], p[1] - h]], tone(0.6 - wx * 0.17));
  }
  const T = Q.map(([u, v]) => [u, v - h]); poly(ctx, T, tone(1.02));
  ctx.strokeStyle = 'rgba(28,20,12,0.4)'; ctx.lineWidth = 0.35; ctx.beginPath(); T.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.stroke();
}
function paintRubble(ctx, x, y, seed, s, stone, tower, civ) {
  let r = (((Math.floor(seed) * 9301 + 49297) % 233280) + 233280) % 233280; // ook voor negatieve tegels positief
  const R = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.5); FX.puff(ctx, 'dust', 0, 0, 27 * s, 0.75, Math.floor(seed)); FX.puff(ctx, 'dark', 1, 1, 21 * s, 0.4, Math.floor(seed) + 1); ctx.restore();
  const base = RUB_TONE[civ] || [172, 164, 150]; const wood = [[138, 95, 52], [111, 74, 39], [161, 116, 63]];
  // van achter naar voor; naar het midden toe ligt het hoger
  const list = []; const n = stone ? (tower ? 46 : 30) : tower ? 26 : 17;
  for (let i = 0; i < n; i++) { const a = R() * TAU; const d = Math.sqrt(R()); list.push([x + Math.cos(a) * d * 18 * s, y + Math.sin(a) * d * 8 * s, R(), R() * Math.PI, (1 - d) * 7.5 * s, d, R()]); }
  list.sort((a, b) => a[1] - b[1]);
  for (const [px, y0, v, an, up, d, q] of list) {
    const py = y0 - up;
    if (stone && q > 0.12) {
      const big = d < 0.7 && v > 0.45; const k = (big ? 2.5 : 1.3) * Math.sqrt(s) * (0.8 + v * 0.45); const g = 0.84 + q * 0.26;
      chunk(ctx, px, py, k * 1.25, k * 0.85, k * (0.75 + q * 0.4), an, base.map((c) => c * g), (v - 0.5) * k * 0.7);
    } else { // gebroken balken (houten muur), en in steenpuin hier en daar een plank
      const l = (stone ? 4.5 : 7) * (0.7 + v * 0.6) * Math.sqrt(s);
      chunk(ctx, px, py, l, 0.95 * Math.sqrt(s), 1.5 * Math.sqrt(s), an, wood[Math.floor(v * 3)], (q - 0.5) * 3.4);
    }
  }
}

// (x, y) = het midden op de grond, in wereldpixels
export function drawRubblePile(ctx, x, y, seed, s, stone, tower, civ) {
  const key = `${seed}|${stone}|${tower}|${s}|${civ}`;
  let cv = rubble.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = 100 * RUB; cv.height = 60 * RUB;
    const g = cv.getContext('2d'); g.scale(RUB, RUB); paintRubble(g, 50, 36, seed, s, stone, tower, civ);
    if (rubble.size > 90) rubble.delete(rubble.keys().next().value);
    rubble.set(key, cv);
  }
  ctx.drawImage(cv, x - 50, y - 36, 100, 60);
}
