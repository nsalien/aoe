// Hoofdprogramma: aanmelden, spelstatus, tekenlus en alle knoppen.
import { get, post as send, early, humanPending, clock } from './api.js';
import { initHuman, setHuman } from './humancheck.js';
import * as S3 from './sprite3d.js';
import { TownView } from './town.js';
import { WorldView } from './world.js';
import * as UI from './ui.js';
import * as FX from './fx.js';
import { setHTML, resetHTML } from './dom.js';
import { BUILD } from './build.js';
import { BattleView, raidReplay } from './battleview.js';
import { VisitTown, visitStale, visitBarHtml, visitPanelHtml } from './visit.js';
import { advance, groupPos, isVillagerGroup, tcDoor, doFieldSend, doFieldOrder, doFieldSplit, doFieldJoin, fieldRoom, preyAt, fightsOn, syncEvery, doMove, doRotate, canRotate, doMoveWalls, wallRun, wallQueue, wallJobAt, wallWork, wallEnclosed, gateList, raidNow, slots as townSlots, toPlace, tradeWait } from '../shared/sim.js';
import { tileIndex, tileOf } from '../shared/territory.js';
import { isLegend, titleName, withTitle } from '../shared/titles.js';
import { RES, RES_NAMES, BUILDINGS, BONUS, UNITS, FIELD, SKIRMISH, fmtDuration, JOBS, SIZE_V, CURFEW, COMMAND, curfewEnd, hourText, questStage, questPart, UPGRADES, unitLow } from '../shared/rules.js';

const $ = (s) => document.querySelector(s);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privé-venster */ } },
};

const app = {
  info: null,
  data: null,
  get offset() { return clock.offset; }, // hoeveel ms de klok van de server voorloopt (api.js)
  view: 'town',
  map: null,
  mapAt: 0,
  live: null,
  visit: null, // op bezoek bij een clanlid (openVisit)
  sig: '',
  selBuilding: null,
  placing: null,
  pendingAlloc: null,
  canAct: false,
  modal: null,
  seenReports: 0,
  knownHostile: new Set(),
  chat: { chan: 'team', seen: store.get('rvs-chat-seen') || {}, last: {} },
  bbMin: !!store.get('rvs-buildbar-min'),
  bbTab: ['build', 'army', 'advice'].includes(store.get('rvs-buildbar-tab')) ? store.get('rvs-buildbar-tab') : 'build',
  adviceIdx: {}, // per soort + niveau: welk gebouw de vorige tik toonde (volgende tik = het volgende)
  now() { return Date.now() + clock.offset; },
};
window.__app = app; // handig bij het debuggen in de console

// ---------- meldingen op je gsm (web push) ----------
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const onIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standaloneApp = () => !!navigator.standalone || matchMedia('(display-mode: standalone)').matches;
try { if (document.referrer.startsWith('android-app://')) sessionStorage.setItem('twa', '1'); } catch { /* geen opslag */ }
app.inApp = () => { try { return sessionStorage.getItem('twa') === '1'; } catch { return false; } };
app.onAndroid = /Android/i.test(navigator.userAgent);
Object.defineProperty(app, 'pushState', {
  get() {
    if (onIOS && !standaloneApp() && !pushSupported()) return 'ios-home';
    if (!pushSupported()) return onIOS ? 'ios-home' : 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    return app.pushOn ? 'on' : 'off';
  },
});
const unb64 = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };

// bij het opstarten: bestaande inschrijving opnieuw doorgeven (nieuwe speler, vernieuwde sleutel, ...)
async function initPush() {
  if (!pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    const sub = await reg.pushManager.getSubscription();
    if (sub && Notification.permission === 'granted') {
      const r = await post('/push/subscribe', sub.toJSON());
      app.pushOn = true;
      app.pushEndpoint = sub.endpoint;
      app.pushPrefs = r.prefs || null;
      renderPanel(true);
    }
  } catch (e) { console.warn('meldingen', e); }
}

// het kaartje 'Meldingen op je gsm' overal opnieuw tekenen (in het zijpaneel en in een open venster)
function refreshPushCards() {
  for (const el of document.querySelectorAll('.push-card')) {
    const html = UI.pushCardHtml(app);
    if (!html) { el.remove(); continue; }
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    el.replaceWith(tmp.firstElementChild);
  }
}

// een stap die te lang duurt, stopt met een duidelijke reden (anders gebeurt er voor de speler 'niets')
const within = (p, ms, why) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(why)), ms))]);

async function enablePush() {
  if (app.pushBusy) return;
  const fail = (msg) => { app.pushErr = msg; toast(msg, 'err', 'bell'); refreshPushCards(); };
  if (onIOS && !standaloneApp()) { fail('Zet het spel eerst op je beginscherm (Safari › Delen › Zet op beginscherm) en open het van daar.'); return; }
  if (!pushSupported()) { fail('Deze browser kan geen meldingen tonen.'); return; }
  app.pushBusy = true; app.pushErr = null; app.pushNote = null;
  // eerst de toestemming vragen (moet meteen na de tik gebeuren, dus vóór elke andere wachttijd)
  const ask = Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission();
  refreshPushCards();
  try {
    const perm = await within(ask, 25000, app.inApp() || app.onAndroid
      ? 'Je gsm vroeg geen toestemming. Gebruik je de app? Installeer dan de nieuwste versie (1.1, link op het aanmeldscherm) over de oude heen en probeer opnieuw.'
      : 'Er kwam geen antwoord op de vraag om meldingen toe te staan. Probeer opnieuw.');
    if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Meldingen zijn geblokkeerd voor dit spel.' : 'Je gaf geen toestemming voor meldingen.');
    const reg = await within(navigator.serviceWorker.register('/sw.js'), 15000, 'De achtergronddienst van het spel startte niet. Herlaad het spel en probeer opnieuw.');
    await within(navigator.serviceWorker.ready, 15000, 'De achtergronddienst van het spel startte niet. Herlaad het spel en probeer opnieuw.');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { key } = await get('/push/key');
      sub = await within(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(key) }), 20000,
        'De meldingendienst van je gsm antwoordde niet. Controleer je internet en probeer opnieuw.');
    }
    const sr = await post('/push/subscribe', sub.toJSON());
    app.pushOn = true;
    app.pushEndpoint = sub.endpoint;
    app.pushPrefs = sr.prefs || null;
    const r = await post('/push/test', {});
    app.pushNote = r.sent ? 'Gelukt! Je kreeg net een proefmelding.' : 'Aangezet, maar de proefmelding kon niet verstuurd worden. Probeer "Proefmelding".';
    toast(r.sent ? 'Meldingen staan aan. Je kreeg net een proefmelding.' : 'Meldingen staan aan.', 'ok', 'bell');
  } catch (e) {
    // foutmeldingen van de browser zijn in het Engels: vertaal de bekende
    const m = String((e && e.message) || '');
    app.pushErr = /permission|NotAllowed/i.test(m) || (e && e.name === 'NotAllowedError')
      ? (app.inApp() || app.onAndroid ? 'Je gsm weigert meldingen voor dit spel. Zet ze aan via Instellingen › Apps › Rijken van de Vallei › Meldingen (of in Chrome bij de site-instellingen).' : 'Je browser weigert meldingen voor dit spel. Zet ze aan bij de site-instellingen (slotje naast het adres).')
      : /push service|AbortError|network/i.test(m) || (e && e.name === 'AbortError')
        ? 'De meldingendienst van je gsm is niet bereikbaar. Controleer je internet en probeer opnieuw.'
        : /[a-z] (failed|error)|^[A-Z][a-z]+Error/.test(m) ? `Het lukte niet (${m}).` : (m || 'Het lukte niet.');
    toast(`Meldingen aanzetten lukte niet: ${app.pushErr}`, 'err', 'bell');
  } finally {
    app.pushBusy = false;
    renderPanel(true);
    refreshPushCards();
  }
}

// één soort melding aan of uit op dit toestel (aanval op je stad of een clanlid, bouwer vrij, je leger komt aan)
async function setPushPref(k) {
  if (!app.pushPrefs || !app.pushEndpoint || !(k in app.pushPrefs)) return;
  const before = { ...app.pushPrefs };
  app.pushPrefs = { ...before, [k]: !before[k] }; // meteen tonen; de server bevestigt
  refreshPushCards();
  try {
    const r = await post('/push/prefs', { endpoint: app.pushEndpoint, [k]: app.pushPrefs[k] });
    if (r.prefs) app.pushPrefs = r.prefs;
  } catch (e) {
    app.pushPrefs = before;
    toast(e.message, 'err', 'bell');
  }
  refreshPushCards();
}

async function disablePush() {
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) { await post('/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
  } catch (e) { console.warn('meldingen', e); }
  app.pushOn = false; app.pushNote = null; app.pushErr = null;
  toast('Meldingen staan uit op dit toestel.', '', 'bell');
  renderPanel(true);
  refreshPushCards();
}

let town = null;
let world = null;
let authWorld = null;
let battle = null;
let visit = null; // het dorp van een clanlid dat je nu bezoekt (visit.js)

// ---------- meldingen ----------
function toast(msg, type = '', ic = null, action = null) {
  // staat dezelfde fout er nog? Dan die opnieuw tonen in plaats van ze op te stapelen (snel tikken op een gsm)
  const same = /^err/.test(type) && !action && [...$('#toasts').children].find((x) => x.dataset.err === msg);
  if (same) same.remove();
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  if (/^err/.test(type)) el.dataset.err = msg;
  if (action) { const [a, arg] = action.split(':'); el.dataset.action = a; if (arg) { el.dataset.chan = arg; el.dataset.id = arg; } el.classList.add('tap'); }
  const name = ic || (type === 'err' ? 'bell' : type === 'ok' ? 'star' : 'scroll');
  el.innerHTML = `${UI.icon(name)}<span>${UI.esc(msg)}</span>`;
  const box = $('#toasts');
  while (box.children.length >= 4) box.firstElementChild.remove();
  $('#toasts').appendChild(el);
  if (action) el.addEventListener('click', () => setTimeout(() => el.remove(), 0)); // aangetikt: niet over het venster blijven hangen
  setTimeout(() => el.remove(), / long/.test(type) ? 7000 : type === 'err' ? 4500 : 3200); // 'ok long': belangrijk nieuws blijft wat langer staan
}

// ---------- opstarten ----------
async function boot() {
  // /state loopt al (index.html); de 3D-beelden van vorige keer worden ondertussen uit de cache gehaald
  const stateP = early('state', '/state');
  stateP.catch(() => {});
  try {
    app.info = await early('info', '/info');
  } catch (e) {
    showAuth(e.maintenance ? e.message : `Kan de server niet bereiken: ${e.message}`);
    if (e.maintenance) setTimeout(() => location.reload(), 20000);
    return;
  }
  if (app.info.world && app.info.world.rules) S3.setCivLook(app.info.world.rules.civLook); // ook voor de volkskeuze bij het aanmelden
  if (!app.info.world) {
    showAuth('Er is nog geen wereld aangemaakt. De spelleider moet eerst <a href="/admin.html">/admin.html</a> openen.');
    return;
  }
  try {
    // kort wachten op de 3D-beelden: zo start de stad meteen in 3D (anders eerst alles in 2D, dat kost extra werk)
    const [data] = await Promise.all([stateP, Promise.race([S3.preloaded, new Promise((r) => setTimeout(r, 2500))])]);
    startGame(data);
  } catch (e) {
    if (e.status === 401) showAuth();
    else showAuth(e.message);
    if (e.maintenance) setTimeout(() => location.reload(), 20000);
  }
}

function hideSplash() {
  const s = $('#splash');
  if (s) { s.classList.add('hide'); setTimeout(() => s.remove(), 700); }
}

// inschrijven: zelf een volk kiezen, of (twee vaste clans) de uitleg dat het volk geloot wordt
function fillCivPicker() {
  const w = app.info && app.info.world;
  const draw = !!(w && w.rules && w.rules.drawCiv);
  $('#civTitle').textContent = draw ? 'Je volk wordt geloot' : 'Kies je volk';
  $('#civPicker').className = draw ? 'civ-draw' : 'civ-grid';
  $('#civPicker').innerHTML = draw ? UI.civDrawHtml() : UI.civPickerHtml();
  if (draw) $('#clanHint').textContent = 'Je komt vanzelf in een van de twee clans. Je stad ligt op een cirkel, in de helft van jouw clan: je bondgenoten wonen dus dicht bij jou.';
}

function showAuth(msg) {
  hideSplash();
  $('#auth').hidden = false;
  $('#game').hidden = true;
  const w = app.info && app.info.world;
  const f = (t) => new Date(t).toLocaleString('nl-BE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  let html = msg || '';
  if (w && !msg) {
    const peace = w.peaceMs > 0 ? `${UI.icon('dove')} Nieuwe spelers krijgen ${UI.peaceText(w.peaceMs)} vrede.` : 'Er is geen vrede: aanvallen kan meteen.';
    const phase = { lobby: `Het seizoen start op <b>${f(w.startAt)}</b>. ${peace}`, war: `${UI.icon('swords')} Het seizoen is bezig. ${peace}` }[w.phase];
    html = `${phase}<br>${app.info.players} heerser(s) in de vallei · teams van ${w.teamSize}`;
    $('#joinCodeRow').hidden = !w.needsCode;
  }
  $('#authInfo').innerHTML = html;
  if (!authWorld) {
    authWorld = new WorldView($('#authCanvas'));
    authWorld.cam.enabled = false;
    const seed = w ? w.seed : 12345;
    authWorld.setWorld(seed, w ? w.size : 56);
    authWorld.setData({ towns: [], camps: [], teams: [] }, null, null);
    authWorld.cam.zoom = 1.3;
    authWorld.centerOnTile(20, 24);
  }
}

// meldingen over afgewerkte gebouwen bundelen
let celebrateQueue = [];
let celebrateTimer = null;
function flushCelebrate() {
  const q = celebrateQueue;
  celebrateQueue = [];
  const at = app.visit ? 'In jouw stad: ' : ''; // op bezoek: het gaat niet over het dorp dat je ziet
  const tc = q.find((b) => b.type === 'tc');
  if (tc) toast(`${at}Je volk leeft nu in het ${UI.AGES_NAME(tc.level)}!`, 'ok', 'crown');
  const rest = q.filter((b) => b.type !== 'tc');
  if (rest.length === 1) {
    const b = rest[0];
    toast(`${at}${BUILDINGS[b.type].name} ${b.level === 1 ? 'is klaar' : `is nu niveau ${b.level}`}`, 'ok', 'hammer');
  } else if (rest.length > 1) {
    toast(`${at}${rest.length} bouwwerken zijn klaar`, 'ok', 'hammer');
  }
}

function startGame(data) {
  hideSplash();
  $('#auth').hidden = true;
  $('#game').hidden = false;
  if (!town) {
    town = new TownView($('#townCanvas'));
    world = new WorldView($('#worldCanvas'));
    town.onSelect = (b) => { app.pickStack = town.pickStack; app.selBuilding = b ? b.id : null; app.selWall = b && b.type === 'wall' ? town.selWall : null; renderPanel(); openPanelMobile(!!b); };
    town.onGate = async (i, j) => { if (await placeGate(i, j)) setMode(null); };
    town.onPlace = placeBuilding;
    town.onCancelPlace = cancelPlace;
    town.onMove = moveBuilding;
    town.onMoveWalls = moveWalls;
    town.onNotice = (msg, ic) => toast(msg, '', ic || 'move');
    town.onMoveChange = renderMoveHint;
    town.onMoveEnd = () => { if (!app.placing && !app.mode) $('#placeHint').hidden = true; renderPlacePill(); };
    town.onHarvest = (node, walker) => harvestNode(node.id, walker ? walker.job : null);
    town.onSelChange = (sel) => {
      const g = sel && (sel.type === 'group' || sel.type === 'unit') ? sel.id : null;
      const changed = g !== app.selGroup;
      app.selGroup = g;
      renderSelHint();
      if (changed && app.view === 'town') renderPanel();
    };
    town.onFieldOrder = fieldOrder;
    town.onFieldOrders = fieldOrders;
    town.onBuyLot = async (li, lj) => { await act('/land', { li, lj }, 'Grond gekocht! Je kan er nu bouwen.'); };
    town.onWalls = async (tiles, remove) => {
      if (remove) { await removeWalls(tiles); return; }
      const r = await act('/walls', { tiles, remove: false });
      if (r) toast(`${tiles.length === 1 ? 'Muurstuk' : `${tiles.length} muurstukken`} in aanbouw: ${masonsText()}`, 'ok', 'hammer');
    };
    town.onHarvested = (node) => (node.xm ? toast('Een verloren cadeau! Je clan is een stap dichter bij de Kerstman.', 'ok', 'gift', 'xmasOpen') : toast(`Je dorpeling bracht ${node.amount} ${RES_NAMES[node.res].toLowerCase()} mee!`, 'ok', 'star'));
    town.onCelebrate = (b) => {
      celebrateQueue.push(b);
      clearTimeout(celebrateTimer);
      celebrateTimer = setTimeout(flushCelebrate, 250);
    };
    town.calm = !!store.get('rvs-calm');
    renderLightBtn();
    renderCalmBtn();
    world.onSelect = () => { renderPanel(); openPanelMobile(!!world.selected); };
    app.views = { town, world };
  }
  app.seenReports = data.unseenReports;
  applyState(data, true);
  const tc = data.town.state.buildings.find((b) => b.type === 'tc');
  town.centerOn(tc);
  setInterval(tick, 1000);
  setInterval(poll, 20000);
  // de wereldkaart alvast op de achtergrond voorbereiden (anders hapert het even als je ze voor het eerst opent)
  setTimeout(() => { if (!app.map) loadMap(true); }, 6000);
  initPush();
  // geopend vanuit een melding: een chatmelding opent dat gesprek, een leger dat bijna aankomt de keuze; daarna het adres opruimen
  const opened = location.href;
  if (location.search) history.replaceState(null, '', location.pathname);
  // het spel stond al open en je tikte op een melding (sw.js): ook dan naar dat gesprek
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'notify-open') openLink(e.data.url); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { poll(); clearChatNotes(); checkBuild(); } else pumpField(true); });
  // enkel echte invoer (isTrusted): een script in de pagina kan zo geen activiteit nabootsen (speeltijd, menscontrole)
  for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, (e) => { if (e.isTrusted) activeAt = Date.now(); }, { capture: true, passive: true });
  checkBuild(!new URL(opened).search);
  setInterval(() => checkBuild(), 5 * 60000);
  clearChatNotes();
  setTimeout(() => openLink(opened), 600);
  maybeShowIntro();
  setTimeout(checkNews, 4000);
  setTimeout(offerGuide, 1200);
}

// ---------- nieuwe versie van het spel ----------
// Wie het spel lang open laat (een tabblad op de pc, de app op de gsm), draait anders nog de oude code en mist wat er
// intussen bij kwam (zoals de heuvelstad). scripts/deploy.sh schrijft bij elke publicatie /version.txt. Verandert die,
// dan laadt het spel zichzelf opnieuw: als je terugkomt naar het spel, of zodra je even niets doet. Nooit tijdens een
// slag of replay, en niet terwijl je een gebouw of muur plaatst.
// Een gsm die een gesloten pagina herstelt (of 'terug' in de browser), haalt de scripts zonder navragen uit zijn cache: dan start het spel met
// oude code, terwijl wat later geladen wordt (updates.js) wel nieuw is. Daarom vergelijken we met de versie van deze code zelf (BUILD),
// niet met wat version.txt bij de start zei, en herladen we dan meteen (fresh = net gestart, nog niets gedaan).
let buildId = BUILD || null;
let newBuild = '';
// laatste klik, toets of scroll; na een automatische herlaadbeurt (nieuwe versie) de oude waarde, zodat een spel dat
// onbeheerd openstaat niet opnieuw als 'bezig' telt
let activeAt = Date.now();
try { activeAt = Number(sessionStorage.getItem('rvs-active-at')) || activeAt; sessionStorage.removeItem('rvs-active-at'); } catch { /* geen opslag */ }
const bootAt = activeAt;
let buildRetry = 0;
// hooguit één keer herladen per versie: geeft de cache daarna nog altijd oude code, dan niet eindeloos opnieuw
function mayReload(v) {
  try { if (sessionStorage.getItem('rvs-build-try') === v) return false; sessionStorage.setItem('rvs-build-try', v); return true; } catch { return false; }
}
async function checkBuild(fresh = false) {
  clearTimeout(buildRetry);
  if (!newBuild) {
    try {
      const r = await fetch('/version.txt', { cache: 'no-store' });
      const v = r.ok ? (await r.text()).trim() : '';
      if (v && v.length <= 80 && !/[<\s]/.test(v)) { if (buildId == null) buildId = v; else if (v !== buildId) newBuild = v; }
    } catch { /* offline: later opnieuw */ }
  }
  if (!newBuild || (battle && battle.open) || app.placing || app.mode) return;
  if (document.hidden || Date.now() - activeAt > 90000 || (fresh && !app.modal && activeAt === bootAt)) {
    if (!mayReload(newBuild)) { buildId = newBuild; newBuild = ''; return; }
    try { sessionStorage.setItem('rvs-active-at', String(activeAt)); } catch { /* privé-venster */ }
    location.reload();
  }
  else buildRetry = setTimeout(() => checkBuild(), 30000); // je bent nog bezig: straks opnieuw proberen
}

