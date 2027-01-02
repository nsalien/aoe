# Rijken van de Vallei — instructies voor Claude

Browser-strategiespel (isometrisch, "bouw je rijk") voor een kleine vriendengroep.
**Lees ook `context.md`**: spelregels, voorkeuren van de gebruiker, wat al gebouwd is en hoe je test. Werk het bij na grote wijzigingen.
Draait op **Cloudflare Pages + Pages Functions + D1** (gratis plan). Alle tekst in het spel is **Nederlands**.
Het seizoen heeft (voorlopig) **geen einde**: `phaseOf` geeft enkel `lobby` of `war`, er is geen `warEnd` en de tijd
bevriest nooit. Hoe het seizoen eindigt, wordt later bepaald; `world.war_ms` is een ongebruikte kolom.

## Zo komt een wijziging online (automatisch)

1. Je werkt op je eigen sessie-branch (`claude/...` of `ccr-...`) en pusht daarheen.
2. De GitHub-actie `.github/workflows/deploy.yml` doet dan vanzelf:
   - `npm test`
   - **cherry-pick** van de nieuwe commits naar `main` (`scripts/promote.sh`); botst dat, maar loste je branch het conflict al op, dan komt de branch met een merge-commit op `main`
   - **deploy** van `main` naar Cloudflare (`scripts/deploy.sh`): database-migraties, Pages-project, publicatie.
3. Na ±2 minuten staat het op https://rijken-van-de-vallei.pages.dev
   (wat online gaat is **`dist/`**, niet `public/`: zie 'Publicatie' hieronder. `bundle.mjs` schrijft er `version.txt`; een spel dat openstaat, ziet zo de nieuwe versie en laadt opnieuw, zie `checkBuild`
   in `main.js`; hetzelfde nummer komt in `js/build.js` (`BUILD` en `SPRITES`, leeg in git: niet zelf invullen), want een gsm die een gesloten pagina herstelt, start met oude scripts uit zijn cache)

**Publicatie** (sinds 1/1, `scripts/deploy.sh`): lokaal werk je gewoon met de losse bestanden in `public/`; bij de deploy maken twee scripts er `dist/` van.
- `scripts/bundle.mjs` (esbuild) bundelt `main.js` en `render-worker.js` naar `/b/<versie>/` en past `index.html` aan. De versie = afdruk van alle js, css en html: verandert enkel de server, dan herlaadt niemand.
  `updates.js` en andere dynamische imports worden een eigen stuk. De losse bestanden gaan ook mee (`/admin.html`, `/updates`). Gebruik in `public/js` geen andere paden naar code dan `import` en `new Worker(new URL('./render-worker.js', import.meta.url))`.
- `scripts/sprites.mjs` maakt ±2450 **3D-beelden vooraf** (gebouwen in elk volk en niveau, muren, poorten, bomen; 2 px, niet gedraaid): `/sprites/<afdruk>/index.json` + `n.bin`. Het spel haalt ze in `fromBaked` (`sprite3d.js`); wat er
  niet bij is (mannetjes, gedraaid, scherp), maakt het toestel zelf. De afdruk volgt uit de tekencode: niet veranderd = gewoon van de site gehaald, anders ±1,5-3 min rekenen tijdens de deploy. De sleutels komen uit `buildKey`, `wallKey`,
  `gateKey`, `propKey`: nieuw soort beeld of een andere sleutel? Zet het ook in `jobs()`. Eén beeld uitrekenen = `renderJob` (`renderjob.js`), gedeeld door de browser en dit script. Mislukt het script, dan gaat de deploy gewoon door.
- Een bestand dat niet bestaat, geeft op Pages `index.html` terug (status 200): zet dus nooit `immutable` op `/b/` of `/sprites/`. Het kleine script vooraan in `index.html` laadt de pagina opnieuw als de code er niet (meer) is.
- Lokaal nakijken: `node scripts/sprites.mjs dist/sprites` (±1,5 min), `node scripts/bundle.mjs dist <afdruk>`, `npx wrangler pages dev dist --port 8789`. Tests: `tests/bundle.test.js`.

Daarom:

- **Begin elke sessie met** `git fetch origin main && git merge --no-edit origin/main`,
  zodat je verder bouwt op wat andere sessies al online zetten.
- Voer **altijd `npm test` uit vóór je pusht**. Push geen half werk: alles wat op je branch staat, gaat live.
- Maak kleine, duidelijke commits (één onderwerp per commit). De cherry-pick neemt ze één voor één over.
- **Nieuwsartikel bij elke volwaardige update** (nieuwe functie, nieuwe regels of balans, zichtbare grafische vernieuwing; niet
  voor een kleine bugfix): zet bovenaan `UPDATES` in `public/js/updates.js` een artikel voor de spelers (id +1, datum en uur,
  tag, icoon, titel, korte intro, blokken met tussenkoppen). Schrijf in gewone taal: wat is nieuw, waar vind je het, wat betekent
  het voor jou. Geen code of bestandsnamen. Spelers zien het via de knop **Nieuws** (rood getal + één melding) en op `/updates`.
  Een eigen commit ("Nieuws: …"), samen met de update gepusht.
- **Main moet altijd up to date zijn** (gevraagd 22/12 en 28/12). Kijk na elke push of de actie slaagde: `gh api "repos/nsalien/aoe/actions/runs?branch=<branch>&per_page=1"`. Pas klaar als je werk op `origin/main` staat.
  Merge ook vlak vóór je pusht nog eens `origin/main`: andere sessies werken tegelijk, en nieuwsnummers en punten in `context.md` botsen het vaakst (neem dan het volgende nummer).
- Faalt de stap "Overnemen op main" door een conflict? Merge `origin/main` in je branch, los het conflict op, test, push opnieuw: gewoon pushen volstaat (nooit force). Het script neemt dan
  exact over wat in je branch staat. Zit er al wat op je branch van voor 28/12, dan krijg je het nieuwe script met die merge mee. Tests: `tests/promote.test.js` (zelf iets aan het script veranderen = eerst daar).
- Geannuleerd (`cancelled`, kan als er drie pushes tegelijk wachten) of een test die door toeval omviel? Start de mislukte run opnieuw; zoek de oorzaak van een wankele test, want die houdt main voor iedereen tegen.
- Wijzigingen aan `.github/workflows/` kunnen enkel automatisch naar main als het geheim `GH_PUSH_TOKEN` bestaat.
  Vermijd die wijzigingen tenzij de gebruiker erom vraagt.

## Database

- Schema = de bestanden in `migrations/`. **Wijzig nooit een bestaande migratie**; maak een nieuw bestand
  `migrations/000N_omschrijving.sql`. De deploy voert nieuwe migraties automatisch uit.
- Lokaal: `npm run db:init:local` past de migraties toe op de lokale database. Gebruik in wrangler-opdrachten de
  binding `DB` (bv. `npx wrangler d1 execute DB --local --command "…"`), niet de naam.
- Een stad is één rij (`towns.state` = JSON, zie `public/shared/sim.js`). Hou dat zo: dat spaart D1-limieten.
- De database `rijken-db-eu` staat in **West-Europa** (`weur`), dicht bij de spelers (België). De server draait bij de speler,
  dus elke D1-vraag is een rondreis naar de database: vragen na elkaar tellen op (bundel onafhankelijke vragen in één
  query of `db.batch()`; D1 weigert wel een `UNION ALL` van meer dan een paar delen: gebruik subvragen, en test SQL met
  `npx wrangler d1 execute DB --local`, niet enkel met node:sqlite). Tot december 2026 stond ze in Oost-Amerika (`rijken-db`; gewist op 1/1/2027 na een ja van de gebruiker, er is dus geen reservekopie van het seizoen van december meer).
  `scripts/d1-move.sh` deed die verhuis tijdens een deploy (enkel als er geen slag liep; wie speelde,
  zag even 'onderhoud'; legers onderweg en overvallen stonden zolang stil: `reopen` schuift `marches.depart_at/arrive_at`,
  `terr.camp.raid.start/at`, `terr.camp.next` en `towns.raid_at` op met de duur van het onderhoud, begin in `config.verhuis_pauze`).
- **Onderhoud**: `world.maintenance = 1` → elk spelverzoek krijgt 503 "even onderhoud" (de browser toont dat en probeert
  opnieuw) en de cron-worker doet niets. Zo schrijft niemand naar de database terwijl ze gekopieerd wordt.

## Gratis limieten (belangrijk bij nieuwe functies)

- Workers: 100k verzoeken/dag (per account, samen met de andere projecten), **~10 ms CPU per verzoek = de grens die telt**. D1: 1.000 query's per verzoek, een `db.batch()` telt als één (nagekeken 1/1/2027; vroeger dachten we
  50, daarop zijn sommige grenzen in de code nog afgestemd). Hou het toch ruim onder 50: elke vraag is een rondreis (teller in `functions/lib/http.js`). Meerdere leesvragen samen: `db.many([...])` (zoals in `/state`).
- **Stad en mars altijd samen bewaren** (1/1, `functions/lib/atomic.js`): een verzoek kan op elk moment afbreken (rekentijd). Gaan troepen of grondstoffen van de ene rij naar de andere (stad, mars, versterking, heuvelstad, ronde), dan
  moeten beide kanten in **één** `db.batch`, met een bewaker: geef ze mee als `also(result, town) = { need, after }` aan `mutateTown`/`saveTown` (idem `mutateHill`, `saveHill`, `mutateQuest`): `need` = rijen die er nog moeten zijn
  (`still`, `marchThere`), `after` = wat erbij hoort (`marchRow`, `goneRow`, `backRow`). Klopt de versie niet, dan gebeurt er niets. Nooit eerst de stad en daarna de mars. Tests: `tests/atomic.test.js` (breekt elk verzoek na elke vraag af).
- D1: 5M gelezen rijen/dag, 100k geschreven rijen/dag. Schrijf enkel bij acties, gebruik indexen, geen tabelscans per peiling.
- Alles wordt "lui" berekend (`advance()` in `sim.js`, `processDue()` in `functions/lib/game.js`). De **cron-worker** (elke minuut,
  `cronTick` in `functions/lib/crontick.js`) doet het zware werk: aangekomen legers (hooguit 3 per minuut), vazallen, meldingen
  en de bots. Hij zet `world.cron_at`; zolang dat recent is (`CRON_STALE`), verwerkt een gewoon verzoek enkel nog hooguit 2 legers
  van of naar die speler (`processDue(..., { max, mine, light })`) en geen bots of meldingen. Zonder cron: alles zoals vroeger.
- **Rekentijd meten** (zie `context.md` › Testen): een realistische wereld met `node:sqlite` + `handle()`, CPU zonder SQLite-tijd,
  ook in een vers proces (= koude isolate). Gemeten zware delen: `territory()` (het gebied rond een stad; nu met een snelle
  vooraf-test in plaats van overal `Math.hypot`, exact dezelfde uitkomst) en `advance()` van veel steden: overzichten van alle
  steden (`/map`, `/leaderboard`) gebruiken `settleBuilds` in plaats van `advance`. Elke D1-vraag is een rondreis: voeg vragen
  samen waar het kan (zoals in `/state`).
- **Een pas gestarte server is de maatstaf** (29/12, 'De server is even overbelast'): warm kost bijna alles 1 ms, maar het eerste verzoek in een nieuwe isolate ±6-8 ms; er kan dus
  amper iets bij. `territory(seed)` geeft bronnen, wild en kamp meteen, maar rekent `tiles`/`trees` (heel het gebied, koud ±12 ms) pas uit als iemand ze vraagt: gebruik op de server
  `tileAt(terr, i, j)` of `waterAt(terr, i, j)` voor losse tegels, nooit `terr.tiles` in een gewone actie of peiling (`tests/cputime.test.js` bewaakt dat). Ook duur: `homeSight`/`exploredNow`
  (±4-12 ms) en de eerste `localeCompare`/`toLocaleString` (±5 ms: sorteer in SQL of in de browser). Een voorwaarde voor een titel (`STATE` in `titles.js`) loopt bij **elke** peiling.
  Ook de **wereldkaart** (30/12): `generateTerrain` rekent 3136 tegels uit (koud ±15 ms). Zoekt de server een plek, dan `lazyTerrain(seed, size)` (zelfde tegels, pas uitgerekend als iemand kijkt) met
  `findSpot`/`evenSpot`/`campSpot`/`hillSpot`; losse tegel = `typeAt(terrain, x, y)`, afstanden eerst nakijken en het terrein laatst. Wat in `advance()` bij een aankomst gebeurt (`fieldArrive`), rekent elke
  peiling opnieuw tot de stad bewaard wordt, ook bij wie het Team-venster opent. `nav` van een slag wordt bij elke `/battle` opnieuw gemaakt: `lab0`/`lab1` zijn daarom lui.
- De browser peilt elke 20 s; verhoog dat niet zonder reden.

## Waar staat wat

- `public/shared/rules.js` — **alle** spelregels en balans (kosten, tijden, troepen, kampen). Gedeeld door server en browser.
  **5 tijdperken** (`AGES`, `MAX_AGE`): niveau N van een gebouw vraagt tijdperk N (`levelAge`, of `levelAges` per gebouw).
  Nieuwe gebouwen: molen en gildehuis (`boost` = productiebonus), bouwloods (`builders`, `buildSpeed` → `maxBuilds`/`buildTime`
  in `sim.js`; gebruik altijd `buildTime(s, ...)`, niet `levelTime`, voor bouwen), Academie (`research`), Adelshof (edelman),
  kathedraal (`loyalty`, `score`, `trains` = priesters). `loyaltyRegen` telt `BUILDINGS[type].loyalty × niveau` van elk gebouw op
  (kathedraal 1, monument 0,5 per uur). **Priester** (`UNITS.priest`, `support: true`, kathedraal, Gildentijd; `PRIEST` en
  `faith()` in `rules.js`): automatische slag (`battle.js`): `faith` (priesters × `per` / soldaten, max. 1) → aanval/verdediging
  × (1 + `auto` × faith) en de angst voor olifanten × (1 − faith van de verdediger). Live slag (`fieldbattle.js`): `blessTick` zet
  elke tik `r.bl` (regiment binnen `aura` van een levende priester van zijn kant); `moLoss` × `PRIEST.moLoss`, vluchten onder
  `PRIEST.rout` i.p.v. `FB.rout`, moed `regen`× sneller terug. `isSup(k)`: priesters staan in `groupPlan` achter de schutters
  en worden door de AI niet in de aanval gestuurd. **Elke priester loopt apart** (sinds 23/12): een eigen figuur en regiment, tot
  `FB.priestSolo` (8) per kant (meer = een figuur voor meerdere); de AI geeft elk zijn regiment (`r.fo`, `aiFollow`: voetvolk, schutters,
  ruiters, `FOLLOW` tegels weg van de vijand). Wie zelf kiest, mikt eerst op soldaten (`pickEnemy`, `nearestFoeReg`), en een figuur voor n
  soldaten slaat er met hooguit zoveel man als er priesters staan (`damage`); anders sneuvelen losse priesters meteen.
  **Automatisch blijven priesters achter de troepen** (gevraagd 25/12: "gelijkaardig aan de edelman, maar iets kwetsbaarder"): wie wint, verliest er `PRIEST.autoLoss` (1/3) × zoveel als gemiddeld (`survivors(…, won)` in `battle.js`).
  **Gewonden verzorgen** (`tendWounded` in `battle.js`, `healPer(kathedraal, tech)` in `rules.js`): wie wint (beide kanten, live en
  automatisch) krijgt per overlevende priester `PRIEST.heal` (2,5/3/4% volgens de kathedraal) + 1% (onderzoek `healing`, soort `faith`) van zijn
  gesneuvelden terug, hooguit `PRIEST.healMax` (4) priesters; niet voor belegeringstuig en edelmannen. Roep het op **na** `resolveBattle` of
  `fieldResult` en vóór `fateOf`, rapport en punten: `attLeft`/`attLost` zijn daarna al de definitieve cijfers, `b.healed` = wat er terugkwam
  (rapport `data.healed`, `battles.result.healed`, replay `res.healed`; `healedText`). Stad = kathedraal en onderzoek van de gastheer, heuvelstad =
  alles maximaal (de Wachters niets), ook bij een overval (`raidAuto`, `finishRaid`) en in je eigen gebied (`finishFight`). Tests: `tests/priests.test.js`. Vaandel: zon-teken
  (`glyph` 'sup') en een gouden puntje bij `r.bl` (`siegeview.js`). Uitzicht: `look: 'priest'`, `weapon: 'staff'` (`troops.js`,
  `figmodels.js`, `figures.js`). De oefenslag (`PRACTICE`) heeft 2 priesters per kant.
  **Katapult** (`UNITS.catapult`, belegwerkplaats, `tech: 'catapult'` = vraagt dat onderzoek, `checkTrain`; `artillery: true` zoals
  de stenenwerper, `walls: 2`): onderzoekssoort **Belegering** (`siege`, 2 rijen: `catapult`, `firestones`; de UI loopt per soort
  over de bestaande rijen: `lineTechs`/`rowNames` in `ui.js`, CSS `.techline.short`). Live slag: `isArt(k)` → rol 'siege' (zelfde AI
  als ram/stenenwerper: `breachWall`, torens). **Van ver** (`CATAPULT.range` 10, `keep` 8,4, `wall` 2): `reachOf` geeft tegen muren,
  poorten en torens `range` (op soldaten `FB.ranged + FB.wallRange`), dus verder dan schutters op de muur en de hoogste toren.
  `fightWallFar`: wijkt eerst terug als het dichtste muurstuk binnen `keep` ligt, schiet dan op het gezamenlijke stuk van het regiment
  (`reg.ct`) of kiest het stuk binnen bereik het dichtst bij het doel, anders komt hij dichterbij. `deployAttack` zet katapulten buiten
  bereik op, de escorte (`aiAttack`) wacht net voor hen (`keep - 0.6`). In een replay vluchten katapulten van de verliezer zoals
  voetvolk (`fateTick`), anders vallen ze nooit. Torens: bereik per niveau `TOWER.range[L]` via `towerRange(L, xbow)`.
  Brandende projectielen: schade aan muur/toren × `CATAPULT.fire` en `burnSplash` (vijanden binnen `CATAPULT.splash` van de
  inslag krijgen `splashK` × de schade die de katapult hen zou doen; met `fateCap` in een replay). Automatische slag:
  `wallBreakers(units, ta.siegeWalls)`; wint de aanvaller tegen een muur, dan verliezen katapulten maar `CATAPULT.safe` × de verliezen
  (`survivors(..., safe)`). Tekenen: 3D-figuur soort `c` (`catapult` in `figmodels.js`, arm `CAT_ANG`, `L.fire` =
  brandende kei; `fire` staat in `FIG_KEYS`), `FIG.catapult3d`, `A.catapult` (getekende terugval/kaartje), projectiel
  `A.shot(..., 'firestone')`, inslag met vlammen in `siegeview.js`. Oefenslag: 1 ram + 1 katapult.
  **Open veldslag** (een aanval onderweg tegemoet gaan; `game.js`, migratie `0014` = `marches.fought`): route `/intercept`
  (`march`, `units` van thuis, geen edelman; enkel een aanval op je eigen stad, één onderschepping tegelijk, niet meer binnen
  `INTERCEPT.minMs`) maakt een mars `kind = 'intercept'`, `target_kind = 'march'`, `target_id` = de aanval, `to_x/to_y` = het
  ontmoetingspunt en `arrive_at` = het moment (`interceptPlan` in `battle.js`, gedeeld met de browser; ze lopen recht naar het leger,
  het leger loopt verder). Bij aankomst (`interceptArrive`): iemand online die zelf wil besturen → live slag (`maybeOfferField`, `battles`
  met `target_kind = 'field'`, `march_id` = de aanval, `target_id` = de onderschepping, beide marsen status `battle`), anders
  `fieldClash` (automatisch, `resolveBattle` zonder muren/torens; ook de verwerking van een live slag via `override`). Winnaar
  aanvaller: de mars trekt met de overlevenden verder (zelfde lijn: `depart_at`/`arrive_at` zo gekozen dat hij nu op het
  ontmoetingspunt staat; `notified = 0`, `fought = 1`); anders keert hij om vanaf dat punt (of verdwijnt). De onderschepping keert
  altijd terug (`sendBack`, met de krijgsbuit als ze won). `/march/turnback` = terugroepen/terugkeren (zie hieronder). Rapport `type: 'field'`,
  aan de verdediger enkel wat zijn overlevenden zagen (`fieldIntel`: gewonnen = 'full'; verloren maar iemand kwam terug = 'partial',
  `glimpse`: grootste soorten per 5, minder talrijke '?', < 8% niet gezien, verliezen '?'; niemand terug = 'none': geen leger, geen
  replay en geen toegang tot de replay; `intel` in het rapport, `reportDetailHtml`). In een live open slag kan ook de verdediger zich
  terugtrekken (`giveOrder` retreat aan kant 1 enkel bij `kind: 'field'` → `st.over = 0`, `st.dretreat`; `battleOrderOnce`, knop in
  `battleview.js`): zijn overlevenden keren naar huis, de aanvaller trekt verder.
  Een **verkenning** kan je niet tegemoet gaan (sinds 2/1: de verdediger ziet ze niet, zie Verkennen). Komt een aanval aan terwijl haar onderschepping (die
  eerder ontmoette) nog niet verwerkt is, dan doet `resolveMarch` eerst die ontmoeting.
  **Terugroepen** (`turnBack` in `game.js`, `RECALL_KINDS` in `rules.js`: aanval, verkenning, versterking, tegemoet; geen karavaan of
  schatting): enkel je eigen leger met status `out` dat nog niet aankwam (`arrive_at > now`, ook in de UPDATE: een aangekomen maar nog niet
  verwerkt leger kan niet terug); het keert om waar het staat (`status = 'back'`, `depart_at`/`arrive_at` zo gekozen dat de lijn op de
  kaart doorloopt) en is even lang terug onderweg. Een onderschepping van een teruggeroepen aanval keert vanzelf om (`interceptArrive`).
  Knop 'Terugroepen' (na een open slag 'Terugkeren') in `marchItem`. **Meldingen bij een terugtocht**: `turnBack` zet `marches.recalled` (migratie
  `0034`, moment; `/state` geeft het mee) en geeft de verdediger een rapport `type: 'retreat'` (zonder troepen); blaast de aanvaller in een live slag de
  aftocht (`override.retreat`/`dretreat`), dan staat `data.retreat` (stad, heuvel) of `data.fled` ('att'/'def', open veld) in het rapport. `tell(db, …)` zet het in
  `db.ctx.news`; `handle()` en `cronTick` sturen het na het verzoek met `tellNews` → `notifyRetreat` (push.js: verdediger 'now', clan 'ally', `light: true` = in
  `sw.js` niets tonen als het spel in beeld is, wel de oude aanvalsmelding sluiten). In het spel: `retreatNews` en `handleBattles` (main.js). Vijandige legers: `/state` geeft `units`/`res` enkel voor eigen en
  bevriende marsen (`friendly`); de kaart tekent een vijandelijke aanval als twee soldaten met een vlag, nooit een ram (`drawMarch`).
  replay `kind: 'field'`. Slagveld: `kind: 'field'` in `fieldbattle.js` (`fieldBox`/`fieldRows`: open plek, verdediger achter het midden,
  aanvaller vanaf `FB.fieldGap`), in de browser als 'kamp' zonder tenten (`view: { camp, field }`). Browser: legers aantikken op
  de wereldkaart (`pick` → `{ kind: 'march' }`, `marchPanelHtml`), knop Tegemoet gaan (`canIntercept`, venster `sendHtml` met
  `kind: 'intercept'` en ontmoetingstijd in `sendSummaryHtml`), Terugkeren in `marchItem`; een aanval in een open slag staat
  op de kaart stil op het slagveld (`marchPos`). **Onderzoek**: `TECHS` (4 soorten × 3 rijen, plus Belegering, Geloof (enkel rij 2) en Handel, `techAt`, `techTier`), in de stad `s.tech` en
  `s.research` (`doResearch`/`checkResearch`, klaar in `advance()`); in de automatische slag via `auto` → `techMods` (`battle.js`:
  `attTech`/`defTech`), in de live slag via `st.tk` en `TK()` (`fieldbattle.js`; schildmuur, vuurpijlen, taxusboog, pijlenregen,
  hoefijzers `reg.sp`, lansen, flankrit, krijgsdrill `moLoss`, strijdkreet, kokende pek `pourPitch` → `g.pt`, torenkruisbogen,
  ijzerbeslag). Hoefijzers versnellen ook marsen (`slowestSpeed(units, tech)`).
