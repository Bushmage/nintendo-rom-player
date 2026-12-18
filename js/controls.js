// Button layouts, default bindings and user remaps for keyboard + Xbox controller.
//
// Input ids are EmulatorJS/libretro ids. Keyboard bindings are keyCodes and
// controller bindings are EmulatorJS gamepad labels (BUTTON_1 = Xbox A, etc).

const K = {
  up: 38, down: 40, left: 37, right: 39, enter: 13, shift: 16, space: 32, tab: 9,
  a: 65, c: 67, d: 68, e: 69, f: 70, g: 71, h: 72, i: 73, j: 74, k: 75, l: 76,
  q: 81, s: 83, t: 84, w: 87, x: 88, z: 90,
};

export const SCHEMES = {
  nes: {
    name: 'NES',
    buttons: [
      { id: 8, label: 'A', key: K.x, pad: 'BUTTON_1' },
      { id: 0, label: 'B', key: K.z, pad: 'BUTTON_2' },
      { id: 3, label: 'Start', key: K.enter, pad: 'START' },
      { id: 2, label: 'Select', key: K.shift, pad: 'SELECT' },
      { id: 4, label: 'D-Pad Up', key: K.up, pad: 'DPAD_UP' },
      { id: 5, label: 'D-Pad Down', key: K.down, pad: 'DPAD_DOWN' },
      { id: 6, label: 'D-Pad Left', key: K.left, pad: 'DPAD_LEFT' },
      { id: 7, label: 'D-Pad Right', key: K.right, pad: 'DPAD_RIGHT' },
    ],
  },
  // SNES face buttons follow position, not letter: SNES B is the bottom
  // button (Xbox A), SNES A is the right one (Xbox B), and so on.
  snes: {
    name: 'SNES',
    buttons: [
      { id: 8, label: 'A', key: K.x, pad: 'BUTTON_2' },
      { id: 0, label: 'B', key: K.z, pad: 'BUTTON_1' },
      { id: 9, label: 'X', key: K.s, pad: 'BUTTON_4' },
      { id: 1, label: 'Y', key: K.a, pad: 'BUTTON_3' },
      { id: 10, label: 'L', key: K.q, pad: 'LEFT_TOP_SHOULDER' },
      { id: 11, label: 'R', key: K.w, pad: 'RIGHT_TOP_SHOULDER' },
      { id: 3, label: 'Start', key: K.enter, pad: 'START' },
      { id: 2, label: 'Select', key: K.shift, pad: 'SELECT' },
      { id: 4, label: 'D-Pad Up', key: K.up, pad: 'DPAD_UP' },
      { id: 5, label: 'D-Pad Down', key: K.down, pad: 'DPAD_DOWN' },
      { id: 6, label: 'D-Pad Left', key: K.left, pad: 'DPAD_LEFT' },
      { id: 7, label: 'D-Pad Right', key: K.right, pad: 'DPAD_RIGHT' },
    ],
  },
  gb: {
    name: 'Game Boy / Color',
    buttons: [
      { id: 8, label: 'A', key: K.x, pad: 'BUTTON_1' },
      { id: 0, label: 'B', key: K.z, pad: 'BUTTON_2' },
      { id: 3, label: 'Start', key: K.enter, pad: 'START' },
      { id: 2, label: 'Select', key: K.shift, pad: 'SELECT' },
      { id: 4, label: 'D-Pad Up', key: K.up, pad: 'DPAD_UP' },
      { id: 5, label: 'D-Pad Down', key: K.down, pad: 'DPAD_DOWN' },
      { id: 6, label: 'D-Pad Left', key: K.left, pad: 'DPAD_LEFT' },
      { id: 7, label: 'D-Pad Right', key: K.right, pad: 'DPAD_RIGHT' },
    ],
  },
  gba: {
    name: 'Game Boy Advance',
    buttons: [
      { id: 8, label: 'A', key: K.x, pad: 'BUTTON_1' },
      { id: 0, label: 'B', key: K.z, pad: 'BUTTON_2' },
      { id: 10, label: 'L', key: K.a, pad: 'LEFT_TOP_SHOULDER' },
      { id: 11, label: 'R', key: K.s, pad: 'RIGHT_TOP_SHOULDER' },
      { id: 3, label: 'Start', key: K.enter, pad: 'START' },
      { id: 2, label: 'Select', key: K.shift, pad: 'SELECT' },
      { id: 4, label: 'D-Pad Up', key: K.up, pad: 'DPAD_UP' },
      { id: 5, label: 'D-Pad Down', key: K.down, pad: 'DPAD_DOWN' },
      { id: 6, label: 'D-Pad Left', key: K.left, pad: 'DPAD_LEFT' },
      { id: 7, label: 'D-Pad Right', key: K.right, pad: 'DPAD_RIGHT' },
    ],
  },
  n64: {
    name: 'Nintendo 64',
    buttons: [
      { id: 0, label: 'A', key: K.x, pad: 'BUTTON_1' },
      { id: 1, label: 'B', key: K.z, pad: 'BUTTON_3' },
      { id: 3, label: 'Start', key: K.enter, pad: 'START' },
      { id: 12, label: 'Z Trigger', key: K.space, pad: 'LEFT_BOTTOM_SHOULDER' },
      { id: 10, label: 'L', key: K.a, pad: 'LEFT_TOP_SHOULDER' },
      { id: 11, label: 'R', key: K.s, pad: 'RIGHT_TOP_SHOULDER' },
      { id: 19, label: 'Stick Up', key: K.up, pad: 'LEFT_STICK_Y:-1' },
      { id: 18, label: 'Stick Down', key: K.down, pad: 'LEFT_STICK_Y:+1' },
      { id: 17, label: 'Stick Left', key: K.left, pad: 'LEFT_STICK_X:-1' },
      { id: 16, label: 'Stick Right', key: K.right, pad: 'LEFT_STICK_X:+1' },
      { id: 23, label: 'C-Up', key: K.i, pad: 'RIGHT_STICK_Y:-1' },
      { id: 22, label: 'C-Down', key: K.k, pad: 'RIGHT_STICK_Y:+1' },
      { id: 21, label: 'C-Left', key: K.j, pad: 'RIGHT_STICK_X:-1' },
      { id: 20, label: 'C-Right', key: K.l, pad: 'RIGHT_STICK_X:+1' },
      { id: 4, label: 'D-Pad Up', key: K.t, pad: 'DPAD_UP' },
      { id: 5, label: 'D-Pad Down', key: K.g, pad: 'DPAD_DOWN' },
      { id: 6, label: 'D-Pad Left', key: K.f, pad: 'DPAD_LEFT' },
      { id: 7, label: 'D-Pad Right', key: K.h, pad: 'DPAD_RIGHT' },
    ],
  },
};

