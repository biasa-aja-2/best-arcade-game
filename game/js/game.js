// NEON SWARM — world state + rules. Pure logic, no DOM/canvas here.
// Arena shooter: move with WASD/arrows, aim with mouse, hold click/Space
// to fire. Kill streaks build a combo multiplier; waves get faster and
// meaner; 3 lives; power-ups drop from kills.
import { mulberry32, pick, randRange } from './rng.js';

export const W = 1280;
export const H = 720;
export const STEP = 1 / 60;

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

export const EVENT_OVER = 1;

const ENEMY_TYPES = {
  drifter:  { hp: 1, speed: 62,  radius: 16, score: 50,  color: '#ff5da2' },
  chaser:   { hp: 2, speed: 148, radius: 15, score: 100, color: '#ff3b30' },
  weaver:   { hp: 2, speed: 132, radius: 15, score: 100, color: '#ff9f0a' },
  splitter: { hp: 3, speed: 92,  radius: 22, score: 150, color: '#bf5af2' },
  shooter:  { hp: 2, speed: 72,  radius: 17, score: 150, color: '#30d5ff' },
  mini:     { hp: 1, speed: 205, radius: 9,  score: 25,  color: '#d896ff' },
};

const POWERUP_TYPES = ['spread', 'rapid', 'shield'];
const POWERUP_COLORS = { spread: '#ffd60a', rapid: '#30d5ff', shield: '#64d2ff' };
const POWERUP_DUR = { spread: 10, rapid: 8, shield: 14 };

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const state = {
    seed,
    time: 0,
    screen: SCREEN_TITLE,
    score: 0,
    best: 0,
    combo: 0,
    comboTimer: 0,
    comboMax: 8,
    lives: 3,
    wave: 0,
    waveState: 'idle', // idle | spawning | fighting | banner
    waveTimer: 0,
    spawnQueue: [],
    spawnTimer: 0,
    kills: 0,
    shotsFired: 0,
    player: {
      x: W / 2, y: H / 2, vx: 0, vy: 0, radius: 14, angle: -Math.PI / 2,
      speed: 330, fireTimer: 0, invuln: 0, shield: 0, spread: 0, rapid: 0,
      thrust: 0, alive: true,
    },
    bullets: [],       // player bullets {x,y,vx,vy,r,life}
    enemyBullets: [],  // {x,y,vx,vy,r,life}
    enemies: [],       // {type,x,y,vx,vy,hp,radius,score,color,t,phase,fireTimer}
    particles: [],     // {x,y,vx,vy,life,maxLife,size,color,drag}
    rings: [],         // shockwaves {x,y,r,maxR,life,maxLife,color}
    popups: [],        // floating score text {x,y,text,life,color,size}
    powerups: [],      // {kind,x,y,vx,vy,life}
    stars: [],         // background starfield {x,y,z,tw}
    shake: 0,
    banner: null,      // {text, sub, life}
    stats: { waveClears: 0 },
  };
  for (let i = 0; i < 90; i += 1) {
    state.stars.push({ x: rng() * W, y: rng() * H, z: 0.3 + rng() * 0.7, tw: rng() * Math.PI * 2 });
  }
  return { rng, state };
}

export function waveComposition(world, wave) {
  const { rng } = world;
  const list = [];
  const count = 6 + wave * 3;
  for (let i = 0; i < count; i += 1) {
    const roll = rng();
    let type = 'drifter';
    if (wave >= 4 && roll < 0.16) type = 'shooter';
    else if (wave >= 3 && roll < 0.34) type = 'splitter';
    else if (wave >= 2 && roll < 0.52) type = 'weaver';
    else if (roll < 0.78) type = 'chaser';
    list.push(type);
  }
  return list;
}

export function startWave(world) {
  const { state } = world;
  state.wave += 1;
  state.spawnQueue = waveComposition(world, state.wave);
  state.waveState = 'spawning';
  state.spawnTimer = 0;
  state.banner = { text: `WAVE ${state.wave}`, sub: `${state.spawnQueue.length} hostiles inbound`, life: 2.2 };
}

