// Nieuws: elk artikel in public/js/updates.js is volledig en staat in de juiste volgorde.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UPDATES, unreadUpdates, updatesHtml, latestUpdate, visibleUpdates, newsOptions } from '../public/js/updates.js';
import { ICON_NAMES } from '../public/js/icons.js';
import { FILMS } from '../public/js/films.js';
import { BUILD } from '../public/js/build.js';

newsOptions({ xmas: 1 }); // het kerstartikel hoort erbij

test('nieuws: elk artikel is volledig, het nieuwste staat bovenaan', () => {
  assert.ok(UPDATES.length >= 1);
  const ids = UPDATES.map((u) => u.id);
  assert.equal(new Set(ids).size, ids.length, 'unieke nummers');
  for (let i = 1; i < UPDATES.length; i++) {
    assert.ok(UPDATES[i - 1].id > UPDATES[i].id, 'nummers aflopend (nieuwste eerst)');
    assert.ok(Date.parse(UPDATES[i - 1].at) >= Date.parse(UPDATES[i].at), 'datums aflopend');
  }
  for (const u of UPDATES) {
    assert.ok(Number.isInteger(u.id) && u.id > 0, `id van ${u.title}`);
    assert.ok(Number.isFinite(Date.parse(u.at)), `datum van ${u.id}`);
    for (const k of ['title', 'intro', 'tag']) assert.ok(typeof u[k] === 'string' && u[k].trim(), `${k} van ${u.id}`);
    assert.ok(Array.isArray(u.body) && u.body.length, `inhoud van ${u.id}`);
    for (const ic of [u.icon, ...u.body.map((b) => b.icon)].filter(Boolean)) assert.ok(ICON_NAMES.includes(ic), `icoon ${ic} bestaat`);
    for (const b of u.body) {
      assert.ok(b.p || b.ul || b.video || FILMS[b.film], `blok zonder tekst in ${u.id}`); // (filmpjes in stukken: tests/films.test.js)
      // een filmpje (en zijn stilstaand beeld) staat echt op de site
      for (const f of [b.video, b.poster].filter(Boolean)) assert.ok(readFileSync(new URL(`../public${f}`, import.meta.url)).length > 1000, `${f} bestaat`);
    }
  }
  assert.equal(latestUpdate(), UPDATES[0]);
});

test('nieuws: een nieuwe wereld begint met enkel het filmpje, en dat staat voor iedereen op nieuw', () => {
  const pins = UPDATES.filter((u) => u.pin);
  assert.equal(pins.length, 1, 'een vast artikel');
  assert.equal(pins[0].body.filter((b) => b.film || b.video).length, 1, 'met een filmpje');
  const start = Date.parse(UPDATES[0].at) + 3600000; // een wereld die later begint dan alle artikels
  assert.deepEqual(visibleUpdates(start), pins);
  assert.equal(latestUpdate(start), pins[0]);
  assert.deepEqual(unreadUpdates(0, start), pins, 'de speler begon later: toch 1 op de knop Nieuws');
  assert.equal(unreadUpdates(pins[0].id, start).length, 0, 'na het lezen is het getal weg');
  const html = updatesHtml({ seen: 0, joinedAt: start, since: start });
  assert.equal(html.split('<article').length - 1, 1);
  assert.equal(html.split('<video').length - 1, 1);
  assert.ok(html.includes('/film/seizoen-2-overzicht.mp4') && !html.includes('data-film-lang'), 'enkel de Nederlandse versie');
  // de instellingen worden per wereld en per speler onthouden
  const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /rvs-news-\$\{k\}-\$\{app\.data\.world\.seed\}-\$\{app\.data\.me\.id\}/);
});

test('nieuws: gelezen en nieuw, en artikels van voor je start zijn geen nieuws', () => {
  const top = UPDATES[0];
  assert.equal(unreadUpdates(0, 0).length, UPDATES.length);
  assert.equal(unreadUpdates(top.id, 0).length, 0, 'alles gelezen');
  assert.ok(unreadUpdates(0, Date.parse(top.at) + 1).every((u) => u.pin), 'later begonnen: enkel de vaste artikels');
  const html = updatesHtml({ seen: 0 });
  assert.ok(html.includes(top.title));
  assert.ok(html.includes('upd-new'), 'ongelezen staat als nieuw');
  assert.ok(!updatesHtml().includes('upd-new'), 'zonder lezer (losse pagina) niets als nieuw');
});

test('nieuws: knop in het spel, link op het aanmeldscherm en een losse pagina', () => {
  const index = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(index, /data-action="news"/);
  assert.match(index, /href="\/updates"/);
  const page = readFileSync(new URL('../public/updates.html', import.meta.url), 'utf8');
  assert.match(page, /from '\/js\/updates\.js'/);
});

// 29/12: na een update haalde een gsm films.js nog uit zijn cache en updates.js vers van de server: 'undefined is not an object (f.other)'
test('nieuws: een filmpje dat de oude code nog niet kent, houdt het nieuws niet tegen', () => {
  const name = 'kerstman-ontvoerd'; const f = FILMS[name]; delete FILMS[name];
  try {
    const html = updatesHtml();
    assert.equal(html.split('<article').length - 1, UPDATES.length, 'alle artikels staan er');
    assert.ok(html.includes('upd-wait') && !html.includes(`/film/${name}.mp4`), 'een zin in plaats van het filmpje');
  } finally { FILMS[name] = f; }
  assert.ok(!updatesHtml().includes('upd-wait'));
});

test('oude code uit de cache: het spel kent zijn eigen versie en laadt opnieuw', () => {
  assert.equal(BUILD, '', 'leeg in git: deploy.sh vult het in');
  const deploy = readFileSync(new URL('../scripts/deploy.sh', import.meta.url), 'utf8');
  const src = readFileSync(new URL('../public/js/build.js', import.meta.url), 'utf8');
  assert.match(src, /^export const BUILD = '';$/m, 'de regel die deploy.sh zoekt');
  const at = (s) => { const i = deploy.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('> public/version.txt') < at('stamp "$BUILD"') && at('stamp "$BUILD"') < at('pages deploy --project-name'), 'ingevuld voor de publicatie');
  const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /let buildId = BUILD \|\| null;/);
  assert.match(main, /if \(!mayReload\(newBuild\)\)/, 'nooit eindeloos herladen');
});

test('lange namen op een smal kaartje breken op een lettergreep', async () => {
  const { shy } = await import('../public/js/ui.js'); const S = '\u00AD';
  assert.equal(shy('Houthakkerskamp'), `Hout${S}hakkers${S}kamp`); assert.equal(shy('Opslagplaats'), `Opslag${S}plaats`); assert.equal(shy('Belegwerkplaats'), `Beleg${S}werk${S}plaats`);
  for (const n of ['Huis', 'Kazerne', 'Grond kopen', 'Stal', 'Markt']) assert.equal(shy(n), n);
});
