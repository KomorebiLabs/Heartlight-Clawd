import { createRequire } from 'node:module'

// Read-only Win32 virtual-key code -> DOM KeyboardEvent.code map.
// Covers the 87 keys rendered on Bongo Clawd's isometric pixel keyboard without
// installing any global keyboard hook or reading typed characters.
export const VK_KEY_MAP = Object.freeze([
  [0x1b, 'Escape'],
  [0x70, 'F1'],
  [0x71, 'F2'],
  [0x72, 'F3'],
  [0x73, 'F4'],
  [0x74, 'F5'],
  [0x75, 'F6'],
  [0x76, 'F7'],
  [0x77, 'F8'],
  [0x78, 'F9'],
  [0x79, 'F10'],
  [0x7a, 'F11'],
  [0x7b, 'F12'],
  [0x2c, 'PrintScreen'],
  [0x91, 'ScrollLock'],
  [0x13, 'Pause'],
  [0xc0, 'Backquote'],
  [0x31, 'Digit1'],
  [0x32, 'Digit2'],
  [0x33, 'Digit3'],
  [0x34, 'Digit4'],
  [0x35, 'Digit5'],
  [0x36, 'Digit6'],
  [0x37, 'Digit7'],
  [0x38, 'Digit8'],
  [0x39, 'Digit9'],
  [0x30, 'Digit0'],
  [0xbd, 'Minus'],
  [0xbb, 'Equal'],
  [0x08, 'Backspace'],
  [0x09, 'Tab'],
  [0x51, 'KeyQ'],
  [0x57, 'KeyW'],
  [0x45, 'KeyE'],
  [0x52, 'KeyR'],
  [0x54, 'KeyT'],
  [0x59, 'KeyY'],
  [0x55, 'KeyU'],
  [0x49, 'KeyI'],
  [0x4f, 'KeyO'],
  [0x50, 'KeyP'],
  [0xdb, 'BracketLeft'],
  [0xdd, 'BracketRight'],
  [0xdc, 'Backslash'],
  [0x14, 'CapsLock'],
  [0x41, 'KeyA'],
  [0x53, 'KeyS'],
  [0x44, 'KeyD'],
  [0x46, 'KeyF'],
  [0x47, 'KeyG'],
  [0x48, 'KeyH'],
  [0x4a, 'KeyJ'],
  [0x4b, 'KeyK'],
  [0x4c, 'KeyL'],
  [0xba, 'Semicolon'],
  [0xde, 'Quote'],
  [0x0d, 'Enter'],
  [0xa0, 'ShiftLeft'],
  [0x5a, 'KeyZ'],
  [0x58, 'KeyX'],
  [0x43, 'KeyC'],
  [0x56, 'KeyV'],
  [0x42, 'KeyB'],
  [0x4e, 'KeyN'],
  [0x4d, 'KeyM'],
  [0xbc, 'Comma'],
  [0xbe, 'Period'],
  [0xbf, 'Slash'],
  [0xa1, 'ShiftRight'],
  [0xa2, 'ControlLeft'],
  [0x5b, 'MetaLeft'],
  [0xa4, 'AltLeft'],
  [0x20, 'Space'],
  [0xa5, 'AltRight'],
  [0x5c, 'MetaRight'],
  [0x5d, 'ContextMenu'],
  [0xa3, 'ControlRight'],
  [0x2d, 'Insert'],
  [0x24, 'Home'],
  [0x21, 'PageUp'],
  [0x2e, 'Delete'],
  [0x23, 'End'],
  [0x22, 'PageDown'],
  [0x26, 'ArrowUp'],
  [0x25, 'ArrowLeft'],
  [0x28, 'ArrowDown'],
  [0x27, 'ArrowRight'],
])

const MOUSE_BUTTON_MAP = Object.freeze([
  [0x01, 0], // VK_LBUTTON -> left
  [0x02, 2], // VK_RBUTTON -> right
])

export const MODIFIER_CODES = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'ContextMenu',
])

