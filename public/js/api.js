// Kleine wrapper rond fetch voor de /api-routes.
// Geeft Cloudflare een foutpagina in plaats van een antwoord van het spel (bv. de server was even overbelast: te veel
// rekentijd of te veel verzoeken op het gratis plan), dan proberen GET-verzoeken en het aanmelden het vanzelf opnieuw.
const BUSY = 'De server is even overbelast. Probeer het over enkele seconden opnieuw.';
const RETRY_MS = [600, 1800];

// De klok van de server: offset = zoveel ms loopt ze voor op die van dit toestel (app.now() in main.js). Elk antwoord met `now` zegt
// iets: de server schreef het na het versturen (sent) en voor de aankomst (got), dus het echte verschil ligt tussen now - got en
// now - sent. We houden de grootste ondergrens (= het snelste antwoord); zo loopt het spel nooit voor op de server en hooguit één
// antwoordtijd achter. Klopt een nieuw antwoord niet met wat we hadden (de klok van het toestel versprong), dan opnieuw beginnen.
// Meet `got` nooit pas bij het verwerken: na het laden van de 3D-beelden was dat tot 2,5 s te laat, en een live slag bewoog dan in schokken.
export const clock = { offset: 0, known: false };
export function syncClock(now, sent, got) {
  if (![now, sent, got].every(Number.isFinite)) return;
  const lo = now - got;
  if (!clock.known || lo > clock.offset || now - sent < clock.offset) { clock.offset = lo; clock.known = true; }
}

async function handle(rp, sent = Date.now()) {
  let r;
  try {
    r = await rp;
  } catch {
    const e = new Error('Geen verbinding met de server.');
    e.status = 0; e.retry = true;
    throw e;
  }
  const got = r.at || Date.now(); // (at: genoteerd in index.html, voor de scripts er waren)
  let j = null;
  try { j = await r.json(); } catch { /* geen JSON: een foutpagina van Cloudflare */ }
  if (!j || typeof j !== 'object') {
    const e = new Error(BUSY);
    e.status = r.status || 503; e.retry = true;
    throw e;
  }
  if (!r.ok) {
    const e = new Error(j.error || `Fout ${r.status}`);
    e.status = r.status;
    if (j.maintenance) e.maintenance = true; // even onderhoud: straks gewoon opnieuw proberen
    if (j.stale) e.stale = true; // /state zonder ?v= (zie hieronder)
    if (r.status === 428 && j.human) { e.human = true; e.info = j; } // 'Speel je nog?' (zie onHuman)
    throw e;
  }
  syncClock(j.now, sent, got);
  return j;
}

const wait = (ms) => new Promise((res) => setTimeout(res, ms));

// /state altijd met ?v=: zo herkent de server een spel dat nog oude code draait (dat krijgt 401 en laadt opnieuw)
const withV = (path) => (/^\/state(\?|$)/.test(path) && !/[?&]v=/.test(path) ? `${path}${path.includes('?') ? '&' : '?'}v=1` : path);

// Menscontrole (functions/lib/human.js): na 30 minuten zonder bevestiging antwoordt de server 428 { human: true }.
// main.js toont dan 'Speel je nog?' (onHuman); alle verzoeken wachten tot dat bevestigd is en gaan dan gewoon verder
// (de server deed met het geweigerde verzoek niets, dus opnieuw sturen is veilig, ook voor een bouwopdracht).
let humanHook = null;
let humanWait = null;
export function onHuman(fn) { humanHook = fn; }
export const humanPending = () => !!humanWait;
export function needHuman(info = {}) {
  if (!humanWait) {
    humanWait = Promise.resolve()
      .then(() => (humanHook ? humanHook(info) : Promise.reject(new Error(info.error || 'Speel je nog?'))))
      .finally(() => { humanWait = null; });
  }
  return humanWait;
}

export async function api(method, path, body) {
  path = withV(path);
  if (path === '/human') return send(method, path, body);
  for (let h = 0; ; h++) {
    if (humanWait) await humanWait.catch(() => {});
    try {
      return await send(method, path, body);
    } catch (e) {
      if (!e.human || h >= 3) throw e;
      await needHuman(e.info);
    }
  }
}

async function send(method, path, body) {
  const opts = { method, credentials: 'same-origin', headers: {} };
  if (path === '/field') opts.keepalive = true; // het laatste bevel komt ook aan als je net het spel sluit
  if (body !== undefined) {
    opts.headers['content-type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  // enkel wat veilig twee keer kan: lezen en aanmelden (een bouwopdracht nooit dubbel)
  const safe = method === 'GET' || path === '/login';
  for (let k = 0; ; k++) {
    try {
      return await handle(fetch('/api' + path, opts));
    } catch (e) {
      if (!safe || !e.retry || k >= RETRY_MS.length) throw e;
      await wait(RETRY_MS[k]);
    }
  }
}

export const get = (p) => api('GET', p);
export const post = (p, b = {}) => api('POST', p, b);

// index.html start /info en /state al terwijl de scripts nog binnenkomen (window.__boot); die antwoorden één keer
// gebruiken (lukte dat niet, dan gewoon opnieuw vragen)
export async function early(name, path) {
  const b = typeof window !== 'undefined' && window.__boot;
  const p = b && b[name];
  if (p) {
    b[name] = null;
    try { return await handle(p, b.at); } catch (e) {
      if (e.human) await needHuman(e.info); // eerst 'Speel je nog?', daarna opnieuw vragen
      else if (!e.retry && !e.stale) throw e;
    }
  }
  return get(path);
}
