// Nieuws: per volwaardige update een artikel voor de spelers (in het spel via de knop Nieuws, en los op /updates.html).
//
// Elke wereld begint met een schone lei (gevraagd 25/12): spelers zien enkel de vaste artikels (pin) en wat er na de start van hun
// wereld bij kwam (visibleUpdates). De artikels 1 tot 99 van vorig seizoen staan enkel nog in git.
//
// Een nieuw artikel? Zet het BOVENAAN in UPDATES, met een id die 1 hoger is dan de vorige (na 96 verder met 100: 97-99 zijn gebruikt). Schrijf voor spelers, niet voor
// programmeurs: wat is er nieuw, waar vind je het en wat betekent het voor jou. Geen code, geen bestandsnamen.
//   id     oplopend nummer (de browser onthoudt het hoogste gelezen nummer)
//   at     datum en uur van publicatie ('2026-11-27T10:00:00+01:00'); wie later begon, krijgt oudere artikels niet als 'nieuw'
//   pin    vast artikel: altijd te zien, en in elke nieuwe wereld voor iedereen 'nieuw' tot hij het nieuws opent
//   tag    kort label (bv. 'Clans', 'Gevechten', 'Grafisch')
//   icon   naam uit icons.js
//   title  kop, intro = korte samenvatting (1 tot 3 zinnen)
//   body   lijst van blokken: { guide: 'spy', p } = tekst met een grote knop naar de uitleg met beelden (spyguide.js, los op /verkennen), { film } = een filmpje uit films.js (only: true = zonder taalkeuze), { h, icon, p } = tussenkop met tekst (p mag een lijst van alinea's zijn), { ul: [...] } = opsomming
// In teksten mag <b>…</b> en <i>…</i>; de rest van de opmaak doet updatesHtml.
import { icon } from './icons.js';
import { filmHtml, FILMS } from './films.js';

