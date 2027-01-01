// Water in de stad en op het slagveld: meren met een vloeiende oever, diepte, weerspiegeling van de oever, en levend
// water: rimpels die over elkaar schuiven, windvlagen, golfjes die naar de kant lopen en daar op het zand spoelen, schitteringen.
// Wat in de grond gebakken wordt, staat op vaste plaatsen (elk stuk grond sluit naadloos aan); drawWater tekent wat beweegt.
import { fbm } from '../shared/worldgen.js';
import { trace, smoothTo, crest } from './contour.js';
import { isoFns, hashInt } from './iso.js';
import * as A from './art.js';
import { reed, reedbed } from './nature.js';
import { onLost } from './canvasloss.js';

const { toWorld } = isoFns(A.TW, A.TH);
const ramp = (f, a, b) => Math.min(1, Math.max(0, (f - a) / (b - a)));

// kleur bij een waarde v van het oeverveld (0..255 = 0..1,6): droog zand, nat zand, schuim, ondiep, dieper
const SAND = [206, 188, 138]; const WET = [148, 130, 92];
const FOAM = [226, 236, 230]; const SHALLOW = [122, 160, 138]; const MID = [58, 120, 132];
export const DEEP = [24, 66, 94];
const mixTo = (a, b, t, o) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; };
const FMAX = 1.6;
const SHORE = 0.42; // vanaf hier is het water

let lut = null;
function table() {
  if (lut) return lut;
  lut = new Float32Array(256 * 4);
  const c = [0, 0, 0];
  for (let v = 0; v < 256; v++) {
    const f = (v / 255) * FMAX;
    let a = 0;
    if (f < 0.2) a = 0;
    else if (f < SHORE) { a = ramp(f, 0.2, 0.31) * 0.92; mixTo(SAND, WET, ramp(f, 0.31, 0.4), c); }
    else if (f < 0.455) { a = 1; mixTo(WET, FOAM, ramp(f, SHORE, 0.43), c); mixTo(c, SHALLOW, ramp(f, 0.436, 0.455), c); }
    else { a = 1; mixTo(SHALLOW, MID, Math.pow(ramp(f, 0.455, 1.0), 0.8), c); }
    lut[v * 4] = c[0]; lut[v * 4 + 1] = c[1]; lut[v * 4 + 2] = c[2]; lut[v * 4 + 3] = a * 255;
  }
  return lut;
}

