// Op bezoek in het dorp van een clanlid (functions/lib/visit.js): dezelfde stadsweergave als je eigen stad, maar enkel om te kijken.
//
// Een bezoek is een gewone weergave naast de stad en de wereldkaart (app.view = 'visit' in main.js): de meldingen, het menu en de rode balk
// bij een aanval blijven dus gewoon staan. Elk dorp krijgt een eigen VisitTown met een eigen canvas; vertrek je, dan gaat die helemaal weg
// (dispose), zodat er niets van het vorige dorp blijft hangen en een gsm zijn geheugen terugkrijgt.
import { TownView } from './town.js';
import { BUILDINGS, AGES, ARMY_UNITS, RES_NAMES, unitName } from '../shared/rules.js';
import { bLevel, wallWork, wallCount, runFights } from '../shared/sim.js';
import { icon } from './icons.js';
import { titleTag } from './titlesui.js';
import { esc, fmt, buildingThumb, unitThumb, costHtml, timer, bar, agoText, memberPopHtml, loyBar, civEmblem, civName } from './ui.js';

export class VisitTown extends TownView {
  // stage: waar het canvas in komt; color: de kleur van de clan; from: de camera van je eigen stad (zelfde scherpte op dit toestel)
  constructor(stage, data, { color, speed, calm, from }) {
    const cv = document.createElement('canvas');
    cv.id = 'visitCanvas';
    stage.prepend(cv);
    super(cv);
    this.speed = speed; this.calm = calm;
    if (from) { this.cam.quality = from.quality; this.cam.qStill = from.qStill; }
    this.state = data.town.state; // vóór setTown: dan is de grond meteen die van zijn volk (anders twee keer bakken)
    this.setTown(data.town.id, color);
    this.setState(data.town.state);
    this.home();
  }

  home() { this.centerOn(this.state.buildings.find((b) => b.type === 'tc')); }

  dispose() { super.dispose(); this.canvas.remove(); }

  // tikken = een gebouw bekijken; voor de rest geen bevelen, geen leger kiezen en niets verplaatsen
  click(sx, sy) {
    if (!this.state) return;
    const w = this.cam.screenToWorld(sx, sy);
    if (!this.calm) this.life.startle(w.x, w.y);
    const b = this.pick(sx, sy);
    this.selected = b ? b.id : null;
    this.selWall = b && b.type === 'wall' ? this.pickedWall : null;
    if (this.onSelect) this.onSelect(b);
  }

  // een gevecht in zijn gebied loopt gewoon verder; wat er na afloop gebeurt (buit, logboek), zien we bij de volgende verversing
  liveField(now) {
    this.fieldView.live(this.state, now, (s) => {
      const t = s.t; s.t = Math.max(t, this.fieldAt || 0);
      for (let stop; (stop = runFights(s, now));) s.t = stop.t;
      this.fieldAt = now; s.t = t;
    });
  }

  longPress() { return false; }
  grabMove() { return false; }
  hintBehind() {}
  updateCursor() { this.canvas.style.cursor = 'grab'; }
  // de stippellijn rond de bouwgrond is er voor wie er bouwt, en een vondst kan je hier niet laten halen (geen icoontje erboven)
  drawBuildArea() {}
  drawNode(ctx, n, t, emit) { super.drawNode(ctx, { ...n, claimed: true }, t, emit); }
}

// Is er intussen iets klaar (een gebouw, een muurstuk)? Dan is de stad die we kregen verouderd. since = de klok van de server toen
export function visitStale(data, now) {
  const s = data.town.state;
  const ends = [...(s.builds || []).map((j) => j.end), ...wallWork(s).map((w) => w.end), ...(s.boatJob && s.boatJob.end ? [s.boatJob.end] : [])];
  return ends.some((t) => t > data.now && t <= now);
}

// het vorige of volgende dorp van je clan (id = waar je nu bent)
export function visitHop(data, d) {
  const l = data.clan; const i = l.findIndex((c) => c.id === data.town.id);
  return l.length > 1 ? l[(i + d + l.length) % l.length] : null;
}

