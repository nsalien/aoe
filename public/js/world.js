// Isometrische wereldkaart met terrein, steden, roverskampen en legers onderweg.
import * as A from './art.js';
import * as FX from './fx.js';
import { Camera, isoFns, lastInput } from './iso.js';
import { generateTerrain } from '../shared/worldgen.js';
import { roverGrowth, CAMP } from '../shared/rules.js';
import { bakeWorldGen, drawOcean, tree3, WTW, WTH } from './worldmap.js';
import * as WT from './worldtown.js';
import * as CL from './canvasloss.js';
import * as FIG from './figures.js';
import { roadNetGen, alongRoute, cutRoute, lineFrac } from './roads.js';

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
    this.routes = new Map(); // getekende routes van legers (over het reliëf)
    this.net = null; this.ways = new Map(); this.cuts = new Map(); // wegennet en de weg van elk leger (roads.js)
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
    const key = [...data.towns.map((t) => `${t.x},${t.y}`), ...data.camps.map((c) => `${c.x},${c.y}`), this.hill ? `h${this.hill.x},${this.hill.y}` : ''].join('|');
    if (key !== this.bakedKey) { this.bakedKey = key; if (background || this.bakeInfo) this.bakeLater(); else this.bake(); } // is er al een kaart (bv. een kamp verdween), dan op de achtergrond: geen hapering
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
    if (this.ways && this.ways.size > 90) { const use = new Set(this.marches.map((m) => `${m.from.x},${m.from.y}|${m.to.x},${m.to.y}`)); for (const k of this.ways.keys()) if (!use.has(k)) this.ways.delete(k); }
    if (this.cuts && this.cuts.size > 20) { const ids = new Set(this.marches.map((m) => m.id)); for (const k of this.cuts.keys()) if (!ids.has(k)) this.cuts.delete(k); }
    // een aangetikt leger: de nieuwste stand (of loslaten als het er niet meer is)
    if (this.selected && this.selected.kind === 'march') {
      const m = this.marches.find((x) => x.id === this.selected.obj.id);
      this.selected = m ? { kind: 'march', obj: m } : null;
    }
  }

  bakeGen() {
    const small = window.innerWidth < 800;
    return bakeWorldGen({
      seed: this.seed, size: this.size, tiles: this.terrain.tiles, towns: this.towns, camps: this.camps, hill: this.hill,
      scale: small ? 1.2 : 1.5, R: small ? 6 : FX.LOW_POWER ? 7 : 9,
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
    this.net = res.net; // nieuwe legers volgen de nieuwe wegen; wie al onderweg is, houdt zijn weg (ways)
    this.routes = new Map();
    this.treeCheck = res.missing ? performance.now() + 3000 : 0; // bomen nog in 2D: straks opnieuw met de 3D-versie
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
    ctx.fillStyle = '#1b4868';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.job && !this.bakeInfo) this.bake(); // de kaart wordt getoond: de voorbereiding nu afmaken
    if (!this.bakeInfo) return;
    // de 3D-bomen zijn intussen klaar: het landschap op de achtergrond opnieuw, daarna in één keer vervangen
    if (this.treeCheck && !this.job && performance.now() > this.treeCheck) {
      this.treeCheck = performance.now() + 2500;
      if (this.bakeInfo.kinds.every((k) => tree3(k))) { this.treeCheck = 0; this.bakeLater(); }
    }
    dt = Math.min(dt, 100);
    if (Math.floor(t / 1000) !== this.lightSecond) { this.lightSecond = Math.floor(t / 1000); this.light = FX.daylight(); }
    const light = this.light || FX.daylight();
    const night = light.dark;
    this.particles.update(dt);
    this.birds.update(dt);
    this.clouds.update(dt);
    cam.apply(ctx);
    const bk = this.bakeInfo;
    // wat is er in beeld (wereldpixels)?
    const c0 = cam.screenToWorld(0, 0); const c1 = cam.screenToWorld(this.canvas.width / cam.dpr, this.canvas.height / cam.dpr);
    const V = this.view = { x0: c0.x - 4, y0: c0.y - 4, x1: c1.x + 4, y1: c1.y + 4 };
    const inV = (x, y, m) => x > V.x0 - m && x < V.x1 + m && y > V.y0 - m && y < V.y1 + m;
    const low = FX.LOW_POWER;
    drawOcean(ctx, t, V.x0, V.y0, V.x1, V.y1, low);
    this.drawShips(ctx, t, 'back');
    ctx.drawImage(bk.cv, bk.ox, bk.oy, bk.W, bk.H);

    // golven die naar de kust rollen: de dieptelijnen lichten na elkaar op, van diep naar ondiep
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const w of bk.waves) {
      if (w.x1 < V.x0 || w.x0 > V.x1 || w.y1 < V.y0 || w.y0 > V.y1) continue;
      for (let q = low ? 1 : 0; q < w.paths.length; q++) {
        const path = w.paths[q]; if (!path) continue;
        const a = Math.sin((t * 0.00017 + q * 0.23 + w.p) * Math.PI * 2);
        if (a <= 0.05) continue;
        ctx.strokeStyle = `rgba(240,248,246,${a * [0.6, 0.42, 0.28, 0.17][q]})`; ctx.lineWidth = [1.5, 1.2, 1, 0.8][q];
        ctx.stroke(path);
      }
    }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';

    // gebied van elke stad: een zachte gloed in de kleur van haar clan, met een fijne grenslijn
    for (const tw of this.towns) {
      const p = this.townPos(tw);
      if (!inV(p.x, p.y, 60)) continue;
      const col = this.teamColor(tw.teamId);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.transform(WTW / 2, WTH / 2, -WTW / 2, WTH / 2, 0, 0);
      const g = ctx.createRadialGradient(0, 0, 1.2, 0, 0, 2.3);
      g.addColorStop(0, col.length === 7 ? `${col}00` : 'rgba(0,0,0,0)'); g.addColorStop(1, col);
      ctx.beginPath(); ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = g; ctx.globalAlpha = 0.34; ctx.fill();
      ctx.globalAlpha = 0.85; ctx.lineWidth = 0.055; ctx.strokeStyle = col; ctx.stroke();
      ctx.globalAlpha = 0.5; ctx.lineWidth = 0.025; ctx.strokeStyle = '#fff4d8'; ctx.beginPath(); ctx.arc(0, 0, 2.245, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // marsroutes
    for (const m of this.marches) this.drawRoute(ctx, m, t);
    this.clouds.drawShadows(ctx, 0.14 * (1 - night * 0.8));

    const items = [];
    const seen = (o, m) => { const p = this.townPos(o); return inV(p.x, p.y, m); };
    for (const tw of this.towns) if (seen(tw, 110)) items.push({ d: tw.x + tw.y, kind: 'town', o: tw });
    for (const c of this.camps) if (seen(c, 60)) items.push({ d: c.x + c.y, kind: 'camp', o: c });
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
    this.drawShips(ctx, t, 'front');
    this.birds.draw(ctx, t, 60);

    // nacht: donker maken en dan lichtjes
    FX.applyLight(ctx, this.canvas.width, this.canvas.height, light);
    cam.apply(ctx);
    if (night > 0.05) this.drawNightLights(ctx, t, now, night);

    // wolken boven alles, doorzichtiger als je inzoomt
    const cloudAlpha = Math.max(0, Math.min(0.9, 1.35 - cam.zoom * 0.75)) * (1 - night * 0.6);
    this.clouds.draw(ctx, cloudAlpha);

    // labels in schermruimte
    ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    if (cam.zoom > 0.62) for (const c of this.camps) if (seen(c, 40)) this.drawCampLabel(ctx, c, now);
    // de bordjes van steden: het belangrijkste eerst; wie eroverheen zou vallen, schuift een eindje op
    this.plates = [];
    const rank = (tw) => (this.selected && this.selected.kind === 'town' && this.selected.obj.id === tw.id ? 0 : tw.id === this.myTownId ? 1 : 2);
    for (const tw of this.towns.filter((o) => seen(o, 90)).sort((a, b) => rank(a) - rank(b) || b.x + b.y - (a.x + a.y))) this.drawTownLabel(ctx, tw, now);
    if (this.hill) this.drawHillLabel(ctx, this.hill, now);
  }

  drawNightLights(ctx, t, now, night) {
    for (const tw of this.towns) {
      const p = this.townPos(tw);
      if (p.x < this.view.x0 - 90 || p.x > this.view.x1 + 90 || p.y < this.view.y0 - 90 || p.y > this.view.y1 + 90) continue;
      FX.drawGlow(ctx, p.x, p.y - 6, 44, FX.WARM, night * 0.42);
      const m = this.miniOf(tw);
      if (m) {
        for (const [lx, ly, h] of m.lights) {
          const fl = 0.75 + Math.sin(t * 0.003 + h) * 0.2;
          FX.drawGlow(ctx, p.x + lx, p.y + ly, 3.6, FX.WARM, night * fl * 0.5);
          ctx.fillStyle = `rgba(255,214,120,${night * fl})`; ctx.fillRect(p.x + lx - 0.5, p.y + ly - 0.7, 1, 1.4);
        }
        continue;
      }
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

  // ---------- wegen (roads.js) ----------
  // De server kent enkel vertrek, doel en tijd: 'deel p van de weg'. Welke weg dat is, bepaalt de kaart: over de wegen en paden,
  // rond water en bergen. Een leger dat al onderweg is, houdt zijn weg, ook als er intussen een kamp verdwijnt.
  roadsNow() {
    if (!this.net) { const g = roadNetGen({ tiles: this.terrain.tiles, size: this.size, towns: this.towns, camps: this.camps, hill: this.hill }); for (;;) { const q = g.next(); if (q.done) { this.net = q.value; break; } } }
    return this.net;
  }

  way(a, b) {
    const key = `${a.x},${a.y}|${b.x},${b.y}`;
    let R = this.ways.get(key);
    if (!R) { R = this.roadsNow().route(a, b); this.ways.set(key, R); }
    return R;
  }

  // de weg van een leger, van zijn stad naar zijn doel (met lopende streepjes en een pijlpunt: drawRoute)
  marchWay(m) {
    if (m.to.kind !== 'march') return this.way(m.from, m.to);
    // een leger tegemoet gaan: dezelfde weg als dat leger, van de andere kant, tot waar ze elkaar ontmoeten. De ontmoeting is
    // een punt op de rechte lijn (interceptPlan in battle.js); hetzelfde deel van de echte weg is waar het gebeurt.
    const key = `${m.to.id}|${m.to.x},${m.to.y}`; const old = this.cuts.get(m.id);
    if (old && old.key === key) return old.R;
    const A = this.marches.find((q) => q.id === m.to.id && q.to.kind !== 'march');
    let src = null; let f = null;
    if (A) { f = lineFrac(A.from, m.from, m.to); if (f != null) src = A.from; }
    // dat leger is er niet meer (verslagen of teruggekeerd): uit welke stad kwam het? Die ligt in het verlengde
    if (!src) { let best = 0.05; for (const t of this.towns) { if (t.x === m.from.x && t.y === m.from.y) continue; const q = lineFrac(t, m.from, m.to, best); if (q == null) continue; const d = Math.hypot(t.x + (m.from.x - t.x) * q - m.to.x, t.y + (m.from.y - t.y) * q - m.to.y); if (d <= best) { best = d; src = t; f = q; } } }
    const R = src ? cutRoute(this.way(src, m.from), 1, f) : this.way(m.from, m.to);
    this.cuts.set(m.id, { key, R });
    return R;
  }

  // een lijn die over heuvels en dalen loopt (Path2D), met haar begin en einde voor de pijlpunt
  routePath(R, key) {
    let r = this.routes.get(key);
    if (r) return r;
    if (this.routes.size > 60) this.routes.clear();
    const pts = R.pts.map((p) => { const w = toWorld(p.x, p.y); return [w.x, w.y - this.hAt(p.x, p.y) - 1]; });
    const n = pts.length - 1;
    // zacht maken: geen hoekjes op de bergkam
    for (let q = 0; q < 2; q++) for (let i = 1; i < n; i++) pts[i][1] = (pts[i - 1][1] + pts[i][1] * 2 + pts[i + 1][1]) / 4;
    const path = new Path2D(); path.moveTo(...pts[0]);
    for (let i = 1; i < n; i++) path.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    path.lineTo(...pts[n]);
    const at = Math.min(n, 3); // de richting van de pijlpunt over een paar punten
    r = { path, a: pts[0], a1: pts[at], b: pts[n], b1: pts[n - at] };
    this.routes.set(key, r);
    return r;
  }

  drawRoute(ctx, m, t) {
    const hostile = !m.ally; const back = m.status === 'back';
    const r = this.routePath(this.marchWay(m), `${m.id}|${m.from.x},${m.from.y}|${m.to.x},${m.to.y}`);
    const col = hostile ? '#ff4a35' : (m.own ? '#ffe08a' : this.teamColor(m.teamId));
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(30,20,8,0.42)'; ctx.lineWidth = 3.4; ctx.stroke(r.path);
    ctx.strokeStyle = col; ctx.globalAlpha = hostile ? 0.75 + Math.sin(t * 0.006) * 0.25 : 0.95;
    ctx.lineWidth = hostile ? 2 : 1.6; ctx.setLineDash([5, 5.5]); ctx.lineDashOffset = -t * 0.012 * (back ? -1 : 1);
    ctx.stroke(r.path); ctx.setLineDash([]);
    const [e, f] = back ? [r.a, r.a1] : [r.b, r.b1];
    const an = Math.atan2(e[1] - f[1], e[0] - f[0]);
    ctx.translate(e[0], e[1]); ctx.rotate(an); ctx.translate(-9, 0);
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4.6); ctx.lineTo(-1.5, 0); ctx.lineTo(-4, 4.6); ctx.closePath();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(30,20,8,0.6)'; ctx.stroke(); ctx.fillStyle = col; ctx.fill();
    ctx.restore();
  }

  // Een paar vissersboten en handelsschepen die traag rond het eiland varen (enkel sfeer)
  drawShips(ctx, t, layer) {
    const z = this.size; const o = 4.4; const per = 4 * (z + 2 * o);
    for (let k = 0; k < (FX.LOW_POWER ? 3 : 5); k++) {
      const dir = k % 2 ? 1 : -1; const v = 0.00006 + k * 0.000009;
      let d = ((t * v * dir + k * per * 0.21) % per + per) % per; const L = z + 2 * o; const side = Math.floor(d / L); d -= side * L;
      const wob = Math.sin(d * 0.35 + k * 2) * 0.7;
      const [gx, gy] = side === 0 ? [-o + d, -o + wob] : side === 1 ? [z + o + wob, -o + d] : side === 2 ? [z + o - d, z + o + wob] : [-o + wob, z + o - d];
      if ((gx + gy < z) !== (layer === 'back')) continue;
      const p = toWorld(gx, gy); const V = this.view;
      if (p.x < V.x0 - 40 || p.x > V.x1 + 40 || p.y < V.y0 - 40 || p.y > V.y1 + 40) continue;
      const vx = [[1, 1], [-1, 1], [-1, -1], [1, -1]][side]; const sx = vx[0] * dir; const sy = vx[1] * dir;
      const y = p.y + Math.sin(t * 0.0021 + k * 1.7) * 0.7;
      // kielzog
      ctx.save(); ctx.strokeStyle = 'rgba(232,244,246,0.5)'; ctx.lineCap = 'round';
      for (let q = 1; q <= 4; q++) { ctx.globalAlpha = 0.5 - q * 0.1; ctx.lineWidth = 0.9; for (const w of [-1, 1]) { ctx.beginPath(); ctx.moveTo(p.x - sx * q * 6, p.y - sy * q * 3 + w * q * 1.1); ctx.lineTo(p.x - sx * (q * 6 + 4), p.y - sy * (q * 3 + 2) + w * (q * 1.1 + 0.8)); ctx.stroke(); } }
      ctx.translate(p.x, y); if (side & 1) ctx.scale(-1, 1); // het model ligt langs de x-as
      ctx.globalAlpha = 1; A.prop3d(ctx, 'boat', (k % 3) * 2 + 1, 0, 0, 0.72);
      ctx.restore();
    }
  }

  // de samengestelde 3D-stad (worldtown.js), of null zolang de beelden nog niet klaar zijn
  miniOf(tw) { return WT.mini(tw, this.cam.zoom * this.cam.dpr); }

  marchPos(m, now) {
    // plaats op de weg, met de richting op het scherm (vx, vy) en waar de figuren naar kijken (face)
    const at = (R, f, back) => {
      const q = alongRoute(R, f); const dx = back ? -q.dx : q.dx; const dy = back ? -q.dy : q.dy;
      const face = FIG.octant(dx, dy, m._face); Object.defineProperty(m, '_face', { value: face, configurable: true, enumerable: false });
      const ex = (dx - dy) * 2; const ey = dx + dy; const el = Math.hypot(ex, ey) || 1;
      return { gx: q.x, gy: q.y, dir: FIG.sideOf(face), face, vx: ex / el, vy: ey / el };
    };
    // een aanval die onderweg een open veldslag uitvecht, staat stil op het slagveld (waar de onderschepping naartoe ging)
    if (m.status === 'battle' && m.kind === 'attack') {
      const ic = this.marches.find((x) => x.kind === 'intercept' && x.to.kind === 'march' && x.to.id === m.id && x.status === 'battle');
      const f = ic ? lineFrac(m.from, m.to, ic.to) : null;
      if (f != null) return at(this.marchWay(m), f, false);
    }
    const p = Math.min(1, Math.max(0, (now - m.departAt) / Math.max(1, m.arriveAt - m.departAt)));
    const back = m.status === 'back';
    return at(this.marchWay(m), back ? 1 - p : p, back);
  }

  drawMarch(ctx, m, pos, t) {
    const w = toWorld(pos.gx, pos.gy);
    const y = w.y - this.hAt(pos.gx, pos.gy);
    const col = m.ally ? this.teamColor(m.teamId) : '#d63a2f';
    const ph = t * 0.0075; // rustige marspas
    ctx.save();
    ctx.translate(w.x, y);
    if (pos.dir < 0) ctx.scale(-1, 1);
    // de stoet wordt gespiegeld als ze naar links trekt: de figuren krijgen dan de gespiegelde richting, zodat ze na het
    // spiegelen in de echte richting kijken
    const face = pos.face == null ? undefined : pos.dir < 0 ? FIG.mirrorOct(pos.face) : pos.face;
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
      A.horseman(ctx, 11, 0, { s: 0.5, walking: true, phase: ph, face, body: '#8b6a43', hat: '#d8ae52' });
    } else if (m.kind === 'scout') {
      A.horseman(ctx, 0, 0, { s: 0.6, walking: true, phase: ph, face, team: col, body: '#8a6a43', hat: '#6b4a2b' });
    } else {
      // een kleine stoet: vaandel in het midden, rijen soldaten ervoor en erachter (van een vijand zie je nooit wat hij meeheeft)
      const units = m.units || {};
      const cav = (units.rider || 0) + (units.knight || 0) + (units.camel || 0);
      const siege = units.ram ? 'ram' : units.catapult ? 'catapult' : units.bombard ? 'bombard' : null;
      // langs de weg (u) en ernaast (v), in schermpixels; ctx is al gespiegeld als de stoet naar links trekt
      const dx = pos.vx * (pos.dir < 0 ? -1 : 1); const dy = pos.vy; const at = (u, v) => [dx * u - dy * v * 1.6, dy * u + dx * v * 0.62];
      const list = [];
      const foot = (u, v, k) => list.push({ p: at(u, v), draw: (x, y) => A.person(ctx, x, y, { s: 0.6, walking: true, phase: ph + k, face, team: col, body: k % 2 ? '#5b6b85' : '#7b5a3a', helmet: k % 2 ? '#aab1bb' : '#8e959f', weapon: k % 2 ? 'sword' : 'spear', shield: k % 2 === 1 }) });
      const horse = (u, v, k) => list.push({ p: at(u, v), draw: (x, y) => A.horseman(ctx, x, y, { s: 0.58, walking: true, phase: ph + k, face, team: col, body: '#7a2b2b', helmet: '#8e959f', weapon: 'spear' }) });
      if (cav) { horse(13, -3.4, 0); horse(13, 3.4, 1.4); } else { foot(12, -3.2, 1); foot(12, 3.2, 3); }
      foot(5, -3.4, 0); foot(5, 3.4, 2); foot(-6, -3.4, 2); foot(-6, 3.4, 4);
      if (siege) list.push({ p: at(-19, 0), draw: (x, y) => A[siege](ctx, x, y, 0.5, { team: col, walking: true, phase: ph, face }) });
      list.push({ p: at(-0.5, 0), draw: (x, y) => { A.person(ctx, x, y, { s: 0.62, walking: true, phase: ph + 1, face, team: col, body: '#6b2f2a', helmet: '#8e959f' }); A.flag(ctx, x + 1, y - 4, 23, col, t, 0.8); } });
      ctx.fillStyle = 'rgba(16,20,10,0.16)'; ctx.beginPath(); ctx.ellipse(0, 1, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
      list.sort((a, b) => a.p[1] - b.p[1]);
      for (const q of list) q.draw(q.p[0], q.p[1]);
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
      ctx.beginPath(); ctx.arc(0, 0, 1.95, 0, Math.PI * 2);
      ctx.strokeStyle = sel ? `rgba(255,226,120,${pulse + 0.35})` : 'rgba(255,240,180,0.6)';
      ctx.lineWidth = sel ? 0.13 : 0.07; ctx.stroke();
      ctx.restore();
    }
    const m3 = this.miniOf(tw);
    if (m3) {
      ctx.drawImage(m3.cv, p.x + m3.x, p.y + m3.y, m3.w, m3.h);
      if (m3.smoke) A.smoke(ctx, p.x + m3.smoke[0], p.y + m3.smoke[1], t, tw.id, 0.4);
      A.flag(ctx, p.x + m3.flag[0], p.y + m3.flag[1], 12, col, t + tw.id * 500, 0.75, A.civEmb(tw.civ));
      return;
    }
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
    const rich = g.loot >= 3.5 ? 3 : g.loot >= 2 ? 2 : g.loot >= 1.5 ? 1 : 0;
    // het 3D-kamp: groter met zijn niveau en zijn groei; rovers rond het vuur, de buit ernaast, een doodskopvlag
    const s3 = (0.21 + c.level * 0.022) * (1 + (g.troops - 1) * 0.12);
    const inside = () => {
      A.fire(ctx, p.x - 1, p.y + 1, s3 * 1.5, t + c.id * 300, this.cam.zoom * this.cam.dpr < 1.6);
      if (this.cam.zoom > 0.8) for (let i = 0; i < Math.min(4, 1 + Math.ceil(c.level / 2)); i++) { const [dx, dy] = [[-30, 10], [26, 12], [6, 22], [34, -8]][i]; A.person(ctx, p.x + dx * s3, p.y + dy * s3, { s: 0.5, body: i % 2 ? '#4f3a2a' : '#5b4636', weapon: i % 2 ? 'spear' : 'sword', barb: true, skin: 1 + (i % 3), face: FIG.octantScreen(-dx, -dy) }); }
      if (rich) A.lootPile(ctx, p.x + 30 * s3, p.y + 6 * s3, 0.55 + rich * 0.1, rich, t + c.id * 500);
    };
    if (WT.camp(ctx, p.x, p.y, s3, inside)) {
      if (c.healAt && c.healAt > now) A.smoke(ctx, p.x - 4, p.y - 6, t, c.id, 0.6);
      const fx = p.x - 48 * s3; const fy = p.y - 2; const fh = 15 + c.level;
      A.flag(ctx, fx, fy, fh, '#1d1a1a', t + c.id * 90, 0.72);
      ctx.fillStyle = '#efe9dc'; ctx.beginPath(); ctx.arc(fx + 4.6, fy - fh + 3.4, 1.15, 0, 7); ctx.fill();
      return;
    }
    // (nog niet geladen: de getekende versie) extra tenten: één per halve keer groter (hooguit 3), achteraan en opzij
    const extra = Math.min(3, Math.floor((g.troops - 1) / 0.5 + 1e-6));
    const spots = [[-15, -8, 0.5], [14, -10, 0.5], [-2, -12, 0.55]];
    for (let i = 0; i < extra; i++) A.tent(ctx, p.x + spots[i][0], p.y + spots[i][1], spots[i][2], dark);
    A.tent(ctx, p.x - 8, p.y - 3, 0.62, col);
    A.tent(ctx, p.x + 7, p.y - 4, 0.55, col);
    if (c.level >= 3) A.tent(ctx, p.x, p.y + 4, 0.7, dark);
    // de buit: groter naarmate het kamp rijker wordt (x2, x3,5)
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
    ctx.restore();
    const m3 = WT.mini({ key: `heuvel${h.id}`, id: h.id, age: 5, wall: 5, monument: 5, buildings: 40, civ: h.civ }, this.cam.zoom * this.cam.dpr, 1.3);
    if (m3) {
      ctx.drawImage(m3.cv, p.x + m3.x, p.y + m3.y, m3.w, m3.h);
      A.flag(ctx, p.x + m3.flag[0], p.y + m3.flag[1], 18, col, t, 0.95);
      this.hillTop = -m3.top;
      this.drawCrown(ctx, p.x, p.y + m3.top - 16 + Math.sin(t * 0.002) * 2, 1, t);
      return;
    }
    ctx.save(); ctx.translate(p.x, p.y); ctx.transform(WTW / 2, WTH / 2, -WTW / 2, WTH / 2, 0, 0);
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
    const m3 = this.miniOf(tw); const y0 = p.y - (m3 ? Math.max(30, -m3.top * 0.9) : 34);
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
    const R = this.way(mv.from, mv.to); // over de wegen, zoals een leger
    ctx.save(); ctx.translate(0, -11);
    ctx.strokeStyle = 'rgba(242,194,48,0.55)'; ctx.lineWidth = 1.4; ctx.setLineDash([2, 5]); ctx.lineDashOffset = -t * 0.02;
    ctx.stroke(this.routePath(R, `r${mv.id}|${mv.from.x},${mv.from.y}|${mv.to.x},${mv.to.y}`).path);
    ctx.restore();
    for (let i = 5; i >= 0; i--) {
      const q = alongRoute(R, f - i * 0.012); const w = toWorld(q.x, q.y);
      const x = w.x; const y = w.y - this.hAt(q.x, q.y) - 16 + Math.sin(t * 0.004 - i) * 2;
      if (i) this.sparkle(ctx, x + Math.sin(t * 0.01 + i) * 3, y + Math.cos(t * 0.008 + i) * 2, 2.2 - i * 0.25, 0.85 - i * 0.1);
      else { FX.drawGlow(ctx, x, y, 28, FX.WARM, 0.9); this.relicIcon(ctx, x, y + 2, 1.25); }
    }
  }

  drawHillLabel(ctx, h, now) {
    const p = this.townPos(h);
    const s = this.cam.worldToScreen(p.x, p.y - (this.hillTop || 56) - 28);
    const col = h.teamId ? this.teamColor(h.teamId) : '#9a8a6a';
    const left = h.endAt ? Math.max(0, h.endAt - now) : 0;
    const hh = Math.floor(left / 3600000); const mm = Math.floor((left % 3600000) / 60000);
    const sub = h.bot ? 'De Wachters' : h.king ? `Koning ${h.king.name}${h.endAt ? ` · nog ${hh}u ${String(mm).padStart(2, '0')}m` : ''}` : 'Leeg: wie eerst aankomt, wordt koning';
    this.label(ctx, s.x, s.y, `${h.name}`, sub, col, true);
  }

  // naambord: perkament met een houten rand en het schild van de clan
  label(ctx, x, y, text, sub, color, strong) {
    ctx.font = `${strong ? 700 : 600} 12px "Inter", system-ui, sans-serif`;
    const tw = ctx.measureText(text).width;
    if (sub) ctx.font = '500 10.5px "Inter", system-ui, sans-serif';
    const w = Math.max(tw, sub ? ctx.measureText(sub).width : 0) + 32;
    const h = sub ? 32 : 20;
    // niet over een ander bord heen: een eindje hoger
    for (let k = 0; k < 4; k++) {
      const hit = (this.plates || []).find((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 2 && y > q.y - q.h - 2 && y - h < q.y + 2);
      if (!hit) break;
      y = hit.y - hit.h - 4;
    }
    if (this.plates) this.plates.push({ x, y, w, h });
    const x0 = Math.round(x - w / 2); const y0 = Math.round(y - h);
    ctx.fillStyle = 'rgba(20,12,4,0.3)'; ctx.beginPath(); ctx.roundRect(x0 + 1, y0 + 2.5, w, h, 5); ctx.fill();
    const g = ctx.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, '#f8ecce'); g.addColorStop(1, '#e2cb9c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 5); ctx.fill();
    ctx.strokeStyle = strong ? '#b8862c' : '#6b4a26'; ctx.lineWidth = strong ? 2 : 1.4; ctx.stroke();
    // schildje
    const sx = x0 + 12; const sy = y0 + h / 2; const r = sub ? 6.4 : 5.4;
    ctx.beginPath(); ctx.moveTo(sx - r, sy - r); ctx.lineTo(sx + r, sy - r); ctx.lineTo(sx + r, sy + r * 0.2); ctx.quadraticCurveTo(sx + r * 0.8, sy + r * 0.9, sx, sy + r * 1.35); ctx.quadraticCurveTo(sx - r * 0.8, sy + r * 0.9, sx - r, sy + r * 0.2); ctx.closePath();
    ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = '#4a3216'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(sx - r + 1, sy - r + 1, r - 1, r * 1.5);
    ctx.fillStyle = '#38240e'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = `${strong ? 700 : 600} 12px "Inter", system-ui, sans-serif`;
    ctx.fillText(text, x0 + 24, y0 + 14);
    if (sub) { ctx.font = '500 10.5px "Inter", system-ui, sans-serif'; ctx.fillStyle = '#6a5030'; ctx.fillText(sub, x0 + 24, y0 + 26); }
  }

  drawTownLabel(ctx, tw, now) {
    const p = this.townPos(tw); const m3 = this.miniOf(tw);
    const s = this.cam.worldToScreen(p.x, p.y - (m3 ? Math.max(34, -m3.top) + 10 : 44));
    const col = this.teamColor(tw.teamId);
    const mine = tw.id === this.myTownId;
    const sel = this.selected && this.selected.kind === 'town' && this.selected.obj.id === tw.id;
    if (this.cam.zoom < 0.6 && !mine && !sel) return;
    const peace = (now < (tw.peaceEnd || 0) ? ' · vrede' : '') + (tw.vassal && (!tw.vassal.until || tw.vassal.until > now) ? ` · vazal van ${tw.vassal.lname}` : '');
    const sub = this.cam.zoom > 0.9 || sel ? `${tw.player}${tw.bot ? ` (computer${tw.botTier ? `, ${tw.botTier}` : ''})` : ''} · ${tw.score} ptn${peace}${tw.online ? ' · online' : ''}` : null;
    this.label(ctx, s.x, s.y, tw.name, sub, col, mine);
  }

  drawCampLabel(ctx, c, now) {
    const p = this.townPos(c);
    const s = this.cam.worldToScreen(p.x, p.y - 26);
    const g = this.campGrow(c, now);
    const young = g.days * 24 < CAMP.newHours;
    const grow = g.troops > 1.05 ? ` · ×${(Math.round(g.troops * 10) / 10).toString().replace('.', ',')}` : '';
    const sel = this.selected && this.selected.kind === 'camp' && this.selected.obj.id === c.id;
    const hov = this.hover && this.hover.kind === 'camp' && this.hover.obj.id === c.id;
    if (this.cam.zoom < 1.45 && !sel && !hov) { // van ver: enkel een zegel met het niveau (gouden rand = rijk, groen puntje = nieuw)
      const y = s.y - 2; const r = 8;
      ctx.fillStyle = 'rgba(20,10,4,0.35)'; ctx.beginPath(); ctx.arc(s.x + 0.6, y + 1.6, r + 0.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#7c2219'; ctx.beginPath(); ctx.arc(s.x, y, r, 0, 7); ctx.fill();
      ctx.strokeStyle = g.loot >= 3.5 ? '#ffd257' : g.loot >= 2 ? '#d9a43a' : '#3c1510'; ctx.lineWidth = g.loot >= 2 ? 2 : 1.4; ctx.stroke();
      ctx.font = '700 10.5px "Inter", system-ui, sans-serif'; ctx.fillStyle = '#ffeccd'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(c.level, s.x, y + 3.8);
      if (young) { ctx.fillStyle = '#7fd05a'; ctx.strokeStyle = '#21400f'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(s.x + 6.5, y - 6, 2.7, 0, 7); ctx.fill(); ctx.stroke(); }
      return;
    }
    const txt = `${young ? 'Nieuw · ' : ''}Rovers · niv. ${c.level}${grow}`;
    ctx.font = '600 10.5px "Inter", system-ui, sans-serif';
    const w = ctx.measureText(txt).width + 10;
    // hoe rijker, hoe meer goud in het label
    ctx.fillStyle = young ? 'rgba(40,90,40,0.78)' : g.loot >= 3.5 ? 'rgba(120,80,10,0.82)' : 'rgba(70,20,15,0.72)';
    ctx.beginPath(); ctx.roundRect(s.x - w / 2, s.y - 14, w, 15, 5); ctx.fill();
    ctx.fillStyle = '#f6e7d0'; ctx.textAlign = 'center'; ctx.fillText(txt, s.x, s.y - 3);
  }
}