// Het oeverveld: een zacht 'metaball'-veld rond de watertegels (rood = afstand tot de oever, groen = hoe diep in het meer).
// Watertegels tellen op, landtegels af: zo ligt de waterlijn op de rand van de echte watertegels (1/1: daarvoor liep het water tot een halve
// tegel over het land, en stonden soldaten op een slagveld in het water).
// Geeft { img: [beeld, x, y, breedte, hoogte] in tegelruimte, field, box, comps } ; comps = per meer de golflijnen.
// dike(gx, gy) = hoogte van het veld naast een weg op een dijk (hooguit zo hoog): daar houdt het bewegende water op.
export function lakeField(lakes, sd, RS, dike = null) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const [x, y] of lakes) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 = Math.floor(x0 - 2); y0 = Math.floor(y0 - 2); x1 = Math.ceil(x1 + 2); y1 = Math.ceil(y1 + 2);
  const TW = x1 - x0; const TH = y1 - y0; const W = TW * RS; const H = TH * RS;
  const near = new Map(); const at = new Map(); // tegel -> [x, y, ...] van het water in de buurt; tegel -> meer
  const key = (x, y) => (y - y0) * TW + (x - x0);
  for (const [x, y] of lakes) {
    const i = Math.floor(x); const j = Math.floor(y); at.set(key(i, j), -1);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const k = key(i + dx, j + dy); if (!near.has(k)) near.set(k, []); near.get(k).push(x, y); }
  }
  // elk meer apart (aaneengesloten water) en hoe ver elke tegel van de kant ligt
  let nComp = 0;
  for (const [x, y] of lakes) {
    const s = key(Math.floor(x), Math.floor(y));
    if (at.get(s) !== -1) continue;
    const q = [s]; at.set(s, nComp);
    while (q.length) { const k = q.pop(); for (const d of [1, -1, TW, -TW, TW + 1, TW - 1, -TW + 1, -TW - 1]) if (at.get(k + d) === -1) { at.set(k + d, nComp); q.push(k + d); } }
    nComp++;
  }
  let dist = new Float32Array(TW * TH);
  for (const k of at.keys()) dist[k] = 9;
  for (let r = 0; r < 5; r++) {
    const nx = dist.slice();
    for (const k of at.keys()) { let m = 9; for (const d of [1, -1, TW, -TW]) m = Math.min(m, dist[k + d] || 0); nx[k] = Math.min(dist[k], m + 1); }
    dist = nx;
  }
  const bl = new Float32Array(TW * TH);
  for (const k of at.keys()) { let s = 0; for (const d of [0, 1, -1, TW, -TW]) s += dist[k + d] || 0; bl[k] = s / 5; }
  const deepAt = (gx, gy) => {
    const x = gx - x0 - 0.5; const y = gy - y0 - 0.5; const i = Math.floor(x); const j = Math.floor(y); const fx = x - i; const fy = y - j;
    const v = (a, b) => (a < 0 || b < 0 || a >= TW || b >= TH ? 0 : bl[b * TW + a]);
    return (v(i, j) * (1 - fx) + v(i + 1, j) * fx) * (1 - fy) + (v(i, j + 1) * (1 - fx) + v(i + 1, j + 1) * fx) * fy;
  };
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const cv = make(); const c = cv.getContext('2d'); const img = c.createImageData(W, H); const d = img.data;
  const fcv = make(); const fc = fcv.getContext('2d'); const fimg = fc.createImageData(W, H); const fd = fimg.data;
  for (let i = 3; i < fd.length; i += 4) fd[i] = 255;
  const F = new Float32Array(W * H);
  const wet = new Uint8Array(TW * TH); // tegels waar iets van een meer (water of oever) te zien is
  const T = table();
  const R2 = 1.3 * 1.3;
  const side = new Float32Array(TW * TH).fill(-1); for (const k of at.keys()) side[k] = 1;
  for (let v = 0; v < H; v++) {
    for (let u = 0; u < W; u++) {
      const gx = x0 + (u + 0.5) / RS; const gy = y0 + (v + 0.5) / RS;
      const list = near.get(Math.floor(gy - y0) * TW + Math.floor(gx - x0));
      if (!list) continue;
      let f = 0; const ti = Math.floor(gx) - x0; const tj = Math.floor(gy) - y0;
      for (let b = Math.max(0, tj - 1); b <= Math.min(TH - 1, tj + 1); b++) {
        for (let a = Math.max(0, ti - 1); a <= Math.min(TW - 1, ti + 1); a++) { const q = 1 - ((gx - x0 - a - 0.5) ** 2 + (gy - y0 - b - 0.5) ** 2) / R2; if (q > 0) f += q * q * side[b * TW + a]; }
      }
      // (op het land een brede, zandige oever; in het water wordt het snel dieper)
      f = SHORE - 0.02 + f * (f < 0 ? 0.3 : 0.75);
      f += (fbm(gx * 0.8, gy * 0.8, sd + 141, 2) - 0.5) * 0.2 + (fbm(gx * 2.6, gy * 2.6, sd + 142, 2) - 0.5) * 0.1;
      F[v * W + u] = f;
      const fv = Math.max(0, Math.min(255, Math.round((f / FMAX) * 255)));
      const deep = f > SHORE ? ramp(deepAt(gx, gy) + (fbm(gx * 0.7, gy * 0.7, sd + 144, 2) - 0.5) * 0.8, 0.7, 3.2) : 0;
      const o = (v * W + u) * 4;
      fd[o] = fv; fd[o + 1] = Math.round(deep * 255); fd[o + 2] = fv;
      const a = T[fv * 4 + 3];
      if (!a) continue;
      wet[Math.floor(gy - y0) * TW + Math.floor(gx - x0)] = 1;
      const wave = f > 0.47 ? (fbm(gx * 3, gy * 6, sd + 143, 2) - 0.5) * 16 : 0;
      const k = f > SHORE ? deep * 0.82 : 0;
      d[o] = T[fv * 4] + (DEEP[0] - T[fv * 4]) * k + wave * 0.6; d[o + 1] = T[fv * 4 + 1] + (DEEP[1] - T[fv * 4 + 1]) * k + wave * 0.8; d[o + 2] = T[fv * 4 + 2] + (DEEP[2] - T[fv * 4 + 2]) * k + wave; d[o + 3] = a;
    }
  }
  c.putImageData(img, 0, 0);
  fc.putImageData(fimg, 0, 0);
  return { img: [cv, x0, y0, TW, TH], field: fcv, wet: wetTiles(wet, x0, y0, TW), comps: shoreWaves(F, W, H, RS, x0, y0, TW, near, at, nComp, sd, dike) };
}

