// Independent floating window controller for the optional Bongo Clawd workstation.
// Destroyed completely (window + input sensor stopped) whenever disabled or hidden.
import { BongoInputSensor } from './bongo-sensor.mjs'
import { BONGO_ACCESSORIES, BONGO_ACCESSORY_GROUPS, BONGO_EYEWEAR, bongoTuningFor } from './bongo-profile.mjs'

export const BONGO_BASE_WIDTH = 352
export const BONGO_BASE_HEIGHT = 300
export { BONGO_ACCESSORIES, BONGO_ACCESSORY_GROUPS, BONGO_EYEWEAR }

export function bongoDimensions(scalePercent = 85) {
  const pct = Number.isFinite(scalePercent) ? Math.max(55, Math.min(140, Math.round(scalePercent))) : 85
  const zoom = pct / 100
  return {
    scale: pct,
    zoom,
    width: Math.round(BONGO_BASE_WIDTH * zoom),
    height: Math.round(BONGO_BASE_HEIGHT * zoom),
  }
}

export function clampBongoPosition(pos, width, height, area) {
  const minX = area.x - Math.round(width * 0.35)
  const maxX = area.x + area.width - Math.round(width * 0.65)
  const minY = area.y - Math.round(height * 0.15)
  const maxY = area.y + area.height - Math.round(height * 0.55)
  if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) {
    return {
      x: Math.round(area.x + area.width - width - 28),
      y: Math.round(area.y + area.height - height - 24),
    }
  }
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, pos.x))),
    y: Math.round(Math.max(minY, Math.min(maxY, pos.y))),
  }
}

export class BongoWindow {
  constructor({
    create,
    html,
    getArea,
    getCursor,
    sensor,
    onSavePosition,
  }) {
    this.create = create
    this.html = html
    this.getArea = getArea
    this.getCursor = getCursor
    this.onSavePosition = onSavePosition || (() => {})
    this.win = null
    this.ready = false
    this.bounds = null
    this.drag = null
    this.lastPayloadKey = ''
    this.lastPayload = null
    this.sensor =
      sensor ||
      new BongoInputSensor({
        getCursor,
        onEvent: (ev) => this.pushInput(ev),
      })
  }

  get active() {
    return !!(this.win && !this.win.isDestroyed())
  }

  pushInput(ev) {
    if (!this.ready || !this.win || this.win.isDestroyed()) return
    try {
      this.win.webContents.send('bongo-input', ev)
    } catch {
      // Ignore transient renderer teardown.
    }
  }

  stats(now = Date.now()) {
    return this.sensor.snapshotStats(now)
  }

  destroy() {
    this.drag = null
    this.sensor.stop()
    if (this.win && !this.win.isDestroyed()) this.win.destroy()
    this.win = null
    this.ready = false
    this.bounds = null
    this.lastPayloadKey = ''
    this.lastPayload = null
  }

  gesture(kind, cursor) {
    if (!this.win || this.win.isDestroyed() || !this.bounds || !cursor) return null
    if (kind === 'start') {
      this.drag = {
        dx: cursor.x - this.bounds.x,
        dy: cursor.y - this.bounds.y,
      }
      return null
    }
    if (kind === 'move' && this.drag) {
      const area = this.getArea(cursor.x, cursor.y)
      const next = clampBongoPosition(
        { x: cursor.x - this.drag.dx, y: cursor.y - this.drag.dy },
        this.bounds.width,
        this.bounds.height,
        area,
      )
      if (next.x !== this.bounds.x || next.y !== this.bounds.y) {
        this.bounds = { ...this.bounds, ...next }
        this.win.setBounds(this.bounds)
      }
      return null
    }
    if (kind === 'end' || kind === 'cancel') {
      const had = !!this.drag
      this.drag = null
      if (had && kind === 'end' && this.bounds) {
        const saved = { x: this.bounds.x, y: this.bounds.y }
        this.onSavePosition(saved)
        return saved
      }
    }
    return null
  }

