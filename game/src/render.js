// Drawing only: the world state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred.
import { FIELD, FONT, PALETTE, TOTAL_LAPS, TRACK_HALF_WIDTH } from './config.js';
import { pointAt } from './track.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const POND = { x: 640, y: 400, rx: 205, ry: 92 };

function fmtMs(ms) {
  if (!ms) return '--:--.--';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const c = Math.floor((ms % 1000) / 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

function fmtTime(sec) { return fmtMs(Math.round(sec * 1000)); }

function ordinal(n) { return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`; }

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const rnd = createRandom(20261203);

  // Decorations, placed once: trees clear of the track and the pond.
  let decorations = null;
  function buildDecorations(track) {
    if (decorations) return decorations;
    const trees = [];
    let guard = 0;
    while (trees.length < 44 && guard < 600) {
      guard += 1;
      const x = 30 + rnd() * (FIELD.width - 60);
      const y = 30 + rnd() * (FIELD.height - 60);
      const dx = (x - POND.x) / POND.rx;
      const dy = (y - POND.y) / POND.ry;
      if (dx * dx + dy * dy < 1.35) continue;
      let clear = true;
      for (let i = 0; i < track.count; i += 6) {
        const p = track.points[i];
        if (Math.hypot(p[0] - x, p[1] - y) < 96) { clear = false; break; }
      }
      if (clear) trees.push({ x, y, r: 13 + rnd() * 12 });
    }
    const posts = [];
    for (let i = 0; i < track.count; i += 72) {
      posts.push(track.points[i]);
    }
    decorations = { trees, posts };
    return decorations;
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    if (!fonts.has(size + (weight || ''))) fonts.set(size + (weight || ''), `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(size + (weight || ''));
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function trackPath(track) {
    const path = new Path2D();
    path.moveTo(track.points[0][0], track.points[0][1]);
    for (let i = 1; i < track.count; i += 1) path.lineTo(track.points[i][0], track.points[i][1]);
    path.closePath();
    return path;
  }

  function drawGrass() {
    context.fillStyle = PALETTE.grassA;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.grassB;
    for (let i = 0; i < 9; i += 1) {
      if (i % 2 === 0) context.fillRect(0, i * 80, FIELD.width, 40);
    }
  }

  function drawPond(elapsed) {
    context.fillStyle = PALETTE.pondDeep;
    context.beginPath();
    context.ellipse(POND.x, POND.y, POND.rx + 10, POND.ry + 10, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.pond;
    context.beginPath();
    context.ellipse(POND.x, POND.y, POND.rx, POND.ry, 0, 0, Math.PI * 2);
    context.fill();
    // Three koi drifting in the pond.
    const koi = [[-70, -18, 0.4], [30, 22, -0.3], [95, -30, 0.9]];
    for (let i = 0; i < koi.length; i += 1) {
      const [kx, ky, ka] = koi[i];
      const wob = Math.sin(elapsed * 0.7 + i * 2.1) * 14;
      context.save();
      context.translate(POND.x + kx + wob, POND.y + ky);
      context.rotate(ka + Math.sin(elapsed * 0.5 + i) * 0.25);
      context.fillStyle = i === 1 ? '#f5f2e8' : '#ff8c42';
      context.beginPath();
      context.ellipse(0, 0, 20, 8, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(-20, 0); context.lineTo(-30, -8); context.lineTo(-30, 8); context.closePath();
      context.fill();
      context.restore();
    }
    text('锦鲤湖', POND.x, POND.y + 62, 20, 'rgba(244,241,230,0.75)', 'center');
  }

  function drawTrack(state) {
    const track = state.track;
    const path = trackPath(track);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = TRACK_HALF_WIDTH * 2 + 12;
    context.stroke(path);
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = TRACK_HALF_WIDTH * 2;
    context.stroke(path);
    // Red/white kerb ticks on the outside edge, every 24th sample.
    for (let i = 0; i < track.count; i += 24) {
      const p = track.points[i];
      const a = track.angle[i];
      const nx = -Math.sin(a);
      const ny = Math.cos(a);
      context.fillStyle = (i / 24) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      context.fillRect(p[0] + nx * (TRACK_HALF_WIDTH + 2) - 4, p[1] + ny * (TRACK_HALF_WIDTH + 2) - 4, 8, 8);
    }
    context.strokeStyle = PALETTE.centreLine;
    context.lineWidth = 3;
    context.setLineDash([20, 24]);
    context.stroke(path);
    context.setLineDash([]);
    // Start/finish: a chequered band across the asphalt at sample 0.
    const s0 = track.points[0];
    const a0 = track.angle[0];
    context.save();
    context.translate(s0[0], s0[1]);
    context.rotate(a0);
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        context.fillStyle = (r + c) % 2 === 0 ? PALETTE.startWhite : PALETTE.startBlack;
        context.fillRect(-7 + r * 7, -TRACK_HALF_WIDTH + c * (TRACK_HALF_WIDTH * 2 / 8), 7, TRACK_HALF_WIDTH * 2 / 8);
      }
    }
    context.restore();
    // Boost pads: cyan chevrons.
    for (const pad of state.pads) {
      const p = pointAt(track, pad.s, 0);
      context.save();
      context.translate(p.x, p.y);
      context.rotate(p.angle);
      context.fillStyle = PALETTE.boost;
      context.globalAlpha = 0.9;
      for (let k = -1; k <= 1; k += 1) {
        context.beginPath();
        context.moveTo(-14 + k * 14, -26); context.lineTo(2 + k * 14, 0); context.lineTo(-14 + k * 14, 26);
        context.lineTo(-4 + k * 14, 0); context.closePath();
        context.fill();
      }
      context.globalAlpha = 1;
      context.restore();
    }
    // Lantern pickups.
    for (const l of state.lanterns) {
      if (l.taken) continue;
      const p = pointAt(track, l.s, 0);
      const pulse = 1 + Math.sin(state.elapsed * 4 + l.s) * 0.12;
      context.save();
      context.translate(p.x, p.y);
      context.fillStyle = PALETTE.lanternGlow;
      context.globalAlpha = 0.3;
      context.beginPath(); context.arc(0, 0, 22 * pulse, 0, Math.PI * 2); context.fill();
      context.globalAlpha = 1;
      context.fillStyle = PALETTE.lantern;
      context.beginPath(); context.arc(0, 0, 11 * pulse, 0, Math.PI * 2); context.fill();
      context.fillStyle = '#fff3d6';
      context.beginPath(); context.arc(0, 0, 4.5, 0, Math.PI * 2); context.fill();
      context.restore();
    }
  }

  function drawTrees() {
    const deco = decorations;
    for (const t of deco.trees) {
      context.fillStyle = PALETTE.tree;
      context.beginPath(); context.arc(t.x, t.y, t.r, 0, Math.PI * 2); context.fill();
      context.fillStyle = PALETTE.treeLight;
      context.beginPath(); context.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, Math.PI * 2); context.fill();
    }
    for (const p of deco.posts) {
      context.fillStyle = '#7a5230';
      context.fillRect(p[0] - 2, p[1] - 2, 4, 4);
    }
  }

  function drawCar(car) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    if (car.offTrack && Math.abs(car.speed) > 40) {
      context.fillStyle = 'rgba(210, 190, 150, 0.5)';
      context.beginPath(); context.arc(-26, 6, 7, 0, Math.PI * 2); context.fill();
      context.beginPath(); context.arc(-32, -8, 5, 0, Math.PI * 2); context.fill();
    }
    if (car.boost > 0) {
      context.fillStyle = '#2ee6d6';
      context.beginPath();
      context.moveTo(-22, -7); context.lineTo(-36 - Math.random() * 10, 0); context.lineTo(-22, 7);
      context.closePath(); context.fill();
    }
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.28)';
    context.beginPath(); context.roundRect(-20, -11 + 3, 42, 24, 8); context.fill();
    // Body.
    context.fillStyle = car.color;
    context.beginPath(); context.roundRect(-21, -11, 42, 22, 8); context.fill();
    context.fillStyle = 'rgba(255,255,255,0.85)';
    context.fillRect(-2, -11, 5, 22);
    // Cockpit + spoiler.
    context.fillStyle = '#16202b';
    context.beginPath(); context.roundRect(2, -7, 12, 14, 4); context.fill();
    context.fillStyle = car.color;
    context.fillRect(-24, -13, 5, 26);
    // Headlights.
    context.fillStyle = '#fff8c9';
    context.fillRect(19, -8, 3, 4);
    context.fillRect(19, 4, 3, 4);
    context.restore();
    // Tag above the player's car only, so the grid never collides.
    if (car.index === 0) text('你', car.x, car.y - 30, 15, PALETTE.text, 'center', '700');
  }

  function drawHud(state, extras) {
    const player = state.cars[0];
    const pos = state.positions.indexOf(0) + 1;
    context.textBaseline = 'top';
    // Top bar.
    context.fillStyle = 'rgba(10, 22, 14, 0.62)';
    context.fillRect(0, 0, FIELD.width, 64);
    text(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 24, 14, 30, PALETTE.text, 'left', '800');
    text(`POS ${ordinal(pos)} / 4`, 190, 14, 30, pos === 1 ? '#ffd166' : PALETTE.text, 'left', '800');
    text(`TIME ${fmtTime(state.elapsed)}`, 430, 18, 24, PALETTE.text, 'left');
    text(`BEST ${fmtMs(player.bestLapMs)}`, 700, 18, 24, PALETTE.muted, 'left');
    const kmh = Math.round(Math.abs(player.speed) * 0.72);
    text(`${kmh}`, 1080, 6, 40, PALETTE.text, 'right', '800');
    text('km/h', 1120, 20, 20, PALETTE.muted, 'left');
    text(`🏮 ${player.lanterns}`, 1180, 18, 22, PALETTE.lanternGlow, 'left');
    // Boost bar.
    context.fillStyle = 'rgba(255,255,255,0.18)';
    context.fillRect(24, 70, 150, 8);
    context.fillStyle = PALETTE.boost;
    context.fillRect(24, 70, 150 * Math.min(1, Math.max(0, player.boost / 1.15)), 8);
    text('BOOST', 24, 82, 13, PALETTE.boost, 'left', '700');
    if (extras.muted) text('M 静音', FIELD.width - 24, 82, 14, PALETTE.muted, 'right');
    // Minimap.
    const mw = 220;
    const mh = 128;
    const mx = FIELD.width - mw - 20;
    const my = FIELD.height - mh - 20;
    context.fillStyle = 'rgba(10, 22, 14, 0.66)';
    context.fillRect(mx - 8, my - 8, mw + 16, mh + 16);
    const sx = mw / FIELD.width;
    const sy = mh / FIELD.height;
    context.strokeStyle = '#e8e4d8';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(mx + state.track.points[0][0] * sx, my + state.track.points[0][1] * sy);
    for (let i = 1; i < state.track.count; i += 4) {
      context.lineTo(mx + state.track.points[i][0] * sx, my + state.track.points[i][1] * sy);
    }
    context.closePath();
    context.stroke();
    for (const car of state.cars) {
      context.fillStyle = car.color;
      context.beginPath();
      context.arc(mx + car.x * sx, my + car.y * sy, car.index === 0 ? 6 : 4.5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#0d1a12';
      context.lineWidth = 1.5;
      context.stroke();
    }
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const height = 150 + lines.length * 34 + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.beginPath(); context.roundRect(x, y, width, height, 16); context.fill();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 46, PALETTE.text, 'center', '800');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 128 + i * 34, 21, PALETTE.muted, 'center');
    }
    if (prompt) text(prompt, FIELD.width / 2, y + height - 34, 23, PALETTE.lanternGlow, 'center', '700');
  }

  function drawCountdown(n) {
    if (n > 0) {
      text(String(n), FIELD.width / 2, FIELD.height / 2 - 40, 150, '#ffd166', 'center', '800');
      text('准备……', FIELD.width / 2, FIELD.height / 2 + 70, 30, PALETTE.text, 'center');
    } else {
      text('GO!', FIELD.width / 2, FIELD.height / 2 - 40, 150, '#2ee6d6', 'center', '800');
    }
  }

  function drawResults(state, bestMs) {
    const width = 720;
    const rows = state.positions.map((idx) => state.cars[idx]);
    const height = 190 + rows.length * 44 + 70;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.beginPath(); context.roundRect(x, y, width, height, 16); context.fill();
    context.textBaseline = 'alphabetic';
    text('完赛 · 锦鲤环湖赛', FIELD.width / 2, y + 66, 40, PALETTE.text, 'center', '800');
    text(`最佳总成绩 ${fmtMs(bestMs)}`, FIELD.width / 2, y + 104, 20, PALETTE.muted, 'center');
    let yy = y + 156;
    rows.forEach((car, i) => {
      const isPlayer = car.index === 0;
      if (isPlayer) {
        context.fillStyle = 'rgba(41,182,246,0.22)';
        context.fillRect(x + 16, yy - 30, width - 32, 40);
      }
      text(`${i + 1}`, x + 48, yy, 22, isPlayer ? '#29b6f6' : PALETTE.text, 'left', '800');
      text(car.name, x + 92, yy, 22, PALETTE.text, 'left');
      text(car.finished ? fmtMs(car.finishMs) : `第 ${Math.min(car.lap, TOTAL_LAPS)} 圈`, x + width - 300, yy, 22, PALETTE.text, 'left');
      text(`最快 ${fmtMs(car.bestLapMs)}`, x + width - 28, yy, 19, PALETTE.muted, 'right');
      yy += 44;
    });
    text('按 空格 再跑一次 · R 重开', FIELD.width / 2, y + height - 30, 21, PALETTE.lanternGlow, 'center', '700');
  }

  function draw(state, screen, extras) {
    buildDecorations(state.track);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGrass();
    drawPond(state.elapsed);
    drawTrack(state);
    drawTrees();
    for (const car of state.cars) drawCar(car);
    if (screen === SCREEN_TITLE) {
      drawHud(state, extras);
      drawPanel('锦鲤环湖赛', [
        'Koi Pond Circuit · 3 圈环湖竞速，3 位 AI 对手同场',
        '↑ / W 加速 · ↓ / S 刹车倒车 · ← → 转向 · P 暂停 · M 静音',
        '压过青色加速带提速，收集灯笼再加速，冲线别出赛道',
        '',
      ], '按 空格 或点一下 开始比赛');
      return;
    }
    drawHud(state, extras);
    if (extras.banner && screen === SCREEN_PLAY) {
      const pos = state.positions.indexOf(0) + 1;
      context.textBaseline = 'alphabetic';
      text(`🏁 冲线！第 ${pos} 名`, FIELD.width / 2, 300, 58, '#ffd166', 'center', '800');
    }
    if (screen === SCREEN_COUNTDOWN) drawCountdown(extras.countdown || 3);
    else if (screen === SCREEN_PAUSED) {
      drawPanel('暂停', ['湖水在等你，锦鲤也是。'], '按 P 继续');
    } else if (screen === SCREEN_OVER) {
      drawResults(state, extras.bestMs || 0);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
