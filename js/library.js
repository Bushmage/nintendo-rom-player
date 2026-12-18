import * as db from './db.js';
import { SYSTEMS, ACCEPT, extOf, boxArtUrl, formatBytes, formatPlayTime, timeAgo } from './systems.js';
import {
  SCHEMES, HOTKEYS, getBindings, setBinding, resetBindings, padName, keyName,
  RESERVED_KEYCODES, getSettings, setSetting,
} from './controls.js';
import { GamepadInput, BTN, controllerName } from './gamepad.js';

const ACCEPTED_EXTS = ACCEPT.split(',').map((e) => e.slice(1));

const $ = (sel, root = document) => root.querySelector(sel);

const els = {
  grid: $('#grid'), empty: $('#empty'), noResults: $('#no-results'), tabs: $('#tabs'),
  search: $('#search'), sort: $('#sort'), fileInput: $('#file-input'), drop: $('#drop-overlay'),
  padStatus: $('#pad-status'), hints: $('#hints'), storage: $('#storage'), toasts: $('#toasts'),
  details: $('#details'), controls: $('#controls'), confirm: $('#confirm'), capture: $('#capture'),
  playerHost: $('#player-host'),
};

const state = {
  roms: [],
  tab: 'all',
  query: '',
  sort: localStorage.getItem('cartridge.sort') || 'recent',
  focus: 0,
  visible: [],
  detailsId: null,
  scheme: 'gb',
  playing: false,
  lastPlayedId: null,
};

const pad = new GamepadInput();

// ---------------------------------------------------------------- library

async function refresh() {
  try {
    state.roms = await db.listRoms();
    setOffline(false);
  } catch (err) {
    console.error(err);
    setOffline(true, err);
  }
  render();
  updateStorage();
}

// Shown when this browser's storage can't be opened (for example in some
// private-browsing windows).
function setOffline(offline) {
  const banner = $('#offline');
  banner.hidden = !offline;
  if (!offline) return;
  $('#offline-text').textContent = "This browser won't let the player store games. Private or incognito windows often block it; open the page in a normal window.";
}

