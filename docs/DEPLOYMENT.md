# Deployment

The game is a single Node.js process that serves the built client, the REST API and the WebSocket game rooms, and stores accounts in SQLite on a persistent volume. It deploys to **Fly.io** as one always-on machine. **GitHub Actions** deploys every push to `main`.

## Why Fly.io

- WebSocket game servers have to stay running. Render's free tier shuts a service down after 15 minutes without traffic and wipes local files (such as an SQLite database) on every restart, so it doesn't work here.
- Fly runs the Docker image as a real VM with a persistent volume, offers regions close to players (`bom`/Mumbai is the closest to the Gulf) and is billed per second. One `shared-cpu-1x` 512 MB machine plus a 1 GB volume costs a few US dollars a month. Check https://fly.io/pricing for current prices.
- Any other host that runs Docker with a persistent disk works too, such as Railway, a VPS (Hetzner or DigitalOcean) or your own machine. Set the same environment variables and mount a disk at `/data`.

## One-time setup

1. **Install flyctl** and sign in:
   ```bash
   curl -L https://fly.io/install.sh | sh     # macOS/Linux; Windows: iwr https://fly.io/install.ps1 -useb | iex
   fly auth login
   ```
2. **Create the app.** App names are globally unique, so pick your own:
   ```bash
   fly apps create velocity-arena-yourname
   ```
   Then set `app = "velocity-arena-yourname"` at the top of `fly.toml` and commit the change.
3. **Create the volume** for the database, in the same region as `primary_region`:
   ```bash
   fly volumes create velocity_data --region bom --size 1 -a velocity-arena-yourname
   ```
4. **First deploy** (from your machine):
   ```bash
   fly deploy
   ```
   Your game is now live at `https://velocity-arena-yourname.fly.dev`.
5. **Turn on automatic deploys from GitHub:**
   ```bash
   fly tokens create deploy -x 999999h -a velocity-arena-yourname
   ```
   Copy the token. In GitHub, open the repository's **Settings → Secrets and variables → Actions → New repository secret**, name it `FLY_API_TOKEN` and paste the token.
   The workflow uses a GitHub environment named `production`. GitHub creates it automatically on the first run, and you can add protection rules to it later if you want manual approval before each deploy.

From then on, `git push` to `main` runs the tests, builds the image and deploys it. Pull requests run the tests only.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | HTTP/WebSocket port |
| `HOST` | `0.0.0.0` | Bind address |
| `DATABASE_PATH` | `./data/velocity.db` (`/data/velocity.db` in Docker) | SQLite file. Must be on a persistent disk |
| `ROOMS` | `neon,foundry,skyreach` | Rooms to host: `map[:maxPlayers]`, comma separated. Repeat a map for more rooms, e.g. `neon:16,neon:16` |
| `MAX_PLAYERS_PER_ROOM` | `16` | Default capacity (2-32) |
| `ALLOWED_ORIGINS` | `*` | Origins allowed to call the API and open WebSockets. Restrict this if the client is hosted elsewhere |
| `STATIC_DIR` | `./dist` | Built client folder |
| `SERVER_NAME` | `Velocity Arena` | Shown in the server browser |
| `TRUST_PROXY` | auto on Fly | Use `Fly-Client-IP`/`X-Forwarded-For` for rate limiting |

Set them in `fly.toml` under `[env]` (non-secret), or with `fly secrets set NAME=value` (encrypted).

## Operating

- **Logs:** `fly logs`
- **Health:** `GET /api/health` (Fly checks it every 30s)
- **Backups:** Fly takes daily volume snapshots. You can also run `fly ssh console -C "sqlite3 /data/velocity.db .dump" > backup.sql`, or simply `fly volumes snapshots list`.
- **Changing capacity:** edit `ROOMS` in `fly.toml` and push. A 1-CPU machine comfortably runs about 3 rooms of 16 players at 60 Hz. Move to `shared-cpu-2x` or `performance-1x` before adding many more.
- **Deploys restart the server.** Players get a "Disconnected" message and can rejoin straight away, and progress is saved every 15 seconds and on shutdown.

## Scaling beyond one machine

Rooms live in memory and accounts are in SQLite, so the game runs as a single machine. To scale out:

1. Replace `server/db.js` with a Postgres implementation, using the same method names (for example Fly Postgres, Neon or Supabase).
2. Run several machines in different regions. Each one hosts its own rooms.
3. Have `/api/rooms` aggregate rooms across machines, and route players to the right machine with Fly's `fly-replay` header.

## Hosting the client elsewhere (optional)

The client works from any static host. Add `?server=https://your-game-server` to the URL, or serve it from the game server, which is the default and simplest option. If the client is hosted on a different origin, set `ALLOWED_ORIGINS` to that origin.
