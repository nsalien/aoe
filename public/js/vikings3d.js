// Vikingen in 3D (zie civkit.js voor de afspraken): langhuizen met een gebogen nok, daken van graszoden, riet en houten
// spanen, geverfde planken (Faluns rood, oker, blauw, teer), vlechtsnijwerk, drakenkoppen en ronde schilden. Elk soort
// gebouw heeft een eigen silhouet: een voorraadhuis op palen, een ronde smidse, een rij graszodengevels als stal, een
// omgekeerd schip als kazerne, een wal van koopmanshuizen, een staafkerk en de wereldboom als monument.
import { K, batter, plant, shore } from './civkit.js';
import { mapSkin, mapClip } from './render3d.js';
import { ram } from './figmodels.js';
import { solid } from './storey.js';
import { tuftOf, plants as PL } from './propmodels.js';

const figRam = solid(ram);

const C = {
  red: '#a8402c', redD: '#7c2e20', ochre: '#cf9a3c', honey: '#b07c46', tar: '#4c3726', tarD: '#2e2118', blue: '#4f7a92', green: '#5d7a52',
  white: '#ece3cf', bone: '#d8ceb4', stone: '#9a958a', stoneD: '#837d72', grass: '#5a7437', straw: '#c2a05a', silver: '#9a8c76', yard: '#a48c62',
};
const rgb = (c) => K.rgb(c);
const wood = (c = C.tar) => K.mat.wood(c);
const plain = (c) => K.mat.plain(c);
const gold = () => K.mat.gold();
const iron = (c = '#4d4f54') => K.mat.metal(c);
const dry = (c = C.stone) => ({ k: 'stone', c: rgb(c), row: 0.05, bw: 0.1 }); // gestapelde veldkeien
const carve = (c = '#4a3020', c2 = '#b98a4e', g = false) => ({ k: 'carve', c: rgb(c), c2: rgb(c2), g });
const fire = (c = '#ff9d2e') => ({ k: 'plain', c: rgb(c) });
const pole = (c = '#8a6238') => ({ k: 'bark', c: rgb(c) }); // rechtopstaande stam (nerf in de lengte)
const round = (m) => ({ ...m, rd: 1 }); // stenen en spanen die rond een toren of kegeldak lopen
// vlam: een druppel van vuur met een gele kern vooraan
function flame(s, x, y, z, k = 1) { s.rcone([x, y, z + 0.02 * k], [x + 0.008 * k, y, z + 0.15 * k], 0.042 * k, 0.004 * k, fire('#ff7a1a')); s.rcone([x - 0.03 * k, y + 0.012 * k, z + 0.02 * k], [x - 0.036 * k, y + 0.012 * k, z + 0.095 * k], 0.024 * k, 0.003 * k, fire('#ff8f22')); s.rcone([x + 0.02 * k, y + 0.026 * k, z + 0.015 * k], [x + 0.024 * k, y + 0.026 * k, z + 0.09 * k], 0.026 * k, 0.004 * k, fire('#ffd65a')); }
const dirt = (c = C.yard) => ({ k: 'dirt', c: rgb(c) });
// daken: graszoden, riet, spanen (vergrijsd, geteerd, rood, honing) en verguld; side = de geveltop
function roofM(kind, side = null) {
  if (kind === 'turf') return { k: 'turf', c: rgb(C.grass), fl: 0.08, side };
  if (kind === 'thatch') return { k: 'thatch', c: rgb(C.straw), side };
  if (kind === 'gold') return { k: 'shake', c: rgb('#dca93a'), w: 0, g: true, rh: 0.062, tw: 0.058, side }; // als schubben van gouden schilden
  const [c, w, c2] = { shake: ['#86705a', 0.62], tar: ['#4a3626', 0.14], red: ['#96432c', 0.14], honey: ['#b0804a', 0.12], blue: ['#4a6a80', 0.2], band: ['#54402e', 0.2, '#a34a30'], royal: ['#8a3524', 0.06, '#e6b03c'], holy: ['#4e3b2e', 0.1, '#c9973a'] }[kind] || ['#86705a', 0.6];
  return { k: 'shake', c: rgb(c), w, c2: c2 ? rgb(c2) : null, side };
}

// Spiegel een scène langs de diagonaal (x en y wisselen): hetzelfde ontwerp met de voorkant naar rechts in plaats van links
function flip(s) {
  const P = (a) => [a[1], a[0], a[2]];
  return {
    get kk() { return s.kk; }, get kzz() { return s.kzz; }, get lights() { return s.lights; }, get prims() { return s.prims; }, pt: (a) => s.pt(P(a)),
    box: (x0, y0, z0, x1, y1, z1, m) => s.box(y0, x0, z0, y1, x1, z1, m),
    poly: (pl, b, m) => s.poly(pl.map(([a, c, z, d]) => [c, a, z, d]), [b[1], b[0], b[2], b[4], b[3], b[5]], m),
    gable: (x0, y0, x1, y1, z0, h, along, m, oh) => s.gable(y0, x0, y1, x1, z0, h, along === 'x' ? 'y' : 'x', m, oh),
    hip: (x0, y0, x1, y1, z0, h, m, oh) => s.hip(y0, x0, y1, x1, z0, h, m, oh),
    hcyl: (ax, c, cz, r, a0, a1, m) => s.hcyl(ax === 'x' ? 'y' : 'x', c, cz, r, a0, a1, m),
    skin: (parts, m, q, o = {}) => s.skin(mapSkin(parts, P, P, 1, true), m, q, { ...o, clip: mapClip(o.clip, P, P) }),
    cap: (a, b, r, m) => s.cap(P(a), P(b), r, m),
    rcone: (a, b, ra, rb, m, sc, zm) => s.rcone(P(a), P(b), ra, rb, m, sc ? [sc[1], sc[0], sc[2]] : sc, zm),
    frustum: (x, y, r0, r1, z0, z1, m, sc, top) => s.frustum(y, x, r0, r1, z0, z1, m, sc ? [sc[1], sc[0], sc[2]] : sc, top),
    oell: (c, ax, r, m) => s.oell(P(c), ax.map(P), r, m),
    cyl: (x, y, r, z0, z1, m) => s.cyl(y, x, r, z0, z1, m),
    cone: (x, y, r, z0, z1, m) => s.cone(y, x, r, z0, z1, m),
    ell: (x, y, z, rx, ry, rz, m, zm) => s.ell(y, x, z, ry, rx, rz, m, zm),
    win: (f, c, a0, a1, z0, z1, m, d) => s.win(f === 'x' ? 'y' : 'x', c, a0, a1, z0, z1, m, d),
  };
}

// ---------- daken ----------
// Dak met een gebogen nok (zoals een omgekeerd schip): in het midden het hoogst en het breedst, naar de kopse kanten lager
// en smaller. Eén convexe vorm. bow = hoeveel de nok aan de uiteinden zakt (deel van h); oh = overstek opzij, oa = aan de
// kopse kant. Geeft { rz(a) = hoogte van de nok, hw(a) = halve breedte, La, ac, bc, k } terug.
function curved(s, x0, y0, x1, y1, z, h, along, m, bow = 0.2, oh = 0.06, oa = 0.03) {
  const X = along === 'x';
  const a0 = (X ? x0 : y0) - oa; const a1 = (X ? x1 : y1) + oa; const b0 = (X ? y0 : x0) - oh; const b1 = (X ? y1 : x1) + oh;
  const ac = (a0 + a1) / 2; const La = (a1 - a0) / 2; const bc = (b0 + b1) / 2; const W = (b1 - b0) / 2; const k = h / W;
  const D = bow * h;
  const st = bow > 0 ? [[0, 0], [2 * D * 0.45 / La, 0.225 * La], [2 * D * 0.85 / La, 0.425 * La]] : [[0, 0]];
  const N = (na, nb, nz, d) => (X ? [na, nb, nz, d] : [nb, na, nz, d]);
  const pl = [[0, 0, -1, -z], N(1, 0, 0, a1), N(-1, 0, 0, -a0)];
  for (const [t, am] of st) for (const sb of [1, -1]) for (const sa of (t ? [1, -1] : [1])) pl.push(N(sa * t, sb * k, 1, z + h + t * am + sa * t * ac + sb * k * bc));
  s.poly(pl, X ? [a0, b0, z, a1, b1, z + h] : [b0, a0, z, b1, a1, z + h], m);
  const rz = (a) => z + h - Math.max(0, ...st.map(([t, am]) => t * (Math.abs(a - ac) - am)));
  return { rz, hw: (a) => (rz(a) - z) / k, La, ac, bc, k, X, z, h, top: z + h, a0, a1, pt: (a, b, zz) => (X ? [a, b, zz] : [b, a, zz]) };
}
// nokbalk die de bocht volgt
function ridge(s, r, m, rad = 0.015, ext = 0.02) {
  const v = [-1, -0.65, -0.225, 0.225, 0.65, 1].map((t) => r.ac + t * r.La);
  v[0] -= ext; v[5] += ext;
  for (let i = 0; i < 5; i++) s.cap(r.pt(v[i], r.bc, r.rz(v[i]) + 0.004), r.pt(v[i + 1], r.bc, r.rz(v[i + 1]) + 0.004), rad, m);
}
// windveren langs de schuine randen van beide gevels; cross = planken lopen door en kruisen boven de nok
function barge(s, r, m, d = 0.04, cross = 0, ends = [-1, 1]) {
  if (m.k === 'carve') m = { ...m, sl: true };
  const t = 0.022; const up = 0.008 * Math.hypot(1, r.k); const dn = d * Math.hypot(1, r.k);
  for (const e of ends) {
    const ae = r.ac + e * r.La; const hz = r.rz(ae); const l0 = e > 0 ? ae - 0.004 : ae - t; const l1 = e > 0 ? ae + t : ae + 0.004;
    const hw = r.hw(ae) + 0.012;
    for (const sg of [1, -1]) {
      const far = cross; // voorbij de nok
      const N = (na, nb, nz, q) => (r.X ? [na, nb, nz, q] : [nb, na, nz, q]);
      const lo = Math.min(r.bc + sg * hw, r.bc - sg * far); const hi = Math.max(r.bc + sg * hw, r.bc - sg * far);
      const bb = r.X ? [l0, lo, r.z - dn, l1, hi, hz + up + far * r.k] : [lo, l0, r.z - dn, hi, l1, hz + up + far * r.k];
      s.poly([N(-1, 0, 0, -l0), N(1, 0, 0, l1), N(0, sg * r.k, 1, hz + up + sg * r.k * r.bc), N(0, -sg * r.k, -1, -(hz - dn + sg * r.k * r.bc)), N(0, sg, 0, sg * r.bc + hw), N(0, -sg, 0, -sg * r.bc + far)], bb, m);
    }
  }
}
// Drakenkop op een gebogen hals: vanaf p naar buiten (dx, dy) en omhoog; k = grootte
function dragon(s, x, y, z, dx, dy, k, m, m2 = m) {
  const Q = (o, h) => [x + dx * o * k, y + dy * o * k, z + h * k];
  s.rcone(Q(-0.06, -0.03), Q(0.05, 0.05), 0.04 * k, 0.037 * k, m);
  s.rcone(Q(0.05, 0.05), Q(0.07, 0.125), 0.037 * k, 0.031 * k, m);
  s.rcone(Q(0.065, 0.12), Q(0.125, 0.165), 0.031 * k, 0.034 * k, m); // achterhoofd
  s.rcone(Q(0.125, 0.168), Q(0.225, 0.158), 0.032 * k, 0.017 * k, m); // bovenkaak
  s.rcone(Q(0.215, 0.165), Q(0.235, 0.19), 0.014 * k, 0.008 * k, m2); // krul op de snuit
  s.rcone(Q(0.125, 0.14), Q(0.2, 0.105), 0.02 * k, 0.01 * k, m2); // onderkaak
  s.rcone(Q(0.115, 0.185), Q(0.03, 0.215), 0.02 * k, 0.005 * k, m2); // oor
  s.rcone(Q(0.045, 0.12), Q(-0.02, 0.135), 0.017 * k, 0.004 * k, m2); // kam
}
function ridgeDragons(s, r, k, m, m2 = m, ends = [-1, 1]) {
  for (const e of ends) { const a = r.ac + e * (r.La + 0.01); const p = r.pt(a, r.bc, r.rz(a)); const d = r.pt(e, 0, 0); dragon(s, p[0], p[1], p[2] + 0.01, d[0], d[1], k, m, m2); }
}

// ---------- wanden, ramen, deuren ----------
// raam met een wit of gekleurd kozijn en luiken; back = de kant met de kleinste coördinaat (steekt naar buiten uit)
function win(s, face, c, a, z, w = 0.1, h = 0.11, o = {}) {
  const f = { k: 'win', frame: rgb(o.frame || C.white) };
  const wb = o.back ? -1 : 1;
  if (!o.back) s.win(face, c, a - w / 2, a + w / 2, z, z + h, f);
  else {
    const b = face === 'y' ? [a - w / 2, c - 0.014, z, a + w / 2, c + 0.004, z + h] : [c - 0.014, a - w / 2, z, c + 0.004, a + w / 2, z + h];
    s.box(...b, f);
    const p = s.pt(face === 'y' ? [a, c - 0.018, z + h / 2] : [c - 0.018, a, z + h / 2]); const k = s.kk || 1;
    s.lights.push([p[0], p[1], p[2], face === 'y' ? 0 : 1, (w / 2) * k, (h / 2) * (s.kzz || 1)]);
  }
  const bx = (a0, a1, z0, z1, d, m) => { const lo = wb > 0 ? c : c - d; const hi = wb > 0 ? c + d : c; if (face === 'y') s.box(a0, lo, z0, a1, hi, z1, m); else s.box(lo, a0, z0, hi, a1, z1, m); };
  if (o.shut) for (const sg of [-1, 1]) bx(a + sg * (w / 2 + 0.006) - (sg < 0 ? w * 0.42 : 0), a + sg * (w / 2 + 0.006) + (sg > 0 ? w * 0.42 : 0), z, z + h, 0.012, plain(o.shut));
  if (o.sill !== false) bx(a - w / 2 - 0.012, a + w / 2 + 0.012, z - 0.016, z, 0.024, plain(o.frame || C.white));
}
// deur met gesneden stijlen en een bovendorpel; o.arch = een puntgevel erboven
function portal(s, face, c, a, z, w = 0.14, h = 0.27, o = {}) {
  const m = o.m || carve(); const t = o.t || 0.03; const d = o.d || 0.03;
  const bx = (a0, a1, z0, z1, dd, mm) => { if (face === 'y') s.box(a0, c, z0, a1, c + dd, z1, mm); else s.box(c, a0, z0, c + dd, a1, z1, mm); };
  s.win(face, c, a - w / 2, a + w / 2, z, z + h, K.mat.door(o.door || '#6a4526'));
  bx(a - w / 2 - t, a - w / 2, z, z + h + 0.01, d, m); bx(a + w / 2, a + w / 2 + t, z, z + h + 0.01, d, m);
  bx(a - w / 2 - t - 0.015, a + w / 2 + t + 0.015, z + h, z + h + t * 1.1, d + 0.008, m);
  if (o.arch) { // driehoekig snijbord
    const hh = o.arch; const hw = w / 2 + t + 0.015; const z0 = z + h + t * 1.1; const kk = hh / hw;
    const N = (na, nb, nz, q) => (face === 'y' ? [na, nb, nz, q] : [nb, na, nz, q]);
    s.poly([N(kk, 0, 1, z0 + hh + kk * a), N(-kk, 0, 1, z0 + hh - kk * a), [0, 0, -1, -z0], N(0, -1, 0, -c), N(0, 1, 0, c + d)], face === 'y' ? [a - hw, c, z0, a + hw, c + d, z0 + hh] : [c, a - hw, z0, c + d, a + hw, z0 + hh], o.am || plain(C.red));
  }
}
// rechte wand (blok): log = blokhut met uitstekende stammen, stone = veldkeien, daub = vakwerk met leem, anders geverfde
// planken met hoekposten; o.trim = kleur van de hoekposten, o.frieze = gesneden band onder het dak
function wall(s, kind, x0, y0, x1, y1, z0, z1, o = {}) {
  let p;
  if (kind === 'log') {
    const m = K.mat.logs(o.c || '#94683a'); const t = 0.035; const e = 0.035;
    p = s.box(x0 + 0.008, y0 + 0.008, z0, x1 - 0.008, y1 - 0.008, z1, m);
    s.box(x0 - e, y1 - t, z0, x1 + e, y1, z1 - 0.012, m); s.box(x1 - t, y0 - e, z0, x1, y1 + e, z1, m); s.box(x0 - e, y0, z0, x1 + e, y0 + t, z1 - 0.012, m); s.box(x0, y0 - e, z0, x0 + t, y1 + e, z1, m);
  } else if (kind === 'stone') p = s.box(x0, y0, z0, x1, y1, z1, dry(o.c));
  else if (kind === 'daub') { p = s.box(x0, y0, z0, x1, y1, z1, { k: 'plaster', c: rgb(o.c || C.white), z0, z1, timber: true, ts: o.ts || 0.15, tw: 0.026 }); }
  else p = s.box(x0, y0, z0, x1, y1, z1, wood(kind));
  if (o.fc !== false) p.fc = 1; // ramen op gevels waar er nog geen staan (finishFacades)
  if (kind !== 'log' && kind !== 'stone' && o.trim !== null) {
    const m = typeof o.trim === 'object' ? o.trim : wood(o.trim || C.tarD); const r = o.tr || 0.016;
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) s.box(x - r, y - r, z0, x + r, y + r, z1, m);
  }
  if (o.frieze) s.box(x0 - 0.01, y0 - 0.01, z1 - 0.05, x1 + 0.01, y1 + 0.01, z1 - 0.004, o.frieze);
  return p;
}
// gebogen lange wanden onder een gebogen dak (volgt de smallere uiteinden van curved); r = uitkomst van curved
function bowWall(s, r, w, a0, a1, z0, z1, m, bow, h) {
  const D = bow * h; const La = r.La; const N = (na, nb, nz, d) => (r.X ? [na, nb, nz, d] : [nb, na, nz, d]);
  const st = [[0, 0], [2 * D * 0.45 / La, 0.225 * La], [2 * D * 0.85 / La, 0.425 * La]];
  const pl = [[0, 0, -1, -z0], [0, 0, 1, z1], N(1, 0, 0, a1), N(-1, 0, 0, -a0)];
  for (const [t, am] of st) for (const sb of [1, -1]) for (const sa of (t ? [1, -1] : [1])) pl.push(N(sa * t / r.k, sb, 0, w + (t / r.k) * am + sa * (t / r.k) * r.ac + sb * r.bc));
  return s.poly(pl, r.X ? [a0, r.bc - w, z0, a1, r.bc + w, z1] : [r.bc - w, a0, z0, r.bc + w, a1, z1], m);
}
const foot = (s, x0, y0, x1, y1, h, c = C.stone) => s.box(x0 - 0.02, y0 - 0.02, 0, x1 + 0.02, y1 + 0.02, h, dry(c));

// ---------- spullen ----------
const SH = [[C.red, C.white], ['#d9a83a', C.tarD], [C.blue, C.white], ['#e6dcc4', C.red], [C.green, '#e6d9a8'], ['#2e2a28', '#d9a83a']];
function shield(s, face, c, a, z, r = 0.055, i = 0, g = false) {
  const [c1, c3] = SH[((i % SH.length) + SH.length) % SH.length];
  const m = { k: 'shield', c: rgb(c1), c3: rgb(c3), c2: rgb(g ? '#e0b040' : '#6b4a2b'), rm: g, pie: [4, 2, 8][((i % 3) + 3) % 3] };
  return s.hcyl(face, a, z, r, c, c + 0.016, m);
}
function shieldRow(s, face, c, a0, a1, z, r = 0.05, step = 0.115, g = false, i0 = 0) { let i = i0; for (let a = a0; a <= a1 + 1e-6; a += step) shield(s, face, c, a, z, r, i++, g); }
function wattle(s, ax, ay, bx, by, h = 0.13) { // vlechthek
  const t = 0.008; s.box(Math.min(ax, bx) - t, Math.min(ay, by) - t, 0, Math.max(ax, bx) + t, Math.max(ay, by) + t, h, { k: 'wicker', c: rgb('#8a6a42') });
  const L = Math.hypot(bx - ax, by - ay); const n = Math.max(1, Math.round(L / 0.24));
  for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n; const y = ay + ((by - ay) * k) / n; s.cyl(x, y, 0.014, 0, h + 0.035, wood('#5e4329')); }
}
function stakes(s, ax, ay, bx, by, h = 0.24, step = 0.085, c = '#8a6238') { // palissade van gepunte palen
  const L = Math.hypot(bx - ax, by - ay); const n = Math.max(1, Math.round(L / step));
  for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n; const y = ay + ((by - ay) * k) / n; const q = h + ((k * 7) % 3) * 0.012; s.cyl(x, y, step * 0.5, 0, q, pole(c)); s.cone(x, y, step * 0.5, q, q + 0.05, plain('#c29a62')); }
}
function boards(s, x0, y0, x1, y1, z = 0.018) { s.box(x0, y0, 0, x1, y1, z, { k: 'clap', c: rgb('#a07a4e') }); } // plankenpad
function runestone(s, x, y, h = 0.36, w = 0.11, face = 'y', o = {}) {
  const m = { k: 'rune', c: rgb(o.c || '#918d84'), c2: rgb(o.c2 || '#b03a26'), lit: o.lit }; const t = 0.03; const N = (a, b, z, d) => (face === 'y' ? [a, b, z, d] : [b, a, z, d]);
  const cx = face === 'y' ? x : y; const cy = face === 'y' ? y : x; const q = 0.55;
  const bb = face === 'y' ? [x - w, y - t, 0, x + w, y + t, h] : [x - t, y - w, 0, x + t, y + w, h];
  s.poly([N(1, 0, 0.04, cx + w), N(-1, 0, 0.04, -cx + w), N(1, 0, q, cx + w * 0.72 + q * h * 0.86), N(-1, 0, q, -cx + w * 0.72 + q * h * 0.86), N(0, 1, 0.06, cy + t), N(0, -1, 0.06, -cy + t), [0, 0, -1, 0], [0, 0, 1, h]], bb, m);
}
function stockfish(s, x, y, along = 'x', n = 5, len = 0.36, h = 0.3) { // droogrek met vis
  const P = (a, b, z) => (along === 'x' ? [x + a, y + b, z] : [x + b, y + a, z]);
  for (const e of [-1, 1]) for (const d of [-1, 1]) s.cap(P(e * len / 2, d * 0.06, 0), P(e * len / 2, 0, h), 0.011, wood('#6b4a2e'));
  s.cap(P(-len / 2 - 0.03, 0, h), P(len / 2 + 0.03, 0, h), 0.011, wood('#7c5836'));
  for (let i = 0; i < n; i++) { const a = -len / 2 + (len * (i + 0.5)) / n; s.rcone(P(a, 0.012, h - 0.015), P(a, 0.012, h - 0.13), 0.017, 0.006, { k: 'plain', c: rgb(i % 2 ? '#cfc4a6' : '#b9ae92') }); }
}
function firewood(s, x, y, along = 'x', n = 3, len = 0.16) { // gestapeld brandhout: ronde uiteinden
  for (let k = 0; k < n; k++) for (let i = 0; i < 4 - (k % 2); i++) { const a = -0.075 + i * 0.05 + (k % 2) * 0.025; const z = 0.026 + k * 0.044; if (along === 'x') s.hcyl('y', x + a, z, 0.025, y - len / 2, y + len / 2, K.mat.logs('#9a6e40')); else s.hcyl('x', y + a, z, 0.025, x - len / 2, x + len / 2, K.mat.logs('#9a6e40')); }
}
function campfire(s, x, y, k = 1) { // vuurkuil met keien
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; s.ell(x + Math.cos(a) * 0.075 * k, y + Math.sin(a) * 0.075 * k, 0.012, 0.026 * k, 0.026 * k, 0.024 * k, K.mat.rock('#8f8a80')); }
  for (const a of [0.4, 1.7, 2.9]) s.cap([x - Math.cos(a) * 0.05 * k, y - Math.sin(a) * 0.05 * k, 0.015], [x + Math.cos(a) * 0.035 * k, y + Math.sin(a) * 0.035 * k, 0.05 * k], 0.012 * k, wood('#5a3a22'));
  flame(s, x, y, 0.015, k);
}
// drakenvaandel aan een gesneden paal
function banner(s, x, y, h = 0.62, c = C.red, face = 'y', g = false) {
  s.cyl(x, y, 0.013, 0, h, wood('#5a3c24')); s.ell(x, y, h + 0.012, 0.018, 0.018, 0.022, g ? gold() : iron());
  if (face === 'y') { s.box(x - 0.005, y - 0.007, h - 0.05, x + 0.15, y + 0.007, h - 0.036, wood('#5a3c24')); K.bannerPlate(s, 'y', y - 0.004, x + 0.016, x + 0.146, h - 0.33, h - 0.05, 0.008, K.mat.banner(c), 0.3); }
  else { s.box(x - 0.007, y - 0.005, h - 0.05, x + 0.007, y + 0.15, h - 0.036, wood('#5a3c24')); K.bannerPlate(s, 'x', x - 0.004, y + 0.016, y + 0.146, h - 0.33, h - 0.05, 0.008, K.mat.banner(c), 0.3); }
}
function lantern(s, x, y, h = 0.3) { // paal met een drakenkop die een lantaarn draagt
  s.cyl(x, y, 0.013, 0, h, wood('#4a3220')); s.cap([x, y, h], [x + 0.05, y + 0.02, h + 0.02], 0.009, wood('#4a3220'));
  s.box(x + 0.032, y + 0.002, h - 0.055, x + 0.068, y + 0.038, h, fire('#ffd27a')); s.hip(x + 0.026, y - 0.004, x + 0.074, y + 0.044, h, 0.025, iron('#3a3c40'), 0);
}
// Langschip langs x (al = 'x') of y: slanke romp met opstaande stevens, drakenkop, schilden, een gestreept zeil
function longship(s, cx, cy, al, L, o = {}) {
  const z = o.z || 0; const w = o.w || L * 0.2; const X = al === 'x'; const H = o.h || 0.13;
  const P = (a, b, q) => (X ? [cx + a, cy + b, z + q] : [cx + b, cy + a, z + q]);
  const N = (na, nb, nz, d) => (X ? [na, nb, nz, d + na * cx + nb * cy + nz * z] : [nb, na, nz, d + na * cy + nb * cx + nz * z]);
  const bb = (la, lb, q) => { const p = P(-la, -lb, 0); const r = P(la, lb, q); return [p[0], p[1], p[2], r[0], r[1], r[2]]; };
  const hull = (la, lb, z0, z1, m) => s.poly([[0, 0, -1, -(z + z0)], [0, 0, 1, z + z1], N(0, 1, -0.55, lb - 0.55 * z1), N(0, -1, -0.55, lb - 0.55 * z1),
    N(lb / (la * 0.62), 1, -0.4, lb * 1.6 - 0.4 * z1), N(-lb / (la * 0.62), 1, -0.4, lb * 1.6 - 0.4 * z1), N(lb / (la * 0.62), -1, -0.4, lb * 1.6 - 0.4 * z1), N(-lb / (la * 0.62), -1, -0.4, lb * 1.6 - 0.4 * z1)], bb(la, lb, z1), m);
  const hm = { k: 'clap', c: rgb(o.c || '#8a5f38') };
  hull(L / 2, w / 2, -0.01, H, hm);
  hull(L / 2 - 0.05, w / 2 - 0.018, H - 0.03, H + 0.004, plain('#4a3420'));
  for (const b of [-0.22, 0, 0.22]) { const p = P(b * L - 0.012, -w * 0.4, H); const q = P(b * L + 0.012, w * 0.4, H + 0.014); s.box(p[0], p[1], p[2], q[0], q[1], q[2], wood('#a07a4e')); } // banken
  const sm = o.g ? gold() : wood(o.c || '#7a5230'); const e = L / 2; const v = o.dir || 1; // v = kant van de drakenkop
  for (const sg of [-1, 1]) { // stevens
    s.rcone(P(sg * (e - 0.1), 0, H * 0.45), P(sg * (e - 0.01), 0, H * 0.95), 0.03, 0.026, sm);
    s.rcone(P(sg * (e - 0.01), 0, H * 0.95), P(sg * (e + 0.03), 0, H + 0.1), 0.026, 0.02, sm);
  }
  const d = P(v, 0, 0); const f = P(v * (e + 0.03), 0, H + 0.09); dragon(s, f[0], f[1], f[2], d[0] - cx, d[1] - cy, 0.62, sm, o.g ? gold() : wood(C.red));
  const t = P(-v * (e + 0.05), 0, H + 0.13); s.rcone(P(-v * (e + 0.03), 0, H + 0.1), t, 0.02, 0.026, sm); // krul achteraan
  if (o.shields !== false) { const n = Math.floor((L * 0.62) / 0.085); for (let i = 0; i < n; i++) { const a = -L * 0.29 + i * 0.085; const p = P(a, w / 2 - 0.01, H - 0.012); shield(s, X ? 'y' : 'x', X ? p[1] : p[0], X ? p[0] : p[1], p[2], 0.034, i, o.g); } }
  if (o.mast) {
    const h = o.mast; s.cyl(cx, cy, 0.013, z, z + h, wood('#6b4a2c'));
    const y0 = P(0.012, -h * 0.34, h * 0.9); const y1 = P(0.012, h * 0.34, h * 0.9); s.cap(y0, y1, 0.009, wood('#6b4a2c'));
    if (o.sail) { const p = P(0.02, -h * 0.32, h * 0.36); const q = P(0.032, h * 0.32, h * 0.9); s.box(Math.min(p[0], q[0]), Math.min(p[1], q[1]), p[2], Math.max(p[0], q[0]), Math.max(p[1], q[1]), q[2], { k: 'cloth', c: rgb(o.sail), c2: rgb(C.white), sw: 0.055 }); }
    else { const p = P(0, -h * 0.3, h * 0.87); const q = P(0, h * 0.3, h * 0.87); s.cap([p[0], p[1], p[2]], [q[0], q[1], q[2]], 0.02, { k: 'cloth', c: rgb(C.white), c2: rgb(C.red), sw: 0.05 }); }
  }
}
const birch = (s, x, y, k = 0.7) => plant.birch(s, x, y, k);
const spruce = (s, x, y, k = 0.6) => plant.spruce(s, x, y, k);
function flowers(s, x, y, i = 0) { plant.bush(s, x, y, 0.05, '#5d8038'); for (const [dx, dy, dz] of [[-0.03, 0.03, 0.05], [0.03, 0.03, 0.06], [0.01, 0.05, 0.035], [0.05, -0.01, 0.045]]) s.ell(x + dx, y + dy, dz, 0.013, 0.013, 0.012, plain(['#e8c33a', '#f2ece0', '#c8506a'][i % 3])); }

