// NEON SWARM — bootstrap: input, game loop, screens, staging hook.
// ?shot=title|play|action|over&seed=N stages a deterministic scene (used
// for the dossier screenshots). window.__neonswarm exposes the world for
// automated play-testing.
import { createWorld, startGame, step, loadBest, saveBest, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_OVER, STEP } from './game.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 20261201) || 20261201;
const shot = params.get('shot');

const world = createWorld(seed);
world.state.best = loadBest();
const sfx = createAudio();

const keys = new Set();
let mouse = { x: 640, y: 200, down: false, active: false };
let staged = null;

function readInput() {
  return {
    up: keys.has('ArrowUp') || keys.has('KeyW'),
    down: keys.has('ArrowDown') || keys.has('KeyS'),
    left: keys.has('ArrowLeft') || keys.has('KeyA'),
    right: keys.has('ArrowRight') || keys.has('KeyD'),
    fire: keys.has('Space') || mouse.down,
    aimX: mouse.x,
    aimY: mouse.y,
    aimActive: mouse.active,
  };
}

function toCanvas(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * 1280,
    y: ((clientY - rect.top) / rect.height) * 720,
  };
}

window.addEventListener('keydown', (ev) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(ev.code)) ev.preventDefault();
  if (ev.repeat) return;
  keys.add(ev.code);
  sfx.unlock();
  if (ev.code === 'Enter') {
    if (world.state.screen === SCREEN_TITLE || world.state.screen === SCREEN_OVER) {
      sfx.click();
      startGame(world);
    }
  } else if (ev.code === 'KeyR') {
    if (world.state.screen === SCREEN_OVER) startGame(world);
  } else if (ev.code === 'KeyP') {
    if (world.state.screen === SCREEN_PLAY) world.state.screen = SCREEN_PAUSE;
    else if (world.state.screen === SCREEN_PAUSE) world.state.screen = SCREEN_PLAY;
  } else if (ev.code === 'KeyM') {
    const muted = sfx.toggleMute();
    document.title = muted ? 'NEON SWARM (muted)' : 'NEON SWARM — arcade arena shooter';
  }
});
window.addEventListener('keyup', (ev) => keys.delete(ev.code));
canvas.addEventListener('mousemove', (ev) => {
  const p = toCanvas(ev.clientX, ev.clientY);
  mouse.x = p.x;
  mouse.y = p.y;
  mouse.active = true;
});
canvas.addEventListener('mousedown', (ev) => {
  sfx.unlock();
  mouse.down = true;
  const p = toCanvas(ev.clientX, ev.clientY);
  mouse.x = p.x;
  mouse.y = p.y;
  mouse.active = true;
  if (world.state.screen === SCREEN_TITLE || world.state.screen === SCREEN_OVER) startGame(world);
});
window.addEventListener('mouseup', () => { mouse.down = false; });
canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

// Stage a deterministic screenshot scene when ?shot= is present.
if (shot) {
  staged = stageShot(shot, world, null);
  world.state.best = Math.max(world.state.best, staged.best);
}

let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!shot) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      const before = world.state.screen;
      step(world, STEP, readInput(), sfx);
      if (before === SCREEN_PLAY && world.state.screen === SCREEN_OVER) {
        saveBest(world.state.score);
        world.state.best = Math.max(world.state.best, world.state.score);
      }
    }
  }
  draw(ctx, world);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__neonswarm = {
  world,
  sfx,
  start: () => startGame(world),
  state: () => world.state,
  input: readInput,
  step: (dt, input) => step(world, dt, input, null),
};