  sync(prefs, { hidden = false, eco = false, night = false, paused = false } = {}) {
    if (!prefs?.bongoEnabled || hidden) {
      this.destroy()
      return
    }

    const { scale, zoom, width, height } = bongoDimensions(prefs.bongoScale)
    const accessory = Object.hasOwn(BONGO_ACCESSORIES, prefs.bongoAccessory)
      ? prefs.bongoAccessory
      : 'headphones'
    const eyewear = Object.hasOwn(BONGO_EYEWEAR, prefs.bongoEyewear) ? prefs.bongoEyewear : 'none'

    const tuning = bongoTuningFor({
      freq: prefs.bongoFreq,
      mood: prefs.bongoMood,
      busyFx: prefs.bongoBusyFx !== false,
      sleepEnabled: prefs.autoSleep !== false,
    })

    const payload = {
      scale,
      zoom,
      accessory,
      eyewear,
      mirrored: !!prefs.bongoMirrored,
      stats: !!prefs.bongoStats,
      clickFade: prefs.bongoClickFade !== false,
      translucent: !!prefs.bongoTranslucent,
      bubbleLines: !prefs.quiet,
      sleepEnabled: tuning.sleepEnabled,
      tuning,
      night: !!night,
      paused: !!paused,
      supported: this.sensor.supported,
    }

    if (!this.win || this.win.isDestroyed()) {
      const saved = prefs.bongoPosition
      const probeX = saved && Number.isFinite(saved.x) ? saved.x + width / 2 : 0
      const probeY = saved && Number.isFinite(saved.y) ? saved.y + height / 2 : 0
      const area = this.getArea(probeX, probeY)
      const pos = clampBongoPosition(saved, width, height, area)
      const bounds = { x: pos.x, y: pos.y, width, height }
      const win = (this.win = this.create({
        ...bounds,
        transparent: true,
        hasShadow: false,
        skipTaskbar: true,
        focusable: false,
        backgroundColor: '#00000000',
        title: 'Bongo 陪敲分身',
      }))
      this.bounds = bounds
      this.ready = false
      this.lastPayload = payload
      this.lastPayloadKey = JSON.stringify(payload)
      win.setAlwaysOnTop(prefs.top !== false, 'pop-up-menu', 1)
      win.once('ready-to-show', () => {
        if (win.isDestroyed()) return
        this.ready = true
        win.webContents.send('state', this.lastPayload)
        win.showInactive()
      })
      win.on('closed', () => {
        if (this.win === win) {
          this.sensor.stop()
          this.win = null
          this.ready = false
          this.bounds = null
        }
      })
      win.loadFile(this.html).catch((err) => {
        if (!win.isDestroyed()) console.error(err)
      })
      if (!paused) this.sensor.start(eco ? 48 : 28)
      return
    }

    // Resize smoothly keeping the bottom-center anchor stable while not dragging.
    if (!this.drag && (this.bounds.width !== width || this.bounds.height !== height)) {
      const anchorX = this.bounds.x + this.bounds.width / 2
      const anchorY = this.bounds.y + this.bounds.height
      const area = this.getArea(anchorX, anchorY - height / 2)
      const pos = clampBongoPosition(
        { x: Math.round(anchorX - width / 2), y: Math.round(anchorY - height) },
        width,
        height,
        area,
      )
      this.bounds = { x: pos.x, y: pos.y, width, height }
      this.win.setBounds(this.bounds)
    }

    this.win.setAlwaysOnTop(prefs.top !== false, 'pop-up-menu', 1)

    if (paused) this.sensor.stop({ keepStats: true })
    else this.sensor.start(eco ? 48 : 28)

    const key = JSON.stringify(payload)
    if (key !== this.lastPayloadKey) {
      this.lastPayloadKey = key
      this.lastPayload = payload
      if (this.ready) this.win.webContents.send('state', payload)
    }
  }
}
