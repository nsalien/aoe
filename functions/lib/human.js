// Menscontrole tegen scripts en bots die met de sessie van een speler het spel uitlezen of spelen.
//
// 1. Strikt (guard.strict): elk verzoek moet uit een gewone browser komen (user-agent en sec-fetch-mode, geen gestuurde
//    browser, zie oddClient in stats.js). Anders 403, en het verzoek komt in het logboek van de beheerder (odd_*).
// 2. Mens (guard.human): een sessie is HUMAN.ms (een uur; tot 1/1 30 min) geldig na een bevestiging. Daarna krijgt elk spelverzoek 428
//    { human: true } en vraagt de browser 'Speel je nog?' (main.js). Wie bezig is (echte klik/toets in de browser),
//    verlengt vanzelf vóór het einde. Een bevestiging (POST /human) geeft altijd een nieuwe sessiesleutel: een sleutel die
//    iemand uit zijn browser kopieerde (voor een script), vervalt zo binnen het uur.
//    Met Cloudflare Turnstile (env TURNSTILE_SITEKEY + TURNSTILE_SECRET, als geheim in het Pages-project) moet elke
//    bevestiging een geldig Turnstile-bewijs hebben: dat kan enkel een echte browser maken, geen script. Zonder die
//    sleutels volstaat een klik (zwakker: een script dat zich als browser voordoet, kan dat nabootsen).
// Standaard aan op https (het echte spel), uit lokaal en in de tests (http); het beheer kan beide uitzetten (world.guard).

export const HUMAN = {
  // Zo lang geldt een bevestiging. Gemeten in de wereld van 26/12: bij 30 minuten stond het venster 18 minuten per speler per dag open.
  ms: 60 * 60000,
  renewMs: 35 * 60000, // de browser verlengt stil vanaf zoveel voor het einde, als je bezig bent (zo komt de vraag pas als je echt 35 min tot een uur weg was)
  oldMs: 30000, // de vorige sessiesleutel blijft nog zo lang geldig (verzoeken die al onderweg waren)
};

export function guardOf(world, url) {
  let g = null;
  if (world && world.guard) { try { g = JSON.parse(world.guard); } catch { g = null; } }
  const def = url.protocol === 'https:';
  const pick = (k) => (g && typeof g === 'object' && k in g ? !!g[k] : def);
  return { strict: pick('strict'), human: pick('human') };
}

// de publieke sleutel van Turnstile, enkel als ook het geheim er is (anders geen Turnstile)
export const turnstileSite = (env) => (env && env.TURNSTILE_SITEKEY && env.TURNSTILE_SECRET ? String(env.TURNSTILE_SITEKEY) : null);

// een Turnstile-bewijs nakijken bij Cloudflare (eenmalig bruikbaar, 5 min geldig, gemaakt op deze site)
export async function verifyTurnstile(env, token, request, url) {
  if (typeof token !== 'string' || !token || token.length > 4096) return false;
  const form = new FormData();
  form.append('secret', String(env.TURNSTILE_SECRET));
  form.append('response', token);
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) form.append('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const j = await r.json();
    // de testsleutels van Cloudflare (lokaal testen) geven altijd example.com: enkel dan geen controle van de site
    const test = !!(j && j.metadata && j.metadata.result_with_testing_key);
    return !!(j && j.success === true && (j.hostname === url.hostname || test) && (!j.action || j.action === 'human' || test));
  } catch {
    return false;
  }
}

// geldt de bevestiging van deze sessie nog?
export const humanOk = (player, now) => now - (player._human || 0) <= HUMAN.ms;

// het antwoord als de sessie opnieuw bevestigd moet worden
export const humanAsk = (player, env) => ({
  error: 'Speel je nog? Bevestig even dat je zelf speelt.',
  human: true,
  fresh: !player._human,
  site: turnstileSite(env),
});

// 'Speel je nog?' niet beantwoord: tellen voor het beheer (hooguit één keer per minuut, meestal geen query)
export async function noteHumanMiss(db, player, now) {
  if ((player.hc_at || 0) >= now - 60000) return;
  await db.prepare('UPDATE players SET hc_n = hc_n + 1, hc_at = ? WHERE id = ?').bind(now, player.id).run();
}
