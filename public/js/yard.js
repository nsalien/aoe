// De figuren op het erf van een gebouw tekenen (wat ze doen: yardlife.js). town.js roept drawYard op net na het beeld van het gebouw.
import * as A from './art.js';
import * as FIG from './figures.js';
import * as S3 from './sprite3d.js';
import { actorAt, arrows, lastHit, LAND } from './yardlife.js';
import { MAN } from './gaits.js';

const ZPX = 39.19; // schermpixels per eenheid hoogte (render3d.js)
const TAU = Math.PI * 2;
const sx = (x, y) => (x - y) * 32; const sy = (x, y, z) => (x + y) * 16 - z * ZPX;

// Boogschieten gaat niet gelijkmatig: loslaten en de pijl nakijken, vlot een nieuwe nemen, spannen en rustig mikken. Rijen van
// [deel van de tijd, plaats in de 8 beelden]; een roer laden duurt het langst.
const BOW = [[0, 0], [0.05, 1], [0.32, 1.5], [0.4, 2], [0.48, 3], [0.68, 7], [1, 7.99]];
const GUN = [[0, 0], [0.09, 2], [0.62, 4.99], [0.7, 6], [1, 7.99]];
const CHAT = [[0, 0], [0.07, 1], [0.14, 2], [0.36, 3], [0.44, 4], [0.64, 5], [0.76, 6], [0.86, 7], [1, 7.99]]; // gebaren: vlot, en dan even laten hangen
const pace = (T, u) => { let i = 1; while (i < T.length - 1 && T[i][0] < u) i++; const [a, f] = T[i - 1]; const [b, g] = T[i]; return (f + ((g - f) * (u - a)) / (b - a)) / 8; };

// draait iemand om, dan achtste per achtste (en niet in één beeld)
// (wie stapt, slaat tussenstanden over waarvan zijn stappen er niet zijn: dirs = de richtingen van zijn wandelingen)
function turnTo(S, want, now, dirs = null) {
  if (S.d === undefined) { S.d = want; S.at = now; return want; }
  if (now < S.at) S.at = 0;
  if (S.d !== want && now - S.at > 65) { const e = (((want - S.d) % 8) + 8) % 8; S.d = (S.d + (e <= 4 ? 1 : 7)) % 8; S.at = now; if (dirs && !dirs.includes(S.d)) S.d = want; }
  return S.d;
}

// Mag figuur a vertrekken? Pas als al zijn stappen klaar zijn, en dan op een moment dat zijn draaiboek hem thuis laat staan (zo
// verspringt er niets). Tot dan doet hij wat hij thuis doet (praten, schieten, kijken) en verzet hij geen voet. Geeft zijn eigen klok terug.
const SHEEP = FIG.sheepOpts(); const optsOf = (a, L) => (a.k === 's' ? SHEEP : L); // (zelfde opties als FIG.sheep)
function clockOf(a, S, now, t) {
  if (!(t - S.chk < 300)) {
    const all = (list) => list.map(([w, m, dirs]) => S3.prepare(a.k, optsOf(a, a.L[w]), m, dirs)).every(Boolean);
    S.chk = t; if (!S.acts) S.acts = all(a.acts); if (!S.ready) S.ready = all(a.steps); if (S.acts && S.ready) S.chk = Infinity;
  }
  if (S.go || !a.steps.length) return now;
  if (S.ready) { const o = actorAt(a, now, probe); if (Math.hypot(o.x - a.home[0], o.y - a.home[1]) < 0.03 && (o.m !== 'walk' || !a.still)) { S.go = true; return now; } }
  return a.still ? now % a.still : null; // null: zijn lus begint met stappen, dus gewoon stilstaan
}
const probe = {};

const pool = []; // toestand van de figuren in dit beeld (hergebruikt)

// spr = beeld van sprite3d.js met spr.life; (cx, cy) = midden van het gebouw in wereldpixels, t = klok (ms), off = verschuiving per
// gebouw (dan doen twee gelijke gebouwen niet hetzelfde), turns = geheugen van dit gebouw (voor het omdraaien), calm = stilstaan
export function drawYard(ctx, cx, cy, spr, t, { off = 0, turns = [], calm = false, zoom = 1 } = {}) {
  const life = spr.life; const list = life.a; const n = list.length; const now = calm ? 0 : t + off;
  if (turns.life !== life) { if (turns.life && turns.life.sig !== life.sig) turns.length = 0; turns.life = life; } // verbouwd: andere figuren
  while (pool.length < n) pool.push({});
  for (let i = 0; i < n; i++) {
    const a = list[i]; const S = turns[a.i] || (turns[a.i] = {}); const at = calm ? 0 : clockOf(a, S, now, t);
    const o = actorAt(a, at || 0, pool[i]); o.a = a; o.s = o.x + o.y; o.at = at || 0;
    if (calm || at === null) { o.m = 'idle'; o.f = 0; }
  }
  if (!calm) for (let i = 0; i < n; i++) { // wie naar een ander kijkt (de staljongen naar het paard aan de lijn)
    const o = pool[i]; if (o.look === undefined) continue;
    for (let k = 0; k < n; k++) if (pool[k].a.i === o.look) o.d = FIG.octant(pool[k].x - o.x, pool[k].y - o.y, turns[o.a.i] ? turns[o.a.i].d : null);
  }
  for (let i = 0; i < n; i++) if (list[i].tg && list[i].tv && !calm) drawStuck(ctx, cx, cy, list[i], pool[i].at);
  S3.setLazy(true);
  const idx = pool.slice(0, n).sort((p, q) => p.s - q.s);
  for (const o of idx) {
    const a = o.a; const cut = o.q >= 0 ? life.f[o.q] : 0;
    if (cut === -1) continue; // helemaal achter het gebouw
    const x = cx + sx(o.x, o.y); const y = cy + sy(o.x, o.y, a.z);
    drawActor(ctx, a, o, x, y, calm ? o.d : turnTo(turns[a.i], o.d, t, o.m === 'walk' ? a.steps.find((q) => q[0] === o.w)[2] : null), t);
    if (a.beam) beam(ctx, cx, cy, a, o);
    if (cut && spr.front) ctx.drawImage(spr.front, cut[4], cut[5], cut[6], cut[7], cx + cut[0], cy + cut[1], cut[2], cut[3]);
    if (a.hp && !calm) straw(ctx, cx, cy, a, lastHit(a, o.at));
  }
  S3.setLazy(false);
  if (!calm) for (let i = 0; i < n; i++) if (list[i].tg && list[i].tv) drawFlying(ctx, cx, cy, list[i], pool[i].at, zoom);
}

