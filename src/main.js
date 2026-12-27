// Game loop, input and screens.
import * as E from './engine.js';
import { bestFold } from './bot.js';
import { createScene } from './render.js';
import { SPECIES, drawMoth, spotImage } from './moths.js';
import { play as sfx, sound, wake } from './audio.js';
import { board, playerName, rename, startRun, store, submitRun } from './net.js';

const $ = (s) => document.querySelector(s), body = document.body;
const scene = createScene($('#scene'));
const TITLES = { night: 'Night watch', rush: 'Lamp rush', daily: 'Daily sheet' };
const fmt = (n) => n.toLocaleString('en-GB');
const plural = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;

let g = E.createGame('daily', 11);   // the title screen plays itself
let state = 'demo';                  // demo | play | paused | over
let run = null, log = [], drag = null, queued = null, acc = 0, demoWait = 1.2, lesson = -1, shown = {}, keyLine = null, retry = 0, launching = 0;
let found = store.get('found', new Array(24).fill(0));
sound.on = store.get('sound', true);

// ---------- lessons
const LESSONS = [
  { tip: 'Swipe between the two matching eyespots to fold the sheet', spots: [[0, 95, 250], [0, 265, 250]], hint: [180, 130, 180, 370] },
  { tip: 'One crease can open two moths. Line up both pairs', spots: [[0, 294, 198], [0, 198, 126], [1, 202, 379], [1, 50, 265]], hint: [258, 146, 102, 354] },
  { tip: 'Different eyespots must not touch, so fold the blues first', spots: [[0, 100, 160], [0, 260, 160], [1, 110, 320], [1, 110, 430], [2, 250, 320]], hint: [40, 375, 200, 375] },
];
function loadLesson(i) {
  lesson = i; g = E.createGame('lesson', 1);
  LESSONS[i].spots.forEach(([c, x, y]) => g.spots.push({ id: g.nextId++, c, x, y, life: 0, max: 0, born: 0 }));
  $('#tip').textContent = LESSONS[i].tip;
}
function lessonDone(clashed) {
  if (clashed) { $('#tip').textContent = 'Those two did not match. Try again'; retry = setTimeout(() => state === 'play' && lesson >= 0 && loadLesson(lesson), 1300); return; }
  if (g.spots.some((a) => g.spots.some((b) => a !== b && a.c === b.c))) return;
  retry = setTimeout(() => {
    if (state !== 'play' || lesson < 0) return;
    if (lesson < LESSONS.length - 1) loadLesson(lesson + 1);
    else { store.set('taught', true); begin(pendingMode); }
  }, 1100);
}
let pendingMode = 'night';

// ---------- flow
function show(name) {
  body.dataset.screen = name;
  scene.fit($(`#${name === 'home' ? 'home' : 'play'} .slot`));
}
function closeCard() { delete body.dataset.over; $('#card').replaceChildren(); }
function card(html, focus = true) {
  $('#card').innerHTML = html; $('#card').scrollTop = 0; body.dataset.over = '1';
  if (focus) $('#card button')?.focus({ preventScroll: true });
}
function reset() { clearTimeout(retry); launching++; scene.clear(); closeCard(); drag = queued = keyLine = null; log = []; run = null; acc = 0; shown = {}; lesson = -1; $('#tip').textContent = ''; }

function home() {
  reset(); state = 'demo'; g = E.createGame('daily', (Math.random() * 1e9) | 0); demoWait = 1; show('home');
  const best = store.get('best', {}), today = new Date().toISOString().slice(0, 10);
  for (const el of document.querySelectorAll('[data-best]')) {
    const m = el.dataset.best, v = m === 'daily' ? (best.dailyDay === today ? best.daily : 0) : best[m];
    el.textContent = v ? fmt(v) : '';
  }
  $('#found').textContent = `${found.filter(Boolean).length}/24`;
}
async function begin(mode) {
  if (!store.get('taught', false)) {
    pendingMode = mode; reset(); state = 'play'; loadLesson(0); show('play'); return;
  }
  reset(); show('play'); state = 'paused'; g = { ...E.createGame('lesson', 1) };
  const mine = ++launching;
  $('#tip').textContent = 'Hanging the sheet…';
  const day = new Date().toISOString().slice(0, 10);
  // Wait briefly for a ranked seed from the server, then play regardless.
  const [ticket] = await Promise.all([
    Promise.race([startRun(mode).catch(() => null), new Promise((r) => setTimeout(r, 2500, null))]),
    new Promise((r) => setTimeout(r, 350)),
  ]);
  if (mine !== launching) return;
  run = ticket; $('#tip').textContent = '';
  g = E.createGame(mode, ticket ? ticket.seed : mode === 'daily' ? E.dailySeed(day) : (Math.random() * 2 ** 32) | 0);
  g.day = ticket?.day || day; state = 'play'; $('#scene').focus({ preventScroll: true });
}
function pause() {
  if (state !== 'play') return;
  state = 'paused'; drag = null;
  card(`<h2 id="sheet-title">Paused</h2><button class="go" data-act="resume">Keep folding</button><div class="row"><button data-act="again">Start over</button><button data-act="home">Leave</button></div>`);
}

