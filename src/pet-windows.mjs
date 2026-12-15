import { pathToFileURL } from 'node:url'
import { Strokes } from './presence.mjs'
import { spriteBox } from './physics.mjs'
import { fitInk } from './gif-fit.mjs'
const labels = {
  idle: '自在发呆',
  roam: '散步中',
  drag: '腾空中',
  wake: '睡醒了',
  dizzy: '晕乎乎',
  yawn: '打哈欠',
}

export function signalToneFor(kind) {
  if (!kind) return ''
  if (kind === 'permission' || kind === 'error' || kind === 'limit') return 'alert'
  if (kind === 'write' || kind === 'plan' || kind === 'todo') return 'write'
  if (kind === 'run' || kind === 'subagent' || kind === 'done' || kind === 'subdone') return 'run'
  return 'think'
}

export function describe(a) {
  if (a.view.directAsset) {
    return {
      ...a.view,
      asset: a.view.directAsset,
      label: a.view.directTitle || labels[a.view.id] || '表演中',
    }
  }
  const item = a.life.items.get(a.view.id)
  const asset = item
    ? (a.life.prefs.dark && item.dark) || item.file
    : 'assets/' + a.view.id + (['idle', 'drag', 'roam'].includes(a.view.id) ? '.svg' : '.apng')
  return { ...a.view, asset, label: a.view.directTitle || item?.title || labels[a.view.id] }
}

// The native grab frame stays square. Only the painted image, petting and
// feeding use the fitted rectangle. A ledge is 1/12 above the Clawd frame base.
// When measured ink bounds are available, align the visible bottom of custom GIFs
// to the same foot baseline as Clawd so dual mascots stand level side by side.
export function gifBox(size, aspect, perched, percent = 100, ink = null) {
  const foot = perched ? Math.round((size * 11) / 12) : size
  const scale = percent >= 50 && percent <= 100 ? percent / 100 : 1
  const width = Math.max(1, Math.round(Math.min(size, foot * aspect) * scale))
  const height = Math.max(1, Math.round(Math.min(foot, size / aspect) * scale))
  let top = foot - height
  if (Array.isArray(ink) && ink.length === 4 && Number.isFinite(ink[3])) {
    // inkBounds() pads bottom by ceil(32 * 0.08) / 32 (~0.09375); recover visible bottom.
    const visualBottom = Math.max(0.5, Math.min(1, ink[3] - 0.09))
    const targetFoot = perched ? Math.round(size * 0.905) : Math.round(size * 0.94)
    const aligned = Math.round(targetFoot - visualBottom * height)
    top = Math.max(0, Math.min(size - Math.round(visualBottom * height), aligned))
  }
  return { width, height, top }
}

