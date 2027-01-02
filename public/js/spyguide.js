// Uitleg met beelden over verkennen en de spionnenvangers (docs/verkennen.md). Eén keer vanzelf te zien als je inlogt (offerGuide in main.js),
// en daarna via het nieuwsartikel, de hulp en het verzendvenster; los op /verkennen. De inhoud is overal dezelfde: spyGuideHtml + initSpyGuide.
import { icon } from './icons.js';
import { CATCHERS, CIVS, CIV_IDS, UNITS, AGES } from '../shared/rules.js';
import { spyDuel, spyOdds } from '../shared/battle.js';

const LOOKS = {
  medjay: 'Struisvogelveren, luipaardvel over de borst, speer.', kryptes: 'Donkere kapmantel, korte dolk.',
  shinobi: 'Donkerblauw pak, doek voor het gezicht, sikkel aan een ketting, papieren lampion.', bairu: 'Werpnet met loden gewichtjes, krullende baard.',
  kingseye: 'Paars kleed, doek voor de mond, staf met een gouden oog.', jinyiwei: 'Geel gewaad, zwarte hoed met vleugels, kromme sabel, rode lampion.',
  bostanci: 'Hoge rode vilten muts, lang kleed, knots met ijzeren banden.', gestr: 'Wolvenvel over het hoofd, jachthoorn, bijl.',
};
const WIDE = 252; // het breedste figuur: de andere in dezelfde verhouding
const SIZE = { medjay: [222, 556], kryptes: [239, 457], shinobi: [231, 461], bairu: [249, 443], kingseye: [252, 556], jinyiwei: [244, 466], bostanci: [244, 526], gestr: [246, 475] };
const fig = (c) => { const C = CATCHERS[c]; const [w, h] = SIZE[C.look]; return `<img src="/media/spy/${C.look}.webp" width="${w}" height="${h}" style="width:${((w / WIDE) * 100).toFixed(1)}%" alt="${C.name}, de spionnenvanger van ${CIVS[c].short}">`; };
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const die = (n, mine, won) => `<svg viewBox="0 0 40 40" role="img" aria-label="${n}"><rect x="2" y="2" width="36" height="36" rx="8" fill="${mine ? '#2f6fb5' : '#fdf6e3'}" opacity="${won ? 1 : 0.5}"/>${PIPS[n].map((p) => `<circle cx="${11 + (p % 3) * 9}" cy="${11 + Math.floor(p / 3) * 9}" r="3.3" fill="${mine ? '#fff' : '#2a1c0c'}"/>`).join('')}</svg>`;

