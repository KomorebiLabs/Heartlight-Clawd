import { furniture, grow } from './room.mjs'
import { clamp } from './geometry.mjs'

// [first action, second action, optional guest actions, shared memory].
// Both visitors share one clock. Only the settled outcome changes their friendship.
export const visits = {
  bed: ['emo_yawn', 'life_bed_sleep'],
  desk: ['dev_laptop_front', 'desk_typing', ['dev_docs_scroll', 'dev_rubber_duck'], '一起写代码'],
  couch: ['read_glasses', 'tea_talk', ['read_stack', 'tea_sip'], '沙发读书会'],
  kitchen: ['cook_pancake', 'life_toast_pop', ['life_wash_dishes', 'life_boba_straw'], '一起做早餐'],
  pot: ['life_water_plant', 'life_water_plant'],
  tower: ['sport_rope_climb', 'idle'],
  fire: ['sea_hot_cocoa', 'tea_sip', ['tea_sip', 'tea_talk'], '围炉聊天'],
  box: ['emo_mischief', 'emo_awe', ['emo_awe', 'emo_mischief'], '纸箱躲猫猫'],
  spring: ['emo_happy_skip', 'emo_jiayou', ['emo_jiayou', 'emo_happy_skip'], '轮流蹦高'],
  swing: ['emo_happy_skip', 'emo_high_five', ['emo_high_five', 'emo_happy_skip'], '轮流推秋千'],
}
const approach = 1800,
  turn = 8200
const swap = new Set(['swing', 'box', 'spring'])
const beside = new Set(['pot', 'kitchen', 'fire', 'desk'])
export function swingStart(actors, item) {
  const session = actors.find((a) => a.body.motion?.session?.obj.item === item)?.body.motion.session
  return session && session.start + approach
}
export function movingVisit(m, now) {
  const { obj, start } = m.session
  const t = now - start - approach
  return (
    t < 0 ||
    obj.kind === 'swing' ||
    obj.kind === 'spring' ||
    (obj.kind === 'box' && Math.abs(t - turn) < 800)
  )
}

