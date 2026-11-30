// REST client + session handling. A guest account is created automatically on
// first visit so stats persist; players can later claim it with a password.

const TOKEN_KEY = 'va_token';

// Server origin: same origin by default, overridable with ?server=https://host
const params = new URLSearchParams(location.search);
export const SERVER = (params.get('server') || '').replace(/\/$/, '');

export function wsUrl() {
  if (SERVER) return SERVER.replace(/^http/, 'ws') + '/ws';
  return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
}

export function getToken() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } }
function setToken(t) { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } }

async function req(method, path, body) {
  const token = getToken();
  const r = await fetch(SERVER + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await r.json(); } catch { /* non-json */ }
  if (!r.ok) { const e = new Error(data.error || `HTTP ${r.status}`); e.status = r.status; throw e; }
  return data;
}

export const api = {
  async ensureSession() {
    if (getToken()) {
      try { return (await req('GET', '/api/me')).profile; } catch (e) { if (e.status !== 401) throw e; setToken(null); }
    }
    const g = await req('POST', '/api/guest', {});
    setToken(g.token);
    return g.profile;
  },
  async me() { return (await req('GET', '/api/me')).profile; },
  async login(username, password) {
    const r = await req('POST', '/api/login', { username, password });
    setToken(r.token);
    return r.profile;
  },
  async register(username, password) { return (await req('POST', '/api/register', { username, password })).profile; },
  async logout() { try { await req('POST', '/api/logout'); } catch { /* ignore */ } setToken(null); },
  async rename(name) { return (await req('POST', '/api/me/name', { name })).profile; },
  async setLoadout(loadout) { return (await req('POST', '/api/me/loadout', { loadout })).profile; },
  async setCosmetics(cosmetics) { return (await req('POST', '/api/me/cosmetics', { cosmetics })).profile; },
  async rooms() { return req('GET', '/api/rooms'); },
  async leaderboard(sort) { return (await req('GET', '/api/leaderboard?sort=' + sort)).rows; },
  token: getToken,
};
