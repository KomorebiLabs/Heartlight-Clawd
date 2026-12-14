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
  careEchoes,
  careAckReplies,
  resolveTheme,
  detectRitual,
  isFridayAfternoon,
  validReminders,
  pickCareEcho,
  CareEngine,
} from '../src/care.mjs'
import { LlmConfigStore } from '../src/llm-store.mjs'
import { buildTrayMenu } from '../src/tray-menu.mjs'
import { renderBayScene, pickBayActivity } from '../src/bay-scene.mjs'
import { DecorWindows } from '../src/decor-windows.mjs'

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

test('all built-in care actions exist in catalog, stay crisp for bubbles, rituals trigger once per day, and Friday/weekend are detected', async () => {
  const ids = new Set(catalog.map((i) => i.id))
  for (const [scene, roles] of Object.entries(careLibrary)) {
    for (const [role, list] of Object.entries(roles)) {
      assert.ok(list.length >= 6, scene + '.' + role + ' should have at least 6 warm lines')
      for (const [actionId, text] of list) {
        assert.ok(ids.has(actionId), 'Unknown action ID in careLibrary: ' + actionId)
        const rendered = text.replaceAll('{owner}', '你')
        assert.ok(rendered.length > 4 && rendered.length <= 30, 'Bubble line length out of range: ' + rendered)
      }
    }
  }
  for (const role of ['clawd', 'sneki']) {
    for (const [actionId] of Object.values(careEchoes[role])) assert.ok(ids.has(actionId))
    for (const [actionId] of careAckReplies[role]) assert.ok(ids.has(actionId))
  }

  const morning = new Date(2026, 5, 10, 8, 30, 0).getTime()
  const lunch = new Date(2026, 5, 10, 12, 15, 0).getTime()
  const fridayPm = new Date(2026, 5, 12, 15, 30, 0).getTime() // 2026-06-12 is Friday
  const saturday = new Date(2026, 5, 13, 11, 0, 0).getTime() // 2026-06-13 is Saturday
  const sunset = new Date(2026, 5, 10, 18, 20, 0).getTime()
  const lateNight = new Date(2026, 5, 10, 23, 15, 0).getTime()

  assert.equal(detectRitual(morning), 'morning')
  assert.equal(detectRitual(lunch), 'lunch')
  assert.equal(detectRitual(fridayPm), 'friday')
  assert.equal(detectRitual(saturday), 'weekend')
  assert.equal(detectRitual(sunset), 'sunset')
  assert.equal(isFridayAfternoon(fridayPm), true)
  assert.equal(isFridayAfternoon(morning), false)
  assert.equal(detectRitual(lateNight), 'night')

  const engine = new CareEngine(null, null, morning - 120 * 1000)
  const prefs = { careMode: 'gentle', quiet: false, focusEnd: 0, mode: 'auto', careReminders: [] }
  const firstDue = engine.due(morning, prefs, false)
  assert.deepEqual(firstDue, { scene: 'morning', ritual: true })

  // Quiet or focus suppresses proactive care.
  assert.equal(engine.due(morning, { ...prefs, quiet: true }, false), null)
  assert.equal(engine.due(morning, { ...prefs, focusEnd: morning + 60000 }, false), null)

  const entry = await engine.generate({ scene: 'morning', ritual: true, persona: 'sneki', name: 'Sneki', owner: '主人', now: morning })
  assert.equal(entry.source, 'builtin')
  assert.equal(entry.persona, 'sneki')

  // Partner echo and acknowledgement update the latest card cleanly.
  const echo = pickCareEcho('morning', 'clawd')
  engine.attachEcho(entry.id, 'Clawd', 'clawd', echo.text)
  assert.equal(engine.latest.echo.name, 'Clawd')
  const ack = engine.acknowledge(entry.id)
  assert.ok(ack && ack.entry.acked === true)
  assert.equal(engine.acknowledge(entry.id), null)

  // Morning ritual will not fire a second time on the same day.
  engine.scheduleNext(morning, 'gentle')
  assert.equal(engine.due(morning + 60 * 1000, prefs, false), null)
})

