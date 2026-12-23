// De vissersvloot van het havenhuis (enkel beeld): waar de bootjes aanleggen, hun vaste rondes over het water, en het tekenen:
// kielzog, riemen, het net met zijn kurken, springende vis, licht 's nachts. De modellen staan in boats3d.js.
// Alles volgt uit de plaats van het havenhuis en de klok (geen toeval): iedereen ziet dezelfde boten op dezelfde plaats.
import * as A from './art.js';
import * as FX from './fx.js';
import * as S3 from './sprite3d.js';
import { isoFns, hashInt } from './iso.js';
import { ZPX } from './render3d.js';
import { SHIP, shipV, DOCK, SAIL, FISH_A, FISH_B } from './boats3d.js';

const { toWorld } = isoFns(A.TW, A.TH);
const OCT = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
const SPEED = 0.34; // tegels per seconde
const FISH = 10; // zo lang (s) vist een boot op elke plek
const TURN = 0.5; // s per achtste draai
const LIMIT = 460; // zoveel watertegels volstaan voor de rondes

export const kindOf = (level) => (level >= 5 ? 2 : level >= 3 ? 1 : 0);
export const fleetCiv = (civ) => S3.lookCiv(civ) || 'none';

// Het plan voor een havenhuis op tegel (x, y) met het water aan kant side (0 = +x, 1 = +y, 2 = -x, 3 = -y). isW(i, j) = is dit water?
// spec = halve lengte en breedte van de boten (SHIP). Geeft { sc, dock: [{ gx, gy, d, near }], routes: [{ legs, T }], near(gx, gy) }.
export function planFleet(isW, x, y, side, spec, seed = 1) {
  const dx = [1, 0, -1, 0][side]; const dy = [0, 1, 0, -1][side]; const cx = x + 0.5; const cy = y + 0.5;
  const at = (u, v) => [cx + dx * u - dy * v, cy + dy * u + dx * v];
  const uv = (gx, gy) => { const a = gx - cx; const b = gy - cy; return [a * dx + b * dy, -a * dy + b * dx]; };
  // het meer: alle watertegels die aan elkaar hangen
  const lake = []; const seen = new Set(); const st = isW(x + dx, y + dy) ? [[x + dx, y + dy]] : [];
  while (st.length && lake.length < LIMIT) { const [i, j] = st.pop(); const k = `${i},${j}`; if (seen.has(k)) continue; seen.add(k); lake.push([i, j]); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isW(i + a, j + b) && !seen.has(`${i + a},${j + b}`)) st.push([i + a, j + b]); }
  const water = (gx, gy) => seen.has(`${Math.floor(gx)},${Math.floor(gy)}`);
  const sc = Math.max(0.74, Math.min(1, 0.62 + lake.length * 0.0095)); // op een klein vijvertje iets kleinere boten
  const l = spec.l * sc; const b = spec.b * sc;
  // aanleggen: aan weerskanten van de steiger, de boeg naar het open water; liefst waar er echt water is
  const spots = []; for (const v of [0.2 + b, 0.2 + b * 3 + 0.05]) for (const sg of [1, -1]) spots.push([0.58 + l, sg * v]); for (const sg of [1, -1]) spots.push([0.75 + l * 3, sg * (0.24 + b)]);
  const good = ([u, v]) => water(...at(u, v)) && water(...at(u + l * 0.6, v)) && water(...at(u - l * 0.3, v)); const dock = [...spots.filter(good), ...spots.filter((q) => !good(q))].slice(0, 5).map(([u, v]) => { const [gx, gy] = at(u, v); return { gx, gy, d: side * 2 }; });
  // vaste rondes: rechte stukken in een van de acht richtingen (zo kijkt een boot altijd precies waarheen ze vaart), heen en terug
  const routes = []; const starts = [];
  if (lake.length) {
    let open; let pts = [];
    for (const [m, z] of [[l * 0.9, 0.25 + b * 3.4], [l * 0.6, 0.25 + b * 3.4], [l * 0.4, 0.2 + b * 3], [l * 0.3, 0.17 + b * 2], [b, 0], [0, 0]]) {
      open = (gx, gy) => { if (!water(gx, gy)) return false; const [u, v] = uv(gx, gy); if (u < 0.6 + l * 2 + b && Math.abs(v) < z) return false; if (u < 2 + b && Math.abs(v) < Math.min(z, 0.2 + b)) return false; return !m || OCT.every(([p, q]) => water(gx + p * m, gy + q * m)); };
      pts = []; for (const [i, j] of lake) for (const [p, q] of [[0.5, 0.5], [0, 0], [0.5, 0], [0, 0.5]]) if (open(i + p, j + q)) pts.push([i + p, j + q]);
      if (pts.length >= 14) break;
    }
    if (!pts.length) pts = lake.map(([i, j]) => [i + 0.5, j + 0.5]);
    // elke boot haar eigen stuk water: vier vertrekpunten zo ver mogelijk uit elkaar, en een boot blijft dichter bij het hare dan bij
    // dat van een ander (zo varen ze op een klein vijvertje niet over elkaar heen)
    const mx = pts.reduce((e, q) => e + q[0], 0) / pts.length; const my = pts.reduce((e, q) => e + q[1], 0) / pts.length;
    for (let k = 0; k < 4; k++) { let p = pts[0]; let far = -1; pts.forEach((q, n) => { const e = (starts.length ? Math.min(...starts.map((o) => Math.hypot(o[0] - q[0], o[1] - q[1]))) : Math.hypot(q[0] - mx, q[1] - my)) + hashInt(n, k, seed) * 0.12; if (e > far) { far = e; p = q; } }); starts.push(p); }
    for (let k = 0; k < 4; k++) {
      const p = starts[k]; const gap = starts.map((o, j) => (j === k ? 0 : Math.min(l * 1.5, 0.5 * Math.hypot(o[0] - p[0], o[1] - p[1]))));
      const mine = (gx, gy) => { if (!open(gx, gy)) return false; const e = Math.hypot(gx - p[0], gy - p[1]); return starts.every((o, j) => j === k || Math.hypot(gx - o[0], gy - o[1]) - e >= gap[j]); };
      const stops = [p]; const dirs = [];
      for (let n = 0; n < 5; n++) {
        const c = stops[stops.length - 1]; const opts = [];
        for (let d = 0; d < 8; d++) { if (dirs.length && d === (dirs[dirs.length - 1] + 4) % 8) continue; let r = 0; while (r < 4.4 && mine(c[0] + OCT[d][0] * (r + 0.1), c[1] + OCT[d][1] * (r + 0.1))) r += 0.1; if (r >= 0.4) opts.push([d, r]); }
        if (!opts.length) break;
        const [d, r] = opts[Math.floor(hashInt(k * 7 + n, 31, seed) * opts.length) % opts.length]; const len = Math.max(0.4, r * (0.55 + 0.45 * hashInt(n, k, seed + 5)));
        dirs.push(d); stops.push([c[0] + OCT[d][0] * len, c[1] + OCT[d][1] * len]);
      }
      const legs = []; const leg = (a, c, d) => legs.push({ a, c, d, fish: FISH + hashInt(legs.length, k, seed + 9) * 4, move: Math.hypot(c[0] - a[0], c[1] - a[1]) / SPEED });
      if (!dirs.length) leg(p, p, Math.floor(hashInt(k, 3, seed) * 8) % 8);
      for (let n = 0; n < dirs.length; n++) leg(stops[n], stops[n + 1], dirs[n]); for (let n = dirs.length - 1; n >= 0; n--) leg(stops[n + 1], stops[n], (dirs[n] + 4) % 8);
      legs.forEach((q, n) => { const prev = legs[(n + legs.length - 1) % legs.length].d; q.p = prev; let s = (q.d - prev + 8) % 8; if (s > 4 || (s === 4 && hashInt(n, k, seed + 2) < 0.5)) s -= 8; q.s = s; });
      routes.push({ legs, T: legs.reduce((e, q) => e + q.fish + q.move, 0) });
    }
  }
  // tekenvolgorde: het havenhuis met zijn steiger is één beeld (diepte bd); wie erachter ligt gaat ervoor, wie ervoor ligt erna
  const bd = x + y + 1; const depth = (gx, gy) => { const [u, v] = uv(gx, gy); const n = gx + gy; if (u > 2.4 || Math.abs(v) > 2.4) return n; const front = -dy * v + dx * v > 0; return front ? Math.max(n, bd + 0.03 + Math.abs(v) * 0.01) : Math.min(n, bd - 0.03 - Math.abs(v) * 0.01); };
  return { sc, dock, routes, depth, lake: lake.length };
}

