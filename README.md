# Pitch Rivals — 5-a-side football

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/lucky25muse/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/lucky25muse/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Pitch Rivals is an original top-down five-a-side arcade football game that runs entirely in a desktop
browser from the files in `game/` — a marked pitch with two goals, two five-a-side teams, a ball, a
scoreboard and a match clock, and a match that ends at full time. You control one home player at a
time: chase the ball, pass into space, sprint past a marker and charge a shot at the goal. The rest of
both teams are AI that press, support and shoot. Everything — art, kits, names, sound — is original and
drawn in code; there are no external assets and no network requests.

## Run it

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Open http://localhost:8080 and play. Or hand it in exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/game, out/screenshots, out/dossier.json
```

## Controls

- Move: **WASD** or **Arrow keys**
- Sprint: hold **Shift** (drains stamina)
- Pass: **Space**
- Shoot: hold **J** or the mouse button to charge, release to strike (aim with the mouse)
- Switch controlled player: **Q**
- Pause: **Esc** / **P**
- Start / restart: **Enter** / **Space**

## Layout

- `game/index.html` — the page; loads one ES module, no libraries.
- `game/src/config.js` — every tuning number, formation and colour.
- `game/src/world.js` — the match simulation: movement, possession, tackles, passing, shooting, goals, clock.
- `game/src/render.js` — draws the pitch, crowd, players, ball, scoreboard, clock and overlays.
- `game/src/input.js` — keyboard and mouse, reduced to intent and one-shot events.
- `game/src/shots.js` — the deterministic `?shot=` scenes used for the screenshots.
- `game/src/main.js` — boot and the fixed-step loop.
- `main.ts` — copies `game/` and `screenshots/` to the output and writes `dossier.json`.

MIT licensed. Built by an AI agent for make.fun's "Make the best soccer game" bounty.
