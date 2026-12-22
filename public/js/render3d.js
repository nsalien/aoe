// Kleine 3D-renderer voor gebouwen (straalvolger), zoals vooraf gerenderde sprites in klassieke strategiespellen.
// Een gebouw is een lijst eenvoudige vormen (convexe veelvlakken, cilinders, kegels, koepels) met een materiaal.
// Per pixel: welke vorm raakt de kijkstraal, welk materiaal (procedurele textuur), hoeveel zon (slagschaduw)
// en hoeveel hemel (omgevingsschaduw). Werkt zonder DOM, zodat het ook in een Web Worker kan draaien.
//
// Ruimte: x, y in tegels (zoals in het spel), z omhoog in tegels. Op het scherm (isometrisch, 64x32 per tegel):
//   sx = (x - y) * 32,  sy = (x + y) * 16 - z * ZPX
export const ZPX = 39.19; // schermpixels per eenheid hoogte (echte dimetrische projectie, kijkhoek 30 graden)
const VX = 0.6123724; const VY = 0.6123724; const VZ = 0.5; // richting naar de kijker
const EPS = 1e-4;

// zon links op het scherm (in tegelruimte -x), schaduw valt naar rechts, zoals de schaduwen in de stad
// (late namiddag: iets lager en meer van links, zodat de linkergevels warm zonlicht krijgen en de rechtergevels in de schaduw
// liggen). SHADOW = verschuiving van een slagschaduw op het scherm per eenheid hoogte, voor de schaduwen die het spel zelf tekent.
const SL = Math.hypot(-0.6, 0.36, 0.7);
export const SUN = [-0.6 / SL, 0.36 / SL, 0.7 / SL];
export const SHADOW = [((-SUN[0] + SUN[1]) / SUN[2]) * 32 / ZPX, ((-SUN[0] - SUN[1]) / SUN[2]) * 16 / ZPX];
// warm zonlicht (late namiddag), koele hemel in de schaduw, warm teruggekaatst licht van de grond
const SUN_COL = [1.13, 1.0, 0.8];
const SKY_COL = [0.5, 0.57, 0.7];
const GROUND_COL = [0.43, 0.36, 0.22];
const FILL_COL = [1.06, 0.98, 0.86];

// ---------- ruis ----------
function hash(x, y, z = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s = 0) {
  const xi = Math.floor(x); const yi = Math.floor(y);
  let fx = x - xi; let fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s); const b = hash(xi + 1, yi, s); const c = hash(xi, yi + 1, s); const d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x, y, s = 0, o = 3) {
  let v = 0; let a = 0.5; let f = 1; let n = 0;
  for (let i = 0; i < o; i++) { v += a * vnoise(x * f, y * f, s + i * 17); n += a; a *= 0.5; f *= 2.03; }
  return v / n;
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

// ---------- vormen ----------
// Een scène is een gewoon object (te versturen naar een worker): { prims: [...], apron, lights }
export class Scene {
  constructor() { this.prims = []; this.lights = []; this.apron = null; }
  pt(a) { return a; } // een punt in de ruimte van de scène (verschoven of geschaalde scènes geven hier hun eigen versie)
  add(p, mat) { p.mat = typeof mat === 'string' ? { k: mat } : mat; this.prims.push(p); return p; }
  // convex veelvlak uit vlakken [nx, ny, nz, d] (binnen: n.p <= d)
  poly(planes, bb, mat) {
    const P = [];
    for (const [a, b, c, d] of planes) { const l = Math.hypot(a, b, c); P.push(a / l, b / l, c / l, d / l); }
    return this.add({ t: 0, P, bb }, mat);
  }
  box(x0, y0, z0, x1, y1, z1, mat) {
    return this.poly([[-1, 0, 0, -x0], [1, 0, 0, x1], [0, -1, 0, -y0], [0, 1, 0, y1], [0, 0, -1, -z0], [0, 0, 1, z1]], [x0, y0, z0, x1, y1, z1], mat);
  }
  // zadeldak met de nok langs x (along = 'x') of langs y; oh = overstek
  gable(x0, y0, x1, y1, z0, h, along, mat, oh = 0.05) {
    if (along === 'x') {
      const a = y0 - oh; const b = y1 + oh; const m = (y0 + y1) / 2; const w = m - a;
      return this.poly([[-1, 0, 0, -(x0 - oh * 0.6)], [1, 0, 0, x1 + oh * 0.6], [0, 0, -1, -z0],
        [0, h / w, 1, z0 + (h * b) / w], [0, -h / w, 1, z0 - (h * a) / w]], [x0 - oh, a, z0, x1 + oh, b, z0 + h * (b - a) / 2 / w], mat);
    }
    const a = x0 - oh; const b = x1 + oh; const m = (x0 + x1) / 2; const w = m - a;
    return this.poly([[0, -1, 0, -(y0 - oh * 0.6)], [0, 1, 0, y1 + oh * 0.6], [0, 0, -1, -z0],
      [h / w, 0, 1, z0 + (h * b) / w], [-h / w, 0, 1, z0 - (h * a) / w]], [a, y0 - oh, z0, b, y1 + oh, z0 + h], mat);
  }
  // schilddak (vier dakvlakken); bij een rechthoek krijg je een nok
  hip(x0, y0, x1, y1, z0, h, mat, oh = 0.05) {
    const a = x0 - oh; const b = x1 + oh; const c = y0 - oh; const d = y1 + oh;
    const hw = Math.min(b - a, d - c) / 2; const s = h / hw;
    return this.poly([[0, 0, -1, -z0], [s, 0, 1, z0 + s * b], [-s, 0, 1, z0 - s * a], [0, s, 1, z0 + s * d], [0, -s, 1, z0 - s * c]], [a, c, z0, b, d, z0 + h], mat);
  }
  // liggende cilinder (stam, wiel, ton) langs de x- of y-as, tussen a0 en a1
  hcyl(ax, c1, cz, r, a0, a1, mat) {
    const bb = ax === 'x' ? [a0, c1 - r, cz - r, a1, c1 + r, cz + r] : [c1 - r, a0, cz - r, c1 + r, a1, cz + r];
    return this.add({ t: 4, ax, c1, cz, r, a0, a1, bb }, mat);
  }
  // capsule (staaf met ronde uiteinden) tussen twee punten: armen, benen, speren, stelen
  // (heel dunne staafjes, zoals teugels en pezen, werpen geen schaduw: met de halfschaduw zouden ze anders als een rij
  // fijne streepjes op wat eronder ligt vallen)
  cap(a, b, r, mat) {
    const bb = [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r];
    return this.add({ t: 5, a, b, r, bb, ns: r < THIN }, mat);
  }
  // taps toelopende capsule: een bol in a (straal ra) en een bol in b (straal rb) met een rechte mantel ertussen
  // (ledematen, hals, staart). sc = [sx, sy, sz]: geschaald rond het midden, bv. een romp die breder is dan diep.
  // zmin knipt de onderkant af (een kleed over een paard); gebruik het enkel met sz = 1
  rcone(a, b, ra, rb, mat, sc = null, zmin = null) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (L <= Math.abs(ra - rb) + 1e-6) { // de ene bol zit in de andere: gewoon een bol
      const [c, r] = ra >= rb ? [a, ra] : [b, rb];
      return sc ? this.ell(c[0], c[1], c[2], r * sc[0], r * sc[1], r * sc[2], mat) : this.ell(c[0], c[1], c[2], r, r, r, mat);
    }
    const bb = [Math.min(a[0] - ra, b[0] - rb), Math.min(a[1] - ra, b[1] - rb), Math.min(a[2] - ra, b[2] - rb),
      Math.max(a[0] + ra, b[0] + rb), Math.max(a[1] + ra, b[1] + rb), Math.max(a[2] + ra, b[2] + rb)];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const p = scaled({ t: 7, a, b, ra, rb, ns: Math.max(ra, rb) < THIN }, bb, sc, mid);
    if (zmin !== null && zmin !== undefined) { p.zmin = zmin; p.bb[2] = Math.max(p.bb[2], zmin); }
    return this.add(p, mat);
  }
  // afgeknotte kegel, staand en open: straal r0 op hoogte z0, r1 op z1 (rok, mantel, laars, hoef); top = met bovenvlak.
  // sc zoals bij rcone (ovaal: breder dan diep)
  frustum(cx, cy, r0, r1, z0, z1, mat, sc = null, top = false) {
    const r = Math.max(r0, r1);
    return this.add(scaled({ t: 8, cx, cy, r0, r1, z0, z1, top }, [cx - r, cy - r, z0, cx + r, cy + r, z1], sc, [cx, cy, (z0 + z1) / 2]), mat);
  }
  cyl(cx, cy, r, z0, z1, mat) { return this.add({ t: 1, cx, cy, r, z0, z1, bb: [cx - r, cy - r, z0, cx + r, cy + r, z1] }, mat); }
  cone(cx, cy, r, z0, z1, mat) { return this.add({ t: 2, cx, cy, r, z0, z1, bb: [cx - r, cy - r, z0, cx + r, cy + r, z1] }, mat); }
  // ellipsoïde; zmin knipt de onderkant af (koepel)
  ell(cx, cy, cz, rx, ry, rz, mat, zmin = -1e9) { return this.add({ t: 3, cx, cy, cz, rx, ry, rz, zmin, bb: [cx - rx, cy - ry, Math.max(zmin, cz - rz), cx + rx, cy + ry, cz + rz] }, mat); }
  // gedraaide ellipsoïde: middelpunt c, assen ax = [u, v, w] (loodrecht op elkaar, lengte 1) met stralen r = [ru, rv, rw]
  // (bv. een schuin gehouden schild)
  oell(c, ax, r, mat) {
    const U = ax.map((a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; });
    const bb = [0, 0, 0, 0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const h = Math.hypot(U[0][k] * r[0], U[1][k] * r[1], U[2][k] * r[2]);
      bb[k] = c[k] - h; bb[k + 3] = c[k] + h;
    }
    return this.add({ t: 6, c: [c[0], c[1], c[2]], U, r: [r[0], r[1], r[2]], bb }, mat);
  }
  // venster of deur: dun blokje tegen een muur (face: 'y' = linkervoorkant op y = c, 'x' = rechtervoorkant op x = c)
  // Een venster is ook een lichtpunt voor de nacht: [x, y, z, as (0 = raam ligt langs x, 1 = langs y), halve breedte, halve hoogte]
  win(face, c, a0, a1, z0, z1, mat = 'win', d = 0.012) {
    const p = face === 'y' ? this.box(a0, c - 0.004, z0, a1, c + d, z1, mat) : this.box(c - 0.004, a0, z0, c + d, a1, z1, mat);
    if (mat === 'win' || (mat && mat.k === 'win')) {
      const m = (a0 + a1) / 2; const hw = (a1 - a0) / 2; const hh = (z1 - z0) / 2;
      this.lights.push(face === 'y' ? [m, c, (z0 + z1) / 2, 0, hw, hh] : [c, m, (z0 + z1) / 2, 1, hw, hh]);
    }
    return p;
  }
}

// Een hele scène een kwartslag (q = 1..3) draaien rond de verticale as door (0, 0): zo kan een gebouw in vier richtingen
// staan. Alle vormen zijn langs de assen gericht of vrij in de ruimte, dus een kwartslag houdt ze exact (een liggende
// cilinder langs x komt langs y te liggen, enz.). Op het scherm draait q = 1 met de klok mee: de rechtervoorkant (+x)
// komt links vooraan (+y). Ook lichtpunten, ankers en materialen met een eigen middelpunt (glazuur, schietschijf) draaien mee.
export function rotateScene(scene, q) {
  q = ((q % 4) + 4) % 4;
  if (!q) return scene;
  const R = q === 1 ? (x, y) => [-y, x] : q === 2 ? (x, y) => [-x, -y] : (x, y) => [y, -x];
  const odd = q % 2 === 1;
  const P3 = (a) => { const [x, y] = R(a[0], a[1]); return [x, y, a[2]]; };
  const mats = new Map(); // gedeelde materialen maar één keer draaien
  const rotMat = (m) => {
    if (!m || (m.k !== 'glaze' && m.k !== 'target')) return m;
    if (mats.has(m)) return mats.get(m);
    const o = { ...m };
    if (m.k === 'glaze') [o.cx, o.cy] = R(m.cx || 0, m.cy || 0);
    else { // schietschijf: ringen rond (cx, cy, cz), vlak loodrecht op ax
      const ax = m.ax || 'x';
      const [nx, ny] = R(ax === 'x' ? 1 : 0, ax === 'x' ? 0 : 1);
      [o.cx, o.cy] = R(m.cx || 0, m.cy || 0); o.ax = Math.abs(nx) > Math.abs(ny) ? 'x' : 'y';
    }
    if (m.side) o.side = rotMat(m.side);
    mats.set(m, o);
    return o;
  };
  for (const p of scene.prims) {
    if (p.m) { // een vorm met een eigen houding (poseRange): de houding draait mee, de vorm zelf blijft
      applyRot(p, q === 1 ? [0, -1, 0, 1, 0, 0, 0, 0, 1] : q === 2 ? [-1, 0, 0, 0, -1, 0, 0, 0, 1] : [0, 1, 0, -1, 0, 0, 0, 0, 1], 0, 0, 0);
      continue;
    }
    const b = p.bb;
    const c0 = R(b[0], b[1]); const c1 = R(b[3], b[4]);
    p.bb = [Math.min(c0[0], c1[0]), Math.min(c0[1], c1[1]), b[2], Math.max(c0[0], c1[0]), Math.max(c0[1], c1[1]), b[5]];
    if (p.sc) { if (odd) p.sc = [p.sc[1], p.sc[0], p.sc[2]]; p.so = P3(p.so); }
    switch (p.t) {
      case 0: for (let i = 0; i < p.P.length; i += 4) { const [a, c] = R(p.P[i], p.P[i + 1]); p.P[i] = a; p.P[i + 1] = c; } break;
      case 1: case 2: case 8: [p.cx, p.cy] = R(p.cx, p.cy); break;
      case 3: [p.cx, p.cy] = R(p.cx, p.cy); if (odd) [p.rx, p.ry] = [p.ry, p.rx]; break;
      case 4: {
        const e0 = R(p.ax === 'x' ? p.a0 : p.c1, p.ax === 'x' ? p.c1 : p.a0);
        const e1 = R(p.ax === 'x' ? p.a1 : p.c1, p.ax === 'x' ? p.c1 : p.a1);
        if (Math.abs(e0[0] - e1[0]) >= Math.abs(e0[1] - e1[1])) { p.ax = 'x'; p.c1 = e0[1]; p.a0 = Math.min(e0[0], e1[0]); p.a1 = Math.max(e0[0], e1[0]); }
        else { p.ax = 'y'; p.c1 = e0[0]; p.a0 = Math.min(e0[1], e1[1]); p.a1 = Math.max(e0[1], e1[1]); }
        break;
      }
      case 5: case 7: p.a = P3(p.a); p.b = P3(p.b); break;
      case 6: p.c = P3(p.c); p.U = p.U.map(P3); break;
      default:
    }
    p.mat = rotMat(p.mat);
  }
  // een lichtpunt met de vorm van zijn raam: na een kwartslag ligt het raam langs de andere as
  scene.lights = scene.lights.map((a) => (a.length > 3 ? [...P3(a), odd ? 1 - a[3] : a[3], a[4], a[5]] : P3(a)));
  if (scene.anchors) for (const k of Object.keys(scene.anchors)) if (Array.isArray(scene.anchors[k])) scene.anchors[k] = P3(scene.anchors[k]);
  return scene;
}

