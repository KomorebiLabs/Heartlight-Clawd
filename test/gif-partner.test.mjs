import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { GifLibrary } from '../src/gif-library.mjs'
import { expression, gifSlot, namedSlots } from '../src/gif-slots.mjs'
import { gifBox, PetWindows } from '../src/pet-windows.mjs'
import path from 'node:path'
import { Company } from '../src/company.mjs'
import { readBackup } from '../src/preferences.mjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const home = (saved) =>
  new Company(catalog, saved, () => ({ id: 'main', x: 0, y: 0, width: 1440, height: 900 }), Date.now())
const data = fs.readFileSync(new URL('../assets/motion/tea_sip.gif', import.meta.url))

test('select the specific emotion first, preserve the six old slots as fallbacks', () => {
  const library = new GifLibrary('.')
  const set = { idle: 'a'.repeat(64), work: 'b'.repeat(64), react: 'c'.repeat(64), read: 'd'.repeat(64) }
  for (const key of Object.values(set)) library.files.set(key, { url: key, aspect: 1 })
  assert.equal(library.resolve(set, { id: 'read_glasses' }).slot, 'read')
  assert.equal(library.resolve(set, { id: 'code_coffee' }).slot, 'work')
  assert.equal(library.resolve(set, { id: 'emo_lovestruck', hearts: true }).slot, 'react')
  assert.equal(library.resolve(set, { id: 'life_bed_sleep' }).slot, 'idle')
  for (const [id, slot] of Object.entries({
    emo_nihao: 'greet',
    emo_shy: 'shy',
    emo_sob_fountain: 'sad',
    emo_furious_stomp: 'angry',
    emo_dizzy: 'dizzy',
    emo_shock_jump: 'startled',
    emo_high_five: 'celebrate',
    life_boba_straw: 'snack',
    vibe_headphones: 'music',
    read_doze: 'sleep',
    dev_laptop_front: 'work',
    sport_podium: 'celebrate',
  }))
    assert.equal(expression({ id }), slot)
  assert.equal(expression({ id: 'idle', squint: true }), 'pat')
})

test('a bulk selection skips duplicates, unknown labels and already assigned slots', () => {
  const files = ['日常.gif', 'work.gif', '学习工作.GIF', 'SHY.gif', '看书.gif', 'unknown.gif'].map(
    (name) => ({ name }),
  )
  assert.deepEqual(namedSlots(files, ['idle']), [
    ['shy', files[3]],
    ['read', files[4]],
  ])
})

test('rectangular art sits on the ledge and empty letterbox areas do not take a snack', () => {
  assert.deepEqual(gifBox(120, 0.5, true), { width: 55, height: 110, top: 0 })
  const pets = new PetWindows()
  const a = { view: {}, body: { b: { x: 0, y: 0, width: 210 } } }
  const entry = { layout: { size: 120, top: 64 }, ready: true, art: gifBox(120, 3, false) }
  pets.entries.set(a, entry)
  assert.equal(pets.at({ x: 105, y: 126 }), undefined)
  assert.equal(pets.at({ x: 105, y: 166 }), a)
  entry.art = gifBox(120, 0.5, true)
  assert.equal(pets.at({ x: 105, y: 73 }), a)
  assert.equal(pets.at({ x: 145, y: 122 }), undefined)
})

test('portable GIF backup copies only referenced files and rejects damaged images', async (t) => {
  const dir = fs.mkdtempSync(fileURLToPath(new URL('./tmp-gifs-', import.meta.url)))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const src = new GifLibrary(path.join(dir, 'old')),
    dest = new GifLibrary(path.join(dir, 'new'))
  const key = await src.store('idle', data)
  await src.store('work', fs.readFileSync(new URL('../assets/motion/read_glasses.gif', import.meta.url)))
  const file = path.join(dir, 'backup', 'home.json')
  const snapshot = { companions: [{ gifSet: { idle: key, work: key } }] }
  for (let i = 0; i < 2; i++)
    assert.deepEqual(await src.transfer(snapshot, file, false), { total: 1, missing: 0 })
  const folder = path.join(dir, 'backup', 'partners')
  assert.deepEqual(fs.readdirSync(folder), [key + '.gif'])
  assert.equal((await dest.transfer(snapshot, file, true)).missing, 0)
  assert.deepEqual(fs.readFileSync(dest.file(key)), data)
  fs.writeFileSync(path.join(folder, key + '.gif'), Buffer.from('corrupt'))
  const other = new GifLibrary(path.join(dir, 'other'))
  assert.equal((await other.transfer(snapshot, file, true)).missing, 1)
  assert.equal(other.info(key), undefined)
  assert.equal((await src.transfer(snapshot, file, false)).missing, 1)
  fs.unlinkSync(path.join(folder, key + '.gif'))
  assert.equal((await other.transfer(snapshot, file, true)).missing, 1)
})

test('GIF expressions follow activity and gestures without changing the underlying story', () => {
  for (const [view, slot] of [
    [{ id: 'idle' }, 'idle'],
    [{ id: 'drag' }, 'drag'],
    [{ id: 'roam' }, 'roam'],
    [{ id: 'read_doze' }, 'sleep'],
    [{ id: 'life_bed_sleep' }, 'sleep'],
    [{ id: 'desk_typing' }, 'work'],
    [{ id: 'dev_test_suite', pair: true }, 'work'],
    [{ id: 'emo_nihao' }, 'react'],
    [{ id: 'idle', hearts: true }, 'react'],
    [{ id: 'life_apple_crunch', serial: 1 }, 'react'],
  ])
    assert.equal(gifSlot(view), slot)
})

