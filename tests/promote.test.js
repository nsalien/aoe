// scripts/promote.sh: werk van een branch komt op main, ook als main intussen veranderde en de branch het conflict oploste.
// Elke test maakt een eigen 'GitHub' (kale repo) met een kloon voor de actie; niets raakt de echte repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/promote.sh', import.meta.url));
const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', PROMOTE_WAIT: '0' };
for (const k of ['GITHUB_OUTPUT', 'GITHUB_REF_NAME', 'PROMOTE_TARGET', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[k];

// lijst.txt = een bestand waar elke sessie bovenaan iets bijzet (zoals het nieuws en context.md): daar ontstaan de conflicten
function world(t) {
  const dir = mkdtempSync(join(tmpdir(), 'promote-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (cwd, ...a) => execFileSync('git', a, { cwd: join(dir, cwd), env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', join(dir, 'hub')], { env });
  const clone = (name) => { execFileSync('git', ['clone', '-q', join(dir, 'hub'), join(dir, name)], { env, stdio: 'ignore' }); git(name, 'config', 'user.name', name); git(name, 'config', 'user.email', `${name}@x.be`); };
  const put = (cwd, file, text) => writeFileSync(join(dir, cwd, file), text);
  const commit = (cwd, msg, files) => { for (const [f, text] of Object.entries(files)) put(cwd, f, text); git(cwd, 'add', '-A'); git(cwd, 'commit', '-q', '-m', msg); return git(cwd, 'rev-parse', 'HEAD'); };
  clone('ander'); git('ander', 'checkout', '-q', '-B', 'main');
  commit('ander', 'begin', { 'lijst.txt': '1\n0\n', 'code.txt': 'a\nb\nc\nd\ne\nf\ng\n' }); git('ander', 'push', '-q', 'origin', 'main');
  clone('sessie'); git('sessie', 'checkout', '-q', '-b', 'claude/x');
  const W = {
    dir, git, commit, put,
    // een andere sessie zet iets op main
    other: (msg, files) => { git('ander', 'pull', '-q', '--ff-only', 'origin', 'main'); const c = commit('ander', msg, files); git('ander', 'push', '-q', 'origin', 'main'); return c; },
    // de actie: verse kloon, branch uitgecheckt, script uit de branch
    promote: (prep) => {
      git('sessie', 'push', '-q', 'origin', 'claude/x'); rmSync(join(dir, 'actie'), { recursive: true, force: true }); clone('actie'); git('actie', 'checkout', '-q', '--detach', 'origin/claude/x');
      if (prep) prep();
      const r = spawnSync('bash', [SCRIPT, 'HEAD'], { cwd: join(dir, 'actie'), env: { ...env, GITHUB_OUTPUT: join(dir, 'out'), GITHUB_REF_NAME: 'claude/x' }, encoding: 'utf8' });
      const out = existsSync(join(dir, 'out')) ? readFileSync(join(dir, 'out'), 'utf8').trim() : ''; rmSync(join(dir, 'out'), { force: true });
      return { code: r.status, out, log: r.stdout + r.stderr };
    },
    main: (file) => git('hub', 'show', `main:${file}`),
    head: () => git('hub', 'rev-parse', 'main'),
    merge: () => { git('sessie', 'fetch', '-q', 'origin'); return spawnSync('git', ['merge', '--no-edit', 'origin/main'], { cwd: join(dir, 'sessie'), env, encoding: 'utf8' }).status; },
  };
  return W;
}
const ok = (r, out = 'changed=true') => { assert.equal(r.code, 0, r.log); assert.equal(r.out, out, r.log); };

// twee sessies zetten elk nummer 2 bovenaan: de branch heeft een conflict met main
function clash(W) {
  const a = W.commit('sessie', 'mijn functie', { 'lijst.txt': '2 mijn\n1\n0\n', 'code.txt': 'a\nb\nc\nd\ne\nf\nmijn\n' }); const b = W.commit('sessie', 'mijn nieuws', { 'nieuws.txt': 'x\n' });
  W.other('andere functie', { 'lijst.txt': '2 ander\n1\n0\n' });
  return [a, b];
}
const solve = (W) => { assert.equal(W.merge(), 1, 'conflict'); W.commit('sessie', 'Merge main', { 'lijst.txt': '3 mijn\n2 ander\n1\n0\n' }); };

test('promote: gewone commits komen een voor een op main, en maar een keer', (t) => {
  const W = world(t); W.commit('sessie', 'een', { 'x.txt': '1\n' }); W.commit('sessie', 'twee', { 'y.txt': '2\n' });
  W.other('van een ander', { 'z.txt': '3\n' });
  ok(W.promote());
  assert.deepEqual(W.git('hub', 'log', '--format=%s', 'main').split('\n'), ['twee', 'een', 'van een ander', 'begin']);
  const head = W.head(); ok(W.promote(), 'changed=false'); assert.equal(W.head(), head);
  W.commit('sessie', 'drie', { 'x.txt': '1\n3\n' }); ok(W.promote()); assert.equal(W.main('x.txt'), '1\n3');
});

test('promote: een conflict dat niemand oploste, laat main ongemoeid en zegt waar het zit', (t) => {
  const W = world(t); clash(W); const head = W.head();
  const r = W.promote(); assert.equal(r.code, 1); assert.equal(r.out, ''); assert.match(r.log, /::error::Conflict.*mijn functie.*lijst\.txt/); assert.equal(W.head(), head);
});

test('promote: main gemerged en het conflict opgelost: alles komt op main zoals in de branch', (t) => {
  for (const before of [false, true]) { // before = deze branch zette vroeger al iets op main
    const W = world(t); if (before) { W.commit('sessie', 'vroeger', { 'w.txt': 'w\n' }); ok(W.promote()); }
    const [a, b] = clash(W); assert.equal(W.promote().code, 1); solve(W);
    ok(W.promote());
    assert.equal(W.git('hub', 'rev-parse', 'main^{tree}'), W.git('sessie', 'rev-parse', 'HEAD^{tree}'), 'exact wat in de branch getest werd');
    const msg = W.git('hub', 'log', '-1', '--format=%B', 'main'); // deploy.yml herkent hieraan een push van het script zelf
    assert.match(msg, /^Merge: mijn functie/); for (const c of [a, b]) assert.ok(msg.includes(`cherry picked from commit ${c}`));
    // en daarna loopt alles weer gewoon: niets dubbel, geen oud conflict, en main mergen gaat vanzelf
    ok(W.promote(), 'changed=false');
    W.commit('sessie', 'verder', { 'lijst.txt': '4 mijn\n3 mijn\n2 ander\n1\n0\n' }); ok(W.promote());
    assert.equal(W.main('lijst.txt'), '4 mijn\n3 mijn\n2 ander\n1\n0'); assert.equal(W.git('hub', 'log', '-1', '--format=%s', 'main'), 'verder');
    assert.equal(W.merge(), 0);
  }
});

test('promote: ook als main na het oplossen nog eens opschoof', (t) => {
  const W = world(t); clash(W); solve(W); W.other('nog iets', { 'z.txt': 'z\n', 'code.txt': 'ander\nb\nc\nd\ne\nf\ng\n' });
  ok(W.promote()); assert.equal(W.main('lijst.txt'), '3 mijn\n2 ander\n1\n0'); assert.equal(W.main('z.txt'), 'z'); assert.equal(W.main('code.txt'), 'ander\nb\nc\nd\ne\nf\nmijn');
  // schoof main op met een nieuw conflict, dan moet de branch dat eerst oplossen
  const V = world(t); clash(V); solve(V); V.other('weer bovenaan', { 'lijst.txt': '3 ander\n2 ander\n1\n0\n' }); const head = V.head();
  assert.equal(V.promote().code, 1); assert.equal(V.head(), head);
});

test('promote: wat enkel in een merge van de branch geschreven werd, gaat niet verloren', (t) => {
  const W = world(t); W.commit('sessie', 'mijn functie', { 'x.txt': '1\n' }); W.other('ander', { 'z.txt': 'z\n' });
  W.git('sessie', 'fetch', '-q', 'origin'); W.git('sessie', 'merge', '-q', '--no-commit', '--no-ff', 'origin/main'); W.commit('sessie', 'Merge main', { 'lijm.txt': 'nodig voor x en z\n' });
  ok(W.promote()); assert.equal(W.main('lijm.txt'), 'nodig voor x en z'); assert.equal(W.main('x.txt'), '1');
});

test('promote: wat op main ongedaan gemaakt werd, komt niet terug via een oudere branch', (t) => {
  for (const merged of [false, true]) {
    const W = world(t); W.commit('sessie', 'fout idee', { 'code.txt': 'a\nb\nc\nd\ne\nf\nfout\n' }); ok(W.promote());
    W.other('fout idee ongedaan', { 'code.txt': 'a\nb\nc\nd\ne\nf\ng\n' }); if (merged) assert.equal(W.merge(), 0);
    W.commit('sessie', 'goed idee', { 'x.txt': '1\n' }); ok(W.promote());
    assert.equal(W.main('code.txt'), 'a\nb\nc\nd\ne\nf\ng'); assert.equal(W.main('x.txt'), '1');
  }
});

test('promote: schuift main op tijdens het pushen, dan begint het opnieuw', (t) => {
  const W = world(t); W.commit('sessie', 'een', { 'x.txt': '1\n' }); W.git('ander', 'pull', '-q', '--ff-only', 'origin', 'main'); W.commit('ander', 'net ervoor', { 'z.txt': 'z\n' });
  const r = W.promote(() => { // de eerste push van het script: net dan zet een ander iets op main
    const hook = join(W.dir, 'actie/.git/hooks/pre-push'); writeFileSync(hook, `#!/bin/sh\ncd "${join(W.dir, 'ander')}" && env -u GIT_DIR -u GIT_WORK_TREE git push -q origin main >/dev/null 2>&1\nexit 0\n`); chmodSync(hook, 0o755);
  });
  ok(r); assert.match(r.log, /poging 2/); assert.deepEqual(W.git('hub', 'log', '--format=%s', 'main').split('\n'), ['een', 'net ervoor', 'begin']);
});

test('promote: GitHub niet bereikbaar is een fout, geen stil "niets nieuws"', (t) => {
  const W = world(t); W.commit('sessie', 'een', { 'x.txt': '1\n' }); const head = W.head();
  const r = W.promote(() => { const g = join(W.dir, 'actie/git'); writeFileSync(g, '#!/bin/sh\nif [ "$1" = fetch ]; then exit 128; fi\nexec /usr/bin/env -S PATH="$REALPATH" git "$@"\n'); chmodSync(g, 0o755); env.REALPATH = env.PATH; env.PATH = `${join(W.dir, 'actie')}:${env.PATH}`; });
  env.PATH = env.REALPATH; assert.notEqual(r.code, 0, r.log); assert.equal(r.out, ''); assert.equal(W.head(), head);
});
