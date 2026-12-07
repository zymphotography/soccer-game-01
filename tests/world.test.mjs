// Backyard Cup logic tests (Node 22, no browser): pass, shoot, goal, throw-in,
// tackle and full time, each driven through the real world step. Run with:
//   node --test tests/world.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../game/src/random.js';
import { CENTRE, EVENT_GOAL, EVENT_OVER, MATCH_SECONDS, PITCH, STEP } from '../game/src/config.js';
import { createWorld } from '../game/src/world.js';

function freshWorld(seed = 7) {
  return createWorld(createRandom(seed));
}

function idleControl() {
  return { move: { x: 0, y: 0 }, sprint: false, pass: false, passPoint: null, shootHeld: false, shootReleased: false, switch: false };
}

function stepPastKickoff(world, control) {
  let events = 0;
  for (let i = 0; i < 1.2 / STEP; i += 1) events |= world.step(STEP, control());
  return events;
}

test('kickoff puts the red forward on the ball', () => {
  const world = freshWorld();
  const s = world.state;
  assert.equal(s.phase, 'kickoff');
  assert.equal(s.ball.owner, 4);
  assert.equal(s.players[4].team, 0);
  assert.equal(s.score[0], 0);
  assert.equal(s.score[1], 0);
});

test('the clock runs in play and the match ends at 02:00', () => {
  const world = freshWorld();
  stepPastKickoff(world, idleControl);
  assert.equal(world.state.phase, 'play');
  let events = 0;
  // Goal celebrations and kick-offs pause the clock, so wall steps run longer
  // than the two minutes of game time.
  for (let i = 0; i < 400 / STEP; i += 1) {
    events |= world.step(STEP, idleControl());
    if (world.state.phase === 'over') break;
  }
  assert.equal(world.state.phase, 'over');
  assert.equal(world.state.time, MATCH_SECONDS);
  assert.ok(events & EVENT_OVER);
  assert.notEqual(world.state.winner, null);
});

test('a full-charge shot from 200 px stays under the crossbar and can score', () => {
  // A full wind-up is the strongest shot: from a normal shooting distance it
  // must still be below CROSSBAR_Z when it reaches the line.
  let scored = false;
  for (let seed = 7; seed < 13 && !scored; seed += 1) {
    const world = freshWorld(seed);
    stepPastKickoff(world, idleControl);
    const fw = world.teleport(0, 4, PITCH.right - 200, CENTRE.y + 30);
    world.giveBall(4);
    void fw;
    const aimY = CENTRE.y - 55;
    const dx = PITCH.right - (PITCH.right - 200);
    const dy = aimY - (CENTRE.y + 30);
    const len = Math.hypot(dx, dy);
    world.setBall(PITCH.right - 200, CENTRE.y + 30, 0, (dx / len) * 660, (dy / len) * 660, 200);
    let events = 0;
    for (let i = 0; i < 2 / STEP && !(events & EVENT_GOAL); i += 1) {
      events |= world.step(STEP, idleControl());
    }
    if (events & EVENT_GOAL) scored = true;
  }
  assert.ok(scored, 'a full-charge shot at the corner should beat the keeper sometimes');
});

test('a shot crosses the goal line and scores for red', () => {
  // A clean shot should beat the keeper sometimes: try a few seeds, since the
  // keeper's dive and the shot's placement both vary.
  let scored = false;
  for (let seed = 7; seed < 13 && !scored; seed += 1) {
    const world = freshWorld(seed);
    stepPastKickoff(world, idleControl);
    // Place the red forward 200 px from the blue goal and fire hard at the
    // top corner: a well-placed shot should beat the keeper sometimes.
    const fw = world.teleport(0, 4, PITCH.right - 200, CENTRE.y + 30);
    world.giveBall(4);
    void fw;
    const aimY = CENTRE.y - 55;
    const dx = PITCH.right - (PITCH.right - 200);
    const dy = aimY - (CENTRE.y + 30);
    const len = Math.hypot(dx, dy);
    world.setBall(PITCH.right - 200, CENTRE.y + 30, 0, (dx / len) * 620, (dy / len) * 620, 0);
    let events = 0;
    for (let i = 0; i < 2 / STEP && !(events & EVENT_GOAL); i += 1) {
      events |= world.step(STEP, idleControl());
    }
    if (events & EVENT_GOAL) {
      scored = true;
      assert.equal(world.state.score[0], 1);
      assert.equal(world.state.phase, 'goal');
      assert.equal(world.state.banner.text, 'GOAL!');
    }
  }
  assert.ok(scored, 'a clean shot from 200 px should beat the keeper sometimes');
});

