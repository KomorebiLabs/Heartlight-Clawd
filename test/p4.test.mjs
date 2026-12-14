import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { continuations } from '../src/continuity.mjs'
import { stories } from '../src/stories.mjs'
import { Rotation } from '../src/rotation.mjs'
import { visit } from '../src/visits.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const t = new Date(2026, 6, 1, 11).getTime()
const area = { id: 'a', x: 0, y: 0, width: 1440, height: 900 }
const roof = { id: 'w', x: 310, y: 370, width: 740, height: 500 }
const home = (prefs = {}) =>
  new Company(
    catalog,
    { mode: 'free', roam: false, ...prefs },
    () => area,
    t,
    () => 0.5,
  )
const actions = (title) => stories.find((s) => s.title === title).actions

test('all stories have a valid continuation and the coding thread branches', () => {
  const titles = new Set(stories.map((s) => s.title))
  assert.deepEqual(new Set(continuations.keys()), titles)
  for (const [from, options] of continuations) {
    assert.ok(options.size)
    for (const title of options) assert.ok(titles.has(title) && title !== from, title)
  }
  assert.deepEqual(continuations.get('氛围编程初体验'), new Set(['一键生成又撤回', '上下文告急']))
})

test('a continuation honours old saves, reservations and restored choice reasons', () => {
  const next = actions('一键生成又撤回'),
    branch = actions('上下文告急')
  const r = new Rotation(catalog, [...next, ...branch], () => 0.5, {
    0: { previous: '氛围编程初体验' },
    1: { story: '一键生成又撤回' },
  })
  const first = r.next(0, new Date(t), [])
  assert.equal(first.story, '上下文告急')
  assert.match(first.reason, /氛围编程初体验/)
  const restored = new Rotation(catalog, [...r.left], () => 0.5, JSON.parse(JSON.stringify(r.routes)))
  assert.equal(restored.next(0, new Date(t), []).reason, first.reason)
  const old = new Rotation(catalog, [...next, ...branch], () => 0.5, { 0: { sequel: '一键生成又撤回' } })
  assert.equal(old.next(0, new Date(t), []).story, '一键生成又撤回')
})

test('a four-beat workout charges once at completion, even as the mode changes', () => {
  const h = home({ count: 1, pace: 4, social: false, routes: { 0: { story: '热身操' } } })
  const [a] = h.actors
  let at = t + 6500
  for (const id of actions('热身操')) {
    h.tick(at)
    assert.equal(a.view.id, id)
    assert.equal(a.life.mind.m.energy, 82)
    at = a.view.until
  }
  assert.ok(at < t + 30000)
  h.prefs.mode = 'study'
  h.tick(at)
  h.tick(at + 10)
  assert.equal(a.life.mind.m.energy, 67)
  assert.equal(a.life.mind.m.hunger, 40)
  assert.equal(h.journal.data.serial, 1)
})

test('needs outrank a sequel without stealing another pet’s meal or consuming a hidden beat', () => {
  const mind = home().actors[0].life.mind
  mind.m.hunger = 90
  const r = new Rotation(catalog, [...actions('慢跑日'), ...actions('早餐铺开张')], () => 0, {
    0: { previous: '热身操' },
  })
  assert.equal(r.next(0, new Date(t), [], mind).theme, '餐点')
  const left = r.left.size
  const pause = r.next(1, new Date(t), [], mind)
  assert.equal(pause.story, undefined)
  assert.match(pause.reason, /饿/)
  assert.equal(r.left.size, left)
  assert.ok(r.items.has(pause.id))
  assert.equal(r.next(1, new Date(t), [], mind).story, '慢跑日')
  mind.m.energy = 10
  assert.equal(new Rotation(catalog).next(0, new Date(t), [], mind).theme, '休息')
})

