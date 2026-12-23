// Figuren op een erf (yard.js) schuiven niet: wie zijn stappen nog niet heeft, blijft staan; wie zich verplaatst, zet stappen.
// Met een nagebootste gsm en een nepwerker die beelden 'maakt' (zoals tests/sharp.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';

const jobs = [];
globalThis.window = { devicePixelRatio: 3, innerWidth: 390, isSecureContext: false };
Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 8, userAgent: 'Android' }, configurable: true });
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
globalThis.addEventListener = () => {};
globalThis.document = { addEventListener() {}, hidden: false, createElement: () => ({ getContext: () => ({}) }) };
globalThis.setInterval = () => 0;
globalThis.Worker = class { postMessage(m) { jobs.push({ w: this, m }); } };
const S3 = await import('../public/js/sprite3d.js');
const { drawYard } = await import('../public/js/yard.js');
const { build } = await import('../public/js/models3d.js');
const { planLife, ready } = await import('../public/js/yardlife.js');

const tick = () => new Promise((ok) => { setTimeout(ok, 1); });
// (op een gsm rust de werker tussen de beelden van een erf: zonder filter wachten tot de rij echt leeg is)
async function work(only = null) {
  for (let idle = 0; idle < 3;) {
    await tick(); const k = jobs.findIndex((j) => !only || only(j.m.id)); if (k < 0) { if (only || !S3.stats().queued) idle++; continue; } idle = 0;
    const [j] = jobs.splice(k, 1); const w = 20 * j.m.scale;
    j.w.onmessage({ target: j.w, data: { id: j.m.id, scale: j.m.scale, w, h: w, ox: -10, oy: -18, lights: [], anchors: {}, bmp: { width: w, height: w, id: j.m.id } } });
  }
}
const spr = (type, civ, L) => { const s = build(type, L, civ, 0, 0, !!civ); const life = ready(planLife(s, () => true, { type, size: s.size, seed: 'x' })); life.f = life.q.map(() => 0); return { life, front: null }; };
let zoom = 1; let log = [];
const ctx = new Proxy({}, { get: (_, k) => (k === 'getTransform' ? () => ({ a: zoom, b: 0 }) : k === 'drawImage' ? (cv, x, y) => { if (cv.id) log.push([cv.id, `${x.toFixed(2)},${y.toFixed(2)}`]); } : () => {}), set: () => true });
// speelt een stuk tijd af: wat werd er per beeld getekend?
function play(s, turns, t0, ms, step = 50) { const out = []; for (let t = t0; t < t0 + ms; t += step) { log = []; drawYard(ctx, 0, 0, s, t, { turns }); out.push(log); } return out; }

for (const [type, civ, L, z] of [['stable', 'greek', 3, 1], ['market', null, 3, 1], ['market', 'chinese', 3, 4.2], ['range', 'vikings', 3, 4.2], ['mill', 'greek', 4, 4.2]]) {
  test(`${type} (${civ || 'gewoon'}, zoom ${z}): niemand schuift`, async () => {
    zoom = z; const s = spr(type, civ, L); const turns = [];
    // enkel de rustige houdingen zijn klaar: iedereen blijft op zijn plaats, hoe lang het ook duurt
    play(s, turns, 0, 60000, 500); await work((id) => id.includes('idle0'));
    const still = play(s, turns, 60000, 60000, 100); const spots = new Set(still.flat().map((q) => q[1]));
    assert.ok(still.some((f) => f.length), 'er staat iemand'); assert.ok(spots.size <= s.life.a.length, `${spots.size} plaatsen voor ${s.life.a.length} figuren`);
    assert.ok(!still.flat().some((q) => q[0].includes('|walk')));
    // de stappen (en de rest) komen binnen: nu vertrekken ze, en wie van plaats verandert, zet stappen
    for (let k = 0; k < 4; k++) { play(s, turns, 120000 + k * 1000, 90000, 400); await work(); }
    const run = play(s, turns, 300000, 90000); const all = run.flat(); const walk = all.filter((q) => q[0].includes('|walk'));
    assert.ok(walk.length > 100, 'ze stappen'); assert.ok(new Set(walk.map((q) => q[0].match(/walk(\d)/)[1])).size === 8, 'met alle acht stappen');
    const stand = new Set(all.filter((q) => !q[0].includes('|walk')).map((q) => q[1])); const stays = s.life.a.reduce((n, a) => n + a.g.filter((g) => g.m !== 'walk').length, 0);
    assert.ok(stand.size <= stays * 2, `${stand.size} plaatsen waar iemand stilstaat, ${stays} in de draaiboeken`); // (x 2: gespiegeld getekend)
  });
}

test('dorpelingen en soldaten: liever een wazige juiste stap dan telkens hetzelfde scherpe beeld', async () => {
  const O = { body: '#112233' }; const look = () => Array.from({ length: 8 }, (_, f) => S3.getFig('p', O, 'walk', f, 6, 0));
  // enkel stap 0 raakt scherp, de andere scherpe beelden mislukken
  const sharp = async () => { for (let n = 0; n < 40; n++) { await tick(); for (const j of jobs.splice(0)) { const bad = j.m.id.includes('#112233') && j.m.id.includes('@') && !j.m.id.includes('walk0'); if (bad) j.w.onmessage({ target: j.w, data: { id: j.m.id, error: 'test' } }); else { const w = 20 * j.m.scale; j.w.onmessage({ target: j.w, data: { id: j.m.id, scale: j.m.scale, w, h: w, ox: -10, oy: -18, lights: [], anchors: {}, bmp: { width: w, height: w, id: j.m.id } } }); } } } };
  const warn = console.warn; console.warn = () => {}; look(); await sharp(); look(); await sharp(); console.warn = warn;
  look().forEach((im, f) => { const g = +im.cv.id.match(/walk(\d)/)[1]; assert.ok([0, 1, 7].includes((g - f + 8) % 8), `stap ${f} toont stap ${g}`); });
});
