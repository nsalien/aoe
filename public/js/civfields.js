// Akkers per volk (de boerderij, 1x1, -0.5..0.5) in plaats van graan met een molentje:
// Yamato rijstvelden, Egypte en Babylon bevloeide akkers, Grieken wijngaard met olijven, Perzen tuinperken.
// Elk niveau iets erbij, zoals bij de gewone boerderij (1 klein, 2 meer gewas, 3 een bouwsel, 4 een tweede bouwsel, 5 goud).
import { K, M, plant, jpRoof, dome, batter } from './civkit.js';

const dirt = (c) => ({ k: 'dirt', c: K.rgb(c) });
const water = { k: 'water' };

// ---------- Yamato: rijstvelden onder water met dijkjes, rijen jonge rijst ----------
function yamatoFarm(s, st, L) {
  s.box(-0.48, -0.48, 0, 0.48, 0.48, 0.02, dirt('#6f5a3a'));
  const plots = [[-0.45, -0.45, -0.02, -0.02], [0.02, -0.45, 0.45, -0.02], [-0.45, 0.02, -0.02, 0.45], [0.02, 0.02, 0.45, 0.45]];
  const used = L >= 3 ? plots.slice(1) : plots;
  const rice = L >= 4 ? ['#5c7430', '#8fa650', '#c6c47a'] : ['#4a6b2c', '#76964a', '#a5b868'];
  for (const [x0, y0, x1, y1] of used) {
    s.box(x0, y0, 0.012, x1, y1, 0.024, water);
    const n = L >= 2 ? 5 : 3;
    for (let i = 0; i < n; i++) { const y = y0 + (y1 - y0) * (i + 0.5) / n; plant.crop(s, x0 + 0.03, x1 - 0.03, y, 0.02, 0.05 + (L >= 4 ? 0.012 : 0), rice, L >= 4, 0.016); }
  }
  // dijkjes tussen de velden
  s.box(-0.48, -0.02, 0, 0.48, 0.02, 0.04, dirt('#7d6a46')); s.box(-0.02, -0.48, 0, 0.02, 0.48, 0.04, dirt('#7d6a46'));
  const a = {};
  if (L >= 3) { // boerenschuurtje met rieten of pannendak
    s.box(-0.42, -0.42, 0.02, -0.12, -0.16, 0.3, M.clap('#3a2c22', 0.02));
    jpRoof(s, -0.44, -0.44, -0.1, -0.14, 0.3, 0.2, { kind: 'gable', m: L >= 4 ? M.kawara() : K.mat.thatch(), oh: 0.04, flare: 0.2 });
    s.win('y', -0.16, -0.32, -0.22, 0.02, 0.2, K.mat.door('#3a2a1e'));
  }
  if (L >= 4) for (const [x, y] of [[0.46, 0.46], [-0.46, 0.46]]) { s.box(x - 0.025, y - 0.025, 0, x + 0.025, y + 0.025, 0.12, K.mat.stone('#9a958a')); s.box(x - 0.035, y - 0.035, 0.12, x + 0.035, y + 0.035, 0.17, K.mat.stone('#b0aba0')); }
  if (L >= 5) { a.glow = [-0.27, -0.29, 0.52]; s.ell(-0.27, -0.29, 0.5, 0.02, 0.02, 0.03, K.mat.gold()); }
  return a;
}

// ---------- Egypte en Babylon: bevloeide akkers in het zand, een kanaal, een shaduf ----------
function shaduf(s, x, y, h = 0.42) {
  s.cap([x - 0.03, y, 0], [x, y, h * 0.6], 0.012, K.mat.wood('#6b4a2a'));
  s.cap([x + 0.03, y, 0], [x, y, h * 0.6], 0.012, K.mat.wood('#6b4a2a'));
  s.cap([x - 0.16, y, h * 0.3], [x + 0.2, y, h], 0.008, K.mat.wood('#8a6a44'));
  s.ell(x - 0.16, y, h * 0.3, 0.03, 0.03, 0.03, M.mud('#8a6a48'));
}
function irrigated(s, st, L, civ) {
  const egypt = civ === 'egypt';
  s.box(-0.48, -0.48, 0, 0.48, 0.48, 0.016, dirt(egypt ? '#8a6a40' : '#86683e'));
  // kanaal langs de rand en dwars door het midden
  s.box(-0.48, 0.38, 0.004, 0.48, 0.46, 0.014, water);
  s.box(-0.04, -0.48, 0.004, 0.04, 0.38, 0.014, water);
  const crop = ['#3f5f28', '#64853a', '#97a958'];
  const xs = L >= 2 ? [[-0.44, -0.07], [0.07, 0.44]] : [[0.07, 0.44]];
  for (const [x0, x1] of xs) for (let i = 0; i < 5; i++) {
    const y = -0.42 + i * 0.16;
    if (L >= 3 && x0 < 0 && y < -0.1) continue; // plaats voor het bouwsel
    plant.crop(s, x0, x1, y, 0.016, 0.06 + (i % 2) * 0.012, crop, false, 0.036);
  }
  const a = {};
  shaduf(s, 0.3, 0.42);
  if (L >= 2) plant.palm(s, 0.44, -0.44, 0.55);
  if (L >= 3) { // Egypte: koepelvormige graanschuurtjes, Babylon: een rieten hut met een gewelf
    if (egypt) { for (const [x, y] of [[-0.36, -0.36], [-0.2, -0.36]]) { s.cyl(x, y, 0.076, 0.016, 0.3, M.white('#ece4d2', 0, 0.5)); s.ell(x, y, 0.3, 0.076, 0.076, 0.14, M.white('#ece4d2', 0, 0.5), 0.3); s.box(x - 0.022, y + 0.045, 0.3, x + 0.022, y + 0.075, 0.35, K.mat.plain('#3a2a1e')); } }
    else { s.box(-0.44, -0.43, 0.016, -0.16, -0.21, 0.36, { k: 'wicker', c: K.rgb('#b8965a') }); s.hcyl('x', -0.32, 0.36, 0.12, -0.45, -0.15, K.mat.thatch()); s.box(-0.165, -0.37, 0.016, -0.152, -0.27, 0.38, K.mat.plain('#2a1a12')); s.box(-0.44, -0.44, 0, -0.16, -0.2, 0.016, dirt('#7a5c36')); }
  }
  if (L >= 4) { const m = egypt ? M.white('#efe8d8', 0, 0.4) : M.mud('#c49a62'); batter(s, -0.44, -0.2, -0.16, -0.06, 0.016, 0.44, 0.02, 0.008, m); s.box(-0.35, -0.062, 0.016, -0.25, -0.052, 0.38, K.mat.door('#4a2e18')); }
  if (L >= 5) { s.ell(0.3, 0.42, 0.44, 0.02, 0.02, 0.02, K.mat.gold()); a.glow = [-0.3, -0.14, 0.3]; }
  return a;
}

