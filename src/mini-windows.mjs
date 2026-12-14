// Mini Clawd drop-in helpers spawned from the top of the screen for each Claude Code subagent.
// Completely independent from the main pet team (never saved to home.json).
import { clamp } from './geometry.mjs'

const MAX_MINIS = 5
const SIZE = 60

export class MiniSubagentWindows {
  constructor(create, html) {
    this.create = create
    this.html = html
    this.minis = new Map()
  }
  get count() {
    return this.minis.size
  }
  get active() {
    return this.minis.size > 0
  }
  spawn(id, anchorActor, now) {
    if (!id || this.minis.has(id) || this.minis.size >= MAX_MINIS) return false
    const area = anchorActor?.body?.area
    if (!area) return false
    const inputRect = anchorActor.inputLedge?.rect
    const anchorX = inputRect
      ? inputRect.x + inputRect.width * 0.72
      : anchorActor.body.b.x + anchorActor.body.b.width / 2
    const minX = inputRect ? Math.max(area.x + 12, inputRect.x + 8) : area.x + 24
    const maxX = inputRect
      ? Math.min(area.x + area.width - SIZE - 12, inputRect.x + inputRect.width - SIZE - 8)
      : area.x + area.width - SIZE - 24
    const taken = [...this.minis.values()].map((m) => m.x).concat(anchorActor.body.b.x)
    let x = clamp(anchorX, minX, Math.max(minX, maxX))
    let bestGap = -1
    for (let i = 0; i < 8; i++) {
      const spread = inputRect ? Math.min(360, inputRect.width * 0.85) : 460
      const cand = clamp(anchorX + (Math.random() - 0.5) * spread, minX, Math.max(minX, maxX))
      const gap = Math.min(...taken.map((o) => Math.abs(o - cand)))
      if (gap > bestGap) {
        bestGap = gap
        x = cand
      }
    }
    const y = area.y + 8
    const floorY =
      inputRect && inputRect.y - SIZE >= area.y + 40
        ? Math.min(area.y + area.height - SIZE, Math.round(inputRect.y - SIZE + 4))
        : area.y + area.height - SIZE
    const mini = {
      id,
      x,
      y,
      floorY,
      area,
      vx: (Math.random() - 0.5) * 160,
      vy: 40,
      angle: (Math.random() - 0.5) * 40,
      angVel: (Math.random() < 0.5 ? -1 : 1) * (220 + Math.random() * 180),
      working: false,
      bounced: false,
      leavingAt: null,
      spawnedAt: now,
      win: null,
      ready: false,
      lastState: '',
    }
    const win = (mini.win = this.create({
      x: Math.round(x),
      y: Math.round(y),
      width: SIZE,
      height: SIZE,
      transparent: true,
      hasShadow: false,
      skipTaskbar: true,
      focusable: false,
      backgroundColor: '#00000000',
      title: 'Mini Clawd',
    }))
    win.setIgnoreMouseEvents(true)
    win.setAlwaysOnTop(true, 'floating', 1)
    win.once('ready-to-show', () => {
      if (win.isDestroyed()) return
      mini.ready = true
      win.webContents.send('state', { working: mini.working, angle: Math.round(mini.angle), leaving: false })
      win.showInactive()
    })
    win.loadFile(this.html).catch((err) => {
      if (!win.isDestroyed()) console.error(err)
    })
    this.minis.set(id, mini)
    return true
  }
  dismiss(id, now) {
    const mini = this.minis.get(id)
    if (!mini || mini.leavingAt != null) return
    mini.leavingAt = now
    mini.working = false
    mini.vy = -520
    mini.angVel = (Math.random() < 0.5 ? -1 : 1) * 320
  }
  clear(now) {
    for (const id of [...this.minis.keys()]) this.dismiss(id, now)
  }
  destroyAll() {
    for (const mini of this.minis.values()) {
      if (mini.win && !mini.win.isDestroyed()) mini.win.destroy()
    }
    this.minis.clear()
  }
  step(dt, now, hidden = false, top = true) {
    for (const [id, m] of [...this.minis]) {
      if (!m.win || m.win.isDestroyed()) {
        this.minis.delete(id)
        continue
      }
      if (hidden) {
        if (m.ready) m.win.hide()
        continue
      } else if (m.ready && !m.win.isVisible()) {
        m.win.showInactive()
      }
      // Auto-expire stuck subagent helpers after 15 minutes
      if (m.leavingAt == null && now - m.spawnedAt > 15 * 60000) this.dismiss(id, now)
      if (m.leavingAt != null) {
        m.y += m.vy * dt
        m.vy += 1800 * dt
        m.angle += m.angVel * dt
        if (now - m.leavingAt >= 360) {
          m.win.destroy()
          this.minis.delete(id)
          continue
        }
      } else if (!m.working) {
        m.x = clamp(m.x + m.vx * dt, m.area.x + 8, m.area.x + m.area.width - SIZE - 8)
        m.y += m.vy * dt
        m.vy += 2200 * dt
        m.angle += m.angVel * dt
        if (m.y >= m.floorY) {
          m.y = m.floorY
          if (!m.bounced && m.vy > 360) {
            m.bounced = true
            m.vy = -m.vy * 0.28
            m.vx *= 0.4
            m.angVel *= 0.3
          } else {
            m.vx = 0
            m.vy = 0
            m.angle = 0
            m.angVel = 0
            m.working = true
          }
        }
      }
      const bx = Math.round(m.x)
      const by = Math.round(m.y)
      if (bx !== m.bx || by !== m.by) {
        m.bx = bx
        m.by = by
        m.win.setBounds({ x: bx, y: by, width: SIZE, height: SIZE })
      }
      if (m.top !== top) {
        m.top = top
        m.win.setAlwaysOnTop(top, 'floating', 1)
      }
      const payload = {
        working: m.working,
        angle: m.working ? 0 : Math.round(m.angle),
        leaving: m.leavingAt != null,
      }
      const key = JSON.stringify(payload)
      if (m.ready && key !== m.lastState) {
        m.lastState = key
        m.win.webContents.send('state', payload)
      }
    }
  }
}