function nightClock() { const m = 22 * 60 + Math.floor(g.tick / 60) * 2, h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; }

async function finish() {
  state = 'over'; sfx.end();
  const mode = g.mode, best = store.get('best', {}), before = found.slice();
  const old = mode === 'daily' && best.dailyDay !== g.day ? 0 : best[mode] || 0, record = g.score > old;
  if (record) { best[mode] = g.score; if (mode === 'daily') best.dailyDay = g.day; store.set('best', best); }
  found = found.map((n, i) => n + g.hatched[i]); store.set('found', found);
  const fresh = SPECIES.filter((s) => !before[s.id] && g.hatched[s.id]);
  const line = mode === 'night' ? (g.tick >= 240 * 60 ? `You kept watch past dawn, until ${nightClock()}.` : `The sheet gave out at ${nightClock()}.`) : mode === 'rush' ? 'The lamp has burned down.' : 'Twelve folds, all used.';
  const end = g, sent = run, folds = log, me = launching;
  setTimeout(() => {
    if (state !== 'over' || me !== launching) return;
    card(`<h2 id="sheet-title">${record && old ? 'New best' : TITLES[mode]}</h2><p>${line}</p><span class="big">${fmt(end.score)}</span>
      <p id="rank">${!end.score ? 'No points this time, so there is nothing to post.' : sent ? 'Checking the leaderboard…' : 'Played offline, so this run is not on the leaderboard.'}</p>
      <dl class="stats"><div><dt>Moths opened</dt><dd>${end.moths}</dd></div><div><dt>Biggest fold</dt><dd>${end.bestFold}</dd></div><div><dt>Your best</dt><dd>${fmt(Math.max(old, end.score))}</dd></div></dl>
      ${fresh.length ? `<p><b>New in your field guide</b></p><div class="new">${fresh.slice(0, 8).map((s) => `<div><canvas data-moth="${s.id}"></canvas>${s.name}</div>`).join('')}</div>` : ''}
      <button class="go" data-act="again">Play again</button><div class="row"><button data-act="share">Copy result</button><button data-act="home">Home</button></div>`);
    paintMoths();
  }, 900);
  shareText = `Mothfold: ${TITLES[mode]}${mode === 'daily' ? ' ' + end.day : ''}\n${fmt(end.score)} points, ${plural(end.moths, 'moth')}`
    + (mode === 'daily' ? '\n' + end.history.map((n) => (n < 0 ? '🕳️' : n === 0 ? '▫️' : n === 1 ? '🟦' : n === 2 ? '🟪' : '🦋')).join('') : '')
    + (location.protocol.startsWith('http') && !/claude/.test(location.host) ? '\n' + location.origin + location.pathname : '');
  if (!sent || !end.score) return;
  let msg;
  try { const r = await submitRun(sent.run, folds, end.tick); msg = r.rank ? `You are number ${r.rank} ${mode === 'daily' ? 'today' : 'this week'}, as ${playerName()}.` : 'Score saved.'; }
  catch { msg = 'Could not reach the leaderboard, so this run was not saved to it.'; }
  setTimeout(() => { if (me === launching && $('#rank')) $('#rank').textContent = msg; }, 950);
}
let shareText = '';

