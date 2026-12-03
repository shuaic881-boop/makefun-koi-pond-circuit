// Koi Pond Circuit — tuning numbers and colours in one place.
// Playfield is a fixed 1280x720 logical area; the renderer scales it to fit.
export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** 3 laps wins the race. */
export const TOTAL_LAPS = 3;

/** Half-width of the asphalt, in pixels. */
export const TRACK_HALF_WIDTH = 58;

export const CAR = {
  radius: 19,
  length: 40,
  width: 22,
  accel: 175,
  brake: 320,
  reverseAccel: 95,
  maxSpeed: 235,
  maxReverse: 70,
  turnRate: 2.6,
  drag: 0.55,
  offTrackMax: 95,
};

export const BOOST = { duration: 0.9, multiplier: 1.32, padRadius: 48 };

export const PALETTE = {
  backdrop: '#0d1a12',
  grassA: '#3f8f4f',
  grassB: '#378347',
  pond: '#2b7fb8',
  pondDeep: '#1d5f8f',
  asphalt: '#34383f',
  asphaltEdge: '#e8e4d8',
  kerbRed: '#d8443c',
  kerbWhite: '#f5f2e8',
  centreLine: '#f7d774',
  startWhite: '#f5f2e8',
  startBlack: '#1c1e22',
  tree: '#1f6b34',
  treeLight: '#2f9e4f',
  lantern: '#ff9f2e',
  lanternGlow: '#ffd166',
  boost: '#2ee6d6',
  text: '#f4f1e6',
  muted: '#c9d2b8',
  panel: 'rgba(12, 26, 18, 0.88)',
  player: '#29b6f6',
  ai: ['#ef5350', '#ffca28', '#ab47bc'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'koi-pond-circuit.best-ms';

/** Names shown on the results board. */
export const DRIVERS = [
  { name: '你 · 大肥鱼', color: PALETTE.player },
  { name: '红鲤 · 阿红', color: PALETTE.ai[0] },
  { name: '金鲤 · 阿金', color: PALETTE.ai[1] },
  { name: '紫鲤 · 阿紫', color: PALETTE.ai[2] },
];
