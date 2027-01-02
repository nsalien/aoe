# Verkennen: dobbelen tegen spionnenvangers

**Gebouwd op 2/1/2027**, nadat de gebruiker alle voorstellen onder 'Beslist' goedkeurde. Dit is het ontwerp; waar alles in de code staat: CLAUDE.md, Verkennen en spionnenvangers.

Gevraagd door de gebruiker op 2/1/2027: verkenners vallen niet meer aan, een verkenning is onzichtbaar voor de verdediger, en of ze lukt, beslissen
dobbelstenen zoals in Risk: verkenner tegen anti-verkenner, één tegen één. De anti-verkenner krijgt per volk een eigen naam en uiterlijk.
Wat met **(keuze)** gemerkt is, vroeg de gebruiker eerst niet letterlijk: zie 'Beslist' onderaan.

![De acht spionnenvangers](verkennen-figuren.jpg)

## In het kort

1. Verkenners gaan enkel nog mee op een **verkenning**. Je kiest zelf hoeveel je er stuurt.
2. De verdediger merkt niets: geen melding, geen leger op de kaart, geen rode balk. Tegemoet gaan kan dus niet meer.
3. Bij aankomst dobbelt elke verkenner tegen de **spionnenvangers** die de verdediger thuis heeft, tot een van de twee kanten op is.
4. Winnen de verkenners, dan krijg je een rapport van het leger in de stad en een **foto** van de stad. Winnen de vangers, dan komt niemand terug.

## Hoe het was (tot 2/1)

- Verkenners kunnen mee in elk leger (aanval, versterking, tegemoet, heuvelstad) en tellen in een slag mee met verdediging 4.
- De verdediger ziet een verkenning aankomen en kan ze met gewone soldaten tegemoet gaan (`scoutClash`, `catchScouts`).
- Verkenners thuis vangen verkenners, zonder toeval: wie er meer heeft, wint altijd (`resolveScouting`).
- Het rapport geeft troepen, grondstoffen en niveaus, maar je ziet niet waar iets staat.

## De spionnenvanger

Eén eenheid voor alle volkeren (dezelfde cijfers), met per volk een eigen naam en uiterlijk. Overal waar het over de rol gaat, staat 'spionnenvanger', zodat
iedereen weet waar het over gaat: **Medjay** (spionnenvanger).

| | Verkenner | Spionnenvanger |
|---|---|---|
| Waar | stal, niveau 1 | **kazerne, niveau 1** |
| Vanaf | Tijdperk van het Brons | **Tijdperk van het Brons** |
| Kost | 120 voedsel + 80 goud (tot 2/1: 70 voedsel) | 70 voedsel |
| Duur (snelheid 1, gebouw op niveau 1) | 10 minuten (tot 2/1: 3 minuten) | 3 minuten |
| Bevolking | 1 | 1 |
| Vecht mee in een slag | nee (nieuw) | nee |

- Hij is altijd **thuis**: je stuurt hem nergens naartoe, ook niet naar een clanlid **(keuze)**. Zo telt precies wat je zelf thuis hebt.
- Kazerne en stal werken naast elkaar: je kan verkenners en vangers tegelijk trainen.
- Een verkenner is met opzet duurder en trager dan een vanger (gevraagd 2/1: "Nu is het te makkelijk om snel veel verkenners aan te vallen en een succesvolle scouting te hebben").
- Geen maximum. De grens is je bevolking: elke vanger is een soldaat minder.

### Naam en uiterlijk per volk

Wat ze allemaal gemeen hebben, is de **lantaarn** in de linkerhand: niemand anders in het spel draagt er een, dus je herkent de rol bij elk volk, ook
uitgezoomd. 's Avonds geeft ze licht. Een sjerp of hoofdband draagt de kleur van de clan. De figuren hierboven komen uit de tekenmotor van het spel
(een losse proef, niet in de code).

