// Canvas scene: the garden, the hanging sheet, the fold, and the moths.
import { W, H, R, THREAD, MOON, mirror, contacts } from './engine.js';
import { INKS, drawMoth, spotImage } from './moths.js';

const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => 1 - (1 - t) ** 3;
const FRONT = '#ebe6f8', BACK = '#c9c1e2';
const CLOSE = 0.15, HOLD = 0.07, OPEN = 0.2;
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function createScene(canvas) {
  const c = canvas.getContext('2d');
  let vw = 0, vh = 0, dpr = 1, garden, cloth;
  const rect = { x: 0, y: 0, s: 0 }, target = { x: 0, y: 0, s: 1 };
  let moths = [], dust = [], texts = [], shake = 0, anim = null, glow = 0.4, time = 0;
  const bugs = Array.from({ length: 16 }, () => ({ x: Math.random(), y: Math.random(), p: Math.random() * 9 }));

  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1); vw = innerWidth; vh = innerHeight;
    canvas.width = vw * dpr; canvas.height = vh * dpr;
    paintGarden(); rect.s = 0;
  }
  function paintGarden() {
    garden = document.createElement('canvas'); garden.width = canvas.width; garden.height = canvas.height;
    const g = garden.getContext('2d'); g.scale(dpr, dpr);
    const sky = g.createLinearGradient(0, 0, 0, vh);
    sky.addColorStop(0, '#0c3440'); sky.addColorStop(0.6, '#14535a'); sky.addColorStop(1, '#1d6a62');
    g.fillStyle = sky; g.fillRect(0, 0, vw, vh);
    let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#cfeee0';
    for (let i = 0; i < 50; i++) { g.globalAlpha = 0.15 + r() * 0.5; g.fillRect(r() * vw, r() * vh * 0.55, 1.6, 1.6); }
    g.globalAlpha = 1;
    // Hedges, then leaning foxgloves and grass
    for (const [y, col, amp] of [[0.7, '#114a50', 46], [0.82, '#0d3d44', 34]]) {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, vh);
      for (let x = 0; x <= vw + 40; x += 40) g.quadraticCurveTo(x - 20, vh * y - amp * (0.4 + r()), x, vh * y);
      g.lineTo(vw, vh); g.fill();
    }
    for (let x = 12; x < vw; x += 34 + r() * 60) {
      const top = vh - 70 - r() * 130, lean = (r() - 0.5) * 40;
      g.strokeStyle = '#0a2f36'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, vh); g.quadraticCurveTo(x, (vh + top) / 2, x + lean, top); g.stroke();
      g.fillStyle = r() > 0.5 ? '#2a6f78' : '#6a4a80';
      for (let k = 0; k < 7; k++) {
        const t = k / 9, bx = x + lean * (1 - t) ** 2, by = top + k * 11, d = k % 2 ? 1 : -1;
        g.beginPath(); g.ellipse(bx + d * (3 + k * 0.7), by, 2.5 + k * 0.6, 4 + k * 0.7, -d * 0.5, 0, TAU); g.fill();
      }
    }
    g.strokeStyle = '#08282e'; g.lineCap = 'round';
    for (let x = 0; x < vw; x += 7) {
      const h = 18 + r() * 46; g.lineWidth = 2 + r() * 2;
      g.beginPath(); g.moveTo(x, vh + 4); g.quadraticCurveTo(x, vh - h / 2, x + (r() - 0.5) * 26, vh - h); g.stroke();
    }
    // Cloth texture: woven threads and a stitched hem
    cloth = document.createElement('canvas'); cloth.width = W * 2; cloth.height = H * 2;
    const k = cloth.getContext('2d'); k.scale(2, 2);
    const lit = k.createRadialGradient(W / 2, H * 0.36, 20, W / 2, H * 0.4, 330);
    lit.addColorStop(0, '#fdfbff'); lit.addColorStop(0.55, FRONT); lit.addColorStop(1, '#c8bfe6');
    k.fillStyle = lit; k.fillRect(0, 0, W, H);
    k.lineWidth = 0.5; k.strokeStyle = 'rgba(92,74,150,.10)'; k.beginPath();
    for (let x = 0; x < W; x += 4) { k.moveTo(x, 0); k.lineTo(x, H); }
    for (let y = 0; y < H; y += 4) { k.moveTo(0, y); k.lineTo(W, y); }
    k.stroke();
    k.strokeStyle = 'rgba(95,74,134,.5)'; k.lineWidth = 1.4; k.setLineDash([7, 5]); k.strokeRect(8, 8, W - 16, H - 16);
  }
  /** Fit the sheet inside a DOM element, so the layout lives in CSS. */
  function fit(el, now) {
    const b = el.getBoundingClientRect(), s = Math.min(b.width / W, b.height / H);
    target.s = s; target.x = b.left + (b.width - W * s) / 2; target.y = b.top + (b.height - H * s) / 2;
    if (now || !rect.s) Object.assign(rect, target);
  }
  const toSheet = (x, y) => ({ x: (x - rect.x) / rect.s, y: (y - rect.y) / rect.s });

  // ---------- sheet contents
  function drawSpots(g, a = 1, back = false) {
    for (const h of g.holes) hole(h.x, h.y, h.id);
    for (const s of g.spots) {
      const age = (g.tick - s.born) / 12, pop = g.mode === 'daily' || s.born === 0 ? 1 : ease(clamp(age));
      const left = s.max ? Math.min(1, s.life / s.max) : 1;
      let x = s.x, r = R * (0.6 + 0.4 * pop);
      c.globalAlpha = a * pop;
      if (s.max && !back) {
        // Powder ring: shrinks onto the eyespot as it fades
        c.fillStyle = s.c === THREAD ? '#a99bd0' : INKS[s.c].main; c.globalAlpha = a * pop * 0.22;
        c.beginPath(); c.arc(x, s.y, R + 15 * left, 0, TAU); c.fill();
        c.globalAlpha = a * pop;
        if (left < 0.3) { x += Math.sin(g.tick * 0.9 + s.id) * 1.6 * (1 - left / 0.3); c.globalAlpha *= 0.55 + 0.45 * Math.abs(Math.sin(g.tick * 0.12)); }
      }
      const d = r * 160 / 74; c.drawImage(spotImage(s.c), x - d / 2, s.y - d / 2, d, d);
    }
    c.globalAlpha = 1;
  }
  function hole(x, y, id) {
    c.beginPath();
    for (let i = 0; i <= 18; i++) {
      const t = i / 18 * TAU, r = 15 + 3 * Math.sin(t * 3 + id) + 2.4 * Math.sin(t * 5 + id * 2);
      c.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r);
    }
    c.fillStyle = '#114a50'; c.fill(); c.strokeStyle = '#8f7fbd'; c.lineWidth = 2; c.stroke();
    c.lineWidth = 0.9; c.beginPath();
    for (let i = 0; i < 9; i++) { const t = i / 9 * TAU + id; c.moveTo(x + Math.cos(t) * 16, y + Math.sin(t) * 16); c.lineTo(x + Math.cos(t + 0.3) * 9, y + Math.sin(t + 0.3) * 9); }
    c.stroke();
  }
  function half(line, sign) { // clip path for one side of the crease
    const ux = -line.ny, uy = line.nx, L = 1400, n = sign * L;
    c.beginPath(); c.moveTo(line.x - ux * L, line.y - uy * L); c.lineTo(line.x + ux * L, line.y + uy * L);
    c.lineTo(line.x + ux * L + line.nx * n, line.y + uy * L + line.ny * n); c.lineTo(line.x - ux * L + line.nx * n, line.y - uy * L + line.ny * n);
    c.closePath();
  }
  const flapSide = (line) => ((W / 2 - line.x) * line.nx + (H / 2 - line.y) * line.ny > 0 ? -1 : 1);

  function sheet(g) {
    if (!anim) { c.drawImage(cloth, 0, 0, W, H); drawSpots(g); return; }
    const { line, t } = anim, side = flapSide(line);
    const k = t < CLOSE ? ease(t / CLOSE) : t < CLOSE + HOLD ? 1 : 1 - ease(clamp((t - CLOSE - HOLD) / OPEN));
    const shown = t < CLOSE + HOLD * 0.5 ? anim.before : g;
    c.save(); half(line, -side); c.clip(); c.drawImage(cloth, 0, 0, W, H); drawSpots(shown);
    // Shadow the flap throws on the half that stays
    const sh = c.createLinearGradient(line.x, line.y, line.x - side * line.nx * 130, line.y - side * line.ny * 130);
    sh.addColorStop(0, `rgba(40,24,90,${0.42 * k})`); sh.addColorStop(1, 'rgba(40,24,90,0)');
    c.fillStyle = sh; c.fillRect(0, 0, W, H); c.restore();
    const sx = Math.cos(k * Math.PI), a = Math.atan2(line.ny, line.nx), lift = 1 + 0.07 * Math.sin(k * Math.PI);
    c.save(); c.translate(line.x, line.y); c.rotate(a); c.scale(Math.abs(sx) < 0.02 ? 0.02 : sx, lift); c.rotate(-a); c.translate(-line.x, -line.y);
    half(line, side); c.clip();
    if (sx > 0) { c.drawImage(cloth, 0, 0, W, H); drawSpots(shown); c.fillStyle = `rgba(60,40,110,${0.3 * (1 - sx)})`; c.fillRect(0, 0, W, H); }
    else {
      c.fillStyle = BACK; c.fillRect(0, 0, W, H); drawSpots(shown, 0.22, true);
      c.strokeStyle = 'rgba(95,74,134,.45)'; c.lineWidth = 1.4; c.setLineDash([7, 5]); c.strokeRect(8, 8, W - 16, H - 16); c.setLineDash([]);
      c.fillStyle = `rgba(255,255,255,${0.35 * (1 + sx)})`; c.fillRect(0, 0, W, H);
    }
    c.restore();
  }

  function preview(g, line, exact) {
    const ux = -line.ny, uy = line.nx, side = flapSide(line);
    c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    c.save(); half(line, side); c.clip(); c.fillStyle = 'rgba(70,44,130,.13)'; c.fillRect(0, 0, W, H); c.restore();
    c.strokeStyle = '#4a2f7d'; c.lineWidth = 2.6; c.setLineDash([10, 7]);
    c.beginPath(); c.moveTo(line.x - ux * 900, line.y - uy * 900); c.lineTo(line.x + ux * 900, line.y + uy * 900); c.stroke(); c.setLineDash([]);
    const got = contacts(g, line), d0 = R * 160 / 74;
    for (const s of g.spots) {
      const m = mirror(line, s); if (m.d * side <= 0) continue;
      c.globalAlpha = 0.42; c.save(); c.translate(m.x, m.y); c.drawImage(spotImage(s.c), -d0 / 2, -d0 / 2, d0, d0); c.restore();
    }
    c.globalAlpha = 1;
    for (const p of got.pairs) for (const q of [p.a, p.b]) {
      c.strokeStyle = p.perfect ? '#fff' : '#4a2f7d'; c.lineWidth = p.perfect ? 7 : 3.5;
      c.beginPath(); c.arc(q.x, q.y, R + 6, 0, TAU); c.stroke();
      if (p.perfect) { c.strokeStyle = '#4a2f7d'; c.lineWidth = 3.5; c.beginPath(); c.arc(q.x, q.y, R + 6, 0, TAU); c.stroke(); }
    }
    for (const q of got.mends) { c.strokeStyle = '#4a2f7d'; c.lineWidth = 3.5; c.beginPath(); c.arc(q.hole.x, q.hole.y, R + 4, 0, TAU); c.stroke(); }
    c.lineCap = 'round';
    for (const p of got.clashes) for (const q of [p.a, p.b]) for (const [w, col] of [[11, '#fff'], [6, '#24103f']]) {
      c.strokeStyle = col; c.lineWidth = w; c.beginPath();
      c.moveTo(q.x - 15, q.y - 15); c.lineTo(q.x + 15, q.y + 15); c.moveTo(q.x + 15, q.y - 15); c.lineTo(q.x - 15, q.y + 15); c.stroke();
    }
    c.lineCap = 'butt'; c.restore();
    return got.pairs.length;
  }

  // ---------- effects
  function startFold(result, before) {
    anim = { line: result.line, t: 0, before, result, pressed: false };
  }
  function burst(x, y, col, n) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 40 + Math.random() * 190; dust.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1 + Math.random() * 3.4, col, t: 0, d: 0.4 + Math.random() * 0.5 }); }
  }
  function say(x, y, text, size = 26, col = '#2a1552') { texts.push({ x: clamp(x, 60, W - 60), y: clamp(y, 40, H - 30), text, size, col, t: 0 }); }
  function release(line, pair) {
    const p = mirror(line, pair.a), x = ((pair.a.x + pair.b.x) / 2), y = ((pair.a.y + pair.b.y) / 2);
    let turn = Math.atan2(-line.ny, -line.nx); if (Math.abs(turn) > Math.PI / 2) turn += Math.PI; // body lies on the crease
    moths.push({ x, y, turn: Math.atan2(Math.sin(turn), Math.cos(turn)), species: pair.species, t: 0, sway: Math.random() * 9, dir: Math.random() < 0.5 ? -1 : 1, size: 40 + (pair.species & 3) * 7 });
    const col = INKS[pair.a.c === MOON ? pair.b.c : pair.a.c].main;
    burst(pair.b.x, pair.b.y, col, 9); burst(p.d ? pair.a.x : x, pair.a.y, col, 9);
  }

  function frame(dt, g, opts = {}) {
    time += dt;
    const f = 1 - Math.exp(-dt * 11);
    for (const k of ['x', 'y', 's']) rect[k] += (target[k] - rect[k]) * f;
    glow += ((opts.glow ?? 0.4) - glow) * (1 - Math.exp(-dt * 4));
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.drawImage(garden, 0, 0, vw, vh);
    if (opts.dawn) { // the sky warms as the night runs out
      const d = c.createLinearGradient(0, 0, 0, vh);
      d.addColorStop(0, `rgba(116,130,190,${0.45 * opts.dawn})`); d.addColorStop(0.75, `rgba(255,152,128,${0.62 * opts.dawn})`); d.addColorStop(1, `rgba(255,205,150,${0.3 * opts.dawn})`);
      c.fillStyle = d; c.fillRect(0, 0, vw, vh);
    }
    const mx = rect.x + W * rect.s / 2, my = rect.y + H * rect.s * 0.42, gr = H * rect.s * (0.86 + 0.2 * glow);
    const halo = c.createRadialGradient(mx, my, 10, mx, my, gr);
    halo.addColorStop(0, `rgba(226,214,255,${0.45 + 0.4 * glow})`); halo.addColorStop(0.55, `rgba(190,180,250,${0.16 + 0.22 * glow})`); halo.addColorStop(1, 'rgba(180,170,250,0)');
    c.fillStyle = halo; c.fillRect(0, 0, vw, vh);
    c.fillStyle = '#e9ffe9';
    for (const b of bugs) {
      const x = (b.x + Math.sin(time * 0.13 + b.p) * 0.05) * vw, y = (b.y + Math.sin(time * 0.19 + b.p * 2) * 0.05) * vh;
      c.globalAlpha = 0.2 + 0.3 * Math.sin(time * 1.4 + b.p) ** 2; c.beginPath(); c.arc(x, y, 1.9, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;

    shake *= Math.exp(-dt * 12);
    const q = calm.matches ? 0 : shake;
    c.save(); c.translate(rect.x + (Math.random() - 0.5) * q, rect.y + (Math.random() - 0.5) * q); c.scale(rect.s, rect.s);
    // Washing line, pegs, soft drop shadow
    c.strokeStyle = '#e4d6ff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-1200, -46); c.quadraticCurveTo(W / 2, 30, W + 1200, -46); c.stroke();
    if (!anim) { c.shadowColor = 'rgba(6,20,40,.5)'; c.shadowBlur = 30 * dpr; c.shadowOffsetY = 12 * dpr; c.fillStyle = FRONT; c.fillRect(0, 0, W, H); c.shadowColor = 'transparent'; }
    if (anim) {
      anim.t += dt * (calm.matches ? 1.8 : 1);
      if (!anim.pressed && anim.t >= CLOSE) {
        anim.pressed = true; shake = 5 + anim.result.pairs.length * 4;
        for (const p of anim.result.pairs) release(anim.line, p);
        opts.onPress?.(anim.result);
      }
      if (anim.t >= CLOSE + HOLD + OPEN) anim = null;
    }
    sheet(g);
    for (const x of [42, W - 42]) { c.fillStyle = '#f2a51d'; c.beginPath(); c.roundRect(x - 6, -14, 12, 30, 4); c.fill(); c.fillStyle = '#8a4300'; c.fillRect(x - 6, -1, 12, 3); }
    if (opts.line && !anim) preview(g, opts.line);
    if (opts.hint && !anim && !opts.line) hint(opts.hint);

    dust = dust.filter((p) => (p.t += dt) < p.d);
    for (const p of dust) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy = p.vy * 0.94 + 60 * dt; c.globalAlpha = 1 - p.t / p.d; c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    moths = moths.filter((m) => (m.t += dt) < 2.4);
    for (const m of moths) {
      // Wings unfold with the sheet, the moth rests a beat, then flies up into the dark
      const born = clamp(m.t / 0.3), fly = clamp((m.t - 0.5) / 1.9), e = fly * fly;
      const x = m.x + m.dir * Math.sin(fly * 5 + m.sway * 0.1) * 60 * fly, y = m.y - e * 760;
      const flap = m.t < 0.3 ? ease(born) : m.t < 0.5 ? 1 : 0.55 + 0.45 * Math.cos((m.t - 0.5) * 26);
      c.save(); c.translate(x, y); c.rotate(m.turn * (1 - clamp(fly * 3))); c.globalAlpha = clamp((2.4 - m.t) * 3);
      drawMoth(c, m.species, m.size * (0.5 + 0.5 * ease(born)), flap); c.restore();
    }
    c.textAlign = 'center'; c.lineJoin = 'round';
    texts = texts.filter((t) => (t.t += dt) < 1);
    for (const t of texts) {
      const p = Math.min(1, t.t / 0.14); c.globalAlpha = clamp((1 - t.t) * 3);
      c.font = `${t.size * (0.6 + 0.4 * ease(p))}px "Bagel Fat One", sans-serif`;
      c.strokeStyle = '#fff'; c.lineWidth = 7; c.strokeText(t.text, t.x, t.y - 26 * ease(t.t)); c.fillStyle = t.col; c.fillText(t.text, t.x, t.y - 26 * ease(t.t));
    }
    c.restore(); c.globalAlpha = 1;
  }
  function hint([x1, y1, x2, y2]) { // a fingertip showing the swipe
    const t = (time % 1.8) / 1.8, k = ease(clamp(t * 1.5)), x = x1 + (x2 - x1) * k, y = y1 + (y2 - y1) * k;
    c.globalAlpha = clamp((1 - t) * 5); c.strokeStyle = '#4a2f7d'; c.lineWidth = 4; c.setLineDash([10, 8]);
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#4a2f7d'; c.beginPath(); c.arc(x, y, 15, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill(); c.globalAlpha = 1;
  }
  return {
    resize, fit, toSheet, frame, startFold, say, burst,
    jolt(n) { shake = Math.max(shake, n); },
    clear() { anim = null; moths = []; dust = []; texts = []; },
    get folding() { return !!anim; }, get size() { return rect.s; },
  };
}