// Langhuis: stenen voet, wand, gebogen (bow > 0) of recht dak, windveren, nokbalk en koppen
// o: wall, roof, side, z0 (voet), h, rh, bow, oh, oa, trim, frieze, barge, cross, ridge, heads ('wood' | 'red' | 'gold'), hk
function hall(s, x0, y0, x1, y1, along, o) {
  const zb = o.z0 ?? 0.05; const bow = o.bow || 0; const X = along === 'x'; const oh = o.oh ?? 0.07; const oa = o.oa ?? 0.035;
  const side = o.side || (o.wall === 'log' ? wood('#8a6238') : o.wall === 'daub' ? wood(C.tar) : o.wall === 'stone' ? wood(C.tar) : wood(o.wall));
  if (zb > 0.01) foot(s, x0, y0, x1, y1, zb, o.foot);
  const r = curved(s, x0, y0, x1, y1, o.h, o.rh, along, roofM(o.roof, side), bow, oh, oa);
  if (bow > 0) {
    const w = (X ? y1 - y0 : x1 - x0) / 2; const a0 = X ? x0 : y0; const a1 = X ? x1 : y1;
    bowWall(s, r, w, a0, a1, zb, o.h + 0.01, o.wall === 'log' ? K.mat.logs('#94683a') : o.wall === 'stone' ? dry() : wood(o.wall), bow, o.rh);
  } else wall(s, o.wall, x0, y0, x1, y1, zb, o.h + 0.005, { trim: o.trim, frieze: o.frieze, fc: o.fc, c: o.c });
  if (o.roof === 'turf') for (const sg of [-1, 1]) { // rondhout dat de zoden tegenhoudt
    const e = r.hw(r.ac) - 0.012; if (bow > 0) { const p = (a) => r.pt(a, r.bc + sg * (r.hw(a) - 0.012), o.h + 0.006); const v = [-1, -0.65, -0.225, 0.225, 0.65, 1].map((t) => r.ac + t * r.La); for (let i = 0; i < 5; i++) s.cap(p(v[i]), p(v[i + 1]), 0.014, wood('#7a5836')); } else s.cap(r.pt(r.a0, r.bc + sg * e, o.h + 0.006), r.pt(r.a1, r.bc + sg * e, o.h + 0.006), 0.014, wood('#7a5836'));
  }
  if (o.barge !== null) barge(s, r, o.barge || wood(C.tarD), o.bd || 0.036, o.cross || 0);
  if (o.ridge !== null) ridge(s, r, o.ridge || wood(o.roof === 'thatch' ? '#7a5a34' : '#4a3422'), o.rr || 0.016);
  if (o.heads) { const g = o.heads === 'gold'; ridgeDragons(s, r, o.hk || 0.8, g ? gold() : wood(o.heads === 'red' ? C.red : '#6e4a2a'), g ? gold() : wood(o.heads === 'red' ? '#d9a83a' : C.red)); }
  r.zb = zb; return r;
}
// smook-gat: een klein dakje op de nok
function smokeHole(s, r, a = r.ac, m = null) { const p = r.pt(a, r.bc, r.rz(a)); const w = r.X ? [0.06, 0.05] : [0.05, 0.06]; s.box(p[0] - w[0], p[1] - w[1], p[2] - 0.05, p[0] + w[0], p[1] + w[1], p[2] + 0.02, plain('#241a14')); s.gable(p[0] - w[0], p[1] - w[1], p[0] + w[0], p[1] + w[1], p[2] + 0.02, 0.04, r.X ? 'x' : 'y', m || wood(C.tar), 0.015); return [p[0], p[1], p[2] + 0.05]; }
// portiek: een puntgeveltje op twee gesneden palen voor een deur (face y of x)
function porch(s, face, c, a, z, w, h, d, roof, o = {}) {
  const F = face === 'y' ? s : flip(s);
  const pm = o.pm || carve('#4a3020', o.g ? '#e9b63a' : '#c98a3c', o.g);
  for (const sg of [-1, 1]) F.box(a + sg * w / 2 - 0.017, c + d - 0.034, 0, a + sg * w / 2 + 0.017, c + d, z + h, pm);
  const r = curved(F, a - w / 2, c - (o.in ?? 0.06), a + w / 2, c + d, z + h, o.rh || w * 0.62, 'y', roofM(roof, wood(o.side || C.tar)), 0, 0.045, 0.02);
  barge(F, r, o.barge || wood(C.red), 0.03, o.cross ?? 0.03, [1]);
  if (o.heads) ridgeDragons(F, r, o.hk || 0.6, o.heads === 'gold' ? gold() : wood('#6e4a2a'), o.heads === 'gold' ? gold() : wood(C.red), [1]);
  return r;
}

// ---------- huis (1x1) ----------
// drie soorten: 0 Faluns rood met een dak van graszoden, 1 blokhut met honingkleurige stammen en houten spanen, 2 vakwerk
// met een steil rieten dak. 1 klein en laag; 2 stenen voet en een windveer; 3 een portiek met snijwerk, schilden; 4 een
// verdieping of aanbouw en drakenkoppen; 5 verguld snijwerk, brandende lantaarn.
function house(s, st, L, variant = 0) {
  const v = ((variant % 3) + 3) % 3; const A = {};
  if (v === 0) { // langhuis met graszoden, nok langs x
    const w = [0, 0.36, 0.41, 0.42, 0.44, 0.45][L]; const h = [0, 0.2, 0.25, 0.28, 0.3, 0.33][L]; const y0 = -0.36; const y1 = [0, 0.1, 0.13, 0.14, 0.14, 0.15][L];
    const zb = L <= 1 ? 0.02 : 0.06; const red = L <= 1 ? '#7a5a3c' : C.red;
    const r = hall(s, -w, y0, w, y1, 'x', { wall: red, roof: 'turf', z0: zb, h, rh: [0, 0.3, 0.34, 0.37, 0.4, 0.42][L], bow: 0.16, oh: 0.06, barge: L >= 3 ? carve('#4a3020', L >= 5 ? '#f0c04a' : '#b98a4e', L >= 5) : wood(L <= 1 ? C.tar : C.white), bd: L >= 3 ? 0.045 : 0.03, heads: L >= 4 ? (L >= 5 ? 'gold' : 'wood') : null, hk: 0.62 });
    const yw = y1;
    portal(s, 'y', yw, L >= 3 ? 0.02 : -0.12, zb, 0.12, L <= 1 ? 0.16 : 0.2, { m: L >= 3 ? carve() : wood(C.white), t: L >= 3 ? 0.028 : 0.016, door: '#4a3a2a' });
    if (L >= 2) { win(s, 'y', yw, -0.26, zb + 0.08, 0.09, 0.09, { shut: L >= 3 ? C.blue : null }); win(s, 'y', yw, 0.26, zb + 0.08, 0.09, 0.09, { shut: L >= 3 ? C.blue : null }); } else win(s, 'y', yw, 0.16, zb + 0.07, 0.08, 0.07, { frame: '#5a4028' });
    win(s, 'x', w, (y0 + y1) / 2, L >= 4 ? h + 0.03 : zb + 0.09, 0.09, 0.1, L <= 1 ? { frame: '#5a4028' } : {});
    win(s, 'x', -w, (y0 + y1) / 2, zb + 0.09, 0.09, 0.1, { back: true, ...(L <= 1 ? { frame: '#5a4028' } : {}) }); win(s, 'y', y0, 0.1, zb + 0.08, 0.09, 0.09, { back: true, ...(L <= 1 ? { frame: '#5a4028' } : {}) });
    if (L >= 3) porch(s, 'y', yw, 0.02, 0, 0.22, zb + 0.24, 0.13, 'turf', { g: L >= 5, side: C.red, barge: carve('#4a3020', '#b98a4e', L >= 5) });
    if (L >= 4) { shield(s, 'x', w, -0.28, zb + 0.13, 0.05, 0, L >= 5); shield(s, 'x', w, 0.06, zb + 0.13, 0.05, 1, L >= 5); }
    A.smoke = smokeHole(s, r, -0.12);
    if (L <= 2) firewood(s, 0.3, 0.3, 'x', 2 + (L > 1)); else { firewood(s, 0.36, 0.36, 'x', 3, 0.14); flowers(s, -0.2, 0.26, 0); }
    if (L >= 4) wattle(s, -0.46, 0.46, -0.16, 0.46, 0.11);
    if (L >= 5) { lantern(s, 0.16, 0.42, 0.3); flowers(s, -0.36, 0.3, 2); }
  } else if (v === 1) { // blokhut, voorgevel naar links (+y), nok langs y
    const w = [0, 0.26, 0.29, 0.31, 0.33, 0.34][L]; const y0 = [0, -0.34, -0.38, -0.4, -0.42, -0.42][L]; const y1 = 0.14; const zb = L <= 1 ? 0.03 : 0.07;
    const two = L >= 4; const h1 = zb + [0, 0.2, 0.24, 0.27, 0.24, 0.26][L]; const h = two ? h1 + 0.2 : h1; const logc = L >= 3 ? '#b07c46' : '#94683a'; const q = two ? 0.045 : 0;
    foot(s, -w, y0, w, y1, zb);
    wall(s, 'log', -w, y0, w, y1, zb, h1, { c: logc });
    if (two) { s.box(-w - q - 0.01, y0 - q, h1 - 0.012, w + q + 0.01, y1 + q, h1 + 0.016, carve('#4a3020', L >= 5 ? '#f0c04a' : '#b98a4e', L >= 5)); wall(s, C.ochre, -w - q, y0 - q * 0.6, w + q, y1 + q, h1 + 0.016, h, { trim: C.white, tr: 0.012 }); }
    const kind = L <= 1 ? 'honey' : L <= 3 ? 'shake' : 'red';
    const r = curved(s, -w - q, y0 - q * 0.6, w + q, y1 + q, h - 0.005, [0, 0.26, 0.31, 0.34, 0.36, 0.38][L], 'y', roofM(kind, two ? wood(C.ochre) : wood('#a87440')), 0.08, 0.06, 0.05);
    barge(s, r, L >= 3 ? wood(C.white) : wood(C.tar), 0.032, L >= 2 ? 0.05 : 0); ridge(s, r, wood(L >= 4 ? C.redD : '#4a3422'), 0.014);
    if (L >= 5) ridgeDragons(s, r, 0.6, gold(), gold(), [1]);
    portal(s, 'y', y1, -0.08, zb, 0.12, 0.2, { m: L >= 3 ? carve() : wood(C.tarD), t: L >= 3 ? 0.026 : 0.016, door: L >= 3 ? '#3f5f58' : '#5a3a22', arch: L >= 3 && !two ? 0.06 : 0 });
    win(s, 'y', y1, 0.16, zb + 0.09, 0.09, 0.1, { frame: L >= 2 ? C.white : '#5a4028', shut: L >= 3 ? C.redD : null }); win(s, 'x', w, -0.14, zb + 0.09, 0.1, 0.1, { frame: L >= 2 ? C.white : '#5a4028', shut: L >= 3 ? C.redD : null });
    win(s, 'x', -w, -0.14, zb + 0.09, 0.1, 0.1, { back: true, frame: L >= 2 ? C.white : '#5a4028' }); win(s, 'y', y0, 0, zb + 0.09, 0.1, 0.1, { back: true, frame: L >= 2 ? C.white : '#5a4028' });
    if (two) { for (const a of [-0.17, 0.05]) win(s, 'y', y1 + q, a, h1 + 0.06, 0.09, 0.1, {}); for (const a of [-0.28, -0.04]) win(s, 'x', w + q, a, h1 + 0.06, 0.09, 0.1); win(s, 'x', -w - q, -0.16, h1 + 0.06, 0.09, 0.1, { back: true }); win(s, 'y', y0 - q * 0.6, 0, h1 + 0.06, 0.09, 0.1, { back: true }); }
    win(s, 'y', y1 + q + 0.002, 0, h + 0.05, 0.07, 0.08, { frame: L >= 2 ? C.white : '#5a4028', sill: false });
    // schouw van keien opzij
    const cx = -w - 0.05; const cz = r.top + 0.02; batter(s, cx - 0.07, -0.2, cx + 0.07, -0.06, 0, cz * 0.55, 0.012, 0.012, dry('#8f8a80')); s.box(cx - 0.05, -0.18, cz * 0.55, cx + 0.05, -0.08, cz, dry('#8f8a80'));
    A.smoke = [cx, -0.13, cz + 0.02];
    s.box(-0.18, y1 + 0.02, 0, 0.03, y1 + 0.1, zb * 0.5, dry());
    if (L >= 3) { stockfish(s, 0.26, 0.38, 'x', 4, 0.26, 0.24); flowers(s, 0.17, 0.22, 1); } else firewood(s, 0.3, 0.3, 'x', 2);
    if (L >= 4) shield(s, 'y', y1, -0.24, zb + 0.13, 0.05, 2, L >= 5);
    if (L >= 5) lantern(s, -0.3, 0.42, 0.3);
  } else { // vakwerk met een steil rieten dak, nok langs x, eronder een stal of aanbouw
    const w = [0, 0.33, 0.37, 0.39, 0.4, 0.41][L]; const y0 = -0.36; const y1 = 0.1; const zb = L <= 1 ? 0.02 : 0.06; const h = [0, 0.19, 0.24, 0.27, 0.3, 0.33][L];
    const r = hall(s, -w, y0, w, y1, 'x', { wall: L <= 1 ? '#8f6d49' : 'daub', roof: 'thatch', z0: zb, h, rh: [0, 0.36, 0.4, 0.44, 0.46, 0.48][L], oh: 0.075, oa: 0.05, barge: wood(L >= 3 ? C.blue : C.tar), bd: 0.03, cross: L >= 2 ? 0.05 : 0, side: L <= 1 ? wood('#8f6d49') : wood(L >= 3 ? C.blue : '#7a5a3c'), heads: L >= 5 ? 'gold' : null, hk: 0.6 });
    portal(s, 'y', y1, 0.12, zb, 0.12, 0.19, { m: L >= 3 ? carve(C.blue, L >= 5 ? '#f0c04a' : C.white, L >= 5) : wood(C.tarD), t: L >= 3 ? 0.028 : 0.016, door: C.redD });
    win(s, 'y', y1, -0.2, zb + 0.09, 0.09, 0.09, { frame: L >= 2 ? C.white : '#5a4028', shut: L >= 3 ? C.blue : null }); win(s, 'x', w, -0.13, zb + 0.09, 0.1, 0.1, { frame: L >= 2 ? C.white : '#5a4028' });
    win(s, 'x', -w, -0.13, zb + 0.09, 0.1, 0.1, { back: true }); win(s, 'y', y0, 0, zb + 0.09, 0.1, 0.09, { back: true });
    if (L >= 2) win(s, 'x', w + 0.05, -0.13, h + 0.06, 0.08, 0.09, { sill: false });
    A.smoke = smokeHole(s, r, 0.1, L >= 4 ? wood(C.red) : null);
    if (L >= 3) { // aanbouw met graszoden links vooraan
      const r2 = hall(s, -0.38, 0.0, -0.12, 0.34, 'y', { wall: C.blue, roof: 'turf', z0: 0.05, h: 0.2, rh: 0.17, oh: 0.045, oa: 0.03, trim: C.white, barge: wood(C.white), bd: 0.026 });
      win(s, 'y', 0.34, -0.25, 0.09, 0.09, 0.09); void r2;
    } else { s.box(-0.36, 0.2, 0, -0.16, 0.36, 0.12, K.mat.hay()); s.ell(-0.26, 0.28, 0.12, 0.1, 0.08, 0.06, K.mat.hay()); }
    if (L >= 4) { shield(s, 'y', y1, 0.27, zb + 0.13, 0.05, 1, L >= 5); shield(s, 'x', w, 0.02, zb + 0.14, 0.045, 0, L >= 5); wattle(s, 0.2, 0.44, 0.47, 0.44, 0.11); wattle(s, 0.47, 0.2, 0.47, 0.44, 0.11); K.barrel(s, 0.38, 0.3); }
    else K.barrel(s, 0.34, 0.24);
    if (L >= 3) flowers(s, 0.02, 0.2, 2);
    if (L >= 5) lantern(s, 0.06, 0.42, 0.3);
  }
  return A;
}

// ---------- kazerne (2x2): schildenhal ----------
// 1 een lage hal met graszoden en een oefenplaats; 2 stenen voet, schilden aan de wand; 3 een schildenrand en een
// omgekeerd schip als wapenschuur; 4 een portiek met drakenkoppen, palissade en vaandels; 5 Walhalla: een dak van gouden
// schilden.
function barracks(s, st, L) {
  K.ground(s, -0.98, -0.98, 0.98, 0.98, C.yard);
  const x0 = -0.92; const x1 = L >= 3 ? 0.42 : 0.3; const y0 = -0.92; const y1 = -0.2; const h = [0, 0.32, 0.38, 0.42, 0.46, 0.5][L]; const zb = L >= 2 ? 0.08 : 0.03; const g = L >= 5;
  const r = hall(s, x0, y0, x1, y1, 'x', { wall: L <= 1 ? '#8a6644' : L <= 3 ? '#6b4a30' : C.redD, roof: L <= 1 ? 'turf' : L <= 3 ? 'shake' : g ? 'royal' : 'tar', z0: zb, h, rh: [0, 0.42, 0.5, 0.54, 0.58, 0.6][L], bow: 0.2, oh: 0.09, oa: 0.06,
    barge: L >= 3 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(C.tar), bd: 0.06, heads: L >= 2 ? (g ? 'gold' : L >= 4 ? 'red' : 'wood') : null, hk: L >= 3 ? 1.1 : 0.9, rr: 0.02 });
  portal(s, 'y', y1, -0.25, zb, 0.2, 0.28, { t: 0.04, d: 0.04, m: carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g), door: '#5a3a22' });
  if (L >= 4) porch(s, 'y', y1, -0.25, 0, 0.4, zb + 0.36, 0.2, g ? 'royal' : 'tar', { rh: 0.26, heads: g ? 'gold' : 'wood', hk: 0.8, g, side: C.redD, barge: carve('#4a3020', '#b98a4e', g) });
  if (L >= 2) { shieldRow(s, 'y', y1, x0 + 0.1, -0.48, zb + 0.2, 0.055, 0.125, g); shieldRow(s, 'y', y1, 0.0, x1 - 0.06, zb + 0.2, 0.055, 0.125, g, 3); }
  if (L >= 3) shieldRow(s, 'x', x1, -0.8, -0.3, zb + 0.2, 0.055, 0.125, g, 1);
  else win(s, 'x', x1, -0.56, zb + 0.12, 0.12, 0.12);
  win(s, 'x', x1 + 0.06, -0.56, h + 0.1, 0.12, 0.14, { sill: false, frame: '#8a6238' });
  win(s, 'x', x0, -0.56, zb + 0.12, 0.12, 0.12, { back: true }); for (const a of [-0.6, 0]) win(s, 'y', y0, a, zb + 0.12, 0.12, 0.12, { back: true });
  s.box(-0.4, y1 + 0.02, 0, -0.1, y1 + 0.1, zb * 0.5, dry());
  const smoke = smokeHole(s, r, -0.52);
  // oefenplaats
  K.trainingDummy(s, 0.42, 0.52); if (L >= 2) K.trainingDummy(s, 0.42, 0.8);
  K.weaponRack(s, -0.86, 0.28, 0.26);
  const F = [[0.2, 0.5, 'sword', 3], [-0.5, 0.45, 'axe', 1], [-0.2, 0.62, 'sword', 5]];
  F.slice(0, Math.min(3, L)).forEach(([x, y, w, f], i) => K.fig(s, x, y, { body: ['#8e3a2a', '#4f6f6a', '#b08a3a'][i], leg: '#4a3a2a', look: L >= 3 ? 'huskarl' : undefined, armor: L >= 3, weapon: w === 'axe' ? 'tool' : w, tool: 'axe', team: C.red }, 'atk', f));
  if (L >= 3) { // omgekeerd schip op keien: de wapenschuur
    const m = { k: 'clap', c: rgb('#8a5f38') };
    s.box(0.6, -0.86, 0, 0.92, -0.2, 0.14, dry());
    const q = curved(s, 0.6, -0.86, 0.92, -0.2, 0.14, 0.26, 'y', m, 0.34, 0.03, 0.06); ridge(s, q, wood('#5a3a22'), 0.018, 0.03);
    s.win('y', -0.2, 0.7, 0.82, 0.02, 0.2, K.mat.door('#4a3220')); dragon(s, 0.76, -0.12, q.rz(-0.14) + 0.0, 0, 1, 0.8, wood('#6e4a2a'), wood(C.red));
  } else K.logPile(s, 0.65, -0.7, 3);
  if (L >= 4) { stakes(s, -0.95, -0.12, -0.95, 0.95, 0.24); stakes(s, -0.89, 0.95, -0.1, 0.95, 0.24); stakes(s, 0.2, 0.95, 0.95, 0.95, 0.24); banner(s, -0.62, 0.0, 0.66, C.red, 'y', g); banner(s, 0.1, 0.0, 0.66, C.red, 'y', g); }
  else if (L >= 2) { wattle(s, -0.95, 0.95, -0.1, 0.95); wattle(s, 0.2, 0.95, 0.95, 0.95); }
  campfire(s, 0.76, 0.2, L >= 4 ? 1.1 : 0.9);
  const f = r.pt(-0.7, r.bc, r.rz(-0.7)); return { flag: K.flagPole(s, f[0], f[1], f[2] - 0.04, 0.4), smoke, glow: [0.76, 0.2, 0.08] };
}

