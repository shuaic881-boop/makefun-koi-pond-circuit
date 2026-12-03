// The screenshot scenes behind ?shot=start|race|finish|results. Each one
// plays the real rules forward from a fresh world, steered by the same
// autopilot the AI cars use, so the frame is what a real race looks like
// and the same seed always gives the same frame.
import { STEP, TOTAL_LAPS } from './config.js';
import { EVENT_FINISH } from './world.js';
import { autopilotInput } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function drivePlayer(world, dt) {
  const state = world.state;
  const player = state.cars[0];
  const drive = autopilotInput(state.track, player, 95 + Math.abs(player.speed) * 0.38);
  world.step(dt, drive);
}

export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  const trackLen = state.track.length;
  if (name !== 'race' && name !== 'finish' && name !== 'results') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'race') {
    for (let i = 0; i < 120 / STEP; i += 1) {
      drivePlayer(world, STEP);
      const p = state.cars[0];
      const inLap = ((p.progress % trackLen) + trackLen) % trackLen;
      if (p.lap === 2 && inLap > trackLen * 0.35) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // finish: the instant the player crosses the line after lap 3.
  for (let i = 0; i < 300 / STEP; i += 1) {
    drivePlayer(world, STEP);
    if (state.cars[0].finished) break;
  }
  if (name === 'finish') {
    return { screen: SCREEN_PLAY, best: state.cars[0].finishMs, banner: true };
  }
  // results: let the pack settle a little so the results board is full.
  for (let i = 0; i < 3 / STEP; i += 1) drivePlayer(world, STEP);
  return { screen: SCREEN_OVER, best: state.cars[0].finishMs };
}
