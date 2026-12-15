import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {
  InputProbe,
  INPUT_GRACE_MS,
  dipRectFromPhysical,
  inputCapacity,
  inputPerchSpot,
  inputLedgeFor,
} from '../src/input-probe.mjs'
import { Company } from '../src/company.mjs'
import { pointer } from '../src/pointer.mjs'
import { MiniSubagentWindows } from '../src/mini-windows.mjs'
import { allowed, switches } from '../src/preferences.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url), 'utf8'))
const area = { id: 1, x: 0, y: 0, width: 1280, height: 720 }

test('dipRectFromPhysical handles mixed-DPI multi-monitor coordinates accurately', () => {
  const mockScreen = {
    getAllDisplays: () => [
      { bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1.25 },
      { bounds: { x: 1920, y: 0, width: 1600, height: 900 }, scaleFactor: 1.5 },
    ],
    screenToDipRect: () => {
      throw new Error('should match display directly')
    },
  }
  // Physical rect on secondary 1.5x monitor: px = 1920*1.5 = 2880 -> +300px = +200 DIP => x = 2120
  const dip = dipRectFromPhysical(mockScreen, { x: 3180, y: 750, width: 900, height: 90 })
  assert.deepEqual(dip, { x: 2120, y: 500, width: 600, height: 60 })
})

test('InputProbe retains same-window input during focus grace period, suppresses 2px jitter, and drops on window switch', () => {
  const probe = new InputProbe(null, { platform: 'win32', graceMs: INPUT_GRACE_MS })
  const t0 = 10000
  probe.parse(
    JSON.stringify({ ok: true, app: 'claude', x: 300, y: 600, w: 640, h: 64, framed: true, winId: 'w1' }),
    t0,
  )
  const first = probe.resolve(t0 + 50, 'claude', 'w1')
  assert.equal(first.x, 300)
  assert.equal(first.y, 600)
  assert.equal(first.grace, false)

  // Subpixel <= 2px jitter should be ignored
  probe.parse(
    JSON.stringify({ ok: true, app: 'claude', x: 301, y: 599, w: 641, h: 64, framed: true, winId: 'w1' }),
    t0 + 200,
  )
  const stable = probe.resolve(t0 + 210, 'claude', 'w1')
  assert.equal(stable.x, 300)
  assert.equal(stable.y, 600)

  // Focus moves to chat history within same window -> {ok:false}, kept alive during grace period
  probe.parse(JSON.stringify({ ok: false }), t0 + 400)
  const duringGrace = probe.resolve(t0 + 900, 'claude', 'w1')
  assert.ok(duringGrace)
  assert.equal(duringGrace.grace, true)
  assert.equal(duringGrace.winId, 'w1')

  // Switching to a different foreground window drops immediately
  const afterSwitch = probe.resolve(t0 + 950, 'claude', 'w2')
  assert.equal(afterSwitch, null)

  // Re-test grace timeout expiration on same window
  probe.parse(
    JSON.stringify({ ok: true, app: 'cursor', x: 400, y: 600, w: 500, h: 56, framed: true, winId: 'w3' }),
    t0 + 2000,
  )
  probe.parse(JSON.stringify({ ok: false }), t0 + 2200)
  assert.ok(probe.resolve(t0 + 2200 + INPUT_GRACE_MS - 100, 'claude', 'w3'))
  assert.equal(probe.resolve(t0 + 2200 + INPUT_GRACE_MS + 100, 'claude', 'w3'), null)
})

test('inputCapacity prevents narrow sidebar crowding and inputPerchSpot places dual guardians left/right', () => {
  assert.equal(allowed('inputPerchAlign', 'sides'), true)
  assert.equal(allowed('inputPerchAlign', 'right'), true)
  assert.equal(allowed('inputPerchAlign', 'left'), true)
  assert.equal(allowed('inputPerchAlign', 'center'), false)
  assert.ok(switches.includes('inputPerchCompact'))

  const b = { x: 200, y: 580, width: 140, height: 176 }
  const narrow = inputLedgeFor({ x: 800, y: 620, width: 200, height: 54, app: 'cursor', winId: 'n1', framed: true }, area, b)
  assert.equal(inputCapacity(narrow, 112, 2), 1)

  const wide = inputLedgeFor({ x: 240, y: 620, width: 720, height: 54, app: 'claude', winId: 'w1', framed: true }, area, b)
  assert.equal(inputCapacity(wide, 112, 2), 2)
  const first = inputPerchSpot(wide, 0, 'sides', 112)
  const second = inputPerchSpot(wide, 1, 'sides', 112)
  assert.ok(first > second + 300, 'sides alignment places first pet on right and second on left')
  assert.ok(inputPerchSpot(wide, 0, 'left', 112) < (wide.min + wide.max) / 2)
  assert.ok(inputPerchSpot(wide, 0, 'right', 112) > (wide.min + wide.max) / 2)
})

