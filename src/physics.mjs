import { clamp } from './geometry.mjs'

// Positions are the top left of a transparent pet window, all units in Electron DIP.
// A perch is a one-way platform: an ascending throw can pass through it.
export function ledgeFor(rect, area, b) {
  if (!rect) return null
  const left = Math.max(area.x, rect.x),
    right = Math.min(area.x + area.width, rect.x + rect.width)
  const floor = area.y + area.height - b.height
  const foot = b.height - Math.round((b.height - 64) / 12)
  const min = Math.max(area.x, Math.ceil(left - b.width / 2 + (b.height - 64) * 0.26))
  const max = Math.min(
    area.x + area.width - b.width,
    Math.floor(right - b.width / 2 - (b.height - 64) * 0.26),
  )
  const bottom = Math.min(area.y + area.height, rect.y + rect.height)
  if (max < min || bottom < area.y + Math.min(foot, 86) || rect.y >= area.y + area.height) return null
  const full =
    rect.maximized ||
    (left <= area.x + 3 &&
      right >= area.x + area.width - 3 &&
      rect.y <= area.y + 3 &&
      bottom >= area.y + area.height - 3)
  const kind = full ? 'fullscreen' : rect.y - area.y >= 86 ? 'roof' : 'sill'
  const surface = kind === 'roof' ? rect.y : bottom
  const y = full ? floor : clamp(surface - foot, area.y, floor)
  const clearance = full ? foot : Math.min(foot, surface - y)
  return { id: rect.id, kind, min, max, y, clearance }
}

export function release(samples, now) {
  const last = samples.at(-1)
  const rest = { vx: 0, vy: 0 }
  if (!last || now - last.t >= 65) return rest
  // Integrate a triangular weight over time, not over event count. The last
  // 36 ms carry 75% of the weight even on a high polling rate mouse.
  const start = last.t - 72
  let end = last,
    weight = 0,
    x = 0,
    y = 0
  for (let i = samples.length - 2; i >= 0 && end.t > start; i--) {
    const p = samples[i]
    const dt = end.t - p.t
    if (dt <= 0) continue
    if (dt > 120) break
    const w = (end.t - start) ** 2 - Math.max(0, p.t - start) ** 2
    x += ((end.x - p.x) * w) / dt
    y += ((end.y - p.y) * w) / dt
    weight += w
    end = p
  }
  if (last.t - end.t < 15) return rest
  const scale = (1000 / weight) * Math.min(1, (65 - (now - last.t)) / 47)
  const speed = Math.hypot(x, y) * scale
  if (speed <= 240) return rest
  // Ease out of the placement zone without snapping shallow throws onto an axis.
  const gain = scale * 0.74 * Math.min(1, (speed - 240) / 200)
  const limit = (v) => Math.max(-1600, Math.min(1600, v * gain))
  return { vx: limit(x), vy: limit(y) }
}

// Test the feet at the time they cross each edge, not just at the end
// of a long frame. Only the highest crossed edge can catch a falling pet.
function sweep(edges, fromY, toY, xAt, hit) {
  for (const edge of edges) {
    if (edge.y < fromY || edge.y > toY || (hit && hit.y <= edge.y)) continue
    const at = xAt(edge.y - fromY)
    if (at >= edge.min && at <= edge.max) hit = edge
  }
  return hit
}

// Toy paths use straight segments between samples.
export function crossing(edges, x, y, b, hit) {
  return sweep(edges, y, b.y, (distance) => x + (b.x - x) * (distance / (b.y - y)), hit)
}

function reflected(x, min, max) {
  const wall = x < min ? min : max
  return Math.max(min, Math.min(max, wall - (x - wall) * 0.38))
}

// The descending crossing may be just after a wall hit in the same frame.
// Interpolating a straight line to the end position can miss a narrow shelf.
function crossingX(body, distance) {
  const { vx, vy } = body.motion
  const t = (Math.sqrt(vy ** 2 + 4800 * distance) - vy) / 2400
  const x = body.b.x + vx * t
  const { min, max } = body.range
  return x < min || x > max ? reflected(x, min, max) : x
}

// Only move as far as contact. A wall absorbs most of the sideways speed,
// but the remaining fraction of the frame still belongs to the rebound.
function coast(b, m, dt, min, max) {
  b.x += m.vx * dt
  if (b.x >= min && b.x <= max) return
  b.x = reflected(b.x, min, max)
  m.vx *= -0.38
}

