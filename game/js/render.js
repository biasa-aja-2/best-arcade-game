// NEON SWARM — canvas rendering. Neon vector style: dark grid, glow shapes.
import { W, H, SCREEN_TITLE, SCREEN_PAUSE, SCREEN_OVER } from './game.js';

const POWERUP_COLORS = { spread: '#ffd60a', rapid: '#30d5ff', shield: '#64d2ff' };
const POWERUP_LABELS = { spread: 'S', rapid: 'R', shield: '◈' };

export function draw(ctx, world) {
  const { state } = world;
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawBackground(ctx, state);
  drawPowerups(ctx, state);
  drawEnemyBullets(ctx, state);
  drawEnemies(ctx, state);
  drawBullets(ctx, state);
  drawPlayer(ctx, state);
  drawFx(ctx, state);
  drawHud(ctx, state);
  if (state.banner) drawBanner(ctx, state);
  if (state.screen === SCREEN_TITLE) drawTitle(ctx, state);
  else if (state.screen === SCREEN_PAUSE) drawPause(ctx, state);
  else if (state.screen === SCREEN_OVER) drawGameOver(ctx, state);
  ctx.restore();
}

function drawBackground(ctx, state) {
  ctx.fillStyle = '#050514';
  ctx.fillRect(-30, -30, W + 60, H + 60);
  // Grid.
  ctx.strokeStyle = 'rgba(48, 80, 180, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 64) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y <= H; y += 64) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  // Arena border glow.
  ctx.strokeStyle = 'rgba(48, 213, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, W - 8, H - 8);
  // Stars.
  for (const s of state.stars) {
    const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(s.tw));
    ctx.fillStyle = `rgba(190, 220, 255, ${a * s.z})`;
    const size = s.z * 2.2;
    ctx.fillRect(s.x, s.y, size, size);
  }
}

