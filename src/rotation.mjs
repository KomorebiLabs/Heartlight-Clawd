import { stories } from './stories.mjs'
import { continuations } from './continuity.mjs'
import { periodAt } from '../vendor/scene.mjs'

const habits = ['工作', '音乐', '运动', '手作', '冒险']
const byTitle = new Map(stories.map((story) => [story.title, story]))
const breaks = {
  餐点: ['life_toast_pop', 'life_apple_crunch', 'life_dumpling_steam', 'cook_pancake'],
  休息: ['read_doze', 'emo_meditate', 'life_bed_sleep', 'tea_sip'],
}
const after = {
  运动: '餐点',
  餐点: '家务',
  工作: '休息',
  家务: '游戏',
  音乐: '休息',
  冒险: '餐点',
  游戏: '手作',
  换装: '冒险',
  休息: '工作',
  手作: '音乐',
}
const day = {
  morning: ['家务', '运动', '餐点'],
  noon: ['工作', '手作', '游戏'],
  dusk: ['运动', '餐点', '音乐'],
  night: ['休息', '手作', '音乐'],
}
const seasons = ['冬日', '春日', '夏日', '秋日']
const occasions = {
  '1-1': '倒数跨年',
  '2-14': '心动信号',
  '10-31': '万圣节准备',
  '12-24': '圣诞来信',
  '12-25': '圣诞来信',
  '12-31': '倒数跨年',
}

// Reserve the rest of an episode for the same pet, but count only steps actually drawn.
export class Rotation {
  constructor(catalog, remaining, random = Math.random, routes = {}) {
    this.items = new Map(catalog.map((item) => [item.id, item]))
    this.ids = catalog.map((a) => a.id)
    this.left = new Set(remaining ?? this.ids)
    this.routes = routes
    this.random = random
  }
  choose(id, date, favorites, mind) {
    const month = date.getMonth() + 1
    const season = seasons[Math.floor((month % 12) / 3)]
    const time = day[periodAt(date.getHours(), date.getMinutes())]
    const occasion = occasions[month + '-' + date.getDate()]
    const reserved = new Set(Object.values(this.routes).map((r) => r.story))
    const route = this.routes[id]
    const links = continuations.get(route?.previous)
    const need = mind?.need
    const want = mind?.want
    const preferred = mind?.habit.favorites
    const recent = mind?.m.recent
    const choices = []
    let total = 0
    let meetingNeed = false
    for (const entry of stories) {
      const { title, theme, actions } = entry
      if (meetingNeed && theme !== need) continue
      if (reserved.has(title)) continue
      const opening = actions.find((key) => this.left.has(key))
      if (!opening) continue
      // Keep fallback choices only until the first available meal or rest.
      if (need && theme === need && !meetingNeed) {
        choices.length = total = 0
        meetingNeed = true
      }
      const linked = links?.has(title) || route?.sequel === title
      const favorite = favorites.length && actions.some((a) => favorites.includes(a))
      const personal = preferred?.includes(title)
      const workTime = theme === '工作' && mind?.m.hours[date.getHours()] >= 2
      let weight = 1
      if (theme === want) weight += 65
      if (workTime) weight += 20
      if (linked) weight += 1250
      if (time.includes(theme)) weight += 4
      if (theme === season) weight += 4
      if (theme === habits[id]) weight += 7
      if (theme === route?.want) weight += 48
      if (favorite) weight += 60
      if (personal) weight += 130
      if (recent?.includes(opening)) weight *= 0.08
      if (occasion === title) weight += 4000
      total += weight
      choices.push({ entry, total, linked, favorite, workTime })
    }
    if (!total) return null
    const roll = this.random() * total
    const { entry, linked, favorite, workTime } = choices.find((c) => roll < c.total)
    let reason = '随心试一试'
    if (meetingNeed) reason = mind.needReason
    else if (occasion === entry.title) reason = '今天是特别的日子'
    else if (linked) reason = route.previous ? '接着《' + route.previous + '》' : '接着上次的故事'
    else if (preferred?.includes(entry.title)) reason = '偏爱的日常 · ' + entry.title
    else if (entry.theme === want) reason = '现在想做的事 · ' + want
    else if (favorite) reason = '有你收藏的动作'
    else if (workTime) reason = '到了平常开工的时间'
    else if (entry.theme === route?.want) reason = '换个节奏 · ' + entry.theme
    else if (time.includes(entry.theme) || season === entry.theme) reason = '应景的活动'
    return { entry, reason }
  }
  next(id, date, favorites, mind) {
    if (!this.left.size) this.left = new Set(this.ids)
    const route = this.routes[id]
    let story = byTitle.get(route?.story)
    let reason = route?.reason || '继续上次的故事'
    if (!story?.actions.some((a) => this.left.has(a))) {
      const choice = this.choose(id, date, favorites, mind)
      if (!choice) return null // Only another pet's unfinished episode remains.
      story = choice.entry
      reason = choice.reason
      // Borrow one recovery beat if this cycle ran out of food or rest.
      // Always allow a real episode through before considering another break.
      const need = mind?.need
      if (need && need !== story.theme && !route?.recovered) {
        this.routes[id] = { ...route, recovered: true }
        const ids = breaks[need]
        return { id: mind.pickAction(ids, this.random), theme: need, reason: mind.needReason }
      }
    }
    const index = story.actions.findIndex((key) => this.left.has(key))
    const action = story.actions[index]
    this.left.delete(action)
    const more = index + 1 < story.actions.length
    this.routes[id] = more
      ? { story: story.title, reason }
      : { want: after[story.theme] || '休息', previous: story.title }
    return { id: action, theme: story.theme, story: story.title, step: index + 1, more, reason }
  }
}
