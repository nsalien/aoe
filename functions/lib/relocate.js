// Een clan naar een andere plek op de wereldkaart verplaatsen (beheer, of eenmalig via de cron-worker: ONE_OFF).
// De nieuwe plek is willekeurig, maar op bebouwbaar land en zo ver mogelijk van alle andere steden; de clanleden
// komen naast elkaar te staan, zoals bij de start. Legers die onderweg zijn, volgen de nieuwe plek (enkel de lijn
// op de kaart: aankomsttijden blijven gelijk). Het eigen gebied rond een stad hangt aan het stadsnummer en blijft.
import { generateTerrain, findSpot, isBuildable } from '../../public/shared/worldgen.js';
import { removePlayers } from './remove.js';
import { fixBlockedNoble, setLoyalty, makeVassal } from './vassal.js';
import { leaderMessage, mutateTown } from './game.js';
import { RES } from '../../public/shared/rules.js';
import { notifyPlayer, vapidKeys } from './push.js';
import { resizeSite, delayQuests } from './quest.js';
import { titlesFromReports } from './titles.js';
import { clearHideouts } from './xmas.js';

// team = id of naam van de clan
export async function relocateTeam(db, world, team, now, rnd = Math.random) {
  const t = await db.prepare(typeof team === 'number' ? 'SELECT id, name FROM teams WHERE id = ?' : 'SELECT id, name FROM teams WHERE name = ?').bind(team).first();
  if (!t || !world) return null;
  const towns = (await db.prepare('SELECT t.id, t.x, t.y, t.name, p.id AS pid, p.team_id FROM towns t JOIN players p ON p.id = t.player_id ORDER BY t.id').all()).results;
  const mine = towns.filter((x) => x.team_id === t.id);
  if (!mine.length) return null;
  const others = towns.filter((x) => x.team_id !== t.id);
  const camps = (await db.prepare('SELECT x, y FROM camps').all()).results;
  const terrain = generateTerrain(world.seed, world.size);
  const S = world.size;
  // kandidaten: bebouwbaar land, niet aan de rand, niet op een kamp; hoe ver ligt de dichtste andere stad?
  const cands = [];
  for (let y = 4; y < S - 4; y++) {
    for (let x = 4; x < S - 4; x++) {
      if (!isBuildable(terrain.tiles[y * S + x])) continue;
      if (camps.some((c) => Math.hypot(c.x - x, c.y - y) < 3)) continue;
      const d = others.length ? Math.min(...others.map((o) => Math.hypot(o.x - x, o.y - y))) : S;
      cands.push({ x, y, d });
    }
  }
  if (!cands.length) return null;
  const far = Math.max(...cands.map((c) => c.d));
  const pool = cands.filter((c) => c.d >= far * 0.8);
  const pick = pool[Math.floor(rnd() * pool.length) % pool.length];
  // de clanleden naast elkaar (minstens 4 tegels uit elkaar, zoals bij de start)
  const taken = [...others.map((o) => ({ x: o.x, y: o.y })), ...camps];
  const moved = [];
  for (const town of mine) {
    const spot = moved.length ? findSpot(terrain, pick.x, pick.y, taken, 4) : { x: pick.x, y: pick.y };
    if (!spot) continue;
    taken.push(spot);
    moved.push({ id: town.id, pid: town.pid, name: town.name, from: { x: town.x, y: town.y }, to: spot });
  }
  const st = [];
  for (const m of moved) {
    st.push(db.prepare('UPDATE towns SET x = ?, y = ? WHERE id = ?').bind(m.to.x, m.to.y, m.id));
    st.push(db.prepare('UPDATE marches SET from_x = ?, from_y = ? WHERE from_town = ?').bind(m.to.x, m.to.y, m.id));
    st.push(db.prepare("UPDATE marches SET to_x = ?, to_y = ? WHERE target_kind = 'town' AND target_id = ?").bind(m.to.x, m.to.y, m.id));
    const text = `Je clan ${t.name} kreeg een nieuwe plek op de wereldkaart: ${m.name} ligt nu op (${m.to.x}, ${m.to.y}), verder van de andere steden. Je stad zelf blijft zoals ze was.`;
    st.push(db.prepare('INSERT INTO reports (player_id, created_at, kind, title, data) VALUES (?, ?, ?, ?, ?)')
      .bind(m.pid, now, 'info', 'Je stad kreeg een nieuwe plek', JSON.stringify({ type: 'info', text })));
  }
  if (st.length) await db.batch(st);
  return { team: t.name, moved, dist: Math.round(pick.d * 10) / 10 };
}

