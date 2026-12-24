// Scherpe stukken van een meer (water.js lakeHD): waar twee stukken elkaar raken, mag je niets zien.
import test from 'node:test';
import assert from 'node:assert/strict';

// nepcanvas: het diepteveld is overal diep water, behalve een strook land rechts (zoals een oever)
const H = 60; let out = null;
const canvas = (w, h) => {
  const cv = { width: w, height: h };
  cv.getContext = () => ({ canvas: cv, save() {}, restore() {}, setTransform() {}, transform() {}, beginPath() {}, rect() {}, clip() {}, clearRect() {}, drawImage() {},
    getTransform: () => ({ a: 2, b: 0, c: 0, d: 2, e: cv.e || 0, f: 0 }),
    getImageData: (x, y, bw, bh) => { const data = new Uint8ClampedArray(bw * bh * 4); for (let k = 0; k < bw * bh; k++) { const land = (k % bw) + x > 180; data[k * 4] = land ? 0 : 230; data[k * 4 + 3] = land ? 0 : 255; } return { data, width: bw, height: bh }; },
    putImageData: (id) => { out = id; } });
  return cv;
};
globalThis.window = globalThis.window || { devicePixelRatio: 1, innerWidth: 1400, innerHeight: 900, addEventListener() {} };
globalThis.addEventListener = globalThis.addEventListener || (() => {});
globalThis.document = { addEventListener() {}, hidden: false, createElement: () => canvas(1, 1) };
globalThis.setInterval = () => 0;
const { lakeHD } = await import('../public/js/water.js');

test('de weerspiegeling in een meer leest nooit van de overkant van het stuk: geen donkere vlekjes op de naad', () => {
  const cv = canvas(200, H); lakeHD(cv.getContext(), { wet: Array.from({ length: 12 }, (_, i) => [i * 32 - 40, 0]), img: [null, 0, 0, 1, 1], field: null });
  assert.ok(out, 'er is water getekend');
  const g = (x, y) => out.data[(y * out.width + x) * 4 + 1]; const mean = (x0, x1, y0) => { let s = 0; let n = 0; for (let y = y0; y < out.height; y++) for (let x = x0; x < x1; x++) { s += g(x, y); n++; } return s / n; };
  // de linkerrand is overal even licht als het midden van het meer (vroeger las ze het land rechts en werd ze donker)
  let low = 0; for (let y = 24; y < out.height; y++) for (let x = 0; x < 6; x++) if (g(x, y) < mean(40, 100, 24) - 14) low++;
  assert.equal(low, 0, `${low} donkere punten aan de linkerrand`);
});