function filtered() {
  const q = state.query.trim().toLowerCase();
  let list = state.roms.filter((r) => {
    if (state.tab === 'fav' && !r.favorite) return false;
    if (state.tab === 'recent' && !r.lastPlayed) return false;
    if (SYSTEMS[state.tab] && r.system !== state.tab) return false;
    if (q && !`${r.title} ${r.fileName} ${SYSTEMS[r.system].name}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const byName = (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
  const sorters = {
    name: byName,
    added: (a, b) => b.addedAt - a.addedAt,
    playtime: (a, b) => (b.playTime || 0) - (a.playTime || 0) || byName(a, b),
    recent: (a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || b.addedAt - a.addedAt,
  };
  list.sort(state.tab === 'recent' ? sorters.recent : sorters[state.sort]);
  if (state.tab === 'recent') list = list.slice(0, 24);
  return list;
}

function renderTabs() {
  const count = (fn) => state.roms.filter(fn).length;
  const tabs = [
    { id: 'all', label: 'All', n: state.roms.length },
    { id: 'recent', label: 'Recent', n: count((r) => r.lastPlayed) },
    { id: 'fav', label: 'Favorites', n: count((r) => r.favorite) },
    ...Object.values(SYSTEMS).map((s) => ({ id: s.id, label: s.short, title: s.name, n: count((r) => r.system === s.id), color: s.color })),
  ];
  els.tabs.replaceChildren(...tabs.map((t) => {
    const b = document.createElement('button');
    b.className = 'tab' + (state.tab === t.id ? ' active' : '');
    b.setAttribute('role', 'tab');
    b.dataset.tab = t.id;
    if (t.title) b.title = t.title;
    if (t.color) b.style.setProperty('--sys', t.color);
    b.innerHTML = `<span>${t.label}</span><span class="count">${t.n}</span>`;
    b.onclick = () => setTab(t.id);
    return b;
  }));
}

function setTab(id) {
  state.tab = id;
  state.focus = 0;
  render();
}

function cycleTab(delta) {
  const ids = [...els.tabs.children].map((b) => b.dataset.tab);
  const i = (ids.indexOf(state.tab) + delta + ids.length) % ids.length;
  setTab(ids[i]);
}

function render() {
  renderTabs();
  state.visible = filtered();
  els.empty.hidden = state.roms.length > 0;
  els.noResults.hidden = !(state.roms.length > 0 && state.visible.length === 0);
  els.grid.replaceChildren(...state.visible.map(cardFor));
  state.focus = Math.min(state.focus, Math.max(0, state.visible.length - 1));
  applyFocus(false);
  renderHints();
}

function coverFor(rom, { large = false } = {}) {
  const sys = SYSTEMS[rom.system];
  const wrap = document.createElement('div');
  wrap.className = 'cover-art';
  const placeholder = () => {
    wrap.replaceChildren();
    wrap.classList.add('placeholder');
    wrap.innerHTML = `<div class="ph-cart"><span class="ph-label">${escapeHtml(rom.title)}</span><span class="ph-sys">${sys.short}</span></div>`;
  };
  const snapUrl = () => db.snapUrl(rom);
  const showImage = (src, kind, onFail) => {
    const bg = new Image();
    const img = new Image();
    bg.className = 'cover-bg';
    img.className = `cover-img ${kind}`;
    bg.alt = '';
    img.alt = '';
    img.loading = bg.loading = large ? 'eager' : 'lazy';
    img.onerror = onFail;
    img.src = bg.src = src;
    wrap.replaceChildren(bg, img);
  };
  const fallbackToSnap = () => {
    const s = snapUrl();
    if (s) showImage(s, 'snap', placeholder);
    else placeholder();
  };
  // Show the snapshot/placeholder right away and swap in box art once it loads.
  fallbackToSnap();
  const art = getSettings().boxArt ? boxArtUrl(rom.system, rom.romName || rom.fileName) : null;
  if (art) {
    const probe = new Image();
    probe.onload = () => {
      wrap.classList.remove('placeholder');
      showImage(art, 'box', fallbackToSnap);
    };
    probe.src = art;
  }
  return wrap;
}

function cardFor(rom, index) {
  const sys = SYSTEMS[rom.system];
  const card = document.createElement('article');
  card.className = 'card';
  card.setAttribute('role', 'listitem');
  card.tabIndex = -1;
  card.dataset.id = rom.id;
  card.style.setProperty('--sys', sys.color);

  const cover = document.createElement('div');
  cover.className = 'cover';
  cover.append(coverFor(rom));
  cover.insertAdjacentHTML('beforeend', `
    <span class="badge">${sys.short}</span>
    <button class="fav ${rom.favorite ? 'on' : ''}" title="Favorite (Y)" aria-label="Favorite">${starSvg()}</button>
    <div class="cover-actions">
      <button class="btn primary sm" data-act="play">${playSvg()}Play</button>
      ${rom.autoStateAt ? '<button class="btn sm" data-act="resume">Resume</button>' : ''}
    </div>`);
  card.append(cover);

  const meta = [rom.tags && rom.tags[0], rom.lastPlayed ? timeAgo(rom.lastPlayed) : 'New'].filter(Boolean).join(' · ');
  card.insertAdjacentHTML('beforeend', `
    <div class="card-body">
      <div class="card-text">
        <h3 class="card-title" title="${escapeHtml(rom.title)}">${escapeHtml(rom.title)}</h3>
        <p class="card-sub">${escapeHtml(meta)}</p>
      </div>
      <button class="more" title="Details (Menu)" aria-label="Details">⋯</button>
    </div>`);

  card.addEventListener('click', (e) => {
    state.focus = index;
    applyFocus(false);
    const act = e.target.closest('[data-act]');
    if (act) return launch(rom.id, act.dataset.act === 'resume');
    if (e.target.closest('.fav')) return toggleFavorite(rom.id);
    if (e.target.closest('.more')) return openDetails(rom.id);
  });
  card.addEventListener('dblclick', (e) => {
    if (!e.target.closest('button')) launch(rom.id, false);
  });
  return card;
}

function applyFocus(scroll = true) {
  const cards = els.grid.children;
  [...cards].forEach((c, i) => c.classList.toggle('focused', i === state.focus));
  const el = cards[state.focus];
  if (el && scroll) {
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function columns() {
  const cards = els.grid.children;
  if (cards.length < 2) return 1;
  const top = cards[0].offsetTop;
  let n = 0;
  while (n < cards.length && cards[n].offsetTop === top) n++;
  return n;
}

function moveFocus(dir) {
  const n = state.visible.length;
  if (!n) return;
  const cols = columns();
  const delta = { left: -1, right: 1, up: -cols, down: cols }[dir];
  const next = state.focus + delta;
  if (next < 0 || next >= n) {
    if (dir === 'down' && Math.floor(state.focus / cols) < Math.floor((n - 1) / cols)) state.focus = n - 1;
    else return;
  } else {
    state.focus = next;
  }
  applyFocus();
}

const focusedRom = () => state.visible[state.focus];

async function toggleFavorite(id) {
  const rom = state.roms.find((r) => r.id === id);
  if (!rom) return;
  await db.updateRom(id, { favorite: !rom.favorite });
  toast(rom.favorite ? `Removed ${rom.title} from favorites` : `Added ${rom.title} to favorites`);
  await refresh();
}

// ---------------------------------------------------------------- adding ROMs

// Files are copied into this browser's storage. Nothing is uploaded.
async function addFiles(files) {
  files = files.filter((f) => f.size > 0 && ACCEPTED_EXTS.includes(extOf(f.name)));
  if (!files.length) {
    toast('No supported game files found', { kind: 'error' });
    return;
  }
  const progress = toast(`Adding ${files.length} file${files.length > 1 ? 's' : ''}…`, { sticky: true });
  let added = 0, dupes = 0;
  const skipped = [];

  for (const [i, file] of files.entries()) {
    const label = `Adding ${i + 1} of ${files.length}: ${file.name}`;
    progress.text(label);
    try {
      const { status } = await db.uploadRom(file, (p) => {
        if (file.size > 8 << 20) progress.text(`${label} — ${Math.round(p * 100)}%`);
      });
      if (status === 'duplicate') dupes++;
      else added++;
    } catch (err) {
      if (err.code !== 'unsupported') console.error(err);
      skipped.push(file.name);
    }
  }
  progress.close();

  const parts = [];
  if (added) parts.push(`Added ${added} game${added > 1 ? 's' : ''}`);
  if (dupes) parts.push(`${dupes} already in library`);
  if (skipped.length) parts.push(`${skipped.length} not recognized`);
  toast(parts.join(' · ') || 'Nothing added', { kind: skipped.length && !added ? 'error' : '' });
  if (skipped.length) console.info('Skipped files:', skipped);
  await refresh();
}

// Recursively collect files from a drop, including dropped folders.
async function filesFromDrop(dt) {
  const items = [...(dt.items || [])].map((it) => it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
  if (!items.length) return [...dt.files];
  const out = [];
  const walk = async (entry) => {
    if (entry.isFile) {
      out.push(await new Promise((res, rej) => entry.file(res, rej)));
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      let batch;
      do {
        batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        for (const e of batch) await walk(e);
      } while (batch.length);
    }
  };
  for (const e of items) await walk(e);
  return out;
}

// ---------------------------------------------------------------- player

function launch(id, resume) {
  const rom = state.roms.find((r) => r.id === id);
  if (!rom || state.playing) return;
  const wantResume = resume || (getSettings().autoResume && rom.autoStateAt);
  closeDialogs();
  state.lastPlayedId = id;
  state.playing = true;
  pad.enabled = false;
  document.body.classList.add('playing');
  const frame = document.createElement('iframe');
  frame.title = rom.title;
  frame.allow = 'autoplay; fullscreen; gamepad';
  frame.allowFullscreen = true;
  frame.src = `player.html?id=${encodeURIComponent(id)}${wantResume ? '&resume=1' : ''}`;
  frame.addEventListener('load', () => { frame.focus(); frame.contentWindow.focus(); });
  els.playerHost.replaceChildren(frame);
  els.playerHost.hidden = false;
}

async function closePlayer() {
  els.playerHost.hidden = true;
  els.playerHost.replaceChildren();
  document.body.classList.remove('playing');
  state.playing = false;
  await refresh();
  // Put focus back on the game that was just played.
  state.focus = Math.max(0, state.visible.findIndex((r) => r.id === state.lastPlayedId));
  applyFocus();
  window.focus();
  // Ignore buttons still held from the in-game exit combo.
  setTimeout(() => { pad.enabled = true; }, 250);
}

window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || !e.data) return;
  if (e.data.type === 'cartridge:exit') closePlayer();
});

// ---------------------------------------------------------------- details dialog

async function openDetails(id) {
  const rom = state.roms.find((r) => r.id === id);
  if (!rom) return;
  state.detailsId = id;
  const d = els.details;
  $('#details-cover', d).replaceChildren(coverFor(rom, { large: true }));
  $('#details-cover', d).style.setProperty('--sys', SYSTEMS[rom.system].color);
  $('#details-title', d).value = rom.title;
  $('#details-system', d).innerHTML = Object.values(SYSTEMS)
    .map((s) => `<option value="${s.id}" ${s.id === rom.system ? 'selected' : ''}>${s.name}</option>`).join('');
  $('#details-stats', d).innerHTML = [
    ['File', escapeHtml(rom.fileName)],
    ['Size', formatBytes(rom.size)],
    ['Added', new Date(rom.addedAt).toLocaleDateString()],
    ['Last played', timeAgo(rom.lastPlayed)],
    ['Play time', formatPlayTime(rom.playTime)],
    ['Sessions', rom.playCount || 0],
  ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('#details-resume', d).hidden = !rom.autoStateAt;
  await renderStates(rom);
  if (!d.open) d.showModal();
  $('#details-play', d).focus();
}

async function renderStates(rom) {
  const wrap = $('#details-states');
  const states =(await db.listStates(rom.id)).sort((a, b) => String(a.slot).localeCompare(String(b.slot)));
  if (!states.length) {
    wrap.innerHTML = '<p class="muted">No save states yet. In game, press F2 or View + RB to save one. Battery saves are kept automatically.</p>';
    return;
  }
  wrap.replaceChildren(...states.map((s) => {
    const el = document.createElement('div');
    el.className = 'state';
    const thumb = s.thumbUrl ? `<img src="${s.thumbUrl}" alt="">` : '';
    el.innerHTML = `
      <div class="state-thumb">${thumb}</div>
      <div class="state-meta"><strong>${s.slot === 'auto' ? 'Auto save' : `Slot ${s.slot}`}</strong>
      <span>${timeAgo(s.createdAt)} · ${formatBytes(s.size)}</span></div>
      <button type="button" class="btn ghost sm" data-del>Delete</button>`;
    $('[data-del]', el).onclick = async () => {
      await db.deleteState(rom.id, s.slot);
      await refresh();
      const fresh = state.roms.find((r) => r.id === rom.id);
      $('#details-resume').hidden = !fresh.autoStateAt;
      renderStates(fresh);
    };
    return el;
  }));
}

function bindDetails() {
  const d = els.details;
  const save = async (patch) => {
    if (!state.detailsId) return;
    await db.updateRom(state.detailsId, patch);
    await refresh();
  };
  $('#details-title', d).addEventListener('change', (e) => {
    const v = e.target.value.trim();
    if (v) save({ title: v });
  });
  $('#details-system', d).addEventListener('change', (e) => save({ system: e.target.value }));
  $('#details-play', d).onclick = () => launch(state.detailsId, false);
  $('#details-resume', d).onclick = () => launch(state.detailsId, true);
  $('#details-delete', d).onclick = async () => {
    const rom = state.roms.find((r) => r.id === state.detailsId);
    const ok = await confirmDialog(`Remove “${rom.title}”?`,
      `${rom.fileName} will be removed from this browser, along with its save states and in-game saves. The file on your computer isn't touched.`, 'Remove');
    if (!ok) return;
    try {
      await db.deleteRom(rom.id);
    } catch (err) {
      toast(`Couldn't remove it: ${err.message}`, { kind: 'error' });
      return;
    }
    d.close();
    toast(`Removed ${rom.title}`);
    await refresh();
  };
  d.addEventListener('close', () => { state.detailsId = null; });
}

let pendingConfirm = null;

function confirmDialog(title, body, okLabel) {
  const d = els.confirm;
  // An earlier prompt that never got an answer must not act later.
  if (pendingConfirm) pendingConfirm(false);
  $('#confirm-title', d).textContent = title;
  $('#confirm-body', d).textContent = body;
  $('#confirm-ok', d).textContent = okLabel;
  d.returnValue = '';
  if (!d.open) d.showModal();
  $('#confirm-ok', d).focus();
  const form = $('form', d);
  return new Promise((resolve) => {
    const finish = (ok) => {
      form.removeEventListener('submit', onSubmit);
      d.removeEventListener('close', onClose);
      if (pendingConfirm === finish) pendingConfirm = null;
      resolve(ok);
    };
    // The button press decides right away; Chromium can hold back the
    // dialog's close event while the page isn't being drawn.
    const onSubmit = (e) => finish(!!e.submitter && e.submitter.value === 'ok');
    const onClose = () => finish(d.returnValue === 'ok');
    pendingConfirm = finish;
    form.addEventListener('submit', onSubmit);
    d.addEventListener('close', onClose);
  });
}

// ---------------------------------------------------------------- controls dialog

function openControls() {
  renderSchemeTabs();
  renderBindings();
  const s = getSettings();
  $('#set-boxart').checked = s.boxArt;
  $('#set-autoresume').checked = s.autoResume;
  renderLibraryPanel();
  els.controls.showModal();
}

async function renderLibraryPanel() {
  let usage = '';
  try {
    const est = await navigator.storage.estimate();
    usage = ` Using ${formatBytes(est.usage || 0)} of this browser's storage.`;
  } catch {}
  $('#library-summary').textContent = `Games and saves are kept in this browser on this device only.${usage}`;
}

function renderSchemeTabs() {
  $('#scheme-tabs').replaceChildren(...Object.entries(SCHEMES).map(([id, sc]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tab' + (state.scheme === id ? ' active' : '');
    b.textContent = sc.name;
    b.onclick = () => { state.scheme = id; renderSchemeTabs(); renderBindings(); };
    return b;
  }));
}

function renderBindings() {
  const body = $('#bindings-body');
  $('#hotkeys-body').innerHTML = HOTKEYS.map((h) =>
    `<tr><td>${h.label}</td><td><kbd>${h.key}</kbd></td><td><kbd>${h.pad}</kbd></td></tr>`).join('');
  body.replaceChildren(...getBindings(state.scheme).map((b) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${b.label}</td>
      <td><button type="button" class="bind" data-kind="key">${keyName(b.key)}</button></td>
      <td><button type="button" class="bind" data-kind="pad">${padName(b.pad)}</button></td>`;
    tr.querySelectorAll('.bind').forEach((btn) => {
      btn.onclick = () => captureFor(b, btn.dataset.kind);
    });
    return tr;
  }));
}

async function captureFor(binding, kind) {
  const overlay = els.capture;
  $('#capture-text').textContent = kind === 'key'
    ? `Press a key for ${binding.label}`
    : `Press a controller button or move a stick for ${binding.label}`;
  overlay.hidden = false;

  const result = await new Promise((resolve) => {
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') return finish(undefined);
      if (e.key === 'Delete') return finish(null);
      if (kind !== 'key') return;
      if (RESERVED_KEYCODES.includes(e.keyCode)) {
        toast(`${keyName(e.keyCode)} is reserved for a player hotkey`, { kind: 'error' });
        return;
      }
      finish(e.keyCode);
    };
    const finish = (v) => {
      window.removeEventListener('keydown', onKey, true);
      pad.cancelCapture();
      resolve(v);
    };
    window.addEventListener('keydown', onKey, true);
    if (kind === 'pad') pad.captureBinding().then((label) => { if (label) finish(label); });
  });

  overlay.hidden = true;
  if (result === undefined) return;
  setBinding(state.scheme, binding.id, kind, result);
  renderBindings();
}

function bindControls() {
  $('#bindings-reset').onclick = () => {
    resetBindings(state.scheme);
    renderBindings();
    toast(`${SCHEMES[state.scheme].name} controls reset`);
  };
  $('#set-boxart').onchange = (e) => { setSetting('boxArt', e.target.checked); render(); };
  $('#set-autoresume').onchange = (e) => setSetting('autoResume', e.target.checked);

  $('#backup-export').onclick = async () => {
    try {
      const blob = await db.exportSaves();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `nintendo-rom-player-saves-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (err) {
      console.error(err);
      toast("Couldn't export saves", { kind: 'error' });
    }
  };
  const backupInput = $('#backup-file');
  $('#backup-import').onclick = () => backupInput.click();
  backupInput.onchange = async () => {
    const file = backupInput.files[0];
    backupInput.value = '';
    if (!file) return;
    try {
      const { games, missing } = await db.importSaves(file);
      toast(`Restored saves for ${games} game${games === 1 ? '' : 's'}`
        + (missing ? ` · ${missing} not in this browser yet (add the ROM, then import again)` : ''));
      await refresh();
    } catch (err) {
      toast(err.message || "Couldn't import that file", { kind: 'error' });
    }
  };
}

// ---------------------------------------------------------------- status bar

function renderHints() {
  const padConnected = pad.pads().length > 0;
  const hints = padConnected
    ? [['A', 'Play'], ['X', 'Resume'], ['Y', 'Favorite'], ['☰', 'Details'], ['LB RB', 'Filter'], ['⧉', 'Settings']]
    : [['Enter', 'Play'], ['R', 'Resume'], ['F', 'Favorite'], ['I', 'Details'], ['[ ]', 'Filter'], ['/', 'Search']];
  els.hints.innerHTML = hints.map(([k, v]) => `<span><kbd class="${padConnected ? 'pad' : ''}">${k}</kbd>${v}</span>`).join('');
}

function updatePadStatus(pads) {
  const p = pads[0];
  els.padStatus.classList.toggle('on', !!p);
  $('.label', els.padStatus).textContent = p
    ? `${controllerName(p)} connected${pads.length > 1 ? ` (+${pads.length - 1})` : ''}`
    : 'No controller — press any button to connect';
  renderHints();
}

function updateStorage() {
  const total = state.roms.reduce((n, r) => n + r.size, 0);
  els.storage.textContent = `${state.roms.length} game${state.roms.length === 1 ? '' : 's'} · ${formatBytes(total)} · stored in this browser`;
}

// ---------------------------------------------------------------- input

const openDialog = () => [...document.querySelectorAll('dialog')].find((d) => d.open);

function closeDialogs() {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
}

function focusablesIn(root) {
  return [...root.querySelectorAll('button, input, select, [tabindex="0"]')]
    .filter((el) => !el.disabled && !el.hidden && el.offsetParent !== null);
}

function moveDialogFocus(dialog, dir) {
  const items = focusablesIn(dialog);
  if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  const step = dir === 'up' || dir === 'left' ? -1 : 1;
  items[(i + step + items.length) % items.length].focus();
}

pad.on('connection', updatePadStatus);
pad.on('nav', (dir) => {
  if (state.playing || !els.capture.hidden) return;
  const d = openDialog();
  if (d) return moveDialogFocus(d, dir);
  moveFocus(dir);
});
pad.on('down', (btn) => {
  if (state.playing || !els.capture.hidden) return;
  if (pad.pads().length === 1 && !els.padStatus.classList.contains('on')) updatePadStatus(pad.pads());
  const d = openDialog();
  if (d) {
    if (btn === BTN.A) {
      const el = document.activeElement;
      if (el && d.contains(el)) el.click();
    }
    if (btn === BTN.B) d.close();
    return;
  }
  const rom = focusedRom();
  switch (btn) {
    case BTN.A: if (rom) launch(rom.id, false); break;
    case BTN.X: if (rom && rom.autoStateAt) launch(rom.id, true); break;
    case BTN.Y: if (rom) toggleFavorite(rom.id); break;
    case BTN.MENU: if (rom) openDetails(rom.id); break;
    case BTN.VIEW: openControls(); break;
    case BTN.LB: cycleTab(-1); break;
    case BTN.RB: cycleTab(1); break;
    case BTN.B:
      if (state.query) { els.search.value = ''; state.query = ''; render(); }
      break;
  }
});

document.addEventListener('keydown', (e) => {
  if (state.playing || openDialog() || !els.capture.hidden) return;
  if (e.target === els.search) {
    if (e.key === 'Escape') { els.search.value = ''; state.query = ''; render(); els.search.blur(); }
    if (e.key === 'Enter' || e.key === 'ArrowDown') { els.search.blur(); applyFocus(); }
    return;
  }
  if (e.target.matches('input, select, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
  const dirs = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  const rom = focusedRom();
  if (dirs[e.key]) { e.preventDefault(); moveFocus(dirs[e.key]); return; }
  switch (e.key) {
    case 'Enter': if (rom) launch(rom.id, false); break;
    case 'r': if (rom && rom.autoStateAt) launch(rom.id, true); break;
    case 'f': if (rom) toggleFavorite(rom.id); break;
    case 'i': if (rom) openDetails(rom.id); break;
    case '[': cycleTab(-1); break;
    case ']': cycleTab(1); break;
    case '/': e.preventDefault(); els.search.focus(); break;
    case 'Delete': case 'Backspace': if (rom) openDetails(rom.id); break;
    default: return;
  }
  e.preventDefault();
});

// ---------------------------------------------------------------- misc UI

function toast(message, { sticky = false, kind = '' } = {}) {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  els.toasts.append(el);
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 250); };
  if (!sticky) setTimeout(close, 3200);
  return { close, text: (t) => { el.textContent = t; } };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const starSvg = () => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>';
const playSvg = () => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';

function init() {
  els.fileInput.accept = ACCEPT;
  els.sort.value = state.sort;
  els.sort.onchange = () => { state.sort = els.sort.value; localStorage.setItem('cartridge.sort', state.sort); render(); };
  els.search.oninput = () => { state.query = els.search.value; state.focus = 0; render(); };
  $('#btn-add').onclick = () => els.fileInput.click();
  document.querySelectorAll('[data-action="add"]').forEach((b) => { b.onclick = () => els.fileInput.click(); });
  $('#btn-controls').onclick = openControls;
  els.fileInput.onchange = () => { addFiles([...els.fileInput.files]); els.fileInput.value = ''; };

  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (state.playing || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepth++;
    els.drop.hidden = false;
  });
  window.addEventListener('dragover', (e) => { if (!state.playing) e.preventDefault(); });
  window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; els.drop.hidden = true; } });
  window.addEventListener('drop', async (e) => {
    if (state.playing) return;
    e.preventDefault();
    dragDepth = 0;
    els.drop.hidden = true;
    addFiles(await filesFromDrop(e.dataTransfer));
  });
  window.addEventListener('resize', () => applyFocus(false));

  bindDetails();
  bindControls();
  updatePadStatus(pad.pads());
  $('#offline-retry').onclick = () => refresh();
  refresh();
}

init();