export const UPDATES = [
  {
    id: 115,
    at: '2027-01-02T19:20:00+01:00',
    tag: 'Balans',
    icon: 'eye',
    title: 'Verkenners zijn duurder en trager te trainen',
    intro: 'Het was te makkelijk om snel een grote groep verkenners te sturen en zo altijd te slagen. Een verkenner vraagt nu meer voedsel, ook goud, en meer tijd.',
    body: [
      { h: 'Wat verandert er?', icon: 'eye', ul: [
        'Een verkenner kost <b>120 voedsel en 80 goud</b>. Dat was 70 voedsel.',
        'Hij traint <b>10 minuten</b> in een stal van niveau 1. Dat was 3 minuten. Een hogere stal traint nog altijd sneller.',
        '<b>Spionnenvangers blijven goedkoop</b>: 70 voedsel en 3 minuten in een kazerne van niveau 1.',
      ] },
      { h: 'Wat betekent dat voor jou?', icon: 'shield', ul: [
        'Met enkele spionnenvangers thuis ben je nu veel moeilijker te bespioneren.',
        'Je verkenners die er al zijn, hou je. Wat al in je wachtrij stond, gaat door aan de oude prijs en de oude snelheid.',
        'Een roverskamp of de heuvelstad verkennen lukt nog altijd met één verkenner.',
      ] },
      { guide: 'spy', p: 'Hoe verkennen werkt, met dobbelstenen om je kans zelf te proberen:' },
    ],
  },
  {
    id: 114,
    at: '2027-01-02T15:45:00+01:00',
    tag: 'Verkennen',
    icon: 'eye',
    title: 'Verkennen met dobbelstenen: train nu je spionnenvangers',
    intro: 'Een verkenning zie je niet meer aankomen, en ze levert een foto van de stad op. Enkel spionnenvangers houden verkenners tegen, en die heeft nog niemand. Train er dus meteen enkele.',
    body: [
      { guide: 'spy', p: 'Alles op een rij, met de figuren van de acht volkeren en dobbelstenen om het zelf te proberen:' },
      { h: 'Doe dit eerst', icon: 'shield', ul: [
        'Train <b>spionnenvangers</b> in je <b>kazerne</b>. Dat kan vanaf het Tijdperk van het Brons, voor 70 voedsel per stuk. Bij elk volk heten ze anders: Medjay, Shinobi, Gestr…',
        'Je <b>verkenners thuis bewaken je stad niet meer</b>. Zonder spionnenvangers lukt elke verkenning, en je merkt er niets van.',
      ] },
      { h: 'Zo werkt verkennen', icon: 'eye', ul: [
        'Je stuurt enkel verkenners, zoveel je wil. Met een aanval of als versterking gaan ze niet meer mee.',
        'De verdediger krijgt <b>geen melding</b>, ziet niets op de kaart en kan je verkenners niet tegemoet gaan.',
        'Bij aankomst gooien één verkenner en één vanger elk een dobbelsteen. De hoogste wint, <b>bij gelijk wint de vanger</b>. Dat gaat door tot een kant op is.',
        'Lukt het, dan krijg je een rapport van het leger en een <b>foto van de stad</b>, om in te zoomen en te delen met je clan. Lukt het niet, dan keert niemand terug.',
      ] },
      { h: 'Ben je zelf bespioneerd?', icon: 'bell', ul: [
        'Vangen je spionnenvangers de verkenners, dan lees je wie ze stuurde.',
        'Glippen ze erdoor, dan vind je enkel je dode vangers. Wie het was, weet je niet. Train dan nieuwe, want je hebt er geen meer.',
      ] },
      { h: 'Nog dit', icon: 'scroll', ul: [
        'Verkenners en spionnenvangers vechten nooit mee in een slag en sneuvelen er ook niet.',
        'Roverskampen en de heuvelstad verkennen lukt altijd, met één verkenner.',
      ] },
    ],
  },
  {
    id: 113,
    at: '2027-01-02T14:45:00+01:00',
    tag: 'Gevechten',
    icon: 'star',
    title: 'Elite-upgrades: één keuze, enkel voor wie zelf bestuurt',
    intro: 'Elk volk kan in het Tijdperk van de Kroon één van zijn elite-eenheden blijvend sterker maken. Je kiest er één uit vier, en ze werkt alleen als jij zelf het bevel voert.',
    body: [
      { h: 'Kies één van de vier', icon: 'star', p: [
        'Elk volk heeft twee elite-eenheden, en voor elk daarvan zijn er twee upgrades: een om aan te vallen en een om te verdedigen. Ze doen telkens iets heel anders.',
        'De Turken kiezen bijvoorbeeld tussen janitsaren die een tegel verder schieten, janitsaren waar ruiters op stuklopen, een grote bombarde die veel sneller klaarstaat, of een bombarde achter manden vol aarde.',
        'Je kiest er <b>maar één</b>, voor de rest van het seizoen. Denk dus na over hoe je graag vecht.',
      ] },
      { h: 'Enkel als je zelf bestuurt', icon: 'flag', ul: [
        'Je upgrade vecht mee in elke slag die <b>jij zelf bestuurt</b>, als aanvaller én als verdediger.',
        'In een automatische slag, of zolang de computer je troepen leidt, doet ze niets. Dat geldt ook voor je tegenstander.',
        'Een <b>gouden ster</b> bij een vaandel of een kaartje toont welke troepen hun upgrade gebruiken. In het rapport staat achteraf welke meespeelden.',
      ] },
      { h: 'Waar en hoeveel?', icon: 'book', ul: [
        'Onderaan in de <b>Academie</b>. Je hebt het Tijdperk van de Kroon, een Academie op niveau 3 en een smidse op niveau 5 nodig.',
        'Ze kost 20.000 voedsel, 15.000 hout, 10.000 steen en 25.000 goud, en het duurt een hele tijd (hoelang precies, staat in de Academie). Zolang kunnen je geleerden niets anders onderzoeken.',
        'Alle 32 upgrades staan in de <b>hulp</b> bij de volkeren. Wat een tegenstander koos, zie je als je zijn stad verkent.',
      ] },
    ],
  },
  {
    id: 112,
    at: '2027-01-02T12:00:00+01:00',
    tag: 'Clans',
    icon: 'swords',
    title: 'De Slag om de Vallei: geheime legers, en kies nu al je bevelhebber',
    intro: 'De andere clan ziet niet meer hoeveel troepen jullie naar het veld sturen. En je clan beslist vooraf wie het leger leidt, niet pas als de slag begint.',
    body: [
      { h: 'Je leger blijft geheim', icon: 'eye', ul: [
        'Tot de slag begint, zie je enkel het leger van je <b>eigen clan</b>. Of de andere clan troepen stuurt, en hoeveel, weet je niet.',
        'Ook je <b>punten</b> verraden niets meer: wie naar het veld vertrekt, blijft meetellen op de kaart en in de ranglijst.',
      ] },
      { h: 'Wie leidt jullie leger?', icon: 'flag', p: [
        'Eén speler bestuurt het leger van de hele clan. Zodra de slag aangekondigd is, vraagt het spel wie dat wordt. Elk clanlid mag kiezen, en de clanchat meldt het.',
        'Later beslissen of iemand anders kiezen? Dat kan tot de slag begint, in het kaartje <b>De Slag om de Vallei</b> op de wereldkaart. Kiezen jullie niemand, dan leidt wie de meeste troepen op het veld heeft.',
        'De bevelhebber heeft het spel best open als de slag begint. Is die er na 3 minuten nog niet, dan leidt de computer het leger.',
      ] },
    ],
  },
  {
    id: 111,
    at: '2027-01-01T14:30:00+01:00',
    tag: 'Gevechten',
    icon: 'flag',
    title: 'Meer plaats voor je leger, en een sneller spel',
    intro: 'Bij een slag heb je nu veel meer ruimte om je troepen klaar te zetten. Daarnaast laadt het spel sneller, en kan je zelf je wachtwoord wijzigen.',
    body: [
      { h: 'Het slagveld', icon: 'swords', ul: [
        'Het <b>gele vak</b> waar je troepen klaarzet, is bij een roverskamp vier keer zo groot. Bij een aanval op een stad is het ruim anderhalve keer zo groot.',
        'Je regimenten staan <b>uit elkaar</b>, ook met een groot leger. Zo tik je makkelijker het juiste aan.',
        'De vaandels bedekken elkaar minder, en op een gsm staat de knop om te sluiten nu altijd in beeld.',
      ] },
      { h: 'Sneller laden', icon: 'hourglass', p: [
        'Gebouwen, muren en bomen komen nu kant-en-klaar binnen. Vooral op een nieuw toestel of een gsm staat je stad er veel vlugger, en je gsm moet minder rekenen.',
      ] },
      { h: 'Je account', icon: 'lock', ul: [
        'De knop <b>Uit</b> in het menu heet nu <b>Account</b>. Daar wijzig je je wachtwoord, en kan je al je andere toestellen afmelden.',
        'Wachtwoord vergeten? Vraag een nieuw aan de beheerder van het spel.',
        'Na <b>8 foute pogingen</b> om aan te melden moet je een kwartier wachten. Zo kan niemand je wachtwoord raden.',
        'De vraag <b>Speel je nog?</b> komt pas na een uur, niet meer na een half uur.',
      ] },
      { h: 'Twee regels die nu overal gelden', icon: 'book', ul: [
        'Rammen en ander belegeringstuig kunnen je <b>monument</b> ook beschadigen in een slag die je zelf bestuurt. Vroeger kon dat enkel in een automatische slag.',
        'Met het onderzoek <b>Hoefijzers</b> zijn je ruiters ook op de <b>terugweg</b> sneller.',
      ] },
    ],
  },
  {
    id: 110,
    at: '2026-12-31T15:46:00+01:00',
    tag: 'Grafisch',
    icon: 'home',
    title: 'Gebouwen op mensenmaat',
    intro: 'Mensen, paarden en kamelen staken met hun hoofd boven sommige gebouwen uit. Dat is voorbij: bij elk volk klopt de verhouding nu.',
    body: [
      { h: 'Wat zie je?', icon: 'eye', ul: [
        'De <b>benedenverdieping</b> van bijna elk gebouw is hoger. Iedereen past door de deur en kan rechtop onder een afdak of kraam staan.',
        'Mensen, paarden en kamelen zijn <b>iets kleiner</b>. Je stad oogt daardoor groter, ook tijdens een slag.',
        'Kamelen en paarden staan nu echt <b>binnen de muren</b> van hun gildehuis of stal.',
      ] },
      { h: 'Goed om te weten', icon: 'star', ul: [
        'Alle acht volkeren kregen dezelfde beurt, op elk niveau van elk gebouw.',
        'Je gebouwen staan nog op dezelfde plek en nemen <b>evenveel plaats</b> in. Aan de spelregels verandert niets.',
        'De eerste keer dat je het spel opent, tekent je toestel de gebouwen opnieuw. Dat kan even duren.',
      ] },
    ],
  },
  {
    id: 109,
    at: '2026-12-30T14:35:00+01:00',
    tag: 'Gevechten',
    icon: 'target',
    title: 'Schiet, stap weg en schiet opnieuw',
    intro: 'Vechten tegen wilde dieren en barbaren in je eigen gebied vraagt nu wat handigheid. Stuur je je schutters goed, dan raakt de vijand hen amper.',
    body: [
      { h: 'Hoe werkt het?', icon: 'target', ul: [
        'Kies je boogschutters en <b>tik op het dier</b> of op het barbarenkamp. Ze schieten zodra ze dichtbij genoeg zijn. De stippellijn toont hoe ver dat is.',
        'Na een schot moeten ze herladen. De <b>ring onder hun voeten</b> loopt dan vol.',
        '<b>Tik intussen op de grond</b>: ze stappen weg, met de vijand achter zich aan.',
        'Is de ring vol? Tik weer op de vijand, en begin opnieuw. Haalt een klap je net niet, dan zie je <b>Mis!</b>',
      ] },
      { h: 'En met zwaarden of speren?', icon: 'swords', p: [
        'Ook zij kunnen wegstappen, maar ze moeten vlak bij de vijand komen om te slaan. Dan krijgen ze zelf ook een klap. Is er iemand zwaar gewond, tik dan op die ene soldaat en daarna op de grond: enkel hij stapt weg.',
      ] },
      { h: 'De vijand houdt zijn wonden', icon: 'heart', ul: [
        'Trek je je terug, dan begint het gevecht <b>niet meer van nul</b>. Een gewond dier blijft gewond, en je ziet zijn levens boven zijn hoofd.',
        'Je hebt <b>5 minuten</b> om terug te komen. Pas als er zo lang niemand hem raakt, is de vijand weer gezond.',
        'Barbaren die sneuvelen, blijven weg, ook als je je terugtrekt.',
      ] },
      { h: 'Goed om te weten', icon: 'eye', ul: [
        'Heb je geen zin om te sturen? Val gewoon aan en kijk toe: dat gaat ongeveer zoals vroeger.',
        'Een dier of een bende barbaren jaagt op je tot je ver genoeg weg bent. Laat je hen met rust, dan keren ze na een tijdje om.',
        'Doodde je een dier ver van zijn plek? Dan ligt het daar ook om te slachten.',
      ] },
    ],
  },
  {
    id: 108,
    at: '2026-12-29T14:00:00+01:00',
    tag: 'Kerstmis',
    icon: 'gift',
    xmas: true, // enkel te zien zodra de beheerder het kerstverhaal aanzet (newsOptions)
    title: 'De Kerstman is ontvoerd!',
    intro: 'Grimbaard en zijn kerstbarbaren haalden de slee van de Kerstman uit de lucht. Enkel een clan die samenwerkt, krijgt hem weer vrij. En dat levert ieder van jullie een eigen geschenk op.',
    body: [
      { film: 'kerstman-ontvoerd', only: true },
      { h: 'Drie hoofdstukken, met je hele clan', icon: 'flag', ul: [
        '<b>Het spoor.</b> Rond elke stad liggen verloren cadeaus. Laat je dorpelingen ze ophalen, en vind er samen genoeg.',
        '<b>De rendieren.</b> In jouw gebied zit een rendier gevangen. Bevrijd het met je soldaten: zo wordt de schuilplaats zwakker.',
        '<b>De bevrijding.</b> De schuilplaats verschijnt op de wereldkaart. Eén leger volstaat niet, maar kerstbarbaren die sneuvelen, komen niet terug. De kooi heeft <b>één slot per clanlid</b>: jullie hebben iedereen nodig.',
      ] },
      { h: 'Een eigen geschenk', icon: 'gift', p: [
        'Is de Kerstman vrij, dan krijgt <b>elk clanlid een ander verzamelstuk</b>: van een kerstboom en een sneeuwpop tot een gouden rendier. Je zet het waar je wil in je stad, en niemand kan het stelen of slopen.',
      ] },
      { h: 'Goed om te weten', icon: 'star', ul: [
        'Loopt het verhaal, dan zie je bovenaan een rode balk <b>Red de Kerstman</b>. Tik erop voor het verhaal en wat jij nu kan doen.',
        'Elke clan speelt haar eigen verhaal. De andere clan kan jullie niet storen, en beide clans kunnen het halen.',
        '<b>Je hebt geen haast.</b> Het verhaal loopt twee weken, naast de clanuitdagingen. In het verhaalvenster zie je tot wanneer.',
        '<b>Je leger blijft heel.</b> In geen enkel gevecht van het kerstverhaal verlies je soldaten: wie valt, is enkel gewond. Je hebt ze dus nog allemaal voor de clanuitdagingen en de heuvelstad.',
        'Is er iemand niet online? Dan gaat elk hoofdstuk na enkele dagen vanzelf verder.',
      ] },
    ],
  },
  {
    id: 107,
    at: '2026-12-29T13:30:00+01:00',
    tag: 'Markt',
    icon: 'scales',
    title: 'Je markt onthoudt wat je ruilde',
    intro: 'Wat gaf je ook weer, en wat kreeg je ervoor? Vanaf nu kan je in je markt nakijken wat je de laatste keren met de handelaars ruilde.',
    body: [
      { h: 'Waar vind je het?', icon: 'scales', ul: [
        'Tik op je <b>markt</b>. Onder <b>Ruilen met handelaars</b> staan <b>je laatste ruilen</b>, de nieuwste bovenaan.',
        'Bij elke ruil zie je wanneer het was, wat je gaf en wat je ervoor kreeg.',
        'Was je opslag vol, dan staat er ook bij hoeveel er daardoor <b>verloren</b> ging.',
      ] },
      { h: 'Goed om te weten', icon: 'eye', ul: [
        'Je markt onthoudt de laatste <b>30 ruilen</b>. Wat je voor deze update ruilde, staat er niet bij.',
        'Andere spelers zien je ruilen niet, ook je clanleden niet. Enkel de spelleider kan ze nakijken.',
        'Terugruilen kan, maar daar verlies je altijd bij: kijk dus goed na wat je geeft voor je op <b>Ruilen</b> tikt.',
      ] },
    ],
  },
  {
    id: 106,
    at: '2026-12-29T12:30:00+01:00',
    tag: 'Titels',
    icon: 'medal',
    title: 'Verdien titels en draag er een op de kaart',
    intro: 'Vanaf nu verdien je titels met wat je doet. Kies er één, en iedereen ziet ze achter je naam op de kaart. Je houdt ze voor altijd, ook in een volgend seizoen.',
    body: [
      { h: 'Hoe werkt het?', icon: 'medal', ul: [
        'Open <b>Ranglijst</b> en kies <b>Titels en erelijst</b>, of tik op <b>Titels</b> in het overzicht van je stad.',
        'Daar zie je alle titels, hoe je ze verdient en wie ze al heeft. Bij sommige zie je ook hoe ver je al bent.',
        'Tik op <b>Dragen</b> bij een titel die je hebt. Op de kaart staat dan bijvoorbeeld <b>Karel - de Onvermoeibare</b>. Wisselen of afleggen kan altijd.',
      ] },
      { h: 'Een paar voorbeelden', icon: 'swords', ul: [
        '<b>De Ongeschondene</b>: win een aanval op een andere speler zonder één soldaat te verliezen.',
        '<b>Het Kanonnenvoer</b>: verlies een heel leger zonder één vijand te doden. Ja, ook dat onthouden we.',
        '<b>De Onruststoker</b>: breng de trouw van een andere speler onder de 100.',
        '<b>De Leenheer</b>: maak iemand je vazal. Doe je het nog eens, dan word je <b>De Overheerser</b>.',
        '<b>De Strateeg</b>: win zelf een slag die je volgens de berekening verloren had.',
      ] },
      { h: 'Op het einde van het seizoen', icon: 'trophy', p: [
        'Wie bij de afsluiting ergens eerste staat, krijgt daar een titel voor: de meeste speeltijd, de meeste buit, de meeste verliezen, de hoogste score en nog negen andere. De winnende clan mag zich <b>Kampioen</b> noemen. Alles komt in de <b>erelijst</b>.',
      ] },
      { h: 'Je account blijft', icon: 'shield', p: [
        'Je login blijft voortaan bestaan. Begint er een nieuw seizoen, dan meld je je aan met dezelfde login en hetzelfde wachtwoord, en kies je opnieuw hoe je in het spel heet en hoe je stad heet. Je titels heb je dan nog.',
        'Aan je login en je naam verandert nu niets. Wat je dit seizoen al verdiend had, krijg je er meteen bij.',
      ] },
    ],
  },
  {
    id: 105,
    at: '2026-12-28T20:05:00+01:00',
    tag: 'Clans',
    icon: 'eye',
    title: 'Ga op bezoek in het dorp van je clanleden',
    intro: 'Je kan nu door het dorp van je clanleden wandelen: hun gebouwen, muren, volk en leger, zoals het er op dat moment echt uitziet.',
    body: [
      { h: 'Hoe doe je het?', icon: 'eye', ul: [
        'Open <b>Team</b> en tik bij een clanlid op <b>Bezoeken</b>.',
        'Of tik op de <b>wereldkaart</b> op zijn stad en kies <b>Dorp bezoeken</b>.',
        'Met de pijltjes onderaan ga je naar het volgende dorp van je clan. <b>Naar mijn stad</b> brengt je terug.',
      ] },
      { h: 'Wat zie je?', icon: 'castle', ul: [
        'Het dorp zelf, in de bouwstijl van zijn volk, met de dorpelingen aan het werk en de soldaten die thuis zijn.',
        'Tik op een gebouw: je ziet het niveau, en hoe ver jij er zelf mee staat.',
        'In het paneel (op je gsm: <b>Details</b>) staan de voorraad, het leger thuis, en waar de bouwers mee bezig zijn en hoelang dat nog duurt.',
        'Heeft hij hulp nodig? Van daaruit stuur je meteen troepen, een karavaan of een bericht.',
      ] },
      { h: 'Goed om te weten', icon: 'shield', p: [
        'Je kan <b>enkel kijken</b>: in het dorp van een ander bouw, verplaats of beveel je niets.',
        'Dorpen van een andere clan kan je niet bezoeken, en zij het jouwe ook niet. Word je aangevallen terwijl je op bezoek bent, dan krijg je gewoon je melding.',
      ] },
    ],
  },
  {
    id: 104,
    at: '2026-12-28T20:00:00+01:00',
    tag: 'Gevechten',
    icon: 'shield',
    title: 'Een stad geeft zich niet zomaar gewonnen',
    intro: 'Neem je zelf het bevel, dan kan je nog altijd meer uit je leger halen dan de berekening. Maar met een veel te klein leger een stad innemen, en dan ook nog met de helft van je soldaten naar huis: dat was te mooi.',
    body: [
      { h: 'Wat was er aan de hand?', icon: 'chat', p: [
        'In een slag die je zelf bestuurt, had de aanvaller het te makkelijk. Hij won vaak van een stad die op papier een stuk sterker was, en hield dan nog ongeveer de helft van zijn soldaten over.',
        'De verdediger stond achter zijn muren, naast zijn torens, met evenveel volk, en was alles kwijt. Dat klopte niet.',
      ] },
      { h: 'Wat is nieuw?', icon: 'shield', ul: [
        '<b>Thuisvoordeel</b>: wie een stad verdedigt, vecht <b>20% sterker</b>. Zijn soldaten slaan harder, krijgen minder schade en slaan minder snel op de vlucht. Muren, torens en kokende pek komen daar nog bij.',
        '<b>Met de rug tegen de muur</b>: hoe minder soldaten een kant overheeft, hoe <b>feller</b> de rest vecht. Dat geldt voor aanvaller én verdediger. Winnen kost dus altijd troepen.',
      ] },
      { h: 'Val je aan?', icon: 'swords', p: [
        'Met een leger dat 30% te klein is, won je vroeger ongeveer 4 op de 10 keer. Nu is dat ongeveer 1 op de 8. Zijn jullie op papier even sterk, dan heb je nog altijd een kleine voorsprong.',
        'Je voordeel zit nu vooral in <b>slim spelen</b>: speerdragers op ruiters, ruiters in de flank, schutters buiten bereik van de muur tot de rammen een bres sloegen.',
      ] },
      { h: 'Word je aangevallen?', icon: 'castle', p: [
        'Zelf verdedigen loont meer dan vroeger. Zet je schutters op de muur waar de vijand staat, en jaag met een uitval op zijn rammen.',
      ] },
      { h: 'Goed om te weten', icon: 'hourglass', ul: [
        'Wie zelf bestuurt en wint, verliest gemiddeld nog altijd <b>een derde minder soldaten</b> dan in de automatische berekening.',
        'Het geldt in elke slag om een stad die iemand zelf bestuurt, ook bij de heuvelstad, een overval van de barbaren, een vriendschappelijke slag en de oefenslag.',
        'In het <b>open veld</b>, tegen <b>roverskampen</b> en in <b>automatische</b> slagen verandert er niets. Het voordeel tegen je rivaal komt er gewoon nog bij.',
        'Liever eerst proberen? Start een <b>oefenslag</b> op de wereldkaart.',
      ] },
    ],
  },
  {
    id: 103,
    at: '2026-12-28T18:45:00+01:00',
    tag: 'Clanuitdaging',
    icon: 'hammer',
    title: 'Het Koninklijke Bouwwerk vraagt 40.000 van elke grondstof',
    intro: 'De eerste clanuitdaging wordt een pak groter: geen 12.000 maar 40.000 voedsel, hout, steen en goud per clan. Je karavanen ernaartoe laden daarom dubbel zoveel.',
    body: [
      { h: 'Wat verandert er?', icon: 'hammer', ul: [
        'Om te winnen levert je clan <b>40.000 van elke grondstof</b>, samen 160.000. Dat is ongeveer 16 uur opbrengst van een hele clan.',
        'Een karavaan naar het bouwwerk laadt <b>dubbel zoveel</b> als een gewone. Kan je markt 3.000 sturen, dan neemt ze er 6.000 mee. Je andere karavanen blijven zoals ze waren.',
        'De bouwplaats staat op een andere plek in het midden van de kaart. Ze ligt nu voor beide clans <b>ongeveer even ver</b>.',
      ] },
      { h: 'Wat blijft hetzelfde?', icon: 'hourglass', ul: [
        'Het begint <b>donderdag 31 december om 18 u</b> (2 dagen later dan eerst gepland). Is er op 1 januari om 21.30 u nog niemand klaar, dan wint de clan die het meest leverde.',
        'Je hebt een markt nodig en mag één karavaan tegelijk onderweg hebben. Niemand kan ze tegenhouden.',
        'De winnaar krijgt de buff <b>Grote karavanen</b>. De verliezer krijgt de helft van zijn lading terug.',
      ] },
      { h: 'Hoe bereid je je voor?', icon: 'cart', p: [
        'Spaar vanaf nu, en spreek in de clanchat af wie wat brengt. Alle vier de grondstoffen moeten vol zijn: een berg hout te veel helpt niemand.',
        'Een hogere markt en het onderzoek <b>Grote karren</b> maken elke rit groter, en dat telt hier dubbel.',
        'Vertrekt je karavaan net voor je gaat slapen, dan rijdt ze terwijl jij droomt.',
      ] },
    ],
  },
  {
    id: 102,
    at: '2026-12-28T10:55:00+01:00',
    tag: 'Je gebied',
    icon: 'sun',
    title: 'De natuur heeft eindelijk begrepen hoe ze werkt',
    intro: 'Bessenstruiken en eikenbossen in je gebied groeien voortaan terug. Goud en steen niet: die hebben daar nog altijd geen zin in.',
    body: [
      { h: 'Wat was er aan de hand?', icon: 'chat', p: [
        'Tot vandaag plukte een dorpeling een struik kaal en die struik dacht: goed, dat was het dan, ik stop ermee. Voor altijd. Ook de eiken namen na één bezoekje met de bijl ontslag.',
        'Een boze delegatie eekhoorns kwam klagen, en ze hadden een punt. Een bes hoort terug te komen. Dat is zowat het enige wat een bes moet kunnen.',
      ] },
      { h: 'Wat is nieuw?', icon: 'hourglass', ul: [
        '<b>Bessenstruiken</b> en het <b>oude eikenbos</b> groeien terug nadat je ze <b>helemaal</b> leeghaalde, op dezelfde plek en met de volle voorraad: 600 voedsel of 800 hout.',
        'Bessen zijn er sneller weer dan eiken. Hoelang het precies duurt, is elke keer anders: een struik werkt niet met een agenda.',
        '<b>Goudaders</b> en <b>rotswanden</b> blijven op. Onze geleerden gaven een rots drie weken lang water. De rots is nu nat.',
        'Bronnen die je vroeger al leeghaalde, doen ook mee. Voor hen begint het groeien vandaag.',
      ] },
      { h: 'Waar zie je het?', icon: 'map', ul: [
        'Op de kaart van je stad: stronken met jonge eikjes, of struiken zonder bessen, die stilaan groter worden.',
        'In het stadsoverzicht, onder <b>Op pad in je gebied</b>: een groene balk en hoelang het nog duurt.',
        'Is het zover terwijl je speelt, dan krijg je een berichtje.',
      ] },
      { h: 'Wat betekent dat voor jou?', icon: 'people', p: [
        'Laat geen bodempje achter: met nog drie bessen aan de tak vindt een struik zichzelf vol, en begint er niets te groeien. Pluk dus door tot het op is.',
        'Dorpelingen verzamelen aan een bron drie keer zo snel als in de stad, maar ze vertrekken niet uit zichzelf. Hangt alles weer vol? Stuur er dan zelf opnieuw een paar heen. Ze zullen zuchten, maar ze gaan.',
        'Zie je een dorpeling met een gieter bij de goudader staan? Laat hem. Hij gelooft er nog in.',
      ] },
    ],
  },
  {
    id: 101,
    at: '2026-12-28T10:45:00+01:00',
    tag: 'Gevechten',
    icon: 'moon',
    title: 'Rovers aanvallen kan voortaan dag en nacht',
    intro: 'De avondklok geldt enkel nog tussen spelers. Waar de computer verdedigt, mag je leger altijd vertrekken.',
    body: [
      { h: 'Wat kan nu ook \'s nachts?', icon: 'tent', ul: [
        '<b>Roverskampen</b> aanvallen, op elk uur van elke dag.',
        'De <b>Wachters</b> in de heuvelstad aanvallen, of een heuvelstad innemen die leeg staat.',
        'Verkennen, troepen en grondstoffen sturen, een vijandelijk leger tegemoet gaan en je leger terugroepen: dat kon al, en dat blijft zo.',
      ] },
      { h: 'Wat kan nog altijd niet?', icon: 'moon', p: [
        'Van zondag- tot en met donderdagavond vallen spelers elkaar niet aan tussen <b>21.30 u en 6.00 u</b>. Dat geldt voor steden, en ook voor de heuvelstad zolang er een speler koning is.',
        'Op vrijdag- en zaterdagavond is er geen avondklok. Een leger dat voor 21.30 u vertrok, komt gewoon aan.',
      ] },
      { h: 'Wat betekent dat voor jou?', icon: 'swords', p: [
        'Je kan \'s avonds laat nog een leger naar een roverskamp sturen en \'s ochtends de buit in je stad vinden. Zorg wel dat je leger op tijd terug is: vanaf 6 uur mogen spelers weer aanvallen.',
        'Verover je tijdens de avondklok de heuvelstad op de Wachters, dan kan de andere clan pas om 6 uur een nieuwe aanval op je sturen. Hou de heuvelstad dus ook \'s avonds laat in het oog.',
      ] },
    ],
  },
  {
    id: 100,
    at: '2026-12-27T12:10:00+01:00',
    tag: 'Gebouwen',
    icon: 'hammer',
    title: 'De belegwerkplaats kan al in het Brons',
    intro: 'Je hoeft niet meer te wachten op het Tijdperk van het IJzer om stormrammen te maken.',
    body: [
      { h: 'Wat is nieuw?', icon: 'hammer', ul: [
        'De <b>belegwerkplaats</b> bouw je nu vanaf het <b>Tijdperk van het Brons</b>. Je vindt ze onderaan je stad bij <b>Bouwen</b>.',
        'Ook de <b>stormram</b> maak je al in het Brons. De prijs en de bouwtijd blijven dezelfde.',
        'Niveau 2 kan ook al in het Brons, niveau 3 vraagt het IJzer.',
        'De <b>katapult</b> blijft voor later: die vraagt het IJzer en een onderzoek in de Academie.',
      ] },
      { h: 'Wat betekent dat voor jou?', icon: 'shield', p: [
        'Een muur houdt een aanvaller in het Brons nog altijd tegen, maar niet meer zo lang als hij rammen meebrengt. Hou dus genoeg soldaten thuis, en doe een uitval op de rammen als je zelf bestuurt.',
        'Val je zelf aan? Rammen slaan enkel op muren, poorten en torens. Stuur altijd een leger mee. Een ram neemt 3 plaatsen in je bevolking in.',
      ] },
    ],
  },
  {
    id: 96,
    pin: true,
    at: '2026-12-25T00:30:00+01:00',
    tag: 'Uitleg',
    icon: 'play',
    title: 'Het filmpje: wat is het doel, en wat is nieuw in seizoen 2?',
    intro: 'Zet je geluid aan: in vier minuten weet je hoe je de vallei wint en wat er dit seizoen veranderde.',
    body: [
      { film: 'seizoen-2-overzicht', only: true },
      { h: 'Wat zie je?', icon: 'castle', ul: [
        '<b>Het doel</b>, stap voor stap: het eerste monument, 24 uur later de heuvelstad, die je samen 24 uur vasthoudt (opgeteld), en dan de relikwie, die 24 uur onafgebroken bij je blijft. Zo verdien je een punt dat niemand nog afpakt.',
        '<b>Nieuw in seizoen 2</b>: twee vaste clans, wegen en paden, zelf besturen of automatisch, priesters, de edelman, de zes buffs met hun drie uitdagingen, en de avondklok.',
        'Op het einde staat alles nog eens op één blad. Zet het filmpje daar gerust even op pauze.',
      ] },
      { h: 'Waar vind je het terug?', icon: 'book', p: 'Hier in het <b>Nieuws</b> en bovenaan in de <b>Hulp</b>. Onder het filmpje staat een knop per onderwerp, en alles is ondertiteld. Hoe de rest van het spel werkt (grondstoffen, gebouwen, leger), lees je in de Hulp zelf.' },
    ],
  },
];