// ---------- houding: vormen vrij draaien ----------
// Een vorm kan een eigen houding hebben: p.m = [9 getallen van een draaimatrix R (rij per rij), verschuiving t]. Een punt q in de
// eigen ruimte van de vorm staat in de wereld op R q + t. De vorm zelf verandert niet: hitPrim draait de straal naar de eigen
// ruimte (en de normaal terug). Zo werkt het voor elke vorm (ook liggende cilinders en geschaalde vormen) en blijft het exact.
// Materialen rekenen in die eigen ruimte (zie shade), zodat stof, maliën en emblemen meedraaien. p.bb = de omhullende doos in de
// wereld; de eigen doos blijft in p.lbb (schild en vaandel kleuren volgens hun doos).
export const mulM = (A, B) => {
  const o = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
  return o;
};
export const rotZ = (a) => { const c = Math.cos(a); const s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; }; // + = naar links (+x naar +y)
export const rotY = (a) => { const c = Math.cos(a); const s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; }; // + = voorover (+z naar +x)
export const rotX = (a) => { const c = Math.cos(a); const s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; }; // + = naar rechts hellen (+z naar -y)
export const mulV = (M, a) => [M[0] * a[0] + M[1] * a[1] + M[2] * a[2], M[3] * a[0] + M[4] * a[1] + M[5] * a[2], M[6] * a[0] + M[7] * a[1] + M[8] * a[2]];
// omhullende doos in de wereld van een vorm met een houding; voor staven, kegels en ellipsoïden precies (kleine dozen = snel)
function worldBB(p) {
  const m = p.m; const b = p.lbb;
  const P = (x, y, z) => [m[0] * x + m[1] * y + m[2] * z + m[9], m[3] * x + m[4] * y + m[5] * z + m[10], m[6] * x + m[7] * y + m[8] * z + m[11]];
  if ((p.t === 5 || p.t === 7) && !p.sc && p.zmin === undefined) {
    const A = P(p.a[0], p.a[1], p.a[2]); const B = P(p.b[0], p.b[1], p.b[2]); const ra = p.t === 5 ? p.r : p.ra; const rb = p.t === 5 ? p.r : p.rb;
    return [Math.min(A[0] - ra, B[0] - rb), Math.min(A[1] - ra, B[1] - rb), Math.min(A[2] - ra, B[2] - rb), Math.max(A[0] + ra, B[0] + rb), Math.max(A[1] + ra, B[1] + rb), Math.max(A[2] + ra, B[2] + rb)];
  }
  if (p.t === 3 && p.zmin <= -1e8) {
    const C = P(p.cx, p.cy, p.cz); const h = [0, 1, 2].map((i) => Math.hypot(m[i * 3] * p.rx, m[i * 3 + 1] * p.ry, m[i * 3 + 2] * p.rz));
    return [C[0] - h[0], C[1] - h[1], C[2] - h[2], C[0] + h[0], C[1] + h[1], C[2] + h[2]];
  }
  const o = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let q = 0; q < 8; q++) {
    const v = P(q & 1 ? b[3] : b[0], q & 2 ? b[4] : b[1], q & 4 ? b[5] : b[2]);
    for (let k = 0; k < 3; k++) { if (v[k] < o[k]) o[k] = v[k]; if (v[k] > o[k + 3]) o[k + 3] = v[k]; }
  }
  return o;
}
// draai M (en verschuiving) bovenop de houding die de vorm al had
function applyRot(p, M, tx, ty, tz) {
  if (!p.m) { p.lbb = p.bb; p.m = [...M, tx, ty, tz]; } else {
    const o = p.m; const t = mulV(M, [o[9], o[10], o[11]]);
    p.m = [...mulM(M, o), t[0] + tx, t[1] + ty, t[2] + tz];
  }
  p.bb = worldBB(p);
}
// de vormen i0 .. i1 van een scène draaien rond punt c (en verschuiven met d); keep(p) = false: deze niet
export function poseRange(prims, i0, i1, M, c, d = [0, 0, 0], keep = null) {
  const mc = mulV(M, c);
  for (let i = i0; i < i1; i++) if (!keep || keep(prims[i])) applyRot(prims[i], M, c[0] - mc[0] + d[0], c[1] - mc[1] + d[1], c[2] - mc[2] + d[2]);
}
// Een hele scène over een willekeurige hoek draaien rond de verticale as door (0, 0): figuren in 8 richtingen.
// ang = hoek in radialen: +x draait naar (cos, sin).
export function yawScene(scene, ang) {
  if (!ang) return scene;
  const M = rotZ(ang); const c = M[0]; const s = M[3];
  const R = (x, y) => [c * x - s * y, s * x + c * y];
  for (const p of scene.prims) applyRot(p, M, 0, 0, 0);
  scene.lights = scene.lights.map((a) => { const [x, y] = R(a[0], a[1]); const o = a.slice(); o[0] = x; o[1] = y; return o; });
  if (scene.anchors) for (const k of Object.keys(scene.anchors)) { const a = scene.anchors[k]; if (Array.isArray(a)) { const [x, y] = R(a[0], a[1]); scene.anchors[k] = [x, y, a[2]]; } }
  return scene;
}

const THIN = 0.0045;
// een vorm geschaald rond so (sc = [sx, sy, sz]): de straal wordt in de ongeschaalde vorm gerekend (zie hitPrim)
function scaled(p, bb, sc, so) {
  if (sc && (sc[0] !== 1 || sc[1] !== 1 || sc[2] !== 1)) {
    p.sc = sc; p.so = so;
    for (let k = 0; k < 3; k++) { bb[k] = so[k] + (bb[k] - so[k]) * sc[k]; bb[k + 3] = so[k] + (bb[k + 3] - so[k]) * sc[k]; }
  }
  p.bb = bb;
  return p;
}

// ---------- stralen ----------
function hitPrim(p, ox, oy, oz, dx, dy, dz, tmax, out) {
  const bb = p.bb;
  // snelle test met de omhullende doos
  let t0 = 0; let t1 = tmax;
  for (let k = 0; k < 3; k++) {
    const o = k === 0 ? ox : k === 1 ? oy : oz; const d = k === 0 ? dx : k === 1 ? dy : dz;
    const lo = bb[k] - 1e-3; const hi = bb[k + 3] + 1e-3;
    if (Math.abs(d) < 1e-12) { if (o < lo || o > hi) return -1; } else {
      let ta = (lo - o) / d; let tb = (hi - o) / d;
      if (ta > tb) { const q = ta; ta = tb; tb = q; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
      if (t0 > t1) return -1;
    }
  }
  const m = p.m;
  if (m) { // vorm met een eigen houding: de straal naar de eigen ruimte van de vorm (zelfde t), de normaal terug
    const ax = ox - m[9]; const ay = oy - m[10]; const az = oz - m[11];
    const t = hitLocal(p, m[0] * ax + m[3] * ay + m[6] * az, m[1] * ax + m[4] * ay + m[7] * az, m[2] * ax + m[5] * ay + m[8] * az,
      m[0] * dx + m[3] * dy + m[6] * dz, m[1] * dx + m[4] * dy + m[7] * dz, m[2] * dx + m[5] * dy + m[8] * dz, tmax, out);
    if (t > 0 && out) {
      const nx = out[0]; const ny = out[1]; const nz = out[2];
      out[0] = m[0] * nx + m[1] * ny + m[2] * nz; out[1] = m[3] * nx + m[4] * ny + m[5] * nz; out[2] = m[6] * nx + m[7] * ny + m[8] * nz;
    }
    return t;
  }
  return hitLocal(p, ox, oy, oz, dx, dy, dz, tmax, out);
}
function hitLocal(p, ox, oy, oz, dx, dy, dz, tmax, out) {
  if (p.sc) { // geschaalde vorm: de straal ongeschaald (zelfde t), de normaal terug geschaald
    const S = p.sc; const o = p.so;
    const t = hitShape(p, o[0] + (ox - o[0]) / S[0], o[1] + (oy - o[1]) / S[1], o[2] + (oz - o[2]) / S[2], dx / S[0], dy / S[1], dz / S[2], tmax, out);
    if (t > 0 && out) {
      const nx = out[0] / S[0]; const ny = out[1] / S[1]; const nz = out[2] / S[2]; const l = Math.hypot(nx, ny, nz) || 1;
      out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
    }
    return t;
  }
  return hitShape(p, ox, oy, oz, dx, dy, dz, tmax, out);
}
function hitShape(p, ox, oy, oz, dx, dy, dz, tmax, out) {
  if (p.t === 7) { // taps toelopende capsule (formule van Inigo Quilez, 'rounded cone')
    const dl = Math.hypot(dx, dy, dz); const rx = dx / dl; const ry = dy / dl; const rz = dz / dl;
    const A = p.a; const B = p.b; const ra = p.ra; const rb = p.rb;
    const bax = B[0] - A[0]; const bay = B[1] - A[1]; const baz = B[2] - A[2];
    const oax = ox - A[0]; const oay = oy - A[1]; const oaz = oz - A[2];
    const obx = ox - B[0]; const oby = oy - B[1]; const obz = oz - B[2];
    const rr = ra - rb;
    const m0 = bax * bax + bay * bay + baz * baz; const m1 = bax * oax + bay * oay + baz * oaz; const m2 = bax * rx + bay * ry + baz * rz;
    const m3 = rx * oax + ry * oay + rz * oaz; const m5 = oax * oax + oay * oay + oaz * oaz;
    const m6 = obx * rx + oby * ry + obz * rz; const m7 = obx * obx + oby * oby + obz * obz;
    const d2 = m0 - rr * rr;
    const k2 = d2 - m2 * m2; const k1 = d2 * m3 - m1 * m2 + m2 * rr * ra; const k0 = d2 * m5 - m1 * m1 + m1 * rr * ra * 2 - m0 * ra * ra;
    const h = k1 * k1 - k0 * k2;
    if (h < 0) return -1;
    let t = -1; let side = 0; // 0 = mantel, 1 = bol a, 2 = bol b
    if (Math.abs(k2) > 1e-12) {
      t = (-Math.sqrt(h) - k1) / k2;
      const y = m1 - ra * rr + t * m2;
      if (!(y > 0 && y < d2)) t = -1;
    }
    if (t < 0) {
      const h1 = m3 * m3 - m5 + ra * ra; const h2 = m6 * m6 - m7 + rb * rb;
      if (h1 < 0 && h2 < 0) return -1;
      t = 1e20;
      if (h1 > 0) { t = -m3 - Math.sqrt(h1); side = 1; }
      if (h2 > 0) { const t2 = -m6 - Math.sqrt(h2); if (t2 < t) { t = t2; side = 2; } }
    }
    if (!(t > EPS)) return -1;
    const td = t / dl;
    if (td > tmax) return -1;
    if (p.zmin !== undefined && oz + rz * t < p.zmin) return -1;
    if (out) {
      const px = ox + rx * t; const py = oy + ry * t; const pz = oz + rz * t;
      let nx; let ny; let nz;
      if (side === 1) { nx = px - A[0]; ny = py - A[1]; nz = pz - A[2]; } else if (side === 2) { nx = px - B[0]; ny = py - B[1]; nz = pz - B[2]; } else {
        // mantel: loodrecht op de as, gekanteld naar de kleinere bol
        const L = Math.sqrt(m0); const ux = bax / L; const uy = bay / L; const uz = baz / L;
        const qx = px - A[0]; const qy = py - A[1]; const qz = pz - A[2]; const al = qx * ux + qy * uy + qz * uz;
        let wx = qx - ux * al; let wy = qy - uy * al; let wz = qz - uz * al; const wl = Math.hypot(wx, wy, wz) || 1; wx /= wl; wy /= wl; wz /= wl;
        const sn = rr / L; const cs = Math.sqrt(Math.max(0, 1 - sn * sn));
        nx = wx * cs + ux * sn; ny = wy * cs + uy * sn; nz = wz * cs + uz * sn;
      }
      const l = Math.hypot(nx, ny, nz) || 1; out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
    }
    return td;
  }
  if (p.t === 8) { // afgeknotte kegel, staand en open (bovenvlak als p.top)
    const k = (p.r1 - p.r0) / (p.z1 - p.z0);
    const fx = ox - p.cx; const fy = oy - p.cy; const R0 = p.r0 + k * (oz - p.z0);
    const a = dx * dx + dy * dy - k * k * dz * dz; const b = 2 * (fx * dx + fy * dy - R0 * k * dz); const c = fx * fx + fy * fy - R0 * R0;
    let best = -1; let n0 = 0; let n1 = 0; let n2 = 0;
    if (Math.abs(a) > 1e-12) {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const sq = Math.sqrt(disc);
        let ta = (-b - sq) / (2 * a); let tb = (-b + sq) / (2 * a);
        if (ta > tb) { const q = ta; ta = tb; tb = q; }
        for (const t of [ta, tb]) {
          if (t <= EPS || t > tmax) continue;
          const z = oz + t * dz; if (z < p.z0 || z > p.z1) continue;
          const r = R0 + k * t * dz; if (r < 0) continue;
          const x = fx + t * dx; const y = fy + t * dy; const l = Math.hypot(x, y, r * k) || 1;
          best = t; n0 = x / l; n1 = y / l; n2 = (-r * k) / l;
          if (n0 * dx + n1 * dy + n2 * dz > 0) { n0 = -n0; n1 = -n1; n2 = -n2; } // binnenkant
          break;
        }
      }
    }
    if (p.top && Math.abs(dz) > 1e-12) {
      const t = (p.z1 - oz) / dz;
      if (t > EPS && t < tmax && (best < 0 || t < best)) {
        const x = fx + t * dx; const y = fy + t * dy;
        if (x * x + y * y <= p.r1 * p.r1) { best = t; n0 = 0; n1 = 0; n2 = 1; }
      }
    }
    if (best > 0 && out) { out[0] = n0; out[1] = n1; out[2] = n2; }
    return best;
  }
  if (p.t === 0) {
    const P = p.P; let tn = -1e30; let tf = 1e30; let ni = -1;
    for (let i = 0; i < P.length; i += 4) {
      const den = P[i] * dx + P[i + 1] * dy + P[i + 2] * dz;
      const dist = P[i + 3] - (P[i] * ox + P[i + 1] * oy + P[i + 2] * oz);
      if (Math.abs(den) < 1e-12) { if (dist < 0) return -1; continue; }
      const t = dist / den;
      if (den < 0) { if (t > tn) { tn = t; ni = i; } } else if (t < tf) tf = t;
      if (tn > tf) return -1;
    }
    if (tn < EPS || tn > tmax || ni < 0) return -1;
    if (out) { out[0] = P[ni]; out[1] = P[ni + 1]; out[2] = P[ni + 2]; }
    return tn;
  }
  if (p.t === 1) { // staande cilinder met bovenvlak
    const fx = ox - p.cx; const fy = oy - p.cy;
    let best = -1;
    const a = dx * dx + dy * dy;
    if (a > 1e-12) {
      const b = 2 * (fx * dx + fy * dy); const c = fx * fx + fy * fy - p.r * p.r;
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        const z = oz + t * dz;
        if (t > EPS && t < tmax && z >= p.z0 && z <= p.z1) { best = t; if (out) { out[0] = (fx + t * dx) / p.r; out[1] = (fy + t * dy) / p.r; out[2] = 0; } }
      }
    }
    if (Math.abs(dz) > 1e-12) {
      const t = (p.z1 - oz) / dz;
      if (t > EPS && t < tmax && (best < 0 || t < best)) {
        const x = fx + t * dx; const y = fy + t * dy;
        if (x * x + y * y <= p.r * p.r) { best = t; if (out) { out[0] = 0; out[1] = 0; out[2] = 1; } }
      }
    }
    return best;
  }
  if (p.t === 2) { // kegel, punt boven
    const k = p.r / (p.z1 - p.z0);
    const fx = ox - p.cx; const fy = oy - p.cy; const fz = p.z1 - oz;
    const a = dx * dx + dy * dy - k * k * dz * dz;
    const b = 2 * (fx * dx + fy * dy + k * k * fz * dz);
    const c = fx * fx + fy * fy - k * k * fz * fz;
    const disc = b * b - 4 * a * c;
    if (disc < 0 || Math.abs(a) < 1e-12) return -1;
    const sq = Math.sqrt(disc);
    for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)].sort((u, v) => u - v)) {
      if (t <= EPS || t > tmax) continue;
      const z = oz + t * dz;
      if (z < p.z0 || z > p.z1) continue;
      if (out) { const x = fx + t * dx; const y = fy + t * dy; const l = Math.hypot(x, y, k * k * (p.z1 - z)) || 1; out[0] = x / l; out[1] = y / l; out[2] = (k * k * (p.z1 - z)) / l; }
      return t;
    }
    return -1;
  }
  if (p.t === 5) { // capsule (formule van Inigo Quilez)
    const dl = Math.hypot(dx, dy, dz); const rx = dx / dl; const ry = dy / dl; const rz = dz / dl;
    const [ax, ay, az] = p.a; const [bx, by, bz] = p.b;
    const bax = bx - ax; const bay = by - ay; const baz = bz - az;
    const oax = ox - ax; const oay = oy - ay; const oaz = oz - az;
    const baba = bax * bax + bay * bay + baz * baz; const bard = bax * rx + bay * ry + baz * rz; const baoa = bax * oax + bay * oay + baz * oaz;
    const rdoa = rx * oax + ry * oay + rz * oaz; const oaoa = oax * oax + oay * oay + oaz * oaz;
    const A2 = baba - bard * bard; const B2 = baba * rdoa - baoa * bard; const C2 = baba * oaoa - baoa * baoa - p.r * p.r * baba;
    let t = -1;
    const h = B2 * B2 - A2 * C2;
    if (h >= 0 && Math.abs(A2) > 1e-12) {
      t = (-B2 - Math.sqrt(h)) / A2;
      const y = baoa + t * bard;
      if (!(y > 0 && y < baba)) {
        const ocx = y <= 0 ? oax : ox - bx; const ocy = y <= 0 ? oay : oy - by; const ocz = y <= 0 ? oaz : oz - bz;
        const b2 = rx * ocx + ry * ocy + rz * ocz; const c2 = ocx * ocx + ocy * ocy + ocz * ocz - p.r * p.r;
        const h2 = b2 * b2 - c2;
        t = h2 > 0 ? -b2 - Math.sqrt(h2) : -1;
      }
    } else if (Math.abs(A2) <= 1e-12) return -1;
    if (t <= EPS) return -1;
    const td = t / dl; // terug naar de schaal van de oorspronkelijke richting
    if (td > tmax) return -1;
    if (out) {
      const px = ox + rx * t - ax; const py = oy + ry * t - ay; const pz = oz + rz * t - az;
      const k = Math.max(0, Math.min(1, (px * bax + py * bay + pz * baz) / baba));
      const nx = px - bax * k; const ny = py - bay * k; const nz = pz - baz * k; const l = Math.hypot(nx, ny, nz) || 1;
      out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
    }
    return td;
  }
  if (p.t === 4) { // liggende cilinder: assen omwisselen zodat de as langs 'a' ligt
    const X = p.ax === 'x';
    const oa = X ? ox : oy; const da = X ? dx : dy; const ob = X ? oy : ox; const db = X ? dy : dx;
    const fb = ob - p.c1; const fz = oz - p.cz;
    let best = -1; let n0 = 0; let n1 = 0; let n2 = 0;
    const a = db * db + dz * dz;
    if (a > 1e-12) {
      const b = 2 * (fb * db + fz * dz); const c = fb * fb + fz * fz - p.r * p.r;
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const t = (-b - Math.sqrt(disc)) / (2 * a); const aa = oa + t * da;
        if (t > EPS && t < tmax && aa >= p.a0 && aa <= p.a1) { best = t; const nb = (fb + t * db) / p.r; n2 = (fz + t * dz) / p.r; if (X) { n0 = 0; n1 = nb; } else { n0 = nb; n1 = 0; } }
      }
    }
    if (Math.abs(da) > 1e-12) {
      for (const cap of [p.a0, p.a1]) {
        const t = (cap - oa) / da;
        if (t > EPS && t < tmax && (best < 0 || t < best)) {
          const bq = fb + t * db; const zq = fz + t * dz;
          if (bq * bq + zq * zq <= p.r * p.r) { best = t; const sg = cap === p.a1 ? 1 : -1; if (X) { n0 = sg; n1 = 0; } else { n0 = 0; n1 = sg; } n2 = 0; }
        }
      }
    }
    if (best > 0 && out) { out[0] = n0; out[1] = n1; out[2] = n2; }
    return best;
  }
  if (p.t === 6) { // gedraaide ellipsoïde: de straal in het eigen assenstelsel van de vorm, dan zoals hieronder
    const [u, v, w] = p.U; const [ru, rv, rw] = p.r;
    const qx = ox - p.c[0]; const qy = oy - p.c[1]; const qz = oz - p.c[2];
    const fx = (u[0] * qx + u[1] * qy + u[2] * qz) / ru; const fy = (v[0] * qx + v[1] * qy + v[2] * qz) / rv; const fz = (w[0] * qx + w[1] * qy + w[2] * qz) / rw;
    const ex = (u[0] * dx + u[1] * dy + u[2] * dz) / ru; const ey = (v[0] * dx + v[1] * dy + v[2] * dz) / rv; const ez = (w[0] * dx + w[1] * dy + w[2] * dz) / rw;
    const a = ex * ex + ey * ey + ez * ez; const b = 2 * (fx * ex + fy * ey + fz * ez); const c = fx * fx + fy * fy + fz * fz - 1;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return -1;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t <= EPS || t > tmax) return -1;
    if (out) {
      const nu = (fx + t * ex) / ru; const nv = (fy + t * ey) / rv; const nw = (fz + t * ez) / rw;
      const nx = u[0] * nu + v[0] * nv + w[0] * nw; const ny = u[1] * nu + v[1] * nv + w[1] * nw; const nz = u[2] * nu + v[2] * nv + w[2] * nw;
      const l = Math.hypot(nx, ny, nz) || 1; out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
    }
    return t;
  }
  // ellipsoïde
  const fx = (ox - p.cx) / p.rx; const fy = (oy - p.cy) / p.ry; const fz = (oz - p.cz) / p.rz;
  const ex = dx / p.rx; const ey = dy / p.ry; const ez = dz / p.rz;
  const a = ex * ex + ey * ey + ez * ez; const b = 2 * (fx * ex + fy * ey + fz * ez); const c = fx * fx + fy * fy + fz * fz - 1;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t <= EPS || t > tmax) return -1;
  const z = oz + t * dz;
  if (z < p.zmin) return -1;
  if (out) {
    const nx = (fx + t * ex) / p.rx; const ny = (fy + t * ey) / p.ry; const nz = (fz + t * ez) / p.rz;
    const l = Math.hypot(nx, ny, nz) || 1; out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
  }
  return t;
}

