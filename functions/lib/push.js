// Meldingen op je gsm (Web Push), zonder externe bibliotheek: VAPID-handtekening (ES256) en
// versleuteling van de inhoud (aes128gcm, RFC 8291), allebei met de WebCrypto van Cloudflare Workers.
// notifyDue() stuurt ±5 minuten voor een aanval aankomt een melding naar de aanvaller (en de verdediger) om te kiezen, notifyBuilds()
// als een bouwwerk klaar is, notifyAttack() meteen als iemand een aanval op je stad (of die van een clanlid) stuurt en
// notifyRetreat() als hij zich terugtrekt. Elke soort staat apart aan/uit
// per toestel (NOTIFY_KINDS). notifyAll() draait elke minuut in de cron-worker (cron/worker.js) en ook 'lui' bij gewone verzoeken.

import { BUILDINGS, AGES, COMMAND } from '../../public/shared/rules.js';
import { maxBuilds, ensureTerritory, advance, raidNow } from '../../public/shared/sim.js';
import { loadTown, saveTown, raidNotice, ConflictError } from './game.js';
import { kingPick } from './command.js';

const enc = new TextEncoder();

export const b64u = (buf) => {
  let s = '';
  for (const x of new Uint8Array(buf)) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = (str) => {
  const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

// Enkel echte meldingsdiensten (anders zou iemand de server naar willekeurige adressen kunnen laten posten).
const PUSH_HOSTS = ['fcm.googleapis.com', 'android.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com'];
export function validPushEndpoint(ep) {
  try {
    const u = new URL(ep);
    return u.protocol === 'https:' && PUSH_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch { return false; }
}

// VAPID-sleutels: de eerste keer gemaakt en bewaard in de database (tabel config), daarna altijd dezelfde.
export async function vapidKeys(db) {
  let row = await db.prepare("SELECT v FROM config WHERE k = 'vapid'").first();
  if (!row) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const pub = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
    const priv = await crypto.subtle.exportKey('jwk', kp.privateKey);
    await db.prepare("INSERT OR IGNORE INTO config (k, v) VALUES ('vapid', ?)").bind(JSON.stringify({ pub, priv })).run();
    row = await db.prepare("SELECT v FROM config WHERE k = 'vapid'").first();
  }
  return JSON.parse(row.v);
}

export async function vapidHeader(keys, endpoint, nowSec = Math.floor(Date.now() / 1000)) {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowSec + 12 * 3600, sub: 'https://rijken-van-de-vallei.pages.dev' })));
  const key = await crypto.subtle.importKey('jwk', keys.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${claims}`));
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${keys.pub}`;
}

async function hkdf(salt, ikm, info, bytes) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}

// versleutel de inhoud voor één toestel (RFC 8291, één blok aes128gcm)
export async function encryptPayload(sub, payload) {
  const uaPub = unb64u(sub.p256dh);
  const auth = unb64u(sub.auth);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plain = concat(enc.encode(JSON.stringify(payload)), new Uint8Array([2]));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));
  return concat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPub.length]), asPub, ct);
}

// auth: een VAPID-handtekening die al klaar is (die geldt voor alle toestellen van dezelfde meldingsdienst)
export async function sendOne(keys, sub, payload, ttl, auth = null) {
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: auth || await vapidHeader(keys, sub.endpoint),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(Math.max(30, Math.round(ttl))),
      Urgency: 'high',
    },
    body: await encryptPayload(sub, payload),
  });
  return res.status;
}

