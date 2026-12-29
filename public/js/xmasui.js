// Het kerstverhaal in de browser (functions/lib/xmas.js, XMAS in rules.js): de balk bovenaan, het kaartje in de stad en op de wereldkaart,
// het verhaalvenster per hoofdstuk, het paneel van de schuilplaats, het verzendvenster en de rapporten. app.data.xmas komt met elke peiling mee.
import { XMAS, BUILDINGS, UNITS, ARMY_UNITS, buffMult, fmtDuration } from '../shared/rules.js';
import { checkHarvest, deerHeld, bLevel, toPlace } from '../shared/sim.js';
import { countUnits, slowestSpeed, attackPower, healedText } from '../shared/battle.js';
import { icon } from './icons.js';
import { filmHtml, FILMS } from './films.js';
import * as S3 from './sprite3d.js';
import { onLost } from './canvasloss.js';
import { esc, fmt, unitThumb, unitsText, timer, clockTime, unitTable, targetMarchesHtml, buildingThumb } from './ui.js';

export const XMAS_FILM = 'kerstman-ontvoerd';
export const XMAS_END = 'kerstman-bevrijd'; // het slotfilmpje, zodra de clan hem bevrijdde
const st = (app) => (app && app.data && app.data.xmas) || null;
export const xmasLive = (app) => { const x = st(app); return !!x && ['trail', 'deer', 'camp', 'cage'].includes(x.status) && !app.data.world.ended; };
const CH = [
  { s: 'trail', name: 'Het spoor', icon: 'gift' }, { s: 'deer', name: 'De rendieren', icon: 'deer' }, { s: 'camp', name: 'De bevrijding', icon: 'swords' },
];
const chapter = (x) => (x.status === 'trail' ? 0 : x.status === 'deer' ? 1 : 2);
const opened = (x) => x.crew.filter((p) => p.lock).length;
const freed = (x) => x.crew.filter((p) => p.deer).length;
const me = (app, x) => x.crew.find((p) => p.id === app.data.me.id) || {};

// een beeld uit het verhaal (een 3D-model uit xmas3d.js) als plaatje; leeg zolang het nog gemaakt wordt
const pics = new Map();
onLost(() => pics.clear());
function pic(kind, v, cls = '') {
  const key = `${kind}${v}`; let url = pics.get(key);
  if (!url && typeof document !== 'undefined') {
    const s = S3.getProp(kind, v, 3);
    if (s) { const c = document.createElement('canvas'); c.width = Math.ceil(s.w * 2); c.height = Math.ceil(s.h * 2); c.getContext('2d').drawImage(s.cv, 0, 0, c.width, c.height); try { url = c.toDataURL(); pics.set(key, url); } catch { /* geen canvas */ } }
  }
  return `<img class="xm-pic ${cls}" data-pic="${kind}:${v}" src="${url || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'}" alt="">`;
}
// plaatjes die nog leeg waren invullen (main.js, elke seconde zolang het venster open is)
export function fillPics(root) { for (const i of root.querySelectorAll('img[data-pic]')) if (i.src.startsWith('data:image/gif')) { const [k, v] = i.dataset.pic.split(':'); const m = /src="([^"]+)"/.exec(pic(k, Number(v))); if (m && !m[1].startsWith('data:image/gif')) i.src = m[1]; } }
export const hideV = (x) => (x.status === 'done' ? 20 : (x.status === 'cage' ? 10 : 0) + (x.crew.length ? Math.ceil(((x.crew.length - opened(x)) / x.crew.length) * 4) : 4));

// Mag de balk bovenaan het kerstverhaal tonen? Een clanuitdaging die aangekondigd of bezig is (dan stuur je je leger) en een heuvelstad die er
// staat of aftelt, gaan voor: het verhaal loopt weken en blijft te vinden via zijn kaartje.
export function xmasFirst(app) {
  const { quests, hill } = app.data;
  return !(quests && quests.cur.some((q) => q.status === 'open' || q.status === 'active')) && !(hill && (hill.id || hill.next));
}

