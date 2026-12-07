// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and full time.
//
// ?seed=N fixes the match. ?shot=kickoff|goal|fulltime stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.
// ?autoplay=1 lets a bot play the human's side and writes the result of the
// match into #testlog when the whistle blows, for headless play-testing.
import { MATCH_SECONDS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, stepWorld, EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_KICK, EVENT_SAVE, EVENT_SHOT, EVENT_TACKLE, PHASE_FULLTIME } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const autoplay = params.get('autoplay') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const testlog = document.getElementById('testlog');
const random = createRandom(seed);
const audio = createAudio();
const input = createInput(canvas);
const renderer = createRenderer(canvas);

let world = createWorld(random);
let screen = SCREEN_TITLE;
let now = 0;
let last = performance.now();
let muted = false;
let autoplayFrames = 0;
let autoplayPassed = false;

function announce(text) {
  if (status) status.textContent = text;
}

function reactToEvents(events) {
  for (const event of events) {
    if (event === EVENT_GOAL_HOME || event === EVENT_GOAL_AWAY) {
      const home = event === EVENT_GOAL_HOME;
      const team = home ? 'Ember Foxes' : 'Harbor Gulls';
      renderer.showBanner('GOAL!', `${team} — ${world.scoreHome} : ${world.scoreAway}`, home ? '#f97316' : '#0e7490', now);
      renderer.spawnConfetti(640, 300, ['#f97316', '#fde047', '#f8fafc', '#38bdf8'], 120);
      audio.cheer(1.4);
      audio.horn();
      announce(`Goal! ${team}. ${world.scoreHome} against ${world.scoreAway}.`);
    } else if (event === EVENT_SHOT) {
      audio.kick(world.charge);
    } else if (event === EVENT_KICK) {
      audio.kick(0.25);
    } else if (event === EVENT_TACKLE) {
      audio.kick(0.4);
    } else if (event === EVENT_SAVE) {
      audio.cheer(0.6);
      announce('What a save by the keeper!');
    } else if (event === EVENT_FULLTIME) {
      audio.whistle(3);
      audio.cheer(1);
      screen = SCREEN_OVER;
      announce(`Full time. Ember Foxes ${world.scoreHome}, Harbor Gulls ${world.scoreAway}.`);
    }
  }
}

function restart() {
  world = createWorld(createRandom(seed + Math.floor(Math.random() * 1000)));
  screen = SCREEN_PLAY;
  renderer.clearBanner();
  audio.whistle(1);
  announce('Kick off! Ember Foxes against Harbor Gulls.');
}

function frame(time) {
  const dt = Math.min(MAX_FRAME, (time - last) / 1000);
  last = time;
  now += dt;

  if (shot) {
    // Staged scene: paint twice, then signal readiness and stop.
    renderer.draw(world, SCREEN_PLAY, now, dt);
    renderer.draw(world, SCREEN_PLAY, now, dt);
    window.__shotReady = true;
    return;
  }

  if (input.action(ACTION_MUTE)) {
    muted = audio.toggleMute();
    announce(muted ? 'Sound muted.' : 'Sound on.');
  }

  if (screen === SCREEN_TITLE) {
    if (input.action(ACTION_CONFIRM) || autoplay) {
      audio.unlock();
      restart();
    }
  } else if (screen === SCREEN_PAUSED) {
    if (input.action(ACTION_PAUSE) || input.action(ACTION_CONFIRM)) screen = SCREEN_PLAY;
  } else if (screen === SCREEN_OVER) {
    if (input.action(ACTION_CONFIRM)) restart();
  } else if (screen === SCREEN_PLAY) {
    if (input.action(ACTION_PAUSE)) {
      screen = SCREEN_PAUSED;
    } else {
      if (autoplay) driveAutoplay();
      let acc = dt;
      while (acc > 0) {
        const step = Math.min(STEP, acc);
        const events = stepWorld(world, input, step);
        reactToEvents(events);
        acc -= step;
      }
      if (world.phase === PHASE_FULLTIME && screen === SCREEN_PLAY) screen = SCREEN_OVER;
    }
  }

  renderer.draw(world, screen, now, dt);
  input.endFrame();

  if (autoplay && world.phase === PHASE_FULLTIME && !autoplayPassed) {
    autoplayPassed = true;
    const result = {
      seed,
      scoreHome: world.scoreHome,
      scoreAway: world.scoreAway,
      passes: world.stats.passes,
      shots: world.stats.shots,
      tackles: world.stats.tackles,
      frames: autoplayFrames,
      logTail: world.log.slice(-8),
    };
    if (testlog) testlog.textContent = JSON.stringify(result);
    window.__testResult = result;
    document.title = `FULLTIME ${world.scoreHome}-${world.scoreAway}`;
  }
  autoplayFrames++;
  requestAnimationFrame(frame);
}

// The autoplay bot: chase the ball, pass when pressed, shoot in range.
// It drives the same input the human uses, so a headless run proves the
// match can be played end to end.
function driveAutoplay() {
  const me = world.controlled;
  const ball = world.ball;
  if (!me) return;
  input.inject('ShiftLeft', false);
  const target = ball.owner === me
    ? { x: 1160, y: 360 }
    : { x: ball.x, y: ball.y };
  const dx = target.x - me.x;
  const dy = target.y - me.y;
  const d = Math.hypot(dx, dy) || 1;
  input.inject('KeyD', dx > 12);
  input.inject('KeyA', dx < -12);
  input.inject('KeyS', dy > 12);
  input.inject('KeyW', dy < -12);
  if (ball.owner === me) {
    const pressed = world.players.some((o) => o.team !== 'home' && Math.hypot(o.x - me.x, o.y - me.y) < 70);
    if (pressed && me.passTimer <= 0) input.inject('Space', true);
    else input.inject('Space', false);
    const nearGoal = me.x > 900;
    if (nearGoal && !world.charging && me.shotTimer <= 0) input.inject('KeyC', true);
    if (world.charging && world.charge > 0.7) input.inject('KeyC', false);
    input.inject('KeyZ', false);
  } else {
    input.inject('KeyC', false);
    input.inject('Space', false);
    // Tackle when tight on the carrier.
    const near = ball.owner && ball.owner.team !== 'home'
      && Math.hypot(ball.owner.x - me.x, ball.owner.y - me.y) < 40;
    input.inject('KeyZ', !!near && me.tackleTimer <= 0);
  }
  if (d < 26) input.inject('ShiftLeft', me.stamina > 30);
}

if (shot) {
  const staged = stageShot(shot, random);
  if (staged) {
    world = staged;
    if (shot === 'goal') {
      renderer.showBanner('GOAL!', 'Ember Foxes — 1 : 0', '#f97316', 0);
      renderer.spawnConfetti(640, 300, ['#f97316', '#fde047', '#f8fafc', '#38bdf8'], 120);
    }
    // Paint twice, then signal readiness.
    renderer.draw(world, SCREEN_PLAY, 0, 0);
    renderer.draw(world, SCREEN_PLAY, 0.5, 0.016);
    window.__shotReady = true;
  }
} else {
  requestAnimationFrame(frame);
}

// Read-only probe for headless play-testing: score, clock and screen.
window.__ember = {
  get state() {
    return {
      screen, phase: world.phase,
      scoreHome: world.scoreHome, scoreAway: world.scoreAway,
      clock: world.clock, passes: world.stats.passes,
      shots: world.stats.shots, tackles: world.stats.tackles,
    };
  },
};
