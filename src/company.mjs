import { field, platforms, avoid } from './room.mjs'
import { visit, outing, checkVisits, sit, settle } from './visits.mjs'
import { exposed, explore, screenClimb, transit, collide } from './explore.mjs'
import {
  inputLedgeFor,
  inputCapacity,
  inputPerchSpot,
  createInputAnchor,
  projectRememberedInput,
} from './input-probe.mjs'
import { followLedge, windowPose } from './window-motion.mjs'
import { sampleDrag, dragTilt } from './pointer.mjs'
import { Ambient } from './ambient.mjs'
import { AgentTracker } from './agent-tracker.mjs'
import { personaJobText, personaLine, landingLine } from './persona.mjs'
import { Presence, quietViews } from './presence.mjs'
import { Life, menu } from './life.mjs'
import { Journal, localDay } from './journal.mjs'
import { Rotation } from './rotation.mjs'
import { gatherings } from './gatherings.mjs'
import { Social } from './social.mjs'
import { Body, ledgeFor, lane, release, landingSpot, yieldSpace } from './physics.mjs'
import { petBounds, anchor, clamp, fit } from './geometry.mjs'
import drag from '../vendor/drag.cjs'

export const counts = [1, 2, 3, 4, 5]
const styles = [
  ['Clawd', ''],
  ['栗子', 'party-hat'],
  ['团子', 'halo'],
  ['可可', 'wizard-hat'],
  ['布丁', 'cowboy-hat'],
]
const personal = [
  'name',
  'hat',
  'position',
  'bond',
  'met',
  'nap',
  'plan',
  'trait',
  'memory',
  'gifSet',
  'gifFlip',
  'persona',
  'gifScale',
  'gait',
]
const profile = (p) => Object.fromEntries(personal.map((k) => [k, p[k]]))
function rememberView(a) {
  const { id } = a.view
  if (a.lastShown === id) return
  a.lastShown = id
  if (a.life.items.has(id)) a.life.mind.seenAction(id)
}

function finishToss(a, now, placed, random = Math.random) {
  const gentle = a.toss === 'emo_relieved'
  const impact = a.peakImpact || 0
  const fx = placed
    ? null
    : impact >= 1320 || a.toss === 'dizzy'
      ? 'splat'
      : impact >= 820
        ? 'hero'
        : null
  const kind = fx || (gentle ? (placed ? 'placed' : 'soft') : 'dizzy')
  const text = landingLine(a.life.prefs, kind, random)
  a.life.show(a.toss, text, now, placed ? 3000 : fx ? 3600 : 3300)
  // A placement already has its own settling motion. Don't replay a tap jump.
  a.life.reaction.landing = true
  if (fx) a.life.reaction.landingFx = fx
  a.toss = null
  a.peakImpact = 0
}

const milestones = [
  [6, 'week', '相遇一周', '已经和你一起走过了七个日历日。', 'life_photo_polaroid'],
  [29, 'month', '一月朝夕', '不知不觉已经相伴满三十天啦。', 'sea_party_popper'],
  [99, 'hundred', '百日相伴', '一百个日日夜夜，谢谢你一直留着我们在桌角。', 'sea_sparkler_heart'],
]
const reunionPoses = ['emo_happy_skip', 'emo_high_five', 'emo_blow_kiss', 'emo_joy_burst']

function buildAnniversaries(met, earned) {
  return milestones
    .filter(([, key]) => !earned[key])
    .map(([days, key, title, text, art]) => {
      const date = new Date(met)
      date.setDate(date.getDate() + days)
      return { at: date.setHours(0, 0, 0, 0), key, title, text, art }
    })
}

