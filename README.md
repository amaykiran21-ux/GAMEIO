# Mothfold

An arcade puzzle game for the browser. A lamplit cloth sheet hangs in a garden at night and moths leave their eyespots on it. Swipe a crease across the sheet at any angle: it folds like a mirror, and two alike that land on each other open into a moth. Let different ones touch, or let one fade, and the sheet gets a hole.

| Mode | Length | Rules |
| --- | --- | --- |
| Night watch | About 2 to 6 minutes, no upper limit | Eyespots fade faster as the night goes on. Six holes end it. |
| Lamp rush | 90 seconds | Nothing fades. A mismatch costs 3 seconds. |
| Daily sheet | 12 folds, untimed | Same starting sheet for everyone, resets at midnight UTC. |

There are 24 moths to collect, found by colour and by how you opened them.

## Run it

No build step and no dependencies: it is plain HTML, CSS and JavaScript modules.

```bash
npm start
```

```bash
npm test
```

To host it, serve this folder from any static host. On GitHub Pages: Settings, Pages, deploy from branch `main`, folder `/ (root)`.

## How it fits together

- `src/engine.js`: the rules. Pure and deterministic, no drawing.
- `src/render.js`, `src/moths.js`, `src/audio.js`: all art and sound, made in code.
- `src/main.js`: loop, input, lessons and screens. `src/bot.js` plays the title screen.
- `src/net.js`: calls the backend. The game still plays when it is unreachable.
- `supabase/`: the database migration and the `mothfold` edge function.

### Leaderboard

The browser never sends a score. It asks the server for a seed, then sends back its folds, and the edge function replays them through the same engine to work out the score. The tables are closed to browsers. Player names are dealt at random, never typed, so the public board needs no moderation. This stops invented scores, but not a bot that really plays the game well.

After changing `src/engine.js`, run `npm run sync` and redeploy the function, or new runs will fail to verify:

```bash
supabase functions deploy mothfold --no-verify-jwt
```

## Licences

Fonts are Bagel Fat One and Hanken Grotesk, both under the SIL Open Font License (see `fonts/`).
