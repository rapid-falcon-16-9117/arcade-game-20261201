// The screenshot scenes behind ?shot=start|play|wave|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot (chase the
// nearest orb, keep clear of enemies, fire at the nearest one), so the frame is what a short
// game really looks like and the same seed always gives the same frame.
import { FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const SAMPLE = 1 / 30;
/** How far ahead, in seconds, the autopilot checks each way it could move. */
const HORIZON_PLAY = 0.6;
const HORIZON_WAVE = 0.6;
const HORIZON_END = 0.15;

/** Is the ship safe at (x, y) right now, with a little margin around every enemy? */
function safeAt(state, x, y) {
  for (const e of state.enemies) {
    if (!e.active) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const r = e.radius + PLAYER.radius + 12;
    if (dx * dx + dy * dy < r * r) return false;
  }
  for (const b of state.enemyBullets) {
    if (!b.active) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const r = PLAYER.radius + 14;
    if (dx * dx + dy * dy < r * r) return false;
  }
  return true;
}

/** Steer toward the nearest orb while staying out of enemy reach; fire at the nearest enemy. */
function autopilot(state, horizon) {
  const player = state.player;
  let orb = null;
  let orbDist = Infinity;
  for (const o of state.orbs) {
    if (!o.active) continue;
    const d = Math.hypot(o.x - player.x, o.y - player.y);
    if (d < orbDist) {
      orbDist = d;
      orb = o;
    }
  }
  const targetX = orb !== null ? orb.x : FIELD.width / 2;
  const targetY = orb !== null ? orb.y : FIELD.height / 2;
  // Try the eight compass directions plus staying still; prefer the one that heads for the
  // target and stays safe for the horizon, else the one that stays safe longest.
  const dirs = [
    [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];
  let best = { x: 0, y: 0 };
  let bestScore = -Infinity;
  for (const [dx, dy] of dirs) {
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;
    let safeTime = horizon;
    for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
      const x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, player.x + nx * PLAYER.speed * t));
      const y = Math.min(FIELD.height - PLAYER.radius, Math.max(PLAYER.radius, player.y + ny * PLAYER.speed * t));
      if (!safeAt(state, x, y)) {
        safeTime = t;
        break;
      }
    }
    const tx = targetX - player.x;
    const ty = targetY - player.y;
    const toward = (tx * nx + ty * ny) / Math.max(1, Math.hypot(tx, ty));
    const score = safeTime * 10 + toward;
    if (score > bestScore) {
      bestScore = score;
      best = { x: nx, y: ny };
    }
  }
  // Aim at the nearest enemy.
  let enemy = null;
  let enemyDist = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d < enemyDist) {
      enemyDist = d;
      enemy = e;
    }
  }
  const aim = enemy === null
    ? { x: 1, y: 0 }
    : { x: (enemy.x - player.x) / Math.max(1, enemyDist), y: (enemy.y - player.y) / Math.max(1, enemyDist) };
  return { move: best, aim, firing: enemy !== null };
}

/** How many enemies are on the field right now. */
function aliveCount(state) {
  let n = 0;
  for (const e of state.enemies) if (e.active) n += 1;
  return n;
}

/**
 * Set `world` to the named scene (start, play, wave or end; any other name is start) and return
 * the screen to draw over it and the best score to show. The play and wave scenes stop at the
 * first busy moment of their wave, so the frame shows a real swarm; the end scene's pilot
 * looks only a moment ahead, so it scores a real run and is caught out once the waves speed up.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { x: 0, y: 0 }, { x: 1, y: 0 }, false, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Wave 2 with at least 6 invaders on the field: the second enemy kind has joined.
    for (let index = 0; index < 60 / STEP; index += 1) {
      const pilot = autopilot(world.state, HORIZON_PLAY);
      if (world.step(STEP, pilot.move, pilot.aim, pilot.firing, false) & EVENT_OVER) break;
      if (world.state.wave === 2 && aliveCount(world.state) >= 6) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'wave') {
    // Wave 5 with at least 10 invaders on the field: tanks and stingers are in the mix.
    for (let index = 0; index < 200 / STEP; index += 1) {
      const pilot = autopilot(world.state, HORIZON_WAVE);
      if (world.step(STEP, pilot.move, pilot.aim, pilot.firing, false) & EVENT_OVER) break;
      if (world.state.wave === 5 && aliveCount(world.state) >= 10) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  for (let index = 0; index < 240 / STEP; index += 1) {
    const pilot = autopilot(world.state, HORIZON_END);
    if (world.step(STEP, pilot.move, pilot.aim, pilot.firing, false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
