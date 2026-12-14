// Lightweight ambient awareness bus for emergent multi-pet micro-reactions.
// Pure rule-based, zero timers, zero LLM calls, strictly subordinate to focus/calm/stories.
import { personaAmbientLine } from './persona.mjs'

const GLOBAL_COOLDOWN = 16000
const KIND_COOLDOWN = 35000

const MAX_DY = {
  climb: 520,
  grab: 520,
  fall: 260,
  yawn: 260,
  bloom: 320,
  overwork: 260,
}

function chooseReaction(kind, bystander, source, friends) {
  const trait = bystander.life.mind.trait
  const relation = friends.label(bystander, source)
  switch (kind) {
    case 'fall':
      if (relation === '老对手' || trait === 'imp') return ['emo_giggle', '扑通一声！', 3400]
      if (trait === 'shy') return ['emo_shock_jump', '吓了一跳…', 3200]
      if (relation === '好朋友' || trait === 'clingy') return ['emo_comfort', '没事吧？摸摸头。', 4000]
      return ['dev_patch_crack', '小心点呀！', 3800]
    case 'yawn':
      if (bystander.life.mind.m.energy > 88 && bystander.life.awakeUntil > 0) return null
      return ['emo_yawn', '唔…被传染了…', 3600]
    case 'climb':
      if (trait === 'imp' || trait === 'scholar') return ['emo_jiayou', '小心脚下！', 3600]
      return ['emo_awe', '爬得好高！', 3600]
    case 'grab':
      if (trait === 'clingy') return ['emo_pretty_please', '也抱抱我嘛！', 3600]
      if (trait === 'shy') return ['emo_confused', '飞起来啦？', 3400]
      return ['emo_awe', '起飞啦！', 3400]
    case 'bloom':
      if (trait === 'clingy' || trait === 'foodie') return ['sea_sparkler_heart', '小花开啦！', 4400]
      return ['emo_awe', '哇，开花啦！', 4400]
    case 'overwork':
      if (trait === 'foodie' || trait === 'scholar') return ['code_coffee', '喝口热的歇会儿吧。', 4400]
      return ['tea_talk', '忙好久啦，歇一歇？', 4400]
    default:
      return null
  }
}

function isEligibleBystander(a, source, kind, now) {
  const { life, body } = a
  if (a === source || a.drag || a.duet || body.seat || body.parked) return false
  if (life.asleep || life.prefs.nap || life.prefs.plan || life.sessions.size) return false
  if (body.motion || life.reaction?.until > now) return false
  if (life.routine?.theme && life.routine.until > now) return false
  if (a.view?.id !== 'idle') return false
  if (body.area.id !== source.body.area.id) return false
  if (Math.abs(body.b.x - source.body.b.x) > 560) return false
  if (Math.abs(body.b.y - source.body.b.y) > (MAX_DY[kind] ?? 260)) return false
  return true
}

export class Ambient {
  constructor(now = 0) {
    this.nextAt = now + 8000
    this.byKind = Object.create(null)
    this.pending = []
  }

  queue(kind, source, now) {
    if (!source || !Object.hasOwn(MAX_DY, kind)) return
    // Keep at most 4 queued pulses in a single tick.
    if (this.pending.length >= 4) return
    this.pending.push({ kind, source, at: now })
  }

  clear() {
    this.pending.length = 0
  }

  scan(team, now) {
    for (const a of team.actors) {
      const view = a.view
      if (
        view &&
        !view.ambient &&
        (view.id === 'emo_yawn' || view.id === 'yawn' || view.id === 'read_doze') &&
        a.ambientYawnRef !== view
      ) {
        a.ambientYawnRef = view
        this.queue('yawn', a, now)
      }
      const m = a.body.motion
      if (m?.type === 'climb' && now - m.start >= 1800 && a.ambientClimbStart !== m.start) {
        a.ambientClimbStart = m.start
        this.queue('climb', a, now)
      }
      const routine = a.life.routine
      if (
        routine?.theme === '工作' &&
        routine.until > now &&
        a.life.mind.m.energy < 48 &&
        a.ambientWorkRef !== routine
      ) {
        a.ambientWorkRef = routine
        this.queue('overwork', a, now)
      }
    }
  }

  flush(team, now) {
    const p = team.prefs
    if (
      team.actors.length < 2 ||
      !p.social ||
      p.focusEnd ||
      p.paused ||
      team.presence.calm ||
      team.social.pair
    ) {
      this.pending.length = 0
      return null
    }
    this.scan(team, now)
    if (!this.pending.length) return null
    const events = this.pending.splice(0)
    if (now < this.nextAt) return null
    const friends = team.social.friends
    for (const { kind, source } of events) {
      if (!team.actors.includes(source)) continue
      if (now < (this.byKind[kind] || 0)) continue
      const candidates = team.actors.filter((a) => isEligibleBystander(a, source, kind, now))
      if (!candidates.length) continue
      candidates.sort((a, b) => {
        const diff = friends.priority(source, b) - friends.priority(source, a)
        if (diff) return diff
        return Math.abs(a.body.b.x - source.body.b.x) - Math.abs(b.body.b.x - source.body.b.x)
      })
      for (const observer of candidates) {
        const reaction = chooseReaction(kind, observer, source, friends)
        if (!reaction) continue
        const [id, baseText, ms] = reaction
        const text = personaAmbientLine(kind, observer, source, baseText)
        observer.life.show(id, text, now, ms)
        observer.life.reaction.ambient = true
        observer.view = observer.life.reaction
        this.nextAt = now + GLOBAL_COOLDOWN
        this.byKind[kind] = now + KIND_COOLDOWN
        return { kind, source, observer, id, text }
      }
    }
    return null
  }
}
