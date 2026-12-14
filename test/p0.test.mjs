import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { duration } from '../src/rhythm.mjs'
import { Body, ledgeFor } from '../src/physics.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const time = new Date(2026, 6, 1, 10).getTime()
const area = { id: 'main', x: 0, y: 0, width: 1440, height: 900 }
const left = { ...area, id: 'left', x: -1440 }
const home = (prefs = {}) =>
  new Company(
    catalog,
    { count: 1, ...prefs },
    (pos) => (pos?.cx < 0 ? left : area),
    time,
    () => 0.5,
  )
const roof = { id: 'window', x: 250, y: 330, width: 700, height: 400 }

test('quiet occupations get longer than gestures, with a complete GIF loop at every pace', () => {
  for (const pace of [12, 24, 45, 90, 120]) {
    const read = duration({ id: 'read_glasses', theme: '休息' }, 1700, pace, () => 0)
    const wink = duration({ id: 'emo_wink', theme: '游戏' }, 1700, pace, () => 0.99)
    assert.ok(read > wink && wink >= pace * 1000)
    assert.equal(read % 1700, 0)
    assert.equal(wink % 1700, 0)
  }
})

test('five study companions keep distinct schedules and leave personal stories alone', () => {
  const h = home({ count: 5, mode: 'study' })
  h.tick(time)
  h.tick(time + 5000)
  const start = h.actors.map((a) => a.view.id)
  assert.equal(new Set(start).size, 5)
  h.tick(time + 43000)
  assert.equal(h.actors.filter((a, i) => start[i] !== a.view.id).length, 1)
  for (let t = 45000; t < 3600000; t += 1000) {
    h.tick(time + t)
    for (const a of h.actors) assert.ok(a.view.id === 'idle' || a.life.items.has(a.view.id))
  }
  assert.equal(h.rotation.left.size, 440)
})

test('a double tap pauses a quiet story once, then returns to the same action and next step', () => {
  const h = home({ explore: true })
  const [a] = h.actors
  h.rotation.routes[0] = { story: '午后读书' }
  h.tick(time + 7000)
  const first = a.view
  h.surface(roof, time + 8000)
  h.tick(time + 14500)
  assert.equal(a.body.motion, null)
  h.interact(a, 'tap', 'head', time + 15000)
  h.interact(a, 'tap', 'head', time + 15200)
  const resume = a.life.reaction.until
  h.tick(resume)
  assert.equal(a.view.id, first.id)
  assert.equal(a.view.until, first.until + resume - time - 15000)
  assert.equal(h.rotation.left.size, 439)
  h.prefs.explore = false
  h.surface(null, resume)
  h.tick(a.view.until)
  assert.equal(a.view.story, first.story)
  assert.equal(a.view.step, 2)
})

test('a neighbour who becomes free later can reply once during a long action', () => {
  const h = home({ count: 2, roam: false })
  const [host, friend] = h.actors
  h.rotation.routes[0] = { story: '留住风景' }
  h.social.next = time + 90000
  friend.life.show('tea_sip', '', time, 9000)
  h.tick(time + 7000)
  assert.equal(host.view.id, 'life_photo_polaroid')
  assert.equal(friend.view.id, 'tea_sip')
  h.tick(time + 9300)
  assert.equal(friend.view.id, 'emo_smug_shades')
  h.tick(time + 22000)
  assert.equal(friend.view.id, 'idle')
  assert.equal(h.social.lastReply, time + 9300)
})

test('a gentle release just below a tight roof sticks, a throw passes it', () => {
  const h = home()
  const [a] = h.actors
  h.surface({ ...roof, y: 102 }, time)
  const grip = { x: 0.5, y: 0.5 }
  const point = { x: 540, y: 127 }
  h.gesture(a, 'start', point, time, grip)
  h.gesture(a, 'end', point, time + 150)
  assert.equal(a.body.support.id, roof.id)
  assert.equal(a.body.b.y, 0)
  h.gesture(a, 'start', point, time + 250, grip)
  h.gesture(a, 'end', { x: 620, y: 127 }, time + 295)
  assert.equal(a.body.support, null)
  assert.ok(a.body.motion.vx > 0)
})

test('a cross-monitor drag uses the destination ledges even without a new window sample', () => {
  const h = home()
  const [a] = h.actors
  h.surface(roof, time, [{ ...roof, id: 'other', x: -1100 }])
  h.gesture(a, 'start', { x: 540, y: 460 }, time, { x: 0.5, y: 0.5 })
  const point = { x: -800, y: 287 }
  h.gesture(a, 'move', point, time + 40)
  h.gesture(a, 'end', point, time + 200)
  assert.equal(a.body.support.id, 'other')
  assert.equal(a.body.area.id, 'left')
  h.surface(roof, time + 260)
  assert.equal(a.body.motion.type, 'air')
})

test('pass-through and hiding both cancel a fast drag without launching the pet', () => {
  for (const pass of [false, true]) {
    const h = home()
    const [a] = h.actors
    h.gesture(a, 'start', { x: 800, y: 300 }, time, { x: 0.6, y: 0.5 })
    h.gesture(a, 'move', { x: 680, y: 450 }, time + 45)
    h.prefs.pass = pass
    h.tick(time + 50, !pass)
    assert.equal(a.drag, null)
    assert.equal(a.body.motion.vx, 0)
    assert.equal(a.toss, null)
  }
})

test('a jump follows the target position as the window slides and resizes', () => {
  const b = new Body({ x: 500, y: 724, width: 210, height: 176 }, area)
  const initial = ledgeFor(roof, area, b.b)
  b.jump(initial, initial.max, time)
  b.advance(0.02, time + 300, initial)
  const target = ledgeFor({ ...roof, x: 340, width: 820 }, area, b.b)
  assert.equal(b.advance(0.02, time + 800, target), 'perch')
  assert.equal(b.b.x, target.max)
})

test('a fast diagonal throw catches the first crossed edge even if the frame ends past it', () => {
  const b = new Body({ x: 300, y: 100, width: 210, height: 176 }, area)
  const top = { id: 'narrow', y: 120, min: 305, max: 340 }
  b.bars = [{ id: 'lower', y: 149, min: 250, max: 420 }]
  b.windows = [top]
  b.fall(1400, 1000)
  assert.equal(b.advance(0.05, time, top), 'perch')
  assert.equal(b.support.id, top.id)
  assert.equal(b.b.x, top.max)
})

test('a climber follows a resized split divider and lets go on maximize', () => {
  const h = home({ mode: 'play' })
  const [a] = h.actors
  const split = (width) =>
    h.surface({ ...area, id: 'a', width }, time, [
      { ...area, id: 'b', x: width, width: area.width - width },
    ])
  split(720)
  h.trip = 1
  h.nextTrip = time + 5000
  h.tick(time + 5000)
  split(664)
  h.tick(time + 8100)
  assert.equal(a.body.b.x + a.body.b.width / 2, 664)
  h.surface({ ...area, id: 'b', maximized: true }, time + 8150)
  h.tick(time + 8200)
  assert.equal(a.body.motion.type, 'air')
})