export function xmasBarHtml(app) {
  if (!xmasLive(app)) return null;
  const x = st(app);
  const what = x.status === 'trail' ? `${Math.min(x.got, x.need)} van ${x.need} cadeaus gevonden` : x.status === 'deer' ? `${freed(x)} van ${x.crew.length} rendieren vrij`
    : x.status === 'camp' ? `nog ${fmt(countUnits(x.units))} kerstbarbaren` : `${opened(x)} van ${x.crew.length} sloten open`;
  return { cls: 'hill xmas', action: 'xmasOpen', html: `${icon('gift')} Red de Kerstman: ${what}` };
}

// de stippen: welk hoofdstuk zijn we aan toe?
const steps = (x) => { const c = chapter(x); const done = x.status === 'done'; return `<ol class="xm-steps">${CH.map((h, i) => `<li class="${done || i < c ? 'done' : i === c && x.status !== 'lost' ? 'now' : ''}">${done || i < c ? icon('check') : icon(h.icon)}<span>${h.name}</span></li>`).join('')}</ol>`; };
const bar = (n, of) => `<div class="qs-bar big xm-bar"><i style="width:${Math.min(100, (n / Math.max(1, of)) * 100)}%"></i></div>`;
// wie deed al wat? k = got | deer | lock
function crewHtml(app, x, k) {
  const row = (p) => (k === 'got' ? `<b>${p.got}</b> ${icon('gift')}` : p[k] ? `<b class="bf-ok">${k === 'deer' ? 'bevrijd' : 'slot open'}</b>` : `<span class="muted">${k === 'deer' ? 'nog gevangen' : p.part > 0 ? `${Math.round((p.part / XMAS.camp.share) * 100)}% van een slot` : 'slot dicht'}</span>`);
  return `<div class="xm-crew">${x.crew.map((p) => `<div class="row small${p.id === app.data.me.id ? ' me' : ''}"><span class="grow">${esc(p.name)}</span>${row(p)}</div>`).join('')}</div>`;
}

// soldaten genoeg om het rendier te bevrijden: de sterkste die thuis zijn, samen ruim de baas
export function deerTeam(live) {
  const n = live.xm && live.xm.deer ? live.xm.deer.n : 0; let left = Math.ceil(n * 1.6) + 2; const out = {};
  const ok = ARMY_UNITS.filter((k) => live.units[k] > 0 && UNITS[k].atk > 0 && !UNITS[k].siege && !UNITS[k].support && !UNITS[k].noble && !['scout', 'ram', 'catapult', 'bombard'].includes(k)).sort((a, b) => UNITS[b].atk - UNITS[a].atk);
  for (const k of ok) { const t = Math.min(left, live.units[k]); if (t > 0) { out[k] = t; left -= t; } if (!left) break; }
  return out;
}