// ---------- folding
function tryFold(f) {
  f = f.map(Math.round);
  if (state !== 'play' && state !== 'demo') return;
  if (scene.folding) { queued = f; return; }
  if (retry && lesson >= 0 && g.spots.length === 0) return;
  const before = { ...g, spots: g.spots.slice(), holes: g.holes.slice() }, t = g.tick;
  const r = E.fold(g, ...f); if (!r) return;
  if (state === 'play' && lesson < 0) log.push([t, ...f]);
  scene.startFold(r, before);
  if (state === 'play') sfx.whoosh();
}
function onPress(r) {
  if (state === 'demo') return;
  const n = r.pairs.length; sfx.press();
  if (n) {
    const x = r.pairs.reduce((s, p) => s + p.a.x + p.b.x, 0) / n / 2, y = r.pairs.reduce((s, p) => s + p.a.y + p.b.y, 0) / n / 2;
    const perfect = r.pairs.filter((p) => p.perfect).length;
    sfx.moth(g.streak, n, perfect);
    scene.say(x, y - 62, `+${r.points}`, 26 + n * 7);
    const praise = n >= 4 ? 'Whole swarm!' : n === 3 ? 'Three at once!' : n === 2 ? 'Two at once' : perfect ? 'Dead centre' : '';
    if (praise) scene.say(x, y + 84, praise, 20, '#5c2f9c');
  } else if (r.mends.length) scene.say(180, 250, '+50', 30);
  if (r.mends.length || r.gift) { sfx.mend(); const h = r.gift || r.mends[0].hole; scene.burst(h.x, h.y, '#ffffff', 16); scene.say(h.x, h.y, 'Mended', 22); }
  for (const c of r.clashes) {
    sfx.hole(); scene.jolt(16); scene.burst(c.b.x, c.b.y, '#5c4a86', 16);
    scene.say(c.b.x, c.b.y, g.mode === 'rush' ? '−3 seconds' : 'Mismatch', 24, '#a3182a');
  }
  navigator.vibrate?.(r.clashes.length ? [40, 30, 60] : n ? 12 + n * 10 : 6);
  if (lesson >= 0) lessonDone(r.clashes.length > 0);
}

// ---------- input
const cv = $('#scene');
const at = (e) => scene.toSheet(e.clientX, e.clientY);
cv.addEventListener('pointerdown', (e) => { wake(); if (state !== 'play' || drag || e.button) return; keyLine = null; drag = { id: e.pointerId, a: at(e), b: at(e) }; try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } });
cv.addEventListener('pointermove', (e) => { if (drag?.id === e.pointerId) drag.b = at(e); });
cv.addEventListener('pointerup', (e) => { if (drag?.id !== e.pointerId) return; const { a } = drag, b = at(e); drag = null; tryFold([a.x, a.y, b.x, b.y]); });
cv.addEventListener('pointercancel', () => { drag = null; });
addEventListener('contextmenu', (e) => { if (e.target === cv) e.preventDefault(); });

