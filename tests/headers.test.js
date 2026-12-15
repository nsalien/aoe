// Beveiligingsheaders (public/_headers): elke inline <script> in de HTML-bestanden moet met zijn hash in de
// Content-Security-Policy staan, anders weigert de browser hem en start het spel niet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const PUB = new URL('../public/', import.meta.url);
const headers = readFileSync(new URL('_headers', PUB), 'utf8');
const csp = (headers.match(/^\s+Content-Security-Policy:\s*(.+)$/m) || [])[1] || '';

test('_headers: strenge Content-Security-Policy voor de hele site', () => {
  assert.ok(csp, 'geen Content-Security-Policy in public/_headers');
  const dir = Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepEqual(dir['default-src'], ["'self'"]);
  assert.ok(!dir['script-src'].includes("'unsafe-inline'") && !dir['script-src'].includes("'unsafe-eval'"), 'geen unsafe-inline/eval voor scripts');
  // enkel eigen scripts, plus Cloudflare Turnstile voor de menscontrole (humancheck.js); verder geen andere servers
  const TS = 'https://challenges.cloudflare.com';
  assert.ok(dir['script-src'].every((s) => s === "'self'" || s === TS || /^'sha256-[A-Za-z0-9+/=]+'$/.test(s)), 'enkel eigen scripts (en Turnstile)');
  assert.deepEqual(dir['frame-src'], [TS], 'geen frames behalve Turnstile');
  assert.deepEqual(dir['object-src'], ["'none'"]);
  assert.deepEqual(dir['frame-ancestors'], ["'none'"]);
  assert.deepEqual(dir['connect-src'], ["'self'"]);
  assert.match(headers, /X-Content-Type-Options: nosniff/);
});

test('_headers: elke inline <script> staat met zijn hash in de CSP', () => {
  for (const f of readdirSync(PUB).filter((n) => n.endsWith('.html'))) {
    const html = readFileSync(new URL(f, PUB), 'utf8');
    for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
      const h = `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`;
      assert.ok(csp.includes(h), `public/${f}: inline script veranderd; zet ${h} in script-src van public/_headers (en haal de oude hash weg)`);
    }
    // inline event-handlers (onclick=...) werken niet met deze CSP
    assert.ok(!/<[^>]+\son[a-z]+\s*=/i.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), `public/${f}: geen onclick= e.d. gebruiken (CSP)`);
  }
});
