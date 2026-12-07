// The match itself: players, ball, score, clock, stamina, goals and the
// whistle. No drawing and no browser in here — step() advances one fixed
// step and reports what happened as event flags, so the caller can react
// (sounds, banners, screens) without the world knowing about them.
import {
  AI, AWAY, BALL, HOME, MATCH_SECONDS, PASS, PITCH, PLAYER, SHOT, SHAPE, STAMINA,
} from './config.js';
import { decidePlayer } from './ai.js';
import {
  crossedGoalLine, drivePlayer, goalCentre, makeBall, makePlayer, stepBall, stepPlayerBody,
} from './physics.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_TACKLE = 16;
export const EVENT_FULLTIME = 32;
export const EVENT_SHOT = 64;
export const EVENT_SAVE = 128;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

export function createWorld(random) {
  const world = {
    random,
    players: [],
    ball: makeBall(),
    scoreHome: 0,
    scoreAway: 0,
    clock: MATCH_SECONDS,
    phase: PHASE_KICKOFF,
    phaseTimer: 1.2,
    controlled: null,
    charge: 0,
    charging: false,
    goalScorer: null,
    goalTeam: null,
    crowd: 0.25,          // excitement 0..1, the stands feed off it
    stats: { passes: 0, shots: 0, tackles: 0, saves: 0 },
    events: [],
    log: [],
  };
  resetPositions(world, 'home');
  world.controlled = world.players[3];
  return world;
}

function resetPositions(world, kickoffTeam) {
  const ball = world.ball;
  ball.x = PITCH.x + PITCH.width / 2;
  ball.y = PITCH.y + PITCH.height / 2;
  ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
  ball.owner = null;
  ball.freeTimer = 0;
  ball.lastTouch = null;
  world.players = [];
  for (const [team, attack] of [['home', 1], ['away', -1]]) {
    for (let role = 0; role < 5; role++) {
      const shape = SHAPE[role];
      const fx = attack === 1 ? shape[0] : 1 - shape[0];
      let x = PITCH.x + fx * PITCH.width;
      let y = PITCH.y + shape[1] * PITCH.height;
      if (kickoffTeam === team && role === 3) {
        x = ball.x - attack * 26;
        y = ball.y + 14;
      }
      if (kickoffTeam === team && role === 4) {
        x = ball.x - attack * 26;
        y = ball.y - 14;
      }
      const p = makePlayer(team, role, x, y);
      p.stamina = STAMINA.max;
      world.players.push(p);
    }
  }
  world.controlled = world.players.find((p) => p.team === 'home' && p.role === 3) || world.players[0];
}

function kickoff(world, team) {
  resetPositions(world, team);
  world.phase = PHASE_KICKOFF;
  world.phaseTimer = 1.0;
  world.charge = 0;
  world.charging = false;
}

function bestPassTarget(carrier, world, aimX, aimY) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== carrier.team || mate === carrier) continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    // Prefer mates roughly in the aim direction, ahead of the play, and open.
    const aimLen = Math.hypot(aimX - carrier.x, aimY - carrier.y) || 1;
    const align = (dx * (aimX - carrier.x) + dy * (aimY - carrier.y)) / (d * aimLen);
    const forward = carrier.team === 'home' ? dx : -dx;
    let open = 0;
    for (const foe of world.players) {
      if (foe.team !== carrier.team) open += dist(foe.x, foe.y, mate.x, mate.y) < 55 ? -1 : 0;
    }
    const score = align * 2 + (forward / 500) + open * 0.4 - d / 900;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

function doPass(world, carrier, aimX, aimY, through) {
  const target = bestPassTarget(carrier, world, aimX, aimY);
  if (!target) return false;
  const lead = through ? PASS.throughLead : 0;
  const tx = target.x + target.vx * 0.25 + (through ? (target.x - carrier.x) * 0.08 : 0);
  const ty = target.y + target.vy * 0.25 + (through ? (target.y - carrier.y) * 0.08 : 0);
  const dx = tx - carrier.x;
  const dy = ty - carrier.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = Math.min(BALL.maxSpeed, PASS.speed + d * 0.35);
  world.ball.owner = null;
  world.ball.vx = (dx / d) * speed;
  world.ball.vy = (dy / d) * speed;
  world.ball.vz = 0;
  world.ball.freeTimer = 0.22;
  world.ball.lastTouch = carrier;
  carrier.passTimer = PASS.cooldown;
  world.stats.passes++;
  world.events.push(EVENT_PASS);
  world.log.push(`pass ${carrier.team}->${target.team}`);
  return true;
}