test('multi-line input growth applies smooth visual lift glide and cursor ghost/sidestep works even during active Claude session', () => {
  const t = new Date(2026, 5, 1, 15, 0).getTime()
  const c = new Company(catalog, { count: 2, gravity: true, roam: true, mode: 'free', inputPerch: 'claude' }, () => area, t)
  c.tick(t)
  const [a0, a1] = c.actors
  a0.life.reaction = null
  a1.life.reaction = null

  c.setInputRect({ x: 260, y: 630, width: 720, height: 60, app: 'claude', winId: 'w9', framed: true }, t + 100)
  // Let both pets jump onto the wide input box in 'sides' guardian formation
  for (let ms = 600; ms <= 3200; ms += 30) c.tick(t + ms)
  assert.equal(a0.body.support?.kind, 'input')
  assert.equal(a1.body.support?.kind, 'input')
  assert.ok(Math.abs(a0.body.b.x - a1.body.b.x) > 300, 'dual mascots should stand as left/right guardians')

  // Multi-line typing grows input box up by 48px -> physics updates immediately + visual glide softens jump
  const oldY = a0.body.b.y
  c.setInputRect({ x: 260, y: 582, width: 720, height: 108, app: 'claude', winId: 'w9', framed: true }, t + 3300)
  assert.equal(a0.body.b.y, oldY - 48)
  assert.ok(a0.inputLift < -40, 'should initialize smooth negative visual lift offset')
  for (let ms = 3330; ms <= 3900; ms += 30) c.tick(t + ms)
  assert.equal(a0.inputLift, 0, 'visual lift should decay cleanly to zero')

  // Active Claude session should NOT block cursor ghost fade & sidestep on input box
  c.signal('sess-active-1234', 'write', t + 4000)
  assert.ok(a0.life.sessions.size > 0)
  const cx = a0.body.b.x + a0.body.b.width / 2
  const cy = a0.body.b.y + 64 + 60
  pointer(c, { x: cx, y: cy }, t + 4100)
  pointer(c, { x: cx + 2, y: cy + 1 }, t + 4200)
  assert.ok((a0.inputGhostUntil || 0) > t + 4200, 'hovering over pet on input should trigger translucent ghost fade')
  assert.equal(a0.body.motion?.type, 'walk', 'pet on input should still sidestep cursor even while Claude is busy')

  // Moving cursor away clears ghost immediately
  pointer(c, { x: 40, y: 40 }, t + 4250)
  assert.equal(a0.inputGhostUntil, 0)
})

test('MiniSubagentWindows dynamically tracks input movement/growth and drops to floor when host input disappears', () => {
  const created = []
  const minis = new MiniSubagentWindows(() => {
    const w = {
      destroyed: false,
      visible: true,
      bounds: null,
      setIgnoreMouseEvents() {},
      setAlwaysOnTop() {},
      once(ev, fn) {
        if (ev === 'ready-to-show') fn()
      },
      loadFile: () => Promise.resolve(),
      showInactive() {
        this.visible = true
      },
      hide() {
        this.visible = false
      },
      isVisible() {
        return this.visible
      },
      isDestroyed() {
        return this.destroyed
      },
      setBounds(b) {
        this.bounds = b
      },
      destroy() {
        this.destroyed = true
      },
      webContents: { send() {} },
    }
    created.push(w)
    return w
  }, 'mini.html')

  const anchor = {
    body: { area, b: { x: 400, y: 500, width: 140, height: 176 } },
    inputLedge: {
      id: 'input:w7',
      rect: { x: 300, y: 600, width: 640, height: 60 },
    },
  }
  assert.equal(minis.spawn('sub-input', anchor, 1000), true)
  // Land on input border
  for (let i = 1; i <= 90; i++) minis.step(0.03, 1000 + i * 30, false, true)
  const m = minis.minis.get('sub-input')
  assert.equal(m.working, true)
  assert.equal(m.onInput, true)
  const oldX = m.x
  const oldY = m.y

  // Move host window right by 100px and grow input box up by 40px
  minis.syncInput({ x: 400, y: 560, width: 640, height: 100, app: 'claude', winId: 'w7', framed: true })
  for (let i = 1; i <= 25; i++) minis.step(0.02, 4000 + i * 20, false, true)
  assert.ok(Math.abs(m.x - (oldX + 100)) < 2, 'mini Clawd should move horizontally with input box')
  assert.ok(Math.abs(m.y - (oldY - 40)) < 2, 'mini Clawd should rise smoothly with taller input box')

  // Host window switched / input disappeared -> drops gracefully to desktop floor
  minis.syncInput(null)
  assert.equal(m.onInput, false)
  assert.equal(m.working, false)
  for (let i = 1; i <= 60; i++) minis.step(0.03, 5000 + i * 30, false, true)
  assert.equal(m.working, true)
  assert.equal(m.y, area.y + area.height - 60)
})

