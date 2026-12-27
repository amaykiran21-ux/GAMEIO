// Everything drawn from code: eyespots, moths and the species list.
export const INKS = [
  { name: 'red', main: '#d8392b', deep: '#7c1220', pale: '#ffc2a3' },
  { name: 'blue', main: '#2f63d6', deep: '#132a73', pale: '#b5dcff' },
  { name: 'amber', main: '#f2a51d', deep: '#8a4300', pale: '#fff0b0' },
  { name: 'green', main: '#4f9e3d', deep: '#16482a', pale: '#dcf5a6' },
  { name: 'pink', main: '#dd4f9b', deep: '#701a55', pale: '#ffd3e6' },
  { name: 'moon', main: '#8d86ad', deep: '#2f2a4d', pale: '#ffffff' },
];
const HOW = [
  (k) => `Open a pair ${k}`, (k) => `Open a pair ${k} with a dead-centre fold`,
  (k) => `Open a pair ${k} and one more in the same fold`, (k) => `Open a pair ${k} in a fold of three or more`,
];
const NAMES = [
  'Cinderhem', 'Red Ledger', 'Furnace Twin', 'Ember Regent',
  'Inkhollow', 'Blue Plumbline', 'Harbour Twin', 'Deepwater Regent',
  'Toastwing', 'Brass Plumb', 'Marmalade Twin', 'Honeylamp Regent',
  'Mosspocket', 'Green Meridian', 'Orchard Twin', 'Fernveil Regent',
  'Blushcap', 'Pink Meridian', 'Sherbet Twin', 'Peony Regent',
  'Moonmilk', 'Pale Compass', 'Tidepull Twin', 'Eclipse Regent',
];
export const SPECIES = NAMES.map((name, i) => ({
  id: i, name, colour: i >> 2, tier: i & 3,
  how: HOW[i & 3](i >> 2 === 5 ? 'using a moon' : `of ${INKS[i >> 2].name}s`),
}));

const TAU = Math.PI * 2;
const disc = (c, x, y, r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };

/** An eyespot of radius 1 at the origin. Each colour has its own pattern too. */
export function drawSpot(c, k) {
  if (k === 6) return drawThread(c);
  const i = INKS[k];
  // Powdery scalloped rim
  c.fillStyle = i.deep; c.beginPath();
  for (let a = 0; a <= 40; a++) {
    const t = a / 40 * TAU, r = 0.96 + 0.045 * Math.cos(t * 10);
    c.lineTo(Math.cos(t) * r, Math.sin(t) * r);
  }
  c.fill();
  disc(c, 0, 0, 0.84, i.main);
  if (k === 0) { disc(c, 0, 0, 0.56, i.pale); disc(c, 0, 0, 0.4, i.deep); }
  if (k === 1) {
    c.strokeStyle = i.pale; c.lineWidth = 0.13; c.beginPath(); c.arc(0, 0, 0.58, 0, TAU); c.stroke();
    c.beginPath(); c.arc(0, 0, 0.3, 0, TAU); c.stroke(); disc(c, 0, 0, 0.12, i.deep);
  }
  if (k === 2) {
    c.fillStyle = i.deep; c.beginPath();
    for (let a = 0; a < 16; a++) { const r = a % 2 ? 0.27 : 0.66, t = a / 16 * TAU; c.lineTo(Math.cos(t) * r, Math.sin(t) * r); }
    c.fill(); disc(c, 0, 0, 0.17, i.pale);
  }
  if (k === 3) { disc(c, 0, 0, 0.6, i.deep); disc(c, 0.2, -0.12, 0.46, i.pale); disc(c, 0.32, -0.19, 0.3, i.main); }
  if (k === 4) {
    for (let a = 0; a < 5; a++) { const t = a / 5 * TAU - Math.PI / 2; disc(c, Math.cos(t) * 0.45, Math.sin(t) * 0.45, 0.2, i.pale); }
    disc(c, 0, 0, 0.22, i.deep);
  }
  if (k === 5) {
    disc(c, 0, 0, 0.84, i.deep); disc(c, 0, 0, 0.66, '#f4f0ff');
    disc(c, -0.2, -0.16, 0.14, '#cfc7e8'); disc(c, 0.24, 0.1, 0.19, '#cfc7e8'); disc(c, -0.1, 0.34, 0.1, '#cfc7e8');
  }
  c.fillStyle = 'rgba(255,255,255,.55)';
  c.beginPath(); c.ellipse(-0.42, -0.5, 0.2, 0.1, -0.8, 0, TAU); c.fill();
}

function drawThread(c) {
  c.fillStyle = '#5f4a86';
  c.beginPath(); c.roundRect(-0.62, -0.9, 1.24, 0.3, 0.1); c.roundRect(-0.62, 0.6, 1.24, 0.3, 0.1); c.fill();
  c.fillStyle = '#fffaf0'; c.fillRect(-0.48, -0.62, 0.96, 1.24);
  c.strokeStyle = '#a99bd0'; c.lineWidth = 0.07;
  for (let y = -0.5; y < 0.62; y += 0.19) { c.beginPath(); c.moveTo(-0.48, y + 0.06); c.lineTo(0.48, y - 0.06); c.stroke(); }
  c.strokeStyle = '#5f4a86'; c.lineWidth = 0.1; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0.4, 0.4); c.quadraticCurveTo(1.05, 0.3, 0.9, -0.55); c.stroke();
}

