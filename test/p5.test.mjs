import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { Rotation } from '../src/rotation.mjs'
import { habits } from '../src/temper.mjs'
import { stories } from '../src/stories.mjs'
import { duration, intermission } from '../src/rhythm.mjs'
import { chooseDuet, milestones } from '../src/duets.mjs'
import { transit } from '../src/explore.mjs'
import { PetWindows } from '../src/pet-windows.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const t = new Date(2026, 5, 9, 11).getTime()
const area = { id: 'a', x: 0, y: 0, width: 1440, height: 900 }
const roof = { id: 'w', x: 240, y: 330, width: 620, height: 480 }
const home = (prefs = {}, random = () => 0.5) =>
  new Company(catalog, { count: 2, mode: 'free', ...prefs }, () => area, t, random)
const save = (h) => JSON.parse(JSON.stringify(h.snapshot()))

test('the visible history is private to a pet, survives a restart and never blocks an explicit choice', () => {
  const h = home({ roam: false, social: false })
  const [a, b] = h.actors
  for (const { id } of catalog.slice(0, 17)) {
    h.interact(a, 'play', id, t + 6000)
    h.tick(t + 6000)
  }
  const recent = a.life.mind.m.recent
  assert.deepEqual(
    recent,
    catalog
      .slice(5, 17)
      .reverse()
      .map((i) => i.id),
  )
  assert.deepEqual(b.life.mind.m.recent, [])
  h.interact(a, 'play', catalog[6].id, t + 6100)
  h.tick(t + 6100, true)
  assert.equal(recent[0], catalog[16].id)
  h.tick(t + 6200)
  assert.equal(a.view.id, catalog[6].id)
  assert.equal(recent[0], a.view.id)
  assert.deepEqual(home(save(h)).actors[0].life.mind.m.recent, recent)
  assert.equal(new Set(recent).size, 12)
})

test('routine, snack and duet choices use recent artwork, but a reserved episode continues in order', () => {
  const [a, b] = home().actors
  const mind = a.life.mind
  const snacks = ['life_toast_pop', 'life_apple_crunch', 'cook_pancake']
  mind.seenAction(snacks[0])
  assert.equal(
    mind.pickAction(snacks, () => 0),
    snacks[1],
  )
  mind.seenAction(snacks[1])
  mind.seenAction(snacks[2])
  assert.equal(
    mind.pickAction(snacks, () => 0),
    snacks[0],
  )
  mind.seenAction('emo_nihao')
  assert.notEqual(chooseDuet([a, b], undefined, 0), '小小乐队')
  const r = new Rotation(catalog, ['chef_arrives', 'cook_egg', 'life_carrot_pull'], () => 0.25)
  assert.equal(r.choose(0, new Date(t), [], mind).entry.title, '早餐铺开张')
  mind.seenAction('chef_arrives')
  assert.equal(r.choose(0, new Date(t), [], mind).entry.title, '晚饭自己做')
  r.routes[0] = { story: '早餐铺开张' }
  assert.equal(r.next(0, new Date(t), [], mind).id, 'chef_arrives')
})

test('all six traits have distinct favorites, lingering respects needs and the legacy fast pace', () => {
  const titles = new Set(stories.map((s) => s.title))
  const picks = Object.values(habits).flatMap((h) => h.favorites || [])
  assert.equal(new Set(picks).size, 18)
  for (const title of picks) assert.ok(titles.has(title), title)
  const [a, b] = home({ trait: 'shy' }).actors
  const read = { id: 'read_glasses', story: '午后读书', theme: '休息' }
  const dwell = (a, pace = 24) => duration(read, 1300, pace, () => 0.4, a.life.mind)
  assert.ok(dwell(a) > dwell(b))
  const regular = dwell(b)
  a.life.mind.m.hunger = 95
  assert.ok(dwell(a) < regular && dwell(a) >= 24000)
  assert.equal(dwell(a) % 1300, 0)
  assert.equal(dwell(a, 4), dwell(b, 4))
  const pause = (trait) => intermission(a.life.prefs, () => 0.5, trait)
  assert.ok(pause('lazy') > pause('shy') && pause('shy') > pause('imp'))
})

test('snack aroma draws an idle foodie, leaving busy and quiet companions alone', () => {
  for (const mode of ['free', 'study', 'planned', 'disabled']) {
    const h = home({ mode: mode === 'study' ? 'study' : 'free', social: mode !== 'disabled' })
    const [a, b] = h.actors
    b.life.prefs.trait = 'foodie'
    if (mode === 'planned') h.assign(b, 'read_glasses', t)
    h.tick(t + 5000)
    h.interact(a, 'feed', 'life_apple_crunch', t + 5100)
    h.tick(t + 5200)
    assert.equal(b.view.id === 'emo_pretty_please', mode === 'free')
    assert.deepEqual(b.life.mind.m.meals, {})
  }
})

