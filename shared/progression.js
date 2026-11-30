// Progression data: XP rewards, levels, cosmetics, titles and challenges.
// Server is authoritative for all of it; the client imports it for display.

export const XP = {
  kill: 100,
  headshot: 30,
  airborne: 30,
  wallrun: 40,
  grapple: 60,
  melee: 50,
  execute: 150,
  longshot: 40,
  revenge: 50,
  streakEnd: 75,
  assist: 40,
  multikill: 60,
  perStreak: 10,
  noscope: 80,
};

/** XP needed to go from level L to L+1. */
export function xpToNext(level) {
  return 600 + 150 * (level - 1);
}

export function levelInfo(xp) {
  let level = 1, rem = Math.max(0, xp | 0);
  while (rem >= xpToNext(level) && level < 200) { rem -= xpToNext(level); level++; }
  return { level, into: rem, next: xpToNext(level) };
}

export const SKINS = {
  default: { name: 'Factory', level: 1, color: null },
  carbon: { name: 'Carbon', level: 2, color: 0x1c1c22, metal: 0.3, rough: 0.6 },
  arctic: { name: 'Arctic', level: 4, color: 0xdfe8f2, metal: 0.1, rough: 0.5 },
  neon: { name: 'Neon Pulse', level: 6, color: 0x14142a, emissive: 0x22e0ff },
  crimson: { name: 'Crimson', level: 9, color: 0x8a1222, metal: 0.6, rough: 0.3 },
  toxic: { name: 'Toxic', level: 12, color: 0x1d2b12, emissive: 0x9cff3b },
  holo: { name: 'Holo Prism', level: 18, color: 0x8ec5ff, emissive: 0xff5cf0, metal: 0.9, rough: 0.1 },
  inferno: { name: 'Inferno', level: 24, color: 0x2a0a02, emissive: 0xff5a1f },
  gold: { name: 'Mastery Gold', mastery: 100, color: 0xd4a72c, metal: 1, rough: 0.2 },
  void: { name: 'Void', level: 35, color: 0x050508, emissive: 0x7a3cff },
};

export const KILL_FX = {
  sparks: { name: 'Sparks', level: 1, color: 0xffd166 },
  voxel: { name: 'Voxel Shatter', level: 3, color: 0x22e0ff },
  neon: { name: 'Neon Burst', level: 7, color: 0xff2bd6 },
  inferno: { name: 'Inferno', level: 11, color: 0xff5a1f },
  glitch: { name: 'Glitch', level: 16, color: 0x9cff3b },
  void: { name: 'Singularity', level: 28, color: 0x7a3cff },
  gold: { name: 'Gold Rush', level: 40, color: 0xffd700 },
};

export const COLORS = {
  cyan: { name: 'Cyan', level: 1, hex: 0x22e0ff },
  orange: { name: 'Blaze', level: 1, hex: 0xff7a1a },
  lime: { name: 'Lime', level: 1, hex: 0x9cff3b },
  magenta: { name: 'Magenta', level: 2, hex: 0xff2bd6 },
  red: { name: 'Crimson', level: 3, hex: 0xff3b4d },
  violet: { name: 'Violet', level: 5, hex: 0x8a5cff },
  gold: { name: 'Gold', level: 10, hex: 0xffc83b },
  white: { name: 'Ghost', level: 15, hex: 0xf2f6ff },
  black: { name: 'Shadow', level: 20, hex: 0x2a2a35 },
};

// Titles unlock from lifetime stats.
export const TITLES = {
  rookie: { name: 'Rookie', req: null },
  runner: { name: 'Wall Runner', req: ['wallJumps', 250] },
  grapple: { name: 'Grapple God', req: ['grappleKills', 50] },
  blade: { name: 'Blade Dancer', req: ['meleeKills', 50] },
  sky: { name: 'Sky Hunter', req: ['airKills', 100] },
  head: { name: 'Headhunter', req: ['headshots', 250] },
  streak: { name: 'Unstoppable', req: ['bestStreak', 15] },
  marathon: { name: 'Marathon', req: ['distance', 100000] },
  slayer: { name: 'Slayer', req: ['kills', 1000] },
  executioner: { name: 'Executioner', req: ['executes', 25] },
  veteran: { name: 'Veteran', req: ['level', 30] },
  legend: { name: 'Legend', req: ['level', 75] },
};

export const STAT_KEYS = [
  'kills', 'deaths', 'headshots', 'bestStreak', 'grappleKills', 'meleeKills', 'executes', 'airKills', 'wallrunKills',
  'distance', 'wallJumps', 'slides', 'grapples', 'dashes', 'assists', 'playTime', 'shots', 'hits', 'longestKill', 'mostKillsLife',
];

