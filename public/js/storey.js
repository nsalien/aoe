// Mensenmaat voor de gebouwen (gevraagd 31/12: "De npc's en kamelen komen gewoon met hoofd boven het gebouw uit").
// De ontwerpen kregen deuren en luifels van ±0,25 hoog, terwijl een mens 0,46 was. raise() maakt van een klaar ontwerp het gelijkvloers
// hoger: alles onder `a` (de deur, de luifel) wordt k keer zo hoog, wat erboven staat (verdiepingen, daken, koepels) schuift enkel mee
// omhoog en houdt zijn vorm. Dezelfde afbeelding voor elke vorm, dus alles blijft aan elkaar zitten.
// Wat niet mag uitrekken (mensen, beelden, bomen, tonnen, karren...) is een groep (p.g, zie mark): die schuift in haar geheel mee.
//
// Hoeveel hoger, zoekt raise() zelf uit (wants): deuren, en plaatsen waar iemand onder een dak of luifel zou lopen met zijn hoofd erdoor.
// Losse kramen en hekjes krijgen hun eigen hoogte (parts). Lukt meten niet bij een ontwerp, geef het dan een vaste hoogte in FLOOR (models3d.js).
import { MAN } from './gaits.js';

export const TALL_MAN = 0.46 * MAN; // een mens, zonder hoed of helm
export const HEAD = 0.47; // zo hoog moet een deur of luifel minstens zijn

let gid = 0;
// alle vormen vanaf i0 horen samen en rekken niet uit (roept een groep een andere op, dan telt de buitenste)
export function mark(prims, i0) { const g = ++gid; for (let i = i0; i < prims.length; i++) prims[i].g = g; }
export const solid = (fn) => (s, ...a) => { const i0 = s.prims.length; const r = fn(s, ...a); mark(s.prims, i0); return r; };
// een hek of muurtje rond het erf (blijft laag, ook waar het tegen het gebouw komt)
export const low = (fn) => (s, ...a) => { const i0 = s.prims.length; const r = fn(s, ...a); const g = ++gid; for (let i = i0; i < s.prims.length; i++) s.prims[i].lo = g; return r; };

// een deur, of een smal donker (of geverfd) paneel dat aan de grond tegen een muur begint: zo tekenen veel ontwerpen een poortje of arcade
const isDoor = (p) => {
  if (!p.mat || p.g || p.m || p.t !== 0) return false; const b = p.bb; const h = b[5] - b[2]; const w = Math.max(b[3] - b[0], b[4] - b[1]);
  return p.mat.k === 'door' ? b[2] < 0.24 && h > 0.08 : p.mat.k === 'plain' && Math.min(b[3] - b[0], b[4] - b[1]) < 0.03 && b[2] < 0.16 && h > 0.14 && w > 0.07 && w < 0.45 && h > w * 0.9;
};
// het stuk van een vorm boven (x, y): [onder, boven] of null
function span(p, x, y) {
  const b = p.bb; if (x < b[0] || x > b[3] || y < b[1] || y > b[4]) return null;
  if (p.t === 0) {
    let lo = b[2]; let hi = b[5];
    for (let k = 0; k < p.P.length; k += 4) {
      const e = p.P[k + 3] - p.P[k] * x - p.P[k + 1] * y; const c = p.P[k + 2];
      if (c > 1e-6) hi = Math.min(hi, e / c); else if (c < -1e-6) lo = Math.max(lo, e / c); else if (e < 0) return null;
    }
    return lo < hi ? [lo, hi] : null;
  }
  if (p.t === 1 || p.t === 2 || p.t === 8) {
    const r = Math.hypot(x - p.cx, y - p.cy); const r0 = p.t === 8 ? p.r0 : p.r; const r1 = p.t === 1 ? p.r : p.t === 2 ? 0 : p.r1;
    if (r > Math.max(r0, r1)) return null; let lo = p.z0; let hi = p.z1;
    if (r1 < r0 && r > r1) hi = p.z0 + (p.z1 - p.z0) * (r0 - r) / (r0 - r1); else if (r1 > r0 && r > r0) lo = p.z0 + (p.z1 - p.z0) * (r - r0) / (r1 - r0);
    return [lo, hi];
  }
  if (p.t === 3) { const q = 1 - ((x - p.cx) / p.rx) ** 2 - ((y - p.cy) / p.ry) ** 2; if (q <= 0) return null; const h = Math.sqrt(q) * p.rz; return [Math.max(b[2], p.cz - h), p.cz + h]; }
  if (p.t === 4) { const d = p.ax === 'x' ? y - p.c1 : x - p.c1; const h = Math.sqrt(Math.max(0, p.r * p.r - d * d)); return [p.cz - h, p.cz + h]; }
  return null; // staven en kleine dingen
}

