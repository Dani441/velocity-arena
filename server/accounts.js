// Accounts, sessions and persistent player profiles (XP, stats, unlocks).
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { levelInfo, dailyChallenges, dayKey, MILESTONES, STAT_KEYS, sanitizeCosmetics, DEFAULT_COSMETICS, TITLES, isUnlocked } from '../shared/progression.js';
import { sanitizeLoadout, DEFAULT_LOADOUT, ATTACHMENTS, WEAPONS } from '../shared/weapons.js';

const scrypt = promisify(crypto.scrypt);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;

export function validName(n) { return typeof n === 'string' && NAME_RE.test(n); }

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, 32);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

async function checkPassword(pw, stored) {
  if (!stored) return false;
  const [, saltHex, keyHex] = stored.split('$');
  const key = await scrypt(pw, Buffer.from(saltHex, 'hex'), 32);
  const want = Buffer.from(keyHex, 'hex');
  return want.length === key.length && crypto.timingSafeEqual(key, want);
}

function emptyStats() {
  const s = {};
  for (const k of STAT_KEYS) s[k] = 0;
  return s;
}

export class Accounts {
  constructor(db) {
    this.db = db;
    this.cache = new Map(); // accountId -> profile
    this.dirty = new Set();
  }

  _newSession(accountId) {
    const token = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    this.db.st.insertSession.run(sha256(token), accountId, now, now);
    return `${accountId}.${token}`;
  }

  createGuest(name) {
    const id = crypto.randomUUID();
    const display = validName(name) ? name : `Runner${Math.floor(1000 + Math.random() * 9000)}`;
    this.db.st.insertAccount.run(id, null, display, null, Date.now());
    return { token: this._newSession(id), profile: this.getProfile(id) };
  }

  /** Returns account row or null. Token format: "<accountId>.<secret>". */
  verify(token) {
    if (typeof token !== 'string' || token.length > 200) return null;
    const dot = token.indexOf('.');
    if (dot < 0) return null;
    const accountId = token.slice(0, dot);
    const sess = this.db.st.getSession.get(sha256(token.slice(dot + 1)));
    if (!sess || sess.account_id !== accountId) return null;
    const now = Date.now();
    if (now - sess.last > 60_000) this.db.st.touchSession.run(now, sha256(token.slice(dot + 1)));
    return this.db.st.getAccount.get(accountId) || null;
  }

  logout(token) {
    const dot = token.indexOf('.');
    if (dot > 0) this.db.st.deleteSession.run(sha256(token.slice(dot + 1)));
  }

