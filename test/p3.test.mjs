import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Body, landingSpot, yieldSpace, release } from '../src/physics.mjs'
import { Company } from '../src/company.mjs'
import { PetWindows } from '../src/pet-windows.mjs'
import { pointer, sampleDrag } from '../src/pointer.mjs'

const area = { id: 'a', x: 0, y: 0, width: 1440, height: 900 }
const start = new Date(2026, 6, 1, 10).getTime()
const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const home = (count = 1) =>
  new Company(
    catalog,
    { mode: 'free', social: false, count },
    () => area,
    start,
    () => 0.5,
  )
const pet = () => new Body({ x: 420, y: 724, width: 210, height: 176 }, area)

test('a walk eases into a stride and brakes, even with a moving target', () => {
  for (const dt of [0.016, 0.02, 0.034, 0.05]) {
    const body = pet(),
      distances = []
    body.walk(620, 100)
    for (let i = 0; i < 200 && body.motion; i++) {
      const x = body.b.x
      if (i < 20) body.walk(620, 100)
      body.advance(dt, start + i * dt * 1000)
      distances.push(body.b.x - x)
    }
    const top = Math.max(...distances)
    assert.equal(body.b.x, 620)
    assert.ok(distances.every((d) => d > 0))
    assert.ok(distances[0] < top / 4 && distances.at(-1) < top / 2)
    assert.ok(Math.abs(top - 100 * dt) < 0.001)
  }
})

test('a hop descends onto high and low ledges and never crosses the ceiling', () => {
  for (const dest of [0, 10, 110, 270, 695, 724]) {
    const b = pet()
    const target = { id: 'w', min: 100, max: 600, y: dest, kind: 'roof' }
    b.jump(target, 320, start)
    let low = b.b.y
    for (let t = 0; t < 780; t += 10) {
      b.advance(0.01, start + t, target)
      assert.ok(b.b.y >= 0 && b.b.y <= b.floor)
      low = Math.min(low, b.b.y)
    }
    if (dest > 0) assert.ok(low < b.b.y && b.b.y < dest)
    assert.equal(b.advance(0.01, start + 780, target), 'perch')
    assert.equal(b.b.y, dest)
  }
})

test('a late arrival makes the walker brake without pushing a sleeping neighbour', () => {
  const [a, b] = home(2).actors
  a.body.b.x = 120
  b.body.b.x = 430
  b.life.asleep = true
  a.body.walk(650)
  for (let i = 0; i < 200 && a.body.motion; i++) {
    yieldSpace(a, [a, b])
    a.body.advance(0.02, start + i * 20)
  }
  assert.equal(b.body.b.x, 430)
  assert.equal(a.body.motion, null)
  assert.ok(Math.abs(430 - a.body.b.x - 112 * 1.02) < 0.01)
  const ledge = { min: 300, max: 760 }
  const x = landingSpot(a, [a, b], ledge, 435, b.body.b.y)
  assert.equal(x, 542)
  assert.equal(landingSpot(a, [a, b], { min: 400, max: 460 }, 435, b.body.b.y), undefined)
})

test('shaking works vertically or horizontally and stays bounded at high mouse polling rates', () => {
  for (const axis of ['x', 'y'])
    for (const dt of [1, 4, 10, 16]) {
      const drag = { samples: [{ x: 0, y: 0, t: 0 }] }
      for (let t = dt; t <= 2400; t += dt) {
        sampleDrag(drag, { x: 0, y: 0, [axis]: Math.sin((t * Math.PI) / 160) * (t < 1200 ? 5 : 60) }, t)
        if (t <= 1200) assert.ok(!drag.shaken)
      }
      assert.ok(drag.shaken)
      assert.ok(drag.samples.length <= 128)
      assert.deepEqual(release(drag.samples, 2650), { vx: 0, vy: 0 })
    }
})

test('a fast sweep crossing between samples startles an idle pet only once, never in study', () => {
  for (const mode of ['free', 'study']) {
    const h = home(),
      [a] = h.actors
    a.body.b.x = 400
    h.prefs.mode = mode
    h.tick(start + 5000)
    pointer(h, { x: 300, y: 861 }, start + 5100)
    pointer(h, { x: 710, y: 861 }, start + 5180)
    assert.equal(a.life.reaction?.id === 'emo_shock_jump', mode === 'free')
    const reaction = a.life.reaction
    pointer(h, { x: 300, y: 861 }, start + 5250)
    assert.equal(a.life.reaction, reaction)
  }
})

test('walks turn, GIFs stay upright, only idle pets receive gaze, impacts play once', () => {
  const h = home(),
    [a] = h.actors,
    windows = new PetWindows()
  const states = [],
    looks = []
  const win = {
    setBounds() {},
    setShape() {},
    setIgnoreMouseEvents() {},
    webContents: {
      send: (kind, ...args) => (kind === 'look' ? looks.push(args) : states.push(args[0])),
    },
  }
  windows.entries.set(a, { win, ready: true })
  a.view = { id: 'roam' }
  a.body.walk(400)
  windows.render(a, h.prefs)
  assert.equal(states.at(-1).facing, -1)
  a.body.walk(1230)
  windows.render(a, h.prefs)
  assert.equal(states.at(-1).facing, 1)
  a.body.motion = null
  a.view = { id: 'desk_typing' }
  windows.render(a, h.prefs)
  for (let i = 0; i < 500; i++) windows.look({ x: 1050 + i, y: 840 }, start + i * 50, false)
  assert.equal(looks.length, 0)
  a.view = { id: 'idle' }
  a.touchdown = 520
  a.touchdownAt = start
  windows.render(a, h.prefs)
  windows.render(a, h.prefs, true)
  assert.deepEqual(
    states.slice(-2).map((s) => s.impact),
    [520, 0],
  )
  windows.look({ x: 1250, y: 840 }, start + 26000, false)
  windows.look({ x: 20, y: 20 }, start + 26050, false)
  assert.equal(looks.length, 2)
  assert.deepEqual(looks.at(-1).slice(0, 2), [0, 0])
  windows.render(a, h.prefs, true, false, true)
  windows.look({ x: 1230, y: 820 }, start + 27000, false)
  assert.equal(looks.length, 2)
})
