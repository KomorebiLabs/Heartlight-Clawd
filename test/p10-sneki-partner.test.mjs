import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expression, gaits, gifSlots, namedSlotGroups } from '../src/gif-slots.mjs'
import { GifLibrary, scanPartnerPacks } from '../src/gif-library.mjs'
import { Company } from '../src/company.mjs'
import { Life } from '../src/life.mjs'
import { PetWindows } from '../src/pet-windows.mjs'
import { SNEKI_CHAT } from '../src/persona.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const area = { id: 'main', x: 0, y: 0, width: 1440, height: 900 }
const baseTime = new Date(2026, 5, 10, 14, 0, 0).getTime()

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
    assert.equal(sneki.persona, 'sneki')
    assert.equal(sneki.slotCount, Object.keys(gifSlots).length)
    const loaded = await lib.importPack(sneki)
    assert.equal(loaded.slots, 25)
    assert.equal(loaded.gait, 'slither')
    assert.equal(loaded.persona, 'sneki')
    assert.equal(loaded.gifScale, 92)
    assert.equal(loaded.name, 'Sneki')
    assert.ok(loaded.gifFlip.length >= 2)
    assert.ok(lib.resolve(loaded.gifSet, { id: 'dev_sudo' })?.url)
    assert.ok(lib.resolve(loaded.gifSet, { id: 'code_lgtm' })?.url)
    assert.ok(lib.resolve(loaded.gifSet, { id: 'idle' })?.url)
    return
  }

  // Fallback for clean source archives that exclude local partners/.
  const sampleGif = fs.readFileSync(path.join(root, catalog[0].file))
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

test('Sneki persona delivers snake-specific voice for touches, chat, Claude Code and Clawd-Sneki ambient reactions', () => {
  const sneki = new Life(catalog, { name: 'Sneki', persona: 'sneki' }, () => 0.1, baseTime)
  sneki.interact('tap', 'hand', baseTime + 100)
  assert.match(sneki.reaction.text, /尾巴/)
  assert.doesNotMatch(sneki.reaction.text, /钳子/)

  assert.match(sneki.interact('chat', '雷蛇 RGB 灯效', baseTime + 500), /雷蛇|RGB|嘶/)
  sneki.event('s1', 'done', baseTime + 800)
  assert.match(sneki.sessions.get('s1').text, /雷蛇绿/)
  sneki.event('s1', 'write', baseTime + 900)
  assert.match(sneki.sessions.get('s1').text, /雷蛇键盘/)

  // Dual-lead ambient interaction between Clawd and Sneki
  const c = new Company(
    catalog,
    {
      count: 2,
      mode: 'free',
      roam: false,
      autoSleep: false,
      fullQuiet: false,
      companions: [{ name: 'Sneki', persona: 'sneki', trait: 'clingy' }],
    },
    () => area,
    baseTime,
  )
  for (const m of c.actors) {
    m.life.reaction = null
    m.life.routine = null
    m.life.next = baseTime + 600000
  }
  c.social.next = baseTime + 600000
  c.ambient.nextAt = baseTime
  const [clawd, partner] = c.actors
  partner.body.b.x = clawd.body.b.x + 160
  c.tick(baseTime + 16)
  clawd.body.b.y = clawd.body.floor - 12
  clawd.body.fall(0, 720)
  clawd.body.motion.panic = true
  c.tick(baseTime + 50)
  assert.match(partner.view.text, /尾巴接住/)

  // Snapshot preserves persona and gifFlip across restarts
  partner.life.prefs.gifFlip = ['a'.repeat(64)]
  const snap = c.snapshot()
  assert.equal(snap.companions[0].persona, 'sneki')
  assert.deepEqual(snap.companions[0].gifFlip, ['a'.repeat(64)])
})