function doShoot(world, shooter, power, aimX, aimY) {
  const attack = shooter.team === 'home' ? 1 : -1;
  const goal = goalCentre(attack);
  // Aim at the mouse when it points near a goal, else at the far post.
  let tx = goal.x;
  let ty = goal.y + (aimY > goal.y ? 34 : -34);
  if (aimX !== null && Math.abs(aimX - goal.x) < 260 && Math.abs(aimY - goal.y) < 200) {
    tx = goal.x;
    ty = Math.max(goal.y - PITCH.goalHalf + 8, Math.min(goal.y + PITCH.goalHalf - 8, aimY));
  }
  const dx = tx - shooter.x;
  const dy = ty - shooter.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = SHOT.minSpeed + (SHOT.maxSpeed - SHOT.minSpeed) * power;
  world.ball.owner = null;
  world.ball.vx = (dx / d) * speed;
  world.ball.vy = (dy / d) * speed;
  world.ball.vz = SHOT.rise * power;
  world.ball.freeTimer = 0.12; // claimable almost at once: a keeper can save it
  world.ball.lastTouch = shooter;
  shooter.shotTimer = SHOT.cooldown;
  world.stats.shots++;
  world.events.push(EVENT_SHOT | EVENT_KICK);
  world.crowd = Math.min(1, world.crowd + 0.25);
  world.log.push(`shot ${shooter.team} power=${power.toFixed(2)}`);
}

function doTackle(world, tackler) {
  if (tackler.tackleTimer > 0) return;
  tackler.tackleTimer = PLAYER.tackleCooldown;
  const ball = world.ball;
  const carrier = ball.owner;
  if (!carrier || carrier.team === tackler.team) return;
  if (dist(tackler.x, tackler.y, carrier.x, carrier.y) > PLAYER.tackleRadius + 12) return;
  if (world.random.next() < PLAYER.stealChance) {
    ball.owner = null;
    ball.vx = (ball.x - tackler.x) * 4 + (world.random.next() - 0.5) * 160;
    ball.vy = (ball.y - tackler.y) * 4 + (world.random.next() - 0.5) * 160;
    ball.freeTimer = 0.15;
    carrier.stumble = 0.35;
    world.stats.tackles++;
    world.events.push(EVENT_TACKLE);
    world.log.push(`tackle ${tackler.team} wins it`);
  }
}

function onGoal(world, side) {
  // side: +1 means the ball entered the right-hand goal (away's goal is left).
  const scoringTeam = side === 1 ? 'home' : 'away';
  const wasShot = world.ball.owner === null && Math.hypot(world.ball.vx, world.ball.vy) > 420;
  const wasDribble = world.ball.owner !== null;
  if (scoringTeam === 'home') world.scoreHome++;
  else world.scoreAway++;
  world.goalTeam = scoringTeam;
  world.goalScorer = world.ball.lastTouch;
  world.phase = PHASE_GOAL;
  world.phaseTimer = 2.6;
  world.crowd = 1;
  world.events.push(scoringTeam === 'home' ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY);
  world.log.push(`GOAL ${scoringTeam} ${world.scoreHome}-${world.scoreAway} (${wasShot ? 'shot' : wasDribble ? 'dribble' : 'loose'})`);
  world.ball.owner = null;
  world.ball.vx = 0; world.ball.vy = 0; world.ball.vz = 0;
}