// ---------- nieuws (updates.js wordt pas na het opstarten geladen) ----------
// gelezen en gemeld onthouden we per wereld en per speler: in een nieuwe wereld staat het nieuws dus weer op 'nieuw'
const newsKey = (k) => `rvs-news-${k}-${app.data.world.seed}-${app.data.me.id}`;
const newsSeen = () => Number(store.get(newsKey('seen'))) || 0;
// wanneer deze speler begon (artikels van daarvoor zijn voor hem geen nieuws)
const joinedAt = () => (app.data ? app.data.me.peaceEnd - app.data.world.peaceMs : 0);
function markNewsSeen(id) {
  if (id > newsSeen()) store.set(newsKey('seen'), id);
  const b = $('#badgeNews'); if (b) b.hidden = true;
}
// De uitleg met beelden over verkennen (spyguide.js): één keer vanzelf, de eerste keer dat je inlogt nadat ze er kwam (per speler en toestel,
// gevraagd 2/1). Staat er iets anders open (een slag, een venster), dan even later. Wie nog maar net begint, krijgt eerst de gewone hulp: die ziet ze de volgende keer.
const GUIDE = 'rvs-guide-spy';
function offerGuide() {
  const d = app.data; if (!d || !d.me) return;
  const seen = store.get(GUIDE) || [];
  if (seen.includes(d.me.name) || d.world.ended || app.now() - joinedAt() < 30 * 60000) return;
  if (app.modal || document.hidden || inLiveBattle() || $('#game').hidden || document.querySelector('#battleAsk:not([hidden])')) { setTimeout(offerGuide, 4000); return; }
  store.set(GUIDE, [...seen, d.me.name].slice(-20));
  openModal('guide', 'spy');
}

async function checkNews() {
  try {
    const N = await import('./updates.js'); N.newsOptions(app.data.world);
    const fresh = N.unreadUpdates(newsSeen(), joinedAt());
    const b = $('#badgeNews');
    if (b) { b.hidden = !fresh.length; b.textContent = fresh.length; b.classList.toggle('pulse', fresh.length > 0); }
    // één keer per artikel een melding (tik = lezen)
    const top = fresh[0];
    if (top && top.id > (Number(store.get(newsKey('told'))) || 0)) {
      store.set(newsKey('told'), top.id);
      toast(`Nieuw in het spel: ${top.title}`, 'chatmsg', 'news', 'news');
    }
  } catch { /* geen nieuws: niet erg */ }
}

function maybeShowIntro() {
  const key = `rvs-intro-${app.data.world.startAt}-${app.data.me.id}`;
  if (!store.get(key)) {
    store.set(key, 1);
    openModal('help');
  }
}

// ---------- spelstatus ----------
function applyState(data, first = false, asked = null) {
  setHuman(data.human); // menscontrole: tot wanneer de bevestiging geldt (humancheck.js)
  const prevTeam = app.data && app.data.me.teamId;
  // Gaf je intussen een bevel aan je troepen (asked = fieldSeq toen we dit vroegen)? Dan houden we onze eigen stad: dit antwoord kent dat
  // bevel misschien nog niet, en zou je troepen even terugzetten.
  if (app.data && (fieldQueue.length || (asked != null && asked !== fieldSeq)) && data.town.id === app.data.town.id) data.town.state = app.data.town.state;
  else app.serverState = data.town.state;
  app.data = data;
  // van clan gewisseld (ook als de andere kant je verzoek aanvaardde of je clan je buitenzette): bondgenoten en kaart opnieuw
  if (prevTeam != null && prevTeam !== data.me.teamId) {
    app.team = null;
    if (!app.chat.resetTeam) { app.chat.resetTeam = true; app.chat.last.team = null; toast(`Je zit nu in ${data.team.name}.`, 'ok', 'flag'); }
    setTimeout(() => loadMap(true), 0);
    if (app.visit) setTimeout(refreshVisit, 0); // op bezoek bij iemand van je vorige clan: dat kan niet meer
  }
  S3.setCivLook(UI.rulesOf(app).civLook); // eigen uitzicht per volk: enkel als dit seizoen het zegt (seasonRules)
  UI.setCiv(data.town.state.civ);
  app.canAct = data.world.phase === 'war' && !data.world.ended;
  app.inPeace = app.now() < data.me.peaceEnd;
  // Koning van de Heuvel: een nieuwe heuvelstad of een andere koning → kaart opnieuw; het spel is gedaan → eindscherm (één keer)
  const hk = data.hill ? `${data.hill.id || 0}|${data.hill.teamId || 0}|${data.hill.bot ? 1 : 0}|${data.hill.next || 0}` : '';
  if (app.hillKey != null && app.hillKey !== hk) setTimeout(() => loadMap(true), 0);
  app.hillKey = hk;
  // een eigen leger bij een roverskamp aangekomen (of omgekeerd omdat het kamp weg is), of een slag die je er zelf bestuurde is
  // gedaan: kaart opnieuw (het kamp kan verdwenen zijn of rovers verloren hebben, en elders kunnen nieuwe rovers opduiken)
  const ck = (data.marches || []).filter((m) => m.own && m.to && m.to.kind === 'camp' && (m.status === 'out' || m.status === 'battle')).map((m) => m.id + m.status).join(',');
  if (app.campKey != null && app.campKey !== ck && app.map) setTimeout(() => loadMap(true), 0);
  app.campKey = ck;
  titleNews(data);
  if (data.world.ended && !app.endShown) { app.endShown = true; setTimeout(() => openModal('end'), first ? 1500 : 0); }
  town.setTown(data.town.id, data.team.color);
  computeLive(true);
  // clanuitdagingen: het bouwwerk, het veld en de karavaan op de kaart, met vijandelijke karavanen; begint of eindigt er een: kaart opnieuw
  world.setQuests(data.quests);
  const qk = data.quests ? data.quests.cur.map((q) => `${q.id}${q.status}`).join('|') : '';
  if (app.questKey != null && app.questKey !== qk) setTimeout(() => loadMap(true), 0);
  app.questKey = qk;
  siteNews(data.quests, first); leadNews(data, first);
  world.setXmas(data.xmas); xmasNews(data, first);
  // knop Buffs in het menu; het goudkleurige uitroepteken staat er zolang een uitdaging aangekondigd of bezig is
  $('#navBuffs').hidden = !data.quests; $('#badgeQuest').hidden = !(data.quests && data.quests.cur.length && !data.world.ended);
  world.setMarches(data.marches);
  // nieuwe rapporten
  // wie zich terugtrok en je troepen die elders meevochten, krijgen hun eigen melding: dat rapport niet nog eens melden
  const told = retreatNews(data, first) + awayFightNews(data);
  if (data.unseenReports - told > app.seenReports) toast(`${data.unseenReports - told - app.seenReports} nieuw(e) rapport(en)`, '', 'scroll');
  app.seenReports = data.unseenReports;
  const br = $('#badgeReports');
  br.hidden = !data.unseenReports; br.textContent = data.unseenReports;
  // chat: ongelezen berichten (team en iedereen) duidelijk tonen, met een melding bij een nieuw bericht
  chatState(data.chat, first);
  handleBattles(data, first);
  // inkomende aanvallen
  for (const m of data.marches) {
    if (!m.ally && m.status === 'out' && m.kind === 'attack' && !app.knownHostile.has(m.id)) { // (een verkenning zie je niet komen)
      app.knownHostile.add(m.id);
      if (!first) toast(`${m.betray ? `Verraad! Je bondgenoot ${m.player}` : m.player} stuurt een aanval naar ${m.to.name}!`, 'err', 'swords');
    }
  }
  renderAll();
}

// Het kerstverhaal: sneeuw zolang het loopt, en bij elk nieuw hoofdstuk één keer (per toestel) het verhaalvenster
function xmasNews(data, first) {
  const x = data.xmas; document.body.classList.toggle('snowing', UI.xmasLive(app) || !!(x && x.status === 'done' && data.now - x.at < 48 * 3600000));
  if (!x) { app.xmasKey = null; return; }
  const key = `${data.world.startAt}|${x.id}|${x.status}`; const seen = store.get('rvs-xmas') === key;
  if (app.xmasKey && app.xmasKey !== key) setTimeout(() => loadMap(true), 0); // de schuilplaats kwam op de kaart
  if (!app.xmasKey && !first) setTimeout(checkNews, 5000); // net aangezet: het nieuwsartikel hoort er nu bij
  app.xmasKey = key;
  if (seen || app.modal || data.world.ended) return; // (is er een venster open, dan bij een volgende peiling)
  setTimeout(() => { if (!app.modal && !inLiveBattle() && !$('#game').hidden) { store.set('rvs-xmas', key); openModal('xmas'); } }, first ? 2500 : 600);
}

// Een nieuwe titel: getal op de knop Ranglijst (tot je het venster Titels opent) en één melding per titel op dit toestel
function titleNews(data) {
  const fresh = UI.newTitles(data.me); const b = $('#badgeTitles');
  b.hidden = !fresh.length; b.textContent = fresh.length;
  const told = store.get('rvs-titles-told') || {}; const key = data.me.id + ':' + data.world.startAt; const old = told[key] || [];
  const now = fresh.filter((id) => !old.includes(id));
  if (!now.length) return;
  store.set('rvs-titles-told', { [key]: [...old, ...now].slice(-80) });
  const top = now.find(isLegend); // een legendarische titel krijgt een eigen, gouden melding
  toast(top ? `Legendarische titel verdiend: ${titleName(top)}!` : now.length === 1 ? `Nieuwe titel verdiend: ${titleName(now[0])}!` : `${now.length} nieuwe titels verdiend, onder andere ${titleName(now[0])}!`, `ok long${top ? ' legend' : ''}`, 'medal', 'titles');
}

// De Slag om de Vallei is aangekondigd: één keer per ronde (en per toestel) vragen wie het leger van de clan leidt, zolang niemand koos.
// Duidde een clanlid jou aan, dan hoor je het meteen.
function leadNews(data, first) {
  const q = UI.fieldOpen(app); if (!q) return;
  const key = `${data.world.startAt}|${q.id}`;
  if (q.cmd) {
    const told = `${key}|${q.cmd}`; const mine = q.cmd === data.me.id;
    if (mine && store.get('rvs-lead-me') !== told) toast('Jij leidt het leger van je clan in de Slag om de Vallei! Zorg dat je het spel open hebt als de slag begint.', 'ok long', 'crown', `questGo:${q.id}`);
    store.set('rvs-lead-me', mine ? told : null);
    return;
  }
  if (!UI.needLeader(app, q) || store.get('rvs-lead-ask') === key || app.modal) return; // (is er een venster open, dan bij een volgende peiling)
  setTimeout(() => {
    const now = UI.fieldOpen(app);
    if (app.modal || inLiveBattle() || $('#game').hidden || !UI.needLeader(app, now)) return;
    store.set('rvs-lead-ask', key); openModal('lead');
  }, first ? 3000 : 600);
}

// Het Koninklijke Bouwwerk van je clan kwam een bouwfase verder (tik = ernaartoe op de kaart)
function siteNews(Q, first) {
  const q = Q && Q.cur.find((x) => x.kind === 'site' && x.status === 'active'); if (!q) { app.siteStage = null; return; }
  const st = questStage(q.got, q.need); const old = app.siteStage; app.siteStage = `${q.id}|${st}`;
  if (!first && old && old !== app.siteStage && Number(old.split('|')[0]) === q.id) toast(`Het Koninklijke Bouwwerk groeit: ${UI.siteStageName(st).toLowerCase()} (${Math.floor(questPart(q.got, q.need) * 100)}%).`, 'ok', 'hammer', `questGo:${q.id}`);
}

// Je versterking (of je garnizoen in de heuvelstad) vocht mee: meteen zeggen wat je kwijt bent, ook als je pas later inlogt
// (data.awayFight = het laatste ongelezen rapport daarover). Tik = dat rapport. Geeft terug hoeveel rapporten dit meldde.
let toldFight = 0;
function awayFightNews(data) {
  const f = data.awayFight;
  if (!f || f.id <= toldFight) return 0;
  toldFight = f.id;
  const lost = Object.values(f.lost || {}).some((n) => n > 0);
  toast(`${f.title}${lost ? ` (${UI.unitsText(f.lost)})` : ''}`, lost ? 'err long' : 'ok long', 'shield', `reports:${f.id}`);
  return 1;
}

// Iemand blies zijn aanval af (m.recalled = wanneer): een melding voor wie aangevallen werd, zijn clan en de clan van de
// aanvaller. Geeft terug hoeveel ervan ook als rapport binnenkwamen (een aanval op je eigen stad).
const knownRecalls = new Set();
function retreatNews(data, first) {
  let mine = 0;
  for (const m of data.marches || []) {
    if (!m.recalled || m.own || knownRecalls.has(m.id)) continue;
    knownRecalls.add(m.id);
    if (first || !['attack', 'intercept'].includes(m.kind)) continue;
    if (m.ally) { if (m.kind === 'attack') toast(`${m.player} trekt zich terug: geen aanval op ${m.to.name}.`, '', 'back'); continue; }
    const own = m.kind === 'attack' && m.to.kind === 'town' && m.to.id === data.town.id;
    if (own) mine++;
    toast(m.kind === 'intercept' ? `De troepen van ${m.player} die een leger van je clan tegemoet gingen, trekken zich terug.`
      : `${m.player} trekt zich terug! De aanval op ${m.to.name} gaat niet door.`, 'ok long', 'shield', own ? 'reports' : null);
  }
  return mine;
}

// ---------- veldslagen ----------
const knownBattles = new Map();
// zit je in een echte slag? (een replay bekijken of een oude slag overspelen telt niet: een aanval die binnenkomt, verschijnt er gewoon boven)
const inLiveBattle = () => !!(battle && battle.open && !battle.rp && !battle.duel);
// zit je in een slag die echt telt? (een oefenslag of vriendschappelijke slag mag een echte keuze niet tegenhouden)
const inRealBattle = () => inLiveBattle() && !(battle.b && (battle.b.kind === 'practice' || battle.b.kind === 'friendly'));
const readyBattles = new Set(); // slagen die we openden omdat ze klaar waren om te beginnen (zelf besturen)

function battleView() {
  if (!battle) {
    battle = new BattleView({
      now: () => app.now(), get, post, toast, unitThumb: UI.unitThumb, practice: (role) => startPractice(role),
      friendly: (to, role) => challengeFriendly(to, role),
      openReports: () => openModal('reports'), openReplay: (id) => openReplay(id),
      onClose: () => { renderAlert(); setTimeout(refresh, 400); },
    });
    window.__battle = battle; // handig bij het debuggen in de console
  }
  return battle;
}

// oefenslag starten (30 tegen 30 tegen de computer)
async function startPractice(role) {
  try {
    const r = await post('/battle/practice', { role });
    knownBattles.set(r.battle.id, r.battle.status); // ('choose': de eerste peiling van de slag bouwt het slagveld op)
    openBattle(r.battle.id, r.battle);
  } catch (e) { toast(e.message, 'err', 'swords'); }
}

// replay van een automatisch verlopen slag (24 uur): het recept van de server, de browser speelt de slag na
// (share = het bericht in de clanchat bij een gedeeld rapport: dan mag je de replay van een clanlid bekijken)
// self: niet kijken maar de slag zelf overspelen (zonder gevolgen, enkel in de browser)
async function openReplay(id, share = null, self = false) {
  try {
    const { replay } = await get(`/replay?id=${id}${share ? `&share=${share}` : ''}`);
    closeModal(); hideAsk();
    if (self) battleView().showDuel(replay); else battleView().showReplay(replay);
  } catch (e) { toast(e.message, 'err', 'swords'); }
}

// replay van een overval van de barbaren (het recept staat in het logboek van je stad)
function openRaidReplay(lid) {
  const s = app.live;
  const e = s && s.terr && (s.terr.log || []).find((x) => x.id === lid);
  if (!e || !e.rp) { toast('Deze replay is niet meer beschikbaar.', 'err', 'swords'); return; }
  closeModal(); hideAsk();
  battleView().showReplay(raidReplay(s, e, { town: app.data.town.name, name: app.data.me.name, color: app.data.team.color }));
}

function openBattle(id, b = null) {
  hideAsk();
  battleView().show(id, b);
}

function handleBattles(data, first) {
  for (const b of data.battles || []) {
    const prev = knownBattles.get(b.id);
    knownBattles.set(b.id, b.status);
    const mine = b.role === 'att' ? b.attMode : b.defMode;
    if (b.kind === 'friendly') { friendlyNews(b, prev, mine, first); continue; }
    if (b.kind === 'valley') { valleyNews(b, prev, first); continue; }
    if (b.kind === 'practice' || b.kind === 'raid') continue; // oefenslag en overval: geen meldingen, die open je zelf
    // de tegenstander blies de aftocht terwijl je niet meekeek (wie meekijkt, leest het op het eindscherm)
    if (b.status === 'done' && prev && prev !== 'done' && b.result && !first && !(battle && battle.open && battle.id === b.id)) {
      if (b.role === 'def' && b.result.retreat) toast(`${b.attName || 'De aanvaller'} trok zich terug uit de slag${b.kind === 'field' ? '' : ` bij ${b.title}`}: gewonnen!`, 'ok long', 'shield', 'reports');
      else if (b.role === 'att' && b.result.dretreat) toast(`${b.defName || 'De verdediger'} trok zich terug uit de open veldslag: je leger trekt verder.`, 'ok long', 'swords', 'reports');
    }
    // ook boven een oefenslag of vriendschappelijke slag: een echte aanval gaat voor
    if (!prev && b.status !== 'done' && b.role === 'def') toast(b.kind === 'field' ? `Je troepen staan tegenover het leger${b.attName ? ` van ${b.attName}` : ''}: open veldslag!` : `${b.title} wordt aangevallen${b.attName ? ` door ${b.attName}` : ''}!`, 'err', 'swords');
    else if (!prev && b.status !== 'done' && b.role === 'att' && b.kind === 'field') toast('Je leger wordt onderweg tegengehouden: open veldslag!', 'err', 'swords');
    // de tegenpartij koos om zelf te besturen: bekijk of neem alsnog het bevel over
    if (b.status === 'live' && prev && prev !== 'live' && mine !== 'manual' && !inLiveBattle()) {
      toast(`De slag bij ${b.title} is begonnen. Klik bovenaan om mee te kijken.`, '', 'swords');
    }
    if (b.status === 'live' && mine === 'manual' && !inLiveBattle() && prev !== 'live') openBattle(b.id);
    // het leger is er en jij bestuurt zelf: de slag openen. Haar peiling bouwt het slagveld op (dat doet de server niet in een
    // ander verzoek, zie START_GRACE in game.js). Eén keer per slag.
    else if (b.status === 'choose' && mine === 'manual' && b.chooseUntil <= app.now() + 1000 && !inLiveBattle() && !readyBattles.has(b.id)) {
      readyBattles.add(b.id);
      openBattle(b.id);
    }
  }
  const ask = $('#battleAsk');
  if (ask && !ask.hidden && ask.dataset.kind === 'friendly') {
    const b = (data.battles || []).find((x) => x.id === Number(ask.dataset.id));
    if (!b || b.status !== 'invite') hideAsk();
  } else if (ask && !ask.hidden && ask.dataset.kind === 'arrival') {
    // gekozen op een ander toestel (of met de knop in de melding), of het leger keerde om
    const a = data.marches.find((x) => x.id === Number(ask.dataset.id));
    if (!a || a.status !== 'out' || UI.preChoiceOf(a)) hideAsk();
  }
  // Team-venster open: de openstaande uitdagingen bijwerken
  const fa = $('#friendlyAsk');
  if (fa) setHTML(fa, UI.friendlyAskHtml(app));
}

// De Slag om de Vallei: de bevelhebber krijgt de slag meteen te zien (ze wacht even op hem), de anderen kunnen meekijken
function valleyNews(b, prev, first) {
  if (b.status === 'done') {
    if (prev && prev !== 'done' && b.result && !first && !(battle && battle.id === b.id && battle.resultShown)) {
      toast(`De Slag om de Vallei is voorbij: jullie ${(b.role === 'att') === !!b.result.attWins ? 'wonnen' : 'verloren'}. Bekijk het rapport.`, '', 'trophy', 'reports');
    }
    return;
  }
  if (readyBattles.has(b.id)) return;
  readyBattles.add(b.id);
  if (!b.watch && !inLiveBattle()) { closeModal(); openBattle(b.id); } else toast(b.watch ? `De Slag om de Vallei begint! ${b.role === 'att' ? b.attName : b.defName} voert het bevel. Klik bovenaan om live mee te kijken.` : 'De Slag om de Vallei wacht op jou: jij voert het bevel! Klik bovenaan.', b.watch ? 'long' : 'err long', 'swords');
}

// ---------- vriendschappelijke slag (clanleden dagen elkaar uit; zonder gevolgen) ----------
const askedFriendly = new Set();
function friendlyNews(b, prev, mine, first) {
  const other = b.role === 'att' ? b.defName : b.attName;
  if (b.status === 'invite') {
    // je wordt uitgedaagd (je hebt nog geen keuze): één keer het venster, daarna via de balk bovenaan of het Team-venster
    if (mine || b.chooseUntil <= app.now()) return;
    const shown = !askedFriendly.has(b.id) && offerFriendly(b);
    if (shown) askedFriendly.add(b.id);
    else if (!prev && !first) toast(`${other} daagt je uit voor een vriendschappelijke slag!`, '', 'swords');
    return;
  }
  // aanvaard ('choose' = het slagveld wordt nog klaargemaakt, door de eerste peiling van de slag; daarna 'live'). Eén keer per slag.
  if (b.status === 'live' || b.status === 'choose') {
    if (readyBattles.has(b.id) || prev === 'live') return;
    readyBattles.add(b.id);
    // zelf besturen: de slag opent (ze wacht op jou tot je er bent); leidt de computer je troepen (je koos dat, of je was er
    // te lang niet), dan een seintje: overnemen kan in de slag
    if (mine === 'manual' && !inLiveBattle()) { closeModal(); openBattle(b.id); }
    else if (!prev || prev === 'invite') {
      toast(mine === 'manual' ? `${other} aanvaardde de uitdaging: de slag bij ${b.title} wacht op jou. Klik bovenaan om mee te doen.`
        : `De vriendschappelijke slag bij ${b.title} is bezig: de computer leidt je troepen. Klik bovenaan om mee te kijken of het over te nemen.`, '', 'swords');
    }
    return;
  }
  if (b.status !== 'done' || !prev || prev === 'done' || !b.result || first) return;
  const r = b.result;
  if (r.declined && mine) toast(`${other} weigerde je uitdaging.`, '', 'swords');
  else if (r.withdrawn && !mine) toast(`${other} trok de uitdaging in.`, '', 'swords');
  else if (r.expired) toast(mine ? `${other} antwoordde niet op je uitdaging.` : `De uitdaging van ${other} is verlopen.`, '', 'hourglass');
  else if (prev === 'live' && r.att && !(battle && battle.id === b.id && battle.resultShown)) { // (de uitslag niet al gezien)
    toast(`Vriendschappelijke slag bij ${b.title}: ${r.attWins ? `${r.att} won` : `${r.def} hield stand`}.`, '', 'trophy');
  }
}

