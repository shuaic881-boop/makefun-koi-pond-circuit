// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. Screens:
// title, countdown, play, paused, results.
//
// ?seed=N fixes the random seed. ?shot=start|race|finish|results (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, TOTAL_LAPS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOOST, EVENT_BUMP, EVENT_FINISH, EVENT_PICKUP } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* storage can be off */ }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { bestMs: scene.best, muted: false, countdown: 3, banner: scene.banner });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let countdown = 3;
  let countdownLeft = 0;
  let muted = false;

  function announce(message) { status.textContent = message; }

  function startRace() {
    world.reset();
    accumulator = 0;
    countdown = 3;
    countdownLeft = 3;
    screen = SCREEN_COUNTDOWN;
    announce('3, 2, 1, 出发！');
  }

  function endRace() {
    screen = SCREEN_OVER;
    const player = world.state.cars[0];
    if (player.finished && (!best || player.finishMs < best)) {
      best = player.finishMs;
      saveBest(best);
    }
    audio.finish();
    announce(`完赛！总成绩 ${player.finishMs} 毫秒。按空格再跑一次。`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) { muted = audio.toggleMute(); }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startRace();
    } else if (actions & ACTION_RESTART) {
      if (screen === SCREEN_OVER || screen === SCREEN_PLAY || screen === SCREEN_PAUSED) startRace();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('暂停。');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('继续比赛。');
    }
  }

  function step() {
    if (screen === SCREEN_COUNTDOWN) {
      countdownLeft -= STEP;
      const n = Math.ceil(countdownLeft);
      countdown = n > 0 ? n : 0;
      if (countdownLeft <= -0.6) { screen = SCREEN_PLAY; announce('出发！'); }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const drive = {
      throttle: input.throttle(),
      brake: input.brake(),
      steer: input.steer(),
    };
    const events = world.step(STEP, drive);
    const player = world.state.cars[0];
    audio.engine(player.speed, player.boost > 0);
    if (events & EVENT_PICKUP) { audio.pickup(); announce(`灯笼 +1，共 ${player.lanterns} 个。`); }
    if (events & EVENT_BOOST) audio.boost();
    if (events & EVENT_BUMP) audio.bump();
    if (events & EVENT_FINISH) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { bestMs: best, muted, countdown });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('暂停。'); }
  });

  announce('锦鲤环湖赛。按空格开始比赛。');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
