// Runs one game with EmulatorJS (libretro cores compiled to WebAssembly):
//   NES -> FCEUmm, SNES -> Snes9x, Game Boy / Color -> gambatte,
//   Game Boy Advance -> mGBA, Nintendo 64 -> Mupen64Plus-Next.
// (GameCube never comes here; the library hands it to Dolphin.)
// Adds the player's own pause menu, save-state slots, hotkeys and controller extras.

import * as db from './db.js';
import { SYSTEMS, extOf, timeAgo } from './systems.js';
import { toEmulatorControls, getBindings, HOTKEY_CODES } from './controls.js';
import { GamepadInput, BTN } from './gamepad.js';

const EJS_VERSION = '4.2.3';
const EJS_DATA = `https://cdn.emulatorjs.org/${EJS_VERSION}/data/`;
const SLOTS = 4;

const $ = (sel) => document.querySelector(sel);
const params = new URLSearchParams(location.search);
const romId = params.get('id');
const wantResume = params.get('resume') === '1';
const embedded = window.parent !== window;

const pad = new GamepadInput();
let rom, sys, emu;
let started = false;
let exiting = false;
let menuOpen = false;
let ffOn = false;
let menuSnap = null;
let sessionStart = 0;
let slot = Number(localStorage.getItem(`cartridge.slot.${romId}`)) || 1;

// ---------------------------------------------------------------- boot

async function boot() {
  try {
    rom = romId && await db.getRom(romId);
    if (!rom) return fail('This game is no longer in your library.');
    const blob = await db.getRomData(romId);
    if (!blob) return fail('The ROM data for this game is missing.');
    sys = SYSTEMS[rom.system];
    if (sys.external) return fail('GameCube games open in Dolphin. Start them from the library.');

    document.title = `${rom.title} — Nintendo ROM Player`;
    document.documentElement.style.setProperty('--sys', sys.color);
    $('#loading-title').textContent = rom.title;
    $('#loading-sub').textContent = `Starting ${sys.name}…`;
    $('#pause-title').textContent = rom.title;
    $('#pause-sys').textContent = sys.name;

    // The name decides where the emulator keeps battery saves, so it must
    // never change for a ROM. Built from the import-time file name + hash.
    const ext = extOf(rom.fileName);
    const base = rom.romName.replace(/\.[^.]+$/, '').replace(/[^\w\s().,-]/g, '').trim().slice(0, 60) || 'game';
    const gameName = ext === 'zip' ? `${base}-${rom.id.slice(0, 8)}` : `${base}-${rom.id.slice(0, 8)}.${ext}`;

    Object.assign(window, {
      EJS_player: '#game',
      EJS_core: sys.core,
      EJS_gameName: gameName,
      EJS_gameUrl: new File([blob], ext === 'zip' ? `${gameName}.zip` : gameName),
      EJS_pathtodata: EJS_DATA,
      EJS_startOnLoaded: true,
      EJS_color: sys.color,
      EJS_backgroundColor: '#000000',
      EJS_defaultControls: toEmulatorControls(sys.scheme),
      EJS_defaultOptions: { 'save-save-interval': '60' },
      EJS_disableAutoLang: true,
      // The player provides its own versions of these.
      EJS_Buttons: {
        saveState: false, loadState: false, quickSave: false, quickLoad: false,
        gamepad: false, netplay: false, exitEmulation: false, cacheManager: false,
        saveSavFiles: false, loadSavFiles: false, screenRecord: false, cheat: false,
      },
      EJS_onGameStart: onStart,
    });

    const script = document.createElement('script');
    script.src = `${EJS_DATA}loader.js`;
    script.onerror = () => fail('Could not download the emulator. Cores load from cdn.emulatorjs.org the first time, so an internet connection is needed.');
    document.body.append(script);
  } catch (err) {
    console.error(err);
    fail(err.message || String(err));
  }
}

