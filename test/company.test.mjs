import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { Rotation } from '../src/rotation.mjs'
import { stories, replies } from '../src/stories.mjs'
import { scenes } from '../src/social.mjs'
import { panelPosition } from '../src/geometry.mjs'
const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const ids = catalog.map((i) => i.id)
const time = new Date(2026, 6, 8, 10).getTime()
const area = { x: 0, y: 0, width: 1440, height: 900 }
const home = (save = {}, rng = () => 0.6) =>
  new Company(catalog, { pace: 4, ...save }, () => area, time, rng)
test('every action belongs to exactly one story, all reactions and paired scenes exist', () => {
  assert.equal(new Set(stories.map((s) => s.title)).size, stories.length)
  assert.deepEqual(stories.flatMap((s) => s.actions).sort(), ids.slice().sort())
  for (const [cause, [response]] of Object.entries(replies)) {
    assert.ok(ids.includes(cause), cause)
    assert.ok(ids.includes(response), response)
  }
  for (const [a, b] of scenes.flat()) assert.ok(ids.includes(a) && ids.includes(b), a + ' ' + b)
})
test('a concurrent cycle yields all 440 actions once, preserving the order of every episode', () => {
  let rng = 108
  const rotation = new Rotation(
    catalog,
    undefined,
    () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 2 ** 32,
  )
  const seen = []
  const owners = new Map()
  for (let i = 0; i < 500 && rotation.left.size; i++) {
    const result = rotation.next(i % 5, new Date(time + i * 4000), ['life_fishing'])
    if (!result) continue
    seen.push(result.id)
    if (!owners.has(result.story)) owners.set(result.story, i % 5)
    assert.equal(owners.get(result.story), i % 5)
    assert.equal(stories.find((s) => s.title === result.story).actions[result.step - 1], result.id)
  }
  assert.deepEqual(seen.sort(), ids.slice().sort())
  assert.ok(rotation.next(0, new Date(time), []))
})
test('interruption and restart resume a story, removing a member releases its reservation', () => {
  const h = home({ social: false, roam: false })
  h.tick(time + 7000)
  const original = h.actors[0].view
  h.interact(h.actors[0], 'tap', 'head', time + 7100)
  h.tick(time + 7200)
  assert.notEqual(h.actors[0].view.id, original.id)
  const save = JSON.parse(JSON.stringify(h.snapshot()))
  const restored = home(save)
  restored.tick(time + 7200)
  assert.equal(restored.actors[0].view.story, original.story)
  assert.equal(restored.actors[0].view.step, 2)
  restored.tick(time + 9800)
  assert.ok(restored.rotation.routes[1].story)
  restored.setCount(1, time + 9900)
  assert.equal(restored.rotation.routes[1], undefined)
})
test('pets move together, play complementary roles, break apart when touched', () => {
  const h = home()
  const [a, b] = h.actors
  b.body.b.x = 180
  a.life.next = b.life.next = time + 20000
  h.tick(time + 13000)
  assert.ok(h.social.pair)
  assert.equal(a.body.motion.type, 'walk')
  for (let ms = 13020; ms <= 16700; ms += 20) h.tick(time + ms)
  assert.ok(a.view.pair && b.view.pair)
  assert.notEqual(a.view.id, b.view.id)
  assert.ok(b.view.text && !a.view.text)
  h.tick(time + 20800)
  assert.ok(a.view.text && !b.view.text)
  h.interact(b, 'tap', 'hand', time + 20900)
  h.tick(time + 20920)
  assert.equal(h.social.pair, null)
  assert.ok(!a.view.pair && !b.view.pair)
  assert.equal(b.life.prefs.bond, 1)
  assert.equal(a.life.prefs.bond, 0)
})
test('nearby idle pets react to a camera without losing their own story', () => {
  const h = home({ roam: false })
  h.rotation.routes[0] = { story: '留住风景' }
  h.rotation.routes[1] = { story: '海上远征' }
  h.tick(time + 6600)
  const [a, b] = h.actors
  assert.equal(a.view.id, 'life_photo_polaroid')
  assert.equal(b.view.id, 'emo_smug_shades')
  assert.equal(h.rotation.routes[1].story, '海上远征')
  assert.equal(h.rotation.left.size, 439)
})
test('changing count keeps identities, hidden pets and solo pets do not start duets', () => {
  const h = home()
  h.actors[1].life.prefs.name = 'Kiwi'
  h.setCount(5, time + 400)
  assert.equal(new Set(h.actors.map((a) => a.body.b.x)).size, 5)
  h.tick(time + 25000, true)
  assert.equal(h.social.pair, undefined)
  h.setCount(1, time + 26000)
  h.tick(time + 27000)
  assert.ok(!h.social.pair)
  const restored = home(JSON.parse(JSON.stringify(h.snapshot())))
  restored.setCount(2, time + 29000)
  assert.equal(restored.actors[1].life.prefs.name, 'Kiwi')
})
test('a home panel avoids both pets and remains inside the screen', () => {
  const h = home()
  const boxes = h.actors.map((a) => a.body.b)
  const pos = panelPosition(area, boxes[0], boxes, 448, 626)
  assert.ok(pos.y >= 0 && pos.x >= 0)
  assert.ok(boxes.every((b) => pos.x + 448 <= b.x || pos.y + 626 <= b.y))
})
test('head, hand, belly and hold use separate reactions and never affect a second pet', () => {
  const h = home({}, () => 0)
  const [a, b] = h.actors
  const results = ['head', 'hand', 'belly', 'hold'].map((zone, i) => {
    h.interact(a, 'tap', zone, time + i * 1200)
    return a.life.reaction.id
  })
  assert.equal(new Set(results).size, 4)
  assert.equal(b.life.prefs.bond, 0)
})
