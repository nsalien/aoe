// Clanuitdagingen in de browser (functions/lib/quest.js, QUEST en BUFFS in rules.js): buffbord, balk bovenaan, panelen op de wereldkaart,
// de vensters om karavanen en legers te sturen, en de rapporten. app.data.quests komt met elke peiling mee (questPublic).
import {
  QUEST, BUFFS, RES, RES_NAMES, UNITS, MARCH_UNITS, MARKET, hourText, siteShip, siteWait, buffMult, hasBuff, fmtDuration, SITE_DONE, questStage, questPart,
} from '../shared/rules.js';
import { bLevel, isVassal, protectAmount } from '../shared/sim.js';
import { chasePlan, slowestSpeed, countUnits, attackPower, healedText } from '../shared/battle.js';
import { icon } from './icons.js';
import {
  esc, fmt, ICON, resImg, cargoBox, maxBtn, costHtml, unitThumb, unitsText, timer, clockTime, unitTable, targetMarchesHtml, rulesOf,
} from './ui.js';

const quests = (app) => (app && app.data && app.data.quests) || null;
export const questById = (app, id) => { const q = quests(app); return (q && q.cur.find((x) => x.id === id)) || null; };
const K = (q) => QUEST.kinds[q.kind];
const GAP = MARKET.tradeGapMs / 3600000;
// hoe het Koninklijke Bouwwerk eruitziet in elke bouwfase (questStage in rules.js, modellen in royal3d.js)
const SITE_STAGES = ['Het terrein is afgebakend', 'De funderingen liggen er', 'Het terras is klaar', 'De muren komen boven de grond', 'De eerste verdieping staat', 'De tweede verdieping staat',
  'De koepel krijgt zijn trommel', 'Het houten geraamte van de koepel staat', 'De daken liggen erop', 'Het paleis is klaar'];
