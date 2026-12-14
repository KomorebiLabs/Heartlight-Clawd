import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Body, ledgeFor, release } from '../src/physics.mjs'
import { windowReader } from '../src/windows.mjs'
import { Company } from '../src/company.mjs'
import fs from 'node:fs'
const area = { x: 0, y: 0, width: 1440, height: 900 }
const win = { x: 220, y: 340, width: 720, height: 420, id: 'win' }
const box = { x: 410, y: 5, width: 210, height: 256 }
const ledge = ledgeFor(win, area, box)
const time = new Date(2026, 6, 1, 14).getTime()
const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
test('the last flick wins after a reversal, and pausing before release kills the throw', () => {
  const points = [
    { x: 0, y: 320, t: 0 },
    { x: 50, y: 320, t: 40 },
    { x: 100, y: 320, t: 80 },
    { x: 40, y: 320, t: 120 },
  ]
  const flick = release(points, 120)
  assert.ok(flick.vx < -600 && flick.vy === 0)
  assert.ok(Math.abs(release(points, 160).vx) < Math.abs(flick.vx))
  assert.deepEqual(release(points, 186), { vx: 0, vy: 0 })
  const jitter = [...points, { x: 41, y: 319, t: 184 }]
  assert.deepEqual(release(jitter, 184), { vx: 0, vy: 0 })
})

test('shallow flicks keep their angle across mouse rates, duplicate events and small motions', () => {
  const point = (t) => ({ x: t, y: t * 0.15, t })
  for (const interval of [1, 4, 8, 16, 32]) {
    const points = []
    for (let t = 0; t <= 96; t += interval) points.push(point(t))
    points.push(point(96))
    const { vx, vy } = release(points, 96)
    assert.ok(Math.abs(vx - 740) < 0.01 && Math.abs(vy - 111) < 0.01)
  }
  const slow = (x) => release([point(0), { x, y: 0, t: 50 }], 50).vx
  assert.equal(slow(12), 0)
  assert.ok(slow(13) > 0 && slow(13) < 25)
})

test('a release starts at the grip, independent of how long the previous idle frame took', () => {
  const h = new Company(catalog, { count: 1, roam: false }, () => area, time)
  const [a] = h.actors
  const grip = { x: 0.75, y: 0.625 }
  h.gesture(a, 'start', { x: 540, y: 370 }, time, grip)
  h.tick(time)
  assert.deepEqual(a.view.grip, grip)
  const point = { x: 640, y: 370 }
  h.gesture(a, 'move', point, time + 70)
  const picked = { ...a.body.b }
  h.gesture(a, 'end', point, time + 75)
  h.tick(time + 75)
  assert.deepEqual(a.body.b, picked)
  assert.equal(a.view.grip, undefined)
  h.tick(time + 85)
  assert.ok(Math.abs(a.body.b.x - picked.x - a.body.motion.vx * 0.01) < 0.001)
  h.gesture(a, 'start', point, time + 100, grip)
  h.gesture(a, 'end', { x: 640, y: 890 }, time + 650)
  h.tick(time + 650)
  assert.ok(!a.body.motion && a.view.landing)
  assert.equal(a.view.id, 'emo_relieved')
})

test('floor rebounds use the remaining frame and stop at the same spot from 20 to 100 Hz', () => {
  const stops = []
  for (const step of [10, 16, 20, 25, 40, 50]) {
    const body = new Body({ ...box, x: 400, y: 110, height: 176 }, area)
    body.fall(850, 800)
    let bounced = false
    for (let t = step; t <= 1500 && body.motion; t += step) {
      const e = body.advance(step / 1000, t)
      if (e === 'bounce') {
        assert.equal(bounced, false)
        bounced = true
      }
      if (bounced) assert.ok(body.floor - body.b.y <= 112 * 0.18 + 0.001)
    }
    assert.ok(bounced && !body.motion)
    assert.equal(body.b.y, body.floor)
    stops.push(body.b.x)
  }
  assert.ok(Math.max(...stops) - Math.min(...stops) < 0.01)
})

test('a falling pet can catch a narrow ledge just after glancing off the wall', () => {
  for (const step of [10, 25, 50]) {
    const body = new Body({ ...box, x: 1220, y: 100 }, area)
    body.bars = [{ id: 'edge', min: 1210, max: 1226, y: 142 }]
    body.fall(1000, 1000)
    for (let t = step; t <= 50 && body.motion; t += step) body.advance(step / 1000, t)
    assert.equal(body.support?.id, 'edge')
    assert.equal(body.b.y, 142)
  }
})

