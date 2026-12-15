import { clamp } from './geometry.mjs'
import { lane, spriteBox } from './physics.mjs'

export function shaken(points) {
  // Count reversals from each extreme, not from an arbitrary mouse poll.
  // Small tremors near an extreme don't start a new stroke.
  const since = points.at(-1).t - 1000
  for (const axis of ['x', 'y']) {
    let edge,
      dir = 0,
      turns = 0
    for (const p of points) {
      if (p.t <= since) continue
      edge ??= p[axis]
      const dx = p[axis] - edge
      if (Math.sign(dx) === dir) edge = p[axis]
      else if (Math.abs(dx) >= 23) {
        if (dir && ++turns >= 3) return true
        edge = p[axis]
        dir = Math.sign(dx)
      }
    }
  }
  return false
}
export function sampleDrag(drag, point, now) {
  // Never throttle positioning. Only the history used by release and shake
  // detection is sampled, so a high-rate mouse cannot erase a whole swing.
  const samples = drag.samples
  const prev = samples.at(-1)
  if (prev) {
    const dt = now - prev.t
    if (dt >= 4 && dt <= 160) {
      const vx = ((point.x - prev.x) * 1000) / dt
      const lever = (drag.grip?.y ?? 0.35) < 0.65 ? 1 : -1
      const target = clamp((vx / 1350) * lever, -1.35, 1.35)
      drag.tilt = (drag.tilt || 0) * 0.6 + target * 0.4
      drag.tiltAt = now
    }
  }
  const next = { ...point, t: now }
  if (samples.length > 1 && now - samples.at(-2).t < 16) {
    samples[samples.length - 1] = next
    return
  }
  samples.push(next)
  while (now - samples[0].t >= 1000) samples.shift()
  if (!drag.shaken && samples.length >= 5 && shaken(samples)) drag.shaken = true
}

export function dragTilt(drag, now) {
  if (!drag?.tilt) return 0
  const age = now - (drag.tiltAt ?? now)
  if (age >= 180) return 0
  const decayed = drag.tilt * (1 - age / 180)
  return Math.abs(decayed) < 0.04 ? 0 : Math.round(decayed * 20) / 20
}

function sweptAcross(last, point, dx, dy, size) {
  // Closest point along the cursor segment, in units of the sprite.
  const x = point.x - last.x,
    y = point.y - last.y
  const u = (dx * x + dy * y) / (x * x + y * y)
  return u > 0 && u < 1 && Math.hypot(dx - u * x, dy - u * y) < size * 0.32
}
function move(a, target, actors, speed) {
  const { min, max } = lane(
    a.body,
    actors.map((m) => m.body),
  )
  target = clamp(target, min, max)
  if (Math.abs(target - a.body.b.x) < 8) return
  a.body.walk(target, speed)
  a.body.motion.purpose = 'cursor'
}
export function pointer(company, point, now) {
  const last = company.cursor
  company.cursor = { ...point, t: now }
  const p = company.prefs,
    playing = company.presence.state === 'play'
  if (!last || Math.hypot(last.x - point.x, last.y - point.y) > 5) company.cursorSince = now
  if (!last || company.presence.calm || p.paused) return
  const speed = Math.hypot(last.x - point.x, last.y - point.y) / Math.max(1, now - last.t)
  for (const a of company.actors) {
    const { life, body } = a,
      b = body.b,
      { size, top } = spriteBox(body)
    const dx = point.x - b.x - b.width / 2,
      dy = point.y - b.y - top - size * 0.68
    if (a.duet || a.drag || life.asleep || body.parked) continue
    const near = Math.abs(dx) < size * 0.68 && Math.abs(dy) < size * 0.48
    // When perched on a chat/composer input border, stay non-intrusive even while Claude is active:
    // sidestep out of the cursor's way when room exists, and turn gently translucent while hovered.
    if (!p.pass && body.support?.kind === 'input') {
      const blockingZone = Math.abs(dx) < size * 0.62 && dy > -size * 0.85 && dy < size * 0.52
      if (blockingZone) a.inputGhostUntil = now + 400
      else if (a.inputGhostUntil) a.inputGhostUntil = 0
      if (
        !body.motion &&
        p.roam &&
        !p.mini &&
        Math.abs(dx) < size * 0.64 &&
        dy > -size * 1.15 &&
        dy < size * 0.52 &&
        speed < 0.48 &&
        !(now < a.inputDodgeUntil)
      ) {
        const avail = lane(
          body,
          company.actors.map((m) => m.body),
        )
        const leftRoom = b.x - avail.min
        const rightRoom = avail.max - b.x
        if (Math.max(leftRoom, rightRoom) > 20) {
          const target =
            leftRoom >= rightRoom
              ? Math.max(avail.min, b.x - size * 1.25)
              : Math.min(avail.max, b.x + size * 1.25)
          move(a, target, company.actors, 195)
          a.inputDodgeUntil = now + 2200
        }
      }
      continue
    }
    if (life.prefs.plan || life.sessions.size) continue
    const canMove = p.roam && !p.mini && !body.motion && !body.support
    if (p.pass) {
      if (near && p.dodge && canMove && !(now < a.dodged)) {
        move(a, b.x + (dx > 0 ? -1 : 1) * size * 1.4, company.actors, 220)
        a.dodged = now + 1600
      }
      continue
    }
    if (
      a.hugUntil > now &&
      playing &&
      !body.support &&
      (!body.motion || body.motion.purpose === 'cursor')
    ) {
      const { min, max } = lane(
        body,
        company.actors.map((m) => m.body),
      )
      body.b.x = clamp(point.x - b.width / 2, min, max)
      body.b.y = clamp(point.y - b.height + size * 0.35, body.area.y, body.floor)
      continue
    }
    if (a.hugUntil) {
      a.hugUntil = 0
      body.fall()
      continue
    }
    if (!canMove || life.reaction?.until > now || now < a.mouseUntil) continue
    const hand =
      near && Math.abs(dx) > size * 0.24 && Math.abs(dx) < size * 0.38 && Math.abs(dy) < size * 0.08
    if (!hand) a.handSince = null
    if (
      speed > 1.9 &&
      p.strokes &&
      (near || (now - last.t <= 160 && sweptAcross(last, point, dx, dy, size)))
    ) {
      life.show('emo_shock_jump', '吓我一跳！', now, 3000)
      a.mouseUntil = now + 45000
    } else if (hand && p.strokes) {
      a.handSince ??= now
      if (now - a.handSince > 450) {
        life.show('emo_high_five', '击掌！', now, 3200)
        a.handSince = null
        a.mouseUntil = now + 30000
      }
    } else if (
      playing &&
      now - company.cursorSince > 2400 &&
      Math.abs(dy) < size * 1.5 &&
      Math.abs(dx) < (life.mind.trait === 'clingy' ? 700 : 420)
    ) {
      if (near) {
        a.hugUntil = now + 1600
        life.show('emo_self_hug', '搭个顺风车！', now, 1600)
        a.mouseUntil = now + 20000
      } else move(a, b.x + dx, company.actors, 135)
    } else a.handSince = null
  }
}
