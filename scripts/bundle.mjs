// Maakt van public/ de map die online gaat (dist/): dezelfde bestanden, maar de code van het spel gebundeld en verkleind (1/1: 78 bestanden van samen
// 1,3 MB → enkele van samen 0,6 MB). Alles staat in een map met de naam van de versie, dus de browser mag ze voorgoed bewaren en hoeft nooit na te
// vragen; een nieuwe versie heeft een andere map. In git en lokaal (npm run dev) werk je gewoon met public/.
//
//   node scripts/bundle.mjs [dist] [afdruk van de 3D-beelden]     → de laatste regel van de uitvoer is het versienummer
//
// De versie = een afdruk van alle bestanden van de browser. Veranderde er enkel iets aan de server, dan blijft ze dezelfde en herlaadt niemand zijn spel.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, rmSync, readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const walk = (d) => readdirSync(d).sort().flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });

export async function bundle(out, sprites = '', { media = true } = {}) {
  const pub = join(ROOT, 'public');
  if (existsSync(out)) for (const n of readdirSync(out)) if (n !== 'sprites') rmSync(join(out, n), { recursive: true });
  cpSync(pub, out, { recursive: true, filter: (f) => media || !/public\/media\//.test(f) }); // (media: false = zonder de filmpjes, voor de test)
  // het versienummer (version.txt en BUILD, zie checkBuild in main.js)
  const h = createHash('sha256').update(sprites);
  for (const f of walk(pub)) if (/\.(js|css|html)$/.test(f)) h.update(relative(pub, f)).update(readFileSync(f));
  const id = h.digest('hex').slice(0, 12);
  writeFileSync(join(out, 'version.txt'), id);
  const bj = join(out, 'js/build.js'); let src = readFileSync(bj, 'utf8');
  for (const [k, v] of [['BUILD', id], ['SPRITES', sprites]]) { const next = src.replace(`export const ${k} = '';`, `export const ${k} = '${v}';`); if (next === src && v) throw new Error(`build.js: ${k} niet gevonden`); src = next; }
  writeFileSync(bj, src);

  const dir = join(out, 'b', id); const opts = { bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'none', metafile: true, logLevel: 'warning' };
  const main = await build({ ...opts, entryPoints: [join(out, 'js/main.js')], outdir: dir, splitting: true, chunkNames: 'c-[hash]' });
  await build({ ...opts, entryPoints: [join(out, 'js/render-worker.js')], outfile: join(dir, 'render-worker.js') }); // (new Worker(new URL('./render-worker.js', import.meta.url)) in sprite3d.js)
  // index.html: in plaats van alle losse modules enkel wat main.js meteen nodig heeft
  const files = Object.entries(main.metafile.outputs); const name = (p) => `/b/${id}/${p.split('/').pop()}`;
  const entry = files.find(([p]) => p.endsWith('/main.js')); const first = [entry[0], ...entry[1].imports.filter((i) => i.kind === 'import-statement').map((i) => i.path)];
  const html = join(out, 'index.html'); let s = readFileSync(html, 'utf8'); const was = s.match(/\n *<link rel="modulepreload"[^>]*>/g) || [];
  if (was.length < 20 || !s.includes('<script type="module" src="/js/main.js"></script>')) throw new Error('index.html ziet er anders uit dan verwacht');
  s = s.replace(was[0], first.map((p) => `\n  <link rel="modulepreload" href="${name(p)}">`).join('')); for (const l of was.slice(1)) s = s.replace(l, '');
  s = s.replace('<script type="module" src="/js/main.js"></script>', `<script type="module" src="${name(entry[0])}"></script>`);
  writeFileSync(html, s);
  return { id, files: files.length + 1, bytes: files.reduce((a, [, o]) => a + o.bytes, 0) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await bundle(process.argv[2] || join(ROOT, 'dist'), process.argv[3] || '');
  console.log(`gebundeld: ${r.files} bestanden, ${Math.round(r.bytes / 1024)} kB`); console.log(r.id);
}
