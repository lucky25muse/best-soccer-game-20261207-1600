// The match simulation. Everything here is plain maths on a fixed 1280x720 plane; the renderer only
// reads state, never changes it. Players and the ball move in fixed 1/60 s steps. A human controls one
// home player at a time (the rest of both sides are AI), can pass, charge and shoot, and switch player.
// A goal, a full-time whistle and a kick-off are reported back to the caller as event bits.
import {
  BALL, CENTER, CELEBRATE_SECONDS, FIELD, FORMATION, GOAL, MATCH_SECONDS, PITCH, PLAYER, TEAMS,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICKOFF = 4;
export const EVENT_SHOT = 8;
export const EVENT_PASS = 16;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const len = (x, y) => Math.hypot(x, y);
const dist2 = (a, b) => { const dx = a.x - b.x; const dy = a.y - b.y; return dx * dx + dy * dy; };

export function playerById(players, id) {
  for (const p of players) if (p.id === id) return p;
  return null;
}

/** Base formation spot for each role of a side, in pitch coordinates. */
function basePositions(team) {
  const att = TEAMS[team].attack;
  return FORMATION.map((f) => {
    const fx = att > 0 ? f.rx : 1 - f.rx;
    return {
      role: f.role,
      x: PITCH.x0 + fx * (PITCH.x1 - PITCH.x0),
      y: PITCH.y0 + f.ry * (PITCH.y1 - PITCH.y0),
    };
  });
}

function makePlayer(id, team, base) {
  return {
    id, team, role: base.role, base: { x: base.x, y: base.y },
    x: base.x, y: base.y, vx: 0, vy: 0, r: PLAYER.radius,
    facingX: TEAMS[team].attack, facingY: 0,
    stamina: PLAYER.stamina, kickCd: 0, decision: 0.4 + Math.random() * 0.5,
    isPresser: false,
  };
}

export function createWorld(rng) {
  const state = {
    rng,
    time: 0,
    clock: MATCH_SECONDS,
    fulltime: false,
    score: { home: 0, away: 0 },
    ball: { x: CENTER.x, y: CENTER.y, vx: 0, vy: 0, z: BALL.radius, vz: 0, r: BALL.radius },
    players: [],
    controlled: 3,
    possession: null,
    lastTouch: null,
    celebrate: 0,
    celebrateTeam: null,
    crowd: 0.18,
    kickoffTimer: 0,
    lastGoalClock: 0,
  };
  const hb = basePositions('home');
  const ab = basePositions('away');
  hb.forEach((b, i) => state.players.push(makePlayer(i, 'home', b)));
  ab.forEach((b, i) => state.players.push(makePlayer(5 + i, 'away', b)));
  reset(state);
  return { state, step: (dt, controls) => step(state, dt, controls), reset: () => reset(state) };
}

export function reset(state) {
  state.time = 0;
  state.clock = MATCH_SECONDS;
  state.fulltime = false;
  state.score.home = 0;
  state.score.away = 0;
  state.celebrate = 0;
  state.celebrateTeam = null;
  state.crowd = 0.18;
  kickoff(state, 'home');
}

function placeFormation(state) {
  for (const p of state.players) {
    p.x = p.base.x; p.y = p.base.y; p.vx = 0; p.vy = 0;
    p.stamina = PLAYER.stamina; p.kickCd = 0;
    p.facingX = TEAMS[p.team].attack; p.facingY = 0;
  }
}

function kickoff(state, team) {
  placeFormation(state);
  const b = state.ball;
  b.x = CENTER.x; b.y = CENTER.y; b.vx = 0; b.vy = 0; b.z = b.r; b.vz = 0;
  state.possession = null;
  state.celebrate = 0;
  state.celebrateTeam = null;
  state.kickoffTimer = 0.55;
  const taker = state.players.find((p) => p.team === team && p.role === 'CM') || state.players.find((p) => p.team === team);
  if (taker) {
    // A short backward kick-off so the ball starts in the taker's feet, away from goal.
    taker.x = CENTER.x; taker.y = CENTER.y + 6;
    state.possession = taker.id;
    state.lastTouch = team;
    b.x = taker.x - TEAMS[team].attack * (taker.r + b.r + 2);
    b.y = taker.y;
  }
}

function switchControlled(state) {
  const cp = playerById(state.players, state.controlled);
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    if (cp && p.id === cp.id) continue;
    const d = dist2(p, state.ball);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) state.controlled = best.id;
}

