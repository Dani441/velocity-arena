// All runtime configuration comes from environment variables (see .env.example).
import { MAP_IDS } from '../shared/maps/index.js';

const env = process.env;

function parseRooms(spec, defMax) {
  // "neon:16,foundry:16,skyreach:12" or "neon,foundry"
  const out = [];
  for (const part of spec.split(',').map((s) => s.trim()).filter(Boolean)) {
    const [map, max] = part.split(':');
    if (!MAP_IDS.includes(map)) { console.warn(`[config] unknown map "${map}" in ROOMS, skipping`); continue; }
    const n = out.filter((r) => r.map === map).length + 1;
    out.push({ id: `${map}-${n}`, map, maxPlayers: Math.max(2, Math.min(32, parseInt(max || defMax, 10) || defMax)) });
  }
  return out;
}

const maxPlayers = parseInt(env.MAX_PLAYERS_PER_ROOM || '16', 10);

export const config = {
  port: parseInt(env.PORT || '8080', 10),
  host: env.HOST || '0.0.0.0',
  databasePath: env.DATABASE_PATH || './data/velocity.db',
  maxPlayers,
  rooms: parseRooms(env.ROOMS || MAP_IDS.join(','), maxPlayers),
  allowedOrigins: (env.ALLOWED_ORIGINS || '*').split(',').map((s) => s.trim()).filter(Boolean),
  staticDir: env.STATIC_DIR || './dist',
  serverName: env.SERVER_NAME || 'Velocity Arena',
  adminToken: env.ADMIN_TOKEN || '',
  trustProxy: env.TRUST_PROXY === '1' || !!env.FLY_APP_NAME,
  region: env.FLY_REGION || env.REGION || 'local',
};
