// Natuur voor de stadsweergave: bomen in verschillende soorten en kleine bodemdetails
// (varens, struikjes, paddenstoelen, bloemen, stenen). Licht valt van linksboven.

const TAU = Math.PI * 2;

function disc(c, x, y, r, col) {
  c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const t = amt < 0 ? 0 : 255; const p = Math.abs(amt);
  const f = (c) => Math.round(c + (t - c) * p);
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function rnd(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; };
}

// ---------- bomen ----------

const LEAF = {
  oak: ['#22401f', '#456b2c', '#7d9a45'], oakY: ['#314c20', '#5d7d30', '#99ab50'], oakD: ['#1c361f', '#375a2b', '#647f3d'],
  autumn: ['#6a3c1a', '#a9662a', '#d8a04a'], autumnR: ['#5c2719', '#96432a', '#c97648'], birch: ['#3f5f26', '#6b8c3b', '#a5b861'],
  pine: ['#152f22', '#234a30', '#4a7048'], spruce: ['#142c28', '#22453b', '#456a5a'],
  cherry: ['#a56a80', '#dda3b6', '#fbe3ea'], cherryW: ['#b07a8c', '#e6b4c3', '#fdeef2'],
  maple: ['#6a1a14', '#a93322', '#dd6c3e'], olive: ['#3d482f', '#6d7a52', '#aab48e'],
  palm: ['#37522a', '#56743a', '#8b9c52'], acacia: ['#434f25', '#727f3a', '#a9ae5e'],
  dark: ['#14291a', '#264529', '#4d683c'], pom: ['#22401f', '#3c6230', '#6d8a45'],
  willow: ['#465a22', '#7c9438', '#b9c868'], plum: ['#8f1f45', '#d23b6c', '#f58fae'], mount: ['#1b3a26', '#34603a', '#6f9150'], ginkgo: ['#94701a', '#d9a727', '#f8df72'],
  plane: ['#2c4a1f', '#5b7d34', '#a6b85c'], cedar: ['#1d3a2e', '#43694c', '#8fa97c'], judas: ['#8a2768', '#c94b96', '#f0a0cd'], kavak: ['#6d7430', '#a9ab48', '#e3d988'],
  scots: ['#18352c', '#335c46', '#74966a'], fjell: ['#8c741e', '#c9a936', '#f0dc7c'], rowan: ['#2a4a26', '#527a38', '#98b05c'], fjord: ['#10281f', '#20483a', '#4d7a62'], ash: ['#223f22', '#466d34', '#86a452'],
  tamarisk: ['#7d7a6e', '#b99aa0', '#f0cbd6'], fig: ['#26431f', '#4c7631', '#8dac50'], granate: ['#1f3f20', '#3f6a30', '#7f9f48'], euphrat: ['#66702a', '#a29f3b', '#dfce69'], date: ['#2f5038', '#5a7c50', '#a0b07c'],
};

function trunk(c, x, y, s, h, col = '#6b4423') {
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x - 2.7 * s, y + 0.4 * s);
  c.quadraticCurveTo(x - 1.3 * s, y - h * 0.4 * s, x - 1.4 * s, y - h * s);
  c.lineTo(x + 1.4 * s, y - h * s);
  c.quadraticCurveTo(x + 1.3 * s, y - h * 0.4 * s, x + 2.9 * s, y + 0.4 * s);
  c.closePath(); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x + 0.2 * s, y - h * s, 1.4 * s, h * s);
  c.fillStyle = 'rgba(255,230,190,0.18)'; c.fillRect(x - 1.3 * s, y - h * s, 0.6 * s, h * s);
}

// loofkruin: donkere rand, drie tinten en honderden blaadjes (licht van linksboven)
function canopy(c, x, y, s, blobs, pal, seed) {
  const [dark, mid, light] = pal;
  const deep = shade(dark, -0.4);
  for (const [dx, dy, r] of blobs) disc(c, x + (dx + 0.7) * s, y + (dy + 1) * s, (r + 0.9) * s, deep);
  for (const [dx, dy, r] of blobs) disc(c, x + (dx + 1.1) * s, y + (dy + 1.5) * s, r * s, dark);
  for (const [dx, dy, r] of blobs) disc(c, x + dx * s, y + dy * s, r * s * 0.94, mid);
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity; let area = 0;
  for (const [dx, dy, r] of blobs) { x0 = Math.min(x0, dx - r); y0 = Math.min(y0, dy - r); x1 = Math.max(x1, dx + r); y1 = Math.max(y1, dy + r); area += r * r; }
  const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2; const span = Math.max(x1 - x0, y1 - y0) / 2;
  c.save();
  c.beginPath();
  for (const [dx, dy, r] of blobs) { c.moveTo(x + (dx + r * 1.02) * s, y + dy * s); c.arc(x + dx * s, y + dy * s, r * 1.02 * s, 0, TAU); }
  c.clip();
  const g = c.createLinearGradient(x + x0 * s, y + y0 * s, x + x1 * s, y + y1 * s);
  g.addColorStop(0, 'rgba(255,255,215,0.28)'); g.addColorStop(0.45, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,25,0,0.38)');
  c.fillStyle = g; c.fillRect(x + (x0 - 2) * s, y + (y0 - 2) * s, (x1 - x0 + 4) * s, (y1 - y0 + 4) * s);
  const R = rnd(seed);
  const n = Math.round(area * 1.6);
  const total = blobs.reduce((t, b) => t + b[2] * b[2], 0);
  for (let k = 0; k < n; k++) {
    let pick = R() * total; let bl = blobs[0];
    for (const b of blobs) { pick -= b[2] * b[2]; if (pick <= 0) { bl = b; break; } }
    const a = R() * TAU; const d = Math.sqrt(R()) * bl[2];
    const px = bl[0] + Math.cos(a) * d; const py = bl[1] + Math.sin(a) * d;
    const lit = ((px - cx) + (py - cy)) / span;
    const v = R();
    c.fillStyle = lit < -0.35 ? (v < 0.6 ? light : mid) : lit > 0.4 ? (v < 0.65 ? dark : deep) : (v < 0.4 ? light : v < 0.8 ? mid : dark);
    c.globalAlpha = 0.75 + v * 0.25;
    c.beginPath(); c.ellipse(x + px * s, y + py * s, 1.35 * s, 0.8 * s, R() * TAU, 0, TAU); c.fill();
    if (lit < -0.2 && v > 0.85) { c.fillStyle = 'rgba(255,255,220,0.7)'; c.fillRect(x + px * s, y + py * s - 0.4 * s, 0.7 * s, 0.5 * s); }
  }
  c.globalAlpha = 1;
  c.restore();
}

