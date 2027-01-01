// Maakt bij de publicatie de 3D-beelden van gebouwen, muren, poorten en bomen vooraf (gevraagd 1/1: een nieuw toestel was tot 35 s aan het rekenen,
// een gsm langer, en werd er warm van). Statische bestanden zijn bij Cloudflare gratis en onbeperkt. Het spel haalt ze op in fromBaked (sprite3d.js);
// wat er niet bij staat (mannetjes, gedraaide gebouwen, scherpe versies), maakt het toestel zelf zoals altijd.
//
//   node scripts/sprites.mjs <map> [https://de-site]
//
// Schrijft <map>/<afdruk>/index.json en n.bin, en zet <afdruk> op de laatste regel van de uitvoer. De afdruk volgt uit de code die tekent: veranderde
// die niet sinds de vorige publicatie, dan halen we de beelden gewoon van de site (enkele seconden); anders rekenen alle kernen ze opnieuw uit (±1-2 min).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync, constants } from 'node:zlib';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const SCALE = 2; // de gewone versie (SCALE in sprite3d.js op een gsm en een gewoon scherm)
const JS = new URL('../public/js/', import.meta.url);

// ---------- welke beelden ----------
export async function jobs() {
  const S3 = await import(new URL('sprite3d.js', JS)); const { HAS_3D, GATE_STATES } = await import(new URL('models3d.js', JS)); const { TREE_MODELS } = await import(new URL('propmodels.js', JS));
  const { wallPieces } = await import(new URL('wallring.js', JS)); const { BUILDINGS, CIVS } = await import(new URL('../shared/rules.js', JS)); const { tileIndex } = await import(new URL('../shared/territory.js', JS));
  const out = new Map(); const civs = Object.keys(CIVS);
  for (const civ of civs) {
    for (const type of HAS_3D) {
      const B = BUILDINGS[type]; if (!B || B.gift || type === 'wall') continue;
      const variants = type === 'house' ? 3 : type === 'harbor' ? 4 : 1; // (huizen in drie soorten, een haven per kant waar het water ligt)
      for (let level = 1; level <= B.maxLevel; level++) for (let variant = 0; variant < variants; variant++) { const job = { type, level, civ, variant, rot: 0, own: true }; out.set(S3.buildKey(job), job); }
    }
    // een muurring rond de stad in elk tijdperk, met een poort in het midden van elke kant
    for (let k = 1; k <= 4; k++) {
      const a = -k; const b = 11 + k; const walls = []; const gates = []; const gate = (q) => q === 5 || q === 6;
      for (let i = a; i <= b; i++) for (const j of [a, b]) (gate(i) ? gates : walls).push(tileIndex(i, j));
      for (let j = a + 1; j < b; j++) for (const i of [a, b]) (gate(j) ? gates : walls).push(tileIndex(i, j));
      for (const p of wallPieces(walls, gates)) for (let level = 1; level <= 5; level++) { const wall = { level, m: p.m, o: p.o, t: p.t || 0, v: p.v || 0, civ, front: false }; out.set(S3.wallKey(wall), { wall }); }
    }
    for (let level = 1; level <= 5; level++) for (const ax of ['x', 'y']) for (let st = 0; st <= GATE_STATES; st++) { const g = { level, ax, st, civ }; out.set(S3.gateKey(g), { gate: g }); }
  }
  for (let v = 0; v < TREE_MODELS; v++) for (const kind of ['tree', 'sway']) out.set(S3.propKey(kind, v), { prop: { kind, v } });
  for (const [kind, n] of [['rock', 12], ['bush', 4], ['gold', 4], ['berry', 4], ['hut', 3]]) for (let v = 0; v < n; v++) out.set(S3.propKey(kind, v), { prop: { kind, v } });
  return [...out];
}

