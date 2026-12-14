// Two weeks on the shared decision clock, without renderer or OS windows.
// Motion and collisions run at finer resolution in day.mjs.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
import { validJournal, limits } from '../src/journal.mjs'
import { readBackup } from '../src/preferences.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const area = { id: 'one', x: 0, y: 0, width: 1440, height: 900 }
const start = new Date(2026, 5, 8).getTime()
let seed = 719
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const h = new Company(catalog, { count: 5, mode: 'free', roam: false }, () => area, start, random)
let maxBytes = 0,
  sameDataIndented = 0,
  offers = 0,
  accepted = 0,
  declined = 0,
  episodes = 0,
  links = 0
const heap = []
for (let day = 1; day <= 14; day++) {
  for (let second = 0; second < 86400; second++) {
    const now = start + ((day - 1) * 86400 + second) * 1000
    if (second % 21600 === 0) h.prefs.mode = ['free', 'study', 'free', 'free'][second / 21600]
    const request = h.social.request
    const phase = request?.phase
    h.tick(now)
    if (h.social.request && h.social.request !== request) offers++
    if (request && request.phase !== phase) {
      if (request.phase === 'accepted') accepted++
      if (request.phase === 'declined') declined++
    }
    for (const a of h.actors) {
      if (a.view.step === 1 && a.view.story !== a.lastStory) {
        episodes++
        if (a.view.reason?.startsWith('接着《')) links++
        a.lastStory = a.view.story
      }
    }
  }
  const data = h.snapshot()
  assert.ok(validJournal(data.journal))
  assert.equal(data.journal.pages.length, Math.min(day, limits.days))
  assert.ok(Object.keys(data.friendships).length <= 10)
  assert.ok(Object.keys(data.routes).length <= 5)
  assert.ok(data.remaining.length <= catalog.length)
  for (const member of [data, ...data.companions]) {
    assert.ok(member.memory.events.length <= 8)
    assert.ok(member.memory.recent.length <= 12)
    assert.equal(new Set(member.memory.recent).size, member.memory.recent.length)
    for (const field of ['hunger', 'energy', 'mood', 'social', 'attachment', 'boredom', 'curiosity']) {
      const value = member.memory[field]
      assert.ok(value >= 0 && value <= 100, field)
    }
  }
  const bytes = Buffer.byteLength(JSON.stringify(data))
  if (bytes > maxBytes) {
    maxBytes = bytes
    sameDataIndented = Buffer.byteLength(JSON.stringify(data, null, 2))
  }
  const backup = JSON.stringify({ format: 'komorebi-clawd-v1', home: data })
  assert.deepEqual(readBackup(backup, catalog).remaining, data.remaining)
  if (global.gc && day >= 7) {
    global.gc()
    heap.push(Math.round(process.memoryUsage().heapUsed / 1024))
  }
}
assert.ok(accepted > 0 && declined > 0 && links > 0)
console.log({
  days: 14,
  offers,
  accepted,
  declined,
  episodes,
  links,
  maxBytes,
  sameDataIndented,
  heapKiBFromDay7: heap,
})