// de natte tegels als [links, boven] van hun ruit in wereldpixels (64 x 32)
function wetTiles(wet, x0, y0, TW) {
  const out = [];
  wet.forEach((on, k) => { if (on) { const p = toWorld(x0 + (k % TW), y0 + Math.floor(k / TW)); out.push([p.x - A.TW / 2, p.y]); } });
  return out;
}

// sinus uit een tabel: lakeHD heeft er vier nodig per pixel (het verschil met Math.sin is onzichtbaar klein)
const SIN_N = 8192; const SIN_K = SIN_N / (Math.PI * 2);
const SIN = Float32Array.from({ length: SIN_N }, (_, i) => Math.sin(i / SIN_K));
const sin = (x) => SIN[Math.floor(x * SIN_K) & (SIN_N - 1)];

// Golflijnen langs de oever: hoogtelijnen van het oeverveld, per meer in één pad per lijn, van diep (0) naar de kant. shore = de waterlijn
// zelf, als punten met hun richting naar het land (spoelen op het zand). fill = het wateroppervlak (voor de rimpels).
const LEVELS = [1.2, 1.08, 0.97, 0.87, 0.78, 0.7, 0.63, 0.57, 0.52, 0.48];
const EDGE = 0.435; const FILL = 0.5;
function shoreWaves(F0, W, H, RS, x0, y0, TW, near, at, n, sd, dike) {
  const comps = Array.from({ length: n }, (_, i) => ({ paths: LEVELS.map(() => new Path2D()), fill: new Path2D(), shore: [], x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, p: hashInt(i, 5, sd + 151), glints: [] }));
  let F = F0;
  if (dike) { F = F0.slice(); for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) { const i = v * W + u; if (F[i] > 0.3) F[i] = Math.min(F[i], dike(x0 + (u + 0.5) / RS, y0 + (v + 0.5) / RS)); } }
  const S = 2; // om de zoveel punten van het veld
  const W2 = (u, v) => toWorld(x0 + (u + 0.5) / RS, y0 + (v + 0.5) / RS);
  const compAt = (u, v) => {
    const L = near.get(Math.floor(v / RS) * TW + Math.floor(u / RS)); if (!L) return null;
    let best = 0; let bd = Infinity; const gx = x0 + (u + 0.5) / RS; const gy = y0 + (v + 0.5) / RS; // het dichtste water
    for (let k = 0; k < L.length; k += 2) { const d = (L[k] - gx) ** 2 + (L[k + 1] - gy) ** 2; if (d < bd) { bd = d; best = k; } }
    return comps[at.get((Math.floor(L[best + 1]) - y0) * TW + (Math.floor(L[best]) - x0))] || null;
  };
  const each = (z, fn) => { for (const q of trace(F, W, 0, 0, W, H, S, z)) { if (q.p.length < 8) continue; const c = compAt(q.p[0], q.p[1]); if (c) fn(c, q); } };
  const world = (q) => { const P = []; for (let k = 0; k < q.p.length; k += 2) { const p = W2(q.p[k], q.p[k + 1]); P.push(p.x, p.y); } return P; };
  LEVELS.forEach((z, k) => each(z, (c, q) => smoothTo(c.paths[k], world(q), q.closed)));
  each(FILL, (c, q) => { if (q.closed) smoothTo(c.fill, world(q), true); });
  each(EDGE, (c, q) => {
    const m = q.p.length / 2; const P = new Float32Array(m * 4); // x, y en hoe een pixel naar het land gaat (dx, dy)
    for (let i = 0; i < m; i++) {
      const a = q.closed ? (i + m - 2) % m : Math.max(0, i - 2); const b = q.closed ? (i + 2) % m : Math.min(m - 1, i + 2);
      let du = q.p[b * 2] - q.p[a * 2]; let dv = q.p[b * 2 + 1] - q.p[a * 2 + 1]; const l = Math.hypot(du, dv) || 1; du /= l; dv /= l;
      const p = W2(q.p[i * 2], q.p[i * 2 + 1]); const o = W2(q.p[i * 2] - dv * RS, q.p[i * 2 + 1] + du * RS); // een tegel naar het land
      P[i * 4] = p.x; P[i * 4 + 1] = p.y; P[i * 4 + 2] = (o.x - p.x) / 32; P[i * 4 + 3] = (o.y - p.y) / 32;
      if (dike) { const gx = x0 + (q.p[i * 2] + 0.5) / RS; const gy = y0 + (q.p[i * 2 + 1] + 0.5) / RS; if (dike(gx, gy) < 0.5) { P[i * 4 + 2] *= 0.2; P[i * 4 + 3] *= 0.2; } } // tegen de keien van een dijk
      c.x0 = Math.min(c.x0, p.x - 3); c.x1 = Math.max(c.x1, p.x + 3); c.y0 = Math.min(c.y0, p.y - 3); c.y1 = Math.max(c.y1, p.y + 3);
    }
    c.shore.push({ P, closed: q.closed, s: hashInt(c.shore.length, 7, sd + 157) * 50 });
  });
  // schitteringen: vaste plekjes op het open water
  for (const [k, id] of at) {
    const i = (k % TW) + x0; const j = Math.floor(k / TW) + y0;
    for (let q = 0; q < 3; q++) {
      const gx = i + hashInt(i * 3 + q, j, sd + 153); const gy = j + hashInt(i, j * 3 + q, sd + 154);
      const f = F[Math.min(H - 1, Math.floor((gy - y0) * RS)) * W + Math.min(W - 1, Math.floor((gx - x0) * RS))];
      if (f < 0.6 || (dike && dike(gx, gy) < 0.6)) continue;
      const p = toWorld(gx, gy);
      comps[id].glints.push(p.x, p.y, hashInt(i + q, j, sd + 155) * 6.283, 0.7 + hashInt(i, j + q, sd + 156) * 0.8);
    }
  }
  return comps;
}