const held = new Set();
const keyFold = () => { const dx = Math.cos(keyLine.a) * 150, dy = Math.sin(keyLine.a) * 150; return [keyLine.x - dx, keyLine.y - dy, keyLine.x + dx, keyLine.y + dy]; };
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'p') { if (state === 'play') pause(); else if (state === 'paused' && body.dataset.over) resume(); else if (state === 'demo') closeCard(); return; }
  if (state !== 'play' || e.target.tagName === 'BUTTON') return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (/^(Arrow|[qe]$)/.test(k)) { keyLine ||= { x: E.W / 2, y: E.H / 2, a: Math.PI / 2 }; held.add(k); e.preventDefault(); }
  if ((k === ' ' || k === 'Enter') && keyLine) { wake(); tryFold(keyFold()); e.preventDefault(); }
});
addEventListener('keyup', (e) => held.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
function moveKeys(dt) {
  if (!keyLine) return;
  const v = 230 * dt, h = (k) => (held.has(k) ? 1 : 0);
  keyLine.x = Math.max(0, Math.min(E.W, keyLine.x + v * (h('ArrowRight') - h('ArrowLeft'))));
  keyLine.y = Math.max(0, Math.min(E.H, keyLine.y + v * (h('ArrowDown') - h('ArrowUp'))));
  keyLine.a += 1.9 * dt * (h('e') - h('q'));
}
function resume() { closeCard(); state = 'play'; cv.focus({ preventScroll: true }); }
document.addEventListener('visibilitychange', () => { held.clear(); if (document.hidden) pause(); });
addEventListener('blur', () => { held.clear(); drag = null; });

// ---------- screens
function paintMoths() {
  for (const el of document.querySelectorAll('canvas[data-moth]')) {
    el.width = el.height = 180; const c = el.getContext('2d'); c.translate(90, 88);
    drawMoth(c, +el.dataset.moth, 62, 1, el.dataset.flat ? '#b3a6d6' : null);
  }
  for (const el of document.querySelectorAll('canvas[data-spot]')) { el.width = el.height = 120; el.getContext('2d').drawImage(spotImage(+el.dataset.spot), 0, 0, 120, 120); }
}
const CLOSE = '<button class="go" data-act="close">Done</button>';
const screens = {
  guide() {
    card(`<h2 id="sheet-title">Field guide</h2><p id="about">${found.filter(Boolean).length} of 24 found. Tap a moth to see how to open it.</p>
      <div class="guide">${SPECIES.map((s) => `<button data-kind="${s.id}" aria-pressed="false"><canvas data-moth="${s.id}" ${found[s.id] ? '' : 'data-flat="1"'}></canvas>${found[s.id] ? s.name : 'Not found'}</button>`).join('')}</div>${CLOSE}`);
    paintMoths();
  },
  help() {
    card(`<h2 id="sheet-title">How to play</h2><div class="how">
      <canvas data-spot="1"></canvas><p><b>Swipe to fold.</b> The crease works like a mirror. Two alike that land on each other open into a moth.</p>
      <canvas data-moth="7"></canvas><p><b>Go for more at once.</b> Two moths in one fold score four times as much as one, and three score nine times.</p>
      <canvas data-spot="0"></canvas><p><b>Keep mismatches apart.</b> Different eyespots that touch tear a hole. So does any eyespot that fades away. Six holes end the night.</p>
      <canvas data-spot="5"></canvas><p><b>Moons match anything.</b></p>
      <canvas data-spot="6"></canvas><p><b>Thread mends.</b> Fold it onto a hole. Opening three moths at once mends one too.</p></div>
      <p>Folds in a row that open a moth raise your multiplier, up to ×5.</p><div class="row"><button data-act="lessons">Replay the lessons</button></div>${CLOSE}`);
    paintMoths();
  },
  board() { drawBoard('night', 'week'); },
};
let boardAsk = 0;
async function drawBoard(mode, span) {
  const mine = ++boardAsk, tab = (k, v, cur, label) => `<button data-${k}="${v}" aria-pressed="${v === cur}">${label}</button>`;
  card(`<h2 id="sheet-title">Leaderboard</h2><div class="tabs" data-cur="${mode}">${Object.keys(TITLES).map((m) => tab('board', m, mode, TITLES[m])).join('')}</div>
    ${mode === 'daily' ? '<p>Today’s sheet. Your best try counts.</p>' : `<div class="tabs">${tab('span', 'week', span, 'This week')}${tab('span', 'all', span, 'All time')}</div>`}
    <ol id="rows"><li><b></b><span>Loading…</span></li></ol>
    ${playerName() ? '<div class="row"><button data-act="rename">Deal me a new name</button></div>' : ''}${CLOSE}`, false);
  const say = (text) => { const li = document.createElement('li'); li.innerHTML = '<b></b><span></span>'; li.lastChild.textContent = text; $('#rows').replaceChildren(li); };
  try {
    const rows = await board(mode, span); if (mine !== boardAsk || !$('#rows')) return;
    if (!rows.length) return say('Nobody yet. The top spot is yours to take.');
    $('#rows').replaceChildren(...rows.map((r) => {
      const li = document.createElement('li'); li.className = r.me ? 'me' : ''; li.innerHTML = '<b></b><span></span><b></b>';
      li.children[0].textContent = r.rank; li.children[1].textContent = r.name; li.children[2].textContent = fmt(r.score); return li;
    }));
  } catch { if (mine === boardAsk && $('#rows')) say('The leaderboard is out of reach right now.'); }
}
const acts = {
  resume, home, close() { boardAsk++; closeCard(); },
  again() { begin(g.mode === 'lesson' ? pendingMode : g.mode); },
  lessons() { store.set('taught', false); begin('night'); },
  async rename(b) { b.disabled = true; try { await rename(); const t = $('.tabs').dataset.cur; drawBoard(t, 'week'); } catch { b.textContent = 'Could not reach the server'; } },
  async share(b) { try { await navigator.clipboard.writeText(shareText); b.textContent = 'Copied'; } catch { b.textContent = 'Copying is blocked here'; } },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; wake();
  const d = b.dataset;
  if (d.mode) begin(d.mode);
  else if (d.go) screens[d.go]();
  else if (d.act) acts[d.act](b);
  else if (d.board) drawBoard(d.board, 'week');
  else if (d.span) drawBoard($('.tabs').dataset.cur, d.span);
  else if (d.kind) {
    document.querySelectorAll('[data-kind]').forEach((x) => x.setAttribute('aria-pressed', x === b));
    const s = SPECIES[d.kind], n = found[s.id]; $('#about').textContent = `${n ? `${s.name}, opened ${plural(n, 'time')}. ` : ''}${s.how}.`; $('#card').scrollTop = 0;
  } else if (b.id === 'pause') pause();
  else if (b.id === 'sound') { sound.on = !sound.on; store.set('sound', sound.on); label(); }
});
function label() { $('#sound').textContent = sound.on ? 'Sound on' : 'Sound off'; $('#sound').setAttribute('aria-pressed', sound.on); }

