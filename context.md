# context.md — werkgeheugen voor Claude

Lees dit samen met `CLAUDE.md` (daar staan de werkwijze, de limieten en "waar staat wat" per bestand).
Dit bestand vat samen **wat het spel is, hoe het nu werkt, wat de gebruiker belangrijk vindt en wat er al gebouwd is**,
zodat een nieuwe sessie meteen verder kan. Werk het bij als je iets belangrijks verandert.

---

## 1. Het spel in het kort

**Rijken van de Vallei** is een isometrisch browser-strategiespel in de stijl van Age of Empires, voor een kleine
vriendengroep. Live op https://rijken-van-de-vallei.pages.dev (Cloudflare Pages + Pages Functions + D1, gratis plan).

- Een **seizoen** heeft **geen einde** (sinds 2/12, gevraagd: "verwijder de balk 'Oorlog! nog …' en de functie dat het spel
  eindigt na die tijd; het spel gaat gewoon door, het einde wordt later bepaald"): `phaseOf` = enkel `lobby`/`war`,
  `worldTimes` zonder `warEnd`, geen bevriezing van de tijd meer (`gameTime` is weg), geen 'Eindstand' of 'seizoen afgelopen',
  `world.war_ms` wordt niet meer gebruikt (kolom blijft, NOT NULL; nieuwe werelden krijgen 0). Bovenaan staat enkel nog
  'Start over …' (lobby) of 'Vrede · nog …' (je eigen vrede); daarna geen balk. Het spel stopt enkel als een clan 4 relikwieën
  heeft of als de spelleider het seizoen afsluit zonder winnaar (`/admin/end`, zie §7 punt 147; december 2026 eindigde zo op 21/12). **Vrede is per speler**: de eerste
  24 uur na zijn start (`world.prep_ms`; wie zich vóór de start inschreef: vanaf de start) kan niemand hem aanvallen en
  kan hij zelf geen spelers aanvallen. Daarna kan iedereen eender wanneer aanvallen. Rovers en barbaren altijd.
  (Vroeger: 3 weken vrede voor iedereen + 1 oorlogsweek; migratie `0004` zette het lopende seizoen om, zelfde einddatum.)
- Spelers worden automatisch in **teams** gekoppeld (standaard 2 per team, tot 8 teams). Bondgenoten starten naast
  elkaar, kunnen elkaar troepen (versterking) en grondstoffen (karavanen via de markt) sturen en chatten.
  Daarna kan je **van clan wisselen** (verlaten, toetreding vragen, uitgenodigd worden; max. 4 leden), **privéberichten** sturen
  en een bondgenoot **verraden** (aanvallen terwijl hij nog in je clan zit). Zie §7 punt 61.
- Twee weergaven: **je stad** (met je eigen gebied eromheen) en de **wereldkaart** (56×56, steden + roverskampen).
- Een wereld wordt beheerd via `/admin.html` (sleutel `ADMIN_KEY`): starten, snelheid (`speed`), duur, teamgrootte.

## 2. Wat de gebruiker wil (voorkeuren)

- **Alles in het Nederlands** (Vlaams getint). Antwoord ook in het Nederlands, kort en duidelijk.
- Werkt op **pc (hoofdgebruik)** én **gsm, rechtop en liggend**. Test 1440×900, 390×844 en 915×412.
- **Warme middeleeuwse stijl**, zo grafisch mogelijk (richting Age of Empires II), alles procedureel getekend.
- Hij test op zijn gsm en stuurt screenshots/video's met feedback. Hij wil dat het **vlot** loopt (geen verspringende
  troepen, geen lag) en dat bediening **zoals in AoE** werkt.
- Hij speelt met vrienden: balans moet leuk zijn, barbarenkampen rond je stad moeten **vrij makkelijk** zijn.
- Hij verwacht dat alles meteen live staat na de wijziging (push = live, zie §4).
- **Bots spelen eerlijk** (10/12): ze weten niet wat er in een andere stad staat (vooral niet of het leger thuis is) en vallen aan
  op een willekeurig moment waarop ze zich zelf sterk voelen, niet enkel als ze berekenen dat ze winnen.
- **Muren** (15/12): zonder rammen of katapulten raak je moeilijk door een muur. Een muur wordt **enkel beschadigd als de verdediger
  verliest**; wint hij, dan blijft ze heel (ook als er rammen tegen sloegen).

## 3. Spelregels en balans (huidige stand)

Alle getallen staan in `public/shared/rules.js`; dit is een samenvatting.

**Economie**
- Grondstoffen: voedsel, hout, steen, goud. Start: 300/300/150/100, 6 dorpelingen (3 voedsel, 3 hout).
- Dorpelingen werken op **werkplekken** (stadscentrum + boerderij/houthakkerskamp/steengroeve/goudmijn per niveau), of als
  **vissers** op de bootjes van het havenhuis (vanaf het Brons, aan de vijver; sneller voedsel dan de boerderij).
  Opslag (stadscentrum + opslagplaats) begrenst je voorraad; een deel is verborgen voor plunderaars.
- **5 tijdperken** (gevraagd: "5 tijdperken met namen, upgrades per tijdperk en een paar nieuwe gebouwen"):
  Vuursteen → Brons → IJzer → **Gilden** → **Kroon** (stadscentrum verbeteren; IJzer = kasteel). Vroeger was Kroon het 4e;
  wie in tijdperk 4 zat, ziet nu "Gilden". Een actieve speler haalt de Kroon rond dag 11–16 van 28.
- **Niveau N vraagt tijdperk N** (`levelAge`): bijna alle gebouwen gaan tot niveau 5 (vroeger 3). Uitzondering: de Academie
  (`levelAges` [3, 4, 5]). Niveaus 4–5 zijn zichtbaar (vaandels, gouden piek en voetband; huizen een aanbouw en een torentje).
- **Bouwers**: 2 tegelijk, 3 vanaf het IJzertijdperk, +1 met een bouwloods (`maxBuilds`); de bouwloods bouwt ook 5%/niveau sneller (`buildTime`).
- **Groottes**: stadscentrum, kazerne, schietbaan, stal, markt, belegwerkplaats, Academie, gildehuis, bouwloods en Adelshof 2x2;
  kathedraal en monument 3x3; de rest 1x1 (zie 66 en 103).
- **Gebouwen**: stadscentrum, huis, boerderij, houthakkerskamp, steengroeve, goudmijn, opslagplaats, kazerne, stadsmuur
  (tijdperk 1); schietbaan, stal, smidse, markt, wachttoren, **molen** (+5% voedsel/niv.), belegwerkplaats met stormram (sinds 27/12, vroeger 3) (2); **Academie** (3);
  **kathedraal** (trouw +1/u per niveau, 600 punten/niv., traint **priesters**), **gildehuis** (+3% alles/niv.), **bouwloods** (4); **Adelshof**
  (edelmannen), monument (+0,5 trouw/u per niveau) (5; kathedraal en monument wisselden van tijdperk op 22/12, §7 punt 154). Productiebonussen: `boost()` in `sim.js`. Molen en gildehuis werken **vanzelf** (je maakt er niets;
  de bonus geldt voor dorpelingen in de stad en vissers, niet voor oogsten in je gebied).
- **Wat het Kroontijdperk (5) brengt** t.o.v. Gilden (4): Adelshof + edelman, monument, niveau 5 voor bijna alle gebouwen,
  Academie niveau 3 (derde rij onderzoek), productie ×1,3 → ×1,4, +10 bevolking en +3000 opslag (stadscentrum), buit ×3,5 → ×4,
  vondsten groter, +50 basisverdediging, +2520 punten. **Geen** extra bouwgrond (`MAX_RING` = 3 is al bereikt in tijdperk 4).
  Nadeel: barbarenkamp (2 + 2×tijdperk) en overvallen (3 + 2,5×tijdperk) groeien mee.
- **Smidse**: +5% aanval/verdediging per niveau én het uitzicht van alle soldaten (`gearOf`: leer en brons, ijzer en maliën
  vanaf niveau 3, plaatharnas op 5).
- **Academie** (gevraagd: "onderzoek naar betere wapens, zichtbaar per upgrade"): `TECHS` in `rules.js`, 4 soorten
  (voetvolk, schutters, ruiterij, stad) × 3 rijen. Geen ruwe kracht maar vaardigheden: schildmuur, krijgsdrill, strijdkreet,
  vuurpijlen, taxusboog, pijlenregen, hoefijzers, lansen, flankrit, kokende pek, torenkruisbogen, ijzerbeslag. Eén onderzoek
  tegelijk (`s.research`, klaar in `advance()`), voorgoed (`s.tech`). Werkt in de live slag (`st.tk`, `TK()` in
  `fieldbattle.js`) en als kleine bonus in de automatische slag (`auto` → `techMods` in `battle.js`). Elk onderzoek voor de
  strijd doet iets in **beide** soorten slag, en in de Academie staat bij elk wat (`live`, `autoTxt`, `note` in `TECHS`; een
  test controleert dat de percentages in `autoTxt` kloppen met `auto`). Automatisch geldt een bonus voor aanvaller én
  verdediger (sinds 19/12, zie §7 punt 143), niet voor belegeringstuig, priesters en edelmannen. Zichtbaar: `troops.js`
  (groot schild, gouden pluim, vuurpijlen, lange boog, kleed, lans, ...) en de Academie zelf (variant = afgewerkte soorten).
  Soort **Handel** (2 rijen, zie §7 punt 117): Grote karren en Ossenwagens, elk +50% per karavaan (`ship`, `shipMax` in `rules.js`).
- **Edelman, trouw en vazallen** (gevraagd: "edelmannen zoals Tribal Wars, maar toegankelijk; ook bij andere spelers"):
  edelmannen in het Adelshof (2 op niveau 1, 3 vanaf niveau 2, één tegelijk in opleiding; kost 4000 voedsel, 3000 hout, 2000 steen,
  5000 goud = 14.000, sinds 17/12, zie §7 punt 136). Trouw 0–100 (`s.loy`, herstelt 2/u +
  kathedraal 1/u per niveau + monument 0,5/u per niveau; max. 7,5/u; niet zolang je vazal bent; na een bevrijding meteen 100 + 24 u
  schild). Sinds 3/12 (zie §7 punt 84): eerste edelman op volle trouw −50, daarna −30 (−35 met Adelshof 3). Een vazal is na **3 dagen**
  vanzelf vrij (punt 86). Sinds 6/12 (punt 96): na elke edelman die de trouw verlaagt **12 uur onrust** (geen herstel; `s.unrest`).
  **Zolang de trouw onder 100 staat, traint de stad haar leger op 70%** (sinds 22/12, §7 punt 149; dorpelingen niet).
  **Eén edelman per aanval** (sinds 17/12, §7 punt 139, gevraagd): een aanval verlaagt de trouw één keer; verder verlagen = een aparte
  aanval. Een trouwe stad onderwerpen = 3 gewonnen aanvallen met een edelman (100 → 50 → 20/15 → 0).
- **Katapult** (belegwerkplaats, na het onderzoek Katapult in de Academie, soort Belegering; daarna Brandende projectielen):
  320 hout, 80 steen, 160 goud, 3 bevolking, heel traag (wereldkaart 4, slag 0,5 tegel/s). Schiet van **10 tegels** op muren, poorten
  en torens (sinds 30/11, gevraagd: "katapulten moeten van ver muren kunnen beschadigen zonder zelf op afstand geraakt te worden"):
  verder dan schutters (4,4, taxusboog 5,4; sinds 6/12 ook op de muur) en torens (6/6,5/7/7,5/8 per niveau, +1 met torenkruisbogen).
  Hij houdt zelf afstand (nooit dichter dan 8,4 tegels bij het dichtste muurstuk); op soldaten schiet hij `CATAPULT.men` (6) ver.
  Sinds 6/12 is elke katapult (en ram, stenenwerper) in een live slag een eigen regiment. Vuur: ×1,5 schade aan muren/torens + vlammen rond de inslag (35%). Verdedigers houden hem enkel tegen met een uitval.
  Gemeten (3 katapulten + 20 zwaard + 6 boog tegen een stenen muur, torens, taxusboog en torenkruisbogen, 3 richtingen): eerste bres
  na ±20-24 s (met vuur ±13-17 s; 6 katapulten alleen ±9-13 s), geen enkele katapult geraakt vóór de bres (vroeger ±26 s mét
  verliezen; 3 rammen ±31 s). Automatische slag: telt als 2 rammen tegen muren, en wie wint, verliest maar 40% zoveel katapulten.
- **Priester** (kathedraal, Gildentijd, 100 voedsel + 180 goud, 1 bevolking, hp 45, vecht amper): live slag = regimenten binnen 5 tegels
  van een priester verliezen 40% minder moed, vluchten pas onder 15% (anders 30%) en herstellen 2× sneller; automatische slag = één
  priester per 15 soldaten geeft tot +10% kracht en neemt de angst voor olifanten weg. Gemeten (15 proefslagen, 38 tegen 42, computer
  tegen computer): de aanvaller sloeg 41 keer op de vlucht zonder en 26 keer met 3 priesters, ±50% van de tijd bij een priester.
  Sinds 17/12 (§7 punt 137): één priester per **30** soldaten geeft tot **+15%** (was 15 en +10%); edelmannen tellen niet als soldaat.
  Sinds 23/12 (§7 punt 166): elke priester loopt apart en wie wint, krijgt per overlevende priester 2,5% (alles op zijn best 5%) van zijn gesneuvelden
  terug, hooguit 4 priesters tellen (max. 20%).
  **Edelmannen blijven achter de linies** (sinds 17/12, punt 137): ze vechten niet mee (niet in de kracht, niet op het slagveld),
  wint het leger dan leven ze allemaal, verliest het dan sneuvelen ze allemaal.
  Een gewonnen aanval met een edelman (`applyNobles` in `functions/lib/vassal.js`): op een stad met volle trouw −50, anders
  −30/−35, **één keer per aanval** (`LOYALTY.perAttack` = 1, `loyaltyAfterNobles` in `rules.js`; `/march` weigert een aanval met meer). Wie de trouw op 0 brengt (ook als anderen het meeste deden), maakt de stad zijn **vazal** (tabel
  `vassals` + `s.vas`, **3 dagen**, `VASSAL.ms`, punt 86): schatting (50% van de productie om de 6 u, karavaan `kind = 'tribute'`), de vazal valt
  zijn heer en diens clanleden niet aan (de heer hem ook niet; helpen mag), de heer krijgt 20% van de punten van de vazal, een
  bot-vazal stuurt zijn heer versterking. Vrij na 3 dagen, of eerder als een clanlid van de vazal de heer verslaat (of iemand stopt);
  geen losgeld meer. Daarna 24 u beschermd. Max. 2 vazallen; sinds 7/12 (§7 nr. 100) tegen elke stad, hoe klein ook. Sterke bots gebruiken
  edelmannen (vanaf ± week 3).
  Niemand verliest zijn stad (één stad per speler blijft).
- **Afbreken**: elk gebouw behalve het stadscentrum; een kwart van de kosten terug (de helft van een lopende bouw).
  Niet als er nog getraind wordt. Werkers boven de nieuwe plaatsen worden vrij.
- **Ontslaan**: soldaten en dorpelingen die thuis zijn; plaats in de bevolking vrij, een kwart van de kosten terug; minstens
  5 dorpelingen blijven over (zie §7 punt 63 en 67).
- **Training annuleren**: troepen en dorpelingen in de wachtrij; alle kosten terug (`TRAIN_CANCEL.refund` = 1, wat niet in de
  opslag past gaat verloren). Per opdracht −1 of alles (zie §7 punt 90).
- **Vondsten**: af en toe een schaap/eik/rotsblokken/goud rond je stad; een dorpeling oogst ze (`BONUS`).
- **Karavanen** (markt, naar bondgenoten): max. 1000 per marktniveau (×1,5 met Grote karren, ×2 met ook Ossenwagens:
  `shipMax(niveau, s.tech)`), en naar eenzelfde speler **één karavaan per 8 uur** (echte tijd, ook voor bots; zie §7 punt 69 en 117).

**Oorlog moet lonen** (gevraagd: "aanvallen loont niet: 120 dorpelingen brengen veel meer op dan plunderen"; `WAR` in
`rules.js`): troepen dragen meer naarmate het tijdperk van de aanvaller stijgt (`carryMult`: ×2 Vuursteen … ×4 Kroon), wie
de slag wint krijgt **krijgsbuit** = 30% van de kosten van de gesneuvelde vijanden (`bountyOf`; aanvaller: mee naar huis
bovenop de buit; verdediger die standhoudt: meteen in zijn opslag; ook bij roverskampen), gevechtspunten ×2 (1 per 25
waarde, kampen 1 per 50) + 1 punt per 250 geplunderde grondstoffen. Roverskampen (wereldkaart): de hele schat gaat mee, zie
'Roverskampen groeien en verhuizen' hieronder; het barbarenkamp ×2 buit. Regel: per plaats in de bevolking brengt een plunderende soldaat (4 u heen en terug) minstens zoveel op als een
dorpeling (test). De verborgen voorraad (opslagplaats) blijft het tegengif.

**Troepen** (hp tussen haakjes): dorpeling (25), speerdrager (45), zwaardvechter (60), boogschutter (35), verkenner (45), spionnenvanger (vecht niet, per volk een eigen naam),
ruiter (75), ridder (120), stormram (150). Elk volk heeft 2 elite-eenheden (kasteel, IJzertijdperk):
- Egyptenaren: strijdwagen, kamelenruiter · Grieken: hopliet, peltast · Yamato: samoerai, yabusame
- Babyloniërs: leeuwenwacht, stenenwerper · Perzen: oorlogsolifant (250), onsterfelijke
- Chinezen: Chu Ko Nu (salvo), vuurlansier · Turken: janitsaar (kogels door pantser), grote bombarde (200, belegering)
- Vikingen: berserker (geneest), huiskarel (schild tegen pijlen)
Wild: het dier van je volk (75), barbaar (32). **Rivalen** (22/12): elk volk +6% tegen één ander, en één ander +6% tegen dat volk.

**Volkeren**: 8 volkeren met elk een eigen bouwstijl (Egypte, Griekenland, Yamato, Babylon, Perzië, en sinds 13/12 China,
Turkije en de Vikingen). Kiezen bij de registratie (met twee vaste clans geloot, elk volk één keer, zie §7 punt 169); oude spelers kregen een vast willekeurig volk uit de eerste vijf (`LEGACY_CIVS`).
Vanaf het seizoen na 18/12/2026 (`civLook`) hebben de eerste vijf ook eigen gebouwen, muren, grond, bomen en akkers (PR #1). Sinds 24/12 heeft elk volk een eigen omgeving (§7 punt 175).

**Eigen gebied rond je stad** (`territory.js`, uit de stad-id):
- Oorlogsmist; groepen (dorpelingen of soldaten) lopen in echte tijd (max. 8 groepen; zit je daaraan, dan gaan groepen naast elkaar vanzelf samen, §7 punt 185). Bomen kappen aan de rand =
  extra bouwgrond + hout; wilde bronnen ontginnen; wilde dieren jagen en slachten (elk volk een eigen dier, §7 punt 148).
- **Wilde bronnen** (9 per gebied, vast uit de seed; goud en steen: leeg = weg, bessenstruiken en eikenbos groeien na 24-48 en 36-72 speluren terug, §7 punt 190): een dorpeling verzamelt er `FIELD.gatherEff` = **3×**
  zo snel als in de stad (zelfde tijdperk-, molen- en gildehuisbonus; `gatherPerHour`). Zie §7 punt 104.
  Voorraad altijd zichtbaar: label boven elke ontdekte bron en een lijst in 'Op pad in je gebied' (§7 punt 105).
- **Mist rond je stad** (gevraagd: "geen mist binnen je eigen muren"): je ziet altijd je bouwgrond (vierkant, gekochte
  loten, gekapt bos), je muren en alles erbinnen, plus een rand van ±3 tegels (`homeSight` in `sim.js`, `FIELD.homeSight`).
  Daarbuiten begint de mist; meestal dus net voorbij je muur.
- **Bouwgrond**: een vierkant van 12×12 dat met elk tijdperk een ring groeit, plus **gekochte loten** van 4×4
  (max. 12, steeds duurder) en gekapte tegels. Een stippellijn toont de rand van al je bouwgrond.
- **Barbarenkamp**: 4 barbaren in tijdperk 1, 6/8/10 later, en het **groeit elke speldag** dat je het met rust laat
  (+35% per dag, tot 3×). Barbaren vallen meteen aan wie binnen 3,4 tegels komt. Ongeveer evenveel soldaten als
  barbaren winnen. Na verwoesten: buit (× de groei) en 36 u geen kamp; daarna begint het weer klein. Het aantal staat
  boven het kamp, de groei en de kans op een overval in het stadsoverzicht.
- **Overvallen op je dorp**: om de 2 u een kans (2% + 6% per dag dat het kamp groeit, hooguit 40%), nooit binnen 10 u
  na de vorige; in een nieuwe stad pas na 30 u. Grootte 3 + 2,5 per tijdperk, × de groei (max. 60). Bij het begin een
  melding (gsm: 'aanval op je stad') en **15 minuten** (echte tijd) om te kiezen: zelf verdedigen (live slag in je stad,
  enkel met soldaten thuis) of automatisch (`resolveBattle` met muur, torens en dorpelingen). Niets kiezen = automatisch.
  Gemeten (tijdperk 3, kamp nooit aangevallen): 1e overval rond dag 1,8 met ±17 barbaren, daarna om de ±19 u, na een
  week om de ±13 u met 32 barbaren.
- Gevechten in je gebied mannetje per mannetje, met echte plaatsen (`skirmish.js`, sinds 30/12): schutters schieten, stappen weg terwijl ze herladen
  en schieten opnieuw. De vijand jaagt, en houdt zijn wonden tot hij 5 minuten met rust gelaten werd. Zie §7 punt 207.

**Muren en poorten**
- Stadsmuur-gebouw (niveau 1–5) bepaalt de sterkte; muren plaats je zelf tegel per tegel (`s.walls`).
  Niveau 1–2 houten palissade, vanaf 3 steen.
- **Muren kosten tijd** (sinds 27/12, gevraagd: "zodat je muren na een aanval niet op 1 seconde terug herbouwd kunnen worden; hoe hoger het
  niveau, hoe langer"; tijden bij snelheid 1): niveau verbeteren 20 min / 45 min / 1 u 30 / 2 u 45 / 4 u 30 (`BUILDINGS.wall.times`; bezet een bouwer, zoals
  vroeger); een muurstuk plaatsen 1 / 2 / 4 / 6 / 10 min per stuk, een voor een (`WALL_TILE.time`; bezet geen bouwer), en telt pas mee als het klaar is.
  Annuleren geeft alles terug. Zie §7 punt 188.
- **Eén muurring** (sinds 30/11, gevraagd: "spelers zetten 5 lagen muur; geen oneindig veel muren, wel genoeg om je dorp goed te
  omringen, per stadhuisniveau; geen verschillende lagen"): hooguit zoveel muurstukken (poorten tellen mee) als één ring langs de
  rand van je bouwgrond nodig heeft, hoeken inbegrepen: **44 / 52 / 60 / 68 / 68** per niveau van het stadscentrum (het Kroontijdperk
  geeft geen extra bouwgrond); gekochte loten maken de rand en dus de limiet langer (gekapt bos telt niet). Elk muurstuk moet (ook
  schuin) aan de buitenkant grenzen: een tweede muur binnen of tegen een andere kan niet. Oude steden: zie §7 punt 77.
- **Poorten** (`s.gates`, max. 4, 80 hout + 40 steen), **2 tegels breed**, in een recht stuk muur. Een stad helemaal dichtmaken zonder poort
  mag niet. In een volledig ommuurde stad gaan troepen en dorpelingen **enkel via een poort** naar binnen/buiten;
  de deuren gaan open als er iemand door wil. Een gesloten ring verdedigt volledig, een open muur maar 30%.
- **Muren zonder belegeringstuig** (sinds 15/12, zie §7 punt 129): automatisch heft elke ram één muurniveau op (katapult/stenenwerper 2,
  bombarde 5); voetvolk hakt hooguit een halve ram bij elkaar (25 man = 1 ram, ruiters de helft). Per overblijvend niveau +40 verdediging
  en ×(1 + 0,12·niveau), en de aanval verliest per niveau 9% (ruiters), 6% (voetvolk), 3% (schutters), hooguit 60%. Live hakt voetvolk
  traag (×0,06, ruiters ×0,03, schutters ×0,02) en hooguit 2 levens per seconde per muurstuk, hoeveel er ook staan.
- **Staat van de muur** (`s.wallHp`, 'levens' in %): verliest de verdediger, dan verliest de muur levens (automatisch 15% + 12% per
  overlevende ram; live 15% per kapot geslagen muurstuk, + 15%), op 0% zakt ze een niveau (hooguit 2 per slag). Bressen (automatisch
  1 per 3 rammen, de eerste al met 1; live wat kapot ging) liggen in puin tot de speler de bres dicht (knop in het muurpaneel, of stuk per stuk); zolang is de stad open.
  Een beschadigde muur telt als lager niveau (niveau − 1 + staat) en heeft live minder levens (tot −40%). Herstelt vanzelf 4%/speluur,
  of sneller voor grondstoffen in het muurpaneel (100% = een kwart van de prijs van het huidige niveau, en even lang als dat niveau bouwen; geleidelijk);
  verbeteren maakt haar weer heel. Een afgeslagen aanval kost de muur niets. Zolang ze beschadigd is of er puin ligt, kan je geen muurstukken verplaatsen.
- **Wachttorens** (tijdperk 2, max. 4, niveau 1–3): schieten in een veldslag op de dichtstbijzijnde vijand;
  meer schade/levens per niveau; gesloopt = een niveau minder.

**Wereldkaart en aanvallen**
- **Avondklok** (sinds 23/12, §7 punt 162): zondag- t/m donderdagavond van 21.30 u tot 6 u vallen spelers elkaar niet aan (Belgische tijd). Waar de computer
  verdedigt (roverskampen, de Wachters, computerspelers), mag het altijd (sinds 28/12, punt 189).
- Roverskampen (niveau 1–5; aan te vallen, ook tijdens je vrede) en steden. Legers marcheren in echte tijd
  (`marches`), komen aan, vechten, keren terug met buit.
- **Verkennen** (sinds 2/1, §7 punt 218): onzichtbaar voor de verdediger; verkenners dobbelen tegen zijn spionnenvangers; gelukt = rapport en foto.
- **Roverskampen groeien en verhuizen** (sinds 9/12, zie §7 punt 108; `CAMP`, `campNow`, `campLoot` in `rules.js`):
  troepen +20%/speldag tot ×2,5, buit +50%/speldag tot ×5 (8 dagen), gerekend vanaf `state.born`. Wie wint, neemt de
  **hele schat** mee (niet beperkt door draagvermogen) + krijgsbuit; het kamp verdwijnt en meteen verschijnt elders een nieuw
  kamp van hetzelfde niveau (`spawnCamp`/`campSpot`: niveau 1–2 bij een van de zwakste steden, 3–5 ver van steden, hoe sterker
  hoe dichter bij het midden). Legers die nog onderweg waren, keren om (rapport `campgone`). Een afgeslagen aanval:
  `state.hurt` (overlevenden vullen aan in 6 speluren) en `state.extra` (krijgsbuit van de gesneuvelde aanvallers bij de buit).
  Buit van een vers kamp per grondstof: 300 / 1400 / 3350 / 6350 / 10300. Test `camps.test.js`: een vers kamp levert met een
  1,5× zo groot leger als nodig minstens 3× de verliezen op en meer per plaats per uur onderweg dan een dorpeling; ouder = meer.
- **Vrede** (`peaceEnd`/`peaceBlock` in `functions/lib/game.js`): een aanval of verkenning op een speler mag pas
  **aankomen** als de vrede van beide spelers voorbij is (vertrekken mag al eerder). `/state` geeft `me.peaceEnd`,
  `/map` per stad `peaceEnd`; de balk bovenaan toont "Vrede · nog …", op de kaart staat "· vrede" bij de stad.
  **Extra vrede voor één speler**: `players.peace_until` (ms; 0 = enkel de gewone vrede), `peaceEnd` neemt het maximum.
  Zetten gaat met een nieuwe migratie (zie `0029_peace_until.sql`: Matthy777 kreeg op 17/12 zo 7 dagen extra, zonder nieuwsartikel).
  **Geen vrede in de wereld van 22/12** (gevraagd 22/12: "haal de vrede bij alle spelers in huidige wereld weg"): migratie `0033` zette daar
  `world.prep_ms` = 0 (ook wie later inschrijft, heeft er dus geen). Terugzetten: `/admin.html` › Vrede per speler. Bij 0 zeggen het
  aanmeldscherm en de hulp dat er geen vrede is.
- Tik je een stad of kamp aan, dan zie je **"Onderweg hierheen"**: elke mars ernaartoe met klokuur en aftelling.
- **Wat er gebeurt als een aanval aankomt** (`resolveMarch` → `maybeOfferBattle` in `functions/lib/game.js`):
  1. Er draait geen server op de achtergrond: een aankomst wordt verwerkt bij het eerstvolgende verzoek van **eender
     welke speler** (iemand die de site open heeft peilt elke 20 s; wie de aanvaller is peilt ook net na aankomst).
  2. **De keuze valt vooraf** (sinds 25/12, §7 punt 180): bij het vertrek, of vanaf 5 minuten voor de aankomst (melding met knoppen, venster, aftelbalk). Komt het leger aan, dan
     begint de slag **meteen**: is iemand die 'zelf besturen' koos online (laatste activiteit < 150 s, `ONLINE_MS`; `last_seen` wordt hooguit elke minuut bijgewerkt) en is de aankomst
     minder dan 90 s geleden (`LATE_MS`), dan wordt het een live slag; de computer leidt de kant die niets koos of er niet is.
  3. In alle andere gevallen wordt de slag **meteen automatisch** uitgerekend (`resolveBattle`). Er wordt **nooit gewacht** (geen keuzevenster bij aankomst, geen leger voor de poort).
  3b. Daarom: **melding op je gsm** ±5 minuten voor aankomst (aanvaller en verdediger; cron-worker elke minuut), ±1 min
     vooraf bijgewerkt met de resterende tijd (met geluid voor wie zelf bestuurt). De gebruiker wil de melding echt op de gsm (meldingenbalk/vergrendelscherm,
     ook met het spel dicht), niet enkel in het spel. De cron-worker draait sinds 25/11 (het token heeft nu 'Workers Scripts ·
     Edit'); zonder dat recht gaan meldingen enkel uit als iemand het spel open heeft. Daarnaast in het
     spel een venster (als je nog niet koos) en een **aftelbalk**, vanaf 5 minuten vooraf.
  4. Live slag = **belegering in de echte stad** van de verdediger (of een open plek met tenten bij een roverskamp):
     eerst een **opstelling** (max. 75 s, tot beide op Start drukken), dan de slag (max. 10 minuten). De aanvaller staat
     aan de kant van zijn eigen stad; de verdediger zet schutters op de muur en voetvolk achter de poort aan die kant.
     Aanvallers kunnen niet door poorten of over muren: rammen (of, heel traag, voetvolk) slaan een bres. **Op de muur** (sinds 2/12):
     zonder bres geraakt het voetvolk van de aanvaller niet aan de verdedigers op de muur; na een bres klimt het via de
     binnenkant naar boven (enkel `climbs()`: geen ruiters, olifanten, wagens, `mount` zoals yabusame, of belegeringstuig).
     **Man tegen man enkel op dezelfde hoogte** (gevraagd 3/12): voetvolk op de muur (speer, zwaard, …) slaat niemand beneden;
     van de muur naar beneden vechten enkel schutters (bogen, werpsperen, …). Op hun plek blijven ze op de muur; op bevel
     dalen ze af en vechten ze beneden (`offLevel` in `fieldbattle.js`).
     Winnen: zodra alle verdedigers verslagen of op de vlucht zijn (torens slopen hoeft niet; had de verdediger geen leger
     (`st.d0 === 0`), dan tot op het plein), of het plein voor het stadscentrum 30 s houden. Een slag duurt ±1–3 minuten.
     **Zoals Rome: Total War** (gevraagd door de gebruiker): troepen vechten in **regimenten** (hooguit 12 figuren per kaartje)
     met een **vaandel** (soort, aantal, levens, moed). Ze lopen als één blok in **formatie** (Linie, Blok, Wig, Los, Kring),
     houden hun richting aan en vechten samen. Kiezen zoals in de stad (sinds 2/12): 1 tik op een soldaat = enkel die troep
     (bij een bevel gaat hij apart als eigen regiment, `splitRegs`), 2 tikken = alle van die soort, ingedrukt = heel leger,
     kaartje/vaandel = heel regiment, knop **Klaar** = keuze wissen (ze blijven staan).
     Tik op de grond = in formatie erheen (meerdere regimenten in slagorde: voetvolk vooraan, schutters erachter, ruiters op
     de flanken); **lijn trekken** (rechts slepen, gsm: knop Lijn) = richting en breedte. Flank/rug en stormloop doen meer
     schade. **Moed**: wie zwaar verliest of omsingeld wordt, vlucht (witte vlag) en hergroepeert na rust; vlucht een heel
     leger, dan is de slag verloren. Kijkt niemand meer (90 s, `FB.staleMs`), dan rekent de server de rest automatisch uit.
     **Sinds 6/12** (gevraagd: "als aanvaller bijna onmogelijk te winnen tegen 100+ boogschutters"): schutters op de muur schieten
     even ver als op de grond (4,4) en doen ×0,7 schade (`FB.wallShot`); hooguit 4 soldaten per muurtegel (`FB.wallCap`), de rest
     staat als eigen regiment achter de muur. Formatie **Schilddak** voor wie te voet gaat met een schild (¼ van de schade van
     pijlen, traag). **Niet stilstaan onder vuur** (enkel wie zelf bestuurt): na 5 s beschoten zonder iemand te raken valt een
     regiment de schutter aan (als het erbij kan), anders slaat het voetvolk van de aanvaller een bres in de dichtste muur of poort,
     anders wijkt het buiten bereik. Elke ram, katapult en stenenwerper is een eigen figuur en regiment (tot 16 per kant).
  5. **Replay** (gevraagd: "als een gevecht automatisch verliep, achteraf een replay van hoe de oorlog ging, zonder zelf te
     besturen; 24 uur beschikbaar"): elke automatisch uitgerekende slag (stad, roverskamp, overval van de barbaren) kan je 24 uur
     lang naspelen via 'Bekijk de replay' in het rapport (of 'Replay' in het logboek bij een overval). De computer leidt beide
     legers in de echte stad; de slag wordt bijgestuurd zodat de winnaar en de verliezen kloppen met het rapport. Eerst zoekt de
     browser met een paar onzichtbare proefrondes de sterkte waarbij de slag vanzelf zo verloopt ('Replay voorbereiden…'), zodat
     er weinig bijgestuurd moet worden (gevraagd: "dat de replay er echt uitziet zoals het behind the scenes gebeurde"; keuze:
     de formule blijft de waarheid, de replay is een zo natuurlijk mogelijke naspeling, zie §7 nr. 99).

**Computerspelers (bots)** (gevraagd: "bots die als echte spelers hun stad uitbouwen en je na je 24 uur vrede aanvallen,
in eigen clans die samenwerken"): standaard 4 bots in clans van 2 (beheer: aantal 0–12 en niveau makkelijk/normaal/sterk).
Ze bouwen hun stad uit zoals een actieve speler (± tijdperk 2 na 1 dag, 3 na 2,5 dagen), zetten een muur met 4 poorten en
torens, trainen een leger, plunderen roverskampen en vallen spelers aan zodra hun vrede voorbij is, op een willekeurig moment
als ze zelf een groot leger thuis hebben; wat er in jouw stad staat, weten ze niet (sinds 10/12, zie §7 nr. 111)
(normaal: per bot hooguit om de ±6 uur, en elke stad krijgt ±9 speluren rust na een aanval van een bot; een clan valt soms
samen aan). Clanleden sturen elkaar versterking bij een aanval en grondstoffen als iemand spaart voor een nieuw tijdperk.
Op de kaart, bij een stad en in de ranglijst staat "computer" met hun sterkte. **Balans** (gevraagd: "bots te sterk; zorg voor een
goede balans t.o.v. de echte spelers, wat mindere en wat sterkere bots"): elke bot is zwak, gemiddeld of sterk en groeit enkel
tot een doelscore t.o.v. de actieve echte spelers (sinds 3/12, "bots lopen ver achter": zwak ±85% van de mediaan, gemiddeld
±110%, sterk ±130% en minstens 5% boven de beste; zie §7 punt 88). Wie ver onder zijn doel zit, haalt in (tot dubbel zo veel
opbrengst). In het laatste tijdperk bouwen ze een monument (en kopen daarvoor grond bij).
Bots vallen geen veel zwakkere speler aan (< 45% van hun score), tenzij uit wraak. Een speler die stopt, laten ze met rust.
**Doelwit en clanaanvallen** (gevraagd: "bots vallen echte spelers aan na hun 24 u; niet wie dubbel zo sterk is, eerder wie
gelijkaardig is; als team gecoördineerd, elke bot een aanval met ±10 minuten verschil"): alleen tegen 0,45–1,5× hun score
(liefst rond 1; de score zonder leger), samen tot 1,9×. Tegen wie minstens 0,8× zo sterk is valt de clan in golven aan: elke bot één leger, telkens 10 speelminuten na elkaar. Sinds de cron-worker draait, komt er ook elke
minuut een bot aan de beurt als niemand online is.

**Koning van de Heuvel** (gevraagd 3/12, zie §7 punt 85): een volledig uitgebouwde **heuvelstad** verschijnt (eerste: 3/12 17u;
sinds 18/12 voor elke wereld **24 uur nadat de relikwie van de vorige ronde in het monument van haar eigenaar aankwam** (verloren:
24 uur na het einde van de ronde), zie §7 punt 141; van 13/12 tot 18/12 2 per week op een willekeurig moment overdag, daarvoor 1 uur
na het einde van een ronde), **eender waar** maar telkens in de **andere helft** van de kaart (links/rechts) dan de vorige, ≥ 6 tegels
van elke stad (§7 punt 116), bezet door de **Wachters**
(**400 bevolking** aan soldaten = 350 troepen = een volle stad met stadscentrum 5, sinds 4/12 ook in de heuvelstad die er al was,
zie §7 punt 91; tot dan 800 bevolking = 700 troepen; muur/torens/smidse/onderzoek maximaal; groeien 1%/u terug tot het begin
van die heuvelstad; hoeveel er nog
zitten, toont het spel nergens: zie §7 punt 89). Wie het **laatste
leger** verslaat, wordt koning; zijn overlevenden blijven, clanleden sturen versterking (de koning bestuurt alles in een live slag).
Hooguit **één aanval per 15 minuten** (wachtrij; het paneel van de heuvelstad toont **niet** hoeveel aanvallen er onderweg zijn, zie §7 punt 89),
en per speler hooguit **2 aanvallen tegelijk** onderweg (sinds 13/12 avond, `HILL.maxAttacks`, zie §7 punt 122; wat al onderweg was, bleef). Een clan die de stad in totaal **24 echte uren** houdt (per ronde, in stukken),
verdient een **relikwie** voor een **monument** (van de koning, anders kiest hij een clanlid met monument binnen 1 uur; niemand met
monument = verloren). Er komen heuvelsteden (en relikwieën) bij **tot een clan er 4 in haar monumenten heeft = gewonnen**, het spel stopt
(tot 12/12: max. 4 relikwieën in het spel, een verloren relikwie gaf een extra heuvelstad).
Relikwieën: iedereen ziet wie er een heeft (niet hoeveel); verplaatsen naar een clanlid met monument na 2 u aankondiging (melding aan
iedereen), maar pas als ze **48 u in dat monument ligt** (na elke aankomst: verdiend, verplaatst of gestolen; zie §7 punt 113, 24 u tot 12/12); stelen = een aanval op de stad **winnen** mét een eigen monument (alles in één keer; overlevende gewonde hoplieten/onsterfelijken tellen niet, zie §7 punt 114). Een vazal doet niet mee; wordt de
koning vazal, dan staat de stad leeg (eerste die aankomt = koning zonder slag). Met een relikwie wissel je niet van clan.
**Nieuw seizoen** (gevraagd 14/12, zie §7 punt 125; geldt voor elke wereld die via het beheer start, de lopende wereld houdt de regels
hierboven): de eerste heuvelstad verschijnt **24 uur** nadat de **eerste echte speler een monument** heeft (niveau 1 af; iedereen ziet de aftelling; tot 22/12 meteen, zie §7 punt 158),
daarna 24 uur na de relikwie zoals elke wereld (tot 18/12: 3 per week); een relikwie verplaatsen = **4 u** aankondiging (niet af te blazen), daarna **24 u** blijven. Vinkje **Relikwieën verborgen** (standaard
aan): enkel je eigen clan ziet waar haar relikwieën liggen en reizen; andere clans ontdekken een relikwie door een stad aan te vallen of te
verkennen, en die kennis blijft (verouderd) staan tot ze diezelfde stad opnieuw aanvallen/verkennen. Herauten zonder naam of bestemming;
bij een diefstal noemt de heraut enkel de clan van de dief.
**Seizoen 4** (gevraagd 22/12, zie §7 punt 148; de spelers noemen het 'het tweede seizoen'): 4 tegen 4 met twee vaste clans op een cirkel, elke speler een geloot eigen volk, en een
relikwie die 24 u onafgebroken bij een clan ligt, wordt een vast punt; eerste clan met 4 punten wint.

**Punten**: opbouwpunten (gebouwen, onderzoek, dorpelingen, troepen; monument +1500/niveau, kathedraal +600/niveau)
+ 20% van de punten van je vazallen + gevechtspunten.

## 4. Werkwijze en omgeving

- Branch: die van je eigen sessie (zie de systeemprompt, bv. `ccr-0d5eaa85-zrgdzp`). Push → GitHub-actie test,
  cherry-pickt naar `main` (of merget, als je branch een conflict met main oploste, §7 punt 191) en zet alles online (±1–2 min). Controleer met `curl` dat een nieuw stukje code op de site staat.
- `git merge --no-edit origin/main` geeft vaak conflicten omdat main uit cherry-picks bestaat. Is de inhoud gelijk
  (`git diff HEAD origin/main` leeg), gebruik dan `git merge -s ours --no-edit origin/main`.
- **Bij elke volwaardige update een nieuwsartikel** in `public/js/updates.js` (gevraagd: "per volwaardige update of verandering
  een artikel, zodat spelers op de hoogte blijven"). Zie CLAUDE.md › "Zo komt een wijziging online".
- Meestal geen toegang tot de echte database of Cloudflare vanuit de sessie: bugs reconstrueren met lokale tests. Soms is
  api.cloudflare.com gekoppeld met enkel D1-rechten (zie §132): dan kan je de echte database lezen (enkel lezen, geen geheimen
  zoals wachtwoorden of sessies kopiëren).
  Wel: de deploylog lezen (`gh api repos/nsalien/aoe/actions/jobs/<id>/logs`) en een deploy van main starten
  (`gh api -X POST repos/nsalien/aoe/actions/workflows/deploy.yml/dispatches -f ref=main`).
- De database (`rijken-db-eu`) staat sinds december 2026 in West-Europa; zie CLAUDE.md › Database.
- Android SDK (voor de APK) zit niet standaard in de container: zie `CLAUDE.md` › Android-app
  (`commandlinetools` van dl.google.com, `sdkmanager "platforms;android-35" "build-tools;35.0.0"`).

## 5. Testen

- `npm test` (Node test runner, op een vaste klok: `tests/clock.js`, zie Avondklok in CLAUDE.md): simulatie, gevechten, gebied, muren/poorten,
  afbreken, belegeringen (determinisme na JSON heen en terug, opstelling, AI, bres), meldingen (met `node:sqlite`).
- Belegering zonder browser: maak een stad met `newTownState` + muren/poorten en speel `createBattle` + `stepTo` af
  (beide kanten AI) om duur en verloop te controleren. Handig: snapshots (`units`, `regs`, `walls`) bewaren en ze in Chromium
  als bovenaanzicht tekenen (raster + stippen per soldaat + vaandel met toestand en moed): zo zie je meteen wie vastloopt.
  Determinisme: dezelfde slag in het geheugen én telkens via JSON afspelen, met bevelen, en vergelijken.
- Twee spelers met vertraging: geef beide steden troepen (`json_set` op `$.units`), stuur een aanval via `/api/march`, zet
  `marches.arrive_at` vlak in de toekomst, laat beide pagina's peilen (`visibilitychange`) en kies 'Zelf besturen'. Meet per beeld
  de verplaatsing (sprongen) en vergelijk beide schermen. Wereldsnelheid hoog zetten werkt niet: dan overvallen barbaren alles.
- Een oefenslag blijft 30 s lopen nadat je ze verlaat: gebruik voor elke test een nieuwe speler.
- Bots testen: zet `world.start_at` (en `players.created_at`/`towns.state.t` van de bots) in het verleden en roep `botTick` vaak op
  (of laat een speler `/api/state` peilen); `players.bot_next = 0` maakt een bot meteen weer aan de beurt.
- Lokaal spel: `npm run db:init:local` en `npx wrangler pages dev --port 8788`.
- **Rekentijd op de server meten**: een proefwereld in `node:sqlite` (alle migraties) met echte spelers (`/register` +
  `botEconomy` om steden uit te bouwen) en bots (`ensureBots` + vaak `botTick`), dan `handle({ request, env, waitUntil })` per
  route; CPU = `process.cpuUsage()` min de tijd in SQLite. Koud = één verzoek in een vers Node-proces. Reken op ±25 ms voor
  het eerste verzoek in een koude isolate (JIT); warm moet elk verzoek ruim onder 10 ms blijven.
- **Snelheid meten** (scripts in je scratchpad, zoals bij punt 45 in §7): een uitgebouwde stad maak je in Node met
  `newTownState` + `advance` + `botEconomy` (8 dagen) en zet je met `wrangler d1 execute --file` in de lokale database.
  Meet koud (nieuw profiel) en warm (herladen), daarna stilstaan/pannen/zoomen via `requestAnimationFrame`-tijden;
  gsm = `Emulation.setCPUThrottlingRate` 4 + `Network.emulateNetworkConditions` (150 ms). Kost per onderdeel: omwikkel
  de `draw…`-methodes van `__app.views.town` met een `getImageData(0,0,1,1)` ervoor en erna (dwingt het tekenen af).
  `town.workMs` = JS-tijd van het laatste beeld. Let op: het hulpvenster opent bij elk nieuw profiel en vertekent de
  meting (zet `rvs-intro-…` in localStorage); de container heeft 4 kernen (`LOW_POWER` aan) en geen GPU: het vullen
  van pixels weegt hier veel zwaarder dan op een echte gsm. Vergelijk beelden pixel voor pixel (bv. `ground.cv`,
  `bakeInfo.cv` als PNG) om zeker te zijn dat een versnelling niets aan het uitzicht verandert.
- Browsertests met Playwright (scripts in je scratchpad, niet in de repo):
  - `const { chromium } = createRequire(import.meta.url)('playwright')` (ESM-import vindt het niet).
  - Wereld resetten: `POST /api/admin/reset` met header `x-admin-key: verander-mij`; spelers via `/api/register`.
  - Toestand aanpassen: `npx wrangler d1 execute DB --local --command "UPDATE towns SET state = json_set(...)"`.
    Let op: `json_set` op `$.terr.…` werkt pas als `terr` al bewaard is (doe eerst een actie, bv. `POST /api/villagers`),
    anders maakt SQLite een half `terr`-object en loopt de stad vast.
  - Alles verkennen: `terr.ex` = `exEncode(new Uint8Array(Math.ceil(T_W*T_W/8)).fill(255))`.
  - In de pagina: `window.__app` (staat), `__app.views.town` / `.world` (canvas-weergaven, `selectArmy()`, `issue()`, …).
  - Trage gsm nabootsen: CDP `Network.emulateNetworkConditions` (zo werd het verspringen van troepen gevonden).
  - Video's van de gebruiker: `ffmpeg -i video.mp4 -vf fps=8,...` naar losse beelden en die bekijken.

## 6. Belangrijke ontwerpkeuzes en valkuilen

- **Deterministisch**: `sim.js`, `skirmish.js`, `fieldbattle.js` rekenen in browser en server exact hetzelfde.
  Geen `Math.random()` in gedeelde code.
- **Bevelen in je gebied** (`/field`): een lijst `ops` met het tijdstip van de tik; de server rekent tot dat tijdstip
  (niet tot 'nu'). Een leger = één verzoek met gezamenlijk tempo (`pace`), in formatie. Niet terugdraaien!
- **CPU-limiet ~10 ms per verzoek**: live veldslagen rekenen hooguit 10 tikken per verzoek. Een verzoek kan dus op elk moment afbreken: wat samen hoort, in één `db.batch` (`atomic.js`).
- **D1**: één rij per stad (`towns.state` JSON). Schrijf enkel bij acties.
- Panelen die periodiek verversen: altijd `setHTML()` (anders flitsen ze en gaan klikken verloren).
- Iconen uit `icons.js`, geen emoji.
- **Geen `100vh` voor de hoogte van een venster**: in Safari op een iPhone is `100vh` de hoogte zonder adres- en werkbalk. Een vast
  (`position: fixed; inset: 0`) scherm is wél enkel het zichtbare stuk. Zo viel het venster (`.modal-card`, `.auth-card`) erbuiten.
  Gebruik `max-height: 100%` in een raster met `grid-template-rows: minmax(0, 1fr)` (zoals `.modal`), of `100dvh`.
- **Bewaarde canvassen kunnen leeg raken** (gsm lang op de achtergrond, GPU vrijgemaakt): wie tekenwerk in een canvas bewaart
  (cache, gebakken laag), meldt zich aan bij `canvasloss.js` (`onLost`: cache weggooien; voor een groot gebakken beeld ook
  `addProbe` met een pixel die altijd gekleurd is). `tests/canvasloss.test.js` controleert dat. Zie §7 punt 142.
- **Oude code in een open spel**: wie het spel lang open laat (tabblad op de pc, app op de gsm), draait de code van toen.
  `scripts/bundle.mjs` schrijft daarom bij elke publicatie `version.txt` (afdruk van alle code van de browser) en `main.js` (`checkBuild`) laadt opnieuw
  als die verandert (bij terugkomen, of na 90 s niets doen; nooit tijdens een slag of bij het plaatsen). `/state` gaat altijd
  met `?v=1` (`api.js`, `index.html`); een browser zonder `v` (code van vóór 3/12) krijgt 401 en laadt zichzelf opnieuw.
  **Ook net na het openen kan de code oud zijn**: een gsm die een gesloten pagina herstelt, of 'terug' in de browser, haalt de scripts
  zonder navragen uit zijn cache, ondanks `must-revalidate`. Wat later geladen wordt (`updates.js`), is dan wel nieuw. Daarom staat het
  versienummer ook in de code (`build.js`) en vergelijkt `checkBuild` daarmee: verschilt het, dan meteen herladen (hooguit één keer per versie). Zie §7 punt 200.
  Naspelen in Chromium: oude versie openen, naar een andere pagina, bestanden wisselen, `page.goBack()` (met `--disable-features=BackForwardCache`).

## 7. Wat er al gebouwd is (geschiedenis, nieuwste onderaan)

1. Basis: economie, gebouwen, troepen, wereldkaart, teams, chat, rapporten, ranglijst, beheer; automatische deploy.
2. Grafische opwaardering: licht, schaduwen, texturen, dag/nacht, deeltjes; SVG-iconen; perkament/hout-UI.
3. Vondsten rond de stad; eigen gebied met oorlogsmist, bos kappen, bronnen, everzwijnen, barbarenkamp + overvallen.
4. Vlottere beweging (meteen uitgevoerde bevelen), mooier terrein en figuren, AoE-achtige details.
5. Vijf volkeren met bouwstijl en elite-eenheden; gevechten met levenspunten en zichtbare slagen/pijlen.
6. Dubbelklik = alle troepen van een soort; grond bijkopen per lot; muren tegel per tegel; wachttorens.
7. **Live veldslagen** op de wereldkaart (zelf besturen of automatisch; verdediger krijgt melding).
8. Barbarenkampen eerlijker (echte aantallen zichtbaar, tragere en duidelijkere gevechten), daarna makkelijker gemaakt.
9. Selecteren zoals AoE: 1 klik = 1 troep (ook uit een groep), dubbelklik = soort, ingedrukt houden = heel leger.
10. Verspringende troepen opgelost (bevelen samen en op het tijdstip van de tik); leger loopt in formatie.
11. Stippellijn rond alle bouwgrond (ook loten); uitleg hoe je een extra bouwer krijgt.
12. **Android-app** (TWA, `android/`, APK op de site) en iPhone "Zet op beginscherm" (eigen icoon, volledig scherm).
13. Gsm liggend speelbaar (menu links, dunne balk, paneel van rechts); bouwmenu in te klappen ("Bouwen"-tabje).
14. Bij gekozen troepen enkel knoppen "Naar huis" en "Klaar" rechts onderaan (geen uitlegtekst).
15. Gekozen gebouw/muurstuk duidelijk (gouden rand + pijl); afbreken; **poorten** met deuren die opengaan.
16. Stad/kamp aantikken toont wanneer je legers er aankomen (klokuur + aftelling).
17. **Meldingen op je gsm** (Web Push + cron-worker `cron/`), aftelbalk met voorkeuze; Android-app 1.1 met meldingen
    (zelfde sleutel, installeert over 1.0). Het Cloudflare-token heeft daarvoor ook 'Workers Scripts: Edit' nodig.
18. **Belegeringen in de echte stad** (feedback: "het gevecht gebeurde op een open plek, was laggy en op 10 s gedaan, ik kon
    niets besturen; de verdediger verdedigt in zijn stad en reageert op de kant van de aanval, zoals Rome Total War").
    Nieuwe `fieldbattle.js` (raster, routes, opstelling, AI per kant, plein), `siegeview.js` (TownView in `battleMode`),
    bevelen met tik + wachtrij, server `FB.delay` achter. Muurstukken worden nu als afbeelding gecachet (ook sneller in de stad).
19. Belegering vlotter na een echte test van de gebruiker ("troepen wilden niet verplaatsen bij de opstelling, aanval chaotisch"):
    oorzaak = een tik tussen je eigen troepen koos een andere troep, en tikken buiten de smalle strook deed niets zichtbaars.
    Nu: met troepen gekozen is een tik op een gsm altijd een bevel; opstelgebied breder, met rand, op een open veld (bos
    voor de muur gekapt); melding bij tikken buiten het gebied; samen lopen in het tempo van de traagste; minder
    wisselen van doelwit en minder duwen; verdedigers blijven binnen tot er een bres is; geen ×n-labels meer.
    Peilen 0,6 s, bevelen 0,2 s vertraagd, correcties glijden bij. Getest met echte tikken (Playwright, aanraakscherm)
    en twee spelers met 600–900 ms vertraging: beide zien exact hetzelfde, geen sprongen (scripts: taps/duo in scratchpad).
20. **Oefenslag** op de wereldkaart (kaartje 'Oefenslag'): 30 tegen 30 tegen de computer, als aanvaller (oefendorp) of
    als verdediger (eigen stad), zonder gevolgen. Gevraagd door de gebruiker om te testen zonder te marcheren.
    Fout opgelost: puin van een muur op een tegel met negatieve coördinaten brak het tekenen van de rest van het beeld.
21. Poorten 2 tegels breed (gevraagd door de gebruiker); oude poorten automatisch verbreed. In een belegering valt een
    poort in zijn geheel. Oefenslag: de computer krijgt een kleur die duidelijk verschilt van de speler.

22. **Veel grafischer** (gevraagd: "troepen, gebouwen, terrein, kaart veel grafischer en gedetailleerder"):
    - Wereldkaart (`worldmap.js`): vloeiend landschap i.p.v. blokjes. `worldgen.fieldAt` geeft hoogte/vocht op elk punt
      (tegels blijven identiek), het reliëf wordt kolom per kolom getekend (voxel space) met licht, slagschaduw van bergen,
      sneeuw, stranden, schuim, dichte bossen, akkers en wegen (A*) rond steden. Eén keer gebakken (±0,5–1 s).
    - Gebouwen (`art.js`): gekapte stenen, planken, kalk met bakstenen, bolle dakpannen met mos, donkere omlijning
      (gebouw apart getekend, dan `outline()`; de aangestampte grond eronder krijgt geen rand).
    - Troepen (`figures.js`): volume (licht/schaduw per sprite), mantel/pluim in teamkleur, laarzen, schouderstukken,
      paardendeken. In het spel `FIG_K` = 1,15× groter; kaartjes in het menu geven `thumb: true` mee (blijven gelijk).
    - Stad: meertjes met vloeiende oevers (`lakeImage`), fijne sprietjes over de grond bij inzoomen (`drawGroundDetail`,
      op gsm pas vanaf zoom 1,8). Poorttorens worden gecachet (`gatePart`): `A.box` met textuur is duur, nooit per beeld.

23. **Stad nog mooier** ("10 keer zo mooi"): `towndress.js` = aankleding van de stad. Eén grondafbeelding (kasseistraten
    met stoeprand vanaf tijdperk 2, paadjes van elke deur naar de straat via BFS, erven, moestuintjes, zachte donkere voet,
    vervaagde slagschaduwen) die mee in `groundLayer` gaat (één `drawSub` per beeld), en losse spullen op vrije tegels
    (lantaarns met gloed 's nachts, put, banken, fruitbomen, struiken, bloembedden, tonnen, kisten, hooi, karren,
    houtstapels, hekjes, vogelverschrikkers), afhankelijk van het gebouw ernaast. Alles deterministisch, opnieuw gemaakt
    als `dressKey` verandert. Kleine gebouwen 1,12× groter (`bScale`), huizen in 3 tinten (`buildingSprite(…, id)`) en met
    eigen details per volk (`houseCiv`). Warme sfeer + vignet overdag (`FX.grade`, niet op gsm).
    Let op: spullen-afbeeldingen hebben per soort een krappe omkadering en een resolutie volgens de zoom (anders traag).

24. **3D zoals Age of Empires** (gebruiker: "ik wil graphics zoals in Age of Empires"): gebouwen, muren, poorttorens en
    troepen zijn nu vooraf gerenderde 3D-modellen uit een eigen straalvolger (`render3d.js`, `models3d.js`, `figmodels.js`,
    `sprite3d.js`, `render-worker.js`). Eigen ontwerpen, geen kopie van AoE. Ruwweg 15–150 ms per gebouw en ±20 ms per
    figuurbeeld in een worker; daarna bewaard in de browser. Lichtrichting = die van de schaduwen in de stad.

25. **Vrede per speler** (gevraagd: "vrede maar 24 uur nadat iemand begint, geen 3 weken; daarna eender wanneer
    aanvallen"). Geen gezamenlijke vredestijd meer (fase is enkel nog `lobby`/`war`). Beheer: "Vrede per speler
    (uren)" (de "Lengte seizoen" is weg sinds 2/12: het seizoen heeft geen einde).

26. **Veldslagen zoals Rome: Total War** (gevraagd: "manueel gevecht doorlopen tot alles vlekkeloos is, formaties instellen").
    Nieuwe kern in `fieldbattle.js`: regimenten met formaties, vaandel en één route per regiment (voorheen liep elke soldaat los en
    zocht elk zijn eigen route: chaotisch, gemengde groepen kropen aan rammentempo, soms vastgelopen), slagorde voor groepen,
    lijn trekken, flank/rug/stormloop, moed en vluchten, formaties blijven aan de juiste kant van de muur. De computer stuurt
    ook regimenten (rammen op de poort, voetvolk in slagorde ervoor, ruiters wachten op een bres). Browser: vaandels, plaatsen
    waar een regiment komt te staan, formatieknoppen, minder schokjes bij elke peiling (oude en nieuwe stand op hetzelfde moment
    vergeleken), kleinere antwoorden (`have`). Getest: computer tegen computer (open, ommuurd, kamp, groot leger), pc en gsm
    (rechtop/liggend, aanraakscherm, trage processor), twee spelers met 300–450 ms vertraging (verschil < 0,3 tegel, geen sprongen).

27. **Computerspelers (bots)**: `botbrain.js` (economie) en `bots.js` (beurten, leger, clan). Getest met een hele wereld in Node
    (4 dagen met een nepklok via de echte routes: groei, aanvallen op een speler, versterking, karavanen, kampen) en het
    inhalen van 3,2 dagen in een lopende wereld (±90 beurten, ±30 min met één speler online; beurt ≤ 4,4 ms en ≤ 14 query's).
    Tip: `node:sqlite` in het geheugen + alle migraties + `handle()` met een eigen `Date.now` = een snelle proefwereld.

28. **Balans van de bots** (zie §3): `BOT_TIERS`/`botTarget` in `botbrain.js`, `humanRef` in `bots.js`, migratie `0006`.
    Simulatie (5 dagen: een actieve, een gewone en een gestopte speler + 4 bots): sterk ±880 tegen de beste speler 843,
    gemiddeld ±760 tegen de mediaan 732, zwak ±430; de gestopte speler werd nooit aangevallen, de gewone 5 keer.

29. **Vijf tijdperken, nieuwe gebouwen, Academie, edelmannen en vazallen** (zie §3). Regels in `rules.js`/`sim.js`,
    vazallen in `functions/lib/vassal.js` + migratie `0007`, 3D-modellen in `models3d.js` (molen, Academie met varianten,
    gildehuis met trapgevel, bouwloods met kraan, Adelshof, kathedraal; paleizen per volk op stadscentrum niveau 5),
    getekende versies in `art.js`, troepen in `troops.js` + `figures.js`/`figmodels.js`, vuurpijlen en kokende pek in
    `siegeview.js`. Tests: tijdperken, productie, bouwloods, onderzoek, automatische en live slag, edelman en een hele
    vazalcyclus via de echte routes (onderwerpen, schatting, geen aanvallen, ranglijst, bevrijding, bescherming, losgeld, na 3 dagen vrij).
    Tempo (botbrein, zeer actief): IJzer dag 2,6, Gilden dag 6,3, Kroon dag 11,2.

30. **Mist en pijlen** (feedback van de gebruiker met een screenshot op de gsm): de mist begon in een vast vierkant
    (bouwring + 3), waardoor gekochte loten en gekapt bos binnen je muren in de mist lagen. Nu volgt ze je echte bouwgrond
    en muren (`homeSight`, gedeeld: `exploredNow` en `updateFog` gebruiken ze). Pijlen waren op een iPhone niet te zien
    (1 dun donker streepje, bij uitzoomen en lagere resolutie < 1 pixel): nu `A.shot` in `art.js` met lichte rand, spoor
    en een schaal `1 / zoom` bij uitzoomen, in de belegering (`siegeview.js`) en in gevechten in je gebied (`town.js`).

31. **Troepen scherp en gedetailleerd, routes rond water en muren** (gevraagd: "troepen veel gedetailleerder, ingezoomd
    wazig; niet over water of door muren, naar buiten via de poort"). Figuren in meerdere resoluties (tot 6 px per
    wereldpixel bij inzoomen) met anti-aliasing; modellen met gezicht, kledij, maliën, harnas, schild met embleem, echte
    wapens, schede, pijlkoker en een paard met tuig. Renderer 2–4× sneller (exact hetzelfde beeld voor gebouwen).
    Routes in je gebied met A* (`routeTo`), ±0,05 ms per route; ook de dorpelingen in de stad.

32. **Idee: haven, boten en eilanden** — uitgewerkt in `docs/idee-haven.md`, **nog niet gebouwd** (wacht op de keuzes
    van de gebruiker, zie de open vragen onderaan dat bestand).

33. **Omgeving even mooi als de gebouwen** (feedback met screenshot: "mooie houthakkershut, maar de stronken ernaast
    zijn alles behalve mooi; ook de kar en tonnen naast de mijn"): alle aankleding, rotsen, goud, stronken, bomen, schapen,
    everzwijnen en het barbarenkamp zijn nu 3D-modellen in dezelfde stijl (`propmodels.js`), met slagschaduw, gladde randen
    en scherpe versies bij inzoomen. Renderer: anti-aliasing met grondschaduw, materialen `leaf`, `bark`, `water`.
    Nog getekend: de akker, het water/de vijver, kameel/strijdwagen/olifant en rammen.

34. **Wat een verbetering oplevert** (gevraagd: "er staat enkel 'verbeteren' en de prijs; toon wat het verbetert, zodat
    de speler weet of het de moeite waard is"): het verbeterpaneel (en de lopende bouw) toont "Wat levert het op?" met
    nu → straks (`gainsHtml` in `ui.js`). Het rekent de stad uit met het gebouw één niveau hoger, met dezelfde functies als
    de simulatie (`popCap`, `capacity`, `slots`, `rates`, `maxBuilds`, `townBaseDef`, `towerDefense`, `townScore`, …), en
    toont per soort: werkplekken en productie als ze bezet zijn, trainingstijden en nieuwe eenheden, smidse, markt,
    torens, muren (`wallHp`), molen/gildehuis, bouwloods, academie (nieuwe rij), punten. Plus een tip of het nu zin heeft
    (vrije werkplekken, bevolking in gebruik, voorraad t.o.v. opslag, muur nog open).

35. **Scherp en gedetailleerd terrein in de stad** (feedback met screenshot op de gsm: "gebouwen en figuren zijn goed,
    maar het terrein loopt achterop; veel mooier, scherper, gedetailleerder"). De grond was één afbeelding op 1,25 px per
    wereldpixel (op een gsm ingezoomd 6–8× uitvergroot). Nu tekent de stad ingezoomd het zichtbare deel opnieuw in stukken
    op schermresolutie (tot 6 px per wereldpixel, ook op gsm; `groundhd.js`). Nieuw: plein met kasseien in kringen (bolle
    stenen met schaduwkant en glans, sierringen, mos in de voegen), straten met kinderkopjes in verband en een stoeprand,
    stapstenen op de paadjes, moestuintjes met ruggen en plantjes (kool, sla, bonen, pompoen), grind op de aardewegen,
    fijne grasprietjes/bosbodem/aarde-texturen per resolutie en een fijne korrel over alles. Tijd per stuk in headless
    Chromium (zonder GPU) 15–50 ms; op een toestel met GPU sneller.

36. **Alles scherp, terrein nog mooier** (gevraagd: "alles moet scherp zijn, maak het terrein nog veel mooier").
    Gebouwen, muren en torens krijgen scherpe versies bij inzoomen (zoals de figuren; 6x van een stadscentrum duurt in een
    werker enkele seconden, daarna bewaard in de browser), poortbogen en 2D-stukken volgen de zoom. De boerderij is nu een
    3D-model. Meren scherp in de HD-stukken. Terrein: zacht reliëf met warm licht en koele schaduw, sappige plekken, veel
    meer wilde bloemen in groepjes, grasplukjes met echte sprieten, extra fijn gras van dichtbij, stenen met mos, kiezels
    op de vijveroever, struiken en varens met echte blaadjes.

37. **Aanvalsbewegingen** (gevraagd: "bij gevechten zie je ze hun wapens niet gebruiken; speren moeten steken, zwaarden
    slaan, bogen aanspannen en schieten"). Nieuwe modus `atk` voor de 3D-figuren (en een eenvoudige 2D-terugval), in de
    maat van de echte slagen: zwaard omhoog achter het hoofd en neer, speer terugtrekken en stoten (schild omhoog), boog:
    pijl uit de koker, op de pees, spannen en loslaten op het moment van het schot, lans neer en stoten, werpspeer, bijl;
    wijde stand in het gevecht. Getest in een oefenslag op pc en gsm (ook schutters op de muur).

38. **Gebouwen verplaatsen** (gevraagd: "door een gebouw ingeduwd te houden kan je het verplaatsen"). Ingedrukt houden op
    een gebouw pakt het op; slepen toont het doorschijnend met een groene (mag) of rode (mag niet) voet, de kaart schuift mee
    aan de rand; loslaten zet het neer. Gratis, enkel op vrije bouwgrond; het stadscentrum blijft in het midden. Ingedrukt
    houden naast een gebouw kiest nog altijd je hele leger. Op pc ook via de knop Verplaatsen. Getest met muis en echte
    aanraking (gsm), ook na herladen (de server bewaart het).
    **Aangepast** (feedback: "inhouden lukt niet op mobiel, selecteert mijn leger"): geen lang indrukken meer. Knop
    **Verplaatsen** bovenaan in het gebouwpaneel; dan tikken op de nieuwe plek of het gebouw verslepen, en 'Zet hier'
    (met een muis: klikken zet het neer). Balk bovenaan met 'Zet hier' / 'Stoppen'. Lang indrukken = enkel het leger.

39. **Elk gebouwniveau ziet er anders en beter uit** (gevraagd: "nooit hetzelfde, bv. houthakker 2 → 3; elk tijdperk aparte
    visuals"). Alle niveaus gerenderd en per stap gemeten: goudmijn en werkplaats waren op elk niveau identiek, markt na 2,
    steengroeve, boerderij 3-5, smidse, houthakker, opslag, stal, kazerne amper. Nieuwe modellen met één opbouw (riet → pannen
    → leien + extra bouwsel → aanbouw + vaandels → toren/goud) en zichtbare extra's per niveau; ook de daken van de volkeren
    volgen het niveau, en de eigen stadscentra van de volkeren hebben extra's op niveau 4 en 5. Nu minstens ±15% verschil per
    stap bij alle gebouwen en volkeren (meestal 25-70%). `VERSION` 7: de browser rendert de gebouwen één keer opnieuw.

40. **Muren en poorten verplaatsen** (gevraagd: "op dezelfde manier als gebouwen"). Tik op een muurstuk: bovenaan het paneel
    'Dit muurstuk' of 'Rechte muur (N)' (het hele rechte stuk, poorten gaan mee); op een poort: 'Poort verplaatsen' (de oude
    opening wordt muur). Dan tikken of slepen en 'Zet hier' (muis: klikken). Gratis; vrije bouwgrond; poorten blijven in een
    recht stuk muur; nooit dicht zonder poort. Getest op gsm (aanraking) en pc, ook na herladen.

41. **Wachttoren en andere gebouwen: nieuwe onderdelen per niveau, niet enkel groter** (gemeld: "Griekse wachttoren 2 → 3
    geen verschil"; de %-meting zag 'hoger' als verschil, het Griekse dak ontbrak). Wachttoren, molen, adelshof en kathedraal
    opnieuw gemaakt met per niveau iets nieuws (zie CLAUDE.md), Grieks stadscentrum 5 met verguld dak en beelden, gildehuis 1
    in vakwerk en riet. Alle volkeren nagekeken in overzichten. `VERSION` 8.

42. **Kleine gebouwen achter een groot gebouw kiezen** (gemeld: "achter het stadscentrum kan je ze niet selecteren, en dat
    kan ik niet verplaatsen"). Kiezen gaat nu op de pixels van het beeld; nog eens tikken op dezelfde plek = het gebouw
    erachter; het paneel toont 'Ook op deze plek' met knoppen (handig op een gsm); het gekozen gebouw wordt doorschijnend met
    een gestippelde gouden voet bovenop getekend als er iets voor staat. Een tip verschijnt hooguit 3 keer per toestel.

43. **Per volk: elk niveau ander materiaal en andere details, niet enkel groter** (gevraagd: "ander materiaal, evt. andere
    structuur, herwerk voor elk volk"). Muren volgen per volk een eigen reeks materialen (`CIV_WALL`: leem/riet → … → marmer,
    geglazuurde steen, goud) met eigen versiering (pilasters, hoekstenen, ronde hoeklijsten, lisenen, tegelbanden, rozetten,
    donkere balken); daken krijgen vanaf niveau 4 nokversiering per volk en op 5 goud. Open loodsen van Egypte, Babylon en
    Perzië kregen een plat dak in plaats van een leien zadeldak. Alle 6 volkeren nagekeken. `VERSION` 9.

44. **Fout: wachttoren 3 en 4 toonden de oude 2D-tekening** (gemeld met een schermafbeelding: "niveau 3 ziet er bij mij
    anders uit"). Het model gaf een leeg anker `glow` mee; de werker liep daarop vast en het spel viel terug op 2D. Opgelost
    in het model en in `render-worker.js` (lege ankers overslaan), plus een test die elk model van elk volk en niveau bouwt
    en de ankers nakijkt. Nagekeken in de browser: alle torens 1-5 in 3D.

45. **Snelheid: sneller laden en vlotter bewegen** (gemeld: "door alle visuele aanpassingen werkt het spel slomer, laadt
    en beweegt het trager; zorg dat het zeer efficiënt en vlot blijft"). Gemeten met een uitgebouwde stad (tijdperk 4,
    51 gebouwen, 71 soldaten, 90 dorpelingen), pc en gsm (CPU 4x trager, 4G):
    - Modules laadden in 9 rondreizen na elkaar → nu allemaal tegelijk (`modulepreload`), `/info` + `/state` al vanuit
      `index.html`.
    - 3D-beelden: de werker maakt ze af en bewaart ze; bij de start alles van vorige keer in één keer uit de cache.
      Warm starten: alle 3D klaar na ±4,7 s i.p.v. ±18,6 s op pc; stad zichtbaar na 0,96 s i.p.v. 1,4 s (gsm 4,5 i.p.v. 6,3 s).
    - De resolutie zakte door het trage laden blijvend naar 55-75% (ook op pc: wazig) → nu enkel bij echte traagheid,
      en ze gaat terug omhoog.
    - Bouwbalk en titel zonder `backdrop-filter`; achter een venster 5 beelden/s; grondstukken niet tijdens het slepen.
    - Miniaturen, 2D-bomen en scherpe grond niet meer bij het opstarten; korrels in één pad.
    - Wereldkaart wordt op de achtergrond gebakken: openen 0,4 s i.p.v. 1,3 s op pc.
    Gsm stilstaan 8 → 14 beelden/s, pannen 12 → 17,5 (4x vertraagd, zonder GPU). Alles pixel voor pixel nagekeken.

46. **Tabbladen Mijn leger en Bouwadvies** naast 'Bouwen' (gevraagd: "knop 'mijn leger' die toont hoeveel troepen je hebt en
    van welke types, en 'bouwadvies' met de gebouwen die nog geüpgraded kunnen worden; erop klikken brengt je naar dat gebouw;
    daar zie je ook of je bouwers bezig zijn en waaraan"). Zelfde strook als het bouwmenu: Mijn leger = totaal + een kaart per
    soort (thuis, in je gebied, onderweg/elders, +n in opleiding); Bouwadvies = bouwers (bezig/vrij, elke lopende bouw met
    aftelling) en de gebouwen die je in dit tijdperk nog kan verbeteren (groen omrand = kan nu; ×n = zoveel gelijke gebouwen,
    elke tik toont het volgende). Getest op pc, gsm (390 en 360 breed, ook met troepen gekozen) en liggend.
    Later (gevraagd: "waarom verschijnt [het havenhuis] nog niet in mijn advies"): het advies toonde enkel verbeteringen van
    gebouwen die je al had. Nu staan daarna ook de gebouwen die je in dit tijdperk mag zetten maar nog niet hebt (label
    'nieuw', 'nog te bouwen'); tik = meteen plaatsen (bij het havenhuis verschijnen dan de plekken aan het water).

47. **Paneel sluiten op de gsm** (gevraagd met een screenshot: "zorg dat deze menu's gesloten kunnen worden; bovenaan een breed
    pijltje naar beneden als knop, ter vervanging van de horizontale balk"). Het balkje was enkel versiering. Nu een brede knop
    met pijltje (liggend naar rechts) die bovenaan blijft staan bij het scrollen; tikken of naar beneden vegen sluit het paneel
    en laat het gekozen gebouw/stad/kamp los. Getest op gsm, liggend (915 en 844 breed), tablet, wereldkaart; pc ongewijzigd.

48. **Meldingen: bouwer vrij en aanval op je stad, apart aan/uit** (gevraagd: "notifications voor wanneer er een bouwer vrij
    is gekomen, en voor een binnenkomende aanval; beiden apart aan/uit"). Per toestel drie (sinds punt 59 vijf) schakelaars in 'Meldingen op je gsm'
    (stadsoverzicht en wereldkaart): aanval op je stad (meteen bij vertrek + ±2 min vooraf), een bouwer is vrij, je leger komt
    bijna aan. Getest met de echte routes (twee toestellen, één met aanval uit) en in de browser (pc en gsm).
    De gebruiker gaf het Cloudflare-token daarna het recht 'Account · Workers Scripts · Edit': sinds 25/11 staat de cron-worker
    `rijken-van-de-vallei-meldingen` online (elke minuut; deploylog: "✔ meldingen worden elke minuut verstuurd"). Zonder dat
    recht zouden 'bouwer vrij' en de ±2 min-melding pas uitgaan bij het eerstvolgende verzoek van eender wie.

49. **Oorlog loont, bots in golven** (zie §3): meer buit per tijdperk, krijgsbuit voor de winnaar, meer gevechtspunten;
    bots enkel tegen ongeveer even sterke spelers en clanaanvallen in golven van 10 minuten (cron-worker laat ook bots spelen).

50. **Android vlotter** (gemeld: "nog behoorlijk laggy, vooral op mijn Android-gsm; op iPhone vrij vlot"). Oorzaak die we
    zonder toestel konden vinden: Chrome op Android tekent op schermen van 90/120 Hz tot 2x zoveel beelden als Safari op een
    iPhone (die begrenst op 60), en Android-gsm's melden 8 kernen waardoor ze liggend de zware pc-instellingen kregen.
    Nu: hooguit ±60 beelden/s (`FX.Pacer`), Android altijd licht, ondoorzichtige canvassen, resolutie sneller omlaag op
    een aanraakscherm. Nog niet getest op een echt Android-toestel: vraag de gebruiker of het beter is.

51. **Ontdekkingen in de mist: gebouwd en weer weggehaald** (25/11). Op de vraag "niet genoeg te beleven in de fog of war"
    kwamen er 9 plekken per stad (schatten, ruïnes met relikwieën, uitkijkheuvels, reizigers, rovershol). De gebruiker vond dat
    "niet oké" en liet alles terug weghalen. Niet opnieuw toevoegen zonder het eerst te vragen. `ensureTerritory` ruimt de restjes
    op (`s.relics`, `s.terr.sites`, gevechten tegen 'den', tochten met opdracht 'site').

52. **Rozenwacht verplaatst** (gevraagd: "verplaats de 2 spelers van de Rozenwacht naar een andere random plek; nu zitten 5
    spelers veel te dicht bijeen"). Eenmalige opdracht `move-rozenwacht-1` in `ONE_OFF` (`relocate.js`, tot 27/11), uitgevoerd door
    de cron-worker binnen de minuut na de publicatie. Daarnaast een knop 'Clan verplaatsen' in `/admin.html`.

53. **Lag en "Ongeldig antwoord van de server" bij het aanmelden** (gemeld 25/11). Onderzoek met een proefwereld (16 steden,
    8 bots, 6 dagen bezig) in `node:sqlite` via de echte `handle()`, CPU zonder SQLite-tijd, warm en in een vers proces:
    - `/map` 13–18 ms CPU warm (koud ±49 ms), `/leaderboard` ±5 ms: ze rekenden elke stad volledig bij (`advance`), en dat
      bouwt telkens het gebied rond de stad op (`territory()`: 2–3,7 ms per stad, koud 13 ms). Nu `settleBuilds`: 2,8 en 1,4 ms.
    - `territory()` 2,4x sneller (vooraf-test in plaats van `Math.hypot` per tegel; 600 steden nagekeken: identiek).
    - Sinds de bots elke minuut spelen, stapelden aangekomen legers zich op tot iemand het spel opende: dat verzoek moest ze
      allemaal verwerken (tot 45 D1-vragen, ±40 ms koud) → Cloudflare gaf een foutpagina ("Ongeldig antwoord"). Nu verwerkt de
      cron-worker ze elke minuut; gewone verzoeken enkel hun eigen legers (hooguit 2) en geen bots/meldingen meer (`world.cron_at`,
      migratie `0009`, ook indexen op `sessions(player_id)` en `players(team_id)`).
    - `/state` 22 → 12 vragen, 3,9 → 0,7 ms. De browser probeert bij een foutpagina zelf opnieuw.
    Gratis limieten (geschat voor ±8 spelers): ruim onder 100k verzoeken/dag, 5M gelezen en 100k geschreven rijen per dag.

54. **Ongelezen chat duidelijk zichtbaar** (gevraagd: "als er een ongelezen chatbericht is, team of globaal, zorg dat het
    duidelijk zichtbaar is"). Rood getal op de Team-knop dat pulseert, een rode knop 'n nieuwe berichten' bovenaan op de kaart
    (opent meteen de chat op het juiste kanaal), '(n)' in de titel van het tabblad, een getal per kanaal en een melding met
    wie wat schreef (tik = naar de chat). Geen extra verzoeken: zit in de gewone peiling van 20 s. Getest op pc, gsm en liggend.

55. **Mooiere poorten** (gemeld: "de poorten van de muur vind ik niet zo mooi vergeleken met de rest"). Vroeger: twee gewone
    muurtorens met een vlakke getekende balk en platte bruine deuren. Nu een 3D-poortgebouw dat per muurniveau beter wordt
    (houten torens met loopbrug → stenen voet en dakjes → stenen poortgebouw met boog en valhek → vaandels en wapenschild →
    torenspitsen en goud), met deuren en valhek die echt opengaan (4 standen) en fakkels die 's nachts gloeien.

56. **Havenhuis en vissersbootjes** (gevraagd: "vanaf de tweede tijd een Havenhuis aan een meertje of rivier in het dorp;
    vissersbootjes bemand met dorpelingen, max. 4; vissen gaat sneller dan de boerderij; heel mooi en upgradebaar"). Vanaf het
    Bronstijdperk op een vrije tegel naast water (blauwe plekken bij het plaatsen; de vijver ligt net buiten het dorp, dus het mag
    tot 4 ringen voorbij je bouwgrond). Eén bootje per niveau (max. 4, 120 hout + 40 voedsel, 15 min), 2 vissers per bootje,
    24 voedsel/u per visser (boer 16) en +8% per niveau. Nieuwe taak 'Vissers' bij de dorpelingen en 'Vissen' als bestemming
    voor nieuwe dorpelingen. 3D: steiger naar het water; 1 vissershut met netten, 2 stenen voet en pannen, 3 kraan en lantaarn,
    4 visafslag met luifel, 5 vuurtoren; per volk eigen muren en daken. Bootjes (roeiboot → zeil → kajuit en lantaarn) varen
    rondes op de vijver en vissen (kringen, kielzog, springende vis); lege bootjes liggen aan de steiger.
    Later gevraagd: "als een speler een haven heeft gebouwd, zorg dat de fog of war met 3x3 daarrond weg gaat": nu nooit mist
    in een vierkant van 3 tegels rond het havenhuis (7×7 tegels, `FISH.sight`), ook al ligt het aan de rand van je gebied.

57. **Barbaren worden sterker en vallen je dorp aan** (gevraagd: "hoe langer de speler wacht op het dorp te raiden, hoe
    sterker ze worden en hoe groter de kans dat ze je dorp eens aanvallen. Als dat het geval is, krijgt de speler een
    melding dat hij 15 minuten de tijd heeft om het gevecht zelf te spelen. Indien niet, gebeurt het automatisch.").
    Er bestonden al overvallen (om de 20–40 u, automatisch, 90 s waarschuwing). Nu: het kamp groeit per dag (tot 3×),
    de kans op een overval groeit mee, en een overval kondigt zich 15 minuten aan: keuzevenster 'Zelf verdedigen' /
    'Automatisch', rode balk bovenaan met aftelling, pushmelding. Zelf verdedigen = een live belegering in je eigen stad
    tegen de barbaren (de computer leidt hen, ze komen uit de richting van hun kamp). Een groot kamp verwoesten geeft
    meer buit. Getest op pc en gsm (venster en balk passen op 390 breed).

58. **Replay van automatische slagen** (gevraagd: "als er een gevecht 'automatisch' verliep, achteraf een replay van hoe de oorlog
    is gegaan zonder zelf te besturen; tot 24 uur na de aanval of verdediging"). De server bewaart per automatische slag een klein
    recept (±1,5–5 kB, tabel `replays`, enkel als er een echte speler bij is); de browser speelt de slag na met de bestaande
    slagmotor (computer tegen computer, `replayBattle`) en stuurt ze bij (`setFate`), want het automatische gevecht (`resolveBattle`)
    en de live slag zijn verschillende modellen: zonder bijsturing won in de proef soms de andere kant. Nu: winnaar altijd juist,
    verliezen van de verliezer exact (wie vlucht wordt neergehaald), van de winnaar ±80% (sinds punt 60 exact); een slag duurt ±0:30–2:40. Knoppen:
    pauze, 1×/2×/4×/8×, Einde, Opnieuw; eindscherm met de cijfers van het rapport. Ook voor roverskampen, voor 'Automatisch' gekozen
    slagen (uitslagkaartje) en voor overvallen van de barbaren (logboek). Getest: Node (determinisme na JSON, winnaar en verliezen,
    routes, 24 u-grens, rechten) en in Chromium op pc, gsm rechtop en liggend.
    Onderweg gevonden: rook boven puin van een muur op tegels met negatieve coördinaten gaf een negatieve straal (`A.smoke`), waardoor
    de rest van het beeld niet getekend werd (ook in gewone belegeringen). Opgelost.

60. **Replay exact** (gemeld: "rapport zegt dat ik 2 van de 5 troepen kwijt ben, in de replay ben ik niets verloren; het moet
    juist zijn"). De bijsturing werkte op levenspunten per soort: de winnaar verloor in de replay ±80% van zijn verliezen en
    gewonde soldaten bleven op het scherm 'leven'. Nu telt ze gesneuvelde soldaten per soort (zoals de teller bovenaan), voor
    beide kanten exact: de verliezer blijft overeind tot de winnaar zijn verliezen heeft en mikt dan op de soorten die nog moeten
    vallen; vastgelopen? Dan trekken die regimenten naar de vijand, en als laatste redmiddel een gerichte klap van de dichtste
    vijand. Het stadscentrum schiet mee (de verdediging door dorpelingen/bezetting uit het automatische gevecht). Gemeten op 350
    willekeurige slagen: 0 fouten. Oude replays (al bewaard) spelen nu ook exact.

59. **Meldingen: aanval op je stad en op een clanlid, meteen bij vertrek** (gevraagd: "extra opties om meldingen aan te zetten:
    als je aangevallen wordt, direct als de aanval geïnitieerd wordt; als je teamlid aangevallen wordt, ook direct; standaard aan").
    'Meteen bij vertrek' bestond al, maar zat met de ±2 min-melding en de barbaren onder één schakelaar. Nu vijf schakelaars per
    toestel: Aanval op je stad (meteen), Aanval op een clanlid (meteen, "stuur versterking"), Aanval komt bijna aan (±2 min +
    barbaren), Een bouwer is vrij, Je leger komt bijna aan. Nieuwe soorten staan standaard aan; wie vroeger 'aanval op je stad'
    uitzette, houdt 'meteen bij vertrek' uit (migratie `0012`). Getest met de echte routes (twee spelers in een clan, elk twee
    toestellen, één met de schakelaar uit; een speler van een andere clan krijgt niets) en het kaartje in de browser.

61. **Clans wisselen, verraad en privéberichten** (gevraagd: "je bondgenoten clan kan verlaten als je wil; toetreding vragen bij
    een andere clan of uitgenodigd worden; rechtstreeks chatten om te onderhandelen; je bondgenoot aanvallen als die nog je
    bondgenoot is = verraden"). `functions/lib/clan.js` + migratie `0013` (`clan_invites`, `dms`, `teams.founder`,
    `players.clan_at`/`traitor_at`).
    - Team-venster: uitnodigingen en verzoeken bovenaan (aanvaarden/weigeren), lidkaarten met 'Bericht' (en 'Uit de clan zetten' bij
      een verrader), chat met tabbladen Clanchat / Iedereen / **Privé** (gesprekken + nieuw gesprek met eender welke echte speler),
      'Clans in de vallei' (toetreding vragen, uitnodigen, bericht), 'Wacht op antwoord' (intrekken) en 'Clan verlaten' (naam kiezen).
    - Wereldkaart, stad van een andere speler: Bericht, In je clan uitnodigen, Vraag om bij zijn clan te komen. Stad van een
      bondgenoot: Bericht en een uitklapper 'Verraad…' met Bondgenoot aanvallen / Verkennen (bevestigen).
    - Regels (`CLAN`): hooguit 4 leden (of de teamgrootte als die groter is); na een wissel 6 uur wachten (buitengezet: niet);
      uitnodigingen vervallen na 3 dagen; vroeg de andere kant het al, dan is de wissel meteen rond. Bij een wissel komen troepen bij
      de oude clan naar huis (en die van hen bij jou), keert versterking onderweg om en keren aanvallen tussen jou en je nieuwe clan
      om. Een lege clan verdwijnt. Computerclans nemen niemand op; bots wisselen nooit en lezen geen privéberichten.
    - Verraad: het slachtoffer en de clan zien een rood leger ("Verraad door …"), krijgen een gsm-melding met "Verraad", de
      rapporten beginnen met "Verraad:" en de clanchat meldt het. Troepen van de verrader die in de stad gestationeerd staan, vechten
      niet mee. In een live slag krijgt de verrader een andere kleur. De clan kan de verrader 3 dagen lang buitenzetten.
    - Nieuwe spelers worden niet automatisch in een zelf gestichte clan gezet, en komen bij de steden van hun clan terecht.
    - Getest: `tests/clan.test.js` (echte routes, `node:sqlite`) en in Chromium op pc, gsm rechtop (390) en liggend (915).
    - Gsm-melding bij een nieuw privébericht (en clan/iedereen): sinds 30/11, zie punt 78. Bij een uitnodiging nog niet (enkel in het spel).

62. **Nieuws: een updates-pagina** (gevraagd: "een 'updates' pagina waar per volwaardige update of verandering aan het spel een
    artikel wordt geschreven over wat er veranderd is, zodat spelers op de hoogte blijven"). Knop **Nieuws** (bazuin van een heraut)
    in het menu, tussen Ranglijst en Hulp, met een rood getal en één melding per nieuw artikel; het venster toont de artikels
    (nieuwste open, ongelezen met een gouden rand en 'nieuw'). Ook los op `/updates` (link op het aanmeldscherm en in de hulp).
    Eerste artikel: clans wisselen, privéberichten en verraad (punt 61). Getest op pc, gsm 390 en 360 breed (8 knoppen passen) en
    liggend; een nieuwe speler krijgt oudere artikels niet als 'nieuw'.

63. **Troepen ontslaan** (gevraagd: "mogelijkheid om je leger wat in te krimpen: ik wil een ram maken, maar mijn stad zit met
    volle populatie"). Soldaten die thuis zijn ontslaan: hun plaats in de bevolking komt meteen vrij en ze geven 25% van hun kosten
    terug (zoals afbreken). Knop **Troepen ontslaan** bij Leger thuis, kaartje **Ontslaan** in Mijn leger, en bij een eenheid die
    niet meer past (bv. de ram) een knop "Troepen ontslaan om plaats te maken": het venster rekent uit of er genoeg plaats
    vrijkomt. Niet tijdens een slag in je eigen stad. Nieuwsartikel nr. 2. Getest op pc, gsm en liggend.

64. **Idee: belegering (een stad uithongeren)**: uitgewerkt in `docs/idee-belegering.md`, **nog niet gebouwd** (gevraagd:
    "werk het idee uit, maar nog niet implementeren"). Wacht op de keuzes van de gebruiker (open vragen onderaan dat bestand).

65. **Olifant en stormram in 3D** (gemeld: "de olifanten zien er grafisch echt niet oké uit, de ram ook niet; werk ze bij zodat
    ze veel beter zijn vergeleken met de rest"). Ze waren nog oude 2D-tekeningen tussen 3D-troepen. Nu eigen 3D-modellen in dezelfde
    stijl: oorlogsolifant met gerimpelde huid, kleed en kopkleed in teamkleur met goud, slagtanden met gouden punten, torentje met
    boogschutter, mahout op de nek; loopt poot per poot, slurf zwaait; aanval = kop omlaag (stoot), dan kop en slurf omhoog.
    Stormram: overdekt onderstel met spaakwielen die draaien, dak van huiden met touwen, schilden en vaandel in teamkleur, stam aan
    kettingen met een ijzeren ramskop die naar achter zwaait en toeslaat. In de stad, in de veldslag (ook de oefenslag) en als
    teken op de wereldkaart. Bekeken in modelbladen (alle 8 beelden) en in het spel. Kameel en strijdwagen zijn nog 2D.

66. **Grotere gebouwen** (gevraagd: "sommige gebouwen 2x2 of zelfs 4x4 i.p.v. alles 1x1: belegwerkplaats, stal, academie,
    gildehuis, kazerne, schietbaan, markt, bouwloods 2x2, monument 4x4; correct herontworpen; wie het gebouw al had, krijgt een
    melding om het te herplaatsen, zonder bouwtijd of kosten"). `size` in `BUILDINGS`; `SIZE_V`/`GREW` in `rules.js`.
    - Oude steden: `growBuildings` (in `ensureTerritory`, dus op server én browser) zet `s.szv`; elk vergroot gebouw dat op zijn
      plek niet meer past, krijgt `b.rp` (= opnieuw plaatsen) en de stad `s.szm` (melding). Zo'n gebouw blijft werken (training,
      bonus, punten), staat niet op de kaart (`isPlaced`, ook niet in `occupied`, slag, replay, aankleding) en kan niet verbeterd
      worden tot het staat. Plaatsen = de gewone `/move` (`doMove` wist `rp`): gratis en meteen. Bots plaatsen zelf (`placeNear`).
    - Browser: venster 'Gebouwen zijn groter geworden' (één keer per stad en toestel, `rvs-grew-<stad>`; komt terug na het
      welkomstvenster), gouden knop `#rpPill` bovenaan de stad, kaart in het stadsoverzicht. Tik = `placeNext` → `startMove`
      op de dichtste vrije plek; na 'Zet hier' meteen het volgende.
    - 3D: hetzelfde gebouw (`xf`: geschaald en naar achter geschoven) op een erf (`BIG` in `models3d.js`: kazerne strobaarden
      en wapenrekken, schietbaan doelen met schutters, stal paarden en drinkbak, markt kraampjes, belegwerkplaats een ram,
      academie fontein en beelden, gildehuis binnenplaats met hijskraan, bouwloods muur in de steigers; monument een getrapt
      plein met zuilen, beelden en vuurschalen), per niveau meer. `VERSION` 11. 2D-terugval opgeschaald (`bScale`, `artSize`).
    - Nieuwsartikel nr. 4. Getest: `tests/sizes.test.js`, bots 14 speldagen (geen overlap), browser op pc, gsm en liggend.

67. **Dorpelingen ontslaan** (gevraagd: "zorg dat je ook dorpelingen kan ontslaan om plek vrij te maken voor leger"). Het venster
    **Ontslaan** (punt 63) toont nu soldaten én dorpelingen, per taak (zonder werk, voedsel, hout, steen, goud, vissers): `doDismiss(s,
    units, vill)` in `sim.js`, `/dismiss` met `villagers`. Een kwart van de kosten terug, je houdt er altijd `DISMISS.minVillagers` (5)
    over (alle dorpelingen, ook in je gebied), enkel wie thuis is. Het venster toont hoeveel je dorp per uur minder opbrengt. Knoppen:
    **Dorpelingen ontslaan** in de kaart Dorpelingen (dorpelingen bovenaan), het kaartje Ontslaan in Mijn leger, en bij een
    soldaat die niet meer past "Troepen of dorpelingen ontslaan om plaats te maken". Nieuwsartikel nr. 5. Getest: `tests/dismiss.test.js`
    en in Chromium op pc, gsm en liggend.

68. **Rustige stad** (gevraagd: "een knop om beweging in je stad uit te zetten om het spel soepeler te laten werken: geen
    dorpelingen die rondlopen, geen troepen, molens bewegen niet, geen vlinders, eendjes, rook of wapperende vlaggen; wel de random
    events houden; je moet het weer kunnen uitzetten"). Knop met een lopend mannetje rechts in de stad (onder dag/nacht), doorstreept
    als het aan staat; per toestel onthouden. Ook stil: schapen, vogels, wolkenschaduwen, water, bomen, bootjes (aan de steiger),
    vonken, stof en de bouwvakker. Blijven: vondsten, groepen in je gebied, gevechten, kamp en overvallen; je soldaten zie je als je
    je leger kiest (lang indrukken). Gemeten (kleine stad, 14 dorpelingen, 20 soldaten): JS-tijd per beeld pc 1,3 → 0,9 ms, gsm
    1,1 → 0,5 ms; in een grote stad meer. Nieuwsartikel nr. 6, uitleg in de hulp ('Loopt het spel traag?'). Getest op pc, gsm en liggend.

69. **Karavanen: één per 8 uur naar dezelfde speler** (gevraagd: "stel een limiet in dat een speler maar 1 karavaan naar eenzelfde
    speler kan sturen om de 8 uur"). `MARKET.tradeGapMs`; per ontvanger (speler-id) in `s.tradeAt` van de verzender, want marsen
    worden bij aankomst gewist. Server weigert met klokuur van de volgende; een geweigerde karavaan kost niets. Het venster
    Grondstoffen sturen, de wereldkaart en de markt tonen wanneer het weer kan. Bots volgen de regel: in een proef van 2 dagen
    stuurde een gulle bot 24 karavanen (om de 2 u) zonder limiet en 6 (om de 8,00 u) met. Echte tijd, zoals `CLAN.switchMs`.
    Nieuwsartikel nr. 7. Getest: `tests/trade.test.js` (echte routes, nepklok) en in Chromium op pc en gsm.

70. **Haperen bij schuiven en zoomen op gsm** (gemeld met een video: "behoorlijk laggy, ook met alle beweging uit; inzoomen,
    uitzoomen en bewegen voelt niet vlot"). Video (Android, 60 Hz opname): tijdens het bewegen ±40 bps, maar 24 haperingen > 40 ms
    in 11 s, tot 270 ms. Oorzaken (gemeten met een uitgebouwde stad, Pixel 7-emulatie, CPU 4x, echte aanraakgebaren via CDP):
    nieuwe scherpe grondstukken (200-360 ms per stuk van 512 px), scherpere 3D-versies die bij elke zoomstap aangevraagd werden
    (werkers bezetten de snelle kernen), en het bakken van de wereldkaart in de eerste minuut (stappen tot 187 ms). Aangepakt:
    kleinere stukken op aanraakschermen, geen nieuwe stukken tijdens een gebaar (daarna één per beeld), resolutie vast tijdens het
    knijpen, terugval op de vorige resolutie, geen scherpe 3D-aanvragen tijdens een gebaar, wereldkaart pauzeert bij aanraken en
    heeft kleinere stappen (max ±100 ms). Langste hapering tijdens het gebaar: schuiven 696 → 157 ms, inzoomen 417 → 123 ms,
    uitzoomen 275 → 90 ms (proef-gsm 4x vertraagd, zonder GPU). Nieuwsartikel nr. 8. Nog niet op een echt Android-toestel
    nagemeten: vraag de gebruiker om een nieuwe video. Zie CLAUDE.md › Snelheid.

71. **Adelshof: waarom geen edelman? En Adelshof en monument mooier** (gevraagd: "waarom kan je in het edelhuis geen edelmannen
    maken? Maak dit gebouw mooier, momenteel niet speciaal genoeg; hetzelfde voor het monument"). De code werkte (nagebootst in een
    stad in het Kroontijdperk); de reden stond enkel als klein rood zinnetje. Nu een lijstje met vinkjes in het Adelshof
    (`nobleNeeds`/`nobleNeedsHtml` in `ui.js`, iconen `check`/`cross`): Kroontijdperk, Adelshof af, geen edelman in opleiding,
    plaats (1 per niveau, ook onderweg), 5 plaatsen in de bevolking (knop ontslaan) en grondstoffen (wat ontbreekt + hoe lang nog).
    Adelshof opnieuw ontworpen als paleis met een gouden kroon; monument per volk een wereldwonder (zie CLAUDE.md › 3D).
    `VERSION` 12. Nieuwsartikel nr. 9. Nagekeken met modelbladen (alle volkeren en niveaus) en in het spel op pc en gsm.

72. **Gildehuis: hoe werkt het, en wat brengt de Kroontijd?** (gevraagd: "ik kan er niets maken in de 4e tijd en zie niet waarom;
    het gebouw lijkt niet op de mocks; er zijn geen nieuwe gebouwen in het 5e tijdperk, wat zijn de voordelen?"). Het gildehuis was
    altijd al passief (+3% van alles per niveau); het paneel zei dat niet. Nu een kaart **Werkt vanzelf** (`boostHtml`, ook voor de
    molen) met de opbrengst per uur (stad met en zonder het gebouw), alle bonussen samen en wanneer het volgende niveau kan;
    beschrijving en hulp aangepast. 'De mocks' = het getekende kaartje in het bouwmenu (stenen huis met trapgevel); het 3D-model was
    op niveau 1 vakwerk met riet. Nu trapgevel + pannen vanaf niveau 1 (verschil per niveau nog 21-43%), `VERSION` 13.
    De Kroontijd had wel nieuwe gebouwen (Adelshof, kathedraal), maar dat stond enkel in een klein zinnetje bij het stadscentrum en
    als 'grijs' kaartje. Nu 'Nieuw in het …' (`unlocksHtml`: gebouwen/eenheden met plaatje + lijstje) en een label 'Kroontijd' op
    gebouwen van een later tijdperk in het bouwmenu. Hulp: bouwgrond groeit tot en met het Gildentijdperk (niet in de Kroon).
    Nieuwsartikel nr. 10. Nagekeken in het spel op pc, gsm en liggend, en met een modelblad (alle volkeren en niveaus).
    Idee (nog niet gebouwd, de gebruiker beslist): het gildehuis een actieve functie geven.

73. **Trouw, monument en priesters** (gevraagd: "hoe snel komt trouw terug? kan het monument helpen? wat doet een kathedraal? laat
    die priesters maken die het leger moed geven, zodat het minder snel vlucht"). Monument +0,5 trouw/u per niveau (`loyalty` op
    het gebouw, `loyaltyRegen` telt alle gebouwen). Nieuwe eenheid **priester** (zie §3 en CLAUDE.md): automatische slag (`faith`),
    live slag (`blessTick`, `r.bl`, `aiFollow`), 3D/2D-figuur, kathedraalpaneel met uitleg (`priestHelpHtml`), oefenslag met 2
    priesters per kant. Bots trainen (nog) geen priesters. Tests: geloof in de automatische slag, trainen, live slag (zegen, volgen,
    nooit in de aanval, deterministisch), replay met priesters. Nieuwsartikel nr. 11. Nagekeken in het spel (kathedraal, oefenslag).

74. **Katapult** (gevraagd: "naast een ram ook een katapult die van op afstand de muur kapotschiet, heel traag; eerst onderzoek in
    de Academie, daarna nog een upgrade met brandende projectielen; de afstand is ook die van boogschutters op de muur en van torens
    vlak achter de muur, afhankelijk van hun niveau"). Zie §3 en CLAUDE.md. Nieuwe onderzoekssoort Belegering (2 rijen), torenbereik per
    niveau, 3D-model met schietbeweging, oefenslag met een katapult. Bots bouwen (nog) geen katapulten. Tests: onderzoek nodig,
    automatische slag, live slag (van op afstand, terug geraakt, bres, vlammen, deterministisch), replay. Nieuwsartikel nr. 12.
    Nagekeken in het spel (Academie, belegwerkplaats, oefenslag op pc en gsm).

75. **Open veldslag** (gevraagd: "als je aangevallen wordt, kan je de aanvallers tegemoet gaan voor een open veldslag om je
    grondstoffen te beschermen; win je, dan keren de overlevers per team naar huis; verlies je, dan kan de aanvaller beslissen verder te
    gaan naar de stad met wat overblijft; troepen tegemoet sturen door op de troepen onderweg te klikken op de kaart"). Zie CLAUDE.md.
    Keuzes: enkel je eigen troepen van thuis (geen edelman), enkel tegen een aanval op je eigen stad, één onderschepping per aanval
    (en na een slag nooit opnieuw, zie 115);
    de aanvaller stoot standaard door en kan daarna nog terugkeren (knop Terugkeren); bij beide offline automatisch. Gemeten in
    proefslagen op het open veld: legers starten ±8-10 tegels uit elkaar, een slag duurt ±15-50 s. Bots gaan (nog) niemand tegemoet.
    Tests: ontmoetingspunt, echte routes (tegemoet, verliezen, winnen en doorstoten, terugkeren, live keuze, verlaten slag afgerond),
    replay. Nieuwsartikel nr. 13. Nagekeken in het spel (wereldkaart gsm en pc, venster, keuze, live slag, rapport, replay).
    **Verkenningen tegemoet gaan** (kan niet meer sinds 2/1, zie 218; gevraagd 5/12: "je kan verkenners tegemoet gaan met gewoon leger ook"; uitdrukkelijk **geen
    nieuwsartikel**): dezelfde knop 'Tegemoet gaan' bij een vijandelijke verkenning op je eigen stad. Geen slag: `catchScouts` in
    `battle.js` = elke soldaat vangt één verkenner (niet: edelman, priester, belegeringstuig; `INTERCEPT.noCatch`, `canCatch`).
    Minstens evenveel vangers = allemaal gevangen; anders een deel (zoals `resolveScouting`) en de rest trekt verder (`fought = 1`),
    waar verkenners in de stad ze nog kunnen vangen. De vangers keren ongedeerd terug; geen punten of buit. Rapport `scoutfield`
    voor beide (de verkenner ziet niet welke troepen hem opwachtten). `scoutClash` in `game.js`.
    Vangnet (ook voor aanvallen): komt een aanval/verkenning aan terwijl een onderschepping die eerder moest ontmoeten nog niet
    verwerkt werd (bv. enkel de aanvaller peilde, `mine`-filter), dan eerst die ontmoeting (`resolveMarch`).
    Het venster toont 'onbekend aantal verkenners' i.p.v. 'onbekende troepen'. Tests: `tests/marches.test.js`.

76. **Spelers verwijderen** (gevraagd 29/11: "verwijder de spelers 'Johannes Paulus  II' en 'burcht van Matthyyy', ze spelen niet
    meer; verwijder ook de clan waar ze in zaten"). `functions/lib/remove.js` (`removePlayers`): zoekt op naam van de speler of
    van zijn stad (hoofdletters/spaties tellen niet; enkel echte spelers; meer dan één treffer = overslaan) en haalt de speler, zijn
    stad, legers, gestationeerde troepen, rapporten, sessies, meldingen, uitnodigingen, privéberichten en slagen weg. Legers van
    anderen naar zijn stad (of hem tegemoet) keren om met hun lading, troepen van anderen in zijn stad gaan naar huis (elk met een
    rapport), zijn vazallen zijn vrij (`freeVassal` 'gone'), uit replays verdwijnt enkel zijn toegang. Een clan die zo leeg wordt,
    verdwijnt (met chat en uitnodigingen); zitten er nog anderen in, dan blijft ze. Uitgevoerd als eenmalige opdracht
    `remove-gestopt-1` in `ONE_OFF` (relocate.js, tot 6/12; `remove: [...]` naast `team`) door de cron-worker. Ook in `/admin.html`:
    'Speler verwijderen' (`/admin/remove`). Controle zonder database: `/api/info` telt de spelers (14 vóór de opdracht).
    Tests: `tests/remove.test.js`.

77. **Eén muurring per stad, katapult van ver** (gevraagd 30/11: "spelers zetten 5 lagen muur om hun stad ondoordringbaar te maken;
    zorg dat ze niet oneindig veel muren kunnen zetten, wel genoeg om hun dorp goed te omringen, scalend per stadhuisniveau; doe
    simulaties per niveau; geen verschillende lagen; wie dit had, wordt vlot overgezet naar minder muren, hun muurniveau blijft;
    en katapulten moeten van ver muren kunnen beschadigen zonder zelf op afstand geraakt te worden"). Zie §3 en CLAUDE.md.
    - Simulatie (script in de scratchpad, 40 steden per niveau uitgebouwd door het botbrein en ook vrij verspreid): ring langs de rand
      van de bouwgrond met hoeken = 44/52/60/68/68 (zonder hoeken 40/48/56/64/64); de kleinste ring rond alle gebouwen is altijd
      korter (hooguit 25/46/54/62/64); met 12 loten 110-139 (±3-11 extra per lot). De bot-ring (ring 1 met hoeken, 52) past.
    - Oude steden (`WALLS.v`, `trimWalls` in `ensureTerritory`): enkel de buitenste ring blijft (lagen weg; te lang = eerst de overbodige
      hoeken, anders de volgende ring), poorten in die ring blijven, het muurniveau blijft, de rest wordt terugbetaald (muurstuk aan de
      prijs van het huidige niveau, poort volledig). Een venster 'Je muren zijn aangepast' (één keer per stad en toestel, de eerste week)
      en een regel in het muurpaneel. Proef: 5 lagen (215 stukken) → 68, +538 hout en +1610 steen.
    - Katapult: zie §3. Replays met katapulten (40 willekeurige slagen): 0 fouten, geen eindvangnet (de verliezer laat zijn katapulten
      vluchten in een replay, anders vallen ze nooit). Nieuwsartikel nr. 14. Tests: `tests/walls.test.js`, katapulttests in
      `tests/game.test.js`. Nagekeken in de browser op pc, gsm en liggend (venster, teller op het muurkaartje, balk, paneel).

78. **Meldingen bij een nieuw chatbericht** (gevraagd 30/11: "extra optie om meldingen te krijgen als er een chatbericht binnenkomt,
    privé, openbaar en clan; standaard aan; uit te zetten zoals alle andere meldingen"). Zesde schakelaar 'Nieuw chatbericht' (één voor
    de drie kanalen, zoals gevraagd), migratie `0015`. Versleutelen kost ±1,5 ms CPU per toestel (gemeten in Node) en een bericht aan
    iedereen kan naar tientallen toestellen gaan: daarom markeert een bericht enkel de toestellen (`markChat`) en gaan de meldingen in
    porties uit (`notifyChats`): 2 meteen na het bericht, 2 bij elke peiling en 3 per minuut in de cron. Gemeten (12 spelers, 24
    toestellen): bericht ±3,5 ms, cronbeurt ±5 ms, peiling met 2 meldingen ±5,6 ms CPU. Wie meer berichten kreeg voor zijn melding
    uitging, krijgt er één ('+2 andere nieuwe berichten'); wie sinds het bericht het spel open had (`last_seen`), krijgt er geen; de gsm
    toont niets als het spel in beeld is en het spel ruimt een chatmelding op zodra je het opent. Tik = dat gesprek openen. Bij een
    bericht aan iedereen in een grote groep kan de laatste melding een paar minuten later komen. Nieuwsartikel nr. 15.
    Tests: `meldingen: chatberichten …` en `inhoud van een chatmelding` in `tests/game.test.js`. Nagekeken in de browser (pc en gsm).

79. **Terugroepen, verborgen legers en wat je troepen na een open veldslag kunnen vertellen** (gevraagd 30/11: "als niemand van het leger
    dat tegemoet gaat het overleeft en het verliep automatisch, geen rapport over welk leger er onderweg is; manueel zie je het leger, vlucht je
    (terugtrekken), dan een rapport met wat vraagtekens; volledig vernietigd = geen rapport over dat leger. De verdediger ziet enkel 'troepen'
    onderweg, niet welke (nu is een ram zichtbaar op het pad); enkel bij aanvallen van bondgenoten zie je wat er gestuurd wordt. Opgestuurde
    troepen kunnen cancellen en terug naar huis brengen"). Zie CLAUDE.md (open veldslag, terugroepen).
    - De samenstelling van een vijandelijk leger werd al sinds 21/11 niet naar de verdediger (of zijn clan) gestuurd: nagekeken met de echte
      routes en in de browser (de verdediger ziet twee soldaten met een vlag en 'onbekende troepen', de aanvaller en zijn clan zien de ram).
      Waarschijnlijk zag de gebruiker zijn eigen aanval. Nu vastgelegd in een test.
    - Rapport van wie tegemoet ging: gewonnen = alles; verloren maar overlevenden (gevlucht, teruggetrokken of taaie hoplieten) = vluchtige
      blik; niemand terug = niets (ook geen replay). Nieuw: in een zelf bestuurde open veldslag kan ook de verdediger zich terugtrekken.
    - Terugroepen: aanval, verkenning, versterking en tegemoet; karavanen niet (die tellen voor de limiet van 8 uur).
    - Tests: `tests/marches.test.js`. Nagekeken in de browser (wereldkaart vanuit aanvaller, verdediger en clanlid; beide rapporten).
      Nieuwsartikel nr. 16.
80. **Database naar West-Europa** (gevraagd 1/12: "de database staat in Oost-Amerika (ENAM), we spelen allemaal vanuit België:
    heeft dat impact?" en daarna "kan je ze zonder impact verhuizen naar West-Europa?").
    - Waarom: Pages Functions draaien in het datacenter bij de speler (Brussel/Amsterdam), elke D1-vraag ging over de oceaan
      (±80–100 ms). `/state` doet ±12 vragen na elkaar (±1 s), `/battle` 4–5 (±0,45 s, terwijl de server maar 0,7 s marge
      heeft voor bevelen in een live slag). In West-Europa: enkele ms per vraag.
    - Een D1-database kan niet van regio veranderen: `scripts/d1-move.sh` (gebruikt door `deploy.sh`) maakt `rijken-db-eu` in
      `weur`, zet de oude in onderhoud (`world.maintenance`, migratie 0016: server 503, cron doet niets), exporteert, importeert,
      telt elke tabel na, publiceert met de nieuwe en laat de oude als reservekopie (`config.verhuisd_naar`). Enkel als er geen
      slag loopt; anders uitgesteld tot een volgende deploy. Eerst wachtte het ook tot
      niemand speelde en er geen aanval op komst was; de gebruiker vroeg daarna "start nu, ook als er gespeeld wordt" en "laat
      aanvallen je niet tegenhouden: pauzeer ze tijdelijk, timers gaan kort op pauze". Daarom `reopen`: bij het heropenen (van
      de nieuwe na het publiceren, of van de oude in het vangnet) schuiven vertrek en aankomst van alle legers onderweg
      (`status` out/back, nog niet aangekomen bij het begin) op met de duur van het onderhoud (begin in `config.verhuis_pauze`,
      reist mee in de kopie; één vraag met EXISTS, dus opnieuw proberen schuift niet dubbel). Daarna (2 x uitgesteld door een
      overval) ook "laat de overvallen pauzeren": een lopende overval (`terr.camp.raid.start/at`, niet als de speler ze zelf
      uitvecht = een slag), anders de volgende (`terr.camp.next`), en `towns.raid_at` schuiven mee (json_set, version + 1).
      Bouwen, trainen en grondstoffen lopen gewoon door. Mislukt er iets vóór het publiceren, dan gaat de oude weer open (getest met een nagebootste
      wrangler: verhuis, uitstel, mislukte export/import/publicatie en een nieuwe installatie).
    - Tests: `tests/maintenance.test.js`. In de browser nagekeken: opstarten tijdens onderhoud = melding op het aanmeldscherm,
      na 20 s herladen; in het spel één melding.
    - Eerste echte poging (1/12 12:45) mislukte: wrangler zocht 'rijken-db-eu' eerst in wrangler.toml, waar tijdens de deploy
      nog de nul-id staat, en importeerde dus naar database 00000000-…. Het vangnet zette de oude na ±28 s weer open. Nu
      gebruikt d1-move.sh een lege configuratie (`--config`), zodat elke naam bij Cloudflare opgezocht wordt. Les: de
      nagebootste wrangler moet namen zoeken zoals de echte (eerst in de configuratie, met een vers wrangler.toml per deploy).
    - Tweede poging (12:57): import gelukt, daarna mislukte het natellen zonder zichtbare fout (d1q slokte de JSON-fout van
      wrangler op). Nu toont d1q de fout en herhaalt het een vraag tot 4 keer (5 s pauze). Derde poging (13:23) toonde de
      oorzaak: "too many terms in compound SELECT" (de telvraag had 19 x UNION ALL; D1 laat er maar een paar toe, gewone
      SQLite 500). Nu één SELECT met een subvraag per tabel. Les: test SQL voor D1 met `wrangler d1 execute DB --local`
      (zelfde runtime en limieten), niet enkel met node:sqlite. Valkuil: een kale `return` in een functie die in een trap
      loopt, geeft de status van vóór de trap terug (daarom `return $?` in d1q).
    - **Gelukt op 1/12 om 15:11** (vijfde echte poging): `rijken-db-eu` in regio WEUR, 18 tabellen / 1551 rijen nageteld,
      45 s onderhoud, 13 legers + 1 lopende en 13 geplande overvallen opgeschoven, 5 spelers online. De meldingen-worker hangt
      aan `rijken-db-eu`. `rijken-db` (Oost-Amerika) blijft als reservekopie in onderhoud (`config.verhuisd_naar`) en mag weg
      in het Cloudflare-dashboard. Nieuwsartikel nr. 17.
81. **Veiligheidscontrole van de app en de code** (gevraagd 1/12: een speler had na de APK "Chrome surft niet meer, rare
    downloads, batterij leeg"). Bevindingen: de APK op de site = die in git, en een nieuwe build uit de broncode geeft
    byte voor byte dezelfde inhoud (enkel de handtekening verschilt); enige toestemming = meldingen (zelfs geen internet),
    enkel Google-bibliotheken (androidbrowserhelper/androidx) + `DelegationService`; geen native code. Live site = git (alle
    bestanden). Geen eval, externe scripts of downloads in de code; `sw.js` heeft geen fetch-handler. XSS-proef met
    kwaadaardige stads-/clannamen en chatberichten: alles als gewone tekst. Toegevoegd: `public/_headers` (CSP e.d.),
    `tests/apk.test.js` (handtekening + vingerafdruk), `tests/headers.test.js`, stadsnaam zonder `<>`, geen vast
    sleutelwachtwoord meer in `android/`, hulptekst "zet onbekende apps installeren daarna weer uit".

82. **Vechten op de muur, winnen, kiezen zoals in de stad, wiki met gebouwen** (gevraagd 2/12: "duidelijker wanneer troepen
    op een muur staan; zonder bres kan de aanvaller niet aan de troepen op de muur, na een bres kan voetvolk (enkel wat 2 benen
    heeft) op de muur; gewonnen zodra het leger dood is, torens slopen niet nodig, voor elke aanval; troepen kiezen zoals in
    de stad met een Klaar-knop; wiki met alle gebouwen").
    - Tekenen (`siegeview.js`): de muur is maar 0,18 tegel breed, maar soldaten stonden 0,18 naast het midden en zweefden
      dus vóór of achter de muur. Nu: `drawPos` tekent wie op de muur staat midden op de weergang (`wallSpot`, langs de
      richting van de muur), `clipMerlons` laat de voorste kantelen van het muurbeeld vóór zijn voeten (gaten in het
      knipgebied, maten van `wallScene`), een smalle streep in teamkleur op de weergang, diepte +0,8 i.p.v. +1,9; op een
      palissade (niveau 1-2) `PAL_DROP` lager en enkel boven de lijn van de palen. `zSmooth`: zichtbaar op- en afklimmen.
      Tikken (`pick`) gebruikt dezelfde plek.
    - Regels (`fieldbattle.js`): muurtegels zijn ook voor de aanvaller `p0 = 3`; `canStep` geldt voor beide kanten (op de
      muur enkel van binnenuit, nooit naar buiten springen); A* telt de muur ×3 voor de aanvaller (enkel als het doel erop
      staat). `canHit`: wie op de muur staat, haal je enkel als je `climbs` en in hetzelfde gebied (label) zit; `fightUnit`
      klimt eerst naar boven (vroeger sloeg de aanvaller van onderaan de muur, `wallFoot` is weg). `onWall`, `cover`,
      `shove` en het vallen bij een gesloopt muurstuk gelden voor beide kanten. Yabusame kreeg `mount: true`.
      Simulatie oefendorp (8 richtingen, computer tegen computer): 1 van 8 gewonnen (oud 0 van 8, waarvan 2 tot de 10
      minuten vastliepen met schutters op de muur die niemand bereikte).
    - Winnen: `judge`/`judgeFate` zonder de torenvoorwaarde zodra de verdediger een leger had (`st.d0`).
    - Kiezen (`battleview.js`): de keuze is nu een set soldaten (`selU`), de regimenten (`sel`) volgen daaruit (`syncSel`,
      ook na een splitsing). `giveOrder` splitst wie apart van zijn regiment gekozen werd (`splitRegs`, niet bij een
      formatie). Met troepen gekozen moet je preciezer op een eigen soldaat tikken (14 px gsm, 10 px muis), anders is het
      een bevel. Waarschuwing bij een bevel op muurtroepen met enkel ruiters/belegeringstuig, of zonder bres.
    - Wiki: in de Hulp een kaartje per gebouw (`buildingWiki` in `ui.js`, getallen uit `rules.js`), knop bovenaan (`helpJump`).
    - Tests in `tests/game.test.js` (muur, winst, splitsen + determinisme); twee oude tests kozen één soldaat om het hele
      regiment te bewegen en kiezen nu het hele regiment. Nagekeken in de browser op pc, gsm en liggend. Nieuwsartikel nr. 18.

83. **Bevelen worden gevolgd** (gemeld 2/12: "ruiters die ik naar troepen achteraan stuur, vallen onderweg andere troepen aan;
    blijf ik op de troepen achteraan klikken, dan blijven ze doen wat ze doen"). Oorzaak: onderweg sloeg elke soldaat wie binnen
    `FB.melee` kwam (tak C in `actUnit`), `pickFoe` verkoos wie vlak naast hem stond, schutters schoten zonder doelwit binnen bereik
    op eender wie, een lopend regiment bleef 'vastgepind' staan, en een nieuw bevel liet het oude doelwit (`u.tg`) niet los.
    Nu: een bevel van de speler (`giveOrder`: lopen, vijand, muur; niet Stormloop of Halt) zet `r.po = 1` en wist `u.tg` van zijn
    soldaten. Zolang `po` (en niet `hold`): geen tak C, aan een muur geen verweer, `pickFoe`/`shoot` enkel het doelregiment, niet
    vastgepind. `resetReg` wist `po`; aangekomen of doelwit verslagen = bevel klaar (weer vrij vechten). Achter een muur: eerst
    een bres, daarna terug naar het doelwit (`r.atr`). De computer (en replays) geven geen `giveOrder`: computer tegen computer
    blijft exact gelijk (oefendorp, 8 richtingen, zelfde uitkomst). Proef: 8 ruiters op schutters achter 12 speerdragers: vroeger
    96 slagen op speerdragers en 0 op schutters, nu 0 en 100 (schutters na 29 s verslagen). Test in `tests/game.test.js`.
84. **Vazallen haalbaar en lonend** (gevraagd 3/12: "hoe moeilijk is het in de praktijk om iemand vazal te maken? … laten we hier
    wat aan aanpassen"). Berekend: met 4 treffers van −25 nodig en max. 3 edelmannen (ook onderweg) moesten ze heen en terug
    (snelheid 6 tegels/u); tegen 7,5 trouw/u (monument 5 + kathedraal 3) lukte het vanaf ±27 tegels **nooit** (clans liggen ±13/25/35
    tegels uit elkaar), en het leverde weinig op (3 dagen × 20%, vrijkopen voor 5000 per grondstof). Gevraagde regels: vazal geeft
    **50%** van de productie, **geen losgeld en geen einde** (enkel bevrijd als een clanlid van de vazal de heer verslaat), een vazal
    valt ook de **clan van zijn heer** niet aan, de **eerste edelman op volle trouw −50**, daarna **−30** (Adelshof 1–2) of **−35**
    (Adelshof 3), Adelshof 1 = **2** edelmannen, 2+ = **3**, en **wie de trouw op 0 brengt** wordt heer. Gevolg: met Adelshof 2 en
    3 levende edelmannen is een stad in **één** gewonnen aanval vazal, op elke afstand (in de automatische slag overleven alle 3
    als aanval ≥ 3,3× verdediging, 2 van de 3 vanaf ±1,6×; of eerst een 'schoonveeg' en vlak erna de edelmannen). Kost: Adelshof 1+2
    95.000 en 21 u bouwen + 3 edelmannen 57.000 = ±152.000; opbrengst ±25.000 per dag per vazal (een stad in de Kroon produceert
    ±2.000–2.250/u, gemeten met het botbrein), dus terugverdiend in ±6 dagen (2 vazallen: ±3). Monument en kathedraal helpen
    daardoor nog amper tegen een goed voorbereide aanval (enkel tegen losse edelmannen). Oude vazallen houden hun einddatum
    (`until` > 0). Code: `LOYALTY.first`/`hit`, `nobleHit`, `BUILDINGS.court.nobles`, `applyNobles`, `vassalTies`, `isVassal`;
    `/vassal/ransom` is weg. Tests in `tests/game.test.js` (trouw per edelman, wie als laatste komt wint, 50% schatting, geen einde,
    geen aanval op de clan van de heer, bevrijding, in één aanval vazal).

85. **Koning van de Heuvel** (gevraagd 3/12, met de keuzes van de gebruiker: Wachters groeien zeer traag terug, eerste heuvelstad
    3/12 om 17u, daarna telkens 1 uur ertussen met een aftelling, goede spreiding over de kaart, overlevers blijven in de stad, 24 echte
    uren, zonder monument gaat de relikwie verloren en komt er een extra heuvelstad, stelen = alles meenemen maar enkel met een eigen
    monument, verplaatsen enkel naar een clanlid met monument met 2 u vooraf de melding 'speler x bereidt zich voor…', bots doen mee,
    één aanval per 15 minuten zonder conflicten bij gelijktijdige verzoeken, verdediging volledig maximaal). Zie §3 en CLAUDE.md.
    - Server `functions/lib/hill.js` + migratie `0017`; browser: kaart (burcht met kroon, gouden glinstering bij steden met een
      relikwie, reizende relikwie), paneel, balk bovenaan (aftelling / koning en resterende tijd), relikwieën in het stadsoverzicht en
      het monument, ranglijst 'Koning van de Heuvel', eindscherm, schakelaar 'Koning van de Heuvel' bij de meldingen.
    - Bots (`botHill`): vallen aan als ze alleen of met de clan (in golven) winnen, nemen een lege stad in, versterken de stad van hun clan;
      steden met een relikwie zijn een geliefd doelwit voor een bot met een monument.
    - Nieuwsartikel nr. 22 met een **uitlegfilmpje** (`public/media/koning-van-de-heuvel.mp4`, ±2,5 min, ook de nieuwe vazalregels).
      Gemaakt met de echte wereldkaart (`WorldView`) en Nederlandse kaartjes in een tijdelijke pagina (`_film.html`/`_film.js`, niet in git),
      beeld per beeld met Playwright (24 bps, `toDataURL`) en `ffmpeg -c:v libx264 -crf … -movflags +faststart`.
    - Tests: `tests/hill.test.js` (heuvelstad, spreiding, wachtrij ook bij gelijktijdige verzoeken, veroveren, versterken, 24 uur,
      relikwie, vazal, verplaatsen, stelen, winnen, herstel, bots). Nagekeken in de browser op pc, gsm en liggend.

86. **Vazal weer vrij na 3 dagen** (gevraagd 3/12, kort na punt 84: "een vazal komt vanzelf vrij na 3 dagen"). `VASSAL.ms` (echte tijd)
    is terug: `applyNobles` zet `until = t + VASSAL.ms`, `processVassals` zet de vazal op die tijd vrij (`freeVassal` 'time', met de
    gewone bescherming van 24 u). Bevrijden door een clanlid blijft, vrijkopen niet. Migratie `0018` gaf wie sinds punt 84 vazal werd
    (until = 0) een einddatum: `since` + 3 dagen. Het uitlegfilmpje (punt 85) zegt het nu ook zo (twee ondertitels opnieuw gerenderd).
    Nieuwsartikel nr. 23. Tests in `tests/game.test.js` (na 2 dagen nog vazal, bevrijding door een clanlid, na 3 dagen vanzelf vrij).

87. **Kroonheuvel voor iedereen zichtbaar, voetvolk op de muur** (gevraagd 3/12, kort na de eerste heuvelstad: "een speler ziet de
    Kroonheuvel niet (stadhuis 3, geen monument); voetvolk mag vanop een muur niet vechten met wie beneden staat, enkel schutters";
    uitdrukkelijk **geen nieuwsartikel**).
    - Nagekeken: de heuvelstad hangt niet af van tijdperk of monument (API, balk bovenaan, kaart, paneel: pc, gsm, liggend).
      Wel: wie het spel openliet van vóór de update van 3/12 (±11u40) draaide nog code zonder heuvelstad, en het spel laadde
      nooit vanzelf opnieuw. Nu: `version.txt` + `checkBuild` (latere updates) en 401 op `/state` zonder `?v=` (de oude peiling
      herlaadt daarop meteen). Zie §6. Test in `tests/hill.test.js`.
    - Muur: `offLevel(u, e)` (voetvolk op de muur, vijand beneden): `canHit` enkel als hij bereikbaar is, `fightUnit` laat hem
      eerst afdalen (zoals `up` voor wie naar boven moet), op hun plek (`pickEnemy` met `keepLevel`) kiezen ze enkel vijanden
      op de muur. Test in `tests/game.test.js`.
    - Een nieuwe wereld (`/admin/reset`) krijgt meteen `hill_next` = start + 10 dagen: twee tests (meldingen, chat) faalden sinds
      17u omdat een teruggezette wereld (`start_at` < `HILL.kickoff`) meteen een heuvelstad kreeg.
88. **Sterkere bots** (gevraagd 3/12: "maak de bots terug wat sterker want ze lopen nu wel ver achter"). Simulatie van het
    botbrein (zonder doelscore, 14 speldagen, scripts in de scratchpad): ze zaten dagen stil tijdens het sparen, hadden altijd
    hout tekort terwijl voedsel zich opstapelde (tot 52.000) en bouwden nooit een monument (geen 4x4-plek: de stad is vol en
    bots kochten nooit grond). Score na 14 dagen ±7.000 (tijdperk 5 op dag 11,5).
    - `botbrain.js`: dorpelingen ook naar de voorraad verdelen (wat zich opstapelt minder, wat op is meer; `weights`), zonder doel
      het overschot op de markt ruilen (`dump`), tijdens het sparen enkel uitgeven wat boven het doel ligt met één bouwer vrij
      (`spare`, `HOLD`), bouwloods meteen in tijdperk 4, meer dorpelingen (`VILL_GOAL` 70/100/130 in tijdperk 3/4/5).
    - Monument als doel (`monGoal`): in tijdperk 4 eerst niveau 1, dan het tijdperk, in tijdperk 5 telkens het volgende niveau.
      Geen plaats → `buyLand`: een lot (of twee: het tweede volgt later) waarna het past, dichtst bij het centrum, met één raster
      van tegels (geen `checkBuyLot`/`canPlaceAt` per plek; ±2-5 ms, één of twee keer per bot). Past het nergens: 12 speluren
      niet opnieuw (`s.bot.land`). `spotFor` werkt nu ook met loten en rekent eerst één raster vrije tegels (mediaan ±0,3 ms per
      beslissing in een volle stad).
    - Doelen (`BOT_TIERS`): zwak 0,85, gemiddeld 1,1, sterk max(1,3 x mediaan, 1,05 x de beste). Inhalen (`catchUpBoost`/`catchUp`
      in `bots.js`): onder 85% van zijn doel verzamelt een bot tot (1 + f) keer zoveel, f = 0,85 x doel / score - 1, hooguit 1.
    - Resultaat (zonder doelscore): score dag 14 ±11.900, dag 16 ±15.100 (monument niveau 3), tijdperk 5 op dag 12,5.
      Test in `tests/game.test.js` (monument met grond, inhalen, doelen). Nieuwsartikel nr. 24.
89. **Niemand ziet hoeveel troepen er in de heuvelstad zitten** (gevraagd 3/12: "boven het Kroondorp staat hoeveel troepen er in
    zitten (700). Haal dit weg. Niemand mag de actuele status weten van wat er nog in het dorp zit"). `hillInfo` stuurt geen `guards`
    meer (ook niet in de API); kaartlabel, kaartje en paneel zeggen enkel 'De Wachters'. Blijft: de clan van de koning ziet zijn eigen
    garnizoen (`garrison`, `mine`), verkennen geeft een momentopname zoals bij elke stad, en een slag toont de legers. Geen
    nieuwsartikel (kleine wijziging). Test in `tests/hill.test.js`.
90. **Training annuleren** (gevraagd 4/12: "zorg dat je troepen die bezig zijn met aan te maken, ook nog kunt cancellen").
    In de kaart Training (stadsoverzicht en gebouwpaneel) heeft elke opdracht een knop **−1** (bij meer dan één) en een rood kruisje
    (alles wat nog moet komen). `doCancelTrain` in `sim.js`, route `/train/cancel` (`key`, `id`, `n`). Elke opdracht krijgt bij
    `doTrain` een nummer (`it.id`, teller `s.qid`), zodat de juiste geannuleerd wordt ook als de rij intussen opschoof; oudere
    opdrachten zonder nummer gaan via plaats in de rij + soort. −1 haalt de laatste uit de opdracht (wie nu getraind wordt, loopt
    door); alles annuleren van de opdracht vooraan laat de volgende meteen beginnen. Wie al klaar is, blijft. Alle kosten terug
    (`TRAIN_CANCEL` in `rules.js`). Let op: zo kan je grondstoffen even 'parkeren' voor plunderaars (enkel zoveel als er plaats is
    in je bevolking); verlaag `refund` als dat misbruikt wordt. Geen nieuwsartikel. Test in `tests/traincancel.test.js`.
91. **Heuvelstad met 400 bevolking aan Wachters** (gevraagd 4/12: "pas de bezetting van Kroonheuvel aan vanaf nu voor nieuwe
    Kroonheuvel, het is te moeilijk nu. Vanaf nu 400 troepen. Dit is een vol leger met stadhuis level 5. Deel de update met
    iedereen"; meteen daarna verduidelijkt: "ik bedoel 400 capaciteit, niet per se 400 units. Dit is voor nieuwe heuvelsteden,
    maar ook diegene die nu reeds bestaat wordt hier naar verzwakt").
    - `HILL.garrison` = **400 bevolking** (de helft van vroeger: 95 speer, 80 zwaard, 120 boog, 30 ridder, 20 ruiter, 5 priester
      = 350 troepen; ridders en ruiters tellen 2). Een volle stad (tijdperk 5, 14 huizen niveau 5) heeft 400 bevolking.
    - Elke heuvelstad bewaart haar begin in `hills.bot_start` (migratie `0019`). Migratie `0020` gaf de actieve heuvelstad het
      nieuwe garnizoen als begin: `botUnitsAt` houdt elke soort op hooguit dat begin, dus de Wachters vallen meteen terug
      (wie al sneuvelde, blijft weg en groeit traag terug). Afgelopen rondes blijven ongewijzigd.
    - `hillInfo` stuurt `start` = de bevolking bij het begin (`unitsPop`, niet hoeveel er nog zijn); paneel en hulp tonen dat.
    - Nieuwsartikel nr. 26 (vervangt nr. 25, dat ±10 minuten online stond met '400 troepen, enkel nieuwe heuvelsteden'; het
      nieuwe nummer zorgt dat wie 25 al las, het opnieuw als nieuw ziet). Tests in `tests/hill.test.js`.

92. **Adelshof 's nachts geen gele vlek meer** (gemeld 4/12 met een schermafbeelding: "Adelshof trekt op niets?"). Elk raam van een
    3D-gebouw krijgt 's nachts een gloed (`drawNightLights` in `town.js`, `'lighter'`: ze tellen op). Het Adelshof heeft 19-23 ramen op
    één tegel (een huis hooguit 8), dus de hele gevel werd fel geel. Nu samen hooguit `NIGHT_WIN` (6) ramen gloed per tegel grondvlak;
    overdag verandert niets. Nagekeken op gsm (Pixel 7) bij nacht, niveau 1-3. Geen nieuwsartikel (kleine bugfix).
93. **Automatische slag nagekeken** (gevraagd 5/12: "ga na of de automatische veldslag correct en eerlijk verloopt, kwestie dat het
    leger doet wat het moet doen voor een logische en eerlijke uitkomst"). Gevonden en opgelost:
    - **Verlaten live slag** (niemand kijkt 30 s): de rest werd uitgerekend zonder muur, torens, dorpelingen, smidse of onderzoek, dus
      in het voordeel van de aanvaller (een verdediger die zijn browser sloot, kon zo verliezen wat hij automatisch won). Nu met
      dezelfde verdediging als de automatische slag (`override.build(groups, ctx)`, `restCtx`: bres = muur open 30%, gesloopte torens
      tellen niet). Ook bij de heuvelstad, een open veldslag en een overval (`restCtx(raidDefense(s), state)`, binnen `mutateTown`).
    - **Overval automatisch** (`raidAuto`): het onderzoek van de stad telde niet (in de live slag wel). Nu `raidDefense(s)`.
    - **Roverskamp automatisch**: het onderzoek van de aanvaller telde niet (in de live slag wel). Nu `attTech`.
    - **Computer als aanvaller** (`aiAttack`, ook in replays): (1) na een bres reden rammen tussen de verdedigers door naar het plein,
      lokten zo de verdedigers weg en lieten de aanvaller winnen met een lokaas; nu blijven ze bij de muur zolang er verdedigers zijn.
      (2) Wie op de bres wacht, stond op 3 tegels van de muur, binnen bereik van schutters en torens, en werd stilstaand
      neergeschoten; nu zo dicht mogelijk maar buiten bereik (`standoff`), ruiters mee op de flanken. (3) Een uitval van de
      verdediger bij de rammen werd genegeerd; nu valt wie wacht hen aan (`sallyReg`, het midden van het regiment buiten de muur).
      (4) Replay: na de verliezen van de winnaar mikt hij op wie nog moet sneuvelen (`fateSkip` andersom), anders bleven rammen
      die moesten vallen soms tot het laatste vangnet staan.
    - Gemeten (scratch-scripts, 120 willekeurige slagen, computer tegen computer vs `resolveBattle`): zelfde winnaar in 85%
      (kamp 85%, open veld 100%, lege stad 100%, houten muur 82%, stenen muur 74%). Waar ze verschillen, is de automatische slag
      bijna altijd **strenger voor de aanvaller** van een ommuurde stad: bij muur 5 + 2 torens is ±1,6-2× de verdediging nodig,
      live ±0,7-1,2×. Niet aangepast (balans = keuze van de gebruiker; raakt ook hoe vaak bots plunderen), wel gemeld.
    - Replays (2 × 250 willekeurige): 0 fouten, 0 keer het laatste vangnet.
    - Nieuwsartikel nr. 27. Tests in `tests/autobattle.test.js`.

94. **Eigenschappen van de elite ook in de live slag** (gevraagd 5/12: "waarom zijn de speciale eigenschappen enkel toegepast bij
    automatische gevechten? Moet ook bij manuele werken"). Sterkte in `ELITE` (rules.js), alles in `fieldbattle.js`, dus ook voor
    de computer, open veldslagen, overvallen en replays (die blijven exact: `st.fate`):
    - `bonus`: de aanval zat al in `hitDamage`; nu ook het verdedigende deel: pantser × (1 + `ELITE.def` × bonus) tegen die soort
      (`eliteArm`; `hitDamage(ka, kb, mult, arm)`).
    - `tough` (hopliet, onsterfelijke): in `battleOutcome` blijkt `tough` × de gesneuvelden enkel gewond (zoals `survivors` in
      battle.js: de winnaar verandert niet, de verliezen wel); niet in een replay.
    - `defMult` (leeuwenwacht) als verdediger (kant 1): pantser, schade en moed × 1,5.
    - `fear` (olifant): `fearTick` zet `r.fear` (0,3) op vijandelijke regimenten binnen `ELITE.aura` (4) tegels van een levende
      olifant, niet als ze gezegend zijn (`r.bl`): pantser × (1 − fear), moedverlies × `ELITE.mo`. Rood bolletje bij het vaandel
      (`siegeview.js`), 'bang voor een olifant' op het kaartje. Let op: `r.fr` bestond al (replay: begin van de vlucht).
    - `walls` (stenenwerper): muurschade per seconde = 2 × die van een ram (`asRams`; de katapult houdt `CATAPULT.wall`).
    - Gemeten (kritieke legergrootte, computer tegen computer): leeuwenwacht open veld live +31% (automatisch +43%), in een stad
      met muur 2 live 1,0 → 1,8 (automatisch 1,4 → 1,9); kameel tegen ruiters live 1,2 → 1,6 (automatisch 1,2 → 1,7); olifanten
      ±+15% (automatisch ±+20%); hopliet verliest live en automatisch ±40% minder. Replays 2 × 250: 0 fouten, 0 vangnet.
      Overeenkomst automatisch/live 86%. `FB.v` = 4. Nieuwsartikel nr. 28. Tests in `tests/elite.test.js`.
95. **Belegering: kansen voor de aanvaller** (gevraagd 6/12: "als aanvaller bijna onmogelijk te winnen; 100+ boogschutters houden
    je leger weg van de muur; 300 verloren, 20 gedood"). Eerst geanalyseerd (scratch-scripts, computer tegen computer en
    'zelf besturen'): de computer won wel met een stormloop, maar een speler die zijn voetvolk op de schutters op de muur afstuurde
    of een bres liet slaan, bleef onder de muur staan en werd 10 minuten lang neergeschoten (300 → 10). Gebouwd:
    - **Schutters op de muur** (eender welk type): geen extra bereik meer (`reachOf`: 4,4, taxusboog 5,4) en schade × `FB.wallShot`
      (0,7; was ×1,15). Ze blijven gedekt (`FB.wallCover` 0,5). De katapult schiet op soldaten `CATAPULT.men` (6) ver.
    - **Plaats op de muur**: `FB.wallCap` = 4 soldaten per muurtegel en 2 figuren (twee plekjes). Een figuur die voor meer soldaten
      staat (groot leger), neemt ook de muurtegels ernaast in (`spill`, langs `wallRun`). `wallRoom` telt wie er al staat,
      `wallSpot` zoekt een plek, `putOnWall` zet een regiment erop en splitst wie niet past af (`splitRegs`) om achter de muur te
      staan. Bij de opstelling (`deployDefense`) enkel de voorste 60% van de muur; de rest van de schutters ±2,6 tegels achter
      de muur. `setHome` zet een formatie nooit op de weergang (enkel `putOnWall` doet dat). Gekozen op 4: bij 186 schutters
      (7 per figuur) staan er ±130 op de voorste 60% van een ring van 60 tegels, maar rond één aanvalspunt hooguit ±35 (vroeger ±120).
    - **Niet stilstaan onder vuur** (`underFire`, enkel als `!st.ai[side]`, nooit in een replay): `hit` onthoudt per regiment de
      laatste treffer van een schutter (`r.uf`, `r.ush`); wie stilstaat (`hold`, of `attack` op een vijand waar het niet bij kan),
      geen man-tegen-man heeft (3 s) en `FB.fireMs` (5 s) beschoten wordt (`r.uq` = begin), valt de schutter aan als het erbij
      kan (de verdediger enkel binnen zijn muren), anders (voetvolk van de aanvaller) `breachWall` naar de dichtste muur/poort met
      `chg` 1 (daarna stormloop, of terug naar het doelwit `atr`), anders `retreatFrom`: weg van alle schutters in de buurt tot
      buiten hun bereik, aan dezelfde kant van de muur. Voetvolk en ruiters (ruiters slaan geen bres); niet wie op de muur staat.
    - **Schilddak** (`FORMS.roof`, `UNITS[k].shield` voor speerdrager, zwaardvechter, hopliet, leeuwenwacht, onsterfelijke,
      peltast): pijlen/stenen/torens × 0,25, tempo × 0,55, schade × 0,6 (ook de werpsperen van de peltast), flank × 0,5, dicht
      blok. Toets 6, icoon `froof`. De figuur houdt zijn eigen schild boven het hoofd (zie nr. 97).
    - **Belegeringstuig los**: in `createBattle` krijgt elke ram/katapult/stenenwerper een eigen figuur (n = 1) en regiment, tot
      `FB.siegeSolo` (16) per kant; de rest van het leger wordt geschaald over de overige figuren. De oefenslag heeft nu 2 rammen
      en 2 katapulten (`PRACTICE`).
    - Gemeten (computer tegen computer, stad met muur 5 + 2 torens): 300 tegen 120 boog + 40 speer: aanvaller wint (236 → 277 over);
      200 tegen 150 boog + 50 speer met volledig onderzoek: vroeger verdediger (22 over), nu aanvaller (129 over); 150 tegen 250:
      nog steeds verdediger; het rapport van de gebruiker (231 tegen 541): nog steeds kansloos. 'Zelf besturen' met
      300 tegen 160 (bevel op de schutters, of een bres): vroeger verloren (83 / 10 over), nu gewonnen (±250 over).
      `FB.v` niet verhoogd (lopende slagen rekenen gewoon verder). Nieuwsartikel nr. 29. Tests in `tests/siege.test.js`.
96. **Edelman won, maar de trouw zakte niet** (gemeld 6/12 met een rapport: MyHeroic won met een edelman die overleefde tegen de
    bot Hertog Jan, "trouw werd niet verlaagd?"). Nagekeken met het echte leger uit het rapport via de echte routes: de automatische
    slag, de keuze en de live slag verlagen de trouw wel (100 → 50). Wat tegenhoudt, staat onderaan het rapport (Trouw van …):
    al vazal, net bevrijd (24 u), al 2 vazallen, of de stad heeft < 45% van jouw punten. Gevonden en opgelost:
    - De server mat de punten van de verdediger **na** de slag, zonder zijn net gesneuvelde troepen, terwijl de kaart (en dus de
      speler) die van vóór de slag toont. Een stad net boven de 45% viel zo na een gewonnen slag eronder en de edelman deed niets.
      Nu `defScore` (vóór de slag) in `attackTown` → `applyNobles(…, defScore)` → `nobleBlock`. De aanvaller telt zoals voorheen
      zonder de troepen die meegaan (die zijn niet thuis). Let op: een edelman telt mee in je stad (190 punten, sinds punt 136: 140).
    - Het venster **Vertrekken** toont met edelmannen meteen of ze er iets kunnen doen (rode uitleg met de punten) of hoeveel trouw
      het kost ("Trouw van X: 100 → 20", "= je vazal"): `nobleWhy`/`loyaltyAfter` in `ui.js`, ook gebruikt door de hint in het
      stadspaneel (die rekent met je hele leger mee; het venster precies met wat je kiest). De reden in het rapport noemt de punten.
    - Tests in `tests/game.test.js` (verdediger telt van vóór de slag; venster met uitleg en trouw). Geen nieuwsartikel.
    - Daarna gevraagd: "fix de trouw op die bot". Eenmalige opdracht `noble-fix-brabantse-wacht-1` in `ONE_OFF` (relocate.js,
      soort `nobleFix`, tot 10/12) → `fixBlockedNoble` (vassal.js): het laatste rapport van MyHeroic tegen Brabantse Wacht met een
      gewonnen slag en een levende edelman; enkel als die tegengehouden werd door de puntenregel ('kleiner'). Trouw alsof het toen
      gebeurde (−50 vanaf `noble.before`, `nobleHit` voor de volgende) plus het herstel sindsdien (`loyaltyRegen` × uren × snelheid);
      wat nu nog geldt (al vazal, beschermd, al 2 vazallen) blokkeert wel; bij 0 een gewone vazal (`addVassal`). De aanvaller krijgt
      altijd een bericht ('Rechtgezet: …' of 'Nagekeken: …' met de reden), een echte verdediger ook. Test in `tests/game.test.js`.
    - Daarna: "zet het op 50" (de gebruiker dacht dat de trouw na een edelman even niet herstelt; dat klopt niet: ze herstelt meteen,
      enkel een vazal niet). Tweede opdracht `noble-fix-brabantse-wacht-2` (soort `setLoyalty`, `setLoyalty` in vassal.js: enkel omlaag,
      niet bij een vazal, bericht aan MyHeroic), tot 8/12.
    - Daarna: "ik dacht dat er altijd een pauze van 12 uur onrust was … zet het op; geen update (nieuwsartikel), wel de wiki enz.".
      Nieuwe regel **onrust**: `LOYALTY.unrestMs` (12 u, echte tijd zoals het schild); `applyNobles` zet `s.unrest` (niet bij onderwerpen;
      een nieuwe edelman begint opnieuw), `accrue` herstelt pas vanaf `s.unrest` en wist het daarna, `freeVassal` wist het ook.
      Getoond: eigen stad (kaart Trouw: 'Onrust: herstelt pas weer over …'), stadspaneel op de kaart ('onrust nog …', via
      `publicSummary.unrest`), rapport (vanaf wanneer ze weer herstelt), venster Vertrekken ('daarna 12 uur geen herstel'),
      Adelshof, hulp (Edelmannen en vazallen), wiki (Adelshof; daar stond ook nog 'één edelman per niveau' → 2/3/3), uitleg van de
      edelman (`UNITS.noble.desc`). Derde opdracht `noble-fix-brabantse-wacht-3` (`setLoyalty` met `unrestOf`): weer op 50 en onrust
      tot 12 u na de aanval (zoals de regel er altijd was), bericht aan MyHeroic. Bewust **geen nieuwsartikel**. Tests in `tests/game.test.js`.
97. **Schilddak: hun eigen schild boven het hoofd** (gevraagd 6/12: "momenteel hebben ze plots 2 schilden, en het schild boven hun
    hoofd is niet mooi ontworpen; je moet echt zien dat ze hun huidig (enig) schild gebruiken"). Vroeger tekende `siegeview` een los
    ovaal boven de gewone figuur (die zijn schild opzij hield). Nu is het een houding van de figuur zelf (optie `roof`, ook in
    `FIG_KEYS` en de 2D-sleutels; `siegeview.figure(…, roof)`, `uniqueUnit` geeft het door):
    - 3D (`figmodels.js`): geen schild opzij; de linkerarm (IK `armTo`, elleboog naar buiten) houdt **hetzelfde** schild (zelfde
      maat, rand, embleem, gouden knop, 'S'/'G' van het onderzoek) vlak op de helm, lange kant naar voren en de voorrand iets lager
      (`tau` 0,14). Nieuwe vorm `oell` (gedraaide ellipsoïde) in `render3d.js`. Kleuren op de bovenkant × 0,8, want die vangt veel
      meer zon dan de zijkant (zo blijft het schild dezelfde kleur). Geen kam/pluim onder het schild; de leeuwenwacht houdt het boven
      zijn hoge muts. Aanval: zwaard = steek naar voren (geen zwaai door het schild), hopliet steekt laag.
    - 2D (`figures.js`): `overheadShield` tekent de gewone schildtekening (vlieger, rond, aspis, rieten schild, pelta) gedraaid en
      platgedrukt boven het hoofd, met onderkant en schaduw; `raisedArm` = de arm omhoog; achterste arm en pluim/kam vallen weg.
    - Figuren zonder schilddak blijven pixel voor pixel gelijk (vergeleken), dus `VERSION` in `sprite3d.js` blijft 13.
    - Getest: `tests/figures.test.js` (gedraaide ellipsoïde = gewone; elke schilddrager in elke beweging: geen schild opzij, één
      schild boven het hoofd met dezelfde maat, hand eronder), oefenslag op pc en gsm in 3D en 2D. Geen nieuwsartikel (kleine correctie).
98. **Versterking in de heuvelstad zichtbaar en terug te roepen** (gemeld 6/12: "als spelers versterking sturen naar Kroonheuvel
    kunnen ze niet zien in hun spel dat ze die versterking gestuurd hebben en kunnen ze die ook niet terugtrekken; bij de dorpen
    van echte spelers wel"). De server stuurde `myHill` al in `/state` en `/hill/recall` bestond, maar de browser gebruikte `myHill`
    nergens: enkel het paneel van de heuvelstad op de wereldkaart toonde de troepen (uit `/map`, tot 40 s oud). Nu:
    - Stadsoverzicht, kaart **Versterkingen**: rij "In De Kroonheuvel: …" met **Terugroepen** (`hillRecall`), net als bij een bondgenoot
      (sinds punt 112 in de kaart **Leger**, lijst 'Niet thuis', en in het tabblad Mijn leger).
    - Tabblad **Mijn leger** (`armySummary`) telt ze als 'onderweg of elders'; `awayNobles` telt ze mee.
    - Paneel van de heuvelstad: neemt `myHill` uit de peiling (verser dan de kaart) en toont de knop ook als de kaart nog een
      andere koning toont. Tests in `tests/hill.test.js` (zien in `/state` en `/map`, terughalen, thuis) en `tests/game.test.js`.
      Nagekeken op pc, gsm en liggend. Geen nieuwsartikel (kleine bugfix).

99. **Replay natuurlijker: kalibratie vooraf** (gevraagd 6/12: "kunnen we ervoor zorgen dat de getoonde replay bij een automatisch
    gevecht er ook echt uitziet zoals het werkelijk behind the scenes is gebeurd?"). Uitgelegd: achter de schermen is een
    automatische slag een formule (`resolveBattle`, geen tijdlijn), de replay een naspeling met de slagmotor. Keuze van de
    gebruiker: **formule houden** (een echte slag per automatisch gevecht kost 150–300 ms CPU, de server heeft 10 ms), maar de
    naspeling zo natuurlijk mogelijk, zonder zichtbare trucjes, en exact per soort. Gemeten vooraf (30 slagen): de winnaar sloeg
    tot ×9 harder, de verliezer tot ×10, ±10 000 dodelijke klappen werden 'enkel gewond', 200 verliezers stierven onzichtbaar.
    Nu (`fieldbattle.js`, zie de uitleg boven `FATE`):
    - **Kalibratie** (`calibrateSteps`/`calibrate`, `CAL`): de browser speelt de slag tot 6 keer onzichtbaar na (proefronde =
      `replayBattle(rec, { trial: true, m })`: dezelfde AI en bewegingen, geen bijsturing van de schade, niemand vlucht) en zoekt
      de sterkteverhouding x (rooster 2^(i/4), enkel `Math.sqrt` → overal hetzelfde getal; `calM`: onder 2^-3 wordt de winnaar
      sterker in plaats van de verliezer zwakker) waarbij de winnaar zoveel verliest als in het rapport. `c` = wanneer de winnaar in
      de proefronde begon te verliezen (vanaf dan telt `FATE.pace`). Uitkomst `{ m, x, g, T, c, n }` → `replayBattle(rec, cal)`.
    - **Lichte bijsturing** (`fateTick`): sterkte van de verliezer schuift hooguit 6%/s binnen [½, 2]× de kalibratie, per soort
      van de winnaar hooguit 3×, en **enkel omhoog als de verliezer hen ook echt raakt** (`f.hl`, `f.hk`; anders stapelde het zich
      op tot het eerste contact en stortte de winnaar in). Voorlopen mag de winnaar (`FATE.lead`).
    - **Verslagen** (`f.dn`, `fateBeaten`): de winnaar heeft zijn verliezen, of de verliezer heeft enkel nog belegeringstuig, of
      van de winnaar moet enkel nog zijn laatste strijder vallen. Dan **vlucht de verliezer** (`regRout`, verzamelplaats aan de
      rand van zijn opstelling), de winnaar **achtervolgt** (`FATE.mop`) en slaat ×`FATE.chase`; vluchters die 12 s niemand meer
      verliezen (ingesloten), **draaien zich om** (`r.cn`). De winnaar houdt altijd één strijder over zolang er van de verliezer
      nog moeten vallen (`fateRoom`).
    - **Wonden**: een klein restje van de winnaar (`FATE.wounds`) houdt de laatste vijanden niet meer overeind; wie dan nog moest
      vallen, bezwijkt na de slag (`fateSettle`, per kant in `f.wn`); het eindscherm zegt het ("Na de slag bezweken nog …").
    - Stuck/stall tellen pas vanaf de jacht (`f.hs`), niet vanaf het begin (dat doodde in sommige belegeringen de verdedigers
      met gerichte klappen terwijl de rammen nog aan de poort stonden).
    - **Opstelplaats zonder eilandjes** (`inZone`, `zoneLab0`): de aanvaller enkel op de grootste samenhangende strook, de
      verdediger (open stad, kamp, veld) enkel wat hij vanaf het plein bereikt. Barbaren stonden soms op 2 tegels land tussen water
      en de rand van het slagveld; niemand kon erbij (ook in echte slagen).
    - Browser (`battleview.js`): `showReplay` start met `calibrateSteps` in stukjes van ±12 ms per beeld (`prepTick`), balk
      'Replay voorbereiden…' terwijl de legers in hun beginopstelling staan; bewaard in localStorage `rvs-rpcal` (per recept,
      hash, `CAL.v`; 20 stuks, 2 dagen) zodat opnieuw bekijken meteen start.
    Gemeten (90 willekeurige slagen, 2 reeksen): 0 fouten, 0 keer het eindvangnet (vroeger 2), duur mediaan 71–89 s, max 3:45;
    winnaar hooguit ±3× (vroeger ±9×), 'enkel gewond' 2 000–3 200 (vroeger ±10 000), ±3 soldaten per slag bezwijken na de slag aan
    hun wonden. Kalibratie: mediaan ±0,3 s, p90 ±1 s op de pc (gsm ±4× trager; een echte slag lokaal: 0,6 s pc, ±3 s gsm-proef).
    Tests: replay-tests kalibreren eerst (ook in stukjes en na JSON). Nieuwsartikel nr. 30. Nagekeken op pc, gsm en liggend.
100. **Geen puntengrens meer voor vazallen** (gevraagd 7/12, met een schermafbeelding van "Edelmannen kunnen hier niets doen: deze
    stad is veel kleiner dan de jouwe (… minder dan 45% van jouw …)": "haal de limiet voor maken van vazal weg"). `LOYALTY.minScore`
    is weg; `nobleBlock(s, t, lordCount)` (server, ook voor de bots) en `nobleWhy(app, t)` (browser) kijken niet meer naar de punten.
    Wat blijft: al vazal, net bevrijd (24 u schild), max. 2 vazallen (`VASSAL.maxPerLord`). Uitleg in de hulp en op het Adelshof
    aangepast. `fixBlockedNoble` (eenmalige correctie van 6/12) herkent oude rapporten nog aan 'kleiner'. Nieuwsartikel nr. 31.
    Tests: edelman tegen een veel kleinere stad, verzendvenster zonder puntengrens.
    Daarna gevraagd: Brabantse Wacht (bot Hertog Jan) alsnog vazal van MyHeroic, zonder nieuwsartikel: eenmalige opdracht
    `vassal-brabantse-wacht-1` (`makeVassal` in `vassal.js`: zoals na een geslaagde edelman, 3 dagen, rij in `vassals`, heuvelstad;
    niet als de stad al vazal is; bericht aan de heer).
101. **Vriendschappelijke slag tussen clanleden** (gevraagd 7/12: "vriendelijke oefen battles met clanleden; elkaar uitdagen met je
    huidige legers (verdediger/aanvaller), om tactieken uit te proberen en in de gaten te houden of het realistisch is om als aanvaller
    toch eens te winnen"). Nieuw bestand `functions/lib/friendly.js`, `FRIENDLY.inviteMs` (15 min) in `rules.js`, geen migratie:
    - **Uitdagen**: Team-venster › kaart van een clanlid › 'Vriendschappelijke slag…' › 'Ik val … aan' of '… valt mij aan'
      (`/friendly/challenge` {to, role}). Enkel clanleden, geen bots, één openstaande uitdaging per uitdager, niet als je al in een
      slag zit; de aanvaller moet soldaten thuis hebben (verdedigen zonder leger mag: muren/torens/dorpelingen). Rij in `battles`
      met `target_kind = 'friendly'`, `status = 'invite'`, `target_id` = stad van de verdediger, `title` = haar naam,
      `choose_until` = termijn. Wie uitdaagde = de kant met een modus (de andere `NULL`); geen extra kolom nodig. Melding op de gsm
      van het clanlid (`notifyChallenge`, soort 'chat', opent het Team-venster).
    - **Antwoorden** (`/friendly/answer` {id, accept, mode}): venster 'X daagt je uit!' (`friendlyInviteHtml`, in `#battleAsk` met
      `data-kind="friendly"`), de balk bovenaan ('Uitdaging van X — antwoorden', na echte aanvallen) en een kaart bovenaan het
      Team-venster (`friendlyAskHtml`, `#friendlyAsk`, ververst bij elke peiling). Zelf besturen / Computer / Weigeren; de uitdager
      kan intrekken. Verlopen: `processBattles` (`status IN ('choose','invite')`) → `expireFriendly`. De uitdager krijgt een
      melding bij weigeren/verlopen; bij aanvaarden opent zijn slag vanzelf (of de computer speelt tot hij overneemt als hij
      offline was).
    - **De slag**: `createBattle` met het hele leger dat de aanvaller thuis heeft en de verdediging zoals bij een echte aanval
      (thuis + versterking van anderen, muur, poorten, torens, smidse en onderzoek van beide kanten), richting = vanuit de stad van de
      aanvaller. Zelfde clan → `sides()` geeft de aanvaller een andere kleur. `meta.auto` = `resolveBattle` met dezelfde `ctx` als
      `attackTown` (wat een echte, niet bestuurde aanval had opgeleverd); `meta.ctx` voor een verlaten slag (`restCtx`).
    - **Einde** (`finishFriendly`): niets verandert in de steden (geen verliezen, buit, punten of rapporten). Eindscherm
      (`showFriendlyResult`): winnaar, gesneuveld per kant, 'Automatisch berekend had … gewonnen' (zelfde of andere winnaar),
      **Nog eens** / **Wissel van kant** (nieuwe uitdaging). Verslag in de clanchat van beide spelers.
    - Een openstaande uitdaging telt nergens als 'in een slag': `startPractice`, `startRaid` en `/dismiss` kijken nu naar
      `status IN ('choose','live')` (`/dismiss` slaat ook vriendschappelijke slagen over). `/battle/mode` op een uitdaging → fout.
    - Gemeten lokaal (twee nieuwe steden zonder muur, 60 tegen 60, beide door de computer geleid): live won de aanvaller 1 van 3
      keer (telkens ±55 van 60 gesneuveld aan beide kanten); de automatische berekening gaf telkens de verdediger
      (aanvaller −60, verdediger −51).
    - Tests: `tests/friendly.test.js` (uitdagen, regels, aanvaarden, slag uitspelen, steden ongewijzigd, clanchat; weigeren,
      intrekken, verlopen, computer + overnemen, verlaten slag). Nagekeken met twee spelers in Playwright op pc, gsm en liggend.
      Nieuwsartikel nr. 32, uitleg in de Hulp (Gevechten).

102. **Graphics mooier, realistischer en scherp bij inzoomen** (gevraagd 7/12: "verhoog de graphics: gebouwen, leger, dorpelingen,
    omgeving; hoe mooier en realistischer hoe beter, gezellige en realistische verlichting; ingezoomd is alles flou en wazig;
    laadtijden niet te hoog, vlot blijven werken. **Maak hiervan geen update op de website**" → niet gepusht, geen nieuwsartikel;
    eerst vragen of het online mag). Eerst gevraagd of mooiere graphics meer Cloudflare-verbruik geven: nee, alles wordt in de
    browser getekend (statische bestanden zijn gratis); enkel wijzigingen in `public/shared/` of in `towns.state` kosten iets.
    Oorzaken van het wazige beeld (gemeten met een uitgebouwde stad, iPhone/Pixel nagebootst, zoom 2,8):
    - de renderer was traag (kazerne niveau 3 in 6x: 35 s; stadscentrum 6x: 5,7 s), dus scherpe versies kwamen laat;
    - `HI_BUDGET` op gsm (12 Mpx) was te klein voor wat ingezoomd in beeld staat: scherpe beelden werden voortdurend weggegooid
      en opnieuw geladen (1782 keer 'klaar' voor 450 beelden in 40 s) en ondertussen toonde het spel de wazige;
    - gebouwen op gewone resolutie zonder anti-aliasing (kartelranden, uitvergroot);
    - het canvas tekende hooguit 2 px per punt (iPhone/Pixel: ±3) en zakte op een gsm snel naar 1,1-1,4.
    Gedaan:
    - `render3d.js`: rasters voor kijk-, schaduw- en omgevingsstralen (exact hetzelfde beeld, pixel voor pixel nagekeken):
      9-21x sneller voor gebouwen (kazerne 6x 35 → 1,7 s, stadscentrum 6x 5,7 → 0,66 s);
    - `sprite3d.js`: beelden in gebruik blijven staan, groter budget (gsm 26, pc 56 Mpx), alles met anti-aliasing, `VERSION` 14;
    - `iso.js`/`town.js`: resolutie apart voor bewegen en stilstaan, tot de echte pixeldichtheid (zie CLAUDE.md);
    - licht en materialen: reliëf per materiaal, metaal weerspiegelt hemel en grond, glans op pannen/leer/leien, zachte
      schaduwranden, verwering (vuil onderaan, regenstrepen, korstmos), warmere zon die lager en meer van links komt (linkergevels
      warm in de zon, rechts koele schaduw); schaduwen van muren en bomen en het reliëf van de grond draaien mee.
    Gemeten (container zonder GPU): pc alle 3D klaar 6,9 → 4,6 s bij een koude start; gsm (4x trager) 13,4-14,7 → 12,9-13,9 s;
    beeldsnelheid gelijk (verschillen binnen de ruis), geen haperingen meer door het wisselen van scherpe beelden.
    Nagekeken: pc, gsm rechtop (iPhone, Pixel) en liggend, wereldkaart, oefenslag, avond en nacht (vensters op hun plaats).
    Daarna gevraagd: "Kameel en strijdwagen moet ook mooi zijn. Daarna pushen" → beide als 3D-figuur (zie CLAUDE.md), met
    aanvalsbeweging (speerstoot, boogschot). Gepusht zonder nieuwsartikel (de gebruiker vroeg eerst 'geen update op de website').
    Daarna (met een beeld van de ingezoomde strijdwagen): "Ga intussen nog verder met de characters hun vormen beter te maken.
    Figuur is niet realistisch en iets te bol-achtig of ovaal achtig. Maak het ook realistischer voor alle mannetjes. Dan pushen.
    Je mag achteraf toch update online zetten van dit alles" → nieuwe vormen in de renderer (`rcone`, `frustum`, ovale doorsnede,
    `zmin`), alle mensen, paarden, de kameel en de olifant opnieuw opgebouwd met echte lichaamsvormen (zie CLAUDE.md
    › Lichaamsbouw), paarden met vacht, de strijdwagenpaarden met een kort dekkleed i.p.v. een kleed rond het hele lijf.
    Rendertijd van figuren ±20-28% hoger (omgevingsschaduw bleef 3 stralen; 5 gaf geen zichtbare winst). `VERSION` 15.
    Nu wel een nieuwsartikel over alle graphics samen.

103. **Adelshof 2x2, kathedraal en monument 3x3** (gevraagd 8/12: "Maak adelshof grootte van 2x2, kathedraal 3x3. Monument 3x3").
    - Regels: `size` in `BUILDINGS`; `SIZE_V` 3. `GREW_AT` (per versie wat groter werd) vervangt de vaste lijst: `grewSince(v)`
      geeft wat een stad op versie v moet nakijken (`growBuildings`), zodat een stad van versie 2 enkel Adelshof en kathedraal
      nakijkt. Het monument werd kleiner (4x4 → 3x3): past altijd op zijn oude plek (zelfde hoek `x, y`).
    - Browser: het venster 'Gebouwen zijn groter geworden' heeft een sleutel per versie (`rvs-grew3-<stad>`), anders zag wie het
      in november al kreeg het niet meer. Tekst noemt Adelshof, kathedraal en monument.
    - 3D (`models3d.js`): Adelshof = het paleis (`BIG`, k 1.4) met een erehof (`courtYard`: parterres, wachters, fontein, edelman
      met paard, koets `coach`, smeedijzeren hek). Kathedraal = nieuw ontwerp `greatCathedral` op -1..1, door `FIT` (×1,5) naar
      3x3 geschaald: schip met apsis, dwarsschip met roosvenster, twee torens, vieringstoren, zijbeuk/steunberen (2), luchtbogen
      en pinakels (3), voorplein met priesters, kerkhof met kapel (3); werkt voor alle volken (spitsen of koepels/torentjes).
      Monument: de ontwerpen voor 4x4 met `FIT` ×0,75. `s.apron` volgt de grootte. `VERSION` 16. Steigers voor 3x3 (`art.js`).
    - Nieuwsartikel nr. 34. Getest: `tests/sizes.test.js` (v3: herplaatsen, monument blijft), modelbladen (alle niveaus en
      volken) en in het spel op pc, gsm rechtop en liggend (melding, herplaatsen, gebouwen die op hun plek meegroeien).

104. **Wilde bronnen lonen** (gevraagd 9/12: "het tempo waarop deze hout, goud en steen veins worden verzameld is veel te traag
    ... los het op, zodat dit wel voordeliger is dan de farms in de stad. Maar dit zijn random events, dus niet constant mogelijk
    op te farmen"). Vroeger 80% van een werkplek in de stad, zonder molen/gildehuis. Nu `FIELD.gatherEff` 3 en `gatherPerHour`
    (geëxporteerd) rekent `boost()` mee. De hoeveelheden (`WILD.deposits`) bleven gelijk en een bron komt niet terug: het blijft een
    eenmalige meevaller (sinds 28/12 groeien hout en voedsel wel terug, punt 190). Het groepje in 'Op pad in je gebied' toont nu ook '+X/u'. Hulptekst en nieuwsartikel nr. 35.
    Test: 'een wilde bron levert per dorpeling duidelijk meer op dan een werkplek in de stad'.

105. **Voorraad van wilde bronnen tonen** (gevraagd 9/12: "Toon ook de progress van die aders. Bv hoeveel resources er
    beschikbaar zijn in die ader en hoeveel er over schieten. Ook voor hout, steen, ...").
    - `depositInfo(s, d, speed, now)` (sim.js): `total` (`depTotal` = `WILD.deposits[kind].amount`), `left` op tijdstip `now`
      (loopt tussen twee berekeningen in verder af), `n` dorpelingen aan het werk, `rate` per uur (allemaal samen), `end` = leeg.
    - Kaart (`drawDepositLabels` in `town.js`, na licht en mist, dus ook 's nachts leesbaar): boven elke ontdekte bron een label
      met icoon, 'nog / totaal' en een balk in de kleur van de grondstof; werkt er iemand: '+X/u · leeg over …' en een groene rand.
      Hoogte per soort `DEP_TOP`; uitgezoomd groter (`depScale`, tot 1,5×). De hovertekst toont enkel nog de naam, erboven.
      `town.speed` zet `computeLive` (main.js).
    - Paneel: `depositsHtml` onderaan 'Op pad in je gebied' (ontdekt x van 9, leeg; per bron balk, wie werkt of onderweg is,
      'leeg over' met `data-end`; actief eerst), knop `depPick` = kaart erheen. Status van een groep: '+X/u', 'nog A van B',
      'leeg over …'. Hulptekst en nieuwsartikel nr. 36. Test: 'voorraad van een wilde bron: …'. Getest op pc, gsm en liggend.

106. **Gebouwen draaien, echte schaal, mooiere vlaggen, figuren per volk** (gevraagd 9/12: "Zorg dat je gebouwen kan roteren en dus
    op 4 verschillende manieren van oriëntatie plaatsen. ... De kathedraal zou een zeer groot gebouw moeten zijn, maar vergeleken met
    de molen, zijn beiden praktisch even groot. ... 2 mannetjes aan de kathedraal die ongeveer de helft van de grootte van de
    kathedraal zijn ... Zorg dat alle groottes kloppen tegenover elkaar. ... het leger en dorpelingen van alle type volkeren nog wat
    meer gedetailleerd ... nog iets te ovaal of cirkel achtig ... vlaggen ... Gewoon een vlakke kleur zonder details").
    - Draaien: `b.r` (0-3), `canRotate`/`rotOf`/`checkRotate`/`doRotate` (sim.js), route `/rotate`, `r` bij `/build` en `/move`.
      Niet de muur en niet het havenhuis. 3D: `rotateScene` (exact, kwartslagen) en een eigen beeld per richting; de 2D-terugval
      wordt gespiegeld. Deur, paadjes en erf volgen (`doorOf` in towndress.js). Knop Draaien in het paneel, en bij plaatsen of
      verplaatsen knop Draaien in de balk of toets R (spookbeeld = het 3D-gebouw in die richting + pijltje aan de deur).
    - Schaal: figuren op een erf waren 1,15× (`FK`) en lopende figuren ook (`FIG_K`): nu 1. Grote gebouwen hoger (`TALL`: kathedraal
      1,4, wonder 1,75, Adelshof 1,2, stadscentrum 1,15; enkel de hoogte), torens van de kathedraal hoger. Figuren op een
      geschaald erf blijven even groot (`figXf`). Een mens ±0,46, een huis 0,8-1,4, de kathedraal tot ±6. (Sinds 31/12 kleinere mensen en een hoger gelijkvloers: punt 212.)
    - Vlaggen: 3D-vaandels (materiaal `banner`: plooien, boord, franje, embleem per volk) met een punt (`bannerPlate`) aan een paal
      met dwarslat en gouden knop; 2D-wapperende vlag als zwaluwstaart met schaduw, boord en embleem (gecachet per fase).
    - Figuren: per volk eigen kledij, hoofddeksels, schilden en pantser (`CIV_P`), elite-looks (`LOOK_C`), vlakke schilden in plaats
      van eitjes (`roundShield`, `planeShield`), schubben/lamellen, sandalen, scheenplaten, rokken met franje, sjerpen, kraag;
      paarden met een gestreept kleed. In de slag krijgt elke kant het uitzicht van zijn volk (`st.cv`). `VERSION` 17.
    - Getest: `tests/rotate.test.js`, `tests/figures.test.js` (schild boven het hoofd = zelfde vorm voor elk volk), modelbladen
      (alle richtingen, volken, figuren) en in het spel op pc, gsm rechtop en liggend (draaien via knop en R, neerzetten,
      verplaatsen, oefenslag). Nieuwsartikel nr. 37.
107. **Elke kant van een gebouw afgewerkt** (gevraagd 9/12: "Doe kwaliteitscontrole voor alle gebouwen langs hun 4 verschillende
    kanten. Voor mijn monument lijkt er wat niet te kloppen"; op de foto: het Griekse monument gedraaid, een kale muur met enkel
    zuilen op de hoeken). Alle modellen waren gemaakt voor twee zichtbare kanten (+x, +y).
    - Algemeen: `facade`/`finishFacades` (ramen met vensterbank op elke kale gevel van `walls()`, ook de stenen voet van een huis),
      `wallDetails` op alle vier de kanten (lisenen, rozetten, hoeklijsten).
    - Griekse tempel: niveau 1 zuilen en een deur aan beide uiteinden, wandpilasters langs de cella; vanaf 2 een zuilengang rondom;
      3 metopen rondom en een blauw fronton aan beide kanten; 4 beelden in beide frontons, acroteria op vier hoeken, vier drievoeten.
      Babylon: lisenen, tegelband, rozetten, hangende tuinen en kantelen op alle kanten. Perzië: ramen rondom, bloemperken achteraan.
      Yamato: rode hoekpaal en gouden dakhoek op de vierde hoek. Plein van de wonderen: rand rondom, beeld op de vierde hoek.
      Wachttoren: schoren, schietgaten en ramen ook achteraan.
    - Gecontroleerd met bladen van elk gebouw (alle niveaus x 4 richtingen) voor elk volk. `VERSION` 18. Rendertijd van een
      wonder iets hoger (Babylon niveau 5 ±0,3 → ±0,5 s, één keer per versie). Nieuwsartikel nr. 38.

108. **Roverskampen groeien, verhuizen en lonen** (gevraagd 9/12: "Maak de roversdorpen interessanter. Wanneer een dorp verslagen is,
    verdwijnt het van de map. En er verschijnt dan op random plekken op de kaart een nieuw roversdorp. Hoe langer het duurt dat iemand
    dat dorp aanvalt, hoe sterker het wordt, maar ook hoe meer resources het heeft om te veroveren. Zorg dat het roven het waard is
    rekening houdende met de resources en tijd die je er zelf in moet steken.").
    - Gemeten vóór de wijziging: met een leger 1,5× zo groot als nodig verloor je ±54% (verliesexponent 1,5) en kon je maar een deel
      van de buit dragen: netto ±10–40 per plaats per tocht van 2–5 uur, minder dan een dorpeling.
    - Nu (`CAMP` in `rules.js`): groei vanaf `state.born` (troepen +20%/dag tot ×2,5, buit +50%/dag tot ×5; speltijd), vaste verdediging
      groeit mee. Buit: 300·niveau^2,2 per grondstof (steiler dan vroeger: sterke kampen loonden het minst). Winnen = de hele schat
      (op de karren van de rovers) + krijgsbuit. Met 1,5× het nodige leger, vers kamp: buit ≈ 3,3–3,9× de verliezen, netto ±1,5–3×
      wat dezelfde bevolking als dorpelingen verzamelt in de tijd onderweg; kamp van 4 dagen ≈ 5–6×, 8 dagen ≈ 6–7×.
    - Verslagen: rij gemarkeerd (`state.dead`), nieuw kamp ingevoegd, dan oude rij weg (nieuw id altijd hoger: een oud id in een mars
      of rapport wijst nooit naar een ander kamp). `campSpot` (`worldgen.js`): niveau 1–2 op 5–9 / 6,5–12 tegels van een stad uit de
      zwakste helft (op `townScore`), 3–5 minstens 8 van elke stad en binnen 100% / 45% / 25% van de halve kaart rond het midden; ≥ 4
      van steden, ≥ 3,5 van kampen, ≥ 3 van de heuvelstad; anders eender waar het mag. Legers onderweg naar een verslagen kamp keren
      meteen om (`campGoneTurnBack`), wie toch aankomt krijgt zijn troepen terug; beide met een rapport `campgone`.
    - Afgeslagen aanval: `state.hurt = { at, units }` (aanvullen in `CAMP.healHours` = 6 speluren) en `state.extra` = krijgsbuit van de
      gesneuvelde aanvallers (bij de buit). `/map` geeft per kamp `born`, `healAt` (zolang het herstelt) en `extra`; de browser rekent de
      groei zelf uit (`roverCamp` in `ui.js`, `campGrow` in `world.js`).
    - Kaart: meer tenten per halve keer groter (tot 3 extra), een hoop buit (`A.lootPile`: zakken, hout, kist met goud) vanaf ×1,5 buit,
      rook zolang het herstelt; label 'Nieuw · Rovers · niv. 1' (groen, eerste 3 speluren), '· ×1,6' bij groei, goudkleurig vanaf ×3,5 buit.
      Paneel: sinds wanneer, groei nu en over een dag, bezetting en buit nu, waarschuwing als je opslag te klein is. Aanvalsvenster:
      verwachte uitslag tegen het volle kamp bij aankomst (winst/verlies, verliezen, buit + krijgsbuit, netto).
    - Bots plunderen enkel kampen binnen 12 tegels (`BOT_WAR.campRange`) en kiezen op buit per reisuur (kamp bij aankomst).
    - Migratie `0021`: alle bestaande kampen beginnen opnieuw als vers kamp (`born` = moment van de migratie). Nieuwsartikel nr. 39.

109. **Vriendschappelijke slag zelf uitvechten** (gevraagd 9/12: "Je kan spelers in je clan vragen voor een vriendschappelijke test
    vechtslag. Echter verloopt deze veldslag automatisch. We willen net de optie krijgen om dit zelf manueel uit te vechten, ook om
    te kunnen oefenen.").
    - Oorzaak (nagespeeld met twee spelers in Playwright): de knop 'Zelf besturen' werkte enkel voor wie aanvaardde. De uitdager
      kreeg de computer als hij bij het aanvaarden niet 'online' was (`isOnline`: laatste verzoek < 90 s; `last_seen` wordt hooguit
      elke minuut bijgewerkt en een verborgen tabblad of gsm op zak peilt niet). Typisch: uitdagen, dan via een andere app je
      clanlid roepen → de computer vocht voor jou. Daarbij liep de opsteltijd (75 s) meteen, ook als de uitdager er nog niet was.
    - Nu: de uitdager bestuurt altijd zelf. De slag wacht op wie er nog niet is (`state.wait`, opstelling staat stil, `st.dw`);
      `GET /battle` van die speler = aanwezig (`friendlyPresence`, bevel `{join}` op de tik, deterministisch zoals elk bevel).
      Melding op de gsm van de uitdager bij het aanvaarden (`notifyAccepted`, soort 'chat'); zijn slag opent vanzelf zodra hij het
      spel opent (dat deed `friendlyNews` al bij modus manual). Wie al in de slag zit, ziet 'Wachten op X… 2:56' (aftellen naar
      `FRIENDLY.waitMs` = 3 min), kan intussen opstellen en heeft een knop **Niet wachten** (`/friendly/nowait`). Daarna, of na
      de wachttijd, leidt de computer de troepen van de afwezige (modus auto); die kan in de slag nog 'Zelf besturen'. Komt hij
      terug terwijl de computer zijn troepen leidt: een seintje ('klik bovenaan om het over te nemen').
    - Een wachtende slag wordt pas na `FRIENDLY.staleMs` (3 min) zonder kijkers afgerond, niet na 30 s (wie wacht, mag even naar
      een andere app). `stepTo` telt opstellingstikken zonder bevelen niet mee voor `FB.maxTicksPerCall`.
    - Tests in `tests/friendly.test.js` (wachten, aanwezig, opstelling begint pas als iedereen er is, niet wachten, wachttijd
      voorbij, afronden na 3 min). Nagekeken in Playwright: pc, gsm rechtop en liggend (Bert wacht, Anna komt terug, beiden
      besturen; Niet wachten en overnemen). Nieuwsartikel nr. 40, Hulp (Gevechten) en de uitleg bij 'Vriendschappelijke slag…'.

110. **Gevechten: uitzoomen en in de slag geraken** (gevraagd 9/12: "Sommige spelers ervaren problemen bij gevechten. Uitzoomen
    tijdens gevechten niet mogelijk. Of dat je niet in het gevecht kan geraken. Doe ook een volledige analyse van het spel.").
    - Zoomen (nagespeeld in Playwright, pc/gsm/liggend, aanraakgebaren via CDP): knijpen en het muiswiel werkten, maar er waren geen
      knoppen, knijpen met de knop Lijn aan trok een lijn, liggend begon de slag ingezoomd en mocht je niet ver genoeg uitzoomen, en
      knijpen/dubbeltikken op de balken vergrootte de **pagina** (dan zat alles uitvergroot en kon je niet terug). Nu: `.bt-zoom` met
      in/uit/overzicht/naar je troepen (+ toetsen + - 0 C), `fitLimits` (min. zoom volgt het slagveld en het scherm, ook na draaien),
      `fitAll`, `focus(st, keepZoom)`, tweede vinger tijdens het lijntrekken = knijpen (`iso.js`), `pageZoomLock` (viewport
      `maximum-scale=1` tijdens een slag) + `touch-action: pan-x pan-y` op de balken + `gesturestart` geblokkeerd (iOS).
    - In de slag geraken: `isOnline` = 150 s (was 90 s; met peilen om de 20 s en `last_seen` om de minuut viel een actieve speler soms
      buiten de 90 s → automatisch), `LATE_MS` 90 s apart; `FB.staleMs` 90 s (was 30 s: gsm even op slot = slag afgerond).
      `pendingChoice` → rode balk 'kies nu · 0:43' (actie `battleAsk` toont het venster opnieuw); mislukt `/battle/mode`, dan komt het
      venster terug; het keuzevenster opent ook boven een oefen-/vriendschappelijke slag (`inRealBattle`) en zonder dubbele melding
      erbovenop. Slag open: Wake Lock (scherm blijft aan), meteen peilen bij `visibilitychange`, Esc sluit een lopende slag niet,
      Sluiten zegt hoe je terugkomt, `apply` springt niet terug als de server nog inhaalt, 'Geen verbinding met de slag…' na 3
      mislukte peilingen (`this.fails`). Tests aangepast (`FB.staleMs` i.p.v. vaste 60 s).
    - Analyse (alle schermen op pc, gsm rechtop en liggend, oefenslag tot het einde, twee spelers): geen JS-fouten. Verbeterd:
      ranglijst op de gsm (donkere balk, kolom Burcht valt weg onder 520 px), leeg rapportenvenster. Gemeten: een slag-tik kost
      warm tot ±1,5 ms (Node), een inhaalbeurt van 30 tikken (`FB.maxTicksPerCall`) tot ±45-50 ms CPU, `createBattle` koud ±30 ms:
      ruim boven de 10 ms van het gratis plan (zie §8). Nieuwsartikel nr. 41.

111. **Bots weten niet of je leger thuis is** (gevraagd 10/12: "Bots horen niet te weten of ons leger er is of niet achterliggend.
    En dus niet enkel aanvallen als ze op 'winst' berekenen. Moet random zijn op een moment dat ze zich sterk voelen met veel leger").
    - Oorzaak: een bot speelde elk gevecht vooraf na tegen de troepen die op dat moment in de stad stonden (`simWaves` met `ts.units`)
      en viel enkel aan als hij won. Troepen op mars of in het eigen gebied tellen niet: zodra je leger vertrok, was je stad 'te
      winnen' en koos een wachtende bot je binnen enkele minuten. Met het leger thuis vielen ze nooit aan.
    - Nu (`military` stap 4 in `bots.js`): `feelsStrong` (eigen leger thuis ≥ 80% van `s.bot.armyGoal`) → willekeurig moment
      0,25–2 speluren later (`s.bot.attAt`) → doelwit bij toeval naar gewicht tussen steden van 0,45–1,5× zijn `seenScore` (score
      zonder leger). Geen buit (`ts.res`) meer in de keuze. Een clanlid sluit aan bij een golf zonder na te rekenen.
    - Proef (2 speldagen, 4 bots, Anna even groot, legers komen terug): vroeger 4 aanvallen op Anna zonder leger thuis en 0 met; nu
      2–3, of haar leger nu thuis is of niet (de 9 u rust na een aanval van een bot blijft de grens). Bots vallen elkaar wat vaker aan.
    - Tests: `feelsStrong`/`seenScore`, twee keer dezelfde wereld met hetzelfde toeval (leger thuis of weg) = exact dezelfde aanvallen,
      ook een aanval als ze zouden verliezen. Nieuwsartikel nr. 42.

112. **Mijn leger: thuis/weg en terugroepen vanuit het overzicht** (gevraagd 10/12: "Maak het overzicht duidelijker als je troepen hebt,
    hoeveel er thuis zijn, hoeveel er weg zijn. Idealiter kan je troepen terugtrekken via de interface van je leger. Nu is het altijd
    zoeken om je leger terug te trekken." en "Toon als je versterking stuurt in king of the hill ook het totaal aantal troepen.").
    De server had alles al (`/march/turnback`, `/recall`, `/hill/recall`, veldbevel `home`); de knoppen zaten verspreid (wereldkaart,
    kaart Versterkingen, paneel van de heuvelstad, 'Op pad in je gebied').
    - `awayArmies(app, live)` in `ui.js`: één rij per leger dat niet thuis is (eigen marsen met troepen, gesorteerd op aankomst;
      `mySupport`; `myHill`; groepen met soldaten in `live.field`), met `label`/`dest`/`n`/`note`/`end`, `act` (de knop: `turnback`,
      `recall`, `hillRecall`, `fieldHome`; null op de terugweg, in een veldslag of al aangekomen) en `go` (actie `armyGo` in `main.js`:
      mars = wereldkaart op de huidige plek + paneel van de mars; bondgenoot = zijn stad; heuvelstad = `hillGo`; gebied = `fieldPick`).
    - Tabblad **Mijn leger**: kaartje 'Mijn leger' met het totaal en twee grote getallen **thuis** (groen) en **weg** (oranje; weg = onderweg,
      elders én in je gebied), dan een kaartje per leger (`.bcard.away`, kleur per soort: soort, bestemming, aantal, figuurtjes per soort,
      aftelling, knop), dan de soorten zoals vroeger. Liggend: aftelling zonder tekst, knop over de volle breedte.
    - Stadsoverzicht: kaart **Leger** (vroeger 'Leger thuis') met 'x thuis · y weg' en de lijst 'Niet thuis' (knoppen Toon en Terugroepen).
      Je eigen troepen bij een bondgenoot en in de heuvelstad staan daar (niet meer bij 'Versterkingen'); die kaart heet nu
      **Versterking in je stad** en toont enkel troepen van anderen bij jou.
    - Verstuurvenster: onderaan altijd **Troepen n** (aanval, verkenning, versterking). Versterking naar de heuvelstad: 'Nu in de stad: x
      troepen, waarvan y van jou. Nog z onderweg als versterking.' en 'Daarna in de stad …' (`hillGarrison`: garnizoen uit `/map`, je
      eigen deel uit `myHill`; enkel de clan van de koning ziet het garnizoen, anders enkel je eigen troepen). Garnizoen van je clan in
      het paneel van de heuvelstad: totaal en aantal per speler.
    - Tests: `waar is je leger…` en `versterking naar de heuvelstad…` in `tests/game.test.js`. Nagekeken in de browser op pc, gsm en
      liggend (terugroepen van aanval, versterking, heuvelstad en groep; tik op een kaartje; versturen naar de heuvelstad). Nieuwsartikel nr. 43.
113. **Relikwie blijft 24 uur na aankomst** (gevraagd 11/12: "Na verplaatsen van relikwie, dient de relikwie 24u aanwezig te zijn bij
    de stad vooraleer die terug verplaatst kan worden."). Geldt na elke aankomst in een monument (verplaatst, verdiend én gestolen), zodat
    een clan relikwieën niet snel heen en weer kan schuiven. `HILL.relicStayMs` in `rules.js`; kolom `relics.stored_at` (migratie 0022,
    bestaande relikwieën vanaf hun laatste `arrive_at`), gezet bij aankomst (`relicsDue`) en bij een gestolen relikwie die thuiskomt
    (`storeCarried`). `moveRelic` neemt de langst aanwezige relikwie en weigert met de resterende tijd zolang 24 uur niet voorbij is
    (de 2 uur aankondiging komt erna). Annuleren of een verplaatsing die niet doorgaat, verandert `stored_at` niet. Gedwongen verhuizen
    (`relicsToClan`: verrader buitengezet, speler verwijderd) negeert de wachttijd. `/state` stuurt per relikwie `freeAt`; de kaart
    Relikwieën toont de aftelling in plaats van de knop Verplaatsen. Hulp en uitleg van de heuvelstad aangevuld. Test in
    `tests/hill.test.js`. Nieuwsartikel nr. 44.
114. **Relikwie stelen = de aanval winnen** (gevraagd 11/12, na een klacht: een aanvaller versloeg op 10/12 om 23:00 een Griekse stad
    waarvan de relikwie klaarlag om om 23:51 te vertrekken, maar ze ging niet mee). Oorzaak: stelen vroeg dat *alle* troepen in de stad
    sneuvelden, en taaie eenheden (`tough`: hopliet 0,4, onsterfelijke 0,3) houden na een verloren slag altijd gewonden over
    (`survivors` in `battle.js`, `battleOutcome` in `fieldbattle.js`): 4 van de 10 hoplieten bleven leven. Een stad met 2+ taaie
    eenheden kon zo nooit bestolen worden. De gebruiker: "als de aanvaller wint, wint de aanvaller". Nu in `attackTown`: `won` =
    `attWins` en de aanvaller heeft overlevenden (om de relikwie te dragen) → `stealRelics` (nog altijd enkel met een eigen monument).
    Geldt ook voor een live slag die gewonnen wordt door het plein te houden. Edelmannen werkten al zo (`applyNobles` vraagt enkel
    `attWins` en een levende edelman): vastgelegd in dezelfde test. De relikwie van die avond werd met de hand naar de aanvaller
    gezet (11/12 08:59, rechtstreeks in D1, `stored_at` = dat moment). Tekst van de heraut, hulp en heuvelpaneel aangepast. Test in
    `tests/hill.test.js`. Nieuwsartikel nr. 45.
    - (Toen nog open, opgelost in nr. 127:) `relicsDue` liet een relikwie in `prep` vertrekken zodra `until` voorbij was, ook als er
      een aanval aankwam die nog niet verwerkt was (in `crontick.js` loopt `hillTick` vóór `processDue`). Een live slag of de keuze
      zelf/automatisch (tot ±13 min) rekent nog altijd met het einde van de slag (`finishBattle` geeft `now` als tijdstip).
115. **Een leger maar één keer tegemoet gaan** (gevraagd 11/12: "Zorg ervoor dat je maar 1x een leger tegemoet kan gaan. Eens je
    verloren hebt tegen dat leger, kan je datzelfde leger geen tweede keer tegemoet gaan."; uitdrukkelijk **geen nieuwsartikel**).
    Vroeger keek `/intercept` enkel of er al troepen onderweg waren of vochten (`status IN ('out', 'battle')`); na een verloren open
    veldslag keerden die terug (`back`) en kon je hetzelfde leger opnieuw opwachten. Nu weigert `/intercept` een leger of verkenning met
    `marches.fought = 1` (gezet door `fieldClash`, automatisch én live, en door `scoutClash` voor verkenners die deels ontsnapten).
    In de browser: `canIntercept` in `ui.js` kijkt naar `m.fought` (kwam al mee in `/state`); het paneel op de wereldkaart zegt dan
    "Je ging dit leger al tegemoet en verloor: een tweede keer kan niet." Terugroepen vóór de ontmoeting telt niet (er was geen slag):
    dan mag je opnieuw sturen. Hulp (Open veldslag) aangevuld. Tests in `tests/marches.test.js`.
116. **Heuvelstad: 2 per week, eender waar; relikwie 48 uur** (gevraagd 12/12: "Na relikwie te verkrijgen of na het verplaatsen ervan
    moet er nu 48 uur gewacht worden ipv 24 uur. Heuvelstad gaat gewoon door tot dat een clan 4 relics heeft. Start de volgende, morgen
    om 17u. Vanaf nu, 2 per week. Steeds op random momenten (behalve morgen dan). [...] Nu moet het letterlijk random zijn, kan eender
    waar spawnen. [...] deel de kaart op in 2. Als er een heuvel zit in de ene helft, zorg dan dat hij erna in de andere helft komt").
    Op 12/12 lagen er 4 relikwieën (2 bij Huis van de Eik, 1 Orde van de Valk, 1 gedragen door Jennifer VDW) en kwam er geen heuvelstad meer.
    - `HILL.relicStayMs` = 48 u (geldt ook voor relikwieën die er al lagen, vanaf hun `stored_at`).
    - Geen limiet van 4 meer: `hillTick` spawnt ook met ≥ 4 relikwieën (`relicCount` weg), de aftelling verschijnt altijd (`/state`,
      `hillPublic`). Winnen blijft `checkWinner` (4 in de monumenten van één clan). Een verloren relikwie geeft geen extra heuvelstad
      meer (`relicLost` weg; heraut-teksten aangepast).
    - **Wanneer** (`nextHillAt` in `hill.js`): elke week (vanaf `HILL.weekStart` = ma 7/12 0u Belgische tijd) heeft 2 helften van 3,5 dag
      (ma 0u – do 12u, do 12u – ma 0u). Verschijnt er een, dan komt de volgende in de **volgende helft**, minstens `HILL.spreadMs` (36 u)
      later, op een willekeurig moment tussen `HILL.hours` (9 en 22 u, Belgische tijd met zomeruur: `brusselsOffset`, `dayWindows`,
      `pickMoment`), vast per wereld (seed) en helft. `spawnHill` zet zo `world.hill_next`. Eindigt een ronde (`endRound`) en was dat
      moment al (bijna) voorbij, dan `afterRoundAt`: willekeurig (overdag) tussen 1 en 13 uur na het einde; anders blijft het moment.
      Overdag omdat elke nieuwe heuvelstad een melding met geluid geeft (keuze van Claude, niet gevraagd).
    - **Waar** (`hillSpot`): eender waar op bebouwbaar land (≥ `HILL.edge` = 2 van de rand, ≥ 6 van steden, ≥ 2,5 van kampen), maar in de
      andere helft dan de vorige heuvelstad: `halfOf(x, y)` = links (x < y) of rechts zoals de kaart op het scherm staat (isometrisch).
      Geen plek in die helft: de eerste helft. `quadOf` weg.
    - De volgende (13/12 17u) is rechtstreeks in D1 gezet (`world.hill_next`); de vorige (ronde 4) lag rechts, dus ronde 5 komt links.
    - Hulp, heuvelpaneel en het bevestigingsvenster bij Verplaatsen aangepast. Tests in `tests/hill.test.js` (helften, planning, 48 u).
      Nieuwsartikel nr. 46.
117. **Academie: onderzoek Handel voor grotere karavanen** (gevraagd 12/12: "Zorg in de academie voor onderzoek naar betere caravans die
    meer grondstoffen kunnen vervoeren per trip. 2 upgrades mogelijk"). Nieuwe soort `trade` ('Handel') in `TECH_LINES` met 2 rijen:
    `carts` **Grote karren** (rij 1, Academie 1 = IJzer; 600 voedsel, 1200 hout, 600 goud, 2 u) en `oxwagons` **Ossenwagens** (rij 2,
    Academie 2 = Gilden; 1800/3000/600 steen/2000, 5 u). Elk `ship: 0.5`: `shipMult(tech)` = 1 + som, `shipMax(L, tech)` =
    `MARKET.shipPerLevel` × L × shipMult (markt 5 met beide: 10.000). Geen invloed op slagen (`auto: {}`), wel punten zoals elk onderzoek.
    De server (`/march`, kind `trade`) en de bots gebruiken `shipMax`; bots onderzoeken ze als laatste (`TECH_ORDER`). Snelheid en de
    regel van één karavaan per 8 uur blijven. Markt, venster Grondstoffen sturen en het verbeteren van de markt tonen het maximum met
    de bonus (`shipNote`); de Academie toont de soort over de hele breedte (zoals Belegering). Wereldkaart: een karavaan krijgt een wagen
    per begonnen 2500 grondstoffen (hooguit 3; geldt ook voor schatting). Keuzes van Claude (niet gevraagd): +50% per stap, de kosten,
    de namen en de extra wagens. Tests in `tests/trade.test.js` (regels, volgorde, server-limiet). Nieuwsartikel nr. 47.
    Nagekeken in Chromium (pc en gsm): Academie, markt en een karavaan van 4.500 op de wereldkaart.
118. **Vensters op iPhone verspringen niet meer** (gevraagd 12/12, met een video: "Een gebruiker kan niet op aanvallen klikken op iPhone.
    Het verspringt altijd. Kan ook niet naar boven scrollen voor de menu weg te doen"). Oorzaak: `.modal-card` had `max-height: calc(100vh - 32px)`.
    In Safari (adresbalk boven, werkbalk onder) is `100vh` ±150 px hoger dan het zichtbare stuk, dus het venster stak boven en onder uit:
    de titel met het kruisje zat achter de adresbalk en de knop Vertrekken achter de werkbalk. Scrollen in het venster ging maar een
    klein stukje, de rest was terugveren (de video: inhoud schiet telkens terug). Nu: `.modal` is een raster met één rij
    (`grid-template-rows: minmax(0, 1fr)`) en `.modal-card` krijgt `max-height: 100%` van die rij, met `overscroll-behavior: contain`.
    De rand rond het venster is minstens de veilige zone (`env(safe-area-inset-*)`: notch en balk onderaan in de app op het beginscherm).
    Hetzelfde voor het aanmeldscherm (`.auth-card`). Een meescrollend kruisje is geprobeerd maar viel over de knop 'alle' van de bovenste
    rij, dus weggelaten. Nagekeken in Chromium (gsm met een kleiner zichtbaar stuk dan 100vh, liggend en pc): met de oude regels vallen
    titel en Vertrekken buiten beeld, met de nieuwe past alles en blijven beide bereikbaar.

119. **Drie nieuwe volkeren: Chinezen, Turken, Vikingen** (gevraagd 13/12: "Kan je werk maken van nieuwe volkeren in het spel? [...]
    Chinezen, Turken, Vikingen. [...] Maak voor elk volkeren de speciale troepen in stadhuis gebaseerd op hoe het in age of empires is.
    Zorg dat de troepen gebalanceerd zijn. Zorg ook voor elk volk dat de troepen en gebouwen worden ontwikkeld qua uiterlijk [...]
    Zorg voor mockups van alles en toon ze me. Passen de Romeinen eventueel ook in deze tijd? Nog niet live zetten").
    Mockups als privé-artefact voor de gebruiker. Eerst enkel lokaal; dezelfde dag live gezet op vraag van de gebruiker ("Voeg de nieuwe
    volkeren toe live. Die heeft momenteel niet veel impact op huidige spel. Is enkel relevant voor wanneer er nieuwe spelers meedoen of
    als we een nieuw seizoen starten"): bestaande steden houden hun volk, nieuwe spelers en nieuwe bots kunnen een van de 8 krijgen.
    - Regels (`CIVS`, `UNITS`, `ELITE`, `HP`, `FIELD.speed` in `rules.js`): Chu Ko Nu (`multi` 0,5: elk schot raakt ook de dichtste
      buur binnen `ELITE.multiR`; `range` −0,4; snel, `rate` 750), vuurlansier (`charge` 1,5 bovenop de ×1,8 van ruiters), janitsaar
      (`pierce` 0,5: pantser telt half; automatische slag: verdediging − `pierceK` × aandeel kogels × pierce), grote bombarde
      (`siege`, `artillery`, `walls` 3, `wallRange` 8,5: verder dan torens), berserker (`regen` 1 hp/s voor gewonden; automatisch:
      `regenTough` 25% staat weer op; niet in een replay), huiskarel (schild, def. tegen schutters 60, `bonus.rng` 0,6). Oude steden
      houden hun volk: `ensureTerritory` kiest uit `LEGACY_CIVS` (vaste lijst van de eerste vijf), anders veranderde hun volk.
    - Balans (`tests/elite.test.js`, gelijke waarde in grondstoffen tegen elke andere elite en de gewone troepen): gemiddelde marge
      Chu Ko Nu +0,15, vuurlansier −0,05, janitsaar +0,22, berserker +0,45, huiskarel +0,42, binnen het bereik van de bestaande elite
      (yabusame −0,33 … hopliet +0,57). Bombarde = belegeringstuig (−0,82 in open veld, stenenwerper −0,70); tijd tot de eerste bres:
      stenenwerper 12,9 s, bombarde 26,9 s, ram 27,9 s, katapult 59,9 s.
    - Gebouwen (`models3d.js`): China rode zuilen (`pillarMat`), gebogen daken (`cnRoof`), geel geglazuurd enkel op niveau 5 van de
      grote gebouwen (`IMPERIAL`: stadscentrum, Adelshof, kathedraal, monument; anders werd een hele stad felgeel), wonder = Tempel
      van de Hemel. Turkije loden koepels, potloodminaretten, gestreepte bogen, houten erkers; wonder = moskee met een waterval van koepels en potloodminaretten.
      Vikingen langhuizen met graszoden, drakenkoppen, houten zuilen; wonder = staafkerk. Per niveau en volk ook `CIV_WALL`.
    - Figuren (`figmodels.js` `CIV_P`, `LOOK_C`; 2D `figures.js`): China lamellen, kegelhoed (`douli`) en `cnhelm`, Turkije tulband,
      sjerp, snor en `chichak`-helm, Vikingen wollen muts, `spangen`-helm, rond schild, volle baard. Elite: chukonu (kruisboog met magazijn), firelancer (ruiter met vuurbuis), janissary (börk, roer),
      berserker (berenvel, twee bijlen), huskarl (spangenhelm, rond schild, Deense bijl), bombarde (soort 'g', bronzen loop op een
      slee, terugslag `BOMB_REC`). 2D-terugval `A.bombard`, projectielen `A.shot(..., 'ball' | 'bullet')`. `VERSION` 19.
    - Gecontroleerd: bladen van alle niveaus × 4 richtingen, steden op niveau 5 in het echte spel (3 volkeren), volkskiezer
      (8 volkeren) op 1440×900, 390×844 en 915×412, trainpaneel Kasteel, oefenslag met bombardes en janitsaren; geen JS-fouten.
    - Romeinen: passen beter dan de drie nieuwe (de bestaande vijf komen uit de oudheid); idee voorgelegd, nog niet gebouwd.
120. **Geen teller van de aanvallen op de heuvelstad** (gevraagd 13/12: "Zorg er voor dat spelers niet zien hoeveel aanvallen er binnen
    komen op de relikwie stad. Ze zien nu '1 aanval op komst' als ze op de stad klikken, zo zien ze hoeveel andere spelers er op komst zijn").
    De regel 'N aanvallen op komst · volgende vrije aankomst' in het paneel van de heuvelstad (`hillPanelHtml` in `ui.js`) is weg.
    Het verzendpaneel toont nog wel hoeveel later jouw eigen leger aankomt door de wachtrij, nu met de regel ('hooguit één aanval per
    15 minuten') in plaats van 'een andere aanval komt eerder aan'. `hill.queue` (aankomsttijden) blijft in `/map` voor die berekening
    (`slotAfter`); de clan van de koning ziet aanvallen op de stad, zoals bij een eigen stad, onder 'Onderweg hierheen'.
121. **Zelf kiezen welke troepen terugkeren** (gevraagd 13/12: "Zorg dat je troepen kan terug trekken, maar niet per se alles. Je kan
    zelf selecteren welke troepen je wilt terug trekken. Zowel bij clanlid als de heuvelstad"; uitdrukkelijk **geen nieuwsartikel**).
    - Server: `/recall` (versterking bij een clanlid) en `/hill/recall` nemen `units` (soort → aantal); zonder `units` = alles (zoals
      vroeger, ook voor de gastheer die terugstuurt en voor bots). `pickUnits(have, want)` in `battle.js`: per soort hooguit wat er
      staat; onbekende soorten, negatieve of ongeldige aantallen tellen niet; niets gekozen = fout 'Kies welke troepen terugkeren.'.
      De rest blijft en verdedigt mee; de terugkeer (mars `return`) loopt op het tempo van de traagste gekozen soort.
    - Geen verdubbeling bij gelijktijdige verzoeken: de rij in `support` wordt enkel gewijzigd als ze nog dezelfde inhoud heeft
      (`changeSupport`: `WHERE id = ? AND units = ?`, opnieuw proberen), voor terughalen (`takeSupport`), aankomst van versterking
      (`arriveSupport`) en verliezen na een slag (`loseSupport`: nu de verliezen aftrekken van wat er *nu* staat, niet de oude inhoud
      overschrijven). `hill_troops` had al een versie (`v`); `recallHill(db, world, speler, t, want)` gebruikt die. Blijft er van de
      koning nog iets in de heuvelstad, dan blijft hij koning; anders zoals vroeger (`refreshHolder`, heraut als de stad leeg staat).
    - Browser: de knoppen **Terugroepen** (Mijn leger, stadsoverzicht) en **Mijn troepen terughalen** (paneel van de heuvelstad) openen
      het venster **Troepen terughalen** (`recallHtml`/`recallSummaryHtml` in `ui.js`, modal `recall` in `main.js`): per soort een
      getal (begint op 0) met 'alle', bovenaan 'Alles' en 'Niets', samenvatting 'Naar huis · Blijven · Thuis over'. Heuvelstad: haal
      je alles weg en zit niemand anders van je clan erin, dan de waarschuwing dat de stad daarna leeg staat (garnizoen uit `/map`,
      dat bij het openen wordt bijgewerkt als het ouder is dan een minuut). Versterking van anderen in je stad terugsturen = knop
      `sendBack` (sinds punt 128 hetzelfde venster, alles aangevinkt). Titels van vensters houden 30 px vrij voor het kruisje (liep op gsm erover).
    - Tests: `tests/marches.test.js` (deel, te veel, niets, gastheer, alles terug thuis zonder verlies of verdubbeling, slag na een
      gedeeltelijke terugroeping), `tests/hill.test.js` (deel, koning blijft, rest = stad leeg), venster in `tests/game.test.js`.
      Nagekeken in Chromium op 1440×900, 390×844 en 915×412 (bondgenoot en heuvelstad, deel en alles).
122. **Hooguit 2 aanvallen tegelijk per speler op de heuvelstad** (gevraagd 13/12 avond: "Vanaf nu mogen spelers niet meer dan 2
    aanvallen tegelijkertijd uitsturen op een heuvelstad [...] Dit om zo andere spelers niet te kunnen laten aanvallen door telkens een
    kwartier te moeten laten wachten. Aanvallen die nu nog gepland stonden, blijven staan"; met een nieuwsartikel met "een humoristische
    knipoog naar de spelers die dit wel deden en misbruikten"). Wie veel aanvallen tegelijk stuurde, nam alle plaatsen van 15 minuten
    in de wachtrij in.
    - `HILL.maxAttacks = 2` in `rules.js`: per speler, aanvallen (`kind = 'attack'`) met status `out` of `battle` naar de actieve
      heuvelstad. Versterking en verkenning tellen niet; elk clanlid heeft zijn eigen 2. Op de terugweg (`back`) telt een aanval niet meer.
    - Server: `hillAttackLimit(db, h, speler, nu)` in `hill.js` (null of de uitleg, met wanneer de eerste aankomt); `marchToHill`
      controleert vooraf (fout 409, troepen blijven thuis) en `insertHillAttack` nog eens atomair in dezelfde `INSERT … WHERE` als de
      wachtrij (`COUNT(*) … < ?`), zodat ook gelijktijdige verzoeken samen nooit over de limiet gaan. Bots hadden er al hooguit 1.
      Wat al onderweg was (er stonden er meer), blijft: een nieuwe kan pas als er minder dan 2 onderweg zijn.
    - Browser: `myHillAttacks(app, id)` in `ui.js` (eigen marsen uit `/state`). Paneel van de heuvelstad: aan de limiet staat de uitleg
      en is **Aanvallen** uit; het verstuurvenster toont dan enkel de uitleg (geen knop Vertrekken), anders 'hooguit 2 tegelijk (nu n)'.
      Ook in de hulp en 'Hoe werkt het?'.
    - Nieuwsartikel nr. 49 ('Aan onze handdoekenleggers': de wachtrij als ligstoelen aan het hotelzwembad).
    - Tests in `tests/hill.test.js` (2 van 3 gelijktijdige, troepen thuis, verkennen en clanlid wel, oude aanvallen blijven, pas weer
      als er minder dan 2 onderweg zijn); de wachtrijtest stuurt nu 2 van Anna en 1 van Bert.

123. **Mooiere everzwijnen** (gevraagd 14/12 met een screenshot: "Maak de everzwijnen veel mooier"). Het oude 3D-model was een
    bruine klomp op stokpootjes. Nu (`boar` in `figmodels.js`): gedrongen wig van lage achterhand naar zware schouders met een bult
    op de schoft, een kam van grove borstels (het langst op de schoft), een grote, laaghangende kop met een platte roze-grijze snuit
    met neusgaten, gekrulde slagtanden, lichte grijze wangen, kleine puntige oren, korte poten met ham/sprong en gespleten hoeven.
    Nieuw materiaal `bristle` in `render3d.js` (grove haren in de lengte van het lijf, grijze puntjes `c2`; `vert` voor de poten).
    Bewegingen: `walk` = draf (diagonale paren), `idle` = wroeten (de snuit woelt, 8 beelden), `atk` = kopstoot omhoog met de
    slagtanden (`B_HEAD`/`B_LUNGE`; 'boar' staat nu in `ATK_KINDS` en krijgt `attack` in een gevecht). In je gebied scharrelt een
    zwijn: de helft van zijn cyclus draven, dan stilstaan en wroeten (`boarWalk` in `town.js`, eigen ritme per id; plaats en
    tikvlak volgen dezelfde 'looptijd'). Nieuwe sleutel `z` (zwijn) in `getFig`, zodat de oude beelden niet in Cache Storage
    blijven hangen (geen `VERSION`-ophoging nodig). Ook de 2D-reservetekening (`drawBoarFig`) volgt de nieuwe vorm. Getest in het
    spel op pc, gsm rechtop en liggend; test in `tests/figures.test.js`. Nieuwsartikel nr. 50.
    In dezelfde vraag: "houdt een automatische veldslag rekening met muren? … gewone troepen maken in replays muren kapot, is dat
    echt zo?" De gebruiker wilde daarover **eerst enkel een analyse** (niets gewijzigd); zie §8 'Muren zonder belegeringstuig'.

124. **Seizoensoverzicht** (gevraagd 14/12: "Wanneer er een winnaar is (4 relics van clan) en dus het seizoen gedaan is, voorzie een
    overzicht ranking van allemaal stats: meeste speeltijd, meeste aanvallen gedaan, meeste aanvallen binnen gekregen, meeste leger
    kwijt geraakt, meeste leger verslagen, meeste buit gestolen, meeste buit verloren").
    - Tellers per speler in `players.stats` (JSON, migratie `0023`), sleutels in `STAT_KEYS` (`functions/lib/stats.js`): `play`, `att`,
      `attWon`, `hit`, `held`, `lost`, `killed`, `loot`, `looted`, `camps`, `vassals`, `betray`, `relics`. `tally(db, id, pts, delta)`
      telt ze op in **dezelfde UPDATE als `kill_pts`** (vervangt `addKillPts`; geen extra D1-query's per gevecht). Gebruikt in
      `attackTown` (aanvaller; verdediger `hit/held/looted`; elke verdedigende groep `lost` + een deel van de gesneuvelde aanvallers
      naar de waarde van zijn leger via `shares()`), `attackCamp` (`camps`), `fieldClash` (enkel `lost/killed`) en `attackHill`
      (telt als `att`, niet als `hit`). Niet geteld: verkenners, overvallen van barbaren en gevechten in je eigen gebied.
    - **Speeltijd**: sinds 15/12 (§7 nr. 130) enkel via de peiling `/state?act=1` uit een gewone browser (`markSeen()` in `stats.js`,
      hooguit 1×/min, eigen ankerpunt `players.play_at`): de tijd sinds de vorige getelde peiling telt als die ≤ `PLAY_GAP` (2 min) is
      en het spel niet gedaan is. `act=1` = zichtbaar en in de laatste 5 min een klik/toets/scroll (`statePath()` in `main.js`).
    - **Terugwerkend** (migratie `0023`): de gevechten van de laatste 14 dagen uit de aanvalsrapporten (elk gevecht één keer, uit het
      rapport van de aanvaller; de verdediger via `defender.name`, die krijgt ook de verliezen van zijn versterking). `world.stats_from`
      (gevechten) en `world.play_from` (speeltijd) = vanaf wanneer geteld; NULL = vanaf de start (nieuwe wereld).
    - Zichtbaar **pas als het spel gedaan is**: `/leaderboard` stuurt dan per speler `stats` en `season { fightsFrom, playFrom, end }`.
      Eindscherm (`endHtml` → `seasonHtml` in `ui.js`): 4 totalen, dan per statistiek een kaart (`SEASON_STATS`) met podium (goud,
      zilver, brons; gelijke waarden delen de plaats), een eretitel voor nummer 1 (De Onvermoeibare, De Oorlogszuchtige, Het Mikpunt,
      De Grafdelver, De Slachter, De Plunderaar, De Melkkoe, …), "Jij: 4e met …" en de volledige ranglijst (`details`). Knop
      Spelers / Met computerspelers (`seasonWho`, standaard enkel echte spelers; speeltijd altijd zonder bots). Optionele kaarten
      (vazallen, relikwieën, verraad = De Judas, nieuw icoon `dagger`) verschijnen enkel als iemand er iets heeft. Ook via de knop
      Seizoensoverzicht in de ranglijst. Test in `tests/stats.test.js` (+ controles in hill/camps); nieuwsartikel nr. 51.

125. **Nieuw seizoen: verborgen relikwieën en de race naar het monument** (gevraagd 14/12: "zodra het nieuwe seizoen start, de optie
    kan gekozen in de admin pagina … Relikwieën zijn verborgen … Dit heeft echter een 'caching' effect … Als er relic verplaatst wordt,
    krijgt iedereen de melding 'een relikwie wordt verplaatst' … Vanaf het nieuwe seizoen duurt het 4 uur om een relic te kunnen
    verplaatsen. Wel terug verplaatsbaar om de 24 uur" en, als apart nieuwsartikel: "vanaf de eerste speler in de wereld een monument
    heeft gebouwd, de eerste heuvelstad zal verschijnen. Vanaf dan, 3 per week op random momenten").
    - **Regels per wereld**: `world.opts` (migratie `0024`, JSON `{ v, hiddenRelics }`), `seasonRules(world)` in `rules.js` (`SEASON_V` = 2,
      `HILL.season2`). `/admin/reset` zet `v = 2` en het vinkje 'Relikwieën verborgen' (standaard aan). De lopende wereld (zonder `opts`)
      houdt de oude regels (2 per week, 2 u, 48 u, alles zichtbaar). Beheer toont de regels van de wereld in de statusregel.
    - **Eerste heuvelstad**: `hill_next = 0` bij de start; `hillTick` → `waitForMonument` → `firstMonumentAt` (één SQL-vraag met `json_each`
      over de steden van echte spelers; een monument in aanbouw telt niet) → `hill_next = nu` (atomair, `AND hill_next = 0`; meteen, ook
      's nachts) en een heraut "X bouwde het eerste monument van de wereld! De eerste heuvelstad verschijnt nu.". Daarna `nextHillAt(seed, na, 3)`.
    - **Verborgen**: tabel `relic_intel` (per clan en stad: gezien of niet, wanneer, door wie). Elke aanval (ook verloren) en elke geslaagde
      verkenning op een stad van een andere clan schrijft de rij (relikwie gezien) of wist ze (niets). Gestolen = gewist (ze reist mee).
      `hillPublic` stuurt enkel de eigen relikwieën/tochten + `seen`; kaart: glinstering met '?', stadspaneel `relicNoteHtml`, regels in het
      rapport. Herauten: 'Een relikwie wordt verplaatst.' (aan iedereen, met melding), gestolen: enkel de clan van de dief, verdiend: wel
      de clan (de heuvelstad is openbaar) maar niet het monument; geen heraut bij vertrek en aankomst. Bots: enkel de kennis van hun clan.
    - Keuzes van Claude: computerspelers tellen niet voor het eerste monument; '4 uur' = de aankondiging vóór het vertrek (de reis komt
      erbij, zoals de 2 u van vroeger); de ranglijst toont nog hoeveel relikwieën elke clan heeft (niet waar).
    - Bijgestuurd door de gebruiker (14/12): "heuvelstad komt direct als monument klaar is" (geen wachten tot 9u 's nachts; sinds 22/12 24 uur later, punt 158),
      "Annuleren verplaatsen van relic is niet mogelijk" (seizoen 2: `relicCancel: false`, `cancelRelic` weigert, geen knop Annuleren;
      de lopende wereld kan nog annuleren), "Bij diefstal wel zeggen welke clan het gestolen heeft" (heraut: "<clan> heeft een relikwie
      gestolen! …"). Nieuwsartikels 52 en 53 aangepast. Tests: 4 nieuwe in `tests/hill.test.js`. Nieuwsartikels nr. 52 (verborgen relikwieën)
      en nr. 53 (eerste heuvelstad na het eerste monument, 3 per week).
126. **Rapporten delen met je clan** (gevraagd 14/12: "Geef mogelijkheid om rapporteren te delen met je clan").
    - Onder elk rapport (`shareRowHtml` in `ui.js`): opmerking (mag leeg, max. 200 tekens) + 'Delen'; daarna 'Gedeeld in de clanchat'
      met een knop naar de chat. `POST /report/share` {id, note}: enkel je eigen rapport, één keer per clan (`reports.shared` = team_id,
      opgeëist met een UPDATE; na een clanwissel kan het opnieuw met de nieuwe clan).
    - Een **kopie** hangt aan het chatbericht (`messages.report`, migratie `0025`: `{ rid, kind, title, res, at, note, data }`), dus ze
      verdwijnt mee met oude chatberichten en blijft bij de clan, ook als het rapport zelf opgeruimd werd of wie deelde van clan wisselt.
      Tekst van het bericht = 'Rapport: <titel> · <opmerking>' (voor de voorvertoning en de gsm-melding, die gewoon werken via `postChat`).
    - `GET /chat` geeft per gedeeld rapport enkel een kaartje (`rep` via `json_extract`: soort, titel, uitslag `reportResult`, tijd,
      opmerking), niet de inhoud. Tik = `GET /chat/report?id=<bericht>` (enkel als het bericht in de chat van je huidige clan staat) →
      venster `shared` (`sharedReportHtml`: wie deelde, opmerking, het rapport zoals de deler het zag, 'Terug naar de clanchat').
    - **Replay**: `GET /replay?id=&share=<bericht>` laat een clanlid de replay van dat rapport zien (enkel die replay, `sharedReplay`),
      vanuit de kant van wie deelde (`role` + `by`); het eindscherm spreekt dan over 'de verliezen van <naam>'. Wie zelf in `who` staat,
      ziet gewoon zijn eigen kant.
    - Keuzes van Claude: enkel de clanchat (niet de chat voor iedereen of privé); elk soort rapport mag gedeeld worden. Tests in
      `tests/share.test.js`; nagekeken in de browser (pc, gsm rechtop en liggend). Nieuwsartikel nr. 54.
127. **Relikwie stelen: waar lag ze op het moment van de slag** (gevraagd 15/12: "Myheroic werd vannacht 3 keer aangevallen terwijl
    hij een relic had. 3 keer verloren, echter, enkel de laatste speler kreeg de relic in plaats van de eerste die de stad had
    verslagen. Ga dit na.").
    - Onderzoek in D1 (`hill_log`, `relics`, rapporten; tijden in UTC, Belgische tijd = +1 u): 14/12 21:43 kondigde MyHeroic de
      verplaatsing van zijn relikwie naar Nicolai (Duivenhemel) aan; ze vertrok om **23:43:53**. Een nieuwe relikwie (Huis van de Eik
      won de heuvel om 20:47:52) reisde naar MyHeroic en kwam pas aan om **00:10:06**. Aanvallen gewonnen: Lisa **23:48:33** (er lag
      niets: de ene was 4 min weg, de andere nog onderweg), Jasonvdw **00:08:28** (98 s vóór de aankomst), Zeel The Great **00:19:43**
      (nam de nieuwe relikwie mee, thuis om 04:24:35). Dat klopt dus met de regels; geen correctie in de database.
    - Wel een zwakke plek gevonden die net zo'n uitkomst kon geven: de uitkomst hing af van wanneer de server iets verwerkte.
      `relicsAt(db, world, town, t)` in `hill.js` (gebruikt door `attackTown`, `stealRelics` en `scoutTown`) verwerkt eerst alle
      relikwieën tot `t` (`relicsDue`) en telt dan wat er op `t` lag: niet wat al verwerkt maar pas na `t` aankwam (`stored_at > t`),
      wel wat al verwerkt maar pas na `t` uit deze stad vertrok (`moving`, `from_x/from_y` = de stad, `depart_at > t`; die wordt
      dan gestolen). Kost 1 query per aanval/verkenning.
    - `resolveMarch`: een leger dat bij een stad aankomt (`status = 'out'`, `target_kind = 'town'`) laat eerst een eerder aangekomen
      leger naar dezelfde stad voorgaan (zoals bij het tegemoet gaan). Een speler die peilt, verwerkt enkel zijn eigen legers; zo kon
      een latere aanval vóór een eerdere vallen en de relikwie (of de buit) meenemen. Een leger dat al verwerkt wordt of in een live
      slag zit, houdt niets tegen. Niet aangepast: een leger dat thuiskomt (`back`) kan nog na een latere aanval verwerkt worden.
    - Tests in `tests/hill.test.js` (relikwie komt net na de slag aan / vertrekt net na de slag / twee aanvallen, de tweede peilt eerst).
128. **Versterking in je stad in het tabblad Mijn leger, terugsturen van daaruit** (gevraagd 15/12 met een screenshot: "In het 'leger'
    overzicht moet je ook zien welke troepen er zijn als versterking en ze kunnen terug sturen vanaf die menu").
    - `guestArmies(app)` in `ui.js`: per speler de versterking die in je stad staat (`supportHere`, knop `sendBack`) en versterking die
      onderweg is naar je stad (marsen `support` van anderen met `to.id` = je stad; enkel tonen, tik = waar op de wereldkaart).
    - Strook Mijn leger (`armyBarHtml`): na je eigen legers een kaartje **Versterking** (x in je stad, y op komst) en een kaartje per
      speler (`.bcard.away.tone-guest`, labels 'In je stad' / 'Op komst'; `.still` = geen tik naar de kaart). Ook als je zelf nog geen
      soldaten hebt.
    - **Terugsturen** (tabblad en stadsoverzicht) opent het venster van punt 121 met `{ kind: 'host', id }` ('Versterking terugsturen',
      alles staat al aangevinkt, 'Bij <speler> over …'). De server kon dit al (`/recall` met `units` mag ook de gastheer); `/state` geeft
      in `supportHere` nu ook de stad van de versterking (`from`, `x`, `y`, zelfde query met een LEFT JOIN).
    - Ook opgelost: het getal op het tabblad Leger werd afgeknipt ('33' i.p.v. 335; `.bdg` kromp mee in de flexbox, nu `flex: none`).
    - Geen nieuwsartikel (klein, zoals punt 121). Tests: `versterking in je stad…` in `tests/game.test.js`, gastheer stuurt een deel terug
      in `tests/marches.test.js`. Nagekeken in Chromium op 1440×900, 390×844 en 915×412 (tabblad, venster, deel terugsturen).

129. **Muren tellen echt, ook zonder rammen; muren verliezen levens en niveaus** (gevraagd 15/12: "zorg er voor dat muren de nodige
    impact hebben op het spel … Kunnen troepen momenteel ook muren kapot maken met zwaarden etc? … moet dat heel traag gebeuren …
    bij automatische veldslag ook … 100 ridders zonder ram of katapult … zal het verdedigingseffect versterken, en aanvalssterkte
    verminderen … zowel bij automatische als bij manuele aanvallen moeten de muren wat 'levens' verliezen van de verliezende partij
    en uiteindelijk ook levels verliezen … of zelfs muren verliezen").
    - Gevonden: live deed voetvolk 0,3× zijn schade op een muur (4 zwaardvechters = 1 ram, ruiters braken een poort in ±20 s) en
      `tryMove`/`shove` kozen de tegel vóór het afronden, zodat soldaten zonder bres door de muur glipten (2418 metingen in één proef);
      automatisch telde een muur zonder rammen bijna niet (6 rammen = 1 niveau, gewone soldaten niets) en enkel live bleef er
      schade over (en dan enkel aan de muur van de slag, niet aan het gebouw).
    - **Automatisch** (`resolveBattle`, `COMBAT` in `rules.js`): `wallLeft` = muur − rammen (`wallBreakers`, 1 per niveau) − het hakken
      van het voetvolk (`footBreakers`, hooguit `footRams` 0,5); verdediging + `wallFlat` 40 × niveau en × (1 + `wallBonus` 0,12 × niveau);
      aanval × `wallPenalty` (per soort `wallAtk`, belegeringstuig niet, hooguit `wallMaxPen`). Resultaat `wallEff`, `wallPen`,
      `wallHit` (% levens), `breaches`, `monumentDamage` (6 rammen en geen muur meer).
      Gemeten (kleinste aantal dat wint tegen 10 speer + 10 boog, 2 torens; muur 0 / 1 / 3 / 5): zwaardvechters 32 / 36 / 53 / 79 (was
      32 / 38 / 49 / 57), ridders 16 / 18 / 28 / 46 (was 17 / 17 / 23 / 26), boogschutters 42 / 50 / 69 / 92; met 2 rammen zwaard
      30 / 30 / 33 / 51; met 4 rammen zo goed als zonder muur. 100 ridders tegen 20 speer + 20 boog achter muur 5: winnen nog (45 over).
    - **Live** (`fieldbattle.js`): `FB.wallMelee` (voetvolk 0,06, ruiters 0,03, schutters 0,02) en `crowdCap` (hooguit `FB.wallCrowd` = 2
      levens per seconde per muurstuk voor alles behalve belegeringstuig; in een replay × `FATE.crowd` × de bijsturing `f.m`, anders
      raakt de winnaar niet binnen). Afronden vóór de tegelkeuze (`R3` in `tryMove`/`shove`): niemand glipt nog door een muur. Een
      beschadigde muur heeft minder levens (`townMap`: × (1 − `WALL_HP.live` × (1 − staat))). Gemeten (zwaardvechters/ridders die winnen
      tegen 10 + 10): zwaard 17 / 29 / 41 / 41 (was 17 / 20 / 20 / 20), ridders 11 / 17 / 23 / 29 (was 11 / 11 / 11 / 11). 100 ridders tegen
      20 + 20 achter muur 5: bres na ±4 min, winnen met 72 over; met 3 rammen een bres na ±30 s. `FB.v` 5, `CAL.v` 2.
    - **Staat van de muur** (`sim.js`): `s.wallHp` (ontbreekt = 100), `wallCond`, `wallLevelNow` (niveau − 1 + staat; `effectiveWall`
      gebruikt dat), `damageWall(s, pct)` (zakt niveaus, past een lopende verbetering aan, verwijdert `wallHp` op 100 of niveau 0),
      `breachTiles(s, dir, n)` (aaneengesloten muurstukken aan de kant van de aanvaller, dichtst bij het stadscentrum, geen poorten),
      `wreckWalls(s, tegels)` (een poort altijd in zijn geheel), herstel in `accrue` (`WALL_HP.regen` %/speluur) of `/wall/repair`
      (`doRepairWall`, `wallRepairCost`); `finishBuild` van de muur wist `wallHp`. Server: `attackTown` past bij een gewonnen aanval
      `damageWall` + `wreckWalls(b.wallsDown || breachTiles(...))` toe (ook in de replay-`res`); `fieldResult` rekent een live slag om
      (`battleOutcome` geeft `wallsDown`, `wallWorth`, `walled`). Rapport: `wallHit`, `wallDamage` (niveaus), `wallLost` (muurstukken),
      `wallPen` → `wallReportHtml` in `ui.js` (met tip voor de verdediger). Muurpaneel: kaart 'Staat van de muur' (`wallStateHtml`, balk,
      herstelknop `repairWall`, aftelling), rij 'Aanval zonder rammen', uitleg; de hulp bij de belegering vermeldt het ook.
    - Tests: `tests/wallimpact.test.js` (crowdCap, niet door muren glippen, live moeilijker zonder ram, staat/herstel/verbeteren,
      bressen, server end-to-end met rapport en `/wall/repair`), en aangepaste muurtests in `game.test.js`, `autobattle.test.js`,
      `hill.test.js`. Nagekeken in Chromium op 1440×900, 390×844 en 915×412 (muurpaneel, rapport). Nieuwsartikel nr. 55.

130. **Speeltijd liep door terwijl niemand speelde; controle op bots** (gevraagd 15/12: "Waar in database vind ik speeltijd?" en
    daarna "zoek uit en los het op. Ik heb een vermoeden dat hij mogelijk ook vals speelt met een bot").
    - Gevonden: één speler had 33 u speeltijd op 33,5 u, ook 's nachts (geen chat tussen 22 u en 5 u). Elk aangemeld verzoek telde
      (de tijd sinds `last_seen`, als die ≤ 3 min was), niet enkel de peiling van het spel. Na de nieuwe controle (`odd_*`) bleek dat
      account elke 2 min precies op seconde :02 `GET /state` te vragen **zonder user-agent, zonder `sec-fetch-mode` en zonder `?v=1`**
      (de browser stuurt die altijd): een ingepland script met een bewaarde sessie, geen browser (de Android-app, de cron-worker en
      `sw.js` doen zulke verzoeken niet). Gezien op 15/12: enkel lezen (geen acties); het account lijkt zo wel altijd online
      (`isOnline`: aanvallen op die stad wachten op een keuze, `maybeOfferBattle`). Beslissing over gevolgen: bij de gebruiker.
    - Daarnaast echte lekken in de telling: de chat (`loadChat` elke 8 s) peilde ook in een verborgen tabblad (Chrome: 1×/min), en
      een automatische herlaadbeurt (nieuwe versie) zette `activeAt` op nu (een onbeheerd spel was na elke publicatie 5 min 'bezig').
    - **Oplossing** (migratie `0026`): `markSeen()` in `stats.js` (één UPDATE, meestal geen): speeltijd enkel bij `/state` met `act=1`
      (`statePath()`: zichtbaar en in de laatste 5 min iets gedaan; `idle=1` bestaat niet meer), uit een gewone browser, met een eigen
      ankerpunt `players.play_at` (andere verzoeken houden je online maar tellen niet); `PLAY_GAP` 2 min. De chat peilt niet meer als het
      tabblad verborgen is. `activeAt` blijft bewaard over een automatische herlaadbeurt (`sessionStorage` `rvs-active-at`).
    - **Controle op bots**: `oddClient()` = geen `sec-fetch-mode` (script), `wd=1` (`navigator.webdriver`: Selenium, Puppeteer,
      Playwright), een script-user-agent (HeadlessChrome, python, curl, ...) of geen user-agent. Dan `players.odd_at`, `odd_n` (aantal
      minuten), `odd_ua` en `odd_log` (migratie `0027`: laatste 40 verzoeken, een GET hooguit 1×/min, acties altijd); zo'n verzoek
      telt geen speeltijd. `/admin/status` en `/admin.html` tonen per speler de speeltijd en
      een waarschuwing 'LET OP: … verzoeken niet uit een gewone browser'. Een autoclicker in een gewone browser valt hier niet onder.
    - De speeltijd tot 15/12 (vanaf `world.play_from` 14/12 11:42) bleef staan, ook de opgeblazen uren (op 17/12 voor dat ene account
      rechtgezet, zie punt 138). Test: `tests/stats.test.js`.

131. **Menscontrole tegen het script: enkel browsers, 'Speel je nog?' om de 30 minuten** (gevraagd 15/12: "Hij lijkt scores bij te
    houden om te weten wie aangevallen heeft en wie niet, wellicht om te weten wie leger heeft … Ik denk misschien om een sessie
    automatisch te laten refreshen door human input na 30 minuten. Zoals 'sessie vervallen. Speel je nog?' … Het mag niet te omzeilen
    zijn. Misschien verzoeken die niet uit browser komen weigeren … Kies maar de beste en implementeer. Zet geen update online." →
    **geen nieuwsartikel** voor deze wijziging).
    - Gekozen: beide lagen samen. (1) Verzoeken die niet uit een gewone browser komen, worden geweigerd (403): het script van 15/12
      (geen user-agent, geen `sec-fetch-mode`) stopt daarmee meteen. Dat alleen is na te bootsen (headers toevoegen). (2) Elke sessie
      moet om de 30 minuten bevestigen; elke bevestiging geeft een nieuwe sessiesleutel (een gekopieerde sleutel sterft), en met
      **Cloudflare Turnstile** kan enkel een echte browser die bevestiging geven. Wie bezig is, merkt niets (stil verlengen); wie een
      half uur niets deed, krijgt 'Speel je nog?'. Zonder Turnstile-sleutels volstaat een klik: een script dat zich als browser
      voordoet en `/human` aanroept, kan dan nog binnen. Daarom hoort Turnstile erbij (sleutels in het Pages-project, zie CLAUDE.md).
    - Onze Cloudflare-toegang in de cloudsessie mag geen Turnstile-widget maken en geen Pages-geheimen zetten: dat doet de gebruiker.
    - Wat niet kan: een bot ín een echte, open browser van de speler (bv. een uitbreiding) die Turnstile laat slagen en zelf `/human`
      roept. Synthetische klikken tellen niet (`isTrusted`), maar volledig uitsluiten kan geen enkele website.
    - Getest: `tests/human.test.js` (script geweigerd + logboek zonder online te tellen, 428 na 30 min, nieuwe sleutel en de oude
      vervalt, Turnstile met nagebootste siteverify, beheer en http) en in Chromium op 1440×900, 390×844 en 915×412 (venster, klik
      door een script telt niet, echte klik wel; Turnstile met de testsleutels; stil verlengen).

132. **'De server is even overbelast': live slagen te zwaar voor het gratis plan** (gevraagd 16/12: "Server is overbelast
    melding. Check oorzaak" en daarna "Ok implementeer fix van live veldslag").
    - Oorzaak: de melding komt uit `api.js` als Cloudflare een foutpagina stuurt i.p.v. JSON; bij ons: een verzoek over de
      CPU-limiet (±10 ms, fout 1102). Op 16/12 waren er 3 live belegeringen (bot-golven van ±40 man tegen 560-750 verdedigers).
      Nagespeeld met de echte steden (Node, deze container): `createBattle` koud 25-33 ms (warm 3,5-4,5), een peiling van
      6 tikken mediaan 2-4 ms (uitschieters 18-23 ms), een inhaalbeurt van 30 tikken mediaan 17 ms, tot 57 ms. Het grootste
      deel van de uitschieters is opwarmen (JIT): dezelfde slag een tweede keer kost 2-3x minder. Erger: een afgebroken peiling
      bewaart niets, dus de volgende had méér in te halen; en het slagveld werd ook opgebouwd in `processBattles` tijdens de
      verzoeken van **andere** spelers en in `/battle/mode` (POST, geen herhaling → melding, keuze verloren).
    - Uitgesloten: cron-worker draaide, geen achterstand in legers, `/state` en de stadsimulatie licht (<1-8 ms), geen
      storing bij Cloudflare, het script van 15/12 (§131) werd geweigerd en stopte 16/12 om 9:42.
    - **Oplossing**: `FB.maxTicksPerCall` 30 → 10 (inhalen in stukjes; met achterstand mediaan 5,9 ms i.p.v. 17, max 24 i.p.v. 57
      in een koud proces). Het slagveld wordt enkel opgebouwd in `/battle` (`tickBattle`, GET: de browser probeert het vanzelf
      opnieuw) of na `START_GRACE` (20 s) in de cron-worker; `/battle/mode` en een vooraf gekozen 'zelf besturen' zetten enkel
      `choose_until` = nu (`saveBattle` bewaart nu ook `choose_until`); `processBattles(db, world, now, me)`: een gewoon verzoek
      (cron draait) doet enkel de eigen slagen en bouwt geen live slagveld. Browser: een zelf bestuurde slag met verstreken
      keuzetijd opent vanzelf (`readyBattles`), de balk zegt 'Het slagveld wordt klaargemaakt…'. Tests: `tests/battlestart.test.js`
      (+ 3 tests die na de keuze meteen 'live' verwachtten, peilen nu eerst `/battle`). Nieuwsartikel nr. 56.
    - Daarna (gevraagd 16/12: "Doe hetzelfde voor oefenslag, overval en vriendschappelijke slag"): `startPractice`, `startRaid`
      en `answerFriendly` bouwen geen slagveld meer in hun POST. Ze maken/zetten de slag op status 'choose' met `choose_until` = nu
      (oefenslag: richting en volk van het oefendorp uit `created_at`; overval: `raid.init` = soldaten bij de keuze; vriendschappelijk:
      `state = { acc }` = wie aanvaardde, `notifyAccepted` werkt ook op 'choose'). `startBattle` → `buildPractice`/`buildRaid`/
      `buildFriendly` in de eerste peiling (`/battle`) of na `START_GRACE` in de cron. `publicBattle` toont bij 'choose' geen state.
      Browser: `PREP_KINDS` (battleview: 'Het slagveld wordt klaargemaakt…', ook als de klok van de browser iets achterloopt),
      `friendlyNews` opent een aanvaarde slag ook bij 'choose' (één keer, `readyBattles`). Getest met Playwright (pc en gsm, met
      nagebootste foutpagina's 1102): oefenslag, overval en vriendschappelijke slag (Anna's slag opende vanzelf ±4 s later).
    - De Cloudflare-toegang in deze sessie (api.cloudflare.com) had enkel D1-rechten: lezen via `/d1/database/<id>/query`
      (`rijken-db-eu`), geen statistieken (GraphQL), geen Pages. Foutcodes (1102) zie je enkel in het dashboard.
    - Workers Paid ($5/maand, 30 s CPU) besproken: uitgavenlimiet (Billing › Spend Management) dekt Workers (verzoeken, CPU),
      **niet D1**; voorstel 'noodrem' in de code (dagtellers, onderhoudsmodus boven de oude gratis daglimieten) nog niet gebouwd.
      Gevraagd of PayPal na de eerste maand opzeggen extra kosten uitsluit: nee, de schuld blijft (Cloudflare probeert 5 dagen,
      daarna onbetaald en account beperkt / terug naar gratis); beter: uitgavenlimiet, budgetmelding, eventueel de noodrem.

133. **Uitlegfilmpje in de Hulp** (gevraagd 16/12: "Het filmpje dat je gemaakt hebt van hoe het spel in elkaar zit, uitgelegd,
    zet dat op de hulp pagina"). Het enige filmpje is dat van punt 85 (`public/media/koning-van-de-heuvel.mp4`, 2:39, zonder geluid).
    - `helpHtml` (`ui.js`): het filmpje staat bovenaan het hoofdstuk 'Koning van de Heuvel en relikwieën' (`#help-heuvel`, zelfde
      `.upd-video` als in het nieuws, `preload="none"` + poster) met een knop bovenaan de hulp ('Filmpje: Koning van de Heuvel',
      `helpJump`). Onderschrift: gemaakt op 3/12, sommige regels zijn intussen veranderd, de tekst eronder klopt altijd.
    - Verouderd in het filmpje (t.o.v. 16/12): 'een uur later een nieuwe heuvelstad' (nu `perWeek` per week), 'iedereen ziet wie een
      relikwie heeft' (niet bij `hiddenRelics`), '2 uur vooraf' (seizoen 2: 4 uur), '±700 soldaten / dubbel zo veel als een volle
      stad' (nu `unitsPop(HILL.garrison)` = 400 bevolking), 'hooguit 4 relikwieën', 'vanaf vandaag 17 uur'. Opnieuw maken kan zoals
      in punt 85 (tijdelijke `_film.html`/`_film.js`, beeld per beeld met Playwright, `ffmpeg`).
    - `closeModal` (`main.js`) pauzeert elk filmpje in het venster (hulp en nieuws): het venster wordt enkel verborgen.
    - Geen nieuwsartikel. Nagekeken met Playwright op pc, gsm en liggend (afspelen, sluiten = gepauzeerd).

134. **Verlichting van gebouwen 's avonds niet meer overdreven** (gemeld 16/12 met twee schermafbeeldingen om 20:49, kathedraal en
    Adelshof: "Verlichting van gebouwen is overdreven. Check alle gebouwen met hun verlichting in avond").
    - Oorzaak: sinds `VERSION` 18 heeft elk gebouw ook ramen aan de achterkant (`finishFacades`, achtergevels van wonderen, …). Elk raam
      was een lichtpunt en kreeg 's nachts een gloed van 9 px ('lighter', telt op), ook als het raam achter het gebouw zat: midden op
      een muur of op het dak (stadscentrum 1-2) verschenen gele vlekken, en waar veel ramen boven elkaar lagen (Adelshof, kathedraal)
      werd het één witte vlek.
    - `render3d.js`: `Scene.win` bewaart de vorm van het raam (`[x, y, z, as, hw, hh]`, ook na `rotateScene`); `render` geeft per raam
      `[x, y, ux, vh, zicht]`: een kijkstraal naar het midden en 4 punten van het raam mag niets anders raken (marge 0,05). De
      Perzische achterramen (`back` in `persiaWonder`) gaan nu via `s.win` (werden niet mee geschaald). `VERSION` 20.
    - `sprite3d.js` laat ramen met zicht < 0,2 weg. `FX.drawWindowLights` (fx.js): per raam dat je helemaal ziet warm licht achter de
      4 ruitjes (kozijn en kruis blijven donker, 3 tinten, één pad per tint) en een kleine gloed (straal 5-14 px, ±0,3); ±20% van de
      ramen brandt niet (vast per gebouw en raam, kleine gebouwen altijd). De gloed telt nog altijd hooguit `NIGHT_WIN` ramen per tegel.
      Extra gloed van het stadscentrum (0,45 → 0,18) en het vuur van de smidse (straal 26 → 18, nu op het anker van het model) zachter.
    - Nagekeken: modelblad met alle gebouwen en niveaus 's nachts (ook Perzen en een kwartslag gedraaid), in het spel op gsm (Pixel 7,
      ook ingezoomd op Adelshof en kathedraal) en pc, nacht en avond (19:45, half donker). Test `tests/nightlights.test.js`.
      Eerst geen nieuwsartikel; daarna samen met punt 135 in nieuwsartikel nr. 57.

135. **Lampen gaan aan en uit** (gevraagd 16/12: "Laat sommige verlichting soms aan en uit gaan alsof er mensen wakker worden of
    gaan slapen"). `FX.windowLit(seed, i, sec, uur, vast)` (fx.js): elk raam (gebouw-id + volgnummer) heeft een eigen periode
    (150-600 s, `ihash`) en beslist bij elke nieuwe periode of het brandt, met de kans `litShare(uur)` op het begin van die periode
    (19-22 u 85%, middernacht 55%, 4 u 30%, wakker worden tot 6.30 u 85%; knop 'nacht' = vast 23 u). Wisselt het, dan gaat het in
    `WIN_FADE` (1,4 s) aan (met wat geflakker, een lamp die aangestoken wordt) of uit. Enkel de klok (`Date.now`): na herladen en op elk
    toestel hetzelfde. Gemeten: ±4 wissels per raam per uur om 23 u, ±2,5 's avonds; in een volle stad op de gsm zie je zo om de paar
    seconden ergens een lamp wisselen. Ramen die net wisselen, krijgen elk hun eigen `fill`, de rest blijft één pad per tint.
    Kleine gebouwen branden niet meer altijd (ook een huisje kan 's nachts helemaal donker zijn). Nagekeken op de gsm om 21:00, 23:30 en
    03:30 en live (twee beelden 45 s na elkaar: een raam ging uit). Tests in `tests/nightlights.test.js`. Nieuwsartikel nr. 57 (samen met punt 134).

136. **Edelman goedkoper** (gevraagd 17/12, na een analyse van de echte wereld op de vraag "zijn priesters sterk genoeg; waarom is nog
    niemand vazal gemaakt: te moeilijk of niet de moeite?"). Edelman 5000/4000/3000/7000 (19.000) → **4000/3000/2000/5000 (14.000)**,
    −26%; opleiding (4 u) en de rest blijven. Hij telt nu 140 punten mee in je stad (was 190, `unitValue / 100`). Bots rekenen met
    `UNITS.noble.cost`. Nieuwsartikel nr. 58.
    - Analyse (D1 van de echte wereld, enkel gelezen, 17/12): bots werden 3× vazal via Zeel (Lindenhof 2×, Ravenstein) en 1× via beheer,
      een echte speler nooit. Pogingen op spelers: WongSneeWong → Zeel (100 → 20, niemand werkte af binnen de onrust), Andy → Jasonvdw
      (100 → 50, daarna sneuvelde de edelman in een gewonnen aanval), Andy → Lisa 2× verloren. Oorzaak: in de automatische slag sneuvelen
      edelmannen mee met de verliezen (1 overleeft vanaf 1,6× sterker, 2 vanaf 2,5×, 3 vanaf 3,3×); van 95 aanvallen speler tegen speler
      werden er 22 gewonnen, maar 6 met ≥ 3,3×. Samen 12 edelmannen gesneuveld (7 in een gewonnen aanval). Schatting van een bot-vazal:
      68.000–91.000 in 3 dagen. Priesters: 1-5 per leger van 150-400 → mediaan +1,6% in de automatische slag (max. 8%); 61 van 760 slagen
      (8%) waren live. Daarna gebouwd: punt 137.

137. **Edelmannen achter de linies, sterkere priesters** (gevraagd 17/12, na punt 136: "Edelmannen blijven achteraan. Pas als de slag
    gewonnen is, komt de edelman de trouw verlagen. Wordt de slag verloren, dan gaat de edelman wel dood. Maak priesters sterker in
    automatische veldslag").
    - Edelmannen: `withoutNobles`/`noblesAfter` (rules.js). `resolveBattle` rekent kracht, geloof, muur en samenstelling met het leger
      zonder edelmannen en zet daarna `attLeft.noble` = alle (gewonnen) of 0 (verloren); dus ook open veldslag, kamp en heuvelstad.
      `createBattle` zet de edelmannen van de aanvaller niet op het slagveld (ook niet in een replay of vriendschappelijke slag);
      `fieldResult` (game.js) en `finishFriendly` zetten ze terug met `noblesAfter`. Enkel edelmannen sturen = altijd verloren (A = 0;
      live: niemand op het slagveld); het venster Vertrekken waarschuwt daarvoor. Een edelman thuis verdedigde toen gewoon mee (sinds 25/12 niet meer, punt 181).
      Gevolg op de echte cijfers (punt 136): elke gewonnen aanval verlaagt nu de trouw (was 12 van de 20); in één keer vazal met
      3 edelmannen bij elke overwinning op een trouwe stad (was 6 van de 20, vanaf 3,3×). Bots met edelmannen (sterke bots) profiteren mee.
    - Priesters: `PRIEST.per` 15 → 30, `auto` 0,1 → 0,15; `faith` telt edelmannen niet als soldaat. Met de priesters die spelers nu
      meenemen: mediaan ±+5% in plaats van +1,6%. Live slag ongewijzigd.
    - `CAL.v` 2 → 3 (replays van vóór de wijziging met edelmannen hebben minder figuren aan de kant van de aanvaller).
    - Teksten: `UNITS.noble.desc`, Adelshof, stadspaneel, Vertrekken ('als je leger wint (verlies je, dan sneuvelt je edelman)'),
      wiki, hulp (Edelmannen en vazallen). Tests: `tests/nobles.test.js` (helpers, automatisch, live slagveld, echte routes met een
      verloren automatische slag en een nipt gewonnen verlaten live slag) en de priestertest in `tests/game.test.js`. Nieuwsartikel nr. 59.

138. **Speeltijd van het script-account rechtgezet** (gevraagd 17/12: "Zet Zeels speeltijd terug naar een eerlijke waarde. Geen online
    artikel" → **geen nieuwsartikel**; enkel een wijziging in de database, geen code).
    - Het account uit punt 130 (`players.id = 12`) stond op 35 u 34 min, waarvan ±33 u 14 min geteld vóór de oplossing (live
      15/12 21:26; `odd_n` = 369 minuten met het script, elke 2 min, tot 16/12 09:42, dus het script draaide al vanaf de oplossing).
      Na de oplossing telde het spel eerlijk ±2 u 20 min.
    - Schatting van de echte tijd vóór de oplossing uit eigen activiteit (chat, privéberichten, zelf bestuurde slagen; groepjes met
      < 10 min ertussen), geijkt op de eerlijk getelde tijd erna: 24 groepjes ervoor, 15 erna → 3¾–5¼ u (zelfde tempo als erna: ±1¾ u,
      maar het account was ervoor duidelijk actiever). Gekozen: 4 u 30 min. Dus 28 u 44 min (103 440 000 ms) afgetrokken van
      `stats.play` (relatieve UPDATE, de tijd erna bleef staan): 35 u 35 min → 6 u 51 min. Terugdraaien: dezelfde waarde optellen.
    - Andere spelers niet aangepast (ook bij hen telde vóór 15/12 een verborgen tabblad mee, zie punt 130).

139. **Eén edelman per aanval** (gemeld 17/12, na punt 137: "Je hebt een fout geïmplementeerd mbt vazal denk ik? Een edelman sturen
    doet steeds dezelfde percentage af van de trouw. Meerdere edelmannen in hetzelfde leger sturen heeft geen nut. Moet aparte aanval
    zijn om terug percentage te verlagen zoals dat altijd is geweest"). Sinds punt 84 telde elke edelman in hetzelfde leger
    (100 → 20 met 2, in één keer vazal met 3); sinds punt 137 overleven ze elke overwinning, dus was 3 edelmannen = altijd meteen vazal.
    - Nu: `LOYALTY.perAttack` = 1. `applyNobles` verlaagt de trouw één keer (op volle trouw −50, anders `nobleHit`), via
      `loyaltyAfterNobles` (rules.js, ook gebruikt door het venster Vertrekken). Het rapport krijgt `used` (= 1) naast `nobles`
      (hoeveel er meekwamen); bij een oud leger met meer edelmannen zegt het rapport dat de andere terugkeren.
    - `/march` weigert een aanval met meer dan één edelman (versterking mag er meer meenemen). Vertrekken: bij een aanval max. 1,
      knop 'één' in plaats van 'alle', waarschuwing bij meer. Bots sturen er één per aanval (`bots.js`; ze komen na 2 u terug).
    - Een trouwe stad onderwerpen = 3 gewonnen aanvallen (100 → 50 → 20 of 15 → 0); ze mogen samen aankomen (elk een eigen rapport).
      Op het moment van de wijziging was er één leger onderweg met 2 edelmannen (een bot): dat telt één keer.
    - Teksten: `UNITS.noble.desc`, Adelshof (paneel + hulp), stadspaneel, Vertrekken, rapport, hulp (Edelmannen en vazallen),
      verbetering van het Adelshof. Tests: `tests/game.test.js` (trouw per aanval, vazalcyclus met aparte aanvallen en geweigerde
      aanval met 2/3 edelmannen, verzendvenster) en `tests/nobles.test.js`. Nieuwsartikel nr. 60.
140. **Schutters hakken niet meer op de muur** (gevraagd 18/12 met een rapport: "Aanvaller dik verloren? Verdediger amper iets kwijt?").
    Rapport 2405 in de echte database: Litaros (Mount valley) tegen Yu Bi Foek (muur 5, 4 torens, 163 boogschutters), live slag
    (`marches.pref_mode` = manual), 328 van 331 verloren, 34 gedood. De slag zelf was al gewist (`battles` wordt opgeruimd).
    Nagespeeld (scratch, echte steden): automatisch had de aanvaller nipt gewonnen (A 20357 tegen D 18535: 2 rammen + 2 katapulten
    heffen de hele muur op); computer tegen computer verliest hij maar doodt hij ±300. "Alles naar het plein" of "alles op de poort"
    gaf bijna exact het rapport: rammen en katapulten liepen mee in het vuur (kapot na ±30 s), daarna hakte iedereen op de muur,
    **ook de schutters** (pijlen op steen, ×0,02), en wie op bevel hakt, verweert zich niet: de schutters op de muur schoten hen af.
    - Aangepast in `fieldbattle.js` (enkel zelf besturen; de computer zet nooit schutters op een muur): een bevel achter de muur
      laat schutters (`shooter`: `ranged` en geen geschut) op het dichtste punt staan en schieten (geen `regWall`, zoals al in
      `chase` en een stormloop); schutters in de staat `wall` (bevel op een poort) schieten eerst op vijanden binnen bereik.
    - Effect in de naspeling: verdediger verliest 32 i.p.v. 0 (plein) en 131 i.p.v. 13 (poort); de aanvaller verliest nog steeds
      alles. Een bestorming met de hand blijft veel zwaarder dan automatisch (rammen achteraan houden, eerst de bres). Niet aangepast.
    - Geen nieuwsartikel (gevraagd). Tests: `tests/siege.test.js` (2 nieuwe).
141. **Nieuwe heuvelstad 24 uur na de relikwie** (gevraagd 18/12: "Bij alle heuvelsteden: een nieuwe heuvelstad verschijnt 24u nadat
    de relikwie bij de eigenaar is geraakt."). Vervangt het schema van 2 (seizoen 2: 3) per week, voor elke wereld.
    - `world.hill_next = HILL_WAIT` (-1, `hill.js`): er was al een heuvelstad en de volgende wacht op haar relikwie. `spawnHill` en
      `endRound` zetten het; `afterRelic(db, world)` (aan het einde van `endRound` en in `hillTick` zolang het -1 is) kijkt naar de
      relikwie van de laatste ronde: reist ze naar haar eerste monument → `arrive_at` + `HILL.afterRelicMs` (24 u, meteen bekend);
      al opgeslagen → `stored_at` + 24 u; geen relikwie meer (verloren) → `ended_at` + 24 u; de koning kiest nog (`choose`) → wachten.
      0 blijft 'eerste heuvelstad nog niet gepland' (seizoen 2: wacht op het eerste monument).
    - Browser: `hillNext(world, now)` geeft `{ next, monument, relic }` (in `/state` en `/map`); `relic` = balk "Nieuwe heuvelstad:
      24 u na aankomst van de relikwie". Met verborgen relikwieën verschijnt de aftelling pas als de relikwie aangekomen is
      (aankomst + 24 u verraadt anders hoe ver ze reist, dus naar welk monument; keuze van Claude).
    - Weg: `nextHillAt`, `afterRoundAt`, `pickMoment`, `dayWindows`, `HILL.perWeek/weekStart/hours/spreadMs/lateMs`, `perWeek` in
      `seasonRules`. Hulp, kaartje op de wereldkaart, paneel van de heuvelstad en het beheer aangepast.
    - Migratie `0030`: `hill_next = -1` in een wereld die al een heuvelstad had. In de echte wereld: relikwie van ronde 6 (De
      Sterrenburcht) kwam 18/12 10.06 u aan bij de Orde van de Valk → ronde 7 op za 19/12 10.06 u (was zo 20/12 20.52 u).
    - Nieuwsartikel nr. 61. Tests in `tests/hill.test.js` (meteen bekend, koning kiest, verloren, verborgen, migratie).
142. **Eigen uitzicht per volk, pas vanaf het volgende seizoen** (18/12: pull request #1 van medespeler DhollanderJonas,
    "Eigen uitzicht per volk: gebouwen, muren, grond, bomen en akkers"; de gebruiker: "Deze change moet pas actief komen bij
    volgend seizoen."). De 18 commits van de PR staan ongewijzigd op main (auteur behouden); daarbovenop een schakelaar:
    - `seasonRules(world).civLook` = `v >= 3`; `SEASON_V` = 3, dus elke nieuwe wereld via /admin.html heeft het. De lopende
      wereld (v 1 of 2) niet. Seizoen 3 houdt verder de regels van seizoen 2. Het beheer toont het bij "Regels".
    - Browser: `main.js` → `S3.setCivLook(rulesOf(app).civLook)`. `S3.lookCiv(civ)` geeft het volk enkel als het aan staat
      (anders null = gewoon uitzicht): muren/poorten (`getWall`/`getGate`), grond, bomen (`refreshTrees`, sleutel met volk),
      straatversiering (`CIV_DRESS`, `dressKey`). Gebouwen: `S3.get` geeft `own` mee (sleutel `|own`) → `build(..., own)` in de werker.
    - Uit = dezelfde 3D-scènes als vroeger (vergeleken voor alle gebouwen × volken × niveaus), op één bugfix van de PR na:
      water in de vijvers van wereldwonderen ligt boven de stenen rand. Sprite-`VERSION` 21: alles wordt één keer opnieuw gerenderd.
    - Tests: `tests/civlook.test.js`; `tests/hill.test.js` verwacht nu v 3.
143. **Onderzoek in live én automatische slag, en het voordeel van beide in de Academie** (gevraagd 19/12 met een screenshot
    van Flankrit: "Hebben zaken als dit invloed op automatische veldslagen? Of is het nutteloos?" en daarna: "Ga voor alle upgrades
    na of er zowel een upgrade is voor manuele aanval als automatisch. Vermeld ook telkens hun voordeel voor beide types van gevecht.").
    - Nagekeken: elk onderzoek deed al iets in de live slag. Automatisch telden de aanvalsonderzoeken (strijdkreet, vuurpijlen,
      taxusboog, pijlenregen, lansen, flankrit) enkel voor de aanvaller, schildmuur en krijgsdrill enkel voor de verdediger,
      en hoefijzers niets (enkel sneller op de wereldkaart). Vuurpijlen/brandende projectielen maakten torens zwakker, ook
      zonder schutters of geschut.
    - Nu (`battle.js`): `techAtk`/`techVs` geven aanvaller en verdediger dezelfde bonus. Als aanvaller weegt een bonus 'tegen
      een soort' (schildmuur, drill) mee naar de samenstelling van de verdediger; voetvolk met schildmuur heeft in de aanval ook
      minder last van torens (naar zijn aandeel). Hoefijzers: ruiterij +5%. Torens zwakker (`burn`): vuurpijlen enkel met
      schutters, brandende projectielen enkel met geschut. Belegeringstuig, priesters en edelmannen krijgen geen onderzoek.
      Kokende pek, torenkruisbogen en ijzerbeslag bleven zoals ze waren (enkel als verdediger, in beide soorten slag).
    - Academie (`ui.js`, `techFx`): per onderzoek "Live slag", "Automatisch" en bij hoefijzers "Wereldkaart"; handel enkel `desc`.
    - Tests: `tests/game.test.js` (elk onderzoek heeft beide teksten en de percentages kloppen; aanvaller en verdediger).
144. **Figuren in 8 richtingen** (gevraagd 19/12: "Is het veel werk om alle characters mooi te laten stappen? Nu bewegen de benen en
    het mannetje diagonaal, maar ik wil dat het mannetje mee wandelt welke direction er ook gegaan wordt. Nu kent deze maar 2
    richtingen. Indien niet, go"). Vroeger één 3D-beeld (naar rechtsonder) en gespiegeld naar linksonder.
    - Renderer: `yawScene(scene, hoek)` met een draaiing per vorm (`p.yaw`), de straal draait in `hitPrim` naar de eigen ruimte van
      de vorm; materialen rekenen in die ruimte (`shade`, `p.lbb`). Werkt voor elke vorm (ook `hcyl`, geschaalde `rcone`, `zmin`).
      Niet-gedraaide beelden zijn byte voor byte gelijk aan vroeger (nagekeken voor figuren en gebouwen), dus geen nieuwe `VERSION`.
    - Elke figuur (mensen, elite, ruiters, kameel, strijdwagen, olifant, ram, katapult, bombarde, schaap, zwijn) neemt `o.face`;
      volledige 8 eigen beelden (geen spiegeling): het zonlicht klopt en het schild blijft links. Kost: per richting 8 loopbeelden
      extra (±20-50 ms per beeld in een werker), enkel voor wat echt in beeld komt, daarna in Cache Storage.
    - Richting: live slag = uitgevlakte verplaatsing (`vels`), anders doelwit, muur of front van het regiment; slag in je gebied =
      `(ux, uy)`; groepen in het veld = het stuk dat ze lopen; dorpelingen, schapen, zwijnen, barbaren op weg, verzamelaars, bouwer
      (kijkt naar de steiger) en barbaren in hun kamp (kijken naar het midden). Wereldkaart: de stoet blijft gespiegeld, de figuren
      krijgen de gespiegelde richting (`mirrorOct`). Uitval naar voren bij een slag in de richting (`faceVec`).
    - Keuze van Claude: 8 echte richtingen i.p.v. 5 + spiegelen (mooier licht); ook stilstaand en bij aanvallen in hun richting.
    - Nieuwsartikel nr. 64. Tests: `tests/facing.test.js` (hoek 0 = oud beeld, kwartslag = zelfde silhouet als `rotateScene`,
      alle figuren in 8 richtingen, `octant`). Nagekeken in de oefenslag (pc en gsm rechtop) en in de stad.
145. **Cijfers van troepen met woorden erbij** (gevraagd 19/12 met een screenshot van "♥ 80 ⚔ 30 🛡 48/58/30 🐴 8 🛒 40":
    "Niemand kan hieruit begrijpen wat het betekent"). De uitleg zat enkel in een tooltip, en die zie je niet op een gsm.
    - `unitStatsHtml(u)` in `ui.js` (trainkaart van kazerne, stal, werkplaats, kasteel): rooster van 2 kolommen met
      "Leven / Aanval / Snelheid / Draagt (/ Bevolking)" + getal, daaronder "Verdediging tegen:" met
      "voetvolk 48 · ruiters 58 · schutters 30". Tooltips op pc leggen elk cijfer nog iets verder uit.
    - Nagekeken op pc, gsm rechtop en liggend (het paneel is overal ±250 px breed: alles past zonder rommelig af te breken).
146. **Bevolking van elk clanlid in het Team-venster** (gevraagd 21/12: "toon onder de troepen ook wat hun capaciteit van volk
    is en hoeveel ze hebben, bv. 400/400 als alles vol zit, of 10/400 als ze net een oorlog verloren").
    - `/team` geeft per lid `pop: { used, cap, away }`: `used` = `homePop` (dorpelingen, soldaten, opleiding, groepen in het veld)
      + troepen buiten de stad (legers onderweg, versterking bij een ander, troepen op de heuvel), net als de balk bovenaan in
      zijn eigen stad; `cap` = `popCap`. Troepen buiten de stad van de hele clan in één query (`awayPops` in `game.js`, UNION ALL).
    - Lidkaart (`memberPopHtml` in `ui.js`): "Bevolking 101/130 · 10 buiten de stad" met een balkje (vol = groen, onder 25% = rood).
    - Test in `tests/clan.test.js`; nagekeken op pc, gsm rechtop en liggend.

147. **Seizoen afsluiten zonder winnaar** (gevraagd 21/12: "Sluit het seizoen af, geen winnaars"). Het seizoen van december 2026
    eindigde zo (geen clan had 4 relikwieën: de stand was 3, 2 en 2).
    - `endSeason(db, world, t)` in `hill.js`: `world.ended_at = t`, `winner_team`/`winner_name` blijven leeg (NULL); de heraut meldt
      het (wereldchat + `hill_log` soort `end`). Verder alles zoals bij een winnaar: het spel stopt (geen acties, geen bots/legers/cron),
      iedereen ziet het eindscherm met het seizoensoverzicht. Beheer: knop 'Seizoen afsluiten' (`POST /admin/end`).
    - Browser: `w.ended.name` leeg = geen winnaar → eindscherm 'Seizoen afgesloten' (icoon `scroll`), balk bovenaan, kaartje op de
      wereldkaart en de ranglijst van de heuvel zonder naam. `/api`-acties geven "Het seizoen is afgesloten (zonder winnaar) …".
    - Het lopende seizoen zelf werd afgesloten met migratie `0031_season_end.sql` (zelfde als `endSeason`, enkel als het nog liep).
      Geen nieuwsartikel (het eindscherm verschijnt bij iedereen vanzelf). Test in `tests/stats.test.js`; nagekeken op pc en gsm.
    - Let op: als het spel gedaan is, stopt de cron-worker vóór de meldingen, dus de heraut gaat (net als bij een winnaar) niet
      als melding naar de gsm.

148. **Seizoen 4** (gevraagd 22/12: "4v4, 2 clans, at random toegewezen, niet wisselen of verraad; cirkelachtig, elk team in dezelfde helft;
    wachttorens als optie in admin; elite nakijken, volkeren in evenwicht met historische rivalen; relikwie 24 u aan een stuk = vast punt,
    eerste tot 4; een eigen dier per volk dat je doodt en slacht; dorpelingen altijd gunstiger dan de markt"). Techniek: zie CLAUDE.md.
    - Wachttorens: het vinkje van toen was een misverstand (zie punt 156). Clans, cirkel en punten gelden enkel voor een wereld die na deze update via `/admin.html` start. Elite, rivalen, dieren en markt
      gelden overal.
    - Keuzes van Claude: vol = 8 spelers, daarna weigeren; geen bots bij vaste clans; de heuvelstad ligt om beurten in de helft van elke
      clan; een relikwie vraagt nog altijd een monument (ontvangen én stelen); zelf verplaatsen kan niet meer (dat zou de klok omzeilen); een aanval
      die vóór het 24e uur aankomt, gaat voor op het punt.
    - Elite: gemeten met gelijke waarde aan grondstoffen, automatisch en live; volk tegen volk gemiddeld binnen ±5%, uitschieters ≤ 12%.
      Rivalen (6%): Grieken > Perzen > Babylon > Egypte > Turken > China > Yamato > Vikingen > Grieken (`RIVALS`).
    - Dieren: nijlpaard, steenbok, sikahert, oeros, Perzische luipaard, tijger, bruine beer, eland. Zelfde kracht voor iedereen. Buit 250 voedsel
      (was 200), pas na het slachten.
    - Markt: vroeger 100 voedsel → 88 goud terwijl een visser 24 voedsel haalt tegen 11 goud in de mijn. Nu in arbeid gerekend; de tabel in
      het marktpaneel toont wat je voor 100 krijgt.
    - Valkuil: `buildBarHtml` gebruikte `app` zonder het te krijgen; alle tests slaagden maar het spel startte niet. Bekijk een wijziging aan de UI
      altijd in de echte browser (en `eslint` met `no-undef` over `public` en `functions` vindt zoiets in 2 s).
    - Nieuwsartikel nr. 65. Nagekeken op pc, gsm rechtop en liggend, met een lokale wereld van 8 spelers.
149. **Trouw onder 100 = leger traint op 70%** (gevraagd 22/12: "zo lang de trouw van een stad onder 100 staat, zal het aanmaken van leger
    vertraagd worden tot 70% van de normale snelheid; dit geeft edelmannen weer een extra boost"). `LOYALTY.trainSpeed`; techniek: zie CLAUDE.md.
    - Keuzes van Claude: alles behalve dorpelingen (ook priesters, edelmannen en belegeringstuig); ook wat al in de wachtrij staat, met behoud
      van wat al getraind was; geldt ook voor een vazal (trouw 0) en voor computerspelers.
    - Nieuwsartikel nr. 66, tests in `tests/loyaltytrain.test.js`.
150. **Alle graphics vernieuwd** (gevraagd 22/12: "ga de graphics na van het hele spel, en verbeter de graphics op alle vlakken. Zowel voor
    characters, als map, als stad, als gebouwen, als manier van vechten. Zorg dat het er HEEL mooi uit ziet. Ook qua bewegingen, de troepen in je
    eigen stad lijken nu wat te zweven bewegen, alsook lopen in mijn eigen stad door gebouwen heen etc. Zorg dat het majestic is.").
    - Bewegen: de fase van de benen volgt uit de afgelegde weg (`gaits.js`, `motion.js`), routes rond gebouwen (`WalkGrid`). Enkel beeld: de
      regels en aankomsttijden veranderden niet.
    - Stad: 3D-bomen met blad, nieuw riet/leien/pannen/metselwerk, akkers, water (`water.js`), nevel in plaats van zwarte mist (`mist.js`).
    - Slag: `battlefx.js`, vallen en blijven liggen, galop, lichte nevel aan de rand van het slagveld.
    - Wereldkaart: eiland in een bewegende zee, streekkleuren per volk, 3D-miniatuursteden (`worldtown.js`), stoeten, perkamenten naambordjes.
    - Gemeten (nagebootste gsm, CPU 4x trager): tekentijd van de stad gelijk aan voordien; de wereldkaart bakken ±10% langer; alle beelden de
      eerste keer 37 s in plaats van 33 s (op de achtergrond, daarna uit de cache). `VERSION` 24.
    - Valkuil: proefprofielen van de browser bewaren oude beelden onder hetzelfde `VERSION`: gebruik een vers profiel na elke wijziging aan modellen.
    - Nieuwsartikel nr. 67, tests in `tests/motion.test.js`.
151. **Vikingdorp opnieuw gebouwd** (gevraagd 22/12: "Het dorp van de vikingen ziet er qua gebouwen eentonig uit en niet echt visueel
    aantrekkelijk. Doe hier iets aan. Geef voorbeeld van foto van de andere steden van andere volkeren.").
    - `public/js/vikings3d.js`: alle gebouwen behalve steengroeve en goudmijn, plus akker, muur en poort. Elk soort heeft een eigen silhouet en
      kleur (zie CLAUDE.md, 'Eigen uitzicht per volk'). Staat **altijd** aan, ook in een seizoen zonder `civLook`.
    - Bewust geen draaikolk op de schilden: dat leek op een hakenkruis. Enkel taartpunten (`pie`) en een knop.
    - Chinezen en Turken hadden toen nog geen eigen bestand (sinds punt 159 wel).
    - `VERSION` 25, nieuwsartikel nr. 68, test in `tests/civlook.test.js`.
152. **Scherpe figuren, poorten, bomen en wegen** (gevraagd 22/12 met twee filmpjes: "de mannetjes in de stad worden vaak wazig, ik wil dat deze
    altijd scherp blijven; de poort ging ook niet open als ze er door liepen; bomen bewegen met stam en al, enkel bladeren en takken kunnen
    bewegen; er zijn geen paden tussen mijn stad en de roverskampen, daar willen we ook geen vogelvlucht").
    - Wazig: scherpe figuren stonden achter honderden zware gebouwbeelden in de wachtrij, en elke nieuwe stap of richting begon wazig. Gemeten
      (nagebootste gsm, vers profiel, ingezoomd): vroeger na 30 s nog 0% scherp, nu ±93% na 15 s en 100% na 25 s; de volgende keer meteen.
    - Poort: de wacht (soldaten thuis die rondlopen) telde niet mee voor het openen, en hun weg liep door de linkertoren.
    - Wegen: vroeger enkel tussen steden (met één stad op de kaart dus niets), en legers liepen altijd recht. **Reistijden bleven gelijk** (keuze
      van Claude: de lengte van de weg telt niet mee, dat zou de balans veranderen). Wil de gebruiker dat wel, dan moet `travelMs` op de
      server de weg kennen (terrein uit de seed, ±2 ms rekentijd per route, meer in een koude worker).
    - Geen nieuwe `VERSION`: enkel nieuwe beelden (`sway`). Nieuwsartikel nr. 69.
153. **Lijnen van aanvallen, terugtochten en ramen** (gevraagd 22/12: "wanneer er meerdere aanvallen tegelijk op eenzelfde pad gebeuren, zorg dat de lijnen
    duidelijk blijven zodat je weet wie wie aanvalt; meldingen wanneer spelers zich terugtrekken; ramen schijnen door het gebouw ernaast heen").
    - Lijnen: oorzaak = sinds punt 152 lopen alle legers over dezelfde wegen, dus lagen de lijnen op elkaar. Nu een strook en kleur per speler, bordjes en uitlichten.
      Vijandelijke lijnen zijn dus niet allemaal meer rood: warm = vijand, koel = clanlid, goud = jij.
    - Terugtocht: rapport + melding (in het spel en op de gsm), zonder te verraden welke troepen het waren. Een teruggeroepen verkenning meldt enkel het open spel. Geen
      nieuwe schakelaar: ze hoort bij 'Aanval op je stad' en 'Aanval op een clanlid'. Rechtgezet: het eindscherm zei tegen de verdediger 'Je troepen trokken zich terug'.
    - Ramen: gemeten in een volle Perzische stad: 27 van de 126 ramen schenen door een ander gebouw of de muur.
154. **Kathedraal en monument gewisseld van tijdperk** (gevraagd 22/12). Kathedraal (alle 3 de niveaus) in de Gilden, monument in de Kroon.
    - Keuze van Claude: de priester schuift mee naar de Gilden (anders is de kathedraal daar leeg). Prijzen en punten bleven gelijk. Wie al een monument heeft, houdt het, maar
      kan het pas in de Kroon verbeteren.
    - Gevolg: de eerste heuvelstad wacht op het eerste monument, dus die komt later (Kroon na ±11 dagen in plaats van Gilden na ±6,5 bij snelheid 1).
    - Bots gaan nu eerst naar de Kroon (dag ±11,3, vroeger ±12,5) en bouwen daar hun monument. Nieuwsartikel nr. 70.
155. **Alle troepen en dorpelingen opnieuw gemaakt** (gevraagd 22/12 met een screenshot van een ruiter: "Ga nog eens over alle troepen en dorpelingen.
    Dit mag nu een stuk gedetailleerder. Als je bv kijkt naar paarden, trekt dat nog op niet veel. Poten staan raar. Over het algemeen mogen de
    troepen uiterlijk veel gedetailleerder en realistischer. Doe ze allemaal beter."). Onderweg gezegd over tussenbeelden: "Boog niet goed vast en waar
    zijn de benen van de ruiter" (de menner op de olifant) en "Hoofd is creepy en hij lijkt zijn schild niet echt vast te hebben met iets" (peltast).
    - Oorzaak van het houten uitzicht: losse bollen en kegels die in elkaar staken. Nu vloeiende vormen (`Scene.skin`, zie CLAUDE.md › Lichaamsbouw = huid).
    - Paarden (`steed.js`): echte gewrichten, spieren, hoofd met oogkassen en neusgaten, manen in lokken, staart, hoofdstel, zadel met stijgbeugels, vier
      vachten (bruin met zwarte benen, vos met bles en sokken, zwart, schimmel). Ridders: kleed met plooien, zoom en ruitjes; met plaatharnas ook een
      hoofdplaat, halsplaten en borstplaat.
    - Mensen: hoofd met kaak, neus, oren en oogkassen (geen fel oogwit: dat was 'creepy'), handen met duim, mouwen die uit de schouder groeien, plooirokken
      over de dijen, wapenrok, gewatteerde kiel/maliën/harnas per niveau van de smidse, mantels, laarzen, windsels. Dorpelingen: vest, halsdoek, leren schort of
      opgerolde mouwen (per `skin`), en echte stammen, stenen en gereedschap. Elk volk en elke elite kreeg zijn helm, kledij en pantser opnieuw.
    - Olifant, kameel, schaap, ramskop, huiden op de ram en het bronzen kanon ook opnieuw. Het wild (`beastmodels.js`) is niet veranderd.
    - Renderer eerst sneller gemaakt met exact hetzelfde beeld (dozen in één tabel, fijnere rasters voor figuren, per schermvak de delen van een huid): nieuwe
      figuren zijn even snel of sneller dan de oude, ram en strijdwagen ±2x sneller, gebouwen met mensen erbij tot 1,8x sneller.
    - Donkere rand rond figuren dunner (`outlined`, 0,3 x de schaal). Kaartjes in menu's zijn nog de getekende versie.
    - `VERSION` 26, nieuwsartikel nr. 71, tests in `tests/skin.test.js`.
156. **Wachttorens terug, muren duurder** (gevraagd 22/12: "Maak het upgraden van muren veel duurder. Alsook het zetten van 1 muur mag toch wel wat
    meer kosten. Nu is het belachelijk goedkoop, zeker het upgraden, want direct alle muren zijn daarmee gedaan"; "de verdedigings wachttorens moesten
    wel in het spel blijven. Deze moeten altijd meedoen. Wat ik bedoelde om uit het spel te laten was de scout wachttorens op de wereldkaart die
    melding geven wanneer leger binnen 2 uur afstand is").
    - Wachttorens: vinkje, `buildingOn`/`techOn` en `rules.towers` weg; ook een wereld met `opts.towers = false` en een heuvelstad met `towers = 0`
      hebben ze nu. Verkennerstorens op de wereldkaart hebben nooit in dit spel gezeten (ook niet op een andere branch): niet bouwen.
    - Muur verbeteren met een volle ring: ±2.400 / 5.400 / 11.200 / 21.400 grondstoffen (vroeger 340 / 580 / 980 / 1.670). Keuzes van Claude: een
      verloren niveau herbouwen kost 40%, herstellen 25% van de prijs (was 50% van een veel lagere prijs), poort 150 hout + 80 steen. Bouwtijd en punten
      bleven gelijk. Nieuwsartikel nr. 72.
157. **Muren en poorten opnieuw, per volk** (gevraagd 22/12: "Maak de muren veel gedetailleerder, alsook verschillend per volk. Nu lopen de overgangen niet
    mooi over"). Techniek: zie CLAUDE.md › Uitzicht van de muur.
    - Oorzaak van de naden: elk stuk liep van tegelmidden tot tegelmidden, was een los blok (eigen patroon, eigen schaduw, zichtbare kopse kant) en werd aan de
      hoeken door een toren bedekt. Nu kent elk stuk zijn buren en loopt de tekening door.
    - Keuzes van Claude: een binnen- en buitenkant (weg van het stadscentrum), een muurtoren om de vier tegels (nooit naast een hoek of poort), wimpels op de
      hoektorens vanaf niveau 4, China en Turkije kregen hun eerste eigen muur en poort. Enkel uitzicht: hoogte van de weergang en regels bleven gelijk.
    - Gebouwen, figuren en spullen zijn pixel voor pixel gelijk gebleven (`VERSION` 26 bleef). Nieuwsartikel nr. 73, tests in `tests/walls3d.test.js`.
158. **Eerste heuvelstad 24 uur na het eerste monument** (gevraagd 22/12: "Wanneer iemand als eerste het 'monument' heeft, eerste heuveltoren count
    down vanaf 24u. Dus niet direct zoals het nu is."). `waitForMonument` zet `hill_next` = nu + `HILL.afterMonumentMs` (24 u echte tijd, los van de
    spelsnelheid) in plaats van nu; de bestaande aftelling (balk bovenaan, kaartje op de wereldkaart) toont het moment aan iedereen, ook met verborgen
    relikwieën. Het moment ligt vast: een tweede monument of een afgebroken monument verandert er niets aan.
    - De Heraut: "X bouwde het eerste monument van de wereld! De eerste heuvelstad verschijnt over 24 uur." Keuze van Claude: nu ook met een melding op de
      gsm (soort `relic`), want er is tijd om je voor te bereiden; de heuvelstad zelf meldt zich 24 uur later apart.
    - Geldt voor elke wereld die nog op het eerste monument wacht. In de wereld van 22/12 (snelheid 100) stond de eerste heuvelstad er al: die bleef staan.
      Nieuwsartikel nr. 74, tests in `tests/hill.test.js`.

159. **Elk volk bouwt in zijn eigen stijl** (gevraagd 22/12: "Zorg dat de gebouwen wat uniek zijn per volk. Niet gewoon copy paste en ander kleur dak er op.
    Zeker de specialerengebouwen [...] kathedraal, adelshof, monument, gildehuis, maar zeker ook gewoon de huizen. Deze moeten in de echte typisch stijl zijn.").
    Techniek: zie CLAUDE.md › Chinezen en Turken.
    - Oorzaak: China en Turkije hadden als enige geen eigen gebouwen (gewoon gebouw met een ander dak, zelfs kruisen op de kathedraal), en net die twee volken
      speelden in de wereld van 22/12. Bij de vijf oudste volken verschilden de drie huissoorten enkel in kleur.
    - China: hofhuis, Huizhou-huis en tulou; Verboden Stad, tempel met porseleinen pagode, Tempel van de Hemel, zijdegilde met erepoort, toren van de Grote Muur,
      windmolen met jonkzeilen, rijstterrassen. Turken: joert → Safranbolu, yalı, Harran → Mardin; Topkapı, Mevlana-klooster, Selimiye, karavanserai,
      Galatatoren, Tophane, serander, tulpenvelden.
    - Andere volken: twee nieuwe huissoorten elk, Athena uit een echte figuur (`figureStatue`), Persepolis met dak en troonzaal, sfinx en piramide in treden,
      blikvangers bij de gildehuizen (tholos, farao's, stele van Hammurabi, tapijten).
    - Keuze van Claude: kaartjes in menu's en de volkskeuze tonen nu het 3D-gebouw (anders klopte de tekening niet meer met de stad).
    - Rendertijd van alle gebouwen van een volk (eenmalig, op de achtergrond): China ±45% en Turken ±20% meer dan voordien, de andere gelijk.
      Nieuwsartikel nr. 75, tests in `tests/civlook.test.js`.
160. **Automatische slag: soort tegen soort** (gevraagd 22/12: "Ik wil vooral zeker weten dat er op een correcte manier wordt bepaald wie wint door juist
    rekening te houden met wie sterk is tegen wie en met hoeveel ze zijn etc. Ook bij gemengde legers moet alles juist doorwegen. Ga dit na").
    - Nagekeken: 60.000 willekeurige slagen op logica, ±1.270 bijna gelijke gemengde slagen tegenover de live slag (computer tegen computer, open veld), en
      het kantelpunt per paar soorten. Goed: zuivere legers, aantallen, smidse, onderzoek, versterking = eigen leger, twee keer zo groot = zelfde winnaar.
    - Fout: verdediging en bonussen werden gemiddeld over het hele leger. (1) Extra aanvallers konden een leger zwakker maken (100 ridders wonnen van 580
      boogschutters, met 20 speerdragers erbij verloren ze). (2) Een bonus telde ook tegen torens, muur en dorpelingen: 20 strijdwagens verloren van een lege
      stad met torens, maar wonnen met één boogschutter thuis. (3) Verkenners en belegeringstuig telden mee als 'soort': 40 verkenners erbij en 60 kamelen
      wonnen. Nu per soort aanvaller (zie CLAUDE.md); zuiver tegen zuiver in open veld = exact dezelfde uitslag, gemengd ±1% andere winnaar, mediaan < 1% verschil.
    - Vergeleken met live (open veld): is de overmacht ≥ 1,7×, dan 93% dezelfde winnaar; bij 1,4-1,7× 81%. Bijna gelijke slagen: live is iets beter voor de verdediger.
    - Speerdragers die zélf aanvallen, hadden automatisch geen voordeel tegen ruiters (12 aanval), live wel (×3 schade, `counter`). Voorgelegd en goedgekeurd
      ("Ja, geef speerdragers ook als aanvaller voordeel tegen ruiters"): `UNITS.spear.antiCav = 0.8` (+80% aanval tegen ruiterij, nieuwsartikel nr. 77; +100% was voorgesteld, maar dan komt Egypte tegen Babylon
      op 12,1% en de grens is 12%). Kantelpunt
      tegen 60 ridders: 251 → 139 speerdragers (live ±97), tegen 60 ruiters 90 → 50 (live ±48). Enkel de speerdrager: met de hele elite erbij werden hopliet
      (1,40) en leeuwenwacht (1,34) te sterk en zakte Egypte 8% (`tests/elite.test.js`: hooguit 1,30 en 5%).
      Omgekeerd zijn aanvallende boogschutters automatisch sterker tegen ruiters dan live (±50 tegenover ±140 per 60 ruiters).
    - Hulp (Gevechten) legt het uit, nieuwsartikel nr. 76, tests in `tests/autobattle.test.js`.
161. **Rammen enkel tegen muren, angst enkel voor soldaten** (automatische slag; gevraagd 22/12: "Rammen hebben alleen effect op muren. Katapulten kunnen wel vechten of
    aanvallen op leger." en "Torens en muren kunnen niet bang zijn. Enkel soldaten, ruiters, ..."). Live klopte dit al (een ram raakt enkel muren, poorten en torens;
    torens hebben geen moed).
    - Ram: `atk: 0`, `wallsOnly`. 22 rammen wonnen automatisch van 40 speerdragers; nu verliezen rammen zonder leger altijd (waarschuwing `ramNote` in het
      verzendvenster, ook bij versterking) en tellen ze thuis niet mee als verdediger. Per ram nog altijd één muurniveau; monumentschade na een overwinning bleef.
      Ook in je eigen gebied (`hitDamage` = 0).
    - Olifant: 30 olifanten wonnen van een lege stad met muur 3 en torens omdat ook die 'bang' waren; nu niet meer. Verdedigende olifanten maken de aanvallers bang volgens
      hun aandeel in de hele verdediging. Balans: olifant 1,18 (grens 1,30), Perzië +1%, alle volkeren binnen de grenzen; `fear` bleef 0,3.
    - Nieuwsartikel nr. 78, tests in `tests/autobattle.test.js`.
162. **Avondklok** (gevraagd 23/12: "spelers kunnen geen aanvallen lanceren vanaf 21u30 op zondag t/m donderdag, tot 6u de ochtend erna; niet op vrijdag- en
    zaterdagavond, dus ook niet op zaterdag- en zondagochtend; om iedereen zijn rust te gunnen"). Regels en plaatsen in de code: CLAUDE.md › Avondklok.
    - Zelf gekozen (gemeld aan de gebruiker): letterlijk elke aanval, dus ook op roverskampen en de heuvelstad, en ook voor bots; verkennen mag wel; een leger dat
      om 21.29 u vertrekt, komt 's nachts gewoon aan (de regel gaat over vertrekken, niet over aankomen).
    - `npm test` draait sindsdien op een vaste klok (`tests/clock.js`): anders zou elke deploy na 21.30 u falen.
    - Nieuwsartikel nr. 79, tests in `tests/curfew.test.js`.
163. **Automatische slag opnieuw nagekeken** (gevraagd 23/12: "Verlopen de berekeningen nu volledig eerlijk? [...] welke troepen sterk of zwak zijn tegen welke troepen en welke
    type volkeren [...] muren, torens, pek [...] Zijn er zaken die niet lopen zoals het hoort?"; daarna "Ja, pas alles aan [...] Laat 4 zoals het is" = de vuurpijlen).
    - Fouten in wat de server erin stak, opgelost: (1) een smidse, onderzoek, tijdperk of Adelshof dat tijdens de mars klaar raakte, telde niet voor de aanvaller (en in open veld ook
      niet voor de verdediger), want de bewaarde stad liep achter (`settleWar`); (2) een eigen leger dat vlak vóór de aanval thuiskwam, telde niet mee als enkel de aanvaller peilde
      (200 speerdragers te laat: stad verloren); (3) het verzendvenster toonde aanvalskracht zonder onderzoek en reistijd zonder hoefijzers.
    - Verliezen per soort (`lossSpread`): op 900 live slagen gemeten: is soort X 1,4 / 1,9 / 2,7 / 4,7 keer kwetsbaarder dan Y, dan verliest ze 1,3 / 1,7 / 2,0 / 3,2 keer zoveel.
      Wie wint en hoeveel waarde er samen sneuvelt, bleef gelijk.
    - Rammen tegen torens (`towerCut`): live hadden 8 extra rammen tegen 4 torens van niveau 5 ±22 zwaardvechters minder nodig, 16 rammen niet meer: vandaar één niveau per ram, hooguit 50%.
    - Replays (64 willekeurige, oud en nieuw naast elkaar): alle exact zoals het rapport, geen vangnet, zelfde duur. `resolveBattle` warm 0,07 → 0,19 ms.
    - Gevonden door een deploy die op een bottest strandde: `marches.id` heeft geen AUTOINCREMENT, dus nummers van legers komen terug. Een bot hield per nummer bij waar hij al
      hielp (`mem.sup`) en liet zo soms een clanlid in de steek. Nu telt hulp enkel als ze na het vertrek van die aanval kwam. Bewaar nooit lang iets enkel op het nummer van een mars.
    - Nieuwsartikel nr. 80, tests in `tests/autobattle.test.js`, `tests/marches.test.js` en `tests/game.test.js` (verzendvenster).
164. **Grafische fouten opgespoord en opgelost** (gevraagd 23/12: "Ga het spel na en zoek voor grafische bugs die nog bestaan en los ze op. Tijdens gevechten, of in je
    eigen stad of op de wereldkaart"). Werkwijze: een lokale wereld met 8 uitgebouwde steden (elk volk), beelden op alle zooms, dag en nacht, en slagen met een eigen klok
    (`new BattleView({ now: () => klok })` + `createBattle` in de pagina: zo spring je naar elke seconde van een slag, zonder te wachten).
    - Slag: lijken op de muur hingen naast de richel of in de lucht na een bres (`fallen`), bordje van verspreide schutters boven de vijand (`bannerSpot`), stadsplein met
      kruispunt en kampvuur in kampen en in het open veld (`this.wild`), platte tenten, puin als grijze platen, en een vangnet: een negatieve straal bij wie valt brak het hele beeld af
      (enkel als de klok van de browser > 0,3 s achterloopt).
    - Stad: bouwplaats (`site`), verwoest kamp (`campruin`), pad naar het havenhuis door het meer, bootjes dwars op de steiger en achteruit varend, tekst van muur- en poortstand
      achter gebouwen (`drawModeTip`), gele vlek op kleine daken met een gouden spits, lantaarngloed zonder dorpelingen in een rustige stad, fakkels van een poort door een gebouw heen.
    - Wereldkaart: lijnen 's nachts over legers (twee gaten in één `evenodd`-knip heffen elkaar op: `apart`) en over stadsmuren, legers over de daken (`shownPart`), 2D-kar, getekende
      bamboe/palm/acacia (te zien zolang de 3D-bomen nog laden, de eerste keer ±30 s).
    - Niet veranderd: spelregels, reistijden, het slagveld zelf (raster) en `VERSION` (enkel nieuwe sleutels). Nieuwsartikel nr. 81, tests in `tests/battlegfx.test.js`.
165. **De mensen en dieren naast de gebouwen bewegen** (gevraagd 23/12, met twee schermafbeeldingen: "Sommige gebouwen hebben mannetjes naast het gebouw. Laat deze
    animeren om het wat levendiger te laten lijken. Bv. boogschutters die aan het oefenen zijn, paarden die rondjes lopen, mensen die praten"). Ze zaten als stilstaand beeld
    in de 3D-tekening van het gebouw; nu geeft `build()` hun plaats apart door (`scene.actors`), maakt de werker per figuur een draaiboek (`yardlife.js`) en tekent het
    spel ze levend (`yard.js`), met wat ervoor staat (omheining, zuilen, dak) er netjes weer over, in alle vier de richtingen. Zie 'Leven op het erf' in CLAUDE.md. Nieuwe bewegingen: mens `talk`,
    paard `graze`. Kathedraal en belegwerkplaats van volkeren zonder figuren kregen er ook (`GUESTS`). Eerste keer: ±800 extra kleine beelden op een gsm (±1850 op een pc)
    daarna uit de cache. Kort na de eerste versie gemeld: "Ze schuiven over het oppervlakte, ze stappen niet met de benen": op een gsm stonden de stapbeelden achteraan in de rij
    en vielen er telkens uit, dus toonde het spel een stilstaand beeld dat verschoof (gemeten: 95-100%). Opgelost met `S3.prepare` en `clockOf` (wie geen stappen heeft, vertrekt niet).
    Overzicht bekijken: een losse pagina met `S3.get` + `drawYard` voor alle volkeren naast elkaar werkt vlot (geen stad nodig).
166. **Priesters verzorgen gewonden en lopen apart** (gevraagd 23/12, na de vraag "Ik denk dat de priester niet relevant genoeg is. Ga dit na"). De gebruiker koos: "Elke
    priester loopt apart, zodat de computer ze over je regimenten verdeelt" en "Per priester die de aanval overleeft 5%. Maximum 20%. [...] Hetzelfde geldt voor verdediging.
    [...] laat dit percentage beginnen bij 2.5%, verhogen door de kathedraal en eventueel de Academie. Als alles gemaxed is, komen we op 5% per".
    - Nagekeken vóór de wijziging (180 tegen 180, computer tegen computer): live gaven 6 priesters minder dan voor hetzelfde geld gewone soldaten, en één priester deed in een dorp
      evenveel als zes (één regiment, enkel bij het grootste regiment). Automatisch zijn ze al de moeite (+15% bij volle steun). Nog **niet** gebouwd, wel voorgesteld: de +15% ook in
      een live slag, het geloof tonen in het verzendvenster, relikwieën enkel stelen met een priester, vijanden bekeren, trouw beschermen.
    - Zelf gekozen (gemeld): 2,5 / 3 / 4% per kathedraalniveau + 1% met Geneeskunde (Academie rij 2, 3000/1500/3500, 5 u); hooguit 4 priesters tellen op elk niveau (dus eerst 10%);
      geen belegeringstuig of edelmannen; de Wachters verzorgen niet; wie terugkomt, telt niet als verloren (ook niet voor de punten van de vijand).
    - Losse priesters sneuvelden eerst veel vaker (van 4 bleef er 0,6-0,9 over, vroeger 1,8-2,4): een priester van 45 levens tegen figuren die voor 5 soldaten slaan, en torens en ridders
      kozen hen omdat ze het dichtst stonden. Opgelost (zie CLAUDE.md). Gemeten met 4 priesters: open veld 81% → 100% gewonnen (120 slagen), gelijke slag in een dorp zonder muren
      64% → 56% (geen echt verschil, ±5%), bij een sterkere aanvaller leven er na de overwinning nog 2,7 (open dorp), 3,8 (muren) en 3,5 (veld) van de 4.
      Eigen regimenten vluchten veel minder (4,1 → 0,4 per slag in het veld). Rekentijd per peiling gelijk. `CAL.v` 5.
    - Automatisch sneuvelden priesters even snel als de rest (wie 60% verliest, hield van 6 priesters er 2 over). Sinds 25/12 niet meer: punt 181.
    - Nieuwsartikel nr. 83, tests in `tests/priests.test.js`.

167. **Havenhuis en vissersboten: elk volk zijn eigen haven en boten** (gevraagd 23/12: "Maak het Havenhuis en bootjes mooier, ook apart design per volk"). Vroeger: een doosje
    met telkens dezelfde plankensteiger, en één bootje (een bruine ellips met kegelpoppetjes) voor iedereen. Nu per volk een haven naar een historisch voorbeeld die per niveau groeit, met
    op niveau 5 een vuurtoren op de kop van de steiger: Griekse scheepshuizen en de Pharos, Nijlkade met obelisken en een pyloon, karum met een blauwe waterpoort en een ziggoerat, funaya met
    torii en joyato, Siraf met windtoren, talar en tegeltoren, paalwoning met zigzagsteiger en pagode, yalı met de Meisjestoren, naust met een vuurbaken; plus een nieuwe gewone haven.
    27 boten (`boats3d.js`: 3 per volk + 3 gewone, volgens het niveau van het havenhuis), in 8 richtingen, met bemanning in de kledij van het volk; ze zeilen, roeien (`fleet.js`), halen hun net
    binnen en liggen met opgerold zeil aan de steiger. Bij niveau 5 draait 's nachts een lichtbundel over het water. Het paneel toont je boot met haar naam. Regels en vangst: niet veranderd.
    - De vijver bij het dorp is klein (vaak 15 tegels): boten worden daar tot 0,74× verkleind en krijgen elk hun eigen stuk water (gemeten op 182 plaatsen: nooit op het land, nooit door elkaar).
    - De steiger wijst nu naar de kant met het meeste water (`shoreSide`): een bestaande haven kan zo een kwartslag gedraaid staan.
    - Kost: 150-460 ms per boot op 2x in Node (een kazerne 150-270), eenmalig, daarna uit de cache; op een gsm hooguit 4x scherp en één visbeeld in plaats van twee.
    - Bekijken: een blad met alle volkeren en niveaus via `render()` in Node (werkers, PNG) is veel sneller dan een echte stad. Tests: `tests/harbor.test.js`.

168. **Android vlotter na de visuele upgrades** (gevraagd 23/12: "Na alle visuele upgrades, valideer performantie issues. Ik merk bv op mijn android gsm
    dat alles wat minder vlot lijkt te lopen"). Gemeten met dezelfde grote stad (tijdperk 5, 49 gebouwen, Chinezen, Pixel 7-emulatie) in de versies van 18/12, 22/12
    en 23/12. **Oorzaak 1, de grootste**: het aantal 3D-beelden dat de werkers moeten maken: 18/12 440, 23/12 3300 en nog groeiend (vooral de 8
    richtingen van 19/12 x 4 uitzichten x 4 beroepen, gewoon én scherp; daarna de erven). Ingezoomd en in een slag kwam de rij nooit leeg en verdrongen scherpe
    beelden elkaar uit het geheugen. **Oorzaak 2**: 50% meer tekenopdrachten per beeld (bomen in twee lagen, erven), waarvan een derde buiten beeld.
    **Oorzaak 3**: haperingen na elke veeg: driekwart van een nieuw grondstuk was water, ook waar geen water ligt.
    Resultaat (eerst → nu): beelden bij een koude start 3300+ → 1500, werkerstijd 130+ → 42 s, scherpe beelden in het geheugen op de gewone zoom ±50 → 1 MB,
    ingezoomd en in een slag is de rij na een tijdje leeg, rekentijd per beeld 's nachts 3,3 → 2,0 ms, lange taken op een 4x vertraagde proef-gsm
    1.150 → 290-420 ms per 14 s. De wereldkaart was al sneller dan vroeger (1,8 → 0,5 ms) en is niet aangepast. Nagekeken: overslaan buiten beeld verandert geen pixel,
    water pixelgelijk, stad op zoom 2,2 even scherp, slag, liggend en pc. Meetaanpak: tel `S3.stats()` (ready, pending), CPU van de draden 'DedicatedWorker' uit
    /proc, en maak de tekenopdrachten van `town.ctx` leeg om enkel de rekentijd te meten (de container heeft geen GPU). Eén keer na deze update maakt een gsm een deel van zijn
    beelden opnieuw (nieuwe maat @3). **Nog niet op een echt Android-toestel nagemeten: vraag de gebruiker hoe het loopt.** Nieuwsartikel nr. 85.
169. **Elke speler een eigen, geloot volk** (gevraagd 23/12: "Er zijn in totaal 8 volkeren. Wanneer een speler zich voor het eerst registreert voor het tweede
    seizoen, zal er automatisch een volk aan hem worden toegewezen [...] elke speler zal een uniek volk hebben. [...] cirkelvormige structuur op de map, waarbij elke
    clan in zijn eigen helft van de kaart ligt [...] telkens 2 spelers die naast 2 andere spelers liggen van een andere clan"). Techniek: zie CLAUDE.md, Seizoen 4.
    - De cirkel met een helft per clan bestond al (punt 148) en was al zoals gevraagd: 8 plaatsen, clanleden ±11 tegels uit elkaar, over de grens ±17,5. Nu ook met
      een test (4 naast elkaar, dan 4 van de andere; 2 per clan aan de grens).
    - Keuze van Claude: de loting hoort bij 'Twee vaste clans', niet bij een nieuwe `SEASON_V`. De wereld van 22/12 liep namelijk al, met 2 spelers (Chinezen en Turken, zelf
      gekozen): zij houden hun volk, de volgende 6 krijgen elk een van de andere 6. Zonder vaste clans kiest de speler nog altijd zelf.
    - Rivalen kunnen in dezelfde clan zitten: de loting houdt daar geen rekening mee.
    - Nieuwsartikel nr. 86. Nagekeken op een lokale D1 (6 spelers tegelijk ingeschreven: 6 verschillende volkeren) en op pc, gsm rechtop en liggend.
170. **Elite opnieuw in balans, automatisch en live** (gevraagd 23/12: eerst "Vergelijk alle elite-troepen van alle verschillende volkeren onderling", dan "Er lijken me te
    veel uitschieters te zijn in die sterk is en wie minder. Zorg voor betere en eerlijkere balans"). 100 = gemiddelde elite, legers van gelijke waarde (`val` in
    `tests/elite.test.js`: kosten en bevolking even zwaar), tegen alle andere elite en de gewone troepen; taaiheid telt mee.
    - Automatisch 85-114 → 99-106; bij gelijke bevolking 69-132 → 85-117 (ruiters blijven daar lager: ze zijn sneller en dragen meer buit).
    - Live 85-128 zonder en 71-142 met alle onderzoek → 95-109. Verliezen in gemengde legers: van -40 tot +27 naar -16 tot +12 (% van het leger).
    - Per volk, gemengde legers, live met alle onderzoek: Egypte -14%, China -12%, Turkije -11%, Vikingen +12% → alles binnen -6% (Turkije) en +2%; automatisch binnen ±2%.
    - Oorzaken live: (1) alle onderzoek samen gaf voetvolk +25%, schutters +8% en ruiterij +1% (nu elk ±20%, `TECH_LIVE`); (2) flankaanvallen en Strijdkreet kostten per klap
      een vast stuk moed, dus kleine regimenten van dure troepen vluchtten meteen (8 olifanten tegen 25 zwaardvechters: weg met 82% levens); (3) `counter` gaf een hopliet
      x3,9 tegen ruiters. Daarna `atk`/`def` (automatisch) en `hp`/`dmg` (live) van alle 14 elites bijgesteld, met kleine prijswijzigingen (peltast, yabusame, kameel, Chu Ko Nu
      duurder en sterker; samoerai goedkoper) zodat een plaats in de bevolking bij elk volk ongeveer evenveel waard is.
    - Meten: zoek per paar het evenwichtspunt (bij welke verhouding in waarde wint de aanvaller net), 3 slagvelden, beide rollen, met 4 werkers ±1 min per ronde.
      Kijk naar `st.over` (wie wint) én naar de verliezen: wie vlucht, leeft nog, en taaie troepen houden ook na een nederlaag volk over.
    - Bewust gebleven: wie sterk is tegen wie (strijdwagen tegen peltast x1,8, peltast tegen hopliet x1,6, kameel tegen strijdwagen x1,5). Turkije heeft maar één elite die
      in het veld vecht (de bombarde is belegeringstuig) en staat live met alle onderzoek nog ±6% lager. Rond muren (3 richtingen, 3 rammen) is er geen duidelijk verschil met
      vroeger, maar die meting is ruw. Computer tegen computer: wat een goede speler uit ruiters haalt, zit er niet in.
    - `CAL.v` 6. Nieuwsartikel nr. 87.
171. **Een bres in een hoek was geen doorgang** (melding 23/12 met een schermafbeelding van de Kroonheuvel: "Ik maakte een stuk van de muur kapot, maar de troepen
    konden er niet door?"). Oorzaak, nagerekend per muurstuk van de heuvelstad: de hoek en de stukken ernaast (3 per hoek) gaven na een bres geen doorgang. Een hoek
    raakt binnen en buiten enkel schuin, en de tegel van een gesloopte toren bleef geblokkeerd. Nu: een hoek neemt het stuk ernaast mee, puin van een toren is begaanbaar,
    de computer kiest een muurstuk waar hij door kan, en een hint waarschuwt bij een stuk met een toren, gebouw of water erbij. `CAL.v` 7 (motor veranderd).
    Vergeleken met de oude motor (±60-130 willekeurige belegeringen): evenveel gewonnen, even lang, replays exact. Nagekeken met het echte slagscherm op gsm-formaat.

172. **De grote bombarde veel sterker dan stormram en katapult** (gevraagd 23/12, na punt 170: "Zorg dan dat de bombarde veel sterker is dan ram en katapult"). Ze kostte het
    meest, maar schoot minder ver dan een katapult (8,5 tegen 10 tegels). Nu, zelfde prijs: telt als 5 rammen (was 3), 11 tegels ver op muren en torens, 7 op soldaten, aanval 120
    (was 45), 200 levens (was 140), schade 45 (was 22) en een kogel die door de rijen rolt (`ball`). Blijft loodzwaar (snelheid 3) en kwetsbaar van dichtbij.
    - Keuze van Claude: ze laadt 6 s vóór het eerste schot (`load`); anders lag een muur van niveau 5 al open in de eerste seconde. Eerste bres met 2 stuks: 14 s (katapult 65 s, ram 109 s).
    - Gemeten bij gelijke prijs (2 bombardes = 2 katapulten = 4 rammen), 24 bestormingen van muur 5 met alle onderzoek: 22 gewonnen met 78% van de soldaten over (katapult 19 en 63%, ram
      17 en 60%; vroeger 18 en 67%). Open veld, 20% van het leger in geschut: verliesbalans -3 (vroeger -40; katapult -43, ram -32): geen last meer, geen overwicht.
    - De stenenwerper (Babylon, 2 rammen) is niet aangepast. `CAL.v` 7. Nieuwsartikel nr. 88.

173. **Wat ben je kwijt als je versterking meevocht?** (gevraagd 23/12: "zorg dat diegene die versterking kwijt is, ook duidelijk ziet hoeveel leger en welke troepen hij kwijt
    is"). Het rapport toonde enkel het totaal van alle verdedigers samen. Nu, voor elke slag (automatisch en live) in een stad en in de heuvelstad:
    - Titel: 'Versterking in X: 31 van je 60 troepen verloren' (heuvelstad: '… hield stand tegen Y · 12 van je 40 troepen verloren'). Bovenaan het rapport een blok met per
      soort aantal, verloren en over, en waar de rest nu is. De gastheer (en de koning) ziet zijn eigen verliezen en die van elke helper apart; de aanvaller ziet die verdeling niet.
    - Melding in het spel (tik = dat rapport), ook bij het inloggen, tot het rapport gelezen is. Geen melding op de gsm (niet gevraagd).
    - Meteen mee rechtgezet: wie meevocht bij een ander, las 'de muur van je stad' en 'je relikwie'.
    - **Markt**: de hoeveelheid om te ruilen staat standaard op 1000 (was 100). Het tabelletje 'Voor 100 krijg je' bleef.
    - Nagekeken in de browser (1440, 390, 360 en 915 breed). Tests: `versterking die meevocht…` en `troepen in de heuvelstad…` in `tests/marches.test.js`. Nieuwsartikel nr. 89.
174. **Niemand hetzelfde volk als vorig seizoen** (gevraagd 23/12, na punt 169: "Zorg dat elke speler ander volk heeft dan vorig seizoen"). Techniek: zie CLAUDE.md, Seizoen 4.
    - In december 2026 kon je tot 13/12 enkel uit de eerste vijf volkeren kiezen, en er waren 5 Yamato en 4 Grieken: gewoon 'niet je oude volk' loten kan dan op
      het einde vastlopen. Daarom kijkt de loting vooruit.
    - De spelers van toen waren al gewist (wereld van 22/12). Hun volk komt uit de reservekopie `rijken-db` van 1/12: 11 spelers. Wie pas na 1/12 begon, staat er niet in:
      voor hem weet het spel niet welk volk hij had. Vraagt de gebruiker het, zet hem dan bij in `config` `civs:prev`.
    - Wie zich met een andere naam inschrijft, wordt niet herkend (het inschrijfscherm zegt: gebruik dezelfde naam).
    - De 2 spelers die al ingeschreven waren, hadden al een ander volk dan in december. `rijken-db` mag weg zodra `civs:prev` bestaat.
    - Nieuwsartikel nr. 90. Tests: `tests/season4.test.js`, `tests/prevcivs.test.js`.
175. **Omgeving voor Chinezen en Turken, eigen bomen voor de Vikingen** (gevraagd 24/12: "Welke volkeren hebben nog geen eigen gepersonaliseerde omgeving in hun stad qua terrein en
    natuur?" en daarna "maak de omgeving voor de Chinezen en Turken, en kan je nog specifieke bomen voor vikingen maken?"). Techniek: CLAUDE.md, Omgeving per volk.
    - Chinezen: jadegroen land met gele löss, treurwilgen, bloeiende pruimen, bergdennen, ginkgo's, reuzenbamboe, pioenen, lotus in de meren; poorten over de straat, wachtleeuwen,
      siersteen, rode lampionnen (met licht), lotusvijver, boompjes in een schaal, wijnkruiken.
    - Turken: goudgele steppe met wilde tulpen, platanen, ceders, judasbomen, populieren, brem en cipressen; paardenstaartvaandels, tulpenperken, koperen lantaarns (met licht), overdekte
      fontein, tapijten met kussens, kruidenzakken.
    - Vikingen: grove den, fjordspar, gele bergberk, lijsterbes, oude es, jeneverbes met heide. Hun grond bleef zoals ze was.
    - Stadjes op de wereldkaart gebruiken nu de bomen van hun volk (bij alle volkeren). Rendertijd van de nieuwe bomen: niet zwaarder dan de bestaande groepjes.
    - Nieuwsartikel nr. 91.
176. **Eigen bomen voor Babylon** (gevraagd 24/12, na punt 175: Babylon deelde al zijn bomen met Egypte): dadelpalm met trossen dadels en een jonge scheut, vijgenboom,
    granaatappelboom, tamarisk met roze pluimen, Eufraatpopulier, reuzenriet en oleander; dicht bos = palmtuin met granaatappels eronder. Rietkragen langs de meren
    (`NAT.reedbed` in de grondlaag, niet op de dijk van een weg). Nu heeft elk volk minstens een eigen mengeling. Nieuwsartikel nr. 92.
    - Meteen gezien en opgelost: donkere vlekjes op een rechte lijn in elk meer (al langer): `lakeHD` las bij de rand van een scherp grondstuk de weerspiegeling van de
      overkant van het beeld. Test: `tests/water.test.js`.
177. **Clanuitdagingen: zes rondes, zes buffs** (gevraagd 23 en 24/12: "Ik wil tijdens het spel buffs voorzien, zodat als er nog geen kroonheuvels zijn, er toch doelstellingen zijn …
    iets waar clans moeten samenwerken tegen de andere clan. Geen heuvelstad achtig iets", en daarna "Start implementeren"). Volledige regels en de keuzes van Claude: `docs/uitdagingen.md`. Techniek: CLAUDE.md.
    - Van de gebruiker: de drie uitdagingen (grondstoffen leveren in het midden, een koninklijke karavaan veroveren, één open slag tussen de legers van beide clans met één gekozen speler die bestuurt;
      zijn toernooi-voorstel wees hij af), echte verliezen, geen limiet op de legers, 24 uur om troepen te sturen, slag op donderdag 20 u. "Er zijn in totaal 6 buffs, en that's it. Wie de buff wint, wint
      het." Doet niemand mee, dan verdwijnt de buff. De drie beste buffs (oogst, bouwen, trainen) komen laatst. Een vazal heeft geen kelders: "dan moet je leveren aan je overste".
    - Omvang groeit mee met het spel ("Kwestie dat het geen daaaagen duurt"): gemeten bij de aankondiging. Met een botbrein: bouwwerk ±3.500 van elk op dag 3-4, ±9.000 op dag 10-11, ±13.500 op dag 17.
    - Nagekeken op pc, gsm rechtop en liggend met een lokale wereld van 8 spelers: leveren, overvallen, buffbord, live slag met twee bevelhebbers en een meekijker, karavaan zelf aanvallen, beheer.
    - **Staat aan** in de wereld van 22/12 sinds 24/12 16.43 u (gevraagd: "Zet de clanuitdagingen aan in de huidige wereld"; rechtstreeks in D1 gezet, zelfde opdrachten als `planQuests`): ronde 1 op di 29/12
      18 u, ronde 6 op za 9/1 10 u. Een nieuwe wereld wist de rondes: vink ze daar opnieuw aan in `/admin.html`. Nieuwsartikel nr. 93. Tests: `tests/quests.test.js`.
    - Vooraf nagekeken (vraag van de gebruiker): een plundering raakt de verborgen voorraad nooit aan (automatisch, live, overval, meer golven na elkaar), maar ze is maar ±10% van een volle opslag, en schatting
      als vazal gaat er wel van af (bewust zo gelaten).
    - **Buffbord vindbaar + alles nagespeeld** (24/12: "Buff bord vind ik wat moeilijk om te vinden. Valideer nu of alle events met buffs goed werken"): knop Buffs in het menu, kaartje met zes zegels in
      het stadsoverzicht, aftelling in de balk (nieuwsartikel nr. 95). Alle zes de rondes en buffs nagespeeld op een echte lokale D1 (`getPlatformProxy` van wrangler met een eigen `Date.now`; zo spelen
      twee weken in ±1,5 min), via de echte routes: beide clans, snelheid 1 en 1000, één speler, live en verlaten slagen, aftocht, gelijke aankomst, cron die stilligt, speler die verdwijnt, uitzetten
      tijdens de slag. Geen soldaat verdween of kwam erbij, ladingen, terugbetalingen en buitverdeling klopten; hooguit 43 databasevragen. Gevonden: Vlijtige bouwers gold niet voor bootjes, en een verloren buff stond rood en vet (`.lost`).
      Let op bij zo'n proef: barbaren vallen aan en doden soldaten (zet `terr.camp.since` en `next` zelf).
178. **Zelf besturen aanmoedigen** (gevraagd 24/12: "Spelers opteren zelden voor manueel gevecht … omdat ze zelden merken dat je door manueel te vechten een beter resultaat behaalt.
    Overloop het proces om het vechten wat aantrekkelijker te maken", en daarna "Ik bedoelde aanval tussen echte spelers").
    - Nagekeken in de echte rapporten van november: 13 van de 50 aanvallen op een stad en 5 van de 15 open veldslagen van echte spelers waren live. Het voordeel bestaat: in de 35 kampen die
      spelers zelf bevochten verloren ze ±40% minder (in waarde) dan de formule; met de motor van nu verliest wie live wint als aanvaller 23% i.p.v. 55%, als verdediger 32% i.p.v. 58%
      (computer tegen computer, steden met muur 0-5). Ook met enkel 'Alles' + 'Stormloop' (ommuurd, 1,15x de nodige sterkte): 41% i.p.v. 69%.
    - Oorzaken: het voordeel stond nergens; je moest toevallig online zijn op de minuut van aankomst; de keuze kwam pas dan, 45 s lang en zonder reden om zelf te vechten.
    - Gebouwd: vergelijking met de berekening na elke live slag (eindscherm, rapport), 'Speel deze slag zelf' bij een automatische slag, kiezen bij het vertrek (standaard zelf besturen voor een
      stad, de heuvelstad en tegemoet gaan; onthouden per toestel), 10 minuten wachten voor de poort + melding, de verdediger kiest vooraf, 'Veldheren' in de ranglijst, een starttip in de slag.
      Eerlijk gehouden: valt de vergelijking tegen, dan staat dat er ook; de hulp waarschuwt de verdediger. Geen spelvoordeel (buit, punten) voor wie zelf vecht: voorgelegd, niet beslist.
    - Techniek: CLAUDE.md › Zelf besturen. Migratie `0036`. Tests: `tests/command.test.js`. Nieuwsartikel nr. 94. Getest met twee spelers in Playwright (pc en gsm).
    - Het wachten voor de poort is op 25/12 weer weggehaald: punt 180.

179. **Uitlegfilmpje met stem en muziek, in het Nederlands en het Engels** (gevraagd 24/12: "Maak nu een filmpje van de opzet van het spel + wat er allemaal veranderd is in seizoen 2 (los van het
    visuele) … Zet er een legendary Nederlandse stem onder en legendary muziek die past bij de scène"). Drie versies op één dag:
    - 8:18 → te lang ("Spelers zullen niet snel geneigd zijn er zo lang naar te kijken. Skip minder belangrijke info … Focus op het doel van het spel, alsook op wat er veranderd is in seizoen 2") → 2:36.
    - Daarna (25/12) moest het duidelijker: de heuvelstad 24 u **opgeteld** vasthouden, dan de relikwie 24 u **onafgebroken** in je stad = 1 punt dat niemand nog afpakt; **24 u na het eerste monument** komt de
      heuvelstad; de **3 uitdagingen** voor de buffs ("mag tot een minuut duren" = dat stuk); tot en met **5% per priester**; de edelman goedkoper en taaier; en "Maak een versie in Engels en Nederlands".
      → ±4 minuten (`seizoen-2-film` en `season-2-film`), met een stappenbalk, een tijdlijn, een optelteller en per uitdaging een kader (wat doe je, hoe win je).
    - **Les: hou uitleg voor spelers kort, maar leg elke regel met een cijfer uit** (hoelang, vanaf wanneer, opgeteld of onafgebroken).
    - Staat bovenaan de hulp met een taalkeuze en een knop per onderwerp, op het aanmeldscherm en in nieuwsartikel nr. 96. Het heuvelfilmpje van punt 133 wordt nergens meer getoond (punt 183).
    - Stem: VoxCPM2 op de processor, een **ontworpen** stem (geen kopie van iemand; ±85-95 Hz), dezelfde in beide talen. Muziek: 8 stukken van Scott Buckley, CC BY 4.0 (naam en titels vermelden: dat moet).
    - De tekst volgt de regels van de wereld van 22/12: daar zijn de relikwieën **niet** verborgen (`hiddenRelics: false`), dus het filmpje zegt daar niets over. Verandert er een regel die erin
      zit, zeg dat dan in het onderschrift of maak die scène opnieuw (in beide talen).
    - Bij het opnemen gevonden en opgelost: zodra een relikwie over de wereldkaart reisde, liep het tekenen van de kaart vast (`drawRelicMove` gaf sinds de stroken voor legers een weg in plaats
      van een lijn aan `routePath`). Test in `tests/battlegfx.test.js`.

180. **Kiezen 5 minuten vooraf, en bij aankomst begint de slag** (gevraagd 25/12: "Haal het ding weg van dat troepen 15 minuten voor de poort wachten om manueel aan te vallen, haal dit ook functioneel weg uit het
    spel. Dit wil ik niet. Als legers aankomen, zorg voor een melding 5 minuten vooraf waar ze kunnen beslissen: auto of manueel. Eens leger aankomt, start veldslag. Anders messed dat onze '15 minuten queue' up.").
    - Weg: 10 minuten wachten voor de poort (`COMMAND.waitMs`, `att_mode` 'wait', `backToGate`, `notifyGate`) én het keuzevenster van 45 s bij de aankomst (`FB.chooseMs`, `pendingChoice`).
    - Nieuw: melding ±5 min vooraf met de knoppen Zelf besturen en Automatisch (Android en pc; op een iPhone bestaan zulke knoppen niet, daar opent een tik het spel met de vraag), een venster en een aftelbalk in
      het spel, ±1 min vooraf nog een melding met geluid voor wie zelf bestuurt. Ook voor de koning van de heuvelstad (die koos vroeger pas bij de aankomst) en wie een leger tegemoet gaat.
    - Keuze van Claude: wie 'zelf besturen' koos maar bij de aankomst niet in het spel zit, vecht automatisch (met replay en 'Speel deze slag zelf'). Een slag die niemand opende, laten lopen met de computer aan het
      bevel zou de aanvaller bevoordelen (zie §8).
    - Techniek: CLAUDE.md › Zelf besturen. Tests: `tests/command.test.js` (ontsleutelt de echte meldingen en speelt `sw.js` na). Nieuwsartikel nr. 97. Getest met twee spelers in Playwright (pc, gsm, liggend).

181. **Priesters en edelmannen sneuvelen minder snel** (gevraagd 25/12: "Priester moet gelijkaardig zijn, maar iets kwetsbaarder zijn dan de edelman. De edelman wacht buiten totdat de troepen verslagen zijn.
    De priester gaat iets dichter bij de troepen blijven, maar nog steeds wat meer achteraan").
    - Automatisch: de winnaar verliest maar 1/3 zoveel priesters als gemiddeld van zijn leger (`PRIEST.autoLoss`), aan beide kanten. Vroeger evenveel. Live bleven ze al achteraan (`aiFollow`, `FOLLOW` = 3 tegels): niet veranderd.
    - Edelmannen thuis vochten en sneuvelden mee als je stad aangevallen werd, ook bij een overwinning. Nu wachten ze buiten zoals bij een aanval: hou je stand, dan leven ze allemaal (automatisch en live); verlies je, dan sneuvelen ze.
      Hun beetje verdediging (20 per edelman) telt niet meer mee.
    - `CAL.v` 8. Tests: `tests/priests.test.js`, `tests/nobles.test.js`. Nieuwsartikel nr. 98.

182. **Bouwwerk: veilige karavanen, een paleis dat groeit, en geheim voor de andere clan** (gevraagd 25/12: "grondstoffen die gestuurd worden kunnen niet afgepakt of onderschept worden tijdens dat ze onderweg zijn. Het
    koninklijke bouwwerk moet zichtbaar veranderen naar een constructie naargelang er resources naartoe gaan. Een clan ziet de vooruitgang niet van een andere clan.").
    - Overvallen op een karavaan en de escorte zijn weg (server, browser, hulp). Ronde 1 was nog niet begonnen: er was nog geen enkele karavaan of overval geweest.
    - Paleis in tien fasen, stapels per grondstof, werklui, een melding bij elke nieuwe fase. Rendertijd per fase zoals een monument (0,3-1,5 s op een pc), enkel de fase die je ziet.
    - Keuzes van Claude: ook de karavanen van de andere clan zijn onzichtbaar (anders tel je mee hoeveel ze sturen); het afgewerkte paleis blijft staan met de vlag van de winnaar, ook als die won omdat de tijd om was.
    - Meteen opgelost: het veld van de Slag om de Vallei wordt woensdag 20 u aangekondigd terwijl het bouwwerk nog tot 21.30 u loopt, en kwam op dezelfde plek terecht (`questSpots`).
    - Het uitlegfilmpje zei dat de vijand karavanen kan overvallen: die zin is uit de stem geknipt en de scène opnieuw opgenomen met het groeiende paleis, in beide talen (`seizoen-2-film`, `season-2-film`;
      hoe: `scripts/film/README.md`, Eén scène vervangen).
    - Techniek: CLAUDE.md › Clanuitdagingen. Tests: `tests/quests.test.js`. Nieuwsartikel nr. 99. Nagekeken op pc, gsm rechtop en liggend, overdag en 's nachts, met spelers van beide clans.

183. **Nieuws leeggemaakt voor het nieuwe seizoen** (gevraagd 25/12: "Zorg dat alle historiek van 'nieuws' wordt verwijderd, enkel het NL filmpje … Zet de meldingen op '1' … Ook als ik straks een nieuwe wereld maak").
    - De artikels 1-95 en 97-99 zijn weg (staan nog in git). Nr. 96 is een vast artikel: het Nederlandse filmpje, zonder taalkeuze. De Engelse versie staat enkel nog in de hulp.
    - Iedereen ziet '1' op de knop Nieuws tot hij het nieuws opent, ook wie zich later inschrijft of op dit toestel vroeger alles las; in elke nieuwe wereld opnieuw.
    - Artikels van vóór de start van een wereld worden daar niet getoond. Techniek: CLAUDE.md › Nieuws. Tests: `tests/updates.test.js`.

184. **Golven, vogels, vlinders en ander leven opnieuw gemaakt** (gevraagd 25/12: "Maak visuele upgrades aan golven, vogels en vlinders en andere random activiteiten. Geen online artikel", en tijdens het
    werk: "De schapen mogen ook wat mooier trouwens").
    - Vroeger: vogels = een 'm'-streepje, vlinders = twee ovaaltjes, eendjes = een ei met een bolletje, golven = vaste lijntjes die oplichtten.
    - Water: rimpels en windvlagen op elk meer en op zee, golven die naar de kant rollen en op het zand spoelen, maanlicht op het water, riet dat wuift.
    - Stad: V-vluchten en roofvogels per volk (zwanen, ibissen, flamingo's, kraanvogels, ooievaars, ganzen, raven), duiven op het plein die opvliegen, zwaluwen, 's avonds een spreeuwenzwerm, 's nachts vleermuizen en
      vuurvliegjes, eenden met kuikens die duiken, een vissende reiger (of flamingo's, ibissen, …), kikkers, libellen, vlinders van bloem tot bloem, hazen, blaadjes en bloesem in de wind, springende vissen.
    - Schapen: nieuw model met echte wol, een ram met hoorns, lammetjes die hun moeder volgen en springen; ze grazen, kijken rond, gaan liggen en slapen 's nachts.
    - Wereldkaart: meeuwen rond schepen en kust, dolfijnen, een walvis, trekvogels en een arend. Slagveld: cirkelende raven.
    - Keuzes van Claude: tik je vlak bij een dier, dan vliegt of loopt het weg (verandert niets aan het spel); in Rustige stad is alles weg behalve de kudde, die stilstaat. Geen nieuwsartikel (gevraagd).
    - Techniek: CLAUDE.md › Dieren en sfeer, Golven. Tests: `tests/wildlife.test.js`. Nagekeken op pc, gsm rechtop en liggend, overdag, avond en nacht, en in een oefenslag. Een echte gsm kon hier niet getest worden.

185. **Aan 8 groepen: geen melding meer bij elke tik** (gemeld 26/12 met een schermafdruk: "Ik krijg heel vaak de melding dat max groepen bereikt is bij bewegen van troepen").
    - Oorzaak: heel leger of alle van een soort gekozen, 8 groepen in het veld en nog soldaten thuis (pas getraind). Elke tik probeerde die als negende groep mee te sturen: de rest liep, zij niet, en telkens
      weer een melding. Hetzelfde bij het afsplitsen van een soort uit gemengde groepen.
    - Nu gaan groepen die naast elkaar staan samen als er plaats nodig is, zodat iedereen meekan (één soldaat eruit halen kan nog altijd). Staan ze te ver uit elkaar, dan komt de melding één keer, met wat je kan doen.
    - Dezelfde foutmelding stapelt niet meer op: ze wordt vernieuwd. Geen nieuwsartikel (bugfix). Techniek: CLAUDE.md › territory.js. Tests: `tests/game.test.js` ('aan het maximum').
186. **Belegwerkplaats al in het Brons** (gevraagd 27/12: "Zorg dat het belegwerk al gebouwd kan worden in bronzen tijd"): `BUILDINGS.workshop.age` en
    `UNITS.ram.age` = 2 (zonder ram was het gebouw nutteloos). Niveau 2 kan daardoor ook in het Brons, niveau 3 vraagt het IJzer. De katapult blijft
    IJzer (onderzoek in de Academie). Prijzen en tijden ongewijzigd. Bots bouwen ze nog altijd pas vanaf het IJzer (sparen eerst). Nieuws nr. 100.
187. **Logische wegen tussen alle steden** (gevraagd 27/12 met twee schermafdrukken: "Zorg dat er tussen de steden voldoende en logische paden zijn zonder uren omweg";
    daarna: "er is blijkbaar wel een pad, maar wordt gewoon niet standaard getoond?").
    - Oorzaak: elke stad kreeg enkel een weg naar haar twee dichtste buren. Waar er geen lag, liep een leger door het gras (de lijn leek dan een verborgen pad) of helemaal rond: op de lopende kaart liep
      Yamato-Griekenland voor 29% door het veld en Turken-Vikingen 35 tegels voor een afstand van 12.
    - Nu ligt er tussen elk paar steden een getekende weg zonder grote omweg (over een bergpas waar dat korter is) en blijven legers erop. Ook naar de kampen in de buurt van elke stad. Gemeten op 180
      willekeurige kaarten: paren die door het veld liepen van 29% naar 0%, omwegen van meer dan 25% van 11% naar 0,1%.
    - Enkel beeld: reistijden bleven gelijk (rechte lijn). Geen nieuwsartikel (gevraagd). Techniek: CLAUDE.md › Wegen op de wereldkaart. Tests: `tests/roads.test.js`.
188. **Muren kosten tijd** (gevraagd 27/12: "Laat het upgraden van muren ook wat tijd kosten. Dat zorgt er voor dat als je aangevallen bent geweest en je muren aangetast zijn, dat deze niet
    op 1 seconde terug herbouwd kunnen worden. Hoe hoger het level, hoe langer het duurt. Eerst voorstel doen"; voorstel goedgekeurd: "Ok, pas aan, geen artikel").
    - Een niveau verbeteren kostte al tijd (20 tot 131 min); wat meteen ging, was herstellen, muurstukken terugplaatsen en verplaatsen. Nieuwe tijden: zie §3 Muren en poorten.
    - Herstellen: `s.wallFix`, geleidelijk, even lang als dat niveau bouwen (6 rammen op muur 5: ±4 u 10, zonder rammen ±55 min). Muurstukken en poorten in een gat: rij `s.wq`. Knop
      **Bres dichten** zet alles in één keer in de rij, op de oude plaats (`s.rub` onthoudt wat er stond, 24 speluren). Herstellen en metselen bezetten geen bouwer (voorgelegd en goedgekeurd).
    - Keuzes van Claude: een poort in een muur die er staat blijft meteen klaar; een muur die verbeterd wordt en schade krijgt, is evenredig later klaar (anders was ze soms meteen weer
      heel); stukken in aanbouw betalen mee als je de muur verbetert; je kan een poort al plannen terwijl de ring nog gemetseld wordt.
    - Te zien: afgebakende stukken, een groeiende muur met stelling en metselaar, puin op de plek van de bres (ook in je stad), kaartjes in het muurpaneel, bij Bouwplaats en in Bouwadvies,
      en een melding als alles klaar is. Geen nieuwsartikel (gevraagd). Tests: `tests/wallwork.test.js`.
189. **Avondklok enkel tussen echte spelers** (gevraagd 28/12: "Rovers mogen 24/7 aangevallen worden, geen avondklok. Enkel klok tussen echte spelers"). Vervangt de keuze van punt 162.
    - De avondklok geldt waar een echte speler verdedigt: zijn stad, of de heuvelstad zolang er een speler koning is. Altijd aan te vallen: roverskampen, de Wachters, een lege heuvelstad, de
      Koninklijke Karavaan en de stad van een computerspeler.
    - Keuzes van Claude (gemeld): (1) de Wachters zijn een computer, dus ook 's nachts; wie de heuvelstad dan verovert, houdt ze tot 6 u zonder tegenaanval; (2) computerspelers vallen 's nachts
      nog altijd geen steden aan (nachtrust), roverskampen wel.
    - Nieuwsartikel nr. 101, tests in `tests/curfew.test.js`. Ook de scène in het filmpje (beide talen): 'kan niemand een aanval sturen' is uit de stem geknipt, op het kaartje staat nu
      'Spelers vallen elkaar dan niet aan. Rovers aanvallen mag altijd.' Nieuwe namen: `seizoen-2-doel` en `season-2-explained`.
190. **Hout en eten groeien terug** (gevraagd 28/12: "Eens die harvest is gedaan, komen ze nooit terug. Voor steen en goud logisch. Hout en eten mag nu en dan eens terug
    verschijnen. In de natuur komt dat ook gewoon terug. Online artikel met beetje humor").
    - Een bron die **helemaal** leeg is, komt terug op dezelfde plek met de volle voorraad: bessenstruiken na 24-48 speluren, eikenbos na 36-72 (toeval, elke keer anders). Goud en steen niet.
      Ook bronnen die al leeg waren (de tijd begint te lopen bij deze update). Dorpelingen gaan niet vanzelf terug. Keuze van Claude: hooguit ±3 dorpelingen op de akker waard, een meevaller.
    - Te zien: stronken met jonge eikjes of struiken zonder bessen die groter worden, een groene balk met de resterende tijd in 'Op pad in je gebied', en een melding in het spel als het zover is.
      Hulp aangepast, nieuwsartikel nr. 102 (met humor, gevraagd). Tests: 'bessenstruiken en eikenbos groeien terug, …' in `tests/game.test.js`.
191. **Main altijd up to date** (gevraagd 28/12: "Los dat conflict met main op in het script. Zorg dat main altijd up to date is").
    - Oorzaak: `promote.sh` cherry-pickte altijd de oorspronkelijke commits en sloeg merges over. Loste een sessie het conflict op met een merge, dan botsten dezelfde oude commits opnieuw, voor altijd. 6 van de
      10 mislukte pushes in december kwamen daardoor; enkel een force-push of een nieuwe branch hielp.
    - Nu: botst een commit, maar kent de branch main en is het opgelost, dan komt ze met een merge-commit op main. Ook wat enkel in een merge geschreven werd, komt mee. Schuift main op tijdens het pushen, dan probeert
      het opnieuw. Een conflict dat niemand oploste, laat main ongemoeid (de fout noemt nu ook het bestand). Wat op main ongedaan gemaakt werd, komt niet terug via een oudere branch.
    - Nagekeken op 28/12: al het werk van alle sessies staat op main. (Een sessie heeft vaak maar een stukje van de geschiedenis: eerst `git fetch --unshallow origin`, anders lijken honderden commits te ontbreken.)
    - De test 'op zee: dolfijnen en walvis' viel in 0,8% van de keren om en hield main dan tegen: de walvis kon echt tot op ondiep water zwemmen. Hij blijft nu in diep water (`SeaLife`).
192. **Een verloren aanval op een roverskamp telt mee** (gevraagd 28/12: "Als je nu verliest, behoudt het roversdorp al zijn troepen. … anders is je aanval voor niks geweest. Geen artikel").
    - Nagekeken in de echte database: de server trok de verliezen altijd al af (`hurt`; Mohammed versloeg 80 van de 182 rovers in kamp 31, en er stonden er nog 102). Maar het paneel ('Bezetting, vol kamp') en de
      voorspelling in het verzendvenster rekenden met het volle kamp, en na een zelf bestuurde slag ververste de kaart enkel bij het begin, niet bij het einde. Aan zijn kamp moest dus niets veranderd worden.
    - Nu: `/map` geeft `hurt` mee, het paneel toont '16 / 61' per soort en 'Verzwakt … nog 102 van de 182 rovers', de voorspelling rekent met wie er bij aankomst staat, het rapport zegt hoeveel rovers weg zijn.
      Iedereen ziet dat (vroeger moest je daarvoor verkennen). Aanvullen blijft geleidelijk, in 6 speluren vanaf de slag. Test in `tests/camps.test.js`.
193. **Het Koninklijke Bouwwerk vraagt veel meer** (gevraagd 28/12: "12000 van elke resource in deze fase van het spel is weinig. Doe ander voorstel, kijk naar wat spelers verdienen en hebben").
    - Gemeten in de echte database op dag 3: gemiddeld ±2.500 per uur en ±35.000 in voorraad per speler; 12.000 van elk = nog geen 5 uur werk van een clan. Voorgesteld: 30.000 met dubbele lading; de gebruiker koos
      **40.000 met dubbele lading** (±16 uur opbrengst). Enkel het getal verhogen kon niet: één karavaan tegelijk, ±3.000 per rit en ±85 minuten onderweg.
    - Ronde 1 was al aangekondigd met 12.000: eenmalige opdracht `bouwwerk-40000` (`resizeSite` in `quest.js`) past ze aan en de heraut zegt het in de chat van iedereen, met een melding (gevraagd). Ronde 4 rekent met
      dezelfde nieuwe regels (16 uur, hooguit 7 ritten).
    - De bouwplaats stond voor de ene clan 74 en voor de andere 96 minuten ver: `middle` nam de dichtste vrije plek bij het midden. Nu de eerlijkste plek daar vlakbij (`evenSpot`), ook voor de Slag om de Vallei.
    - Nieuwsartikel nr. 103. Tests: `tests/quests.test.js`.
194. **Thuisvoordeel in een live slag om een stad** (gevraagd 28/12: "het voordeel van manueel aanvallen is nu iets te sterk … maar het mag ook niet overdreven sterk zijn", en daarna: een aanvaller mag met slim spelen
    een iets beter resultaat halen, maar wie 40% te zwak is, hoort niet te winnen en zeker niet met de helft van zijn troepen; ook zelf verdedigen moet lonen).
    - Aanleiding: een aanvaller (±3.000 aanval tegen ±4.200 verdediging, 104 tegen 106 soldaten) won live met 50 doden; automatisch verloor hij alles.
    - Oorzaken: de berekening telt dorpelingen en stadscentrum mee, de live slag niet; en live wint de grootste groep goedkoop (wie wankelt, doet bijna geen schade meer en vlucht). In het open veld is er geen voordeel
      voor de aanvaller (72 slagen: omslagpunt 1,05), dus daar is niets veranderd.
    - Gebouwd: `FB.home` 1,2, `FB.homeRout` 15, `FB.grit` 3 (wortel). Enkel meer schade voor de verdediger (zonder felheid) maakte winnen zeldzamer, maar niet duurder.
    - Gemeten (computer tegen computer, 132 slagen om de echte steden met muur 0-5, legers als deel van wat automatisch net wint): aanvaller wint met 0,7 x: 39% → 13%, met 0,85 x: 37%, met 1,0 x: 85% → 61%, met 1,2 x: 81%.
      Verlies van een winnende aanvaller met 1,2 x: ±31% → 47% (automatisch 76%); een winnende verdediger 45-52% (automatisch 59-78%).
    - `WHY` (command.js) zegt nu 'een derde minder' in plaats van 'half zoveel'. Ook in het filmpje (zin `b2`, ondertitel en balkje, Nederlands en Engels): nieuwe namen `seizoen-2-overzicht` en `season-2-overview` (zie `scripts/film/README.md` › Eén zin vervangen).
    - De oefenslag bleef 30 tegen 30, met een iets sterkere samenstelling voor de aanvaller (computer wint 6 op 10). Nieuwsartikel nr. 104.

195. **Op bezoek in het dorp van je clanleden** (gevraagd 28/12: "Zorg dat je het dorp van je Clanmates kan bezoeken en bekijken").
    - Knop **Bezoeken** bij elk clanlid in het Team-venster en **Dorp bezoeken** op de wereldkaart. Je ziet zijn echte dorp van dat moment (zijn volk, dorpelingen, soldaten thuis, muren, bouwwerven, zijn gebied zoals hij het
      verkende); tik op een gebouw = niveau en hoe ver jij staat. Paneel: voorraad, leger thuis, in aanbouw, troepen/karavaan/bericht sturen, andere dorpen. Balk onderaan: vorige, volgende, Naar mijn stad.
    - Enkel kijken, enkel je eigen clan. Het toont niet meer dan het Team-venster al deed (voorraad en troepen), plus hoe het dorp ligt. Niet: wachtrijen, onderzoek, logboek of wanneer de volgende overval komt.
    - Nagekeken op 1440×900, 390×844 en 915×412: openen via Team en kaart, gebouw kiezen, volgende dorp, vernieuwen als een bouw klaar is, en terug naar huis als hij van clan wisselt. Nieuwsartikel nr. 105. Zie CLAUDE.md.
196. **Alle clanuitdagingen 2 dagen later** (gevraagd 29/12). Eenmalige opdracht `uitdagingen-2-dagen-later` (`delayQuests` in `quest.js`), enkele uren voor ronde 1 zou beginnen; er was nog niets geleverd.
    - Nieuwe data (Belgische tijd): ronde 1 do 31/12 18 u, 2 za 2/1 20 u, 3 ma 4/1 10 u, 4 do 7/1 18 u, 5 za 9/1 20 u, 6 ma 11/1 10 u. Ronde 1 houdt haar plek en haar 40.000; de andere worden ook 2 dagen later
      aangekondigd en opgemeten. De heraut zegt het in de chat van iedereen, met een melding; geen apart nieuwsartikel (nr. 103 kreeg de nieuwe datum).
    - De uitleg op het buffbord en in de hulp leest de dagen nu uit de rondes zelf (`questRulesHtml(rounds)`) in plaats van vast dinsdag, donderdag en zaterdag. Het uitlegfilmpje zegt nog wel die vaste dagen.
197. **Accounts die blijven en titels om te dragen** (gevraagd 29/12: "Iedereen heeft 1 login/account die doorheen de seizoenen blijven bestaan. De spelers kunnen titels verdienen op basis van prestaties/badges, alsook door titels die ze
    verdienen op basis van seizoen afsluit … kiezen welke titel ze gebruiken zodat andere spelers hen zien met de titel op de kaart", bv. INSJALLAH / Mohammed - de onvermoeibare). Techniek: zie CLAUDE.md, Accounts en titels.
    - Aanleiding: de titels van het seizoen van december 2026 (afgesloten 21/12) zijn **verloren**: ze werden enkel getoond op het eindscherm en `players.stats` werd op 22/12 gewist. De database terugzetten (Time Travel) wou de gebruiker niet,
      en in een herstelpunt kijken zonder terug te zetten kan bij Cloudflare niet. Enkel de speeltijden van 18/12 zijn nog gekend. Vindt iemand een schermafbeelding, geef de titels dan met 'Titel geven' in het beheer.
    - "Momenteel niets veranderen aan login namen of display names": in de lopende wereld heet iedereen nog zoals hij inschreef; login = die naam. Van naam veranderen kan pas bij het volgende seizoen.
    - 55 titels: 39 door prestaties (de vijf voorbeelden van de gebruiker: De Ongeschondene, Het Kanonnenvoer, De Onruststoker, De Leenheer, De Overheerser) en 16 op het einde van een seizoen (de 14 van het seizoensoverzicht, De Kampioen, De Veteraan).
    - Keuzes van Claude: tellers lopen over alle seizoenen samen; De Ongeschondene vraagt minstens 5 verslagen verdedigers en Het Kanonnenvoer minstens 10 soldaten (anders te makkelijk); titels tellen enkel tegen echte spelers van de andere clan
      (Het Kanonnenvoer en De Strateeg ook tegen rovers); wat al verdiend was in dit seizoen, komt er alsnog bij (eenmalig uit de rapporten).
    - Nagekeken op 1440×900, 390×844 en 915×412 met een lokale D1: titels kiezen, kaart, ranglijst, seizoen afsluiten, nieuwe wereld en opnieuw instappen met een andere naam. Nieuwsartikel nr. 106.
198. **Ruilgeschiedenis van de markt** (gevraagd 29/12, na de vraag of een speler per ongeluk veel goud naar voedsel had gewisseld: dat was nergens na te kijken).
    - Elke stad onthoudt haar laatste 30 ruilen met de handelaars: tijdstip, gegeven, gekregen, en wat verloren ging omdat de opslag vol was. In het marktpaneel onder de ruilknop ('Je laatste ruilen'), en voor de
      spelleider in `/admin.html` › Ruilgeschiedenis (een deel van de naam volstaat). Clanleden en andere spelers zien het niet. Ruilen van voor deze update zijn er niet bij. Nieuwsartikel nr. 107.
    - Ook voorgesteld, maar niet gebouwd (de gebruiker vroeg enkel de geschiedenis): een bevestiging vragen bij een grote ruil.
    - Daarna gevraagd: de voorraad van die speler rechtzetten (+30.000 goud, −5.000 voedsel, geen nieuwsartikel). Eenmalige opdracht `voorraad-2912` (`res` in `ONE_OFF`, `fixRes` in `relocate.js`), door de cron-worker.
199. **Legendarische titels, en geen Judas meer** (gevraagd 29/12: "Judas is niet mogelijk, verraad niet in het spel. Voeg nog legendary titels toe die heel uitzonderlijk of moeilijk zijn. Deze zien er goudachtig uit qua kleur. Geen artikel").
    - De Judas is weg, ook als kaart in het seizoensoverzicht (de teller `betray` blijft bestaan voor een wereld zonder vaste clans). In artikel nr. 106 enkel het aantal aangepast; geen nieuw artikel.
    - 14 legendarische titels (samen nu 68): De Onsterfelijke, De Onbreekbare, De Godendoder, De Koning der Dieven, De Keizer, De Grootmaarschalk, De Doodsengel, De Heer der Relikwieën, De Bouwer van de Eeuwigheid, De Onoverwinnelijke,
      De Onaantastbare, De Allesheerser, De Stichter van een Dynastie en De Levende Legende.
    - Nagerekend (automatische slag): een aanval zonder verlies lukt tegen 25 schutters enkel met ±200 ridders, 4 priesters en een smidse op niveau 5; een verdediging zonder verlies tegen 50 speerdragers enkel met een vol leger achter een volledige muur.

199. **Kerstverhaal: de ontvoering van de Kerstman** (idee en pull request van medespeler DhollanderJonas, 29/12). Spelregels en open keuzes: `docs/kerstverhaal.md`. Techniek: CLAUDE.md, Kerstverhaal.
    - Drie hoofdstukken per clan (cadeaus, rendieren, de schuilplaats met een slot per clanlid) en acht verzamelstukken voor in de stad. Staat **uit** tot de beheerder het aanzet in `/admin.html`.
    - Introfilmpje `kerstman-ontvoerd` (1 min) en slotfilmpje `kerstman-bevrijd` (29 s), zonder stem en met eigen muziek, opgenomen op een Mac zonder Playwright of ffmpeg: `scripts/film/README.md`, Kerstfilmpje. Nieuwsartikel nr. 108. Tests: `tests/xmas.test.js`.
    - **Rustig uit te spelen** (gevraagd 29/12: "dat het event een tijdje duurt zodat spelers dit op gemak kunnen uitspelen zonder dat ze andere events van buffs moeten laten vallen"): 14 dagen in plaats van 6 (19 was te lang), hoofdstuk 1 en 2 hooguit 2 en 3 dagen,
      nooit echte verliezen (schuilplaats: `XMAS.camp.back` = 1; rendier: `painless`/`mended` in `sim.js`), nieuwsartikel pas zichtbaar als het verhaal aanstaat (`xmas: true`, `newsOptions`), en een clanuitdaging of heuvelstad gaat voor in de balk bovenaan (`xmasFirst`).

200. **Nieuws opende niet bij sommige spelers** (gemeld 29/12 met een schermafbeelding: "undefined is not an object (evaluating 'f.other')"; uitdrukkelijk **geen nieuwsartikel**).
    - Oorzaak: na de update met het kerstfilmpje draaide hun gsm nog oude scripts uit de cache, met een verse `updates.js` die een filmpje noemt dat de oude `films.js` niet kent. Eén fout hield het hele
      nieuws tegen, en `checkBuild` merkte niets omdat `version.txt` bij de start al nieuw was. Nagespeeld in Chromium.
    - Nu: een onbekend filmpje wordt een zin met een link om te herladen, het spel vergelijkt met zijn eigen versie (`build.js`, zie §6), het verborgen kerstartikel blijft verborgen voor oude code
      (`xmasOn` begint op `false`), en als het nieuws toch niet laadt, staat er een gewone zin in plaats van een technische fout. Tests: `tests/updates.test.js`.
201. **Geen dubbele aanval meer** (gemeld 29/12: janitsaar en boogschutter schieten "maar ze doen ook altijd een rare beweging waar ze naar voor springen en dan terug naar achter",
     idem de speer; "check voor alle troepen"). Bij elke slag schoof de hele figuur nog eens naar voren en terug, een restant van voor de aanvalsbewegingen: in je gebied bij iedereen (`drawFighter`),
     in een live slag bij wie van dichtbij vecht (`drawUnit`). Weg. Daarnaast staken troepen in je gebied per slag twee keer: de beweging duurde `rate`, de volgende slag valt pas na `rate` x
     `FIELD.fightPace`; nu wachten ze in de aanslag en halen ze pas vlak voor de slag uit (`attackPhase` in `figures.js`). Schutters laten los op het moment dat hun pijl vertrekt (`SHOT_MS`).
     Verkenner en edelman (zwaard), priester (staf) en stenenwerper (werparm) hadden geen eigen aanval en kregen er een. Enkel beeld. Tests: `tests/attackanim.test.js`.
202. **Weer 'De server is even overbelast': het gebied rond een stad werd te vaak uitgerekend** (gemeld 29/12, twee keer op een avond: "Ga oorzaak na", "Ga opnieuw na en los oorzaak op").
     - Nagekeken: geen storing bij Cloudflare, geen live slag, geen achterstand, cron draaide. De echte wereld (alleen lezen via de D1-API, zonder wachtwoorden, sessies en privéberichten) nagespeeld in
       `node:sqlite`, elk verzoek in een vers proces (`--single-threaded`): de meeste ±7 ms, maar een speler met dorpelingen bij een bron 17-20 ms bij élk verzoek (peilen, ruilen, …), idem het Team-venster van
       zijn clan. Reden: `nextWildEvent` → `depositById` → `territory()` = alle 2116 tegels (±12 ms). Sinds die middag ook de nieuwe titel De Ontdekkingsreiziger: vanaf 80% verkend berekende `/state` elke
       20 s het hele zicht (`exploredNow`, tot 21 ms) tot de titel er was (95%); drie spelers zaten daar tussenin. Ook gekochte grond (`clearedSet`) en elk bevel in het gebied (`blockGrid`).
       Een POST wordt niet vanzelf herhaald, dus daar zag je de melding meteen.
     - Opgelost, met exact dezelfde uitkomst (1500 gebieden, 3,2 miljoen tegels, 39.000 vergelijkingen van routes, kapbare bomen, bouwplaatsen en zicht): `territory()` rekent tegels en bomen pas uit als iemand ze
       vraagt, `tileAt`/`waterAt` = één tegel, `blockGrid`/`blockedAt` kijkt per tegel, `known` in `doFieldOrder` kijkt eerst in wat bewaard is, de titel telt enkel wat bewaard is, `/visit` sorteert in SQL.
       Koud gemeten (ms, oud → nieuw): `/state` 17-21 → 7-8, `/team` 17 → 8, ruilen 15 → 6, verplaatsen 16 → 6, grond kopen 16 → 6, troepen sturen 20 → 9 (een heel leger ver weg 23 → 12).
     - Foutcijfers van Cloudflare (1102) blijven onzichtbaar vanuit een sessie: de oorzaak is gemeten, niet afgelezen. Wat zwaar blijft: het slagveld opbouwen (koud ±54 ms, zie §132; die peiling probeert het opnieuw).
       Tests: `tests/cputime.test.js`.

203. **Opnieuw naar de performantie gekeken** (gevraagd 30/12: "Check opnieuw naar performantie. Hoe zit server belasting nu"; geen nieuwsartikel, spelers merken er enkel minder kans op een foutmelding van).
     - Belasting (echte wereld, dag 4, 8 spelers, alleen lezen; geschat uit speeltijd, `towns.version` en `rows_read` per vraag): een peiling leest ±75 rijen en schrijft er hooguit 1, de cron in rust ±46 per minuut.
       Per dag ±10% van de verzoeken, < 10% van de gelezen en < 20% van de geschreven rijen van het gratis plan. Cron op tijd, geen achterstand, geen 'dood' kamp (97 verslagen, 97 nieuwe): zware verzoeken werden dus
       niet halverwege afgekapt. Enkel rekentijd is krap.
     - Drie zware stukken gevonden en opgelost, met dezelfde uitkomst (60.000 wegen, 1.400 plekken, 126 slagen van 65.000 tikken vergeleken met de oude code). Koud gemeten, om en om (ms, oud → nieuw):
       een roverskamp verslagen 37 → 12-15 en in de cron 36 → 8 (`spawnCamp` rekende heel de wereldkaart uit; nu `lazyTerrain` + `pickTile`: willekeurig prikken, elke plek evenveel kans);
       peiling van wie groepen naar huis stuurde 12 → 9, Team-venster 14 → 10, bezoek 11 → 7 (`revealSegment`: elke tegel één keer, al ontdekte tegels overslaan);
       live slagveld opbouwen 46 → 22 (`labels` pas op vraag en vlakker geschreven, enkel de tegels van het slagveld in plaats van het hele gebied).
     - Wat overblijft: aankomst bij een stad ±15 ms (allemaal opstartwerk, geen enkele zware plek), gewone peiling ±7-9, een slagveld ±22 (die peiling probeert het vanzelf opnieuw).
       Meten: om en om oud/nieuw (`git worktree` van `origin/main`), elk verzoek in een vers proces, mediaan van 7-9: na elkaar meten gaf 1-2 ms ruis. Tests: `tests/cputime.test.js`.

204. **Live slag bewoog in stoten** (gemeld 30/12 door Mohammed na een zelf bestuurde aanval op rovers: "veel meer laggy dan gewoonlijk … Het bewoog in stoten, niet vloeiend"; geen nieuwsartikel).
     - Oorzaak: de klok van het spel (`app.now()`). Die werd bij het opstarten gelijkgezet op het moment van **verwerken**, dus pas na de scripts en de 3D-beelden (tot 2,5 s na het antwoord), en een fout onder 1,5 s bleef
       staan tot de volgende herlading. Liep ze meer dan ±0,8 s achter, dan was de server (die 0,7 s achterloopt) verder dan het scherm: elke peiling (0,6 s) een ruk vooruit, daarna stilstand. Zo oud als het spel, maar enkel
       na een trage start, vandaar 'meer dan gewoonlijk'. In zijn slag (nr. 2, bewaarde stand): zijn scherm liep ±1,4 s achter op zijn gsm; bij de andere speler van die ochtend ±0,4 s.
     - Nagespeeld met hetzelfde kamp en leger: klok 0,05 s achter = 0 correcties; 0,95 s = bij elke peiling, tot 0,8 tegel; 1,25 s = tot 2 tegels. De server haalde al zijn peilingen en de code werd sinds 24/12 niet trager (vier versies gemeten).
     - Opgelost: `syncClock` (`api.js`) bij elk antwoord met `now`, met het tijdstip van aankomst (ook voor de vroege vraag in `index.html`). Ook gevonden en opgelost: haalde een peiling een bevel in, dan was dat bevel
       even weg en versprong heel het leger (`rev` in `publicBattle`); elke peiling rekende slagveld en tien tikken opnieuw (nu enkel als de server iets anders zegt: `agrees`, 2,8 → 0,1 ms op een pc); de kerstsneeuw en het
       bakken van de wereldkaart liepen onder het slagveld door.
     - Ruiters die in het gevecht achter een vluchter aanzaten, stapten en stopten om de tik: opgelost in punt 205. Tests: `tests/battleclock.test.js`.

205. **Ruiters haperen niet meer in de achtervolging** (gevraagd 30/12: "Los ook het haperen van de ruiters op"; geen nieuwsartikel).
     - Oorzaak: een ruiter (0,16-0,24 tegel per tik) is sneller dan wie vlucht (0,13). Zodra hij binnen bereik was, stond hij stil; de volgende tik was het doelwit te ver en deed hij een volle stap, tot 5 keer per seconde.
       Nu loopt hij even snel mee en slaat hij ondertussen, en wie aankomt, loopt door tot zijn gewone afstand (`keepUp`, `u.gs` in `fieldbattle.js`; geldt voor iedereen die van dichtbij vecht).
     - Ook: in het gedrang duwen soldaten elkaar traag opzij, net op de grens waar het beeld hen laat stappen; ze wisselden telkens tussen stappen en slaan. Wie zelf geen stap zet, staat nu (`still` in `motion.js`).
     - Gemeten (tikken stil tussen twee stappen): ridder 5,3 → 1,6%, lichte ruiter 5,6 → 1,6%, kameel 6,9 → 1,5%, strijdwagen 9,1 → 2,0%, verkenner 12,8 → 0,9%. Balans gelijk: 80 bijna gelijke slagen (veld en stad), 39 tegen 39 keer
       gewonnen door de aanvaller, wat er overblijft verschilt 1-3%. `CAL.v` = 9 (replays rekenen hun kalibratie één keer opnieuw). Tests: `tests/chase.test.js`.

206. **Kerstdorpen van de kaart** (gevraagd 30/12: "Haal dorpen van kerstman weg, het evenement is door iedereen afgerond. Iedereen behoudt wel zijn cadeaus"; geen nieuwsartikel).
     - Vooraf nagekeken in de echte wereld (alleen lezen): beide clans `done`, alle 8 spelers hebben hun geschenk en zetten het al in hun stad, geen legers of slagen meer bij een schuilplaats.
     - Eenmalige opdracht `kerstdorpen-weg-3012` (`hideouts` in `ONE_OFF`, `clearHideouts` in `xmas.js`): wist enkel de plek (`x`, `y`) van clans die klaar zijn. De steden blijven onaangeroerd.
       Bewust niet `stopXmas`: dan verdwijnen ook het nieuwsartikel en het verhaal. De sneeuw stopt vanzelf, 48 u na de bevrijding. Tests: `tests/xmas.test.js`.

207. **'Juken' tegen wild en barbaren** (gevraagd 30/12: "Bv als je iemand stuurt met boog, moet je kunnen schieten, beetje weglopen voor afstand te bewaren, terug schieten … Troepen met Melee kunnen hetzelfde doen,
     maar komen in aanvals range … Dus niet zoals het nu is dat … het gevecht altijd vanaf 0 terug begint … Als er langer dan 5 minuten geen aanval meer binnen komt, komen de levens van de vijand terug. Bewaar de cloudflare limieten").
     - Vroeger lag een gevecht bij het begin al vast (`runFight`, zonder plaatsen) en wiste elk nieuw bevel het. Nu een echte simulatie met plaatsen (`skirmish.js` herschreven, `SKIRMISH` in `rules.js`), nieuwsartikel 109, hulptekst, tip bij de eerste twee gevechten.
     - Gekozen: gesneuvelde barbaren blijven weg (zoals vroeger), enkel de wonden genezen na 5 min; een klap ontwijken kan enkel een schutter; na een bevel om weg te lopen blijven ze daar staan en schieten ze vanzelf op wie dichtbij komt;
       een tik tijdens een gevecht is altijd een bevel (ook op een gebouw of een wandelaar), behalve op je eigen mannetjes en het stadscentrum (naar huis).
     - Balans gemeten tegen het oude gevecht: zonder sturen ongeveer dezelfde uitkomst (2 speerdragers winnen van een dier, 8 zwaardvechters van een kamp met 12). Met sturen: 4 boogschutters winnen van 8-12 barbaren (vroeger kansloos), 1 boogschutter van een dier
       zolang hij binnen ±0,6 s reageert.
     - Rekentijd (Node, zonder SQLite): warm bevel 2-6 ms, seintje 1,4-3 ms, peiling tijdens een gevecht 0,7-1 ms; koud (eerste verzoek ooit) 5-9 ms voor een peiling (vroeger 11-25) en 13-19 ms voor een bevel of seintje (vroeger 7-13).
       Verzoeken: hooguit een per 2,5 s terwijl je klikt, anders een per 3-6 s zolang het gevecht duurt. Met 250 ms vertraging nooit een verschil of een sprong tussen browser en server.
     - Een cronbeurt kon door meldingen over overvallen en de botcontrole aan 47-50 databasevragen geraken: boven 34 wachten die een minuut (`notifyAll`, `cronTick`).

208. **'this.mark is not a function' en een slag die op 'Voorbij' bleef staan** (gemeld 30/12, live slag tegen rovers op een gsm; geen nieuwsartikel).
     - Oorzaak van allebei: punt 'Live slag vloeiend' van dezelfde dag gaf `BattleView` een functie `mark()`, maar `this.mark` bestond al als de plek van je laatste tik. Na de eerste tik op het slagveld was de functie weg en
       mislukte elk antwoord van de server: je bevelen kwamen wel aan, maar de stand van de server (ook bevelen van een tegenstander) en de uitslag niet. De slag zelf, buit en rapport klopten altijd. De tik heet nu `tapAt`.
     - Ook dicht gemaakt: `apply` toont de uitslag altijd (`finish`), ook als de laatste stand niets nieuws zegt of een fout geeft; staat de slag op voorbij maar rekent de server de uitslag nog uit (`pending`, `claimBattle`), dan blijft de browser
       vragen en verwijst hij na 10 s naar de rapporten (`showNoResult`). Een gewonnen kamp zegt nu 'Het kamp is verslagen'.
     - Tests: `tests/battleend.test.js` (tikken tot en met het eindscherm, en geen enkele klasse in de browser mag een eigen functie overschrijven). Nagespeeld in Chromium (Pixel 7): vroeger 196 fouten en geen eindscherm, nu 0 en wel.

209. **Mail van Cloudflare 'Workers CPU limit exceeded' (100+ in 24 uur): zelf bestuurde slagen lichter** (gevraagd 30/12: "Maak de zelf bestuurde slagen alvast lichter zonder het spel of speelervaring te beïnvloeden"; geen nieuwsartikel,
     er is niets van te zien).
     - Oorzaak zoeken: de mail geldt voor heel het account (er staan nog twee andere apps op) en het token van een sessie mag de foutcijfers niet lezen. Nagemeten met de echte wereld: per zelf bestuurde slag gingen 3-5 peilingen over 10 ms en
       een tiental tussen 7 en 10 (13 slagen in die 24 uur); daarnaast wat gisteravond en vanochtend al opgelost werd (punten 202 en 203).
     - De motor doet minder werk per tik: een kamp en een stad ±de helft (ms per 6 tikken zonder vertaalde code: 6,1 → 4,0-4,7 en 3,6 → 1,9; in een rustig kamp 1,2 → 0,4 per tik). Zwaarst waren: elke soldaat die eerst de hoogte van elke vijand
       nakeek en dan pas de afstand (`pickEnemy`), heel het raster aflopen voor elke route naar een muur (`nearestLab`), de samenhang van het raster bij elke peiling opnieuw (`navBase`), en de lijsten van wie leeft bij elke tik (`roll`).
       Exact dezelfde uitkomst: 156 willekeurige slagen (stad, kamp, open veld, bevelen van beide kanten; ±150.000 tikken) en 16 replays met hun kalibratie, elke stand letterlijk vergeleken. `FB.v` en `CAL.v` bleven dus gelijk.
     - Per verzoek minder ineens: peilen om de 0,4 s in plaats van 0,6 (4 tikken), kleine happen op een pas gestarte server (`serverTicks`), opwarmen tijdens de opstelling (`warmUp`), en de uitslag in een eigen verzoek (`tickBattle`).
     - Gemeten, hele slag vanaf een pas gestarte server (ms, oud → nieuw): zwaarste peiling kamp 13-15 → 6,5-8, stad 16-17 → 7-10; peilingen boven 10 ms: kamp 3-4 → 0, stad 1 → 0 (enkel de uitslag zelf nog ±15-20, één keer). In Chromium
       (pc en Pixel 7): alle 225 peilingen op de pc eens met de server, geen enkele correctie, uitslag even snel als vroeger.
     - Wat zwaar bleef: het slagveld opbouwen (kamp ±17, stad ±33, één keer per slag; intussen gesplitst, zie punt 211). Niet gedaan: opwarmen bij het opstarten van de worker (Cloudflare
       zegt niet of die tijd bij het eerste verzoek geteld wordt). Workers Paid ($5) blijft de definitieve oplossing: uitgavenlimiet onder Billing › Spend Management (dekt D1 niet), PayPal kan pas weg na opzeggen.
     - Tests: `tests/battlecpu.test.js`, `tests/battlestart.test.js`.
210. **Titels per volk** (gevraagd 30/12: "Voorzie ook nog titels die eigen zijn aan het volk dat de speler speelt om ieder kans te geven op unieke titels"). Techniek: zie CLAUDE.md, Accounts en titels.
     - Vier per volk (32, samen nu 100 titels): 25 dieren van het eigen wild doden, een leger van de eigen elite (60 bevolking), een slag tegen een andere speler winnen met minstens de helft elite, en het eigen wereldwonder op niveau 3.
       Voor elk volk even zwaar (elite telt per plaats in de bevolking, dus een olifant voor 3). Bv. De Jager van Nara, De Daimyo, De Shogun en De Meester van de Pagode voor Yamato.
     - Keuze van Claude: niets met de oude rivalen, want die kunnen in dezelfde clan zitten. De jacht telt vanaf de update; slagen van eerder in het seizoen tellen wel mee (eenmalig uit de rapporten, `titels-uit-rapporten-2`).
     - Rekentijd: het nakijken kost 0,05 ms per peiling (koud ±0,2 ms extra). Geen nieuwsartikel (de vorige vraag over titels zei "Geen artikel").
     - Nagekeken op 1440×900, 390×844 en 915×412: eigen volk bovenaan met hoe ver je bent, andere volkeren in uitklaplijsten.

211. **Een slagveld opbouwen in stappen** (gevraagd 30/12: "Kan je het opbouwen van een slagveld niet wat langer laten duren naar bv 10 seconden zodat de load per seconde minder zwaar is?"; geen nieuwsartikel).
     - Cloudflare telt de rekentijd per **verzoek**, niet per seconde: langer wachten helpt niet, knippen wel. `createBattle` is nu een reeks stappen (`buildStep`: raster per 14 rijen, muren, opstelplaats, troepen, beide opstellingen); de server doet er
       een paar per peiling en bewaart de tussenstand in de slag. Duurt ±1-2 s in plaats van één zware vraag; de speler ziet een balk met een percentage. Tien seconden hoeft niet: meer dan zes verzoeken levert niets meer op.
     - Gemeten (ms, pas gestarte server, zwaarste verzoek, oud → nieuw): kamp 17 → 7, stad 36 → 20. Die 20 is enkel nog het eerste verzoek bij een verdediger die al uren weg is en groepen in zijn gebied had (de stad bijrekenen, `advance`); de rest ≤ 6.
       De stad in schijven bijrekenen gaf maar 4 ms winst (de zware momenten vallen samen) en is er weer uit.
     - Wie tijdens het opbouwen voor de computer kiest, krijgt gewoon de automatische slag; gaat het spel dicht, dan maakt de cron het in één keer af (zoals vroeger). 1500 slagvelden vergeleken met de oude code: gelijk. Tests: `tests/battlestart.test.js`, `tests/battlecpu.test.js`.

212. **Gebouwen op mensenmaat** (gevraagd 31/12 met een foto van het Turkse gildehuis: "Dit is niet oké. Check alle gebouwen van alle volkeren. De npc's en kamelen komen gewoon met hoofd boven het gebouw uit. De ratio is niet realistisch").
     - Gemeten: het zat niet in één gebouw. De meeste deuren waren ±0,25 tegel hoog, een mens 0,46. Kamelen en paarden staken boven muren en daken uit, kramen hingen op borsthoogte.
     - Twee stappen (keuze van Claude): mensen en dieren 16% kleiner (`MAN`), en bij elk gebouw het gelijkvloers hoger tot een mens door de deur kan en rechtop onder luifel en kraam staat (`storey.js`, automatisch; techniek in CLAUDE.md, Mensenmaat).
       Daken, koepels en verdiepingen houden hun vorm. De voet, de plaats op de kaart en de spelregels veranderen niet.
     - Met de hand bijgewerkt: silo's en hutje op de Egyptische en Babylonische akker, Babylonische opslagplaats, Turkse stal niveau 2, nok van het Japanse schilddak (stak voorbij het dak).
     - Nagekeken: bladen van alle 20 soorten x alle niveaus x 8 volkeren en de gewone stijl, alle poorten met een mens en een ruiter erbij (die klopten al), en in het spel een Turkse stad op gsm en pc, oefenslag (aanval en verdediging) en de wereldkaart.
     - Een toestel maakt de beelden van zijn gebouwen één keer opnieuw (±20% meer rekenwerk per beeld, want de muren zijn hoger). Nieuwsartikel nr. 110.
213. **Bouwwerk: één karavaan per 8 uur** (gevraagd 31/12: "Er moet een gewoonlijke wachttijd zoals anders zijn"; uitdrukkelijk geen nieuwsartikel).
     - Tot dan mocht er één tegelijk onderweg zijn en kon de volgende meteen na de aankomst (±85 minuten) weg. Nu dezelfde `MARKET.tradeGapMs` als naar een speler, geteld vanaf het vertrek (`siteWait` in `rules.js`).
     - Ronde 1 liep net 20 minuten, met vijf karavanen op weg. Daarom staat het vertrek in de mars zelf en na de aankomst in `data.sent` van de ronde: wie al gestuurd had, wacht even lang als wie later stuurt.
     - Een speler kan nu hooguit 4 keer vertrekken (0, 8, 16 en 24 uur na het begin). `QUEST.site.trips` ging mee van 7 naar 4 (keuze van Claude): anders vraagt ronde 4 meer dan een clan kan brengen. Ronde 1 blijft 40.000 van elke grondstof.
     - De aanval op de Koninklijke Karavaan (rondes 3 en 6) heeft geen wachttijd, zoals elke andere aanval.
214. **Grote nakijkbeurt: 1-5, 7-9 en 11-21 van de lijst** (gevraagd 1/1, na een volledige analyse: "Los alles op behalve: 6 10 … Nuttige nieuwe functies nog niets doen voorlopig. Ook zie foto van live veldslag, veld om troepen te
     plaatsen is te klein. Bij veel troepen zijn de troepen te dicht bijeen. Er moet meer plek voorzien worden"). Bewust **niet** gedaan: voorraad verstoppen door training te annuleren (6), de repo privé maken (10), nieuwe functies.
     - **Opstelplaats**: kamp 59 → 242 tegels, stad 160 → 255, open veld gelijk. Regimenten door elkaar: 28% → 1% (kamp), 7% → 1% (stad). Balans computer tegen computer: kamp 18 → 20 van 36, stad 29 → 28 van 36.
       De eerste versie schoof de slagorde bij een stad opzij: aanvallers zonder ram wonnen dan 35% in plaats van 21%. Nu 24%. Drie testgrenzen gingen mee: `homebattle` (12 richtingen, hooguit 3 winst), `wallimpact` (12, hooguit 5) en
       de katapultbres in `game.test.js` (< 65 s, was 60).
     - **Troepen en grondstoffen kwijt of dubbel**: brak de server af tussen 'stad bewaren' en 'mars schrijven', dan verdween of verdubbelde een leger. Nu alles samen (`atomic.js`). De test breekt elk verzoek na elke vraag af.
     - **Regels gelijkgetrokken**: het monument raakt ook in een live slag beschadigd (`monumentHit`), hoefijzers tellen ook op de terugweg, een onbekend gebouw of onderzoek geeft een nette melding, soldaten staan niet meer in het water
       (`lakeField`: de waterlijn ligt op de tegelrand).
     - **Aanmelden**: zie 'Aanmelden' in CLAUDE.md. Van de 737 sessies in de echte database waren er 705 verlopen. 'Speel je nog?' pas na 60 minuten (was 30).
     - **Bevelen van de tegenstander**: `publicBattle` geeft enkel wat binnen `FB.lead` ingaat. Die 0,2 s blijft nodig, anders springen de soldaten.
     - **Sneller**: bundel (78 bestanden van 1,28 MB → 3 van 0,6 MB), 3D-beelden vooraf (gebouwen, muren en bomen na ±4 s in plaats van > 20 s op een nieuw toestel), `/state` van 17 naar 6 databasevragen (2,8 → 1,6 ms).
     - **Buitenstaanders en de daglimiet** (11): 100.000 verzoeken per dag geldt voor heel het account, en elk verzoek naar `/api/` telt, ook een geweigerd. Op een `pages.dev`-adres kan je niets ervoor zetten; enkel een eigen domein laat
       een (gratis) regel van Cloudflare toe. Statische bestanden tellen niet mee.
     - Oude database `rijken-db` (13): 11 spelers, 392 berichten, 184 privéberichten, niets had ze nog nodig. Voorgelegd aan de gebruiker en na een ja **gewist op 1/1** (kan niet ongedaan gemaakt worden).
215. **Karavaan: zien hoeveel er mee kan** (gevraagd 1/1 met een foto van het venster: "Ik lijk niet te kunnen zien hoeveel ik nu effectief kan sturen?"; kleine verbetering, geen nieuwsartikel).
     - Het maximum stond enkel in de grijze uitleg, en onderaan stond 'Totaal 0' zonder dat maximum. Nu staat boven de grondstoffen 'Lading 0 van 9.600 · nog 9.600 vrij' met een balkje dat meetelt (`cargoHtml`, `cargoBox`), en per
       grondstof een knop **max** (`sendmax`: zoveel als er nog bij kan). Te vol of leeg = Vertrekken staat uit. Ook in het venster van het Koninklijke Bouwwerk.
     - Wat de ontvanger niet kan opslaan, gaat verloren (`addResources`); de verzender ziet dat vooraf niet.
216. **Slag om de Vallei: geheim leger en de bevelhebber vooraf kiezen** (gevraagd 2/1, op de dag van de eerste: "zorg dat andere clan niet ziet hoeveel troepen je hebt gestuurd. Alsook, laat de beslissing nu al gebeuren wie de aanval [gaat] leiden").
     - `questPublic` gaf het aantal soldaten van beide clans. Nu enkel dat van de eigen clan. De punten verrieden het ook: `townScore` telt enkel wie thuis is (in de test zakte een score van 853 naar 669 bij het vertrek). Zie `QUEST_ARMY` in CLAUDE.md.
     - Kiezen kon al vanaf de aankondiging, maar stond onderaan in een paneel op de wereldkaart. Nu vraagt een venster het één keer per ronde en per toestel, staat de keuze bovenaan zolang niemand koos, en krijgt de clan een chatmelding (ook op de gsm).
     - Keuze van Claude: de laatste keuze telt, geen stemming.
217. **Elite-upgrades: één keuze uit vier, enkel voor wie zelf bestuurt** (gevraagd 2/1: "iets toevoegen waarbij spelers kunnen kiezen om één van hun elite troepen up te graden … elke upgrade compleet verschillend … Kroontijd, max academie en max smid …
     best wel kostelijk"). Onderweg bijgestuurd door de gebruiker: eerst een focus automatisch of manueel, dan "Ontwerp alleen upgrades voor manuele aanvallen. Geen automatische. Motiveert mensen om manueel aan te vallen", en "Enkel voor wie zelf bestuurt he".
     - Regels: één van de vier per volk, definitief voor het seizoen, 70.000 grondstoffen (20/15/10/25 duizend), 24 uur bij snelheid 1, bezet de Academie. Telt als onderzoek mee voor de punten. Versterking bij een ander vecht onder het bevel van de gastheer: enkel diens upgrade telt.
     - Gemeten in open veld, gelijke waarde, computer tegen computer, alle onderzoek, tegen alle andere elite en de gewone troepen (sterkte = omgekeerde van de verhouding waarbij ze net wint): zeiswielen +14%, schilddrager +13, khopesh +9, paardenschrik +13, grote duw +13,
       gesloten falanx +13, verre worp +13, lange speren +13 (tegen ruiters +43), eerste snede +15, bushido +16, fluitende pijlen +13, o-yoroi +15, leeuwen van Ishtar +9 (als aanvaller ±18), paleiswacht +10 (als verdediger ±20), schubben +16, boog op de rug +14, tienduizend +12,
       dubbel magazijn +13, gifpijlen +12, vuurzee +11, lamellen +10, lange loop +13, wagenburg +13 (tegen ruiters +35), bloedroes +15, berenvel +14, Deense bijl +13, schildburcht +14. Iedereen met een upgrade tegen elkaar: 95 tot 107 (zonder: 92 tot 106).
     - Belegering (muur 4, 3 torens, zoveel kleiner mag het leger zijn): ossenspan 11%, schanskorven 7%, hagelschot 7%, lange arm 2% (houdt vooral de machines heel), muurbreker: 12 olifanten breken een poort in ±30 s in plaats van ruim 4 minuten.
     - Verworpen na het meten: 'schieten in volle rit' voor de yabusame (een speler die goed wegrijdt, versloeg bijna 5 keer zijn eigen waarde), extra snelheid voor de peltast (idem, +60%), meer schade in de flank voor de kameel (de vijand draait zich om: geen verschil).
       Vuurzee en eerste snede moeten herladen (30 en 20 s), anders loont telkens opnieuw inrijden te veel. De bombarde krijgt geen extra snelheid op de kaart (voorstel van de gebruiker): dat hielp ook wie automatisch aanvalt.
     - Zonder upgrade (of onder leiding van de computer) verloopt elke slag letterlijk zoals vroeger (32 slagen vergeleken, stand per stand). Nagekeken met twee spelers in Playwright (pc, gsm rechtop en liggend). Tests: `tests/eliteup.test.js`, `tests/command.test.js`. Nieuwsartikel nr. 113.
218. **Verkennen met dobbelstenen en spionnenvangers** (gevraagd 2/1: "Je kan niet meer 'aanvallen' met verkenners … De verdediger krijgt geen melding … Er wordt achterliggend gewoon een dobbelsteen gegooid … Op de manier zoals dat in risk verloopt … Altijd 1v1 en de
     hoogste rol wint"). Eerst enkel een ontwerp (`docs/verkennen.md`, met getekende figuren en een pagina), daarna gebouwd na de keuzes van de gebruiker.
     - Beslist door de gebruiker: gelijk = de vanger wint; de verdediger hoort het achteraf enkel als hij vangers had (betrapt met naam, gelukt zonder naam); verkenners en vangers vechten en sneuvelen niet in een slag; vangers blijven thuis; roverskampen lukken altijd.
     - Kansen: een verkenner wint 15 van de 36 duels (42%), dus ±1,4 keer zoveel verkenners als vangers voor een gelijke kans. Opsplitsen in kleine groepjes geeft geen voordeel.
     - "Toon ook het artefact zoals je dat hier toont van zodra spelers voor eerste keer inloggen. In het online artikel kunnen ze het ook terug vinden": `spyguide.js`, één keer per speler en toestel. Wie net begon (30 min), krijgt eerst de gewone hulp.
     - Keuzes van Claude: de namen (historisch nagekeken; Ba'iru = 'vanger' niet bevestigd, daarom staat in het spel enkel dat hij meestal als 'visser' vertaald wordt), een lantaarn als herkenningsteken, een foto is altijd bij daglicht, computerspelers houden 1, 3 of 6 vangers.
     - Gemeten: de foto van een volle stad is ±2 tot 3 kB en staat op een pc na ±5 s in het rapport (daarna bewaard zolang het spel open is). Nagekeken in het spel op pc, gsm rechtop en liggend. Nieuwsartikel 114. Tests: `tests/spy.test.js`.
219. **'Nieuwe dorpelingen gaan naar' leek niet te werken** (gemeld 2/1). Twee fouten: (1) een keuzelijst in het paneel houdt na je keuze de focus, en zolang een veld in het paneel
   de focus heeft, ververst het niet (`isBusy` in `main.js`): de aantallen bleven staan tot je ergens anders klikte. De luisteraar op `change` laat elke keuzelijst in `#panel` nu los (`blur` + `release`).
   (2) Zat de gekozen taak vol, dan kreeg een nieuwe dorpeling stilletjes geen werk. Nu kiest `newVillagerJob(s)` (`sim.js`) eerst de gekozen taak, dan de eerste andere met plaats (dezelfde volgorde als
   'Automatisch'), en zegt het paneel dat (`rallyNoteHtml` in `ui.js`). De browser stuurt enkel nog `{ rally }` (`setRally`): de verdeling op de server blijft zoals ze is. Wie al zonder werk stond, blijft dat tot je hem verdeelt.
220. **Verkenners duurder en trager** (gevraagd 2/1: "Maak verkenners langere train tijden, alsook duurder, zowel voedsel, als goud. Nu is het te makkelijk om snel veel verkenners aan te vallen en een succesvolle
   scouting te hebben"). Van 70 voedsel en 3 min naar 120 voedsel + 80 goud en 10 min (`UNITS.scout`; cijfers gekozen door Claude). De vanger bleef 70 voedsel en 3 min. Voor een kans van de helft tegen 10 vangers (700 voedsel,
   30 min) heb je 14 verkenners nodig: vroeger 980 voedsel en 42 min, nu 1.680 voedsel + 1.120 goud en 2 u 20 (stal en kazerne niveau 1). Te streng of te zwak? Draai eerst aan de tijd: die telt het meest in een late stad.
   **Een prijs veranderen**: annuleren geeft 100% terug, dus wie nog aan de oude prijs in de rij had, zou er winst op maken. Daarom `was` (oude prijs) bij de eenheid en `pv: 1` bij elke nieuwe opdracht
   (`doTrain`, `trainCancelRefund(unit, n, it)`). Verander je ooit een andere prijs, doe dan hetzelfde. Tests: `tests/traincancel.test.js`, `tests/spy.test.js`. Nieuwsartikel 115.

## 8. Bekende beperkingen en ideeën

- **Rekentijd van live slagen** (zie §132 en §209): warm kost een peiling (4 tikken) in een grote slag 1-3 ms, een inhaalbeurt
  hooguit 10 tikken; in een koude worker 2-3x meer (en dan hooguit 2-4 tikken). Een uitschieter (fout 1102) blijft mogelijk: de peiling probeert het dan
  gewoon opnieuw. Nakijken in het Cloudflare-dashboard (Workers & Pages › rijken-van-de-vallei › Metrics); definitieve
  oplossing: Workers Paid (30 s CPU) of de slag zelf lichter maken (minder figuren per kant, `FB.maxPerSide`).
- **Live was te gunstig voor de aanvaller van een stad** (gemeten 24/12 en 28/12): bijgestuurd met het thuisvoordeel, zie punt 194. Wat overblijft: ±8% met de computer aan beide kanten, plus wat de speler er zelf uit haalt.
- Voor de poort wachten (`att_mode` 'wait') bestaat enkel voor aanvallen op een stad, niet voor de heuvelstad (wachtrij), open veld of roverskampen.

- Belegering (uithongeren, uitval in open veld): zie `docs/idee-belegering.md` (voorstel, nog niet gebouwd).
- Vriendschappelijke slag: de aanvaller komt altijd met al zijn soldaten die thuis staan (geen keuze per soort) en enkel tussen
  clanleden; een uitdaging aan iemand van een andere clan of een computerspeler kan (nog) niet.
- Haven, boten en eilanden: zie `docs/idee-haven.md` (voorstel, nog niet gebouwd). Op de wereldkaart volgen legers
  de wegen (§7 punt 152), maar de reistijd is nog die van de rechte lijn.

- Belegering: aanvallers hebben geen ladders of belegeringstorens (op de muur enkel na een bres). Een afgesplitst regiment
  (1 troep) blijft apart tot het einde van de slag. Rammen die verliezen, laten de muur heel (bewust, gevraagd 15/12: enkel de verliezer verliest levens).
- Automatisch vs live: bij een ommuurde stad is `resolveBattle` strenger voor de aanvaller dan de live slag (zie §7 nr. 93);
  sinds de zwakkere schutters op de muur (nr. 95) is dat verschil nog groter.
- **Muren zonder belegeringstuig**: gebouwd op 15/12 (§7 punt 129). Mogelijke uitbreidingen: ladders/belegeringstorens (op de muur
  zonder bres), kokende olie tegen voetvolk dat aan de poort hakt.
- **Automatische slag, speciale gevallen die nog niet kloppen** (nagekeken 22/12 en 23/12): (1) vuurpijlen maken torens 25% zwakker zodra er één schutter bij is
  (100 zwaardvechters verliezen, met 1 boogschutter erbij winnen ze), brandende projectielen idem met één stuk geschut: **bewust zo gelaten**
  (gebruiker, 23/12: "Laat 4 zoals het is"); (2) aanvallende schutters zijn te sterk tegen ruiters (54 boogschutters tegen 40 ridders, live ±155). Voorgelegd op 23/12, nog niet
  beslist: −30% aanval van schutters tegen ruiters (dan 77 tegen 40 ridders) blijft binnen de grenzen van `tests/elite.test.js`; vanaf −40% niet meer (Egypte tegen Turken 14%).
  Bewuste regels: versterking vecht met de smidse en het onderzoek van de gastheer, soldaten op pad in je
  eigen gebied verdedigen niet mee, en legers van clanleden vechten elk apart, ook als ze samen aankomen.
- Replay: blijft een naspeling van een formule. In een op 10 slagen staat de laatste vijand nog even 'onkwetsbaar' (beschermd tot
  de winnaar zijn verliezen heeft; staart > 10 s in ±5%), soms valt er een gerichte klap, en een restje van de winnaar (tot 15%
  van zijn verliezen) bezwijkt na de slag aan zijn wonden (op het eindscherm vermeld). Bijna gelijke slagen (het rapport zegt dat
  de winnaar ±90–100% verliest) duren het langst (tot ±3:45). Een overval-replay gebruikt de stad zoals ze nu is (niet zoals
  tijdens de overval).
- Headless Chromium meldt meldingen altijd als 'geblokkeerd': de echte inschrijving is niet in de container te testen
  (de versleuteling is wel nagekeken met `http_ece` en zit in de tests).
- Dubbele muurringen: de route via poorten kijkt enkel naar de binnenste gesloten ring.
- Een echte iPhone-app (App Store/TestFlight) vraagt een betaald Apple-ontwikkelaarsaccount en een Mac.
- De APK-sleutel (`android/keystore/rijken.jks`) staat niet in git; zonder die sleutel kan een nieuwe APK enkel na
  het verwijderen van de oude app (en een nieuwe vingerafdruk in `public/.well-known/assetlinks.json`). De sleutel van
  versie 1.1 werd in een (tijdelijke) cloudsessie gemaakt en is waarschijnlijk niet meer beschikbaar.
