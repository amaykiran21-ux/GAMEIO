import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../src/engine.js';
import { bestFold } from '../src/bot.js';

export function play(mode, seed, { think = 90, skill = 0.5, miss = 0, limit = 60 * 60 * 20 } = {}) {
  let r = (seed ^ 0x55aa) | 0;
  const random = () => ((r = Math.imul(r, 1103515245) + 12345 | 0) >>> 0) / 4294967296;
  const g = E.createGame(mode, seed), log = [];
  let next = think;
  while (!g.over && g.tick < limit) {
    E.step(g);
    if (g.over || g.tick < next) continue;
    next = g.tick + Math.round(think * (0.6 + 0.8 * random()));
    const b = bestFold(g, { skill, random });
    let f = b && b.f;
    if (!f && mode === 'daily') f = [180, 0, 180, 400];
    if (!f) continue;
    if (miss) f = f.map((v) => Math.round(v + (random() - 0.5) * miss));
    const t = g.tick;
    if (E.fold(g, ...f)) log.push([t, ...f]);
  }
  return { g, log };
}
const lesson = (spots) => ({ ...E.createGame('lesson', 1), spots: spots.map(([c, x, y], i) => ({ id: i + 1, c, x, y, life: 0, max: 0, born: 0 })), nextId: 99 });

test('two alike mirrored across the crease open a moth', () => {
  const g = lesson([[0, 100, 250], [0, 260, 250]]);
  const r = E.fold(g, 180, 50, 180, 400);
  assert.equal(r.pairs.length, 1); assert.ok(r.pairs[0].perfect);
  assert.equal(g.score, 75); assert.equal(g.spots.length, 0);
});
test('different eyespots clash and break the streak', () => {
  const g = lesson([[0, 100, 250], [1, 260, 250]]);
  g.streak = 5; g.mode = 'night';
  const r = E.fold(g, 180, 50, 180, 400);
  assert.equal(r.clashes.length, 1); assert.equal(g.streak, 0); assert.equal(g.holes.length, 1);
});
test('a moon matches anything; thread mends a hole', () => {
  const g = lesson([[E.MOON, 100, 250], [1, 260, 250], [E.THREAD, 100, 400]]);
  g.holes = [{ x: 262, y: 398, id: 50 }];
  const r = E.fold(g, 180, 50, 180, 400);
  assert.equal(r.pairs[0].species >> 2, E.MOON); assert.equal(g.holes.length, 0); assert.equal(r.mends.length, 1);
});
test('creases that are too short or miss the sheet do nothing', () => {
  const g = lesson([[0, 100, 250]]);
  assert.equal(E.fold(g, 10, 10, 12, 12), null);
  assert.equal(E.fold(g, -50, 0, -50, 400), null);
  assert.equal(E.fold(g, NaN, 0, 5, 400), null);
  assert.equal(g.folds, 0);
});
test('every mode replays to the identical result, and tampering fails', () => {
  for (const mode of E.MODES) for (let s = 1; s < 8; s++) {
    const { g, log } = play(mode, s * 7919, { miss: 8 });
    assert.ok(g.over, mode);
    const again = E.replay(mode, s * 7919, JSON.parse(JSON.stringify(log)), g.tick);
    assert.equal(again.score, g.score); assert.deepEqual(again.hatched, g.hatched);
    assert.equal(E.replay(mode, s * 7919, log, g.tick + 1), null);
    assert.equal(E.replay(mode, s * 7919, log.slice(0, 3), 200), null);
  }
});
test('an idle night ends', () => assert.ok(play('night', 5, { think: 1e9 }).g.over));
test('server copy of the engine is in sync', () => {
  assert.equal(readFileSync(new URL('../supabase/functions/mothfold/engine.js', import.meta.url), 'utf8'),
    readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8'));
});
