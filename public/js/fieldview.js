// Gevechten in je eigen gebied in beeld (de simulatie staat in shared/skirmish.js). Enkel uitzicht: hier wordt niets beslist.
//
// De simulatie zet om de 100 ms een stap; het beeld schuift er vloeiend tussenin (pos), en haalt rustig bij als de server iets anders zegt.
// Voor wie schutters stuurt: een ring onder elke gekozen schutter die volloopt terwijl hij herlaadt (vol en goud = klaar om te schieten),
// een stippellijn tot waar ze raak schieten, en 'Mis!' als een klap je net niet haalt.
import * as A from './art.js';
import * as FIG from './figures.js';
import * as FX from './fx.js';
import { isoFns } from './iso.js';
import { Mover, gaitOf, isMounted, inGate } from './motion.js';
import { UNITS, FIELD, SKIRMISH as SK, beastOf } from '../shared/rules.js';
import { hearFights, foeWounds, CAMP_SPOTS } from '../shared/sim.js';
import { maxHp, rateOf, aimOf, shootRange, fightActive } from '../shared/skirmish.js';

const { toWorld } = isoFns(A.TW, A.TH);
const RX = 32 * Math.SQRT2; const RY = 16 * Math.SQRT2; // een cirkel van 1 tegel op het scherm
const DIE_MS = 4500;

// Hoe ziet een barbaar eruit? Volgens zijn nummer, zodat hij dezelfde blijft of hij nu in het kamp staat of vecht. xm = kerstbarbaar.
export const barbLook = (i, xm = false) => {
  let v = xm ? i : (CAMP_SPOTS[i % CAMP_SPOTS.length] || [0, 0, 0])[2];
  if (FX.LOW_POWER && !xm) v = v % 2 ? 5 : 0; // lichte gsm: twee uitzichten in plaats van zes (elk uitzicht = een paar honderd beelden)
  return { barb: true, s: 1.05, skin: 1 + (v % 3), ...(xm ? { xm: 1, body: i % 2 ? '#4f6a80' : '#5b6f7c', weapon: i % 3 === 2 ? 'spear' : 'sword' }
    : { body: v % 2 ? '#4f3a2a' : '#5b4636', weapon: v === 2 || v === 5 ? 'spear' : 'sword' }) };
};

export class FieldView {
  constructor(view) {
    this.v = view;
    this.pos = new Map(); // `gevecht|nummer` -> waar we die figuur tekenen
    this.fights = []; // wat er nu vecht: [{ f, units }]
    this.shots = []; this.fallen = [];
    this.out = new Map(); // figuren van een groep die net klaar is met vechten: haar Squad (motion.js) neemt ze over
    this.boar = new Map(); // waar het dier het laatst getekend werd (na een gevecht wandelt het van daar terug naar zijn plek)
    this.at = 0;
  }

  // De stad tot nu verder rekenen zolang er in het veld iets gebeurt (elk beeld, niet pas bij de volgende seconde), en onthouden wie er
  // schoot, raakte, miste of viel. run(s, now) = hoe deze weergave dat doet (een bezoeker heeft niet de hele stad).
  live(s, now, run) {
    if (!s || !s.terr) return;
    if (!(s.field || []).some((g) => g.pending || g.fight) && !(s.terr.fights || []).some(fightActive)) return;
    hearFights((e) => this.hear(e), () => run(s, now));
  }

  hear(e) {
    if (e.t - this.at > 1500) return; // de stad staat niet in beeld (wereldkaart): niets te tonen
    const q = this.pos.get(`${e.f.id}|${e.u.i}`); const p = q || e.u; const w = toWorld(p.x, p.y);
    if (e.e === 'shot') this.shots.push({ k: e.u.k, x: p.x, y: p.y, to: `${e.f.id}|${e.q.i}`, tx: e.q.x, ty: e.q.y, t0: e.t, t1: e.land });
    else if (e.e === 'hit') this.v.particles.sparks(w.x, w.y - 10, 2);
    else if (e.e === 'miss') this.v.particles.text(w.x, w.y - 30, 'Mis!', '#d9f2c4');
    else if (e.e === 'die') {
      this.v.particles.dust(w.x, w.y - 4, 4);
      if (e.u.k !== 'boar') this.fallen.push({ ...(q || { x: e.u.x, y: e.u.y, m: new Mover(0) }), k: e.u.k, i: e.u.i, side: e.side, xm: e.f.foe.type === 'deer', n: e.u.n, died: e.t }); // (het dier: zie drawPrey)
    }
  }