function free(team, obj) {
  return !team.actors.some(
    ({ body }) =>
      body.seat?.item === obj.item ||
      body.support?.item === obj.item ||
      body.motion?.session?.obj.item === obj.item,
  )
}
function usable(area, o) {
  const cx = o.x + o.width / 2
  return (
    o.kind in furniture &&
    cx >= area.x &&
    cx <= area.x + area.width &&
    o.y >= area.y &&
    o.y < area.y + area.height &&
    !area.objects.some(
      (z) =>
        z.kind === 'avoid' &&
        o.x < z.x + z.width &&
        o.x + o.width > z.x &&
        o.y < z.y + z.height &&
        o.y + o.height > z.y,
    )
  )
}
function available(a, now, manual, fromWindow = false) {
  const { life, body } = a
  return (
    !a.duet &&
    !a.drag &&
    !life.prefs.plan &&
    !life.prefs.nap &&
    !life.asleep &&
    !life.sessions.size &&
    !body.motion &&
    !body.seat &&
    !body.parked &&
    (manual ||
      ((!body.support || fromWindow) &&
        !life.routine?.more &&
        !(life.reaction?.until > now) &&
        !(life.routine?.until > now)))
  )
}
function attraction(a, o, hour) {
  const { mind } = a.life,
    { m } = mind
  if ((o.kind === 'bed' && m.energy < 40) || (o.kind === 'kitchen' && m.hunger > 55)) return 12
  if (mind.habit.place === o.kind) return 6
  if (o.kind === 'fire' && (hour >= 18 || hour < 6)) return 5
  return 1 + Math.min(2, (m.visits[o.kind] || 0) / 5)
}
export function visit(a, team, now, requested) {
  const { area } = a.body,
    manual = requested !== undefined
  const fromWindow =
    !manual &&
    a.body.support &&
    a.body.support.kind !== 'platform' &&
    (team.prefs.explore || team.presence.state === 'play') &&
    now - a.perchedAt >= 12000 &&
    !(now < a.manualUntil)
  if (manual) {
    if (team.presence.calm || team.prefs.paused) return '请先切换到自由或玩耍模式。'
    if (!team.prefs.decor || !team.prefs.gravity || !team.prefs.roam || team.prefs.mini)
      return '请显示家具，开启重力和散步，退出迷你模式。'
    if (!available(a, now, true)) return '等它落稳、醒来或结束单独安排再试。'
  } else if (
    !area.objects ||
    !available(a, now, false, fromWindow) ||
    now < (a.visitAfter ??= fromWindow ? now : now + 15000 + a.id * 13000)
  )
    return
  let obj = area.objects?.[requested]
  if (manual) {
    if (!obj || !usable(area, obj)) return '请把家具放在活动区内，避开禁区。'
    if (!free(team, obj)) return '已经有伙伴在这里啦。'
  } else {
    const hour = new Date(now).getHours()
    const { b } = a.body
    const need = a.life.mind.need
    const destination = need === '休息' ? 'bed' : need === '餐点' ? 'kitchen' : null
    let best = -1
    for (const o of area.objects) {
      if (!usable(area, o) || !free(team, o)) continue
      if (destination && o.kind !== destination) continue
      if (
        fromWindow &&
        Math.hypot(o.x + o.width / 2 - b.x - b.width / 2, o.y + o.height / 2 - b.y - b.height) > 460
      )
        continue
      const value = attraction(a, o, hour) * (a.recentItem === o.item ? 0.1 : 1) + team.random()
      if (value > best) {
        best = value
        obj = o
      }
    }
    if (!obj) {
      a.visitAfter = now + (fromWindow ? 12000 : 60000)
      return
    }
  }
  const group = [a],
    friends = team.social.friends
  if (visits[obj.kind][2] && team.prefs.social && !(now < a.socialAfter)) {
    const guests = team.actors.filter(
      (b) =>
        b !== a &&
        !(now < b.socialAfter) &&
        !b.life.mind.need &&
        b.body.area.id === area.id &&
        available(b, now, false) &&
        friends.willing(a, b) &&
        friends.willing(b, a),
    )
    guests.sort((b, c) => friends.priority(a, c) - friends.priority(a, b))
    if (guests.length) group.push(guests[0])
  }
  const session = { obj, start: now, ids: group.map((m) => m.id) }
  for (const [role, member] of group.entries()) {
    member.recentItem = obj.item
    member.visitAfter = now + 60000 + team.random() * 60000
    member.body.free()
    member.body.motion = { type: 'visit', session, role, from: { ...member.body.b } }
    if (member.life.routine?.until > now) member.life.routine = null
    member.life.reaction = null
  }
}

function finish(team, group, session, now) {
  const kind = session.obj.kind
  const title = visits[kind][3]
  for (const a of group) {
    const { mind } = a.life
    mind.m.visits[kind] = (mind.m.visits[kind] || 0) + 1
    const mate = group.find((b) => b !== a)
    mind.remember(mate ? '和' + mate.life.prefs.name + ' · ' + title : furniture[kind], now)
    if (mate) mind.shift({ social: -22, mood: 5 })
    if (kind === 'bed') mind.shift({ energy: 25 })
    if (kind === 'kitchen') mind.shift({ hunger: -30 })
    if (kind === 'spring' || kind === 'swing') mind.shift({ energy: -8, boredom: -25 })
    if (kind === 'desk') mind.learn('scholar')
    a.life.next = now + 5000
    a.body.fall()
  }
  if (group.length === 2) team.social.friends.remember(group, 'visit', title)
  team.journal.activity(
    now,
    group,
    group.length === 2 ? title : furniture[kind],
    visits[kind][0],
    team.social.friends,
  )
  team.social.change++
}

// Resolve a cancellation or completion for the whole group before advancing
// individuals. A drag, a change of plan or removal cannot leave an orphan guest.
export function checkVisits(team, now, hidden) {
  for (const a of team.actors) {
    const m = a.body.motion
    if (m?.type !== 'visit') continue
    const s = m.session
    // Only a guest whose host disappeared needs to resolve the session itself.
    if (m.role && team.actors[s.ids[0]]?.body.motion?.session === s) continue
    const group = s.ids.map((id) => team.actors[id])
    if (
      hidden ||
      !team.prefs.roam ||
      (group.length > 1 && !team.prefs.social) ||
      group.some((b) => b?.body.motion?.session !== s || b.life.sessions.size || b.life.asleep)
    ) {
      for (const b of group) if (b?.body.motion?.session === s) b.body.fall()
    } else if (!m.role) {
      if (!s.used && now - s.start >= approach) {
        s.used = true
        const before = s.obj.item.stage
        if (grow(s.obj.item, now)) {
          team.social.change++
          if (before === 2) {
            team.journal.add(
              now,
              group,
              '花开了',
              '今天浇水后，小花盆终于开花啦。',
              'life_water_plant',
              'bloom',
            )
            team.ambient?.queue('bloom', group[0], now)
          }
        }
      }
      if (now - s.start >= approach + 2 * turn) finish(team, group, s, now)
    }
  }
}

