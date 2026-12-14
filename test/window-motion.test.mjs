import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { windowReader } from '../src/windows.mjs'
import { exposed, explore } from '../src/explore.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const t = new Date(2026, 6, 1, 12).getTime()
const area = { x: 0, y: 0, width: 1440, height: 900, id: 'main' }
const roof = { id: 'w', x: 120, y: 400, width: 510, height: 380 }
function home(count = 1) {
  const h = new Company(
    catalog,
    { count, mode: 'play', social: false, roam: true, perch: true, gravity: true },
    () => area,
    t - 10000,
    () => 0.5,
  )
  h.tick(t)
  h.nextTrip = Infinity
  for (const a of h.actors) {
    a.life.next = t + 60000
    a.life.routine = a.life.reaction = null
    a.body.free()
  }
  return h
}
function perch(h, rect = roof) {
  h.surface(rect, t)
  const a = h.actors[0]
  a.body.support = a.ledge
  Object.assign(a.body.b, { x: 350, y: a.ledge.y })
  a.perchedAt = t
  return a
}

test('an offset split follows a moving narrow gap and peeks to both sides', () => {
  const h = home(),
    a = h.actors[0]
  const split = (x, at) =>
    h.surface({ ...area, id: 'left', width: x }, at, [
      { ...area, id: 'right', x: x + 8, width: area.width - x - 8 },
    ])
  split(530, t)
  h.nextTrip = t
  h.trip = 1
  explore(h, t)
  assert.equal(a.body.motion.side, 'seam')
  split(580, t + 2000)
  h.tick(t + 3200)
  const center = () => a.body.b.x + a.body.b.width / 2
  assert.equal(center(), 584)
  h.tick(t + 6250)
  const first = a.view.sidePeek
  assert.equal(Math.sign(center() - 584), first)
  h.tick(t + 7750)
  assert.equal(a.view.sidePeek, -first)
  assert.equal(Math.sign(center() - 584), -first)
  h.prefs.mode = 'study'
  h.tick(t + 7800)
  assert.ok(!a.view.sidePeek && !a.view.edgeAction)
  assert.notEqual(a.body.motion?.type, 'climb')
  const separate = exposed(
    [
      { ...area, width: 450 },
      { ...area, id: 'two', x: 740, width: 700 },
    ],
    a.body,
  )
  assert.ok(!separate.some((l) => l.seam))
})
test('full-screen edge walk stays on its side and the hanging pet pushes away from the wall', () => {
  for (const right of [true, false]) {
    const h = home(),
      a = perch(h, area),
      b = a.body
    b.b.x = right ? a.ledge.max : a.ledge.min
    h.trip = 2
    h.nextTrip = t
    h.tick(t)
    assert.equal(b.motion.purpose, 'rim')
    for (let i = 1; i <= 90; i++) h.tick(t + i * 50)
    assert.ok(right ? b.b.x > a.ledge.max * 0.75 : b.b.x < a.ledge.max * 0.25)
    h.nextTrip = t + 5000
    h.tick(t + 5000)
    h.tick(t + 11000)
    assert.equal(a.view.edgeAction, 'hang')
    h.tick(t + 12100)
    assert.equal(b.motion.type, 'air')
    assert.equal(Math.sign(b.motion.vx), right ? -1 : 1)
  }
})
test('translation grips briefly, steady motion relaxes and a fast fling startles', () => {
  const h = home(),
    a = perch(h)
  h.surface({ ...roof, x: roof.x + 60 }, t + 150)
  h.tick(t + 160)
  assert.equal(a.view.edgeAction, 'hang')
  assert.equal(a.view.lean, -1)
  assert.equal(a.body.b.x, 410)
  h.tick(t + 760)
  assert.ok(!a.view.edgeAction)
  h.surface({ ...roof, x: roof.x + 60 }, t + 800)
  h.surface({ ...roof, x: roof.x + 275 }, t + 950)
  h.tick(t + 951)
  assert.ok(a.body.motion.vx > 0)
  assert.equal(a.view.id, 'emo_shock_jump')
})
test('closing a window gives a moment of surprise, covering it does not', () => {
  for (const why of ['closed', 'covered', 'unknown']) {
    const h = home(),
      a = perch(h),
      y = a.body.b.y
    h.surface(null, t + 100, [], () => why)
    h.tick(t + 250)
    if (why === 'closed') {
      assert.equal(a.body.b.y, y)
      assert.equal(a.view.id, 'emo_confused')
      h.tick(t + 400)
      assert.equal(a.view.id, 'emo_shock_jump')
      assert.ok(a.body.b.y > y)
    } else {
      assert.ok(a.body.b.y > y)
      assert.equal(a.view.id, 'drag')
    }
  }
})
test('minimizing chooses an exposed reachable roof and refuses an unreachable one', () => {
  for (const x of [620, 1190]) {
    const h = home(),
      a = perch(h)
    const other = { ...roof, x, width: 240, id: 'other', y: 310 }
    h.surface(other, t + 100, [], () => 'minimized')
    if (x > 1000) {
      assert.equal(a.body.motion.type, 'air')
      assert.ok(a.body.motion.panic)
    } else {
      assert.equal(a.body.motion.rescue, 'other')
      h.tick(t + 200)
      assert.equal(a.view.edgeAction, 'jump')
      h.tick(t + 1000)
      assert.equal(a.body.support.id, 'other')
    }
  }
})
test('a manual grab cancels hovering and quiet mode prevents a rescue jump', () => {
  const h = home(),
    a = perch(h)
  h.surface(null, t + 100, [], () => 'closed')
  h.gesture(a, 'start', { x: 430, y: 358 }, t + 101)
  h.tick(t + 110)
  assert.equal(a.view.id, 'drag')
  assert.equal(a.body.motion, null)
  const other = home(),
    b = perch(other)
  other.prefs.mode = 'study'
  other.tick(t + 150)
  other.surface({ ...roof, id: 'new' }, t + 180, [], () => 'minimized')
  assert.equal(b.body.motion.type, 'air')
  assert.ok(!b.body.motion.panic)
})
test('Win32 lifecycle check distinguishes a closed, minimized and occluded support without reading content', () => {
  let alive = true,
    minimized = false
  const funcs = {
    GetForegroundWindow: () => 2,
    GetShellWindow: () => 1,
    IsWindowVisible: () => 1,
    IsIconic: () => minimized,
    IsWindow: () => alive,
    IsZoomed: () => 0,
    GetWindowThreadProcessId: (_, p) => p.writeUInt32LE(2222),
    DwmGetWindowAttribute: (_, id, buf) => {
      if (id === 9) [100, 190, 800, 780].forEach((v, i) => buf.writeInt32LE(v, 4 * i))
      else buf.fill(0)
      return 0
    },
    EnumWindows: (cb) => {
      if (alive) cb(2)
    },
  }
  const reader = windowReader(
    { screenToDipRect: (_, r) => r },
    { address: (x) => x, proto() {}, load: () => ({ func: (s) => funcs[s.match(/(\w+)\(/)[1]] }) },
  )
  assert.equal(reader.list().length, 1)
  assert.equal(reader.status('2'), 'covered')
  minimized = true
  assert.equal(reader.list().length, 0)
  assert.equal(reader.status('2'), 'minimized')
  alive = false
  assert.equal(reader.status('2'), 'closed')
  assert.equal(reader.status('3'), 'unknown')
})

test('cached background coordinates do not turn a slow drag into a fling', () => {
  const h = home()
  const foreground = { ...roof, id: 'fore', x: 880, width: 450 }
  h.surface(foreground, t, [roof], undefined, t)
  const a = h.actors[0]
  a.body.support = a.ledges.find((l) => l.id === roof.id)
  Object.assign(a.body.b, { x: 350, y: a.body.support.y })
  h.surface(foreground, t + 850, [roof], undefined, t)
  h.surface(foreground, t + 1000, [{ ...roof, x: roof.x + 185 }], undefined, t + 1000)
  assert.equal(a.body.support.id, roof.id)
  assert.equal(a.body.b.x, 535)
  assert.ok(!a.gripUntil)
})