function oak(c, x, y, s, pal, seed) {
  trunk(c, x, y, s, 14);
  c.strokeStyle = '#5a391d'; c.lineWidth = 1.2 * s;
  c.beginPath(); c.moveTo(x, y - 10 * s); c.lineTo(x - 4 * s, y - 16 * s); c.moveTo(x + 0.5 * s, y - 11 * s); c.lineTo(x + 4.5 * s, y - 17 * s); c.stroke();
  canopy(c, x, y, s, [[-7.5, -19, 6.6], [7, -20, 6.6], [0, -27.5, 7.8], [-4, -14.5, 6], [5, -14, 6], [-9, -25, 5.3], [8.2, -26, 5.3], [0, -19.5, 7.4]], pal, seed);
}

function roundTree(c, x, y, s, pal, seed) {
  trunk(c, x, y, s, 11);
  canopy(c, x, y, s, [[0, -20, 9], [-5.5, -15, 6], [5.5, -15.5, 6], [-4, -24, 5.5], [4.5, -24.5, 5.5]], pal, seed);
}

function birch(c, x, y, s, pal, seed) {
  // witte stam met zwarte vlekjes
  c.fillStyle = '#ece8dc';
  c.beginPath(); c.moveTo(x - 1.5 * s, y + 0.4 * s); c.lineTo(x - 0.9 * s, y - 24 * s); c.lineTo(x + 0.9 * s, y - 24 * s); c.lineTo(x + 1.7 * s, y + 0.4 * s); c.closePath(); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x + 0.2 * s, y - 24 * s, 1.2 * s, 24 * s);
  const R = rnd(seed + 7);
  c.fillStyle = '#2b2722';
  for (let k = 0; k < 7; k++) { const yy = y - (2 + R() * 20) * s; c.fillRect(x - 1.2 * s, yy, (1 + R() * 1.6) * s, 0.6 * s); }
  canopy(c, x, y, s, [[-4.5, -20, 4.6], [4, -22, 4.6], [0, -28, 5.2], [-3, -14.5, 4], [3.5, -15, 4], [0.5, -21, 4.8]], pal, seed);
}

function poplar(c, x, y, s, pal, seed) {
  trunk(c, x, y, s, 8);
  canopy(c, x, y, s, [[0, -12, 5], [0, -18, 6], [0, -25, 6], [0, -31, 5], [0, -36, 3.6], [-2.2, -21, 4.4], [2.4, -27, 4.2]], pal, seed);
}

// naaldboom uit getande lagen, licht links en donker rechts
function conifer(c, x, y, s, pal, tiers, width, height) {
  const [dark, mid, light] = pal;
  trunk(c, x, y, s, 6, '#5a3a1e');
  const step = height / tiers;
  for (let i = 0; i < tiers; i++) {
    const w = width * (1 - i / (tiers + 0.6)) * s;
    const yb = y - (5 + i * step) * s; const yt = yb - step * 1.6 * s;
    const tier = () => {
      c.beginPath();
      c.moveTo(x - w, yb);
      const teeth = 4;
      for (let k = 1; k <= teeth; k++) { const fx = x - w + (w * k) / teeth; c.lineTo(fx - (w / teeth) * 0.5, yb - 1.2 * s); c.lineTo(fx, yb + (k % 2 ? 0.8 : 0) * s); }
      for (let k = 1; k <= teeth; k++) { const fx = x + (w * k) / teeth; c.lineTo(fx - (w / teeth) * 0.5, yb - 1.2 * s); c.lineTo(fx, yb + (k % 2 ? 0.8 : 0) * s); }
      c.lineTo(x, yt);
      c.closePath();
    };
    tier(); c.fillStyle = dark; c.save(); c.translate(0.8 * s, 1.2 * s); c.fill(); c.restore();
    tier(); c.fillStyle = mid; c.fill();
    c.save(); tier(); c.clip();
    c.fillStyle = light; c.globalAlpha = 0.55;
    c.beginPath(); c.moveTo(x - w, yb); c.lineTo(x, yt); c.lineTo(x - w * 0.15, yb); c.closePath(); c.fill();
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(0,20,10,0.25)'; c.fillRect(x + w * 0.25, yt, w, yb - yt + 2 * s);
    // naalden
    const R = rnd(i * 97 + Math.round(w * 13));
    c.lineWidth = 0.55 * s;
    for (let k = 0; k < 46; k++) {
      const u = R() * 2 - 1; const vv = R();
      const px = x + u * w * (1 - vv * 0.85); const py = yb - vv * (yb - yt) * 0.95;
      c.strokeStyle = u < -0.15 ? (R() < 0.6 ? light : mid) : (R() < 0.6 ? dark : shade(dark, -0.35));
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + (u < 0 ? -1.4 : 1.4) * s, py + 1.3 * s); c.stroke();
    }
    c.restore();
  }
}