// ---------- balk onderaan de kaart ----------
export function visitBarHtml(data) {
  const p = visitHop(data, -1); const n = visitHop(data, 1);
  const go = (c, d) => (c ? `<button class="btn small" data-action="visit" data-id="${c.id}" title="Naar het dorp van ${esc(c.player)}" aria-label="Naar het dorp van ${esc(c.player)}">${d < 0 ? '‹' : '›'}</button>` : '');
  return `${go(p, -1)}<span class="vb-t">${icon('eye')} <span><b>${esc(data.town.player)}</b><small>enkel kijken</small></span></span>${go(n, 1)}
    <button class="btn small primary" data-action="visitLeave">${icon('home')} Naar mijn stad</button>`;
}

// ---------- paneel ----------
export function visitPanelHtml(app, v) {
  const s = v.data.town.state;
  const b = v.sel != null && s.buildings.find((x) => x.id === v.sel);
  return b ? visitBuildingHtml(app, v, b) : visitOverviewHtml(app, v.data);
}

const buildTitle = (s, j) => {
  const b = s.buildings.find((x) => x.id === j.bid);
  if (!b) return '';
  const nm = BUILDINGS[b.type].name;
  return b.type === 'tc' ? `Naar het ${AGES[j.to].name}` : b.level ? `${nm} naar niveau ${j.to}` : nm;
};

// wat er in aanbouw is; tik = erheen kijken
function worksHtml(s, color) {
  const walls = wallWork(s);
  const rows = s.builds.map((j) => {
    const b = s.buildings.find((x) => x.id === j.bid);
    return b ? `<div class="qitem qgo" data-action="visitPick" data-id="${b.id}" data-go="1" title="Toon dit gebouw"><span class="qicon"><img src="${buildingThumb(b.type, Math.max(1, j.to), color, s.civ)}" alt=""></span>
      <div><div class="nm">${buildTitle(s, j)}</div>${bar(j.start, j.end)}</div>${timer(j.end)}</div>` : '';
  });
  if (walls.length) {
    const end = walls[walls.length - 1].end;
    rows.push(`<div class="qitem"><span class="qicon">${icon('castle')}</span><div><div class="nm">${walls.length === 1 ? 'Een stuk muur' : `${walls.length} stukken muur`}</div>${bar(walls[0].start, end)}</div>${timer(end)}</div>`);
  }
  return `<div class="card"><h3>${icon('hammer')} In aanbouw</h3>${rows.join('') || '<p class="empty">Zijn bouwers rusten even uit.</p>'}</div>`;
}

function visitOverviewHtml(app, d) {
  const { town: t, info: f } = d; const s = t.state;
  const team = app.data.team;
  const army = ARMY_UNITS.filter((k) => s.units[k]);
  const n = army.reduce((a, k) => a + s.units[k], 0);
  const wall = bLevel(s, 'wall');
  const others = d.clan.filter((c) => c.id !== t.id);
  return `<div class="ph"><img class="thumb" src="${buildingThumb('tc', f.age, team.color, s.civ)}" alt="">
    <div><h2>${esc(t.name)}</h2><div class="lvl">${AGES[f.age].name}${s.civ ? ` · <span class="civ-tag">${civEmblem(s.civ, 14)} ${civName(s.civ)}</span>` : ''}</div>
    <div class="small muted">${esc(t.player)}${titleTag(t.title)} · ${agoText(t.lastSeen)}</div></div></div>
    <p class="desc">${icon('eye')} Je bent op bezoek bij je clanlid. Tik op een gebouw om het te bekijken.</p>
    <div class="actions wrapbtns"><button class="btn small green" data-action="sendTo" data-kind="support" data-id="${t.id}" ${app.canAct ? '' : 'disabled'}>${icon('shield')} Troepen</button>
      <button class="btn small" data-action="sendTo" data-kind="trade" data-id="${t.id}" ${app.canAct ? '' : 'disabled'}>${icon('cart')} Karavaan</button>
      <button class="btn small" data-action="dmOpen" data-id="${t.playerId}">${icon('chat')} Bericht</button></div>
    <div class="card"><h3>${icon('castle')} Het dorp <span class="right">${fmt(f.score + f.killPts)} punten</span></h3>
      <dl class="kv"><dt>Gebouwen</dt><dd>${f.buildings}</dd><dt>Dorpelingen</dt><dd>${fmt(f.villagers)}</dd>
      <dt>Muur</dt><dd>${wall && wallCount(s) ? `niveau ${wall}` : 'geen'}</dd>${f.monument ? `<dt>Monument</dt><dd>niveau ${f.monument}</dd>` : ''}
      <dt>Trouw</dt><dd>${loyBar(f.loyalty ?? 100, (f.loyalty ?? 100) < 50 ? 'low' : '')}</dd></dl>
      ${memberPopHtml(f.pop)}</div>
    <div class="card"><h3>${icon('cart')} Voorraad</h3>${costHtml(f.res) || '<p class="empty">Alles is op.</p>'}</div>
    ${worksHtml(s, team.color)}
    <div class="card"><h3>${icon('shield')} Leger thuis <span class="right">${fmt(n)}</span></h3>${army.length
    ? `<div class="unitgrid">${army.map((k) => `<div class="ucell"><img src="${unitThumb(k, team.color, s.civ)}" alt=""><b>${fmt(s.units[k])}</b>${unitName(k, s.civ)}</div>`).join('')}</div>`
    : '<p class="empty">Er zijn geen soldaten thuis.</p>'}</div>
    ${others.length ? `<div class="card"><h3>${icon('team')} Andere dorpen van je clan</h3>${others.map((c) => `<div class="row small"><span class="grow">${esc(c.player)} — ${esc(c.town)}</span>
      <button class="btn small" data-action="visit" data-id="${c.id}">${icon('eye')} Bezoeken</button></div>`).join('')}</div>` : ''}
    <div class="actions"><button class="btn ghost" data-action="visitLeave">← Naar mijn stad</button></div>`;
}