// het venster 'X daagt je uit' (niet tijdens een slag en niet over een andere keuze heen); true = getoond
function offerFriendly(b) {
  if (inLiveBattle()) return false;
  let el = $('#battleAsk');
  if (el && !el.hidden && el.dataset.kind !== 'friendly') return false;
  if (!el) {
    el = document.createElement('div');
    el.id = 'battleAsk'; el.className = 'bt-ask';
    document.body.appendChild(el);
  }
  el.dataset.id = b.id; el.dataset.kind = 'friendly'; el.dataset.until = b.chooseUntil;
  el.innerHTML = UI.friendlyInviteHtml(b, app.now());
  el.hidden = false;
  return true;
}

// een uitdaging die op jouw antwoord wacht
const friendlyInvite = () => (app.data.battles || []).find((b) => b.kind === 'friendly' && b.status === 'invite' && !(b.role === 'att' ? b.attMode : b.defMode) && b.chooseUntil > app.now());

async function challengeFriendly(to, role, el = null) {
  if (el) el.disabled = true;
  try {
    const r = await post('/friendly/challenge', { to, role });
    knownBattles.set(r.battle.id, 'invite');
    toast(r.msg, 'ok', 'swords');
    const d = el && el.closest('details'); if (d) d.open = false;
    await refresh();
  } catch (e) { toast(e.message, 'err', 'swords'); }
  if (el) el.disabled = false;
}

async function answerFriendly(id, accept, mode) {
  const btns = [...document.querySelectorAll(`[data-action="friendlyAnswer"][data-id="${id}"]`)];
  for (const x of btns) x.disabled = true;
  try {
    const r = await post('/friendly/answer', { id, accept, mode });
    const ask = $('#battleAsk');
    if (ask && ask.dataset.kind === 'friendly' && Number(ask.dataset.id) === id) hideAsk();
    knownBattles.set(id, r.battle.status);
    if (r.battle.status === 'live' || r.battle.status === 'choose') { // ('choose': de peiling van de slag bouwt het slagveld op)
      readyBattles.add(id);
      const mine = r.battle.role === 'att' ? r.battle.attMode : r.battle.defMode;
      if (mine === 'manual') { closeModal(); openBattle(id, r.battle); }
      else toast('De computer leidt je troepen. Klik bovenaan om mee te kijken of het over te nemen.', '', 'hourglass');
    } else if (r.msg) toast(r.msg, 'ok', 'swords');
    await refresh();
  } catch (e) {
    toast(e.message, 'err', 'swords');
    for (const x of btns) x.disabled = false;
  }
}

// ---------- je leger komt bijna aan (of je wordt aangevallen): zelf besturen of automatisch ----------
// Vanaf COMMAND.choiceMs vooraf: één keer het venster voor wie nog niet koos, en tot de aankomst de aftelbalk (renderArrival). Bij de
// aankomst begint de slag meteen; wie niets koos, laat ze automatisch verlopen.
const askedArrivals = new Set();
const arrivals = () => {
  const now = app.now();
  return app.data.marches.filter((m) => UI.canPreChoose(app, m) && m.status === 'out' && m.arriveAt > now && m.arriveAt - now <= COMMAND.choiceMs)
    .sort((a, b) => a.arriveAt - b.arriveAt);
};
// id = dit leger (bv. geopend vanuit de melding), anders het eerste waarvoor je de vraag nog niet kreeg
function offerArrival(id = null) {
  const m = arrivals().find((x) => !UI.preChoiceOf(x) && x.arriveAt > app.now() + 3000 && (id ? x.id === id : !askedArrivals.has(x.id)));
  if (!m || inRealBattle()) return;
  let el = $('#battleAsk');
  if (el && !el.hidden && el.dataset.kind !== 'friendly') return; // eerst de andere vraag
  if (!el) {
    el = document.createElement('div');
    el.id = 'battleAsk'; el.className = 'bt-ask';
    document.body.appendChild(el);
  }
  askedArrivals.add(m.id);
  el.dataset.id = m.id; el.dataset.kind = 'arrival'; el.dataset.until = m.arriveAt;
  el.innerHTML = UI.arrivalAskHtml(app, m);
  el.hidden = false;
}

function hideAsk() {
  const el = $('#battleAsk');
  if (el) el.hidden = true;
}

document.addEventListener('click', (e) => {
  const rd = e.target.closest('#battleAsk [data-bact="raid"]');
  if (rd && !rd.disabled) {
    if (rd.dataset.mode === 'manual') defendRaid();
    else { hideAsk(); toast('Je soldaten, muur en torens vechten de overval automatisch uit.', '', 'hourglass'); }
  }
});

function activeBattle() {
  return (app.data.battles || []).find((b) => b.status === 'live' || (b.status === 'choose' && (b.role === 'att' ? b.attMode : b.defMode)));
}

// De metselaars (muurstukken in aanbouw en het herstel van de muur) zijn klaar: melden. Niet als de speler ze annuleerde.
function wallNews(s) {
  const was = app.wallWas;
  const w = { q: wallQueue(s).length, n: (s.walls || []).length + (s.gates || []).length, fix: !!s.wallFix, hurt: s.wallHp != null };
  app.wallWas = w;
  if (!was) return;
  if (was.q && !w.q && w.n > was.n) toast(wallEnclosed(s) ? 'Je muur is klaar: je stad is volledig ommuurd!' : 'Je muurstukken staan er.', 'ok', 'castle');
  if (was.fix && !w.hurt && s.buildings.some((b) => b.type === 'wall' && b.level > 0)) toast('Je muur is weer helemaal heel.', 'ok', 'castle');
}
// 'klaar over 12 min' voor alles wat de metselaars nog te doen hebben
function masonsText() {
  const w = wallWork(app.live); const last = w[w.length - 1];
  if (!last) return 'klaar';
  const ms = Math.max(0, last.end - app.now());
  return `alles klaar over ${ms < 3600000 ? `${Math.max(1, Math.round(ms / 60000))} min` : fmtDuration(ms)}`;
}
// een poort: meteen in een muur die er staat, anders metselen ze eraan
async function placeGate(i, j) {
  const r = await act('/gate', { i, j });
  if (r) toast(wallJobAt(app.live, tileIndex(i, j)) ? `Poort in aanbouw: ${masonsText()}` : 'Poort gebouwd', 'ok', wallJobAt(app.live, tileIndex(i, j)) ? 'hammer' : '');
  return r;
}
// muurstukken afbreken, of annuleren als ze nog in aanbouw zijn
async function removeWalls(tiles) {
  const busy = tiles.filter(([i, j]) => wallJobAt(app.live, tileIndex(i, j))).length;
  return act('/walls', { tiles, remove: true }, busy === tiles.length ? 'Geannuleerd: je krijgt alles terug' : 'Muur afgebroken');
}

function computeLive(force) {
  const d = app.data;
  if (!d) return;
  const now = app.now();
  if (town.state === app.live) town.liveField(now); // (zo mist het beeld geen enkel schot van een gevecht: zie fieldview.js)
  const s = structuredClone(d.town.state);
  advance(s, now, d.world.speed);
  s._away = d.awayPop;
  app.live = s;
  wallNews(s);
  const sig = [
    s.builds.map((j) => `${j.bid}:${j.to}`).join(','),
    `${(s.walls || []).length}.${(s.gates || []).length}.${wallQueue(s).length}.${s.wallFix ? 1 : 0}.${s.rub ? 1 : 0}`,
    Object.entries(s.queues).map(([k, q]) => `${k}${q.length}:${q[0].done}`).join(','),
    s.buildings.map((b) => `${b.level}@${b.x},${b.y}`).join(''),
    JSON.stringify(s.units), JSON.stringify(s.villagers), s.rally,
    s.research ? s.research.id : '', Object.keys(s.tech || {}).join(','), Math.floor(s.loy ?? 100), s.vas ? s.vas.until : '',
    (s.nodes || []).map((n) => `${n.id}${n.claimed ? 'c' : ''}`).join(','),
    (s.harvests || []).map((h) => h.id).join(','),
    (s.field || []).map((g) => `${g.id}${g.pending ? 'p' : ''}${g.fight ? 'f' : ''}${g.work ? g.work.type : ''}${g.order ? g.order.type : ''}`).join(','),
    s.terr ? `${s.terr.cl.length}:${s.terr.lid}:${s.terr.camp.down}:${Object.values(s.terr.boar).join('.')}:${Object.keys(s.terr.prey || {}).join('.')}` : '', s.xm ? `${s.xm.got}.${s.xm.deer ? s.xm.deer.free || s.xm.deer.n : ''}` : '',
  ].join('|');
  if (s.terr) announceLog(s.terr);
  town.speed = d.world.speed;
  const changed = sig !== app.sig;
  app.sig = sig;
  if (changed || force) {
    town.setState(s);
    return true;
  }
  town.state = s;
  return false;
}

// nieuwe gebeurtenissen in je gebied (dier gedood, overval, ...) als melding tonen
const LOG_ICON = { deer: 'deer', 'deer-lost': 'deer', boar: 'target', prey: 'target', 'boar-lost': 'target', camp: 'swords', 'camp-lost': 'swords', 'raid-warn': 'swords', 'raid-lost': 'bell', 'raid-won': 'shield', dep: 'star' };
function announceLog(terr) {
  if (app.lastLid == null || terr.lid < app.lastLid) { app.lastLid = terr.lid; return; }
  if (terr.lid === app.lastLid) return;
  // 'raid-warn': daarvoor verschijnt het keuzevenster (offerRaid)
  for (const e of terr.log) if (e.id > app.lastLid && e.kind !== 'raid-warn') toast(e.text, /lost/.test(e.kind) ? 'err' : 'ok', LOG_ICON[e.kind] || 'star');
  app.lastLid = terr.lid;
}

async function poll() {
  if (document.hidden || !app.data || humanPending()) return;
  try {
    if (fieldQueue.length) await flushField();
    const asked = fieldSeq; const data = await get(statePath());
    app.maintNoted = false;
    applyState(data, false, asked);
    if (app.view === 'world' && Date.now() - app.mapAt > 40000) loadMap();
  } catch (e) {
    if (e.status === 401) location.reload();
    // even onderhoud: één keer zeggen waarom er niets verandert (de peiling loopt gewoon verder)
    else if (e.maintenance && !app.maintNoted) { app.maintNoted = true; toast(e.message, '', 'hammer'); }
  }
}

async function refresh() {
  try { if (fieldQueue.length) await flushField(); const asked = fieldSeq; applyState(await get(statePath()), false, asked); } catch (e) { toast(e.message, 'err'); }
}

// quiet: op de achtergrond (na het opstarten), zodat de wereldkaart klaar is als je ze opent
async function loadMap(quiet = false) {
  try {
    const map = await get('/map');
    app.map = map;
    app.mapAt = Date.now();
    world.setWorld(app.data.world.seed, app.data.world.size);
    world.speed = app.data.world.speed || 1;
    world.setData(map, app.data.town.id, app.data.me.teamId, quiet && app.view !== 'world');
    if (app.view === 'world') renderPanel();
  } catch (e) { if (!quiet) toast(e.message, 'err'); }
}

let tickN = 0;
function tick() {
  if (!app.data) return;
  tickN++;
  const changed = computeLive(false);
  renderResBar();
  if (changed || tickN % 5 === 0) {
    if (app.view === 'town') renderPanel();
    renderBuildBar();
    renderPhase(); // de balk van de heuvelstad (koning, aftellen) volgt de peiling
  }
  fightSync(); kiteTip();
  renderArrival();
  updateTimers();
  renderAlert();
  visitTick();
  const w = app.data.world;
  const now = app.now();
  if (app.inPeace && now >= app.data.me.peaceEnd) {
    app.inPeace = false;
    toast('Je vrede is voorbij! Je kan nu vijandelijke steden aanvallen, en zij jou.', 'err', 'swords');
    renderAll();
  }
  // de avondklok begint of eindigt terwijl je speelt: melden en de knoppen bijwerken
  const curfew = curfewEnd(now) > 0;
  if (app.curfew !== curfew) {
    if (app.curfew != null) {
      toast(curfew ? `De avondklok begint: tot ${hourText(CURFEW.to)} kunnen spelers elkaar niet aanvallen. Roverskampen kan je altijd aanvallen.` : 'De avondklok is voorbij: spelers kunnen elkaar weer aanvallen.', '', 'moon');
      renderPanel();
    }
    app.curfew = curfew;
  }
  if (w.phase === 'lobby' && now >= w.startAt) {
    w.phase = 'x';
    refresh();
  }
  // de barbaren trekken naar je dorp: één keer vanzelf het keuzevenster (daarna via de balk bovenaan)
  const rd = raidIncoming();
  if (rd && app.raidAsked !== rd.start) offerRaid(rd);
  offerArrival();
  const ask = $('#battleAsk');
  if (ask && !ask.hidden && ask.dataset.id === 'raid' && !rd) hideAsk();
  if (ask && !ask.hidden) {
    const until = Number(ask.dataset.until);
    const sec = Math.max(0, Math.ceil((until - now) / 1000));
    for (const el of ask.querySelectorAll('[data-askend]')) el.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    if (now > until + 1500) { hideAsk(); refresh(); }
  }
  // een slag op komst: vaker peilen (ook als je wacht op het antwoord op je uitdaging; niet als je zelf nog moet antwoorden)
  const waiting = (b) => b.status !== 'done' && !(b.status === 'invite' && !(b.role === 'att' ? b.attMode : b.defMode));
  if (tickN % 5 === 0 && (app.data.battles || []).some(waiting) && !inLiveBattle()) poll();
  // legers die net aankwamen: even later opnieuw ophalen
  if (app.data.marches.some((m) => m.arriveAt <= now && m.arriveAt > now - 1000)) setTimeout(refresh, 1500);
}

// aftelbalk: binnen 5 minuten een slag (je eigen aanval, een leger dat je tegemoet gaat, of een aanval op jouw stad)
function renderArrival() {
  const ms = arrivals();
  let el = $('#arrivalBar');
  if (!ms.length || (battle && battle.open)) { if (el) el.hidden = true; return; }
  if (!el) {
    el = document.createElement('div');
    el.id = 'arrivalBar'; el.className = 'arrival';
    $('#stage').appendChild(el);
  }
  el.hidden = false;
  setHTML(el, UI.arrivalHtml(app, ms[0], ms.length - 1));
}

function updateTimers() {
  const now = app.now();
  for (const el of document.querySelectorAll('[data-end]')) {
    const left = Number(el.dataset.end) - now;
    el.textContent = left > 0 ? fmtDuration(left) : 'klaar';
  }
  for (const el of document.querySelectorAll('[data-bend]')) {
    const a = Number(el.dataset.bstart); const b = Number(el.dataset.bend);
    el.style.width = `${Math.max(0, Math.min(100, ((now - a) / Math.max(1, b - a)) * 100))}%`;
  }
}

// ---------- weergave ----------
function renderAll() {
  renderResBar();
  renderPhase();
  renderBuildBar();
  renderPanel();
  renderViewTitle();
  renderAlert();
  renderPlacePill();
  const vb = $('#visitBar');
  vb.hidden = app.view !== 'visit';
  if (!vb.hidden) setHTML(vb, visitBarHtml(app.visit.data));
  updateTimers();
}

// ---------- op bezoek in het dorp van een clanlid (visit.js, functions/lib/visit.js) ----------
// app.visit = { data: het antwoord van de server, at: wanneer opgehaald, sel: gekozen gebouw, stack: gebouwen op die plek }.
// Vertrekken doe je via het menu of 'Naar mijn stad': switchView ruimt het bezoek op (endVisit).
const VISIT_MS = 30000; // zo vaak vernieuwen (of eerder, als er iets klaar is)
let visitSeq = 0;
let visitBusy = false;
async function openVisit(id, el = null) {
  const seq = ++visitSeq;
  if (el) el.disabled = true;
  try {
    const data = await get(`/visit?town=${id}`);
    if (seq !== visitSeq) return; // intussen ergens anders heen
    endVisit();
    closeModal();
    openPanelMobile(false);
    app.visit = { data, at: Date.now(), sel: null, stack: null };
    visit = new VisitTown($('#stage'), data, { color: app.data.team.color, speed: app.data.world.speed, calm: town.calm, from: town.cam });
    visit.onSelect = (b) => { app.visit.stack = visit.pickStack; app.visit.sel = b ? b.id : null; renderPanel(); openPanelMobile(!!b); };
    app.views.visit = visit;
    switchView('visit');
  } catch (e) { if (seq === visitSeq) toast(e.message, 'err', 'eye'); } finally { if (el) el.disabled = false; }
}

function endVisit() {
  if (visit) visit.dispose();
  visit = app.visit = app.views.visit = null;
}

async function refreshVisit() {
  const v = app.visit;
  if (!v || visitBusy) return;
  visitBusy = true;
  try {
    const data = await get(`/visit?town=${v.data.town.id}`);
    if (app.visit !== v) return;
    v.data = data;
    visit.setState(data.town.state);
    renderPanel();
    renderViewTitle();
  } catch (e) {
    // geen clanlid meer, of het dorp is weg: terug naar je eigen stad (iets anders, bv. geen netwerk: straks opnieuw)
    if (app.visit === v && (e.status === 403 || e.status === 404)) { toast(e.message, 'err', 'eye'); switchView('town'); }
  } finally { v.at = Date.now(); visitBusy = false; }
}

function visitTick() {
  const v = app.visit;
  if (!v || document.hidden || humanPending() || (battle && battle.open)) return;
  const old = Date.now() - v.at;
  if (old > VISIT_MS || (old > 3000 && visitStale(v.data, app.now() - 500))) refreshVisit();
}

// een gebouw in het bezochte dorp kiezen (null = weer het overzicht van het dorp); go = de kaart erheen
function pickVisit(id, go = false) {
  const b = id != null ? visit.state.buildings.find((x) => x.id === id) : null;
  if (!b || go) app.visit.stack = null;
  app.visit.sel = visit.selected = b ? b.id : null;
  visit.selWall = null; visit.lastPick = null;
  if (b && go) { if (b.type === 'wall' || b.rp) visit.centerOnWalls(); else visit.centerOn(b); }
  renderPanel();
}

// ---------- gebouwen die groter werden en opnieuw geplaatst moeten worden (gratis) ----------
// knop bovenaan de stad zolang er nog zijn; de eerste keer (per stad en toestel) ook een venster met uitleg
function renderPlacePill() {
  const pill = $('#rpPill');
  if (!pill || !app.live) return;
  const list = toPlace(app.live);
  const show = list.length > 0 && app.view === 'town' && !(town && town.moveB);
  pill.hidden = !show;
  if (show) setHTML(pill, `${UI.icon('move')}<span>${list.length === 1 ? `${BUILDINGS[list[0].type].name} ${BUILDINGS[list[0].type].gift ? 'neerzetten' : 'opnieuw plaatsen'}` : `${list.length} gebouwen opnieuw plaatsen`}<span class="where"> (gratis)</span></span>`);
  const key = `rvs-grew${SIZE_V > 2 ? SIZE_V : ''}-${app.data.town.id}`; // per versie van de groottes (SIZE_V) één keer
  if (UI.grown(app.live).length && app.live.szm && !app.grewAsked && !app.modal && (!store.get(key) || app.grewAgain)) {
    app.grewAsked = true;
    app.grewAgain = store.get(key) ? 0 : 1; // de eerste keer kan het welkomstvenster ervoor komen: dan nog één keer
    store.set(key, 1);
    openModal('grew');
  }
  // muren van vroeger die ingekort werden (één ring, geen lagen): één keer per stad en toestel, de eerste week
  const cut = app.live.wcut;
  const ck = `rvs-wcut-${app.data.town.id}`;
  if (cut && cut.n && !app.modal && !store.get(ck) && Date.now() - cut.t < 7 * 86400000) {
    store.set(ck, 1);
    openModal('wallcut');
  }
}

// het volgende gebouw (of het gekozen) opnieuw plaatsen: in de stad, doorschijnend op de dichtstbijzijnde vrije plek
function placeNext(id = null) {
  const list = toPlace(app.live);
  const b = (id && list.find((x) => x.id === id)) || list[0];
  if (!b || !town) return;
  if (!app.canAct) { toast('Het spel is nu niet actief.', 'err'); return; }
  closeModal();
  if (app.view !== 'town') switchView('town');
  cancelPlace();
  if (app.mode) setMode(null);
  openPanelMobile(false);
  town.startMove(b);
}