| Volk | Naam (meervoud) | Wie dat echt waren | Uiterlijk |
|---|---|---|---|
| Egyptenaren | Medjay (Medjay) | Verkenners uit Nubië die de politie en de wacht van de farao werden | Struisvogelveren, luipaardvel over de borst, linnen schort, speer |
| Grieken | Kryptes (Kryptai) | Jonge Spartanen van de Krypteia, die zich overdag verborgen; vaak 'geheime politie' genoemd | Donkere kapmantel, korte dolk |
| Yamato | Shinobi (Shinobi) | De mannen uit Iga bewaakten het kasteel van Edo | Donkerblauw pak, doek voor het gezicht, zwaard op de rug, sikkel aan een ketting, papieren lampion |
| Babyloniërs | Ba'iru (Ba'iru) | 'Vanger': een soort soldaat in de wetten van Hammurabi, meestal vertaald als visser | Werpnet met loden gewichtjes, krullende baard, tuniek met franje |
| Perzen | Oog van de Koning (Ogen van de Koning) | De inspecteurs die de grote koning onverwacht langs stuurde | Paars kleed, doek voor de mond, staf met een gouden oog |
| Chinezen | Jinyiwei (Jinyiwei) | 'Wacht in brokaat': de geheime politie van de Ming-keizers | Geel gewaad met een geborduurde vis, zwarte hoed met vleugels, kromme sabel, rode lampion |
| Turken | Bostancı (Bostancı's) | 'Tuinman': de wacht van het paleis van de sultan | Hoge rode vilten muts, lang rood kleed, knots met ijzeren banden |
| Vikingen | Gestr (Gestir) | 'Gast': verkenners en geheime politie van de Noorse koning; aan zijn tafel mochten ze enkel met Kerstmis en Pasen | Wolvenvel over het hoofd, jachthoorn, bijl |

Nagekeken op het web: Medjay, Krypteia, Iga, Ogen van de Koning, Jinyiwei, Bostancı en gestir. Ba'iru niet teruggevonden (enkel de vertaling 'visser' in wet
26): in het spel staat daarom enkel dat hij meestal als visser vertaald wordt. Liever een Atheense naam bij de Grieken? **Peripolos**, de grenswacht van Attica.

## Een verkenning van begin tot einde

### 1. Sturen

- Knop **Verkennen** bij een stad, een roverskamp of de heuvelstad, zoals nu. Het venster toont enkel verkenners, met een schuif van 1 tot alles wat thuis is.
- Eronder staat wat je kans is met dat aantal, tegen enkele aantallen vangers ('Zonder vangers 100% · tegen 2: 86% · tegen 5: 41% · tegen 10: 4%' bij
  6 verkenners). Hoeveel er echt staan, weet het spel, maar het zegt het niet.
- Meerdere verkenningen tegelijk mag. Opsplitsen geeft **geen voordeel**: 2 keer 5 verkenners heeft dezelfde kans als 1 keer 10 (tenzij de
  verdediger intussen bijtraint). Dat komt door de duels één tegen één.
- Vrede, heer en vazal: dezelfde regels als nu. Tijdens de avondklok mag verkennen nog altijd.

### 2. Onderweg

- Jij en je clan zien de verkenners op de kaart, heen en terug. Terugroepen kan.
- **De verdediger en zijn clan krijgen er niets van te zien**: geen melding in het spel of op de gsm, geen rode balk, niets in 'Onderweg', geen figuur op de
  kaart, ook niet op de terugweg of na terugroepen. De server stuurt zo'n mars niet mee (verbergen in de browser volstaat niet: dan vindt iemand het toch).
- Tegemoet gaan kan niet meer.

### 3. Dobbelen

Bij aankomst, op de server:

1. De eerste verkenner en de eerste vanger gooien elk één dobbelsteen (1 tot 6).
2. De hoogste wint, de verliezer is dood. **Gelijk: de vanger wint**, zoals de verdediger in Risk **(keuze)**.
3. De winnaar blijft staan en gooit opnieuw tegen de volgende.
4. Dat gaat door tot een kant op is.

Het voorbeeld van de gebruiker, 2 verkenners tegen 2 vangers: 2-5 (vanger wint), 4-1 (verkenner wint), 6-3 (verkenner wint). De vangers zijn op, 1 verkenner
komt terug met het rapport.

Kans dat de verkenning lukt (exact uitgerekend; per duel wint de verkenner 15 van de 36 keer, 42%; 0% = minder dan een half procent):

| Verkenners | 1 vanger | 2 | 3 | 5 | 10 | 20 |
|---|---|---|---|---|---|---|
| 1 | 42% | 17% | 7% | 1% | 0% | 0% |
| 2 | 66% | 38% | 20% | 5% | 0% | 0% |
| 3 | 80% | 55% | 35% | 11% | 0% | 0% |
| 5 | 93% | 79% | 62% | 30% | 2% | 0% |
| 10 | 100% | 98% | 93% | 76% | 23% | 0% |
| 15 | 100% | 100% | 99% | 95% | 58% | 3% |
| 20 | 100% | 100% | 100% | 99% | 83% | 15% |
| 30 | 100% | 100% | 100% | 100% | 99% | 60% |

- Voor een kans van de helft heb je ±1,4 keer zoveel verkenners nodig als er vangers zijn: 7 tegen 5, 14 tegen 10, 28 tegen 20.
- Met kleine aantallen beslist het geluk, met grote het aantal.
- Gooi je bij gelijk opnieuw, dan is elk duel 50/50 en zijn gelijke aantallen een gelijke kans (2 tegen 2: 50% in plaats van 38%).
- De worpen zelf toont het spel nergens: het rapport geeft enkel de uitslag.

