import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { CLAWD_EMOTES, SNEKI_FILE_TITLES } from '../src/emotes.mjs'
import { Company } from '../src/company.mjs'
import { screenClimb, transit } from '../src/explore.mjs'
import { windowPose } from '../src/window-motion.mjs'
import { describe } from '../src/pet-windows.mjs'
import { landingLine, personaFeed } from '../src/persona.mjs'
import { createSnakeState, stepSnake } from '../src/arcade.mjs'
import { expression, gifSlots } from '../src/gif-slots.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'assets/catalog.json'), 'utf8'))
const area = () => ({ id: 'm1', x: 0, y: 0, width: 1280, height: 760 })

test('24 extra Clawd emotes exist as valid GIFs and catalog stays at 440', () => {
  assert.equal(catalog.length, 440)
  assert.equal(CLAWD_EMOTES.length, 24)
  for (const e of CLAWD_EMOTES) {
    const full = path.join(root, e.file)
    assert.ok(fs.existsSync(full), 'missing emote ' + e.file)
    const head = fs.readFileSync(full).subarray(0, 6).toString('ascii')
    assert.match(head, /^GIF8[79]a$/, 'invalid GIF header for ' + e.file)
  }
})

test('Sneki pack has 25 slots, <= 5 files per slot, >= 42 unique GIFs and friendly titles', () => {
  const dir = path.join(root, 'partners/sneki-snek')
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))
  assert.equal(Object.keys(manifest.slots).length, Object.keys(gifSlots).length)
  const hashes = new Set()
  for (const [slot, files] of Object.entries(manifest.slots)) {
    assert.ok(Object.hasOwn(gifSlots, slot))
    assert.ok(Array.isArray(files) && files.length >= 1 && files.length <= 5, 'slot limit ' + slot)
    for (const f of files) {
      const full = path.join(dir, f)
      assert.ok(fs.existsSync(full), 'missing sneki file ' + f)
      assert.ok(SNEKI_FILE_TITLES[f], 'missing Chinese title for ' + f)
      hashes.add(createHash('sha256').update(fs.readFileSync(full)).digest('hex'))
    }
  }
  assert.ok(hashes.size >= 42, 'expected >= 42 unique Sneki GIFs, got ' + hashes.size)
})

test('real icon assets exist and gallery switcher uses images instead of emojis', () => {
  assert.ok(fs.existsSync(path.join(root, 'assets/32x32.png')))
  assert.ok(fs.existsSync(path.join(root, 'assets/sneki-32.svg')))
  const html = fs.readFileSync(path.join(root, 'src/home.html'), 'utf8')
  const switcher = html.slice(html.indexOf('id="gallerySwitch"'), html.indexOf('id="gallerySwitch"') + 420)
  assert.ok(switcher.includes('../assets/32x32.png'))
  assert.ok(switcher.includes('../assets/sneki-32.svg'))
  assert.ok(!switcher.includes('🦀'))
  assert.ok(!switcher.includes('🐍'))
})

test('describe() honors directAsset and directTitle for Clawd emote and Sneki GIF playback', () => {
  const t = Date.UTC(2026, 4, 1, 10, 0)
  const c = new Company(catalog, { count: 1 }, area, t)
  const a = c.actors[0]
  a.view = { id: 'emo_nihao', text: '吉他弹唱', directAsset: 'assets/emotes/clawd-guitar.gif', directTitle: '吉他弹唱' }
  const d = describe(a)
  assert.equal(d.asset, 'assets/emotes/clawd-guitar.gif')
  assert.equal(d.label, '吉他弹唱')

  a.view = { id: 'emo_nihao', text: 'Debug 小黄鸭', directGif: 'abc', directTitle: 'Debug 小黄鸭' }
  const d2 = describe(a)
  assert.equal(d2.label, 'Debug 小黄鸭')
})

