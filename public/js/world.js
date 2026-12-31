// Isometrische wereldkaart met terrein, steden, roverskampen en legers onderweg.
import * as A from './art.js';
import * as FX from './fx.js';
import { Camera, isoFns, lastInput } from './iso.js';
import { generateTerrain, isBuildable } from '../shared/worldgen.js';
import { roverGrowth, CAMP, QUEST, RES, SITE_DONE, questStage, questPart, questPile } from '../shared/rules.js';
import { bakeWorldGen, drawOcean, drawSurf, tree3, WTW, WTH } from './worldmap.js';
import * as WT from './worldtown.js';
import * as CL from './canvasloss.js';
import * as FIG from './figures.js';
import * as S3 from './sprite3d.js';
import { hideV } from './xmasui.js';
import { shipV, SAIL } from './boats3d.js';
import { roadNetGen, alongRoute, cutRoute, lineFrac, shownPart } from './roads.js';
import { makePath } from './motion.js';
import { TITLES, isLegend, withTitle } from '../shared/titles.js';
import * as RL from './routelanes.js';
import { SeaLife } from './wildlife.js';

export { WTW, WTH };
const { toWorld, toGrid } = isoFns(WTW, WTH);
const TOWN_EDGE = 1.9; // rand van een stad (tegels vanaf haar midden): daar vertrekken legers en komen ze aan
const LANE = 7.5; // afstand tussen twee stroken (kaartpixels)
// Het Koninklijke Bouwwerk: schaal van het 3D-model, waar de stapels liggen (tegels vanaf het midden, volgorde van RES) en wie wat naar
// de trappen draagt: [van, naar, lading, kleur van de kiel]
const XMAS_K = 0.5; // schaal van de schuilplaats (kerstverhaal)
const SITE_K = 0.47; const SITE_R = 2.4; // (SITE_R = straal van de cirkel)
const SITE_PILES = [[1.75, -0.9], [-0.9, 1.75], [0.62, 1.85], [1.85, 0.62]];
const SITE_CREW = [[[-0.62, 1.85], [0.06, 1.44], 'wood', '#7b5a3a'], [[1.85, 0.4], [1.44, 0.03], 'gold', '#5b6b85'], [[0.4, 1.88], [0.03, 1.46], 'stone', '#6b7a4a'], [[1.88, -0.62], [1.44, -0.06], 'food', '#8a4a3a']];

// Gaten om uit te knippen ([x0, y0, x1, y1, ...]) in groepjes die elkaar niet raken: twee gaten die elkaar in één 'evenodd'-knip
// overlappen, heffen elkaar daar op (en dan liep de lijn 's nachts toch over een leger of een stad).
export function apart(holes) {
  const sets = [];
  for (const q of holes) {
    const set = sets.find((l) => l.every((o) => q[0] >= o[2] || q[2] <= o[0] || q[1] >= o[3] || q[3] <= o[1]));
    if (set) set.push(q); else sets.push([q]);
  }
  return sets;
}