// Vormen die elkaar raken, horen bij hetzelfde bouwsel (p.pt). Soorten: 'body' = het gebouw zelf, 'prop' = klein en laag (hooibaal, kist, pot: rekt
// niet uit), 'fence' = hek of muurtje (blijft lager dan een mens), 'stall' = los afdakje, kraam of tent (krijgt een eigen hoogte)
function parts(prims) {
  const Q = prims.filter((p) => !p.g && !p.m && p.t !== 9 && !p.own && p.bb[5] > 0.045).sort((p, q) => p.bb[0] - q.bb[0]); const n = Q.length; const U = Q.map((_, i) => i); const e = 0.004;
  const top = (i) => { while (U[i] !== i) i = U[i] = U[U[i]]; return i; };
  for (let i = 0; i < n; i++) { const a = Q[i].bb; for (let j = i + 1; j < n && Q[j].bb[0] < a[3] + e; j++) { const b = Q[j].bb; if (a[1] < b[4] + e && b[1] < a[4] + e && a[2] < b[5] + e && b[2] < a[5] + e && Q[i].lo === Q[j].lo) { const u = top(i); const v = top(j); if (u !== v) U[u] = v; } } }
  const M = new Map();
  Q.forEach((p, i) => {
    const k = top(i); let c = M.get(k); if (!c) M.set(k, c = { bb: p.bb.slice(), P: [], kind: 'body', a: 0, k: 1 }); c.P.push(p); p.pt = c;
    for (let d = 0; d < 3; d++) { c.bb[d] = Math.min(c.bb[d], p.bb[d]); c.bb[d + 3] = Math.max(c.bb[d + 3], p.bb[d + 3]); }
  });
  for (const c of M.values()) {
    const b = c.bb; const w = Math.max(b[3] - b[0], b[4] - b[1]); if (b[2] > 0.05) continue; // hangt ergens aan of staat op iets
    const wide = (p, d) => p.bb[3] - p.bb[0] > d && p.bb[4] - p.bb[1] > d;
    const lo = c.P[0].lo; const roof = c.P.filter((p) => p.bb[2] > 0.17 && wide(p, 0.13)); const cloth = c.P.some((p) => p.mat.k === 'cloth' && wide(p, 0.13) && p.bb[5] > 0.22);
    if (b[5] < 0.24 && w < 0.36 && !lo) c.kind = 'prop';
    else if (c.P.some(isDoor)) continue;
    else if (!lo && b[5] < 0.7 && w < 0.95 && (roof.length || cloth)) { c.kind = 'stall'; c.a = roof.length ? Math.min(...roof.map((p) => p.bb[2])) : b[5]; c.k = Math.max(1, (roof.length ? HEAD - 0.03 : 0.52) / c.a); }
    else if (b[5] < 0.5 && (lo || w > 0.3) && !c.P.some((p) => wide(p, 0.12) && p.bb[5] - p.bb[2] > 0.15)) { c.kind = 'fence'; c.k = (roof.length ? 0.54 : 0.27) / b[5]; } // (met een poortje met een dak: het poortje op mensenmaat)
  }
  return [...M.values()];
}

