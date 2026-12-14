import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { coversDisplay } from '../src/windows.mjs'
import { Strokes } from '../src/presence.mjs'
import { toys, flight } from '../src/playground.mjs'
import { gatherings, causes } from '../src/gatherings.mjs'
const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const start = new Date(2026, 7, 1, 10).getTime()
const area = { x: 0, y: 0, width: 1440, height: 900 }
const home = (save = {}, time = start) =>
  new Company(
    catalog,
    { pace: 4, ...save },
    () => area,
    time,
    () => 0.66,
  )
const sample = (h, now, seconds) => {
  h.presence.sample(now, seconds)
  h.tick(now)
}
test('auto needs sustained activity and long absence triggers a party, returning does not erase it', () => {
  const h = home({ count: 3 })
  const t = start + 180000
  sample(h, start, 0)
  sample(h, t, 1)
  assert.equal(h.presence.state, 'free', 'two distant samples cannot imply continuous work')
  for (let i = 0; i <= 180; i += 2) sample(h, t + i * 1000, 3)
  assert.equal(h.presence.state, 'study')
  assert.equal(new Set(h.actors.map((a) => a.view.id)).size, 3)
  assert.ok(!h.social.pair)
  const seen = h.rotation.left.size
  for (let i = 182; i <= 300; i += 2) sample(h, t + i * 1000, 1)
  assert.equal(h.rotation.left.size, seen)
  sample(h, t + 480000, 180)
  assert.equal(h.social.kind, 'party')
  sample(h, t + 482000, 0)
  assert.equal(h.presence.state, 'welcome')
  assert.equal(h.social.kind, 'party')
  sample(h, t + 500000, 1)
  assert.equal(h.presence.state, 'free')
  assert.ok(!h.social.pair)
})
test('solo return greets the user but does not disturb a deliberate nap', () => {
  const h = home({ count: 1 })
  sample(h, start + 10000, 200)
  sample(h, start + 12000, 1)
  assert.equal(h.actors[0].view.text, '欢迎回来！')
  h.interact(h.actors[0], 'nap', null, start + 14000)
  sample(h, start + 220000, 200)
  sample(h, start + 222000, 1)
  assert.equal(h.actors[0].view.id, 'life_bed_sleep')
})
test('night worker yawns, pours coffee, then goes to bed on inactivity', () => {
  const t = new Date(2026, 7, 2, 1).getTime()
  const h = home({}, t)
  for (let i = 0; i <= 180; i += 2) sample(h, t + i * 1000, 1)
  const [a, b] = h.actors
  assert.equal(a.view.id, 'emo_yawn')
  sample(h, t + 186000, 1)
  assert.equal(a.view.id, 'code_coffee')
  assert.equal(b.view.id, 'life_bed_sleep')
  sample(h, t + 232000, 46)
  assert.equal(a.view.id, 'life_bed_sleep')
})
test('screen coverage and focus park the group temporarily, even with window following off', () => {
  const bounds = { x: -1440, y: 0, width: 1440, height: 940 }
  assert.equal(coversDisplay({ ...bounds, height: 900, maximized: true }, bounds), false)
  assert.equal(coversDisplay({ ...bounds, x: -1441 }, bounds), true)
  const h = home({ count: 5, mode: 'free', perch: false })
  const t = start + 5000
  h.tick(t)
  h.activity(h.actors[0], 'ball', t)
  assert.ok(h.social.relay)
  const original = h.actors.map((a) => a.body.b.x)
  h.fullscreen = true
  h.tick(t + 100)
  assert.ok(h.actors.every((a) => a.body.parked && a.view.id === 'life_bed_sleep'))
  assert.ok(!h.social.relay)
  assert.equal(h.snapshot().position.cx, original[0] + 105)
  h.setCount(3, t + 200)
  h.tick(t + 300)
  assert.ok(h.actors.every((a) => a.body.parked))
  h.fullscreen = false
  h.tick(t + 400)
  assert.deepEqual(
    h.actors.map((a) => a.body.b.x),
    original.slice(0, 3),
  )
  h.interact(h.actors[0], 'focus', 1, t + 500)
  h.tick(t + 600)
  assert.equal(h.presence.state, 'focus')
  assert.ok(h.actors.every((a) => a.body.parked && a.view.id !== 'life_bed_sleep'))
  assert.ok(h.activity(h.actors[0], 'plane', t + 700))
  h.tick(t + 61000)
  assert.equal(h.prefs.focuses, 1)
  assert.ok(h.actors.every((a) => !a.body.parked))
})
test('manual modes override automatic activity until changed and persist', () => {
  const h = home({ mode: 'study' })
  sample(h, start + 10000, 600)
  assert.equal(h.presence.state, 'study')
  const saved = home(JSON.parse(JSON.stringify(h.snapshot())))
  saved.tick(start + 11000)
  assert.equal(saved.presence.state, 'study')
  saved.prefs.mode = 'rest'
  saved.tick(start + 12000)
  assert.ok(saved.actors.every((a) => a.body.parked))
  saved.prefs.mode = 'free'
  saved.tick(start + 14000)
  assert.equal(saved.presence.state, 'free')
})
test('stroking requires real reversals on the head, then a cooldown', () => {
  const s = new Strokes()
  let t = 0
  const move = (values, y = -20) => values.map((x) => s.sample(x, y, 192, (t += 90))).filter(Boolean)
  assert.deepEqual(move([-39, -20, 0, 20, 35, 36, 34, 36]), [])
  assert.deepEqual(move([-40, 30, -30, 40, -30], 20), [])
  assert.deepEqual(move([-40, -12, 32, 10, -30, 5, 36, -25]), ['squint', 'love'])
  assert.deepEqual(move([30, -30, 30, -30, 30]), [])
})
test('repeated affection attracts a neighbour who cheers up when petted too', () => {
  const h = home()
  const [a, b] = h.actors
  for (let i = 0; i < 3; i++) h.interact(a, 'tap', 'head', start + 5100 + i * 400)
  assert.equal(b.life.reaction.id, 'emo_jealous')
  h.interact(b, 'tap', 'head', start + 7000)
  assert.ok(b.life.reaction.hearts)
  h.prefs.social = false
  h.interact(b, 'stroke', null, start + 50000)
  assert.notEqual(a.life.reaction.id, 'emo_jealous')
})
test('all group roles exist and a visible fishing action leads to dinner with three roles', () => {
  for (const [, beats] of Object.values(gatherings)) {
    for (const [, , ...actions] of beats)
      for (const id of actions) assert.ok(id === 'roam' || catalog.some((c) => c.id === id), id)
  }
  for (const [id, group] of Object.entries(causes)) {
    assert.ok(catalog.some((c) => c.id === id))
    assert.ok(gatherings[group] || toys[group])
  }
  const h = home({ count: 3 })
  h.rotation.routes[0] = { story: '河边钓鱼' }
  h.social.groupAt = start
  h.tick(start + 6600)
  const end = h.actors[0].view.until
  h.tick(end - 400)
  assert.equal(h.social.kind, 'picnic')
  h.tick(end + 8200)
  assert.deepEqual(
    h.actors.map((a) => a.view.id),
    ['cook_veggies', 'life_carrot_pull', 'stir_soup'],
  )
  h.tick(end + 20500)
  assert.equal(h.social.friends.score(...h.actors), 1)
  assert.equal(h.rotation.left.size, 439)
})
test('completed games build relationships, interruptions do not, rivals persist after restart', () => {
  const h = home()
  const [a, b] = h.actors
  for (let i = 0; i < 3; i++) {
    const t = start + 5000 + i * 20000
    h.activity(a, 'race', t)
    if (!i) h.interact(a, 'tap', 'head', t + 100)
    h.tick(t + 16500)
  }
  assert.equal(h.social.friends.score(a, b), 2)
  h.setCount(1, start + 70000)
  const restored = home(JSON.parse(JSON.stringify(h.snapshot())))
  restored.setCount(2, start + 75000)
  assert.equal(restored.social.friends.label(...restored.actors), '老对手')
})
test('toy paths diverge, bounce reaches the floor and all players take turns in one relay', () => {
  const a = { x: 250, y: 500 },
    b = { x: 450, y: 500 }
  assert.equal(flight('ball', a, b, 0.56, 660, 20, true).y, 660)
  assert.equal(new Set(Object.keys(toys).map((k) => flight(k, a, b, 0.5, 660, 20, false).y)).size, 3)
  for (const kind of Object.keys(toys)) {
    const h = home({ count: 5, social: false })
    const t = start + 5000
    h.tick(t)
    h.activity(h.actors[2], kind, t)
    const senders = new Set()
    for (let ms = 20; ms < 60000; ms += 20) {
      h.tick(t + ms)
      const relay = h.social.relay
      if (!relay) break
      const { x, y } = relay.object
      assert.ok(x >= 24 && y >= 24 && x <= 1416 && y <= 876)
      senders.add(relay.players[relay.turn % 5].id)
      for (const m of relay.players) assert.ok(m.life.items.has(m.view.id))
    }
    assert.equal(senders.size, 5)
    assert.ok(!h.social.relay)
    assert.equal(h.social.friends.score(...h.actors), 1)
  }
})
test('a manual picnic can call a pet down from its windowsill', () => {
  const h = home()
  h.surface({ x: 240, y: 290, width: 730, height: 400, id: 'edit' }, start)
  h.tick(start + 5000)
  h.tick(start + 6000)
  const perched = h.actors.find((a) => a.body.support)
  assert.ok(perched)
  h.activity(perched, 'picnic', start + 6100)
  for (let t = 6100; t <= 9000; t += 20) h.tick(start + t)
  assert.equal(h.social.kind, 'picnic')
  assert.equal(perched.body.b.y, perched.body.floor)
  h.tick(start + 9200, true)
  assert.ok(!h.social.pair)
})
test('automatic toys follow a relevant action, respect opt-out and keep manual play available', () => {
  for (const autoToys of [true, false]) {
    const h = home({ autoToys, count: 1 })
    const host = h.actors[0]
    h.social.groupAt = start
    h.rotation.routes[0] = { story: '头球练习' }
    h.tick(start + 6700)
    const t = host.view.until - 500
    h.tick(t)
    assert.equal(!!h.social.relay, autoToys)
    h.activity(host, 'plane', t + 200)
    assert.equal(h.social.relay.kind, 'plane')
    h.gesture(host, 'start', { x: 1280, y: 840 }, t + 300)
    assert.equal(h.social.relay, null)
  }
})
test('an individual plan survives play, a focus session and a restart without reserving a story', () => {
  const h = home({ count: 3 })
  const t = start + 7000
  h.tick(t)
  const a = h.actors[1]
  h.assign(a, 'life_paint_easel', t + 100)
  h.tick(t + 300)
  assert.equal(h.rotation.routes[1], undefined)
  assert.equal(a.view.id, 'life_paint_easel')
  h.activity(a, 'ball', t + 500)
  h.tick(t + 800)
  assert.ok(a.view.pair)
  h.activity(a, 'stop', t + 1500)
  h.tick(t + 1700)
  assert.equal(a.view.id, 'life_paint_easel')
  h.interact(h.actors[0], 'focus', 1, t + 2000)
  h.tick(t + 2100)
  assert.notEqual(a.view.id, 'life_paint_easel')
  h.tick(t + 63000)
  assert.equal(a.view.id, 'life_paint_easel')
  const copy = home(JSON.parse(JSON.stringify(h.snapshot())))
  copy.tick(t + 65000)
  assert.equal(copy.actors[1].view.id, 'life_paint_easel')
  copy.assign(copy.actors[1], '', t + 68000)
  copy.tick(t + 69000)
  assert.equal(copy.actors[1].view.id, 'idle')
})
