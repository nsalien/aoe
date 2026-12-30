// Gevechten in je eigen gebied (het wild, het barbarenkamp, de bewakers van het rendier), mannetje per mannetje en met echte plaatsen:
// iedereen loopt, mikt en slaat apart (SKIRMISH in rules.js). Een schutter staat even stil om te mikken en herlaadt daarna; in die tijd
// kan hij weglopen, zodat de vijand hem niet inhaalt. Wie dichtbij moet komen om te slaan, komt ook binnen het bereik van de vijand.
//
// Alles gebeurt op vaste tikken van de klok (t deelbaar door SKIRMISH.tick) en enkel met + - x / en een wortel: server en browser rekenen
// exact hetzelfde uit, in één keer of in stukjes. sim.js roept de tikken op (runFights) en verwerkt wat er gebeurt (settleFights).
//
// Eén gevecht f, bewaard in state.terr.fights (ook als er even niemand vecht: de vijand onthoudt zijn wonden):
//   foe   { type: 'boar' | 'camp' | 'deer', id }        ma   schade van je soldaten x dit (smidse)
//   a     je soldaten { i: nummer, k: soort, hp, g: groep, o: plaats in de groep, x, y }, met verder enkel wat nodig is:
//         cd = vanaf dan kan hij weer aanvallen, wu = de slag of het schot dat hij nu uithaalt valt op dit moment, tg = doelwit,
//         at = zijn laatste slag, w = welk punt van zijn weg, dr = er ligt iets tussen (langs de weg rt), ar = hij is er, bk = zo lang al geblokkeerd
//   b     de vijand, idem met hx, hy = zijn plaats thuis en rs = tot dan staat hij stil na een slag
//   sh    pijlen onderweg [{ t: aankomst, i: doelwit, d: schade, f: van wie }]
//   on    0 = thuis, 1 = op jacht, 2 = op weg naar huis        ig   tot dan trekt hij zich van niets iets aan (kan niet bij je)
//   cb    de laatste klap (van eender wie)      up   sinds dan is hij op jacht      jt   het laatste bevel
//   hit    de laatste treffer op de vijand (0 = hij is gezond)
//   lost  { groep: { soort: aantal } } = gesneuveld     killed = zoveel vijanden     rt = hun weg rond water en muren
// Van een groep (g in state.field) gebruiken we g.order (een aanval op deze vijand?) en g.mv = { p: [[x, y], ...], d: [x, y], n } = haar weg.
import { UNITS, FIELD, SKIRMISH as SK } from './rules.js';

export const maxHp = (k) => (UNITS[k] && UNITS[k].hp) || 30;

// schade van één slag van a op b (arm = pantser van b maal dit, zie ELITE in rules.js)
export function hitDamage(ka, kb, mult = 1, arm = 1) {
  const a = UNITS[ka]; const b = UNITS[kb];
  if (!a || !b) return 1;
  if (a.wallsOnly) return 0; // een stormram slaat enkel op muren
  let bonus = 0;
  if (a.bonus) for (const t of Object.keys(a.bonus)) if (t === b.type || (t === 'unique' && b.unique)) bonus += a.bonus[t];
  const armor = (b.def ? b.def[a.type] || 0 : 0) * arm * (1 - (a.pierce || 0)); // kogels gaan door pantser (janitsaar)
  return Math.max(0.5, (a.dmg || 1) * (1 + bonus) * mult * (FIELD.armorK / (FIELD.armorK + armor)));
}