function renderResBar() {
  const live = app.live;
  const prev = app.prevRes || live.res;
  const cap = Math.max(1, UI.capacityOf(live));
  const now = Date.now();
  app.bumpUntil = app.bumpUntil || {};
  for (const r of RES) if (live.res[r] - prev[r] > cap * 0.02) app.bumpUntil[r] = now + 700;
  app.prevRes = { ...live.res };
  const bumps = RES.filter((r) => (app.bumpUntil[r] || 0) > now);
  setHTML($('#resbar'), UI.resBarHtml(live, app.data.world.speed, bumps));
}

function renderPhase() {
  // vrede (of de start) gaat voor; daarna de heuvelstad: countdown, wie ze houdt en hoe lang nog, of de winnaar
  const p = UI.phaseHtml(app.data.world, app.now(), app.data.me.peaceEnd) || (UI.xmasFirst(app) && UI.xmasBarHtml(app)) || UI.questBarHtml(app) || UI.hillBarHtml(app);
  const el = $('#phase');
  el.hidden = !p;
  if (!p) return;
  el.className = `phase ${p.cls}`;
  if (p.action) el.dataset.action = p.action; else delete el.dataset.action;
  if (p.id) el.dataset.id = p.id; else delete el.dataset.id;
  setHTML(el, p.html);
}

function renderAlert() {
  const el = $('#alert');
  const lb = activeBattle();
  if (lb) {
    el.hidden = false;
    el.dataset.action = 'battleGo';
    el.dataset.id = lb.id;
    setHTML(el, `${UI.icon('swords')}<span class="at">${lb.kind === 'valley' ? UI.esc(lb.title) : `${lb.kind === 'friendly' ? 'Vriendschappelijke slag' : 'Veldslag'} bij ${UI.esc(lb.title)}`}${lb.status === 'live' ? ' is bezig' : ''}</span><b class="ago">${lb.kind === 'valley' && !lb.watch ? 'jij voert het bevel' : lb.watch ? 'meekijken' : 'bekijken'}</b>`);
    return;
  }
  const hostile = app.data.marches.filter((m) => !m.ally && m.status === 'out' && m.arriveAt > app.now()).sort((a, b) => a.arriveAt - b.arriveAt);
  // overval van de barbaren: eerst kiezen (zelf verdedigen of automatisch), dat kan maar 15 minuten
  const raid = raidIncoming();
  if (raid) {
    el.hidden = false;
    el.dataset.action = 'raidAsk';
    setHTML(el, `${UI.icon('swords')}<span class="at">${raid.n} barbaren vallen aan!</span><b class="ago">kies · <span data-end="${raid.at}">${fmtDuration(raid.at - app.now())}</span></b>`);
    return;
  }
  // een clanlid daagt je uit (een echte aanval gaat voor)
  const fr = !hostile.length && friendlyInvite();
  if (fr) {
    el.hidden = false;
    el.dataset.action = 'friendlyShow';
    el.dataset.id = fr.id;
    setHTML(el, `${UI.icon('swords')}<span class="at">Uitdaging van ${UI.esc(fr.role === 'att' ? fr.defName : fr.attName)}</span><b class="ago">antwoorden · <span data-end="${fr.chooseUntil}">${fmtDuration(fr.chooseUntil - app.now())}</span></b>`);
    return;
  }
  if (!hostile.length) { el.hidden = true; return; }
  const m = hostile[0];
  el.hidden = false;
  el.dataset.action = 'alertGo';
  el.dataset.x = m.to.x; el.dataset.y = m.to.y;
  setHTML(el, `${UI.icon('bell')}<span class="at">${m.betray ? `Verraad door ${UI.esc(m.player)}! ` : ''}Aanval op ${UI.esc(m.to.name)}</span><b class="ago">over <span data-end="${m.arriveAt}">${fmtDuration(m.arriveAt - app.now())}</span>${hostile.length > 1 ? ` (+${hostile.length - 1})` : ''}</b>`);
}

// trekken de barbaren naar je dorp (en heb je nog niet gekozen om zelf te verdedigen)? { start, at, n } of null
function raidIncoming() {
  const r = raidNow(app.live);
  return r && !r.battle && app.now() < r.at ? r : null;
}

// keuzevenster bij een overval: zelf verdedigen (een slag in je eigen stad) of automatisch
function offerRaid(raid) {
  if (inLiveBattle()) return;
  let el = $('#battleAsk');
  if (el && !el.hidden && el.dataset.id !== 'raid' && el.dataset.kind !== 'friendly') return; // eerst de andere keuze
  if (!el) {
    el = document.createElement('div');
    el.id = 'battleAsk'; el.className = 'bt-ask';
    document.body.appendChild(el);
  }
  app.raidAsked = raid.start;
  el.dataset.id = 'raid'; el.dataset.kind = 'raid';
  el.dataset.until = raid.at;
  el.innerHTML = UI.raidAskHtml(app.live, raid, app.now());
  el.hidden = false;
}

async function defendRaid() {
  try {
    const r = await post('/raid/defend', {});
    knownBattles.set(r.battle.id, r.battle.status);
    openBattle(r.battle.id, r.battle);
    refresh();
  } catch (e) { toast(e.message, 'err', 'swords'); }
}

// uitleg bovenaan als je een dorpeling, soldaat of groep gekozen hebt
// Gekozen troepen: geen uitleg meer, enkel 'Naar huis' (als ze buiten zijn) en 'Klaar', klein rechts onderaan.
function renderSelHint() {
  const box = $('#selActions');
  const sel = town.sel;
  const g = sel && (sel.type === 'group' || sel.type === 'unit') ? town.selGroup() : null;
  const wrap = $('#buildwrap');
  if (!sel || app.placing || ((sel.type === 'group' || sel.type === 'unit') && !g)) { box.hidden = true; wrap.classList.remove('has-sel'); return; }
  wrap.classList.add('has-sel'); // op een smalle gsm: tabbladen enkel als icoon (de knoppen moeten ernaast passen)
  const out = (sel.type === 'group' && !(g.order && g.order.type === 'home' && g.pending)) || sel.type === 'unit'
    || ((sel.type === 'kind' || sel.type === 'army' || sel.type === 'groups') && sel.ids.length);
  box.hidden = false;
  setHTML(box, `${out ? `<button class="btn small" data-action="selHome">${UI.icon('home')} Naar huis</button>` : ''}<button class="btn small" data-action="cancelVillager">Klaar</button>`);
}

// muren plaatsen of grond kopen (aparte modus op de kaart)
function setMode(mode) {
  cancelPlace();
  town.clearSel();
  app.mode = mode;
  town.landMode = mode === 'land';
  town.gateMode = mode === 'gate';
  town.wallMode = mode === 'wall' ? 'build' : mode === 'wallremove' ? 'remove' : null;
  town.wallStart = null;
  const hint = $('#placeHint');
  if (!mode) { hint.hidden = true; renderBuildBar(); return; }
  hint.hidden = false;
  if (mode === 'land') {
    setHTML(hint, `<span><b>Grond kopen</b> <span class="muted">Tik op een gouden lot naast je bouwgrond.</span></span><button class="btn small" data-action="modeDone">Klaar</button>`);
  } else if (mode === 'gate') {
    setHTML(hint, `<span><b>Poort maken</b> <span class="muted">Tik op een muurstuk of een gat van één tegel in een recht stuk muur.</span></span><button class="btn small" data-action="modeDone">Klaar</button>`);
  } else {
    const rm = mode === 'wallremove';
    const wc = rm ? '' : ` <span class="muted">(${UI.wallCountText(app.live)})</span>`;
    setHTML(hint, `<span><b>${rm ? 'Muur afbreken' : 'Muur bouwen'}</b>${wc} <span class="muted">Tik op een begintegel en daarna op een eindtegel.</span></span>
      <button class="btn small" data-action="${rm ? 'wallMode' : 'wallRemove'}">${rm ? 'Bouwen' : 'Afbreken'}</button><button class="btn small" data-action="modeDone">Klaar</button>`);
  }
  openPanelMobile(false);
  renderBuildBar();
}

// opdracht voor een groep in het veld (de server controleert alles opnieuw)
// Opdrachten voor groepen in het veld voeren we meteen zelf uit (zelfde spelregels als de server), zodat
// een mannetje direct begint te lopen. De server krijgt het tijdstip mee en rekent exact hetzelfde pad na.
// Opdrachten gaan één voor één naar de server; wat nog niet bevestigd is, leggen we telkens opnieuw
// bovenop de laatste toestand van de server.
const fieldQueue = [];
let fieldBusy = false;
let fieldSeq = 0; // telt elk bevel en elk antwoord erop (zie applyState)

function applyFieldOp(s, op) {
  const at = Math.max(op.at, s.t || 0); // (zoals de server: nooit vóór de laatst bewaarde stand)
  advance(s, at, app.data.world.speed);
  if (op.action === 'sync') return null; // enkel bijrekenen (fightSync)
  if (op.action === 'send') return doFieldSend(s, op.spec || {}, op.from, op.to, op.target, at, op.pace);
  if (op.action === 'split') return doFieldSplit(s, op.id, op.units, op.to, op.target, at, op.pace, op.who || 0);
  if (op.action === 'join') return doFieldJoin(s, op.id, op.from, at);
  return doFieldOrder(s, op.id, op.to, op.target, at, op.pace);
}

// toestand van de server + de bevelen die nog onderweg zijn
function setBaseState(state) {
  let s = state;
  for (const b of fieldQueue) {
    for (const op of b.ops) {
      if (b.sent && (s.field || []).some((g) => g.t0 === op.at)) continue; // zit al in de toestand van de server
      try { const c = structuredClone(s); applyFieldOp(c, op); s = c; } catch { /* de server zal het ook weigeren */ }
    }
  }
  app.data.town.state = s;
}

// Eén nieuwe groep (op pad sturen, of een deel afsplitsen) terwijl je aan het maximum zit: laat groepen die naast elkaar staan
// eerst samengaan. Voor een heel leger of een hele soort doet town.js dat zelf (issue).
function roomFor(state, p, at) {
  if ((p.action !== 'send' && p.action !== 'split') || (state.field || []).length < FIELD.maxGroups) return [];
  const s = structuredClone(state);
  advance(s, at, app.data.world.speed); // wie intussen aankwam, staat stil en kan samengaan
  const need = (f) => {
    if (p.action === 'send') return 1;
    const g = f.find((x) => x.id === p.id);
    return g && Object.keys(g.units).some((k) => ((p.units || {})[k] || 0) < g.units[k]) ? 1 : 0;
  };
  const r = fieldRoom(s, at, need, undefined, p.id);
  return r.fits ? r.joins.map(([id, from]) => ({ action: 'join', id, from })) : [];
}

const partial = { msg: '', t: 0 }; // wat we laatst zeiden toen niet iedereen mee kon

// Eén of meer bevelen tegelijk (een heel leger = één verzoek). Ze krijgen allemaal hetzelfde tijdstip en
// worden meteen in de browser uitgevoerd; de server rekent ze op exact dat tijdstip na.
function fieldOrders(list) {
  if (!app.canAct) { toast('Het spel is nu niet actief.', 'err'); return null; }
  let s = structuredClone(app.data.town.state);
  const at = Math.max(Math.round(app.now()), s.t || 0);
  const ops = [];
  const one = list.length === 1 ? list[0] : null;
  let last = null; let err = null; let done = 0;
  for (const p of one ? [...roomFor(s, one, at), one] : list) {
    const op = { action: p.action, id: p.id, spec: p.spec, units: p.units, who: p.who || undefined, from: p.from, to: p.to, target: p.target, pace: p.pace, at };
    try {
      const c = structuredClone(s);
      last = applyFieldOp(c, op);
      s = c;
      ops.push(op);
      if (op.action !== 'join') done++;
    } catch (e) { err = err || e; }
  }
  if (!done) {
    toast(err ? err.message : 'Dat lukt niet.', 'err');
    if (one && one.action === 'send') town.clearSel();
    return null;
  }
  // een deel kon niet mee, de rest loopt wel: dat zeggen we niet bij elke tik opnieuw
  if (err && (partial.msg !== err.message || Date.now() - partial.t > 60000)) {
    partial.msg = err.message; partial.t = Date.now();
    toast(`Niet iedereen kan mee. ${err.message}`, 'err long', 'bell');
  }
  for (const op of ops) if (op.action === 'join') town.joinSquads(op.id, op.from);
  app.data.town.state = s;
  fieldSeq++;
  // nog niet verstuurde bevelen samen in één verzoek
  const tail = fieldQueue[fieldQueue.length - 1];
  if (tail && !tail.sent && tail.ops.length + ops.length <= 16) tail.ops.push(...ops);
  else fieldQueue.push({ ops, sent: false });
  computeLive(true);
  if (one && (one.action === 'send' || one.action === 'split') && last && !one.keepSel) town.setSel({ type: 'group', id: last.id });
  renderSelHint();
  renderPanel();
  pumpField();
  return last;
}

const fieldOrder = async (p) => fieldOrders([p]);

// Het eerste bevel gaat meteen naar de server; wie daarna snel na elkaar klikt (schieten, wegstappen, schieten), stuurt hooguit om de
// FIELD_GAP ms een bundel. Elk bevel heeft zijn eigen tijdstip en de server rekent het op dat moment na, dus dat verandert niets aan het
// gevecht, maar het spaart verzoeken en schrijfacties (gratis plan). now = niet wachten: voor elk ander verzoek (post hieronder) en als
// het spel naar de achtergrond gaat.
const FIELD_GAP = 2500;
let fieldSent = 0; let fieldTimer = 0; let fieldNow = false; let fieldDone = null;
function pumpField(now = false) {
  if (now) fieldNow = true;
  if (!fieldQueue.length) { fieldNow = false; return fieldDone || Promise.resolve(); }
  clearTimeout(fieldTimer);
  if (fieldBusy) return fieldDone;
  const wait = fieldNow || fieldQueue.length > 1 ? 0 : fieldSent + FIELD_GAP - Date.now();
  if (wait > 0) { fieldTimer = setTimeout(pumpField, wait); return Promise.resolve(); }
  fieldDone = sendField().finally(() => { fieldDone = null; if (fieldQueue.length) pumpField(); else fieldNow = false; });
  return fieldDone;
}
// alles wat nog klaarstaat, eerst naar de server (anders voert die een later verzoek uit op een stand waar onze bevelen nog niet in zitten)
async function flushField() { for (let k = 0; k < 5 && (fieldQueue.length || fieldBusy); k++) await pumpField(true); }
async function post(path, body) { if (path !== '/field' && fieldQueue.length) await flushField(); return send(path, body); }
addEventListener('pagehide', () => pumpField(true));

// Tijdens een gevecht (of als het net gedaan is) krijgt de server regelmatig een seintje om bij te rekenen en te bewaren: zo blijft het werk per
// verzoek klein. Wie intussen bevelen geeft, stuurt er geen: die bevelen doen hetzelfde.
function fightSync() {
  if (fieldBusy || fieldQueue.length || !app.canAct || humanPending()) return;
  const live = fightsOn(app.live); const base = fightsOn(app.data.town.state) || fieldLate(app.data.town.state);
  if ((!live && !base) || Date.now() - fieldSent < (live ? syncEvery(app.live) : 1500)) return;
  fieldQueue.push({ ops: [{ action: 'sync', at: Math.max(Math.round(app.now()), app.data.town.state.t || 0) }], sent: false });
  pumpField(true);
}
// de eerste twee gevechten met schutters op dit toestel: hoe spaar je levens?
function kiteTip() {
  if (app.view !== 'town' || !town.selFights() || app.tipFight) return;
  const g = (app.live.field || []).find((x) => x.fight && Object.keys(x.units).some((k) => SKIRMISH.range[k])); if (!g) return;
  app.tipFight = true;
  const n = store.get('rvs-tip-kite') || 0; if (n >= 2) return;
  store.set('rvs-tip-kite', n + 1);
  toast('Tip: tik op de grond om je schutters te laten wegstappen terwijl ze herladen (de ring onder hen loopt vol). Vol? Tik weer op de vijand.', 'long', 'target');
}
// er is een aanval begonnen die de bewaarde stad nog niet kent
const fieldLate = (s) => (s.field || []).some((g) => g.pending && g.order && /^(boar|camp|deer)$/.test(g.order.type) && g.t1 < app.now());

// was de server even overbelast (geen antwoord van het spel zelf), dan nog één keer: er is dan niets van uitgevoerd
async function postField(ops) {
  try { return await post('/field', { ops }); } catch (e) {
    if (!e.retry || !(e.status >= 500)) throw e;
    await new Promise((ok) => setTimeout(ok, 500));
    return post('/field', { ops });
  }
}

async function sendField() {
  fieldBusy = true;
  do {
    const b = fieldQueue[0];
    b.sent = true; fieldSent = Date.now();
    try {
      const r = await postField(b.ops); fieldSeq++;
      if (r.behind) { b.ops.splice(0, r.done); fieldNow = true; } else fieldQueue.shift(); // (behind: de server heeft nog een stuk gevecht bij te rekenen)
      app.serverState = r.state;
      setBaseState(r.state);
      if (r.errors && r.errors.length) toast(r.errors[0], 'err');
    } catch (e) {
      fieldQueue.shift();
      if (app.serverState) setBaseState(app.serverState);
      if (b.ops.some((o) => o.action !== 'sync')) toast(e.message, 'err'); // (een gemist seintje: het volgende haalt het in)
      if (e.status === 401) location.reload();
    }
    computeLive(true);
    renderAll();
    renderSelHint();
  } while (fieldQueue.length && (fieldNow || fieldQueue.length > 1));
  fieldBusy = false;
}

function readFieldUnits() {
  const units = {};
  for (const i of document.querySelectorAll('[data-field-unit]')) {
    const n = Math.floor(Number(i.value) || 0);
    if (n > 0) units[i.dataset.fieldUnit] = n;
  }
  return units;
}

function renderViewTitle() {
  const d = app.data;
  if (app.view === 'visit') { const t = app.visit.data.town; $('#viewTitle').innerHTML = `${UI.esc(t.name)}<small>Op bezoek bij ${UI.esc(t.player)}</small>`; return; }
  $('#viewTitle').innerHTML = app.view === 'town'
    ? `${UI.esc(d.town.name)}<small>${UI.esc(d.me.name)} · ${UI.esc(d.team.name)}</small>`
    : 'De Vallei<small>Wereldkaart · sleep om rond te kijken</small>';
}

// Panelen niet verversen terwijl je erop klikt of in een veld typt (anders gaan klikken verloren).
const busy = { panel: false, buildbar: false };
const pending = { panel: false, buildbar: false };
function isBusy(id) {
  if (busy[id]) return true;
  const a = document.activeElement;
  return id === 'panel' && a && $('#panel').contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName);
}
function flushPending() {
  if (pending.panel && !isBusy('panel')) renderPanel();
  if (pending.buildbar && !isBusy('buildbar')) renderBuildBar();
}
for (const id of ['panel', 'buildbar']) {
  document.getElementById(id).addEventListener('pointerdown', () => { busy[id] = true; });
}
const release = () => setTimeout(() => { busy.panel = false; busy.buildbar = false; flushPending(); }, 0);
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', release);
document.getElementById('panel').addEventListener('focusout', () => setTimeout(flushPending, 0));

function renderBuildBar(force = false) {
  const bb = $('#buildbar');
  const wrap = $('#buildwrap');
  wrap.hidden = app.view !== 'town' || !app.canAct;
  if (wrap.hidden) return;
  renderBuildToggle();
  if (!force && isBusy('buildbar')) { pending.buildbar = true; return; }
  pending.buildbar = false;
  const tab = bbTabNow();
  bb.dataset.tab = tab;
  if (tab === 'army') setHTML(bb, UI.armyBarHtml(app, app.live));
  else if (tab === 'advice') setHTML(bb, UI.adviceBarHtml(app, app.live));
  else setHTML(bb, UI.buildBarHtml(app, app.live, app.placing || (app.mode === 'wallremove' ? 'wall' : app.mode), app.data.team.color));
}

// welk tabblad onderaan: tijdens het bouwen of muren plaatsen altijd 'Bouwen'
const bbTabNow = () => (app.placing || app.mode ? 'build' : app.bbTab);

// naar een gebouw gaan (camera erheen) en het kiezen: het paneel toont dan wat het kost en de knop Verbeteren
function focusBuilding(b) {
  if (b.rp) { placeNext(b.id); return; } // staat nog nergens: eerst opnieuw plaatsen
  if (app.view !== 'town') switchView('town');
  town.clearSel();
  if (b.type === 'wall') town.centerOnWalls(); else town.centerOn(b);
  app.selBuilding = b.id; town.selected = b.id;
  app.selWall = null; town.selWall = null; app.pickStack = null; town.lastPick = null;
  renderPanel();
  openPanelMobile(true);
}

// Sluitknop bovenaan het schuifpaneel (gsm): een breed pijltje naar beneden (liggend: naar rechts, het paneel komt dan van
// rechts). Hoort bij de inhoud zelf, zodat hij bij elke verversing blijft staan; op pc verborgen (CSS).
const SHEET_CLOSE = '<button class="sheet-close" data-action="closeSheet" aria-label="Sluiten" title="Sluiten">'
  + '<svg class="sc-down" viewBox="0 0 72 20" aria-hidden="true"><path d="M6 5L36 15L66 5"/></svg>'
  + '<svg class="sc-right" viewBox="0 0 16 30" aria-hidden="true"><path d="M4 4L12 15L4 26"/></svg></button>';

// paneel wegschuiven; daarna het gekozen gebouw (of de gekozen stad) loslaten, anders blijft het gemarkeerd zonder uitleg
function closeSheet() {
  const panel = $('#panel');
  panel.classList.remove('open');
  clearTimeout(app.sheetTimer);
  app.sheetTimer = setTimeout(() => {
    if (panel.classList.contains('open')) return;
    if (app.visit) { if (app.visit.sel != null) pickVisit(null); return; }
    if (app.selBuilding == null && !app.selWall && !(world && world.selected)) return;
    app.selBuilding = null; town.selected = null; app.selWall = null; town.selWall = null; app.pickStack = null;
    if (world) world.selected = null;
    renderPanel();
  }, 280);
}

