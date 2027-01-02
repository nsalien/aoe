// Belegering die je zelf bestuurt (of bekijkt). De server is de baas over het verloop; de browser rekent
// tussen twee peilingen exact hetzelfde verder (fieldbattle.js is deterministisch) zodat alles vloeiend beweegt.
// Je eigen bevelen gaan meteen in, met het tijdstip (tik) waarop je tikte; de server voert ze op dezelfde tik uit.
// Je bestuurt regimenten (zoals in Rome: Total War). Kiezen gaat zoals in je stad: 1 tik op een soldaat = enkel die troep
// (krijgt hij een bevel, dan gaat hij apart als eigen regiment), 2 tikken = alle troepen van die soort, ingedrukt houden =
// je hele leger. Een kaartje onderaan of een vaandel kiest een heel regiment. 'Klaar' laat ze staan en wist de keuze.
import { UNITS, FRIENDLY, BUFFS, UPGRADES } from '../shared/rules.js';
import { stepTo, queueOrder, FB, FORMS, formsFor, mobile, aliveN, battleTime, deployLeft, nav, cellOf, inZone, replayBattle, raidReplay, onWall, breachBlock, climbs, isRangedK, upgradeFx, liveUpgrade, eliteUsed, calibrateSteps, setFate, CAL, duelBattle, duelResult } from '../shared/fieldbattle.js';
import { healedText } from '../shared/battle.js';
import { paperHtml, eliteUsedHtml, BTN_SELF } from './command.js';
import { SiegeView, toWorld } from './siegeview.js';
import { icon } from './icons.js';
import { setHTML } from './dom.js';
import * as FX from './fx.js';

// slagen die niemand hoeft te kiezen: met status 'choose' wordt hun slagveld nog klaargemaakt
const PREP_GAP = 150; // ms tussen twee vragen terwijl het slagveld klaargemaakt wordt
const PREP_KINDS = ['practice', 'raid', 'friendly', 'valley'];
const RESULT_WAIT = 10000; // zo lang wachten we na het einde op een uitslag die de server nog aan het verwerken is

