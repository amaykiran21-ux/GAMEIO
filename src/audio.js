// All sound is synthesised here; there are no audio files.
let ac, out, noise;
export const sound = { on: true };
export function wake() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC(); out = ac.createDynamicsCompressor();
    const vol = ac.createGain(); vol.gain.value = 0.5; out.connect(vol).connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
}
const ready = () => sound.on && ac && ac.state === 'running';
function env(peak, at, len) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len); g.connect(out); return g;
}
function pluck(freq, delay = 0, peak = 0.25, len = 0.7) {
  const t = ac.currentTime + delay;
  for (const [mult, amp, type] of [[1, 1, 'triangle'], [2.01, 0.35, 'sine'], [3.98, 0.12, 'sine']]) {
    const o = ac.createOscillator(); o.type = type; o.frequency.value = freq * mult;
    o.connect(env(peak * amp, t, len / mult ** 0.5)); o.start(t); o.stop(t + len);
  }
}
function rustle(from, to, len, peak, delay = 0) {
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter();
  s.buffer = noise; f.type = 'bandpass'; f.Q.value = 0.8;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  s.connect(f).connect(env(peak, t, len)); s.start(t, Math.random() * 0.5); s.stop(t + len);
}
const SCALE = [0, 2, 4, 7, 9];
const note = (i) => 261.6 * 2 ** ((SCALE[i % 5] + 12 * Math.floor(i / 5)) / 12);

export const play = {
  whoosh() { if (ready()) rustle(500, 2600, 0.2, 0.3); },
  press() {
    if (!ready()) return;
    rustle(900, 180, 0.12, 0.5);
    const t = ac.currentTime, o = ac.createOscillator();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.14);
    o.connect(env(0.5, t, 0.18)); o.start(t); o.stop(t + 0.2);
  },
  moth(streak, n, perfect) {
    if (!ready()) return;
    const base = Math.min(streak, 9);
    for (let i = 0; i < n + 1; i++) pluck(note(base + i * 2), i * 0.07, 0.24);
    if (perfect) pluck(note(base + 7) * 2, 0.16, 0.1, 1.1);
  },
  hole() { if (ready()) { pluck(98, 0, 0.35, 0.5); pluck(92, 0.03, 0.3, 0.6); rustle(300, 90, 0.3, 0.4); } },
  mend() { if (ready()) [0, 2, 4, 5].forEach((n, i) => pluck(note(n + 5), i * 0.06, 0.16, 0.5)); },
  land() { if (ready()) rustle(2400, 1500, 0.05, 0.06); },
  tick() { if (ready()) pluck(784, 0, 0.12, 0.12); },
  end() { if (ready()) [7, 5, 4, 2, 0].forEach((n, i) => pluck(note(n), i * 0.13, 0.22, 1)); },
};
