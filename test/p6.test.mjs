import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { Body } from '../src/physics.mjs'
import { readBackup } from '../src/preferences.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const t = new Date(2026, 6, 1, 11).getTime()
const area = { id: 'main', x: 0, y: 0, width: 1440, height: 900 }
const home = (saved = {}, now = t) =>
  new Company(
    catalog,
    { mode: 'free', count: 3, pace: 4, roam: false, social: false, ...saved },
    () => area,
    now,
    () => 0.5,
  )

for (const [kind, next, finale] of [
  ['vibe', '换台电脑试试', '一键开工'],
  ['deploy', '先给一只试用', '第一封用户来信'],
])
  test(
    kind + ' keeps its original speakers and unresolved promise through interruptions and import',
    () => {
      const h = home()
      const [lead, mate, guest] = h.actors
      lead.body.b.x = 900
      mate.body.b.x = 700
      guest.body.b.x = 300
      assert.equal(h.activity(lead, kind, t + 6000), undefined)
      h.tick(t + 24000)
      const friends = h.social.friends
      assert.equal(friends.get(lead, mate).sequel, next)
      assert.equal(friends.get(lead, guest).sequel, undefined)
      assert.equal(friends.get(mate, guest).sequel, undefined)
      h.interact(mate, 'invite', lead.id, t + 25000)
      assert.equal(h.social.title, next)
      assert.equal(h.social.pair[0], lead)
      h.interact(lead, 'tap', 'head', t + 26000)
      assert.equal(friends.get(lead, mate).sequel, next)
      const saved = readBackup(JSON.stringify({ format: 'komorebi-clawd-v1', home: h.snapshot() }), catalog)
      const restored = home(saved, t + 30000)
      const [a, b] = restored.actors
      a.body.b.x = 500
      b.body.b.x = 650
      restored.interact(b, 'invite', a.id, t + 37000)
      assert.equal(restored.social.title, next)
      assert.equal(restored.social.pair[0], a)
      restored.tick(t + 51000)
      assert.equal(restored.social.friends.get(a, b).sequel, finale)
      restored.interact(b, 'invite', a.id, t + 53000)
      assert.equal(restored.social.title, finale)
      restored.tick(t + 67000)
      const r = restored.social.friends.get(a, b)
      assert.equal(r.sequel, undefined)
      assert.equal(r.lead, undefined)
      assert.equal(r.times, 3)
    },
  )

for (const mode of ['hidden', 'pause', 'present'])
  test(mode + ' preserves the last beat and delays its journal entry', () => {
    const h = home({ count: 1 })
    const [a] = h.actors
    a.life.routine = { id: 'code_todo', theme: '工作', story: '开工仪式', more: false, until: t + 30000 }
    a.life.next = t + 50000
    h.tick(t + 6500)
    assert.equal(a.view.id, 'code_todo')
    h.prefs.paused = mode === 'pause'
    if (mode === 'present') h.prefs.mode = mode
    h.tick(t + 10000, mode === 'hidden')
    h.tick(t + 70000, mode === 'hidden')
    h.prefs.paused = false
    h.prefs.mode = 'free'
    h.tick(t + 80000)
    assert.equal(a.view.id, 'code_todo')
    assert.equal(a.life.routine.until, t + 100000)
    h.tick(t + 99999)
    assert.equal(h.journal.data.serial, 0)
    h.tick(t + 100000)
    h.tick(t + 100100)
    assert.equal(h.journal.data.serial, 1)
  })

test('an idle scholar responds to a coding mishap once, only on the same desktop', () => {
  const h = home({ social: true })
  const [a, b, c] = h.actors
  for (const member of h.actors) {
    member.view = { id: 'idle' }
    member.life.reaction = null
    member.body.b.x = 200 + member.id * 110
  }
  a.view = a.life.routine = { id: 'code_leak', story: '排查内存', theme: '工作' }
  c.life.prefs.trait = 'scholar'
  h.social.observe(h.actors, h.prefs, t + 15000)
  assert.equal(c.view.id, 'dev_log_scroll')
  assert.equal(b.view.id, 'idle')
  h.social.observe(h.actors, h.prefs, t + 30000)
  assert.equal(b.view.id, 'idle')
  a.view = a.life.routine = { id: 'code_conflict', story: '整理分支', theme: '工作' }
  c.view = { id: 'idle' }
  c.body.area = { ...area, id: 'other' }
  h.social.observe(h.actors, h.prefs, t + 45000)
  assert.equal(b.view.id, 'dev_git_graph')
  assert.equal(c.view.id, 'idle')
})

test('jump momentum survives a disappearing ledge and a lower ledge gets a stronger landing', () => {
  const jump = (y) => {
    const body = new Body({ x: 120, y: 360, width: 140, height: 160 }, area)
    const target = { id: 'window', min: 310, max: 580, y }
    body.jump(target, 450, t)
    return { body, target, hop: body.motion }
  }
  const { body, target } = jump(360)
  body.advance(0.01, t + 195, target)
  const x = body.b.x,
    y = body.b.y
  assert.equal(body.advance(0.01, t + 205, null), 'drop')
  body.advance(0.01, t + 215, null)
  assert.ok(body.b.x > x && body.b.y < y)
  const land = (y) => {
    const { body, target, hop } = jump(y)
    assert.equal(body.advance(0.01, t + 780, target), 'perch')
    assert.equal(body.b.y, y)
    return hop.impact
  }
  assert.ok(land(560) > land(360))
})
