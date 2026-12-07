// Backyard Cup: everything the eye sees. One canvas, one draw() per frame: the
// pitch and its markings, the crowd, the players and the ball, the scoreboard,
// the goal banner and confetti, and the title / paused / full-time screens.
import {
  BALL_R,
  CENTRE,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_MOUTH,
  GOAL_TOP,
  MATCH_SECONDS,
  PITCH,
  PLAYER_R,
  SCORE_H,
  SCREENS,
  TEAMS,
  VIEW_H,
  VIEW_W,
} from './config.js';

const PITCH_LIGHT = '#43a866';
const PITCH_DARK = '#37925a';
const LINE = 'rgba(255,255,255,0.92)';

function clockText(seconds) {
  const total = Math.floor(seconds);
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function halfText(seconds) {
  return seconds < MATCH_SECONDS / 2 ? '1ST HALF' : '2ND HALF';
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;

  function drawPitch() {
    // Mown stripes.
    const stripes = 10;
    const stripeW = (PITCH.right - PITCH.left) / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PITCH_LIGHT : PITCH_DARK;
      ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
    }
    // Surround.
    ctx.fillStyle = '#2c7a48';
    ctx.fillRect(0, SCORE_H, VIEW_W, PITCH.top - SCORE_H);
    ctx.fillRect(0, PITCH.bottom, VIEW_W, VIEW_H - PITCH.bottom);
    ctx.fillRect(0, PITCH.top, PITCH.left, PITCH.bottom - PITCH.top);
    ctx.fillRect(PITCH.right, PITCH.top, VIEW_W - PITCH.right, PITCH.bottom - PITCH.top);

    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    // Boundary.
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(CENTRE.x, PITCH.top);
    ctx.lineTo(CENTRE.x, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = LINE;
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 3, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes.
    const boxW = 118;
    const boxH = 250;
    const boxTop = CENTRE.y - boxH / 2;
    ctx.strokeRect(PITCH.left, boxTop, boxW, boxH);
    ctx.strokeRect(PITCH.right - boxW, boxTop, boxW, boxH);
    const sixW = 52;
    const sixH = 150;
    const sixTop = CENTRE.y - sixH / 2;
    ctx.strokeRect(PITCH.left, sixTop, sixW, sixH);
    ctx.strokeRect(PITCH.right - sixW, sixTop, sixW, sixH);
    // Penalty spots.
    ctx.beginPath();
    ctx.arc(PITCH.left + 84, CENTRE.y, 3, 0, Math.PI * 2);
    ctx.arc(PITCH.right - 84, CENTRE.y, 3, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const [cx, cy, a0] of [
      [PITCH.left, PITCH.top, 0],
      [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI],
      [PITCH.left, PITCH.bottom, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 12, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const isLeft = side === 0;
      const lineX = isLeft ? PITCH.left : PITCH.right;
      const netX0 = isLeft ? lineX - GOAL_DEPTH : lineX;
      const netX1 = isLeft ? lineX : lineX + GOAL_DEPTH;
      // Net: pale fill with a crosshatch.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(netX0, GOAL_TOP, netX1 - netX0, GOAL_BOTTOM - GOAL_TOP);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let y = GOAL_TOP + 8; y < GOAL_BOTTOM; y += 12) {
        ctx.beginPath();
        ctx.moveTo(netX0, y);
        ctx.lineTo(netX1, y);
        ctx.stroke();
      }
      for (let x = netX0 + 6; x < netX1; x += 8) {
        ctx.beginPath();
        ctx.moveTo(x, GOAL_TOP);
        ctx.lineTo(x, GOAL_BOTTOM);
        ctx.stroke();
      }
      // Frame.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lineX, GOAL_TOP);
      ctx.lineTo(netX0 === lineX ? netX1 : netX0, GOAL_TOP);
      ctx.lineTo(netX0 === lineX ? netX1 : netX0, GOAL_BOTTOM);
      ctx.lineTo(lineX, GOAL_BOTTOM);
      ctx.stroke();
      // Posts.
      ctx.fillStyle = '#ffffff';
      for (const y of [GOAL_TOP, GOAL_BOTTOM]) {
        ctx.beginPath();
        ctx.arc(lineX, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawCrowd(state) {
    const bounce = state.excitement;
    for (const fan of state.crowd) {
      const hop = bounce > 0 ? Math.abs(Math.sin(state.time * 7 + fan.phase)) * bounce * 7 : 0;
      ctx.fillStyle = fan.color;
      ctx.beginPath();
      ctx.arc(fan.x, fan.y - hop, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayers(state) {
    for (const p of state.players) {
      const team = TEAMS[p.team];
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + PLAYER_R - 2, PLAYER_R * 0.9, PLAYER_R * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      // Controlled ring.
      if (p.controlled) {
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, PLAYER_R + 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Body.
      ctx.fillStyle = team.shirt;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R - 1.5, 0, Math.PI * 2);
      ctx.stroke();
      // Facing tick.
      ctx.fillStyle = team.trim;
      ctx.beginPath();
      const tx = p.x + p.face * (PLAYER_R + 3);
      ctx.moveTo(tx, p.y - 4);
      ctx.lineTo(tx + p.face * 6, p.y);
      ctx.lineTo(tx, p.y + 4);
      ctx.closePath();
      ctx.fill();
      // Number.
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), p.x, p.y + 0.5);
      // Stamina bar under the controlled player.
      if (p.controlled) {
        const w = 30;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(p.x - w / 2, p.y + PLAYER_R + 7, w, 4);
        ctx.fillStyle = p.stamina > 25 ? '#7dff6a' : '#ff5a3c';
        ctx.fillRect(p.x - w / 2, p.y + PLAYER_R + 7, (w * p.stamina) / 100, 4);
      }
      // Shot-charge ring while winding up.
      if (p.controlled && p.charge > 0) {
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, PLAYER_R + 11, -Math.PI / 2, -Math.PI / 2 + p.charge * Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    // Motion trail for a fast ball.
    if (speed > 240) {
      for (let i = 0; i < state.trail.length; i += 1) {
        const point = state.trail[i];
        const alpha = (i / state.trail.length) * 0.25;
        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(point.x, point.y, BALL_R * (0.4 + 0.6 * (i / state.trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const lift = ball.z;
    const shadowR = Math.max(2, BALL_R - lift * 0.03);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 3, shadowR, shadowR * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - lift * 0.85;
    const br = BALL_R + lift * 0.012;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ball.x, by, br, 0, Math.PI * 2);
    ctx.stroke();
    // Patches.
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(ball.x, by, br * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - br * 0.55, by - br * 0.4, br * 0.18, 0, Math.PI * 2);
    ctx.arc(ball.x + br * 0.55, by + br * 0.35, br * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawConfetti(state) {
    for (const piece of state.confetti) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, piece.life / piece.maxLife);
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.rot);
      ctx.fillStyle = piece.color;
      ctx.fillRect(-3, -2, 6, 4);
      ctx.restore();
    }
  }

  function drawScoreboard(state) {
    ctx.fillStyle = '#10151d';
    ctx.fillRect(0, 0, VIEW_W, SCORE_H);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, SCORE_H - 2, VIEW_W, 2);
    ctx.textBaseline = 'middle';
    // Red name, right-aligned on the left.
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.beginPath();
    ctx.arc(56, SCORE_H / 2, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('EMBER FOXES', 72, SCORE_H / 2);
    // Blue name, left-aligned on the right.
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.beginPath();
    ctx.arc(VIEW_W - 56, SCORE_H / 2, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText('HARBOR BLUES', VIEW_W - 72, SCORE_H / 2);
    // Score, dead centre.
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, VIEW_W / 2, 24);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2e0';
    const label = state.phase === 'over' ? 'FULL TIME' : `${clockText(state.time)}  ·  ${halfText(state.time)}`;
    ctx.fillText(label, VIEW_W / 2, 46);
  }

  function drawBanner(state) {
    const banner = state.banner;
    if (!banner) return;
    const pop = Math.min(1, banner.t * 5);
    const scale = 0.7 + 0.3 * pop;
    ctx.save();
    ctx.translate(VIEW_W / 2, 250);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.min(1, banner.t * 4);
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText(banner.text, 0, 0);
    ctx.fillStyle = TEAMS[banner.team].trim;
    ctx.fillText(banner.text, 0, 0);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(`${TEAMS[banner.team].name} score!`, 0, 48);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${TEAMS[banner.team].name} score!`, 0, 48);
    ctx.restore();
  }

  function drawHints() {
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD move  ·  X / click pass  ·  hold SPACE to shoot  ·  SHIFT sprint  ·  TAB switch player  ·  P pause  ·  M mute', VIEW_W / 2, VIEW_H - 8);
  }

  function dim(alpha) {
    ctx.fillStyle = `rgba(8,12,18,${alpha})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function drawTitle(state) {
    dim(0.62);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillText('BACKYARD CUP', VIEW_W / 2, 170);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('5 v 5 street soccer  ·  Ember Foxes vs Harbor Blues', VIEW_W / 2, 216);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#dbe4f0';
    ctx.fillText('Two minutes on the clock. Most goals wins. First to the ball wins the day.', VIEW_W / 2, 252);
    ctx.fillText('WASD / arrows — move      X or click — pass      hold SPACE — shoot', VIEW_W / 2, 300);
    ctx.fillText('SHIFT — sprint (watch stamina)      TAB — switch player      P — pause', VIEW_W / 2, 326);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Press SPACE to kick off', VIEW_W / 2, 392);
  }

  function drawPaused() {
    dim(0.6);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, 270);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#dbe4f0';
    ctx.fillText('Press P to resume', VIEW_W / 2, 316);
  }

  function drawOver(state) {
    dim(0.66);
    const winner = state.winner;
    const title = winner === 'draw' ? 'DRAW!' : `${TEAMS[winner].name} WIN!`;
    const color = winner === 'draw' ? '#ffffff' : TEAMS[winner].trim;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(title, VIEW_W / 2, 210);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(`FULL TIME   ${state.score[0]}  –  ${state.score[1]}`, VIEW_W / 2, 276);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = '#dbe4f0';
    ctx.fillText(`Shots   Ember ${state.shots[0]}  ·  Harbor ${state.shots[1]}`, VIEW_W / 2, 322);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press SPACE to play again', VIEW_W / 2, 380);
  }

  function draw(state, screen) {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#10151d';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawPitch();
    drawGoals();
    drawCrowd(state);
    drawPlayers(state);
    drawBall(state);
    drawConfetti(state);
    drawScoreboard(state);
    if (screen === SCREENS.PLAY) drawHints();
    drawBanner(state);
    if (screen === SCREENS.TITLE) drawTitle(state);
    else if (screen === SCREENS.PAUSED) drawPaused();
    else if (screen === SCREENS.OVER) drawOver(state);
  }

  return { draw };
}