// Session-only in-memory aggregate keystroke counter (never persisted to disk).
export class BongoKeyStats {
  constructor(windowMs = 60000) {
    this.windowMs = windowMs
    this.total = 0
    this.stamps = []
    this.head = 0
  }
  record(code, now = Date.now()) {
    if (!code || MODIFIER_CODES.has(code)) return false
    this.total += 1
    this.stamps.push(now)
    this.prune(now)
    return true
  }
  prune(now = Date.now()) {
    const cutoff = now - this.windowMs
    while (this.head < this.stamps.length && this.stamps[this.head] < cutoff) this.head += 1
    if (this.head > 128 && this.head * 2 >= this.stamps.length) {
      this.stamps = this.stamps.slice(this.head)
      this.head = 0
    }
  }
  snapshot(now = Date.now()) {
    this.prune(now)
    return { total: this.total, perMinute: this.stamps.length - this.head }
  }
  reset() {
    this.total = 0
    this.stamps = []
    this.head = 0
  }
}

export function createWin32KeyReader(ffi) {
  if (process.platform !== 'win32') return null
  try {
    const lib = ffi || createRequire(import.meta.url)('koffi')
    const user = lib.load('user32.dll')
    const getAsyncKeyState = user.func('int16_t __stdcall GetAsyncKeyState(int vKey)')
    return (vk) => getAsyncKeyState(vk)
  } catch {
    return null
  }
}

export class BongoInputSensor {
  constructor({ readKeyState, getCursor, onEvent, stats = new BongoKeyStats() } = {}) {
    this.readKeyState = readKeyState === undefined ? createWin32KeyReader() : readKeyState
    this.getCursor = typeof getCursor === 'function' ? getCursor : null
    this.onEvent = typeof onEvent === 'function' ? onEvent : () => {}
    this.stats = stats
    this.heldKeys = new Set()
    this.heldButtons = new Set()
    this.lastCursor = null
    this.timer = null
    this.intervalMs = 30
  }

  get supported() {
    return typeof this.readKeyState === 'function'
  }

  get running() {
    return this.timer !== null
  }

  poll(now = Date.now()) {
    if (!this.supported) return
    for (let i = 0; i < VK_KEY_MAP.length; i += 1) {
      const [vk, code] = VK_KEY_MAP[i]
      const down = (this.readKeyState(vk) & 0x8000) !== 0
      const wasDown = this.heldKeys.has(code)
      if (down && !wasDown) {
        this.heldKeys.add(code)
        this.stats.record(code, now)
        this.onEvent({ type: 'key', code, down: true })
      } else if (!down && wasDown) {
        this.heldKeys.delete(code)
        this.onEvent({ type: 'key', code, down: false })
      }
    }

    for (let i = 0; i < MOUSE_BUTTON_MAP.length; i += 1) {
      const [vk, button] = MOUSE_BUTTON_MAP[i]
      const down = (this.readKeyState(vk) & 0x8000) !== 0
      const wasDown = this.heldButtons.has(button)
      if (down && !wasDown) {
        this.heldButtons.add(button)
        this.onEvent({ type: 'button', button, down: true })
      } else if (!down && wasDown) {
        this.heldButtons.delete(button)
        this.onEvent({ type: 'button', button, down: false })
      }
    }

    if (this.getCursor) {
      const pt = this.getCursor()
      if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        if (this.lastCursor) {
          const rawDx = pt.x - this.lastCursor.x
          const rawDy = pt.y - this.lastCursor.y
          if (Math.abs(rawDx) >= 2 || Math.abs(rawDy) >= 2) {
            const dx = Math.max(-8, Math.min(8, Math.round(rawDx / 8)))
            const dy = Math.max(-6, Math.min(6, Math.round(rawDy / 8)))
            if (dx !== 0 || dy !== 0) this.onEvent({ type: 'move', dx, dy })
          }
        }
        this.lastCursor = { x: pt.x, y: pt.y }
      }
    }
  }

  start(intervalMs = 30) {
    if (!this.supported) return false
    const nextMs = Math.max(16, Math.min(120, Math.round(intervalMs)))
    if (this.timer && this.intervalMs === nextMs) return true
    this.stop({ keepStats: true })
    this.intervalMs = nextMs
    // Seed cursor without emitting a synthetic jump on first poll.
    if (this.getCursor) {
      const pt = this.getCursor()
      if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) this.lastCursor = { x: pt.x, y: pt.y }
    }
    this.timer = setInterval(() => this.poll(Date.now()), this.intervalMs)
    if (typeof this.timer.unref === 'function') this.timer.unref()
    return true
  }

  stop({ keepStats = false } = {}) {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    this.heldKeys.clear()
    this.heldButtons.clear()
    this.lastCursor = null
    if (!keepStats) this.stats.reset()
  }

  snapshotStats(now = Date.now()) {
    return this.stats.snapshot(now)
  }
}