let tmp = null; let up = null;
onLost(() => { tmp = null; }); // het werkcanvas opnieuw maken (zie canvasloss.js); de meren zelf bakt town.js opnieuw
// Meren in een scherp stuk grond: het veld (zacht, vergroot) per pixel omzetten naar kleur. Omdat het veld glad verloopt,
// worden de randen haarscherp op elke resolutie.
export function lakeHD(g, L) {
  const T = g.getTransform(); // (enkel schaal en verschuiving)
  const UP = Math.max(2, Math.round(11 * T.a)); // zo ver naar boven kijken voor de weerspiegeling van de overkant
  const cw = g.canvas.width; const ch = g.canvas.height + UP;
  // Enkel het vak rond de natte tegels in dit stuk: de meeste stukken hebben geen water, en dit rekent pixel per pixel (op een
  // gsm was het drie vierde van de tijd van elk nieuw grondstuk, een hapering na elke veeg)
  let bx0 = Infinity; let by0 = Infinity; let bx1 = -Infinity; let by1 = -Infinity;
  for (const [wx, wy] of L.wet) {
    const X0 = T.a * wx + T.e; const Y0 = T.d * wy + T.f; const X1 = X0 + T.a * A.TW; const Y1 = Y0 + T.d * A.TH;
    if (X1 < 0 || Y1 < 0 || X0 > cw || Y0 > g.canvas.height) continue;
    bx0 = Math.min(bx0, X0); by0 = Math.min(by0, Y0); bx1 = Math.max(bx1, X1); by1 = Math.max(by1, Y1);
  }
  const side = 3 * T.a + 2; const pad = Math.ceil(2 * T.a); // de golfjes breken de weerspiegeling zover opzij; pad = zachte rand van het veld
  const bx = Math.max(0, Math.floor(bx0 - side)); const by = Math.max(-UP, Math.floor(by0) - UP - pad);
  const bw = Math.min(cw, Math.ceil(bx1 + side)) - bx; const bh = Math.min(g.canvas.height, Math.ceil(by1) + pad) - by;
  if (!(bw > 0 && bh > 0)) return;
  if (!tmp) tmp = document.createElement('canvas');
  if (tmp.width < cw || tmp.height < ch) { tmp.width = Math.max(tmp.width, cw); tmp.height = Math.max(tmp.height, ch); }
  const t = tmp.getContext('2d', { willReadFrequently: true });
  t.save(); t.setTransform(1, 0, 0, 1, 0, 0);
  t.beginPath(); t.rect(bx, by + UP, bw, bh); t.clip();
  t.clearRect(bx, by + UP, bw, bh);
  t.setTransform(T.a, T.b, T.c, T.d, T.e, T.f + UP); t.transform(A.TW / 2, A.TH / 2, -A.TW / 2, A.TH / 2, 0, 0);
  t.imageSmoothingEnabled = true; t.imageSmoothingQuality = 'high';
  const [, ix, iy, iw, ih] = L.img;
  t.drawImage(L.field, ix, iy, iw, ih);
  t.restore();
  const id = t.getImageData(bx, by + UP, bw, bh);
  const d = id.data; const N = bw * bh;
  if (!up || up.length < N) up = new Uint8Array(N);
  let any = false;
  for (let k = 0; k < N; k++) { const v = d[k * 4 + 3] ? d[k * 4] : 0; up[k] = v; if (v > 30) any = true; }
  if (!any) return;
  const lt = table();
  const ia = 1 / T.a; const RW = UP * bw; const WV = Math.round((0.5 / FMAX) * 255);
  for (let k = Math.max(0, -by) * bw, i = k * 4; k < N; k++, i += 4) { // (wat boven het stuk ligt, telt enkel voor de weerspiegeling)
    const v = up[k];
    const a = v ? lt[v * 4 + 3] : 0;
    if (!a) { d[i + 3] = 0; continue; }
    let r = lt[v * 4]; let gg = lt[v * 4 + 1]; let b = lt[v * 4 + 2];
    const n = ((((k * 2654435761) >>> 27) - 16) * 0.2); // fijne ruis
    if (v > 68) {
      const dp = (d[i + 1] / 255) * 0.82;
      r += (DEEP[0] - r) * dp; gg += (DEEP[1] - gg) * dp; b += (DEEP[2] - b) * dp;
      if (v > WV) {
        const px = bx + (k % bw); const py = by + ((k / bw) | 0);
        const wx = (px - T.e) * ia; const wy = (py - T.f) * ia;
        // golfslag: twee schuine deiningen over elkaar, met lichte koppen en donkere dalen
        const w = sin(wx * 0.09 + wy * 0.5 + sin(wx * 0.041 + wy * 0.03) * 2.6) * 0.6 + sin(wx * -0.13 + wy * 0.78 + sin(wx * 0.06 - wy * 0.05) * 1.9) * 0.4;
        const s = Math.min(1, (v - WV) / 60);
        let l = w * 5 * s;
        if (w > 0.72) l += (w - 0.72) * 34 * s; // (de heldere kammen bewegen: drawWater)
        r += l * 0.8; gg += l; b += l;
        // weerspiegeling van de overkant (bomen en oever): donkergroen, naar onderen toe weg, gebroken door de golfjes
        // (opzij nooit voorbij de rand van dit stuk: dan las je een punt aan de overkant van het beeld, en stonden er donkere vlekjes
        // op een rechte lijn waar twee stukken elkaar raken)
        const cx = k % bw; const kv = k - RW - cx + Math.max(0, Math.min(bw - 1, cx + ((w * 3 * T.a) | 0)));
        const u = kv >= 0 ? up[kv] : v;
        if (u < 90) { const m = ((90 - u) / 90) * 0.5 * s; r += (30 - r) * m; gg += (54 - gg) * m; b += (44 - b) * m; }
      }
    }
    d[i] = r + n; d[i + 1] = gg + n; d[i + 2] = b + n; d[i + 3] = a;
  }
  t.putImageData(id, bx, by + UP);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(tmp, bx, by + UP, bw, bh, bx, by, bw, bh);
  g.restore();
}
export const freeWater = () => { tmp = null; up = null; };