test('pets stay perched on non-Claude input box when focus moves away (same window, desktop, side-by-side) and only leave when covered or minimized', () => {
  const t = new Date(2026, 5, 1, 15, 0).getTime()
  const c = new Company(
    catalog,
    { count: 1, gravity: true, roam: true, mode: 'free', inputPerch: 'all' },
    () => area,
    t,
  )
  c.tick(t)
  const a = c.actors[0]
  a.life.reaction = null

  // Host window on right half of screen (e.g. browser / chat app / IDE)
  const hostWin = { id: 'win-browser', x: 600, y: 80, width: 640, height: 600, maximized: false }
  c.surface(hostWin, t + 50, [hostWin])
  c.setInputRect(
    { x: 630, y: 590, width: 580, height: 56, app: 'chrome', winId: 'win-browser', framed: true },
    t + 60,
  )
  // Pet hops onto the input border
  for (let ms = 500; ms <= 2200; ms += 30) c.tick(t + ms)
  assert.equal(a.body.support?.kind, 'input')

  // 1. User clicks elsewhere inside the same window -> caret gone, UIA reports null
  c.setInputRect(null, t + 2500)
  c.tick(t + 2600)
  assert.equal(a.body.support?.kind, 'input', 'should stay perched when clicking elsewhere in same window')

  // 2. User clicks empty desktop -> foreground rect is null, hostWin still visible in stack
  c.surface(null, t + 3000, [hostWin])
  c.setInputRect(null, t + 3100)
  c.tick(t + 3200)
  assert.equal(a.body.support?.kind, 'input', 'should stay perched when clicking empty desktop')

  // 3. User focuses a side-by-side window on the left (does NOT cover hostWin input)
  const leftWin = { id: 'win-left', x: 20, y: 80, width: 540, height: 600, maximized: false }
  c.surface(leftWin, t + 3500, [leftWin, hostWin])
  c.setInputRect(null, t + 3600)
  c.tick(t + 3700)
  assert.equal(a.body.support?.kind, 'input', 'should stay perched when focusing non-overlapping side-by-side window')

  // 4. User moves hostWin slightly while unfocused -> remembered input follows smoothly
  const movedHost = { ...hostWin, x: 560, y: 60 }
  c.surface(leftWin, t + 4000, [leftWin, movedHost])
  c.tick(t + 4030)
  assert.equal(a.body.support?.kind, 'input')
  assert.equal(c.inputRect.x, 590)
  assert.equal(c.inputRect.y, 570)

  // 5. Another window overlaps and covers the input box -> pet gracefully leaves perch
  const coverWin = { id: 'win-cover', x: 520, y: 60, width: 700, height: 620, maximized: false }
  c.surface(coverWin, t + 4500, [coverWin, movedHost])
  c.tick(t + 4530)
  assert.equal(c.inputRect, null)
  assert.notEqual(a.body.support?.kind, 'input', 'should leave input perch once covered by another window')

  // 6. Frozen companion views (e.g. study/read mode) must not throw when inputLift applies
  const c2 = new Company(
    catalog,
    { count: 1, gravity: true, roam: true, mode: 'study', inputPerch: 'all' },
    () => area,
    t,
  )
  c2.tick(t)
  const a2 = c2.actors[0]
  c2.surface(hostWin, t + 50, [hostWin])
  c2.setInputRect(
    { x: 630, y: 590, width: 580, height: 56, app: 'chrome', winId: 'win-browser', framed: true },
    t + 60,
  )
  a2.body.support = a2.inputLedge
  a2.body.b.x = a2.inputLedge.max
  a2.body.b.y = a2.inputLedge.y
  c2.setInputRect(
    { x: 630, y: 550, width: 580, height: 96, app: 'chrome', winId: 'win-browser', framed: true },
    t + 100,
  )
  assert.doesNotThrow(() => c2.tick(t + 130))
  assert.ok(Number.isFinite(a2.view.lift))
})