export function spawnEnemy(world, type, x, y) {
  const { rng, state } = world;
  const def = ENEMY_TYPES[type];
  if (x === undefined) {
    // Spawn at a random edge, away from the player.
    const side = Math.floor(rng() * 4);
    const m = 30;
    if (side === 0) { x = randRange(rng, m, W - m); y = m; }
    else if (side === 1) { x = randRange(rng, m, W - m); y = H - m; }
    else if (side === 2) { x = m; y = randRange(rng, m, H - m); }
    else { x = W - m; y = randRange(rng, m, H - m); }
    const p = state.player;
    if (Math.hypot(x - p.x, y - p.y) < 220) { x = W - x; y = H - y; }
  }
  const angle = Math.atan2(state.player.y - y, state.player.x - x);
  state.enemies.push({
    type, x, y, vx: Math.cos(angle) * def.speed, vy: Math.sin(angle) * def.speed,
    hp: def.hp, radius: def.radius, score: def.score, color: def.color,
    speed: def.speed, t: rng() * Math.PI * 2, phase: randRange(rng, 0, Math.PI * 2),
    fireTimer: randRange(rng, 1.2, 2.4),
  });
}

function burst(world, x, y, color, n, speed) {
  const { rng, state } = world;
  for (let i = 0; i < n; i += 1) {
    const a = rng() * Math.PI * 2;
    const s = randRange(rng, speed * 0.3, speed);
    state.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: randRange(rng, 0.35, 0.8), maxLife: 0.8,
      size: randRange(rng, 2, 5), color, drag: 0.92,
    });
  }
}

function addRing(world, x, y, color, maxR) {
  world.state.rings.push({ x, y, r: 6, maxR, life: 0.45, maxLife: 0.45, color });
}

function addPopup(world, x, y, text, color, size) {
  world.state.popups.push({ x, y, text, life: 1.0, color, size: size || 16 });
}

function dropPowerup(world, x, y) {
  const { rng, state } = world;
  if (rng() > 0.12) return;
  const kind = pick(rng, POWERUP_TYPES);
  const a = rng() * Math.PI * 2;
  state.powerups.push({ kind, x, y, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, life: 9 });
}

export function killEnemy(world, index, awardScore) {
  const { state } = world;
  const e = state.enemies[index];
  state.enemies.splice(index, 1);
  burst(world, e.x, e.y, e.color, e.type === 'splitter' ? 26 : 16, 260);
  addRing(world, e.x, e.y, e.color, e.radius * 3.2);
  if (awardScore !== false) {
    state.combo += 1;
    state.comboTimer = 2.5;
    const mult = Math.min(state.combo, state.comboMax);
    const pts = e.score * mult;
    state.score += pts;
    state.kills += 1;
    addPopup(world, e.x, e.y, `+${pts}`, mult > 1 ? '#ffd60a' : '#ffffff', mult > 1 ? 20 : 15);
    if (state.combo > 0 && state.combo % 5 === 0) {
      addPopup(world, e.x, e.y - 26, `COMBO x${mult}!`, '#ffd60a', 22);
    }
  }
  if (e.type === 'splitter') {
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + world.rng() * 0.6;
      const def = ENEMY_TYPES.mini;
      state.enemies.push({
        type: 'mini', x: e.x + Math.cos(a) * 14, y: e.y + Math.sin(a) * 14,
        vx: Math.cos(a) * def.speed, vy: Math.sin(a) * def.speed,
        hp: 1, radius: def.radius, score: def.score, color: def.color,
        speed: def.speed, t: 0, phase: world.rng() * Math.PI * 2, fireTimer: 0,
      });
    }
  }
  dropPowerup(world, e.x, e.y);
}

