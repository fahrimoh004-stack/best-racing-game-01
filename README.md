# Cinder Coast Circuit

[![make.fun competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![make.fun rank](https://make.fun/badge/best-racing-game-20261202-2000/fahrimoh004-stack/best-racing-game-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![make.fun reward](https://make.fun/badge/best-racing-game-20261202-2000/fahrimoh004-stack/best-racing-game-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down arcade racing game built for the [Best Racing Game bounty](https://make.fun/bounty/best-racing-game-20261202-2000) on make.fun. Three laps, four cars, one finish line — and corners that punish braking late.

## Play it

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and open http://localhost:8080). No build step, no network requests: every file the game loads lives under `game/`.

- **Drive:** Arrow keys or WASD to steer and accelerate, Space to brake, R to restart, P to pause, M to mute.
- **Menus:** pick a circuit and a car with the mouse or the arrow keys, then hit START RACE (or Enter).

## What's in the race

- **Three circuits, three shapes to remember:** Ember Oval (fast, one nasty kink), Harbour Hairpins (brake early or kiss the wall), Dune Switchbacks (S-curves all the way home).
- **Three cars that play differently:** the balanced Comet, the straight-line-fast but loose Falcon GT, and the grippy, quick-launching Badger.
- **Three rivals** (Mira, Kito, Sable) with their own cars, skill and nerve, plus a gentle rubber band that keeps the field close for the whole race.
- **A real race:** 3-2-1-GO countdown lights, lap counter, big speed readout, live position, standings with gaps, a minimap, a checkered finish line, and a results table with lap times.
- **Feel:** drift slides that leave tyre marks, dust when you run onto the grass, scrape sparks on the wall, speed-sensitive camera zoom, and a fully synthesised engine hum, skid hiss and finish fanfare (WebAudio, no audio files).

## Layout

- `game/` — the game itself: `index.html` plus `src/` modules with one job each (`config.js` circuits and cars, `track.js` centreline geometry, `cars.js` physics and rival AI, `render.js` canvas drawing and HUD, `input.js`, `audio.js`, `random.js`, `main.js` game flow).
- `screenshots/` — four real renders of the game taken in a browser (menu, mid-race, wheel-to-wheel battle, results).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `serve.ts` — a tiny local static server for play-testing.

## Screenshots

The shots are reproducible: `?shot=start|race|battle|finish&seed=7` sets the game up deterministically (see `shots.json`) and the race is simulated forward at a fixed step with an autopilot driving every car, so each picture shows a real moment of a real race.
