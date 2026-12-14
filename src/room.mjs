// Stored in display-relative fractions. All simulation coordinates are in DIP.
import { clamp } from './geometry.mjs'
export const furniture = {
  bed: '小床',
  desk: '电脑桌',
  couch: '沙发',
  kitchen: '厨房',
  pot: '花盆',
  tower: '爬架',
  fire: '篝火',
  box: '纸箱',
  spring: '蹦床',
  swing: '秋千',
}
export const tools = { zone: '活动区', avoid: '禁区', floor: '新地面', ...furniture }
export function grow(item, now) {
  if (item.kind !== 'pot' || now - (item.watered || 0) < 86400000) return false
  item.watered = now
  item.stage = Math.min(3, (item.stage || 0) + 1)
  return true
}
export function art(item) {
  if (item.kind !== 'pot') return item.kind
  return ['soil', 'sprout', 'pot', 'flower'][item.stage || 0]
}
export function project(item, d) {
  const { kind } = item
  const width = Math.round(item.w * d.width),
    height = kind === 'floor' ? 5 : kind in furniture ? width : Math.round(item.h * d.height)
  return {
    kind,
    x: Math.round(d.x + d.width * item.x),
    y: Math.round(d.y + d.height * item.y),
    width,
    height,
    item,
  }
}
export function field(d, p) {
  const room = p.rooms?.[d.id]
  if (!room?.length) return d
  const all = room.map((i) => project(i, d)),
    zone = all.find((i) => i.kind === 'zone')
  const usable = zone && zone.width >= Math.max(210, p.size) && zone.height >= p.size + 64
  const area = usable ? { x: zone.x, y: zone.y, width: zone.width, height: zone.height, id: d.id } : d
  return { ...area, objects: all.filter((o) => o.kind !== 'zone' && (p.decor || !(o.kind in furniture))) }
}
export function platforms(body) {
  const { b, area } = body
  const out = []
  for (const o of area.objects || []) {
    if (!['floor', 'tower', 'spring'].includes(o.kind)) continue
    const min = Math.max(area.x, o.x - b.width / 2),
      max = Math.min(area.x + area.width - b.width, o.x + o.width - b.width / 2)
    const spring = o.kind === 'spring'
    const surface = o.y + (spring ? Math.round(o.height * 0.52) : 0)
    const y = surface - b.height + Math.round((b.height - 64) / 12)
    if (max >= min && y < body.floor && surface > area.y + 50)
      out.push({
        min,
        max,
        y: Math.max(y, area.y),
        clearance: Math.min(surface - area.y, surface - y),
        spring,
        item: o.item,
        id: 'bar' + out.length,
        kind: 'platform',
      })
  }
  return out
}
export function avoid(body) {
  const { b, area } = body
  if (!area.objects) return
  const size = b.height - 64
  for (const box of area.objects) {
    if (box.kind !== 'avoid') continue
    const left = box.x - b.width / 2 - size * 0.42,
      right = box.x + box.width - b.width / 2 + size * 0.42
    const top = box.y - b.height,
      bottom = box.y + box.height - 64
    if (b.x <= left || b.x >= right || b.y <= top || b.y >= bottom) continue
    const choices = [
      [Math.floor(left), b.y],
      [Math.ceil(right), b.y],
      [b.x, top],
      [b.x, bottom],
    ].filter(
      ([x, y]) => x >= area.x && y >= area.y && y <= body.floor && x + b.width <= area.x + area.width,
    )
    const nearest = choices.sort(
      ([x, y], [u, v]) => Math.abs(x - b.x) + Math.abs(y - b.y) - Math.abs(u - b.x) - Math.abs(v - b.y),
    )[0]
    if (!nearest) continue
    body.free()
    ;[b.x, b.y] = nearest
  }
}
