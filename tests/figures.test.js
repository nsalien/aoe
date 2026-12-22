// 3D-figuren: de olifant en de stormram bouwen en renderen in elke beweging (anders valt het spel terug op 2D)
import test from 'node:test';
import assert from 'node:assert/strict';
import { figureScene } from '../public/js/figmodels.js';
import { render, Scene } from '../public/js/render3d.js';
import { BEAST_LOOKS } from '../public/js/beastmodels.js';
import { BEASTS, CIV_IDS } from '../public/shared/rules.js';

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

// de troepen van de Chinezen, Turken en Vikingen: elke beweging bouwt, met geldige vormen en een zichtbaar beeld
test('3D-figuren: Chu Ko Nu, vuurlansier, janitsaar, bombarde, berserker en huiskarel in elke beweging', () => {
  const T = '#3f7fd9';
  const list = [
    ['p', { look: 'chukonu', body: '#9c3a2a', leg: '#2a2a30', team: T, skin: 1 }], ['p', { look: 'janissary', body: '#2f4f9a', leg: '#e8dcc0', team: T, skin: 1 }],
    ['p', { look: 'berserker', body: '#5a4636', leg: '#5a4a3a', team: T }], ['p', { look: 'huskarl', body: '#7a2a24', leg: '#5a4a3a', team: T }],
    ['h', { look: 'firelancer', weapon: 'lance', body: '#8e2a20', horse: '#5a4030', team: T, skin: 1 }], ['g', { team: T }],
  ];
  for (const [kind, L] of list) {
    const name = L.look || 'bombarde';
    for (const mode of ['idle', 'walk', 'atk']) {
      for (let f = 0; f < (mode === 'idle' ? 1 : 8); f++) {
        const sc = figureScene(kind, L, mode, f);
        assert.ok(sc.prims.length > 40, `${name} ${mode} ${f}: genoeg vormen`);
        for (const p of sc.prims) assert.ok(p.bb.every(Number.isFinite), `${name} ${mode} ${f}: geldige vorm`);
      }
    }
    const r = render(figureScene(kind, L, 'atk', 0), 2, { ground: false, ao: 2, fill: 0.5 });
    let filled = 0;
    for (let i = 3; i < r.data.length; i += 4) if (r.data[i] > 0) filled++;
    assert.ok(filled > 150, `${name}: zichtbaar beeld (${filled} pixels)`);
  }
  // de volkskledij van gewone soldaten en dorpelingen
  for (const civ of ['chinese', 'turks', 'vikings']) {
    for (const L of [{ civ, body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'axe' }, { civ, team: T, helmet: '#9aa3ad', weapon: 'spear' },
      { civ, team: T, hat: '#6d7680', weapon: 'bow' }]) {
      for (const [mode, f] of [['idle', 0], ['walk', 3], ['atk', 0]]) {
        for (const p of figureScene('p', L, mode, f).prims) assert.ok(p.bb.every(Number.isFinite), `${civ} ${L.weapon}: geldige vorm`);
      }
    }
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
    { look: 'huskarl', team: T },
  ];
  // de eigen doos van een vorm (zonder de houding: het lijf helt licht voorover bij het stappen)
  const box = (p) => p.lbb || p.bb;
  // schild opzij (links, +y): een schijf (hcyl) of een plat schild (veelvlak) in het vlak y = 0,08 .. 0,11
  const span = (p, i, j) => Math.max(box(p)[i + 3] - box(p)[i], box(p)[j + 3] - box(p)[j]);
  const side = (sc) => sc.prims.filter((p) => (p.t === 0 || p.t === 4) && box(p)[1] >= 0.075 && box(p)[4] <= 0.11 && span(p, 0, 2) > 0.09);
  // schild boven het hoofd: een schuine schijf (oell) of plaat (veelvlak), even groot
  const over = (sc) => sc.prims.filter((p) => (p.t === 6 || p.t === 0) && box(p)[2] > 0.42 && box(p)[4] - box(p)[1] > 0.08 && span(p, 0, 1) > 0.09);
  const civs = [undefined, 'egypt', 'greek', 'yamato', 'babylon', 'persia', 'chinese', 'turks', 'vikings'];
  for (const L0 of kinds) {
    for (const civ of L0.look ? [undefined] : civs) {
      const L = civ ? { ...L0, civ } : L0;
      for (const [mode, fs] of [['idle', [0]], ['walk', [0, 3, 6]], ['atk', [0, 2, 4, 6]]]) {
        for (const f of fs) {
          const name = `${L.look || L.weapon} ${civ || ''} ${mode} ${f}`;
          const plainSc = figureScene('p', L, mode, f);
          const sd = side(plainSc);
          assert.ok(sd.length >= 1, `${name}: schild opzij`);
          assert.equal(over(plainSc).length, 0, `${name}: geen schild boven het hoofd`);
          const sc = figureScene('p', { ...L, roof: 1 }, mode, f);
          for (const p of sc.prims) assert.ok(p.bb.every(Number.isFinite), `${name}: geldige vorm`);
          assert.equal(side(sc).length, 0, `${name}: schilddak: geen schild meer opzij`);
          const sh = over(sc);
          assert.ok(sh.length >= 2, `${name}: schilddak: schild boven het hoofd (rand en vlak)`);
          // zelfde vorm (schijf of plaat met evenveel randen) en zelfde maat als opzij
          const big = (list, i, j) => list.reduce((a, p) => (span(p, i, j) > span(a, i, j) ? p : a));
          const ps = big(sd, 0, 2); const po = big(sh, 0, 1);
          if (ps.t === 0) assert.ok(sh.some((p) => p.t === 0 && p.P.length === ps.P.length), `${name}: zelfde vorm boven het hoofd`);
          else assert.ok(sh.every((p) => p.t === 6), `${name}: rond schild blijft rond`);
          const ratio = span(po, 0, 1) / span(ps, 0, 2);
          assert.ok(ratio > 0.85 && ratio < 1.2, `${name}: zelfde maat als opzij (${ratio.toFixed(2)})`);
          const cz = (box(po)[2] + box(po)[5]) / 2;
          assert.ok(cz > 0.44, `${name}: boven het hoofd (${cz})`);
          // de linkerhand (een kleine huidkleurige vuist links van het lijf) zit net onder het schild
          const hands = sc.prims.filter((p) => p.t === 3 && p.mat.k === 'plain' && p.rx > 0.009 && p.rx < 0.016 && p.cy > 0.01);
          assert.ok(hands.some((h) => h.cz > cz - 0.05 && h.cz < cz), `${name}: hand onder het schild`);
        }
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

// het wild (per volk een dier): elke beweging bouwt, met geldige vormen, boven de grond en met een zichtbaar beeld
test('3D-figuren: elk wild dier in elke beweging, en elk volk heeft zijn eigen dier', () => {
  const looks = CIV_IDS.map((c) => BEASTS[c].look);
  assert.equal(new Set(looks).size, CIV_IDS.length);
  assert.deepEqual([...looks].sort(), [...BEAST_LOOKS].sort());
  for (const look of BEAST_LOOKS) {
    for (const mode of ['idle', 'walk', 'atk', 'dead']) {
      for (let f = 0; f < (mode === 'dead' ? 1 : 8); f++) {
        const sc = figureScene('a', { look }, mode, f);
        assert.ok(sc.prims.length > 25, `${look} ${mode} ${f}: genoeg vormen (${sc.prims.length})`);
        for (const p of sc.prims) assert.ok(p.bb.every(Number.isFinite), `${look} ${mode} ${f}: geldige vorm`);
        assert.ok(Math.min(...sc.prims.map((p) => p.bb[2])) > -0.05, `${look} ${mode} ${f}: boven de grond (${Math.min(...sc.prims.map((p) => p.bb[2]))})`);
      }
    }
    const r = render(figureScene('a', { look }, 'idle', 0), 2, { ground: false, ao: 2, fill: 0.5 });
    let filled = 0;
    for (let i = 3; i < r.data.length; i += 4) if (r.data[i] > 0) filled++;
    assert.ok(filled > 200, `${look}: zichtbaar beeld (${filled} pixels)`);
  }
});
