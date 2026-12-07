// All drawing. The pitch, crowd, players, ball, scoreboard and clock are drawn in logical 1280x720
// coordinates and scaled to the window, so a screenshot at any size shows the same frame. Title,
// pause and full-time are drawn as overlays on top of the same live match.
import {
  BALL, CENTER, FIELD, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, TEAMS,
} from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_FULLTIME = 3;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function clockText(state) {
  const left = Math.max(0, state.clock);
  const m = Math.floor(left / 60);
  const s = Math.floor(left % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function makeCrowd() {
  const dots = [];
  // Bands above and below the pitch, plus thin margins at the sides.
  const add = (x, y) => {
    const shade = PALETTE.crowd[Math.floor(Math.random() * PALETTE.crowd.length)];
    dots.push({ x, y, shade, phase: Math.random() * Math.PI * 2 });
  };
  for (let y = 14; y < PITCH.y0 - 8; y += 13) {
    for (let x = 12; x < FIELD.width - 12; x += 13) add(x, y);
  }
  for (let y = PITCH.y1 + 8; y < FIELD.height - 10; y += 13) {
    for (let x = 12; x < FIELD.width - 12; x += 13) add(x, y);
  }
  return dots;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = makeCrowd();
  let scale = 1;
  let ox = 0;
  let oy = 0;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    scale = Math.min(w / FIELD.width, h / FIELD.height);
    ox = (w - FIELD.width * scale) / 2;
    oy = (h - FIELD.height * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function drawPitch(ctx, state) {
    // Grass with mown stripes.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
    const stripes = 10;
    const bw = (PITCH.x1 - PITCH.x0) / stripes;
    ctx.fillStyle = PALETTE.grassAlt;
    for (let i = 0; i < stripes; i += 2) {
      ctx.fillRect(PITCH.x0 + i * bw, PITCH.y0, bw, PITCH.y1 - PITCH.y0);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);

    const midY = CENTER.y;
    // Halfway line and centre circle.
    ctx.beginPath(); ctx.moveTo(CENTER.x, PITCH.y0); ctx.lineTo(CENTER.x, PITCH.y1); ctx.stroke();
    ctx.beginPath(); ctx.arc(CENTER.x, midY, 78, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(CENTER.x, midY, 4, 0, Math.PI * 2); ctx.fillStyle = PALETTE.line; ctx.fill();

    const boxH = 250;
    const boxW = 150;
    const box6H = 120;
    const box6W = 56;
    // Penalty areas and six-yard boxes on both ends.
    ctx.strokeRect(PITCH.x0, midY - boxH / 2, boxW, boxH);
    ctx.strokeRect(PITCH.x0, midY - box6H / 2, box6W, box6H);
    ctx.strokeRect(PITCH.x1 - boxW, midY - boxH / 2, boxW, boxH);
    ctx.strokeRect(PITCH.x1 - box6W, midY - box6H / 2, box6W, box6H);
    // Penalty spots and arcs.
    ctx.beginPath(); ctx.arc(PITCH.x0 + 100, midY, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(PITCH.x1 - 100, midY, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(PITCH.x0 + 100, midY, 60, -Math.PI / 2.6, Math.PI / 2.6); ctx.stroke();
    ctx.beginPath(); ctx.arc(PITCH.x1 - 100, midY, 60, Math.PI - Math.PI / 2.6, Math.PI + Math.PI / 2.6); ctx.stroke();
    // Corner arcs.
    const corners = [[PITCH.x0, PITCH.y0, 0], [PITCH.x1, PITCH.y0, Math.PI / 2], [PITCH.x1, PITCH.y1, Math.PI], [PITCH.x0, PITCH.y1, -Math.PI / 2]];
    for (const [cx, cy, a] of corners) { ctx.beginPath(); ctx.arc(cx, cy, 16, a, a + Math.PI / 2); ctx.stroke(); }

    // Goals and nets.
    drawGoal(ctx, PITCH.x0, midY, -1);
    drawGoal(ctx, PITCH.x1, midY, 1);
  }

  function drawGoal(ctx, x, cy, dir) {
    const top = cy - GOAL.half;
    const h = GOAL.half * 2;
    const back = x + dir * GOAL.depth;
    // Net fill.
    ctx.save();
    ctx.strokeStyle = PALETTE.net;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.85;
    for (let i = 1; i < 8; i += 1) {
      const yy = top + (h * i) / 8;
      ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(back, yy); ctx.stroke();
    }
    for (let i = 1; i < 5; i += 1) {
      const xx = x + (dir * GOAL.depth * i) / 5;
      ctx.beginPath(); ctx.moveTo(xx, top); ctx.lineTo(xx, top + h); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Posts and crossbar.
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(back, top); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, top + h); ctx.lineTo(back, top + h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(back, top); ctx.lineTo(back, top + h); ctx.stroke();
    ctx.restore();
  }

  function drawCrowd(ctx, state, t) {
    const intensity = state.crowd;
    for (let i = 0; i < crowd.length; i += 1) {
      const d = crowd[i];
      const bob = Math.sin(t * 3 + d.phase) * (1 + intensity * 3);
      ctx.fillStyle = d.shade;
      ctx.fillRect(d.x, d.y + bob, 7, 7);
    }
  }

  function drawPlayer(ctx, p, isControlled) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(p.x + 4, p.y + 6, p.r * 0.95, p.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    // Body.
    ctx.fillStyle = p.role === 'GK' ? team.keeper : team.primary;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = team.trim;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.facingX * (p.r + 7), p.y + p.facingY * (p.r + 7));
    ctx.stroke();
    // Number.
    ctx.fillStyle = team.trim;
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const num = p.role === 'GK' ? '1' : String((p.id % 5) + 2);
    ctx.fillText(num, p.x, p.y + 0.5);
    if (isControlled) {
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - p.r - 10);
      ctx.lineTo(p.x - 6, p.y - p.r - 19);
      ctx.lineTo(p.x + 6, p.y - p.r - 19);
      ctx.closePath(); ctx.fill();
      // Stamina arc.
      ctx.strokeStyle = p.stamina > 0.35 ? '#7fe08a' : '#ffb04a';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 10, -Math.PI / 2, -Math.PI / 2 + p.stamina * Math.PI * 2); ctx.stroke();
    }
  }

  function drawBall(ctx, state) {
    const b = state.ball;
    const z = b.z;
    // Shadow grows and fades as the ball rises.
    const sh = clamp(1 - z / 220, 0.35, 1);
    ctx.fillStyle = `rgba(0,0,0,${0.3 * sh})`;
    ctx.beginPath(); ctx.ellipse(b.x + 3, b.y + 5, b.r * (0.7 + sh * 0.5), b.r * 0.5 * sh, 0, 0, Math.PI * 2); ctx.fill();
    const by = b.y - z;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath(); ctx.arc(b.x, by, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#cfd6da'; ctx.lineWidth = 1.5; ctx.stroke();
    // A few dark patches so spin reads at speed.
    ctx.fillStyle = PALETTE.ballDark;
    const ang = state.time * 6;
    for (let i = 0; i < 3; i += 1) {
      const a = ang + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * b.r * 0.45, by + Math.sin(a) * b.r * 0.45, b.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawScoreboard(ctx, state) {
    const w = 460;
    const h = 66;
    const x = CENTER.x - w / 2;
    const y = 22;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 12); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 12); ctx.stroke();

    ctx.textBaseline = 'middle';
    // Home.
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAMS.home.primary;
    ctx.beginPath(); ctx.arc(x + 26, y + h / 2, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText(TEAMS.home.short, x + 42, y + h / 2);
    // Away.
    ctx.textAlign = 'right';
    ctx.fillStyle = TEAMS.away.primary;
    ctx.beginPath(); ctx.arc(x + w - 26, y + h / 2, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(TEAMS.away.short, x + w - 42, y + h / 2);
    // Score.
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${state.score.home}  -  ${state.score.away}`, CENTER.x, y + h / 2 + 1);
    // Clock pill.
    const pillW = 84;
    const px = CENTER.x - pillW / 2;
    ctx.fillStyle = '#0a1712';
    roundRect(ctx, px, y + h + 6, pillW, 26, 8); ctx.fill();
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText(clockText(state), CENTER.x, y + h + 20);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `11px ${FONT}`;
    ctx.fillText('MATCH TIME', CENTER.x, y + h + 44);
  }

  function drawPowerMeter(ctx, hud) {
    if (!hud || !hud.showCharge) return;
    const w = 240;
    const h = 14;
    const x = CENTER.x - w / 2;
    const y = FIELD.height - 46;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(ctx, x, y, w, h, 7); ctx.fill();
    const p = clamp(hud.charge, 0, 1);
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#5ad46a'); grad.addColorStop(0.6, '#ffd24a'); grad.addColorStop(1, '#ff5a52');
    ctx.fillStyle = grad;
    roundRect(ctx, x + 2, y + 2, (w - 4) * p, h - 4, 5); ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER — release J / mouse', CENTER.x, y - 8);
  }

  function overlay(ctx, title, lines, accent) {
    ctx.fillStyle = 'rgba(6,12,9,0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent || PALETTE.accent;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText(title, CENTER.x, CENTER.y - 60);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    lines.forEach((ln, i) => ctx.fillText(ln, CENTER.x, CENTER.y + 20 + i * 32));
  }

  function draw(state, screen, best, hud) {
    resize();
    const t = state.time;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);

    drawCrowd(ctx, state, t);
    drawPitch(ctx, state);

    // Players behind the ball, controlled one last so its ring sits on top.
    for (const p of state.players) if (p.id !== state.controlled) drawPlayer(ctx, p, false);
    const cp = state.players.find((p) => p.id === state.controlled);
    if (cp) drawPlayer(ctx, cp, true);

    drawBall(ctx, state);
    drawScoreboard(ctx, state);
    drawPowerMeter(ctx, hud);

    if (state.celebrate > 0) {
      const team = TEAMS[state.celebrateTeam] || TEAMS.home;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.globalAlpha = clamp(state.celebrate / 1.2, 0, 1);
      ctx.fillStyle = team.primary;
      ctx.font = `bold 120px ${FONT}`;
      ctx.fillText('GOAL!', CENTER.x, CENTER.y - 30);
      ctx.globalAlpha = 1;
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 26px ${FONT}`;
      ctx.fillText(`${team.name} score!`, CENTER.x, CENTER.y + 60);
    }

    if (screen === SCREEN_TITLE) {
      overlay(ctx, 'PITCH RIVALS', [
        '5-a-side arcade football',
        'Move: WASD / Arrows   ·   Sprint: Shift',
        'Pass: Space   ·   Shoot: hold J or mouse   ·   Switch: Q',
        best > 0 ? `Best result: ${best}` : 'Press Enter / Space to kick off',
      ], PALETTE.accent);
    } else if (screen === SCREEN_PAUSED) {
      overlay(ctx, 'PAUSED', ['Press Enter / Space to resume'], PALETTE.muted);
    } else if (screen === SCREEN_FULLTIME) {
      const hs = state.score.home;
      const as = state.score.away;
      const result = hs > as ? `${TEAMS.home.name} win!` : as > hs ? `${TEAMS.away.name} win!` : 'Honours even';
      overlay(ctx, 'FULL TIME', [
        `${TEAMS.home.short} ${hs} - ${as} ${TEAMS.away.short}`,
        result,
        'Press Enter / Space to play again',
      ], PALETTE.accent);
    }
  }

  return { draw, resize };
}

export { clockText, MATCH_SECONDS };
