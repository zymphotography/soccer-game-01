// Backyard Cup: the match itself. Pure simulation, no DOM and no canvas, so the
// same file runs in the browser and in Node tests. A step is one fixed 1/60 s
// tick: players move, the ball rolls, tackles land, goals and throw-ins are
// judged, the clock runs. Rendering lives in render.js; staging lives in shots.js.
import {
  BALL_FRICTION,
  BALL_GRAVITY,
  BALL_R,
  CENTRE,
  CROSSBAR_Z,
  EVENT_GOAL,
  EVENT_KICK,
  EVENT_OVER,
  EVENT_SHOT,
  EVENT_STEAL,
  EVENT_THROWIN,
  EVENT_WHISTLE,
  FORMATION,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_MOUTH,
  GOAL_PAUSE,
  GOAL_TOP,
  KICKOFF_PAUSE,
  MATCH_SECONDS,
  PASS_SPEED,
  PICKUP_R,
  PICKUP_SPEED,
  PICKUP_Z,
  PITCH,
  PLAYER_R,
  POST_R,
  SHOT_BASE,
  SHOT_CHARGE_TIME,
  SHOT_EXTRA,
  SHOT_LIFT,
  SPRINT_SPEED,
  STAMINA_DRAIN,
  STAMINA_FLOOR,
  STAMINA_MAX,
  STAMINA_REGEN,
  TACKLE_R,
  TACKLE_TIME,
  TEAMS,
  THROWIN_PAUSE,
  WALK_SPEED,
} from './config.js';

const CONFETTI_COLORS = ['#ffd23f', '#ff5a3c', '#3fa9ff', '#7dff6a', '#ff8fd0', '#ffffff'];

/** The goal a team attacks: its centre and the line it sits on. */
export function goalTarget(team) {
  const attacksRight = TEAMS[team].attacks === 1;
  return { x: attacksRight ? PITCH.right : PITCH.left, y: CENTRE.y };
}