// Iedereen iets laten weten: een bericht van de spelleider in het spel (chat en berichten), en een melding op elk toestel dat
// meldingen aan heeft (geen aparte soort: dit gaat naar alle toestellen).
export async function tellEveryone(db, { title, text }, now) {
  const players = await leaderMessage(db, `${title} ${text}`, now);
  const rows = (await db.prepare('SELECT DISTINCT s.player_id AS id FROM push_subs s JOIN players p ON p.id = s.player_id WHERE p.bot = 0 LIMIT 12').all()).results;
  let push = 0;
  if (rows.length) {
    const keys = await vapidKeys(db);
    for (const r of rows) push += await notifyPlayer(db, keys, r.id, { tag: 'spelleider', url: '/', title, body: text }, 12 * 3600);
  }
  return { players, push };
}

// Eenmalig (ONE_OFF): de voorraad van een speler rechtzetten na een vergissing. player = spelersnummer, add = { gold: 30000, food: -5000 }.
// Wat erbij komt, mag boven de opslag uitkomen; wat eraf gaat, stopt op 0. s.fixed (sleutels van de opdrachten) staat in dezelfde
// UPDATE als de voorraad: wordt de tik daarna onderbroken en opnieuw geprobeerd, dan gebeurt het toch geen tweede keer.
export async function fixRes(db, world, { player, add }, key, now) {
  const t = await db.prepare('SELECT id FROM towns WHERE player_id = ?').bind(player).first();
  if (!t || !world) return null;
  const { result } = await mutateTown(db, world, t.id, now, (s) => {
    if ((s.fixed || []).includes(key)) return { town: t.id, already: true };
    const before = {}; const after = {};
    for (const r of RES) {
      before[r] = Math.floor(s.res[r]);
      s.res[r] = Math.max(0, s.res[r] + (add[r] || 0));
      after[r] = Math.floor(s.res[r]);
    }
    s.fixed = [...(s.fixed || []), key];
    return { town: t.id, before, after };
  });
  return result;
}

// Eenmalige opdrachten (elk één keer, bijgehouden in config 'once:<key>'), uitgevoerd door de cron-worker.
// team = een clan verplaatsen; remove = spelers (naam van de speler of van zijn stad) uit het spel halen (remove.js).
// nobleFix = de trouw rechtzetten na een edelman die ten onrechte niets deed (fixBlockedNoble in vassal.js).
// setLoyalty = de trouw van een stad op een vaste waarde zetten (setLoyalty in vassal.js).
// vassal = een stad meteen vazal maken van een speler (makeVassal in vassal.js).
// tell = een bericht en een melding naar alle spelers (tellEveryone).
// titles = de titels van gevechten die al voorbij zijn, uit de rapporten (titlesFromReports in titles.js).
// quest = een aangekondigd bouwwerk aanpassen (resizeSite), questDelay = de clanuitdagingen later laten beginnen (delayQuests), beide in quest.js.
// res = grondstoffen bij of af voor één speler (fixRes).
// hideouts = de schuilplaatsen van het kerstverhaal van de kaart, voor clans die klaar zijn (clearHideouts in xmas.js).
// 25/11: de gebruiker vroeg de 2 spelers van de Rozenwacht weg te zetten (5 spelers zaten te dicht bij elkaar).
// 29/11: de gebruiker vroeg 2 spelers die niet meer spelen te verwijderen, met hun clan.
// until = daarna niet meer uitvoeren (een volgend seizoen kan dezelfde namen hebben).
export const ONE_OFF = [
  { key: 'move-rozenwacht-1', team: 'Rozenwacht', until: Date.UTC(2026, 10, 27) },
  { key: 'remove-gestopt-1', remove: ['Johannes Paulus  II', 'burcht van Matthyyy'], until: Date.UTC(2026, 11, 6) },
  // 6/12: MyHeroic won met een edelman tegen de bot Hertog Jan, maar de trouw zakte niet (fout in de 45%-regel, zie
  // fixBlockedNoble in vassal.js); de gebruiker vroeg de trouw van die stad recht te zetten.
  { key: 'noble-fix-brabantse-wacht-1', nobleFix: { attacker: 'MyHeroic', town: 'Brabantse Wacht', since: Date.UTC(2026, 11, 3) }, until: Date.UTC(2026, 11, 10) },
  // 6/12, daarna: de gebruiker wil de trouw van Brabantse Wacht op 50 (zonder het herstel sinds de aanval)
  { key: 'noble-fix-brabantse-wacht-2', setLoyalty: { town: 'Brabantse Wacht', value: 50, tell: 'MyHeroic' }, until: Date.UTC(2026, 11, 8) },
  // 6/12, daarna: nieuwe regel 'onrust' (12 u geen herstel na een edelman); Brabantse Wacht weer op 50, onrust tot 12 u na de aanval
  { key: 'noble-fix-brabantse-wacht-3', setLoyalty: { town: 'Brabantse Wacht', value: 50, tell: 'MyHeroic', unrestOf: { attacker: 'MyHeroic', since: Date.UTC(2026, 11, 3) } }, until: Date.UTC(2026, 11, 8) },
  // 7/12: de 45%-regel is weg; de gebruiker vroeg Brabantse Wacht (Hertog Jan) alsnog vazal te maken van MyHeroic (geen nieuwsartikel)
  { key: 'vassal-brabantse-wacht-1', vassal: { town: 'Brabantse Wacht', lord: 'MyHeroic' }, until: Date.UTC(2026, 11, 10) },
  // 26/12: de gebruiker vroeg alle spelers te melden dat het seizoen begonnen is (gestart om 12 u)
  {
    key: 'seizoen-start-2612', until: Date.UTC(2026, 11, 26, 18),
    tell: { title: 'Het nieuwe seizoen is begonnen!', text: 'Je dorp wacht op je: zet je dorpelingen aan het werk en begin te bouwen. Veel succes!' },
  },
  // 28/12: de gebruiker vond 12.000 per grondstof te weinig voor ronde 1 en koos 40.000 met dubbele lading (enkel tot ze begint: di 29/12 18 u)
  { key: 'bouwwerk-40000', quest: { n: 1, need: 40000 }, until: Date.UTC(2026, 11, 29, 17) },
  // 29/12: de gebruiker vroeg alle clanuitdagingen 2 dagen later te laten beginnen (ronde 1: van di 29/12 naar do 31/12, 18 u)
  { key: 'uitdagingen-2-dagen-later', questDelay: { n: 1, to: Date.UTC(2026, 11, 31, 17) }, until: Date.UTC(2026, 11, 29, 17) },
  // 29/12: titels ingevoerd toen het seizoen al 3 dagen liep; wat spelers in een gevecht al verdiend hadden, krijgen ze alsnog
  { key: 'titels-uit-rapporten-1', titles: true, until: Date.UTC(2027, 0, 2) },
  // 30/12: titels per volk erbij: slagen die al met de eigen elite gewonnen waren, tellen ook (wie een titel al heeft, houdt zijn datum)
  { key: 'titels-uit-rapporten-2', titles: true, until: Date.UTC(2027, 0, 5) },
  // 29/12: de gebruiker vroeg de voorraad van één speler recht te zetten na een vergissing (geen nieuwsartikel, geen bericht)
  { key: 'voorraad-2912', res: { player: 1, add: { gold: 30000, food: -5000 } }, until: Date.UTC(2026, 11, 30, 12) },
  // 30/12: beide clans hebben de Kerstman bevrijd; de gebruiker vroeg zijn dorpen van de kaart te halen (iedereen houdt zijn geschenk)
  { key: 'kerstdorpen-weg-3012', hideouts: true, until: Date.UTC(2027, 0, 4) },
];