export function hurtPlayer(world) {
  const { state } = world;
  const p = state.player;
  if (p.invuln > 0 || !p.alive) return false;
  if (p.shield > 0) {
    p.shield = 0;
    p.invuln = 1.2;
    addRing(world, p.x, p.y, '#64d2ff', 90);
    addPopup(world, p.x, p.y - 30, 'SHIELD DOWN', '#64d2ff', 18);
    return 'shield';
  }
  state.lives -= 1;
  state.combo = 0;
  state.comboTimer = 0;
  p.invuln = 2.0;
  state.shake = 18;
  burst(world, p.x, p.y, '#30d5ff', 30, 320);
  addRing(world, p.x, p.y, '#ff3b30', 120);
  if (state.lives <= 0) {
    p.alive = false;
    state.screen = SCREEN_OVER;
    burst(world, p.x, p.y, '#ffffff', 60, 420);
    addRing(world, p.x, p.y, '#ffffff', 200);
    return 'dead';
  }
  return 'hit';
}

// ---- per-frame update. `input` = {up,down,left,right,fire,aimX,aimY,aimActive} ----
export function step(world, dt, input, sfx) {
  const { state, rng } = world;
  const p = state.player;
  state.time += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 40);
  if (state.banner) {
    state.banner.life -= dt;
    if (state.banner.life <= 0) state.banner = null;
  }

  // Combo decay.
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }

  // Particles / rings / popups always animate (even on title, for flair).
  updateFx(world, dt);

  if (state.screen !== SCREEN_PLAY) return 0;

  // --- player movement ---
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const mag = Math.hypot(mx, my);
  if (mag > 0) { mx /= mag; my /= mag; }
  p.vx = mx * p.speed;
  p.vy = my * p.speed;
  p.x = Math.min(W - p.radius, Math.max(p.radius, p.x + p.vx * dt));
  p.y = Math.min(H - p.radius, Math.max(p.radius, p.y + p.vy * dt));
  p.thrust = mag > 0 ? 1 : Math.max(0, p.thrust - dt * 6);
  if (mag > 0 && rng() < 0.6) {
    state.particles.push({
      x: p.x - Math.cos(p.angle) * 16, y: p.y - Math.sin(p.angle) * 16,
      vx: -mx * 60 + (rng() - 0.5) * 40, vy: -my * 60 + (rng() - 0.5) * 40,
      life: 0.35, maxLife: 0.35, size: 3, color: '#30d5ff', drag: 0.9,
    });
  }

  // --- aim: mouse when present, else nearest enemy ---
  let aimX = input.aimX;
  let aimY = input.aimY;
  if (!input.aimActive) {
    let best = null;
    let bestD = Infinity;
    for (const e of state.enemies) {
      const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best) { aimX = best.x; aimY = best.y; }
    else { aimX = p.x + Math.cos(p.angle) * 100; aimY = p.y + Math.sin(p.angle) * 100; }
  }
  p.angle = Math.atan2(aimY - p.y, aimX - p.x);

  // --- firing ---
  p.fireTimer -= dt;
  if (p.spread > 0) p.spread -= dt;
  if (p.rapid > 0) p.rapid -= dt;
  if (p.shield > 0) p.shield -= dt;
  if (p.invuln > 0) p.invuln -= dt;
  const fireInterval = p.rapid > 0 ? 0.085 : 0.16;
  if (input.fire && p.fireTimer <= 0) {
    p.fireTimer = fireInterval;
    const angles = p.spread > 0 ? [-0.22, 0, 0.22] : [0];
    for (const off of angles) {
      const a = p.angle + off;
      state.bullets.push({
        x: p.x + Math.cos(a) * 20, y: p.y + Math.sin(a) * 20,
        vx: Math.cos(a) * 640, vy: Math.sin(a) * 640, r: 4, life: 1.1,
      });
    }
    state.shotsFired += 1;
    if (sfx) sfx.shoot();
  }

  // --- wave flow ---
  if (state.waveState === 'idle') {
    state.waveTimer -= dt;
    if (state.waveTimer <= 0) {
      startWave(world);
      if (sfx) sfx.wave();
    }
  } else if (state.waveState === 'spawning') {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.spawnQueue.length > 0) {
      spawnEnemy(world, state.spawnQueue.shift());
      state.spawnTimer = Math.max(0.25, 0.85 - state.wave * 0.05);
    }
    if (state.spawnQueue.length === 0) state.waveState = 'fighting';
  } else if (state.waveState === 'fighting' && state.enemies.length === 0) {
    const bonus = 250 * state.wave;
    state.score += bonus;
    state.stats.waveClears += 1;
    addPopup(world, W / 2, H / 2 - 40, `WAVE ${state.wave} CLEAR  +${bonus}`, '#7CFF6B', 26);
    state.waveState = 'idle';
    state.waveTimer = 2.5;
  }

  // --- bullets ---
  for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
    const b = state.bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) {
      state.bullets.splice(i, 1);
      continue;
    }
    for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
      const e = state.enemies[j];
      const dx = e.x - b.x;
      const dy = e.y - b.y;
      const rr = e.radius + b.r;
      if (dx * dx + dy * dy < rr * rr) {
        state.bullets.splice(i, 1);
        e.hp -= 1;
        burst(world, b.x, b.y, e.color, 4, 140);
        if (e.hp <= 0) {
          killEnemy(world, j, true);
          if (sfx) sfx.enemyDie();
        }
        break;
      }
    }
  }

  // --- enemies ---
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const e = state.enemies[i];
    e.t += dt;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    if (e.type === 'chaser' || e.type === 'mini') {
      const sp = e.speed * (1 + state.wave * 0.02);
      e.vx += (nx * sp - e.vx) * Math.min(1, dt * 3);
      e.vy += (ny * sp - e.vy) * Math.min(1, dt * 3);
    } else if (e.type === 'weaver') {
      const sp = e.speed;
      const px = -ny * Math.sin(e.t * 3.2) * 0.9;
      const py = nx * Math.sin(e.t * 3.2) * 0.9;
      e.vx = (nx + px) * sp;
      e.vy = (ny + py) * sp;
    } else if (e.type === 'drifter') {
      e.vx = Math.cos(e.phase + e.t * 0.7) * e.speed;
      e.vy = Math.sin(e.phase + e.t * 0.7) * e.speed;
    } else if (e.type === 'splitter') {
      e.vx += (nx * e.speed - e.vx) * Math.min(1, dt * 1.5);
      e.vy += (ny * e.speed - e.vy) * Math.min(1, dt * 1.5);
    } else if (e.type === 'shooter') {
      // Keep ~260px away, strafe, fire at the player.
      const want = dist > 300 ? 1 : dist < 200 ? -1 : 0;
      const sx = -ny;
      const sy = nx;
      e.vx = (nx * want + sx * 0.6) * e.speed;
      e.vy = (ny * want + sy * 0.6) * e.speed;
      e.fireTimer -= dt;
      if (e.fireTimer <= 0 && dist < 560) {
        e.fireTimer = Math.max(1.4, 2.4 - state.wave * 0.08);
        const bs = 230 + state.wave * 6;
        state.enemyBullets.push({
          x: e.x, y: e.y, vx: nx * bs, vy: ny * bs, r: 6, life: 4,
        });
      }
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    // Soft arena bounds (bounce).
    if (e.x < e.radius) { e.x = e.radius; e.vx = Math.abs(e.vx); }
    if (e.x > W - e.radius) { e.x = W - e.radius; e.vx = -Math.abs(e.vx); }
    if (e.y < e.radius) { e.y = e.radius; e.vy = Math.abs(e.vy); }
    if (e.y > H - e.radius) { e.y = H - e.radius; e.vy = -Math.abs(e.vy); }

    // Touching the player hurts.
    if (p.alive) {
      const rr = e.radius + p.radius - 2;
      if (dx * dx + dy * dy < rr * rr) {
        const res = hurtPlayer(world);
        if (res === 'hit' && sfx) sfx.playerHit();
        if (res === 'dead' && sfx) sfx.gameOver();
        if (res === 'hit' || res === 'dead') {
          // Knock the enemy back so it does not chain-hit during invuln.
          e.vx = -nx * 260;
          e.vy = -ny * 260;
        }
        if (state.screen === SCREEN_OVER) return EVENT_OVER;
      }
    }
  }

  // --- enemy bullets ---
  for (let i = state.enemyBullets.length - 1; i >= 0; i -= 1) {
    const b = state.enemyBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) {
      state.enemyBullets.splice(i, 1);
      continue;
    }
    if (p.alive) {
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const rr = p.radius + b.r - 2;
      if (dx * dx + dy * dy < rr * rr) {
        state.enemyBullets.splice(i, 1);
        const res = hurtPlayer(world);
        if (res === 'hit' && sfx) sfx.playerHit();
        if (res === 'dead' && sfx) sfx.gameOver();
        if (state.screen === SCREEN_OVER) return EVENT_OVER;
      }
    }
  }

  // --- power-ups ---
  for (let i = state.powerups.length - 1; i >= 0; i -= 1) {
    const u = state.powerups[i];
    u.x += u.vx * dt;
    u.y += u.vy * dt;
    u.vx *= 0.98;
    u.vy *= 0.98;
    u.life -= dt;
    if (u.life <= 0) { state.powerups.splice(i, 1); continue; }
    if (u.x < 16) u.x = 16;
    if (u.x > W - 16) u.x = W - 16;
    if (u.y < 16) u.y = 16;
    if (u.y > H - 16) u.y = H - 16;
    if (p.alive) {
      const dx = p.x - u.x;
      const dy = p.y - u.y;
      if (dx * dx + dy * dy < (p.radius + 16) ** 2) {
        state.powerups.splice(i, 1);
        if (u.kind === 'spread') p.spread = POWERUP_DUR.spread;
        if (u.kind === 'rapid') p.rapid = POWERUP_DUR.rapid;
        if (u.kind === 'shield') p.shield = POWERUP_DUR.shield;
        addPopup(world, p.x, p.y - 30, u.kind.toUpperCase() + '!', POWERUP_COLORS[u.kind], 20);
        burst(world, u.x, u.y, POWERUP_COLORS[u.kind], 12, 180);
        if (sfx) sfx.powerup();
      }
    }
  }

  return 0;
}