// Waar is een boot op haar ronde op tijdstip sec? { gx, gy, d (richting 0-7), state, v (snelheid 0..1), fish (hoe lang al aan het vissen) }
export function sailAt(route, sec) {
  let t = ((sec % route.T) + route.T) % route.T;
  for (const q of route.legs) {
    if (t > q.fish + q.move) { t -= q.fish + q.move; continue; }
    if (t <= q.fish) {
      const n = Math.abs(q.s); const t0 = q.fish - n * TURN - 0.4; const k = t < t0 ? 0 : Math.min(n, 1 + Math.floor((t - t0) / TURN)); const d = (q.p + Math.sign(q.s) * k + 16) % 8;
      const fishing = t > 1 && t < t0 - 0.6; return { gx: q.a[0], gy: q.a[1], d, state: fishing ? (Math.floor(t / 1.4) % 2 ? FISH_B : FISH_A) : SAIL, v: 0, fish: fishing ? t : null, next: q.d };
    }
    const f = (t - q.fish) / Math.max(0.01, q.move); const e = f * f * (3 - 2 * f); return { gx: q.a[0] + (q.c[0] - q.a[0]) * e, gy: q.a[1] + (q.c[1] - q.a[1]) * e, d: q.d, state: SAIL, v: Math.min(1, 4 * f * (1 - f) * 1.4), fish: null, next: q.d };
  }
  const q = route.legs[0]; return { gx: q.a[0], gy: q.a[1], d: q.p, state: SAIL, v: 0, fish: null, next: q.d };
}

