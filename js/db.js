// Library storage for the web edition: everything lives in this browser's
// IndexedDB (ROM files, metadata, battery saves, save states, screenshots).
// Each browser keeps its own library; nothing is uploaded anywhere.

import { detectSystem } from './systems.js';

const DB_NAME = 'nrp-web';
const DB_VERSION = 1;

let dbPromise;
function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('roms', { keyPath: 'id' });      // metadata
        d.createObjectStore('romData');                       // id -> Blob
        d.createObjectStore('battery');                       // id -> Uint8Array
        d.createObjectStore('snaps');                         // id -> Blob
        d.createObjectStore('states');                        // `${id}:${slot}` -> { romId, slot, createdAt, size, data, thumb }
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    // Ask the browser not to evict the library when disk space runs low.
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }
  return dbPromise;
}

const req = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

async function store(name, mode = 'readonly') {
  return (await open()).transaction(name, mode).objectStore(name);
}
const get = async (name, key) => req((await store(name)).get(key));
const put = async (name, value, key) => req((await store(name, 'readwrite')).put(value, key));
const del = async (name, key) => req((await store(name, 'readwrite')).delete(key));

// Object URLs for images, revoked when replaced.
const urls = new Map();
function urlFor(key, blob) {
  if (urls.has(key)) URL.revokeObjectURL(urls.get(key));
  if (!blob) { urls.delete(key); return null; }
  const u = URL.createObjectURL(blob);
  urls.set(key, u);
  return u;
}

// Snapshot URLs, rebuilt only when a game's snapshot changes.
const snapCache = new Map();  // id -> { version, url }

export async function listRoms() {
  const roms = await req((await store('roms')).getAll());
  for (const rom of roms) {
    if (!rom.snapVersion) continue;
    const cached = snapCache.get(rom.id);
    if (!cached || cached.version !== rom.snapVersion) {
      const blob = await get('snaps', rom.id).catch(() => null);
      snapCache.set(rom.id, { version: rom.snapVersion, url: urlFor(`snap:${rom.id}`, blob) });
    }
    rom._snap = snapCache.get(rom.id).url;
  }
  return roms;
}

export const getRom = (id) => get('roms', id).then((r) => r || null);
export const getRomData = (id) => get('romData', id).then((b) => b || null);

function parseTitle(fileName) {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const tags = [...base.matchAll(/[(\[]([^)\]]+)[)\]]/g)].map((m) => m[1].trim());
  const title = base.replace(/\s*[(\[][^)\]]*[)\]]/g, '').replace(/\s+/g, ' ').trim() || base;
  return { title, tags };
}