test('release distinguishes throws and held drops, floor bounce loses energy and stops', () => {
  const samples = [
    { x: 0, y: 200, t: 0 },
    { x: 240, y: 150, t: 80 },
  ]
  assert.deepEqual(release(samples, 80), { vx: 1600, vy: -462.5 })
  assert.deepEqual(release(samples, 190), { vx: 0, vy: 0 })
  const body = new Body({ ...box, x: 1220 }, area)
  body.fall(1200, -500)
  const events = []
  for (let i = 0; i < 100; i++) {
    const e = body.advance(0.02, i * 20, null)
    if (e) events.push(e)
    assert.ok(body.b.x >= 0 && body.b.x <= 1230 && body.b.y >= 0 && body.b.y <= body.floor)
  }
  assert.deepEqual(events, ['bounce', 'land'])
  assert.equal(body.b.y, 644)
  assert.equal(body.motion, null)
})
test('roof catches a crossing only from above, tracks resizing, drops on minimize', () => {
  const body = new Body(box, area)
  body.fall()
  for (let i = 0; i < 30; i++) body.advance(0.02, i * 20, ledge)
  assert.equal(body.support.kind, 'roof')
  assert.equal(body.b.y + 240, win.y)
  const next = ledgeFor({ ...win, x: 380, y: 385, width: 810 }, area, box)
  body.follow(next)
  assert.equal(body.b.y + 240, 385)
  assert.ok(body.b.x > box.x + 150)
  body.follow(null)
  for (let i = 0; i < 60; i++) body.advance(0.02, i * 20, null)
  assert.equal(body.b.y, body.floor)
  assert.equal(body.support, null)
  const below = new Body({ ...box, y: 160 }, area)
  below.fall()
  for (let i = 0; i < 60; i++) below.advance(0.02, i * 20, ledge)
  assert.equal(below.b.y, below.floor)
})
test('a near-top window uses its inner sill, fullscreen uses the bottom work area', () => {
  assert.equal(ledgeFor({ ...win, y: 20 }, area, box).kind, 'sill')
  const full = ledgeFor({ ...area, id: 3 }, area, box)
  assert.equal(full.kind, 'fullscreen')
  assert.equal(full.y, 644)
  assert.equal(ledgeFor({ ...win, x: -1400 }, area, box), null)
})
test('stable foreground window attracts one pet, handoff to another window releases it', () => {
  const h = new Company(
    catalog,
    { size: 192, pace: 4 },
    () => area,
    time,
    () => 0.55,
  )
  h.surface(win, time + 4000)
  h.tick(time + 4500)
  assert.ok(!h.actors.some((a) => a.body.motion))
  h.tick(time + 5100)
  assert.equal(h.actors.filter((a) => a.body.motion?.type === 'hop').length, 1)
  h.tick(time + 6000)
  const pet = h.actors.find((a) => a.body.support)
  assert.equal(pet.body.b.y + 240, 340)
  h.surface({ ...win, y: 310 }, time + 6100)
  assert.equal(pet.body.b.y + 240, 310)
  h.surface({ ...win, id: 'new' }, time + 6200)
  assert.equal(pet.body.motion.type, 'air')
})
test('an invited companion comes down from a window and joins the game', () => {
  const h = new Company(
    catalog,
    { size: 192, pace: 4 },
    () => area,
    time,
    () => 0.55,
  )
  h.surface(win, time)
  h.tick(time + 5000)
  h.tick(time + 6000)
  h.interact(h.actors[1], 'invite', null, time + 10000)
  for (let t = 10000; t < 15500; t += 20) h.tick(time + t)
  assert.ok(h.social.pair)
  assert.ok(h.actors.every((a) => a.body.b.y === 644 && a.view.pair))
})
test('mock Win32 adapter ignores desktop, self and minimized windows, converts negative physical coordinates', () => {
  let current = 5,
    minimized = false
  const fns = {
    GetForegroundWindow: () => current,
    GetShellWindow: () => 1,
    IsWindowVisible: () => 1,
    IsIconic: () => minimized,
    IsZoomed: () => false,
    GetWindowThreadProcessId: (h, buf) => buf.writeUInt32LE(h === 9 ? process.pid : 55),
    DwmGetWindowAttribute: (h, id, buf) => {
      assert.equal(id, 9)
      ;[-1500, 300, -600, 1200].forEach((v, i) => buf.writeInt32LE(v, i * 4))
      return 0
    },
    GetWindowRect: () => assert.fail('unexpected fallback'),
  }
  const fake = {
    address: (h) => h,
    load: () => ({ func: (signature) => fns[signature.match(/(\w+)\(/)[1]] }),
  }
  const read = windowReader(
    { screenToDipRect: (_, r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v / 1.5])) },
    fake,
  )
  assert.deepEqual(read(), { id: '5', x: -1000, y: 200, width: 600, height: 600, maximized: false })
  current = 9
  assert.equal(read().id, '5')
  minimized = true
  assert.equal(read(), null)
  current = 1
  minimized = false
  assert.equal(read(), null)
})
test('a medium-height title bar reclaims the speech margin, keeping feet on the visible roof', async () => {
  const { spriteBox } = await import('../src/physics.mjs')
  const body = new Body(box, area)
  for (const y of [96, 120, 165, 192, 220, 240, 370]) {
    body.support = ledgeFor({ ...win, y }, area, box)
    assert.equal(body.support.kind, 'roof')
    const { size, top } = spriteBox(body)
    assert.ok(size <= 192 && top >= 0)
    assert.ok(Math.abs(body.support.y + top + (size * 11) / 12 - y) < 1)
  }
})