// ---------- schietbaan (2x2) ----------
// een blauwgroene hal opzij, open naar de baan; doelen van stro en een beer; 1 een afdak; 2 geverfde hal; 3 een
// uitkijkplatform met een schutter; 4 een aarden wal met gepunte palen; 5 gouden schijven en vaandels.
function range(s, st, L) {
  K.ground(s, -0.98, -0.98, 0.98, 0.98, '#93925a'); s.box(-0.3, -0.7, 0.004, 0.72, 0.74, 0.014, dirt('#b19a6e'));
  const x0 = -0.92; const x1 = -0.42; const y0 = -0.92; const y1 = 0.42; const h = [0, 0.3, 0.36, 0.38, 0.42, 0.44][L]; const zb = L >= 3 ? 0.07 : 0.03; const g = L >= 5; const col = L <= 1 ? '#8a6644' : C.green;
  foot(s, x0, y0, x1, y1, zb);
  for (const b of [[x0, y0, x0 + 0.04, y1], [x0, y0, x1, y0 + 0.04], [x0, y1 - 0.04, x1, y1]]) s.box(b[0], b[1], zb, b[2], b[3], h, wood(col)).fc = 1;
  s.box(x0 + 0.03, y0 + 0.03, zb, x1, y1 - 0.03, zb + 0.004, dirt('#8a7250')); s.box(x0 + 0.04, y0 + 0.05, h - 0.1, x0 + 0.05, y1 - 0.05, h - 0.04, plain('#2c2018'));
  for (const y of [y0 + 0.02, -0.47, -0.02, y1 - 0.02]) { s.box(x1 - 0.036, y - 0.018, zb, x1, y + 0.018, h, L >= 3 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(C.tar)); }
  s.box(x1 - 0.03, y0, h - 0.045, x1 + 0.006, y1, h + 0.004, wood(L >= 2 ? C.white : C.tar));
  const r = curved(s, x0, y0, x1, y1, h, [0, 0.34, 0.38, 0.4, 0.44, 0.46][L], 'y', roofM(L <= 1 ? 'thatch' : L <= 3 ? 'thatch' : 'blue', wood(col)), 0.14, 0.08, 0.05);
  barge(s, r, L >= 3 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(L >= 2 ? C.white : C.tar), 0.045, L >= 2 ? 0.05 : 0); ridge(s, r, wood(L <= 3 ? '#7a5a34' : '#3a4a52'), 0.018);
  if (L >= 4) ridgeDragons(s, r, 0.85, g ? gold() : wood('#6e4a2a'), g ? gold() : wood(C.red));
  win(s, 'y', y1, -0.67, zb + 0.12, 0.12, 0.12, { shut: L >= 3 ? C.redD : null }); win(s, 'y', y1 + 0.05, -0.67, h + 0.1, 0.09, 0.1, { sill: false });
  // bogen en pijlen in de hal
  for (const y of [-0.7, -0.25, 0.2]) { s.cap([x0 + 0.06, y - 0.05, zb + 0.08], [x0 + 0.06, y + 0.05, zb + 0.28], 0.007, wood('#b08a4a')); s.cyl(x0 + 0.1, y + 0.1, 0.028, zb, zb + 0.12, wood('#6b4a30')); }
  // doelen: graszodenwal met schijven
  const ty = [-0.45, -0.15, 0.15, 0.45, -0.62].slice(0, Math.min(4, L + 1));
  batter(s, 0.8, -0.72, 0.96, 0.76, 0, L >= 4 ? 0.26 : 0.2, 0.05, 0.02, { k: 'turf', c: rgb(C.grass), fl: 0.05 });
  ty.forEach((y, k) => { s.box(0.74, y - 0.09, 0, 0.8, y + 0.09, 0.22, K.mat.hay()); s.hcyl('x', y, 0.12, 0.072, 0.725, 0.742, g && k === 0 ? gold() : { k: 'target', cy: y, cz: 0.12, r: 0.072 }); });
  if (L >= 4) stakes(s, 0.93, -0.72, 0.93, 0.76, 0.4);
  // schijven op een schraag achteraan (naar de kijker toe)
  for (const x of [-0.12, 0.26, 0.6].slice(0, L >= 3 ? 3 : 2)) { for (const d of [-0.055, 0.055]) s.cap([x + d, -0.86, 0], [x + d * 0.5, -0.82, 0.25], 0.009, wood('#6b4523')); s.hcyl('y', x, 0.15, 0.07, -0.82, -0.795, { k: 'target', cx: x, cy: 0, cz: 0.15, r: 0.07 }); }
  [[-0.26, 0.22, 6], [-0.26, -0.12, 3], [-0.26, -0.46, 7]].slice(0, Math.min(3, L)).forEach(([x, y, f], i) => K.fig(s, x, y, { body: ['#5d7a52', '#8e3a2a', '#b08a3a'][i], leg: '#4a3a2a', weapon: 'bow', hat: '#4a3a2a', kit: L >= 4 ? 'L' : '' }, 'atk', f));
  if (L >= 3) { // platform op palen met een schutter
    const cx = 0.08; const cy = 0.78; const H = 0.36;
    for (const [a, b] of [[-0.12, -0.1], [0.12, -0.1], [-0.12, 0.1], [0.12, 0.1]]) s.cyl(cx + a, cy + b, 0.017, 0, H + 0.12, K.mat.logs('#7a5836'));
    s.box(cx - 0.15, cy - 0.13, H - 0.025, cx + 0.15, cy + 0.13, H, wood('#a07a4e')); s.box(cx - 0.14, cy + 0.1, H + 0.09, cx + 0.14, cy + 0.115, H + 0.11, wood('#7a5836')); s.box(cx - 0.14, cy - 0.115, H + 0.09, cx + 0.14, cy - 0.1, H + 0.11, wood('#7a5836'));
    shield(s, 'y', cy + 0.115, cx - 0.07, H + 0.06, 0.05, 0, g); shield(s, 'y', cy + 0.115, cx + 0.07, H + 0.06, 0.05, 2, g);
    s.box(cx - 0.02, cy - 0.02, 0, cx + 0.02, cy + 0.02, H, wood('#7a5836'));
  } else K.sacks(s, 0.1, 0.84);
  if (L >= 2) wattle(s, -0.92, 0.92, -0.2, 0.92); if (L >= 2) wattle(s, 0.34, 0.92, 0.92, 0.92);
  if (L >= 4) { banner(s, -0.34, 0.6, 0.66, C.green, 'y', g); birch(s, -0.72, 0.68, 0.75); } else if (L >= 2) spruce(s, -0.72, 0.68, 0.55);
  if (g) { banner(s, 0.5, 0.84, 0.66, C.green, 'y', true); lantern(s, -0.3, 0.76, 0.32); }
  const f = r.pt(y0 + 0.12, r.bc, r.rz(y0 + 0.12)); return { flag: K.flagPole(s, f[0], f[1], f[2] - 0.04, 0.36) };
}

// ---------- stal (2x2): boerderij met een rij graszodengevels ----------
// 1 één gevel met een wei; 2 twee; 3 drie gevels in verschillende kleuren, een drinkbak; 4 vier gevels, een ruiter en een
// hooirek; 5 gouden drakenkoppen, een ruiter in volle uitrusting, berken.
function stable(s, st, L) {
  K.ground(s, -0.98, -0.98, 0.98, 0.98, '#8f9a55'); s.box(-0.5, -0.12, 0.004, 0.5, 0.9, 0.013, dirt('#a48c62'));
  const n = [0, 2, 3, 3, 4, 4][L]; const W = 0.44; const cols = L <= 1 ? ['#8a6644', '#7a5a3c'] : [C.red, C.ochre, '#5a7f8a', C.white]; const h = L >= 3 ? 0.3 : 0.25; const zb = L >= 3 ? 0.06 : 0.03; let r0 = null; const g = L >= 5;
  for (let i = 0; i < n; i++) {
    const a = -0.92 + i * W; const y1 = i % 2 ? -0.24 : -0.16; const hh = h + (i % 2 ? 0.02 : 0);
    const r = hall(s, a + 0.02, -0.92, a + W - 0.02, y1, 'y', { wall: L <= 1 ? cols[i % 2] : 'stone', roof: g ? (i % 2 ? 'shake' : 'holy') : 'turf', z0: 0, h: hh, rh: 0.26, oh: 0.015, oa: 0.02, side: wood(cols[i]), barge: g ? carve('#5a2018', '#f0c04a', true) : wood(L >= 2 ? C.white : C.tar), bd: 0.03, cross: L >= 3 ? 0.03 : 0, ridge: null, heads: null });
    s.box(a + 0.045, y1 - 0.02, zb, a + W - 0.045, y1 + 0.008, hh + 0.03, wood(cols[i])); // geverfde houten voorgevel tussen de zodenwanden
    // staldeur: open box met een halve deur
    const c = a + W / 2; s.win('y', y1 + 0.008, c - 0.09, c + 0.09, 0.01, 0.23, plain('#1f1712')); s.win('y', y1 + 0.012, c - 0.09, c + 0.09, 0.01, 0.1, K.mat.door('#7a5230'), 0.014);
    for (const sg of [-1, 1]) s.box(c + sg * 0.1 - 0.013, y1, 0, c + sg * 0.1 + 0.013, y1 + 0.03, 0.25, L >= 4 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(C.white)); s.box(c - 0.12, y1, 0.235, c + 0.12, y1 + 0.03, 0.262, wood(C.white));
    win(s, 'y', y1 + 0.02, c, hh + 0.045, 0.07, 0.07, { sill: false });
    if (g || L >= 4) ridgeDragons(s, r, 0.7, g ? gold() : wood('#6e4a2a'), g ? gold() : wood(C.red), [1]);
    if (g) ridge(s, r, gold(), 0.014); if (i === 1) r0 = r;
  }
  win(s, 'x', -0.92 + n * W - 0.02, -0.55, 0.12, 0.11, 0.1); win(s, 'x', -0.9, -0.55, 0.12, 0.11, 0.1, { back: true });
  for (let i = 0; i < n; i += 2) win(s, 'y', -0.92, -0.92 + (i + 0.5) * W, 0.12, 0.1, 0.1, { back: true });
  if (n < 4) { const x = -0.92 + n * W + 0.2; s.ell(x, -0.66, 0, 0.19, 0.19, 0.3, K.mat.hay(), 0); s.cyl(x, -0.66, 0.012, 0, 0.42, wood('#5a3a1e')); }
  const coats = ['#c9a878', '#5a3d2a', '#e8dcc6', '#8a5a3a'];
  [[-0.35, 0.42, 'idle', 0], [0.42, 0.24, 'walk', 3], [0.62, 0.64, 'graze', 0], [-0.7, 0.2, 'walk', 6]].slice(0, L >= 4 ? 3 : Math.min(3, L + 1)).forEach(([x, y, m, f], i) => K.horse(K.figXf(s, x, y), { horse: coats[i], noRider: true }, m === 'graze' ? 'idle' : m, f));
  const fc = '#8a6a46'; K.fenceLine(s, -0.92, 0.92, 0.92, 0.92, 0.17, fc); K.fenceLine(s, 0.92, -0.06, 0.92, 0.92, 0.17, fc); K.fenceLine(s, -0.92, 0.0, -0.92, 0.92, 0.17, fc);
  if (L >= 2) { K.trough(s, 0.05, 0.78, 'x', L >= 3); K.fig(s, -0.08, 0.2, { body: '#5a7f8a', leg: '#4a3a2a', weapon: 'tool', tool: 'hoe' }, 'idle', 0); }
  if (L >= 3) { // hooirek
    for (const e of [-0.86, -0.56]) for (const d of [-0.05, 0.05]) s.cap([e, 0.72 + d, 0], [e, 0.72, 0.26], 0.01, wood('#6b4a2e')); s.box(-0.85, 0.66, 0.1, -0.57, 0.78, 0.22, K.mat.hay()); s.cap([-0.9, 0.72, 0.26], [-0.52, 0.72, 0.26], 0.01, wood('#7c5836'));
  }
  if (L >= 4) K.horse(K.figXf(s, 0.12, 0.5), { horse: '#efe6d6', team: C.red, body: '#6b2f22', helmet: g ? '#d9a83a' : '#8a8d92', armor: true, weapon: 'spear', shield: C.red }, 'idle', 0);
  if (L >= 4) { banner(s, -0.86, 0.02, 0.64, C.red, 'y', g); birch(s, 0.8, 0.02, 0.7); }
  if (g) { lantern(s, -0.18, 0.02, 0.3); lantern(s, 0.36, -0.02, 0.3); }
  const f = r0.pt(-0.8, r0.bc, r0.rz(-0.8)); return { flag: K.flagPole(s, f[0], f[1], f[2] - 0.05, 0.42) };
}

// ---------- smidse (1x1): ronde toren van keien met een kegeldak ----------
// 1 vlechtwerk en riet met een vuur vooraan; 2 keien, spanen en een schouw; 3 een afdak met graszoden boven het vuur, een
// blaasbalg; 4 een voorraadhutje en schilden; 5 een vergulde hamer op het dak en een zwaardenrek.
function smithy(s, st, L) {
  const cx = -0.14; const cy = -0.14; const R = [0, 0.24, 0.27, 0.28, 0.29, 0.3][L]; const h = [0, 0.24, 0.32, 0.36, 0.4, 0.44][L]; const g = L >= 5;
  s.frustum(cx, cy, R + 0.02, R, 0, h, L <= 1 ? { k: 'wicker', c: rgb('#8a6a42'), rd: 1 } : round(dry()), null, true);
  if (L <= 1) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; s.cyl(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0.014, 0, h, wood('#5e4329')); }
  else s.cyl(cx, cy, R + 0.012, h - 0.035, h, wood(L >= 4 ? C.redD : C.tar));
  const rh = [0, 0.3, 0.34, 0.38, 0.42, 0.44][L]; const rk = L <= 1 ? 'thatch' : L <= 3 ? 'shake' : 'red';
  s.cone(cx, cy, R + 0.075, h, h + rh, L <= 1 ? roofM(rk) : round(roofM(rk)));
  const tz = h + rh; let smoke;
  if (L >= 2) { // schouw achteraan opzij, met gloed
    const sx = cx - 0.17; const sy = cy + 0.05; batter(s, sx - 0.075, sy - 0.075, sx + 0.075, sy + 0.075, 0, h + 0.12, 0.012, 0.012, dry('#7d776d')); s.box(sx - 0.05, sy - 0.05, h + 0.1, sx + 0.05, sy + 0.05, tz + 0.02, dry('#7d776d')); s.box(sx - 0.035, sy - 0.035, tz + 0.02, sx + 0.035, sy + 0.035, tz + 0.026, fire('#ff7a22')); smoke = [sx, sy, tz + 0.05];
    s.cone(cx, cy, 0.06, tz - 0.055, tz + 0.05, iron('#55504a'));
  } else { s.cap([cx - 0.02, cy, tz - 0.05], [cx + 0.05, cy + 0.02, tz + 0.07], 0.01, wood('#5a3a22')); s.cap([cx + 0.03, cy, tz - 0.05], [cx - 0.04, cy - 0.02, tz + 0.07], 0.01, wood('#5a3a22')); smoke = [cx, cy, tz + 0.02]; }
  if (g) { // Thors hamer boven het dak
    s.box(cx - 0.012, cy - 0.012, tz + 0.03, cx + 0.012, cy + 0.012, tz + 0.13, gold()); s.box(cx - 0.05, cy - 0.025, tz + 0.12, cx + 0.05, cy + 0.025, tz + 0.175, gold());
  }
  // deur (vooraan) en venster
  const dy = cy + R; s.box(cx - 0.09, dy - 0.06, 0, cx + 0.05, dy + 0.012, 0.23, L >= 3 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(C.tar)); s.win('y', dy + 0.012, cx - 0.065, cx + 0.025, 0, 0.2, fire('#5a1e0c')); s.box(cx - 0.05, dy + 0.012, 0, cx + 0.01, dy + 0.02, 0.09, fire('#ff8a26'));
  s.box(cx + R - 0.05, cy - 0.07, 0.13, cx + R + 0.008, cy + 0.05, 0.27, wood(L >= 2 ? C.white : C.tar)); win(s, 'x', cx + R + 0.008, cy - 0.01, 0.15, 0.09, 0.095, { frame: L >= 2 ? C.white : '#5a4028' });
  // vuur, aambeeld, blaasbalg
  const fx = -0.02; const fy = 0.36; s.cyl(fx, fy, 0.09, 0, 0.11, dry('#7d776d')); s.cyl(fx, fy, 0.068, 0.11, 0.118, fire('#ff8a2a')); flame(s, fx, fy, 0.105, 0.75);
  s.cyl(0.27, 0.32, 0.042, 0, 0.085, K.mat.logs('#7a5836')); s.box(0.21, 0.295, 0.085, 0.325, 0.345, 0.12, iron()); s.cone(0.34, 0.32, 0.02, 0.09, 0.12, iron());
  K.fig(s, 0.4, 0.2, { body: '#6b4a30', leg: '#4a3a2a', skin: 1, weapon: 'tool', tool: 'hammer' }, 'work', 2);
  if (L >= 3) { // afdak met graszoden boven het vuur en een blaasbalg
    for (const [x, y] of [[-0.16, 0.45], [0.12, 0.45]]) s.cyl(x, y, 0.015, 0, 0.32, K.mat.logs('#7a5836'));
    const k = 0.45; const c = 0.33 + k * 0.46; s.poly([[0, k, 1, c + 0.035], [0, -k, -1, -c], [1, 0, 0, 0.16], [-1, 0, 0, 0.2], [0, 1, 0, 0.49], [0, -1, 0, -0.06]], [-0.2, 0.06, 0.3, 0.16, 0.49, 0.56], roofM('turf'));
    s.rcone([-0.2, 0.4, 0.09], [-0.1, 0.37, 0.09], 0.05, 0.014, plain('#7a4a2a'));
  }
  s.ell(-0.36, 0.3, 0, 0.09, 0.075, 0.075, K.mat.rock('#2c2826'), 0); // houtskool
  if (L >= 2) { K.barrel(s, 0.44, 0.44); }
  if (L >= 4) { hall(s, 0.2, -0.42, 0.44, -0.1, 'y', { wall: 'log', roof: 'turf', z0: 0.04, h: 0.2, rh: 0.15, oh: 0.04, oa: 0.03, barge: wood(C.white), bd: 0.024 }); portal(s, 'y', -0.1, 0.32, 0.04, 0.09, 0.14, { t: 0.014, d: 0.016, m: wood(C.white), door: C.redD }); shield(s, 'x', 0.44, -0.2, 0.14, 0.045, 0, g); shield(s, 'x', 0.44, -0.32, 0.14, 0.045, 4, g); }
  if (g) { K.weaponRack(s, -0.44, 0.06, 0.18); }
  return { smoke, glow: [fx, fy, 0.14] };
}

// ---------- markt (2x2): handelsplaats aan een vlonder ----------
// 1 twee gestreepte tenten; 2 een boot als kraam en een derde tent; 3 een koopmanshal met graszoden; 4 een vierde tent, een
// runensteen en een kar; 5 een vergulde windwijzer, een langschip met een gestreept zeil en lantaarns.
function tent(s, x, y, w, d, h, c1, c2, face = 'y') { // tent met gekruiste stokken
  const F = face === 'y' ? s : flip(s); const [a, b] = face === 'y' ? [x, y] : [y, x];
  F.gable(a - w, b - d, a + w, b + d, 0.03, h, 'y', { k: 'cloth', c: rgb(c1), c2: rgb(c2), sw: 0.055, side: plain('#e4d8bc') }, 0.0);
  F.poly([[h / w, 0, 1, h * 0.82 + (h / w) * a], [-h / w, 0, 1, h * 0.82 - (h / w) * a], [0, 0, -1, -0.02], [0, 1, 0, b + d + 0.006], [0, -1, 0, -(b + d - 0.01)]], [a - w, b + d - 0.01, 0.02, a + w, b + d + 0.006, h * 0.82], plain('#3a2a1e')); // opening
  for (const e of [-1, 1]) for (const sg of [-1, 1]) F.cap([a + sg * (w + 0.012), b + e * (d + 0.012), 0], [a - sg * w * 0.22, b + e * (d + 0.012), h * 1.2 + 0.03], 0.011, wood('#6b4a2e'));
}
function goods(s, x, y, i) { // tafel met waren
  s.box(x - 0.13, y - 0.05, 0.1, x + 0.13, y + 0.05, 0.12, wood('#a07a4e')); for (const e of [-0.11, 0.11]) s.box(x + e - 0.01, y - 0.04, 0, x + e + 0.01, y + 0.04, 0.1, wood('#6b4a2e'));
  if (i % 4 === 0) for (const e of [-0.08, 0, 0.08]) s.ell(x + e, y, 0.135, 0.032, 0.03, 0.026, plain(['#c0392b', '#d9a441', '#7da04a'][Math.round((e + 0.08) / 0.08)]));
  else if (i % 4 === 1) for (const e of [-0.08, 0, 0.08]) { s.cyl(x + e, y, 0.02, 0.12, 0.165, plain('#a0522d')); s.cyl(x + e, y, 0.012, 0.165, 0.185, plain('#a0522d')); }
  else if (i % 4 === 2) for (const e of [-0.085, -0.03, 0.025, 0.08]) s.hcyl('y', x + e, 0.14, 0.02, y - 0.045, y + 0.045, plain([C.red, C.blue, C.ochre, '#7a5a8a'][Math.round((e + 0.085) / 0.055)]));
  else for (const e of [-0.07, 0.0, 0.07]) s.rcone([x + e, y - 0.04, 0.13], [x + e, y + 0.04, 0.13], 0.018, 0.006, iron('#b8c0c6'));
}
function market(s, st, L) {
  const g = L >= 5; K.ground(s, -0.98, -0.98, 0.98, 0.98, C.yard); boards(s, -0.96, -0.06, 0.96, 0.2, 0.02); if (L >= 2) boards(s, -0.12, 0.2, 0.14, 0.97, 0.02);
  const T = [[-0.62, 0.5, C.red, C.white, 'y'], [0.5, 0.48, '#3f6f8a', C.white, 'y'], [-0.55, -0.55, C.ochre, C.white, 'y'], [0.62, -0.5, '#5d7a52', C.white, 'x']];
  const show = L <= 1 ? [0, 1] : L === 2 ? [0, 1, 2] : L === 3 ? [0, 1] : [0, 1, 3];
  for (const i of show) { const [x, y, c1, c2, f] = T[i]; tent(s, x, y, f === 'x' ? 0.17 : 0.18, 0.17, 0.34, c1, c2, f); if (f === 'y') goods(s, x, y + 0.27, i); else goods(s, x + 0.02, y + 0.3, i); }
  const A = {};
  if (L >= 3) { // koopmanshal
    const r = hall(s, -0.92, -0.92, L >= 4 ? 0.28 : 0.12, -0.3, 'x', { wall: L >= 4 ? C.ochre : 'log', roof: g ? 'honey' : L >= 4 ? 'red' : 'turf', z0: 0.07, h: 0.38, rh: 0.4, bow: 0.12, oh: 0.09, oa: 0.05, barge: L >= 4 ? carve(C.redD, g ? '#f0c04a' : '#e6d9b8', g) : wood(C.white), bd: 0.045, trim: C.white, heads: L >= 4 ? (g ? 'gold' : 'wood') : null, hk: 0.85, side: L >= 4 ? wood(C.ochre) : wood('#a87440') });
    const y1 = -0.3; portal(s, 'y', y1, -0.4, 0.07, 0.17, 0.24, { t: 0.034, m: carve(L >= 4 ? C.redD : '#4a3020', g ? '#f0c04a' : '#b98a4e', g), door: '#4f6f6a' });
    const xe = L >= 4 ? 0.28 : 0.12; for (const a of [-0.76, -0.08, ...(L >= 4 ? [0.12] : [])]) win(s, 'y', y1, a, 0.17, 0.11, 0.11, { shut: C.redD }); win(s, 'x', xe, -0.62, 0.17, 0.11, 0.12, { shut: C.redD }); win(s, 'x', xe + 0.05, -0.61, 0.46, 0.1, 0.12, { sill: false }); win(s, 'x', -0.92, -0.6, 0.17, 0.11, 0.12, { back: true }); for (const a of [-0.65, -0.1]) win(s, 'y', -0.92, a, 0.17, 0.11, 0.12, { back: true });
    s.box(-0.54, y1 + 0.02, 0, -0.26, y1 + 0.1, 0.035, wood('#8a6a42')); A.smoke = smokeHole(s, r, -0.62); if (g) ridge(s, r, gold(), 0.018);
    const f = r.pt(-0.2, r.bc, r.rz(-0.2)); A.flag = K.flagPole(s, f[0], f[1], f[2] - 0.04, 0.4);
  } else { s.cyl(-0.05, -0.3, 0.02, 0, 0.8, wood('#5a3c24')); A.flag = [-0.05, -0.3, 0.8]; if (L <= 1) { K.cart(s, -0.5, -0.5, 'sacks'); K.sacks(s, 0.5, -0.5); } }
  if (L >= 2) { // boot als kraam
    longship(s, L >= 4 ? 0.62 : 0.55, L >= 4 ? -0.02 : -0.45, 'x', 0.62, { w: 0.17, h: 0.12, shields: false, c: '#9a6e40', g });
    const bx = L >= 4 ? 0.62 : 0.55; const by = L >= 4 ? -0.02 : -0.45; for (const [e, c] of [[-0.14, '#c0392b'], [-0.06, '#d9a441'], [0.03, '#7da04a'], [0.12, '#cdb88c']]) s.ell(bx + e, by, 0.13, 0.036, 0.04, 0.03, plain(c));
  }
  if (g) { const x = 0.62; s.cyl(x, -0.02, 0.012, 0.1, 0.62, wood('#6b4a2c')); s.box(x + 0.008, -0.2, 0.26, x + 0.018, 0.16, 0.56, { k: 'cloth', c: rgb(C.red), c2: rgb(C.white), sw: 0.055 }); s.cap([x, -0.21, 0.565], [x, 0.17, 0.565], 0.009, wood('#6b4a2c')); }
  if (L >= 4) { runestone(s, -0.02, 0.62, 0.36, 0.1, 'y', { lit: g }); K.cart(s, 0.74, 0.82, 'sacks'); }
  K.barrel(s, 0.86, 0.32); K.barrel(s, -0.9, 0.3); K.crate(s, 0.8, 0.44, 0.055); stockfish(s, -0.2, 0.84, 'x', 5, 0.3, 0.26);
  [[-0.35, 0.86, { body: '#5a7f8a', leg: '#4a3a2a' }, 'idle', 0], [0.2, 0.1, { body: '#8e3a2a', leg: '#4a3a2a', carry: 'food' }, 'walk', 2], [-0.7, 0.08, { body: '#c08a34', leg: '#5a4a3a' }, 'walk', 5]].slice(0, Math.min(3, L)).forEach(([x, y, o, m, f]) => K.fig(s, x, y, o, m, f));
  if (g) { lantern(s, -0.88, 0.62, 0.32); lantern(s, 0.2, 0.86, 0.32); }
  return A;
}

