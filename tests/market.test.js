// Ruilen op de markt: zelf verzamelen levert altijd meer op (gevraagd voor seizoen 4)
import test from 'node:test';
import assert from 'node:assert/strict';
import { newTownState, rates, tradeRate, marketRate, doTrade, slots } from '../public/shared/sim.js';
import { BUILDINGS, FISH, GATHER_RATE, JOBS, RES } from '../public/shared/rules.js';

// een stad met een markt, en eventueel molen, gildehuis en havenhuis met bootjes
const town = (market, mill = 0, guild = 0, harbor = 0) => {
  const s = newTownState(0);
  const add = (type, level) => { if (level) s.buildings.push({ id: s.nextId++, type, x: 0, y: 0, level }); };
  add('market', market); add('mill', mill); add('guild', guild); add('harbor', harbor);
  if (harbor) s.boats = FISH.boats[harbor];
  s.res = { food: 5000, wood: 5000, stone: 5000, gold: 5000 };
  return s;
};
// opbrengst per uur van één dorpeling met die taak
const one = (s, job) => { const c = structuredClone(s); for (const j of [...JOBS, 'idle']) c.villagers[j] = 0; c.villagers[job] = 1; return rates(c, 1); };
const maxL = (t) => BUILDINGS[t].maxLevel || 5;

test('markt: een dorpeling die iets maakt om het te ruilen, brengt altijd minder op dan een die het meteen verzamelt', () => {
  let n = 0; let best = 0;
  for (let m = 1; m <= maxL('market'); m++) for (const mill of [0, 1, maxL('mill')]) for (const guild of [0, 1, maxL('guild')]) for (const harbor of [0, 1, maxL('harbor')]) {
    const s = town(m, mill, guild, harbor);
    for (const job of JOBS) {
      if (job === 'fish' && !slots(s).fish) continue;
      const give = job === 'fish' ? 'food' : job; const made = one(s, job)[give];
      for (const get of RES) {
        if (get === give) continue;
        const viaMarket = made * tradeRate(s, give, get); const direct = one(s, get)[get];
        assert.ok(viaMarket <= direct * marketRate(s) + 1e-9, `markt ${m}, molen ${mill}, gildehuis ${guild}, haven ${harbor}: ${job} → ${get}`);
        best = Math.max(best, viaMarket / direct); n++;
      }
    }
  }
  assert.ok(n > 1000 && best < 0.9, `de beste ruil geeft ${(best * 100).toFixed(0)}% van zelf verzamelen`);
  assert.ok(marketRate(town(maxL('market'))) < 1);
});

test('markt: heen en weer ruilen kost altijd, en doTrade volgt de koers', () => {
  const s = town(5, 3, 2, 5);
  for (const a of RES) for (const b of RES) if (a !== b) assert.ok(tradeRate(s, a, b) * tradeRate(s, b, a) < 0.8, `${a} ↔ ${b}`);
  const p = town(3);
  assert.ok(Math.abs(tradeRate(p, 'food', 'gold') - (0.74 * GATHER_RATE.gold) / GATHER_RATE.food) < 1e-9);
  assert.ok(tradeRate(p, 'gold', 'food') > tradeRate(p, 'food', 'gold'), 'goud is meer waard dan voedsel');
  doTrade(p, 'food', 'gold', 1000);
  assert.equal(p.res.food, 4000); assert.equal(p.res.gold, 5000, 'boven de opslag komt er niets bij');
  p.res.gold = 0; doTrade(p, 'food', 'gold', 1000);
  assert.equal(p.res.gold, Math.floor(1000 * tradeRate(p, 'food', 'gold')));
  assert.throws(() => doTrade(town(0), 'food', 'gold', 100), /markt nodig/);
});