// alle boomsoorten: [teken, sprite-breedte, sprite-hoogte]
const KINDS = [
  (c, x, y, k) => oak(c, x, y, 1.05, LEAF.oak, k),
  (c, x, y, k) => oak(c, x, y, 1.15, LEAF.oakY, k),
  (c, x, y, k) => oak(c, x, y, 0.95, LEAF.oakD, k),
  (c, x, y, k) => oak(c, x, y, 1.1, LEAF.autumn, k),
  (c, x, y, k) => roundTree(c, x, y, 1.05, LEAF.oakY, k),
  (c, x, y, k) => roundTree(c, x, y, 1.0, LEAF.autumnR, k),
  (c, x, y, k) => birch(c, x, y, 1.05, LEAF.birch, k),
  (c, x, y, k) => poplar(c, x, y, 1.0, LEAF.oak, k),
  (c, x, y) => conifer(c, x, y, 1.0, LEAF.pine, 4, 13.5, 30),
  (c, x, y) => conifer(c, x, y, 1.1, LEAF.pine, 4, 12.5, 33),
  (c, x, y) => conifer(c, x, y, 1.0, LEAF.spruce, 5, 10.5, 37),
  (c, x, y) => conifer(c, x, y, 0.95, LEAF.pine, 3, 14, 24),
];
// groepjes (achteraan kleinere bomen) voor dichte bossen
const CLUMPS = [
  (c, x, y, k) => { oak(c, x - 12, y - 7, 0.8, LEAF.oakD, k + 1); oak(c, x + 11, y - 9, 0.75, LEAF.oak, k + 2); oak(c, x, y, 1.05, LEAF.oak, k); },
  (c, x, y) => { conifer(c, x - 11, y - 6, 0.85, LEAF.pine, 4, 12, 30); conifer(c, x + 10, y - 9, 0.8, LEAF.spruce, 5, 10, 36); conifer(c, x, y, 1.05, LEAF.pine, 4, 13, 31); },
  (c, x, y, k) => { conifer(c, x - 11, y - 8, 0.85, LEAF.spruce, 5, 10, 36); roundTree(c, x + 11, y - 6, 0.8, LEAF.oakY, k + 3); oak(c, x, y, 1.0, LEAF.oakY, k); },
  (c, x, y, k) => { birch(c, x - 10, y - 7, 0.85, LEAF.birch, k + 4); oak(c, x + 10, y - 8, 0.8, LEAF.oakD, k + 5); roundTree(c, x, y, 1.0, LEAF.oak, k); },
];
// bomen per volk (16 en verder, zelfde nummers als in propmodels.js): de getekende versie is de reservetekening
// zolang de 3D-boom niet klaar is
function pads(c, x, y, s, pal) { // gesnoeide den: platte wolken naalden
  trunk(c, x, y, s, 16, '#4a3428');
  canopy(c, x, y, s, [[-7, -14, 5.5], [6, -19, 5], [-2, -26, 6], [4, -11, 4]], pal, 77);
}
// palm: gebogen stam met een kroon van gebogen, hangende bladeren
function palm(c, x, y, s, pal) {
  const tx = x + 4 * s; const ty = y - 30 * s; c.lineCap = 'round';
  c.strokeStyle = '#4e3a22'; c.lineWidth = 2.6 * s; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 1 * s, y - 16 * s, tx, ty); c.stroke();
  c.strokeStyle = '#8a6a44'; c.lineWidth = 1.4 * s; c.beginPath(); c.moveTo(x - 0.4 * s, y); c.quadraticCurveTo(x + 0.6 * s, y - 16 * s, tx - 0.4 * s, ty); c.stroke();
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * TAU + 0.3; const dx = Math.cos(a) * 11 * s; const dy = Math.sin(a) * 5 * s; const mx = tx + dx * 0.55; const my = ty + dy * 0.5 - 5 * s; const ex = tx + dx; const ey = ty + dy + 4.5 * s;
    c.fillStyle = pal[Math.sin(a) > 0.2 ? 1 : dx < 0 ? 2 : 0]; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(mx, my - 1.6 * s, ex, ey); c.quadraticCurveTo(mx, my + 2.2 * s, tx, ty); c.fill();
  }
}
// bamboe (en papyrus): losse halmen van verschillende hoogte met knopen en smalle blaadjes langs de bovenste helft
function stalks(c, x, y, s, col, tip, n, h) {
  const R = rnd(Math.round(n * 131 + h * 17)); const list = [];
  for (let k = 0; k < n * 2; k++) list.push([(R() - 0.5) * 11 * s, (R() - 0.5) * 4 * s, h * (0.62 + R() * 0.4) * s, (R() - 0.5) * 5 * s, R()]);
  list.sort((a, b) => a[1] - b[1]); c.lineCap = 'round';
  const dark = shade(col, -0.35);
  for (const [dx, dy, hh, lean, v] of list) {
    const bx = x + dx; const by = y + dy; const tx = bx + lean; const ty = by - hh;
    c.strokeStyle = dark; c.lineWidth = 1.25 * s; c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx, by - hh * 0.5, tx, ty); c.stroke();
    c.strokeStyle = v < 0.5 ? col : shade(col, 0.18); c.lineWidth = 0.7 * s; c.beginPath(); c.moveTo(bx - 0.2 * s, by); c.quadraticCurveTo(bx - 0.2 * s, by - hh * 0.5, tx - 0.2 * s, ty); c.stroke();
    for (let q = 0; q < 9; q++) { // blaadjes
      const f = 0.42 + R() * 0.6; const lx = bx + lean * f * f; const ly = by - hh * Math.min(1, f); const a = (R() < 0.5 ? Math.PI : 0) + (R() - 0.5) * 1.1; const l = (2.2 + R() * 2.4) * s;
      c.fillStyle = R() < 0.4 ? dark : R() < 0.6 ? tip : shade(tip, -0.15); c.beginPath(); c.ellipse(lx + Math.cos(a) * l * 0.6, ly + Math.abs(Math.sin(a)) * l * 0.4 + 0.5 * s, l * 0.62, 0.62 * s, a * 0.5, 0, TAU); c.fill();
    }
  }
}
const NEW = [
  (c, x, y, k) => roundTree(c, x, y, 1.05, LEAF.cherry, k), (c, x, y, k) => roundTree(c, x, y, 0.95, LEAF.cherryW, k), (c, x, y, k) => oak(c, x, y, 1.0, LEAF.cherry, k),
  (c, x, y) => pads(c, x, y, 1, LEAF.pine), (c, x, y, k) => roundTree(c, x, y, 0.9, LEAF.maple, k), (c, x, y) => stalks(c, x, y, 1, '#6b9440', '#7fb048', 6, 30),
  (c, x, y) => { disc(c, x, y - 4, 6, '#3e6a2c'); disc(c, x - 2, y - 6, 3.4, '#e0459a'); disc(c, x + 3, y - 5, 3, '#f070b8'); },
  (c, x, y) => palm(c, x, y, 1, LEAF.palm), (c, x, y, k) => { trunk(c, x, y, 1, 22); canopy(c, x, y, 1, [[-6, -24, 5], [5, -25, 5], [0, -27, 6]], LEAF.acacia, k); },
  (c, x, y) => stalks(c, x, y, 1, '#4f7a2c', '#8fbf4a', 6, 16), (c, x, y, k) => roundTree(c, x, y, 0.95, LEAF.olive, k),
  (c, x, y, k) => poplar(c, x, y, 0.9, LEAF.dark, k), (c, x, y, k) => poplar(c, x, y, 0.95, LEAF.birch, k), (c, x, y, k) => roundTree(c, x, y, 0.8, LEAF.pom, k),
];
const NEW_CLUMPS = [
  (c, x, y, k) => { roundTree(c, x - 12, y - 7, 0.8, LEAF.cherryW, k + 1); roundTree(c, x + 11, y - 9, 0.78, LEAF.cherry, k + 2); roundTree(c, x, y, 1.05, LEAF.cherry, k); },
  (c, x, y) => { stalks(c, x - 10, y - 6, 1, '#6b9440', '#7fb048', 5, 28); stalks(c, x + 9, y - 8, 1, '#6b9440', '#7fb048', 5, 30); stalks(c, x, y, 1, '#6b9440', '#7fb048', 6, 32); },
  (c, x, y) => { palm(c, x - 11, y - 7, 0.85, LEAF.palm); palm(c, x + 10, y - 9, 0.9, LEAF.palm); palm(c, x, y, 1, LEAF.palm); },
  (c, x, y, k) => { roundTree(c, x - 12, y - 7, 0.8, LEAF.olive, k + 1); roundTree(c, x + 11, y - 9, 0.78, LEAF.olive, k + 2); roundTree(c, x, y, 1.0, LEAF.olive, k); },
  (c, x, y, k) => { poplar(c, x - 10, y - 6, 0.85, LEAF.dark, k + 1); poplar(c, x + 9, y - 8, 0.9, LEAF.dark, k + 2); poplar(c, x, y, 1.0, LEAF.dark, k); },
  (c, x, y, k) => { pads(c, x - 12, y - 7, 0.85, LEAF.pine); roundTree(c, x + 11, y - 9, 0.8, LEAF.maple, k + 2); roundTree(c, x, y, 1.0, LEAF.cherry, k); },
];
// Chinezen, Turken en Vikingen (36-52)
function willow(c, x, y, s, k) {
  trunk(c, x, y, s, 14); canopy(c, x, y, s, [[-7, -21, 5.5], [7, -21, 5.5], [0, -25, 7], [0, -19, 6]], LEAF.willow, k);
  const R = rnd(k + 9); c.lineCap = 'round'; for (let i = 0; i < 34; i++) { const px = x + ((i / 33) * 2 - 1) * 12 * s; const y0 = y - (21 - Math.abs(i / 33 - 0.5) * 6) * s; c.strokeStyle = LEAF.willow[Math.floor(R() * 3)]; c.lineWidth = 1.1 * s; c.beginPath(); c.moveTo(px, y0); c.lineTo(px + (R() - 0.5) * 2 * s, y0 + (9 + R() * 8) * s); c.stroke(); }
}
function tallPine(c, x, y, s, pal, bare) { // hoge kale stam, kroon bovenaan
  trunk(c, x, y, s, 32, '#594436'); if (bare) { c.fillStyle = '#b9693a'; c.fillRect(x - 1.2 * s, y - 32 * s, 2.4 * s, 18 * s); }
  canopy(c, x, y, s, [[-6, -26, 4], [6, -29, 4.4], [-3, -33, 5], [3, -37, 4.6]], pal, 77);
}
const berries = (c, x, y, s) => { for (const [a, b] of [[-6, -14], [-1, -11], [5, -14], [7, -19], [-7, -21], [1, -18]]) for (const d of [0, 1, 2]) disc(c, x + (a + d) * s, y + (b + (d % 2)) * s, 1.1 * s, '#e04a1c'); };
const low = (c, x, y, col, dots) => { disc(c, x, y - 3.4, 5, col); disc(c, x - 3, y - 2.6, 3.4, shade(col, -0.15)); disc(c, x + 3, y - 2.6, 3.4, shade(col, 0.1)); dots.forEach((d, i) => disc(c, x + ((i * 37) % 9) - 4, y - 2 - ((i * 23) % 6), 1.2, d)); };
const juniper = (c, x, y) => { conifer(c, x, y, 0.36, LEAF.fjord, 3, 9, 26); conifer(c, x - 4, y + 0.5, 0.26, LEAF.fjord, 3, 9, 26); low(c, x + 3, y + 1, '#96609f', ['#cf9fd0', '#b983c0', '#cf9fd0', '#e2c0e2']); };
const NEW2 = [
  (c, x, y, k) => willow(c, x, y, 1.05, k), (c, x, y, k) => roundTree(c, x, y, 0.8, LEAF.plum, k), (c, x, y) => pads(c, x, y, 1.25, LEAF.mount), (c, x, y, k) => roundTree(c, x, y, 1.05, LEAF.ginkgo, k), // 36-39
  (c, x, y) => stalks(c, x, y, 1, '#6f9450', '#8fbf52', 5, 38), (c, x, y) => low(c, x, y, '#41652f', ['#e0557c', '#f7ccd8', '#fdf6f0', '#e0557c', '#f7ccd8']), // 40-41
  (c, x, y, k) => oak(c, x, y, 1.25, LEAF.plane, k), (c, x, y) => pads(c, x, y, 1.3, LEAF.cedar), (c, x, y, k) => roundTree(c, x, y, 0.85, LEAF.judas, k), (c, x, y, k) => poplar(c, x, y, 1.05, LEAF.kavak, k), (c, x, y) => low(c, x, y, '#7c8650', ['#ffe163', '#e0b020', '#ffe163', '#ffe163', '#e0b020', '#ffe163']), // 42-46
  (c, x, y) => tallPine(c, x, y, 1, LEAF.scots, true), (c, x, y, k) => birch(c, x, y, 0.95, LEAF.fjell, k), (c, x, y, k) => { roundTree(c, x, y, 0.85, LEAF.rowan, k); berries(c, x, y, 0.85); }, (c, x, y) => conifer(c, x, y, 1.05, LEAF.fjord, 6, 9, 42), (c, x, y, k) => oak(c, x, y, 1.25, LEAF.ash, k), juniper, // 47-52
];
const NEW2_CLUMPS = [ // 53-61
  (c, x, y) => { stalks(c, x - 10, y - 6, 1, '#6f9450', '#8fbf52', 4, 32); stalks(c, x + 9, y - 8, 1, '#6f9450', '#8fbf52', 4, 34); stalks(c, x, y, 1, '#6f9450', '#8fbf52', 5, 38); },
  (c, x, y) => { pads(c, x - 12, y - 6, 1, LEAF.mount); pads(c, x, y, 1.25, LEAF.mount); },
  (c, x, y, k) => { roundTree(c, x - 13, y - 6, 0.65, LEAF.plum, k + 1); pads(c, x + 11, y - 9, 1.05, LEAF.mount); willow(c, x, y, 0.95, k); },
  (c, x, y) => { pads(c, x - 13, y - 7, 0.95, LEAF.cedar); pads(c, x, y, 1.3, LEAF.cedar); },
  (c, x, y, k) => { poplar(c, x - 11, y - 6, 0.85, LEAF.dark, k + 1); poplar(c, x + 11, y - 8, 0.95, LEAF.dark, k + 2); roundTree(c, x, y, 0.8, LEAF.judas, k); },
  (c, x, y, k) => { poplar(c, x - 13, y - 6, 0.85, LEAF.kavak, k + 1); poplar(c, x, y - 9, 0.95, LEAF.kavak, k + 2); poplar(c, x + 13, y - 8, 0.85, LEAF.kavak, k + 3); oak(c, x, y, 0.85, LEAF.plane, k); },
  (c, x, y) => { tallPine(c, x - 12, y - 6, 0.85, LEAF.scots, true); tallPine(c, x + 11, y - 9, 0.9, LEAF.scots, true); tallPine(c, x, y, 1, LEAF.scots, true); },
  (c, x, y, k) => { birch(c, x - 11, y - 6, 0.85, LEAF.fjell, k + 1); birch(c, x + 10, y - 8, 0.95, LEAF.birch, k + 2); birch(c, x, y, 1, LEAF.fjell, k); },
  (c, x, y, k) => { conifer(c, x - 11, y - 6, 0.9, LEAF.fjord, 5, 9, 40); conifer(c, x + 10, y - 9, 0.95, LEAF.fjord, 6, 9, 42); roundTree(c, x, y, 0.8, LEAF.rowan, k); berries(c, x, y, 0.8); },
];
// Babylon (62-71)
const fruits = (c, x, y, s, col) => { for (const [a, b] of [[-7, -14], [-3, -12], [3, -13], [7, -15], [0, -18], [-6, -20], [6, -21]]) { disc(c, x + a * s, y + b * s, 1.5 * s, shade(col, -0.3)); disc(c, x + (a - 0.3) * s, y + (b - 0.3) * s, 1.15 * s, col); } };
const granate = (c, x, y, s, k) => { roundTree(c, x, y, s, LEAF.granate, k); fruits(c, x, y, s, '#c8351f'); };
function dates(c, x, y, s) { palm(c, x, y, s, LEAF.date); for (const [a, b] of [[1.5, -26], [4, -25], [6.5, -26]]) for (const d of [0, 1.6, 3.2]) disc(c, x + a * s, y + (b + d) * s, 1.1 * s, '#dd8424'); }
const plumes = (c, x, y, n, h) => { stalks(c, x, y, 0.9, '#98a45c', '#a9b560', n, h); const R = rnd(n * 31 + h); for (let i = 0; i < n + 3; i++) { c.fillStyle = i % 2 ? '#e6d5ac' : '#c9ad7c'; c.beginPath(); c.ellipse(x + (R() - 0.5) * 13, y - h * (0.72 + R() * 0.3), 1.1, 3.2, 0.3, 0, TAU); c.fill(); } };
const oleander = (c, x, y) => { disc(c, x, y - 5, 5.5, '#4f7444'); low(c, x, y, '#4f7444', ['#f7a9c0', '#d8577f', '#ffffff', '#f7a9c0', '#d8577f']); disc(c, x - 2, y - 9, 1.8, '#f7a9c0'); disc(c, x + 2.5, y - 8.4, 1.6, '#ffffff'); };
const NEW3 = [
  (c, x, y, k) => roundTree(c, x, y, 0.85, LEAF.tamarisk, k), (c, x, y, k) => { oak(c, x, y, 0.9, LEAF.fig, k); fruits(c, x, y, 0.9, '#6d3560'); }, (c, x, y, k) => granate(c, x, y, 0.85, k), (c, x, y, k) => oak(c, x, y, 1.0, LEAF.euphrat, k), // 62-65
  (c, x, y) => plumes(c, x, y, 6, 23), (c, x, y) => dates(c, x, y, 1), oleander, // 66-68
];
const NEW3_CLUMPS = [ // 69-71
  (c, x, y, k) => { dates(c, x - 13, y - 7, 0.9); dates(c, x + 10, y - 9, 1.02); granate(c, x, y, 0.75, k); },
  (c, x, y, k) => { oak(c, x + 6, y - 9, 0.95, LEAF.euphrat, k + 1); roundTree(c, x, y, 0.8, LEAF.tamarisk, k); },
  (c, x, y) => { plumes(c, x - 9, y - 5, 5, 23); plumes(c, x + 8, y - 6, 5, 25); oleander(c, x, y); },
];
const ALL = [...KINDS.map((f) => [f, false]), ...CLUMPS.map((f) => [f, true]), ...NEW.map((f) => [f, false]), ...NEW_CLUMPS.map((f) => [f, true]), ...NEW2.map((f) => [f, false]), ...NEW2_CLUMPS.map((f) => [f, true]), ...NEW3.map((f) => [f, false]), ...NEW3_CLUMPS.map((f) => [f, true])];
// welke bomen rond de stad van elk volk groeien (in plaats van eiken en sparren); zonder volk de gewone lijsten.
// clump = in dicht bos (groepjes, met losse bomen ertussen zodat niet overal hetzelfde groepje staat); shore = vlak naast een meer
export const CIV_TREES = {
  yamato: { leafy: [16, 17, 18, 16, 17, 18, 20, 22], conifer: [19, 19, 21], autumn: [20], clump: { leafy: [30], conifer: [31], mixed: [35] } },
  egypt: { leafy: [23, 23, 24, 25], conifer: [23, 24], autumn: [25], clump: { leafy: [32], conifer: [32], mixed: [32] } },
  greek: { leafy: [26, 26, 27, 26], conifer: [27, 27, 26], autumn: [26], clump: { leafy: [33], conifer: [34], mixed: [33] } },
  // vijg, granaatappel, tamarisk en Eufraatpopulier; dadelpalm; langs het water riet en oleander
  babylon: { leafy: [63, 64, 62, 65, 67, 68, 63, 67], conifer: [67, 67, 62], autumn: [65], shore: [66, 71, 66, 68, 62], clump: { leafy: [69, 63, 64, 65], conifer: [69, 67, 62], mixed: [70, 69, 67, 63] } },
  persia: { leafy: [27, 28, 29, 23], conifer: [27, 28], autumn: [29], clump: { leafy: [32], conifer: [34], mixed: [34] } },
  // bergberk, lijsterbes, oude es, jeneverbes met heide; grove den en fjordspar
  vikings: { leafy: [48, 49, 6, 51, 52, 6, 48, 49], conifer: [47, 50, 47, 50, 52], autumn: [49, 48], clump: { leafy: [60, 6, 51, 60, 49], conifer: [59, 50, 47], mixed: [61, 47, 48, 61] } },
  // treurwilg, pruim in bloei, ginkgo, reuzenbamboe, pioen; bergden
  chinese: { leafy: [36, 37, 40, 36, 39, 41, 40, 37], conifer: [38, 38, 40], autumn: [39], clump: { leafy: [53, 53, 40, 36], conifer: [54, 38, 54], mixed: [55, 53, 38, 37] } },
  // plataan, judasboom, populier, brem; ceder en cipres
  turks: { leafy: [42, 44, 45, 46, 42, 45, 27, 46], conifer: [43, 43, 27], autumn: [44], clump: { leafy: [58, 42, 45, 42], conifer: [56, 43], mixed: [57, 27, 43, 44] } },
};
export const CHERRIES = new Set([16, 17, 18, 30, 35]);
export const TREE_COUNT = ALL.length;
export const CONIFERS = [8, 9, 10, 11];
export const LEAFY = [0, 1, 2, 4, 6, 7, 0, 1, 2, 7];
export const AUTUMN = [3, 5];
export const CLUMP = { leafy: [12, 15], conifer: [13], mixed: [14] };