// ---------- opslag (1x1): stabbur, een voorraadhuis op stenen poten ----------
// onder smal en van stammen, boven breder en geverfd. 1 een laag huisje op palen, riet; 2 stenen poten, spanen; 3 een brede
// verdieping met een hijsbalk; 4 een galerij, gesneden stijlen en graszoden; 5 verguld.
function storage(s, st, L) {
  const g = L >= 5; const two = L >= 3; const w = 0.27; const zf = 0.13; const pm = L >= 2 ? K.mat.rock('#9a958a') : wood('#6b4a2e');
  for (const x of [-0.23, 0.23]) for (const y of [-0.27, 0.19]) { if (L >= 2) { s.frustum(x, y, 0.052, 0.034, 0, zf - 0.035, pm, null, true); s.cyl(x, y, 0.065, zf - 0.036, zf - 0.012, pm); } else s.cyl(x, y, 0.03, 0, zf, pm); }
  s.box(-w, -0.31, zf - 0.012, w, 0.23, zf + 0.018, wood('#6b4a30'));
  const h1 = zf + 0.018 + [0, 0.2, 0.25, 0.22, 0.23, 0.25][L]; wall(s, 'log', -w + 0.03, -0.28, w - 0.03, 0.2, zf + 0.018, h1, { c: L >= 3 ? '#b07c46' : '#94683a' });
  let y1 = 0.2; let r;
  if (two) {
    const q = 0.05; const h2 = h1 + [0, 0, 0, 0.21, 0.23, 0.25][L]; const col = L >= 4 ? C.red : C.ochre; y1 = 0.2 + q;
    for (const x of [-0.24, 0, 0.24]) s.cap([x * 0.94, 0.2, h1 - 0.08], [x, y1 + 0.02, h1], 0.012, wood(C.tar)); // schoren
    s.box(-w - q, -0.28 - q * 0.6, h1 - 0.004, w + q, y1 + 0.03, h1 + 0.024, L >= 4 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(C.tar));
    wall(s, col, -w - q + 0.02, -0.28 - q * 0.6 + 0.02, w + q - 0.02, y1, h1 + 0.024, h2, { trim: C.white, tr: 0.014 });
    r = curved(s, -w - q + 0.02, -0.28 - q * 0.6 + 0.02, w + q - 0.02, y1, h2 - 0.005, [0, 0, 0, 0.32, 0.34, 0.36][L], 'y', roofM(L >= 4 ? 'turf' : 'shake', wood(col)), 0.08, 0.06, 0.05);
    for (const a of [-0.2, 0.2]) win(s, 'y', y1, a, h1 + 0.09, 0.09, 0.1); s.win('y', y1, -0.07, 0.07, h1 + 0.024, h1 + 0.2, K.mat.door('#7a5230'));
    win(s, 'x', w + q - 0.02, -0.16, h1 + 0.09, 0.1, 0.1); win(s, 'x', w + q - 0.02, 0.08, h1 + 0.09, 0.1, 0.1); win(s, 'x', -w - q + 0.02, -0.05, h1 + 0.09, 0.1, 0.1, { back: true }); win(s, 'y', -0.29, 0, h1 + 0.09, 0.1, 0.1, { back: true });
    // hijsbalk uit de nok met een zak
    const bz = r.rz(y1) - 0.05; s.box(-0.014, y1, bz - 0.014, 0.014, y1 + 0.15, bz + 0.014, wood('#5a3c24')); s.cyl(0, y1 + 0.13, 0.004, bz - 0.26, bz, plain('#c9b48a')); s.ell(0, y1 + 0.13, bz - 0.29, 0.045, 0.045, 0.05, plain('#cdb88c'));
  } else r = curved(s, -w + 0.02, -0.29, w - 0.02, 0.21, h1 - 0.004, [0, 0.26, 0.3][L], 'y', roofM(L <= 1 ? 'thatch' : 'shake', wood('#a87440')), 0.06, 0.075, 0.07);
  barge(s, r, L >= 4 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(L >= 2 ? C.white : C.tar), 0.032, 0.045); if (L !== 4 && L !== 5) ridge(s, r, wood(L <= 1 ? '#7a5a34' : '#4a3422'), 0.014);
  if (g) ridgeDragons(s, r, 0.6, gold(), gold());
  portal(s, 'y', 0.2, 0, zf + 0.018, 0.12, 0.165, { t: 0.024, d: 0.022, m: L >= 3 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(C.tarD), door: L >= 4 ? '#4f6f6a' : '#6a4526' });
  s.box(-0.08, 0.27, 0, 0.08, 0.34, 0.05, dry()); s.box(-0.07, 0.235, 0, 0.07, 0.275, 0.09, dry()); // losse trap (tegen de muizen)
  win(s, 'x', w - 0.03, -0.04, zf + 0.08, 0.08, 0.08); win(s, 'x', -w + 0.03, -0.04, zf + 0.08, 0.08, 0.08, { back: true });
  K.barrel(s, 0.36, 0.3); if (L >= 2) { K.barrel(s, 0.42, 0.18); K.crate(s, -0.36, 0.34, 0.055); } if (L >= 3) K.sacks(s, -0.42, 0.18); else K.sacks(s, -0.34, 0.32);
  if (L >= 4) { K.crate(s, 0.4, -0.1, 0.06); K.crate(s, 0.4, -0.1, 0.045, 0.1); firewood(s, 0.4, -0.32, 'y', 3, 0.13); } if (g) lantern(s, 0.18, 0.42, 0.3);
  return {};
}

// ---------- houthakker (1x1): zagerij met vers hout ----------
// 1 een bok met een stam en een stapel; 2 een open loods met graszoden; 3 een gesloten werkplaats en planken; 4 een zaagkuil
// met een lange zaag; 5 een kraan met drakenkop en verguld snijwerk.
function lumber(s, st, L) {
  const g = L >= 5; const hon = '#c08c50';
  s.box(-0.47, -0.47, 0, 0.47, 0.47, 0.008, dirt('#b3925e'));
  let r = null;
  if (L >= 2) {
    const x0 = -0.45; const x1 = L >= 4 ? 0.1 : 0.02; const y0 = -0.45; const y1 = L >= 4 ? 0.02 : -0.02; const h = [0, 0, 0.27, 0.3, 0.33, 0.35][L];
    if (L === 2) { for (const x of [x0 + 0.02, x1 - 0.02]) for (const y of [y0 + 0.02, y1 - 0.02]) s.cyl(x, y, 0.02, 0, h, K.mat.logs(hon)); s.box(x0, y0, 0, x1, y0 + 0.03, h, wood(hon)); s.box(x0, y0, 0, x0 + 0.03, y1, h, wood(hon)); s.box(x0, y0, h - 0.03, x1, y1, h, wood(hon)); }
    else { wall(s, hon, x0, y0, x1, y1, 0.03, h + 0.004, { trim: '#8a5f33' }); s.win('y', y1, -0.34, -0.1, 0.02, 0.23, plain('#33241a')); s.box(-0.36, y1, 0.23, -0.08, y1 + 0.03, 0.262, L >= 4 ? carve('#7a5230', g ? '#f0c04a' : '#e0bd86', g) : wood('#8a5f33')); win(s, 'x', x1, -0.24, 0.12, 0.1, 0.1); win(s, 'x', x0, -0.24, 0.12, 0.1, 0.1, { back: true }); win(s, 'y', y0, -0.2, 0.12, 0.1, 0.1, { back: true }); }
    r = curved(s, x0, y0, x1, y1, h, L >= 4 ? 0.32 : 0.27, 'x', roofM('turf', wood(hon)), 0.1, 0.06, 0.045); barge(s, r, L >= 4 ? carve('#7a5230', g ? '#f0c04a' : '#e0bd86', g) : wood('#e0bd86'), 0.034, 0.05); if (g) ridgeDragons(s, r, 0.62, gold(), gold()); else if (L >= 4) ridgeDragons(s, r, 0.6, wood('#a87440'), wood(C.red), [1]);
    if (L === 2) K.planks(s, -0.24, -0.2, 5);
  } else { K.planks(s, -0.26, -0.24, 4); s.cone(-0.3, -0.36, 0.0001, 0, 0.001, wood()); }
  // stapel stammen
  const n = L >= 3 ? 3 : 2; for (let k = 0; k < n; k++) for (let i = 0; i < 4 - k; i++) s.hcyl('y', 0.2 + i * 0.075 + k * 0.0375, 0.037 + k * 0.064, 0.037, -0.44, -0.12, K.mat.logs(i % 2 ? '#8a6238' : '#9a7044'));
  // bok met een stam of zaagkuil
  if (L < 4) { for (const x of [0.08, 0.32]) for (const d of [-1, 1]) s.cap([x, 0.22 + d * 0.07, 0], [x, 0.22 - d * 0.03, 0.16], 0.012, wood('#7a5836')); s.hcyl('x', 0.22, 0.17, 0.04, 0.0, 0.42, K.mat.logs('#9a7044')); }
  else { for (const x of [0.02, 0.42]) { s.box(x - 0.015, 0.13, 0, x + 0.015, 0.33, 0.2, wood(hon)); } s.hcyl('x', 0.23, 0.24, 0.042, -0.04, 0.47, K.mat.logs('#9a7044')); s.box(0.2, 0.226, 0.05, 0.24, 0.234, 0.42, iron('#b8c0c6')); s.cap([0.22, 0.17, 0.42], [0.22, 0.29, 0.42], 0.01, wood('#7a5836')); s.box(0.06, 0.14, 0.003, 0.38, 0.32, 0.012, plain('#3a2c1e')); }
  K.fig(s, L >= 4 ? 0.22 : 0.18, L >= 4 ? 0.42 : 0.38, { body: '#5d7a52', leg: '#4a3a2a', weapon: 'tool', tool: 'axe' }, 'work', 3);
  s.cyl(-0.14, 0.28, 0.05, 0, 0.08, K.mat.logs('#7a5836')); s.cap([-0.13, 0.28, 0.08], [-0.05, 0.3, 0.2], 0.009, wood('#b08a4a')); s.box(-0.155, 0.265, 0.07, -0.115, 0.295, 0.11, iron('#a8b0b6'));
  if (L >= 3) { K.planks(s, -0.3, 0.2, 5); if (L >= 4) K.planks(s, -0.3, 0.36, 4); } else firewood(s, -0.34, 0.24, 'x', 2 + (L > 1), 0.14);
  if (g) { s.box(0.42, -0.02, 0, 0.455, 0.015, 0.62, wood('#7a5230')); s.cap([0.437, 0, 0.6], [0.2, 0.0, 0.66], 0.015, wood('#7a5230')); dragon(s, 0.2, 0, 0.65, -1, 0, 0.5, gold(), gold()); s.cyl(0.2, 0, 0.004, 0.36, 0.64, plain('#c9b48a')); s.hcyl('y', 0.2, 0.33, 0.034, -0.12, 0.12, K.mat.logs('#9a7044')); }
  else if (L >= 2) spruce(s, -0.43, 0.42, 0.42);
  return {};
}

// ---------- wachttoren (1x1) ----------
// 1 een uitkijk op hoge palen met riet; 2 een toren van stammen met schilden; 3 een ronde toren van keien met een houten
// omloop en een kegeldak; 4 hoger, met drakenbalken en een rood dak; 5 een open vuurbaken onder een verguld dak.
function tower(s, st, L) {
  const g = L >= 5;
  if (L <= 2) {
    const H = L <= 1 ? 0.62 : 0.66; const b = 0.2; const lm = K.mat.logs('#94683a');
    if (L <= 1) { for (const x of [-1, 1]) for (const y of [-1, 1]) s.rcone([x * 0.27, y * 0.27, 0], [x * 0.18, y * 0.18, H + 0.3], 0.026, 0.02, lm); for (const z of [0.22, 0.42]) { s.cap([-0.25, 0.25, z], [0.25, 0.25, z], 0.014, lm); s.cap([0.25, -0.25, z], [0.25, 0.25, z], 0.014, lm); s.cap([-0.25, -0.25, z], [-0.25, 0.25, z], 0.014, lm); s.cap([-0.25, -0.25, z], [0.25, -0.25, z], 0.014, lm); } s.cap([-0.25, 0.25, 0.04], [0.22, 0.23, 0.42], 0.012, lm); s.cap([0.25, 0.25, 0.04], [0.23, -0.22, 0.42], 0.012, lm); }
    else { foot(s, -0.22, -0.22, 0.22, 0.22, 0.07); wall(s, 'log', -0.21, -0.21, 0.21, 0.21, 0.07, H, { c: '#a87440' }); portal(s, 'y', 0.21, 0, 0.07, 0.11, 0.2, { t: 0.024, door: C.redD }); win(s, 'x', 0.21, 0, 0.32, 0.07, 0.1); win(s, 'y', 0.21, 0, 0.42, 0.07, 0.1); win(s, 'x', -0.21, 0, 0.32, 0.07, 0.1, { back: true }); win(s, 'y', -0.21, 0, 0.32, 0.07, 0.1, { back: true }); }
    const q = b + (L > 1 ? 0.07 : 0.03); s.box(-q, -q, H, q, q, H + 0.035, wood('#7a5836')); const pc = L <= 1 ? { k: 'wicker', c: rgb('#8a6a42') } : wood(C.red);
    s.box(-q, q - 0.022, H + 0.035, q, q, H + 0.15, pc); s.box(q - 0.022, -q, H + 0.035, q, q, H + 0.15, pc); s.box(-q, -q, H + 0.035, -q + 0.022, q, H + 0.15, pc); s.box(-q, -q, H + 0.035, q, -q + 0.022, H + 0.15, pc);
    if (L > 1) { for (const x of [-q + 0.02, q - 0.02]) for (const y of [-q + 0.02, q - 0.02]) s.box(x - 0.018, y - 0.018, H, x + 0.018, y + 0.018, H + 0.32, wood(C.tar)); for (const a of [-0.17, 0, 0.17]) { shield(s, 'y', q, a, H + 0.09, 0.052, Math.round(a * 6) + 3); shield(s, 'x', q, a, H + 0.09, 0.052, Math.round(a * 6) + 2); } }
    s.hip(-q + 0.02, -q + 0.02, q - 0.02, q - 0.02, H + 0.3, L <= 1 ? 0.28 : 0.3, roofM(L <= 1 ? 'thatch' : 'shake'), 0.07);
    return { flag: K.flagPole(s, 0, 0, H + 0.6, 0.3) };
  }
  const H = [0, 0, 0, 0.7, 0.82, 0.86][L]; const R0 = 0.31; const R1 = 0.235;
  s.frustum(0, 0, R0 + 0.03, R0, 0, 0.09, round(dry(C.stoneD)), null, true); s.frustum(0, 0, R0, R1, 0.09, H, round({ k: 'stone', c: rgb('#a09a8c'), row: 0.06, bw: 0.12 }), null, true);
  const wz = (z) => R0 + ((R1 - R0) * (z - 0.09)) / (H - 0.09);
  s.box(-0.1, wz(0.2) - 0.08, 0, 0.1, wz(0) + 0.012, 0.3, L >= 4 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(C.tar)); s.win('y', wz(0) + 0.012, -0.062, 0.062, 0, 0.25, K.mat.door(C.redD));
  for (const [f, z, bk] of [['x', 0.34, 0], ['y', 0.5, 0], ['x', 0.34, 1], ['y', 0.4, 1]]) { const c = (wz(z + 0.05) + 0.006) * (bk ? -1 : 1); if (f === 'x') s.box(Math.min(c, c * 0.8), -0.05, z - 0.015, Math.max(c, c * 0.8), 0.05, z + 0.125, plain(C.white)); else s.box(-0.05, Math.min(c, c * 0.8), z - 0.015, 0.05, Math.max(c, c * 0.8), z + 0.125, plain(C.white)); win(s, f, c, 0, z, 0.07, 0.11, { back: !!bk, sill: false }); }
  if (L >= 4) s.cyl(0, 0, wz(0.6) + 0.012, 0.59, 0.625, carve('#8a3524', g ? '#f0c04a' : '#e6d9b8', g));
  // houten omloop op schoren
  const q = 0.3; for (const e of [-0.2, 0, 0.2]) { s.cap([e, R1 - 0.02, H - 0.14], [e, q, H], 0.014, wood(C.tar)); s.cap([R1 - 0.02, e, H - 0.14], [q, e, H], 0.014, wood(C.tar)); s.cap([e, -R1 + 0.02, H - 0.14], [e, -q, H], 0.014, wood(C.tar)); s.cap([-R1 + 0.02, e, H - 0.14], [-q, e, H], 0.014, wood(C.tar)); }
  s.box(-q - 0.01, -q - 0.01, H, q + 0.01, q + 0.01, H + 0.035, wood('#6b4a30'));
  const hz = H + (g ? 0.16 : 0.27); wall(s, L >= 4 ? C.redD : '#7a5836', -q + 0.012, -q + 0.012, q - 0.012, q - 0.012, H + 0.035, hz, { trim: L >= 4 ? C.white : C.tar, fc: false });
  if (!g) for (const a of [-0.13, 0.13]) { win(s, 'y', q - 0.012, a, H + 0.15, 0.08, 0.085, { sill: false }); win(s, 'x', q - 0.012, a, H + 0.15, 0.08, 0.085, { sill: false }); win(s, 'y', -q + 0.012, a, H + 0.15, 0.08, 0.085, { sill: false, back: true }); win(s, 'x', -q + 0.012, a, H + 0.15, 0.08, 0.085, { sill: false, back: true }); }
  for (const [i, a] of [-0.22, -0.075, 0.075, 0.22].entries()) { shield(s, 'y', q - 0.01, a, H + 0.09, 0.055, i, g); shield(s, 'x', q - 0.01, a, H + 0.09, 0.055, i + 2, g); }
  let top; const A = {};
  if (g) { // open vuurbaken
    for (const x of [-1, 1]) for (const y of [-1, 1]) s.box(x * (q - 0.03) - 0.02, y * (q - 0.03) - 0.02, hz, x * (q - 0.03) + 0.02, y * (q - 0.03) + 0.02, hz + 0.24, carve('#4a3020', '#f0c04a', true));
    s.cyl(0, 0, 0.1, hz - 0.08, hz + 0.05, iron('#3a3c40')); flame(s, 0, 0, hz + 0.03, 1.5); A.glow = [0, 0, hz + 0.1];
    s.hip(-q + 0.02, -q + 0.02, q - 0.02, q - 0.02, hz + 0.24, 0.38, roofM('gold'), 0.08); top = hz + 0.7; for (const [x, y, dx, dy] of [[q, 0, 1, 0], [-q, 0, -1, 0], [0, q, 0, 1], [0, -q, 0, -1]]) dragon(s, x * 1.12, y * 1.12, hz + 0.24, dx, dy, 0.55, gold(), gold());
  } else { s.hip(-q + 0.02, -q + 0.02, q - 0.02, q - 0.02, hz, L >= 4 ? 0.44 : 0.36, roofM(L >= 4 ? 'red' : 'shake'), 0.08); top = hz + (L >= 4 ? 0.52 : 0.43); if (L >= 4) for (const [x, y, dx, dy] of [[q, 0, 1, 0], [-q, 0, -1, 0], [0, q, 0, 1], [0, -q, 0, -1]]) dragon(s, x * 1.1, y * 1.1, hz - 0.01, dx, dy, 0.55, wood('#6e4a2a'), wood(C.red)); }
  s.ell(0, 0, top - 0.03, 0.026, 0.026, 0.03, g ? gold() : iron());
  if (L >= 4) { flowers(s, 0.32, 0.36, 0); K.barrel(s, -0.34, 0.36); }
  A.flag = K.flagPole(s, 0, 0, top - 0.06, 0.3); return A;
}