// tijd tussen twee slagen in je gebied (ook voor de animatie in de browser)
export const rateOf = (k) => Math.round(((UNITS[k] && UNITS[k].rate) || 1500) * (FIELD.fightPace || 1));
// zo lang staat hij stil voor zijn slag of schot valt (wie heel snel schiet, mikt korter)
export const aimOf = (k) => Math.min(shootRange(k) ? SK.aim : SK.swing, Math.round(rateOf(k) * 0.4));
export const shootRange = (k) => SK.range[k] || 0;
const girth = (k) => (k === 'boar' ? 0.42 : k === 'elephant' ? 0.5 : UNITS[k] && UNITS[k].type === 'cav' ? 0.3 : 0.16);
export const reachOf = (a, b) => SK.reach + girth(a) + girth(b);
const runSpeed = (k) => (FIELD.speed[k] || 1) * SK.run;

const R3 = (v) => Math.round(v * 1000) / 1000;
const len = (dx, dy) => Math.sqrt(dx * dx + dy * dy);

// Plaats nummer o in een groep van n: een spiraal rond het midden (op twee decimalen, zodat elke browser hetzelfde uitkomt).
const SLOTS = [];
export function slotOf(o, n = 1) {
  for (let i = SLOTS.length; i <= o; i++) { const r = 0.42 * Math.sqrt(i); SLOTS.push([Math.round(r * Math.cos(i * 2.4) * 100) / 100, Math.round(r * Math.sin(i * 2.4) * 100) / 100]); }
  const k = n > 40 ? Math.sqrt(40 / n) : 1; // een heel leger staat dichter op elkaar
  return [SLOTS[o][0] * k, SLOTS[o][1] * k];
}

// Eén kant als losse mannetjes: units = { soort: aantal }, hp = { soort: [levens van wie gewond is] }
export function combatants(units, hp = null) {
  const out = [];
  for (const k of Object.keys(units || {})) {
    const list = (hp && hp[k]) || [];
    for (let i = 0; i < (units[k] || 0); i++) out.push({ k, hp: list[i] != null ? list[i] : maxHp(k) });
  }
  return out;
}

// is er iets te rekenen, of ligt het stil (iedereen thuis, enkel wonden die nog genezen)?
export const fightActive = (f) => f.a.length > 0 || f.on > 0;
// valt groep g deze vijand aan? (anders loopt ze ergens heen, of blijft ze staan en slaat ze wie te dicht komt)
export const attacks = (g, f) => !!g.order && g.order.type === f.foe.type && (f.foe.type !== 'boar' || g.order.id === f.foe.id);

// Een nieuw bevel voor een groep in een gevecht: wie aan het mikken was, stopt daarmee (zijn herlaadtijd loopt gewoon door).
export function fightOrder(f, gid) {
  for (const u of f.a) if (u.g === gid) { delete u.wu; delete u.tg; delete u.ar; delete u.w; delete u.bk; delete u.dr; }
}

// soldaten van een groep, als { units, hp } (voor als ze het gevecht verlaat)
export function soldiersOf(list) {
  const units = {}; const hp = {};
  for (const u of list) { units[u.k] = (units[u.k] || 0) + 1; (hp[u.k] || (hp[u.k] = [])).push(Math.round(u.hp * 10) / 10); }
  return { units, hp };
}
export function centerOf(list) {
  let x = 0; let y = 0;
  for (const u of list) { x += u.x; y += u.y; }
  return { x: R3(x / list.length), y: R3(y / list.length) };
}

