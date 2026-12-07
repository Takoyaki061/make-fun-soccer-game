// Staged scenes for screenshots: `?shot=kickoff|goal|fulltime` (with
// `&seed=N`) paints one frozen moment of a real match instead of running the
// loop, paints it twice and sets window.__shotReady so a screenshot tool
// knows the frame is settled. The scenes are built by playing the world
// forward, never by drawing anything the game itself cannot show.
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, createWorld, stepWorld } from './world.js';
import { PITCH } from './config.js';

function placeForGoal(world) {
  // A goal moment: the ball is a foot inside the right-hand goal, the scorer
  // is wheeling away, the crowd is at full excitement.
  world.phase = PHASE_GOAL;
  world.phaseTimer = 2.2;
  world.scoreHome = 1;
  world.scoreAway = 0;
  world.goalTeam = 'home';
  world.crowd = 1;
  const ball = world.ball;
  ball.owner = null;
  ball.x = PITCH.x + PITCH.width + 18;
  ball.y = PITCH.y + PITCH.height / 2 + 12;
  ball.z = 6;
  ball.vx = 120; ball.vy = 20; ball.vz = 0;
  const scorer = world.players.find((p) => p.team === 'home' && p.role === 3);
  if (scorer) {
    scorer.x = PITCH.x + PITCH.width - 150;
    scorer.y = PITCH.y + PITCH.height / 2 - 40;
    scorer.vx = -40; scorer.vy = -30;
  }
  const keeper = world.players.find((p) => p.team === 'away' && p.role === 0);
  if (keeper) {
    keeper.x = PITCH.x + PITCH.width - 20;
    keeper.y = PITCH.y + PITCH.height / 2 + 90;
  }
}

function placeForKickoff(world) {
  world.phase = PHASE_PLAY;
  world.clock = 118;
  // Mid-play: the home forward carries the ball up the left wing, a Gull
  // presses, a Fox makes a run — the game a second into a move.
  const carrier = world.players.find((p) => p.team === 'home' && p.role === 3);
  const presser = world.players.find((p) => p.team === 'away' && p.role === 2);
  const runner = world.players.find((p) => p.team === 'home' && p.role === 4);
  if (carrier && presser && runner) {
    carrier.x = PITCH.x + 430; carrier.y = PITCH.y + 150;
    carrier.vx = 120; carrier.vy = 30;
    presser.x = carrier.x + 46; presser.y = carrier.y + 30;
    presser.vx = -60; presser.vy = -20;
    runner.x = PITCH.x + 700; runner.y = PITCH.y + 380;
    runner.vx = 90; runner.vy = 10;
    world.ball.owner = carrier;
    world.controlled = carrier;
    carrier.stamina = 62;
    world.charge = 0.55;
    world.charging = true;
  }
  world.crowd = 0.5;
}

function placeForFullTime(world) {
  world.phase = PHASE_FULLTIME;
  world.clock = 0;
  world.scoreHome = 2;
  world.scoreAway = 1;
  world.stats.passes = 41;
  world.stats.shots = 14;
  world.stats.tackles = 9;
  world.crowd = 0.8;
  const ball = world.ball;
  ball.owner = null;
  ball.x = PITCH.x + PITCH.width / 2;
  ball.y = PITCH.y + PITCH.height / 2;
  ball.vx = 0; ball.vy = 0;
}

/** Stage `name` on a fresh world and return it; null for an unknown name. */
export function stageShot(name, random) {
  const world = createWorld(random);
  if (name === 'kickoff') placeForKickoff(world);
  else if (name === 'goal') placeForGoal(world);
  else if (name === 'fulltime') placeForFullTime(world);
  else return null;
  return world;
}