function drawActor(ctx, a, o, x, y, d, t) {
  const O = a.o || (a.o = a.L.map((L) => ({ ...L, only3d: true })));
  const q = O[o.w] || O[0]; const m = o.m;
  q.s = a.s; q.face = d; q.walking = m === 'walk'; q.working = m === 'work'; q.phase = o.f * TAU; q.attack = undefined; q.pose = null; q.breath = undefined;
  if (m === 'atk') q.attack = q.weapon === 'bow' ? pace(q.look === 'janissary' ? GUN : BOW, o.f) : o.f;
  else if (m === 'talk' || m === 'graze') { q.pose = m; q.pf = m === 'talk' ? pace(CHAT, o.f) : o.f; } else if (m === 'idle') q.breath = t * 0.00028 + a.i * 0.37;
  if (a.k === 'h') A.horseman(ctx, x, y, q);
  else if (a.k === 'k') { q.s = a.s / 0.95; FIG.camel(ctx, x, y, q); } else if (a.k === 's') { q.graze = m === 'graze'; FIG.sheep(ctx, x, y, q); } else A.person(ctx, x, y, q);
}

// trekboom van de molen: van de paal op de maalsteen naar het tuig van de ezel
function beam(ctx, cx, cy, a, o) {
  const [mx, my, h] = a.beam; const x0 = cx + sx(mx, my); const y0 = cy + sy(mx, my, h); const x1 = cx + sx(o.x, o.y); const y1 = cy + sy(o.x, o.y, 0.36 * MAN * a.s);
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(30,18,8,0.75)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = '#8a5f33'; ctx.lineWidth = 0.95; ctx.beginPath(); ctx.moveTo(x0, y0 - 0.15); ctx.lineTo(x1, y1 - 0.15); ctx.stroke();
}

// strootjes die uit een oefenpop vliegen (age = ms sinds de slag)
function straw(ctx, cx, cy, a, age) {
  if (age > 420) return;
  const x = cx + sx(a.hp[0], a.hp[1]); const y = cy + sy(a.hp[0], a.hp[1], a.hp[2]); const u = age / 420;
  ctx.fillStyle = `rgba(240,208,110,${1 - u * u})`;
  for (let k = 0; k < 6; k++) { const v = ((k * 37) % 11) / 11 - 0.4; ctx.fillRect(x + v * 13 * u, y + (k % 3) * 1.6 - 5 * u + 13 * u * u, 1.3, 0.6); }
}

// waar een pijl terechtkomt: niet elke keer in de roos
const spread = (k) => [(((k * 5 + 2) % 7) / 6 - 0.5) * 0.1, (((k * 3 + 1) % 7) / 6 - 0.5) * 0.1];

function drawStuck(ctx, cx, cy, a, now) {
  if (a.pr !== 'arrow') return;
  const g = a.g[0]; const dx = a.tg[0] - g.x; const dy = a.tg[1] - g.y; const l = Math.hypot(dx, dy) || 1; const ux = dx / l; const uy = dy / l;
  arrows(a, now, LAND, (r, k) => {
    if (r < 1) return;
    const [v, w] = spread(k); const x = a.tg[0] - uy * v; const y = a.tg[1] + ux * v; const z = a.tg[2] + w;
    const X = cx + sx(x, y); const Y = cy + sy(x, y, z); const bx = cx + sx(x - ux * 0.12, y - uy * 0.12); const by = cy + sy(x - ux * 0.12, y - uy * 0.12, z + 0.02);
    ctx.lineCap = 'butt'; ctx.strokeStyle = '#4a2f17'; ctx.lineWidth = 0.42; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = '#e9dfc8'; ctx.lineWidth = 0.75; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + (X - bx) * 0.26, by + (Y - by) * 0.26); ctx.stroke();
  });
}

function drawFlying(ctx, cx, cy, a, now, zoom) {
  const g = a.g[0]; const dx = a.tg[0] - g.x; const dy = a.tg[1] - g.y; const l = Math.hypot(dx, dy) || 1; const z0 = a.z + 0.37 * MAN * a.s; const x0 = g.x + (dx / l) * 0.2; const y0 = g.y + (dy / l) * 0.2;
  arrows(a, now, a.pr === 'arrow' ? LAND : LAND * 0.5, (r, k) => {
    if (r >= 1) return;
    const [v, w] = spread(k); const x = x0 + (a.tg[0] - (dy / l) * v - x0) * r; const y = y0 + (a.tg[1] + (dx / l) * v - y0) * r; const z = z0 + (a.tg[2] + w - z0) * r + Math.sin(r * Math.PI) * 0.03;
    A.shot(ctx, cx + sx(x, y), cy + sy(x, y, z), Math.atan2(sy(dx, dy, a.tg[2] - z0), sx(dx, dy)), Math.max(0.5, 0.42 / zoom), a.pr);
  });
}
