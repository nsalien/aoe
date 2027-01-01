// Wat online gaat (dist/): gebundelde code (scripts/bundle.mjs) en vooraf gemaakte 3D-beelden (scripts/sprites.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bundle } from '../scripts/bundle.mjs';
import { jobs, bake, png } from '../scripts/sprites.mjs';
import { unpackBaked, buildKey } from '../public/js/sprite3d.js';
import { renderJob } from '../public/js/renderjob.js';

const read = (...p) => readFileSync(join(...p), 'utf8');

test('de bundel: alles in een map per versie, index.html laadt enkel die, en de werker staat ernaast', async () => {
  const out = mkdtempSync(join(tmpdir(), 'rvdv-')); const ID = '0123456789ab';
  try {
    const r = await bundle(out, ID, { media: false }); const dir = join(out, 'b', r.id);
    assert.match(r.id, /^[0-9a-f]{12}$/); assert.equal(read(out, 'version.txt'), r.id, 'zoals checkBuild het vergelijkt');
    assert.match(read(out, 'js/build.js'), new RegExp(`BUILD = '${r.id}'[\\s\\S]*SPRITES = '${ID}'`));
    const code = readdirSync(dir).filter((f) => f !== 'render-worker.js').map((f) => read(dir, f)).join('\n');
    assert.ok(code.includes(r.id) && code.includes(ID), 'de code kent haar eigen versie en de map met beelden');
    assert.ok(/render-worker\.js/.test(code) && existsSync(join(dir, 'render-worker.js')), 'new Worker(new URL(./render-worker.js, import.meta.url))');
    const html = read(out, 'index.html'); const src = [...html.matchAll(/(?:modulepreload" href|type="module" src)="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(src.length >= 2 && src.length <= 8); for (const s of src) { assert.ok(s.startsWith(`/b/${r.id}/`), s); assert.ok(existsSync(join(out, s)), s); }
    assert.ok(!html.includes('/js/main.js') && html.includes('/css/style.css'));
    // de andere pagina's gebruiken de losse bestanden
    for (const f of ['js/updates.js', 'shared/titles.js', 'sw.js', 'admin.html', 'updates.html', '_headers']) assert.ok(existsSync(join(out, f)), f);
    assert.equal((await bundle(out, ID, { media: false })).id, r.id, 'dezelfde code = dezelfde versie'); assert.notEqual((await bundle(out, '', { media: false })).id, r.id);
  } finally { rmSync(out, { recursive: true }); }
});

test('de publicatie: eerst de beelden, dan de bundel, dan dist/ online; zonder beelden gaat ze gewoon door', () => {
  const d = read(new URL('../scripts/deploy.sh', import.meta.url).pathname); const at = (s) => { const i = d.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('scripts/sprites.mjs "$DIST/sprites"') < at('scripts/bundle.mjs "$DIST" "$SPRITES"') && at('scripts/bundle.mjs "$DIST" "$SPRITES"') < at('pages deploy "$DIST"'));
  assert.match(d, /\|\| OUT=""[\s\S]*=~ \^\[0-9a-f\]\{12\}\$[\s\S]*SPRITES=""; rm -rf/);
  // (een ontbrekend bestand = index.html van Pages: dat mag een browser nooit lang bewaren)
  assert.doesNotMatch(read(new URL('../public/_headers', import.meta.url).pathname), /^\s+Cache-Control:.*immutable/m);
  assert.match(read(new URL('../public/index.html', import.meta.url).pathname), /addEventListener\("error", function \(e\) \{[^\n]*"module"[^\n]*rvs-code-try[^\n]*location\.reload\(\)/, 'code die er niet meer is: de pagina laadt opnieuw');
});

// een PNG weer uitpakken (enkel wat png() maakt)
function pixels(b) {
  const w = b.readUInt32BE(16); const h = b.readUInt32BE(20); const raw = inflateSync(b.subarray(41, 41 + b.readUInt32BE(33))); const s = w * 4; const out = Buffer.alloc(s * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (s + 1)];
    for (let x = 0; x < s; x++) {
      const a = x > 3 ? out[y * s + x - 4] : 0; const u = y ? out[(y - 1) * s + x] : 0; const c = x > 3 && y ? out[(y - 1) * s + x - 4] : 0; const q = a + u - c; const d = [Math.abs(q - a), Math.abs(q - u), Math.abs(q - c)];
      out[y * s + x] = raw[y * (s + 1) + 1 + x] + [0, a, u, (a + u) >> 1, d[0] <= d[1] && d[0] <= d[2] ? a : d[1] <= d[2] ? u : c][f];
    }
  }
  return { w, h, px: out };
}

test('vooraf gemaakte beelden: dezelfde sleutels en dezelfde pixels als wat een toestel zelf zou maken', async () => {
  const list = await jobs(); const keys = new Set(list.map(([k]) => k));
  assert.equal(keys.size, list.length); assert.ok(list.length > 1500 && list.length < 8000, `${list.length} beelden (een site mag 20.000 bestanden hebben)`);
  const house = { type: 'house', level: 3, civ: 'greek', variant: 1, rot: 0, own: true }; assert.ok(keys.has(buildKey(house)));
  for (const job of [house, { type: 'barracks', level: 2, civ: 'turks', variant: 0, rot: 0, own: true }, list.find(([k]) => k.startsWith('wt|'))[1], { prop: { kind: 'sway', v: 3 } }]) {
    const { r, meta } = renderJob({ ...job, scale: 2 }); const b = await bake(job); const u = unpackBaked(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    assert.equal(u.meta, JSON.stringify(meta)); const img = pixels(Buffer.from(await u.png.arrayBuffer()));
    assert.ok(img.w >= r.w && img.h === r.h + (r.front ? r.front.h : 0));
    for (let y = 0; y < r.h; y += 3) for (let x = 0; x < r.w; x++) { const p = (y * r.w + x) * 4; const q = (y * img.w + x) * 4; assert.equal(img.px[q + 3], r.data[p + 3]); if (r.data[p + 3]) assert.ok(img.px[q] === r.data[p] && img.px[q + 1] === r.data[p + 1] && img.px[q + 2] === r.data[p + 2]); }
  }
  const t = pixels(png(new Uint8ClampedArray([1, 2, 3, 255, 9, 9, 9, 0]), 2, 1)); assert.deepEqual([...t.px], [1, 2, 3, 255, 0, 0, 0, 0], 'doorzichtig = zonder kleur');
});
