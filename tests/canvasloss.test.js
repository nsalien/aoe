// Verloren tekeningen (canvasloss.js): Chrome kan verborgen canvassen leegmaken als een gsm het spel lang op de
// achtergrond houdt. Elke module die tekeningen in canvassen bewaart, moet die dan weggooien en opnieuw maken.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { check, blank, lostCount, onLost, addProbe } from '../public/js/canvasloss.js';

const dir = new URL('../public/js/', import.meta.url);

// modules die canvassen maken maar niets bewaren dat een beeld later opnieuw gebruikt
const NO_CACHE = {
  'canvasloss.js': 'de bewaker zelf',
  'nature.js': 'maakt enkel nieuwe tekeningen; wie ze bewaart (town.js, worldmap.js) gooit ze weg',
  'render-worker.js': 'werker: zijn canvassen leven enkel tijdens het renderen',
  'visit.js': 'enkel het canvas op het scherm zelf; TownView (town.js) meldt zich aan',
  'ui.js': 'kaartjes worden meteen een data-URL (staan niet op de GPU)',
};

test('canvasloss: elke module die tekeningen in canvassen bewaart, meldt zich aan om ze opnieuw te maken', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
  const makers = files.filter((f) => /createElement\('canvas'\)|new OffscreenCanvas/.test(readFileSync(new URL(f, dir), 'utf8')));
  assert.ok(makers.length >= 8, 'de modules met canvassen gevonden');
  for (const f of makers) {
    if (NO_CACHE[f]) continue;
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.match(src, /from '\.\/canvasloss\.js'/, `${f} importeert canvasloss.js`);
    assert.match(src, /onLost\(/, `${f} gooit zijn bewaarde tekeningen weg bij een verlies (onLost)`);
  }
  // weergaven die zelf een gebakken beeld hebben, kijken het ook na (addProbe)
  for (const f of ['town.js', 'world.js', 'sprite3d.js']) assert.match(readFileSync(new URL(f, dir), 'utf8'), /addProbe\(/, `${f} kijkt zijn beelden na`);
});

test('canvasloss: zonder browser (server, tests) doet de bewaker niets', () => {
  let resets = 0;
  onLost(() => { resets++; });
  addProbe(() => true);
  assert.equal(check(), false);
  assert.equal(blank({ width: 10, height: 10 }, 1, 1), false);
  assert.equal(lostCount(), 0);
  assert.equal(resets, 0);
});
