// Replay day-to-day life without any desktop or timer APIs.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Company } from '../src/company.mjs'
const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const time = new Date(2026, 6, 1, 10).getTime()
const area = { x: 0, y: 0, width: 1440, height: 900 }
const windows = [null, { ...area, id: 'full' }, { x: 210, y: 270, width: 840, height: 600, id: 'roof' }]
for (const count of [1, 2, 5]) {
  let seed = 1
  const h = new Company(
    catalog,
    { count },
    () => area,
    time,
    () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32,
  )
  const seen = new Set(),
    stories = new Set()
  const activities = new Set()
  let pair = 0,
    perch = 0,
    reply = 0,
    lastReply = -Infinity
  let t = 0
  for (; t < 36000000; t += 50) {
    const now = time + t
    if (t % 100 === 0) h.surface(windows[Math.floor(t / 44800) % windows.length], now)
    h.tick(now)
    if (h.social.kind) activities.add(h.social.kind)
    if (h.social.pair?.length > 1) pair++
    if (h.social.lastReply !== lastReply) {
      reply++
      lastReply = h.social.lastReply
    }
    if (h.actors.some((a) => a.body.support)) perch++
    for (const { view, body } of h.actors) {
      assert.ok(
        body.b.x >= 0 && body.b.x + body.b.width <= area.width && body.b.y >= 0 && body.b.y <= body.floor,
      )
      if (view.story) {
        seen.add(view.id)
        stories.add(view.story)
      }
    }
    assert.equal(
      seen.size + h.rotation.left.size,
      catalog.length,
      'Counted an invisible story step at ' + t,
    )
    if (!h.rotation.left.size) break
  }
  assert.equal(seen.size, catalog.length)
  assert.ok(perch > 0)
  if (count > 1) assert.ok(pair > 0 && reply > 0)
  console.log({
    count,
    minutes: +(t / 60000).toFixed(2),
    actions: seen.size,
    stories: stories.size,
    socialSeconds: pair / 20,
    activities: [...activities],
    windowSeconds: perch / 20,
    replies: reply,
  })
}
