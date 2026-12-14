import { ledgeFor, landingSpot } from './physics.mjs'
import { clamp } from './geometry.mjs'

// Keep only exposed sections. A maximized window covers everything behind it.
export function exposed(rects, body) {
  const { area, b } = body,
    out = [],
    higher = []
  for (const rect of rects) {
    const l = ledgeFor(rect, area, b)
    if (!l) continue
    const y = l.kind === 'roof' ? rect.y - 1 : rect.y + rect.height - 6
    let spans = [[l.min, l.max]]
    for (const front of higher) {
      if (front.y > y || front.y + front.height <= y) continue
      const left = front.x - b.width / 2,
        right = left + front.width
      spans = spans
        .flatMap(([lo, hi]) => [
          [lo, Math.min(hi, left)],
          [Math.max(lo, right), hi],
        ])
        .filter(([a, b]) => b - a >= 20)
    }
    higher.push(rect)
    if (spans.length) {
      spans.sort(([a, b], [c, d]) => d - c - (b - a))
      const [min, max] = spans[0]
      // Never send a climber to the hidden side of a partly covered window.
      const edge = min > l.min ? min : rect.x - b.width / 2
      const far = max < l.max ? max : rect.x + rect.width - b.width / 2
      out.push({ ...l, min, max, edge, far, rect })
    }
  }
  // Match actual adjoining edges, including narrow Windows snap gaps and
  // unequal splits. Two unrelated windows do not create a divider.
  for (const l of out) {
    if (l.kind !== 'sill' || l.y < body.floor - 32) continue
    const right = out.find(
      (r) => r !== l && r.kind === 'sill' && r.y >= body.floor - 32 && Math.abs(l.far - r.edge) <= 16,
    )
    if (!right) continue
    const divider = (l.far + right.edge) / 2
    l.seam = { x: divider, other: right.id }
    right.seam = { x: divider, other: l.id }
  }
  return out
}
export function explore(team, now) {
  const p = team.prefs
  if (
    !p.gravity ||
    !p.roam ||
    p.mini ||
    team.pending ||
    team.social.pair ||
    now < (team.nextTrip ??= now + 6000)
  )
    return
  team.nextTrip = now + 3500
  const candidates = team.actors.filter(
    (a) =>
      !a.drag &&
      !a.body.motion &&
      !(now < a.gripUntil) &&
      !a.life.asleep &&
      !a.life.prefs.plan &&
      !a.life.sessions.size &&
      !(
        a.life.routine?.theme &&
        a.life.routine.until > now &&
        (team.presence.state !== 'play' || !a.life.routine.story)
      ) &&
      !(a.life.reaction?.until > now) &&
      !(now < a.manualUntil),
  )
  if (!candidates.length) return
  const a = candidates[Math.floor(team.random() * candidates.length)],
    body = a.body,
    { b, area, support } = body
  const all = [...body.bars, ...(a.ledges || [])]
  const choices = all.filter((l) => l.id !== support?.id)
  team.trip = (team.trip || 0) + 1
  if (
    team.trip % 5 === 0 &&
    team.neighbour &&
    !area.objects?.some((o) => o.kind === 'avoid') &&
    !team.prefs.rooms[area.id]?.some((o) => o.kind === 'zone')
  ) {
    const next = team.neighbour(area)
    if (next) {
      const right = next.x > area.x
      body.free()
      body.motion = { type: 'travel', next, right, from: { ...b }, start: now }
      team.nextTrip = now + 23000
      return
    }
  }
  if (!choices.length && !support) {
    if (screenClimb(team, now, { force: true, actor: a })) {
      team.nextTrip = now + ((18000 + team.random() * 12000) * 2) / p.activityLevel
    }
    return
  }
  team.nextTrip = now + ((15500 + team.random() * 12000) * 2) / p.activityLevel
  // Prefer a short crossing from the current perch. Leave occasional
  // longer trips possible, and don't cluster every pet on the same roof.
  const distance = (l) => Math.hypot(clamp(b.x, l.min, l.max) - b.x, l.y - b.y)
  const goal = !choices.length
    ? support
    : support && team.trip % 4 !== 1
      ? choices.reduce((best, l) => (distance(l) < distance(best) ? l : best))
      : choices[Math.floor(team.random() * choices.length)]
  const left = Math.abs(b.x - goal.min) < Math.abs(b.x - goal.max)
  const edge = left ? goal.min : goal.max
  // A maximized window has no higher roof. Hop along the outside quarter
  // of the desktop, returning to the edge on the next outward trip.
  const inset = Math.min((goal.max - goal.min) * 0.22, (b.height - 64) * 1.75)
  const x =
    goal.kind === 'fullscreen' && Math.abs(b.x - edge) < inset * 0.5 ? edge + (left ? inset : -inset) : edge
  if (
    goal.kind === 'fullscreen' &&
    b.y === body.floor &&
    Math.abs(b.x - edge) <= (goal.max - goal.min) * 0.26 &&
    team.trip % 4 === 3
  ) {
    // Walk within the outside quarter. Stay out of the user's central workspace.
    const stop = landingSpot(a, team.actors, goal, x, goal.y)
    if (stop !== undefined && Math.abs(stop - b.x) > 10) {
      body.support = goal
      body.walk(stop, 68)
      body.motion.purpose = 'rim'
      return
    }
  }
  if (team.trip % 3 === 0 && support) {
    // Only reveal the portion above the surface. The real application stays untouched.
    a.life.show('idle', '', now, 6400)
    a.life.reaction.peek = true
    return
  }
  if (goal.kind !== 'platform' && team.trip % 2 === 0) {
    // Tall, snapped or full-height windows expose the divider or the monitor edge.
    let side = goal.kind === 'fullscreen' ? (left ? 'min' : 'max') : left ? 'edge' : 'far'
    if (goal.seam) side = 'seam'
    body.free()
    body.motion = {
      type: 'climb',
      start: now,
      from: { ...b },
      id: goal.id,
      kind: goal.kind,
      side,
      neighbour: goal.seam?.other,
    }
  } else {
    const target = landingSpot(
      a,
      team.actors,
      goal,
      goal === support && goal.kind !== 'fullscreen' ? (left ? goal.max : goal.min) : x,
      goal.y,
    )
    if (target !== undefined) body.jump(goal, target, now)
  }
}

