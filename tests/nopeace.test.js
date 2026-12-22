// Migratie 0033: geen vrede meer in de wereld van 22/12/2026, en enkel daar. En wat het spel dan toont.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { peaceEnd, peaceBlock } from '../functions/lib/game.js';
import { helpHtml } from '../public/js/ui.js';

const dir = new URL('../migrations/', import.meta.url);
const files = readdirSync(dir).filter((n) => n.endsWith('.sql')).sort();
const sql = (f) => readFileSync(new URL(f, dir), 'utf8');
function world(created) {
  const db = new DatabaseSync(':memory:');
  for (const f of files.filter((n) => n < '0033')) db.exec(sql(f));
  db.exec(`INSERT INTO world (id, seed, size, start_at, prep_ms, war_ms, speed, team_size, created_at) VALUES (1, 7, 56, ${created - 1000}, 86400000, 0, 1, 4, ${created});
    INSERT INTO teams (id, slot, name, color) VALUES (1, 0, 'A', '#c00'), (2, 1, 'B', '#00c');
    INSERT INTO players (id, name, pass_hash, salt, team_id, created_at, last_seen, peace_until) VALUES (1, 'een', 'x', 'x', 1, ${created + 5000}, 0, 0), (2, 'twee', 'x', 'x', 2, ${created + 9000}, 0, ${created + 9e8});`);
  db.exec(sql(files.find((n) => n.startsWith('0033'))));
  return { w: db.prepare('SELECT * FROM world').get(), p: db.prepare('SELECT * FROM players ORDER BY id').all() };
}

test('geen vrede in de lopende wereld: iedereen kan meteen aanvallen, ook met extra vrede', () => {
  const T0 = 1797936136653; const { w, p } = world(T0); const now = T0 + 10000;
  for (const x of p) assert.ok(peaceEnd(w, x) <= now, x.name);
  assert.equal(peaceBlock(w, p[0], p[1], now, now + 60000), null); assert.equal(peaceBlock(w, p[1], p[0], now, now + 60000), null);
});

test('een andere (nieuwe) wereld houdt haar vrede', () => {
  const T0 = 1800000000000; const { w, p } = world(T0);
  assert.equal(w.prep_ms, 86400000); assert.equal(p[1].peace_until, T0 + 9e8);
  assert.ok(peaceBlock(w, p[0], p[1], T0 + 10000, T0 + 60000));
});

test('de hulp zegt dat er geen vrede is, en anders hoelang', () => {
  const base = { startAt: 1, speed: 1, teamSize: 4, phase: 'war', rules: null };
  const no = helpHtml({ ...base, peaceMs: 0 }, 5); const yes = helpHtml({ ...base, peaceMs: 86400000 }, 86400005);
  assert.match(no, /Geen vrede/); assert.doesNotMatch(no, /[ (]0 min|Na je vrede/); assert.match(no, /Roverskampen/);
  assert.match(yes, /je eerste 24 uur/); assert.match(yes, /Na je vrede/); assert.match(yes, /Roverskampen/);
});