// Geeft terug wat er gedaan werd (leeg = niets te doen). Wordt de opdracht onderbroken (bv. CPU-limiet), dan probeert
// een volgende tik het na 5 minuten opnieuw ('busy:<tijd>').
export async function runOneOff(db, world, now, jobs = ONE_OFF) {
  const done = [];
  for (const job of jobs) {
    if (job.until && now > job.until) continue;
    const k = `once:${job.key}`;
    const row = await db.prepare('SELECT v FROM config WHERE k = ?').bind(k).first();
    if (row && !String(row.v).startsWith('busy:')) continue; // al gedaan
    if (row && now - Number(String(row.v).slice(5)) < 5 * 60000) continue; // een andere tik is ermee bezig
    // eerst claimen (nooit dubbel, ook niet als twee tikken tegelijk lopen)
    const claim = row
      ? await db.prepare('UPDATE config SET v = ? WHERE k = ? AND v = ?').bind(`busy:${now}`, k, row.v).run()
      : await db.prepare('INSERT OR IGNORE INTO config (k, v) VALUES (?, ?)').bind(k, `busy:${now}`).run();
    if (!claim.meta.changes) continue;
    const r = job.remove ? await removePlayers(db, world, job.remove, now)
      : job.nobleFix ? await fixBlockedNoble(db, world, job.nobleFix, now)
          : job.setLoyalty ? await setLoyalty(db, world, job.setLoyalty, now)
            : job.vassal ? await makeVassal(db, world, job.vassal, now)
            : job.tell ? await tellEveryone(db, job.tell, now)
            : job.res ? await fixRes(db, world, job.res, job.key, now)
            : job.quest ? await resizeSite(db, world, job.quest, now)
            : job.titles ? await titlesFromReports(db, world)
            : job.hideouts ? await clearHideouts(db)
            : job.questDelay ? await delayQuests(db, world, job.questDelay, now)
            : await relocateTeam(db, world, job.team, now);
    await db.prepare('UPDATE config SET v = ? WHERE k = ?').bind(JSON.stringify(r || { skipped: true, at: now }), k).run();
    console.log('eenmalig', job.key, JSON.stringify(r));
    done.push({ job: job.key, r });
  }
  return done;
}