// civ = je eigen volk (dan staat jouw vanger vooraan in de tekst), close = met een knop om het venster te sluiten
export function spyGuideHtml({ civ = null, close = false } = {}) {
  const C = UNITS.catcher; const V = UNITS.scout.cost; const mine = CATCHERS[civ]; const age = AGES[C.age].name;
  return `<div class="guide">
    <header><h1>Verkennen met dobbelstenen</h1>
      <p>Een verkenning is voortaan onzichtbaar. Of ze lukt, hangt af van de spionnenvangers die de verdediger thuis heeft: verkenner tegen vanger, één tegen één, hoogste worp wint. Elk volk heeft zijn eigen vanger, te herkennen aan de lantaarn.</p>
      <div class="g-line">${CIV_IDS.map((c) => `<figure class="${c === civ ? 'mine' : ''}"><div>${fig(c)}</div><figcaption><b>${CATCHERS[c].name}</b>${CIVS[c].short}</figcaption></figure>`).join('')}</div></header>
    <section><h2>Wat je nu best doet</h2>
      <p><b>Train spionnenvangers.</b> ${mine ? `Bij jouw volk heten ze <b>${mine.many}</b>. ` : ''}Je vindt ze in de <b>kazerne</b> (vanaf niveau 1 en het ${age}): ${C.cost.food} voedsel en 1 plaats in je bevolking per stuk. Zonder vangers lukt elke verkenning van je stad, en je merkt er niets van.</p></section>
    <section class="g-wood"><h2>Wat er gebeurt als je verkent</h2>
      <ol class="g-steps">
        <li><h3>Je kiest hoeveel</h3><p>Knop Verkennen, enkel verkenners, van 1 tot alles wat thuis is. Ze zijn duur (${V.food} voedsel en ${V.gold} goud) en traag te trainen, dus kies goed. In een aanval of als versterking kunnen ze niet meer mee.</p></li>
        <li><h3>Niemand ziet ze</h3><p>Jij en je clan volgen ze op de kaart. De verdediger krijgt geen melding, ziet geen leger en kan ze dus niet tegemoet gaan.</p></li>
        <li><h3>De dobbelstenen vallen</h3><p>Achter de schermen, bij aankomst. De winnaar van een duel blijft staan, tot een kant op is. Gelijk? Dan wint de vanger.</p></li>
        <li><h3>Foto of stilte</h3><p>Win je, dan krijg je het leger in de stad en een foto van haar opbouw. Verlies je, dan komt niemand terug.</p></li>
      </ol></section>
    <section><h2>Probeer het zelf</h2>
      <p>In het spel zie je de dobbelstenen niet, enkel de uitslag.</p>
      <div class="g-sim"><div>
        <label>Verkenners <output data-spy="oa">2</output><input type="range" data-spy="a" min="1" max="30" value="2"></label>
        <label>Spionnenvangers thuis <output data-spy="od">2</output><input type="range" data-spy="d" min="0" max="30" value="2"></label>
        <div class="g-odds"><b data-spy="pct"></b><span>kans dat de verkenning lukt</span></div>
        <button class="btn primary big" data-spy="go">Gooi</button></div>
        <div><div data-spy="duels"></div><p class="g-res" data-spy="res" aria-live="polite"></p></div></div>
      <p class="small muted">Met kleine aantallen beslist het geluk, met grote het aantal. Voor een kans van de helft heb je ongeveer 1,4 keer zoveel verkenners nodig als er vangers zijn. Je verkenners opsplitsen geeft geen voordeel.</p></section>
    <section class="g-wood"><h2>Wat iedereen te lezen krijgt</h2>
      <div class="g-two"><div class="g-rep"><img src="/media/spy/foto.webp" width="1200" height="760" loading="lazy" alt="Foto van een ommuurde stad van schuin boven: kasteel in het midden, vier poorten, wachttorens in de hoeken en een pagode buiten de muur"><div>
          <small>Jij, als het lukt</small><h3>Verkenning van Kiyomizu</h3>
          <p>3 van de 6 verkenners terug, 4 Shinobi uitgeschakeld.</p>
          <p>Je ziet het leger, de voorraad, de elite-upgrade en of er een relikwie ligt. Tik op de foto om te schuiven en te zoomen, en op een gebouw voor zijn niveau. Deel je het rapport met je clan, dan gaat de foto mee.</p></div></div>
        <div>
          <div class="g-rep"><div><small>Jij, als het mislukt</small><h3 class="lose">Niemand keerde terug</h3><p>Hoeveel vangers er staan of sneuvelden, weet je niet.</p></div></div>
          <div class="g-rep"><div><small>Verdediger, spionnen gevangen</small><h3 class="win">Je Shinobi vingen 6 verkenners van Cas</h3><p>Je leest ook hoeveel vangers je verloor.</p></div></div>
          <div class="g-rep"><div><small>Verdediger, spionnen ontsnapt</small><h3 class="lose">Je 4 Shinobi werden dood gevonden</h3><p>Iemand bespioneerde je stad. Wie, dat weet je niet.</p></div></div>
          <div class="g-rep"><div><small>Verdediger zonder vangers</small><h3>Geen enkel bericht</h3><p>Ook achteraf niet.</p></div></div></div></div>
      <p class="small muted">Namen en cijfers zijn voorbeelden. Soldaten, dorpelingen en bronnen staan niet op de foto; muren, bressen, torens en bouwwerven wel.</p></section>
    <section><h2>De acht spionnenvangers</h2>
      <p>Overal dezelfde cijfers, enkel naam en uiterlijk verschillen.</p>
      <div class="g-civs">${CIV_IDS.map((c) => `<div><h3>${CATCHERS[c].name} <small>${CIVS[c].short}</small></h3><p>${CATCHERS[c].who}</p><p class="muted">${LOOKS[CATCHERS[c].look]}</p></div>`).join('')}</div></section>
    <section class="g-wood"><h2>Wat er nog verandert</h2>
      <ul class="g-list">
        <li><b>Verkenners en vangers vechten nooit mee</b> in een slag, en sneuvelen er ook niet, zelfs niet als je stad valt. Enkel het dobbelen kost hen het leven.</li>
        <li><b>Je verkenners thuis bewaken je stad niet meer.</b> Dat doen enkel de spionnenvangers, en die blijven altijd thuis: je kan ze niet naar een clanlid sturen.</li>
        <li><b>Roverskampen en de heuvelstad</b> verkennen lukt altijd, met één verkenner.</li>
        <li>In <b>je eigen gebied</b> blijven verkenners de snelste manier om de mist weg te halen.</li>
      </ul>
      <p class="small">Je vindt deze uitleg terug bij <b>Nieuws</b> en in de <b>hulp</b>.</p></section>
    <footer>${close ? `<button class="btn primary big" data-action="closeModal">${icon('check')} Begrepen</button>` : `<a class="btn primary big" href="/">Naar het spel</a>`}</footer></div>`;
}