test('a shot wide of the mouth is a throw-in, not a goal', () => {
  const world = freshWorld();
  stepPastKickoff(world, idleControl);
  world.setBall(PITCH.right - 200, PITCH.top + 30, 0, 620, 0, 0);
  for (let i = 0; i < 2 / STEP; i += 1) world.step(STEP, idleControl());
  assert.equal(world.state.score[0], 0);
  assert.equal(world.state.score[1], 0);
  assert.notEqual(world.state.phase, 'goal');
});

test('a pass leaves the carrier and a team-mate collects it', () => {
  const world = freshWorld();
  stepPastKickoff(world, idleControl);
  const before = world.state.ball.owner;
  assert.equal(before, 4);
  // Pass toward the red forward's team-mate upfield.
  const control = { ...idleControl(), pass: true, move: { x: 1, y: 0 } };
  world.step(STEP, control);
  assert.equal(world.state.ball.owner, -1, 'the ball should be travelling after a pass');
  let caught = -1;
  for (let i = 0; i < 3 / STEP; i += 1) {
    world.step(STEP, idleControl());
    if (world.state.ball.owner >= 0) {
      caught = world.state.ball.owner;
      break;
    }
  }
  assert.notEqual(caught, -1, 'someone should collect the pass');
  assert.equal(world.state.players[caught].team, 0, 'a team-mate should collect it');
});

test('a tackle steals the ball when a defender stays on the carrier', () => {
  const world = freshWorld();
  stepPastKickoff(world, idleControl);
  // Park a blue defender on top of the red carrier and wait.
  const carrier = world.state.players[world.state.ball.owner];
  const foe = world.teleport(1, 3, carrier.x + 5, carrier.y);
  void foe;
  let stolen = false;
  for (let i = 0; i < 2 / STEP; i += 1) {
    world.step(STEP, idleControl());
    if (world.state.ball.owner >= 0 && world.state.players[world.state.ball.owner].team === 1) {
      stolen = true;
      break;
    }
  }
  assert.ok(stolen, 'a defender glued to the carrier should win the ball');
});

test('a ball over the touchline comes back as a throw-in to the other side', () => {
  const world = freshWorld();
  stepPastKickoff(world, idleControl);
  world.state.ball.lastTouch = 0;
  world.setBall(CENTRE.x, PITCH.top + 10, 0, 0, -500, 0);
  let sawThrowIn = false;
  for (let i = 0; i < 2 / STEP; i += 1) {
    world.step(STEP, idleControl());
    if (world.state.throwIn) sawThrowIn = true;
    if (world.state.ball.owner >= 0 && sawThrowIn) break;
  }
  assert.ok(sawThrowIn, 'crossing the touchline should start a throw-in');
  assert.equal(world.state.ball.owner >= 0 ? world.state.players[world.state.ball.owner].team : -1, 1, 'the throw-in should go to blue');
});

test('a full AI-vs-AI match finishes with a result', () => {
  const world = freshWorld(11);
  world.state.demo = true;
  let events = 0;
  for (let i = 0; i < 400 / STEP; i += 1) {
    events |= world.step(STEP, null);
    if (world.state.phase === 'over') break;
  }
  assert.equal(world.state.phase, 'over');
  assert.ok(events & EVENT_OVER);
  // The demo must have produced shots: both sides attack.
  assert.ok(world.state.shots[0] + world.state.shots[1] > 0, 'a full match should include shots');
});

test('the staged scenes render without throwing', async () => {
  const { stageShot } = await import('../game/src/shots.js');
  for (const name of ['cover', 'attack', 'goal', 'fulltime']) {
    const world = freshWorld(7);
    const scene = stageShot(name, world);
    assert.ok(scene.screen === 'play' || scene.screen === 'over', `${name} stages a drawable screen`);
    if (name === 'goal') assert.equal(world.state.score[0], 1);
    if (name === 'fulltime') assert.equal(world.state.phase, 'over');
  }
});