- **Avondklok** (`CURFEW`, `curfewEnd(t)`, `nextCurfew(t)` in `rules.js`, Belgische tijd via `brusselsOffset`): op zondag- t/m donderdagavond vallen
  **echte spelers elkaar** niet aan van 21.30 u tot 6 u de ochtend erna. Sinds 28/12 enkel waar een echte speler verdedigt (`curfewFor(t, human)`): zijn stad, of de heuvelstad met een
  speler als koning. Roverskampen, de Wachters, een lege heuvelstad, de Koninklijke Karavaan en de stad van een computerspeler kan je altijd aanvallen. `/march` weigert `kind: 'attack'`
  met `checkCurfew`; bots vallen dan geen steden aan (`night` in `military`: `attAt` = 0, dus na 6 u kiest elke bot een nieuw willekeurig moment), roverskampen wel. Wat al onderweg is, komt aan; de
  rest (verkennen, versterken, karavaan, tegemoet, terugroepen) kan altijd. Browser: `curfewHtml` + knoppen uit (`humanDefends`, `hillHuman` in `ui.js`), melding bij begin en einde (`tick` in `main.js`).
  **Tests draaien daarom op een vaste klok** (`tests/clock.js`, geladen door `npm test`: vrijdag 9 u). Eén testbestand:
  `node --import ./tests/clock.js --test tests/x.test.js`, anders falen aanvallen in de tests 's avonds. SQL met de klok van SQLite: vergelijk met `realNow`.
- **Groottes van gebouwen** (`size` in `BUILDINGS`): kazerne, schietbaan, stal, markt, belegwerkplaats, Academie, gildehuis,
  bouwloods en stadscentrum 2x2, monument 4x4. Ze groeiden in nov. 2026 (`SIZE_V`, `GREW` in `rules.js`): `growBuildings`
  (in `ensureTerritory`) geeft een oud gebouw dat niet meer past `b.rp` (opnieuw plaatsen) en de stad `s.szm`. Zo'n gebouw werkt
  gewoon, maar staat niet op de kaart: gebruik `isPlaced(b)` (sim.js) waar het over de kaart gaat (bezette tegels, tekenen,
  slagveld, replay, aankleding); `toPlace(s)` = de lijst. Plaatsen = `/move` (gratis, `doMove` wist `rp`); verbeteren pas daarna.
  Bots plaatsen zelf (`placeNear`). Browser: venster `grewHtml`, knop `#rpPill`, `placeNext` in `main.js`.
  3D: `BIG` in `models3d.js` = het gebouw via `xf` (schaal en verschuiving) op een erf (`barracksYard`, …, `monumentYard`).
  De 2D-tekeningen zijn voor de oude grootte (`artSize` in `art.js`): `bScale` in `town.js` schaalt ze op.
- **Karavanen** (`/march` met `kind: 'trade'`, enkel naar bondgenoten/heer/vazal, max. `MARKET.shipPerLevel` × marktniveau):
  naar eenzelfde **speler** hooguit één per `MARKET.tradeGapMs` (8 uur echte tijd). Bijgehouden in de stad van de verzender:
  `s.tradeAt = { spelerId: vertrektijd }` (`tradeWait`/`noteTrade` in `sim.js`; `noteTrade` ruimt verlopen tijdstippen op), want
  een rij in `marches` verdwijnt bij aankomst. Bots volgen dezelfde regel (stap 3 in `military`); schatting (`tribute`) telt niet.
  Browser: `sendHtml` toont de wachttijd (en geen invulvelden), `tradeNoteHtml` op de wereldkaart, `fillAllyList` in de markt.
