// Boot and the one loop. Input is read every frame, the match advances in fixed 1/60 s steps (several
// in a slow frame, none in a fast one), and the renderer paints what is there. Four screens: title,
// play, paused, full time. ?shot=... stages a screenshot scene instead and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_PASS, EVENT_SHOT } from './world.js';
import { ACTION_PAUSE, ACTION_START, createInput } from './input.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { finalWhistle, goalCheer, kick, unlock, whistle } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; } catch { return 0; }
}
function saveBest(v) {
  try { window.localStorage.setItem(BEST_KEY, String(v)); } catch { /* storage off: visit only */ }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.hud);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let hud = { showCharge: false, charge: 0 };

  function announce(msg) { status.textContent = msg; }

  function startMatch() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    hud = { showCharge: false, charge: 0 };
    unlock();
    whistle();
    announce('Kick off.');
  }

  function finishMatch() {
    screen = SCREEN_FULLTIME;
    finalWhistle();
    if (world.state.score.home > best) { best = world.state.score.home; saveBest(best); }
    announce(`Full time. ${world.state.score.home} to ${world.state.score.away}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    input.tick(dt);

    const actions = input.takeActions();
    const passEdge = input.takePass();
    const switchEdge = input.takeSwitch();
    const shootEdge = input.takeShoot();
    const pointer = input.pointer();

    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); }
    else if ((actions & ACTION_PAUSE) && screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Kick off.'); }

    if ((actions & ACTION_START) && (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME || screen === SCREEN_PAUSED)) {
      if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Kick off.'); }
      else startMatch();
      input.clearPass();
      return;
    }

    if (screen === SCREEN_TITLE) {
      world.state.time += dt; // crowd eases without touching the match clock
      renderer.draw(world.state, screen, best, hud);
      return;
    }
    if (screen === SCREEN_PAUSED || screen === SCREEN_FULLTIME) {
      renderer.draw(world.state, screen, best, hud);
      return;
    }

    // Playing: assemble this frame's controls and advance the fixed steps.
    const d = input.dir();
    const charging = input.charging();
    hud = { showCharge: charging, charge: input.charge() };
    accumulator += dt;
    let guard = 0;
    while (accumulator >= STEP && screen === SCREEN_PLAY && guard < 8) {
      guard += 1;
      const controls = {
        moveX: d.x,
        moveY: d.y,
        sprint: input.sprint(),
        pass: guard === 1 ? passEdge : false,
        shoot: guard === 1 && shootEdge >= 0 ? shootEdge : null,
        aim: pointer,
        switch: guard === 1 ? switchEdge : false,
        autoSwitch: true,
      };
      const events = world.step(STEP, controls);
      if (events & EVENT_GOAL) goalCheer();
      else if (events & EVENT_SHOT) kick(0.6);
      else if (events & EVENT_PASS) kick(0.25);
      if (events & EVENT_FULLTIME) { finishMatch(); break; }
      accumulator -= STEP;
    }
    if (screen === SCREEN_PLAY) renderer.draw(world.state, screen, best, hud);
    else renderer.draw(world.state, screen, best, hud);
  }

  announce('Pitch Rivals — press Enter or Space to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
