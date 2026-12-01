// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 360,
  fireInterval: 0.22,
  bulletSpeed: 720,
  bulletRadius: 5,
  invulnerable: 2.0,
  maxLives: 5,
};

export const LIVES = 3;

/** 12 waves: each wave's spawn budget and the enemy mix it unlocks. */
export const WAVES = 12;
export const WAVE = {
  /** Seconds between spawns at wave 1; shrinks each wave. */
  spawnInterval: 0.8,
  spawnScale: 0.88,
  minSpawnInterval: 0.28,
  /** Enemies to spawn in wave n (1-based). */
  budget: (wave) => 8 + wave * 4,
  /** Seconds of calm between waves, with a wave-clear bonus. */
  intermission: 3.0,
  clearBonus: (wave) => 100 * wave,
};

/** The 5 enemy types. speed is px/s, score is base points, hp is hits to kill. */
export const ENEMIES = {
  drone:    { hp: 1, speed: 130, radius: 15, score: 50,  color: '#ff5d73' },
  weaver:   { hp: 1, speed: 165, radius: 14, score: 75,  color: '#ff9f43' },
  tank:     { hp: 3, speed: 58,  radius: 26, score: 150, color: '#c56cf0' },
  splitter: { hp: 2, speed: 105, radius: 19, score: 100, color: '#2ed573' },
  spark:    { hp: 1, speed: 205, radius: 9,  score: 25,  color: '#7bed9f' },
  stinger:  { hp: 1, speed: 92,  radius: 16, score: 120, color: '#eccc68' },
};

/** Which enemy types each wave may spawn (unlocks over waves). */
export const WAVE_MIX = [
  ['drone'],
  ['drone', 'weaver'],
  ['drone', 'weaver', 'splitter'],
  ['drone', 'weaver', 'splitter', 'stinger'],
  ['drone', 'weaver', 'splitter', 'stinger', 'tank'],
  ['drone', 'weaver', 'splitter', 'stinger', 'tank'],
  ['weaver', 'splitter', 'stinger', 'tank'],
  ['drone', 'weaver', 'splitter', 'stinger', 'tank'],
  ['weaver', 'splitter', 'stinger', 'tank', 'drone'],
  ['drone', 'weaver', 'splitter', 'stinger', 'tank'],
  ['weaver', 'splitter', 'stinger', 'tank'],
  ['drone', 'weaver', 'splitter', 'stinger', 'tank'],
];

export const STINGER = { shootInterval: 2.4, bulletSpeed: 260, bulletRadius: 6 };

/** The 5 power-ups: drop chance on kill, duration in seconds (0 = instant). */
export const POWERUPS = {
  shield: { duration: 0,  label: 'SHIELD', color: '#70a1ff' },
  rapid:  { duration: 10, label: 'RAPID',  color: '#ffa502' },
  spread: { duration: 10, label: 'SPREAD', color: '#ff6b81' },
  magnet: { duration: 10, label: 'MAGNET', color: '#1e90ff' },
  heart:  { duration: 0,  label: '+1 LIFE', color: '#ff4757' },
};
export const POWERUP_DROP_CHANCE = 0.14;

/** Energy orbs: what enemies drop, what the combo feeds on. */
export const ORB = { radius: 7, points: 25, magnetRadius: 220, lifetime: 9 };

/** Combo: each orb raises it; it decays after 4 s without a pickup; multiplier caps at x8. */
export const COMBO = { decay: 4.0, perStep: 8, maxMultiplier: 8 };

/** Killing an enemy this close to the ship pays a risk bonus. */
export const CLOSE_KILL_RADIUS = 130;
export const CLOSE_KILL_BONUS = 50;

export const POOL = { bullets: 64, enemyBullets: 32, orbs: 48, powerups: 12, enemies: 48 };

export const PALETTE = {
  backdrop: '#070a18',
  field: '#0b1026',
  grid: '#141b3d',
  star: '#aab4e8',
  player: '#4fc3f7',
  playerCore: '#eaf7ff',
  bullet: '#ffe66d',
  enemyBullet: '#ff6b81',
  orb: '#f2c94c',
  panel: '#131a33',
  panelEdge: '#2c3a6e',
  text: '#eef1f5',
  muted: '#8b93a3',
  danger: '#ff5d73',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neon-harvest.best';
