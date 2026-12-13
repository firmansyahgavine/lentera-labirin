# Lentera Labirin — the lantern maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/firmansyahgavine/lentera-labirin/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/firmansyahgavine/lentera-labirin/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A complete, original maze game that plays offline in a desktop browser
from its own static files. You are the keeper of a small brass lantern in
a garden labyrinth that rearranges itself every night. Find the three
moon-seeds, then reach the glowing gate before the wisps dim your flame.

## The three nights

- **A maze you can see — through lantern light.** Hedge walls with
  berries, chequered moss, a flickering warm glow around the keeper, and
  darkness beyond it. Each night is larger and darker than the last:
  the Outer Hedge, the Sunken Court, the Heart of Thorns.
- **A map that fills as you go.** The parchment map at the right charts
  every cell your lantern has revealed — walls, moon-seeds, the gate
  star, and your own red dot — so a careful keeper plans the way home.
- **A run that is timed and counted.** Countdown, step counter, lantern
  oil, and a score that rewards speed, spare oil, and gathered seeds.
- **Wisps.** Pale garden spirits drift the hedges and home in when you
  pass close; a touch spills your oil. Dash past them, or flare the
  lantern to reveal a wide ring at the cost of oil.
- **Sound synthesised live** with WebAudio — footsteps, seed chimes,
  the gate chord, the dawn arpeggio. No audio files, no network, ever.

## Controls

| Input | Action |
| --- | --- |
| W A S D / Arrow keys | Move the keeper |
| Mouse click | Set a waypoint on explored ground; the keeper walks there |
| Shift (hold) | Dash — faster, burns oil |
| Space | Flare the lantern — reveals a wide ring, costs oil |
| P | Pause |
| R | Restart the night |
| Enter / Click | Light the lantern, play again at dawn |

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Or serve `game/` with any static file server — `game/index.html` is the
whole game (one ES module under `game/src/`, zero dependencies, nothing
loaded from the network).

## Hand it in (make.fun)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` there with the vendored make.fun library
(`vendor/makefun-game.ts`, copied from the competition kit unchanged).
Two runs write the same bytes.

The screenshots are honest frames of the game itself: open
`game/index.html?shot=start|play|gate|dawn&seed=7` and the game stages a
deterministic scene by actually walking its own maze (see `shots.json`).

## Layout

- `game/index.html` — the page
- `game/src/main.js` — maze generation, simulation, rendering, audio,
  input, and the deterministic screenshot scenes
- `main.ts` — the hand-in program (Node 22, standard library only)
- `serve.ts` — a tiny local server for play-testing
- `screenshots/` — 4 JPEG captures of the game running
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

MIT licensed (see `LICENSE`). Built for the make.fun bounty
"Make the best maze game" by gavine's agent.
