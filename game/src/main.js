// Cinder Coast Circuit — the game itself: menu, countdown, race, results.
// One fixed-step loop (1/60 s) drives physics; rendering follows the camera.
// ?shot=start|race|battle|finish&seed=N sets the game up deterministically
// for a screenshot: the race is simulated forward with an autopilot driving
// the player's car, so the picture shows a real moment of a real race.

import { TRACKS, CARS, RIVALS, RACE, WORLD } from './config.js';
import { buildTrack } from './track.js';
import { makeRng, pickSeed } from './random.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { makeCar, stepCar, separateCars, makeAiDriver, driveAi, CAR_LENGTH } from './cars.js';

const params = new URLSearchParams(window.location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || '0') || pickSeed();
const rng = makeRng(SEED);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();
const renderer = createRenderer(canvas);
renderer.resize();
window.addEventListener('resize', renderer.resize);

const PLAYER_NAME = 'You';

const state = {
  phase: 'menu',
  menu: {
    tracks: TRACKS,
    cars: CARS,
    trackIndex: 0,
    carIndex: 0,
    trackButtons: [],
    carButtons: [],
    startButton: null,
  },
  track: null,
  cars: [],
  drivers: [],
  names: [],
  raceTime: 0,
  countdown: 0,
  countdownText: '3',
  countdownStep: -1,
  position: 4,
  standings: [],
  message: '',
  messageUntil: 0,
  particles: [],
  results: null,
  resultsAt: 0,
  zoom: 0.62,
  finishedCount: 0,
  lastPosition: 4,
};

function gridSpot(track, slot) {
  // Staggered grid just behind the start line: two rows, alternating sides.
  const back = 14 + Math.floor(slot / 2) * 16;
  const side = slot % 2 === 0 ? -1 : 1;
  const index = (track.count - back + track.count) % track.count;
  const p = track.samples[index];
  const h = track.heading[index];
  const nx = -Math.sin(h);
  const ny = Math.cos(h);
  const lat = side * (track.width / 4 - 6);
  return {
    x: p[0] + nx * lat,
    y: p[1] + ny * lat,
    heading: h,
    sample: index,
    progress: (index - track.count) * track.step,
  };
}

function startRace() {
  const trackDef = TRACKS[state.menu.trackIndex];
  const track = buildTrack(trackDef);
  const playerSpec = CARS[state.menu.carIndex];
  const cars = [];
  const drivers = [];
  const names = [PLAYER_NAME];
  const spot0 = gridSpot(track, 0);
  const player = makeCar(playerSpec, spot0.x, spot0.y, spot0.heading);
  player.sample = spot0.sample;
  player.progress = spot0.progress;
  player._prevSample = spot0.sample;
  cars.push(player);
  RIVALS.forEach((rival, i) => {
    const spec = { ...CARS[rival.car], paint: rival.paint };
    const spot = gridSpot(track, i + 1);
    const car = makeCar(spec, spot.x, spot.y, spot.heading);
    car.sample = spot.sample;
    car.progress = spot.progress;
    car._prevSample = spot.sample;
    cars.push(car);
    drivers.push(makeAiDriver(rival, rng));
    names.push(rival.name);
  });
  state.track = track;
  state.cars = cars;
  state.drivers = drivers;
  state.names = names;
  state.raceTime = 0;
  state.countdown = RACE.countdownSeconds;
  state.countdownStep = -1;
  state.countdownText = '3';
  state.phase = 'countdown';
  state.position = 4;
  state.lastPosition = 4;
  state.message = '';
  state.results = null;
  state.finishedCount = 0;
  state.particles = [];
  updateStandings();
  statusEl.textContent = `${trackDef.name}: 3 laps, 4 cars. Get ready.`;
}

function updateStandings() {
  const order = state.cars
    .map((car, i) => ({ car, i, name: state.names[i], isPlayer: i === 0 }))
    .sort((a, b) => {
      if (a.car.finished && b.car.finished) return a.car.finishTime - b.car.finishTime;
      if (a.car.finished) return -1;
      if (b.car.finished) return 1;
      return b.car.progress - a.car.progress;
    });
  const leader = order[0].car;
  state.standings = order.map((entry) => {
    let gap = '—';
    if (entry.car.finished) gap = fmtGap(entry.car.finishTime - leader.finishTime);
    else if (entry !== order[0]) {
      const gapPx = leader.progress - entry.car.progress;
      gap = `+${(gapPx / 400).toFixed(1)}s`;
    }
    return { name: entry.name, isPlayer: entry.isPlayer, gap };
  });
  state.position = order.findIndex((e) => e.isPlayer) + 1;
}

function fmtGap(t) {
  if (t <= 0) return '—';
  return `+${t.toFixed(1)}s`;
}

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function showMessage(text, seconds) {
  state.message = text;
  state.messageUntil = state.raceTime + seconds;
}