- **Havenhuis en vissers** (`harbor` in `BUILDINGS`, `FISH`/`JOBS` in `rules.js`): vanaf tijdperk 2, `shore: true` = enkel op
  vrij land naast water (`shoreTile`: geen bos, niet gereserveerd, tot `FISH.reach` ringen voorbij je bouwgrond; `canPlaceAt`
  gebruikt dat i.p.v. `isBuildable`; `shoreSpots` = alle plekken, `shoreSide` = waar het water ligt = variant van het 3D-model).
  Vissen is een **vijfde taak** van dorpelingen (`s.villagers.fish`; gebruik `JOBS` i.p.v. `RES` waar het over taken gaat):
  plaatsen = `boatsReady(s) * FISH.crew`, opbrengst voedsel in `rates()` (`FISH.rate` per visser, x `fishMult` per niveau).
  Bootjes: `s.boats`, één tegelijk bouwen (`s.boatJob`, `doBoat`/`checkBoat`, route `/boat`, klaar in `advance()` →
  `finishBoat`: vrije dorpelingen gaan aan boord), hooguit `FISH.boats[niveau]` (max. 4). Afbreken = bootjes weg.
  Tekenen (sinds 23/12, alles per volk): elk volksbestand heeft zijn eigen `harbor`, `models3d.js` de gewone. Bouw ze met `shore(s, variant)` (`civkit.js`):
  eigen assen u = naar het water, v = opzij, **v > 0 is altijd de kant die de speler ziet** (het ontwerp wordt gespiegeld), met `pier`, `nets`, `fish`, `crane`,
  `angler`, `boat` (een boot op de helling), `live` (iemand die op het erf leeft). Hou de aanlegplaatsen vrij (u 0,7-1,4, |v| > 0,27: `tests/harbor.test.js`). Niveau 5 = een
  vuurtoren op de kop van de steiger (anker `glow` → `FX.drawBeam`, een bundel die 's nachts draait). Nieuwe haven? Verhoog `TYPE_REV.harbor` in `sprite3d.js`.
  **Boten** = `boats3d.js`: `BOATS[volk][soort]` (soort 0/1/2 = niveau 1, 3, 5), spul `ship` met `v = shipV(volk, soort, toestand, richting 0-7)`; toestand `DOCK` (zeil opgerold,
  niemand aan boord), `SAIL`, `FISH_A`/`FISH_B`. Romp = `shell` (losse plankgangen), zeilen = `sheet`/`square`/`lateen`/`junkSail` (vakjes die bollen), bemanning = `person`.
  `shapes.js` = `hull`/`prism`/`turned` (zonder afhankelijkheden: `propmodels.js` → `boats3d.js` mag nooit `civkit.js` invoeren, anders een kring).
  `fleet.js` = waar ze varen en hoe ze getekend worden: `planFleet` (aanlegplaatsen en vaste rondes; een boot vaart enkel in een van de 8 richtingen, dus altijd met de
  boeg vooruit, en blijft op haar eigen stuk water), `sailAt` (uit de klok), `drawShip` (kielzog, riemen, kurken van het net), `depth` (voor of achter de steiger). Roeiriemen zijn
  getekende lijnen (`SHIP[…].oar`), zo bewegen ze zonder extra beelden. Ook de schepen op de wereldkaart (`drawShips`). `shoreSide` = de kant met het meeste open water.
  `drawShoreSpots` tijdens het plaatsen, `showShore` kijkt naar de dichtste plek. Paneel `harborHtml`, rij 'Vissers' bij de dorpelingen. Geen mist in een
  vierkant van `FISH.sight` (3) tegels rond het havenhuis (`homeSight`, dus ook `exploredNow` en `updateFog`). Bots bouwen
  (nog) geen havenhuis; `doAssign` zonder `fish` laat de vissers staan.
- **Verkennen en spionnenvangers** (2/1, gevraagd; spelregels in `docs/verkennen.md`): op verkenning gaan enkel verkenners, en ze gaan nooit mee met een ander leger (`marchUnits` in `routes.js`). **Niemand aan de andere kant mag er iets van zien**: `/state` laat
  zo'n mars al in de SQL weg (ook op de terugweg en na terugroepen), dus ook geen melding, geen rode balk en geen onderschepping; laat ze nergens anders doorsijpelen. Bij aankomst (`scoutTown`) dobbelen ze één tegen één tegen de **spionnenvangers** thuis
  (`spyDuel` in `battle.js`: hoogste wint, bij gelijk de vanger, tot een kant op is; `spyOdds` = exacte kans voor het verzendvenster; `setDice` = vaste worpen in een test). De stad, de mars en beide rapporten gaan in één batch (`reportRow` in `atomic.js`). De verdediger hoort
  enkel iets als hij vangers had: betrapt = met naam, gelukt = zonder naam. Mislukt = de aanvaller weet niet hoeveel vangers er zijn. Roverskampen en de heuvelstad: lukt altijd.
  **Eén eenheid** `UNITS.catcher` (kazerne 1, tijdperk 2), met per volk een naam en figuur in `CATCHERS`: toon dus `uName(k)`/`unitName(k, civ)` in plaats van `UNITS[k].name`, `catcherWord(civ, n)` in een zin, en geef `unitThumb` het volk mee als het niet je eigen stad is.
  Lijsten: `ARMY_UNITS` = alles wat je traint, `MARCH_UNITS` = wat met een leger mee kan, `FIELD_UNITS` = wat door je eigen gebied kan. **In een slag doen verkenners en vangers niet mee en ze sneuvelen er nooit**: geef een stad als `soldiers(s.units)` aan een slag en zet
  `spies(s.units)` er achteraf weer bij (nieuwe soort slag? ook doen); zo staan ze ook niet in een rapport van de aanvaller. `withoutNobles`/`noblesAfter` doen hetzelfde voor wie nog in een oud leger zat.
  **Foto** (`public/shared/photo.js`, in `reports.data.photo`, ±3 kB): `photoState` kiest wat erop staat (nooit soldaten, voorraad, bronnen of wanneer iets klaar is), `photoTown` maakt er weer een stad van, `public/js/photo.js` tekent ze met `VisitTown` (`lightAt` = altijd daglicht):
  een beeld in het rapport (`fillPhoto`), schermvullend met `openPhoto`. Figuren: `SPY` en `lantern()` in `figmodels.js`, aan de poorten in `computeSoldierSpots`. Nieuw veld nodig om een stad te tekenen? Zet het ook in `photoState`.
  **Uitleg met beelden** (`public/js/spyguide.js`, beelden in `public/media/spy/`): in een venster (`openModal('guide')`), los op `/verkennen` (`guidepage.js`), via het nieuwsartikel (blok `{ guide: 'spy' }`) en de hulp, en één keer vanzelf bij het inloggen (`offerGuide` in
  `main.js`, localStorage `rvs-guide-spy`). Tests: `tests/spy.test.js`, `tests/atomic.test.js`.
- **Edelmannen en vazallen** (`functions/lib/vassal.js`, tabel `vassals`, migratie `0007`): trouw `s.loy` (ontbreekt = 100,
  herstelt in `accrue`, niet als vazal), `LOYALTY`/`VASSAL` in `rules.js`. Adelshof: `BUILDINGS.court.nobles` = [2, 3, 3]
  edelmannen per niveau (`noblesMax`). **Edelmannen blijven achter de linies** (sinds 17/12, `withoutNobles`/`noblesAfter` in
  `rules.js`): ze tellen niet mee in de kracht van `resolveBattle` (ook niet in `faith`) en `createBattle` zet die van de aanvaller
  niet op het slagveld; wint de aanvaller, dan leven ze allemaal (`resolveBattle` zet `attLeft.noble`, live `fieldResult` en
  `finishFriendly` via `noblesAfter`), verliest hij, dan sneuvelen ze allemaal. **Ook een edelman thuis wacht buiten** (sinds 25/12, automatisch en live): hij telt niet mee in de verdediging, staat niet op het slagveld (`createBattle` haalt ze uit `defGroups`) en leeft als zijn kant wint
  (`noblesAfter` per leger in `resolveBattle`, `fieldResult`, `finishRaid`, `finishFriendly`, `duelResult`).
  `attackTown` roept `applyNobles` op met het Adelshofniveau van de aanvaller
  (`participants` → `court`): de eerste edelman op een stad met volle trouw `LOYALTY.first` (−50), elke volgende `nobleHit(court)`
  (−30, −35 op niveau 3), daarna **onrust**: `s.unrest = t + LOYALTY.unrestMs` (12 u echte tijd, elke nieuwe edelman opnieuw; `accrue`
  herstelt pas vanaf `s.unrest`; `publicSummary.unrest` → 'onrust nog …' op de kaart); `nobleBlock` (punten van de verdediger van vóór
  de slag, `defScore`): al vazal, beschermd `s.loyShield`, < 45% van je punten, max. 2 vazallen. Wie de trouw op 0
  brengt, wordt heer (`s.vas` met `until = t + VASSAL.ms` (3 dagen, echte tijd) + rij in `vassals`). `processVassals` (in
  `processDue`, ≤ 2 per verzoek) stuurt schatting (`kind = 'tribute'`, `VASSAL.tribute` = 50% van de productie om de 6 u) en zet
  de vazal vrij op `until` (`freeVassal` 'time'; `next_tribute` valt nooit na `until`; `isVassal`). Eerder vrij: `liberateByAttack`
  na een gewonnen aanval op de heer door de clan van de vazal, of `freeVassal` 'gone' (iemand verlaat het spel). Geen losgeld meer.
  (`until = 0` = geen einde bestaat nog in de code, maar migratie `0018` gaf alle vazallen een einddatum.) Heer en vazal vallen elkaar niet aan
  maar mogen elkaar helpen; een vazal valt ook de clanleden van zijn heer niet aan (`vassalTies` in `/march`, `lordTeam` in
  `military` van de bots, `lordClan` in het stadspaneel). Ranglijst: `vassalShare` (20% van de punten).
- `public/shared/sim.js` — simulatie van één stad + acties (bouwen, trainen, vondsten oogsten, …). Vondsten verschijnen
  deterministisch in `advance()` (zelfde uitkomst in browser en server). `battle.js` — gevechten. `worldgen.js` — kaart uit seed.
  **Automatische slag, soort tegen soort** (`resolveBattle`, sinds 22/12): per soort aanvaller `deel = p / total(u, felt)` = haar kracht / de hele
  verdediging tegen dat soort (`defenseVs`: troepen met `def[type]`, onderzoek en bonussen; daarbij dorpelingen, torens, muur); som van de delen > 1 =
  aanvaller wint. Bonussen `bonus`/`techVs` van de aanvaller delen enkel de verdediging van de soorten voor wie ze gelden. Nooit terug naar gemiddelden over
  het hele leger (speerdrager `antiCav: 0.8` = +80% aanval tegen ruiters, als aanvaller; niet aan elite geven, zie `tests/elite.test.js`): dan maken extra troepen een leger zwakker (`tests/autobattle.test.js` bewaakt dat).
  **Stormram** (`wallsOnly`, `atk: 0`): enkel muren, poorten en torens; telt nergens als strijder (`defenseVs`, `faith`, `hitDamage` = 0), ook niet als verdediger.
  **Angst voor olifanten** (`fear`): enkel troepen (geen belegeringstuig, torens, muur of dorpelingen), aan beide kanten (`fearD`/`fearA`), geloof neemt ze weg. Uitslag: `A` = kracht met
  bonussen, `D` = A / som van de delen, dus A > D blijft 'aanvaller wint'. `attackPower`/`averageDefense` = een leger op zich (verzendvenster; geef altijd het onderzoek mee).
  **Verliezen van de winnaar per soort** (`lossSpread`, sinds 23/12): samen `(D/A)^1,5` van de waarde (`unitValue`), verdeeld volgens `need[k]` = hoeveel soldaten van soort k de
  hele vijand alleen zouden aankunnen (`needA`/`needD`), hooguit `COMBAT.lossSpread` (3) keer meer of minder dan gemiddeld; wie niet vecht (`bleeds`), verliest het gemiddelde.
  **Rammen tegen torens** (`towerCut`): belegeringstuig dat over is na de muur schakelt per ram `COMBAT.ramTower` torenniveau uit, hooguit `towerMaxCut` (50%); in het rapport
  `towerCut`. Enkel tijdens de slag: torens verliezen automatisch geen niveau.
  **De stad op het moment van de slag** (`game.js`): de bewaarde stad van een aanvaller loopt achter zolang hij niets doet. Gebruik `settleWar(state, t)` (sim.js: bouwwerken en
  onderzoek die klaar zijn, licht) voor je smidse, onderzoek, tijdperk of Adelshof leest (`participants(db, m, t)`). `resolveMarch` verwerkt vóór een aankomst bij een stad eerst wie er
  eerder aankwam, ook het eigen leger dat naar huis keerde (`status = 'back'`). Tests: `tests/marches.test.js`.
- `public/shared/territory.js` — het eigen gebied rond een stad (bomen, meren, bronnen, wilde dieren, barbarenkamp), puur uit
  de seed (= stad-id) en dus nooit opgeslagen. In `towns.state.terr` staat enkel wat veranderde: verkende tegels (bitset `ex`),
  gekapte tegels (`cl`), voorraad van bronnen (`dep`), kamp en logboek. **Lege bronnen met `regrow`** (`WILD.deposits`: hout en voedsel) groeien terug: `sprout` zet
  `terr.back[id]` = `{ k, from, at }` (null = goud of steen, blijft leeg), op `at` maakt `advance()` ze weer vol (`regrown`); `depGrowth(s, d, now)` = hoe ver (browser: `drawRegrowth`). Groepen in het veld (`state.field`) bewegen in echte tijd:
  hun positie volgt uit begin/eind en tijd (`groupPos`), aankomsten verwerkt `advance()`. Roep altijd `ensureTerritory()`
  aan vóór `advance()` op de server. Een deel van een groep apart sturen gaat met `doFieldSplit` (ook midden in een gevecht).
  **Hooguit `FIELD.maxGroups` (8) groepen**: vraagt een bevel dan nog een nieuwe groep (soldaten thuis, een afgesplitst deel), dan plant `fieldRoom` welke groepen
  die naast elkaar staan (`joinReach`, geen muur of gevecht ertussen) samen verder gaan, enkel zoveel als nodig; `doFieldJoin` = bevel `join` (`id`, `from`) vóór de
  andere in dezelfde lijst (`issue` in `town.js`, `roomFor` in `main.js`). Kan een deel toch niet mee, dan zegt `fieldOrders` dat hooguit één keer per minuut.
  Wat je altijd ziet (geen mist): `homeSight(s)` = bouwgrond (vierkant, loten, gekapt), muren en binnenkant + `FIELD.homeSight`
  tegels; `exploredNow` (server en browser) en `updateFog` in `town.js` gebruiken die.
  Bevelen (`/field`) komen als lijst `ops` met het tijdstip van de tik (`at`); de server rekent de stad tot exact dat tijdstip
  verder (niet tot 'nu') en voert ze daar uit, net als de browser. Zo verspringt er niets. Een heel leger = één verzoek, met
  een gezamenlijk tempo (`pace`) zodat iedereen samen aankomt.
  Selecteren in de stad (`town.js`): 1 klik = 1 troep (`unit`), dubbelklik = alle van die soort (`kind`), ingedrukt houden
  = het hele leger (`army`, via `Camera.onLongPress` in `iso.js`).
  Gebouwen kiezen gaat op de pixels van het getekende beeld (`buildingsAt` → `hitsBuilding`; slagschaduw telt niet), het
  voorste eerst. Staat het gekozen (of net gekozen: `lastPick`, 8 s) gebouw op de getikte plek, dan kiest een nieuwe tik het
  gebouw erachter. Het paneel toont dan 'Ook op deze plek' (`pickStack` → `alsoHereHtml`, actie `pickBuilding`; nodig op een
  gsm, waar het paneel de kaart bedekt). Een gekozen gebouw achter een ander gebouw tekent `drawSelXray` doorschijnend bovenop.
- Muren en poorten: `s.walls` en `s.gates` (tegelnummers). `wallSet()` = muren + poorten (een dichte poort sluit de stad).
  `insideSet()` = de binnenkant van een volledig ommuurde stad. Een poort is **2 tegels breed** (twee aangrenzende tegels in
  `s.gates`; `gateList()` groepeert ze, `gateSpan()` kiest bij een tik de 2 tegels) en staat in een recht stuk muur.
  Oude poorten van 1 tegel worden in `ensureTerritory()` gratis verbreed; afbreken gaat altijd per hele poort.
  **Eén ring** (`WALLS` in `rules.js`): `wallCount(s)` (muren + poorttegels) ≤ `wallCap(s)` = de tegels van de bouwgrond (vierkant van
  het tijdperk + gekochte loten, geen gekapt bos) die (ook schuin) aan 'buiten' grenzen = één ring langs de rand met hoeken; zonder
  loten `WALLS.base` (44/52/60/68/68). `innerWall(set)`: elk muurstuk moet (ook schuin) aan de buitenkant grenzen (flood vanaf de rand
  van het gebied, `outsideOf`), anders `LAYER_MSG`. Gecontroleerd in `checkPlaceWalls`, `checkPlaceGate` (poort in een gat telt mee)
  en `planWallMove`. Oude steden: `trimWalls` (in `ensureTerritory` zolang `s.wv` < `WALLS.v`): buitenste laag (`touchesOut`), te lang →
  verdund (enkel wat aan de binnenkant grenst), nog te lang → volgende laag; een open stad houdt haar grootste stukken
  (`biggestParts`). Poorten blijven als ze volledig in de ring liggen; kosten terug via `addResources`; melding `s.wcut`
  (`wallCutHtml`, venster `wallcut` in `main.js`, één keer per stad en toestel, localStorage `rvs-wcut-<stad>`). Browser: teller
  `n/max` op het kaartje Muur, in de muurmodus en het muurpaneel; `gainsHtml` bij het stadscentrum toont 'Muurstukken (hooguit)'.
  **Muurstukken in aanbouw** (sinds 27/12, `s.wq` = `{ at, l: [{ t: [tegels], ms, l: [betaald niveau per tegel], g: 1 = poort }] }`): plaatsen kost tijd (`WALL_TILE.time`,
  `wallTileTime`), een voor een, zonder bouwer; klaar in `advance()` (`finishWallPiece`). `s.walls`/`s.gates` = enkel wat er echt staat (slag, routes, `effectiveWall`).
  **Gaat het over plaats** (limiet, waar je nog kan bouwen, één ring, poorten): gebruik `plannedWalls(s)` (alsof alles klaar is), nooit rechtstreeks `s.walls`; `wallCount` telt ze al mee.
  `doPlaceWalls`/`doPlaceGate`/`doRemoveWalls`/`doFixBreach` krijgen `(…, now, speed)`; annuleren = `doRemoveWalls` (alles terug). Een poort in een muur die er staat is meteen klaar.
  In een test: na het plaatsen tot het einde van `wallWork(s)` verder rekenen. Tekenen: `wallSites`/`drawWallSite` (`town.js`), spul `wallsite` (v = steen x 64 + stadium x 16 + buren).
  **Puin** (`s.rub` = `{ t, w: [muurtegels], g: [[poorttegels]] }`, gezet door `wreckWalls`, weg na `WALL_HP.rubble` speluren): `breachLeft`/`breachCost`/`doFixBreach` (route `/wall/breach`),
  getekend met `rubble.js` (ook op het slagveld). `wallMoveBlock(s)` = waarom verplaatsen nu niet kan (in aanbouw, beschadigd of puin): anders schuif je gratis en meteen een stuk in de bres.
  **Staat van de muur** (`s.wallHp` = 'levens' in %, `WALL_HP` in `rules.js`): enkel de verliezer verliest; automatisch `b.wallHit`
  (`COMBAT.wallWear` + `ramWear` per overlevende ram) en `b.breaches`, live `fieldResult` (`battleOutcome` → `wallsDown`/`wallWorth`).
  `attackTown` → `damageWall(s, pct)` (op 0% een niveau lager, hooguit `maxWallDamage`) + `wreckWalls(s, b.wallsDown || breachTiles(s, dir, n))`
  (stukken in puin = de stad is open tot de speler ze opnieuw plaatst). `wallLevelNow`/`effectiveWall` tellen de staat mee, live
  minder levens per muurstuk (`townWalls`). Herstel: vanzelf in `accrue`, of sneller voor grondstoffen met `/wall/repair` (`doRepairWall`):
  `s.wallFix` = % dat betaald is en nog moet gebeuren, even snel als dat niveau bouwen (`buildTime`), geleidelijk (`wallWholeIn` = ms tot ze heel is). Verbeteren = weer heel, maar schade tijdens een
  verbetering schuift haar einde op (`job.add` in `damageWall`). Bouwtijd per niveau: `BUILDINGS.wall.times` (gebruikt door `levelTime` in plaats van × 1,6).
  **Zonder belegeringstuig**: automatisch `wallLeft` (1 ram = 1 niveau, voetvolk via `footBreakers` hooguit een halve ram) en
  `wallPenalty` (`COMBAT.wallAtk`); live `FB.wallMelee` en `crowdCap` (hooguit `FB.wallCrowd` levens/s per muurstuk, rammen niet).
  `tryMove`/`shove` ronden af (`R3`) vóór ze de tegel kiezen, anders glipt een soldaat door de muur. Tests: `tests/wallimpact.test.js`.
  **Een bres is een echte opening** (live, sinds 23/12): valt een hoek, dan stort het muurstuk ernaast mee in (`cornerPartner` in `breakWall`: een hoek
  raakt binnen en buiten enkel schuin, en schuin tussen twee muurstukken door kan niemand); een gesloopte toren is puin waar je over loopt (`nav` leest dode
  torens, `st.tr` = aantal; `st.grid` verandert nooit). `breachOpens(st, nv, k)` = kan je na dit stuk tot op het plein? De computer (`breachWall`) kiest liefst zo'n
  stuk; wijst de speler er een aan met een toren, gebouw of water erbij, dan zegt een hint dat (`breachBlock`, `BLOCKED` in `battleview.js`). Tests: `tests/siege.test.js`.
  **Uitzicht van de muur** (sinds 22/12, `walls3d.js` + `wallring.js`): één beeld per tegel. `wallPieces(walls, gates)` geeft per muurtegel een stuk
  `{ m: buren [+x, +y, -x, -y] (0/1/2 = poort), o: buitenkant (weg van het centrum), t: 0/1 muurtoren/2 hoektoren, v: afwisseling }`;
  `S3.getWallTile(q, level, need, civ, front)` → `wallTileScene`. **Naadloos** = de scène loopt voorbij de tegel door en `keepTile` (render-optie `keep`)
  toont enkel de eigen tegel; materialen met `per: 1` herhalen zich per tegel (dus `bw = 1/n` met een geheel getal n) en alles wat zich herhaalt gaat via
  `R.rep(n, …)`. Test in `tests/walls3d.test.js` (kleuren aan de naad gelijk, elk volk × niveau). `STYLE[volk] = { wall(R, L, v), tower(T, L), post(T, L) }` in
  eigen assen: a langs de muur, v > 0 = buiten, weergang op `wallH(L)` (niveau 1-2: richel op `LEDGE`). Friezen: materiaal `frieze` met tekeningen in `FRIEZE`
  (`render3d.js`). Vikingen: `vikingStyle` in `vikings3d.js`. In een slag tekent `drawParapet` (`siegeview.js`) de borstwering opnieuw over de benen
  van wie op de muur staat (`front` = `keepFront`), en wie bij een muurtoren staat, staat ernaast (`drawPos`). Een nieuw muurbeeld? Geef het een andere
  sleutel (`wt|`, `gt|`) in plaats van `VERSION` te verhogen: anders maakt elk toestel álle beelden opnieuw.
  **Poort**: een 3D-poortgebouw (`gateScene` in `models3d.js`, `S3.getGate(level, ax, st)`), per volk in `civwalls.js` (`CIV_GATES`, bogen met `arch`),
  per muurniveau beter (zonder volk: 1 houten torens + loopbrug, 2 stenen voet + dakjes + fakkels, 3 stenen torens + gemetselde boog + valhek,
  4 borstwering + vaandels + wapenschild, 5 spitsen + goud), een beeld per stand van de deuren (`GATE_STATES`; `drawGate` kiest de stand uit
  `gateOpenness`, valt terug op de dichtstbijzijnde klare stand en anders op de oude getekende poort). Vlag in teamkleur via
  het anker `flag`; 's nachts gloed bij de fakkels (`drawNightLights`).
  Een stad helemaal dichtmaken zonder poort mag niet; oude dichte steden krijgen in `ensureTerritory()` een poort.
  **Kosten** (sinds 22/12, `WALL_TILE.cost[L]` = prijs per muurstuk op niveau L): plaatsen én verbeteren gebruiken dezelfde tabel. Verbeteren kost
  `levelCost('wall', to)` + `cost[to]` × `wallCount(s)` (`wallUpCost`; vraag altijd `upgradeCost(s, b, to)` in plaats van `levelCost` voor een
  verbetering), plaatsen `wallTileCost(s)` (tijdens een verbetering al de nieuwe prijs, anders krijg je ze gratis mee), een poort `gateCost(s, add)`.
  Een niveau dat in een slag verloren ging (`s.wallTop`) kost × `WALL_HP.rebuild`. Dezelfde prijs = geen voordeel aan afbreken en terugplaatsen
  (`tests/walls.test.js`). Bots plaatsen stuk voor stuk (hooguit de helft van hun voorraad).
  Routes: `routeTo(s, from, to)` (A* over de tegels: water en muren blokkeren, poorten zijn doorgang; daarna enkel de bochten
  als tussenstops in `g.via`, `fieldArrive` loopt verder). Gebruikt door groepen (`travel`) én de dorpelingen in de stad.
  Gebouwen afbreken: `doDemolish` (deel van de kosten terug, zie `DEMOLISH` in `rules.js`).
  **Troepen en dorpelingen ontslaan** (plaats in de bevolking vrij, bv. voor een ram): `checkDismiss`/`doDismiss`/`dismissRefund`
  in `sim.js` (`units` = soldaten thuis in `s.units`; `vill` = dorpelingen per taak, `VILL_JOBS` = 'idle' + `JOBS`; je houdt er
  altijd `DISMISS.minVillagers` over; `DISMISS.refund` van de kosten terug), route `/dismiss` (`units`, `villagers`; geweigerd
  zolang er een slag in je stad loopt of wacht op een keuze). Browser: venster `dismissHtml` (`openModal('dismiss', { need, first })`;
  `need` = wat je wilde trainen: rekent uit of er genoeg plaats vrijkomt; toont ook hoeveel je dorp per uur minder opbrengt;
  `need: 'noble'` vanuit het Adelshof),
  knoppen bij Leger thuis, bij Dorpelingen (`villDismissable`), bij een eenheid die niet past (`popFull` in `trainHtml`) en een
  kaartje Ontslaan in het tabblad Mijn leger.
  Gebouwen verplaatsen (gratis): `checkMove`/`doMove` (`canPlaceAt(..., ignoreId)`; stadscentrum en muren niet), route `/move`.
  In de stad: knop **Verplaatsen** bovenaan in het gebouwpaneel (`startMove(b)`; níet met lang indrukken, dat kiest het leger).
  Tikken/klikken zet het doorschijnende gebouw op die plek (`updateMove`), het gebouw zelf verslepen met een vinger kan ook
  (`cam.onGrab` → `grabMove`, daarna `cam.onHoldDrag` → `holdDrag`; de kaart schuift mee aan de rand). Met een muis zet een klik
  het meteen neer; op een aanraakscherm bevestig je met 'Zet hier' in de balk (`renderMoveHint`, `dropMove` → `onMove`).
  `main.js` (`moveBuilding`) voert de verplaatsing meteen uit en zet ze terug als de server weigert.
  **Gebouwen draaien** (4 richtingen): `b.r` = kwartslagen met de klok mee (0-3, 0 wordt niet bewaard; de voet blijft
  dezelfde, enkel het uitzicht en de deur draaien). `canRotate(type)` (niet de muur en niet het havenhuis: dat kijkt naar het
  water), `rotOf(b)`, `checkRotate`/`doRotate` (route `/rotate` {id, r}, gratis, ook het stadscentrum en een gebouw in aanbouw);
  `/build` en `/move` nemen een optionele `r` mee (`doBuild(..., r)`, `doMove(..., r)`: op dezelfde plek enkel draaien mag).
  3D: `build(type, level, civ, variant, rot)` → `rotateScene` (`render3d.js`: exact, alle vormen staan langs de assen; ook het
  materiaal `target`), `S3.get(..., need, rot)` = een eigen beeld per richting (sleutel `…|r`). De getekende terugval wordt bij een
  oneven `r` gespiegeld (`flip`). Deur: `doorOf(b, size)` in `towndress.js` (paadjes, erf) en `tcDoor()` in `town.js` (dorpelingen);
  `tcDoor()` in `sim.js` (startpunt van groepen) draait niet mee. Browser: knop **Draaien** in het gebouwpaneel (`rotateBuilding`
  in `main.js`, meteen en terug als de server weigert), en tijdens plaatsen/verplaatsen knop Draaien in de balk of toets **R**
  (`town.rotateGhost()`; `town.placeRot` bij nieuw, `moveB.r` bij verplaatsen; het spookbeeld is het echte 3D-gebouw in die richting
  met een pijltje aan de deur). Tijdens plaatsen is de stadsnaam (`.view-title`) verborgen. Tests: `tests/rotate.test.js`.
  Muren en poorten verplaatsen gaat op dezelfde manier: in het muurpaneel (tik op een muurstuk) 'Dit muurstuk', 'Rechte muur'
  (`wallRun`: het rechte stuk door die tegel, met de poorten erin) of 'Poort verplaatsen'. Regels in `planWallMove`/`doMoveWalls`
  (route `/walls/move`, tegels + verschuiving dx, dy): enkel op vrije bouwgrond, poorten in hun geheel en daarna nog in een
  recht stuk muur (`gateFits`); een poort alleen verplaatsen maakt van de oude opening muur; nooit dicht zonder poort.
  In de stad: `startWallMove` (zelfde `moveB`, met `kind: 'walls'`), `drawWallGhost`, `main.js` `moveWalls`.
- **Barbarenkamp en overvallen** (`WILD.camp`/`WILD.raid` in `rules.js`, `sim.js`): het kamp groeit per speldag sinds het
  (her)opbouwen (`camp.since`, `camp.day` = speldag in ms, `campGrowth` tot `growMax`; `campSize`/`raidSize` × de groei;
  verwoesten = buit × groei en opnieuw klein). `scheduleRaid` zoekt na `quietHours` om de `checkHours` met `wildRand`
  (deterministisch) een controle waar de kans `raidChance` (groeit mee) raak is → `camp.next`. Daar begint de overval
  (`raidStart`: `camp.raid = { start, at, n }`, `at` = +15 min echte tijd, logboek 'raid-warn'); op `raid.at` vechten ze
  automatisch (`raidAuto` → `applyRaid`), tenzij de speler zelf verdedigt: `/raid/defend` → `startRaid` (game.js) maakt een
  slag (`battles.target_kind = 'raid'`, `att_player = 0`, status 'choose' tot de eerste peiling ze opbouwt: `buildRaid`; barbaren via
  `aiAttack`) en zet `raid.battle`/`bt`/`init` (`init` = de soldaten thuis bij de keuze: die vechten);
  `finishRaid` verwerkt de uitslag met `applyRaid` (vangnet: na `WILD.raid.liveMs` toch automatisch). Melding:
  `towns.raid_at` (migratie `0010`, `raidNotice` in `saveTown`); `notifyRaids` (push.js) rekent de stad door, meldt het begin
  (soort 'attack', `raid.told`) en zet de volgende `raid_at`; hooguit één stad per beurt en enkel als er die beurt niets
  anders verstuurd werd; spelers die een week weg zijn niet. Browser: `raidIncoming`/`offerRaid`/`defendRaid` in `main.js`,
  `raidAskHtml` in `ui.js` (in `#battleAsk` met `data-id="raid"`), rode balk (actie `raidAsk`), `raidParty` in `town.js`
  (verzamelen bij het kamp, de laatste 90 s optrekken), uitslag in `battleview.js` (`kind === 'raid'`, geen rapport).
- **Gevechten in het eigen gebied** (`public/shared/skirmish.js`, regels `SKIRMISH` in `rules.js`; sinds 30/12 met echte plaatsen, gevraagd: "zorg dat je gevechten kan 'juken'"): elke
  soldaat, elk dier en elke barbaar loopt, mikt (`wu`) en herlaadt (`cd`) apart, op vaste tikken van de klok (100 ms, boven `big` man 200 ms), dus browser en server rekenen hetzelfde uit, ook in stukjes
  (geen `Math.hypot`, sinus of cosinus zonder afronden; wat het verloop bepaalt, staat in de toestand; `tests/skirmish.test.js` vergelijkt 60 gevechten met willekeurige bevelen). `advance()` laat de tikken lopen met
  `runFights(s, tot)`; gebeurt er iets dat de rest aangaat (winnaar, groep weg, vijand wakker), dan stopt hij daar en doet `settleFights` de rest. Een gevecht staat in `state.terr.fights` (velden: kop van `skirmish.js`), ook als er
  even niemand vecht: de vijand houdt zijn wonden tot `SKIRMISH.healMs` (5 min) na de laatste treffer (`foeWounds`, `mendFoes`; gevraagd), en wie sneuvelde, is meteen weg (`camp.loss`).
  Een bevel tijdens een gevecht (`doFieldOrder` → `fightMove`, `g.mv`) laat de groep **in** het gevecht: ze is er pas uit als niemand haar nog achternazit (`leaves`). `doFieldSplit(…, who)` = net die ene soldaat.
  Schutters (`SKIRMISH.range`) kunnen een klap ontwijken door weg te stappen, wie van dichtbij vecht nooit (gevraagd). Pas `speed`, `aim`, `foeSwing` of `slack` niet aan zonder te meten: 1 boogschutter verliest stilstaand van een dier en wint als hij goed gestuurd wordt.
  **Rekentijd**: een peiling (`/state`) rekent geen gevecht uit: is `fieldHot(state)`, dan geeft ze de stad zoals ze bewaard is en rekent de browser zelf verder. De server doet het enkel bij `/field`, hooguit `SKIRMISH.work` per
  verzoek (`fieldReach`; meer = `{ behind, done }`, het spel stuurt de rest meteen opnieuw). Tijdens een gevecht stuurt het spel daarom een seintje (`{ action: 'sync' }`, `fightSync` in `main.js`, om de `syncEvery` ms).
  Moet een ander verzoek toch veel bijrekenen (het spel ging dicht), dan beslist `quickFight` (formule). Bevelen gaan per bundel naar de server (`FIELD_GAP` 2,5 s, `pumpField`); `post()` stuurt eerst wat klaarstaat.
  In de tikken nooit `delete` op een mannetje (maakt objecten traag, daarom `wide`/`slim`). Tekenen: `fieldview.js` (`FieldView`: vloeiend tussen de tikken, pijlen, ring die volloopt tijdens het herladen, bereik, 'Mis!');
  `liveField` rekent de stad elk beeld bij zolang er iets gebeurt. Het gedode dier ligt waar het viel (`preyAt`), niet op zijn oude plek.
- Veldslagen op de wereldkaart = **belegeringen in de echte stad** van de verdediger: komt een aanval aan terwijl aanvaller of
  verdediger online is, dan maakt `resolveMarch()` een rij in de tabel `battles` (status `choose`, het leger krijgt status `battle`).
  Beide kanten kozen vooraf `manual` of `auto` (zie Zelf besturen; tijdens de slag wisselen: `/battle/mode`). Bestuurt niemand zelf: automatisch via `resolveBattle` (`battle.js`). Anders een live
  slag uit `public/shared/fieldbattle.js`: het slagveld is een raster rond de stad (gebouwen, bos = trager, water, muren, poorten,
  torens; `grid`, `ins` = binnen de muren), met A*-routes (`findPath`), een opstelling (`phase: 'deploy'`, zone per kant via
  `inZone`, knop Start = `{ready}`), daarna de slag (vaste tikken van 100 ms, deterministisch, geen Math.random/hypot).
  De aanvaller komt uit de richting van zijn stad (`dir`); de verdediger kan door zijn poorten en zijn voetvolk/schutters op de muur
  (`p1 === 3`). Schutters op de muur schieten even ver als op de grond, met schade × `FB.wallShot`; er is plaats voor `FB.wallCap`
  soldaten per muurtegel (`wallRoom`, `wallSpot`, `putOnWall`: wie niet past, gaat als eigen regiment achter de muur).
  Wie zelf bestuurt, blijft niet stilstaan onder vuur (`underFire`: schutter aanvallen, bres slaan of buiten bereik wijken).
  Formatie Schilddak (`roof`) voor wie te voet een schild draagt (`UNITS[k].shield`); de figuur houdt dan zijn eigen schild boven
  het hoofd (optie `roof` van de figuur, zie 3D-look), er komt geen tweede schild bij. Elke ram/katapult is een eigen regiment. Man tegen man enkel op dezelfde hoogte: voetvolk op de muur slaat niemand beneden (`offLevel`), enkel schutters. Muurtegels zijn ook voor de aanvaller `p0 === 3`, maar je klimt enkel van binnenuit op de muur: de aanvaller dus pas
  na een bres, en enkel wie `climbs()` (te voet; geen ruiters, olifanten, `mount`, belegeringstuig). De browser tekent wie op de muur
  staat op de weergang achter de kantelen (`drawPos`/`drawParapet` in `siegeview.js`). Wie niet zelf bestuurt, wordt door `aiDefend`/`aiAttack` geleid (schutters op de muur aan de kant van de aanval,
  voetvolk achter de bedreigde poort; rammen op de poort; wie bij de aanvaller op de bres wacht, staat zo dicht mogelijk maar buiten
  bereik van schutters en torens (`standoff`), valt een uitval bij het belegeringstuig aan (`sallyReg`); na een bres rijdt het
  belegeringstuig pas naar het plein als er geen verdedigers meer staan). Winnen: alle verdedigers weg of op de vlucht (torens tellen
  niet; zonder leger bij de start, `st.d0 === 0`, tot op het plein), of het plein (`plaza`) `FB.capMs` houden.
  **Regimenten zoals Rome: Total War** (`st.regs`, soldaat → `u.sq` = regiment-id, `regOf`): per soort hooguit `FB.squad` figuren.
  Een regiment heeft een formatie (`FORMS`: linie, blok, wig, los, kring; `slotOffsets` enkel met + en ×, geen goniometrie), een richting
  (`fx, fy`) en een vaandel (`x, y`) dat één route volgt (`regMove`, `advanceAnchor`, wacht op wie achterop raakt); elke soldaat loopt
  naar zijn plaats rond het vaandel (`oa, ob`) en staat daarna op zijn thuisplek (`hx, hy`, altijd aan dezelfde kant van de muur: `sideAt`).
  Toestanden: `hold`, `move`, `attack`/`charge` (`eng` = in gevecht), `wall`, `rout`. Groepen stellen zich op in slagorde (`groupPlan`),
  een getrokken lijn geeft richting en breedte (`fx, fy, w` → `fitWidth`). Schade: formatie, flank/rug en stormloop (`u.mv`) in `damage()`.
  Moed (`r.mo`): verliezen en flankaanvallen kosten moed, onder `FB.rout` vlucht het regiment naar `rallyPoint` en hergroepeert het na rust.
  **Thuisvoordeel** (sinds 28/12, `st.hm` = elke live slag met `kind: 'town'`, ook heuvelstad, overval, vriendschappelijk en oefenslag; niet in een replay: `home: false`): de verdediger doet
  `FB.home` (1,2) x zoveel schade en krijgt er zoveel keer minder (soldaten onder elkaar, niet op muren en torens), en vlucht pas onder `FB.homeRout`. **Felheid** (`gritTick`, `st.gr`, beide kanten):
  schade / wortel van wat er nog leeft, hooguit x `FB.grit`: zonder dat won de grootste groep te goedkoop. Doel (gevraagd): zelf besturen geeft een klein voordeel en wie goed stuurt haalt er meer uit, maar een veel te klein
  leger wint geen stad. Pas deze cijfers niet aan zonder te meten (context.md §7 punt 194). Tests: `tests/homebattle.test.js`.
  **Achtervolgen** (30/12, `keepUp` in `fightUnit`): loopt het doelwit (`u.gs` = tik van zijn laatste eigen stap, gezet in `walk`), dan loopt wie van dichtbij vecht even snel mee in plaats van te stoppen en weer in te halen (ruiters haperden zo).
  In beeld staat wie zelf geen stap zet (`still` in `Mover.step`), ook als hij opzij geduwd wordt. Tests: `tests/chase.test.js`.
  Bevelen gelden voor het hele regiment van de meegestuurde soldaten; vluchtende regimenten luisteren niet. Een bevel van de speler
  (lopen, vijand, muur) zet `r.po`: tot het klaar is, slaan ze onderweg niemand anders (geen tak C in `actUnit`, `pickFoe`/`shoot`
  enkel het doelwit, niet vastgepind); `resetReg` wist het. De computer gebruikt geen `giveOrder` en dus geen `po`.
  Bevelen gaan via `/battle/order` met de tik `at` in een wachtrij (`queueOrder`, `st.q`); de server rekent `FB.delay` achter op de
  klok zodat ze op dezelfde tik uitgevoerd worden als in de browser. De browser (`battleview.js` + `siegeview.js`, een `TownView`
  met `battleMode`) peilt `/battle?id=&have=t0` elke `FB.pollMs` (0,4 s; met `have` laat de server de vaste delen `grid`/`ins`/`meta`
  weg), rekent zelf verder en laat verschillen bijglijden (max. 2,5 tegels/s). Kiezen gebeurt per regiment (kaartje, vaandel of soldaat),
  rechts slepen (of de knop Lijn op een gsm) trekt een lijn (`cam.onRightDrag` / `cam.lineMode` in `iso.js`; een tweede vinger
  = knijpen). Zoomen: knoppen `.bt-zoom` (in, uit, `fitAll` = hele slagveld, `focus` = je troepen; toetsen + - 0 C), `fitLimits`
  (min. zoom volgt slagveld en scherm), `pageZoomLock` (de pagina zelf zoomt niet mee tijdens een slag). Verhoog `FB.v` als de
  toestand van een slag verandert: lopende slagen van een oudere versie worden dan automatisch afgerond.
  Een bevel gaat `FB.lead` tikken na de tik in, zodat de tegenstander het meestal al kent. Kiezen zoals in de stad: 1 tik op een
  soldaat = enkel die troep, 2 tikken = die soort, ingedrukt = heel leger, kaartje/vaandel = heel regiment, knop Klaar = keuze weg.
  De keuze is een set soldaten (`selU`); krijgt een deel van een regiment een bevel, dan splitst `giveOrder` het af (`splitRegs`).
  Met troepen gekozen is een tik naast een eigen soldaat een bevel (muis: ook rechts klikken). De server rekent per verzoek
  hooguit `FB.maxTicksPerCall` (10) tikken: een achterstand haalt hij in stukjes in. **Rekentijd van een peiling** (30/12, `tests/battlecpu.test.js`): `serverTicks` = hoeveel tikken dit verzoek mag (een pas gestarte
  server 2, 3, 4, daarna `WARMUP.steady`), `warmUp` = tijdens de opstelling een kopie voorspelen zodat de code al vertaald is, `navBase` = raster en samenhang bewaard over verzoeken heen (nooit in `nv.p0`/`p1` schrijven),
  `roll` = wie leeft er, per tik maar opnieuw als er iemand viel (verander `u.sq` of een lijst uit `M` dus niet zelf). In `pickEnemy` eerst de afstand, dan de rest. Een beslissing (`st.over`) wordt eerst enkel bewaard; de
  volgende peiling rekent de uitslag uit (`tickBattle`; de browser vraagt die meteen, vangnet `OVER_GRACE`). Verander je iets aan de motor voor de snelheid: vergelijk elke stand letterlijk met de oude code.
  **CPU-limiet (±10 ms/verzoek, gratis plan)**:
  het slagveld opbouwen (`createBattle`, in een koude worker 15-35 ms) gaat **in stappen** (30/12, gevraagd): `gatherBattle` verzamelt legers en stad → `prepBattle` (elke soort slag eindigt daarmee: geef `o` voor
  `createBattle` en `meta`; de slag blijft 'choose' met `state = { prep: { p, meta, by } }`), daarna doet elke peiling enkele stappen (`buildOn`: `buildStep` tot `BUILD.load`) tot ze 'live' is; pas dan begint de opstelling.
  Een stap leest enkel wat in `p` staat (JSON). De browser vraagt snel door (`PREP_GAP`) en toont `prep` in %. In de tests staat `BUILD.load` op Infinity (`tests/clock.js`: één peiling = klaar). Dat gebeurt enkel in de peiling van de slag zelf
  (`/battle` → `tickBattle`, een GET die de browser vanzelf opnieuw probeert) of, als niemand de slag opent, `START_GRACE` (20 s)
  later in de cron-worker. Nooit in `/battle/mode` (zet bij een zelf bestuurde slag enkel `choose_until` = nu), nooit bij het
  verwerken van een leger (vooraf 'zelf besturen': `choose_until` = nu) en nooit in het verzoek van een andere speler
  (`processBattles(…, me)`: een gewoon verzoek doet enkel de eigen slagen, zonder live slagveld), ook niet in de knop van een
  oefenslag, overval of vriendschappelijke slag: die maken de slag met status 'choose' en `choose_until` = nu, `startBattle` bouwt ze
  later met `buildPractice`/`buildRaid`/`buildFriendly` (`PREP_KINDS` in `battleview.js`: 'Het slagveld wordt klaargemaakt…').
  `publicBattle` geeft bij 'choose' geen `state` (een aanvaarde vriendschappelijke slag bewaart daar `{ acc }` = wie aanvaardde).
  De browser opent een zelf bestuurde slag waarvan de keuzetijd om is (`readyBattles` in `main.js`). Een slag waar niemand meer naar kijkt (`FB.staleMs`)
  rondt `processBattles()` automatisch af.
  Het einde (`finishBattle`) gebruikt de gewone `attackTown`/`attackCamp` met een `override` (zelfde buit, rapporten en punten).
  `override.build(groups, ctx)`: `ctx` = de verdediging zoals in de automatische slag (muur, torens, dorpelingen, smidse, onderzoek).
  Een verlaten slag rekent de rest met `resolveBattle({ ...restCtx(ctx, state), ... })` (bres = muur open, 30%; enkel de torens die
  nog staan); een verlaten overval met `restCtx(raidDefense(s), state)` (`raidDefense` = wat `raidAuto` ook gebruikt).
  **Oefenslag** (`/battle/practice`, `startPractice`, `target_kind = 'practice'`): meteen 30 tegen 30 tegen de computer, in een
  ommuurd oefendorp of in je eigen stad; `finishBattle` toont enkel de uitslag (geen verliezen, buit of rapport).
  **Vriendschappelijke slag** (`functions/lib/friendly.js`, `target_kind = 'friendly'`, `FRIENDLY` in `rules.js`): een clanlid
  uitdagen met de legers van nu (`/friendly/challenge` {to, role}), in de echte stad van de verdediger. Eerst `status = 'invite'`
  (`choose_until` = antwoordtermijn; de uitdager heeft al een modus, het uitgedaagde clanlid nog `NULL`), `/friendly/answer`
  (aanvaarden met `mode` manual/auto, weigeren, intrekken) zet de slag op 'choose' (`state.acc`); de eerste peiling bouwt ze
  (`buildFriendly`: legers van dat moment, `meta.auto`). De uitdager bestuurt altijd zelf; zit hij nog niet in
  de slag, dan wacht ze op hem: `state.wait` = [aanvaller, verdediger] nog niet aanwezig, de opstelling staat stil (`st.dw` = tikken
  gewacht, `deployLeft` telt ze niet). Opent hij de slag (`GET /battle` → `friendlyPresence` zet een bevel `{join}` in de wachtrij),
  dan is hij er; elk bevel van een kant maakt die kant aanwezig (`giveOrder`). Melding bij het aanvaarden: `notifyAccepted`.
  Na `FRIENDLY.waitMs` of met 'Niet wachten' (`/friendly/nowait`, `skipWait`) leidt de computer zijn troepen (modus `auto`,
  `{ai: true}`). Een wachtende slag wordt pas na `FRIENDLY.staleMs` zonder kijkers afgerond (`processBattles`). `stepTo` telt
  opstellingstikken zonder bevelen niet mee voor `maxTicks` (goedkoop; zo loopt de server niet achter na een tijd zonder kijkers).
  `meta.auto` = wat `resolveBattle` gezegd had; `finishFriendly` verandert niets aan de steden, toont de uitslag en schrijft een
  verslag in de clanchat. Een openstaande uitdaging telt nergens als 'in een slag' (controles op `status IN ('choose', 'live')`).
- **Zelf besturen aanmoedigen** (`functions/lib/command.js`, browser `public/js/command.js`, `COMMAND` in `rules.js`, migratie `0036`): de aanvaller kiest bij het vertrek
  (`body.mode` van `/march` en `/intercept` → `marches.pref_mode`; `sendModeFor`/`sendModeHtml`, localStorage `rvs-sendmode`), de verdediger vooraf (`marches.def_mode`, `/march/mode`, in
  `/state` als `mine`/`defPref`, enkel voor hem); `preChoice` beslist bij aankomst. **Bij aankomst begint de slag meteen, er wordt nooit gewacht**
  (gevraagd 25/12: wachten voor de poort "messt de queue van 15 minuten op"; het keuzevenster van 45 s bij aankomst is ook weg). De keuze valt vooraf: bij het vertrek of vanaf `COMMAND.choiceMs` (5 min) voor de
  aankomst, met de melding (`notifyDue`, knoppen `actions` in `sw.js` → `/march/choose` zonder sessie, met `choiceKey`), het venster (`offerArrival` in `main.js`, `arrivalAskHtml`) en de aftelbalk (`arrivalHtml`, smal
  zodra je koos). Alles schrijft via `setMarchMode` (command.js); de koning van de heuvelstad kiest ook (`def_mode` = 'manual:<speler>', `kingPick`). `preChoice`: enkel wie **online** is én 'manual' koos, maakt er een
  live slag van; de andere kant = 'auto' (overnemen kan). Niets gekozen of niet online = automatisch. Een kant die zelf bestuurt maar de slag nog niet opende (`startBattle(…, by)`), wordt door de computer geleid
  tot haar eerste peiling (`takeCommand` → bevel `{ take }`). **Vergelijking**: `override.paper` (`paperOf`: legers bij het begin en wie het bevel voerde) → `onPaper` rekent
  dezelfde slag met `resolveBattle` + `tendWounded` uit → `data.paper` in het rapport en `result.paper` (`paperHtml`). Niet bij een verlaten slag. Nieuwe soort slag met `override`? Roep `onPaper` ook daar op.
  **Staat van dienst**: `players.stats.cmd/cmdWon/cmdPaper/cmdLost` (`cmdTally`, niet na een aftocht, niet voor roverskampen) → `me.cmd`, `cmd` in `/leaderboard` (`commandersHtml`).
  **Overspelen**: `BattleView.showDuel(rec)` met het recept van de replay (`duelBattle`/`duelResult` in `fieldbattle.js`), volledig in de browser: geen peilingen, `order()` enkel lokaal, eigen klok
  en pauze (`this.duel`); telt niet als `inLiveBattle()`. Recepten hebben daarvoor `edge` en `heal`. Tests: `tests/command.test.js`.
- **Replay van een automatische slag** (24 uur, `REPLAY.ms` in `rules.js`): `attackTown`/`attackCamp` zonder `override` (dus
  automatisch uitgerekend) bewaren met `saveReplay` een klein recept in de tabel `replays` (migratie `0011`; `who` = wie het mag
  zien: aanvaller, verdediger, versterkers; enkel als er een echte speler bij is) en zetten `replay` (id) in het rapport en in
  `battles.result`. Recept = wat `createBattle` nodig heeft (legers, `defGroups`, smidse, onderzoek, `dir`, stadsbeeld `view`,
  namen/kleuren) + de vaste uitslag `fate` (`fateOf` in `battle.js`: winnaar en overlevenden per pool, sleutels zoals
  `battleOutcome`) + `res` (verliezen en buit uit het rapport). `GET /replay?id=` (`loadReplay`, 404 voor anderen, 410 na 24 u).
  De browser speelt de slag na: `replayBattle(rec, cal)` (fieldbattle.js) = `createBattle` met beide kanten AI + `setFate`.
  **Kalibratie** (`calibrateSteps` = generator, `calibrate` = in één keer, `CAL`; verhoog `CAL.v` als de motor of de AI verandert):
  tot `CAL.tries` onzichtbare proefrondes (`cal.trial`: dezelfde AI, geen bijsturing van de schade, niemand vlucht) zoeken de
  sterkteverhouding (`calX` = rooster 2^(i/4), enkel `Math.sqrt`; `calM`: onder `CAL.floor` wordt de winnaar sterker i.p.v. de
  verliezer zwakker) waarbij de winnaar vanzelf zijn verliezen uit het rapport heeft. Uitkomst `{ m, x, g, T, c, n }`; `c` = wanneer
  de winnaar in de proef begon te verliezen (`f.c0`, vanaf dan telt `pace`). Browser (`battleview.js`): `prepTick` rekent ±12 ms
  per beeld ('Replay voorbereiden…', klok staat stil), bewaard in localStorage `rvs-rpcal` (`calKey` = hash van het recept + `CAL.v`).
  **Bijsturing** (`st.fate`, `FATE`): per pool (`kant|groep|soort`, `u.pk`) ligt vast hoeveel soldaten sneuvelen (`q`, `d` = al
  gesneuveld, geteld als `aliveN`: gewonden leven, dus wat je ziet = het rapport, **voor beide kanten exact**). `fateCap`: een klap
  die er meer zou doden, verwondt enkel (ook pek, vallen van de muur, achtervolging). `fateRoom`: de verliezer blijft overeind
  zolang de winnaar zijn verliezen nog niet heeft (hooguit 35% voor, nooit de laatste; rammen tellen niet). Zolang de winnaar nog
  moet bloeden (`f.ow`): de verliezer slaat/schiet niet op wie niet meer kan sneuvelen (`fateSkip` in `pickEnemy`, `pickFoe`,
  `shoot`, `nearestFoeReg`, `regFight`, torens), slaat sneller een bres, valt na `push` zelf aan en vlucht niet; geen vooruitgang
  na `stall` → de regimenten van de winnaar die nog moeten bloeden, trekken naar de dichtste vijand (ook torens); na `stuck`
  elke seconde één gerichte klap/pijl van de dichtste vijand (`fateStrike`); `end` = laatste vangnet (`fateSettle`); `stall`/`stuck`
  tellen pas vanaf de jacht (`f.hs`). Schade bijgestuurd (licht, rond de kalibratie): `f.m` per kant en `f.r` per soort van de winnaar
  gaan **enkel omhoog als de verliezer hen echt raakt** (`f.hl`, `f.hk`), omlaag pas als de winnaar `lead` voorloopt op `pace`; de
  winnaar sterker na `ramp`. **Verslagen** (`f.dn = fateBeaten(f)`: winnaar heeft zijn verliezen, verliezer enkel nog belegeringstuig,
  of van de winnaar moet enkel nog zijn laatste vallen): de verliezer vlucht (`fateMayRout`, verzamelplaats `st.zmin`), de winnaar jaagt
  (`mop`) en slaat ×`chase`; ingesloten vluchters (`corner`) draaien zich om (`r.cn`). De winnaar houdt één strijder over zolang de
  verliezer nog moet vallen (`fateRoom`). `fateWounds`: een restje (`wounds` × q) van de winnaar beschermt de laatste vijanden niet
  meer; wat dan nog moet vallen, bezwijkt na de slag (`fateSettle`, per kant `f.wn`, vermeld op het eindscherm). Opstelzones zonder
  eilandjes: `inZone` neemt enkel de grootste samenhangende strook (`zoneLab0`), de verdediger wat hij vanaf het plein bereikt. Het stadscentrum schiet mee voor de verdediger (toren met `tc: 1`, onverwoestbaar, geen
  doelwit: de bezetting/dorpelingen uit `townBaseDef`). Enkel de echte winnaar kan winnen en pas als beide kanten klaar zijn
  (`judgeFate`). Gemeten op 90 willekeurige slagen (stad, kamp, overval, versterking, grote legers): 0 fouten, geen eindvangnet,
  winnaar hooguit ±3× sterker, duur mediaan ±80 s, max ±3:45; kalibratie ±0,3 s (p90 1 s) op een pc, gsm ±4× trager.
  Het eindscherm toont de cijfers van het rapport. Overvallen van de barbaren die automatisch verliepen (`raidAuto` in
  `sim.js`) zetten het recept `rp` in het logboek van de stad; `raidReplay(s, e, me)` maakt er een replay van (stad zoals ze nu is).
  Browser: `BattleView.showReplay(rec)` (eigen klok `rp.t`, `clock()`, pauze/spatiebalk, 1×–8×, Einde, Opnieuw; geen peilingen,
  tikken doen niets), knoppen in het rapport (`replayBtnHtml` in `ui.js`), in het logboek (`raidReplay`-actie) en op het uitslagkaartje.
  Een echte aanval die binnenkomt verschijnt boven een replay (`inLiveBattle()` in `main.js`).
- **Computerspelers (bots)**: gewone spelers met `players.bot = 1` en een eigen stad, in eigen clans (teams met enkel bots;
  `/register` zet een mens nooit in een botclan). Aantal en niveau staan in `world.bots` / `world.bot_level` (beheer).
  Na een gewoon verzoek komt telkens één bot aan de beurt (`botTick` in `functions/lib/bots.js`, via `waitUntil`, enkel als het
  verzoek ≤ 18 query's gebruikte; `players.bot_next` + index), en elke minuut één via de cron-worker (`cronTick` in
  `functions/lib/crontick.js`: eerst de meldingen, een bot enkel als er die minuut niets verstuurd werd, CPU-limiet).
  Een bot haalt gemiste tijd in stappen in (30–90 min, hooguit 3 per beurt) met telkens een beslissing van het brein
  (`functions/lib/botbrain.js`, puur, gebruikt de gewone acties uit `sim.js`: dorpelingen, huizen, werkplekken, tijdperken,
  muurring op ring 1 met 4 poorten, torens, leger). Pas als hij bij is, beslist hij over zijn leger (`military`): versterking naar
  een clanlid dat aangevallen wordt (en terughalen), karavanen naar een clanlid dat spaart, spelers aanvallen na hun vrede
  (wachttijd per doelwit voor alle bots `prey:<stad>`), anders roverskampen.
  **Bots weten niet wat er in een andere stad staat** (gevraagd: "bots horen niet te weten of ons leger er is"): geen
  `resolveBattle` tegen de echte troepen van een stad, geen buit uit de opslag. Ze vergelijken enkel `seenScore` (de score zonder
  leger: gebouwen, onderzoek, dorpelingen). **Wanneer**: als hij zich sterk voelt (`feelsStrong`: `BOT_WAR.strong` × het leger dat het
  brein wil, `s.bot.armyGoal` uit `botEconomy`, staat thuis) en zijn wachttijd (`nextAtt`) voorbij is, kiest hij een willekeurig moment
  `BOT_WAR.wait` speluren later (`s.bot.attAt`); voelt hij zich intussen niet meer sterk, dan wacht hij opnieuw. Ondertussen geen
  roverskampen. **Wie**: bij toeval naar gewicht (`pickWeighted`: `near`, afstand, een bot `botTarget` × minder, wraak/heer/relikwie
  meer). Toeval = `rand` (tests: `setBotRandom`). Hij kan dus ook verliezen. Roverskampen en de heuvelstad rekent hij wel nog door.
  **Doelwit en golven** (`BOT_WAR`): enkel steden met 0,45–1,5× zijn score (`minRatio`/`soloMax`, liefst rond 1: `near`); samen met
  de clan tot 1,9× (`waveMax`). Vanaf 0,8× (`waveFrom`, als er clanleden met een leger zijn) start hij een **clanaanval**: `config` `clan:<team>` = `{ t, wave, until, waves: [{ p, at, u }] }`. De andere bots
  sluiten bij hun volgende beurt aan als ze genoeg leger hebben (stap 4a in `military`, ook voor hun eigen wachttijd) en komen `step` (10 speelminuten) na de
  vorige golf aan: ze vertrekken meteen en lopen trager (`dur = at - now`). De eerste golf wacht zo lang dat verre clanleden dat
  halen (`gather`). Aansluiten = `UPDATE config ... WHERE v = <oud>` (nooit dubbel). Een lopende clanaanval wordt niet overschreven. Zijn geheugen staat in `towns.state.bot`. `ensureBots` maakt/verwijdert bots (± om de 10 min).
  **Balans met de echte spelers**: elke bot heeft een sterkte (`bot.tier`: zwak, gemiddeld, sterk; vaste mix `TIER_ORDER`, ook binnen
  een clan) en een doelscore (`botTarget`) t.o.v. de scores van de actieve echte spelers (`humanRef` → `world.bot_ref`, om de 10 min):
  zwak ±85% van de mediaan, gemiddeld ±110%, sterk max(130% van de mediaan, 105% van de beste), maal het niveau (0,8 / 1 / 1,2).
  Boven zijn doel rust een bot (bouwt niet verder, ook geen nieuw tijdperk of monumentniveau dat hem ver boven zijn doel brengt);
  onder 85% van zijn doel haalt hij in (`catchUpBoost`/`catchUp`: tot dubbel zo veel opbrengst). Economie in `botEconomy`: verdeling
  ook naar de voorraad, overschot ruilen (`dump`), sparen met enkel het overschot uitgeven (`spare`, één bouwer vrij), monument als
  doel (`monGoal`) en daarvoor grond kopen (`buyLand`, met één tegelraster; `spotFor` ook). Hij valt geen stad aan met minder
  dan 45% van zijn eigen score, tenzij die hem de laatste dag aanviel (`bot.foe`). Bots van voor de balans (`bot.v` ≠ 2) die meer
  dan 1,5× hun doel hadden, begonnen opnieuw.
- Meldingen op je gsm (Web Push, `functions/lib/push.js`, zonder bibliotheek): VAPID-sleutels worden de eerste keer gemaakt en
  in de tabel `config` bewaard; inschrijvingen in `push_subs` (enkel echte meldingsdiensten, `validPushEndpoint`).
  `notifyDue()` stuurt ±5 min (`NOTIFY_LEAD`) voor een aanval aankomt een melding met geluid en twee keuzeknoppen (aanvaller + verdediger, ook de koning
  van de heuvelstad en wie een leger tegemoet gaat) en ±1 min vooraf een bijwerking: met geluid voor wie zelf wil besturen, anders stil (`marches.notified` 0 → 1 → 2). `{left}`/`{clock}` in de tekst vult `sw.js` in met de klok van de gsm. Het draait
  elke minuut in de cron-worker `cron/` (eigen `wrangler.toml`, gezet door `deploy.sh`; vraagt 'Workers Scripts: Edit' op het
  token) en als vangnet na gewone verzoeken (`waitUntil`). `public/sw.js` toont de melding. Tijdens de laatste 5 minuten
  toont het spel een aftelbalk waar je kiest (`/march/mode` → `marches.pref_mode`/`def_mode`); `maybeOfferBattle` gebruikt die keuze.
  **Soorten, elk apart aan/uit per toestel, standaard aan** (`NOTIFY_KINDS`, kolommen `n_now`/`n_ally`/`n_attack`/`n_build`/`n_march`/`n_chat`
  in `push_subs`, migraties `0008`, `0012` en `0015`; `notifyPlayer(..., kind)` stuurt enkel naar toestellen waar die soort aan staat; route
  `/push/prefs`, schakelaars `PUSH_KINDS` in `pushCardHtml` (stadsoverzicht én wereldkaart)): *aanval op je stad* (`now`) =
  `notifyAttack` meteen bij het vertrek (na `/march` via `ctx.later`, en in `insertMarch` van de bots) en `notifyRetreat` als hij zich terugtrekt; *aanval op een clanlid*
  (`ally`) = in `notifyAttack` ook naar de echte spelers van de clan van de verdediger (tag `ally-<mars>`); *aanval komt bijna aan*
  (`attack`) = de verdediger ±5 min vooraf en een overval van de barbaren; *bouwer vrij* = `notifyBuilds`: `saveTown` zet
  `towns.build_at` (`nextBuildAt`: eerstvolgende einde, niet voor bots), de cron/het vangnet zoekt via de index wat klaar is,
  meldt het en schuift `build_at` op (UPDATE met de oude waarde: nooit dubbel); `sw.js` toont die melding niet als het spel in
  beeld is; *je leger komt aan* = de aanvaller ±5 min vooraf; *nieuw chatbericht* (`chat`, migratie `0015`) = privé, clan en iedereen,
  niet je eigen: `/chat` en `/dm` roepen `markChat` op (één UPDATE: `push_subs.chat_at` = eerste nog niet gemelde bericht, `chat_ch` =
  kanalen 1/2/4), `notifyChats` verstuurt in porties (`CHAT_BATCH` 2 meteen na het bericht en bij elke peiling van `/state` als de cron
  draait, `CHAT_CRON` 3 in `notifyAll`; versleutelen kost ±1,5 ms CPU per toestel): eerst opeisen (UPDATE met de oude waarden), overslaan
  als `players.last_seen` ≥ `chat_at` (al gezien in het spel), dan één melding met het laatste bericht (privé eerst) en hoeveel er nog
  nieuw zijn (`chatNews`/`chatPayload`, tag `chat`, adres `/?chat=team|world|dm:<id>`); één VAPID-handtekening per meldingsdienst.
  `sw.js` toont niets als het spel in beeld is (`LIGHT`); `main.js` opent het gesprek (`openChatLink`, ook via `notify-open` van
  `sw.js`) en sluit chatmeldingen zodra het spel in beeld komt (`clearChatNotes`). Chat uitzetten wist wat nog klaarstond.
  `notifyAll` = `notifyDue` + `notifyBuilds`, daarna chats, daarna overvallen (cron en vangnet).
  Zonder cron-worker (tokenrecht ontbreekt) gaan 'bouwer vrij' en de ±5 min-meldingen pas uit bij het eerstvolgende verzoek
  van eender wie; de melding bij het vertrek van een aanval gaat altijd meteen.
- **Koning van de Heuvel** (`functions/lib/hill.js`, regels in `HILL` van `rules.js`, migratie `0017`): een heuvelstad (tabel `hills`,
  één rij per ronde, `status = 'active'`) verschijnt op `world.hill_next` (eerste keer `HILL.kickoff` = 3/12 17u, nieuwe wereld na
  `HILL.firstMs`). **2 per week** (`HILL.perWeek`): `spawnHill` zet `hill_next` = `nextHillAt` (volgende helft van de week vanaf
  `HILL.weekStart`, ≥ `HILL.spreadMs` later, willekeurig tussen `HILL.hours` Belgische tijd, `brusselsOffset`); was dat moment voorbij
  toen de ronde eindigde, dan `afterRoundAt` (1–13 u na het einde, overdag). Plek (`hillSpot`): eender waar op land, maar in de andere
  helft (`halfOf`: links x < y / rechts) dan de vorige, ≥ `HILL.minDist` van elke stad. Geen limiet op het aantal relikwieën: het gaat
  door tot een clan er `HILL.relics` heeft. De Wachters (`bot = 1`,
  `bot_units` + traag herstel `botUnitsAt` tot hun begin `bot_start` = `HILL.garrison` = 400 bevolking) of spelers (`hill_troops`, één rij per speler, versie `v`) verdedigen; muur/torens/smidse/
  onderzoek altijd maximaal (`HILL_DEF`, `HILL_TECH`, stad uit `hillTown(h)`). Legers: `target_kind = 'hill'`; aanvallen komen
  hooguit om de `HILL.attackGapMs` aan via `insertHillAttack` (atomaire `INSERT … SELECT … WHERE NOT EXISTS`, `hills.last_at`).
  `resolveHillMarch` (game.js) → `arriveHill` (eigen clan/leeg = garnizoen, anders slag) → `maybeOfferBattle`/`attackHill`
  (live slag: `battles.target_kind = 'hill'`). Tijd per clan: `hills.times` + `held_since`; `settleHill`/`endRound` bij
  `HILL.holdMs`: iedereen naar huis, relikwie (tabel `relics`: stored/prep/moving/carried/choose). Stelen in `attackTown`
  (`stealRelics`, enkel met eigen monument, alles in één keer, mee met het leger → `storeCarried`). Na elke aankomst blijft een relikwie
  `HILL.relicStayMs` (48 u) liggen (`relics.stored_at`). Verplaatsen: `/relic/move`
  (2 u `prep`, `herald` → chat 'Heraut' + `hill_log` + push `n_relic`/`relic_at` → `notifyRelics`). `hillTick` draait in de cron
  (en zonder cron na gewone verzoeken). `checkWinner`: 4 relikwieën = `world.ended_at` (acties met `active: true` geweigerd).
  Vazal: `hillPlayerGone(…, 'vassal')`; clan wisselen met een relikwie kan niet (`relicBlock`). Bots: `botHill` in `bots.js`.
  Browser: `hillPanelHtml`/`hillCardHtml`/`relicCardHtml`/`hillBoardHtml`/`hillBarHtml` (ui.js), `drawHill`/`drawRelicGlow`/
  `drawRelicMove` (world.js), acties `hillGo`, `hillRecall`, `relicMove/Cancel/Choose` (main.js). Tests: `tests/hill.test.js`.
  **Seizoensregels per wereld** (migratie `0024`): `world.opts` (JSON `{ v, hiddenRelics }`, gezet door `/admin/reset`: `v = SEASON_V`,
  vinkje 'Relikwieën verborgen' in `admin.html`, standaard aan). Lees regels altijd via `seasonRules(world)` (`rules.js`; de browser krijgt
  ze als `worldInfo().rules`, `UI.rulesOf(app)`), nooit rechtstreeks uit `HILL`: `perWeek`, `relicPrepMs`, `relicStayMs`, `firstOnMonument`,
  `hiddenRelics`. Een wereld zonder `opts` (de lopende van dec. 2026) = v1 = de oude regels. **Seizoen 2** (`HILL.season2`): 3 per week,
  relikwie 4 u aangekondigd (`prep`), daarna 24 u blijven; `hill_next = 0` tot het eerste monument: `hillTick` → `waitForMonument`
  (`firstMonumentAt`: eerste afgewerkte monument van een echte speler, SQL met `json_each`; zet `hill_next` = nu + `HILL.afterMonumentMs`
  (24 u echte tijd, tot 22/12 meteen), iedereen ziet de aftelling; heraut 'monument' met melding); afblazen kan niet (`relicCancel: false`, `cancelRelic` weigert, geen knop); `hillFirstAt(world)` = wat de browser toont (`hs.monument` → 'Heuvelstad: 24 u na het eerste monument').
  **Verborgen relikwieën** (`hiddenRelics`): `hillPublic` geeft enkel de relikwieën en tochten van de eigen clan, plus `seen` = wat de clan
  ontdekte (tabel `relic_intel` (team, stad), `noteRelicIntel`/`relicIntel`): een aanval (`attackTown`, ook verloren; rapport `relicSeen`) of
  een geslaagde verkenning (`scoutTown`, rapport `relic`) op een stad van een andere clan schrijft of wist die rij. Het blijft staan tot de
  clan die stad opnieuw aanvalt/verkent (bewust: verouderde kennis). Herauten zonder naam of bestemming ('Een relikwie wordt verplaatst.';
  bij een diefstal enkel de clan van de dief, `participants` geeft `tname`), geen heraut bij vertrek of aankomst. Bots kennen enkel wat hun clan ontdekte. Browser: '?' bij de
  glinstering (`drawRelicGlow`, `relicSeen`), `relicNoteHtml` in het stadspaneel. Ranglijst: aantallen per clan blijven zichtbaar.
  **Seizoen 4** (`HILL.season4`, `SEASON_V` = 4, migratie `0032`): `seasonRules(world)` geeft ook `clans` (2 = vaste clans, `opts.clans`),
  en `relicScoreMs`. Vinkjes in `/admin.html` (`fixedClans`, `hiddenRelics`; niets meegegeven aan `/admin/reset` = clans naar keuze). *Vaste clans*: `fixedClanSpot` (routes.js) kiest de kleinste van twee clans
  (gelijk = toeval), plek `clanSeats` op een cirkel met elke clan in haar helft (`clanSide`, worldgen.js); vol = weigeren; geen bots;
  **het volk wordt geloot** (`rules.drawCiv` = zelfde keuze als vaste clans, dus ook in de wereld van 22/12; `drawCiv` in `civdraw.js`: een willekeurig volk dat nog
  niemand heeft, na 8 een nieuwe ronde; wat de browser als `civ` stuurt, telt dan niet) en is **nooit het volk van vorig seizoen**: `config` `civs:prev` = `{ naam: volk }`,
  bewaard door `/admin/reset` vóór het wissen (enkel als de wereld ≥ `SEASON_MIN_MS` = 3 dagen liep), speler herkend aan `nameKey(naam)`. De loting kijkt vooruit (`risk`):
  per vrij volk het aantal spelers dat het had en nog niet inschreef, oplopend gesorteerd, i-de (vanaf 0) ≤ i = niemand kan vastlopen (nagerekend voor alle gevallen).
  De lijst van december 2026 haalde `scripts/prev-civs.sh` één keer uit de oude database `rijken-db` (die is intussen gewist; het script doet dan niets; nooit namen in de log of in git: die zijn openbaar). `/register` voegt speler en stad samen toe in één batch, enkel als er
  sinds het lezen niemand bij kwam (anders opnieuw kijken, hooguit 6 keer): zo krijgen twee die tegelijk inschrijven nooit hetzelfde volk of dezelfde plek.
  Browser: `fillCivPicker` (main.js) toont `civDrawHtml` in plaats van de keuze, `myCivHtml` = kaartje 'Jouw volk' bovenaan de hulp;
  `noSwitch` (clan.js) en `/march` weigeren wisselen, uitnodigen, buitenzetten en verraad. *Wachttorens* doen **altijd** mee (het
  vinkje om ze uit te zetten was een misverstand en bestaat niet meer; `opts.towers` en `hills.towers` van oude werelden tellen niet). *Punten*: `scoreRelics` (hill.js) maakt van een
  relikwie die `relicScoreMs` (24 u) onafgebroken bij een clan lag een rij in `relic_points` en wist ze; diefstal = nieuwe `stored_at`; een
  aanval die op tijd aankwam, gaat voor. `checkWinner` telt dan punten; relikwieën verplaatsen kan niet. De heuvelstad ligt om beurten
  in de helft van elke clan (`halfFor`). Tests: `tests/season4.test.js`.
- **Kerstverhaal** (`functions/lib/xmas.js`, regels `XMAS` en `GIFTS` in `rules.js`, tabel `xmas` met één rij per clan, migratie `0038`, spelregels in `docs/kerstverhaal.md`): staat **uit** tot de
  beheerder het aanzet (`world.xmas` 0 uit, 1 bezig, 2 afgelopen; `/admin/xmas` `{ on, days }`, of `{ next: true }` = om te proberen: elke clan een hoofdstuk verder). `xmasTick` (cron) zet een clan verder:
  trail → deer → camp → cage → done (of lost op `world.xmas_end`). Een hoofdstuk eindigt als `until` voorbij is: wie het laatste stuk levert, zet `until` op nu. Een rij wijzigen: altijd `mutate` (versie).
  Wat in een stad gebeurt, staat in `s.xm` (`startTrail`, `startDeer`, `endDeer` in `sim.js`): cadeaus zijn vondsten met `xm: 1` (soort `present`), het rendier is een gevecht met `foe.type 'deer'`.
  `/state` meldt het aan de clan (`xmasReport`) en geeft enkel het eigen verhaal terug (`xmasPublic`). De schuilplaats: marsen en slagen met `target_kind = 'xmas'` (`marchToXmas`, `xmasMarch`, `attackXmas`).
  **Verzamelstukken** staan tussen de gebouwen (`gift: true`, soorten `gift…`), komen binnen met `rp: 1` en worden dus geplaatst zoals een gebouw dat groter werd. Ga je over alle `BUILDINGS`, sla ze dan
  over met `isGift` (geen punten, niet afbreken, niet meegeteld). Browser: `xmasui.js` (balk, kaartje, verhaalvenster, paneel, verzendvenster, rapport), `world.js` (`setXmas`, `drawXmas`), `town.js` (`deerItems`, `drawDeer`),
  sneeuw in CSS (`#snow`, `body.snowing`). Het verhaal loopt weken (`XMAS.days`): in de balk bovenaan gaan een clanuitdaging en een heuvelstad daarom voor (`xmasFirst`). **Het kost nooit soldaten** (gevraagd 29/12):
  schuilplaats `XMAS.camp.back` = 1, rendier `painless`/`mended` in `sim.js`. Een nieuwsartikel met `xmas: true` wacht tot `world.xmas` aanstaat (`newsOptions` in `updates.js`). Modellen: `xmas3d.js` (`XMAS_PROPS`, `XMAS_BUILD`; figuren via `setXmasKit`), kerstmuts met `xm` in `figmodels.js`. Tests: `tests/xmas.test.js`.
- **Clanuitdagingen** (`functions/lib/quest.js`, regels `QUEST` en `BUFFS` in `rules.js`, tabellen `quests` en `quest_troops`, migratie `0035`, spelregels in
  `docs/uitdagingen.md`): zes rondes met elk één buff voor de clan die wint. Staan **uit** tot de beheerder ze aanzet (`world.quests` 0 uit, 1 bezig, 2 gespeeld; `/admin/quests`
  `{ on }`, of `{ next: minuten }` om de volgende ronde versneld te proberen; vinkje bij een nieuwe wereld). `planQuests` maakt de rijen; `questTick` (cron) zet een ronde verder:
  planned → open (aangekondigd én opgemeten, `measure`: productie, markt, leger en tijdperk van de echte spelers) → active → done. Een ronde wijzigen: altijd `mutateQuest` (versie); rondes later laten beginnen: `questDelay` in `ONE_OFF` (`delayQuests`; noem in teksten nooit vaste dagen, lees ze uit de rondes);
  gevolgen (legers terug, `sendHome` in één batch, heraut, buff) pas erna in `afterClose`. Marsen: `target_kind = 'quest'`, `target_id` = de ronde, en de soort zegt wat het is:
  `trade` naar het bouwwerk (`arriveSite`; één per `MARKET.tradeGapMs` vanaf het vertrek, `siteWait`: onderweg uit de mars, daarna uit `data.sent`), `support` naar het veld (`arriveField` → `quest_troops`), `attack` op de karavaan (`arriveConvoy`/`attackConvoy`, wachters in `data.units`). `questMarch` verwerkt eerst wie eerder aankwam.
  **Het bouwwerk is geheim en veilig** (gevraagd 25/12): niemand kan een karavaan ernaartoe tegenhouden (overval en escorte bestaan niet meer), en een clan mag niets over de andere weten: `questPublic` geeft
  enkel `got` van de eigen clan (platte lijst, geen `by`, `last`, `sent` of vijandelijke karavanen) en je eigen `sentAt`, ook in het beheer. Laat nergens anders iets doorsijpelen (rapport, heraut, foutmelding). **Paleis op de kaart**: `royal3d.js`
  (spullen `royal` v = fase 0-9, `depot` v = grondstof x 4 + 1-3), fase uit `questStage(got, need)` en stapels uit `questPile` (`rules.js`), getekend in `siteOf` (`world.js`, met werklui uit de klok; `SITE_K` = schaal),
  namen van de fasen `SITE_STAGES` (`questui.js`), melding `siteNews` (`main.js`). Gewonnen = `quests.built`: het blijft staan met de vlag van de winnaar. `middle` kiest met `evenSpot` (worldgen.js) een plek die voor beide clans even ver is; `questSpots` = plekken waar niets anders mag komen
  (`middle`, `spawnCamp`, `spawnHill`; punten met een eigen afstand `d` in `findSpot`, `campSpot`, `hillSpot`). Waar je een rijdende stoet
  inhaalt: `chasePlan` in `battle.js` (gedeeld met de browser). Slagen: `battles.target_kind = 'convoy'` (gewone keuze, `createBattle` met `even: 2` = geen plein) en `'valley'` (wie het leger leidt = `leaderOf`: aangeduid met `/quest/commander` vanaf de aankondiging, anders wie de meeste troepen op het veld heeft; venster `lead`, `leadNews` in `main.js`;
  tot de slag begint is het vijandelijke leger **geheim** (gevraagd 2/1): `questPublic` geeft enkel de eigen clan, en `QUEST_ARMY` + `withQuestArmy` laten wie naar een uitdaging is meetellen in de punten van `/map`, `/team` en `standings`, anders verraadt een zakkende score het leger;
  `buildValley`, `even: 1` = na
  `FB.maxMs` wint wie het meest waard is, `sideValue`; beide kanten samengevoegd, verliezen verdeeld in `settleValley`; wacht op de bevelhebbers met `st.wait`, `valleyPresence`; clanleden kijken mee:
  `watch` in `battleView`/`publicBattle`, geen bevelen). **Buffs** staan in de stad van elk clanlid (`s.buffs = { ship: 1, … }`, `handOut`; `give = 1` tot iedereen ze heeft; `syncBuffs` bij een clanwissel) en
  werken via `buffMult(s.buffs, id)`: `shipMax(level, tech, buffs)` (naar het bouwwerk `siteShip` = × `QUEST.site.load`, dubbele lading), `protectAmount` (niet als vazal; schatting negeert de bescherming altijd, bewust), `rates`, `buildTime`, `drillFactor`, en ×`roads` bij elke
  `travelMs` van een speler (nieuwe mars? ook doen), en in `boatTime`. Browser: `questui.js` (buffbord, balk, panelen, verzendvensters, rapporten `type: 'quest'`; `app.data.quests` komt mee met `/state`; menuknop **Buffs** = `#navBuffs`, enkel als `data.quests` bestaat,
  met `#badgeQuest` = aangekondigd of bezig; `myBuffsHtml` = kaartje met zes zegels in het stadsoverzicht; `questBarHtml` telt ook af naar een geplande ronde, tenzij er een heuvelstad staat of aftelt), `world.js`
  (`setQuests`, `drawQuest`, `drawRoyal`, `royalWay` = de karavaan rijdt langs de grens en niet over de wegen, `chaseWay`). Tests: `tests/quests.test.js` (bewaakt ook dat een verzoek onder 50 databasevragen blijft).
- **Elite-upgrades** (2/1, `UPGRADES`, `ELITE_UP`, `upgradesOf(civ)`, `eliteOf(tech)` in `rules.js`): per volk vier (elke elite-eenheid een `att` en een `def`), een speler kiest er **één per seizoen**. Kroontijd, Academie 3, Smidse 5;
  loopt via het onderzoek (`checkResearch` → `checkElite`, `s.research.id` = de upgrade, route `/research`) en staat daarna in `s.tech.elite` = id: zo reist ze overal mee waar het onderzoek gaat (`techA`/`techD`; heuvelstad: die van de koning, in `gatherBattle`).
  Tel dus nooit `Object.keys(s.tech)` als 'aantal onderzoeken'. **Ze werkt enkel voor wie zelf bestuurt** (gevraagd): `UP(st, kant, soort)` in `fieldbattle.js` geeft haar effecten (`fx`, uitleg boven `UPGRADES`) of null als de computer die kant leidt
  (`st.ai`), en altijd null in een replay. `resolveBattle` kent ze niet. Effecten op een klap: `punch` (wie slaat) en `soak` (wie geraakt wordt); elke tik: `upgradeTick`. Nieuw veld in de toestand (`u.sl` gif, `u.cv` herladen, `u.vt` pijl)? Ook in `stateSum`.
  Cijfers aanpassen = opnieuw meten: `_t.upgradesForAll(true)` zet ze ook aan voor de computer (enkel voor metingen), en meet ook een speler die goed stuurt (wegrijden, telkens opnieuw inrijden). Beeld: gouden ster (`star` in `siegeview.js`, `.bt-star`).
  Tekst: `eliteUpHtml` (Academie), `eliteNote`/`eliteUsedHtml` (`command.js`). Tests: `tests/eliteup.test.js`.
- **Rivalen** (`RIVALS`, `RIVAL` = 6%, `rivalEdge(a, b)` in `rules.js`): een kring: elk volk is sterker tegen één ander (`foe`) en zwakker tegen één. Geef
  `edge` mee aan `resolveBattle` én `createBattle` (stad, open veld, vriendschappelijk; niet: kampen, overval, heuvel, oefenslag).
  Balans van de elite en de volkeren: `tests/elite.test.js` (pas cijfers nooit aan zonder die test).
  **Balans sinds 23/12** (context.md §7 punt 170): `atk`/`def`/`bonus`/`tough` bepalen de automatische slag, `hp`/`dmg`/`rate` (plus `def` als pantser) de live
  slag: stel eerst de automatische af, daarna de live met `hp` en `dmg`. Live sterkte van het onderzoek = `TECH_LIVE` (`rules.js`; `techHit` in `fieldbattle.js`):
  elke soort (voetvolk, schutters, ruiterij) wint er ±20% mee, zoals automatisch. Moed per klap (flank, rug, strijdkreet) wordt gedeeld door de plaats in de
  bevolking (`bulk`), anders vluchten olifanten met 80% van hun levens. `counter`: enkel de speerdrager krijgt de volle klap tegen ruiters, de elite `ELITE.counter`.
- **Wild per volk** (`BEASTS`/`beastOf(civ)` in `rules.js`, modellen `beastmodels.js`, figuursoort `a`, materiaal `pelt`; sleutel blijft 'boar').
  Soldaten doden het (`finishFight` → `terr.prey[id] = 1`, geen buit), daarna slacht een groep het: bevel `{ type: 'prey', id }` → werk `cut`
  (`WILD.boar.cutMs` echte tijd) → `cutDone` geeft de buit. `preyLies(s, id, t)` = ligt er nog. Browser: `drawPrey`, `preyHtml`, acties
  `preyCut`/`preyShow`. Tekenen: `FIG.beast(ctx, x, y, { look, dead, … })`, met een 2D-terugval (`BEAST2D`).
- **Ruilgeschiedenis** (sinds 29/12): `doTrade(s, give, get, amount, now)` zet elke ruil in `s.trades` (nieuwste eerst, hooguit `MARKET.logMax` = 30): `{ t, give, n, get, m, x }` (`n` gegeven, `m` echt gekregen,
  `x` verloren omdat de opslag vol was). Zonder `now` (de bots) niets. Tonen: `tradeLogHtml` in het marktpaneel (enkel je eigen stad; niet in `KEEP` van `visit.js` zetten) en `/admin/trades?name=` (beheer). Tests: `tests/market.test.js`.
- **Markt**: gebruik `tradeRate(s, give, get)` (niet `marketRate`): handelaars geven `marketRate` × wat een dorpeling er zelf in dezelfde tijd van
  maakt (`villagerYield`, met molen, gildehuis en vissers), dus zelf verzamelen wint altijd (`tests/market.test.js`).
- Roverskampen (wereldkaart, tabel `camps`): `state` = `{ born, hurt?, extra? }` (of `{ dead }` heel even bij het verslaan). Troepen,
  buit en verdediging volgen uit de tijd (`campNow` in `rules.js`, groei per `CAMP`). Verslagen = de hele schat mee, het kamp weg en
  meteen elders een nieuw (`spawnCamp` in `game.js`, plek uit `campSpot` in `worldgen.js`; eerst invoegen, dan het oude wissen zodat
  ids nooit hergebruikt worden). `/map` stuurt `born`/`healAt`/`hurt`/`extra`; de browser rekent alles zelf (`roverCamp` in `ui.js`).
  Een verloren aanval: de verslagen rovers zijn weg (`hurt` = wie overbleef) en vullen aan in `CAMP.healHours`; paneel en voorspelling tonen het kamp zoals het echt is, nooit het volle.
- **Trouw en training**: zolang `loyalty(s) < 100` traint een stad haar leger (alles behalve dorpelingen) op `LOYALTY.trainSpeed` (70%).
  `syncTraining()` in `sim.js` herrekent dan `dur`/`start` van elke opdracht in de wachtrij (`dur0` = haar gewone duur; staat er enkel
  zolang ze vertraagd loopt) aan het begin van elke `advance()` en op het exacte moment dat de trouw weer vol is (`loyaltyFullAt`, een
  gebeurtenis in `advance()`). Pas je `s.loy` ergens aan, dan volgt de rest dus vanzelf. Getoonde trainingstijden: maal `trainFactor(s, unit)`.
- Volkeren: `CIVS` en de elite-eenheden staan in `rules.js` (eigenschappen zoals `bonus`, `tough`, `defMult`, `walls`, `fear`
  worden in `battle.js` verrekend, en in de live slag `fieldbattle.js` met de sterkte uit `ELITE`: `eliteArm` = pantser (bonus,
  leeuwenwacht als verdediger, angst), `fearTick` → `r.fear` (rood bolletje bij het vaandel), `tough` in `battleOutcome` (niet in
  een replay), `asRams` = stenenwerper tegen muren). Het volk zit in `towns.state.civ`; oude steden krijgen er een in `ensureTerritory()`
  (uit `LEGACY_CIVS` = de eerste vijf, zodat hun volk niet verandert nu er meer zijn). **8 volkeren** (sinds 13/12 ook `chinese`, `turks`,
  `vikings`; enkel te kiezen bij de registratie, ook voor nieuwe bots; met vaste clans wordt het volk geloot, zie Seizoen 4). Nieuwe eigenschappen van de elite (uitleg bij `ELITE` in `rules.js`): `multi`
  (Chu Ko Nu, salvo: `multiShot` raakt de dichtste buur binnen `ELITE.multiR`), `range` (tegels t.o.v. een gewone schutter), `charge`
  (vuurlansier, extra stormloop), `pierce` (janitsaar: pantser telt half; automatisch `ELITE.pierceK` × aandeel kogels), `regen`
  (berserker: `regenTick` geeft gewonden hp terug, niet in een replay; automatisch `ELITE.regenTough` als `tough`), `wallRange`
  (grote bombarde: geschut zoals de katapult via `farGun`, `artillery`, `walls` 5, `CATAPULT.safe` bij een gewonnen aanval; sinds 23/12 veel sterker dan ram en katapult: `menRange` op soldaten, `ball` = de kogel
  rolt door (`burnSplash`), `load` = laadtijd vóór het eerste schot). Huiskarel:
  schild (Schilddak) en `bonus.rng`. Balans: `tests/elite.test.js` (gelijke waarde tegen elke andere elite en de gewone troepen).
  Bouwstijl per volk: `STYLES` en de kastelen (`TC_CIV`) in `art.js`; elite-figuren in `figures.js` (`uniqueUnit`).
  **Eigen uitzicht per volk** (PR #1 van een medespeler, 18/12/2026): `civkit.js` + een bestand per volk (`yamato3d.js`, `egypt3d.js`,
  `greek3d.js`, `babylon3d.js`, `persia3d.js`, `chinese3d.js`, `turks3d.js`, `vikings3d.js`), `civwalls.js` (poorten) en `walls3d.js` (muren), `civfields.js` (akkers), bomen per volk (`CIV_TREES` in
  `nature.js`/`propmodels.js`), grond (`GROUND_PAL` in `town.js`) en straatversiering (`CIV_DRESS` in `towndress.js`). Staat **enkel aan
  in een seizoen met `seasonRules(world).civLook`** (v >= 3 = elke wereld die na 18/12 via /admin.html gemaakt wordt). `main.js` zet
  `S3.setCivLook()`; alles gaat via `S3.lookCiv(civ)` (null = gewoon uitzicht) en `build(..., own)`. Uit = dezelfde beelden als vroeger.
  **Omgeving per volk** (sinds 24/12 hebben alle acht er een): `GROUND_PAL` (grond; `own` = gras in eigen kleuren, `wild`/`beds` = bloemen, `tulips`, `lotus`, `reeds`), `CIV_TREES`
  (lijsten met boomnummers; `shore` = vlak naast een meer; `clump` = dicht bos, mag ook losse bomen bevatten: zo staat niet overal hetzelfde groepje), `CIV_DRESS` (plein en straten; `house`/`store` mogen
  een lijst zijn), `BIOME` (`worldmap.js`) en `EARTH` (`worldtown.js`). Nieuwe boom = achteraan in `TREES` (`propmodels.js`) én met hetzelfde nummer in `ALL` (`nature.js`,
  getekende terugval). 36-46 en 53-58: Chinezen en Turken, 47-52 en 59-61: Vikingen, 62-71: Babylon. Een lantaarn geeft 's nachts enkel licht als hij in `LAMP` staat. Test in `tests/battlegfx.test.js`.
  **Vikingen** (`vikings3d.js`, 22/12): staan altijd aan (`lookCiv('vikings')`, ook zonder `civLook`). Eén bestand met alle gebouwen, `farm`,
  `vikingWall` en `vikingGate`. Bouwstenen: `hall` (langhuis), `curved` (dak met een gebogen nok) + `ridge`/`barge`/`ridgeDragons`, `roofM(soort)`
  (turf, thatch, shake, tar, red, honey, blue, royal, holy, gold; goud enkel voor stadscentrum, toren en monument op niveau 5), `wall`, `win`,
  `portal`, `shield`, `runestone`, `longship`, `flame`. Materialen in `render3d.js`: `turf`, `shake`, `carve` (vlechtsnijwerk), `rune`, `shield`
  met `pie` (nooit een draaikolk: lijkt op een hakenkruis) en de vlag `rd` (stenen en spanen lopen rond een ronde toren of kegel).
  **Chinezen en Turken** (`chinese3d.js`, `turks3d.js`, 22/12): alle gebouwen plus `farm`, elk soort met een eigen historisch voorbeeld (staat boven elke
  functie). China: `roof` = hol gebogen dak (drie daken in elkaar, `PROF`) met opwippende hoeken; soorten `hip`/`xie`/`gable`/`hard`, `hall` (zuilen, `screens`,
  `beams` met consoles), `terrace`, `steps` met drakenplaat, `octRoof`, `paifang`, `horseHead`. Turken: `kubbe` (koepel op een trommel), `lead` (materiaal
  `glaze` met `pl` = loden platen), `eaves` (breed pannendak), `cumba` + `struts` (erker), `wall` (banden baksteen, tegelband), `arcade` (materiaal `arcade`
  tekent de bogen), `minaret`, `roundTower`, `yurt`, `tent`. Gedeeld in `civkit.js` (`shapes.js`): `hull` (convexe vorm uit losse punten), `prism` (veelhoek), `turned`
  (gedraaid blok), `pane` (raam of deur op eender welke kant, ook achteraan, met lichtpunt), `figureStatue` (een figuur als beeld), `lamassu`.
  Materialen: `win`/`door` met `sh` (1 spitsboog, 2 rondboog; `wc` = kleur van de muur errond) en `win` met `lat` (1 papier met traliewerk, 2 houten rooster).
  **Drie soorten huizen per volk** (`variant` 0-2 = `b.id % 3`): echt andere huizen, niet enkel een andere kleur (test in `tests/civlook.test.js`).
  Kreeg één volk nieuwe modellen? Verhoog dan enkel `OWN_REV[volk]` in `sprite3d.js`, niet `VERSION`: anders maakt elk toestel alles opnieuw.
  **Figuren per volk** (`figmodels.js`): figuuroptie `civ` (in `FIG_KEYS`) kiest uit `CIV_P` kledij en uitrusting: hoofddeksel voor
  dorpelingen (`head`), schutters (`arch`) en soldaten (`helm`: neushelm, khat, Korinthische helm, jingasa/kabuto, kegelhelm, tiara),
  schildvorm (`shield`: heater, `arch`, `aspis`, `tate`, `round`, `spara`), schoeisel (`foot`: laars, sandaal, zori, schoen), blote
  borst/armen, schenen, rok/kleed met franje, sjerp, kraag, baard, embleem. Pantser per volk: schubben (Babylon, Perzië, Egypte),
  lamellen (Yamato, China), anders maliën. Elite-looks in `LOOK_C` (hopliet, peltast, samoerai, leeuwenwacht, onsterfelijke, chukonu,
  firelancer, janissary, berserker, huskarl). Grote bombarde = 3D-soort `g` (`bombard` in `figmodels.js`, liggende bronzen loop met
  `hcyl`, terugslag `BOMB_REC`), `FIG.bombard3d`, `A.bombard` (2D-terugval), kogels `A.shot(..., 'ball')` en `'bullet'` (janitsaar).
  2D-elite (`figures.js`): `NO_SHIELD`, `eSkin`, `axe2d`; de vuurlansier is een `horseman` met `look: 'firelancer'`.
  Gebouwen China/Turkije/Vikingen: `pillarMat` (rode of houten zuilen in plaats van wit pleister), `cnRoof` (geel geglazuurd enkel op
  niveau 5 van `IMPERIAL`: stadscentrum, Adelshof, kathedraal, monument), `chineseWonder`/`turksWonder`/`vikingsWonder`. Schilden zijn
  echte vlakke vormen: `roundShield` (schijf + knop), `planeShield`/`shieldOutline` (heater, boog, tate, spara), met het materiaal
  `shield` (rand, embleem `emb`, `face: 'metal'` = brons); het schild boven het hoofd (Schilddak) heeft dezelfde vorm en maat.
  Ruiters met pantser: een gestreept kleed (`caparison`) tot aan de knieën met kwastjes. Wie: `soldierOpts(kind, look, civ)`
  (`troops.js`), dorpelingen in `town.js` met `civ: this.state.civ`. In een slag: `st.cv = [civA, civD]` (`createBattle` met
  `civA`/`civD`, ook in replay-recepten en de oefenslag; `participants` in `game.js` geeft `civ`), `sideCiv(side)` in `siegeview.js`.
  Enkel uitzicht: het volk verandert niets aan de slag zelf.
- **Op bezoek bij een clanlid** (sinds 28/12; `functions/lib/visit.js`, browser `public/js/visit.js`): `GET /visit?town=` geeft het dorp van iemand van je **eigen clan** (anders 403), bijgerekend tot nu en
  zonder iets te bewaren. `visitState` geeft enkel door wat er te zien is (`KEEP`, `KEEP_TERR`: nooit de hele toestand); `info` = de cijfers die het Team-venster al toont. Heeft het tekenen van de stad een nieuw veld
  van de toestand nodig? Zet het ook in die lijst (test: 'de bezoeker rekent hetzelfde uit'). Browser: een derde weergave naast stad en wereldkaart, `app.view = 'visit'` (`openVisit`, `endVisit`, `pickVisit`, `visitTick`
  in `main.js`; `viewNow()` = wat je nu ziet), dus meldingen, menu en rode balk blijven werken. Elk dorp = een nieuwe `VisitTown` (`TownView` zonder bevelen) met een eigen canvas; bij het vertrek `dispose()` (afmelden bij
  `canvasloss.js`, geheugen vrij). Vernieuwt om de 30 s, of zodra er iets klaar is (`visitStale`). Nieuwe klik of bevel in `TownView`? Kijk of `VisitTown` het moet tegenhouden. Tests: `tests/visit.test.js`.
- **Clans wisselen, verraad, privéberichten** (`functions/lib/clan.js`, regels in `CLAN` in `rules.js`, migratie `0013`): een speler
  zit altijd in precies één clan (`players.team_id`). `/clan/leave` = een eigen clan stichten (`teams.founder`, kleur via `pickColor`);
  `/clan/invite`, `/clan/request` en `/clan/answer` (tabel `clan_invites`, vervalt na 3 dagen; vroeg de andere kant het al, dan meteen
  rond); `switchClan()` doet de wissel: troepen bij de oude clan gaan naar huis (en omgekeerd), versterking onderweg keert om, aanvallen
  tussen jou en je nieuwe clan keren om, `marches.team_id`/`target_team` volgen mee, een lege clan verdwijnt, berichten in de clanchat
  (`player_id` 0, naam 'Clan'). Wachttijd `CLAN.switchMs` (`players.clan_at`), max. `clanMax()` leden, nooit in een computerclan.
  Automatisch koppelen (`/register`, `createBot`) vult enkel teams zonder `founder` en neemt `freeSlot()`; een nieuwe speler komt bij
  de stad van zijn clanleden. **Verraad**: `/march` laat een aanval/verkenning op een clanlid toe met `betray: true` (zet
  `players.traitor_at`); `/state` toont zo'n leger als vijandig (`ally: false`, `betray: true`); `attackTown` laat de versterking van de
  aanvaller zelf niet meevechten en meldt het in de clanchat; `sides()` geeft beide kanten een andere kleur. `/clan/kick` zet een
  verrader (binnen `CLAN.traitorMs`) buiten. **Privéberichten**: tabel `dms` (`pair` = 'klein:groot'), `/dm/list`, `/dm?with=`
  (markeert gelezen), `POST /dm`; `/state` geeft `chat.newDm`/`lastDm` en `clan.invites`/`clan.requests`. In de browser: Team-venster
  (`teamHtml`, `clanAskHtml`, `clanListHtml`, tab Privé = `dmListHtml`/`dmConvHtml`), knoppen bij een stad op de wereldkaart.
- **Nieuws** (`public/js/updates.js`, `public/updates.html`): `UPDATES` = artikels, nieuwste eerst (`updatesHtml`, `unreadUpdates`).
  **Elke wereld begint met een schone lei** (gevraagd 25/12): spelers zien enkel de vaste artikels (`pin: true` = het filmpje, enkel de Nederlandse versie: blok
  `{ film, only: true }`) en wat er na `world.startAt` bij kwam (`visibleUpdates(since)`). Een artikel dat je publiceert **vóór** de start van een wereld, ziet daar dus
  niemand: hoort het in het filmpje of de hulp, zet het daar. De artikels 1-99 staan enkel nog in git; een volgend artikel krijgt nr. 100.
  `updates.js` laadt later dan de rest en kan dus nieuwer zijn dan de code die draait (oude scripts uit de cache): gebruik er niets in wat een oude `films.js` of `icons.js` niet kent zonder
  terugval (`filmBlock`), anders ziet zo'n speler geen nieuws.
  In het spel: knop Nieuws in het menu (`#badgeNews`), venster `openModal('updates')`; `main.js` laadt `updates.js` pas 4 s na
  het opstarten met een dynamische `import()` (`checkNews`: getal + één melding per nieuw artikel). Gelezen/gemeld wordt per wereld en per speler onthouden (`newsKey`,
  localStorage `rvs-news-seen-<seed>-<speler>`): in een nieuwe wereld staat er dus weer '1' op de knop. Artikels van vóór de start van de speler tellen niet als nieuw,
  een vast artikel wel. Los, zonder aanmelden: `/updates` (link op het aanmeldscherm; vraagt `/api/info` voor de start van de wereld;
  `/updates#update-96` opent één artikel). `tests/updates.test.js` controleert de artikels.
- **Filmpjes** (`public/js/films.js`, `functions/film/[[path]].js`): Cloudflare Pages neemt hooguit 25 MiB per bestand, dus een groot filmpje staat in stukken van
  `FILM_PART` (4 MiB) in `public/media/<naam>/000.bin …`, met `public/media/<naam>.jpg` als stilstaand beeld. `/film/<naam>.mp4` maakt er weer één geheel van, met Range (nodig om te
  spoelen, en voor Safari). `FILMS[naam]` = grootte, duur, hoofdstukken (seconden) en naamsvermelding; `filmHtml(naam)` = speler met een knop per hoofdstuk (`data-film-ch`, luisteraar in
  `films.js` zelf; losse knop elders in de hulp: `chapterBtn(naam, titel)`), in de hulp (`#help-film`) en in een nieuwsartikel (blok `{ film: naam }`). Een nieuw of aangepast filmpje krijgt een **nieuwe naam** (de browser bewaart het een week).
  **Twee talen**: `other` in `FILMS` = de andere versie (zelfde hoofdstukken in dezelfde volgorde: de knoppen `data-film-ch` gaan naar het zoveelste); de keuze staat in localStorage `rvs-film-lang`.
  Hou het **kort** (gevraagd 25/12: "8 minuten is te lang"): het doel van het spel en wat nieuw is; de rest staat in de hulp. Klopt een regel in het filmpje niet meer, maak die scène dan opnieuw.
  Tests: `tests/films.test.js`. Zelf een filmpje maken (echte spelbeelden, Nederlandse verteller, muziek): `scripts/film/README.md`.
- `public/js/canvasloss.js` — **bewaarde canvassen kunnen leeg raken** (gsm uren op de achtergrond: Android maakt het GPU-geheugen
  vrij; zo werd de grond zwart). Het kijkt bij terugkomen en om de 30 s één pixel na van een proefcanvas en van wat weergaven opgeven
  (`addProbe`), en roept dan alle `onLost`-functies op (caches weg, grond en wereldkaart opnieuw bakken). Wie tekenwerk in een canvas
  bewaart, meldt zich aan met `onLost` (test in `tests/canvasloss.test.js`).
- `public/js/dom.js` — `setHTML()` werkt panelen bij zonder ze te vervangen. Gebruik dit (geen `innerHTML`) voor alles
  wat periodiek ververst, anders flitst het en gaan klikken verloren.
  Het paneel ververst niet zolang een veld erin de focus heeft (`isBusy` in `main.js`); een keuzelijst wordt daarom na een keuze losgelaten (`change` in `main.js`).
- `functions/lib/routes.js` — alle API-routes; `game.js` — legers, gevechten, rapporten; `auth.js` — sessies.
- Seizoensoverzicht (`functions/lib/stats.js`): tellers per speler in `players.stats` (speeltijd, aanvallen, verliezen, buit, …).
  Tel ze bij een gevecht op met `tally()` (samen met `kill_pts`, één query); ze komen pas mee met `/leaderboard` als het spel gedaan is.
  Speeltijd telt enkel via `markSeen()` (peiling `/state?act=1` uit een gewone browser, ankerpunt `players.play_at`); verzoeken die niet
  uit een gewone browser komen (script, gestuurde browser) komen in `players.odd_*` en staan in `/admin.html`.
- **Menscontrole tegen scripts en bots** (`functions/lib/human.js`, browser `public/js/humancheck.js`, migratie `0028`): (1) *strikt*:
  elk verzoek (behalve beheer) moet uit een gewone browser komen (`oddClient`: user-agent + `sec-fetch-mode`, geen `wd=1`/headless),
  anders 403 (`NO_BROWSER`) en een regel 'geweigerd' in `players.odd_log`; (2) *mens*: een sessie geldt `HUMAN.ms` (60 min, sinds 1/1; vroeger 30) na een
  bevestiging (`sessions.human_at`), daarna antwoordt elk aangemeld verzoek 428 `{ human, fresh, site }` (`players.hc_n` telt het,
  geen `last_seen`). `api.js` laat dan alle verzoeken wachten (`needHuman`, `humanPending`) tot `humancheck.js` 'Speel je nog?' bevestigd
  heeft (enkel een echte klik, `isTrusted`), en stuurt ze daarna opnieuw. Wie bezig is (echte invoer, `activeAt` in `main.js` telt enkel
  `isTrusted`), verlengt stil vanaf `HUMAN.renewMs` voor het einde. `POST /human` (route-optie `anyHuman`) geeft altijd een **nieuwe
  sessiesleutel** (`renewSession`; de oude vervalt na `HUMAN.oldMs`), zodat een uit de browser gekopieerde sleutel niet blijft werken.
  **Cloudflare Turnstile**: met de geheimen `TURNSTILE_SITEKEY` + `TURNSTILE_SECRET` in het Pages-project vraagt elke bevestiging een
  Turnstile-bewijs (`verifyTurnstile`: siteverify, site = deze host, actie `human`; een script kan dat niet maken) en begint een nieuwe
  aanmelding onbevestigd. Zonder die sleutels volstaat een klik (zwakker). Het script van Turnstile laadt enkel als het nodig is; de CSP
  laat enkel `https://challenges.cloudflare.com` toe (script en frame). Standaard aan op https, uit lokaal/in de tests (http);
  `/admin/guard` (beheer) zet `world.guard` = `{ strict, human }`. Lokaal testen: zet het aan in het beheer en gebruik de testsleutels
  van Cloudflare in `.dev.vars` (sitekey `1x00000000000000000000AA`, geheim `1x0000000000000000000000000000000AA`); Playwright zet
  `navigator.webdriver` (= geweigerd): start Chromium met `--disable-blink-features=AutomationControlled` en een gewone user-agent.
- **Ongelezen chat**: de browser stuurt bij elke peiling mee wat hij al zag (`/state?cw=&ct=`, ook de vroege fetch in
  `index.html`); `/state` geeft in dezelfde D1-vraag als de rapporten `chat.newWorld/newTeam` (berichten van anderen, max. 9)
  en het laatste bericht per kanaal (`lastWorld/lastTeam` = naam, tekst, `me`). `main.js`: `chatState` (gezien bijhouden in
  localStorage `rvs-chat-seen`; eerste keer op een toestel telt oude geschiedenis niet), `renderChatBadges`: getal op de
  Team-knop (pulseert), knop `#chatPill` bovenaan op de kaart ('3 nieuwe berichten', tik = `openChat`), '(3)' in de titel
  van het tabblad, getal per kanaal in de chat, en een melding (`toast(..., 'chatmsg', 'chat', 'openChat:team')`) met wie
  wat schreef. Let op: geef een toast nooit de klasse `chat` (dat is het chatvenster).
- **Eigen verliezen in een rapport** (`armyLosses`, `defenderReport`, `lossTitle` in `game.js`, ook gebruikt door `attackHill`): elk rapport van een verdediger met troepen ver van
  huis krijgt `data.mine` = `{ units, lost, away: true }` (versterking, heuvelstad); de gastheer of koning ook `data.helpers` = `[{ name, units, lost }]` (en `mine` zonder `away` in zijn
  eigen stad). Zet dit nooit in het rapport van de aanvaller. `/state` geeft `awayFight` (laatste ongelezen rapport met `mine.away`) → `awayFightNews` in `main.js`; tonen = `ownLossHtml` in `ui.js`.
- **Rapporten delen met je clan**: `POST /report/share` {id, note} zet een kopie van het rapport in de clanchat (`messages.report` =
  JSON `{ rid, kind, title, res, at, note, data }`, migratie `0025`; `reports.shared` = team_id waarmee het al gedeeld werd). Berichten
  gaan via `postChat` (opruimen, `markChat`, meldingen). `GET /chat` geeft enkel een kaartje (`rep`), `GET /chat/report?id=<bericht>`
  de inhoud (enkel voor wie nu in die clan zit). `GET /replay?id=&share=<bericht>` = de replay van dat rapport voor een clanlid
  (`loadReplay(..., via)` met `role`/`by` van wie deelde). Browser: `shareRowHtml`/`sharedReportHtml`/`sharedCardHtml` in `ui.js`.
- **Clan verplaatsen** (`functions/lib/relocate.js`): `relocateTeam` zet alle steden van een clan op een willekeurige plek op
  bebouwbaar land, zo ver mogelijk van de andere steden (clanleden naast elkaar via `findSpot`), past de lijnen van lopende
  legers aan (`marches.from_x/to_x`) en stuurt de spelers een bericht. Beheer: knop 'Clan verplaatsen' (`/admin/relocate`).
  **Eenmalige opdrachten** zonder toegang tot de echte database: zet ze in `ONE_OFF` (met `until`); de cron-worker voert ze
  één keer uit (`runOneOff`, `config` `once:<key>`, eerst `busy:<tijd>`, na 5 min opnieuw als het onderbroken werd).
- `public/js/art.js` — procedurele tekeningen (gebouwen, mensen, bomen; geen afbeeldingsbestanden).
- `public/js/troops.js` — uitzicht van de soldaten (`soldierOpts`, `lookOf`): uitrusting volgens de smidse (`gear`, `plate`)
  en details van het onderzoek (`kit`: S schild, P pluim, G goud, F vuurpijlen, L lange boog, Q twee pijlkokers, B kleed,
  N lans, H paardenpluim). Nieuwe opties ook toevoegen aan `FIG_KEYS` in `sprite3d.js` en aan de sleutels in `figures.js`.
- **3D-look** (zoals vooraf gerenderde sprites in klassieke RTS-spellen): `render3d.js` is een kleine straalvolger
  (vormen: convexe veelvlakken, cilinders, kegels, ellipsoïden, gedraaide ellipsoïden `oell`, capsules, afgeronde kegels `rcone`
  (twee bollen met een raakkegel; dikker of dunner verlopend, voor ledematen, lijf, hals) en afgeknotte kegels `frustum` (rokken,
  hoeven, voeten); `rcone`/`frustum` nemen een schaal `sc` = [x, y, z] voor een ovale doorsnede (borstkas, paardenlijf) en `rcone` een
  `zmin` (onderaan afgeknipt: kleden); procedurele materialen; zon, slagschaduw, omgevingsschaduw). Dunne vormen (`THIN`) werpen geen
  zachte schaduw en tellen niet mee voor omgevingsschaduw (anders vlekken); figuren hebben kortere omgevingsstralen (`aoLen` 0,09 in
  `render-worker.js`; dan ook fijnere rasters (`fine`) en een vloeiende schaduw, `closeness`). Snel dankzij rasters (`buildAccel`/`sunGrid`: scherm, zonrichting, 3D voor omgevingsschaduw):
  elke straal test enkel de vormen in de buurt. Materialen geven een kleur, reliëf (`bmp` = helling dh/du, dh/dv: afgeschuinde
  stenen, bolle pannen, naden, plooien, blaadjes) en een soort (1 mat, 2 glanzend, 3 metaal = weerspiegelt hemel en grond, 4 zijdeglans).
  Zachte schaduwranden: enkel waar licht en schaduw wisselen 8 stralen rond de zon (`SOFT_DIRS`). Zon `SUN` = late namiddag, van
  links (linkergevels in de zon); `SHADOW` = de richting van een slagschaduw op het scherm: `town.js` tekent schaduwen van muren en
  bomen in dezelfde richting (`SUN_SHADOW`). `models3d.js` = gebouwen (per volk een stijl), muurstukken en poorttorens; `figmodels.js` =
  mensen en ruiters (8 beelden per loop-/werkcyclus). **8 richtingen**: elke figuur kijkt in richting `o.face` (0..7, achtsten van een
  draai in de tegelruimte: 0 = +x = rechtsonder, 1 = onder, 2 = linksonder, 3 = links, 4 = linksboven, 5 = boven, 6 = rechtsboven,
  7 = rechts). `yawScene` (render3d.js) draait een scène over een willekeurige hoek zonder de vormen aan te passen: elke vorm krijgt
  `p.yaw` en `hitPrim` draait de straal naar zijn eigen ruimte (normaal terug); `shade` rekent materialen in die eigen ruimte (texturen en
  emblemen draaien mee; `p.lbb` = eigen doos voor schild/vaandel). Hoek 0 = exact het oude beeld, dus richting 0 heeft de oude
  sleutel; andere krijgen `|d=N` (`getFig(…, d)`). Nog niet klaar: eerst het spiegelbeeld (`mirrorOct`), een buur of richting 0
  (`S3.figFace` zegt welke; `drawFaced` spiegelt als dat dichterbij komt). Richting uit een verplaatsing: `FIG.octant(dx, dy, vorige)`
  (tegels) of `octantScreen` (wereldpixels), met speling tegen flikkeren. Lange lichamen krijgen een meedraaiende schaduw
  (`footShadow`). Zonder `o.face` blijft alles zoals vroeger (oproeper spiegelt met `facing`). Figuuroptie `roof` (formatie Schilddak): de linkerarm houdt hetzelfde schild
  (vorm, maat, rand, embleem) licht schuin vlak boven de helm (`oell`), zonder kam of pluim; zwaardvechters steken dan in plaats
  van te zwaaien, hoplieten steken laag. In 2D (`figures.js`) dezelfde houding: `overheadShield` tekent de gewone schildtekening
  gedraaid en platgedrukt, `raisedArm` de arm. `sprite3d.js` laat ze renderen in Web Workers (`render-worker.js`, die ze ook
  afwerkt en bewaart, zie "Snelheid" hieronder), in Cache Storage (verhoog `VERSION` als modellen of de renderer veranderen; nu 26) en geeft `null` tot ze klaar zijn: dan tekent het spel de
  oude versie uit `art.js`/`figures.js`. Ramen ('s nachts): `s.win` met het materiaal 'win' is ook een lichtpunt met zijn vorm
  (`[x, y, z, as, halve breedte, halve hoogte]`); `render` geeft per raam `[x, y, ux, vh, zicht]`, waarbij zicht = welk deel de kijker
  echt ziet (stralen naar 5 punten op het raam). `sprite3d.js` laat onzichtbare ramen weg; `FX.drawWindowLights` tekent warm licht
  achter de 4 ruitjes (zelfde verdeling als het materiaal 'win') en een kleine gloed (hooguit `NIGHT_WIN` per tegel). **Niet door een ander gebouw heen**:
  lichten komen bovenop de donkere laag, dus `lightCover` (`town.js`) houdt met `occlude.js` van elk gebouw, muurstuk en elke vlag het silhouet bij
  (`Cover`, dieptevolgorde zoals bij het tekenen); `windowsFree` geeft per raam welke ruitjes vrij zijn. Nieuw licht 's nachts? Vermenigvuldig het met
  `cover.free(x, y, straal, diepte)`. Ook in de stadjes op de wereldkaart (`worldtown.js`). Welke ramen
  branden: `FX.windowLit(seed, i, sec, uur)` = elk raam beslist om de 2,5-10 min opnieuw (eigen ritme, enkel uit de klok, overal gelijk) met de
  kans `litShare(uur)` (avond 85%, middernacht 55%, 4 u 30%, 6.30 u weer 85%), en gaat in `WIN_FADE` s aan of uit. Een raam dat je
  zelf in een model duwt, gaat via `s.win` (anders schaalt `xf` het lichtpunt niet mee). **Elk niveau ziet er anders (en beter) uit**, met dezelfde opbouw voor alle gebouwen:
  1 hout en riet, klein; 2 groter, pannen, stenen voet; 3 steen, leien, een extra bouwsel (kraan, schachttoren, put, erker…);
  4 een zichtbare aanbouw of tweede gebouw (aan de rechter- of voorkant, niet achteraan: daar zie je het niet) en vaandels
  (`dressHigh`); 5 een toren/koepel, goud (`goldVane`), lantaarns. **Per volk** veranderen ook materiaal en versiering:
  `CIV_WALL` in `models3d.js` geeft per volk en niveau het muurmateriaal (bv. Grieks leem → gewit → pilasters → marmer met
  fries → goud; Egypte leemsteen → pleister → zandsteen met hoeklijsten → beschilderd → kalksteen en goud; Babylon riet →
  leemsteen → gebakken steen met lisenen → blauwe tegelband met rozetten → geglazuurde voet; Perzië leemsteen → pleister →
  tegelplint → tegelbanden → marmer; Yamato hout → papieren wanden → wit boven donker hout → stenen voet → goud). `walls()`
  past dat toe op elke oproep zonder eigen materiaal (`st.L` = niveau, `st.civ`, gezet in `build()`); `wallDetails()` tekent
  de versiering enkel op grote blokken. `roof()` volgt het niveau (`o.level`, anders `st.L`): riet → pannen → leien/glazuur,
  vanaf 4 nokkam, acroteria, dubbele dakrand (pagode), getrapte kantelen, tegelband op de koepel; op 5 goud (vergulde koepel). Controleer nieuwe modellen met een overzicht van alle niveaus en het verschil per
  stap (render alle niveaus, meet het % gewijzigde pixels: < ±15% is te weinig). Die meting telt ook 'enkel groter' mee:
  bekijk de overzichten zelf en zorg voor nieuwe onderdelen per niveau (vb. wachttoren: houten post op palen → stenen voet
  met houten wachtkamer → steen, traptorentje, wachthuisje → mezekouwen, hoektorentjes → open bovenverdieping met vuurbaken,
  anker `glow`). Verhoog `VERSION` in `sprite3d.js`. Ankers die een model teruggeeft moeten altijd `[x, y, z]` zijn (geen
  `undefined`): mislukt een model in de werker, dan valt het spel stil terug op de 2D-tekening (test in `tests/game.test.js`).
  **Elke kant afwerken**: gebouwen draaien (`b.r`), dus de achterkanten (-x, -y) zijn even goed te zien als de voorkanten.
  `walls()` markeert zijn blok als gevel (`facade`, `p.fc`; `o.blank` = niet); `finishFacades(s0)` (aan het einde van `build()`)
  zet ramen met een vensterbank op elke kale gevel waar nog geen raam of deur zit en waar niets voor staat. `wallDetails()`
  versiert alle vier de kanten. Zet versiering die je met `s.win` (steekt altijd naar + uit) op een voorkant zet, ook op de
  achterkant: daar met een eigen blokje dat naar - uitsteekt (zie `back` in `persiaWonder`). Controleer met een blad per gebouw:
  rijen = niveaus, kolommen = de 4 richtingen (rot 0: links +y, rechts +x; 1: +x, -y; 2: -y, -x; 3: -x, +y).
  **Adelshof** (`court`, 1x1): paleis met portiek, rode loper, vaandels (`wallBanner`) en wachters; 2 hoektorens, balkon,
  wapenschild (`crest`) met kroontje, tuintje met fontein; 3 uitkijktoren met een grote gouden kroon (`crown()`, anker `glow`).
  **Gildehuis** (`guild`, 2x2): uitzondering op 'niveau 1 = hout en riet' (het is een gebouw van het Gildentijdperk): al op
  niveau 1 steen, trapgevel en pannen, zoals het getekende kaartje in het bouwmenu (`art.js` `guild`), want de speler vergelijkt
  die twee. Kaartjes in menu's en panelen (`buildingThumb` in `ui.js`) tonen eerst de getekende versie en daarna het echte 3D-gebouw van het volk
  (`nextThumb3d`: één voor één, enkel als `S3.busy()` false is).
  **Monument** (4x4): per volk een eigen wereldwonder (`WONDER` in `models3d.js`, rechtstreeks in `build()`, niet via `BIG`):
  `greekWonder` tempel met zuilengang, `egyptWonder` piramide (`pyramid()` = convex veelvlak, afgeknot + gouden top),
  `babylonWonder` ziggurat met hangende tuinen, `yamatoWonder` pagode (2/3/5 verdiepingen) met torii, `persiaWonder` koepelpaleis
  met minaretten en tuin; gedeeld plein `wonderPlaza`. Zonder volk: het oude plein met de obelisk (`monument` + `monumentYard`).
  De boerderij is ook 3D (akker met ruggen, graan, hek; de wieken van het molentje
  tekent `drawOverlay3d` via het anker `blades`).
  **Kameel en strijdwagen** zijn 3D-figuren (`figmodels.js`: `camel` = soort `k`, `chariot` = soort `w`; materiaal `fur` = vacht).
  Kameel: dromedaris in telgang, kleed in teamkleur met kwasten, zadel, zadeltassen, halster; ruiter `look: 'camel'` (hoofddoek)
  met speer en schild, zittend met `straddle` (breder). Strijdwagen: twee paarden met `span: true` (`horse()` tekent dan een kort
  dekkleed, buikriem, borstriem, jukkussen en pluim i.p.v. zadel en geeft `bit` terug voor de teugels), wagen met zespakige wielen en een menner
  `look: 'nemes'` met boog. Tekenen in `figures.js` (`camel`/`chariot`, schaal `C3D`/`K3D`), terugval de oude tekening; beide in `ATK_KINDS`.
  **Olifant en stormram** zijn 3D-figuren (`figmodels.js`: `elephant` = soort `e`, `ram` = soort `r`; materiaal `hide` in
  `render3d.js` = olifantenhuid met fijne rimpels). Olifant: kleed en kopkleed in teamkleur met goud, slagtanden, torentje met
  een boogschutter en een mahout (gewone `person` via `at()` = verschoven scène); lopen = één poot tegelijk, aanval
  (`E_HEAD_DZ`, `E_TRUNK`, `E_STOMP`). Ram: spaakwielen die draaien, dak van huiden, schilden en vaandel in teamkleur, stam aan
  kettingen met een ijzeren ramskop die zwaait bij een aanval (`RAM_X`). Tekenen: `FIG.elephant` (schaal `E3D`) en `A.ram(ctx,
  x, y, s, { team, walking, phase, attack })` → `FIG.ram3d`; zonder opties of als het beeld nog niet klaar is, de oude tekening.
  Beide staan in `ATK_KINDS` (aanvalsbeweging in de slag). Kaartjes in het menu (`thumb`) blijven getekend, zoals bij alle troepen.
  **Alles scherp bij inzoomen**: gebouwen (`S3.get(..., need)`), muren/torens (`S3.getWall(..., need)`), figuren, spullen en
  bomen gaan via `tiered()` (4 of 6 px per wereldpixel, sleutel `…@6`, geheugen `HI_BIG` in pixels, figuren hebben hun eigen deel `HI_FIG`; alles met anti-aliasing).
  Wat de laatste `HI_KEEP` ms getekend werd, wordt nooit weggegooid (anders verdringen beelden die samen in beeld staan elkaar
  eindeloos); is het geheugen vol, dan even geen nieuwe scherpe aanvragen (`full` per deel). `S3.stats()` toont de stand (console).
  **Resolutie van het canvas** (`Camera` in `iso.js`): tot de echte pixeldichtheid (`maxDpr` 3). `cam.quality` geldt terwijl de
  kaart beweegt, `cam.qStill` als ze stilstaat (`cam.moving()`); beide starten op 2 px per punt en `adaptQuality` (`town.js`)
  verhoogt of verlaagt ze apart (stilstaand pas lager onder ±26 beelden/s: scherp is daar belangrijker dan vlot). Getekende (2D) stukken die als afbeelding bewaard worden, krijgen ook een resolutie volgens
  de zoom: `A.buildingSprite(..., need)` en `spriteQ(need)` voor poortbogen en 2D-muren in `town.js`.
  **Aankleding in 3D** (`propmodels.js`, `S3.getProp(kind, v, need)`, tekenen met `A.prop3d(ctx, kind, v, x, y, s)`):
  spullen uit `towndress.js` (lantaarn, put, struik, bloemen, fruitboom, tonnen, kisten, hooi, kar, bank, houtstapel,
  vogelverschrikker, hekjes), rotsen (`A.rock`, `A.bush`, `A.broadleaf` proberen eerst 3D), goudaders, stronken, brandhout,
  bessenstruiken, alle 16 boomsoorten (`tree`, zelfde nummers als `nature.js`; zonder slagschaduw, die zit in de grondlaag)
  en het barbarenkamp (`campback` + `campfront`, de barbaren ertussen). Schaap en wild zijn 3D-figuren (`figmodels.js`, `beastmodels.js`,
  soort `s` en `b`). Planten: `plants` in `propmodels.js` (materialen `leaf`, `needle`, `crop`; akkers = weinig
  lange vormen met `crop`, nooit losse aren: veel te traag). Nieuwe aankleding: eerst een model in `propmodels.js`, de getekende versie blijft als terugval.
  Steengroeve en goudmijn gebruiken `rockShape` (gefacetteerde rotsen).
  Figuren in meerdere resoluties: `getFig(..., need)` (need = schermpixels per wereldpixel, `needOf` in `figures.js`) vraagt
  bij inzoomen een scherpe versie (`HI` = 4 of 6, sleutel `…@6`) en toont tot dan de beste die er is; wachtrij met voorrang
  (gewone eerst), hooguit `HI_FIG` pixels scherpe figuren in het geheugen (zie 'Figuren altijd scherp'). Figuren krijgen anti-aliasing (`aa`) in `render()`.
  `render3d.js` versnelt exact met rasters (`buildAccel`: schermvakken, zonrichting, 3D-raster voor omgevingsschaduw).
  Materialen voor figuren: `cloth`, `leather`, `mail` (maliën), `plain`/`metal`/`gold`, `fur` (vacht van paard en kameel).
  **Mensenmaat** (31/12, gevraagd: "de npc's en kamelen komen gewoon met hoofd boven het gebouw uit"): mensen en dieren staan op `MAN` (0,84, `gaits.js`) x hun model = ±0,39 hoog; `FIG_K`, de erven (`live`) en de
  lengte van een pas (`CYCLE`) volgen, enkel kaartjes (`thumb`) en de wereldkaart (`map: 1`) niet. Gebouwen: `storey.js`. Na elk ontwerp zoekt `raise()` in `build()` zelf hoe hoog het gelijkvloers moet zijn (deur en vrije hoogte onder een
  luifel ≥ `HEAD` 0,47): alles onder die hoogte rekt mee, wat erboven staat schuift enkel omhoog; losse kramen en hekjes krijgen hun eigen hoogte, daarna `doors()` voor de deurtjes van aanbouwen. **Nieuw model? Ontwerp gewoon zoals vroeger**, maar
  verpak losse spullen en beelden in `solid(fn)` (rekken niet uit) en een muurtje rond het erf in `low(fn)`. Lukt meten niet: `FLOOR` in `models3d.js`. Veranderen alle gebouwen (en niet de mensen of bomen)? Verhoog `BUILD_REV` in `sprite3d.js`. Tests: `tests/storey.test.js`.
  **Schaal** (model van een mens ±0,46 hoog): grote gebouwen torenen boven de stad uit
  via `TALL` in `models3d.js` (enkel de hoogte, `xf(s, k, dx, dy, kz)`; kathedraal 1,4, wereldwonder 1,75, Adelshof 1,2,
  stadscentrum 1,15). Figuren op een (geschaald) erf gaan via `figXf` en zijn dus altijd even groot als in het spel. `SPRITE_H` in
  `town.js` (hoogte voor voortgangsbalk en vastpakken) volgt mee.
  **Vlaggen**: 3D-vaandels met `mat.banner` (materiaal `banner` in `render3d.js`: stof met plooien, gouden boord, franje, embleem per
  volk `EMB`/`curEmb`; `flat` = beschilderd) op een spitse plaat (`bannerPlate`, `bannerCloth`, `wallBanner`). De wapperende 2D-vlag
  `A.flag(ctx, x, y, h, kleur, t, s, emb)` (`art.js`): zwaluwstaart met schaduw, boord en embleem (`A.civEmb(civ)`), bewaard per kleur,
  embleem, fase (24) en resolutie (`flagCloth`, `FLAGS`): goedkoop per beeld.
  **Lichaamsbouw = huid** (sinds 22/12, `Scene.skin(delen, materiaal, k, { clip, kc, shadow })` in `render3d.js`): mensen, paarden, olifant,
  kameel en schaap zijn geen losse bollen en kegels meer, maar delen die **vloeiend in elkaar overlopen** (afstandsveld met een zachte
  vereniging; `k` = breedte van de overgang, per deel te kiezen, `col` = eigen kleur per deel, `kc` = kleurovergang). Soorten delen: staaf
  `{ a, b, ra, rb, sc }`, ellipsoïde `{ c, r, ax }`, rok met plooien `{ pl: 1, … }` (`sq` = rechthoekig, kleed over een paard) en hangende doek
  `{ sh: 1, o, U, V, w0, w1, L, … }` (mantel, wapenrok). `clip` = snijvlakken: zo maak je een riem, zoom, laars of kleed die het lijf exact
  volgt = dezelfde delen iets dikker (`grow`) tussen twee vlakken (`over`/`strap` in `person`, `band` in `steed.js`). Schaduwen gebruiken de losse
  delen (onzichtbare vormen met `px`, `own` = nummer van hun huid). Wie een scène verpakt (`scl`, `at`, `xf`, `flip`) moet `skin` doorgeven
  (`mapSkin`, `mapClip`). **Paard** = `steed.js` (geraamte met schouder, elleboog, knie, heup, stifle, sprong, kogel; dijbeen en pijp buigen
  samen; vachtkleuren, manen, tuig, kleed `drape`, harnas `barded`). **Mens** = `person` in `figmodels.js`: kiel, mouwen, maliën en blote huid
  worden verzameld (`GB`) en op het einde als één huid getekend (`flushGarb`); laag per laag (kiel, maliën/harnas, wapenrok, gordel, mantel).
  Wapens zitten in de hand: de boog en het schild volgen de plaats waar de hand echt uitkomt (greep, armriem; test `tests/skin.test.js`).
  Materialen: `skin` (huid), `hair`, `coat` (paardenvacht), `wool` (stof met plooien), `drape` (stof met zoom en patroon), `steel`, `rings` (maliën),
  `timber`, `hide2`, `fleece`, `hides`. Patronen nooit op `u`/`v` van een bolle vorm (die verspringen): gebruik `vnoise3`/`relief` op `p`.
  Nieuwe figuur of verandering: bekijk een blad met alle richtingen en bewegingen, en meet de rendertijd (figuren mogen niet trager worden:
  zwaardvechter ±155 ms, ruiter ±390 ms op 6x in Node op deze container; vroeger 170 en 410).
  **Aanvallen**: figuren hebben de modus `atk` (8 beelden, beeld 0 = het moment van de slag of het schot): zwaard
  (`SWORD_ARM`/`SWORD_ROT`), speer en lans (`SPEAR_X`, stoten), boog (`BOW_DRAW`: pijl uit de koker, op de pees, spannen,
  loslaten), werpspeer, bijl; ruiters doen het op het paard. Geef `attack` (fase 0..1 in de cyclus) mee aan `A.person`,
  `A.horseman` of `FIG.uniqueUnit`; `modeOf` in `figures.js` kiest dan `atk`. De fase komt uit de laatste slag en de
  `rate` van de eenheid: in de belegering `u.at` (`siegeview.js`), in je gebied `u.at` en `u.wu` (`FieldView.swing`).
  Wie een doelwit heeft maar nog wacht, staat in de aanslag (`attackReady`). `hasAttackAnim` = welke eenheden dit kunnen.
  Bereken de fase altijd met `attackPhase(soort, ms sinds de slag, rate, ms tot de volgende slag)`: één beweging per slag. **Verschuif een figuur nooit naar haar doelwit** (gemeld 29/12: 'dubbele animatie');
  heeft een nieuwe eenheid geen eigen aanval, maak er dan een. Tests: `tests/attackanim.test.js` (elke eenheid).
- **Grond van de stad** (`town.js` + `groundhd.js`): `bakeGround` bereidt alles voor en maakt een tekenfunctie
  `paintGround(g, R, S)` (g in wereldcoördinaten op schaal S, R = uitsnede in wereldpixels). Daarmee wordt de grond één keer
  op `BAKE` gebakken (uitgezoomd); ingezoomd tekent `drawGroundHD` het zichtbare deel in stukken op schermresolutie
  (`HD_TIERS` 2–6 px per wereldpixel, cache `HDGround` met LRU, hooguit 2 nieuwe stukken per beeld, `hdPatterns` = fijne
  texturen per resolutie, `stone()` = één kassei/kinderkopje/stapsteen). De aankleding (`buildDress`) heeft ook `paint(g, R, S)`.
  Nieuwe grondversiering hoort in die tekenfuncties, op vaste (gehashte) plaatsen en met een uitsnede-test: geen Math.random
  of oplopende `rnd()`, anders verschillen de stukken. Lijsten één keer uitrekenen in `bakeGround` (zoals `grains`, `tuftHD`,
  `fineClumps`, `wildFlowers`, `rockList`) en in bulk tekenen (`GH.grassClumps`, `GH.flowers`: één pad per kleur).
  Reliëf: hoogte uit ruis, belicht van linksboven, zit in de bodemkleur (`HG`). Meren in de scherpe stukken: `lakeHD`
  zet het zachte diepte-beeld (`lakeImage().field`) per pixel om naar kleur (`lakeLUT`) en tekent golfjes in wereldcoördinaten.
- `public/js/town.js` / `world.js` — de twee canvas-weergaven; `fx.js` — dag/nacht, licht, deeltjes, wolken.
  **Rustige stad** (`town.calm`, knop `#calmBtn` in de rij rechts, enkel in de stad; `calmMode`/`renderCalmBtn` in `main.js`,
  localStorage `rvs-calm`): geen sfeerbeweging. In `drawFrame` is `calm` (nooit in `battleMode`) en `ta` = 0 de tijd voor water,
  bomen en vlaggen. Uit: dorpelingen (`walkers`, ook niet aan te tikken), soldaten thuis (`showSoldiers()`: enkel als ze gekozen
  zijn, bv. lang indrukken = leger), alles uit `wildlife.js` (de kudde staat er nog, stil), wolken, bewegend water, rook, vonken en stof, de bouwvakker op de steiger,
  draaiende wieken, wapperende vlaggen, bootjes (aan de steiger). Wel: vondsten en wie ze oogst, groepen in je gebied, gevechten,
  het barbarenkamp, overvallen, vuurwerk, licht en gloed. Nieuwe sfeerbeweging in de stad? Zet ze ook achter `this.calm`.
  `worldmap.js` bakt de wereldkaart (hoogteveld uit `worldgen.fieldAt`, kolom per kolom getekend, bossen, akkers, wegen). Het land loopt
  `PAD` tegels voorbij de kaart uit in zee; diep water is doorzichtig, `drawOcean` tekent de bewegende zee erachter en `bakeInfo.waves`
  (lijnen per diepte) zijn de golven aan de kust. Streekkleuren per volk (`BIOME`, enkel met `S3.lookCiv`). Bomen zijn verkleinde 3D-bomen
  (`tree3`); zijn die nog niet klaar (`bakeInfo.missing`), dan bakt `world.js` later één keer opnieuw op de achtergrond.
  `worldtown.js` = de steden en kampen op de wereldkaart, samengesteld uit de echte 3D-gebouwen (`mini(tw, need, size)` → één beeld met
  plaats voor vlag, rook en lichtjes; `camp()`), `null`/`false` zolang de beelden niet klaar zijn (dan de getekende versie).
  Een vijandelijk leger is altijd dezelfde stoet (`drawMarch`): de tekening mag nooit verraden wat het meeheeft.
- **Figuren altijd scherp** (`getFig` in `sprite3d.js`, gevraagd 22/12): de eerste werker is er enkel voor figuren, de laatste doet eerst
  gebouwen (`nextJob`); een gevraagde stap vraagt meteen de hele beweging in die richting. Is het juiste beeld nog niet scherp (`SHARP`), dan
  toont het spel een ander **scherp** beeld van dezelfde figuur (andere stap, spiegelbeeld, richting ernaast) en pas dan het wazige. `best()`
  neemt ook een scherpere versie die er al is. `setNeedScale` = altijd rekenen met de resolutie van de stilstaande kaart (anders vraagt elke
  veeg andere versies). Figuren buiten beeld worden niet getekend (`shown` in `drawFrame`), anders vragen ze voor niets beelden aan. De
  scherpe figuren van vorige keer worden na de start rustig voorgeladen (`sharpNow`). Tests: `tests/sharp.test.js`.
- **Slagveld in beeld** (`siegeview.js`): in een kamp of open veld zet `setBattle` `this.wild = { roads, camp }` vóór `setTown`; `bakeGround` tekent dan geen plein en enkel die wegen
  (nummers 0-3 = +y, -y, +x, -x). Wie op de muur sneuvelt, valt naar binnen (`fallen`, met een eigen diepte `dep`): laat nooit een lijk op de weergang liggen. Het bordje van een regiment
  komt uit `bannerSpot` (bij een echte soldaat, nooit in het lege midden). Puin: `paintRubble` (kleur per volk `RUB_TONE`).
  **3D-spullen** hiervoor (`propmodels.js`): `site` (v = grootte x 10 + stadium 0-3), `campruin`, `hut` (0-2), `boat` (v + 6 = van de kijker weg).
- **Tekst bij de muis** op de kaart (muur, poort): zet `this.modeTip`, dan komt hij bovenop alles (`drawModeTip`), niet in de grondlaag.
- **Gaten uitknippen** met `clip('evenodd')`: overlappende gaten heffen elkaar op. Gebruik `apart(holes)` (`world.js`). Waar een leger op zijn weg getekend wordt: altijd via `shownPart`
  (`roads.js`), ook het punt van een ontmoeting. Tests: `tests/battlegfx.test.js`.
- **Leven op het erf** (`yardlife.js` = wat ze doen, `yard.js` = tekenen; gevraagd 23/12: "laat de mannetjes naast de gebouwen animeren"): mensen en dieren op
  het erf zitten **niet** in het beeld van het gebouw. `K.fig`/`K.horse`/`K.camel`/`K.sheep`/`K.donkey` schrijven in `build()` enkel op wie waar staat
  (`scene.actors`; `still: true` = toch in het beeld, bv. de dragers van de draak; `build(..., baked = true)` = alles in het beeld). De werker maakt er met
  `planLife` een **draaiboek** van: per figuur een gesloten lus van stukken (`idle`, `talk`, `work`, `atk`, `graze`, `walk` met punten) over plekken die vrij zijn
  (`Yard`: raster uit de vormen van het gebouw; `see` = ziet de speler dit punt). De rol volgt uit de uitrusting (`roleOf`): schutters schieten op de dichtste
  schijf (`ev` = schoten, `tg` = doel) en halen hun pijlen, soldaten slaan op een pop of oefenen samen, één paard stapt rondjes (`findRing`) met de staljongen in het
  midden (`look`), ezels draaien de maalsteen, werklui halen iets op, volk praat om beurten (`gossip`) en maakt een ommetje. Het spel vraagt met `actorAt(a, t)`
  waar iedereen is: enkel uit de klok, geen Math.random. **Wat ervoor staat**: `render()` (`opts.life` → `cutFronts`) knipt per plek uit het beeld wat dichter bij de
  kijker ligt; `drawYard` tekent de figuur en dan dat stukje gebouw er weer over (`spr.life.f[q]`, `spr.front`). In Cache Storage staan gebouw en `front` in één PNG.
  Nieuwe figuur op een erf? Gewoon `K.fig(...)` in het model (z > 0: via `K.lift`), en pas `hasLife` aan als dat gebouw er vroeger geen had (test). Veranderen de
  draaiboeken? Verhoog `LIFE_REV` in `sprite3d.js`. `S3.setLazy` = deze figuren tellen niet mee voor `busy`; op een gsm links = spiegelbeeld.
  **Nooit schuiven**: `S3.prepare` vraagt per beweging alle 8 gewone beelden (blijven in de rij); wie zijn stappen nog niet heeft, blijft thuis (`clockOf` in `yard.js`) en vertrekt
  pas als zijn draaiboek hem daar laat staan. In `getFig` mag wie zich verplaatst hooguit één stap verschillen (anders de wazige juiste stap). Meet dit op een nagebootste gsm
  (welk beeld wordt gevraagd, welk getoond), niet enkel op een pc waar alles klaarstaat.
  Rustige stad: iedereen staat stil; in een slag (`battleMode`) is er niemand. Tests: `tests/yardlife.test.js`, `tests/yardwalk.test.js`.
- **Poorten en figuren** (`motion.js`): in het looprooster is een poorttegel `GATE`: enkel het midden (`GATE_U`) is open, de torens zijn vast. `gateUser`
  in `town.js` kijkt of er iemand door de poort komt (`willPass` op zijn weg, `inGate`): groepen, dorpelingen, wacht en soldaten thuis, oogsters,
  barbaren. Nieuwe soort wandelaar? Zet hem daar ook bij. `gateDepth` = tekenvolgorde (achter het poortgebouw tot je voor de torens staat).
- **Bomen in de wind**: spul `sway` (`propmodels.js`) = de boom in twee lagen naast elkaar in één beeld (`renderSway`): links stam, takken en vast
  blad, rechts het losse blad (materiaal met `w: 1`: om de andere tros of tak). `drawTree` laat enkel de rechterlaag overhellen. Nieuwe boom?
  Zet `w` op een deel van het blad, nooit op hout (`tests/trees.test.js`). Uitgezoomd of bij de wereldkaart: het gewone beeld `tree`.
- **Wegen op de wereldkaart** (`roads.js`, enkel beeld): `roadNetGen` legt wegen tussen steden en paden (`trail`) naar elk kamp en de heuvelstad (A* over
  de tegels, bestaande wegen zijn goedkoper, `wobble` = kronkels volgens de plaats). `crossPairs` = tot 3 wegen dwars door het midden, vóór de rest aangelegd (anders volgen ze de ringweg). Daarna elk paar steden, de dichtste eerst:
  `poor(a, b)` = geen weg of een omweg (> `DETOUR` 1,25 × de kortste begaanbare weg, bergpas mag) → een nieuwe weg (`NEW_ROAD`: eerst een die aansluit op wat er ligt, anders rechtdoor); idem een pad van
  elke stad naar kampen binnen `NEAR` tegels. `walk` = tussen twee plaatsen blijven legers op de weg (`OFF`: ernaast lopen telt 3 keer), dus de lijn van een leger ligt altijd op een getekende weg. `WorldView.marchWay` geeft de weg van een leger, `marchPos` de
  plaats op deel p van die weg. **De server weet hier niets van**: die rekent met de rechte lijn (reistijd, terugkeren, `interceptPlan`), de kaart
  zet hetzelfde deel (0..1) om naar de echte weg. Een onderschepping loopt over de weg van het vijandige leger (`cutRoute`, `lineFrac`). Een leger dat
  onderweg is, houdt zijn weg als er intussen een kamp verandert (`ways`). Tests: `tests/roads.test.js`.
  In de bergen snijdt `cutPasses` (`worldmap.js`) een pas uit het reliëf, is de weg lichter met een donkere rand, en loopt een stuk achter een kam door als stippellijn.
- **Lijnen van legers** (`routelanes.js`, enkel beeld): legers van dezelfde speler naar hetzelfde doel (`lineKey`) = één lijn (`linesNow`). Lijnen die een weg delen
  krijgen elk een strook (`assignLanes`; wie er al was, houdt de zijne) en elke speler een kleur (`lineColors`: vijand warm, clanlid koel, jij goud; ook het bolletje in
  'Onderweg' via `world.lineColor`). `marchAt` = `marchPos` + de strook: gebruik dat om een leger te tekenen of aan te tikken. Gekozen of aangewezen stad, leger of lijn
  (`focusLines`, `pickLine`) → de rest vervaagt. Bordjes 'wie → wie': `drawMarchTags`. Uitgezoomd liggen de stroken verder uit elkaar (`laneK`). Tests: `tests/lanes.test.js`.
- **Opstelplaats op het slagveld** (1/1, gevraagd met een foto: "veld om troepen te plaatsen is te klein"): `FB.margin` 13, `FB.campMargin` 12 (kamp), `FB.zone` 12 tegels diep; het bos is er gekapt. `groupPlan(regs, M, cx, cy, fx, fy, o)`
  met `o = { gap, row, max }` laat ruimte tussen de regimenten en maakt extra rijen als ze te breed worden (`zoneFront` = hoe breed de strook is). Bij een stad nooit opzij schuiven (`mid` = 0): dat gaf de aanvaller te veel voordeel.
  Tests: `tests/deployzone.test.js`, balans `tests/homebattle.test.js` en `wallimpact.test.js`.
- **Aanmelden** (1/1, `functions/lib/account.js`, migratie `0039` = `login_tries`): rem op het raden (`TRIES`: 8 per naam en adres, 40 per adres, 120 per naam, 8 voor het beheer, per kwartier), `POST /password` (wijzigen), `/logout/others`,
  `/admin/password` (beheer: nieuw wachtwoord voor wie het kwijt is, op `/admin.html`), en `sweep` (elk uur in de cron: verlopen sessies en pogingen weg). Venster `account` (`accountHtml`), menuknop Account. Nieuw wachtwoord ≥ `PASS_MIN` (8).
- **Accounts en titels** (sinds 29/12, migratie `0037`): een **account** (`accounts`: loginnaam, wachtwoord, titels) blijft bestaan, een **speler** (`players`, `account_id`) hoort bij één wereld en
  verdwijnt bij `/admin/reset`. Wis `accounts` en `seasons` dus **nooit**. De loginnaam blijft altijd dezelfde en is geheim voor anderen (enkel in `/titles` van de speler zelf); `players.name` = de naam in het spel, elk seizoen vrij te
  kiezen (niet de login van een ander, en omgekeerd). `/login` kent beide namen; speelt het account nog niet mee, dan `{ join: true }` zonder sessie → `askJoin` (main.js) → `/register` met dezelfde login (`playerName`, `townName`).
  Iemand herkennen over seizoenen heen = `accounts.login` (ook `civs:prev`), nooit `players.name`.
  **Titels** = `TITLES` in `public/shared/titles.js` (sleutel verandert nooit: ze staat in `accounts.titles` = `{ sleutel: { at, n, s } }`, gekozen = `accounts.title`). Drie wegen: (1) `battleTitles(rapport, bots)` na elke slag via
  `awardBattle` (`functions/lib/titles.js`; nieuwe soort slag? roep het daar ook op, met het **volledige** rapport), niet tegen bots of je eigen clan; (2) `stateTitles` bij elke `/state`: `stat` + `goal` = teller uit `players.stats` + `career`
  (alle seizoenen samen), of een test in `STATE`; (3) `SEASON_TITLES` = eerste plaats per statistiek van het seizoensoverzicht. `award` = één UPDATE per titel (`json_set`), dus nooit dubbel. Versnelde wereld (`TITLE_SPEED`, > 10x) = geen titels.
  **Legendarisch** (`legend: true`, groep `legend`, drempels in `TITLE_RULES.L`): uitzonderlijk moeilijk en overal goud: `isLegend` → `.ttl-tag.legend` achter een naam, gouden naambord op de kaart (`label(…, gold)`, `GOLD` in `world.js`),
  gouden melding. Bij de afsluiting: `seasonLegends`. Reken een nieuwe drempel eerst na met `resolveBattle` (haalbaar, maar nét). Verraad geeft geen titel (geen Judas): dat bestaat niet met vaste clans.
  **Per volk** (`civ`, `CIV_NAMES`, sleutel `v_<volk>_<deel>`, drempels in `TITLE_RULES.civ`): vier titels per volk (`hunt` = `terr.hunted`, geteld in `finishFight`; `army`; `battle` = uit het rapport met `civs`; `wonder`), enkel zolang je
  dat volk speelt. Ze mogen nooit van een ander volk afhangen (een rivaal kan je clanlid zijn). `civDone` = hoe ver je bent, ook voor de balkjes (de browser rekent dat zelf uit). Nieuw volk? Vul `CIV_NAMES` en `WONDERS` aan.
  `stateTitles` loopt op de server bij élke peiling: enkel tellers en niveaus lezen, nooit iets uitrekenen over het gebied (context.md §7 punt 202; test 'kost de server bijna niets').
  **Afsluiten** (`functions/lib/season.js`): `settleSeason` deelt één keer per wereld (`seasons.world_key`, `world.settled_at`) de seizoenstitels uit, telt `stats` bij `career` en bewaart de eindstand in `seasons` (erelijst). Het loopt bij het
  eerste verzoek of de cron na het einde, bij `/admin/end`, en altijd in `/admin/reset` **vóór** er iets gewist wordt; korter dan `SEASON_MIN_MS` (3 dagen) of één speler = geen seizoen. `standings` = ook `/leaderboard`.
  Browser: `titlesui.js` (venster, `titleTag` = titel achter een naam, kaartje in het stadsoverzicht), `withTitle` op het naambord (`drawTownLabel`, derde regel), `titleNews` + `#badgeTitles`. Beheer: 'Titel geven' (`/admin/title`). Tests: `tests/titles.test.js`.
- **Bewegen** (enkel beeld, `motion.js` + `gaits.js`): `gaits.js` = hoe benen bewegen en hoe ver een pas is (gedeeld met de 3D-modellen, zodat
  de voet op de grond blijft staan). `Mover` telt de afgelegde weg → fase, lopen of rennen, draaien per achtste; geef nooit zelf een
  fase uit de klok aan iemand die zich verplaatst. `WalkGrid`/`townGrid` = routes rond gebouwen, water en muren (`this.walkGrid()` in `town.js`),
  `Squad` = een groep die achter elkaar stapt. De regels (wanneer een groep aankomt) blijven in `sim.js`. Tests: `tests/motion.test.js`.
- **Dieren en sfeer** (sinds 25/12, enkel beeld, enkel in deze browser, `Math.random` mag): `wildlife.js` = wat ze doen (`Wildlife` in de stad en op het slagveld, `SeaLife` op de
  wereldkaart, `Sky` = zwermen en roofvogels), `FAUNA[volk]` = welke vogels, eenden en schapen bij welk volk. Tekenen: `wings.js` = alles wat vliegt, rechtstreeks in vlakken in de projectie van de
  kaart (`BIRDS` = maten en kleuren per soort, `MOTHS` vlinders; geen bewaarde beelden, dus gratis voor een gsm), `critters3d.js` = 3D-dieren (spul `critter`, v = soort x 64 + houding x 8 +
  richting: eenden, zwaan, steltlopers, haas) en de schapen (figuur `s`: `sheepScene`, `L.look` 'ram'/'lamb', houdingen `graze` en `lie`; vachten in `FLEECE` in `figures.js`).
  `S3.getCritter`: na al het andere, telt niet mee voor `busy`, op een gsm meteen in één maat. Dieren op de grond gaan als `kind: 'x'` in de tekenvolgorde (`items`), wat vliegt via `drawAir`, vuurvliegjes
  na het donker maken (`drawNight`). Slag: enkel raven, vlinders, blaadjes en water. `startle(x, y)` (bij elke tik) jaagt wie dichtbij zit op. Nieuwe stad of ander volk: `lifeNew` → `reset`.
  Nieuw dier? Hou de lijsten begrensd en laat `tests/wildlife.test.js` (tien minuten per volk) meelopen; veranderen de modellen, geef ze dan een ander soortnummer of `look` (de sleutel in de cache).
- **Golven** (`water.js`, `contour.js`): `contour.js` `trace` = hoogtelijnen als doorlopende lijnen (laag ligt rechts). Meer: `drawWater` = windvlagen + twee lagen rimpels (`surfTile`, naadloze tegels, `surfFill`)
  over het wateroppervlak (`comps[].fill`), golflijnen van diep naar de kant (`crest`), en water dat op het zand spoelt (`drawLapping`, `comps[].shore`); `dike` houdt alles weg van een weg op een dijk.
  Riet zit niet in de grond maar wordt erbovenop getekend en wuift (`drawReeds`, `this.reeds`). Zee: `drawOcean` + `drawSurf` (`worldmap.js`). Op een gsm (`low`) één laag en weinig lijnen: het vullen
  van pixels weegt daar het zwaarst (gemeten: 12 → 4 ms per beeld zonder GPU).
- `battlefx.js` (stof, rook, brokstukken, pijlen in de grond, schudden),
  `mist.js` (nevel over wat je niet verkende en aan de rand; `light` = lichte nevel rond een slagveld).
  Teken nooit `A.box` met textuur per beeld (duur): cache als afbeelding zoals `drawWallPiece`/`gatePart`.
- `public/js/ui.js` — HTML-sjablonen (`gainsHtml` = wat een niveau hoger oplevert: rekent de stad uit met het gebouw +1 niveau;
  nieuwe effecten van gebouwen daar ook tonen; `unlocksHtml` = 'Nieuw in het …' bij het stadscentrum: nieuwe gebouwen en
  eenheden met plaatje + wat er verder verandert, uit de regels berekend — nieuw effect per tijdperk? Zet het daar ook bij;
  `boostHtml` = molen en gildehuis 'Werkt vanzelf' met de opbrengst per uur, de stad met en zonder het gebouw uitgerekend;
  in het bouwmenu krijgt een gebouw van een later tijdperk een label `agetag`, bv. 'Kroontijd'); `icons.js` — SVG-iconen (gebruik deze, geen emoji); `main.js` — spelverloop in de browser.
- **Tabbladen onderaan de stad** (`#buildwrap`): Bouwen, Mijn leger, Bouwadvies (`app.bbTab`, onthouden; tijdens bouwen/muren
  altijd Bouwen: `bbTabNow`). Zelfde strook (`#buildbar`), ander inhoud: `buildBarHtml`, `armyBarHtml` (totaal met thuis/weg, dan
  `awayArmies`: een kaartje per leger dat niet thuis is met de knop om het terug te halen (`turnback`, `recall`, `hillRecall`,
  `fieldHome`) en tik = `armyGo` (tonen waar); daarna `armySummary`: per soort thuis / in je gebied / onderweg of bij een
  bondgenoot / in opleiding; `awayArmies` vult ook de kaart Leger in het stadsoverzicht) en `adviceBarHtml` (bouwers + `upgradeAdvice`: wat in dit
  tijdperk nog verbeterd kan worden, per soort en niveau gebundeld, wat nu kan eerst; daarna `newBuildAdvice`: gebouwen die je in
  dit tijdperk mag zetten maar nog helemaal niet hebt, bv. het havenhuis, label 'nieuw', tik = `place` zoals in het bouwmenu;
  `adviceReady` = getal op het tabblad, beide samen).
  Tik op een voorstel of lopende bouw = `adviceGo` → `focusBuilding` (camera erheen, gebouw kiezen, paneel open; een gebundelde
  kaart toont bij elke tik het volgende gebouw). Smalle gsm: korte namen (Leger, Advies); met troepen gekozen enkel iconen.

## Snelheid (laden en tekenen) — hou dit zo

- **De klok van de server** (30/12, 'het bewoog in stoten'): `app.now()` = `Date.now() + clock.offset` (`api.js`). `syncClock(now, sent, got)` loopt bij **elk** antwoord met `now` en houdt het snelste; bereken het verschil nooit zelf bij het
  verwerken (na het laden is dat seconden te laat). Loopt de klok meer dan `FB.delay` achter, dan is de server verder dan het scherm en springt een live slag bij elke peiling. In een slag: `agrees` (`battleview.js`) vergelijkt de stand van de
  server met wat de browser op die tik toonde (`stateSum`, bevelen in `known`) en doet dan niets; nieuw veld in de toestand dat het verloop bepaalt? Zet het in `stateSum`. `rev` = een ouder antwoord dat later aankomt, telt niet. Tests: `tests/battleclock.test.js`.
  Het einde: `apply` → `take` (de stand) en altijd `finish` (de uitslag, ook als `take` mislukt of de uitslag nog `pending` is). Geef een eigenschap nooit de naam van een functie van dezelfde klasse (`tests/battleend.test.js` kijkt dat na).
- **Foutpagina's van Cloudflare** (te veel rekentijd/verzoeken, geen JSON): `api.js` probeert GET-verzoeken en het aanmelden
  vanzelf opnieuw (600 ms, 1,8 s) en toont anders "De server is even overbelast" (geen "Ongeldig antwoord").
- **Laden**: `index.html` vraagt alle modules tegelijk (`<link rel="modulepreload">`) en start `/info` + `/state` al vóór de
  scripts binnen zijn (`window.__boot`, `api.js` `early()`). Nieuwe module (of een die wegvalt)? Pas de lijst in
  `index.html` aan; een test controleert dat ze klopt met de imports van `main.js`.
- **3D-beelden** (`sprite3d.js`): de werker maakt het beeld af (rand rond figuren, `ImageBitmap`) en bewaart het zelf in
  Cache Storage; de hoofdthread kopieert of codeert niets. Welke beelden gebruikt werden, staat in localStorage
  (`rvs-3d-used-…`); bij de start worden die samen uit de cache gehaald (`S3.preloaded`, `main.js` wacht max. 2,5 s).
  Een figuur zonder klaar beeld toont een ander beeld van dezelfde figuur. `S3.busy()` = er wordt nog gewoon 3D geladen.
  Een sprite kan dus een canvas of een `ImageBitmap` zijn: gebruik `.cv` enkel als bron voor `drawImage`.
- **Beeldkwaliteit** (`adaptQuality` in `town.js`): beelden tijdens het laden (`S3.busy()`, grondstukken, open venster)
  tellen niet mee; traag = < ±40 beelden/s én veel tekentijd (`workMs`); gaat het vlot, dan gaat de resolutie terug omhoog.
- **Hooguit ±60 beelden per seconde** (`FX.Pacer` in `main.js` en `battleview.js`): Chrome op Android tekent anders op 90/120 Hz
  (Safari op de iPhone begrenst zelf). Android (`FX.ANDROID`) krijgt altijd de lichte instellingen (`LOW_POWER`, ook liggend;
  `WEAK` in `groundhd.js`, `LOW` in `sprite3d.js`). Het stads- en wereldcanvas zijn ondoorzichtig (`alpha: false`).
  `adaptQuality` verlaagt op een aanraakscherm de resolutie al onder ±33 beelden/s (daar remt meestal de GPU).
- **Geen `backdrop-filter`** op iets dat altijd boven de spelkaart ligt (de kaart verandert elk beeld). Achter een open
  venster tekent de stad 5 keer per seconde.
- **Schuiven en zoomen op een gsm** (gemeten met een video van de gebruiker op Android: ±40 bps met haperingen van 150-270 ms;
  oorzaak = nieuwe scherpe grondstukken, aan één stuk 200-360 ms op een 4x vertraagde proef-gsm): op een aanraakscherm
  (`GH.SMALL`) zijn de stukken half zo breed (`HD_TIERS`, kost evenredig met de oppervlakte), maakt `drawGroundHD` geen nieuwe
  stukken zolang de kaart beweegt en tot 250 ms erna (`cam.movedAt` in `iso.js`), daarna één per beeld; tijdens het knijpen
  wisselt de resolutie niet (`lock` in `HDGround.draw`), en bij een wissel blijven de stukken van de vorige resolutie zichtbaar
  tot de nieuwe klaar zijn (`prev`). Scherpere 3D-versies worden tijdens een gebaar niet aangevraagd (`S3.setHold`, vervalt na
  400 ms). De wereldkaart bakt niet zolang de speler iets aanraakt (`lastInput()` in `iso.js`) en heeft meer pauzes (ook
  `putImageData` in stroken). Meten: zie `context.md` › Testen (Pixel 7-emulatie, CPU 4x, aanraakgebaren via CDP
  `Input.dispatchTouchEvent`). Let op: in de container (geen GPU) kost het vullen van pixels ±100 ms per beeld; kijk naar de
  JS-tijd (`town.workMs`) en de tijd per grondstuk, niet naar de beeldsnelheid.
- **Een gsm maakt zo weinig mogelijk 3D-beelden** (gemeten 23/12 na de melding "op mijn Android-gsm loopt alles minder vlot"): elk beeld kost een
  werker 25-120 ms (gsm ±4x), en door de 8 richtingen, de erven en de scherpe versies was het aantal per stad van 440 naar 3300+ gegroeid: minutenlang
  drie volle kernen, warm toestel, haperen. Regels in `sprite3d.js` als `LOW`: links = spiegelbeeld van rechts (`LEFT`, 5 richtingen), tussenstap 3 in
  `HI`, meteen de scherpe versie (`direct`) in plaats van eerst de gewone, hooguit 2 beeldpunten per punt (`setNeedScale` in `drawFrame`), 2 uitzichten per
  beroep (`skinOf` in `town.js`), extraatjes van een erf (`isCalm`: voorrang tussen 0 en 1) door één werker met rust ertussen. **Nieuwe figuur, houding,
  richting of kleurvariant? Tel hoeveel beelden dat geeft** (uitzichten x houdingen x 5 richtingen x 8 stappen) en kijk of `S3.stats().pending` na het
  laden naar 0 gaat en daar blijft, ook ingezoomd en in een slag; `figFull`/`full` mag niet blijven staan (dan verdringen beelden elkaar eindeloos).
- **Niets tekenen buiten beeld**: `onScr(x, y, b, h)` in `town.js` (en vanzelf in `A.prop3d`). `inView`/`viewRect()` heeft een ruime rand: goed om beelden op
  tijd te vragen, niet om te tekenen. Beelden van bomen één keer per soort per beeld opzoeken (`treeImgs`); sleutels van beelden bewaren (`Outfit.key`, `at`),
  nooit per figuur per beeld teksten plakken; `save`/`restore` vermijden in wat honderden keren per beeld gebeurt.
- **Scherpe grondstukken**: `lakeHD` (`water.js`) rekent pixel per pixel, enkel in het vak rond de natte tegels (`wet`) van dat stuk.
- **Werk bij het opstarten uitstellen**: miniaturen (`lazyThumb` in `ui.js`: eerst een leeg plaatje, de tekening volgt op de
  achtergrond en vervangt alle `<img>` met dat adres), 2D-bomen pas als terugval (`treeSpr`), scherpe grondstukken pas na
  1,2 s en tijdens slepen hooguit één per 3 beelden (`maxNew`). De wereldkaart wordt 6 s na de start op de achtergrond
  gebakken (`bakeWorldGen` in `worldmap.js` = generator met `yield`; houd stappen zonder `yield` onder ±50 ms).
- Duizenden kleine vormen: in één pad (zoals de korrels in het gras), niet elk met een eigen `fill`/`fillRect`.
- Meten: zie `context.md` › Testen (scripts met Playwright, gsm = CPU 4x trager + 4G). De container heeft 4 kernen: dan
  staat `FX.LOW_POWER` aan; boots een pc na met `hardwareConcurrency` = 8.

## Android-app

- `android/` is een 'Trusted Web Activity': de app opent https://rijken-van-de-vallei.pages.dev volledig scherm in Chrome
  (valt terug op een WebView als Chrome ontbreekt). Spelupdates komen dus vanzelf; de APK opnieuw bouwen hoeft enkel
  bij een nieuwe naam, icoon of instelling.
- Bouwen: `android/build-apk.sh` (JDK 17+, Gradle, Android SDK met platform 35 + build-tools 35 in `ANDROID_HOME`).
  Het zet de APK in `public/rijken-van-de-vallei.apk` (downloadlink in de hulp en op het aanmeldscherm).
- De sleutel `android/keystore/rijken.jks` staat niet in git. Een nieuwe sleutel = de oude app eerst verwijderen en
  de nieuwe SHA-256-vingerafdruk (die het script toont) toevoegen in `public/.well-known/assetlinks.json`;
  zonder geldige vingerafdruk toont de app een adresbalk. Verhoog `versionCode` in `android/app/build.gradle` bij een update.
- Wachtwoord van de sleutel: `RVDV_KEYSTORE_PASS` of `android/keystore/wachtwoord.txt` (nooit in git, geen standaardwaarde).
  Een nieuwe sleutel krijgt vanzelf een sterk willekeurig wachtwoord.
- `tests/apk.test.js` controleert de APK bij elke `npm test` (dus vóór elke deploy): de v2-handtekening klopt over het hele
  bestand, het certificaat staat in `assetlinks.json`, en er zit niets in buiten de schil (geen `lib/`, `assets/`, extra dex).
  Een aangepaste of anders ondertekende APK raakt zo nooit online.

## Beveiliging

- `public/_headers` zet een strenge Content-Security-Policy (enkel eigen scripts, geen frames, geen andere servers behalve
  Google Fonts) en andere headers. Inline `<script>` in de HTML mag enkel met zijn sha256-hash in `script-src`;
  `tests/headers.test.js` zegt welke hash erbij moet als je er een aanpast. Geen `onclick=` e.d. in HTML, geen `eval`.
- Tekst van spelers (namen, chat, clannamen) altijd via `esc()` in HTML; de server haalt `<>` en stuurtekens uit stads- en clannamen.

## Ontwerpregels

- Het spel moet werken op **pc (hoofdgebruik, browser) én gsm**, rechtop én liggend. Test 1440×900, 390×844 en 915×412.
  Liggend (`@media (orientation: landscape) and (max-height: 540px)` in `style.css`): menu als kolom links, dunne balk
  bovenaan, detailpaneel schuift van rechts in. Op gsm/tablet heeft het schuifpaneel bovenaan een sluitknop (`SHEET_CLOSE` in
  `main.js`, vooraan in de inhoud van `renderPanel`; breed pijltje omlaag, liggend naar rechts; ook vegen): `closeSheet()` sluit
  het en laat daarna de keuze los. Op pc verborgen. Het bouwmenu (`#buildwrap`) kan overal ingeklapt worden (`app.bbMin`).
- Grafisch: warme middeleeuwse stijl (perkament, hout, goud). Nieuwe gebouwen/eenheden tekenen in `art.js` in dezelfde stijl.
- De server controleert elke actie opnieuw; vertrouw nooit invoer uit de browser.

## Lokaal testen

```bash
npm install
cp .dev.vars.example .dev.vars   # ADMIN_KEY=verander-mij
npm run db:init:local
npm run dev                      # http://localhost:8788  (beheer: /admin.html)
npm test
```

Maak via `/admin.html` een testwereld met bv. snelheid 100 en 0,1 uur vrede per speler.
Playwright en Chromium zijn in cloudsessies voorgeïnstalleerd: maak screenshots om grafische wijzigingen te controleren.
