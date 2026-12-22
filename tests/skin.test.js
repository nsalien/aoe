// Vloeiende vormen (Scene.skin in render3d.js) en wat de figuren ermee doen (figmodels.js, steed.js): delen lopen in elkaar over,
// snijvlakken, wapens die echt in de hand zitten, een schild met een greep, en paarden met alle hoeven op of boven de grond.
import test from 'node:test';
import assert from 'node:assert/strict';
import { render, Scene, yawScene } from '../public/js/render3d.js';
import { figureScene } from '../public/js/figmodels.js';

const OPTS = { ground: false, ao: 2, aoLen: 0.09, fill: 0.5 };
const count = (r) => { let n = 0; for (let i = 3; i < r.data.length; i += 4) if (r.data[i] > 127) n++; return n; };
const mid = (p) => [0, 1, 2].map((i) => (p.bb[i] + p.bb[i + 3]) / 2);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const isLeather = (p, r) => p.t === 5 && p.mat.k === 'leather' && Math.abs(p.r - r) < 1e-6;

test('huid: delen lopen in elkaar over, en een snijvlak knipt de rest weg', () => {
  const mat = { k: 'plain', c: [0.7, 0.4, 0.3] };
  const img = (k, o) => { const s = new Scene(); s.skin([{ c: [0, 0, 0.1], r: [0.05, 0.05, 0.05] }, { c: [0, 0, 0.21], r: [0.05, 0.05, 0.05] }], mat, k, o); return render(s, 6, OPTS); };
  const apart = count(img(0.001)); const joined = count(img(0.08));
  assert.ok(joined > apart * 1.03, `een hals tussen de twee bollen (${apart} → ${joined})`);
  const half = count(img(0.08, { clip: [[0, 0, 1, 0.1]] }));
  assert.ok(half < joined * 0.6 && half > joined * 0.15, `enkel het stuk onder het vlak (${half} van ${joined})`);
  // de losse delen (px) tellen enkel voor de schaduw: zonder de huid zelf is er niets te zien
  const s = new Scene(); s.skin([{ a: [0, 0, 0.1], b: [0, 0, 0.3], ra: 0.05, rb: 0.03 }], mat); s.prims = s.prims.filter((p) => p.px);
  assert.equal(s.prims.length, 1); assert.equal(count(render(s, 6, OPTS)), 0);
  // plooien, doeken en ellipsoïden: hun doos past eromheen
  const q = new Scene(); const p = q.skin([{ pl: 1, c: [0, 0], z0: 0.05, z1: 0.15, r0: 0.08, r1: 0.05, amp: 0.05, n: 9 }, { sh: 1, o: [0, 0, 0.3], U: [0, 1, 0], V: [-0.2, 0, -1], w0: 0.05, w1: 0.08, L: 0.2, amp: 0.006, cup: -0.02 }], mat);
  assert.ok(p.bb.every(Number.isFinite) && count(render(q, 6, OPTS)) > 300);
});

test('een boogschutter heeft zijn boog in de hand: in rust, onderweg en bij het schieten', () => {
  const T = '#c0392b';
  for (const [kind, L] of [['p', { weapon: 'bow', hat: '#3f5a2a', team: T }], ['p', { weapon: 'bow', hat: '#3f5a2a', team: T, civ: 'yamato', kit: 'FL' }], ['h', { weapon: 'bow', look: 'yabusame', team: T }], ['w', { team: T }], ['e', { team: T }]]) {
    for (const [mode, fs] of [['idle', [0]], ['walk', [1, 5]], ['atk', [0, 2, 4, 6, 7]]]) for (const f of fs) {
      const sc = figureScene(kind, L, mode, f); const grip = sc.prims.find((p) => isLeather(p, 0.0082));
      assert.ok(grip, `${kind} ${mode} ${f}: een greep`);
      const d = Math.min(...sc.prims.filter((p) => p.hand).map((p) => dist(mid(p), mid(grip))));
      assert.ok(d < 0.011, `${kind} ${L.look || ''} ${mode} ${f}: de hand zit om de greep (${d.toFixed(3)})`);
    }
  }
});

test('een schild wordt vastgehouden: een greep in de vuist, ook in een gevecht', () => {
  const T = '#3f7fd9'; const list = [{ look: 'peltast' }, { look: 'hoplite' }, { look: 'huskarl' }, { look: 'immortal' }, { look: 'lionguard' }];
  for (const civ of [undefined, 'egypt', 'greek', 'yamato', 'persia', 'vikings']) for (const weapon of ['spear', 'sword']) list.push({ weapon, helmet: '#9aa3ad', armor: weapon === 'sword', civ });
  for (const L of list) for (const [mode, f] of [['idle', 0], ['walk', 2], ['walk', 6], ['run', 3], ['atk', 0], ['atk', 5]]) {
    const sc = figureScene('p', { ...L, team: T }, mode, f); const name = `${L.look || L.weapon} ${L.civ || ''} ${mode} ${f}`;
    const grip = sc.prims.find((p) => isLeather(p, 0.0044)); assert.ok(grip, `${name}: een greep`);
    const d = Math.min(...sc.prims.filter((p) => p.hand).map((p) => dist(mid(p), mid(grip))));
    assert.ok(d < 0.012, `${name}: de vuist zit om de greep (${d.toFixed(3)})`);
  }
});

test('paarden: hoeven nooit onder de grond, in elke stand staat er iets op de grond of zweeft het even', () => {
  for (const horse of ['#7b4f2c', '#a0703c', '#3d3530', '#efe6d6']) for (const mode of ['idle', 'walk', 'run', 'atk']) for (let f = 0; f < 8; f++) {
    const sc = figureScene('h', { horse, noRider: true, team: '#c0392b', armor: horse === '#3d3530', plate: horse === '#3d3530' ? 1 : undefined }, mode, f);
    const lo = Math.min(...sc.prims.map((p) => p.bb[2])); assert.ok(lo > -0.012, `${horse} ${mode} ${f}: boven de grond (${lo.toFixed(3)})`);
    if (mode !== 'run') assert.ok(lo < 0.004, `${horse} ${mode} ${f}: staat op de grond (${lo.toFixed(3)})`);
    for (const p of sc.prims) assert.ok(p.bb.every(Number.isFinite), `${horse} ${mode} ${f}: geldige vorm`);
  }
  assert.ok(count(render(yawScene(figureScene('h', { horse: '#7b4f2c', noRider: true }, 'walk', 2), 2), 2, OPTS)) > 400);
});
