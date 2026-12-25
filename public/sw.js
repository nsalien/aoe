// Service worker: toont de meldingen op je gsm (ook als het spel dicht is) en opent het spel als je erop tikt.
// Bewust zonder cache: het spel moet altijd de nieuwste versie laden.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// {left} = resterende tijd (bv. 1:52) en {clock} = klokuur van aankomst, met de klok en tijdzone van deze gsm
function fill(text, at) {
  if (!text || !at) return text || '';
  const s = Math.max(0, Math.round((at - Date.now()) / 1000));
  // korter dan een uur: 1:52; langer (een aanval kan uren onderweg zijn): 2u 05m
  const left = s >= 3600 ? `${Math.floor(s / 3600)}u ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const clock = new Date(at).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return text.replace('{left}', left).replace('{clock}', clock);
}

// staat het spel open en in beeld? (dan zie je een afgewerkt bouwwerk of een chatbericht al in het spel: geen melding)
async function gameVisible() {
  const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return wins.some((w) => w.visibilityState === 'visible' && new URL(w.url).origin === self.location.origin);
}

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(showPush(d));
});

// een bouwwerk of een chatbericht zie je ook in het spel: dat blijft niet staan en trilt maar kort
const LIGHT = ['build', 'chat', 'relic'];

async function showPush(d) {
  const light = d.light || LIGHT.includes(d.kind);
  if (light && await gameVisible()) {
    // een aanvaller trok zich terug terwijl je speelt: zijn oude melding 'Aanval op …!' mag weg
    if (d.light && d.tag) for (const n of await self.registration.getNotifications({ tag: d.tag })) n.close();
    return;
  }
  return self.registration.showNotification(fill(d.title, d.at) || 'Rijken van de Vallei', {
    body: fill(d.body, d.at),
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    tag: d.tag || 'rijken',
    renotify: !d.quiet, // een bijwerking vervangt de melding zonder opnieuw te rinkelen
    silent: !!d.quiet,
    requireInteraction: !light, // een aanval blijft staan tot je ze ziet; een bouwwerk of chatbericht niet
    vibrate: d.quiet ? undefined : d.kind === 'build' ? [180] : light && d.kind !== 'relic' ? [120, 80, 120] : [300, 120, 300, 120, 500],
    timestamp: d.at || Date.now(),
    // een leger komt bijna aan: meteen kiezen (op een iPhone zijn er geen knoppen; daar opent een tik de keuze in het spel)
    actions: d.choose ? [{ action: 'manual', title: d.choose.pref === 'manual' ? 'Openen' : 'Zelf besturen' }, { action: 'auto', title: 'Automatisch' }] : [],
    data: { url: d.url || '/', choose: d.choose || null, at: d.at || 0 },
  });
}

// kiezen vanuit een melding (route /march/choose); mislukt het, dan opent het spel en kies je daar
async function choose(c, mode) {
  try {
    const r = await fetch('/api/march/choose', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: c.id, p: c.p, key: c.key, mode }) });
    return r.ok;
  } catch { return false; }
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const data = e.notification.data || {};
  const url = data.url || '/';
  const pick = data.choose && (e.action === 'manual' || e.action === 'auto') ? e.action : null;
  e.waitUntil((async () => {
    // knop in de melding: de keuze meteen doorgeven. Automatisch: het spel hoeft niet open.
    if (pick && await choose(data.choose, pick) && pick === 'auto') {
      return self.registration.showNotification('Gekozen: automatisch', {
        body: 'Je hoeft niets te doen: de slag wordt bij aankomst uitgerekend.', icon: '/icons/icon-192.png', badge: '/icons/badge-96.png',
        tag: e.notification.tag, silent: true, data: { url },
      });
    }
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin) {
        w.postMessage({ type: 'notify-open', url });
        return w.focus();
      }
    }
    return self.clients.openWindow(url);
  })());
});
