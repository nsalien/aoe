// Muziek en geluiden voor het kerstfilmpje: eigen compositie, helemaal berekend (speeldoos, belletjes, strijkers, trom). Geen rechten van derden.
// node kerstmuziek.mjs uit.wav [bevrijd]   (tijden volgen kerst.json of bevrijd.json)
import fs from 'node:fs';
const FILM = process.argv[3] === 'bevrijd' ? 'bevrijd' : 'kerst';
const TL = JSON.parse(fs.readFileSync(new URL(`./${FILM}.json`, import.meta.url))).scenes; const at = {}; let T = 0; for (const s of TL) { at[s.id] = T; T += s.dur; }
const SR = 48000; const N = Math.ceil((T + 0.2) * SR); const L = new Float32Array(N); const R = new Float32Array(N); const wetL = new Float32Array(N); const wetR = new Float32Array(N);
const hz = (m) => 440 * 2 ** ((m - 69) / 12); let q = 7; const noise = () => { q = (q * 16807) % 2147483647; return q / 1073741823.5 - 1; };
function add(t, dur, f, { pan = 0, wet = 0.3, g = 1 } = {}) { const a = Math.floor(t * SR); const n = Math.floor(dur * SR); const l = Math.cos((pan + 1) * Math.PI / 4) * g; const r = Math.sin((pan + 1) * Math.PI / 4) * g; for (let i = 0; i < n && a + i < N; i++) { if (a + i < 0) continue; const v = f(i / SR, i); L[a + i] += v * l; R[a + i] += v * r; wetL[a + i] += v * l * wet; wetR[a + i] += v * r * wet; } }
const S = (f, t) => Math.sin(2 * Math.PI * f * t);
const box = (t, m, g = 0.2, pan = 0) => { const f = hz(m); add(t, 2.6, (x) => (S(f, x) * Math.exp(-x * 2.4) + 0.42 * S(f * 2.76, x) * Math.exp(-x * 6) + 0.2 * S(f * 5.4, x) * Math.exp(-x * 13)) * Math.min(1, x * 500), { g, pan, wet: 0.5 }); };
const bell = (t, g = 0.05, pan = 0.2) => add(t, 0.28, (x) => (S(5230, x) + 0.8 * S(6810, x) + 0.6 * S(8170, x) + 0.4 * noise()) * Math.exp(-x * 24), { g, pan, wet: 0.25 });
const string = (t, d, m, g = 0.06, pan = 0) => { const f = hz(m); add(t, d + 0.7, (x) => { const e = Math.min(1, x / 0.35) * (x > d ? Math.max(0, 1 - (x - d) / 0.7) : 1); const v = 1 + 0.0035 * Math.sin(x * 33); let s = 0; for (let k = 1; k < 9; k++) s += (S(f * k * v, x) + S(f * k * 1.0045, x)) / k ** 1.35; return s * e * 0.5; }, { g, pan, wet: 0.55 }); };
const pluck = (t, m, g = 0.16, pan = 0) => { const f = hz(m); add(t, 0.55, (x) => { let s = 0; for (let k = 1; k < 7; k++) s += (S(f * k, x) / k) * Math.exp(-x * (4 + k * 3)); return s * Math.min(1, x * 400); }, { g, pan, wet: 0.3 }); };
const drum = (t, g = 0.5, f0 = 92) => add(t, 0.7, (x) => (Math.sin(2 * Math.PI * (f0 * x - 26 * x * x * Math.exp(-x * 3))) * Math.exp(-x * 7) + 0.18 * noise() * Math.exp(-x * 42)), { g, wet: 0.35 });
const boom = (t, g = 0.9) => { drum(t, g, 58); let p = 0; add(t, 1.6, (x) => { p += 0.09 * (noise() - p); return p * 4 * Math.exp(-x * 3.4); }, { g: g * 0.8, wet: 0.7 }); };
const swoosh = (t, d, g = 0.2, up = 1) => { let p = 0; let b = 0; add(t, d, (x) => { const u = x / d; const k = 0.03 + 0.3 * (up ? u * u : (1 - u) ** 2); p += k * (noise() - p); b += k * (p - b); return (p - b) * 5 * Math.sin(Math.PI * u) ** 1.4; }, { g, wet: 0.5 }); };
// --- op weg: vrolijke mars tot het einde (120 per minuut; G - e - C - D)
function mars(go, end) { const B = 0.5; const CH = [[43, 59, 62, 67], [40, 59, 64, 67], [48, 60, 64, 67], [50, 57, 62, 66]];
const TUNE = [[0, 74], [1, 79], [1.5, 81], [2, 83], [3, 79], [4, 76], [5, 79], [5.5, 81], [6, 83], [7, 88], [8, 86], [9, 84], [9.5, 83], [10, 84], [11, 79], [12, 81], [12.5, 83], [13, 81], [14, 78], [15, 74],
  [16, 79], [17, 83], [17.5, 86], [18, 91], [19, 86], [20, 88], [21, 86], [21.5, 83], [22, 79], [23, 83], [24, 84], [25, 88], [25.5, 86], [26, 84], [27, 83], [28, 81], [29, 83], [29.5, 84], [30, 86], [31, 78]];
for (let b = 0; go + b * B < end - 0.2; b++) { const t = go + b * B; const c = CH[Math.floor(b / 4) % 4]; bell(t, 0.05); bell(t + B / 2, 0.028, -0.2); if (b % 2 === 0) { pluck(t, c[0], 0.34); drum(t, 0.3); } else { for (const m of c.slice(1)) pluck(t, m, 0.09, (m - 63) / 12); drum(t, 0.12, 150); } if (b % 4 === 0) for (const m of c) string(t, 1.95, m, 0.03, (m - 58) / 16); }
for (let r = 0; ; r++) { const t0 = go + r * 32 * B; if (t0 > end) break; for (const [b, m] of TUNE) { const t = t0 + b * B; if (t < end - 0.3) { box(t, m, 0.15, 0.15); if (r > 0) box(t, m - 12, 0.07, -0.25); } } } }
function slotakkoord(end) { boom(end, 0.7); [43, 50, 55, 59, 62, 67, 71].forEach((m, i) => string(end, 3, m, 0.06, (i - 3) / 5)); [79, 83, 86, 91].forEach((m, i) => box(end + i * 0.16, m, 0.2, (i - 1.5) / 3)); for (let i = 0; i < 8; i++) bell(end + i * 0.25, 0.045 * (1 - i / 10)); }
if (FILM === 'kerst') {
// --- vlucht: speeldoos in G, met de belletjes van de rendieren
const hit = at.vlucht + 4.75; [[0.6, 74], [1.1, 79], [1.6, 83], [1.85, 81], [2.1, 79], [2.6, 76], [3.1, 78], [3.6, 79], [4.1, 83], [4.35, 86]].forEach(([t, m], i) => { box(t, m, 0.17, i % 2 ? 0.3 : -0.3); if (i % 2 === 0) box(t, m - 12, 0.08); });
for (let t = 0.6; t < hit; t += 0.25) bell(t, t % 0.5 < 0.2 ? 0.045 : 0.026); [[0, 55, 62, 67], [2.1, 52, 59, 67]].forEach(([t, ...c]) => c.forEach((m, i) => string(t, 2.2, m, 0.026, (i - 1) * 0.4)));
swoosh(3.7, 1.2, 0.5); boom(hit, 0.95); [86, 82, 79, 75, 70, 66, 61].forEach((m, i) => box(hit + 0.15 + i * 0.36, m, 0.15, Math.sin(i))); string(hit, 3, 39, 0.1); string(hit, 3, 45, 0.06); swoosh(hit + 0.7, 2.5, 0.3, 0); boom(hit + 3.05, 0.6);
// --- Grimbaard: laag en dreigend, e klein
const k = at.schurk; [[0, 40], [0, 47], [2, 41], [2, 48], [4, 40], [4, 46]].forEach(([t, m]) => string(k + t, 2.1, m, 0.11, m % 2 ? 0.3 : -0.3)); for (let i = 0; i < 6; i++) { drum(k + 0.2 + i, 0.5, 70); drum(k + 0.55 + i, 0.24, 62); } [[2.7, 64], [3.2, 63], [3.7, 60], [4.4, 59]].forEach(([t, m]) => box(k + t, m, 0.13)); boom(k + 2.7, 0.55); swoosh(k + 5, 1.5, 0.45);
// --- titel: groot akkoord
const ti = at.titel; boom(ti + 0.1, 0.8); [43, 50, 55, 59, 62, 67].forEach((m, i) => string(ti + 0.05, 3.2, m, 0.075, (i - 2.5) / 4)); [79, 83, 86, 91].forEach((m, i) => box(ti + 0.35 + i * 0.25, m, 0.18, (i - 1.5) / 3)); for (let i = 0; i < 14; i++) bell(ti + 0.1 + i * 0.25, 0.04);
mars(at.spoor, at.slot + 1);
// treffers op beeld: het rendier vrij, de slag, elk slot, de Kerstman vrij, elk geschenk
[83, 86, 91, 95].forEach((m, i) => box(at.rendier + 4.75 + i * 0.09, m, 0.16)); boom(at.kooi + 3.9, 0.4); for (let i = 0; i < 4; i++) { const t = at.kooi + 7.9 + i * 0.5; pluck(t, 55 + i * 4, 0.4); add(t, 0.12, (x) => (S(2100 + i * 200, x) + noise() * 0.5) * Math.exp(-x * 45), { g: 0.3 }); } boom(at.kooi + 10.1, 0.5); [79, 83, 86, 91, 95, 98].forEach((m, i) => box(at.kooi + 10.1 + i * 0.07, m, 0.17, (i - 2.5) / 4));
for (let i = 0; i < 8; i++) box(at.geschenk + 0.72 + i * 0.42, [79, 81, 83, 86, 88, 91, 93, 95][i], 0.13, (i % 4 - 1.5) / 2.5);
slotakkoord(at.slot + 1);
} else {
  // --- het slotfilmpje: spanning, vier sloten, een groot akkoord en dan de mars
  const s0 = at.sloten; [[0, 40, 47, 52], [2.2, 41, 48, 53], [4.1, 43, 50, 57]].forEach(([t, ...c]) => c.forEach((m, i) => string(s0 + t, 2.1, m, 0.07, (i - 1) * 0.35))); for (let i = 0; i < 12; i++) drum(s0 + 0.2 + i * 0.5, 0.2 + i * 0.025, 74);
  for (let i = 0; i < 4; i++) { const t = s0 + 1.2 + i * 0.95; pluck(t, 55 + i * 4, 0.42); box(t, 79 + [0, 4, 7, 12][i], 0.17, (i - 1.5) / 3); add(t, 0.12, (x) => (S(2100 + i * 200, x) + noise() * 0.5) * Math.exp(-x * 45), { g: 0.32 }); } swoosh(s0 + 5.2, 1.4, 0.45);
  const v0 = at.vrij; boom(s0 + 6.5, 0.7); boom(v0 + 0.05, 0.6); [43, 50, 55, 59, 62, 67, 71].forEach((m, i) => string(v0, 2.6, m, 0.065, (i - 3) / 5)); [48, 55, 60, 64, 67].forEach((m, i) => string(v0 + 2.7, 1.3, m, 0.06, (i - 2) / 4)); [50, 57, 62, 66, 69].forEach((m, i) => string(v0 + 4.1, 1.8, m, 0.06, (i - 2) / 4));
  [79, 83, 86, 91, 95, 98].forEach((m, i) => box(v0 + 0.7 + i * 0.1, m, 0.18, (i - 2.5) / 4)); [[2.7, 88], [3.2, 86], [3.7, 84], [4.1, 86], [4.6, 90], [5.1, 93]].forEach(([t, m]) => box(v0 + t, m, 0.16)); for (let i = 0; i < 24; i++) bell(v0 + i * 0.25, i % 2 ? 0.026 : 0.045);
  mars(at.weg, at.feest + 4.7); swoosh(at.weg + 0.2, 1.8, 0.3); for (let i = 0; i < 14; i++) if (at.weg + 3.9 + i * 0.36 < T) box(at.weg + 3.9 + i * 0.36, [91, 95, 98, 86][i % 4], 0.06, Math.sin(i * 2)); for (let i = 0; i < 4; i++) [79, 86, 91].forEach((m, k) => box(at.feest + 0.7 + i * 0.75 + k * 0.05, m + [0, 2, 4, 7][i], 0.12, (i - 1.5) / 3));
  slotakkoord(at.feest + 4.7);
}
// zaal (vier kammen en twee alldoorlaters per kant) en de laatste seconde uitfaden
function room(x, off) { const o = new Float32Array(N); for (const [d, g] of [[1557, 0.8], [1617, 0.79], [1491, 0.81], [1422, 0.82]]) { const D = d + off; const b = new Float32Array(D); let p = 0; let lp = 0; for (let i = 0; i < N; i++) { const v = b[p]; lp += 0.42 * (v - lp); b[p] = x[i] + lp * g; p = (p + 1) % D; o[i] += v * 0.25; } } for (const d of [225, 556]) { const D = d + off; const b = new Float32Array(D); let p = 0; for (let i = 0; i < N; i++) { const v = b[p]; const y = v - 0.5 * o[i]; b[p] = o[i] + 0.5 * v; p = (p + 1) % D; o[i] = y; } } return o; }
const wl = room(wetL, 0); const wr = room(wetR, 23); let pk = 0; for (let i = 0; i < N; i++) { L[i] = Math.tanh((L[i] + wl[i] * 0.9) * 0.95); R[i] = Math.tanh((R[i] + wr[i] * 0.9) * 0.95); pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); }
const out = Buffer.alloc(44 + N * 4); out.write('RIFF', 0); out.writeUInt32LE(36 + N * 4, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { const f = Math.min(1, (T - i / SR) / 1.4, 1); const g = (Math.max(0, f) * 0.89) / pk; out.writeInt16LE(Math.round(L[i] * g * 32767), 44 + i * 4); out.writeInt16LE(Math.round(R[i] * g * 32767), 46 + i * 4); }
fs.writeFileSync(process.argv[2] || 'kerst.wav', out); console.log(`${T} s, piek ${pk.toFixed(2)}`);