// over de sluitknop naar beneden vegen (liggend: naar rechts) sluit ook
let sheetDrag = null;
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest && e.target.closest('.sheet-close');
  sheetDrag = b ? { x: e.clientX, y: e.clientY } : null;
});
document.addEventListener('pointermove', (e) => {
  if (!sheetDrag) return;
  const side = matchMedia('(orientation: landscape) and (max-height: 540px)').matches;
  if ((side ? e.clientX - sheetDrag.x : e.clientY - sheetDrag.y) > 28) { sheetDrag = null; closeSheet(); }
});
document.addEventListener('pointerup', () => { sheetDrag = null; });

function renderPanel(force = false) {
  const panel = $('#panel');
  const key = `${app.view}|${app.selBuilding}|${app.selWall ? `${app.selWall.i},${app.selWall.j}` : ''}|${world && world.selected ? world.selected.kind + world.selected.obj.id : ''}|${app.visit ? `${app.visit.data.town.id},${app.visit.sel}` : ''}`;
  const newContext = key !== app.panelKey;
  if (!newContext && !force && isBusy('panel')) { pending.panel = true; return; }
  pending.panel = false;
  let html;
  if (app.view === 'town') {
    const b = app.selBuilding && app.live.buildings.find((x) => x.id === app.selBuilding);
    if (!b) app.selBuilding = null;
    town.selected = app.selBuilding;
    html = b ? UI.buildingPanelHtml(app, app.live, b) : UI.townOverviewHtml(app, app.live);
  } else if (app.view === 'visit') {
    html = visitPanelHtml(app, app.visit);
  } else {
    html = UI.worldPanelHtml(app, world.selected);
  }
  html = SHEET_CLOSE + html;
  if (newContext) {
    // ander gebouw of andere weergave: alles vervangen en zacht laten inschuiven
    app.panelKey = key;
    resetHTML(panel);
    setHTML(panel, html);
    panel.scrollTop = 0;
    panel.classList.remove('enter'); void panel.offsetWidth; panel.classList.add('enter');
    clearTimeout(app.enterTimer);
    app.enterTimer = setTimeout(() => panel.classList.remove('enter'), 450);
  } else {
    setHTML(panel, html);
  }
  updateTimers();
  if (panel.querySelector('#allyList') && !panel.querySelector('#allyList')._filled) fillAllyList();
}

async function fillAllyList() {
  const el = $('#allyList');
  if (!app.team) {
    try { app.team = (await get('/team')).members; } catch { el.textContent = 'Kon bondgenoten niet laden.'; return; }
  }
  const allies = app.team.filter((m) => !m.me);
  const cur = $('#allyList');
  if (!cur) return;
  cur.innerHTML = allies.length
    ? allies.map((m) => {
      // naar eenzelfde speler hooguit één karavaan per 8 uur
      const wait = app.live ? tradeWait(app.live, m.playerId, app.now()) : 0;
      return `<div class="row"><span class="grow">${UI.esc(m.player)} — ${UI.esc(m.town)}${wait > 0 ? `<br><span class="muted">volgende karavaan over ${fmtDuration(wait)}</span>` : ''}</span><button class="btn small" data-action="sendTo" data-kind="trade" data-id="${m.townId}">Karavaan</button></div>`;
    }).join('')
    : 'Je hebt (nog) geen bondgenoot.';
  cur._filled = true;
}

function renderLightBtn() {
  const b = $('#lightBtn');
  if (!b) return;
  const m = FX.getLightMode();
  b.innerHTML = UI.icon(m === 'night' ? 'moon' : m === 'day' ? 'sun' : 'sunmoon');
  b.title = { auto: 'Dag en nacht volgen je klok', day: 'Altijd dag', night: 'Altijd nacht' }[m];
}

// rustige stad: geen sfeerbeweging (dorpelingen, soldaten, dieren, rook, vlaggen...), onthouden per toestel
function renderCalmBtn() {
  const b = $('#calmBtn');
  if (!b) return;
  const on = !!(town && town.calm);
  b.innerHTML = UI.icon(on ? 'motionoff' : 'motion');
  b.classList.toggle('on', on);
  b.title = on ? 'Rustige stad: beweging staat uit (tik om weer aan te zetten)' : 'Beweging in de stad uitzetten (het spel loopt soepeler)';
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
}

// is het zijpaneel een schuifpaneel? (gsm rechtop of liggend; zie de CSS)
const sheetPanel = () => window.innerWidth <= 900 || matchMedia('(orientation: landscape) and (max-height: 540px)').matches;

// tabbladen onderaan (Bouwen, Mijn leger, Bouwadvies) en in- of uitklappen (onthouden per toestel)
function renderBuildToggle() {
  const min = !!app.bbMin && !app.placing && !app.mode;
  const wrap = $('#buildwrap');
  wrap.classList.toggle('min', min);
  const tab = bbTabNow();
  const live = app.live;
  const soldiers = live ? UI.armySummary(live, app.data).reduce((a, r) => a + r.total, 0) : 0;
  const ready = live ? UI.adviceReady(live) : 0;
  // [id, tabblad, icoon, naam, korte naam (smalle gsm), getal, uitleg]
  const tabs = [
    ['bbToggle', 'build', 'hammer', 'Bouwen', 'Bouwen', '', 'Bouwmenu'],
    ['bbArmy', 'army', 'swords', 'Mijn leger', 'Leger', soldiers ? `<b class="bdg">${UI.fmt(soldiers)}</b>` : '', 'Mijn leger: hoeveel soldaten je hebt en waar ze zijn'],
    ['bbAdvice', 'advice', 'up', 'Bouwadvies', 'Advies', ready ? `<b class="bdg go">${ready}</b>` : '', 'Bouwadvies: wat je nog kan verbeteren en waar je bouwers mee bezig zijn'],
  ];
  for (const [id, t, ic, label, short, badge, title] of tabs) {
    const btn = $(`#${id}`);
    if (!btn) continue;
    const on = t === tab;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-selected', String(on));
    btn.setAttribute('aria-expanded', String(on && !min));
    btn.title = on && !min ? `${title} (tik om in te klappen)` : title;
    const html = `${UI.icon(ic)}<span class="lb long">${label}</span><span class="lb short">${short}</span>${badge}${on ? '<i class="chev"></i>' : ''}`;
    if (btn.innerHTML !== html) btn.innerHTML = html;
  }
}

function openPanelMobile(open) {
  if (!sheetPanel()) return;
  $('#panel').classList.toggle('open', open);
}

// ---------- tekenlus ----------
let lastT = performance.now();
let modalEl = null;
const pacer = new FX.Pacer();
function frame(t) {
  // het volgende beeld eerst aanvragen: een fout in één beeld (bv. een afbeelding die onbruikbaar werd) mag het spel niet
  // voorgoed stilleggen
  requestAnimationFrame(frame);
  // hooguit ±60 beelden per seconde, ook op een scherm van 90/120 Hz (zie FX.Pacer)
  if (!pacer.ok(t)) return;
  // achter een open venster (vervaagd) is 60 beelden per seconde verspilling: 5 per seconde volstaat
  if (!modalEl) modalEl = $('#modal');
  const behind = !!(modalEl && !modalEl.hidden);
  if (behind && t - lastT < 200) return;
  const dt = t - lastT; lastT = t;
  if (visit) visit.throttled = behind;
  if (town) town.throttled = behind; // dan zegt de beeldsnelheid niets over het toestel
  if (battle && battle.open) {
    // het slagveld tekent zichzelf; de stad hoeft dan niet mee te tekenen
  } else if (!$('#game').hidden && app.data) {
    const now = app.now();
    viewNow().draw(t, dt, now);
  } else if (authWorld && !$('#auth').hidden) {
    authWorld.cam.x += dt * 0.012;
    authWorld.cam.y += dt * 0.004;
    if (authWorld.cam.x > 900) authWorld.cam.x = -500;
    authWorld.draw(t, dt, Date.now());
  }
}
requestAnimationFrame(frame);

// ---------- acties ----------
async function act(path, body, okMsg) {
  try {
    const r = await post(path, body);
    if (r.state) {
      app.serverState = r.state;
      setBaseState(r.state);
      computeLive(true);
      renderAll();
    }
    if (okMsg) toast(okMsg, 'ok');
    return r;
  } catch (e) {
    toast(e.message, 'err');
    if (e.status === 401) location.reload();
    return null;
  }
}

async function harvestNode(nodeId, job) {
  $('#placeHint').hidden = !app.placing;
  if (!app.canAct) { toast('Het spel is nu niet actief.', 'err'); return; }
  const node = (app.live.nodes || []).find((n) => n.id === nodeId);
  const r = await act('/harvest', { nodeId, job });
  if (r && node && node.xm) toast('Een dorpeling haalt het cadeau op', '', 'gift');
  else if (r && node) toast(`Een dorpeling gaat de ${BONUS.kinds[node.kind].name.toLowerCase()} oogsten`, '', 'people');
  if (!r) town.pendingFrom = null;
}

async function placeBuilding(type, x, y, keep, rot = 0) {
  const body = { type, x, y };
  if (rot) body.r = rot;
  const r = await act('/build', body, `${BUILDINGS[type].name} wordt gebouwd`);
  if (!r || !keep) cancelPlace();
}

// Gebouw verplaatsen: meteen in de browser (zelfde regels als de server), dan de server. Weigert die, dan terug.
async function moveBuilding(id, x, y, rot) {
  if (!app.canAct) { toast('Het spel is nu niet actief.', 'err'); return; }
  const base = app.serverState || app.data.town.state;
  const old = base.buildings.find((b) => b.id === id);
  const turnOnly = old && old.x === x && old.y === y && !old.rp;
  try {
    const c = structuredClone(base);
    doMove(c, id, x, y, rot);
    setBaseState(c);
    computeLive(true);
    renderAll();
  } catch (e) { toast(e.message, 'err'); return; }
  const was = (base.buildings.find((b) => b.id === id) || {}).rp;
  const r = await act('/move', { id, x, y, r: rot || 0 }, was ? 'Gebouw geplaatst' : turnOnly ? 'Gebouw gedraaid' : 'Gebouw verplaatst');
  if (!r && app.serverState) { setBaseState(app.serverState); computeLive(true); renderAll(); }
  // nog meer gebouwen te plaatsen: meteen het volgende
  if (r && was && toPlace(app.live).length) setTimeout(() => { if (!town.moveB) placeNext(); }, 600);
}

// balk bovenaan tijdens het verplaatsen: wat je moet doen, 'Zet hier' (enkel als de plek mag) en 'Stoppen'
function renderMoveHint(m) {
  const hint = $('#placeHint');
  if (!m) { hint.hidden = true; return; }
  const walls = m.kind === 'walls';
  const b = !walls && app.live && app.live.buildings.find((x) => x.id === m.id);
  const name = walls ? m.label : b ? BUILDINGS[b.type].name : 'Gebouw';
  const mouse = town.cam.lastType === 'mouse';
  const what = walls ? 'de muur' : 'het gebouw';
  const how = m.ok ? (m.rp ? (mouse ? 'Mag hier staan: klik om het neer te zetten, of kies een andere plek.' : 'Mag hier staan. Of tik op een andere plek.') : 'Mag hier staan.')
    : m.same ? (mouse ? 'Klik op de nieuwe plek.' : `Tik op de nieuwe plek of sleep ${what}.`) : 'Daar kan het niet staan.';
  hint.hidden = false;
  renderPlacePill();
  setHTML(hint, `<span><b>${UI.esc(name)} ${m.rp && BUILDINGS[b.type].gift ? 'neerzetten' : m.rp ? `opnieuw plaatsen (${BUILDINGS[b.type].size}x${BUILDINGS[b.type].size}, gratis)` : 'verplaatsen'}</b> <span class="muted">${how}</span></span>
    ${!walls && m.rot ? rotBtn() : ''}<button class="btn small primary" data-action="moveHere" ${m.ok ? '' : 'disabled'}>Zet hier</button><button class="btn small" data-action="moveStop">Stoppen</button>`);
}

// muurstukken of een poort verplaatsen: meteen in de browser, dan de server (weigert die, dan terug)
async function moveWalls(tiles, dx, dy) {
  if (!app.canAct) { toast('Het spel is nu niet actief.', 'err'); return; }
  const base = app.serverState || app.data.town.state;
  try {
    const c = structuredClone(base);
    advance(c, app.now(), app.data.world.speed); // (anders lijkt een muur die net klaar of heel is, dat nog niet)
    doMoveWalls(c, tiles, dx, dy);
    setBaseState(c);
    app.selWall = null; town.selWall = null; app.selBuilding = null; town.selected = null;
    computeLive(true);
    renderAll();
  } catch (e) { toast(e.message, 'err'); return; }
  const r = await act('/walls/move', { tiles, dx, dy }, 'Muur verplaatst');
  if (!r && app.serverState) { setBaseState(app.serverState); computeLive(true); renderAll(); }
}

// knop om het gebouw dat je neerzet of verplaatst een kwartslag te draaien (op pc ook de toets R)
const rotBtn = () => `<button class="btn small" data-action="rotateGhost" title="Een kwartslag draaien (toets R)">${UI.icon('rotate')} Draaien</button>`;

// gebouw op zijn plek draaien: meteen in de browser, dan de server (weigert die, dan terug)
async function rotateBuilding(id) {
  if (!app.canAct) { toast('Het spel is nu niet actief.', 'err'); return; }
  const base = app.serverState || app.data.town.state;
  const b = base.buildings.find((q) => q.id === id);
  if (!b) return;
  const r = ((b.r || 0) + 1) & 3;
  try {
    const c = structuredClone(base);
    doRotate(c, id, r);
    setBaseState(c);
    computeLive(true);
    renderAll();
  } catch (e) { toast(e.message, 'err'); return; }
  const ok = await act('/rotate', { id, r });
  if (!ok && app.serverState) { setBaseState(app.serverState); computeLive(true); renderAll(); }
}

function cancelPlace() {
  if (town && town.moveB) town.cancelMove();
  app.placing = null;
  town.placing = null;
  $('#placeHint').hidden = true;
  renderBuildBar();
}

let allocTimer = null;
function changeVillagers(res, d) {
  const live = app.live;
  const alloc = { ...(app.pendingAlloc || live.villagers) };
  const total = JOBS.reduce((a, k) => a + (live.villagers[k] || 0), live.villagers.idle);
  // dezelfde plaatsen als de server (ook de vissers: 2 per bootje)
  const slotsNow = townSlots(live);
  if (alloc[res] == null) alloc[res] = 0;
  let used = JOBS.reduce((a, k) => a + (alloc[k] || 0), 0);
  let step = d;
  if (step > 0) step = Math.min(step, total - used, (slotsNow[res] || 0) - alloc[res]);
  else step = Math.max(step, -alloc[res]);
  if (!step) return;
  alloc[res] += step;
  used += step;
  alloc.idle = total - used;
  app.pendingAlloc = alloc;
  allocSeq++;
  renderPanel(true);
  clearTimeout(allocTimer);
  allocTimer = setTimeout(sendAlloc, 600);
}

// Stuurt de laatste verdeling. Komen er tijdens het versturen nieuwe klikken bij,
// dan blijven die zichtbaar en worden ze daarna verstuurd.
let allocSeq = 0;
let allocBusy = false;
async function sendAlloc() {
  if (allocBusy) { allocTimer = setTimeout(sendAlloc, 300); return; }
  const a = app.pendingAlloc;
  if (!a) return;
  const seq = allocSeq;
  allocBusy = true;
  const r = await act('/villagers', { food: a.food, wood: a.wood, stone: a.stone, gold: a.gold, fish: a.fish || 0 });
  allocBusy = false;
  if (seq === allocSeq || !r) app.pendingAlloc = null;
  renderPanel(true);
}

// de weergave die nu te zien is: je stad, de wereldkaart of het dorp waar je op bezoek bent
const viewNow = () => (app.view === 'town' ? town : app.view === 'visit' ? visit : world);

function switchView(v) {
  app.view = v;
  if (v !== 'visit') { visitSeq++; endVisit(); }
  setTimeout(renderPlacePill, 0);
  for (const b of document.querySelectorAll('.navbtn[data-view]')) b.classList.toggle('active', b.dataset.view === v);
  $('#townCanvas').hidden = v !== 'town';
  $('#worldCanvas').hidden = v !== 'world';
  const calmBtn = $('#calmBtn');
  if (calmBtn) calmBtn.hidden = v === 'world'; // enkel voor een stad
  if (v === 'world') {
    cancelPlace();
    // de eerste keer: op je eigen stad (ook als de kaart al op de achtergrond geladen werd)
    const first = !app.worldSeen;
    app.worldSeen = true;
    if (!app.map) loadMap().then(() => world.centerOnTile(app.data.town.x, app.data.town.y));
    else {
      if (first) world.centerOnTile(app.data.town.x, app.data.town.y);
      if (Date.now() - app.mapAt > 20000) loadMap();
    }
  }
  renderAll();
}

const sendCtx = { target: null, kind: null, mode: 'manual' };

function townTarget(id) {
  const t = app.map && app.map.towns.find((x) => x.id === id);
  return t && { kind: 'town', id: t.id, name: t.name, x: t.x, y: t.y, peaceEnd: t.peaceEnd, playerId: t.playerId, player: t.player };
}

function openSend(target, kind) {
  sendCtx.target = target;
  sendCtx.kind = kind;
  // bij aankomst zelf besturen, tenzij je de vorige keer Automatisch koos (op dit toestel onthouden)
  sendCtx.mode = store.get('rvs-sendmode') === 'auto' ? 'auto' : 'manual';
  openModal('send');
}

function readSend() {
  const units = {};
  const res = {};
  for (const el of document.querySelectorAll('[data-send-unit]')) {
    const v = Math.max(0, Math.min(Number(el.max), Math.floor(Number(el.value) || 0)));
    if (v) units[el.dataset.sendUnit] = v;
  }
  for (const el of document.querySelectorAll('[data-send-res]')) {
    const v = Math.max(0, Math.min(Number(el.max), Math.floor(Number(el.value) || 0)));
    if (v) res[el.dataset.sendRes] = v;
  }
  return { units, res };
}

let dismissNeed = null;
function readDismiss() {
  const units = {};
  const villagers = {};
  for (const el of document.querySelectorAll('[data-dismiss-unit], [data-dismiss-vill]')) {
    const v = Math.max(0, Math.min(Number(el.max), Math.floor(Number(el.value) || 0)));
    if (!v) continue;
    if (el.dataset.dismissUnit) units[el.dataset.dismissUnit] = v; else villagers[el.dataset.dismissVill] = v;
  }
  return { units, villagers };
}
function updateDismissSummary() {
  const el = $('#dismissSummary');
  if (!el) return;
  const { units, villagers } = readDismiss();
  el.innerHTML = UI.dismissSummaryHtml(app, app.live, units, dismissNeed, villagers);
}

let recallArg = null;
function readRecall() {
  const units = {};
  for (const el of document.querySelectorAll('[data-recall-unit]')) {
    const v = Math.max(0, Math.min(Number(el.max), Math.floor(Number(el.value) || 0)));
    if (v) units[el.dataset.recallUnit] = v;
  }
  return units;
}
function updateRecallSummary() {
  const el = $('#recallSummary');
  if (el && recallArg) el.innerHTML = UI.recallSummaryHtml(app, recallArg, readRecall());
}

function updateSendSummary() {
  const el = $('#sendSummary');
  if (!el) return;
  const { units, res } = readSend();
  el.innerHTML = UI.sendSummaryHtml(app, app.live, sendCtx.target, sendCtx.kind, units, res);
  // een karavaan: hoeveel zit erin, en hoeveel kan er nog bij? Leeg of te vol kan ze niet vertrekken
  const box = $('#sendCargo');
  if (!box) return;
  const cap = Number(box.dataset.cap); const n = Object.values(res).reduce((a, b) => a + b, 0);
  box.classList.toggle('over', n > cap); setHTML(box, UI.cargoHtml(n, cap));
  const go = document.querySelector('[data-action="dosend"]'); if (go) go.disabled = !n || n > cap;
}

// ---------- vensters ----------
let chatTimer = null;
function xmasPics(body, n = 0) { UI.fillPics(body); if (n < 200 && app.modal === 'xmas') setTimeout(() => xmasPics(body, n + 1), 500); } // de 3D-beelden komen later
// het formulier in het venster Account
async function changePass(e) {
  e.preventDefault();
  const f = e.target; const err = $('#passErr'); const btn = f.querySelector('button');
  const say = (m) => { err.textContent = m; err.hidden = !m; };
  if (f.password.value !== f.again.value) { say('De twee nieuwe wachtwoorden zijn niet gelijk.'); return; }
  say(''); btn.disabled = true;
  try {
    await post('/password', { old: f.old.value, password: f.password.value });
    f.reset(); toast('Je wachtwoord is gewijzigd. Je andere toestellen zijn afgemeld.', 'ok', 'lock');
  } catch (x) { say(x.message); }
  btn.disabled = false;
}