// Wie staat er te vechten, en waar? Een raster van halve tegels per kant, zodat niemand met iedereen moet vergelijken (honderd man =
// tienduizend paren per tik, en de server heeft maar ±10 ms per verzoek). Enkel wie staat te slaan of te schieten, is een hindernis: wie
// onderweg is, laat zijn makkers door (anders raakt een groot leger in de knoop en vechten enkel de voorsten).
const CW = 112; const NEXT = new Int16Array(4096); const HEAD = new Int16Array(CW * CW);
const cellOf = (v) => { const c = Math.floor((v + 22) * 2); return c < 1 ? 1 : c > CW - 2 ? CW - 2 : c; };
function crowdGrid(L, t) {
  HEAD.fill(-1);
  const n = Math.min(L.length, NEXT.length);
  for (let i = 0; i < n; i++) { const o = L[i]; if (o.hp <= 0 || !(o.wu || o.cd > t)) continue; const c = cellOf(L[i].y) * CW + cellOf(L[i].x); NEXT[i] = HEAD[c]; HEAD[c] = i; }
}
// zou u op (x, y) tegen een makker botsen? (enkel als hij er dichter bij komt dan hij nu is)
function bumps(L, u, x, y) {
  const cx = cellOf(x); const cy = cellOf(y);
  for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
    for (let k = HEAD[j * CW + i]; k >= 0; k = NEXT[k]) {
      const o = L[k]; if (o === u || o.hp <= 0) continue;
      const ax = o.x - x; const ay = o.y - y; const q = ax * ax + ay * ay;
      if (q < 0.109 && q < (o.x - u.x) * (o.x - u.x) + (o.y - u.y) * (o.y - u.y)) return true;
    }
  }
  return false;
}
// Tijdens de tikken heeft elk mannetje altijd dezelfde velden (0 = niets): zo rekent de server een stuk sneller. Bewaard wordt enkel wat
// iets zegt (slim), want een stad is één rij in de database. t = de laatste tik.
export const wide = (u) => ({ i: u.i, k: u.k, hp: u.hp, x: u.x, y: u.y, g: u.g || 0, o: u.o || 0, n: u.n || 0, hx: u.hx || 0, hy: u.hy || 0, cd: u.cd || 0, wu: u.wu || 0, tg: u.tg || 0, at: u.at || 0, rs: u.rs || 0, w: u.w || 0, dr: u.dr || 0, ar: u.ar || 0, bk: u.bk || 0 });
export function slim(u, t) {
  const o = u.g ? { i: u.i, k: u.k, hp: u.hp, g: u.g, o: u.o, x: u.x, y: u.y } : { i: u.i, n: u.n, k: u.k, hp: u.hp, x: u.x, y: u.y, hx: u.hx, hy: u.hy };
  if (u.cd > t) o.cd = u.cd; if (u.wu) o.wu = u.wu; if (u.tg) o.tg = u.tg; if (u.at && t - u.at < 5000) o.at = u.at; if (u.rs > t) o.rs = u.rs;
  if (u.w) o.w = u.w; if (u.dr) o.dr = 1; if (u.ar) o.ar = 1; if (u.bk) o.bk = u.bk;
  return o;
}
// een gevecht opzoekbaar op nummer (blijft geldig tot er iemand bij komt: wie valt, heeft hp 0)
export function indexOf(f) { const m = []; for (const u of f.a) m[u.i] = u; for (const u of f.b) m[u.i] = u; return m; }