  // waar begint een figuur die net begint te vechten? Waar ze al getekend stond.
  start(f, u, side) {
    if (side) return u.k === 'boar' ? this.boar.get(f.foe.id) || this.v.boarSpot(f.foe.id) || u : u;
    const sq = this.v.squads.get(u.g); const fig = sq && sq.figs.find((x) => x.k === u.k && !x.gone);
    if (fig) { fig.gone = true; return fig; }
    return (sq && sq.head) || u;
  }

  // alles wat nu vecht, met de plaats om te tekenen
  update(now) {
    const s = this.v.state; const dt = Math.max(0, Math.min(250, now - this.at)); const jump = now < this.at || now - this.at > 1500;
    this.at = now;
    const left = SK.tick - (now % SK.tick); const seen = new Set();
    this.fights = [];
    for (const f of (s.terr && s.terr.fights) || []) {
      if (!fightActive(f)) continue;
      const units = [];
      for (let side = 0; side < 2; side++) {
        (side ? f.b : f.a).forEach((u) => {
          const key = `${f.id}|${u.i}`; seen.add(key);
          let q = this.pos.get(key);
          if (!q) { const p = jump ? u : this.start(f, u, side); q = { x: p.x, y: p.y, m: p.m || new Mover(key) }; this.pos.set(key, q); }
          const dx = u.x - q.x; const dy = u.y - q.y; const d = Math.hypot(dx, dy);
          if (jump || d > 5) { q.x = u.x; q.y = u.y; } else if (d > 1e-4) {
            // op de volgende tik is hij waar de simulatie hem zet; een verschil halen we in zonder te springen
            const top = Math.max(2.4, (side ? SK.speed[u.k] : (FIELD.speed[u.k] || 1) * SK.run) * 1.4);
            const k = Math.min(1, dt / (left + dt), (top * dt) / 1000 / d); q.x += dx * k; q.y += dy * k;
          }
          q.u = u; q.f = f; q.side = side; q.k = u.k; q.i = u.i; q.g = side ? 0 : u.g; q.xm = f.foe.type === 'deer';
          q.hid = side && !f.on && f.foe.type !== 'boar'; // nog thuis: die tekent het kamp (of het kampje bij het rendier) zelf
          units.push(q);
        });
      }
      this.fights.push({ f, units });
    }
    // wie niet meer vecht: soldaten stappen verder in hun groep, het dier wandelt verder
    for (const [key, q] of this.pos) {
      if (seen.has(key)) continue;
      this.pos.delete(key);
      if (q.side) { if (q.k === 'boar') this.boar.set(q.f.foe.id, { x: q.x, y: q.y }); } else if (q.g) { const l = this.out.get(q.g) || []; l.push({ k: q.k, x: q.x, y: q.y, m: q.m }); this.out.set(q.g, l); }
    }
    for (const sc of this.fights) for (const q of sc.units) if (q.g) { this.v.squads.delete(q.g); this.out.delete(q.g); }
    this.fallen = this.fallen.filter((q) => now - q.died < DIE_MS && now >= q.died);
    this.shots = this.shots.filter((q) => now < q.t1 && now > q.t0 - 1000);
    return this.fights;
  }

  // de figuren van een groep die net uit een gevecht komt (één keer)
  release(gid) { const l = this.out.get(gid); this.out.delete(gid); return l || null; }

  // het dier wandelt na een gevecht van waar het stond naar zijn gewone plek
  homeward(id, want, dt) {
    const p = this.boar.get(id); if (!p) return want;
    const d = Math.hypot(want.x - p.x, want.y - p.y); const v = (0.9 * dt) / 1000;
    if (d <= v || d > 4) { this.boar.delete(id); return want; }
    p.x += ((want.x - p.x) / d) * v; p.y += ((want.y - p.y) / d) * v;
    return { x: p.x, y: p.y };
  }

  busy(type, id = 0) { return this.fights.some((sc) => sc.f.foe.type === type && (sc.f.foe.id || 0) === id && (type === 'boar' || sc.f.on > 0)); }
  has(gid) { return this.fights.some((sc) => sc.units.some((q) => q.g === gid)); }
  figs(gid) { const out = []; for (const sc of this.fights) for (const q of sc.units) if (q.g === gid) out.push(q); return out; }
  inGate(gid, seg) { return this.figs(gid).some((q) => inGate(seg, q.x, q.y, 0.5)); }

  items(items, shown, depth) {
    for (const sc of this.fights) for (const q of sc.units) if (!q.hid && shown(q.x, q.y)) items.push({ depth: depth(q.x, q.y), kind: 'fighter', q });
    for (const q of this.fallen) if (shown(q.x, q.y)) items.push({ depth: q.x + q.y - 0.2, kind: 'fighter', q });
  }

