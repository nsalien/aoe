// Filmpjes in het spel (hulp en nieuws). Een groot filmpje staat in stukken in public/media/<naam>/ en wordt door
// functions/film/[[path]].js weer één geheel (/film/<naam>.mp4): Cloudflare Pages neemt hooguit 25 MiB per bestand.
// Dit bestand wordt ook door de server gebruikt: bij het laden is er geen document nodig.
import { icon } from './icons.js';

export const FILM_PART = 4 * 1024 * 1024;
// Hetzelfde filmpje in twee talen: `other` = de naam van de andere versie. Beide hebben dezelfde hoofdstukken in dezelfde volgorde (de
// knoppen springen naar het zoveelste hoofdstuk van de versie die je bekijkt).
export const FILMS = {
  // het kerstverhaal (xmasui.js, nieuwsartikel 108): gemaakt met scripts/film/kerst.js
  'kerstman-ontvoerd': {
    size: 16489688, dur: 58, lang: 'nl',
    title: 'De ontvoering van de Kerstman', sound: 'Zet je geluid aan!', list: 'Hoofdstukken',
    credit: 'Muziek en geluid: eigen compositie, gemaakt voor dit filmpje.',
    chapters: [[0, 'Kerstnacht'], [19, 'Het spoor'], [25.5, 'De rendieren'], [33.5, 'De bevrijding'], [45, 'De geschenken']],
  },
  'kerstman-bevrijd': { // het slot, te zien zodra je clan hem bevrijdde
    size: 8189039, dur: 29, lang: 'nl',
    title: 'De bevrijding van de Kerstman', sound: 'Zet je geluid aan!', list: 'Hoofdstukken',
    credit: 'Muziek en geluid: eigen compositie, gemaakt voor dit filmpje.',
    chapters: [[0, 'De sloten'], [7, 'Vrij!'], [13, 'Boven de vallei'], [21, 'De geschenken']],
  },
  'seizoen-2-overzicht': {
    size: 37628205, dur: 235, lang: 'nl', other: 'season-2-overview', // bytes, seconden
    title: 'Het doel van het spel, en wat nieuw is in seizoen 2', sound: 'Zet je geluid aan!', list: 'Hoofdstukken',
    credit: 'Muziek: Scott Buckley (scottbuckley.com.au), CC BY 4.0; de titels staan op het einde van het filmpje. Verteller: een computerstem.',
    chapters: [
      [0, 'Proloog'], [14.1, 'Het doel'], [32.1, 'De heuvelstad'], [45.9, 'De relikwie'], [71, 'Vaste clans'],
      [82.6, 'Wegen en paden'], [91.8, 'Zelf of automatisch'], [109.7, 'De priesters'], [127.2, 'De edelman'], [153.6, 'De zes buffs'],
      [162.4, 'De drie uitdagingen'], [201.9, 'De avondklok'], [211.1, 'Alles op een rij'],
    ],
  },
  'season-2-overview': {
    size: 37872461, dur: 239, lang: 'en', other: 'seizoen-2-overzicht',
    title: 'The goal of the game, and what is new in season 2', sound: 'Turn on your sound!', list: 'Chapters',
    credit: 'Music: Scott Buckley (scottbuckley.com.au), CC BY 4.0; the track titles are at the end of the film. Narrator: a computer voice.',
    chapters: [
      [0, 'Prologue'], [13.1, 'The goal'], [31.3, 'The Hill City'], [45.4, 'The relic'], [75.4, 'Fixed clans'],
      [88.6, 'Roads and paths'], [98.5, 'You or automatic'], [117.2, 'The priests'], [134.2, 'The nobleman'], [161.3, 'The six buffs'],
      [169.7, 'The three challenges'], [206.2, 'The curfew'], [215, 'Everything at a glance'],
    ],
  },
};
const LANGS = { nl: 'Nederlands', en: 'English' };
const LANG_LS = 'rvs-film-lang'; // gekozen taal, onthouden op dit toestel
const wantLang = () => { try { return localStorage.getItem(LANG_LS); } catch { return null; } }; // (op de server is er geen opslag)
const inLang = (name) => { const f = FILMS[name]; return f.other && wantLang() === FILMS[f.other].lang ? f.other : name; };