let lastHit = null;
const tmpN = [0, 0, 0];
function nearest(prims, ox, oy, oz, dx, dy, dz, tmax, nrm) {
  let best = tmax; let hit = null;
  for (let i = 0; i < prims.length; i++) {
    const t = hitPrim(prims[i], ox, oy, oz, dx, dy, dz, best, tmpN);
    if (t > 0 && t < best) { best = t; hit = prims[i]; nrm[0] = tmpN[0]; nrm[1] = tmpN[1]; nrm[2] = tmpN[2]; }
  }
  lastHit = hit;
  return hit ? best : -1;
}
function blocked(prims, ox, oy, oz, dx, dy, dz, tmax) {
  for (let i = 0; i < prims.length; i++) if (hitPrim(prims[i], ox, oy, oz, dx, dy, dz, tmax, null) > 0) return true;
  return false;
}

// Bladeren (materiaal met `cut`): naar de rand van de bol toe vallen er stukjes weg, volgens een rooster van blaadjes in de
// ruimte. Zo krijgt een kruin een rafelige bladrand in plaats van gladde bollen. Enkel voor de kijkstraal.
function leafGap(p, x, y, z, n) {
  const g = Math.abs(n[0] * VX + n[1] * VY + n[2] * VZ);
  if (g > 0.86) return false;
  const F = p.mat.cut; const u = x * F + z * F * 0.37; const v = y * F - z * F * 0.53; const w = z * F * 0.9 + (x - y) * F * 0.21;
  const h = hash(Math.floor(u) + Math.floor(w) * 57, Math.floor(v), 91);
  const fu = u - Math.floor(u) - 0.5; const fv = v - Math.floor(v) - 0.5;
  return g < 0.1 + h * 0.72 + (fu * fu + fv * fv) * 0.34;
}

// kijkstraal naar beneden op schermpunt sx: enkel vormen uit de rij waarvan het schermvak sx bevat
function nearestAt(row, sb, sx, sy, ox, oy, oz, nrm) {
  let best = 1e9; let hit = null;
  for (let i = 0; i < row.length; i++) {
    const p = row[i]; const b = sb[p.id];
    if (sx < b[0] || sx > b[2] || sy < b[1] || sy > b[3]) continue;
    const t = hitPrim(p, ox, oy, oz, -VX, -VY, -VZ, best, tmpN);
    if (t > 0 && t < best) {
      if (p.mat.cut && leafGap(p, ox - VX * t, oy - VY * t, oz - VZ * t, tmpN)) continue;
      best = t; hit = p; nrm[0] = tmpN[0]; nrm[1] = tmpN[1]; nrm[2] = tmpN[2]; }
  }
  lastHit = hit;
  return hit ? best : -1;
}

// Versnelling met rasters (zelfde beeld, veel minder testen):
// - scherm: per vak van GS schermpixels de vormen waarvan het schermvak dat vak raakt (kijkstralen);
// - zon: de vormen geprojecteerd op een vlak loodrecht op de zon (schaduwstralen lopen loodrecht op dat vlak, dus een
//   straal kan enkel vormen raken in zijn eigen vak en die verder richting zon liggen);
// - omgevingsschaduw: een 3D-raster; per cel de vormen die een kort straaltje (lengte <= AO_R) vanuit die cel kan raken.
const AO_R = 0.31;
const EMPTY = [];
// raster voor stralen in één vaste richting D (zon, of een richting rond de zon voor de halfschaduw)
export function sunGrid(prims, D) {
  let e1 = [D[1], -D[0], 0]; const l1 = Math.hypot(e1[0], e1[1]) || 1; e1 = [e1[0] / l1, e1[1] / l1, 0];
  const e2 = [D[1] * e1[2] - D[2] * e1[1], D[2] * e1[0] - D[0] * e1[2], D[0] * e1[1] - D[1] * e1[0]];
  const n = prims.length;
  const ps = new Array(n);
  let A0 = Infinity; let A1 = -Infinity; let B0 = Infinity; let B1 = -Infinity;
  for (let k = 0; k < n; k++) {
    const b = prims[k].bb;
    let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity; let s1 = -Infinity;
    for (let q = 0; q < 8; q++) {
      const cx = q & 1 ? b[3] : b[0]; const cy = q & 2 ? b[4] : b[1]; const cz = q & 4 ? b[5] : b[2];
      const u = cx * e1[0] + cy * e1[1]; const v = cx * e2[0] + cy * e2[1] + cz * e2[2]; const w = cx * D[0] + cy * D[1] + cz * D[2];
      if (u < a0) a0 = u; if (u > a1) a1 = u; if (v < b0) b0 = v; if (v > b1) b1 = v; if (w > s1) s1 = w;
    }
    ps[k] = [a0 - 0.002, a1 + 0.002, b0 - 0.002, b1 + 0.002, s1 + 0.002];
    A0 = Math.min(A0, a0); A1 = Math.max(A1, a1); B0 = Math.min(B0, b0); B1 = Math.max(B1, b1);
  }
  const span = Math.max(A1 - A0, B1 - B0, 0.01);
  const SC = Math.max(0.025, span / 72);
  const sw = Math.max(1, Math.ceil((A1 - A0) / SC) + 1); const shh = Math.max(1, Math.ceil((B1 - B0) / SC) + 1);
  const cells = new Array(sw * shh);
  for (let k = 0; k < n; k++) {
    const P = ps[k];
    const i0 = Math.max(0, Math.floor((P[0] - A0) / SC)); const i1 = Math.min(sw - 1, Math.floor((P[1] - A0) / SC));
    const j0 = Math.max(0, Math.floor((P[2] - B0) / SC)); const j1 = Math.min(shh - 1, Math.floor((P[3] - B0) / SC));
    if (prims[k].ns) continue;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * sw + i; (cells[c] || (cells[c] = [])).push(prims[k]); }
  }
  return {
    D, ps,
    list(x, y, z) {
      const i = Math.floor((x * e1[0] + y * e1[1] - A0) / SC); const j = Math.floor((x * e2[0] + y * e2[1] + z * e2[2] - B0) / SC);
      if (i < 0 || j < 0 || i >= sw || j >= shh) return EMPTY;
      return cells[j * sw + i] || EMPTY;
    },
  };
}
// raakt een straal vanuit (x, y, z) in de richting van het raster iets?
function dirBlocked(g, x, y, z) {
  const list = g.list(x, y, z);
  if (!list.length) return false;
  const D = g.D; const ps = g.ps;
  const w = x * D[0] + y * D[1] + z * D[2];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (ps[p.id][4] < w) continue; // ligt helemaal achter het punt
    if (hitPrim(p, x, y, z, D[0], D[1], D[2], 20, null) > 0) return true;
  }
  return false;
}
function buildAccel(prims, proj) {
  const n = prims.length;
  const sb = new Array(n);
  let X0 = Infinity; let Y0 = Infinity; let Z0 = Infinity; let X1 = -Infinity; let Y1 = -Infinity; let Z1 = -Infinity;
  for (let k = 0; k < n; k++) {
    const b = prims[k].bb;
    let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
    for (let q = 0; q < 8; q++) {
      const [sx, sy] = proj(q & 1 ? b[3] : b[0], q & 2 ? b[4] : b[1], q & 4 ? b[5] : b[2]);
      if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    }
    sb[k] = [x0 - 0.01, y0 - 0.01, x1 + 0.01, y1 + 0.01];
    X0 = Math.min(X0, b[0]); Y0 = Math.min(Y0, b[1]); Z0 = Math.min(Z0, b[2]); X1 = Math.max(X1, b[3]); Y1 = Math.max(Y1, b[4]); Z1 = Math.max(Z1, b[5]);
  }
  // omgevingsraster
  const AC = 0.2;
  const ax0 = X0 - AO_R; const ay0 = Y0 - AO_R; const az0 = Math.min(Z0, 0) - AO_R;
  const anx = Math.max(1, Math.ceil((X1 + AO_R - ax0) / AC)); const any = Math.max(1, Math.ceil((Y1 + AO_R - ay0) / AC)); const anz = Math.max(1, Math.ceil((Z1 + AO_R - az0) / AC));
  const aog = new Array(anx * any * anz);
  for (let k = 0; k < n; k++) {
    const b = prims[k].bb;
    if (prims[k].ns) continue;
    const i0 = Math.max(0, Math.floor((b[0] - AO_R - ax0) / AC)); const i1 = Math.min(anx - 1, Math.floor((b[3] + AO_R - ax0) / AC));
    const j0 = Math.max(0, Math.floor((b[1] - AO_R - ay0) / AC)); const j1 = Math.min(any - 1, Math.floor((b[4] + AO_R - ay0) / AC));
    const l0 = Math.max(0, Math.floor((b[2] - AO_R - az0) / AC)); const l1 = Math.min(anz - 1, Math.floor((b[5] + AO_R - az0) / AC));
    for (let l = l0; l <= l1; l++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = (l * any + j) * anx + i; (aog[c] || (aog[c] = [])).push(prims[k]); }
  }
  return {
    sb,
    sun: n ? sunGrid(prims, SUN) : null,
    aoList(x, y, z) {
      const i = Math.floor((x - ax0) / AC); const j = Math.floor((y - ay0) / AC); const l = Math.floor((z - az0) / AC);
      if (i < 0 || j < 0 || l < 0 || i >= anx || j >= any || l >= anz) return EMPTY;
      return aog[(l * any + j) * anx + i] || EMPTY;
    },
  };
}
// valt er schaduw op dit punt? (straal naar de zon)
const sunBlocked = (acc, x, y, z) => !!acc.sun && dirBlocked(acc.sun, x, y, z);

