// One virtual day per group. Change windows every 30 seconds, switch modes every ten minutes, and mix in throws.
import { Company } from '../src/company.mjs'
import { validJournal } from '../src/journal.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const epoch = new Date(2026, 5, 8, 9).getTime()
const area = { id: 'main', x: 0, y: 0, width: 1440, height: 900 }
for (const count of [1, 3, 5]) {
  let seed = 711
  const h = new Company(
    catalog,
    {
      count,
      rooms: {
        main: [
          { kind: 'floor', x: 0.2, y: 0.6, w: 0.5, h: 0.01 },
          { kind: 'swing', x: 0.08, y: 0.58, w: 0.1, h: 0.16 },
          { kind: 'desk', x: 0.45, y: 0.8, w: 0.1, h: 0.16 },
          { kind: 'spring', x: 0.76, y: 0.65, w: 0.1, h: 0.16 },
        ],
      },
    },
    () => area,
    epoch,
    () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32,
  )
  let i = 0,
    drags = 0,
    maxBytes = 0,
    changed = 0
  for (let t = 0; t < 86400000; t += h.actors.some((a) => a.body.motion) || h.social.relay ? 40 : 400) {
    const now = epoch + t
    if (t >= i * 30000) {
      const a = h.actors[i % count]
      h.prefs.mode = ['free', 'play', 'study', 'free', 'free', 'auto', 'rest', 'free'][
        Math.floor(i / 20) % 8
      ]
      const rect = { id: 'A', x: 140 + (i % 15) * 14, y: 135 + (i % 20) * 12, width: 790, height: 440 }
      h.surface(
        [null, rect, { ...area, id: 'A' }, { ...rect, x: 0, y: 0, width: 720, height: 900 }][i % 4],
        now,
      )
      if (i % 7 === 3 && !h.presence.calm) {
        const point = { x: 240 + (i % 10) * 88, y: 170 + (i % 5) * 125 }
        h.gesture(a, 'start', point, now - 80, { x: 0.5, y: 0.5 })
        h.gesture(a, 'end', { x: point.x + 67, y: point.y - 55 }, now - 25)
        drags++
      }
      if (i % 20 === 0) {
        assert.ok(validJournal(h.journal.data))
        maxBytes = Math.max(maxBytes, Buffer.byteLength(JSON.stringify(h.snapshot())))
      }
      i++
    }
    h.tick(now)
    for (const a of h.actors) {
      const { b, floor } = a.body
      assert.ok(b.x >= 0 && b.y >= 0 && b.y <= floor && b.x + b.width <= 1440, String(t))
      if (a.prev !== a.view.id) changed++
      a.prev = a.view.id
      assert.ok(a.life.mind.m.events.length <= 8)
    }
  }
  const visits = h.actors.flatMap((a) => Object.values(a.life.mind.m.visits)).reduce((a, b) => a + b, 0)
  assert.ok(visits > 0)
  for (const record of Object.values(h.social.friends.records)) assert.ok(record.recent.length <= 3)
  console.log({ hours: 24, count, drags, changed, maxBytes, visits })
}
