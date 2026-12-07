// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and full time. On the title screen the world plays itself as a demo.
//
// ?seed=N fixes the crowd, the bounce and the AI's dice. ?shot=cover|attack|
// goal|fulltime (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_SHOT, EVENT_STEAL, EVENT_WHISTLE, SCREENS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SWITCH, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREENS.TITLE;
  let accumulator = 0;
  let last = performance.now();
  world.state.demo = true;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    world.state.demo = false;
    input.clearShoot();
    accumulator = 0;
    screen = SCREENS.PLAY;
    announce('Playing. Ember Foxes kick off. Two minutes on the clock.');
  }

  function endGame() {
    screen = SCREENS.OVER;
    const s = world.state;
    const result = s.winner === 'draw'
      ? `Full time. Draw, ${s.score[0]} all.`
      : `Full time. ${s.winner === 0 ? 'Ember Foxes' : 'Harbor Blues'} win ${s.score[0]} ${s.score[1]}.`;
    announce(result);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      sound.cheer();
      sound.whistle(false);
      const s = world.state;
      announce(`Goal! ${s.score[0]} ${s.score[1]}.`);
    }
    if (events & EVENT_WHISTLE) sound.whistle(true);
    if (events & EVENT_SHOT) sound.shoot();
    else if (events & EVENT_KICK) sound.pass();
    if (events & EVENT_STEAL) sound.tackle();
  }

  function handleActions(taken) {
    const actions = taken.actions;
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREENS.TITLE || screen === SCREENS.OVER)) {
      sound.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREENS.PLAY) {
      screen = SCREENS.PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREENS.PAUSED) {
      screen = SCREENS.PLAY;
      announce('Playing.');
    }
  }

  function readControl(taken) {
    const actions = taken.actions;
    const point = taken.point;
    return {
      move: input.moveVector(),
      sprint: input.sprinting,
      pass: Boolean(actions & ACTION_PASS),
      passPoint: point,
      shootHeld: input.shootHeld,
      shootReleased: input.takeShootReleased(),
      switch: Boolean(actions & ACTION_SWITCH),
    };
  }

  function step(control) {
    if (screen === SCREENS.TITLE) {
      world.step(STEP, null);
      return;
    }
    const events = world.step(STEP, control);
    handleEvents(events);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Input is taken once per frame: the same press must not be seen twice,
    // and a pass pressed this frame must reach the world this frame.
    const taken = input.takeActions();
    handleActions(taken);
    const control = readControl(taken);
    if (screen === SCREENS.TITLE || screen === SCREENS.PLAY) {
      while (accumulator >= STEP && (screen === SCREENS.TITLE || screen === SCREENS.PLAY)) {
        step(control);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREENS.PLAY) {
      screen = SCREENS.PAUSED;
      announce('Paused.');
    }
  });

  announce('Backyard Cup. Press Space to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
