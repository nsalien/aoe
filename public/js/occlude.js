// Wat staat er voor? Het licht van ramen, lantaarns en vuren wordt 's nachts bovenop alles getekend (anders dooft de donkere
// laag het weer uit). Zonder deze controle schijnt een raam dus dwars door het gebouw dat ervoor staat. Van elk gebouw en elk
// muurstuk bewaren we het silhouet (een raster van 0/1 uit het getekende beeld, in het gewone geheugen): zo weten we per punt
// of er iets voor staat.
import { onLost } from './canvasloss.js';

const Q = 1.5; // rasterpunten per wereldpixel
const SOLID = 165; // dekking (0..255): een slagschaduw op de grond (hooguit 60%) dekt niets af (zoals bij het aantikken)

const masks = new WeakMap(); // sprite -> { w, h, b }
const NONE = { w: 0, h: 0, b: new Uint8Array(0) };
let cv = null; let g = null; // kladblad om een beeld uit te lezen (de silhouetten zelf staan in het gewone geheugen)
onLost(() => { cv = null; });

// een vol vlak zonder beeld, bv. het doek van een vlag
export function solid(w, h, ax = 0, ay = 0) {
  const spr = { w, h, ax, ay }; const mw = Math.ceil(w * Q); const mh = Math.ceil(h * Q);
  masks.set(spr, { w: mw, h: mh, b: new Uint8Array(mw * mh).fill(1) });
  return spr;
}

// het silhouet van een sprite ({ cv, w, h, ax, ay }); make = false: enkel als het al gemaakt is
export function maskOf(spr, make = true) {
  let m = masks.get(spr);
  if (m || !make) return m || null;
  const w = Math.max(1, Math.ceil(spr.w * Q)); const h = Math.max(1, Math.ceil(spr.h * Q));
  try {
    if (!cv) { cv = document.createElement('canvas'); g = cv.getContext('2d', { willReadFrequently: true }); }
    if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    g.clearRect(0, 0, w, h);
    g.drawImage(spr.cv, 0, 0, w, h);
    m = maskFrom(g.getImageData(0, 0, w, h).data, w, h);
  } catch { m = NONE; } // beeld niet bruikbaar: dekt niets af
  masks.set(spr, m);
  return m;
}
export function maskFrom(rgba, w, h) {
  const b = new Uint8Array(w * h);
  for (let i = 0; i < b.length; i++) if (rgba[i * 4 + 3] > SOLID) b[i] = 1;
  return { w, h, b };
}

// Alles wat licht kan tegenhouden. items = [{ spr, x, y, sc, flip, d, k }]: het beeld met zijn ankerpunt (wereldpixels), schaal en
// gespiegeld of niet; d (diepte) en k (volgorde bij gelijke diepte) zeggen wat ervoor en wat erachter staat, zoals bij het tekenen.
export class Cover {
  constructor(items = [], get = (s) => maskOf(s, false)) {
    this.list = [];
    for (const o of items) {
      const m = get(o.spr);
      if (!m || !m.w) continue;
      const sc = o.sc || 1; const ax = o.flip ? o.spr.w - o.spr.ax : o.spr.ax;
      const x0 = o.x - ax * sc; const y0 = o.y - o.spr.ay * sc;
      this.list.push({ d: o.d, k: o.k || 0, m, f: Q / sc, flip: !!o.flip, x0, y0, x1: x0 + o.spr.w * sc, y1: y0 + o.spr.h * sc });
    }
  }

  // enkel wat vóór (d, k) staat en dit vak raakt
  front(d, k, x0, y0, x1, y1) {
    const c = new Cover();
    c.list = this.list.filter((o) => (o.d > d || (o.d === d && o.k > k)) && o.x0 < x1 && o.x1 > x0 && o.y0 < y1 && o.y1 > y0);
    return c;
  }

  // staat er iets voor dit punt?
  hit(x, y, d = -Infinity, k = 0) {
    for (const o of this.list) {
      if (x < o.x0 || y < o.y0 || x >= o.x1 || y >= o.y1 || o.d < d || (o.d === d && o.k <= k)) continue;
      const mx = Math.floor((o.flip ? o.x1 - x : x - o.x0) * o.f); const my = Math.floor((y - o.y0) * o.f);
      if (mx >= 0 && my >= 0 && mx < o.m.w && my < o.m.h && o.m.b[my * o.m.w + mx]) return true;
    }
    return false;
  }

  // Welk deel van een lichtvlek (straal r) is vrij? 0 zodra het lichtpunt zelf achter iets zit.
  free(x, y, r, d = -Infinity, k = 0) {
    if (!this.list.length) return 1;
    if (this.hit(x, y, d, k)) return 0;
    let n = 0;
    for (const [a, b] of RING) if (!this.hit(x + a * r, y + b * r, d, k)) n++;
    return n / RING.length;
  }
}
const RING = [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [0.36, 0.36], [-0.36, 0.36], [0.36, -0.36], [-0.36, -0.36]];

// Zicht op de ramen van een gebouw (lights, zie FX.drawWindowLights) op ankerpunt (x, y) met schaal kx, k: { p, g }, per raam
// p = welke van de 4 ruitjes vrij zijn (bits) en g = welk deel van de gloed. null = er staat niets voor.
export function windowsFree(cover, lights, x, y, kx, k, panes, glowR) {
  if (!cover.list.length || !lights || !lights.length) return null;
  const p = new Uint8Array(lights.length).fill(15); const g = new Float32Array(lights.length).fill(1);
  let any = false;
  lights.forEach((L, i) => {
    const px = x + L[0] * kx; const py = y + L[1] * k; const ux = (L[3] || 0) * kx; const vh = (L[4] || 0) * k;
    if (vh > 0) {
      panes.forEach(([u0, u1, v0, v1], q) => { // een ruitje telt enkel als het midden en de hoeken vrij zijn
        for (const [u, v] of [[(u0 + u1) / 2, (v0 + v1) / 2], [u0, v0], [u1, v0], [u0, v1], [u1, v1]]) {
          if (cover.hit(px + u * ux, py + (u * Math.abs(ux)) / 2 - v * vh)) { p[i] &= ~(1 << q); break; }
        }
      });
    }
    g[i] = p[i] ? cover.free(px, py, glowR(ux, vh, L)) : 0;
    if (p[i] !== 15 || g[i] < 1) any = true;
  });
  return any ? { p, g } : null;
}
