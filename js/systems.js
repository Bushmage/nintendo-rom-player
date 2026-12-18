// Supported systems, ROM file detection and display helpers.

// Every system runs in the browser through EmulatorJS.
export const SYSTEMS = {
  nes:  { id: 'nes',  name: 'Nintendo Entertainment System', short: 'NES',  core: 'nes',  scheme: 'nes',  color: '#e8a33d', thumbs: 'Nintendo - Nintendo Entertainment System' },
  snes: { id: 'snes', name: 'Super Nintendo',   short: 'SNES', core: 'snes', scheme: 'snes', color: '#a48cff', thumbs: 'Nintendo - Super Nintendo Entertainment System' },
  gb:   { id: 'gb',   name: 'Game Boy',         short: 'GB',   core: 'gb',   scheme: 'gb',   color: '#9bbc0f', thumbs: 'Nintendo - Game Boy' },
  gbc:  { id: 'gbc',  name: 'Game Boy Color',   short: 'GBC',  core: 'gb',   scheme: 'gb',   color: '#e05ad6', thumbs: 'Nintendo - Game Boy Color' },
  gba:  { id: 'gba',  name: 'Game Boy Advance', short: 'GBA',  core: 'gba',  scheme: 'gba',  color: '#4f8cff', thumbs: 'Nintendo - Game Boy Advance' },
  n64:  { id: 'n64',  name: 'Nintendo 64',      short: 'N64',  core: 'n64',  scheme: 'n64',  color: '#ff4d4d', thumbs: 'Nintendo - Nintendo 64' },
};

const EXT_TO_SYSTEM = {
  nes: 'nes', unf: 'nes', unif: 'nes',
  sfc: 'snes', smc: 'snes', swc: 'snes', fig: 'snes',
  gb: 'gb', dmg: 'gb', sgb: 'gb',
  gbc: 'gbc', cgb: 'gbc',
  gba: 'gba', agb: 'gba',
  n64: 'n64', z64: 'n64', v64: 'n64',
};

export const ACCEPT = [...Object.keys(EXT_TO_SYSTEM), 'zip'].map((e) => `.${e}`).join(',');

export function extOf(name) {
  const m = /\.([a-z0-9]+)$/i.exec(name || '');
  return m ? m[1].toLowerCase() : '';
}

// File names inside a .zip, read from its central directory.
function zipNames(buf) {
  const v = new DataView(buf);
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (v.getUint32(i, true) !== 0x06054b50) continue;
    const count = v.getUint16(i + 10, true);
    let p = v.getUint32(i + 16, true);
    const names = [];
    for (let n = 0; n < count && p + 46 <= buf.byteLength && v.getUint32(p, true) === 0x02014b50; n++) {
      const len = v.getUint16(p + 28, true);
      names.push(new TextDecoder().decode(new Uint8Array(buf, p + 46, len)));
      p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return names;
  }
  return [];
}

// { system, romName } for a supported ROM file, else null.
export async function detectSystem(file) {
  const ext = extOf(file.name);
  if (ext === 'zip') {
    for (const name of zipNames(await file.arrayBuffer())) {
      const sys = EXT_TO_SYSTEM[extOf(name)];
      if (sys) return { system: sys, romName: name.split('/').pop() };
    }
    return null;
  }
  let system = EXT_TO_SYSTEM[ext];
  if (!system) return null;
  // A .gb file that is a Color-only cart gets the GBC label.
  if (system === 'gb') {
    const h = new Uint8Array(await file.slice(0, 0x150).arrayBuffer());
    if (h.length > 0x143 && h[0x104] === 0xCE && h[0x105] === 0xED && h[0x106] === 0x66 && h[0x107] === 0x66 && h[0x143] === 0xC0) system = 'gbc';
  }
  return { system, romName: file.name };
}

const stripExt = (name) => name.replace(/\.[a-z0-9]+$/i, '');

// Box art from the libretro thumbnail server. Works when the ROM is named
// with its No-Intro name, which is how most ROM sets are distributed.
export function boxArtUrl(systemId, romName) {
  const sys = SYSTEMS[systemId];
  if (!sys || !romName) return null;
  const name = stripExt(romName).replace(/[&*/:`<>?\\|"]/g, '_');
  return `https://thumbnails.libretro.com/${encodeURIComponent(sys.thumbs)}/Named_Boxarts/${encodeURIComponent(name)}.png`;
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function formatPlayTime(seconds) {
  if (!seconds) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m`;
  return '<1m';
}

export function timeAgo(ts) {
  if (!ts) return 'Never';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(ts).toLocaleDateString();
}