// wat kan ik nu doen? (knop en uitleg, in het kaartje en in het venster)
function todoHtml(app, x, live) {
  const act = app.canAct ? '' : 'disabled';
  if (x.status === 'trail') {
    const left = (live.nodes || []).filter((n) => n.xm); const free = left.find((n) => !n.claimed); const err = free && checkHarvest(live, free.id);
    return `${bar(x.got, x.need)}<p class="small">Rond je stad ${left.length === 1 ? 'ligt nog <b>1 cadeau</b>' : left.length ? `liggen nog <b>${left.length} cadeaus</b>` : 'liggen <b>geen cadeaus</b> meer: jouw deel is gedaan'}. Samen hebben jullie er <b>${x.need}</b> nodig.</p>
      ${free ? `<div class="actions"><button class="btn primary" data-action="harvest" data-id="${free.id}" ${act || (err ? `disabled title="${esc(err)}"` : '')}>${icon('gift')} Haal een cadeau op</button></div>` : ''}`;
  }
  if (x.status === 'deer') {
    if (!deerHeld(live)) return `<p class="small"><b class="bf-ok">${icon('check')} Jouw rendier is vrij!</b> Hoe meer rendieren vrij zijn, hoe zwakker de schuilplaats.</p>`;
    const D = live.xm.deer; const u = deerTeam(live); const busy = (live.field || []).some((g) => (g.order && g.order.type === 'deer') || (live.terr.fights || []).some((f) => f.foe.type === 'deer' && f.id === g.fight));
    return `<p class="small"><b>${D.n} kerstbarbaren</b> bewaken het rendier in jouw gebied. Kies zelf een groep soldaten en tik op het rendier, of stuur er meteen genoeg. Je verliest niemand: wie valt, is enkel gewond.</p>
      <div class="actions"><button class="btn primary" data-action="xmasDeer" ${act || (busy || !countUnits(u) ? 'disabled' : '')}>${icon('swords')} ${busy ? 'Onderweg' : countUnits(u) ? `Stuur er ${countUnits(u)}` : 'Geen leger'}</button><button class="btn" data-action="xmasDeerShow">${icon('eye')} Tonen</button></div>`;
  }
  if (x.status === 'camp' || x.status === 'cage') {
    const mine = me(app, x).lock; const cage = x.status === 'cage';
    return `${cage ? '' : `<div class="row small"><span class="grow">${icon('shield')} Kerstbarbaren</span><b>${fmt(countUnits(x.units))}</b>&nbsp;van ${fmt(x.start)}</div>${bar(countUnits(x.units), x.start)}`}
      <p class="small">${cage ? `De wachters zijn verslagen! ${mine ? '<b>Jouw slot is open.</b> Nu de anderen nog.' : `Stuur minstens <b>${XMAS.cage.crew} soldaten</b> om jouw slot te openen.`} Wat nog dicht is, gaat vanzelf open over <b>${timer(x.until)}</b>.`
    : mine ? '<b>Jouw slot is al open.</b> Blijf meevechten: elke verslagen barbaar telt.' : `Versla zelf minstens ${Math.round(XMAS.camp.share * 100)}% van de wachters om jouw slot te openen.`}</p>
      <div class="actions"><button class="btn ${cage ? 'primary' : 'danger'}" data-action="xmasSend" ${act || (cage && mine ? 'disabled' : '')}>${icon(cage ? 'lock' : 'swords')} ${cage ? 'Slot openen' : 'Aanvallen'}</button><button class="btn" data-action="xmasMap">${icon('map')} Op de kaart</button></div>`;
  }
  return '';
}

// kaartje in het stadsoverzicht en op de wereldkaart
export function xmasCardHtml(app, live) {
  const x = st(app); if (!x || !live) return '';
  if (x.status === 'done' || x.status === 'lost') {
    const g = x.gift && BUILDINGS[x.gift]; const todo = g && toPlace(live).some((b) => b.type === x.gift);
    if (!todo) return '';
    return `<div class="card xm-card"><h3>${icon('gift')} Je geschenk van de Kerstman</h3><div class="row"><img src="${buildingThumb(x.gift, 1, app.data.team.color, live.civ)}" alt="" class="xm-gift"><span class="grow"><b>${g.name}</b><br><span class="small muted">${g.desc}</span></span></div>
      <div class="actions"><button class="btn primary" data-action="placeNext" data-id="${toPlace(live).find((b) => b.type === x.gift).id}">${icon('move')} Zet het in je stad</button></div></div>`;
  }
  return `<div class="card xm-card"><h3>${icon('gift')} Red de Kerstman <button class="btn small right" data-action="xmasOpen">Het verhaal</button></h3>${steps(x)}${todoHtml(app, x, live)}</div>`;
}

