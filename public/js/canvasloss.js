// Verloren tekeningen opnieuw maken.
//
// Het spel bewaart veel tekenwerk in verborgen canvassen en hergebruikt dat elk beeld: de grond van de stad (met de
// aankleding), texturen, muurstukken, getekende gebouwen, bomen en figuren, wolken en de wereldkaart. Chrome zet zulke
// canvassen meestal op de GPU. Staat het spel lang op de achtergrond (vooral de app op een gsm), dan kan het systeem het
// GPU-geheugen vrijmaken of het GPU-proces herstarten: alle canvassen die daar stonden, zijn daarna leeg (doorzichtig),
// zonder fout of melding. Zo werd de grond van de stad na enkele uren zwart: enkel wat opnieuw getekend werd (straten,
// plein, gebouwen, bomen) stond er nog.
//
// Herkennen: telkens één pixel van een canvas dat vol hoort te zijn naar een klein canvas in het gewone geheugen kopiëren
// en kijken of hij nog gekleurd is. Dat gebeurt voor een eigen proefcanvas en voor de echte stukken die een weergave
// opgeeft (`addProbe`, bv. de grond van de stad), en ook bij de gebeurtenis 'contextrestored' (Chrome 99+). Nagekeken als
// je terugkomt naar het spel (meteen en nog een paar keer: de GPU komt soms pas even later terug), na 'pageshow' en
// verder om de 30 s. Is er iets leeg, dan gooit elke module zijn bewaarde tekeningen weg (`onLost`) en wordt alles
// opnieuw gemaakt. `lostCount()` telt hoe vaak dat gebeurde (console: `__app` of de tests).

const resets = new Set();
const probes = new Set();
let count = 0;
let lastAt = -1e9;
let again = 0;
const MIN_GAP = 5000; // hooguit om de 5 s alles opnieuw (komt de GPU niet meteen terug, dan niet blijven herbeginnen)

// fn() gooit de bewaarde tekeningen van een module weg (ze worden bij het volgende gebruik opnieuw gemaakt)
export function onLost(fn) { resets.add(fn); return () => resets.delete(fn); }
// fn() geeft true als een bewaard stuk dat vol hoort te zijn, nu leeg is
export function addProbe(fn) { probes.add(fn); return () => probes.delete(fn); }
export const lostCount = () => count;

const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
let pc = null;
// Is de pixel (x, y) van een canvas of ImageBitmap leeg (doorzichtig)? Enkel gebruiken voor een plek die vol hoort te zijn.
export function blank(img, x, y) {
  if (!hasDom || !img) return false;
  if (!(img.width > 0) || !(img.height > 0)) return true; // niet meer bruikbaar (bv. een gesloten ImageBitmap)
  try {
    if (!pc) {
      const c = document.createElement('canvas');
      c.width = 1; c.height = 1;
      pc = c.getContext('2d', { willReadFrequently: true }); // in het gewone geheugen: raakt zelf nooit leeg
    }
    const px = Math.max(0, Math.min(img.width - 1, Math.floor(x)));
    const py = Math.max(0, Math.min(img.height - 1, Math.floor(y)));
    pc.clearRect(0, 0, 1, 1);
    pc.drawImage(img, px, py, 1, 1, 0, 0, 1, 1);
    return pc.getImageData(0, 0, 1, 1).data[3] < 200;
  } catch {
    return true; // het beeld is niet meer bruikbaar
  }
}

// Tekenstand terug naar het begin (geen save/restore-stapel, clip, doorzichtigheid of vervorming meer). Voor een weergave
// waarvan het vorige beeld halverwege op een fout liep (bv. een afbeelding die onbruikbaar werd).
export function resetCtx(ctx) {
  if (ctx.reset) { ctx.reset(); return; }
  ctx.canvas.width = ctx.canvas.width; // oudere browsers: zelfde effect
}

// proefcanvas: groot genoeg om op de GPU te staan (kleine canvassen houdt Chrome in het gewone geheugen), helemaal vol
let sentinel = null;
const SN = 320;
function makeSentinel() {
  const c = document.createElement('canvas');
  c.width = SN; c.height = SN;
  const g = c.getContext('2d');
  if (!g) return;
  g.fillStyle = '#6a8f3c';
  g.fillRect(0, 0, SN, SN);
  c.addEventListener('contextrestored', () => { if (c === sentinel) lost('contextrestored'); });
  sentinel = c;
}

// alles nakijken; true als er iets leeg was
export function check() {
  if (!hasDom || document.hidden) return false;
  if (!sentinel) makeSentinel();
  let why = '';
  if (sentinel) {
    const g = sentinel.getContext('2d');
    if ((g && g.isContextLost && g.isContextLost()) || blank(sentinel, SN / 2, SN / 2)) why = 'proefcanvas';
  }
  if (!why) {
    for (const p of probes) {
      let bad = false;
      try { bad = p(); } catch { bad = false; }
      if (bad) { why = 'bewaard stuk'; break; }
    }
  }
  if (why) lost(why);
  return !!why;
}

function lost(why) {
  const now = performance.now();
  if (now - lastAt < MIN_GAP) { clearTimeout(again); again = setTimeout(check, MIN_GAP - (now - lastAt) + 50); return; }
  lastAt = now;
  count++;
  console.info(`Getekende stukken waren leeg (${why}): alles wordt opnieuw gemaakt.`);
  makeSentinel();
  for (const fn of resets) {
    try { fn(); } catch (e) { console.warn('opnieuw maken mislukt', e); }
  }
}

if (hasDom) {
  const soon = (delays) => { for (const d of delays) setTimeout(check, d); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { check(); soon([700, 2000, 5000]); } });
  addEventListener('pageshow', (e) => { if (e.persisted) soon([0, 1000, 4000]); });
  setInterval(check, 30000);
}