function touchdown(body, m, dt, hit, now = 0) {
  const { b } = body
  const { min, max } = body.range
  const y = hit?.y ?? body.floor
  const speed = Math.sqrt(Math.max(0, m.vy ** 2 + 4800 * (y - b.y)))
  const contact = Math.min(dt, Math.max(0, (speed - m.vy) / 2400))
  m.impact = speed
  b.y = y
  if (
    !hit &&
    m.allowCling &&
    Math.abs(m.vx) >= 480 &&
    Math.abs(m.vx) >= speed * 0.65 &&
    speed < 1320
  ) {
    coast(b, m, contact, min, max)
    body.motion = {
      type: 'roll',
      vx: m.vx * 0.72,
      dir: Math.sign(m.vx) || 1,
      angle: 0,
      start: now,
      impact: speed,
    }
    return 'roll'
  }
  const spring = hit?.spring && speed > 300 && y > body.area.y + 24
  if (spring || (!hit && speed > 560 && y - body.area.y >= 3)) {
    coast(b, m, contact, min, max)
    // A floor rebound is a short recovery, even after a tall drop. Keep the
    // trampoline's larger arc, limited by the headroom above the platform.
    const height = Math.min(y - body.area.y, spring ? Infinity : (b.height - 64) * 0.18)
    const rebound = spring ? Math.min(920, speed * 0.68) : speed * 0.2
    m.vy = -Math.min(rebound, Math.sqrt(4800 * height))
    m.vx *= spring ? 0.6 : 0.45
    const remaining = dt - contact
    coast(b, m, remaining, min, max)
    b.y += m.vy * remaining + 1200 * remaining ** 2
    m.vy += 2400 * remaining
    return 'bounce'
  }
  coast(b, m, hit ? dt : contact, min, max)
  body.motion = null
  if (!hit) return 'land'
  b.x = clamp(b.x, hit.min, hit.max)
  body.support = hit
  return 'perch'
}

