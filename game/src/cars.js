// Cars: one arcade physics model shared by the player and the rivals, and
// the AI that drives the rivals. A car keeps a velocity vector; steering
// turns its heading, grip bleeds the sideways slide away, and the track
// walls push back with a scrape. Progress along the centreline is what a
// lap, a position and the finish line are all measured from.

import { nearestSample, indexDelta, curvatureAhead, pointAhead } from './track.js';
import { RACE } from './config.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

export function makeCar(spec, x, y, heading) {
  return {
    spec,
    x,
    y,
    heading,
    vx: 0,
    vy: 0,
    // Centreline bookkeeping: the nearest sample and the continuous
    // progress along the track, in pixels.
    sample: 0,
    progress: 0,
    lap: 1,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    lapStart: 0,
    offTrack: false,
    sliding: false,
    scrape: 0,
    // Skid-mark trail: recent rear-axle points, drawn faintly behind.
    trail: [],
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

// One physics step. `drive` is { throttle 0..1, brake bool, steer -1..1 }.
export function stepCar(car, drive, track, dt, time) {
  const s = car.spec;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  // Split velocity into forward and sideways parts.
  let forward = car.vx * fx + car.vy * fy;
  let sideX = car.vx - forward * fx;
  let sideY = car.vy - forward * fy;

  if (drive.throttle > 0) {
    forward += s.accel * drive.throttle * dt * (1 - Math.max(0, forward) / (s.topSpeed * 1.06));
  }
  if (drive.brake) {
    if (forward > 20) forward -= s.brake * dt;
    else forward -= s.accel * 0.55 * dt; // reverse, capped below
    if (forward < -140) forward = -140;
  }
  // Steering bites harder the faster the car goes, then fades near the top.
  const speedRatio = Math.min(1, Math.abs(forward) / s.topSpeed);
  const steerAuthority = 0.35 + 0.65 * Math.min(1, speedRatio * 1.6);
  const gripScale = car.offTrack ? 0.55 : 1;
  car.heading += drive.steer * s.steer * steerAuthority * gripScale * dt * (forward >= 0 ? 1 : -1) * Math.min(1, 0.25 + speedRatio);

  // Grip: sideways velocity decays toward the heading; a loose car slides.
  const gripRate = s.grip * (car.offTrack ? 0.45 : 1);
  const decay = Math.exp(-gripRate * dt);
  sideX *= decay;
  sideY *= decay;
  car.sliding = Math.hypot(sideX, sideY) > 90 && speedRatio > 0.35;

  // Drag: light on asphalt, heavy on grass and gravel.
  const drag = car.offTrack ? RACE.offTrackDrag : RACE.onTrackDrag;
  forward *= Math.exp(-drag * dt * 0.55);

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  car.vx = nfx * forward + sideX;
  car.vy = nfy * forward + sideY;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Runoff: the car may stray onto the grass past the asphalt edge, where
  // drag bleeds its speed, but a hard wall at the runoff's end pushes it
  // back with a scrape.
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const half = track.width / 2 + 60;
  if (near.dist > half) {
    const cx = track.samples[near.index][0];
    const cy = track.samples[near.index][1];
    const dx = car.x - cx;
    const dy = car.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const push = near.dist - half;
    car.x -= (dx / len) * push;
    car.y -= (dy / len) * push;
    // Kill the outward velocity, keep the along-track part.
    const outward = (car.vx * dx + car.vy * dy) / len;
    if (outward > 0) {
      car.vx -= (dx / len) * outward * 1.4;
      car.vy -= (dy / len) * outward * 1.4;
      car.scrape = 1;
    }
  }
  car.offTrack = near.dist > track.width / 2 - 10;
  if (car.scrape > 0) car.scrape = Math.max(0, car.scrape - dt * 3);

  // Progress: the sample index only ever moves a little per frame, so a
  // corner cut cannot jump the lap counter.
  const d = indexDelta(track, car._prevSample ?? near.index, near.index);
  if (Math.abs(d) < 60) {
    car.progress += d * track.step;
  }
  car._prevSample = near.index;

  // Lap bookkeeping: crossing the start line forward completes a lap.
  const lapFloat = car.progress / track.length;
  const lapNow = Math.floor(lapFloat) + 1;
  if (lapNow > car.lap) {
    car.lapTimes.push(time - car.lapStart);
    car.lapStart = time;
    car.lap = lapNow;
  }
  if (car.lap > RACE.laps && !car.finished) {
    car.finished = true;
    car.finishTime = time;
  }

  // Trail: remember the rear axle while sliding or at speed, for tyre marks.
  if (car.sliding || speedRatio > 0.5) {
    car.trail.push({ x: car.x - nfx * 16, y: car.y - nfy * 16, a: car.sliding ? 0.5 : 0.22 });
    if (car.trail.length > 90) car.trail.shift();
  } else if (car.trail.length > 0) {
    car.trail.shift();
  }
  for (const t of car.trail) t.a *= 0.995;
}

// Keep two cars from overlapping: push both apart along the line between them.
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 34;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  // Trade a little speed along the push so a shunt reads as a shunt.
  const av = a.vx * nx + a.vy * ny;
  const bv = b.vx * nx + b.vy * ny;
  const swap = (av + bv) / 2;
  a.vx += nx * (swap - av) * 0.4;
  a.vy += ny * (swap - av) * 0.4;
  b.vx += nx * (swap - bv) * 0.4;
  b.vy += ny * (swap - bv) * 0.4;
}

// --- The rival AI ----------------------------------------------------------
// Each rival chases a point ahead on the centreline, brakes for the worst
// corner it can see coming, and carries its own skill and nerve: a nervous
// driver lifts earlier, a skilled one brakes later. A gentle rubber band
// keeps the field close for a whole race without ever deciding it.

export function makeAiDriver(rival, rng) {
  return {
    rival,
    rng,
    wobble: 0,
    nextWobble: 0,
  };
}

export function driveAi(driver, car, track, playerProgress, time, dt) {
  const s = car.spec;
  const { rival, rng } = driver;
  const speed = Math.hypot(car.vx, car.vy);
  const lookAhead = 90 + speed * 0.55;
  const target = pointAhead(track, car.sample, lookAhead);
  // A little wander so rivals do not all trace the same perfect line.
  if (time > driver.nextWobble) {
    driver.wobble = (rng() - 0.5) * 34;
    driver.nextWobble = time + 0.7 + rng() * 0.9;
  }
  const tx = target.x - Math.sin(target.heading) * driver.wobble;
  const ty = target.y + Math.cos(target.heading) * driver.wobble;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const steerErr = wrapAngle(want - car.heading);
  const steer = Math.max(-1, Math.min(1, steerErr * 2.4));

  // Corner speed: the sharpest bend in the next stretch sets the target.
  const sharp = curvatureAhead(track, car.sample, 140 + speed * 0.9);
  const cornerSpeed = sharp < 1e-5 ? s.topSpeed : Math.min(s.topSpeed, 1.05 / Math.sqrt(sharp) * 34);
  let targetSpeed = Math.min(s.topSpeed, cornerSpeed * rival.skill);
  // Nerve: a cautious driver lifts well before the corner, a brave one not.
  targetSpeed *= 0.92 + rival.nerve * 0.08;
  // Rubber band: a rival adrift behind gains a little, one way ahead eases off.
  const gap = playerProgress - car.progress;
  if (gap > RACE.rubberBand) targetSpeed *= 1.07;
  else if (gap < -RACE.rubberBand) targetSpeed *= 0.94;

  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed * 1.12;
  return { throttle, brake, steer };
}
