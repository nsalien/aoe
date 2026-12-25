// Nieuws: per volwaardige update een artikel voor de spelers (in het spel via de knop Nieuws, en los op /updates.html).
//
// Een nieuw artikel? Zet het BOVENAAN in UPDATES, met een id die 1 hoger is dan de vorige. Schrijf voor spelers, niet voor
// programmeurs: wat is er nieuw, waar vind je het en wat betekent het voor jou. Geen code, geen bestandsnamen.
//   id     oplopend nummer (de browser onthoudt het hoogste gelezen nummer)
//   at     datum en uur van publicatie ('2026-11-27T10:00:00+01:00'); wie later begon, krijgt oudere artikels niet als 'nieuw'
//   tag    kort label (bv. 'Clans', 'Gevechten', 'Grafisch')
//   icon   naam uit icons.js
//   title  kop, intro = korte samenvatting (1 tot 3 zinnen)
//   body   lijst van blokken: { film } = een filmpje uit films.js, { h, icon, p } = tussenkop met tekst (p mag een lijst van alinea's zijn), { ul: [...] } = opsomming
// In teksten mag <b>…</b> en <i>…</i>; de rest van de opmaak doet updatesHtml.
import { icon } from './icons.js';
import { filmHtml } from './films.js';

export const UPDATES = [
  {
    id: 99,
    at: '2026-12-25T12:30:00+01:00',
    tag: 'Clans',
    icon: 'hammer',
    title: 'Het Koninklijke Bouwwerk: een paleis dat groeit, en veilige karavanen',
    intro: 'Dinsdag om 18 u begint de eerste clanuitdaging. Je bouwt nu echt iets: met elke levering groeit er een <b>paleis</b> in het midden van de kaart. Je karavanen zijn onderweg <b>veilig</b>, en hoe ver de andere clan staat, blijft <b>geheim</b>.',
    body: [
      {
        h: 'Van bouwplaats tot paleis', icon: 'hammer',
        ul: [
          'Eerst is het maar een afgebakend stuk grond. Daarna komen de funderingen, het terras, de muren, de verdiepingen, de koepel en de daken. In totaal zijn er <b>tien fasen</b>.',
          'Naast de bouwplaats liggen vier stapels: voedsel, hout, steen en goud. Zo zie je meteen wat er nog ontbreekt.',
          'In het paneel van het bouwwerk lees je hoeveel procent klaar is, en hoeveel je clan van elke grondstof bracht.',
        ],
      },
      {
        h: 'Karavanen zijn veilig', icon: 'cart',
        p: 'Niemand kan een karavaan naar het bouwwerk nog overvallen of onderscheppen. Je hoeft dus geen soldaten meer mee te sturen: wat vertrekt, komt aan. Je mag nog altijd maar één karavaan tegelijk onderweg hebben.',
      },
      {
        h: 'Wat de andere clan doet, weet je niet', icon: 'door',
        p: 'Elke clan ziet enkel haar eigen bouwplaats, haar eigen cijfers en haar eigen karavanen. De andere clan ziet dus ook niets van jullie. Wie als eerste alles levert, wint. Is er woensdag om 21.30 u niemand klaar, dan wint wie het meest leverde.',
      },
      {
        h: 'Na afloop', icon: 'flag',
        p: 'Het afgewerkte paleis blijft op de kaart staan, met de vlag van de clan die won. Ook het filmpje in de <b>Hulp</b> is aangepast: daar zie je het paleis al groeien.',
      },
    ],
  },
  {
    id: 98,
    at: '2026-12-25T10:45:00+01:00',
    tag: 'Gevechten',
    icon: 'star',
    title: 'Priesters en edelmannen sneuvelen minder snel',
    intro: 'Priesters blijven nu ook in een <b>automatische slag</b> achter je troepen, en edelmannen die thuis zijn als je aangevallen wordt, wachten buiten tot de slag voorbij is.',
    body: [
      {
        h: 'Priesters: vlak achter de troepen', icon: 'star',
        ul: [
          'Win je een automatische slag, als aanvaller of als verdediger, dan verlies je maar <b>een derde</b> zoveel priesters als gemiddeld van je leger. Vroeger sneuvelden ze even snel als de rest.',
          'Een voorbeeld: verlies je 60% van je leger, dan houd je van 6 priesters er 5 over in plaats van 2.',
          'Elke priester die overleeft, laat tot 5% van je gesneuvelden herrijzen (hooguit 4 priesters tellen). Je krijgt na een automatische slag dus meer soldaten terug.',
          'Bestuur je zelf, dan verandert er niets: daar bleven ze al achteraan, en de vijand mikt eerst op je soldaten.',
        ],
      },
      {
        h: 'Edelmannen: buiten wachten', icon: 'crown',
        ul: [
          'Stuur je een edelman mee op aanval, dan blijft alles zoals het was: win je, dan leeft hij altijd.',
          'Nieuw: ook een edelman die <b>thuis</b> is als je stad aangevallen wordt, vecht niet meer mee. Hou je stand, dan leven al je edelmannen nog. Dat geldt automatisch en als je zelf bestuurt.',
        ],
      },
      { h: 'Let op', icon: 'swords', p: 'Verliest je leger, dan sneuvelen de priesters en de edelmannen ook.' },
    ],
  },
  {
    id: 97,
    at: '2026-12-25T10:00:00+01:00',
    tag: 'Gevechten',
    icon: 'hourglass',
    title: 'Kies 5 minuten vooraf: zelf besturen of automatisch',
    intro: 'Een leger wacht <b>niet meer voor de poort</b> op zijn bevelhebber. In de plaats kiezen aanvaller en verdediger vooraf, en begint de slag zodra het leger er is. Zo komt de volgende aanval in de rij ook altijd op tijd.',
    body: [
      {
        h: 'Vijf minuten voor de aankomst', icon: 'bell',
        ul: [
          'Je krijgt een <b>melding</b>, als aanvaller en als verdediger (vroeger 2 minuten vooraf). Op Android en op de pc staan er twee knoppen in: <b>Zelf besturen</b> en <b>Automatisch</b>. Kies je Automatisch, dan hoef je het spel niet te openen.',
          'Op een iPhone tik je op de melding: het spel opent en vraagt wat je wil.',
          'Zit je al in het spel, dan verschijnt de vraag vanzelf. Daarna loopt er een aftelling, waar je je keuze nog kan veranderen tot het leger er is.',
          'Koos je om zelf te besturen, dan krijg je <b>1 minuut vooraf</b> nog een seintje.',
        ],
      },
      {
        h: 'Is het leger er? Dan begint de slag', icon: 'swords',
        ul: [
          'Er wordt op niemand meer gewacht: niet voor de poort, en ook niet in een keuzevenster bij de aankomst.',
          'Ben je er dan niet, of koos je niets, dan vecht je leger <b>automatisch</b>.',
          'Zit je in het spel en koos je om zelf te besturen, dan opent de slag vanzelf.',
        ],
      },
      {
        h: 'Ook bij de heuvelstad', icon: 'crown',
        p: 'Ben je koning van de heuvelstad, dan krijg je dezelfde melding bij elke aanval op de stad, en kies je op dezelfde manier. In een roverskamp en bij de Koninklijke Karavaan werkt het net zo.',
      },
    ],
  },
  {
    id: 96,
    at: '2026-12-25T00:30:00+01:00',
    tag: 'Uitleg',
    icon: 'play',
    title: 'Het filmpje: wat is het doel, en wat is nieuw in seizoen 2?',
    intro: 'Zet je geluid aan: in vier minuten weet je hoe je de vallei wint en wat er dit seizoen veranderde. Er is een versie in het <b>Nederlands</b> en een in het <b>Engels</b>.',
    body: [
      { film: 'seizoen-2-film' },
      { h: 'Wat zie je?', icon: 'castle', ul: [
        '<b>Het doel</b>, stap voor stap: het eerste monument, 24 uur later de heuvelstad, die je samen 24 uur vasthoudt (opgeteld), en dan de relikwie, die 24 uur onafgebroken bij je blijft. Zo verdien je een punt dat niemand nog afpakt.',
        '<b>Nieuw in seizoen 2</b>: twee vaste clans, wegen en paden, zelf besturen of automatisch, priesters, de edelman, de zes buffs met hun drie uitdagingen, en de avondklok.',
        'Op het einde staat alles nog eens op één blad. Zet het filmpje daar gerust even op pauze.',
      ] },
      { h: 'Waar vind je het terug?', icon: 'book', p: 'Bovenaan in de <b>Hulp</b> en op het aanmeldscherm. Boven het filmpje kies je de taal, eronder staat een knop per onderwerp, en alles is ondertiteld. Hoe de rest van het spel werkt (grondstoffen, gebouwen, leger), lees je in de Hulp zelf.' },
    ],
  },
  {
    id: 95,
    at: '2026-12-24T20:15:00+01:00',
    tag: 'Clans',
    icon: 'medal',
    title: 'Het buffbord staat nu in het menu',
    intro: 'Het <b>buffbord</b> van de clanuitdagingen zat verstopt op de wereldkaart. Nu vind je het altijd in één tik.',
    body: [
      {
        h: 'Waar vind je het?', icon: 'medal',
        ul: [
          'In het menu staat een nieuwe knop: <b>Buffs</b>. Een goudkleurig uitroepteken betekent dat er een uitdaging aangekondigd of bezig is.',
          'In het <b>overzicht van je stad</b> staan de zes buffs op een rij: welke van jullie zijn, welke de andere clan won en welke nog te winnen zijn. Op een gsm tik je daarvoor op <b>Details</b>.',
          'De <b>balk bovenaan</b> telt nu ook af naar de volgende uitdaging. Staat er een heuvelstad op de kaart of telt die af, dan gaat die voor.',
        ],
      },
      {
        h: 'Vlijtige bouwers: ook je bootjes', icon: 'hammer',
        p: 'De buff <b>Vlijtige bouwers</b> belooft dat alles wat je bouwt in 10% minder tijd klaar is. Dat gold nog niet voor vissersbootjes. Nu wel.',
      },
    ],
  },
  {
    id: 94,
    at: '2026-12-24T19:30:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Zelf besturen loont, en nu zie je het ook',
    intro: 'Wie zijn slag zelf bestuurt en wint, verliest gemiddeld <b>half zoveel soldaten</b> als in de automatische berekening. Dat was al langer zo, alleen zag je het nergens. Vanaf nu wel, en het is ook makkelijker om erbij te zijn.',
    body: [
      {
        h: 'Automatisch tegenover jij', icon: 'flag',
        p: [
          'Na elke live slag staat in de uitslag en in het rapport wat de <b>automatische berekening</b> van precies dezelfde slag gemaakt had: wie er gewonnen had en hoeveel soldaten er gesneuveld waren. Zo zie je meteen hoeveel je er spaarde.',
          'Valt het eens tegen, dan staat dat er ook, met een tip voor de volgende keer.',
        ],
      },
      {
        h: 'Speel deze slag zelf', icon: 'replay',
        p: 'Verliep een slag automatisch? In het rapport staat nu <b>Speel deze slag zelf</b>: dezelfde legers en dezelfde stad, tegen de computer, zonder gevolgen. Je kan ook pauzeren en rustig je bevelen geven. Achteraf staat jouw uitslag naast die van het rapport. Dat kan tot 24 uur na de slag.',
      },
      {
        h: 'Vooraf kiezen', icon: 'hourglass',
        ul: [
          'Je kiest nu al <b>bij het vertrek</b> hoe een aanval op een stad verloopt: <b>Zelf besturen</b> (staat standaard aan) of <b>Automatisch</b>. Veranderen kan nog zolang je leger onderweg is.',
          'Een leger dat 10 minuten voor de poort op je wacht, bestaat <b>sinds 25 december niet meer</b>: je kiest nu 5 minuten vooraf, en de slag begint zodra het leger er is.',
          'Word je aangevallen, dan kan je ook vooraf kiezen: <b>Zelf verdedigen</b>, bij de aanval op de kaart of in de aftelbalk.',
        ],
      },
      {
        h: 'Veldheren in de ranglijst', icon: 'trophy',
        p: 'In de <b>Ranglijst</b> staat wie dit seizoen het meeste soldaten spaarde door zelf te besturen. Slagen om een stad, in open veld en om de heuvelstad tellen mee, vanaf vandaag.',
      },
      {
        h: 'Nog nooit gedaan?', icon: 'star',
        p: 'Druk op <b>Start de slag</b>, kies <b>Alles</b> en dan <b>Stormloop</b>. Zelfs zo verlies je als aanvaller meestal al veel minder dan automatisch. Heeft de stad een muur, stuur dan eerst je rammen naar de poort. En je kan tijdens de slag altijd het bevel aan de computer geven.',
      },
    ],
  },
  {
    id: 93,
    at: '2026-12-24T17:00:00+01:00',
    tag: 'Clans',
    icon: 'trophy',
    title: 'Clanuitdagingen: zes rondes, zes buffs voor je hele clan',
    intro: 'Er komt iets om samen voor te vechten, ook als er nog geen heuvelstad is. In <b>zes rondes</b> strijden de clans om <b>zes buffs</b>. Elke buff is maar één keer te winnen, en geldt dan de rest van het seizoen voor de hele clan. '
      + 'De spelleider bepaalt wanneer ze beginnen: je krijgt dan een bericht van de heraut.',
    body: [
      {
        h: 'Dinsdag 18 u: het Koninklijke Bouwwerk', icon: 'hammer',
        p: [
          'In het midden van de kaart levert elke clan grondstoffen. Wie als eerste alles bij elkaar heeft, wint. Hoeveel er nodig is, hangt af van hoever jullie staan.',
          'Je hebt een <b>markt</b> nodig en je mag maar <b>één karavaan tegelijk</b> onderweg hebben: alleen lukt het dus niet. (Sinds 25 december kan niemand karavanen onderweg nog overvallen: zie het nieuwere artikel.)',
        ],
      },
      {
        h: 'Donderdag 20 u: de Slag om de Vallei', icon: 'swords',
        p: [
          'Vanaf woensdag 20 u stuur je troepen naar het veld in het midden van de kaart. Jullie duiden één <b>bevelhebber</b> aan, die het leger van de hele clan bestuurt in één grote open veldslag. De anderen kijken <b>live</b> mee.',
          'Er is geen limiet, maar de <b>verliezen zijn echt</b>. En wat op het veld staat, verdedigt je stad niet.',
        ],
      },
      {
        h: 'Zaterdag 10 u: de Koninklijke Karavaan', icon: 'cart',
        p: 'Een rijke karavaan met een leger rijdt over de grens tussen de clans. Wachters die sneuvelen, komen niet terug: val dus aan in golven. De clan die de <b>laatste wachters</b> verslaat, wint de buff. De lading wordt verdeeld volgens wie hoeveel wachters versloeg.',
      },
      {
        h: 'De zes buffs', icon: 'trophy',
        ul: [
          'Ronde 1: <b>Grote karavanen</b>, 20% meer per karavaan.',
          'Ronde 2: <b>Geheime kelders</b>, dubbel zoveel verborgen voor plunderaars (niet zolang je vazal bent).',
          'Ronde 3: <b>Snelle wegen</b>, legers en karavanen 10% sneller.',
          'Ronde 4: <b>Rijke oogst</b>, 10% meer grondstoffen.',
          'Ronde 5: <b>Vlijtige bouwers</b>, bouwen in 10% minder tijd.',
          'Ronde 6: <b>Strenge drill</b>, je leger traint in 10% minder tijd.',
        ],
      },
      {
        h: 'Waar vind je het', icon: 'map',
        p: 'Zodra de uitdagingen aanstaan, zie je ze op de wereldkaart en in de balk bovenaan. Op het <b>buffbord</b> staan alle zes de buffs, wanneer je ervoor kan strijden en wie ze won. Doet niemand mee aan een ronde, dan verdwijnt haar buff.',
      },
    ],
  },
  {
    id: 92,
    at: '2026-12-24T12:15:00+01:00',
    tag: 'Grafisch',
    icon: 'star',
    title: 'Palmtuinen voor Babylon',
    intro: 'Rond de steden van <b>Babylon</b> groeiden dezelfde bomen als bij de Egyptenaren. Nu hebben ze hun eigen tuinen, zoals vroeger tussen de Tigris en de Eufraat.',
    body: [
      {
        h: 'Wat groeit er', icon: 'castle',
        ul: [
          '<b>Dadelpalmen</b> vol oranje dadels, met in hun schaduw granaatappelbomen met rode vruchten.',
          'Brede vijgenbomen, tamarisken met roze pluimen en kromme, geelgroene populieren.',
          'Langs de meren staan hoge <b>rietkragen</b>, met hier en daar een bloeiende oleander.',
        ],
      },
      {
        h: 'Voor iedereen', icon: 'fish',
        p: 'In de meren van alle volkeren stonden soms kleine donkere vlekjes op een rechte lijn. Die zijn weg.',
      },
      {
        h: 'Wat verandert er voor jou', icon: 'magnifier',
        p: 'Enkel hoe het eruitziet. Bomen, meren en bronnen liggen nog op dezelfde plaats en leveren evenveel op.',
      },
    ],
  },
  {
    id: 91,
    at: '2026-12-24T09:45:00+01:00',
    tag: 'Grafisch',
    icon: 'star',
    title: 'Nieuw landschap voor Chinezen, Turken en Vikingen',
    intro: 'De <b>Chinezen</b> en de <b>Turken</b> hebben nu ook hun eigen land rond de stad, met eigen bomen, bloemen en een eigen plein. En in de bossen van de <b>Vikingen</b> groeien nu echte noordse bomen.',
    body: [
      {
        h: 'Chinezen', icon: 'castle',
        ul: [
          'Fris groen land met <b>treurwilgen</b>, bloeiende pruimenbomen, bergdennen, gouden ginkgo’s en hoge bamboebossen. In de meren bloeit <b>lotus</b>.',
          'Over de straten bij het plein staan rode poorten met een groen dak, bewaakt door <b>stenen leeuwen</b>.',
          'Langs de straten hangen rode <b>lampionnen</b>. Kijk ’s avonds zeker eens: ze geven licht.',
        ],
      },
      {
        h: 'Turken', icon: 'tent',
        ul: [
          'Een goudgele steppe vol <b>wilde tulpen</b>, met brede platanen, blauwgroene ceders, slanke cipressen en populieren, en judasbomen in paarsroze bloei.',
          'Rond het plein vind je tulpenperken en vaandels met paardenstaarten. Is er plaats, dan staat er ook een <b>overdekte fontein</b>.',
          'Bij de huizen en de opslag liggen tapijten, kussens en zakken vol kruiden. Koperen lantaarns verlichten de straten.',
        ],
      },
      {
        h: 'Vikingen', icon: 'flag',
        p: 'Hoge <b>grove dennen</b> met een roestrode stam, slanke sparren, gele bergberken, lijsterbessen vol rode bessen, jeneverbes tussen de paarse heide en hier en daar een reusachtige oude es.',
      },
      {
        h: 'Wat verandert er voor jou', icon: 'magnifier',
        p: 'Enkel hoe het eruitziet. Bossen, meren en bronnen liggen nog op dezelfde plaats en leveren evenveel op. Ook op de <b>wereldkaart</b> herken je nu het land rond elke Chinese en Turkse stad.',
      },
    ],
  },
  {
    id: 90,
    at: '2026-12-23T19:30:00+01:00',
    tag: 'Volkeren',
    icon: 'scales',
    title: 'Elk seizoen een ander volk',
    intro: 'Bij de loting krijg je nu <b>nooit het volk dat je vorig seizoen had</b>. Zo speelt iedereen dit seizoen met iets nieuws.',
    body: [
      {
        h: 'Wat betekent dit voor jou', icon: 'people',
        ul: [
          'Was je vorig seizoen bijvoorbeeld <b>Yamato</b>, dan krijg je nu een van de andere volkeren. Elk volk komt nog altijd maar één keer voor.',
          'Schrijf je in met <b>dezelfde naam</b> als vorig seizoen: daaraan herkent het spel je. Hoofdletters en spaties maken niet uit.',
          'Wie al ingeschreven is, houdt zijn volk.',
        ],
      },
    ],
  },
  {
    id: 89,
    at: '2026-12-23T18:40:00+01:00',
    tag: 'Gevechten',
    icon: 'shield',
    title: 'Zie wat je versterking verloor',
    intro: 'Vochten je troepen mee in de stad van een clanlid? Dan stond in het rapport enkel het totaal van iedereen samen. Nu zie je meteen <b>hoeveel</b> en <b>welke troepen</b> '
      + 'je zelf kwijt bent.',
    body: [
      {
        h: 'Bij een clanlid', icon: 'team',
        ul: [
          'De titel van het rapport zegt het al, bijvoorbeeld <b>31 van je 60 troepen verloren</b>.',
          'Bovenaan in het rapport staat een blok <b>Jouw versterking</b>: per soort hoeveel er stonden, hoeveel er sneuvelden en hoeveel er over zijn.',
          'Je krijgt ook een <b>melding in het spel</b>, ook als je pas later inlogt. Tik erop en het rapport gaat open.',
        ],
      },
      {
        h: 'In de heuvelstad en in je eigen stad', icon: 'castle',
        p: [
          'In de <b>heuvelstad</b> werkt het net zo: elke verdediger ziet zijn eigen verliezen. De koning ziet ook wat zijn clanleden verloren.',
          'Kreeg jij hulp in je <b>eigen stad</b>? Dan staan jouw verliezen en die van elke helper nu apart in het rapport.',
        ],
      },
      {
        h: 'Markt', icon: 'scales',
        p: 'Als je ruilt met de handelaars, staat de hoeveelheid nu standaard op <b>1000</b> in plaats van 100. Je kan ze nog altijd zelf aanpassen.',
      },
    ],
  },
  {
    id: 88,
    at: '2026-12-23T16:45:00+01:00',
    tag: 'Balans',
    icon: 'target',
    title: 'De grote bombarde buldert',
    intro: 'Het bronzen kanon van de <b>Turken</b> kostte veel, maar schoot minder ver dan een gewone katapult. Dat klopte niet. De <b>grote bombarde</b> is nu met voorsprong het '
      + '<b>zwaarste geschut</b> van het spel, voor dezelfde prijs.',
    body: [
      {
        h: 'Wat kan ze nu', icon: 'hammer',
        ul: [
          'Ze telt tegen muren als <b>5 stormrammen</b> (was 3). Een katapult telt als 2.',
          'Ze schiet <b>11 tegels</b> ver op muren, poorten en torens: verder dan een katapult en verder dan elke toren.',
          'Ook tegen <b>soldaten</b> is ze gevaarlijk: de zware kogel rolt door en raakt iedereen die vlak bij de inslag staat.',
          'Ze heeft <b>200 levens</b> (was 140).',
        ],
      },
      {
        h: 'Wat kan je ertegen doen', icon: 'shield',
        p: [
          'De bombarde blijft <b>loodzwaar en traag</b>: een leger met een bombarde is lang onderweg. In een slag die je zelf bestuurt, moet ze bovendien eerst <b>laden</b> voor haar eerste schot.',
          'Van dichtbij is ze kwetsbaar. Doe een <b>uitval</b> met ruiters, of ga het leger onderweg tegemoet. Speel je zelf met de Turken, laat dan altijd soldaten bij je kanon.',
        ],
      },
    ],
  },
  {
    id: 87,
    at: '2026-12-23T15:45:00+01:00',
    tag: 'Balans',
    icon: 'scales',
    title: 'Elitetroepen: eerlijker verdeeld',
    intro: 'Je volk wordt geloot, dus moet elk volk <b>evenveel kans</b> hebben. We hebben alle elitetroepen in duizenden slagen tegen elkaar laten vechten en de grote verschillen '
      + '<b>weggewerkt</b>. Dat geldt voor de slagen die je zelf bestuurt én voor de automatische.',
    body: [
      {
        h: 'Wie wordt sterker, wie iets minder', icon: 'swords',
        ul: [
          '<b>Sterker:</b> de <b>peltast</b>, de <b>yabusame</b>, de <b>kamelenruiter</b> en de <b>Chu Ko Nu</b>. De <b>vuurlansier</b> verdedigt beter.',
          '<b>Iets minder sterk:</b> de <b>samoerai</b>, de <b>hopliet</b>, de <b>leeuwenwacht</b>, de <b>Onsterfelijke</b> en de <b>janitsaar</b>. Zij staken er te ver bovenuit.',
          'De hopliet verliest nu <b>25%</b> minder manschappen (was 35%). De huiskarel doet <b>+35%</b> aanval tegen schutters (was +50%).',
          'De <b>oorlogsolifant</b> valt automatisch iets minder hard aan, maar slaat in een slag die je zelf bestuurt niet meer zo snel <b>op de vlucht</b>.',
        ],
      },
      {
        h: 'Je onderzoek is overal evenveel waard', icon: 'book',
        p: [
          'In een slag die je zelf bestuurt, had voetvolk veel aan de Academie en ruiterij bijna niets. Nu levert het onderzoek voor <b>voetvolk, schutters en ruiterij</b> ongeveer evenveel op.',
          'Zo doet ruiterij met Lansen en Flankrit altijd meer schade, en schieten je schutters met Taxusboog harder en met Pijlenregen nog sneller. Schildmuur en Strijdkreet zijn wat zwakker geworden. '
            + 'De juiste cijfers staan bij elk onderzoek in de Academie.',
        ],
      },
      {
        h: 'Nieuwe prijzen', icon: 'cart',
        ul: [
          'Peltast: 50 voedsel en 55 hout. Yabusame: 70 hout en 80 goud. Kamelenruiter: 85 voedsel en 70 goud. Chu Ko Nu: 55 hout en 50 goud.',
          'De samoerai wordt goedkoper: 75 voedsel en 55 goud.',
        ],
      },
      {
        h: 'Wat betekent dit voor jou', icon: 'shield',
        p: [
          'Je hoeft niets te doen: de troepen die je al hebt, vechten meteen met de nieuwe cijfers.',
          'Kiezen blijft belangrijk. Strijdwagens rijden schutters omver, kamelen zijn sterk tegen ruiters en strijdwagens, en peltasten tegen voetvolk. Een <b>gemengd leger</b> blijft het veiligst.',
        ],
      },
    ],
  },
  {
    id: 86,
    at: '2026-12-23T14:50:00+01:00',
    tag: 'Volkeren',
    icon: 'people',
    title: 'Elke speler een eigen volk',
    intro: 'Dit seizoen spelen we met <b>8 spelers</b> en er zijn <b>8 volkeren</b>. Daarom kies je je volk niet meer zelf: wie inschrijft, krijgt er automatisch een '
      + 'dat nog <b>niemand</b> heeft.',
    body: [
      {
        h: 'Hoe werkt de loting', icon: 'scales',
        ul: [
          'Je volk wordt <b>geloot</b> op het moment dat je je rijk sticht. Elk volk komt maar één keer voor.',
          'Je ziet meteen welk volk je kreeg, met zijn twee elitetroepen en zijn oude rivaal. Later vind je dat terug bovenaan de <b>Hulp</b>.',
          'Wie al speelde, <b>behoudt</b> zijn volk. Dat volk zit niet meer in de loting.',
        ],
      },
      {
        h: 'Waar kom je te wonen', icon: 'map',
        p: [
          'Ook je clan wordt geloot: <b>4 tegen 4</b>. Alle steden liggen op een <b>cirkel</b>, en elke clan heeft haar eigen helft van de kaart. Je bondgenoten wonen dus dicht bij jou.',
          'Op de twee plaatsen waar de helften elkaar raken, wonen <b>twee spelers van elke clan</b> naast een vijand. Wie daar woont, kan de hulp van zijn clan goed gebruiken.',
        ],
      },
    ],
  },
  {
    id: 85,
    at: '2026-12-23T14:00:00+01:00',
    tag: 'Snelheid',
    icon: 'hourglass',
    title: 'Het spel loopt vlotter op je gsm',
    intro: 'Door alle nieuwe gebouwen, figuren en bewegingen moest vooral een Android-gsm te hard werken. We hebben alles nagemeten en het zware werk <b>flink verminderd</b>. '
      + 'Je stad ziet er nog altijd even mooi uit.',
    body: [
      {
        h: 'Wat is er beter', icon: 'up',
        ul: [
          'Je gsm heeft voor een grote stad <b>drie keer minder rekenwerk</b> nodig om alle mensen en gebouwen klaar te maken. Hij wordt dus minder warm en houdt meer kracht over voor het spel zelf.',
          'Minder <b>haperingen</b> als je over de kaart veegt of inzoomt.',
          'Ingezoomd en tijdens een <b>slag</b> bleef je gsm vroeger beelden bijmaken. Nu is dat na korte tijd klaar.',
          'Ook op een computer tekent het spel nu enkel nog wat je echt ziet.',
        ],
      },
      {
        h: 'Goed om te weten', icon: 'clock',
        p: [
          'De eerste keer na deze update maakt je gsm een deel van de beelden opnieuw. Geef hem daar <b>een paar minuten</b> voor. Daarna blijven ze bewaard.',
          'De mensen en dieren naast je gebouwen beginnen op een gsm wat later te bewegen: die doet hij rustig op de achtergrond.',
          'Hapert het nog? Zet <b>Rustige stad</b> aan met de knop rechts in je stad, en laat weten welke gsm je hebt en wat je net deed.',
        ],
      },
    ],
  },
  {
    id: 84,
    at: '2026-12-23T13:33:00+01:00',
    tag: 'Grafisch',
    icon: 'fish',
    title: 'Een eigen haven en eigen boten voor elk volk',
    intro: 'Het <b>Havenhuis</b> en de <b>vissersbootjes</b> zijn helemaal opnieuw gemaakt. Elk volk heeft nu zijn eigen haven en <b>drie eigen soorten boten</b>. De regels en de vangst zijn niet veranderd.',
    body: [
      {
        h: 'De havens', icon: 'home',
        ul: [
          '<b>Grieken</b>: scheepshuizen op zuilen en de vuurtoren van Alexandrië.',
          '<b>Egyptenaren</b>: een kade met trappen en obelisken, en een beschilderde lichttoren.',
          '<b>Babyloniërs</b>: een blauwe waterpoort en een trappentoren met een vuur erop.',
          '<b>Yamato</b>: een huis waar de boot binnen ligt, een rode torii en een rode steiger.',
          '<b>Perzen</b>: een windtoren, een zuilenhal met tapijten en een toren vol blauwe tegels.',
          '<b>Chinezen</b>: een paalwoning, een steiger in zigzag en een pagode als vuurtoren.',
          '<b>Turken</b>: een rood houten huis aan het water, een koffiekiosk en de Meisjestoren op zijn rots.',
          '<b>Vikingen</b>: botenhuizen met gras op het dak, schilden langs de steiger en een vuurbaken.',
        ],
      },
      {
        h: 'De boten', icon: 'fish',
        p: [
          'Op niveau 1 heb je een kleine boot, op niveau 3 een grotere en op niveau 5 een echt schip. Van papyrusboot en ronde rieten mand tot jonk en langschip. In het paneel van je Havenhuis zie je welke boot je nu hebt.',
          'De vissers roeien, zeilen en halen hun net binnen. Boten die niemand gebruikt, liggen met opgerold zeil aan de steiger. Elke boot heeft haar eigen stuk water.',
        ],
      },
      {
        h: 'Kijk ook eens in het donker', icon: 'moon',
        p: 'De vuurtoren (niveau 5) laat zijn licht traag over het water draaien. Op veel boten brandt een lantaarn, en de Yamato vissen bij het licht van een vuurkorf.',
      },
      {
        h: 'Goed om te weten', icon: 'hourglass',
        p: 'Je steiger wijst nu naar de kant met het meeste water. Zo kan je haven een kwartslag gedraaid staan. De eerste keer moet je toestel de nieuwe beelden klaarmaken: dat duurt even.',
      },
    ],
  },
  {
    id: 83,
    at: '2026-12-23T11:30:00+01:00',
    tag: 'Gevechten',
    icon: 'star',
    title: 'Priesters verzorgen je gewonden',
    intro: 'Neem priesters mee, want ze doen nu veel meer. <b>Win je een slag</b>, als aanvaller of als verdediger, dan halen ze een deel van je gesneuvelden terug. '
      + 'En in een slag die je zelf bestuurt, loopt elke priester voortaan <b>apart</b>.',
    body: [
      {
        h: 'Gewonden verzorgen', icon: 'heart',
        p: [
          'Per priester die de slag <b>overleeft</b>, komt <b>2,5% tot 5%</b> van je gesneuvelde troepen terug. Hooguit <b>4 priesters</b> tellen, dus samen tot <b>20%</b>.',
          'Het geldt overal waar je wint: bij een stad, een roverskamp, de heuvelstad, in open veld, tegen de barbaren en in je eigen gebied. En het maakt niet uit of je zelf bestuurt of de slag automatisch laat verlopen.',
          'Priesters kunnen ook sneuvelen. Verwacht je zware verliezen, neem er dan een paar extra mee, zodat er zeker 4 overblijven.',
          'Rammen, katapulten en ander belegeringstuig, en edelmannen, kunnen ze niet helpen.',
        ],
      },
      {
        h: 'Zo krijg je meer terug', icon: 'up',
        ul: [
          '<b>Kathedraal</b> op niveau 1: 2,5% per priester. Niveau 2: 3%. Niveau 3: 4%.',
          'Nieuw onderzoek <b>Geneeskunde</b> in de <b>Academie</b> (niveau 2): 1% extra per priester.',
          'Heb je alles? Dan is het 5% per priester, dus 20% met 4 priesters.',
          'Vecht je mee in de stad van een clanlid, dan telt zijn kathedraal en zijn onderzoek.',
        ],
      },
      {
        h: 'Elke priester loopt apart', icon: 'people',
        p: [
          'In een slag die je zelf bestuurt, heeft elke priester nu zijn eigen kaartje. Zo zet je bij elk regiment een priester. Vroeger liepen ze allemaal samen en kreeg maar een klein deel van je leger moed.',
          'Leidt de computer je troepen, dan verdeelt hij de priesters zelf: eerst over het voetvolk, dan over de schutters en de ruiters. Ze blijven achter hun regiment, weg van de vijand.',
          'Neem je er meer dan 8 mee, dan staat één figuur voor meerdere priesters.',
        ],
      },
      {
        h: 'Waar zie je het', icon: 'scroll',
        p: 'In het rapport en op het eindscherm staat hoeveel gewonden je priesters verzorgden. Wie terugkwam, telt niet mee bij je verliezen. '
          + 'In het venster om troepen te sturen zie je vooraf hoeveel je priesters hooguit terugbrengen. Je kathedraal legt alles nog eens uit.',
      },
    ],
  },
  {
    id: 82,
    at: '2026-12-23T08:45:00+01:00',
    tag: 'Grafisch',
    icon: 'people',
    title: 'Je stad leeft: iedereen is aan het werk',
    intro: 'De mensen en dieren naast je gebouwen stonden vroeger stil. Nu <b>bewegen</b> ze allemaal, elk op hun eigen manier.',
    body: [
      {
        h: 'Wat zie je waar', icon: 'home',
        ul: [
          '<b>Schietbaan</b>: de schutters spannen hun boog en schieten op hun schijf. De pijlen blijven steken, tot ze die zelf gaan halen.',
          '<b>Stal</b>: een paard stapt rondjes in de wei, vaak met een staljongen in het midden. De andere paarden grazen.',
          '<b>Kazerne</b>: soldaten slaan op strooien poppen of oefenen samen op bevel.',
          '<b>Markt, Academie, gildehuis en kathedraal</b>: mensen maken een praatje met veel gebaren, wandelen rond en komen weer bij elkaar.',
          '<b>Bouwloods en belegwerkplaats</b>: de werklui hameren, en gaan af en toe hout of steen halen.',
          '<b>Molen</b>: bij sommige volkeren trekt een ezel de maalsteen rond.',
        ],
      },
      {
        h: 'Liever rustig?', icon: 'moon',
        p: 'Met de knop met het lopende mannetje, rechts in je stad, zet je alle beweging uit. Dan staat iedereen weer stil.',
      },
      {
        h: 'De eerste keer', icon: 'hourglass',
        p: 'Je toestel moet de nieuwe bewegingen één keer klaarmaken. Daarom staan sommige mensen in het begin nog even stil. Daarna gaat het vanzelf.',
      },
    ],
  },
  {
    id: 81,
    at: '2026-12-23T08:25:00+01:00',
    tag: 'Grafisch',
    icon: 'map',
    title: 'Grote opkuis: tekenfouten weg in de stad, in gevechten en op de wereldkaart',
    intro: 'We zijn het hele spel afgegaan op zoek naar dingen die er <b>niet juist uitzagen</b>. De regels en de sterktes zijn niet veranderd, enkel wat je ziet.',
    body: [
      {
        h: 'Gevechten', icon: 'swords',
        ul: [
          'Een <b>roverskamp</b> en een <b>open veldslag</b> liggen nu echt in het wild. Vroeger lag daar een stadsplein met een kruispunt. De rovers wonen in hutten in plaats van in platte tenten.',
          'Het <b>bordje</b> van een regiment hangt altijd bij zijn eigen soldaten. Bij schutters op de muur zweefde het soms boven de vijand.',
          'Wie op de muur sneuvelt, <b>valt eraf</b> en blijft niet meer in de lucht hangen.',
          'Een gesloopte muur of toren laat een echte <b>puinhoop</b> achter, in de kleur van jouw muren.',
        ],
      },
      {
        h: 'Je stad', icon: 'castle',
        ul: [
          'Een gebouw in aanbouw zie je nu <b>groeien</b>: eerst de fundering, dan de muren met een stelling, en op het einde de kap van het dak.',
          'Het paadje naar het <b>havenhuis</b> loopt rond het meer in plaats van over het water. Bootjes liggen netjes langs de steiger en varen met de boeg vooruit.',
          'Een verwoest barbarenkamp is een <b>afgebrande ruïne</b>.',
          'De uitleg bij het plaatsen van een muur of poort verdwijnt niet meer achter een gebouw.',
        ],
      },
      {
        h: 'Wereldkaart', icon: 'map',
        ul: [
          'Legers en karavanen vertrekken en stoppen aan de <b>rand</b> van een stad. Ze lopen niet meer over de muren. Hun reistijd blijft dezelfde.',
          'De lijnen van legers lopen <b>\'s nachts</b> niet meer over soldaten en steden heen.',
          'Karavanen hebben een echte kar, en bamboe en palmen zien er ook tijdens het laden goed uit.',
        ],
      },
    ],
  },
  {
    id: 80,
    at: '2026-12-23T08:20:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Automatische slag: eerlijkere verliezen, en alles wat klaar is telt mee',
    intro: 'We keken de <b>automatische</b> slag opnieuw na. Enkele fouten zijn opgelost, de verliezen worden eerlijker verdeeld en rammen helpen nu ook tegen torens.',
    body: [
      {
        h: 'Opgelost', icon: 'check',
        ul: [
          'Raakt je <b>smidse of onderzoek</b> klaar terwijl je leger onderweg is, dan telt dat nu altijd mee in de slag. Vroeger werd het soms vergeten. Dat geldt ook als je de slag zelf bestuurt.',
          'Troepen die <b>net voor een aanval thuiskomen</b>, verdedigen nu altijd mee. Vroeger kon de aanval verwerkt worden voordat ze binnen waren.',
          'Het venster waarin je een leger verstuurt, toont je <b>aanvalskracht met je onderzoek</b> erbij, en je reistijd met <b>hoefijzers</b>.',
        ],
      },
      {
        h: 'Verliezen per soort', icon: 'scales',
        p: [
          'Won je een slag, dan verloor elke soort in je leger hetzelfde deel. Nu verliest de soort die het <b>zwakst</b> staat tegen deze vijand het meest. Dat geldt ook voor een verdediger die wint.',
          'Een voorbeeld: 50 ridders en 100 zwaardvechters verslaan 100 boogschutters. Vroeger sneuvelden er 6 ridders en 13 zwaardvechters, nu <b>2 ridders en 24 zwaardvechters</b>: ridders rijden boogschutters omver.',
          'Alles samen verlies je even veel waarde als vroeger. Wie wint, verandert hierdoor niet.',
        ],
      },
      {
        h: 'Rammen tegen torens', icon: 'castle',
        ul: [
          'Elke ram heft nog altijd eerst <b>één muurniveau</b> op. Heb je er daarna nog over, dan schakelt elke ram <b>één torenniveau</b> uit tijdens de slag. Een katapult telt als 2 rammen.',
          'Hooguit de <b>helft</b> van de torens valt zo uit: ze blijven schieten tot ze vallen. De torens zelf verliezen na een automatische slag geen niveau.',
          'In je rapport lees je hoeveel van de torens er uitgeschakeld werd.',
        ],
      },
    ],
  },
  {
    id: 79,
    at: '2026-12-23T07:58:00+01:00',
    tag: 'Oorlog',
    icon: 'moon',
    title: 'Avondklok: \'s nachts worden er geen aanvallen meer gestuurd',
    intro: 'Van zondag- tot en met donderdagavond kan niemand nog een aanval sturen <b>vanaf 21.30 u tot 6.00 u</b> de volgende ochtend. Zo heeft iedereen een rustige avond en een rustige nacht.',
    body: [
      {
        h: 'Wanneer', icon: 'moon',
        ul: [
          'Op <b>zondag, maandag, dinsdag, woensdag en donderdag</b> begint de avondklok om <b>21.30 u</b> (Belgische tijd). De ochtend erna om <b>6.00 u</b> is ze voorbij.',
          'Op <b>vrijdag- en zaterdagavond</b> is er geen avondklok. Op zaterdag- en zondagochtend kan je dus ook vóór 6.00 u aanvallen.',
        ],
      },
      {
        h: 'Wat kan niet, en wat wel', icon: 'swords',
        ul: [
          'Je kan <b>geen enkele aanval</b> sturen: niet naar een stad, niet naar de heuvelstad en niet naar een roverskamp. Ook de computerspelers doen het dan niet.',
          'Een leger dat <b>al onderweg</b> is als de avondklok begint, komt gewoon aan. Kijk dus voor je gaat slapen nog eens op de kaart.',
          '<b>Wel</b> altijd: verkennen, troepen en grondstoffen naar je bondgenoten sturen, een vijandelijk leger tegemoet gaan, je troepen terugroepen, bouwen en trainen.',
        ],
      },
      {
        h: 'Waar zie je het', icon: 'map',
        p: 'Tik op de wereldkaart op een stad of een kamp. In de laatste drie uur voor de avondklok zie je daar hoelang je nog hebt, en tijdens de avondklok hoelang ze nog duurt.',
      },
    ],
  },
  {
    id: 78,
    at: '2026-12-22T21:31:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Rammen zijn voor muren, en torens zijn niet meer bang',
    intro: 'In een <b>automatische</b> slag vochten stormrammen mee als soldaten, en waren zelfs torens bang voor olifanten. Dat klopt nu, net als in een slag die je zelf bestuurt.',
    body: [
      {
        h: 'Stormrammen', icon: 'castle',
        ul: [
          'Een stormram heeft <b>enkel effect op muren, poorten en torens</b>. Hij vecht niet tegen soldaten en verdedigt je stad ook niet.',
          'Stuur dus altijd een <b>leger</b> mee. Rammen zonder soldaten verliezen altijd: het verzendvenster waarschuwt je.',
          'Tegen muren verandert er niets: elke ram heft nog altijd één muurniveau op.',
          '<b>Katapulten</b> vechten wel gewoon mee tegen soldaten.',
        ],
      },
      {
        h: 'Olifanten', icon: 'shield',
        ul: [
          'Enkel <b>soldaten en ruiters</b> zijn bang voor olifanten en vechten dan tot 30% zwakker. Torens, muren en dorpelingen niet meer.',
          'Nieuw: ook olifanten die <b>verdedigen</b>, maken je aanvallers bang. Hoe groter hun deel in de verdediging, hoe meer.',
          '<b>Priesters</b> nemen die angst weg, aan beide kanten.',
        ],
      },
    ],
  },
  {
    id: 77,
    at: '2026-12-22T21:09:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Speerdragers vallen ruiters veel harder aan',
    intro: 'Speerdragers waren al de beste verdediging tegen ruiters. Nu hebben ze dat voordeel ook als ze in een <b>automatische</b> slag <b>zelf aanvallen</b>.',
    body: [
      {
        h: 'Wat is er nieuw', icon: 'swords',
        p: 'Staan er ruiters tegenover je, dan krijgt een speerdrager <b>+80% aanval</b>, evenveel als de kamelenruiter. Dat geldt tegen ruiters, ridders, verkenners, strijdwagens, kamelen, vuurlansiers en olifanten.',
      },
      {
        h: 'Wat betekent dat voor jou', icon: 'shield',
        ul: [
          'Tegen 60 ridders in open veld had je vroeger zo\'n 250 speerdragers nodig om aan te vallen, nu zo\'n <b>140</b>.',
          'Een stad die enkel met ruiters verdedigd wordt, is dus kwetsbaarder. Zet er ook voetvolk of schutters bij.',
          'Tegen voetvolk, schutters, torens en muren verandert er niets. Verdedigen blijft wat speerdragers het best kunnen.',
          'In een slag die je <b>zelf bestuurt</b>, hadden speerdragers dit voordeel al.',
        ],
      },
    ],
  },
  {
    id: 76,
    at: '2026-12-22T20:45:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Automatische slag weegt gemengde legers juister',
    intro: 'In een slag die je <b>automatisch</b> laat verlopen, telt nu precies wie tegenover wie staat, ook als beide legers uit veel soorten bestaan.',
    body: [
      {
        h: 'Wat er misliep', icon: 'magnifier',
        p: 'Het spel rekende bij gemengde legers met gemiddelden. Meestal klopte de uitslag, maar soms werd een leger <b>zwakker</b> door er troepen aan toe te voegen, of telde een bonus op de verkeerde plek.',
      },
      {
        h: 'Wat is er nieuw', icon: 'scales',
        ul: [
          'Elke soort aanvaller wordt gewogen tegen <b>de verdediging die ze echt tegenover zich krijgt</b>. In een gemengd leger levert elke soort haar deel.',
          'Extra troepen maken je leger <b>nooit meer zwakker</b>. Ook verkenners of rammen erbij doen geen kwaad meer.',
          'Een bonus telt <b>enkel tegen wie hij geldt</b>. Een strijdwagen is 60% sterker tegen schutters, maar niet meer tegen de torens, muren en dorpelingen in dezelfde stad. Dat geldt ook voor de kamelenruiter, de peltast, de samoerai en de huiskarel.',
        ],
      },
      {
        h: 'Wat betekent dat voor jou', icon: 'shield',
        p: [
          'Vecht één soort tegen één andere in open veld, dan verandert er niets. Bij gemengde legers zijn de verschillen meestal klein.',
          'Val je met elite een stad aan waar weinig leger maar veel torens staan? Reken dan op wat meer tegenstand dan vroeger. Een slag die je <b>zelf bestuurt</b>, blijft zoals ze was.',
        ],
      },
    ],
  },
  {
    id: 75,
    at: '2026-12-22T18:45:00+01:00',
    tag: 'Grafisch',
    icon: 'home',
    title: 'Elk volk bouwt nu echt in zijn eigen stijl',
    intro: 'Geen zelfde gebouw met een ander kleur dak meer. <b>Chinezen</b> en <b>Turken</b> kregen een volledig nieuwe stad, en bij <b>elk volk</b> zijn er nu '
      + '<b>drie soorten huizen</b> die echt van elkaar verschillen.',
    body: [
      {
        h: 'Chinezen', icon: 'castle',
        ul: [
          'Echt <b>gebogen daken</b> met opwippende hoeken, rode zuilen en papieren ramen met traliewerk, die \'s nachts warm oplichten.',
          'Huizen: een <b>hofhuis</b> van grijze baksteen, een <b>wit huis</b> met trapgevels en een ronde lemen <b>burcht</b> met een binnenplaats.',
          'De Adelshof is een paleis zoals in de <b>Verboden Stad</b>, de kathedraal een tempel met een hoge <b>porseleinen pagode</b>, het monument de <b>Tempel van de Hemel</b>. Het gildehuis van de zijdekooplui heeft een erepoort.',
        ],
      },
      {
        h: 'Turken', icon: 'castle',
        ul: [
          'Je begint met <b>joerten</b> en tenten, en groeit naar vakwerkhuizen met erkers, rode houten huizen aan het water en stenen terrashuizen.',
          'Het gildehuis is een <b>karavanserai</b> met kamelen op de binnenplaats, de Adelshof het <b>Topkapı-paleis</b> met een tulpentuin.',
          'De kathedraal is een klooster met een <b>turkooizen kegel</b> en dansende derwisjen, het monument een moskee met vier slanke minaretten. En je wachttoren? De Galatatoren.',
        ],
      },
      {
        h: 'De andere volken', icon: 'home',
        ul: [
          '<b>Yamato</b>: hoge rieten boerderijen en een theehuis met een rode brug. <b>Grieken</b>: witte eilandhuizen met een blauwe koepel en een huis met een zuilenportiek.',
          '<b>Egypte</b>: een villa met een lotusvijver en een hoog stadshuis. <b>Babylon</b>: het rieten huis van de moerassen en een patiohuis. <b>Perzen</b>: een zuilenpaviljoen in een tuin en koepelhuizen met windtorens.',
          'De wonderen van Egypte (met een <b>sfinx</b>), Griekenland (een echte <b>gouden Athena</b>) en Perzië (het paleis van <b>Persepolis</b>) zijn vernieuwd, en elk gildehuis kreeg een eigen blikvanger.',
        ],
      },
      {
        h: 'Ook in het bouwmenu', icon: 'hammer',
        p: 'De kaartjes in het bouwmenu en in de panelen tonen nu het echte gebouw van jouw volk, zoals het in je stad komt te staan. De eerste keer worden de nieuwe beelden op de achtergrond gemaakt: '
          + 'je ziet ze dan één voor één verschijnen. Aan kosten, sterkte en opbrengst is niets veranderd.',
      },
    ],
  },
  {
    id: 74,
    at: '2026-12-22T16:45:00+01:00',
    tag: 'Seizoen',
    icon: 'crown',
    title: 'De eerste heuvelstad geeft je 24 uur de tijd',
    intro: 'Bouwt iemand het <b>eerste monument</b> van de wereld, dan staat de eerste heuvelstad er niet meer meteen. Er begint een aftelling van <b>24 uur</b> die iedereen ziet.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'clock',
        ul: [
          'Zodra het eerste monument af is, meldt de <b>Heraut</b> wie het bouwde, in de chat en met een melding op je gsm (als je die aan hebt staan).',
          'Vanaf dan loopt bovenaan het scherm de <b>aftelling</b>: 24 uur later verschijnt de eerste heuvelstad.',
          'Het zijn 24 <b>echte</b> uren, ook in een snelle wereld. Een tweede monument verandert niets aan de aftelling.',
        ],
      },
      {
        h: 'Wat betekent dat voor jou?', icon: 'swords',
        p: [
          'Niemand wordt nog verrast. Iedereen krijgt een dag om troepen te trainen, met de clan af te spreken en zelf nog een monument te bouwen, want enkel daarin kan je een relikwie bewaren.',
          'Staat er in jouw wereld al een heuvelstad, dan verandert er niets. De volgende komt zoals altijd 24 uur nadat de relikwie in een monument aankwam.',
        ],
      },
    ],
  },
  {
    id: 73,
    at: '2026-12-22T16:20:00+01:00',
    tag: 'Grafisch',
    icon: 'castle',
    title: 'Elk volk zijn eigen vesting',
    intro: 'Alle <b>muren en poorten</b> zijn opnieuw gebouwd. Ze lopen nu in één stuk door, zonder naden, en elk volk herken je aan zijn muur. '
      + 'Zoom eens goed in op je hoektorens.',
    body: [
      {
        h: 'Eén doorlopende muur', icon: 'castle',
        ul: [
          'Muurstukken, hoeken, torens en poorten sluiten <b>naadloos</b> op elkaar aan.',
          'Een muur heeft nu een <b>buitenkant</b> met kantelen en versiering, en een <b>binnenkant</b> met een weergang, trappen en ladders.',
          'Lange muren krijgen om de paar tegels een toren, en overal zie je kleine verschillen: een steunbeer, een struik, een kruik of een runensteen.',
        ],
      },
      {
        h: 'Elk volk anders', icon: 'flag',
        ul: [
          '<b>Babylon</b>: blauwe tegels met leeuwen en rozetten. <b>Egypte</b>: hiërogliefen en ronde kantelen. <b>Grieken</b>: een getrapte voet, een meander en bronzen schilden.',
          '<b>Perzen</b>: de wachters van Soesa en turkooizen koepels. <b>Yamato</b>: een hoge stenen voet met een witte muur en pannen.',
          '<b>Chinezen</b> en <b>Turken</b> hadden nog geen eigen muur: nu bouwen ze een Grote Muur met gele daken, en een vesting van steen en rode baksteen met loden spitsen.',
          '<b>Vikingen</b>: een dubbele palissade met schilden, drakenkoppen en snijwerk.',
        ],
      },
      {
        h: 'Elk niveau zie je', icon: 'up',
        p: 'Van palissade, leem of bamboe op niveau 1 tot goud en geglazuurde tegels op niveau 5. Een sterkere muur is duur geworden, dus je mag hem ook zien.',
      },
      {
        h: 'In een belegering', icon: 'swords',
        p: 'Je schutters staan nu echt op de weergang, achter de kantelen of achter de punten van de palissade. Aan de sterkte van de muur is hierdoor niets veranderd.',
      },
    ],
  },
  {
    id: 72,
    at: '2026-12-22T15:53:00+01:00',
    tag: 'Balans',
    icon: 'castle',
    title: 'Wachttorens zijn terug, en muren kosten echt iets',
    intro: 'Je kan weer <b>wachttorens</b> bouwen, ook in deze wereld. En een sterkere muur is nu een echte investering: je betaalt voor <b>elk muurstuk</b> dat er staat.',
    body: [
      {
        h: 'Wachttorens doen altijd mee', icon: 'castle',
        ul: [
          'Vanaf het Tijdperk van het Brons bouw je weer tot <b>4 wachttorens</b>. Ze schieten op wie je stad aanvalt.',
          'Ook het onderzoek <b>Torenkruisbogen</b> staat weer in de Academie.',
          'De <b>heuvelstad</b> heeft haar 4 torens terug. Hou daar rekening mee als je ze aanvalt.',
        ],
      },
      {
        h: 'Je muur verbeteren', icon: 'up',
        p: [
          'Een niveau hoger maakt je hele muur in één keer sterker. Dat was belachelijk goedkoop. Voortaan betaal je voor elk muurstuk en elke poort die er staat.',
          'Een volledige ring kost ongeveer 2.400 grondstoffen voor niveau 2, 5.400 voor niveau 3, 11.200 voor niveau 4 en 21.400 voor niveau 5. In het muurpaneel zie je de juiste prijs voor jouw stad.',
        ],
      },
      {
        h: 'Muurstukken en poorten', icon: 'hammer',
        ul: [
          'Een nieuw muurstuk kost nu <b>20 hout</b> op niveau 1, tot 200 steen, 50 hout en 40 goud op niveau 5. Muren afbreken en later terugplaatsen is dus niet goedkoper.',
          'Een poort kost 150 hout en 80 steen.',
          'Verplaatsen blijft <b>gratis</b>.',
        ],
      },
      {
        h: 'Verlies je een niveau in een slag?', icon: 'shield',
        p: 'Dat niveau herbouw je voor <b>40% van de prijs</b>. De levens van je muur herstellen nog altijd vanzelf.',
      },
    ],
  },
  {
    id: 71,
    at: '2026-12-22T15:10:00+01:00',
    tag: 'Grafisch',
    icon: 'swords',
    title: 'Al je troepen en dorpelingen opnieuw gemaakt',
    intro: 'Paarden met echte benen en spieren, soldaten met maliën, plooien en een gezicht: <b>elke figuur in het spel is opnieuw gemaakt</b>. '
      + 'Zoom eens goed in op je stad.',
    body: [
      {
        h: 'Paarden en ruiters', icon: 'swords',
        ul: [
          'De <b>benen</b> hebben nu hun echte gewrichten, en de spieren lopen in elkaar over. Dat zie je het best als ze draven of galopperen.',
          'Er zijn bruine paarden met zwarte benen, vossen met een bles en witte sokken, zwarte paarden en schimmels. Elk met manen, een zadel en stijgbeugels.',
          'Ridders rijden op een paard met een <b>kleed in de kleur van je clan</b>. Met het beste harnas uit de smidse draagt het paard zelf ook platen.',
        ],
      },
      {
        h: 'Soldaten', icon: 'shield',
        ul: [
          'Een gewatteerde kiel, maliën of een blinkend harnas: je ziet beter wat je <b>smidse</b> waard is.',
          'Mantels en wapenrokken hangen in plooien, helmen hebben klinknagels en pluimen, en een schild zit met een riem aan de arm.',
          'Elk volk en elke <b>elite-eenheid</b> kreeg haar kledij, helm en wapens opnieuw. Kijk ook eens naar de olifant, de kameel en de stormram.',
        ],
      },
      {
        h: 'Dorpelingen', icon: 'home',
        p: 'De een draagt een leren vest, de ander een halsdoek of een schort, en wie hard werkt, rolt zijn mouwen op. Ze sjouwen met echte boomstammen, stenen en manden fruit.',
      },
      {
        h: 'Goed om te weten', icon: 'clock',
        p: 'De eerste keer dat je het spel nu opent, maakt je toestel alle beelden opnieuw. Dat duurt even, en tot dan zie je hier en daar nog een eenvoudige tekening. '
          + 'Daarna staan ze klaar. Aan de sterkte van je troepen is niets veranderd.',
      },
    ],
  },
  {
    id: 70,
    at: '2026-12-22T14:45:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Zie meteen wie wie aanvalt, en hoor het als iemand zich terugtrekt',
    intro: 'Op de wereldkaart krijgt elke aanvaller een <b>eigen kleur en een eigen lijn</b>, ook als er veel legers over dezelfde weg trekken. Blaast iemand de aftocht, '
      + 'dan krijg je een <b>melding</b>. En de kathedraal en het monument wisselden van tijdperk.',
    body: [
      {
        h: 'Lijnen op de wereldkaart', icon: 'map',
        ul: [
          'Legers op dezelfde weg hebben hun lijnen nu <b>naast elkaar</b>, met pijltjes in de richting waarin ze trekken.',
          'Elke speler heeft een eigen kleur. <b>Vijanden</b> zijn warm (rood, oranje, roze, paars), <b>clanleden</b> koel (blauw, groen) en jijzelf bent <b>goud</b>.',
          'Bij elk leger staat een bordje: <b>wie naar wie</b> trekt, en over hoelang het aankomt. Meer golven van dezelfde speler staan er samen op (×2).',
          'Tik op een stad, een leger of een lijn: de andere lijnen vervagen. In de lijst <b>Onderweg</b> zie je dezelfde kleur als bolletje, en een tik toont het leger op de kaart.',
        ],
      },
      {
        h: 'Iemand trekt zich terug', icon: 'shield',
        ul: [
          'Roept een speler zijn aanval onderweg terug, dan krijg je een melding in het spel, een rapport en (als je ze aan hebt) een melding op je gsm.',
          'Ook je clanleden horen het: versterking sturen hoeft dan niet meer.',
          'Vlucht hij uit een slag die iemand zelf bestuurt, dan staat dat ook in het rapport en op het eindscherm.',
          'Welke troepen het waren, blijft geheim.',
        ],
      },
      {
        h: 'Kathedraal en monument wisselen', icon: 'crown',
        ul: [
          'De <b>kathedraal</b> kan je nu al in het <b>Tijdperk van de Gilden</b> bouwen, en daar train je dan ook je <b>priesters</b>.',
          'Het <b>monument</b> kan pas in het <b>Tijdperk van de Kroon</b>. Heb je er al een, dan blijft het gewoon staan.',
          'Wacht jouw wereld nog op het eerste monument, dan komt de eerste <b>heuvelstad</b> dus ook pas als iemand in de Kroontijd er een bouwt.',
        ],
      },
      {
        h: 'Ramen in het donker', icon: 'home',
        p: 'Verlichte ramen schijnen \'s nachts niet meer door het gebouw of de muur die ervoor staat. Hetzelfde geldt voor straatlantaarns en het vuur van de smidse.',
      },
    ],
  },
  {
    id: 69,
    at: '2026-12-22T13:45:00+01:00',
    tag: 'Grafisch',
    icon: 'map',
    title: 'Paden naar de rovers, en niemand vliegt nog over de bergen',
    intro: 'Op de wereldkaart loopt er nu een <b>pad naar elk roverskamp</b>, en legers en karavanen volgen de wegen. In je stad gaat de poort open voor '
      + 'wie erdoor komt, blijven je mensen scherp en ruisen de bomen zoals het hoort.',
    body: [
      {
        h: 'Wegen op de wereldkaart', icon: 'map',
        ul: [
          'Tussen de steden liggen wegen, en vanaf nu ook <b>paden naar elk roverskamp</b> en naar de heuvelstad. Ook als je nog alleen op de kaart staat.',
          'Legers, karavanen en relikwieën <b>volgen die wegen</b>, rond water en bergen. Vroeger trokken ze in een rechte lijn, dwars door alles heen.',
          'Ga je een leger tegemoet, dan loop je over dezelfde weg tot jullie elkaar ontmoeten.',
        ],
      },
      {
        h: 'In je stad', icon: 'home',
        ul: [
          'De <b>poort gaat open</b> voor iedereen die erdoor komt, ook voor de wacht. En ze stappen door het midden, niet meer door een toren.',
          'Je mensen en soldaten <b>blijven scherp</b> als je inzoomt en ze rondlopen. De allereerste keer moet je toestel hun beelden nog maken: dat duurt even.',
          'Bij de bomen beweegt <b>enkel het blad</b> in de wind. De stam staat stil, en een windvlaag trekt over het bos.',
        ],
      },
      {
        h: 'Goed om te weten', icon: 'clock',
        p: 'De reistijden zijn niet veranderd. Een leger is even lang onderweg als vroeger, het neemt op de kaart enkel een mooiere weg.',
      },
    ],
  },
  {
    id: 68,
    at: '2026-12-22T11:40:00+01:00',
    tag: 'Grafisch',
    icon: 'home',
    title: 'Het Vikingdorp helemaal opnieuw gebouwd',
    intro: 'Een Vikingdorp zag er nogal eentonig uit: overal dezelfde houten huizen. Nu heeft <b>elk gebouw zijn eigen vorm en kleur</b>, van '
      + 'huisjes onder gras tot een gouden koningshal.',
    body: [
      {
        h: 'Langs de huizen', icon: 'home',
        ul: [
          'Rode, gele, blauwe en witte houten huizen met <b>daken van gras vol bloemen</b>, riet of houten spanen, en drakenkoppen op de nok.',
          'Het <b>stadscentrum</b> begint als een langhuis onder het gras en groeit uit tot een hal met een gouden dak.',
          'De kazerne is een hal vol schilden, de smidse een ronde toren, de opslag staat op stenen poten en op de markt staan gestreepte tenten. Bij de '
            + 'bouwloods timmeren ze aan een langschip, en het gildehuis is een rij koopmanshuizen.',
        ],
      },
      {
        h: 'De grote gebouwen', icon: 'crown',
        ul: [
          'De <b>kathedraal</b> is een staafkerk: dak boven dak, met draken op elke hoek.',
          'Het <b>monument</b> is Yggdrasil, de wereldboom. Met elk niveau groeit hij, en op het hoogste niveau krijgt hij gouden bladeren.',
          'Aan het water staan botenhuizen, en later een langschip met een gestreept zeil.',
        ],
      },
      {
        h: 'Muren, akkers en straten', icon: 'shield',
        p: 'De muur is een rij gepunte palen, later op een stenen wal en vol schilden. De poorten hebben drakenkoppen en fakkels. Op de akkers '
          + 'staat gerst en droogt het hooi, rond het plein staan runenstenen en gesneden palen, en buiten de muur groeien berken en sparren.',
      },
      {
        h: 'Goed om te weten', icon: 'clock',
        p: 'Enkel het uitzicht verandert: aan kosten, sterkte en bouwtijden is niets gewijzigd, en al je gebouwen staan waar ze stonden. De <b>eerste '
          + 'keer</b> maakt je toestel de nieuwe beelden aan; zolang zie je hier en daar nog een oude tekening.',
      },
    ],
  },
  {
    id: 67,
    at: '2026-12-22T11:00:00+01:00',
    tag: 'Grafisch',
    icon: 'star',
    title: 'De vallei in een nieuw kleed',
    intro: 'Het hele spel is opnieuw getekend: de wereldkaart, je stad, de gebouwen, je soldaten en de veldslagen. En wie door je stad '
      + 'wandelt, <b>stapt nu echt</b> en loopt niet meer door gebouwen.',
    body: [
      {
        h: 'De wereldkaart', icon: 'map',
        ul: [
          'De vallei is nu een echt <b>eiland</b>: heldere kusten met branding, diepe zee met bootjes, ruige bergen met sneeuw en bossen van '
            + 'losse bomen.',
          'Elke stad staat er in het klein op, met haar eigen gebouwen, muren, poorten en wonder. Zo zie je meteen met welk volk je te maken hebt. '
            + 'Rond Egyptische en Perzische steden wordt het land droger en zanderiger.',
          'Legers trekken als een <b>stoet met een vaandel</b> over heuvels en dalen. Van een vijandelijk leger zie je nog altijd niet wat het meeheeft.',
          'Nieuwe naambordjes. Uitgezoomd toont een roverskamp enkel een zegel met zijn niveau: een gouden rand betekent een rijke buit, een groen '
            + 'puntje een nieuw kamp.',
        ],
      },
      {
        h: 'Je stad', icon: 'castle',
        ul: [
          'Dorpelingen en soldaten zetten <b>echte stappen</b>: hun voeten blijven op de grond staan, en wie haast heeft, loopt of galoppeert.',
          'Iedereen neemt de <b>straat</b>, rond je gebouwen en door je poorten.',
          'Mooiere daken, muren en akkers, nieuwe bomen, levend water en wolken van nevel over wat je nog niet verkend hebt.',
        ],
      },
      {
        h: 'De veldslagen', icon: 'swords',
        ul: [
          'Slagen, stoten en schoten zijn vloeiender, met stof, rook en brokstukken. Een zware inslag laat het beeld even schudden.',
          'Gesneuvelden vallen en blijven liggen, pijlen steken in de grond en paarden galopperen bij een stormloop.',
        ],
      },
      {
        h: 'Goed om te weten', icon: 'clock',
        p: 'Aan de regels verandert niets. De <b>eerste keer</b> maakt je toestel alle nieuwe beelden aan: dat duurt ongeveer een halve minuut, en '
          + 'zolang zie je hier en daar nog een oude tekening. Daarna staan ze klaar. Wil je het rustiger? Dan is er nog altijd de knop '
          + '<b>Rustige stad</b>.',
      },
    ],
  },
  {
    id: 66,
    at: '2026-12-22T09:45:00+01:00',
    tag: 'Balans',
    icon: 'crown',
    title: 'Edelmannen vertragen het leger van je vijand',
    intro: 'Een gewonnen aanval met een edelman doet nu meer dan de trouw verlagen: zolang de trouw van een stad <b>onder 100</b> staat, '
      + 'traint die stad haar leger op <b>70%</b> van de gewone snelheid.',
    body: [
      {
        h: 'Wat betekent dat?', icon: 'target',
        ul: [
          'Een troep die gewoon 10 minuten vraagt, duurt dan ruim <b>14 minuten</b>. Ook wat al in de wachtrij staat, gaat trager; wat al '
            + 'getraind was, blijft behouden.',
          'Het geldt voor alle troepen: voetvolk, schutters, ruiters, elite, belegeringstuig, priesters en edelmannen. '
            + '<b>Dorpelingen</b>, bouwen en onderzoek gaan gewoon door.',
          'Een <b>vazal</b> heeft trouw 0 en traint dus ook trager, tot hij weer vrij is.',
        ],
      },
      {
        h: 'Hoe raak je ervan af?', icon: 'shield',
        p: 'Zodra je trouw weer 100 is, traint je leger meteen op volle snelheid. Na een edelman is er eerst 12 uur onrust, daarna herstelt de '
          + 'trouw vanzelf. Met een <b>kathedraal</b> en een <b>monument</b> gaat dat een stuk sneller. In je gebouwen en bij Trouw van je volk zie '
          + 'je of je leger trager traint, en op de wereldkaart zie je het bij de stad van een ander.',
      },
    ],
  },
  {
    id: 65,
    at: '2026-12-22T09:30:00+01:00',
    tag: 'Nieuw seizoen',
    icon: 'crown',
    title: 'Het nieuwe seizoen: 4 tegen 4, met vaste clans',
    intro: 'Het volgende seizoen spelen we met <b>twee clans van vier</b>. De clan die je krijgt, hou je tot het einde. Ook de relikwieën, '
      + 'de elitetroepen, het wild in je gebied en de markt veranderen. De clans, de relikwiepunten en de wachttorens gelden vanaf '
      + '<b>de nieuwe wereld</b>.',
    body: [
      {
        h: 'Twee clans, elk in haar eigen helft', icon: 'flag',
        ul: [
          'Wie inschrijft, komt <b>willekeurig</b> in een van de twee clans, altijd in de kleinste. Na acht spelers is de wereld vol.',
          'Van clan wisselen, uitnodigen, iemand buitenzetten of een bondgenoot verraden kan niet meer.',
          'Alle steden liggen op een <b>cirkel</b> rond het midden, elke clan in haar eigen helft van de kaart: bondgenoten wonen dus dichtbij.',
          'Er zijn geen computerspelers, en de spelleider kiest of er <b>wachttorens</b> zijn. Zonder wachttorens heeft ook de heuvelstad er geen.',
        ],
      },
      {
        h: 'Relikwieën worden vaste punten', icon: 'relic',
        p: [
          'Hou een heuvelstad <b>24 uur in totaal</b> en je clan krijgt een relikwie, in een stad met een monument. Daarna moet ze '
            + '<b>24 uur aan een stuk</b> in een stad van je clan blijven. Lukt dat, dan verdwijnt ze uit het spel en krijgt je clan een '
            + '<b>vast punt</b> dat niemand nog kan afpakken.',
          'Wordt ze in die tijd gestolen, dan begint de klok opnieuw, bij de dief. Zelf een relikwie verplaatsen kan niet meer. '
            + 'De <b>eerste clan met 4 punten wint</b>. Op de wereldkaart zie je de stand en hoelang het nog duurt.',
        ],
      },
      {
        h: 'Elitetroepen in evenwicht, met oude rivalen', icon: 'swords',
        p: [
          'Alle elitetroepen zijn herbekeken: voor dezelfde grondstoffen zijn ze nu ongeveer even sterk, zonder zwakke uitschieters. '
            + 'Vooral de strijdwagen, kamelenruiter, peltast, samoerai, leeuwenwacht en berserker veranderden.',
          'Elk volk vecht <b>6% beter</b> tegen één oude rivaal, en één ander volk vecht 6% beter tegen jou. De Grieken zijn '
            + 'bijvoorbeeld sterker tegen de Perzen, maar de Vikingen zijn sterker tegen de Grieken. Je ziet het bij het kiezen van je volk, bij een stad op de '
            + 'wereldkaart en in je rapporten.',
        ],
      },
      {
        h: 'Elk volk zijn eigen dier', icon: 'target',
        p: [
          'Geen everzwijnen meer overal: Egypte heeft <b>nijlpaarden</b>, Griekenland <b>steenbokken</b>, Yamato <b>sikaherten</b>, '
            + 'Babylon <b>oerossen</b>, Perzië <b>luipaarden</b>, China <b>tijgers</b>, de Turken <b>beren</b> en de Vikingen <b>elanden</b>.',
          'Dood het dier met een paar soldaten. Het blijft daarna liggen: tik het nog eens aan met een groep (soldaten of een dorpeling) om '
            + 'het te <b>slachten</b>. Dat levert 250 voedsel op. In het stadsoverzicht kan je ook gewoon op Slachten tikken.',
        ],
      },
      {
        h: 'Zelf verzamelen loont altijd meer dan ruilen', icon: 'scales',
        p: 'Handelaars op de markt rekenen nu in <b>werk</b>: je krijgt 60 tot 88% van wat je dorpelingen er zelf in dezelfde tijd van '
          + 'hadden gemaakt. Iedereen op voedsel zetten en alles omruilen voor goud of steen is dus niet meer de beste keuze. Zet je '
          + 'dorpelingen op wat je nodig hebt, en gebruik de markt voor een overschot. In je markt zie je precies wat je voor 100 krijgt.',
      },
    ],
  },
  {
    id: 64,
    at: '2026-12-19T12:40:00+01:00',
    tag: 'Grafisch',
    icon: 'move',
    title: 'Elk mannetje kijkt waar het naartoe loopt',
    intro: 'Soldaten, dorpelingen, ruiters, olifanten, rammen en zelfs de schapen en everzwijnen kijken nu in <b>8 richtingen</b>. '
      + 'Vroeger liepen ze altijd schuin naar voren, naar links of naar rechts, ook als ze naar boven of opzij gingen.',
    body: [
      {
        h: 'Wat zie je?', icon: 'people',
        ul: [
          'Wie naar boven loopt, zie je op de <b>rug</b>; wie naar je toe komt, van <b>voren</b>; wie opzij gaat, van <b>opzij</b>.',
          'In een veldslag kijken soldaten naar hun <b>doelwit</b>: boogschutters mikken echt op wie ze beschieten, een ram staat met zijn kop naar de poort.',
          'Het licht van de zon valt altijd van dezelfde kant als bij de gebouwen, en het schild blijft aan de juiste arm.',
          'Paarden, olifanten, wagens en belegeringstuig hebben een schaduw die meedraait.',
        ],
      },
      {
        h: 'De eerste keer', icon: 'hourglass',
        p: 'Je toestel maakt elke nieuwe richting één keer aan en bewaart ze daarna. Zolang een richting nog niet klaar is, '
          + 'zie je even de oude versie; dat duurt hooguit een paar tellen.',
      },
    ],
  },
  {
    id: 63,
    at: '2026-12-19T11:57:00+01:00',
    tag: 'Gevechten',
    icon: 'book',
    title: 'Onderzoek telt in elke slag, en de Academie zegt hoe',
    intro: 'Elk onderzoek uit de Academie dat met vechten te maken heeft, helpt je nu in een <b>live slag</b> én in een '
      + '<b>automatisch uitgerekende slag</b>, als aanvaller en als verdediger. Bij elk onderzoek zie je voortaan wat het in beide doet.',
    body: [
      {
        h: 'Waar zie je het?', icon: 'book',
        p: 'Open je <b>Academie</b>. Onder elk onderzoek staan twee regels: <b>Live slag</b> (als je zelf bestuurt of de computer je '
          + 'troepen leidt) en <b>Automatisch</b> (als de slag in één keer uitgerekend wordt). Bij Hoefijzers staat ook wat het op de '
          + 'wereldkaart doet.',
      },
      {
        h: 'Wat verandert er in een automatische slag?', icon: 'scales',
        ul: [
          'Onderzoek voor de aanval (Strijdkreet, Vuurpijlen, Taxusboog, Pijlenregen, Lansen, Flankrit) telde enkel als je aanviel. '
            + 'Nu helpt het ook als je <b>verdedigt</b>. Flankrit maakt je ruiterij bijvoorbeeld altijd 10% sterker.',
          '<b>Schildmuur</b> en <b>Krijgsdrill</b> telden enkel als je verdedigde. Nu helpen ze ook in de aanval. Met Schildmuur '
            + 'heeft je voetvolk in de aanval ook minder last van de torens van de vijand.',
          '<b>Hoefijzers</b> deed niets in de slag zelf. Nu is je ruiterij er 5% sterker door.',
          '<b>Vuurpijlen</b> en <b>Brandende projectielen</b> maken de torens van de vijand enkel nog zwakker als je echt schutters '
            + 'of katapulten meestuurt.',
          'Rammen, katapulten, priesters en edelmannen krijgen geen bonus van onderzoek, net zoals in een live slag.',
        ],
      },
      {
        h: 'Wat blijft hetzelfde?', icon: 'castle',
        p: 'Kokende pek, Torenkruisbogen en IJzerbeslag helpen je stad zoals vroeger, in beide soorten slag: met pek telt je muur '
          + 'een half niveau hoger, je wachttorens zijn 20% sterker en je muur houdt langer stand tegen rammen. In een live slag '
          + 'verandert er niets.',
      },
    ],
  },
  {
    id: 62,
    at: '2026-12-18T18:15:00+01:00',
    tag: 'Grafisch',
    icon: 'castle',
    title: 'Geen zwarte grond meer na een pauze',
    intro: 'Stond het spel een paar uur op de achtergrond (vooral de app op je gsm), dan was de grond van je stad soms <b>zwart</b> '
      + 'als je terugkwam: enkel de straten, gebouwen en bomen stonden er nog. Dat is opgelost.',
    body: [
      {
        h: 'Wat was er mis?', icon: 'magnifier',
        p: 'Het spel tekent de grond, de texturen, de wereldkaart en heel wat gebouwen en figuren één keer en bewaart ze in het geheugen '
          + 'van de grafische chip. Staat de app lang op de achtergrond, dan maakt je gsm dat geheugen soms vrij, zonder het te zeggen. '
          + 'Het spel tekende daarna met lege afbeeldingen.',
      },
      {
        h: 'Wat doet het spel nu?', icon: 'check',
        ul: [
          'Als je terugkomt naar het spel (en verder om de halve minuut) kijkt het na of die afbeeldingen er nog zijn.',
          'Zijn ze leeg, dan tekent het alles opnieuw: de grond, de wereldkaart, muren, bomen, figuren en de 3D-beelden. '
            + 'Dat duurt hooguit een paar tellen; je hoeft niets te doen.',
          'Loopt het tekenen van één beeld toch op een fout, dan tekent het spel gewoon verder in plaats van stil te blijven staan.',
        ],
      },
    ],
  },
  {
    id: 61,
    at: '2026-12-18T15:30:00+01:00',
    tag: 'Heuvelstad',
    icon: 'crown',
    title: 'Nieuwe heuvelstad 24 uur na de relikwie',
    intro: 'Een nieuwe heuvelstad komt niet meer op een willekeurig moment. Ze verschijnt <b>24 uur nadat de relikwie</b> van de vorige '
      + 'heuvelstad in het monument van haar eigenaar aankomt. Zo weet iedereen ruim op voorhand wanneer de volgende strijd begint.',
    body: [
      {
        h: 'Hoe werkt het?', icon: 'hourglass',
        ul: [
          'Houdt een clan de heuvelstad 24 uur, dan verdient ze een relikwie en verdwijnt de stad. De relikwie reist naar een monument van de clan.',
          'Zodra ze vertrekt, staat de aftelling bovenaan: <b>aankomst van de relikwie + 24 uur</b>. Kiest de koning nog wie de relikwie krijgt, '
            + 'dan zie je even "24 u na aankomst van de relikwie".',
          'Gaat de relikwie verloren (niemand van de clan heeft een monument), dan verschijnt de nieuwe heuvelstad 24 uur na het einde van de ronde.',
          'De plaats blijft een verrassing: eender waar op de kaart, telkens in de andere helft dan de vorige.',
        ],
      },
      {
        h: 'De volgende heuvelstad', icon: 'crown',
        p: 'De relikwie van De Sterrenburcht kwam vandaag om 10.06 uur aan. De volgende heuvelstad verschijnt dus '
          + '<b>zaterdag 19 december om 10.06 uur</b> (en niet meer zondagavond).',
      },
    ],
  },
  {
    id: 60,
    at: '2026-12-17T19:00:00+01:00',
    tag: 'Vazallen',
    icon: 'crown',
    title: 'Eén edelman per aanval',
    intro: 'Rechtgezet: meer edelmannen in hetzelfde leger verlaagden de trouw meer dan één keer. Dat klopt niet. '
      + 'Een aanval verlaagt de trouw nu weer <b>één keer</b>. Wil je de trouw verder verlagen, dan stuur je een <b>aparte aanval</b> met je volgende edelman.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'crown',
        ul: [
          'Je stuurt nog maar <b>één edelman per aanval</b> mee. In het venster <b>Vertrekken</b> kies je er hooguit één.',
          'Wint je leger, dan daalt de trouw één keer: de eerste aanval op een stad met volle trouw <b>−50</b>, elke volgende <b>−30</b> '
            + '(<b>−35</b> met een Adelshof op niveau 3).',
          'Om een trouwe stad je <b>vazal</b> te maken, heb je dus <b>3 gewonnen aanvallen</b> met een edelman nodig (100 → 50 → 20 → 0). '
            + 'Ze mogen vlak na elkaar aankomen, of later: na elke aanval herstelt de trouw 12 uur niet (onrust).',
          'Je edelman blijft achter de linies: wint je leger, dan overleeft hij en kan hij opnieuw mee. Verliest je leger, dan sneuvelt hij.',
          'Dit geldt ook voor de computerspelers. Een leger dat al onderweg was met meer edelmannen, verlaagt de trouw ook maar één keer; '
            + 'de andere edelmannen keren gewoon mee terug.',
        ],
      },
    ],
  },
  {
    id: 59,
    at: '2026-12-17T17:15:00+01:00',
    tag: 'Vazallen',
    icon: 'crown',
    title: 'Edelmannen blijven achter de linies, priesters geven meer moed',
    intro: 'Een edelman vecht niet meer mee: hij wacht achteraan tot de slag beslist is. <b>Win je</b>, dan komen al je edelmannen '
      + 'de stad in en daalt de trouw. <b>Verlies je</b>, dan sneuvelen ze. En priesters helpen je leger nu veel meer, ook als je de slag '
      + 'niet zelf bestuurt.',
    body: [
      {
        h: 'Edelmannen: winnen is genoeg', icon: 'crown',
        ul: [
          'Vroeger sneuvelden edelmannen mee met de rest van je leger, ook als je de slag nipt won. Daardoor lukte het bijna nooit '
            + 'om een speler vazal te maken.',
          'Nu blijven ze <b>achter de linies</b>. Wint je leger, ook al is het nipt, dan leven <b>al</b> je edelmannen en verlaagt elke edelman de trouw. '
            + 'Met 3 edelmannen is een trouwe stad zo in één gewonnen aanval je <b>vazal</b>.',
          'Verliest je leger, dan sneuvelen al je edelmannen.',
          'Edelmannen vechten zelf niet: stuur je enkel edelmannen, dan verlies je altijd. Het venster <b>Vertrekken</b> waarschuwt je daarvoor.',
          'In een slag die je zelf bestuurt, staan je edelmannen niet op het slagveld. Ze komen pas na de overwinning.',
          'Let op: dit geldt ook voor de computerspelers. Een sterk leger thuis, muren en torens blijven de beste bescherming.',
        ],
      },
      {
        h: 'Priesters: meer moed in de automatische slag', icon: 'swords',
        ul: [
          'Eén priester geeft nu steun aan <b>30</b> soldaten (was 15), en volle steun is <b>+15%</b> kracht (was +10%).',
          'Een leger van 300 soldaten heeft dus 10 priesters nodig voor de volle steun. Met 3 à 5 priesters krijg je al +5 à 7%.',
          'Genoeg priesters nemen ook de angst voor olifanten weg, zoals vroeger.',
          'In een slag die je <b>zelf bestuurt</b> verandert er niets: soldaten bij een priester verliezen minder moed en vluchten later.',
        ],
      },
    ],
  },
  {
    id: 58,
    at: '2026-12-17T16:45:00+01:00',
    tag: 'Vazallen',
    icon: 'crown',
    title: 'De edelman is goedkoper',
    intro: 'Een edelman kost nu <b>14.000</b> grondstoffen in plaats van 19.000: een kwart minder. '
      + 'Een poging om iemand vazal te maken is zo minder duur, ook als het misloopt.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'crown',
        ul: [
          'Een edelman kost nu <b>4000 voedsel, 3000 hout, 2000 steen en 5000 goud</b> (was 5000, 4000, 3000 en 7000).',
          'Opleiden duurt nog altijd 4 uur in het <b>Adelshof</b>, en hij werkt zoals vroeger: wint je leger en overleeft hij, '
            + 'dan daalt de trouw van die stad. Bij 0 wordt ze je <b>vazal</b>.',
          'Een edelman die thuis staat, telt nu iets minder punten mee voor je stad, omdat hij minder kost.',
        ],
      },
      {
        h: 'Waarom?', icon: 'scales',
        p: 'Tot nu toe werd nog geen enkele speler vazal gemaakt, hoewel er wel pogingen waren. Edelmannen sneuvelen vaak, '
          + 'ook in een gewonnen aanval, en dat kostte telkens veel. Met een goedkopere edelman kun je het makkelijker opnieuw proberen.',
      },
    ],
  },
  {
    id: 57,
    at: '2026-12-16T21:20:00+01:00',
    tag: 'Grafisch',
    icon: 'moon',
    title: 'Je stad bij nacht: echte lampen achter de ramen',
    intro: 'Na zonsondergang brandt er nu licht <b>achter de ramen zelf</b>, in plaats van grote gele vlekken op de gevels. '
      + 'En je stad leeft: hier en daar gaat een lamp aan of uit, alsof de bewoners gaan slapen of wakker worden.',
    body: [
      {
        h: 'Rustiger licht', icon: 'moon',
        ul: [
          'Enkel de ramen die je echt ziet, lichten op. Vroeger scheen het licht van ramen aan de achterkant door muren en daken heen, '
            + 'en werden grote gebouwen zoals het <b>Adelshof</b> en de <b>kathedraal</b> één witte vlek.',
          'De ruitjes gloeien warm geel, het houten kozijn blijft donker, met een zachte gloed errond.',
        ],
      },
      {
        h: 'Bewoners gaan slapen en worden wakker', icon: 'clock',
        ul: [
          '\'s Avonds brandt bijna overal licht. Na middernacht gaan steeds meer lampen uit; rond <b>4 uur</b> is je stad het donkerst.',
          'Tegen de ochtend worden de bewoners wakker en gaan de lampen weer aan.',
          'Af en toe zie je één raam aangaan (een lamp wordt aangestoken) of uitgaan. Dat volgt de klok: iedereen ziet in jouw stad '
            + 'dezelfde ramen branden.',
        ],
      },
    ],
  },
  {
    id: 56,
    at: '2026-12-16T17:00:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Live veldslagen zonder "De server is even overbelast"',
    intro: 'Tijdens een zelf bestuurde slag kreeg je soms de melding <b>De server is even overbelast</b>, of leek de slag even te '
      + 'haperen. De server rekent een slag nu in kleinere stukjes, zodat dat veel minder zou mogen gebeuren.',
    body: [
      {
        h: 'Wat er verandert', icon: 'swords',
        ul: [
          'Een slag die je zelf bestuurt, <b>opent vanzelf</b> zodra ze kan beginnen, ook als je vooraf "zelf besturen" koos in de '
            + 'aftelbalk. Je ziet heel even <i>Het slagveld wordt klaargemaakt…</i>.',
          'Liep de slag even achter (bijvoorbeeld na een slechte verbinding), dan haalt de server dat nu <b>rustig in</b> in plaats '
            + 'van alles in één keer. Je merkt daar niets van: je scherm rekent zelf verder.',
          'Wie niet meevecht, merkt niets meer van andermans slag: je stad, je knoppen en je acties werken gewoon door.',
          'Ook een <b>oefenslag</b>, <b>zelf verdedigen tegen een overval</b> en het aanvaarden van een <b>vriendschappelijke slag</b> '
            + 'werken zo: je keuze telt meteen, en het slagveld verschijnt een tel later.',
        ],
      },
    ],
  },
  {
    id: 55,
    at: '2026-12-15T15:00:00+01:00',
    tag: 'Gevechten',
    icon: 'castle',
    title: 'Muren tellen echt: breng rammen mee',
    intro: 'Een stad met een goede muur is nu veel moeilijker in te nemen <b>zonder rammen of katapulten</b>, zowel in een automatische '
      + 'als in een zelf bestuurde slag. En wie verliest, ziet zijn muur <b>beschadigd</b> achter: ze verliest levens, kan een niveau '
      + 'zakken en er kunnen muurstukken in puin liggen.',
    body: [
      {
        h: 'Aanvallen zonder rammen of katapulten', icon: 'swords',
        ul: [
          'Zwaarden en speren hakken nog wel op een poort, maar <b>heel traag</b>. Ruiters kunnen bijna niets tegen een muur. '
            + 'Hoeveel soldaten er ook tegelijk hakken, de poort houdt het een hele tijd.',
          'In een automatische slag maakt een muur <b>je aanval zwakker</b> en <b>de verdediging sterker</b>, meer naarmate de muur hoger is. '
            + '100 ridders tegen een stad met muur 5 hebben het dus lastig.',
          'Elke <b>ram</b> (een katapult telt als twee) neemt één niveau van die muur weg. Met een paar rammen erbij is een muur geen probleem meer.',
          'Ook opgelost: soms glipte een soldaat in een zelf bestuurde slag door een muur zonder bres. Dat kan niet meer.',
        ],
      },
      {
        h: 'Een muur die verliest, raakt beschadigd', icon: 'shield',
        ul: [
          'Verlies je een verdediging, dan verliest je muur <b>levens</b>. Een bestorming zonder rammen kost een beetje, rammen kosten veel meer.',
          'Valt de muur op 0%, dan <b>zakt ze een niveau</b>. Je kan haar daarna gewoon opnieuw verbeteren.',
          'Rammen en katapulten slaan ook <b>bressen</b>: die muurstukken liggen in puin en je stad is open tot je ze opnieuw plaatst.',
          'Een beschadigde muur verdedigt minder goed. Sla je een aanval af, dan kost dat je muur niets.',
        ],
      },
      {
        h: 'Je muur herstellen', icon: 'hammer',
        p: 'Tik op je muur: bovenaan zie je <b>Staat van de muur</b>. Je dorpelingen herstellen haar vanzelf, traag. Wil je niet wachten, '
          + 'tik dan op <b>Herstellen</b> en betaal hout en steen. Wie de muur een niveau verbetert, heeft ze ook meteen weer helemaal heel.',
      },
      {
        h: 'Wat betekent dit voor jou?', icon: 'flag',
        p: 'Bouw je muur hoger: zonder rammen houdt ze nu echt iets tegen. Ga je zelf aanvallen, neem dan rammen of katapulten mee. '
          + 'In het rapport van een slag lees je hoeveel de muur verloor.',
      },
    ],
  },
  {
    id: 54,
    at: '2026-12-14T18:00:00+01:00',
    tag: 'Clans',
    icon: 'team',
    title: 'Deel je rapporten met je clan',
    intro: 'Een verkenning die toont hoe zwak je buur is? Een nederlaag waar je clan van moet leren? Je kan nu elk rapport '
      + '<b>delen in de clanchat</b>, met een korte opmerking erbij.',
    body: [
      {
        h: 'Zo deel je een rapport', icon: 'scroll',
        ul: [
          'Open een rapport. Onderaan staat <b>Deel dit rapport met je clan</b>.',
          'Schrijf er eventueel een opmerking bij (bv. "Nu aanvallen, hij heeft enkel boogschutters!") en tik op <b>Delen</b>.',
          'In de clanchat verschijnt een kaartje met de titel en de uitslag. Je clanleden krijgen een melding zoals bij een gewoon bericht.',
        ],
      },
      {
        h: 'Wat je clan ziet', icon: 'team',
        ul: [
          'Tik op het kaartje in de clanchat: je ziet het <b>hele rapport</b>, met wie het deelde en de opmerking.',
          'Verliep de slag automatisch? Dan kan je clan ook <b>de replay bekijken</b> (zolang ze bestaat, 24 uur).',
          'Enkel je eigen clan ziet een gedeeld rapport. Andere clans en de chat voor iedereen zien niets.',
        ],
      },
      {
        h: 'Goed om te weten', icon: 'flag',
        p: 'Je deelt een rapport één keer met je clan. Wissel je later van clan, dan kan je het opnieuw delen met je nieuwe clan; '
          + 'je oude clan houdt wat je daar deelde.',
      },
    ],
  },
  {
    id: 53,
    at: '2026-12-14T17:05:00+01:00',
    tag: 'Seizoen',
    icon: 'crown',
    title: 'Nieuw seizoen: wie bouwt het eerste monument?',
    intro: 'In het nieuwe seizoen begint iedereen opnieuw <b>van nul</b>. De eerste heuvelstad verschijnt pas als de <b>eerste speler een monument</b> '
      + 'gebouwd heeft. Daarna komen er <b>3 per week</b>, op onverwachte momenten. Het wordt een race!',
    body: [
      {
        h: 'Iedereen opnieuw van nul', icon: 'castle',
        p: 'Met de nieuwe wereld krijgt iedereen een nieuwe stad: geen gebouwen, geen leger, geen relikwieën. Er is ook geen vaste datum meer '
          + 'voor de eerste heuvelstad. Jullie bepalen zelf wanneer de strijd begint.',
      },
      {
        h: 'De race naar het monument', icon: 'crown',
        ul: [
          'Zodra <b>één speler</b> een monument heeft (het eerste niveau is af), verschijnt de eerste heuvelstad. Computerspelers tellen niet mee.',
          'De Heraut meldt in de chat wie het eerste monument bouwde.',
          'Ze verschijnt <b>meteen</b>, ook als dat midden in de nacht is.',
          'Tot dan staat bovenaan het scherm: "Heuvelstad: na het eerste monument".',
        ],
      },
      {
        h: 'Waarom een monument?', icon: 'relic',
        p: 'Een relikwie kan enkel in een <b>monument</b> bewaard worden. Een clan zonder monument kan de heuvelstad wel veroveren, maar haar '
          + 'relikwie gaat dan verloren. Hoe sneller jij en je clanleden een monument hebben, hoe eerder jullie echt meedingen.',
      },
      {
        h: 'Daarna: 3 per week', icon: 'hourglass',
        ul: [
          'Na de eerste komen er <b>3 heuvelsteden per week</b> (nu zijn dat er 2), telkens op een willekeurig moment overdag (tussen 9 en 22 uur).',
          'Er zit minstens anderhalve dag tussen twee heuvelsteden.',
          'Ze verschijnen zoals nu overal op de kaart, om beurten links en rechts, tot een clan <b>4 relikwieën</b> heeft.',
        ],
      },
      {
        h: 'Vanaf wanneer?', icon: 'clock',
        p: 'Vanaf het <b>nieuwe seizoen</b>, als de nieuwe wereld start. In de wereld van nu blijft alles zoals het is.',
      },
    ],
  },
  {
    id: 52,
    at: '2026-12-14T17:00:00+01:00',
    tag: 'Koning van de Heuvel',
    icon: 'relic',
    title: 'Volgend seizoen: de relikwieën worden geheim',
    intro: 'Vanaf het <b>nieuwe seizoen</b> weet je niet meer waar de relikwieën van andere clans liggen. Je ontdekt het pas als je '
      + 'een stad aanvalt of verkent. En wat je ontdekt, is misschien al lang verhuisd …',
    body: [
      {
        h: 'Wat zie je nog?', icon: 'magnifier',
        ul: [
          'De relikwieën van je <b>eigen clan</b> zie je zoals altijd: waar ze liggen en waar ze naartoe reizen.',
          'Van andere clans zie je op de kaart <b>niets</b> meer: geen gouden glinstering bij hun steden, geen relikwie die over de kaart reist.',
          'In de Ranglijst zie je nog wel <b>hoeveel</b> relikwieën elke clan heeft, maar niet waar ze liggen.',
        ],
      },
      {
        h: 'Zelf ontdekken', icon: 'target',
        ul: [
          'Val je een stad aan, of slaagt je <b>verkenning</b>, dan lees je in het rapport of daar een relikwie ligt.',
          'Ligt er een, dan ziet <b>je hele clan</b> bij die stad een gouden glinstering met een vraagteken. Andere clans zien niets.',
          'Tik op de stad: je ziet wanneer en door wie de relikwie ontdekt werd.',
        ],
      },
      {
        h: 'Oud nieuws kan bedriegen', icon: 'hourglass',
        p: ['Wat je clan ontdekt, blijft op de kaart staan, ook als de relikwie intussen verplaatst werd. Pas als je <b>diezelfde stad</b> '
          + 'opnieuw aanvalt of verkent en ze is weg, verdwijnt het teken. Tot je ergens anders een relikwie vindt.',
        'Dat opent de deur voor listen: laat de vijand maar een stad belegeren waar al lang niets meer ligt.'],
      },
      {
        h: 'Verplaatsen: 4 uur aankondiging, daarna 24 uur rust', icon: 'move',
        ul: [
          'Verplaats je een relikwie, dan hoort <b>iedereen</b>: "Een relikwie wordt verplaatst." Niemand weet van wie, of waarheen.',
          'Ze vertrekt pas <b>4 uur</b> na je beslissing (nu is dat 2 uur). Tot dan ligt ze nog in je stad en kan ze gestolen worden.',
          'Eens aangekondigd, kan je het <b>niet meer afblazen</b>: de relikwie vertrekt na 4 uur, wat er ook gebeurt.',
          'Is ze aangekomen, dan kan ze na <b>24 uur</b> weer verplaatst worden (nu is dat 48 uur).',
          'Ook een gestolen of in de heuvelstad verdiende relikwie reist in het geheim naar haar monument.',
          'Wordt er een relikwie <b>gestolen</b>, dan meldt de Heraut welke <b>clan</b> ze stal, maar niet bij wie of waarheen ze gaat.',
        ],
      },
      {
        h: 'Vanaf wanneer?', icon: 'clock',
        p: 'Vanaf het <b>nieuwe seizoen</b>, als de nieuwe wereld start. In het seizoen van nu verandert er niets. '
          + 'Of de relikwieën geheim zijn, kiest de beheerder bij de start van de wereld (standaard: geheim). De 4 uur en de 24 uur gelden altijd.',
      },
    ],
  },
  {
    id: 51,
    at: '2026-12-14T11:45:00+01:00',
    tag: 'Seizoen',
    icon: 'scroll',
    title: 'Seizoensoverzicht: wie was de grootste plunderaar?',
    intro: 'Zodra een clan 4 relikwieën heeft en het seizoen gedaan is, krijg je een <b>seizoensoverzicht</b>: per statistiek een ranglijst '
      + 'met een podium, en de nummer 1 krijgt een <b>eretitel</b>. Tot dan blijft alles geheim.',
    body: [
      {
        h: 'Wat wordt er bijgehouden?', icon: 'trophy',
        ul: [
          'Meeste <b>speeltijd</b> (De Onvermoeibare).',
          'Meeste <b>aanvallen gedaan</b> (De Oorlogszuchtige) en <b>binnengekregen</b> (Het Mikpunt).',
          'Meeste <b>leger kwijtgeraakt</b> (De Grafdelver) en <b>verslagen</b> (De Slachter).',
          'Meeste <b>buit gestolen</b> (De Plunderaar) en <b>verloren</b> (De Melkkoe).',
          'En ook: aanvallen gewonnen en afgeslagen, roverskampen verslagen, de hoogste eindscore, vazallen, gestolen relikwieën … '
            + 'en wie het vaakst zijn eigen clan verraadde.',
        ],
      },
      {
        h: 'Hoe wordt er geteld?', icon: 'scroll',
        ul: [
          'Een aanval = een aanval op de stad van een speler (of computerspeler) of op de heuvelstad. Roverskampen tellen apart.',
          'Hielp je een bondgenoot verdedigen, dan tellen jouw verliezen en jouw deel van de verslagen vijanden bij jou.',
          'Speeltijd telt enkel terwijl het spel open staat en je ook echt iets doet: een tabblad dat urenlang openstaat zonder dat je iets aanraakt, telt niet.',
          'De gevechten van de <b>laatste 14 dagen</b> zijn er al bij geteld (uit de rapporten). De speeltijd telt vanaf vandaag.',
        ],
      },
      {
        h: 'Waar vind je het?', icon: 'flag',
        p: 'In het eindscherm als het spel gedaan is, en daarna via de knop <b>Seizoensoverzicht</b> in de ranglijst. '
          + 'Je kiest of je enkel de spelers ziet of ook de computerspelers.',
      },
    ],
  },
  {
    id: 50,
    at: '2026-12-14T11:00:00+01:00',
    tag: 'Grafisch',
    icon: 'target',
    title: 'Everzwijnen die op everzwijnen lijken',
    intro: 'De everzwijnen in je gebied zagen er wat lomp uit. Ze zijn helemaal opnieuw getekend: <b>gedrongen, borstelig en met slagtanden</b>, '
      + 'zoals een echt wild zwijn uit het bos.',
    body: [
      {
        h: 'Wat is nieuw?', icon: 'star',
        ul: [
          'Een zwaar lijf met een bult op de schouders en een <b>kam van grove borstels</b> over de rug.',
          'Een grote kop met een platte snuit, kleine oortjes en <b>gekrulde slagtanden</b>.',
          'Een ruwe, gespikkelde vacht, korte poten en gespleten hoefjes.',
        ],
      },
      {
        h: 'Ze bewegen ook anders', icon: 'motion',
        ul: [
          'Ze scharrelen rond: een stukje draven, dan stilstaan om met hun snuit in de grond te <b>wroeten</b>.',
          'Val je ze aan, dan halen ze uit met hun slagtanden.',
        ],
      },
      {
        h: 'En de jacht?', icon: 'swords',
        p: 'Daar verandert niets: een everzwijn is even sterk als vroeger en levert evenveel voedsel op.',
      },
    ],
  },
  {
    id: 49,
    at: '2026-12-13T22:30:00+01:00',
    tag: 'Koning van de Heuvel',
    icon: 'crown',
    title: 'Hooguit 2 aanvallen tegelijk op de heuvelstad',
    intro: 'Vanaf nu kan je <b>hooguit 2 aanvallen tegelijk</b> onderweg hebben naar de heuvelstad. Zo kan niemand nog de hele wachtrij '
      + 'bezetten, en krijgt elke clan weer een eerlijke kans op de kroon.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'swords',
        ul: [
          'Je kan <b>2 aanvallen tegelijk</b> naar de heuvelstad sturen. Een derde kan pas als een van de twee aangekomen en uitgevochten is.',
          'Aanvallen die al onderweg waren, komen gewoon aan. De limiet geldt enkel voor nieuwe aanvallen.',
          'De wachtrij blijft: er komt nog altijd hooguit om de 15 minuten een aanval aan.',
          'Versterking en verkenners tellen niet mee. Elk clanlid heeft zijn eigen 2 aanvallen.',
          'In het paneel van de heuvelstad en in het venster <b>Aanvallen</b> zie je meteen of je nog een aanval kan sturen.',
        ],
      },
      {
        h: 'Waarom?', icon: 'hourglass',
        p: 'Er komt hooguit om de 15 minuten een aanval aan, zodat iedereen elke slag zelf kan spelen. Maar wie tien legers tegelijk stuurde, '
          + 'kreeg ook tien plaatsen in de wachtrij. Alle anderen mochten dan uren achteraan aanschuiven, telkens een kwartier later.',
      },
      {
        h: 'Aan onze handdoekenleggers', icon: 'flag',
        p: ['Sommigen onder jullie ontdekten dat de wachtrij werkt zoals de ligstoelen aan het hotelzwembad: wie er om zes uur \'s ochtends '
          + 'een handdoek op legt, heeft de hele dag rust. Tien aanvallen de deur uit, en de rest van het rijk mocht beleefd een kwartiertje wachten. '
          + 'En nog een kwartiertje. En nog een.',
        'Proficiat, dat was creatief. De Wachters waren er minder blij mee: zij moesten de hele avond de poort opendoen voor legertjes '
          + 'die soms verdacht klein waren. Vanaf nu staat er een poortwachter die tot twee kan tellen. Verder komt hij niet, maar dat hoeft ook niet.',
        'De aanvallen die al onderweg waren, mogen gewoon aankomen. We zijn geen onmensen.'],
      },
    ],
  },
  {
    id: 48,
    at: '2026-12-13T13:05:00+01:00',
    tag: 'Volkeren',
    icon: 'castle',
    title: 'Drie nieuwe volkeren: Chinezen, Turken en Vikingen',
    intro: 'Er zijn nu <b>8 volkeren</b>. De <b>Chinezen</b>, de <b>Turken</b> en de <b>Vikingen</b> komen erbij, elk met een eigen '
      + 'bouwstijl, eigen kledij voor je dorpelingen en soldaten, en twee eigen elitetroepen in het kasteel.',
    body: [
      {
        h: 'Chinezen', icon: 'castle',
        p: 'Rode zuilen en gebogen daken met groene pannen. In het Tijdperk van de Kroon krijgen de grote gebouwen gouden daken, en je '
          + 'wereldwonder is de ronde Tempel van de Hemel.',
        ul: [
          '<b>Chu Ko Nu</b>: schutter met een snelvuurkruisboog. Zijn salvo raakt ook een vijand naast zijn doelwit, maar hij schiet minder ver.',
          '<b>Vuurlansier</b>: ruiter met een vuurlans. Na een aanloop brandt zijn eerste stoot meer dan drie keer zo hard.',
        ],
      },
      {
        h: 'Turken', icon: 'castle',
        p: 'Loden koepels, slanke minaretten, gestreepte bogen en houten erkers. Je wereldwonder is een grote moskee met een waterval van koepels.',
        ul: [
          '<b>Janitsaar</b>: soldaat met een handkanon. Hij herlaadt traag, maar zijn kogels gaan door pantser.',
          '<b>Grote bombarde</b>: een reusachtig bronzen kanon. Het schiet muren kapot van verder dan je torens reiken, '
            + 'maar het is duur, traag en kwetsbaar als vijanden het bereiken.',
        ],
      },
      {
        h: 'Vikingen', icon: 'castle',
        p: 'Langhuizen met graszoden op het dak, drakenkoppen en palissaden. Je wereldwonder is een houten staafkerk.',
        ul: [
          '<b>Berserker</b>: vecht in razernij en geneest zijn wonden tijdens de slag. Hij plundert ook snel.',
          '<b>Huiskarel</b>: lijfwacht met een groot rond schild en een Deense bijl. Pijlen deren hem amper en hij is extra sterk tegen schutters. '
            + 'Hij kan ook een schilddak vormen.',
        ],
      },
      {
        h: 'Eerlijk tegen de andere volkeren', icon: 'scales',
        p: 'Elke nieuwe elitetroep is getest tegen de elite van alle andere volkeren en tegen de gewone troepen, telkens voor dezelfde prijs. '
          + 'Ze winnen en verliezen ongeveer even vaak als de bestaande elite. Elke troep is sterk op één punt en heeft ook een zwakte.',
      },
      {
        h: 'Wie kan ze kiezen?', icon: 'people',
        p: 'Je kiest je volk wanneer je je aanmeldt. Wie al speelt, behoudt zijn volk. De elitetroepen train je in het kasteel: '
          + 'je stadscentrum in het Tijdperk van het IJzer of later.',
      },
    ],
  },
  {
    id: 47,
    at: '2026-12-12T17:15:00+01:00',
    tag: 'Academie',
    icon: 'cart',
    title: 'Grotere karavanen: nieuw onderzoek Handel in de Academie',
    intro: 'In de Academie staat een nieuwe soort onderzoek: <b>Handel</b>. Met twee onderzoeken dragen je karavanen meer grondstoffen per rit, '
      + 'tot <b>dubbel zoveel</b> als nu.',
    body: [
      {
        h: 'Twee onderzoeken', icon: 'book',
        ul: [
          '<b>Grote karren</b> (rij 1, Academie niveau 1): 50% meer grondstoffen per karavaan.',
          '<b>Ossenwagens</b> (rij 2, Academie niveau 2, na Grote karren): nog eens 50% erbij. Samen dubbel zoveel: '
            + 'een markt op niveau 3 stuurt dan 6.000 in plaats van 3.000 per karavaan.',
        ],
      },
      {
        h: 'Wat blijft hetzelfde?', icon: 'clock',
        p: 'Naar eenzelfde speler kan nog altijd maar <b>één karavaan per 8 uur</b>. Je karavanen rijden even snel als vroeger. '
          + 'Een volle karavaan zie je op de wereldkaart met meer wagens rijden.',
      },
      {
        h: 'Waar zie je het?', icon: 'cart',
        p: 'In je markt en bij <b>Grondstoffen sturen</b> staat hoeveel één karavaan kan meenemen, en welk onderzoek daarbij helpt.',
      },
    ],
  },
  {
    id: 46,
    at: '2026-12-12T15:30:00+01:00',
    tag: 'Koning van de Heuvel',
    icon: 'crown',
    title: 'De heuvelstad keert terug: 2 per week, overal op de kaart',
    intro: 'Er komen weer heuvelsteden, en ze blijven komen tot een clan <b>4 relikwieën</b> heeft. De volgende verschijnt '
      + '<b>zondag 13 december om 17 uur</b>. Daarna komen er 2 per week, op onverwachte momenten en op onverwachte plekken. '
      + 'En een relikwie blijft voortaan <b>48 uur</b> liggen waar ze aankomt.',
    body: [
      {
        h: 'Tot een clan er 4 heeft', icon: 'relic',
        p: ['Tot nu bestonden er hooguit 4 relikwieën. Die waren allemaal verdeeld, dus kwam er geen heuvelstad meer. Dat is voorbij: '
          + 'er blijven heuvelsteden verschijnen, elk met een nieuwe relikwie, tot één clan er 4 in haar monumenten heeft. Die clan wint het spel.',
        'Gaat een relikwie verloren (bijvoorbeeld omdat niemand van de clan een monument heeft), dan komt er geen extra heuvelstad meer bij.'],
      },
      {
        h: 'Wanneer?', icon: 'hourglass',
        ul: [
          'De eerste: <b>zondag 13 december om 17 uur</b>.',
          'Daarna <b>2 per week</b>, telkens op een willekeurig moment. Het kan elke dag van de week zijn, maar altijd overdag (tussen 9 en 22 uur), nooit midden in de nacht.',
          'Er zit minstens anderhalve dag tussen twee heuvelsteden. Staat de vorige er nog als het moment komt, dan verschijnt de nieuwe kort nadat die verdwenen is.',
          'Bovenaan het scherm en op de wereldkaart zie je zoals altijd de aftelling naar de volgende.',
        ],
      },
      {
        h: 'Waar?', icon: 'map',
        p: ['Vroeger kwamen de heuvelsteden om beurten in elk hoekje van de kaart. Nu kan een heuvelstad <b>overal</b> verschijnen, '
          + 'dus soms vlak bij jou en soms ver weg. Wel op land en niet te dicht bij een stad.',
        'Om het niet helemaal van geluk te laten afhangen, is de kaart in twee gedeeld: links en rechts, zoals je ze op je scherm ziet. '
          + 'Lag de vorige heuvelstad links, dan komt de volgende ergens rechts, en omgekeerd. De vorige lag rechts, dus die van zondag komt links.'],
      },
      {
        h: 'Een relikwie blijft 48 uur liggen', icon: 'scales',
        p: ['Komt een relikwie aan in een monument, dan kan ze pas na <b>48 uur</b> weer verplaatst worden (dat was 24 uur). Het maakt niet uit '
          + 'of ze verdiend, verplaatst of gestolen werd. Ook voor relikwieën die er nu al liggen, telt 48 uur vanaf hun aankomst. '
          + 'Stelen blijft altijd mogelijk: win een aanval op de stad en neem ze mee.'],
      },
    ],
  },
  {
    id: 45,
    at: '2026-12-11T12:30:00+01:00',
    tag: 'Koning van de Heuvel',
    icon: 'relic',
    title: 'Win je de aanval, dan win je de relikwie',
    intro: 'Een relikwie stelen is eenvoudiger en eerlijker: wie een aanval op een stad <b>wint</b>, neemt haar relikwieën mee. '
      + 'Gewonde hoplieten of onsterfelijken die na de slag nog in de stad liggen, houden je niet meer tegen.',
    body: [
      {
        h: 'Wat was er mis?', icon: 'scroll',
        p: ['Tot nu moest je <b>alle</b> troepen in een stad verslaan. Hoplieten en onsterfelijken zijn taai: na een verloren slag blijft '
          + 'een deel van hen gewond in leven. Een stad met een paar van die elitetroepen telde daardoor nooit als volledig verslagen, '
          + 'en haar relikwie kon nooit gestolen worden, zelfs niet na een klinkende overwinning.'],
      },
      {
        h: 'De regels op een rij', icon: 'scales',
        ul: [
          'Win je een aanval op een stad met een relikwie, dan neemt je leger ze mee naar je monument.',
          'Je hebt daarvoor zelf een <b>monument</b> nodig, en er moeten troepen van je leger overleven om ze te dragen.',
          'Ook een relikwie die klaarligt om verplaatst te worden (de 2 uur aankondiging) kan je zo nog buitmaken.',
          'Hetzelfde geldt voor <b>edelmannen</b>: win je de aanval en overleeft je edelman, dan daalt de trouw van de stad, ook als er nog gewonde verdedigers zijn.',
        ],
      },
    ],
  },
  {
    id: 44,
    at: '2026-12-11T12:00:00+01:00',
    tag: 'Koning van de Heuvel',
    icon: 'relic',
    title: 'Een relikwie blijft 24 uur waar ze aankomt',
    intro: 'Relikwieën heen en weer schuiven tussen clanleden kan niet meer: een relikwie die in een monument aankomt, blijft daar eerst '
      + '<b>24 uur</b> voor ze opnieuw verplaatst kan worden.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'hourglass',
        p: ['Het geldt voor elke relikwie die in een monument aankomt: verdiend in de heuvelstad, verplaatst naar een clanlid of gestolen. '
          + 'Pas na 24 uur kan je ze verplaatsen; daarna volgt zoals vroeger de aankondiging van 2 uur voor ze vertrekt.',
        'Bij je relikwie in het stadsoverzicht (en in het monument) zie je hoe lang ze nog moet blijven. Relikwieën die de voorbije '
          + 'dag aankwamen, wachten ook.'],
      },
    ],
  },
  {
    id: 43,
    at: '2026-12-10T12:30:00+01:00',
    tag: 'Leger',
    icon: 'flag',
    title: 'Je leger in één oogopslag, en meteen terugroepen',
    intro: 'Het tabblad <b>Mijn leger</b> toont nu duidelijk hoeveel troepen thuis zijn en hoeveel er weg zijn, en vooral wáár ze zitten. '
      + 'Bij elk leger dat weg is staat een knop om het terug te halen: geen gezoek meer op de wereldkaart.',
    body: [
      {
        h: 'Thuis en weg', icon: 'home',
        p: 'Links in het tabblad Mijn leger staan twee grote getallen: in het groen wie <b>thuis</b> is, in het oranje wie <b>weg</b> is. '
          + 'Ook het stadsoverzicht toont het meteen bij de kaart <b>Leger</b>.',
      },
      {
        h: 'Waar zitten ze?', icon: 'flag',
        p: ['Na het totaal volgt een kaartje per leger dat niet thuis is: een aanval of verkenning onderweg, versterking bij een '
          + 'clanlid, je troepen in de heuvelstad, een groep soldaten in je eigen gebied en legers op de terugweg. Op elk kaartje zie '
          + 'je hoeveel soldaten het zijn, welke soorten en wanneer ze aankomen of thuis zijn.',
        'Met de knop <b>Terugroepen</b> (of <b>Naar huis</b> in je gebied) haal je dat leger meteen terug. Tik je op de rest van het '
          + 'kaartje, dan toont het spel waar het leger nu is.'],
      },
      {
        h: 'Versterking naar de heuvelstad', icon: 'crown',
        p: 'Stuur je troepen naar de heuvelstad van je clan, dan zie je nu hoeveel troepen er al in de stad zitten (en hoeveel er van jou zijn), '
          + 'hoeveel versterking er nog onderweg is, hoeveel troepen je zelf stuurt en hoeveel er daarna in de stad zitten. '
          + 'Ook bij een aanval of verkenning zie je onderaan hoeveel troepen je stuurt.',
      },
    ],
  },
  {
    id: 42,
    at: '2026-12-10T12:00:00+01:00',
    tag: 'Computerspelers',
    icon: 'swords',
    title: 'Computerspelers vallen eerlijker aan',
    intro: 'De computerspelers wisten tot nu toe precies wanneer jouw leger weg was, en vielen dan meteen aan. '
      + 'Dat is voorbij: ze zien niet meer wat er in je stad staat en kiezen zelf een moment om aan te vallen.',
    body: [
      {
        h: 'Wat was er mis?', icon: 'magnifier',
        p: 'Een computerspeler rekende vooraf uit of hij jouw stad kon verslaan, met de troepen die op dat moment thuis stonden. '
          + 'Stuurde je je leger op pad, ook al was het maar in je eigen gebied, dan zag hij dat meteen en sloeg hij binnen enkele '
          + 'minuten toe. Stond je leger thuis, dan liet hij je met rust.',
      },
      {
        h: 'Hoe gaat het nu?', icon: 'swords',
        p: ['Een computerspeler weet niet meer of jouw leger thuis is. Hij ziet enkel wat iedereen ziet: hoe groot je stad is '
          + '(gebouwen, onderzoek en dorpelingen), niet je soldaten en niet wat er in je opslag ligt.',
        'Hij valt aan als <b>hij zich sterk voelt</b>: als zijn eigen leger groot genoeg is en thuis staat. Dan kiest hij een '
          + 'willekeurig moment in de uren daarna, en een stad van ongeveer zijn eigen grootte. Dat kan dus net zo goed gebeuren '
          + 'als jouw leger thuis staat. Dan kan hij ook <b>verliezen</b>.'],
      },
      {
        ul: [
          'Na een aanval van een computerspeler krijgt je stad nog altijd een tijd rust van alle computerspelers.',
          'Val je zelf een computerspeler aan, dan kan hij je nog altijd terugpakken, maar op een moment dat hij zelf kiest.',
          'Een clan van computerspelers valt nog altijd soms samen aan, in golven na elkaar.',
        ],
      },
    ],
  },
  {
    id: 41,
    at: '2026-12-09T21:00:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Vlotter in de slag: uitzoomen en er altijd in geraken',
    intro: 'Sommigen konden tijdens een slag niet uitzoomen, of geraakten niet in de slag. Dat is opgelost: '
      + 'er zijn zoomknoppen op het slagveld en je mist het moment om te kiezen niet meer zo snel.',
    body: [
      {
        h: 'Zoomen op het slagveld', icon: 'expand',
        p: ['Rechtsboven op het slagveld staan nu vier knoppen: <b>inzoomen</b>, <b>uitzoomen</b>, <b>het hele slagveld</b> '
          + 'in één beeld en <b>naar je troepen</b>. Op de pc gaat het ook met de toetsen + en −, 0 en C.',
        'Op een kleine gsm kan je verder uitzoomen dan vroeger, ook liggend. Knijpen terwijl de knop <b>Lijn</b> aanstaat, zoomt nu '
          + 'gewoon in of uit. En de pagina zelf vergroot niet meer mee als je op de balken knijpt of dubbeltikt: dan bleven '
          + 'knoppen buiten beeld en kon je niet meer terug.'],
      },
      {
        h: 'Altijd in de slag geraken', icon: 'flag',
        p: ['Klikte je het keuzevenster weg of zag je het niet, dan was je slag kwijt. Nu staat bovenaan een rode balk '
          + '<b>Veldslag bij … kies nu</b> met de tijd die je nog hebt: tik erop en je kiest alsnog.',
        'Het spel ziet je langer als <b>online</b>, zodat je bij een aanval niet meer per ongeluk de computer krijgt. Verlaat je even '
          + 'het spel, dan rekent de computer de slag pas na anderhalve minuut verder uit (was een halve). Tijdens een slag blijft '
          + 'het scherm van je gsm aan, en kom je terug in de app, dan zie je meteen de juiste stand.'],
      },
      {
        h: 'Kleine verbeteringen', icon: 'star',
        ul: [
          '<b>Esc</b> sluit een lopende slag niet meer per ongeluk. Met <b>Sluiten</b> loopt de slag verder: je komt terug via de rode balk.',
          'Hapert de verbinding, dan zie je bovenaan <b>Geen verbinding met de slag, we proberen opnieuw</b>.',
          'Zat je in een oefenslag toen er een echte aanval kwam, dan krijg je toch het keuzevenster.',
          'Ranglijst op de gsm: leesbare clannamen en alle punten in beeld.',
        ],
      },
    ],
  },
  {
    id: 40,
    at: '2026-12-09T17:30:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Vriendschappelijke slag: zelf uitvechten',
    intro: 'Daag je een clanlid uit, dan bestuur jij je troepen zelf, ook als je even weg was terwijl je clanlid antwoordde. '
      + 'De slag wacht tot jullie er allebei zijn.',
    body: [
      {
        h: 'De slag wacht op jou', icon: 'hourglass',
        p: ['Tot nu toe nam de computer je troepen over als je niet in het spel zat op het moment dat je clanlid aanvaardde. '
          + 'Dan verliep de slag vanzelf. Nu blijft het <b>jouw slag</b>: je krijgt een melding en zodra je het spel opent, '
          + 'opent de slag vanzelf.',
        'Je clanlid ziet intussen <b>Wachten op …</b> en kan zijn troepen al opstellen. De opsteltijd begint pas als jullie er '
          + 'allebei zijn. Wie aanvaardt, kiest zoals vroeger: <b>Zelf besturen</b> of <b>Computer</b>.'],
      },
      {
        h: 'Niet wachten', icon: 'flag',
        p: 'Kom je na 3 minuten nog niet, of drukt je clanlid op <b>Niet wachten</b>, dan leidt de computer je troepen. '
          + 'Kom je daarna toch nog, dan neem je het bevel over met <b>Zelf besturen</b> in de slag.',
      },
    ],
  },
  {
    id: 39,
    at: '2026-12-09T17:00:00+01:00',
    tag: 'Rovers',
    icon: 'tent',
    title: 'Roverskampen groeien, verhuizen en lonen',
    intro: 'Een roverskamp dat niemand aanvalt, wordt groter en vooral rijker. Wie het verslaat, neemt de hele schat mee; '
      + 'daarna verdwijnt het kamp en duiken elders op de kaart nieuwe rovers op.',
    body: [
      {
        h: 'Hoe langer je wacht, hoe rijker', icon: 'star',
        p: ['Elke dag dat niemand een kamp verslaat, komen er rovers bij (<b>+20% per dag</b>, tot ×2,5) en groeit hun buit nog sneller '
          + '(<b>+50% per dag</b>, tot ×5 na een week). Een oud kamp kost dus meer troepen, maar levert veel meer op.',
        'Wacht je te lang, dan is een ander je misschien voor. Op de kaart zie je hoe groot een kamp al is (bv. <b>×1,6</b>): '
          + 'er staan meer tenten en een rijk kamp heeft een hoop buit naast het vuur.'],
      },
      {
        h: 'De hele schat gaat mee', icon: 'cart',
        p: 'Win je, dan neem je <b>alles</b> mee op de karren van de rovers, niet enkel wat je troepen kunnen dragen. Plus de krijgsbuit '
          + 'van de verslagen rovers. Hou wel plaats vrij in je opslag: wat er niet in past, gaat verloren.',
      },
      {
        h: 'Verslagen = verdwenen', icon: 'map',
        p: 'Een verslagen kamp verdwijnt van de kaart en meteen slaan elders <b>nieuwe rovers van hetzelfde niveau</b> hun tenten op. '
          + 'Zwakke kampen verschijnen bij de zwakste steden, sterke kampen ver van de steden, richting het midden. Legers die nog '
          + 'onderweg waren naar een verslagen kamp, keren meteen om.',
      },
      {
        h: 'Loont het?', icon: 'scales',
        ul: [
          'Kies je troepen om een kamp aan te vallen, dan zie je meteen of je <b>wint</b>, <b>hoeveel troepen je verliest</b> en wat je '
            + '<b>netto</b> overhoudt: het kamp zoals het zal zijn bij aankomst.',
          'Een vers kamp levert ruim drie keer op wat je aan troepen verliest, een kamp van een paar dagen nog veel meer.',
          'Sloegen de rovers een aanval af? Dan vullen ze hun rangen in 6 uur weer aan, en houden ze de uitrusting van de gesneuvelde '
            + 'aanvallers: die komt bij hun buit. Op de kaart staat dat het kamp nog herstelt; verken het om te zien hoeveel er nog zijn.',
        ],
      },
    ],
  },
  {
    id: 38,
    at: '2026-12-09T16:30:00+01:00',
    tag: 'Grafisch',
    icon: 'castle',
    title: 'Mooi van alle kanten',
    intro: 'Sinds je gebouwen kan draaien, zie je ook hun achterkant. Die was soms kaal. Nu is elk gebouw van alle vier de kanten '
      + 'afgewerkt, en vooral de wereldwonderen zijn er rondom op vooruitgegaan.',
    body: [
      {
        h: 'Geen kale muren meer', icon: 'castle',
        p: 'Huizen, werkplaatsen, je stadscentrum en de andere gebouwen hebben nu ook <b>ramen en versiering op hun achterkant</b>. '
          + 'Draai je een gebouw, dan ziet het er even verzorgd uit als voordien.',
      },
      {
        h: 'Wereldwonderen rondom af', icon: 'crown',
        ul: [
          '<b>Griekse tempel</b>: zuilen en een deur aan beide uiteinden. Vanaf niveau 2 staat de <b>zuilengang helemaal rond</b>. '
            + 'Daarna komen de beschilderde fries en een blauw fronton aan beide kanten, en op niveau 4 beelden in beide frontons.',
          '<b>Babylonische ziggurat</b>: steunberen, blauwe tegelbanden, gouden rozetten en de hangende tuinen op alle vier de kanten.',
          '<b>Perzisch paleis</b>: ramen rondom en bloemperken ook achter het paleis.',
          '<b>Pagode</b> van Yamato: rode hoekpalen en gouden dakhoeken op alle vier de hoeken.',
          'Het plein rond elk wonder heeft nu rondom een rand, met een beeld op elke hoek.',
        ],
      },
      {
        h: 'Ook de wachttoren', icon: 'check',
        p: 'De houten wachttoren heeft schoren op elke kant, en de stenen torens hebben ook achteraan schietgaten.',
      },
    ],
  },
  {
    id: 37,
    at: '2026-12-09T16:00:00+01:00',
    tag: 'Grafisch',
    icon: 'rotate',
    title: 'Draai je gebouwen, en een kathedraal die echt groot is',
    intro: 'Je kan elk gebouw nu in vier richtingen zetten. Grote gebouwen zoals de kathedraal torenen boven je stad uit, '
      + 'vlaggen zijn echte vaandels geworden en soldaten en dorpelingen zien er per volk anders en gedetailleerder uit.',
    body: [
      {
        h: 'Gebouwen draaien', icon: 'rotate',
        ul: [
          'Tik op een gebouw en kies <b>Draaien</b>: het draait een kwartslag, meteen en gratis. Zo kies je zelf naar welke kant de deur kijkt.',
          'Ook bij het <b>neerzetten</b> en <b>verplaatsen</b> staat er een knop Draaien in de balk. Op een pc kan het ook met de toets <b>R</b>.',
          'Een pijltje toont waar de deur komt. Enkel de muur en het havenhuis draai je niet: dat kijkt altijd naar het water.',
        ],
      },
      {
        h: 'Alles op de juiste grootte', icon: 'castle',
        p: 'De mannetjes waren te groot naast de gebouwen. Ze zijn nu kleiner, en de grote gebouwen zijn hoger: de <b>kathedraal</b> '
          + 'is veruit het hoogste gebouw van je stad, het <b>wereldwonder</b>, het <b>Adelshof</b> en je <b>stadscentrum</b> steken boven '
          + 'de huizen en de molen uit. De priesters op het voorplein zijn even groot als de mensen op straat.',
      },
      {
        h: 'Vlaggen en vaandels', icon: 'flag',
        p: 'Geen vlakke lapjes meer: de vaandels aan je gebouwen hebben plooien, een gouden boord met franje, een punt en het '
          + '<b>teken van je volk</b> (bv. de ster van Vergina voor de Grieken, een mon voor Yamato). De wapperende vlaggen hebben een zwaluwstaart en hetzelfde teken.',
      },
      {
        h: 'Soldaten en dorpelingen per volk', icon: 'people',
        ul: [
          '<b>Grieken</b>: bronzen Korinthische helmen met kam, ronde schilden, sandalen en scheenplaten. Dorpelingen met een reishoed.',
          '<b>Egypte</b>: blote borst, gestreepte hoofddoek, brede halskraag, rokjes en schilden met een ronde top.',
          '<b>Yamato</b>: lamellen-pantser, helmen met hoorntjes, rechthoekige schilden, strohoeden, sjerpen en sandalen.',
          '<b>Babylon</b>: schubbenpantser, kegelhelmen, lange kleden met franje en baarden.',
          '<b>Perzië</b>: tiara’s, broeken, gevlochten schilden en gouden versiering.',
          'Schilden zijn nu echte platte schilden met een rand en een teken, en ruiters met pantser hebben een gestreept kleed over hun paard. '
            + 'In een slag ziet elke kant eruit als zijn eigen volk.',
        ],
      },
    ],
  },
  {
    id: 36,
    at: '2026-12-09T15:00:00+01:00',
    tag: 'Economie',
    icon: 'map',
    title: 'Zie hoeveel er nog in een bron zit',
    intro: 'Boven elke goudader, rotswand, oud eikenbos en bessenstruik die je ontdekte, staat nu hoeveel er nog in zit en hoeveel '
      + 'er in het begin in zat, met een balk die leegloopt.',
    body: [
      {
        h: 'Op de kaart', icon: 'map',
        ul: [
          'Bijvoorbeeld <b>320 / 500</b>: er zit nog 320 goud in van de 500.',
          'Werken er dorpelingen, dan zie je ook hoeveel ze samen per uur verzamelen en <b>hoe lang het nog duurt</b> tot de bron leeg is.',
        ],
      },
      {
        h: 'In het paneel', icon: 'target',
        p: 'Onder <b>Op pad in je gebied</b> staan alle bronnen die je al ontdekte op een rij: hoeveel er nog in zit, wie er werkt en '
          + 'wanneer ze leeg is. Tik op het doelwit-knopje om er meteen naartoe te kijken.',
      },
    ],
  },
  {
    id: 35,
    at: '2026-12-09T12:00:00+01:00',
    tag: 'Economie',
    icon: 'map',
    title: 'Wilde bronnen lonen nu echt',
    intro: 'Goudaders, rotswanden, oude eikenbossen en bessenstruiken in je gebied brachten minder op dan een gewone werkplek in je stad. '
      + 'Dat is omgedraaid: een dorpeling aan een wilde bron verzamelt nu <b>3 keer zo snel</b> als in de stad.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'map',
        ul: [
          'Aan een bron haalt een dorpeling <b>3 keer zoveel</b> per uur als aan een boerderij, houthakkerskamp, steengroeve of goudmijn. '
            + 'Vroeger was dat maar 80%.',
          'Je molen en je gildehuis tellen nu ook mee aan de bronnen, net als in de stad.',
          'Bij een groep aan een bron zie je hoeveel ze per uur verzamelen en hoeveel er nog over is.',
        ],
      },
      {
        h: 'Een bron raakt op', icon: 'clock',
        p: 'Elke bron is eenmalig: als ze leeg is, is ze weg. Vind je er een in de mist, stuur er dan een flinke groep dorpelingen '
          + 'heen. Hoe meer dorpelingen, hoe sneller ze leeg is en hoe sneller ze weer aan het werk gaan in je stad.',
      },
    ],
  },
  {
    id: 34,
    at: '2026-12-08T12:00:00+01:00',
    tag: 'Gebouwen',
    icon: 'move',
    title: 'Een groot Adelshof, een echte kathedraal en een handiger monument',
    intro: 'Het Adelshof en de kathedraal waren even klein als een huisje. Dat klopte niet voor de duurste gebouwen van het spel. '
      + 'Het Adelshof neemt nu <b>2x2 tegels</b> in, de kathedraal <b>3x3</b>. Het monument werd net iets kleiner: <b>3x3</b> in '
      + 'plaats van 4x4, zodat het makkelijker in je stad past.',
    body: [
      {
        h: 'Opnieuw ontworpen', icon: 'crown',
        ul: [
          'Het <b>Adelshof</b> staat nu achteraan een erehof: een grindplein met bloemperken, wachters bij de ingang, een fontein, '
            + 'een edelman met zijn paard en op niveau 3 een koets en een smeedijzeren hek met gouden punten.',
          'De <b>kathedraal</b> is een echte kruiskerk: een lang schip met een roosvenster, twee torens aan de voorgevel en een '
            + 'vieringstoren, met een plein vol priesters en een kerkhof met een kapelletje. Elk niveau komt er meer bij: '
            + 'steunberen, spitsen, luchtbogen en goud.',
          'Het <b>monument</b> is hetzelfde wereldwonder van je volk, op een kleiner plein.',
        ],
      },
      {
        h: 'Wat moet je doen?', icon: 'move',
        p: 'Past je Adelshof of kathedraal niet meer op zijn plek, dan krijg je een melding en een gouden knop bovenaan je stad. '
          + 'Zet het gebouw opnieuw neer: dat is <b>gratis en meteen klaar</b>, zonder bouwtijd. Tot dan werkt het gewoon verder '
          + '(edelmannen en priesters trainen, punten en trouw). Je monument blijft gewoon staan: er komt wat plaats naast vrij.',
      },
    ],
  },
  {
    id: 33,
    at: '2026-12-07T21:15:00+01:00',
    tag: 'Grafisch',
    icon: 'sun',
    title: 'Scherper, warmer licht en echte mensen en paarden',
    intro: 'Het spel ziet er een stuk mooier uit. Zoom je in op je stad of je leger, dan blijft alles scherp in plaats van wazig. '
      + 'Het licht is warmer, de materialen echter, en soldaten, dorpelingen, paarden, kamelen en olifanten hebben nu echte '
      + 'lichaamsvormen in plaats van bolletjes.',
    body: [
      {
        h: 'Scherp, ook ingezoomd', icon: 'magnifier',
        ul: [
          'Gebouwen, muren, troepen en bomen worden in een hogere resolutie getekend zodra je inzoomt, met gladde randen.',
          'Op een gsm met een scherp scherm gebruikt het spel nu de volle scherpte van dat scherm.',
          'De scherpe beelden blijven staan zolang ze in beeld zijn: geen geknipper meer tussen wazig en scherp.',
        ],
      },
      {
        h: 'Gezelliger licht', icon: 'sunmoon',
        p: 'De zon staat lager en warmer, zoals op een late namiddag, en komt van links: de linkergevels baden in het zonlicht, '
          + 'rechts ligt een koele schaduw. Schaduwen hebben zachte randen. Stenen, dakpannen, planken, riet en stof hebben '
          + 'reliëf, metaal blinkt echt en oude muren krijgen wat vuil en mos onderaan.',
      },
      {
        h: 'Echte figuren', icon: 'people',
        ul: [
          'Soldaten en dorpelingen hebben armen en benen die naar onderen smaller worden, schouders, een borstkas, een kaaklijn en vuisten.',
          'Paarden hebben een sterke borst, gespierde achterbenen, knieën, hoeven, een smalle hals en een lange kop.',
          'De <b>kameel</b> en de <b>strijdwagen</b> zijn nieuw in 3D getekend, met een ruiter met speer en een boogschutter op de wagen, '
            + 'en ze bewegen als ze aanvallen.',
        ],
      },
      {
        h: 'Even geduld bij de eerste keer', icon: 'hourglass',
        p: 'De nieuwe beelden worden op je toestel zelf gemaakt. De eerste keer dat je het spel opent, zie je daarom heel even de '
          + 'oude tekeningen; daarna onthoudt je browser de nieuwe en gaat het laden even vlot als vroeger. '
          + 'Het spel tekent niet meer dan nodig: het blijft vlot, ook op een gsm.',
      },
    ],
  },
  {
    id: 32,
    at: '2026-12-07T13:00:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Vriendschappelijke slag: daag een clanlid uit',
    intro: 'Je kan nu een clanlid uitdagen voor een oefenslag met jullie echte legers, in de echte stad van wie verdedigt. '
      + 'Zonder gevolgen: niemand verliest troepen, grondstoffen of punten. Ideaal om tactieken uit te proberen, en om te zien '
      + 'of je als aanvaller een ommuurde stad kan innemen.',
    body: [
      {
        h: 'Zo werkt het', icon: 'team',
        ul: [
          'Open het <b>Team</b>-venster en tik bij een clanlid op <b>Vriendschappelijke slag…</b>. Kies of jij aanvalt of verdedigt.',
          'Je clanlid krijgt een melding (ook op de gsm) en heeft <b>15 minuten</b> om te antwoorden: <b>Zelf besturen</b>, '
            + 'de <b>Computer</b> laten spelen, of weigeren.',
          'De aanvaller komt met <b>al zijn soldaten die thuis staan</b>. De verdediger vecht met zijn troepen, versterking van '
            + 'bondgenoten, muren, poorten en torens, met de smidse en het onderzoek van beide kanten.',
          'De slag gaat zoals een echte belegering: eerst de opstelling, dan de slag. Ben je even weg, dan leidt de computer je '
            + 'troepen tot je de slag opent en het bevel weer overneemt.',
        ],
      },
      {
        h: 'Wat leer je eruit?', icon: 'hourglass',
        p: 'Op het eindscherm zie je wie won en hoeveel er aan elke kant sneuvelden, en ook wat de <b>automatische berekening</b> '
          + 'had gezegd: zo zou een echte aanval die niemand zelf bestuurt, afgelopen zijn. De clanchat krijgt telkens een kort verslag. '
          + 'Met <b>Nog eens</b> of <b>Wissel van kant</b> daag je meteen opnieuw uit.',
      },
    ],
  },
  {
    id: 31,
    at: '2026-12-07T12:30:00+01:00',
    tag: 'Vazallen',
    icon: 'crown',
    title: 'Edelmannen werken nu tegen elke stad, groot of klein',
    intro: 'Tot nu toe konden je edelmannen niets doen tegen een stad met minder dan 45% van jouw punten. Die grens is weg: '
      + 'je kan nu van elke stad je vazal maken, hoe klein ze ook is.',
    body: [
      {
        h: 'Wat blijft hetzelfde?', icon: 'scroll',
        ul: [
          'Je hebt nog altijd hooguit <b>2 vazallen</b> tegelijk.',
          'Een stad die net <b>bevrijd</b> werd, is 24 uur beschermd tegen edelmannen.',
          'Een vazal is na <b>3 dagen</b> vanzelf vrij, of eerder als een clanlid van hem jou verslaat.',
        ],
      },
      {
        h: 'Waar zie je het?', icon: 'crown',
        p: 'Tik op de wereldkaart op een stad: met edelmannen thuis zie je meteen of ze er iets kunnen doen. '
          + 'In het venster <b>Vertrekken</b> zie je hoeveel trouw de stad verliest als je wint.',
      },
    ],
  },
  {
    id: 30,
    at: '2026-12-06T17:30:00+01:00',
    tag: 'Gevechten',
    icon: 'replay',
    title: 'Replays tonen nu een slag die echt zo verlopen kan zijn',
    intro: 'Een slag die vanzelf verliep, wordt berekend en daarna voor jou nagespeeld. Tot nu toe moest de replay daarvoor flink '
      + 'bijsturen, en dat zag je soms: een soldaat die niet viel, een winnaar die plots veel harder sloeg. '
      + 'De replay speelt de slag nu veel natuurlijker na, en blijft precies kloppen met het rapport.',
    body: [
      {
        h: 'Wat is er anders?', icon: 'swords',
        ul: [
          'Voor de replay begint, zie je even <b>Replay voorbereiden…</b>. Je toestel speelt de slag dan een paar keer onzichtbaar na '
            + 'en zoekt zo de sterkte waarbij ze vanzelf uitkomt zoals het rapport zegt. Dat duurt meestal een seconde, op een gsm soms wat langer. '
            + 'Bekijk je dezelfde replay opnieuw, dan start ze meteen.',
          'Daarna hoeft er nog maar <b>heel weinig bijgestuurd</b> te worden. Soldaten vallen waar ze echt geraakt worden, '
            + 'de verliezer vecht tot het einde en de winnaar wordt niet plots onverslaanbaar.',
          'Heeft de winnaar zijn verliezen gehad, dan <b>breekt de verliezer en vlucht</b> hij, en de winnaar zet de achtervolging in. '
            + 'Wie ingesloten raakt, draait zich om en vecht terug.',
        ],
      },
      {
        h: 'Bezweken aan hun verwondingen', icon: 'scroll',
        p: 'Soms moet volgens het rapport nog een klein restje van de winnaar sneuvelen terwijl er geen vijanden meer over zijn. '
          + 'Die soldaten bezwijken dan na de slag aan hun verwondingen. Het eindscherm zegt eerlijk hoeveel dat er waren. '
          + 'Ze zitten al in de aantallen van het rapport: aan de uitslag en je verliezen verandert niets.',
      },
      {
        h: 'Waar vind je replays?', icon: 'play',
        p: 'Zoals voorheen: in het <b>rapport</b> van een slag die automatisch verliep (24 uur lang), op het uitslagkaartje, '
          + 'en voor overvallen van de barbaren in het <b>logboek</b> van je stad.',
      },
    ],
  },
  {
    id: 29,
    at: '2026-12-06T12:00:00+01:00',
    tag: 'Gevechten',
    icon: 'shield',
    title: 'Een stad met veel boogschutters is niet langer onneembaar',
    intro: 'Een stad vol boogschutters hield een aanvaller bijna altijd weg van de muur. Schutters op de muur zijn nu minder sterk, '
      + 'je soldaten blijven niet meer stilstaan onder vuur en je hebt een nieuwe formatie om tot aan de muur te geraken.',
    body: [
      {
        h: 'Schutters op de muur', icon: 'target',
        ul: [
          'Ze schieten <b>niet verder</b> dan op de grond, en hun pijlen doen er <b>30% minder schade</b>. De muur geeft hen nog wel dekking.',
          'Er is maar <b>plaats voor 4 schutters per muurstuk</b>. Wie er niet meer op past, staat achter de muur.',
        ],
      },
      {
        h: 'Als je zelf bestuurt', icon: 'swords',
        ul: [
          '<b>Niet stilstaan onder vuur</b>: worden je soldaten ±5 seconden beschoten zonder dat ze zelf iemand kunnen raken, dan doen ze iets. '
            + 'Kunnen ze bij de schutter, dan vallen ze hem aan. Zo niet, dan slaat je voetvolk een bres in de dichtste muur of poort en stormt het daarna door. '
            + 'Lukt ook dat niet (ruiters, of als verdediger), dan wijken ze tot buiten het bereik van de schutters.',
          'Nieuwe formatie <b>Schilddak</b> (toets 6): de schilden gaan omhoog. Je soldaten krijgen nog maar <b>een kwart</b> van de schade van pijlen, stenen en torens, '
            + 'maar ze lopen traag en vechten minder goed. Ideaal om tot aan de muur te geraken. Voor wie te voet gaat met een schild: '
            + 'speerdragers, zwaardvechters, hoplieten, leeuwenwacht, onsterfelijken en peltasten.',
          '<b>Rammen en katapulten</b> zijn nu elk een eigen regiment, ook in een groot leger. Zo stuur je ze los van elkaar en val je op meerdere plaatsen tegelijk aan.',
        ],
      },
      {
        h: 'Uitproberen?', icon: 'flag',
        p: 'In de <b>oefenslag</b> heb je als aanvaller nu 2 rammen en 2 katapulten. Een stad met veel schutters blijft sterk, '
          + 'maar met genoeg troepen, rammen en een schilddak geraak je er nu wel in.',
      },
    ],
  },
  {
    id: 28,
    at: '2026-12-05T19:30:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Elite-eenheden tonen hun kracht nu ook als je zelf bestuurt',
    intro: 'De speciale eigenschappen van de elite-eenheden werkten tot nu toe vooral als een slag vanzelf verliep. '
      + 'Vanaf nu werken ze ook in elke slag die je zelf bestuurt, en in de replays.',
    body: [
      {
        h: 'Wat verandert er in een slag die je zelf bestuurt?', icon: 'shield',
        ul: [
          '<b>Hopliet</b> en <b>Onsterfelijke</b> zijn taai: na de slag blijkt een deel van wie viel enkel gewond. Je verliest er zo 40% (hopliet) of 30% (onsterfelijke) minder.',
          'De <b>Leeuwenwacht</b> is als verdediger sterker: beter beschermd, harder in de aanval, en ze slaan niet snel op de vlucht.',
          'De <b>Oorlogsolifant</b> zaait angst: vijanden in de buurt van een olifant verliezen een deel van hun verdediging en slaan sneller op de vlucht. '
            + 'Je ziet het aan een <b>rood bolletje</b> bij hun vaandel. Wie bij een priester staat, is niet bang.',
          'De <b>Stenenwerper</b> beukt muren nu echt zo hard als twee stormrammen.',
          'Eenheden met een bonus tegen een soort vijand (zoals de <b>Kamelenruiter</b> tegen ruiters) houden ook beter stand tegen die vijand, net als in een automatische slag.',
        ],
      },
      {
        h: 'Wat betekent dat voor jou?', icon: 'swords',
        p: 'Of je nu zelf bestuurt of de slag laat lopen: je elite-eenheden zijn even veel waard. Kijk in de hulp bij <b>Volkeren</b> wat jouw eenheden kunnen.',
      },
    ],
  },
  {
    id: 27,
    at: '2026-12-05T13:20:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Eerlijkere automatische slagen en een slimmere computer',
    intro: 'We hebben nagekeken of een slag die je niet zelf bestuurt eerlijk verloopt. Op een paar plaatsen telde niet alles mee wat '
      + 'je stad verdedigt, en de computer deed soms rare dingen bij een belegering. Dat is nu rechtgezet.',
    body: [
      {
        h: 'Wat telt nu wel mee?', icon: 'shield',
        ul: [
          'Speel je een slag zelf en sluit je het spel halverwege? Dan rekent de server de rest uit. Vroeger zonder je muur, torens, '
            + 'dorpelingen, smidse en onderzoek: zo kon je een slag verliezen die je automatisch had gewonnen. Nu telt alles mee. '
            + 'Is er al een bres, dan staat je muur open, en torens die al gesloopt zijn, schieten niet meer.',
          'Bij een <b>overval van de barbaren</b> die vanzelf verloopt, telt nu ook je onderzoek uit de Academie (zoals kokende pek en torenkruisbogen).',
          'Val je een <b>roverskamp</b> aan, dan helpt je eigen onderzoek nu ook als de slag vanzelf verloopt, net zoals wanneer je zelf bestuurt.',
        ],
      },
      {
        h: 'De computer belegert beter', icon: 'castle',
        p: 'Dit zie je als je zelf verdedigt tegen een aanval die de computer bestuurt, en in de replays.',
        ul: [
          'Rammen rijden na een bres niet meer dwars door je verdedigers naar het plein. Ze lokten zo je soldaten weg van de bres.',
          'Soldaten die wachten tot de muur valt, staan niet meer vlak voor je muur waar je schutters en torens hen zomaar neerschieten. '
            + 'Ze wachten net buiten bereik, de ruiters op de flanken.',
          'Doe je een <b>uitval</b> naar de rammen, dan vallen de wachtende soldaten je aan in plaats van toe te kijken.',
        ],
      },
    ],
  },
  {
    id: 26,
    at: '2026-12-04T17:09:00+01:00',
    tag: 'Koning van de Heuvel',
    icon: 'crown',
    title: 'De heuvelstad wordt makkelijker: de Wachters zijn gehalveerd',
    intro: 'De heuvelstad bleek te zwaar om in te nemen. Vanaf nu hebben de Wachters een leger van <b>400 bevolking</b>: '
      + 'zoveel als een volle stad met een stadscentrum op niveau 5. Dat geldt meteen, ook voor de heuvelstad die nu op de kaart staat.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'crown',
        ul: [
          'De Wachters hebben nog <b>400 bevolking</b> aan soldaten in plaats van 800: de helft van vroeger. Ridders en ruiters nemen 2 plaatsen in, dus dat zijn 350 soldaten.',
          'Dat geldt <b>nu al</b> voor de heuvelstad op de kaart, en voor elke nieuwe heuvelstad. Wie daar al sneuvelde, blijft weg.',
          'Muur, torens en onderzoek blijven op het hoogste niveau, en wat sneuvelt groeit nog altijd heel traag terug (1% per uur), nooit boven die 400.',
          'Tik op de heuvelstad op de kaart: je ziet daar hoe groot het leger van de Wachters bij het begin was. Hoeveel er nog over zijn, blijft geheim.',
        ],
      },
      {
        h: 'Wat betekent dat voor jou?', icon: 'swords',
        ul: [
          'Met je clan samen is de heuvelstad nu goed haalbaar. Stuur jullie legers kort na elkaar: er komt hooguit om de 15 minuten een aanval aan.',
          'Ook de computerspelers rekenen met de kleinere bezetting: verwacht dat zij ook sneller een poging wagen.',
        ],
      },
    ],
  },
  {
    id: 24,
    at: '2026-12-03T18:45:00+01:00',
    tag: 'Computerspelers',
    icon: 'up',
    title: 'De computerspelers worden sterker',
    intro: 'De computerspelers liepen ver achter op de echte spelers. Ze bouwen nu slimmer, sparen beter en zetten ook een monument. '
      + 'Wie ver achterstaat, haalt sneller in.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'up',
        ul: [
          'Ze verdelen hun dorpelingen beter: geen bergen voedsel meer terwijl het hout op is. Wat ze te veel hebben, ruilen ze op de markt.',
          'Terwijl ze sparen voor een nieuw tijdperk, bouwen ze verder met wat ze over hebben.',
          'Vanaf het <b>Tijdperk van de Gilden</b> bouwen ze een <b>monument</b>. Is hun stad vol, dan kopen ze er grond voor bij.',
          'Computerspelers die ver achterstaan, verzamelen een tijd lang meer grondstoffen tot ze weer bij zijn.',
        ],
      },
      {
        h: 'Wat betekent dat voor jou?', icon: 'swords',
        ul: [
          'De zwakke computerspelers mikken nu op iets minder dan een gewone speler, de gemiddelde net iets hoger, en de sterke op de top van de ranglijst.',
          'Ze groeien nog altijd mee met de echte spelers: als iedereen trager gaat, gaan zij ook trager.',
          'Verwacht de komende dagen dus sterkere buren, en meer tegenstand in de strijd om de heuvelstad.',
        ],
      },
    ],
  },
  {
    id: 23,
    at: '2026-12-03T14:30:00+01:00',
    tag: 'Vazallen',
    icon: 'scales',
    title: 'Vazallen komen na 3 dagen weer vrij',
    intro: 'Een vazal blijft niet meer voor altijd vazal: na 3 dagen is zijn stad vanzelf weer vrij.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'scales',
        ul: [
          'Een stad die vazal wordt, is na <b>3 dagen</b> vanzelf weer vrij. In je stadsoverzicht en op de kaart zie je hoe lang nog.',
          'Wie vandaag al vazal werd, krijgt ook 3 dagen, te rekenen vanaf het moment dat hij vazal werd.',
          'Sneller vrij kan nog altijd: een <b>clanlid van de vazal</b> wint een aanval op de heer.',
          'Vrijkopen kan nog altijd niet. Na de bevrijding is de stad 24 uur beschermd tegen edelmannen.',
          'De rest blijft: de helft van de productie als schatting om de 6 uur, geen aanvallen op de heer en zijn clan, en een vazal doet niet mee om de heuvelstad.',
        ],
      },
    ],
  },
  {
    id: 22,
    at: '2026-12-03T13:00:00+01:00',
    tag: 'Koning van de Heuvel',
    icon: 'crown',
    title: 'Koning van de Heuvel: vecht om de heuvelstad en verzamel 4 relikwieën',
    intro: 'Vanaf vandaag 17 uur verschijnt er een volledig uitgebouwde stad op de kaart, verdedigd door een enorm leger. '
      + 'Verover ze met je clan en hou ze 24 uur: dan verdient je clan een relikwie. De eerste clan met 4 relikwieën wint het spel.',
    body: [
      { video: '/media/koning-van-de-heuvel.mp4', poster: '/media/koning-van-de-heuvel.jpg', caption: 'Uitleg in beeld: de heuvelstad, relikwieën en vazallen.' },
      {
        h: 'De heuvelstad', icon: 'crown',
        ul: [
          'Op een willekeurige plek, minstens 6 tegels van elke stad, verschijnt de <b>heuvelstad</b>. Bovenaan in het spel zie je de aftelling.',
          'De <b>Wachters</b> verdedigen ze met <b>dubbel zo veel soldaten</b> als een volle stad, achter een muur, 4 torens en al het onderzoek op het hoogste niveau. Wat sneuvelt, groeit heel traag terug.',
          'Wie het <b>laatste leger</b> in de stad verslaat, wordt <b>koning</b>. Zijn overlevenden blijven in de stad als garnizoen.',
          'Er komt hooguit om de <b>15 minuten</b> een aanval aan. Valt je leger samen met een ander, dan schuift het op in de wachtrij: zo heeft iedereen tijd om elke slag zelf te spelen.',
          'Tik op de heuvelstad op de wereldkaart om aan te vallen, te verkennen of versterking te sturen.',
        ],
      },
      {
        h: 'Samen houden', icon: 'team',
        ul: [
          'Clanleden sturen <b>versterking</b> naar de heuvelstad. In een live slag bestuurt de koning al die troepen.',
          'Troepen in de heuvelstad zijn niet thuis: denk goed na hoeveel je stuurt en hoeveel je zelf houdt.',
          'Elke clan spaart <b>tijd</b> zolang ze de stad houdt, ook in stukken. Hield je clan de stad in totaal <b>24 uur</b>, dan verdient ze een <b>relikwie</b>.',
          'Daarna verdwijnt de stad, en <b>een uur later</b> verschijnt er een nieuwe, telkens in een ander deel van de kaart.',
        ],
      },
      {
        h: 'Relikwieën', icon: 'relic',
        ul: [
          'Een relikwie gaat in een <b>monument</b>: dat van de koning, of (heeft hij er geen) dat van een clanlid dat hij kiest. Heeft niemand in de clan een monument, dan gaat ze verloren.',
          'Iedereen ziet op de kaart <b>wie</b> een relikwie heeft (een gouden glinstering), maar niet hoeveel.',
          'Je kan een relikwie <b>verplaatsen</b> naar een clanlid met een monument. Dat wordt 2 uur vooraf aan iedereen gemeld, en de relikwie reist zichtbaar over de kaart.',
          'Versla je <b>alle troepen</b> in een stad en heb je zelf een monument, dan neem je al haar relikwieën mee.',
          'Er bestaan hooguit <b>4</b> relikwieën. Daarna komen er geen heuvelsteden meer: dan moet je ze van elkaar stelen. De eerste clan met <b>4 relikwieën wint het spel</b>.',
          'In de <b>Ranglijst</b> zie je per clan hoe lang ze koning was en hoeveel relikwieën ze heeft.',
        ],
      },
      {
        h: 'Vazallen', icon: 'scales',
        ul: [
          'Een vazal kan de heuvelstad <b>niet aanvallen of versterken</b>.',
          'Wordt de koning vazal, dan trekken alle troepen weg en staat de stad <b>leeg</b>: wie er eerst aankomt, wordt koning zonder slag.',
          'Ook de computerspelers doen mee: ze vallen aan als hun clan samen kan winnen, en versterken de stad als hun clan ze houdt.',
        ],
      },
      {
        h: 'Meldingen', icon: 'bell',
        p: 'Er is een nieuwe schakelaar <b>Koning van de Heuvel</b> bij Meldingen op je gsm (standaard aan): je hoort het als een heuvelstad verschijnt of valt en als een relikwie verdiend, verplaatst of gestolen wordt.',
      },
    ],
  },
  {
    id: 21,
    at: '2026-12-03T10:00:00+01:00',
    tag: 'Vazallen',
    icon: 'crown',
    title: 'Edelmannen slaan harder toe, vazallen betalen meer',
    intro: 'Iemand tot vazal maken was bijna onmogelijk: de trouw herstelde sneller dan je edelmannen heen en terug konden. '
      + 'Dat is veranderd. Met een goed voorbereide aanval onderwerp je nu een stad in één keer, en een vazal levert veel meer op. '
      + 'Maar pas op: een vazal kan zich niet meer vrijkopen.',
    body: [
      {
        h: 'Edelmannen', icon: 'crown',
        ul: [
          'De <b>eerste edelman</b> op een stad met volle trouw (100) zorgt voor veel onrust: <b>−50</b>.',
          'Elke <b>volgende</b> edelman doet <b>−30</b>, of <b>−35</b> als je Adelshof op <b>niveau 3</b> staat.',
          'Een Adelshof op <b>niveau 1</b> laat meteen <b>2</b> edelmannen toe, vanaf <b>niveau 2</b> zijn het er <b>3</b>.',
          'Overleven 3 edelmannen een gewonnen aanval op een trouwe stad, dan is die stad <b>meteen je vazal</b>.',
          'Sturen meerdere spelers edelmannen op dezelfde stad, dan wint <b>wie de trouw op 0 brengt</b>, ook als anderen het meeste deden.',
        ],
      },
      {
        h: 'Vazallen', icon: 'scales',
        ul: [
          'Een vazal stuurt zijn heer om de 6 uur <b>de helft van zijn productie</b> (vroeger een vijfde). Een stad in de Kroontijd levert zo al gauw ±25.000 grondstoffen per dag op.',
          'Een vazal blijft vazal <b>zonder einddatum</b>, en <b>vrijkopen kan niet meer</b>.',
          'Enkel een <b>clanlid van de vazal</b> kan hem bevrijden, door een aanval op de heer te winnen. Daarna is de stad 24 uur beschermd tegen edelmannen.',
          'Een vazal kan zijn heer <b>en diens clanleden</b> niet aanvallen.',
          'Wie al vazal was, houdt zijn oude einddatum.',
        ],
      },
      {
        h: 'Hoe verdedig je je?', icon: 'shield',
        ul: [
          'Een edelman doet enkel iets als de aanvaller het gevecht <b>wint</b> en de edelman het <b>overleeft</b>. Een sterk leger, muren en torens blijven de beste bescherming.',
          'Laat je clan je helpen met <b>versterking</b>, of ga een aanval <b>tegemoet</b> om de edelmannen onderweg te verslaan.',
          'Edelmannen werken nog altijd niet tegen een stad met minder dan 45% van de punten van de aanvaller, en een heer heeft hooguit 2 vazallen.',
        ],
      },
    ],
  },
  {
    id: 20,
    at: '2026-12-02T13:15:00+01:00',
    tag: 'Gevechten',
    icon: 'flag',
    title: 'Je troepen doen nu wat je vraagt',
    intro: 'Stuurde je in een slag ruiters naar de schutters achteraan, dan bleven ze vaak hangen bij de eerste vijanden die ze '
      + 'tegenkwamen, en opnieuw klikken hielp niet. Dat is opgelost: een bevel wordt uitgevoerd tot het klaar is.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'swords',
        ul: [
          'Tik je op een <b>vijand</b>, dan valt je regiment <b>enkel dat regiment</b> aan. Onderweg slaan ze niemand anders, ook niet wie hen aanvalt. Zo kan je ruiters rond de linie sturen om de schutters achteraan uit te schakelen.',
          'Stuur je troepen naar een <b>plek</b>, dan <b>lopen ze door</b> tot ze er zijn, in plaats van te blijven staan zodra er een vijand in de buurt komt.',
          'Wijs je een <b>muur of poort</b> aan, dan blijven ze daarop beuken.',
          'Staat het doelwit achter een muur, dan slaan ze eerst een bres en gaan ze daarna verder naar dat doelwit.',
          'Klik je opnieuw op een ander doelwit, dan laten ze meteen los waar ze mee bezig waren.',
          'Is het bevel klaar (aangekomen of het doelwit verslagen), of druk je op <b>Halt</b>, dan vechten ze weer tegen wie dichtbij komt. <b>Stormloop</b> blijft: op de dichtstbijzijnde vijand af.',
          'Let op: een regiment dat op de vlucht slaat, luistert nog altijd niet tot het hergroepeert.',
        ],
      },
    ],
  },
  {
    id: 19,
    at: '2026-12-02T10:15:00+01:00',
    tag: 'Seizoen',
    icon: 'flag',
    title: 'Het seizoen gaat gewoon door',
    intro: 'De balk "Oorlog! · nog …" bovenaan is weg, en het seizoen stopt niet meer na een vast aantal dagen. '
      + 'Je kan dus rustig verder bouwen, je leger uitbreiden en aanvallen.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'hourglass',
        ul: [
          'Er is <b>geen vaste einddatum</b> meer: het spel bevriest niet en er komt geen eindstand op een bepaalde dag.',
          'Hoe en wanneer het seizoen eindigt, wordt <b>later bepaald</b>. Je hoort het dan hier in het nieuws.',
          'Bovenaan zie je enkel nog hoelang je eigen <b>vrede</b> duurt (de eerste 24 uur na je start). Daarna is de balk weg.',
          'Een leger dat lang onderweg is, mag altijd vertrekken: er is geen "komt pas na het einde van het seizoen aan" meer.',
          'De <b>ranglijst</b> blijft gewoon bijhouden wie er voorstaat.',
        ],
      },
    ],
  },
  {
    id: 18,
    at: '2026-12-02T08:30:00+01:00',
    tag: 'Gevechten',
    icon: 'swords',
    title: 'Vechten op de muur, sneller troepen kiezen en een wiki met alle gebouwen',
    intro: 'Troepen op een muur staan nu echt óp de muur, en wie een bres slaat, kan met zijn voetvolk naar boven klimmen. '
      + 'Een slag is gewonnen zodra het vijandelijke leger verslagen is. En in een slag kies je je troepen zoals in je eigen stad.',
    body: [
      {
        h: 'Troepen op de muur', icon: 'shield',
        ul: [
          'Schutters en soldaten op een stenen muur staan nu <b>midden op de weergang, achter de kantelen</b>, met een streep in hun kleur onder hun voeten. Op een houten palissade staan ze achter de palen, met hun bovenlijf erboven.',
          'Zolang de muur heel is, geraakt het <b>voetvolk van de aanvaller niet aan de troepen op de muur</b>. Schutters schieten er wel op, maar de muur geeft dekking.',
          'Is er een <b>bres</b> (of is de poort kapot) en val je de troepen op de muur aan, dan <b>klimt je voetvolk via de binnenkant naar boven</b> en vecht het daar verder. Je ziet ze zelfs de muur opklimmen.',
          'Enkel wie op <b>twee benen</b> loopt, kan op de muur: ruiters, ridders, kamelen, strijdwagens, olifanten, schutters te paard (yabusame) en belegeringstuig blijven beneden.',
        ],
      },
      {
        h: 'Gewonnen = het vijandelijke leger is verslagen', icon: 'trophy',
        ul: [
          'Zodra alle verdedigers verslagen zijn of op de vlucht slaan, is de slag <b>meteen gewonnen</b>. Je hoeft de wachttorens of andere gebouwen niet meer te slopen.',
          'Dat geldt voor elke slag: oefenslagen, slagen tegen computerspelers en tegen echte spelers.',
          'Heeft een stad helemaal geen leger (enkel muren en torens), dan moet je nog altijd tot op het plein voor het stadscentrum geraken.',
        ],
      },
      {
        h: 'Troepen kiezen zoals in je stad', icon: 'people',
        ul: [
          '<b>1 tik</b> (of klik) op een soldaat: enkel die troep. Geef je hem een bevel, dan gaat hij apart als een eigen regiment (met een eigen kaartje onderaan).',
          '<b>2 keer tikken</b> (dubbelklik): alle troepen van die soort.',
          '<b>Ingedrukt houden</b>: je hele leger.',
          'Een kaartje onderaan of een vaandel kiest nog altijd een heel regiment. De nieuwe knop <b>Klaar</b> laat je gekozen troepen staan waar ze staan en wist de keuze.',
        ],
      },
      {
        h: 'Wiki: alle gebouwen', icon: 'book',
        p: 'In de <b>Hulp</b> staat nu een wiki met elk gebouw uit het spel: wat het doet, vanaf welk tijdperk je het kan bouwen, hoeveel '
          + 'je er mag hebben en waarom het de moeite loont. Bovenaan de Hulp brengt de knop <b>Wiki: alle gebouwen</b> je er meteen naartoe.',
      },
    ],
  },
  {
    id: 17,
    at: '2026-12-01T15:15:00+01:00',
    tag: 'Server',
    icon: 'clock',
    title: 'Het spel reageert sneller: de server staat nu bij ons in Europa',
    intro: 'De gegevens van het spel stonden tot vandaag in een datacenter in Amerika. Nu staan ze in West-Europa, dicht bij ons. '
      + 'Alles wat je doet, hoeft dus niet meer over de oceaan en terug.',
    body: [
      {
        h: 'Wat merk je ervan?', icon: 'motion',
        ul: [
          'Het spel <b>opent en ververst sneller</b>.',
          '<b>Bouwen, trainen en legers sturen</b> reageren vlotter: elke klik moest vroeger soms tien keer na elkaar heen en terug naar Amerika.',
          'In een <b>live slag</b> komen je bevelen sneller aan, zodat er minder verspringt.',
        ],
      },
      {
        h: 'Even onderhoud vandaag', icon: 'hourglass',
        p: 'Rond 15:11 stond het spel 45 seconden in onderhoud terwijl alles overgezet werd. Je verloor niets: legers onderweg en '
          + 'overvallen van de barbaren stonden zolang stil en lopen nu verder met dezelfde resterende tijd. Bouwen, trainen en '
          + 'grondstoffen liepen gewoon door.',
      },
    ],
  },
  {
    id: 16,
    at: '2026-11-30T15:50:00+01:00',
    tag: 'Legers',
    icon: 'flag',
    title: 'Troepen terugroepen, en wat je leger echt kan vertellen',
    intro: 'Stuurde je een leger de verkeerde kant op? Roep het terug. En wie een vijandelijk leger tegemoet gaat, weet nu enkel '
      + 'wat zijn eigen troepen gezien hebben.',
    body: [
      {
        h: 'Troepen terugroepen', icon: 'home',
        ul: [
          'Elk leger dat je stuurde en nog onderweg is (een aanval, verkenners, versterking of troepen die een leger tegemoet gaan), kan je nu <b>terugroepen</b>.',
          'Tik het leger aan op de <b>wereldkaart</b> of in de lijst van je legers en kies <b>Terugroepen</b>. Ze keren om waar ze staan en zijn even lang terug onderweg als ze al stapten.',
          'Een leger dat al aankwam of in een slag staat, kan niet meer terug. Karavanen roep je niet terug.',
          'Roept een vijand zijn aanval terug, dan zie je zijn leger terugkeren in plaats van een aanval.',
        ],
      },
      {
        h: 'Een leger tegemoet gaan: wat weet je achteraf?', icon: 'scroll',
        ul: [
          '<b>Win je</b> de open veldslag, dan keken je troepen rustig: je rapport toont het hele vijandelijke leger.',
          '<b>Vluchten je troepen</b> of trek je ze zelf terug, dan zagen ze het leger maar vluchtig, in paniek: je rapport toont een ruwe schatting met vraagtekens.',
          '<b>Keert niemand terug</b>, dan kan ook niemand vertellen wat er gebeurde: je weet niet wat voor leger het was en er is geen replay.',
          'Nieuw: bestuur je de open veldslag zelf, dan kan je je troepen ook <b>terugtrekken</b>. Ze keren naar huis, maar het vijandelijke leger trekt dan verder naar je stad.',
        ],
      },
      {
        h: 'Wat zie je van een vijandelijk leger?', icon: 'shield',
        ul: [
          'Een aanval op jou of op een clanlid toont enkel <b>troepen</b> op weg: niet welke en niet hoeveel, ook geen stormram op het pad.',
          'De aanvallen en versterkingen van je eigen clan zie je wel helemaal: tik ze aan op de wereldkaart om te zien wat er gestuurd werd.',
        ],
      },
    ],
  },
  {
    id: 15,
    at: '2026-11-30T14:30:00+01:00',
    tag: 'Meldingen',
    icon: 'chat',
    title: 'Een melding op je gsm bij een nieuw chatbericht',
    intro: 'Mis geen bericht meer van je clan of van een andere speler: als iemand je iets stuurt, krijg je een melding op je gsm, '
      + 'ook als het spel dicht is.',
    body: [
      {
        h: 'Wat krijg je?', icon: 'bell',
        ul: [
          'Een melding bij een nieuw <b>privébericht</b>, een bericht in de <b>clanchat</b> en een bericht aan <b>iedereen</b>. Je eigen berichten niet.',
          'Komen er meer berichten na elkaar, dan zie je het laatste en hoeveel er nog nieuw zijn. Een privébericht gaat altijd voor.',
          'Tik je op de melding, dan opent het spel meteen dat gesprek.',
          'Heb je het spel open, dan krijg je geen melding: je ziet de berichten dan al in het spel.',
        ],
      },
      {
        h: 'Aan of uit', icon: 'check',
        ul: [
          'Staan je meldingen al aan, dan staat <b>Nieuw chatbericht</b> er vanzelf bij, aan.',
          'Liever niet? Zet het uit bij <b>Meldingen op je gsm</b> in je stadsoverzicht (of op de wereldkaart), net als de andere meldingen. Dat geldt per toestel.',
          'Een bericht aan iedereen gaat naar veel gsm\'s tegelijk: soms komt die melding een paar minuten later.',
        ],
      },
    ],
  },
  {
    id: 14,
    at: '2026-11-30T08:00:00+01:00',
    tag: 'Balans',
    icon: 'castle',
    title: 'Eén muurring per stad, en de katapult schiet van ver',
    intro: 'Sommige steden zaten achter vijf lagen muur: zo raakte niemand er nog in. Voortaan heeft elke stad genoeg muur voor '
      + 'één stevige ring rond haar bouwgrond, en niet meer. De katapult wordt het wapen om zo\'n ring open te breken.',
    body: [
      {
        h: 'Hoeveel muur mag je hebben?', icon: 'castle',
        ul: [
          'Genoeg voor <b>één ring langs de rand van je bouwgrond</b>, hoeken en poorten inbegrepen. We rekenden het na voor veertig uitgebouwde steden per tijdperk: '
            + 'een ring rond al je gebouwen is altijd korter.',
          'Per tijdperk: <b>44</b> muurstukken in het Vuursteentijdperk, <b>52</b> in het Brons, <b>60</b> in het IJzer en <b>68</b> in het Gilden- en Kroontijdperk. '
            + 'Gekochte grond maakt de rand langer en geeft dus ook meer muur.',
          'Een <b>tweede muur binnen je muur</b> kan niet meer. Wil je een grotere ring, verplaats dan je muur (gratis) of breek ze eerst af.',
          'Je ziet je teller op het kaartje <b>Muur</b> in het bouwmenu en in het paneel van de stadsmuur.',
        ],
      },
      {
        h: 'Had je meer muur?', icon: 'check',
        ul: [
          'Dan bleef je <b>buitenste ring</b> staan en verdween de rest. Het <b>niveau van je stadsmuur blijft</b>: je ring is even sterk als voordien.',
          'Wat weggehaald werd, krijg je <b>terug</b>: de prijs van elk muurstuk op je huidige niveau, en een poort volledig. Bij het openen van je stad zie je hoeveel.',
        ],
      },
      {
        h: 'De katapult: nu echt van ver', icon: 'hammer',
        ul: [
          'Een katapult schiet van <b>10 tegels</b> ver op muren, poorten en torens. Dat is verder dan de schutters op je muur (6, met taxusboog 7) '
            + 'en de hoogste toren (8, met torenkruisbogen 9) reiken.',
          'Hij <b>houdt zelf afstand</b> en wordt dus niet geraakt vanaf of achter de muur. Katapulten van één regiment schieten samen op hetzelfde stuk muur, '
            + 'en ze doen meer schade: drie katapulten slaan een bres in een stenen muur in ongeveer 20 seconden.',
          'In een automatisch uitgerekende slag verliezen katapulten veel minder als je wint: ze stonden buiten bereik.',
          'Als verdediger hou je ze enkel tegen met een <b>uitval</b>: stuur ruiters of voetvolk door je poort op de katapulten af.',
        ],
      },
    ],
  },
  {
    id: 13,
    at: '2026-11-29T18:00:00+01:00',
    tag: 'Gevechten',
    icon: 'shield',
    title: 'Open veldslag: ga een aanval tegemoet',
    intro: 'Komt er een leger op je stad af, dan hoef je niet meer achter je muren te wachten. Stuur je troepen het leger tegemoet '
      + 'en vecht in open veld, nog voor het bij je voorraad kan.',
    body: [
      {
        h: 'Hoe gaat het?', icon: 'map',
        ul: [
          'Tik het aanvallende leger aan op de <b>wereldkaart</b> (of kies <b>Tegemoet gaan</b> bij de aanval in de lijst van legers).',
          'Kies welke troepen van thuis vertrekken. Je ziet meteen <b>wanneer en waar</b> ze het leger ontmoeten: hoe trager je troepen, hoe dichter bij je stad.',
          'Daar volgt een slag in <b>open veld</b>, zonder muren of torens. Ben je online, dan kies je zoals altijd: zelf besturen of automatisch.',
        ],
      },
      {
        h: 'Wat gebeurt er daarna?', icon: 'swords',
        ul: [
          '<b>Win je</b>, dan keert het vijandelijke leger terug naar huis en blijft je stad (en je voorraad) gespaard. Je troepen komen terug met de krijgsbuit.',
          '<b>Verlies je</b>, dan kan de aanvaller met wat overblijft <b>verder naar je stad</b>. Daar wachten je muren, torens en de troepen die thuis bleven. '
            + 'Zijn rammen en katapulten kapot, dan wordt het voor hem een stuk moeilijker.',
          'Wie een open veldslag won, kan zijn leger daarna nog laten <b>terugkeren</b> in plaats van door te stoten (knop Terugkeren bij je leger).',
          'De aanvaller ziet je troepen aankomen op de kaart, maar niet hoeveel het er zijn.',
        ],
      },
    ],
  },
  {
    id: 12,
    at: '2026-11-29T16:00:00+01:00',
    tag: 'Nieuwe eenheid',
    icon: 'hammer',
    title: 'De katapult: muren kapotschieten van op afstand',
    intro: 'Naast de stormram bouwt je belegwerkplaats nu ook katapulten. Ze schieten van ver op muren, poorten en torens, '
      + 'maar wie op de muur staat, kan ze ook raken.',
    body: [
      {
        h: 'Eerst onderzoeken', icon: 'book',
        ul: [
          'In de <b>Academie</b> is er een nieuwe soort onderzoek: <b>Belegering</b>.',
          '<b>Katapult</b> (vanaf het IJzertijdperk): daarna bouwt je belegwerkplaats katapulten.',
          '<b>Brandende projectielen</b> (vanaf het Gildentijdperk): je katapulten slingeren brandende keien. Ze doen 50% meer '
            + 'schade aan muren, poorten en torens, en de vlammen raken ook de soldaten die vlak bij de inslag staan, '
            + 'bijvoorbeeld de schutters op het muurstuk dat je beschiet.',
        ],
      },
      {
        h: 'Hoe gebruik je hem?', icon: 'target',
        ul: [
          'Een katapult is <b>heel traag</b> (nog trager dan een ram) en neemt 3 plaatsen in je bevolking in.',
          'Hij schiet van <b>6 tegels</b> ver. Dat is precies zo ver als een <b>schutter op de muur</b>: wie je muur beschiet, '
            + 'kan dus terug geraakt worden. Bescherm je katapulten met je eigen schutters, of schiet eerst de schutters van de muur.',
          '<b>Torens</b> schieten nu verder naarmate ze hoger zijn: 6 tegels op niveau 1, tot 8 op niveau 5 (met torenkruisbogen +1). '
            + 'Een toren vlak achter je muur raakt een katapult vanaf niveau 2.',
          'In een automatische slag telt een katapult als anderhalve stormram tegen je muur (met brandende projectielen meer).',
          'Probeer het in de <b>oefenslag</b>: de aanvaller heeft er nu een katapult bij.',
        ],
      },
    ],
  },
  {
    id: 11,
    at: '2026-11-29T14:00:00+01:00',
    tag: 'Nieuwe eenheid',
    icon: 'star',
    title: 'Priesters geven je leger moed, en het monument houdt je volk trouw',
    intro: 'In de kathedraal leid je nu priesters op. Ze vechten zelf amper, maar wie bij hen staat, houdt langer stand. '
      + 'En je monument maakt je volk trots: de trouw herstelt sneller.',
    body: [
      {
        h: 'De priester', icon: 'star',
        ul: [
          'Train hem in de <b>kathedraal</b> (Kroontijd): 100 voedsel en 180 goud, 1 plaats in je bevolking.',
          'In een slag die je <b>zelf bestuurt</b>: elk regiment binnen 5 tegels van een priester verliest <b>40% minder moed</b>, '
            + 'slaat pas op de vlucht onder <b>15% moed</b> (anders 30%) en krijgt zijn moed twee keer zo snel terug. '
            + 'Je ziet het aan een <b>gouden zonnetje</b> boven de vlag van het regiment.',
          'Stuurt de computer je troepen, dan volgen de priesters je grootste regiment, een paar stappen erachter.',
          'In een <b>automatische</b> slag: één priester per 15 soldaten geeft volle steun, tot <b>+10% kracht</b>, '
            + 'en je soldaten zijn niet meer bang van olifanten. Ook als verdediger.',
          'Probeer het in de <b>oefenslag</b>: daar heeft elke kant nu 2 priesters.',
        ],
      },
      {
        h: 'Trouw herstelt sneller', icon: 'crown',
        p: ['Na een aanval met een edelman herstelt de trouw van je stad vanzelf met <b>2 per uur</b>. Een kathedraal doet daar '
          + '<b>1 per uur per niveau</b> bij (tot +3), en nu ook je <b>monument</b>: <b>0,5 per uur per niveau</b> (tot +2,5).',
        'Met alles op het hoogste niveau herstelt je trouw dus met 7,5 per uur in plaats van 2: na één edelman (−25) ben je '
          + 'in ruim 3 uur weer helemaal trouw in plaats van na 12,5 uur.'],
      },
    ],
  },
  {
    id: 10,
    at: '2026-11-29T12:30:00+01:00',
    tag: 'Uitleg',
    icon: 'star',
    title: 'Het gildehuis uitgelegd, en wat brengt de Kroontijd?',
    intro: 'Je kan in het gildehuis niets maken: het werkt vanzelf. Dat staat er nu duidelijk bij, samen met wat het je per uur '
      + 'oplevert. Het gildehuis ziet er ook meteen uit als een echt gildehuis, en je ziet beter wat een nieuw tijdperk brengt.',
    body: [
      {
        h: 'Hoe werkt het gildehuis?', icon: 'star',
        p: ['Het gildehuis traint geen troepen en maakt niets. Zolang het staat, brengen al je werkende dorpelingen in de stad '
          + '(ook de vissers) <b>3% meer voedsel, hout, steen en goud op per niveau</b>. Op niveau 4 is dat 12%, op niveau 5 15%.',
        'Tik je erop, dan zie je hoeveel het je nu per uur extra oplevert en hoe groot al je bonussen samen zijn (molen erbij). '
          + 'De molen werkt op dezelfde manier, maar enkel voor voedsel.'],
      },
      {
        h: 'Een echt gildehuis', icon: 'castle',
        p: 'Al vanaf niveau 1 een hoog stenen koopmanshuis met een <b>trapgevel</b> en een pannendak, zoals op het kaartje in het '
          + 'bouwmenu (vroeger was dat pas vanaf niveau 2; niveau 1 was vakwerk met een rieten dak). Daarna komen er per niveau een '
          + 'pakhuis, een erker en een galerij, een klokkentoren en gouden sierstukken bij.',
      },
      {
        h: 'Wat brengt een nieuw tijdperk?', icon: 'crown',
        ul: [
          'Tik op je <b>stadscentrum</b>: onder <i>Nieuw in het …</i> staan de nieuwe gebouwen en eenheden met een plaatje, en alles wat er verder verandert.',
          'In het <b>bouwmenu</b> staat op gebouwen van een later tijdperk een label, bv. <b>Kroontijd</b> op het Adelshof en de kathedraal.',
          '<b>De Kroontijd</b> brengt: het <b>Adelshof</b> en de <b>edelman</b> (andere steden tot vazal maken), de <b>kathedraal</b> '
            + '(trouw en punten), <b>niveau 5</b> voor bijna alle gebouwen, de derde rij onderzoek in de <b>Academie</b>, +10% opbrengst, '
            + 'meer buit per soldaat, meer bevolking en opslag, grotere vondsten en ruim 2.500 punten. Let op: het barbarenkamp en de overvallen worden ook groter.',
        ],
      },
    ],
  },
  {
    id: 9,
    at: '2026-11-29T12:00:00+01:00',
    tag: 'Grafisch',
    icon: 'crown',
    title: 'Een paleis voor je edelen en een echt wereldwonder',
    intro: 'Het Adelshof en het monument zijn de duurste gebouwen van het spel, maar zagen er niet zo uit. Dat is nu anders: het '
      + 'Adelshof is een paleis met een gouden kroon, en elk volk bouwt zijn eigen wereldwonder.',
    body: [
      {
        h: 'Het Adelshof', icon: 'crown',
        ul: [
          '<b>Niveau 1</b>: een herenhuis van twee verdiepingen met een zuilenportiek, een trap met een rode loper, vaandels aan de gevel en twee wachters bij de trap.',
          '<b>Niveau 2</b>: twee hoektorens, een balkon, een groot wapenschild met een kroontje, een gouden kroonlijst en een tuintje met een fontein.',
          '<b>Niveau 3</b>: een uitkijktoren met een grote <b>gouden kroon</b> vol edelstenen, gouden beelden en lantaarns.',
          'Elk volk bouwt het met zijn eigen muren, daken en kleuren.',
        ],
      },
      {
        h: 'Waarom kan ik geen edelman opleiden?', icon: 'check',
        p: 'In het Adelshof staat nu een lijstje met alles wat je nodig hebt, met een vinkje of een kruisje: het Kroontijdperk, '
          + 'een afgewerkt Adelshof, geen andere edelman in opleiding, plaats voor nog een edelman (één per niveau), '
          + '<b>5 plaatsen</b> in je bevolking en de grondstoffen (onder meer <b>7.000 goud</b>). Ontbreekt er iets, dan zie je '
          + 'precies hoeveel en wat je eraan kan doen, met een knop om plaats te maken als je bevolking vol zit.',
      },
      {
        h: 'Een wereldwonder per volk', icon: 'star',
        ul: [
          '<b>Grieken</b>: een tempel met een zuilengang, een beschilderde fries, beelden in het fronton en een gouden beeld.',
          '<b>Egyptenaren</b>: van een lage mastaba over een trappenpiramide tot een gladde piramide met een gouden top, obelisken en sfinxen.',
          '<b>Babyloniërs</b>: een ziggurat met terrassen, hangende tuinen, blauwe tegels met gouden rozetten en een blauwe poort.',
          '<b>Yamato</b>: een pagode die tot vijf verdiepingen groeit, met een rode poort, kersenbomen, stenen lantaarns en een vijver.',
          '<b>Perzen</b>: een paleis met een grote koepel, minaretten, een tegelpoort en een tuin met een waterkanaal en cipressen.',
          'Op elk niveau komt er iets bij; op niveau 5 schittert alles van het goud.',
        ],
      },
    ],
  },
  {
    id: 8,
    at: '2026-11-28T21:00:00+01:00',
    tag: 'Snelheid',
    icon: 'move',
    title: 'Vlotter schuiven en zoomen op je gsm',
    intro: 'Schuiven en in- of uitzoomen in je stad haperde op sommige gsm\'s, vooral op Android. We zochten uit waarom en '
      + 'pakten de grootste oorzaken aan.',
    body: [
      {
        h: 'Wat was de oorzaak?', icon: 'magnifier',
        p: [
          'Als je inzoomt, tekent het spel de grond opnieuw in scherpe stukken: kasseien, gras, bloemen, het water. Eén zo\'n stuk '
          + 'tekenen duurde op een gsm soms een tiende van een seconde, aan één stuk door. Gebeurde dat terwijl je schoof of '
          + 'knijpte, dan bleef het beeld even hangen.',
          'Daarnaast begon het spel bij elke tussenstap van het zoomen scherpere versies van de gebouwen te maken, en bakte het '
          + 'in de eerste minuut de wereldkaart klaar op de achtergrond. Ook dat nam rekenkracht weg op het verkeerde moment.',
        ],
      },
      {
        h: 'Wat is er veranderd?', icon: 'star',
        ul: [
          'Op een gsm of tablet zijn de scherpe grondstukken vier keer kleiner, dus elk stuk is veel sneller klaar.',
          'Zolang je vinger beweegt, maakt het spel geen nieuwe stukken. Je ziet dan even de gewone grond; een fractie van een seconde na het loslaten wordt alles weer scherp.',
          'Tijdens het knijpen blijft de grond die al scherp was ook scherp (geen wazige flits meer).',
          'Scherpere gebouwen worden pas gemaakt als je klaar bent met zoomen.',
          'De wereldkaart wacht met bakken zolang je je stad aanraakt, en doet het in kleinere stappen.',
        ],
      },
      {
        h: 'Nog steeds traag?', icon: 'motion',
        p: 'Zet dan ook de <b>rustige stad</b> aan (de knop met het lopende mannetje rechts in je stad), en laat ons weten op welk toestel je speelt.',
      },
    ],
  },
  {
    id: 7,
    at: '2026-11-28T19:00:00+01:00',
    tag: 'Regels',
    icon: 'cart',
    title: 'Karavanen: één per 8 uur naar dezelfde speler',
    intro: 'Clanleden steunen elkaar met karavanen vol grondstoffen, en dat blijft zo. Maar één speler onbeperkt volstoppen met '
      + 'de voorraad van zijn bondgenoten maakte het spel scheef. Daarom kan je nu naar eenzelfde speler maar <b>één karavaan per 8 uur</b> sturen.',
    body: [
      {
        h: 'Wat verandert er?', icon: 'clock',
        ul: [
          'Na een karavaan naar een speler moet je 8 uur wachten voor je diezelfde speler opnieuw grondstoffen kan sturen.',
          'Naar een ander clanlid mag wel meteen: de wachttijd geldt per ontvanger.',
          'Een karavaan kan nog altijd zoveel dragen als je markt toelaat (1.000 per niveau). Kies dus goed wat je meegeeft.',
          'De schatting van een vazal aan zijn heer telt niet mee.',
          'De computerspelers volgen dezelfde regel.',
        ],
      },
      {
        h: 'Waar zie je het?', icon: 'cart',
        p: 'Bij <b>Grondstoffen sturen</b> staat wanneer de volgende karavaan naar die speler kan (klokuur en hoe lang nog). Je ziet het '
          + 'ook op de wereldkaart bij de stad van je bondgenoot en in je markt, onder <b>Karavaan naar bondgenoot</b>.',
      },
    ],
  },
  {
    id: 6,
    at: '2026-11-28T17:00:00+01:00',
    tag: 'Snelheid',
    icon: 'motionoff',
    title: 'Rustige stad: één knop voor een soepeler spel',
    intro: 'Loopt het spel wat stroef op je gsm of oudere computer? Met de nieuwe knop <b>rustige stad</b> zet je alle beweging in je '
      + 'stad stil die niets met het spel zelf te maken heeft. Er hoeft dan veel minder getekend te worden.',
    body: [
      {
        h: 'Waar vind je het?', icon: 'motion',
        p: 'In je stad, rechts in de rij knoppen onder dag en nacht: de knop met het <b>lopende mannetje</b>. Tik erop en het mannetje '
          + 'wordt doorstreept. Nog eens tikken zet alles weer aan. Je toestel onthoudt je keuze, ook na het herladen.',
      },
      {
        h: 'Wat staat er dan stil?', icon: 'pause',
        ul: [
          'Geen dorpelingen die heen en weer lopen, en geen soldaten bij je kazerne.',
          'Geen schapen die rondlopen, geen vlinders, vuurvliegjes, eendjes of vogels.',
          'Geen rook uit de schoorstenen; de wieken van de molentjes en alle vlaggen staan stil.',
          'Het water, de bomen en de vissersbootjes (aan de steiger) bewegen niet meer.',
        ],
      },
      {
        h: 'Wat blijft er gewoon?', icon: 'star',
        ul: [
          'Vondsten rond je stad en de dorpeling die ze gaat halen.',
          'Groepen in je gebied, gevechten, het barbarenkamp en overvallen.',
          'Kies je je leger (kaart ingedrukt houden), dan zie je je soldaten wel, zodat je weet wie je stuurt.',
          'Groepen stel je ook samen in het stadsoverzicht, bij <b>Op pad in je gebied</b>.',
        ],
      },
    ],
  },
  {
    id: 5,
    at: '2026-11-28T15:00:00+01:00',
    tag: 'Leger',
    icon: 'people',
    title: 'Dorpelingen ontslaan: plaats maken voor je leger',
    intro: 'Zit je bevolking vol met dorpelingen en wil je meer soldaten? Je kan nu ook dorpelingen ontslaan. Hun plaats komt '
      + 'meteen vrij voor je leger en je krijgt een kwart van hun kosten terug.',
    body: [
      {
        h: 'Waar vind je het?', icon: 'minus',
        p: [
          'In je stad, bij <b>Dorpelingen</b>: de knop <b>Dorpelingen ontslaan</b>. Het venster <b>Ontslaan</b> (ook via '
          + '<b>Leger thuis</b> en het kaartje <b>Ontslaan</b> in <b>Mijn leger</b>) toont nu soldaten én dorpelingen.',
          'Wil je in de kazerne, de schietbaan of de stal iets trainen en is er geen plaats meer? Dan staat er een knop '
          + '<b>Troepen of dorpelingen ontslaan om plaats te maken</b>, en het venster rekent uit of er genoeg plaats vrijkomt.',
        ],
      },
      {
        h: 'Hoe werkt het?', icon: 'people',
        ul: [
          'Je kiest per taak wie er weg mag: dorpelingen zonder werk, of wie op voedsel, hout, steen, goud of de bootjes werkt.',
          'Het venster toont meteen hoeveel minder grondstoffen je dorp per uur opbrengt.',
          'Je krijgt <b>25%</b> van hun kosten terug.',
          'Je houdt altijd minstens <b>5 dorpelingen</b> over, zodat je stad nooit stilvalt.',
          'Enkel wie thuis is: niet wie in je gebied rondloopt of een vondst oogst. Wordt je stad net aangevallen, dan kan het pas na de slag.',
        ],
      },
    ],
  },
  {
    id: 4,
    at: '2026-11-28T12:00:00+01:00',
    tag: 'Bouwen',
    icon: 'move',
    title: 'Grotere gebouwen: kazerne, markt, stal… en een reusachtig monument',
    intro: 'Een kazerne was even klein als een huisje. Dat klopte niet. Acht gebouwen nemen nu <b>2x2 tegels</b> in en het monument '
      + 'zelfs <b>4x4</b>. Ze zijn ook helemaal opnieuw ontworpen, met een eigen erf vol leven.',
    body: [
      {
        h: 'Welke gebouwen?', icon: 'castle',
        ul: [
          '<b>2x2</b>: kazerne, schietbaan, stal, markt, belegwerkplaats, academie, gildehuis en bouwloods.',
          '<b>4x4</b>: het monument, een echt wereldwonder midden in je stad.',
          'Alle andere gebouwen (huizen, boerderijen, smidse, torens…) blijven even groot.',
        ],
      },
      {
        h: 'Nieuw uitzicht', icon: 'crown',
        p: [
          'Elk vergroot gebouw staat nu op een eigen erf. Bij de kazerne oefenen soldaten op strobaarden, op de schietbaan schieten '
          + 'boogschutters op doelen, in de stal staan paarden aan de drinkbak, op de markt kraampjes met luifels en kopers. Bij de '
          + 'belegwerkplaats staat een stormram op het erf, de academie heeft een plein met een fontein en beelden, het gildehuis '
          + 'een binnenplaats vol kisten, tonnen en een hijskraan, en bij de bouwloods staat een stuk muur in de steigers.',
          'Zoals altijd ziet elk niveau er beter uit en heeft elk volk zijn eigen bouwstijl. Het monument groeit van een getrapt '
          + 'plein tot een groot wonder met zuilen, beelden en goud.',
        ],
      },
      {
        h: 'Had je al zo\'n gebouw?', icon: 'move',
        p: [
          'Past het nog op zijn plek, dan verandert er niets: het is gewoon groter geworden. Past het er niet meer, bijvoorbeeld '
          + 'omdat er een huis naast staat, dan krijg je een melding en staat er bovenaan je stad een gouden knop '
          + '<b>Opnieuw plaatsen</b>. Ook in het overzicht van je stad (Details) staat de lijst.',
          'Tik op de knop: het gebouw verschijnt doorschijnend op de dichtste vrije plek. Kies een andere plek of tik op '
          + '<b>Zet hier</b>. Dat is <b>gratis en meteen klaar</b>, zonder bouwtijd. Heb je er meer, dan komt meteen het volgende.',
          'Tot je het neerzet, blijft het gewoon werken: je kazerne traint verder en de bonus van je gildehuis blijft. Enkel '
          + 'verbeteren kan pas als het weer op de kaart staat.',
        ],
      },
    ],
  },
  {
    id: 3,
    at: '2026-11-27T15:00:00+01:00',
    tag: 'Grafisch',
    icon: 'swords',
    title: 'Nieuwe oorlogsolifant en stormram',
    intro: 'De oorlogsolifant van de Perzen en de stormram zagen er nog uit als oude tekeningen tussen de andere troepen. '
      + 'Ze zijn helemaal opnieuw gemaakt in dezelfde 3D-stijl als de rest van je leger.',
    body: [
      {
        h: 'De oorlogsolifant', icon: 'crown',
        p: [
          'Een echte reus: gerimpelde huid, slagtanden met gouden punten en een kleed in de kleur van je clan, met gouden franje '
          + 'en een kopkleed. Op zijn rug staat een houten torentje met een <b>boogschutter</b>, en op zijn nek zit de berijder.',
          'Hij stapt poot per poot en zwaait met zijn slurf. In een gevecht stoot hij met zijn slagtanden en steekt hij kop en slurf '
          + 'in de lucht, terwijl de schutter in het torentje zijn boog spant.',
        ],
      },
      {
        h: 'De stormram', icon: 'shield',
        p: [
          'Een overdekte ram op vier spaakwielen, met een dak van huiden, schilden en een vaandel in de kleur van je clan. '
          + 'Vooraan steekt een zware stam met een ijzeren <b>ramskop</b>.',
          'Als hij rijdt, draaien de wielen. Bij een aanval zwaait de stam aan zijn kettingen naar achter en beukt hij tegen '
          + 'de poort. Je ziet hem zo in je stad, in de veldslag en in de oefenslag.',
        ],
      },
    ],
  },
  {
    id: 2,
    at: '2026-11-27T12:00:00+01:00',
    tag: 'Leger',
    icon: 'shield',
    title: 'Troepen ontslaan: plaats maken voor een ram',
    intro: 'Zit je bevolking vol en wil je toch nog een ram of een ridder trainen? Je kan nu soldaten die thuis zijn ontslaan. '
      + 'Hun plaats komt meteen vrij en je krijgt een kwart van wat ze kostten terug.',
    body: [
      {
        h: 'Waar vind je het?', icon: 'minus',
        p: [
          'In je stad, bij <b>Leger thuis</b>: de knop <b>Troepen ontslaan</b>. Ook in het tabblad <b>Mijn leger</b> onderaan staat '
          + 'een kaartje <b>Ontslaan</b>.',
          'Wil je een eenheid trainen en is er geen plaats meer? Dan staat er bij die eenheid meteen een knop <b>Troepen ontslaan '
          + 'om plaats te maken</b>. Het venster rekent dan voor je uit of er genoeg plaats vrijkomt (een ram vraagt er 3).',
        ],
      },
      {
        h: 'Hoe werkt het?', icon: 'people',
        ul: [
          'Kies per soort hoeveel soldaten je ontslaat (of tik op <b>alle</b>).',
          'Hun plaats in je bevolking komt meteen vrij.',
          'Je krijgt <b>25%</b> van hun kosten terug, zoals bij het afbreken van een gebouw.',
          'Enkel soldaten die thuis zijn: niet wie in je gebied rondloopt, onderweg is of bij een bondgenoot staat.',
          'Wordt je stad net aangevallen, dan kan het pas na de slag.',
        ],
      },
    ],
  },
  {
    id: 1,
    at: '2026-11-27T10:00:00+01:00',
    tag: 'Clans',
    icon: 'team',
    title: 'Clans: verlaten, toetreden, onderhandelen… en verraden',
    intro: 'Tot nu toe zat je het hele seizoen vast aan de bondgenoot die het spel je gaf. Vanaf nu kies je zelf met wie je optrekt: '
      + 'je kan je clan verlaten, bij een andere clan aankloppen, spelers uitnodigen en iedereen een privébericht sturen. '
      + 'En wie zijn bondgenoot in de rug wil steken, kan dat nu ook.',
    body: [
      {
        h: 'Je clan verlaten', icon: 'door',
        p: [
          'Open het <b>Team</b>-venster en kies onderaan <b>Clan verlaten</b>. Je sticht dan je eigen clan, met een eigen kleur op de '
          + 'kaart. Een naam kiezen mag, leeg laten ook.',
          'Troepen die je bij je bondgenoten gestationeerd had, keren naar huis, en hun troepen bij jou ook. Versterking die nog '
          + 'onderweg was, draait om.',
        ],
      },
      {
        h: 'Bij een andere clan komen', icon: 'flag',
        p: [
          'In het Team-venster staat de lijst <b>Clans in de vallei</b>. Tik op <b>Vraag toetreding</b>, of tik een stad aan op de '
          + 'wereldkaart en kies <b>Vraag om bij … te komen</b>. Een lid van die clan moet je verzoek aanvaarden.',
          'Omgekeerd haal je met <b>Uitnodigen</b> een speler naar jouw clan. Uitnodigingen en verzoeken staan bovenaan het '
          + 'Team-venster, met een rood getal op de Team-knop.',
          'Aanvaard je een uitnodiging, dan wissel je meteen: je hoeft je oude clan niet eerst te verlaten. Liepen er aanvallen '
          + 'tussen jou en je nieuwe clan, dan keren die om: jullie zijn nu bondgenoten.',
        ],
      },
      {
        h: 'Privéberichten: onderhandelen', icon: 'chat',
        p: [
          'De chat heeft een nieuw tabblad <b>Privé</b>. Daar zie je je gesprekken en begin je een gesprek met eender welke speler, '
          + 'ook uit een andere clan. Bij elke stad op de kaart en bij je clanleden staat ook een knop <b>Bericht</b>.',
          'Alleen jullie twee lezen het gesprek. Ideaal om een verbond te smeden, een wapenstilstand af te spreken of over '
          + 'grondstoffen te onderhandelen.',
        ],
      },
      {
        h: 'Verraad', icon: 'swords',
        p: [
          'Je kan een bondgenoot nu ook aanvallen terwijl hij nog in je clan zit. Tik zijn stad aan op de wereldkaart en open '
          + '<b>Verraad…</b>.',
          'Ongemerkt gaat dat niet: je slachtoffer en de hele clan zien je leger in het rood aankomen ("Verraad door …"), krijgen een '
          + 'melding op hun gsm, en na de slag staat het in de clanchat. Je troepen die in zijn stad gestationeerd staan, vechten niet '
          + 'mee. De clan kan een verrader daarna <b>3 dagen lang uit de clan zetten</b>.',
        ],
      },
      {
        h: 'De regels op een rij', icon: 'scales',
        ul: [
          'Een clan heeft hooguit <b>4 leden</b>.',
          'Na een wissel van clan wacht je <b>6 uur</b> voor je opnieuw wisselt (wie buitengezet wordt, hoeft niet te wachten).',
          'Uitnodigingen en verzoeken vervallen na <b>3 dagen</b>.',
          'Computerclans nemen geen spelers op.',
          'Nieuwe spelers worden nog altijd automatisch aan een bondgenoot gekoppeld.',
        ],
      },
    ],
  },
];