async function onStart() {
  emu = window.EJS_emulator;
  started = true;
  sessionStart = Date.now();
  $('#loading').hidden = true;

  // Our bindings win over anything EmulatorJS remembered for this game.
  emu.controls = toEmulatorControls(sys.scheme);
  emu.setupKeys();
  if (typeof emu.checkGamepadInputs === 'function') emu.checkGamepadInputs();
  emu.saveSettings();

  // The in-game save comes first: loading it resets the game, which would
  // undo a resumed state.
  await loadBatteryFromLibrary();
  if (wantResume) {
    const auto = await db.getState(rom.id, 'auto');
    if (auto) {
      emu.gameManager.loadState(auto.data);
      toast('Resumed where you left off');
    }
  }
  batteryTimer = setInterval(syncBattery, 20000);
  db.recordSession(rom.id, 0, true).catch(() => {});
  toast(hintText(), { time: 4500 });
  focusGame();
}

// ---------------------------------------------------------------- in-game saves

// The library computer keeps each game's battery save, so every computer
// continues the same save file. The emulator's own copy in this browser is
// only a cache.
let lastBattery = null;  // bytes last synced with the library
let batteryTimer;

const sameBytes = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => v === b[i]);

function readBattery() {
  // getSaveFile() first asks the core to write its save memory out.
  try { return emu.gameManager.getSaveFile(); } catch { return null; }
}

async function uploadBattery(data) {
  try {
    await db.putBattery(rom.id, data);
    lastBattery = data;
  } catch (err) {
    console.warn('Could not upload the in-game save', err);
  }
}

async function loadBatteryFromLibrary() {
  let remote;
  try {
    remote = await db.getBattery(rom.id);
  } catch (err) {
    toast("Couldn't load this game's save from the library", { kind: 'error' });
    return;
  }
  const local = readBattery();
  if (remote) {
    if (!sameBytes(local, remote)) {
      emu.gameManager.FS.writeFile(emu.gameManager.getSaveFilePath(), remote);
      emu.gameManager.loadSaveFiles();
      // Games read their save while booting, which has already happened by
      // now, so reboot the game onto the library's save. Cart RAM survives reset.
      emu.gameManager.restart();
    }
    lastBattery = remote;
  } else if (local && local.length) {
    // First run with the shared library: keep the save this browser already had.
    await uploadBattery(local);
  }
}

async function syncBattery() {
  if (!started) return;
  const data = readBattery();
  if (data && data.length && !sameBytes(data, lastBattery)) await uploadBattery(data);
}

function fail(message) {
  $('#loading').hidden = true;
  $('#error').hidden = false;
  $('#error-text').textContent = message;
}

function hintText() {
  return pad.pads().length
    ? 'View + Menu for the pause menu · View + RB / LB to save / load'
    : 'Esc for the pause menu · F2 / F4 to save / load state';
}

function focusGame() {
  if (emu && emu.elements && emu.elements.parent) emu.elements.parent.focus();
}

// ---------------------------------------------------------------- states

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

async function screenshot() {
  try {
    const png = await withTimeout(emu.gameManager.screenshot(), 1500);
    return new Blob([png], { type: 'image/png' });
  } catch {
    return null;
  }
}

async function saveState(target = slot) {
  if (!started) return;
  try {
    // While paused the core can't render a screenshot, so reuse the one
    // taken as the pause menu opened.
    const thumb = menuOpen ? menuSnap : await screenshot();
    const data = emu.gameManager.getState();
    await db.putState(rom.id, target, data, thumb);
    if (target !== 'auto') toast(`Saved to slot ${target}`);
    if (menuOpen) renderSlot();
  } catch (err) {
    console.error(err);
    toast('This game could not be saved right now', { kind: 'error' });
  }
}

async function loadState(target = slot) {
  if (!started) return;
  const rec = await db.getState(rom.id, target);
  if (!rec) return toast(`Slot ${target} is empty`, { kind: 'error' });
  emu.gameManager.loadState(rec.data);
  toast(`Loaded slot ${target}`);
  if (menuOpen) closeMenu();
}

function setSlot(n) {
  slot = ((n - 1 + SLOTS) % SLOTS) + 1;
  localStorage.setItem(`cartridge.slot.${romId}`, slot);
  if (menuOpen) renderSlot();
  else toast(`Save slot ${slot}`);
}

