// De foto van een verkenning (public/shared/photo.js): de echte stadsweergave, stilgezet. In het rapport een gewoon beeld (fillPhoto, één keer
// getekend en daarna bewaard zolang het spel open is), met een tik schermvullend om te schuiven en te zoomen (openPhoto).
import { VisitTown } from './visit.js';
import * as S3 from './sprite3d.js';
import * as FX from './fx.js';
import { BUILDINGS } from '../shared/rules.js';
import { photoTown } from '../shared/photo.js';
import { tileOf } from '../shared/territory.js';
import { icon } from './icons.js';

const NOON = new Date(2026, 5, 14, 13); // een foto is altijd bij daglicht genomen, ook 's nachts: anders zie je niets

class PhotoTown extends VisitTown {
  constructor(stage, photo) {
    super(stage, { town: { id: photo.seed, state: photoTown(photo) } }, { color: photo.color || '#c0392b', speed: 1, calm: true });
    this.canvas.removeAttribute('id'); this.canvas.className = 'photo-canvas';
    this.photo = photo; this.lightAt = NOON; this.throttled = true; // (zegt niets over hoe snel dit toestel is)
    this.fit();
  }

  // de hele stad in beeld: gebouwen en muren, met wat ruimte errond
  fit() {
    const s = this.state; const P = [];
    for (const b of s.buildings) if (b.type !== 'wall' && b.x != null) { const z = BUILDINGS[b.type].size || 1; P.push([b.x, b.y], [b.x + z, b.y + z], [b.x + z, b.y], [b.x, b.y + z]); }
    for (const n of [...s.walls, ...s.gates]) { const { i, j } = tileOf(n); P.push([i, j], [i + 1, j + 1], [i + 1, j], [i, j + 1]); }
    const X = P.map(([x, y]) => (x - y) * 32); const Y = P.map(([x, y]) => (x + y) * 16);
    const x0 = Math.min(...X) - 50; const x1 = Math.max(...X) + 50; const y0 = Math.min(...Y) - 90; const y1 = Math.max(...Y) + 40;
    this.cam.resize();
    const z = Math.min(this.cam.w / (x1 - x0), this.cam.h / (y1 - y0), 1.3);
    this.cam.minZoom = Math.min(this.cam.minZoom, z * 0.8);
    this.cam.zoom = z; this.cam.x = (x0 + x1) / 2; this.cam.y = (y0 + y1) / 2;
  }

  // nog iets aan het laden (3D-beelden, scherpe grond)?
  get busy() { return S3.busy() || !!this.hdPending; }
  shoot() { this.draw(performance.now(), 16, this.photo.t); }
}

const made = new Map(); // foto -> adres van het beeld (de laatste paar)
const keyOf = (p) => `${p.seed}|${p.t}|${p.b.length}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// De foto in het rapport zetten: el = de knop in het rapport. Tekenen gebeurt buiten beeld tot alle beelden er zijn.
export async function fillPhoto(el, photo) {
  const key = keyOf(photo);
  const put = (src) => { if (!el.isConnected) return; const im = new Image(); im.alt = ''; im.src = src; el.replaceChildren(im); el.insertAdjacentHTML('beforeend', `<span class="sp-zoom">${icon('magnifier')} Groot bekijken</span>`); };
  if (made.has(key)) { put(made.get(key)); return; }
  const stage = document.createElement('div'); stage.className = 'photo-dark'; document.body.append(stage);
  let view = null;
  try {
    view = new PhotoTown(stage, photo);
    const end = performance.now() + 20000;
    for (let calm = 0; calm < 3 && performance.now() < end;) { // pas klaar als er drie beelden na elkaar niets meer ontbreekt
      if (!el.isConnected) return;
      if (!document.hidden) { view.shoot(); calm = view.busy || performance.now() < end - 18400 ? 0 : calm + 1; }
      await sleep(120);
    }
    const blob = await new Promise((r) => view.canvas.toBlob(r, 'image/jpeg', 0.88));
    if (!blob) return;
    made.set(key, URL.createObjectURL(blob));
    if (made.size > 4) { const [k, u] = made.entries().next().value; made.delete(k); URL.revokeObjectURL(u); }
    put(made.get(key));
  } catch (e) {
    console.error('foto', e);
    if (el.isConnected) el.innerHTML = '<span class="sp-wait">Tik om de foto te bekijken</span>';
  } finally { if (view) view.dispose(); stage.remove(); }
}

// ---------- schermvullend ----------
let open = null;
export const photoOpen = () => !!open;

export function openPhoto(photo, title, sub) {
  closePhoto();
  const el = document.createElement('div'); el.className = 'photo-view'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="pv-stage"></div><div class="pv-head"><b></b><small></small></div>
    <button class="modal-close pv-close" aria-label="Foto sluiten">${icon('close')}</button><div class="pv-cap">Tik op een gebouw om te zien wat het is. Sleep om te schuiven, knijp of scroll om te zoomen.</div>`;
  el.querySelector('b').textContent = title; el.querySelector('small').textContent = sub;
  document.body.append(el);
  const view = new PhotoTown(el.querySelector('.pv-stage'), photo); const cap = el.querySelector('.pv-cap');
  const o = open = { el, view, raf: 0, last: 0, dirty: true };
  view.onSelect = (b) => {
    o.dirty = true;
    cap.textContent = !b ? 'Tik op een gebouw om te zien wat het is.' : `${BUILDINGS[b.type].name} · ${b.level ? `niveau ${b.level}` : 'in aanbouw'}`;
  };
  el.querySelector('.pv-close').addEventListener('click', closePhoto);
  const pacer = new FX.Pacer();
  const frame = (t) => {
    if (open !== o) return;
    o.raf = requestAnimationFrame(frame);
    if (!pacer.ok(t)) return;
    // een stilstaande foto hoeft niet telkens opnieuw getekend te worden
    if (!(o.dirty || view.busy || view.cam.moving() || t - o.last > 600)) return;
    o.dirty = false; o.last = t; view.shoot();
  };
  o.raf = requestAnimationFrame(frame);
}

export function closePhoto() {
  if (!open) return;
  const o = open; open = null;
  cancelAnimationFrame(o.raf); o.view.dispose(); o.el.remove();
}
