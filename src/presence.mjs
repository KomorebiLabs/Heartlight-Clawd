export const plans = {
  '': '跟随全队',
  read_glasses: '看书',
  desk_typing: '写代码',
  code_coffee: '喝咖啡',
  life_paint_easel: '画画',
  idle: '发呆',
}
// Stable objects let the renderer skip serialization on stationary frames.
export const quietViews = Object.fromEntries(
  [...Object.keys(plans), 'life_bed_sleep'].map((id) => [id, Object.freeze({ id, text: '' })]),
)
export const modes = {
  auto: '自动陪伴',
  free: '自由生活',
  play: '玩耍探索',
  read: '阅读',
  present: '演示隐身',
  study: '一起自习',
  night: '深夜咖啡',
  rest: '角落休息',
}
export const statusNames = {
  ...modes,
  focus: '专注计时中',
  pause: '已暂停',
  full: '全屏安静中',
  away: '自由活动中',
  welcome: '欢迎回来',
}
// Each member follows a quiet task sequence on the shared clock. No timers
// per pet and no synchronized scene changes at a fixed interval.
function sequence(...steps) {
  let total = 0
  const beats = steps.map(([id, seconds]) => ({ end: (total += seconds * 1000), view: { id, text: '' } }))
  return (elapsed) => {
    const t = elapsed % total
    return beats.find((beat) => t < beat.end).view
  }
}
const study = [
  sequence(['dev_laptop_front', 68], ['desk_typing', 121], ['dev_test_suite', 39], ['desk_coffee', 34]),
  sequence(['read_stack', 41], ['read_glasses', 146], ['desk_think', 59], ['tea_sip', 32]),
  sequence(['dev_todo', 53], ['dev_docs_scroll', 91], ['dev_refactor', 114], ['dev_ctrl_s', 26]),
  sequence(['code_thinking', 47], ['code_plan', 83], ['dev_pomodoro', 156], ['stretch_tall', 25]),
  sequence(['dev_bug_hunt', 96], ['dev_step_debug', 125], ['code_passed', 29], ['idle', 42]),
]
const night = sequence(
  ['code_coffee', 42],
  ['dev_dark_mode', 55],
  ['desk_typing', 102],
  ['read_doze', 75],
  ['emo_yawn', 25],
)
export const isNight = (date) => date.getHours() >= 23 || date.getHours() < 6

// Only elapsed idle seconds and a screen coverage flag cross the desktop boundary.
export class Presence {
  state = 'free'
  idle = Infinity
  playUntil = 0
  welcomeUntil = 0
  sample(now, seconds, awayAfter = 3) {
    if (this.idle >= awayAfter * 60 && Number.isFinite(this.idle) && seconds < 5)
      this.welcomeUntil = now + 12000
    if (seconds >= 45 || this.idle >= 45 || now - this.sampledAt > 15000) this.activeSince = now
    this.idle = seconds
    this.sampledAt = now
  }
  decide(p, now, fullscreen) {
    if (p.mode === 'present') return 'present'
    if (p.paused) return 'pause'
    if (p.fullQuiet && fullscreen && p.mode !== 'play') return p.fullAction === 'hide' ? 'present' : 'full'
    if (p.focusEnd > now) return 'focus'
    if (p.mode !== 'auto') return p.mode
    if (p.calendar.length) {
      const d = new Date(now),
        minute = d.getHours() * 60 + d.getMinutes()
      const rule = p.calendar.find(({ from, to }) =>
        from < to ? minute >= from && minute < to : minute >= from || minute < to,
      )
      if (rule) return rule.mode
    }
    if (now < this.playUntil) return 'free'
    if (now < this.welcomeUntil) return 'welcome'
    if (this.idle >= p.awayAfter * 60 && Number.isFinite(this.idle)) return 'away'
    if (this.idle < 45 && now - this.activeSince >= p.workAfter * 60000)
      return isNight(new Date(now)) ? 'night' : 'study'
    if (
      this.idle >= 45 &&
      this.idle < p.awayAfter * 60 &&
      ['study', 'read'].includes(this.state) &&
      !isNight(new Date(now))
    )
      return 'read'
    return 'free'
  }
  update(p, now, fullscreen) {
    const state = this.decide(p, now, fullscreen)
    if (this.state === state) return false
    this.state = state
    this.since = now
    if (state === 'study' || state === 'night') this.workSince ??= now
    else if (['free', 'away', 'rest', 'play'].includes(state)) this.workSince = null
    return true
  }
  get parked() {
    return ['full', 'focus', 'rest', 'read', 'present'].includes(this.state)
  }
  get calm() {
    return this.state === 'pause' || this.parked || ['study', 'night'].includes(this.state)
  }
  view(id, now) {
    const elapsed = now - this.since
    if (this.state === 'read') return quietViews.read_glasses
    if (this.state === 'pause') return quietViews.idle
    if (['rest', 'full'].includes(this.state)) return quietViews.life_bed_sleep
    if (this.state === 'night') {
      if (id) return quietViews.life_bed_sleep
      if (elapsed < 4200) return { id: 'emo_yawn', text: '' }
      if (elapsed < 9500) return { id: 'code_coffee', text: '热的，分你一杯。' }
      return night(elapsed - 4200)
    }
    if (this.state === 'focus' || this.state === 'study') return study[id](elapsed)
  }
}

// A stroke must reverse across the head several times. A stationary cursor,
// a single fly-by and jitter near an edge should not count as affection.
export class Strokes {
  sample(x, y, size, now) {
    if (Math.abs(x) > size * 0.26 || y < -0.23 * size || y > 0.01 * size || now < this.cooldown) {
      this.turns = 0
      this.last = undefined
      return
    }
    if (this.last == null || now - this.last > 700) {
      this.turns = this.direction = 0
      this.edge = x
      this.last = now
      return
    }
    const dx = x - this.edge
    const direction = Math.sign(dx)
    if (direction !== this.direction && Math.abs(dx) < size * 0.105) return
    if (Math.abs(dx) < 1) return
    this.edge = x
    this.last = now
    if (direction === this.direction) return
    this.direction = direction
    this.turns++
    if (this.turns === 2) return 'squint'
    if (this.turns === 4) {
      this.cooldown = now + 5500
      return 'love'
    }
  }
}
