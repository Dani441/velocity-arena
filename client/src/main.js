import './style.css';
import { Renderer } from './render/renderer.js';
import { Input } from './input.js';
import { TouchControls } from './touch.js';
import { Menu } from './ui/menu.js';
import { Game } from './game.js';
import { api, loadProfile, saveProfile } from './api.js';
import { audio } from './audio.js';
import { onSettings, settings } from './settings.js';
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
const touch = new TouchControls(document.getElementById('touch'), input);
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

const controller = {
  resume() {
    uiRoot.innerHTML = '';
    if (!game) return;
    game.paused = false;
    game.setTouchMode(input.touchMode);
    input.lock();
  },
  pause() {
    if (!game || !game.running || game.paused) return;
    game.paused = true;
    input.unlock();
    touch.show(false); // otherwise the invisible touch layer swallows taps on the menu
    input.touchHeld.clear();
    menu.showInGame(controller, 'pause');
  },
  leave() { endGame(); },
  setLoadout(l) { if (game) game.setLoadout(l); },
  setCosmetics(c) { if (game) game.setCosmetics(c); },
};

const menu = new Menu({ root: uiRoot, renderer, input, state, onPlay: (roomId) => startGame('online', roomId), onPractice: (mapId) => startGame('practice', null, mapId) });

input.onLockChange = (locked) => {
  if (!game || input.touchMode) return;
  if (!locked && game.running) controller.pause();
  else if (locked) { game.paused = false; uiRoot.innerHTML = ''; }
};
input.onModeChange = (isTouch) => {
  if (game) game.setTouchMode(isTouch);
  if (menu.section === 'settings') menu.render();
};
// Esc / menu key also pauses when the mouse isn't locked (e.g. touch laptops)
input.onKey = (code) => { if (code === 'Escape' && game && !input.locked && !game.paused) controller.pause(); };

function enterMobileFullscreen() {
  if (!input.touchMode) return;
  try {
    const el = document.documentElement;
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen && el.webkitRequestFullscreen();
    if (p && p.catch) p.catch(() => {});
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  } catch { /* not supported (iOS Safari) */ }
}

async function startGame(mode, roomId, mapId) {
  audio.init();
  enterMobileFullscreen();
  input.lock(); // inside the click: lets desktop players start with the mouse captured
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
  game = new Game({
    renderer, input, touch, hudRoot, profile: state.profile, mode, roomId: room, mapId,
    onPauseRequest: () => controller.pause(),
    onExit: (reason) => endGame(reason),
    onProfile: (p) => { state.profile = p; saveProfile(p); },
  });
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
  state.profile = loadProfile();
  try {
    state.rooms = await api.rooms();
    state.online = true;
  } catch {
    state.online = false;
  }
  loading.classList.add('hidden');
  const params = new URLSearchParams(location.search);
  if (params.get('practice')) { startGame('practice', null, MAP_IDS.includes(params.get('practice')) ? params.get('practice') : 'neon'); return; }
  menu.show('home');
})();

// expose for debugging in the console
window.__va = { get game() { return game; }, state };