function updateFx(world, dt) {
  const { state } = world;
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= pt.drag;
    pt.vy *= pt.drag;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.rings.length - 1; i >= 0; i -= 1) {
    const r = state.rings[i];
    r.life -= dt;
    r.r += (r.maxR - r.r) * Math.min(1, dt * 10);
    if (r.life <= 0) state.rings.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const pp = state.popups[i];
    pp.y -= 34 * dt;
    pp.life -= dt;
    if (pp.life <= 0) state.popups.splice(i, 1);
  }
  for (const s of state.stars) s.tw += dt * 2;
}

export function startGame(world) {
  const { state } = world;
  const best = state.best;
  const fresh = createWorld(state.seed);
  // Keep the seeded starfield + best score.
  fresh.state.best = best;
  fresh.state.stars = state.stars;
  world.state = fresh.state;
  world.rng = fresh.rng;
  world.state.screen = SCREEN_PLAY;
  world.state.waveState = 'idle';
  world.state.waveTimer = 1.2;
}

export function loadBest() {
  try {
    return Number(window.localStorage.getItem('neonswarm-best') || 0) || 0;
  } catch {
    return 0;
  }
}

export function saveBest(score) {
  try {
    const prev = loadBest();
    if (score > prev) window.localStorage.setItem('neonswarm-best', String(score));
  } catch { /* storage unavailable */ }
}
