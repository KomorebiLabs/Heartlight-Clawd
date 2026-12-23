import { Temper, winner } from './temper.mjs'
import { isNight, quietViews } from './presence.mjs'
import { Rotation } from './rotation.mjs'
import { duration, intermission } from './rhythm.mjs'
import { personaAnswer, personaChat, personaFeed, personaJobText, personaLine, landingLine } from './persona.mjs'
import { pickCareAck } from './care.mjs'

export const hats = {
  '': '不戴帽子',
  'cowboy-hat': '西部牛仔',
  'party-hat': '派对尖帽',
  halo: '星光环',
  'wizard-hat': '小魔法师',
  'santa-hat': '圣诞帽',
  'pumpkin-hat': '南瓜帽',
  'top-hat': '小礼帽',
  crown: '小皇冠',
  sprout: '小嫩芽',
  'cat-ears': '小猫耳',
  headphones: '电竞耳机',
  'grad-cap': '学士帽',
  beret: '法式贝雷帽',
  beanie: '针织冷帽',
  cap: '街头棒球帽',
  'chef-hat': '小厨师帽',
  'razer-band': '雷蛇发带',
}
const hatLines = {
  '': '摘掉帽子，透透气好清爽～',
  crown: '今天本王亲自督战写代码！',
  sprout: '发呆太久，头上长出小嫩芽啦～',
  'cat-ears': '喵呜～小猫耳适配度满分！',
  headphones: '戴上耳机，准备开 Vibe Coding！',
  'grad-cap': '学霸模式已就绪，论文代码全拿下！',
  beret: '文艺小画家上线，今天写优雅代码～',
  beanie: '软乎乎的针织帽，书房里好暖和。',
  cap: '反戴棒球帽，街头极客风拉满！',
  'chef-hat': '大厨就位，今天想吃什么点心？',
  'razer-band': '雷蛇联名发带，和 Sneki 组个绿光双排！',
}
export const defaults = {
  name: 'Clawd',
  owner: 'Komorebi',
  size: 112,
  pace: 24,
  activityLevel: 2,
  eco: false,
  trait: 'natural',
  pass: false,
  dodge: true,
  explore: false,
  initial: 'last',
  workAfter: 3,
  awayAfter: 3,
  calendar: [],
  rooms: {},
  decor: true,
  shortcuts: false,
  paused: false,
  fullAction: 'rest',
  roam: true,
  count: 2,
  social: true,
  mode: 'auto',
  plan: '',
  fullQuiet: true,
  autoToys: true,
  strokes: true,
  gravity: true,
  perch: true,
  top: true,
  quiet: false,
  sound: false,
  linked: false,
  dark: false,
  theme: 'auto',
  careMode: 'gentle',
  careReminders: [],
  chimeEnabled: true,
  chimeFrom: 9,
  chimeTo: 22,
  restMinutes: 45,
  claudeMinis: true,
  claudePermBubble: true,
  contextBloat: true,
  longTaskBubble: true,
  inputPerch: 'claude',
  inputPerchAlign: 'sides',
  inputPerchCompact: true,
  bongoEnabled: false,
  bongoScale: 85,
  bongoAccessory: 'headphones',
  bongoEyewear: 'none',
  bongoMood: 'auto',
  bongoFreq: 'gentle',
  bongoBusyFx: true,
  bongoClickFade: true,
  bongoTranslucent: false,
  bongoMirrored: false,
  bongoStats: false,
  bongoPosition: null,
  hat: '',
  nap: false,
  mini: false,
  autoSleep: true,
  favorites: [],
  bond: 0,
  high: 0,
  focuses: 0,
  focusEnd: 0,
  position: null,
  met: 0,
}