/** Where a team's own goal sits, for its keeper. */
function ownGoalX(team) {
  return TEAMS[team].attacks === 1 ? PITCH.left : PITCH.right;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  // Set by shootBall during a step so the caller hears a shot as its own event.
  let shotFired = false;
  const state = {
    time: 0,
    score: [0, 0],
    shots: [0, 0],
    phase: 'kickoff',
    phaseT: 0,
    banner: null,
    players: [],
    ball: { x: CENTRE.x, y: CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, lastTouch: 0, noPickup: -1, noPickupT: 0 },
    trail: [],
    confetti: [],
    crowd: [],
    excitement: 0,
    kickoffTeam: 0,
    throwIn: null,
    winner: null,
    demo: false,
    controlIndex: 4, // the red forward starts on the ball at kickoff
    switchT: 0,
  };

  function formationSpot(team, index) {
    const shape = FORMATION[index];
    const x = PITCH.left + shape.x * (PITCH.right - PITCH.left);
    const y = PITCH.top + shape.y * (PITCH.bottom - PITCH.top);
    if (TEAMS[team].attacks === 1) return { x, y };
    return { x: PITCH.right - (x - PITCH.left), y };
  }

  function makeCrowd() {
    const crowd = [];
    const colors = ['#ff5a3c', '#ffd23f', '#3fa9ff', '#7dff6a', '#ff8fd0', '#ffffff', '#ff9d5c'];
    // A ring of spectators around the pitch, denser behind the goals.
    for (let i = 0; i < 260; i += 1) {
      const side = i % 4;
      let x;
      let y;
      if (side === 0) {
        x = random.range(8, 952);
        y = random.range(60, PITCH.top - 8);
      } else if (side === 1) {
        x = random.range(8, 952);
        y = random.range(PITCH.bottom + 8, 592);
      } else if (side === 2) {
        x = random.range(6, PITCH.left - 8);
        y = random.range(84, 576);
      } else {
        x = random.range(PITCH.right + 8, 954);
        y = random.range(84, 576);
      }
      crowd.push({ x, y, color: colors[i % colors.length], phase: random.range(0, Math.PI * 2) });
    }
    return crowd;
  }

  function reset() {
    state.time = 0;
    state.score = [0, 0];
    state.shots = [0, 0];
    state.phase = 'kickoff';
    state.phaseT = 0;
    state.banner = null;
    state.ball = { x: CENTRE.x, y: CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, lastTouch: 0, noPickup: -1, noPickupT: 0 };
    state.trail = [];
    state.confetti = [];
    state.excitement = 0;
    state.kickoffTeam = 0;
    state.throwIn = null;
    state.winner = null;
    state.switchT = 0;
    state.players = [];
    for (let team = 0; team < 2; team += 1) {
      for (let i = 0; i < 5; i += 1) {
        const spot = formationSpot(team, i);
        state.players.push({
          team,
          num: i + 1,
          role: FORMATION[i].role,
          x: spot.x,
          y: spot.y,
          vx: 0,
          vy: 0,
          face: TEAMS[team].attacks,
          stamina: STAMINA_MAX,
          charge: 0,
          tackleT: 0,
          diveT: 0,
          reactT: 0,
          controlled: false,
        });
      }
    }
    state.crowd = makeCrowd();
    // The kickoff forward takes the ball.
    const kicker = state.players[4];
    kicker.x = CENTRE.x - 16;
    kicker.y = CENTRE.y;
    kicker.controlled = true;
    state.controlIndex = 4;
    state.ball.owner = 4;
  }

  function playerAt(index) {
    return state.players[index];
  }

  function carrier() {
    return state.ball.owner >= 0 ? state.players[state.ball.owner] : null;
  }

  function teamHasBall(team) {
    const c = carrier();
    return c !== null && c.team === team;
  }

  function nearestOutfield(team, x, y) {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      if (p.team !== team || p.role === 'GK') continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function nearestPlayer(team, x, y, skipIndex = -1) {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      if (p.team !== team || i === skipIndex) continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function steer(player, tx, ty, speed, dt) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) {
      player.vx = 0;
      player.vy = 0;
      return;
    }
    const cap = Math.min(speed, d / dt);
    player.vx = (dx / d) * cap;
    player.vy = (dy / d) * cap;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.face = player.vx >= 0 ? 1 : -1;
    clampPlayer(player);
  }

  function clampPlayer(player) {
    player.x = clamp(player.x, PITCH.left + PLAYER_R, PITCH.right - PLAYER_R);
    player.y = clamp(player.y, PITCH.top + PLAYER_R, PITCH.bottom - PLAYER_R);
    if (player.role === 'GK') {
      const gx = ownGoalX(player.team);
      const dir = TEAMS[player.team].attacks === 1 ? 1 : -1;
      player.x = clamp(player.x, Math.min(gx, gx + dir * 96), Math.max(gx, gx + dir * 96));
    }
  }

  function separatePlayers() {
    for (let i = 0; i < state.players.length; i += 1) {
      for (let j = i + 1; j < state.players.length; j += 1) {
        const a = state.players[i];
        const b = state.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER_R * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function bestPassTarget(from, aimDir, aimPoint) {
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < state.players.length; i += 1) {
      const mate = state.players[i];
      // Never pass back to the keeper under pressure: the keeper can only
      // punt it away, and a pass at his feet invites a parry straight back.
      if (mate.team !== from.team || mate.role === 'GK' || i === state.ball.owner) continue;
      const dx = mate.x - from.x;
      const dy = mate.y - from.y;
      const d = Math.hypot(dx, dy);
      if (d < 12) continue;
      let score = -d * 0.35;
      if (aimDir) score += ((dx * aimDir.x + dy * aimDir.y) / d) * 160;
      if (aimPoint) score -= dist(mate.x, mate.y, aimPoint.x, aimPoint.y) * 0.8;
      // Prefer a mate moving toward the goal they attack, and one with space.
      const goal = goalTarget(from.team);
      score += (dist(from.x, from.y, goal.x, goal.y) - dist(mate.x, mate.y, goal.x, goal.y)) * 0.5;
      let nearestFoe = Infinity;
      for (const foe of state.players) {
        if (foe.team === from.team) continue;
        nearestFoe = Math.min(nearestFoe, dist(mate.x, mate.y, foe.x, foe.y));
      }
      score += Math.min(nearestFoe, 120) * 0.4;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  function passBall(fromIndex, aimDir, aimPoint) {
    const from = state.players[fromIndex];
    const targetIndex = bestPassTarget(from, aimDir, aimPoint);
    if (targetIndex === null) return false;
    const target = state.players[targetIndex];
    const lead = 0.32;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const dx = tx - state.ball.x;
    const dy = ty - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / d) * PASS_SPEED;
    state.ball.vy = (dy / d) * PASS_SPEED;
    state.ball.vz = 0;
    state.ball.owner = -1;
    state.ball.lastTouch = from.team;
    state.ball.noPickup = fromIndex;
    state.ball.noPickupT = 0.25;
    return true;
  }

  function shootBall(fromIndex, charge) {
    const from = state.players[fromIndex];
    const goal = goalTarget(from.team);
    const aimY = clamp(CENTRE.y + from.vy * 0.12 + (random.next() - 0.5) * 56, GOAL_TOP + 10, GOAL_BOTTOM - 10);
    const dx = goal.x - state.ball.x;
    const dy = aimY - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = SHOT_BASE + SHOT_EXTRA * charge;
    state.ball.vx = (dx / d) * speed;
    state.ball.vy = (dy / d) * speed;
    // Take the shot's lift down with the range: a full-power shot from a
    // normal shooting distance must still be under the crossbar when it
    // reaches the line (z(t) = lift*t - 450*t^2 stays below CROSSBAR_Z).
    state.ball.vz = SHOT_LIFT * charge;
    state.ball.owner = -1;
    state.ball.lastTouch = from.team;
    state.ball.noPickup = fromIndex;
    state.ball.noPickupT = 0.3;
    state.shots[from.team] += 1;
    from.charge = 0;
    shotFired = true;
  }

  function spawnConfetti(x, y) {
    for (let i = 0; i < 130; i += 1) {
      state.confetti.push({
        x: x + random.range(-30, 30),
        y: y + random.range(-40, 40),
        vx: random.range(-160, 160),
        vy: random.range(-260, -40),
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: random.range(1.2, 2.2),
        maxLife: 2.2,
        rot: random.range(0, Math.PI * 2),
        vr: random.range(-6, 6),
      });
    }
  }

  function awardGoal(team) {
    state.score[team] += 1;
    state.phase = 'goal';
    state.phaseT = 0;
    state.banner = { text: 'GOAL!', team, t: 0 };
    state.excitement = 1;
    const goal = goalTarget(team);
    spawnConfetti(goal.x, CENTRE.y);
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.owner = -1;
    return EVENT_GOAL;
  }

  function kickoff(team) {
    state.kickoffTeam = team;
    for (let t = 0; t < 2; t += 1) {
      for (let i = 0; i < 5; i += 1) {
        const p = state.players[t * 5 + i];
        const spot = formationSpot(t, i);
        p.x = spot.x;
        p.y = spot.y;
        p.vx = 0;
        p.vy = 0;
        p.charge = 0;
        p.tackleT = 0;
        p.stamina = STAMINA_MAX;
      }
    }
    const kickerIndex = team * 5 + 4;
    const kicker = state.players[kickerIndex];
    kicker.x = CENTRE.x - TEAMS[team].attacks * 16;
    kicker.y = CENTRE.y;
    state.ball = { x: CENTRE.x, y: CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, owner: kickerIndex, lastTouch: team, noPickup: -1, noPickupT: 0 };
    state.trail = [];
    state.throwIn = null;
    state.banner = null;
    state.phase = 'kickoff';
    state.phaseT = 0;
    if (team === 0) {
      state.players[state.controlIndex].controlled = false;
      state.controlIndex = kickerIndex;
      kicker.controlled = true;
    }
  }

  function startThrowIn(x, y, awardedTeam) {
    state.throwIn = { x, y, team: awardedTeam, t: THROWIN_PAUSE };
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.owner = -1;
    state.ball.x = clamp(x, PITCH.left + BALL_R + 2, PITCH.right - BALL_R - 2);
    state.ball.y = clamp(y, PITCH.top + BALL_R + 2, PITCH.bottom - BALL_R - 2);
    return EVENT_THROWIN;
  }

  function finishThrowIn() {
    const spot = state.throwIn;
    const receiver = nearestPlayer(spot.team, spot.x, spot.y);
    const mate = state.players[receiver];
    state.ball.x = mate.x + mate.face * 16;
    state.ball.y = mate.y;
    state.ball.owner = receiver;
    state.ball.lastTouch = spot.team;
    state.throwIn = null;
    if (spot.team === 0 && mate.role !== 'GK') {
      state.players[state.controlIndex].controlled = false;
      state.controlIndex = receiver;
      mate.controlled = true;
    }
  }

  // ---- AI: one decision per player per tick ----
  function aiMove(player, index, dt) {
    const ball = state.ball;
    const myGoal = ownGoalX(player.team);
    const attackGoal = goalTarget(player.team);
    const c = carrier();
    const iHaveIt = ball.owner === index;
    const mateHasIt = c !== null && c.team === player.team;
    const foeHasIt = c !== null && c.team !== player.team;

    if (player.role === 'GK') {
      // Hold the line between the ball and the goal, not on the ball's line:
      // a shot to the far side should beat the keeper.
      const guardX = myGoal + (TEAMS[player.team].attacks === 1 ? 16 : -16);
      const guardY = clamp(CENTRE.y + (ball.y - CENTRE.y) * 0.25, GOAL_TOP + 10, GOAL_BOTTOM - 10);
      const ballComing = ball.owner === -1 && ball.vx !== 0;
      const towardMe = (player.team === 0 && ball.vx < -200) || (player.team === 1 && ball.vx > 200);
      const close = dist(ball.x, ball.y, myGoal, CENTRE.y) < 230;
      if (ballComing && towardMe && close) {
        player.reactT += dt;
        if (player.reactT > 0.32) {
          const t = clamp(dist(ball.x, ball.y, myGoal, ball.y) / Math.max(1, Math.hypot(ball.vx, ball.vy)), 0, 0.6);
          steer(player, ball.x + ball.vx * t, ball.y + ball.vy * t, SPRINT_SPEED * 1.05, dt);
          return;
        }
      } else {
        player.reactT = 0;
      }
      steer(player, guardX, guardY, WALK_SPEED, dt);
      return;
    }

    if (iHaveIt) {
      // Dribble at the goal; pass when closed down, shoot when in range.
      const goalD = dist(player.x, player.y, attackGoal.x, CENTRE.y);
      let nearestFoe = Infinity;
      let foeAhead = null;
      for (const foe of state.players) {
        if (foe.team === player.team) continue;
        const d = dist(player.x, player.y, foe.x, foe.y);
        if (d < nearestFoe) {
          nearestFoe = d;
          foeAhead = foe;
        }
      }
      if (goalD < 290 && (nearestFoe > 30 || goalD < 165)) {
        shootBall(index, 0.55 + random.next() * 0.3);
        return;
      }
      if (nearestFoe < 32 && foeAhead) {
        const away = { x: player.x - foeAhead.x, y: player.y - foeAhead.y };
        const len = Math.hypot(away.x, away.y) || 1;
        passBall(index, { x: away.x / len, y: away.y / len }, null);
        return;
      }
      const zig = Math.sin(state.time * 2.1 + index) * 26;
      steer(player, attackGoal.x, CENTRE.y + zig, WALK_SPEED * 1.02, dt);
      return;
    }

    if (mateHasIt) {
      // Support: hold a lane, one forward runs in behind.
      const spot = formationSpot(player.team, player.num - 1);
      let tx = spot.x + (ball.x - CENTRE.x) * 0.3;
      let ty = spot.y + (ball.y - CENTRE.y) * 0.3;
      if (player.role === 'FW' && c && dist(c.x, c.y, attackGoal.x, CENTRE.y) < 320) {
        tx = attackGoal.x - TEAMS[player.team].attacks * 120;
        ty = CENTRE.y + (player.num === 4 ? -70 : 70);
      }
      // Stay goal-side of the ball's line: never drift past the carrier toward goal.
      steer(player, tx, ty, WALK_SPEED * 0.95, dt);
      return;
    }

    if (foeHasIt) {
      // Nearest outfield presses the carrier; the next drops goal-side.
      const presser = nearestOutfield(player.team, c.x, c.y);
      if (presser === index) {
        const t = 0.25;
        steer(player, c.x + c.vx * t, c.y + c.vy * t, SPRINT_SPEED * 0.94, dt);
      } else {
        const gx = c.x + (myGoal - c.x) * 0.45;
        const gy = c.y + (CENTRE.y - c.y) * 0.45;
        steer(player, gx, gy, WALK_SPEED * 0.9, dt);
      }
      return;
    }

    // Loose ball: nearest outfield chases, the rest hold shape.
    const chaser = nearestOutfield(player.team, ball.x, ball.y);
    if (chaser === index) {
      const t = clamp(dist(ball.x, ball.y, player.x, player.y) / Math.max(1, Math.hypot(ball.vx, ball.vy)), 0, 0.5);
      steer(player, ball.x + ball.vx * t, ball.y + ball.vy * t, SPRINT_SPEED, dt);
    } else {
      const spot = formationSpot(player.team, player.num - 1);
      steer(player, spot.x + (ball.x - CENTRE.x) * 0.25, spot.y + (ball.y - CENTRE.y) * 0.25, WALK_SPEED * 0.85, dt);
    }
  }

  function updateBall(dt) {
    const ball = state.ball;
    if (ball.owner >= 0) {
      const owner = state.players[ball.owner];
      const bx = owner.x + owner.face * 16;
      const by = owner.y + 4;
      ball.x = bx;
      ball.y = by;
      ball.z = Math.max(0, ball.z - 240 * dt);
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.vz = 0;
      return;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    ball.vz -= BALL_GRAVITY * dt;
    if (ball.z < 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 70 ? -ball.vz * 0.45 : 0;
    }
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0) {
      const decel = BALL_FRICTION * dt;
      const next = Math.max(0, speed - decel);
      ball.vx = (ball.vx / speed) * next;
      ball.vy = (ball.vy / speed) * next;
    }
    if (ball.noPickupT > 0) ball.noPickupT -= dt;
    state.trail.push({ x: ball.x, y: ball.y });
    if (state.trail.length > 8) state.trail.shift();
  }

  function checkSaves() {
    const ball = state.ball;
    if (ball.owner >= 0) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < 200) return;
    for (const keeper of state.players) {
      if (keeper.role !== 'GK') continue;
      // Only a ball travelling at the keeper's goal can be saved: a sideways
      // pass across the keeper's feet is not a shot, and parrying it would
      // hand the ball straight back to the passer.
      const towardGoal = keeper.team === 0 ? ball.vx < -200 : ball.vx > 200;
      if (!towardGoal) continue;
      const dx = ball.x - keeper.x;
      const dy = ball.y - keeper.y;
      const d = Math.hypot(dx, dy);
      const reach = PLAYER_R + BALL_R;
      if (d >= reach || d < 0.01) continue;
      // A save: the ball is parried away from the keeper, losing most of its pace.
      const nx = dx / d;
      const ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot >= 0) continue;
      ball.vx = (ball.vx - 2 * dot * nx) * 0.4;
      ball.vy = (ball.vy - 2 * dot * ny) * 0.4;
      ball.vz = 70;
      ball.lastTouch = keeper.team;
      ball.noPickup = state.players.indexOf(keeper);
      ball.noPickupT = 0.2;
      ball.x = keeper.x + nx * reach;
      ball.y = keeper.y + ny * reach;
      return;
    }
  }

  function checkPickup() {
    const ball = state.ball;
    if (ball.owner >= 0 || state.throwIn) return;
    if (Math.hypot(ball.vx, ball.vy) > PICKUP_SPEED || ball.z > PICKUP_Z) return;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < state.players.length; i += 1) {
      if (i === ball.noPickup && ball.noPickupT > 0) continue;
      const p = state.players[i];
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0 && bestD < PICKUP_R) {
      ball.owner = best;
      ball.lastTouch = state.players[best].team;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      // The ring follows a pickup, unless the keeper claimed it: he punts at
      // once, so control stays where it was.
      if (state.players[best].team === 0 && state.players[best].role !== 'GK' && !state.demo) {
        state.players[state.controlIndex].controlled = false;
        state.controlIndex = best;
        state.players[best].controlled = true;
      }
    }
  }

  function checkTackles(dt) {
    const c = carrier();
    if (!c) return 0;
    for (let i = 0; i < state.players.length; i += 1) {
      const foe = state.players[i];
      if (foe.team === c.team) continue;
      if (dist(foe.x, foe.y, c.x, c.y) < TACKLE_R) {
        foe.tackleT += dt;
        if (foe.tackleT >= TACKLE_TIME) {
          foe.tackleT = 0;
          state.ball.owner = i;
          state.ball.lastTouch = foe.team;
          if (foe.team === 0 && foe.role !== 'GK' && !state.demo) {
            state.players[state.controlIndex].controlled = false;
            state.controlIndex = i;
            foe.controlled = true;
          }
          return EVENT_STEAL;
        }
      } else {
        foe.tackleT = 0;
      }
    }
    return 0;
  }

  function bounceOffPost(px, py) {
    const ball = state.ball;
    const dx = ball.x - px;
    const dy = ball.y - py;
    const d = Math.hypot(dx, dy);
    const min = POST_R + BALL_R;
    if (d < min && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.6;
        ball.vy *= 0.6;
      }
      ball.x = px + nx * min;
      ball.y = py + ny * min;
      return true;
    }
    return false;
  }

  function checkBounds() {
    const ball = state.ball;
    if (ball.owner >= 0 || state.throwIn) return 0;
    // Posts first: a shot off the woodwork stays in play.
    bounceOffPost(PITCH.left, GOAL_TOP);
    bounceOffPost(PITCH.left, GOAL_BOTTOM);
    bounceOffPost(PITCH.right, GOAL_TOP);
    bounceOffPost(PITCH.right, GOAL_BOTTOM);
    // Goal lines. Red attacks the right-hand goal, blue the left: a ball over
    // the right line is red's goal, over the left line blue's.
    if (ball.x < PITCH.left - BALL_R) {
      if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM && ball.z < CROSSBAR_Z) return awardGoal(1);
      return startThrowIn(PITCH.left + BALL_R + 2, ball.y, 1 - ball.lastTouch);
    }
    if (ball.x > PITCH.right + BALL_R) {
      if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM && ball.z < CROSSBAR_Z) return awardGoal(0);
      return startThrowIn(PITCH.right - BALL_R - 2, ball.y, 1 - ball.lastTouch);
    }
    // Touchlines.
    if (ball.y < PITCH.top - BALL_R) return startThrowIn(ball.x, PITCH.top + BALL_R + 2, 1 - ball.lastTouch);
    if (ball.y > PITCH.bottom + BALL_R) return startThrowIn(ball.x, PITCH.bottom - BALL_R - 2, 1 - ball.lastTouch);
    return 0;
  }

  function updateConfetti(dt) {
    for (const piece of state.confetti) {
      piece.vy += 320 * dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.rot += piece.vr * dt;
      piece.life -= dt;
    }
    state.confetti = state.confetti.filter((p) => p.life > 0 && p.y < 600);
    if (state.excitement > 0) state.excitement = Math.max(0, state.excitement - dt * 0.3);
  }

  function step(dt, control) {
    let events = 0;
    updateConfetti(dt);
    if (state.banner) state.banner.t += dt;

    if (state.phase === 'goal') {
      state.phaseT += dt;
      if (state.phaseT >= GOAL_PAUSE) {
        // The team that conceded kicks off again.
        kickoff(state.banner ? 1 - state.banner.team : 0);
      }
      return events;
    }
    if (state.phase === 'kickoff') {
      state.phaseT += dt;
      if (state.phaseT >= KICKOFF_PAUSE) {
        state.phase = 'play';
        state.phaseT = 0;
      }
      return events;
    }
    if (state.phase === 'over') return events;

    // Play: the clock runs, then everyone moves.
    state.time += dt;
    if (state.time >= MATCH_SECONDS) {
      state.time = MATCH_SECONDS;
      state.phase = 'over';
      state.winner = state.score[0] === state.score[1] ? 'draw' : state.score[0] > state.score[1] ? 0 : 1;
      state.excitement = 0.7;
      return events | EVENT_OVER | EVENT_WHISTLE;
    }

    if (state.throwIn) {
      state.throwIn.t -= dt;
      if (state.throwIn.t <= 0) finishThrowIn();
    }

    const controlled = state.players[state.controlIndex];
    const hasControl = control !== null && !state.demo && state.phase === 'play';
    if (hasControl && control.switch) {
      // Tab: hand control to the next red outfield player by distance to the
      // ball. The keeper never takes the ring: he is clamped to his box.
      const reds = [1, 2, 3, 4].sort((a, b) => dist(state.players[a].x, state.players[a].y, state.ball.x, state.ball.y) - dist(state.players[b].x, state.players[b].y, state.ball.x, state.ball.y));
      const at = reds.indexOf(state.controlIndex);
      const next = reds[(at + 1) % reds.length];
      state.players[state.controlIndex].controlled = false;
      state.controlIndex = next;
      state.players[next].controlled = true;
    }

    // The controlled player answers the keyboard; everyone else answers the AI.
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      if (hasControl && i === state.controlIndex && state.ball.owner !== i) {
        // Moving without the ball.
      }
      if (hasControl && i === state.controlIndex) {
        const move = control.move || { x: 0, y: 0 };
        const wantSprint = control.sprint && p.stamina > 0;
        const sprinting = wantSprint && p.stamina > STAMINA_FLOOR;
        if (sprinting) p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
        else p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN * dt);
        const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
        if (move.x !== 0 || move.y !== 0) {
          const pressed = state.ball.owner === i && carrier() === p;
          const capped = pressed ? speed * 0.88 : speed;
          p.vx = move.x * capped;
          p.vy = move.y * capped;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.face = move.x !== 0 ? (move.x > 0 ? 1 : -1) : p.face;
          clampPlayer(p);
        } else {
          p.vx = 0;
          p.vy = 0;
        }
        // Passing and shooting belong to the ball carrier only.
        if (state.ball.owner === i) {
          if (control.pass) {
            const aimDir = control.passPoint
              ? { x: control.passPoint.x - p.x, y: control.passPoint.y - p.y }
              : move.x !== 0 || move.y !== 0
                ? { x: move.x, y: move.y }
                : { x: TEAMS[0].attacks, y: 0 };
            const len = Math.hypot(aimDir.x, aimDir.y) || 1;
            if (passBall(i, { x: aimDir.x / len, y: aimDir.y / len }, control.passPoint || null)) events |= EVENT_KICK;
          }
          if (control.shootHeld) p.charge = Math.min(1, p.charge + dt / SHOT_CHARGE_TIME);
          else if (control.shootReleased && p.charge > 0.08) {
            shootBall(i, p.charge);
            events |= EVENT_KICK;
          } else if (!control.shootHeld) {
            p.charge = 0;
          }
        }
      } else {
        aiMove(p, i, dt);
      }
    }

    separatePlayers();
    if (state.ball.owner >= 0) {
      const ownerIndex = state.ball.owner;
      const owner = state.players[ownerIndex];
      if (owner.role === 'GK') {
        // A keeper never dribbles out: bowl it out to the furthest-upfield
        // team-mate, at a catchable pace, never a rocket at the other goal.
        let best = -1;
        let bestProg = -Infinity;
        for (let i = 0; i < state.players.length; i += 1) {
          const mate = state.players[i];
          if (mate.team !== owner.team || mate.role === 'GK') continue;
          const prog = TEAMS[owner.team].attacks === 1 ? mate.x : -mate.x;
          if (prog > bestProg) {
            bestProg = prog;
            best = i;
          }
        }
        const target = state.players[best];
        const dx = target.x - state.ball.x;
        const dy = target.y - state.ball.y;
        const d = Math.hypot(dx, dy) || 1;
        state.ball.vx = (dx / d) * 430;
        state.ball.vy = (dy / d) * 430;
        state.ball.vz = 90;
        state.ball.owner = -1;
        state.ball.lastTouch = owner.team;
        state.ball.noPickup = ownerIndex;
        state.ball.noPickupT = 0.3;
      }
    }
    updateBall(dt);
    checkSaves();
    checkPickup();
    events |= checkTackles(dt);
    events |= checkBounds();

    // Loose ball for a while: hand control to the nearest red outfield shirt.
    if (state.ball.owner < 0 && !state.demo) {
      state.switchT += dt;
      if (state.switchT > 1.0) {
        state.switchT = 0;
        const near = nearestOutfield(0, state.ball.x, state.ball.y);
        if (near !== null && near !== state.controlIndex) {
          state.players[state.controlIndex].controlled = false;
          state.controlIndex = near;
          state.players[near].controlled = true;
        }
      }
    } else {
      state.switchT = 0;
    }
    if (shotFired) {
      shotFired = false;
      events |= EVENT_SHOT;
    }
    return events;
  }

  // ---- staging helpers for shots.js: these write a reachable match state ----
  function setScore(a, b) {
    state.score = [a, b];
  }

  function setTime(t) {
    state.time = t;
  }

  function setPhase(phase) {
    state.phase = phase;
    state.phaseT = 0;
  }

  function setWinner(w) {
    state.winner = w;
  }

  function stageGoal(team) {
    state.score[team] += 1;
    state.phase = 'goal';
    state.phaseT = 0.4;
    state.banner = { text: 'GOAL!', team, t: 0.4 };
    state.excitement = 1;
    const goal = goalTarget(team);
    spawnConfetti(goal.x, CENTRE.y);
    state.ball.x = goal.x - TEAMS[team].attacks * 14;
    state.ball.y = CENTRE.y + 12;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.owner = -1;
  }

  function teleport(team, index, x, y) {
    const p = state.players[team * 5 + index];
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    return p;
  }

  function setBall(x, y, z, vx, vy, vz) {
    state.ball.x = x;
    state.ball.y = y;
    state.ball.z = z;
    state.ball.vx = vx;
    state.ball.vy = vy;
    state.ball.vz = vz;
    state.ball.owner = -1;
  }

  function giveBall(index) {
    const owner = state.players[index];
    state.ball.owner = index;
    state.ball.lastTouch = owner.team;
    state.ball.x = owner.x + owner.face * 16;
    state.ball.y = owner.y + 4;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
  }

  reset();

  return {
    state,
    reset,
    step,
    kickoff,
    setScore,
    setTime,
    setPhase,
    setWinner,
    stageGoal,
    teleport,
    setBall,
    giveBall,
    goalTarget,
    playerAt,
    carrier,
  };
}
