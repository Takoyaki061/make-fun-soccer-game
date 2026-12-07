// Everything the eye sees, drawn on one canvas: the stands and their crowd,
// the marked pitch and goals, the players in readable kits, the ball with its
// shadow and height, the scoreboard bar, and the title / goal / full-time
// screens. It reads the world and never changes it.
import { AWAY, BALL, CROWD, HOME, MATCH_SECONDS, PITCH, PLAYER, VIEW } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAY } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const STRIPES = ['#2f9e44', '#2b8a3e'];
const LINE = 'rgba(255,255,255,0.9)';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowdDots = [];
  // The stands: fixed dots with a phase each, so the crowd can jump as one.
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 260; i++) {
      crowdDots.push({
        side,
        t: Math.random(),
        u: Math.random(),
        row: Math.floor(Math.random() * CROWD.rows),
        hue: Math.random(),
        phase: Math.random() * Math.PI * 2,
      });
    }
  }
  const particles = [];
  let banner = null; // { text, sub, timer, kind }

  function spawnConfetti(x, y, colors, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 260;
      particles.push({
        x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 120,
        life: 0.9 + Math.random() * 0.7, max: 1.6,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 3 + Math.random() * 4,
      });
    }
  }

  function drawCrowd(world, now) {
    const excitement = world ? world.crowd : 0.25;
    for (const dot of crowdDots) {
      let x = 0;
      let y = 0;
      const jump = excitement > 0.55 ? Math.abs(Math.sin(now * 6 + dot.phase)) * 7 * excitement : 0;
      if (dot.side === 0) { x = 24 + dot.t * (VIEW.width - 48); y = 74 - dot.row * 9 - jump; }
      else if (dot.side === 1) { x = 24 + dot.t * (VIEW.width - 48); y = VIEW.height - 18 + dot.row * 9 - jump; }
      else if (dot.side === 2) { x = 26 - dot.row * 10; y = 100 + dot.t * (VIEW.height - 200) - jump; }
      else { x = VIEW.width - 26 + dot.row * 10; y = 100 + dot.t * (VIEW.height - 200) - jump; }
      const c = dot.hue;
      ctx.fillStyle = c < 0.33 ? '#f8fafc' : c < 0.66 ? '#fbbf24' : '#38bdf8';
      ctx.globalAlpha = 0.55 + 0.45 * excitement;
      ctx.fillRect(x, y, 4, 4);
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    const { x, y, width: w, height: h } = PITCH;
    // Mown stripes.
    const stripeW = w / 12;
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = STRIPES[i % 2];
      ctx.fillRect(x + i * stripeW, y, stripeW + 1, h);
    }
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = LINE;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 130), y + h / 2 - 150, 130, 300);
      ctx.strokeRect(Math.min(gx, gx + dir * 56), y + h / 2 - 84, 56, 168);
      ctx.beginPath();
      ctx.arc(gx + dir * 96, y + h / 2, 62, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      ctx.stroke();
      // Corner arcs.
      for (const cy of [y, y + h]) {
        ctx.beginPath();
        ctx.arc(gx, cy, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Goals: white frames with a net, standing off the line.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x - PITCH.goalDepth : x + w;
      const gy = y + h / 2 - PITCH.goalHalf;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(gx, gy, PITCH.goalDepth, PITCH.goalHalf * 2);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 4;
      ctx.strokeRect(gx, gy, PITCH.goalDepth, PITCH.goalHalf * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + (PITCH.goalDepth / 5) * i, gy);
        ctx.lineTo(gx + (PITCH.goalDepth / 5) * i, gy + PITCH.goalHalf * 2);
        ctx.stroke();
      }
      for (let i = 1; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(gx, gy + (PITCH.goalHalf * 2 / 8) * i);
        ctx.lineTo(gx + PITCH.goalDepth, gy + (PITCH.goalHalf * 2 / 8) * i);
        ctx.stroke();
      }
    }
  }

  function drawPlayer(p, world, now) {
    const team = p.team === 'home' ? HOME : AWAY;
    const isControlled = world && world.controlled === p;
    const isCarrier = world && world.ball.owner === p;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.radius * 0.8, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: shirt with trim, shorts, head.
    ctx.fillStyle = team.shorts;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 7, PLAYER.radius * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 2, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 2, PLAYER.radius - 1, 0, Math.PI * 2);
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.role + 1), p.x, p.y - 2);
    // Head.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(p.x, p.y - PLAYER.radius - 4, 6.5, 0, Math.PI * 2);
    ctx.fill();
    // Keeper gloves.
    if (p.role === 0) {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(p.x - 10, p.y + 2, 3.5, 0, Math.PI * 2);
      ctx.arc(p.x + 10, p.y + 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Controlled-player ring and stamina bar.
    if (isControlled) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 6 + Math.sin(now * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      const bw = 44;
      const frac = Math.max(0, p.stamina / 100);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, p.x - bw / 2, p.y + PLAYER.radius + 12, bw, 6, 3);
      ctx.fill();
      ctx.fillStyle = frac < 0.25 ? '#ef4444' : frac < 0.55 ? '#f59e0b' : '#22c55e';
      roundRect(ctx, p.x - bw / 2, p.y + PLAYER.radius + 12, bw * frac, 6, 3);
      ctx.fill();
      if (p.stamina < 25) {
        ctx.fillStyle = '#fca5a5';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.fillText('GASSED', p.x, p.y + PLAYER.radius + 28);
      }
    }
    // Charge ring while winding up a shot.
    if (isCarrier && world && world.charging) {
      const frac = world.charge;
      ctx.strokeStyle = frac > 0.66 ? '#ef4444' : frac > 0.33 ? '#f59e0b' : '#fde047';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 12, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
    }
    // Stumble stars.
    if (p.stumble > 0) {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('✦', p.x + 14, p.y - PLAYER.radius - 6);
    }
  }

  function drawBall(ball) {
    // Shadow stays on the turf; the ball itself lifts with z.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, BALL.radius * (1 - Math.min(0.5, ball.z / 300)), BALL.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - ball.z;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ball.x, by, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - 5, by - 4, 1.8, 0, Math.PI * 2);
    ctx.arc(ball.x + 5, by - 4, 1.8, 0, Math.PI * 2);
    ctx.arc(ball.x, by + 6, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Motion streak when it flies.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 420) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ball.x - (ball.vx / speed) * 26, by - (ball.vy / speed) * 26);
      ctx.lineTo(ball.x, by);
      ctx.stroke();
    }
  }

  function drawScoreboard(world, screen) {
    const barH = 56;
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, VIEW.width, barH);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, barH - 3, VIEW.width, 3);
    ctx.textBaseline = 'middle';
    // Title.
    ctx.fillStyle = '#f97316';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('⚽ EMBER KICK', 18, barH / 2 + 1);
    // Score block, centred.
    const cx = VIEW.width / 2;
    ctx.fillStyle = '#111827';
    roundRect(ctx, cx - 210, 7, 420, barH - 14, 9);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    roundRect(ctx, cx - 210, 7, 420, barH - 14, 9);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = HOME.shirt;
    ctx.fillText('EMB', cx - 150, barH / 2);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${world.scoreHome}  –  ${world.scoreAway}`, cx, barH / 2 + 1);
    ctx.fillStyle = AWAY.shirt;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('HAR', cx + 150, barH / 2);
    // Clock.
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(formatClock(world.clock), cx + 246, barH / 2);
    // Controls hint, right side.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748b';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('WASD move · Shift sprint · Space pass · hold C shoot', VIEW.width - 18, barH / 2);
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 320 * dt;
      ctx.globalAlpha = Math.min(1, pt.life / 0.6);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawBanner(now) {
    if (!banner) return;
    const age = now - banner.start;
    if (age > 2.4) { banner = null; return; }
    const pop = age < 0.18 ? age / 0.18 : 1;
    const alpha = age > 1.9 ? Math.max(0, 1 - (age - 1.9) / 0.5) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(VIEW.width / 2, 300);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 74px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText(banner.text, 0, 0);
    ctx.fillStyle = banner.color;
    ctx.fillText(banner.text, 0, 0);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(banner.sub, 0, 58);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(banner.sub, 0, 58);
    ctx.restore();
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(4,10,24,0.82)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f97316';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('⚽ EMBER KICK', VIEW.width / 2, 190);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('Ember Foxes  vs  Harbor Gulls', VIEW.width / 2, 268);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Five-a-side, two minutes, one trophy. Shape the move, then finish it.', VIEW.width / 2, 318);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    const lines = [
      'WASD / arrows — move        Shift — sprint (drains stamina)',
      'Space / click — pass to a teammate        Hold C / hold mouse — charge a shot, release to fire',
      'Z — tackle        Tab — switch player        P — pause        M — mute',
      'Sprint off the ball to get your stamina back. A charged shot rises — aim for the far corner.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 380 + i * 30));
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press ENTER to kick off', VIEW.width / 2, 540);
    ctx.fillStyle = '#64748b';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('First to the whistle wins. A draw goes to whoever scored last — no, it is a draw. Play again.', VIEW.width / 2, 580);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4,10,24,0.7)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, 320);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P to resume', VIEW.width / 2, 380);
  }

  function drawFullTime(world) {
    ctx.fillStyle = 'rgba(4,10,24,0.85)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const homeWon = world.scoreHome > world.scoreAway;
    const draw = world.scoreHome === world.scoreAway;
    ctx.fillStyle = draw ? '#fde047' : '#f97316';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('FULL TIME', VIEW.width / 2, 200);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText(`Ember Foxes  ${world.scoreHome} – ${world.scoreAway}  Harbor Gulls`, VIEW.width / 2, 290);
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(
      draw ? 'A draw under the lights — run it back.'
        : homeWon ? '🏆 The Foxes take the Ember Cup!'
        : '🏆 The Gulls take the Ember Cup!',
      VIEW.width / 2, 350,
    );
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText(
      `Passes ${world.stats.passes} · Shots ${world.stats.shots} · Tackles ${world.stats.tackles}`,
      VIEW.width / 2, 410,
    );
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Press ENTER to play again', VIEW.width / 2, 480);
  }

  return {
    spawnConfetti,
    showBanner(text, sub, color, now) {
      banner = { text, sub, color, start: now };
    },
    clearBanner() { banner = null; },
    draw(world, screen, now, dt) {
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawCrowd(world, now);
      drawPitch();
      if (world) {
        // Draw the ball under the players when it is loose, over them when carried.
        const carrier = world.ball.owner;
        if (!carrier) drawBall(world.ball);
        const sorted = [...world.players].sort((a, b) => a.y - b.y);
        for (const p of sorted) drawPlayer(p, world, now);
        if (carrier) drawBall(world.ball);
        drawParticles(dt);
        drawScoreboard(world, screen);
        if (world.phase === PHASE_GOAL) drawBanner(now);
        if (screen === SCREEN_OVER || world.phase === PHASE_FULLTIME) drawFullTime(world);
        if (screen === SCREEN_TITLE) drawTitle(world);
        if (screen === SCREEN_PAUSED) drawPaused();
      }
    },
  };
}