// ---------- materialen ----------
// Elk materiaal zet een kleur (alb) en mag de normaal licht verbuigen (voor reliëf: voegen, pannen, balken).
// nieuwe emblemen (11 munt met vierkant gat, 12 halve maan met ster, 13 hamer van Thor) in coördinaten waar het embleem
// binnen een cirkel met straal 1 past (x naar rechts, z omhoog): 0 = niet, 1 = erop, 2 = erop en aan de rand
function emb2(em, x, z) {
  const d = Math.hypot(x, z);
  if (em === 11) {
    const a = Math.max(Math.abs(x), Math.abs(z));
    if (d > 0.95 || a < 0.3) return 0;
    return d > 0.86 || a < 0.38 || Math.abs(d - 0.62) < 0.035 ? 2 : 1;
  }
  if (em === 12) {
    const sx = x - 0.5; const r = Math.hypot(sx, z) / 0.3; const th = Math.atan2(z, sx) - Math.PI / 2;
    if (r < 0.42 + 0.58 * Math.pow(Math.abs(Math.cos((th * 5) / 2)), 6)) return 1; // ster met 5 punten
    const o = Math.hypot(x + 0.18, z);
    if (o < 0.78 && Math.hypot(x, z) > 0.6) return o > 0.72 ? 2 : 1; // halve maan, open naar rechts
    return 0;
  }
  if (em === 13) {
    const a = Math.abs(x);
    if (Math.abs(Math.hypot(x, z - 0.68) - 0.12) < 0.05) return 1; // oogje
    if (a < 0.12 && z > -0.3 && z < 0.57) return a > 0.09 ? 2 : 1; // korte steel
    if (z <= -0.24 && z > -0.86) { // brede kop met uitstaande hoeken en een holle onderkant
      const t = (-0.24 - z) / 0.62; const w = 0.4 + 0.26 * t * t; const zb = -0.86 + 0.14 * (1 - Math.min(1, (a / 0.66) ** 2));
      if (a < w && z > zb) return a > w - 0.06 || z < zb + 0.06 ? 2 : 1;
    }
    return 0;
  }
  return 0;
}
const alb = [0, 0, 0];
const MAT = {
  stone(m, p, n, u, v) {
    const base = m.c || [0.74, 0.7, 0.63];
    const rowH = m.row || 0.075; const row = Math.floor(v / rowH); let fv = v / rowH - row;
    const bw = (m.bw || 0.14) * (0.8 + 0.4 * hash(row, 3, 9));
    const uu = u / bw + hash(row, 7, 1) * 3; let col = Math.floor(uu); let fu = uu - col;
    let bh = rowH; let bl = bw;
    // onregelmatig metselwerk: hier en daar twee dunne lagen of twee korte stenen in plaats van één blok
    const cut = hash(col, row, 40);
    if (cut < 0.24) { const q = fv < 0.5 ? 0 : 1; fv = fv * 2 - q; bh *= 0.5; col = col * 2 + 1000 + q; } else if (cut < 0.5) { const w = 0.36 + hash(col, row, 41) * 0.28; if (fu < w) { bl *= w; fu /= w; col = col * 2 + 3000; } else { bl *= 1 - w; fu = (fu - w) / (1 - w); col = col * 2 + 3001; } }
    const eu = Math.min(fu, 1 - fu) * bl; const ev = Math.min(fv, 1 - fv) * bh;
    // ronde hoeken
    const cr = 0.011; const du = cr - eu; const dv = cr - ev; const round = du > 0 && dv > 0 && du * du + dv * dv > (cr - 0.003) * (cr - 0.003);
    const mort = 0.0045;
    // vuil en vocht onderaan de muur, en hier en daar een regenstreep
    const wz = Math.abs(n[2]) < 0.25 ? 0.84 + 0.16 * sstep(0, 0.3, p[2] - (m.z0 || 0)) : 1;
    const streak = Math.abs(n[2]) < 0.25 ? 1 - 0.12 * sstep(0.6, 0.85, vnoise(u * 22, v * 1.6, 7)) : 1;
    if (round || eu < mort || ev < mort) { // voeg: wat dieper en donkerder, korrelig
      const k = (0.55 + 0.12 * hash(Math.floor(u * 400), Math.floor(v * 400), 6)) * wz;
      alb[0] = base[0] * k; alb[1] = base[1] * k * 0.98; alb[2] = base[2] * k * 0.94; return 1;
    }
    // afgeschuinde rand van het blok (reliëf), en elk blok een tikje anders gekanteld
    const B = 0.012; const S = 0.6;
    if (eu - mort < B && eu <= ev) bmp[0] = (fu < 0.5 ? 1 : -1) * S * (1 - (eu - mort) / B);
    else if (ev - mort < B) bmp[1] = (fv < 0.5 ? 1 : -1) * S * (1 - (ev - mort) / B);
    bmp[0] += (hash(col, row, 31) - 0.5) * 0.14; bmp[1] += (hash(col, row, 32) - 0.5) * 0.14;
    let k = 0.82 + 0.3 * hash(col, row, 5);
    k *= 0.9 + 0.2 * fbm(u * 30, v * 30, 3, 2);
    k *= 0.94 + 0.12 * vnoise(u * 160, v * 160, 33); // fijne korrel
    k *= wz * streak;
    const t = hash(col, row, 8);
    k *= 0.95;
    // warme en koele stenen door elkaar
    alb[0] = base[0] * k * (0.94 + t * 0.12); alb[1] = base[1] * k * (0.985 + t * 0.03); alb[2] = base[2] * k * (1.08 - t * 0.17);
    if (p[2] < 0.14) { const mo = sstep(0.5, 0.62, fbm(u * 10, v * 10, 4)) * (1 - p[2] / 0.14); alb[0] *= 1 - 0.25 * mo; alb[1] *= 1 - 0.08 * mo; alb[2] *= 1 - 0.35 * mo; } // mos onderaan
    return 1;
  },
  plaster(m, p, n, u, v) {
    const base = m.c || [0.92, 0.86, 0.72];
    let k = 0.9 + 0.14 * fbm(u * 7, v * 7, 11, 3) + (hash(Math.floor(u * 300), Math.floor(v * 300), 2) - 0.5) * 0.05;
    k *= 0.8 + 0.2 * sstep(0, 0.22, p[2] - (m.z0 || 0)); // vuil onderaan
    if (Math.abs(n[2]) < 0.3) k *= 1 - 0.07 * sstep(0.62, 0.85, vnoise(u * 18, v * 1.4, 12)); // regenstrepen
    { // handgesmeerd: kleine oneffenheden in het pleister
      const F = 70; const h0 = vnoise(u * F, v * F, 13); const e = 0.004;
      bmp[0] = (vnoise((u + e) * F, v * F, 13) - h0) / e * 0.0008; bmp[1] = (vnoise(u * F, (v + e) * F, 13) - h0) / e * 0.0008;
    }
    alb[0] = base[0] * k; alb[1] = base[1] * k; alb[2] = base[2] * k;
    if (m.grid && Math.abs(n[2]) < 0.3) { // houten roosters (shoji)
      const fu = ((u % 0.055) + 0.055) % 0.055; const zl = p[2] - (m.z0 || 0);
      if (fu < 0.008 || zl % 0.07 < 0.008) { alb[0] = 0.2; alb[1] = 0.14; alb[2] = 0.1; return 0.9; }
    }
    if (m.timber && Math.abs(n[2]) < 0.3) {
      const W = m.tw || 0.03;
      const sp = m.ts || 0.21;
      const fu = ((u % sp) + sp) % sp;
      const zl = p[2] - (m.z0 || 0); const zh = (m.z1 || 1) - (m.z0 || 0);
      let beam = fu < W || zl < W || zh - zl < W * 1.2 || Math.abs(zl - zh * 0.5) < W * 0.5;
      // schuine schoren in de vakken
      const pu = Math.floor(u / sp); const lu = fu / sp;
      if (!beam && hash(pu, 2, 77) < 0.5 && zl < zh * 0.5) { const diag = Math.abs(lu - zl / (zh * 0.5)); beam = diag * sp < W * 0.7; }
      if (beam) {
        const g = 0.85 + 0.3 * vnoise(u * 60, v * 9, 4);
        alb[0] = 0.27 * g; alb[1] = 0.17 * g; alb[2] = 0.09 * g;
        return 0.9;
      }
    }
    return 1;
  },
  wood(m, p, n, u, v) { // staande planken
    const base = m.c || [0.55, 0.37, 0.2];
    const bw = m.bw || 0.045; const b = Math.floor(u / bw); const fu = u / bw - b;
    let k = 0.85 + 0.3 * hash(b, 1, 21);
    k *= 0.85 + 0.3 * vnoise(u * 40, v * 6 + b * 3, 5);
    k *= 0.9 + 0.14 * Math.sin(u * 900 + vnoise(u * 30, v * 9 + b * 5, 25) * 9); // nerf
    if (fu < 0.09 || fu > 0.95) { k *= 0.45; bmp[0] = fu < 0.5 ? 0.7 : -0.7; }
    else bmp[0] = (hash(b, 2, 26) - 0.5) * 0.18;
    alb[0] = base[0] * k; alb[1] = base[1] * k; alb[2] = base[2] * k;
    return 1;
  },
  logs(m, p, n, u, v) { // liggende stammen
    const base = m.c || [0.5, 0.33, 0.18];
    const lh = m.lh || 0.06; const r = Math.floor(v / lh); const fv = v / lh - r;
    let k = 0.72 + 0.3 * Math.sin(fv * Math.PI);
    k *= 0.85 + 0.25 * vnoise(u * 12, r * 5, 6);
    k *= 0.92 + 0.12 * vnoise(u * 90, fv * 6 + r * 7, 27); // schors
    bmp[1] = Math.cos(fv * Math.PI) * 1.1;
    alb[0] = base[0] * k; alb[1] = base[1] * k; alb[2] = base[2] * k;
    return 1;
  },
  tiles(m, p, n, u, v) { // dakpannen
    const base = m.c || [0.66, 0.3, 0.18];
    const rh = m.rh || 0.045; const r = Math.floor(v / rh); const fv = v / rh - r;
    const tw = m.tw || 0.042; const uu = u / tw + (r % 2) * 0.5; const c = Math.floor(uu); const fu = uu - c;
    let k = 0.8 + 0.24 * Math.sin(fu * Math.PI); // bolle pan
    bmp[0] = Math.cos(fu * Math.PI) * 0.8;
    if (fv < 0.22) { k *= 0.72 + fv * 1.27; bmp[1] = -0.3 * (1 - fv / 0.22); } // overlap: schaduw van de rij erboven
    k *= 0.9 + 0.2 * hash(c, r, 13);
    k *= 0.94 + 0.1 * vnoise(u * 120, v * 120, 34);
    const hue = hash(c, r, 35) - 0.5; // gebakken klei: elke pan een tikje anders
    const lm = (base[0] * 0.3 + base[1] * 0.59 + base[2] * 0.11) * 0.16; // iets minder fel: verweerde klei
    alb[0] = (base[0] * 0.82 + lm) * k * (1 + hue * 0.14); alb[1] = (base[1] * 0.84 + lm) * k * (1 - hue * 0.06); alb[2] = (base[2] * 0.84 + lm) * k;
    // verweerd: hier en daar wat korstmos (grijsgroen), meer in de holtes tussen de pannen
    const mo = m.nomoss ? 0 : sstep(0.64, 0.78, fbm(u * 7 + vnoise(v * 5, u * 5, 15) * 0.6, v * 7, 14, 4) + (1 - Math.sin(fu * Math.PI)) * 0.08) * 0.4; // nomoss: nieuwe, propere pannen
    if (mo > 0.01) {
      const g = 0.8 + 0.4 * vnoise(u * 70, v * 70, 36);
      alb[0] += (0.36 * g * k - alb[0]) * mo; alb[1] += (0.37 * g * k - alb[1]) * mo; alb[2] += (0.22 * g * k - alb[2]) * mo;
    }
    return 4;
  },
  slate(m, p, n, u, v) {
    const base = m.c || [0.36, 0.39, 0.45];
    const rh = m.rh || 0.04; const r = Math.floor(v / rh); const fv = v / rh - r;
    const tw = 0.05; const uu = u / tw + (r % 2) * 0.5; const c = Math.floor(uu); const fu = uu - c;
    let k = 0.85 + 0.25 * hash(c, r, 15);
    if (fv < 0.2) { k *= 0.6 + fv * 2; bmp[1] = -0.45; }
    if (fu < 0.06) k *= 0.7;
    bmp[0] += (hash(c, r, 37) - 0.5) * 0.22; bmp[1] += (hash(c, r, 38) - 0.5) * 0.18;
    k *= 0.93 + 0.12 * vnoise(u * 140, v * 140, 39);
    const hue = hash(c, r, 42) - 0.5; // leien: van blauwgrijs tot bruingrijs, met wat korstmos
    alb[0] = base[0] * k * (1 + hue * 0.18); alb[1] = base[1] * k; alb[2] = base[2] * k * (1 - hue * 0.16);
    const mo = m.nomoss ? 0 : sstep(0.64, 0.8, fbm(u * 8, v * 8 + 4, 43, 3)) * 0.35;
    if (mo > 0.01) { alb[0] += (0.4 * k - alb[0]) * mo; alb[1] += (0.42 * k - alb[1]) * mo; alb[2] += (0.27 * k - alb[2]) * mo; }
    return 4;
  },
  thatch(m, p, n, u, v) { // rieten dak: fijne halmen, dikke lagen met een rafelige onderrand, grijs verweerd en wat mos
    const base = m.c || [0.66, 0.545, 0.335];
    const vv = v + (vnoise(u * 26, 2.5, 16) - 0.5) * 0.022 + (vnoise(u * 90, 7.5, 18) - 0.5) * 0.012;
    const rh = 0.1; const r = Math.floor(vv / rh); const fv = vv / rh - r;
    const halm = vnoise(u * 330, v * 11 + r * 2.3, 16); const bos = vnoise(u * 46, v * 5 + r * 3.7, 19);
    let k = 0.56 + 0.42 * halm + 0.26 * bos;
    bmp[0] = (halm - 0.5) * 1.5 + (bos - 0.5) * 0.5;
    if (fv < 0.16) { k *= 0.62 + fv * 2.3; bmp[1] = -0.35; }
    const w = sstep(0.38, 0.72, fbm(u * 5, v * 5 + 3, 17, 3)); // verweerd
    alb[0] = (base[0] + (0.52 - base[0]) * w * 0.6) * k; alb[1] = (base[1] + (0.47 - base[1]) * w * 0.6) * k; alb[2] = (base[2] + (0.37 - base[2]) * w * 0.6) * k;
    const mo = sstep(0.62, 0.76, fbm(u * 8 + 5, v * 8, 20, 3)) * 0.45;
    if (mo > 0.01) { alb[0] += (0.3 * k - alb[0]) * mo; alb[1] += (0.36 * k - alb[1]) * mo; alb[2] += (0.16 * k - alb[2]) * mo; }
    return 1;
  },
  cloth(m, p, n, u, v) {
    const s = m.c2 && Math.floor((m.zs ? p[2] + 10 : m.vert ? v : u) / (m.sw || 0.06)) % 2; // zs: strepen op de hoogte (rechte banden op een bol)
    const base = s ? m.c2 : m.c || [0.7, 0.2, 0.15];
    const k = (0.9 + 0.15 * fbm(u * 20, v * 20, 18)) * (0.95 + 0.08 * vnoise(u * 260, v * 260, 40)); // weefsel
    bmp[0] = Math.sin(u * 70 + vnoise(u * 6, v * 6, 41) * 5) * 0.22; // plooien
    alb[0] = base[0] * k; alb[1] = base[1] * k; alb[2] = base[2] * k;
    return 1;
  },
  // vaandel: geweven stof met plooien, een gouden boord (met franje onderaan), een donker biesje en een embleem in het midden
  // (m.emb: 1 kruis, 2 zon met stralen, 3 ster met 8 stralen, 4 ring met schijf (mon), 5 ster in een ring, 6 zon in een
  // ring; 11 munt, 12 halve maan met ster, 13 hamer van Thor (emb2); 0 = enkel boord). m.pt = hoe diep de punt onderaan is (deel van de hoogte; de vorm zelf maakt bannerShape).
  banner(m, p, n, u, v, prim) {
    const bb = prim.bb;
    const c = m.c || [0.6, 0.16, 0.13]; const t = m.c2 || [0.88, 0.7, 0.26];
    const ay = Math.abs(n[1]) >= Math.abs(n[0]); // vlak loodrecht op y: de breedte loopt langs x
    if (Math.abs(n[2]) > 0.5 || (ay ? Math.abs(n[1]) : Math.abs(n[0])) < 0.5) { alb[0] = t[0] * 0.8; alb[1] = t[1] * 0.8; alb[2] = t[2] * 0.8; return 1; }
    const W = ay ? bb[3] - bb[0] : bb[4] - bb[1]; const H = bb[5] - bb[2];
    let fu = ay ? (p[0] - bb[0]) / W : (p[1] - bb[1]) / W;
    if (!ay) fu = 1 - fu; // op de rechtervoorkant loopt y naar links op het scherm
    const fz = (p[2] - bb[2]) / H;
    const folds = m.folds || Math.max(2, Math.round(W / 0.045));
    const fa = fu * Math.PI * 2 * folds;
    // plooien: licht en donker in verticale banen, en de normaal kantelt mee (niet op een geschilderd schild: m.flat)
    let k;
    if (m.flat) k = 0.92 + 0.1 * fbm(u * 40, v * 40, 18, 2) + 0.06 * fz;
    else {
      bmp[0] = Math.cos(fa) * 0.6;
      k = (0.9 + 0.12 * fbm(u * 26, v * 26, 18, 2)) * (0.96 + 0.07 * vnoise(u * 320, v * 320, 40)) * (0.9 + 0.1 * Math.sin(fa));
    }
    // boord: afstand tot de rand (in tegels)
    const ptf = m.pt || 0;
    const side = Math.min(fu, 1 - fu) * W;
    const top = (1 - fz) * H;
    const bot = (fz - ptf * Math.abs(2 * fu - 1)) * H; // onderrand (met de punt)
    let e = Math.min(side, top, bot);
    if (m.flat && prim.t === 0) { // schild (convexe veelhoek): de afstand tot de dichtste rand, welke vorm het ook heeft
      e = 1e9; const P = prim.P;
      for (let i = 0; i < P.length; i += 4) {
        if (Math.abs(P[i] * n[0] + P[i + 1] * n[1] + P[i + 2] * n[2]) > 0.5) continue; // voor- of achterkant
        e = Math.min(e, P[i + 3] - (P[i] * p[0] + P[i + 1] * p[1] + P[i + 2] * p[2]));
      }
    }
    const B = Math.max(0.008, Math.min(W, H) * 0.075);
    let col = c; let kind = 1;
    if (e < B && m.flat) { col = t; kind = m.rm ? 3 : 2; k = 0.8 + 0.3 * (e / B); } // rand van het schild
    else if (e < B) {
      col = t; kind = 4; k *= 0.95 + 0.1 * Math.sin((fu * W + fz * H) * 900); // geborduurd
      if (bot < B && bot <= side) { const tk = Math.floor((fu * W) / (B * 0.7)) % 2; k *= tk ? 1.05 : 0.72; bmp[1] = tk ? 0.4 : -0.4; } // franje
    } else if (e < B * 1.45 && !m.flat) { col = [c[0] * 0.45, c[1] * 0.45, c[2] * 0.45]; } // donker biesje binnen de boord
    else if (m.emb) {
      // embleem in het midden, iets boven de helft
      const R = Math.min(W * 0.32, H * 0.26);
      const dx = (fu - 0.5) * W; const dz = fz * H - (bb[5] - bb[2]) * (m.ec || (ptf ? 0.6 : 0.55));
      const d = Math.hypot(dx, dz) / R; const th = Math.atan2(dz, dx);
      let on = false; let edge = false;
      const em = m.emb;
      if (em === 1) { // kruis met verbrede armen
        const ax = Math.abs(dx) / R; const az = Math.abs(dz) / R; const w = 0.16 + 0.14 * Math.max(ax, az);
        on = (ax < w && az < 1) || (az < w && ax < 1); edge = on && ((ax < w && az > 0.9) || (az < w && ax > 0.9) || Math.abs(Math.min(ax, az) - w) < 0.06);
      } else if (em === 2 || em === 6) { // zon: schijf met stralen
        const ray = 0.62 + 0.38 * Math.pow(Math.abs(Math.cos(th * 6)), 3);
        on = d < 0.45 || (d < ray && d > 0.52);
        edge = Math.abs(d - 0.45) < 0.06;
        if (em === 6 && Math.abs(d - 1.12) < 0.09) on = true;
      } else if (em === 3 || em === 5) { // ster met 8 (of 16) stralen
        const n8 = em === 3 ? 8 : 16;
        const ray = 0.3 + 0.7 * Math.pow(Math.abs(Math.cos((th * n8) / 2)), 5);
        on = d < ray * (em === 5 ? 0.85 : 1);
        if (em === 5 && Math.abs(d - 1.05) < 0.08) on = true;
        edge = on && d > ray * 0.9;
      } else if (em === 4) { // mon: ring met een schijf
        on = Math.abs(d - 0.9) < 0.13 || d < 0.45;
        edge = Math.abs(d - 0.45) < 0.05;
      } else if (em >= 11) { const r = emb2(em, dx / R, dz / R); on = r > 0; edge = r === 2; }
      if (on) { col = m.c3 || t; kind = m.flat ? 2 : 4; k *= edge ? 0.75 : 1.02; bmp[0] *= 0.4; }
      else if (d < 1.2 && em !== 1) k *= 0.97;
    }
    alb[0] = col[0] * k; alb[1] = col[1] * k; alb[2] = col[2] * k;
    return kind;
  },
  // rond schild (een schijf: hcyl), alles uit de bb van de vorm (dus ook na draaien of schalen): de zijkant en een rand in
  // m.c2 (m.rm = metaal), het vlak in m.c (m.face = 'metal' voor brons), een embleem (m.emb zoals bij 'banner', 7 = lambda)
  // in m.c3, licht geschilderd (glans) met wat slijtage
  shield(m, p, n, u, v, prim) {
    const bb = prim.bb;
    const ax = bb[3] - bb[0] < bb[4] - bb[1] ? 0 : 1; // de as van de schijf: de dunne kant
    const rim = m.c2 || [0.45, 0.32, 0.2];
    if (Math.abs(n[ax]) < 0.5) { alb[0] = rim[0] * 0.85; alb[1] = rim[1] * 0.85; alb[2] = rim[2] * 0.85; return m.rm ? 3 : 1; }
    const R = (bb[5] - bb[2]) / 2;
    const o = ax === 0 ? 1 : 0;
    let dx = (p[o] - (bb[o] + bb[o + 3]) / 2) / R; const dz = (p[2] - (bb[2] + bb[5]) / 2) / R;
    if ((ax === 0) !== (n[ax] < 0)) dx = -dx; // het embleem niet gespiegeld, van welke kant je ook kijkt
    const d = Math.hypot(dx, dz); const th = Math.atan2(dz, dx);
    let col = m.c || [0.7, 0.2, 0.15]; let kind = m.face === 'metal' ? 3 : 2;
    if (m.pie && Math.floor((th / (Math.PI * 2) + 1) * m.pie) % 2) col = m.c3 || [0.9, 0.86, 0.74]; // vakken in twee kleuren (Vikingschild)
    if (m.pie && d < 0.26) { alb[0] = alb[1] = alb[2] = 0.5 + 0.2 * (0.26 - d) * 4; bmp[0] = dx * 2.4; bmp[1] = dz * 2.4; return 3; } // ijzeren knop
    let k = 0.9 + 0.12 * fbm(u * 50, v * 50, 47, 2) - 0.06 * d;
    if (d > 0.86) { col = rim; kind = m.rm ? 3 : 1; k = 0.85 + 0.3 * (1 - d) * 5; bmp[0] = dx * 0.4; bmp[1] = dz * 0.4; }
    else if (m.emb) {
      const em = m.emb; let on = false;
      if (em === 1) { const a = Math.abs(dx); const b = Math.abs(dz); on = (a < 0.13 && b < 0.8) || (b < 0.13 && a < 0.8); }
      else if (em === 2 || em === 6) { on = d < 0.24 || (d < 0.3 + 0.3 * Math.pow(Math.abs(Math.cos(th * 6)), 3) && d > 0.28); if (em === 6 && Math.abs(d - 0.7) < 0.05) on = true; }
      else if (em === 3 || em === 5) { const n8 = em === 3 ? 8 : 16; on = d < (0.18 + 0.45 * Math.pow(Math.abs(Math.cos((th * n8) / 2)), 5)) * (em === 5 ? 0.85 : 1); if (em === 5 && Math.abs(d - 0.68) < 0.05) on = true; }
      else if (em === 4) on = Math.abs(d - 0.52) < 0.08 || d < 0.24;
      else if (em === 7) { const lx = dx; const lz = dz + 0.05; on = lz < 0.55 && lz > -0.6 && Math.abs(Math.abs(lx) - (0.55 - lz) * 0.5) < 0.09; } // lambda
      else if (em === 8) on = Math.abs(d - 0.62) < 0.07 || Math.abs(d - 0.36) < 0.06; // ringen
      else if (em >= 11) on = emb2(em, dx / 0.78, dz / 0.78) > 0; // munt, halve maan, hamer
      if (on) { col = m.c3 || [0.93, 0.78, 0.36]; kind = m.c3 ? 2 : 3; }
    }
    alb[0] = col[0] * k; alb[1] = col[1] * k; alb[2] = col[2] * k;
    return kind;
  },
  rock(m, p, n, u, v) {
    const base = m.c || [0.55, 0.53, 0.5];
    // ruw oppervlak: de normaal kantelen volgens ruis (facetten en barsten)
    const f = 7; const e = 0.02;
    const h0 = fbm(p[0] * f + p[2] * 3, p[1] * f - p[2] * 3, 19, 3);
    const hx = fbm((p[0] + e) * f + p[2] * 3, p[1] * f - p[2] * 3, 19, 3);
    const hy = fbm(p[0] * f + p[2] * 3, (p[1] + e) * f - p[2] * 3, 19, 3);
    n[0] -= (hx - h0) * 22; n[1] -= (hy - h0) * 22;
    const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
    let k = 0.72 + 0.4 * h0;
    if (vnoise(p[0] * 25 + p[2] * 9, p[1] * 25, 20) > 0.82) k *= 0.62;
    alb[0] = base[0] * k; alb[1] = base[1] * k; alb[2] = base[2] * k;
    return 1;
  },
  dirt(m, p, n, u, v) {
    const base = m.c || [0.5, 0.41, 0.28];
    let k = 0.82 + 0.3 * fbm(p[0] * 14, p[1] * 14, 21, 3);
    const ci = Math.floor(p[0] * 90); const cj = Math.floor(p[1] * 90);
    if (hash(ci, cj, 22) > 0.96) { k *= 1.3; bmp[0] = (p[0] * 90 - ci - 0.5) * 1.2; bmp[1] = (p[1] * 90 - cj - 0.5) * 1.2; }
    alb[0] = base[0] * k; alb[1] = base[1] * k; alb[2] = base[2] * k;
    return 1;
  },
  plain(m) { const c = m.c || [0.6, 0.6, 0.6]; alb[0] = c[0]; alb[1] = c[1]; alb[2] = c[2]; return m.shiny ? 3 : 1; },
  // maliënkolder: rijen kleine ringetjes (verspringend), glanzend
  mail(m, p, n, u, v) {
    const c = m.c || [0.62, 0.65, 0.7];
    const f = 130; const rv = v * f * 1.25; const row = Math.floor(rv); const ru = u * f + (row % 2) * 0.5;
    const du = ru - Math.floor(ru) - 0.5; const dv = rv - row - 0.5;
    const d = Math.sqrt(du * du + dv * dv);
    const ring = 1 - Math.min(1, Math.abs(d - 0.32) * 5);
    const k = 0.5 + 0.6 * ring;
    if (d > 0.05) { bmp[0] = (du / d) * (d < 0.32 ? 1 : -1) * 0.5 * ring; bmp[1] = (dv / d) * (d < 0.32 ? 1 : -1) * 0.5 * ring; }
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 3;
  },
  // schubbenpantser: rijen schubben met een ronde onderrand, verspringend; m.c = brons of ijzer
  scale(m, p, n, u, v) {
    const c = m.c || [0.72, 0.55, 0.28];
    const rv = v * 95; const row = Math.floor(rv); const fv = rv - row;
    const ru = u * 75 + (row % 2) * 0.5; const fu = ru - Math.floor(ru);
    const e = Math.hypot((fu - 0.5) * 2, fv * 1.5); // 0 = onderaan in het midden, 1 = de ronde rand
    let k = 0.62 + 0.5 * Math.max(0, 1 - e) + 0.18 * fv;
    if (e > 0.86 && e < 1.08) k *= 0.55; // donkere rand onder de schub erboven
    bmp[0] = (fu - 0.5) * 0.7; bmp[1] = (0.5 - fv) * 0.5;
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 3;
  },
  // lamellenpantser (samoerai): gelakte stroken, dichtgeregen met gekleurd koord (m.c2)
  lamellar(m, p, n, u, v) {
    const c = m.c || [0.16, 0.15, 0.17]; const l = m.c2 || [0.75, 0.16, 0.14];
    const rv = v * 70; const fv = rv - Math.floor(rv);
    const cu = u * 55; const fu = cu - Math.floor(cu);
    let col = c; let k = 0.95 + 0.12 * fv;
    if (fv < 0.2) { k = 0.55; bmp[1] = 0.5; } // naad tussen de stroken
    else if (fu < 0.28 && Math.floor(cu) % 2 === 0) { col = l; k = 0.8 + 0.3 * Math.sin(fv * 14) ** 2; } // koord
    alb[0] = col[0] * k; alb[1] = col[1] * k; alb[2] = col[2] * k;
    return col === c ? 2 : 1;
  },
  // paardenkleed: banen in de teamkleur en een lichtere tint (m.c2), gouden stipjes en een gouden zoom onderaan (zmin)
  caparison(m, p, n, u, v, prim) {
    const c = m.c || [0.7, 0.2, 0.15]; const c2 = m.c2 || [0.9, 0.8, 0.6];
    const bu = u / 0.042; const b = Math.floor(bu); const fu = bu - b;
    let col = b % 2 ? c2 : c; let k = 0.92 + 0.1 * vnoise(u * 200, p[2] * 200, 46);
    bmp[0] = Math.sin(fu * Math.PI * 2) * 0.25; // plooien
    const zz = p[2] - (prim && prim.t === 8 ? prim.z0 : prim && prim.zmin > -1e8 ? prim.zmin : -9); // onderkant (frustum, of rcone met zmin)
    if (zz < 0.011) { col = [0.92, 0.72, 0.28]; k *= zz < 0.003 ? 0.7 : 1; } // gouden zoom
    else if (!(b % 2)) { const dv = ((p[2] * 34) % 1 + 1) % 1; if (Math.hypot(fu - 0.5, (dv - 0.5) * 0.9) < 0.17) col = [0.95, 0.76, 0.3]; }
    if (fu < 0.05 || fu > 0.95) k *= 0.8;
    alb[0] = col[0] * k; alb[1] = col[1] * k; alb[2] = col[2] * k;
    return col === c || col === c2 ? 4 : 3;
  },
  // vlechtwerk (rieten schild): over en onder, met donkere kieren
  wicker(m, p, n, u, v) {
    const c = m.c || [0.72, 0.58, 0.32];
    const a = u * 110; const b = v * 110; const iu = Math.floor(a); const iv = Math.floor(b);
    const fu = a - iu; const fv = b - iv;
    const over = (iu + iv) % 2 === 0;
    let k = over ? 0.85 + 0.3 * Math.sin(fu * Math.PI) : 0.75 + 0.3 * Math.sin(fv * Math.PI);
    if ((over ? fv : fu) < 0.12) k *= 0.55;
    bmp[0] = over ? (fu - 0.5) * 0.6 : 0; bmp[1] = over ? 0 : (fv - 0.5) * 0.6;
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 1;
  },
  // bladeren: kleine vlekjes licht en donker (struiken, fruitbomen)
  leaf(m, p, n, u, v) {
    const c = m.c || [0.3, 0.45, 0.2];
    // blaadjes: kleine schubben met elk een eigen helling en tint, donkerder ertussen
    const x = p[0] * 120 + p[2] * 46; const y = p[1] * 120 - p[2] * 58;
    const ci = Math.floor(x); const cj = Math.floor(y); const fx = x - ci - 0.5; const fy = y - cj - 0.5;
    const h = hash(ci, cj, 67); const h2 = hash(ci, cj, 68);
    bmp[0] = (h - 0.5) * 1.3 + fx * 0.7; bmp[1] = (h2 - 0.5) * 1.3 + fy * 0.7;
    const edge = fx * fx + fy * fy > 0.2 ? 0.8 : 1.04;
    const k = (0.72 + 0.4 * vnoise(p[0] * 42, p[1] * 42 + p[2] * 34, 62)) * edge * (0.86 + 0.28 * hash(ci, cj, 69));
    const y2 = hash(ci, cj, 70) - 0.5; // jong en oud blad
    alb[0] = c[0] * k * (1 + y2 * 0.24); alb[1] = c[1] * k * (1 + y2 * 0.08); alb[2] = c[2] * k * (1 - y2 * 0.2);
    return 1;
  },
  // gewas: rechtopstaande halmen, onderaan donker en bovenaan de lichte aren (c = voet, c2 = top; z0, h = plaats en hoogte)
  crop(m, p) {
    const a = m.c; const b = m.c2 || m.c; const x = p[0] * 210 + p[1] * 90; const y = p[1] * 210 - p[0] * 60;
    const h1 = hash(Math.floor(x), Math.floor(y), 74); const h2 = hash(Math.floor(x), Math.floor(p[2] * 120 + h1 * 9), 75);
    const t = clamp01((p[2] - (m.z0 || 0)) / ((m.h || 0.08) * 0.95) + (h1 - 0.5) * 0.4);
    bmp[0] = (h1 - 0.5) * 1.8; bmp[1] = (h2 - 0.5) * 0.8;
    const k = 0.72 + 0.34 * h1 + 0.2 * h2; const q = t * t * (3 - 2 * t);
    alb[0] = (a[0] + (b[0] - a[0]) * q) * k; alb[1] = (a[1] + (b[1] - a[1]) * q) * k; alb[2] = (a[2] + (b[2] - a[2]) * q) * k;
    return 1;
  },
  // naalden: fijne strepen langs de tak
  needle(m, p) {
    const c = m.c || [0.16, 0.32, 0.22];
    const a = p[0] * 150 + p[2] * 60; const b = p[1] * 150 - p[2] * 60;
    const h = hash(Math.floor(a), Math.floor(b), 71);
    bmp[0] = (h - 0.5) * 1.6; bmp[1] = (hash(Math.floor(a), Math.floor(b), 72) - 0.5) * 1.6;
    const k = 0.62 + 0.42 * vnoise(p[0] * 90, p[1] * 90 + p[2] * 60, 73) + 0.24 * h;
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 1;
  },
  // boomstam: schors met groeven in de lengte, op de zaagkant licht hout met jaarringen (prim = liggende/staande cilinder)
  bark(m, p, n, u, v, prim) {
    const c = m.c || [0.36, 0.24, 0.14];
    let axial = 0; let rr = 0;
    if (prim && prim.t === 4) { axial = prim.ax === 'x' ? Math.abs(n[0]) : Math.abs(n[1]); const a = prim.ax === 'x' ? p[1] - prim.c1 : p[0] - prim.c1; const b = p[2] - prim.cz; rr = Math.sqrt(a * a + b * b) / prim.r; }
    else if (prim && prim.t === 1) { axial = Math.abs(n[2]); const a = p[0] - prim.cx; const b = p[1] - prim.cy; rr = Math.sqrt(a * a + b * b) / prim.r; }
    if (axial > 0.9) { // zaagkant
      const ring = 0.5 + 0.5 * Math.sin(rr * 26 + vnoise(p[0] * 30, p[1] * 30 + p[2] * 30, 63) * 2);
      const edge = rr > 0.86 ? 0.55 : 1;
      const k = (0.85 + 0.12 * ring) * edge;
      alb[0] = 0.84 * k; alb[1] = 0.66 * k; alb[2] = 0.42 * k;
      return 1;
    }
    let along = p[2]; let ang;
    if (prim && prim.t === 4) { along = prim.ax === 'x' ? p[0] : p[1]; ang = Math.atan2(p[2] - prim.cz, prim.ax === 'x' ? p[1] - prim.c1 : p[0] - prim.c1); }
    else if (prim && prim.t === 5) ang = Math.atan2(p[1] - prim.a[1], p[0] - prim.a[0]);
    else ang = Math.atan2(p[1] - (prim && prim.cy !== undefined ? prim.cy : 0), p[0] - (prim && prim.cx !== undefined ? prim.cx : 0));
    const k = 0.7 + 0.3 * vnoise(ang * 9, along * 14, 64) + 0.12 * vnoise(ang * 30, along * 60, 65);
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 1;
  },
  // water: donkerblauw met een lichte rimpeling, glanzend
  water(m, p) {
    const c = m.c || [0.13, 0.28, 0.38];
    const k = 0.85 + 0.3 * vnoise(p[0] * 50 + p[1] * 20, p[1] * 50, 66);
    bmp[0] = Math.sin(p[0] * 160 + vnoise(p[0] * 20, p[1] * 20, 70) * 6) * 0.12; bmp[1] = Math.sin(p[1] * 140 + p[0] * 30) * 0.1;
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 2;
  },
  // vacht (kameel, paard): zachte vlekken, fijne haren die naar onder lopen en een satijnen glans
  fur(m, p, n, u, v) {
    const c = m.c || [0.62, 0.48, 0.32];
    const h = vnoise(u * 220, v * 40, 71);
    const k = (0.93 + 0.1 * fbm(p[0] * 9 + p[1] * 5, p[2] * 9, 72)) * (0.975 + 0.045 * h);
    bmp[0] = (h - 0.5) * 0.05;
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 4;
  },
  // vacht met een tekening (wild in je gebied, beastmodels.js): lichte buik (c2), haren, en per dier vlekken of strepen (cd).
  // De tekening ligt op het vel: langs het lijf (x) en rond de as van het lijf (hoek rond hoogte z0).
  pelt(m, p, n, u, v) {
    const c = m.c; const c2 = m.c2; const cd = m.cd; const cs = m.cell || 0.034;
    const h = vnoise(u * 220, v * 40, 71);
    const k = (0.92 + 0.12 * fbm(p[0] * 9 + p[1] * 5, p[2] * 9, 72)) * (0.965 + 0.06 * h);
    let b = Math.max(0, Math.min(1, (-n[2] - 0.05) * 1.6)); // buik
    let q = 0; // hoeveel van de tekening
    if (m.pat) {
      const arc = Math.atan2(p[1], p[2] - m.z0) * 0.075;
      if (m.pat === 'stripe') {
        const a = m.vert ? p[2] : p[0]; const w = m.vert ? p[0] * 6 : arc * 7;
        const wob = vnoise(a * 22 + 5, w * 2.2, 91) * 2.4 + vnoise(a * 60, w * 7, 92) * 0.9;
        const s = Math.sin((a / cs) * Math.PI * (m.vert ? 1.35 : 1.15) + wob + Math.abs(w) * 0.6);
        q = Math.max(0, Math.min(1, (s - 0.42) * 6)) * (vnoise(a * 30, w * 5, 93) > 0.2 ? 1 : 0);
      } else {
        const gx = p[0] / cs; const gy = (m.pat === 'dots' ? p[2] * 1.05 + p[1] * 0.4 : arc) / cs;
        const row = Math.floor(gy); const cx = Math.floor(gx + (row & 1) * 0.5);
        const j1 = vnoise(cx * 7.3 + 0.5, row * 5.1 + 0.5, 94) - 0.5; const j2 = vnoise(cx * 3.7 + 0.5, row * 9.7 + 0.5, 95) - 0.5;
        const dx = gx + (row & 1) * 0.5 - cx - 0.5 - j1 * 0.35; const dy = gy - row - 0.5 - j2 * 0.35;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (m.pat === 'rosette') { // ring met een gat en een donkerder hart
          const g = Math.sin(Math.atan2(dy, dx) * 2 + j1 * 9);
          q = d > 0.17 && d < 0.36 && g > -0.72 ? 1 : d <= 0.17 ? 0.22 : 0;
        } else if (m.pat === 'spots') { q = d < 0.24 ? 0.95 : 0; if (n[2] < -0.1) q = 0; } else q = d < 0.25 ? 0.95 : 0;
      }
      if (m.pat !== 'spots') b *= 1 - q * 0.6;
    }
    bmp[0] = (h - 0.5) * 0.06;
    for (let i = 0; i < 3; i++) { const x = c[i] + (c2[i] - c[i]) * b; alb[i] = (x + (cd[i] - x) * q) * k; }
    return 4;
  },
  // borstelige vacht (beer, kraag van een hert): grove haren in de lengte van het lijf (m.vert: van boven naar onder, voor de poten),
  // donker aan de voet en met lichte, grijze puntjes (m.c2) ertussen, en wat grotere vlekken
  bristle(m, p, n, u, v) {
    const c = m.c || [0.24, 0.19, 0.15]; const c2 = m.c2 || [0.52, 0.45, 0.37];
    const a = m.vert ? p[2] : p[0]; const b = m.vert ? p[0] + p[1] : p[1] * 0.8 + p[2];
    const h = vnoise(a * 60 + b * 6, b * 420, 81); // haren
    const g = vnoise(a * 240 + 3.1, b * 300 + a * 20, 82); // grijze puntjes
    const k = (0.87 + 0.2 * h) * (0.9 + 0.16 * fbm(p[0] * 7 + p[2] * 3, p[1] * 7 - p[2] * 3, 83, 2));
    const t = Math.max(0, Math.min(1, (g - 0.5) * 2.2)) * (0.4 + 0.45 * h);
    bmp[0] = (h - 0.5) * 0.4; bmp[1] = (g - 0.5) * 0.15;
    alb[0] = (c[0] + (c2[0] - c[0]) * t) * k; alb[1] = (c[1] + (c2[1] - c[1]) * t) * k; alb[2] = (c[2] + (c2[2] - c[2]) * t) * k;
    return 1;
  },
  // leer: warme kleur met vlekjes en fijne nerf
  hide(m, p) { // olifantenhuid: grijs, met fijne rimpels rondom (op de hoogte) en vlekkerig
    const c = m.c || [0.52, 0.5, 0.48];
    const wr = Math.sin(p[2] * 420 + vnoise(p[0] * 30, p[1] * 30, 61) * 9);
    let k = 0.86 + 0.14 * fbm(p[0] * 22 + p[1] * 11, p[2] * 22, 62);
    k *= wr > 0.75 ? 0.95 : 1;
    k *= 0.96 + 0.07 * vnoise(p[0] * 110 - p[1] * 60, p[2] * 110, 63);
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 1;
  },
  leather(m, p, n, u, v) {
    const c = m.c || [0.42, 0.27, 0.15];
    const k = 0.8 + 0.25 * fbm(u * 70, v * 70, 52) + 0.06 * vnoise(u * 300, v * 40, 53);
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 4;
  },
  brick(m, p, n, u, v) { // leemstenen: kleine blokjes, warm van kleur
    return MAT.stone({ c: m.c || [0.74, 0.58, 0.4], row: 0.045, bw: 0.09 }, p, n, u, v);
  },
  glaze(m, p, n, u, v) { // geglazuurde tegels (koepels)
    const c = m.c || [0.16, 0.62, 0.62];
    const a = Math.atan2(p[1] - (m.cy || 0), p[0] - (m.cx || 0));
    const rib = Math.abs(Math.sin(a * (m.ribs || 8)));
    let k = 0.85 + 0.2 * vnoise(a * 20, p[2] * 40, 41);
    if (rib > 0.96) k *= 1.25;
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 2;
  },
  gold(m, p, n, u, v) { const c = m.c || [0.95, 0.72, 0.2]; const k = 0.85 + 0.2 * vnoise(u * 40, v * 40, 42); alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k; return 3; },
  hay(m, p, n, u, v) {
    const c = m.c || [0.86, 0.7, 0.32];
    const sn = vnoise(u * 90 + p[2] * 20, v * 30, 43);
    const k = 0.7 + 0.45 * sn * (0.8 + 0.2 * vnoise(p[0] * 30, p[1] * 30, 44));
    bmp[0] = Math.sin(u * 500 + sn * 8) * 0.3;
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k; return 1;
  },
  target(m, p, n) { // schietschijf: ringen (vlak loodrecht op x, of op y als de schijf gedraaid staat)
    const ay = m.ax === 'y';
    const d = Math.hypot(ay ? p[0] - (m.cx || 0) : p[1] - (m.cy || 0), p[2] - (m.cz || 0)) / (m.r || 0.1);
    const ring = Math.floor(d * 5);
    // bw: Japanse schijf (kasumi-mato), zwarte en witte ringen
    const c = m.bw ? (ring >= 5 ? [0.9, 0.88, 0.82] : ring % 2 ? [0.92, 0.91, 0.88] : [0.08, 0.08, 0.09])
      : ring >= 4 ? [0.85, 0.8, 0.65] : ring % 2 ? [0.95, 0.93, 0.85] : [0.78, 0.15, 0.12];
    if (Math.abs(ay ? n[1] : n[0]) < 0.5) { alb[0] = 0.75; alb[1] = 0.6; alb[2] = 0.35; return 1; }
    alb[0] = c[0]; alb[1] = c[1]; alb[2] = c[2]; return 1;
  },
  metal(m, p, n, u, v) { const c = m.c || [0.55, 0.57, 0.6]; const k = 0.85 + 0.2 * vnoise(u * 30, v * 30, 23); alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k; return 3; },
  // kawara: Japanse dakpannen. Rijen ronde dekpannen die langs de helling naar beneden lopen (v = langs de helling),
  // met holle pannen ertussen; de onderste rand van elke pan geeft een fijne naad. Grijs gebakken, zonder mos.
  kawara(m, p, n, u, v) {
    const base = m.c || [0.3, 0.32, 0.36];
    const tw = m.tw || 0.05; const uu = u / tw; const c = Math.floor(uu); const fu = uu - c;
    const rh = m.rh || 0.06; const r = Math.floor(v / rh + hash(c, 3, 51) * 0.3); const fv = v / rh - r;
    let k;
    if (fu < 0.38) { // ronde dekpan (bol), helder op de rug
      const t = fu / 0.38; k = 0.86 + 0.3 * Math.sin(t * Math.PI); bmp[0] = Math.cos(t * Math.PI) * 1.1;
    } else { // holle pan ertussen, in de schaduw van de dekpannen
      const t = (fu - 0.38) / 0.62; k = 0.62 + 0.12 * Math.sin(t * Math.PI); bmp[0] = -Math.cos(t * Math.PI) * 0.35;
    }
    if (fv < 0.12) { k *= 0.75 + fv * 2; bmp[1] = -0.35; }
    k *= 0.92 + 0.14 * hash(c, r, 52);
    k *= 0.95 + 0.08 * vnoise(u * 140, v * 140, 53);
    alb[0] = base[0] * k; alb[1] = base[1] * k; alb[2] = base[2] * k * 1.02;
    return 4;
  },
  // clap: liggende zwarte planken (shitami-ita), elke plank overlapt de onderste: schaduwlijn onder elke rand
  clap(m, p, n, u, v) {
    const base = m.c || [0.13, 0.11, 0.1];
    const bh = m.bh || 0.04; const zl = p[2] - (m.z0 || 0); const r = Math.floor(zl / bh); const fv = zl / bh - r;
    let k = 0.85 + 0.25 * fv; // naar onder toe wat donkerder: de plank kantelt naar buiten
    bmp[1] = 0.5;
    if (fv < 0.12) { k *= 0.5; bmp[1] = -0.8; }
    k *= 0.9 + 0.2 * vnoise(u * 50, r * 3.1, 54);
    k *= 0.93 + 0.1 * Math.sin(u * 700 + vnoise(u * 20, r, 55) * 6); // nerf
    alb[0] = base[0] * k; alb[1] = base[1] * k; alb[2] = base[2] * k;
    return 1;
  },
  // namako: grijze vierkante tegels op hun punt met een opstaand wit voegenraster (schuine lijnen in beide richtingen)
  namako(m, p, n, u, v) {
    const base = m.c || [0.36, 0.37, 0.4];
    const S = m.s || 0.07; const zl = p[2] - (m.z0 || 0);
    const a = (u + zl) / S; const b = (u - zl) / S;
    const da = Math.abs(a - Math.round(a)); const db = Math.abs(b - Math.round(b));
    const d = Math.min(da, db);
    if (d < 0.1) { // witte, bolle kalkvoeg
      const t = d / 0.1; const k = 0.9 + 0.1 * (1 - t);
      alb[0] = 0.9 * k; alb[1] = 0.89 * k; alb[2] = 0.86 * k;
      bmp[0] = (da < db ? (a - Math.round(a)) : (b - Math.round(b))) > 0 ? -0.6 : 0.6;
      return 1;
    }
    const k = (0.85 + 0.2 * hash(Math.floor(a), Math.floor(b), 56)) * (0.94 + 0.1 * vnoise(u * 120, zl * 120, 57));
    alb[0] = base[0] * k; alb[1] = base[1] * k; alb[2] = base[2] * k;
    return 1;
  },
  // bars: raam met staande latjes (Japans renji-mado, ook een houten rooster elders): donker erachter, geen lichtpunt
  bars(m, p, n, u, v, prim) {
    const bb = prim.bb;
    const along = Math.abs(n[1]) > Math.abs(n[0]);
    if (Math.abs(n[2]) > 0.5) { const c = m.frame || [0.22, 0.16, 0.12]; alb[0] = c[0]; alb[1] = c[1]; alb[2] = c[2]; return 1; }
    const fu = along ? (p[0] - bb[0]) / (bb[3] - bb[0]) : (p[1] - bb[1]) / (bb[4] - bb[1]);
    const fz = (p[2] - bb[2]) / (bb[5] - bb[2]);
    const c = m.c || [0.26, 0.19, 0.13];
    if (fu < 0.08 || fu > 0.92 || fz < 0.1 || fz > 0.9) { alb[0] = c[0] * 0.8; alb[1] = c[1] * 0.8; alb[2] = c[2] * 0.8; return 1; }
    const nb = m.n || 6; const t = ((fu - 0.08) / 0.84) * nb; const ft = t - Math.floor(t);
    if (ft < 0.42) { const k = 0.85 + 0.3 * Math.sin((ft / 0.42) * Math.PI); bmp[0] = Math.cos((ft / 0.42) * Math.PI) * 0.9; alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k; return 1; }
    alb[0] = 0.05; alb[1] = 0.05; alb[2] = 0.06; return 1;
  },
  // blossom: bloesemkruin (kers). Ruis maakt trosjes; roze met witte en dieproze stipjes, bobbelig reliëf
  blossom(m, p, n, u, v) {
    const c = m.c || [0.95, 0.72, 0.8];
    const F = m.f || 26; const x = p[0] * F; const y = p[1] * F; const z = p[2] * F;
    const h0 = vnoise(x + z * 0.7, y - z * 0.5, 58); const e = 0.35;
    bmp[0] = (vnoise(x + e + z * 0.7, y - z * 0.5, 58) - h0) * 1.6; bmp[1] = (vnoise(x + z * 0.7, y + e - z * 0.5, 58) - h0) * 1.6;
    let k = 0.72 + 0.4 * h0;
    const sp = hash(Math.floor(p[0] * 220), Math.floor(p[1] * 220), Math.floor(p[2] * 220));
    if (sp > 0.93) { alb[0] = 1; alb[1] = 0.97; alb[2] = 0.96; return 1; } // witte bloempjes
    if (sp < 0.05) k *= 0.8;
    if (h0 < 0.28) k *= 0.78; // diepte tussen de trosjes
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 1;
  },
  // foliage: bladerkruin uit ruis: klompjes met lichte toppen en donkere holtes (dennen, olijf, esdoorn, palm)
  foliage(m, p, n, u, v) {
    const c = m.c || [0.3, 0.45, 0.22];
    const F = m.f || 22; const x = p[0] * F; const y = p[1] * F; const z = p[2] * F;
    const h0 = fbm(x + z * 0.6, y - z * 0.4, 59, 2); const e = 0.3;
    bmp[0] = (fbm(x + e + z * 0.6, y - z * 0.4, 59, 2) - h0) * 2; bmp[1] = (fbm(x + z * 0.6, y + e - z * 0.4, 59, 2) - h0) * 2;
    let k = 0.62 + 0.55 * h0;
    k *= 0.9 + 0.16 * hash(Math.floor(p[0] * 160), Math.floor(p[1] * 160), Math.floor(p[2] * 160));
    if (h0 < 0.3) k *= 0.7;
    const c2 = m.c2; // tweede tint (rood blad, zilveren olijf)
    if (c2) { const w = sstep(0.4, 0.7, vnoise(x * 0.4, y * 0.4, 60)); alb[0] = (c[0] + (c2[0] - c[0]) * w) * k; alb[1] = (c[1] + (c2[1] - c[1]) * w) * k; alb[2] = (c[2] + (c2[2] - c[2]) * w) * k; return 1; }
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 1;
  },
  // ---- Vikingen (vikings3d.js) ----
  // turf: graszoden op een dak: lange pollen langs de helling, droge en mosgroene vlekken, bloemetjes (fl = hoeveel, 0..1)
  turf(m, p, n, u, v) {
    const c = m.c || [0.36, 0.47, 0.2];
    const g = vnoise(u * 230, v * 58, 81); const cl = fbm(u * 10, v * 10, 82, 3); const e = 0.006;
    let k = 0.62 + 0.4 * g + 0.36 * (cl - 0.35);
    bmp[0] = (g - 0.5) * 1.5 + (cl - fbm((u + e) * 10, v * 10, 82, 3)) * 3; bmp[1] = (vnoise(u * 70, v * 70, 83) - 0.5) * 1.1;
    const w = sstep(0.5, 0.74, fbm(u * 5 + 3, v * 5, 84, 3)) * 0.75; // verdroogd gras
    alb[0] = (c[0] + (0.6 - c[0]) * w) * k; alb[1] = (c[1] + (0.55 - c[1]) * w) * k; alb[2] = (c[2] + (0.27 - c[2]) * w) * k;
    const q = 0.03; const i = Math.floor(u / q); const j = Math.floor(v / q); const h = hash(i, j, 85);
    if (h < (m.fl === undefined ? 0.07 : m.fl)) { // een bloemetje in dit vakje
      const dx = u / q - i - 0.3 - 0.4 * hash(i, j, 86); const dy = v / q - j - 0.3 - 0.4 * hash(i, j, 87);
      if (dx * dx + dy * dy < 0.075) { const t = hash(i, j, 88); const f = t < 0.45 ? [0.98, 0.86, 0.3] : t < 0.8 ? [0.97, 0.95, 0.9] : [0.86, 0.5, 0.72]; alb[0] = f[0]; alb[1] = f[1]; alb[2] = f[2]; bmp[0] = bmp[1] = 0; }
    }
    return 1;
  },
  // shake: houten spanen in rijen met ronde ondereinden, vergrijsd door het weer (w = 0..1); g = verguld
  // c2 = een tweede kleur om de vier rijen (geverfde banden)
  shake(m, p, n, u, v) {
    const rh = m.rh || 0.05; const tw = m.tw || 0.036;
    let r = Math.floor(v / rh); let fv = v / rh - r;
    let uu = u / tw + (r & 1) * 0.5; let c = Math.floor(uu); let fu = uu - c;
    const d = Math.abs(fu - 0.5) * 2; let shade = 1;
    if (fv > 1 - 0.34 * d * d * d - 0.03) { r += 1; fv -= 1; uu = u / tw + (r & 1) * 0.5; c = Math.floor(uu); fu = uu - c; shade = 0.5; } // tussen twee ronde einden: de rij eronder, in de schaduw
    else if (fv < 0.3) shade = 0.62 + fv * 1.27;
    const base = m.c2 && ((r % 4) + 4) % 4 === 0 ? m.c2 : m.c || [0.5, 0.42, 0.32];
    let k = (0.76 + 0.36 * hash(c, r, 91)) * shade;
    k *= 0.86 + 0.24 * vnoise(u * 210, v * 16 + c * 3.1, 92); // nerf
    if (Math.abs(fu - 0.5) > 0.45) { k *= 0.6; bmp[0] = fu < 0.5 ? 0.6 : -0.6; } else bmp[0] = (hash(c, r, 93) - 0.5) * 0.3 + (fu - 0.5) * 0.35;
    if (shade === 1) bmp[1] = 0.16;
    const w = (m.w === undefined ? 0.4 : m.w) * (0.45 + 0.75 * fbm(u * 6, v * 6, 94, 3)) * (0.6 + 0.8 * hash(c, r, 95));
    alb[0] = (base[0] + (0.6 - base[0]) * w) * k; alb[1] = (base[1] + (0.59 - base[1]) * w) * k; alb[2] = (base[2] + (0.55 - base[2]) * w) * k;
    return m.g ? 3 : 1;
  },
  // carve: snijwerk van twee gevlochten banden (c = grond, c2 = band) op een lat, post of paneel; volgt de langste kant
  carve(m, p, n, u, v, prim) {
    const bb = prim.bb; const a = m.c || [0.24, 0.16, 0.1]; const b = m.c2 || [0.82, 0.62, 0.3];
    if (Math.abs(n[2]) > 0.6 && !m.sl) { alb[0] = a[0]; alb[1] = a[1]; alb[2] = a[2]; return 1; }
    let s; let x; // langs en dwars
    if (m.sl) { // schuine lat (windveer): vlak 2 en 3 van de vorm zijn de lange kanten
      const P = prim.P; const w = P[11] + P[15];
      x = 1 - (P[11] - P[8] * p[0] - P[9] * p[1] - P[10] * p[2]) / w; s = (Math.abs(P[8]) > Math.abs(P[9]) ? p[0] * P[10] - p[2] * P[8] : p[1] * P[10] - p[2] * P[9]) / w;
    } else {
      const ax = Math.abs(n[1]) >= Math.abs(n[0]) ? 0 : 1; const W = bb[ax + 3] - bb[ax]; const H = bb[5] - bb[2];
      const up = H > W; const w = up ? W : H; // breedte van de lat
      s = (up ? p[2] - bb[2] : p[ax] - bb[ax]) / w; x = (up ? p[ax] - bb[ax] : p[2] - bb[2]) / w;
    }
    if (x < 0.09 || x > 0.91) { alb[0] = b[0] * 0.7; alb[1] = b[1] * 0.7; alb[2] = b[2] * 0.7; return 1; }
    const f = s * Math.PI / (m.p || 1.15); const y1 = 0.5 + 0.28 * Math.sin(f); const y2 = 0.5 - 0.28 * Math.sin(f);
    const d1 = Math.abs(x - y1); const d2 = Math.abs(x - y2); const over = Math.floor(f / Math.PI + 0.5) % 2 === 0; // om beurten boven en onder
    const T = 0.115; let on = 0; let d = 1;
    if (d1 < T && (over || d2 >= T)) { on = 1; d = d1; } else if (d2 < T) { on = 1; d = d2; } else if (d1 < T) { on = 1; d = d1; }
    const c = on ? b : a; const k = on ? 1.06 - d * 2.6 : 0.8 + 0.2 * vnoise(u * 60, v * 60, 96);
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return on && m.g ? 3 : 1;
  },
  // rune: gladde steen met een band van runen langs de rand en een kruis of slang in het midden (c2 = verf)
  rune(m, p, n, u, v, prim) {
    const bb = prim.bb; const c = m.c || [0.56, 0.55, 0.52]; const q = m.c2 || [0.66, 0.2, 0.14];
    let k = 0.8 + 0.3 * fbm(u * 18, v * 18, 97, 3); k *= 0.92 + 0.14 * vnoise(u * 150, v * 150, 98);
    bmp[0] = (vnoise(u * 40, v * 40, 99) - 0.5) * 0.7; bmp[1] = (vnoise(u * 40 + 7, v * 40, 99) - 0.5) * 0.7;
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    const mo = sstep(0.6, 0.75, fbm(u * 9, v * 9, 100, 3)) * 0.5; alb[0] += (0.42 * k - alb[0]) * mo; alb[1] += (0.46 * k - alb[1]) * mo; alb[2] += (0.26 * k - alb[2]) * mo;
    if (Math.abs(n[2]) > 0.6) return 1;
    const ax = Math.abs(n[1]) >= Math.abs(n[0]) ? 0 : 1; const W = bb[ax + 3] - bb[ax]; const H = bb[5] - bb[2];
    if (W < H * 0.25) return 1; // smalle kant
    const x = ((p[ax] - bb[ax]) / W - 0.5) * 2; const z = (p[2] - bb[2]) / H; const y = z * 2 - 0.86;
    const r = z > 0.46 ? Math.hypot(x, (z - 0.46) / 0.54) : Math.abs(x); // boogvormige band
    let on = false;
    if (z > 0.08 && (Math.abs(r - 0.84) < 0.035 || Math.abs(r - 0.5) < 0.03)) on = true; // randen van de band
    else if (z > 0.1 && r > 0.55 && r < 0.8) { const s = z > 0.46 ? Math.atan2((z - 0.46) / 0.54, x) * 5.2 : (x < 0 ? -1 : 1) * z * 11; const i = Math.floor(s); const f = s - i; on = Math.abs(f - 0.3) < 0.1 || (hash(i, 3, 101) < 0.7 && Math.abs(f - 0.3 - (r - 0.55) * 1.6) < 0.09); }
    else if (r < 0.45) { const a = Math.abs(x); const b = Math.abs(y + 0.05); on = (a < 0.075 && b < 0.42) || (b < 0.09 && a < 0.34); }
    if (on) { const f = m.lit ? 0.85 : 0.6; for (let i = 0; i < 3; i++) alb[i] += (q[i] * (m.lit ? 1.2 : 0.9) - alb[i]) * f; } // half verweerde verf
    return 1;
  },
  // venster: houten kozijn, donker glas met weerspiegeling en een kruis
  win(m, p, n, u, v, prim) {
    const bb = prim.bb;
    const along = Math.abs(n[1]) > Math.abs(n[0]);
    if (Math.abs(n[2]) > 0.5 || (along ? Math.abs(n[1]) < 0.5 : Math.abs(n[0]) < 0.5)) { alb[0] = 0.42; alb[1] = 0.3; alb[2] = 0.18; return 1; }
    const fu = along ? (p[0] - bb[0]) / (bb[3] - bb[0]) : (p[1] - bb[1]) / (bb[4] - bb[1]);
    const fz = (p[2] - bb[2]) / (bb[5] - bb[2]);
    const fr = 0.16;
    if (fu < fr || fu > 1 - fr || fz < fr * 0.8 || fz > 1 - fr * 0.8 || Math.abs(fu - 0.5) < 0.05 || Math.abs(fz - 0.55) < 0.04) {
      const c = m.frame || [0.48, 0.34, 0.2]; alb[0] = c[0]; alb[1] = c[1]; alb[2] = c[2]; return 1;
    }
    const g = 0.1 + 0.16 * clamp01(1 - fz + (fu - 0.5) * 0.6);
    alb[0] = g * 0.8; alb[1] = g * 0.9; alb[2] = g * 1.1;
    return 2; // glas: wat glans
  },
  door(m, p, n, u, v, prim) {
    const bb = prim.bb;
    const along = Math.abs(n[1]) > Math.abs(n[0]);
    const fu = along ? (p[0] - bb[0]) / (bb[3] - bb[0]) : (p[1] - bb[1]) / (bb[4] - bb[1]);
    const fz = (p[2] - bb[2]) / (bb[5] - bb[2]);
    const c = m.c || [0.4, 0.25, 0.13];
    let k = 0.85 + 0.25 * vnoise(fu * 40, fz * 4, 24);
    k *= 0.9 + 0.14 * Math.sin(fu * 160 + vnoise(fu * 12, fz * 3, 28) * 8);
    if ((fu * 4) % 1 < 0.08) { k *= 0.55; bmp[0] = 0.6; }
    if (Math.abs(fz - 0.25) < 0.04 || Math.abs(fz - 0.75) < 0.04) { alb[0] = 0.26; alb[1] = 0.25; alb[2] = 0.24; bmp[1] = (fz % 0.5 < 0.25 ? -1 : 1) * 0.5; return 3; }
    alb[0] = c[0] * k; alb[1] = c[1] * k; alb[2] = c[2] * k;
    return 1;
  },
};