// Het beeld van een boot: juist die toestand en richting, of zolang dat nog gemaakt wordt het dichtste dat er al is
function image(civ, kind, state, d, need) {
  const s = S3.getProp('ship', shipV(civ, kind, state, d), need); if (s) return s;
  for (const e of [0, 1, -1, 2, -2, 3, -3, 4]) for (const q of state === DOCK ? [DOCK, SAIL] : [state, SAIL, FISH_A, DOCK]) { const p = S3.peekProp('ship', shipV(civ, kind, q, d + e), need); if (p) return p; }
  return null;
}

// Een boot tekenen. bt = { gx, gy, d, state, v, fish, k (nummer), civ, kind, sc, ghost }, t = klok (0 = stil, rustige stad)
export function drawShip(ctx, bt, t) {
  const p = toWorld(bt.gx, bt.gy); const [c, s] = OCT[bt.d]; const sp = SHIP[bt.civ][bt.kind]; const sc = bt.sc;
  const W = (x, y, z = 0) => { const gx = (c * x - s * y) * sc; const gy = (s * x + c * y) * sc; return [p.x + (gx - gy) * 32, p.y + (gx + gy) * 16 - z * sc * ZPX]; };
  const m = ctx.getTransform(); const need = Math.hypot(m.a, m.b) * sc; const bob = Math.sin(t * 0.0021 + bt.k * 1.7) * 0.8; const roll = t ? Math.sin(t * 0.0015 + bt.k * 2.3) * (bt.v ? 0.014 : 0.02) : 0;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // water: kielzog en boeggolf, of kringen rond een boot die stilligt
  ctx.strokeStyle = 'rgba(236,246,250,0.8)';
  const path = (...q) => { ctx.beginPath(); q.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
  if (bt.v > 0.05) {
    ctx.lineWidth = 1.1; ctx.globalAlpha = 0.55 * bt.v; for (const g of [-1, 1]) { ctx.beginPath(); ctx.moveTo(...W(sp.l * 0.92, 0)); ctx.quadraticCurveTo(...W(sp.l * 0.6, g * sp.b * 1.15), ...W(sp.l * 0.05, g * (sp.b * 1.35 + 0.02))); ctx.stroke(); }
    for (let n = 0; n < 6; n++) { const q = ((n + ((t * 0.0011) % 1)) / 6); ctx.globalAlpha = 0.5 * bt.v * (1 - q); ctx.lineWidth = 0.8 + q * 0.5; const x = -sp.l * 0.85 - q * 0.85; const y = sp.b * 0.5 + q * 0.24; for (const g of [-1, 1]) path(W(x, g * y), W(x - 0.09, g * (y + 0.035))); if (n % 2 === 0) path(W(x + 0.02, -y * 0.3), W(x + 0.02, y * 0.3)); }
  } else {
    const r = t ? ((t * 0.00045 + bt.k * 0.37) % 1) : 0.4; ctx.lineWidth = 0.9; ctx.globalAlpha = 0.5 * (1 - r); ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, (sp.l * 0.8 + r * 0.32) * 36 * sc, (sp.l * 0.5 + r * 0.24) * 26 * sc, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const near = (g) => (-s + c) * g > 0; // ligt die kant (g = 1 bakboord, -1 stuurboord) naar de kijker?
  const oars = (front) => {
    if (!sp.oar || !(bt.v > 0.02) || !t) return; const [ox, oy, oz, n = 1] = sp.oar; const f = t * 0.0043 + bt.k; const sw = Math.sin(f) * 0.62 * Math.min(1, bt.v * 3); const up = Math.max(0, Math.cos(f)); // terughalen: de bladen uit het water
    for (const g of [-1, 1]) if (near(g) === front) for (let i = 0; i < n; i++) {
      const x = ox - (i - (n - 1) / 2) * 0.17; const L = 0.25; const a = W(x, g * oy, oz); const e = W(x - Math.sin(-sw) * L, g * (oy + Math.cos(sw) * L), 0.0 + up * 0.075); const mid = [a[0] + (e[0] - a[0]) * 0.68, a[1] + (e[1] - a[1]) * 0.68]; const h = W(x + Math.sin(-sw) * 0.07, g * (oy - 0.07), oz + 0.035);
      for (const [w, col, u, v] of [[1.9, '#5b3c1f', h, e], [1.1, '#d2a563', h, e], [3, '#5b3c1f', mid, e], [2, '#d9b071', mid, e]]) { ctx.lineWidth = w * sc; ctx.strokeStyle = col; path(u, v); }
      if (up < 0.15) { ctx.strokeStyle = 'rgba(236,246,250,0.7)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(e[0], e[1] + 0.6, 3, 1.2, 0, 0, Math.PI * 2); ctx.stroke(); }
    }
  };
  // het net ligt in een boog van kurken op het water
  const corks = (front) => { if (bt.fish == null || near(1) !== front) return; const T = bt.fish; for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; const r = 0.34 * Math.min(1, T * 0.5); const [x, y] = W(0.17 + Math.cos(a) * r, sp.b + 0.08 + Math.sin(a) * r * 0.8); const y1 = y + Math.sin(t * 0.004 + i * 1.3) * 0.5; ctx.fillStyle = i % 2 ? '#e9dcbc' : '#cf6a32'; ctx.beginPath(); ctx.ellipse(x, y1, 1.25, 0.95, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(20,40,55,0.35)'; ctx.fillRect(x - 1.1, y1 + 0.8, 2.2, 0.5); } };
  oars(false); corks(false);
  if (bt.ghost) ctx.globalAlpha = 0.5;
  const q = image(bt.civ, bt.kind, FX.LOW_POWER && bt.state === FISH_B ? FISH_A : bt.state, bt.d, need); bt.img = q; if (bt.fish != null) S3.getProp('ship', shipV(bt.civ, bt.kind, SAIL, bt.next)); // (straks vertrekt ze: dat beeld alvast)
  if (q) { if (roll) { ctx.translate(p.x, p.y + bob); ctx.rotate(roll); ctx.translate(-p.x, -p.y - bob); } ctx.drawImage(q.cv, p.x - q.ax * sc, p.y + bob - q.ay * sc, q.w * sc, q.h * sc); } else { ctx.fillStyle = '#7a4a24'; ctx.beginPath(); ctx.moveTo(...W(sp.l, 0, 0.05)); ctx.quadraticCurveTo(...W(0, sp.b * 1.8), ...W(-sp.l, 0, 0.05)); ctx.quadraticCurveTo(...W(0, -sp.b * 1.8), ...W(sp.l, 0, 0.05)); ctx.fill(); } // (nog geen beeld: een eenvoudige romp)
  ctx.globalAlpha = 1; oars(true);
  ctx.restore(); corks(true);
  // af en toe springt er een vis bij een boot die aan het vissen is
  if (bt.fish != null && bt.fish % 4.5 > 3.6) {
    const f = (bt.fish % 4.5 - 3.6) / 0.9; const [x0, y0] = W(0.17 + (bt.k % 2 ? 0.3 : -0.2), sp.b + 0.3); const x = x0 + (f - 0.5) * 9 * (bt.k % 2 ? 1 : -1); const y = y0 - Math.sin(f * Math.PI) * 9; const a = (f - 0.5) * 1.7 * (bt.k % 2 ? 1 : -1);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(bt.k % 2 ? 1 : -1, 1); ctx.fillStyle = '#b9c8d2'; ctx.beginPath(); ctx.ellipse(0, 0, 2.7, 1.05, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(-2.3, 0); ctx.lineTo(-4, -1.2); ctx.lineTo(-4, 1.2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(-1.6, -0.75, 3, 0.45); ctx.restore();
    if (f < 0.25 || f > 0.8) { ctx.strokeStyle = 'rgba(236,246,250,0.8)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(x, y0, 3.4, 1.4, 0, 0, Math.PI * 2); ctx.stroke(); }
  }
}

// De boten van nu. s = { level, civ, ready (klaar), building, crewed (bemand) }, calm = iedereen aan de steiger
export function fleetNow(plan, s, sec, calm) {
  const out = []; const kind = kindOf(s.level); const civ = fleetCiv(s.civ); let berth = 0;
  for (let k = 0; k < s.ready + (s.building ? 1 : 0); k++) {
    const base = { k, civ, kind, sc: plan.sc };
    if (k < s.crewed && !calm && plan.routes.length) { const q = sailAt(plan.routes[k % plan.routes.length], sec + k * 17.3); out.push({ ...base, ...q, depth: plan.depth(q.gx, q.gy) }); continue; }
    const q = plan.dock[berth++ % plan.dock.length]; if (q) out.push({ ...base, gx: q.gx, gy: q.gy, d: q.d, state: DOCK, v: 0, fish: null, ghost: k >= s.ready, depth: plan.depth(q.gx, q.gy) });
  }
  return out;
}
// licht 's nachts: [x, y, straal, kleur, sterkte] (de lantaarn of vuurkorf van het model)
export function shipLight(bt) {
  const g = bt.img && bt.img.anchors && bt.img.anchors.glow; if (!g || bt.ghost) return null; const p = toWorld(bt.gx, bt.gy);
  const fire = bt.civ === 'yamato' && bt.kind === 1; return [p.x + g[0] * bt.sc, p.y + g[1] * bt.sc, fire ? 24 : 13, fire ? FX.FIRE : FX.WARM, fire ? 0.95 : 0.8];
}
