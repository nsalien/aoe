// Achtergrondwerker: rendert 3D-gebouwen zonder het spel te laten haperen.
// Waar de browser OffscreenCanvas kent, doet de werker ook de rest: de donkere rand rond figuren, het afgewerkte beeld
// (ImageBitmap, zonder kopie naar de hoofdthread) en het bewaren in Cache Storage. De hoofdthread hoeft dan niets meer
// te tekenen of te coderen. Anders stuurt hij de ruwe pixels en doet sprite3d.js het zoals vroeger.
import { render, renderSway, ZPX, yawScene } from './render3d.js';
import { build, gateScene } from './models3d.js';
import { wallTileScene, keepTile, keepFront, TILE_BOX } from './walls3d.js';
import { figureScene } from './figmodels.js';
import { propScene } from './propmodels.js';
import { planLife } from './yardlife.js';

const OC = typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined';
let canvasOk = OC;

// zachte donkere rand rond figuren (beter leesbaar op het gras); even dik bij elke resolutie (zelfde als sprite3d.js)
function outlined(cv, scale) {
  const o = new OffscreenCanvas(cv.width, cv.height);
  const g = o.getContext('2d');
  const r = Math.max(1, Math.round(scale * 0.3));
  const dirs = r === 1 ? [[-1, 0], [1, 0], [0, -1], [0, 1]] : [[-r, 0], [r, 0], [0, -r], [0, r], [-r * 0.7, -r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, r * 0.7]];
  for (const [dx, dy] of dirs) g.drawImage(cv, dx, dy);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = 'rgba(24,16,8,0.5)'; g.fillRect(0, 0, o.width, o.height);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(cv, 0, 0);
  return o;
}

let storeP = null;
const openStore = (name) => storeP || (storeP = (typeof caches !== 'undefined' ? caches.open(name) : Promise.reject(new Error('geen cache'))).catch(() => null));

self.onmessage = async (e) => {
  const { id, type, level, civ, variant, rot, own, scale, wall, gate, low, fig, prop, store, url } = e.data;
  let msg;
  try {
    let sc; let r;
    const small = prop && prop.kind === 'critter'; // dieren: zelfde instellingen en dunne rand als de figuren
    if (small) { sc = propScene(prop.kind, prop.v); r = render(sc, scale, { ground: false, ao: 3, aoLen: 0.09, fill: 0.5, aa: true }); } else if (prop) { sc = propScene(prop.kind, prop.v); r = (prop.kind === 'sway' ? renderSway : render)(sc, scale, { ao: low ? 3 : 4, aa: true, fill: 0.3, ground: prop.kind === 'xsleigh' || (prop.kind === 'xdeer' && prop.v) /* in de lucht: geen schaduw */ || prop.kind === 'tree' || prop.kind === 'sway' || prop.kind === 'campfront' ? false : undefined }); } else {
      sc = fig ? yawScene(figureScene(fig.kind, fig.L, fig.mode, fig.f), (fig.d || 0) * Math.PI / 4) : gate ? gateScene(gate) : wall ? wallTileScene(wall) : build(type, level, civ, variant, rot || 0, !!own);
      // scherpe versies (scale > 3) van gebouwen en muren krijgen ook gladde randen
      r = render(sc, scale, fig || wall || gate ? { ground: false, ao: fig ? 3 : low ? 3 : 5, aoLen: fig ? 0.09 : undefined, fill: fig ? 0.5 : 0.16, aa: true, ...(wall ? { keep: wall.front ? keepFront(wall) : keepTile, box: TILE_BOX } : {}) } : { apron: sc.apron, ao: low ? 3 : 5, aa: true, life: sc.actors && sc.actors.length ? (see) => planLife(sc, see, { type, size: sc.size, seed: `${civ}|${level}|${rot || 0}` }) : undefined });
    }
    const anchors = {};
    for (const k of Object.keys(sc.anchors || {})) { const a = sc.anchors[k]; if (!Array.isArray(a)) continue; const [x, y, z] = a; anchors[k] = [(x - y) * 32, (x + y) * 16 - z * ZPX]; }
    // figuren op het erf: hun draaiboek, en een tweede beeld met wat er voor hen staat (bewaard onder het gebouw, zie sprite3d.js)
    const F = r.front; const more = r.life ? { life: r.life, mw: r.w, mh: r.h, fw: F ? F.w : 0, fh: F ? F.h : 0 } : {};
    msg = { id, scale, w: r.w, h: r.h, ox: r.ox, oy: r.oy, lights: r.lights, anchors, ...more };
    if (canvasOk && r.w > 0 && r.h > 0) {
      try {
        let cv = new OffscreenCanvas(r.w, r.h);
        cv.getContext('2d').putImageData(new ImageData(r.data, r.w, r.h), 0, 0);
        if (fig || small) cv = outlined(cv, scale);
        const meta = { ox: r.ox, oy: r.oy, lights: r.lights, anchors, sc: scale, ...more };
        let all = cv; let front = null;
        if (F) {
          const fc = new OffscreenCanvas(F.w, F.h); fc.getContext('2d').putImageData(new ImageData(F.data, F.w, F.h), 0, 0);
          if (store) { all = new OffscreenCanvas(Math.max(r.w, F.w), r.h + F.h); const g = all.getContext('2d'); g.drawImage(cv, 0, 0); g.drawImage(fc, 0, r.h); }
          front = await createImageBitmap(fc);
        }
        const blobP = store ? all.convertToBlob({ type: 'image/png' }) : null; // eerst: neemt een kopie van het beeld
        const bmp = await createImageBitmap(cv);
        self.postMessage({ ...msg, bmp, front }, front ? [bmp, front] : [bmp]);
        if (blobP) {
          try {
            const blob = await blobP;
            const c = await openStore(store);
            if (c) await c.put(url, new Response(blob, { headers: { 'content-type': 'image/png', 'x-meta': JSON.stringify(meta) } }));
          } catch { /* geen plaats: niet erg */ }
        }
        return;
      } catch {
        canvasOk = false; // deze browser kan het niet in een werker: verder zoals vroeger
      }
    }
    self.postMessage({ ...msg, data: r.data, fdata: F ? F.data : null }, F ? [r.data.buffer, F.data.buffer] : [r.data.buffer]);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