  // welke vijand staat er onder de muis (wereldpixels)? { type, id }
  foeAt(w) {
    let best = null; let bd = Infinity; const tol = Math.max(15, 17 / this.v.cam.zoom);
    for (const sc of this.fights) for (const q of sc.units) {
      if (!q.side || q.hid) continue;
      const p = toWorld(q.x, q.y); const h = q.k === 'boar' ? 20 : tol;
      if (Math.abs(w.x - p.x) > h || w.y > p.y + 9 || w.y < p.y - 34) continue;
      const d = Math.abs(w.x - p.x) + Math.abs(w.y - (p.y - 11));
      if (d < bd) { bd = d; best = { type: sc.f.foe.type, id: sc.f.foe.id || 0, x: q.x, y: q.y }; }
    }
    return best;
  }

  // op de grond: ringen onder je gekozen soldaten, waar ze naartoe lopen en hoe ver ze schieten. sel(groep) = wie is er gekozen
  ground(ctx, t, now, sel) {
    const s = this.v.state;
    for (const sc of this.fights) {
      const by = new Map(); for (const q of sc.units) if (q.g) { const l = by.get(q.g); if (l) l.push(q); else by.set(q.g, [q]); }
      for (const [gid, l] of by) {
        const g = (s.field || []).find((x) => x.id === gid); const m = g && sel(g, l); if (!m) continue;
        const pulse = 0.65 + Math.sin(t * 0.008) * 0.25;
        let cx = 0; let cy = 0; let n = 0; let R = 0;
        for (const q of l) {
          const mine = m(q); const p = toWorld(q.x, q.y); const big = isMounted(q.k) || gaitOf(q.k) !== 'p'; const rx = big ? 13 : 8.5; const far = shootRange(q.k);
          if (mine) { cx += q.x; cy += q.y; n++; if (far) R = R ? Math.min(R, far) : far; }
          const wait = mine && far && q.u.cd > now ? 1 - (q.u.cd - now) / (rateOf(q.k) - aimOf(q.k)) : 1; // hoe ver is hij met herladen?
          ctx.lineWidth = mine ? 2 : 1;
          ctx.strokeStyle = mine && wait >= 1 ? `rgba(255,225,90,${pulse})` : 'rgba(255,225,90,0.3)';
          ctx.beginPath(); ctx.ellipse(p.x, p.y + 0.5, rx, rx / 2, 0, 0, Math.PI * 2);
          if (mine) { ctx.fillStyle = 'rgba(255,225,90,0.14)'; ctx.fill(); }
          ctx.stroke();
          if (mine && wait < 1) { ctx.strokeStyle = 'rgba(255,205,70,0.95)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(p.x, p.y + 0.5, rx, rx / 2, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, wait)); ctx.stroke(); }
        }
        if (!n) continue;
        const c = toWorld(cx / n, cy / n);
        if (R) { // zo ver schieten ze
          ctx.strokeStyle = 'rgba(255,240,190,0.4)'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 6]);
          ctx.beginPath(); ctx.ellipse(c.x, c.y, R * RX, R * RY, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        }
        if (g.mv) { // hun weg
          const w = l.reduce((a, q) => Math.min(a, q.u.ar ? 1e9 : q.u.w || 0), 1e9); if (w > 1e8) continue;
          ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(255,240,180,0.65)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(c.x, c.y); for (const [x, y] of g.mv.p.slice(w)) { const q = toWorld(x, y); ctx.lineTo(q.x, q.y); } ctx.stroke(); ctx.setLineDash([]);
          const e = toWorld(g.mv.d[0], g.mv.d[1]); A.flag(ctx, e.x, e.y, 16, '#ffe28a', t, 0.6);
        }
      }
    }
  }

