import { createHash } from 'node:crypto'
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { expression, gifSlot, gifSlots, gifIds, gaits } from './gif-slots.mjs'
import { traits } from './temper.mjs'

const validKey = (key) => typeof key === 'string' && /^[0-9a-f]{64}$/.test(key)
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
function ratio(bytes) {
  if (bytes.length < 13 || !/^GIF8[79]a/.test(String.fromCharCode(...bytes.subarray(0, 6)))) return
  const header = new DataView(bytes.buffer, bytes.byteOffset)
  const width = header.getUint16(6, true),
    height = header.getUint16(8, true)
  if (width && height && width <= 2048 && height <= 2048) return width / height
}

// The first use of an old image only reads its logical screen size. No frame
// decoding or pixel scans in the main process or on pointer movement.
function inspect(file) {
  let fd
  try {
    fd = openSync(file, 'r')
    const header = Buffer.alloc(13)
    readSync(fd, header)
    const aspect = ratio(header)
    if (aspect) return { url: pathToFileURL(file).href, aspect }
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('动图不可用', error.message)
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}

// A profile only refers to content IDs. Never interpret a backup as a file path.
export class GifLibrary {
  constructor(data) {
    this.dir = path.join(data, 'partners')
    this.files = new Map()
  }
  file(key) {
    return path.join(this.dir, key + '.gif')
  }
  info(key) {
    if (!validKey(key)) return
    if (!this.files.has(key)) this.files.set(key, inspect(this.file(key)))
    return this.files.get(key)
  }
  available(value) {
    return gifIds(value).filter((id) => this.info(id))
  }
  resolve(set, view, history) {
    if (!set) return
    for (const slot of [expression(view), gifSlot(view), 'idle']) {
      const keys = this.available(set[slot])
      if (!keys.length) continue
      let index = 0
      if (history) {
        // Only a new visit or an explicit new gesture advances an expression.
        const fresh = history.slot !== slot || (view.serial && history.serial !== view.serial)
        index = ((history[slot] ?? -1) + (fresh ? 1 : 0) + keys.length) % keys.length
        history[slot] = index
        history.slot = slot
        history.serial = view.serial
      }
      const key = keys[index]
      return { ...this.info(key), key, slot, index }
    }
    if (history) history.slot = null
  }
  image(set, view) {
    return this.resolve(set, view)?.url
  }
  async store(slot, bytes) {
    const aspect = bytes instanceof Uint8Array && ratio(bytes)
    if (!Object.hasOwn(gifSlots, slot) || !aspect || bytes.length > 8 * 1024 * 1024)
      throw Error('请选择 8 MB 以内、宽高不超过 2048 像素的 GIF 图片。')
    const key = digest(bytes)
    if (!this.info(key)) {
      await mkdir(this.dir, { recursive: true })
      await writeFile(this.file(key), bytes)
      this.files.set(key, { url: pathToFileURL(this.file(key)).href, aspect })
    }
    return key
  }
  // Only copy files referenced by this snapshot, including temporarily hidden members.
  // The sibling directory also works when the user renames the JSON file.
  async transfer(home, json, restore) {
    const folder = path.join(path.dirname(json), 'partners')
    const keys = new Set()
    for (const member of [home, ...home.companions])
      for (const slot of Object.keys(gifSlots)) {
        for (const key of gifIds(member.gifSet?.[slot])) if (validKey(key)) keys.add(key)
      }
    let missing = 0
    if (keys.size && !restore) await mkdir(folder, { recursive: true })
    for (const key of keys) {
      const other = path.join(folder, key + '.gif')
      if (restore && this.info(key)) continue
      try {
        const source = restore ? other : this.file(key)
        const size = (await stat(source)).size
        const bytes = size <= 8 * 1024 * 1024 && (await readFile(source))
        if (!bytes || !ratio(bytes) || digest(bytes) !== key) {
          missing++
          continue
        }
        if (restore) await this.store('idle', bytes)
        else if (other !== source) await writeFile(other, bytes, { flag: 'wx' })
      } catch (error) {
        if (error.code === 'EEXIST' && !restore) {
          if ((await stat(other)).size <= 8 * 1024 * 1024 && digest(await readFile(other)) === key) continue
        } else if (error.code !== 'ENOENT') throw error
        missing++
      }
    }
    return { total: keys.size, missing }
  }
  async importPack(pack) {
    const gifSet = {}
    const flipSet = new Set(Array.isArray(pack.flipFiles) ? pack.flipFiles : [])
    const gifFlip = []
    let imported = 0
    for (const [slot, list] of Object.entries(pack.slots || {})) {
      if (!Object.hasOwn(gifSlots, slot)) continue
      const names = (Array.isArray(list) ? list : [list]).slice(0, 5)
      const keys = []
      for (const name of names) {
        if (typeof name !== 'string' || name.includes('/') || name.includes('\\') || name.includes('..'))
          continue
        const filePath = path.join(pack.dir, name)
        try {
          const bytes = await readFile(filePath)
          const key = await this.store(slot, bytes)
          if (flipSet.has(name) && !gifFlip.includes(key)) gifFlip.push(key)
          if (!keys.includes(key)) {
            keys.push(key)
            imported++
          }
        } catch {
          // Skip missing or invalid pack entries without failing the whole pack.
        }
      }
      if (keys.length) gifSet[slot] = keys.length === 1 ? keys[0] : keys
    }
    if (!gifSet.idle) throw Error('素材包缺少日常（idle）动图。')
    return {
      gifSet,
      gifFlip,
      persona: typeof pack.persona === 'string' && pack.persona.trim() ? pack.persona.trim() : null,
      trait: typeof pack.trait === 'string' && Object.hasOwn(traits, pack.trait) ? pack.trait : null,
      name: typeof pack.name === 'string' && pack.name.trim() ? pack.name.trim().slice(0, 16) : null,
      gait: Object.hasOwn(gaits, pack.gait) ? pack.gait : 'smooth',
      gifScale:
        Number.isInteger(pack.gifScale) && pack.gifScale >= 50 && pack.gifScale <= 100 ? pack.gifScale : 100,
      imported,
      slots: Object.keys(gifSet).length,
    }
  }
}

export function scanPartnerPacks(baseDir) {
  if (!baseDir || !existsSync(baseDir)) return []
  const packs = []
  let entries = []
  try {
    entries = readdirSync(baseDir, { withFileTypes: true })
  } catch {
    return []
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const dir = path.join(baseDir, entry.name)
    const manifestPath = path.join(dir, 'manifest.json')
    if (!existsSync(manifestPath)) continue
    try {
      const parsed = JSON.parse(readFileSync(manifestPath, 'utf8'))
      if (!parsed || typeof parsed !== 'object' || !parsed.slots?.idle) continue
      const slotCount = Object.keys(parsed.slots).filter((s) => Object.hasOwn(gifSlots, s)).length
      packs.push({
        id: String(parsed.id || entry.name),
        name: String(parsed.name || entry.name).slice(0, 16),
        persona: typeof parsed.persona === 'string' ? parsed.persona.trim() : null,
        trait: typeof parsed.trait === 'string' && Object.hasOwn(traits, parsed.trait) ? parsed.trait : null,
        label: String(parsed.label || parsed.name || entry.name),
        gait: Object.hasOwn(gaits, parsed.gait) ? parsed.gait : 'smooth',
        gifScale:
          Number.isInteger(parsed.gifScale) && parsed.gifScale >= 50 && parsed.gifScale <= 100
            ? parsed.gifScale
            : 100,
        flipFiles: Array.isArray(parsed.flipFiles) ? parsed.flipFiles : [],
        slots: parsed.slots,
        slotCount,
        dir,
      })
    } catch {
      // Ignore malformed local packs.
    }
  }
  return packs
}