test('shared parties do not choose a companion by list order, and a walk seeks only an available friend', () => {
  const h = home({ count: 3, trait: 'clingy' }, () => 0.8)
  const [a, b, c] = h.actors
  const f = h.social.friends
  for (let i = 0; i < 3; i++) f.remember([a, b, c], 'party', '海湾舞会')
  assert.equal(f.companion(a, h.actors), undefined)
  f.remember([a, c], 'visit', '沙发读书会')
  assert.equal(f.companion(a, h.actors), c)
  a.body.b.x = 600
  b.body.b.x = 110
  c.body.b.x = 1080
  h.walk(a)
  assert.ok(a.body.motion.x > 600)
  a.body.motion = null
  c.life.asleep = true
  h.walk(a)
  assert.ok(a.body.motion.x < 600)
  h.setCount(2, t + 8000)
  assert.equal(f.companion(a, h.actors), b)
})

test('milestones belong to one pair and advance only on completion, including across restarts', () => {
  const h = home({ roam: false })
  const [a, b] = h.actors
  const f = h.social.friends
  for (let i = 0; i < 5; i++) f.remember([a, b], 'party', '海湾舞会')
  h.interact(a, 'invite', 1, t + 6000)
  assert.equal(h.social.title, milestones[0])
  h.interact(a, 'tap', 'head', t + 6100)
  assert.equal(f.get(a, b).chapter, undefined)
  const next = home(save(h))
  const [x, y] = next.actors
  next.interact(x, 'invite', 1, t + 9000)
  assert.equal(next.social.title, milestones[0])
  next.tick(t + 42000)
  const record = next.social.friends.get(x, y)
  assert.equal(record.chapter, 1)
  assert.notEqual(chooseDuet([x, y], record, 0), milestones[0])
  for (let i = 0; i < 4; i++) next.social.friends.remember([x, y], 'party', '海湾舞会')
  assert.equal(chooseDuet([x, y], record, 0), milestones[1])
  record.next = '和好如初'
  assert.equal(chooseDuet([x, y], record, 0), '和好如初')
})

test('climbing pulls the body over a roof without a final horizontal snap', () => {
  const h = home({ mode: 'play', count: 1 })
  h.surface(roof, t)
  h.nextTrip = t + 5000
  h.trip = 1
  h.tick(t + 5000)
  const [{ body, ledge }] = h.actors
  assert.equal(body.motion.type, 'climb')
  transit(body, t + 11000, ledge)
  const overhang = body.b.y - ledge.y
  assert.ok(overhang > 20)
  transit(body, t + 11990, ledge)
  const { x, y } = body.b
  assert.equal(transit(body, t + 12000, ledge), 'perch')
  assert.ok(Math.abs(body.b.x - x) < 1 && Math.abs(body.b.y - y) < 1)
})

test('a fullscreen trip stays on the near side and longer cross-window jumps take longer', () => {
  const h = home({ mode: 'play', count: 1 })
  h.surface(area, t)
  const [a] = h.actors
  const b = a.body
  b.b.x = a.ledge.max
  b.support = a.ledge
  h.nextTrip = t + 5000
  h.tick(t + 5000)
  h.tick(t + 5900)
  assert.ok(b.b.x < a.ledge.max - 50 && b.b.x > a.ledge.max * 0.75)
  const hop = (x) => {
    b.support = a.ledge
    b.jump({ ...a.ledge, id: 'other' }, x, t)
    return b.motion.duration
  }
  assert.ok(hop(40) > hop(990))
})

test('the same displacement over a longer interval follows the roof, and resizing cannot fling a pet', () => {
  for (const [ms, resize, drop] of [
    [150, 0, true],
    [450, 0, false],
    [150, 200, false],
  ]) {
    const h = home({ mode: 'play', count: 1 })
    h.surface(roof, t + 5000)
    h.tick(t + 5000)
    const [a] = h.actors
    a.body.support = a.ledge
    a.body.b.x = a.ledge.min + 50
    a.body.b.y = a.ledge.y
    h.surface({ ...roof, x: roof.x + 180, width: roof.width - resize }, t + 5000 + ms)
    assert.equal(a.body.motion?.type === 'air', drop)
    assert.equal(!!a.body.support, !drop)
  }
})

test('five still readers reuse views and a personal appearance update sends just one extra message', () => {
  const h = home({ count: 5 })
  const pets = new PetWindows()
  let sent = 0
  for (const a of h.actors) {
    h.assign(a, 'read_glasses', t)
    const win = {
      setBounds() {},
      setShape() {},
      setIgnoreMouseEvents() {},
      webContents: {
        send() {
          sent++
        },
      },
    }
    pets.entries.set(a, { win, ready: true })
  }
  for (let i = 0; i < 500; i++) {
    h.tick(t + 7000 + i * 100)
    for (const a of h.actors) {
      if (i) assert.equal(a.view, pets.entries.get(a).view)
      pets.render(a, h.prefs)
    }
  }
  assert.equal(sent, 5)
  h.actors[1].life.prefs.hat = 'halo'
  for (const a of h.actors) pets.render(a, h.prefs)
  assert.equal(sent, 6)
})
