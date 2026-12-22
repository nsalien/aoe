// Nevel over wat je nog niet verkende en aan de randen van de kaart: zachte wolken in plaats van zwart.
// Eén beeld van de hele kaart op lage resolutie, enkel opnieuw gemaakt als er iets verandert.
import { fbm } from '../shared/worldgen.js';
import { T_MIN, T_MAX, T_W } from '../shared/territory.js';
import { isoFns } from './iso.js';
import * as A from './art.js';
import * as CL from './canvasloss.js';

const { toWorld } = isoFns(A.TW, A.TH);
const FS = 0.25; // resolutie van het beeld (pixels per wereldpixel)
const M = 5; // rand rond de kaart (tegels)
const S = T_W + 2 * M;
const HAZE = 0.36; // verkend, maar nu buiten zicht
const EDGE = 2.2; // zoveel tegels loopt de rand van de kaart uit in de nevel
export const MIST = '#3b4a55'; export const MIST_LIGHT = '#8a9aa2';

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// naadloze wolkentextuur (256 px, herhaalt)
// licht = de randen van een slagveld (ochtendnevel), donker = wat je in je eigen gebied nog niet verkende
const tiles = [null, null];
CL.onLost(() => { tiles.fill(null); });
function clouds(light) {
  if (tiles[+light]) return tiles[+light];
  const N = 256; const cv = document.createElement('canvas'); cv.width = N; cv.height = N;
  const c = cv.getContext('2d'); const img = c.createImageData(N, N); const d = img.data;
  // naadloos: ruis op een torus (twee keer overvloeien met zichzelf)
  const n = (x, y) => fbm(x / 46, y / 23, 4711, 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N; const v = y / N;
    const k = (n(x, y) * (1 - u) + n(x - N, y) * u) * (1 - v) + (n(x, y - N) * (1 - u) + n(x - N, y - N) * u) * v;
    const w = sstep(0.36, 0.66, k); const o = (y * N + x) * 4;
    if (light) { d[o] = 126 + w * 72; d[o + 1] = 142 + w * 62; d[o + 2] = 150 + w * 54; } else { d[o] = 40 + w * 62; d[o + 1] = 52 + w * 64; d[o + 2] = 64 + w * 62; }
    d[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  tiles[+light] = cv; return cv;
}

export class Mist {
  constructor(low, light = false) {
    this.light = !!light;
    this.R = low ? 3 : 4; // rekenpunten per tegel
    this.origin = { x: toWorld(T_MIN - M, T_MAX + M).x, y: toWorld(T_MIN - M, T_MIN - M).y };
    this.W = S * A.TW; this.H = S * A.TH;
    this.key = null; this.src = null; this.iso = null; this.warp = null;
    this.any = new Uint8Array(S * S); // tegels waar nevel ligt
  }

  lost() { this.key = null; this.src = null; this.iso = null; }

  // see(i, j): 0 = nooit gezien, 1 = verkend, 2 = nu zichtbaar
  update(see) {
    const st = new Uint8Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const gi = i - M + T_MIN; const gj = j - M + T_MIN;
      st[j * S + i] = gi < T_MIN || gj < T_MIN || gi >= T_MAX || gj >= T_MAX ? 3 : see(gi, gj);
    }
    if (this.key && this.iso) { let same = true; for (let k = 0; k < st.length; k++) if (st[k] !== this.key[k]) { same = false; break; } if (same) return false; }
    this.key = st;
    const R = this.R; const N = S * R;
    if (!this.warp) { // rafelige randen: vaste ruis per rekenpunt
      this.warp = new Float32Array(N * N);
      for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) this.warp[v * N + u] = fbm(u / R / 2.4, v / R / 2.4, 991, 3) - 0.5;
    }
    // buiten de kaart telt mee als de dichtste tegel erin, anders kruipt de nevel ver over de rand
    const cl = (x) => Math.min(S - M - 1, Math.max(M, x));
    const U = new Float32Array(S * S); const V = new Float32Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      let u = 0; let h = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = st[cl(j + b) * S + cl(i + a)]; if (q === 0) u++; if (q < 2) h++; }
      U[j * S + i] = u / 9; V[j * S + i] = h / 9;
    }
    if (!this.src) { this.src = document.createElement('canvas'); this.src.width = N; this.src.height = N; }
    const c = this.src.getContext('2d'); const img = c.createImageData(N, N); const d = img.data;
    this.any.fill(0);
    for (let v = 0; v < N; v++) {
      const y = (v + 0.5) / R - 0.5; const j = Math.min(S - 2, Math.max(0, Math.floor(y))); const fy = Math.min(1, Math.max(0, y - j));
      const ty = (v + 0.5) / R - M; const dy = Math.min(ty, T_W - ty);
      for (let u = 0; u < N; u++) {
        const x = (u + 0.5) / R - 0.5; const i = Math.min(S - 2, Math.max(0, Math.floor(x))); const fx = Math.min(1, Math.max(0, x - i));
        const tx = (u + 0.5) / R - M; const w = this.warp[v * N + u]; const k = j * S + i;
        const lerp = (Q) => (Q[k] * (1 - fx) + Q[k + 1] * fx) * (1 - fy) + (Q[k + S] * (1 - fx) + Q[k + S + 1] * fx) * fy;
        const un = sstep(0.3, 0.72, lerp(U) + w * 0.55);
        const hz = sstep(0.2, 0.85, lerp(V) + w * 0.3) * HAZE;
        const edge = 1 - sstep(0.05, EDGE, Math.min(tx, dy) + (T_W - tx < Math.min(tx, dy) ? T_W - tx - Math.min(tx, dy) : 0) + w * 2.4);
        const a = 1 - (1 - Math.max(un, hz)) * (1 - edge);
        d[(v * N + u) * 4 + 3] = Math.round(a * 255);
        if (a > 0.02) this.any[Math.floor(v / R) * S + Math.floor(u / R)] = 1;
      }
    }
    c.putImageData(img, 0, 0);
    if (!this.iso) { this.iso = document.createElement('canvas'); this.iso.width = Math.ceil(this.W * FS); this.iso.height = Math.ceil(this.H * FS); }
    const g = this.iso.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, this.iso.width, this.iso.height);
    g.setTransform(FS, 0, 0, FS, -this.origin.x * FS, -this.origin.y * FS);
    g.transform(A.TW / 2, A.TH / 2, -A.TW / 2, A.TH / 2, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(this.src, T_MIN - M, T_MIN - M, S, S);
    g.setTransform(FS, 0, 0, FS, -this.origin.x * FS, -this.origin.y * FS);
    g.globalCompositeOperation = 'source-in';
    this.fill(g, this.origin.x, this.origin.y, this.W, this.H);
    g.globalCompositeOperation = 'source-over';
    return true;
  }

  // wolken op een vaste plaats in de wereld: de achtergrond en de nevel sluiten naadloos aan
  fill(g, x, y, w, h) {
    const p = g.createPattern(clouds(this.light), 'repeat');
    if (p.setTransform) p.setTransform(new DOMMatrix([4, 0, 0, 4, 0, 0]));
    g.fillStyle = p; g.fillRect(x, y, w, h);
  }

  // achter de kaart, enkel als je voorbij de rand kijkt
  backdrop(ctx, v) {
    const out = [[v.x0, v.y0], [v.x1, v.y0], [v.x0, v.y1], [v.x1, v.y1]].some(([x, y]) => { const gx = (x / (A.TW / 2) + y / (A.TH / 2)) / 2; const gy = (y / (A.TH / 2) - x / (A.TW / 2)) / 2; return gx < T_MIN + 1 || gy < T_MIN + 1 || gx > T_MAX - 1 || gy > T_MAX - 1; });
    if (out) this.fill(ctx, v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
  }

  inView(v) {
    const cs = [[v.x0, v.y0], [v.x1, v.y0], [v.x0, v.y1], [v.x1, v.y1]].map(([x, y]) => [(x / (A.TW / 2) + y / (A.TH / 2)) / 2 - T_MIN + M, (y / (A.TH / 2) - x / (A.TW / 2)) / 2 - T_MIN + M]);
    const lo = (q) => Math.max(0, Math.floor(Math.min(...cs.map((c) => c[q])))); const hi = (q) => Math.min(S - 1, Math.ceil(Math.max(...cs.map((c) => c[q]))));
    for (let j = lo(1); j <= hi(1); j++) for (let i = lo(0); i <= hi(0); i++) if (this.any[j * S + i]) return true;
    return false;
  }

  draw(ctx, v) {
    if (!this.iso || !this.inView(v)) return;
    const o = this.origin;
    const x0 = Math.max(o.x, v.x0); const y0 = Math.max(o.y, v.y0); const x1 = Math.min(o.x + this.W, v.x1); const y1 = Math.min(o.y + this.H, v.y1);
    if (x1 <= x0 || y1 <= y0) return;
    const sx = (x0 - o.x) * FS; const sy = (y0 - o.y) * FS;
    const sw = Math.min(this.iso.width - sx, (x1 - x0) * FS); const sh = Math.min(this.iso.height - sy, (y1 - y0) * FS);
    if (sw > 0 && sh > 0) ctx.drawImage(this.iso, sx, sy, sw, sh, x0, y0, sw / FS, sh / FS);
  }
}
