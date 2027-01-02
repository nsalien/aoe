// De foto van een geslaagde verkenning (docs/verkennen.md): de opbouw van een stad op dat moment, klein bewaard in het rapport (±3 kB).
//
// photoState (server) kiest wat er op de foto staat: enkel wat je van buitenaf kan zien. Geen soldaten, dorpelingen, voorraad, bronnen, groepen in
// het gebied of het barbarenkamp, en ook niet wanneer iets klaar is (van een bouwwerf enkel hoe ver ze staat).
// photoTown (browser) maakt er weer een toestand van waarmee de gewone stadsweergave ze tekent (PhotoTown in public/js/photo.js).
import { territory } from './territory.js';
import { isPlaced } from './sim.js';

export function photoState(s, id, color = null) {
  const T = s.terr || {};
  const p = {
    v: 1, t: s.t, seed: id, civ: s.civ || null, color: color || null,
    b: s.buildings.filter((b) => isPlaced(b) || b.type === 'wall').map((b) => [b.id, b.type, b.level, b.x ?? null, b.y ?? null, b.r || 0]),
    j: (s.builds || []).map((j) => [j.bid, j.to, Math.round(Math.max(0, Math.min(1, (s.t - j.start) / Math.max(1, j.end - j.start))) * 100)]),
    w: s.walls || [], g: s.gates || [], boats: s.boats || 0, cl: T.cl || [], lots: T.lots || [],
  };
  if (s.rub) p.rub = s.rub;
  if (s.wq && s.wq.l.length) p.wq = { at: s.wq.at, l: s.wq.l.map((q) => ({ t: q.t, ms: q.ms, ...(q.g ? { g: 1 } : {}) })) };
  return p;
}

export function photoTown(p) {
  const terr = territory(p.seed);
  const none = (list, v) => Object.fromEntries(list.map((d) => [d.id, v]));
  return {
    t: p.t, civ: p.civ, buildings: p.b.map(([id, type, level, x, y, r]) => ({ id, type, level, x, y, ...(r ? { r } : {}) })),
    builds: (p.j || []).map(([bid, to, pct]) => ({ bid, to, start: p.t - pct * 1e4, end: p.t + (100 - pct) * 1e4 })),
    walls: p.w, gates: p.g, ...(p.rub ? { rub: p.rub } : {}), ...(p.wq ? { wq: p.wq } : {}),
    villagers: { idle: 0, food: 0, wood: 0, stone: 0, gold: 0, fish: 0 }, units: {}, field: [], harvests: [], nodes: [], boats: p.boats || 0, boatJob: null, tech: {},
    // bronnen leeg, geen wild en geen kamp: daar zegt de foto niets over
    terr: { seed: p.seed, ex: '', cl: p.cl || [], lots: p.lots || [], dep: none(terr.deposits, 0), boar: none(terr.boars, Infinity), prey: {}, fights: [], camp: { down: Infinity, raid: null, next: null, raids: 0 } },
  };
}
