// Car physics (an arcade velocity model) and the rival AI that drives it.
// Pure logic: no DOM, no canvas, so a race can be simulated headlessly.
// `fx` collects the visual effects a step spawns (tyre marks, dust, sparks);
// it is visual only and never feeds back into the physics.

import { LAPS } from './config.js';
import { wrapAngle } from './track.js';

/** Clamp a value into [min, max]. */
export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/** A car's speed along the direction it points. */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

/** A car's speed over the ground, whatever its direction. */
export function speedOf(car) {
  return Math.hypot(car.vx, car.vy);
}

/**
 * A car on the grid. `spec` is a CARS entry plus a display name; (x, y) is
 * its grid slot and `angle` the track direction there.
 */
export function makeCar(spec, x, y, angle) {
  return {
    name: spec.name,
    color: spec.color,
    carId: spec.carId,
    topSpeed: spec.topSpeed,
    accel: spec.accel,
    grip: spec.grip,
    launch: spec.launch,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    steerVis: 0,
    lapsDone: 0,
    lap: 1,
    dist: 0,
    totalDist: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: Infinity,
    finished: false,
    finishTime: 0,
    offTrack: false,
    drifting: false,
    scraping: false,
    lastIndex: 0,
    maxIndex: 0,
  };
}

/**
 * Advance one car by `dt` seconds. `input` is { steer: -1..1, throttle: 0..1,
 * brake: 0..1 }. `time` is the race clock, used for lap timing. `fx` is an
 * optional { marks, dust, sparks } sink for visual effects, and `rng` an
 * optional seeded random source for them.
 */