// soorten meldingen, elk apart aan/uit per toestel (kolommen in push_subs, migraties 0008, 0012 en 0015; standaard aan):
//   now = aanval op je stad, meteen bij vertrek (en als de aanvaller zich terugtrekt) · ally = hetzelfde voor een clanlid
//   attack = aanval op je stad ±5 min voor aankomst, en een overval van de barbaren · build = bouwer vrij · march = je leger komt aan
//   chat = een nieuw chatbericht (privé, clan of iedereen; markChat + notifyChats)
//   relic = Koning van de Heuvel en relikwieën (een heuvelstad verschijnt of valt, een relikwie wordt verdiend, verplaatst of gestolen)
export const NOTIFY_KINDS = { now: 'n_now', ally: 'n_ally', attack: 'n_attack', build: 'n_build', march: 'n_march', chat: 'n_chat', relic: 'n_relic' };

// stuur een melding naar alle toestellen van een speler; vervallen inschrijvingen worden opgeruimd.
// kind: enkel naar de toestellen waar die soort aan staat (zonder kind: naar alle, bv. de proefmelding)
export async function notifyPlayer(db, keys, playerId, payload, ttl = 120, kind = null) {
  const col = kind ? NOTIFY_KINDS[kind] : null;
  if (kind && !col) throw new Error(`onbekende soort melding: ${kind}`);
  const subs = (await db.prepare(`SELECT id, endpoint, p256dh, auth FROM push_subs WHERE player_id = ?${col ? ` AND ${col} = 1` : ''} ORDER BY id DESC LIMIT 4`).bind(playerId).all()).results;
  if (kind) payload = { ...payload, kind };
  let ok = 0;
  for (const sub of subs) {
    try {
      const st = await sendOne(keys, sub, payload, ttl);
      if (st === 404 || st === 410) await db.prepare('DELETE FROM push_subs WHERE id = ?').bind(sub.id).run();
      else if (st < 300) ok++;
    } catch (e) { console.error('push', e && e.message); }
  }
  return ok;
}

export const NOTIFY_LEAD = COMMAND.choiceMs + 30000; // eerste melding ±5 minuten voor de aankomst (de cron loopt elke minuut)
export const NOTIFY_UPDATE = 80000; // ±1 minuut vooraf nog een bijwerking van dezelfde melding

// Sleutel om met een knop in de melding te kiezen (route /march/choose): enkel wie de melding kreeg, kent ze.
export async function choiceKey(keys, march, player) {
  return b64u(await crypto.subtle.digest('SHA-256', enc.encode(`keuze|${keys.priv.d}|${march}|${player}`))).slice(0, 24);
}

const HOW = {
  manual: 'Je koos: zelf besturen. Zorg dat je op tijd in het spel bent.',
  auto: 'Je koos: automatisch.',
  none: 'Zelf besturen of automatisch? Kies je niets, dan verloopt de slag automatisch.',
};

