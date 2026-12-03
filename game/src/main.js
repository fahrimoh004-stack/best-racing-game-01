// Game flow: menu, countdown, racing, results, plus the deterministic
// ?shot= mode the screenshots are taken in. The loop runs the physics at a
// fixed 60 Hz step; rendering follows the player with a speed-sensitive zoom.

import { CIRCUITS, CARS, RIVALS, LAPS, WORLD } from './config.js';
import { Track } from './track.js';
import { makeCar, stepCar, aiInput, forwardSpeed, clamp } from './cars.js';
import { makeRng, range, int } from './random.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { drawGame } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input();
const audio = new AudioEngine();
const params = new URLSearchParams(window.location.search);
const DT = 1 / 60;

const G = {
  phase: 'menu',
  paused: false,
  circuitIdx: 0,
  carIdx: 0,
  menuTrack: null,
  track: null,
  cars: [],
  player: null,
  time: 0,
  countdownT: 0,
  countdownStep: 3,
  marks: [],
  dust: [],
  sparks: [],
  decor: { speckles: [], trees: [] },
  rng: makeRng(7),
  seed: 7,
  message: null,
  messageT: 0,
  buttons: [],
  shot: null,
  prevLapsDone: 0,
};

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function buildDecor(track, rng) {
  const speckles = [];
  for (let i = 0; i < 600; i++) {
    speckles.push({
      x: range(rng, 0, WORLD.width),
      y: range(rng, 0, WORLD.height),
      r: range(rng, 2, 5),
    });
  }
  const trees = [];
  let guard = 0;
  while (trees.length < 26 && guard < 600) {
    guard++;
    const x = range(rng, 60, WORLD.width - 60);
    const y = range(rng, 60, WORLD.height - 60);
    if (track.nearest(x, y).dist > track.width / 2 + 90) {
      trees.push({ x, y, r: range(rng, 20, 34) });
    }
  }
  return { speckles, trees };
}

/** Place the four cars on the grid, the player last, just past the line. */
function buildRace(circuitIdx, carIdx, seed) {
  const circuit = CIRCUITS[circuitIdx];
  const track = new Track(circuit);
  const rng = makeRng(seed);
  const cars = [];
  const defs = [];
  for (const r of RIVALS) {
    const carDef = CARS.find((c) => c.id === r.car);
    defs.push({ ...carDef, name: r.name, carId: carDef.id, ai: r });
  }
  const playerDef = CARS[carIdx];
  defs.push({ ...playerDef, name: 'You', carId: playerDef.id, ai: null });
  defs.forEach((def, slot) => {
    const dist = 50 + Math.floor(slot / 2) * 70;
    const lateral = slot % 2 === 0 ? -36 : 36;
    const p = track.pointAt(dist);
    const n = track.normalAt(dist);
    const car = makeCar(def, p.x + n.x * lateral, p.y + n.y * lateral, p.angle);
    car.num = slot + 1;
    car.ai = def.ai;
    cars.push(car);
  });
  G.track = track;
  G.cars = cars;
  G.player = cars[cars.length - 1];
  G.decor = buildDecor(track, rng);
  G.rng = rng;
  G.seed = seed;
  G.marks = [];
  G.dust = [];
  G.sparks = [];
  G.time = 0;
  G.message = null;
  G.messageT = 0;
  G.prevLapsDone = 0;
  G.paused = false;
  G.countdownT = 0;
  G.countdownStep = 3;
  G.phase = 'countdown';
}

function startRace() {
  audio.unlock();
  const seed = G.shot ? G.seed : int(Math.random, 1, 2147483647);
  buildRace(G.circuitIdx, G.carIdx, seed);
}

function toMenu() {
  G.phase = 'menu';
  G.menuTrack = new Track(CIRCUITS[G.circuitIdx]);
  G.buttons = [];
}

/** One fixed physics step, shared by the live loop and the shot simulator. */
function stepOnce() {
  G.time += DT;
  const player = G.player;
  const playerInput = G.shot
    ? aiInput(player, G.track, player, { skill: 0.95, nerve: 0.8, offset: 0 })
    : { steer: input.steerAxis(), throttle: input.throttle(), brake: input.brake() };
  stepCar(player, playerInput, G.track, DT, G.time, G, G.rng);
  for (const car of G.cars) {
    if (car === player || car.finished) continue;
    const ai = aiInput(car, G.track, player, car.ai);
    stepCar(car, ai, G.track, DT, G.time, G, G.rng);
  }
  // Particles age and drift.
  for (const m of G.marks) m.life -= DT * 0.25;
  G.marks = G.marks.filter((m) => m.life > 0);
  for (const d of G.dust) {
    d.life -= DT;
    d.x += d.vx * DT;
    d.y += d.vy * DT;
  }
  G.dust = G.dust.filter((d) => d.life > 0);
  for (const s of G.sparks) {
    s.life -= DT;
    s.x += s.vx * DT;
    s.y += s.vy * DT;
  }
  G.sparks = G.sparks.filter((s) => s.life > 0);
  if (G.messageT > 0) {
    G.messageT -= DT;
    if (G.messageT <= 0) G.message = null;
  }
  if (player.lapsDone === LAPS - 1 && G.prevLapsDone < LAPS - 1) {
    G.message = 'FINAL LAP';
    G.messageT = 2.5;
  }
  G.prevLapsDone = player.lapsDone;
  if (player.finished && G.phase === 'racing') {
    G.phase = 'finished';
    G.message = null;
    audio.fanfare();
  }
  // Sound follows the player.
  const vf = forwardSpeed(player);
  audio.engine(clamp(Math.abs(vf) / player.topSpeed, 0, 1), playerInput.throttle);
  audio.skid(player.drifting ? 0.9 : player.offTrack && Math.abs(vf) > 150 ? 0.4 : 0);
}