let slotUrl;
async function renderSlot() {
  $('#slot-num').textContent = slot;
  const rec = (await db.listStates(rom.id).catch(() => [])).find((s) => s.slot === slot);
  slotUrl = rec ? rec.thumbUrl : null;
  $('#slot-thumb').innerHTML = slotUrl ? `<img src="${slotUrl}" alt="">` : `<span>${rec ? 'Saved' : 'Empty slot'}</span>`;
  $('#slot-info').textContent = rec ? `Slot ${slot} · saved ${timeAgo(rec.createdAt)}` : `Slot ${slot} · empty`;
}

// ---------------------------------------------------------------- pause menu

const menuItems = () => [...document.querySelectorAll('#pause-items button')];

async function openMenu() {
  if (!started || menuOpen || exiting) return;
  menuOpen = true;
  setFastForward(false);
  menuSnap = await screenshot();
  emu.pause();
  $('#pause').hidden = false;
  $('#pause-foot').innerHTML = pad.pads().length
    ? '<span><kbd class="pad">A</kbd>Select</span><span><kbd class="pad">B</kbd>Resume</span><span><kbd class="pad">◀ ▶</kbd>Change slot</span>'
    : '<span><kbd>Enter</kbd>Select</span><span><kbd>Esc</kbd>Resume</span><span><kbd>← →</kbd>Change slot</span>';
  renderSlot();
  menuItems()[0].focus();
}

function closeMenu() {
  if (!menuOpen) return;
  menuOpen = false;
  $('#pause').hidden = true;
  emu.play();
  focusGame();
}

function moveMenu(dir) {
  const items = menuItems();
  const i = items.indexOf(document.activeElement);
  if (dir === 'up' || dir === 'down') {
    const next = items[(Math.max(i, 0) + (dir === 'up' ? -1 : 1) + items.length) % items.length];
    next.focus();
  } else if (document.activeElement && document.activeElement.dataset.act === 'slot') {
    setSlot(slot + (dir === 'left' ? -1 : 1));
  }
}

function runMenuAction(act) {
  switch (act) {
    case 'resume': closeMenu(); break;
    case 'save': saveState(); break;
    case 'load': loadState(); break;
    case 'slot': setSlot(slot + 1); break;
    case 'reset': emu.gameManager.restart(); closeMenu(); toast('Game reset'); break;
    case 'fullscreen': toggleFullscreen(); break;
    case 'exit': exitToLibrary(); break;
  }
}

document.querySelector('#pause-items').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.act === 'slot') {
    const arrow = e.target.closest('i');
    if (arrow) return setSlot(slot + (arrow.textContent === '‹' ? -1 : 1));
  }
  runMenuAction(btn.dataset.act);
});

// ---------------------------------------------------------------- actions

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => toast('Fullscreen was blocked', { kind: 'error' }));
}

function setFastForward(on) {
  if (!started || on === ffOn) return;
  ffOn = on;
  try { emu.gameManager.toggleFastForward(on ? 1 : 0); } catch {}
}

function flushSaves() {
  try { emu.gameManager.saveSaveFiles(); } catch {}
  return new Promise((resolve) => {
    try {
      emu.gameManager.FS.syncfs(false, () => resolve());
      setTimeout(resolve, 1500);
    } catch { resolve(); }
  });
}

async function recordSession() {
  const seconds = Math.round((Date.now() - sessionStart) / 1000);
  sessionStart = Date.now();
  await db.recordSession(rom.id, seconds, false);
}

async function exitToLibrary() {
  if (exiting) return;
  exiting = true;
  if (started) {
    toast('Saving…', { time: 5000 });
    try {
      const snap = menuOpen ? menuSnap : await screenshot();
      if (!menuOpen) emu.pause();
      const data = emu.gameManager.getState();
      await db.putState(rom.id, 'auto', data, snap);
      if (snap) await db.putSnap(rom.id, snap);
    } catch (err) {
      console.warn('Auto save failed', err);
    }
    clearInterval(batteryTimer);
    await syncBattery();
    await recordSession().catch(() => {});
    await flushSaves();
  }
  if (embedded) window.parent.postMessage({ type: 'cartridge:exit', id: romId }, location.origin);
  else location.href = 'index.html';
}

