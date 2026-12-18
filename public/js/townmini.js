// Stad in het klein voor de wereldkaart: één 3D-scène met het stadscentrum, huizen, het monument en de stadsmuur van
// het volk, samen gerenderd (één belichting, schaduwen die op elkaar vallen, niets dat door elkaar steekt).
// Eenheden: tegels van de stad (zoals models3d.js); het midden van de stad op (0, 0).
import { Scene, rgb } from './render3d.js';
import { build, wallScene, gateScene } from './models3d.js';

// alle vormen van een scène verschuiven (dx, dy): zelfde soorten als rotateScene in render3d.js
export function moveScene(src, dx, dy, into) {
  const mats = new Map();
  const mv = (m) => {
    if (!m || (m.k !== 'glaze' && m.k !== 'target')) return m;
    if (mats.has(m)) return mats.get(m);
    const o = { ...m, cx: (m.cx || 0) + dx, cy: (m.cy || 0) + dy }; mats.set(m, o); return o;
  };
  const P3 = (a) => [a[0] + dx, a[1] + dy, a[2]];
  for (const p of src.prims) {
    p.bb = [p.bb[0] + dx, p.bb[1] + dy, p.bb[2], p.bb[3] + dx, p.bb[4] + dy, p.bb[5]];
    if (p.so) p.so = P3(p.so);
    switch (p.t) {
      case 0: for (let i = 0; i < p.P.length; i += 4) p.P[i + 3] += p.P[i] * dx + p.P[i + 1] * dy; break;
      case 1: case 2: case 3: case 8: p.cx += dx; p.cy += dy; break;
      case 4: if (p.ax === 'x') { p.a0 += dx; p.a1 += dx; p.c1 += dy; } else { p.a0 += dy; p.a1 += dy; p.c1 += dx; } break;
      case 5: case 7: p.a = P3(p.a); p.b = P3(p.b); break;
      case 6: p.c = P3(p.c); break;
      default:
    }
    p.mat = mv(p.mat);
    into.prims.push(p);
  }
  for (const a of src.lights) into.lights.push(a.length > 3 ? [a[0] + dx, a[1] + dy, ...a.slice(2)] : P3(a));
  return into;
}

const GROUND = { none: '#96805a', yamato: '#b0a482', egypt: '#ceb88c', greek: '#c4baa0', babylon: '#bea678', persia: '#d4c098', chinese: '#aa9876', turks: '#baa67a', vikings: '#8c7c60' };

// plekken voor huizen (midden van een tegel), van achter naar voor: rond het stadscentrum, binnen de muur
const HOUSES = [[-1.8, -0.4], [-0.4, -1.8], [1.7, -1.7], [-1.7, 1.7], [1.4, 1.9], [1.95, 0.45], [-1.95, 0.95], [0.75, -1.95], [-0.45, 1.95]];
const R = 2.75; // halve breedte van de muur (tegels)

// p = { civ, age (1-5), houses (0-9), wall (0-5), monument (0-5), own (eigen uitzicht van het volk, seizoen met civLook) }
export function townMiniScene(p) {
  const s = new Scene();
  const civ = p.civ || null;
  const own = !!p.own; const wciv = own ? civ : null; // muur en poort van het volk enkel met het eigen uitzicht
  // aangestampte grond binnen de muur (kleur van het volk), net onder de gebouwen
  if (p.wall) s.box(-R, -R, -0.02, R, R, 0.0, { k: 'plain', c: rgb(GROUND[own ? civ : 'none'] || GROUND.none) }); // (zonder muur: de aarde van de kaart)
  const age = Math.max(1, Math.min(5, p.age || 1));
  const put = (type, level, x, y, v = 0, rot = 0) => moveScene(build(type, level, civ, v, rot, own), x, y, s);
  // monument achteraan (rechtsachter op het scherm), het stadscentrum in het midden
  if (p.monument) put('monument', p.monument, -1.05, -1.05);
  const tx = p.monument ? 0.5 : 0;
  const tc = build('tc', age, civ, 0, 0, own);
  const fa = tc.anchors && tc.anchors.flag;
  s.anchors = fa ? { flag: [fa[0] + tx, fa[1] + tx, fa[2]] } : {}; // vlag op het stadscentrum (world.js)
  moveScene(tc, tx, tx, s);
  const n = Math.min(HOUSES.length, p.houses || 0);
  const free = HOUSES.filter(([x, y]) => !(p.monument && x < 0.5 && y < 0.5 && x + y < -1));
  for (let k = 0; k < Math.min(n, free.length); k++) put('house', Math.min(5, age), free[k][0], free[k][1], k % 3);
  // stadsmuur rondom, met hoektorens en een poort vooraan (aan de kant van de kijker: +x en +y)
  if (p.wall) {
    const L = Math.max(1, Math.min(5, p.wall));
    const stone = L >= 3;
    const h = (stone ? 16 + L * 2 : 15) / 39.19; const th = (stone ? 30 + L * 3 : 26) / 39.19;
    const t = 0.18; const gw = 0.34; // dikte; halve breedte van de poortopening
    const seg = (x0, y0, x1, y1) => moveScene(wallScene({ dx: Math.round((x1 - x0) * 100) / 100, dy: Math.round((y1 - y0) * 100) / 100, h, level: L, tower: false, civ: wciv }), (x0 + x1) / 2, (y0 + y1) / 2, s);
    // achterkant en zijkanten heel, vooraan (x = R en y = R) een poort in het midden
    seg(-R, -R - t / 2, R, -R + t / 2);
    seg(-R - t / 2, -R, -R + t / 2, R);
    seg(R - t / 2, -R, R + t / 2, -gw); seg(R - t / 2, gw, R + t / 2, R);
    seg(-R, R - t / 2, R, R + t / 2);
    for (const [x, y] of [[-R, -R], [R, -R], [-R, R], [R, R]]) moveScene(wallScene({ dx: 0.32, dy: 0.32, h: th, level: L, tower: true, civ: wciv }), x, y, s);
    moveScene(gateScene({ level: L, ax: 'y', st: 0, civ: wciv }), R, 0, s);
  }
  s.apron = 0; // geen grondvlak: de kaart is de grond (de werker rendert met ground: false)
  return s;
}