async function openModal(type, arg) {
  if (app.modal === 'grew' && type !== 'grew') app.grewAsked = false; // de uitleg werd weggedrukt: na dit venster opnieuw
  app.modal = type;
  const body = $('#modalBody');
  $('#modal').hidden = false;
  clearInterval(chatTimer);
  if (type === 'help') body.innerHTML = UI.helpHtml(app.data.world, app.data.me.peaceEnd, app.data.quests ? app.data.quests.rounds : []);
  if (type === 'updates') {
    body.innerHTML = `<h2>${UI.icon('news')} Nieuws uit de vallei</h2><p class="empty">Laden…</p>`;
    try {
      const N = await import('./updates.js'); N.newsOptions(app.data.world);
      const since = app.data.world.startAt; // enkel het nieuws van deze wereld (en de vaste artikels)
      body.innerHTML = N.updatesHtml({ seen: newsSeen(), joinedAt: joinedAt(), since });
      const top = N.latestUpdate(since);
      if (top) markNewsSeen(top.id);
    } catch (e) {
      console.error('nieuws', e);
      body.innerHTML = `<h2>${UI.icon('news')} Nieuws uit de vallei</h2><p class="req">Het nieuws laadt nu niet. <a href="/">Laad het spel opnieuw</a> en probeer het nog eens.</p>`;
    }
  }
  if (type === 'titles') {
    if (!app.titles) body.innerHTML = `<h2>${UI.icon('medal')} Titels</h2><p class="empty">Laden…</p>`;
    body.parentElement.scrollTop = 0;
    try {
      app.titles = await get('/titles');
      if (app.modal === 'titles') body.innerHTML = UI.titlesHtml(app, app.titles);
      if (UI.newTitles(app.data.me).length) { await post('/titles/seen'); app.data.me.titleSeen = app.now(); $('#badgeTitles').hidden = true; renderPanel(); }
    } catch (e) { body.innerHTML = `<p class="req">${UI.esc(e.message)}</p>`; }
  }
  $('#modal').classList.toggle('guide-modal', type === 'guide');
  if (type === 'guide') {
    body.innerHTML = '<p class="empty" style="padding:40px">Laden…</p>'; body.parentElement.scrollTop = 0;
    try { const G = await import('./spyguide.js'); if (app.modal === 'guide') body.innerHTML = G.spyGuideHtml({ civ: app.live && app.live.civ, close: true }); G.initSpyGuide(body); } catch (e) { console.error('uitleg', e); if (app.modal === 'guide') closeModal(); }
  }
  if (type === 'quests') body.innerHTML = UI.questBoardHtml(app);
  if (type === 'lead') body.innerHTML = UI.leadHtml(app);
  if (type === 'xmas') { body.innerHTML = UI.xmasHtml(app, app.live); xmasPics(body); }
  if (type === 'dismiss') body.innerHTML = UI.dismissHtml(app, app.live, arg || {});
  if (type === 'account') { body.innerHTML = UI.accountHtml(app); $('#passForm').addEventListener('submit', changePass); }
  if (type === 'recall') { recallArg = arg; body.innerHTML = UI.recallHtml(app, arg); }
  if (type === 'grew') body.innerHTML = UI.grewHtml(app.live, app.data.team.color);
  if (type === 'wallcut') body.innerHTML = UI.wallCutHtml(app.live);
  if (type === 'send') {
    body.innerHTML = UI.sendHtml(app, app.live, sendCtx.target, sendCtx.kind, sendCtx.mode);
    updateSendSummary();
  }
  if (type === 'end') {
    body.innerHTML = UI.endHtml(app, app.endLb || null);
    // de ranglijst met het seizoensoverzicht (bewaard voor de knop Spelers / Met computerspelers)
    try { app.endLb = await get('/leaderboard'); if (app.modal === 'end') body.innerHTML = UI.endHtml(app, app.endLb); } catch (e) { /* de uitslag zelf staat er al */ }
  }
  if (type === 'leaderboard') {
    body.innerHTML = `<h2>${UI.icon('trophy')} Ranglijst</h2><p class="empty">Laden…</p>`;
    try { body.innerHTML = UI.leaderboardHtml(app, await get('/leaderboard')); } catch (e) { body.innerHTML = `<p class="req">${UI.esc(e.message)}</p>`; }
  }
  if (type === 'reports') {
    body.innerHTML = `<h2>${UI.icon('scroll')} Rapporten</h2><p class="empty">Laden…</p>`;
    try {
      const { reports } = await get('/reports');
      app.reports = reports;
      const first = arg || null;
      body.innerHTML = UI.reportsHtml(reports, first, null, app.data.me.teamId);
      if (first) showReport(first);
    } catch (e) { body.innerHTML = `<p class="req">${UI.esc(e.message)}</p>`; }
  }
  if (type === 'shared') {
    body.innerHTML = `<h2>${UI.icon('scroll')} Gedeeld rapport</h2><p class="empty">Laden…</p>`;
    body.parentElement.scrollTop = 0; // het venster stond nog op de chat
    try {
      const { report } = await get(`/chat/report?id=${arg}`);
      if (app.modal === 'shared') { body.innerHTML = UI.sharedReportHtml(report); showPhoto(body, report); }
    } catch (e) {
      body.innerHTML = `<h2>${UI.icon('scroll')} Gedeeld rapport</h2><p class="req">${UI.esc(e.message)}</p>
        <div class="actions"><button class="btn" data-action="openChat" data-chan="team">${UI.icon('back')} Terug naar de clanchat</button></div>`;
    }
  }
  if (type === 'team') {
    body.innerHTML = `<h2>${UI.icon('team')} Team</h2><p class="empty">Laden…</p>`;
    try {
      const r = await get('/team');
      app.team = r.members; app.clan = r.clan;
      body.innerHTML = UI.teamHtml(app, app.team, app.chat.chan, app.clan);
      renderChatBadges();
      loadChat();
      // meteen naar de chat scrollen als je via 'nieuwe berichten' of 'Bericht' kwam
      const ch = body.querySelector('.chat');
      if (ch && (arg === 'chat' || (app.chat.unread || {})[app.chat.chan])) ch.scrollIntoView({ block: 'start' });
      // niet in een verborgen tabblad (dat bleef anders de hele nacht peilen); terug zichtbaar: de volgende ronde haalt alles
      chatTimer = setInterval(() => { if (!document.hidden && !humanPending()) loadChat(); }, 8000);
    } catch (e) { body.innerHTML = `<p class="req">${UI.esc(e.message)}</p>`; }
  }
}

function closeModal() {
  $('#modal').hidden = true;
  $('#modal').querySelectorAll('video').forEach((v) => v.pause()); // een filmpje (hulp, nieuws) speelt niet verder achter het spel
  app.modal = null;
  clearInterval(chatTimer);
  if (!app.grewAsked) setTimeout(renderPlacePill, 400); // wachtte de uitleg over de grotere gebouwen op dit venster?
}

// Zit er een foto in dit rapport (een geslaagde verkenning, public/shared/photo.js)? Teken ze op haar plaats; een tik toont ze schermvullend.
let photoUi = null;
async function showPhoto(body, report) {
  const d = report && report.data; const el = body.querySelector('.spy-photo');
  if (!el || !d.photo) return;
  app.photo = { photo: d.photo, target: d.target, when: `Foto genomen op ${new Date(d.photo.t - (app.offset || 0)).toLocaleString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` };
  try { photoUi = await import('./photo.js'); await photoUi.fillPhoto(el, d.photo); } catch (e) { console.error('foto', e); }
}
// schuif en getal in het verzendvenster van een verkenning gelijk houden
function syncRange(i) { const r = document.querySelector(`[data-send-range="${i.dataset.sendUnit}"]`); if (r) r.value = i.value; }

async function showReport(id) {
  try {
    const { report } = await get(`/report?id=${id}`);
    const r = app.reports.find((x) => x.id === id);
    if (r && !r.seen) {
      r.seen = 1;
      app.data.unseenReports = Math.max(0, app.data.unseenReports - 1);
      app.seenReports = app.data.unseenReports;
      $('#badgeReports').hidden = !app.data.unseenReports;
      $('#badgeReports').textContent = app.data.unseenReports;
    }
    app.report = report;
    if (app.modal === 'reports') { $('#modalBody').innerHTML = UI.reportsHtml(app.reports, id, report, app.data.me.teamId); showPhoto($('#modalBody'), report); }
  } catch (e) { toast(e.message, 'err'); }
}

// een rapport delen in de clanchat (met een korte opmerking)
async function shareReport(form) {
  const id = Number(form.dataset.id);
  const btn = form.querySelector('button');
  const note = form.elements.note.value.trim();
  btn.disabled = true;
  try {
    const r = await post('/report/share', { id, note });
    if (app.report && app.report.id === id) app.report.shared = r.shared;
    toast('Rapport gedeeld in de clanchat.', 'ok', 'team', 'openChat:team');
    if (app.modal === 'reports' && app.report && app.report.id === id) { $('#modalBody').innerHTML = UI.reportsHtml(app.reports, id, app.report, app.data.me.teamId); showPhoto($('#modalBody'), app.report); }
  } catch (e) { toast(e.message, 'err'); btn.disabled = false; }
}

async function loadChat() {
  const chan = app.chat.chan;
  if (chan === 'dm') return loadDm();
  const form = $('#chatForm');
  if (form) { form.hidden = false; form.elements.text.placeholder = 'Schrijf een bericht…'; }
  try {
    const { messages } = await get(`/chat?channel=${chan}`);
    const el = $('#chatMsgs');
    if (!el || app.chat.chan !== chan) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    el.innerHTML = UI.chatMsgsHtml(messages);
    if (atBottom || !el.dataset.loaded) el.scrollTop = el.scrollHeight;
    el.dataset.loaded = '1';
    if (messages.length) {
      app.chat.seen[chan] = messages[messages.length - 1].id;
      store.set('rvs-chat-seen', app.chat.seen);
    }
    if (app.chat.unread) app.chat.unread[chan] = 0;
    renderChatBadges();
  } catch { /* stil */ }
}

// privéberichten: zonder gekozen speler de lijst met gesprekken, anders het gesprek (wat aan jou gericht was, is dan gelezen)
async function loadDm() {
  const el = $('#chatMsgs');
  const form = $('#chatForm');
  const other = app.chat.dm;
  if (form) { form.hidden = !other; form.elements.text.placeholder = 'Privébericht…'; }
  try {
    if (!other) {
      const list = await get('/dm/list');
      if (!el || app.chat.chan !== 'dm' || app.chat.dm) return;
      setHTML(el, UI.dmListHtml(list));
      return;
    }
    const conv = await get(`/dm?with=${other}`);
    if (!el || app.chat.chan !== 'dm' || app.chat.dm !== other) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    setHTML(el, UI.dmConvHtml(conv));
    if (atBottom || el.dataset.loaded !== `dm${other}`) el.scrollTop = el.scrollHeight;
    el.dataset.loaded = `dm${other}`;
    if (conv.unreadLeft != null && app.chat.unread) { app.chat.unread.dm = conv.unreadLeft; renderChatBadges(); }
  } catch (e) { if (el && other) setHTML(el, `<p class="req">${UI.esc(e.message)}</p>`); }
}

// een privégesprek openen (vanuit de kaart, het Team-venster of een melding)
// adres van een chatmelding (?chat=team, world of dm:<speler>): meteen naar dat gesprek
// geopend vanuit een melding (adres /?chat=… of /?march=<id>)
async function openLink(url) {
  let id = 0;
  try { id = Number(new URL(url, location.origin).searchParams.get('march')) || 0; } catch { return; }
  if (!id) { openChatLink(url); return; }
  await refresh(); // de knop in de melding gaf de keuze misschien al door
  offerArrival(id);
}

function openChatLink(url) {
  let v = null;
  try { v = new URL(url, location.origin).searchParams.get('chat'); } catch { return; }
  if (!v || !app.data) return;
  if (v.startsWith('dm:')) { openDm(Number(v.slice(3)) || null); return; }
  app.chat.chan = v === 'team' ? 'team' : 'world';
  openModal('team', 'chat');
}

// het spel staat in beeld: een chatmelding op dit toestel is dan overbodig (je ziet de berichten hier)
function clearChatNotes() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.getRegistration().then((r) => r && r.getNotifications({ tag: 'chat' })).then((ns) => { for (const n of ns || []) n.close(); }).catch(() => {});
}

function openDm(id) {
  app.chat.chan = 'dm';
  app.chat.dm = id || null;
  if (app.modal === 'team') {
    for (const t of document.querySelectorAll('.chat .tab')) t.classList.toggle('active', t.dataset.chan === 'dm');
    const m = $('#chatMsgs');
    if (m) { resetHTML(m); m.innerHTML = '<p class="empty">Laden…</p>'; delete m.dataset.loaded; }
    loadChat();
    const ch = document.querySelector('#modalBody .chat'); if (ch) ch.scrollIntoView({ block: 'start', behavior: 'smooth' });
    if (id) setTimeout(() => { const i = $('#chatForm') && $('#chatForm').elements.text; if (i && matchMedia('(pointer: fine)').matches) i.focus(); }, 300);
  } else openModal('team', 'chat');
}

// na een wissel van clan: alles opnieuw (kleur, bondgenoten, kaart) en het Team-venster bijwerken
async function afterClanChange(msg) {
  if (msg) toast(msg, 'ok', 'flag');
  app.chat.resetTeam = true; app.chat.last.team = null; // nieuwe clanchat: de oude berichten daar tellen niet als nieuw
  await refresh();
  await loadMap(true).catch(() => {});
  if (app.view === 'world') renderPanel();
  if (app.modal === 'team') openModal('team');
}

// Team-venster bijwerken zonder het te sluiten (na een uitnodiging, verzoek, ...)
async function reloadClan() {
  try {
    const r = await get('/team');
    app.team = r.members; app.clan = r.clan;
    const a = $('#clanAsk'); const l = $('#clanList');
    if (a) setHTML(a, UI.clanAskHtml(app.clan));
    if (l) setHTML(l, UI.clanListHtml(app, app.clan));
  } catch { /* stil */ }
}

async function clanCall(path, body, el) {
  if (el) el.disabled = true;
  try {
    const r = await post(path, body);
    if (r.joined || r.team) await afterClanChange(r.msg);
    else { toast(r.msg || 'Gedaan.', 'ok', 'flag'); await reloadClan(); }
    return r;
  } catch (e) { toast(e.message, 'err'); if (el) el.disabled = false; return null; }
}

// /state vraagt meteen hoeveel chatberichten nieuwer zijn dan wat deze browser al zag
function statePath() {
  const s = app.chat.seen || {};
  // act=1: het spel is zichtbaar en je deed in de laatste 5 minuten iets (klik, toets, scroll). Enkel dan telt de server
  // speeltijd (seizoensoverzicht, markSeen in stats.js); een spel dat onbeheerd openstaat telt niet.
  // wd=1: een gestuurde browser (Selenium, Puppeteer, ...): de beheerder ziet dat in /admin.html
  const act = !document.hidden && Date.now() - activeAt < 300000;
  return `/state?cw=${s.world || 0}&ct=${s.team || 0}${act ? '&act=1' : ''}${navigator.webdriver ? '&wd=1' : ''}`;
}

// Ongelezen chat. chat = { world, team: laatste id per kanaal, newWorld/newTeam: zoveel nieuwer van anderen (max. 9),
// lastWorld/lastTeam: laatste bericht { name, text, me } }.
function chatState(chat, first) {
  if (!chat) return;
  const seen = app.chat.seen;
  // eerste keer op dit toestel: oude berichten tellen niet als nieuw
  if (seen.world == null && seen.team == null) { seen.world = chat.world || 0; seen.team = chat.team || 0; store.set('rvs-chat-seen', seen); }
  if (app.chat.resetTeam) { app.chat.resetTeam = false; seen.team = chat.team || 0; store.set('rvs-chat-seen', seen); }
  const open = app.modal === 'team';
  const prev = app.chat.last || {};
  const unread = { world: 0, team: 0 };
  for (const [c, n, last] of [['world', chat.newWorld, chat.lastWorld], ['team', chat.newTeam, chat.lastTeam]]) {
    const id = chat[c] || 0;
    if (id <= (seen[c] || 0)) continue;
    if (!n || (open && app.chat.chan === c)) { seen[c] = id; store.set('rvs-chat-seen', seen); continue; } // enkel eigen berichten, of je leest mee
    unread[c] = n;
    // een nieuw bericht sinds de vorige peiling: kort tonen wie wat schreef (tik = naar de chat)
    if (!first && prev[c] != null && id > prev[c] && last && !last.me) {
      toast(`${c === 'team' ? 'Teamchat' : 'Iedereen'} · ${last.name}: ${last.text}`, 'chatmsg', 'chat', `openChat:${c}`);
    }
  }
  // privéberichten: de server weet wat gelezen is (ook op een ander toestel)
  unread.dm = chat.newDm || 0;
  const ld = chat.lastDm;
  const reading = open && app.chat.chan === 'dm' && ld && app.chat.dm === ld.from;
  if (reading) unread.dm = 0;
  if (!first && ld && ld.id > (prev.dm || 0) && !reading) toast(`Privé · ${ld.name}: ${ld.text}`, 'chatmsg', 'chat', `dmOpen:${ld.from}`);
  // uitnodigingen voor jou en verzoeken om bij je clan te komen
  const cl = app.data && app.data.clan ? app.data.clan : { invites: 0, requests: 0 };
  const pc = app.chat.clan || { invites: 0, requests: 0 };
  if (!first && cl.invites > pc.invites) toast('Een clan nodigt je uit! Antwoord in het Team-venster.', 'chatmsg', 'flag', 'openChat:team');
  if (!first && cl.requests > pc.requests) toast('Iemand vraagt om bij jullie clan te komen. Antwoord in het Team-venster.', 'chatmsg', 'flag', 'openChat:team');
  if (open && (cl.invites !== pc.invites || cl.requests !== pc.requests)) reloadClan();
  app.chat.clan = { invites: cl.invites, requests: cl.requests };
  unread.clan = cl.invites + cl.requests;
  app.chat.last = { world: chat.world || 0, team: chat.team || 0, dm: ld ? Math.max(ld.id, prev.dm || 0) : prev.dm || 0 };
  app.chat.unread = unread;
  renderChatBadges();
}

function renderChatBadges() {
  const u = app.chat.unread || { world: 0, team: 0 };
  const total = (u.world || 0) + (u.team || 0) + (u.dm || 0) + (u.clan || 0);
  const txt = total >= 9 ? '9+' : String(total);
  const b = $('#badgeChat');
  b.hidden = !total; b.textContent = txt;
  b.classList.toggle('pulse', total > 0);
  const pill = $('#chatPill');
  if (pill) {
    pill.hidden = !total;
    if (total) {
      const kinds = ['team', 'world', 'dm', 'clan'].filter((k) => u[k]);
      const where = kinds.length > 1 ? '' : { team: ' in de clanchat', world: ' van iedereen', dm: ' (privé)', clan: '' }[kinds[0]] || '';
      const what = kinds.length === 1 && kinds[0] === 'clan' ? (u.clan === 1 ? 'uitnodiging of verzoek' : 'uitnodigingen of verzoeken') : total === 1 ? 'nieuw bericht' : 'nieuwe berichten';
      setHTML(pill, `${UI.icon(kinds.length === 1 && kinds[0] === 'clan' ? 'flag' : 'chat')}<span>${txt} ${what}<span class="where">${where}</span></span>`);
      pill.dataset.chan = u.clan ? 'team' : u.dm ? 'dm' : u.team ? 'team' : 'world';
    }
  }
  // ook in de titel van het tabblad (zie je in een ander tabblad of op de taakbalk)
  const base = document.title.replace(/^\(\d\+?\) /, '');
  document.title = total ? `(${txt}) ${base}` : base;
  // aantallen op de tabbladen in de chat
  for (const t of document.querySelectorAll('.chat .tab[data-chan]')) {
    const n = u[t.dataset.chan] || 0;
    let bd = t.querySelector('.bdg');
    if (n && !bd) { bd = document.createElement('b'); bd.className = 'bdg'; t.appendChild(bd); }
    if (bd) { if (n) bd.textContent = n >= 9 ? '9+' : String(n); else bd.remove(); }
  }
}