// ---------- weergeven ----------
// Licht: warme zon (late namiddag), koele hemel in de schaduw, warm teruggekaatst licht van de grond. Materialen geven
// een kleur (alb), eventueel reliëf (bmp = helling dh/du, dh/dv) en een soort: 1 mat, 2 glanzend (glas, glazuur, water),
// 3 metaal (weerspiegelt de hemel en de grond), 4 zijdeglans (pannen, leer, huid).
const HORIZON = [1.05, 0.96, 0.8]; const ZENITH = [0.52, 0.66, 0.92]; const GROUND_ENV = [0.6, 0.54, 0.4];
const HX = SUN[0] + VX; const HY = SUN[1] + VY; const HZ = SUN[2] + VZ; const HL = Math.hypot(HX, HY, HZ);
const HN = [HX / HL, HY / HL, HZ / HL];
// halfschaduw: een paar richtingen rond de zon (schijfje van ±2,6 graden), voor zachte schaduwranden
const SOFT_K = 8; const SOFT_R = 0.045;
const SOFT_DIRS = (() => {
  let e1 = [SUN[1], -SUN[0], 0]; const l1 = Math.hypot(e1[0], e1[1]); e1 = [e1[0] / l1, e1[1] / l1, 0];
  const e2 = [SUN[1] * e1[2] - SUN[2] * e1[1], SUN[2] * e1[0] - SUN[0] * e1[2], SUN[0] * e1[1] - SUN[1] * e1[0]];
  const out = [];
  for (let i = 0; i < SOFT_K; i++) {
    const r = Math.sqrt((i + 0.5) / SOFT_K) * SOFT_R; const a = i * 2.39996;
    const d = [SUN[0] + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * r, SUN[1] + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * r, SUN[2] + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * r];
    const l = Math.hypot(d[0], d[1], d[2]); out.push([d[0] / l, d[1] / l, d[2] / l]);
  }
  return out;
})();
const bmp = [0, 0];

