// Headless logic test for Ember Kick: drives stepWorld with a bot input for
// a full 2-minute match (plus kickoff/goal phases) and prints the result.
import { createRandom } from './game/src/random.js';
import { createWorld, stepWorld, PHASE_FULLTIME } from './game/src/world.js';

const seed = Number(process.argv[2] || 7);
const world = createWorld(createRandom(seed));

// Fake input: chase the ball, pass when pressed, shoot in range.
function makeBotInput() {
  const held = new Set();
  const pressed = new Set();
  return {
    mouse: { x: 640, y: 360, moved: false, down: false, downEdge: false },
    move() {
      const me = world.controlled;
      const ball = world.ball;
      const tx = ball.owner === me ? 1160 : ball.x;
      const ty = ball.owner === me ? 360 : ball.y;
      const dx = tx - me.x, dy = ty - me.y;
      const d = Math.hypot(dx, dy) || 1;
      return d < 12 ? { x: 0, y: 0 } : { x: dx / d, y: dy / d };
    },
    sprinting() { return held.has('Shift'); },
    shooting() { return held.has('KeyC'); },
    action(name) {
      if (name === 'pass') return pressed.has('Space');
      if (name === 'tackle') return pressed.has('KeyZ');
      return false;
    },
    endFrame() { pressed.clear(); },
    inject(code, down) {
      if (down) { if (!held.has(code)) pressed.add(code); held.add(code); }
      else held.delete(code);
    },
  };
}

const input = makeBotInput();
let steps = 0;
const maxSteps = 60 * 300; // up to 5 minutes of game time
let goals = 0;
while (world.phase !== PHASE_FULLTIME && steps < maxSteps) {
  const me = world.controlled;
  const ball = world.ball;
  if (ball.owner === me) {
    const pressed = world.players.some((o) => o.team !== 'home' && Math.hypot(o.x - me.x, o.y - me.y) < 70);
    input.inject('Space', pressed && me.passTimer <= 0);
    if (me.x > 900 && !world.charging && me.shotTimer <= 0) input.inject('KeyC', true);
    if (world.charging && world.charge > 0.7) input.inject('KeyC', false);
  } else {
    input.inject('Space', false);
    input.inject('KeyC', false);
    const near = ball.owner && ball.owner.team !== 'home'
      && Math.hypot(ball.owner.x - me.x, ball.owner.y - me.y) < 40;
    input.inject('KeyZ', !!near && me.tackleTimer <= 0);
  }
  input.inject('Shift', Math.hypot(ball.x - me.x, ball.y - me.y) > 120 && me.stamina > 30);
  const events = stepWorld(world, input, 1 / 60);
  if (events.some((e) => e === 1 || e === 2)) goals++;
  input.endFrame();
  steps++;
}

console.log(JSON.stringify({
  seed, steps, seconds: (steps / 60).toFixed(1),
  phase: world.phase, clock: world.clock.toFixed(2),
  score: `${world.scoreHome}-${world.scoreAway}`,
  stats: world.stats,
  logTail: world.log.slice(-10),
}, null, 2));
