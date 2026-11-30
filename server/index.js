// Velocity Arena game server: static client + REST API + WebSocket game rooms.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { config } from './config.js';
import crypto from 'node:crypto';
import { Room } from './room.js';
import { GuestProfiles, sanitizeProfile } from '../shared/profile.js';
import { PROTOCOL_VERSION, TICK_RATE } from '../shared/constants.js';

export function createServer(cfg = config) {
  const profiles = new GuestProfiles();
  const rooms = new Map(cfg.rooms.map((r) => [r.id, new Room(r, profiles)]));

  // ---------------------------------------------------------------- helpers
  function json(res, code, body) {
    const data = JSON.stringify(body);
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...corsHeaders(res.req) });
    res.end(data);
  }

  function corsHeaders(req) {
    const origin = req && req.headers.origin;
    if (!origin) return {};
    if (cfg.allowedOrigins.includes('*') || cfg.allowedOrigins.includes(origin)) {
      return { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
    }
    return {};
  }

  // ---------------------------------------------------------------- REST API
  async function api(req, res, url) {
    if (req.method === 'OPTIONS') { res.writeHead(204, corsHeaders(req)); return res.end(); }
    switch (`${req.method} ${url.pathname}`) {
      case 'GET /api/health':
        return json(res, 200, { ok: true, version: PROTOCOL_VERSION, region: cfg.region, players: [...rooms.values()].reduce((n, r) => n + r.count, 0) });
      case 'GET /api/rooms':
        return json(res, 200, { name: cfg.serverName, region: cfg.region, version: PROTOCOL_VERSION, rooms: [...rooms.values()].map((r) => r.info()) });
      default:
        return json(res, 404, { error: 'Not found' });
    }
  }

  // ---------------------------------------------------------------- static files
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
  const staticRoot = path.resolve(cfg.staticDir);
  function serveStatic(req, res, url) {
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    let file = path.resolve(staticRoot, '.' + rel);
    if (!file.startsWith(staticRoot)) { res.writeHead(403); return res.end(); }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(staticRoot, 'index.html');
    if (!fs.existsSync(file)) {
      res.writeHead(200, { 'content-type': 'text/plain' });
      return res.end('Velocity Arena server is running. Build the client with `npm run build` (or use `npm run dev`).');
    }
    const ext = path.extname(file);
    const immutable = rel.startsWith('/assets/');
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' });
    fs.createReadStream(file).pipe(res);
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      api(req, res, url).catch((e) => { console.error('[api]', e); json(res, 500, { error: 'Server error' }); });
      return;
    }
    serveStatic(req, res, url);
  });

  // ---------------------------------------------------------------- WebSockets
  const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://x');
    const origin = req.headers.origin;
    if (url.pathname !== '/ws' || (origin && !cfg.allowedOrigins.includes('*') && !cfg.allowedOrigins.includes(origin))) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws) => {
    let player = null, room = null;
    let msgCount = 0, msgWindow = Date.now();
    const send = (obj) => {
      if (ws.readyState !== 1) return;
      if (ws.bufferedAmount > 2_000_000) { ws.close(4008, 'Connection too slow'); return; }
      ws.send(JSON.stringify(obj));
    };
    const helloTimer = setTimeout(() => { if (!player) ws.close(4000, 'No hello'); }, 10_000);

    ws.on('message', (data) => {
      const now = Date.now();
      if (now - msgWindow > 1000) { msgWindow = now; msgCount = 0; }
      if (++msgCount > 240) { ws.close(4009, 'Rate limited'); return; }
      let msg;
      try { msg = JSON.parse(data.toString()); } catch { return; }
      if (!msg || typeof msg !== 'object') return;

      if (!player) {
        if (msg.t !== 'hello') return;
        if (msg.v !== PROTOCOL_VERSION) { send({ t: 'error', code: 'version', msg: 'Game updated — please refresh the page.' }); ws.close(4001); return; }
        let r = rooms.get(msg.room);
        if (!r || r.count >= r.maxPlayers) r = [...rooms.values()].filter((x) => x.count < x.maxPlayers).sort((a, b) => b.count - a.count)[0];
        if (!r) { send({ t: 'error', code: 'full', msg: 'All rooms are full' }); ws.close(4003); return; }
        const profile = sanitizeProfile(msg.profile, msg.name);
        profile.id = crypto.randomUUID();
        room = r;
        player = room.addPlayer(send, profile);
        player.close = () => ws.close(4005, 'Kicked');
        clearTimeout(helloTimer);
        console.log(`[join] ${profile.name} -> ${room.id} (${room.count}/${room.maxPlayers})`);
        return;
      }
      switch (msg.t) {
        case 'i': room.queueInputs(player, msg.d); break;
        case 'ping':
          if (typeof msg.r === 'number' && msg.r >= 0 && msg.r < 5000) player.ping = msg.r;
          send({ t: 'pong', c: msg.c, s: room.time });
          break;
        case 'loadout': room.setLoadout(player, msg.l); break;
        case 'cos': room.setCosmetics(player, msg.c); break;
        default: break;
      }
    });

    ws.on('close', () => {
      clearTimeout(helloTimer);
      if (player && room) {
        room.removePlayer(player);
        console.log(`[leave] ${player.name} <- ${room.id} (${room.count}/${room.maxPlayers})`);
      }
    });
    ws.on('error', () => {});
  });

  // ---------------------------------------------------------------- game loop
  const stepMs = 1000 / TICK_RATE;
  let last = performance.now(), acc = 0, running = true;
  function loop() {
    if (!running) return;
    const now = performance.now();
    acc += now - last;
    last = now;
    let n = 0;
    while (acc >= stepMs && n < 5) {
      for (const r of rooms.values()) if (r.count > 0) r.update();
      acc -= stepMs;
      n++;
    }
    if (n === 5) acc = 0; // overloaded: drop time rather than spiral
    setTimeout(loop, Math.max(0, stepMs - acc - 1));
  }

  return {
    server, rooms,
    listen(port = cfg.port, host = cfg.host) {
      return new Promise((resolve) => server.listen(port, host, () => { loop(); resolve(server.address()); }));
    },
    async close() {
      running = false;
      for (const c of wss.clients) c.close(1001, 'Server shutting down');
      await new Promise((r) => server.close(r));
    },
  };
}

// Run directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('server/index.js')) {
  const app = createServer();
  app.listen().then((addr) => {
    console.log(`[velocity] listening on http://${addr.address}:${addr.port}  rooms: ${config.rooms.map((r) => `${r.id}(${r.maxPlayers})`).join(', ')}`);
  });
  const shutdown = async (sig) => {
    console.log(`[velocity] ${sig} — shutting down`);
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
