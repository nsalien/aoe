// De pagina /verkennen: dezelfde uitleg als in het spel, maar los (link in het nieuwsartikel op /updates).
import { spyGuideHtml, initSpyGuide } from './spyguide.js';

const el = document.getElementById('guide');
el.innerHTML = spyGuideHtml();
initSpyGuide(el);