// No Electron objects here. The same clock drives the real desktop and simulated tests.
export class Company {
  constructor(catalog, saved, areaAt, now, random = Math.random) {
    const { companions = [], friendships, journal, remaining, routes = {}, ...main } = saved
    if (!main.pace && main.size === 192) main.size = 112
    this.profiles = [main, ...companions]
    this.rotation = new Rotation(catalog, remaining, random, routes)
    this.actors = []
    this.random = random
    this.areaAt = (pos) => field(areaAt(pos), this.prefs)
    this.catalog = catalog
    this.journal = new Journal(journal)
    this.social = new Social(now, random, friendships, this.journal)
    this.ambient = new Ambient(now)
    this.agentTracker = new AgentTracker()
    this.presence = new Presence()
    this.last = now
    this.setCount(counts.includes(main.count) ? main.count : 2, now)
    this.anniversaries = buildAnniversaries(this.prefs.met, this.journal.data.stamps)
    this.workGreetDay = null
    this.lastBreakRemind = 0
    this.sessionStart = new Map()
  }
  get hasActiveCodingSession() {
    return this.actors.some((a) => a.life.sessions.size > 0)
  }
  get prefs() {
    return this.actors[0].life.prefs
  }
  snapshot() {
    for (const a of this.actors) {
      a.life.prefs.position = a.home ?? anchor(a.body.b)
      a.life.mind.m.seen = this.last
      this.profiles[a.id] = profile(a.life.prefs)
    }
    return {
      ...this.prefs,
      companions: this.profiles.slice(1),
      friendships: this.social.friends.records,
      journal: this.journal.data,
      remaining: [...this.rotation.left],
      routes: this.rotation.routes,
    }
  }
  setCount(n, now) {
    this.unpark()
    this.social.stop(now)
    if (this.actors.length) this.snapshot()
    this.pending = null
    this.actors.splice(n)
    this.count = n
    for (const id of Object.keys(this.rotation.routes)) if (+id >= n) delete this.rotation.routes[id]
    while (this.actors.length < n) {
      const id = this.actors.length
      const [name, hat] = styles[id]
      const life = new Life(
        this.catalog,
        { name, hat, ...this.profiles[id] },
        this.random,
        now,
        this.rotation,
      )
      life.member = id
      const a = { id, life }
      life.onStory = (beat, at) => this.journal.story(at, a, beat)
      this.actors.push(a)
      this.place(a, life.prefs.position)
      if (!life.prefs.nap && !life.prefs.focusEnd) {
        const longAbsent = life.mind.absent >= 3 * 86400000
        const pose = longAbsent
          ? id
            ? reunionPoses[(id - 1) % reunionPoses.length]
            : 'emo_lovestruck'
          : id
            ? 'emo_high_five'
            : 'emo_nihao'
        const greeting = longAbsent
          ? id === 0
            ? '好久不见，大家都在等你呢！'
            : id === 1
              ? '终于回来啦！'
              : ''
          : id
            ? ''
            : life.mind.absent > 86400000
              ? '好久不见，想你啦。'
              : life.prefs.owner + '，我来啦！'
        life.show(pose, greeting, now, (longAbsent ? 4600 : 3800) + id * 450)
        life.next = now + 6500 + id * 2200
      }
    }
    this.prefs.count = n
    this.sync()
    if (this.prefs.gravity) for (const a of this.actors) this.spread(a)
  }
  sync() {
    const p = this.prefs
    for (const { life } of this.actors.slice(1)) {
      for (const key of ['favorites', 'autoSleep', 'roam', 'mini', 'size', 'dark', 'pace', 'activityLevel'])
        life.prefs[key] = p[key]
    }
  }
  place(a, position) {
    const area = this.areaAt(position)
    const p = this.prefs
    const b = petBounds({ ...p, position }, area)
    if (!position) {
      const gap = Math.min(b.height - 64 + 8, Math.floor((b.x - area.x) / Math.max(1, this.count - 1)))
      b.x -= a.id * gap
      b.y = area.y + area.height - b.height
    }
    a.body = new Body(b, area)
    a.body.bars = platforms(a.body)
    this.updateLedges(a)
    avoid(a.body)
    a.drag = null
    a.life.routine = null
    if (p.gravity && position) a.body.fall()
  }
  layout(reset, now) {
    this.unpark()
    this.pending = null
    this.social.stop(now)
    for (const a of this.actors) this.place(a, reset ? null : anchor(a.body.b))
    if (this.prefs.gravity) for (const a of this.actors) this.spread(a)
    this.offered = null
  }
  // Corner seats are temporary. Never replace saved positions with a focus layout.
  unpark() {
    for (const a of this.actors)
      if (a.home) {
        const routine = a.life.routine
        this.place(a, a.home)
        if (routine?.theme) a.life.routine = routine
        a.home = null
      }
  }
  park() {
    const seats = new Map()
    for (const a of this.actors) {
      const { area, b } = a.body
      const key = area.x + ',' + area.y
      const i = seats.get(key) || 0
      seats.set(key, i + 1)
      if (a.drag || a.home) continue
      a.home = anchor(b)
      a.body.free()
      a.body.parked = true
      const shift = Math.floor(i / 2) * 93
      b.x = area.x + (i % 2 ? shift : area.width - b.width - shift)
      b.y = a.body.floor
    }
  }
  adjust(now, hidden) {
    const state = this.presence,
      p = this.prefs
    const previous = state.state
    const changed = state.update(p, now, this.fullscreen && !this.revealUntilExit)
    if (changed && ['study', 'night', 'focus'].includes(state.state))
      for (const a of this.actors) a.life.mind.work(now)
    if (changed && previous === 'play')
      for (const a of this.actors) {
        if (a.body.motion?.purpose === 'cursor') a.body.motion = null
      }
    if (changed && state.calm) {
      this.pending = null
      this.social.stop(now)
      for (const a of this.actors) {
        a.gripUntil = 0
        if (a.body.motion?.panic || ['visit', 'travel', 'climb', 'hop'].includes(a.body.motion?.type))
          a.body.fall()
        if (a.body.motion?.type === 'walk') a.body.motion = null
        if (!a.life.routine?.theme || !['pause', 'present'].includes(state.state)) a.life.routine = null
        a.life.reaction = null
      }
    }
    if (state.parked) {
      if (this.actors.some((a) => !a.home && !a.drag)) this.park()
    } else if (changed) this.unpark()
    if (hidden || !changed) return
    if (
      ['study', 'read'].includes(previous) &&
      ['free', 'away'].includes(state.state) &&
      (this.actors.length === 1 || state.state === 'free' || previous === 'read')
    ) {
      const lead = this.actors[0].life
      if (!lead.prefs.nap && !lead.prefs.plan) lead.show('stretch_tall', '收工，伸伸腰！', now, 6000)
    }
    if (state.state === 'away') {
      this.partyAt = now
      if (previous === 'read' || previous === 'study') {
        for (const a of this.actors)
          if (!a.life.prefs.plan && !a.life.prefs.nap && !a.life.sessions.size)
            a.life.mind.remember('一起收工', now)
      }
    }
    if (state.state === 'study' && !p.quiet && !p.focusEnd) {
      const lead = this.actors[0]?.life
      const day = localDay(now)
      if (
        lead &&
        !lead.prefs.nap &&
        !lead.prefs.plan &&
        !lead.sessions.size &&
        this.workGreetDay !== day &&
        lead.mind.usualWorkHour() === new Date(now).getHours()
      ) {
        this.workGreetDay = day
        lead.show('code_coffee', '到你平时开工的时间啦，热咖啡准备好咯。', now, 4800)
      }
    }
    if (state.state === 'welcome') {
      const host = this.actors.find((a) => !a.drag && !a.life.prefs.nap && !a.life.sessions.size)
      if (host && !this.social.pair) host.life.show('emo_nihao', '欢迎回来！', now, 4200)
    }
  }
  awardStamp(key, actor, title, text, art, now) {
    if (!key || this.journal.data.stamps[key]) return
    this.journal.unlock(key, now)
  }
  syncBloat(now) {
    for (const a of this.actors) {
      a.bloat = this.agentTracker.bloatFor(a.life.sessions.keys(), now)
    }
  }
  applyTrackerEvents(target, events, now) {
    if (!target || !events?.length) return
    const p = this.prefs
    if (target.life.prefs.nap || p.focusEnd) return
    const isSneki = target.life.prefs.persona === 'sneki'
    for (const ev of events) {
      if (ev.kind === 'bloatWarn' && p.contextBloat !== false) {
        const text = isSneki
          ? '嘶～上下文吃得好撑，该 /compact 瘦身啦！'
          : '上下文快吃撑啦…要不要 /compact 一下？'
        target.life.show('emo_dizzy', text, now, 4200)
      } else if (ev.kind === 'compactRelief' && p.contextBloat !== false) {
        const text = isSneki
          ? '嘶～轻装上阵，瘦回雷蛇流线型！'
          : '呼～压缩完瘦回苗条身材啦！'
        target.life.show('emo_relieved', text, now, 4200)
        this.awardStamp('compact', target, '轻装上阵', '通过 /compact 释放上下文，瞬间变回苗条身材！', 'emo_relieved', now)
      } else if (ev.kind === 'longDone' && p.longTaskBubble !== false) {
        target.life.show('code_passed', ev.summary, now, 8500)
        target.cue = { kind: 'done', at: now }
      }
    }
  }
  // Route concurrent coding-agent sessions across awake pets so multiple agents
  // and subagents work in parallel, while keeping single-session behavior on actors[0].
  signal(session, state, now, meta = {}) {
    if (!this.actors.length) return null
    const trackerEvents =
      state === 'subagent_stop' ? [] : this.agentTracker.record(session, state, now, meta)
    const finish = (target, ownerForEvents = target) => {
      this.applyTrackerEvents(ownerForEvents, trackerEvents, now)
      this.syncBloat(now)
      return target
    }
    const pickPet = (exclude) => {
      const awake = this.actors.filter((a) => a !== exclude && !a.life.prefs.nap && !a.life.asleep)
      const fallback = this.actors.filter((a) => a !== exclude)
      const pool = awake.length ? awake : fallback.length ? fallback : this.actors
      let chosen = pool[0]
      for (const a of pool) if (a.life.sessions.size < chosen.life.sessions.size) chosen = a
      return chosen
    }
    if (state === 'subagent_start') {
      this.journal.recordVibe(now, { subagents: 1 })
      const owner = this.actors.find((a) => a.life.sessions.has(session)) || pickPet()
      this.awardStamp('subagent', owner, '空降小分队', '召唤子代理伙伴并肩排查代码！', 'code_terminal', now)
      owner.life.event(session, 'subagent', now)
      if (this.actors.length > 1) {
        const subKey = 'sub:' + (meta.subagent || session)
        const helper = this.actors.find((a) => a.life.sessions.has(subKey)) || pickPet(owner)
        helper.life.event(subKey, 'search', now)
        return finish(helper, owner)
      }
      return finish(owner)
    }
    if (state === 'subagent_stop') {
      const subKey = 'sub:' + (meta.subagent || session)
      const helper = this.actors.find((a) => a.life.sessions.has(subKey))
      if (helper) {
        helper.life.event(subKey, 'end', now)
        if (!helper.life.sessions.size && !helper.life.prefs.nap)
          helper.life.show('code_lgtm', personaJobText(helper.life.prefs, 'subdone', '查完啦！'), now, 4200)
      }
      const owner = this.actors.find((a) => a.life.sessions.has(session))
      if (owner) owner.life.event(session, 'think', now)
      return finish(helper || owner || null, owner)
    }
    const existing = this.actors.find((a) => a.life.sessions.has(session))
    const trackError = () => {
      this.journal.recordVibe(now, { errors: 1 })
      const recent = this.recentErrors || []
      const windowErrors = recent.filter((t) => now - t < 10 * 60000)
      windowErrors.push(now)
      this.recentErrors = windowErrors
      if (windowErrors.length >= 2 && now - (this.lastDebugCareAt || 0) > 15 * 60000) {
        this.lastDebugCareAt = now
        this.pendingDebugCare = now
      }
    }
    if (existing) {
      if (state === 'end') {
        existing.life.event(session, 'end', now)
        this.sessionStart.delete(session)
        if (!existing.life.sessions.size && !existing.life.prefs.nap && !this.prefs.focusEnd)
          existing.life.show('code_bye', personaJobText(existing.life.prefs, 'bye', '收工，拜拜～'), now, 4500)
        return finish(existing)
      }
      existing.life.event(session, state, now)
      if (state === 'think' && existing.body.support?.kind === 'input' && !existing.body.motion && !existing.drag) {
        existing.body.jump(existing.body.support, existing.body.b.x, now)
        existing.body.motion.duration = 340
      } else if (
        state === 'permission' &&
        existing.inputLedge &&
        existing.body.support?.id !== existing.inputLedge.id &&
        !existing.body.motion &&
        !existing.drag &&
        this.prefs.gravity &&
        this.prefs.roam &&
        !this.prefs.mini
      ) {
        const spot = landingSpot(existing, this.actors, existing.inputLedge, existing.inputLedge.max, existing.inputLedge.y)
        if (spot !== undefined) existing.body.jump(existing.inputLedge, spot, now)
      }
      if (state === 'permission' || state === 'done') existing.cue = { kind: state, at: now }
      if (state === 'error' || state === 'limit') trackError()
      if (state === 'done') {
        this.recentErrors = []
        const started = this.sessionStart.get(session)
        const mins = started ? Math.min(15, Math.max(1, Math.round((now - started) / 60000))) : 1
        this.journal.recordVibe(now, { tasks: 1, minutes: mins })
        this.awardStamp('vibe', existing, '代码拍档', '和 Claude Code 并肩完成了一轮编码任务！', 'code_passed', now)
        if (started && now - started >= 5 * 60000) {
          this.journal.add(now, [existing], '并肩编程', '一起敲代码、查资料，顺利收工啦。', 'code_passed')
        }
        this.sessionStart.set(session, now)
      }
      return finish(existing)
    }
    if (state === 'end') return finish(null)
    const chosen = pickPet()
    if (!this.sessionStart.has(session)) this.sessionStart.set(session, now)
    chosen.life.event(session, state, now)
    if (state === 'permission' || state === 'done') chosen.cue = { kind: state, at: now }
    if (state === 'error' || state === 'limit') trackError()
    if (state === 'done') {
      this.journal.recordVibe(now, { tasks: 1, minutes: 1 })
      this.awardStamp('vibe', chosen, '代码拍档', '和 Claude Code 并肩完成了一轮编码任务！', 'code_passed', now)
    }
    return finish(chosen)
  }
  assign(a, plan, now) {
    if (a.duet) this.social.stop(now)
    this.pending = null
    const { life, body } = a
    if (body.motion?.type === 'walk') body.motion = null
    if (body.motion?.type === 'visit') body.fall()
    const interest = { read_glasses: 'shy', idle: 'lazy', desk_typing: 'scholar', code_coffee: 'foodie' }[
      plan
    ]
    if (interest && life.prefs.plan !== plan) life.mind.learn(interest)
    life.prefs.plan = plan
    life.prefs.nap = false
    life.routine = life.reaction = null
    if (plan) delete this.rotation.routes[a.id]
    life.next = now + 3000
  }
  activity(a, kind, now) {
    const p = this.prefs
    if (kind === 'stop') {
      this.pending = null
      this.social.stop(now)
      return
    }
    if (
      this.presence.parked ||
      p.paused ||
      (this.presence.calm && (p.mode !== 'auto' || p.calendar.length))
    )
      return '先结束专注或切换到自由生活。'
    this.pending = null
    this.social.stop(now)
    if (kind === 'queue' && (!p.roam || p.mini)) return '请开启散步并退出迷你模式。'
    if (!this.social.gather(kind, this.actors, p, now, a, true)) {
      if (Object.hasOwn(gatherings, kind) && this.descend(now, a)) {
        this.pending = { a, kind, until: now + 3000 }
        this.presence.playUntil = now + 30000
        return
      }
      return '叫醒伙伴，等大家在同一屏落稳再试。'
    }
    this.presence.playUntil = now + 30000
  }
  climbEdge(a, now) {
    const p = this.prefs
    if (this.presence.calm || p.paused || p.focusEnd) return '先结束专注或切换到自由生活。'
    if (!p.gravity || !p.roam || p.mini) return '请先开启重力、散步并退出迷你模式。'
    if (a.duet) this.social.stop(now)
    this.pending = null
    a.life.prefs.nap = false
    a.life.reaction = null
    if (a.body.motion?.type === 'walk') a.body.motion = null
    const ok = screenClimb(this, now, { force: true, actor: a })
    if (!ok) return '等它落稳再爬屏幕吧。'
    this.awardStamp('climb', a, '飞檐走壁', '手脚并用爬上屏幕边缘俯瞰桌面！', 'sport_rope_climb', now)
    this.presence.playUntil = Math.max(this.presence.playUntil || 0, now + 18000)
  }
  interact(a, name, value, now) {
    if (name === 'invite' && Number.isInteger(value)) {
      if (this.presence.calm || this.prefs.paused) return '请先切换到自由生活。'
      const target = this.actors[value]
      if (!target || target === a || !this.social.invite(this.actors, this.prefs, now, a, target))
        return '请让两只都醒着，在同一屏的同一层落稳。'
      this.pending = null
      return
    }
    this.pending = null
    if (a.duet || name === 'focus' || name === 'invite') this.social.stop(now)
    if (a.body.motion?.type === 'walk') a.body.motion = null
    if (['visit', 'hop', 'climb'].includes(a.body.motion?.type)) a.body.fall()
    if (name === 'invite') {
      if (this.presence.calm) return '请先切换到自由生活。'
      if (this.social.invite(this.actors, this.prefs, now, a)) return
      if (this.descend(now, a)) {
        this.pending = { a, until: now + 3000 }
        return
      }
      if (this.actors.length > 1) {
        a.life.show('emo_nihao', '一会儿再一起玩。', now, 2400)
        return
      }
      name = 'surprise'
    }
    const result = a.life.interact(name, value, now)
    if (name === 'feed') {
      const snack = a.life.reaction.id
      this.journal.add(now, [a], '尝了' + menu[snack], a.life.reaction.text, snack, 'snack')
      if (!this.presence.calm) this.social.smellSnack(this.actors, this.prefs, now, a)
    }
    if (name === 'stroke')
      this.journal.add(now, [a], '摸摸头', '被你摸得冒出了小爱心。', 'emo_lovestruck', 'love')
    if (name === 'chat')
      this.awardStamp('chat', a, '悄悄话', '在小屋里聊了一会儿暖心悄悄话。', 'tea_talk', now)
    if (name === 'hat' && a.life.prefs.hat)
      this.awardStamp('hat', a, '换装达人', '试戴了新穿戴，在桌角臭美了好一会儿。', 'emo_happy_skip', now)
    if (name === 'win')
      this.awardStamp('arcade', a, '海湾冠军', '在游乐厅打破了全新最高分纪录！', 'sea_party_popper', now)
    if (!this.presence.calm && (name === 'tap' || name === 'stroke')) {
      if (now < a.waitForPat) {
        a.waitForPat = 0
        a.life.show('emo_lovestruck', personaLine(a.life.prefs, 'jealous', '嘿嘿，也有我的份。'), now, 3800)
        a.life.reaction.hearts = true
      } else if (name === 'stroke' || a.life.taps === 3)
        this.social.attention(this.actors, this.prefs, now, a)
    }
    if (a.life.prefs.nap) delete this.rotation.routes[a.id]
    return result
  }
  gesture(a, kind, cursor, now, grip) {
    const body = a.body
    if (kind === 'cancel') {
      if (a.drag) {
        a.drag = a.toss = null
        if (this.prefs.gravity) body.fall()
      }
      return
    }
    if (kind === 'start') {
      this.pending = null
      a.skipLedge = 0
      a.gripUntil = 0
      a.toss = null
      a.peakImpact = 0
      if (a.duet) this.social.stop(now)
      a.hugUntil = 0
      body.seat = null
      a.life.routine = null
      body.free()
      if (a.home) {
        a.home = null
        body.parked = false
        this.updateLedges(a)
      }
      const b = body.b
      const size = b.height - 64
      const origin = grip
        ? { x: b.x + b.width / 2 + (grip.x - 0.5) * size, y: b.y + 64 + grip.y * size }
        : cursor
      a.drag = {
        grip,
        snapshot: drag.createDragSnapshot(origin, b, b),
        samples: [{ ...cursor, t: now }],
      }
      this.ambient.queue('grab', a, now)
    }
    if (a.drag) {
      const area = body.area
      if (
        cursor.x < area.x ||
        cursor.x >= area.x + area.width ||
        cursor.y < area.y ||
        cursor.y >= area.y + area.height
      ) {
        const next = this.areaAt({ cx: cursor.x, bottom: cursor.y + 1 })
        if (next.id !== area.id || next.x !== area.x || next.y !== area.y) {
          body.area = next
          body.bars = platforms(body)
          this.updateLedges(a)
        }
      }
      body.b = drag.computeAnchoredDragBounds(a.drag.snapshot, cursor, (...args) => fit(body.area, ...args))
      if (kind === 'start') return
      const samples = a.drag.samples
      if (kind === 'move') {
        sampleDrag(a.drag, cursor, now)
        if (a.view?.id === 'drag') {
          const lean = dragTilt(a.drag, now)
          if ((a.view.lean || 0) !== lean) a.view = { ...a.view, lean }
        }
      } else {
        const last = samples.at(-1)
        if (now - last.t <= 80 && (cursor.x !== last.x || cursor.y !== last.y))
          samples.push({ ...cursor, t: now })
        const { vx, vy } = release(samples, now)
        a.toss = a.drag.shaken ? 'dizzy' : Math.hypot(vx, vy) > 750 ? 'emo_dizzy' : 'emo_relieved'
        a.drag = null
        a.manualUntil = now + 12000
        if (this.prefs.gravity) body.drop(vx, vy, now)
        if (body.support) a.perchedAt = now
        if (!body.motion) {
          if (this.prefs.gravity) this.spread(a)
          finishToss(a, now, true, this.random)
        }
      }
    }
  }
  updateLedges(a) {
    const active = this.prefs.perch && !a.body.parked && this.prefs.gravity
    const winLedges = active && this.windows ? exposed(this.windows, a.body) : []
    const canInput =
      this.prefs.inputPerch !== 'off' && !a.body.parked && this.prefs.gravity && !!this.inputRect
    a.inputLedge = canInput ? inputLedgeFor(this.inputRect, a.body.area, a.body.b) : null
    a.ledges = a.inputLedge ? [a.inputLedge, ...winLedges] : winLedges
    a.body.windows = a.ledges
    a.ledge = a.ledges[0]
  }
  setInputRect(rect, now, options = {}) {
    if (options.clearAnchor || this.prefs.inputPerch === 'off') {
      this.inputAnchor = null
      this.pendingAnchorRect = null
      rect = null
    } else if (rect) {
      const host = this.windows?.find((w) => w && String(w.id) === String(rect.winId))
      if (host) {
        this.inputAnchor = createInputAnchor(rect, host)
        this.pendingAnchorRect = null
      } else {
        this.pendingAnchorRect = rect
      }
    } else if (this.inputAnchor) {
      if (this.windows?.length) {
        const projected = projectRememberedInput(this.inputAnchor, this.windows)
        if (projected) {
          rect = projected
        } else {
          this.inputAnchor = null
          this.pendingAnchorRect = null
        }
      } else if (this.inputRect) {
        // Windows list not sampled yet; keep current rect until visibility confirms otherwise.
        rect = { ...this.inputRect, remembered: true }
      }
    }
    const key = rect ? [rect.winId, rect.app, rect.x, rect.y, rect.width, rect.height, !!rect.framed].join(',') : ''
    if (this.inputKey === key) return
    const prevWinId = this.inputRect?.winId
    this.inputKey = key
    this.inputRect = rect || null
    this.inputStable = now
    if (!rect || rect.winId !== prevWinId) this.offeredInput = new Set()
    for (const a of this.actors) {
      const prev = a.body.support
      this.updateLedges(a)
      if (prev?.kind === 'input') {
        const next = a.inputLedge && a.inputLedge.id === prev.id ? a.inputLedge : null
        const prevY = a.body.b.y
        a.body.follow(next)
        if (next) {
          const dy = next.y - prevY
          // Smooth visual glide when the input box itself grows or shrinks during multi-line typing.
          if (Math.abs(dy) >= 3 && Math.abs(dy) <= 160) {
            a.inputLift = clamp((a.inputLift || 0) + dy, -140, 140)
          }
        } else {
          a.inputLift = 0
        }
      }
    }
  }
  // An active window is offered once after it settles. Changing focus does not
  // continuously drag the whole group across the user's work.
  surface(rect, now, others = [], status, scannedAt = now) {
    const previousSample = this.surfaceAt ?? now
    const previousScan = this.scannedAt ?? previousSample
    const prevRect = this.rect
    const previousWindow = prevRect?.id
    this.surfaceAt = now
    this.scannedAt = scannedAt
    this.rect = rect
    const sample = rect && [rect.id, rect.x, rect.y, rect.width, rect.height, rect.maximized].join()
    if (sample !== this.sample) {
      this.sample = sample
      this.stable = now
    }
    // Keep any input-box perch locked 1:1 with its host window during 60 Hz drags
    // instead of waiting for the next UIA poll.
    if (
      rect &&
      prevRect &&
      rect.id === previousWindow &&
      this.inputRect &&
      this.inputRect.winId === rect.id &&
      rect.width === prevRect.width &&
      rect.height === prevRect.height
    ) {
      const dx = rect.x - prevRect.x
      const dy = rect.y - prevRect.y
      if (dx || dy) {
        this.inputRect = { ...this.inputRect, x: this.inputRect.x + dx, y: this.inputRect.y + dy }
        this.inputKey = [
          this.inputRect.winId,
          this.inputRect.app,
          this.inputRect.x,
          this.inputRect.y,
          this.inputRect.width,
          this.inputRect.height,
        ].join(',')
      }
    }
    const windows = rect ? [rect, ...others.filter((o) => o.id !== rect.id)] : others
    if (this.pendingAnchorRect && windows.length) {
      const host = windows.find((w) => w && String(w.id) === String(this.pendingAnchorRect.winId))
      if (host) {
        this.inputAnchor = createInputAnchor(this.pendingAnchorRect, host)
        this.pendingAnchorRect = null
      }
    }
    if (this.inputAnchor && this.prefs.inputPerch !== 'off') {
      const projected = projectRememberedInput(this.inputAnchor, windows)
      if (!projected) {
        this.inputAnchor = null
        this.pendingAnchorRect = null
        this.inputRect = null
        this.inputKey = ''
        this.offeredInput = new Set()
      } else {
        const nextRect = { ...projected, remembered: this.inputRect ? !!this.inputRect.remembered : true }
        this.inputRect = nextRect
        this.inputKey = [
          nextRect.winId,
          nextRect.app,
          nextRect.x,
          nextRect.y,
          nextRect.width,
          nextRect.height,
          !!nextRect.framed,
        ].join(',')
      }
    }
    const key = JSON.stringify(windows)
    if (this.windowKey === key) return
    this.windowKey = key
    this.windows = windows
    for (const a of this.actors) {
      this.updateLedges(a)
      // A cached background window can be much older than the foreground sample.
      const sampled =
        a.body.support?.id === previousWindow || a.body.support?.kind === 'input'
          ? previousSample
          : previousScan
      followLedge(this, a, now, sampled, status)
    }
    if (!rect) this.offered = null
  }
  offer(now) {
    const p = this.prefs
    // Priority 1: Perch on a focused Claude / chat input box border with smart capacity & alignment.
    if (
      this.inputRect &&
      p.inputPerch !== 'off' &&
      p.gravity &&
      p.roam &&
      !p.mini &&
      !p.focusEnd &&
      now - (this.inputStable || 0) >= 420
    ) {
      const perchedCount = this.actors.filter(
        (m) => m.body.support?.kind === 'input' || (m.body.motion?.type === 'hop' && m.body.motion.kind === 'input'),
      ).length
      const sampleActor = this.actors.find((m) => m.inputLedge)
      const spriteSize = sampleActor ? sampleActor.body.b.height - 64 : 112
      const maxOnInput = sampleActor
        ? inputCapacity(sampleActor.inputLedge, spriteSize, this.actors.length)
        : 0
      if (perchedCount < maxOnInput) {
        if (!(this.offeredInput instanceof Set)) this.offeredInput = new Set()
        const align = p.inputPerchAlign || 'sides'
        for (const a of this.actors) {
          const { body, life, inputLedge } = a
          if (
            !inputLedge ||
            body.support?.id === inputLedge.id ||
            body.seat ||
            a.drag ||
            a.duet ||
            body.motion ||
            life.prefs.nap ||
            life.prefs.plan ||
            life.asleep ||
            now < a.manualUntil
          )
            continue
          const prefX = inputPerchSpot(inputLedge, perchedCount, align, body.b.height - 64)
          const x = landingSpot(a, this.actors, inputLedge, prefX, inputLedge.y)
          if (x === undefined) continue
          const inputOfferKey = inputLedge.id + ':' + a.id
          if (this.offeredInput.has(inputOfferKey)) continue
          this.offeredInput.add(inputOfferKey)
          life.routine = null
          body.jump(inputLedge, x, now)
          return
        }
      }
    }
    if (
      !this.rect ||
      !p.gravity ||
      !p.perch ||
      !p.roam ||
      p.mini ||
      p.focusEnd ||
      now - this.stable < 950 ||
      now < this.retry
    )
      return
    for (const a of this.actors) {
      const { body, life, ledge } = a
      if (!ledge || body.seat || (life.routine?.theme && life.routine.until > now)) continue
      const key = ledge.id + ':' + ledge.kind
      if (this.offered === key) return
      if (
        a.drag ||
        a.duet ||
        body.motion ||
        life.prefs.nap ||
        life.prefs.plan ||
        life.asleep ||
        life.sessions.size ||
        life.reaction?.until > now ||
        now < a.manualUntil
      )
        continue
      const mid = (ledge.min + ledge.max) / 2
      const x = landingSpot(a, this.actors, ledge, body.b.x > mid ? ledge.max : ledge.min, ledge.y)
      if (x === undefined) continue
      this.offered = key
      this.retry = now + 10000
      life.routine = null
      body.jump(ledge, x, now)
      return
    }
  }
  // If two pets land at the same spot, make room on their shared surface.
  spread(a) {
    const body = a.body
    body.b.x = landingSpot(a, this.actors, body.range, body.b.x, body.b.y) ?? body.b.x
  }
  descend(now, host = null) {
    if (!this.prefs.gravity || this.actors.length < 2 || this.prefs.focusEnd) return false
    const a = this.actors.find(
      (a) =>
        a.body.support &&
        a.body.b.y < a.body.floor - 24 &&
        (host || !a.life.routine?.theme || a.life.routine.until <= now) &&
        !a.drag &&
        !a.life.asleep &&
        (host || !a.life.prefs.plan) &&
        !a.life.sessions.size &&
        (host || now - a.perchedAt > 20000),
    )
    if (!a) return false
    const mate = this.actors.find(
      (m) =>
        m !== a &&
        (!host || host === a || host === m) &&
        !m.drag &&
        !m.life.asleep &&
        !m.life.sessions.size &&
        m.body.area.x === a.body.area.x &&
        m.body.area.y === a.body.area.y &&
        m.body.b.y === m.body.floor,
    )
    if (!mate) return false
    a.skipLedge = now + 1600
    a.body.fall(0, -160)
    this.social.next = now + 2700
    return true
  }
  walk(a) {
    let { min, max } = lane(
      a.body,
      this.actors.map((a) => a.body),
    )
    if (a.ledge?.kind === 'fullscreen') {
      const edge = a.body.area.x,
        span = a.body.area.width - a.body.b.width
      if (a.body.b.x < edge + span * 0.5) max = Math.min(max, edge + span * 0.24)
      else min = Math.max(min, edge + span * 0.76)
      if (min > max) {
        a.life.routine = null
        return
      }
    }
    const { x } = a.body.b
    const trait = a.life.mind.trait
    const friend =
      this.prefs.social &&
      !(this.last < a.socialAfter) &&
      (trait === 'clingy' || a.life.mind.m.social > 60) &&
      this.social.friends.companion(a, this.actors)
    const seek =
      friend &&
      !friend.drag &&
      !friend.duet &&
      !friend.life.asleep &&
      !friend.life.prefs.plan &&
      !friend.life.sessions.size &&
      !(this.last < friend.socialAfter) &&
      a.body.area.id === friend.body.area.id &&
      Math.abs(a.body.b.y - friend.body.b.y) < 24 &&
      Math.abs(friend.body.b.x - x) > (a.body.b.height - 64) * 1.5
    const direction = seek
      ? Math.sign(friend.body.b.x - x)
      : x - min < 100
        ? 1
        : max - x < 100
          ? -1
          : this.random() < 0.5
            ? 1
            : -1
    const target = clamp(
      x + direction * (130 + this.random() * 160) * Math.sqrt(this.prefs.activityLevel / 2),
      min,
      max,
    )
    if (Math.abs(target - x) < 15) {
      a.life.routine = null
      return
    }
    const sleepingNearby = this.actors.some(
      (m) =>
        m !== a &&
        m.life.asleep &&
        Math.abs(m.body.b.x - x) < 340 &&
        Math.abs(m.body.b.y - a.body.b.y) < 160,
    )
    a.body.walk(target, sleepingNearby ? 42 : trait === 'lazy' ? 52 : trait === 'imp' ? 112 : 85)
  }
  tick(now, hidden = false) {
    const elapsed = now - this.last
    const dt = Math.min(0.05, elapsed / 1000)
    this.last = now
    if (!this.lastTrackerCleanup || now - this.lastTrackerCleanup >= 30000) {
      this.lastTrackerCleanup = now
      this.agentTracker.cleanup(now)
      this.syncBloat(now)
    }
    const p = this.prefs
    while (this.anniversaries.length && now >= this.anniversaries[0].at) {
      const m = this.anniversaries.shift()
      this.journal.add(now, [], m.title, m.text, m.art, m.key)
      if (!hidden && !p.quiet && !p.focusEnd && m.key !== 'week') {
        const lead = this.actors[0]?.life
        if (lead && !lead.prefs.nap && !lead.sessions.size) lead.show(m.art, m.text, now, 5600)
      }
    }
    const completingFocus = p.focusEnd && now >= p.focusEnd
    // A window, companion or mode change may take over on the exact tick
    // an episode ends. Credit the last beat before any of them claim it.
    for (const { life } of this.actors) {
      // Time spent hidden belongs to neither the current GIF nor the next
      // episode. Timers such as the user's focus clock still run normally.
      if (this.suspended && life.routine?.theme) {
        life.routine.until += elapsed
        life.next += elapsed
      }
      if (life.routine?.theme && !life.routine.more) life.settleStory(now)
    }
    this.adjust(now, hidden)
    const calm = this.presence.calm
    hidden ||= this.presence.state === 'present'
    if (
      !hidden &&
      !p.quiet &&
      !p.focusEnd &&
      (this.presence.state === 'study' || this.presence.state === 'night') &&
      this.presence.workSince &&
      now - this.presence.workSince >= 90 * 60000 &&
      now - this.lastBreakRemind >= 90 * 60000
    ) {
      const lead = this.actors[0]?.life
      if (lead && !lead.prefs.nap && !lead.prefs.plan && !lead.sessions.size && !(lead.reaction?.until > now)) {
        this.lastBreakRemind = now
        lead.show('stretch_tall', '已经连续忙好久啦，起来伸个懒腰喝口水吧。', now, 5500)
      }
    }
    this.suspended = hidden || this.presence.state === 'pause'
    checkVisits(this, now, hidden)
    if (hidden || p.pass) for (const a of this.actors) if (a.drag) this.gesture(a, 'cancel')
    if (p.pass || calm || this.presence.state !== 'play')
      for (const a of this.actors)
        if (a.hugUntil) {
          a.hugUntil = 0
          if (!a.home) a.body.fall()
        }
    if (hidden) {
      this.pending = null
      this.social.stop(now)
    } else if (!calm && !this.pending) {
      if (
        p.social &&
        this.presence.state === 'away' &&
        !this.hasActiveCodingSession &&
        now >= this.partyAt &&
        !this.social.pair
      ) {
        const host = this.actors.find(
          (a) => !a.life.asleep && !a.life.prefs.plan && !a.drag && !a.life.sessions.size,
        )
        const started = host && this.social.gather('party', this.actors, p, now, host)
        this.partyAt = now + (started ? 150000 : 8000)
      }
      this.social.respond(this.actors, p, now)
      if (p.decor && p.roam && !p.mini && p.gravity && !this.social.pair)
        for (const a of this.actors) visit(a, this, now)
      if (this.presence.state === 'play' || p.explore) {
        if (this.inputRect) this.offer(now)
        explore(this, now)
        if (!p.focusEnd) screenClimb(this, now)
      } else this.offer(now)
    }
    const date = new Date(now)
    for (const a of this.actors) {
      const { life, body } = a
      const motion = body.motion
      const target = motion?.id
        ? body.bars.find((l) => l.id === motion.id) || a.ledges.find((l) => l.id === motion.id)
        : a.ledge
      let event
      a.touchdown = 0
      if (!hidden && !p.paused) {
        if (motion?.type === 'walk' && !a.duet && this.actors.length > 1) yieldSpace(a, this.actors)
        if (motion?.type === 'visit') a.outing = outing(body, now)
        else if (motion?.type === 'seat') settle(body, now)
        else if (['climb', 'travel'].includes(motion?.type)) {
          event = transit(body, now, target)
          if (event === 'land') {
            body.bars = platforms(body)
            this.updateLedges(a)
          }
        } else event = body.advance(dt, now, now < a.skipLedge ? false : target)
      }
      if (event === 'perch') {
        a.perchedAt = now
        if (body.support?.kind === 'input') {
          this.awardStamp('input', a, '键盘守护者', '稳稳跃上输入框边框陪你打字。', 'desk_typing', now)
        }
      }
      if (event === 'cling' && body.motion?.side === 'ceiling') {
        this.awardStamp('ceiling', a, '引力失灵', '一飞冲天倒挂在屏幕天花板上！', 'emo_shock_jump', now)
      }
      if (event === 'land' || event === 'perch' || event === 'bounce' || event === 'cling' || event === 'roll') {
        a.touchdown = motion?.impact ?? 360
        a.touchdownAt = now
        if (event === 'roll') {
          a.peakImpact = 0
        } else if (event !== 'cling') {
          a.peakImpact = Math.max(a.peakImpact || 0, a.touchdown)
        }
      }
      if ((event === 'land' || event === 'bounce') && (motion?.panic || a.touchdown > 640))
        this.ambient.queue('fall', a, now)
      if (event === 'land' || event === 'perch') this.spread(a)
      if (event === 'stop' && life.routine?.id === 'roam') life.routine = null
      if (event === 'slip') {
        this.ambient.queue('fall', a, now)
        if (!life.prefs.nap && !life.sessions.size && !p.focusEnd) {
          const slipText = life.prefs.persona === 'sneki' ? '嘶！没抓稳，掉下来啦！' : '哇！手滑了！'
          life.show('emo_shock_jump', slipText, now, 2600)
        }
      }
      if (event === 'descend') {
        this.spread(a)
        if (!life.prefs.nap && !life.sessions.size && !p.focusEnd && !(life.reaction?.until > now)) {
          const safeText = life.prefs.persona === 'sneki' ? '嘶～稳稳爬下来啦！' : '稳稳爬下来啦～'
          life.show('emo_relieved', safeText, now, 2400)
        }
      }
      if (event === 'perch' || event === 'land') {
        if (a.toss) finishToss(a, now, false, this.random)
        else if (!life.prefs.nap && !life.sessions.size && !p.focusEnd && !(life.reaction?.until > now)) {
          if (event === 'land') {
            const impact = a.peakImpact || 0
            const fx = impact >= 1320 ? 'splat' : impact >= 820 ? 'hero' : null
            life.show(fx === 'splat' ? 'emo_dizzy' : 'idle', landingLine(life.prefs, fx || 'land', this.random), now, fx ? 2800 : 1800)
            if (fx) life.reaction.landingFx = fx
          } else if (body.support.kind === 'fullscreen') life.show('read_glasses', '', now, 7000)
          else life.show('idle', landingLine(life.prefs, 'perch', this.random), now, 3000)
        }
        a.peakImpact = 0
      }
      const view = life.visual(now, {
        date,
        hidden,
        dragging: !!a.drag,
        companion:
          life.prefs.plan && !this.presence.parked
            ? quietViews[life.prefs.plan]
            : this.presence.view(a.id, now),
        resting: !!body.motion?.purpose || !!a.duet || (!!body.motion && body.motion.type !== 'walk'),
      })
      a.view = view
      if (a.inputLift && !a.drag && body.support?.kind === 'input') {
        a.inputLift *= Math.exp(-dt * 18)
        if (Math.abs(a.inputLift) < 0.5) a.inputLift = 0
        else a.view = { ...a.view, lift: (a.view.lift || 0) + Math.round(a.inputLift) }
      } else if (a.inputLift) {
        a.inputLift = 0
      }
      if (a.drag?.grip) a.view = { ...a.view, grip: a.drag.grip }
      if (a.drag) {
        const lean = dragTilt(a.drag, now)
        if (lean) a.view = { ...a.view, lean }
      }
      if (!hidden && p.decor && !p.paused) sit(a, this, this.presence.state, now)
      if (body.motion?.type === 'seat') a.view = { id: 'roam', text: '' }
      if (body.motion?.type !== 'travel' && !a.drag) avoid(body)
      if (body.motion?.type === 'walk' && !a.duet && !body.motion.purpose && view.id !== 'roam')
        body.motion = null
    }
    if (completingFocus)
      this.journal.add(
        now,
        this.actors,
        '专注完成',
        '陪你走完了一轮专注，伸个懒腰吧。',
        'dev_pomodoro',
        'focus',
      )
    if (hidden) {
      this.ambient.clear()
      return
    }
    if (calm) {
      this.ambient.clear()
      for (const a of this.actors) rememberView(a)
      return
    }
    if (p.gravity && this.actors.length > 1) collide(this.actors)
    this.social.advance(now, p)
    this.social.observe(this.actors, p, now)
    if (this.pending) {
      const { a, kind, until } = this.pending
      if (
        now > until ||
        (kind
          ? this.social.gather(kind, this.actors, p, now, a, true)
          : this.social.invite(this.actors, p, now, a))
      )
        this.pending = null
    } else if (this.actors.length > 1 && !this.social.pair && p.social && now >= this.social.next) {
      if (!this.social.invite(this.actors, p, now) && p.roam && !p.mini) this.descend(now)
    }
    for (const a of this.actors) {
      const edgePose = windowPose(a, now)
      if (a.duet) a.view = a.duet
      else if (a.body.motion?.type === 'visit') a.view = a.outing
      else if (edgePose) a.view = edgePose
      else if (a.body.motion?.type === 'travel') a.view = { id: 'roam', text: '' }
      else if (a.body.motion?.purpose === 'cursor') a.view = { id: 'roam', text: '' }
      else if (
        a.view.id === 'idle' &&
        !a.body.motion &&
        !a.life.prefs.plan &&
        !a.drag &&
        !p.pass &&
        !p.quiet &&
        now > a.life.mind.nextPat
      ) {
        const mind = a.life.mind
        if (mind.trait === 'clingy' || mind.m.attachment > 45 || mind.m.social > 78) {
          a.life.show('emo_pretty_please', personaLine(a.life.prefs, 'wantPat', '可以摸摸我吗？'), now, 6800)
          a.view = a.life.reaction
        }
        mind.nextPat = now + 240000
      } else if (a.body.motion?.type === 'air' || a.body.motion?.type === 'hop')
        a.view = { id: 'drag', text: '', edgeAction: a.body.motion.type === 'hop' ? 'jump' : undefined }
      else if (a.view.id === 'roam' && !a.body.motion) this.walk(a)
    }
    this.ambient.flush(this, now)
    for (const a of this.actors) rememberView(a)
  }
}