function poly(ctx, x, y, r, sides, rot) {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const a = rot + (i / sides) * Math.PI * 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawPlayer(ctx, state) {
  const p = state.player;
  if (!p.alive || state.screen === SCREEN_TITLE) return;
  if (p.invuln > 0 && Math.floor(state.time * 12) % 2 === 0) return; // blink
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  // Engine flame.
  if (p.thrust > 0) {
    const fl = 12 + Math.random() * 10 * p.thrust;
    ctx.fillStyle = 'rgba(255, 159, 10, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-12 - fl, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.shadowColor = '#30d5ff';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#0affef';
  ctx.strokeStyle = '#e8fbff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -12);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // Shield ring.
  if (p.shield > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(100, 210, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#64d2ff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 8 + Math.sin(state.time * 5) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawEnemies(ctx, state) {
  for (const e of state.enemies) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.shadowColor = e.color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = e.color;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    if (e.type === 'drifter') {
      ctx.rotate(e.t * 0.8);
      poly(ctx, 0, 0, e.radius, 4, 0);
    } else if (e.type === 'chaser') {
      const a = Math.atan2(state.player.y - e.y, state.player.x - e.x);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(e.radius + 4, 0);
      ctx.lineTo(-e.radius, -e.radius * 0.8);
      ctx.lineTo(-e.radius * 0.4, 0);
      ctx.lineTo(-e.radius, e.radius * 0.8);
      ctx.closePath();
    } else if (e.type === 'weaver') {
      ctx.rotate(Math.sin(e.t * 3.2) * 0.6);
      poly(ctx, 0, 0, e.radius, 3, e.t);
    } else if (e.type === 'splitter') {
      ctx.rotate(e.t * 0.5);
      poly(ctx, 0, 0, e.radius, 6, 0);
      ctx.fillStyle = 'rgba(191, 90, 242, 0.35)';
      poly(ctx, 0, 0, e.radius * 0.55, 6, Math.PI / 6);
    } else if (e.type === 'shooter') {
      ctx.rotate(e.t * 0.3);
      ctx.fillRect(-e.radius * 0.8, -e.radius * 0.8, e.radius * 1.6, e.radius * 1.6);
      ctx.strokeRect(-e.radius * 0.8, -e.radius * 0.8, e.radius * 1.6, e.radius * 1.6);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else { // mini
      ctx.rotate(e.t * 2);
      poly(ctx, 0, 0, e.radius, 4, 0);
    }
    ctx.fill();
    if (e.type !== 'shooter') ctx.stroke();
    ctx.restore();
    // HP pips for tough enemies.
    if (e.hp > 1 && e.type !== 'mini') {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < e.hp; i += 1) {
        ctx.fillRect(e.x - 9 + i * 7, e.y - e.radius - 12, 5, 3);
      }
    }
  }
}

function drawBullets(ctx, state) {
  ctx.save();
  ctx.shadowColor = '#7df9ff';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#aefcff';
  for (const b of state.bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawEnemyBullets(ctx, state) {
  ctx.save();
  ctx.shadowColor = '#ff3b30';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ff6b5e';
  ctx.strokeStyle = '#ffd2cd';
  ctx.lineWidth = 1.5;
  for (const b of state.enemyBullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawPowerups(ctx, state) {
  for (const u of state.powerups) {
    const color = POWERUP_COLORS[u.kind];
    const blink = u.life < 3 ? (Math.floor(state.time * 8) % 2 === 0 ? 0.35 : 1) : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.translate(u.x, u.y);
    ctx.rotate(Math.sin(state.time * 3 + u.x) * 0.25);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(5, 5, 20, 0.9)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = 'bold 16px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(POWERUP_LABELS[u.kind], 0, 1);
    ctx.restore();
  }
}

function drawFx(ctx, state) {
  // Particles.
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  // Shockwave rings.
  for (const r of state.rings) {
    ctx.globalAlpha = Math.max(0, r.life / r.maxLife) * 0.9;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Floating score popups.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const pp of state.popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pp.life * 1.6));
    ctx.font = `bold ${pp.size}px "Segoe UI", sans-serif`;
    ctx.fillStyle = pp.color;
    ctx.shadowColor = pp.color;
    ctx.shadowBlur = 8;
    ctx.fillText(pp.text, pp.x, pp.y);
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

function drawHud(ctx, state) {
  if (state.screen === SCREEN_TITLE) return;
  ctx.save();
  ctx.textBaseline = 'top';
  // Score.
  ctx.font = 'bold 30px "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#30d5ff';
  ctx.shadowBlur = 10;
  ctx.textAlign = 'left';
  ctx.fillText(`SCORE ${state.score.toLocaleString('en-US')}`, 20, 14);
  ctx.font = '16px "Segoe UI", sans-serif';
  ctx.fillStyle = '#9fb4dd';
  ctx.shadowBlur = 0;
  ctx.fillText(`BEST ${Math.max(state.best, state.score).toLocaleString('en-US')}`, 20, 50);
  // Wave.
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffd60a';
  ctx.fillText(`WAVE ${Math.max(1, state.wave)}`, W / 2, 16);
  // Lives (ships).
  ctx.textAlign = 'right';
  for (let i = 0; i < 3; i += 1) {
    const x = W - 30 - i * 34;
    const y = 30;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = i < state.lives ? '#0affef' : 'rgba(120,140,180,0.25)';
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Combo meter.
  if (state.combo > 1) {
    const mult = Math.min(state.combo, state.comboMax);
    const cx = W / 2;
    const cy = 56;
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffd60a';
    ctx.shadowColor = '#ffd60a';
    ctx.shadowBlur = 8;
    ctx.fillText(`COMBO x${mult}`, cx, cy);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 214, 10, 0.25)';
    ctx.fillRect(cx - 70, cy + 26, 140, 6);
    ctx.fillStyle = '#ffd60a';
    ctx.fillRect(cx - 70, cy + 26, 140 * (state.comboTimer / 2.5), 6);
  }
  // Active power-up timers.
  const p = state.player;
  const timers = [];
  if (p.spread > 0) timers.push(['SPREAD', p.spread, 10, '#ffd60a']);
  if (p.rapid > 0) timers.push(['RAPID', p.rapid, 8, '#30d5ff']);
  if (p.shield > 0) timers.push(['SHIELD', p.shield, 14, '#64d2ff']);
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px "Segoe UI", sans-serif';
  timers.forEach(([label, left, total, color], i) => {
    const y = 84 + i * 20;
    ctx.fillStyle = color;
    ctx.fillText(label, 20, y);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(92, y + 3, 90, 8);
    ctx.fillStyle = color;
    ctx.fillRect(92, y + 3, 90 * Math.max(0, left / total), 8);
  });
  ctx.restore();
}

function drawBanner(ctx, state) {
  const b = state.banner;
  const a = Math.min(1, b.life / 0.4, (2.2 - b.life) / 0.2 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#ff5da2';
  ctx.shadowBlur = 24;
  ctx.fillText(b.text, W / 2, H / 2 - 60);
  ctx.font = '20px "Segoe UI", sans-serif';
  ctx.fillStyle = '#cfe8ff';
  ctx.shadowBlur = 0;
  ctx.fillText(b.sub, W / 2, H / 2 - 14);
  ctx.restore();
}

function overlay(ctx, alpha) {
  ctx.fillStyle = `rgba(3, 3, 12, ${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

function drawTitle(ctx, state) {
  overlay(ctx, 0.62);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 84px "Segoe UI", sans-serif';
  ctx.fillStyle = '#0affef';
  ctx.shadowColor = '#30d5ff';
  ctx.shadowBlur = 32;
  ctx.fillText('NEON SWARM', W / 2, 190);
  ctx.font = 'bold 26px "Segoe UI", sans-serif';
  ctx.fillStyle = '#ff5da2';
  ctx.shadowColor = '#ff5da2';
  ctx.shadowBlur = 16;
  ctx.fillText('— ARENA ARCADE SHOOTER —', W / 2, 248);
  ctx.shadowBlur = 0;
  ctx.font = '19px "Segoe UI", sans-serif';
  ctx.fillStyle = '#dfe9ff';
  ctx.fillText('Blast the swarm. Chain kills for combos. Survive the waves.', W / 2, 310);
  ctx.fillStyle = '#9fb4dd';
  ctx.fillText('WASD / arrows to move  ·  mouse to aim  ·  hold click or Space to fire', W / 2, 344);
  ctx.fillText('Grab S = spread shot, R = rapid fire, ◈ = shield', W / 2, 374);
  if (state.best > 0) {
    ctx.font = 'bold 22px "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffd60a';
    ctx.fillText(`BEST SCORE  ${state.best.toLocaleString('en-US')}`, W / 2, 424);
  }
  const pulse = 0.6 + 0.4 * Math.sin(state.time * 4);
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 28px "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PRESS ENTER OR CLICK TO START', W / 2, 500);
  ctx.restore();
}

function drawPause(ctx, state) {
  overlay(ctx, 0.55);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 56px "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#30d5ff';
  ctx.shadowBlur = 20;
  ctx.fillText('PAUSED', W / 2, H / 2 - 30);
  ctx.shadowBlur = 0;
  ctx.font = '20px "Segoe UI", sans-serif';
  ctx.fillStyle = '#cfe8ff';
  ctx.fillText('Press P to resume', W / 2, H / 2 + 30);
  ctx.restore();
}

function drawGameOver(ctx, state) {
  overlay(ctx, 0.6);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px "Segoe UI", sans-serif';
  ctx.fillStyle = '#ff3b30';
  ctx.shadowColor = '#ff3b30';
  ctx.shadowBlur = 26;
  ctx.fillText('GAME OVER', W / 2, 210);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 30px "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`SCORE  ${state.score.toLocaleString('en-US')}`, W / 2, 300);
  const isBest = state.score > 0 && state.score >= state.best;
  ctx.font = '22px "Segoe UI", sans-serif';
  ctx.fillStyle = isBest ? '#ffd60a' : '#9fb4dd';
  ctx.fillText(
    isBest ? '★ NEW BEST SCORE! ★' : `BEST  ${state.best.toLocaleString('en-US')}`,
    W / 2, 344,
  );
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '19px "Segoe UI", sans-serif';
  ctx.fillText(`Waves cleared: ${state.stats.waveClears}   ·   Kills: ${state.kills}   ·   Shots: ${state.shotsFired}`, W / 2, 396);
  const pulse = 0.6 + 0.4 * Math.sin(state.time * 4);
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 26px "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PRESS ENTER OR R TO PLAY AGAIN', W / 2, 480);
  ctx.restore();
}