test('local GIFs deduplicate, survive a backup and recall, and stay with one member', async (t) => {
  const dir = fs.mkdtempSync(fileURLToPath(new URL('./tmp-gif 伙伴-', import.meta.url)))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const gifs = new GifLibrary(dir)
  const idle = await gifs.store('idle', data)
  assert.equal(await gifs.store('work', data), idle)
  assert.equal(fs.readdirSync(gifs.dir).length, 1)
  const h = home({ count: 2 })
  h.actors[1].life.prefs.gifSet = { idle }
  h.setCount(1, Date.now())
  const text = JSON.stringify({ format: 'komorebi-clawd-v1', home: h.snapshot() })
  assert.ok(!text.includes(dir))
  const h2 = home(readBackup(text, catalog))
  h2.setCount(2, Date.now())
  const [a, b] = h2.actors
  assert.equal(a.life.prefs.gifSet, undefined)
  const set = b.life.prefs.gifSet
  assert.deepEqual(set, { idle })
  const restored = new GifLibrary(dir)
  const file = restored.image(set, { id: 'roam' })
  assert.deepEqual(fs.readFileSync(fileURLToPath(file)), data)
  assert.equal(restored.image({ ...set, work: 'a'.repeat(64) }, { id: 'desk_typing' }), file)
  assert.equal(restored.image({ idle: '../../home.json' }, { id: 'idle' }), undefined)
  await assert.rejects(gifs.store('work', Buffer.from('not a gif')), /GIF/)
})

test('a slot cycles only on re-entry or a fresh gesture, not on redraw or a preview', () => {
  const g = new GifLibrary('.'),
    history = {}
  const set = { idle: 'a'.repeat(64), pat: ['b'.repeat(64), 'c'.repeat(64)] }
  for (const key of [set.idle, ...set.pat]) g.files.set(key, { url: key, aspect: 1 })
  const gesture = { id: 'emo_lovestruck', serial: 5 }
  for (let i = 0; i < 100; i++) assert.equal(g.resolve(set, gesture, history).key, set.pat[0])
  assert.equal(g.resolve(set, { ...gesture, serial: 6 }, history).key, set.pat[1])
  g.resolve(set, { id: 'idle' }, history)
  assert.equal(g.resolve(set, gesture, history).key, set.pat[0])
  for (const edgeAction of ['hang', 'climb', 'jump'])
    assert.equal(expression({ id: 'drag', edgeAction }), edgeAction)
  assert.equal(expression({ id: 'drag', edgeAction: 'hang', sidePeek: -1 }), 'peek')
  const choices = namedSlots(
    ['05-walk.gif', '002_招手.gif', '3.打招呼.gif', 'Read.gif'].map((name) => ({ name })),
    [],
  )
  assert.deepEqual(
    choices.map(([k]) => k),
    ['roam', 'read'],
  )
})

test('the visual scale and transparent margin change the hit area, not the grip', async () => {
  const { fitInk, inkBounds } = await import('../src/gif-fit.mjs')
  const pixels = new Uint8ClampedArray(32 * 32 * 4)
  for (let x = 12; x < 28; x++) for (let y = 10; y < 24; y++) pixels[(y * 32 + x) * 4 + 3] = 255
  const art = gifBox(120, 1, true, 60)
  const hit = fitInk(art, inkBounds(pixels, 32))
  assert.equal(art.top + art.height, 110)
  assert.ok(hit.top > art.top && hit.width < art.width && hit.offset > 0)
  assert.deepEqual(inkBounds(new Uint8ClampedArray(32 * 32 * 4), 32), [0, 0, 1, 1])
  const a = { view: {}, body: { b: { x: 0, y: 0, width: 210 } } }
  const pets = new PetWindows()
  pets.entries.set(a, { ready: true, layout: { size: 120, top: 64 }, art, hitBox: hit })
  assert.equal(pets.at({ x: 105 + hit.offset, y: 64 + hit.top + hit.height / 2 }), a)
  assert.equal(pets.at({ x: 105, y: 64 + art.top + 1 }), undefined)
})

test('dimensions, movement style and variant GIFs survive export and restoration', async (t) => {
  const dir = fs.mkdtempSync(fileURLToPath(new URL('./tmp-variants-', import.meta.url)))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const g = new GifLibrary(dir)
  const idle = [
    await g.store('idle', data),
    await g.store('idle', fs.readFileSync(new URL('../assets/motion/read_stack.gif', import.meta.url))),
  ]
  const h = home({ count: 2, companions: [{ gifSet: { idle }, gifScale: 65, gait: 'bounce' }] })
  const saved = h.snapshot()
  const json = path.join(dir, 'export', 'save.json')
  assert.equal((await g.transfer(saved, json, false)).total, 2)
  const loaded = home(readBackup(JSON.stringify({ home: saved, format: 'komorebi-clawd-v1' }), catalog))
  const restored = new GifLibrary(path.join(dir, 'other'))
  assert.deepEqual(await restored.transfer(loaded.snapshot(), json, true), { total: 2, missing: 0 })
  const prefs = loaded.actors[1].life.prefs
  assert.equal(prefs.gifScale, 65)
  assert.equal(prefs.gait, 'bounce')
  assert.deepEqual(restored.available(prefs.gifSet.idle), idle)
})