function markPressers(state) {
  for (const team of ['home', 'away']) {
    let nearest = null;
    let nd = Infinity;
    for (const p of state.players) {
      if (p.team !== team || p.role === 'GK') continue;
      const d = dist2(p, state.ball);
      if (d < nd) { nd = d; nearest = p; }
    }
    for (const p of state.players) if (p.team === team) p.isPresser = (p === nearest);
  }
}

/** Where an AI player wants to be this step. */
function aiTarget(state, p) {
  const t = TEAMS[p.team];
  const att = t.attack;
  const ownGoalX = att > 0 ? PITCH.x0 : PITCH.x1;
  const oppGoalX = att > 0 ? PITCH.x1 : PITCH.x0;
  const b = state.ball;
  const owner = state.possession != null ? playerById(state.players, state.possession) : null;

  if (p.role === 'GK') {
    const gx = att > 0 ? PITCH.x0 + 26 : PITCH.x1 - 26;
    let gy = clamp(b.y, CENTER.y - GOAL.half + 16, CENTER.y + GOAL.half - 16);
    if (Math.abs(b.x - gx) < 95) gy = clamp(b.y, CENTER.y - GOAL.half, CENTER.y + GOAL.half);
    return { x: gx, y: gy };
  }
  if (owner && owner.id === p.id) {
    // Carry the ball toward the opponent's goal, drifting to centre.
    return { x: oppGoalX, y: CENTER.y + (p.y - CENTER.y) * 0.35 };
  }
  if (p.isPresser) {
    // Chase the ball; aim slightly ahead of a moving ball to cut it off.
    return { x: b.x + b.vx * 0.12, y: b.y + b.vy * 0.12 };
  }
  const hasBall = owner && owner.team === p.team;
  const shiftX = hasBall ? att * 110 : -att * 45;
  return {
    x: p.base.x + shiftX + (b.x - p.base.x) * 0.12,
    y: p.base.y + (b.y - p.base.y) * 0.16,
  };
}

function moveToward(p, target, speed, dt) {
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = len(dx, dy);
  let wx = 0;
  let wy = 0;
  if (d > 2) { wx = (dx / d) * speed; wy = (dy / d) * speed; }
  const k = 1 - Math.exp(-PLAYER.accel / Math.max(1, speed) * dt);
  p.vx += (wx - p.vx) * k;
  p.vy += (wy - p.vy) * k;
}

function stepPlayers(state, dt, controls) {
  const cp = playerById(state.players, state.controlled);
  for (const p of state.players) {
    p.kickCd = Math.max(0, p.kickCd - dt);
    if (p.id === state.controlled && p.team === 'home') {
      // Human-controlled: straight from the controls.
      const sprint = !!(controls && controls.sprint) && p.stamina > 0.05;
      const speed = sprint ? PLAYER.sprintSpeed : PLAYER.baseSpeed;
      const mx = controls ? controls.moveX : 0;
      const my = controls ? controls.moveY : 0;
      const want = len(mx, my);
      const wx = want > 0 ? (mx / want) * speed : 0;
      const wy = want > 0 ? (my / want) * speed : 0;
      const k = 1 - Math.exp(-PLAYER.accel / Math.max(1, speed) * dt);
      p.vx += (wx - p.vx) * k;
      p.vy += (wy - p.vy) * k;
      if (sprint && want > 0) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
      else p.stamina = Math.min(PLAYER.stamina, p.stamina + PLAYER.staminaRecover * dt);
    } else {
      const target = aiTarget(state, p);
      const carrying = state.possession === p.id;
      const speed = carrying ? PLAYER.baseSpeed * 0.92 : PLAYER.baseSpeed * 0.97;
      moveToward(p, target, speed, dt);
      // AI stamina is a formality so the bars read similarly; keep it full.
      p.stamina = Math.min(PLAYER.stamina, p.stamina + PLAYER.staminaRecover * dt);
    }
    p.x = clamp(p.x + p.vx * dt, PITCH.x0 + p.r, PITCH.x1 - p.r);
    p.y = clamp(p.y + p.vy * dt, PITCH.y0 + p.r, PITCH.y1 - p.r);
    const sp = len(p.vx, p.vy);
    if (sp > 6) { p.facingX = p.vx / sp; p.facingY = p.vy / sp; }
  }
  return cp;
}