// één boom als sprite in twee resoluties (scherp dichtbij, licht veraf)
export function treeSprite(kind) {
  const [draw, big] = ALL[kind];
  const W = big ? 100 : 64; const H = big ? 98 : 84; const ax = W / 2; const ay = big ? 90 : 78;
  const make = (k) => {
    const cv = document.createElement('canvas');
    cv.width = W * k; cv.height = H * k;
    const c = cv.getContext('2d');
    c.scale(k, k);
    draw(c, ax, ay, 9000 + kind * 31);
    return cv;
  };
  return { cv: make(2), small: make(1), w: W, h: H, ax, ay };
}

// ---------- bodemdetails (getekend in de grondlaag) ----------

export function fern(c, x, y, s, col = '#3f7a2c') {
  c.strokeStyle = col; c.lineWidth = 0.9 * s; c.lineCap = 'round';
  for (const a of [-2.6, -2.1, -1.57, -1.05, -0.55]) {
    const ex = x + Math.cos(a) * 6 * s; const ey = y + Math.sin(a) * 3.6 * s;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * 3 * s, y + Math.sin(a) * 3.4 * s - 1 * s, ex, ey); c.stroke();
  }
  c.strokeStyle = 'rgba(160,210,110,0.5)'; c.lineWidth = 0.5 * s;
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - 1 * s, y - 3 * s, x - 2.2 * s, y - 3.6 * s); c.stroke();
}

