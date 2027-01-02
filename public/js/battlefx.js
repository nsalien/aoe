// Wat een slag laat leven: rook van kanonnen en roeren, vonken van zwaarden, stof onder hoeven, brokstukken en schroeiplekken
// waar een steen inslaat, pijlen die in de grond blijven steken, en een schok door het beeld als een muur instort.
// Enkel voor het beeld: alles volgt uit de toestand van de slag (fieldbattle.js), niets hiervan telt mee.
import * as A from './art.js';
import * as FX from './fx.js';

const LOW = FX.LOW_POWER;
const STONE = ['#a39a88', '#8a8272', '#c0b7a3', '#6f685b'];
const WOOD = ['#8a5f34', '#6b4624', '#a97c4a', '#4c3218'];
const EARTH = ['#6b5232', '#54401f', '#82683f'];
const isArt = (k) => k === 'stonethrower' || k === 'catapult' || k === 'bombard';
// hoe lang een projectiel vliegt (ms) en hoe hoog zijn boog is
export const flyMs = (k) => (k === 'catapult' ? 900 : k === 'bombard' ? 480 : isArt(k) ? 650 : k === 'janissary' ? 240 : 420);
export function arcOf(k, d) {
  if (k === 'janissary') return 0;
  if (k === 'bombard') return Math.min(30, d * 0.12);
  if (isArt(k)) return Math.min(k === 'catapult' ? 140 : 90, d * 0.45);
  return Math.min(50, d * 0.25);
}

export class BattleFX {
  constructor(particles) { this.p = particles; this.reset(null); }

  reset(key) {
    this.key = key; this.last = new Map(); this.shots = []; this.arrows = []; this.marks = []; this.burn = [];
    this.vol = new Map(); this.charge = new Map(); // elite-upgrades: laatste pijl uit een boog op de rug, laatste vuurzee
    this.quake = 0; this.walls = new Map(); this.dead = new Set(); this.first = true; this.bt = null;
  }

  shake(k) { this.quake = Math.min(7, Math.max(this.quake, k)); }

  // verschuiving van het beeld door een schok
  offset(dt) {
    if (this.quake < 0.1) { this.quake = 0; return null; }
    const q = this.quake; this.quake *= Math.max(0, 1 - dt * 0.006);
    return { x: (Math.random() - 0.5) * q, y: (Math.random() - 0.5) * q };
  }

  // kijken wat er sinds het vorige beeld gebeurde. from(u) = waar een schot vertrekt, toW = tegel → beeld
  update(st, bt, dt, from, toW, ranged) {
    if (this.key !== st.t0) this.reset(st.t0);
    const skip = this.first || this.bt == null || bt < this.bt - 400 || bt - this.bt > 2500; // net geopend of teruggespoeld: niets inhalen
    this.first = false; this.bt = bt;
    const P = this.p;
    for (const u of st.units) {
      // nieuwe slag of schot
      const at = u.at != null && u.at >= 0 ? u.at : null; const was = this.last.get(u.id);
      if (at != null && at !== was && bt >= at) {
        this.last.set(u.id, at);
        if (!skip && bt - at < 1200) {
          if (ranged(u.k) || isArt(u.k)) this.shoot(st, u, at, from(u), toW(u.ax, u.ay));
          else if (u.hp > 0 && Math.random() < (LOW ? 0.18 : 0.4)) this.clash(u, toW(u.ax ?? u.x, u.ay ?? u.y));
        }
      }
      // boog op de rug (onsterfelijke): een pijl los van zijn speer
      if (u.vt != null && u.vt !== this.vol.get(u.id) && bt >= u.vt) { this.vol.set(u.id, u.vt); if (!skip && bt - u.vt < 1200) this.shoot(st, u, u.vt, from(u), toW(u.vx, u.vy)); }
      // vuurzee (vuurlansier): de stormloop zet de grond rond het doelwit in brand
      if (u.cv != null && u.k === 'firelancer' && u.cv !== this.charge.get(u.id)) { this.charge.set(u.id, u.cv); if (!skip) this.blaze(toW(u.ax ?? u.x, u.ay ?? u.y)); }
      // net gevallen
      if (u.hp <= 0 && u.died != null && !this.dead.has(u.id)) {
        this.dead.add(u.id);
        if (skip) continue;
        const w = toW(u.x, u.y);
        if (u.k === 'tower') this.collapse(w, true, 1.6);
        else if (isArt(u.k) || u.k === 'ram') { P.chips(w.x, w.y - 8, LOW ? 8 : 18, WOOD, 1, w.y); this.dustRing(w, 5, 1.2); this.shake(1.5); } else if (u.k === 'elephant') { this.fall(w, 1.6, 620); this.shake(2.4); } else this.fall(w, 0.8, 420);
      }
    }
    // muren en poorten
    for (const w of st.walls) {
      const was = this.walls.get(w); this.walls.set(w, w.hp);
      if (skip || was == null || w.hp >= was) continue;
      const c = toW(w.i + 0.5, w.j + 0.5); const stone = (st.wallL || 1) >= 3 && !w.g;
      if (w.hp <= 0) this.collapse(c, stone, w.g ? 1.3 : 1);
      else if (Math.random() < 0.6) { P.chips(c.x + (Math.random() - 0.5) * 16, c.y - 4, LOW ? 1 : 3, stone ? STONE : WOOD, 0.8, c.y + 5); P.puff('dust', c.x + (Math.random() - 0.5) * 14, c.y - 4, { r0: 3, r1: 11, a: 0.45, life: 900, vy: -0.008 }); }
    }
    // projectielen die aankomen
    this.shots = this.shots.filter((s) => {
      const age = bt - s.at;
      if (age < 0 || age > s.fly + 2500) return false;
      if (age < s.fly) { if (s.burn && !LOW) this.trail(s, age / s.fly, 'fire'); else if (s.k === 'bombard' && !LOW) this.trail(s, age / s.fly, 'gun'); return true; }
      this.land(s);
      return false;
    });
  }

