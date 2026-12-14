import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { validJournal } from '../src/journal.mjs'
import bridge from '../src/bridge.cjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const area = { id: 'main', x: 0, y: 0, width: 1440, height: 900 }
const baseTime = new Date(2026, 5, 10, 10, 0, 0).getTime()

test('Company.signal distributes concurrent coding-agent sessions across awake pets with session stickiness', () => {
  const c = new Company(catalog, { count: 3, mode: 'free', autoSleep: false }, () => area, baseTime)
  for (const m of c.actors) m.life.reaction = null
  const [a, b, d] = c.actors
  b.life.prefs.nap = true

  assert.equal(c.signal('s1', 'write', baseTime + 100), a)
  assert.equal(c.signal('s2', 'run', baseTime + 120), d) // Skips napping b
  assert.equal(c.signal('s1', 'error', baseTime + 140), a) // Sticky to s1 owner
  c.tick(baseTime + 200)
  assert.equal(a.view.id, 'code_error')
  assert.equal(d.view.id, 'dev_terminal')

  c.signal('s1', 'end', baseTime + 300)
  assert.equal(a.life.sessions.size, 0)
  assert.equal(d.life.sessions.size, 1)
  assert.equal(c.signal('unknown', 'end', baseTime + 320), null)
})

test('bridge.project supports generic local agent signals and cross-agent tool aliases without leaking ids', () => {
  const direct = bridge.project({ session_id: 'secret-agent-42', state: 'run' })
  assert.equal(direct.state, 'run')
  assert.equal(JSON.stringify(direct).includes('secret'), false)
  assert.equal(bridge.project({ session_id: 'x', state: 'invalid' }), null)

  assert.equal(bridge.project({ hook_event_name: 'PreToolUse', tool_name: 'read_file' }).state, 'read')
  assert.equal(bridge.project({ hook_event_name: 'PreToolUse', tool_name: 'grep_search' }).state, 'search')
  assert.equal(bridge.project({ hook_event_name: 'PreToolUse', tool_name: 'apply_patch' }).state, 'write')
  assert.equal(bridge.project({ hook_event_name: 'PreToolUse', tool_name: 'run_command' }).state, 'run')
})

test('long absence triggers warm multi-pet reunion greeting', () => {
  const fourDaysAgo = baseTime - 4 * 86400000
  const c = new Company(
    catalog,
    {
      count: 3,
      mode: 'free',
      autoSleep: false,
      memory: { seen: fourDaysAgo, events: [], growth: {}, meals: {}, toys: {}, hours: {}, touches: 0 },
      companions: [
        { memory: { seen: fourDaysAgo, events: [], growth: {}, meals: {}, toys: {}, hours: {}, touches: 0 } },
        { memory: { seen: fourDaysAgo, events: [], growth: {}, meals: {}, toys: {}, hours: {}, touches: 0 } },
      ],
    },
    () => area,
    baseTime,
  )
  assert.equal(c.actors[0].life.reaction.id, 'emo_lovestruck')
  assert.match(c.actors[0].life.reaction.text, /好久不见/)
  assert.equal(c.actors[1].life.reaction.id, 'emo_happy_skip')
  assert.match(c.actors[1].life.reaction.text, /回来/)
  assert.equal(c.actors[2].life.reaction.id, 'emo_high_five')
})

test('learned usual work hour greets with coffee once per day and 90-minute work suggests a stretch', () => {
  const c = new Company(
    catalog,
    {
      count: 2,
      mode: 'free',
      autoSleep: false,
      memory: {
        seen: baseTime - 3600000,
        events: [],
        growth: {},
        meals: {},
        toys: {},
        hours: { 10: 4 },
        touches: 0,
      },
    },
    () => area,
    baseTime,
  )
  c.actors[0].life.reaction = null
  c.prefs.mode = 'study'
  c.tick(baseTime + 1000)
  assert.equal(c.actors[0].life.reaction?.id, 'code_coffee')
  assert.match(c.actors[0].life.reaction.text, /开工/)

  // Leaving and re-entering study on the same calendar day does not repeat the greeting.
  c.prefs.mode = 'free'
  c.tick(baseTime + 10000)
  c.actors[0].life.reaction = null
  c.prefs.mode = 'study'
  c.tick(baseTime + 20000)
  assert.equal(c.actors[0].life.reaction, null)

  // Continuous 90-minute work triggers a gentle stretch reminder.
  c.tick(baseTime + 20000 + 91 * 60000)
  assert.equal(c.actors[0].life.reaction?.id, 'stretch_tall')
  assert.match(c.actors[0].life.reaction.text, /伸个懒腰/)
})

test('30-day and 100-day companionship milestones unlock stamps and pass journal validation', () => {
  const met = new Date(2026, 0, 1, 9, 0, 0).getTime()
  const day30 = new Date(2026, 0, 30, 10, 0, 0).getTime()
  const day100 = new Date(2026, 3, 10, 10, 0, 0).getTime()
  const c = new Company(catalog, { count: 2, met, mode: 'free', autoSleep: false }, () => area, day30)
  c.tick(day30 + 1000)
  assert.ok(c.journal.data.stamps.week)
  assert.ok(c.journal.data.stamps.month)
  assert.ok(!c.journal.data.stamps.hundred)
  assert.equal(validJournal(c.journal.data), true)

  c.tick(day100 + 1000)
  assert.ok(c.journal.data.stamps.hundred)
  assert.equal(validJournal(c.journal.data), true)
})