export class Body {
  constructor(bounds, area) {
    this.b = { ...bounds }
    this.area = area
    this.bars = []
    this.windows = []
    this.motion = null
    this.support = null
  }
  get floor() {
    return this.area.y + this.area.height - this.b.height
  }
  get range() {
    return this.support ?? { min: this.area.x, max: this.area.x + this.area.width - this.b.width }
  }
  free() {
    this.seat = null
    this.support = null
    this.motion = null
  }
  follow(next) {
    const old = this.support
    if (!old) return
    if (!next || next.id !== old.id || old.kind !== next.kind) {
      this.fall()
      return
    }
    const ratio = (this.b.x - old.min) / Math.max(1, old.max - old.min)
    const x = clamp(next.min + ratio * (next.max - next.min), next.min, next.max)
    if (this.motion?.type === 'walk')
      this.motion.x = clamp(this.motion.x + x - this.b.x, next.min, next.max)
    this.b.x = x
    this.b.y = next.y
    this.support = next
  }
  fall(vx = 0, vy = 0) {
    this.free()
    if (this.b.y < this.floor || vx || vy < 0) {
      if (vx && this.b.y >= this.floor) vy = Math.min(vy, -240)
      this.motion = { type: 'air', vx, vy }
    }
  }
  // Let a gentle placement tolerate a few pixels of overshoot. A throw
  // still has to cross the surface from above.
  drop(vx, vy, now) {
    if (!vx && !vy) {
      const { x, y, height } = this.b
      let distance = Math.min(14, (height - 64) * 0.1)
      let nearest
      for (const edge of [...this.bars, ...this.windows]) {
        const gap = Math.abs(edge.y - y)
        if (edge.y >= this.floor || x < edge.min || x > edge.max || gap > distance) continue
        nearest = edge
        distance = gap
      }
      if (nearest) {
        this.support = nearest
        this.b.y = nearest.y
        return
      }
    }
    this.fall(vx, vy)
    if (this.motion) {
      this.motion.releasedAt = now
      if (Math.hypot(vx, vy) >= 680) this.motion.allowCling = true
    }
  }
  walk(x, speed = 85) {
    const { min, max } = this.range
    const target = clamp(x, min, max)
    const old = this.motion
    // A toy can move the goal on every frame. Keep momentum while tracking it.
    const pace = old?.type === 'walk' && (old.x - this.b.x) * (target - this.b.x) > 0 ? old.pace : 0
    this.motion = { type: 'walk', x: target, speed, pace }
  }
  jump(ledge, x, now) {
    const distance = Math.hypot(x - this.b.x, ledge.y - this.b.y)
    const across = this.support && this.support.id !== ledge.id
    this.free()
    this.motion = {
      type: 'hop',
      duration: across ? clamp(distance / 0.76, 620, 1850) : 780,
      start: now,
      from: { ...this.b },
      id: ledge.id,
      kind: ledge.kind,
      fraction: (clamp(x, ledge.min, ledge.max) - ledge.min) / Math.max(1, ledge.max - ledge.min),
    }
  }
  advance(dt, now, ledge) {
    const m = this.motion,
      b = this.b
    if (!m) return
    // A refresh on mouse-up may include a whole idle frame before release.
    const freeAt = m.releasedAt ?? m.hoverUntil
    if (freeAt != null) {
      if (now <= freeAt) return
      dt = Math.min(dt, (now - freeAt) / 1000)
      delete m.releasedAt
      delete m.hoverUntil
    }
    if (m.type === 'walk') {
      const dx = m.x - b.x
      const distance = Math.abs(dx)
      // Ease into a stride, then brake over the remaining stopping distance.
      const acceleration = m.speed / 0.18
      // Include this frame's travel in the stopping distance. Otherwise at
      // 20 Hz the last step can consume the entire braking distance.
      const half = acceleration * dt * 0.5
      const limit =
        Math.sqrt(Math.max(0, 2 * acceleration * distance - 2 * half * m.pace + half * half)) - half
      const pace = Math.min(m.speed, m.pace + dt * acceleration, Math.max(0, limit))
      const step = (dt * (pace + m.pace)) / 2
      if (distance <= step || distance < 0.1) {
        b.x = m.x
        this.motion = null
        return 'stop'
      }
      m.pace = pace
      b.x += Math.sign(dx) * step
    } else if (m.type === 'hop') {
      if (!ledge || ledge.id !== m.id || ledge.kind !== m.kind) {
        // Carry momentum into free fall if the target disappears mid-hop.
        this.fall(m.vx, m.vy)
        return 'drop'
      }
      const t = Math.min(1, (now - m.start) / m.duration)
      if (!t) return
      const target = ledge.min + (ledge.max - ledge.min) * m.fraction
      b.x = m.from.x + (target - m.from.x) * t
      // Choose a reachable apex above both endpoints. Distances to the apex
      // are proportional to the squared flight times under constant gravity.
      const peak = Math.max(
        this.area.y,
        Math.min(m.from.y, ledge.y) - Math.min(105, (b.height - 64) * 0.85),
      )
      const up = Math.sqrt(m.from.y - peak),
        down = Math.sqrt(ledge.y - peak)
      const arc = up * (1 - t) - down * t
      b.y = peak + arc ** 2
      m.vx = ((target - m.from.x) * 1000) / m.duration
      m.vy = (-2 * arc * (up + down) * 1000) / m.duration
      if (t === 1) {
        m.impact = m.vy
        b.y = ledge.y
        this.support = ledge
        this.motion = null
        return 'perch'
      }
    } else if (m.type === 'cling') {
      if (m.side === 'ceiling') {
        b.y = this.area.y
        if (now >= m.slideUntil) {
          this.fall((m.vx || 0) * 0.22, 95)
          return 'uncling'
        }
        return
      }
      const { min, max } = this.range
      b.x = m.side === 'left' ? min : max
      if (now >= m.slideUntil) {
        const inward = m.side === 'left' ? 1 : -1
        this.fall(inward * 145, -135)
        return 'uncling'
      }
      if (now >= m.holdUntil) {
        b.y = Math.min(this.floor, b.y + 68 * dt)
        if (b.y >= this.floor) {
          this.motion = null
          return 'land'
        }
      }
      return
    } else if (m.type === 'roll') {
      const { min, max } = this.range
      const dir = Math.sign(m.vx) || m.dir || 1
      const decel = 680 * dt
      if (Math.abs(m.vx) <= decel) m.vx = 0
      else m.vx -= dir * decel
      b.x += m.vx * dt
      if (b.x < min || b.x > max) {
        b.x = clamp(b.x, min, max)
        m.vx *= -0.45
      }
      b.y = this.floor
      m.angle = (m.angle || 0) + m.vx * dt * 2.4
      if (Math.abs(m.vx) <= 85 || now - m.start >= 1350) {
        this.motion = null
        return 'land'
      }
      return
    } else {
      const { min, max } = this.range
      const y = b.y + m.vy * dt + 1200 * dt * dt
      if (ledge !== false && y > b.y) {
        const windows = this.windows.length || !ledge ? this.windows : [ledge]
        if (windows.length || this.bars.length) {
          const xAt = (distance) => crossingX(this, distance)
          const roof = sweep(windows, b.y, y, xAt)
          const hit = sweep(this.bars, b.y, y, xAt, roof)
          if (hit && hit.y < this.floor) return touchdown(this, m, dt, hit, now)
        }
      }
      if (y >= this.floor && m.vy + 2400 * dt >= 0) return touchdown(this, m, dt, null, now)
      if (m.allowCling && Math.abs(m.vx) >= 820 && y < this.floor - 48) {
        const nextX = b.x + m.vx * dt
        if (nextX < min || nextX > max) {
          const side = nextX < min ? 'left' : 'right'
          b.x = side === 'left' ? min : max
          b.y = clamp(y, this.area.y, this.floor - 48)
          const impact = Math.abs(m.vx)
          this.motion = {
            type: 'cling',
            side,
            start: now,
            holdUntil: now + 1500,
            slideUntil: now + 2350,
            impact,
          }
          return 'cling'
        }
      }
      const preVy = m.vy
      coast(b, m, dt, min, max)
      b.y = y
      m.vy += 2400 * dt
      if (b.y < this.area.y) {
        b.y = this.area.y
        if (m.allowCling && preVy <= -820) {
          this.motion = {
            type: 'cling',
            side: 'ceiling',
            start: now,
            holdUntil: now + 1450,
            slideUntil: now + 2150,
            vx: m.vx,
            impact: Math.abs(preVy),
          }
          return 'cling'
        }
        m.vy = Math.abs(m.vy) * 0.25
      }
    }
  }
}

