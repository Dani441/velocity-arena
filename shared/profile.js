// Guest profiles. There are no accounts: each browser keeps its own profile
// (name, XP, stats, unlocks, loadout) in localStorage and hands it to the server
// when joining. The server validates it, updates it during play and sends it back.
import { levelInfo, dailyChallenges, dayKey, MILESTONES, STAT_KEYS, sanitizeCosmetics, DEFAULT_COSMETICS, TITLES, isUnlocked } from './progression.js';
import { sanitizeLoadout, DEFAULT_LOADOUT, ATTACHMENTS, WEAPONS } from './weapons.js';

const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
export const validName = (n) => typeof n === 'string' && NAME_RE.test(n);
export const randomName = () => `Runner${Math.floor(1000 + Math.random() * 9000)}`;

const num = (v, max = 1e9) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);

export function createProfile(name) {
  const stats = {};
  for (const k of STAT_KEYS) stats[k] = 0;
  return {
    name: validName(name) ? name : randomName(),
    xp: 0, stats, weaponKills: {},
    daily: { key: '', progress: {}, done: {} }, milestones: {},
    cosmetics: { ...DEFAULT_COSMETICS }, loadout: sanitizeLoadout(DEFAULT_LOADOUT),
  };
}

/** Accept a client-supplied profile, keeping only well-formed values. */
export function sanitizeProfile(raw, nameOverride) {
  const p = createProfile(nameOverride ?? raw?.name);
  if (!raw || typeof raw !== 'object') return p;
  p.xp = num(raw.xp);
  for (const k of STAT_KEYS) p.stats[k] = num(raw.stats?.[k]);
  for (const id of Object.keys(WEAPONS)) if (raw.weaponKills?.[id]) p.weaponKills[id] = num(raw.weaponKills[id]);
  if (raw.daily && typeof raw.daily.key === 'string' && raw.daily.key === dayKey()) {
    for (const c of dailyChallenges(raw.daily.key)) {
      p.daily.key = raw.daily.key;
      p.daily.progress[c.id] = num(raw.daily.progress?.[c.id]);
      if (raw.daily.done?.[c.id]) p.daily.done[c.id] = true;
    }
  }
  for (const m of MILESTONES) if (raw.milestones?.[m.id]) p.milestones[m.id] = true;
  p.cosmetics = sanitizeCosmetics(raw.cosmetics, p);
  p.loadout = cleanLoadout(p, raw.loadout);
  return p;
}

export function cleanLoadout(p, l) {
  const clean = sanitizeLoadout(l || DEFAULT_LOADOUT);
  for (const [wid, att] of Object.entries(clean.attachments)) {
    if ((p.weaponKills[wid] || 0) < ATTACHMENTS[att].unlock) delete clean.attachments[wid];
  }
  return clean;
}

/** Grant XP; returns the new level if it went up. */
export function grantXp(p, n) {
  const before = levelInfo(p.xp).level;
  p.xp += Math.max(0, Math.round(n));
  const after = levelInfo(p.xp).level;
  return after > before ? after : null;
}

/** Record a stat ('add' or 'max'); returns completed challenge rewards [{name, xp}]. */
export function recordStat(p, stat, n, mode = 'add') {
  const rewards = [];
  if (mode === 'max') p.stats[stat] = Math.max(p.stats[stat] || 0, n);
  else p.stats[stat] = (p.stats[stat] || 0) + n;
  const key = dayKey();
  if (p.daily.key !== key) p.daily = { key, progress: {}, done: {} };
  for (const c of dailyChallenges(key)) {
    if (c.stat !== stat || p.daily.done[c.id]) continue;
    const cur = p.daily.progress[c.id] || 0;
    p.daily.progress[c.id] = c.max ? Math.max(cur, n) : cur + n;
    if (p.daily.progress[c.id] >= c.n) { p.daily.done[c.id] = true; rewards.push({ name: 'Daily: ' + c.name, xp: c.xp }); }
  }
  for (const m of MILESTONES) {
    if (m.stat !== stat || p.milestones[m.id]) continue;
    if ((p.stats[stat] || 0) >= m.n) { p.milestones[m.id] = true; rewards.push({ name: m.name, xp: m.xp }); }
  }
  return rewards;
}

/** Profile plus derived display data (level, challenge progress, unlocked titles). */
export function profileView(p) {
  const key = dayKey();
  const daily = dailyChallenges(key).map((c) => ({
    id: c.id, name: c.name, xp: c.xp, n: c.n,
    progress: p.daily.key === key ? Math.min(c.n, p.daily.progress[c.id] || 0) : 0,
    done: p.daily.key === key && !!p.daily.done[c.id],
  }));
  const milestones = MILESTONES.map((m) => ({ id: m.id, name: m.name, xp: m.xp, n: m.n, progress: Math.min(m.n, p.stats[m.stat] || 0), done: !!p.milestones[m.id] }));
  return { ...levelInfo(p.xp), dailyView: daily, milestoneView: milestones, titles: Object.keys(TITLES).filter((t) => isUnlocked('title', t, p)) };
}

/** The profile store the Room uses (in-memory; persistence lives in the player's browser). */
export class GuestProfiles {
  record(p, stat, n, mode) { return recordStat(p, stat, n, mode); }
  grantXp(p, n) { return grantXp(p, n); }
  markDirty() {}
  setLoadout(p, l) { p.loadout = cleanLoadout(p, l); return p.loadout; }
  setCosmetics(p, c) { p.cosmetics = sanitizeCosmetics(c, p); return p.cosmetics; }
}
