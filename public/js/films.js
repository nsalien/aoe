// Filmpjes in het spel (hulp en nieuws). Een groot filmpje staat in stukken in public/media/<naam>/ en wordt door
// functions/film/[[path]].js weer één geheel (/film/<naam>.mp4): Cloudflare Pages neemt hooguit 25 MiB per bestand.
// Dit bestand wordt ook door de server gebruikt: bij het laden is er geen document nodig.
import { icon } from './icons.js';

export const FILM_PART = 4 * 1024 * 1024;
export const FILMS = {
  'seizoen-2-kort': {
    size: 23298559, dur: 156, // bytes, seconden
    title: 'Het doel van het spel, en wat nieuw is in seizoen 2',
    credit: 'Muziek: Scott Buckley (scottbuckley.com.au), CC BY 4.0; de titels staan op het einde van het filmpje. Verteller: een computerstem.',
    chapters: [
      [0, 'Proloog'], [14.1, 'Het doel'], [45, 'Vaste clans'], [56.6, 'Wegen en paden'], [65.8, 'Zelf het bevel'],
      [77.6, 'De priesters'], [85.8, 'De edelman'], [103.8, 'De zes buffs'], [121.4, 'De avondklok'], [132.3, 'Alles op een rij'],
    ],
  },
};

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

// het filmpje met een knop per hoofdstuk (id = om ernaartoe te springen)
export function filmHtml(name, { id = '' } = {}) {
  const f = FILMS[name];
  return `<figure class="upd-video film"${id ? ` id="${id}"` : ''}><video controls playsinline preload="none" poster="/media/${name}.jpg">
      <source src="/film/${name}.mp4" type="video/mp4"></video>
      <figcaption>${f.title} (${mmss(f.dur)}). Zet je geluid aan!</figcaption>
      <div class="film-ch" role="group" aria-label="Hoofdstukken">${f.chapters.map(([t, n]) => `<button type="button" class="btn small" data-film-at="${t}"><b>${mmss(t)}</b> ${n}</button>`).join('')}</div>
      <figcaption>${f.credit}</figcaption></figure>`;
}

// een losse knop naar één hoofdstuk (elders op dezelfde pagina)
export function chapterBtn(name, title) {
  const c = FILMS[name].chapters.find((q) => q[1] === title);
  return c ? `<p class="small"><button type="button" class="btn small" data-film-at="${c[0]}">${icon('play')} In het filmpje: ${title.charAt(0).toLowerCase()}${title.slice(1)}</button></p>` : '';
}

// op een hoofdstuk tikken: naar dat moment en spelen
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-film-at]'); if (!b) return;
    const v = (b.closest('.film') || document.querySelector('.film') || document).querySelector('video'); if (!v) return;
    const go = () => { v.currentTime = Number(b.dataset.filmAt); v.play().catch(() => {}); };
    v.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (v.readyState >= 1) go(); else { v.preload = 'metadata'; v.addEventListener('loadedmetadata', go, { once: true }); v.load(); }
  });
}
