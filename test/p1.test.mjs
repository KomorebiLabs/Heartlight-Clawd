import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { visit, visits } from '../src/visits.mjs'
import { habits } from '../src/temper.mjs'
import { readBackup } from '../src/preferences.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const t = new Date(2026, 8, 4, 11).getTime()
const area = { id: 'one', x: 0, y: 0, width: 1440, height: 900 }
const room = (...kinds) => ({
  one: kinds.map((kind, i) => ({ kind, x: 0.45 + i * 0.2, y: 0.6, w: 0.1, h: 0.16 })),
})
const home = (prefs = {}) =>
  new Company(
    catalog,
    { mode: 'free', count: 2, pace: 4, ...prefs },
    () => area,
    t,
    () => 0.5,
  )
const backup = (h) =>
  readBackup(JSON.stringify({ format: 'komorebi-clawd-v1', home: h.snapshot() }), catalog)

test('old lifetime growth adapts to recent experiences, and a fixed trait wins', () => {
  const old = backup(home())
  delete old.memory.visits
  old.memory.growth.foodie = 100000
  old.friendships = { '0-1': { times: 5, matches: 0 } }
  const h = home(old),
    [a, b] = h.actors
  assert.equal(h.social.friends.label(a, b), '好朋友')
  const mind = a.life.mind
  assert.equal(mind.trait, 'foodie')
  for (let i = 0; i < 20; i++) mind.touch(t + i * 5000)
  assert.equal(mind.trait, 'clingy')
  a.life.prefs.trait = 'lazy'
  assert.equal(home(backup(h)).actors[0].life.mind.trait, 'lazy')
  assert.deepEqual(mind.m.visits, {})
  for (const profile of Object.values(habits)) if (profile.pat) assert.ok(a.life.items.has(profile.pat))
})

test('a chosen snack is remembered only by its recipient', () => {
  const h = home(),
    [a, b] = h.actors
  h.interact(b, 'feed', 'life_apple_crunch', t)
  h.interact(b, 'feed', 'life_apple_crunch', t + 12000)
  assert.match(b.life.reaction.text, /记得/)
  assert.equal(b.life.reaction.id, 'life_apple_crunch')
  assert.equal(home(backup(h)).actors[1].life.mind.m.meals.life_apple_crunch, 2)
  assert.deepEqual(a.life.mind.m.meals, {})
})

test('a targeted invitation uses only the two selected pets and their personalities', () => {
  const h = home({ count: 3, trait: 'scholar' })
  const [a, b, c] = h.actors
  assert.equal(h.interact(a, 'invite', 2, t + 5000), undefined)
  assert.ok(a.duet && c.duet && !b.duet)
  assert.ok(!a.body.motion && !c.body.motion, 'leave space for the middle pet')
  assert.equal(h.social.title, '结对调试')
  b.life.prefs.nap = true
  assert.ok(h.interact(a, 'invite', 1, t + 5200))
  assert.ok(a.duet && c.duet, 'a failed invitation does not cancel the current scene')
  h.social.stop(t + 5500)
  assert.equal(h.social.friends.score(a, c), 0)
  c.life.prefs.nap = true
  assert.ok(h.interact(a, 'invite', 2, t + 6000))
  assert.ok(!h.social.pair)
})

test('two completed toy games can lead to a quarrel, then reconciliation after restart', () => {
  const h = home({ trait: 'imp', roam: false, social: false })
  const [a, b] = h.actors
  for (let turn = 0; turn < 2; turn++) {
    const now = t + 5000 + turn * 50000
    h.activity(a, 'ball', now)
    for (let dt = 0; dt < 45000 && h.social.pair; dt += 40) h.tick(now + dt)
    assert.equal(h.social.friends.score(a, b), turn + 1)
  }
  h.interact(a, 'invite', 1, t + 105000)
  assert.equal(h.social.title, '争一争')
  assert.equal(a.duet.id, 'emo_mischief')
  h.tick(t + 119000)
  assert.equal(h.social.friends.label(a, b), '闹别扭')
  const next = home(backup(h))
  const [x, y] = next.actors
  next.tick(t + 4800)
  next.interact(x, 'invite', 1, t + 5000)
  assert.equal(next.social.title, '和好如初')
  assert.equal(x.duet.id, 'emo_shy')
  next.tick(t + 19000)
  assert.notEqual(next.social.friends.label(x, y), '闹别扭')
  assert.deepEqual(next.social.friends.get(x, y).recent, ['和好如初', '争一争', '弹力球'])
})