export const latestUpdate = () => UPDATES[0] || null;

// Hoeveel artikels zijn nieuw voor deze speler? Gelezen = id ≤ seen; artikels van voor de speler begon, tellen niet.
export function unreadUpdates(seen, joinedAt = 0) {
  return UPDATES.filter((u) => u.id > (seen || 0) && Date.parse(u.at) >= (joinedAt || 0));
}

const dateText = (at) => new Date(at).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const paras = (p) => (Array.isArray(p) ? p : p ? [p] : []).map((t) => `<p>${t}</p>`).join('');

// een filmpje (uitleg in beeld): speelt af in het artikel, met een stilstaand beeld tot je op afspelen tikt
const videoHtml = (b) => `<figure class="upd-video"><video controls playsinline preload="none"${b.poster ? ` poster="${b.poster}"` : ''}>
  <source src="${b.video}" type="video/mp4"></video>${b.caption ? `<figcaption>${b.caption}</figcaption>` : ''}</figure>`;

function articleHtml(u, isNew, open) {
  const body = u.body.map((b) => (b.film ? filmHtml(b.film) : b.video ? videoHtml(b)
    : `<section>${b.h ? `<h4>${b.icon ? icon(b.icon) : ''}${b.h}</h4>` : ''}${paras(b.p)}${b.ul ? `<ul>${b.ul.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}</section>`)).join('');
  return `<article class="upd${isNew ? ' new' : ''}" id="update-${u.id}">
    <details ${open ? 'open' : ''}><summary>
      <div class="upd-meta"><span class="upd-tag">${icon(u.icon || 'news')}${u.tag || 'Update'}</span><time datetime="${u.at}">${dateText(u.at)}</time>${isNew ? '<b class="upd-new">nieuw</b>' : ''}</div>
      <h3>${u.title}</h3><p class="upd-intro">${u.intro}</p><span class="upd-more">Lees meer</span></summary>
      <div class="upd-body">${body}</div></details></article>`;
}

// de lijst: het nieuwste artikel (en elk ongelezen) staat open, oudere zijn ingeklapt
export function updatesHtml({ seen = Infinity, joinedAt = 0, heading = true } = {}) {
  const fresh = new Set(unreadUpdates(seen, joinedAt).map((u) => u.id));
  return `${heading ? `<h2>${icon('news')} Nieuws uit de vallei</h2>` : ''}
    <p class="desc">Bij elke grote update lees je hier wat er veranderd is in het spel. Het nieuwste staat bovenaan.</p>
    <div class="updates">${UPDATES.length ? UPDATES.map((u, i) => articleHtml(u, fresh.has(u.id), i === 0 || fresh.has(u.id))).join('') : '<p class="empty">Nog geen nieuws.</p>'}</div>`;
}
