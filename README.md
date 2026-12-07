# Backyard Cup

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/zymphotography/soccer-game-01/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/zymphotography/soccer-game-01/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Two minutes on the clock, five a side, one dusty backyard pitch. The Ember
Foxes meet the Harbor Blues under the floodlights: pass it around, sprint
until your legs give out, wind up a shot and watch it rise — most goals when
the whistle blows wins the Cup.

An entry for make.fun's **Make the best soccer game** bounty ($100, 50 places
paid). It runs offline in a desktop browser from static files: no network
request, no build step.

## How to run

Serve `game/` with any static server (the game uses ES modules, so opening
the file directly will not work in Chrome), then open it in a desktop browser:

```sh
node serve.ts
```

then open http://localhost:8080.

## How to play

- **WASD / arrow keys** move the ringed player (the nearest red shirt to the
  ball takes the ring when play changes; **Tab** switches by hand)
- **X or click** pass — toward a team-mate in your running direction, or
  toward the team-mate nearest your click
- **Hold Space, release to shoot** — longer wind-up means a faster, higher shot
- **Shift** sprint, but it burns stamina; the bar under your player shows what
  is left, and an empty tank cannot sprint until it recovers
- **P** pause · **M** mute

The team-mates spread out and make runs; the opposition presses the carrier,
tracks runners, and the keepers dive at shots. A tackle steals the ball after
a short wrestle. Out of play means a throw-in to the other side; a goal means
confetti, a roaring crowd and a two-second celebration before the kick-off.

## The run

- A match lasts 2 minutes of game clock, counting up from 00:00 to 02:00.
- Most goals wins; level at the whistle is a draw.
- The match is seeded, so `?seed=7` always deals the same crowd and the same
  bounce; the screenshots use `?shot=cover|attack|goal|fulltime&seed=7`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=fptfxdyj&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
