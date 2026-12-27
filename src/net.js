// Talks to the Supabase edge function. The game never waits on it for long:
// if it is unreachable, runs simply stay off the leaderboard.
const API = 'https://teqtbnjeyvpwoxelmbey.supabase.co/functions/v1/mothfold';

export const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('mothfold.' + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('mothfold.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
async function call(body, ms = 8000) {
  const res = await fetch(API, {
    method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(ms),
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error || 'Server error'), { status: res.status });
  return data;
}
let me = store.get('player', null), signing;
export const playerName = () => me?.name;
async function player() {
  if (me) return me;
  signing ||= call({ action: 'register' }).finally(() => { signing = null; });
  me = await signing; store.set('player', me);
  return me;
}
async function signed(body, ms) {
  const p = await player();
  try { return await call({ ...body, player: p.player, secret: p.secret }, ms); }
  catch (e) {
    if (e.status === 401) { me = null; store.set('player', null); }
    throw e;
  }
}
export const startRun = (mode) => signed({ action: 'start', mode }, 5000);
export const submitRun = (run, log, ticks) => signed({ action: 'submit', run, log, ticks }, 15000);
export const board = async (mode, span) => (await call({ action: 'board', mode, span, player: me?.player })).rows;
export async function rename() {
  const { name } = await signed({ action: 'rename' });
  me = { ...me, name }; store.set('player', me);
  return name;
}