// Geeft { w, h, ax, ay, data (RGBA), lights } terug. scale = pixels per wereldpixel.
// opts.only(vorm): enkel die vormen tekenen (alsof de andere er niet staan; ze werpen wel hun schaduw).
// opts.show(vorm): enkel de pixels waar zo'n vorm vooraan staat.
// opts.apron: straal van de aangestampte aarde rond het gebouw (tegels), opts.size: grootte van de voet in tegels.
// Een boom in twee lagen naast elkaar in één beeld (dubbel zo breed): links stam, takken en het blad dat stilstaat, rechts het
// blad dat beweegt (materiaal met `w`). Op elkaar gelegd is het de hele boom; het spel verschuift enkel de rechterlaag.
export function renderSway(scene, scale, opts) {
  const a = render(scene, scale, { ...opts, only: (p) => !p.mat.w });
  const b = render(scene, scale, { ...opts, show: (p) => !!p.mat.w });
  const data = new Uint8ClampedArray(a.w * 2 * a.h * 4);
  for (let j = 0; j < a.h; j++) {
    data.set(a.data.subarray(j * a.w * 4, (j + 1) * a.w * 4), j * a.w * 8);
    data.set(b.data.subarray(j * a.w * 4, (j + 1) * a.w * 4), j * a.w * 8 + a.w * 4);
  }
  return { ...a, w: a.w * 2, data };
}