// Aanvallen die binnenkort aankomen (en legers die een vijand tegemoet gaan): ±5 minuten vooraf een melding met geluid voor de aanvaller
// en de verdediger (van een stad, of de koning van de heuvelstad), met knoppen om te kiezen: zelf besturen of automatisch. ±1 minuut
// vooraf een bijwerking: met geluid voor wie zelf wil besturen (hij moet er nu zijn), anders stil. {left} en {clock} vult de gsm zelf in.
// marches.notified: 0 = nog niets, 1 = eerste melding, 2 = ook de bijwerking.
export async function notifyDue(db, now, max = 6) {
  const rows = (await db.prepare(
    `SELECT m.id, m.kind, m.player_id, m.target_kind, m.arrive_at, m.notified, m.pref_mode, m.def_mode, t.name AS town,
            COALESCE(t.player_id, h.holder_player) AS def_player, h.name AS hill, p.name AS att_name
     FROM marches m LEFT JOIN towns t ON t.id = m.target_id AND m.target_kind = 'town'
     LEFT JOIN hills h ON h.id = m.target_id AND m.target_kind = 'hill' JOIN players p ON p.id = m.player_id
     WHERE m.status = 'out' AND m.arrive_at > ? AND m.arrive_at <= ?
       AND (m.kind = 'attack' OR (m.kind = 'intercept' AND EXISTS (SELECT 1 FROM marches x WHERE x.id = m.target_id AND x.kind = 'attack')))
       AND (m.notified = 0 OR (m.notified = 1 AND m.arrive_at <= ?))
     ORDER BY m.arrive_at LIMIT ?`,
  ).bind(now, now + NOTIFY_LEAD, now + NOTIFY_UPDATE, max).all()).results;
  if (!rows.length) return 0;
  const keys = await vapidKeys(db);
  let sent = 0;
  for (const m of rows) {
    const left = m.arrive_at - now;
    const next = m.notified === 0 && left > NOTIFY_UPDATE ? 1 : 2;
    const claim = await db.prepare('UPDATE marches SET notified = ? WHERE id = ? AND notified = ?').bind(next, m.id, m.notified).run();
    if (!claim.meta.changes) continue;
    const base = { tag: `march-${m.id}`, url: `/?march=${m.id}`, at: m.arrive_at };
    // pref = wat deze speler koos; go = hij moet nu in het spel zijn (de bijwerking, als hij zelf wil besturen)
    const tellOne = async (player, pref, kind, title, body, last) => {
      const go = next === 2 && pref === 'manual';
      return notifyPlayer(db, keys, player, {
        ...base, quiet: m.notified > 0 && !go, title: go ? 'Je slag begint over {left}!' : title,
        body: go ? last : `${body} ${HOW[pref || 'none']}`, choose: { id: m.id, p: player, pref: pref || null, key: await choiceKey(keys, m.id, player) },
      }, left / 1000, kind);
    };
    const where = m.target_kind === 'town' ? m.town : m.target_kind === 'quest' ? 'de Koninklijke Karavaan' : m.target_kind === 'xmas' ? 'de schuilplaats van Grimbaard' : m.target_kind === 'hill' ? m.hill || 'de heuvelstad' : 'het roverskamp';
    const meet = m.kind === 'intercept';
    const pick = (v) => (v === 'manual' || v === 'auto' ? v : null);
    sent += await tellOne(m.player_id, pick(m.pref_mode), 'march', meet ? 'Je troepen ontmoeten de vijand over {left}' : 'Je leger komt over {left} aan',
      meet ? 'Open veldslag om {clock}.' : `Aanval op ${where}, aankomst om {clock}.`,
      `Open het spel om ${meet ? 'je troepen' : `de aanval op ${where}`} zelf te leiden. Ben je er niet, dan vecht je leger automatisch.`);
    if (m.def_player && !meet) {
      const pref = m.target_kind === 'hill' ? kingPick(m.def_mode, m.def_player) : pick(m.def_mode);
      sent += await tellOne(m.def_player, pref, 'attack', `Aanval op ${where} over {left}!`, `${m.att_name} valt aan om {clock}.`,
        `${m.att_name} valt ${where} aan. Open het spel om zelf te verdedigen. Ben je er niet, dan leidt de computer je troepen.`);
    }
  }
  return sent;
}