// ---------- levend water ----------

// Naadloze tegels voor het oppervlak: 0 = rimpels (lichte kammen, donkere dalen), 1 = windvlagen (brede matte en heldere vlekken).
const SURF = [null, null];
export const surfWorld = [170, 760]; // zo breed (wereldpixels) is een tegel
export function surfTile(k) {
  if (SURF[k]) return SURF[k];
  const N = LIGHT ? 192 : 320; const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'); const img = c.createImageData(N, N); const d = img.data; const U = SIN_N / N; // een keer rond per tegel
  // zachte naadloze ruis: som van sinussen met een geheel aantal golven per tegel
  const noise = (seed, m, lo, hi) => { const L = []; for (let i = 0; i < m; i++) L.push([Math.round((hashInt(i, 1, seed) - 0.5) * 2 * hi), Math.round(lo + hashInt(i, 2, seed) * (hi - lo)) * (hashInt(i, 4, seed) < 0.5 ? -1 : 1), hashInt(i, 3, seed) * SIN_N]); return (x, y) => { let h = 0; for (const [a, b, q] of L) h += SIN[Math.floor((a * x + b * y) * U + q) & (SIN_N - 1)]; return h / Math.sqrt(m); }; };
  if (k === 1) {
    const f = noise(74, 9, 1, 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = Math.max(-1, Math.min(1, f(x, y) * 0.8)); const o = (y * N + x) * 4;
      if (v > 0) { d[o] = 150; d[o + 1] = 205; d[o + 2] = 214; d[o + 3] = v * v * 100; } else { d[o] = 8; d[o + 1] = 32; d[o + 2] = 60; d[o + 3] = v * v * 95; }
    }
  } else {
    // twee golftreinen: dunne kammen die kronkelen (de fase schuift met ruis) en uitdoven, met een donker dal ervoor en een zachte rug
    const trains = [[13, noise(81, 7, 1, 4), noise(82, 9, 2, 6), 1450, 1], [21, noise(83, 7, 2, 6), noise(84, 9, 3, 9), 1250, 0.72]];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let hi = 0; let lo = 0;
      for (const [n, bend, mask, amp, g] of trains) {
        const m = Math.max(0, Math.min(1, mask(x, y) * 0.8 + 0.35)); if (!m) continue;
        const w = (((n * y * U + bend(x, y) * amp) % SIN_N) + SIN_N) % SIN_N / SIN_N; // 0..1 van kam tot kam
        const e = w < 0.5 ? w : 1 - w; // afstand tot de kam
        const back = w < 0.5 ? Math.max(0, 1 - w / 0.34) : 0; const ahead = w >= 0.5 ? Math.max(0, 1 - Math.abs(w - 0.8) / 0.16) : 0;
        hi = Math.max(hi, (Math.max(0, 1 - e / 0.075) ** 1.2 * 0.95 + back * back * 0.3) * m * m * g); lo = Math.max(lo, ahead * m * g);
      }
      const o = (y * N + x) * 4;
      if (hi > lo * 0.4) { d[o] = 226; d[o + 1] = 244; d[o + 2] = 241; d[o + 3] = Math.min(1, hi) * 235; } else { d[o] = 6; d[o + 1] = 30; d[o + 2] = 54; d[o + 3] = lo * 120; }
    }
  }
  c.putImageData(img, 0, 0);
  return (SURF[k] = cv);
}
const LIGHT = typeof window !== 'undefined' && window.innerWidth < 800;
const pats = new WeakMap(); // patronen per canvas (stad, slagveld, wereldkaart)
let lost = 0; // (zoveel keer verloren: dan ook nieuwe patronen)
onLost(() => { SURF[0] = SURF[1] = null; lost++; });
// een vulling met tegel k, verschoven over (ox, oy) en k2 keer zo groot
export function surfFill(ctx, k, ox, oy, sc = 1, flat = 0.7) {
  let P = pats.get(ctx); if (!P || P.lost !== lost) pats.set(ctx, P = { lost, p: [] });
  const p = P.p[k] || (P.p[k] = ctx.createPattern(surfTile(k), 'repeat')); if (!p) return 'rgba(0,0,0,0)';
  const q = (surfWorld[k] * sc) / surfTile(k).width;
  if (p.setTransform) p.setTransform(new DOMMatrix([q, 0, 0, q * flat, ox % (surfWorld[k] * sc), oy % (surfWorld[k] * sc * flat)]));
  return p;
}