  async register(accountId, username, password) {
    if (!validName(username)) return { error: 'Username must be 3-16 letters, numbers or _' };
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) return { error: 'Password must be at least 8 characters' };
    const acc = this.db.st.getAccount.get(accountId);
    if (!acc) return { error: 'Unknown account' };
    if (acc.username) return { error: 'Account already registered' };
    if (this.db.st.getAccountByName.get(username)) return { error: 'Username taken' };
    this.db.st.claimAccount.run(username, await hashPassword(password), username, accountId);
    const p = this.getProfile(accountId);
    p.name = username;
    p.registered = true;
    return { ok: true, profile: this.publicProfile(p) };
  }

  async login(username, password) {
    if (typeof username !== 'string' || typeof password !== 'string') return { error: 'Invalid credentials' };
    const acc = this.db.st.getAccountByName.get(username);
    if (!acc || !(await checkPassword(password, acc.pass))) return { error: 'Invalid username or password' };
    return { token: this._newSession(acc.id), profile: this.publicProfile(this.getProfile(acc.id)) };
  }

  rename(accountId, name) {
    if (!validName(name)) return { error: 'Name must be 3-16 letters, numbers or _' };
    const acc = this.db.st.getAccount.get(accountId);
    if (!acc) return { error: 'Unknown account' };
    if (acc.username) return { error: 'Registered accounts use their username' };
    this.db.st.setDisplay.run(name, accountId);
    this.getProfile(accountId).name = name;
    return { ok: true };
  }

  getProfile(accountId) {
    let p = this.cache.get(accountId);
    if (p) return p;
    const acc = this.db.st.getAccount.get(accountId);
    if (!acc) return null;
    const row = this.db.st.getProfile.get(accountId);
    const data = row ? JSON.parse(row.data) : {};
    p = {
      id: accountId,
      name: acc.display,
      registered: !!acc.username,
      xp: row ? row.xp : 0,
      stats: { ...emptyStats(), ...(data.stats || {}) },
      weaponKills: data.weaponKills || {},
      daily: data.daily || { key: '', progress: {}, done: {} },
      milestones: data.milestones || {},
      cosmetics: { ...DEFAULT_COSMETICS, ...(data.cosmetics || {}) },
      loadout: sanitizeLoadout(data.loadout || DEFAULT_LOADOUT),
      created: acc.created,
    };
    this.cache.set(accountId, p);
    return p;
  }

  markDirty(p) { this.dirty.add(p.id); }

  flush() {
    for (const id of this.dirty) {
      const p = this.cache.get(id);
      if (!p) continue;
      const data = JSON.stringify({ stats: p.stats, weaponKills: p.weaponKills, daily: p.daily, milestones: p.milestones, cosmetics: p.cosmetics, loadout: p.loadout });
      this.db.st.upsertProfile.run(id, p.xp, p.stats.kills | 0, p.stats.deaths | 0, p.stats.bestStreak | 0, data, Date.now());
    }
    this.dirty.clear();
  }

  /** Drop profiles from memory that are not in use (call after flush). */
  evict(activeIds) {
    for (const id of this.cache.keys()) if (!activeIds.has(id) && !this.dirty.has(id)) this.cache.delete(id);
  }

  /** Grant XP. Returns new level if the player levelled up. */
  grantXp(p, n) {
    const before = levelInfo(p.xp).level;
    p.xp += Math.max(0, Math.round(n));
    this.markDirty(p);
    const after = levelInfo(p.xp).level;
    return after > before ? after : null;
  }

  /**
   * Record a stat change. mode 'add' increments, 'max' keeps the maximum.
   * Returns challenge rewards completed by this change: [{name, xp}].
   */
  record(p, stat, n, mode = 'add') {
    const rewards = [];
    if (mode === 'max') p.stats[stat] = Math.max(p.stats[stat] || 0, n);
    else p.stats[stat] = (p.stats[stat] || 0) + n;
    this.markDirty(p);
    // daily challenges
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

  setLoadout(p, l) {
    const clean = sanitizeLoadout(l);
    // attachments require weapon mastery
    for (const [wid, att] of Object.entries(clean.attachments)) {
      if ((p.weaponKills[wid] || 0) < ATTACHMENTS[att].unlock) delete clean.attachments[wid];
    }
    p.loadout = clean;
    this.markDirty(p);
    return clean;
  }

  setCosmetics(p, c) {
    p.cosmetics = sanitizeCosmetics(c, p);
    this.markDirty(p);
    return p.cosmetics;
  }

  publicProfile(p) {
    const key = dayKey();
    const daily = dailyChallenges(key).map((c) => ({
      id: c.id, name: c.name, xp: c.xp, n: c.n,
      progress: p.daily.key === key ? Math.min(c.n, p.daily.progress[c.id] || 0) : 0,
      done: p.daily.key === key && !!p.daily.done[c.id],
    }));
    const milestones = MILESTONES.map((m) => ({ id: m.id, name: m.name, xp: m.xp, n: m.n, progress: Math.min(m.n, p.stats[m.stat] || 0), done: !!p.milestones[m.id] }));
    const titles = Object.keys(TITLES).filter((t) => isUnlocked('title', t, p));
    return {
      id: p.id, name: p.name, registered: p.registered, xp: p.xp, ...levelInfo(p.xp),
      stats: p.stats, weaponKills: p.weaponKills, daily, milestones, titles,
      cosmetics: p.cosmetics, loadout: p.loadout,
    };
  }

  leaderboard(sort = 'xp', limit = 50) {
    const st = sort === 'kills' ? this.db.st.topKills : sort === 'streak' ? this.db.st.topStreak : this.db.st.topXp;
    this.flush();
    return st.all(Math.max(1, Math.min(100, limit | 0))).map((r, i) => {
      const data = JSON.parse(r.data || '{}');
      const title = data.cosmetics && TITLES[data.cosmetics.title] ? TITLES[data.cosmetics.title].name : 'Rookie';
      return { rank: i + 1, name: r.display, level: levelInfo(r.xp).level, xp: r.xp, kills: r.kills, deaths: r.deaths, bestStreak: r.best_streak, title, headshots: data.stats?.headshots || 0 };
    });
  }
}

export { WEAPONS };