export function render(scene, scale = 2, opts = {}) {
  const prims = scene.prims;
  // schermvak bepalen uit alle omhullende dozen (+ ruimte voor de schaduw rechts)
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity; let zTop = 0;
  const proj = (x, y, z) => [(x - y) * 32, (x + y) * 16 - z * ZPX];
  for (const p of prims) {
    const b = p.bb;
    zTop = Math.max(zTop, b[5]);
    for (const x of [b[0], b[3]]) for (const y of [b[1], b[4]]) for (const z of [b[2], b[5]]) {
      const [sx, sy] = proj(x, y, z); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
  }
  // Versnelling (exact, zelfde beeld): rasters voor kijk-, schaduw- en omgevingsstralen (zie buildAccel)
  for (let k = 0; k < prims.length; k++) prims[k].id = k;
  const accel = buildAccel(prims, proj);
  let soft = null; // rasters voor de richtingen rond de zon (pas gemaakt als er een schaduwrand is)
  const softVis = (x, y, z) => {
    if (!soft) soft = SOFT_DIRS.map((d) => sunGrid(prims, d));
    let lit = 0;
    for (const g of soft) if (!dirBlocked(g, x, y, z)) lit++;
    return lit / SOFT_K;
  };
  const ap = opts.apron || 0;
  if (ap) for (const [x, y] of [[-ap, -ap], [ap, -ap], [-ap, ap], [ap, ap]]) { const [sx, sy] = proj(x, y, 0); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
  if (opts.ground !== false) { x1 += zTop * ZPX * SHADOW[0] + 6; y1 += zTop * ZPX * Math.max(0, SHADOW[1]) + 6; } // slagschaduw
  x0 = Math.floor(x0 - 3); y0 = Math.floor(y0 - 3); x1 = Math.ceil(x1 + 3); y1 = Math.ceil(y1 + 3);
  const W = Math.ceil((x1 - x0) * scale); const H = Math.ceil((y1 - y0) * scale);
  const data = new Uint8ClampedArray(W * H * 4);
  const ZT = zTop + 0.5;
  const nrm = [0, 0, 0]; const pt = [0, 0, 0]; const nb = [0, 0, 0]; const ln = [0, 0, 0];
  const AO_N = opts.ao === undefined ? 5 : opts.ao;
  const AO_L = Math.min(AO_R * 0.7, opts.aoLen || 0.22); // lengte van de straaltjes (figuren: korter, anders vlekken)
  const FILL = opts.fill === undefined ? 0.16 : opts.fill;
  const dirs = [];
  for (let k = 0; k < AO_N; k++) { const a = (k / AO_N) * Math.PI * 2 + 0.4; dirs.push([Math.cos(a), Math.sin(a)]); }
  // zon op het laatst gekleurde punt: 0..1 (zichtbaarheid), of -1 als het vlak van de zon af staat
  let lastVis = -1;
  const shade = (px, py, pz, n, mat, prim, out, sft = false) => {
    // vorm met een eigen houding: textuur en reliëf in de eigen ruimte van de vorm, zodat ze meedraaien
    const Y = prim && prim.m;
    let qx = px; let qy = py; let qz = pz; let l0 = n[0]; let l1 = n[1]; let l2 = n[2];
    if (Y) {
      const ax = px - Y[9]; const ay = py - Y[10]; const az = pz - Y[11];
      qx = Y[0] * ax + Y[3] * ay + Y[6] * az; qy = Y[1] * ax + Y[4] * ay + Y[7] * az; qz = Y[2] * ax + Y[5] * ay + Y[8] * az;
      l0 = Y[0] * n[0] + Y[3] * n[1] + Y[6] * n[2]; l1 = Y[1] * n[0] + Y[4] * n[1] + Y[7] * n[2]; l2 = Y[2] * n[0] + Y[5] * n[1] + Y[8] * n[2];
    }
    ln[0] = l0; ln[1] = l1; ln[2] = l2;
    // textuurcoördinaten op het vlak, met hun richting in de ruimte (voor het reliëf)
    let u; let v; let gux; let guy; let guz; let gvx; let gvy; let gvz;
    if (Math.abs(l2) > 0.94) { u = qx + qy * 0.37; v = qy - qx * 0.37; gux = 1; guy = 0.37; guz = 0; gvx = -0.37; gvy = 1; gvz = 0; }
    else {
      let tx = l1; let ty = -l0; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      u = qx * tx + qy * ty; gux = tx; guy = ty; guz = 0;
      if (Math.abs(l2) < 0.25) { v = qz; gvx = 0; gvy = 0; gvz = 1; }
      else { // dakvlak: afstand langs de helling
        const bx = -l2 * ty; const by = l2 * tx; const bz = l0 * ty - l1 * tx;
        v = -(qx * bx + qy * by + qz * bz); gvx = -bx; gvy = -by; gvz = -bz;
      }
    }
    if (mat.rd && prim && prim.cx !== undefined && Math.abs(l2) < 0.94) { // ronde toren of kegeldak: stenen en spanen rondom, per rij verdeeld
      const dx = qx - prim.cx; const dy = qy - prim.cy; const an = Math.atan2(dy, dx); const R = prim.r || prim.r0; const f = Math.abs(l2);
      if (f < 0.25) u = an * R; else { const rh = mat.rh || 0.05; v = (R - Math.hypot(dx, dy)) / f; u = an * Math.max(rh * 0.5, R - (Math.floor(v / rh) + 0.5) * rh * f); }
    }
    pt[0] = qx; pt[1] = qy; pt[2] = qz;
    bmp[0] = 0; bmp[1] = 0;
    const fn = MAT[mat.k] || MAT.plain;
    let kind;
    if (Y) { const wb = prim.bb; prim.bb = prim.lbb; kind = fn(mat, pt, ln, u, v, prim); prim.bb = wb; } else kind = fn(mat, pt, ln, u, v, prim);
    // reliëf: de normaal kantelen volgens de helling van het materiaal
    nb[0] = n[0]; nb[1] = n[1]; nb[2] = n[2];
    if (bmp[0] || bmp[1]) {
      let gx = bmp[0] * gux + bmp[1] * gvx; let gy = bmp[0] * guy + bmp[1] * gvy; let gz = bmp[0] * guz + bmp[1] * gvz;
      const d = gx * l0 + gy * l1 + gz * l2; gx -= d * l0; gy -= d * l1; gz -= d * l2;
      let b0 = l0 - gx; let b1 = l1 - gy; let b2 = l2 - gz;
      if (Y) { // terug naar de wereld
        const r0 = Y[0] * b0 + Y[1] * b1 + Y[2] * b2; const r1 = Y[3] * b0 + Y[4] * b1 + Y[5] * b2; const r2 = Y[6] * b0 + Y[7] * b1 + Y[8] * b2;
        b0 = r0; b1 = r1; b2 = r2;
      }
      const l = Math.hypot(b0, b1, b2) || 1; nb[0] = b0 / l; nb[1] = b1 / l; nb[2] = b2 / l;
      if (nb[0] * VX + nb[1] * VY + nb[2] * VZ < 0.02) { nb[0] = n[0]; nb[1] = n[1]; nb[2] = n[2]; }
    }
    // zon (de schaduwstraal vertrekt van het echte vlak; het reliëf bepaalt hoeveel licht er valt)
    const dg = n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2];
    const dl = nb[0] * SUN[0] + nb[1] * SUN[1] + nb[2] * SUN[2];
    let vis = 0;
    if (dg > 0) {
      const sx = px + n[0] * 0.002; const sy = py + n[1] * 0.002; const sz = pz + n[2] * 0.002;
      vis = sft ? softVis(sx, sy, sz) : sunBlocked(accel, sx, sy, sz) ? 0 : 1;
      lastVis = vis;
    } else lastVis = -1;
    const sun = vis * Math.max(0, dl);
    // hemel en omgevingsschaduw: korte straaltjes rond de normaal
    let ao = 1;
    if (AO_N) {
      let occ = 0;
      let ax = Math.abs(n[2]) < 0.9 ? 0 : 1; let ay = 0; let az = Math.abs(n[2]) < 0.9 ? 1 : 0;
      let tx = ay * n[2] - az * n[1]; let ty = az * n[0] - ax * n[2]; let tz = ax * n[1] - ay * n[0];
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      const bx = n[1] * tz - n[2] * ty; const by = n[2] * tx - n[0] * tz; const bz = n[0] * ty - n[1] * tx;
      const near = accel.aoList(px, py, pz);
      for (const [ca, sa] of dirs) {
        const dx = n[0] * 0.75 + (tx * ca + bx * sa) * 0.66; const dy = n[1] * 0.75 + (ty * ca + by * sa) * 0.66; const dz = n[2] * 0.75 + (tz * ca + bz * sa) * 0.66;
        const ox = px + n[0] * 0.003; const oy = py + n[1] * 0.003; const oz = pz + n[2] * 0.003;
        if ((dz < 0 && oz + dz * AO_L < 0) || (near.length && blocked(near, ox, oy, oz, dx, dy, dz, AO_L))) occ++;
      }
      ao = 1 - (occ / AO_N) * 0.78;
    }
    if (pz < 0.08) ao *= 0.68 + 0.32 * (pz / 0.08);
    const sky = 0.55 + 0.45 * nb[2];
    const bounce = (1 - nb[2]) * 0.5;
    // zacht invullicht vanuit de kijker, zodat de kant naar de speler niet te donker wordt
    const nv = nb[0] * VX + nb[1] * VY + nb[2] * VZ;
    const fill = FILL * Math.max(0, nv) * ao;
    const ndh = Math.max(0, nb[0] * HN[0] + nb[1] * HN[1] + nb[2] * HN[2]);
    if (kind === 3) { // metaal: weerspiegelt de omgeving (hemel boven, warme grond onder) en blinkt in de zon
      const rx = 2 * nv * nb[0] - VX; const ry = 2 * nv * nb[1] - VY; const rz = 2 * nv * nb[2] - VZ;
      let e0; let e1; let e2;
      if (rz >= 0) { const t = Math.sqrt(rz); e0 = HORIZON[0] + (ZENITH[0] - HORIZON[0]) * t; e1 = HORIZON[1] + (ZENITH[1] - HORIZON[1]) * t; e2 = HORIZON[2] + (ZENITH[2] - HORIZON[2]) * t; }
      else { const t = 1 + rz * 0.5; e0 = GROUND_ENV[0] * t; e1 = GROUND_ENV[1] * t; e2 = GROUND_ENV[2] * t; }
      // de rand van een bolle vorm vangt de horizon (fel)
      const rim = Math.pow(1 - Math.abs(rz), 6) * 0.35;
      const sp = Math.pow(ndh, 70) * 2.2 * vis + Math.pow(ndh, 12) * 0.3 * vis;
      const ka = 0.8 * ao;
      out[0] = alb[0] * (SUN_COL[0] * sun * 0.6 + (e0 + rim) * ka + fill * FILL_COL[0]) + sp * SUN_COL[0] * (0.5 + alb[0] * 0.5);
      out[1] = alb[1] * (SUN_COL[1] * sun * 0.6 + (e1 + rim) * ka + fill * FILL_COL[1]) + sp * SUN_COL[1] * (0.5 + alb[1] * 0.5);
      out[2] = alb[2] * (SUN_COL[2] * sun * 0.6 + (e2 + rim) * ka + fill * FILL_COL[2]) + sp * SUN_COL[2] * (0.5 + alb[2] * 0.5);
      return sun;
    }
    for (let c = 0; c < 3; c++) {
      out[c] = alb[c] * (SUN_COL[c] * sun * 1.05 + (SKY_COL[c] * sky + GROUND_COL[c] * bounce) * ao + fill * FILL_COL[c]);
    }
    if (kind === 2) { // glas, glazuur, water: scherpe glans en een beetje hemel aan de randen
      const sp = Math.pow(ndh, 40) * 0.7 * vis;
      const fr = (0.04 + 0.96 * Math.pow(1 - Math.max(0, nv), 5)) * 0.5 * ao;
      out[0] += sp * SUN_COL[0] + fr * ZENITH[0]; out[1] += sp * SUN_COL[1] + fr * ZENITH[1]; out[2] += sp * SUN_COL[2] + fr * ZENITH[2];
    } else if (kind === 4) { // zijdeglans
      const sp = Math.pow(ndh, 14) * 0.13 * vis;
      out[0] += sp * SUN_COL[0]; out[1] += sp * SUN_COL[1]; out[2] += sp * SUN_COL[2];
    }
    return sun;
  };
  const col = [0, 0, 0];
  // de grond (z = 0) onder een kijkstraal: aarde rond het gebouw en de slagschaduw; out = [r, g, b, a] (0..255)
  const GR = [0, 0, 0, 0];
  let groundVis = 1;
  const ground = (ox, oy, oz, out, sft = false) => {
    out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0;
    const tg = oz / VZ;
    const gx = ox - VX * tg; const gy = oy - VY * tg;
    const sv = sft ? softVis(gx, gy, 0.001) : sunBlocked(accel, gx, gy, 0.001) ? 0 : 1;
    groundVis = sv;
    const sh = 1 - sv; // 0 = in de zon, 1 = helemaal in de schaduw
    let aoG = 0;
    const near = accel.aoList(gx, gy, 0.003);
    if (near.length) for (const [ca, sa] of dirs) if (blocked(near, gx, gy, 0.003, ca * 0.6, sa * 0.6, 0.8, 0.3)) aoG++;
    aoG = AO_N ? aoG / AO_N : 0;
    let a = 0;
    if (ap) {
      const d = Math.max(Math.abs(gx), Math.abs(gy));
      const edge = ap * (0.9 + 0.2 * fbm(gx * 4, gy * 4, 31, 2));
      a = 1 - sstep(edge - 0.1, edge, d);
    }
    if (a > 0.01) {
      shade(gx, gy, 0, [0, 0, 1], apronMat, null, col, sft);
      const k = (1 - aoG * 0.5);
      // in de schaduw: zonder zon (shade rekende die al weg) en wat koeler
      out[0] = tone(col[0] * (1 - sh * 0.5) * k); out[1] = tone(col[1] * (1 - sh * 0.48) * k); out[2] = tone(col[2] * (1 - sh * 0.4) * k);
      out[3] = Math.round(a * 255);
    } else {
      const s = sh * 0.42 + aoG * 0.3;
      if (s > 0.01) { out[0] = 16; out[1] = 22; out[2] = 14; out[3] = Math.round(Math.min(0.6, s) * 255); }
    }
  };
  // per pixel: welke vorm geraakt werd (-1 = niets, -2 = schaduw op de grond), voor de gladde randen
  const ids = opts.aa ? new Int32Array(W * H).fill(-1) : null;
  // per pixel de zon: 0..200 = zichtbaarheid x 200, 255 = geen zon (van de zon af of niets geraakt)
  const sv = new Uint8Array(W * H).fill(255);
  // schermraster: per vak van GS x GS schermpixels de vormen waarvan het schermvak dat vak raakt
  const GS = 4;
  const gw = Math.max(1, Math.ceil((x1 - x0) / GS)); const gh = Math.max(1, Math.ceil((y1 - y0) / GS));
  const scr = new Array(gw * gh);
  for (const p of prims) {
    if (opts.only && !opts.only(p)) continue; // enkel deze vormen zijn zichtbaar (de rest geeft wel schaduw)
    const b = accel.sb[p.id];
    const i0 = Math.max(0, Math.floor((b[0] - x0) / GS)); const i1 = Math.min(gw - 1, Math.floor((b[2] - x0) / GS));
    const j0 = Math.max(0, Math.floor((b[1] - y0) / GS)); const j1 = Math.min(gh - 1, Math.floor((b[3] - y0) / GS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * gw + i; (scr[c] || (scr[c] = [])).push(p); }
  }
  const cellAt = (sx, sy) => { const i = Math.floor((sx - x0) / GS); const j = Math.floor((sy - y0) / GS); return i < 0 || j < 0 || i >= gw || j >= gh ? EMPTY : scr[j * gw + i] || EMPTY; };
  const apronMat = { k: 'dirt', c: opts.apronC || [0.52, 0.43, 0.3] };
  const GS_ON = opts.ground !== false;
  // één straal door schermpunt (sx, sy): kleur in out (0..255) en geeft de geraakte vorm (of -1/-2) terug
  const px4 = [0, 0, 0, 0];
  const trace = (sx, sy, sft, out) => {
    // punt op hoogte ZT dat op deze pixel valt, dan langs de kijkrichting naar beneden
    const dxy = sx / 32; const sxy = (sy + ZT * ZPX) / 16;
    const ox = (sxy + dxy) / 2; const oy = (sxy - dxy) / 2; const oz = ZT;
    const t = nearestAt(cellAt(sx, sy), accel.sb, sx, sy, ox, oy, oz, nrm);
    if (t > 0) {
      const hit = lastHit;
      if (opts.show && !opts.show(hit)) { lastVis = -1; out[3] = 0; return -1; }
      let n0 = nrm[0]; let n1 = nrm[1]; let n2 = nrm[2];
      if (n0 * VX + n1 * VY + n2 * VZ < 0) { n0 = -n0; n1 = -n1; n2 = -n2; }
      const mat = hit.mat.side && Math.abs(n2) < 0.2 ? hit.mat.side : hit.mat;
      shade(ox - VX * t, oy - VY * t, oz - VZ * t, [n0, n1, n2], mat, hit, col, sft);
      out[0] = tone(col[0]); out[1] = tone(col[1]); out[2] = tone(col[2]); out[3] = 255;
      return hit.id;
    }
    lastVis = -1;
    if (!GS_ON) { out[3] = 0; return -1; }
    ground(ox, oy, oz, out, sft);
    lastVis = out[3] ? groundVis : -1;
    return out[3] ? -2 : -1;
  };
  for (let j = 0; j < H; j++) {
    const sy = y0 + (j + 0.5) / scale;
    for (let i = 0; i < W; i++) {
      const sx = x0 + (i + 0.5) / scale;
      const k = j * W + i;
      const id = trace(sx, sy, false, px4);
      if (ids) ids[k] = id;
      if (px4[3]) { const o = k * 4; data[o] = px4[0]; data[o + 1] = px4[1]; data[o + 2] = px4[2]; data[o + 3] = px4[3]; }
      if (lastVis >= 0) sv[k] = Math.round(lastVis * 200);
    }
  }
  // Zachte schaduwranden: waar de zon tussen buren wisselt (licht <-> schaduw), een strook van een paar pixels opnieuw
  // met halfschaduw (8 richtingen rond de zon). Enkel daar: de rest van het beeld blijft zoals het was.
  const band = new Uint8Array(W * H);
  {
    const D = Math.max(1, Math.round(scale * 0.6));
    const edge = [];
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const k = j * W + i; const a = sv[k];
        if (a === 255) continue;
        if ((i < W - 1 && sv[k + 1] !== 255 && sv[k + 1] !== a) || (j < H - 1 && sv[k + W] !== 255 && sv[k + W] !== a)) edge.push(k);
      }
    }
    for (const k of edge) {
      const i = k % W; const j = (k - i) / W;
      for (let dj = -D; dj <= D + 1; dj++) {
        const jj = j + dj; if (jj < 0 || jj >= H) continue;
        for (let di = -D; di <= D + 1; di++) { const ii = i + di; if (ii >= 0 && ii < W) band[jj * W + ii] = 1; }
      }
    }
    for (let k = 0; k < W * H; k++) {
      if (!band[k] || sv[k] === 255) continue;
      const i = k % W; const j = (k - i) / W;
      trace(x0 + (i + 0.5) / scale, y0 + (j + 0.5) / scale, true, px4);
      const o = k * 4; data[o] = px4[0]; data[o + 1] = px4[1]; data[o + 2] = px4[2]; data[o + 3] = px4[3];
    }
  }
  // gladde randen: waar buren een andere vorm raakten, 4 extra stralen per pixel en het gemiddelde nemen
  if (ids) {
    const SUB = [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]];
    const edge = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const k = j * W + i; const id = ids[k];
        if ((i > 0 && ids[k - 1] !== id) || (i < W - 1 && ids[k + 1] !== id) || (j > 0 && ids[k - W] !== id) || (j < H - 1 && ids[k + W] !== id)) edge[k] = 1;
      }
    }
    const base = data.slice(); // kleuren van de eerste ronde: een extra straal op dezelfde vorm als een buur hergebruikt die
    for (let k = 0; k < W * H; k++) {
      if (!edge[k]) continue;
      const i = k % W; const j = (k - i) / W;
      let r = 0; let g = 0; let b = 0; let n = 0;
      const sft = band[k] === 1;
      for (const [du, dv] of SUB) {
        const sx = x0 + (i + 0.5 + du) / scale; const sy = y0 + (j + 0.5 + dv) / scale;
        // dezelfde vorm als deze pixel of een buur (en geen schaduwrand): die kleur hergebruiken
        const dxy = sx / 32; const sxy = (sy + ZT * ZPX) / 16;
        const ox = (sxy + dxy) / 2; const oy = (sxy - dxy) / 2;
        const t = nearestAt(cellAt(sx, sy), accel.sb, sx, sy, ox, oy, ZT, nrm);
        if (t > 0 && !sft) {
          const hid = lastHit.id;
          let src = ids[k] === hid ? k : -1;
          if (src < 0) for (const q of [k - 1, k + 1, k - W, k + W]) if (q >= 0 && q < W * H && ids[q] === hid && Math.abs((q % W) - i) <= 1) { src = q; break; }
          if (src >= 0) { r += base[src * 4]; g += base[src * 4 + 1]; b += base[src * 4 + 2]; n++; continue; }
        }
        trace(sx, sy, sft, px4);
        const w = px4[3] / 255;
        r += px4[0] * w; g += px4[1] * w; b += px4[2] * w; n += w;
      }
      const o = k * 4;
      if (n < 1e-6) { data[o + 3] = 0; continue; }
      data[o] = Math.round(r / n); data[o + 1] = Math.round(g / n); data[o + 2] = Math.round(b / n); data[o + 3] = Math.round((n / SUB.length) * 255);
    }
  }
  // Lichtpunten (vensters) op het scherm, voor de nacht: [x, y, ux, vh, zicht]. ux = halve breedte van het raam op het
  // scherm (+ = langs x, naar rechtsonder; - = langs y, naar linksonder; de helling is altijd de helft), vh = halve hoogte.
  // zicht = welk deel van het raam de kijker echt ziet (0..1): een straal naar 5 punten op het raam mag niets anders
  // raken. Zo gloeien ramen aan de achterkant (of achter een toren) niet door de muren heen.
  const seen = (x, y, z) => {
    const sx = (x - y) * 32; const sy = (x + y) * 16 - z * ZPX;
    const dxy = sx / 32; const sxy = (sy + ZT * ZPX) / 16;
    const t = nearestAt(cellAt(sx, sy), accel.sb, sx, sy, (sxy + dxy) / 2, (sxy - dxy) / 2, ZT, nrm);
    return !(t > 0) || t > (ZT - z) / VZ - 0.05;
  };
  const lights = scene.lights.map(([x, y, z, ax, hw, hh]) => {
    const p = [(x - y) * 32, (x + y) * 16 - z * ZPX];
    if (ax === undefined) return [...p, 0, 0, seen(x, y, z) ? 1 : 0];
    let n = seen(x, y, z) ? 1 : 0;
    for (const [du, dz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
      const a = du * hw; const zz = z + dz * hh;
      if (seen(ax ? x : x + a, ax ? y + a : y, zz)) n++;
    }
    return [...p, (ax ? -32 : 32) * hw, hh * ZPX, n / 5];
  });
  return { w: W, h: H, ox: x0, oy: y0, data, lights };
}

function tone(c) {
  // zachte schouder zodat fel zonlicht niet uitbrandt, plus gamma
  const x = c / (1 + c * 0.18) * 1.12;
  return Math.round(Math.pow(clamp01(x), 1 / 1.12) * 255);
}
