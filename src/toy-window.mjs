// A single small overlay across all players. No full-screen canvas.
export class ToyWindow {
  constructor(create, html) {
    this.create = create
    this.html = html
  }
  render(object, top, pass) {
    if (!object) {
      if (this.win) {
        this.win.destroy()
        this.win = null
      }
      return
    }
    const x = Math.round(object.x) - 24,
      y = Math.round(object.y) - 24
    if (!this.win) {
      const win = (this.win = this.create({
        x,
        y,
        width: 48,
        height: 48,
        transparent: true,
        hasShadow: false,
        skipTaskbar: true,
        focusable: false,
        backgroundColor: '#00000000',
        title: 'Clawd · 玩具',
      }))
      this.pass = null
      this.x = x
      this.y = y
      this.paint = null
      this.ready = false
      this.top = null
      win.once('ready-to-show', () => {
        if (win.isDestroyed()) return
        this.ready = true
        win.webContents.send('state', this.paint)
        win.showInactive()
      })
      win.loadFile(this.html).catch((err) => {
        if (!win.isDestroyed()) console.error(err)
      })
    }
    if (top !== this.top) {
      this.top = top
      this.win.setAlwaysOnTop(top, 'pop-up-menu')
    }
    if (pass !== this.pass) {
      this.win.setIgnoreMouseEvents(pass)
      this.pass = pass
    }
    if (x !== this.x || y !== this.y) {
      this.win.setBounds({ x, y, width: 48, height: 48 })
      this.x = x
      this.y = y
    }
    // The renderer only rotates the sprite. Movement lives in window bounds.
    const { kind, flip, angle } = object
    if (this.paint?.kind === kind && this.paint.flip === flip && this.paint.angle === angle) return
    this.paint = { kind, flip, angle }
    if (this.ready) this.win.webContents.send('state', this.paint)
  }
}
