# Games (browser, mobile, desktop)

## Accept what must stay on the client

Moment-to-moment gameplay (movement, physics, speed curves, hit detection in single-player) has to run on the device for responsiveness. Its tuning values are readable by anyone. Do not move it to the server; say plainly that this part can be copied.

## Protect what matters

| Thing | Pattern |
|---|---|
| Leaderboard scores | Never accept a submitted score as truth (see below) |
| Economy, rewards, drop rates, unlocks | Server decides and grants; client displays |
| In-app purchases, premium content | Server validates receipts and stores entitlements (see mobile.md) |
| Multiplayer state | Server-authoritative simulation |
| Level data, tuning you change often | Fetch at runtime ("live ops"); a clone freezes on the day it copied you |

## Leaderboards that resist cheating

**Minimum, always:** option 2 (plausibility checks). **Better:** option 1, which only works if the simulation is deterministic (fixed timestep, seeded random, no `Math.random`/`Date`/`Math.sin` in the sim), so design for it from the start or retrofit later.

Best to weakest:
1. **Replay validation:** server issues a session id and random seed at game start; client submits its input log; server re-runs the deterministic simulation and computes the score itself.
2. **Plausibility checks:** server records session start time; rejects scores above the maximum possible rate for the elapsed server time; flags outliers for review.
3. **Signed session tokens** only stop replaying old requests; on their own they do not stop a forged score.

## What actually protects a game from clones

Copyright covers art, characters, music, story and level design, not mechanics. Put the game's identity in those, and ship content updates that a frozen copy cannot follow. Mention this in the report; it is advice, not code.

## Check

Build, then run the exposure check on the output folder (web), APK/AAB or exported IPA (mobile). Confirm the score-submission endpoint rejects a hand-crafted request with an impossible score.