// One transparent surface per pet, one cursor sample for the whole group.
// Only position updates run at motion speed. Send art to the renderer on change.
export class PetWindows {
  constructor(create, html, defaults = {}) {
    this.create = create
    this.html = html
    this.defaults = defaults
    this.entries = new Map()
    this.pending = new Map()
    this.serial = 0
    this.hidden = false
    this.shared = true
  }
  options(actor) {
    return {
      ...this.defaults,
      ...actor.body.b,
      transparent: true,
      hasShadow: false,
      skipTaskbar: true,
      focusable: false,
      backgroundColor: '#00000000',
      title: 'Clawd ' + (actor.id + 1),
    }
  }
  reconcile(actors, prefs) {
    this.actors = actors
    this.prefs = prefs
    for (const [name, actor] of this.pending) if (!actors.includes(actor)) this.pending.delete(name)
    // Close dependent windows before the opener, including on long hides.
    for (const [actor, entry] of [...this.entries].reverse()) {
      if (actors.includes(actor)) continue
      this.entries.delete(actor)
      if (!entry.win.isDestroyed()) entry.win.destroy()
    }
    const [primary] = actors
    if (!primary) return
    if (!this.entries.has(primary)) this.standalone(primary, this.shared)
    for (const actor of actors.slice(1)) {
      if (this.entries.has(actor) || [...this.pending.values()].includes(actor)) continue
      if (this.shared) this.request(primary, actor)
      else this.standalone(actor)
    }
  }
  attach(actor, win) {
    win.setAlwaysOnTop(this.prefs.top, 'floating')
    const entry = { win, strokes: new Strokes(), ready: false, ignore: false }
    this.entries.set(actor, entry)
    win.once('ready-to-show', () => {
      if (win.isDestroyed()) return
      entry.ready = true
      if (!this.hidden) win.showInactive()
    })
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.once('render-process-gone', () => {
      if (!this.shared || this.entries.get(actor) !== entry) return
      // Rebuild once with independent renderers if the shared one dies.
      this.shared = false
      const { actors, prefs } = this
      this.reconcile([], prefs)
      this.onLost?.()
      if (!this.hidden) this.reconcile(actors, prefs)
    })
  }
  standalone(actor, primary = false) {
    const win = this.create(this.options(actor))
    this.attach(actor, win)
    if (primary) {
      const web = win.webContents
      const url = pathToFileURL(this.html).href
      web.setWindowOpenHandler((details) => {
        const child = this.pending.get(details.frameName)
        if (!child || details.url !== url || web.getURL() !== url) return { action: 'deny' }
        return { action: 'allow', overrideBrowserWindowOptions: this.options(child) }
      })
      web.on('did-create-window', (child, { frameName }) => {
        const member = this.pending.get(frameName)
        if (!member) return child.destroy()
        this.pending.delete(frameName)
        this.attach(member, child)
      })
    }
    win.loadFile(this.html).catch((error) => {
      if (!win.isDestroyed()) console.error(error)
    })
  }
  // Same-origin popups can share a renderer while retaining separate native
  // bounds, pointer capture and IPC identities. Only the main process assigns names.
  async request(primary, actor) {
    const web = this.entries.get(primary).win.webContents
    const name = 'clawd-' + ++this.serial
    this.pending.set(name, actor)
    try {
      await web.executeJavaScript("!!window.open('pet.html', '" + name + "')")
    } catch (error) {
      if (this.pending.has(name)) console.warn('伙伴窗口改为独立加载', error.message)
    }
    // did-create-window precedes the reply. Shrinking the group or hiding
    // the pets also cancels outstanding requests.
    if (this.pending.delete(name)) this.standalone(actor)
  }
  actorFor(sender) {
    for (const [actor, { win }] of this.entries) if (win.webContents === sender) return actor
  }
  at({ x, y }) {
    if (this.hidden) return
    let nearest,
      best = Infinity
    for (const [a, entry] of this.entries) {
      if (!entry.ready || !entry.layout) continue
      const { size, top } = entry.layout,
        b = a.body.b
      const art = entry.hitBox ?? entry.art
      const dx = x - b.x - b.width / 2 - (art?.offset || 0),
        dy = y - b.y - top - (art ? art.top + art.height / 2 : size * 0.65) + (a.view.lift || 0)
      const distance = Math.hypot(dx, dy)
      if (
        Math.abs(dx) < (art ? art.width / 2 : size * 0.45) &&
        Math.abs(dy) < (art ? art.height / 2 : size * 0.35) &&
        distance < best
      ) {
        best = distance
        nearest = a
      }
    }
    return nearest
  }
  show(show) {
    this.hidden = !show
    for (const { win, ready } of this.entries.values()) if (ready) show ? win.showInactive() : win.hide()
  }
  top(on) {
    for (const { win } of this.entries.values()) {
      if (!win.isDestroyed()) win.setAlwaysOnTop(on, 'floating', on ? 1 : 0)
    }
  }
  raise(on) {
    for (const { win, ready } of this.entries.values()) {
      if (!ready || win.isDestroyed()) continue
      if (on) win.setAlwaysOnTop(true, 'floating', 1)
      else win.moveTop?.()
    }
  }
  render(a, p, force, parked, calm = parked, nightTheme = false) {
    const entry = this.entries.get(a)
    if (!entry) return // The requested child is still loading.
    const { win, last } = entry
    if (p.pass !== entry.pass) {
      entry.pass = p.pass
      entry.ignore = p.pass
      win.setIgnoreMouseEvents(p.pass)
    }
    const quiet = p.quiet || parked || (p.activityLevel === 1 && !a.view.serial)
    const { hat, dark, gifScale, gait, persona, gifFlip } = a.life.prefs
    const gifSet = a.life.prefs.gifSet
    const perched = !!gifSet && !!a.body.support
    force ||=
      entry.gifSet !== gifSet ||
      entry.perched !== perched ||
      entry.gifScale !== gifScale ||
      entry.gait !== gait ||
      entry.persona !== persona
    entry.gifScale = gifScale
    entry.gait = gait
    entry.persona = persona
    entry.perched = perched
    entry.gifSet = gifSet
    force ||=
      quiet !== entry.quiet ||
      hat !== entry.hat ||
      dark !== entry.dark ||
      p.sound !== entry.sound ||
      p.eco !== entry.eco
    entry.hat = hat
    entry.dark = dark
    entry.sound = p.sound
    entry.eco = p.eco
    entry.quiet = quiet
    const { x, y, width, height } = a.body.b
    const left = Math.round(x),
      top = Math.round(y)
    // At fractional DPI, setPosition can reuse an outward-rounded native size
    // on every move. Keep the window and the hit test on the same DIP bounds.
    if (!last || left !== last.x || top !== last.y || width !== last.width || height !== last.height) {
      entry.last = { x: left, y: top, width, height }
      win.setBounds(entry.last)
    }
    // Only text-free walking sprites (or explicitly text-free custom art) have a facing.
    // Never mirror a GIF with lettering, a device, or an asymmetric prop.
    const walking = a.view.id === 'roam' && (!gifSet || (Array.isArray(gifFlip) && gifFlip.length > 0))
    const m = a.body.motion
    const direction = walking ? Math.sign(m?.type === 'walk' ? m.x - x : left - (last?.x ?? left)) : 0
    const facing = walking ? direction || entry.facing || 1 : 1
    const still = !!(calm || p.eco || p.paused)
    const impact = a.touchdown && entry.contact !== a.touchdownAt ? a.touchdown : 0
    if (impact) entry.contact = a.touchdownAt
    const launch = m?.type === 'hop' && entry.launchAt !== m.start
    if (launch) entry.launchAt = m.start
    const rawCue = a.cue && entry.cueAt !== a.cue.at ? a.cue.kind : null
    if (rawCue) entry.cueAt = a.cue.at
    const cue = quiet ? null : rawCue
    const chroma =
      persona === 'sneki' &&
      !quiet &&
      !p.eco &&
      (a.view.music || a.view.id === 'emo_smug_shades' || a.view.id === 'emo_victory_dance' || a.view.id === 'code_passed')
    const signalTone = !quiet && a.life.sessions.size > 0 && a.view.kind
      ? signalToneFor(a.view.kind)
      : chroma
        ? 'chroma'
        : ''
    const edgeHidden = !!(a.view.peek || a.view.sidePeek || a.view.conceal || a.view.clingSide || m?.type === 'climb' || m?.type === 'cling')
    const airborne = !!(a.drag || m?.type === 'air' || m?.type === 'hop' || m?.type === 'travel')
    const onInput = a.body.support?.kind === 'input'
    const shadow = edgeHidden ? 'none' : airborne ? 'air' : onInput ? 'input' : 'ground'
    const inputCompact = !a.drag && onInput && p.inputPerchCompact !== false
    const ghost = !a.drag && onInput && (a.inputGhostUntil || 0) > Date.now()
    const thinking =
      !quiet &&
      !p.eco &&
      a.life.sessions.size > 0 &&
      ['think', 'plan', 'read', 'search', 'compact'].includes(a.view.kind)
    const bloat =
      !quiet && !p.eco && p.contextBloat !== false ? Math.round((a.bloat || 0) * 100) / 100 : 0
    const night = !!nightTheme
    force ||=
      entry.facing !== facing ||
      entry.still !== still ||
      !!impact ||
      launch ||
      !!cue ||
      entry.signalTone !== signalTone ||
      entry.shadow !== shadow ||
      entry.inputCompact !== inputCompact ||
      entry.ghost !== ghost ||
      entry.thinking !== thinking ||
      entry.bloat !== bloat ||
      entry.night !== night
    entry.facing = facing
    entry.still = still
    entry.signalTone = signalTone
    entry.shadow = shadow
    entry.inputCompact = inputCompact
    entry.ghost = ghost
    entry.thinking = thinking
    entry.bloat = bloat
    entry.night = night
    const layout = spriteBox(a.body)
    const changed = layout.size !== entry.layout?.size || layout.top !== entry.layout.top
    entry.layout = layout
    if (!force && !changed && entry.view === a.view) return
    entry.view = a.view
    const key = JSON.stringify(a.view)
    if (!force && !changed && entry.key === key) return
    entry.key = key
    const view = describe(a)
    let custom = null
    if (gifSet && this.gifs && !view.directAsset) {
      if (view.directGif && this.gifs.info(view.directGif)) {
        const info = this.gifs.info(view.directGif)
        custom = { key: view.directGif, slot: view.directSlot || 'react', ...info }
      } else {
        custom = this.gifs.resolve(gifSet, view, (entry.choices ??= {}))
      }
    }
    entry.gifKey = custom?.key
    const old = entry.art
    entry.gifSlot = custom?.slot
    const art = (entry.art = custom && gifBox(layout.size, custom.aspect, perched, gifScale, custom.ink))
    entry.hitBox = custom && fitInk(art, custom.ink)
    if (custom) {
      view.asset = custom.url
      view.custom = true
      view.art = art
      view.hitBox = entry.hitBox
      if (!custom.ink) view.measure = custom.key
      if (view.id === 'roam') {
        view.gait = gait
        if (Array.isArray(gifFlip) && gifFlip.includes(custom.key)) view.canFlip = true
      }
    }
    const bubble = !!a.view.text && !quiet && layout.top >= 60
    const resized = old?.width !== art?.width || old?.height !== art?.height || old?.top !== art?.top
    if (
      process.platform === 'linux' &&
      (changed || resized || bubble !== entry.bubble || width !== last?.width)
    ) {
      entry.bubble = bubble
      const { size, top } = layout
      const regions = [
        {
          x: Math.floor((width - (art?.width ?? size)) / 2),
          y: top + (art?.top ?? 0),
          width: art?.width ?? size,
          height: art?.height ?? size,
        },
      ]
      if (bubble) regions.push({ x: 0, y: 0, width, height: 65 })
      win.setShape(regions)
    }
    win.webContents.send('state', {
      layout,
      facing,
      impact,
      launch,
      cue,
      signalTone,
      shadow,
      inputCompact,
      ghost,
      thinking,
      bloat,
      still,
      member: a.id,
      prefs: { hat: a.life.prefs.hat, sound: p.sound, quiet, eco: p.eco, persona, night },
      view,
    })
  }
  look({ x, y }, now, enabled, stroke) {
    for (const [a, entry] of this.entries) {
      if (a.drag || !entry.ready || entry.pass || !entry.layout) continue
      const { win } = entry,
        b = a.body.b
      const art = entry.hitBox ?? entry.art
      const { size, top } = entry.layout,
        dx = x - b.x - b.width / 2 - (art?.offset || 0),
        dy = y - b.y - top - (art ? art.top + art.height / 2 : size * 0.68) + (a.view.lift || 0)
      const hit = art
        ? Math.abs(dx) < art.width / 2 && Math.abs(dy) < art.height / 2
        : Math.abs(dx) < size * 0.39 && dy > -size * 0.43 && dy < size * 0.29
      if (process.platform !== 'linux' && entry.ignore === hit) {
        entry.ignore = !hit
        win.setIgnoreMouseEvents(entry.ignore, { forward: true })
      }
      if (hit && a.body.motion?.type === 'walk' && !a.duet && !a.body.motion.purpose) {
        a.body.motion = null
        a.life.routine = null
      }
      if (enabled && !a.duet && !a.life.asleep && !a.body.motion && !a.life.sessions.size) {
        const level = art
          ? entry.strokes.sample((dx / art.width) * size, (dy / art.height) * size, size, now)
          : entry.strokes.sample(dx, dy, size, now)
        if (level) stroke(a, level)
      }
      // Hit testing and strokes stay active for GIFs. Only idle SVG eyes
      // can actually consume a gaze update.
      if (entry.view.id !== 'idle' || entry.still || art) continue
      const watching = Math.abs(dx) < size * 3.8 && Math.abs(dy) < size * 3
      const ex = watching ? Math.round(Math.tanh(dx / size) * 8) : 0,
        ey = watching ? Math.round(Math.tanh(dy / size) * 6) : 0
      if (ex !== entry.ex || ey !== entry.ey) {
        entry.ex = ex
        entry.ey = ey
        win.webContents.send('look', ex, ey, hit)
      }
    }
  }
}