// ---------- gebeurtenissen ----------
const actions = {
  authTab(el) {
    for (const t of document.querySelectorAll('.tab[data-tab]')) t.classList.toggle('active', t === el);
    $('#loginForm').hidden = el.dataset.tab !== 'login';
    $('#registerForm').hidden = el.dataset.tab !== 'register';
    if (!$('#registerForm').hidden && !$('#civPicker').children.length) fillCivPicker();
    $('#authError').textContent = '';
  },
  view(el) { closeModal(); openPanelMobile(false); switchView(el.dataset.view); },
  reports(el) { openModal('reports', Number(el && el.dataset.id) || null); },
  team() { openModal('team'); },
  leaderboard() { openModal('leaderboard'); },
  lbOpen() { openModal('leaderboard'); },
  titles() { openModal('titles'); },
  async titlePick(el) {
    el.disabled = true;
    try {
      const { title } = await post('/title', { id: el.dataset.id || null });
      app.data.me.title = title; if (app.titles) app.titles.title = title;
      for (const t of (app.map && app.map.towns) || []) if (t.playerId === app.data.me.id) t.title = title; // meteen op de kaart
      if (app.modal === 'titles') { const top = $('#modalBody').parentElement.scrollTop; $('#modalBody').innerHTML = UI.titlesHtml(app, app.titles); $('#modalBody').parentElement.scrollTop = top; }
      renderPanel();
      toast(title ? `Vanaf nu ziet iedereen: ${withTitle(app.data.me.name, title)}` : 'Je draagt geen titel meer.', 'ok', 'medal');
    } catch (e) { el.disabled = false; toast(e.message, 'err'); }
  },
  // Koning van de Heuvel: naar de heuvelstad op de kaart (of het kaartje met de countdown)
  async hillGo() {
    closeModal();
    if (app.view !== 'world') switchView('world');
    await loadMap(true);
    const hs = app.map && app.map.hill;
    if (hs && hs.hill) {
      world.centerOnTile(hs.hill.x, hs.hill.y);
      world.selected = { kind: 'hill', obj: hs.hill };
    } else world.selected = null;
    renderPanel();
    openPanelMobile(true);
  },
  // kerstverhaal: het verhaal, het rendier bevrijden, de schuilplaats tonen of aanvallen
  xmasOpen() { openModal('xmas'); },
  xmasDeerShow() { const D = app.live.xm && app.live.xm.deer; if (!D) return; closeModal(); if (app.view !== 'town') switchView('town'); town.centerOnPos(D.x, D.y); openPanelMobile(false); },
  xmasDeer() { closeModal(); fieldOrder({ action: 'send', spec: { units: UI.deerTeam(app.live) }, target: { type: 'deer' } }).then((r) => { if (r) actions.xmasDeerShow(); }); },
  async xmasMap() { closeModal(); if (app.view !== 'world') switchView('world'); await loadMap(true); world.selectXmas(); renderPanel(); openPanelMobile(true); },
  xmasSend() { const x = app.data.xmas; if (x) openSend({ kind: 'xmas', id: x.id, x: x.x, y: x.y }, 'attack'); },
  // clanuitdagingen: het buffbord, naar de uitdaging op de kaart, sturen, terughalen en de bevelhebber
  async questBoard() { openModal('quests'); if (!app.map) { await loadMap(true); if (app.modal === 'quests') openModal('quests'); } },
  async questGo(el) {
    const id = Number(el.dataset.id);
    closeModal();
    if (app.view !== 'world') switchView('world');
    await loadMap(true);
    const q = UI.questById(app, id);
    if (q) world.selectQuest(q, app.now()); else world.selected = null;
    renderPanel();
    openPanelMobile(true);
    if (q && sheetPanel()) { // op een gsm: in het stuk kaart dat naast of boven het paneel vrij blijft
      const c = $('#worldCanvas').getBoundingClientRect(); const r = $('#panel').getBoundingClientRect(); const wide = window.innerWidth > window.innerHeight;
      if (wide) world.cam.x += Math.min(c.width, r.width) / 2 / world.cam.zoom; else world.cam.y += Math.max(0, Math.min(c.height, r.height) / 2 - 42) / world.cam.zoom; // (iets lager: onder de naam van de kaart)
    }
  },
  questSend(el) {
    const q = UI.questById(app, Number(el.dataset.id));
    if (q) openSend({ kind: 'quest', id: q.id, x: q.x, y: q.y }, el.dataset.kind);
  },
  questRecall() { openModal('recall', { kind: 'quest' }); },
  async questCmd(el) {
    const mine = Number(el.dataset.player) === app.data.me.id;
    if (!await act('/quest/commander', { id: Number(el.dataset.id), player: Number(el.dataset.player) }, mine ? 'Jij leidt het leger van je clan' : 'Bevelhebber aangeduid')) return;
    if (mine) store.set('rvs-lead-me', `${app.data.world.startAt}|${el.dataset.id}|${app.data.me.id}`); // (geen tweede melding, leadNews)
    await refresh(); renderPanel();
    if (app.modal === 'lead') closeModal();
  },
  questLead() { openModal('lead'); },
  // heel het leger aanvinken in het verzendvenster, of de karavaan gelijk vullen
  sendWhole() { for (const i of document.querySelectorAll('[data-send-unit]')) i.value = i.max; updateSendSummary(); },
  questFill(el) {
    const list = [...document.querySelectorAll('[data-send-res]')].map((i) => ({ i, max: Number(i.max) || 0, v: 0 }));
    let left = Number(el.dataset.cap);
    for (let open = list.filter((x) => x.max > 0); left >= open.length && open.length; open = open.filter((x) => x.v < x.max)) {
      const each = Math.floor(left / open.length);
      for (const x of open) { const a = Math.min(each, x.max - x.v); x.v += a; left -= a; }
    }
    for (const x of list) x.i.value = x.v;
    updateSendSummary();
  },
  hillEnd() { openModal('end'); },
  // seizoensoverzicht: enkel echte spelers, of ook de computerspelers
  seasonWho(el) {
    app.seasonAll = el.dataset.who === 'all';
    const box = $('#modalBody .season');
    if (box && app.endLb) box.outerHTML = UI.seasonHtml(app, app.endLb);
  },
  // troepen uit de heuvelstad terughalen: venster om te kiezen welke (alles of een deel)
  async hillRecall() {
    openModal('recall', { kind: 'hill' });
    // het garnizoen van je clan (staat de stad daarna leeg?) komt uit de kaart: even bijwerken als die oud is
    if (!app.map || Date.now() - (app.mapAt || 0) > 60000) { await loadMap(true); updateRecallSummary(); }
  },
  async relicMove(el) {
    const sel = $('#relicTo');
    if (!sel || !sel.value) return;
    const name = sel.options[sel.selectedIndex].text;
    const rules = UI.rulesOf(app);
    const prep = `${rules.relicPrepMs / 3600000} uur`;
    if (!confirm(`Een relikwie verplaatsen naar ${name}? Ze vertrekt over ${prep}, en iedereen krijgt er nu een melding van${rules.hiddenRelics ? ' (niet van wie of waarheen)' : ''}.${rules.relicCancel ? '' : ' Afblazen kan daarna niet meer.'} Daarna blijft ze eerst ${rules.relicStayMs / 3600000} uur in het monument van ${name.replace(/ \(.*$/, '')}.`)) return;
    el.disabled = true;
    try { await post('/relic/move', { to: Number(sel.value) }); toast(`Over ${prep} vertrekt de relikwie.`, 'ok'); await refresh(); renderPanel(); } catch (e) { toast(e.message, 'err'); el.disabled = false; }
  },
  async relicCancel(el) {
    el.disabled = true;
    try { await post('/relic/cancel', { id: Number(el.dataset.id) }); toast('De relikwie blijft in je monument.', 'ok'); await refresh(); renderPanel(); } catch (e) { toast(e.message, 'err'); el.disabled = false; }
  },
  async relicChoose(el) {
    el.disabled = true;
    try { await post('/relic/choose', { id: Number(el.dataset.id), to: Number(el.dataset.to) }); toast('De relikwie is onderweg.', 'ok'); await refresh(); await loadMap(true); renderPanel(); } catch (e) { toast(e.message, 'err'); el.disabled = false; }
  },
  help() { openModal('help'); },
  // in de hulp: naar een stuk springen (bv. de wiki met alle gebouwen)
  helpJump(el) { const t = document.getElementById(el.dataset.to); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  news() { openModal('updates'); },
  closeModal,
  account() { openModal('account'); },
  async logoutOthers(el) {
    el.disabled = true;
    try { const r = await post('/logout/others'); toast(r.n ? 'Je andere toestellen zijn afgemeld.' : 'Je was nergens anders aangemeld.', 'ok', 'lock'); } catch (e) { toast(e.message, 'err'); }
    el.disabled = false;
  },
  async logout() {
    if (!confirm('Wil je afmelden?')) return;
    await post('/logout').catch(() => {});
    location.reload();
  },
  calmMode() {
    if (!town) return;
    town.calm = !town.calm;
    if (visit) visit.calm = town.calm;
    store.set('rvs-calm', town.calm);
    // wie je net koos (een dorpeling of één soldaat) is niet meer te zien: loslaten
    if (town.calm && town.sel && ['walker', 'villagers', 'soldier'].includes(town.sel.type)) town.setSel(null);
    renderCalmBtn();
    renderPanel(true);
    toast(town.calm ? 'Rustige stad: geen dorpelingen, troepen, dieren, rook of wapperende vlaggen meer. Vondsten en gevechten blijven.'
      : 'Beweging in de stad staat weer aan', 'ok', town.calm ? 'motionoff' : 'motion');
  },
  lightMode() {
    const order = ['auto', 'day', 'night'];
    const next = order[(order.indexOf(FX.getLightMode()) + 1) % order.length];
    FX.setLightMode(next);
    town.lightSecond = -1; world.lightSecond = -1; if (visit) visit.lightSecond = -1;
    renderLightBtn();
    toast({ auto: 'Licht volgt je klok (dag en nacht)', day: 'Altijd dag', night: 'Altijd nacht' }[next]);
  },
  zoom(el) {
    const { cam } = viewNow();
    cam.zoomAt(cam.w / 2, cam.h / 2, el.dataset.dir === '1' ? 1.25 : 0.8);
  },
  home() {
    if (app.view === 'town') town.centerOn(app.live.buildings.find((b) => b.type === 'tc'));
    else if (app.view === 'visit') visit.home();
    else world.centerOnTile(app.data.town.x, app.data.town.y);
  },
  togglePanel() { $('#panel').classList.toggle('open'); },
  closeSheet() { closeSheet(); },
  place(el) {
    const type = el.dataset.type;
    if (app.placing === type) { cancelPlace(); return; }
    const err = el.classList.contains('locked') || el.classList.contains('poor') ? el.title.split(': ').slice(1).join(': ') : null;
    if (err) { toast(err, 'err'); return; }
    if (town.moveB) town.cancelMove();
    app.placing = type;
    if (app.mode) setMode(null);
    town.clearSel();
    town.placing = type;
    town.placeRot = 0;
    town.selected = null;
    app.selBuilding = null;
    const hint = $('#placeHint');
    hint.hidden = false;
    // het havenhuis: enkel aan het water (blauwe tegels); kijk meteen naar de dichtste plek
    const shore = BUILDINGS[type].shore;
    const anyShore = shore ? town.showShore() : true;
    hint.innerHTML = shore
      ? (anyShore ? `Kies een <b>blauwe plek aan het water</b> voor het ${BUILDINGS[type].name.toLowerCase()}.` : 'Er is geen vrij land aan het water dicht genoeg bij je stad.') + '<button class="btn small" data-action="cancelPlace">Annuleren</button>'
      : `Kies een plek voor: <b>${BUILDINGS[type].name}</b> <span class="muted">(shift = meerdere${canRotate(type) ? ', R = draaien' : ''})</span>${canRotate(type) ? rotBtn() : ''}<button class="btn small" data-action="cancelPlace">Annuleren</button>`;
    openPanelMobile(false);
    renderBuildBar();
    renderPanel();
  },
  cancelPlace,
  rotateGhost() { if (town) town.rotateGhost(); },
  rotateBuilding(el) { rotateBuilding(Number(el.dataset.id)); },
  wallMode(el) { if (el && el.classList.contains('locked')) { toast(el.title, 'err'); return; } setMode(app.mode === 'wall' ? null : 'wall'); },
  wallRemove() { setMode('wallremove'); },
  gateMode() { setMode(app.mode === 'gate' ? null : 'gate'); },
  async gateHere(el) {
    const r = await placeGate(Number(el.dataset.i), Number(el.dataset.j));
    if (r) { town.selWall = { ...town.selWall, gate: true }; app.selWall = town.selWall; renderPanel(true); }
  },
  async wallTileRemove(el) {
    const r = await removeWalls([[Number(el.dataset.i), Number(el.dataset.j)]]);
    if (r) { town.selWall = null; app.selWall = null; renderPanel(true); }
  },
  moveBuilding(el) {
    const b = app.live && app.live.buildings.find((x) => x.id === Number(el.dataset.id));
    if (!b || !town) return;
    if (!app.canAct) { toast('Het spel is nu niet actief.', 'err'); return; }
    cancelPlace();
    if (app.mode) setMode(null);
    openPanelMobile(false);
    town.startMove(b);
  },
  moveWall(el) {
    const live = app.live;
    if (!live || !town) return;
    if (!app.canAct) { toast('Het spel is nu niet actief.', 'err'); return; }
    const i = Number(el.dataset.i); const j = Number(el.dataset.j); const what = el.dataset.what;
    const gate = gateList(live).find((g) => g.tiles.some(([a, b]) => a === i && b === j));
    let tiles; let label;
    if (what === 'run') { tiles = wallRun(live, i, j); label = `Muur (${tiles.length} stukken)`; }
    else if (gate && (what === 'gate' || what === 'one')) { tiles = gate.tiles.map(([a, b]) => [a, b]); label = 'Poort'; }
    else { tiles = [[i, j]]; label = 'Muurstuk'; }
    cancelPlace();
    if (app.mode) setMode(null);
    openPanelMobile(false);
    town.startWallMove(tiles, i, j, label);
  },
  moveHere() { if (town) town.dropMove(); },
  placeNext(el) { placeNext(el && el.dataset.id ? Number(el.dataset.id) : null); },
  moveStop() { if (town) town.cancelMove(); },
  async demolish(el) {
    const stop = el.dataset.stop === '1';
    if (!confirm(stop ? `De bouw van ${el.dataset.name} stoppen? Je krijgt de helft van de grondstoffen terug.` : `${el.dataset.name} afbreken? Je krijgt een deel van de grondstoffen terug.`)) return;
    const r = await act('/demolish', { id: Number(el.dataset.id) }, stop ? 'Bouw gestopt' : `${el.dataset.name} afgebroken`);
    if (r) actions.deselect();
  },
  landMode() { setMode(app.mode === 'land' ? null : 'land'); },
  modeDone() { setMode(null); },
  // de gekozen troepen naar huis (een groep, één troep uit een groep, alle van een soort of het hele leger)
  selHome() {
    const sel = town.sel;
    if (!sel) return;
    if (sel.type === 'group') fieldOrder({ action: 'order', id: sel.id, target: { type: 'home' } });
    else if (sel.type === 'groups') fieldOrders(sel.ids.map((id) => ({ action: 'order', id, target: { type: 'home' }, keepSel: true })));
    else town.issue(sel, null, { type: 'home' });
    town.clearSel();
  },
  groupsHome() {
    const sel = town.sel;
    if (sel && (sel.type === 'groups' || sel.type === 'army')) fieldOrders(sel.ids.map((id) => ({ action: 'order', id, target: { type: 'home' }, keepSel: true })));
    else if (sel && sel.type === 'kind') town.issue(sel, null, { type: 'home' });
    town.clearSel();
  },
  cancelVillager() {
    town.clearSel();
    $('#placeHint').hidden = true;
  },
  fieldPick(el) {
    const g = (app.live.field || []).find((x) => x.id === Number(el.dataset.id));
    if (!g) return;
    town.setSel({ type: 'group', id: g.id });
    const p = groupPos(g, app.now());
    town.centerOnPos(p.x, p.y);
    openPanelMobile(false);
  },
  // een wilde bron uit de lijst in het paneel: de kaart erheen
  depPick(el) {
    const d = town.terr && town.terr.deposits.find((x) => x.id === Number(el.dataset.id));
    if (!d) return;
    town.centerOnPos(d.x, d.y);
    openPanelMobile(false);
  },
  // een gedood dier uit de lijst in het paneel: tonen, of meteen laten slachten
  preyShow(el) {
    const b = town.terr && town.terr.boars.find((x) => x.id === Number(el.dataset.id));
    if (!b) return;
    const p = preyAt(app.live, b); town.centerOnPos(p.x, p.y);
    openPanelMobile(false);
  },
  // door de dichtste groep die niets doet, anders door een dorpeling uit de stad
  preyCut(el) {
    const q = town.terr && town.terr.boars.find((x) => x.id === Number(el.dataset.id));
    if (!q) return;
    const b = { id: q.id, ...preyAt(app.live, q) };
    const now = app.now(); const target = { type: 'prey', id: b.id };
    const far = (g) => { const p = groupPos(g, now); return Math.hypot(p.x - b.x, p.y - b.y); };
    const free = (app.live.field || []).filter((g) => !g.fight && !g.work && !(g.pending && now < g.t1)).sort((x, y) => far(x) - far(y));
    fieldOrder(free.length ? { action: 'order', id: free[0].id, target } : { action: 'send', spec: { villager: 'idle' }, target })
      .then((r) => { if (r) { town.centerOnPos(b.x, b.y); openPanelMobile(false); } });
  },
  fieldHome(el) { fieldOrder({ action: 'order', id: Number(el.dataset.id), target: { type: 'home' } }); },
  fieldVillager() {
    const d = tcDoor();
    fieldOrder({ action: 'send', spec: { villager: 'idle' }, to: { x: d.gx, y: d.gy + 1.6 } }).then((r) => { if (r) openPanelMobile(false); });
  },
  fieldSend() {
    const units = readFieldUnits();
    if (!Object.keys(units).length) { toast('Kies hoeveel soldaten er op pad gaan.', 'err'); return; }
    const d = tcDoor();
    fieldOrder({ action: 'send', spec: { units }, to: { x: d.gx + 0.8, y: d.gy + 1.8 } }).then((r) => { if (r) openPanelMobile(false); });
  },
  raidAsk() {
    const raid = raidIncoming();
    if (raid) offerRaid(raid);
  },
  harvest(el) { harvestNode(Number(el.dataset.id), null); },
  vill(el) { changeVillagers(el.dataset.res, Number(el.dataset.d)); },
  upgrade(el) {
    const b = app.live.buildings.find((x) => x.id === Number(el.dataset.id));
    act('/upgrade', { id: Number(el.dataset.id) }, b && b.type === 'tc' ? 'Je volk maakt zich klaar voor een nieuw tijdperk!' : 'Verbetering gestart');
  },
  // troepen en dorpelingen ontslaan (plaats maken in de bevolking, bv. voor een ram)
  async dismissOpen(el) {
    dismissNeed = (el && el.dataset.need) || null;
    // een verdeling van de dorpelingen die nog moet vertrekken, eerst versturen (anders kloppen de aantallen niet)
    if (app.pendingAlloc) { clearTimeout(allocTimer); await sendAlloc(); }
    openModal('dismiss', { need: dismissNeed, first: el && el.dataset.first });
  },
  dismissAll(el) {
    const i = document.querySelector(el.dataset.vill ? `[data-dismiss-vill="${el.dataset.vill}"]` : `[data-dismiss-unit="${el.dataset.unit}"]`);
    if (i) { i.value = el.dataset.n; updateDismissSummary(); }
  },
  async dodismiss(el) {
    const { units, villagers } = readDismiss();
    const n = Object.values(units).reduce((a, b) => a + b, 0);
    const v = Object.values(villagers).reduce((a, b) => a + b, 0);
    if (!n && !v) { toast('Kies wie je wil ontslaan.', 'err'); return; }
    const words = [n && `${n} ${n > 1 ? 'soldaten' : 'soldaat'}`, v && `${v} ${v > 1 ? 'dorpelingen' : 'dorpeling'}`].filter(Boolean).join(' en ');
    if (!confirm(`${words} ontslaan? Dat kan je niet ongedaan maken.`)) return;
    el.disabled = true;
    const r = await act('/dismiss', { units, villagers }, `${words} ontslagen: er is weer plaats in je bevolking.`);
    if (r) closeModal(); else el.disabled = false;
  },
  setmax(el) { const i = document.getElementById(`tn-${el.dataset.unit}`); if (i) i.value = Math.max(1, Number(el.dataset.max)); },
  train(el) {
    const i = document.getElementById(`tn-${el.dataset.unit}`);
    const n = Math.floor(Number(i && i.value) || 0);
    if (n < 1) { toast('Kies een aantal.', 'err'); return; }
    act('/train', { unit: el.dataset.unit, count: n }, 'Training gestart');
  },
  // een training annuleren (de hele opdracht, of met data-n zoveel troepen minder): alles komt terug
  async trainCancel(el) {
    const d = el.dataset;
    const body = { key: d.key, id: Number(d.id), i: Number(d.i), unit: d.unit };
    if (d.n) body.n = Number(d.n);
    el.disabled = true;
    const r = await act('/train/cancel', body);
    if (r && r.cancel) {
      const c = r.cancel;
      const back = RES.filter((k) => c.refund[k] > 0).map((k) => `${UI.fmt(c.refund[k])} ${RES_NAMES[k].toLowerCase()}`).join(', ');
      toast(`${c.n}× ${UNITS[c.unit].name} geannuleerd${back ? `: ${back} terug` : ''}.`, 'ok');
    } else el.disabled = false;
  },
  // een elite-upgrade kies je maar één keer: eerst bevestigen
  eliteUp(el) {
    const U = UPGRADES[el.dataset.id];
    if (!U || !confirm(`${U.name} voor je ${unitLow(U.unit)}? Je kiest één van de vier, voor de rest van het seizoen: de andere drie kan je daarna niet meer nemen.`)) return;
    act('/research', { id: el.dataset.id }, `${U.name}: de smeden en geleerden gaan aan het werk`);
  },
  research(el) {
    act('/research', { id: el.dataset.id }, 'Onderzoek gestart');
  },
  buildBoat() {
    act('/boat', {}, 'Het bootje wordt gebouwd: vrije dorpelingen gaan meteen aan boord.');
  },
  // alles wat in aanbouw is, stoppen
  wallCancelAll() {
    const tiles = wallQueue(app.live).flatMap((q) => q.t).map((x) => { const { i, j } = tileOf(x); return [i, j]; });
    if (tiles.length) removeWalls(tiles);
  },
  async fixBreach() {
    const r = await act('/wall/breach', {});
    if (r) toast(`De metselaars dichten de bres: ${masonsText()}`, 'ok', 'hammer');
  },
  repairWall() {
    act('/wall/repair', {}, 'Je metselaars herstellen de muur.');
  },
  trade() {
    act('/trade', { give: $('#tr-give').value, get: $('#tr-get').value, amount: Math.floor(Number($('#tr-amount').value) || 0) }, 'Ruil voltooid');
  },
  // je troepen bij een bondgenoot terugroepen: venster om te kiezen welke (alles of een deel)
  recall(el) { openModal('recall', { kind: 'support', id: Number(el.dataset.id) }); },
  // versterking van een ander uit je stad terugsturen: zelfde venster (alles staat aangevinkt, of kies een deel)
  sendBack(el) { openModal('recall', { kind: 'host', id: Number(el.dataset.id) }); },
  recallFill(el) {
    for (const i of document.querySelectorAll('[data-recall-unit]')) i.value = el.dataset.all ? i.max : 0;
    updateRecallSummary();
  },
  recallUnit(el) {
    const i = document.querySelector(`[data-recall-unit="${el.dataset.unit}"]`);
    if (i) { i.value = el.dataset.n; updateRecallSummary(); }
  },
  async doRecall(el) {
    const units = readRecall();
    const n = Object.values(units).reduce((a, b) => a + b, 0);
    if (!n) { toast('Kies welke troepen naar huis gaan.', 'err'); return; }
    const hill = el.dataset.kind === 'hill';
    const src = UI.recallSource(app, recallArg);
    el.disabled = true;
    try {
      const quest = el.dataset.kind === 'quest';
      await post(hill ? '/hill/recall' : quest ? '/quest/recall' : '/recall', hill || quest ? { units } : { id: Number(el.dataset.id), units });
      toast(`${n} ${n > 1 ? 'troepen keren' : 'soldaat keert'} ${el.dataset.kind === 'host' && src ? `terug naar ${src.player}` : 'naar huis'}.`, 'ok');
      closeModal();
      await refresh();
      if (hill) await loadMap(true);
      if (app.view === 'world') { world.setMarches(app.data.marches); renderPanel(); }
    } catch (e) { toast(e.message, 'err'); el.disabled = false; }
  },
  // een ander gebouw op de plek waar je tikte (rij 'Ook op deze plek' in het paneel)
  pickBuilding(el) {
    const id = Number(el.dataset.id);
    if (!app.live.buildings.some((x) => x.id === id)) return;
    app.selBuilding = id; town.selected = id; app.selWall = null; town.selWall = null;
    town.lastPick = null;
    renderPanel();
  },
  deselect() {
    app.selBuilding = null; town.selected = null; app.selWall = null; town.selWall = null; app.pickStack = null;
    if (world) world.selected = null;
    renderPanel();
  },
  selectWall() {
    const w = app.live.buildings.find((b) => b.type === 'wall');
    app.selBuilding = w.id;
    renderPanel();
  },
  send(el) {
    const sel = world.selected;
    if (!sel) return;
    const o = sel.obj;
    const target = sel.kind === 'hill' ? { kind: 'hill', id: o.id, name: o.name, x: o.x, y: o.y } : sel.kind === 'camp'
      ? { kind: 'camp', id: o.id, name: `Roverskamp (niveau ${o.level})`, x: o.x, y: o.y, camp: o }
      : { kind: 'town', id: o.id, name: o.name, x: o.x, y: o.y, peaceEnd: o.peaceEnd, player: o.player, playerId: o.playerId, betray: el.dataset.betray === '1' };
    openSend(target, el.dataset.kind);
  },
  async sendTo(el) {
    if (!app.map) await loadMap();
    const target = townTarget(Number(el.dataset.id));
    if (target) openSend(target, el.dataset.kind);
  },
  sendall(el) {
    const i = document.querySelector(`[data-send-unit="${el.dataset.unit}"]`);
    if (i) { i.value = el.dataset.n; syncRange(i); updateSendSummary(); }
  },
  // uitleg met beelden (spyguide.js): ook één keer vanzelf, zie offerGuide
  guide(el) { openModal('guide', el.dataset.id); },
  // de foto in een rapport van een verkenning, schermvullend
  async photo() {
    const r = app.photo; if (!r) return;
    const P = await import('./photo.js');
    photoUi = P; P.openPhoto(r.photo, r.target, r.when);
  },
  // zoveel mogelijk van één grondstof, tot de karavaan vol is
  sendmax(el) {
    const i = document.querySelector(`[data-send-res="${el.dataset.r}"]`); const box = $('#sendCargo'); if (!i || !box) return;
    const { res } = readSend(); const rest = Object.keys(res).reduce((a, r) => a + (r === el.dataset.r ? 0 : res[r]), 0);
    i.value = Math.max(0, Math.min(Number(i.max), Number(box.dataset.cap) - rest)); updateSendSummary();
  },
  // open veldslag: een aanval op je stad tegemoet gaan (venster met troepen kiezen, zoals bij een aanval)
  intercept(el) {
    const m = (app.data.marches || []).find((x) => x.id === Number(el.dataset.id));
    if (!m) return;
    openSend({ kind: 'march', id: m.id, name: `het leger van ${m.player}`, x: m.to.x, y: m.to.y, march: m }, 'intercept');
  },
  // een leger dat niet thuis is (tabblad Mijn leger, stadsoverzicht): de kaart erheen en het kiezen
  async armyGo(el) {
    const what = el.dataset.what;
    if (what === 'field') {
      if (app.view !== 'town') switchView('town');
      actions.fieldPick(el);
      return;
    }
    if (what === 'hill') { await actions.hillGo(el); return; }
    if (what === 'quest') { await actions.questGo(el); return; }
    closeModal();
    if (app.view !== 'world') switchView('world');
    if (!app.map) await loadMap();
    if (what === 'march') {
      const m = (app.data.marches || []).find((x) => x.id === Number(el.dataset.id));
      if (!m) return;
      world.setMarches(app.data.marches);
      const p = world.marchPos(m, app.now());
      world.centerOnTile(Math.floor(p.gx), Math.floor(p.gy));
      world.selected = { kind: 'march', obj: m };
    } else {
      const x = Number(el.dataset.x); const y = Number(el.dataset.y);
      world.centerOnTile(x, y);
      const t = app.map.towns.find((o) => o.x === x && o.y === y);
      world.selected = t ? { kind: 'town', obj: t } : null;
    }
    renderPanel();
    openPanelMobile(true);
  },
  async turnback(el) {
    const m = (app.data.marches || []).find((x) => x.id === Number(el.dataset.id));
    const ask = m && m.fought ? 'Je leger keert terug naar huis in plaats van verder te trekken naar de stad. Zeker?'
      : 'Je troepen keren om en lopen terug naar huis (even lang als ze al onderweg waren). Zeker?';
    if (!confirm(ask)) return;
    const r = await act('/march/turnback', { id: Number(el.dataset.id) }, 'Je troepen keren terug naar huis');
    if (r) { await refresh(); if (app.view === 'world') { world.setMarches(app.data.marches); renderPanel(); } }
  },
  // verzendvenster: zelf besturen of automatisch bij aankomst (onthouden op dit toestel)
  sendMode(el) {
    sendCtx.mode = el.dataset.mode === 'auto' ? 'auto' : 'manual';
    store.set('rvs-sendmode', sendCtx.mode);
    const box = $('#sendMode');
    if (box) setHTML(box, UI.sendModeHtml(sendCtx.mode, UI.sendModeFor(sendCtx.target, sendCtx.kind), app.live && app.live.tech));
  },
  async dosend(el) {
    const { units, res } = readSend();
    const kind = el.dataset.kind;
    const t = sendCtx.target;
    if (kind === 'intercept') {
      el.disabled = true;
      try {
        await post('/intercept', { march: t.id, units, mode: sendCtx.mode });
        toast('Je troepen gaan het leger tegemoet!', 'ok');
        closeModal();
        await refresh();
        if (app.view === 'world') { world.setMarches(app.data.marches); renderPanel(); }
      } catch (e) {
        toast(e.message, 'err');
        el.disabled = false;
      }
      return;
    }
    if (t.betray && !confirm(`${t.player || 'Deze speler'} is je bondgenoot. Wil je hem echt verraden en ${kind === 'scout' ? 'verkennen' : 'aanvallen'}?`)) return;
    el.disabled = true;
    try {
      const r = await post('/march', { kind, targetKind: t.kind, targetId: t.id, units, res, betray: !!t.betray, mode: UI.sendModeFor(t, kind) ? sendCtx.mode : null });
      const at = r && r.arriveAt ? new Date(r.arriveAt - (app.offset || 0)).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }) : null;
      toast(kind === 'trade' ? 'De karavaan vertrekt!' : kind === 'scout' ? 'Je verkenners zijn stilletjes vertrokken.' : r && r.queued ? `Je troepen zijn vertrokken. Wachtrij: ze komen aan om ${at}.` : 'Je troepen zijn vertrokken!', 'ok');
      if (t.kind === 'hill') loadMap(true);
      closeModal();
      await refresh();
      if (app.view === 'world') { world.setMarches(app.data.marches); renderPanel(); }
    } catch (e) {
      toast(e.message, 'err');
      el.disabled = false;
      // het roverskamp is er niet meer: venster dicht en de kaart opnieuw (het kamp verdwijnt, nieuwe rovers verschijnen)
      if (t.kind === 'camp' && /er niet meer/.test(e.message)) { closeModal(); world.selected = null; await loadMap(true); renderPanel(); }
    }
  },
  openReport(el) { showReport(Number(el.dataset.id)); },
  replay(el) { openReplay(Number(el.dataset.id), Number(el.dataset.share) || null, el.dataset.self === '1'); },
  // een rapport dat een clanlid deelde (kaartje in de clanchat)
  openShared(el) { openModal('shared', Number(el.dataset.id)); },
  raidReplay(el) { openRaidReplay(Number(el.dataset.id)); },
  async readAll() {
    await post('/reports/read-all').catch(() => {});
    app.data.unseenReports = 0; app.seenReports = 0;
    $('#badgeReports').hidden = true;
    openModal('reports');
  },
  // naar de chat (knop 'nieuwe berichten' of een melding): het kanaal met ongelezen berichten
  openChat(el) {
    const u = app.chat.unread || {};
    app.chat.chan = (el && el.dataset.chan) || (u.team ? 'team' : u.world ? 'world' : u.dm ? 'dm' : app.chat.chan);
    if (app.chat.chan === 'dm') app.chat.dm = null;
    openModal('team', u.clan ? null : 'chat');
  },
  // privébericht aan een speler (of de lijst met gesprekken)
  dmOpen(el) { openDm(Number(el.dataset.id) || null); },
  dmBack() { openDm(null); },
  clanAnswer(el) {
    const accept = el.dataset.accept === '1';
    const r = app.clan && [...app.clan.invites, ...app.clan.requests].find((x) => x.id === Number(el.dataset.id));
    if (accept && r && r.kind === 'invite' && !confirm(`Bij ${r.team ? r.team.name : 'deze clan'} gaan? Je verlaat dan ${app.data.team.name}. Troepen bij je bondgenoten komen naar huis.`)) return;
    clanCall('/clan/answer', { id: Number(el.dataset.id), accept }, el);
  },
  clanInvite(el) { clanCall('/clan/invite', { player: Number(el.dataset.id) }, el); },
  clanRequest(el) {
    if (!confirm(`Vragen om bij ${el.dataset.name} te komen? Aanvaarden ze, dan verlaat je meteen ${app.data.team.name}.`)) return;
    clanCall('/clan/request', { team: Number(el.dataset.id) }, el);
  },
  clanLeave(el) {
    const name = ($('#clanNewName') && $('#clanNewName').value.trim()) || '';
    if (!confirm(`Wil je ${app.data.team.name} echt verlaten? Je troepen bij je bondgenoten komen naar huis, en die van hen bij jou.`)) return;
    clanCall('/clan/leave', { name }, el);
  },
  clanKick(el) {
    if (!confirm(`${el.dataset.name} uit de clan zetten? Hij viel een clanlid aan.`)) return;
    clanCall('/clan/kick', { player: Number(el.dataset.id) }, el);
  },
  chatTab(el) {
    if (el.dataset.chan === 'dm') { openDm(app.chat.chan === 'dm' ? null : app.chat.dm); return; }
    app.chat.chan = el.dataset.chan;
    for (const t of document.querySelectorAll('.chat .tab')) t.classList.toggle('active', t === el);
    const m = $('#chatMsgs');
    if (m) { resetHTML(m); m.innerHTML = '<p class="empty">Laden…</p>'; delete m.dataset.loaded; }
    loadChat();
  },
  async mapTo(el) {
    closeModal();
    switchView('world');
    if (!app.map) await loadMap();
    world.centerOnTile(Number(el.dataset.x), Number(el.dataset.y));
    const t = app.map.towns.find((x) => x.id === Number(el.dataset.id));
    if (t) { world.selected = { kind: 'town', obj: t }; renderPanel(); }
  },
  // op bezoek bij een clanlid: ernaartoe (ook naar het volgende dorp), een gebouw bekijken, en weer naar je eigen stad
  visit(el) { openVisit(Number(el.dataset.id), el); },
  visitPick(el) { if (app.visit) pickVisit(el.dataset.id ? Number(el.dataset.id) : null, el.dataset.go === '1'); },
  visitLeave() { openPanelMobile(false); switchView('town'); },
  battleGo(el) { openBattle(Number(el.dataset.id)); },
  askLater() { hideAsk(); toast('Kiezen kan nog tot het leger er is, met de aftelbalk op de kaart.', '', 'hourglass'); },
  friendlyChallenge(el) { challengeFriendly(Number(el.dataset.id), el.dataset.role, el); },
  friendlyAnswer(el) { answerFriendly(Number(el.dataset.id), !!el.dataset.accept, el.dataset.mode || null); },
  friendlyLater() { hideAsk(); toast('Antwoorden kan later via de balk bovenaan of in het Team-venster.', '', 'swords'); },
  friendlyShow(el) {
    const b = (app.data.battles || []).find((x) => x.id === Number(el.dataset.id) && x.status === 'invite');
    if (b && !offerFriendly(b)) openModal('team');
  },
  practice(el) { startPractice(el.dataset.role); },
  pushOn() { enablePush(); },
  pushOff() { disablePush(); },
  pushPref(el) { setPushPref(el.dataset.k); },
  async pushTest() {
    try {
      const r = await post('/push/test', {});
      app.pushNote = r.sent ? 'Proefmelding verstuurd: kijk bovenaan je scherm of in je meldingen.' : null;
      app.pushErr = r.sent ? null : 'Er staat geen toestel ingeschreven. Zet de meldingen opnieuw aan.';
      if (!r.sent) app.pushOn = false;
      toast(r.sent ? 'Proefmelding verstuurd.' : 'Geen toestel gevonden: zet de meldingen opnieuw aan.', r.sent ? 'ok' : 'err', 'bell');
      refreshPushCards();
    } catch (e) { toast(e.message, 'err'); }
  },
  async prechoose(el) {
    const id = Number(el.dataset.id); const mode = el.dataset.mode;
    const m = app.data.marches.find((x) => x.id === id);
    const key = m && !m.own ? 'defPref' : 'pref'; // een aanval op jouw stad: jouw keuze als verdediger
    const next = m && m[key] === mode ? null : mode; // nog eens tikken = keuze ongedaan maken
    try {
      await post('/march/mode', { id, mode: next });
      if (m) m[key] = next;
      const ask = $('#battleAsk');
      if (ask && ask.dataset.kind === 'arrival' && Number(ask.dataset.id) === id) hideAsk();
      renderArrival();
      renderPanel();
    } catch (e) { toast(e.message, 'err'); }
  },
  // tabblad onderaan: een ander tabblad opent dat; hetzelfde (open) tabblad klapt het menu in
  bbTab(el) {
    const t = el.dataset.tab;
    if (t !== 'build' && (app.placing || app.mode)) setMode(null);
    if (t === bbTabNow() && !app.bbMin) app.bbMin = true;
    else { app.bbTab = t; app.bbMin = false; }
    store.set('rvs-buildbar-min', app.bbMin);
    store.set('rvs-buildbar-tab', app.bbTab);
    renderBuildBar(true);
    updateTimers();
  },
  // bouwadvies: naar het gebouw (een gebundelde kaart toont bij elke tik het volgende gebouw van die soort)
  adviceGo(el) {
    const live = app.live;
    let b = null;
    if (el.dataset.id) b = live.buildings.find((x) => x.id === Number(el.dataset.id));
    else {
      const key = `${el.dataset.type}|${el.dataset.level}`;
      const list = live.buildings.filter((x) => x.type === el.dataset.type && x.level === Number(el.dataset.level) && !live.builds.some((j) => j.bid === x.id));
      if (!list.length) return;
      const i = ((app.adviceIdx[key] ?? -1) + 1) % list.length;
      app.adviceIdx[key] = i;
      b = list[i];
    }
    if (b) focusBuilding(b);
  },
  async alertGo(el) {
    switchView('world');
    if (!app.map) await loadMap();
    world.centerOnTile(Number(el.dataset.x), Number(el.dataset.y));
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (el && actions[el.dataset.action]) {
    e.preventDefault();
    actions[el.dataset.action](el);
    return;
  }
  if (e.target.id === 'modal') closeModal();
});