// ---------- werkplaats (2x2, 3 niveaus): een grote loods met het dak tot op de grond ----------
// 1 riet, een halve ram en stammen; 2 spanen en een afgewerkte stormram, planken; 3 een geteerd dak met drakenkoppen, een
// kraan, een tweede loods met graszoden en een katapultarm.
function workshop(s, st, L) {
  const g = L >= 4; K.ground(s, -0.98, -0.98, 0.98, 0.98, '#a08a60');
  const x0 = -0.92; const x1 = 0.2; const y0 = -0.92; const y1 = -0.1; const rh = [0, 0.82, 0.95, 1.05, 1.1, 1.1][Math.min(5, L)]; const zb = 0.06;
  foot(s, x0, y0, x1, y1, zb); const side = wood(L >= 3 ? C.redD : L === 2 ? '#8a6644' : '#7a5a3c');
  const r = curved(s, x0, y0, x1, y1, zb, rh, 'y', roofM(L <= 1 ? 'thatch' : L === 2 ? 'shake' : 'tar', side), 0.1, 0.03, 0.02);
  barge(s, r, L >= 3 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(L === 2 ? C.white : C.tar), 0.06, 0.07); ridge(s, r, wood(L <= 1 ? '#7a5a34' : '#3a2a1e'), 0.022);
  if (L >= 3) ridgeDragons(s, r, 1.1, g ? gold() : wood('#6e4a2a'), g ? gold() : wood(C.red));
  const xm = (x0 + x1) / 2; const yf = y1 + 0.02; s.win('y', yf, xm - 0.2, xm + 0.2, 0.02, 0.42, plain('#1f1712')); s.box(xm - 0.24, yf, 0, xm - 0.2, yf + 0.04, 0.44, L >= 2 ? carve() : wood(C.tar)); s.box(xm + 0.2, yf, 0, xm + 0.24, yf + 0.04, 0.44, L >= 2 ? carve() : wood(C.tar)); s.box(xm - 0.28, yf, 0.42, xm + 0.28, yf + 0.045, 0.475, L >= 2 ? carve() : wood(C.tar));
  s.box(xm - 0.3, yf + 0.01, 0.02, xm - 0.24, yf + 0.03, 0.4, K.mat.door('#7a5230')); s.box(xm + 0.24, yf + 0.01, 0.02, xm + 0.3, yf + 0.03, 0.4, K.mat.door('#7a5230'));
  win(s, 'y', yf, xm, 0.56, 0.14, 0.14); win(s, 'y', y0 - 0.02, xm, 0.2, 0.14, 0.14, { back: true }); win(s, 'y', y0 - 0.02, xm, 0.56, 0.12, 0.14, { back: true });
  if (L >= 2) for (const e of [-0.34, 0.34]) shield(s, 'y', yf, xm + e * 0.62, 0.62, 0.06, e < 0 ? 0 : 1);
  if (L >= 2) figRam(K.figXf(s, 0.18, 0.42, 1.05), { team: C.red }, 'idle', 0); else { for (const y of [0.34, 0.52]) s.box(-0.08, y - 0.02, 0.05, 0.36, y + 0.02, 0.09, wood('#7a5129')); for (const x of [0, 0.28]) for (const y of [0.32, 0.54]) s.hcyl('y', x, 0.06, 0.06, y - 0.012, y + 0.012, wood('#5a3a1e')); s.hcyl('x', 0.43, 0.16, 0.04, -0.1, 0.42, K.mat.logs('#8a6238')); }
  for (let k = 0; k < 2 + (L > 1); k++) for (let i = 0; i < 4 - k; i++) s.hcyl('x', 0.52 + i * 0.09 + k * 0.045, 0.045 + k * 0.077, 0.045, -0.9, -0.42, K.mat.logs(i % 2 ? '#8a6238' : '#9a7044'));
  K.fig(s, -0.22, 0.3, { body: '#8e3a2a', leg: '#4a3a2a', weapon: 'tool', tool: 'hammer' }, 'work', 2);
  if (L >= 2) { K.planks(s, 0.72, 0.12, 5); K.planks(s, 0.72, 0.28, 3); K.fig(s, 0.62, 0.62, { body: '#5a7f8a', leg: '#4a3a2a', carry: 'wood' }, 'walk', 3); wattle(s, -0.95, 0.95, -0.2, 0.95); wattle(s, 0.3, 0.95, 0.95, 0.95); }
  if (L >= 3) {
    const q = hall(s, 0.44, -0.92, 0.92, -0.34, 'y', { wall: 'log', roof: 'turf', z0: 0.05, h: 0.28, rh: 0.26, bow: 0.08, oh: 0.05, oa: 0.04, barge: wood(C.white), bd: 0.032, cross: 0.04 }); void q;
    portal(s, 'y', -0.34, 0.68, 0.05, 0.15, 0.2, { t: 0.024, m: wood(C.white), door: '#4f6f6a' }); win(s, 'x', 0.92, -0.62, 0.13, 0.11, 0.11);
    // kraan met drakenkop
    s.box(0.84, -0.1, 0, 0.89, -0.05, 0.86, wood('#7a5230')); s.cap([0.865, -0.075, 0.82], [0.46, 0.06, 0.95], 0.02, wood('#7a5230')); s.cap([0.865, -0.075, 0.55], [0.66, -0.01, 0.88], 0.013, wood('#7a5230')); dragon(s, 0.46, 0.06, 0.94, -0.95, 0.31, 0.6, wood('#6e4a2a'), wood(C.red)); s.cyl(0.47, 0.055, 0.005, 0.5, 0.94, plain('#c9b48a')); s.box(0.36, 0.02, 0.44, 0.58, 0.09, 0.5, wood('#b08a4a'));
    banner(s, -0.88, 0.04, 0.68, C.red); lantern(s, 0.34, 0.8, 0.32);
  }
  const f = r.pt(-0.8, r.bc, r.rz(-0.8)); return L >= 3 ? { flag: K.flagPole(s, f[0], f[1], f[2] - 0.04, 0.34) } : {};
}

// ---------- molen (1x1): watermolen aan een beek ----------
// 1 een hutje van stammen met een klein rad; 2 een geverfd huis op keien en een goot; 3 graszoden, een stenen beekrand en een
// maalsteen; 4 een graanhuisje op poten; 5 verguld snijwerk, een groot rad en een berk.
function mill(s, st, L) {
  const g = L >= 5; const x0 = -0.42; const x1 = 0.08; const y0 = -0.4; const y1 = 0.12; const zb = L <= 1 ? 0.05 : 0.13; const h = zb + [0, 0.22, 0.25, 0.28, 0.34, 0.36][L];
  { const rm = L >= 3 ? round(dry()) : wood('#6b4a30'); s.box(0.15, -0.5, 0, 0.19, 0.5, 0.05, rm); s.box(0.42, -0.5, 0, 0.46, 0.5, 0.05, rm); s.box(0.19, -0.5, 0, 0.42, 0.5, 0.028, { k: 'water' }); }
  const wl = L <= 1 ? 'log' : L <= 3 ? C.ochre : C.red;
  hall(s, x0, y0, x1, y1, 'y', { wall: wl, roof: L <= 1 ? 'thatch' : L === 2 ? 'shake' : 'turf', z0: zb, h, rh: [0, 0.28, 0.32, 0.34, 0.36, 0.38][L], bow: 0.08, oh: 0.06, oa: 0.045, trim: C.white, side: L <= 1 ? wood('#a87440') : wood(wl), barge: L >= 4 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(L >= 2 ? C.white : C.tar), bd: 0.034, cross: 0.045, heads: g ? 'gold' : null, hk: 0.6 });
  const xm = -0.17; portal(s, 'y', y1, -0.27, zb, 0.12, 0.2, { t: 0.022, m: L >= 3 ? carve() : wood(L >= 2 ? C.white : C.tar), door: L >= 4 ? '#3f5f58' : C.redD }); s.box(-0.35, y1 + 0.02, 0, -0.19, y1 + 0.12, zb * 0.5, dry());
  win(s, 'y', y1, -0.05, zb + 0.08, 0.09, 0.1); win(s, 'y', y1 + 0.046, xm, h + 0.06, 0.08, 0.09, { sill: false }); win(s, 'x', x1, -0.32, zb + 0.1, 0.09, 0.1); win(s, 'x', x0, -0.14, zb + 0.08, 0.1, 0.1, { back: true }); win(s, 'y', y0, xm, zb + 0.08, 0.1, 0.1, { back: true });
  // het rad: twee velgen, spaken en schoepen
  const R = [0, 0.19, 0.22, 0.24, 0.25, 0.27][L]; const wy = -0.1; const wz = R - 0.01; const wa = 0.22; const wb = 0.38; const rim = wood(L >= 4 ? C.redD : '#6b4a30');
  s.hcyl('x', wy, wz, 0.03, x1 - 0.01, wb + 0.04, wood(C.tarD));
  for (let k = 0; k < 10; k++) {
    const a0 = (k / 10) * Math.PI * 2 + 0.2; const a1 = ((k + 1) / 10) * Math.PI * 2 + 0.2; const P = (x, a, q) => [x, wy + Math.cos(a) * R * q, wz + Math.sin(a) * R * q];
    for (const x of [wa, wb]) s.cap(P(x, a0, 0.94), P(x, a1, 0.94), 0.013, rim); if (k % 2 === 0) for (const x of [wa, wb]) s.cap(P(x, a0, 0), P(x, a0, 0.94), 0.01, rim);
    const p = P(0, a0, 0.93); s.box(wa, p[1] - 0.022, p[2] - 0.022, wb, p[1] + 0.022, p[2] + 0.022, wood('#a8804e'));
  }
  if (L >= 2) { const gz = wz + R + 0.03; s.box(0.24, -0.52, gz, 0.36, wy - 0.04, gz + 0.04, wood('#7a5836')); s.box(0.255, -0.52, gz + 0.04, 0.345, wy - 0.04, gz + 0.046, plain('#5a8fb4')); for (const x of [0.24, 0.345]) s.box(x, -0.46, 0, x + 0.015, -0.445, gz, wood(C.tar)); s.box(0.265, wy - 0.045, wz + R * 0.4, 0.335, wy - 0.03, gz + 0.04, { k: 'water' }); }
  K.sacks(s, -0.42, 0.24); if (L >= 3) { s.hcyl('y', -0.02, 0.09, 0.09, 0.2, 0.235, K.mat.rock('#a8a296')); s.hcyl('y', -0.02, 0.09, 0.02, 0.232, 0.24, plain('#2a2420')); K.barrel(s, 0.08, 0.3); }
  if (L >= 4) { // graanhuisje op poten
    for (const x of [-0.42, -0.2]) for (const y of [0.3, 0.44]) s.cyl(x, y, 0.022, 0, 0.09, K.mat.rock('#9a958a')); wall(s, 'log', -0.44, 0.28, -0.18, 0.46, 0.09, 0.27, { c: '#b07c46' }); const q = curved(s, -0.44, 0.28, -0.18, 0.46, 0.265, 0.15, 'x', roofM('thatch', wood('#a87440')), 0, 0.045, 0.04); ridge(s, q, wood('#7a5a34'), 0.011); s.win('x', -0.18, 0.33, 0.41, 0.1, 0.23, K.mat.door('#5a3a22'));
  } else if (L >= 2) wattle(s, -0.46, 0.45, -0.1, 0.45, 0.11);
  if (g) { birch(s, -0.46, -0.45, 0.72); lantern(s, 0.1, 0.44, 0.3); }
  return {};
}

// ---------- academie (2x2, 3 niveaus): de ronde hal van de runenmeesters ----------
// 1 een ronde hal van leem met riet en vier runenstenen; 2 een stenen hal met twee daken boven elkaar; 3 drie daken, een
// gouden spits en een kring van runenstenen die blauw oplichten. Wat onderzocht is, staat op het erf (variant: bits 1, 2, 4, 8).
function academy(s, st, L, v = 0) {
  const g = L >= 3; K.ground(s, -0.98, -0.98, 0.98, 0.98, '#86924e'); s.cyl(-0.22, -0.22, 0.74, 0, 0.012, dirt('#b0996c')); boards(s, -0.33, 0.3, -0.1, 0.97, 0.018);
  const cx = -0.22; const cy = -0.22; const R = [0, 0.46, 0.5, 0.52][Math.min(3, L)]; const h = [0, 0.3, 0.38, 0.42][Math.min(3, L)]; const zb = L >= 2 ? 0.07 : 0.03;
  s.cyl(cx, cy, R + 0.05, 0, zb, round(dry()));
  if (L <= 1) { s.cyl(cx, cy, R, zb, h, round({ k: 'plaster', c: rgb(C.white), z0: zb, z1: h })); } else s.frustum(cx, cy, R + 0.02, R - 0.01, zb, h, round({ k: 'stone', c: rgb('#a8a294'), row: 0.06, bw: 0.12 }), null, true);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + 0.26; const x = cx + Math.cos(a) * (R + 0.01); const y = cy + Math.sin(a) * (R + 0.01); s.cyl(x, y, 0.022, zb, h + 0.02, g ? carve('#4a3020', '#f0c04a', true) : K.mat.logs('#7a5836')); }
  s.cyl(cx, cy, R + 0.03, h - 0.03, h + 0.01, wood(L >= 2 ? C.redD : C.tar));
  // daken boven elkaar
  let z = h; const rk = L <= 1 ? 'thatch' : g ? 'blue' : 'shake'; const cone = (rr, z0, hh) => s.cone(cx, cy, rr, z0, z0 + hh, L <= 1 ? roofM(rk) : round(roofM(rk))); let top;
  if (L <= 1) { cone(R + 0.13, z, 0.52); top = z + 0.52; for (const d of [[0.03, 0.02], [-0.04, 0.01], [0.01, -0.04]]) s.cap([cx - d[0], cy - d[1], top - 0.06], [cx + d[0] * 2, cy + d[1] * 2, top + 0.08], 0.011, wood('#5a3a22')); }
  else {
    cone(R + 0.13, z, 0.6); const r2 = 0.27; const z2 = z + 0.36; s.cyl(cx, cy, r2, z2 - 0.12, z2 + 0.14, wood(C.redD)); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; if (Math.cos(a) + Math.sin(a) > -0.5) s.ell(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2, z2 + 0.07, 0.036, 0.036, 0.045, fire('#ffcf78')); }
    cone(r2 + 0.12, z2 + 0.13, 0.44); top = z2 + 0.57;
    if (g) { const z3 = z2 + 0.38; const r3 = 0.13; s.cyl(cx, cy, r3, z3 - 0.1, z3 + 0.14, wood(C.ochre)); cone(r3 + 0.09, z3 + 0.13, 0.36); top = z3 + 0.49; s.ell(cx, cy, top - 0.02, 0.04, 0.04, 0.045, gold()); }
  }
  // ingang met een portiek
  s.box(cx - 0.13, cy + R - 0.12, 0, cx + 0.13, cy + R + 0.03, 0.34, wood(L >= 2 ? C.redD : C.tar)); portal(s, 'y', cy + R + 0.03, cx, 0, 0.15, 0.27, { t: 0.035, m: carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g), door: '#4f6f6a' });
  porch(s, 'y', cy + R + 0.03, cx, 0, 0.32, 0.35, 0.16, L <= 1 ? 'thatch' : g ? 'blue' : 'shake', { rh: 0.22, in: 0.2, heads: L >= 2 ? (g ? 'gold' : 'wood') : null, hk: 0.75, g, barge: carve(C.redD, g ? '#f0c04a' : '#e6d9b8', g) });
  s.box(cx + R - 0.06, cy - 0.1, 0.14, cx + R + 0.02, cy + 0.1, 0.3, wood(L >= 2 ? C.white : C.tar)); win(s, 'x', cx + R + 0.02, cy, 0.16, 0.13, 0.12, { frame: L >= 2 ? C.white : '#5a4028' }); s.box(cx - R - 0.02, cy - 0.1, 0.14, cx - R + 0.06, cy + 0.1, 0.3, wood(C.tar)); win(s, 'x', cx - R - 0.02, cy, 0.16, 0.13, 0.12, { back: true });
  s.box(cx - 0.1, cy - R - 0.02, 0.14, cx + 0.1, cy - R + 0.06, 0.3, wood(C.tar)); win(s, 'y', cy - R - 0.02, cx, 0.16, 0.13, 0.12, { back: true });
  // kring van runenstenen
  const pos = [[0.42, 0.62, 'y'], [0.66, 0.3, 'x'], [-0.62, 0.68, 'y'], [0.72, -0.12, 'x'], [0.08, 0.78, 'y'], [0.66, -0.52, 'x'], [-0.86, 0.42, 'y']].slice(0, [0, 4, 5, 7][Math.min(3, L)]);
  pos.forEach(([x, y, f], i) => runestone(s, x, y, 0.32 + (i % 3) * 0.05, 0.095, f, g ? { c2: '#4fc0e6', lit: true } : {}));
  K.fig(s, 0.14, 0.42, { body: '#5a5f8a', leg: '#4a3a2a', look: 'priest', weapon: 'staff' }, 'idle', 0); if (L >= 2) K.fig(s, -0.2, 0.72, { body: '#c08a34', leg: '#4a3a2a' }, 'walk', 2);
  campfire(s, 0.36, 0.18, 0.9); if (L >= 2) birch(s, 0.82, -0.82, 0.95); if (g) { birch(s, -0.85, -0.82, 0.8); lantern(s, -0.02, 0.56, 0.32); }
  if (v & 1) K.weaponRack(s, 0.9, 0.62); if (v & 2) K.target(s, 0.62, 0.86); if (v & 4) { s.cyl(0.88, 0.05, 0.01, 0, 0.3, wood(C.tar)); s.ell(0.88, 0.05, 0.24, 0.045, 0.055, 0.08, iron('#6a6f76')); s.ell(0.88, 0.05, 0.33, 0.04, 0.04, 0.03, iron('#8a9096')); }
  const A = { flag: K.flagPole(s, cx, cy, top - 0.05, 0.34), glow: [0.36, 0.18, 0.1] };
  if (v & 8) { s.box(0.42, 0.82, 0, 0.56, 0.94, 0.06, dry()); s.ell(0.49, 0.88, 0.09, 0.06, 0.06, 0.05, iron('#3a3c40')); }
  return A;
}

// ---------- gildehuis (2x2): een kade met een rij koopmanshuizen (zoals Bryggen in Bergen) ----------
// 1 twee lage huizen; 2 drie; 3 drie met een verdieping die uitsteekt en hijsbalken; 4 vier in vier kleuren met een galerij
// en een kraan; 5 vergulde windvaantjes en uithangborden.
function guild(s, st, L) {
  const g = L >= 5; K.ground(s, -0.98, -0.98, 0.98, 0.98, C.yard); boards(s, -0.97, 0.06, 0.97, 0.52, 0.025);
  const n = [0, 2, 3, 3, 4, 4][L]; const W = n === 4 ? 0.465 : 0.5; const two = L >= 3; const cols = [C.red, C.ochre, C.white, '#b8603a']; const y0 = -0.93; const A = {}; const xs = n === 4 ? -0.93 : n === 3 ? -0.92 : -0.75;
  for (let i = 0; i < n; i++) {
    const a = xs + i * W; const b = a + W - 0.012; const xm = (a + b) / 2; const y1 = i % 2 ? 0.0 : 0.04; const col = cols[i]; const zb = 0.07; const h1 = zb + (two ? 0.28 : 0.3); const up = 0.3 + (i % 2) * 0.05 + (g ? 0.03 : 0); const h = two ? h1 + up : h1 + (i % 2) * 0.03; const jut = two ? 0.05 : 0; const tc = col === C.white ? C.redD : C.white;
    foot(s, a, y0, b, y1, zb, C.stone); wall(s, two && L < 4 ? 'log' : col, a + 0.012, y0, b - 0.012, y1, zb, h1 + 0.002, { trim: tc, tr: 0.012, c: '#a87440' });
    if (two) { s.box(a + 0.004, y1 - 0.02, h1 - 0.01, b - 0.004, y1 + jut + 0.012, h1 + 0.022, L >= 4 ? carve('#4a3020', g ? '#f0c04a' : '#b98a4e', g) : wood(C.tar)); wall(s, col, a + 0.012, y0, b - 0.012, y1 + jut, h1 + 0.02, h, { trim: tc, tr: 0.012 }); }
    const r = curved(s, a + 0.012, y0, b - 0.012, y1 + jut, h - 0.004, two ? 0.44 : 0.36, 'y', roofM(L <= 1 ? 'thatch' : i % 2 ? 'shake' : L >= 4 ? 'red' : 'tar', wood(col)), 0, 0.018, 0.04);
    barge(s, r, g ? carve('#4a3020', '#f0c04a', true) : wood(tc), 0.032, 0.03, [1]); ridge(s, r, wood('#4a3422'), 0.013);
    const yf = y1 + jut; const zt = h + 0.09;
    portal(s, 'y', y1, xm + (i % 2 ? 0.07 : -0.07), zb, 0.11, 0.19, { t: 0.018, d: 0.02, m: wood(tc), door: ['#3f5f58', C.redD, '#4f6f8a', '#3f5f58'][i] }); win(s, 'y', y1, xm + (i % 2 ? -0.11 : 0.11), zb + 0.07, 0.09, 0.1, { frame: tc });
    if (two) for (const e of [-0.13, 0, 0.13]) win(s, 'y', yf, xm + e, h1 + 0.1, 0.075, 0.1, { frame: tc }); win(s, 'y', yf + 0.04, xm, zt, 0.08, 0.1, { frame: tc, sill: false });
    win(s, 'y', y0, xm, zb + 0.09, 0.1, 0.1, { back: true }); if (two) win(s, 'y', y0, xm, h1 + 0.1, 0.1, 0.1, { back: true });
    if (two && i !== 1) { const bz = h + 0.26; s.box(xm - 0.012, yf, bz, xm + 0.012, yf + 0.17, bz + 0.026, wood(C.tar)); s.cyl(xm, yf + 0.15, 0.004, bz - 0.3 - i * 0.04, bz, plain('#c9b48a')); if (i % 2) K.sacks(s, xm, yf + 0.2); else s.ell(xm, yf + 0.15, bz - 0.32 - i * 0.04, 0.045, 0.045, 0.05, plain('#cdb88c')); }
    if (g) { const p = r.pt(y1 + jut + 0.03, r.bc, r.rz(y1)); s.cyl(p[0], p[1], 0.007, p[2], p[2] + 0.14, gold()); s.poly([[1, 0, -0.6, p[0] + 0.1 - 0.6 * (p[2] + 0.09)], [-1, 0, 0, -p[0]], [0, 1, 0, p[1] + 0.004], [0, -1, 0, -p[1] + 0.004], [0, 0, 1, p[2] + 0.15], [0, 0, -1, -(p[2] + 0.07)]], [p[0], p[1] - 0.004, p[2] + 0.07, p[0] + 0.12, p[1] + 0.004, p[2] + 0.15], gold()); }
    if (i === n - 1) { win(s, 'x', b - 0.012, -0.6, zb + 0.08, 0.1, 0.1, { frame: tc }); win(s, 'x', b - 0.012, -0.25, zb + 0.08, 0.1, 0.1, { frame: tc }); if (two) for (const y of [-0.66, -0.42, -0.18]) win(s, 'x', b - 0.012, y, h1 + 0.1, 0.09, 0.1, { frame: tc }); }
    if (i === 0) { win(s, 'x', a + 0.012, -0.5, zb + 0.08, 0.1, 0.1, { back: true, frame: tc }); if (two) for (const y of [-0.66, -0.3]) win(s, 'x', a + 0.012, y, h1 + 0.1, 0.1, 0.1, { back: true, frame: tc }); }
    if (i === 1) { const f = r.pt(-0.7, r.bc, r.rz(-0.7)); A.flag = K.flagPole(s, f[0], f[1], f[2] - 0.04, 0.36); }
  }
  // goederen op de kade
  K.barrel(s, -0.86, 0.22); K.barrel(s, -0.76, 0.27); K.barrel(s, -0.84, 0.33); K.crate(s, 0.42, 0.24, 0.06); K.crate(s, 0.56, 0.22, 0.055); if (L >= 2) K.crate(s, 0.48, 0.23, 0.05, 0.1); K.sacks(s, -0.16, 0.28);
  stockfish(s, 0.1, 0.78, 'x', 6, 0.44, 0.3); K.fig(s, -0.45, 0.36, { body: '#5a7f8a', leg: '#4a3a2a', carry: 'food' }, 'walk', 1);
  if (L >= 2) { K.cart(s, -0.56, 0.74, 'sacks'); K.fig(s, 0.24, 0.36, { body: '#8e3a2a', leg: '#4a3a2a' }, 'idle', 0); }
  if (L >= 3) { longship(s, 0.68, 0.7, 'x', 0.5, { w: 0.15, h: 0.1, shields: false, c: '#9a6e40', g }); K.crate(s, 0.72, 0.36, 0.05); }
  if (L >= 4) { s.box(0.86, 0.3, 0, 0.91, 0.35, 0.74, wood('#7a5230')); s.cap([0.885, 0.325, 0.7], [0.6, 0.46, 0.8], 0.018, wood('#7a5230')); s.cyl(0.62, 0.45, 0.005, 0.38, 0.79, plain('#c9b48a')); K.crate(s, 0.62, 0.45, 0.05, 0.3); K.fig(s, 0.5, 0.42, { body: '#c08a34', leg: '#4a3a2a', carry: 'wood' }, 'walk', 4); }
  if (g) { lantern(s, -0.3, 0.58, 0.32); lantern(s, 0.38, 0.58, 0.32); }
  return A;
}

