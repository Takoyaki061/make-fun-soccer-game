// The other nine players: teammates who hold shape and make runs, opponents
// who press the carrier and mark, and keepers who guard their line. Every
// decision is a target point plus an intent flag; world.js acts on it.
import { AI, PITCH, SHAPE } from './config.js';
import { goalCentre } from './physics.js';

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

function formationSpot(p, teamAttack) {
  const shape = SHAPE[p.role];
  const fx = teamAttack === 1 ? shape[0] : 1 - shape[0];
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + shape[1] * PITCH.height,
  };
}

/** Where a player should run when their team has the ball. */
function attackingSpot(p, ball, teamAttack) {
  const spot = formationSpot(p, teamAttack);
  // Push the shape up the pitch toward the goal being attacked.
  const push = teamAttack === 1
    ? (ball.x - PITCH.x) / PITCH.width
    : (PITCH.x + PITCH.width - ball.x) / PITCH.width;
  const shift = push * PITCH.width * 0.22;
  return { x: spot.x + teamAttack * shift, y: spot.y };
}

/** A keeper's post: on the line, shading toward the ball. */
function keeperSpot(p, ball, teamAttack) {
  const ownX = teamAttack === 1 ? PITCH.x : PITCH.x + PITCH.width;
  const lineX = ownX + (teamAttack === 1 ? AI.gkLine : -AI.gkLine);
  const mid = PITCH.y + PITCH.height / 2;
  const shade = Math.max(-1, Math.min(1, (ball.y - mid) / (PITCH.height / 2)));
  return { x: lineX, y: mid + shade * PITCH.goalHalf * 0.85 };
}

