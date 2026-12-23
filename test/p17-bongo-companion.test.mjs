import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { VK_KEY_MAP, BongoKeyStats, BongoInputSensor } from '../src/bongo-sensor.mjs'
import {
  BongoWindow,
  BONGO_BASE_WIDTH,
  BONGO_BASE_HEIGHT,
  bongoDimensions,
  clampBongoPosition,
} from '../src/bongo-window.mjs'
import { switches, allowed, readBackup } from '../src/preferences.mjs'
import { BONGO_ACCESSORIES, BONGO_EYEWEAR, bongoTuningFor, BONGO_FREQ_PRESETS } from '../src/bongo-profile.mjs'
import { Company } from '../src/company.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'assets/catalog.json'), 'utf8'))
const rig = JSON.parse(fs.readFileSync(path.join(root, 'assets/bongo/rig-data.json'), 'utf8'))

test('VK_KEY_MAP covers all 87 keys from Bongo rig-data.json and rig includes coolHandFrames', () => {
  const mapped = new Set(VK_KEY_MAP.map(([, code]) => code))
  const rigCodes = new Set(rig.keys.map((k) => k.code))
  assert.equal(VK_KEY_MAP.length, 87)
  assert.equal(mapped.size, 87)
  for (const code of rigCodes) {
    assert.ok(mapped.has(code), 'missing key in VK_KEY_MAP: ' + code)
  }
  assert.ok(Array.isArray(rig.coolHandFrames) && rig.coolHandFrames.length >= 70, 'rig-data.json must include coolHandFrames')
})

test('BongoKeyStats ignores modifiers, computes 60s rolling KPM, and resets cleanly', () => {
  const stats = new BongoKeyStats(60000)
  assert.equal(stats.record('ShiftLeft', 1000), false)
  assert.equal(stats.record('ControlLeft', 1100), false)
  assert.equal(stats.record('KeyA', 1000), true)
  assert.equal(stats.record('Space', 2000), true)
  assert.deepEqual(stats.snapshot(5000), { total: 2, perMinute: 2 })
  assert.deepEqual(stats.snapshot(61500), { total: 2, perMinute: 1 })
  assert.deepEqual(stats.snapshot(63000), { total: 2, perMinute: 0 })
  stats.reset()
  assert.deepEqual(stats.snapshot(63000), { total: 0, perMinute: 0 })
})

test('BongoInputSensor performs edge detection for keys, mouse buttons and cursor delta', () => {
  const pressed = new Set()
  let cursor = { x: 100, y: 100 }
  const events = []
  const sensor = new BongoInputSensor({
    readKeyState: (vk) => (pressed.has(vk) ? -32768 : 0),
    getCursor: () => cursor,
    onEvent: (ev) => events.push(ev),
  })
  assert.equal(sensor.supported, true)

  // Seed cursor and press KeyA + left mouse button
  sensor.poll(1000)
  assert.equal(events.length, 0)

  pressed.add(0x41) // KeyA
  pressed.add(0x01) // LBUTTON
  cursor = { x: 124, y: 116 }
  sensor.poll(1030)
  assert.deepEqual(events, [
    { type: 'key', code: 'KeyA', down: true },
    { type: 'button', button: 0, down: true },
    { type: 'move', dx: 3, dy: 2 },
  ])
  assert.deepEqual(sensor.snapshotStats(1030), { total: 1, perMinute: 1 })

  // Holding the same key emits no duplicate press
  events.length = 0
  sensor.poll(1060)
  assert.equal(events.length, 0)
  assert.deepEqual(sensor.snapshotStats(1060), { total: 1, perMinute: 1 })

  // Releasing emits up edges
  pressed.delete(0x41)
  pressed.delete(0x01)
  sensor.poll(1090)
  assert.deepEqual(events, [
    { type: 'key', code: 'KeyA', down: false },
    { type: 'button', button: 0, down: false },
  ])

  sensor.stop()
  assert.equal(sensor.running, false)
  assert.deepEqual(sensor.snapshotStats(1100), { total: 0, perMinute: 0 })
})

