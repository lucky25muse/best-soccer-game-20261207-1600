// Pitch Rivals — 5-a-side arcade football. Every tuning number and colour lives here.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window, so no
// rule below depends on the actual screen size.

export const FIELD = { width: 1280, height: 720 };

/** The grass rectangle. Goals stand on the two short sides, at x0 (home's goal) and x1 (away's). */
export const PITCH = { x0: 64, y0: 116, x1: 1216, y1: 688 };

/** Goal geometry: the mouth is 2*half tall, centred on the pitch; depth is how far the net reaches past the line. */
export const GOAL = { half: 92, depth: 28 };

export const CENTER = { x: (PITCH.x0 + PITCH.x1) / 2, y: (PITCH.y0 + PITCH.y1) / 2 };

/** The simulation runs at a fixed 60 steps a second whatever the display does. */
export const STEP = 1 / 60;

/** Real seconds in a match. 150 s of play reads as a 90-minute match on the clock. */
export const MATCH_SECONDS = 150;

export const BALL = {
  radius: 11,
  friction: 1.4,        // per second, exponential damping of rolling speed
  wallBounce: 0.62,
  gravity: 1500,        // px/s^2 for a lofted shot
  lift: 0.16,           // share of horizontal speed turned into vertical launch
  maxZ: 220,
};

export const PLAYER = {
  radius: 15,
  baseSpeed: 232,
  sprintSpeed: 312,
  accel: 1400,
  friction: 8,
  controlRadius: 30,    // how near a loose ball a player can take it
  tackleRadius: 34,
  stamina: 1,
  sprintDrain: 0.34,    // per second while sprinting
  staminaRecover: 0.22,
  kickCooldown: 0.28,
};

/** How the two sides line up, in fractions of the pitch, for the side attacking right (+x). */
export const FORMATION = [
  { role: 'GK', rx: 0.07, ry: 0.5 },
  { role: 'LB', rx: 0.27, ry: 0.26 },
  { role: 'RB', rx: 0.27, ry: 0.74 },
  { role: 'CM', rx: 0.48, ry: 0.5 },
  { role: 'ST', rx: 0.66, ry: 0.5 },
];

export const TEAMS = {
  home: {
    name: 'Meadow FC',
    short: 'MFC',
    primary: '#2f6fed',
    dark: '#1b46a8',
    trim: '#eaf1ff',
    keeper: '#28c46a',
    attack: 1,          // attacks +x (right goal)
  },
  away: {
    name: 'Riverton Rovers',
    short: 'RVR',
    primary: '#e5484d',
    dark: '#a81f2c',
    trim: '#ffe9ea',
    keeper: '#f2a13c',
    attack: -1,         // attacks -x (left goal)
  },
};

export const PALETTE = {
  backdrop: '#0d1512',
  grass: '#2f8f4e',
  grassAlt: '#2a8447',
  line: '#eef7ee',
  net: '#d7e8db',
  crowd: ['#243a33', '#2c4a3f', '#39574a', '#4a6a58', '#6a8f76'],
  panel: '#12211b',
  panelEdge: '#2c4a3f',
  text: '#f2f7f3',
  muted: '#9db3a6',
  accent: '#ffd24a',
  home: '#2f6fed',
  away: '#e5484d',
  ball: '#ffffff',
  ballDark: '#20262b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif';

/** How long the goal celebration holds before the kick-off, in seconds. */
export const CELEBRATE_SECONDS = 2.6;

/** Local best-of record between visits (this browser only). */
export const BEST_KEY = 'pitch-rivals.best';
