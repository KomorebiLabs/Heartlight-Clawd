export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)))
export function fit(area, x, y, width, height) {
  return {
    x: clamp(x, area.x, area.x + area.width - width),
    y: clamp(y, area.y, area.y + area.height - height),
  }
}
export function petBounds(prefs, area) {
  const size = prefs.mini ? Math.min(76, prefs.size) : prefs.size
  const width = Math.max(size, 210),
    height = size + 64
  const { cx, bottom } = prefs.position ?? {
    cx: area.x + area.width - 145,
    bottom: area.y + area.height - 12,
  }
  return { ...fit(area, cx - width / 2, bottom - height, width, height), width, height }
}
export function anchor({ x, y, width, height }) {
  return { cx: Math.round(x + width / 2), bottom: y + height }
}
export function panelPosition(area, subject, group, width, height) {
  // Prefer the closest gap beside the group, then the space above it.
  const bottom = subject.y + subject.height
  const options = group.flatMap((b) => [
    fit(area, b.x - width - 8, bottom - height, width, height),
    fit(area, b.x + b.width + 8, bottom - height, width, height),
    fit(area, subject.x, b.y - height - 8, width, height),
  ])
  function score({ x, y }) {
    let cost = Math.abs(y + height - bottom) + Math.abs(x + width / 2 - subject.x - subject.width / 2)
    for (const b of group) {
      const overlapX = Math.max(0, Math.min(x + width, b.x + b.width) - Math.max(x, b.x))
      const overlapY = Math.max(0, Math.min(y + height, b.y + b.height) - Math.max(y, b.y))
      cost += overlapX * overlapY
    }
    return cost
  }
  return options.sort((a, b) => score(a) - score(b))[0]
}
