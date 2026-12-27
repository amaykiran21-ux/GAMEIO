// Mothfold rules. Pure and deterministic: the same seed and the same folds
// always give the same score, in the browser and on the server, which replays
// every submitted run. Only + - * / and Math.sqrt touch floats here, because
// Math.sin and friends may differ between JavaScript engines.
// After editing, run `npm run sync` and redeploy the edge function.

export const W = 360, H = 500, R = 23, TPS = 60;
export const MAX_HOLES = 6, DAILY_FOLDS = 12, RUSH_TICKS = 90 * TPS;
export const MOON = 5, THREAD = 6;
export const MODES = ['night', 'rush', 'daily'];
const MATCH = 40, CLASH = 25, PERFECT = 9, MEND = 44;

function rnd(g) {
  let t = (g.r = (g.r + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (g, a) => a[Math.floor(rnd(g) * a.length)];

export function createGame(mode, seed) {
  const g = {
    mode, seed, r: seed | 0, tick: 0, nextId: 1, spots: [], holes: [], score: 0,
    streak: 0, folds: 0, moths: 0, bestFold: 0, penalty: 0, wait: 0, over: false,
    hatched: new Array(24).fill(0), history: [],
  };
  if (mode === 'night') for (let i = 0; i < 6; i++) spawn(g).life += i * 3 * TPS; // so they never all fade at once
  if (mode === 'rush') for (let i = 0; i < 10; i++) spawn(g);
  if (mode === 'daily') for (let i = 0; i < 12; i++) spawn(g);
  return g;
}

export const multiplier = (g) => Math.min(5, 1 + Math.floor(g.streak / 3));
export const rushLeft = (g) => Math.max(0, RUSH_TICKS - g.penalty - g.tick);

const hardness = (g) => g.tick / (TPS * 240); // reaches 1 at dawn
function colours(g) {
  if (g.mode !== 'night') return 5;
  return g.tick < 25 * TPS ? 3 : g.tick < 75 * TPS ? 4 : 5;
}
function lifetime(g) {
  if (g.mode !== 'night') return 0; // never fades
  return Math.floor(TPS * Math.max(4, 17 - 7.5 * hardness(g)));
}
function interval(g) {
  if (g.mode === 'rush') return 14;
  return Math.floor(TPS * Math.max(0.3, 1.55 - 0.85 * hardness(g)));
}

function free(g, x, y) {
  const m = R + 5;
  if (x < m || y < m || x > W - m || y > H - m) return false;
  for (const s of g.spots) {
    const dx = s.x - x, dy = s.y - y;
    if (dx * dx + dy * dy < 54 * 54) return false;
  }
  for (const h of g.holes) {
    const dx = h.x - x, dy = h.y - y;
    if (dx * dx + dy * dy < 38 * 38) return false;
  }
  return true;
}

// Mirror line between two points, as a point and a unit normal.
function bisector(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.sqrt(dx * dx + dy * dy);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, nx: dx / l, ny: dy / l };
}
export function mirror(line, p) {
  const d = (p.x - line.x) * line.nx + (p.y - line.y) * line.ny;
  return { x: p.x - 2 * d * line.nx, y: p.y - 2 * d * line.ny, d };
}

function chooseColour(g) {
  const n = colours(g), count = new Array(n).fill(0);
  for (const s of g.spots) if (s.c < n) count[s.c]++;
  const odd = [];
  for (let i = 0; i < n; i++) if (count[i] % 2) odd.push(i);
  // Lean towards completing pairs, so lone eyespots rarely stay stranded.
  return odd.length && rnd(g) < 0.62 ? pick(g, odd) : Math.floor(rnd(g) * n);
}

function spawn(g) {
  let c = chooseColour(g);
  const roll = rnd(g);
  if (roll < 0.045 && !g.spots.some((s) => s.c === MOON)) c = MOON;
  else if (g.mode === 'night' && g.holes.length && roll > 0.9 && !g.spots.some((s) => s.c === THREAD)) c = THREAD;

  let at = null;
  // Often hide a second pair on a crease that already works: this is what
  // makes big multi-moth folds possible for players who look for symmetry.
  if (c < MOON && rnd(g) < 0.6) {
    const lines = [], mates = g.spots.filter((s) => s.c === c);
    for (let i = 0; i < g.spots.length; i++)
      for (let j = i + 1; j < g.spots.length; j++)
        if (g.spots[i].c === g.spots[j].c && g.spots[i].c < MOON) lines.push([g.spots[i], g.spots[j]]);
    for (let k = 0; k < 6 && lines.length && mates.length && !at; k++) {
      const l = pick(g, lines), m = pick(g, mates);
      if (l[0] === m || l[1] === m) continue;
      const p = mirror(bisector(l[0], l[1]), m);
      if (free(g, p.x, p.y)) at = p;
    }
  }
  for (let k = 0; k < 30 && !at; k++) {
    const x = 28 + rnd(g) * (W - 56), y = 28 + rnd(g) * (H - 56);
    if (free(g, x, y)) at = { x, y };
  }
  if (!at) return null;
  const max = c === THREAD ? 11 * TPS : lifetime(g);
  const s = { id: g.nextId++, c, x: at.x, y: at.y, life: max, max, born: g.tick };
  g.spots.push(s);
  return s;
}

function addHole(g, x, y, ev) {
  if (g.mode !== 'night') return;
  g.holes.push({ x, y, id: g.nextId++ });
  if (ev) ev.push({ t: 'hole', x, y });
  if (g.holes.length >= MAX_HOLES) g.over = true;
}

/** Advance one 1/60 s tick. Returns what happened, for effects. */
export function step(g) {
  const ev = [];
  if (g.over || g.mode === 'lesson') return ev;
  g.tick++;
  if (g.mode === 'daily') return ev;
  if (g.mode === 'night') {
    for (const s of g.spots) s.life--;
    const dead = g.spots.filter((s) => s.life <= 0);
    if (dead.length) {
      g.spots = g.spots.filter((s) => s.life > 0);
      for (const s of dead) {
        if (g.over) break;
        if (s.c !== THREAD && s.c !== MOON) addHole(g, s.x, s.y, ev);
      }
    }
  } else if (rushLeft(g) <= 0) g.over = true;
  if (g.over) return ev;
  const cap = g.mode === 'rush' ? 11 : 15, few = g.mode === 'night' && g.spots.length < 5;
  g.wait += few ? 5 : 1;
  if (g.wait >= interval(g)) {
    g.wait = 0;
    if (g.spots.length < cap) { const s = spawn(g); if (s) ev.push({ t: 'spawn', s }); }
  }
  return ev;
}

/** Crease from two points, or null when it is too short or misses the sheet. */
export function crease(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l = Math.sqrt(dx * dx + dy * dy);
  if (!(l >= 24)) return null;
  const line = { x: x1, y: y1, nx: -dy / l, ny: dx / l };
  let pos = false, neg = false;
  for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) {
    const d = (x - x1) * line.nx + (y - y1) * line.ny;
    if (d > 4) pos = true;
    if (d < -4) neg = true;
  }
  return pos && neg ? line : null;
}

const alike = (a, b) => a.c === b.c || a.c === MOON || b.c === MOON;

/** What a crease would press together. Also drives the live preview. */
export function contacts(g, line) {
  const touch = [], pairs = [], clashes = [], mends = [], used = new Set();
  const m = g.spots.map((s) => mirror(line, s));
  for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) {
    if (m[i].d * m[j].d >= 0) continue;
    const a = g.spots[i], b = g.spots[j];
    if (a.c === THREAD || b.c === THREAD) continue;
    const dx = m[i].x - b.x, dy = m[i].y - b.y, dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < MATCH) touch.push({ a, b, dist });
  }
  touch.sort((p, q) => p.dist - q.dist || p.a.id - q.a.id || p.b.id - q.b.id);
  for (const t of touch) if (alike(t.a, t.b) && !used.has(t.a.id) && !used.has(t.b.id)) {
    used.add(t.a.id); used.add(t.b.id);
    pairs.push({ ...t, perfect: t.dist < PERFECT });
  }
  for (const t of touch) if (!alike(t.a, t.b) && t.dist < CLASH && !used.has(t.a.id) && !used.has(t.b.id)) {
    used.add(t.a.id); used.add(t.b.id);
    clashes.push(t);
  }
  for (let i = 0; i < m.length; i++) {
    if (g.spots[i].c !== THREAD) continue;
    let best = null;
    for (const h of g.holes) {
      const dx = m[i].x - h.x, dy = m[i].y - h.y, dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < MEND && !mends.some((q) => q.hole === h) && (!best || dist < best.dist)) best = { spot: g.spots[i], hole: h, dist };
    }
    if (best) mends.push(best);
  }
  return { pairs, clashes, mends };
}

