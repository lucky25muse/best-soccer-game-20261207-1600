// The screenshot scenes behind ?shot=kickoff|attack|goal|fulltime. Each plays the real match forward
// from a fresh kick-off, steered by a small autopilot (chase the ball; carry it at the opponent's goal
// and shoot), so the frame is what real play looks like rather than a staged pose.
import { CENTER, GOAL, PITCH, STEP } from './config.js';
import { SCREEN_FULLTIME, SCREEN_PLAY } from './render.js';

function autopilot(state) {
  const cp = state.players.find((p) => p.id === state.controlled);
  const b = state.ball;
  const owns = cp && state.possession === cp.id;
  if (!cp) return { moveX: 0, moveY: 0, autoSwitch: true };
  const oppGoalX = PITCH.x1; // home always attacks right here
  if (owns) {
    const dx = oppGoalX - cp.x;
    const dy = CENTER.y - cp.y;
    const d = Math.hypot(dx, dy) || 1;
    const gap = oppGoalX - cp.x;
    if (gap < 300 && Math.abs(cp.y - CENTER.y) < GOAL.half) {
      return {
        moveX: dx / d, moveY: dy / d, sprint: true, pass: false,
        shoot: 0.82, aim: { x: oppGoalX, y: CENTER.y + (cp.y - CENTER.y) * 0.2 },
        switch: false, autoSwitch: true,
      };
    }
    return { moveX: dx / d, moveY: dy / d, sprint: true, pass: false, shoot: null, switch: false, autoSwitch: true };
  }
  const dx = b.x - cp.x;
  const dy = b.y - cp.y;
  const d = Math.hypot(dx, dy) || 1;
  return { moveX: dx / d, moveY: dy / d, sprint: true, pass: false, shoot: null, switch: false, autoSwitch: true };
}

/**
 * Stage `world` to the named scene and return the screen to draw and any HUD to show.
 * Unknown names fall back to kickoff.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;

  if (name === 'attack') {
    // Run real play forward, but keep only a frame in the attacking third.
    for (let i = 0; i < 60 * 14; i += 1) {
      world.step(STEP, autopilot(state));
      if (state.ball.x > PITCH.x1 - 430 && state.possession != null) break;
    }
    return { screen: SCREEN_PLAY, best: 0, hud: { showCharge: true, charge: 0.72 } };
  }

  if (name === 'goal') {
    // Play until a goal is scored; if play never finds one, drive the ball over the line so the
    // celebration and the changed scoreboard are captured.
    let scored = false;
    for (let i = 0; i < 60 * 40; i += 1) {
      world.step(STEP, autopilot(state));
      if (state.score.home > 0 || state.score.away > 0) { scored = true; break; }
    }
    if (!scored) {
      state.ball.x = PITCH.x1 - 8; state.ball.y = CENTER.y; state.ball.vx = 520; state.ball.vy = 0;
      state.ball.z = state.ball.r; state.ball.vz = 0; state.possession = null; state.lastTouch = 'home';
      world.step(STEP, { moveX: 0, moveY: 0, autoSwitch: false });
    }
    return { screen: SCREEN_PLAY, best: 0, hud: { showCharge: false, charge: 0 } };
  }

  if (name === 'fulltime') {
    state.clock = 2.2;
    for (let i = 0; i < 60 * 6 && !state.fulltime; i += 1) world.step(STEP, autopilot(state));
    return { screen: SCREEN_FULLTIME, best: 0, hud: { showCharge: false, charge: 0 } };
  }

  // kickoff (default): let the shape settle a moment, ball at the centre spot.
  for (let i = 0; i < 60; i += 1) world.step(STEP, { moveX: 0, moveY: 0, autoSwitch: false });
  return { screen: SCREEN_PLAY, best: 0, hud: { showCharge: false, charge: 0 } };
}