test('PetWindows mirrors only text-free custom roam art marked in gifFlip', async (t) => {
  const tempData = fs.mkdtempSync(fileURLToPath(new URL('./tmp-flip-', import.meta.url)))
  t.after(() => fs.rmSync(tempData, { recursive: true, force: true }))
  const lib = new GifLibrary(tempData)
  const sampleA = fs.readFileSync(path.join(root, catalog[0].file))
  const sampleB = fs.readFileSync(path.join(root, catalog[1].file))
  const keyA = await lib.store('roam', sampleA)
  const keyB = await lib.store('roam', sampleB)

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
      send: (ch, payload) => sent.push(payload),
    },
  })
  const c = new Company(
    catalog,
    { count: 1, mode: 'free', autoSleep: false, gifSet: { idle: keyA, roam: keyA }, gifFlip: [keyA], persona: 'sneki' },
    () => area,
    baseTime,
  )
  const a = c.actors[0]
  const pw = new PetWindows(fakeWin, 'pet.html')
  pw.shared = false
  pw.gifs = lib
  pw.reconcile(c.actors, c.prefs)
  a.body.walk(a.body.b.x - 100, 80)
  a.view = { id: 'roam', text: '' }
  pw.render(a, c.prefs, true, false, false)
  assert.equal(sent.at(-1).facing, -1)
  assert.equal(sent.at(-1).view.canFlip, true)
  assert.equal(sent.at(-1).prefs.persona, 'sneki')

  // Switching to art not in gifFlip disables mirroring so text never reverses.
  a.life.prefs.gifSet = { idle: keyB, roam: keyB }
  pw.render(a, c.prefs, true, false, false)
  assert.equal(sent.at(-1).view.canFlip, undefined)

  // Direct GIF playback from Sneki gallery renders the exact requested GIF key.
  a.view = { id: 'emo_nihao', text: '表演！', directGif: keyA, directSlot: 'celebrate' }
  pw.render(a, c.prefs, true, false, false)
  assert.equal(sent.at(-1).view.asset, lib.info(keyA).url)
})

test('Sneki expanded chat, multi-tap lines, GIF slot precision and subtle Chroma aura work cleanly', () => {
  const ids = new Set(catalog.map((i) => i.id))
  assert.ok(SNEKI_CHAT.length >= 14)
  for (const [, actionId, text] of SNEKI_CHAT) {
    assert.ok(ids.has(actionId), 'Unknown Sneki chat action ID: ' + actionId)
    assert.ok(text.trim().length > 4)
  }

  // Verify newly added precision GIF slot mappings for Sneki stickers
  assert.equal(expression({ id: 'emo_smug_shades' }), 'celebrate')
  assert.equal(expression({ id: 'life_water_plant' }), 'play')
  assert.equal(expression({ id: 'dev_bug_squash' }), 'work')
  assert.equal(expression({ id: 'stretch_tall' }), 'tired')
  assert.equal(expression({ id: 'life_noodle_slurp' }), 'snack')

  // Multi-tap and focus lines stay in Sneki's voice
  const sneki = new Life(catalog, { persona: 'sneki', name: 'Sneki', autoSleep: false }, () => 0.1, baseTime)
  sneki.interact('tap', 'head', baseTime + 100)
  sneki.interact('tap', 'head', baseTime + 300)
  assert.match(sneki.reaction.text, /七寸/)
  sneki.interact('tap', 'head', baseTime + 500)
  assert.match(sneki.reaction.text, /尾巴/)
  sneki.interact('tap', 'head', baseTime + 700)
  assert.match(sneki.reaction.text, /蚊香圈/)
  sneki.interact('focus', 25, baseTime + 1000)
  assert.match(sneki.reaction.text, /全绿/)

  // Chroma aura activates only for Sneki celebratory/music poses when not quiet or eco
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
  const c = new Company(
    catalog,
    { count: 1, mode: 'free', autoSleep: false, persona: 'sneki', name: 'Sneki' },
    () => area,
    baseTime,
  )
  const a = c.actors[0]
  const pw = new PetWindows(fakeWin, 'pet.html')
  pw.shared = false
  pw.reconcile(c.actors, c.prefs)
  a.view = { id: 'emo_smug_shades', text: '酷！' }
  pw.render(a, c.prefs, true, false, false)
  assert.equal(sent.at(-1).signalTone, 'chroma')
  pw.render(a, { ...c.prefs, eco: true }, true, false, false)
  assert.equal(sent.at(-1).signalTone, '')
})