// { doors: [[hoogte, bovenkant, breedte, echte deur?]], room: [[vrije hoogte, onderkant van het dak, x, y]] }: room = waar iemand echt kan staan (geen
// muur, paal of kraam vlak naast hem) onder iets dat lager hangt dan HEAD. all = ook losse kramen en hekjes nakijken (test)
export function measure(sc, all = false) {
  const half = (sc.size || 1) / 2; const doors = []; const room = [];
  for (const p of sc.prims) if (isDoor(p)) doors.push([p.bb[5] - p.bb[2], p.bb[5], Math.max(p.bb[3] - p.bb[0], p.bb[4] - p.bb[1]), p.mat.k === 'door']);
  const P = sc.prims.filter((p) => !p.g && !p.m && p.t !== 9 && p.t !== 5 && p.t !== 7 && p.t !== 6);
  const C = 0.05; const n = Math.round((2 * half) / C); const free = new Uint8Array(n * n); const at = [];
  for (let j = 0; j < n; j++) for (let i = 0, row = P.filter((p) => p.bb[1] <= (j + 0.5) * C - half && p.bb[4] >= (j + 0.5) * C - half); i < n; i++) {
    const x = (i + 0.5) * C - half; const y = (j + 0.5) * C - half; let floor = 0; let low = 9; let by = null;
    const S = []; for (const p of row) { const q = span(p, x, y); if (q) { q.push(p); S.push(q); } }
    S.sort((a, b) => a[0] - b[0]);
    for (const [lo, hi, p] of S) { if (lo < floor + 0.03 && hi < 0.13) floor = Math.max(floor, hi); else { low = lo; by = p; break; } }
    if (low - floor > 0.18) { free[j * n + i] = 1; at[j * n + i] = [low - floor, low, x, y, by]; }
  }
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i; if (!free[k] || at[k][0] >= HEAD || (!all && at[k][4].pt && at[k][4].pt.kind === 'stall')) continue;
    if (free[k - 1] && free[k + 1] && free[k - n] && free[k + n] && free[k - n - 1] && free[k - n + 1] && free[k + n - 1] && free[k + n + 1]) room.push(at[k]);
  }
  return { doors, room };
}

// Hoe hoog het gelijkvloers moet worden: [a, k], alles onder a wordt k keer zo hoog. De grootste deur (niet het luikje van een aanbouw)
// en de laagste luifel waar plaats is voor een mens, moeten HEAD hoog worden; wie het meest tekortkomt, beslist.
function wants(sc) {
  const { doors, room } = measure(sc); let more = 0; let a = 0;
  const need = (h, top) => { const d = HEAD - h; if (d > more) { more = d; a = top; } };
  const most = (l) => l.reduce((p, q) => (!p || q[0] > p[0] ? q : p), null);
  let big = most(doors.filter((d) => d[3])); if (!big || big[0] < 0.2) big = most(doors.filter((d) => !d[3])) || big; // echte deuren eerst
  if (big) need(big[0], big[1]);
  if (room.length >= 4) { room.sort((p, q) => p[0] - q[0]); const q = room[(room.length * 0.2) | 0]; need(q[0], q[1]); }
  a = Math.max(a, 0.2); // (een heel laag deurtje: niet alles daaronder uitrekken tot draad)
  return [a, Math.min(2.1, 1 + more / a)];
}
const lift = (a, k, foot = 0) => { const more = a * (k - 1); const q = 1 + more / (a - foot); return (z) => (z <= foot ? z : z < a ? foot + (z - foot) * q : z + more); };

