// 3D-figuren: de olifant en de stormram bouwen en renderen in elke beweging (anders valt het spel terug op 2D)
import test from 'node:test';
import assert from 'node:assert/strict';
import { figureScene } from '../public/js/figmodels.js';
import { render, Scene } from '../public/js/render3d.js';

test('3D-figuren: olifant en stormram in elke beweging, met beelden die niet leeg zijn', () => {
  for (const kind of ['e', 'r']) {
    for (const mode of ['idle', 'walk', 'atk']) {
      for (let f = 0; f < (mode === 'idle' ? 1 : 8); f++) {
        const sc = figureScene(kind, { team: '#3f7fd9' }, mode, f);
        assert.ok(sc.prims.length > 60, `${kind} ${mode} ${f}: genoeg vormen`);
        for (const p of sc.prims) assert.ok(p.bb.every(Number.isFinite), `${kind} ${mode} ${f}: geldige vorm`);
      }
    }
    const r = render(figureScene(kind, { team: '#c0392b' }, 'walk', 3), 1, { ground: false, ao: 2, fill: 0.5 });
    let filled = 0;
    for (let i = 3; i < r.data.length; i += 4) if (r.data[i] > 0) filled++;
    assert.ok(filled > 200, `${kind}: zichtbaar beeld (${filled} pixels)`);
  }
});

// gedraaide ellipsoïde (schuin gehouden schild): zonder draaiing hetzelfde beeld als een gewone, 90° gedraaid = assen omgewisseld
test('3D-renderer: gedraaide ellipsoïde', () => {
  const img = (f) => { const s = new Scene(); f(s); return render(s, 3, { ground: false, ao: 2, fill: 0.5 }); };
  const same = (a, b) => {
    assert.equal(a.w, b.w); assert.equal(a.h, b.h);
    let worst = 0;
    for (let i = 0; i < a.data.length; i++) worst = Math.max(worst, Math.abs(a.data[i] - b.data[i]));
    return worst;
  };
  const mat = { k: 'plain', c: [0.7, 0.3, 0.2] };
  const a = img((s) => s.ell(0.1, -0.05, 0.3, 0.2, 0.1, 0.05, mat));
  const b = img((s) => s.oell([0.1, -0.05, 0.3], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0.2, 0.1, 0.05], mat));
  assert.ok(same(a, b) <= 1, 'zonder draaiing gelijk');
  const c = img((s) => s.ell(0, 0, 0.3, 0.1, 0.2, 0.05, mat));
  const d = img((s) => s.oell([0, 0, 0.3], [[0, 1, 0], [-1, 0, 0], [0, 0, 1]], [0.2, 0.1, 0.05], mat));
  assert.ok(same(c, d) <= 1, '90° gedraaid = assen omgewisseld');
  // schuin: de omhullende doos past rond de vorm
  const s = new Scene();
  const t = 0.4; const p = s.oell([0, 0, 0.5], [[Math.cos(t), 0, -Math.sin(t)], [0, 1, 0], [Math.sin(t), 0, Math.cos(t)]], [0.1, 0.08, 0.01], mat);
  assert.ok(Math.abs(p.bb[5] - 0.5 - Math.hypot(0.1 * Math.sin(t), 0.01 * Math.cos(t))) < 1e-9);
});

// Formatie Schilddak: de soldaat houdt zijn eigen (enige) schild boven het hoofd. Geen schild meer opzij, wel een schild
// boven de helm, en de linkerhand ertegen.
test('3D-figuren: schilddak = hetzelfde schild boven het hoofd, geen tweede schild', () => {
  const T = '#3f7fd9';
  const kinds = [
    { weapon: 'spear', helmet: '#9aa3ad', team: T }, { weapon: 'sword', helmet: '#9aa3ad', armor: true, team: T, kit: 'SPG' },
    { look: 'hoplite', team: T }, { look: 'lionguard', team: T }, { look: 'immortal', team: T }, { look: 'peltast', team: T },
  ];
  const side = (sc) => sc.prims.filter((p) => p.t === 3 && p.cy >= 0.087 && p.cy <= 0.104); // schild opzij (links, +y)
  const over = (sc) => sc.prims.filter((p) => p.t === 6);
  for (const L of kinds) {
    for (const [mode, fs] of [['idle', [0]], ['walk', [0, 3, 6]], ['atk', [0, 2, 4, 6]]]) {
      for (const f of fs) {
        const name = `${L.look || L.weapon} ${mode} ${f}`;
        const plainSc = figureScene('p', L, mode, f);
        assert.ok(side(plainSc).length >= 3, `${name}: schild opzij`);
        assert.equal(over(plainSc).length, 0, `${name}: geen schild boven het hoofd`);
        const sc = figureScene('p', { ...L, roof: 1 }, mode, f);
        for (const p of sc.prims) assert.ok(p.bb.every(Number.isFinite), `${name}: geldige vorm`);
        assert.equal(side(sc).length, 0, `${name}: schilddak: geen schild meer opzij`);
        const sh = over(sc);
        assert.ok(sh.length >= 3, `${name}: schilddak: schild boven het hoofd`);
        // boven de schouders, en de grootste vorm (rand) even groot als het schild opzij
        const rimO = sh[0]; const rimS = side(plainSc)[0];
        assert.ok(rimO.c[2] > 0.44, `${name}: boven het hoofd (${rimO.c[2]})`);
        assert.deepEqual([...rimO.r.slice(0, 2)].sort(), [rimS.rx, rimS.rz].sort(), `${name}: zelfde maat als opzij`);
        assert.deepEqual(rimO.mat.k, rimS.mat.k, `${name}: zelfde rand`);
        // de linkerhand (een kleine huidkleurige vuist links van het lijf) zit net onder het schild
        const hands = sc.prims.filter((p) => p.t === 3 && p.mat.k === 'plain' && p.rx > 0.009 && p.rx < 0.016 && p.cy > 0.01);
        assert.ok(hands.some((h) => h.cz > rimO.c[2] - 0.05 && h.cz < rimO.c[2]), `${name}: hand onder het schild`);
      }
    }
  }
  // een boogschutter heeft geen schild: Schilddak verandert niets
  const bow = { weapon: 'bow', hat: '#3f5a2a', team: T };
  assert.equal(JSON.stringify(figureScene('p', { ...bow, roof: 1 }, 'idle', 0).prims), JSON.stringify(figureScene('p', bow, 'idle', 0).prims));
  const r = render(figureScene('p', { weapon: 'sword', helmet: '#9aa3ad', armor: true, team: T, roof: 1 }, 'walk', 2), 3, { ground: false, ao: 2, fill: 0.5 });
  let filled = 0;
  for (let i = 3; i < r.data.length; i += 4) if (r.data[i] > 0) filled++;
  assert.ok(filled > 200, `zichtbaar beeld (${filled} pixels)`);
});
