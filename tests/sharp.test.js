// Figuren blijven scherp bij het inzoomen (sprite3d.js getFig): met een nagebootste gsm en een nepwerker die beelden 'maakt'.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map(); const jobs = []; const workers = [];
globalThis.window = { devicePixelRatio: 3, innerWidth: 390, isSecureContext: false };
Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 8, userAgent: 'Android' }, configurable: true });
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k), key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } };
globalThis.addEventListener = () => {};
globalThis.document = { addEventListener() {}, hidden: false, createElement: () => ({ getContext: () => ({}) }) };
globalThis.setInterval = () => 0;
globalThis.Worker = class { constructor() { this.n = workers.push(this) - 1; } postMessage(m) { jobs.push({ w: this, m }); } };
const S3 = await import('../public/js/sprite3d.js');

const W = 14; const H = 24; // wereldpixels van een figuur
const O = { body: '#8d6a2c', look: 'hoplite' };
// (twee keer na elkaar: op een drukke computer loopt één korte wachttijd soms af vóór de wachtrij van sprite3d.js aan de beurt was)
const tick = () => new Promise((ok) => { setTimeout(() => setTimeout(() => setImmediate(ok), 2), 2); });
function finish(j) {
  const big = j.m.id.startsWith('f|') ? 1 : 10; const w = W * big * j.m.scale; const h = H * big * j.m.scale;
  j.w.onmessage({ target: j.w, data: { id: j.m.id, scale: j.m.scale, w, h, ox: -7, oy: -20, lights: [], anchors: {}, bmp: { width: w, height: h } } });
}
async function work(n = Infinity) { for (let k = 0; k < n; k++) { await tick(); const j = jobs.shift(); if (!j) return k; finish(j); } return n; }
const res = (im) => im.cv.width / im.w;

test('een lopende figuur: eerst iets, dan snel scherp, en daarna nooit meer wazig', async () => {
  const need = 6;
  assert.equal(S3.getFig('p', O, 'walk', 0, need, 0), null, 'nog niets klaar');
  await tick();
  assert.ok(jobs.some((j) => j.m.id === 'f|p|walk0|body=#8d6a2c|look=hoplite'), 'de gewone versie is het snelst klaar');
  await work();
  for (let f = 0; f < 8; f++) assert.equal(res(S3.getFig('p', O, 'walk', f, need, 0)), 6, `stap ${f} scherp, zonder dat hij al getoond werd`);
  await work();
  // hij draait: zolang de nieuwe richting er niet is, een scherp beeld van een richting ernaast; nooit het wazige
  for (const d of [1, 2, 3, 4]) {
    const im = S3.getFig('p', O, 'walk', 3, need, d);
    assert.ok(im && res(im) >= need * 0.6, `richting ${d}`);
    await work();
    // (op een gsm zijn de richtingen naar links het spiegelbeeld van rechts: geen aparte beelden)
    assert.equal(res(S3.getFig('p', O, 'walk', 3, need, d)), 6); assert.equal(S3.figFace, S3.LEFT[d]);
    await work();
  }
});

test('een gsm maakt voor een figuur hooguit 5 van de 8 richtingen', async () => {
  const O4 = { ...O, look: 'immortal' }; const ids = new Set();
  for (let d = 0; d < 8; d++) { S3.getFig('p', O4, 'walk', 0, 2, d); await tick(); for (const j of jobs) if (j.m.id.includes('immortal')) ids.add(j.m.id.match(/\|d=(\d)/)?.[1] || '0'); await work(); }
  assert.deepEqual([...ids].sort(), ['0', '1', '5', '6', '7']);
  for (let d = 0; d < 8; d++) assert.ok(S3.getFig('p', O4, 'walk', 0, 2, d), `richting ${d} heeft een beeld`);
});

test('zoomen of bewegen: een scherpere versie die er al is, wordt gewoon gebruikt', async () => {
  const im = S3.getFig('p', O, 'walk', 2, 4, 0);
  assert.equal(res(im), 6); await tick();
  assert.ok(!jobs.some((j) => j.m.id.endsWith('@4')), 'geen tweede versie voor een iets lagere resolutie');
  // de kaart beweegt op een lagere resolutie: de versie van de stilstaande kaart blijft gevraagd
  S3.setNeedScale(1.5);
  const O2 = { ...O, look: 'peltast' };
  S3.getFig('p', O2, 'walk', 0, 4, 0); await work(); S3.getFig('p', O2, 'walk', 0, 4, 0); await work();
  assert.equal(res(S3.getFig('p', O2, 'walk', 0, 4, 0)), 6);
  S3.setNeedScale(1);
});

test('een stad vol gebouwen houdt de figuren niet op', async () => {
  await work();
  for (let l = 1; l <= 5; l++) for (const t of ['house', 'barracks', 'stable', 'market', 'smithy']) S3.get(t, l, 'greek', 0, null, 0);
  await work();
  for (let l = 1; l <= 5; l++) for (const t of ['house', 'barracks', 'stable', 'market', 'smithy']) S3.get(t, l, 'greek', 0, null, 6);
  await tick();
  const O3 = { ...O, look: 'samurai' };
  S3.getFig('p', O3, 'walk', 0, 6, 0); await tick();
  const first = workers[0];
  assert.ok(jobs.some((j) => j.w === first && j.m.id.includes('samurai')), 'de eerste werker begint meteen aan de figuur');
  assert.ok(jobs.some((j) => j.w === workers[workers.length - 1] && !j.m.id.startsWith('f|') && j.m.id.endsWith('@6')), 'een andere werkt verder aan de gebouwen');
  assert.ok(!jobs.some((j) => j.w === first && !j.m.id.startsWith('f|')), 'geen gebouwen bij de eerste werker');
  await work();
});

test('een gsm maakt op de gewone zoom elk beeld maar één keer: meteen de scherpe versie', async () => {
  await work(); const O5 = { ...O, look: 'lionguard' }; const ids = new Set();
  const see = () => { for (let f = 0; f < 8; f++) S3.getFig('p', O5, 'walk', f, 2.9, 0); for (const j of jobs) if (j.m.id.includes('lionguard')) ids.add(j.m.id); };
  see(); await tick(); assert.ok(S3.busy(), 'wat nog ontbreekt, telt mee als laden'); see(); await work(); see(); await work(); see();
  assert.ok(ids.size && [...ids].every((k) => k.endsWith('@3')), [...ids].join());
  assert.equal(res(S3.getFig('p', O5, 'walk', 4, 2.9, 0)), 3); assert.ok(!S3.busy());
});

test('bewegingen op een erf houden een gsm niet bezig: één werker, met rust na elk beeld', async () => {
  await work(); const O6 = { ...O, look: 'chukonu' };
  S3.setLazy(true); for (let f = 0; f < 8; f++) S3.getFig('p', O6, 'talk', f, 2, 0); S3.setLazy(false);
  await tick(); const mine = () => jobs.filter((j) => j.m.id.includes('chukonu'));
  assert.equal(mine().length, 1, 'niet meer dan één tegelijk'); assert.equal(mine()[0].w, workers[0]);
  assert.ok(!S3.busy(), 'telt niet mee als laden');
  await new Promise((ok) => { setTimeout(ok, 40); }); finish(jobs.shift()); await tick();
  assert.equal(mine().length, 0, 'eerst rusten'); await new Promise((ok) => { setTimeout(ok, 90); });
  assert.equal(mine().length, 1, 'dan het volgende');
  while (S3.stats().queued || jobs.length) { while (jobs.length) finish(jobs.shift()); await tick(); }
});
