import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { Life } from '../src/life.mjs'
import { PetWindows } from '../src/pet-windows.mjs'
import { sampleDrag, dragTilt } from '../src/pointer.mjs'
import { windowReader, skipWindowStyle } from '../src/windows.mjs'
import { effectiveEco, sampleInterval, scanInterval, cursorInterval, delays } from '../src/preferences.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const area = { id: 'main', x: 0, y: 0, width: 1440, height: 900 }
const baseTime = new Date(2026, 5, 10, 14, 0, 0).getTime()

function team(saved = {}, now = baseTime) {
  const c = new Company(
    catalog,
    { count: 2, mode: 'free', roam: false, autoSleep: false, fullQuiet: false, ...saved },
    () => area,
    now,
    () => 0.4,
  )
  for (const a of c.actors) {
    a.life.reaction = null
    a.life.routine = null
    a.life.next = now + 600000
  }
  c.social.next = now + 600000
  c.social.groupAt = now + 600000
  c.ambient.nextAt = now
  return c
}

test('Win32 style filter skips tool windows, non-activating HUDs and click-through overlays without reading titles', () => {
  assert.equal(skipWindowStyle(0x00000000), false)
  assert.equal(skipWindowStyle(0x00080000), false) // Layered but clickable normal app window
  assert.equal(skipWindowStyle(0x00000080), true) // WS_EX_TOOLWINDOW
  assert.equal(skipWindowStyle(0x00040080), false) // WS_EX_TOOLWINDOW | WS_EX_APPWINDOW
  assert.equal(skipWindowStyle(0x08000000), true) // WS_EX_NOACTIVATE
  assert.equal(skipWindowStyle(0x00080020), true) // WS_EX_LAYERED | WS_EX_TRANSPARENT

  const styles = new Map([
    [10, 0x00000100], // Normal app
    [11, 0x00000080], // IME / floating tool window
    [12, 0x08000000], // Non-activating HUD
    [13, 0x00080020], // Click-through overlay
    [14, 0x00040080], // App window with tool flag
  ])
  let fg = 10
  const funcs = {
    GetForegroundWindow: () => fg,
    GetShellWindow: () => 1,
    IsWindowVisible: () => 1,
    IsIconic: () => 0,
    IsWindow: () => 1,
    IsZoomed: () => 0,
    GetWindowLongW: (h, idx) => {
      assert.equal(idx, -20)
      return styles.get(h) ?? 0
    },
    GetWindowThreadProcessId: (_, p) => p.writeUInt32LE(2222),
    DwmGetWindowAttribute: (_, id, buf) => {
      if (id === 9) [100, 180, 900, 760].forEach((v, i) => buf.writeInt32LE(v, 4 * i))
      else buf.fill(0)
      return 0
    },
    EnumWindows: (cb) => {
      for (const h of [10, 11, 12, 13, 14]) cb(h)
    },
  }
  const reader = windowReader(
    { screenToDipRect: (_, r) => r },
    { address: (x) => x, proto() {}, load: () => ({ func: (s) => funcs[s.match(/(\w+)\(/)[1]] }) },
  )
  const listed = reader.list()
  assert.deepEqual(
    listed.map((w) => w.id),
    ['10', '14'],
  )
  assert.equal(reader()?.id, '10')
  fg = 11
  assert.equal(reader(), null)
})

test('battery power activates eco intervals at runtime without mutating saved eco preference', () => {
  const prefs = { eco: false }
  assert.equal(effectiveEco(prefs, false), false)
  assert.equal(effectiveEco(prefs, true), true)
  assert.equal(prefs.eco, false)
  assert.ok(delays(prefs, true, false, false, true) > delays(prefs, true, false, false, false))
  assert.ok(delays(prefs, false, false, true, true) > delays(prefs, false, false, true, false))
  assert.ok(sampleInterval(prefs, true, true) > sampleInterval(prefs, true, false))
  assert.ok(scanInterval(prefs, true) > scanInterval(prefs, false))
  assert.ok(cursorInterval(prefs, true) > cursorInterval(prefs, false))
  assert.equal(delays(prefs, false, true, true, true), 1000)
})

test('ambient bus differentiates bystander reactions to a hard fall by friendship and trait', () => {
  const t = baseTime + 20000
  const friendTeam = team(
    {
      friendships: { '0-1': { times: 6, matches: 0 } },
    },
    t,
  )
  const [a, b] = friendTeam.actors
  b.body.b.x = a.body.b.x + 180
  friendTeam.tick(t + 16)
  a.body.b.y = a.body.floor - 12
  a.body.fall(0, 720)
  a.body.motion.panic = true
  friendTeam.tick(t + 50)
  assert.equal(b.view.id, 'emo_comfort')
  assert.equal(b.view.ambient, true)

  const rivalTeam = team(
    {
      friendships: { '0-1': { times: 4, matches: 3 } },
    },
    t,
  )
  const [r0, r1] = rivalTeam.actors
  r1.body.b.x = r0.body.b.x + 180
  rivalTeam.tick(t + 16)
  r0.body.b.y = r0.body.floor - 12
  r0.body.fall(0, 720)
  r0.body.motion.panic = true
  rivalTeam.tick(t + 50)
  assert.equal(r1.view.id, 'emo_giggle')
})

test('ambient yawn spreads once and never loops back to another pet', () => {
  const t = baseTime + 20000
  const c = team({ count: 3 }, t)
  const [a, b, d] = c.actors
  b.body.b.x = a.body.b.x + 140
  d.body.b.x = a.body.b.x + 280
  c.tick(t + 16)
  a.life.show('emo_yawn', '好困…', t + 20, 4000)
  c.tick(t + 30)
  const yawners = [b, d].filter((m) => m.view.id === 'emo_yawn')
  assert.equal(yawners.length, 1)
  assert.equal(yawners[0].view.ambient, true)
  // Even after cooldown expires, an ambient yawn must not trigger a secondary yawn.
  c.ambient.nextAt = t + 40
  c.ambient.byKind.yawn = t + 40
  c.tick(t + 50)
  assert.equal([b, d].filter((m) => m.view.id === 'emo_yawn').length, 1)
})

test('ambient bus handles grab, climb, bloom and overwork while respecting calm and cooldown', () => {
  const t = baseTime + 20000
  const c = team({ companions: [{ trait: 'clingy' }] }, t)
  const [a, b] = c.actors
  b.body.b.x = a.body.b.x + 160
  c.tick(t + 16)
  c.gesture(a, 'start', { x: a.body.b.x + 40, y: a.body.b.y + 80 }, t + 30, { x: 0.5, y: 0.3 })
  c.tick(t + 46)
  assert.equal(b.view.id, 'emo_pretty_please')
  c.gesture(a, 'cancel')

  // Calm mode clears queued events and never interrupts idle partners.
  const quiet = team({ mode: 'study' }, t)
  const [q0, q1] = quiet.actors
  q1.body.b.x = q0.body.b.x + 160
  quiet.tick(t + 16)
  quiet.ambient.queue('bloom', q0, t + 20)
  quiet.tick(t + 32)
  assert.notEqual(q1.view.id, 'emo_awe')

  // Overwork triggers a coffee/tea care offer from a nearby scholar/foodie.
  const work = team({ companions: [{ trait: 'scholar' }] }, t)
  const [w0, w1] = work.actors
  w1.body.b.x = w0.body.b.x + 160
  work.tick(t + 16)
  w0.life.mind.m.energy = 35
  w0.life.routine = { id: 'desk_typing', theme: '工作', story: '专注一会儿', until: t + 20000, text: '' }
  work.tick(t + 32)
  assert.equal(w1.view.id, 'code_coffee')

  // Climb attracts upward awe from below once climbing is underway.
  const climb = team({}, t)
  const [c0, c1] = climb.actors
  c0.body.b.x = 300
  c1.body.b.x = 450
  climb.tick(t + 16)
  c0.body.motion = { type: 'climb', start: t - 2000, from: { ...c0.body.b }, id: 'r1', kind: 'roof', side: 'edge' }
  c0.ledges = [{ id: 'r1', kind: 'roof', min: 280, max: 620, y: 280, edge: 280, far: 620 }]
  climb.tick(t + 32)
  assert.ok(['emo_awe', 'emo_jiayou'].includes(c1.view.id))
})

test('drag pendulum tilt follows horizontal speed, respects grip height and decays to zero on pause', () => {
  const topGrip = { grip: { x: 0.5, y: 0.25 }, samples: [{ x: 200, y: 300, t: 1000 }] }
  sampleDrag(topGrip, { x: 260, y: 300 }, 1040)
  assert.ok(dragTilt(topGrip, 1040) > 0.2)
  assert.equal(dragTilt(topGrip, 1250), 0)

  const lowGrip = { grip: { x: 0.5, y: 0.85 }, samples: [{ x: 200, y: 300, t: 1000 }] }
  sampleDrag(lowGrip, { x: 260, y: 300 }, 1040)
  assert.ok(dragTilt(lowGrip, 1040) < -0.2)

  // Live company drag updates view.lean during moves without shifting anchor logic.
  const c = team({ count: 1 }, baseTime)
  const a = c.actors[0]
  c.tick(baseTime + 16)
  c.gesture(a, 'start', { x: 300, y: 300 }, baseTime + 20, { x: 0.5, y: 0.25 })
  c.tick(baseTime + 30)
  assert.equal(a.view.id, 'drag')
  c.gesture(a, 'move', { x: 370, y: 300 }, baseTime + 60)
  assert.ok(a.view.lean > 0)
  c.tick(baseTime + 300)
  assert.equal(a.view.lean || 0, 0)
})

test('PetWindows emits a one-shot launch pulse when a hop starts', () => {
  const sent = []
  const fakeWin = () => ({
    setAlwaysOnTop() {},
    once() {},
    showInactive() {},
    hide() {},
    setBounds() {},
    setIgnoreMouseEvents() {},
    setShape() {},
    isDestroyed: () => false,
    destroy() {},
    loadFile: () => Promise.resolve(),
    webContents: {
      setWindowOpenHandler() {},
      once() {},
      on() {},
      send: (ch, payload) => sent.push({ ch, payload }),
    },
  })
  const c = team({ count: 1 }, baseTime)
  const a = c.actors[0]
  const pw = new PetWindows(fakeWin, 'pet.html')
  pw.shared = false
  pw.reconcile(c.actors, c.prefs)
  c.tick(baseTime + 16)
  pw.render(a, c.prefs, true, false, false)
  assert.equal(sent.at(-1).payload.launch, false)

  const ledge = { id: 'w1', kind: 'roof', min: 100, max: 600, y: 260, clearance: 260 }
  a.body.jump(ledge, 320, baseTime + 100)
  a.view = { id: 'drag', text: '', edgeAction: 'jump' }
  pw.render(a, c.prefs, false, false, false)
  assert.equal(sent.at(-1).payload.launch, true)

  // Subsequent frames of the same hop do not re-trigger launch.
  pw.render(a, c.prefs, true, false, false)
  assert.equal(sent.at(-1).payload.launch, false)
})

test('natural morning wakeup plays a brief stretch transition before resuming routine', () => {
  const night = new Date(2026, 5, 10, 23, 30, 0).getTime()
  const morning = new Date(2026, 5, 11, 6, 5, 0).getTime()
  const life = new Life(catalog, { autoSleep: true }, () => 0.5, night)
  const sleeping = life.visual(night, { date: new Date(night) })
  assert.equal(sleeping.id, 'life_bed_sleep')
  assert.equal(life.asleep, true)

  const woke = life.visual(morning, { date: new Date(morning) })
  assert.equal(life.asleep, false)
  assert.equal(woke.id, 'stretch_tall')
})