test('BongoWindow scales cleanly, drags with saved position, and destroys when disabled', () => {
  assert.deepEqual(bongoDimensions(100), {
    scale: 100,
    zoom: 1,
    width: BONGO_BASE_WIDTH,
    height: BONGO_BASE_HEIGHT,
  })
  assert.equal(bongoDimensions(20).scale, 55)
  assert.equal(bongoDimensions(200).scale, 140)

  const area = { x: 0, y: 0, width: 1920, height: 1040 }
  const clamped = clampBongoPosition({ x: 9999, y: -9999 }, 300, 255, area)
  assert.ok(clamped.x < area.width && clamped.y >= -40)

  const fakeWins = []
  let savedPos = null
  const sensor = new BongoInputSensor({
    readKeyState: () => 0,
    getCursor: () => ({ x: 500, y: 500 }),
  })
  const bongo = new BongoWindow({
    create: (opts) => {
      const sent = []
      const handlers = new Map()
      const win = {
        opts,
        bounds: { x: opts.x, y: opts.y, width: opts.width, height: opts.height },
        destroyed: false,
        shown: false,
        top: null,
        sent,
        isDestroyed() {
          return this.destroyed
        },
        destroy() {
          this.destroyed = true
        },
        setBounds(b) {
          this.bounds = { ...b }
        },
        setAlwaysOnTop(v) {
          this.top = v
        },
        showInactive() {
          this.shown = true
        },
        once(ev, fn) {
          handlers.set(ev, fn)
        },
        on() {},
        loadFile() {
          return Promise.resolve()
        },
        webContents: {
          send(ch, payload) {
            sent.push([ch, payload])
          },
        },
        triggerReady() {
          handlers.get('ready-to-show')?.()
        },
      }
      fakeWins.push(win)
      return win
    },
    html: 'bongo.html',
    getArea: () => area,
    getCursor: () => ({ x: 500, y: 500 }),
    sensor,
    onSavePosition: (p) => {
      savedPos = p
    },
  })

  // Disabled -> zero windows, sensor stopped
  bongo.sync({ bongoEnabled: false, bongoScale: 85, bongoAccessory: 'headphones', top: true })
  assert.equal(bongo.active, false)
  assert.equal(sensor.running, false)
  assert.equal(fakeWins.length, 0)

  // Enabled -> creates window and starts sensor
  bongo.sync({ bongoEnabled: true, bongoScale: 85, bongoAccessory: 'duck', top: true })
  assert.equal(bongo.active, true)
  assert.equal(sensor.running, true)
  assert.equal(fakeWins.length, 1)
  fakeWins[0].triggerReady()
  assert.equal(fakeWins[0].shown, true)
  assert.equal(fakeWins[0].sent[0][1].accessory, 'duck')

  // Resize while open -> adjusts bounds and sends state
  const oldW = fakeWins[0].bounds.width
  bongo.sync({ bongoEnabled: true, bongoScale: 120, bongoAccessory: 'cat-headphones', bongoMirrored: true, top: true })
  assert.ok(fakeWins[0].bounds.width > oldW)
  assert.equal(fakeWins[0].sent.at(-1)[1].scale, 120)
  assert.equal(fakeWins[0].sent.at(-1)[1].mirrored, true)

  // Drag moves window and persists position on end
  const startBounds = { ...bongo.bounds }
  bongo.gesture('start', { x: startBounds.x + 50, y: startBounds.y + 50 })
  bongo.gesture('move', { x: startBounds.x + 150, y: startBounds.y + 90 })
  assert.equal(bongo.bounds.x, startBounds.x + 100)
  assert.equal(bongo.bounds.y, startBounds.y + 40)
  bongo.gesture('end', { x: startBounds.x + 150, y: startBounds.y + 90 })
  assert.deepEqual(savedPos, { x: startBounds.x + 100, y: startBounds.y + 40 })

  // Disabled -> destroys window and stops sensor completely
  bongo.sync({ bongoEnabled: false, bongoScale: 120, bongoAccessory: 'cat-headphones', top: true })
  assert.equal(bongo.active, false)
  assert.equal(sensor.running, false)
  assert.equal(fakeWins[0].destroyed, true)
})

