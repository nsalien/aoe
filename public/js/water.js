// Water in de stad en op het slagveld: meren met een vloeiende oever, diepte, weerspiegeling van de oever, en levend
// water (golfjes die naar de kant lopen, schitteringen). Alles op vaste plaatsen: elk stuk grond sluit naadloos aan.
import { fbm } from '../shared/worldgen.js';
import { isoFns, hashInt } from './iso.js';
import * as A from './art.js';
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
// Geeft { img: [beeld, x, y, breedte, hoogte] in tegelruimte, field, box, comps } ; comps = per meer de golflijnen.
export function lakeField(lakes, sd, RS) {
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
  for (let v = 0; v < H; v++) {
    for (let u = 0; u < W; u++) {
      const gx = x0 + (u + 0.5) / RS; const gy = y0 + (v + 0.5) / RS;
      const list = near.get(Math.floor(gy - y0) * TW + Math.floor(gx - x0));
      if (!list) continue;
      let f = 0;
      for (let k = 0; k < list.length; k += 2) { const q = 1 - ((gx - list[k]) ** 2 + (gy - list[k + 1]) ** 2) / R2; if (q > 0) f += q * q; }
      f += (fbm(gx * 0.8, gy * 0.8, sd + 141, 2) - 0.5) * 0.5 + (fbm(gx * 2.6, gy * 2.6, sd + 142, 2) - 0.5) * 0.14;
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
  return { img: [cv, x0, y0, TW, TH], field: fcv, wet: wetTiles(wet, x0, y0, TW), comps: shoreWaves(F, W, H, RS, x0, y0, TW, near, at, nComp, sd) };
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

// Golflijnen langs de oever: hoogtelijnen van het oeverveld (marching squares), per meer in één pad per lijn.
const LEVELS = [0.98, 0.8, 0.65, 0.53]; // van diep naar de kant
function shoreWaves(F, W, H, RS, x0, y0, TW, near, at, n, sd) {
  const comps = Array.from({ length: n }, (_, i) => ({ paths: LEVELS.map(() => new Path2D()), x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, p: hashInt(i, 5, sd + 151), glints: [] }));
  const S = 3; // om de zoveel pixels van het veld
  for (let v = 0; v + S < H; v += S) {
    for (let u = 0; u + S < W; u += S) {
      const a = F[v * W + u]; const b = F[v * W + u + S]; const c = F[(v + S) * W + u + S]; const d = F[(v + S) * W + u];
      const lo = Math.min(a, b, c, d); const hi = Math.max(a, b, c, d);
      if (hi < LEVELS[3] || lo > LEVELS[0]) continue;
      const cellK = Math.floor(v / RS) * TW + Math.floor(u / RS);
      const L = near.get(cellK); if (!L) continue;
      const comp = comps[at.get((Math.floor(L[1]) - y0) * TW + (Math.floor(L[0]) - x0))];
      if (!comp) continue;
      for (let q = 0; q < LEVELS.length; q++) {
        const z = LEVELS[q];
        if (lo > z || hi < z) continue;
        const P = [];
        if ((a > z) !== (b > z)) P.push([u + ((z - a) / (b - a)) * S, v]);
        if ((b > z) !== (c > z)) P.push([u + S, v + ((z - b) / (c - b)) * S]);
        if ((d > z) !== (c > z)) P.push([u + ((z - d) / (c - d)) * S, v + S]);
        if ((a > z) !== (d > z)) P.push([u, v + ((z - a) / (d - a)) * S]);
        if (P.length < 2) continue;
        if (hashInt(u, v + q * 977, sd + 152) < 0.16) continue; // onderbroken lijnen: natuurlijker
        const p = toWorld(x0 + (P[0][0] + 0.5) / RS, y0 + (P[0][1] + 0.5) / RS); const r = toWorld(x0 + (P[1][0] + 0.5) / RS, y0 + (P[1][1] + 0.5) / RS);
        comp.paths[q].moveTo(p.x, p.y); comp.paths[q].lineTo(r.x, r.y);
        comp.x0 = Math.min(comp.x0, p.x, r.x); comp.x1 = Math.max(comp.x1, p.x, r.x); comp.y0 = Math.min(comp.y0, p.y, r.y); comp.y1 = Math.max(comp.y1, p.y, r.y);
      }
    }
  }
  // schitteringen: vaste plekjes op het open water
  for (const [k, id] of at) {
    const i = (k % TW) + x0; const j = Math.floor(k / TW) + y0;
    for (let q = 0; q < 3; q++) {
      const gx = i + hashInt(i * 3 + q, j, sd + 153); const gy = j + hashInt(i, j * 3 + q, sd + 154);
      const f = F[Math.min(H - 1, Math.floor((gy - y0) * RS)) * W + Math.min(W - 1, Math.floor((gx - x0) * RS))];
      if (f < 0.6) continue;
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
        if (w > 0.72) l += (w - 0.72) * 90 * s;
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

// Levend water: golfjes lopen naar de kant, zonlicht schittert. v = zichtbaar stuk (wereldpixels), px = schermpixels per
// wereldpixel; low = zwakke gsm (enkel de schitteringen).
export function drawWater(ctx, comps, t, v, px, low) {
  if (px < 0.7) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (const c of comps) {
    if (c.x1 < v.x0 || c.x0 > v.x1 || c.y1 < v.y0 || c.y0 > v.y1) continue;
    if (!low) {
      const w = ((t * 0.00016 + c.p) % 1) * (LEVELS.length + 1.4) - 0.7;
      for (let q = 0; q < LEVELS.length; q++) {
        const a = 1 - Math.abs(w - q) / 1.1;
        if (a <= 0.02) continue;
        ctx.strokeStyle = `rgba(232,244,240,${(a * (0.16 + q * 0.08)).toFixed(3)})`; ctx.lineWidth = 0.55 + q * 0.16;
        ctx.stroke(c.paths[q]);
      }
    }
    const G = c.glints;
    for (let lvl = 0; lvl < 2; lvl++) {
      ctx.beginPath();
      for (let k = 0; k < G.length; k += 4) {
        const a = Math.sin(t * 0.0011 * G[k + 3] + G[k + 2]);
        if (lvl === 0 ? a < 0.72 || a > 0.93 : a <= 0.93) continue;
        const x = G[k] + Math.sin(t * 0.00035 + G[k + 2]) * 4; const y = G[k + 1];
        if (x < v.x0 || x > v.x1 || y < v.y0 || y > v.y1) continue;
        const l = (a - 0.6) * 11 * G[k + 3];
        ctx.moveTo(x + l, y); ctx.ellipse(x, y, l, lvl ? 0.55 : 0.4, 0, 0, 6.2832);
      }
      ctx.fillStyle = lvl ? 'rgba(255,252,232,0.7)' : 'rgba(222,240,240,0.32)'; ctx.fill();
    }
  }
  ctx.restore();
}