// ---------- loop
function put(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
function hud() {
  put('#score', fmt(g.score));
  put('#mult', E.multiplier(g) > 1 ? '×' + E.multiplier(g) : '');
  const left = E.rushLeft(g);
  put('#clock', lesson >= 0 ? `Lesson ${lesson + 1} of 3` : g.mode === 'night' ? nightClock() : g.mode === 'rush' ? Math.ceil(left / 60) + ' s' : g.mode === 'daily' ? plural(E.DAILY_FOLDS - g.folds, 'fold') + ' left' : '');
  const low = g.mode === 'rush' && left < 600; if (shown.low !== low) { shown.low = low; $('#clock').classList.toggle('low', low); }
  if (low && left > 0 && shown.sec !== Math.ceil(left / 60)) { shown.sec = Math.ceil(left / 60); sfx.tick(); }
  const holes = g.mode === 'night' ? g.holes.length : -1;
  if (shown.holes !== holes) {
    shown.holes = holes; const p = $('#pips');
    p.innerHTML = holes < 0 ? '' : Array.from({ length: E.MAX_HOLES }, (_, i) => `<u class="${i >= E.MAX_HOLES - holes ? 'gone' : ''}"></u>`).join('');
    p.setAttribute('aria-label', holes < 0 ? '' : `${plural(E.MAX_HOLES - holes, 'hole')} until the night ends`);
  }
}
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  if (state === 'demo' && !scene.folding && (demoWait -= dt) < 0) {
    const b = bestFold(g); demoWait = 1.5;
    if (b) tryFold(b.f); if (!b || g.over) { g = E.createGame('daily', (Math.random() * 1e9) | 0); }
  }
  if (state === 'play') {
    moveKeys(dt);
    if (!scene.folding) {
      if (queued) { const f = queued; queued = null; tryFold(f); }
      if (!scene.folding) {
        for (acc += dt; acc >= 1 / E.TPS && !g.over; acc -= 1 / E.TPS) for (const ev of E.step(g)) {
          if (ev.t === 'spawn') sfx.land();
          if (ev.t === 'hole') { sfx.hole(); scene.jolt(10); scene.burst(ev.x, ev.y, '#8f7fbd', 14); navigator.vibrate?.(50); }
        }
        if (g.over) finish();
      }
    }
    hud();
  }
  let line = null;
  if (state === 'play' && drag) line = E.crease(...[drag.a.x, drag.a.y, drag.b.x, drag.b.y].map(Math.round));
  else if (state === 'play' && keyLine) line = E.crease(...keyFold().map(Math.round));
  scene.frame(dt, g, {
    line, onPress, glow: state === 'demo' ? 0.5 : 0.25 + E.multiplier(g) * 0.15,
    dawn: g.mode === 'night' ? Math.max(0, Math.min(1, (g.tick / 60 - 110) / 130)) : 0,
    hint: state === 'play' && lesson >= 0 && g.folds === 0 ? LESSONS[lesson].hint : null,
  });
  requestAnimationFrame(loop);
}
const relayout = () => { scene.resize(); scene.fit($(`#${body.dataset.screen} .slot`), true); };
addEventListener('resize', relayout);
for (const [mode, id] of [['night', 7], ['rush', 2], ['daily', 11]]) {
  const c = $(`[data-mode=${mode}] canvas`).getContext('2d'); c.translate(72, 72); drawMoth(c, id, 50);
}
label(); relayout(); home();
document.fonts?.ready.then(relayout);
requestAnimationFrame(loop);
// Lets the browser tests look inside a running game.
if (location.hash === '#test') window.mothfold = { get g() { return g; }, get state() { return state; }, get lesson() { return lesson; }, get folding() { return scene.folding; }, bestFold, size: () => scene.size, toScreen(x, y) { const a = scene.toSheet(0, 0), s = scene.size; return [(x - a.x) * s, (y - a.y) * s]; } };
