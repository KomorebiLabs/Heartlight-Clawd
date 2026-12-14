import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { PetWindows } from '../src/pet-windows.mjs'
import { pointer, shaken } from '../src/pointer.mjs'
import { field, grow, avoid, art } from '../src/room.mjs'
import { exposed } from '../src/explore.mjs'
import { allowed, readBackup, delays } from '../src/preferences.mjs'
import { modes } from '../src/presence.mjs'
const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const time = new Date(2026, 5, 10, 11).getTime()
const screen = { id: '1', x: 0, y: 0, width: 1440, height: 900 }
const home = (saved = {}) =>
  new Company(
    catalog,
    { count: 1, ...saved },
    () => screen,
    time,
    () => 0.6,
  )
function run(h, from, to) {
  for (let i = from; i <= to; i += 20) h.tick(time + i)
}
test('old default migrates once while deliberate sizes and longer actions survive', () => {
  const h = home({ size: 192 })
  assert.equal(h.prefs.size, 112)
  assert.equal(home({ size: 144 }).prefs.size, 144)
  assert.equal(home({ pace: 24, size: 192 }).prefs.size, 192)
  assert.equal(home({ size: 64 }).actors[0].body.b.height, 128)
  h.tick(time + 7000)
  const a = h.actors[0],
    id = a.view.id
  assert.ok(a.view.until - time - 7000 >= 24000)
  h.tick(time + 30000)
  assert.equal(a.view.id, id)
  const slow = home({ pace: 90 })
  slow.tick(time + 7000)
  assert.ok(slow.actors[0].view.until - time >= 97000)
})
test('experience changes needs and preferences, recent memories are bounded across restart', () => {
  const h = home(),
    a = h.actors[0],
    m = a.life.mind
  for (let n = 0; n < 3; n++) m.finish('运动')
  assert.equal(m.want, '餐点')
  for (let n = 0; n < 7; n++) h.interact(a, 'feed', null, time + n * 9000)
  assert.equal(m.trait, 'foodie')
  assert.ok(m.m.hunger < 20)
  for (let n = 0; n < 12; n++) m.play('ball', time + n)
  assert.equal(m.m.events.length, 8)
  a.life.prefs.trait = 'shy'
  const b = home(JSON.parse(JSON.stringify(h.snapshot()))).actors[0]
  assert.equal(b.life.mind.trait, 'shy')
  assert.equal(b.life.mind.m.toys.ball, 12)
  assert.equal(b.life.mind.m.events.length, 8)
})
test('quiet, scheduled, full-screen play and focus transitions are explicit', () => {
  const h = home({ calendar: [{ mode: 'read', from: 1260, to: 720 }] })
  h.tick(time)
  assert.equal(h.presence.state, 'read')
  h.prefs.mode = 'play'
  h.fullscreen = true
  h.tick(time + 50)
  assert.equal(h.presence.state, 'play')
  h.prefs.focusEnd = time + 30000
  h.tick(time + 100)
  assert.equal(h.presence.state, 'focus')
  h.prefs.mode = 'free'
  h.prefs.fullAction = 'hide'
  h.tick(time + 40000)
  assert.equal(h.presence.state, 'present')
  assert.ok(Object.keys(modes).includes('present'))
  h.fullscreen = false
  h.prefs.paused = true
  h.tick(time + 50000)
  assert.equal(h.presence.state, 'pause')
})
test('automatic work and away thresholds are configurable and reading gets a quiet interval', () => {
  const h = home({ workAfter: 1, awayAfter: 2 })
  for (let i = 0; i <= 60; i += 10) {
    h.presence.sample(time + i * 1000, 2, 2)
    h.tick(time + i * 1000)
  }
  assert.equal(h.presence.state, 'study')
  h.presence.sample(time + 110000, 52, 2)
  h.tick(time + 110000)
  assert.equal(h.presence.state, 'read')
  h.presence.sample(time + 180000, 121, 2)
  h.tick(time + 180000)
  assert.equal(h.presence.state, 'away')
})
test('mouse pursuit and riding are restricted to play, pass-through dodges and never hugs', () => {
  const h = home({ mode: 'free' }),
    a = h.actors[0]
  h.tick(time + 4500)
  const point = { x: a.body.b.x - 80, y: 866 }
  pointer(h, point, time + 4600)
  pointer(h, point, time + 7500)
  assert.equal(a.body.motion, null)
  h.prefs.mode = 'play'
  h.tick(time + 7600)
  pointer(h, point, time + 7800)
  assert.equal(a.body.motion.purpose, 'cursor')
  a.body.motion = null
  const head = { x: a.body.b.x + 105, y: 860 }
  pointer(h, head, time + 9000)
  pointer(h, head, time + 12000)
  assert.ok(a.hugUntil > time + 12000)
  h.prefs.mode = 'study'
  h.tick(time + 12100)
  assert.ok(!a.hugUntil)
  h.prefs.pass = true
  h.prefs.mode = 'free'
  h.tick(time + 12500)
  pointer(h, head, time + 12700)
  assert.equal(a.body.motion.purpose, 'cursor')
  assert.ok(!a.hugUntil)
  assert.equal(shaken([0, 55, -45, 47, -55].map((x, i) => ({ x, t: i * 50 }))), true)
})
test('sudden cursor, high five, pat request and gentle or fast landings have distinct responses', () => {
  const h = home({ trait: 'clingy' }),
    a = h.actors[0]
  h.tick(time + 5000)
  const point = { x: a.body.b.x + 105, y: 864 }
  pointer(h, { x: 0, y: 860 }, time + 5010)
  pointer(h, point, time + 5090)
  assert.equal(a.life.reaction.id, 'emo_shock_jump')
  const hand = { x: point.x + 34, y: point.y }
  pointer(h, hand, time + 55000)
  pointer(h, hand, time + 55800)
  assert.equal(a.life.reaction.id, 'emo_high_five')
  a.life.next = time + 250000
  h.tick(time + 185000)
  assert.equal(a.view.id, 'emo_pretty_please')
  h.gesture(a, 'start', point, time + 190000)
  h.gesture(a, 'end', point, time + 190450)
  assert.equal(a.life.reaction.id, 'emo_relieved')
  h.gesture(a, 'start', point, time + 191000)
  h.gesture(a, 'move', { ...point, x: point.x - 100 }, time + 191065)
  h.gesture(a, 'end', { ...point, x: point.x - 100 }, time + 191070)
  run(h, 191080, 192500)
  assert.equal(a.life.reaction.id, 'emo_dizzy')
})
test('fast pickup and repeated shaking keep an off-centre grip at fractional DPI', () => {
  const h = home({ gravity: false, roam: false })
  const a = h.actors[0]
  const pets = new PetWindows()
  // Model a 125% desktop rounding the native rectangle outwards, then
  // reporting whole DIP bounds. Position-only moves reuse that rounded size.
  const span = (x, w) => Math.ceil(Math.ceil((x + w) * 1.25) / 1.25) - Math.floor(x)
  let bounds
  const win = {
    setBounds({ x, y, width, height }) {
      bounds = { x, y, width: span(x, width), height: span(y, height) }
    },
    setPosition(x, y) {
      this.setBounds({ ...bounds, x, y })
    },
    setShape() {},
    setIgnoreMouseEvents() {},
    webContents: { send() {} },
  }
  pets.entries.set(a, { win })
  const grip = { x: 0.75, y: 0.625 }
  for (let i = 0; i < 200; i++) {
    const now = time + i * 10
    const point = { x: i % 2 ? 741 : 393, y: 355 + (i % 13) }
    h.gesture(a, i === 0 ? 'start' : 'move', point, now, grip)
    h.tick(now)
    pets.render(a, h.prefs)
    assert.ok(Math.abs(bounds.x + bounds.width / 2 + 28 - point.x) <= 1)
    assert.equal(bounds.y + 64 + 70, point.y)
    assert.ok(bounds.height <= 177)
  }
  assert.ok(a.drag.shaken)
})
test('independent floors catch falling pets, persist without windows and release on removal', () => {
  const h = home({ rooms: { 1: [{ kind: 'floor', x: 0.1, y: 0.64, w: 0.8, h: 0.01 }] } })
  const a = h.actors[0]
  a.body.b.x = 500
  a.body.b.y = 30
  a.body.fall()
  run(h, 0, 1500)
  assert.equal(a.body.support.kind, 'platform')
  h.surface(null, time + 1600)
  assert.equal(a.body.support.kind, 'platform')
  assert.ok(Math.abs(a.body.b.y + a.body.b.height - 9 - 576) < 1)
  h.prefs.rooms = {}
  h.layout(false, time + 1800)
  run(h, 1800, 3800)
  assert.equal(a.body.b.y, a.body.floor)
})
test('area fences and exclusions apply only to the selected display', () => {
  const h = home({
    rooms: {
      1: [
        { kind: 'zone', x: 0.25, y: 0.2, w: 0.5, h: 0.6 },
        { kind: 'avoid', x: 0.4, y: 0.43, w: 0.2, h: 0.35 },
      ],
    },
  })
  const b = h.actors[0].body
  assert.equal(b.area.width, 720)
  assert.equal(field({ ...screen, id: '2' }, h.prefs).width, 1440)
  b.b.x = 620
  b.b.y = 480
  avoid(b)
  assert.ok(b.b.x < 470 || b.b.x > 760 || b.b.y < 250)
  assert.ok(b.b.x >= 360 && b.b.x + b.b.width <= 1080)
})
test('pots grow at most once per day, seats and furniture require manual placement', () => {
  const pot = { kind: 'pot', x: 0.3, y: 0.8, w: 0.1, h: 0.16 }
  const h = home({ rooms: { 1: [pot] } })
  const a = h.actors[0]
  a.life.next = time + 50000
  run(h, 0, 22000)
  assert.equal(a.view.id, 'life_water_plant')
  assert.equal(art(pot), 'sprout')
  assert.ok(!grow(pot, time + 60000))
  grow(pot, time + 2 * 86400000)
  grow(pot, time + 3 * 86400000)
  assert.equal(art(pot), 'flower')
  const desk = home({ mode: 'study', rooms: { 1: [{ ...pot, kind: 'desk' }] } })
  desk.tick(time + 2000)
  assert.equal(desk.actors[0].body.seat.kind, 'desk')
})
test('two snapped windows expose a central seam, climbing, hanging, jumping, inertial release', () => {
  const h = home({ mode: 'play' }),
    a = h.actors[0],
    b = a.body
  const left = { ...screen, id: 'L', width: 720 },
    right = { ...left, x: 720, id: 'R' }
  h.surface(left, time, [right])
  assert.equal(a.ledges.length, 2)
  assert.equal(exposed([screen, left, right], b).length, 1)
  h.trip = 1
  h.nextTrip = time + 5000
  h.tick(time + 5000)
  assert.equal(b.motion.type, 'climb')
  h.tick(time + 9000)
  assert.equal(a.view.id, 'sport_rope_climb')
  assert.ok(Math.abs(b.b.x + b.b.width / 2 - 720) < 4)
  h.tick(time + 11000)
  assert.equal(a.view.id, 'drag')
  run(h, 12000, 14000)
  b.free()
  a.life.reaction = null
  h.trip = 3
  h.nextTrip = time + 15000
  const w = { id: 'W', x: 100, y: 320, width: 610, height: 400 }
  h.surface(w, time + 14500)
  h.trip = 4
  h.tick(time + 15000)
  h.tick(time + 15900)
  assert.equal(b.support?.id, 'W')
  h.surface({ ...w, x: 400 }, time + 16000)
  assert.equal(b.motion.type, 'air')
})
test('shared toy reacts to a human throw and returns to the players', () => {
  for (const kind of ['plane', 'balloon', 'ball']) {
    const h = home({ count: 2 }),
      a = h.actors[0]
    h.tick(time + 5000)
    h.activity(a, kind, time + 5000)
    const r = h.social.relay
    r.gesture('start', { x: 550, y: 550 }, time + 5010)
    r.gesture('move', { x: 490, y: 510 }, time + 5060)
    r.gesture('end', { x: 440, y: 490 }, time + 5090)
    run(h, 5100, 5350)
    assert.ok(r.object.x < 440)
    assert.ok(h.actors.some((m) => m.body.motion?.type === 'walk'))
    run(h, 5350, 11500)
    assert.ok(!r.thrown)
  }
})
test('backup restores profiles without enabling local integration, power saver reduces wakeups', () => {
  const h = home({ count: 3, linked: true, shortcuts: true })
  const restore = readBackup(JSON.stringify({ format: 'komorebi-clawd-v1', home: h.snapshot() }), catalog)
  assert.ok(!restore.linked && !restore.shortcuts)
  assert.equal(restore.companions.length, 2)
  assert.equal(allowed('rooms', { 1: [{ kind: 'bogus' }] }), false)
  assert.ok(delays({ eco: true }, false, false) > delays({}, false, false))
})
test('a neighbouring monitor can be reached in play and focus prevents the trip', () => {
  const h = home({ mode: 'play' }),
    a = h.actors[0]
  const second = { ...screen, x: 1440, id: '2' }
  h.trip = 4
  h.nextTrip = time + 5000
  h.neighbour = () => second
  h.tick(time + 5000)
  assert.equal(a.body.motion.type, 'travel')
  h.tick(time + 7100)
  assert.equal(a.body.area.id, '2')
  assert.ok(a.body.b.x >= 1440)
  h.prefs.focusEnd = time + 60000
  h.nextTrip = time + 12000
  h.tick(time + 13000)
  assert.equal(a.body.motion, null)
})
test('every manually placed item has a working pose and focus cancels the visit', () => {
  for (const kind of [
    'pot',
    'bed',
    'tower',
    'desk',
    'box',
    'couch',
    'kitchen',
    'spring',
    'swing',
    'fire',
  ]) {
    const h = home({ rooms: { 1: [{ kind, x: 0.35, y: 0.59, w: 0.11, h: 0.176 }] } })
    const a = h.actors[0]
    a.life.next = time + 100000
    a.visitAfter = time + 4500
    h.tick(time + 4500)
    h.tick(time + 7050)
    assert.ok(a.life.items.has(a.view.id), kind)
    assert.ok(a.view.activity)
    h.prefs.focusEnd = time + 30000
    h.tick(time + 7200)
    assert.equal(a.body.motion, null)
    assert.equal(a.body.parked, true)
  }
})
test('regular and low-power simulation keep the full requested dwell for automatic story steps', () => {
  for (const pace of [12, 24, 45, 90, 120]) {
    const h = home({ pace, roam: false })
    const a = h.actors[0]
    h.tick(time + 7000)
    const id = a.view.id
    h.tick(time + 7000 + pace * 1000 - 10)
    assert.equal(a.view.id, id)
    assert.ok(a.view.until - time - 7000 >= pace * 1000)
  }
})
