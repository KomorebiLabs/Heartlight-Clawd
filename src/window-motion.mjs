import { clamp } from './geometry.mjs'
import { landingSpot } from './physics.mjs'

// Only exposed roofs and hand-placed platforms within a short jump are useful.
// Another jumper's reserved destination counts as occupied as well.
function escape(actor, actors, now) {
  const body = actor.body
  const { b } = body
  let best
  for (const ledge of [...actor.ledges, ...body.bars]) {
    if (!['roof', 'platform'].includes(ledge.kind) || ledge.y >= body.floor) continue
    const target = clamp(b.x, ledge.min, ledge.max)
    const x = landingSpot(actor, actors, ledge, target, ledge.y)
    if (x === undefined) continue
    const distance = Math.hypot(x - b.x, ledge.y - b.y)
    if (
      distance > Math.min(510, body.area.width * 0.45) ||
      ledge.y < b.y - 200 ||
      distance >= best?.distance
    )
      continue
    if (actors.some((other) => other.body.motion?.rescue === ledge.id)) continue
    best = { ledge, x, distance }
  }
  if (!best) return false
  body.jump(best.ledge, best.x, now)
  body.motion.rescue = best.ledge.id
  return true
}

export function followLedge(team, a, now, previousSample, status) {
  const { body, life } = a
  const old = body.support
  if (!old || old.kind === 'platform') return
  const next = a.ledges.find((l) => l.id === old.id)
  const playing =
    team.presence.state === 'play' &&
    !team.prefs.paused &&
    !team.prefs.focusEnd &&
    !a.duet &&
    !life.asleep &&
    !life.sessions.size &&
    !life.prefs.plan
  if (!playing) return body.follow(next)
  if (!next && body.b.y < body.floor) {
    const reason = status?.(old.id)
    if (reason === 'minimized' && team.prefs.roam && !team.prefs.mini && escape(a, team.actors, now)) return
    if (reason === 'closed' || reason === 'minimized') {
      body.fall()
      body.motion.hoverUntil = now + (reason === 'closed' ? 260 : 130)
      body.motion.panic = true
      return
    }
  }
  if (!next || next.kind !== old.kind) return body.follow(next)
  // Measure translation over a smoothed window at 60 Hz so fast tracking stays tight
  // without single-frame jitter turning normal drags into false flings.
  const dx = next.min - old.min,
    dy = next.y - old.y
  const rawDt = Math.max(0.014, (now - Math.max(previousSample, a.perchedAt ?? previousSample)) / 1000)
  const translated =
    Math.abs(next.max - old.max - dx) < 2 &&
    old.rect &&
    next.rect.width === old.rect.width &&
    next.rect.height === old.rect.height &&
    Math.abs(next.rect.x - old.rect.x - dx) < 2 &&
    Math.abs(next.rect.y - old.rect.y - dy) < 2
  let vx = 0,
    vy = 0
  if (translated) {
    if (rawDt >= 0.085) {
      vx = dx / rawDt
      vy = dy / rawDt
      a.winTrack = [{ x: next.min, y: next.y, t: now }]
    } else {
      const track = (a.winTrack && a.winTrackId === old.id ? a.winTrack : []).filter((p) => now - p.t <= 110)
      if (!track.length) track.push({ x: old.min, y: old.y, t: Math.max(previousSample, a.perchedAt ?? previousSample) })
      track.push({ x: next.min, y: next.y, t: now })
      a.winTrack = track
      a.winTrackId = old.id
      const span = (now - track[0].t) / 1000
      if (span >= 0.045) {
        vx = (next.min - track[0].x) / span
        vy = (next.y - track[0].y) / span
      } else {
        vx = dx / Math.max(0.06, rawDt)
        vy = dy / Math.max(0.06, rawDt)
      }
    }
  } else {
    a.winTrack = null
  }
  const speed = translated ? Math.hypot(vx, vy) : 0
  const prev = a.winVel && a.winVel.id === old.id && now - a.winVel.at < 450 ? a.winVel : null
  const prevSpeed = prev ? Math.hypot(prev.vx, prev.vy) : 0
  const suddenStop =
    translated &&
    prev &&
    prevSpeed > 420 &&
    speed < prevSpeed * 0.55 &&
    Math.hypot(vx - prev.vx, vy - prev.vy) > 460
  if (suddenStop) {
    a.winVel = null
    a.winTrack = null
    body.fall(clamp(prev.vx * 0.65, -760, 760), clamp(prev.vy * 0.45 - 190, -540, 260))
    if (body.motion) {
      body.motion.panic = true
      body.motion.allowCling = true
    }
    a.skipLedge = now + 900
    return
  }
  if (speed > 900) {
    a.winVel = null
    a.winTrack = null
    body.fall(clamp(vx * 0.4, -650, 650), clamp(vy * 0.3 - 150, -500, 360))
    if (body.motion) {
      body.motion.panic = true
      body.motion.allowCling = true
    }
    a.skipLedge = now + 900
    return
  }
  a.winVel = translated ? { id: old.id, vx, vy, at: now } : null
  body.follow(next)
  if (speed > 230) {
    if (body.motion?.type === 'walk') body.motion = null
    a.gripUntil = now + 520
    a.lean = -Math.sign(dx || vx)
  }
}

export function windowPose(a, now) {
  const { body } = a
  const m = body.motion
  if (m?.type === 'cling') {
    const isSneki = a.life.prefs.persona === 'sneki'
    const text =
      m.side === 'ceiling'
        ? isSneki
          ? '嘶！倒挂天花板，酷吧！'
          : '倒挂在天花板啦！'
        : isSneki
          ? '啪嘶！贴在墙上啦！'
          : '啪叽！贴住啦！'
    return {
      id: 'drag',
      text,
      edgeAction: 'hang',
      clingSide: m.side,
    }
  }
  if (m?.type === 'roll') {
    return {
      id: 'drag',
      text: '',
      edgeAction: 'jump',
      rollAngle: Math.round(m.angle || 0),
    }
  }
  if (m?.type === 'climb') {
    const t = now - m.start
    if (m.kind === 'screen-wall') {
      if (t < 1300) return { id: 'roam', text: '' }
      if (t < 5200) return { id: 'sport_rope_climb', text: '', edgeAction: 'climb' }
      if (t < 8000) return { id: 'drag', text: '', edgeAction: 'hang', sidePeek: m.peek || 0 }
      return { id: 'sport_rope_climb', text: '', edgeAction: 'climb' }
    }
    if (t < 1400) return { id: 'roam', text: '' }
    if (t < 5500) return { id: 'sport_rope_climb', text: '', edgeAction: 'climb' }
    return { id: 'drag', text: '', edgeAction: 'hang', sidePeek: m.peek || 0 }
  }
  if (m?.type === 'air' && m.panic)
    return now < m.hoverUntil ? { id: 'emo_confused', text: '' } : { id: 'emo_shock_jump', text: '' }
  if (m?.rescue) return { id: 'drag', edgeAction: 'jump', text: '' }
  if (m?.purpose === 'rim') return { id: 'roam', text: '' }
  if (body.support && !m && now < a.gripUntil && !a.drag)
    return { id: 'drag', text: '', edgeAction: 'hang', lean: a.lean }
}