function visitBuildingHtml(app, v, b) {
  const s = v.data.town.state; const def = BUILDINGS[b.type]; const L = b.level;
  const color = app.data.team.color;
  const job = s.builds.find((j) => j.bid === b.id);
  const mine = app.live ? bLevel(app.live, b.type) : 0;
  const more = (v.stack || []).filter((id) => id !== b.id).map((id) => s.buildings.find((x) => x.id === id)).filter(Boolean);
  const slot = def.slots && Object.keys(def.slots)[0];
  return `<div class="ph"><img class="thumb" src="${buildingThumb(b.type, Math.max(1, L), color, s.civ)}" alt="">
    <div><h2>${def.name}</h2><div class="lvl">${L ? `Niveau ${L} van ${def.maxLevel}` : 'In aanbouw'}${b.type === 'tc' ? ` · ${AGES[L].short}tijd` : ''}</div>
    <div class="small muted">In ${esc(v.data.town.name)}</div></div></div>
    ${(v.stack || []).includes(b.id) && more.length ? `<div class="also-here">${icon('magnifier')}<span>Ook op deze plek:</span>${more.map((o) => `<button class="btn small" data-action="visitPick" data-id="${o.id}">${BUILDINGS[o.type].name}</button>`).join('')}</div>` : ''}
    <p class="desc">${def.desc}</p>
    ${job ? `<div class="card"><h3>${icon('hammer')} ${L ? (b.type === 'tc' ? `Naar het ${AGES[job.to].name}` : `Verbeteren naar niveau ${job.to}`) : 'In aanbouw'}</h3>${bar(job.start, job.end)}
      <div class="row small" style="margin-top:6px"><span class="grow muted">Klaar over</span>${timer(job.end)}</div></div>` : ''}
    <div class="card"><dl class="kv">${b.type === 'wall' ? `<dt>Muurstukken (met poorten)</dt><dd>${wallCount(s)}</dd>` : ''}${slot && s.villagers[slot] != null ? `<dt>${RES_NAMES[slot]}: aan het werk</dt><dd>${fmt(s.villagers[slot])} dorpelingen</dd>` : ''}
      <dt>In jouw stad</dt><dd>${mine ? `niveau ${mine}${mine > L ? ' (verder)' : mine === L ? ' (even ver)' : ''}` : 'nog niet'}</dd></dl></div>
    <div class="actions"><button class="btn ghost" data-action="visitPick">← Over dit dorp</button></div>`;
}
