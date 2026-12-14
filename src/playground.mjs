import { crossing, release, spriteBox } from './physics.mjs'

export const toys = { ball: '弹力球', plane: '纸飞机', balloon: '气球' }
const poses = {
  ball: ['emo_happy_skip', 'sport_goalie_dive', 'sport_pom_poms'],
  plane: ['life_post_letter', 'emo_awe', 'emo_happy_skip'],
  balloon: ['emo_high_five', 'emo_pretty_please', 'emo_giggle'],
}

function hand(body, side, kind) {
  const { size, top } = spriteBox(body)
  return {
    x: body.b.x + body.b.width / 2 + side * size * 0.25,
    y: Math.max(body.area.y + 26, body.b.y + top + size * (kind === 'ball' ? 0.78 : 0.49)),
  }
}

// One shared object in desktop coordinates. Endpoints are recomputed as a ledge moves.
export function flight(kind, a, b, t, floor, ceiling, bounce) {
  const dir = Math.sign(b.x - a.x) || 1
  const dx = b.x - a.x
  const wave = Math.sin(t * Math.PI)
  let x = a.x + dx * t
  let y = a.y + (b.y - a.y) * t
  let angle = 0
  if (kind === 'ball') {
    // The second parabola after hitting the floor has less energy.
    if (bounce) {
      const split = 0.56
      const first = t < split
      const u = first ? t / split : (t - split) / (1 - split)
      const rise = first ? 95 : 95 * ((1 - split) / split) ** 2
      y = first ? a.y + (floor - a.y) * u : floor + (b.y - floor) * u
      y -= 4 * rise * u * (1 - u)
    } else y -= 4 * Math.min(185, 75 + Math.abs(dx) * 0.14) * t * (1 - t)
    angle = dir * t * 540
  } else if (kind === 'plane') {
    y -= wave * (75 + 40 * Math.cos(t * Math.PI))
    angle = -32 + 60 * t
  } else {
    y -= wave * 145
    x += Math.sin(2 * Math.PI * t) * Math.min(29, Math.abs(dx) * 0.1)
    angle = 13 * Math.sin(4 * Math.PI * t)
  }
  return { kind, x, y: Math.max(ceiling, y), angle, flip: kind === 'plane' && dir < 0 }
}

export class Relay {
  constructor(kind, players, now, journal) {
    this.kind = kind
    this.players = players
    this.turn = 0
    this.since = now
    this.passes = Math.max(6, players.length * 2)
    this.journal = journal
    // Only a player's free throw can hit scenery. A normal pass must always
    // arrive at the receiving hand, including when a window is moving.
    const room = players[0].body.area.objects || []
    this.edges = room
      .filter((o) =>
        kind === 'ball' ? ['spring', 'floor'].includes(o.kind) : kind === 'plane' && o.kind === 'box',
      )
      .map((o) => ({
        kind: o.kind,
        min: o.x,
        max: o.x + o.width,
        y: o.y + (o.kind === 'spring' ? o.height * 0.52 - 18 : o.kind === 'box' ? o.height * 0.32 : -18),
      }))
  }
  // Ledges use the pet window's top-left coordinates. Project only the
  // exposed spans into ball-centre coordinates when the desktop changes.
  surfaces() {
    const body = this.players[0].body
    if (this.kind !== 'ball' || !body.windows?.length) return this.edges
    if (this.windows !== body.windows) {
      this.windows = body.windows
      this.combined = this.edges.slice()
      for (const edge of body.windows) {
        if (edge.kind !== 'roof') continue
        this.combined.push({
          kind: 'roof',
          min: edge.min + body.b.width / 2,
          max: edge.max + body.b.width / 2,
          y: edge.y + edge.clearance - 18,
        })
      }
    }
    return this.combined
  }
  gesture(kind, point, now) {
    if (kind === 'start') this.thrown = { held: true, start: now, last: now, samples: [] }
    const m = this.thrown
    if (!m?.held) return
    m.samples.push({ ...point, t: now })
    if (m.samples.length > 18) m.samples.shift()
    Object.assign(this.object, point)
    if (kind === 'end') {
      const { vx, vy } = release(m.samples, now)
      const lift = Math.min(490, (now - m.start) * 0.45)
      Object.assign(m, {
        held: false,
        last: now,
        start: now,
        vx: vx || 140,
        vy: vy * 0.52 - (this.kind === 'ball' ? lift : 95),
      })
    }
  }
  advance(now) {
    if (this.thrown) {
      chase(this, now)
      return true
    }
    const { players, turn, kind } = this
    if (turn >= this.passes) return false
    const from = players[turn % players.length],
      to = players[(turn + 1) % players.length]
    const side = players.length === 1 ? (turn % 2 ? -1 : 1) : Math.sign(to.body.b.x - from.body.b.x)
    const a = hand(from.body, side, kind),
      b = hand(to.body, -side, kind)
    // Walk the caught toy across the body before throwing it from the other side.
    if (this.caught && now - this.since < 540) {
      const u = (now - this.since) / 540
      a.x = this.caught.x + (a.x - this.caught.x) * u
      a.y = this.caught.y + (a.y - this.caught.y) * u
    } else if (turn && now - this.since < 540) {
      const previous = players[(turn - 1) % players.length]
      const caught = hand(
        from.body,
        players.length === 1 ? side : Math.sign(previous.body.b.x - from.body.b.x),
        kind,
      )
      const u = (now - this.since) / 540
      a.x = caught.x + (a.x - caught.x) * u
      a.y -= Math.sin(Math.PI * u) * 12
    }
    const area = from.body.area
    const duration = { ball: 920, plane: 1550, balloon: 2200 }[kind] + Math.abs(a.x - b.x) * 0.75
    const t = Math.min(1, Math.max(0, (now - this.since - 540) / duration))
    this.object = flight(kind, a, b, t, area.y + area.height - 24, area.y + 25, turn % 2 === 1)
    const [send, receive, watch] = poses[kind]
    for (const m of players) {
      const catchIt = m === to && t > 0.52
      const id = catchIt ? receive : m === from ? send : watch
      const text = m === from && turn === 0 && players.length > 1 ? '接好啦！' : ''
      m.duet = { id, text, pair: true }
    }
    if (t === 1) {
      this.caught = null
      this.turn++
      this.since = now
    }
    return true
  }
}

