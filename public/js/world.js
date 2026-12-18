// Isometrische wereldkaart met terrein, steden, roverskampen en legers onderweg.
import * as A from './art.js';
import * as FX from './fx.js';
import { Camera, isoFns, hashInt, lastInput } from './iso.js';
import { generateTerrain } from '../shared/worldgen.js';
import { roverGrowth, CAMP } from '../shared/rules.js';
import { bakeWorldGen, WTW, WTH } from './worldmap.js';
import * as CL from './canvasloss.js';
import * as S3 from './sprite3d.js';

// grootte van een stad op de kaart (de 3D-stad uit townmini.js; 1 = zoals de gebouwen in de stad zelf)
const TOWN_K = 0.32;

export { WTW, WTH };
const { toWorld } = isoFns(WTW, WTH);

export class WorldView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false }); // ondoorzichtig: elk beeld begint met een volle achtergrond
    this.cam = new Camera(canvas, { zoom: 1.2, minZoom: 0.35, maxZoom: 3 });
    this.towns = [];
    this.camps = [];
    this.speed = 1; // snelheid van de wereld (voor de groei van de roverskampen)
    this.teams = new Map();
    this.marches = [];
    this.myTownId = null;
    this.myTeamId = null;
    this.selected = null;
    this.hover = null;
    this.onSelect = null;
    this.bakedKey = null;
    // de gebakken kaart leeg (gsm lang op de achtergrond, zie canvasloss.js): opnieuw bakken en de stadjes opnieuw
    // samenstellen. Het midden van de kaart is altijd gekleurd (land of zee); niet nog eens melden zolang er al een
    // nieuwe gebakken wordt.
    CL.onLost(() => {
      if (this.bakeInfo || this.job) this.bakeLater();
      for (const tw of this.towns || []) tw._partsKey = null; // de stadjes verwijzen naar getekende gebouwen
      this._hillKey = null;
    });
    CL.addProbe(() => !this.job && !!this.bakeInfo && CL.blank(this.bakeInfo.cv, this.bakeInfo.cv.width / 2, this.bakeInfo.cv.height / 2));
    this.cam.onClick = (sx, sy) => {
      const hit = this.pick(sx, sy);
      this.selected = hit;
      if (this.onSelect) this.onSelect(hit);
    };
    this.cam.onHover = (sx, sy) => {
      this.hover = sx < 0 ? null : this.pick(sx, sy);
      this.canvas.style.cursor = this.hover ? 'pointer' : 'grab';
    };
  }

  setWorld(seed, size) {
    if (this.seed === seed && this.size === size) return;
    this.seed = seed; this.size = size;
    this.terrain = generateTerrain(seed, size);
    const l = toWorld(0, size); const r = toWorld(size, 0); const b = toWorld(size, size);
    this.cam.bounds = { x0: l.x + 100, x1: r.x - 100, y0: 60, y1: b.y - 60 };
    this.water = [];
    this.shore = [];
    const wb = { x0: l.x, x1: r.x, y0: 0, y1: b.y };
    this.particles = new FX.Particles(FX.LOW_POWER ? 150 : 300);
    this.birds = new FX.Birds(wb);
    this.clouds = new FX.Clouds({ x0: l.x - 300, x1: r.x, y0: -100, y1: b.y - 100 }, FX.LOW_POWER ? 6 : 11);
    this.dustT = 0;
    this.bakedKey = null;
    this.job = null; // een voorbereiding voor een andere kaart stoppen
    this.bakeInfo = null;
  }

  // hoogte van het landschap op een punt (tegelcoördinaten)
  hAt(gx, gy) {
    return this.bakeInfo ? this.bakeInfo.hAt(gx, gy) : 0;
  }

  // background: de kaart op de achtergrond in stukjes voorbereiden (niet meteen alles: dan hapert het spel even)
  setData(data, myTownId, myTeamId, background = false) {
    this.towns = data.towns;
    this.camps = data.camps;
    this.teams = new Map(data.teams.map((t) => [t.id, t]));
    // Koning van de Heuvel: de heuvelstad, steden met een relikwie (enkel dát, niet hoeveel) en relikwieën onderweg
    this.hillInfo = data.hill || null;
    this.hill = (data.hill && data.hill.hill) || null;
    this.relicTowns = new Set((data.hill && data.hill.relicTowns) || []);
    // relikwieën verborgen: steden waar je clan bij een aanval of verkenning een relikwie zag (misschien al verplaatst)
    this.relicSeen = (data.hill && data.hill.seen) || {};
    this.relicMoves = (data.hill && data.hill.moves) || [];
    this.myTownId = myTownId;
    this.myTeamId = myTeamId;
    const key = [...data.towns.map((t) => `${t.x},${t.y}`), ...data.camps.map((c) => `${c.x},${c.y}`)].join('|');
    if (key !== this.bakedKey) { this.bakedKey = key; if (background) this.bakeLater(); else this.bake(); }
    if (this.selected && this.selected.kind === 'hill') {
      this.selected = this.hill && this.hill.id === this.selected.obj.id ? { kind: 'hill', obj: this.hill } : null;
    } else if (this.selected && this.selected.kind !== 'march') {
      const s = this.selected;
      const list = s.kind === 'town' ? this.towns : this.camps;
      const found = list.find((x) => x.id === s.obj.id);
      if (found) this.selected = { kind: s.kind, obj: found };
    }
  }

  setMarches(marches) {
    this.marches = marches || [];
    // een aangetikt leger: de nieuwste stand (of loslaten als het er niet meer is)
    if (this.selected && this.selected.kind === 'march') {
      const m = this.marches.find((x) => x.id === this.selected.obj.id);
      this.selected = m ? { kind: 'march', obj: m } : null;
    }
  }

  bakeGen() {
    const small = window.innerWidth < 800;
    return bakeWorldGen({
      // omgeving per volk (worldmap.js CIV_LAND) enkel in een seizoen met eigen uitzicht per volk (sprite3d.js lookCiv)
      seed: this.seed, size: this.size, tiles: this.terrain.tiles, towns: this.towns.map((t) => ({ ...t, civ: S3.lookCiv(t.civ) })), camps: this.camps,
      scale: small ? 1 : 1.5, R: small ? 6 : FX.LOW_POWER ? 7 : 9,
    });
  }

  // nu meteen (en een voorbereiding die nog bezig is meteen afmaken)
  bake() {
    const job = this.job || { gen: this.bakeGen() };
    this.job = null;
    for (;;) { const r = job.gen.next(); if (r.done) { this.applyBake(r.value); return; } }
  }

  // op de achtergrond: telkens ±6 ms, met telkens wat tijd ertussen voor het spel zelf
  bakeLater() {
    const job = { gen: this.bakeGen() };
    this.job = job;
    const idle = (f) => setTimeout(f, 16);
    const step = () => {
      if (this.job !== job) return; // vervangen of al afgemaakt
      // de speler schuift of zoomt (in de stad): even wachten, dan blijft dat vlot
      if (performance.now() - lastInput() < 800) { setTimeout(step, 250); return; }
      const t0 = performance.now();
      while (performance.now() - t0 < 6) {
        const r = job.gen.next();
        if (r.done) { this.job = null; this.applyBake(r.value); return; }
      }
      idle(step);
    };
    idle(step);
  }

  applyBake(res) {
    this.bakeInfo = res;
    this.shore = res.shore;
    const nWaves = FX.LOW_POWER ? 260 : 520;
    this.water = res.water.slice(0, nWaves);
  }

  townPos(t) {
    const w = toWorld(t.x + 0.5, t.y + 0.5);
    return { x: w.x, y: w.y - this.hAt(t.x + 0.5, t.y + 0.5) };
  }

  pick(sx, sy) {
    let best = null; let bd = 26;
    // legers onderweg (eerst: ze staan vaak vlak bij een stad)
    const now = this.lastNow || Date.now();
    for (const m of this.marches) {
      const pos = this.marchPos(m, now);
      if (!pos) continue;
      const w = toWorld(pos.gx, pos.gy); const s = this.cam.worldToScreen(w.x, w.y - this.hAt(pos.gx, pos.gy) - 8);
      const d = Math.hypot(s.x - sx, s.y - sy) / Math.max(0.6, this.cam.zoom) - 6;
      if (d < bd) { bd = d; best = { kind: 'march', obj: m }; }
    }
    for (const t of this.towns) {
      const p = this.townPos(t); const s = this.cam.worldToScreen(p.x, p.y - 10);
      const d = Math.hypot(s.x - sx, s.y - sy) / Math.max(0.6, this.cam.zoom);
      if (d < bd) { bd = d; best = { kind: 'town', obj: t }; }
    }
    for (const c of this.camps) {
      const p = this.townPos(c); const s = this.cam.worldToScreen(p.x, p.y - 6);
      const d = Math.hypot(s.x - sx, s.y - sy) / Math.max(0.6, this.cam.zoom);
      if (d < bd) { bd = d; best = { kind: 'camp', obj: c }; }
    }
    if (this.hill) {
      const p = this.townPos(this.hill); const s = this.cam.worldToScreen(p.x, p.y - 16);
      const d = Math.hypot(s.x - sx, s.y - sy) / Math.max(0.6, this.cam.zoom) - 10;
      if (d < bd) { bd = d; best = { kind: 'hill', obj: this.hill }; }
    }
    return best;
  }

  centerOnTile(x, y) {
    const w = toWorld(x + 0.5, y + 0.5);
    this.cam.x = w.x; this.cam.y = w.y;
  }

  teamColor(id) {
    const t = this.teams.get(id);
    return t ? t.color : '#888';
  }

  draw(t, dt, now) {
    // vorig beeld halverwege op een fout gelopen: schone tekenstand (zie TownView.draw)
    if (this.midFrame) CL.resetCtx(this.ctx);
    this.midFrame = true;
    this.drawFrame(t, dt, now);
    this.midFrame = false;
  }

  drawFrame(t, dt, now) {
    this.lastNow = now;
    const ctx = this.ctx;
    const cam = this.cam;
    cam.resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#245a8e';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.job) this.bake(); // de kaart wordt getoond: de voorbereiding nu afmaken
    if (!this.bakeInfo) return;
    dt = Math.min(dt, 100);
    if (Math.floor(t / 1000) !== this.lightSecond) { this.lightSecond = Math.floor(t / 1000); this.light = FX.daylight(); }
    const light = this.light || FX.daylight();
    const night = light.dark;
    this.particles.update(dt);
    this.birds.update(dt);
    this.clouds.update(dt);
    cam.apply(ctx);
    const bk = this.bakeInfo;
    ctx.drawImage(bk.cv, bk.ox, bk.oy, bk.W, bk.H);

    // golfjes die op het strand aanspoelen
    ctx.lineCap = 'round'; ctx.lineWidth = 1.1;
    for (const e of this.shore) {
      const p = (t * 0.00022 + e.ph) % 1;
      const a = Math.sin(p * Math.PI) * 0.42;
      if (a < 0.04) continue;
      const off = (1 - p) * 6;
      const x = e.x + e.nx * off; const y = e.y + e.ny * off;
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.beginPath();
      ctx.moveTo(x + e.ny * 3.5, y - e.nx * 3.5);
      ctx.quadraticCurveTo(x - e.nx * 1.2, y - e.ny * 1.2, x - e.ny * 3.5, y + e.nx * 3.5);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    // golfjes
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
    for (const w of this.water) {
      const a = Math.sin(t * 0.0018 + w.p);
      if (a < 0.4) continue;
      const p = toWorld(w.x, w.y);
      const drift = Math.sin(t * 0.0005 + w.p) * 3;
      ctx.globalAlpha = (a - 0.4) * 1.3;
      ctx.beginPath(); ctx.moveTo(p.x - 4 + drift, p.y - 4); ctx.quadraticCurveTo(p.x + drift, p.y - 7, p.x + 4 + drift, p.y - 4); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // gebieden van teams
    for (const tw of this.towns) {
      const p = this.townPos(tw);
      const col = this.teamColor(tw.teamId);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.transform(WTW / 2, WTH / 2, -WTW / 2, WTH / 2, 0, 0);
      const g = ctx.createRadialGradient(0, 0, 0.4, 0, 0, 2.1);
      g.addColorStop(0, A.mix(col, '#ffffff', 0.2)); g.addColorStop(1, col);
      ctx.beginPath(); ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = g; ctx.globalAlpha = 0.18; ctx.fill();
      ctx.globalAlpha = 0.8; ctx.lineWidth = 0.07; ctx.setLineDash([0.25, 0.15]); ctx.lineDashOffset = -t * 0.0002; ctx.strokeStyle = col; ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // marsroutes
    for (const m of this.marches) this.drawRoute(ctx, m, t);
    this.clouds.drawShadows(ctx, 0.14 * (1 - night * 0.8));

    const items = [];
    for (const tw of this.towns) items.push({ d: tw.x + tw.y, kind: 'town', o: tw });
    for (const c of this.camps) items.push({ d: c.x + c.y, kind: 'camp', o: c });
    if (this.hill) items.push({ d: this.hill.x + this.hill.y, kind: 'hill', o: this.hill });
    this.dustT += dt;
    const emit = this.dustT > 260;
    if (emit) this.dustT = 0;
    for (const m of this.marches) {
      const pos = this.marchPos(m, now);
      if (!pos) continue;
      items.push({ d: pos.gx + pos.gy, kind: 'march', o: m, pos });
      if (emit && m.kind !== 'trade' && m.kind !== 'tribute') {
        const w = toWorld(pos.gx, pos.gy);
        this.particles.dust(w.x - pos.dir * 8, w.y - this.hAt(pos.gx, pos.gy) + 1, 1);
      }
    }
    items.sort((a, b) => a.d - b.d);
    for (const it of items) {
      if (it.kind === 'town') this.drawTown(ctx, it.o, t);
      else if (it.kind === 'camp') this.drawCamp(ctx, it.o, t, now);
      else if (it.kind === 'hill') this.drawHill(ctx, it.o, t);
      else this.drawMarch(ctx, it.o, it.pos, t);
    }
    // relikwieën: een gouden glinstering boven steden die er een hebben, en relikwieën die over de kaart reizen
    for (const tw of this.towns) if (this.relicTowns.has(tw.id)) this.drawRelicGlow(ctx, tw, t);
    for (const mv of this.relicMoves) this.drawRelicMove(ctx, mv, t, now);
    this.particles.draw(ctx);
    this.birds.draw(ctx, t, 60);

    // nacht: donker maken en dan lichtjes
    FX.applyLight(ctx, this.canvas.width, this.canvas.height, light);
    cam.apply(ctx);
    if (night > 0.05) this.drawNightLights(ctx, t, now, night);

    // wolken boven alles, doorzichtiger als je inzoomt
    const cloudAlpha = Math.max(0.12, Math.min(0.85, 1.25 - cam.zoom * 0.55)) * (1 - night * 0.6);
    this.clouds.draw(ctx, cloudAlpha);

    // labels in schermruimte
    ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    for (const tw of this.towns) this.drawTownLabel(ctx, tw, now);
    if (cam.zoom > 0.75) for (const c of this.camps) this.drawCampLabel(ctx, c, now);
    if (this.hill) this.drawHillLabel(ctx, this.hill, now);
  }

  drawNightLights(ctx, t, now, night) {
    for (const tw of this.towns) {
      const p = this.townPos(tw);
      FX.drawGlow(ctx, p.x, p.y - 6, 30, FX.WARM, night * 0.28);
      for (const part of this.townParts(tw)) {
        const lights = part.spr.lights || [];
        for (let i = 0; i < lights.length; i += 2) {
          const [lx, ly] = lights[i];
          const fl = 0.75 + Math.sin(t * 0.003 + lx + tw.id) * 0.2;
          const x = part.x + lx * part.scale; const y = part.y + ly * part.scale;
          ctx.fillStyle = `rgba(255,214,120,${night * fl})`;
          ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
          FX.drawGlow(ctx, x, y, 4, FX.WARM, night * fl * 0.35);
        }
      }
    }
    for (const c of this.camps) {
      const p = this.townPos(c);
      FX.drawGlow(ctx, p.x + 1, p.y - 2, 30, FX.FIRE, night * (0.8 + Math.sin(t * 0.013 + c.id) * 0.15));
    }
    if (this.hill) { const p = this.townPos(this.hill); FX.drawGlow(ctx, p.x, p.y - 14, 60, FX.WARM, night * 0.5); }
    for (const tw of this.towns) if (this.relicTowns.has(tw.id)) { const p = this.townPos(tw); FX.drawGlow(ctx, p.x, p.y - 30, 18, FX.WARM, night * 0.6); }
    for (const m of this.marches) {
      const pos = this.marchPos(m, now);
      if (!pos) continue;
      const w = toWorld(pos.gx, pos.gy);
      FX.drawGlow(ctx, w.x, w.y - this.hAt(pos.gx, pos.gy) - 10, 16, FX.FIRE, night * 0.8);
    }
  }

  drawRoute(ctx, m, t) {
    const from = toWorld(m.from.x + 0.5, m.from.y + 0.5);
    const to = toWorld(m.to.x + 0.5, m.to.y + 0.5);
    const fh = this.hAt(m.from.x + 0.5, m.from.y + 0.5); const th = this.hAt(m.to.x + 0.5, m.to.y + 0.5);
    const hostile = !m.ally;
    ctx.save();
    ctx.strokeStyle = hostile ? '#ff3b30' : (m.own ? '#ffe28a' : this.teamColor(m.teamId));
    ctx.globalAlpha = hostile ? 0.6 + Math.sin(t * 0.008) * 0.3 : 0.75;
    ctx.lineWidth = hostile ? 2.4 : 1.8;
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -t * 0.02 * (m.status === 'back' ? -1 : 1);
    ctx.beginPath(); ctx.moveTo(from.x, from.y - fh); ctx.lineTo(to.x, to.y - th); ctx.stroke();
    ctx.restore();
  }

  marchPos(m, now) {
    // een aanval die onderweg een open veldslag uitvecht, staat stil op het slagveld (waar de onderschepping naartoe ging)
    if (m.status === 'battle' && m.kind === 'attack') {
      const ic = this.marches.find((x) => x.kind === 'intercept' && x.to.kind === 'march' && x.to.id === m.id && x.status === 'battle');
      if (ic) return { gx: ic.to.x + 0.5, gy: ic.to.y + 0.5, dir: ic.from.x - ic.to.x - (ic.from.y - ic.to.y) >= 0 ? 1 : -1 };
    }
    const p = Math.min(1, Math.max(0, (now - m.departAt) / Math.max(1, m.arriveAt - m.departAt)));
    const a = m.status === 'back' ? m.to : m.from;
    const b = m.status === 'back' ? m.from : m.to;
    const gx = a.x + 0.5 + (b.x - a.x) * p; const gy = a.y + 0.5 + (b.y - a.y) * p;
    return { gx, gy, dir: b.x - a.x - (b.y - a.y) >= 0 ? 1 : -1 };
  }

  drawMarch(ctx, m, pos, t) {
    const w = toWorld(pos.gx, pos.gy);
    const y = w.y - this.hAt(pos.gx, pos.gy);
    const col = m.ally ? this.teamColor(m.teamId) : '#d63a2f';
    const ph = t * 0.012;
    ctx.save();
    ctx.translate(w.x, y);
    if (pos.dir < 0) ctx.scale(-1, 1);
    if (m.kind === 'trade' || m.kind === 'tribute') {
      // een volle karavaan (grote markt, onderzoek Handel) krijgt extra wagens: één per begonnen 2500, hooguit 3
      const load = m.res ? Object.values(m.res).reduce((a, b) => a + (+b || 0), 0) : 0;
      const carts = Math.min(3, Math.max(1, Math.ceil(load / 2500)));
      for (let i = carts - 1; i >= 0; i--) {
        const x = -i * 15;
        ctx.fillStyle = '#7a5129'; ctx.fillRect(x - 6, -9, 12, 6);
        ctx.fillStyle = '#e6c45a'; ctx.beginPath(); ctx.ellipse(x, -9, 5, 2.5, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#3a2716'; ctx.beginPath(); ctx.arc(x - 4, -2.5, 2.4, 0, 7); ctx.arc(x + 4, -2.5, 2.4, 0, 7); ctx.fill();
        if (i) { ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 6, -5); ctx.lineTo(x + 9, -5); ctx.stroke(); }
      }
      A.horseman(ctx, 11, 0, { s: 0.5, walking: true, phase: ph, body: '#8b6a43', hat: '#d8ae52' });
    } else if (m.kind === 'scout') {
      A.horseman(ctx, 0, 0, { s: 0.6, walking: true, phase: ph, team: col, body: '#8a6a43', hat: '#6b4a2b' });
    } else {
      const units = m.units || {};
      const cav = (units.rider || 0) + (units.knight || 0);
      if (units.ram) A.ram(ctx, -12, 2, 0.55, { team: col, walking: true, phase: ph });
      else if (units.catapult) A.catapult(ctx, -12, 2, 0.5, { team: col, walking: true, phase: ph });
      else if (units.bombard) A.bombard(ctx, -12, 2, 0.5, { team: col, walking: true, phase: ph });
      A.person(ctx, -6, 1, { s: 0.65, walking: true, phase: ph + 1, team: col, body: '#7b5a3a', helmet: '#8e959f', weapon: 'spear' });
      if (cav) A.horseman(ctx, 5, 3, { s: 0.6, walking: true, phase: ph, team: col, body: '#7a2b2b', helmet: '#8e959f', weapon: 'spear' });
      else A.person(ctx, 5, 3, { s: 0.65, walking: true, phase: ph + 2, team: col, body: '#5b6b85', helmet: '#aab1bb', weapon: 'sword' });
      A.flag(ctx, 0, -2, 22, col, t, 0.7);
    }
    ctx.restore();
  }

  drawTown(ctx, tw, t) {
    const p = this.townPos(tw);
    const col = this.teamColor(tw.teamId);
    const sel = this.selected && this.selected.kind === 'town' && this.selected.obj.id === tw.id;
    const mine = tw.id === this.myTownId;
    if (sel || mine) {
      const pulse = 0.5 + Math.sin(t * 0.005) * 0.3;
      ctx.save(); ctx.translate(p.x, p.y);
      ctx.transform(WTW / 2, WTH / 2, -WTW / 2, WTH / 2, 0, 0);
      ctx.beginPath(); ctx.arc(0, 0, 1.15, 0, Math.PI * 2);
      ctx.strokeStyle = sel ? `rgba(255,230,120,${pulse + 0.2})` : 'rgba(255,240,180,0.55)';
      ctx.lineWidth = 0.09; ctx.stroke();
      ctx.restore();
    }
    // de stad in 3D: één beeld met het stadscentrum, huizen, monument en de muur van het volk (townmini.js)
    const t3 = S3.getTown(this.townLook(tw), this.cam.zoom * (window.devicePixelRatio || 1) * TOWN_K);
    if (t3) {
      ctx.drawImage(t3.cv, p.x - t3.ax * TOWN_K, p.y - t3.ay * TOWN_K, t3.w * TOWN_K, t3.h * TOWN_K);
      const fa = t3.anchors && t3.anchors.flag;
      if (tw.age >= 2) A.smoke(ctx, p.x - 6, p.y - 26, t, tw.id, 0.55);
      if (fa) A.flag(ctx, p.x + fa[0] * TOWN_K, p.y + fa[1] * TOWN_K, 13, col, t + tw.id * 500, 0.8);
      return;
    }
    // (zolang de 3D-stad niet klaar is: de losse getekende stukken)
    // stadsmuur
    if (tw.wall > 0) {
      ctx.save(); ctx.translate(p.x, p.y);
      ctx.transform(WTW / 2, WTH / 2, -WTW / 2, WTH / 2, 0, 0);
      ctx.strokeStyle = tw.wall >= 3 ? '#b9b1a1' : '#8b5a2b';
      ctx.lineWidth = 0.12;
      ctx.strokeRect(-0.85, -0.85, 1.7, 1.7);
      ctx.restore();
    }
    for (const part of this.townParts(tw)) A.drawSprite(ctx, part.spr, part.x, part.y, part.scale);
    if (tw.age >= 2) A.smoke(ctx, p.x - 6, p.y - 26, t, tw.id, 0.55);
    const fz = [0, 21, 33, 39, 41][tw.age] || 24;
    A.flag(ctx, p.x, p.y - fz, 13, col, t + tw.id * 500, 0.8);
  }

  // wat de 3D-stad op de kaart toont (sleutel van het beeld)
  townLook(tw) {
    return { civ: tw.civ || null, age: Math.max(1, Math.min(5, tw.age || 1)), houses: Math.min(9, Math.floor((tw.buildings || 0) / 2)), wall: tw.wall || 0, monument: tw.monument || 0 };
  }

  // de stukjes waaruit een stad op de kaart bestaat (stadscentrum, huizen, torens, monument)
  townParts(tw) {
    const key = `${tw.age}|${tw.buildings}|${tw.wall}|${tw.monument}|${tw.teamId}|${tw.x},${tw.y}`;
    if (tw._partsKey === key) return tw._parts;
    const p = this.townPos(tw);
    const col = this.teamColor(tw.teamId);
    const houses = Math.min(9, Math.floor(tw.buildings / 2));
    const spots = [[-0.55, -0.15], [0.05, -0.62], [-0.6, 0.45], [0.55, -0.4], [0.5, 0.45], [-0.1, 0.62], [0.65, 0.05], [-0.75, -0.6], [0.2, 0.85]];
    const parts = [{ ox: 0, oy: 0, spr: A.buildingSprite('tc', tw.age, col, tw.civ), scale: 0.42 }];
    for (let i = 0; i < houses; i++) parts.push({ ox: spots[i][0], oy: spots[i][1], spr: A.buildingSprite('house', Math.min(3, tw.age), col, tw.civ), scale: 0.4 });
    if (tw.wall >= 2) parts.push({ ox: -0.85, oy: 0.85, spr: A.buildingSprite('tower', Math.min(3, tw.wall - 1), col, tw.civ), scale: 0.32 });
    if (tw.monument) parts.push({ ox: 0.75, oy: 0.75, spr: A.buildingSprite('monument', tw.monument, col, tw.civ), scale: 0.3 });
    parts.sort((a, b) => a.ox + a.oy - (b.ox + b.oy));
    for (const part of parts) {
      const q = toWorld(part.ox, part.oy);
      part.x = p.x + q.x; part.y = p.y + q.y;
    }
    tw._partsKey = key;
    tw._parts = parts;
    return parts;
  }

  // groei van een roverskamp nu (zie campNow in rules.js): { days, troops, loot }
  campGrow(c, now) {
    return roverGrowth(((now - (c.born || now)) * this.speed) / 86400000);
  }

  // Een roverskamp: meer tenten naarmate het groeit, een hoop buit naarmate het rijker wordt; rook als het een aanval
  // afsloeg en nog herstelt.
  drawCamp(ctx, c, t, now) {
    const p = this.townPos(c);
    const g = this.campGrow(c, now);
    const sel = this.selected && this.selected.kind === 'camp' && this.selected.obj.id === c.id;
    if (sel) {
      ctx.save(); ctx.translate(p.x, p.y);
      ctx.transform(WTW / 2, WTH / 2, -WTW / 2, WTH / 2, 0, 0);
      ctx.beginPath(); ctx.arc(0, 0, 0.9 + (g.troops - 1) * 0.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,230,120,0.8)'; ctx.lineWidth = 0.08; ctx.stroke();
      ctx.restore();
    }
    const col = ['#8a3324', '#8a3324', '#7a2d4f', '#5b3a6e', '#3d3d3d', '#2a2a2a'][c.level];
    const dark = A.mix(col, '#000000', 0.15);
    // extra tenten: één per halve keer groter (hooguit 3), achteraan en opzij
    const extra = Math.min(3, Math.floor((g.troops - 1) / 0.5 + 1e-6));
    const spots = [[-15, -8, 0.5], [14, -10, 0.5], [-2, -12, 0.55]];
    for (let i = 0; i < extra; i++) A.tent(ctx, p.x + spots[i][0], p.y + spots[i][1], spots[i][2], dark);
    A.tent(ctx, p.x - 8, p.y - 3, 0.62, col);
    A.tent(ctx, p.x + 7, p.y - 4, 0.55, col);
    if (c.level >= 3) A.tent(ctx, p.x, p.y + 4, 0.7, dark);
    // de buit: groter naarmate het kamp rijker wordt (x2, x3,5)
    const rich = g.loot >= 3.5 ? 3 : g.loot >= 2 ? 2 : g.loot >= 1.5 ? 1 : 0;
    if (rich) A.lootPile(ctx, p.x + 12, p.y + 3, 0.7 + rich * 0.1, rich, t + c.id * 500);
    A.fire(ctx, p.x + 1, p.y + 1, 0.6 + (g.troops - 1) * 0.12, t + c.id * 300);
    if (c.healAt && c.healAt > now) A.smoke(ctx, p.x - 4, p.y - 2, t, c.id, 0.6);
    // schedelvlag
    ctx.strokeStyle = '#3b2a18'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(p.x - 12, p.y - 2); ctx.lineTo(p.x - 12, p.y - 22); ctx.stroke();
    ctx.fillStyle = '#1c1c1c'; ctx.fillRect(p.x - 12, p.y - 22, 9, 6);
    ctx.fillStyle = '#eee'; ctx.beginPath(); ctx.arc(p.x - 7.5, p.y - 19.5, 1.5, 0, 7); ctx.fill();
  }

  // de heuvelstad: een grote burcht met muurring, vier torens, een gouden kroon en het vaandel van de koning
  drawHill(ctx, h, t) {
    const p = this.townPos(h);
    const col = h.teamId ? this.teamColor(h.teamId) : '#3d3d3d';
    const sel = this.selected && this.selected.kind === 'hill';
    const pulse = 0.5 + Math.sin(t * 0.003) * 0.25;
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.transform(WTW / 2, WTH / 2, -WTW / 2, WTH / 2, 0, 0);
    // gouden gloed en een cirkel rond de stad
    const g = ctx.createRadialGradient(0, 0, 0.3, 0, 0, 2.6);
    g.addColorStop(0, `rgba(255,214,90,${0.35 + pulse * 0.2})`); g.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.setLineDash([0.22, 0.14]); ctx.lineDashOffset = -t * 0.0003;
    ctx.strokeStyle = sel ? `rgba(255,236,140,${0.7 + pulse * 0.3})` : 'rgba(242,194,48,0.85)'; ctx.lineWidth = 0.08;
    ctx.beginPath(); ctx.arc(0, 0, 2.1, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    // stenen muurring
    ctx.strokeStyle = '#cfc6b2'; ctx.lineWidth = 0.16; ctx.strokeRect(-1.3, -1.3, 2.6, 2.6);
    ctx.strokeStyle = 'rgba(60,50,40,0.6)'; ctx.lineWidth = 0.04; ctx.strokeRect(-1.22, -1.22, 2.44, 2.44);
    ctx.restore();
    const key = `${h.civ}|${col}`;
    if (this._hillKey !== key) {
      this._hillKey = key;
      const parts = [
        { ox: -1.3, oy: -1.3, spr: A.buildingSprite('tower', 5, col, h.civ), scale: 0.34 },
        { ox: 1.3, oy: -1.3, spr: A.buildingSprite('tower', 5, col, h.civ), scale: 0.34 },
        { ox: -0.55, oy: 0.45, spr: A.buildingSprite('house', 5, col, h.civ), scale: 0.36 },
        { ox: 0.5, oy: -0.55, spr: A.buildingSprite('monument', 5, col, h.civ), scale: 0.28 },
        { ox: 0, oy: 0, spr: A.buildingSprite('tc', 5, col, h.civ), scale: 0.6 },
        { ox: 0.55, oy: 0.55, spr: A.buildingSprite('house', 5, col, h.civ), scale: 0.36 },
        { ox: -1.3, oy: 1.3, spr: A.buildingSprite('tower', 5, col, h.civ), scale: 0.34 },
        { ox: 1.3, oy: 1.3, spr: A.buildingSprite('tower', 5, col, h.civ), scale: 0.34 },
      ];
      parts.sort((a, b) => a.ox + a.oy - (b.ox + b.oy));
      this._hillParts = parts;
    }
    for (const part of this._hillParts) {
      const q = toWorld(part.ox, part.oy);
      A.drawSprite(ctx, part.spr, p.x + q.x, p.y + q.y, part.scale);
    }
    // vaandel van de koning (of de grijze Wachters) en een gouden kroon die zweeft
    A.flag(ctx, p.x + 2, p.y - 46, 18, col, t, 0.95);
    const cy = p.y - 64 + Math.sin(t * 0.002) * 2;
    this.drawCrown(ctx, p.x, cy, 1, t);
  }

  drawCrown(ctx, x, y, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    FX.drawGlow(ctx, 0, 0, 16, FX.WARM, 0.55 + Math.sin(t * 0.004) * 0.15);
    ctx.fillStyle = '#f2c230'; ctx.strokeStyle = '#6b4a0a'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-8, 4); ctx.lineTo(-9, -5); ctx.lineTo(-4.5, -1); ctx.lineTo(0, -7); ctx.lineTo(4.5, -1); ctx.lineTo(9, -5); ctx.lineTo(8, 4); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d9a43a'; ctx.fillRect(-8, 2.5, 16, 3); ctx.strokeRect(-8, 2.5, 16, 3);
    ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(0, -1.5, 1.4, 0, 7); ctx.fill();
    ctx.restore();
  }

  // gouden glinstering boven een stad met een relikwie (hoeveel er zijn, zie je niet)
  drawRelicGlow(ctx, tw, t) {
    const p = this.townPos(tw);
    const y0 = p.y - 34;
    FX.drawGlow(ctx, p.x, y0, 14, FX.WARM, 0.45 + Math.sin(t * 0.004 + tw.id) * 0.15);
    for (let i = 0; i < 5; i++) {
      const a = t * 0.0012 + (i * Math.PI * 2) / 5 + tw.id;
      const r = 9 + Math.sin(t * 0.002 + i) * 2;
      this.sparkle(ctx, p.x + Math.cos(a) * r, y0 + Math.sin(a) * r * 0.45, 1.6 + Math.sin(t * 0.006 + i * 2) * 1.1, 0.9);
    }
    this.relicIcon(ctx, p.x, y0 + Math.sin(t * 0.003 + tw.id) * 1.5, 1);
    // gezien bij een aanval of verkenning (relikwieën verborgen): een vraagteken, want ze kan intussen verplaatst zijn
    if (this.relicSeen[tw.id]) {
      ctx.save();
      ctx.fillStyle = '#4a2f12'; ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x + 9, y0 - 7, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff6c8'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', p.x + 9, y0 - 6.5);
      ctx.restore();
    }
  }

  sparkle(ctx, x, y, r, a) {
    if (r <= 0.2) return;
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#fff6c8';
    ctx.beginPath(); ctx.moveTo(x, y - r * 2); ctx.lineTo(x + r * 0.45, y - r * 0.45); ctx.lineTo(x + r * 2, y); ctx.lineTo(x + r * 0.45, y + r * 0.45);
    ctx.lineTo(x, y + r * 2); ctx.lineTo(x - r * 0.45, y + r * 0.45); ctx.lineTo(x - r * 2, y); ctx.lineTo(x - r * 0.45, y - r * 0.45); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // een klein gouden reliekschrijn
  relicIcon(ctx, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = '#f2c230'; ctx.strokeStyle = '#5a3a08'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-5, -1); ctx.quadraticCurveTo(0, -9, 5, -1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d9a43a'; ctx.fillRect(-6, -1, 12, 7); ctx.strokeRect(-6, -1, 12, 7);
    ctx.strokeStyle = '#5a3a08'; ctx.beginPath(); ctx.moveTo(0, 0.5); ctx.lineTo(0, 5); ctx.moveTo(-2, 2.5); ctx.lineTo(2, 2.5); ctx.stroke();
    ctx.restore();
  }

  // een relikwie op reis: gouden lichtje met een spoor van glinsteringen (iedereen ziet het)
  drawRelicMove(ctx, mv, t, now) {
    const f = Math.min(1, Math.max(0, (now - mv.departAt) / Math.max(1, mv.arriveAt - mv.departAt)));
    const a = toWorld(mv.from.x + 0.5, mv.from.y + 0.5); const b = toWorld(mv.to.x + 0.5, mv.to.y + 0.5);
    const ha = this.hAt(mv.from.x + 0.5, mv.from.y + 0.5); const hb = this.hAt(mv.to.x + 0.5, mv.to.y + 0.5);
    ctx.save();
    ctx.strokeStyle = 'rgba(242,194,48,0.55)'; ctx.lineWidth = 1.4; ctx.setLineDash([2, 5]); ctx.lineDashOffset = -t * 0.02;
    ctx.beginPath(); ctx.moveTo(a.x, a.y - ha - 12); ctx.lineTo(b.x, b.y - hb - 12); ctx.stroke();
    ctx.restore();
    for (let i = 5; i >= 0; i--) {
      const g = Math.max(0, f - i * 0.012);
      const x = a.x + (b.x - a.x) * g; const y = a.y - ha + (b.y - hb - (a.y - ha)) * g - 16 + Math.sin(t * 0.004 - i) * 2;
      if (i) this.sparkle(ctx, x + Math.sin(t * 0.01 + i) * 3, y + Math.cos(t * 0.008 + i) * 2, 2.2 - i * 0.25, 0.85 - i * 0.1);
      else { FX.drawGlow(ctx, x, y, 28, FX.WARM, 0.9); this.relicIcon(ctx, x, y + 2, 1.25); }
    }
  }

  drawHillLabel(ctx, h, now) {
    const p = this.townPos(h);
    const s = this.cam.worldToScreen(p.x, p.y - 80);
    const col = h.teamId ? this.teamColor(h.teamId) : '#9a8a6a';
    const left = h.endAt ? Math.max(0, h.endAt - now) : 0;
    const hh = Math.floor(left / 3600000); const mm = Math.floor((left % 3600000) / 60000);
    const sub = h.bot ? 'De Wachters' : h.king ? `Koning ${h.king.name}${h.endAt ? ` · nog ${hh}u ${String(mm).padStart(2, '0')}m` : ''}` : 'Leeg: wie eerst aankomt, wordt koning';
    this.label(ctx, s.x, s.y, `${h.name}`, sub, col, true);
  }

  label(ctx, x, y, text, sub, color, strong) {
    ctx.font = `${strong ? 700 : 600} 12px "Inter", system-ui, sans-serif`;
    const w = Math.max(ctx.measureText(text).width, sub ? ctx.measureText(sub).width * 0.85 : 0) + 14;
    const h = sub ? 30 : 18;
    ctx.fillStyle = 'rgba(28,22,14,0.78)';
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h, w, h, 6); ctx.fill();
    ctx.fillStyle = color; ctx.fillRect(x - w / 2 + 4, y - h + 4, 3, h - 8);
    ctx.fillStyle = '#fff6e0'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, x + 3, y - h + 13);
    if (sub) { ctx.font = '500 10.5px "Inter", system-ui, sans-serif'; ctx.fillStyle = '#e4d6b4'; ctx.fillText(sub, x + 3, y - 6); }
  }

  drawTownLabel(ctx, tw, now) {
    const p = this.townPos(tw);
    const s = this.cam.worldToScreen(p.x, p.y - 44);
    const col = this.teamColor(tw.teamId);
    const mine = tw.id === this.myTownId;
    const sel = this.selected && this.selected.kind === 'town' && this.selected.obj.id === tw.id;
    if (this.cam.zoom < 0.6 && !mine && !sel) return;
    const peace = (now < (tw.peaceEnd || 0) ? ' · vrede' : '') + (tw.vassal && (!tw.vassal.until || tw.vassal.until > now) ? ` · vazal van ${tw.vassal.lname}` : '');
    const sub = this.cam.zoom > 0.9 || sel ? `${tw.player}${tw.bot ? ` (computer${tw.botTier ? `, ${tw.botTier}` : ''})` : ''} · ${tw.score} ptn${peace}${tw.online ? ' · ●' : ''}` : null;
    this.label(ctx, s.x, s.y, tw.name, sub, col, mine);
  }

  drawCampLabel(ctx, c, now) {
    const p = this.townPos(c);
    const s = this.cam.worldToScreen(p.x, p.y - 26);
    const g = this.campGrow(c, now);
    const young = g.days * 24 < CAMP.newHours;
    const grow = g.troops > 1.05 ? ` · ×${(Math.round(g.troops * 10) / 10).toString().replace('.', ',')}` : '';
    const txt = `${young ? 'Nieuw · ' : ''}Rovers · niv. ${c.level}${grow}`;
    ctx.font = '600 10.5px "Inter", system-ui, sans-serif';
    const w = ctx.measureText(txt).width + 10;
    // hoe rijker, hoe meer goud in het label
    ctx.fillStyle = young ? 'rgba(40,90,40,0.78)' : g.loot >= 3.5 ? 'rgba(120,80,10,0.82)' : 'rgba(70,20,15,0.72)';
    ctx.beginPath(); ctx.roundRect(s.x - w / 2, s.y - 14, w, 15, 5); ctx.fill();
    ctx.fillStyle = '#f6e7d0'; ctx.textAlign = 'center'; ctx.fillText(txt, s.x, s.y - 3);
  }
}
