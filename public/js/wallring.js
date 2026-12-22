// Van muurtegels naar muurstukken: welk beeld hoort op welke tegel (walls3d.js maakt het beeld, town.js tekent het).
// Elk stuk weet wat er naast ligt (m: +x, +y, -x, -y: 0 niets, 1 muur, 2 poort), welke kant buiten is (o, weg van het
// stadscentrum) en of er een toren op staat (t: 0 geen, 1 muurtoren, 2 hoektoren of einde). v = afwisseling van een recht stuk.
import { tileIndex, tileOf } from '../shared/territory.js';
import { TC_POS } from '../shared/rules.js';
import { hashInt } from './iso.js';

const TH = 0.14; const PW = 0.21; // halve dikte van de muur en van een toren (schaduw, en de getekende versie)
export function wallPieces(walls, gates) {
  const set = new Set([...walls, ...gates]); const gs = new Set(gates); const list = [...walls].sort((a, b) => a - b); const at = new Map();
  const kind = (i, j) => { const x = tileIndex(i, j); return gs.has(x) ? 2 : set.has(x) ? 1 : 0; };
  const cx = TC_POS.x + 1; const cy = TC_POS.y + 1;
  for (const idx of list) {
    const { i, j } = tileOf(idx); const m = [kind(i + 1, j), kind(i, j + 1), kind(i - 1, j), kind(i, j - 1)];
    const X = m[0] || m[2]; const Y = m[1] || m[3]; const n = m.filter(Boolean).length;
    at.set(idx, { idx, i, j, m, X, Y, corner: !!(X && Y), end: n <= 1, gate: m.includes(2) });
  }
  const near = (p, f) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) { const q = at.get(tileIndex(p.i + a, p.j + b)); if (q && f(q)) return true; } return false; };
  // torens: op hoeken en einden, maar nooit twee vlak naast elkaar; op een lang recht stuk om de vier tegels een muurtoren
  for (const p of at.values()) if ((p.corner || p.end) && !near(p, (q) => q.t === 2)) p.t = 2;
  for (const p of at.values()) if (!p.corner && !p.end && !p.gate && (p.i + p.j) % 4 === 0 && !near(p, (q) => q.t || q.corner || q.end)) p.t = 1;
  return [...at.values()].map((p) => {
    const { i, j, m } = p; const t = p.t || 0; const x = i + 0.5; const y = j + 0.5;
    const boxes = [];
    if (p.X) boxes.push({ x0: m[2] ? i : x - TH, y0: y - TH, x1: m[0] ? i + 1 : x + TH, y1: y + TH });
    if (p.Y) boxes.push({ x0: x - TH, y0: m[3] ? j : y - TH, x1: x + TH, y1: m[1] ? j + 1 : y + TH });
    if (t || !boxes.length) boxes.push({ x0: x - PW, y0: y - PW, x1: x + PW, y1: y + PW, tower: true });
    return {
      tile: true, idx: p.idx, i, j, x0: i, y0: j, x1: i + 1, y1: j + 1, boxes, t,
      // een poort aan de + kant wordt erna getekend (eroverheen): voor het beeld gewoon muur
      m: m.map((q, k) => (q === 2 && k < 2 ? 1 : q)), o: [p.X ? (y < cy ? -1 : 1) : 0, p.Y ? (x < cx ? -1 : 1) : 0],
      v: t || p.corner || p.gate ? 0 : Math.floor(hashInt(i, j, 77) * 3) % 3,
    };
  });
}