  // gouden pijltje boven de ene soldaat die je koos
  marker(ctx, t, q) {
    const p = toWorld(q.x, q.y); const y = p.y - (UNITS[q.k] && UNITS[q.k].type === 'cav' ? 52 : 45) + Math.sin(t * 0.008) * 1.5;
    ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = 'rgba(60,35,5,0.9)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(p.x - 5, y - 7); ctx.lineTo(p.x + 5, y - 7); ctx.lineTo(p.x, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // Aanvalsbeweging (0..1, 0 = de slag of het schot): na een slag haalt hij uit tot 'klaar', en pas vlak voor de volgende slag slaat hij
  // echt toe. Eén beweging per slag, en ze valt samen met wat er in de simulatie gebeurt.
  swing(u, now) {
    if (!FIG.hasAttackAnim(u.k) || !(u.wu || u.tg || (u.at && now - u.at < 600))) return null;
    const ready = FIG.attackReady(u.k); const age = u.at ? now - u.at : Infinity;
    const a = Math.min(ready, Math.max(0, age) / (UNITS[u.k].rate || 1500));
    if (!u.wu) return a;
    const aim = u.k === 'boar' || u.k === 'barbarian' ? SK.foeSwing : aimOf(u.k);
    return Math.min(0.999, Math.max(a, ready + (1 - ready) * (1 - Math.max(0, u.wu - now) / aim)));
  }

  draw(ctx, q, t, now) {
    const p = toWorld(q.x, q.y);
    if (q.died != null) { // gesneuveld: valt om en vervaagt
      const age = Math.min(1, (now - q.died) / DIE_MS);
      ctx.save(); ctx.globalAlpha = 1 - Math.max(0, age - 0.6) * 2.4;
      this.figure(ctx, q, p.x, p.y, t, { die: Math.min(1, (now - q.died) / 620), face: q.m.face || 0 });
      ctx.restore();
      return;
    }
    const u = q.u; const foe = u.tg && this.pos.get(`${q.f.id}|${u.tg}`);
    const m = q.m.step(q.x, q.y, t, gaitOf(q.k), q.k === 'boar' ? 1.3 : 1, foe ? FIG.octant(foe.x - q.x, foe.y - q.y) : null);
    this.figure(ctx, q, p.x, p.y, t, m.moving ? m.opts() : { face: m.face, walking: false, attack: this.swing(u, now) });
    if (m.beat && m.run && isMounted(q.k)) this.v.particles.step(p.x, p.y);
    const max = maxHp(q.k);
    if (u.hp < max) lifeBar(ctx, p.x, p.y - (q.k === 'elephant' ? 50 : UNITS[q.k] && UNITS[q.k].type === 'cav' ? 38 : 30), u.hp / max, q.k === 'elephant' || q.k === 'boar' ? 20 : 12, q.side);
  }

  // o = beweging van de figuur (motion.js Mover.opts, of attack / die / face)
  figure(ctx, q, x, y, t, o) {
    const civ = this.v.state.civ;
    if (q.k === 'barbarian') A.person(ctx, x, y, { ...o, ...barbLook(((q.u || q).n || q.i) - 1, q.xm) });
    else if (q.k === 'boar') FIG.beast(ctx, x, y, { ...o, look: beastOf(civ).look, s: 1.3 });
    else if (q.k === 'villager') A.person(ctx, x, y, { ...o, s: 0.95, body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'axe', civ });
    else this.v.drawSoldier(ctx, { kind: q.k, gx: q.x, gy: q.y, ...o }, x, y, t);
  }

  // pijlen, kogels en stenen vliegen naar hun doelwit
  drawShots(ctx, now) {
    const fire = !!(this.v.state.tech || {}).firestones;
    for (const s of this.shots) {
      const f = (now - s.t0) / (s.t1 - s.t0); if (f < 0 || f > 1) continue;
      const to = this.pos.get(s.to); if (to) { s.tx = to.x; s.ty = to.y; }
      const a = toWorld(s.x, s.y); const b = toWorld(s.tx, s.ty); const h = 6 + Math.hypot(b.x - a.x, b.y - a.y) * 0.08;
      const x = a.x + (b.x - a.x) * f; const y = a.y - 14 + (b.y - a.y + 4) * f - Math.sin(f * Math.PI) * h;
      const ang = Math.atan2((b.y - a.y + 4) - Math.cos(f * Math.PI) * h * Math.PI, b.x - a.x);
      A.shot(ctx, x, y, ang, 0.85 * Math.max(1, 1 / this.v.cam.zoom), s.k === 'stonethrower' ? 'stone' : s.k === 'catapult' ? (fire ? 'firestone' : 'stone') : s.k === 'bombard' ? 'ball' : s.k === 'janissary' ? 'bullet' : 'arrow'); // (uitgezoomd groter: anders zie je ze niet)
    }
  }

  // een vijand die niet vecht maar nog wonden heeft: { p, at, n } of null
  wounds(type, id = 0) { return foeWounds(this.v.state, type, id); }
}

export function lifeBar(ctx, x, y, frac, w = 12, foe = false) {
  frac = Math.max(0, Math.min(1, frac));
  ctx.fillStyle = 'rgba(20,12,6,0.7)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 4);
  ctx.fillStyle = frac > 0.6 ? '#62d44c' : frac > 0.3 ? '#f2c230' : '#e2452f'; ctx.fillRect(x - w / 2, y, w * frac, 2);
  if (foe) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x - w / 2, y, w * frac, 0.7); }
}