function doPass(state, p, events) {
  // Pick the most advanced teammate (toward the opponent goal) within a sensible range.
  const att = TEAMS[p.team].attack;
  let best = null;
  let bestScore = -Infinity;
  for (const q of state.players) {
    if (q.team !== p.team || q.id === p.id) continue;
    const d = len(q.x - p.x, q.y - p.y);
    if (d < 40 || d > 460) continue;
    const advance = (q.x - p.x) * att;
    const openness = -Math.abs(q.y - CENTER.y) * 0.1;
    const score = advance - d * 0.35 + openness;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  const b = state.ball;
  const tx = best ? best.x : p.x + att * 200;
  const ty = best ? best.y : p.y;
  let dx = tx - b.x;
  let dy = ty - b.y;
  const d = Math.max(1, len(dx, dy));
  const speed = clamp(300 + d * 0.7, 320, 620);
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.z = b.r;
  b.vz = 0;
  state.possession = null;
  state.lastTouch = p.team;
  p.kickCd = PLAYER.kickCooldown;
  p.facingX = dx / d; p.facingY = dy / d;
  events.push(EVENT_PASS);
}

function doShoot(state, p, power, aim, events) {
  const att = TEAMS[p.team].attack;
  const oppGoalX = att > 0 ? PITCH.x1 : PITCH.x0;
  let dx;
  let dy;
  if (aim && (aim.x || aim.y)) {
    dx = aim.x - p.x;
    dy = aim.y - p.y;
  } else {
    dx = oppGoalX - p.x;
    dy = CENTER.y + (p.y - CENTER.y) * 0.15 - p.y;
  }
  let d = len(dx, dy);
  if (d < 1) { dx = att; dy = 0; d = 1; }
  const speed = 430 + power * 430;
  const b = state.ball;
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.z = b.r;
  b.vz = (120 + power * 300) * 0.9;
  state.possession = null;
  state.lastTouch = p.team;
  p.kickCd = PLAYER.kickCooldown * 1.3;
  p.facingX = dx / d; p.facingY = dy / d;
  state.crowd = Math.min(1, state.crowd + 0.25 + power * 0.2);
  events.push(EVENT_SHOT);
}

function aiKicks(state, dt, events) {
  const owner = state.possession != null ? playerById(state.players, state.possession) : null;
  if (!owner) return;
  if (owner.id === state.controlled && owner.team === 'home') return; // the human decides
  owner.decision -= dt;
  if (owner.decision > 0) return;
  const att = TEAMS[owner.team].attack;
  const oppGoalX = att > 0 ? PITCH.x1 : PITCH.x0;
  const gap = Math.abs(oppGoalX - owner.x);
  const inLane = Math.abs(owner.y - CENTER.y) < GOAL.half + 60;
  if (gap < 330 && inLane) {
    doShoot(state, owner, 0.65 + Math.random() * 0.3, null, events);
  } else if (Math.random() < 0.55) {
    doPass(state, owner, events);
  } else {
    owner.decision = 0.5 + Math.random() * 0.4;
  }
}

function grabBall(state) {
  const b = state.ball;
  if (b.z > b.r + 26) return; // too high to control
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.kickCd > 0) continue;
    const d = dist2(p, b);
    const reach = p.r + b.r + 16;
    if (d < reach * reach && d < bestD) { bestD = d; best = p; }
  }
  if (best && state.possession == null) {
    state.possession = best.id;
    state.lastTouch = best.team;
    b.vx = 0; b.vy = 0; b.z = b.r; b.vz = 0;
  } else if (best && state.possession != null) {
    const owner = playerById(state.players, state.possession);
    if (owner && owner.team !== best.team && best.kickCd <= 0) {
      // A tackle: an opponent close enough steals the ball.
      const chance = 1 - Math.exp(-dt * 2.6);
      if (state.rng() < chance) {
        state.possession = best.id;
        state.lastTouch = best.team;
        owner.kickCd = 0.25;
        b.vx = 0; b.vy = 0;
      }
    }
  }
}

function holdBall(state, dt) {
  if (state.possession == null) return;
  const owner = playerById(state.players, state.possession);
  if (!owner) { state.possession = null; return; }
  const b = state.ball;
  const px = owner.x + owner.facingX * (owner.r + b.r + 3);
  const py = owner.y + owner.facingY * (owner.r + b.r + 3);
  b.x = px; b.y = py; b.z = b.r;
  b.vx = owner.vx; b.vy = owner.vy; b.vz = 0;
}