// een schittering: een smal ruitje, en bij de felste een kruisje
function glint(ctx, x, y, l, h) { ctx.moveTo(x - l, y); ctx.lineTo(x, y - h); ctx.lineTo(x + l, y); ctx.lineTo(x, y + h); ctx.closePath(); }
// De schitteringen van een meer; col = [zwak, fel] (overdag de zon, 's nachts de maan)
const SUNNY = ['rgba(222,240,240,0.34)', 'rgba(255,252,232,0.8)'];
const MOON = ['rgba(150,180,230,0.2)', 'rgba(214,228,255,0.6)'];
export function drawGlints(ctx, comps, t, v, px, moon = 0) {
  if (px < 0.7) return;
  const col = moon ? MOON : SUNNY; const ga = ctx.globalAlpha; if (moon) ctx.globalAlpha = moon;
  for (const c of comps) {
    if (c.x1 < v.x0 || c.x0 > v.x1 || c.y1 < v.y0 || c.y0 > v.y1) continue;
    const G = c.glints;
    for (let lvl = 0; lvl < 2; lvl++) {
      ctx.beginPath();
      for (let k = 0; k < G.length; k += 4) {
        const a = Math.sin(t * 0.0011 * G[k + 3] + G[k + 2]);
        if (lvl === 0 ? a < 0.72 || a > 0.93 : a <= 0.93) continue;
        const x = G[k] + Math.sin(t * 0.00035 + G[k + 2]) * 4; const y = G[k + 1];
        if (x < v.x0 || x > v.x1 || y < v.y0 || y > v.y1) continue;
        const l = (a - 0.6) * 12 * G[k + 3];
        glint(ctx, x, y, l, lvl ? 0.75 : 0.5);
        if (a > 0.985) glint(ctx, x, y, 0.55, 2.6 * G[k + 3]);
      }
      ctx.fillStyle = col[lvl]; ctx.fill();
    }
  }
  ctx.globalAlpha = ga;
}

