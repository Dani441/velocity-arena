// Velocity Arena game server: static client + REST API + WebSocket game rooms.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { config } from './config.js';
import { Database } from './db.js';
import { Accounts } from './accounts.js';
import { Room } from './room.js';
import { PROTOCOL_VERSION, TICK_RATE } from '../shared/constants.js';

export function createServer(cfg = config) {
  const db = new Database(cfg.databasePath);
  const accounts = new Accounts(db);
  const rooms = new Map(cfg.rooms.map((r) => [r.id, new Room(r, accounts)]));
  const online = new Map(); // accountId -> {ws, player, room}

  // ---------------------------------------------------------------- helpers
  const buckets = new Map();
  function rateLimit(ip, key, perMin) {
    const k = ip + ':' + key;
    const now = Date.now();
    let b = buckets.get(k);
    if (!b || now - b.t > 60_000) { b = { t: now, n: 0 }; buckets.set(k, b); }
    b.n++;
    return b.n <= perMin;
  }
  setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now - b.t > 60_000) buckets.delete(k); }, 60_000).unref();

  function clientIp(req) {
    if (cfg.trustProxy) return req.headers['fly-client-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
    return req.socket.remoteAddress;
  }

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

  function readBody(req) {
    return new Promise((resolve) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => { size += c.length; if (size > 16_384) { req.destroy(); resolve(null); } else chunks.push(c); });
      req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}')); } catch { resolve(null); } });
      req.on('error', () => resolve(null));
    });
  }

  function auth(req) {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : '';
    return token ? accounts.verify(token) : null;
  }

  // ---------------------------------------------------------------- REST API
  async function api(req, res, url) {
    const ip = clientIp(req);
    const route = `${req.method} ${url.pathname}`;
    if (req.method === 'OPTIONS') { res.writeHead(204, corsHeaders(req)); return res.end(); }
    if (req.method === 'POST' && !rateLimit(ip, 'post', 60)) return json(res, 429, { error: 'Too many requests' });
    switch (route) {
      case 'GET /api/health':
        return json(res, 200, { ok: true, version: PROTOCOL_VERSION, region: cfg.region, players: [...rooms.values()].reduce((n, r) => n + r.count, 0) });
      case 'GET /api/rooms':
        return json(res, 200, { name: cfg.serverName, region: cfg.region, rooms: [...rooms.values()].map((r) => r.info()) });
      case 'GET /api/leaderboard': {
        const sort = url.searchParams.get('sort') || 'xp';
        return json(res, 200, { sort, rows: accounts.leaderboard(sort, 50) });
      }
      case 'POST /api/guest': {
        if (!rateLimit(ip, 'guest', 10)) return json(res, 429, { error: 'Too many new accounts from this address' });
        const body = (await readBody(req)) || {};
        const { token, profile } = accounts.createGuest(body.name);
        return json(res, 200, { token, profile: accounts.publicProfile(profile) });
      }
      case 'POST /api/login': {
        if (!rateLimit(ip, 'login', 15)) return json(res, 429, { error: 'Too many attempts, wait a minute' });
        const body = (await readBody(req)) || {};
        const r = await accounts.login(body.username, body.password);
        return json(res, r.error ? 401 : 200, r);
      }
      case 'POST /api/logout': {
        const h = req.headers.authorization || '';
        if (h.startsWith('Bearer ')) accounts.logout(h.slice(7));
        return json(res, 200, { ok: true });
      }
      default: break;
    }
    const acc = auth(req);
    if (!acc) return json(res, 401, { error: 'Not signed in' });
    const profile = accounts.getProfile(acc.id);
    switch (route) {
      case 'GET /api/me':
        return json(res, 200, { profile: accounts.publicProfile(profile) });
      case 'POST /api/register': {
        if (!rateLimit(ip, 'register', 10)) return json(res, 429, { error: 'Too many attempts' });
        const body = (await readBody(req)) || {};
        const r = await accounts.register(acc.id, body.username, body.password);
        return json(res, r.error ? 400 : 200, r);
      }
      case 'POST /api/me/name': {
        const body = (await readBody(req)) || {};
        const r = accounts.rename(acc.id, body.name);
        return json(res, r.error ? 400 : 200, r.error ? r : { profile: accounts.publicProfile(profile) });
      }
      case 'POST /api/me/loadout': {
        const body = (await readBody(req)) || {};
        const live = online.get(acc.id);
        if (live) live.room.setLoadout(live.player, body.loadout); else accounts.setLoadout(profile, body.loadout);
        return json(res, 200, { profile: accounts.publicProfile(profile) });
      }
      case 'POST /api/me/cosmetics': {
        const body = (await readBody(req)) || {};
        const live = online.get(acc.id);
        if (live) live.room.setCosmetics(live.player, body.cosmetics); else accounts.setCosmetics(profile, body.cosmetics);
        return json(res, 200, { profile: accounts.publicProfile(profile) });
      }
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
    let player = null, room = null, account = null;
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
        account = accounts.verify(msg.token);
        if (!account) { send({ t: 'error', code: 'auth', msg: 'Session expired' }); ws.close(4002); return; }
        let r = rooms.get(msg.room);
        if (!r) r = [...rooms.values()].filter((x) => x.count < x.maxPlayers).sort((a, b) => b.count - a.count)[0];
        if (!r || r.count >= r.maxPlayers) { send({ t: 'error', code: 'full', msg: 'Server is full' }); ws.close(4003); return; }
        const prev = online.get(account.id);
        if (prev) { prev.ws.close(4004, 'Signed in elsewhere'); prev.room.removePlayer(prev.player); online.delete(account.id); }
        const profile = accounts.getProfile(account.id);
        room = r;
        player = room.addPlayer(send, profile);
        player.close = () => ws.close(4005, 'Kicked');
        online.set(account.id, { ws, player, room });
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
        const cur = online.get(account.id);
        if (cur && cur.player === player) online.delete(account.id);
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

  const flushTimer = setInterval(() => {
    try {
      accounts.flush();
      accounts.evict(new Set(online.keys()));
    } catch (e) { console.error('[flush]', e); }
  }, 15_000);

  return {
    server, rooms, accounts, db,
    listen(port = cfg.port, host = cfg.host) {
      return new Promise((resolve) => server.listen(port, host, () => { loop(); resolve(server.address()); }));
    },
    async close() {
      running = false;
      clearInterval(flushTimer);
      for (const c of wss.clients) c.close(1001, 'Server shutting down');
      accounts.flush();
      await new Promise((r) => server.close(r));
      db.close();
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
    console.log(`[velocity] ${sig} — saving and shutting down`);
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