export const menu = {
  life_toast_pop: '烤吐司',
  life_boba_straw: '珍珠奶茶',
  life_donut_toss: '甜甜圈',
  life_cake_strawberry: '草莓蛋糕',
  life_dumpling_steam: '小笼包',
  life_apple_crunch: '脆苹果',
  cook_pancake: '松饼',
  life_sushi_belt: '寿司',
}
export const snacks = Object.keys(menu)
const music = [
  'vibe_headphones',
  'guitar_solo',
  'life_piano',
  'dj_deck',
  'life_drums',
  'life_violin',
  'guitar_rock',
]
export const activityPools = [snacks, music]

const responses = [
  [/晚安|睡觉|good night/i, 'life_bed_sleep', '把烦恼放在枕头外面吧。'],
  [/早安|早上|morning/i, 'life_toast_pop', '早！第一片烤面包给你。'],
  [/你好|在吗|hello|^hi/i, 'emo_nihao', '在呢，刚才去看云了。'],
  [/难过|抱抱|累|烦|焦虑|伤心|压力/, 'emo_comfort', '靠过来一点，我陪你歇会儿。'],
  [/爱你|喜欢|想你|可爱/, 'emo_blow_kiss', '收好，这颗心给你。'],
  [/饿|吃|投喂/, 'life_pizza_munch', '分你一半，芝士多的那半！'],
  [/咖啡|coffee|困/i, 'code_coffee', '给你留了一杯热的。'],
  [/bug|报错|出错/i, 'code_duck', '跟小黄鸭讲讲，哪一步开始不对劲？'],
  [/成功|搞定|完成|通过/, 'code_passed', '绿色对勾，值得庆祝！'],
  [/音乐|唱歌|跳舞/, 'guitar_rock', '给你来段吉他独奏～'],
  [/加油|努力|工作|学习/, 'emo_jiayou', '从最小的一步开始，我给你打气。'],
]
export function reply(message, pick) {
  const match = responses.find(([pattern]) => pattern.test(message))
  if (match) return match.slice(1)
  return pick([
    ['tea_talk', '嗯，我在听。要来杯茶吗？'],
    ['emo_self_hug', '今天也要对自己好一点。'],
    ['emo_wish_star', '我替你存了一颗许愿星。'],
    ['life_post_letter', '收到！我把它折成纸飞机啦。'],
  ])
}

