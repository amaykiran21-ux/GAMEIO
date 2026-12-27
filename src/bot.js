// Picks a good crease. Plays the demo on the title screen and the balance tests.
import { contacts, crease } from './engine.js';

export function bestFold(g, { skill = 1, random = Math.random } = {}) {
  const same = [], out = [];
  const s = g.spots;
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++)
    if (s[i].c === s[j].c && s[i].c < 6) same.push([s[i], s[j]]);
  const tryLine = (mx, my, nx, ny) => {
    const l = Math.hypot(nx, ny); if (l < 1) return;
    const dx = -ny / l * 120, dy = nx / l * 120;
    const f = [mx - dx, my - dy, mx + dx, my + dy].map(Math.round);
    const line = crease(...f); if (!line) return;
    const c = contacts(g, line);
    if (!c.pairs.length && !c.mends.length) return;
    const urgency = c.pairs.reduce((u, p) => u + (p.a.max ? 2 - p.a.life / p.a.max - p.b.life / p.b.max : 0), 0);
    out.push({ f, v: c.pairs.length ** 2 + c.mends.length * 2 + urgency - c.clashes.length * 5, n: c.pairs.length, clash: c.clashes.length });
  };
  for (const [a, b] of same) if (random() < skill) tryLine((a.x + b.x) / 2, (a.y + b.y) / 2, b.x - a.x, b.y - a.y);
  out.sort((a, b) => b.v - a.v);
  return out[0] || null;
}
