// Eén 3D-beeld uitrekenen: van opdracht (gebouw, muur, poort, figuur, spul) naar pixels. Zonder canvas of browser, want twee gebruiken dit: de
// achtergrondwerker in de browser (render-worker.js) en scripts/sprites.mjs, dat bij de publicatie de beelden van gebouwen, muren en bomen vooraf maakt.
import { render, renderSway, ZPX, yawScene } from './render3d.js';
import { build, gateScene } from './models3d.js';
import { wallTileScene, keepTile, keepFront, TILE_BOX } from './walls3d.js';
import { figureScene } from './figmodels.js';
import { propScene } from './propmodels.js';
import { planLife } from './yardlife.js';

// geeft { r: { w, h, data, lights, front, … }, meta: wat erbij bewaard wordt (x-meta in sprite3d.js), outline: krijgt dit een donkere rand? }
export function renderJob({ type, level, civ, variant, rot, own, scale, wall, gate, low, fig, prop }) {
  let sc; let r;
  const small = !!(prop && prop.kind === 'critter'); // dieren: zelfde instellingen en dunne rand als de figuren
  if (small) { sc = propScene(prop.kind, prop.v); r = render(sc, scale, { ground: false, ao: 3, aoLen: 0.09, fill: 0.5, aa: true }); } else if (prop) { sc = propScene(prop.kind, prop.v); r = (prop.kind === 'sway' ? renderSway : render)(sc, scale, { ao: low ? 3 : 4, aa: true, fill: 0.3, ground: prop.kind === 'xsleigh' || (prop.kind === 'xdeer' && prop.v) /* in de lucht: geen schaduw */ || prop.kind === 'tree' || prop.kind === 'sway' || prop.kind === 'campfront' ? false : undefined }); } else {
    sc = fig ? yawScene(figureScene(fig.kind, fig.L, fig.mode, fig.f), (fig.d || 0) * Math.PI / 4) : gate ? gateScene(gate) : wall ? wallTileScene(wall) : build(type, level, civ, variant, rot || 0, !!own);
    // scherpe versies (scale > 3) van gebouwen en muren krijgen ook gladde randen
    r = render(sc, scale, fig || wall || gate ? { ground: false, ao: fig ? 3 : low ? 3 : 5, aoLen: fig ? 0.09 : undefined, fill: fig ? 0.5 : 0.16, aa: true, ...(wall ? { keep: wall.front ? keepFront(wall) : keepTile, box: TILE_BOX } : {}) } : { apron: sc.apron, ao: low ? 3 : 5, aa: true, life: sc.actors && sc.actors.length ? (see) => planLife(sc, see, { type, size: sc.size, seed: `${civ}|${level}|${rot || 0}` }) : undefined });
  }
  const anchors = {};
  for (const k of Object.keys(sc.anchors || {})) { const a = sc.anchors[k]; if (!Array.isArray(a)) continue; const [x, y, z] = a; anchors[k] = [(x - y) * 32, (x + y) * 16 - z * ZPX]; }
  // figuren op het erf: hun draaiboek, en een tweede beeld met wat er voor hen staat (bewaard onder het gebouw, zie sprite3d.js)
  const F = r.front; const more = r.life ? { life: r.life, mw: r.w, mh: r.h, fw: F ? F.w : 0, fh: F ? F.h : 0 } : {};
  return { r, more, outline: !!fig || small, meta: { ox: r.ox, oy: r.oy, lights: r.lights, anchors, sc: scale, ...more } };
}
