import { project } from './room.mjs'
import { swingStart } from './visits.mjs'

// One non-interactive layer per decorated display, cropped to the union of objects.
export class DecorWindows {
  layers = new Map()
  constructor(create, path, onRaise = null) {
    this.create = create
    this.path = path
    this.onRaise = onRaise
  }
  render(displays, p, hidden, actors) {
    const keep = new Set()
    for (const d of displays) {
      if (hidden) break
      const items = p.rooms[d.id]?.filter(
        (i) => !['zone', 'avoid'].includes(i.kind) && (p.decor || i.kind === 'floor'),
      )
      if (!items?.length) continue
      keep.add(d.id)
      let layer = this.layers.get(d.id)
      const rides = items.map((i) => (i.kind === 'swing' ? swingStart(actors, i) : undefined))
      const key = JSON.stringify([items, p.top, d, rides])
      if (layer?.key === key) continue
      const objs = items.map((i) => project(i, d))
      const x = Math.min(...objs.map((o) => o.x)),
        y = Math.min(...objs.map((o) => o.y))
      const bounds = {
        x,
        y,
        width: Math.max(...objs.map((o) => o.x + o.width)) - x,
        height: Math.max(...objs.map((o) => o.y + o.height)) - y,
      }
      const payload = objs.map((o, i) => ({ ...o, x: o.x - x, y: o.y - y, ride: rides[i] }))
      if (!layer) {
        const win = this.create({
          ...bounds,
          title: 'Clawd · 家具',
          transparent: true,
          hasShadow: false,
          skipTaskbar: true,
          focusable: false,
          backgroundColor: '#00000000',
        })
        layer = { win }
        this.layers.set(d.id, layer)
        win.setIgnoreMouseEvents(true)
        win.once('ready-to-show', () => {
          if (win.isDestroyed()) return
          layer.ready = true
          win.webContents.send('state', layer.payload)
          win.showInactive()
          this.onRaise?.()
        })
        win.loadFile(this.path).catch((e) => {
          if (!win.isDestroyed()) console.error(e)
        })
      }
      layer.payload = payload
      layer.key = key
      layer.win.setBounds(bounds)
      if (layer.top !== p.top) {
        layer.top = p.top
        layer.win.setAlwaysOnTop(p.top, 'normal')
        this.onRaise?.()
      }
      if (layer.ready) layer.win.webContents.send('state', payload)
    }
    for (const [id, l] of this.layers)
      if (!keep.has(id)) {
        l.win.destroy()
        this.layers.delete(id)
      }
  }
}