function handleAction(action) {
  audio.unlock();
  if (action === 'prevCircuit') {
    G.circuitIdx = (G.circuitIdx - 1 + CIRCUITS.length) % CIRCUITS.length;
    G.menuTrack = new Track(CIRCUITS[G.circuitIdx]);
  } else if (action === 'nextCircuit') {
    G.circuitIdx = (G.circuitIdx + 1) % CIRCUITS.length;
    G.menuTrack = new Track(CIRCUITS[G.circuitIdx]);
  } else if (action.startsWith('car:')) {
    G.carIdx = parseInt(action.slice(4), 10);
  } else if (action === 'start' || action === 'again') {
    startRace();
  } else if (action === 'menu') {
    toMenu();
  }
}

function handleKeys() {
  if (input.take('KeyM')) audio.setMuted(!audio.muted);
  if (G.phase === 'menu') {
    if (input.take('ArrowLeft') || input.take('KeyA')) handleAction('prevCircuit');
    if (input.take('ArrowRight') || input.take('KeyD')) handleAction('nextCircuit');
    if (input.take('ArrowUp') || input.take('KeyW')) {
      G.carIdx = (G.carIdx - 1 + CARS.length) % CARS.length;
    }
    if (input.take('ArrowDown') || input.take('KeyS')) {
      G.carIdx = (G.carIdx + 1) % CARS.length;
    }
    if (input.take('Enter') || input.take('Space')) handleAction('start');
    return;
  }
  if (input.take('KeyP') && (G.phase === 'racing' || G.phase === 'countdown')) {
    G.paused = !G.paused;
    if (!G.paused) audio.unlock();
  }
  if (input.take('KeyR') && (G.phase === 'racing' || G.phase === 'finished' || G.phase === 'countdown')) {
    startRace();
  }
  if (input.take('Escape')) toMenu();
}

let last = 0;
let acc = 0;

function frame(t) {
  requestAnimationFrame(frame);
  const now = t / 1000;
  let dt = Math.min(0.1, now - (last || now));
  last = now;
  handleKeys();
  if (G.phase === 'countdown' && !G.paused) {
    G.countdownT += dt;
    const step =
      G.countdownT < 0.8 ? 3 : G.countdownT < 1.6 ? 2 : G.countdownT < 2.4 ? 1 : 0;
    if (step !== G.countdownStep) {
      G.countdownStep = step;
      audio.beep(step > 0 ? 440 : 880, step > 0 ? 0.14 : 0.3);
    }
    if (G.countdownT >= 2.8) {
      G.phase = 'racing';
      G.time = 0;
      for (const car of G.cars) car.lapStart = 0;
    }
  }
  if (G.phase === 'racing' && !G.paused) {
    acc += dt;
    let n = 0;
    while (acc >= DT && n < 5) {
      stepOnce();
      acc -= DT;
      n++;
    }
    if (n === 5) acc = 0;
  }
  if (G.phase === 'racing' || G.phase === 'countdown') {
    const player = G.player;
    if (!G.paused) {
      const vf = forwardSpeed(player);
      audio.engine(clamp(Math.abs(vf) / player.topSpeed, 0, 1), 0);
    }
  }
  drawGame(ctx, G, window.innerWidth, window.innerHeight);
  input.endFrame();
}

/** Deterministic shot mode: set up a scene and simulate it, then draw once. */
function runShot(kind, seed) {
  G.shot = { kind, seed };
  buildRace(0, 0, seed);
  G.phase = 'racing';
  G.time = 0;
  const steps = kind === 'start' ? 0 : kind === 'race' ? 600 : kind === 'battle' ? 1500 : 12000;
  for (let i = 0; i < steps; i++) {
    if (kind === 'finish' && G.player.finished) break;
    stepOnce();
  }
  if (kind === 'finish' && !G.player.finished) {
    // Cap reached without a finish: show the race as it stands.
    G.phase = 'racing';
  }
  drawGame(ctx, G, window.innerWidth, window.innerHeight);
}

function init() {
  resize();
  window.addEventListener('resize', resize);
  input.attach();
  canvas.addEventListener('click', (e) => {
    audio.unlock();
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    for (const b of G.buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        handleAction(b.action);
        return;
      }
    }
  });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });
  const shot = params.get('shot');
  if (shot) {
    const seed = parseInt(params.get('seed') || '7', 10) || 7;
    runShot(shot, seed);
    return;
  }
  toMenu();
  requestAnimationFrame(frame);
}

init();