function approachSpot(body, from, x, y, t) {
  const { b, area } = body
  const u = t * t * (3 - 2 * t)
  b.x = clamp(from.x + (x - from.x) * u, area.x, area.x + area.width - b.width)
  b.y = clamp(from.y + (y - from.y) * u - 120 * u * (1 - u), area.y, body.floor)
}
export function outing(body, now) {
  const {
    b,
    area,
    motion: { session: s, role, from },
  } = body
  const { obj: o } = s,
    { kind } = o,
    size = b.height - 64
  const elapsed = now - s.start,
    t = Math.max(0, elapsed - approach)
  const paired = s.ids.length === 2
  const half = t >= turn ? 1 : 0
  const exchange = paired && swap.has(kind)
  const side = o.x + o.width / 2 > area.x + area.width / 2 ? -1 : 1
  const gap = Math.max(size * 0.85, o.width * 0.58 + size * 0.35)
  const blend = exchange ? Math.min(1, Math.max(0, (t - turn + 600) / 1200)) : 0
  const offset = role ? 1 - blend : blend
  const active = offset < 0.5
  const [first, second, guest, title] = visits[kind]
  let id = role ? guest[half] : !paired && swap.has(kind) ? first : half ? second : first
  let x = o.x + o.width / 2 - b.width / 2 + side * gap * offset
  let y = o.y + o.height * 0.72 - b.height + size * 0.1
  if (beside.has(kind)) x += side * (role ? -gap * 2 : gap)
  if (kind === 'spring' && active) y -= o.height * 0.2
  if (kind === 'fire') y = o.y + o.height - b.height
  if (kind === 'tower') y = o.y - b.height + size * 0.1
  if (exchange) y -= (role ? 1 : 0) * 4 * blend * (1 - blend) * size * 0.82
  if (kind === 'spring' && active) {
    const u = (((t % turn) / turn) * 5) % 1
    y -= (1 - 2 * offset) * 4 * u * (1 - u) * Math.min(155, size * 1.3)
  }
  if (kind === 'swing' && active) {
    const arc = Math.sin((t * Math.PI) / 1050) * (1 - 2 * offset)
    x += arc * o.width * 0.22
    y -= arc * arc * o.height * 0.05
  }
  const walking = elapsed < approach
  approachSpot(body, from, x, y, Math.min(1, elapsed / approach))
  if (walking || (blend > 0 && blend < 1)) id = 'roam'
  return {
    id,
    activity: paired ? title : furniture[kind],
    text:
      !walking && kind === 'pot' && t < 4000
        ? '浇水啦。'
        : exchange && role && t > turn + 600 && t < turn + 3600
          ? '换我啦！'
          : '',
    conceal: kind === 'box' && active && !walking && t % 4000 < 3000,
  }
}

// Beds and personal desks stay reserved until the nap or assignment ends.
export function sit(a, team, state, now) {
  const { body, life } = a
  const { b, area } = body
  if (!area.objects || body.parked || a.drag || a.duet) return
  const kind =
    !team.prefs.roam || team.prefs.mini || !team.prefs.gravity
      ? null
      : life.asleep
        ? 'bed'
        : state === 'study' || life.prefs.plan === 'desk_typing'
          ? 'desk'
          : null
  if (body.seat && body.seat.kind !== kind) {
    body.seat = null
    body.fall()
  }
  if (!kind || body.motion || body.seat || now < a.manualUntil) return
  const obj = area.objects.find((o) => o.kind === kind && usable(area, o) && free(team, o))
  if (!obj) return
  body.free()
  body.seat = obj
  body.motion = { type: 'seat', from: { ...b }, start: now }
}
export function settle(body, now) {
  const { b, seat: o, motion: m } = body
  const t = Math.min(1, (now - m.start) / approach)
  approachSpot(body, m.from, o.x + o.width / 2 - b.width / 2, o.y + o.height * 0.72 - b.height, t)
  if (t === 1) body.motion = null
}