// de dobbelstenen laten werken in dit venster of op deze pagina (root = waar spyGuideHtml in staat)
export function initSpyGuide(root) {
  const $ = (n) => root.querySelector(`[data-spy="${n}"]`);
  if (!$('a')) return;
  const show = (roll) => {
    const A = Number($('a').value); const D = Number($('d').value); const r = spyDuel(A, D, roll);
    $('oa').value = A; $('od').value = D;
    const p = spyOdds(A, D) * 100; $('pct').textContent = p > 0 && p < 0.5 ? '<1%' : p < 100 && p > 99.5 ? '>99%' : `${Math.round(p)}%`;
    let a = 1; let d = 1;
    $('duels').innerHTML = (r.rolls.slice(0, 8).map(([x, y]) => {
      const w = x > y; const row = `<div class="g-duel"><span class="${w ? '' : 'out'}">Verkenner ${a}</span>${die(x, true, w)}${die(y, false, !w)}<span class="${w ? 'out' : ''}">Vanger ${d}</span></div>`;
      if (w) d++; else a++;
      return row;
    }).join('') || '<p>Geen vangers thuis: de verkenners wandelen zo naar binnen.</p>') + (r.rolls.length > 8 ? `<p class="small muted">en nog ${r.rolls.length - 8} ${r.rolls.length === 9 ? 'duel' : 'duels'}</p>` : '');
    const e = $('res'); e.className = `g-res ${r.success ? 'win' : 'lose'}`;
    e.textContent = r.success ? `Gelukt: ${r.left} van de ${A} ${A === 1 ? 'verkenner' : 'verkenners'} terug, met een foto.` : `Mislukt: niemand keert terug. ${r.guards} van de ${D} vangers ${r.guards === 1 ? 'blijft' : 'blijven'} over.`;
  };
  const real = () => 1 + Math.floor(Math.random() * 6);
  for (const n of ['a', 'd']) $(n).addEventListener('input', () => show(real));
  $('go').addEventListener('click', () => show(real));
  const demo = [2, 5, 4, 1, 6, 3]; let k = 0; show(() => demo[k++]); // een voorbeeld om mee te beginnen
}