export function shrub(c, x, y, s, light = '#7fb84a', dark = '#3f7a2c') {
  c.fillStyle = 'rgba(20,40,10,0.25)'; c.beginPath(); c.ellipse(x + 1.5 * s, y + 0.5 * s, 5.5 * s, 2 * s, 0, 0, TAU); c.fill();
  for (const [dx, dy, r] of [[-2.6, -2, 3], [2.6, -2.2, 3], [0, -4, 3.3]]) disc(c, x + dx * s + 0.6 * s, y + dy * s + 0.8 * s, r * s, dark);
  for (const [dx, dy, r] of [[-2.6, -2, 2.7], [2.6, -2.2, 2.7], [0, -4, 3]]) disc(c, x + dx * s, y + dy * s, r * s, light);
  disc(c, x - 1 * s, y - 5 * s, 1.4 * s, 'rgba(255,255,220,0.25)');
}

export function mushroom(c, x, y, s) {
  c.fillStyle = '#efe6d2'; c.fillRect(x - 0.5 * s, y - 2.2 * s, 1 * s, 2.2 * s);
  c.fillStyle = '#c8392b'; c.beginPath(); c.ellipse(x, y - 2.3 * s, 1.9 * s, 1.2 * s, 0, Math.PI, 0); c.fill();
  disc(c, x - 0.6 * s, y - 2.9 * s, 0.32 * s, '#fff'); disc(c, x + 0.7 * s, y - 2.6 * s, 0.28 * s, '#fff');
}