// Eén tik van een gevecht, op tijdstip t (dt = zo lang duurt hij, gewoon SKIRMISH.tick). E = de omgeving, van sim.js:
//   open(x, y, foe) / free(x0, y0, x1, y1, foe)   mag je daar lopen, is de lijn vrij (foe: voor de vijand is een poort dicht)
//   path(from, to, foe)   { p: [[x, y], ...], ok } = de weg, ok = hij komt er echt
//   dt, index             duur van een tik, en de soldaten en vijanden op nummer (indexOf)
//   group(id)             de groep; todo.push(...) = wat sim.js moet verwerken: { k: 'won' | 'wiped' | 'arrived' | 'left' | 'home', f, g }
//   ev(e)                 (enkel in de browser) schoten, treffers en missers, voor het beeld
export function fightTick(f, t, E) {
  const A = f.a; const B = f.b; const slow = t % SK.slow === 0; const ix = E.index; const dt = E.dt;
  const find = (i) => { const u = ix[i]; return u && u.hp > 0 ? u : null; };
  let dead = false; let came = false;
  const hurt = (u, d, side, by) => {
    u.hp = R3(u.hp - d); f.cb = t;
    if (side) { f.hit = t; if (f.on !== 1 && !(f.ig > t)) f.on = 1; }
    if (E.ev) E.ev({ e: 'hit', t, f, u, side, by });
    if (u.hp > 0) return;
    u.hp = 0; dead = true;
    if (side) f.killed = (f.killed || 0) + 1;
    E.die(f, u, side);
    if (E.ev) E.ev({ e: 'die', t, f, u, side });
  };

  // pijlen die nu aankomen
  if (f.sh) {
    for (const s of f.sh) if (s.t <= t) { const q = find(s.i); if (q) hurt(q, s.d, 1, s.f); }
    f.sh = f.sh.filter((s) => s.t > t);
    if (!f.sh.length) delete f.sh;
  }

  // een stap naar (x, y): 2 = hij is er, 1 = onderweg, 0 = geblokkeerd. crowd = niet door zijn makkers heen lopen.
  let grid = null;
  const step = (u, x, y, v, foe, crowd) => {
    let dx = x - u.x; let dy = y - u.y; const d = len(dx, dy);
    if (d < 0.02) return 2;
    const s = Math.min(d, (v * dt) / 1000); dx /= d; dy /= d;
    if (crowd) {
      if (grid !== crowd) { crowdGrid(crowd, t); grid = crowd; }
      if (bumps(crowd, u, u.x + dx * s, u.y + dy * s)) { // eromheen: 75 graden opzij, de een links en de ander rechts
        const q = u.i & 1 ? 0.9659 : -0.9659; const ex = dx * 0.2588 - dy * q; const ey = dy * 0.2588 + dx * q;
        if (bumps(crowd, u, u.x + ex * s, u.y + ey * s)) return 1; // geen plaats: even wachten
        dx = ex; dy = ey;
      }
    }
    const nx = R3(u.x + dx * s); const ny = R3(u.y + dy * s);
    if (E.open(nx, ny, foe) || !E.open(u.x, u.y, foe)) { u.x = nx; u.y = ny; return s >= d - 0.02 ? 2 : 1; }
    // langs de oever of de muur schuiven
    const sx = R3(u.x + Math.sign(dx) * s); const sy = R3(u.y + Math.sign(dy) * s);
    const okx = Math.abs(dx) > 0.02 && E.open(sx, u.y, foe); const oky = Math.abs(dy) > 0.02 && E.open(u.x, sy, foe);
    if (okx && (!oky || Math.abs(dx) >= Math.abs(dy))) { u.x = sx; return 1; }
    if (oky) { u.y = sy; return 1; }
    return 0;
  };
  // Naar een vijand toe: recht als dat kan (om de 4 tikken nagekeken), anders langs de gedeelde weg van zijn kant (hooguit één keer per
  // seconde opnieuw gezocht).
  const n = Math.round(t / SK.tick);
  const chase = (u, q, v, foe, hold, crowd, home) => {
    if ((n + u.i) % 4 < 1 + (dt > SK.tick)) { if (E.free(u.x, u.y, q.x, q.y, foe)) { if (u.dr) { u.dr = 0; u.w = 0; } } else u.dr = 1; }
    if (!u.dr) return step(u, q.x, q.y, v, foe, home ? null : crowd);
    let r = hold.rt;
    if (!r || t - r.at >= 1000) { r = hold.rt = { at: t, ...E.path(u, q, foe) }; for (const o of crowd) if (o.g === u.g) o.w = 0; }
    if (!r.ok) return -1;
    let w = u.w;
    while (w < r.p.length - 1 && len(r.p[w][0] - u.x, r.p[w][1] - u.y) < 0.45) w++;
    if (w) u.w = w;
    return step(u, r.p[w][0], r.p[w][1], v, foe, home ? null : crowd);
  };
  // het dichtste doelwit; wie al veel makkers op zich heeft, telt wat verder (zo pakt iedereen iemand)
  const turn = (u) => (n + u.i) % 5 === 0; // elk om de beurt kijken ze of er iemand dichterbij is
  const load = (L) => { const c = []; for (const u of L) if (u.tg && u.hp > 0) c[u.tg] = (c[u.tg] || 0) + 1; return c; };
  const pick = (u, L, c, max) => {
    let best = null; let bd = Infinity;
    for (const q of L) {
      if (q.hp <= 0) continue;
      const dx = q.x - u.x; const dy = q.y - u.y; if (dx > max || dx < -max || dy > max || dy < -max) continue;
      const d = len(dx, dy); if (d > max) continue;
      const v = d + 0.3 * Math.max(0, (c[q.i] || 0) - (u.tg === q.i ? 1 : 0));
      if (v < bd) { bd = v; best = q; }
    }
    return best;
  };

  // ---------- je soldaten ----------
  let na = null; let gid = -1; let g = null; let atk = false; const foes = B.length > 0;
  for (const u of A) {
    if (u.hp <= 0) continue;
    if (u.g !== gid) { gid = u.g; g = E.group(gid); atk = attacks(g, f); }
    if (g.mv && !u.ar) { // hij loopt naar zijn nieuwe plaats en doet verder niets
      const P = g.mv.p; const last = P.length - 1; let w = u.w; const [ox, oy] = slotOf(u.o, g.mv.n);
      while (w < last && len(P[w][0] - u.x, P[w][1] - u.y) < 0.6) w++;
      if (w) u.w = w;
      const r = step(u, P[w][0] + (w === last ? ox : 0), P[w][1] + (w === last ? oy : 0), runSpeed(u.k), false, null);
      if (r) u.bk = 0; else u.bk++;
      if ((r === 2 && w === last) || u.bk > 12) { u.ar = 1; came = true; u.w = 0; u.bk = 0; }
      continue;
    }
    if (!foes) continue;
    const far = shootRange(u.k);
    let q = u.tg ? find(u.tg) : null;
    if (u.wu) {
      if (t < u.wu) continue;
      u.wu = 0; u.at = t; u.cd = t + rateOf(u.k) - aimOf(u.k);
      if (!q) continue;
      const d = len(q.x - u.x, q.y - u.y); const dmg = R3(hitDamage(u.k, q.k, f.ma || 1));
      if (far) {
        if (d > far + 1.2) continue; // te ver weg gelopen
        const land = t + SK.tick * Math.max(2, Math.round(d * 0.9));
        (f.sh || (f.sh = [])).push({ t: land, i: q.i, d: dmg, f: u.i });
        if (E.ev) E.ev({ e: 'shot', t, f, u, q, land });
      } else if (d <= reachOf(u.k, q.k) + SK.slack) hurt(q, dmg, 1, u.i);
      continue;
    }
    if (f.on !== 1 && !atk) continue; // een vijand die met rust gelaten wordt, laten ze met rust
    if (far && u.cd > t && q && !atk) continue; // hij herlaadt
    const shy = UNITS[u.k].support || UNITS[u.k].wallsOnly; // een priester of een ram blijft achter de troepen
    const see = atk ? Infinity : far || SK.guard;
    let d = q ? len(q.x - u.x, q.y - u.y) : Infinity;
    if (!q || d > see || (!(u.cd > t) && turn(u))) { q = pick(u, B, na || (na = load(A)), see); if (q) { u.tg = q.i; d = len(q.x - u.x, q.y - u.y); } else { u.tg = 0; continue; } }
    if (d <= (far || reachOf(u.k, q.k))) { if (!(u.cd > t) && !UNITS[u.k].wallsOnly) u.wu = t + aimOf(u.k); } else if (shy ? atk && d > 3 : atk || !far) chase(u, q, runSpeed(u.k), false, g, A);
  }

  // ---------- de vijand ----------
  if (slow) mood(f, t, E);
  if (f.on === 1) {
    let nb = null; const many = B.length > 1;
    for (const u of B) {
      if (u.hp <= 0) continue;
      if (u.rs > t) continue;
      let q = u.tg ? find(u.tg) : null;
      if (u.wu) {
        if (t < u.wu) continue;
        u.wu = 0; u.at = t; u.cd = t + rateOf(u.k) - SK.foeSwing; u.rs = t + SK.rest;
        // (een schutter kan wegstappen; wie zelf van dichtbij vecht, krijgt de klap altijd)
        if (q && len(q.x - u.x, q.y - u.y) <= reachOf(u.k, q.k) + (shootRange(q.k) ? SK.slack : 1.5)) hurt(q, R3(hitDamage(u.k, q.k)), 0, u.i);
        else if (q && E.ev) E.ev({ e: 'miss', t, f, u: q, by: u.i });
        continue;
      }
      if (!q || (!(u.cd > t) && turn(u))) { q = pick(u, A, nb || (nb = load(B)), SK.sight); if (q) u.tg = q.i; else { u.tg = 0; continue; } }
      if (len(q.x - u.x, q.y - u.y) <= reachOf(u.k, q.k)) { if (!(u.cd > t)) u.wu = t + SK.foeSwing; continue; }
      // niet iedereen loopt even snel: een bende rekt zich uit, en de voorste kan je apart nemen
      if (chase(u, q, SK.speed[u.k] * (many ? 0.93 + 0.035 * (u.i % 5) : 1), true, f, B) < 0) { f.on = 2; f.ig = t + SK.shun; break; }
    }
  } else if (f.on === 2) {
    let home = true;
    for (const u of B) {
      if (u.hp <= 0) continue;
      u.wu = 0; u.tg = 0;
      if (len(u.hx - u.x, u.hy - u.y) < 0.03) { u.x = u.hx; u.y = u.hy; continue; }
      home = false;
      if (chase(u, { x: u.hx, y: u.hy }, SK.speed[u.k] * 1.1, true, f, B, true) <= 0) u.bk++; else u.bk = 0;
      if (u.bk > 30) { u.x = u.hx; u.y = u.hy; u.bk = 0; } // zit vast (kan haast niet): thuis
    }
    if (home) { f.on = 0; delete f.rt; for (const u of B) { u.w = 0; u.bk = 0; u.dr = 0; } E.todo.push({ k: 'home', f }); }
  }

  // ---------- wat is er veranderd? ----------
  if (!dead && !came && !slow) return;
  const had = new Map(); // groepen die er waren: hoeveel leven er nog, hoeveel zijn er aangekomen
  for (const u of f.a) { let c = had.get(u.g); if (!c) had.set(u.g, c = [0, 0]); if (u.hp > 0) { c[0]++; if (u.ar) c[1]++; } }
  if (dead) {
    f.a = A.filter((u) => u.hp > 0); f.b = B.filter((u) => u.hp > 0);
    if (!f.b.length) { E.todo.push({ k: 'won', f }); return; }
  }
  for (const [id, [live, still]] of had) {
    const x = E.group(id);
    if (!live) E.todo.push({ k: 'wiped', f, g: x });
    else if (x.mv && still === live) E.todo.push({ k: 'arrived', f, g: x });
    else if (slow && leaves(f, x, id, t)) E.todo.push({ k: 'left', f, g: x });
  }
}