// Meteen bij het vertrek van een aanval op een stad: de verdediger weet dat er iets aankomt (zonder de troepen, soort 'now';
// zelfde tag als de melding ±5 min vooraf, die deze later vervangt), en zijn clanleden ook (soort 'ally': ze kunnen
// versterking sturen). Wordt opgeroepen na /march en na een aanval van een bot.
export async function notifyAttack(db, marchId, now) {
  const m = await db.prepare(
    `SELECT m.id, m.kind, m.arrive_at, m.player_id AS att_player, t.name AS town, t.player_id AS def_player, d.name AS def_name, d.team_id AS def_team,
            p.name AS att_name, p.team_id AS att_team
     FROM marches m JOIN towns t ON t.id = m.target_id AND m.target_kind = 'town' JOIN players p ON p.id = m.player_id
     JOIN players d ON d.id = t.player_id
     WHERE m.id = ?`,
  ).bind(marchId).first();
  if (!m || m.kind !== 'attack' || m.arrive_at <= now) return 0;
  const keys = await vapidKeys(db);
  const ttl = Math.max(60, (m.arrive_at - now) / 1000);
  // verraad: de aanvaller zit in dezelfde clan als de verdediger
  const betray = m.def_team != null && m.att_team === m.def_team;
  let sent = await notifyPlayer(db, keys, m.def_player, {
    tag: `march-${m.id}`, url: `/?march=${m.id}`, at: m.arrive_at,
    title: betray ? `Verraad! ${m.att_name} valt ${m.town} aan` : `Aanval op ${m.town}!`,
    body: betray ? `Je bondgenoot ${m.att_name} stuurt een leger naar je stad. Aankomst om {clock} (over {left}).`
      : `${m.att_name} stuurt een leger naar je stad. Aankomst om {clock} (over {left}).`,
  }, ttl, 'now');
  if (m.def_team == null) return sent;
  // clanleden (echte spelers; enkel wie die melding aan heeft, krijgt ze; de verrader zelf niet)
  for (const r of await allyMates(db, m.def_team, m.def_player, m.att_player)) {
    sent += await notifyPlayer(db, keys, r.id, {
      tag: `ally-${m.id}`, url: `/?march=${m.id}`, at: m.arrive_at,
      title: betray ? `Verraad: ${m.att_name} valt clanlid ${m.def_name} aan!` : `Je clanlid ${m.def_name} wordt aangevallen!`,
      body: `${m.att_name} stuurt een leger naar ${m.town}. Aankomst om {clock} (over {left}). Stuur versterking!`,
    }, ttl, 'ally');
  }
  return sent;
}

// Een speler trok zich terug: zijn aanval werd onderweg teruggeroepen, of hij blies in een live slag de aftocht (live). De
// verdediger hoort het (soort 'now', zelfde tag als 'Aanval op …!', die melding wordt dus vervangen) en zijn clanleden ook
// (soort 'ally': versterking is niet meer nodig). by = 'def': wie het leger in open veld tegemoet ging, trok zich terug; dan
// krijgt de aanvaller een melding (soort 'march'). light = de gsm rinkelt kort en toont niets als het spel in beeld is (sw.js).
export async function notifyRetreat(db, n, now) {
  const m = await db.prepare(
    `SELECT m.id, m.player_id AS att_player, t.name AS town, t.player_id AS def_player, d.name AS def_name, d.team_id AS def_team, d.bot AS def_bot, p.name AS att_name, p.bot AS att_bot
     FROM marches m JOIN towns t ON t.id = m.target_id AND m.target_kind = 'town' JOIN players p ON p.id = m.player_id JOIN players d ON d.id = t.player_id WHERE m.id = ?`,
  ).bind(n.march).first();
  if (!m) return 0;
  const keys = await vapidKeys(db);
  const base = { url: '/?view=world', at: now, light: true };
  if (n.by === 'def') {
    return m.att_bot ? 0 : notifyPlayer(db, keys, m.att_player, {
      ...base, tag: `march-${m.id}`, title: `${n.foe} trok zich terug!`, body: `De open veldslag is voorbij: je leger trekt verder naar ${m.town}.`,
    }, CHAT_TTL, 'march');
  }
  let sent = m.def_bot ? 0 : await notifyPlayer(db, keys, m.def_player, {
    ...base, tag: `march-${m.id}`, title: `${m.att_name} trok zich terug!`,
    body: n.live ? `De slag is voorbij: ${m.town} hield stand en het leger keert naar huis.` : `De aanval op ${m.town} gaat niet door: het leger keert naar huis.`,
  }, CHAT_TTL, 'now');
  if (m.def_team == null) return sent;
  for (const r of await allyMates(db, m.def_team, m.def_player, m.att_player)) {
    sent += await notifyPlayer(db, keys, r.id, {
      ...base, tag: `ally-${m.id}`, title: `${m.att_name} trok zich terug`,
      body: `De aanval op ${m.town} van je clanlid ${m.def_name} is voorbij. Versterking is niet meer nodig.`,
    }, CHAT_TTL, 'ally');
  }
  return sent;
}