  at(s, f) {
    const x = s.a.x + (s.b.x - s.a.x) * f;
    return { x, y: s.a.y + (s.b.y - s.a.y) * f - Math.sin(f * Math.PI) * s.arc };
  }

  trail(s, f, spr) {
    if (Math.random() > 0.6) return;
    const q = this.at(s, f);
    if (spr === 'fire') { this.p.puff('fire', q.x, q.y, { r0: 4, r1: 2, a: 0.8, life: 260 }); this.p.puff('dark', q.x, q.y, { r0: 2.5, r1: 9, a: 0.35, life: 1100, vy: -0.006 }); } else this.p.puff('gun', q.x, q.y, { r0: 2, r1: 6, a: 0.35, life: 600 });
  }

  shoot(st, u, at, a, w) {
    const tk = st.tk && st.tk[u.s];
    const burn = u.k === 'catapult' && tk && tk.firestones;
    const b = { x: w.x, y: w.y - (isArt(u.k) ? 4 : 10) }; const d = Math.hypot(b.x - a.x, b.y - a.y);
    // schutters raken nooit allemaal precies hetzelfde punt
    if (!isArt(u.k)) { b.x += (Math.random() - 0.5) * 9; b.y += (Math.random() - 0.5) * 6; }
    const kind = burn ? 'firestone' : u.k === 'bombard' ? 'ball' : isArt(u.k) ? 'stone' : u.k === 'janissary' ? 'bullet' : u.k !== 'tower' && tk && tk.firearrows ? 'fire' : 'arrow';
    this.shots.push({ k: u.k, at, fly: flyMs(u.k), a, b, gy: w.y, arc: arcOf(u.k, d), burn, kind });
    const P = this.p; const ux = (b.x - a.x) / (d || 1); const uy = (b.y - a.y) / (d || 1);
    if (u.k === 'janissary' || u.k === 'bombard') {
      const big = u.k === 'bombard'; const m = big ? 30 : 9; const x = a.x + ux * m; const y = a.y + uy * m;
      P.add({ kind: 'flash', x, y, life: 130, size: big ? 46 : 15, color: 'rgba(255,214,130,1)' });
      const n = big ? (LOW ? 6 : 13) : (LOW ? 1 : 3);
      for (let i = 0; i < n; i++) {
        const v = (0.02 + Math.random() * 0.07) * (big ? 1.7 : 0.8);
        P.puff('gun', x + ux * i * (big ? 2 : 1), y + uy * i, { vx: ux * v + (Math.random() - 0.5) * 0.02, vy: uy * v - 0.006 - Math.random() * 0.008, r0: big ? 5 : 2, r1: (big ? 20 : 8) + Math.random() * 6, a: big ? 0.75 : 0.55, life: (big ? 1900 : 1000) + Math.random() * 900 });
      }
      if (big) { this.shake(2.6); for (let i = 0; i < 6; i++) P.add({ kind: 'streak', x, y, vx: ux * 0.2 + (Math.random() - 0.5) * 0.12, vy: uy * 0.2 + (Math.random() - 0.5) * 0.1, life: 260, size: 1.1, color: '#ffd27a' }); }
    } else if (isArt(u.k)) this.dustRing({ x: a.x, y: a.y + 14 }, 3, 0.7);
  }

