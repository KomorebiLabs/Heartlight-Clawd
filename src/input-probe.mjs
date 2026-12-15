// Read-only Windows UI Automation input-box probe.
// Turns a focused chat/composer input rectangle into a live physical perch ledge.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { clamp } from './geometry.mjs'

export const INPUT_GRACE_MS = 1400

export const CODING_APPS = new Set([
  'claude',
  'code',
  'code-insiders',
  'cursor',
  'windsurf',
  'antigravity',
  'windowsterminal',
  'wt',
  'powershell',
  'pwsh',
  'cmd',
  'wezterm-gui',
  'alacritty',
  'mintty',
  'idea64',
  'pycharm64',
  'webstorm64',
  'goland64',
  'clion64',
])

export function matchesInputMode(app, mode = 'claude') {
  if (!mode || mode === 'off') return false
  if (mode === 'all') return true
  const norm = typeof app === 'string' ? app.toLowerCase().trim() : ''
  if (!norm) return false
  return CODING_APPS.has(norm) || norm.includes('claude')
}

// Convert physical screen pixels to Electron DIP accurately across mixed-DPI monitors.
export function dipRectFromPhysical(screen, raw) {
  if (!raw) return null
  if (!screen) return { x: raw.x, y: raw.y, width: raw.width, height: raw.height }
  if (typeof screen.getAllDisplays === 'function') {
    const displays = screen.getAllDisplays() || []
    if (displays.length > 1) {
      const cx = raw.x + raw.width / 2
      const cy = raw.y + raw.height / 2
      for (const d of displays) {
        const sf = d.scaleFactor || 1
        const b = d.bounds
        if (!b) continue
        const px = b.x * sf
        const py = b.y * sf
        const pw = b.width * sf
        const ph = b.height * sf
        if (cx >= px && cx <= px + pw && cy >= py && cy <= py + ph) {
          return {
            x: Math.round(b.x + (raw.x - px) / sf),
            y: Math.round(b.y + (raw.y - py) / sf),
            width: Math.max(1, Math.round(raw.width / sf)),
            height: Math.max(1, Math.round(raw.height / sf)),
          }
        }
      }
    }
  }
  if (typeof screen.screenToDipRect === 'function') {
    return screen.screenToDipRect(null, raw)
  }
  return { x: raw.x, y: raw.y, width: raw.width, height: raw.height }
}

// How many pets fit comfortably on this input box without crowding buttons or overlapping.
export function inputCapacity(ledge, spriteSize = 112, teamCount = 2) {
  if (!ledge) return 0
  const span = ledge.max - ledge.min
  if (span < spriteSize * 2.1) return Math.min(1, teamCount)
  return Math.min(2, teamCount)
}

// Preferred landing X on an input ledge ('sides' puts dual mascots as left/right guardians).
export function inputPerchSpot(ledge, slotIndex = 0, align = 'sides', spriteSize = 112) {
  const span = Math.max(0, ledge.max - ledge.min)
  const inset = Math.min(18, Math.round(span * 0.08))
  const leftSpot = clamp(ledge.min + inset, ledge.min, ledge.max)
  const rightSpot = clamp(ledge.max - inset, ledge.min, ledge.max)
  const step = Math.round(spriteSize * 1.12)
  if (align === 'left') {
    return clamp(leftSpot + slotIndex * step, ledge.min, ledge.max)
  }
  if (align === 'right') {
    return clamp(rightSpot - slotIndex * step, ledge.min, ledge.max)
  }
  // 'sides': first pet guards the right edge, second guards the left edge (if wide enough).
  if (slotIndex === 0) return rightSpot
  if (span >= spriteSize * 2.1) return leftSpot
  return clamp(rightSpot - step, ledge.min, ledge.max)
}

