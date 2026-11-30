# Deployment (free)

The game is one Node.js process. It serves the built client, a tiny API (`/api/health`, `/api/rooms`) and the WebSocket game rooms. It has no database and no accounts: each player's name and progress live in their own browser. That means it runs on a **free Render web service**, and Render redeploys it automatically whenever you push to GitHub.

## What "free" means here

- **$0.** Render's free tier needs no credit card for a web service.
- **Sleeps when empty.** After 15 minutes with no visitors and no players sending input, Render spins the server down. The next visitor sees Render's loading screen for about a minute while it wakes, then the game loads normally. While anyone is playing, it stays awake.
- **Restarts lose in-match state only.** Nobody's XP or unlocks are lost, because those are stored in each player's browser. A sleep, restart or deploy just ends the current matches, and players reconnect.
- **Small machine.** It's a shared slice of a CPU with 512 MB of RAM. The server costs about 0.4 ms per tick for a full 16-player room on a normal core, so a few busy rooms fit. That's why `render.yaml` caps rooms at 12/12/10 players.
- Render allows 750 free instance hours per month, which covers one service running all month.

## One-time setup (about 5 minutes)

1. Push this repository to GitHub.
2. Create a free account at https://render.com and sign in with GitHub.
3. In the Render dashboard, choose **New → Blueprint**, select your repository and click **Apply**. Render reads `render.yaml`, builds the game (`npm ci --include=dev && npm run build`) and starts it (`npm start`).
4. When the deploy finishes, your game is live at `https://velocity-arena-XXXX.onrender.com`, where Render shows the exact URL. Send that link to your friends. Everyone who opens it can play together.

## Continuous deployment

- Every push to `main` runs the test suite in GitHub Actions (`.github/workflows/ci.yml`).
- When the tests pass, Render automatically builds and deploys the new version (`autoDeployTrigger: checksPass` in `render.yaml`). If a test fails, nothing is deployed and the live game keeps running.
- Pull requests only run the tests.

To deploy by hand, use **Manual Deploy → Deploy latest commit** in the Render dashboard.

## Settings

Change these under **Environment** in the Render dashboard, or in `render.yaml`:

| Variable | Default | Purpose |
|---|---|---|
| `ROOMS` | `neon:12,foundry:12,skyreach:10` | Rooms to host, as `map[:maxPlayers]`. Repeat a map for more rooms |
| `MAX_PLAYERS_PER_ROOM` | `16` | Capacity for rooms that don't set one (2-32) |
| `SERVER_NAME` | `Velocity Arena` | Shown in the server browser |
| `REGION` | `Frankfurt` | Label shown in the server browser |
| `ALLOWED_ORIGINS` | `*` | Origins allowed to connect, if you host the client elsewhere |
| `PORT` | set by Render | Listening port |

There are no secrets, API keys or tokens anywhere.

## Region

`render.yaml` uses **Frankfurt**, the closest free Render region to the Gulf. Singapore is the other reasonable choice. Render can't move a service between regions, so to switch you create a new service and delete the old one.

## Other free or cheap options

- **Run it on your own PC:** `npm install && npm run build && npm start`, then forward port 8080 on your router, or use a free tunnel like `cloudflared tunnel --url http://localhost:8080`. It's free and never sleeps, but only while your PC is on.
- **Oracle Cloud "Always Free" VM:** always on and free, but setup is more work and it asks for a card for verification. Use the included `Dockerfile` or `npm start` there.
- **Paid, no sleeping:** Render Starter ($7/month) on the same blueprint (change `plan: free` to `plan: starter`), or any small VPS with the `Dockerfile`.

## Logs and health

- Logs are under your service's **Logs** tab in Render.
- `GET /api/health` returns `{ ok, players }`.
