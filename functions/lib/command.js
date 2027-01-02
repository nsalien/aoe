// Zelf besturen aantrekkelijk maken: kiezen bij het vertrek of in de laatste minuten voor de aankomst (COMMAND.choiceMs), en na elke
// zelf gevoerde slag tonen wat de automatische berekening ervan gemaakt had. (Slagen tussen spelers: steden, open veld, heuvelstad;
// de vergelijking staat ook bij een roverskamp.) Bij aankomst begint de slag meteen: er wordt op niemand gewacht.
import { resolveBattle, tendWounded, countUnits } from '../../public/shared/battle.js';
import { eliteUsed } from '../../public/shared/fieldbattle.js';

const pick = (v) => (v === 'manual' || v === 'auto' ? v : null);

// Het leger is er: wie bestuurt zelf? { att, def } = 'manual' of 'auto' per kant, of null = niemand, dus meteen automatisch. Enkel wie
// online is én koos om zelf te besturen, telt; de computer leidt de andere kant (overnemen kan tijdens de slag).
export function preChoice(attOn, attPick, defOn, defPick) {
  const att = attOn && pick(attPick) === 'manual' ? 'manual' : 'auto';
  const def = defOn && pick(defPick) === 'manual' ? 'manual' : 'auto';
  return att === 'manual' || def === 'manual' ? { att, def } : null;
}

// Aanval op de heuvelstad: marches.def_mode = 'manual:12', de keuze van koning 12. Is er bij aankomst een andere koning, dan telt ze niet.
export function kingPick(v, player) {
  const [mode, p] = String(v || '').split(':');
  return player && Number(p) === player ? pick(mode) : null;
}

// Kiezen zolang het leger onderweg is (null = keuze ongedaan maken): de aanvaller voor zijn aanval, wie een leger tegemoet gaat voor die
// open veldslag, de verdediger voor een aanval op zijn stad en de koning voor een aanval op de heuvelstad. false = al aangekomen of niet van hem.
export async function setMarchMode(db, playerId, marchId, mode) {
  const m = pick(mode);
  let r = await db.prepare("UPDATE marches SET pref_mode = ? WHERE id = ? AND player_id = ? AND status = 'out' AND kind IN ('attack', 'intercept')")
    .bind(m, marchId, playerId).run();
  if (r.meta.changes) return true;
  r = await db.prepare("UPDATE marches SET def_mode = ? WHERE id = ? AND status = 'out' AND kind = 'attack' AND target_kind = 'town' AND target_id = (SELECT id FROM towns WHERE player_id = ?)")
    .bind(m, marchId, playerId).run();
  if (r.meta.changes) return true;
  r = await db.prepare("UPDATE marches SET def_mode = ? WHERE id = ? AND status = 'out' AND kind = 'attack' AND target_kind = 'hill' AND target_id = (SELECT id FROM hills WHERE id = marches.target_id AND status = 'active' AND holder_player = ?)")
    .bind(m && `${m}:${playerId}`, marchId, playerId).run();
  return !!r.meta.changes;
}

// Een live slag die tot het einde gevochten werd: de legers bij het begin en wie zelf het bevel voerde (zie finishBattle).
// Een verlaten slag werd deels uitgerekend: daar valt niets te vergelijken.
export function paperOf(state, b, abandoned) {
  if (abandoned || !state.meta || !state.meta.defInit) return null;
  return {
    att: state.meta.attInit, groups: Object.entries(state.meta.defInit).map(([key, units]) => ({ key, units: { ...units } })),
    cmd: [b.att_mode === 'manual', b.def_mode === 'manual'], elite: eliteUsed(state),
  };
}

// Wat had de automatische slag van precies dezelfde legers gemaakt? ctx = de verdediging (muur, torens, smidse, onderzoek) zoals
// attackTown, fieldClash, attackHill en attackCamp ze aan resolveBattle geven, heal = de priesters van beide kanten.
export function onPaper(override, ctx, heal) {
  const p = override && override.paper;
  if (!p) return null;
  const b = tendWounded(resolveBattle({ ...ctx, attUnits: p.att, groups: p.groups }), heal);
  const defLost = {};
  for (const g of b.groupsLost) for (const k of Object.keys(g.units)) if (g.units[k] > 0) defLost[k] = (defLost[k] || 0) + g.units[k];
  return { attWins: !!b.attWins, attLost: b.attLost, defLost, cmd: p.cmd, ...(p.elite ? { elite: p.elite } : {}) };
}

// Tellers voor de staat van dienst van wie zelf het bevel voerde (players.stats, zie stats.js). Een aftocht telt niet: anders
// 'spaart' wie meteen omkeert zijn hele leger.
// (lost = hoeveel soldaten zijn kant in het echt verloor)
export function cmdTally(override, paper, side, won, lost) {
  if (!paper || !paper.cmd[side] || override.retreat || override.dretreat) return {};
  return { cmd: 1, cmdWon: won ? 1 : 0, cmdPaper: countUnits(side ? paper.defLost : paper.attLost), cmdLost: lost };
}

// de staat van dienst voor de browser: slagen zelf gevoerd, gewonnen, en soldaten verloren op papier en in het echt
export const cmdRecord = (st) => (st && st.cmd > 0 ? { n: st.cmd, won: st.cmdWon, paper: st.cmdPaper, lost: st.cmdLost } : null);