// Convert a DIP input-box rectangle into a physics perch ledge aligned with its top border.
export function inputLedgeFor(rect, area, b) {
  if (!rect || !area || !b) return null
  const left = Math.max(area.x, rect.x)
  const right = Math.min(area.x + area.width, rect.x + rect.width)
  const spriteSize = b.height - 64
  // Clawd's visible feet sit at ~90.5% of spriteSize; align directly on the visible outer top border.
  const foot = 64 + Math.round(spriteSize * 0.905)
  const surfaceY = rect.framed ? rect.y : rect.y - 10
  const floor = area.y + area.height - b.height
  const min = Math.max(area.x, Math.ceil(left - b.width / 2 + spriteSize * 0.22))
  const max = Math.min(
    area.x + area.width - b.width,
    Math.floor(right - b.width / 2 - spriteSize * 0.22),
  )
  if (max < min || surfaceY - area.y < 86 || surfaceY >= area.y + area.height - 16) return null
  const y = clamp(surfaceY - foot, area.y, floor)
  const clearance = Math.min(foot, surfaceY - y)
  return {
    id: 'input:' + (rect.winId || rect.app || 'focus'),
    kind: 'input',
    app: rect.app || '',
    min,
    max,
    y,
    clearance,
    rect: {
      id: 'input:' + (rect.winId || rect.app || 'focus'),
      x: rect.x,
      y: surfaceY,
      width: rect.width,
      height: rect.height,
    },
  }
}

// Remember an input box's position relative to its host window so pets stay perched
// when the user clicks chat history, desktop, or a side-by-side window without covering the input.
export function createInputAnchor(rect, hostWin) {
  if (!rect || !hostWin || !rect.winId || String(hostWin.id) !== String(rect.winId)) return null
  const relLeft = rect.x - hostWin.x
  const relRight = hostWin.x + hostWin.width - (rect.x + rect.width)
  const fromBottom = hostWin.y + hostWin.height - rect.y
  return {
    winId: String(rect.winId),
    app: rect.app || '',
    framed: !!rect.framed,
    relLeft,
    relRight,
    fromBottom,
    width: rect.width,
    height: rect.height,
    hostW: hostWin.width,
    hostH: hostWin.height,
  }
}

function occludedRatio(x1, x2, y, covers) {
  const span = x2 - x1
  if (span <= 0) return 1
  const blocked = []
  for (const c of covers) {
    if (!c) continue
    // A higher window covering the input top line (including ~24px above where pets stand)
    if (y < c.y - 4 || y > c.y + c.height) continue
    const l = Math.max(x1, c.x)
    const r = Math.min(x2, c.x + c.width)
    if (r > l) blocked.push([l, r])
  }
  if (!blocked.length) return 0
  blocked.sort((a, b) => a[0] - b[0])
  let total = 0
  let [curL, curR] = blocked[0]
  for (let i = 1; i < blocked.length; i++) {
    const [l, r] = blocked[i]
    if (l <= curR) curR = Math.max(curR, r)
    else {
      total += curR - curL
      ;[curL, curR] = [l, r]
    }
  }
  total += curR - curL
  return total / span
}

// Re-project a remembered input box from its live host window geometry and Z-order visibility.
// Returns null if the host window was closed/minimized or the input bar is covered by another window.
export function projectRememberedInput(anchor, windows) {
  if (!anchor || !Array.isArray(windows) || !windows.length) return null
  const idx = windows.findIndex((w) => w && String(w.id) === anchor.winId)
  if (idx < 0) return null
  const host = windows[idx]
  if (host.width < 180 || host.height < 140) return null
  const relLeft = clamp(anchor.relLeft, 0, Math.max(0, host.width - 120))
  const width =
    host.width === anchor.hostW
      ? anchor.width
      : Math.max(120, Math.min(host.width - relLeft, host.width - relLeft - Math.max(0, anchor.relRight)))
  const x = Math.round(host.x + relLeft)
  const y = Math.round(host.y + host.height - anchor.fromBottom)
  const surfaceY = anchor.framed ? y : y - 10
  if (y < host.y + 36 || y > host.y + host.height - 14) return null
  const above = windows.slice(0, idx)
  if (above.length && occludedRatio(x, x + width, surfaceY, above) > 0.65) return null
  return {
    x,
    y,
    width: Math.round(width),
    height: anchor.height,
    app: anchor.app,
    winId: anchor.winId,
    framed: anchor.framed,
    remembered: true,
  }
}

