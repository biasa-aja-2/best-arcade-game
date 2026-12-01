// Screenshot scenes behind ?shot=title|play|action|over. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot, so the frame is what a short game really looks
// like and the same seed always gives the same frame.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, STEP, startGame, step } from './game.js';

const TITLE_SECONDS = 2;
const PLAY_SECONDS = 18;
const ACTION_SECONDS = 34;
const OVER_LIMIT_SECONDS = 240;

function nearestEnemy(state) {
  let best = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    const d = (e.x - state.player.x) ** 2 + (e.y - state.player.y) ** 2;
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

// Competent pilot: kite away from the nearest enemy while firing at it,
// and dodge enemy bullets by strafing.
function autopilot(state, skill) {
  const p = state.player;
  const e = nearestEnemy(state);
  const input = { up: false, down: false, left: false, right: false, fire: true, aimX: p.x, aimY: p.y - 100, aimActive: false };
  if (!e) {
    input.aimX = p.x;
    input.aimY = p.y - 100;
    return input;
  }
  input.aimX = e.x;
  input.aimY = e.y;
  input.aimActive = true;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  // Flee when too close, close in when too far (to keep the fight on screen).
  let mx = 0;
  let my = 0;
  if (dist < 200) { mx = dx / dist; my = dy / dist; }
  else if (dist > 380) { mx = -dx / dist; my = -dy / dist; }
  // Strafe perpendicular so we don't sit still; flip with time.
  const strafe = Math.sin(state.time * 1.7) > 0 ? 1 : -1;
  mx += (-dy / dist) * 0.7 * strafe * skill;
  my += (dx / dist) * 0.7 * strafe * skill;
  // Dodge the nearest enemy bullet: push away from it.
  let bullet = null;
  let bulletD = Infinity;
  for (const b of state.enemyBullets) {
    const d = (b.x - p.x) ** 2 + (b.y - p.y) ** 2;
    if (d < bulletD) { bulletD = d; bullet = b; }
  }
  if (bullet && bulletD < 120 * 120) {
    const bx = p.x - bullet.x;
    const by = p.y - bullet.y;
    const bd = Math.hypot(bx, by) || 1;
    mx += (bx / bd) * 1.2;
    my += (by / bd) * 1.2;
  }
  const m = Math.hypot(mx, my) || 1;
  mx /= m;
  my /= m;
  if (mx > 0.4) input.right = true;
  if (mx < -0.4) input.left = true;
  if (my > 0.4) input.down = true;
  if (my < -0.4) input.up = true;
  return input;
}

// Clumsy pilot: steers straight INTO the nearest enemy (and fires, so it
// scores kills on the way) but never dodges — the swarm catches it.
function doomedPilot(state) {
  const p = state.player;
  let e = null;
  let bestD = Infinity;
  for (const en of state.enemies) {
    const d = (en.x - p.x) ** 2 + (en.y - p.y) ** 2;
    if (d < bestD) { bestD = d; e = en; }
  }
  const input = { up: false, down: false, left: false, right: false, fire: true, aimX: p.x, aimY: p.y - 100, aimActive: false };
  if (!e) return input;
  const dx = e.x - p.x;
  const dy = e.y - p.y;
  if (dx > 30) input.right = true;
  if (dx < -30) input.left = true;
  if (dy > 30) input.down = true;
  if (dy < -30) input.up = true;
  return input;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * title: idle title screen with drifting starfield.
 * play: ~18 s of competent play (wave 1-2, mid-fight).
 * action: ~34 s of competent play (wave 3+, splitter/shooter chaos).
 * over: clumsy pilot until game over.
 */
export function stageShot(name, world, sfx) {
  const { state } = world;
  if (name === 'title' || !name) {
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) step(world, STEP, { fire: false, aimActive: false }, null);
    return { screen: SCREEN_TITLE, best: state.best };
  }
  startGame(world);
  if (name === 'play') {
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      step(world, STEP, autopilot(state, 1), null);
      if (state.screen === SCREEN_OVER) break;
    }
    return { screen: state.screen === SCREEN_OVER ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
  }
  if (name === 'action') {
    for (let i = 0; i < ACTION_SECONDS / STEP; i += 1) {
      step(world, STEP, autopilot(state, 1), null);
      if (state.screen === SCREEN_OVER) break;
    }
    return { screen: state.screen === SCREEN_OVER ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
  }
  // over
  for (let i = 0; i < OVER_LIMIT_SECONDS / STEP; i += 1) {
    step(world, STEP, doomedPilot(state), null);
    if (state.screen === SCREEN_OVER) break;
  }
  return { screen: SCREEN_OVER, best: state.score };
}
