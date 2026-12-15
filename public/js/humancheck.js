// 'Speel je nog?' — menscontrole in de browser (de regels staan in functions/lib/human.js).
// Een sessie geldt 30 minuten na een bevestiging. Wie bezig is (echte klik, toets of scroll: isTrusted), verlengt stil
// vóór het einde. Anders antwoordt de server 428 en toont dit venster 'Speel je nog?'; alle verzoeken wachten (api.js)
// en gaan verder zodra je bevestigt. Met Cloudflare Turnstile (de server geeft dan een publieke sleutel `site`) hoort bij
// elke bevestiging een Turnstile-bewijs: dat script laden we enkel als het nodig is.
import { post, onHuman } from './api.js';
import { icon } from './icons.js';

const TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const RENEW_MS = 6 * 60000; // stil verlengen vanaf zoveel voor het einde (HUMAN.renewMs op de server)
const BUSY_MS = 3 * 60000; // 'bezig' = een echte klik/toets/scroll in de laatste 3 minuten

const H = { on: false, until: 0, site: null, busy: null, open: null, active: () => 0 };
let tsLoad = null;

function loadTurnstile() {
  if (!tsLoad) {
    tsLoad = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = TS_SRC;
      sc.async = true;
      sc.onload = () => (window.turnstile ? res(window.turnstile) : rej(new Error('De controle kon niet laden.')));
      sc.onerror = () => { tsLoad = null; sc.remove(); rej(new Error('De controle kon niet laden. Controleer je verbinding.')); };
      document.head.appendChild(sc);
    });
  }
  return tsLoad;
}

// één Turnstile-bewijs. el = waar Turnstile een vakje mag tonen (enkel als het een klik vraagt). silent: vraagt
// Turnstile een klik, dan geven we het op (het venster vraagt het later wel).
async function tsToken(site, el, silent) {
  const ts = await loadTurnstile();
  return new Promise((res, rej) => {
    let id = null;
    const end = (fn, v) => { try { if (id != null) ts.remove(id); } catch { /* al weg */ } fn(v); };
    id = ts.render(el, {
      sitekey: site,
      action: 'human',
      appearance: 'interaction-only',
      language: 'nl',
      theme: 'light',
      callback: (t) => end(res, t),
      'error-callback': () => { end(rej, new Error('De controle lukte niet. Probeer het opnieuw.')); return true; },
      'timeout-callback': () => end(rej, new Error('De controle duurde te lang. Probeer het opnieuw.')),
      'expired-callback': () => end(rej, new Error('De controle verliep. Probeer het opnieuw.')),
      'before-interactive-callback': () => { if (silent) end(rej, new Error('klik nodig')); },
    });
  });
}

function silentBox() {
  let el = document.getElementById('humanSilent');
  if (!el) {
    el = document.createElement('div');
    el.id = 'humanSilent';
    document.body.appendChild(el);
  }
  return el;
}

// bevestigen bij de server (met een Turnstile-bewijs als dat ingesteld is); de server geeft een nieuwe sessiesleutel
function confirmHuman(el, silent) {
  if (!H.busy) {
    H.busy = (async () => {
      const token = H.site ? await tsToken(H.site, el, silent) : null;
      const r = await post('/human', token ? { token } : {});
      H.until = r.until || Date.now() + 30 * 60000;
    })().finally(() => { H.busy = null; });
  }
  return H.busy;
}

function close() {
  const o = document.getElementById('humanAsk');
  if (o) o.remove();
  H.open = null;
}

// het venster; geeft een belofte die klaar is zodra er bevestigd is
function ask(info = {}) {
  if (H.open) return H.open;
  if (info.site !== undefined) H.site = info.site || null;
  H.open = new Promise((resolve) => {
    const fresh = !!info.fresh;
    const o = document.createElement('div');
    o.id = 'humanAsk';
    o.className = 'modal human-ask';
    o.innerHTML = `<div class="modal-card human-card" role="dialog" aria-modal="true" aria-labelledby="humanTitle">
        <h2 id="humanTitle">${icon('hourglass')} ${fresh ? 'Even bevestigen' : 'Speel je nog?'}</h2>
        <p>${fresh
    ? 'Bevestig even dat je zelf speelt. Dat vragen we af en toe, zodat niemand het spel met een script of bot speelt.'
    : 'Je was een half uur niet bezig in het spel. Bevestig dat je zelf nog speelt, dan ga je verder waar je was.'}</p>
        <div class="human-ts" id="humanTs"></div>
        <p class="req human-err" hidden></p>
        <button class="btn primary big" type="button" data-h="yes">${icon('check')} Ja, ik speel nog</button>
        <button class="btn ghost small" type="button" data-h="out">Afmelden</button>
      </div>`;
    document.body.appendChild(o);
    const yes = o.querySelector('[data-h="yes"]');
    const err = o.querySelector('.human-err');
    const go = async () => {
      yes.disabled = true;
      err.hidden = true;
      const label = yes.innerHTML;
      yes.textContent = 'Even controleren…';
      try {
        await confirmHuman(o.querySelector('#humanTs'), false);
        close();
        resolve();
      } catch (e) {
        err.textContent = e.message || 'Dat lukte niet. Probeer het opnieuw.';
        err.hidden = false;
        yes.innerHTML = label;
        yes.disabled = false;
      }
    };
    // enkel een echte klik of toets telt (een script in de pagina kan geen 'isTrusted'-klik maken)
    yes.addEventListener('click', (e) => { if (e.isTrusted) go(); });
    o.querySelector('[data-h="out"]').addEventListener('click', async (e) => {
      if (!e.isTrusted) return;
      try { await post('/logout'); } catch { /* toch opnieuw laden */ }
      location.reload();
    });
    yes.focus();
    // net aangemeld met Turnstile: meteen controleren (meestal zonder klik)
    if (fresh && H.site) go();
  });
  return H.open;
}

// de stand uit /state: { until, site } (null = menscontrole staat uit)
export function setHuman(h) {
  H.on = !!h;
  if (h) { H.until = Number(h.until) || 0; H.site = h.site || null; }
}

// active() = tijdstip van de laatste echte klik/toets/scroll (main.js)
export function initHuman({ active }) {
  H.active = active;
  onHuman(ask);
  setInterval(() => {
    if (!H.on || H.busy || H.open || document.hidden) return;
    const left = H.until - Date.now();
    if (left <= 0 || left > RENEW_MS) return;
    if (Date.now() - H.active() > BUSY_MS) return; // niet bezig: dan vraagt het venster het straks
    confirmHuman(silentBox(), true).catch(() => { /* lukte stil niet: het venster vraagt het als de tijd om is */ });
  }, 30000);
}