// Player hotkeys. These are handled by the player itself, not the game.
export const HOTKEYS = [
  { action: 'menu', label: 'Pause menu', key: 'Escape', pad: 'View + Menu  (or Guide)' },
  { action: 'save', label: 'Save state', key: 'F2', pad: 'View + RB' },
  { action: 'slot', label: 'Next save slot', key: 'F3', pad: 'View + Y' },
  { action: 'load', label: 'Load state', key: 'F4', pad: 'View + LB' },
  { action: 'fullscreen', label: 'Fullscreen', key: 'F6', pad: 'View + LS click' },
  { action: 'ff', label: 'Fast forward (hold)', key: 'Tab', pad: 'RT (hold)' },
  { action: 'exit', label: 'Exit to library', key: 'Pause menu', pad: 'View + B' },
];
export const HOTKEY_CODES = { Escape: 'menu', F2: 'save', F3: 'slot', F4: 'load', F6: 'fullscreen', Tab: 'ff' };

const STORE_KEY = 'cartridge.controls.v1';

function loadOverrides() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}

function saveOverrides(o) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(o)); } catch {}
}

// Effective bindings for a scheme: [{ id, label, key, pad }]
export function getBindings(scheme) {
  if (SCHEMES[scheme].readonly) return SCHEMES[scheme].buttons;
  const o = loadOverrides()[scheme] || {};
  return SCHEMES[scheme].buttons.map((b) => ({
    ...b,
    key: o[b.id] && 'key' in o[b.id] ? o[b.id].key : b.key,
    pad: o[b.id] && 'pad' in o[b.id] ? o[b.id].pad : b.pad,
  }));
}