// Reserve space before a walking pet reaches a new neighbour. A pet placed
// by the user, or one that has stopped to sleep, keeps its spot.
export function yieldSpace(a, actors) {
  const { b, motion: m } = a.body
  const direction = Math.sign(m.x - b.x)
  const size = b.height - 64
  for (const other of actors) {
    if (other === a || other.drag || other.body.area.id !== a.body.area.id) continue
    const o = other.body.b
    const ahead = (o.x - b.x) * direction
    if (ahead <= 0 || Math.abs(o.y - b.y) > size * 0.47) continue
    const clearance = size * (other.life.asleep ? 1.02 : 0.84)
    if (ahead - clearance < Math.abs(m.x - b.x)) m.x = b.x + direction * Math.max(0, ahead - clearance)
  }
}

// A free interval starts at an edge or just beside a neighbour. Try the
// closest one instead of pushing a landing pet through the whole group.
export function landingSpot(a, actors, surface, x, y) {
  const size = a.body.b.height - 64
  const occupied = []
  for (const other of actors) {
    if (other === a || other.drag || other.body.area.id !== a.body.area.id) continue
    const { b } = other.body
    if (Math.abs(b.y - y) < size * 0.5)
      occupied.push({ x: b.x, gap: Math.round(size * (other.life.asleep ? 1 : 0.82)) })
  }
  const open = (pos) => occupied.every((o) => Math.abs(o.x - pos) >= o.gap - 0.01)
  if (open(x)) return x
  let best
  for (const o of occupied) {
    for (const pos of [o.x - o.gap, o.x + o.gap]) {
      if (pos < surface.min || pos > surface.max || !open(pos)) continue
      if (best === undefined || Math.abs(pos - x) < Math.abs(best - x)) best = pos
    }
  }
  return best
}

// Restrict each walk to the gap between the nearest neighbours on that level.
export function lane(body, others) {
  let { min, max } = body.range
  const b = body.b
  for (const other of others) {
    const o = other.b
    if (other === body || other.area.id !== body.area.id || Math.abs(b.y - o.y) > (b.height - 64) * 0.48)
      continue
    const gap = Math.round((b.height - 64) * 0.89)
    const x = other.motion?.type === 'walk' ? other.motion.x : o.x
    if (o.x > b.x) max = Math.min(max, Math.min(o.x, x) - gap)
    else min = Math.max(min, Math.max(o.x, x) + gap)
  }
  return { min: Math.min(min, b.x), max: Math.max(max, b.x) }
}

// When a title bar is close to the monitor edge, reclaim the transparent
// speech margin first, then shrink the artwork while keeping the feet aligned.
export function spriteBox(body) {
  const full = body.b.height - 64
  if (body.parked) return { size: Math.min(full, 86), top: body.b.height - Math.min(full, 86) }
  const clearance = body.support?.clearance
  if (!clearance) return { size: full, top: 64 }
  const size = Math.min(full, Math.floor((clearance * 12) / 11))
  return { size, top: Math.max(0, Math.round(clearance - (size * 11) / 12)) }
}