test('preferences validate Bongo fields and remain backward-compatible with legacy backups', () => {
  assert.ok(switches.includes('bongoEnabled'))
  assert.ok(switches.includes('bongoMirrored'))
  assert.ok(switches.includes('bongoStats'))
  assert.ok(switches.includes('bongoBusyFx'))
  assert.ok(switches.includes('bongoClickFade'))
  assert.ok(switches.includes('bongoTranslucent'))
  assert.equal(allowed('bongoMood', 'auto'), true)
  assert.equal(allowed('bongoMood', 'calm'), true)
  assert.equal(allowed('bongoMood', 'cool'), true)
  assert.equal(allowed('bongoMood', 'happy'), true)
  assert.equal(allowed('bongoMood', 'sleep'), true)
  assert.equal(allowed('bongoMood', 'chaotic'), false)
  assert.equal(allowed('bongoFreq', 'rare'), true)
  assert.equal(allowed('bongoFreq', 'gentle'), true)
  assert.equal(allowed('bongoFreq', 'normal'), true)
  assert.equal(allowed('bongoFreq', 'lively'), true)
  assert.equal(allowed('bongoFreq', 'hyper'), false)

  // Verify frequency thresholds monotonically relax from rare -> lively
  assert.ok(BONGO_FREQ_PRESETS.rare.busyL1Rate > BONGO_FREQ_PRESETS.gentle.busyL1Rate)
  assert.ok(BONGO_FREQ_PRESETS.gentle.busyL1Rate > BONGO_FREQ_PRESETS.normal.busyL1Rate)
  assert.ok(BONGO_FREQ_PRESETS.normal.busyL1Rate > BONGO_FREQ_PRESETS.lively.busyL1Rate)
  assert.ok(BONGO_FREQ_PRESETS.rare.busyCooldownMs > BONGO_FREQ_PRESETS.gentle.busyCooldownMs)

  // Verify calm mood and busyFx=false disable busy/idle transitions
  const calm = bongoTuningFor({ freq: 'lively', mood: 'calm', busyFx: true, sleepEnabled: true })
  assert.equal(calm.busyFx, false)
  assert.equal(calm.idleEvents, false)
  assert.equal(calm.sleepEnabled, false)
  const noBusy = bongoTuningFor({ freq: 'normal', mood: 'auto', busyFx: false, sleepEnabled: true })
  assert.equal(noBusy.busyFx, false)
  assert.equal(noBusy.idleEvents, true)
  assert.equal(allowed('bongoScale', 55), true)
  assert.equal(allowed('bongoScale', 85), true)
  assert.equal(allowed('bongoScale', 140), true)
  assert.equal(allowed('bongoScale', 54), false)
  assert.equal(allowed('bongoScale', 141), false)
  assert.equal(allowed('bongoScale', 85.5), false)
  assert.ok(Object.keys(BONGO_ACCESSORIES).length >= 25)
  for (const id of Object.keys(BONGO_ACCESSORIES)) {
    assert.equal(allowed('bongoAccessory', id), true, 'expected valid accessory: ' + id)
  }
  assert.equal(allowed('bongoAccessory', 'alien'), false)
  assert.ok(Object.keys(BONGO_EYEWEAR).length >= 9)
  for (const id of Object.keys(BONGO_EYEWEAR)) {
    assert.equal(allowed('bongoEyewear', id), true, 'expected valid eyewear: ' + id)
  }
  assert.equal(allowed('bongoEyewear', 'laser-beam'), false)

  // Simulate legacy v2.0.0 backup without bongo* fields
  const c = new Company(catalog, {}, () => ({ x: 0, y: 0, width: 1920, height: 1040 }), Date.now())
  const snap = c.snapshot()
  delete snap.bongoEnabled
  delete snap.bongoScale
  delete snap.bongoAccessory
  delete snap.bongoMirrored
  delete snap.bongoStats
  delete snap.bongoPosition
  const restored = readBackup(JSON.stringify({ format: 'komorebi-clawd-v1', home: snap }), catalog)
  assert.ok(restored)
})
