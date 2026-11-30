// Server discovery + the guest profile saved in this browser. No accounts.
import { createProfile, sanitizeProfile, validName } from '../../shared/profile.js';

const PROFILE_KEY = 'va_profile_v1';

// Server origin: same origin by default, overridable with ?server=https://host
const params = new URLSearchParams(location.search);
export const SERVER = (params.get('server') || '').replace(/\/$/, '');

export function wsUrl() {
  if (SERVER) return SERVER.replace(/^http/, 'ws') + '/ws';
  return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
}

export function loadProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
    if (raw) return sanitizeProfile(raw);
  } catch { /* storage unavailable or corrupt */ }
  const p = createProfile();
  saveProfile(p);
  return p;
}

export function saveProfile(p) {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* private mode */ }
}

export { validName };

export const api = {
  async rooms() {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const r = await fetch(SERVER + '/api/rooms', { signal: ctrl.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } finally { clearTimeout(t); }
  },
};
