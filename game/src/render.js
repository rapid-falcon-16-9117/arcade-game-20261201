// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Neon
// vector shapes on a starfield, canvas text for the HUD and the panels. Text that holds a number
// is rebuilt only when the number changes, so a frame allocates nothing.
import { FIELD, FONT, LIVES, PALETTE, POWERUPS } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const LIFE_SIZE = 20;
const LIFE_GAP = 8;

/** A fixed starfield, seeded once so every frame draws the same sky. */
const STARS = (() => {
  const rand = createRandom(20261201);
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({ x: rand() * FIELD.width, y: rand() * FIELD.height, r: 0.6 + rand() * 1.6, a: 0.25 + rand() * 0.6 });
  }
  return stars;
})();

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function polygon(context, x, y, radius, sides, rotation) {
  context.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const a = rotation + (i / sides) * Math.PI * 2;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius;
    if (i === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const comboLabel = cachedLabel('COMBO x');
  const killsLabel = cachedLabel('KILLS ');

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
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawBackground() {
    context.fillStyle = PALETTE.field;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    for (let x = 80; x < FIELD.width; x += 80) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, FIELD.height);
      context.stroke();
    }
    for (let y = 80; y < FIELD.height; y += 80) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
      context.stroke();
    }
    for (const star of STARS) {
      context.globalAlpha = star.a;
      context.fillStyle = PALETTE.star;
      context.fillRect(star.x, star.y, star.r, star.r);
    }
    context.globalAlpha = 1;
  }

  function drawShip(state, t) {
    const player = state.player;
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;
    const x = player.x;
    const y = player.y;
    if (player.shield) {
      context.strokeStyle = POWERUPS.shield.color;
      context.lineWidth = 2;
      context.globalAlpha = 0.7 + 0.3 * Math.sin(t * 6);
      context.beginPath();
      context.arc(x, y, player.radius + 10, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    context.save();
    context.translate(x, y);
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(-12, -12);
    context.lineTo(-6, 0);
    context.lineTo(-12, 12);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.arc(2, 0, 5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawEnemy(e, t) {
    const colors = { drone: '#ff5d73', weaver: '#ff9f43', tank: '#c56cf0', splitter: '#2ed573', spark: '#7bed9f', stinger: '#eccc68' };
    context.fillStyle = colors[e.type] ?? '#ffffff';
    context.strokeStyle = colors[e.type] ?? '#ffffff';
    if (e.type === 'drone') {
      polygon(context, e.x, e.y, e.radius, 4, t * 1.5);
      context.fill();
    } else if (e.type === 'weaver') {
      context.beginPath();
      context.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      context.fill();
      context.lineWidth = 2;
      context.beginPath();
      context.arc(e.x, e.y, e.radius + 6, 0, Math.PI * 2);
      context.stroke();
    } else if (e.type === 'tank') {
      polygon(context, e.x, e.y, e.radius, 6, 0);
      context.fill();
      context.fillStyle = '#0b1026';
      polygon(context, e.x, e.y, e.radius * 0.45, 6, 0);
      context.fill();
    } else if (e.type === 'splitter') {
      context.fillRect(e.x - e.radius, e.y - e.radius, e.radius * 2, e.radius * 2);
      context.fillStyle = '#0b1026';
      context.fillRect(e.x - 4, e.y - 4, 8, 8);
    } else if (e.type === 'spark') {
      polygon(context, e.x, e.y, e.radius, 3, t * 4);
      context.fill();
    } else if (e.type === 'stinger') {
      polygon(context, e.x, e.y, e.radius, 5, t * 0.8);
      context.fill();
      context.fillStyle = '#0b1026';
      context.beginPath();
      context.arc(e.x, e.y, 5, 0, Math.PI * 2);
      context.fill();
    }
    // Tank health pips: how many hits it still takes.
    if (e.type === 'tank') {
      context.fillStyle = '#ffffff';
      for (let i = 0; i < e.hp; i += 1) context.fillRect(e.x - 12 + i * 9, e.y - e.radius - 12, 6, 4);
    }
  }

  function drawField(state, t) {
    drawBackground();
    for (const o of state.orbs) {
      if (!o.active) continue;
      const pulse = 0.7 + 0.3 * Math.sin(t * 8 + o.x);
      context.globalAlpha = pulse;
      context.fillStyle = PALETTE.orb;
      context.beginPath();
      context.arc(o.x, o.y, 7, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
    }
    for (const p of state.powerups) {
      if (!p.active) continue;
      const def = POWERUPS[p.kind];
      context.fillStyle = def.color;
      context.beginPath();
      context.arc(p.x, p.y, 15, 0, Math.PI * 2);
      context.fill();
      text(p.kind === 'heart' ? '♥' : def.label[0], p.x, p.y + 5, 16, '#ffffff', 'center');
    }
    for (const e of state.enemies) if (e.active) drawEnemy(e, t);
    for (const b of state.bullets) {
      if (!b.active) continue;
      context.fillStyle = PALETTE.bullet;
      context.beginPath();
      context.arc(b.x, b.y, 5, 0, Math.PI * 2);
      context.fill();
    }
    for (const b of state.enemyBullets) {
      if (!b.active) continue;
      context.fillStyle = PALETTE.enemyBullet;
      context.beginPath();
      context.arc(b.x, b.y, 6, 0, Math.PI * 2);
      context.fill();
    }
    drawShip(state, t);
  }

  function drawLives(state) {
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    text('LIVES', firstLife - 12, 22, 24, PALETTE.text, 'right');
    for (let life = 0; life < LIVES; life += 1) {
      const x = firstLife + life * (LIFE_SIZE + LIFE_GAP);
      context.fillStyle = life < state.lives ? PALETTE.player : '#2a3040';
      context.beginPath();
      context.moveTo(x + 16, 24);
      context.lineTo(x, 32);
      context.lineTo(x + 8, 40);
      context.lineTo(x + 16, 40);
      context.closePath();
      context.fill();
    }
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 24, 20, 28, PALETTE.text, 'left');
    text(waveLabel(state.wave), FIELD.width / 2, 20, 28, PALETTE.text, 'center');
    drawLives(state);
    if (state.multiplier > 1) {
      text(comboLabel(state.multiplier), 24, 56, 22, PALETTE.orb, 'left');
      context.fillStyle = '#2a3040';
      context.fillRect(24, 84, 120, 6);
      context.fillStyle = PALETTE.orb;
      context.fillRect(24, 84, 120 * Math.max(0, state.comboTimer / 4), 6);
    }
    // Active power-up timers, bottom-left.
    let slot = 0;
    const timers = [
      ['RAPID', state.player.rapid, 10, POWERUPS.rapid.color],
      ['SPREAD', state.player.spread, 10, POWERUPS.spread.color],
      ['MAGNET', state.player.magnet, 10, POWERUPS.magnet.color],
    ];
    for (const [name, left, total, color] of timers) {
      if (left <= 0) continue;
      const y = FIELD.height - 28 - slot * 26;
      text(name, 24, y - 4, 18, color, 'left');
      context.fillStyle = '#2a3040';
      context.fillRect(110, y, 120, 8);
      context.fillStyle = color;
      context.fillRect(110, y, 120 * (left / total), 8);
      slot += 1;
    }
    if (state.player.shield) text('SHIELD READY', 24, FIELD.height - 28 - slot * 26 - 4, 18, POWERUPS.shield.color, 'left');
    if (state.intermission > 0 && state.waveClear) {
      text(`WAVE ${state.wave} CLEAR  +${100 * state.wave}`, FIELD.width / 2, 100, 30, PALETTE.orb, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.orb, 'center');
  }

  const TITLE_LINES = [
    'Harvest energy orbs. Blast the 5 invader kinds.',
    'WASD / arrows to move · mouse to aim · click to fire',
    '12 waves · 5 power-ups · combo up to x8 · close kills pay +50.',
    '',
  ];
  const PAUSED_LINES = ['The invaders will wait for you.'];
  const OVER_LINES = ['', '', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, t) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state, t);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = bestLabel(best);
      drawPanel('NEON HARVEST', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      OVER_LINES[2] = killsLabel(state.kills);
      OVER_LINES[3] = `Waves cleared ${state.wave - 1} of 12 · orbs ${state.orbsCollected}`;
      drawPanel('Game over', OVER_LINES, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, viewScale: () => view.scale };
}