export function decidePlayer(p, world, random) {
  const ball = world.ball;
  const myTeamHasIt = ball.owner && ball.owner.team === p.team;
  const iHaveIt = ball.owner === p;
  const teamAttack = p.team === 'home' ? 1 : -1;

  // Keepers never leave their box unless the ball is dead in front of them —
  // except to claim a ball they already hold, or to rush a carrier who has
  // walked into their box. A keeper who holds the ball distributes it.
  if (p.role === 0) {
    if (ball.owner === p) {
      return { x: p.x, y: p.y, sprint: false, intent: 'pass' };
    }
    const carrier = ball.owner;
    if (carrier && carrier.team !== p.team) {
      const ownGoalX = teamAttack === 1 ? PITCH.x : PITCH.x + PITCH.width;
      const mid = PITCH.y + PITCH.height / 2;
      const dCarrierGoal = dist(carrier.x, carrier.y, ownGoalX, mid);
      if (dCarrierGoal < 175) {
        return { x: carrier.x, y: carrier.y, sprint: true, intent: 'rush' };
      }
    }
    if (ball.owner === null && dist(p.x, p.y, ball.x, ball.y) < 90 && ball.z === 0) {
      return { x: ball.x, y: ball.y, sprint: false, intent: 'chase' };
    }
    const spot = keeperSpot(p, ball, teamAttack);
    // A loose ball flying at the keeper's goal: only chase it when its line
    // actually ends inside the mouth (a pass across the face of goal is not
    // a shot, and diving at it leaves the goal open).
    if (ball.owner === null && Math.abs(ball.vx) > 400 && ball.z < 40) {
      const ownGoalX = teamAttack === 1 ? PITCH.x : PITCH.x + PITCH.width;
      const mid = PITCH.y + PITCH.height / 2;
      const closing = teamAttack === 1 ? ball.vx < 0 : ball.vx > 0;
      const distToLine = Math.abs(ball.x - ownGoalX);
      if (closing && distToLine < 460 && distToLine > 4) {
        const timeToLine = distToLine / Math.abs(ball.vx);
        const yAtLine = ball.y + ball.vy * timeToLine;
        if (Math.abs(yAtLine - mid) < PITCH.goalHalf - 4) {
          return { x: lineX(p, teamAttack), y: yAtLine, sprint: true, intent: 'dive' };
        }
      }
    }
    return { x: spot.x, y: spot.y, sprint: false, intent: 'hold' };
  }

  if (iHaveIt) {
    // Carry toward goal, but look for a pass or a shot.
    const goal = goalCentre(teamAttack);
    const dGoal = dist(p.x, p.y, goal.x, goal.y);
    const crowded = world.players.some(
      (o) => o.team !== p.team && dist(o.x, o.y, p.x, p.y) < 70,
    );
    if (dGoal < AI.shootRange && p.shotTimer <= 0 && random.next() < AI.shootChance * 3) {
      return { x: p.x, y: p.y, sprint: false, intent: 'shoot' };
    }
    if ((crowded || random.next() < AI.passChance) && p.passTimer <= 0) {
      return { x: p.x, y: p.y, sprint: false, intent: 'pass' };
    }
    const dirX = goal.x - p.x;
    const dirY = goal.y - p.y;
    const len = Math.hypot(dirX, dirY) || 1;
    return {
      x: p.x + (dirX / len) * 60,
      y: p.y + (dirY / len) * 60,
      sprint: dGoal > 200 && p.stamina > 40,
      intent: 'carry',
    };
  }

  if (myTeamHasIt) {
    // Off the ball: hold shape, drift toward goal, one forward makes a run.
    const spot = attackingSpot(p, ball, teamAttack);
    const carrier = ball.owner;
    const isRunner = p.role >= 3 && carrier && dist(p.x, p.y, carrier.x, carrier.y) > 120;
    if (isRunner) {
      const goal = goalCentre(teamAttack);
      return {
        x: p.x + (goal.x - p.x) * 0.15,
        y: spot.y + (goal.y - spot.y) * 0.2,
        sprint: false,
        intent: 'run',
      };
    }
    return { x: spot.x, y: spot.y, sprint: false, intent: 'support' };
  }

  // Defending: the nearest outfield player presses, the rest mark and cover.
  const carrier = ball.owner;
  const dBall = carrier ? dist(p.x, p.y, carrier.x, carrier.y) : Infinity;
  const presser = nearestOutfield(world, ball, p.team);
  if (presser === p && dBall < AI.pressRadius * 2.2) {
    return {
      x: carrier.x, y: carrier.y,
      sprint: dBall > 60 && p.stamina > 30,
      intent: 'press',
    };
  }
  if (ball.owner === null) {
    // Loose ball: everyone close chases it.
    if (dBall < 260 && ball.z === 0) {
      return { x: ball.x, y: ball.y, sprint: dBall > 80, intent: 'chase' };
    }
    const spot = formationSpot(p, teamAttack);
    return { x: spot.x, y: spot.y, sprint: false, intent: 'hold' };
  }
  // Mark the nearest opponent, staying goal-side of them.
  const foe = nearestOpponent(p, world);
  if (foe) {
    const goal = goalCentre(-teamAttack);
    const mx = foe.x + ((goal.x - foe.x) / (dist(foe.x, foe.y, goal.x, goal.y) || 1)) * AI.markDistance * 0.4;
    const my = foe.y + ((goal.y - foe.y) / (dist(foe.x, foe.y, goal.x, goal.y) || 1)) * AI.markDistance * 0.4;
    return { x: mx, y: my, sprint: false, intent: 'mark' };
  }
  const spot = formationSpot(p, teamAttack);
  return { x: spot.x, y: spot.y, sprint: false, intent: 'hold' };
}

function lineX(p, teamAttack) {
  return teamAttack === 1 ? PITCH.x + AI.gkLine : PITCH.x + PITCH.width - AI.gkLine;
}

function nearestOutfield(world, ball, team) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== team || p.role === 0) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function nearestOpponent(p, world) {
  let best = null;
  let bestD = Infinity;
  for (const o of world.players) {
    if (o.team === p.team) continue;
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d < bestD) { bestD = d; best = o; }
  }
  return best;
}
