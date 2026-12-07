// Ball and body physics: no drawing, no browser. The ball carries a height
// (z) so a charged shot visibly rises off the turf and falls back under
// gravity; its shadow is drawn from the ground position.
import { BALL, PITCH, PLAYER, STAMINA } from './config.js';

export function makeBall() {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, freeTimer: 0, lastTouch: null };
}

export function makePlayer(team, role, x, y) {
  return {
    team, role, x, y, vx: 0, vy: 0,
    homeX: x, homeY: y,
    stamina: STAMINA.max, sprinting: false,
    tackleTimer: 0, passTimer: 0, shotTimer: 0, stumble: 0,
    aimX: 0, aimY: 0, // where the AI last decided to run
    reaim: 0,
  };
}

export function clampToPitch(p, margin = 0) {
  p.x = Math.max(PITCH.x + margin, Math.min(PITCH.x + PITCH.width - margin, p.x));
  p.y = Math.max(PITCH.y + margin, Math.min(PITCH.y + PITCH.height - margin, p.y));
}

export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 260) ball.vz = -ball.vz * 0.35; // a small bounce
      else ball.vz = 0;
    }
  }
  const friction = ball.z > 0 ? BALL.airFriction : BALL.friction;
  ball.vx *= friction;
  ball.vy *= friction;
  if (Math.hypot(ball.vx, ball.vy) < 4) { ball.vx = 0; ball.vy = 0; }
  if (ball.freeTimer > 0) ball.freeTimer -= dt;
}

export function stepPlayerBody(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.vx *= PLAYER.friction;
  p.vy *= PLAYER.friction;
  if (p.stumble > 0) p.stumble -= dt;
  if (p.tackleTimer > 0) p.tackleTimer -= dt;
  if (p.passTimer > 0) p.passTimer -= dt;
  if (p.shotTimer > 0) p.shotTimer -= dt;
  clampToPitch(p, PLAYER.radius);
}

/** Accelerate a player toward a direction, respecting stamina. */
export function drivePlayer(p, dx, dy, sprint, dt) {
  const gassed = p.stamina < STAMINA.lowAt;
  const top = (sprint && !gassed ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * (gassed ? STAMINA.gassedSpeed : 1);
  p.sprinting = sprint && (dx !== 0 || dy !== 0) && !gassed;
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
  else p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
  p.vx += dx * PLAYER.accel * dt;
  p.vy += dy * PLAYER.accel * dt;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > top) {
    p.vx = (p.vx / speed) * top;
    p.vy = (p.vy / speed) * top;
  }
}

/** Where a shot from (x, y) should aim: the centre of the goal the team attacks. */
export function goalCentre(teamAttack) {
  const gx = teamAttack === 1 ? PITCH.x + PITCH.width : PITCH.x;
  return { x: gx, y: PITCH.y + PITCH.height / 2 };
}

/** True when the ball has fully crossed a goal line inside the mouth.
 *  Height does not matter: this is arcade soccer, a chip over the keeper
 *  still counts — and a ball that crosses the line must always resolve as
 *  a goal, or it would sit in the net unreachable behind the line. */
export function crossedGoalLine(ball) {
  const mid = PITCH.y + PITCH.height / 2;
  if (Math.abs(ball.y - mid) > PITCH.goalHalf) return 0;
  if (ball.x < PITCH.x - 4) return -1; // into the left goal
  if (ball.x > PITCH.x + PITCH.width + 4) return 1; // into the right goal
  return 0;
}