document.addEventListener('change', (e) => {
  const el = e.target;
  // Een keuzelijst houdt na je keuze de focus, en dan ververst het paneel niet meer (isBusy): laat ze los, ook als het
  // loslaten van de muis in de open lijst verloren ging.
  if (el.tagName === 'SELECT' && el.closest('#panel')) { el.blur(); release(); }
  if (el.dataset.change === 'rally') act('/villagers', { rally: el.value }, 'Instelling bewaard').then((r) => { if (!r) el.value = app.live.rally || 'auto'; });
});

document.addEventListener('input', (e) => {
  if (e.target.matches('[data-send-range]')) { const i = document.querySelector(`[data-send-unit="${e.target.dataset.sendRange}"]`); if (i) i.value = e.target.value; updateSendSummary(); }
  if (e.target.matches('[data-send-unit], [data-send-res]')) { syncRange(e.target); updateSendSummary(); }
  if (e.target.matches('[data-dismiss-unit], [data-dismiss-vill]')) updateDismissSummary();
  if (e.target.matches('[data-recall-unit]')) updateRecallSummary();
});

document.addEventListener('keydown', (e) => {
  if (battle && battle.open) return; // het slagveld heeft zijn eigen toetsen
  if (e.key === 'Escape') {
    if (photoUi && photoUi.photoOpen()) photoUi.closePhoto();
    else if (!$('#modal').hidden) closeModal();
    else if (app.visit) { if (app.visit.sel != null) pickVisit(null); else switchView('town'); }
    else if (town && town.moveB) town.cancelMove();
    else if (app.placing) cancelPlace();
    else if (app.mode) setMode(null);
    else if (town && town.sel) actions.cancelVillager();
    else if (app.selBuilding) actions.deselect();
  }
  // R: het gebouw dat je neerzet of verplaatst draaien (niet tijdens het typen)
  if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') && town && (town.moveB || app.placing)) {
    if (town.rotateGhost()) e.preventDefault();
  }
});

// Je account bestaat al, maar je speelt nog niet mee in deze wereld (een nieuw seizoen): kies hoe je heet en hoe je stad heet
let joinAs = null;
function askJoin(r, password) {
  joinAs = { name: r.login, password };
  actions.authTab(document.querySelector('.tab[data-tab="register"]'));
  document.querySelector('#auth .tabs').hidden = true;
  const f = $('#registerForm');
  for (const el of f.querySelectorAll('[data-new]')) { el.hidden = true; for (const i of el.querySelectorAll('input')) { i.disabled = true; i.value = ''; } }
  f.elements.playerName.value = r.name || r.login;
  $('#joinHello').hidden = false;
  $('#joinHello').innerHTML = `<b>Welkom terug, ${UI.esc(r.login)}!</b> Er is een nieuw seizoen. Je login${r.titles ? ` en je ${r.titles === 1 ? 'titel' : `${r.titles} titels`} blijven` : ' blijft'} zoals ze ${r.titles ? 'zijn' : 'is'}. Kies hoe je dit seizoen heet en hoe je stad heet.`;
}

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  $('#authError').textContent = '';
  try {
    const r = await post('/login', { name: f.get('name'), password: f.get('password') });
    if (r.join) { askJoin(r, f.get('password')); return; }
    startGame(await get('/state'));
  } catch (err) { $('#authError').textContent = err.message; }
});

$('#registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  $('#authError').textContent = '';
  const acc = joinAs || { name: f.get('name'), password: f.get('password') };
  const btn = e.target.querySelector('button[type=submit]');
  btn.disabled = true;
  try {
    await post('/register', { ...acc, playerName: f.get('playerName'), townName: f.get('townName'), joinCode: f.get('joinCode'), civ: f.get('civ') });
    startGame(await get('/state'));
  } catch (err) { $('#authError').textContent = err.message; } finally { btn.disabled = false; }
});

document.addEventListener('submit', async (e) => {
  if (e.target.id === 'shareForm') { e.preventDefault(); shareReport(e.target); return; }
  if (e.target.id !== 'chatForm') return;
  e.preventDefault();
  const input = e.target.elements.text;
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  try {
    if (app.chat.chan === 'dm') {
      if (!app.chat.dm) { input.value = text; return; }
      await post('/dm', { to: app.chat.dm, text });
    } else await post('/chat', { channel: app.chat.chan, text });
    loadChat();
  } catch (err) { input.value = text; toast(err.message, 'err'); }
});

// Op een iPhone/iPad: uitleg om het spel als app op het beginscherm te zetten (in plaats van de Android-app).
// Al geopend vanaf het beginscherm? Dan tonen we niets.
(function appLink() {
  const el = $('#appLink');
  if (!el) return;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (standalone) { el.hidden = true; return; }
  if (ios) {
    el.classList.add('ios');
    el.innerHTML = `<b>Als app op je iPhone:</b> tik in Safari onderaan op <span class="share-ic" aria-label="Delen"></span> <b>Delen</b> en kies <b>Zet op beginscherm</b>.`;
  }
})();

for (const el of document.querySelectorAll('[data-icon]')) el.insertAdjacentHTML('afterbegin', UI.icon(el.dataset.icon));
// 'Speel je nog?' (humancheck.js): vóór boot(), want de eerste /state kan het al vragen
initHuman({ active: () => activeAt });
boot();