  land(s) {
    const P = this.p; const { x, y } = s.b;
    if (isArt(s.k)) {
      const g = { x, y: s.gy }; const big = s.k === 'bombard' ? 1.25 : 1;
      P.chips(x, y, LOW ? 7 : 18, Math.random() < 0.5 ? EARTH : [...EARTH, ...STONE], 1.15 * big, g.y);
      this.dustRing(g, LOW ? 5 : 11, 1.5 * big);
      for (let i = 0; i < (LOW ? 2 : 5); i++) P.puff('dust', x, y - 3, { vx: (Math.random() - 0.5) * 0.05, vy: -0.05 - Math.random() * 0.05, r0: 5, r1: 17 * big, a: 0.6, life: 1300 + Math.random() * 700 });
      this.mark(g, 13 * big, s.burn ? 0.5 : 0.36);
      this.shake(s.k === 'bombard' ? 4.2 : 3.2);
      if (s.burn) {
        P.add({ kind: 'flash', x, y: y - 4, life: 260, size: 44, color: FX.FIRE });
        this.burn.push({ x: g.x, y: g.y, t: this.bt, ms: 5200 });
        if (this.burn.length > 14) this.burn.shift();
      }
      return;
    }
    if (s.k === 'janissary') { P.step(x, y + 6, 0.7); return; }
    // pijl: blijft in de grond steken (of verdwijnt in het gewoel)
    if (Math.random() < 0.55) {
      this.arrows.push({ x: x + (Math.random() - 0.5) * 14, y: s.gy + (Math.random() - 0.5) * 7, dir: s.b.x >= s.a.x ? 1 : -1, l: 0.8 + Math.random() * 0.5, t: this.bt, fire: s.kind === 'fire' });
      if (this.arrows.length > (LOW ? 50 : 170)) this.arrows.shift();
    }
    if (s.kind === 'fire') P.sparks(x, y, 2);
  }

  blaze(w) {
    this.p.add({ kind: 'flash', x: w.x, y: w.y - 8, life: 240, size: 40, color: FX.FIRE }); this.p.sparks(w.x, w.y - 8, LOW ? 3 : 8);
    this.burn.push({ x: w.x, y: w.y, t: this.bt, ms: 1900 });
    if (this.burn.length > 14) this.burn.shift();
  }

  clash(u, w) {
    const P = this.p; const x = w.x + (Math.random() - 0.5) * 6; const y = w.y - 13 - Math.random() * 7;
    for (let i = 0; i < 3; i++) P.add({ kind: 'streak', x, y, vx: (Math.random() - 0.5) * 0.13, vy: -0.03 - Math.random() * 0.07, g: 0.0004, life: 170 + Math.random() * 130, size: 0.7, color: i ? '#ffe2a0' : '#fff8e2' });
  }

  fall(w, k, wait) { for (let i = 0; i < (LOW ? 1 : 3); i++) this.p.puff('dust', w.x + (Math.random() - 0.5) * 14 * k, w.y + (Math.random() - 0.5) * 4, { wait, age: 0, life: wait + 700 + Math.random() * 400, r0: 2 * k, r1: 9 * k, a: 0.5 }); }