export function stepWorld(world, input, dt) {
  world.events = [];
  const ball = world.ball;

  if (world.phase === PHASE_FULLTIME) {
    world.crowd = Math.max(0.2, world.crowd - 0.1 * dt);
    return world.events;
  }

  if (world.phase === PHASE_KICKOFF) {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) world.phase = PHASE_PLAY;
    return world.events;
  }

  if (world.phase === PHASE_GOAL) {
    world.phaseTimer -= dt;
    world.crowd = Math.max(0.6, world.crowd - 0.12 * dt);
    stepBall(ball, dt);
    if (world.phaseTimer <= 0) kickoff(world, world.goalTeam === 'home' ? 'away' : 'home');
    return world.events;
  }

  // ---- play ----
  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    world.phase = PHASE_FULLTIME;
    world.events.push(EVENT_FULLTIME);
    world.log.push(`FULL TIME ${world.scoreHome}-${world.scoreAway}`);
    return world.events;
  }
  world.crowd = Math.max(0.15, world.crowd - 0.08 * dt);

  // The human's player: auto-switch to the home outfielder nearest the ball
  // whenever the ball changes hands or the controlled player is far away.
  const controlled = world.controlled;
  if (ball.owner && ball.owner.team === 'away') {
    const nearest = nearestHomeOutfielder(world);
    if (nearest && nearest !== controlled && dist(nearest.x, nearest.y, ball.x, ball.y) < dist(controlled.x, controlled.y, ball.x, ball.y) - 40) {
      world.controlled = nearest;
    }
  }
  if (input && input.action('switch')) {
    world.controlled = nearestHomeOutfielder(world) || controlled;
  }

  // Human input on the controlled player.
  const me = world.controlled;
  if (me && input) {
    const move = input.move();
    const sprint = input.sprinting();
    drivePlayer(me, move.x, move.y, sprint, dt);
    if (ball.owner === me) {
      const aimX = input.mouse.moved ? input.mouse.x : me.x + move.x * 200;
      const aimY = input.mouse.moved ? input.mouse.y : me.y + move.y * 200;
      if (input.action('pass')) doPass(world, me, aimX, aimY, sprint);
      if (input.shooting()) {
        world.charging = true;
        world.charge = Math.min(1, world.charge + dt / SHOT.chargeTime);
      } else if (world.charging) {
        world.charging = false;
        if (world.charge > 0.12) doShoot(world, me, world.charge, aimX, aimY);
        world.charge = 0;
      }
      if (input.action('tackle')) doTackle(world, me);
    } else {
      world.charging = false;
      world.charge = 0;
      if (input.action('tackle')) doTackle(world, me);
    }
  }

  // AI for everyone else (and the controlled player's teammates).
  for (const p of world.players) {
    if (p === world.controlled) continue;
    if (p.stumble > 0) { stepPlayerBody(p, dt); continue; }
    p.reaim -= dt;
    // A keeper facing a fast loose ball re-aims at once — a shot crosses
    // the box in a third of a second, and a stale target concedes it.
    if (p.role === 0 && ball.owner === null && Math.abs(ball.vx) > 400) {
      p.reaim = Math.min(p.reaim, 0.05);
    }
    if (p.reaim <= 0) {
      p.reaim = AI.jitter;
      const decision = decidePlayer(p, world, world.random);
      p.aimX = decision.x;
      p.aimY = decision.y;
      p.intent = decision.intent;
      p.wantSprint = decision.sprint;
      if (decision.intent === 'pass' && ball.owner === p) {
        const goal = goalCentre(p.team === 'home' ? 1 : -1);
        doPass(world, p, goal.x + (p.team === 'home' ? 160 : -160), goal.y, world.random.next() < 0.4);
      }
      if (decision.intent === 'shoot' && ball.owner === p) {
        doShoot(world, p, 0.55 + world.random.next() * 0.45, null, null);
      }
    }
    const dx = p.aimX - p.x;
    const dy = p.aimY - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 6) drivePlayer(p, dx / d, dy / d, !!p.wantSprint && d > 40, dt);
    else drivePlayer(p, 0, 0, false, dt);
    // AI pressing can win the ball on contact.
    if (ball.owner && ball.owner.team !== p.team && p.role !== 0) {
      if (dist(p.x, p.y, ball.owner.x, ball.owner.y) < PLAYER.tackleRadius + 12 && p.tackleTimer <= 0) {
        doTackle(world, p);
      }
    }
    // A rushing keeper challenges a carrier in the box the same way.
    if (ball.owner && ball.owner.team !== p.team && p.role === 0 && p.intent === 'rush') {
      if (dist(p.x, p.y, ball.owner.x, ball.owner.y) < PLAYER.tackleRadius + 14 && p.tackleTimer <= 0) {
        doTackle(world, p);
      }
    }
    stepPlayerBody(p, dt);
  }
  stepPlayerBody(me, dt);

  // Dribble: the ball rides just ahead of whoever carries it.
  if (ball.owner) {
    const o = ball.owner;
    const speed = Math.hypot(o.vx, o.vy);
    const dirX = speed > 20 ? o.vx / speed : (o.team === 'home' ? 1 : -1);
    const dirY = speed > 20 ? o.vy / speed : 0;
    ball.x = o.x + dirX * BALL.dribbleOffset;
    ball.y = o.y + dirY * BALL.dribbleOffset;
    ball.z = 0; ball.vx = 0; ball.vy = 0;
  }

  // The ball, when free: pickups, bounces off the posts, goals.
  if (ball.owner === null) {
    stepBall(ball, dt);
    // Keep it on the pitch unless it is heading into a goal mouth.
    const mid = PITCH.y + PITCH.height / 2;
    const inMouth = Math.abs(ball.y - mid) < PITCH.goalHalf + 4;
    if (ball.x < PITCH.x + BALL.radius && !inMouth) { ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.55; world.events.push(EVENT_KICK); }
    if (ball.x > PITCH.x + PITCH.width - BALL.radius && !inMouth) { ball.x = PITCH.x + PITCH.width - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.55; world.events.push(EVENT_KICK); }
    if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.55; }
    if (ball.y > PITCH.y + PITCH.height - BALL.radius) { ball.y = PITCH.y + PITCH.height - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.55; }
    // Post clang: the mouth's edges bounce the ball back.
    if (inMouth && ball.z < 26) {
      const postTop = mid - PITCH.goalHalf;
      const postBottom = mid + PITCH.goalHalf;
      if (Math.abs(ball.y - postTop) < BALL.radius + 2 && ball.x < PITCH.x + 14) { ball.vy = Math.abs(ball.vy) + 60; ball.vx = Math.abs(ball.vx) * 0.6; }
      if (Math.abs(ball.y - postBottom) < BALL.radius + 2 && ball.x < PITCH.x + 14) { ball.vy = -Math.abs(ball.vy) - 60; ball.vx = Math.abs(ball.vx) * 0.6; }
    }
    const goalSide = crossedGoalLine(ball);
    if (goalSide !== 0) {
      onGoal(world, goalSide);
      return world.events;
    }
    // Pickups: the nearest player inside the radius takes a free ball.
    // A keeper reaches further and higher — a rising shot is saved, not
    // watched into the net — and a fast ball claimed by a keeper is a save.
    if (ball.freeTimer <= 0) {
      let best = null;
      let bestD = Infinity;
      for (const p of world.players) {
        if (p.stumble > 0) continue;
        const d = dist(p.x, p.y, ball.x, ball.y);
        const reach = p.role === 0 ? 46 : BALL.pickupRadius;
        const zOk = p.role === 0 ? ball.z < 70 : ball.z === 0;
        if (d < reach && zOk && d < bestD) { bestD = d; best = p; }
      }
      if (best) {
        const wasShot = Math.hypot(ball.vx, ball.vy) > 420;
        ball.owner = best;
        ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
        if (best.role === 0 && wasShot) {
          world.stats.saves++;
          world.events.push(EVENT_SAVE);
          world.log.push(`save ${best.team}`);
        }
        if (best.team === 'home' && best !== world.controlled && best.role !== 0) {
          world.controlled = best;
        }
      }
    }
  }

  // A goal can also come from a dribbled ball crossing the line.
  if (ball.owner) {
    const goalSide = crossedGoalLine(ball);
    if (goalSide !== 0) onGoal(world, goalSide);
  }

  return world.events;
}

function nearestHomeOutfielder(world) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 'home' || p.role === 0) continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export { HOME, AWAY };