// clanleden van een verdediger die de melding 'aanval op een clanlid' aan hebben (echte spelers, niet de aanvaller zelf)
const allyMates = async (db, team, def, att) => (await db.prepare(
  `SELECT DISTINCT p.id FROM players p JOIN push_subs s ON s.player_id = p.id
   WHERE p.team_id = ? AND p.id != ? AND p.id != ? AND p.bot = 0 AND s.n_ally = 1 LIMIT 8`,
).bind(team, def, att).all()).results;

// Wat er tijdens een verzoek gebeurde en iemand moet weten (db.ctx.news, bv. in attackTown): na het antwoord versturen.
export async function tellNews(db, news, now) {
  let sent = 0;
  for (const n of news) {
    if (n.type === 'retreat') sent += await notifyRetreat(db, n, now);
  }
  return sent;
}

// Bouwwerken die klaar zijn: 'een bouwer is vrij'. towns.build_at = het eerstvolgende einde (saveTown houdt het bij).
// Alles wat sinds build_at klaar is wordt gemeld en build_at schuift naar het volgende einde (de UPDATE met de oude
// waarde voorkomt dubbele meldingen als de cron en een verzoek tegelijk kijken).
export async function notifyBuilds(db, now, max = 4) {
  const rows = (await db.prepare(
    'SELECT id, player_id, name, state, build_at FROM towns WHERE build_at IS NOT NULL AND build_at <= ? ORDER BY build_at LIMIT ?',
  ).bind(now, max).all()).results;
  if (!rows.length) return 0;
  let keys = null;
  let sent = 0;
  for (const r of rows) {
    let s = null;
    try { s = JSON.parse(r.state); } catch { /* kapotte stad: enkel build_at opruimen */ }
    const builds = (s && s.builds) || [];
    const done = builds.filter((j) => j.end >= r.build_at && j.end <= now);
    let next = null;
    for (const j of builds) if (j.end > now && (next === null || j.end < next)) next = j.end;
    const claim = await db.prepare('UPDATE towns SET build_at = ? WHERE id = ? AND build_at = ?').bind(next, r.id, r.build_at).run();
    if (!claim.meta.changes || !done.length) continue;
    const names = done.map((j) => {
      const b = s.buildings.find((x) => x.id === j.bid);
      if (!b || !BUILDINGS[b.type]) return null;
      return b.type === 'tc' ? `je stadscentrum (${AGES[j.to] ? AGES[j.to].name : `niveau ${j.to}`})` : `${BUILDINGS[b.type].name} (niveau ${j.to})`;
    }).filter(Boolean);
    if (!names.length) continue;
    const free = Math.max(1, maxBuilds(s) - builds.filter((j) => j.end > now).length);
    if (!keys) keys = await vapidKeys(db);
    sent += await notifyPlayer(db, keys, r.player_id, {
      tag: `build-${r.id}`, url: '/',
      title: free === 1 ? `Een bouwer is vrij in ${r.name}` : `${free} bouwers zijn vrij in ${r.name}`,
      body: `Klaar: ${names.join(', ')}. Geef je bouwers een nieuwe opdracht.`,
    }, 6 * 3600, 'build');
  }
  return sent;
}

