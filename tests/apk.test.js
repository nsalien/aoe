// De Android-app (public/rijken-van-de-vallei.apk) mag enkel online als ze echt van ons is:
// - de handtekening (APK Signature Scheme v2) klopt over het hele bestand (niets achteraf aangepast);
// - ze is ondertekend met de sleutel uit public/.well-known/assetlinks.json (dezelfde die Chrome controleert);
// - ze is een lege schil rond de website: geen eigen native code, extra code of verborgen bestanden.
// Faalt deze test, dan gaat er niets online (de deploy draait enkel na geslaagde tests).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, verify, X509Certificate, createPublicKey } from 'node:crypto';

const APK = readFileSync(new URL('../public/rijken-van-de-vallei.apk', import.meta.url));
const LINKS = JSON.parse(readFileSync(new URL('../public/.well-known/assetlinks.json', import.meta.url), 'utf8'));

// ---------- zip: einde van de centrale map en de lijst met bestanden ----------
function zipLayout(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  assert.ok(eocd >= 0, 'geen geldig zip-bestand');
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  assert.equal(cdOffset + cdSize, eocd, 'iets tussen de centrale map en het einde van het zip-bestand');
  const names = [];
  for (let p = cdOffset; p < eocd;) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50, 'kapotte centrale map');
    const n = buf.readUInt16LE(p + 28); const x = buf.readUInt16LE(p + 30); const c = buf.readUInt16LE(p + 32);
    names.push(buf.toString('utf8', p + 46, p + 46 + n));
    p += 46 + n + x + c;
  }
  return { eocd, cdOffset, names };
}

// ---------- APK Signing Block (v2) ----------
const lp = (buf, at) => { const n = buf.readUInt32LE(at); return [buf.subarray(at + 4, at + 4 + n), at + 4 + n]; };
const list = (buf) => { const out = []; for (let at = 0; at < buf.length;) { const [v, nx] = lp(buf, at); out.push(v); at = nx; } return out; };

function signingBlock(buf, cdOffset) {
  assert.equal(buf.toString('latin1', cdOffset - 16, cdOffset), 'APK Sig Block 42', 'geen APK-handtekening (v2) gevonden');
  const size = Number(buf.readBigUInt64LE(cdOffset - 24));
  const start = cdOffset - size - 8;
  assert.equal(Number(buf.readBigUInt64LE(start)), size, 'kapotte handtekeningblok');
  const pairs = new Map();
  for (let at = start + 8; at < cdOffset - 24;) {
    const len = Number(buf.readBigUInt64LE(at));
    pairs.set(buf.readUInt32LE(at + 8), buf.subarray(at + 12, at + 8 + len));
    at += 8 + len;
  }
  return { start, pairs };
}

// algoritmes van APK Signature Scheme v2 die we aanvaarden (RSA PKCS#1 v1.5 en ECDSA)
const ALGOS = { 0x0103: 'sha256', 0x0104: 'sha512', 0x0201: 'sha256', 0x0202: 'sha512' };

// inhoud-hash volgens de v2-regels: blokken van 1 MB over de zip-items, de centrale map en het einde (met aangepaste offset)
function contentDigest(buf, layout, blockStart, hash) {
  const eocd = Buffer.from(buf.subarray(layout.eocd));
  eocd.writeUInt32LE(blockStart, 16);
  const parts = [buf.subarray(0, blockStart), buf.subarray(layout.cdOffset, layout.eocd), eocd];
  const chunks = [];
  for (const part of parts) {
    for (let at = 0; at < part.length; at += 1 << 20) {
      const piece = part.subarray(at, Math.min(part.length, at + (1 << 20)));
      const head = Buffer.alloc(5); head[0] = 0xa5; head.writeUInt32LE(piece.length, 1);
      chunks.push(createHash(hash).update(head).update(piece).digest());
    }
  }
  const head = Buffer.alloc(5); head[0] = 0x5a; head.writeUInt32LE(chunks.length, 1);
  const top = createHash(hash).update(head);
  for (const c of chunks) top.update(c);
  return top.digest();
}

