// The race rules, with no drawing and no browser in it: four cars on the
// koi-pond loop, laps, boost pads, lantern pickups, off-track slowdown and
// positions. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react (sound, announcements) without the world
// knowing about screens.
import { BOOST, CAR, DRIVERS, TOTAL_LAPS, TRACK_HALF_WIDTH } from './config.js';
import { buildTrack, lateralOffset, nearestIndex, pointAt } from './track.js';

export const EVENT_PICKUP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BOOST = 4;
export const EVENT_BUMP = 8;

const PAD_FRACTIONS = [0.24, 0.52, 0.79];
const LANTERN_FRACTIONS = [0.07, 0.16, 0.27, 0.36, 0.47, 0.58, 0.68, 0.82, 0.91];
const AI_MAX = [228, 220, 212];
const AI_LATERAL = [24, -24, 8];

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/** Steering + pedals for a car chasing a point ahead on the centreline. */
export function autopilotInput(track, car, ahead) {
  const target = pointAt(track, car.progress, ahead);
  const tx = target.x + -Math.sin(target.angle) * (car.aiLateral || 0);
  const ty = target.y + Math.cos(target.angle) * (car.aiLateral || 0);
  const diff = wrapAngle(Math.atan2(ty - car.y, tx - car.x) - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);
  if (Math.abs(diff) > 1.15 && car.speed > 190) return { throttle: 0, brake: 0.7, steer };
  return { throttle: 1, brake: 0, steer };
}