// ---------- bouwloods (2x2, 3 niveaus): scheepswerf ----------
// 1 een open loods met graszoden, een kiel met de eerste spanten; 2 alle spanten en de eerste planken, een gesloten loods;
// 3 een afgewerkt langschip met mast, schilden en drakenkop, een kraan en vaandels.
function lodge(s, st, L) {
  const g = L >= 3; const hon = '#c08c50'; K.ground(s, -0.98, -0.98, 0.98, 0.98, '#b39a68');
  const x0 = -0.92; const x1 = 0.34; const y0 = -0.93; const y1 = -0.38; const h = [0, 0.32, 0.38, 0.42][Math.min(3, L)]; const zb = 0.05; const A = {};
  if (L <= 1) { foot(s, x0, y0, x1, y1, 0.03); for (const x of [x0 + 0.03, -0.5, -0.08, x1 - 0.03]) for (const y of [y0 + 0.03, y1 - 0.03]) s.cyl(x, y, 0.024, 0, h, K.mat.logs(hon)); s.box(x0, y0, 0, x1, y0 + 0.03, h, wood(hon)); s.box(x0, y0, h - 0.04, x1, y1, h, wood(hon)); K.planks(s, -0.7, -0.6, 5); K.planks(s, -0.3, -0.6, 4); K.sacks(s, 0.1, -0.6); }
  else { foot(s, x0, y0, x1, y1, zb); wall(s, g ? C.blue : hon, x0, y0, x1, y1, zb, h + 0.004, { trim: g ? C.white : '#8a5f33' }); for (const a of [-0.72, -0.16]) { s.win('y', y1, a - 0.13, a + 0.13, zb, zb + 0.27, plain('#2a1e16')); s.box(a - 0.16, y1, zb + 0.27, a + 0.16, y1 + 0.03, zb + 0.305, g ? carve(C.redD, '#e6d9b8') : wood('#8a5f33')); } win(s, 'y', y1, 0.17, zb + 0.12, 0.11, 0.12); win(s, 'y', y1, -0.44, zb + 0.12, 0.11, 0.12); win(s, 'x', x1, -0.66, zb + 0.12, 0.12, 0.12); win(s, 'x', x0, -0.66, zb + 0.12, 0.12, 0.12, { back: true }); for (const a of [-0.6, -0.1]) win(s, 'y', y0, a, zb + 0.12, 0.12, 0.12, { back: true }); }
  const r = curved(s, x0, y0, x1, y1, h, [0, 0.32, 0.36, 0.42][Math.min(3, L)], 'x', roofM(L <= 2 ? 'turf' : 'shake', wood(g ? C.blue : hon)), 0.22, 0.08, 0.06); barge(s, r, g ? carve(C.redD, '#e6d9b8') : wood('#e0bd86'), 0.045, 0.06); ridge(s, r, wood('#6b4a30'), 0.018); if (g) ridgeDragons(s, r, 0.95, wood('#6e4a2a'), wood(C.red));
  // het schip op de helling
  const cy = 0.34; const cx = -0.02; const LL = 1.5; const z0 = 0.12; const nw = wood('#c89a5c');
  for (const x of [-0.5, -0.1, 0.3]) s.box(cx + x - 0.03, cy - 0.12, 0, cx + x + 0.03, cy + 0.12, z0 - 0.01, K.mat.logs('#8a6238'));
  if (!g) {
    s.hcyl('x', cy, z0 + 0.01, 0.025, cx - 0.52, cx + 0.52, nw); for (const e of [-1, 1]) { s.rcone([cx + e * 0.5, cy, z0 + 0.01], [cx + e * 0.7, cy, z0 + 0.16], 0.026, 0.024, nw); s.rcone([cx + e * 0.7, cy, z0 + 0.16], [cx + e * 0.76, cy, z0 + 0.38], 0.024, 0.02, nw); }
    dragon(s, cx + 0.76, cy, z0 + 0.37, 1, 0, 0.7, nw, L >= 2 ? wood(C.red) : nw);
    const ns = L >= 2 ? 9 : 5; for (let i = 0; i < ns; i++) { const t = (i - (ns - 1) / 2) / ((ns - 1) / 2 + 0.6); const x = cx + t * 0.62; const w = 0.2 * Math.sqrt(1 - t * t * 0.92); const zz = z0 + 0.03 + t * t * 0.1; for (const e of [-1, 1]) { s.rcone([x, cy, zz], [x, cy + e * w * 0.85, zz + 0.06], 0.014, 0.013, nw); s.rcone([x, cy + e * w * 0.85, zz + 0.06], [x, cy + e * w, zz + 0.25], 0.013, 0.01, nw); } }
    if (L >= 2) longship(s, cx, cy, 'x', 1.28, { z: z0, w: 0.34, h: 0.1, c: '#b8864a', shields: false });
    for (const [x, y] of [[-0.55, 0.62], [0.05, 0.64], [0.55, 0.6]]) { s.cap([x, y, 0], [x, y - 0.12, 0.3], 0.011, wood('#7a5836')); }
  } else { longship(s, cx, cy, 'x', LL, { z: z0, w: 0.36, h: 0.22, c: '#a8743e', mast: 0.95, sail: C.red }); for (const [x, y] of [[-0.45, 0.62], [0.4, 0.62]]) s.cap([x, y, 0], [x, y - 0.12, 0.26], 0.012, wood('#7a5836')); }
  // voorraad en werkers
  for (let k = 0; k < 2; k++) for (let i = 0; i < 3 - k; i++) s.hcyl('y', 0.62 + i * 0.09 + k * 0.045, 0.045 + k * 0.077, 0.045, -0.9, -0.42, K.mat.logs(i % 2 ? '#8a6238' : '#9a7044'));
  K.planks(s, -0.72, 0.84, 3 + L); K.planks(s, 0.6, -0.16, 4); K.barrel(s, 0.86, -0.18);
  K.fig(s, -0.2, 0.74, { body: '#8e3a2a', leg: '#4a3a2a', weapon: 'tool', tool: 'hammer' }, 'work', 2); if (L >= 2) K.fig(s, 0.36, 0.8, { body: '#5d7a52', leg: '#4a3a2a', weapon: 'tool', tool: 'axe' }, 'work', 5); if (g) K.fig(s, 0.52, -0.02, { body: '#c08a34', leg: '#4a3a2a', carry: 'wood' }, 'walk', 3);
  if (L >= 2) { wattle(s, -0.95, 0.96, -0.4, 0.96); wattle(s, 0.2, 0.96, 0.95, 0.96); }
  if (g) { s.box(-0.93, 0.08, 0, -0.88, 0.13, 0.8, wood('#7a5230')); s.cap([-0.905, 0.105, 0.76], [-0.6, 0.2, 0.86], 0.018, wood('#7a5230')); s.cyl(-0.61, 0.2, 0.005, 0.5, 0.85, plain('#c9b48a')); s.hcyl('x', 0.2, 0.46, 0.035, -0.76, -0.46, K.mat.logs('#9a7044')); lantern(s, 0.86, 0.8, 0.32); const f = r.pt(-0.6, r.bc, r.rz(-0.6)); A.flag = K.flagPole(s, f[0], f[1], f[2] - 0.04, 0.4); }
  return A;
}

// ---------- stadscentrum (2x2): van langhuis tot gouden koningshal ----------
// 1 een langhuis met graszoden; 2 groter, spanen, stenen voet, een portiek en schilden; 3 op een stenen terras met een
// trap, twee daken boven elkaar; 4 rode wanden, zijgevels en drakenkoppen; 5 een verguld dak, vuurschalen en vaandels.
function tc(s, st, L) {
  const g = L >= 5; const A = {}; const T = L >= 3 ? (L >= 4 ? 0.2 : 0.15) : 0; const cm = carve(L >= 4 ? '#5a2018' : '#4a3020', g ? '#f0c04a' : L >= 4 ? '#e0c890' : '#b98a4e', g); const hd = g ? 'gold' : L >= 4 ? 'red' : 'wood';
  if (L <= 2) {
    s.box(-0.96, 0.3, 0, 0.96, 0.92, 0.008, dirt(C.yard));
    const w = L === 1 ? 0.84 : 0.92; const y0 = -0.72; const y1 = L === 1 ? 0.12 : 0.2; const h = L === 1 ? 0.34 : 0.42; const zb = L === 1 ? 0.04 : 0.09;
    const r = hall(s, -w, y0, w, y1, 'x', { wall: L === 1 ? '#8a6644' : C.redD, roof: L === 1 ? 'turf' : 'shake', z0: zb, h, rh: L === 1 ? 0.52 : 0.62, bow: 0.22, oh: 0.1, oa: 0.06, barge: L === 1 ? wood(C.white) : cm, bd: 0.055, heads: 'wood', hk: L === 1 ? 0.95 : 1.2, rr: 0.022, cross: L === 1 ? 0.06 : 0 });
    portal(s, 'y', y1, 0, zb, 0.18, 0.26, { t: 0.036, m: cm, door: '#5a3a22' }); porch(s, 'y', y1, 0, 0, 0.36, zb + 0.34, 0.2, L === 1 ? 'turf' : 'shake', { rh: 0.24, barge: L === 1 ? wood(C.white) : cm, side: L === 1 ? C.tar : C.redD, heads: L === 2 ? 'wood' : null, hk: 0.8 });
    for (const a of L === 1 ? [-0.45, 0.45] : [-0.62, -0.36, 0.36, 0.62]) win(s, 'y', y1, a, zb + 0.13, 0.12, 0.12, { frame: L === 1 ? '#5a4028' : C.white, shut: L === 1 ? null : C.blue }); win(s, 'x', w, (y0 + y1) / 2, zb + 0.13, 0.14, 0.14, { frame: L === 1 ? '#5a4028' : C.white }); win(s, 'x', w + 0.055, (y0 + y1) / 2, h + 0.13, 0.13, 0.15, { sill: false }); win(s, 'x', -w, (y0 + y1) / 2, zb + 0.13, 0.14, 0.14, { back: true }); for (const a of [-0.5, 0, 0.5]) win(s, 'y', y0, a, zb + 0.13, 0.13, 0.13, { back: true });
    if (L === 2) { for (const a of [-0.49, -0.23, 0.23, 0.49]) shield(s, 'y', y1, a, zb + 0.2, 0.06, Math.round(a * 8) + 5); for (const y of [-0.55, 0.03]) shield(s, 'x', w, y, zb + 0.2, 0.06, y > 0 ? 1 : 0); }
    A.smoke = smokeHole(s, r, -0.36); const f = r.pt(0.3, r.bc, r.rz(0.3)); A.flag = K.flagPole(s, f[0], f[1], f[2] - 0.04, 0.44);
    campfire(s, -0.55, 0.62, 1.2); A.glow = [-0.55, 0.62, 0.1]; firewood(s, 0.8, 0.46, 'x', 3, 0.2); K.barrel(s, 0.52, 0.42); if (L === 2) { banner(s, -0.32, 0.5, 0.72, C.red); banner(s, 0.26, 0.5, 0.72, C.red); runestone(s, 0.62, 0.74, 0.4, 0.11); } else K.barrel(s, 0.62, 0.38);
    return A;
  }
  // terras met een brede trap
  s.box(-0.97, -0.95, 0, 0.97, 0.52, T, { k: 'stone', c: rgb('#a29c8e'), row: 0.065, bw: 0.13 }); s.box(-0.985, -0.965, T - 0.03, 0.985, 0.535, T, dry(C.stoneD));
  for (let k = 0; k < 4; k++) s.box(-0.26, 0.5, 0, 0.26, 0.86 - k * 0.09, (T * (k + 1)) / 4, { k: 'stone', c: rgb('#b0a999'), row: 0.05, bw: 0.16 });
  for (const x of [-0.33, 0.33]) { s.box(x - 0.055, 0.5, 0, x + 0.055, 0.8, T + 0.05, dry(C.stoneD)); dragon(s, x, 0.78, T + 0.07, 0, 1, L >= 4 ? 1.05 : 0.8, g ? gold() : wood('#6e4a2a'), g ? gold() : wood(C.red)); }
  const x0 = -0.86; const x1 = 0.86; const y0 = -0.84; const y1 = 0.2; const h = T + [0, 0, 0, 0.36, 0.4, 0.42][L]; const wc = L >= 4 ? C.red : C.ochre; const rk = L === 3 ? 'shake' : g ? 'gold' : 'tar';
  foot(s, x0, y0, x1, y1, T + 0.05); wall(s, wc, x0, y0, x1, y1, T + 0.04, h + 0.01, { trim: L >= 4 ? null : C.white });
  for (let i = 0; i <= 6; i++) { const a = x0 + ((x1 - x0) * i) / 6; if (Math.abs(a) > 0.2) s.box(a - 0.024, y1, T + 0.04, a + 0.024, y1 + 0.022, h, cm); } for (let i = 0; i <= 4; i++) { const b = y0 + ((y1 - y0) * i) / 4; s.box(x1, b - 0.024, T + 0.04, x1 + 0.022, b + 0.024, h, cm); }
  // onderste dak, daarboven een smallere verdieping met ramen en het grote gebogen dak
  const lo = curved(s, x0, y0, x1, y1, h, 0.6, 'x', roofM(rk, wood(wc)), 0.1, 0.12, 0.07); barge(s, lo, cm, 0.05); const yc = (y0 + y1) / 2;
  const uz0 = h + 0.3; const uz1 = uz0 + 0.24; const ux = 0.66; const uy = 0.24; wall(s, wc, -ux, yc - uy, ux, yc + uy, uz0 - 0.1, uz1 + 0.01, { trim: L >= 4 ? cm : C.white, tr: 0.02, fc: false });
  for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) { win(s, 'y', yc + uy, a, uz0 + 0.1, 0.1, 0.1, { sill: false }); if (a > -0.4 && a < 0.4) win(s, 'y', yc - uy, a, uz0 + 0.1, 0.1, 0.1, { sill: false, back: true }); }
  const up = curved(s, -ux, yc - uy, ux, yc + uy, uz1, 0.5, 'x', roofM(rk, wood(wc)), 0.24, 0.1, 0.09); barge(s, up, cm, 0.055); ridge(s, up, g ? gold() : wood('#3a2a1e'), 0.024); ridgeDragons(s, up, L >= 4 ? 1.5 : 1.25, g ? gold() : wood(L >= 4 ? C.red : '#6e4a2a'), g ? gold() : wood(L >= 4 ? '#d9a83a' : C.red)); 
  win(s, 'x', ux + 0.08, yc, uz1 + 0.1, 0.13, 0.15, { sill: false }); win(s, 'x', -ux - 0.08, yc, uz1 + 0.1, 0.13, 0.15, { sill: false, back: true });
  for (const b of [-0.6, -0.06]) win(s, 'x', x1, b, T + 0.15, 0.12, 0.13); shield(s, 'x', x1 + 0.004, yc, T + 0.22, 0.07, 0, g); for (const b of [-0.6, -0.06]) win(s, 'x', x0, b, T + 0.15, 0.12, 0.13, { back: true }); for (const a of [-0.6, -0.2, 0.2, 0.6]) win(s, 'y', y0, a, T + 0.15, 0.13, 0.13, { back: true });
  for (const a of [-0.715, -0.43, 0.43, 0.715]) win(s, 'y', y1, a, T + 0.13, 0.12, 0.13, { shut: L >= 4 ? null : C.blue }); if (L >= 4) for (const a of [-0.715, -0.43, 0.43, 0.715]) shield(s, 'y', y1 + 0.004, a, T + 0.33, 0.05, Math.round(a * 7) + 5, g);
  // hoge ingangsgevel
  const pw = 0.46; const ph = T + (L >= 4 ? 0.56 : 0.46); s.box(-pw / 2, y1 - 0.2, T, pw / 2, y1 + 0.1, ph + 0.01, wood(wc)); portal(s, 'y', y1 + 0.1, 0, T, 0.2, 0.3, { t: 0.045, d: 0.035, m: cm, door: '#5a3a22' });
  porch(s, 'y', y1 + 0.1, 0, T, pw + 0.05, ph - T, 0.15, rk, { rh: 0.4, in: 0.5, barge: cm, side: wc, heads: hd, hk: 1.05, pm: cm }); shield(s, 'y', y1 + 0.27, 0, ph + 0.13, 0.075, 0, g);
  if (L >= 4) { // zijvleugel met graszoden (4) of verguld (5) aan de rechterkant
    for (const x of [-0.66, 0.66]) { const q = curved(s, x - 0.17, y1 - 0.1, x + 0.17, y1 + 0.1, h - 0.02, 0.26, 'y', roofM(rk, wood(wc)), 0, 0.03, 0.03); barge(s, q, cm, 0.035, 0, [1]); ridgeDragons(s, q, 0.7, g ? gold() : wood(C.red), g ? gold() : wood('#d9a83a'), [1]); win(s, 'y', y1 + 0.13, x, h + 0.03, 0.1, 0.1, { sill: false }); }
  }
  A.smoke = smokeHole(s, up, -0.28); const f = up.pt(0.24, up.bc, up.rz(0.24)); A.flag = K.flagPole(s, f[0], f[1], f[2] - 0.04, 0.44);
  for (const x of [-0.62, 0.62]) { s.cyl(x, 0.42, 0.035, T, T + 0.2, g ? gold() : iron('#3a3c40')); s.cyl(x, 0.42, 0.07, T + 0.2, T + 0.24, g ? gold() : iron('#3a3c40')); flame(s, x, 0.42, T + 0.225, 1.15); } A.glow = [0.62, 0.42, T + 0.3];
  banner(s, -0.46, 0.62, 0.86, C.red, 'y', g); banner(s, 0.42, 0.62, 0.86, C.red, 'y', g); if (L >= 4) { K.fig(s, -0.5, 0.82, { body: '#6b2f22', leg: '#4a3a2a', look: 'huskarl', armor: true, team: C.red, weapon: 'axe' }, 'idle', 0); K.fig(s, 0.52, 0.82, { body: '#6b2f22', leg: '#4a3a2a', look: 'huskarl', armor: true, team: C.red, weapon: 'axe' }, 'idle', 0); }
  runestone(s, -0.78, 0.74, 0.4, 0.11); if (L >= 4) runestone(s, 0.8, 0.74, 0.46, 0.12, 'y', g ? { c2: '#e0a92e' } : {}); else { K.barrel(s, 0.72, 0.66); K.barrel(s, 0.82, 0.72); }
  return A;
}

// ---------- adelshof (2x2, 3 niveaus): het hof van de jarl ----------
// een huis van twee verdiepingen met een galerij en een lage vleugel. 1 stammen en rood; 2 een ronde toren, een tuin met
// berken; 3 blauw dak met goud, vaandels, vuurschalen en een gouden kroon op de toren.
function court(s, st, L) {
  const g = L >= 3; const cm = carve(g ? '#5a2018' : '#4a3020', g ? '#f0c04a' : '#c89a5c', g); K.ground(s, -0.98, -0.98, 0.98, 0.98, '#7f9148'); K.paving(s, -0.62, 0.1, -0.24, 0.97, '#b0a999'); s.box(-0.52, 0.12, 0, -0.34, 0.97, 0.022, K.mat.cloth('#a8322a', '#8c2a22')); K.paving(s, -0.24, -0.02, 0.96, 0.2, '#b0a999');
  const A = {}; const zb = 0.09; const rk = g ? 'blue' : 'shake';
  // vleugel rechts achteraan
  hall(s, -0.12, -0.92, 0.9, -0.34, 'x', { wall: C.ochre, roof: L <= 1 ? 'turf' : g ? 'blue' : 'turf', z0: 0.07, h: 0.4, rh: 0.36, bow: 0.12, oh: 0.07, oa: 0.05, trim: C.white, barge: cm, bd: 0.04, heads: g ? 'gold' : null, hk: 0.85 });
  for (const a of [0.3, 0.52, 0.74]) win(s, 'y', -0.34, a, 0.18, 0.11, 0.13, { shut: C.redD }); win(s, 'x', 0.9, -0.63, 0.18, 0.13, 0.13, { shut: C.redD }); win(s, 'x', 0.95, -0.63, 0.48, 0.11, 0.12, { sill: false }); for (const a of [0.15, 0.6]) win(s, 'y', -0.92, a, 0.18, 0.12, 0.13, { back: true });
  // hoofdhuis: onder stammen, boven rood met een galerij
  const x0 = -0.88; const x1 = 0.02; const y0 = -0.9; const y1 = -0.08; const h1 = zb + 0.34; const h2 = h1 + 0.34;
  foot(s, x0, y0, x1, y1, zb); wall(s, 'log', x0 + 0.03, y0 + 0.03, x1 - 0.03, y1, zb, h1, { c: '#b07c46' }); s.box(x0 - 0.03, y0 - 0.01, h1 - 0.01, x1 + 0.09, y1 + 0.14, h1 + 0.03, cm); wall(s, C.red, x0, y0 + 0.01, x1, y1, h1 + 0.03, h2, { trim: C.white });
  const r = curved(s, x0, y0, x1, y1 + 0.1, h2, 0.56, 'y', roofM(rk, wood(C.red)), 0.12, 0.1, 0.06); barge(s, r, cm, 0.05, 0.05); ridge(s, r, g ? gold() : wood('#4a3422'), 0.02); ridgeDragons(s, r, 1.15, g ? gold() : wood('#6e4a2a'), g ? gold() : wood(C.red));
  // galerij: stijlen, leuning
  for (let i = 0; i <= 4; i++) { const a = x0 + 0.01 + ((x1 - x0 - 0.02) * i) / 4; s.box(a - 0.018, y1 + 0.095, zb, a + 0.018, y1 + 0.13, h2 + 0.01, cm); } s.box(x0, y1 + 0.1, h1 + 0.03, x1, y1 + 0.122, h1 + 0.13, wood(C.ochre)); s.box(x0, y1 + 0.096, h1 + 0.125, x1, y1 + 0.13, h1 + 0.145, wood(C.white));
  const xm = (x0 + x1) / 2; portal(s, 'y', y1, xm, zb, 0.18, 0.26, { t: 0.036, m: cm, door: '#4f6f8a' }); for (const a of [-0.3, 0.3]) win(s, 'y', y1, xm + a, zb + 0.1, 0.12, 0.13, { shut: C.redD }); for (const a of [-0.27, 0, 0.27]) win(s, 'y', y1, xm + a, h1 + 0.12, 0.12, 0.15); win(s, 'y', y1 + 0.16, xm, h2 + 0.12, 0.14, 0.17, { sill: false });
  for (const b of [-0.68, -0.4]) { win(s, 'x', x1, b, h1 + 0.12, 0.12, 0.14); win(s, 'x', x0, b, h1 + 0.12, 0.12, 0.14, { back: true }); win(s, 'x', x0 + 0.03, b, zb + 0.1, 0.12, 0.13, { back: true }); } for (const a of [-0.65, -0.25]) win(s, 'y', y0 + 0.01, a, h1 + 0.12, 0.12, 0.14, { back: true });
  s.box(xm - 0.16, y1 + 0.13, 0, xm + 0.16, y1 + 0.24, zb * 0.5, dry()); A.smoke = smokeHole(s, r, -0.62);
  const f = r.pt(-0.3, r.bc, r.rz(-0.3)); A.flag = K.flagPole(s, f[0], f[1], f[2] - 0.04, 0.4);
  if (L >= 2) { // ronde toren in de hoek
    const tx = 0.2; const ty = -0.22; const H = g ? 0.98 : 0.86; s.frustum(tx, ty, 0.21, 0.18, 0, H, round({ k: 'stone', c: rgb('#a8a294'), row: 0.06, bw: 0.11 }), null, true); s.cyl(tx, ty, 0.225, H - 0.02, H + 0.2, wood(g ? C.red : C.ochre)); s.cyl(tx, ty, 0.235, H - 0.03, H + 0.01, cm); for (const [f0, c] of [['y', ty + 0.225], ['x', tx + 0.225]]) win(s, f0, c, f0 === 'y' ? tx : ty, H + 0.05, 0.1, 0.11, { sill: false }); win(s, 'y', ty + 0.2, tx, 0.42, 0.08, 0.13); win(s, 'x', tx + 0.2, ty, 0.42, 0.08, 0.13);
    s.cone(tx, ty, 0.33, H + 0.18, H + 0.62, round(roofM(rk))); if (g) K.crown(s, tx, ty, H + 0.58, 0.075); else s.ell(tx, ty, H + 0.63, 0.03, 0.03, 0.04, iron());
    birch(s, 0.8, 0.5, 1.0); birch(s, 0.55, 0.78, 0.85); flowers(s, 0.72, 0.32, 0); flowers(s, 0.4, 0.42, 2); flowers(s, -0.72, 0.32, 1);
    K.water(s, 0.16, 0.42, 0.42, 0.66, 0.04, '#8f8a80');
  } else { flowers(s, 0.4, 0.3, 0); flowers(s, -0.74, 0.3, 1); spruce(s, 0.78, 0.62, 0.7); }
  K.fig(s, -0.43, 0.42, { body: '#5a2a5a', look: 'noble' }); K.fig(s, -0.72, 0.62, { body: '#6b2f22', leg: '#4a3a2a', look: 'huskarl', armor: true, team: C.red, weapon: 'axe' }); if (L >= 2) K.fig(s, -0.14, 0.62, { body: '#6b2f22', leg: '#4a3a2a', look: 'huskarl', armor: true, team: C.red, weapon: 'axe' });
  if (g) { banner(s, -0.76, 0.86, 0.8, C.blue, 'y', true); banner(s, -0.18, 0.86, 0.8, C.blue, 'y', true); for (const x of [-0.8, 0.06]) { s.cyl(x, 0.14, 0.03, 0, 0.2, gold()); s.cyl(x, 0.14, 0.06, 0.2, 0.235, gold()); flame(s, x, 0.14, 0.22, 1); } A.glow = [0.06, 0.14, 0.28]; }
  wattle(s, 0.0, 0.95, 0.95, 0.95, 0.12); wattle(s, 0.95, 0.3, 0.95, 0.95, 0.12);
  return A;
}