export function stepCar(car, input, track, dt, time, fx, rng) {
  const fxSink = fx || null;
  const rand = rng || Math.random;
  const fwdX = Math.cos(car.angle);
  const fwdY = Math.sin(car.angle);
  const rgtX = -fwdY;
  const rgtY = fwdX;
  let vf = car.vx * fwdX + car.vy * fwdY;
  let vl = car.vx * rgtX + car.vy * rgtY;
  const spd = Math.abs(vf);

  // Steering: full lock only at middling speed, less when crawling or flat out.
  const authority =
    clamp(spd / 90, 0, 1) * (1 - Math.min(0.5, (spd / car.topSpeed) * 0.55));
  const turn = input.steer * 2.6 * authority * (vf < 0 ? -1 : 1);
  car.angle += turn * dt;
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10);

  // Engine: acceleration tapers near top speed; launch helps off the line.
  if (input.throttle > 0) {
    const taper = Math.max(0, 1 - vf / car.topSpeed);
    const launchBoost = 1 + (car.launch - 1) * Math.max(0, 1 - spd / car.topSpeed);
    vf += car.accel * input.throttle * (0.35 + 0.65 * taper) * launchBoost * dt;
  }
  // Brake, and reverse (capped) when nearly stopped and still braking.
  if (input.brake > 0) {
    if (vf > 12) vf -= 620 * input.brake * dt;
    else vf -= 260 * input.brake * dt;
    if (vf < -90) vf = -90;
  }
  // Drag and rolling resistance.
  vf -= vf * 0.22 * dt;
  vf -= Math.sign(vf) * Math.min(Math.abs(vf), 14 * dt);

  // Grass is slow and dusty; the wall is further out than the asphalt edge.
  const near0 = track.nearest(car.x, car.y, car.lastIndex);
  const halfW = track.width / 2;
  car.offTrack = near0.dist > halfW - 6;
  if (car.offTrack) vf -= vf * 1.1 * dt;

  // Grip kills sideways slide; a loose car keeps sliding and leaves marks.
  const keep = Math.exp(-car.grip * 5.2 * dt);
  vl *= keep;
  car.drifting = Math.abs(vl) > 55 && spd > 180;

  // Recompose the velocity in the new heading frame, then move.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nrx = -nfy;
  const nry = nfx;
  car.vx = nfx * vf + nrx * vl;
  car.vy = nfy * vf + nry * vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // The wall: clamp the car to the verge and kill the outward velocity.
  const near = track.nearest(car.x, car.y, car.lastIndex);
  const wallAt = halfW + 60;
  const limit = wallAt - 14;
  car.scraping = false;
  if (near.dist > limit) {
    const p = track.points[near.index];
    let dx = car.x - p.x;
    let dy = car.y - p.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    dx /= d;
    dy /= d;
    car.x = p.x + dx * limit;
    car.y = p.y + dy * limit;
    const vn = car.vx * dx + car.vy * dy;
    if (vn > 0) {
      car.vx -= dx * vn * 1.35;
      car.vy -= dy * vn * 1.35;
    }
    car.vx *= 0.62;
    car.vy *= 0.62;
    car.scraping = true;
    if (fxSink && rand() < 0.6) {
      fxSink.sparks.push({
        x: car.x + dx * 14,
        y: car.y + dy * 14,
        vx: (rand() - 0.5) * 260,
        vy: (rand() - 0.5) * 260,
        life: 0.35,
        maxLife: 0.35,
      });
    }
  }

  // Tyre marks from the rear wheels while sliding.
  if (car.drifting && fxSink) {
    const bx = car.x - nfx * 15;
    const by = car.y - nfy * 15;
    for (const side of [-9, 9]) {
      fxSink.marks.push({
        x: bx + nrx * side,
        y: by + nry * side,
        angle: car.angle,
        life: 1,
      });
    }
    if (fxSink.marks.length > 420) fxSink.marks.splice(0, fxSink.marks.length - 420);
  }
  // Dust when running wide on the grass.
  if (car.offTrack && spd > 110 && fxSink && rand() < 0.5) {
    fxSink.dust.push({
      x: car.x - nfx * 16 + (rand() - 0.5) * 20,
      y: car.y - nfy * 16 + (rand() - 0.5) * 20,
      vx: (rand() - 0.5) * 40,
      vy: (rand() - 0.5) * 40,
      r: 7 + rand() * 9,
      life: 0.7,
      maxLife: 0.7,
    });
  }

  // Progress and laps. A lap counts when the start line is crossed moving
  // forward after the car has covered more than half the loop, so cutting
  // the line (or reversing across it) gains nothing.
  const idx = near.index;
  const total = track.count;
  let delta = (idx - car.lastIndex) % total;
  if (delta < 0) delta += total;
  if (delta > total / 2) delta -= total;
  if (delta > 0) {
    car.maxIndex = Math.max(car.maxIndex, idx);
    if (car.lastIndex > total * 0.75 && idx < total * 0.25 && car.maxIndex > total * 0.5) {
      car.lapsDone += 1;
      const lapTime = time - car.lapStart;
      car.lapTimes.push(lapTime);
      if (lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = time;
      car.maxIndex = 0;
      if (car.lapsDone >= LAPS) {
        car.finished = true;
        car.finishTime = time;
      }
    }
  }
  car.lastIndex = idx;
  car.dist = track.distAt(idx);
  car.totalDist = car.lapsDone * track.length + car.dist;
  car.lap = Math.min(car.lapsDone + 1, LAPS);
}

/**
 * The rival AI: steer at a lookahead point on the racing line, brake for the
 * corner ahead, and rubber-band gently to the player so the field stays
 * close for the whole race. `ai` is { skill, nerve, offset }.
 */
export function aiInput(car, track, player, ai) {
  const spd = forwardSpeed(car);
  const look = 70 + Math.abs(spd) * 0.38;
  const target = track.pointAt(car.dist + look);
  const normal = track.normalAt(car.dist + look);
  const tx = target.x + normal.x * ai.offset;
  const ty = target.y + normal.y * ai.offset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);

  // Corner speed: the more the track turns ahead, the slower the target.
  const curve = track.curvatureAhead(car.dist, 190);
  let targetSpeed = car.topSpeed * ai.skill;
  targetSpeed *= 1 - Math.min(0.5, curve * 0.55);
  targetSpeed *= 1 + (ai.nerve - 0.75) * 0.12;
  // Rubber band: catch up when behind, ease off when ahead.
  if (player) {
    const gap = player.totalDist - car.totalDist;
    if (gap > 0) targetSpeed *= 1 + Math.min(0.09, gap / 4500);
    else targetSpeed *= 1 - Math.min(0.05, -gap / 7000);
  }
  const throttle = spd < targetSpeed ? 1 : 0;
  const brake = spd > targetSpeed * 1.07 ? 0.85 : 0;
  return { steer, throttle, brake };
}
