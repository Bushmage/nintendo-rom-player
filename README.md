# Nintendo ROM Player (web edition)

A browser-based player for **NES**, **SNES**, **Game Boy**, **Game Boy Color**, **Game Boy Advance**
and **Nintendo 64**, with keyboard and Xbox controller support. It runs entirely in your browser
using [EmulatorJS](https://emulatorjs.org) 4.2.3.

**No games are included.** Add ROM files you own with **Add ROMs** or by dropping them on the page.
They're stored in your browser on that device and never uploaded anywhere.

## Saves

- In-game (battery) saves, 4 save-state slots and an automatic save on exit are kept in the browser.
- Each browser and device has its own library. To continue on another device, open
  **Settings → Export saves**, add the same ROM files on the other device, then **Import saves** there.
- Clearing your browser's site data deletes the library, so export your saves now and then.

## Controls

Remap buttons per system under **Settings → Controls**.

| Action | Keyboard | Xbox controller |
| --- | --- | --- |
| Pause menu | Esc | View + Menu |
| Save state | F2 | View + RB |
| Next save slot | F3 | View + Y |
| Load state | F4 | View + LB |
| Fullscreen | F6 | View + LS click |
| Fast forward (hold) | Tab | RT |
| Exit to library | pause menu | View + B |

## Supported files

| System | Files |
| --- | --- |
| NES | `.nes` `.unf` |
| SNES | `.sfc` `.smc` `.swc` `.fig` |
| Game Boy / Color | `.gb` `.gbc` `.sgb` |
| Game Boy Advance | `.gba` |
| Nintendo 64 | `.n64` `.z64` `.v64` |

`.zip` archives containing one of these also work. Box art comes from the libretro thumbnail
server when files use No-Intro names.

An internet connection is needed the first time each system starts, to download its emulator core.