// ---------- kathedraal (3x3, ontworpen op -1..1): staafkerk ----------
// 1 een houten kerk met een omgang en een torentje; 2 kruisvormige daken met drakenkoppen, een hogere toren; 3 vijf daken boven
// elkaar, verguld snijwerk, een gouden spits en een kerkhof met een poort.
function cathedral(s, st, L) {
  const g = L >= 3; const cx = -0.08; const cy = -0.1; const cm = carve('#4a2a1a', g ? '#f0c04a' : '#d0a468', g); const wm = wood(L <= 1 ? '#8a5f38' : '#9a6234'); const rk = L <= 1 ? 'shake' : g ? 'holy' : 'tar'; const hm = g ? gold() : wood('#8a5a30'); const hm2 = g ? gold() : wood(C.red);
  s.box(-0.98, -0.98, 0, 0.98, 0.98, 0.008, { k: 'turf', c: rgb('#6f8a40'), fl: 0.05 }); K.paving(s, cx - 0.14, 0.5, cx + 0.14, 0.98, '#b0a999', 0.014);
  const R = 0.72; s.box(cx - R, cy - R, 0, cx + R, cy + R, 0.05, dry());
  // omgang (svalgang) met een open boogjesrand
  const q = 0.66; const zg = 0.24; s.box(cx - q, cy - q, 0.05, cx + q, cy + q, zg, wm); for (const [f, c, bk] of [['y', cy + q, 0], ['x', cx + q, 0], ['y', cy - q, 1], ['x', cx - q, 1]]) { const m0 = f === 'y' ? cx : cy; for (let a = -0.56; a <= 0.57; a += 0.14) { if (f === 'y' && !bk && Math.abs(a) < 0.13) continue; const lo = bk ? c - 0.01 : c; if (f === 'y') s.box(m0 + a - 0.04, lo, 0.14, m0 + a + 0.04, lo + 0.01, 0.215, plain('#2a1a12')); else s.box(lo, m0 + a - 0.04, 0.14, lo + 0.01, m0 + a + 0.04, 0.215, plain('#2a1a12')); } }
  s.box(cx - q - 0.012, cy - q - 0.012, zg - 0.02, cx + q + 0.012, cy + q + 0.012, zg + 0.012, cm);
  s.hip(cx - q, cy - q, cx + q, cy + q, zg, 0.62, roofM(rk), 0.06);
  // schip met kruisvormig dak
  const b = 0.44; const z1 = 0.58; wall(s, L <= 1 ? '#8a5f38' : '#9a6234', cx - b, cy - b, cx + b, cy + b, 0.3, z1, { trim: cm, tr: 0.022, fc: false }); for (const a of [-0.28, 0, 0.28]) { win(s, 'y', cy + b, cx + a, 0.46, 0.08, 0.08, { sill: false, frame: '#e0c890' }); win(s, 'x', cx + b, cy + a, 0.46, 0.08, 0.08, { sill: false, frame: '#e0c890' }); win(s, 'y', cy - b, cx + a, 0.46, 0.08, 0.08, { sill: false, back: true, frame: '#e0c890' }); win(s, 'x', cx - b, cy + a, 0.46, 0.08, 0.08, { sill: false, back: true, frame: '#e0c890' }); }
  const cross = (w, d, z, h, k, oh) => { for (const al of ['x', 'y']) { const r = al === 'x' ? curved(s, cx - w, cy - d, cx + w, cy + d, z, h, 'x', roofM(rk, wm), 0, oh, 0.03) : curved(s, cx - d, cy - w, cx + d, cy + w, z, h, 'y', roofM(rk, wm), 0, oh, 0.03); barge(s, r, cm, 0.026); ridge(s, r, hm, 0.012); if (k) ridgeDragons(s, r, k, hm, hm2); if (w > 0.3) { win(s, al, (al === 'x' ? cx : cy) + w + 0.03, al === 'x' ? cy : cx, z + 0.07, 0.09, 0.1, { sill: false, frame: '#e0c890' }); win(s, al, (al === 'x' ? cx : cy) - w - 0.03, al === 'x' ? cy : cx, z + 0.07, 0.09, 0.1, { sill: false, back: true, frame: '#e0c890' }); } } };
  let z = z1; let top;
  if (L >= 2) { s.hip(cx - b, cy - b, cx + b, cy + b, z - 0.005, 0.4, roofM(rk), 0.05); cross(b + 0.02, 0.24, z, 0.4, 0.95, 0.04); z += 0.34; } else { cross(b + 0.03, b - 0.02, z, 0.5, 0.8, 0.05); z += 0.42; }
  // toren
  const T = L === 1 ? [[0.17, 0.2, 0.3]] : L === 2 ? [[0.24, 0.24, 0.22], [0.14, 0.2, 0.42]] : [[0.27, 0.24, 0.24], [0.19, 0.2, 0.18], [0.115, 0.18, 0.56]];
  T.forEach(([w, hh, rh], i) => {
    wall(s, L <= 1 ? '#8a5f38' : '#9a6234', cx - w, cy - w, cx + w, cy + w, z - 0.1, z + hh, { trim: cm, tr: 0.014, fc: false }); for (const f of ['x', 'y']) { const c = f === 'x' ? cx : cy; win(s, f, c + w, f === 'x' ? cy : cx, z + 0.08, w * 0.5, 0.09, { sill: false, frame: '#e0c890' }); win(s, f, c - w, f === 'x' ? cy : cx, z + 0.08, w * 0.5, 0.09, { sill: false, back: true, frame: '#e0c890' }); }
    if (i < T.length - 1) { s.hip(cx - w, cy - w, cx + w, cy + w, z + hh, rh * 1.25, roofM(rk), 0.07); cross(w + 0.03, w * 0.5, z + hh, rh * 0.86, i === 0 ? 0.72 : 0.5, 0.03); z += hh + rh * 0.66; } else { s.hip(cx - w, cy - w, cx + w, cy + w, z + hh, rh, roofM(g ? 'gold' : rk), 0.06); top = z + hh + rh; }
  });
  s.cyl(cx, cy, 0.009, top - 0.06, top + 0.14, g ? gold() : iron()); s.box(cx - 0.045, cy - 0.007, top + 0.07, cx + 0.045, cy + 0.007, top + 0.088, g ? gold() : iron()); s.ell(cx, cy, top - 0.01, 0.026, 0.026, 0.022, g ? gold() : iron());
  // ingang
  s.box(cx - 0.13, cy + q - 0.02, 0, cx + 0.13, cy + q + 0.09, 0.27, wm); portal(s, 'y', cy + q + 0.09, cx, 0.02, 0.13, 0.19, { t: 0.034, m: cm, door: g ? '#8a3524' : '#5a3a22' }); { const r = curved(s, cx - 0.15, cy + q - 0.24, cx + 0.15, cy + q + 0.11, 0.265, 0.2, 'y', roofM(rk, wm), 0, 0.035, 0.02); barge(s, r, cm, 0.026, 0, [1]); ridgeDragons(s, r, 0.62, hm, hm2, [1]); }
  // kerkhof
  const wx = 0.94; const ws = (a, b0, c, d) => s.box(a, b0, 0, c, d, 0.075, dry('#8f8a80')); if (L >= 2) { ws(-wx - 0.03, wx - 0.03, cx - 0.17, wx + 0.03); ws(cx + 0.17, wx - 0.03, wx + 0.03, wx + 0.03); ws(wx - 0.03, -wx, wx + 0.03, wx); ws(-wx - 0.03, -wx, -wx + 0.03, wx); }
  if (g) { for (const x of [cx - 0.16, cx + 0.16]) s.box(x - 0.018, wx - 0.05, 0, x + 0.018, wx + 0.05, 0.27, cm); const r = curved(s, cx - 0.19, wx - 0.09, cx + 0.19, wx + 0.09, 0.27, 0.14, 'x', roofM('turf', wm), 0, 0.02, 0.02); barge(s, r, cm, 0.02); }
  runestone(s, 0.62, 0.74, 0.22, 0.07, 'y', { c2: g ? '#e0a92e' : undefined }); runestone(s, -0.64, 0.76, 0.2, 0.065); if (L >= 2) { runestone(s, 0.8, 0.2, 0.2, 0.065, 'x'); birch(s, 0.8, -0.3, 0.42); birch(s, -0.82, 0.5, 0.4); } spruce(s, 0.82, 0.52, 0.34);
  K.fig(s, cx - 0.04, 0.82, { body: '#efe6d0', look: 'priest', weapon: 'staff' }); if (L >= 2) K.fig(s, 0.34, 0.8, { body: '#5a7f8a', leg: '#4a3a2a' }, 'walk', 2); if (g) { for (const x of [-0.3, 0.16]) lantern(s, x, 0.72, 0.2); }
  return { glow: [cx, cy + 0.12, z + 0.1] };
}

// ---------- monument (3x3, ontworpen op 4x4): Yggdrasil, de wereldboom ----------
// 1 een jonge boom op een heuvel in een kring van runenstenen; 2 een dikke stam met wortels en een zodenhuisje eronder; 3 de boom groeit
// door een grote hal; 4 een reuzenkroon, een langschip op een vijver en lantaarns in de takken; 5 gouden bladeren en appels, een
// verguld dak en runen die oplichten.
function monument(s, st, L) {
  const g = L >= 5; const cx = -0.3; const cy = -0.3; const Q = [0, 0.55, 0.76, 0.94, 1.1, 1.18][L]; const A = {}; const cm = carve('#4a3020', g ? '#f0c04a' : '#c89a5c', g);
  K.ground(s, -1.98, -1.98, 1.98, 1.98, '#6f8a42'); s.ell(cx, cy, 0, 1.5, 1.5, 0.26, { k: 'turf', c: rgb('#5f7c38'), fl: 0.09 }, 0); const zm = 0.24;
  s.box(cx - 0.17, cy + 0.9, 0, cx + 0.17, 1.98, 0.02, dirt('#b09a6c'));
  // stam, wortels en takken
  const bk = { k: 'bark', c: rgb('#7a5c42') }; const H = 1.62 * Q + 0.1; const rt = 0.3 * Q;
  s.rcone([cx, cy, 0.05], [cx + 0.03, cy, zm + H * 0.42], rt * 1.25, rt * 0.8, bk); s.rcone([cx + 0.03, cy, zm + H * 0.42], [cx - 0.02, cy + 0.02, zm + H * 0.9], rt * 0.8, rt * 0.5, bk);
  const nr = 8; for (let i = 0; i < nr; i++) { const a = (i / nr) * 6.283 + 0.3; const l = (0.62 + 0.2 * ((i * 3) % 4) / 3) * (0.5 + Q * 0.7); const p = [cx + Math.cos(a) * l * 0.42, cy + Math.sin(a) * l * 0.42, zm + 0.1 * Q]; const e = [cx + Math.cos(a + 0.2) * l, cy + Math.sin(a + 0.2) * l, zm - 0.14]; s.rcone([cx + Math.cos(a) * rt * 0.4, cy + Math.sin(a) * rt * 0.4, zm + 0.34 * Q], p, rt * 0.5, rt * 0.34, bk); s.rcone(p, e, rt * 0.34, rt * 0.12, bk); }
  const pal = g ? ['#8a6418', '#d8a22c', '#f2c244'] : ['#2f5224', '#4f7d30', '#86ad48']; const zc = zm + H; const crown = [];
  const nb = L <= 1 ? 5 : 9; for (let i = 0; i < nb; i++) { const a = i * 2.39996 + 0.5; const f = 0.45 + 0.55 * Math.sqrt((i + 0.6) / nb); const l = 1.12 * Q * f; const z = zc + (0.62 - f * 0.72) * 0.75 * Q; const e = [cx + Math.cos(a) * l, cy + Math.sin(a) * l, z]; s.rcone([cx, cy, zm + H * (0.62 + 0.2 * (1 - f))], [cx + Math.cos(a) * l * 0.55, cy + Math.sin(a) * l * 0.55, z - 0.1 * Q], rt * 0.34, rt * 0.2, bk); s.rcone([cx + Math.cos(a) * l * 0.55, cy + Math.sin(a) * l * 0.55, z - 0.1 * Q], e, rt * 0.2, rt * 0.08, bk); crown.push(e); }
  crown.push([cx, cy, zc + 0.55 * Q]); let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  crown.forEach((e, i) => tuftOf(s, e[0], e[1], e[2] + 0.1 * Q, (0.42 + 0.06 * (i % 3)) * Q, 0.27 * Q, pal, rnd, L <= 1 ? 12 : 14, 0.44, -0.35));
  if (g) crown.forEach((e, i) => { for (let k = 0; k < 3; k++) { const a = i * 1.7 + k * 2.1; s.ell(e[0] + Math.cos(a) * 0.36, e[1] + Math.sin(a) * 0.36, e[2] - 0.02 + 0.06 * k, 0.045, 0.045, 0.036, gold()); } });
  // runenstenen
  const nstone = [0, 6, 7, 8, 8, 8][L]; for (let i = 0; i < nstone; i++) { const a = (i / nstone) * 6.283 + 0.4; const x = cx + Math.cos(a) * 1.62; const y = cy + Math.sin(a) * 1.62; if (x > 1.9 || y > 1.9) continue; if (Math.abs(x - cx) < 0.3 && y > 0) continue; if (L >= 4 && x > 0.6 && y > 0.3) continue; runestone(s, x, y, 0.42 + (i % 3) * 0.05, 0.13, Math.abs(Math.cos(a)) > 0.7 ? 'x' : 'y', g ? { c2: '#4fc0e6', lit: true } : {}); }
  // hal rond de stam
  if (L === 2) { hall(s, cx - 0.3, cy + 0.28, cx + 0.3, cy + 0.86, 'y', { wall: 'log', roof: 'turf', z0: 0.1, h: 0.44, rh: 0.34, bow: 0.08, oh: 0.09, oa: 0.06, barge: wood(C.white), bd: 0.045, cross: 0.06 }); portal(s, 'y', cy + 0.86, cx, 0.1, 0.18, 0.26, { t: 0.035, m: carve(), door: C.redD }); win(s, 'x', cx + 0.3, cy + 0.6, 0.2, 0.13, 0.13); }
  if (L >= 3) {
    const rk = g ? 'gold' : L >= 4 ? 'red' : 'shake'; const wc = L >= 4 ? C.red : C.ochre; const w = 1.02; const d = 0.34; s.box(cx - w - 0.08, cy - d - 0.08, 0, cx + w + 0.08, cy + d + 0.08, 0.2, dry()); s.box(cx - d - 0.08, cy - w - 0.08, 0, cx + d + 0.08, cy + w + 0.08, 0.2, dry());
    for (const al of ['x', 'y']) { const X = al === 'x'; const b = X ? [cx - w, cy - d, cx + w, cy + d] : [cx - d, cy - w, cx + d, cy + w]; wall(s, wc, ...b, 0.2, 0.52, { trim: C.white, tr: 0.022 }); const r = curved(s, ...b, 0.52, 0.42, al, roofM(rk, wood(wc)), -0.0, 0.1, 0.06); barge(s, r, cm, 0.05); ridge(s, r, g ? gold() : wood('#4a3422'), 0.02); ridgeDragons(s, r, 1.35, g ? gold() : wood('#6e4a2a'), g ? gold() : wood(C.red)); }
    portal(s, 'y', cy + w, cx, 0.2, 0.2, 0.26, { t: 0.04, m: cm, door: '#5a3a22' }); portal(s, 'x', cx + w, cy, 0.2, 0.2, 0.26, { t: 0.04, m: cm, door: '#5a3a22' }); for (const a of [0.52, 0.8]) { win(s, 'x', cx + d, cy + a, 0.29, 0.12, 0.13); win(s, 'y', cy + d, cx + a, 0.29, 0.12, 0.13); win(s, 'y', cy + d, cx - a, 0.29, 0.12, 0.13); win(s, 'x', cx + d, cy - a, 0.29, 0.12, 0.13); win(s, 'x', cx - d, cy + a, 0.29, 0.12, 0.13, { back: true }); win(s, 'x', cx - d, cy - a, 0.29, 0.12, 0.13, { back: true }); win(s, 'y', cy - d, cx + a, 0.29, 0.12, 0.13, { back: true }); win(s, 'y', cy - d, cx - a, 0.29, 0.12, 0.13, { back: true }); }
    win(s, 'y', cy + w + 0.06, cx, 0.62, 0.13, 0.13, { sill: false }); win(s, 'x', cx + w + 0.06, cy, 0.62, 0.13, 0.13, { sill: false }); s.box(cx - 0.2, cy + w + 0.02, 0, cx + 0.2, cy + w + 0.2, 0.1, dry()); s.box(cx + w + 0.02, cy - 0.2, 0, cx + w + 0.2, cy + 0.2, 0.1, dry());
    A.smoke = [cx + 0.7, cy, 0.98];
  }
  if (L >= 4) { // vijver met een langschip, lantaarns in de takken
    s.ell(1.18, 1.12, 0, 0.74, 0.66, 0.035, K.mat.rock('#8f8a80'), 0); s.ell(1.18, 1.12, 0, 0.66, 0.58, 0.042, { k: 'water' }, 0); longship(s, 1.18, 1.12, 'x', 1.02, { z: 0.02, w: 0.24, h: 0.14, c: '#8a5f38', mast: 0.72, sail: g ? '#c08a2c' : C.red, g });
    crown.slice(0, 8).forEach((e, i) => { const x = cx + (e[0] - cx) * 0.8; const y = cy + (e[1] - cy) * 0.8; const z = e[2] - 0.34 - (i % 3) * 0.06; s.cyl(x, y, 0.005, z + 0.06, e[2] - 0.05, plain('#3a2a1e')); s.ell(x, y, z + 0.03, 0.035, 0.035, 0.036, fire('#ffd27a')); });
    banner(s, cx - 0.42, 1.5, 0.86, C.red, 'y', g); banner(s, cx + 0.32, 1.5, 0.86, C.red, 'y', g);
  } else if (L >= 2) { campfire(s, 0.9, 1.1, 1.3); }
  K.fig(s, cx - 0.06, 1.56, { body: '#efe6d0', look: 'priest', weapon: 'staff' }); if (L >= 2) { birch(s, 1.7, -1.55, 1.1); birch(s, -1.65, 1.5, 1.0); spruce(s, -1.6, -1.6, 0.9); } if (L >= 3) flowers(s, 1.6, -0.5, 0);
  A.glow = [cx, cy + 0.4, zc]; return A;
}

// ---------- haven (1x1): botenhuizen (naust) aan het water ----------
// variant = de kant van het water; assen u en v van shore() in civkit.js. 1 een houten botenhuis en een faering op de oever; 2 rood met
// graszoden, een langere steiger; 3 twee botenhuizen op een stenen kade met een schip op de helling; 4 drie in kleuren, een steiger met
// schilden en drakenkoppen, een kraan; 5 verguld snijwerk, een runensteen en een vuurbaken op een toren van stammen.
function harbor(s, st, L, variant = 0) {
  const h = shore(s, variant).as('vikings'); const g = L >= 5; const A = {}; const P = (u, v) => h.U(u, v); const n = L >= 4 ? 3 : L >= 3 ? 2 : 1; const cols = L <= 1 ? ['#8a6644'] : [C.red, C.ochre, C.white];
  h.box(-0.48, -0.48, 0, 0.44, 0.48, 0.01, dirt()); if (L === 2) h.box(0.36, -0.47, -0.12, 0.48, 0.47, 0.035, dry()); if (L >= 3) { h.box(0.08, -0.48, 0, 0.42, 0.48, 0.016, { k: 'stone', c: rgb('#a39c90'), row: 0.075, bw: 0.09 }); h.box(0.4, -0.5, -0.14, 0.5, 0.5, 0.036, dry()); h.box(0.388, -0.505, 0.03, 0.512, 0.505, 0.047, dry('#b3ada1')); }
  // botenhuizen: gebogen daken met de nok naar het water, grote deuren open
  const W = n === 3 ? 0.3 : n === 2 ? 0.37 : 0.42; const vs = n === 3 ? [-0.31, 0, 0.31] : n === 2 ? [-0.27, 0.12] : [-0.22];
  vs.forEach((vm, i) => {
    const a = vm - W / 2 + 0.012; const e = vm + W / 2 - 0.012; const u1 = n === 3 && i === 1 ? -0.02 : n === 3 ? 0.06 : 0.1; const zw = 0.28 + (n > 1 && i === 0 ? 0.05 : 0) + (L >= 2 ? 0.03 : 0); const b4 = h.R(-0.46, a, u1, e); const col = cols[i]; const tc = col === C.white ? C.redD : C.white; const tm = L <= 1 ? C.tar : tc;
    foot(s, ...b4, 0.045); wall(s, col, ...b4, 0.045, zw + 0.004, { trim: tm, tr: 0.012 }); const r = curved(s, ...b4, zw, L <= 1 ? 0.27 : 0.29, h.al, roofM(L <= 1 ? 'thatch' : ['turf', L >= 4 ? 'tar' : 'shake', g ? 'royal' : 'turf'][i], wood(col)), 0.09, L <= 2 ? 0.055 : 0.025, 0.045);
    barge(s, r, g ? carve('#4a3020', '#f0c04a', true) : wood(tm), 0.032, 0.035); ridge(s, r, wood('#4a3422'), 0.012); if (L >= 4 && (g || i === 0)) ridgeDragons(s, r, 0.62, g ? gold() : wood(C.red), g ? gold() : wood('#d9a83a'));
    const dw = n === 1 ? 0.13 : n === 2 ? 0.115 : 0.095; h.pane('+u', u1, vm - dw - 0.02, vm + dw + 0.02, 0.0, 0.275, wood(tm), 0.014); h.pane('+u', u1, vm - dw, vm + dw, 0.0, 0.255, plain('#1f1712'), 0.02); for (const sg of [-1, 1]) h.box(u1 + 0.006, vm + sg * dw - 0.008, 0.02, u1 + 0.1, vm + sg * dw + 0.008, 0.245, K.mat.door('#7a5230')); // open deuren
    { const [f, q, m] = h.on('-u', -0.46, vm); win(s, f[1], q, m, 0.13, 0.1, 0.1, { back: f[0] === '-', frame: L <= 1 ? '#5a4028' : tc }); } const zf = zw + 0.17; const [f, q, m] = h.on('+u', u1, vm); if (L >= 2) shield(s, f[1], f[0] === '+' ? q + 0.004 : q - 0.02, m, zf - 0.06, 0.045, i * 2 + 1, g);
  });
  for (const [n2, v] of [['+v', vs[vs.length - 1] + W / 2 - 0.012], ['-v', vs[0] - W / 2 + 0.012]]) for (const u of [-0.33, -0.1]) { const [f, q, m] = h.on(n2, v, u); win(s, f[1], q, m, 0.13, 0.09, 0.09, { back: f[0] === '-', frame: L <= 1 ? '#5a4028' : C.white }); }
  // schepen: op rollen in en voor de botenhuizen
  const rolls = (v, u0, u1) => { for (let u = u0; u <= u1; u += 0.11) h.hcyl('v', u, 0.02, 0.017, v - 0.1, v + 0.1, pole('#7a5632')); };
  if (L <= 2) { h.boat('vikings', 0, -0.03, 0.25, 0.03, -0.08, 0.84, 0.02); rolls(0.25, -0.22, 0.2); rolls(-0.22, 0.17, 0.3); stockfish(s, ...P(L <= 1 ? -0.42 : -0.42, 0.24), h.ac, 4, 0.28, 0.25); } else if (L === 3) { h.boat('vikings', 0, 0.2, 0.12, 0.05, 0, 0.8, 0.06); rolls(0.12, 0.2, 0.44); stockfish(s, ...P(-0.2, 0.42), h.al, 6, 0.42, 0.25); } else { h.boat('vikings', 0, 0.15, 0.31, 0.05, 0, 0.72, 0.06); rolls(0.31, 0.16, 0.44); h.boat('vikings', 0, 0.12, -0.31, 0.05, 0, 0.72, 0.06); rolls(-0.31, 0.16, 0.44); }
  // steiger: gesneden palen, vanaf 4 schilden langs de rand en drakenkoppen op de kop
  const jl = [0, 1.12, 1.3, 1.4, 1.46, 1.38][L]; const jw = L >= 3 ? 0.12 : 0.1; const z = L >= 3 ? 0.08 : 0.085; h.pier(L >= 3 ? 0.46 : 0.36, jl, { w: jw, z, c: '#a57d50', post: L >= 4 ? carve(g ? '#5a2018' : '#4a3020', g ? '#f0c04a' : '#c89a5c', g) : pole('#6b4a30'), r: L >= 4 ? 0.023 : 0.02, h: L >= 4 ? 0.09 : 0.05, endH: L >= 4 ? 0.2 : 0.13, rope: L < 4, cap: (u, v, q, end) => { if (L >= 4 && end && !g) { const [x, y] = P(u, v); dragon(s, x, y, q + 0.01, h.dx, h.dy, 0.55, wood(C.red), wood('#d9a83a')); } else if (L >= 3) h.cone(u, v, 0.024, q, q + 0.035, g ? gold() : wood('#c9a468')); } });
  if (L >= 4) { h.cap([0.52, jw + 0.012, z + 0.075], [jl - 0.03, jw + 0.012, z + 0.075], 0.008, wood('#6b4a2e')); h.cap([0.52, -jw - 0.012, z + 0.075], [jl - 0.03, -jw - 0.012, z + 0.075], 0.008, wood('#6b4a2e')); for (const n2 of ['+v', '-v']) for (let i = 0; i < 6; i++) { const u = 0.62 + i * 0.13; if (u > jl - 0.12) continue; const [f, q, m] = h.on(n2, (n2[0] === '+' ? 1 : -1) * (jw + 0.026), u); shield(s, f[1], f[0] === '+' ? q : q - 0.016, m, z + 0.035, 0.05, i, g); } }
  if (L === 3) { const [x, y] = P(jl - 0.1, -jw + 0.02); lantern(s, x, y, 0.4); }
  if (L >= 3) h.crane(L >= 4 ? 0.42 : 0.4, L >= 4 ? -0.17 : -0.4, 0.034, 0.56, { a: L >= 4 ? 0.2 : 0.35, r: 0.22, m: wood('#7a5230') });
  for (const [u, v] of L <= 2 ? [[0.26, -0.42]] : [[0.17, -0.02], [0.26, -0.09]]) { const [x, y] = P(u, v); K.barrel(s, x, y); } h.fish(0.32, L <= 2 ? 0.03 : L === 3 ? -0.16 : 0.12, 0.014, 1); if (L >= 2) h.fish(L >= 3 ? 0.2 : 0.3, L <= 2 ? 0.14 : L === 3 ? -0.22 : 0.1, 0.014, 0.85, { k: 'wicker', c: rgb('#a98448') });
  h.angler(g ? 1.16 : jl - 0.13, 0.02, z, g ? -1 : 1, { body: '#5a6a8a', skin: 0, hat: '#7a5a3a' }); if (L >= 2) h.live(0.32, L === 2 ? 0.04 : 0.0, { body: '#8a6a4a', carry: 'sack', skin: 3 }, 'walk', 0);
  if (g) { // runensteen op de kade; vuurbaken: een toren van stammen op zwerfkeien met een omgang, schilden, een mand vuur en drakenkoppen
    { const [x, y] = P(0.44, 0.44); const m = { k: 'rune', c: rgb('#8f8b84'), c2: rgb('#a83a28') }; s.box(x - 0.05, y - 0.05, 0, x + 0.05, y + 0.05, 0.22, m); s.ell(x, y, 0.22, 0.05, 0.05, 0.045, m); }
    const [x, y] = P(1.57, 0); for (const [a, c, r, q] of [[0, 0, 0.24, 0.05], [0.12, 0.1, 0.12, 0.05], [-0.12, 0.1, 0.12, 0.045], [0.11, -0.12, 0.12, 0.045], [-0.1, -0.12, 0.13, 0.05]]) s.ell(x + a, y + c, -0.06, r, r * 0.92, 0.06 + q, K.mat.rock('#8f8a80')); batter(s, x - 0.16, y - 0.16, x + 0.16, y + 0.16, -0.1, 0.2, 0.025, 0.025, dry());
    const w = 0.105; s.box(x - w, y - w, 0.2, x + w, y + w, 0.66, K.mat.logs('#8a6238')); quad4((a, b) => s.cyl(x + a * w, y + b * w, 0.022, 0.16, 0.7, carve('#4a3020', '#f0c04a', true))); for (const f of ['x', 'y']) for (const sg of [-1, 1]) { const c = (f === 'x' ? x : y) + (sg > 0 ? w + 0.004 : -w - 0.02); shield(s, f, c, f === 'x' ? y : x, 0.5, 0.055, f === 'x' ? 1 : 0, true); win(s, f, (f === 'x' ? x : y) + sg * w, f === 'x' ? y : x, 0.3, 0.06, 0.09, { back: sg < 0, frame: '#d9a83a' }); }
    const e = w + 0.045; s.box(x - e, y - e, 0.66, x + e, y + e, 0.685, wood('#5e4329')); wall(s, C.red, x - e, y - e, x + e, y + e, 0.685, 0.755, { trim: carve('#4a3020', '#f0c04a', true), tr: 0.012, fc: false }); s.box(x - e + 0.014, y - e + 0.014, 0.75, x + e - 0.014, y + e - 0.014, 0.758, plain('#2a1c12'));
    quad4((a, b) => { s.cap([x + a * e * 0.93, y + b * e * 0.93, 0.68], [x + a * e * 0.86, y + b * e * 0.86, 1.0], 0.014, wood('#5e4329')); dragon(s, x + a * e * 0.95, y + b * e * 0.95, 1.0, a * 0.7071, b * 0.7071, 0.42, gold(), gold()); }); s.hip(x - e * 0.92, y - e * 0.92, x + e * 0.92, y + e * 0.92, 1.0, 0.24, roofM('royal'), 0.035); s.cyl(x, y, 0.009, 1.2, 1.32, gold()); s.ell(x, y, 1.27, 0.02, 0.02, 0.022, gold());
    s.cyl(x, y, 0.045, 0.755, 0.78, iron('#3a3c40')); s.frustum(x, y, 0.045, 0.068, 0.78, 0.82, iron('#3a3c40'), null, true); flame(s, x, y, 0.805, 1.15); A.glow = [x, y, 0.88]; }
  return A;
}