test('autonomous visits wait for a story to end and retain the effect of the final beat', () => {
  const h = home({ rooms: room('pot'), count: 1 })
  const a = h.actors[0]
  a.visitAfter = t
  a.life.next = t + 20000
  a.life.routine = { id: 'sport_warmup', theme: '运动', until: t + 6000, more: true }
  visit(a, h, t + 6000)
  assert.equal(a.body.motion, null)
  a.life.routine.more = false
  const energy = a.life.mind.m.energy
  h.tick(t + 6000)
  assert.equal(a.body.motion.type, 'visit')
  assert.equal(a.life.mind.m.energy, energy - 15)
})

test('paired furniture has two roles, one shared outcome and exclusive use', () => {
  for (const [kind, [first, second, guest, title]] of Object.entries(visits)) {
    if (!guest) continue
    const h = home({ rooms: room(kind), count: 3 })
    const [a, b, c] = h.actors
    h.tick(t + 6000)
    assert.equal(visit(a, h, t + 6000, 0), undefined)
    assert.ok(visit(c, h, t + 6000, 0))
    h.tick(t + 8500)
    assert.deepEqual([a.view.id, b.view.id], [first, guest[0]], kind)
    h.tick(t + 18200)
    assert.deepEqual([a.view.id, b.view.id], [second, guest[1]], kind)
    h.tick(t + 25000)
    h.tick(t + 26000)
    assert.equal(h.social.friends.score(a, b), 1)
    assert.equal(h.social.friends.get(a, b).recent[0], title)
    assert.equal(b.life.mind.m.visits[kind], 1)
    assert.equal(h.social.friends.score(a, c), 0)
  }
})

test('interrupted partners release a shared object without recording a completed visit', () => {
  for (const reason of ['grab', 'remove', 'focus', 'hide', 'plan']) {
    const h = home({ rooms: room('swing') }),
      [a, b] = h.actors
    h.tick(t + 6000)
    visit(a, h, t + 6000, 0)
    h.tick(t + 9000)
    if (reason === 'grab') h.gesture(b, 'start', { x: 720, y: 540 }, t + 9100)
    if (reason === 'remove') h.setCount(1, t + 9100)
    if (reason === 'focus') h.interact(a, 'focus', 1, t + 9100)
    if (reason === 'plan') h.assign(b, 'read_glasses', t + 9100)
    h.tick(t + 9200, reason === 'hide')
    assert.ok(
      h.actors.every((m) => m.body.motion?.type !== 'visit'),
      reason,
    )
    h.tick(t + 32000)
    assert.equal(h.social.friends.score(a, b), 0)
    assert.equal(a.life.mind.m.visits.swing, undefined)
  }
})

test('trampoline returns less energy at each impact and settles at all frame rates', () => {
  for (const dt of [0.016, 0.02, 0.034, 0.05]) {
    const h = home({ rooms: room('spring') })
    const body = h.actors[0].body
    body.b.x = 615
    body.b.y = 10
    body.fall()
    let speed = Infinity,
      bounces = 0
    for (let i = 0; i < 700 && body.motion; i++) {
      if (body.advance(dt, t + i * dt * 1000, null) === 'bounce') {
        assert.ok(-body.motion.vy < speed)
        speed = -body.motion.vy
        bounces++
      }
    }
    assert.ok(bounces >= 2)
    assert.ok(body.support?.spring)
    assert.equal(body.motion, null)
    assert.match(visit(h.actors[1], h, t + 6000, 0), /已经有伙伴/)
  }
})
