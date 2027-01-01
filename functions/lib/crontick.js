// Wat de cron-worker (cron/worker.js) elke minuut doet. Een gewoon verzoek laat dit aan hem over zolang hij draait
// (world.cron_at, zie handle() in routes.js), zodat verzoeken van spelers licht blijven (±10 ms CPU, gratis plan).
//   1. eenmalige opdrachten (relocate.js)
//   2. aangekomen legers, slagen en vazallen (processDue: hooguit 3 legers per minuut; ze stapelen zich zo niet op tot
//      iemand het spel opent)
//   3. meldingen (leger komt bijna aan, bouwer vrij, barbaren vallen je dorp aan)
//   4. één computerspeler aan de beurt
// Elke stap die iets deed, sluit de beurt af (CPU-limiet per beurt).
import { notifyAll, tellNews } from './push.js';
import { botTick } from './bots.js';
import { getWorld, processDue } from './game.js';
import { runOneOff } from './relocate.js';
import { hillTick } from './hill.js';
import { questTick } from './quest.js';
import { xmasTick } from './xmas.js';
import { settleSeason } from './season.js';
import { sweep } from './account.js';

export async function cronTick(db, now) {
  const world = await getWorld(db);
  if (world && world.maintenance) return { maintenance: true }; // onderhoud: niets schrijven (zie scripts/deploy.sh)
  if (world) await db.prepare('UPDATE world SET cron_at = ? WHERE id = 1').bind(now).run();
  if (Math.floor(now / 60000) % 60 === 17) await sweep(db, now).catch((e) => console.error('opruimen', e && e.message)); // elk uur: verlopen sessies
  const once = await runOneOff(db, world, now).catch((e) => { console.error('eenmalig', e && e.stack); return []; });
  if (once.some((d) => d.r)) return { once }; // iets verplaatst: genoeg voor deze minuut
  if (world && world.ended_at) { // het spel is gedaan (een clan heeft 4 relikwieën): enkel nog één keer de titels en de erelijst
    await settleSeason(db, world, now).catch((e) => { console.error('seizoen', e && e.stack); });
    return { ended: true };
  }
  // Koning van de Heuvel: een nieuwe heuvelstad, het einde van een ronde, relikwieën onderweg (meestal 2-3 vragen)
  if (world) await hillTick(db, world, now).catch((e) => { console.error('heuvel', e && e.stack); });
  // clanuitdagingen: aankondigen, beginnen, afronden, buffs uitdelen (enkel als de beheerder ze aanzette)
  if (world && world.quests) await questTick(db, world, now).catch((e) => { console.error('uitdaging', e && e.stack); });
  // het kerstverhaal: een hoofdstuk verder, cadeaus en rendieren in de steden (enkel als de beheerder het aanzette)
  if (world && world.xmas === 1) await xmasTick(db, world, now).catch((e) => { console.error('kerst', e && e.stack); });
  const marches = world ? await processDue(db, world, now, 24, { max: 3 }).catch((e) => { console.error('legers', e && e.stack); return 0; }) : 0;
  if (db.ctx && db.ctx.news.length) await tellNews(db, db.ctx.news.splice(0), now).catch((e) => console.error('terugtocht', e && e.message)); // iemand trok zich terug
  if (marches) return { marches };
  const sent = await notifyAll(db, now, 8, world).catch((e) => { console.error('notify', e && e.stack); return 1; });
  // meldingen versleutelen kost CPU: een bot enkel als er deze minuut niets verstuurd werd (en de beurt nog niet te lang duurt: elke vraag is een rondreis)
  if (sent || (db.ctx && db.ctx.count > 34)) return { sent };
  const bot = await botTick(db, world, now).catch((e) => { console.error('bot', e && e.stack); return null; });
  return { sent, bot };
}