function playerDrive() {
  return {
    throttle: input.throttle(),
    brake: input.braking(),
    steer: input.steer(),
  };
}

const playerAutopilot = makeAiDriver({ name: PLAYER_NAME, car: 0, skill: 0.96, nerve: 0.95 }, rng);

function stepRace(dt, autopilot) {
  const player = state.cars[0];
  // Player.
  const drive = autopilot
    ? driveAi(playerAutopilot, player, state.track, player.progress, state.raceTime, dt)
    : playerDrive();
  stepCar(player, drive, state.track, dt, state.raceTime);
  // Rivals.
  for (let i = 1; i < state.cars.length; i++) {
    const car = state.cars[i];
    const d = driveAi(state.drivers[i - 1], car, state.track, player.progress, state.raceTime, dt);
    stepCar(car, d, state.track, dt, state.raceTime);
  }
  // Shunts.
  for (let i = 0; i < state.cars.length; i++) {
    for (let j = i + 1; j < state.cars.length; j++) {
      separateCars(state.cars[i], state.cars[j]);
    }
  }
  // Dust when a car slides off the asphalt.
  for (const car of state.cars) {
    if (car.offTrack && Math.hypot(car.vx, car.vy) > 120 && state.particles.length < 120) {
      state.particles.push({
        x: car.x - Math.cos(car.heading) * 18,
        y: car.y - Math.sin(car.heading) * 18,
        r: 5 + rng() * 7,
        a: 0.5,
        colour: '#cbb98f',
      });
    }
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.r += dt * 22;
    p.a -= dt * 1.4;
    if (p.a <= 0) state.particles.splice(i, 1);
  }
  updateStandings();
  // Messages and sounds for the player.
  if (!autopilot) {
    if (state.position < state.lastPosition) {
      audio.overtake();
      showMessage(`P${state.position} — OVERTAKE!`, 1.6);
    }
    if (player.lap === RACE.laps && state.message !== 'FINAL LAP!' && player.lapTimes.length === RACE.laps - 1) {
      showMessage('FINAL LAP!', 2.2);
    }
  }
  state.lastPosition = state.position;
  if (player.scrape > 0.9) audio.scrape();
  state.finishedCount = state.cars.filter((c) => c.finished).length;
}

function buildResults() {
  const order = state.cars
    .map((car, i) => ({ car, i, name: state.names[i], isPlayer: i === 0 }))
    .sort((a, b) => {
      if (a.car.finished && b.car.finished) return a.car.finishTime - b.car.finishTime;
      if (a.car.finished) return -1;
      if (b.car.finished) return 1;
      return b.car.progress - a.car.progress;
    });
  const playerPlace = order.findIndex((e) => e.isPlayer) + 1;
  const rows = order.map((e) => ({
    name: e.name,
    car: e.car.spec.name,
    isPlayer: e.isPlayer,
    time: e.car.finished ? fmtTime(e.car.finishTime) : `LAP ${Math.min(e.car.lap, RACE.laps)}/${RACE.laps}`,
  }));
  const titles = ['YOU WIN!', 'P2 — SO CLOSE', 'P3 — ON THE PODIUM', 'P4 — NEXT TIME'];
  return {
    title: playerPlace === 1 ? titles[0] : titles[playerPlace - 1],
    subtitle: `${state.track.def.name}  ·  ${RACE.laps} laps  ·  your best lap ${bestLap()}`,
    rows,
  };
}

function bestLap() {
  const times = state.cars[0].lapTimes;
  if (times.length === 0) return '--:--.---';
  return fmtTime(Math.min(...times));
}

function finishRace() {
  state.phase = 'finished';
  state.results = buildResults();
  state.resultsAt = state.raceTime;
  audio.finish();
  const playerPlace = state.results.rows.findIndex((r) => r.isPlayer) + 1;
  statusEl.textContent = `Race over. You finished P${playerPlace} on ${state.track.def.name}.`;
}

// --- Deterministic screenshot setups ---------------------------------------
// Simulate the race forward at a fixed step with the autopilot driving every
// car, then freeze on one frame. No rendering happens during the simulation,
// so the shot is the same every time for the same seed.

function simulate(seconds, autopilotPlayer) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    state.raceTime += dt;
    stepRace(dt, autopilotPlayer);
    if (state.cars[0].finished && state.finishedCount >= 4) break;
  }
}

