// Ember Kick — tuning constants. One place for every number that shapes how
// the match feels: pitch size, speeds, stamina, shooting and the clock.
export const VIEW = { width: 1280, height: 720 };

// The pitch sits inside the stands; the scoreboard bar lives above it.
export const PITCH = {
  x: 120, y: 96, width: 1040, height: 528,
  goalDepth: 34, goalHalf: 62,
};

export const MATCH_SECONDS = 120;
export const STEP = 1 / 60;

export const BALL = {
  radius: 9,
  friction: 0.985,          // per step, on the ground
  airFriction: 0.995,
  maxSpeed: 980,
  dribbleOffset: 20,        // ball sits this far ahead of its carrier
  pickupRadius: 22,
  gravity: 1500,            // pulls a rising shot back to the turf
};

export const PLAYER = {
  radius: 15,
  walkSpeed: 235,
  sprintSpeed: 330,
  accel: 2600,
  friction: 0.86,
  tackleRadius: 30,
  tackleCooldown: 0.9,
  stealChance: 0.55,
};

export const STAMINA = {
  max: 100,
  sprintDrain: 34,         // per second while sprinting
  regen: 17,                // per second while not sprinting
  lowAt: 25,                // below this the player is gassed
  gassedSpeed: 0.78,
};

export const PASS = {
  speed: 560,
  throughLead: 34,          // how far ahead of a runner a through pass aims
  cooldown: 0.35,
};

export const SHOT = {
  minSpeed: 420,
  maxSpeed: 940,
  chargeTime: 0.85,         // hold to full power
  rise: 420,                // upward velocity at full power (the ball lifts)
  cooldown: 0.5,
};

export const AI = {
  pressRadius: 150,         // opponents inside this chase the carrier
  markDistance: 55,
  gkLine: 26,               // how far off the line the keeper stands
  gkDiveSpeed: 430,
  passChance: 0.011,        // per step, an AI carrier may pick a pass
  shootRange: 380,
  shootChance: 0.03,
  jitter: 0.35,             // seconds between AI re-aims
};

// Team colours, names and which way each side attacks.
export const HOME = {
  name: 'Ember Foxes', short: 'EMB', attack: 1,
  shirt: '#ff5a1f', shorts: '#7a1d00', socks: '#ffb347', trim: '#fff3e0',
};
export const AWAY = {
  name: 'Harbor Gulls', short: 'HAR', attack: -1,
  shirt: '#0e7490', shorts: '#083344', socks: '#a5f3fc', trim: '#ecfeff',
};

// 5-a-side shapes: [x, y] in pitch fractions, x measured from the side's own goal.
export const SHAPE = [
  [0.06, 0.50], // keeper
  [0.28, 0.24], // defender
  [0.28, 0.76], // defender
  [0.58, 0.32], // forward
  [0.58, 0.68], // forward
];

export const CROWD = { rows: 3, excitementDecay: 0.25 };