// zoveel ms duurt een tik van dit gevecht (veel volk: dubbel zo lang)
export const tickOf = (f) => (f.a.length + f.b.length > SK.big ? 2 * SK.tick : SK.tick);

// Niemand kijkt: het gevecht in één keer afronden, zonder plaatsen. Beide kanten slaan er seconde na seconde op los met wat er nog leeft, de
// schutters beginnen eerder, en rond één vijand is maar plaats voor een paar man. Geeft terug wanneer het gedaan is.
export function quickFight(f, t, fights, die) {
  const A = f.a.filter((u) => fights(u.g) && u.hp > 0); const B = f.b.filter((u) => u.hp > 0);
  const dps = (u, k, m) => (hitDamage(u.k, k, m) * 1000) / rateOf(u.k);
  let s = 0; let ia = 0; let ib = 0; // wie vooraan staat, valt eerst
  for (; s < 600 && ia < A.length && ib < B.length; s++) {
    let da = 0; let db = 0; let close = 0; const room = 6 * (B.length - ib);
    for (let i = ia; i < A.length; i++) { const u = A[i]; if (shootRange(u.k)) da += dps(u, B[ib].k, f.ma || 1); else if (s >= 3 && close++ < room) da += dps(u, B[ib].k, f.ma || 1); }
    if (s >= 3) for (let i = ib; i < B.length; i++) db += dps(B[i], A[ia].k, 1);
    if (da < 0.01 && db < 0.01 && s > 3) break;
    for (let d = da * 0.9; d > 0 && ib < B.length;) { const u = B[ib]; const q = Math.min(d, u.hp); u.hp = R3(u.hp - q); d -= q; if (u.hp <= 0) { ib++; die(u, 1); } }
    for (let d = db * 0.9; d > 0 && ia < A.length;) { const u = A[ia]; const q = Math.min(d, u.hp); u.hp = R3(u.hp - q); d -= q; if (u.hp <= 0) { ia++; die(u, 0); } }
  }
  const end = (Math.floor(t / SK.tick) + 1 + s * 10) * SK.tick;
  f.a = f.a.filter((u) => u.hp > 0); f.b = B.slice(ib);
  if (B.some((u) => u.hp < maxHp(u.k)) || ib) f.hit = end;
  f.cb = end; delete f.sh;
  return end;
}