// ---------- Grieken: wijngaard aan paaltjes en een rij olijfbomen ----------
function greekFarm(s, st, L) {
  s.box(-0.48, -0.48, 0, 0.48, 0.48, 0.014, dirt('#8a7048'));
  const n = L >= 2 ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const y = -0.4 + i * 0.16;
    const x0 = L >= 3 && y < -0.1 ? 0.02 : -0.42;
    plant.crop(s, x0, 0.2, y, 0.05, 0.115, ['#33502a', '#5c7638', '#8c9c50'], false, 0.03);
    for (const x of [x0 + 0.02, 0.18]) s.box(x - 0.007, y - 0.007, 0, x + 0.007, y + 0.007, 0.15, K.mat.wood('#6b4a2a'));
  }
  for (const y of [-0.3, 0.05, 0.38]) plant.olive(s, 0.36, y, 0.09);
  const a = {};
  if (L >= 3) { // perskelder: wit huisje met rode pannen
    s.box(-0.44, -0.44, 0.014, -0.14, -0.18, 0.26, M.white('#f2ede2', 0.014, 0.26));
    s.gable(-0.46, -0.46, -0.12, -0.16, 0.26, 0.1, 'x', M.tiles('#a9502f'), 0.03);
    s.win('y', -0.18, -0.33, -0.25, 0.014, 0.17, K.mat.door('#6b4224'));
  }
  if (L >= 4) for (const [x, y] of [[-0.08, -0.4], [-0.08, -0.33]]) s.ell(x, y, 0.06, 0.03, 0.03, 0.06, K.mat.plain('#a85a32'));
  if (L >= 5) { K.statue(s, -0.4, 0.42, true, 0.24); a.glow = [-0.4, 0.42, 0.3]; }
  return a;
}

// ---------- Perzen: tuinperken (chahar bagh) met waterlopen in een kruis ----------
function persiaFarm(s, st, L) {
  s.box(-0.48, -0.48, 0, 0.48, 0.48, 0.014, dirt('#8a7450'));
  const rim = K.mat.stone('#d8c8a4');
  s.box(-0.48, -0.035, 0, 0.48, 0.035, 0.03, rim); s.box(-0.035, -0.48, 0, 0.035, 0.48, 0.03, rim);
  s.box(-0.48, -0.02, 0.02, 0.48, 0.02, 0.032, water); s.box(-0.02, -0.48, 0.02, 0.02, 0.48, 0.032, water);
  const beds = [[-0.44, -0.44, -0.06, -0.06], [0.06, -0.44, 0.44, -0.06], [-0.44, 0.06, -0.06, 0.44], [0.06, 0.06, 0.44, 0.44]];
  const cols = ['#6aa040', '#c84a3a', '#e0b23a', '#7a5ab0'];
  beds.forEach(([x0, y0, x1, y1], k) => {
    if (L >= 3 && k === 0) return;
    if (k >= (L >= 2 ? 4 : 2)) return;
    for (let i = 0; i < 3; i++) { const y = y0 + (y1 - y0) * (i + 0.5) / 3; s.box(x0 + 0.02, y - 0.03, 0.014, x1 - 0.02, y + 0.03, 0.06, M.foliage(i === 1 ? cols[k] : '#5f9238')); }
  });
  const a = {};
  if (L >= 3) { // tuinpaviljoen met een koepeltje
    for (const [x, y] of [[-0.4, -0.4], [-0.12, -0.4], [-0.4, -0.12], [-0.12, -0.12]]) s.cyl(x, y, 0.016, 0.014, 0.24, M.white('#efe4cc', 0, 0.3));
    s.box(-0.43, -0.43, 0.24, -0.09, -0.09, 0.28, M.white('#efe4cc', 0, 0.3));
    dome(s, -0.26, -0.26, 0.12, 0.28, 0.11, K.mat.glaze('#2aa3a3', -0.26, -0.26));
  }
  if (L >= 4) for (const [x, y] of [[0.44, 0.44], [0.44, -0.44]]) plant.cypress(s, x, y, 0.45);
  if (L >= 5) { s.ell(-0.26, -0.26, 0.42, 0.02, 0.02, 0.035, K.mat.gold()); a.glow = [-0.26, -0.26, 0.45]; }
  return a;
}

export const CIV_FARMS = {
  yamato: yamatoFarm,
  egypt: (s, st, L) => irrigated(s, st, L, 'egypt'),
  babylon: (s, st, L) => irrigated(s, st, L, 'babylon'),
  greek: greekFarm,
  persia: persiaFarm,
};
