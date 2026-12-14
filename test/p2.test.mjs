import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { readBackup } from '../src/preferences.mjs'
import { limits, localDay, validJournal } from '../src/journal.mjs'
import { ToyWindow } from '../src/toy-window.mjs'
import { visit } from '../src/visits.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const t = new Date(2026, 6, 7, 10).getTime()
const screen = { id: 'main', x: 0, y: 0, width: 1440, height: 900 }
const home = (saved = {}, now = t) =>
  new Company(
    catalog,
    { mode: 'free', count: 2, pace: 4, roam: false, social: false, ...saved },
    () => screen,
    now,
    () => 0.5,
  )
const reload = (saved, now = t) =>
  home(readBackup(JSON.stringify({ format: 'komorebi-clawd-v1', home: saved }), catalog), now)
const room = (kind, extra = {}) => ({ main: [{ kind, x: 0.35, y: 0.5, w: 0.2, h: 0.32, ...extra }] })
const recent = (h) => h.journal.data.pages[0].items

test('old homes start with blank pages, only completed stories and timers are logged', () => {
  const old = home().snapshot()
  delete old.journal
  const h = reload(old),
    [a] = h.actors
  h.interact(a, 'chat', '机密聊天内容', t)
  a.life.event('private-session', 'end', t)
  h.interact(a, 'focus', 1, t + 100)
  h.interact(a, 'focus', 0, t + 200)
  h.tick(t + 300)
  assert.equal(h.journal.data.pages.length, 0)
  h.interact(a, 'focus', 1, t + 500)
  h.tick(t + 60500)
  h.tick(t + 61000)
  assert.equal(recent(h)[0].count, 1)
  assert.equal(recent(h)[0].stamp, 'focus')
  assert.doesNotMatch(JSON.stringify(h.journal.data), /机密|private-session/)
  a.life.routine = {
    story: '早餐铺开张',
    theme: '餐点',
    id: 'life_toast_pop',
    more: false,
    until: t + 70000,
  }
  h.tick(t + 69999)
  assert.equal(recent(h).length, 1)
  h.tick(t + 70000)
  assert.equal(recent(h)[0].title, '早餐铺开张')
  assert.equal(h.prefs.journal, undefined, 'do not ship the diary on every state update')
})

test('daily highlights merge by pet, pins survive renaming, midnight, pruning and export', () => {
  const h = home(),
    [a, b] = h.actors
  const now = new Date(2026, 6, 7, 23, 59, 59).getTime()
  const feed = (a, at) => h.interact(a, 'feed', 'life_apple_crunch', at)
  feed(a, now)
  const id = recent(h)[0].id
  h.journal.pin(id)
  a.life.prefs.name = '麻薯'
  feed(a, now + 200)
  feed(b, now + 500)
  assert.deepEqual(
    recent(h).map((e) => e.count),
    [1, 2],
  )
  feed(a, now + 1000)
  assert.equal(h.journal.data.pages.length, 2)
  for (let d = 0; d < 60; d++) {
    const start = new Date(2026, 6, 9 + d, 12).getTime()
    for (let i = 0; i < 100; i++) h.journal.add(start + i, [a], '事件' + i, '测试', 'emo_awe')
  }
  const saved = h.snapshot(),
    data = reload(saved).journal.data
  assert.equal(data.pages.length, limits.days)
  assert.ok(data.pages.every((p) => p.total === 100 && p.items.length === limits.moments))
  assert.equal(data.pins[0].members[0].name, 'Clawd')
  assert.equal(data.pins[0].day, localDay(now))
  assert.equal(data.pins[0].count, 1)
  h.journal.pin(id)
  assert.equal(h.journal.data.pins.length, 0)
  for (const e of recent(h)) h.journal.pin(e.id)
  assert.match(h.journal.pin(h.journal.data.pages[1].items[0].id), /满/)
  assert.ok(validJournal(h.journal.data))
  assert.throws(() => reload({ ...saved, journal: { ...saved.journal, pages: [null] } }), /日记/)
})

test('programmer sequels belong to the same pair across a restart and an interrupted scene', () => {
  const h = home({ trait: 'scholar', count: 3 })
  const [a, b, c] = h.actors
  h.interact(a, 'invite', 1, t + 5000)
  assert.equal(h.social.title, '结对调试')
  const lead = h.social.pair[0].id
  h.tick(t + 19000)
  assert.equal(recent(h).length, 1)
  assert.equal(recent(h)[0].members.length, 2)
  assert.equal(h.social.friends.get(a, c), undefined)
  h.interact(a, 'invite', 1, t + 20000)
  assert.equal(h.social.title, '小黄鸭验收')
  h.interact(b, 'tap', 'head', t + 22000)
  assert.equal(recent(h).length, 1)
  const next = reload(h.snapshot(), t + 23000)
  const [x, y] = next.actors
  next.tick(t + 28000)
  ;[x.body.b.x, y.body.b.x] = [y.body.b.x, x.body.b.x]
  next.interact(x, 'invite', 1, t + 30000)
  assert.equal(next.social.title, '小黄鸭验收')
  assert.equal(next.social.pair[0].id, lead)
  next.tick(t + 44000)
  next.interact(x, 'invite', 1, t + 45000)
  assert.equal(next.social.title, '第一次发版')
  next.tick(t + 59000)
  assert.equal(next.social.friends.get(x, y).sequel, undefined)
  assert.deepEqual(
    recent(next).map((e) => e.title),
    ['第一次发版', '小黄鸭验收', '结对调试'],
  )
})