export function pebble(c, x, y, s, col = '#9c978b') {
  c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(x + 0.6 * s, y + 0.4 * s, 2.4 * s, 1.1 * s, 0, 0, TAU); c.fill();
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y - 0.4 * s, 2.2 * s, 1.3 * s, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.ellipse(x - 0.6 * s, y - 0.9 * s, 1 * s, 0.5 * s, 0, 0, TAU); c.fill();
}

export function log(c, x, y, s) {
  c.fillStyle = 'rgba(20,30,10,0.25)'; c.beginPath(); c.ellipse(x + 1, y + 1, 8 * s, 2 * s, 0.25, 0, TAU); c.fill();
  c.save(); c.translate(x, y); c.rotate(0.25);
  c.fillStyle = '#6b4826'; c.fillRect(-7 * s, -2.4 * s, 14 * s, 2.6 * s);
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(-7 * s, -0.7 * s, 14 * s, 0.9 * s);
  c.fillStyle = '#3f7a2c'; c.fillRect(-3 * s, -2.8 * s, 3.5 * s, 0.9 * s);
  c.fillStyle = '#d6b27a'; c.beginPath(); c.ellipse(7 * s, -1.1 * s, 0.9 * s, 1.35 * s, 0, 0, TAU); c.fill();
  c.restore();
}