// op een smal scherm enkel het kruisje: anders staat deze knop alleen op een tweede rij
const CLOSE = `<button class="btn small ghost bt-close" data-bact="close" aria-label="Sluiten" title="Sluiten">${icon('close')}<span> Sluiten</span></button>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// gewonden die jouw priesters (kant side) na de slag verzorgden: een rij in de uitslag
const healedRow = (r, side, list) => (r.healed && r.healed.side === side ? `<dt>Verzorgd</dt><dd>${list(r.healed.units)} <span class="muted">door ${r.healed.priests} priester${r.healed.priests === 1 ? '' : 's'}, niet meer bij je verliezen</span></dd>` : '');
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const coarse = () => matchMedia('(pointer: coarse)').matches;
const FORM_ICON = { line: 'fline', block: 'fblock', wedge: 'fwedge', loose: 'floose', ring: 'fring', roof: 'froof' };
// wat een regiment nu doet (klein tekentje op het kaartje)
const doing = (r) => (r.st === 'rout' ? 'vlucht' : r.st === 'move' ? 'loopt' : r.st === 'wall' ? 'muur' : (r.st === 'attack' || r.st === 'charge') ? (r.eng ? 'vecht' : 'valt aan') : '');

// muurstuk aangewezen waar je na een bres nog niet door kan (breachBlock in fieldbattle.js)
const BLOCKED = {
  tower: 'Achter dit muurstuk staat een toren. Je kan er pas door als die ook gesloopt is, of kies een ander stuk.',
  building: 'Achter dit muurstuk staat een gebouw: daar geraak je niet door. Kies een stuk met vrije grond erachter.',
  water: 'Bij dit muurstuk ligt water: daar geraak je niet door. Kies een ander stuk.',
};

// Kort getal voor een stand van de slag: gelijk = dezelfde stand (server en browser rekenen exact hetzelfde).
export function stateSum(st) {
  let h = 2166136261;
  const add = (v) => { h = Math.imul(h ^ ((v * 1000) | 0), 16777619); };
  add(st.n); add(st.phase === 'battle' ? 1 : 0); add(st.nv); add(st.cap); add(st.uid); add(st.dw);
  for (const k of [0, 1]) { add(st.ai[k] ? 1 : 0); add(st.ready[k] ? 1 : 0); }
  for (const u of st.units) { add(u.x); add(u.y); add(u.hp); add(u.sq); add(u.tg); add(u.cd); add(u.gs); add(u.sl); add(u.cv); add(u.vt); }
  for (const r of st.regs || []) {
    add(r.st.charCodeAt(0)); add(r.f ? r.f.charCodeAt(0) * 256 + r.f.charCodeAt(1) : 0);
    add(r.x); add(r.y); add(r.fx); add(r.fy); add(r.gx); add(r.gy); add(r.mo); add(r.tr); add(r.tu); add(r.tw); add(r.wid); add(r.path ? r.path.length : 0);
  }
  for (const w of st.walls) add(w.hp);
  return h;
}

// ---------- replay van een automatisch uitgerekende slag ----------
// rec = het recept van de server (/replay, zie saveReplay in game.js) of van een overval (raidReplay in fieldbattle.js).
// De browser speelt de slag na (replayBattle in fieldbattle.js): de computer leidt beide kanten, setFate laat ze
// uitkomen zoals het rapport zegt. Eerst zoekt calibrateSteps (een paar onzichtbare proefrondes, in stukjes per beeld)
// de sterkteverhouding waarbij de slag vanzelf zo verloopt; die bewaren we (localStorage), zodat opnieuw bekijken
// meteen start.
const SPEEDS = [1, 2, 4, 8];
const RP_HINT = 'Replay: zo verliep de slag. De computer leidt beide legers; de uitslag en de verliezen zijn die van het rapport.';
const CAL_LS = 'rvs-rpcal';
function calKey(rec) {
  const s = JSON.stringify(rec);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `${CAL.v}:${(h >>> 0).toString(36)}:${s.length}`;
}
function calLoad(key) {
  try { const o = JSON.parse(localStorage.getItem(CAL_LS) || '{}'); return o[key] ? o[key].c : null; } catch { return null; }
}
function calSave(key, c) {
  try {
    const o = JSON.parse(localStorage.getItem(CAL_LS) || '{}');
    o[key] = { c, at: Date.now() };
    const keys = Object.keys(o).sort((a, b) => o[b].at - o[a].at);
    keys.forEach((k, i) => { if (i >= 20 || Date.now() - o[k].at > 2 * 86400000) delete o[k]; });
    localStorage.setItem(CAL_LS, JSON.stringify(o));
  } catch { /* geen opslag: dan volgende keer opnieuw voorbereiden */ }
}

// Op een gsm mag de pagina zelf niet mee inzoomen (knijpen op de balken boven en onder, of twee keer tikken op een
// kaartje): dan staat alles uitvergroot, vallen knoppen buiten beeld en kan je op het slagveld niet meer terug uitzoomen
// (daar zoomt het spel, niet de browser). Tijdens een slag is de pagina daarom niet schaalbaar (Android zet een al
// ingezoomde pagina dan ook terug op ware grootte); iOS negeert dat, daar houden touch-action (style.css) en
// gesturestart het tegen.
function pageZoomLock(on) {
  const m = document.querySelector('meta[name="viewport"]');
  if (!m) return;
  if (m.dataset.base == null) m.dataset.base = m.getAttribute('content') || '';
  m.setAttribute('content', on ? `${m.dataset.base}, maximum-scale=1, user-scalable=no` : m.dataset.base);
}
let gestureBound = false;
function blockPageGestures() {
  if (gestureBound) return;
  gestureBound = true;
  const stop = (e) => { if (document.body.classList.contains('in-battle')) e.preventDefault(); };
  for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, stop, { passive: false });
}

export class BattleView {
  // opts: { now(), get(path), post(path, body), toast(msg, type, icon), onClose(), unitThumb(k, color), openReports() }
  constructor(opts) {
    this.o = opts;
    this.root = document.createElement('div');
    this.root.className = 'battle';
    this.root.hidden = true;
    // zoomknoppen op het slagveld (ook zonder muiswiel of als knijpen niet lukt): in, uit, het hele slagveld, je troepen
    this.root.innerHTML = `<div class="bt-top"></div><div class="bt-stage"><canvas class="bt-canvas"></canvas><div class="bt-hint"></div>
      <div class="bt-zoom" role="group" aria-label="Zoomen">
        <button class="hudbtn" data-bact="zin" title="Inzoomen (+)" aria-label="Inzoomen">${icon('plus')}</button>
        <button class="hudbtn" data-bact="zout" title="Uitzoomen (−)" aria-label="Uitzoomen">${icon('minus')}</button>
        <button class="hudbtn" data-bact="fit" title="Overzicht: het hele slagveld (0)" aria-label="Overzicht">${icon('expand')}</button>
        <button class="hudbtn" data-bact="focus" title="Naar je troepen (C)" aria-label="Naar je troepen">${icon('target')}</button>
      </div></div>
      <div class="bt-bottom"></div><div class="bt-result" hidden></div>`;
    blockPageGestures();
    // terug in het spel (gsm uit je zak, ander venster dicht): meteen de stand ophalen en het scherm weer aanhouden
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !this.open || this.rp) return;
      this.wake(true);
      this.poll();
    });
    document.body.appendChild(this.root);
    this.cv = this.root.querySelector('canvas');
    this.top = this.root.querySelector('.bt-top');
    this.bottom = this.root.querySelector('.bt-bottom');
    this.hint = this.root.querySelector('.bt-hint');
    this.resultEl = this.root.querySelector('.bt-result');
    this.selU = new Set(); // gekozen soldaten (id)
    this.sel = new Set(); // hun regimenten (id), afgeleid uit selU (zie syncSel)
    this.targets = new Set();
    this.prev = new Map(); // positie één tik eerder (voor vloeiende beweging)
    this.offs = new Map(); // verschil met wat er op het scherm stond toen de server iets anders zei (vervaagt)
    this.pending = []; // eigen bevelen die de server nog niet bevestigde
    this.marks = new Map(); // tik → stateSum van wat we toonden, en alle bevelen die daarin zitten (cid → tik): zie agrees
    this.known = new Map();
    this.alpha = 0;
    this.drag = null; // lijn die je aan het trekken bent (richting en breedte van de formatie)
    this.view = new SiegeView(this.cv, this);
    this.view.cam.onRightDrag = (ph, x0, y0, x1, y1) => this.lineDrag(ph, x0, y0, x1, y1);
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.root.addEventListener('click', (e) => this.onButton(e));
  }

  get open() { return !this.root.hidden; }
  get side() { return this.b && this.b.role === 'def' ? 1 : 0; }
  // vriendschappelijke slag: de naam van je clanlid als de slag nog op hem wacht (anders null)
  // Slag om de Vallei: wie voert het bevel over het leger van jouw clan?
  get cmdName() { const c = this.state && this.state.meta && this.state.meta.cmd; return (c && (this.side ? c.def : c.att)) || 'Je bevelhebber'; }
  get away() {
    const st = this.state;
    if (!st || !st.wait || !st.wait[1 - this.side] || st.phase !== 'deploy' || !this.b || this.b.status !== 'live') return null;
    const info = st.meta && (this.side ? st.meta.att : st.meta.def);
    return (info && info.name) || 'je clanlid';
  }
  // (watch = Slag om de Vallei, een clanlid voert het bevel: enkel meekijken)
  get manual() { return !!this.b && !this.b.watch && (this.b.role === 'att' ? this.b.attMode : this.b.defMode) === 'manual'; }

  show(id, battle = null) {
    if (this.rp) { this.rp = null; this.root.classList.remove('replay'); }
    this.duel = null;
    if (this.id !== id) {
      this.routs = new Map();
      this.id = id; this.b = null; this.state = null; this.srv = null; this.fixed = null; this.clearSel(); this.prev.clear(); this.offs.clear(); this.pending = []; this.fails = 0; this.doneAt = 0;
      this.resultShown = false; this.resultEl.hidden = true; this.view.key = null; this.setLine(false);
    }
    this.root.hidden = false;
    document.body.classList.add('in-battle');
    pageZoomLock(true);
    this.wake(true);
    if (battle) this.apply(battle);
    this.poll();
    clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => this.poll(), FB.pollMs);
    if (!this.raf) this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  // een replay bekijken: geen server meer nodig, de browser speelt de slag zelf na (eigen klok, pauze, sneller)
  showReplay(rec) {
    clearInterval(this.pollTimer); this.pollTimer = null;
    this.routs = new Map(); this.clearSel(); this.prev.clear(); this.offs.clear(); this.pending = [];
    this.resultShown = false; this.resultEl.hidden = true; this.view.key = null; this.setLine(false); this.duel = null;
    this.id = `replay:${rec.id ?? rec.at}`; this.fixed = null; this.srv = null;
    const speed = this.rp ? this.rp.speed : (this.rpSpeed || 2);
    const key = calKey(rec); const cal = calLoad(key);
    // zonder bewaarde kalibratie: eerst voorbereiden (de slag staat zolang stil in haar beginopstelling)
    this.rp = { rec, t: 0, speed, paused: false, endAt: 0, key, prep: cal ? null : { it: calibrateSteps(rec), p: 0 } };
    this.state = replayBattle(rec, cal);
    this.b = { id: this.id, title: rec.title, status: 'live', role: rec.role, kind: rec.kind, attMode: 'auto', defMode: 'auto', replay: true };
    this.root.classList.add('replay');
    this.root.hidden = false;
    document.body.classList.add('in-battle');
    pageZoomLock(true);
    this.view.setBattle(this.state);
    if (!this.rp.prep) this.flashHint(RP_HINT);
    if (!this.raf) this.raf = requestAnimationFrame((t) => this.frame(t));
    this.renderBars(true);
  }

  // Een automatisch uitgerekende slag zelf overspelen: hetzelfde recept als de replay, maar jij voert het bevel over jouw kant en
  // de computer over de andere. Alles gebeurt in de browser (eigen klok, ook pauze) en niets verandert in het spel; op het einde
  // staat jouw uitslag naast die van het rapport.
  showDuel(rec) {
    clearInterval(this.pollTimer); this.pollTimer = null;
    if (this.rp) { this.rp = null; this.root.classList.remove('replay'); }
    this.routs = new Map(); this.clearSel(); this.prev.clear(); this.offs.clear(); this.pending = []; this.fails = 0;
    this.resultShown = false; this.resultEl.hidden = true; this.view.key = null; this.setLine(false);
    this.duel = { rec, t: 0, paused: false, endAt: 0 };
    this.id = `duel:${rec.id ?? rec.at}`; this.fixed = null; this.srv = null;
    this.state = duelBattle(rec);
    const att = rec.role !== 'def';
    this.b = { id: this.id, title: rec.title, status: 'live', role: att ? 'att' : 'def', kind: rec.kind, attMode: att ? 'manual' : 'auto', defMode: att ? 'auto' : 'manual', duel: true };
    this.root.hidden = false;
    document.body.classList.add('in-battle');
    pageZoomLock(true);
    this.wake(true);
    this.view.setBattle(this.state);
    if (!this.raf) this.raf = requestAnimationFrame((t) => this.frame(t));
    this.renderBars(true);
  }

  // de replay voorbereiden: een stukje van de proefrondes per beeld (±12 ms), daarna begint de slag
  prepTick() {
    const rp = this.rp; const pr = rp.prep;
    const t0 = performance.now();
    do {
      const r = pr.it.next();
      if (r.done) {
        calSave(rp.key, r.value);
        setFate(this.state, rp.rec.fate, r.value); // de slag staat nog in haar beginopstelling (tik 0)
        rp.prep = null;
        this.flashHint(RP_HINT);
        this.renderBars(true);
        return;
      }
      pr.p = Math.max(pr.p, r.value || 0);
    } while (performance.now() - t0 < 12);
  }

  // de klok van de slag: in een replay (of een slag die je zelf overspeelt) die van de speler (pauze, sneller), anders die van de server
  clock() { const own = this.rp || this.duel; return own && this.state ? this.state.t0 + own.t : this.o.now(); }

  replayAct(a, el) {
    const rp = this.rp;
    if (!rp) return;
    if (a === 'rpPause') rp.paused = !rp.paused;
    else if (a === 'rpSpeed') { rp.speed = Number(el.dataset.speed) || 1; this.rpSpeed = rp.speed; }
    else if (a === 'rpAgain') this.showReplay(rp.rec);
    else if (a === 'rpEnd' && !rp.prep) { rp.skip = true; rp.paused = false; } // snel naar het einde (per beeld een stuk, de gsm blijft vlot)
  }

  close() {
    if (this.rp) { this.rp.paused = true; this.root.classList.remove('replay'); }
    this.root.hidden = true;
    document.body.classList.remove('in-battle');
    pageZoomLock(false);
    this.wake(false);
    clearInterval(this.pollTimer); this.pollTimer = null;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.setLine(false);
    if (this.o.onClose) this.o.onClose(this.b);
  }

  // Het scherm van de gsm blijft aan zolang je in een slag zit (Wake Lock). Gaat het op slot, dan peilt de browser niet
  // meer, en een slag zonder kijkers rekent de server na FB.staleMs automatisch uit.
  async wake(on) {
    try {
      if (on && !this.wl && !this.wlBusy && navigator.wakeLock && document.visibilityState === 'visible') {
        this.wlBusy = true;
        const wl = await navigator.wakeLock.request('screen');
        this.wlBusy = false;
        if (!this.open) { wl.release().catch(() => {}); return; }
        this.wl = wl;
        wl.addEventListener('release', () => { if (this.wl === wl) this.wl = null; });
      } else if (!on && this.wl) {
        const wl = this.wl; this.wl = null;
        await wl.release();
      }
    } catch { this.wlBusy = false; } // niet ondersteund of geweigerd (bv. batterijbesparing): geen probleem
  }

  // t0 van de slag waarvan we de vaste delen al hebben (dan stuurt de server ze niet opnieuw)
  get have() { return this.fixed && this.fixed.id === this.id ? this.fixed.t0 : null; }

  async poll() {
    if (!this.id || this.polling || document.hidden || this.duel) return;
    // wie meekijkt (Slag om de Vallei), geeft geen bevelen: een derde van de peilingen volstaat, de browser rekent zelf verder
    if (this.b && this.b.watch && this.b.status === 'live' && (this.pollN = (this.pollN || 0) + 1) % 3) return;
    this.polling = true;
    try {
      const h = this.have;
      const r = await this.o.get(`/battle?id=${this.id}${h != null ? `&have=${h}` : ''}`);
      this.fails = 0;
      this.apply(r.battle);
      // net beslist: de uitslag rekent de server pas uit bij de volgende vraag (tickBattle), dus die komt er meteen achteraan (één keer)
      const st = r.battle && r.battle.status === 'live' && r.battle.state;
      if (st && st.over != null && this.askedEnd !== this.id) { this.askedEnd = this.id; setTimeout(() => this.poll(), 0); }
      // het slagveld wordt in stukjes opgebouwd (buildOn in game.js), een per vraag: niet op de gewone peiling wachten
      if (r.battle && r.battle.prep != null) setTimeout(() => this.poll(), PREP_GAP);
    } catch (e) {
      if (e.status === 404 || e.status === 403) { this.o.toast(e.message, 'err'); this.close(); }
      // geen antwoord (geen netwerk, server even overbelast): zeggen dat we het opnieuw proberen
      else { this.fails = (this.fails || 0) + 1; this.renderBars(true); }
    } finally { this.polling = false; }
  }

  // verder rekenen tot nu, tik per tik (de server stuurt elke peiling de echte toestand)
  run(now) {
    const st = this.state;
    let k = 0;
    while (st.over == null && st.t + FB.tick <= now && k < 40) {
      for (const u of st.units) this.prev.set(u.id, { x: u.x, y: u.y });
      stepTo(st, st.t + FB.tick, 1);
      if (this.srv) this.mark(st);
      k++;
    }
    if (k >= 40) this.prev.clear();
    if (k) this.syncSel();
  }

  // onthouden wat we op deze tik toonden (om met de server te vergelijken)
  mark(st) { this.marks.set(st.n, stateSum(st)); this.marks.delete(st.n - 80); }

  // Zegt de server precies wat wij al berekenden (zelfde stand op zijn tik, en geen bevelen die we niet kennen)? Dan is er niets te doen.
  // Dat is bijna altijd zo; alles opnieuw rekenen (slagveld + een tiental tikken) gaf op een gsm bij elke peiling een kleine hapering.
  agrees(ns) {
    const st = this.state;
    if (!st || st.t0 !== ns.t0 || st.over != null || ns.over != null || this.marks.get(ns.n) !== stateSum(ns)) return false;
    for (const q of ns.q) if (!q.cid || this.known.get(q.cid) !== q.n) return false;
    for (const [cid, n] of this.known) if (n >= ns.n && !ns.q.some((q) => q.cid === cid) && !this.pending.some((p) => p.cid === cid)) return false;
    return true;
  }

  // nieuwe toestand van de server: verder rekenen tot nu, en het verschil met het scherm zacht wegwerken
  apply(b) {
    if (!b || b.id !== this.id) return;
    // antwoorden kunnen elkaar inhalen (een peiling en een bevel tegelijk): een ouder beeld kent je laatste bevel nog niet
    if (this.b && b.rev < this.b.rev) return;
    this.b = b;
    // Is de slag voorbij, dan komt de uitslag er altijd, ook als de laatste stand niets nieuws zegt of niet verwerkt raakt:
    // anders blijft het scherm op 'Voorbij' staan (gemeld 30/12).
    let same = false;
    try { same = this.take(b.state); } finally {
      if (b.status === 'done') this.finish();
      this.renderBars(!same || b.status === 'done');
    }
  }

  // de stand van de server overnemen (true = ze zegt precies wat we al tonen)
  take(ns) {
    // de vaste delen (raster, binnenkant van de muren, stadsbeeld) komen maar één keer mee
    if (ns && !ns.lite && ns.grid) this.fixed = { id: this.id, t0: ns.t0, grid: ns.grid, ins: ns.ins, meta: ns.meta };
    if (ns && ns.lite) {
      if (!this.fixed || this.fixed.t0 !== ns.t0) { this.fixed = null; return false; } // kan niet aanvullen: volgende peiling haalt alles
      ns.grid = this.fixed.grid; ns.ins = this.fixed.ins; ns.meta = this.fixed.meta; delete ns.lite;
    }
    // een antwoord dat na een nieuwer antwoord binnenkomt, slaan we over
    const stale = ns && this.srv && this.srv.t0 === ns.t0 && ns.n < this.srv.n;
    if (ns && ns.v === FB.v && !stale) {
      this.srv = { t0: ns.t0, n: ns.n };
      const tnow = performance.now();
      this.pending = this.pending.filter((p) => !(ns.ack || []).includes(p.cid) && tnow - p.sent < 10000);
      if (this.agrees(ns)) { this.watchMorale(this.state); return true; }
      for (const p of this.pending) queueOrder(ns, this.side, p.ids, p.o, p.at, p.cid);
      const before = new Map();
      const now = this.o.now();
      const old = this.state;
      // De server haalt nog een achterstand in (een tijd keek niemand; hij rekent hooguit FB.maxTicksPerCall tikken per
      // verzoek). Onze eigen berekening is al verder: die blijven we tonen, anders springt alles bij elke peiling terug
      // en weer vooruit. Bevelen van de tegenstander komen er bij, zodra de server is bijgebeend.
      if (ns.over == null && old && old.t0 === ns.t0 && now - ns.t > 120 * FB.tick && old.t > ns.t + 120 * FB.tick) return false;
      if (old && old.t0 === ns.t0) {
        // de oude toestand eerst ook tot nu verder rekenen: zo vergelijken we posities op hetzelfde moment
        // (anders krijgt elke lopende soldaat bij elke peiling een schokje terug, zeker op een trage gsm)
        let k = 0;
        while (old.over == null && old.t + FB.tick <= now && k < 10) {
          for (const u of old.units) this.prev.set(u.id, { x: u.x, y: u.y });
          stepTo(old, old.t + FB.tick, 1); k++;
        }
        this.alpha = Math.max(0, Math.min(1, (now - old.t) / FB.tick));
        for (const u of old.units) before.set(u.id, this.pos(u));
      }
      const prev = new Map();
      let k = 0;
      this.marks.clear(); this.mark(ns);
      this.known = new Map(ns.q.filter((q) => q.cid).map((q) => [q.cid, q.n]));
      while (ns.over == null && ns.t + FB.tick <= now && k < 120) {
        if (ns.t + 2 * FB.tick > now) for (const u of ns.units) prev.set(u.id, { x: u.x, y: u.y });
        stepTo(ns, ns.t + FB.tick, 1); this.mark(ns); k++;
      }
      this.state = ns;
      this.prev = prev;
      this.alpha = Math.max(0, Math.min(1, (now - ns.t) / FB.tick));
      this.offs.clear();
      for (const u of ns.units) {
        const old = before.get(u.id);
        if (!old || u.hp <= 0) continue;
        const p = this.pos(u);
        const dx = old.x - p.x; const dy = old.y - p.y;
        if (dx * dx + dy * dy > 0.0004 && dx * dx + dy * dy < 9) this.offs.set(u.id, { x: dx, y: dy });
      }
      this.syncSel();
      this.watchMorale(ns);
      this.view.setBattle(ns);
    }
    return false;
  }

  // De slag is voorbij: de uitslag tonen en stoppen met peilen. De server zet een slag eerst op 'voorbij' en rekent dan pas verliezen en buit
  // uit (claimBattle); valt een peiling daartussen, dan is er nog geen uitslag en vragen we ze opnieuw. Komt ze niet, dan staat ze in het rapport.
  finish() {
    this.setLine(false);
    const r = this.b.result; const t = performance.now();
    if (!r || r.pending) {
      this.doneAt = this.doneAt || t;
      if (t - this.doneAt < RESULT_WAIT) return;
    }
    clearInterval(this.pollTimer); this.pollTimer = null;
    if (r && !r.pending) this.showResult(); else this.showNoResult();
  }

  // eigen regimenten die op de vlucht slaan of hergroeperen: even melden
  watchMorale(st) {
    if (!st.regs) return;
    this.routs = this.routs || new Map();
    for (const r of st.regs) {
      if (r.s !== this.side || !this.regAlive(r.id)) continue;
      const was = this.routs.get(r.id); const now = r.st === 'rout';
      if (was != null && was !== now) {
        const name = UNITS[r.k] ? UNITS[r.k].name.toLowerCase() : r.k;
        this.flashHint(now ? `Je regiment ${name} slaat op de vlucht! Na een tijdje rust hergroepeert het.` : `Je regiment ${name} hergroepeert en luistert weer.`);
      }
      this.routs.set(r.id, now);
      if (now && this.sel.has(r.id)) { for (const u of st.units) if (u.sq === r.id) this.selU.delete(u.id); this.syncSel(); }
    }
  }

  unit(id) {
    if (!this.state) return null;
    if (this.byIdN !== this.state.n || this.byIdS !== this.state) { this.byId = new Map(this.state.units.map((u) => [u.id, u])); this.byIdN = this.state.n; this.byIdS = this.state; }
    return this.byId.get(id) || null;
  }

  // waar staat u nu op het scherm (tussen twee tikken in, plus de zacht vervagende correctie)
  pos(u) {
    const p = this.prev.get(u.id);
    let x = u.x; let y = u.y;
    if (p && this.state && this.state.over == null) { x = p.x + (u.x - p.x) * this.alpha; y = p.y + (u.y - p.y) * this.alpha; }
    const o = this.offs.get(u.id);
    if (o) { x += o.x; y += o.y; }
    return { x, y };
  }

  // ---------- regimenten ----------
  reg(id) { return this.state && this.state.regs ? this.state.regs[id - 1] || null : null; }
  members(id) { return this.state ? this.state.units.filter((u) => u.sq === id && u.hp > 0) : []; }
  regAlive(id) { return !!this.state && this.state.units.some((u) => u.sq === id && u.hp > 0); }
  myRegs() {
    const st = this.state;
    if (!st || !st.regs) return [];
    const alive = new Set();
    for (const u of st.units) if (u.s === this.side && u.hp > 0 && u.sq) alive.add(u.sq);
    return st.regs.filter((r) => alive.has(r.id));
  }
  // ---------- kiezen (zoals in je stad) ----------
  myUnits() { return this.state ? this.state.units.filter((u) => u.s === this.side && u.hp > 0 && u.sq && mobile(u)) : []; }
  selIds() { return this.myUnits().filter((u) => this.selU.has(u.id)).map((u) => u.id); }
  isSel(u) { return this.selU.has(u.id); }
  // de gekozen regimenten volgen uit de gekozen soldaten (ook als een soldaat net apart ging of sneuvelde)
  syncSel() {
    const sel = new Set(); const keep = new Set();
    for (const u of this.myUnits()) if (this.selU.has(u.id)) { keep.add(u.id); sel.add(u.sq); }
    this.selU = keep; this.sel = sel;
  }
  setSelUnits(list) { this.selU = new Set(list.map((u) => u.id)); this.syncSel(); }
  clearSel() { this.selU = new Set(); this.sel = new Set(); }
  selectAll() { this.setSelUnits(this.myUnits()); }
  selectKind(k) { this.setSelUnits(this.myUnits().filter((u) => u.k === k)); }
  selectReg(sq) { this.setSelUnits(this.members(sq)); }
  // is maar een deel van dit regiment gekozen?
  partSel(id) { return this.sel.has(id) && this.members(id).some((u) => !this.selU.has(u.id)); }
  toggleReg(sq) {
    const list = this.members(sq);
    const all = list.every((u) => this.selU.has(u.id));
    for (const u of list) { if (all) this.selU.delete(u.id); else this.selU.add(u.id); }
    this.syncSel();
  }
  toggleUnit(u) { if (this.selU.has(u.id)) this.selU.delete(u.id); else this.selU.add(u.id); this.syncSel(); }

  // ---------- bevelen ----------
  order(o) {
    const st = this.state;
    if (!this.manual || !st || st.over != null || this.b.status !== 'live') return;
    const needIds = !(o.ready || o.retreat || o.ai != null);
    const ids = needIds ? this.selIds() : null;
    if (needIds && !ids.length) return;
    const cid = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    // heel even later uitvoeren: zo kent de tegenstander het bevel meestal al vóór het gebeurt (minder correcties)
    const at = st.n + FB.lead;
    this.known.set(cid, queueOrder(st, this.side, ids, o, at, cid)); // meteen tonen; de server voert het op dezelfde tik uit
    if (this.duel) return; // zelf overspelen: enkel in de browser
    this.pending.push({ cid, at, ids, o, sent: performance.now() });
    this.o.post('/battle/order', { id: this.id, ids, at, cid, have: this.have, ...o })
      .then((r) => this.apply(r.battle))
      .catch((e) => this.o.toast(e.message, 'err'));
  }

  // vriendschappelijke slag: niet langer wachten op je clanlid, de computer leidt zijn troepen
  async noWait() {
    const who = this.away;
    if (!who || !confirm(`Niet langer wachten? De computer leidt dan de troepen van ${who}. ${who} kan het in de slag nog overnemen.`)) return;
    try {
      const r = await this.o.post('/friendly/nowait', { id: this.id });
      this.apply(r.battle);
    } catch (e) { this.o.toast(e.message, 'err'); }
  }

  async setMode(mode) {
    if (this.duel) { // zelf overspelen: de computer (of jij) neemt het bevel, zonder server
      if (!this.state || this.state.over != null) return;
      if (this.side) this.b.defMode = mode; else this.b.attMode = mode;
      queueOrder(this.state, this.side, null, { ai: mode === 'auto' });
      this.renderBars(true);
      return;
    }
    try {
      const r = await this.o.post('/battle/mode', { id: this.id, mode, have: this.have });
      this.apply(r.battle);
    } catch (e) { this.o.toast(e.message, 'err'); }
  }

  setForm(f) {
    const regs = [...this.sel].map((id) => this.reg(id)).filter(Boolean);
    if (!regs.length) return;
    const ok = regs.filter((r) => formsFor(r.k).includes(f) && !r.spread);
    if (!ok.length) { this.flashHint(regs.some((r) => r.spread) ? 'Op de muur staan ze verspreid: daar kies je geen formatie.' : `${FORMS[f].name} kan niet voor deze eenheden.`); return; }
    this.order({ form: f });
    this.flashHint(`${FORMS[f].name}: ${FORMS[f].desc}`);
  }

  setLine(on) {
    this.lineOn = !!on;
    if (this.view && this.view.cam) this.view.cam.lineMode = this.lineOn;
    if (!on) this.drag = null;
  }

  onButton(e) {
    const el = e.target.closest('[data-bact]');
    if (!el || !this.root.contains(el)) return;
    const a = el.dataset.bact;
    if (a.startsWith('rp')) { this.replayAct(a, el); this.renderBars(true); return; }
    if (a === 'close') {
      // de slag loopt verder: zeg hoe je terugkomt (en dat de computer het na een tijd zonder kijkers afmaakt)
      if (!this.rp && !this.duel && this.b && this.b.status === 'live' && this.state && this.state.over == null) {
        this.o.toast(`De slag gaat verder. Terug via de rode balk bovenaan${this.manual ? `; kijkt niemand meer, dan rekent de computer na ${Math.round(FB.staleMs / 1000)} s de rest uit` : ''}.`, '', 'swords');
      }
      this.close();
    }
    else if (a === 'all') this.selectAll();
    else if (a === 'none' || a === 'done') { this.clearSel(); this.setLine(false); } // Klaar: ze blijven staan waar ze staan
    else if (a === 'sq') this.cardClick(Number(el.dataset.sq), e);
    else if (a === 'form') this.setForm(el.dataset.form);
    else if (a === 'line') { this.setLine(!this.lineOn); if (this.lineOn) this.flashHint('Trek met je vinger een lijn: daar komen ze te staan, zo breed als de lijn, met het front naar de vijand.'); }
    else if (a === 'ready') this.order({ ready: true });
    else if (a === 'charge') this.order({ charge: true });
    else if (a === 'stop') this.order({ stop: true });
    else if (a === 'retreat') {
      const msg = this.duel ? 'Wil je de aftocht blazen? Dan is deze oefening voorbij (er gaat niets echt verloren).'
        : this.b && this.b.kind === 'friendly' ? 'Wil je je troepen terugtrekken? Dan is de slag verloren (vriendschappelijk: er gaat niets echt verloren).'
        : this.b && this.b.kind === 'valley' ? 'Wil je de aftocht blazen? Dan wint de andere clan de slag en de buff. De overlevenden van je hele clan keren naar huis.'
        : this.b && this.b.role === 'def'
        ? 'Wil je je troepen terugtrekken? De overlevenden keren naar huis, maar het vijandelijke leger trekt verder naar je stad. Je troepen zagen het vijandelijke leger maar vluchtig.'
        : 'Wil je je troepen terugtrekken? De overlevenden keren naar huis terug.';
      if (confirm(msg)) this.order({ retreat: true });
    } else if (a === 'duelPause') { if (this.duel) this.duel.paused = !this.duel.paused; }
    else if (a === 'duel') { const rec = (this.rp || this.duel || {}).rec; if (rec) this.showDuel(rec); }
    else if (a === 'duelReplay') { if (this.duel) this.showReplay(this.duel.rec); }
    else if (a === 'nowait') this.noWait();
    else if (a === 'manual') this.setMode('manual');
    else if (a === 'auto') this.setMode('auto');
    else if (a === 'focus') { if (this.state) this.view.focus(this.state, true); }
    else if (a === 'zin' || a === 'zout') this.zoomBy(a === 'zin' ? 1.25 : 0.8);
    else if (a === 'fit') { if (this.state) this.view.fitAll(this.state); }
    else if (a === 'reports') { this.close(); this.o.openReports(); }
    else if (a === 'replay') { if (this.o.openReplay) this.o.openReplay(Number(el.dataset.id)); }
    else if (a === 'again') { const role = this.b.role; this.close(); if (this.o.practice) this.o.practice(role); }
    else if (a === 'rematch' || a === 'swap') {
      // vriendschappelijk: opnieuw uitdagen (zelfde kanten of omgekeerd); je clanlid moet weer aanvaarden
      const r = this.b.result || {}; const role = this.b.role;
      const other = r.players ? (role === 'att' ? r.players.def : r.players.att) : null;
      this.close();
      if (other && this.o.friendly) this.o.friendly(other, a === 'swap' ? (role === 'att' ? 'def' : 'att') : role);
    }
    this.renderBars(true);
  }

  onKey(e) {
    if (!this.open || e.target.closest('input, textarea')) return;
    const forms = { 1: 'line', 2: 'block', 3: 'wedge', 4: 'loose', 5: 'ring', 6: 'roof' };
    // zoomen met het toetsenbord (ook in een replay): + en -, 0 = overzicht, C = naar je troepen
    if (this.state && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const z = e.key === '+' || e.key === '=' ? 1.25 : e.key === '-' || e.key === '_' ? 0.8 : 0;
      if (z) { this.zoomBy(z); e.preventDefault(); return; }
      if (e.key === '0') { this.view.fitAll(this.state); e.preventDefault(); return; }
      if (e.key === 'c' || e.key === 'C') { this.view.focus(this.state, true); e.preventDefault(); return; }
    }
    if (this.rp) {
      if (e.key === 'Escape') this.close();
      else if (e.key === ' ') this.replayAct('rpPause');
      else return;
      this.renderBars(true);
      e.preventDefault();
      return;
    }
    // Esc wist de keuze; een lopende slag sluit niet per ongeluk (daarvoor is de knop Sluiten), een voorbije wel
    if (this.duel && e.key === ' ') { this.duel.paused = !this.duel.paused; this.renderBars(true); e.preventDefault(); return; }
    if (e.key === 'Escape') {
      if (this.drag) this.drag = null;
      else if (this.lineOn) this.setLine(false);
      else if (this.sel.size) this.clearSel();
      else if (!this.b || this.b.status === 'done' || this.duel) this.close();
      else this.flashHint('De slag loopt nog. Sluiten kan met de knop Sluiten rechtsonder (de slag gaat dan verder).');
    }
    else if (e.key === 'a' || e.key === 'A') this.selectAll();
    else if (e.key === 's' || e.key === 'S') this.order({ stop: true });
    else if (forms[e.key] && this.sel.size) this.setForm(forms[e.key]);
    else return;
    this.renderBars(true);
    e.preventDefault();
  }

  // kaartje onderaan: één klik = dat regiment, twee keer = alle regimenten van die soort, met Shift/Ctrl erbij
  cardClick(sq, e) {
    const r = this.reg(sq);
    if (!r || !this.regAlive(sq)) return;
    const now = performance.now();
    const dbl = this.lastCard && this.lastCard.sq === sq && now - this.lastCard.t < 380;
    this.lastCard = { sq, t: now };
    if (dbl) { this.selectKind(r.k); return; }
    if (e.shiftKey || e.ctrlKey || e.metaKey) { this.toggleReg(sq); return; }
    this.selectReg(sq);
    // camera naar dat regiment als het buiten beeld is
    const list = this.members(sq);
    const c = list.reduce((a, u) => ({ x: a.x + u.x / list.length, y: a.y + u.y / list.length }), { x: 0, y: 0 });
    const w = toWorld(c.x, c.y); const s = this.view.cam.worldToScreen(w.x, w.y);
    if (s.x < 30 || s.y < 30 || s.x > this.view.cam.w - 30 || s.y > this.view.cam.h - 30) { this.view.cam.x = w.x; this.view.cam.y = w.y; this.view.cam.clamp(); }
  }

  // ---------- klikken op het slagveld ----------
  // eenheid onder de vinger; own = enkel je eigen troepen of enkel vijanden, r = zoekstraal op het scherm.
  // Ook het vaandel boven een regiment telt (makkelijk aan te tikken).
  pick(sx, sy, { own = null, r = null } = {}) {
    const st = this.state;
    if (!st) return null;
    for (const bn of this.view.banners || []) {
      if (own != null && (bn.s === this.side) !== own) continue;
      if (Math.abs(sx - bn.x) <= bn.w / 2 + 4 && sy >= bn.y - 4 && sy <= bn.y + bn.h + 4) { const u = st.units.find((x) => x.sq === bn.id && x.hp > 0); if (u) return u; }
    }
    const cam = this.view.cam;
    const w = cam.screenToWorld(sx, sy);
    const rad = (r ?? (coarse() ? 24 : 15)) / cam.zoom;
    let best = null; let bd = Infinity;
    for (const u of st.units) {
      if (u.hp <= 0) continue;
      if (own != null && (u.s === this.side) !== own) continue;
      if (u.k === 'tower') {
        const c = toWorld(u.x, u.y);
        if (Math.abs(w.x - c.x) < 26 && w.y < c.y + 10 && w.y > c.y - 90) { const d = rad * 0.8; if (d < bd) { bd = d; best = u; } }
        continue;
      }
      const dp = this.view.drawPos(u, this.pos(u)); const c = toWorld(dp.x, dp.y); // op de muur: zoals getekend
      const z = dp.z;
      const d = Math.hypot(w.x - c.x, w.y - (c.y - z - (UNITS[u.k] && UNITS[u.k].type === 'cav' ? 15 : 11)));
      if (d < rad && d < bd) { bd = d; best = u; }
    }
    return best;
  }

  // muurstuk of poort onder de vinger (ook de voorkant van de muur telt)
  pickWall(sx, sy) {
    const st = this.state;
    const t = this.view.screenTile(sx, sy);
    for (const g of [{ gx: t.gx, gy: t.gy }, t.low]) {
      const i = Math.floor(g.gx); const j = Math.floor(g.gy);
      const k = st.walls.findIndex((w) => w.hp > 0 && w.i === i && w.j === j);
      if (k >= 0) return k;
    }
    return -1;
  }

  click(sx, sy, e) {
    if (!this.state) return;
    if (this.rp) { this.flashHint('Dit is een replay: je kijkt enkel. Sleep om rond te kijken, knijp of scroll om te zoomen.'); return; }
    const now = performance.now();
    // Kiezen zoals in je stad: tik (of klik) op een eigen soldaat = enkel die troep, twee keer tikken = alle troepen van
    // die soort, op een vaandel = zijn hele regiment, ingedrukt houden = je hele leger (longPress). Met troepen gekozen is
    // een tik op de grond, een vijand of een muur een bevel (met een muis ook: rechts klikken). Met Shift of Ctrl voeg je toe.
    const has = this.sel.size > 0;
    const touch = e && e.pointerType ? e.pointerType !== 'mouse' : coarse();
    const anyNear = this.pick(sx, sy, { own: true });
    const onBanner = anyNear && (this.view.banners || []).some((bn) => bn.id === anyNear.sq && Math.abs(sx - bn.x) <= bn.w / 2 + 4 && sy >= bn.y - 4 && sy <= bn.y + bn.h + 4);
    const lc = this.lastClick;
    const dbl = !!anyNear && !!lc && now - lc.t < 420 && lc.k === anyNear.k && Math.hypot(sx - lc.x, sy - lc.y) < 30;
    // met troepen gekozen moet je wat preciezer op een soldaat tikken (anders is het een bevel om erheen te gaan)
    const u = onBanner || dbl || !has ? anyNear : this.pick(sx, sy, { own: true, r: touch ? 14 : 10 });
    this.lastClick = { t: now, x: sx, y: sy, k: u ? u.k : null };
    if (u && mobile(u)) {
      if (!this.manual) { this.flashHint('De computer leidt je troepen. Kies "Zelf besturen" om ze zelf te leiden.'); return; }
      const add = e && (e.shiftKey || e.ctrlKey || e.metaKey);
      if (dbl) { this.selectKind(u.k); this.flashHint(`Hele soort gekozen: ${UNITS[u.k] ? UNITS[u.k].name : u.k} (${this.selU.size}).`); }
      else if (onBanner) { if (add) this.toggleReg(u.sq); else this.selectReg(u.sq); }
      else if (add) this.toggleUnit(u);
      else this.setSelUnits([u]);
      this.renderBars(true);
      return;
    }
    if (has) this.command(sx, sy);
    else if (this.manual) this.flashHint(coarse() ? 'Kies eerst troepen: tik op een soldaat (twee keer = de hele soort, ingedrukt houden = je hele leger), een vaandel of een kaartje onderaan.' : 'Kies eerst troepen: klik op een soldaat (dubbelklik = de hele soort, ingedrukt houden = je hele leger), een vaandel of een kaartje onderaan.');
  }

  command(sx, sy, u = this.pick(sx, sy, { own: false })) {
    const st = this.state;
    if (!this.manual || !this.sel.size || !st) return;
    const battle = st.phase === 'battle';
    if (battle && u && u.s !== this.side) {
      // vijanden op de muur: enkel voetvolk kan naar boven (en de aanvaller pas na een bres), schutters schieten erop
      const nv = nav(st);
      if (mobile(u) && onWall(st, nv, u)) {
        const mine = this.myUnits().filter((x) => this.selU.has(x.id));
        if (!mine.some((x) => isRangedK(x.k) || climbs(x.k))) {
          this.flashHint('Ruiters, olifanten, strijdwagens en belegeringstuig kunnen niet op de muur. Stuur voetvolk of schutters.');
          this.tapAt = { x: u.x, y: u.y, at: performance.now(), warn: true };
          return;
        }
        const lab = this.side ? nv.lab1 : nv.lab0; const ec = cellOf(st, u.x, u.y);
        const up = mine.some((x) => climbs(x.k) && !isRangedK(x.k) && lab[cellOf(st, x.x, x.y)] === lab[ec]);
        if (!up && !mine.some((x) => isRangedK(x.k))) this.flashHint('Je voetvolk geraakt pas op de muur als het binnen kan: eerst een bres slaan (of de poort rammen).');
        else if (mine.some((x) => !isRangedK(x.k) && !climbs(x.k))) this.flashHint('Enkel je voetvolk klimt op de muur; ruiters en belegeringstuig blijven beneden.');
      }
      this.order({ target: u.id });
      this.tapAt = { x: u.x, y: u.y, at: performance.now(), attack: true };
      return;
    }
    const wk = this.pickWall(sx, sy);
    if (battle && wk >= 0 && this.side === 0) {
      this.order({ wall: wk });
      const w = st.walls[wk];
      // achter sommige stukken kan je niet door, ook niet na een bres: zeg dat meteen (tenzij je al binnen kan)
      const nv = nav(st); const pl = nv.lab0[cellOf(st, st.plaza.x, st.plaza.y)];
      const inAlready = this.myUnits().some((x) => { const q = cellOf(st, x.x, x.y); return q >= 0 && nv.lab0[q] === pl; });
      const stop = st.enc && !inAlready ? breachBlock(st, nv, wk) : null;
      if (stop) this.flashHint(BLOCKED[stop]);
      this.tapAt = { x: w.i + 0.5, y: w.j + 0.5, at: performance.now(), attack: true };
      return;
    }
    let { gx, gy } = this.view.screenTile(sx, sy);
    if (wk >= 0 && this.side === 1) { gx = st.walls[wk].i + 0.5; gy = st.walls[wk].j + 0.5; }
    const c = cellOf(st, gx, gy);
    if (c < 0) { this.flashHint('Dat ligt buiten het slagveld.'); return; }
    // opstelling: buiten je gebied komen ze zo dicht mogelijk bij die plek
    const outside = !battle && !inZone(st, nav(st), this.side, c);
    if (outside) this.flashHint('Dat ligt buiten je opstelgebied (gekleurd). Je troepen staan zo dicht mogelijk bij die plek.');
    this.order({ x: Math.round(gx * 100) / 100, y: Math.round(gy * 100) / 100 });
    this.tapAt = { x: gx, y: gy, at: performance.now(), attack: false, warn: outside };
  }

  // lijn trekken (rechts slepen, of in de lijnstand met de vinger): waar en hoe breed de formatie komt te staan.
  // Het front staat dwars op de lijn en kijkt naar de vijand.
  lineDrag(ph, sx0, sy0, sx1, sy1) {
    if (ph === 'cancel' || !this.manual || !this.sel.size || !this.state) { this.drag = null; return; }
    const st = this.state;
    const a = this.view.screenTile(sx0, sy0); const b = this.view.screenTile(sx1, sy1);
    const m = { gx: (a.gx + b.gx) / 2, gy: (a.gy + b.gy) / 2 };
    const lx = b.gx - a.gx; const ly = b.gy - a.gy; const ll = Math.hypot(lx, ly) || 1;
    let fx = -ly / ll; let fy = lx / ll;
    // welke kant op? naar het midden van de vijand (of, zonder vijanden, naar de stad / naar buiten)
    let ex = 0; let ey = 0; let en = 0;
    for (const u of st.units) if (u.s !== this.side && u.hp > 0 && mobile(u)) { ex += u.x; ey += u.y; en++; }
    const tx = en ? ex / en - m.gx : (this.side ? st.dir.x : -st.dir.x); const ty = en ? ey / en - m.gy : (this.side ? st.dir.y : -st.dir.y);
    if (fx * tx + fy * ty < 0) { fx = -fx; fy = -fy; }
    const w = ll;
    this.drag = { ax: a.gx, ay: a.gy, bx: b.gx, by: b.gy, fx, fy };
    if (ph !== 'end') return;
    this.drag = null;
    if (this.lineOn) this.setLine(false);
    const c = cellOf(this.state, m.gx, m.gy);
    if (c < 0) { this.flashHint('Dat ligt buiten het slagveld.'); return; }
    const r2 = (v) => Math.round(v * 100) / 100;
    this.order({ x: r2(m.gx), y: r2(m.gy), fx: r2(fx), fy: r2(fy), w: r2(w) });
    this.tapAt = { x: m.gx, y: m.gy, at: performance.now(), attack: false };
    this.renderBars(true);
  }

  longPress() {
    if (!this.manual || !this.state || this.rp) return;
    this.selectAll();
    this.flashHint(`Je hele leger is gekozen (${this.sel.size} regiment${this.sel.size === 1 ? '' : 'en'}). Tik op de grond, een vijand of een muur, of op Klaar.`);
    this.renderBars(true);
    if (navigator.vibrate) try { navigator.vibrate(30); } catch { /* geen trilfunctie */ }
  }

  flashHint(t) { this.hintMsg = { t, until: performance.now() + 4000 }; }

  // zoomen rond het midden van het slagveld (knoppen en toetsen)
  zoomBy(f) {
    const cam = this.view.cam;
    if (!cam.w) return;
    cam.zoomAt(cam.w / 2, cam.h / 2, f);
  }

  // ---------- balken boven en onder ----------
  renderBars(force = false) {
    const now = performance.now();
    if (!force && now - (this.barsAt || 0) < 250) return;
    this.barsAt = now;
    const b = this.b;
    const lost = (this.fails || 0) >= 3 && !this.rp ? `<span class="bt-mode bt-lost">${icon('hourglass')} Geen verbinding met de slag, we proberen opnieuw…</span>` : '';
    if (!b) { setHTML(this.top, `<div class="bt-mid"><b>Slagveld laden…</b>${lost}</div>`); return; }
    const st = this.state;
    const meta = (st && st.meta) || {};
    const side = (s) => {
      const list = st ? st.units.filter((u) => u.s === s) : [];
      const hp = list.reduce((a, u) => a + Math.max(0, u.hp), 0); const hp0 = list.reduce((a, u) => a + u.hp0 * (u.n || 1), 0) || 1;
      const n = list.filter((u) => mobile(u)).reduce((a, u) => a + aliveN(u), 0);
      const info = s ? meta.def : meta.att;
      return `<div class="bt-side ${s ? 'def' : 'att'}${s === this.side ? ' me' : ''}">
        <span class="bt-name"><i class="bt-dot" style="background:${info ? info.color : '#888'}"></i>${esc(info ? info.name : s ? 'Verdediger' : 'Aanvaller')}${s === this.side ? (b.kind === 'valley' ? ' (jouw clan)' : ' (jij)') : ''}</span>
        <div class="bt-bar"><i style="width:${Math.round((hp / hp0) * 100)}%;background:${info ? info.color : '#888'}"></i></div>
        <span class="bt-count">${icon('people')} ${n}</span></div>`;
    };
    let mid;
    const T = b.duel ? `Overspelen · ${esc(b.title)}` : b.kind === 'friendly' ? `Vriendschappelijk · ${esc(b.title)}` : esc(b.title);
    if (this.rp && st && this.rp.prep) {
      mid = `<b>Replay · ${esc(b.title)}</b><span class="bt-clock">${icon('hourglass')} Voorbereiden… ${Math.round(this.rp.prep.p * 100)}%</span>`;
    } else if (this.rp && st) {
      mid = `<b>Replay · ${esc(b.title)}</b><span class="bt-clock">${icon('hourglass')} ${mmss(battleTime(st))}${st.over != null ? ' · voorbij' : ''}</span>
        <span class="bt-mode">${this.rp.paused ? 'Gepauzeerd' : `Automatisch verlopen · ${this.rp.speed}×`}</span>`;
    } else if (b.status === 'choose' || !st) {
      // de slag is begonnen: de volgende peiling bouwt het slagveld op (zie tickBattle in game.js)
      mid = `<b>${T}</b><span class="bt-clock">${icon('hourglass')} Het slagveld wordt klaargemaakt…${b.prep != null ? ` ${b.prep}%` : ''}</span>`;
    } else if (st.phase === 'deploy' && b.status !== 'done' && this.away) {
      // vriendschappelijk: je clanlid zit nog niet in de slag; daarna leidt de computer zijn troepen
      const who = esc(this.away);
      mid = `<b>${T}</b><span class="bt-clock">${icon('hourglass')} Wachten op ${who}… ${mmss(FRIENDLY.waitMs - (this.o.now() - st.t0))}</span>
        <span class="bt-mode">De opstelling begint zodra ${who} er is</span>`;
    } else if (st.phase === 'deploy' && b.status !== 'done') {
      const waiting = st.ready[this.side] && !st.ready[1 - this.side];
      mid = `<b>${T}</b><span class="bt-clock">${icon('flag')} Opstelling ${mmss(deployLeft(st))}</span>
        <span class="bt-mode">${waiting ? 'Wachten op de tegenstander' : this.manual ? 'Zet je regimenten klaar' : b.watch ? `${esc(this.cmdName)} stelt het leger op` : 'Automatisch'}</span>`;
    } else {
      const cap = st.cap > 0 && b.status !== 'done' && st.over == null ? ` · plein nog ${Math.ceil((FB.capMs - st.cap) / 1000)} s` : '';
      mid = `<b>${T}</b><span class="bt-clock">${icon('hourglass')} ${b.status === 'done' ? 'Voorbij' : mmss(FB.maxMs - battleTime(st))}${cap}</span>
        <span class="bt-mode">${this.duel && this.duel.paused ? 'Gepauzeerd: bevelen geven kan' : this.manual ? 'Jij voert het bevel' : b.watch ? `${esc(this.cmdName)} voert het bevel` : 'Automatisch'}</span>`;
    }
    setHTML(this.top, `${side(0)}<div class="bt-mid">${mid}${lost}</div>${side(1)}`);

    // onderbalk: een kaartje per regiment, de formaties en de bevelen
    let html = '';
    if (this.rp && st && this.rp.prep) {
      // de proefrondes lopen nog: een balk en wat er gebeurt
      html += `<div class="bt-cmds bt-replay bt-prep">
        <div class="bt-prep-txt"><b>Replay voorbereiden…</b><span class="small">De slag wordt eerst even onzichtbaar nagespeeld, zodat de replay precies uitkomt zoals het rapport.</span>
        <div class="bt-prepbar"><i style="width:${Math.round(this.rp.prep.p * 100)}%"></i></div></div>
        ${CLOSE}</div>`;
    } else if (this.rp && st) {
      const rp = this.rp;
      html += `<div class="bt-cmds bt-replay">
        <button class="btn small primary" data-bact="rpPause" ${st.over != null ? 'disabled' : ''} title="Pauze (spatiebalk)">${icon(rp.paused ? 'play' : 'pause')} ${rp.paused ? 'Verder' : 'Pauze'}</button>
        <div class="bt-forms" role="group" aria-label="Snelheid">${SPEEDS.map((v) => `<button class="btn small bt-fbtn${v === rp.speed ? ' on' : ''}" data-bact="rpSpeed" data-speed="${v}" title="${v}× zo snel">${v}×</button>`).join('')}</div>
        <button class="btn small" data-bact="rpEnd" ${st.over != null ? 'disabled' : ''} title="Meteen naar het einde">${icon('next')} Einde</button>
        <button class="btn small" data-bact="rpAgain" title="Van bij het begin">${icon('replay')} Opnieuw</button>
        ${CLOSE}</div>`;
    } else if (b.status === 'live' && st) {
      if (this.manual) {
        const color = this.side ? (meta.def || {}).color : (meta.att || {}).color;
        const regs = this.myRegs();
        const cards = regs.map((r) => {
          let n = 0; let hp = 0; let hp0 = 0;
          for (const u of st.units) if (u.sq === r.id && u.hp > 0) { n += aliveN(u); hp += u.hp; hp0 += u.hp0 * (u.n || 1); }
          const name = UNITS[r.k] ? UNITS[r.k].name : r.k;
          const act = doing(r); const up = upgradeFx(st, this.side, r.k) ? UPGRADES[liveUpgrade(st, this.side)] : null;
          const fi = formsFor(r.k).length && !r.spread ? `<em class="bt-form">${icon(FORM_ICON[r.f] || 'fline')}</em>` : '';
          return `<button class="bt-card${this.sel.has(r.id) ? ' on' : ''}${this.partSel(r.id) ? ' part' : ''}${r.eng ? ' fight' : ''}${r.st === 'rout' ? ' rout' : ''}" data-bact="sq" data-sq="${r.id}" title="${esc(name)} · ${FORMS[r.f] ? FORMS[r.f].name : ''} · moed ${Math.round(r.mo ?? 100)}%${r.bl ? ' · bij een priester' : ''}${r.fear ? (r.fc ? ' · bang voor de kamelen' : ' · bang voor een olifant') : ''}${up ? ` · elite-upgrade ${up.name}` : ''}${act ? ` · ${act}` : ''}">
            <img src="${this.o.unitThumb(r.k, color)}" alt=""><b>${n}</b>${fi}${up ? `<em class="bt-star">${icon('star')}</em>` : ''}<i style="width:${Math.round((hp / (hp0 || 1)) * 100)}%"></i></button>`;
        }).join('');
        html += `<div class="bt-cards">${cards}</div>`;
        // formaties die alle gekozen regimenten kunnen aannemen
        const selRegs = [...this.sel].map((id) => this.reg(id)).filter((r) => r && !r.spread);
        let forms = selRegs.length ? formsFor(selRegs[0].k) : [];
        for (const r of selRegs) forms = forms.filter((f) => formsFor(r.k).includes(f));
        const cur = selRegs.length && selRegs.every((r) => r.f === selRegs[0].f) ? selRegs[0].f : null;
        const formBtns = forms.length ? `<div class="bt-forms" role="group" aria-label="Formatie">${forms.map((f) => `<button class="btn small bt-fbtn${f === cur ? ' on' : ''}" data-bact="form" data-form="${f}" title="${esc(`${FORMS[f].name}: ${FORMS[f].desc}`)}">${icon(FORM_ICON[f])}<span>${FORMS[f].name}</span></button>`).join('')}</div>` : '';
        const lineBtn = this.sel.size && coarse() ? `<button class="btn small${this.lineOn ? ' primary' : ''}" data-bact="line" title="Trek een lijn: richting en breedte van de formatie">${icon('flag')} Lijn</button>` : '';
        if (st.phase === 'deploy') {
          html += `${formBtns}<div class="bt-cmds">
            ${lineBtn}
            ${this.sel.size ? `<button class="btn small" data-bact="done" title="Ze blijven staan waar ze staan">${icon('check')} Klaar</button>` : ''}
            <button class="btn small primary" data-bact="ready" ${st.ready[this.side] ? 'disabled' : ''}>${icon('flag')} ${st.ready[this.side] ? 'Startklaar' : 'Start de slag'}</button>
            <button class="btn small" data-bact="all">${icon('people')} Alles</button>
            ${this.away && b.kind !== 'valley' ? `<button class="btn small" data-bact="nowait" title="De computer leidt de troepen van ${esc(this.away)}">${icon('hourglass')} Niet wachten</button>` : ''}
            <button class="btn small ghost" data-bact="auto" title="Laat de computer je troepen leiden">Automatisch</button>
            ${CLOSE}</div>`;
        } else {
          html += `${formBtns}<div class="bt-cmds">
            ${this.sel.size ? `<button class="btn small primary" data-bact="done" title="Ze blijven staan waar ze staan (Esc)">${icon('check')} Klaar</button>` : ''}
            <button class="btn small" data-bact="all">${icon('people')} Alles</button>
            ${lineBtn}
            <button class="btn small danger" data-bact="charge" ${this.sel.size ? '' : 'disabled'} title="Val de dichtstbijzijnde vijand aan">${icon('swords')} Stormloop</button>
            ${b.duel ? `<button class="btn small" data-bact="duelPause" title="Pauze (spatiebalk): bevelen geven kan intussen">${icon(this.duel && this.duel.paused ? 'play' : 'pause')} ${this.duel && this.duel.paused ? 'Verder' : 'Pauze'}</button>` : ''}
            <button class="btn small" data-bact="stop" ${this.sel.size ? '' : 'disabled'} title="Blijf staan en ga in formatie (S)">${icon('shield')} Halt</button>
            ${b.role === 'att' || b.kind === 'field' || b.kind === 'valley' ? `<button class="btn small" data-bact="retreat">${icon('back')} Terugtrekken</button>` : ''}
            <button class="btn small ghost" data-bact="auto" title="Laat de computer je troepen leiden">Automatisch</button>
            ${CLOSE}</div>`;
        }
      } else if (b.watch) {
        html += `<div class="bt-cmds"><span class="small">${icon('play')} Je kijkt live mee: <b>${esc(this.cmdName)}</b>${(this.side ? b.defMode : b.attMode) === 'manual' ? ' voert het bevel over het leger van je clan' : ' is er niet, de computer leidt het leger van je clan'}.</span>
          ${CLOSE}</div>`;
      } else {
        html += `<div class="bt-cmds"><span class="small">De computer leidt je troepen.</span>
          <button class="btn small primary" data-bact="manual">${icon('flag')} Zelf besturen</button>
          ${this.away && b.kind !== 'valley' ? `<button class="btn small" data-bact="nowait" title="De computer leidt de troepen van ${esc(this.away)}">${icon('hourglass')} Niet wachten</button>` : ''}
          ${CLOSE}</div>`;
      }
    } else html += `<div class="bt-cmds">${CLOSE}</div>`;
    setHTML(this.bottom, html);

    let hint = '';
    if (this.hintMsg && this.hintMsg.until > now) hint = this.hintMsg.t;
    else if (st && b.status === 'live' && this.manual && this.lineOn) hint = 'Trek met je vinger een lijn waar ze moeten staan.';
    else if (st && this.away && !this.sel.size) {
      hint = `${this.away} zit nog niet in de slag (en kreeg een melding als die aanstaan). Stel intussen je troepen op: de opstelling begint zodra ${this.away} er is.`;
    } else if (st && b.status === 'live' && this.manual && st.phase === 'deploy' && !st.ready[this.side]) {
      hint = this.sel.size ? (coarse() ? 'Tik in het gekleurde gebied waar ze moeten staan, of kies een formatie.' : 'Klik in het gekleurde gebied (of sleep met de rechtermuisknop een lijn) en kies een formatie.')
        : 'Opstelling: kies troepen (tik op een soldaat, een vaandel of een kaartje), zet ze in het gekleurde gebied en druk op Start.';
      const el = this.sel.size ? null : (eliteUsed(st) || [])[this.side];
      if (el) hint += ` Je elite-upgrade ${UPGRADES[el].name} vecht mee (kaartje met een ster).`;
    } else if (st && b.status === 'live' && this.manual && st.phase === 'battle' && !this.sel.size && battleTime(st) < 10000 && (this.side === 0 || st.kind === 'field')) {
      // de eenvoudigste manier om te beginnen, voor wie dit nog nooit deed (gemeten: ook zo verliest de aanvaller veel minder dan automatisch)
      const siege = this.side === 0 && (st.walls || []).length > 0 && st.units.some((u) => u.s === 0 && u.hp > 0 && UNITS[u.k] && UNITS[u.k].siege);
      hint = siege ? 'Snel beginnen: kies je rammen (kaartje onderaan) en tik op de poort. Is er een bres? Dan Alles en Stormloop.' : 'Snel beginnen: Alles, dan Stormloop. Je hele leger valt aan.';
    } else if (st && b.status === 'live' && this.manual && st.phase === 'battle' && !this.sel.size && battleTime(st) < 25000) {
      hint = coarse() ? 'Tik op een soldaat (2× = de hele soort, ingedrukt = je hele leger), dan op de grond, een vijand of een muur.' : 'Klik op een soldaat (dubbelklik = de hele soort, ingedrukt houden = je hele leger), dan rechts op de grond, een vijand of een muur. Rechts slepen = lijn met richting.';
    }
    this.hint.textContent = hint;
    this.hint.hidden = !hint;
  }

  showResult() {
    if (this.resultShown || !this.b || !this.b.result || this.b.result.pending) return;
    this.resultShown = true;
    const r = this.b.result;
    const won = this.b.role === 'att' ? r.attWins : !r.attWins;
    const lost = this.b.role === 'att' ? r.attLost : r.defLost;
    const kill = this.b.role === 'att' ? r.defLost : r.attLost;
    const list = (o) => Object.entries(o || {}).filter(([, n]) => n > 0).map(([k, n]) => `<span class="pill">${n}× ${esc(UNITS[k] ? UNITS[k].name : k)}</span>`).join(' ') || '<span class="muted">geen</span>';
    const resPills = (o) => Object.entries(o || {}).filter(([, n]) => n > 0).map(([k, n]) => `<span class="pill">${n} ${k === 'food' ? 'voedsel' : k === 'wood' ? 'hout' : k === 'stone' ? 'steen' : 'goud'}</span>`).join(' ');
    const loot = resPills(r.loot);
    const bounty = won ? resPills(r.bounty) : '';
    const practice = this.b.kind === 'practice' || r.practice;
    const raid = this.b.kind === 'raid' || r.raid;
    if (this.b.kind === 'friendly' || r.friendly) { this.showFriendlyResult(won); return; }
    const duel = !!this.duel;
    // wie trok zich terug: jij, of de andere kant?
    const att = this.b.role === 'att'; const mt = (this.state && this.state.meta) || (this.fixed && this.fixed.meta) || {};
    const fled = (att ? r.retreat : r.dretreat) ? 'Je troepen trokken zich terug. '
      : (att ? r.dretreat : r.retreat) ? `<b>${esc(((att ? mt.def : mt.att) || {}).name || (att ? 'De verdediger' : 'De aanvaller'))} trok zich terug.</b> ` : '';
    const text = duel ? (r.retreat || r.dretreat ? 'Je blies de aftocht.' : won ? 'Je won de slag.' : 'De vijand won de slag.') : raid
      ? (r.late ? 'De overval was intussen al automatisch afgehandeld.' : won ? `Je dorp hield stand tegen de barbaren!${r.retreat ? ' Ze slopen terug naar hun kamp.' : ''}` : 'De barbaren braken door en plunderden je dorp.')
      : this.b.kind === 'valley' ? (r.late ? 'De slag was al voorbij.' : `${fled}${won ? `Je clan wint de Slag om de Vallei${BUFFS[r.buff] ? ` en de buff <b>${BUFFS[r.buff].name}</b> (${BUFFS[r.buff].short})` : ''}!` : `De andere clan wint de Slag om de Vallei${BUFFS[r.buff] ? ` en de buff <b>${BUFFS[r.buff].name}</b>` : ''}.`} De overlevenden keren naar huis.`)
      : this.b.kind === 'xmas' ? `${fled}${won ? 'De laatste kerstbarbaren zijn verslagen: de weg naar de kooi is vrij!' : 'De schuilplaats houdt nog stand. De kerstbarbaren die je versloeg, komen niet terug: je clanleden kunnen het afmaken.'}`
      : this.b.kind === 'convoy' ? `${fled}${won ? 'De laatste wachters zijn verslagen: je clan wint de buff!' : 'De karavaan rijdt verder. De wachters die je versloeg, komen niet terug: je clanleden kunnen het afmaken.'}`
      : this.b.kind === 'field'
        ? `${fled}${this.b.role === 'att' ? (won ? 'Je leger trekt verder naar de stad (terugkeren kan nog op de wereldkaart).' : 'Je leger keert terug naar huis.') : (won ? 'Het vijandelijke leger is gestopt: je stad blijft gespaard.' : 'Het vijandelijke leger trekt verder naar je stad.')}`
        : `${fled}${this.b.role === 'att' ? (won ? (this.b.kind === 'camp' ? 'Het kamp is verslagen.' : 'De stad is ingenomen.') : 'De aanval is afgeslagen.') : (won ? 'Je stad hield stand!' : 'De vijand brak door je verdediging.')}`;
    // wat had de automatische berekening van dezelfde slag gemaakt? (na het overspelen: de uitslag van het rapport)
    const side = att ? 0 : 1;
    const init = att ? mt.attInit : Object.values(mt.defInit || {}).reduce((a, g) => { for (const [k, n] of Object.entries(g)) a[k] = (a[k] || 0) + n; return a; }, {});
    const cnt = (o) => Object.values(o || {}).reduce((a, n) => a + n, 0);
    const paper = r.paper ? paperHtml({ paper: r.paper, side, units: init, lost, won, kind: this.b.kind, self: this.manual, retreat: att ? r.retreat : r.dretreat }) : '';
    const used = !r.paper && !duel && this.state ? eliteUsedHtml(eliteUsed(this.state), side) : ''; // (met paper staat het daar al bij)
    const pWon = r.paper && (att ? r.paper.attWins : !r.paper.attWins);
    const better = !!r.paper && (won !== pWon ? won : cnt(lost) < cnt(side ? r.paper.defLost : r.paper.attLost));
    this.resultEl.innerHTML = `<div class="bt-res-card ${won ? 'won' : 'lost'}">
      <div class="bt-ask-crest">${icon(won ? 'trophy' : 'shield')}</div>
      <h2>${won ? 'Overwinning!' : 'Nederlaag'}</h2>
      ${practice ? '<p class="small muted" style="margin:0">Oefenslag: je stad en je leger blijven zoals ze waren.</p>' : ''}
      ${duel ? '<p class="small muted" style="margin:0">Overgespeeld: er verandert niets aan je leger, je stad of het rapport.</p>' : ''}
      <p>${text}</p>
      ${paper}${used}
      ${duel && this.manual ? `<p class="small" style="margin:4px 0 0">${better ? `Dit kan ook in het echt: kies <b>${BTN_SELF}</b> als je een leger stuurt of aangevallen wordt.` : 'Probeer het gerust nog eens: het kost niets.'}</p>` : ''}
      <dl class="kv"><dt>${this.b.kind === 'valley' ? 'Verliezen van je clan' : 'Jouw verliezen'}</dt><dd>${list(lost)}</dd>${healedRow(r, att ? 0 : 1, list)}<dt>Vijanden verslagen</dt><dd>${list(kill)}</dd>
      ${loot ? `<dt>${this.b.role === 'att' ? 'Buit' : 'Geplunderd'}</dt><dd>${loot}</dd>` : ''}
      ${bounty ? `<dt>Krijgsbuit</dt><dd>${bounty}</dd>` : ''}</dl>
      <div class="bt-ask-btns">${duel ? `<button class="btn primary" data-bact="duel">${icon('swords')} Nog eens</button><button class="btn" data-bact="duelReplay">${icon('play')} Replay</button>` : ''}${r.replay ? `<button class="btn primary" data-bact="replay" data-id="${r.replay}">${icon('play')} Bekijk de replay</button>` : ''}${duel ? '' : practice ? `<button class="btn primary" data-bact="again">${icon('swords')} Nog eens</button>` : raid ? '' : `<button class="btn${r.replay ? '' : ' primary'}" data-bact="reports">${icon('scroll')} Rapport</button>`}<button class="btn${raid ? ' primary' : ''}" data-bact="close">Sluiten</button></div></div>`;
    this.resultEl.hidden = false;
    if (won && this.view.cam) { const c = this.view.cam; for (let i = 0; i < 4; i++) setTimeout(() => this.view.particles.confetti(c.x + (i - 1.5) * 80, c.y - 60, 40), i * 250); }
  }

  // voorbij, maar de uitslag kwam niet door (bv. de server viel stil tijdens het uitrekenen)
  showNoResult() {
    if (this.resultShown) return;
    this.resultShown = true;
    const rep = !['practice', 'raid', 'friendly'].includes(this.b.kind); // (die hebben geen rapport)
    this.resultEl.innerHTML = `<div class="bt-res-card">
      <div class="bt-ask-crest">${icon('hourglass')}</div>
      <h2>De slag is voorbij</h2>
      <p>${rep ? 'De uitslag wordt nog verwerkt. Je vindt ze zo dadelijk bij je rapporten.' : 'De uitslag kwam niet door.'}</p>
      <div class="bt-ask-btns">${rep ? `<button class="btn primary" data-bact="reports">${icon('scroll')} Rapporten</button>` : ''}<button class="btn" data-bact="close">Sluiten</button></div></div>`;
    this.resultEl.hidden = false;
  }

  // einde van een vriendschappelijke slag: de uitslag, beide legers, en wat de automatische slag gezegd had
  showFriendlyResult(won) {
    const r = this.b.result; const att = this.b.role === 'att';
    const cnt = (o) => Object.values(o || {}).reduce((a, n) => a + (n > 0 ? n : 0), 0);
    // kort: '55 van 60 gesneuveld' en per soort op één regel
    const lost = (who, role, o, n) => {
      const parts = Object.entries(o || {}).filter(([, k]) => k > 0).map(([k, m]) => `${m} ${esc(UNITS[k] ? UNITS[k].name.toLowerCase() : k)}`);
      return `<div class="bt-fside"><b>${esc(who)}</b> <span class="muted">(${role})</span>: <b>${cnt(o)} van ${n}</b> gesneuveld${parts.length ? `<div class="small muted">${parts.join(' · ')}</div>` : ''}</div>`;
    };
    const other = esc(att ? r.def : r.att);
    const text = `${r.retreat ? 'De aanvaller trok zich terug. ' : ''}${att ? (won ? 'De stad is ingenomen.' : 'De aanval is afgeslagen.') : (won ? 'Je stad hield stand!' : `${other} brak door je verdediging.`)}`;
    const p = r.pred;
    const pred = p ? `<div class="bt-pred">${icon('hourglass')} <span><b>Automatisch berekend</b> (zoals een echte aanval die niemand zelf bestuurt) had
      <b>${p.attWins ? 'de aanvaller' : 'de verdediger'}</b> gewonnen: ${esc(r.att)} −${cnt(p.attLost)} van ${r.attN}, ${esc(r.def)} −${cnt(p.defLost)} van ${r.defN}.
      ${p.attWins === r.attWins ? 'Zelfde winnaar als hier.' : '<b>Een andere winnaar dan hier!</b>'}</span></div>` : '';
    const again = r.players ? `<button class="btn primary" data-bact="rematch">${icon('swords')} Nog eens</button><button class="btn" data-bact="swap">${icon('shield')} Wissel van kant</button>` : '';
    this.resultEl.innerHTML = `<div class="bt-res-card ${won ? 'won' : 'lost'}">
      <div class="bt-ask-crest">${icon(won ? 'trophy' : 'shield')}</div>
      <h2>${won ? 'Overwinning!' : 'Nederlaag'}</h2>
      <p class="small muted" style="margin:0">Vriendschappelijke slag tegen ${other}: niemand verliest echt troepen of grondstoffen.${r.auto ? ' Niemand keek nog mee: de rest van de slag werd automatisch uitgerekend.' : ''}</p>
      <p>${text}</p>
      ${lost(r.att, 'aanvaller', r.attLost, r.attN)}${lost(r.def, 'verdediger', r.defLost, r.defN)}
      ${r.healed ? `<p class="small" style="margin:0">${icon('star')} ${healedText(r.healed, esc(r.healed.side ? r.def : r.att))}</p>` : ''}
      ${pred}
      <div class="bt-ask-btns">${again}<button class="btn" data-bact="close">Sluiten</button></div></div>`;
    this.resultEl.hidden = false;
    if (won && this.view.cam) { const c = this.view.cam; for (let i = 0; i < 4; i++) setTimeout(() => this.view.particles.confetti(c.x + (i - 1.5) * 80, c.y - 60, 40), i * 250); }
  }

  // einde van een slag die je zelf overspeelde: jouw uitslag naast die van het rapport
  endDuel() {
    const { rec } = this.duel; const res = rec.res || {};
    this.b.result = { ...duelResult(rec, this.state), loot: {}, paper: { attWins: !!res.attWins, attLost: res.attLost || {}, defLost: res.defLost || {} } };
    this.b.status = 'done';
    this.setLine(false);
    this.showResult();
    this.renderBars(true);
  }

  // einde van een replay: de uitslag zoals in het rapport (de replay toont hoe het ongeveer verliep)
  showReplayEnd() {
    this.resultShown = true;
    const rec = this.rp.rec; const r = rec.res || {};
    const att = rec.role === 'att';
    const won = att ? r.attWins : !r.attWins;
    const lost = att ? r.attLost : r.defLost;
    const kill = att ? r.defLost : r.attLost;
    const list = (o) => Object.entries(o || {}).filter(([, n]) => n > 0).map(([k, n]) => `<span class="pill">${n}× ${esc(UNITS[k] ? UNITS[k].name : k)}</span>`).join(' ') || '<span class="muted">geen</span>';
    const RN = { food: 'voedsel', wood: 'hout', stone: 'steen', gold: 'goud' };
    const resPills = (o) => Object.entries(o || {}).filter(([, n]) => n > 0).map(([k, n]) => `<span class="pill">${n} ${RN[k] || k}</span>`).join(' ');
    const loot = resPills(r.loot);
    const bounty = won ? resPills(r.bounty) : '';
    const raid = rec.kind === 'raid'; const camp = rec.kind === 'camp';
    const by = rec.by ? esc(rec.by) : null; // replay van een rapport dat een clanlid deelde: zijn kant, niet de jouwe
    const text = by ? (rec.kind === 'field' ? (att ? (won ? `Het leger van ${by} won de open veldslag.` : `Het leger van ${by} werd onderweg verslagen.`)
      : (won ? `De troepen van ${by} hielden het vijandelijke leger tegen.` : 'Het vijandelijke leger won de open veldslag.'))
      : att ? (won ? (camp ? 'Het kamp is verslagen.' : 'De stad is ingenomen.') : 'De aanval is afgeslagen.')
        : (won ? 'De stad hield stand!' : 'De vijand brak door de verdediging.'))
      : raid ? (won ? 'Je dorp hield stand tegen de barbaren!' : 'De barbaren braken door en plunderden je dorp.')
      : rec.xmas ? (won ? 'Je leger versloeg de laatste kerstbarbaren.' : 'De schuilplaats hield stand, met minder kerstbarbaren.')
      : rec.convoy ? (won ? 'Je leger versloeg de laatste wachters van de karavaan.' : 'De karavaan reed verder, met minder wachters.')
      : rec.kind === 'field' ? (att ? (won ? 'Je leger won de open veldslag.' : 'Je leger werd onderweg verslagen.') : (won ? 'Je troepen hielden het vijandelijke leger tegen.' : 'Het vijandelijke leger won de open veldslag.'))
      : att ? (won ? (camp ? 'Het kamp is verslagen.' : 'De stad is ingenomen.') : 'De aanval is afgeslagen.')
        : (won ? 'Je stad hield stand!' : 'De vijand brak door je verdediging.');
    const hours = rec.until ? Math.max(0, Math.ceil((rec.until - Date.now()) / 3600000)) : 0;
    // wie na de slag nog aan zijn verwondingen bezweek (een klein restje dat de slag zelf niet meer toonde)
    const wn = (this.state && this.state.fate && this.state.fate.wn) || [0, 0];
    const me = att ? 0 : 1;
    const wParts = [];
    if (wn[me]) wParts.push(`${wn[me]} van ${by ? `de soldaten van ${by}` : 'je soldaten'}`);
    if (wn[1 - me]) wParts.push(`${wn[1 - me]} ${wn[1 - me] === 1 ? 'vijand' : 'vijanden'}`);
    const wounds = wParts.length ? `Na de slag ${wn[me] + wn[1 - me] === 1 ? 'bezweek' : 'bezweken'} nog ${wParts.join(' en ')} aan ${wn[me] + wn[1 - me] === 1 ? 'zijn' : 'hun'} verwondingen (meegeteld). ` : '';
    this.resultEl.innerHTML = `<div class="bt-res-card ${won ? 'won' : 'lost'}">
      <div class="bt-ask-crest">${icon(won ? 'trophy' : 'shield')}</div>
      <h2>${won ? 'Overwinning!' : 'Nederlaag'}</h2>
      <p class="small muted" style="margin:0">${by ? `Replay uit het rapport van ${by} (gedeeld in de clanchat)` : 'Replay van een automatisch verlopen slag'}${hours ? ` · nog ${hours} u te bekijken` : ''}</p>
      <p>${text}</p>
      <dl class="kv"><dt>${by ? `Verliezen van ${by}` : 'Jouw verliezen'}</dt><dd>${list(lost)}</dd>${healedRow(r, att ? 0 : 1, list)}<dt>Vijanden verslagen</dt><dd>${list(kill)}</dd>
      ${loot ? `<dt>${att ? 'Buit' : 'Geplunderd'}</dt><dd>${loot}</dd>` : ''}
      ${bounty ? `<dt>Krijgsbuit</dt><dd>${bounty}</dd>` : ''}</dl>
      <p class="small muted" style="margin:0">${wounds}De aantallen zijn die van het rapport.</p>
      <div class="bt-ask-btns"><button class="btn primary" data-bact="duel">${icon('swords')} Speel deze slag zelf</button><button class="btn" data-bact="rpAgain">${icon('replay')} Opnieuw bekijken</button><button class="btn" data-bact="close">Sluiten</button></div></div>`;
    this.resultEl.hidden = false;
  }

  // ---------- tekenen ----------
  frame(t) {
    this.raf = requestAnimationFrame((tt) => this.frame(tt));
    if (this.root.hidden) return;
    if (!(this.pacer || (this.pacer = new FX.Pacer())).ok(t)) return; // hooguit ±60 beelden per seconde
    const dt = Math.min(100, t - (this.lastT || t));
    this.lastT = t;
    const st = this.state;
    // replay: eerst voorbereiden; daarna loopt de klok zo snel als gekozen (en staat stil bij pauze)
    if (this.rp && this.rp.prep && st) this.prepTick();
    if (this.rp && st && !this.rp.paused && !this.rp.prep && st.over == null) {
      if (this.rp.skip) {
        let k = 0;
        while (st.over == null && k < 150) { stepTo(st, st.t + FB.tick, 1); k++; }
        this.rp.t = st.t - st.t0; this.prev.clear();
      } else this.rp.t += dt * this.rp.speed;
    }
    // zelf overspelen: de klok loopt in de browser (staat stil bij pauze of in een ander tabblad)
    if (this.duel && st && !this.duel.paused && st.over == null) this.duel.t += dt;
    const now = this.clock();
    if (st && this.b.status === 'live' && st.over == null) this.run(now);
    if (st) this.alpha = Math.max(0, Math.min(1, (now - st.t) / FB.tick));
    // replay voorbij: nog even het slagveld tonen, dan de uitslag (die van het rapport)
    if (this.rp && st && st.over != null && !this.resultShown) {
      if (!this.rp.endAt) { this.rp.endAt = performance.now(); this.renderBars(true); } else if (performance.now() - this.rp.endAt > 1500) this.showReplayEnd();
    }
    if (this.duel && st && st.over != null && !this.resultShown) {
      if (!this.duel.endAt) { this.duel.endAt = performance.now(); this.renderBars(true); } else if (performance.now() - this.duel.endAt > 1200) this.endDuel();
    }
    // correcties van de server zacht laten verdwijnen
    // (exponentieel, maar nooit sneller dan ±2,5 tegels per seconde: zo glijdt een troep bij in plaats van te springen)
    if (this.offs.size) {
      const f = 1 - Math.exp(-dt / 220); const cap = 2.5 * dt / 1000;
      for (const [id, o] of this.offs) {
        const m = Math.sqrt(o.x * o.x + o.y * o.y);
        const k = m > 0 ? Math.max(0, m - Math.min(m * f + 0.0005, cap)) / m : 0;
        o.x *= k; o.y *= k;
        if (m * k < 0.004) this.offs.delete(id);
      }
    }
    if (!st) { this.drawWaiting(t); this.renderBars(); return; }
    // doelwitten van je gekozen regimenten en de vijand onder de muis
    this.targets.clear();
    for (const id of this.sel) {
      const r = this.reg(id);
      if (!r || (r.st !== 'attack' && r.st !== 'charge')) continue;
      if (r.tu) this.targets.add(r.tu);
      if (r.tr) for (const u of st.units) if (u.sq === r.tr && u.hp > 0) this.targets.add(u.id);
    }
    const hov = this.view.hoverS;
    this.hoverU = hov && this.manual && this.sel.size && !coarse() ? this.pick(hov.x, hov.y) : null;
    if (this.hoverU && this.hoverU.s === this.side) this.hoverU = null;
    this.hoverWall = hov && this.manual && this.sel.size && !coarse() && this.side === 0 && st.phase === 'battle' && !this.hoverU ? this.pickWall(hov.x, hov.y) : null;
    if (this.hoverWall === -1) this.hoverWall = null;
    this.view.setBattle(st);
    this.view.fitLimits(st); // na het draaien van de gsm: hoe ver je mag uitzoomen
    this.view.draw(t, dt, now);
    this.renderBars();
  }

  drawWaiting(t) {
    const cv = this.cv; const ctx = cv.getContext('2d');
    const w = cv.clientWidth; const h = cv.clientHeight; const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#2a2015'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f4e8cc'; ctx.font = '600 16px Cinzel, Georgia, serif'; ctx.textAlign = 'center';
    const dots = '.'.repeat(1 + Math.floor(t / 400) % 3);
    ctx.fillText(this.b && this.b.status === 'choose' ? `De legers stellen zich op${dots}` : `Slagveld laden${dots}`, w / 2, h / 2);
    // hoe ver staat het slagveld? (publicBattle: prep; de balk loopt er vloeiend naartoe)
    const p = this.b && this.b.status === 'choose' ? this.b.prep || 0 : 100;
    this.prepAt = p < (this.prepAt ?? 0) - 50 ? p : (this.prepAt ?? 0) + (p - (this.prepAt ?? 0)) * 0.15;
    const bw = Math.min(240, w * 0.6); const bx = (w - bw) / 2; const by = h / 2 + 18;
    ctx.fillStyle = 'rgba(244, 232, 204, .18)'; ctx.fillRect(bx, by, bw, 6);
    ctx.fillStyle = '#d4a017'; ctx.fillRect(bx, by, (bw * this.prepAt) / 100, 6);
  }
}

export { nav, raidReplay };
