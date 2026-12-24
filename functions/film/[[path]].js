// Grote filmpjes. Cloudflare Pages neemt hooguit 25 MiB per bestand, dus een filmpje staat in stukken in public/media/<naam>/
// (000.bin, 001.bin, …). Dit adres (/film/<naam>.mp4) maakt er weer één geheel van, met Range (vooruit- en terugspoelen; Safari
// speelt zonder Range niets af). Enkel wat gevraagd wordt, gaat over de lijn; de stukken stromen door zonder rekentijd.
import { FILMS, filmParts } from '../../public/js/films.js';

// 'bytes=100-', 'bytes=100-200' of 'bytes=-500' -> [begin, einde]; null = geen (geldige) Range, false = buiten het bestand
export function parseRange(h, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((h || '').trim());
  if (!m || (!m[1] && !m[2])) return null;
  const a = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  let b = m[1] && m[2] ? Number(m[2]) : size - 1;
  b = Math.min(b, size - 1);
  return a > b || a >= size ? false : [a, b];
}

async function send(parts, load, writable) {
  try {
    for (const p of parts) {
      const r = await load(p.n);
      if (!r.ok || !r.body) throw new Error(`filmstuk ${p.n}: ${r.status}`);
      if (p.whole) { await r.body.pipeTo(writable, { preventClose: true }); continue; }
      const buf = await r.arrayBuffer(); // enkel het eerste en het laatste stuk van een gevraagd deel
      const w = writable.getWriter(); await w.write(new Uint8Array(buf, p.from, p.to - p.from)); w.releaseLock();
    }
    await writable.close();
  } catch (e) { await writable.abort(e).catch(() => {}); } // de kijker spoelde door of sloot het filmpje
}

export async function onRequest({ request, env, params }) {
  const name = [].concat(params.path || []).join('/').replace(/\.mp4$/, '');
  const film = Object.hasOwn(FILMS, name) ? FILMS[name] : null;
  if (!film) return new Response('Dit filmpje bestaat niet.', { status: 404 });
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
  const headers = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=604800', etag: `"${name}-${film.size}"`, 'x-content-type-options': 'nosniff' };
  const range = parseRange(request.headers.get('range'), film.size);
  if (range === false) return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${film.size}` } });
  const [a, b] = range || [0, film.size - 1];
  if (range) headers['content-range'] = `bytes ${a}-${b}/${film.size}`;
  headers['content-length'] = String(b - a + 1);
  const status = range ? 206 : 200;
  if (request.method === 'HEAD') return new Response(null, { status, headers });
  const { readable, writable } = typeof FixedLengthStream === 'function' ? new FixedLengthStream(b - a + 1) : new TransformStream();
  const load = (n) => env.ASSETS.fetch(new URL(`/media/${name}/${String(n).padStart(3, '0')}.bin`, request.url));
  send(filmParts(film, a, b), load, writable); // stroomt door zolang de kijker leest
  return new Response(readable, { status, headers });
}