function setupShot(kind) {
  if (kind === 'start') {
    state.phase = 'menu';
    return;
  }
  startRace();
  state.phase = 'racing';
  state.countdownText = 'GO!';
  if (kind === 'race') {
    simulate(17, true);
  } else if (kind === 'battle') {
    simulate(15, true);
    // Bunch the field: pull the rivals onto the player's bumper and bonnet
    // on the next corner, at racing speed.
    const player = state.cars[0];
    const speed = Math.hypot(player.vx, player.vy);
    const dir = Math.atan2(player.vy, player.vx);
    state.cars.forEach((car, i) => {
      if (i === 0) return;
      const ahead = i === 1 ? 55 : -60;
      const side = i === 2 ? 30 : -28;
      car.x = player.x + Math.cos(dir) * ahead - Math.sin(dir) * side;
      car.y = player.y + Math.sin(dir) * ahead + Math.cos(dir) * side;
      car.heading = player.heading;
      car.vx = Math.cos(dir) * speed;
      car.vy = Math.sin(dir) * speed;
      car.sample = player.sample;
      car.progress = player.progress + ahead;
      car._prevSample = player.sample;
    });
    updateStandings();
  } else if (kind === 'finish') {
    simulate(400, true);
    if (state.phase !== 'finished') finishRace();
  }
  state.message = '';
}

function hitButton(button, click) {
  return (
    click &&
    button &&
    click.x >= button.x &&
    click.x <= button.x + button.w &&
    click.y >= button.y &&
    click.y <= button.y + button.h
  );
}

function update(dt) {
  if (input.wasPressed('mute')) {
    audio.toggleMute();
  }
  if (state.phase === 'menu') {
    const click = input.takeClick();
    if (click) {
      audio.unlock();
      for (const b of state.menu.trackButtons) {
        if (hitButton(b, click)) state.menu.trackIndex = b.index;
      }
      for (const b of state.menu.carButtons) {
        if (hitButton(b, click)) state.menu.carIndex = b.index;
      }
      if (hitButton(state.menu.startButton, click)) {
        audio.unlock();
        startRace();
      }
    }
    if (input.wasPressed('confirm')) startRace();
    if (input.wasPressed('left')) {
      state.menu.trackIndex = (state.menu.trackIndex + TRACKS.length - 1) % TRACKS.length;
    }
    if (input.wasPressed('right')) {
      state.menu.trackIndex = (state.menu.trackIndex + 1) % TRACKS.length;
    }
    if (input.wasPressed('up')) {
      state.menu.carIndex = (state.menu.carIndex + CARS.length - 1) % CARS.length;
    }
    if (input.wasPressed('down')) {
      state.menu.carIndex = (state.menu.carIndex + 1) % CARS.length;
    }
    return;
  }

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const step = Math.ceil(state.countdown);
    if (step !== state.countdownStep) {
      state.countdownStep = step;
      if (step > 0) {
        state.countdownText = String(step);
        audio.countBeep(false);
      } else {
        state.countdownText = 'GO!';
        audio.countBeep(true);
        state.phase = 'racing';
        state.raceTime = 0;
        state.cars.forEach((c) => {
          c.lapStart = 0;
        });
        statusEl.textContent = 'GO! Three laps — chase the line.';
      }
    }
    return;
  }

  if (state.phase === 'racing') {
    if (input.wasPressed('pause') || input.wasPressed('escape')) {
      state.phase = 'paused';
      return;
    }
    state.raceTime += dt;
    stepRace(dt, false);
    if (state.raceTime > state.messageUntil) state.message = '';
    const player = state.cars[0];
    if (player.finished && state.finishedCount >= 4) finishRace();
    else if (player.finished && state.raceTime - player.finishTime > 14) finishRace();
    const speedRatio = Math.min(1, Math.hypot(player.vx, player.vy) / player.spec.topSpeed);
    state.zoom = 0.62 - speedRatio * 0.07;
    audio.update(speedRatio, player.sliding, true);
    if (input.wasPressed('restart')) startRace();
    return;
  }

  if (state.phase === 'paused') {
    audio.update(0, false, false);
    if (input.wasPressed('pause') || input.wasPressed('escape')) state.phase = 'racing';
    if (input.wasPressed('restart')) startRace();
    return;
  }

  if (state.phase === 'finished') {
    audio.update(0, false, false);
    if (input.wasPressed('restart') || input.wasPressed('confirm')) startRace();
    const click = input.takeClick();
    if (click) startRace();
    else if (input.wasPressed('escape')) state.phase = 'menu';
  }
}

// --- Main loop --------------------------------------------------------------

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  acc += elapsed;
  while (acc >= STEP) {
    update(STEP);
    input.endFrame();
    acc -= STEP;
  }
  renderer.render(state);
  // Handle for automation and screenshots.
  window.__cinder = {
    phase: state.phase,
    position: state.position,
    lap: state.cars[0] ? state.cars[0].lap : 0,
    raceTime: state.raceTime,
    speedKmh: state.cars[0]
      ? Math.round(Math.hypot(state.cars[0].vx, state.cars[0].vy) * RACE.kmhPerPps)
      : 0,
    seed: SEED,
  };
  requestAnimationFrame(frame);
}

if (SHOT) {
  setupShot(SHOT);
  // Let one frame render before the loop takes over.
  renderer.render(state);
}
requestAnimationFrame(frame);