// Overvallen van de barbaren: towns.raid_at = wanneer de stad bekeken moet worden (raidNotice in game.js). De overvallen
// volgen uit de stad zelf (sim.js), dus de stad wordt hier tot nu doorgerekend en bewaard; begint er een overval, dan
// krijgt de speler een melding: 15 minuten om de slag zelf te spelen, anders verloopt ze automatisch.
// Spelers die al een week weg zijn, slaan we over (hun raid_at komt terug zodra hun stad weer bewaard wordt).
export const RAID_IDLE = 7 * 86400000;
export async function notifyRaids(db, world, now, max = 2) {
  if (!world) return 0;
  const rows = (await db.prepare(
    `SELECT t.id, t.name, t.player_id, t.raid_at, p.last_seen FROM towns t JOIN players p ON p.id = t.player_id
     WHERE t.raid_at IS NOT NULL AND t.raid_at <= ? ORDER BY t.raid_at LIMIT ?`,
  ).bind(now, max).all()).results;
  let keys = null;
  let sent = 0;
  for (const r of rows) {
    if (r.last_seen < now - RAID_IDLE) {
      await db.prepare('UPDATE towns SET raid_at = NULL WHERE id = ? AND raid_at = ?').bind(r.id, r.raid_at).run();
      continue;
    }
    const town = await loadTown(db, r.id);
    if (!town) continue;
    ensureTerritory(town.state, town.id);
    advance(town.state, now, world.speed);
    const raid = raidNow(town.state);
    const tell = !!(raid && !raid.told && !raid.battle && now < raid.at);
    if (raid) raid.told = 1;
    try { await saveTown(db, town); } catch (e) { if (e instanceof ConflictError) continue; throw e; }
    // het seizoen is voorbij (de tijd staat stil): niet elke minuut opnieuw
    const nx = raidNotice(town.state);
    if (nx != null && nx <= now) await db.prepare('UPDATE towns SET raid_at = NULL WHERE id = ?').bind(r.id).run();
    if (!tell) continue;
    if (!keys) keys = await vapidKeys(db);
    sent += await notifyPlayer(db, keys, r.player_id, {
      tag: `raid-${r.id}`, url: '/?raid=1', at: raid.at,
      title: `Barbaren vallen ${r.name} aan!`,
      body: `${raid.n} barbaren trekken naar je dorp. Je hebt nog {left} om het gevecht zelf te spelen, daarna verloopt het automatisch.`,
    }, Math.max(60, (raid.at - now) / 1000), 'attack');
  }
  return sent;
}

// ---------- chatberichten ----------
// Een nieuw bericht (privé, clan of iedereen) markeert enkel de toestellen van wie het moet krijgen (markChat: één UPDATE,
// chat_at = het eerste nog niet gemelde bericht, chat_ch = welke kanalen). Versturen gebeurt in kleine porties (notifyChats:
// meteen na het bericht, bij het peilen en elke minuut in de cron), want versleutelen kost ±1,3 ms CPU per toestel en een
// bericht aan iedereen kan naar tientallen toestellen gaan. Wie intussen meer berichten kreeg, krijgt één melding
// ('nog 2 nieuwe berichten'); wie sinds het bericht het spel open had (players.last_seen), zag het al: geen melding.
// De gsm toont niets als het spel in beeld is (sw.js), en het spel ruimt de melding op zodra je het opent (main.js).
export const CHAT_BIT = { world: 1, team: 2, dm: 4 };
export const CHAT_BATCH = 2; // zoveel toestellen meteen na een bericht en per peiling (±1,5 ms CPU per toestel)
export const CHAT_CRON = 3; // en zoveel per minuut in de cron
export const CHAT_TTL = 3600; // een chatmelding die een uur niet afgeleverd raakt, vervalt

export async function markChat(db, { chan, from, team = null, to = null, now }) {
  const bit = CHAT_BIT[chan];
  if (!bit) return null;
  const who = chan === 'dm' ? 'player_id = ?'
    : chan === 'team' ? 'player_id IN (SELECT id FROM players WHERE team_id = ? AND id != ? AND bot = 0)'
      : 'player_id IN (SELECT id FROM players WHERE id != ? AND bot = 0)';
  const args = chan === 'dm' ? [to] : chan === 'team' ? [team, from] : [from];
  // wie al een melding voor dit kanaal te goed heeft, hoeft niet opnieuw geschreven te worden
  return db.prepare(`UPDATE push_subs SET chat_at = COALESCE(chat_at, ?), chat_ch = chat_ch | ? WHERE n_chat = 1 AND (chat_ch & ?) = 0 AND ${who}`)
    .bind(now, bit, bit, ...args).run();
}