async function hashId(blob) {
  const digest = await crypto.subtle.digest('SHA-1', await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

// Stores a ROM in this browser. Resolves { status: 'added' | 'duplicate', rom }.
export async function uploadRom(file, onProgress) {
  const found = await detectSystem(file);
  if (!found) {
    const err = new Error('unsupported');
    err.code = 'unsupported';
    throw err;
  }
  const id = await hashId(file);
  const existing = await getRom(id);
  if (existing) return { status: 'duplicate', rom: existing };
  const { title, tags } = parseTitle(found.romName);
  const rom = {
    id, title, tags, system: found.system, fileName: file.name, romName: found.romName,
    size: file.size, addedAt: Date.now(), lastPlayed: 0, playCount: 0, playTime: 0,
    favorite: false, autoStateAt: 0, snapVersion: 0,
  };
  // Store a plain Blob copy: File handles from a picker can go stale.
  await put('romData', new Blob([await file.arrayBuffer()]), id);
  await put('roms', rom);
  if (onProgress) onProgress(1);
  return { status: 'added', rom };
}

async function patchRom(id, fn) {
  const rom = await getRom(id);
  if (!rom) return null;
  fn(rom);
  delete rom._snap;
  await put('roms', rom);
  return rom;
}

export async function updateRom(id, patch) {
  return patchRom(id, (rom) => {
    for (const key of ['title', 'favorite', 'system', 'tags']) if (key in patch) rom[key] = patch[key];
  });
}

// Adds play time; `start` also counts a new play session.
export async function recordSession(id, seconds, start = false) {
  return patchRom(id, (rom) => {
    rom.playTime = (rom.playTime || 0) + Math.max(0, seconds || 0);
    rom.lastPlayed = Date.now();
    if (start) rom.playCount = (rom.playCount || 0) + 1;
  });
}

export async function deleteRom(id) {
  for (const s of await listStates(id)) await deleteState(id, s.slot);
  await del('romData', id);
  await del('battery', id);
  await del('snaps', id);
  await del('roms', id);
}

export async function putSnap(id, blob) {
  await put('snaps', blob, id);
  await patchRom(id, (rom) => { rom.snapVersion = Date.now(); });
}

export const snapUrl = (rom) => rom._snap || null;

// In-game (battery) save. Returns Uint8Array or null.
export async function getBattery(id) {
  const b = await get('battery', id);
  return b ? new Uint8Array(b) : null;
}

export async function putBattery(id, bytes) {
  await put('battery', new Uint8Array(bytes), id);
}

export async function putState(romId, slot, data, thumb) {
  const createdAt = Date.now();
  const copy = new Uint8Array(data);
  await put('states', { romId, slot, createdAt, size: copy.length, data: copy, thumb: thumb || null }, `${romId}:${slot}`);
  if (slot === 'auto') await patchRom(romId, (rom) => { rom.autoStateAt = createdAt; });
}

// Returns { data: Uint8Array } or null.
export async function getState(romId, slot) {
  const s = await get('states', `${romId}:${slot}`);
  return s ? { data: s.data } : null;
}

// [{ slot, createdAt, size, thumbUrl }]
export async function listStates(romId) {
  const range = IDBKeyRange.bound(`${romId}:`, `${romId}:\uffff`);
  const all = await req((await store('states')).getAll(range));
  return all.map((s) => ({
    slot: s.slot, createdAt: s.createdAt, size: s.size,
    thumbUrl: urlFor(`state:${romId}:${s.slot}`, s.thumb),
  }));
}

export async function deleteState(romId, slot) {
  await del('states', `${romId}:${slot}`);
  urlFor(`state:${romId}:${slot}`, null);
  if (slot === 'auto') await patchRom(romId, (rom) => { rom.autoStateAt = 0; });
}

// ---------------------------------------------------------------- backup

const toB64 = async (blob) => {
  if (!blob) return null;
  const bytes = new Uint8Array(blob instanceof Blob ? await blob.arrayBuffer() : blob);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s) => (s ? Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) : null);

// Everything except the ROM files themselves: titles, favorites, play stats,
// in-game saves and save states, so progress can move to another device.
export async function exportSaves() {
  const d = await open();
  const all = (name) => req(d.transaction(name).objectStore(name).getAll());
  const roms = await all('roms');
  const states = await all('states');
  const out = {
    app: 'nintendo-rom-player-web', version: 1, exportedAt: Date.now(),
    roms: roms.map(({ _snap, ...r }) => r), battery: {}, states: [],
  };
  for (const r of roms) {
    const b = await get('battery', r.id);
    if (b) out.battery[r.id] = await toB64(b);
  }
  for (const s of states) out.states.push({ ...s, data: await toB64(s.data), thumb: await toB64(s.thumb) });
  return new Blob([JSON.stringify(out)], { type: 'application/json' });
}

// Restores saves for games already added in this browser (matched by ROM
// content, so file names don't matter). Returns { games, missing }.
export async function importSaves(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { data = null; }
  if (!data || data.app !== 'nintendo-rom-player-web') throw new Error('That file is not a Nintendo ROM Player backup');
  let games = 0, missing = 0;
  for (const meta of data.roms) {
    if (!(await getRom(meta.id))) { missing++; continue; }
    games++;
    await patchRom(meta.id, (r) => {
      r.title = meta.title;
      r.favorite = meta.favorite;
      r.playTime = Math.max(r.playTime || 0, meta.playTime || 0);
      r.playCount = Math.max(r.playCount || 0, meta.playCount || 0);
      r.lastPlayed = Math.max(r.lastPlayed || 0, meta.lastPlayed || 0);
      r.autoStateAt = Math.max(r.autoStateAt || 0, meta.autoStateAt || 0);
    });
    if (data.battery[meta.id]) await putBattery(meta.id, fromB64(data.battery[meta.id]));
    for (const s of data.states.filter((x) => x.romId === meta.id)) {
      const thumb = s.thumb ? new Blob([fromB64(s.thumb)], { type: 'image/png' }) : null;
      await put('states', { ...s, data: fromB64(s.data), thumb }, `${s.romId}:${s.slot}`);
    }
  }
  return { games, missing };
}