test('shared visits create one entry, interruption creates none, flowering is a real event', () => {
  const h = home({ rooms: room('swing'), roam: true, social: true })
  const [a, b] = h.actors
  h.tick(t + 6000)
  visit(a, h, t + 6000, 0)
  h.tick(t + 25000)
  assert.equal(recent(h).length, 1)
  assert.equal(recent(h)[0].title, '轮流推秋千')
  assert.equal(recent(h)[0].members.length, 2)
  const p = home({ rooms: room('pot', { stage: 2 }), roam: true })
  visit(p.actors[0], p, t + 200, 0)
  p.tick(t + 2300)
  assert.equal(recent(p)[0].stamp, 'bloom')
  assert.equal(p.prefs.rooms.main[0].stage, 3)
  const v = home({ rooms: room('swing'), roam: true, social: true })
  v.tick(t + 6000)
  visit(v.actors[0], v, t + 6000, 0)
  v.interact(v.actors[1], 'tap', 'head', t + 6200)
  v.tick(t + 6300)
  assert.equal(v.journal.data.pages.length, 0)
})

test('seventh local calendar day earns exactly one stamp after restart', () => {
  const start = new Date(2026, 6, 1, 23, 58).getTime()
  const seventh = new Date(2026, 6, 7).getTime()
  const h = home({ met: start }, seventh - 5000)
  h.tick(seventh - 1)
  assert.ok(!h.journal.data.stamps.week)
  h.tick(seventh)
  const next = reload(h.snapshot(), seventh + 10000)
  next.tick(seventh + 11000)
  assert.equal(next.journal.data.stamps.week, seventh)
  assert.equal(recent(next)[0].count, 1)
})

test('free throws hit furniture only on the way down and return to the relay', () => {
  for (const [kind, target] of [
    ['ball', 'spring'],
    ['plane', 'box'],
  ]) {
    for (const dt of [20, 34, 50]) {
      const h = home({ rooms: room(target) })
      h.activity(h.actors[0], kind, t)
      const r = h.social.relay
      r.gesture('start', { x: 560, y: 150 }, t + 10)
      r.gesture('end', { x: 560, y: 285 }, t + 105)
      assert.equal(h.journal.data.pages.length, 0)
      for (let i = 0; i < 60 && !h.journal.revision; i++) h.tick(t + 105 + i * dt)
      if (kind === 'ball') {
        assert.ok(r.thrown.vy < 0)
        assert.equal(recent(h)[0].stamp, 'rebound')
      } else {
        assert.ok(r.thrown.posted)
        assert.equal(recent(h)[0].title, '精准投递')
      }
      for (let i = 1; i < 360 && r.thrown; i++) h.tick(h.last + dt)
      assert.ok(!r.thrown)
      assert.equal(recent(h)[0].count, 1)
    }
  }
})

test('a throw outside the box or through hidden scenery does not count as a delivery', () => {
  for (const [x, decor] of [
    [120, true],
    [560, false],
  ]) {
    const h = home({ rooms: room('box'), decor })
    h.activity(h.actors[0], 'plane', t)
    const r = h.social.relay
    r.gesture('start', { x, y: 150 }, t + 10)
    r.gesture('end', { x, y: 285 }, t + 105)
    for (let i = 0; i < 100; i++) h.tick(t + 105 + i * 34)
    assert.equal(h.journal.revision, 0)
  }
})

test('a second race earns a pair photo and shared stamps require completed scenes', () => {
  const h = home(),
    [a, b] = h.actors
  for (let i = 0; i < 2; i++) {
    const now = t + 5000 + i * 20000
    h.activity(a, 'race', now)
    h.tick(now + 17000)
  }
  h.interact(a, 'invite', 1, t + 46000)
  assert.equal(h.social.title, '赛后合影')
  h.tick(t + 60000)
  h.social.friends.get(a, b).next = '争一争'
  h.interact(a, 'invite', 1, t + 61000)
  h.tick(t + 75000)
  assert.deepEqual(h.journal.data.stamps, {})
  h.interact(a, 'invite', 1, t + 76000)
  h.tick(t + 90000)
  assert.equal(h.journal.data.stamps.friends, t + 90000)
  assert.equal(h.journal.data.stamps.peace, t + 90000)
})

test('a stationary toy does not resend unchanged bounds or sprite state', () => {
  let ready,
    moves = 0,
    paints = 0
  const overlay = new ToyWindow(() => ({
    once: (_, fn) => {
      ready = fn
    },
    loadFile: async () => {},
    setAlwaysOnTop() {},
    setIgnoreMouseEvents() {},
    isDestroyed: () => false,
    showInactive() {},
    webContents: { send: () => paints++ },
    setBounds: () => moves++,
  }))
  const obj = { kind: 'plane', x: 20, y: 30, angle: 2, flip: false }
  overlay.render(obj, true, false)
  ready()
  for (let i = 0; i < 500; i++) overlay.render(obj, true, false)
  assert.deepEqual([moves, paints], [0, 1])
  obj.x += 5
  overlay.render(obj, true, false)
  assert.deepEqual([moves, paints], [1, 1])
  obj.angle += 3
  overlay.render(obj, true, false)
  assert.deepEqual([moves, paints], [1, 2])
})