export function createWorld(random) {
  const track = buildTrack();
  const pads = PAD_FRACTIONS.map((f) => ({ s: f * track.length }));
  const lanterns = LANTERN_FRACTIONS.map((f) => ({ s: f * track.length, taken: false }));
  const cars = [];
  for (let i = 0; i < 4; i += 1) {
    cars.push({
      index: i, name: DRIVERS[i].name, color: DRIVERS[i].color,
      x: 0, y: 0, angle: 0, speed: 0, lap: 1, progress: 0, cumPrev: 0,
      sample: 0, boost: 0, offTrack: false, finished: false, finishMs: 0,
      lapStart: 0, bestLapMs: 0, lastLapMs: 0, lanterns: 0, ai: i > 0,
      aiMax: i > 0 ? AI_MAX[i - 1] : CAR.maxSpeed,
      aiLateral: i > 0 ? AI_LATERAL[i - 1] : 0,
      padCooldown: 0, bumpCooldown: 0,
    });
  }
  const state = {
    track, cars, pads, lanterns, elapsed: 0, raceOver: false,
    positions: [0, 1, 2, 3], finishedCount: 0,
  };

  function placeCar(car, slot) {
    const row = slot < 2 ? 0 : 1;
    const side = slot % 2 === 0 ? -26 : 26;
    const s = -55 - row * 55;
    const p = pointAt(track, s, 0);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    car.x = p.x + nx * side;
    car.y = p.y + ny * side;
    car.angle = p.angle;
    car.speed = 0;
    car.progress = s;
    car.cumPrev = ((s % track.length) + track.length) % track.length;
    car.sample = p.index;
    car.lap = 1;
    car.boost = 0;
    car.finished = false;
    car.finishMs = 0;
    car.lapStart = 0;
    car.bestLapMs = 0;
    car.lastLapMs = 0;
    car.lanterns = 0;
    car.offTrack = false;
    car.padCooldown = 0;
  }

  function reset() {
    for (let i = 0; i < cars.length; i += 1) placeCar(cars[i], i);
    for (const l of lanterns) l.taken = false;
    state.elapsed = 0;
    state.raceOver = false;
    state.finishedCount = 0;
    state.positions = [0, 1, 2, 3];
  }

  function updatePositions() {
    const order = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishMs - b.finishMs;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    state.positions = order.map((c) => c.index);
  }

  function stepCar(car, dt, drive) {
    const maxSpeed = car.ai ? car.aiMax : CAR.maxSpeed;
    let top = maxSpeed;
    if (car.boost > 0) { car.boost -= dt; top *= BOOST.multiplier; }
    if (car.offTrack) top = Math.min(top, CAR.offTrackMax);
    if (drive.throttle) car.speed += CAR.accel * (car.offTrack ? 0.55 : 1) * dt;
    if (drive.brake) {
      if (car.speed > 5) car.speed -= CAR.brake * dt;
      else car.speed = Math.max(-CAR.maxReverse, car.speed - CAR.reverseAccel * dt);
    }
    if (!drive.throttle && !drive.brake) car.speed -= car.speed * 0.35 * dt;
    car.speed -= car.speed * CAR.drag * 0.12 * dt;
    if (car.speed > top) car.speed = Math.max(top, car.speed - 600 * dt);
    if (car.speed < -CAR.maxReverse) car.speed = -CAR.maxReverse;
    const steerAuthority = clamp(Math.abs(car.speed) / 180, 0, 1);
    car.angle += drive.steer * CAR.turnRate * steerAuthority * dt * (car.speed >= 0 ? 1 : -1);
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
  }

  function step(dt, playerDrive) {
    let events = 0;
    state.elapsed += dt;
    const player = cars[0];

    for (const car of cars) {
      let drive;
      if (car.ai) {
        // Rubber-banding keeps the pack together: a car far ahead eases off,
        // one far behind gets a little extra top speed.
        const gap = car.progress - player.progress;
        car.aiMax = AI_MAX[car.index - 1] * (gap > 200 ? 0.90 : gap < -200 ? 1.09 : 1);
        drive = autopilotInput(track, car, 95 + Math.abs(car.speed) * 0.38);
      } else {
        drive = playerDrive;
      }
      stepCar(car, dt, drive);

      const near = nearestIndex(track, car.x, car.y, car.sample);
      car.sample = near.index;
      const cumNow = track.cum[near.index];
      let delta = cumNow - car.cumPrev;
      if (delta > track.length / 2) delta -= track.length;
      if (delta < -track.length / 2) delta += track.length;
      // A teleport-sized jump means the search lost the car; ignore it.
      if (Math.abs(delta) < 60) car.progress += delta;
      car.cumPrev = cumNow;
      car.offTrack = near.dist > TRACK_HALF_WIDTH - 2;

      const lapNow = Math.floor(car.progress / track.length) + 1;
      if (lapNow > car.lap) {
        const lapMs = Math.round((state.elapsed - car.lapStart) * 1000);
        car.lastLapMs = lapMs;
        if (!car.bestLapMs || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
        car.lap = lapNow;
        car.lapStart = state.elapsed;
        if (!car.ai) for (const l of lanterns) l.taken = false;
        if (lapNow > TOTAL_LAPS && !car.finished) {
          car.finished = true;
          car.finishMs = Math.round(state.elapsed * 1000);
          state.finishedCount += 1;
          if (car.index === 0) events |= EVENT_FINISH;
        }
      }

      if (car.padCooldown > 0) car.padCooldown -= dt;
      const progMod = ((car.progress % track.length) + track.length) % track.length;
      for (const pad of pads) {
        const d = Math.abs(progMod - pad.s);
        if (d < 26 && car.padCooldown <= 0 && Math.abs(lateralOffset(track, car.sample, car.x, car.y)) < 44) {
          car.boost = BOOST.duration;
          car.padCooldown = 2;
          if (car.index === 0) events |= EVENT_BOOST;
        }
      }
      if (!car.ai) {
        for (const l of lanterns) {
          if (l.taken) continue;
          const p = pointAt(track, l.s, 0);
          if (Math.hypot(car.x - p.x, car.y - p.y) < 40) {
            l.taken = true;
            car.lanterns += 1;
            car.boost = Math.max(car.boost, 0.35);
            events |= EVENT_PICKUP;
          }
        }
      }
    }

    // Car-to-car bumps: push apart, shave a little speed off both.
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = CAR.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push; a.y -= uy * push;
          b.x += ux * push; b.y += uy * push;
          if (a.bumpCooldown <= 0 && (a.index === 0 || b.index === 0)) events |= EVENT_BUMP;
          a.bumpCooldown = 0.4; b.bumpCooldown = 0.4;
          a.speed *= 0.985; b.speed *= 0.985;
        }
      }
    }
    for (const car of cars) if (car.bumpCooldown > 0) car.bumpCooldown -= dt;

    updatePositions();
    if (player.finished && state.finishedCount >= 1) {
      // Let the stragglers finish in the background for the results board.
      state.raceOver = cars.every((c) => c.finished) || state.elapsed - player.finishMs / 1000 > 12;
    }
    return events;
  }

  reset();
  return { state, reset, step, track };
}