const TALE = {
  trail: { h: 'De Kerstman is ontvoerd!', p: [
    `Vannacht vloog de Kerstman over de vallei, tot een regen van stenen zijn slee uit de lucht haalde. <b>${XMAS.villain}</b> en zijn <b>kerstbarbaren</b> sleepten hem mee, met slee, zak en rendieren.`,
    'Rond elke stad liggen nu <b>verloren cadeaus</b> in de sneeuw. Ze vormen een spoor. Zoek ze samen, en jullie weten waar de barbaren naartoe trokken.'] },
  deer: { h: 'Gevangen rendieren', p: [
    'Het spoor splitst: de barbaren verstopten de rendieren verspreid over de vallei. <b>Bij elk van jullie zit er een gevangen.</b>',
    `Bevrijd het jouwe met je eigen soldaten. Elk rendier dat vrij is, maakt de schuilplaats <b>${Math.round(XMAS.deer.weaker * 100)}% zwakker</b>.`] },
  camp: { h: `De schuilplaats van ${XMAS.villain}`, p: [
    'De rendieren wijzen de weg! De schuilplaats staat op de wereldkaart, en de Kerstman zit er in een ijzeren kooi.',
    'De wacht is te sterk voor één leger, maar <b>wie sneuvelt, komt niet terug</b>. Val dus samen aan, in golven. Je eigen soldaten raken hoogstens gewond: na de slag keert <b>iedereen</b> naar huis.',
    '<b>De kooi heeft een slot per clanlid.</b> Iedereen kan er maar één openen: jullie hebben elkaar nodig.'] },
  cage: { h: 'Nog een paar sloten!', p: ['De kerstbarbaren zijn gevlucht. Maar de kooi zit nog dicht, en elk slot luistert maar naar één clanlid.'] },
  done: { h: 'De Kerstman is vrij!', p: ['De laatste ketting valt. "Hohoho! Zonder jullie was er dit jaar geen Kerstmis geweest."', 'Als dank krijgt <b>elk van jullie een ander geschenk</b>, om een mooie plek te geven in je stad.'] },
  lost: { h: 'Te laat…', p: [`${XMAS.villain} is met de Kerstman over de bergen verdwenen. Volgend jaar beter!`] },
};
const SHOT = { trail: ['xsleigh', 0], deer: ['xdeer', 0], camp: ['xhide', 4], cage: ['xhide', 12], done: ['xhide', 20], lost: ['xhide', 4] };