/** Species index 0-23: colour * 4 + how the moth was opened. */
export function speciesOf(pair, n) {
  const c = pair.a.c === MOON || pair.b.c === MOON ? MOON : pair.a.c;
  return c * 4 + (n >= 3 ? 3 : n === 2 ? 2 : pair.perfect ? 1 : 0);
}

/** Fold the sheet. Coordinates are whole numbers so that a replay is exact. */
export function fold(g, x1, y1, x2, y2) {
  if (g.over) return null;
  const line = crease(x1, y1, x2, y2);
  if (!line) return null;
  const { pairs, clashes, mends } = contacts(g, line);
  const n = pairs.length, gone = new Set(), ev = [], mult = multiplier(g);
  g.folds++;
  let points = 0;
  for (const p of pairs) {
    gone.add(p.a.id); gone.add(p.b.id);
    p.species = speciesOf(p, n);
    g.hatched[p.species]++;
    if (p.perfect) points += 25;
  }
  points = (points + 50 * n * n) * mult;
  for (const c of clashes) { gone.add(c.a.id); gone.add(c.b.id); }
  for (const q of mends) { gone.add(q.spot.id); g.holes = g.holes.filter((h) => h !== q.hole); points += 50; }
  g.spots = g.spots.filter((s) => !gone.has(s.id));
  // Three moths at once stir up enough silk to darn the oldest hole.
  let gift = null;
  if (n >= 3 && g.holes.length) gift = g.holes.shift();
  for (const c of clashes) {
    if (g.over) break;
    addHole(g, (c.a.x + mirror(line, c.b).x) / 2, (c.a.y + mirror(line, c.b).y) / 2, ev);
    if (g.mode === 'rush') g.penalty += 3 * TPS;
  }
  g.streak = n && !clashes.length ? g.streak + 1 : mends.length && !clashes.length ? g.streak : 0;
  g.moths += n;
  g.score += points;
  g.bestFold = Math.max(g.bestFold, n);
  if (g.mode === 'daily') {
    g.history.push(clashes.length ? -1 : n);
    if (g.folds >= DAILY_FOLDS) g.over = true;
    else for (let k = 0; k < 14 && g.spots.length < 12; k++) spawn(g);
  }
  return { line, pairs, clashes, mends, gift, points, mult, ev };
}

/** Rebuild a finished run from its log of [tick, x1, y1, x2, y2] entries. */
export function replay(mode, seed, log, endTick) {
  const g = createGame(mode, seed);
  for (const [t, x1, y1, x2, y2] of log) {
    while (g.tick < t && !g.over) step(g);
    if (g.tick !== t || !fold(g, x1, y1, x2, y2)) return null;
  }
  while (g.tick < endTick && !g.over) step(g);
  return g.over && g.tick === endTick ? g : null;
}

/** Everyone gets the same daily sheet. `day` is a UTC date, YYYY-MM-DD. */
export function dailySeed(day) {
  let h = 2166136261;
  for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 16777619);
  return h | 0;
}
