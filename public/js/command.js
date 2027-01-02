// Zelf besturen: waarom het loont, en na de slag de vergelijking met de automatische berekening (keuzevenster, aftelbalk,
// verzendvenster, eindscherm, rapport en ranglijst). De cijfers komen van de server (functions/lib/command.js):
//   paper = { attWins, attLost, defLost, cmd: [aanvaller, verdediger] }  wat de berekening van dezelfde slag gemaakt had
//   cmd   = { n, won, paper, lost }  jouw staat van dienst: slagen zelf bestuurd, gewonnen, soldaten verloren op papier en in het echt
// Eerlijk blijven: valt de vergelijking tegen, dan staat dat er ook (met een tip).
import { COMMAND, UPGRADES, unitLow, eliteOf, unitValue } from '../shared/rules.js';
import { countUnits } from '../shared/battle.js';
import { icon } from './icons.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('nl-BE');
const men = (n) => `${fmt(n)} ${n === 1 ? 'soldaat' : 'soldaten'}`;
export const CHOICE_MIN = COMMAND.choiceMs / 60000;
export const BTN_SELF = 'Zelf besturen';

// Gemeten op 28/12 met het thuisvoordeel (FB.home en FB.grit in fieldbattle.js), computer tegen computer, 132 slagen om een stad: een
// aanvaller die live wint, verliest 47% waar de berekening 76% zegt, een verdediger 45-52% waar ze 59-78% zegt. (Open veld: ±de helft.)
export const WHY = 'Wie zelf bestuurt en wint, verliest gemiddeld <b>een derde minder soldaten</b> dan in de automatische berekening.';

// 'Jij als bevelhebber: 6 slagen, 4 gewonnen, 87 soldaten gespaard' (of '' als je er nog geen bestuurde)
export function recordHtml(cmd) {
  if (!cmd || !(cmd.n > 0)) return '';
  const saved = cmd.paper - cmd.lost;
  return `Jij als bevelhebber: <b>${cmd.n} ${cmd.n === 1 ? 'slag' : 'slagen'}</b>, ${cmd.won} gewonnen${saved > 0 ? `, <b>${men(saved)} gespaard</b> tegenover de berekening` : ''}.`;
}

// waarom zelf besturen? (in het keuzevenster) first = nog nooit gedaan
export function whyHtml(cmd) {
  const rec = recordHtml(cmd);
  return `<div class="cmd-why">${icon('flag')}<span>${rec ? `${rec} ` : ''}${WHY} Je kan het bevel tijdens de slag altijd aan de computer geven.</span></div>`;
}

// Je elite-upgrade bij de keuze 'zelf besturen of automatisch' (mode = null: nog niet gekozen). '' als je er (nog) geen hebt.
export function eliteNote(tech, mode = null) {
  const U = UPGRADES[eliteOf(tech)];
  if (!U) return '';
  const unit = unitLow(U.unit);
  return `<p class="small elite-note${mode === 'auto' ? ' off' : ''}">${icon('star')} <span>${mode === 'auto' ? `Zo laat je <b>${U.name}</b> (${unit}, ${U.gain}) liggen: je elite-upgrade werkt enkel als je zelf bestuurt.`
    : mode === 'manual' ? `<b>${U.name}</b> vecht mee: ${unit}, ${U.gain}.` : `Bestuur je zelf, dan vecht je elite-upgrade <b>${U.name}</b> mee (${unit}, ${U.gain}).`}</span></p>`;
}

// welke elite-upgrades speelden mee in een live slag? elite = [aanvaller, verdediger] (ids of null), side = jouw kant
export function eliteUsedHtml(elite, side) {
  if (!elite) return '';
  const row = (id, who) => (UPGRADES[id] ? `<div>${icon('star')} ${who} <b>${UPGRADES[id].name}</b> (${unitLow(UPGRADES[id].unit)})</div>` : '');
  const t = row(elite[side], 'Jouw elite-upgrade:') + row(elite[1 - side], 'Elite-upgrade van de tegenstander:');
  return t ? `<div class="small elite-used">${t}</div>` : '';
}

const TIPS = {
  att: [
    'hou je schutters en voetvolk buiten bereik van de muur tot je rammen een bres sloegen.',
    'kies met de knop Alles je hele leger en geef Stormloop zodra de bres open is.',
    'zet voetvolk met een schild in Schilddak als het onder vuur naar de muur loopt.',
  ],
  def: [
    'zet je schutters op de muur aan de kant waar de vijand staat.',
    'doe een uitval met ruiters op de rammen: zonder rammen komt de vijand amper binnen.',
    'zet je voetvolk klaar achter de poort die de vijand ramt.',
  ],
  field: [
    'laat je voetvolk het gevecht aangaan en val met je ruiters in de flank of in de rug: dat breekt hun moed.',
    'zet speerdragers tegenover de ruiters van de vijand en hou je schutters achter je voetvolk.',
    'val niet met alles tegelijk op één regiment aan: wie omsingeld wordt, vlucht het eerst.',
  ],
};
// elke slag dezelfde tip (het venster wordt vaker getekend)
const tipOf = (kind, side, n) => { const l = kind === 'field' ? TIPS.field : side ? TIPS.def : TIPS.att; return l[n % l.length]; };