const spots = new Map();
/** Cached eyespot picture, so a busy sheet stays cheap to draw. */
export function spotImage(k) {
  if (!spots.has(k)) {
    const el = document.createElement('canvas'); el.width = el.height = 160;
    const c = el.getContext('2d'); c.translate(80, 80); c.scale(74, 74); drawSpot(c, k); spots.set(k, el);
  }
  return spots.get(k);
}

// Right-hand wings per tier, in units where the wingspan is about 2.
const FORE = [
  'M.04-.12C.2-.62.62-.78.9-.62C1.02-.4.9-.06.62.04C.4.1.18.08.04.04Z',
  'M.04-.14C.24-.5.7-.98 1.16-.92C1.12-.6.96-.14.62.02C.4.1.18.08.04.04Z',
  'M.04-.14C.2-.72.66-.94 1.04-.8C.98-.66 1.1-.56 1-.42C1.04-.26.86-.12.66.02C.4.1.18.08.04.04Z',
  'M.04-.16C.26-.7.8-1.06 1.24-.86C1.02-.74 1.06-.4.84-.16C.66.06.3.1.04.04Z',
];
const HIND = [
  'M.04.0C.3.02.66.06.72.3C.7.6.4.7.2.56C.1.44.04.24.04.0Z',
  'M.04.0C.3.02.74.0.78.26C.72.62.42.74.22.6C.1.44.04.24.04.0Z',
  'M.04.0C.3.02.8.02.84.26C.74.36.8.46.68.52C.62.7.5.62.42.76C.3.72.2.66.16.56C.08.4.04.24.04.0Z',
  'M.04.0C.34.0.8.04.78.34C.72.56.6.62.62.9C.64 1.12.8 1.2.74 1.34C.54 1.36.42 1.1.4.86C.36.68.2.62.14.5C.06.34.04.2.04.0Z',
];
let paths;
const P = () => paths || (paths = { f: FORE.map((d) => new Path2D(d)), h: HIND.map((d) => new Path2D(d)) });

/** A moth facing up at the origin. `open` 0..1 is how far the wings are spread. */
export function drawMoth(c, species, size, open = 1, flat = null) {
  const s = SPECIES[species], ink = INKS[s.colour], p = P(), t = s.tier;
  c.save(); c.scale(size, size); c.lineJoin = 'round';
  for (const side of [-1, 1]) {
    c.save(); c.scale(side * Math.max(0.06, open), 1);
    if (flat) { c.fillStyle = flat; c.fill(p.h[t]); c.fill(p.f[t]); c.restore(); continue; }
    c.lineWidth = 0.05; c.strokeStyle = ink.deep;
    c.fillStyle = ink.pale; c.fill(p.h[t]);
    c.save(); c.clip(p.h[t]);
    c.fillStyle = ink.main; c.beginPath(); c.arc(0.05, 0.02, 0.44, 0, TAU); c.fill();
    c.restore(); c.stroke(p.h[t]);
    if (t >= 2) c.drawImage(spotImage(s.colour), 0.35, 0.2, 0.24, 0.24);
    c.fillStyle = ink.main; c.fill(p.f[t]);
    c.save(); c.clip(p.f[t]);
    c.strokeStyle = ink.pale; c.lineWidth = 0.09; c.beginPath(); c.arc(0, 0, 1.02, -1.5, 0.4); c.stroke();
    c.strokeStyle = ink.deep; c.lineWidth = 0.06; c.beginPath(); c.arc(0, 0, 0.3, -1.6, 0.6); c.stroke();
    if (t === 3) { c.lineWidth = 0.05; c.strokeStyle = ink.pale; c.beginPath(); c.arc(0, 0, 0.84, -1.5, 0.4); c.stroke(); }
    c.restore();
    c.strokeStyle = ink.deep; c.lineWidth = 0.05; c.stroke(p.f[t]);
    c.drawImage(spotImage(s.colour), 0.45, -0.58, 0.34, 0.34);
    c.restore();
  }
  c.strokeStyle = c.fillStyle = flat || ink.deep; c.lineWidth = 0.035; c.lineCap = 'round';
  for (const side of [-1, 1]) {
    c.beginPath(); c.moveTo(side * 0.04, -0.3); c.quadraticCurveTo(side * 0.1, -0.56, side * 0.3, -0.66); c.stroke();
    for (let k = 1; k < 5; k++) {
      const x = side * (0.05 + k * 0.05), y = -0.36 - k * 0.065;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + side * 0.09, y + 0.05); c.stroke();
    }
  }
  c.beginPath(); c.ellipse(0, 0.12, 0.095, 0.36, 0, 0, TAU); c.fill();
  c.beginPath(); c.arc(0, -0.27, 0.095, 0, TAU); c.fill();
  if (!flat) {
    c.fillStyle = ink.pale; c.beginPath(); c.ellipse(0, -0.12, 0.13, 0.13, 0, 0, TAU); c.fill();
    c.strokeStyle = ink.main; c.lineWidth = 0.04;
    for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(-0.07, 0.12 + k * 0.11); c.lineTo(0.07, 0.12 + k * 0.11); c.stroke(); }
  }
  c.restore();
}
