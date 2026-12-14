import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Company } from '../src/company.mjs'
import { PetWindows } from '../src/pet-windows.mjs'
import { GifLibrary, scanPartnerPacks } from '../src/gif-library.mjs'
import { allowed } from '../src/preferences.mjs'
import {
  careLibrary,
  resolveTheme,
  detectRitual,
  isFridayAfternoon,
  CareEngine,
  LlmConfigStore,
} from '../src/care.mjs'
import { buildTrayMenu } from '../src/tray-menu.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const area = { id: 'main', x: 0, y: 0, width: 1440, height: 900 }
const baseTime = new Date(2026, 5, 10, 14, 0, 0).getTime()

test('warm night theme resolution, contact shadow states, and care bubble flags propagate cleanly', () => {
  const noon = new Date(2026, 5, 10, 14, 0, 0).getTime()
  const night = new Date(2026, 5, 10, 22, 30, 0).getTime()
  assert.equal(resolveTheme('auto', noon, false), 'light')
  assert.equal(resolveTheme('auto', night, false), 'dark')
  assert.equal(resolveTheme('system', noon, true), 'dark')
  assert.equal(resolveTheme('light', night, true), 'light')
  assert.equal(resolveTheme('dark', noon, false), 'dark')
  assert.equal(allowed('theme', 'auto'), true)
  assert.equal(allowed('careMode', 'warm'), true)
  assert.equal(allowed('theme', 'neon'), false)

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

  a.life.showCare('code_coffee', '记得喝口热咖啡哦！', baseTime + 100, '早间第一杯热饮')
  c.tick(baseTime + 150)
  pw.render(a, c.prefs, true, false, false, true)
  assert.equal(sent.at(-1).shadow, 'ground')
  assert.equal(sent.at(-1).prefs.night, true)
  assert.equal(sent.at(-1).view.care, true)
  assert.equal(sent.at(-1).view.careTag, '早间第一杯热饮')

  // Airborne when dragged shrinks the contact shadow.
  a.drag = { grip: { x: 0.5, y: 0.5 }, trail: [] }
  pw.render(a, c.prefs, true, false, false, false)
  assert.equal(sent.at(-1).shadow, 'air')
  assert.equal(sent.at(-1).prefs.night, false)

  // Peeking over a ledge hides the ground shadow completely.
  a.drag = null
  a.view = { ...a.view, peek: true }
  pw.render(a, c.prefs, true, false, false, false)
  assert.equal(sent.at(-1).shadow, 'none')
})

test('all built-in care actions exist in catalog, rituals trigger once per day, and Friday afternoon is detected', async () => {
  const ids = new Set(catalog.map((i) => i.id))
  for (const [scene, roles] of Object.entries(careLibrary)) {
    for (const [role, list] of Object.entries(roles)) {
      assert.ok(list.length >= 6, scene + '.' + role + ' should have at least 6 warm lines')
      for (const [actionId, text] of list) {
        assert.ok(ids.has(actionId), 'Unknown action ID in careLibrary: ' + actionId)
        assert.ok(text.trim().length > 4)
      }
    }
  }

  const morning = new Date(2026, 5, 10, 8, 30, 0).getTime()
  const lunch = new Date(2026, 5, 10, 12, 15, 0).getTime()
  const fridayPm = new Date(2026, 5, 12, 15, 30, 0).getTime() // 2026-06-12 is Friday
  const lateNight = new Date(2026, 5, 10, 23, 15, 0).getTime()

  assert.equal(detectRitual(morning), 'morning')
  assert.equal(detectRitual(lunch), 'lunch')
  assert.equal(detectRitual(fridayPm), 'friday')
  assert.equal(isFridayAfternoon(fridayPm), true)
  assert.equal(isFridayAfternoon(morning), false)
  assert.equal(detectRitual(lateNight), 'night')

  const engine = new CareEngine(null, null, morning - 120 * 1000)
  const prefs = { careMode: 'gentle', quiet: false, focusEnd: 0, mode: 'auto' }
  const firstDue = engine.due(morning, prefs, false)
  assert.deepEqual(firstDue, { scene: 'morning', ritual: true })

  // Quiet or focus suppresses proactive care.
  assert.equal(engine.due(morning, { ...prefs, quiet: true }, false), null)
  assert.equal(engine.due(morning, { ...prefs, focusEnd: morning + 60000 }, false), null)

  const entry = await engine.generate({ scene: 'morning', ritual: true, persona: 'sneki', name: 'Sneki', owner: '主人', now: morning })
  assert.equal(entry.source, 'builtin')
  assert.equal(entry.persona, 'sneki')

  // Morning ritual will not fire a second time on the same day.
  engine.scheduleNext(morning, 'gentle')
  assert.equal(engine.due(morning + 60 * 1000, prefs, false), null)
})