// bladgoud op het naambord van wie een legendarische titel draagt
const GOLD = [[0, '#fff3b8'], [0.28, '#f3c845'], [0.45, '#fff6c9'], [0.62, '#f0bf3a'], [1, '#c98a15']];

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
    this.quests = []; this.questMarches = []; // clanuitdagingen (setQuests)
    this.siteSt = new Map(); this.siteUp = null; // bouwfase van elk bouwwerk, en waar er net een bij kwam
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
    this.lines = null; this.lineOf = new Map(); this.focus = null;
    this.net = null; this.ways = new Map(); this.cuts = new Map(); // wegennet en de weg van elk leger (roads.js)
    this.particles = new FX.Particles(FX.LOW_POWER ? 150 : 300);
    this.life = new SeaLife(this, toWorld, (x, y) => { const g = toGrid(x, y); return { x: g.gx, y: g.gy }; }); // meeuwen, trekvogels, dolfijnen, een walvis
    this.shipAt = [];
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
    const key = [...data.towns.map((t) => `${t.x},${t.y}`), ...this.places().map((c) => `${c.x},${c.y}`), this.hill ? `h${this.hill.x},${this.hill.y}` : ''].join('|');
    if (key !== this.bakedKey) { this.bakedKey = key; if (background || this.bakeInfo) this.bakeLater(); else this.bake(); } // is er al een kaart (bv. een kamp verdween), dan op de achtergrond: geen hapering
    if (this.selected && this.selected.kind === 'hill') {
      this.selected = this.hill && this.hill.id === this.selected.obj.id ? { kind: 'hill', obj: this.hill } : null;
    } else if (this.selected && this.selected.kind !== 'march' && this.selected.kind !== 'quest') {
      const s = this.selected;
      const list = s.kind === 'town' ? this.towns : this.camps;
      const found = list.find((x) => x.id === s.obj.id);
      if (found) this.selected = { kind: s.kind, obj: found };
    }
  }

  // Clanuitdagingen: het bouwwerk en het veld (een plek op de kaart), de afgewerkte bouwwerken, en de Koninklijke Karavaan (rijdt zoals
  // een leger). q = app.data.quests. Elke clan ziet haar eigen bouwwerk groeien (q.got): dat van een andere clan kent de browser niet.
  setQuests(q) {
    const cur = (q && q.cur) || [];
    this.quests = [...cur.filter((x) => x.kind !== 'convoy'), ...((q && q.built) || [])];
    for (const x of this.quests) { // een fase verder dan daarnet: stof rond de bouwplaats
      if (x.kind !== 'site') continue;
      const st = this.siteStage(x); const old = this.siteSt.get(x.id);
      if (old != null && st > old) this.siteUp = { id: x.id, until: performance.now() + 2600 };
      this.siteSt.set(x.id, st);
      if (!S3.busy()) S3.getProp('royal', st); // alvast klaarzetten, ook als je nog in je stad bent
    }
    this.questMarches = [];
    for (const x of cur) {
      const name = QUEST.kinds[x.kind].name;
      if (x.kind === 'convoy') {
        this.questMarches.push({
          id: -x.id, kind: 'royal', status: 'out', own: false, ally: true, player: name, teamId: 0, from: { ...x.from, kind: 'point' }, to: { ...x.to, kind: 'quest', id: x.id, name }, units: x.units, res: x.res,
          departAt: x.dep || x.startAt, arriveAt: x.arr || x.startAt + QUEST.convoy.rideMs,
        });
      }
    }
    if (this.selected && this.selected.kind === 'quest') { const f = this.quests.find((x) => x.id === this.selected.obj.id); this.selected = f ? { kind: 'quest', obj: f } : null; }
  }

  // het kerstverhaal: de schuilplaats van onze clan (app.data.xmas, xmas.js op de server)
  setXmas(x) {
    this.xmas = x && x.x != null && x.status !== 'lost' && !(x.status === 'done' && Date.now() - x.at > 4 * 86400000) ? /* (hij blijft nog vier dagen feesten) */ { ...x, v: hideV(x) } : null;
    if (this.selected && this.selected.kind === 'xmas') this.selected = this.xmas ? { kind: 'xmas', obj: this.xmas } : null;
    if (this.xmas && !S3.busy()) S3.getProp('xhide', this.xmas.v); // alvast klaarzetten
  }
  selectXmas() { if (this.xmas) { this.centerOnTile(this.xmas.x, this.xmas.y); this.selected = { kind: 'xmas', obj: this.xmas }; } }

  drawXmas(ctx, x, t) {
    const p = this.townPos(x); const sel = this.selected && this.selected.kind === 'xmas'; const pulse = 0.5 + Math.sin(t * 0.003) * 0.25; const done = x.status === 'done';
    ctx.save(); ctx.translate(p.x, p.y); ctx.transform(WTW / 2, WTH / 2, -WTW / 2, WTH / 2, 0, 0);
    const g = ctx.createRadialGradient(0, 0, 0.4, 0, 0, 2.5); g.addColorStop(0, 'rgba(240,247,253,0.95)'); g.addColorStop(0.55, 'rgba(236,244,251,0.6)'); g.addColorStop(1, 'rgba(236,244,251,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
    if ((!done || sel) && !this.stil) { ctx.setLineDash([0.22, 0.14]); ctx.lineDashOffset = -t * 0.0003; ctx.strokeStyle = sel ? `rgba(255,255,255,${0.7 + pulse * 0.3})` : 'rgba(192,40,47,0.9)'; ctx.lineWidth = 0.08; ctx.beginPath(); ctx.arc(0, 0, 1.75, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
    ctx.restore();
    if (!A.prop3d(ctx, 'xhide', x.v, p.x, p.y, XMAS_K)) { [[-20, -6], [18, -8], [0, 8]].forEach(([a, b], i) => A.tent(ctx, p.x + a, p.y + b, 0.6 - i * 0.05, '#7d5f43')); }
    if (!done) A.smoke(ctx, p.x + 12, p.y - 8, t, 5, 0.5); else if (Math.random() < 0.08) this.particles.sparkle(p.x - 20 + Math.random() * 40, p.y - 20 - Math.random() * 20, 1);
  }

  selectQuest(q, now) {
    const m = this.questMarches.find((x) => x.id === -q.id);
    if (m) { const p = this.marchPos(m, now); this.centerOnTile(Math.floor(p.gx), Math.floor(p.gy)); this.selected = { kind: 'march', obj: m }; return; }
    this.centerOnTile(q.x, q.y); this.selected = { kind: 'quest', obj: this.quests.find((x) => x.id === q.id) || q };
  }

  setMarches(marches) {
    this.marches = [...(marches || []), ...this.questMarches];
    if (this.ways && this.ways.size > 90) { const use = new Set(this.marches.map((m) => `${m.from.x},${m.from.y}|${m.to.x},${m.to.y}`)); for (const k of this.ways.keys()) if (!use.has(k) && !k.startsWith('royal')) this.ways.delete(k); }
    if (this.cuts && this.cuts.size > 20) { const ids = new Set(this.marches.map((m) => m.id)); for (const k of this.cuts.keys()) if (!ids.has(k)) this.cuts.delete(k); }
    // een aangetikt leger: de nieuwste stand (of loslaten als het er niet meer is)
    if (this.selected && this.selected.kind === 'march') {
      const m = this.marches.find((x) => x.id === this.selected.obj.id);
      this.selected = m ? { kind: 'march', obj: m } : null;
    }
  }

  // plekken waar een pad naartoe loopt: de roverskampen, en het bouwwerk of het veld van een clanuitdaging
  places() { return [...this.camps, ...(this.xmas ? [{ id: -5000 - this.xmas.id, x: this.xmas.x, y: this.xmas.y }] : []), ...this.quests.map((q) => ({ id: -1000 - q.id, x: q.x, y: q.y }))]; }

  bakeGen() {
    const small = window.innerWidth < 800;
    return bakeWorldGen({
      seed: this.seed, size: this.size, tiles: this.terrain.tiles, towns: this.towns, camps: this.places(), hill: this.hill,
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
      if (document.body.classList.contains('in-battle')) { setTimeout(step, 1000); return; } // een live slag heeft alle rekentijd nodig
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
    this.routes = new Map(); this.linesFor = null;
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
      const pos = this.marchAt(m, now);
      if (!pos) continue;
      const s = this.cam.worldToScreen(pos.x, pos.y - 8);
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
    for (const q of this.quests) {
      const p = this.townPos(q); const s = this.cam.worldToScreen(p.x, p.y - 12);
      const d = Math.hypot(s.x - sx, s.y - sy) / Math.max(0.6, this.cam.zoom) - 8;
      if (d < bd) { bd = d; best = { kind: 'quest', obj: q }; }
    }
    if (this.xmas) {
      const p = this.townPos(this.xmas); const s = this.cam.worldToScreen(p.x, p.y - 12);
      const d = Math.hypot(s.x - sx, s.y - sy) / Math.max(0.6, this.cam.zoom) - 8;
      if (d < bd) { bd = d; best = { kind: 'xmas', obj: this.xmas }; }
    }
    return best || this.pickLine(sx, sy, now);
  }

  // op de lijn van een leger getikt: het leger van die lijn dat het dichtst bij de tik staat
  pickLine(sx, sy, now) {
    if (!this.bakeInfo) return null;
    const c = this.cam.screenToWorld(sx, sy); let bd = 9 / this.cam.zoom; let line = null;
    for (const l of this.linesNow()) {
      const { pts } = this.routePath(l, this.laneK());
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1]; const dx = pts[i][0] - ax; const dy = pts[i][1] - ay;
        const f = Math.min(1, Math.max(0, ((c.x - ax) * dx + (c.y - ay) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(ax + dx * f - c.x, ay + dy * f - c.y);
        if (d < bd) { bd = d; line = l; }
      }
    }
    if (!line) return null;
    const far = (m) => { const p = this.marchAt(m, now); return p ? Math.hypot(p.x - c.x, p.y - c.y) : Infinity; };
    return { kind: 'march', obj: line.list.reduce((a, m) => (far(m) < far(a) ? m : a)) };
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
    this.clouds.update(dt);
    cam.apply(ctx);
    const bk = this.bakeInfo;
    // wat is er in beeld (wereldpixels)?
    const c0 = cam.screenToWorld(0, 0); const c1 = cam.screenToWorld(this.canvas.width / cam.dpr, this.canvas.height / cam.dpr);
    const V = this.view = { x0: c0.x - 4, y0: c0.y - 4, x1: c1.x + 4, y1: c1.y + 4 };
    const inV = (x, y, m) => x > V.x0 - m && x < V.x1 + m && y > V.y0 - m && y < V.y1 + m;
    const low = FX.LOW_POWER;
    drawOcean(ctx, t, V.x0, V.y0, V.x1, V.y1, low, cam.zoom * cam.dpr);
    this.drawShips(ctx, t, 'back');
    ctx.drawImage(bk.cv, bk.ox, bk.oy, bk.W, bk.H);

    // golven die naar de kust rollen en er breken
    drawSurf(ctx, bk.waves, t, V, cam.zoom * cam.dpr, low);
    this.life.update(dt, t, V, cam.zoom * cam.dpr, night);
    this.life.drawSea(ctx);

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
    this.drawLines(ctx, t);
    this.clouds.drawShadows(ctx, 0.14 * (1 - night * 0.8));

    const items = [];
    const seen = (o, m) => { const p = this.townPos(o); return inV(p.x, p.y, m); };
    for (const tw of this.towns) if (seen(tw, 110)) items.push({ d: tw.x + tw.y, kind: 'town', o: tw });
    for (const c of this.camps) if (seen(c, 60)) items.push({ d: c.x + c.y, kind: 'camp', o: c });
    if (this.hill) items.push({ d: this.hill.x + this.hill.y, kind: 'hill', o: this.hill });
    this.dustT += dt;
    const emit = this.dustT > 260;
    for (const q of this.quests) if (seen(q, 90)) { items.push({ d: q.x + q.y, kind: 'quest', o: q }); if (emit && q.kind === 'site') this.siteDust(q); }
    if (this.xmas && seen(this.xmas, 90)) items.push({ d: this.xmas.x + this.xmas.y, kind: 'xmas', o: this.xmas });
    if (emit) this.dustT = 0;
    for (const m of this.marches) {
      const pos = this.marchAt(m, now);
      if (!pos) continue;
      items.push({ d: pos.gx + pos.gy + pos.oy / WTH, kind: 'march', o: m, pos });
      if (emit && m.kind !== 'trade' && m.kind !== 'tribute') {
        this.particles.dust(pos.x - pos.dir * 8, pos.y + 1, 1);
      }
    }
    items.sort((a, b) => a.d - b.d);
    for (const it of items) {
      if (it.kind === 'town') this.drawTown(ctx, it.o, t);
      else if (it.kind === 'camp') this.drawCamp(ctx, it.o, t, now);
      else if (it.kind === 'hill') this.drawHill(ctx, it.o, t);
      else if (it.kind === 'quest') this.drawQuest(ctx, it.o, t);
      else if (it.kind === 'xmas') this.drawXmas(ctx, it.o, t);
      else this.drawMarch(ctx, it.o, it.pos, t);
    }
    // relikwieën: een gouden glinstering boven steden die er een hebben, en relikwieën die over de kaart reizen
    for (const tw of this.towns) if (this.relicTowns.has(tw.id)) this.drawRelicGlow(ctx, tw, t);
    for (const mv of this.relicMoves) this.drawRelicMove(ctx, mv, t, now);
    this.particles.draw(ctx);
    this.drawShips(ctx, t, 'front');
    this.life.drawAir(ctx, night);

    // nacht: donker maken en dan lichtjes
    FX.applyLight(ctx, this.canvas.width, this.canvas.height, light);
    cam.apply(ctx);
    if (night > 0.05) { this.drawLinesNight(ctx, t, night, now); this.drawNightLights(ctx, t, now, night); }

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
    for (const q of this.quests) if (seen(q, 90)) this.drawQuestLabel(ctx, q, now);
    if (this.xmas && seen(this.xmas, 90)) { const x = this.xmas; const p = this.townPos(x); const s = this.cam.worldToScreen(p.x, p.y - 46); this.label(ctx, s.x, s.y, x.status === 'done' ? 'De Kerstman is vrij!' : 'Schuilplaats van Grimbaard', x.status === 'done' ? 'dankzij jullie clan' : x.status === 'cage' ? `${x.crew.filter((c) => c.lock).length} van ${x.crew.length} sloten open` : `${Object.values(x.units || {}).reduce((a, b) => a + b, 0)} kerstbarbaren`, '#c0282f', true); }
    this.drawMarchTags(ctx, now);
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
    for (const q of this.quests) this.questNight(ctx, q, t, night);
    if (this.xmas) { const p = this.townPos(this.xmas); FX.drawGlow(ctx, p.x, p.y - 4, 50, this.xmas.status === 'done' ? FX.WARM : FX.FIRE, night * (0.6 + Math.sin(t * 0.011) * 0.1)); }
    for (const tw of this.towns) if (this.relicTowns.has(tw.id)) { const p = this.townPos(tw); FX.drawGlow(ctx, p.x, p.y - 30, 18, FX.WARM, night * 0.6); }
    for (const m of this.marches) {
      const pos = this.marchAt(m, now);
      if (!pos) continue;
      FX.drawGlow(ctx, pos.x, pos.y - 10, 16, FX.FIRE, night * 0.8);
    }
  }

  // ---------- wegen (roads.js) ----------
  // De server kent enkel vertrek, doel en tijd: 'deel p van de weg'. Welke weg dat is, bepaalt de kaart: over de wegen en paden,
  // rond water en bergen. Een leger dat al onderweg is, houdt zijn weg, ook als er intussen een kamp verdwijnt.
  roadsNow() {
    if (!this.net) { const g = roadNetGen({ tiles: this.terrain.tiles, size: this.size, towns: this.towns, camps: this.places(), hill: this.hill }); for (;;) { const q = g.next(); if (q.done) { this.net = q.value; break; } } }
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
    // een aanval op de Koninklijke Karavaan: naar de plek op haar weg waar ze haar inhalen
    if (m.to.kind === 'quest' && m.kind !== 'royal' && !(Number.isInteger(m.to.x) && Number.isInteger(m.to.y))) return this.chaseWay(m);
    if (m.kind === 'royal') return this.royalWay(m);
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
    const W = src && this.way(src, m.from); // (dezelfde plek als waar het vijandige leger dan getekend wordt: marchPos)
    const R = src ? cutRoute(W, 1, shownPart(W.len, f, TOWN_EDGE, TOWN_EDGE)) : this.way(m.from, m.to);
    this.cuts.set(m.id, { key, R });
    return R;
  }

  // De Koninklijke Karavaan rijdt over de grens tussen de clans, niet over de gewone wegen (die lopen langs de steden): van punt naar
  // punt langs de rechte lijn, telkens rond water en bergen
  royalWay(m) {
    const { from: a, to: b } = m; const key = `royal|${a.x},${a.y}|${b.x},${b.y}`; const old = this.ways.get(key);
    if (old) return old;
    const N = this.size; const L = Math.hypot(b.x - a.x, b.y - a.y); const n = Math.max(1, Math.round(L / 4)); const stops = [a];
    for (let i = 1; i < n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n; const y = a.y + ((b.y - a.y) * i) / n; let best = null; let bd = 3.2;
      for (let j = Math.floor(y) - 3; j <= y + 3; j++) for (let k = Math.floor(x) - 3; k <= x + 3; k++) { const d = Math.hypot(k - x, j - y); if (d < bd && k > 0 && j > 0 && k < N && j < N && isBuildable(this.terrain.tiles[j * N + k])) { bd = d; best = { x: k, y: j }; } }
      if (best) stops.push(best);
    }
    stops.push(b);
    const net = this.roadsNow(); const pts = [];
    for (let i = 1; i < stops.length; i++) {
      const seg = net.route(stops[i - 1], stops[i]).pts;
      if (i > 1) { // een omweggetje heen en terug naar een tussenpunt: afsnijden waar het heen- en het terugpad elkaar raken
        let cut = null; const M = Math.min(60, pts.length - 2);
        for (let u = 0; u < Math.min(60, seg.length - 2); u++) for (let v = 0; v < M; v++) { const p = pts[pts.length - 1 - v]; if (Math.hypot(p.x - seg[u].x, p.y - seg[u].y) < 0.6 && (!cut || u + v > cut[0] + cut[1])) cut = [u, v]; }
        if (cut) { pts.length -= cut[1]; seg.splice(0, cut[0] + 1); }
      }
      pts.push(...seg);
    }
    const R = makePath(pts); this.ways.set(key, R);
    return R;
  }

  // De server rekent het punt op de rechte lijn van de stoet (chasePlan in battle.js); hetzelfde deel van haar echte weg is waar het gebeurt.
  chaseWay(m) {
    const key = `${m.to.id}|${m.to.x},${m.to.y}`; const old = this.cuts.get(m.id);
    if (old && old.key === key) return old.R;
    let to = m.to;
    for (const q of this.marches) {
      if (q.kind !== 'royal') continue;
      const f = lineFrac(q.from, q.to, m.to, 0.2); if (f == null) continue;
      const W = this.marchWay(q); const p = alongRoute(W, shownPart(W.len, f, TOWN_EDGE, TOWN_EDGE)); to = { x: p.x - 0.5, y: p.y - 0.5 };
      break;
    }
    const R = this.way(m.from, to);
    this.cuts.set(m.id, { key, R });
    return R;
  }

  // ---------- lijnen van legers: elk een eigen strook en kleur (routelanes.js) ----------
  // Legers van dezelfde speler naar hetzelfde doel vormen samen één lijn. Lopen lijnen over dezelfde weg, dan liggen ze naast
  // elkaar. Enkel opnieuw als er een leger bij komt, wegvalt of omkeert.
  linesNow() {
    const sig = this.marches.map((m) => `${m.id}${m.status[0]}${m.to.x},${m.to.y}`).join('|');
    if (this.lines && this.linesFor === sig && this.linesNet === this.net) return this.lines;
    const old = this.lines || []; const by = new Map();
    for (const m of this.marches) {
      const key = RL.lineKey(m);
      let l = by.get(key);
      if (!l) { l = { key, m, list: [], R: this.marchWay(m), side: !m.ally ? 'foe' : m.own ? 'own' : 'mate', back: m.status === 'back' }; l.cells = RL.cellsOf(l.R); by.set(key, l); }
      l.list.push(m);
    }
    const lines = [...by.values()];
    const lanes = RL.assignLanes(lines, new Map(old.map((l) => [l.key, l.lane])));
    const names = (f) => this.towns.filter(f).sort((a, b) => a.playerId - b.playerId).map((t) => t.player);
    const order = { foe: names((t) => t.teamId !== this.myTeamId), mate: names((t) => t.teamId === this.myTeamId && t.id !== this.myTownId) };
    const cols = RL.lineColors(lines.filter((l) => l.m.kind !== 'royal').map((l) => ({ player: l.m.player, side: l.side })), order, new Map(old.map((l) => [`${l.side}|${l.m.player}`, l.col])));
    this.lineOf = new Map();
    for (const l of lines) { l.lane = lanes.get(l.key); l.col = l.m.kind === 'royal' ? '#ffd24a' : cols.get(`${l.side}|${l.m.player}`); for (const m of l.list) this.lineOf.set(m.id, l); }
    // teruggekeerd eerst (onderaan), dan de eigen kant, aanvallen op ons het laatst (bovenop)
    const rank = (l) => (l.back ? 0 : l.side === 'foe' ? 3 : l.m.kind === 'attack' ? 2 : 1);
    lines.sort((a, b) => rank(a) - rank(b));
    this.lines = lines; this.linesFor = sig; this.linesNet = this.net;
    return lines;
  }

  // de kleur van een leger (ook voor het bolletje in de lijst 'Onderweg')
  lineColor(m) { if (!this.net || !this.marches.some((x) => x.id === m.id)) return null; this.linesNow(); const l = this.lineOf.get(m.id); return l ? l.col : null; }

  // uitgezoomd: stroken verder uit elkaar en lijnen dikker (in stappen, want elke stap heeft zijn eigen bewaarde lijn)
  laneK() { const z = this.cam.zoom; return z >= 1 ? 1 : z >= 0.75 ? 1.3 : z >= 0.55 ? 1.7 : 2.4; }

  // waar tekenen we dit leger? marchPos + zijn strook (ox, oy in kaartpixels)
  marchAt(m, now) {
    const pos = this.marchPos(m, now);
    if (!pos) return null;
    this.linesNow();
    const l = this.lineOf.get(m.id); const w = toWorld(pos.gx, pos.gy); const o = l ? l.lane * LANE * this.laneK() * (l.back ? -1 : 1) : 0; // terug = tegen de lijn in
    pos.ox = -pos.vy * o; pos.oy = pos.vx * o; pos.x = w.x + pos.ox; pos.y = w.y - this.hAt(pos.gx, pos.gy) + pos.oy;
    return pos;
  }

  // de getekende lijn over heuvels en dalen (Path2D), naast de weg volgens haar strook, met een pijlpunt net voor het doel en
  // kleine pijltjes onderweg
  routePath(l, k) {
    const key = `${l.key}|${l.lane}|${k}`;
    let r = this.routes.get(key);
    if (r && r.R === l.R) return r;
    if (this.routes.size > 90) this.routes.clear();
    const { R } = l;
    // de lijn begint en eindigt aan de rand van de stad, niet eronder
    const edge = (o) => (o.kind === 'march' || (o.kind === 'quest' && l.m.kind === 'attack') ? 0 : o.kind === 'camp' ? 0.75 : o.kind === 'xmas' ? 1.4 : 1.75);
    let c0 = 1.2; let c1 = R.len - edge(l.m.to); if (l.back) { c0 = 1.75; c1 = R.len - (edge(l.m.to) ? 1.2 : 0); }
    if (c1 - c0 < 0.6) { c0 = 0; c1 = R.len; }
    const cut = cutRoute(R, c0 / R.len, c1 / R.len);
    let pts = cut.pts.map((p) => { const w = toWorld(p.x, p.y); return [w.x, w.y - this.hAt(p.x, p.y) - 1]; });
    const n = pts.length - 1;
    // zacht maken: geen hoekjes op de bergkam
    for (let q = 0; q < 2; q++) for (let i = 1; i < n; i++) pts[i][1] = (pts[i - 1][1] + pts[i][1] * 2 + pts[i + 1][1]) / 4;
    pts = RL.offsetLine(pts, l.lane * LANE * k);
    const path = new Path2D(); path.moveTo(...pts[0]);
    for (let i = 1; i < n; i++) path.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    path.lineTo(...pts[n]);
    // pijltjes om de ±64 kaartpixels, in de richting waarin het leger stapt
    const marks = []; let d = 0; let next = 40 * k;
    for (let i = 1; i <= n; i++) {
      const dx = pts[i][0] - pts[i - 1][0]; const dy = pts[i][1] - pts[i - 1][1]; const L = Math.hypot(dx, dy); if (!L) continue;
      while (d + L >= next) { const f = (next - d) / L; marks.push([pts[i - 1][0] + dx * f, pts[i - 1][1] + dy * f, Math.atan2(dy, dx) + (l.back ? Math.PI : 0)]); next += 64 * k; }
      d += L;
    }
    while (marks.length && Math.hypot(marks[marks.length - 1][0] - pts[n][0], marks[marks.length - 1][1] - pts[n][1]) < 22 * k) marks.pop();
    const at = Math.min(n, 3); // de richting van de pijlpunt over een paar punten
    r = { R, path, pts, marks, a: pts[0], a1: pts[at], b: pts[n], b1: pts[n - at] };
    this.routes.set(key, r);
    return r;
  }

  // Waar kijkt de speler naar? Een gekozen (of aangewezen) leger, of een gekozen stad: die lijnen blijven fel, de rest wordt vaag.
  // null = alles gewoon.
  focusLines() {
    const h = this.hover && this.hover.kind === 'march' ? this.hover : null; const s = h || this.selected;
    if (!s) return null;
    const set = new Set();
    if (s.kind === 'march') { const l = this.lineOf.get(s.obj.id); if (l) set.add(l); }
    else if (s.kind === 'town' || s.kind === 'hill') for (const l of this.lines) { const at = (q) => q.x === s.obj.x && q.y === s.obj.y; if (at(l.m.from) || at(l.m.to)) set.add(l); }
    return set.size ? set : null;
  }

  drawLines(ctx, t) {
    const lines = this.linesNow(); const k = this.laneK(); const w = 0.75 + k * 0.25 + (k > 1.5 ? 0.35 : 0);
    // zacht uitlichten: de andere lijnen vervagen in 0,2 s (en komen even zacht terug)
    const f1 = this.focusLines(); const dt = Math.min(100, t - (this.focusT || 0)); this.focusT = t;
    this.focusA = Math.min(1, Math.max(0, (this.focusA || 0) + (f1 ? dt : -dt) / 200));
    if (f1) this.focus = f1; else if (!this.focusA) this.focus = null;
    const focus = this.focus; const dim = 1 - 0.84 * this.focusA;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const l of focus ? [...lines.filter((q) => !focus.has(q)), ...focus] : lines) {
      const r = this.routePath(l, k); const on = !focus || focus.has(l); const hot = !!f1 && on; const base = on ? 1 : dim;
      const foe = l.side === 'foe' && !l.back;
      ctx.globalAlpha = base * (l.back ? 0.5 : 1);
      ctx.strokeStyle = 'rgba(26,16,6,0.62)'; ctx.lineWidth = (l.back ? 2.2 : hot ? 5 : 3.9) * w; ctx.stroke(r.path);
      if (!l.back) { ctx.globalAlpha *= 0.42; ctx.strokeStyle = l.col; ctx.lineWidth = (hot ? 3 : 2.2) * w; ctx.stroke(r.path); ctx.globalAlpha = base; } // volle kleur eronder: ook tussen de streepjes herken je ze
      if (foe && on) ctx.globalAlpha = 0.85 + Math.sin(t * 0.006) * 0.15;
      ctx.strokeStyle = l.col; ctx.lineWidth = (l.back ? 1.1 : hot ? 3 : 2.2) * w;
      ctx.setLineDash(l.back ? [1.5 * k, 5 * k] : [6 * k, 5.5 * k]); ctx.lineDashOffset = -t * 0.012 * k * (l.back ? -1 : 1);
      ctx.stroke(r.path); ctx.setLineDash([]);
      // pijltjes onderweg en een grote pijlpunt bij het doel (terug: bij huis)
      this.tips(ctx, l, r, w, hot);
      ctx.globalAlpha = base * (l.back ? 0.6 : 1);
      ctx.lineWidth = 2 * w; ctx.strokeStyle = 'rgba(26,16,6,0.75)'; ctx.stroke(); ctx.fillStyle = l.col; ctx.fill();
      if (hot && !l.back) for (const [q, s] of [[l.m.from, 1.5], [l.m.to, 2]]) { // wie en waarheen: een ring om beide steden
        if (q.kind === 'march' || q.kind === 'quest' || q.kind === 'point') continue;
        const p = this.townPos(q); ctx.globalAlpha = 0.6 + Math.sin(t * 0.005) * 0.25; ctx.strokeStyle = l.col; ctx.lineWidth = 2.4 * w;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, WTW * 0.71 * s, WTH * 0.71 * s, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  }

  tips(ctx, l, r, w, hot) {
    const V = this.view;
    const tip = (x, y, an, s) => { const c = Math.cos(an) * s; const q = Math.sin(an) * s; ctx.moveTo(x + 6 * c, y + 6 * q); ctx.lineTo(x - 4 * c + 4.6 * q, y - 4 * q - 4.6 * c); ctx.lineTo(x - 1.5 * c, y - 1.5 * q); ctx.lineTo(x - 4 * c - 4.6 * q, y - 4 * q + 4.6 * c); ctx.closePath(); };
    const [e, f] = l.back ? [r.a, r.a1] : [r.b, r.b1];
    ctx.beginPath();
    if (!l.back) for (const [x, y, an] of r.marks) if (x > V.x0 && x < V.x1 && y > V.y0 && y < V.y1) tip(x, y, an, 0.62 * w);
    tip(e[0], e[1], Math.atan2(e[1] - f[1], e[0] - f[0]), (l.back ? 0.8 : hot ? 1.5 : 1.2) * w);
  }

  // 's nachts, na de donkere laag: de kleuren van de lijnen nog eens (anders worden roze, paars en rood allemaal even donker).
  // Niet over de legers en de steden zelf: die blijven vrij.
  drawLinesNight(ctx, t, night, now) {
    const k = this.laneK(); const w = 0.75 + k * 0.25 + (k > 1.5 ? 0.35 : 0); const V = this.view;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const holes = []; // [x0, y0, x1, y1, teken]
    for (const m of this.marches) { const p = this.marchAt(m, now); if (p) holes.push([p.x - 21, p.y - 20, p.x + 21, p.y + 6, () => { ctx.moveTo(p.x + 21, p.y - 7); ctx.ellipse(p.x, p.y - 7, 21, 13, 0, 0, Math.PI * 2); }]); }
    // en niet over een stad (ruit van haar muren, met de hoogte van de gebouwen erbij): daar loopt een lijn achter of onder door
    for (const tw of this.hill ? [...this.towns, this.hill] : this.towns) {
      const p = this.townPos(tw); const m = tw === this.hill ? null : this.miniOf(tw); const k = m ? m.k : tw === this.hill ? 0.357 : 0.275; const a = 216 * k; const b = a / 2; const h = 46 * k; // muurring op ±3 tegels (worldtown.js)
      holes.push([p.x - a, p.y - b - h, p.x + a, p.y + b, () => { ctx.moveTo(p.x, p.y - b - h); ctx.lineTo(p.x + a, p.y - h); ctx.lineTo(p.x + a, p.y); ctx.lineTo(p.x, p.y + b); ctx.lineTo(p.x - a, p.y); ctx.lineTo(p.x - a, p.y - h); ctx.closePath(); }]);
    }
    for (const set of apart(holes.filter((q) => q[2] > V.x0 && q[0] < V.x1 && q[3] > V.y0 && q[1] < V.y1))) {
      ctx.beginPath(); ctx.rect(V.x0, V.y0, V.x1 - V.x0, V.y1 - V.y0);
      for (const q of set) q[4]();
      ctx.clip('evenodd');
    }
    for (const l of this.lines || []) {
      const r = this.routePath(l, k); const on = !this.focus || this.focus.has(l);
      ctx.globalAlpha = night * (l.back ? 0.35 : 0.68) * (on ? 1 : 1 - 0.84 * this.focusA);
      ctx.strokeStyle = l.col; ctx.fillStyle = l.col; ctx.lineWidth = (l.back ? 1.1 : 2.2) * w;
      ctx.setLineDash(l.back ? [1.5 * k, 5 * k] : [6 * k, 5.5 * k]); ctx.lineDashOffset = -t * 0.012 * k * (l.back ? -1 : 1);
      ctx.stroke(r.path); ctx.setLineDash([]);
      this.tips(ctx, l, r, w, false); ctx.fill();
    }
    ctx.restore();
  }

  // Bordje bij een leger: wie valt wie aan, en wanneer. Golven van dezelfde speler die vlak bij elkaar lopen, delen er één (×2).
  drawMarchTags(ctx, now) {
    const z = this.cam.zoom; const out = [];
    const who = (t) => { const tw = this.towns.find((q) => q.id === t.id && t.kind !== 'camp' && t.kind !== 'hill' && t.kind !== 'quest' && t.kind !== 'xmas'); return tw ? (tw.id === this.myTownId ? 'jou' : tw.player) : t.name; };
    for (const l of this.lines || []) {
      const near = this.focusA > 0.5 && this.focus && this.focus.has(l); const m0 = l.m;
      if (this.focusA > 0.5 && !near) continue;
      const war = ['attack', 'scout', 'intercept', 'royal'].includes(m0.kind); const fled = l.back && m0.recalled;
      if (!near && (z < 0.6 || !war || m0.to.kind === 'camp' || (l.back && !fled))) continue;
      const list = l.list.map((m) => { const p = this.marchAt(m, now); return p && { m, s: this.cam.worldToScreen(p.x, p.y) }; }).filter(Boolean).sort((a, b) => a.m.arriveAt - b.m.arriveAt);
      while (list.length) {
        const a = list.shift(); let n = 1;
        for (let i = list.length - 1; i >= 0; i--) if (Math.hypot(list[i].s.x - a.s.x, list[i].s.y - a.s.y) < 60) { list.splice(i, 1); n++; }
        const m = a.m; const from = m.own ? 'Jij' : m.player;
        const foe = m.to.kind === 'march' && this.marches.find((q) => q.id === m.to.id); // tegemoet gaan: het leger van wie?
        const to = m.to.kind === 'march' ? (foe ? `leger van ${foe.player}` : 'leger onderweg') : who(m.to);
        const text = m.kind === 'royal' ? m.player : fled ? `${from} trekt zich terug` : `${from} ${l.back ? '←' : '→'} ${to}${n > 1 ? ` ×${n}` : ''}`;
        const left = m.arriveAt - now; const min = Math.max(1, Math.round(left / 60000));
        const sub = l.back || m.status === 'battle' ? (m.status === 'battle' ? 'slag bezig' : '') : z > 0.85 || near ? (min >= 60 ? `${Math.floor(min / 60)}u${String(min % 60).padStart(2, '0')}` : `${min} min`) : '';
        out.push({ l, s: a.s, text: m.own && fled ? 'Je trekt je terug' : text, sub, pr: near ? 0 : l.side === 'foe' ? 1 : 2, t: m.arriveAt });
      }
    }
    out.sort((a, b) => a.pr - b.pr || a.t - b.t);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    for (const q of out.slice(0, 24)) this.marchTag(ctx, q);
  }

  marchTag(ctx, { l, s, text, sub }) {
    ctx.font = '700 11px "Inter", system-ui, sans-serif'; const w1 = ctx.measureText(text).width;
    ctx.font = '500 10.5px "Inter", system-ui, sans-serif'; const w = w1 + (sub ? ctx.measureText(sub).width + 6 : 0) + 16; const h = 17;
    const up = 26 * Math.max(0.7, this.cam.zoom);
    // boven, onder, rechts of links van het leger: waar nog plaats is (niet over een ander bordje of een stad)
    let at = null;
    for (const [x, y] of [[s.x, s.y - up], [s.x, s.y + 22], [s.x + w / 2 + 24, s.y - 4], [s.x - w / 2 - 24, s.y - 4], [s.x, s.y - up - 20], [s.x, s.y + 42], [s.x + w / 2 + 24, s.y - 24], [s.x - w / 2 - 24, s.y - 24], [s.x, s.y - up - 40], [s.x, s.y + 62]]) {
      if (!this.plates.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 2 && y > q.y - q.h - 2 && y - h < q.y + 2)) { at = [x, y]; break; }
    }
    if (!at) return;
    const [x, y] = at; const x0 = Math.round(x - w / 2); const y0 = Math.round(y - h);
    this.plates.push({ x, y, w, h });
    if (Math.abs(x - s.x) > 8 || Math.abs(y - s.y) > up + 8) { ctx.strokeStyle = l.col; ctx.globalAlpha = 0.8; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(s.x, s.y - 6); ctx.lineTo(Math.max(x0 + 2, Math.min(x0 + w - 2, s.x)), y0 > s.y ? y0 : y0 + h); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.fillStyle = 'rgba(30,17,7,0.86)'; ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 4.5); ctx.fill();
    ctx.strokeStyle = l.col; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = l.col; ctx.beginPath(); ctx.roundRect(x0, y0, 5, h, [4.5, 0, 0, 4.5]); ctx.fill();
    ctx.font = '700 11px "Inter", system-ui, sans-serif'; ctx.fillStyle = '#fdf1d8'; ctx.fillText(text, x0 + 10, y0 + 12.5);
    if (sub) { ctx.font = '500 10.5px "Inter", system-ui, sans-serif'; ctx.fillStyle = '#d9c39a'; ctx.fillText(sub, x0 + 16 + w1, y0 + 12.5); }
  }

  // Een paar vissersboten en handelsschepen die traag rond het eiland varen (enkel sfeer)
  drawShips(ctx, t, layer) {
    const z = this.size; const o = 4.4; const per = 4 * (z + 2 * o);
    const fleets = [...new Set(this.towns.map((q) => S3.lookCiv(q.civ) || 'none'))].sort(); if (!fleets.length) fleets.push('none');
    for (let k = 0; k < (FX.LOW_POWER ? 3 : 5); k++) {
      const dir = k % 2 ? 1 : -1; const v = 0.00006 + k * 0.000009;
      let d = ((t * v * dir + k * per * 0.21) % per + per) % per; const L = z + 2 * o; const side = Math.floor(d / L); d -= side * L;
      const wob = Math.sin(d * 0.35 + k * 2) * 0.7;
      const [gx, gy] = side === 0 ? [-o + d, -o + wob] : side === 1 ? [z + o + wob, -o + d] : side === 2 ? [z + o - d, z + o + wob] : [-o + wob, z + o - d];
      this.shipAt[k] = { gx, gy };
      if ((gx + gy < z) !== (layer === 'back')) continue;
      const p = toWorld(gx, gy); const V = this.view;
      if (p.x < V.x0 - 40 || p.x > V.x1 + 40 || p.y < V.y0 - 40 || p.y > V.y1 + 40) continue;
      const vx = [[1, 1], [-1, 1], [-1, -1], [1, -1]][side]; const sx = vx[0] * dir; const sy = vx[1] * dir;
      const y = p.y + Math.sin(t * 0.0021 + k * 1.7) * 0.7;
      // kielzog
      ctx.save(); ctx.strokeStyle = 'rgba(232,244,246,0.5)'; ctx.lineCap = 'round';
      for (let q = 1; q <= 4; q++) { ctx.globalAlpha = 0.5 - q * 0.1; ctx.lineWidth = 0.9; for (const w of [-1, 1]) { ctx.beginPath(); ctx.moveTo(p.x - sx * q * 6, p.y - sy * q * 3 + w * q * 1.1); ctx.lineTo(p.x - sx * (q * 6 + 4), p.y - sy * (q * 3 + 2) + w * (q * 1.1 + 0.8)); ctx.stroke(); } }
      // schepen van de volkeren die op deze kaart wonen, met de boeg naar waar ze varen
      ctx.globalAlpha = 1; A.prop3d(ctx, 'ship', shipV(fleets[k % fleets.length], [2, 1, 1, 2, 1][k % 5], SAIL, side * 2 + (dir < 0 ? 4 : 0)), p.x, y, 0.5);
      ctx.restore();
    }
  }

  // de samengestelde 3D-stad (worldtown.js), of null zolang de beelden nog niet klaar zijn
  miniOf(tw) { return WT.mini(tw, this.cam.zoom * this.cam.dpr); }

  marchPos(m, now) {
    // plaats op de weg, met de richting op het scherm (vx, vy) en waar de figuren naar kijken (face)
    const e1 = m.to.kind === 'march' || (m.to.kind === 'quest' && m.kind === 'attack') ? 0 : m.to.kind === 'quest' && m.kind === 'trade' ? SITE_R - 0.4 : m.to.kind === 'camp' ? 0.75 : m.to.kind === 'hill' ? TOWN_EDGE * 1.3 : TOWN_EDGE;
    const at = (R, f, back) => {
      const q = alongRoute(R, shownPart(R.len, f, TOWN_EDGE, e1)); const dx = back ? -q.dx : q.dx; const dy = back ? -q.dy : q.dy;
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
    const now0 = this.lastNow || Date.now();
    const w = pos; const { y } = pos; // plaats op zijn eigen strook (marchAt)
    const col = m.kind === 'royal' ? '#e0b020' : m.ally ? this.teamColor(m.teamId) : '#d63a2f';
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
      // langs de weg: de ruiter voorop, de wagens (3D, propmodels.js) erachter in de richting waarin de stoet trekt
      const dx = pos.vx * (pos.dir < 0 ? -1 : 1); const dy = pos.vy; const r = m.res || {}; const mx = Math.max(r.food || 0, r.gold || 0);
      const load3 = (r.wood || 0) > Math.max(mx, r.stone || 0) ? 1 : (r.stone || 0) > mx ? 2 : 0; // hout, steen of zakken
      ctx.fillStyle = 'rgba(16,20,10,0.16)'; ctx.beginPath(); ctx.ellipse(0, 1, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
      const parts = [{ y: dy * 11, draw: () => A.horseman(ctx, dx * 11, dy * 11, { map: 1, s: 0.55, walking: true, phase: ph, face, body: '#8b6a43', hat: '#d8ae52' }) }];
      for (let i = 0; i < carts; i++) { const u = -7 - i * 19; parts.push({ y: dy * u, draw: () => A.prop3d(ctx, 'cart', load3, dx * u, dy * u + 1, 0.62) }); }
      const s3 = A.propReady(ctx, 'cart', load3, 0.62);
      if (s3) { parts.sort((a, b) => a.y - b.y); for (const q of parts) q.draw(); }
      if (!s3) for (let i = carts - 1; i >= 0; i--) {
        const x = -i * 15;
        ctx.fillStyle = '#7a5129'; ctx.fillRect(x - 6, -9, 12, 6);
        ctx.fillStyle = '#e6c45a'; ctx.beginPath(); ctx.ellipse(x, -9, 5, 2.5, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#3a2716'; ctx.beginPath(); ctx.arc(x - 4, -2.5, 2.4, 0, 7); ctx.arc(x + 4, -2.5, 2.4, 0, 7); ctx.fill();
        if (i) { ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 6, -5); ctx.lineTo(x + 9, -5); ctx.stroke(); }
      }
      if (!s3) A.horseman(ctx, 11, 0, { map: 1, s: 0.5, walking: true, phase: ph, face, body: '#8b6a43', hat: '#d8ae52' });
    } else if (m.kind === 'royal') {
      this.drawRoyal(ctx, pos, t, ph, face, col, now0 < m.departAt);
    } else if (m.kind === 'scout') {
      A.horseman(ctx, 0, 0, { map: 1, s: 0.6, walking: true, phase: ph, face, team: col, body: '#8a6a43', hat: '#6b4a2b' });
    } else {
      // een kleine stoet: vaandel in het midden, rijen soldaten ervoor en erachter (van een vijand zie je nooit wat hij meeheeft)
      const units = m.units || {};
      const cav = (units.rider || 0) + (units.knight || 0) + (units.camel || 0);
      const siege = units.ram ? 'ram' : units.catapult ? 'catapult' : units.bombard ? 'bombard' : null;
      // langs de weg (u) en ernaast (v), in schermpixels; ctx is al gespiegeld als de stoet naar links trekt
      const dx = pos.vx * (pos.dir < 0 ? -1 : 1); const dy = pos.vy; const at = (u, v) => [dx * u - dy * v * 1.6, dy * u + dx * v * 0.62];
      const list = [];
      const foot = (u, v, k) => list.push({ p: at(u, v), draw: (x, y) => A.person(ctx, x, y, { map: 1, s: 0.6, walking: true, phase: ph + k, face, team: col, body: k % 2 ? '#5b6b85' : '#7b5a3a', helmet: k % 2 ? '#aab1bb' : '#8e959f', weapon: k % 2 ? 'sword' : 'spear', shield: k % 2 === 1 }) });
      const horse = (u, v, k) => list.push({ p: at(u, v), draw: (x, y) => A.horseman(ctx, x, y, { map: 1, s: 0.58, walking: true, phase: ph + k, face, team: col, body: '#7a2b2b', helmet: '#8e959f', weapon: 'spear' }) });
      if (cav) { horse(13, -3.4, 0); horse(13, 3.4, 1.4); } else { foot(12, -3.2, 1); foot(12, 3.2, 3); }
      foot(5, -3.4, 0); foot(5, 3.4, 2); foot(-6, -3.4, 2); foot(-6, 3.4, 4);
      if (siege) list.push({ p: at(-19, 0), draw: (x, y) => A[siege](ctx, x, y, 0.5, { team: col, walking: true, phase: ph, face }) });
      list.push({ p: at(-0.5, 0), draw: (x, y) => { A.person(ctx, x, y, { map: 1, s: 0.62, walking: true, phase: ph + 1, face, team: col, body: '#6b2f2a', helmet: '#8e959f' }); A.flag(ctx, x + 1, y - 4, 23, col, t, 0.8); } });
      ctx.fillStyle = 'rgba(16,20,10,0.16)'; ctx.beginPath(); ctx.ellipse(0, 1, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
      list.sort((a, b) => a.p[1] - b.p[1]);
      for (const q of list) q.draw(q.p[0], q.p[1]);
    }
    ctx.restore();
  }

  // De Koninklijke Karavaan: een lange stoet met gouden vaandels, twee ruiters voorop, wagens in het midden en wachters ernaast
  drawRoyal(ctx, pos, t, ph, face, col, still) {
    const dx = pos.vx * (pos.dir < 0 ? -1 : 1); const dy = pos.vy; const at = (u, v) => [dx * u - dy * v * 1.6, dy * u + dx * v * 0.62];
    const walk = !still; const list = [];
    const put = (u, v, draw) => { const p = at(u, v); list.push({ p, draw: () => draw(p[0], p[1]) }); };
    for (const [u, v, k] of [[34, -4, 0], [34, 4, 1.4], [-40, -4, 2], [-40, 4, 3]]) put(u, v, (x, y) => A.horseman(ctx, x, y, { map: 1, s: 0.6, walking: walk, phase: ph + k, face, team: col, body: '#7a2b2b', helmet: '#d8b04a', weapon: 'spear' }));
    for (const [u, v, k] of [[20, -8, 0], [20, 8, 2], [6, -9, 1], [6, 9, 3], [-10, -9, 2], [-10, 9, 4], [-26, -8, 0], [-26, 8, 1]]) put(u, v, (x, y) => A.person(ctx, x, y, { map: 1, s: 0.62, walking: walk, phase: ph + k, face, team: col, body: '#6b2f2a', helmet: '#d8b04a', weapon: k % 2 ? 'sword' : 'spear', shield: k % 2 === 1 }));
    for (const [u, v] of [[14, 0], [-5, 1], [-24, 0]]) put(u, 0, (x, y) => A.prop3d(ctx, 'cart', v, x, y + 1, 0.7));
    put(24, 0, (x, y) => A.flag(ctx, x, y, 30, col, t, 1)); put(-33, 0, (x, y) => A.flag(ctx, x, y, 26, col, t + 400, 0.9));
    ctx.fillStyle = 'rgba(16,20,10,0.16)'; ctx.beginPath(); ctx.ellipse(0, 1, 40, 11, 0, 0, Math.PI * 2); ctx.fill();
    list.sort((a, b) => a.p[1] - b.p[1]); for (const q of list) q.draw();
  }

  // Het Koninklijke Bouwwerk (siteOf) of het veld van de Slag om de Vallei (tenten van beide clans), in een gouden cirkel zoals de heuvelstad
  drawQuest(ctx, q, t) {
    const p = this.townPos(q); const sel = this.selected && this.selected.kind === 'quest' && this.selected.obj.id === q.id; const pulse = 0.5 + Math.sin(t * 0.003) * 0.25;
    ctx.save(); ctx.translate(p.x, p.y); ctx.transform(WTW / 2, WTH / 2, -WTW / 2, WTH / 2, 0, 0);
    const R = q.kind === 'site' ? SITE_R : 1.75; const g = ctx.createRadialGradient(0, 0, 0.3, 0, 0, R + 0.55); g.addColorStop(0, `rgba(255,214,90,${0.28 + pulse * 0.16})`); g.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R + 0.55, 0, Math.PI * 2); ctx.fill();
    if (q.kind === 'site') this.siteGround(ctx, q);
    if (q.status !== 'done' || sel) { // (een afgewerkt bouwwerk: enkel als het gekozen is)
      ctx.setLineDash([0.22, 0.14]); ctx.lineDashOffset = -t * 0.0003; ctx.strokeStyle = sel ? `rgba(255,236,140,${0.7 + pulse * 0.3})` : 'rgba(242,194,48,0.85)'; ctx.lineWidth = 0.08;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();
    const cols = [...this.teams.values()].slice(0, 2).map((x) => x.color);
    if (q.kind === 'site') this.siteOf(ctx, q, p, t);
    else {
      [[-28, -7], [-34, 6], [-20, 10]].forEach(([x, y], i) => A.tent(ctx, p.x + x, p.y + y, 0.62 - i * 0.05, cols[0] || '#b33')); [[28, -7], [34, 6], [20, 10]].forEach(([x, y], i) => A.tent(ctx, p.x + x, p.y + y, 0.62 - i * 0.05, cols[1] || '#36b'));
      A.flag(ctx, p.x - 12, p.y + 2, 26, cols[0] || '#b33', t, 1); A.flag(ctx, p.x + 12, p.y + 2, 26, cols[1] || '#36b', t + 500, 1);
    }
  }

  // ---------- het Koninklijke Bouwwerk (3D-modellen: royal3d.js) ----------
  // Een paleis dat in tien fasen groeit met wat de eigen clan leverde (q.got), met een stapel per grondstof en werklui ernaast. Is de
  // ronde voorbij, dan staat het afgewerkt op de kaart met de vlag van de clan die won (status 'done').
  siteStage(q) { return q.status === 'done' ? SITE_DONE : questStage(q.got, q.need); }

  // vertrapte aarde die zacht overgaat in het gras (ctx staat in tegels, zoals de cirkel); rond het afgewerkte paleis een grindpad
  siteGround(ctx, q) {
    const done = q.status === 'done'; const c = done ? '196,180,142' : '122,96,62';
    for (let i = 0; i < 9; i++) { // vlekken op vaste plaatsen: een onregelmatige rand
      const a = (i / 8) * Math.PI * 2 + 0.3; const d = i === 8 ? 0 : 0.92 + ((i * 37) % 10) * 0.034; const r = i === 8 ? 2.1 : 0.96 + ((i * 53) % 10) * 0.036; const x = Math.cos(a) * d; const y = Math.sin(a) * d;
      const g = ctx.createRadialGradient(x, y, r * 0.35, x, y, r); g.addColorStop(0, `rgba(${c},0.62)`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  // het beeld van de juiste fase; zolang dat nog gemaakt wordt, blijft de vorige fase staan (null = nog niets klaar)
  siteSpr(q, ctx) {
    const m = ctx.getTransform(); const need = Math.hypot(m.a, m.b) * SITE_K; const st = this.siteStage(q);
    const now = S3.getProp('royal', st, need); if (now) { (this.siteShown ||= new Map()).set(q.id, st); return now; }
    const old = this.siteShown && this.siteShown.get(q.id); return old == null ? null : S3.getProp('royal', old, need);
  }

  siteOf(ctx, q, p, t) {
    const st = this.siteStage(q); const spr = this.siteSpr(q, ctx); const at = (x, y) => [p.x + (x - y) * (WTW / 2), p.y + (x + y) * (WTH / 2)];
    if (spr) { ctx.drawImage(spr.cv, p.x - spr.ax * SITE_K, p.y - spr.ay * SITE_K, spr.w * SITE_K, spr.h * SITE_K); q._top = spr.ay * SITE_K; } else if (!S3.enabled()) { ctx.save(); ctx.translate(p.x, p.y); ctx.scale(SITE_K * 0.7, SITE_K * 0.7); A.scaffold(ctx, 0, 0, 4, st / SITE_DONE); ctx.restore(); } // (een browser zonder 3D; anders is het beeld er zo)
    if (q.status === 'done') { const c = this.teamColor(q.team.id); for (const k of ['flagA', 'flagB']) { const a = spr && spr.anchors && spr.anchors[k]; if (a) A.flag(ctx, p.x + a[0] * SITE_K, p.y + a[1] * SITE_K, 11, c, t + a[0] * 9, 0.7); } return; }
    // wat er al ligt, per grondstof; de vlag van je clan
    const list = RES.map((r, i) => [r, i, SITE_PILES[i]]).filter(([r]) => questPile(q.got[r], q.need));
    for (const [r, i, [x, y]] of list) { const [X, Y] = at(x, y); A.prop3d(ctx, 'depot', i * 4 + questPile(q.got[r], q.need), X, Y, SITE_K); }
    const [fx, fy] = at(-1.6, 1.6); A.flag(ctx, fx, fy, 22, this.teamColor(this.myTeamId), t, 0.85);
    if (q.status !== 'active' || !st || this.cam.zoom < 0.7) return;
    // werklui: ze dragen van een stapel naar de trap en lopen terug om de volgende lading (enkel uit de klok), en één hakt stenen
    const civ = (this.towns.find((o) => o.id === this.myTownId) || {}).civ; const man = (x, y, o) => { const [X, Y] = at(x, y); return { y: Y, go: () => A.person(ctx, X, Y, { map: 1, s: 0.5, civ, ...o }) }; };
    const crew = [];
    SITE_CREW.slice(0, st > 4 ? 4 : st > 1 ? 3 : 2).forEach(([a, b, load, body], i) => {
      if (!questPile(q.got[load], q.need)) return;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const walk = L / 0.00026; const T = 2 * walk + 1800; const u = (t + i * 2900) % T; const out = u < walk; const rest = !out && u < walk + 900; const back = !out && !rest && u < 2 * walk + 900;
      const f = out ? u / walk : rest ? 1 : back ? 1 - (u - walk - 900) / walk : 0; const d = back || (!out && !rest) ? -1 : 1; const face = FIG.octant((b[0] - a[0]) * d, (b[1] - a[1]) * d);
      crew.push(man(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, { walking: out || back, phase: t * 0.0075 + i, face, body, carry: out ? load : null }));
    });
    crew.push(man(1.3, 1.7, { body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'hammer', working: true, phase: t * 0.006, face: 4 }));
    for (const m of crew.sort((a, b) => a.y - b.y)) m.go();
  }

  siteDust(q) {
    const up = this.siteUp; if (!up || up.id !== q.id || performance.now() > up.until) return;
    const p = this.townPos(q); for (let i = 0; i < 6; i++) this.particles.dust(p.x + (Math.random() - 0.5) * 90, p.y + 6 + (Math.random() - 0.5) * 28, 2);
  }

  // 's nachts: vuren op de bouwplaats en het veld, en licht achter de ramen van een afgewerkt paleis
  questNight(ctx, q, t, night) {
    const p = this.townPos(q); if (p.x < this.view.x0 - 90 || p.x > this.view.x1 + 90 || p.y < this.view.y0 - 90 || p.y > this.view.y1 + 90) return;
    if (q.kind !== 'site' || this.siteStage(q) < SITE_DONE - 1) { FX.drawGlow(ctx, p.x, p.y + 4, 46, FX.FIRE, night * (0.55 + Math.sin(t * 0.011 + q.id) * 0.1)); return; }
    FX.drawGlow(ctx, p.x, p.y - 12, 54, FX.WARM, night * 0.5);
    const spr = this.siteSpr(q, ctx); if (!spr) return;
    (spr.lights || []).forEach((l, i) => { if ((l[5] ?? 1) < 0.4) return; const x = p.x + l[0] * SITE_K; const y = p.y + l[1] * SITE_K; const f = 0.8 + Math.sin(t * 0.003 + i) * 0.15; FX.drawGlow(ctx, x, y, 3.4, FX.WARM, night * f * 0.4); ctx.fillStyle = `rgba(255,214,120,${night * f})`; ctx.fillRect(x - 0.7, y - 1.3, 1.4, 2.6); });
  }

  drawQuestLabel(ctx, q, now) {
    const p = this.townPos(q); const site = q.kind === 'site'; const s = this.cam.worldToScreen(p.x, p.y - (site ? Math.max(30, (q._top || 34) + 6) : 44));
    if (q.status === 'done') { if (this.cam.zoom > 0.62) this.label(ctx, s.x, s.y, QUEST.kinds[q.kind].name, `gebouwd door ${q.team.name}`, this.teamColor(q.team.id), true); return; } const end = q.status === 'open' ? q.startAt : q.endAt; const min = Math.max(0, Math.round((end - now) / 60000));
    const left = min >= 60 ? `${Math.floor(min / 60)}u ${String(min % 60).padStart(2, '0')}m` : `${min} min`;
    this.label(ctx, s.x, s.y, QUEST.kinds[q.kind].name, q.status === 'open' ? `begint over ${left}` : q.kind === 'field' ? 'de slag is bezig' : `${Math.floor(questPart(q.got, q.need) * 100)}% klaar · nog ${left}`, '#e0b020', true);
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
      if (this.cam.zoom > 0.8) for (let i = 0; i < Math.min(4, 1 + Math.ceil(c.level / 2)); i++) { const [dx, dy] = [[-30, 10], [26, 12], [6, 22], [34, -8]][i]; A.person(ctx, p.x + dx * s3, p.y + dy * s3, { map: 1, s: 0.5, body: i % 2 ? '#4f3a2a' : '#5b4636', weapon: i % 2 ? 'spear' : 'sword', barb: true, skin: 1 + (i % 3), face: FIG.octantScreen(-dx, -dy) }); }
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
    // (routePath verwacht een lijn zoals die van een leger: midden op de weg, van stad naar stad)
    ctx.stroke(this.routePath({ key: `r${mv.id}|${mv.from.x},${mv.from.y}|${mv.to.x},${mv.to.y}`, lane: 0, R, m: { kind: 'relic', to: { kind: 'town' } } }, 1).path);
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
  // sub = tweede regel, sub2 = derde regel (enkel bij een speler met een titel: die staat dan op de tweede), gold = een legendarische titel: gouden bord
  label(ctx, x, y, text, sub, color, strong, sub2 = null, gold = false) {
    ctx.font = `${strong ? 700 : 600} 12px "Inter", system-ui, sans-serif`;
    const tw = ctx.measureText(text).width;
    if (sub) ctx.font = '500 10.5px "Inter", system-ui, sans-serif';
    const w = Math.max(tw, sub ? ctx.measureText(sub).width : 0, sub2 ? ctx.measureText(sub2).width : 0) + 32;
    const h = sub2 ? 45 : sub ? 32 : 20;
    // niet over een ander bord heen: een eindje hoger
    for (let k = 0; k < 4; k++) {
      const hit = (this.plates || []).find((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 2 && y > q.y - q.h - 2 && y - h < q.y + 2);
      if (!hit) break;
      y = hit.y - hit.h - 4;
    }
    if (this.plates) this.plates.push({ x, y, w, h });
    const x0 = Math.round(x - w / 2); const y0 = Math.round(y - h);
    ctx.fillStyle = 'rgba(20,12,4,0.3)'; ctx.beginPath(); ctx.roundRect(x0 + 1, y0 + 2.5, w, h, 5); ctx.fill();
    // legendarisch: een zachte gloed errond (drie randen; geen shadowBlur: traag op een gsm) en bladgoud met een schuine glans
    if (gold) for (const [d, a] of [[7, 0.13], [4.5, 0.2], [2.5, 0.34]]) { ctx.fillStyle = `rgba(255,205,70,${a})`; ctx.beginPath(); ctx.roundRect(x0 - d, y0 - d, w + 2 * d, h + 2 * d, 5 + d); ctx.fill(); }
    const g = gold ? ctx.createLinearGradient(x0, y0, x0 + w * 0.8, y0 + h * 1.6) : ctx.createLinearGradient(0, y0, 0, y0 + h);
    if (gold) for (const [k, c] of GOLD) g.addColorStop(k, c); else { g.addColorStop(0, '#f8ecce'); g.addColorStop(1, '#e2cb9c'); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 5); ctx.fill();
    ctx.strokeStyle = gold ? '#7d5206' : strong ? '#b8862c' : '#6b4a26'; ctx.lineWidth = strong || gold ? 2 : 1.4; ctx.stroke();
    if (gold) { ctx.strokeStyle = 'rgba(255,250,215,0.85)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(x0 + 2, y0 + 2, w - 4, h - 4, 3.5); ctx.stroke(); }
    // schildje
    const sx = x0 + 12; const sy = y0 + h / 2; const r = sub ? 6.4 : 5.4;
    ctx.beginPath(); ctx.moveTo(sx - r, sy - r); ctx.lineTo(sx + r, sy - r); ctx.lineTo(sx + r, sy + r * 0.2); ctx.quadraticCurveTo(sx + r * 0.8, sy + r * 0.9, sx, sy + r * 1.35); ctx.quadraticCurveTo(sx - r * 0.8, sy + r * 0.9, sx - r, sy + r * 0.2); ctx.closePath();
    ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = '#4a3216'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(sx - r + 1, sy - r + 1, r - 1, r * 1.5);
    ctx.fillStyle = '#38240e'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = `${strong ? 700 : 600} 12px "Inter", system-ui, sans-serif`;
    ctx.fillText(text, x0 + 24, y0 + 14);
    if (sub) { ctx.font = '500 10.5px "Inter", system-ui, sans-serif'; ctx.fillStyle = gold ? '#4a2c00' : sub2 ? '#7a4a00' : '#6a5030'; ctx.fillText(sub, x0 + 24, y0 + 26); }
    if (sub2) { ctx.fillStyle = gold ? '#553803' : '#6a5030'; ctx.fillText(sub2, x0 + 24, y0 + 39); }
  }

  drawTownLabel(ctx, tw, now) {
    const p = this.townPos(tw); const m3 = this.miniOf(tw);
    const s = this.cam.worldToScreen(p.x, p.y - (m3 ? Math.max(34, -m3.top) + 10 : 44));
    const col = this.teamColor(tw.teamId);
    const mine = tw.id === this.myTownId;
    const sel = this.selected && this.selected.kind === 'town' && this.selected.obj.id === tw.id;
    if (this.cam.zoom < 0.6 && !mine && !sel) return;
    const peace = (now < (tw.peaceEnd || 0) ? ' · vrede' : '') + (tw.vassal && (!tw.vassal.until || tw.vassal.until > now) ? ` · vazal van ${tw.vassal.lname}` : '');
    const near = this.cam.zoom > 0.9 || sel;
    const who = `${tw.player}${tw.bot ? ` (computer${tw.botTier ? `, ${tw.botTier}` : ''})` : ''}`; const pts = `${tw.score} ptn${peace}${tw.online ? ' · online' : ''}`;
    // met een titel: 'Mohammed - de Onvermoeibare' op een eigen regel
    if (near && TITLES[tw.title]) this.label(ctx, s.x, s.y, tw.name, withTitle(who, tw.title), col, mine, pts, isLegend(tw.title));
    else this.label(ctx, s.x, s.y, tw.name, near ? `${who} · ${pts}` : null, col, mine);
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
