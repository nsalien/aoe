// Hoogtelijnen als doorlopende lijnen (marching squares): de oever van een meer, de dieptelijnen voor de kust. Zonder afhankelijkheden.
// Vroeger waren het losse stukjes; met een doorlopende lijn kan een golf vloeiend lopen, met streepjes (dash) en een rafelige rand.

// Welke zijden (0 = boven, 1 = rechts, 2 = onder, 3 = links) verbindt een vakje, per combinatie van hoeken die hoog liggen
// (1 = linksboven, 2 = rechtsboven, 4 = rechtsonder, 8 = linksonder)? Altijd met de hoge kant links van de looprichting.
const SEG = [[], [3, 0], [0, 1], [3, 1], [1, 2], null, [0, 2], [3, 2], [2, 3], [2, 0], null, [2, 1], [1, 3], [1, 0], [0, 3], []];
const LOW5 = [3, 0, 1, 2]; const HIGH5 = [1, 0, 3, 2]; const LOW10 = [0, 1, 2, 3]; const HIGH10 = [0, 3, 2, 1]; // zadels: twee lijntjes

// F = veld (W breed), vakjes van S punten in [u0, u1) x [v0, v1), z = de hoogte van de lijn.
// Geeft [{ p: [u, v, u, v, ...], closed }]; de lage kant ligt rechts van de looprichting (normaal naar laag: (-dv, du)).
export function trace(F, W, u0, v0, u1, v1, S, z) {
  const next = new Map(); const pt = new Map(); const ends = new Set();
  for (let v = v0; v + S < v1; v += S) {
    for (let u = u0; u + S < u1; u += S) {
      const a = F[v * W + u]; const b = F[v * W + u + S]; const c = F[(v + S) * W + u + S]; const d = F[(v + S) * W + u];
      const k = (a > z ? 1 : 0) | (b > z ? 2 : 0) | (c > z ? 4 : 0) | (d > z ? 8 : 0);
      if (k === 0 || k === 15) continue;
      const L = k === 5 ? ((a + b + c + d) / 4 > z ? HIGH5 : LOW5) : k === 10 ? ((a + b + c + d) / 4 > z ? HIGH10 : LOW10) : SEG[k];
      const edge = (e) => {
        const id = e === 0 ? (v * W + u) * 2 : e === 1 ? (v * W + u + S) * 2 + 1 : e === 2 ? ((v + S) * W + u) * 2 : (v * W + u) * 2 + 1;
        if (!pt.has(id)) pt.set(id, e === 0 ? [u + ((z - a) / (b - a)) * S, v] : e === 1 ? [u + S, v + ((z - b) / (c - b)) * S] : e === 2 ? [u + ((z - d) / (c - d)) * S, v + S] : [u, v + ((z - a) / (d - a)) * S]);
        return id;
      };
      for (let q = 0; q < L.length; q += 2) { const i = edge(L[q]); const j = edge(L[q + 1]); next.set(i, j); ends.add(j); }
    }
  }
  const out = [];
  const walk = (s) => {
    const p = [...pt.get(s)]; let k = s;
    for (;;) { const n = next.get(k); if (n === undefined) return out.push({ p, closed: false }); next.delete(k); if (n === s) return out.push({ p, closed: true }); p.push(...pt.get(n)); k = n; }
  };
  for (const s of [...next.keys()]) if (!ends.has(s) && next.has(s)) walk(s); // lijnen die aan de rand van het vak beginnen
  for (const s of [...next.keys()]) if (next.has(s)) walk(s);
  return out;
}

// Een lijn als vloeiende kromme door de middens van haar stukken. P = [x, y, x, y, ...]
export function smoothTo(path, P, closed) {
  const n = P.length / 2; if (n < 2) return;
  const X = (i) => P[(i % n) * 2]; const Y = (i) => P[(i % n) * 2 + 1];
  if (closed && n > 2) {
    path.moveTo((X(0) + X(1)) / 2, (Y(0) + Y(1)) / 2);
    for (let i = 1; i <= n; i++) path.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
    path.closePath(); return;
  }
  path.moveTo(X(0), Y(0));
  for (let i = 1; i < n - 1; i++) path.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
  path.lineTo(X(n - 1), Y(n - 1));
}

// Hoe helder is de lijn q als de top van de golf op plaats w staat (zelfde schaal)? Een korte voorkant, een lange uitloper erachter.
export function crest(w, q, front = 0.7, tail = 2.4) {
  const d = w - q; // hoe ver de top al voorbij deze lijn is
  if (d < 0) return d < -front ? 0 : 1 + d / front;
  return d > tail ? 0 : (1 - d / tail) ** 1.5;
}