test('custom LLM config encrypts API key in isolated llm.json and degrades cleanly to built-in care on failure', async (t) => {
  const dir = fs.mkdtempSync(fileURLToPath(new URL('./tmp-care-', import.meta.url)))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const llmFile = path.join(dir, 'llm.json')

  const fakeCrypto = {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from('ENC:' + s, 'utf8'),
    decryptString: (buf) => buf.toString('utf8').replace(/^ENC:/, ''),
  }

  const store = new LlmConfigStore(llmFile, fakeCrypto)
  const pub = store.save({
    enabled: true,
    baseUrl: 'https://example.local/v1',
    model: 'demo-mini',
    apiKey: 'sk-secret-token-123',
    personaHint: '多提醒喝水',
  })
  assert.equal(pub.hasKey, true)
  assert.equal(pub.encrypted, true)
  assert.equal('apiKey' in pub, false)

  // Raw file on disk must not store plaintext API key.
  const diskText = fs.readFileSync(llmFile, 'utf8')
  assert.equal(diskText.includes('sk-secret-token-123'), false)

  // Reloading decrypts properly.
  const reloaded = new LlmConfigStore(llmFile, fakeCrypto)
  assert.equal(reloaded.config.apiKey, 'sk-secret-token-123')

  // Mock successful OpenAI-compatible response.
  const okFetch = async (url, init) => {
    assert.equal(url, 'https://example.local/v1/chat/completions')
    assert.equal(init.headers.Authorization, 'Bearer sk-secret-token-123')
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: '「记得喝口温水，休息眼睛哦！」' } }] }),
    }
  }
  const okEngine = new CareEngine(reloaded, okFetch, 0)
  const aiEntry = await okEngine.generate({ scene: 'work', persona: 'clawd', name: 'Clawd', owner: '你', now: baseTime })
  assert.equal(aiEntry.source, 'llm')
  assert.equal(aiEntry.text, '记得喝口温水，休息眼睛哦！')

  // Mock failing API falls back seamlessly to built-in care without throwing.
  const failEngine = new CareEngine(reloaded, async () => ({ ok: false, status: 503 }), 0)
  const fallbackEntry = await failEngine.generate({ scene: 'lunch', persona: 'sneki', name: 'Sneki', owner: '你', now: baseTime })
  assert.equal(fallbackEntry.source, 'builtin')
  assert.ok(fallbackEntry.text.length > 4)
})

test('partner pack preserves declared trait (Sneki imp) and tray menu builder includes care shortcut', async (t) => {
  const dir = fs.mkdtempSync(fileURLToPath(new URL('./tmp-pack-trait-', import.meta.url)))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const packDir = path.join(dir, 'packs', 'sneki-snek')
  fs.mkdirSync(packDir, { recursive: true })
  const sampleGif = fileURLToPath(new URL('../' + catalog[0].file, import.meta.url))
  fs.copyFileSync(sampleGif, path.join(packDir, 'idle.gif'))
  fs.writeFileSync(
    path.join(packDir, 'manifest.json'),
    JSON.stringify({ id: 'sneki-snek', name: 'Sneki', persona: 'sneki', trait: 'imp', gait: 'slither', slots: { idle: ['idle.gif'] } }),
    'utf8',
  )

  const scanned = scanPartnerPacks(path.join(dir, 'packs'))
  assert.equal(scanned[0].trait, 'imp')
  const lib = new GifLibrary(path.join(dir, 'user-gifs'))
  const loaded = await lib.importPack(scanned[0])
  assert.equal(loaded.trait, 'imp')

  // Tray menu factory creates the warm care shortcut cleanly.
  const c = new Company(catalog, { count: 1, mode: 'free', autoSleep: false }, () => area, baseTime)
  let captured
  buildTrayMenu({
    Menu: { buildFromTemplate: (tpl) => (captured = tpl) },
    company: c,
    active: () => c.actors[0],
    pets: { hidden: false },
    counts: [1, 2, 3, 4, 5],
    action: () => {},
    openPanel: () => {},
    visible: () => {},
    quit: () => {},
  })
  assert.ok(captured.some((item) => item.label && item.label.includes('暖心话')))
})