const DASH = [[34, 9, 12, 16, 52, 7, 6, 13], [18, 12, 44, 8, 9, 15, 27, 11]];
// t = klok, v = zichtbaar stuk (wereldpixels), px = schermpixels per wereldpixel; low = lichte gsm (enkel lijnen dicht bij de kant, één laag rimpels, geen windvlagen: het vullen van pixels weegt daar het zwaarst).
export function drawWater(ctx, comps, t, v, px, low) {
  if (px < 0.4) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const c of comps) {
    if (c.x1 < v.x0 || c.x0 > v.x1 || c.y1 < v.y0 || c.y0 > v.y1) continue;
    // rimpels: twee lagen die schuin over elkaar schuiven, zo ontstaan en verdwijnen de kammen vanzelf; daaronder trekken windvlagen over
    if (!low) { ctx.fillStyle = surfFill(ctx, 1, t * 0.013, t * 0.0045); ctx.fill(c.fill); }
    ctx.globalAlpha = 0.4; ctx.fillStyle = surfFill(ctx, 0, t * 0.0062, t * 0.0021); ctx.fill(c.fill);
    if (!low) { ctx.globalAlpha = 0.34; ctx.fillStyle = surfFill(ctx, 0, 70 - t * 0.0038, 30 + t * 0.0034, 1.37); ctx.fill(c.fill); }
    ctx.globalAlpha = 1;
    if (px < 0.7) continue;
    // golfjes lopen van het midden naar de kant: een heldere kop met een uitloper erachter; n = lijnen, dan even stilte
    const n = LEVELS.length; const span = n + 5; const w = ((t * 0.00013 + c.p) % 1) * span - 1;
    for (let q = low ? 5 : 0; q < n; q += low ? 2 : 1) { // (op een gsm enkel dicht bij de kant)
      const a = Math.max(crest(w, q), crest(w - span * 0.52, q) * 0.7, crest(w + span * 0.48, q) * 0.7);
      if (a <= 0.03) continue;
      ctx.setLineDash(DASH[low ? q >> 1 & 1 : q & 1]); ctx.lineDashOffset = q * 23 + t * 0.0016 * (q & 1 ? 1 : -1);
      ctx.strokeStyle = `rgba(232,245,242,${(a * (0.1 + q * 0.026)).toFixed(3)})`; ctx.lineWidth = 0.6 + q * 0.075;
      ctx.stroke(c.paths[q]);
    }
    ctx.setLineDash([]);
    drawLapping(ctx, c, t, w, span, low);
  }
  drawGlints(ctx, comps, t, v, px);
  ctx.restore();
}