test('screenClimb supports probabilistic slip (gravity fall) and safe descent', () => {
  const t = Date.UTC(2026, 4, 1, 14, 0)

  // Branch 1: slip === true (random returns 0.1 < 0.45)
  const cSlip = new Company(catalog, { count: 1, mode: 'free', gravity: true, roam: true }, area, t, () => 0.1)
  const a1 = cSlip.actors[0]
  a1.life.reaction = null
  assert.equal(screenClimb(cSlip, t + 1000, { force: true, actor: a1 }), true)
  assert.equal(a1.body.motion.type, 'climb')
  assert.equal(a1.body.motion.kind, 'screen-wall')
  assert.equal(a1.body.motion.slip, true)
  // Mid-climb pose
  transit(a1.body, t + 4000, null)
  assert.equal(windowPose(a1, t + 4000).edgeAction, 'climb')
  assert.ok(a1.body.b.y < a1.body.floor - 30)
  // Hang & peek pose
  transit(a1.body, t + 7000, null)
  const hangPose = windowPose(a1, t + 7000)
  assert.equal(hangPose.edgeAction, 'hang')
  assert.ok(hangPose.sidePeek === 1 || hangPose.sidePeek === -1)
  // Slip triggers gravity fall
  const ev1 = transit(a1.body, t + 9200, null)
  assert.equal(ev1, 'slip')
  assert.equal(a1.body.motion.type, 'air')

  // Branch 2: slip === false (random returns 0.9 >= 0.45)
  const cSafe = new Company(catalog, { count: 1, mode: 'free', gravity: true, roam: true }, area, t, () => 0.9)
  const a2 = cSafe.actors[0]
  a2.life.reaction = null
  assert.equal(screenClimb(cSafe, t + 1000, { force: true, actor: a2 }), true)
  assert.equal(a2.body.motion.slip, false)
  // Descending phase still climbing pose
  transit(a2.body, t + 10000, null)
  assert.equal(windowPose(a2, t + 10000).edgeAction, 'climb')
  // Safely reaches floor
  const ev2 = transit(a2.body, t + 12600, null)
  assert.equal(ev2, 'descend')
  assert.equal(a2.body.motion, null)
  assert.equal(a2.body.b.y, a2.body.floor)
})

test('Sneki Snake game logic handles movement, eating leaf/star, and wall collision', () => {
  const s = createSnakeState()
  s.mode = 'run'
  s.food = { x: 7, y: 6, kind: 'leaf' }
  const r1 = stepSnake(s, () => 0.5)
  assert.equal(r1.event, 'eat')
  assert.equal(s.score, 10)
  assert.equal(s.body.length, 4)

  s.food = { x: 8, y: 6, kind: 'star' }
  const r2 = stepSnake(s, () => 0.5)
  assert.equal(r2.event, 'eat')
  assert.equal(s.score, 40)
  assert.equal(s.body.length, 5)

  // Move right until hitting wall
  s.food = { x: 0, y: 0, kind: 'leaf' }
  let over = false
  for (let i = 0; i < 20; i++) {
    if (stepSnake(s, () => 0.5).event === 'over') {
      over = true
      break
    }
  }
  assert.ok(over)
  assert.equal(s.mode, 'over')
})

test('landingLine provides diverse Clawd & Sneki lines across 5 contexts without immediate repeats', () => {
  for (const prefs of [{}, { persona: 'sneki' }]) {
    for (const kind of ['placed', 'soft', 'dizzy', 'land', 'perch']) {
      const seen = new Set()
      let prev = null
      for (let i = 0; i < 12; i++) {
        const line = landingLine(prefs, kind, () => (i * 0.37) % 1)
        assert.ok(typeof line === 'string' && line.length > 0)
        assert.notEqual(line, prev, 'should not repeat consecutively for ' + kind)
        prev = line
        seen.add(line)
      }
      assert.ok(seen.size >= 4, 'expected diverse landing lines for ' + kind)
    }
  }
})

test('personaFeed gives Sneki rich per-snack lines, diverse slots, favorite hearts and full egg', () => {
  const sneki = { persona: 'sneki' }
  const slots = new Set()
  const lines = new Set()
  for (const snack of [
    'life_toast_pop',
    'life_boba_straw',
    'life_donut_toss',
    'life_cake_strawberry',
    'life_dumpling_steam',
    'life_apple_crunch',
    'cook_pancake',
    'life_sushi_belt',
  ]) {
    const res = personaFeed(sneki, snack, { random: () => 0.3 })
    assert.ok(res.text.length > 0)
    assert.ok(res.slot && Object.hasOwn(gifSlots, res.slot))
    assert.equal(expression({ id: snack, feedSlot: res.slot }), res.slot)
    slots.add(res.slot)
    lines.add(res.text)
  }
  assert.ok(lines.size === 8)
  assert.ok(slots.size >= 2)
  const fav = personaFeed(sneki, 'life_boba_straw', { favorite: true, random: () => 0.2 })
  assert.equal(fav.hearts, true)
  const full = personaFeed(sneki, 'life_boba_straw', { full: true, random: () => 0.2 })
  assert.equal(full.hearts, true)
  assert.ok(full.slot && Object.hasOwn(gifSlots, full.slot))
})

test('home panel enables resizing, minimization and exposes minimize button', () => {
  const html = fs.readFileSync(path.join(root, 'src/home.html'), 'utf8')
  assert.ok(html.includes('id="minimize"'))
  const mainJs = fs.readFileSync(path.join(root, 'src/main.mjs'), 'utf8')
  const openFn = mainJs.slice(mainJs.indexOf('function openPanel()'), mainJs.indexOf('function visible('))
  assert.ok(openFn.includes('resizable: true'))
  assert.ok(openFn.includes('minimizable: true'))
})
