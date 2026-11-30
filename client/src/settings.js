// Player settings persisted in localStorage.
const KEY = 'va_settings_v1';

export const DEFAULT_BINDS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD',
  jump: 'Space', crouch: 'ControlLeft', crouchAlt: 'KeyC', sprint: 'ShiftLeft',
  grapple: 'KeyE', ability1: 'KeyQ', ability2: 'KeyF', reload: 'KeyR', melee: 'KeyV', inspect: 'KeyG',
  slot1: 'Digit1', slot2: 'Digit2', slot3: 'Digit3', slot4: 'Digit4', scoreboard: 'Tab', dash: 'KeyX',
};

export const BIND_LABELS = {
  forward: 'Move forward', back: 'Move back', left: 'Strafe left', right: 'Strafe right', jump: 'Jump / wall jump',
  crouch: 'Crouch / slide', crouchAlt: 'Crouch (alt)', sprint: 'Sprint / air dash (in air)', dash: 'Air dash',
  grapple: 'Grapple (hold)', ability1: 'Ability 1', ability2: 'Ability 2', reload: 'Reload', melee: 'Quick melee',
  inspect: 'Inspect weapon', slot1: 'Primary', slot2: 'Secondary', slot3: 'Melee', slot4: 'Special', scoreboard: 'Scoreboard',
};

const touchLike = typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0 && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export const DEFAULTS = {
  controls: 'auto', // auto | desktop | touch
  touchSensitivity: 1.0,
  aimAssist: true,
  aimAssistStrength: 0.5,
  sensitivity: 1.0,
  adsSensitivity: 0.8,
  fov: 103,
  invertY: false,
  masterVolume: 0.8,
  sfxVolume: 1.0,
  quality: touchLike ? 'low' : 'high',
  autoSprint: true,
  toggleGrapple: false,
  toggleAds: false,
  showFps: true,
  speedometer: false,
  screenShake: 1,
  binds: { ...DEFAULT_BINDS },
};

export const settings = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...DEFAULTS, ...s, binds: { ...DEFAULT_BINDS, ...(s.binds || {}) } };
  } catch {
    return { ...DEFAULTS, binds: { ...DEFAULT_BINDS } };
  }
}

const listeners = new Set();
export function onSettings(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ }
  for (const fn of listeners) fn(settings);
}

export function keyName(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Mouse')) return ['LMB', 'MMB', 'RMB', 'M4', 'M5'][+code.slice(5)] || code;
  return code.replace('Left', ' L').replace('Right', ' R').replace('Control', 'Ctrl');
}