// De vergelijking na een live slag (of na een slag die je zelf overspeelde).
// o = { paper, side: 0 aanvaller / 1 verdediger, units: { soort: n } van die kant, lost: idem verloren, won, kind,
//       self: jij voerde het bevel, retreat: jij blies de aftocht, who: naam (rapport van een clanlid) }
export function paperHtml(o) {
  const p = o.paper;
  if (!p) return '';
  const pl = o.side ? p.defLost : p.attLost;
  if (!pl) return '';
  const n = countUnits(o.units); const a = countUnits(pl); const b = countUnits(o.lost);
  if (!(n > 0)) return '';
  const pWon = o.side ? !p.attWins : !!p.attWins;
  const saved = a - b;
  const worth = unitValue(pl) - unitValue(o.lost || {});
  const you = o.who ? esc(o.who) : 'Je';
  const cell = (won, lost, best) => `<td class="${best ? 'best' : ''}"><b class="${won ? 'w' : 'l'}">${won ? 'Gewonnen' : 'Verloren'}</b><span>${fmt(lost)} van ${fmt(n)} gesneuveld</span></td>`;
  const better = o.won !== pWon ? o.won : saved > 0;
  const kept = saved > 0 ? `${you} spaarde <b>${men(saved)}</b>${worth >= 50 ? ` (±${fmt(Math.round(worth / 10) * 10)} grondstoffen waard)` : ''}` : '';
  let txt;
  if (o.retreat) txt = `${you} blies de aftocht${saved > 0 ? ` en redde zo <b>${men(saved)}</b>` : ''}.`;
  else if (o.won && !pWon) txt = `Automatisch was deze slag <b>verloren</b>${kept ? `. ${kept}` : ''}. ${o.self ? 'Jouw bevel maakte het verschil!' : ''}`;
  else if (!o.won && pWon) txt = `Op papier was dit een overwinning${kept ? `, maar ${o.who ? kept : kept.replace(/^Je/, 'je')}` : ''}.${o.self ? ` Tip: ${tipOf(o.kind, o.side, a + b)}` : ''}`;
  else if (saved > 0) txt = `${kept}.`;
  else if (saved < 0) txt = `De berekening verloor er ${fmt(-saved)} minder.${o.self ? ` Tip: ${tipOf(o.kind, o.side, a + b)}` : ''}`;
  else txt = 'Even veel verliezen als de berekening.';
  if (!o.self && !o.who) txt += ' De computer leidde je troepen.';
  return `<div class="cmd-paper ${better ? 'good' : saved < 0 || (pWon && !o.won) ? 'bad' : ''}">
    <table><tr><th></th><th>Automatisch</th><th>${o.self ? (o.who ? esc(o.who) : 'Jij') : 'Live'}</th></tr>
      <tr><td>${icon('swords')}</td>${cell(pWon, a, !better && (saved < 0 || (pWon && !o.won)))}${cell(o.won, b, better)}</tr></table>
    <p>${txt}</p>${eliteUsedHtml(p.elite, o.side)}</div>`;
}

// keuze bij het vertrek: een aanval op een stad of de heuvelstad, of een leger tegemoet gaan
export function sendModeHtml(mode, target, tech = null) {
  const btn = (m, ic, tx) => `<button type="button" class="btn small ${mode === m ? 'primary' : ''}" data-action="sendMode" data-mode="${m}" aria-pressed="${mode === m}">${icon(ic)} ${tx}</button>`;
  const note = mode === 'manual'
    ? `${WHY} ${CHOICE_MIN} minuten vooraf krijg je een melding. De slag begint zodra je leger er is: ben je dan niet in het spel, dan verloopt ze automatisch.`
    : 'De slag wordt meteen uitgerekend. Veranderen kan nog zolang je leger onderweg is.';
  return `<div class="send-mode"><div class="sm-row"><b>Bij ${target === 'field' ? 'de ontmoeting' : 'aankomst'}</b>${btn('manual', 'flag', BTN_SELF)}${btn('auto', 'hourglass', 'Automatisch')}</div>
    <p class="small muted">${note}</p>${eliteNote(tech, mode)}</div>`;
}

// ranglijst: wie bestuurde zijn slagen het best? (enkel spelers die er al minstens één zelf bestuurden)
export function commandersHtml(players, me) {
  const list = players.filter((p) => p.cmd).map((p) => ({ ...p, saved: p.cmd.paper - p.cmd.lost })).sort((a, b) => b.saved - a.saved || b.cmd.won - a.cmd.won);
  const head = `<h3>${icon('flag')} Veldheren</h3>`;
  if (!list.length) return `${head}<p class="small muted">Nog niemand bestuurde dit seizoen een slag tegen een andere stad. Wie wordt de eerste veldheer? Kies <b>${BTN_SELF}</b> als je aanvalt of aangevallen wordt.</p>`;
  return `${head}<div class="lb-wrap"><table class="lb"><tr><th>#</th><th>Veldheer</th><th class="n">Slagen</th><th class="n">Gewonnen</th><th class="n">Gespaard</th></tr>
    ${list.map((p, i) => `<tr class="${p.name === me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(p.name)}</td><td class="n">${p.cmd.n}</td><td class="n">${p.cmd.won}</td><td class="n"><b>${p.saved > 0 ? '+' : p.saved < 0 ? '−' : ''}${fmt(Math.abs(p.saved))}</b></td></tr>`).join('')}</table></div>
    <p class="small muted">Slagen om een stad, in open veld of om de heuvelstad die iemand zelf bestuurde. Gespaard = soldaten minder verloren dan in de automatische berekening van dezelfde slag. Wie de aftocht blaast, telt niet mee.</p>`;
}
