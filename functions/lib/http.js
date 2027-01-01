import { GameError } from '../../public/shared/sim.js';

export { GameError };

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

export async function readJson(request) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > 20000) throw new GameError('Verzoek te groot.', 413);
  try {
    return await request.json();
  } catch {
    throw new GameError('Ongeldige JSON.');
  }
}

export const int = (v, def = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : def;
};

// Telt D1-query's. Het gratis plan staat er 1.000 per verzoek toe (nagekeken 1/1/2027; lang dachten we 50, daarop zijn de grenzen in de code nog
// afgestemd). Een batch telt als één. Hou het aantal toch laag: elke vraag is een rondreis naar de database, en de rekentijd blijft ±10 ms.
export function wrapDb(raw) {
  const ctx = { count: 0, news: [] }; // news = meldingen die na dit verzoek de deur uit moeten (tellNews in push.js)
  const wrapStmt = (st) => ({
    _st: st,
    bind: (...a) => wrapStmt(st.bind(...a)),
    first: (c) => { ctx.count++; return st.first(c); },
    all: () => { ctx.count++; return st.all(); },
    run: () => { ctx.count++; return st.run(); },
  });
  return {
    ctx,
    prepare: (sql) => wrapStmt(raw.prepare(sql)),
    batch: (list) => { ctx.count += 1; return raw.batch(list.map((s) => s._st)); },
    // Meerdere leesvragen in één rondreis naar de database (elke vraag apart kost er een): geeft per vraag haar rijen.
    many: async (list) => {
      ctx.count += 1;
      const out = await raw.batch(list.map((s) => s._st));
      // (de nagebootste database van sommige tests geeft in een batch geen rijen terug)
      return out.every((r) => r && Array.isArray(r.results)) ? out.map((r) => r.results) : Promise.all(list.map(async (s) => (await s._st.all()).results));
    },
  };
}
