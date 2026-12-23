// Eenmalige stap van de deploy (scripts/prev-civs.sh): de volkeren van het seizoen van december 2026 uit de reservekopie halen.
// Met een nagebootste wrangler op twee echte SQLite-bestanden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { prevCivs } from '../functions/lib/civdraw.js';

test('deploy: volkeren van vorig seizoen overnemen, één keer, zonder namen in de log', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rijken-prev-'));
  try {
    const mig = new URL('../migrations/', import.meta.url);
    const open = (n) => new DatabaseSync(join(dir, `${n}.db`));
    for (const n of ['oud', 'nieuw']) {
      const db = open(n);
      for (const f of readdirSync(mig).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, mig), 'utf8'));
      db.close();
    }
    const old = open('oud');
    const add = (id, name, civ, bot = 0) => {
      old.prepare('INSERT INTO players (id, name, pass_hash, salt, team_id, created_at, last_seen, bot) VALUES (?, ?, ?, ?, 1, 0, 0, ?)').run(id, name, 'x', 'x', bot);
      old.prepare('INSERT INTO towns (player_id, name, x, y, state) VALUES (?, ?, 1, 1, ?)').run(id, 'Stad', JSON.stringify(civ ? { civ } : {}));
    };
    add(1, "D'Artagnan", 'greek'); add(2, 'Jan Willem', 'yamato'); add(3, 'Computer', 'persia', 1); add(4, 'Zonder', null);
    old.close();
    writeFileSync(join(dir, 'wrangler.mjs'), `import { DatabaseSync } from 'node:sqlite';
const a = process.argv.slice(2); const sql = a[a.indexOf('--command') + 1];
const db = new DatabaseSync(${JSON.stringify(dir)} + '/' + a[2] + '.db');
console.log(JSON.stringify([{ results: db.prepare(sql).all() }]));`);
    const run = (oldId = 'id') => execFileSync('bash', ['-c', `set -euo pipefail; W=(node --no-warnings "$DIR/wrangler.mjs"); DB=nieuw; OLD_DB=oud; OLD_ID="${oldId}"
      source scripts/d1-move.sh; source scripts/prev-civs.sh; prev_civs; echo klaar`], { cwd: new URL('..', import.meta.url), env: { ...process.env, DIR: dir, TMPDIR: dir }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const saved = () => { const db = open('nieuw'); const r = db.prepare("SELECT v FROM config WHERE k = 'civs:prev'").get(); db.close(); return r && r.v; };
    assert.match(run(''), /^klaar/, 'zonder reservekopie: niets doen'); assert.equal(saved(), undefined);
    const out = run();
    assert.match(out, /overgenomen/); assert.ok(!/Artagnan|Willem/.test(out));
    assert.deepEqual(prevCivs(saved()), { dartagnan: 'greek', janwillem: 'yamato' });
    const db = open('nieuw'); db.exec("UPDATE config SET v = '{}' WHERE k = 'civs:prev'"); db.close();
    assert.equal(run().trim(), 'klaar', 'de tweede keer niets'); assert.equal(saved(), '{}');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
