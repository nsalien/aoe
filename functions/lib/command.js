// Zelf besturen aantrekkelijk maken: vooraf kiezen, een leger dat voor de poort op zijn bevelhebber wacht, en na elke zelf
// gevoerde slag tonen wat de automatische berekening ervan gemaakt had. (Slagen tussen spelers: steden, open veld, heuvelstad;
// de vergelijking staat ook bij een roverskamp.)
import { resolveBattle, tendWounded, countUnits } from '../../public/shared/battle.js';

const pick = (v) => (v === 'manual' || v === 'auto' ? v : null);

// Wat koos elke kant vooraf (enkel wie online is, telt)? { att, def, ready }: ready = niemand hoeft nog te kiezen.
// null = niemand bestuurt zelf en niemand hoeft nog te kiezen: meteen automatisch.
export function preChoice(attOn, attPick, defOn, defPick) {
  const att = attOn ? pick(attPick) : null;
  const def = defOn ? pick(defPick) : null;
  const ready = (!attOn || !!att) && (!defOn || !!def);
  if (ready && att !== 'manual' && def !== 'manual') return null;
  return { att, def, ready };
}

// Een live slag die tot het einde gevochten werd: de legers bij het begin en wie zelf het bevel voerde (zie finishBattle).
// Een verlaten slag werd deels uitgerekend: daar valt niets te vergelijken.
export function paperOf(state, b, abandoned) {
  if (abandoned || !state.meta || !state.meta.defInit) return null;
  return {
    att: state.meta.attInit, groups: Object.entries(state.meta.defInit).map(([key, units]) => ({ key, units: { ...units } })),
    cmd: [b.att_mode === 'manual', b.def_mode === 'manual'],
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
  return { attWins: !!b.attWins, attLost: b.attLost, defLost, cmd: p.cmd };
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