// het laatste bericht en hoeveel nieuwe er sinds `since` zijn, per kanaal (zonder je eigen berichten)
async function chatNews(db, r) {
  const out = [];
  if (r.chat_ch & CHAT_BIT.dm) {
    const m = await db.prepare(
      `SELECT from_id, name, text, (SELECT COUNT(*) FROM dms WHERE to_id = ? AND seen = 0 AND created_at >= ?) AS n
       FROM dms WHERE to_id = ? AND seen = 0 AND created_at >= ? ORDER BY id DESC LIMIT 1`,
    ).bind(r.player_id, r.chat_at, r.player_id, r.chat_at).first();
    if (m && m.n) out.push({ chan: 'dm', ...m });
  }
  for (const chan of ['team', 'world']) {
    if (!(r.chat_ch & CHAT_BIT[chan]) || (chan === 'team' && r.team_id == null)) continue;
    const ch = chan === 'team' ? `team:${r.team_id}` : 'world';
    const m = await db.prepare(
      `SELECT player_id AS from_id, name, text, (SELECT COUNT(*) FROM messages WHERE channel = ? AND created_at >= ? AND player_id != ?) AS n
       FROM messages WHERE channel = ? AND created_at >= ? AND player_id != ? ORDER BY id DESC LIMIT 1`,
    ).bind(ch, r.chat_at, r.player_id, ch, r.chat_at, r.player_id).first();
    if (m && m.n) out.push({ chan, ...m });
  }
  return out;
}

export function chatPayload(news) {
  if (!news.length) return null;
  const m = news[0]; // privé gaat voor, dan de clan, dan iedereen
  const more = news.reduce((a, x) => a + x.n, 0) - 1;
  const text = String(m.text || '').length > 140 ? `${String(m.text).slice(0, 139)}…` : String(m.text || '');
  return {
    kind: 'chat', tag: 'chat',
    url: m.chan === 'dm' ? `/?chat=dm:${m.from_id}` : `/?chat=${m.chan}`,
    title: m.chan === 'dm' ? `Privébericht van ${m.name}` : m.chan === 'team' ? `${m.name} in de clanchat` : `${m.name} in de chat`,
    body: more > 0 ? `${text}\n(+${more} ${more === 1 ? 'ander nieuw bericht' : 'andere nieuwe berichten'})` : text,
  };
}

// hooguit `max` toestellen met nog te melden berichten, de oudste eerst
export async function notifyChats(db, now, max = CHAT_BATCH) {
  const rows = (await db.prepare(
    `SELECT s.id, s.player_id, s.endpoint, s.p256dh, s.auth, s.chat_at, s.chat_ch, p.last_seen, p.team_id
     FROM push_subs s JOIN players p ON p.id = s.player_id WHERE s.chat_at IS NOT NULL ORDER BY s.chat_at LIMIT ?`,
  ).bind(max).all()).results;
  if (!rows.length) return 0;
  let keys = null; let sent = 0;
  const auth = new Map(); // één handtekening per meldingsdienst
  for (const r of rows) {
    // eerst opeisen (nooit dubbel, ook niet als de cron en een verzoek tegelijk kijken)
    const claim = await db.prepare('UPDATE push_subs SET chat_at = NULL, chat_ch = 0 WHERE id = ? AND chat_at = ? AND chat_ch = ?')
      .bind(r.id, r.chat_at, r.chat_ch).run();
    if (!claim.meta.changes || (r.last_seen || 0) >= r.chat_at) continue; // sindsdien in het spel geweest: al gezien
    const payload = chatPayload(await chatNews(db, r));
    if (!payload) continue;
    if (!keys) keys = await vapidKeys(db);
    try {
      const origin = new URL(r.endpoint).origin;
      if (!auth.has(origin)) auth.set(origin, await vapidHeader(keys, r.endpoint));
      const st = await sendOne(keys, r, payload, CHAT_TTL, auth.get(origin));
      if (st === 404 || st === 410) await db.prepare('DELETE FROM push_subs WHERE id = ?').bind(r.id).run();
      else if (st < 300) sent++;
    } catch (e) { console.error('push chat', e && e.message); }
  }
  return sent;
}

