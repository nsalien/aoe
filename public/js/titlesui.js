// Titels in de browser (public/shared/titles.js, functions/lib/titles.js): het venster Titels met de erelijst, het kaartje in het
// stadsoverzicht, en de titel achter een naam. /state geeft me.title, me.titles ({ sleutel: moment }) en me.titleSeen.
import { TITLES, TITLE_GROUPS, CIV_PARTS, civTitles, civDone, isLegend, titleName, titleAfter } from '../shared/titles.js';
import { CIV_IDS } from '../shared/rules.js';
import { icon } from './icons.js';
import { esc, fmt, civEmblem, civName, armySummary } from './ui.js';

// achter een naam in een lijst of paneel (leeg als er geen titel gekozen is)
export const titleTag = (id) => (TITLES[id] ? ` <span class="ttl-tag${isLegend(id) ? ' legend' : ''}">${esc(titleAfter(id))}</span>` : '');

const mine = (app) => (app.data && app.data.me && app.data.me.titles) || {};
// titels die de speler nog niet bekeek (nieuwste eerst)
export const newTitles = (me) => Object.entries((me && me.titles) || {}).filter(([id, at]) => TITLES[id] && at > (me.titleSeen || 0)).sort((a, b) => b[1] - a[1]).map(([id]) => id);

const plate = (town, name, id) => `<span class="ttl-plate${isLegend(id) ? ' legend' : ''}"><b>${esc(town)}</b><small>${esc(name)}${TITLES[id] ? ` - ${esc(titleAfter(id))}` : ''}</small></span>`;

// stadsoverzicht: welke titel draag je, en hoeveel heb je er
export function titleCardHtml(app) {
  const me = app.data.me || {}; const n = Object.keys(mine(app)).filter((id) => TITLES[id]).length; const fresh = newTitles(me).length;
  return `<div class="card ttl-card${isLegend(me.title) ? ' legend' : ''}"><span class="grow"><b>${icon('medal')} ${TITLES[me.title] ? esc(titleName(me.title)) : 'Nog geen titel gekozen'}</b>
    <small>${n ? `Je verdiende ${n} titel${n === 1 ? '' : 's'}.${me.title ? '' : ' Kies er een: iedereen ziet ze op de kaart.'}` : 'Verdien titels met wat je doet en toon ze op de kaart.'}</small></span>
    <button class="btn small${fresh ? ' primary' : ''}" data-action="titles">Titels${fresh ? ` (${fresh} nieuw)` : ''}</button></div>`;
}

const dateTxt = (t) => new Date(t).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric' });
const monthTxt = (t) => new Date(t).toLocaleDateString('nl-BE', { month: 'long', year: 'numeric' });

function titleRow(app, d, id) {
  const T = TITLES[id]; const got = d.titles[id]; const p = d.prog[id];
  const others = d.players.filter((x) => x.ids.includes(id) && x.name !== app.data.me.name);
  const u = T.unit || 1;
  const when = got ? (got.s && got.s.length ? got.s.map(monthTxt).join(', ') : dateTxt(got.at)) : '';
  return `<div class="ttl${T.legend ? ' legend' : ''}${T.civ ? ' civ' : ''}${got ? ' got' : ''}${d.title === id ? ' on' : ''}">
    <span class="ttl-ic">${T.civ ? civEmblem(T.civ, 24) : icon(T.icon)}</span>
    <div class="grow"><b>${esc(T.name)}</b>${got && got.n > 1 ? ` <span class="ttl-n">${got.n}×</span>` : ''}${got && got.at > d.seen ? ' <span class="ttl-new">nieuw</span>' : ''}
      <p>${T.desc}</p>
      ${!got && (T.stat || p != null) ? `<div class="ttl-bar"><i style="width:${Math.round(((p || 0) / T.goal) * 100)}%"></i><span>${fmt(Math.floor((p || 0) / u))} / ${fmt(T.goal / u)}</span></div>` : ''}
      ${got || others.length ? `<small>${got ? `Verdiend: ${when}` : ''}${got && others.length ? ' · ' : ''}${others.length ? `${got ? 'ook van' : 'Al van'} ${others.map((x) => esc(x.name)).join(', ')}` : ''}</small>` : ''}</div>
    ${got ? `<button class="btn small${d.title === id ? '' : ' primary'}" data-action="titlePick" data-id="${d.title === id ? '' : id}">${d.title === id ? 'Afleggen' : 'Dragen'}</button>` : ''}</div>`;
}

