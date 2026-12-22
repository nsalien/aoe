// Overzicht bij veel legers op dezelfde weg (wereldkaart, enkel beeld): sinds legers over de wegen lopen, lagen hun lijnen vaak
// precies op elkaar. Hier krijgt elke lijn (wie → waarheen) een eigen strook naast de weg, en elke speler een eigen kleur:
// vijanden warm (rood, oranje, roze, …), clanleden koel (blauw, groen, …), jijzelf goud. world.js tekent ze.
const CELL_MIN = 2; // zoveel tegels weg moeten twee lijnen delen voor ze een eigen strook nodig hebben

// Legers met dezelfde lijn: zelfde speler, zelfde vertrek en doel, zelfde soort, heen of terug (drie golven = één lijn)
export const lineKey = (m) => `${m.player}|${m.kind}|${m.status === 'back' ? 'terug' : 'heen'}|${m.from.x},${m.from.y}|${m.to.x},${m.to.y}${m.to.kind === 'march' ? `|${m.to.id}` : ''}`;

// waar loopt een weg? tegel -> richting (R = { pts, cum, len } uit roads.js)
export function cellsOf(R) {
  const out = new Map();
  for (let i = 0; i < R.pts.length - 1; i++) {
    const a = R.pts[i]; const b = R.pts[i + 1]; const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy);
    if (!d) continue;
    for (let q = 0, n = Math.max(1, Math.ceil(d / 0.25)); q < n; q++) {
      const k = `${Math.floor(a.x + (dx * q) / n)},${Math.floor(a.y + (dy * q) / n)}`; const c = out.get(k);
      if (c) { c[0] += dx / n; c[1] += dy / n; } else out.set(k, [dx / n, dy / n]);
    }
  }
  return out;
}

// delen twee wegen een stuk? same = zelfde richting, opp = tegen elkaar in (aantal tegels)
export function overlap(a, b) {
  let same = 0; let opp = 0;
  const [p, q] = a.size <= b.size ? [a, b] : [b, a];
  for (const [k, u] of p) {
    const v = q.get(k); if (!v) continue;
    const c = (u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(u[0], u[1]) || 1) * (Math.hypot(v[0], v[1]) || 1));
    if (c > 0.5) same++; else if (c < -0.5) opp++;
  }
  return { same: same >= CELL_MIN, opp: opp >= CELL_MIN };
}

// Elke lijn een strook: 0 = op de weg, 1 = rechts ervan (in de looprichting), -1 = links, 2, -2, ... Lijnen op hetzelfde stuk weg
// krijgen nooit dezelfde plek. Wie al een strook had (old: key -> strook), houdt ze: niets verspringt als er een leger bij komt.
// lines = [{ key, cells }]; geeft Map key -> strook.
export function assignLanes(lines, old = new Map()) {
  const out = new Map(); const done = [];
  const list = [...lines.filter((l) => old.has(l.key)), ...lines.filter((l) => !old.has(l.key))];
  for (const l of list) {
    const ban = new Set();
    for (const o of done) { const v = overlap(l.cells, o.cells); const s = out.get(o.key); if (v.same) ban.add(s); if (v.opp) ban.add(-s || 0); }
    let s = old.has(l.key) ? old.get(l.key) : 0;
    for (let n = 0; ban.has(s); n++) s = n === 0 ? 0 : (n & 1 ? 1 : -1) * Math.ceil(n / 2);
    out.set(l.key, s); done.push(l);
  }
  return out;
}

export const OWN = '#ffe08a';
export const FOES = ['#ff4a35', '#ff9a26', '#ff62b8', '#c98bff', '#ffc9b5', '#b8452f'];
export const MATES = ['#5cc8ff', '#8be36b', '#7d9bff', '#3fe0c0', '#dff4ff', '#c3e86a'];

// Kleur per speler: vast volgens zijn plaats in de lijst van zijn kant (order = { foe, mate }: namen op volgorde), en zijn er te veel
// spelers voor de kleuren, dan krijgt wie nu onderweg is toch zo veel mogelijk een andere. want = [{ player, side: 'own' | 'mate' | 'foe' }]; geeft Map 'side|player' -> kleur.
export function lineColors(want, order = {}, old = new Map()) {
  const out = new Map(); const used = new Set();
  const all = [...new Map(want.map((w) => [`${w.side}|${w.player}`, w])).entries()];
  for (const [k] of all) if (old.has(k) && !used.has(old.get(k))) { out.set(k, old.get(k)); used.add(old.get(k)); }
  for (const [k, w] of all) {
    if (out.has(k)) continue;
    if (w.side === 'own') { out.set(k, OWN); continue; }
    const pal = w.side === 'foe' ? FOES : MATES; const i = Math.max(0, (order[w.side] || []).indexOf(w.player));
    let c = pal[i % pal.length];
    for (let n = 1; used.has(c) && n < pal.length; n++) c = pal[(i + n) % pal.length];
    out.set(k, c); used.add(c);
  }
  return out;
}

// Een lijn naast de weg: punten (schermpixels van de kaart) verschuiven naar rechts van de looprichting, en de hoekjes glad.
export function offsetLine(pts, off) {
  const n = pts.length;
  if (!off || n < 2) return pts;
  const out = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 2)]; const b = pts[Math.min(n - 1, i + 2)];
    const dx = b[0] - a[0]; const dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1;
    return [p[0] - (dy / d) * off, p[1] + (dx / d) * off];
  });
  for (let q = 0; q < 2; q++) for (let i = 1; i < n - 1; i++) for (const c of [0, 1]) out[i][c] = (out[i - 1][c] + out[i][c] * 2 + out[i + 1][c]) / 4;
  return out;
}
