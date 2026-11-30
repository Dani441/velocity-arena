import './style.css';
import { Renderer } from './render/renderer.js';
import { Input } from './input.js';
import { Menu } from './ui/menu.js';
import { Game } from './game.js';
import { api } from './api.js';
import { audio } from './audio.js';
import { onSettings, settings } from './settings.js';
import { DEFAULT_LOADOUT } from '../../shared/weapons.js';
import { DEFAULT_COSMETICS } from '../../shared/progression.js';
import { MAP_IDS } from '../../shared/maps/index.js';

const canvas = document.getElementById('game');
const uiRoot = document.getElementById('ui');
const hudRoot = document.getElementById('hud');

const loading = document.createElement('div');
loading.className = 'loading';
loading.textContent = 'LOADING';
document.body.appendChild(loading);

const renderer = new Renderer(canvas);
const input = new Input(canvas);
const state = { profile: null, online: false, rooms: null, leaderboard: null, backdropMap: MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] };
let game = null;
let lastQuality = settings.quality;

onSettings(() => {
  audio.applyVolume();
  if (settings.quality !== lastQuality) { lastQuality = settings.quality; renderer.applyQuality(); }
});

const unlockAudio = () => audio.init();
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

const offlineProfile = () => ({
  id: 'offline', name: 'Player', registered: false, xp: 0, level: 1, into: 0, next: 600,
  stats: {}, weaponKills: {}, daily: [], milestones: [], titles: ['rookie'],
  cosmetics: { ...DEFAULT_COSMETICS }, loadout: readLocal('va_offline_loadout') || { ...DEFAULT_LOADOUT, attachments: {} },
});

function readLocal(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
function writeLocal(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable */ } }

const controller = {
  resume() { uiRoot.innerHTML = ''; if (game) { game.paused = false; input.lock(); } },
  leave() { endGame(); },
  setLoadout(l) { if (game) game.setLoadout(l); if (!state.online) writeLocal('va_offline_loadout', l); },
  setCosmetics(c) { if (game) game.setCosmetics(c); },
};

const menu = new Menu({ root: uiRoot, renderer, input, state, onPlay: (roomId) => startGame('online', roomId), onPractice: (mapId) => startGame('practice', null, mapId) });

input.onLockChange = (locked) => {
  if (!game) return;
  if (!locked && game.running) { game.paused = true; menu.showInGame(controller, 'pause'); }
  else if (locked) { game.paused = false; uiRoot.innerHTML = ''; }
};

async function startGame(mode, roomId, mapId) {
  audio.init();
  let room = roomId;
  if (mode === 'online') {
    try {
      const info = await api.rooms();
      state.rooms = info;
      let r = info.rooms.find((x) => x.id === roomId);
      if (!r) r = info.rooms.filter((x) => x.players < x.max).sort((a, b) => b.players - a.players || Math.random() - 0.5)[0];
      if (!r) throw new Error('All servers are full');
      room = r.id;
      mapId = r.map;
    } catch (e) { toast(e.message); return; }
  }
  menu.hide();
  loading.textContent = 'CONNECTING';
  loading.classList.remove('hidden');
  game = new Game({ renderer, input, hudRoot, profile: state.profile, mode, roomId: room, mapId, onExit: (reason) => endGame(reason) });
  try {
    await game.start();
  } catch (e) {
    game = null;
    loading.classList.add('hidden');
    menu.show('play');
    toast(e.message || 'Could not join');
    return;
  }
  loading.classList.add('hidden');
}

function endGame(reason) {
  if (!game) return;
  game.stop();
  game = null;
  uiRoot.innerHTML = '';
  menu.show('home');
  menu.refreshProfile();
  if (reason) toast(reason);
}

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.getElementById('toasts').appendChild(t);
  setTimeout(() => t.remove(), 4600);
}

(async () => {
  try {
    state.profile = await api.ensureSession();
    state.online = true;
  } catch {
    state.profile = offlineProfile();
    state.online = false;
  }
  loading.classList.add('hidden');
  const params = new URLSearchParams(location.search);
  if (params.get('practice')) { startGame('practice', null, MAP_IDS.includes(params.get('practice')) ? params.get('practice') : 'neon'); return; }
  menu.show('home');
})();

// expose for debugging in the console
window.__va = { get game() { return game; }, state };
