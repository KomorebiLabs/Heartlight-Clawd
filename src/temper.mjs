// Needs are advanced lazily. No per-pet timers or background simulation.
export const traits = {
  natural: '自然成长',
  foodie: '贪吃',
  clingy: '黏人',
  shy: '害羞',
  imp: '调皮',
  scholar: '学霸',
  lazy: '慵懒',
}
// Choice-only modifiers. Existing plans, rest modes and user gestures take priority.
export const habits = {
  natural: { note: '最近的投喂、抚摸和共同经历会慢慢变成习惯。' },
  foodie: {
    theme: '餐点',
    favorites: ['早餐铺开张', '回转寿司', '再来一块'],
    place: 'kitchen',
    note: '闻到香味就想凑近，喜欢分点心。',
    pat: 'life_cookie_jar',
  },
  clingy: {
    theme: '惊喜',
    favorites: ['心动信号', '给自己一个拥抱', '写给远方的信'],
    place: 'swing',
    note: '喜欢被摸摸，也常找熟悉的伙伴。',
    pat: 'emo_self_hug',
  },
  shy: {
    theme: '休息',
    favorites: ['午后读书', '窗台小花园', '留住风景'],
    place: 'couch',
    note: '喜欢独自看书，熟悉以后愿意一起玩。',
    pat: 'emo_shy',
  },
  imp: {
    theme: '游戏',
    favorites: ['惊喜盒子', '街头杂耍', '吹个大泡泡'],
    place: 'spring',
    note: '爱蹦跳和抢玩具，闹别扭后会主动和好。',
    pat: 'emo_mischief',
  },
  scholar: {
    theme: '工作',
    favorites: ['专注一会儿', '第一个程序', '调试搭档'],
    place: 'desk',
    note: '喜欢查资料，会拉上伙伴一起找 Bug。',
    pat: 'dev_rubber_duck',
  },
  lazy: {
    theme: '休息',
    favorites: ['做个白日梦', '睡前洗漱', '河边钓鱼'],
    place: 'bed',
    note: '喜欢小睡和晒太阳，散步时慢悠悠。',
    pat: 'emo_yawn',
  },
}
const clamp = (n) => Math.min(100, Math.max(0, n))
const bump = (bag, key) => (bag[key] = (bag[key] || 0) + 1)
export function winner(bag) {
  let best
  for (const key in bag) if (best === undefined || bag[key] > bag[best]) best = key
  return best
}
export class Temper {
  constructor(p, now) {
    this.p = p
    this.last = now
    this.nextPat = now + 180000
    this.m = p.memory ??= {
      energy: 82,
      hunger: 20,
      mood: 70,
      social: 35,
      curiosity: 45,
      attachment: 20,
      boredom: 10,
      growth: {},
      meals: {},
      toys: {},
      hours: {},
      touches: 0,
      events: [],
    }
    this.absent = this.m.seen ? Math.max(0, now - this.m.seen) : 0
    this.m.seen = now
    this.m.visits ??= {}
    this.m.recent ??= []
    // An old lifetime counter must not lock in a personality forever.
    for (const k of Object.keys(this.m.growth)) this.m.growth[k] = Math.min(18, this.m.growth[k])
  }
  get trait() {
    if (this.p.trait !== 'natural') return this.p.trait
    const k = winner(this.m.growth)
    return this.m.growth[k] >= 6 ? k : 'natural'
  }
  get habit() {
    return habits[this.trait]
  }
  // Most recent first. Count only the final displayed action, never an
  // invitation or a story beat hidden under another actor's response.
  seenAction(id) {
    const { recent } = this.m
    if (recent[0] === id) return
    const old = recent.indexOf(id)
    if (old >= 0) recent.splice(old, 1)
    recent.unshift(id)
    if (recent.length > 12) recent.pop()
  }
  pickAction(list, random) {
    const { recent } = this.m
    const fresh = list.filter((id) => !recent.includes(id))
    if (fresh.length) return fresh[Math.floor(random() * fresh.length)]
    return recent.findLast((id) => list.includes(id))
  }
  learn(key) {
    const growth = this.m.growth
    bump(growth, key)
    if (growth[key] > 18) for (const k of Object.keys(growth)) growth[k] = Math.ceil(growth[k] / 2)
  }
  shift(values) {
    for (const [key, n] of Object.entries(values)) this.m[key] = clamp(this.m[key] + n)
  }
  update(now, sleeping) {
    const d = Math.min(2, (now - this.last) / 60000)
    if (d < 0.5) return
    this.last = now
    this.m.seen = now
    this.shift({
      mood: this.m.hunger > 75 ? -2 * d : 0,
      energy: (sleeping ? 6 : this.trait === 'lazy' ? -0.9 : -0.55) * d,
      hunger: (this.trait === 'foodie' ? 2.1 : 1.6) * d,
      social: (this.trait === 'shy' ? 0.65 : this.trait === 'clingy' ? 1.5 : 1) * d,
      curiosity: d,
      boredom: d * 2,
    })
  }
  remember(text, now) {
    this.m.events.unshift({ text, at: now })
    this.m.events.length = Math.min(8, this.m.events.length)
  }
  work(now) {
    const date = new Date(now)
    if (date.toDateString() !== this.m.day) {
      this.m.day = date.toDateString()
      bump(this.m.hours, date.getHours())
      this.learn('scholar')
    }
  }
  usualWorkHour() {
    const best = winner(this.m.hours)
    return best !== undefined && this.m.hours[best] >= 3 ? Number(best) : null
  }
  touch(now) {
    this.m.touches++
    this.m.patted = now
    this.nextPat = now + 300000
    this.shift({ mood: 8, attachment: 3, social: -10 })
    this.learn('clingy')
  }
  feed(id) {
    this.shift({ hunger: -40, mood: 8 })
    bump(this.m.meals, id)
    this.learn('foodie')
  }
  play(kind, now, description) {
    this.shift({ social: -45, boredom: -45, mood: 10, energy: -4 })
    if (['ball', 'plane', 'balloon'].includes(kind)) {
      bump(this.m.toys, kind)
      this.learn('imp')
    }
    if (kind === 'picnic') this.shift({ hunger: -35 })
    if (kind === 'race') this.shift({ energy: -12, hunger: 16 })
    this.remember(
      description ||
        {
          ball: '玩弹力球',
          balloon: '追气球',
          plane: '扔纸飞机',
          picnic: '河边野餐',
          party: '舞会',
          race: '友谊赛',
          prank: '恶作剧',
          comfort: '陪伴朋友',
          queue: '散步',
        }[kind] ||
        '和伙伴一起玩',
      now,
    )
  }
  finish(theme) {
    if (theme === '运动') this.shift({ energy: this.trait === 'lazy' ? -28 : -15, hunger: 20 })
    if (theme === '餐点') this.shift({ hunger: -38, energy: 4 })
    if (theme === '休息') this.shift({ energy: 22, mood: 6 })
    if (theme === '工作') this.shift({ energy: -5, hunger: 5 })
    this.shift({ mood: theme === '游戏' ? 5 : -1, boredom: -8, curiosity: theme === '冒险' ? -30 : 2 })
  }
  get need() {
    const m = this.m
    if (m.energy < 27) return '休息'
    if (m.hunger > (this.trait === 'foodie' ? 45 : 64)) return '餐点'
  }
  get needReason() {
    return this.need === '休息' ? '累了，先歇一会儿' : '肚子饿了，先找吃的'
  }
  get want() {
    const m = this.m
    const need = this.need
    if (need) return need
    if (m.mood < 40) return '休息'
    if (m.boredom > 70) return '游戏'
    if (m.curiosity > 75) return '冒险'
    return this.habit.theme
  }
}