export function tuft(c, x, y, s, col, tip) {
  c.strokeStyle = col; c.lineWidth = 0.85 * s;
  c.beginPath();
  c.moveTo(x - 2 * s, y); c.quadraticCurveTo(x - 2.6 * s, y - 2.4 * s, x - 3.4 * s, y - 4 * s);
  c.moveTo(x - 0.6 * s, y); c.quadraticCurveTo(x - 0.8 * s, y - 3 * s, x - 0.5 * s, y - 5.4 * s);
  c.moveTo(x + 0.8 * s, y); c.quadraticCurveTo(x + 1.2 * s, y - 2.6 * s, x + 2.2 * s, y - 4.6 * s);
  c.moveTo(x + 2 * s, y); c.quadraticCurveTo(x + 2.8 * s, y - 1.6 * s, x + 3.8 * s, y - 2.8 * s);
  c.stroke();
  if (tip) { c.strokeStyle = tip; c.lineWidth = 0.6 * s; c.beginPath(); c.moveTo(x - 0.7 * s, y - 3.2 * s); c.lineTo(x - 0.5 * s, y - 5.4 * s); c.stroke(); }
}

export function flower(c, x, y, col) {
  c.strokeStyle = 'rgba(60,110,30,0.8)'; c.lineWidth = 0.5;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 2.4); c.stroke();
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; disc(c, x + Math.cos(a) * 0.9, y - 2.6 + Math.sin(a) * 0.55, 0.65, col); }
  disc(c, x, y - 2.6, 0.45, '#f6d046');
}

export function reed(c, x, y, s) {
  c.strokeStyle = '#4f7d2c'; c.lineWidth = 0.9 * s;
  c.beginPath();
  c.moveTo(x, y); c.lineTo(x - 1.2 * s, y - 9 * s);
  c.moveTo(x + 1.4 * s, y); c.lineTo(x + 2.2 * s, y - 7 * s);
  c.moveTo(x - 0.8 * s, y); c.lineTo(x - 3.4 * s, y - 6 * s);
  c.stroke();
  c.fillStyle = '#6b4523'; c.fillRect(x - 1.9 * s, y - 12 * s, 1.5 * s, 4 * s);
}

// rietkraag met pluimen langs de oever (Babylon): dunne halmen, lange bladeren die overbuigen en zachte pluimen
export function reedbed(c, x, y, s, h) {
  const R = rnd(Math.floor(h * 1e6) + 7); c.lineCap = 'round';
  c.fillStyle = 'rgba(30,38,16,0.22)'; c.beginPath(); c.ellipse(x + 2 * s, y + 0.6 * s, 7 * s, 2.2 * s, 0, 0, TAU); c.fill();
  const L = []; for (let i = 0; i < 9; i++) L.push([(R() - 0.5) * 11, (R() - 0.5) * 3.4, 10 + R() * 8, (R() - 0.5) * 4, R()]); L.sort((a, b) => a[1] - b[1]);
  for (const [dx, dy, t, l, v] of L) {
    const bx = x + dx * s; const by = y + dy * s; const tx = bx + l * s; const ty = by - t * s; c.strokeStyle = v < 0.5 ? '#6f8240' : '#96a054'; c.lineWidth = 0.6 * s; c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx, by - t * 0.6 * s, tx, ty); c.stroke();
    c.lineWidth = 0.75 * s; for (const q of [-1, 1]) { const w = (3 + v * 2.5) * q; c.strokeStyle = q > 0 ? '#5a7034' : '#a9b364'; c.beginPath(); c.moveTo(bx, by - t * 0.15 * s); c.quadraticCurveTo(bx + w * 0.3 * s, by - t * 0.62 * s, bx + w * s, by - t * 0.58 * s); c.stroke(); }
    if (v < 0.75) { c.save(); c.translate(tx, ty - 1.6 * s); c.rotate(l * 0.09 + 0.15); c.fillStyle = v < 0.35 ? '#c9ad7c' : '#e2d0a4'; c.beginPath(); c.ellipse(0, 0, 0.95 * s, 2.9 * s, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,246,220,0.5)'; c.beginPath(); c.ellipse(-0.3 * s, -0.4 * s, 0.35 * s, 1.9 * s, 0, 0, TAU); c.fill(); c.restore(); }
  }
}