// fix = [a, k] voor een ontwerp waar meten niet volstaat (geen echte deur, of een muur waar iemand bovenuit steekt)
// fix = 'apart': elk gebouwtje met een deur op zichzelf. foot = tot hier verandert er niets (de steiger van het havenhuis: de boten varen op hun eigen hoogte)
export function raise(sc, fix = null, foot = 0) {
  const C = parts(sc.prims); for (const c of C) if (c.kind === 'prop') { const g = ++gid; for (const p of c.P) p.g = g; }
  if (fix === 'apart') { // rotsen met een gebouwtje ernaast (steengroeve, goudmijn): enkel dat gebouwtje, wat op de rotsen ligt blijft daar
    for (const c of C) { const d = c.P.filter((p) => p.mat.k === 'door' && isDoor(p)).reduce((m, p) => Math.max(m, p.bb[5]), 0); if (d) { c.kind = 'stall'; c.a = d; c.k = Math.max(1, HEAD / d); } }
    fix = [0.2, 1];
  }
  const [a, k] = fix || wants(sc); sc.raised = [a, k];
  const up = lift(a, k, foot); const ups = new Map([[null, up]]);
  for (const c of C) { // elk bouwsel zijn eigen hoogte; materialen worden per hoogte aangepast (key)
    if (c.kind === 'stall') { c.k = Math.max(c.k, Math.min(k, 1.25)); ups.set(c, lift(c.a, c.k)); } else if (c.kind === 'fence') { ups.set(c, lift(9, Math.max(1, Math.min(k, c.k)))); }
  }
  if (k < 1.02 && ups.size === 1) { clean(sc); return sc; }
  const upOf = (p) => ups.get(p.pt) || up; const keys = new Map([...ups.values()].map((f, i) => [f, `u${i}`]));
  // groepen: wie op de grond of op een andere groep staat, volgt die; anders schuift ze mee met het bouwsel eronder
  const G = new Map(); let own = -1; const rigid = (p) => {
    if (p.g) return p.g;
    if (p.t === 9 || p.own) return `h${p.uid || p.own}`; // een huid met haar delen
    if (p.m || p.t === 6 || p.t === 4) return own--;
    if (p.t === 3) return p.zmin > -1e8 && p.bb[2] < a * 0.7 && p.rz > 0.14 ? 0 : own--; // (een joert rekt mee uit; een koepel houdt haar vorm)
    if (p.sc && p.sc[2] !== 1) return own--;
    return 0;
  };
  for (const p of sc.prims) {
    const g = rigid(p); p.g = g; if (!g) continue;
    let q = G.get(g); if (!q) G.set(g, q = { bb: p.bb.slice(), P: [], d: 0, z: p.t === 4 ? p.cz : null, dome: p.t === 3 && p.zmin > -1e8, c: p.pt });
    q.P.push(p); for (let i = 0; i < 3; i++) { q.bb[i] = Math.min(q.bb[i], p.bb[i]); q.bb[i + 3] = Math.max(q.bb[i + 3], p.bb[i + 3]); }
  }
  const L = [...G.values()].sort((p, q) => p.bb[2] - q.bb[2]); const own2 = [...ups.keys()].filter((c) => c);
  const upAt = (x, y, z) => { const c = own2.find((o) => x > o.bb[0] && x < o.bb[3] && y > o.bb[1] && y < o.bb[4] && z < o.bb[5] + 0.02); return c ? ups.get(c) : up; };
  L.forEach((q, i) => {
    const b = q.bb; if (b[2] <= 0.02) return;
    if (b[2] < 0.22 && (!q.dome || q.P.length > 1)) for (let j = i - 1; j >= 0; j--) { const c = L[j].bb; if (c[2] < b[2] - 0.004 && c[5] > b[2] - 0.02 && c[0] < b[3] && c[3] > b[0] && c[1] < b[4] && c[4] > b[1] && c[5] - c[2] < 0.6) { q.d = L[j].d; return; } }
    const z = q.P.length === 1 && q.z !== null ? q.z : b[2]; const x = (b[0] + b[3]) / 2; const y = (b[1] + b[4]) / 2;
    q.d = (ups.get(q.c) || upAt(x, y, b[2]))(z) - z; // (waren op een kraam gaan met die kraam mee)
  });
  const mats = new Map(); // materialen die een hoogte kennen (vuil onderaan, friezen, schijven)
  const remat = (m, F, key) => {
    if (!m || typeof m !== 'object' || (m.z0 === undefined && m.z1 === undefined && m.cz === undefined && !m.side)) return m;
    let o = mats.get(m); if (!o) mats.set(m, o = {});
    if (!o[key]) { const q = o[key] = { ...m }; for (const n of ['z0', 'z1', 'cz']) if (m[n] !== undefined) q[n] = F(m[n]); if (m.side) q.side = remat(m.side, F, key); }
    return o[key];
  };
  for (const p of sc.prims) {
    const g = p.g; const b = p.bb;
    if (g) { const d = G.get(g).d; if (d) { shift(p, d); const F = (z) => z + d; p.mat = remat(p.mat, F, `d${d}`); if (p.mm) p.mm = remat(p.mm, F, `d${d}`); } continue; }
    const U = upOf(p); p.mat = remat(p.mat, U, keys.get(U));
    const z0 = b[2]; const z1 = b[5]; const u0 = U(z0); const u1 = U(z1); const s = z1 - z0 > 1e-9 ? (u1 - u0) / (z1 - z0) : 1; const o = u0 - z0 * s; // z' = s z + o
    p.bb = [b[0], b[1], u0, b[3], b[4], u1];
    if (p.t === 0) for (let i = 0; i < p.P.length; i += 4) { const c = p.P[i + 2] / s; const d = p.P[i + 3] + c * o; const l = Math.hypot(p.P[i], p.P[i + 1], c); p.P[i] /= l; p.P[i + 1] /= l; p.P[i + 2] = c / l; p.P[i + 3] = d / l; }
    else if (p.t === 1 || p.t === 2 || p.t === 8) { p.z0 = U(p.z0); p.z1 = U(p.z1); if (p.so) p.so = [p.so[0], p.so[1], (p.z0 + p.z1) / 2]; }
    else if (p.t === 3) { p.cz = s * p.cz + o; p.rz *= s; p.zmin = s * p.zmin + o; }
    else if (p.t === 5 || p.t === 7) {
      p.a = [p.a[0], p.a[1], U(p.a[2])]; p.b = [p.b[0], p.b[1], U(p.b[2])]; if (p.zmin !== undefined) p.zmin = U(p.zmin);
      const ra = p.t === 5 ? p.r : p.ra; const rb = p.t === 5 ? p.r : p.rb; if (p.so) p.so = [p.so[0], p.so[1], (p.a[2] + p.b[2]) / 2];
      p.bb[2] = Math.max(p.zmin ?? -9, Math.min(p.a[2] - ra, p.b[2] - rb)); p.bb[5] = Math.max(p.a[2] + ra, p.b[2] + rb);
    }
  }
  sc.lights = sc.lights.map((q) => { const h = q[5] || 0; const U = upAt(q[0], q[1], q[2]); const lo = U(q[2] - h); const hi = U(q[2] + h); const o = q.slice(); o[2] = (lo + hi) / 2; if (h) o[5] = (hi - lo) / 2; return o; });
  for (const n of Object.keys(sc.anchors || {})) { const q = sc.anchors[n]; if (Array.isArray(q)) sc.anchors[n] = [q[0], q[1], upAt(q[0], q[1], q[2])(q[2])]; }
  for (const q of sc.actors || []) { q.z = up(q.z); if (q.mill) q.mill = [q.mill[0], q.mill[1], up(q.mill[2])]; }
  clean(sc);
  return sc;
}
// Deurtjes van aanbouwen en schuurtjes die na raise() nog te laag zijn: hoger, zover hun muur dat toelaat. De lijst ernaast rekt mee, de
// latei of boog erboven schuift mee omhoog.
const DOOR = 0.42;
export function doors(sc) {
  const prims = sc.prims; const L = prims.filter((p) => p.mat && p.mat.k === 'door' && p.t === 0 && !p.g && !p.m && p.bb[2] < 0.3 && p.bb[5] - p.bb[2] < DOOR - 0.03 && p.bb[5] - p.bb[2] > 0.08);
  for (const p of L) {
    const b = p.bb; const i = b[3] - b[0] < b[4] - b[1] ? 0 : 1; const j = 1 - i; if (b[3 + i] - b[i] > 0.05) continue; // i = dwars op de muur, j = langs de muur
    const am = (b[j] + b[3 + j]) / 2; let top = 0;
    for (const sg of [-1, 1]) { // de muur waar de deur in staat: het stuk vlak achter haar
      const c = sg < 0 ? b[i] - 0.02 : b[3 + i] + 0.02; const x = i ? am : c; const y = i ? c : am;
      for (const w of prims) if (w !== p && !w.g && !w.m && w.t !== 9 && w.bb[2] < b[2] + 0.1 && w.bb[5] > b[5]) { const q = span(w, x, y); if (q && q[1] > top) top = q[1]; }
    }
    const d = Math.min(DOOR - (b[5] - b[2]), top - 0.035 - b[5]); if (d < 0.025) continue;
    for (const q of prims) {
      if (q === p || q.g || q.m || q.t === 9) continue; const c = q.bb;
      if (c[3 + i] - c[i] > 0.1 || c[i] > b[3 + i] + 0.05 || c[3 + i] < b[i] - 0.05 || c[j] < b[j] - 0.06 || c[3 + j] > b[3 + j] + 0.06) continue;
      const mid = q.t === 4 ? q.cz : c[2];
      if (mid >= b[5] - 0.03 && c[2] < b[5] + 0.06 && c[5] < top + 0.02) shift(q, d); else if (q.t === 0 && Math.abs(c[2] - b[2]) < 0.05 && Math.abs(c[5] - b[5]) < 0.05) taller(q, d);
    }
    taller(p, d);
  }
  return sc;
}
// de bovenkant van een blok d hoger, de onderkant blijft
function taller(p, d) {
  const z0 = p.bb[2]; const s = 1 + d / (p.bb[5] - z0); const o = z0 - z0 * s; for (let i = 0; i < p.P.length; i += 4) { const c = p.P[i + 2] / s; const e = p.P[i + 3] + c * o; const l = Math.hypot(p.P[i], p.P[i + 1], c); p.P[i] /= l; p.P[i + 1] /= l; p.P[i + 2] = c / l; p.P[i + 3] = e / l; }
  p.bb = [p.bb[0], p.bb[1], z0, p.bb[3], p.bb[4], p.bb[5] + d];
}

