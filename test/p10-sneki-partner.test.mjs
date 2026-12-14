import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expression, gaits, gifSlots, namedSlotGroups } from '../src/gif-slots.mjs'
import { GifLibrary, scanPartnerPacks } from '../src/gif-library.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))

test('GIF expressions cover Claude Code lifecycle states and slither gait is registered', () => {
  assert.equal(gaits.slither, '蜿蜒')
  assert.equal(expression({ id: 'code_hello' }), 'greet')
  assert.equal(expression({ id: 'code_bye' }), 'greet')
  assert.equal(expression({ id: 'code_lgtm' }), 'celebrate')
  assert.equal(expression({ id: 'dev_test_suite' }), 'celebrate')
  assert.equal(expression({ id: 'code_plan' }), 'confused')
  assert.equal(expression({ id: 'code_compact' }), 'confused')
  assert.equal(expression({ id: 'dev_sudo' }), 'startled')
  assert.equal(expression({ id: 'code_limit' }), 'sad')
  assert.equal(expression({ id: 'code_subagents' }), 'work')
  assert.equal(expression({ id: 'emo_pretty_please' }), 'pat')
})

test('namedSlotGroups collects numbered multi-variant GIF files up to 5 per slot', () => {
  const files = [
    '01-angry.gif',
    '02-angry.gif',
    'beast-3.gif',
    'kraken.gif',
    'omw.gif',
    'sneki.gif',
  ].map((name) => ({ name }))
  const grouped = Object.fromEntries(namedSlotGroups(files))
  assert.equal(grouped.angry.length, 3)
  assert.equal(grouped.music.length, 1)
  assert.equal(grouped.roam.length, 1)
  assert.equal(grouped.idle.length, 1)
})

test('local partner pack scanner and importer load Sneki Snek (or synthetic pack) cleanly', async (t) => {
  const tempData = fs.mkdtempSync(fileURLToPath(new URL('./tmp-pack-', import.meta.url)))
  t.after(() => fs.rmSync(tempData, { recursive: true, force: true }))
  const packsDir = path.join(root, 'partners')
  const packs = scanPartnerPacks(packsDir)
  const sneki = packs.find((p) => p.id === 'sneki-snek')
  const lib = new GifLibrary(tempData)

  if (sneki) {
    assert.equal(sneki.gait, 'slither')
    assert.equal(sneki.slotCount, Object.keys(gifSlots).length)
    const loaded = await lib.importPack(sneki)
    assert.equal(loaded.slots, 25)
    assert.equal(loaded.gait, 'slither')
    assert.equal(loaded.gifScale, 92)
    assert.equal(loaded.name, 'Sneki')
    assert.ok(lib.resolve(loaded.gifSet, { id: 'dev_sudo' })?.url)
    assert.ok(lib.resolve(loaded.gifSet, { id: 'code_lgtm' })?.url)
    assert.ok(lib.resolve(loaded.gifSet, { id: 'idle' })?.url)
    return
  }

  // Fallback for clean source archives that exclude local partners/.
  const sampleGif = fs.readFileSync(path.join(root, 'assets/400/read_glasses.gif'))
  const synthDir = path.join(tempData, 'packs', 'demo')
  fs.mkdirSync(synthDir, { recursive: true })
  fs.writeFileSync(path.join(synthDir, 'idle.gif'), sampleGif)
  fs.writeFileSync(
    path.join(synthDir, 'manifest.json'),
    JSON.stringify({ id: 'demo', name: 'Demo', gait: 'slither', gifScale: 90, slots: { idle: ['idle.gif'] } }),
  )
  const found = scanPartnerPacks(path.join(tempData, 'packs'))
  assert.equal(found.length, 1)
  const loaded = await lib.importPack(found[0])
  assert.equal(loaded.slots, 1)
  assert.equal(loaded.gait, 'slither')
})