// Permanent movement / combat milestones.
export const MILESTONES = [
  { id: 'wj100', name: 'Wall jump 100 times', stat: 'wallJumps', n: 100, xp: 500 },
  { id: 'wj1000', name: 'Wall jump 1,000 times', stat: 'wallJumps', n: 1000, xp: 2500 },
  { id: 'dist10k', name: 'Travel 10 km', stat: 'distance', n: 10000, xp: 600 },
  { id: 'dist100k', name: 'Travel 100 km', stat: 'distance', n: 100000, xp: 4000 },
  { id: 'gr200', name: 'Grapple 200 times', stat: 'grapples', n: 200, xp: 500 },
  { id: 'gr2000', name: 'Grapple 2,000 times', stat: 'grapples', n: 2000, xp: 3000 },
  { id: 'sl300', name: 'Slide 300 times', stat: 'slides', n: 300, xp: 400 },
  { id: 'da500', name: 'Air dash 500 times', stat: 'dashes', n: 500, xp: 800 },
  { id: 'air50', name: '50 airborne eliminations', stat: 'airKills', n: 50, xp: 1500 },
  { id: 'exe10', name: '10 Hookblade executions', stat: 'executes', n: 10, xp: 1500 },
  { id: 'wr25', name: '25 wall-run eliminations', stat: 'wallrunKills', n: 25, xp: 1500 },
  { id: 'streak10', name: 'Reach a 10 killstreak', stat: 'bestStreak', n: 10, xp: 1500, max: true },
];

const DAILY_POOL = [
  { id: 'kills', name: 'Get {n} eliminations', stat: 'kills', n: 25, xp: 900 },
  { id: 'heads', name: 'Land {n} headshot kills', stat: 'headshots', n: 8, xp: 900 },
  { id: 'air', name: '{n} airborne eliminations', stat: 'airKills', n: 5, xp: 1000 },
  { id: 'wallj', name: 'Wall jump {n} times', stat: 'wallJumps', n: 60, xp: 700 },
  { id: 'dist', name: 'Travel {n} m', stat: 'distance', n: 4000, xp: 700 },
  { id: 'grapk', name: '{n} grapple eliminations', stat: 'grappleKills', n: 3, xp: 1000 },
  { id: 'melee', name: '{n} melee eliminations', stat: 'meleeKills', n: 4, xp: 900 },
  { id: 'slides', name: 'Slide {n} times', stat: 'slides', n: 60, xp: 600 },
  { id: 'assist', name: 'Get {n} assists', stat: 'assists', n: 8, xp: 700 },
  { id: 'wrk', name: '{n} wall-run eliminations', stat: 'wallrunKills', n: 3, xp: 1100 },
  { id: 'streak', name: 'Reach a {n} killstreak', stat: 'bestStreak', n: 5, xp: 1000, max: true },
];

export function dayKey(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

/** Three deterministic daily challenges for a UTC date. */
export function dailyChallenges(key = dayKey()) {
  let h = 0;
  for (const c of key) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  const pool = DAILY_POOL.slice();
  const out = [];
  for (let i = 0; i < 3; i++) {
    h = (Math.imul(h ^ (h >>> 13), 0x5bd1e995) + i) >>> 0;
    out.push(pool.splice(h % pool.length, 1)[0]);
  }
  return out.map((c) => ({ ...c, name: c.name.replace('{n}', c.n.toLocaleString('en-US')) }));
}

export function isUnlocked(kind, id, profile) {
  const lvl = levelInfo(profile.xp || 0).level;
  if (kind === 'skin') {
    const s = SKINS[id];
    if (!s) return false;
    if (s.mastery) return Object.values(profile.weaponKills || {}).some((n) => n >= s.mastery);
    return lvl >= s.level;
  }
  if (kind === 'killFx') return !!KILL_FX[id] && lvl >= KILL_FX[id].level;
  if (kind === 'color') return !!COLORS[id] && lvl >= COLORS[id].level;
  if (kind === 'title') {
    const t = TITLES[id];
    if (!t) return false;
    if (!t.req) return true;
    const [stat, n] = t.req;
    const v = stat === 'level' ? lvl : (profile.stats || {})[stat] || 0;
    return v >= n;
  }
  return false;
}

export const DEFAULT_COSMETICS = { skin: 'default', killFx: 'sparks', color: 'cyan', title: 'rookie' };

export function sanitizeCosmetics(c, profile) {
  const out = { ...DEFAULT_COSMETICS };
  if (!c || typeof c !== 'object') return out;
  if (isUnlocked('skin', c.skin, profile)) out.skin = c.skin;
  if (isUnlocked('killFx', c.killFx, profile)) out.killFx = c.killFx;
  if (isUnlocked('color', c.color, profile)) out.color = c.color;
  if (isUnlocked('title', c.title, profile)) out.title = c.title;
  return out;
}