export class InputProbe {
  constructor(screen, options = {}) {
    this.screen = screen
    this.platform = options.platform || process.platform
    this.script = options.script || fileURLToPath(new URL('uia-probe.ps1', import.meta.url))
    this.graceMs = options.graceMs ?? INPUT_GRACE_MS
    this.child = null
    this.inflight = false
    this.buffer = ''
    this.latest = null
    this.missedAt = 0
    this.lastPoll = 0
    this.failed = false
  }
  ensure() {
    if (this.platform !== 'win32' || this.failed || this.child) return
    try {
      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', this.script],
        { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
      )
      this.child = child
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (chunk) => {
        this.buffer += chunk
        let idx
        while ((idx = this.buffer.indexOf('\n')) >= 0) {
          const line = this.buffer.slice(0, idx).trim()
          this.buffer = this.buffer.slice(idx + 1)
          this.inflight = false
          this.parse(line)
        }
      })
      child.once('error', () => {
        this.failed = true
        this.stop()
      })
      child.once('exit', () => {
        if (this.child === child) this.child = null
        this.inflight = false
      })
    } catch {
      this.failed = true
    }
  }
  parse(line, now = Date.now()) {
    if (!line) return
    try {
      const msg = JSON.parse(line)
      if (!msg?.ok || !Number.isFinite(msg.x) || !Number.isFinite(msg.y)) {
        if (!this.missedAt) this.missedAt = now
        return
      }
      const dip = dipRectFromPhysical(this.screen, { x: msg.x, y: msg.y, width: msg.w, height: msg.h })
      const winId = msg.winId || ''
      const app = msg.app || ''
      const framed = !!msg.framed
      this.missedAt = 0
      // Suppress <= 2px subpixel UIA jitter on the same input box.
      if (
        this.latest &&
        this.latest.winId === winId &&
        this.latest.app === app &&
        this.latest.framed === framed &&
        Math.abs(dip.x - this.latest.x) <= 2 &&
        Math.abs(dip.y - this.latest.y) <= 2 &&
        Math.abs(dip.width - this.latest.width) <= 2 &&
        Math.abs(dip.height - this.latest.height) <= 2
      ) {
        this.latest = { ...this.latest, at: now, grace: false }
        return
      }
      this.latest = {
        ...dip,
        app,
        winId,
        framed,
        at: now,
        grace: false,
      }
    } catch {
      if (!this.missedAt) this.missedAt = now
    }
  }
  resolve(now, mode = 'claude', activeWinId = null) {
    if (!this.latest) return null
    if (activeWinId != null && this.latest.winId && String(activeWinId) !== String(this.latest.winId)) {
      this.latest = null
      this.missedAt = 0
      return null
    }
    if (this.missedAt) {
      const sameWindow = activeWinId != null && this.latest.winId && String(activeWinId) === String(this.latest.winId)
      if (!sameWindow || now - this.missedAt > this.graceMs) {
        this.latest = null
        this.missedAt = 0
        return null
      }
      if (!matchesInputMode(this.latest.app, mode)) return null
      return { ...this.latest, grace: true }
    }
    if (now - this.latest.at > 4000) return null
    return matchesInputMode(this.latest.app, mode) ? this.latest : null
  }
  poll(now, mode = 'claude', intervalMs = 340, activeWinId = null) {
    if (!mode || mode === 'off' || this.platform !== 'win32') {
      if (this.child) this.stop()
      this.latest = null
      this.missedAt = 0
      return null
    }
    this.ensure()
    if (this.child && !this.inflight && now - this.lastPoll >= intervalMs) {
      this.lastPoll = now
      this.inflight = true
      try {
        this.child.stdin.write('?\n')
      } catch {
        this.stop()
      }
    }
    return this.resolve(now, mode, activeWinId)
  }
  stop() {
    this.inflight = false
    this.latest = null
    this.missedAt = 0
    if (this.child) {
      try {
        this.child.kill()
      } catch {
        // Ignore already exited child.
      }
      this.child = null
    }
  }
}
