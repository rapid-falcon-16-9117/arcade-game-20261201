// The game's rules and state, with no drawing and no browser in it: the player's ship, five
// enemy types, bullets, energy orbs, power-ups, waves, combo scoring, lives and level. step()
// advances one fixed step and returns what happened as bit flags, so the caller can react
// without the world knowing about screens or sound. Nothing here allocates after createWorld.
import {
  CLOSE_KILL_BONUS, CLOSE_KILL_RADIUS, COMBO, ENEMIES, FIELD, LIVES, ORB, PLAYER,
  POOL, POWERUP_DROP_CHANCE, POWERUPS, STINGER, WAVE, WAVES, WAVE_MIX,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_ORB = 4;
export const EVENT_OVER = 8;
export const EVENT_WAVE = 16;
export const EVENT_POWERUP = 32;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function circleHit(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  const r = ar + br;
  return dx * dx + dy * dy < r * r;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, radius: PLAYER.radius,
    invulnerable: 0, fireTimer: 0, shield: false,
    rapid: 0, spread: 0, magnet: 0,
  };
  const enemies = [];
  for (let i = 0; i < POOL.enemies; i += 1) {
    enemies.push({ active: false, type: 'drone', x: 0, y: 0, vx: 0, vy: 0, hp: 1, radius: 15, phase: 0, shootTimer: 0 });
  }
  const bullets = [];
  for (let i = 0; i < POOL.bullets; i += 1) bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0 });
  const enemyBullets = [];
  for (let i = 0; i < POOL.enemyBullets; i += 1) enemyBullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0 });
  const orbs = [];
  for (let i = 0; i < POOL.orbs; i += 1) orbs.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0 });
  const powerups = [];
  for (let i = 0; i < POOL.powerups; i += 1) powerups.push({ active: false, kind: 'shield', x: 0, y: 0, vy: 0 });

  const state = {
    player, enemies, bullets, enemyBullets, orbs, powerups,
    score: 0, lives: LIVES, wave: 1, elapsed: 0,
    combo: 0, comboTimer: 0, multiplier: 1,
    spawned: 0, spawnTimer: 0, intermission: 0, waveClear: false,
    kills: 0, orbsCollected: 0, closeKills: 0, shotsFired: 0,
  };

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.invulnerable = 0;
    player.fireTimer = 0;
    player.shield = false;
    player.rapid = 0;
    player.spread = 0;
    player.magnet = 0;
    for (const e of enemies) e.active = false;
    for (const b of bullets) b.active = false;
    for (const b of enemyBullets) b.active = false;
    for (const o of orbs) o.active = false;
    for (const p of powerups) p.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.elapsed = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.spawned = 0;
    state.spawnTimer = 0.8;
    state.intermission = 0;
    state.waveClear = false;
    state.kills = 0;
    state.orbsCollected = 0;
    state.closeKills = 0;
    state.shotsFired = 0;
  }

  function free(list) {
    for (let i = 0; i < list.length; i += 1) if (!list[i].active) return list[i];
    return null;
  }

  function spawnEdge() {
    // Spawn just outside one of the four edges, never on top of the player.
    const side = Math.floor(random() * 4);
    const m = 30;
    if (side === 0) return { x: random() * FIELD.width, y: -m };
    if (side === 1) return { x: FIELD.width + m, y: random() * FIELD.height };
    if (side === 2) return { x: random() * FIELD.width, y: FIELD.height + m };
    return { x: -m, y: random() * FIELD.height };
  }

  function spawnEnemy(type) {
    const e = free(enemies);
    if (e === null) return;
    const def = ENEMIES[type];
    const at = spawnEdge();
    e.active = true;
    e.type = type;
    e.x = at.x;
    e.y = at.y;
    e.hp = def.hp;
    e.radius = def.radius;
    e.phase = random() * Math.PI * 2;
    e.shootTimer = STINGER.shootInterval * (0.5 + random());
    const toward = Math.atan2(player.y - e.y, player.x - e.x);
    e.vx = Math.cos(toward) * def.speed;
    e.vy = Math.sin(toward) * def.speed;
  }

  function spawnOrb(x, y) {
    const o = free(orbs);
    if (o === null) return;
    o.active = true;
    o.x = x;
    o.y = y;
    const a = random() * Math.PI * 2;
    o.vx = Math.cos(a) * 60;
    o.vy = Math.sin(a) * 60;
    o.age = 0;
  }

  function spawnPowerup(x, y) {
    const p = free(powerups);
    if (p === null) return;
    const kinds = Object.keys(POWERUPS);
    p.active = true;
    p.kind = kinds[Math.floor(random() * kinds.length)];
    p.x = x;
    p.y = y;
    p.vy = 40;
  }

  function fireBullet(aim) {
    const interval = player.rapid > 0 ? PLAYER.fireInterval / 2 : PLAYER.fireInterval;
    if (player.fireTimer > 0) return;
    player.fireTimer = interval;
    state.shotsFired += 1;
    const angles = player.spread > 0 ? [-0.22, 0, 0.22] : [0];
    for (const offset of angles) {
      const b = free(bullets);
      if (b === null) break;
      const base = Math.atan2(aim.y, aim.x) + offset;
      b.active = true;
      b.x = player.x + Math.cos(base) * (player.radius + 6);
      b.y = player.y + Math.sin(base) * (player.radius + 6);
      b.vx = Math.cos(base) * PLAYER.bulletSpeed;
      b.vy = Math.sin(base) * PLAYER.bulletSpeed;
    }
  }

  function killEnemy(e, events) {
    const def = ENEMIES[e.type];
    e.active = false;
    state.kills += 1;
    let points = def.score * state.multiplier;
    if (distance(e.x, e.y, player.x, player.y) <= CLOSE_KILL_RADIUS) {
      points += CLOSE_KILL_BONUS;
      state.closeKills += 1;
    }
    state.score += points;
    events.value |= EVENT_KILL;
    spawnOrb(e.x, e.y);
    if (e.type === 'splitter') {
      for (let i = 0; i < 2; i += 1) {
        const s = free(enemies);
        if (s === null) break;
        s.active = true;
        s.type = 'spark';
        s.x = e.x + (i === 0 ? -14 : 14);
        s.y = e.y;
        s.hp = ENEMIES.spark.hp;
        s.radius = ENEMIES.spark.radius;
        s.phase = random() * Math.PI * 2;
        const a = Math.atan2(player.y - s.y, player.x - s.x) + (i === 0 ? -0.5 : 0.5);
        s.vx = Math.cos(a) * ENEMIES.spark.speed;
        s.vy = Math.sin(a) * ENEMIES.spark.speed;
        s.shootTimer = 0;
      }
    }
    if (random() < POWERUP_DROP_CHANCE) spawnPowerup(e.x, e.y);
  }

  function hurtPlayer(events) {
    if (player.invulnerable > 0) return events.value;
    if (player.shield) {
      player.shield = false;
      player.invulnerable = PLAYER.invulnerable;
      return events.value;
    }
    state.lives -= 1;
    player.invulnerable = PLAYER.invulnerable;
    state.combo = 0;
    state.multiplier = 1;
    events.value |= EVENT_HIT;
    if (state.lives <= 0) events.value |= EVENT_OVER;
    return events.value;
  }

  function aliveEnemies() {
    let n = 0;
    for (const e of enemies) if (e.active) n += 1;
    return n;
  }

  /**
   * One fixed step. `move` is {x, y} (-1..1 each), `aim` the fire direction, `firing`
   * whether the trigger is held. With `attract` set (the title screen's backdrop) the world
   * idles: a few drones drift and nothing scores, so the title has a living backdrop.
   */
  function step(dt, move, aim, firing, attract) {
    const events = { value: 0 };
    state.elapsed += dt;

    if (attract) {
      if (state.spawnTimer <= 0 && aliveEnemies() < 5) {
        spawnEnemy('drone');
        state.spawnTimer = 1.6;
      }
      state.spawnTimer -= dt;
      for (const e of enemies) {
        if (!e.active) continue;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.x < -60 || e.x > FIELD.width + 60 || e.y < -60 || e.y > FIELD.height + 60) e.active = false;
      }
      return 0;
    }

    // --- player ---
    const len = Math.hypot(move.x, move.y);
    if (len > 0) {
      player.x = Math.min(FIELD.width - player.radius, Math.max(player.radius, player.x + (move.x / len) * PLAYER.speed * dt));
      player.y = Math.min(FIELD.height - player.radius, Math.max(player.radius, player.y + (move.y / len) * PLAYER.speed * dt));
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.fireTimer > 0) player.fireTimer -= dt;
    if (player.rapid > 0) player.rapid = Math.max(0, player.rapid - dt);
    if (player.spread > 0) player.spread = Math.max(0, player.spread - dt);
    if (player.magnet > 0) player.magnet = Math.max(0, player.magnet - dt);
    if (firing) fireBullet(aim);

    // --- combo decay ---
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }

    // --- wave flow ---
    const budget = WAVE.budget(state.wave);
    if (state.intermission > 0) {
      state.intermission -= dt;
      if (state.intermission <= 0 && state.waveClear) {
        state.wave = Math.min(WAVES, state.wave + 1);
        state.spawned = 0;
        state.spawnTimer = 0.6;
        state.waveClear = false;
        events.value |= EVENT_WAVE;
      }
    } else {
      if (state.spawned < budget) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          const mix = WAVE_MIX[state.wave - 1];
          spawnEnemy(mix[Math.floor(random() * mix.length)]);
          state.spawned += 1;
          const interval = Math.max(
            WAVE.minSpawnInterval,
            WAVE.spawnInterval * WAVE.spawnScale ** (state.wave - 1),
          );
          state.spawnTimer = interval;
        }
      } else if (aliveEnemies() === 0) {
        state.score += WAVE.clearBonus(state.wave);
        state.intermission = WAVE.intermission;
        state.waveClear = true;
        events.value |= EVENT_WAVE;
      }
    }

    // --- enemies ---
    for (const e of enemies) {
      if (!e.active) continue;
      const def = ENEMIES[e.type];
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      if (e.type === 'drone' || e.type === 'spark') {
        e.vx = (dx / dist) * def.speed;
        e.vy = (dy / dist) * def.speed;
      } else if (e.type === 'weaver') {
        e.phase += dt * 3;
        const base = Math.atan2(dy, dx);
        const perp = base + Math.PI / 2;
        e.vx = Math.cos(base) * def.speed + Math.cos(e.phase) * 90 * Math.cos(perp);
        e.vy = Math.sin(base) * def.speed + Math.cos(e.phase) * 90 * Math.sin(perp);
      } else if (e.type === 'tank') {
        e.vx = (dx / dist) * def.speed;
        e.vy = (dy / dist) * def.speed;
      } else if (e.type === 'stinger') {
        // Keeps its distance and shoots: approaches until 320px, then strafes.
        if (dist > 340) {
          e.vx = (dx / dist) * def.speed;
          e.vy = (dy / dist) * def.speed;
        } else {
          e.vx = (-dy / dist) * def.speed * 0.7;
          e.vy = (dx / dist) * def.speed * 0.7;
        }
        e.shootTimer -= dt;
        if (e.shootTimer <= 0) {
          e.shootTimer = STINGER.shootInterval;
          const b = free(enemyBullets);
          if (b !== null) {
            b.active = true;
            b.x = e.x;
            b.y = e.y;
            b.vx = (dx / dist) * STINGER.bulletSpeed;
            b.vy = (dy / dist) * STINGER.bulletSpeed;
          }
        }
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.x < -80 || e.x > FIELD.width + 80 || e.y < -80 || e.y > FIELD.height + 80) {
        // A lost enemy re-enters from the opposite edge instead of vanishing.
        e.x = Math.min(FIELD.width + 40, Math.max(-40, e.x));
        e.y = Math.min(FIELD.height + 40, Math.max(-40, e.y));
        if (e.x <= -40 || e.x >= FIELD.width + 40 || e.y <= -40 || e.y >= FIELD.height + 40) e.active = false;
      }
      if (circleHit(e.x, e.y, e.radius, player.x, player.y, player.radius)) {
        events.value = hurtPlayer(events);
        if (events.value & EVENT_OVER) return events.value;
        // A hit enemy bounces off instead of sticking to the ship.
        e.x -= e.vx * dt * 4;
        e.y -= e.vy * dt * 4;
      }
    }

    // --- player bullets vs enemies ---
    for (const b of bullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false;
        continue;
      }
      for (const e of enemies) {
        if (!e.active) continue;
        if (circleHit(b.x, b.y, PLAYER.bulletRadius, e.x, e.y, e.radius)) {
          b.active = false;
          e.hp -= 1;
          if (e.hp <= 0) killEnemy(e, events);
          break;
        }
      }
    }

    // --- enemy bullets vs player ---
    for (const b of enemyBullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false;
        continue;
      }
      if (circleHit(b.x, b.y, STINGER.bulletRadius, player.x, player.y, player.radius)) {
        b.active = false;
        events.value = hurtPlayer(events);
        if (events.value & EVENT_OVER) return events.value;
      }
    }

    // --- orbs: drift, age out, magnetise, collect ---
    for (const o of orbs) {
      if (!o.active) continue;
      o.age += dt;
      if (o.age > ORB.lifetime) {
        o.active = false;
        continue;
      }
      const d = distance(o.x, o.y, player.x, player.y);
      if (player.magnet > 0 && d < ORB.magnetRadius) {
        o.vx = ((player.x - o.x) / Math.max(1, d)) * 420;
        o.vy = ((player.y - o.y) / Math.max(1, d)) * 420;
      } else {
        o.vx *= 0.98;
        o.vy *= 0.98;
      }
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (circleHit(o.x, o.y, ORB.radius, player.x, player.y, player.radius + 6)) {
        o.active = false;
        state.orbsCollected += 1;
        state.combo += 1;
        state.comboTimer = COMBO.decay;
        state.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.combo / COMBO.perStep));
        state.score += ORB.points * state.multiplier;
        events.value |= EVENT_ORB;
      }
    }

    // --- power-ups: drift down, collect ---
    for (const p of powerups) {
      if (!p.active) continue;
      p.y += p.vy * dt;
      if (p.y > FIELD.height + 20) {
        p.active = false;
        continue;
      }
      if (circleHit(p.x, p.y, 16, player.x, player.y, player.radius + 6)) {
        p.active = false;
        const def = POWERUPS[p.kind];
        if (p.kind === 'shield') player.shield = true;
        else if (p.kind === 'rapid') player.rapid = def.duration;
        else if (p.kind === 'spread') player.spread = def.duration;
        else if (p.kind === 'magnet') player.magnet = def.duration;
        else if (p.kind === 'heart') state.lives = Math.min(PLAYER.maxLives, state.lives + 1);
        events.value |= EVENT_POWERUP;
      }
    }

    return events.value;
  }

  reset();
  return { state, reset, step };
}