export function setBinding(scheme, id, kind, value) {
  const o = loadOverrides();
  o[scheme] = o[scheme] || {};
  o[scheme][id] = { ...(o[scheme][id] || {}), [kind]: value };
  saveOverrides(o);
}

export function resetBindings(scheme) {
  const o = loadOverrides();
  delete o[scheme];
  saveOverrides(o);
}

// Shape EmulatorJS expects for EJS_defaultControls / emulator.controls.
export function toEmulatorControls(scheme) {
  const p1 = {};
  for (const b of getBindings(scheme)) {
    p1[b.id] = {};
    if (b.key) p1[b.id].value = b.key;
    if (b.pad) p1[b.id].value2 = b.pad;
  }
  return { 0: p1, 1: {}, 2: {}, 3: {} };
}

const PAD_NAMES = {
  BUTTON_1: 'A', BUTTON_2: 'B', BUTTON_3: 'X', BUTTON_4: 'Y',
  LEFT_TOP_SHOULDER: 'LB', RIGHT_TOP_SHOULDER: 'RB',
  LEFT_BOTTOM_SHOULDER: 'LT', RIGHT_BOTTOM_SHOULDER: 'RT',
  SELECT: 'View', START: 'Menu', LEFT_STICK: 'LS click', RIGHT_STICK: 'RS click',
  DPAD_UP: 'D-Pad ↑', DPAD_DOWN: 'D-Pad ↓', DPAD_LEFT: 'D-Pad ←', DPAD_RIGHT: 'D-Pad →',
  'LEFT_STICK_X:-1': 'Left stick ←', 'LEFT_STICK_X:+1': 'Left stick →',
  'LEFT_STICK_Y:-1': 'Left stick ↑', 'LEFT_STICK_Y:+1': 'Left stick ↓',
  'RIGHT_STICK_X:-1': 'Right stick ←', 'RIGHT_STICK_X:+1': 'Right stick →',
  'RIGHT_STICK_Y:-1': 'Right stick ↑', 'RIGHT_STICK_Y:+1': 'Right stick ↓',
};

export function padName(label) {
  if (!label) return '—';
  return PAD_NAMES[label] || label.replace(/_/g, ' ').toLowerCase();
}

const KEY_NAMES = {
  8: 'Backspace', 9: 'Tab', 13: 'Enter', 16: 'Shift', 17: 'Ctrl', 18: 'Alt', 20: 'Caps Lock',
  27: 'Esc', 32: 'Space', 33: 'Page Up', 34: 'Page Down', 35: 'End', 36: 'Home',
  37: '←', 38: '↑', 39: '→', 40: '↓', 45: 'Insert', 46: 'Delete',
  186: ';', 187: '=', 188: ',', 189: '-', 190: '.', 191: '/', 192: '`', 219: '[', 220: '\\', 221: ']', 222: "'",
};

export function keyName(code) {
  if (!code) return '—';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if ((code >= 48 && code <= 57) || (code >= 65 && code <= 90)) return String.fromCharCode(code);
  if (code >= 96 && code <= 105) return `Num ${code - 96}`;
  if (code >= 112 && code <= 123) return `F${code - 111}`;
  return `Key ${code}`;
}

// Keys the player reserves for hotkeys; they can't be bound to game buttons.
export const RESERVED_KEYCODES = [27, 113, 114, 115, 117, 9];

// Player settings (separate from bindings).
const SETTINGS_KEY = 'cartridge.settings.v1';
const DEFAULT_SETTINGS = { boxArt: true, autoResume: false };

export function getSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) }; } catch { return { ...DEFAULT_SETTINGS }; }
}

export function setSetting(name, value) {
  const s = getSettings();
  s[name] = value;
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch {}
}