function idlePair() {
  const h = home()
  for (const a of h.actors) a.life.next = t + 60000
  return h
}
test('a colleague finishes saving before accepting, recording the meeting only after the duet', () => {
  const h = idlePair()
  const [a, b] = h.actors
  b.life.routine = { id: 'code_todo', story: '开工仪式', theme: '工作', until: t + 19500, more: false }
  h.tick(t + 13000)
  assert.equal(h.social.request.phase, 'ask')
  assert.equal(b.view.id, 'code_todo')
  h.tick(t + 16000)
  assert.equal(h.social.request.phase, 'waiting')
  assert.match(b.view.text, /存个档/)
  assert.equal(b.life.mind.m.energy, 82)
  h.tick(t + 19500)
  assert.equal(b.life.mind.m.energy, 77)
  assert.equal(h.social.request.phase, 'accepted')
  assert.equal(h.journal.data.serial, 1)
  h.tick(t + 22200)
  assert.ok(a.view.pair && b.view.pair)
  assert.equal(h.social.friends.score(a, b), 0)
  h.tick(t + 55000)
  assert.equal(h.social.friends.score(a, b), 1)
  assert.equal(h.journal.data.serial, 2)
})
test('shyness or exhaustion can decline without fake memories, movement or lost reservations', () => {
  for (const shy of [true, false]) {
    const h = idlePair()
    const [a, b] = h.actors
    if (shy) b.life.prefs.trait = 'shy'
    else b.life.mind.m.energy = 12
    h.tick(t + 13000)
    h.tick(t + 15500)
    assert.equal(h.social.request.phase, 'declined')
    assert.equal(b.view.id, shy ? 'emo_shy' : 'emo_yawn')
    h.tick(t + 18200)
    assert.ok(!a.duet && !b.duet && !h.social.pair)
    assert.equal(h.social.friends.score(a, b), 0)
    assert.equal(h.journal.data.serial, 0)
    assert.equal(h.rotation.left.size, 440)
    assert.equal(h.social.gather('party', h.actors, h.prefs, t + 18500, a), false)
    assert.equal(h.interact(a, 'invite', b.id, t + 19000), undefined)
    assert.ok(a.duet && b.duet)
  }
})
test('no interruption mid-story, and focus or manual contact can cancel an offer', () => {
  for (const how of ['focus', 'tap', 'disable']) {
    const h = idlePair()
    const [a, b] = h.actors
    a.life.routine = { id: 'code_hello', story: '开工仪式', theme: '工作', until: t + 18000, more: true }
    h.tick(t + 13000)
    assert.ok(!h.social.pair)
    h.tick(t + 22000)
    assert.ok(h.social.request)
    if (how === 'disable') h.prefs.social = false
    else h.interact(b, how, how === 'focus' ? 1 : 'head', t + 23000)
    h.tick(t + 23100)
    assert.ok(!h.social.request && !a.duet && !b.duet)
    assert.equal(h.journal.data.serial, 0)
  }
})

test('settled explorers can leave a roof for a nearby kitchen but respect distance and manual placement', () => {
  for (const x of [0.4, 0.91]) {
    const h = home({
      count: 1,
      roam: true,
      explore: true,
      rooms: { a: [{ kind: 'kitchen', x, y: 0.5, w: 0.1, h: 0.1 }] },
    })
    h.surface(roof, t)
    const [a] = h.actors
    a.body.support = a.ledge
    Object.assign(a.body.b, { x: 490, y: a.ledge.y })
    a.perchedAt = t
    a.manualUntil = t + 15000
    a.life.mind.m.hunger = 80
    visit(a, h, t + 13000)
    assert.equal(a.body.motion, null)
    visit(a, h, t + 16000)
    if (x > 0.8) assert.equal(a.body.motion, null)
    else {
      assert.equal(a.body.motion.type, 'visit')
      assert.equal(a.body.support, null)
      h.tick(t + 35000)
      assert.equal(a.life.mind.m.visits.kitchen, 1)
      assert.ok(a.life.mind.m.hunger < 55)
    }
  }
})
test('a thrown ball hits the live roof, but not its previous, covered or removed position', () => {
  const h = home({ count: 1 })
  h.surface(roof, t)
  h.activity(h.actors[0], 'ball', t + 6000)
  const r = h.social.relay
  function falling(y) {
    Object.assign(r.object, { x: 600, y: y - 25 })
    r.thrown = { held: false, vx: 0, vy: 400, start: t + 6100, last: t + 6100 }
    r.advance(t + 6150)
    return r.thrown.vy
  }
  assert.ok(falling(370) < 0)
  assert.equal(r.object.y, 352)
  h.surface({ ...roof, y: 480 }, t + 6200)
  assert.ok(falling(370) > 0)
  assert.ok(falling(480) < 0)
  h.surface({ ...area, id: 'full' }, t + 6300, [roof])
  assert.ok(falling(370) > 0)
  h.surface(null, t + 6400)
  assert.ok(falling(480) > 0)
})