// Human throws briefly replace the assisted relay. Return the toy at the catch point.
function chase(relay, now) {
  const { object: o, thrown: m, kind, players } = relay
  const { area } = players[0].body
  const dt = Math.min(0.05, (now - m.last) / 1000)
  m.last = now
  if (m.posted) {
    if (now < m.posted) return
    relay.caught = { x: o.x, y: o.y }
    relay.since = now
    relay.thrown = null
    return
  }
  if (!m.held) {
    const oldX = o.x,
      oldY = o.y
    m.vy += { ball: 1300, plane: 125, balloon: -40 }[kind] * dt
    o.x += m.vx * dt
    o.y += m.vy * dt
    if (o.x < area.x + 24 || o.x > area.x + area.width - 24) {
      m.vx *= -0.68
      o.x = Math.max(area.x + 24, Math.min(area.x + area.width - 24, o.x))
    }
    if (o.y < area.y + 24) {
      o.y = area.y + 24
      m.vy = Math.abs(m.vy) * 0.4
    }
    const floor = area.y + area.height - 24
    const hit = o.y > oldY && crossing(relay.surfaces(), oldX, oldY, o)
    if (hit && hit.y < floor && hit.y > area.y + 24) {
      o.y = hit.y
      if (hit.kind === 'box') {
        m.posted = now + 1350
        o.angle = 10
        for (const a of players) {
          a.body.motion = null
          a.duet = { id: 'emo_awe', text: a === players[0] ? '投进啦！' : '', pair: true }
        }
        relay.journal?.add(now, players, '精准投递', '你把纸飞机送进了纸箱。', 'life_post_letter')
        return
      }
      const spring = hit.kind === 'spring'
      m.vy = m.vy > 90 ? -Math.min(820, m.vy * (spring ? 0.88 : 0.55)) : 0
      m.vx *= 0.93
      if (spring && !m.bounced && m.vy < 0) {
        m.bounced = true
        relay.journal?.add(
          now,
          players,
          '蹦床传球',
          '你扔的球借着蹦床又弹了起来。',
          'sport_goalie_dive',
          'rebound',
        )
      }
    } else if (o.y > floor) {
      o.y = floor
      m.vy = kind === 'ball' ? -Math.abs(m.vy) * 0.61 : 0
      m.vx *= 0.86
    }
    o.flip = kind === 'plane' && m.vx < 0
    o.angle =
      kind === 'ball'
        ? o.angle + m.vx * dt * 2
        : kind === 'plane'
          ? Math.atan2(m.vy, Math.abs(m.vx) + 1) * 38
          : Math.sin(now / 300) * 18
    if (kind === 'balloon') m.vx *= Math.exp(-1.5 * dt)
  }
  const distance = (a) => Math.abs(o.x - a.body.b.x - a.body.b.width / 2)
  const closest = players.reduce((a, b) => (distance(a) <= distance(b) ? a : b))
  for (const a of players) {
    const body = a.body,
      b = body.b
    if (a !== closest) {
      body.motion = null
      a.duet = { id: 'sport_pom_poms', text: '', pair: true }
      continue
    }
    const dx = distance(a)
    if (dx > 32 && a.life.prefs.roam && !a.life.prefs.mini) body.walk(o.x - b.width / 2, 285)
    else body.motion = null
    const height = b.y + 64 + (b.height - 64) * 0.62 - o.y
    const lift =
      dx < 68 && height > 10
        ? Math.round(Math.max(0, Math.sin((now - m.start) / 210)) * Math.min(54, height))
        : 0
    a.duet = {
      id: lift ? 'emo_happy_skip' : body.motion ? 'roam' : poses[kind][1],
      lift,
      text: '',
      pair: true,
    }
    if (
      !m.held &&
      now - m.start > 320 &&
      ((dx < 52 && Math.abs(height - lift) < 75) || now - m.start > 5500)
    ) {
      body.motion = null
      relay.turn = players.indexOf(a)
      relay.since = now
      relay.thrown = null
      relay.caught = { x: o.x, y: o.y }
    }
  }
}