export function xmasHtml(app, live) {
  const x = st(app); if (!x) return '<p class="empty">Het kerstverhaal is voorbij.</p>';
  const T = TALE[x.status]; const on = xmasLive(app); const g = x.gift && BUILDINGS[x.gift];
  const name = x.status === 'done' ? XMAS_END : XMAS_FILM;
  const film = FILMS[name] ? `<details class="xm-film" ${['trail', 'done'].includes(x.status) ? 'open' : ''}><summary>${icon('play')} Bekijk ${x.status === 'done' ? 'de bevrijding' : 'het filmpje'}</summary>${filmHtml(name)}</details>` : '';
  return `<div class="xm-tale"><div class="xm-hero">${pic(SHOT[x.status][0], x.status === 'cage' || x.status === 'camp' ? hideV(x) : SHOT[x.status][1], 'big')}</div>
    <p class="xm-kick">De ontvoering van de Kerstman${on ? ` · hoofdstuk ${chapter(x) + 1} van 3` : ''}</p><h2>${T.h}</h2>${T.p.map((t) => `<p>${t}</p>`).join('')}
    ${x.status === 'done' && g ? `<div class="card xm-card xm-prize"><img src="${buildingThumb(x.gift, 1, app.data.team.color, live.civ)}" alt=""><div><b>${g.name}</b><p class="small">${g.desc}</p>${toPlace(live).some((b) => b.type === x.gift) ? `<button class="btn primary" data-action="placeNext" data-id="${toPlace(live).find((b) => b.type === x.gift).id}">${icon('move')} Zet het in je stad</button>` : '<span class="small bf-ok">Staat in je stad</span>'}</div></div>` : ''}
    ${film}
    ${on ? `<div class="card xm-card">${steps(x)}${todoHtml(app, x, live)}</div><div class="card"><h3>${icon('team')} Jullie clan</h3>${crewHtml(app, x, x.status === 'trail' ? 'got' : x.status === 'deer' ? 'deer' : 'lock')}</div>
      <p class="small muted">${x.until && x.status !== 'cage' ? `Dit hoofdstuk gaat vanzelf verder over ${timer(x.until)}. ` : ''}Red hem vóór ${new Date(x.endAt).toLocaleString('nl-BE', { timeZone: 'Europe/Brussels', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Elke clan speelt haar eigen verhaal: de andere clan kan jullie niet storen.</p>` : ''}
    <div class="actions"><button class="btn ${on ? '' : 'primary'}" data-action="closeModal">${on ? 'Sluiten' : 'Vrolijk kerstfeest!'}</button></div></div>`;
}

// ---------- de schuilplaats op de wereldkaart ----------

export function xmasPanelHtml(app) {
  const x = st(app); const back = `<div class="actions"><button class="btn" data-action="xmasOpen">${icon('gift')} Het verhaal</button><button class="btn ghost" data-action="deselect">← Overzicht</button></div>`;
  if (!x || x.x == null) return `<p class="empty">Hier is niets meer te zien.</p>${back}`;
  if (x.status === 'done') return `<div class="ph"><div><h2>${icon('gift')} Bij de Kerstman</h2><div class="lvl">Bevrijd door jullie clan</div></div></div><p class="desc">De Kerstman laadt zijn slee. Hij blijft nog even in de vallei, dankzij jullie.</p>${back}`;
  return `<div class="ph"><div><h2>${icon('gift')} De schuilplaats van ${XMAS.villain}</h2><div class="lvl">Enkel jullie clan ziet dit kamp</div></div></div>
    <div class="card xm-card">${todoHtml({ ...app }, x, app.live)}</div>
    ${countUnits(x.units) ? `<div class="card"><h3>${icon('shield')} ${XMAS.gang}</h3><div class="unitgrid">${Object.keys(x.units).filter((k) => x.units[k] > 0).map((k) => `<div class="ucell"><img src="${unitThumb(k, XMAS.color)}" alt=""><b>${fmt(x.units[k])}</b>${UNITS[k].name}</div>`).join('')}</div>${x.free ? `<p class="small muted" style="margin:4px 0 0">${Math.round(x.free * XMAS.deer.weaker * 100)}% zwakker dankzij ${x.free} ${x.free === 1 ? 'vrij rendier' : 'vrije rendieren'}.</p>` : ''}</div>` : ''}
    <div class="card"><h3>${icon('lock')} De sloten</h3>${crewHtml(app, x, 'lock')}</div>${targetMarchesHtml(app, 'xmas', x.id)}${back}`;
}

export function xmasSendHtml(app, live) {
  const x = st(app); if (!x || !['camp', 'cage'].includes(x.status)) return '<p class="empty">De schuilplaats is leeg.</p>';
  const cage = x.status === 'cage'; const list = ARMY_UNITS.filter((k) => live.units[k] > 0 && k !== 'noble');
  return `<h2>${icon(cage ? 'lock' : 'swords')} ${cage ? 'Jouw slot openen' : 'De schuilplaats aanvallen'}</h2>
    <p class="desc">${cage ? `Er zijn geen wachters meer. Stuur minstens <b>${XMAS.cage.crew} soldaten</b>: ze openen jouw slot en keren meteen terug.` : `Nog <b>${fmt(countUnits(x.units))}</b> kerstbarbaren: ${unitsText(x.units)}. Win je niet, dan blijven de wachters die je versloeg toch weg. Je verliest niemand: ook wie gewond raakt, keert naar huis.`}</p>
    ${list.length ? `${cage ? '' : `<div class="actions recall-quick"><button class="btn small" data-action="sendWhole">${icon('check')} Heel mijn leger</button></div>`}${list.map((k) => `<div class="sendrow"><img src="${unitThumb(k, app.data.team.color)}" alt=""><div><b>${UNITS[k].name}</b><div class="small muted">${fmt(live.units[k])} thuis</div></div>
      <input class="num" type="number" min="0" max="${live.units[k]}" value="0" data-send-unit="${k}"><button class="btn small" data-action="sendall" data-unit="${k}" data-n="${live.units[k]}">alle</button></div>`).join('')}
      <div id="sendSummary" class="summary"></div><div class="actions"><button class="btn ${cage ? 'primary' : 'danger'} big" data-action="dosend" data-kind="attack">${cage ? 'Vertrekken' : 'Aanvallen'}</button></div>` : '<p class="req">Je hebt geen troepen thuis.</p>'}`;
}
export function xmasSummaryHtml(app, live, units) {
  const x = st(app); const n = countUnits(units); if (!x || !n) return '<span class="muted">Kies je troepen.</span>';
  const h = app.data.town; const sp = slowestSpeed(units, live.tech || null) * buffMult(live.buffs, 'roads');
  const ms = Math.max(10000, (Math.hypot(x.x - h.x, x.y - h.y) / sp) * 3600000 / app.data.world.speed);
  return `<span>${icon('clock')} Aankomst <b>${clockTime(app.now() + ms - (app.offset || 0))}</b> (over ${fmtDuration(ms)})</span><span>${icon('people')} Troepen <b>${fmt(n)}</b></span>
    ${x.status === 'cage' ? (n < XMAS.cage.crew ? `<span class="req">Minstens ${XMAS.cage.crew} soldaten.</span>` : '') : `<span>${icon('swords')} Aanvalskracht <b>${fmt(attackPower(units, bLevel(live, 'smithy'), live.tech || null).total)}</b></span>`}`;
}

const rows = (u, l) => Object.keys(u || {}).filter((k) => u[k] && UNITS[k]).map((k) => [k, u[k], (l || {})[k] || 0]);
export function xmasReportHtml(r, replayBtn) {
  const d = r.data; const when = `<p class="small muted">${new Date(r.created_at).toLocaleString('nl-BE')}${d.live ? ' · zelf bestuurd' : ''}</p>`;
  if (d.q === 'gift') { const g = BUILDINGS[d.gift]; return `<p class="outcome win">${icon('gift')} ${g ? g.name : 'Een geschenk'}</p>${when}<p>De Kerstman bedankt je. ${g ? g.desc : ''}</p><p class="small">Het geschenk staat klaar in je stadsoverzicht: zet het waar je wil. Verplaatsen en draaien kan altijd, en niemand kan het stelen of slopen.</p>`; }
  if (d.q === 'lock') return `<p class="outcome win">${icon('lock')} Jouw slot is open</p>${when}<p>Je soldaten openden jouw slot van de kooi en keren terug naar huis.</p>`;
  if (d.q === 'gone') return `<p class="outcome">${icon('gift')} Niets meer te doen</p>${when}<p>De schuilplaats was al ingenomen, of jouw slot was al open. Je leger keert terug.</p>`;
  const back = countUnits(d.rescued || {});
  return `<p class="outcome ${d.attWins || countUnits(d.defLost) ? 'win' : 'lose'}">${d.attWins ? 'De laatste kerstbarbaren zijn verslagen!' : `${fmt(countUnits(d.defLost))} kerstbarbaren verslagen`}</p>${when}${replayBtn(d.replay, r.created_at)}
    <p>${d.open ? '<b>Jouw slot van de kooi is open!</b> ' : ''}${d.attWins ? 'De weg naar de kooi is vrij.' : `Er zijn er nog <b>${fmt(d.left)}</b>. Ze worden niet aangevuld: je clanleden kunnen het afmaken.`}</p>
    <h3>Jouw leger</h3>${unitTable(rows(d.attUnits, d.attLost), '#d64545')}${back ? `<p class="small">${icon('star')} ${back} gewonde${back === 1 ? '' : 'n'} keerden mee naar huis.</p>` : ''}
    <h3>${XMAS.gang}</h3>${unitTable(rows(d.defUnits, d.defLost), XMAS.color)}${d.healed ? `<p class="small">${icon('star')} ${healedText(d.healed)}</p>` : ''}`;
}