### 4. De uitslag

| | Jij (stuurde verkenners) | De verdediger |
|---|---|---|
| **Geen vangers thuis** | Rapport en foto, iedereen komt terug | Niets, ook achteraf niet |
| **Verkenners winnen** | Rapport en foto, de overlevenden komen terug; je leest hoeveel vangers je uitschakelde | Al zijn vangers zijn dood. Rapport: 'Je 4 Medjay werden dood gevonden: iemand bespioneerde je stad.' **Zonder naam** **(keuze)** |
| **Vangers winnen** | 'Geen enkele verkenner keerde terug.' Je weet niet hoeveel vangers er staan of sneuvelden | Rapport: 'Je Medjay vingen 6 verkenners van Cas', met hoeveel vangers hij verloor **(keuze)** |

- Het rapport van de verdediger komt pas **na** de dobbelstenen, zonder melding op de gsm. Zonder rapport zou hij enkel zien dat zijn vangers verdwenen zijn, en
  dan lijkt het een fout in het spel.
- Wie gepakt wordt, verraadt zijn naam; wie slaagt, blijft onbekend. Dat maakt zuinig sturen riskant.
- Na een geslaagde verkenning staat de stad open tot de verdediger nieuwe vangers traint.

## Het rapport en de foto

Het rapport houdt wat het nu al heeft (leger thuis, versterking, grondstoffen en wat verborgen ligt, niveaus, dorpelingen, elite-upgrade, relikwie) en krijgt
bovenaan de foto.

![Zo ziet een foto eruit](verkennen-foto.jpg)

- **Het is de echte stadsweergave, stilgezet**: in de bouwstijl van dat volk, altijd bij daglicht, met nevel rond de stad. In het rapport een beeld over de hele
  breedte; tik erop en ze opent schermvullend, om te schuiven en te zoomen. Tik op een gebouw = naam en niveau.
- **Wel te zien**: alle gebouwen met plaats, richting en niveau, muren, poorten, torens, bressen en puin, wat in aanbouw is, bijgekochte grond, gekapt bos, de haven.
- **Niet te zien**: soldaten, dorpelingen, groepen in het gebied, bronnen, het barbarenkamp, wat hij verkende. Het leger staat in het rapport, niet waar het staat.
- De foto verandert niet meer: wat later gebouwd wordt, zie je pas na een nieuwe verkenning. Erboven staat wanneer ze genomen is.
- Ze blijft zo lang als het rapport (14 dagen) en gaat mee als je het rapport deelt met je clan.
- Een foto is er enkel van steden van spelers (en computerspelers), niet van een roverskamp of de heuvelstad.

## Wat verandert er voor legers?

- Verkenners kan je niet meer kiezen bij aanvallen, versterken, tegemoet gaan, de heuvelstad of een uitdaging. De server weigert het ook.
- In je **eigen gebied** blijven ze wat ze waren: de snelste manier om de nevel weg te halen.
- **Verkenners en vangers thuis doen niet mee aan een slag** **(keuze)**: ze verdedigen niet, staan niet op het slagveld en sneuvelen niet, ook niet als de stad
  valt of bij een overval. Enkel dobbelstenen kosten verkenners en vangers.
- **Roverskampen**: verkennen lukt altijd, met één verkenner **(keuze)**. Hun eigen verkenners (4 tot 10) verdwijnen uit het kamp: die dienden enkel hiervoor.
- **Heuvelstad**: verkennen lukt altijd, zoals nu.
- **Computerspelers** trainen vanaf het Bronstijdperk 1 tot 6 vangers, volgens hun sterkte. Ze verkennen zelf niet.
- De titel De Meesterspion (10 geslaagde verkenningen bij echte spelers) blijft.

## De lopende wereld

- Vanaf de update heeft niemand vangers: tot je er traint, lukt elke verkenning van je stad. Een vanger duurt 3 minuten, dus dat is snel opgelost; het staat vooraan in
  het nieuwsartikel.
- Verkenners die al in een leger of bij een clanlid zitten, vechten niet meer mee en komen gewoon terug. Een verkenning die al onderweg is, volgt bij aankomst de nieuwe regels.
- Wie net verkenners tegemoet ging, keert om.
- Oude rapporten blijven leesbaar.

## Techniek

Geen migratie nodig: vangers zijn gewone `s.units`, de foto zit in `reports.data`.

- **`rules.js`**: `UNITS.catcher` (`building: 'barracks'`, `bl: 1`, `age: 2`, `spy: true`, `atk: 0`) en `CATCHERS[volk] = { name, many, … }` met `unitName(k, civ)`, zoals `beastOf(civ)`. Eén
  sleutel, zodat tellen, trainen, ontslaan en bevolking vanzelf werken. Aparte lijst `MARCH_UNITS` = `ARMY_UNITS` zonder `scout` en `catcher` voor alles wat vertrekt;
  `INTERCEPT.noCatch` vervalt.
