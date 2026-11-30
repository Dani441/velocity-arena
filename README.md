# Velocity Arena

A fast, movement-first multiplayer FPS that runs in the browser. It is one continuous free-for-all: no rounds, no lobbies and no intermissions. You drop in, wall-run, grapple, slide, air-dash and fight, respawn instantly, and earn XP the whole time.

- **Movement as a skill:** sprint, slide (momentum-preserving, slide-jumps), crouch, jump, double jump, air dash, Quake-style air strafing and bunny hopping, wall running, wall jumping, wall climbing, ledge grabs and vaults, and jump pads. All of it chains together.
- **Grappling hook:** hold to pull yourself in (it reels the rope), or hold crouch to swing on a fixed-length rope. Momentum carries over when you let go, and you can jump to release with a boost.
- **Grapple Knife:** a grapple gun in one hand and a blade in the other. Fire slashes (backstabs kill). Aim fires the grapple: it latches onto walls to pull you around, and if it hits an enemy it drags you to them for a close-quarters execution. Counterplay: the victim can dash or Blink to break the tether, put up a Barrier, break line of sight, or deal 40 damage to the attacker during the pull.
- **Weapons:** AK-47 or AWP (primary), Desert Eagle (secondary) and the Grapple Knife. The AWP kills in one scoped body shot, the Deagle in one headshot or two body shots, and the AK in two headshots or four body shots.
- **7 abilities, 2 equipped:** Overdrive (speed), Blink, Blast Jump, Smoke, Holo Decoy, Barrier and Throwing Knife.
- **Combat:** headshots, damage falloff, recoil, spread and bloom, ADS, reloads, weapon switching, inspect, quick melee, backstabs, hit markers, kill feed and kill confirms.
- **Real multiplayer:** an authoritative Node.js server with client-side prediction and reconciliation, interpolation of remote players, server-side hit validation with lag compensation, and projectiles simulated on the server.
- **Just join and play:** no accounts or sign-up. Pick a name and you're in.
- **Progression:** levels, lifetime stats, weapon mastery that unlocks attachments, skins, kill effects, suit colors, titles, daily challenges and movement milestones. It's all saved in your browser, and the live leaderboard shows every match.
- **3 maps:** Neon District (cyberpunk blocks with a metro tunnel), Foundry (industrial yard) and Skyreach (floating islands over a void).
- **No asset files:** every model, texture and sound is generated in code, so there is nothing to license.

## Quick start (local)

Requires **Node.js 20+**.

```bash
npm install
npm run dev        # game server on :8080 + Vite client with hot reload on :5173
```

Open http://localhost:5173. To try multiplayer on one machine, open a second browser window (or a private window, so it gets a separate guest profile).

Production-style run:

```bash
npm run build      # bundles the client into dist/
npm start          # serves dist/ + API + WebSockets on :8080
```

Other people on your network can join at `http://<your-ip>:8080`.

| Command | What it does |
|---|---|
| `npm run dev` | Server (auto-restart) + Vite dev server |
| `npm test` | Simulation, server, combat and netcode tests |
| `npm run build` | Production client bundle in `dist/` |
| `npm start` | Production server |
| `node scripts/check-maps.js` | Validates every spawn point on every map |
| `node scripts/bench.js 16` | Server CPU/bandwidth benchmark for a busy room |

## Controls (rebindable in Settings)

| Action | Default |
|---|---|
| Move | W A S D |
| Jump / wall jump / double jump | Space |
| Slide / crouch | Ctrl or C (hold Ctrl while grappling to swing) |
| Sprint / air dash (in air) | Shift (auto-sprint is on by default) |
| Grapple (hold) | E |
| Abilities | Q / F |
| Fire / aim | Left / right mouse |
| Reload / quick knife / inspect | R / V / G |
| Weapons | 1-3 or mouse wheel |
| Touchscreen | Detected automatically: move stick, drag to look, on-screen buttons, light aim assist |
| Scoreboard / menu | Tab / Esc |

## Project layout

```
shared/     Deterministic code used by BOTH client and server
  constants.js     tick rate, movement tuning, input bits
  movement.js      the movement system (walls, slides, grapple, mantle…)
  weapons.js       weapon + ability definitions and the predicted weapon state machine
  sim.js           one player step = weapons + movement
  collision.js     AABB world, sweeps, raycasts, hitboxes
  progression.js   XP, levels, cosmetics, titles, challenges
  profile.js       guest profiles (validated by the server, stored in the browser)
  maps/            map builders (box-based, deterministic)
server/     Authoritative game server
  index.js         HTTP static + /api/rooms + WebSocket rooms + game loop
  room.js          a continuous FFA arena (inputs, combat, lag comp, snapshots)
client/     Three.js browser client (Vite)
  src/game.js      prediction/reconciliation, interpolation, rendering, events
  src/render/      world, viewmodel, player models, effects, weapon models
  src/audio.js     procedural WebAudio sound engine
  src/hud.js       in-game HUD
  src/ui/menu.js   menus (play, loadout, weapons, cosmetics, stats, settings)
  src/net.js       WebSocket client + in-browser practice server
tests/      node:test suites
docs/       architecture, deployment, adding content
```

## Deployment (free)

The game runs on a **free Render web service**, and every push to `main` that passes the tests is deployed automatically. There's no database, no accounts and no secrets. Setup takes about 5 minutes (**New → Blueprint** in Render, then pick this repo) and is described in **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**. The free server sleeps after 15 idle minutes and takes about a minute to wake up for the next visitor.

## Extending the game

See **[docs/ADDING_CONTENT.md](docs/ADDING_CONTENT.md)** for how to add weapons, maps, abilities, cosmetics and challenges, and **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** for how the netcode works.
