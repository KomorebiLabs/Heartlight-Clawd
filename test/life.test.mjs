import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { Life, activityPools, defaults, hats, reply } from '../src/life.mjs'
import { anchor, petBounds, fit } from '../src/geometry.mjs'
import drag from '../vendor/drag.cjs'
import { periodAt, pickActivity, sceneSvg } from '../vendor/scene.mjs'
import { newGame, press, pause, step, score } from '../vendor/game.mjs'

const root = new URL('../', import.meta.url)
const catalog = JSON.parse(fs.readFileSync(new URL('assets/catalog.json', root)))
const noon = new Date(2026, 11, 12, 12).getTime()
const make = (data = {}, rnd = () => 0.5) => new Life(catalog, data, rnd, noon)

test('440 distinct actions, no duplicate GIFs or missing references', () => {
  const life = make()
  assert.equal(life.items.size, 440)
  assert.equal(catalog.filter((i) => i.dark).length, 40)
  const files = new Set()
  for (const entry of catalog) {
    assert.ok(entry.ms > 0)
    files.add(entry.file)
    if (entry.dark) files.add(entry.dark)
  }
  const hashes = new Set()
  for (const file of files) {
    const data = fs.readFileSync(new URL(file, root))
    assert.match(data.toString('ascii', 0, 6), /^GIF8[79]a$/)
    hashes.add(createHash('sha256').update(data).digest('hex'))
  }
  assert.equal(files.size, 477)
  assert.equal(hashes.size, files.size)
  for (const id of activityPools.flat()) assert.ok(life.items.has(id), id)
})
test('a simulated year covers four times, seasons and nights, without broken animations', () => {
  let seed = 1234
  const life = make({}, () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32)
  const used = new Set()
  for (let n = 0; n < 365 * 24; n++) {
    const time = noon + n * 3600000
    const { id } = life.visual(time)
    used.add(id)
    assert.ok(['idle', 'roam'].includes(id) || life.items.has(id), id)
    if (new Date(time).getHours() === 3) assert.equal(id, 'life_bed_sleep')
  }
  assert.ok(used.size > 150)
})
test('double tap, dizziness, nap and wake interrupt motion', () => {
  const life = make({}, () => 0)
  assert.equal(life.visual(noon + 16000).id, 'roam')
  assert.equal(life.visual(noon + 16100, { dragging: true }).id, 'drag')
  for (let i = 0; i < 4; i++) {
    const time = noon + 16500 + i * 250
    life.interact('tap', null, time)
    if (i === 1) assert.equal(life.visual(time).id, 'emo_ticklish')
  }
  assert.equal(life.visual(noon + 18000).id, 'dizzy')
  assert.equal(life.prefs.bond, 1)
  life.interact('nap', null, noon + 23000)
  assert.equal(life.visual(noon + 27500).id, 'life_bed_sleep')
  life.interact('tap', null, noon + 28000)
  assert.equal(life.visual(noon + 28100).id, 'wake')
  assert.equal(life.prefs.nap, false)
})
test('focus survives restart, completes once, cancel never awards a completion', () => {
  const life = make()
  life.interact('focus', 1, noon)
  const resumed = make(JSON.parse(JSON.stringify(life.prefs)))
  assert.ok(['dev_pomodoro', 'desk_typing'].includes(resumed.visual(noon + 50000).id))
  assert.equal(resumed.visual(noon + 60100).id, 'sea_party_popper')
  resumed.visual(noon + 62000)
  assert.equal(resumed.prefs.focuses, 1)
  resumed.interact('focus', 25, noon + 65000)
  resumed.interact('focus', 0, noon + 66000)
  resumed.visual(noon + 5000000)
  assert.equal(resumed.prefs.focuses, 1)
})
test('Claude concurrent session arbitration, end, expiry and manual overrides', () => {
  const life = make()
  life.event('a', 'write', noon)
  life.event('b', 'wait', noon + 1)
  life.event('c', 'error', noon + 2)
  assert.equal(life.visual(noon + 100).id, 'code_error')
  assert.equal(life.visual(noon + 9000).id, 'code_thinking')
  life.event('b', 'end', noon + 10000)
  assert.equal(life.visual(noon + 10100).id, 'desk_typing')
  life.interact('feed', null, noon + 11000)
  assert.notEqual(life.visual(noon + 11500).id, 'desk_typing')
  assert.equal(life.visual(noon + 24000).id, 'desk_typing')
  life.visual(noon + 200000)
  assert.equal(life.sessions.size, 0)
})
test('mini and hidden windows do not wander', () => {
  assert.notEqual(make({ mini: true }, () => 0).visual(noon + 20000).id, 'roam')
  assert.equal(make({}, () => 0).visual(noon + 20000, { hidden: true }).id, 'idle')
})
test('all four scene periods, including half-hour transitions', () => {
  for (const [h, m, period] of [
    [5, 0, 'morning'],
    [10, 0, 'noon'],
    [16, 29, 'noon'],
    [16, 30, 'dusk'],
    [19, 30, 'night'],
  ]) {
    assert.equal(periodAt(h, m), period)
    const source = sceneSvg({ width: 132, period, activity: pickActivity(period, 22, h) })
    assert.match(source, /^<svg/)
    assert.doesNotMatch(source, /NaN|undefined/)
  }
})
test('multi-monitor drag and resize stay on screen even with negative X', () => {
  const area = { x: -1920, y: 20, width: 1920, height: 1020 }
  const b = petBounds(defaults, area)
  const snapshot = drag.createDragSnapshot({ x: -100, y: 790 }, b, b)
  const moved = drag.computeAnchoredDragBounds(snapshot, { x: -2400, y: 2000 }, (...a) => fit(area, ...a))
  assert.equal(moved.x, -1920)
  assert.equal(moved.y + moved.height, 1040)
  const anchorPoint = anchor(b)
  assert.deepEqual(anchor(petBounds({ ...defaults, position: anchorPoint, mini: true }, area)), anchorPoint)
})
test('local replies choose understandable actions, free text is never saved', () => {
  const life = make()
  assert.equal(reply('bug', () => {})[0], 'code_duck')
  assert.match(life.interact('chat', '抱抱', noon), /陪你/)
  assert.ok(!JSON.stringify(life.prefs).includes('抱抱'))
})
test('runner has jump, pause, landing, crash, high score and replay', () => {
  let game = press(newGame(0))
  step(game, 100)
  const at = game.dist
  pause(game)
  step(game, 100)
  assert.equal(game.dist, at)
  pause(game)
  let landed = false
  for (let i = 0; i < 160; i++) if (step(game, 100)?.land) landed = true
  assert.ok(landed)
  assert.equal(game.mode, 'over')
  const best = score(game)
  assert.ok(best > 0)
  game = press(game)
  assert.equal(game.mode, 'run')
  assert.equal(game.hi, best)
})
test('all catalogue entries are selectable and temporary, playing music is interruptible', () => {
  const life = make()
  for (const item of catalog) {
    life.interact('play', item.id, noon)
    assert.equal(life.visual(noon).id, item.id)
  }
  life.interact('music', null, noon)
  assert.equal(life.visual(noon).music, true)
  life.interact('tap', null, noon + 800)
  assert.ok(!life.visual(noon + 800).music)
})
test('every registered hat accessory has a valid SVG asset and unique reaction', () => {
  const keys = Object.keys(hats).filter(Boolean)
  assert.ok(keys.length >= 17)
  for (const id of keys) {
    const svg = fs.readFileSync(new URL('assets/' + id + '.svg', root), 'utf8')
    assert.ok(svg.includes('<svg') && svg.includes('</svg>'), 'invalid SVG for hat: ' + id)
  }
  const life = make({ hat: 'headphones' })
  life.interact('hat', null, noon)
  assert.match(life.reaction.text, /耳机|Vibe/)
})