// welke stukken (en welk deel ervan) horen bij de bytes a tot en met b?
export function filmParts(film, a, b) {
  const out = [];
  for (let n = Math.floor(a / FILM_PART); n * FILM_PART <= b; n++) {
    const at = n * FILM_PART; const len = Math.min(FILM_PART, film.size - at);
    const from = Math.max(0, a - at); const to = Math.min(len, b + 1 - at);
    out.push({ n, from, to, whole: from === 0 && to === len });
  }
  return out;
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// het filmpje met een knop per hoofdstuk en de taalkeuze (id = om ernaartoe te springen; only = enkel deze versie, zonder taalkeuze)
export function filmHtml(name, { id = '', only = false } = {}) {
  const now = only ? name : inLang(name);
  return `<figure class="upd-video film"${id ? ` id="${id}"` : ''} data-film="${now}">${filmBody(now, only)}</figure>`;
}
function filmBody(name, only = false) {
  const f = FILMS[name];
  const langs = f.other && !only ? [name, f.other].sort((a) => (FILMS[a].lang === 'nl' ? -1 : 1)) : [];
  return `${langs.length ? `<div class="film-lang" role="group" aria-label="Taal / Language">${langs.map((n) => `<button type="button" class="btn small ${n === name ? 'primary' : ''}" data-film-lang="${n}" aria-pressed="${n === name}" lang="${FILMS[n].lang}">${LANGS[FILMS[n].lang]}</button>`).join('')}</div>` : ''}
      <video controls playsinline preload="none" poster="/media/${name}.jpg">
      <source src="/film/${name}.mp4" type="video/mp4"></video>
      <figcaption>${f.title} (${mmss(f.dur)}). ${f.sound}</figcaption>
      <div class="film-ch" role="group" aria-label="${f.list}">${f.chapters.map(([t, n], i) => `<button type="button" class="btn small" data-film-ch="${i}"><b>${mmss(t)}</b> ${n}</button>`).join('')}</div>
      <figcaption>${f.credit}</figcaption>`;
}

// een losse knop naar één hoofdstuk (elders op dezelfde pagina)
export function chapterBtn(name, title) {
  const i = FILMS[name].chapters.findIndex((q) => q[1] === title);
  return i >= 0 ? `<p class="small"><button type="button" class="btn small" data-film-ch="${i}">${icon('play')} In het filmpje: ${title.charAt(0).toLowerCase()}${title.slice(1)}</button></p>` : '';
}

// op een hoofdstuk tikken: naar dat moment en spelen; op een taal tikken: de andere versie
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const l = e.target.closest && e.target.closest('[data-film-lang]');
    if (l) {
      try { localStorage.setItem(LANG_LS, FILMS[l.dataset.filmLang].lang); } catch { /* geen opslag */ }
      const box = l.closest('.film');
      if (box.dataset.film !== l.dataset.filmLang) { box.dataset.film = l.dataset.filmLang; box.innerHTML = filmBody(l.dataset.filmLang); }
      return;
    }
    const b = e.target.closest && e.target.closest('[data-film-ch]'); if (!b) return;
    const box = b.closest('.film') || document.querySelector('.film'); const v = box && box.querySelector('video'); if (!v) return;
    const c = FILMS[box.dataset.film].chapters[Number(b.dataset.filmCh)]; if (!c) return;
    const go = () => { v.currentTime = c[0]; v.play().catch(() => {}); };
    v.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (v.readyState >= 1) go(); else { v.preload = 'metadata'; v.addEventListener('loadedmetadata', go, { once: true }); v.load(); }
  });
}