// Het water spoelt op het zand en trekt zich terug: een dun laagje water met een rand van schuim, net na elke golf het verst.
const surge = (d) => (d < -1.4 ? 0 : d < 0 ? 1 - (d / -1.4) ** 2 : Math.max(0, 1 - d / 4.6) ** 1.3);
let ex = new Float32Array(1024); let ey = new Float32Array(1024);
function drawLapping(ctx, c, t, w, span, low) {
  const n = LEVELS.length + 0.6; const up = Math.max(surge(w - n), surge(w + span - n), surge(w - span * 0.52 - n) * 0.7, surge(w + span * 0.48 - n) * 0.7);
  const step = low ? 2 : 1;
  for (const { P, closed, s } of c.shore) {
    const m = Math.floor(P.length / 4 / step); if (m < 4) continue;
    if (ex.length < m) { ex = new Float32Array(m * 2); ey = new Float32Array(m * 2); }
    for (let i = 0; i < m; i++) {
      const k = i * step * 4; const j = i * step;
      const e = 0.35 + up * (2.7 + sin(j * 0.23 + s + t * 0.0004 + 90) * 1.3 + sin(j * 0.61 + s * 2 + 90) * 0.7) + sin(j * 0.4 + t * 0.0019 + s + 90) * 0.32;
      ex[i] = P[k] + P[k + 2] * e; ey[i] = P[k + 1] + P[k + 3] * e;
    }
    // langs de keien van een dijk spoelt er niets: daar houdt de schuimrand op
    const line = () => { let on = false; for (let i = 0; i <= (closed ? m : m - 1); i++) { const j = i % m; const k = j * step * 4; const wet = P[k + 2] * P[k + 2] + P[k + 3] * P[k + 3] > 0.09; if (wet) { if (on) ctx.lineTo(ex[j], ey[j]); else ctx.moveTo(ex[j], ey[j]); } on = wet; } };
    const loop = () => { ctx.moveTo(ex[0], ey[0]); for (let i = 1; i < m; i++) ctx.lineTo(ex[i], ey[i]); };
    if (up > 0.05) { // het laagje water op het zand
      ctx.beginPath(); loop(); if (closed) ctx.closePath(); else for (let i = m - 1; i >= 0; i--) ctx.lineTo(P[i * step * 4], P[i * step * 4 + 1]);
      if (closed) { for (let i = m - 1; i >= 0; i--) { const k = i * step * 4; if (i === m - 1) ctx.moveTo(P[k], P[k + 1]); else ctx.lineTo(P[k], P[k + 1]); } ctx.closePath(); }
      ctx.fillStyle = `rgba(150,196,188,${(0.2 + up * 0.22).toFixed(3)})`; ctx.fill('evenodd');
    }
    ctx.beginPath(); line();
    ctx.strokeStyle = `rgba(240,248,244,${(0.07 + up * 0.2).toFixed(3)})`; ctx.lineWidth = 1.9; ctx.stroke();
    if (!low) ctx.setLineDash(DASH[1]); ctx.lineDashOffset = s * 9;
    ctx.strokeStyle = `rgba(252,254,250,${(0.2 + up * 0.52).toFixed(3)})`; ctx.lineWidth = 0.75; ctx.stroke(); ctx.setLineDash([]);
  }
}

// ---------- riet langs de oever ----------
// Bovenop het water (anders verbleekt het onder de rimpels), en het wuift in de wind. Bewaard per vorm en resolutie: 8 rietkragen, 4 bosjes.
const reedCv = new Map(); onLost(() => reedCv.clear());
function reedSprite(bed, v, R) {
  const key = `${bed ? 'b' : 'r'}${v}|${R}`; let cv = reedCv.get(key); if (cv) return cv;
  cv = document.createElement('canvas'); cv.width = 32 * R; cv.height = 28 * R; const c = cv.getContext('2d'); c.scale(R, R); c.translate(16, 24);
  if (bed) reedbed(c, 0, 0, 1, (v + 0.5) / 10); else { reed(c, 0, 0, 1); if (v % 2) reed(c, 2.6, 1.2, 0.8); if (v > 1) reed(c, -2.4, 0.9, 0.7); }
  reedCv.set(key, cv); return cv;
}
export function drawReeds(ctx, list, t, v, px) {
  if (px < 0.45) return; const R = px > 3.4 ? 6 : px > 1.7 ? 4 : 2;
  for (const q of list) {
    if (q.x < v.x0 - 16 || q.x > v.x1 + 16 || q.y < v.y0 - 4 || q.y > v.y1 + 26) continue;
    const cv = reedSprite(q.bed, Math.min(q.bed ? 7 : 3, Math.floor(q.h * (q.bed ? 8 : 4))), R);
    const lean = sin(t * 0.0011 + q.x * 0.013 + 90) * 0.05 + sin(t * 0.0027 + q.x * 0.04 + q.y * 0.03 + 90) * 0.028; // de voet blijft staan, de pluimen wuiven
    ctx.save(); ctx.transform(q.s, 0, lean * q.s, q.s, q.x, q.y); ctx.drawImage(cv, -16, -24, 32, 28); ctx.restore();
  }
}