$('#error-back').onclick = () => {
  if (embedded) window.parent.postMessage({ type: 'cartridge:exit', id: romId }, location.origin);
  else location.href = 'index.html';
};

// Closing the tab mid-game: keep the battery save at least.
window.addEventListener('pagehide', () => {
  if (started && !exiting) {
    try { emu.gameManager.saveSaveFiles(); } catch {}
  }
});

// ---------------------------------------------------------------- keyboard

window.addEventListener('keydown', (e) => {
  if (!started || exiting) return;

  if (menuOpen) {
    e.preventDefault();
    e.stopPropagation();
    const dirs = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
    if (dirs[e.key]) moveMenu(dirs[e.key]);
    else if (e.key === 'Enter' || e.key === ' ') runMenuAction(document.activeElement && document.activeElement.dataset.act);
    else if (e.key === 'Escape' || e.key === 'Backspace') closeMenu();
    return;
  }

  const action = HOTKEY_CODES[e.key];
  if (!action) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.repeat) return;
  switch (action) {
    case 'menu': openMenu(); break;
    case 'save': saveState(); break;
    case 'load': loadState(); break;
    case 'slot': setSlot(slot + 1); break;
    case 'fullscreen': toggleFullscreen(); break;
    case 'ff': setFastForward(true); break;
  }
}, true);

window.addEventListener('keyup', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    e.stopPropagation();
    setFastForward(false);
  }
}, true);

// ---------------------------------------------------------------- controller

const rtBound = () => getBindings(sys.scheme).some((b) => b.pad === 'RIGHT_BOTTOM_SHOULDER');

pad.on('down', (btn) => {
  if (!started || exiting) return;

  if (menuOpen) {
    if (btn === BTN.A) runMenuAction(document.activeElement && document.activeElement.dataset.act);
    else if (btn === BTN.B || btn === BTN.MENU || btn === BTN.GUIDE) closeMenu();
    return;
  }

  if (btn === BTN.GUIDE) return openMenu();
  if (btn === BTN.RT && !rtBound()) return setFastForward(true);

  if (pad.isDown(BTN.VIEW)) {
    switch (btn) {
      case BTN.MENU: openMenu(); break;
      case BTN.RB: saveState(); break;
      case BTN.LB: loadState(); break;
      case BTN.Y: setSlot(slot + 1); break;
      case BTN.B: exitToLibrary(); break;
      case BTN.LS: toggleFullscreen(); break;
    }
  }
});

pad.on('up', (btn) => {
  if (btn === BTN.RT) setFastForward(false);
});

pad.on('nav', (dir) => {
  if (menuOpen) moveMenu(dir);
});

pad.on('connection', (pads) => {
  if (started && pads.length) toast(`Controller connected`);
});

// Game Boy has no analog stick, so let the left stick drive the D-pad too
// (unless the user bound the stick to something themselves).
const stickHeld = { 4: false, 5: false, 6: false, 7: false };
function stickToDpad() {
  if (!started || menuOpen || sys.scheme === 'n64') return;
  if (getBindingsCached().some((b) => b.pad && b.pad.startsWith('LEFT_STICK_'))) return;
  const x = pad.axis(0), y = pad.axis(1);
  const want = { 4: y < 0, 5: y > 0, 6: x < 0, 7: x > 0 };
  for (const id of [4, 5, 6, 7]) {
    if (want[id] !== stickHeld[id]) {
      stickHeld[id] = want[id];
      emu.gameManager.simulateInput(0, id, want[id] ? 1 : 0);
    }
  }
}
let bindingsCache;
const getBindingsCached = () => bindingsCache || (bindingsCache = getBindings(sys.scheme));
setInterval(stickToDpad, 16);

// ---------------------------------------------------------------- toasts

function toast(message, { kind = '', time = 2200 } = {}) {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  $('#toasts').append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 250); }, time);
}

boot();