test('tapping a pet during care acknowledges warmly, custom daily reminders fire once, and repeated Claude errors queue debug care', () => {
  const c = new Company(catalog, { count: 1, mode: 'free', autoSleep: false }, () => area, baseTime)
  const a = c.actors[0]
  a.life.showCare('tea_sip', '喝两口温水吧～', baseTime + 100, '喝水护眼时刻')
  const res = c.interact(a, 'tap', 'head', baseTime + 500)
  assert.equal(res?.ackedCare, true)
  assert.equal(a.life.reaction.hearts, true)

  // Custom daily reminder validation and one-shot per day firing.
  const reminders = [{ time: '15:30', text: '起来喝水拉伸一下！' }]
  assert.equal(validReminders(reminders), true)
  assert.equal(validReminders([{ time: '25:99', text: 'bad' }]), false)
  const at1530 = new Date(2026, 5, 10, 15, 30, 0).getTime()
  const engine = new CareEngine(null, null, at1530 - 1000)
  const hit = engine.due(at1530, { careMode: 'off', quiet: false, focusEnd: 0, careReminders: reminders }, false)
  assert.equal(hit?.scene, 'custom')
  assert.equal(hit?.customText, '起来喝水拉伸一下！')
  // Second check in the same minute does not fire again.
  assert.equal(engine.due(at1530 + 10000, { careMode: 'off', quiet: false, focusEnd: 0, careReminders: reminders }, false), null)

  // Two consecutive Claude errors within 10 minutes trigger gentle debug care once.
  c.signal('s1', 'error', baseTime + 1000)
  assert.ok(!c.pendingDebugCare)
  c.signal('s1', 'error', baseTime + 5000)
  assert.equal(c.pendingDebugCare, baseTime + 5000)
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

test('bay scene renders Sneki pixel sprites across all 4 activities plus coding, warm-night and weekend layers', () => {
  assert.equal(pickBayActivity({ period: 'morning', seed: 1, hour: 9, coding: true }), 'laptop')
  assert.equal(
    pickBayActivity({ period: 'morning', seed: 1, hour: 9, coding: true, manualActivity: 'garden' }),
    'garden',
  )

  const plain = renderBayScene({ width: 132, period: 'noon', activity: 'fishing', hasSneki: false })
  assert.equal(plain.includes('data-bay-sneki'), false)
  assert.equal(plain.includes('weekend-tent'), false)
  assert.equal(plain.includes('night-warmth'), false)
  assert.ok(plain.endsWith('</g></svg>'))

  const expectedModes = { fishing: 'shades', laptop: 'coding', garden: 'garden', sleep: 'sleep' }
  for (const [act, mode] of Object.entries(expectedModes)) {
    const svg = renderBayScene({
      width: 132,
      period: act === 'sleep' ? 'night' : 'noon',
      activity: act,
      hasSneki: true,
      coding: act === 'laptop',
      nightGlow: act === 'sleep',
      weekend: act === 'fishing',
    })
    assert.ok(svg.includes('data-bay-sneki="' + mode + '"'), 'Missing Sneki sprite for ' + act)
    assert.ok(svg.endsWith('</g></svg>'))
    if (act === 'laptop') assert.ok(svg.includes('VIBE LIVE'))
    if (act === 'fishing') assert.ok(svg.includes('weekend-tent'))
    if (act === 'sleep') assert.ok(svg.includes('night-warmth'))
  }
})

test('decor layer raises pets back above furniture on Windows Z-order after ready-to-show and top changes', () => {
  const events = []
  let readyCb
  const fakeDecorWin = () => ({
    setIgnoreMouseEvents() {},
    once(ev, cb) {
      if (ev === 'ready-to-show') readyCb = cb
    },
    showInactive() {
      events.push('decor:show')
    },
    setBounds() {},
    setAlwaysOnTop(on) {
      events.push('decor:top:' + on)
    },
    isDestroyed: () => false,
    destroy() {},
    loadFile: () => Promise.resolve(),
    webContents: { send() {} },
  })
  const fakePetWin = () => ({
    setAlwaysOnTop(on) {
      events.push('pet:top:' + on)
    },
    moveTop() {
      events.push('pet:moveTop')
    },
    once() {},
    showInactive() {},
    hide() {},
    setBounds() {},
    setIgnoreMouseEvents() {},
    setShape() {},
    isDestroyed: () => false,
    destroy() {},
    loadFile: () => Promise.resolve(),
    webContents: { setWindowOpenHandler() {}, once() {}, on() {}, send() {} },
  })

  const c = new Company(catalog, { count: 1, mode: 'free', autoSleep: false }, () => area, baseTime)
  const pw = new PetWindows(fakePetWin, 'pet.html')
  pw.shared = false
  pw.reconcile(c.actors, c.prefs)
  for (const e of pw.entries.values()) e.ready = true

  const decor = new DecorWindows(fakeDecorWin, 'decor.html', () => pw.raise(true))
  const rooms = { main: [{ kind: 'sofa', x: 0.5, y: 0.8, w: 0.1, h: 0.1 }] }
  events.length = 0
  decor.render([area], { rooms, decor: true, top: true }, false, c.actors)
  assert.deepEqual(events, ['decor:top:true', 'pet:top:true'])

  // When decor finishes loading and calls showInactive, pets must be raised again above it.
  events.length = 0
  readyCb()
  assert.deepEqual(events, ['decor:show', 'pet:top:true'])
})
