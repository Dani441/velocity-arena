# Architecture

## Overview

```
 Browser (Three.js)                         Node.js server (one process)
 ┌─────────────────────────┐   WebSocket   ┌─────────────────────────────┐
 │ input → shared sim      │  inputs 60 Hz │ Room (per arena, 60 Hz)      │
 │   (prediction)          │ ────────────▶ │  queue → shared sim (auth.)  │
 │ snapshot → reconcile    │ ◀──────────── │  shots → lag-comp hitscan    │
 │ remote players: interp. │ snapshots 30Hz│  projectiles / abilities     │
 │ render, audio, HUD      │               │  damage, kills, XP, events   │
 │ profile in localStorage │               │  (no database, no accounts)  │
 └─────────────────────────┘               └─────────────────────────────┘
```

Everything that affects gameplay (movement, weapon timing, spread, ability cooldowns, collisions and map geometry) lives in `shared/`. The client and the server run exactly the same code.

## Simulation

- Fixed **60 Hz** tick (`DT = 1/60`). The client and the server step with the same `stepPlayerSim(sim, input, world, map, DT, salt, out, events)`.
- The world is made of **axis-aligned boxes**. Players are AABBs that move axis by axis with sub-stepping (no tunnelling at 48 m/s), and auto-step up 0.5 m ledges.
- Movement state is a plain object: position, velocity, wall-run, slide, dash charges, grapple, mantle and so on. It can be serialised and replayed, which is what makes reconciliation possible.
- Weapon spread uses a seeded RNG (`hash(salt, inputSeq)`), so the bullets the client predicts go exactly where the server's bullets go.

## Netcode

**Client → server:** one message per tick, `[seq, moveX, moveZ, yaw, pitch, buttons, slot, renderTime]`.

**Server:**
1. Inputs are validated and queued per player. A token bucket (one input per tick, burst of 10) stops speed hacks.
2. Each queued input is stepped through the shared sim. Shots produced by that input are resolved straight away:
   - **Hitscan:** other players' hitboxes are **rewound** to the `renderTime` the shooter was seeing (capped at 300 ms) by interpolating a 40-tick position history. The server then raycasts the world and the head and body boxes.
   - **Melee:** range, arc and line-of-sight checks against rewound positions. Backstabs deal double damage.
   - **Projectiles:** simulated on the server every tick (bounce, stick, direct hits, splash with line-of-sight checks, knockback). They are nudged forward to compensate for latency when spawned.
3. Every 2 ticks (30 Hz) each client receives a snapshot: its own full sim state with the last acknowledged input `seq`, all players (compact arrays), projectiles, decoys, smoke clouds and events.

**Client:**
- **Prediction:** each input is applied locally straight away.
- **Reconciliation:** on each snapshot, the client loads the authoritative state and replays the inputs the server hasn't acknowledged yet. Any visual error is smoothed out over about 70 ms.
- **Interpolation:** remote players are drawn 100 ms in the past, between buffered snapshots, with short extrapolation if packets arrive late.
- **Clock:** server time is estimated from snapshot timestamps with a smoothed offset. Ping comes from client-initiated pings.

## Continuous arena

There are no rounds. Players join, respawn automatically after 1.6 s (or sooner by clicking), get 1.5 s of spawn protection (removed when they fire), and are placed at the spawn point farthest from enemies. Health regenerates after 4 s without taking damage. Falling out of the map counts as a kill for the last player who damaged you.

## Guest profiles (no accounts)

- On joining, the browser sends its saved profile (name, XP, stats, weapon kills, daily progress, milestones, cosmetics and loadout) in the `hello` message.
- The server checks it in `shared/profile.js#sanitizeProfile`: values are clamped, unknown fields are dropped, and locked cosmetics and attachments are removed.
- During play the server stays authoritative. It awards XP, records stats and completes challenges on its in-memory copy, then pushes a `profile` event whenever that copy changes, at most twice a second. The client saves it to `localStorage`.
- A player who edits their own `localStorage` can unlock cosmetics for themselves. That's an accepted trade-off for a free, account-less, database-less setup: nothing competitive is stored on the server. If you later want tamper-proof progression or a global leaderboard, add a database (for example Postgres or a free Supabase or Neon tier) and look profiles up by a token instead of trusting the client.

## Practice range

`client/src/net.js#LocalTransport` runs the real `Room` class in the browser, with target dummies, for solo practice. It uses the same code paths as online play, but awards no XP and doesn't replace online matches.

## Bandwidth

Snapshots are JSON with numbers rounded to 0.01. A busy 16-player room measures around 45 KB/s down per client (`node scripts/bench.js 16`), and the server spends about 0.4 ms per tick on it. If bandwidth becomes a cost issue, switching to a binary encoding (DataView or msgpack) is a contained change in `room.sendSnapshots` and `game.onSnapshot`.