// Wil de vijand vechten? Thuis wordt hij wakker als er iemand te dicht komt; op jacht geeft hij op als je weg bent.
function mood(f, t, E) {
  const near = (max) => { const m = max * max; for (const b of f.b) for (const u of f.a) if (u.hp > 0 && (u.x - b.x) * (u.x - b.x) + (u.y - b.y) * (u.y - b.y) < m) return true; return false; };
  if (f.on === 0) { if (f.a.length && near(f.foe.type === 'camp' ? FIELD.aggro : SK.wake)) { f.on = 1; f.up = t; } return; }
  if (f.on === 2) { if (!(f.ig > t) && f.a.length && near(SK.wake)) { f.on = 1; f.up = t; } return; }
  if (!f.a.length || !near(SK.sight)) { f.on = 2; delete f.rt; return; }
  const last = Math.max(f.cb, f.up || 0);
  if (t - last < SK.giveUp) return;
  let away = 0; for (const b of f.b) away = Math.max(away, len(b.x - b.hx, b.y - b.hy));
  if (away > SK.home || t - last > SK.idle) { f.on = 2; delete f.rt; }
}

// Is het gevecht gedaan voor deze groep? Niet als ze aanvalt; wel als niemand haar nog achterna zit en ze buiten bereik is.
function leaves(f, g, id, t) {
  if (t - Math.max(f.cb, f.jt || 0) > SK.idle) return true;
  if (attacks(g, f) && !g.mv) return false;
  const camp = f.foe.type === 'camp' && f.on !== 1; let d = Infinity;
  for (const u of f.a) {
    if (u.g !== id) continue;
    for (const b of f.b) {
      d = Math.min(d, (u.x - b.x) * (u.x - b.x) + (u.y - b.y) * (u.y - b.y));
      if (camp) d = Math.min(d, (u.x - b.hx) * (u.x - b.hx) + (u.y - b.hy) * (u.y - b.hy));
    }
  }
  d = Math.sqrt(d);
  if (f.on === 1) return d > SK.sight - 1;
  return d > (f.foe.type === 'camp' ? FIELD.aggro + 0.5 : SK.wake + 0.5) && (d > SK.near || t - f.cb > 3000);
}