// Higher priority events interrupt lower ones across concurrent Claude sessions.
const jobs = {
  permission: [10, 'dev_sudo', '等你点确认哦！', 90000],
  error: [8, 'code_error', '遇到个小麻烦', 8000],
  limit: [8, 'code_limit', '额度有点告急…', 14000],
  wait: [7, 'code_thinking', '在等你看看', 45000],
  compact: [6, 'code_compact', '整理记忆，压缩上下文…', 25000],
  subagent: [5, 'code_subagents', '叫伙伴一起来查！', 25000],
  plan: [5, 'code_plan', '正在拟定计划', 60000],
  todo: [4, 'code_todo', '更新待办清单', 20000],
  run: [4, 'dev_terminal', '运行中'],
  write: [3, 'desk_typing', '正在写代码'],
  read: [3, 'dev_docs_scroll', '读一读文档'],
  search: [3, 'dev_bug_hunt', '正在查找'],
  think: [2, 'code_thinking', '思考中'],
  start: [2, 'code_hello', '开工啦！', 7000],
  done: [1, 'code_passed', '完成啦！', 8000],
  subdone: [1, 'code_lgtm', '查完啦！', 5500],
  bye: [1, 'code_bye', '收工，拜拜～', 5000],
}
const pats = {
  head: ['emo_shy', 'emo_self_hug', 'emo_wink', 'emo_daydream', 'emo_blow_kiss', 'emo_embarrassed'],
  hand: ['emo_high_five', 'emo_thumbs_up', 'emo_jiayou', 'emo_nihao', 'emo_mischief'],
  belly: ['emo_giggle', 'emo_hiccup', 'emo_puffed_cheeks', 'emo_laugh_roll', 'emo_ticklish'],
  hold: ['emo_heart_pound', 'emo_lovestruck', 'emo_comfort', 'emo_wish_star', 'emo_self_hug'],
}
const answers = {
  head: ['轻一点哦～', '再摸摸？', '暖乎乎的。'],
  hand: ['击掌！', '抓到你啦！', '小钳子也有力气。'],
  belly: ['肚皮好痒！', '刚偷吃了点心…', '嘿嘿。'],
  hold: ['靠一会儿。', '喜欢这样。', '给你一个拥抱。'],
}
const tapContext = {
  运动: ['sport_pom_poms', 'emo_victory_dance', 'sport_podium'],
  编程: ['code_duck', 'dev_lgtm', 'code_passed'],
  克码人生: ['dev_rubber_duck', 'code_coffee', 'emo_jiayou'],
  角色扮演: ['emo_smug_shades', 'emo_proud_chest', 'emo_wink'],
}
export class Life {
  constructor(
    catalog,
    saved = {},
    random = Math.random,
    now = Date.now(),
    rotation = new Rotation(catalog, undefined, random),
  ) {
    this.prefs = { ...defaults, favorites: [], met: now, ...saved }
    this.items = rotation.items
    this.mind = new Temper(this.prefs, now)
    this.member = 0
    this.random = random
    this.rotation = rotation
    this.sessions = new Map()
    this.next = now + 15000
    this.serial = 0
    this.awakeUntil = 0
    this.lastTap = -Infinity
    this.lastBond = -Infinity
  }
  pick(list) {
    return list[Math.floor(this.random() * list.length)]
  }
  event(session, state, now) {
    if (state === 'end') return this.sessions.delete(session)
    if (!jobs[state]) return
    const [rank, id, rawText, duration = 180000] = jobs[state]
    const text = personaJobText(this.prefs, state, rawText)
    this.sessions.set(session, { rank, id, text, kind: state, until: now + duration, at: now })
    this.routine = null
  }
  show(id, text, now, duration = 0) {
    const covered = Math.max(now, this.reaction?.until || 0)
    const resume = !this.prefs.nap && this.routine?.story && this.routine.until - covered > 3500
    if (!resume) this.routine = null
    const ms = this.items.get(id)?.ms || 2500
    this.reaction = {
      id,
      text,
      until: now + (duration || Math.ceil(6000 / ms) * ms),
      serial: ++this.serial,
    }
    if (resume) {
      // Consecutive taps extend only the newly covered part of the story.
      const delay = this.reaction.until - covered
      this.routine = { ...this.routine, until: this.routine.until + delay }
      this.next += delay
    } else this.next = this.reaction.until + 12000
  }
  showCare(id, text, now, tag = '暖心小叮嘱', duration = 9000) {
    const safeId = this.items.has(id) ? id : 'emo_lovestruck'
    this.show(safeId, text, now, duration)
    if (this.reaction) {
      this.reaction.care = true
      this.reaction.careTag = tag
    }
  }
  interact(action, value, now) {
    const p = this.prefs
    const waking = p.nap || this.asleep
    this.awakeUntil = now + 600000
    p.nap = false
    if (now - this.lastBond >= 10000) {
      p.bond++
      this.lastBond = now
    }
    if (['tap', 'stroke'].includes(action) && now - (this.mind.m.patted || 0) > 3000) this.mind.touch(now)
    switch (action) {
      case 'tap': {
        this.taps = now - this.lastTap < 850 ? this.taps + 1 : 1
        this.lastTap = now
        const zone = Object.hasOwn(pats, value) ? value : 'head'
        const context = tapContext[this.items.get(this.routine?.id)?.group]
        if (waking) this.show('wake', personaLine(p, 'wakeTap', '唔…我醒啦。'), now, 3500)
        else if (this.reaction?.care && this.reaction.until > now) {
          const ack = pickCareAck(p.persona)
          this.show(ack.action, ack.text, now, 4200)
          this.reaction.hearts = true
          return { ackedCare: true, text: ack.text }
        } else if (this.taps >= 4) this.show('dizzy', personaLine(p, 'dizzy', '等等，星星在转…'), now, 4000)
        else if (this.taps === 3) this.show('emo_shock_jump', personaLine(p, 'shock', '哇！'), now, 3000)
        else if (this.taps === 2) this.show('emo_ticklish', personaLine(p, 'tickle', '哈哈，好痒！'), now, 3200)
        else {
          const contextual = context && zone !== 'hold' && this.random() < 0.45
          const signature = this.mind.habit.pat
          const id =
            zone === 'head' && signature && !this.mind.m.recent.includes(signature) && this.random() < 0.65
              ? signature
              : this.mind.pickAction(contextual ? context : pats[zone], this.random)
          this.show(
            id,
            contextual
              ? personaLine(p, 'contextualTap', '一起呀！')
              : personaAnswer(p, zone, (l) => this.pick(l), this.pick(answers[zone])),
            now,
            Math.max(this.items.get(id).ms, 3500),
          )
        }
        break
      }
      case 'stroke':
        this.show('emo_lovestruck', personaLine(p, 'stroke', '再摸一会儿嘛。'), now, 4500)
        this.reaction.hearts = true
        break
      case 'feed': {
        const favorite = winner(this.mind.m.meals)
        const snack = snacks.includes(value)
          ? value
          : favorite && !this.mind.m.recent.includes(favorite) && this.random() < 0.35
            ? favorite
            : this.mind.pickAction(snacks, this.random)
        this.feedStreak = now - (this.lastFeedAt || 0) < 45000 ? (this.feedStreak || 0) + 1 : 1
        this.lastFeedAt = now
        const feedback = personaFeed(p, snack, {
          favorite: snack === favorite,
          full: this.feedStreak >= 3,
          random: this.random,
        })
        this.show(snack, feedback.text, now)
        if (feedback.hearts) this.reaction.hearts = true
        if (feedback.slot) this.reaction.feedSlot = feedback.slot
        this.mind.feed(this.reaction.id)
        break
      }
      case 'music':
        this.show(this.mind.pickAction(music, this.random), personaLine(p, 'music', '♪ 来一首！'), now, 16500)
        this.reaction.music = true
        break
      case 'chat': {
        const [id, text] = personaChat(p, value) || reply(value, (choices) => this.pick(choices))
        this.show(id, text, now, 9000)
        return text
      }
      case 'play':
        if (this.items.has(value)) this.show(value, this.items.get(value).title, now, 12000)
        break
      case 'surprise': {
        const id = this.mind.pickAction(this.rotation.ids, this.random)
        this.show(id, this.items.get(id).title, now)
        break
      }
      case 'nap':
        p.nap = !waking
        if (p.nap) this.mind.learn('lazy')
        if (p.nap) this.show('yawn', personaLine(p, 'nap', '先打个盹…'), now, 3200)
        else this.show('wake', personaLine(p, 'wakeNap', '睡得好香～'), now, 3500)
        break
      case 'focus':
        p.focusEnd = value ? now + value * 60000 : 0
        this.show(
          value ? 'dev_pomodoro' : 'emo_relieved',
          value
            ? personaLine(p, 'focusStart', '这段时间我陪你。')
            : personaLine(p, 'focusEnd', '先休息一下吧。'),
          now,
          4000,
        )
        break
      case 'hat':
        this.show('idle', hatLines[p.hat] || personaLine(p, 'hat', '这顶怎么样？'), now, 8000)
        break
      case 'land':
        this.show('idle', landingLine(p, 'land', this.random), now, 2600)
        break
      case 'win':
        this.show('sea_party_popper', '新纪录！', now)
        break
    }
  }
  settleStory(now) {
    const beat = this.routine
    if (!beat?.theme || now < beat.until) return
    this.routine = null
    if (beat.more) return
    this.mind.finish(beat.theme)
    if (beat.story) this.onStory?.(beat, now)
  }
  visual(now, { date = new Date(now), dragging = false, hidden = false, resting = false, companion } = {}) {
    const p = this.prefs
    if (p.focusEnd && now >= p.focusEnd) {
      p.focusEnd = 0
      p.focuses++
      this.show('sea_party_popper', '专注完成！伸个懒腰吧。', now, 12000)
    }
    const late = isNight(date)
    const wasAsleep = this.asleep
    this.asleep =
      p.nap ||
      companion?.id === 'life_bed_sleep' ||
      (!companion && p.autoSleep && late && now >= this.awakeUntil)
    for (const [sid, job] of this.sessions) if (now >= job.until) this.sessions.delete(sid)
    this.mind.update(now, this.asleep)
    const job =
      this.sessions.size && [...this.sessions.values()].sort((a, b) => b.rank - a.rank || b.at - a.at)[0]
    if (
      wasAsleep === true &&
      !this.asleep &&
      !dragging &&
      !hidden &&
      !companion &&
      !job &&
      !p.focusEnd &&
      !(this.reaction?.until > now)
    ) {
      this.show('stretch_tall', personaLine(p, 'wakeMorning', '早安，伸个懒腰～'), now, 3400)
    }
    this.settleStory(now)
    if (dragging) return { id: 'drag', text: personaLine(p, 'drag', '飞起来啦！') }
    if (this.reaction?.until > now) return this.reaction
    if (!p.nap && job) return job
    if (p.nap) return quietViews.life_bed_sleep
    if (companion) return companion
    if (p.focusEnd) return { id: Math.floor(now / 30000) % 2 ? 'dev_pomodoro' : 'desk_typing', text: '' }
    if (this.asleep) return quietViews.life_bed_sleep
    if (hidden || resting) return quietViews.idle
    if (this.routine?.until > now && (this.routine.id !== 'roam' || (p.roam && !p.mini)))
      return this.routine
    if (now >= this.next) {
      const walk =
        p.roam &&
        !p.mini &&
        !this.rotation.routes[this.member]?.story &&
        !this.mind.need &&
        !this.lastWalk &&
        this.random() < (this.mind.trait === 'lazy' ? 0.06 : p.activityLevel * 0.12)
      this.lastWalk = walk
      const beat = walk ? { id: 'roam' } : this.rotation.next(this.member, date, p.favorites, this.mind)
      if (!beat) {
        this.next = now + 3000
        return quietViews.idle
      }
      const { id } = beat
      const dwell = walk ? 4500 : duration(beat, this.items.get(id).ms, p.pace, this.random, this.mind)
      const thoughts = {
        life_water_plant: '小芽又长高了。',
        life_fishing: '嘘，有鱼！',
        life_paint_easel: '等我画完送给你。',
        life_post_letter: '今天的信寄给谁？',
        sea_telescope: '今晚有好多星星。',
        life_toast_pop: '早饭刚刚好！',
        desk_coffee: '也给你泡一杯？',
        life_kite: '风刚刚好～',
        dev_ai_chat: '先说清楚想做什么。',
        dev_pair_program: '你写，我来跑测试。',
        dev_test_suite: '先跑一遍再说。',
        dev_ctrl_z: '撤销，刚才那版更好。',
        code_coffee: '等构建的时候喝一口。',
        dev_semicolon: '原来少了一个分号。',
        dev_this_is_fine: '风扇比我先下班。',
        dev_lgtm: '这次真的可以合了。',
      }
      this.routine = { ...beat, text: thoughts[id] || '', until: now + dwell }
      this.next = now + dwell + (beat.more ? 0 : intermission(p, this.random, this.mind.trait))
      return this.routine
    }
    return quietViews.idle
  }
}
