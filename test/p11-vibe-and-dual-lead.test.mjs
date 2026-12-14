import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { PetWindows, signalToneFor } from '../src/pet-windows.mjs'
import { validJournal } from '../src/journal.mjs'
import { chooseDuet, dualLeadDuets, duets } from '../src/duets.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const area = { id: 'main', x: 0, y: 0, width: 1440, height: 900 }
const baseTime = new Date(2026, 5, 10, 14, 0, 0).getTime()

test('Vibe Coding aura tones and one-shot audio cues propagate cleanly through PetWindows', () => {
  assert.equal(signalToneFor('permission'), 'alert')
  assert.equal(signalToneFor('error'), 'alert')
  assert.equal(signalToneFor('limit'), 'alert')
  assert.equal(signalToneFor('write'), 'write')
  assert.equal(signalToneFor('plan'), 'write')
  assert.equal(signalToneFor('todo'), 'write')
  assert.equal(signalToneFor('run'), 'run')
  assert.equal(signalToneFor('subagent'), 'run')
  assert.equal(signalToneFor('done'), 'run')
  assert.equal(signalToneFor('think'), 'think')
  assert.equal(signalToneFor(''), '')

  const sent = []
  const fakeWin = () => ({
    setAlwaysOnTop() {},
    once() {},
    showInactive() {},
    hide() {},
    setBounds() {},
    setIgnoreMouseEvents() {},
    setShape() {},
    isDestroyed: () => false,
    destroy() {},
    loadFile: () => Promise.resolve(),
    webContents: {
      setWindowOpenHandler() {},
      once() {},
      on() {},
      send: (_, payload) => sent.push(payload),
    },
  })

  const c = new Company(catalog, { count: 1, mode: 'free', autoSleep: false }, () => area, baseTime)
  const a = c.actors[0]
  a.life.reaction = null
  const pw = new PetWindows(fakeWin, 'pet.html')
  pw.shared = false
  pw.reconcile(c.actors, c.prefs)

  c.signal('s1', 'permission', baseTime + 100)
  c.tick(baseTime + 150)
  pw.render(a, c.prefs, true, false, false)
  assert.equal(sent.at(-1).signalTone, 'alert')
  assert.equal(sent.at(-1).cue, 'permission')

  // Next render of the same event must not replay the audio cue.
  pw.render(a, c.prefs, true, false, false)
  assert.equal(sent.at(-1).cue, null)

  // Quiet mode suppresses both the aura bar and any pending audio cue.
  c.signal('s1', 'done', baseTime + 300)
  c.tick(baseTime + 350)
  pw.render(a, { ...c.prefs, quiet: true }, true, false, false)
  assert.equal(sent.at(-1).signalTone, '')
  assert.equal(sent.at(-1).cue, null)
})

test('daily Vibe Coding journal summary tracks tasks, subagents, errors, minutes and resets on new day', () => {
  const c = new Company(catalog, { count: 2, mode: 'free', autoSleep: false }, () => area, baseTime)
  c.signal('s1', 'start', baseTime + 100)
  c.signal('s1', 'subagent_start', baseTime + 200, { subagent: 'sub1' })
  c.signal('s1', 'error', baseTime + 300)
  c.signal('s1', 'done', baseTime + 4 * 60000)

  const vibe = c.journal.data.vibe
  assert.equal(vibe.tasks, 1)
  assert.equal(vibe.subagents, 1)
  assert.equal(vibe.errors, 1)
  assert.equal(vibe.minutes, 4)
  assert.equal(validJournal(c.journal.data), true)

  // Legacy journal objects without `vibe` remain valid.
  const legacy = { ...c.journal.data }
  delete legacy.vibe
  assert.equal(validJournal(legacy), true)

  // Next calendar day resets counters cleanly.
  const nextDay = baseTime + 26 * 3600 * 1000
  c.signal('s2', 'done', nextDay)
  assert.equal(c.journal.data.vibe.tasks, 1)
  assert.equal(c.journal.data.vibe.subagents, 0)
  assert.equal(c.journal.data.vibe.errors, 0)
})

test('Clawd + Sneki dual-lead pair unlocks exclusive 3-act duets and journal notes while two Clawds keep standard pool', () => {
  const ids = new Set(catalog.map((i) => i.id))
  const dual = new Company(
    catalog,
    { count: 2, mode: 'free', autoSleep: false, companions: [{ name: 'Sneki', persona: 'sneki' }] },
    () => area,
    baseTime,
  )
  assert.equal(dualLeadDuets.length, 5)
  for (const title of dualLeadDuets) {
    assert.equal(duets[title].length, 3)
    for (const [a, b] of duets[title]) assert.ok(ids.has(a) && ids.has(b))
    dual.journal.activity(baseTime, dual.actors, title, duets[title][2][0], dual.social.friends)
    const logged = dual.journal.data.pages[0].items.find((e) => e.title === title)
    assert.ok(logged && logged.text !== '和伙伴一起玩了一场。', 'Expected custom journal line for ' + title)
  }
  const seen = new Set()
  for (let i = 0; i < dualLeadDuets.length; i++) {
    const picked = chooseDuet(dual.actors, {}, i)
    assert.ok(dualLeadDuets.includes(picked), 'Expected dual-lead duet, got ' + picked)
    seen.add(picked)
  }
  assert.equal(seen.size, dualLeadDuets.length)

  const classic = new Company(catalog, { count: 2, mode: 'free', autoSleep: false }, () => area, baseTime)
  const classicPicked = chooseDuet(classic.actors, {}, 0)
  assert.equal(dualLeadDuets.includes(classicPicked), false)
})