export const siteStageName = (n) => SITE_STAGES[Math.max(0, Math.min(SITE_DONE, n))];
const sum = (o) => RES.reduce((a, r) => a + ((o && o[r]) || 0), 0);
const day = (t) => new Date(t).toLocaleString('nl-BE', { timeZone: 'Europe/Brussels', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(/ om /, ', ').replace(':00', ' u');
// de clans die meedoen, de eigen eerst: [{ id, name, color, mine }]
function clans(app, ids = []) {
  const me = app.data.team; const list = (app.map && app.map.teams) || [me];
  const two = rulesOf(app).clans;
  return list.filter((t) => t.id === me.id || two || ids.includes(String(t.id))).map((t) => ({ ...t, mine: t.id === me.id })).sort((a, b) => b.mine - a.mine);
}
const pill = (t) => `<span class="pill" style="background:${esc(t.color || '#888')}">${esc(t.name)}</span>`;

// ---------- buffbord ----------

// zegel van een buff (kleur volgens wie ze heeft)
const seal = (id, cls = '', col = '') => `<span class="bf-seal ${cls}"${col ? ` style="--bf:${esc(col)}"` : ''}>${icon(BUFFS[id].icon)}</span>`;

export function questBoardHtml(app) {
  const Q = quests(app);
  if (!Q) return `<h2>${icon('medal')} Buffbord</h2><p class="empty">Er zijn in dit seizoen (nog) geen clanuitdagingen.</p>`;
  const teams = new Map(((app.map && app.map.teams) || [app.data.team]).map((t) => [t.id, t]));
  const mine = app.data.me.teamId;
  const next = Q.rounds.find((r) => r.status !== 'done');
  const row = (r) => {
    const B = BUFFS[r.buff]; const w = r.winner; const t = w && (teams.get(w.id) || { name: w.name, color: '#888' });
    const st = w ? `<b class="${w.id === mine ? 'bf-ok' : 'bf-lost'}">${w.id === mine ? `${icon('check')} Van jullie` : 'Gewonnen door'}</b> ${pill({ ...t, name: w.name })}`
      : r.status === 'done' ? '<span class="muted">Verdwenen: niemand won deze ronde</span>'
        : r.status === 'active' ? `<b class="bf-now">Nu bezig</b>${r.endAt ? ` · nog ${timer(r.endAt)}` : ''}`
          : r === next ? `<b>Volgende ronde</b> · begint over ${timer(r.startAt)}` : '<span class="muted">Nog te winnen</span>';
    const cls = w ? (w.id === mine ? 'won' : 'lost') : r.status === 'done' ? 'gone' : r === next ? 'next' : '';
    return `<div class="bf-row ${cls}">${seal(r.buff, cls, t && t.color)}<div class="bf-main"><div class="bf-name"><b>${B.name}</b><span>${B.short}</span></div>
      <div class="small bf-desc">${B.desc}</div>
      <div class="small bf-round">${icon(K(r).icon)} Ronde ${r.n}: ${K(r).name}${r.status === 'done' ? '' : ` · ${day(r.startAt)}`}</div><div class="small bf-st">${st}</div></div></div>`;
  };
  const got = (id) => Q.rounds.filter((r) => r.winner && r.winner.id === id).length;
  const score = clans(app, Q.rounds.filter((r) => r.winner).map((r) => String(r.winner.id)));
  return `<h2>${icon('medal')} Buffbord</h2>
    <p class="desc"><b>Clanuitdagingen:</b> zes rondes, zes buffs. Elke buff is <b>één keer</b> te winnen, en geldt dan voorgoed voor de <b>hele clan</b> van de winnaar. Doet niemand mee aan een ronde, dan verdwijnt haar buff.</p>
    <div class="bf-score">${score.map((t) => `<span>${pill(t)} <b>${got(t.id)}</b></span>`).join('')}<span class="muted">${Q.rounds.filter((r) => r.status !== 'done').length} nog te winnen</span></div>
    ${next && next.status !== 'planned' ? `<div class="actions"><button class="btn primary" data-action="questGo" data-id="${next.id}">${icon('map')} ${K(next).name} op de kaart</button></div>` : ''}
    <div class="bf-list">${Q.rounds.map(row).join('')}</div>
    <details class="hill-rules"><summary>${icon('scroll')} Hoe werken de drie uitdagingen?</summary>${questRulesHtml(Q.rounds)}</details>`;
}

// rounds = de rondes van deze wereld (questPublic): de dag en het uur komen van de eerstvolgende ronde van die soort, want de beheerder kan ze verschuiven
export function questRulesHtml(rounds = []) {
  const S = QUEST.site; const C = QUEST.convoy;
  const start = (kind) => {
    const r = rounds.find((x) => x.kind === kind && x.status !== 'done') || rounds.filter((x) => x.kind === kind).pop();
    return r ? ` (${new Date(r.startAt).toLocaleString('nl-BE', { timeZone: 'Europe/Brussels', weekday: 'long', hour: '2-digit', minute: '2-digit' }).replace(' om ', ' ').replace(':00', ' u')})` : '';
  };
  return `<ul class="small">
    <li><b>${icon('hammer')} ${QUEST.kinds.site.name}</b>${start('site')}: in het midden van de kaart levert elke clan grondstoffen. Wie als eerste alles bij elkaar heeft, wint. Je hebt een <b>markt</b> nodig en kan
      maar <b>één karavaan per ${GAP} uur</b> sturen, die wel <b>dubbel zoveel</b> laadt als een gewone. Niemand kan ze onderweg tegenhouden. Hoeveel er nodig is, hangt af van hoever jullie staan.
      Op de kaart groeit er met elke levering een <b>paleis</b>. Je ziet enkel dat van je <b>eigen clan</b>: hoe ver de andere staat, blijft geheim tot de ronde voorbij is.
      De verliezer krijgt ${Math.round(S.refund * 100)}% van zijn lading terug. Is er de avond erna om ${hourText(S.endAt)} niemand klaar, dan wint wie het meest leverde.</li>
    <li><b>${icon('swords')} ${QUEST.kinds.field.name}</b>${start('field')}: vanaf ${QUEST.kinds.field.ahead / 3600000} uur vooraf stuur je troepen naar het veld in het midden van de kaart. Hoeveel de andere clan stuurt, blijft <b>geheim</b> tot de slag begint. Vanaf dan kiest elke clan ook haar <b>bevelhebber</b>, die het hele leger
      bestuurt in één grote open veldslag. De anderen kijken live mee. De <b>verliezen zijn echt</b>, en wat je stuurt, verdedigt je stad niet. Smidse en onderzoek zijn die van de bevelhebber.
      Staan er na 10 minuten nog twee legers, dan wint het leger dat het meest waard is.</li>
    <li><b>${icon('cart')} ${QUEST.kinds.convoy.name}</b>${start('convoy')}: een karavaan met een leger rijdt in ${C.rideMs / 3600000} uur over de grens tussen de clans. Gesneuvelde wachters komen niet terug: val aan in <b>golven</b>.
      De clan die de <b>laatste wachters</b> verslaat, wint. De lading wordt verdeeld volgens wie hoeveel wachters versloeg. Ontsnapt ze, dan rijdt ze de volgende dag één keer terug; daarna wint wie er het meest versloeg.</li></ul>`;
}

// ---------- balk bovenaan ----------

// Een uitdaging die bezig of aangekondigd is (tik = naar de kaart). Anders wanneer de volgende begint (tik = het buffbord).
// Staat er een heuvelstad op de kaart, dan enkel zolang er een bezig is; telt de volgende heuvelstad af, dan gaat die voor op een geplande ronde.
export function questBarHtml(app) {
  const Q = quests(app); if (!Q || app.data.world.ended) return null;
  const hs = app.data.hill || {};
  const q = Q.cur.find((x) => x.status === 'active') || (hs.id ? null : Q.cur.find((x) => x.status === 'open'));
  if (!q) {
    const next = !hs.id && !hs.next && Q.rounds.find((r) => r.status === 'planned');
    return next ? { cls: 'hill quest', action: 'questBoard', html: `${icon('medal')} Volgende uitdaging: ${timer(next.startAt)}` } : null;
  }
  const end = q.status === 'active' ? (q.kind === 'convoy' ? q.arr : q.endAt) : q.startAt;
  const what = q.status === 'open' ? 'begint over' : q.kind === 'field' ? 'slag bezig' : 'nog';
  return { cls: 'hill quest', action: 'questGo', id: q.id, html: `${icon(K(q).icon)} ${K(q).name}: ${what}${q.kind === 'field' && q.status === 'active' ? '' : ` ${timer(end)}`}` };
}

// ---------- kaartje in het overzicht van de wereldkaart ----------

export function questCardHtml(app) {
  const Q = quests(app); if (!Q) return '';
  const board = `<button class="btn" data-action="questBoard">${icon('medal')} Buffbord</button>`;
  const q = Q.cur.find((x) => x.status === 'active') || Q.cur[0];
  if (q) {
    return `<div class="card quest-card"><h3>${icon(K(q).icon)} ${K(q).name}</h3>
      <p class="small" style="margin:0 0 6px">${q.status === 'open' ? `Begint over <b>${timer(q.startAt)}</b>` : q.kind === 'field' ? 'De slag is bezig' : `Nog <b>${timer(q.kind === 'convoy' ? q.arr : q.endAt)}</b>`} · te winnen: <b>${BUFFS[q.buff].name}</b> (${BUFFS[q.buff].short})</p>
      ${standHtml(app, q)}${leadLine(app, q)}
      <div class="actions"><button class="btn primary" data-action="questGo" data-id="${q.id}">${icon('map')} Op de kaart</button>${board}</div></div>`;
  }
  const next = Q.rounds.find((r) => r.status !== 'done');
  return `<div class="card quest-card"><h3>${icon('medal')} Clanuitdagingen</h3>
    <p class="small" style="margin:0 0 6px">${next ? `Ronde ${next.n}, <b>${K(next).name}</b>, begint ${day(next.startAt)}. Te winnen: <b>${BUFFS[next.buff].name}</b> (${BUFFS[next.buff].short}).` : 'Alle zes de rondes zijn gespeeld.'}</p>
    <div class="actions">${board}</div></div>`;
}

// Buffs in het stadsoverzicht: de zes zegels (wie won wat?), de volgende ronde, en wat je eigen clan al heeft.
export function myBuffsHtml(app, live) {
  const Q = quests(app);
  if (!Q && !live.buffs) return '';
  const mine = app.data.me.teamId; const next = Q && Q.rounds.find((r) => r.status !== 'done');
  const teams = new Map(((app.map && app.map.teams) || [app.data.team]).map((t) => [t.id, t]));
  const mini = (r) => {
    const w = r.winner; const cls = w ? (w.id === mine ? 'won' : 'lost') : r.status === 'done' ? 'gone' : r === next ? 'next' : 'todo';
    const st = w ? (w.id === mine ? 'van jullie' : `gewonnen door ${w.name}`) : cls === 'gone' ? 'verdwenen' : cls === 'next' ? 'nu te winnen' : 'nog te winnen';
    return `<button class="bf-mini ${cls}" data-action="questBoard" title="${esc(`${BUFFS[r.buff].name} (${BUFFS[r.buff].short}): ${st}`)}" aria-label="${esc(`${BUFFS[r.buff].name}: ${st}`)}">${seal(r.buff, cls, w ? (teams.get(w.id) || { color: '#888' }).color : '')}${w && w.id === mine ? icon('check') : ''}</button>`;
  };
  const line = !Q ? '' : next ? `<p class="small bf-next">${next.status === 'active' ? '<b>Nu bezig:</b>' : `Over <b>${timer(next.startAt)}</b>:`} ${K(next).name}. Te winnen: <b>${BUFFS[next.buff].name}</b> (${BUFFS[next.buff].short}).</p>`
    : '<p class="small bf-next">Alle zes de rondes zijn gespeeld.</p>';
  const own = Object.keys(live.buffs || {}).filter((k) => BUFFS[k]);
  return `<div class="card buff-card"><h3>${icon('medal')} Buffs van je clan <button class="btn small right" data-action="questBoard">Buffbord</button></h3>
    ${Q ? `<div class="bf-minis">${Q.rounds.map(mini).join('')}</div>${line}` : ''}
    ${own.length ? `<div class="bf-mine">${own.map((k) => {
    const off = k === 'cellar' && isVassal(live);
    return `<div class="bf-chip${off ? ' off' : ''}" title="${esc(BUFFS[k].desc)}">${seal(k, 'won', app.data.team.color)}<span><b>${BUFFS[k].name}</b><small>${off ? 'staat stil: je bent vazal' : k === 'cellar' ? `${fmt(protectAmount(live))} per grondstof` : BUFFS[k].short}</small></span></div>`;
  }).join('')}</div>` : ''}</div>`;
}

// de stand van een uitdaging, per clan
function standHtml(app, q) {
  if (q.kind === 'site') {
    // enkel de eigen clan: van een andere clan stuurt de server niets mee
    const g = q.got; const t = app.data.team; const st = questStage(g, q.need); const others = clans(app).filter((x) => !x.mine);
    return `<div class="qs-clan"><div class="qs-head">${pill(t)}<b>${Math.floor(questPart(g, q.need) * 100)}%</b></div>
        <p class="small qs-stage">${icon('hammer')} ${siteStageName(st)}</p>
        ${RES.map((r) => `<div class="qs-res">${resImg(r)}<div class="qs-bar"><i style="width:${Math.min(100, ((g[r] || 0) / q.need) * 100)}%;background:${esc(t.color)}"></i></div><span>${fmt(g[r] || 0)} / ${fmt(q.need)}</span></div>`).join('')}</div>
      <p class="small muted" style="margin:6px 0 0">${others.length === 1 ? `Hoe ver ${esc(others[0].name)} staat, blijft geheim.` : 'Hoe ver een andere clan staat, blijft geheim.'}</p>`;
  }
  if (q.kind === 'field') {
    // enkel de eigen clan: van een andere clan stuurt de server niets mee
    const t = app.data.team; const others = clans(app).filter((x) => !x.mine); const n = (q.armies || {})[t.id] || 0;
    return `<div class="qs-clan"><div class="qs-head">${pill(t)}<b>${fmt(n)} ${n === 1 ? 'soldaat' : 'soldaten'}</b></div></div>
      ${q.status === 'open' ? `<p class="small muted" style="margin:6px 0 0">${icon('eye')} Hoeveel troepen ${others.length === 1 ? esc(others[0].name) : 'een andere clan'} stuurt, blijft geheim tot de slag begint.</p>` : ''}`;
  }
  const n = countUnits(q.units); const by = {};
  for (const k of Object.values(q.kills || {})) by[k.t] = (by[k.t] || 0) + k.v;
  const tot = Object.values(by).reduce((a, v) => a + v, 0);
  return `<div class="qs-guard"><div class="row small"><span class="grow">${icon('shield')} Wachters</span><b>${fmt(n)}</b>&nbsp;van ${fmt(q.start)}</div><div class="qs-bar big"><i style="width:${(n / Math.max(1, q.start)) * 100}%"></i></div>
    ${tot ? `<p class="small" style="margin:4px 0 0">Verslagen tot nu: ${clans(app, Object.keys(by)).filter((t) => by[t.id]).map((t) => `${pill(t)} ${Math.round((by[t.id] / tot) * 100)}%`).join(' ')}</p>` : ''}</div>`;
}

// ---------- paneel van een uitdaging op de wereldkaart ----------

const myCaravan = (app, q) => app.data.marches.find((m) => m.own && m.kind === 'trade' && m.to.kind === 'quest' && m.to.id === q.id && m.status === 'out');
// Naar het bouwwerk hooguit één karavaan per GAP uur, geteld vanaf het vertrek (de server controleert het ook). Geeft een zin over de
// wachttijd, of '' als je er een mag sturen.
function siteWaitText(app, q) {
  const mc = myCaravan(app, q); const wait = siteWait(Math.max(q.sentAt || 0, mc ? mc.departAt : 0), app.now());
  if (!mc && !wait) return '';
  return `${mc ? `Je karavaan komt aan over ${timer(mc.arriveAt)}.` : `Je stuurde al een karavaan.`} ${app.now() + wait >= q.endAt ? 'Een volgende kan je deze ronde niet meer sturen.'
    : wait ? `Je kan er één per ${GAP} uur sturen: de volgende <b>${clockTime(Date.now() + wait)}</b> (nog ${fmtDuration(wait)}).` : 'Daarna kan je de volgende sturen.'}`;
}
const myTroops = (app, q) => (q.troops || []).find((t) => t.playerId === app.data.me.id);
export const myField = (app) => { const Q = quests(app); const q = Q && Q.cur.find((x) => x.kind === 'field'); const t = q && myTroops(app, q); return t ? { q, units: t.units } : null; };

export function questPanelHtml(app, q0) {
  const q = questById(app, q0.id);
  const back = `<div class="actions"><button class="btn" data-action="questBoard">${icon('medal')} Buffbord</button><button class="btn ghost" data-action="deselect">← Overzicht</button></div>`;
  const done = !q && quests(app) && (quests(app).built || []).find((x) => x.id === q0.id);
  if (done) {
    const w = clans(app, [String(done.team.id)]).find((t) => t.id === done.team.id) || { ...done.team, color: '#888' };
    return `<div class="ph"><div><h2>${icon('crown')} ${K(done).name}</h2><div class="lvl">Clanuitdaging ${done.n} van ${QUEST.rounds.length}</div></div></div>
      <div class="card quest-card"><p style="margin:0 0 8px">Gebouwd door ${pill({ ...w, name: done.team.name })} op ${day(done.at)}.</p><div class="qp-buff">${seal(done.buff, w.mine ? 'won' : 'lost', w.color)}<div><b>${BUFFS[done.buff].name}</b><div class="small">${BUFFS[done.buff].desc}</div></div></div>
        <p class="small muted" style="margin:0">Het paleis blijft op de kaart staan.</p></div>${back}`;
  }
  if (!q) return `<p class="empty">Deze uitdaging is voorbij.</p>${back}`;
  const B = BUFFS[q.buff]; const act = app.canAct ? '' : 'disabled';
  let html = `<div class="ph"><div><h2>${icon(K(q).icon)} ${K(q).name}</h2><div class="lvl">Clanuitdaging ${q.n} van ${QUEST.rounds.length}</div></div></div>
    <div class="card quest-card"><div class="qp-buff">${seal(q.buff, 'next')}<div><b>${B.name}</b><div class="small">${B.desc}</div></div></div>
      <p class="hill-count">${q.status === 'open' ? `Begint over <b>${timer(q.startAt)}</b>` : q.kind === 'field' ? '<b>De slag is bezig</b>' : `Nog <b>${timer(q.kind === 'convoy' ? q.arr : q.endAt)}</b>`}</p>
      ${standHtml(app, q)}</div>`;
  if (q.kind === 'site') {
    const wait = siteWaitText(app, q); const L = bLevel(app.live, 'market');
    html += `<p class="desc">Wie als eerste ${fmt(q.need)} van elke grondstof levert, wint. Een karavaan naar het bouwwerk laadt dubbel zoveel als anders, en je kan er één per ${GAP} uur sturen. Niemand kan je karavanen onderweg tegenhouden. Met elke levering groeit het paleis op de kaart.</p>
      <div class="actions"><button class="btn primary" data-action="questSend" data-id="${q.id}" data-kind="trade" ${act || (q.status !== 'active' || wait || !L ? 'disabled' : '')}>${icon('cart')} Karavaan sturen</button></div>
      ${!L ? '<p class="req">Je hebt een markt nodig om karavanen te sturen.</p>' : wait ? `<p class="small muted">${icon('hourglass')} ${wait}</p>` : q.status === 'open' ? '<p class="small muted">Spaar alvast: karavanen kunnen pas vertrekken als het bouwwerk begint.</p>' : ''}`;
  }
  if (q.kind === 'field') {
    const me = myTroops(app, q); const open = q.status === 'open';
    const need = needLeader(app, q); // nog niet beslist: dan staat de keuze bovenaan
    if (need) html += leadCard(app, q);
    html += open ? `<p class="desc">Stuur je troepen naar het veld: ze moeten er zijn vóór <b>${day(q.startAt)}</b>. De andere clan ziet niet of je troepen stuurt, en ook niet hoeveel.</p>
      <div class="actions"><button class="btn primary" data-action="questSend" data-id="${q.id}" data-kind="support" ${act}>${icon('swords')} Troepen sturen</button>
      ${me ? `<button class="btn" data-action="questRecall" ${act}>${icon('home')} Terughalen</button>` : ''}</div>` : watchHtml(app);
    if (!need) html += leadCard(app, q);
    html += `<div class="card"><h3>${icon('team')} Leger van je clan</h3>${(q.troops || []).length ? q.troops.map((t) => `<div class="row small"><span class="grow"><b>${esc(t.player)}</b>: ${unitsText(t.units)}</span></div>`).join('') : '<p class="empty">Er staan nog geen troepen op het veld.</p>'}</div>`;
  }
  if (q.kind === 'convoy') {
    const active = q.status === 'active' && app.now() >= q.dep;
    html += `<p class="desc">${q.leg === 2 ? (active ? 'De karavaan rijdt terug: dit is de laatste kans.' : `De karavaan ontsnapte en rust aan de overkant. Ze rijdt terug over ${timer(q.dep)}.`) : active ? 'De karavaan is onderweg.' : 'De karavaan vertrekt nog.'}
      Je leger haalt haar onderweg in. Gesneuvelde wachters komen niet terug, dus val aan in golven: de laatste klap wint de buff.</p>
      <div class="actions"><button class="btn danger" data-action="questSend" data-id="${q.id}" data-kind="attack" ${act || (q.status !== 'active' ? 'disabled' : '')}>${icon('swords')} Aanvallen</button></div>
      <div class="card"><h3>${icon('shield')} De Koninklijke Wacht</h3><div class="unitgrid">${Object.keys(q.units).filter((k) => q.units[k] > 0).map((k) => `<div class="ucell"><img src="${unitThumb(k, '#b8860b')}" alt=""><b>${fmt(q.units[k])}</b>${UNITS[k].name}</div>`).join('')}</div></div>
      <div class="card"><h3>${icon('cart')} Lading</h3>${costHtml(q.res)}<p class="small muted" style="margin:4px 0 0">Wordt verdeeld volgens wie hoeveel wachters versloeg, ook bij de verliezende clan.</p></div>`;
  }
  return html + targetMarchesHtml(app, 'quest', q.id) + back;
}
// ---------- de bevelhebber (Slag om de Vallei) ----------

// Moet je clan nog beslissen wie het leger leidt? (te kiezen vanaf de aankondiging tot de slag begint)
export const needLeader = (app, q) => !!q && q.kind === 'field' && q.status === 'open' && !q.cmd && app.canAct && app.now() < q.startAt;
export const fieldOpen = (app) => { const Q = quests(app); return (Q && Q.cur.find((x) => x.kind === 'field' && x.status === 'open')) || null; };
// een knop per clanlid, met hoeveel soldaten hij al stuurde (op het veld of nog onderweg erheen)
function leadButtons(app, q) {
  const n = (p) => [...(q.troops || []).filter((x) => x.playerId === p.id), ...(app.data.marches || []).filter((m) => m.player === p.name && m.units && m.kind === 'support' && m.status === 'out' && m.to.kind === 'quest' && m.to.id === q.id)]
    .reduce((a, x) => a + countUnits(x.units), 0);
  return `<div class="qp-cmd">${(q.mates || []).map((p) => `<button class="btn${q.cmd === p.id ? ' primary' : ''}" data-action="questCmd" data-id="${q.id}" data-player="${p.id}" ${app.canAct ? '' : 'disabled'}>
    ${q.cmd === p.id ? icon('crown') : ''}<span><b>${p.id === app.data.me.id ? 'Ik' : esc(p.name)}</b><small>${n(p) ? `${fmt(n(p))} gestuurd` : 'nog geen troepen'}</small></span></button>`).join('')}</div>`;
}
// wat er gebeurt als niemand kiest
const leadElse = (q) => (q.lead && !q.lead.chosen ? `Kiezen jullie niemand, dan wordt het wie de meeste troepen op het veld heeft: nu is dat <b>${esc(q.lead.name)}</b>.` : 'Kiezen jullie niemand, dan wordt het wie de meeste troepen op het veld heeft.');
function leadCard(app, q) {
  if (q.status !== 'open') {
    const c = (q.side || []).find((s) => s.team === app.data.me.teamId);
    return `<div class="card"><h3>${icon('flag')} Bevelhebber van je clan</h3><p style="margin:0"><b>${esc(c ? c.name : '?')}</b></p></div>`;
  }
  const need = needLeader(app, q);
  // (het startuur is voorbij en de slag wordt klaargezet: kiezen kan niet meer)
  if (!need && app.now() >= q.startAt) return `<div class="card"><h3>${icon('flag')} Bevelhebber van je clan</h3><p style="margin:0"><b>${q.lead ? esc(q.lead.name) : 'Niemand'}</b></p></div>`;
  return `<div class="card${need ? ' qp-need' : ''}"><h3>${icon('flag')} ${need ? 'Wie leidt jullie leger?' : 'Bevelhebber van je clan'}</h3>
    <p class="small" style="margin:0 0 6px">${need ? 'Beslis het nu al: één speler bestuurt straks het leger van de hele clan.' : q.cmd ? `<b>${q.cmd === app.data.me.id ? 'Jij leidt' : `${esc(q.lead.name)} leidt`}</b> het leger van de hele clan.` : ''}
      De bevelhebber moet het spel open hebben op <b>${day(q.startAt)}</b>: na ${Math.round(QUEST.field.waitMs / 60000)} minuten neemt de computer het over.</p>
    ${leadButtons(app, q)}
    <p class="small muted" style="margin:6px 0 0">${need ? leadElse(q) : 'Iemand anders kiezen kan tot de slag begint.'}</p></div>`;
}
// in het kaartje van het overzicht: wie leidt het leger, of de knop om te kiezen
function leadLine(app, q) {
  if (q.kind !== 'field' || q.status !== 'open') return '';
  if (q.cmd) return `<p class="small" style="margin:6px 0 0">${icon('crown')} Bevelhebber: <b>${q.cmd === app.data.me.id ? 'jij' : esc(q.lead.name)}</b></p>`;
  return needLeader(app, q) ? `<div class="actions"><button class="btn primary" data-action="questLead">${icon('flag')} Kies jullie bevelhebber</button></div>` : '';
}
// het venster: één keer vanzelf na de aankondiging (leadNews in main.js), daarna via het kaartje
export function leadHtml(app) {
  const q = fieldOpen(app);
  if (!q) return '<p class="empty">Er is nu geen slag waarvoor je een bevelhebber kan kiezen.</p>';
  return `<h2>${icon('swords')} Wie leidt jullie leger?</h2>
    <p class="desc"><b>${K(q).name}</b> begint ${day(q.startAt)} (over ${timer(q.startAt)}). Eén speler bestuurt dan het leger van de hele clan. Beslis het nu al, zodat die zich kan vrijmaken.</p>
    ${leadButtons(app, q)}
    <p class="small muted">${q.cmd ? `Nu leidt <b>${q.cmd === app.data.me.id ? 'jij' : esc(q.lead.name)}</b> het leger. Iemand anders kiezen kan tot de slag begint.` : `Elk clanlid mag kiezen, en veranderen kan tot de slag begint. ${leadElse(q)}`}</p>
    <div class="actions"><button class="btn" data-action="questGo" data-id="${q.id}">${icon('map')} Naar het veld</button><button class="btn ghost" data-action="closeModal">${q.cmd ? 'Sluiten' : 'Later beslissen'}</button></div>`;
}

function watchHtml(app) {
  const b = (app.data.battles || []).find((x) => x.kind === 'valley' && x.status !== 'done');
  return b ? `<div class="actions"><button class="btn primary big" data-action="battleGo" data-id="${b.id}">${icon(b.watch ? 'play' : 'swords')} ${b.watch ? 'Live meekijken' : 'Naar de slag'}</button></div>` : '';
}

// ---------- venster: karavaan of troepen sturen ----------

const unitRows = (app, live, list) => list.map((k) => `<div class="sendrow"><img src="${unitThumb(k, app.data.team.color)}" alt=""><div><b>${UNITS[k].name}</b><div class="small muted">${fmt(live.units[k])} thuis</div></div>
  <input class="num" type="number" min="0" max="${live.units[k]}" value="0" data-send-unit="${k}"><button class="btn small" data-action="sendall" data-unit="${k}" data-n="${live.units[k]}">alle</button></div>`).join('');
const go = (kind, text, cls = 'primary') => `<div id="sendSummary" class="summary"></div><div class="actions"><button class="btn ${cls} big" data-action="dosend" data-kind="${kind}">${text}</button></div>`;
const have = (live, not) => MARCH_UNITS.filter((k) => live.units[k] > 0 && !not.includes(k));
const allBtn = `<div class="actions recall-quick"><button class="btn small" data-action="sendWhole">${icon('check')} Heel mijn leger</button></div>`;

export function questSendHtml(app, live, target) {
  const q = questById(app, target.id);
  if (!q) return '<p class="empty">Deze uitdaging is voorbij.</p>';
  if (q.kind === 'site') {
    const L = bLevel(live, 'market'); const cap = siteShip(L, live.tech, live.buffs); const g = q.got;
    if (!L) return `<h2>${icon('cart')} ${K(q).name}</h2><p class="req">Je hebt een markt nodig om karavanen te sturen.</p>`;
    const wait = siteWaitText(app, q);
    if (wait) return `<h2>${icon('cart')} ${K(q).name}</h2><p class="req">${icon('hourglass')} ${wait}</p>`;
    return `<h2>${icon('cart')} Karavaan naar ${K(q).name}</h2><p class="desc">Naar het bouwwerk laadt je karavaan <b>dubbel zoveel</b> als anders. Je kan er één per ${GAP} uur sturen. Niemand kan ze onderweg tegenhouden.</p>
      ${cargoBox(cap)}<div class="actions recall-quick"><button class="btn small" data-action="questFill" data-cap="${cap}">${icon('scales')} Vul de karavaan</button></div>
      ${RES.map((r) => { const left = Math.max(0, q.need - (g[r] || 0)); const max = Math.min(Math.floor(live.res[r]), left);
    return `<div class="sendrow"><img src="${ICON[r]}" alt=""><div><b>${RES_NAMES[r]}</b><div class="small muted">${left ? `nog ${fmt(left)} nodig · ${fmt(live.res[r])} beschikbaar` : 'klaar: niets meer nodig'}</div></div>
        <input class="num" type="number" min="0" value="0" data-send-res="${r}" max="${max}" ${max ? '' : 'disabled'}>${maxBtn(r, !max)}</div>`; }).join('')}
      ${go('trade', 'Vertrekken')}`;
  }
  const list = have(live, q.kind === 'field' ? QUEST.field.noUnits : ['noble']);
  const none = '<p class="req">Je hebt geen troepen thuis.</p>';
  if (q.kind === 'field') {
    return `<h2>${icon('swords')} Troepen voor ${K(q).name}</h2><p class="desc">Ze wachten op het veld tot de slag begint. Tot dan kan je ze terughalen. <b>De verliezen zijn echt</b>, en wie op het veld staat, verdedigt je stad niet.</p>
      ${list.length ? allBtn + unitRows(app, live, list) + go('support', 'Naar het veld') : none}`;
  }
  return `<h2>${icon('swords')} ${K(q).name} aanvallen</h2><p class="desc">Nog <b>${fmt(countUnits(q.units))}</b> wachters. Win je niet, dan blijven de wachters die je versloeg toch weg: je clanleden kunnen het afmaken.</p>
    ${list.length ? allBtn + unitRows(app, live, list) + go('attack', 'Aanvallen', 'danger') : none}`;
}

export function questSummaryHtml(app, live, target, units, res) {
  const me = app.data.town; const now = app.now(); const ws = app.data.world.speed; const off = app.offset || 0;
  const road = buffMult(live.buffs, 'roads'); const n = countUnits(units);
  const power = () => `<span>${icon('people')} Troepen <b>${fmt(n)}</b></span><span>${icon('swords')} Aanvalskracht <b>${fmt(attackPower(units, bLevel(live, 'smithy'), live.tech || null).total)}</b></span>`;
  const q = questById(app, target.id); if (!q) return '';
  if (q.kind === 'site') {
    if (!sum(res)) return '<span class="muted">Kies wat je wil sturen.</span>';
    const sp = MARKET.merchantSpeed * road;
    const ms = Math.max(10000, (Math.hypot(q.x - me.x, q.y - me.y) / sp) * 3600000 / ws);
    return `<span>${icon('clock')} Aankomst <b>${clockTime(now + ms - off)}</b> (over ${fmtDuration(ms)})</span>
      ${now + ms > q.endAt ? '<span class="req">Te laat: ze zou pas na het einde aankomen.</span>' : ''}`;
  }
  if (!n) return '<span class="muted">Kies je troepen.</span>';
  const sp = slowestSpeed(units, live.tech || null) * road;
  if (q.kind === 'field') {
    const ms = Math.max(10000, (Math.hypot(q.x - me.x, q.y - me.y) / sp) * 3600000 / ws); const late = now + ms > q.startAt;
    const left = MARCH_UNITS.reduce((a, k) => a + (live.units[k] || 0), 0) - n;
    return `<span>${icon('clock')} Op het veld <b>${clockTime(now + ms - off)}</b> (over ${fmtDuration(ms)})</span>${power()}<span>${icon('castle')} Blijven thuis <b>${fmt(left)}</b></span>
      ${late ? `<span class="req">Te laat: de slag begint ${clockTime(q.startAt - off)}.</span>` : ''}`;
  }
  const p = q.dep ? chasePlan({ fx: q.from.x, fy: q.from.y, tx: q.to.x, ty: q.to.y, dep: q.dep, arr: q.arr }, me, sp, now, ws) : null;
  if (!p) return '<span class="req">Te laat: dit leger haalt de karavaan niet meer in voor ze aan de overkant is.</span>';
  return `<span>${icon('clock')} Je haalt haar in <b>${clockTime(p.at - off)}</b> (over ${fmtDuration(p.at - now)})</span>${power()}`;
}

// ---------- rapporten ----------

const rows = (u, l) => Object.keys(u || {}).filter((k) => u[k] && UNITS[k]).map((k) => [k, u[k], (l || {})[k] || 0]);
export function questReportHtml(r, replayBtn) {
  const d = r.data; const when = `<p class="small muted">${new Date(r.created_at).toLocaleString('nl-BE')}${d.live ? ' · zelf bestuurd' : ''}</p>`;
  const head = (win, t) => `<p class="outcome ${win ? 'win' : 'lose'}">${t}</p>${when}`;
  if (d.q === 'gone') return `<p class="outcome">${icon('cart')} Te laat</p>${when}<p>${esc(d.text)}</p>`;
  if (d.q === 'share') return `${head(true, 'Jouw deel van de lading')}<p><b>${esc(d.winner)}</b> versloeg de laatste wachters van de Koninklijke Karavaan. Voor de wachters die jij versloeg, krijg je dit deel van de lading. Een karavaan brengt het naar je stad.</p>${costHtml(d.res)}`;
  const healed = d.healed ? `<p class="small">${icon('star')} ${healedText(d.healed, esc(d.healed.side ? (d.defender || {}).name : (d.attacker || {}).name))}</p>` : '';
  if (d.q === 'convoy') {
    return `${head(d.attWins, d.attWins ? 'De karavaan is verslagen!' : `${fmt(countUnits(d.defLost))} wachters verslagen`)}${replayBtn(d.replay, r.created_at)}
      <p>${d.attWins ? `Je gaf de laatste klap: je clan wint de buff <b>${BUFFS[d.buff].name}</b> (${BUFFS[d.buff].short}).` : `Er zijn nog <b>${fmt(d.left)}</b> wachters over. Ze worden niet aangevuld: je clanleden kunnen het afmaken.`}</p>
      <h3>Jouw leger</h3>${unitTable(rows(d.attUnits, d.attLost), '#d64545')}<h3>De Koninklijke Wacht</h3>${unitTable(rows(d.defUnits, d.defLost), '#b8860b')}${healed}
      ${d.loot && sum(d.loot) ? `<h3>Jouw deel van de lading</h3>${costHtml(d.loot)}` : ''}`;
  }
  if (d.q === 'valley') {
    return `${head(d.win, d.win ? 'Overwinning!' : 'Nederlaag')}
      <p>${d.fled ? (d.fled === 'me' ? `${esc(d.cmd)} blies de aftocht. ` : `${esc(d.foeCmd)} (${esc(d.foe)}) blies de aftocht. `) : ''}${d.win ? `Je clan wint de buff <b>${BUFFS[d.buff].name}</b> (${BUFFS[d.buff].short}).` : `${esc(d.foe)} wint de buff <b>${BUFFS[d.buff].name}</b>.`} Wie overleefde, is op weg naar huis.</p>
      <h3>${icon('shield')} Jouw troepen</h3>${unitTable(rows(d.mine.units, d.mine.lost), '#3f7fd9')}
      <h3>Leger van ${esc(d.clan)} <span class="muted small">(bevel: ${esc(d.cmd)})</span></h3>${unitTable(rows(d.units, d.lost), '#3f7fd9')}
      <h3>Leger van ${esc(d.foe)} <span class="muted small">(bevel: ${esc(d.foeCmd)})</span></h3>${unitTable(rows(d.foeUnits, d.foeLost), '#d64545')}`;
  }
  return `<p>${esc(d.text || '')}</p>`;
}

export const shipBuffNote = (live) => (hasBuff(live.buffs, 'ship') ? ` (+${Math.round((BUFFS.ship.mult - 1) * 100)}% dankzij ${BUFFS.ship.name})` : '');