function ballPhysics(state, events, dt) {
  const b = state.ball;
  // Vertical arc for lofted shots.
  if (b.z > b.r || b.vz > 0) {
    b.z += b.vz * dt;
    b.vz -= BALL.gravity * dt;
    if (b.z <= b.r) { b.z = b.r; b.vz = 0; }
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const damp = Math.exp(-BALL.friction * dt);
  b.vx *= damp;
  b.vy *= damp;
  if (Math.abs(b.vx) < 3) b.vx = 0;
  if (Math.abs(b.vy) < 3) b.vy = 0;

  const inMouth = Math.abs(b.y - CENTER.y) < GOAL.half;
  // Left and right goal lines.
  if (b.x - b.r < PITCH.x0) {
    if (inMouth && b.z < GOAL.half * 0.9) {
      if (b.x - b.r < PITCH.x0 - 6) { scoreGoal(state, 'away', events); return; }
    } else { b.x = PITCH.x0 + b.r; b.vx = Math.abs(b.vx) * BALL.wallBounce; }
  }
  if (b.x + b.r > PITCH.x1) {
    if (inMouth && b.z < GOAL.half * 0.9) {
      if (b.x + b.r > PITCH.x1 + 6) { scoreGoal(state, 'home', events); return; }
    } else { b.x = PITCH.x1 - b.r; b.vx = -Math.abs(b.vx) * BALL.wallBounce; }
  }
  if (b.y - b.r < PITCH.y0) { b.y = PITCH.y0 + b.r; b.vy = Math.abs(b.vy) * BALL.wallBounce; }
  if (b.y + b.r > PITCH.y1) { b.y = PITCH.y1 - b.r; b.vy = -Math.abs(b.vy) * BALL.wallBounce; }
}

function scoreGoal(state, team, events) {
  state.score[team] += 1;
  state.celebrate = CELEBRATE_SECONDS;
  state.celebrateTeam = team;
  state.crowd = 1;
  state.possession = null;
  state.lastGoalClock = state.clock;
  events.push(EVENT_GOAL);
  const b = state.ball;
  b.vx = 0; b.vy = 0; b.z = b.r; b.vz = 0;
}

function step(state, dt, controls) {
  const events = [];
  state.time += dt;
  if (state.fulltime) return 0;

  if (state.celebrate > 0) {
    state.celebrate -= dt;
    state.crowd = Math.min(1, state.crowd + dt * 2);
    if (state.celebrate <= 0) {
      kickoff(state, state.celebrateTeam === 'home' ? 'away' : 'home');
      events.push(EVENT_KICKOFF);
    }
    let bits = 0;
    for (const e of events) bits |= e;
    return bits;
  }

  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    state.fulltime = true;
    events.push(EVENT_FULLTIME);
    return EVENT_FULLTIME;
  }
  if (state.kickoffTimer > 0) state.kickoffTimer = Math.max(0, state.kickoffTimer - dt);

  if (controls && controls.switch) switchControlled(state);
  // Gentle auto-switch to the nearest defender when the ball is loose on our half.
  const cp0 = playerById(state.players, state.controlled);
  const owner0 = state.possession != null ? playerById(state.players, state.possession) : null;
  if (!controls || controls.autoSwitch !== false) {
    if (cp0 && (owner0 == null || owner0.team !== 'home')) {
      let best = null; let nd = Infinity;
      for (const p of state.players) {
        if (p.team !== 'home' || p.role === 'GK') continue;
        const d = dist2(p, state.ball);
        if (d < nd) { nd = d; best = p; }
      }
      if (best && best.id !== state.controlled && dist2(cp0, state.ball) > 320 * 320 && nd < dist2(cp0, state.ball) * 0.55) {
        state.controlled = best.id;
      }
    }
  }

  // Human kicks (only when the controlled player actually has the ball).
  const cp = playerById(state.players, state.controlled);
  if (controls && cp && state.possession === cp.id) {
    if (controls.pass && cp.kickCd <= 0) doPass(state, cp, events);
    else if (controls.shoot != null && cp.kickCd <= 0) doShoot(state, cp, controls.shoot, controls.aim, events);
  }

  markPressers(state);
  stepPlayers(state, dt, controls);
  aiKicks(state, dt, events);
  if (state.possession == null) grabBall(state);
  holdBall(state, dt);
  if (state.possession == null) ballPhysics(state, events, dt);

  state.crowd = Math.max(0.14, state.crowd - dt * 0.45);

  let bits = 0;
  for (const e of events) bits |= e;
  return bits;
}

export { CENTER, PITCH, GOAL, FIELD };