  // een kring van stof die naar buiten rolt
  dustRing(w, n, k) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random(); const v = (0.03 + Math.random() * 0.035) * k;
      this.p.puff('dust', w.x, w.y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 - 0.004, r0: 3 * k, r1: 12 * k + Math.random() * 4, a: 0.55, life: 1000 + Math.random() * 900 });
    }
  }

  collapse(c, stone, k) {
    const P = this.p; const col = stone ? STONE : WOOD;
    P.chips(c.x, c.y - 16, LOW ? 12 : 30, col, 1.2 * k, c.y);
    this.dustRing(c, LOW ? 8 : 16, 1.7 * k);
    for (let i = 0; i < (LOW ? 5 : 12); i++) P.puff('dust', c.x + (Math.random() - 0.5) * 24 * k, c.y - Math.random() * 26 * k, { vx: (Math.random() - 0.5) * 0.03, vy: -0.012 - Math.random() * 0.02, r0: 7, r1: 24 * k, a: 0.7, life: 1900 + Math.random() * 1500 });
    this.mark(c, 20 * k, 0.25);
    this.shake(4.5 * k);
  }

  mark(w, r, a) { this.marks.push({ x: w.x, y: w.y, r, a, v: Math.floor(Math.random() * 4), t: this.bt }); if (this.marks.length > 40) this.marks.shift(); }

  // op de grond, onder de troepen
  ground(ctx, inView) {
    for (const m of this.marks) if (inView(m)) { ctx.save(); ctx.translate(m.x, m.y); ctx.scale(1, 0.5); FX.puff(ctx, 'dark', 0, 0, m.r * 1.5, m.a, m.v); ctx.restore(); }
    if (!this.arrows.length) return;
    // pijlen in de grond: schuine schacht met veren, in één keer getekend
    const draw = (col, lw, f) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); for (const q of this.arrows) if (inView(q)) f(q); ctx.stroke(); };
    ctx.lineCap = 'round';
    draw('rgba(20,14,4,0.28)', 0.9, (q) => { ctx.moveTo(q.x, q.y); ctx.lineTo(q.x + 7 * q.l, q.y + 1.5); });
    draw('#6b4a28', 0.8, (q) => { ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.dir * 5 * q.l, q.y - 8 * q.l); });
    draw('rgba(232,224,206,0.85)', 1.05, (q) => { ctx.moveTo(q.x - q.dir * 4.2 * q.l, q.y - 6.7 * q.l); ctx.lineTo(q.x - q.dir * 5.2 * q.l, q.y - 8.4 * q.l); });
  }

  // vuur op de plek van een brandende inslag, tussen de troepen (diepte = y)
  fires() { this.burn = this.burn.filter((b) => this.bt - b.t < b.ms && this.bt >= b.t); return this.burn; }

  drawFire(ctx, b, t) {
    const k = 1 - (this.bt - b.t) / b.ms; const s = Math.min(1, k * 2.4);
    FX.drawGlow(ctx, b.x, b.y - 5, 34 * s, FX.FIRE, 0.5 * s * (0.85 + Math.sin(t * 0.02 + b.x) * 0.15));
    for (let i = 0; i < 5; i++) {
      const p = (((t * 0.0014 + i * 0.21 + b.x * 0.1) % 1) + 1) % 1; const x = b.x + Math.sin(i * 2.4 + b.y) * 9 * s;
      FX.puff(ctx, 'fire', x + Math.sin(t * 0.006 + i) * 1.2, b.y - 2 - p * 15 * s + Math.cos(i * 2.4) * 3, (6 - p * 4) * s, 0.95 * (1 - p), i);
    }
    if (Math.random() < 0.1) this.p.puff('dark', b.x + (Math.random() - 0.5) * 10, b.y - 12, { vx: 0.006, vy: -0.022, r0: 4, r1: 17, a: 0.4 * s, life: 2200, drag: 0 });
  }

  // projectielen in de lucht
  air(ctx, bt, zoom) {
    for (const s of this.shots) {
      const f = (bt - s.at) / s.fly;
      if (f < 0 || f >= 1) continue;
      const q = this.at(s, f); const n = this.at(s, Math.min(1, f + 0.03)); const o = this.at(s, Math.max(0, f - 0.03));
      if (isArt(s.k)) { // schaduw van de steen op de grond
        ctx.fillStyle = 'rgba(10,8,2,0.26)'; const gx = q.x; const gy = s.a.y + 16 + (s.gy - s.a.y - 16) * f;
        ctx.beginPath(); ctx.ellipse(gx, gy, 4, 2, 0, 0, Math.PI * 2); ctx.fill();
      }
      A.shot(ctx, q.x, q.y, Math.atan2(n.y - o.y, n.x - o.x), Math.max(isArt(s.k) ? 1 : 0.72, 1 / zoom), s.kind);
    }
  }
}

// een vaandrig: een echte vlag boven de voorste man van een regiment
export function standard(ctx, x, y, color, t, emb, tall) { A.flag(ctx, x - 3.5, y - (tall ? 12 : 4), tall ? 38 : 34, color, t, 0.8, emb); }