// enkel nodig tijdens het bouwen (de scène gaat soms naar een werker)
function clean(sc) { for (const p of sc.prims) { p.g = p.g ? 1 : 0; p.pt = null; p.lo = 0; } }

function shift(p, d) {
  if (p.m) { p.m = p.m.slice(); p.m[11] += d; p.bb = [p.bb[0], p.bb[1], p.bb[2] + d, p.bb[3], p.bb[4], p.bb[5] + d]; return; }
  if (p.t === 9) { p.lbb = p.bb; p.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, d]; p.bb = [p.bb[0], p.bb[1], p.bb[2] + d, p.bb[3], p.bb[4], p.bb[5] + d]; return; }
  p.bb = [p.bb[0], p.bb[1], p.bb[2] + d, p.bb[3], p.bb[4], p.bb[5] + d]; if (p.so) p.so = [p.so[0], p.so[1], p.so[2] + d];
  if (p.t === 0) for (let i = 0; i < p.P.length; i += 4) p.P[i + 3] += p.P[i + 2] * d;
  else if (p.t === 1 || p.t === 2 || p.t === 8) { p.z0 += d; p.z1 += d; } else if (p.t === 3) { p.cz += d; if (p.zmin > -1e8) p.zmin += d; } else if (p.t === 4) p.cz += d;
  else if (p.t === 5 || p.t === 7) { p.a = [p.a[0], p.a[1], p.a[2] + d]; p.b = [p.b[0], p.b[1], p.b[2] + d]; if (p.zmin !== undefined && p.zmin !== null) p.zmin += d; } else if (p.t === 6) p.c = [p.c[0], p.c[1], p.c[2] + d];
}
