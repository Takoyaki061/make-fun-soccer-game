# ⚽ EMBER KICK — Foxes vs Gulls

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Takoyaki061/make-fun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Takoyaki061/make-fun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![make.fun bounty](https://img.shields.io/badge/make.fun-bounty-7c5cff)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Five-a-side soccer under the lights: the **Ember Foxes** against the **Harbor
Gulls**, two minutes on the clock, one trophy. Shape the move, then finish it.

## How it plays

- **Move** with WASD or the arrow keys. **Shift** sprints — it drains the
  stamina bar under your player, and a gassed player is slower and shoots
  weaker. Ease off the ball to get it back.
- **Space** or click passes to the teammate best placed in the direction
  you're aiming (mouse or movement). Sprint while passing for a through ball
  that leads the runner.
- **Hold C** or hold the mouse button to charge a shot — the ring around your
  player fills, the ball rises off the turf when you release, and the crowd
  swells. Aim with the mouse, or it goes for the far post.
- **Z** tackles when you're close to the carrier. **Tab** switches to the
  home player nearest the ball. **P** pauses, **M** mutes.
- Score more than the Gulls before the whistle at 0:00. Goals stop the game
  for a celebration, then it's kickoff again.

The Gulls press, mark, make runs and shoot on their own — their keeper dives
across to cut the angle. The crowd jumps when the ball crosses the line.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network: `game/` is plain static files, and all sound is
synthesized in the browser with WebAudio.

## Layout

- `game/src/config.js` — every tuning number
- `game/src/world.js` — the match: players, ball, score, clock, goals
- `game/src/physics.js` — ball flight, dribbling, tackles
- `game/src/ai.js` — teammates, pressing, marking, keepers
- `game/src/render.js` — pitch, kits, crowd, scoreboard, screens
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesized whistle, kicks, crowd and horn
- `game/src/shots.js` — staged scenes for screenshots
- `game/src/main.js` — the loop and the screens

`?seed=N` replays a match exactly. `?shot=kickoff|goal|fulltime` stages a
scene for a screenshot. `?autoplay=1` lets a bot play the human's side to
full time for headless testing.