// ---------- PNG (rgba, 8 bits) ----------
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => { const o = Buffer.alloc(12 + data.length); o.writeUInt32BE(data.length, 0); o.write(type, 4, 'latin1'); data.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + data.length)), 8 + data.length); return o; };
export function png(px, w, h) {
  // doorzichtige pixels zonder kleur: kleiner, en je ziet er niets van
  const s = w * 4; const raw = Buffer.alloc((s + 1) * h); const src = Buffer.from(px.buffer, px.byteOffset, px.byteLength);
  const row = Buffer.alloc(s); const prev = Buffer.alloc(s); const tries = [0, 1, 2, 3, 4].map(() => Buffer.alloc(s));
  for (let y = 0; y < h; y++) {
    src.copy(row, 0, y * s, y * s + s); for (let x = 3; x < s; x += 4) if (!row[x]) row[x - 1] = row[x - 2] = row[x - 3] = 0;
    let best = 0; let bs = Infinity;
    for (let f = 0; f < 5; f++) {
      const t = tries[f]; let sum = 0;
      for (let x = 0; x < s; x++) {
        const a = x > 3 ? row[x - 4] : 0; const b = prev[x]; const c = x > 3 ? prev[x - 4] : 0; let p = 0;
        if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1; else if (f === 4) { const q = a + b - c; const pa = Math.abs(q - a); const pb = Math.abs(q - b); const pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        const v = (row[x] - p) & 255; t[x] = v; sum += v < 128 ? v : 256 - v;
      }
      if (sum < bs) { bs = sum; best = f; }
    }
    raw[y * (s + 1)] = best; tries[best].copy(raw, y * (s + 1) + 1); row.copy(prev);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9, strategy: constants.Z_FILTERED })), chunk('IEND', Buffer.alloc(0))]);
}

// één beeld als bestand (zie unpackBaked in sprite3d.js): een gebouw en wat er voor zijn figuren staat, zitten onder elkaar in één beeld
export async function bake(job) {
  const { renderJob } = await import(new URL('renderjob.js', JS));
  const { r, meta } = renderJob({ ...job, scale: SCALE, low: false }); const F = r.front;
  let { data, w, h } = r;
  if (F) {
    w = Math.max(r.w, F.w); h = r.h + F.h; data = new Uint8Array(w * h * 4);
    const put = (s, y0) => { for (let y = 0; y < s.h; y++) data.set(s.data.subarray(y * s.w * 4, (y + 1) * s.w * 4), (y + y0) * w * 4); };
    put(r, 0); put(F, r.h);
  }
  const text = Buffer.from(JSON.stringify(meta)); const n = Buffer.alloc(4); n.writeUInt32LE(text.length, 0);
  return Buffer.concat([n, text, png(data, w, h)]);
}

// De afdruk: de code die tekent (zonder commentaar, via esbuild) en de lijst met sleutels.
async function print(list) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [fileURLToPath(new URL('renderjob.js', JS))], bundle: true, minify: true, format: 'esm', write: false });
  return createHash('sha256').update(r.outputFiles[0].contents).update(list.map(([k]) => k).join('\n')).update('1').digest('hex').slice(0, 12); // ('1': verhoog als bake of png verandert)
}

// de beelden van de vorige publicatie, als die dezelfde afdruk heeft
async function download(site, id, list, dir) {
  const one = async (f) => { const r = await fetch(`${site}/sprites/${id}/${f}`); if (!r.ok || /text\/html/.test(r.headers.get('content-type') || '')) throw new Error(`${f}: staat niet op de site`); return Buffer.from(await r.arrayBuffer()); };
  const get = (f) => one(f).catch(() => new Promise((ok) => { setTimeout(ok, 500); }).then(() => one(f))); // (één keer opnieuw)
  const have = JSON.parse(await get('index.json')); if (JSON.stringify(have) !== JSON.stringify(list.map(([k]) => k))) throw new Error('andere lijst');
  let i = 0; await Promise.all(Array.from({ length: 24 }, async () => { while (i < list.length) { const n = i++; const b = await get(`${n}.bin`); if (b.length < 40 || b.readUInt32LE(0) > b.length) throw new Error(`${n}.bin is stuk`); writeFileSync(`${dir}/${n}.bin`, b); } }));
}

async function main() {
  const [out, site] = process.argv.slice(2); const t0 = Date.now(); const list = await jobs(); const id = await print(list); const dir = `${out}/${id}`;
  mkdirSync(dir, { recursive: true });
  let how = 'van de site gehaald';
  try { if (!site) throw new Error('geen site'); await download(site, id, list, dir); } catch (e) {
    how = `gemaakt (${e.message})`; let next = 0;
    await Promise.all(Array.from({ length: Math.max(1, availableParallelism()) }, () => new Promise((ok, no) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { bake: dir } });
      const give = () => { if (next < list.length) { const n = next++; w.postMessage([n, list[n][1]]); } else { w.terminate(); ok(); } };
      w.on('message', give); w.on('error', no); give();
    })));
  }
  writeFileSync(`${dir}/index.json`, JSON.stringify(list.map(([k]) => k)));
  console.log(`${list.length} beelden ${how} in ${Math.round((Date.now() - t0) / 1000)} s`); console.log(id);
}
if (!isMainThread && workerData && workerData.bake) parentPort.on('message', async ([n, job]) => { writeFileSync(`${workerData.bake}/${n}.bin`, await bake(job)); parentPort.postMessage(n); });
else if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await main();
