// The circuit: a closed Catmull-Rom spline through control points around a
// central koi pond. Samples are evenly spaced along the loop; every sample
// knows its position, heading and distance from the start/finish line.
const CONTROL = [
  [640, 622], [880, 622], [1060, 580], [1150, 470], [1120, 330],
  [1000, 235], [830, 185], [650, 172], [470, 190], [330, 245],
  [225, 335], [185, 460], [235, 570], [400, 628],
];
const SAMPLES = 720;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const n = CONTROL.length;
  const pts = [];
  const per = SAMPLES / n;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < per; k += 1) {
      pts.push(catmull(p0, p1, p2, p3, k / per));
    }
  }
  const cum = new Array(pts.length + 1).fill(0);
  for (let i = 1; i <= pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    cum[i] = cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[pts.length];
  const angle = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const r = pts[(i - 1 + pts.length) % pts.length];
    return Math.atan2(q[1] - r[1], q[0] - r[0]);
  });
  return { points: pts, cum, length, angle, count: pts.length };
}

/** Sample index nearest to (x, y), searched around `hint` (the last known index). */
export function nearestIndex(track, x, y, hint) {
  const n = track.count;
  let best = hint;
  let bestD = Infinity;
  for (let d = -36; d <= 36; d += 1) {
    const i = (((hint + d) % n) + n) % n;
    const p = track.points[i];
    const dd = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (dd < bestD) { bestD = dd; best = i; }
  }
  // If the car is far from the hint (start, reset, big jump), fall back to a full scan.
  if (bestD > 120 * 120) {
    for (let i = 0; i < n; i += 1) {
      const p = track.points[i];
      const dd = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (dd < bestD) { bestD = dd; best = i; }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Point on the centreline `ahead` pixels beyond distance `s` along the loop. */
export function pointAt(track, s, ahead) {
  let d = ((s + ahead) % track.length + track.length) % track.length;
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] < d) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const segLen = track.cum[i + 1] - track.cum[i] || 1;
  const f = Math.min(1, Math.max(0, (d - track.cum[i]) / segLen));
  const a = track.points[i];
  const b = track.points[(i + 1) % track.count];
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, angle: track.angle[i], index: i };
}

/** Signed lateral offset of (x, y) from the centreline at sample `index`. */
export function lateralOffset(track, index, x, y) {
  const p = track.points[index];
  const a = track.angle[index];
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  return (x - p[0]) * nx + (y - p[1]) * ny;
}