// ---------- akker (1x1): gerst, hooirekken, een zodenschuurtje, appelbomen ----------
function farm(s, st, L) {
  const g = L >= 5; const A = {}; s.box(-0.48, -0.48, 0, 0.48, 0.48, 0.012, dirt('#7a6240')); const crop = g ? ['#a87c24', '#d8a83a', '#ffe08a'] : L >= 3 ? ['#8a7a34', '#b8a24e', '#e0cd84'] : ['#5f7434', '#8f9a4c', '#c4bc72'];
  const n = L >= 2 ? 6 : 4; const y0 = L >= 2 ? -0.4 : -0.16; for (let i = 0; i < n; i++) { const y = y0 + i * 0.135; const x0 = L >= 3 && y < 0.02 ? 0.06 : -0.43; PL.crop(s, x0, 0.43, y, 0.012, 0.085 + (L >= 3 ? 0.015 : 0), crop, L >= 3, 0.045); }
  const rack = (x, y, l) => { for (const e of [-1, 0, 1]) s.cyl(x + e * l / 2, y, 0.01, 0, 0.2, wood('#6b4a2e')); s.box(x - l / 2, y - 0.03, 0.05, x + l / 2, y + 0.03, 0.18, { k: 'thatch', c: rgb('#b9a24e') }); s.gable(x - l / 2, y - 0.045, x + l / 2, y + 0.045, 0.17, 0.045, 'x', { k: 'thatch', c: rgb('#c9b25e') }, 0.01); }; // hooi over een rek (hesje)
  if (L >= 2) rack(0.2, 0.42, 0.36); else campfire(s, -0.3, -0.36, 0.7);
  if (L >= 3) { const r = hall(s, -0.43, -0.43, -0.03, -0.12, 'x', { wall: L >= 4 ? C.red : 'log', roof: 'turf', z0: 0.03, h: 0.22, rh: 0.22, bow: 0.1, oh: 0.045, oa: 0.03, trim: C.white, barge: g ? carve('#4a3020', '#f0c04a', true) : wood(L >= 4 ? C.white : C.tar), bd: 0.024 }); portal(s, 'y', -0.12, -0.23, 0.03, 0.1, 0.13, { t: 0.018, m: wood(L >= 4 ? C.white : C.tarD), door: '#5a3a22' }); win(s, 'x', -0.03, -0.275, 0.1, 0.08, 0.08); if (g) ridgeDragons(s, r, 0.5, gold(), gold()); }
  if (L >= 4) { K.fig(s, -0.12, 0.42, { body: '#5a7f8a', leg: '#4a3a2a', hat: '#d8ae52', weapon: 'tool', tool: 'hoe' }, 'work', 2); K.sheep(K.figXf(s, -0.35, 0.43, 0.8), {}, 'graze', 0); }
  else if (L >= 2) K.barrel(s, -0.38, 0.42);
  if (g) { for (const x of [0.1, 0.24]) { s.ell(x, -0.44, 0.012, 0.04, 0.04, 0.075, { k: 'thatch', c: rgb('#d8b45a') }, 0.012); s.box(x - 0.012, -0.402, 0.02, x + 0.012, -0.398, 0.036, plain('#1f1712')); } A.glow = [-0.23, -0.08, 0.14]; } // bijenkorven
  if (L <= 2) wattle(s, -0.47, 0.475, 0.47, 0.475, 0.09); else { wattle(s, 0.475, -0.47, 0.475, 0.47, 0.09); if (L >= 4) wattle(s, -0.47, -0.475, 0.47, -0.475, 0.09); }
  return A;
}

// ---------- muur (walls3d.js): palissade van gepunte stammen, vanaf niveau 3 dubbel op een stenen wal, met schilden ----------
const WH = (L) => (L >= 3 ? 16 + L * 2 : 15) / 39.19; const perW = (m, sv = 0) => ({ ...m, per: 1, sv });
export const vikingStyle = {
  // R = een recht stuk muur in eigen assen (a langs de muur, v dwars erop, v > 0 = buiten)
  wall(R, L, v) {
    const H = WH(L); const g = L >= 5; const F = R.ax === 'x' ? 'y' : 'x'; const st = perW({ k: 'stone', c: rgb(L >= 4 ? '#a7a196' : '#98928a'), row: 0.06, bw: 1 / 8 }, v);
    const sh = (a, w, z, r, i) => { const c = R.out * w; shield(R.s, F, c > 0 ? c : c - 0.016, a, z, r, i, g); }; // schild tegen het vlak v = w
    const stake = (n, w, z0, z1, r, cs, tip) => R.rep(n, (a, k) => { const top = z1 + ((k * 7) % 4) * 0.012; R.cyl(a, w, r, z0, top, pole(cs[k % cs.length])); R.cone(a, w, r, top, top + 0.075, tip(k)); });
    const pale = (k) => plain(k % 2 ? '#c9a468' : '#bd965a');
    if (L < 3) {
      const zb = L === 2 ? 0.1 : 0; if (zb) R.P([[-0.01, 0], [0.15, 0], [0.125, zb], [-0.01, zb]], perW(dry(), v));
      if (L === 1) R.P([[0.0, 0], [0.19, 0], [0.09, 0.09], [0.0, 0.09]], perW({ k: 'turf', c: rgb(C.grass), fl: 0.05 })); // aarden walletje met gras
      stake(10, 0.055, zb, H + 0.03, 0.051, ['#84603a', '#8f6a3e', '#7a5632'], pale);
      for (const z of [H * 0.34, H * 0.84]) { R.hcyl(0.113, z, 0.014, R.a0, R.a1, pole('#6b4a2e')); R.rep(5, (a) => R.B(a - 0.008, 0.1, z - 0.02, a + 0.008, 0.13, z + 0.02, plain('#c9b48a'))); }
      if (L === 2) R.rep(3, (a, k) => sh(a, 0.128, H * 0.6, 0.056, k + 1));
      // richel achter de palen
      R.L(-0.14, 0.235, 0.01, 0.255, perW(wood('#9a6f40'))); R.rep(2, (a) => { R.cyl(a, -0.12, 0.016, 0, 0.24, pole('#6b4a2c')); R.cap(a, -0.12, 0.05, a, 0, 0.225, 0.011, pole('#6b4a2c')); }, 0.5);
      if (v === 1) for (let k = 0; k < 4; k++) R.B(-0.1 + k * 0.05, -0.25, 0, 0.12, -0.13, 0.06 * (k + 1), wood('#8a6238')); // trapje van planken
      if (v === 2) for (const [a, z] of [[-0.05, 0.03], [0.03, 0.03], [-0.01, 0.08]]) R.hcyl(-0.2, z, 0.03, a - 0.1, a + 0.12, K.mat.logs('#8a6238')); // brandhout
      return;
    }
    // wal van gestapelde stenen, met twee rijen palen erop en een weergang ertussen
    const zb = H * 0.5; R.P([[-0.15, 0], [0.22, 0], [0.175, zb], [-0.14, zb]], st); R.L(-0.15, zb - 0.03, 0.187, zb, perW(dry(C.stoneD)));
    R.L(-0.12, zb, 0.09, H - 0.02, perW({ k: 'clap', c: rgb('#8f6c44'), bh: 0.05, z0: zb })); R.L(-0.14, H - 0.02, 0.1, H, perW(wood('#9a7448')));
    stake(10, 0.125, zb, H + 0.1, 0.05, L >= 4 ? ['#7e5732', '#84603a', '#6f4c2c'] : ['#84603a', '#8f6a3e', '#7a5632'], (k) => (g && k % 3 === 1 ? gold() : pale(k)));
    const cm = carve(g ? '#5a2018' : '#4a3020', g ? '#f0c04a' : '#c89a5c', g); // vlechtsnijwerk
    for (const z of [zb + 0.012, H - 0.01]) R.L(0.165, z, 0.187, z + 0.036, L >= 4 ? perW({ k: 'frieze', pat: 'knot', z0: z, z1: z + 0.036, n: 9, c: rgb(g ? '#5a2018' : '#3e2819'), c2: rgb(g ? '#f0c04a' : '#c89a5c'), g: g ? 1 : 0 }) : wood('#6b4a2e'));
    R.rep(L >= 4 ? 5 : 3, (a, k) => sh(a, 0.182, (zb + H) / 2 + 0.02, 0.066, k + (L >= 4 ? 0 : 1)));
    // binnen: leuning met palen; 4: beschilderd
    R.rep(3, (a) => R.B(a - 0.012, -0.142, H - 0.01, a + 0.012, -0.12, H + 0.1, wood(L >= 4 ? C.red : '#6b4a2e'))); R.L(-0.14, H + 0.075, -0.122, H + 0.092, wood(L >= 4 ? C.redD : '#6b4a2e'));
    if (v === 1) { // steunbeer met een drakenkop; binnen een trap van planken
      R.B(-0.05, 0.1, 0, 0.05, 0.24, H + 0.03, L >= 4 ? wood(C.red) : K.mat.logs('#8a6238')); R.B(-0.058, 0.2, zb, 0.058, 0.25, zb + 0.03, cm);
      const [x, y] = R.xy(0, 0.2); const [dx, dy] = R.xy(0, 1); dragon(R.s, x, y, H + 0.04, dx, dy, 0.8, g ? gold() : wood(L >= 4 ? C.red : '#7c5230'), g ? gold() : wood('#d9a83a'));
      for (let k = 0; k < 7; k++) R.B(-0.28 + k * 0.08, -0.25, (H * k) / 7, -0.2 + k * 0.08 + 0.02, -0.14, (H * (k + 1)) / 7, wood('#8a6238'));
    }
    if (v === 2) { // runensteen buiten, vuurkorf binnen
      const [x, y] = R.xy(-0.04, 0.27); R.s.box(x - 0.055, y - 0.03, 0, x + 0.055, y + 0.03, 0.24, { k: 'rune', c: rgb('#8f8b84'), c2: rgb('#a83a28') }); R.s.ell(x, y, 0.24, 0.055, 0.03, 0.04, { k: 'rune', c: rgb('#8f8b84'), c2: rgb('#a83a28') });
      const [x2, y2] = R.xy(0.1, -0.22); R.s.cyl(x2, y2, 0.012, 0, 0.13, iron('#3a3c40')); R.s.cyl(x2, y2, 0.032, 0.13, 0.155, iron('#3a3c40')); flame(R.s, x2, y2, 0.145, 0.7);
    }
  },
  // toren: houten uitkijkpost, vanaf 3 een ronde stenen toren met een overkragende houten omgang en een dak van spanen
  tower(T, L) {
    const s = T.s; const h = T.Ht + (L >= 3 ? -0.03 : -0.2); const g = L >= 5; const R = T.r + (L < 3 ? -0.03 : 0); const st = { k: 'stone', c: rgb(L >= 4 ? '#a7a196' : '#98928a'), row: 0.06, bw: 0.12 };
    if (L < 3) { s.box(-R, -R, 0, R, R, h, K.mat.logs('#8a6238')); quad4((a, b) => s.cyl(a * R, b * R, 0.028, 0, h, pole('#6b4a2e'))); if (L === 2) batter(s, -R - 0.05, -R - 0.05, R + 0.05, R + 0.05, 0, 0.15, 0.03, 0.03, dry()); } else { s.frustum(0, 0, R * 1.22, R * 1.0, 0, h - 0.04, round(st), null, true); for (const a of [0.12, 0.785, 1.45]) s.box(Math.cos(a) * R * 1.08 - 0.014, Math.sin(a) * R * 1.08 - 0.014, h * 0.55, Math.cos(a) * R * 1.08 + 0.014, Math.sin(a) * R * 1.08 + 0.014, h * 0.55 + 0.1, plain('#1d1a16')); }
    const q = R + (L < 3 ? 0.05 : 0.055); s.box(-q, -q, h - 0.04, q, q, h, wood('#5e4329')); quad4((a, b) => s.cap([a * R * 0.8, b * R * 0.8, h - 0.17], [a * q, b * q, h - 0.03], 0.014, pole('#5e4329')));
    wall(s, L < 3 ? '#8a6238' : g ? C.red : L >= 4 ? C.redD : 'log', -q, -q, q, q, h, h + 0.1, { trim: L < 3 ? C.tarD : g ? carve('#4a3020', '#f0c04a', true) : C.white, tr: 0.012, fc: false });
    quad4((a, b) => s.box(a * (q - 0.02) - 0.014, b * (q - 0.02) - 0.014, h, a * (q - 0.02) + 0.014, b * (q - 0.02) + 0.014, h + 0.24, wood('#5e4329')));
    for (const f of ['x', 'y']) for (const a of L >= 3 ? [-0.13, 0, 0.13] : [0]) shield(s, f, q + 0.002, a, h + 0.05, 0.052, (f === 'x' ? 1 : 0) + Math.round(a * 8) + 2, g);
    s.hip(-q, -q, q, q, h + 0.235, 0.28, roofM(L < 2 ? 'thatch' : g ? 'royal' : L >= 4 ? 'tar' : 'shake'), 0.055); s.cyl(0, 0, 0.01, h + 0.5, h + 0.62, g ? gold() : wood(C.tarD)); if (L >= 4) { s.ell(0, 0, h + 0.54, 0.022, 0.022, 0.022, g ? gold() : iron()); T.flag = [0, 0, h + 0.55]; }
    T.torch = null;
  },
  post(T, L) { const s = T.s; const H = T.H + (L < 3 ? 0.08 : 0.14); s.box(-0.16, -0.16, 0, 0.16, 0.16, H, L < 3 ? K.mat.logs('#8a6238') : { k: 'stone', c: rgb('#98928a'), row: 0.06, bw: 0.12 }); quad4((a, b) => { s.cyl(a * 0.15, b * 0.15, 0.04, 0, H + 0.05, pole('#7a5632')); s.cone(a * 0.15, b * 0.15, 0.04, H + 0.05, H + 0.12, plain('#c9a468')); }); s.hip(-0.13, -0.13, 0.13, 0.13, H, 0.12, roofM(L < 2 ? 'thatch' : 'shake'), 0.03); },
};
const quad4 = (f) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f(a, b); };

// poort: twee torens van stammen (vanaf 3 op steen), een loopbrug met schilden en een gesneden gevel met drakenkoppen
export function vikingGate(G) {
  const { s, xy, B, C: Cy, Hip, Win, L, tc: u0, tu, tv, hu, doorH } = G; const g = L >= 5; const X = xy(1, 0)[0] === 1; const Ht = L >= 3 ? 0.86 + 0.05 * (L - 3) : 0.74 + 0.08 * (L - 1); const zs = L >= 3 ? 0.46 : L === 2 ? 0.16 : 0;
  const st = { k: 'stone', c: rgb(L >= 4 ? '#a7a196' : '#98928a'), row: 0.06, bw: 0.12 }; const cm = carve(L >= 4 ? '#5a2018' : '#4a3020', g ? '#f0c04a' : L >= 4 ? '#e0c890' : '#b98a4e', g); const rk = L < 2 ? 'thatch' : L === 2 ? 'shake' : L === 3 ? 'shake' : g ? 'royal' : 'tar'; const hd = g ? gold() : wood(L >= 4 ? C.red : '#7c5230'); const hd2 = g ? gold() : wood('#d9a83a');
  const sh = (v, u, z, r, i) => shield(s, X ? 'y' : 'x', v > 0 ? v : v - 0.016, u, z, r, i, g);
  for (const sg of [-1, 1]) {
    const u = sg * u0; if (zs) G.batter(u - tu - 0.04, -tv - 0.04, u + tu + 0.04, tv + 0.04, 0, zs, 0.03, 0.03, st);
    B(u - tu, -tv, zs, u + tu, tv, Ht, L >= 4 ? wood(C.red) : K.mat.logs('#8a6238')); if (L >= 3) for (const a of [-1, 1]) for (const b of [-1, 1]) B(u + a * tu - 0.022, b * tv - 0.022, zs, u + a * tu + 0.022, b * tv + 0.022, Ht, cm);
    // omgang met borstwering, schilden en een dak
    const q = 0.07; B(u - tu - q, -tv - q, Ht - 0.03, u + tu + q, tv + q, Ht + 0.015, wood('#5e4329')); for (const v of [-1, 1]) { B(u - tu - q, v * (tv + q) - 0.012, Ht, u + tu + q, v * (tv + q) + 0.012, Ht + 0.11, L >= 4 ? wood(C.ochre) : wood('#8a6238')); for (const a of [-0.17, 0, 0.17]) sh(v * (tv + q + 0.012), u + a, Ht + 0.055, 0.056, Math.round(a * 6) + (sg > 0 ? 3 : 1)); }
    for (const a of [-1, 1]) { B(u + a * (tu + q) - 0.012, -tv - q, Ht, u + a * (tu + q) + 0.012, tv + q, Ht + 0.11, L >= 4 ? wood(C.ochre) : wood('#8a6238')); for (const b of [-1, 1]) B(u + a * (tu + q - 0.02) - 0.016, b * (tv + q - 0.02) - 0.016, Ht, u + a * (tu + q - 0.02) + 0.016, b * (tv + q - 0.02) + 0.016, Ht + 0.3, cm); }
    Hip(u - tu - q, -tv - q, u + tu + q, tv + q, Ht + 0.29, 0.36, roofM(rk), 0.06); Cy(u, 0, 0.012, Ht + 0.6, Ht + 0.76, g ? gold() : wood(C.tarD)); if (L >= 4) G.E(u, 0, Ht + 0.66, 0.028, 0.028, 0.026, g ? gold() : iron());
    for (const v of [tv, -tv - 0.012]) Win('v', v, u - 0.03, u + 0.03, zs + 0.13, zs + 0.27, plain('#1d1a16')); if (L >= 4) for (const v of [1, -1]) { const b = v > 0 ? tv + 0.004 : -tv - 0.012; B(u - 0.09, b, zs - 0.1, u + 0.09, b + 0.008, zs + 0.08, K.mat.cloth(g ? '#8c2a22' : C.blue, g ? '#d9a83a' : C.white)); }
    Win('u', u + tu, -0.03, 0.03, zs + 0.13, zs + 0.27, plain('#1d1a16'));
  }
  // bovenbouw boven de doorgang: loopbrug met schilden en een steile gesneden gevel aan beide kanten
  const z0 = doorH + 0.03; const wi = u0 - tu; B(-wi, -tv + 0.03, z0, wi, tv - 0.03, z0 + 0.09, wood('#5e4329')); B(-wi, -tv + 0.045, z0 + 0.09, wi, tv - 0.045, z0 + 0.3, L >= 4 ? wood(C.red) : K.mat.logs('#8a6238')); for (const v of [1, -1]) { const c = v * (tv - 0.03); B(-wi, Math.min(c, c + v * 0.014), z0, wi, Math.max(c, c + v * 0.014), z0 + 0.09, cm); for (const a of [-0.4, -0.24, 0.24, 0.4]) sh(v * (tv - 0.043), a, z0 + 0.19, 0.062, Math.round(a * 8) + 4); }
  const [ax, ay] = xy(0, 0); const w = 0.34; const zr = z0 + 0.3; const r = X ? curved(s, ax - w, -tv - 0.02, ax + w, tv + 0.02, zr, 0.44, 'y', roofM(rk, wood(L >= 4 ? C.red : '#8a6238')), 0.08, 0.05, 0.05) : curved(s, -tv - 0.02, ay - w, tv + 0.02, ay + w, zr, 0.44, 'x', roofM(rk, wood(L >= 4 ? C.red : '#8a6238')), 0.08, 0.05, 0.05);
  barge(s, r, cm, 0.045); ridge(s, r, g ? gold() : wood('#4a3422'), 0.018); ridgeDragons(s, r, 1.2, hd, hd2); for (const v of [1, -1]) sh(v * (tv + 0.072), 0, zr + 0.17, 0.085, 0);
  // gesneden deurposten met drakenkoppen naar buiten
  for (const sg of [-1, 1]) { B(sg * hu - 0.03, -tv + 0.02, 0, sg * hu + 0.03, tv - 0.02, z0, cm); if (L >= 2) for (const v of [1, -1]) { const [x, y] = xy(sg * (hu - 0.02), v * (tv + 0.02)); const [dx, dy] = xy(0, v); dragon(s, x, y, doorH - 0.02, dx, dy, 0.72, hd, hd2); } }
  if (L >= 3) for (const sg of [-1, 1]) { const [x, y] = xy(sg * (u0 + 0.05), tv + 0.12); s.cyl(x, y, 0.016, 0, 0.17, iron('#3a3c40')); s.cyl(x, y, 0.036, 0.17, 0.195, g ? gold() : iron('#3a3c40')); flame(s, x, y, 0.185, 0.75); }
  return Ht + 0.76;
}

// beelden en losse spullen rekken niet uit als het gelijkvloers hoger wordt (storey.js)
campfire = solid(campfire); flowers = solid(flowers); firewood = solid(firewood); longship = solid(longship);

export const VIKINGS = { house, barracks, range, stable, smithy, market, storage, lumber, tower, workshop, mill, academy, guild, lodge, tc, court, cathedral, monument, harbor, farm };
