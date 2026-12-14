// Read-only Windows UI Automation input-box probe.
// Turns a focused chat/composer input rectangle into a live physical perch ledge.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { clamp } from './geometry.mjs'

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
    rect: { id: 'input:' + (rect.winId || rect.app || 'focus'), x: rect.x, y: surfaceY, width: rect.width, height: rect.height },
  }
}

export class InputProbe {
  constructor(screen, options = {}) {
    this.screen = screen
    this.platform = options.platform || process.platform
    this.script = options.script || fileURLToPath(new URL('uia-probe.ps1', import.meta.url))
    this.child = null
    this.inflight = false
    this.buffer = ''
    this.latest = null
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
  parse(line) {
    if (!line) return
    try {
      const msg = JSON.parse(line)
      if (!msg?.ok || !Number.isFinite(msg.x) || !Number.isFinite(msg.y)) {
        this.latest = null
        return
      }
      const dip = this.screen
        ? this.screen.screenToDipRect(null, { x: msg.x, y: msg.y, width: msg.w, height: msg.h })
        : { x: msg.x, y: msg.y, width: msg.w, height: msg.h }
      this.latest = {
        ...dip,
        app: msg.app || '',
        winId: msg.winId || '',
        framed: !!msg.framed,
        at: Date.now(),
      }
    } catch {
      this.latest = null
    }
  }
  poll(now, mode = 'claude', intervalMs = 340) {
    if (!mode || mode === 'off' || this.platform !== 'win32') {
      if (this.child) this.stop()
      this.latest = null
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
    if (!this.latest || now - this.latest.at > 4000) return null
    return matchesInputMode(this.latest.app, mode) ? this.latest : null
  }
  stop() {
    this.inflight = false
    this.latest = null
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
