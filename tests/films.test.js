// Grote filmpjes in stukken (public/js/films.js, functions/film/[[path]].js): de stukken zijn compleet en klein genoeg voor
// Cloudflare Pages, en de server maakt er weer precies hetzelfde filmpje van, ook als de browser een deel vraagt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { FILMS, FILM_PART, filmParts, filmHtml, chapterBtn } from '../public/js/films.js';
import { onRequest, parseRange } from '../functions/film/[[path]].js';

const dir = (n) => new URL(`../public/media/${n}/`, import.meta.url);
const whole = (n) => Buffer.concat(readdirSync(dir(n)).sort().map((f) => readFileSync(new URL(f, dir(n)))));
let loads = 0;
const env = { ASSETS: { fetch: async (u) => {
  loads++; const f = new URL(`../public${new URL(u).pathname}`, import.meta.url);
  return existsSync(f) ? new Response(readFileSync(f)) : new Response(null, { status: 404 });
} } };
const ask = (path, headers = {}, method = 'GET') => onRequest({ request: new Request(`https://spel.test/film/${path}`, { headers, method }), env, params: { path: path.split('/') } });

test('filmpjes: elk stuk is er, klein genoeg voor Cloudflare, en samen precies zo groot als vermeld', () => {
  for (const [name, f] of Object.entries(FILMS)) {
    const files = readdirSync(dir(name)).sort();
    assert.deepEqual(files, Array.from({ length: Math.ceil(f.size / FILM_PART) }, (_, i) => `${String(i).padStart(3, '0')}.bin`));
    files.forEach((q, i) => assert.equal(readFileSync(new URL(q, dir(name))).length, Math.min(FILM_PART, f.size - i * FILM_PART)));
    const all = whole(name);
    assert.equal(all.length, f.size);
    assert.equal(all.toString('latin1', 4, 8), 'ftyp', 'een mp4');
    assert.ok(all.indexOf('moov') < all.indexOf('mdat'), 'begint te spelen voor alles binnen is (faststart)');
    assert.ok(existsSync(new URL(`../public/media/${name}.jpg`, import.meta.url)), 'stilstaand beeld');
    assert.equal(f.chapters[0][0], 0);
    for (let i = 1; i < f.chapters.length; i++) assert.ok(f.chapters[i][0] > f.chapters[i - 1][0] && f.chapters[i][0] < f.dur, f.chapters[i][1]);
    const h = filmHtml(name);
    assert.ok(h.includes(`/film/${name}.mp4`)); assert.ok(h.includes(`data-film="${name}"`));
    assert.equal(h.match(/data-film-ch=/g).length, f.chapters.length);
    // de andere taal: een knop ernaartoe, en dezelfde hoofdstukken in dezelfde volgorde (de knoppen gaan naar het zoveelste hoofdstuk)
    if (f.other) {
      const o = FILMS[f.other]; assert.equal(o.other, name); assert.notEqual(o.lang, f.lang);
      assert.equal(o.chapters.length, f.chapters.length); assert.ok(h.includes(`data-film-lang="${f.other}"`));
    }
    // de knoppen in de hulp naar één hoofdstuk bestaan echt (anders valt zo'n knop stil weg)
    for (const t of [...readFileSync(new URL('../public/js/ui.js', import.meta.url), 'utf8').matchAll(new RegExp(`chapterBtn\\('${name}', '([^']+)'\\)`, 'g'))]) assert.ok(chapterBtn(name, t[1]), t[1]);
  }
});

test('filmpjes: Range lezen', () => {
  assert.deepEqual(parseRange('bytes=0-1', 100), [0, 1]);
  assert.deepEqual(parseRange('bytes=10-', 100), [10, 99]);
  assert.deepEqual(parseRange('bytes=10-500', 100), [10, 99]);
  assert.deepEqual(parseRange('bytes=-20', 100), [80, 99]);
  assert.equal(parseRange('bytes=100-', 100), false);
  assert.equal(parseRange(null, 100), null);
  assert.equal(parseRange('bytes=0-1,5-6', 100), null); // meer delen tegelijk: dan gewoon alles
  const f = { size: FILM_PART * 2 + 10 };
  assert.deepEqual(filmParts(f, FILM_PART - 1, FILM_PART), [{ n: 0, from: FILM_PART - 1, to: FILM_PART, whole: false }, { n: 1, from: 0, to: 1, whole: false }]);
  assert.deepEqual(filmParts(f, 0, f.size - 1).map((p) => p.whole), [true, true, true]);
});

test('filmpjes: de server geeft het hele filmpje of precies het gevraagde deel', async () => {
  const [name, f] = Object.entries(FILMS)[0]; const all = whole(name);
  const r = await ask(`${name}.mp4`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'video/mp4');
  assert.equal(r.headers.get('accept-ranges'), 'bytes');
  const sum = (b) => createHash('sha1').update(b).digest('hex');
  assert.equal(sum(Buffer.from(await r.arrayBuffer())), sum(all));
  for (const [a, b] of [[0, 1], [FILM_PART - 5, FILM_PART + 5], [FILM_PART, FILM_PART * 2 - 1], [f.size - 3, f.size - 1]]) {
    const q = await ask(`${name}.mp4`, { range: `bytes=${a}-${b}` });
    assert.equal(q.status, 206);
    assert.equal(q.headers.get('content-range'), `bytes ${a}-${b}/${f.size}`);
    assert.ok(Buffer.from(await q.arrayBuffer()).equals(all.subarray(a, b + 1)), `${a}-${b}`);
  }
  loads = 0; await (await ask(`${name}.mp4`, { range: 'bytes=0-1' })).arrayBuffer();
  assert.equal(loads, 1, 'enkel het nodige stuk');
  assert.equal((await ask(`${name}.mp4`, { range: `bytes=${f.size}-` })).status, 416);
  assert.equal((await ask(`${name}.mp4`, {}, 'HEAD')).status, 200);
  assert.equal((await ask('bestaat-niet.mp4')).status, 404);
  assert.equal((await ask('constructor.mp4')).status, 404);
});