// Wat een speler te zien krijgt: de vaste artikels, en wat er sinds de start van zijn wereld (since) bij kwam.
// Een artikel met xmas: true wacht tot het kerstverhaal in deze wereld aanstaat (newsOptions, uit de gegevens van de server).
// Oude code (nog in de cache van een gsm) zegt niets: dan niet tonen.
let xmasOn = false;
export const newsOptions = ({ xmas }) => { xmasOn = !!xmas; };
export const visibleUpdates = (since = 0) => UPDATES.filter((u) => (u.pin || Date.parse(u.at) >= since) && (xmasOn || !u.xmas));
export const latestUpdate = (since = 0) => visibleUpdates(since)[0] || null;

// Hoeveel artikels zijn nieuw voor deze speler? Gelezen = id ≤ seen; artikels van voor de speler begon, tellen niet (behalve vaste).
export function unreadUpdates(seen, joinedAt = 0) {
  return visibleUpdates(joinedAt || 0).filter((u) => u.id > (seen || 0));
}

const dateText = (at) => new Date(at).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const paras = (p) => (Array.isArray(p) ? p : p ? [p] : []).map((t) => `<p>${t}</p>`).join('');

// een filmpje (uitleg in beeld): speelt af in het artikel, met een stilstaand beeld tot je op afspelen tikt
const videoHtml = (b) => `<figure class="upd-video"><video controls playsinline preload="none"${b.poster ? ` poster="${b.poster}"` : ''}>
  <source src="${b.video}" type="video/mp4"></video>${b.caption ? `<figcaption>${b.caption}</figcaption>` : ''}</figure>`;