- **`battle.js`**: `spyDuel(a, d, roll)` → `{ success, left, caught, rolls }` en `spyOdds(a, d)` (voor het venster). `resolveScouting`, `catchScouts`, `catchers` en `canCatch`
  verdwijnen. `roll` = `crypto.getRandomValues` op de server (onmogelijk te voorspellen in de browser), in tests een vaste reeks.
- **Niet meevechten**: `withoutNobles` wordt een algemene 'wie vecht er echt' (edelman, verkenner, vanger), met verkenners en vangers die altijd overleven. Gebruikt door `resolveBattle`,
  `createBattle`, `raidAuto`, `finishRaid` en `finishFriendly`. Nagaan: replay-recepten en `paper`.
- **`scoutTown` (`game.js`)**: de stad van de verdediger verandert nu (vangers weg), dus alles in één batch: `mutateTown(def, …, also)` met de mars naar huis (`backRow` of `goneRow`) en beide
  rapporten. Anders sneuvelen vangers twee keer of verdwijnt een rapport als het verzoek afbreekt. Toevoegen aan `tests/atomic.test.js`.
- **`/state` (`routes.js`)**: vijandige marsen met `kind = 'scout'` al in de SQL weglaten (`m.kind != 'scout' OR m.team_id = ?`). Ook `/intercept` weigert ze, en in
  `main.js` verdwijnen de meldingen (`knownHostile`, `retreatNews`, rode balk).
- **Foto**: `photoState(s)` in `visit.js`, met een lijst van toegelaten velden zoals `KEEP` en zonder `t`, `units`, `villagers`, `field`, `terr.ex`, `terr.dep` en `terr.camp`.
  Gemeten op een volle stad in het Kroontijdperk: **±3 kB**, ver onder de grens van 60.000 tekens om te delen. Bij delen gaat ze vanzelf mee (kopie van het rapport).
  `scoutTown` rekent de stad nu al bij; er komt bijna geen rekentijd bij.
- **Browser**: `PhotoTown` bovenop `VisitTown` (`visit.js`), met `calm` aan en een stilstaande klok op de middag. Eén keer getekend en als afbeelding in het rapport gezet; `dispose()` bij sluiten. Tot de
  beelden klaar zijn: 'De foto wordt ontwikkeld…'.
- **Figuren**: acht looks in `figmodels.js` (`LOOK_C`, `head`, `person`) met `lantern()`; het proefmodel bestaat. Per stad maar één look, dus op een gsm ±80 beelden (stilstaan en
  stappen × 5 richtingen × 8). In de stad lopen ze 's avonds langs de poorten, samen met de soldaten thuis. Nieuw icoon: een lantaarn.
- **Teksten**: hulp, paneel van kazerne en stal, kaartje Ontslaan, `unlocksHtml` (Bronstijdperk), een nieuwsartikel.
- **Tests**: `tests/spy.test.js` (het voorbeeld hierboven worp voor worp, gelijke worp, 0 vangers, kansen tegen `spyOdds`, niets in `/state` van de verdediger, foto zonder geheime velden) en
  aanpassen: `marches`, `hill`, `curfew`, `share`, `autobattle`, `game`.

Later, als het bevalt: een titel voor wie veel verkenners ving, en 'Laatste foto' bij een stad op de wereldkaart.

## Beslist (2/1, door de gebruiker)

| Vraag | Gekozen | Niet gekozen |
|---|---|---|
| Gelijke worp | De vanger wint, zoals in Risk | Opnieuw gooien: elk duel 50/50 |
| Weet de verdediger het achteraf? | Gevangen = met naam; geslaagd = enkel dat zijn vangers dood zijn; geen vangers = niets | Nooit iets, of altijd met naam |
| Vechten verkenners en vangers mee in een slag? | Nee, en ze sneuvelen er ook niet | Zoals nu: zwakke verdedigers die mee sneuvelen |
| Vangers naar een clanlid sturen? | Nee, enkel wat je zelf thuis hebt telt | Ja, ze dobbelen mee bij je clanlid |
| Roverskampen | Verkennen lukt altijd | De rovers dobbelen met 4 tot 10 eigen vangers |
| Namen | Zoals in de tabel (niets anders gevraagd) | Bij de Grieken eventueel Peripolos |

## Uitleg voor de spelers

Gevraagd samen met het akkoord: een nieuwsartikel, en de uitleg met beelden (de figuren, een dobbelsimulator, voorbeeldrapporten) één keer vanzelf zodra een speler inlogt. Ze staat daarna in het artikel, in de hulp, in het verzendvenster en op `/verkennen`.
