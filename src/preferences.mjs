import { modes, plans } from './presence.mjs'
import { traits } from './temper.mjs'
import { tools } from './room.mjs'
import { validJournal } from './journal.mjs'
import { validReminders } from './care.mjs'
import { BONGO_ACCESSORIES, BONGO_EYEWEAR, BONGO_MOODS, BONGO_FREQS } from './bongo-profile.mjs'
export const switches = [
  'roam',
  'top',
  'mini',
  'dark',
  'autoSleep',
  'quiet',
  'sound',
  'social',
  'gravity',
  'perch',
  'fullQuiet',
  'autoToys',
  'strokes',
  'pass',
  'dodge',
  'explore',
  'eco',
  'decor',
  'shortcuts',
  'paused',
  'chimeEnabled',
  'claudeMinis',
  'claudePermBubble',
  'contextBloat',
  'longTaskBubble',
  'inputPerchCompact',
  'bongoEnabled',
  'bongoMirrored',
  'bongoStats',
  'bongoBusyFx',
  'bongoClickFade',
  'bongoTranslucent',
]
export const ranges = {
  size: [64, 288],
  pace: [4, 120],
  activityLevel: [1, 4],
  workAfter: [1, 60],
  awayAfter: [1, 60],
  chimeFrom: [0, 23],
  chimeTo: [0, 23],
}
export function allowed(key, value) {
  if (Object.hasOwn(ranges, key)) {
    const [min, max] = ranges[key]
    return Number.isInteger(value) && value >= min && value <= max
  }
  if (key === 'initial') return value === 'last' || Object.hasOwn(modes, value)
  if (key === 'fullAction') return ['rest', 'hide'].includes(value)
  if (key === 'theme') return ['auto', 'system', 'light', 'dark'].includes(value)
  if (key === 'careMode') return ['off', 'gentle', 'warm'].includes(value)
  if (key === 'inputPerch') return ['claude', 'all', 'off'].includes(value)
  if (key === 'inputPerchAlign') return ['sides', 'right', 'left'].includes(value)
  if (key === 'bongoScale') return Number.isInteger(value) && value >= 55 && value <= 140
  if (key === 'bongoAccessory') return Object.hasOwn(BONGO_ACCESSORIES, value)
  if (key === 'bongoEyewear') return Object.hasOwn(BONGO_EYEWEAR, value)
  if (key === 'bongoMood') return Object.hasOwn(BONGO_MOODS, value)
  if (key === 'bongoFreq') return Object.hasOwn(BONGO_FREQS, value)
  if (key === 'restMinutes') return [0, 30, 45, 60, 90].includes(value)
  if (key === 'careReminders') return validReminders(value)
  if (key === 'calendar')
    return (
      Array.isArray(value) &&
      value.every(
        (i) =>
          [i.from, i.to].every((n) => Number.isInteger(n) && n >= 0 && n < 1440) &&
          Object.hasOwn(modes, i.mode) &&
          i.mode !== 'auto',
      )
    )
  if (key === 'rooms')
    return (
      value &&
      typeof value === 'object' &&
      Object.values(value).every(
        (room) =>
          Array.isArray(room) &&
          room.every(
            (i) =>
              Object.hasOwn(tools, i.kind) &&
              [i.x, i.y, i.w, i.h].every((n) => Number.isFinite(n) && n >= 0 && n <= 1),
          ),
      )
    )
  return false
}
export function readBackup(text, catalog) {
  const { format, home } = JSON.parse(text)
  if (
    format !== 'komorebi-clawd-v1' ||
    !Array.isArray(home.companions) ||
    ![1, 2, 3, 4, 5].includes(home.count)
  )
    throw Error('请选择「裹着心的光」导出的存档。')
  if (!validJournal(home.journal)) throw Error('生活日记格式无效。')
  for (const key of [...Object.keys(ranges), 'initial', 'rooms', 'calendar', 'fullAction'])
    if (!allowed(key, home[key])) throw Error('存档设置无效 · ' + key)
  for (const key of ['theme', 'careMode', 'careReminders', 'bongoScale', 'bongoAccessory', 'bongoEyewear', 'bongoMood', 'bongoFreq'])
    if (home[key] !== undefined && !allowed(key, home[key])) throw Error('存档设置无效 · ' + key)
  for (const a of [home, ...home.companions]) {
    if (
      !Object.hasOwn(traits, a.trait ?? 'natural') ||
      !Object.hasOwn(plans, a.plan ?? '') ||
      (a.memory && !Array.isArray(a.memory.events))
    )
      throw Error('成员资料无效。')
  }
  const ids = new Set(catalog.map((c) => c.id))
  if (![...home.remaining, ...home.favorites].every((id) => ids.has(id))) throw Error('动作库版本不一致。')
  return { ...home, linked: false, shortcuts: false, paused: false }
}
export function effectiveEco(p, onBattery = false) {
  return !!(p.eco || onBattery)
}
export function sampleInterval(p, follow, onBattery = false) {
  const eco = effectiveEco(p, onBattery)
  return follow ? (eco ? 340 : 140) : eco ? 650 : 400
}
export function windowTrackInterval(p, follow, perchedOnWindow, windowMoving, onBattery = false) {
  const eco = effectiveEco(p, onBattery)
  if (windowMoving) return eco ? 24 : 16
  if (perchedOnWindow) return eco ? 60 : 28
  return sampleInterval(p, follow, onBattery)
}
export function scanInterval(p, onBattery = false) {
  return effectiveEco(p, onBattery) ? 2400 : 900
}
export function cursorInterval(p, onBattery = false) {
  return effectiveEco(p, onBattery) ? 105 : 45
}
export function delays(p, busy, hidden, still, onBattery = false) {
  const eco = effectiveEco(p, onBattery)
  if (hidden) return 1000
  if (busy) return eco ? 34 : 20
  if (still) return eco ? 230 : 125
  return eco ? 110 : 50
}