// Autonomous or manual screen-edge climb: climbs up the left or right display edge,
// peeks out, and probabilistically either slips (real gravity fall + bounce) or climbs safely down.
export function screenClimb(team, now, { force = false, actor = null, slipProbability = 0.45 } = {}) {
  const p = team.prefs
  if (!p.gravity || !p.roam || p.mini) return false
  if (!force) {
    if (team.pending || team.social.pair) return false
    const hour = new Date(now).getHours()
    if (p.autoSleep && (hour >= 22 || hour < 7)) return false
    if (now < (team.nextScreenClimb ??= now + 28000)) return false
    team.nextScreenClimb = now + ((34000 + team.random() * 28000) * 2) / Math.max(1, p.activityLevel)
  }
  const pool = actor ? [actor] : team.actors
  const candidates = pool.filter(
    (a) =>
      !a.drag &&
      !a.duet &&
      !a.body.motion &&
      !(now < a.gripUntil) &&
      !a.life.asleep &&
      !a.life.prefs.nap &&
      !a.life.prefs.plan &&
      !a.life.sessions.size &&
      (force ||
        (!(
          a.life.routine?.theme &&
          a.life.routine.until > now &&
          (team.presence.state !== 'play' || !a.life.routine.story)
        ) &&
          !(a.life.reaction?.until > now) &&
          !(now < a.manualUntil))) &&
      a.body.area.height >= 260,
  )
  if (!candidates.length) return false
  const a = candidates[Math.floor(team.random() * candidates.length)]
  const body = a.body
  const { b, area } = body
  const midX = area.x + (area.width - b.width) / 2
  const preferLeft = b.x <= midX
  const left = team.random() < 0.72 ? preferLeft : !preferLeft
  const span = Math.max(80, body.floor - area.y - 72)
  const targetY = clamp(
    body.floor - span * (0.38 + team.random() * 0.42),
    area.y + 56,
    Math.max(area.y + 56, body.floor - 72),
  )
  const slip = team.random() < slipProbability
  body.free()
  a.life.routine = null
  body.motion = {
    type: 'climb',
    kind: 'screen-wall',
    side: left ? 'left' : 'right',
    start: now,
    from: { ...b },
    targetY,
    slip,
  }
  return true
}
export function transit(body, now, ledge) {
  const m = body.motion,
    b = body.b,
    elapsed = (now - m.start) / 1000
  const mix = (a, b, t) => a + (b - a) * Math.min(1, t)
  if (m.type === 'travel') {
    const x = m.right ? m.next.x + 8 : m.next.x + m.next.width - b.width - 8
    b.x = mix(m.from.x, x, elapsed / 2)
    b.y =
      mix(m.from.y, m.next.y + m.next.height - b.height, elapsed / 2) -
      Math.sin(Math.PI * Math.min(1, elapsed / 2)) * 45
    if (elapsed >= 2) {
      body.area = m.next
      body.motion = null
      return 'land'
    }
    return
  }
  if (m.kind === 'screen-wall') {
    const wall = m.side === 'left' ? body.area.x : body.area.x + body.area.width - b.width
    const inward = m.side === 'left' ? 1 : -1
    const ease = (t) => t * t * (3 - 2 * t)
    const targetY = clamp(m.targetY, body.area.y + 48, Math.max(body.area.y + 48, body.floor - 72))
    if (elapsed < 1.3) {
      b.x = mix(m.from.x, wall, ease(elapsed / 1.3))
      b.y = m.from.y
      return
    }
    b.x = wall
    if (elapsed < 5.2) {
      const u = (elapsed - 1.3) / 3.9
      b.y = mix(m.from.y, targetY, u - (0.65 * Math.sin(u * 12 * Math.PI)) / (12 * Math.PI))
      m.peek = 0
      return
    }
    if (elapsed < 8.0) {
      const phase = (elapsed - 5.2) / 2.8
      b.y = targetY + Math.sin(phase * 2 * Math.PI) * 5
      m.peek = inward
      return
    }
    if (m.slip) {
      m.peek = 0
      b.y = targetY
      const vx = inward * (120 + Math.min(50, (body.floor - targetY) * 0.08))
      body.fall(vx, -100)
      if (body.motion) body.motion.panic = true
      return 'slip'
    }
    if (elapsed < 11.4) {
      const d = (elapsed - 8.0) / 3.4
      b.y = mix(targetY, body.floor, d - (0.5 * Math.sin(d * 10 * Math.PI)) / (10 * Math.PI))
      m.peek = 0
      return
    }
    b.x = clamp(wall + inward * 8, body.area.x, body.area.x + body.area.width - b.width)
    b.y = body.floor
    body.motion = null
    return 'descend'
  }
  if (!ledge || ledge.kind !== m.kind || (m.side === 'seam' && ledge.seam?.other !== m.neighbour)) {
    body.fall()
    return 'drop'
  }
  const roof = ledge.kind === 'roof'
  const y = roof ? ledge.y : Math.max(body.area.y, body.floor - body.area.height * 0.53)
  const wall = clamp(
    m.side === 'seam' ? ledge.seam.x : ledge[m.side],
    body.area.x,
    body.area.x + body.area.width - b.width,
  )
  const ease = (t) => t * t * (3 - 2 * t)
  const hang = Math.min(body.floor, y + (b.height - 64) * 0.32)
  b.x = mix(m.from.x, wall, ease(Math.min(1, elapsed / 1.4)))
  if (elapsed < 1.4) return
  if (elapsed < 5.5) {
    // Six short pulls, each easing off while the feet find a hold.
    const u = (elapsed - 1.4) / 4.1
    b.y = mix(m.from.y, hang, u - (0.65 * Math.sin(u * 12 * Math.PI)) / (12 * Math.PI))
    return
  }
  if (m.side === 'seam' && elapsed < 8.5) {
    const phase = (elapsed - 5.5) / 3
    const side = m.from.x < wall ? -1 : 1
    const reach = Math.min(54, (b.height - 64) * 0.39)
    const wave = Math.sin(phase * 2 * Math.PI) * side
    b.x = clamp(wall + reach * wave, body.area.x, body.area.x + body.area.width - b.width)
    b.y = hang - 6 * wave * wave
    m.peek = Math.abs(wave) > 0.15 ? Math.sign(wave) : 0
    return
  }
  if (elapsed < 7) {
    const t = (elapsed - 5.5) / 1.5
    const pull = roof ? ease(Math.max(0, (t - 0.6) / 0.4)) : 0
    b.x = mix(wall, clamp(wall, ledge.min, ledge.max), pull)
    b.y = Math.min(body.floor, mix(hang, y, pull) + Math.sin(t * 2 * Math.PI) ** 2 * 6 * (1 - pull))
    return
  }
  b.y = roof ? y : hang
  if (roof) {
    b.x = clamp(wall, ledge.min, ledge.max)
    b.y = ledge.y
    m.impact = 0 // The last pull ends with the feet already planted.
    body.support = ledge
    body.motion = null
    return 'perch'
  }
  // Push back toward the side the climber came from on a split screen.
  const away = ledge.kind === 'fullscreen' ? (m.side === 'min' ? 1 : -1) : m.from.x < wall ? -1 : 1
  body.fall(away * 135, -120)
  return 'drop'
}
export function collide(actors) {
  for (const a of actors) {
    if (a.drag || !a.body.motion || a.duet) continue
    // Scripted paths have their own endpoints. Moving them sideways every
    // frame makes climbers and pets sharing furniture visibly jitter.
    if (!['walk', 'air'].includes(a.body.motion.type) || a.body.motion.hoverUntil) continue
    const { body } = a,
      b = body.b,
      gap = (b.height - 64) * 0.67
    for (const other of actors) {
      if (
        other === a ||
        other.drag ||
        other.body.area.id !== body.area.id ||
        Math.abs(other.body.b.y - b.y) > gap * 0.65
      )
        continue
      const dx = b.x - other.body.b.x
      if (Math.abs(dx) >= gap) continue
      const m = body.motion
      if (m.type === 'air' && dx * m.vx < 0) m.vx *= -0.5
      if (m.type === 'walk') {
        body.motion = null
        if (a.life.routine?.id === 'roam') a.life.routine = null
      }
      const { min, max } = body.range
      const offset = dx < 0 ? -gap : gap
      const target = other.body.b.x + offset
      const alternate = other.body.b.x - offset
      b.x = clamp(
        (target < min || target > max) && alternate >= min && alternate <= max ? alternate : target,
        min,
        max,
      )
      break
    }
  }
}