// lotus: ronde bladeren op het water en een roze bloem die erboven uitsteekt (meren en vijver bij de Chinezen)
export function lotus(c, x, y, s, bloom) {
  for (const [dx, dy, r] of [[-2.6, 0.7, 2.6], [2.4, -0.4, 3], [0.4, 1.7, 2.2]]) { c.fillStyle = '#3f7a3c'; c.beginPath(); c.ellipse(x + dx * s, y + dy * s, r * s, r * 0.5 * s, 0, 0, TAU); c.fill(); c.fillStyle = '#6ea351'; c.beginPath(); c.ellipse(x + (dx - 0.3) * s, y + (dy - 0.15) * s, r * 0.72 * s, r * 0.33 * s, 0, 0, TAU); c.fill(); disc(c, x + dx * s, y + dy * s, 0.35 * s, '#a9c76a'); }
  if (!bloom) return;
  c.strokeStyle = '#4c7434'; c.lineWidth = 0.6 * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 3.4 * s); c.stroke();
  for (const [a, col] of [[-1.15, '#e0759f'], [1.15, '#e0759f'], [-0.6, '#f09dbd'], [0.6, '#f09dbd'], [0, '#fbd3e0']]) { c.save(); c.translate(x, y - 3.2 * s); c.rotate(a); c.fillStyle = col; c.beginPath(); c.ellipse(0, -1.6 * s, 0.85 * s, 1.9 * s, 0, 0, TAU); c.fill(); c.restore(); }
  disc(c, x, y - 3.5 * s, 0.55 * s, '#f2cf52');
}

export function lily(c, x, y, s, bloom) {
  c.fillStyle = '#4f8f3a'; c.beginPath(); c.ellipse(x, y, 2.8 * s, 1.4 * s, 0, 0.35, TAU - 0.15); c.lineTo(x, y); c.fill();
  if (bloom) { disc(c, x + 0.4 * s, y - 0.6 * s, 0.9 * s, '#f5c6d6'); disc(c, x + 0.4 * s, y - 0.7 * s, 0.4 * s, '#f6d046'); }
}

// ---------- naadloze bodemtexturen (per pixel, één keer bij het opstarten) ----------

function hashP(x, y, p, seed) {
  x = ((x % p) + p) % p; y = ((y % p) + p) % p;
  let h = (x * 374761393 + y * 668265263 + seed * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, p, seed) {
  const xi = Math.floor(x); const yi = Math.floor(y);
  const fx = x - xi; const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
  const a = hashP(xi, yi, p, seed); const b = hashP(xi + 1, yi, p, seed);
  const c = hashP(xi, yi + 1, p, seed); const d = hashP(xi + 1, yi + 1, p, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}
// periodieke ruis: naadloos herhaalbaar over 'size' pixels
function tnoise(x, y, size, seed, oct, cells = 4) {
  let v = 0; let amp = 0.5; let norm = 0; let p = cells;
  for (let i = 0; i < oct; i++) {
    v += amp * vnoise((x / size) * p, (y / size) * p, p, seed + i * 31);
    norm += amp; amp *= 0.5; p *= 2;
  }
  return v / norm;
}

// grijswaardentextuur (128 = neutraal) om met 'overlay' over de bodemkleur te leggen
export function groundTexture(kind, size = 256) {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  const img = c.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      const fine = hashP(x, y, size, 7) - 0.5;
      let v;
      if (kind === 'grass') {
        const n = tnoise(x, y, size, 11, 5, 4);
        const m = tnoise(x, y, size, 21, 3, 16);
        v = 128 + (n - 0.5) * 70 + (m - 0.5) * 46 + fine * 34;
      } else if (kind === 'forest') {
        const n = tnoise(x, y, size, 41, 5, 6);
        v = 124 + (n - 0.5) * 80 + fine * 40;
      } else if (kind === 'dirt') {
        const n = tnoise(x, y, size, 51, 5, 8);
        const m = tnoise(x, y, size, 61, 2, 32);
        v = 128 + (n - 0.5) * 60 + (m > 0.68 ? 26 : m < 0.3 ? -22 : 0) + fine * 30;
      } else if (kind === 'grain') { // fijne materiaalkorrel voor gebouwen
        const n = tnoise(x, y, size, 81, 3, 24);
        v = 128 + (n - 0.5) * 60 + fine * 46;
      } else { // water: zachte golfjes
        const n = tnoise(x, y * 2.5, size, 71, 3, 6);
        const w = Math.sin((y / size) * Math.PI * 2 * 14 + n * 9);
        v = 128 + w * 16 + (n - 0.5) * 30;
      }
      v = Math.max(0, Math.min(255, v));
      d[o] = v; d[o + 1] = v; d[o + 2] = v; d[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  // kleine details die naadloos doorlopen over de randen
  const R = rnd(kind.length * 977 + size);
  const wrap = (fn) => { for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) { c.save(); c.translate(ox, oy); fn(); c.restore(); } };
  if (kind === 'grass') {
    const n = (size * size) / 26;
    const blades = [];
    for (let k = 0; k < n; k++) blades.push([R() * size, R() * size, R(), R()]);
    wrap(() => {
      for (const [x, y, a, b] of blades) {
        c.strokeStyle = a < 0.55 ? 'rgba(0,0,0,0.32)' : 'rgba(255,255,255,0.28)';
        c.lineWidth = 0.8;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + (b - 0.5) * 2.4, y - 2.5 - a * 2.5); c.stroke();
      }
    });
  } else if (kind === 'forest') {
    const leaves = [];
    for (let k = 0; k < (size * size) / 30; k++) leaves.push([R() * size, R() * size, R() * TAU, R()]);
    wrap(() => {
      for (const [x, y, a, b] of leaves) {
        c.fillStyle = b < 0.4 ? 'rgba(0,0,0,0.35)' : b < 0.8 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.4)';
        c.beginPath(); c.ellipse(x, y, 1.9, 0.9, a, 0, TAU); c.fill();
      }
      c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.6;
      for (let k = 0; k < 40; k++) { const [x, y, a] = leaves[k]; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 3); c.stroke(); }
    });
  } else if (kind === 'dirt') {
    const stones = [];
    for (let k = 0; k < (size * size) / 90; k++) stones.push([R() * size, R() * size, 0.6 + R() * 1.4]);
    wrap(() => {
      for (const [x, y, r] of stones) {
        c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(x + 0.4, y + 0.5, r, r * 0.6, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(x, y, r * 0.85, r * 0.5, 0, 0, TAU); c.fill();
      }
    });
  }
  return cv;
}
