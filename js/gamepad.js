// Small Gamepad API wrapper used for menu navigation and player hotkeys.
// Uses the "standard" mapping, which is what Xbox controllers report.

export const BTN = {
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7,
  VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, GUIDE: 16,
};

// Labels EmulatorJS uses for button indices 0-15.
const EJS_LABELS = [
  'BUTTON_1', 'BUTTON_2', 'BUTTON_3', 'BUTTON_4',
  'LEFT_TOP_SHOULDER', 'RIGHT_TOP_SHOULDER', 'LEFT_BOTTOM_SHOULDER', 'RIGHT_BOTTOM_SHOULDER',
  'SELECT', 'START', 'LEFT_STICK', 'RIGHT_STICK',
  'DPAD_UP', 'DPAD_DOWN', 'DPAD_LEFT', 'DPAD_RIGHT',
];
const AXIS_NAMES = ['LEFT_STICK_X', 'LEFT_STICK_Y', 'RIGHT_STICK_X', 'RIGHT_STICK_Y'];

const DEADZONE = 0.5;
const REPEAT_DELAY = 380;
const REPEAT_RATE = 110;
const POLL_MS = 16;

export class GamepadInput {
  constructor() {
    this.enabled = true;
    this.listeners = { down: [], up: [], nav: [], connection: [] };
    this.prev = new Map();     // pad index -> boolean[] of last frame
    this.navHeld = null;       // { dir, next }
    this.capture = null;       // resolver for captureBinding()
    window.addEventListener('gamepadconnected', () => this.emit('connection', this.pads()));
    window.addEventListener('gamepaddisconnected', () => this.emit('connection', this.pads()));
    // A timer rather than requestAnimationFrame, so polling keeps its pace
    // even when the browser throttles rendering.
    setInterval(() => this.tick(performance.now()), POLL_MS);
  }

  on(evt, fn) { this.listeners[evt].push(fn); return this; }
  emit(evt, ...args) { this.listeners[evt].forEach((fn) => fn(...args)); }

  pads() {
    return Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter(Boolean);
  }

  // True while the button is held on any connected pad.
  isDown(btn) {
    return this.pads().some((p) => p.buttons[btn] && p.buttons[btn].pressed);
  }

  axis(i) {
    for (const p of this.pads()) {
      const v = p.axes[i] || 0;
      if (Math.abs(v) > DEADZONE) return v;
    }
    return 0;
  }

  // Resolves with the next button / stick direction in EmulatorJS label form.
  captureBinding() {
    return new Promise((resolve) => { this.capture = { resolve, armed: false }; });
  }

  cancelCapture() {
    if (this.capture) this.capture.resolve(null);
    this.capture = null;
  }

  tick(now) {
    const pads = this.pads();

    if (this.capture) {
      this.pollCapture(pads);
      return;
    }

    for (const p of pads) {
      const prev = this.prev.get(p.index) || [];
      const cur = p.buttons.map((b) => b.pressed);
      if (this.enabled) {
        cur.forEach((pressed, i) => {
          if (pressed && !prev[i]) this.emit('down', i, p);
          if (!pressed && prev[i]) this.emit('up', i, p);
        });
      }
      this.prev.set(p.index, cur);
    }

    if (!this.enabled) { this.navHeld = null; return; }

    // Merge D-pad and left stick into repeating navigation events.
    let dir = null;
    if (this.isDown(BTN.UP) || this.axis(1) < 0) dir = 'up';
    else if (this.isDown(BTN.DOWN) || this.axis(1) > 0) dir = 'down';
    else if (this.isDown(BTN.LEFT) || this.axis(0) < 0) dir = 'left';
    else if (this.isDown(BTN.RIGHT) || this.axis(0) > 0) dir = 'right';

    if (!dir) { this.navHeld = null; return; }
    if (!this.navHeld || this.navHeld.dir !== dir) {
      this.navHeld = { dir, next: now + REPEAT_DELAY };
      this.emit('nav', dir);
    } else if (now >= this.navHeld.next) {
      this.navHeld.next = now + REPEAT_RATE;
      this.emit('nav', dir);
    }
  }

  pollCapture(pads) {
    // Wait until everything is released so the click that opened capture
    // isn't recorded as the binding.
    const anyActive = pads.some((p) => p.buttons.some((b) => b.pressed) || p.axes.some((a) => Math.abs(a) > DEADZONE));
    if (!this.capture.armed) {
      if (!anyActive) this.capture.armed = true;
      return;
    }
    for (const p of pads) {
      const bi = p.buttons.findIndex((b, i) => b.pressed && i < EJS_LABELS.length);
      if (bi >= 0) return this.finishCapture(EJS_LABELS[bi]);
      const ai = p.axes.findIndex((a, i) => Math.abs(a) > 0.7 && i < AXIS_NAMES.length);
      if (ai >= 0) return this.finishCapture(`${AXIS_NAMES[ai]}:${p.axes[ai] > 0 ? '+1' : '-1'}`);
    }
  }

  finishCapture(label) {
    const { resolve } = this.capture;
    this.capture = null;
    // Swallow the press so it doesn't also trigger a menu action.
    for (const p of this.pads()) this.prev.set(p.index, p.buttons.map(() => true));
    resolve(label);
  }
}

export function controllerName(pad) {
  if (!pad) return '';
  const id = pad.id.replace(/\(.*?Vendor.*?\)/i, '').replace(/\s+/g, ' ').trim();
  if (/xbox|xinput|045e/i.test(pad.id)) return id.includes('Xbox') ? id : `Xbox controller`;
  return id || 'Controller';
}