// Koning van de Heuvel en relikwieën: hill.js markeert elk toestel (relic_at); hier gaan ze in porties uit (zoals chat).
// Wie meer gebeurtenissen kreeg voor zijn melding uitging, krijgt de laatste met '+n'.
export async function notifyRelics(db, now, max = CHAT_CRON) {
  const rows = (await db.prepare(
    'SELECT s.id, s.player_id, s.endpoint, s.p256dh, s.auth, s.relic_at FROM push_subs s WHERE s.relic_at IS NOT NULL ORDER BY s.relic_at LIMIT ?',
  ).bind(max).all()).results;
  if (!rows.length) return 0;
  let keys = null; let sent = 0;
  const auth = new Map();
  for (const r of rows) {
    const claim = await db.prepare('UPDATE push_subs SET relic_at = NULL WHERE id = ? AND relic_at = ?').bind(r.id, r.relic_at).run();
    if (!claim.meta.changes) continue;
    const news = (await db.prepare('SELECT text, kind, (SELECT COUNT(*) FROM hill_log WHERE push = 1 AND at >= ?) AS n FROM hill_log WHERE push = 1 AND at >= ? ORDER BY id DESC LIMIT 1')
      .bind(r.relic_at, r.relic_at).first());
    if (!news || !news.n) continue;
    const more = news.n - 1;
    const payload = {
      kind: 'relic', tag: 'relic', url: '/?view=world',
      title: news.kind === 'xmas' ? 'De ontvoering van de Kerstman' : news.kind === 'quest' ? 'Clanuitdaging' : 'Koning van de Heuvel', body: more > 0 ? `${news.text}\n(+${more} ${more === 1 ? 'andere gebeurtenis' : 'andere gebeurtenissen'})` : news.text,
    };
    if (!keys) keys = await vapidKeys(db);
    try {
      const origin = new URL(r.endpoint).origin;
      if (!auth.has(origin)) auth.set(origin, await vapidHeader(keys, r.endpoint));
      const st = await sendOne(keys, r, payload, CHAT_TTL, auth.get(origin));
      if (st === 404 || st === 410) await db.prepare('DELETE FROM push_subs WHERE id = ?').bind(r.id).run();
      else if (st < 300) sent++;
    } catch (e) { console.error('push relic', e && e.message); }
  }
  return sent;
}

// alles wat op tijd moet uitgaan (cron elke minuut, en als vangnet na gewone verzoeken)
// Een overval bekijken = een stad doorrekenen (±1 ms, hooguit ±5 ms): hooguit één per beurt, en enkel als er nog niets
// versleuteld werd (CPU-limiet). Overvallen komen hooguit een paar keer per dag per stad: één per minuut volstaat ruim.
// Chatberichten pas daarna (minder dringend) en enkel als er nog niets versleuteld werd.
export async function notifyAll(db, now, max = 6, world = null) {
  const sent = (await notifyDue(db, now, max)) + (await notifyBuilds(db, now, max));
  if (sent) return sent;
  const relics = await notifyRelics(db, now, CHAT_CRON);
  if (relics) return relics;
  const chats = await notifyChats(db, now, CHAT_CRON);
  if (chats) return chats;
  if (db.ctx && db.ctx.count > 34) return 0; // bijna aan de 50 databasevragen van een beurt: een minuut later
  return notifyRaids(db, world, now, 1);
}
