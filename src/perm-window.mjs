// Lightweight clickable floating approval bubble anchored above the active pet
// for Claude Code PermissionRequest hooks.
import { clamp } from './geometry.mjs'

export class PermissionWindow {
  constructor(create, html) {
    this.create = create
    this.html = html
    this.queue = []
    this.win = null
    this.ready = false
    this.lastPayload = null
  }
  push(req) {
    this.queue = this.queue.filter((q) => q.id !== req.id)
    this.queue.push(req)
  }
  remove(id) {
    this.queue = this.queue.filter((q) => q.id !== id)
    if (!this.queue.length) this.hide()
  }
  clear() {
    this.queue = []
    this.hide()
  }
  hide() {
    if (this.win && !this.win.isDestroyed()) this.win.destroy()
    this.win = null
    this.ready = false
    this.lastPayload = null
  }
  render(anchorActor, night, top) {
    const head = this.queue[0]
    if (!head || !anchorActor) {
      this.hide()
      return
    }
    const { b, area } = anchorActor.body
    const width = 304
    const height = head.toolDetail ? 174 : 114
    const x = Math.round(clamp(b.x + (b.width - width) / 2, area.x + 8, area.x + area.width - width - 8))
    let y = Math.round(b.y - height + 42)
    if (y < area.y + 8) y = Math.round(clamp(b.y + b.height + 6, area.y + 8, area.y + area.height - height - 8))

    const payload = {
      id: head.id,
      toolName: head.toolName,
      toolDetail: head.toolDetail,
      folder: head.folder,
      total: this.queue.length,
      night: !!night,
      persona: anchorActor.life.prefs.persona || 'clawd',
    }

    if (!this.win || this.win.isDestroyed()) {
      const win = (this.win = this.create({
        x,
        y,
        width,
        height,
        transparent: true,
        hasShadow: false,
        skipTaskbar: true,
        focusable: true,
        backgroundColor: '#00000000',
        title: 'Claude 权限确认',
      }))
      this.ready = false
      this.bounds = { x, y, width, height }
      this.lastPayload = payload
      win.setAlwaysOnTop(true, 'pop-up-menu', 3)
      win.once('ready-to-show', () => {
        if (win.isDestroyed()) return
        this.ready = true
        win.webContents.send('state', this.lastPayload)
        win.showInactive()
      })
      win.on('closed', () => {
        if (this.win === win) {
          this.win = null
          this.ready = false
        }
      })
      win.loadFile(this.html).catch((err) => {
        if (!win.isDestroyed()) console.error(err)
      })
      return
    }

    if (
      this.bounds.x !== x ||
      this.bounds.y !== y ||
      this.bounds.width !== width ||
      this.bounds.height !== height
    ) {
      this.bounds = { x, y, width, height }
      this.win.setBounds(this.bounds)
    }
    this.win.setAlwaysOnTop(top !== false, 'pop-up-menu', 3)
    const key = JSON.stringify(payload)
    if (this.lastKey !== key) {
      this.lastKey = key
      this.lastPayload = payload
      if (this.ready) this.win.webContents.send('state', payload)
    }
  }
}