const fingerprint = (der) => createHash('sha256').update(der).digest('hex').toUpperCase().match(/../g).join(':');

test('APK: handtekening klopt over het hele bestand en komt van de sleutel in assetlinks.json', () => {
  const layout = zipLayout(APK);
  const { start, pairs } = signingBlock(APK, layout.cdOffset);
  const v2 = pairs.get(0x7109871a);
  assert.ok(v2, 'geen v2-handtekening');
  const signers = list(lp(v2, 0)[0]);
  assert.equal(signers.length, 1, 'precies één ondertekenaar verwacht');
  const [signedData, at1] = lp(signers[0], 0);
  const [sigs, at2] = lp(signers[0], at1);
  const [pubKey] = lp(signers[0], at2);
  const [digestsRaw, d1] = lp(signedData, 0);
  const [certsRaw] = lp(signedData, d1);
  const certs = list(certsRaw);
  assert.ok(certs.length >= 1, 'geen certificaat');

  // het certificaat hoort bij de publieke sleutel waarmee ondertekend is
  const cert = new X509Certificate(certs[0]);
  const spki = createPublicKey({ key: pubKey, format: 'der', type: 'spki' });
  assert.ok(cert.publicKey.equals(spki), 'certificaat en sleutel horen niet bij elkaar');

  // elke handtekening over de ondertekende gegevens klopt, en elke inhoud-hash klopt met het bestand zelf
  const digests = new Map(list(digestsRaw).map((d) => [d.readUInt32LE(0), lp(d, 4)[0]]));
  let checked = 0;
  for (const s of list(sigs)) {
    const algo = s.readUInt32LE(0);
    const hash = ALGOS[algo];
    if (!hash) continue;
    const sig = lp(s, 4)[0];
    assert.ok(verify(hash, signedData, spki, sig), `handtekening (algoritme ${algo.toString(16)}) klopt niet`);
    assert.ok(digests.has(algo), 'inhoud-hash ontbreekt');
    assert.ok(contentDigest(APK, layout, start, hash).equals(digests.get(algo)), 'de APK is aangepast na het ondertekenen');
    checked++;
  }
  assert.ok(checked > 0, 'geen handtekening met een gekend algoritme');

  // de sleutel is de onze: dezelfde vingerafdruk als in assetlinks.json (die controleert Chrome ook)
  const fp = fingerprint(certs[0]);
  const allowed = LINKS.flatMap((l) => (l.target && l.target.package_name === 'dev.pages.rijkenvandevallei' ? l.target.sha256_cert_fingerprints : []));
  assert.ok(allowed.includes(fp), `APK ondertekend met een onbekende sleutel (${fp}); niet in assetlinks.json`);

  // de oude (v1) handtekening voor Android 5 en 6 gebruikt hetzelfde certificaat
  const v1 = layout.names.filter((n) => /^META-INF\/[^/]+\.(RSA|EC|DSA)$/.test(n));
  assert.equal(v1.length, 1, 'precies één v1-handtekening verwacht');
});

test('APK: enkel een schil rond de website (geen eigen native code of extra code)', () => {
  const { names } = zipLayout(APK);
  const allowed = /^(AndroidManifest\.xml|classes\.dex|resources\.arsc|res\/[^/]+\.(png|xml)|META-INF\/.+)$/;
  const odd = names.filter((n) => !allowed.test(n));
  assert.deepEqual(odd, [], `onverwachte bestanden in de APK: ${odd.join(', ')}`);
  assert.equal(names.filter((n) => n.endsWith('.dex')).length, 1, 'precies één classes.dex verwacht');
  assert.ok(!names.some((n) => n.startsWith('lib/') || n.startsWith('assets/')), 'geen native code of assets verwacht');
});
