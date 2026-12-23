// Vrije convexe vormen voor de 3D-modellen (gebouwen in civkit.js, boten in boats3d.js); s = een scène van render3d.js.
// Convexe vorm uit losse hoekpunten (hooguit een vijftiental): elk vlak door drie punten met alle andere aan één kant.
export function hull(s, pts, m) {
  const pl = []; const n = pts.length; const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let k = 0; k < 3; k++) { bb[k] = Math.min(bb[k], p[k]); bb[k + 3] = Math.max(bb[k + 3], p[k]); }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    const a = pts[i]; const b = pts[j]; const c = pts[k]; const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...N); if (l < 1e-9) continue;
    N = N.map((x) => x / l); let d = N[0] * a[0] + N[1] * a[1] + N[2] * a[2]; let pos = 0; let neg = 0;
    for (const q of pts) { const e = N[0] * q[0] + N[1] * q[1] + N[2] * q[2] - d; if (e > 1e-6) pos++; else if (e < -1e-6) neg++; }
    if (pos && neg) continue;
    if (pos) { N = N.map((x) => -x); d = -d; }
    if (!pl.some((q) => Math.abs(q[0] - N[0]) + Math.abs(q[1] - N[1]) + Math.abs(q[2] - N[2]) + Math.abs(q[3] - d) < 1e-5)) pl.push([N[0], N[1], N[2], d]);
  }
  return s.poly(pl, bb, m);
}
// Regelmatige veelhoek met n zijden: straal r0 (tot het midden van een zijde) op z0, r1 op z1. rot in radialen (0 = een zijde naar +x)
export function prism(s, cx, cy, n, r0, r1, z0, z1, m, rot = 0) {
  const pl = [[0, 0, -1, -z0], [0, 0, 1, z1]]; const k = (r0 - r1) / (z1 - z0);
  for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; const c = Math.cos(a); const q = Math.sin(a); pl.push([c, q, k, r0 + c * cx + q * cy + k * z0]); }
  const R = Math.max(r0, r1) / Math.cos(Math.PI / n); return s.poly(pl, [cx - R, cy - R, z0, cx + R, cy + R, z1], m);
}
// Blok dat rond (cx, cy) gedraaid is over de hoek a: u = langs, v = dwars
export function turned(s, cx, cy, a, u0, v0, z0, u1, v1, z1, m) {
  const c = Math.cos(a); const q = Math.sin(a); const w = c * cx + q * cy; const y = -q * cx + c * cy;
  const P = [[u0, v0], [u1, v0], [u0, v1], [u1, v1]].map(([u, v]) => [cx + c * u - q * v, cy + q * u + c * v]);
  return s.poly([[-c, -q, 0, -u0 - w], [c, q, 0, u1 + w], [q, -c, 0, -v0 - y], [-q, c, 0, v1 + y], [0, 0, -1, -z0], [0, 0, 1, z1]],
    [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), z0, Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1])), z1], m);
}