function hallHtml(d) {
  if (!d.seasons.length) return '<p class="small muted">Nog geen afgesloten seizoen. Wie bij de afsluiting ergens eerste staat, komt hier voor altijd in te staan.</p>';
  return d.seasons.map((s, i) => `<details class="hall" ${i ? '' : 'open'}><summary>${icon('scroll')} <b>${monthTxt(s.start)}${monthTxt(s.start) === monthTxt(s.end) ? '' : ` tot ${monthTxt(s.end)}`}</b> · ${s.winner ? `gewonnen door ${esc(s.winner)}` : 'zonder winnaar'}</summary>
    <div class="hall-l">${Object.entries(s.titles).filter(([id]) => TITLES[id]).sort((a, b) => isLegend(b[0]) - isLegend(a[0])).map(([id, names]) => `<div${isLegend(id) ? ' class="legend"' : ''}>${icon(TITLES[id].icon)} <b>${esc(titleName(id))}</b><span>${names.map(esc).join(', ')}</span></div>`).join('')}</div></details>`).join('');
}

// het venster: d = GET /titles
export function titlesHtml(app, d) {
  const ids = Object.keys(TITLES); const got = ids.filter((id) => d.titles[id]);
  // de titels van je eigen volk, met hoe ver je bent (uit je stad van nu)
  const live = app.live; const civ = live && live.civ;
  if (civ) {
    const army = Object.fromEntries(armySummary(live, app.data).map((r) => [r.k, r.total]));
    for (const p of CIV_PARTS) if ((TITLES[`v_${civ}_${p}`] || {}).goal) d.prog[`v_${civ}_${p}`] = Math.min(TITLES[`v_${civ}_${p}`].goal, civDone(p, live, army));
  }
  const own = civ ? civTitles(civ).filter((id) => !d.titles[id]) : [];
  const others = CIV_IDS.filter((c) => c !== civ);
  return `<h2>${icon('medal')} Titels</h2>
    <p class="desc">Verdien titels met wat je doet en kies er één om te dragen. Iedereen ziet ze achter je naam: op de wereldkaart, in de clan en in de ranglijst.</p>
    <div class="ttl-now">${plate(app.data.town.name, app.data.me.name, d.title)}<span class="small muted">${got.length ? `Zo zien anderen je op de kaart. Je verdiende <b>${got.length}</b> van de ${ids.length} titels.` : `Je hebt nog geen titel. Er zijn er ${ids.length} te verdienen.`}</span></div>
    ${d.on ? '' : '<p class="req">Dit is een versnelde testwereld: hier verdien je geen titels.</p>'}
    ${got.length ? `<h3>Jouw titels</h3><div class="ttl-list">${got.sort((a, b) => isLegend(b) - isLegend(a) || d.titles[b].at - d.titles[a].at).map((id) => titleRow(app, d, id)).join('')}</div>` : ''}
    ${own.length ? `<h3>${civEmblem(civ, 20)} Enkel voor jouw volk: ${civName(civ)}</h3><p class="small muted" style="margin:0 0 6px">Elk volk heeft vier eigen titels. Je verdient ze enkel als je dat volk speelt.</p>
      <div class="ttl-list">${own.map((id) => titleRow(app, d, id)).join('')}</div>` : ''}
    ${Object.entries(TITLE_GROUPS).filter(([g]) => g !== 'civ').map(([g, name]) => [g, name, ids.filter((id) => TITLES[id].g === g && !d.titles[id])]).filter(([, , left]) => left.length).map(([g, name, left]) => `<h3>${name}</h3>${g === 'legend' ? '<p class="small muted" style="margin:0 0 6px">Heel uitzonderlijk. Wie er een draagt, krijgt een gouden naambord op de kaart.</p>' : ''}${g === 'season' ? '<p class="small muted" style="margin:0 0 6px">Deze krijg je als het seizoen wordt afgesloten. Staan er twee gelijk, dan krijgen ze de titel allebei.</p>' : ''}
      <div class="ttl-list">${left.map((id) => titleRow(app, d, id)).join('')}</div>`).join('')}
    <h3>Titels van de andere volkeren</h3><p class="small muted" style="margin:0 0 6px">Misschien speel je volgend seizoen een van deze volkeren.</p>
    ${others.map((c) => `<details class="hall"><summary>${civEmblem(c, 18)} <b>${civName(c)}</b></summary><div class="ttl-list" style="margin-top:8px">${civTitles(c).filter((id) => !d.titles[id]).map((id) => titleRow(app, d, id)).join('') || '<p class="small muted">Die heb je allemaal.</p>'}</div></details>`).join('')}
    <h3>${icon('trophy')} Erelijst</h3>${hallHtml(d)}
    <p class="small muted">${d.login ? `Je account <b>${esc(d.login)}</b> en je titels blijven in elk nieuw seizoen bestaan. Je meldt je dan aan met dezelfde login en kiest opnieuw hoe je in het spel heet en hoe je stad heet.` : ''}</p>`;
}
