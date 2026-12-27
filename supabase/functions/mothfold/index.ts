// The whole Mothfold API: one POST endpoint, { action, ... }.
// Scores are never trusted. The client sends its folds, and this function
// replays them through the same engine to work out the score itself.
// JWT checks are off because players sign in with their own id and secret.
import { createClient } from "jsr:@supabase/supabase-js@2";
// @ts-ignore plain JavaScript, copied from src/engine.js by `npm run sync`
import { dailySeed, MODES, replay, TPS } from "./engine.js";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
class Refused extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

// Names are dealt, never typed, so the public board needs no moderation.
const FIRST = "Dusty Quiet Velvet Silver Hollow Sleepy Amber Lunar Feathered Wandering Crooked Gentle Midnight Tattered Lucky Woolly Drowsy Speckled Restless Paper Copper Misty Humming Marbled Bashful Gilded Plucky Smoky Whispering Moonlit".split(" ");
const SECOND = "Hawkmoth Lantern Cocoon Antenna Bramble Thistle Porchlight Needle Ribbon Foxglove Willow Button Candle Nettle Wingtip Bobbin Sparrow Clover Teacup Drifter Acorn Loom Primrose Chimney Fern Pebble Curtain Marigold Badger Thimble".split(" ");
function dealName() {
  const n = crypto.getRandomValues(new Uint32Array(3));
  return `${FIRST[n[0] % FIRST.length]} ${SECOND[n[1] % SECOND.length]} ${10 + (n[2] % 90)}`;
}
async function sha(text: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const today = () => new Date().toISOString().slice(0, 10);
function must<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error;
  return data;
}

// deno-lint-ignore no-explicit-any
type Body = Record<string, any>;

async function signIn(b: Body): Promise<string> {
  if (!UUID.test(b.player) || typeof b.secret !== "string") throw new Refused("Unknown player", 401);
  const row = must(await db.from("players").select("id, secret_hash").eq("id", b.player).maybeSingle());
  if (!row || row.secret_hash !== await sha(b.secret)) throw new Refused("Unknown player", 401);
  return row.id;
}

const actions: Record<string, (b: Body) => Promise<unknown>> = {
  async register() {
    const secret = crypto.randomUUID() + crypto.randomUUID();
    const row = must(await db.from("players").insert({ secret_hash: await sha(secret), name: dealName() }).select("id, name").single());
    return { player: row!.id, secret, name: row!.name };
  },

  async rename(b) {
    const id = await signIn(b), name = dealName();
    must(await db.from("players").update({ name }).eq("id", id));
    return { name };
  },

  async start(b) {
    if (!MODES.includes(b.mode)) throw new Refused("Unknown mode");
    const player_id = await signIn(b), day = today();
    const since = new Date(Date.now() - 60_000).toISOString();
    const { count, error } = await db.from("runs").select("id", { count: "exact", head: true }).eq("player_id", player_id).gte("started_at", since);
    if (error) throw error;
    if ((count ?? 0) >= 20) throw new Refused("Too many games started, wait a minute", 429);
    const seed = b.mode === "daily" ? dailySeed(day) : crypto.getRandomValues(new Int32Array(1))[0];
    const row = must(await db.from("runs").insert({ player_id, mode: b.mode, day, seed }).select("id").single());
    return { run: row!.id, seed, day };
  },

  async submit(b) {
    const player_id = await signIn(b);
    const { run, log, ticks } = b;
    const ok = UUID.test(run) && Number.isInteger(ticks) && ticks >= 0 && ticks <= TPS * 3600 &&
      Array.isArray(log) && log.length <= 6000 &&
      log.every((e) => Array.isArray(e) && e.length === 5 && e.every((n) => Number.isInteger(n) && Math.abs(n) < 1e6));
    if (!ok) throw new Refused("Malformed run");
    const row = must(await db.from("runs").select("*").eq("id", run).eq("player_id", player_id).maybeSingle());
    if (!row || row.submitted_at) throw new Refused("No open run");
    const elapsed = (Date.now() - Date.parse(row.started_at)) / 1000;
    if (elapsed > 86400) throw new Refused("Run expired");
    if (ticks / TPS > elapsed * 1.02 + 3) throw new Refused("Run is faster than time");
    const g = replay(row.mode, row.seed, log, ticks);
    if (!g) throw new Refused("Run does not replay");
    const saved = must(await db.from("runs").update({
      submitted_at: new Date().toISOString(), score: g.score, moths: g.moths, best_fold: g.bestFold, ticks,
    }).eq("id", run).is("submitted_at", null).select("id"));
    if (!saved!.length) throw new Refused("No open run");
    const board = must(await db.rpc("mothfold_board", { p_mode: row.mode, p_from: row.mode === "daily" ? row.day : weekStart(), p_player: player_id }));
    // deno-lint-ignore no-explicit-any
    return { score: g.score, rank: (board as any[]).find((r) => r.me)?.rank ?? null };
  },

  async board(b) {
    if (!MODES.includes(b.mode)) throw new Refused("Unknown mode");
    const from = b.mode === "daily" ? today() : b.span === "all" ? "2000-01-01" : weekStart();
    return { rows: must(await db.rpc("mothfold_board", { p_mode: b.mode, p_from: from, p_player: UUID.test(b.player) ? b.player : null })) };
  },
};

function weekStart() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // Monday
  return d.toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  try {
    const text = await req.text();
    if (text.length > 400_000) throw new Refused("Too large", 413);
    let b: Body;
    try { b = JSON.parse(text); } catch { throw new Refused("Not JSON"); }
    if (!b || !Object.hasOwn(actions, b.action)) throw new Refused("Unknown action");
    return reply(await actions[b.action](b));
  } catch (e) {
    if (e instanceof Refused) return reply({ error: e.message }, e.status);
    console.error(e);
    return reply({ error: "Something went wrong" }, 500);
  }
});