// Dit bestand laadt later dan de rest van het spel: draait een browser nog oude code uit zijn cache, dan kent zijn films.js een nieuw
// filmpje nog niet. Eén blok mag nooit het hele nieuws tegenhouden.
const filmBlock = (b) => (FILMS[b.film] ? filmHtml(b.film, { only: b.only })
  : '<p class="upd-wait">Dit filmpje zie je zodra je <a href="/">het spel opnieuw laadt</a>.</p>');

// de uitleg met beelden: in het spel opent ze in een venster (main.js, actie guide), op /updates is het een gewone link
const guideBlock = (b) => `<section>${paras(b.p)}<a class="upd-guide" href="/verkennen" data-action="guide" data-id="${b.guide}"><img src="/media/spy/groep.webp" width="1200" height="400" alt="De acht spionnenvangers, een voor elk volk"><span>${icon('eye')} Bekijk de uitleg met beelden</span></a></section>`;

function articleHtml(u, isNew, open) {
  const body = u.body.map((b) => (b.guide ? guideBlock(b) : b.film ? filmBlock(b) : b.video ? videoHtml(b)
    : `<section>${b.h ? `<h4>${b.icon ? icon(b.icon) : ''}${b.h}</h4>` : ''}${paras(b.p)}${b.ul ? `<ul>${b.ul.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}</section>`)).join('');
  return `<article class="upd${isNew ? ' new' : ''}" id="update-${u.id}">
    <details ${open ? 'open' : ''}><summary>
      <div class="upd-meta"><span class="upd-tag">${icon(u.icon || 'news')}${u.tag || 'Update'}</span><time datetime="${u.at}">${dateText(u.at)}</time>${isNew ? '<b class="upd-new">nieuw</b>' : ''}</div>
      <h3>${u.title}</h3><p class="upd-intro">${u.intro}</p><span class="upd-more">Lees meer</span></summary>
      <div class="upd-body">${body}</div></details></article>`;
}

// de lijst: het nieuwste artikel (en elk ongelezen) staat open, oudere zijn ingeklapt
export function updatesHtml({ seen = Infinity, joinedAt = 0, since = 0, heading = true } = {}) {
  const list = visibleUpdates(since); const fresh = new Set(unreadUpdates(seen, joinedAt).map((u) => u.id));
  return `${heading ? `<h2>${icon('news')} Nieuws uit de vallei</h2>` : ''}
    <p class="desc">Bij elke grote update lees je hier wat er veranderd is in het spel. Het nieuwste staat bovenaan.</p>
    <div class="updates">${list.length ? list.map((u, i) => articleHtml(u, fresh.has(u.id), i === 0 || fresh.has(u.id))).join('') : '<p class="empty">Nog geen nieuws.</p>'}</div>`;
}
