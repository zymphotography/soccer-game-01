// The four staged screenshot scenes behind ?shot=cover|attack|goal|fulltime.
// Each one plays the real rules forward from a fresh world — the cover and the
// attack are simulated play, the goal and full-time scenes stage the real
// goal and full-time states — so every frame is what the game itself draws.
import { CENTRE, GOAL_BOTTOM, GOAL_TOP, PITCH, SCREENS, STEP } from './config.js';

const KICKOFF_SECONDS = 1.0;
const COVER_SECONDS = 7;

/** Drive the red team like a player would: chase the ball, pass when closed down, shoot in range. */
function makeAutopilot(world) {
  let charge = 0;
  return function autopilot() {
    const state = world.state;
    const ball = state.ball;
    const me = state.players[state.controlIndex];
    const goalX = PITCH.right;
    const goalD = Math.hypot(goalX - me.x, CENTRE.y - me.y);
    const control = { move: { x: 0, y: 0 }, sprint: false, pass: false, passPoint: null, shootHeld: false, shootReleased: false, switch: false };
    if (ball.owner === state.controlIndex) {
      if (goalD < 235) {
        if (charge < 0.6) {
          charge += STEP;
          control.shootHeld = true;
          return control;
        }
        charge = 0;
        control.shootReleased = true;
        return control;
      }
      let nearestFoe = Infinity;
      for (const foe of state.players) {
        if (foe.team === 0) continue;
        nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - me.x, foe.y - me.y));
      }
      if (nearestFoe < 42) {
        control.pass = true;
        return control;
      }
      const dx = goalX - me.x;
      const dy = CENTRE.y - me.y;
      const len = Math.hypot(dx, dy) || 1;
      control.move = { x: dx / len, y: dy / len };
      control.sprint = true;
      return control;
    }
    // No ball: run at it.
    const dx = ball.x - me.x;
    const dy = ball.y - me.y;
    const len = Math.hypot(dx, dy) || 1;
    control.move = { x: dx / len, y: dy / len };
    control.sprint = len > 120;
    return control;
  };
}

function playThroughKickoff(world, pilot) {
  for (let i = 0; i < KICKOFF_SECONDS / STEP; i += 1) {
    world.step(STEP, pilot ? pilot() : null);
  }
}

/**
 * Stage the named scene on `world` and return the screen to draw over it.
 */
export function stageShot(name, world) {
  if (name === 'attack') {
    world.reset();
    const pilot = makeAutopilot(world);
    playThroughKickoff(world, pilot);
    // A red forward on the edge of the box, shooting across the keeper.
    const shooter = world.teleport(0, 4, PITCH.right - 250, CENTRE.y - 34);
    world.teleport(0, 3, PITCH.right - 330, CENTRE.y + 60);
    world.teleport(1, 1, PITCH.right - 150, CENTRE.y - 60);
    world.teleport(1, 2, PITCH.right - 140, CENTRE.y + 70);
    world.giveBall(4);
    void shooter;
    // The shot itself: rising toward the far corner, the keeper already diving.
    const aimY = GOAL_TOP + 22;
    const dx = PITCH.right - world.state.ball.x;
    const dy = aimY - world.state.ball.y;
    const len = Math.hypot(dx, dy) || 1;
    world.setBall(world.state.ball.x, world.state.ball.y, 0, (dx / len) * 560, (dy / len) * 560, 150);
    for (let i = 0; i < 0.32 / STEP; i += 1) world.step(STEP, null);
    return { screen: SCREENS.PLAY };
  }
  if (name === 'goal') {
    world.reset();
    playThroughKickoff(world, null);
    // The scorer and a team-mate wheel away by the goal as the net ripples.
    world.teleport(0, 4, PITCH.right - 90, CENTRE.y + 40);
    world.teleport(0, 3, PITCH.right - 170, CENTRE.y - 50);
    world.stageGoal(0);
    for (let i = 0; i < 0.5 / STEP; i += 1) world.step(STEP, null);
    return { screen: SCREENS.PLAY };
  }
  if (name === 'fulltime') {
    world.reset();
    playThroughKickoff(world, null);
    world.setScore(2, 1);
    world.state.shots = [8, 6];
    world.setTime(120);
    world.setPhase('over');
    world.setWinner(0);
    return { screen: SCREENS.OVER };
  }
  // Cover: seven seconds of open play from kickoff, score 0-0, clock running.
  world.reset();
  const pilot = makeAutopilot(world);
  for (let i = 0; i < COVER_SECONDS / STEP; i += 1) {
    world.step(STEP, pilot());
  }
  return { screen: SCREENS.PLAY };
}
