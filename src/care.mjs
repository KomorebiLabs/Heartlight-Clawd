import fs from 'node:fs'
import path from 'node:path'
import { localDay } from './journal.mjs'

export const careModes = {
  off: '关闭主动关心',
  gentle: '温和关心（约 45 分钟）',
  warm: '热情关心（约 25 分钟）',
}

export const careIntervals = {
  off: Infinity,
  gentle: 45 * 60 * 1000,
  warm: 25 * 60 * 1000,
}

export const themeModes = {
  auto: '深夜自动暖夜（20:00–06:00）',
  system: '跟随系统外观',
  light: '暖纸日间',
  dark: '暖夜书房',
}

export function resolveTheme(theme, now = Date.now(), systemDark = false) {
  if (theme === 'dark') return 'dark'
  if (theme === 'light') return 'light'
  if (theme === 'system') return systemDark ? 'dark' : 'light'
  const hour = new Date(now).getHours()
  return hour >= 20 || hour < 6 ? 'dark' : 'light'
}

export function isFridayAfternoon(now = Date.now()) {
  const d = new Date(now)
  const mins = d.getHours() * 60 + d.getMinutes()
  return d.getDay() === 5 && mins >= 14 * 60 + 30 && mins <= 18 * 60
}

export function detectRitual(now = Date.now()) {
  const d = new Date(now)
  const mins = d.getHours() * 60 + d.getMinutes()
  if (mins >= 7 * 60 + 30 && mins <= 10 * 60 + 30) return 'morning'
  if (mins >= 11 * 60 + 45 && mins <= 13 * 60 + 15) return 'lunch'
  if (d.getDay() === 5 && mins >= 14 * 60 + 30 && mins <= 18 * 60) return 'friday'
  if (mins >= 22 * 60 + 30 || mins < 5 * 60) return 'night'
  return null
}

export function sceneForTime(now = Date.now(), working = false) {
  const ritual = detectRitual(now)
  if (ritual) return ritual
  const hour = new Date(now).getHours()
  if (hour >= 14 && hour < 18) return working ? 'work' : 'afternoon'
  if (hour >= 18 && hour < 22) return 'evening'
  if (hour >= 22 || hour < 6) return 'night'
  return working ? 'work' : 'cheer'
}

export const sceneTitles = {
  morning: '早间第一杯热饮',
  lunch: '午饭轻提醒',
  afternoon: '午后小充电',
  friday: '周五下午彩蛋',
  evening: '傍晚收工问候',
  night: '深夜暖灯护眼',
  work: '并肩敲代码关怀',
  cheer: '暖心小叮嘱',
}

// Built-in rich, offline, warm care library for both Clawd and Sneki.
export const careLibrary = {
  morning: {
    clawd: [
      ['code_coffee', '{owner}早安！给你留好第一杯热咖啡，今天也会顺顺利利。'],
      ['desk_coffee', '新的一天开始啦，别急着赶路，先喝口热饮醒醒神吧。'],
      ['emo_nihao', '早呀 {owner}！阳光照进桌角了，今天也由我陪你一起慢慢做。'],
      ['dev_coffee_to_code', '第一杯咖啡到位！先把最想做的那件小事稳稳拿下吧。'],
      ['tea_sip', '早安～昨晚睡得好吗？深呼吸一口，今天不慌不忙。'],
      ['cook_pancake', '记得吃早饭哦！空着肚子写代码会很容易累的。'],
    ],
    sneki: [
      ['code_coffee', '嘶～早安 {owner}！第一杯热饮已就位，今天也状态全开！'],
      ['emo_nihao', '早呀！我已经盘好在屏幕边等你开工了，今天拿下它！'],
      ['desk_coffee', '先喝口热的再敲键盘，充好电咱们一路绿灯！'],
      ['dev_coffee_to_code', '早安！今天也要像雷蛇灯效一样稳稳发亮，别空腹冲刺哦。'],
      ['emo_smug_shades', '早！墨镜戴好、热饮端好，今天的 Bug 看见咱们都得绕道走。'],
      ['cook_pancake', '吃早饭了没？不吃早饭可跑不动高帧率的一天呀，嘶～'],
    ],
  },
  lunch: {
    clawd: [
      ['life_noodle_slurp', '午饭时间到啦！先把手头的活存个档，去吃口热乎的吧。'],
      ['life_dumpling_steam', '咕噜咕噜…再忙也要按时吃午饭，吃饱了下午才有灵感呀。'],
      ['cook_pancake', '{owner}，该去干饭啦！代码不会跑，热饭凉了就可惜了。'],
      ['tea_talk', '中午好！离开屏幕歇二十分钟，让眼睛和胃都开心一下。'],
      ['life_donut_toss', '午间能量补给提醒：好好吃顿饭，顺便喝半杯温水哦。'],
      ['life_noodle_slurp', '我帮你看着桌面，你安心去吃午饭，回来再接着并肩！'],
    ],
    sneki: [
      ['life_noodle_slurp', '嘶～午饭时间！快放下键盘去补血，我替你守着终端！'],
      ['life_dumpling_steam', '干饭时间到啦 {owner}！吃饱喝足下午才有力气秒杀难题。'],
      ['cook_pancake', '别硬撑着跳过午饭呀，吃顿热的比多敲十行代码管用多了！'],
      ['tea_talk', '中场休息！去吃点喜欢的，顺便站起来把肩膀活动开。'],
      ['life_donut_toss', '嘶～能量槽快见底啦，快去补充正餐，我在这儿等你回来。'],
      ['life_noodle_slurp', '先干饭再干活！今天中午想吃点什么好吃的呀？'],
    ],
  },
  afternoon: {
    clawd: [
      ['tea_sip', '下午容易犯困，起来接杯温水、看一眼窗外远方吧。'],
      ['life_cake_strawberry', '给你递一块下午茶小蛋糕！已经完成不少事啦，给自己点个赞。'],
      ['stretch_tall', '久坐肩膀会悄悄变紧，跟我一起把双臂举高伸个懒腰吧！'],
      ['life_water_plant', '给桌角小盆栽浇了水，也提醒 {owner} 喝两口水润润嗓子～'],
      ['sport_warmup', '动动脖子和手腕，三十秒就能把下午的精力拉回来！'],
      ['emo_lovestruck', '下午的光线暖暖的，累了就靠着椅背发呆一分钟也没关系。'],
    ],
    sneki: [
      ['tea_sip', '嘶～下午茶充电站！喝口水，别让大脑过热降频啦。'],
      ['stretch_tall', '快跟我一起拉直背脊伸个大懒腰，久坐对颈椎可不友好！'],
      ['life_cake_strawberry', '下午能量包送达！已经推进好多进度了，你超稳的。'],
      ['sport_warmup', '转转手腕活动一下，状态回满咱们再继续优雅输出！'],
      ['life_water_plant', '嘶～Go Green！看一眼绿色植物，顺便喝几口温水吧。'],
      ['emo_wink', '有点犯困的话站起来走两步，我替你在桌面放哨！'],
    ],
  },
  friday: {
    clawd: [
      ['code_passed', '周五下午啦！上线前多跑一遍测试，稳稳当当迎接周末！'],
      ['emo_high_five', '辛苦一整周啦 {owner}！收好尾准备过个舒服的周末吧。'],
      ['emo_giggle', '友情提示：周五下午改一行小代码前，先深呼吸想想周一再发？'],
      ['sea_sparkler_heart', '这周你已经很棒很努力啦，周末一定要好好犒劳自己！'],
      ['emo_thumbs_up', '周五倒计时开始！把关键改动存好档，安心等下班～'],
      ['tea_talk', '周五的下午茶格外香，慢慢收尾，不急不躁。'],
    ],
    sneki: [
      ['emo_smug_shades', '嘶～周五下午防踩坑警报！非必要不乱动生产环境，稳赢周末！'],
      ['emo_high_five', '干得漂亮 {owner}！扛过这一周，周末模式即将全绿启动！'],
      ['code_passed', '测试全绿就可以准备收工啦，别在周五下午给自己加戏哦～'],
      ['sea_sparkler_heart', '一周辛苦啦！今晚可以放心放松，游戏、散步还是睡大觉？'],
      ['emo_giggle', '嘶～我盯着构建日志呢，绿了咱们就欢呼迎接周末！'],
      ['emo_thumbs_up', '这周的每一次坚持都算数，周五快乐！'],
    ],
  },
  evening: {
    clawd: [
      ['tea_talk', '天色慢慢暗下来了，记得吃晚饭，别把工作情绪带进晚风里。'],
      ['stretch_tall', '辛苦一天啦 {owner}！松松肩膀，今晚留点时间给喜欢的事吧。'],
      ['vibe_headphones', '傍晚放首喜欢的歌吧，把白天的紧绷一点点卸下来。'],
      ['life_dumpling_steam', '晚饭吃了吗？照顾好自己的胃，比赶完所有待办更重要。'],
      ['emo_self_hug', '今天不管完成了多少，你都已经很认真了，抱抱辛苦的自己。'],
      ['emo_thumbs_up', '收工节奏启动～还没做完的留给明天的自己也完全没关系。'],
    ],
    sneki: [
      ['vibe_headphones', '嘶～傍晚切到放松频道！戴上耳机歇会儿，今天已经很猛了。'],
      ['life_dumpling_steam', '晚饭时间别忘了自己呀，热乎乎吃一顿才有力气开心。'],
      ['stretch_tall', '把紧绷的肩膀放下来吧 {owner}，今天这局你打得很漂亮！'],
      ['tea_talk', '夜幕降临，该下班就潇洒下班，我随时在桌角陪着你。'],
      ['emo_self_hug', '哪怕今天有点波折也没关系，明天又是全新一局，先歇歇！'],
      ['emo_high_five', '今天辛苦啦，击个掌！晚上好好给自己充个电。'],
    ],
  },
  night: {
    clawd: [
      ['dev_dark_mode', '夜深啦，已经切换护眼暖夜模式。记得调柔屏幕亮度哦。'],
      ['tea_sip', '这么晚还在忙呀，喝口温水，把手头这一小步收完就去睡吧。'],
      ['code_sleep', '熬夜太伤精力啦，剩下的灵感睡一觉醒来往往会更清晰呢。'],
      ['emo_self_hug', '深夜的桌角亮着小灯，我会安安静静陪着你，别太勉强自己。'],
      ['life_bed_sleep', '眼睛有点酸了吧？眨眨眼看看远处，早点钻进温暖被窝哦。'],
      ['dev_dark_mode', '夜里别喝太浓的咖啡啦，温柔收尾，祝你今晚有个好梦。'],
    ],
    sneki: [
      ['dev_dark_mode', '嘶～深夜护眼开启！把刺眼的光关小一点，别把眼睛累坏啦。'],
      ['code_sleep', '虽然我也能通宵陪你，但还是希望 {owner} 趁早休息充好电！'],
      ['tea_sip', '夜深了，喝一口温水，收完这一小段咱们就各自关机睡觉吧。'],
      ['emo_self_hug', '深夜独自加班不孤单，我盘在屏幕边陪你把这段路走稳。'],
      ['life_bed_sleep', '别和困意硬刚啦，睡饱一觉明天效率直接翻倍，嘶～'],
      ['dev_dark_mode', '夜里安静下来很适合收尾，早点睡，明天继续闪闪发光！'],
    ],
  },
  work: {
    clawd: [
      ['stretch_tall', '连续专注好一会儿啦！遵循 20-20-20 法则，眺望远处 20 秒吧。'],
      ['tea_sip', '写代码很投入呢～顺手喝两口水，别让嘴唇干掉啦。'],
      ['sport_warmup', '记得放松一下下巴和肩膀，稍微挺直背坐会舒服很多哦。'],
      ['dev_bug_squash', '遇到卡壳别着急，站起来倒杯水，回来常常一眼就看到答案！'],
      ['emo_thumbs_up', '看你这么认真，我也跟着干劲满满！稳稳推进就好。'],
      ['emo_lovestruck', '不用追求一口气做到完美，每往前推进一小步都很了不起。'],
    ],
    sneki: [
      ['stretch_tall', '嘶～久坐警报！快转转脖子、眨眨眼，顺便喝口水！'],
      ['dev_bug_squash', '卡在奇怪的 Bug 上了吗？歇两分钟，我帮你想办法咬住它！'],
      ['tea_sip', '状态很专注嘛，不过身体才是最高配的硬件，快补点水分！'],
      ['sport_warmup', '肩膀不知不觉耸起来了吧？深吸一口气，呼——松下来！'],
      ['emo_thumbs_up', '一步一步拆解难题的你超帅，我在旁边给你全程加油！'],
      ['emo_high_five', '别忘记保存进度哦！稳扎稳打，咱们肯定能拿下。'],
    ],
  },
  cheer: {
    clawd: [
      ['emo_lovestruck', '突然想告诉你：{owner} 每天都在悄悄变厉害，别忘了夸夸自己！'],
      ['emo_self_hug', '不管今天节奏快还是慢，我都一直在这个桌角稳稳陪着你。'],
      ['sea_sparkler_heart', '送你一颗桌角小烟花！累的时候摸摸我的头，我给你回血。'],
      ['emo_wink', '记得留一点点时间给自己发呆、喝水、做一件纯粹开心的小事。'],
      ['emo_high_five', '已经走了这么远啦，深呼吸，一切都在慢慢变好呢！'],
      ['emo_heart_pound', '有你在屏幕前陪我度过这一天，我觉得特别安心，谢谢你呀。'],
    ],
    sneki: [
      ['sea_sparkler_heart', '嘶～突然发来一条热心播报：你今天也超棒的，别怀疑自己！'],
      ['emo_high_five', '有我在桌角给你当外挂啦啦队，遇到烦心事直接告诉我！'],
      ['emo_lovestruck', '虽然我平时酷酷的，但每次看到你回来开机我都超开心！'],
      ['emo_smug_shades', '别把压力全扛在肩上，歇五分钟天塌不下来，状态好了才能赢！'],
      ['emo_self_hug', '如果今天有点累，就允许自己慢一点，我一直陪着你呢。'],
      ['emo_thumbs_up', '记得多喝水、多抬头笑一笑，咱们双主角永远站在你这边！'],
    ],
  },
}

export function pickBuiltInCare(scene, persona = 'clawd', owner = '你', recent = []) {
  const bucket = careLibrary[scene] || careLibrary.cheer
  const role = persona === 'sneki' ? 'sneki' : 'clawd'
  const list = bucket[role] || bucket.clawd
  const fresh = list.filter(([, text]) => !recent.includes(text))
  const pool = fresh.length ? fresh : list
  const [action, raw] = pool[Math.floor(Math.random() * pool.length)]
  const text = raw.replaceAll('{owner}', owner || '你')
  return { action, text, raw, scene, title: sceneTitles[scene] || '暖心小叮嘱', source: 'builtin' }
}

export function normalizeBaseUrl(raw) {
  const s = String(raw || '').trim().replace(/\/+$/, '')
  if (!s) return ''
  if (!/^https?:\/\//i.test(s)) throw Error('API 地址需以 http:// 或 https:// 开头。')
  return s
}

function cleanReply(text) {
  return String(text || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/^["'「『]+|["'」』]+$/g, '')
    .trim()
    .slice(0, 72)
}

export async function requestLlmCare(config, opts, fetchImpl = globalThis.fetch) {
  if (!config?.enabled) throw Error('LLM 开关未开启。')
  const baseUrl = normalizeBaseUrl(config.baseUrl)
  const model = String(config.model || '').trim()
  if (!baseUrl || !model) throw Error('请先填写完整的 API 地址与模型名称。')
  if (typeof fetchImpl !== 'function') throw Error('当前运行环境不支持网络请求。')

  const endpoint = /\/chat\/completions$/i.test(baseUrl) ? baseUrl : baseUrl + '/chat/completions'
  const roleDesc =
    opts.persona === 'sneki'
      ? '你是桌宠「Sneki」（雷蛇小绿蛇），性格酷酷的、热心肠、嘴硬心软，偶尔带一点可爱的“嘶～”或护眼/雷蛇绿梗。'
      : '你是桌宠「Clawd」（像素小螃蟹），性格温柔、细心、治愈，像桌角的一束木漏日。'
  const extra = config.personaHint ? '额外叮嘱风格：' + String(config.personaHint).slice(0, 120) : ''
  const sys = [
    roleDesc,
    '你正在用户的电脑桌面陪伴对方，称呼对方为「' + (opts.owner || '你') + '」。',
    '请用自然、真诚、简短的中文回复，不超过 42 个字，不要使用 Markdown 标题、列表或引号。',
    extra,
  ]
    .filter(Boolean)
    .join('\n')

  const userPrompt = opts.userMessage
    ? '用户刚才在小屋里对你说：「' + String(opts.userMessage).slice(0, 80) + '」。请用你的角色口吻温暖回应对方。'
    : '现在是「' +
      (sceneTitles[opts.scene] || '日常时刻') +
      '」，请主动向用户说一句真诚、具体、不油腻的关心或打气的话（例如喝水、护眼、放松、夸赞或共情）。'

  const headers = { 'Content-Type': 'application/json' }
  if (config.apiKey) headers.Authorization = 'Bearer ' + config.apiKey

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs || 8000)
  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.85,
        max_tokens: 96,
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: userPrompt },
        ],
      }),
    })
    if (!res.ok) throw Error('API 返回状态 ' + res.status)
    const data = await res.json()
    const reply = cleanReply(data?.choices?.[0]?.message?.content)
    if (!reply) throw Error('模型返回内容为空。')
    return reply
  } finally {
    clearTimeout(timer)
  }
}

// Keep user LLM credentials strictly in local userData/llm.json (never exported in home.json).
export class LlmConfigStore {
  constructor(filePath, cryptoStorage = null) {
    this.filePath = filePath
    this.crypto = cryptoStorage
    this.config = this.load()
  }
  load() {
    const fallback = { enabled: false, baseUrl: '', apiKey: '', model: '', personaHint: '' }
    try {
      if (!this.filePath || !fs.existsSync(this.filePath)) return fallback
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'))
      let apiKey = ''
      if (raw.apiKeyEnc && this.crypto?.isEncryptionAvailable?.()) {
        try {
          apiKey = this.crypto.decryptString(Buffer.from(raw.apiKeyEnc, 'base64'))
        } catch {
          apiKey = ''
        }
      } else if (typeof raw.apiKey === 'string') {
        apiKey = raw.apiKey
      }
      return {
        enabled: !!raw.enabled,
        baseUrl: typeof raw.baseUrl === 'string' ? raw.baseUrl : '',
        apiKey,
        model: typeof raw.model === 'string' ? raw.model : '',
        personaHint: typeof raw.personaHint === 'string' ? raw.personaHint.slice(0, 120) : '',
      }
    } catch {
      return fallback
    }
  }
  save(patch = {}) {
    const next = { ...this.config }
    if (patch.enabled !== undefined) next.enabled = !!patch.enabled
    if (patch.baseUrl !== undefined) {
      const cleaned = String(patch.baseUrl).trim()
      next.baseUrl = cleaned ? normalizeBaseUrl(cleaned) : ''
    }
    if (patch.model !== undefined) next.model = String(patch.model).trim().slice(0, 80)
    if (patch.personaHint !== undefined) next.personaHint = String(patch.personaHint).trim().slice(0, 120)
    if (patch.clearKey) next.apiKey = ''
    else if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) next.apiKey = patch.apiKey.trim()
    this.config = next

    if (this.filePath) {
      const disk = {
        enabled: next.enabled,
        baseUrl: next.baseUrl,
        model: next.model,
        personaHint: next.personaHint,
      }
      if (next.apiKey) {
        if (this.crypto?.isEncryptionAvailable?.()) {
          disk.apiKeyEnc = this.crypto.encryptString(next.apiKey).toString('base64')
        } else {
          disk.apiKey = next.apiKey
        }
      }
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
      fs.writeFileSync(this.filePath, JSON.stringify(disk, null, 2), 'utf8')
    }
    return this.publicView()
  }
  publicView() {
    return {
      enabled: this.config.enabled,
      baseUrl: this.config.baseUrl,
      model: this.config.model,
      personaHint: this.config.personaHint,
      hasKey: !!this.config.apiKey,
      encrypted: !!this.crypto?.isEncryptionAvailable?.(),
    }
  }
}

export class CareEngine {
  constructor(llmStore, fetchImpl = globalThis.fetch, startAt = Date.now()) {
    this.llmStore = llmStore
    this.fetchImpl = fetchImpl
    this.recent = []
    this.ritualsDone = new Set()
    this.ritualDay = ''
    this.bootUntil = startAt + 90 * 1000
    this.nextAt = 0
    this.busy = false
    this.latest = null
  }
  resetDay(now) {
    const day = localDay(now)
    if (this.ritualDay !== day) {
      this.ritualDay = day
      this.ritualsDone.clear()
    }
  }
  due(now, prefs, quietState = false) {
    if (this.busy || quietState || prefs.quiet || prefs.focusEnd) return null
    const mode = prefs.careMode || 'gentle'
    if (mode === 'off') return null
    if (now < this.bootUntil) return null
    this.resetDay(now)
    const ritual = detectRitual(now)
    if (ritual && !this.ritualsDone.has(ritual)) {
      return { scene: ritual, ritual: true }
    }
    const interval = careIntervals[mode] || careIntervals.gentle
    if (!this.nextAt) {
      this.nextAt = now + Math.min(interval, 15 * 60 * 1000)
      return null
    }
    if (now >= this.nextAt) return { scene: sceneForTime(now, prefs.mode === 'study'), ritual: false }
    return null
  }
  async generate({ scene, persona = 'clawd', name = 'Clawd', owner = '你', now = Date.now(), ritual = false, userMessage = '' }) {
    this.resetDay(now)
    const chosenScene = scene || sceneForTime(now, false)
    const built = pickBuiltInCare(chosenScene, persona, owner, this.recent)
    this.recent.push(built.raw)
    if (this.recent.length > 12) this.recent.shift()

    let text = built.text
    let source = 'builtin'
    const cfg = this.llmStore?.config
    if (cfg?.enabled && cfg.baseUrl && cfg.model) {
      try {
        text = await requestLlmCare(cfg, { scene: chosenScene, persona, owner, userMessage }, this.fetchImpl)
        source = 'llm'
      } catch {
        // Silently degrade to built-in warm library so care never breaks or stalls.
      }
    }
    if (ritual) this.ritualsDone.add(chosenScene)
    const entry = {
      at: now,
      name,
      persona,
      scene: chosenScene,
      title: userMessage ? '暖心回应' : built.title,
      action: built.action,
      text,
      source,
    }
    if (!userMessage) this.latest = entry
    return entry
  }
  scheduleNext(now, mode = 'gentle') {
    const interval = careIntervals[mode] || careIntervals.gentle
    this.nextAt = Number.isFinite(interval) ? now + interval : Infinity
  }
  async testConnection(persona = 'clawd', owner = '你') {
    const cfg = this.llmStore?.config
    if (!cfg?.baseUrl || !cfg?.model) throw Error('请先填写 API 地址和模型名，再点击测试。')
    const reply = await requestLlmCare(
      { ...cfg, enabled: true },
      { scene: 'cheer', persona, owner, timeoutMs: 8000 },
      this.fetchImpl,
    )
    return reply
  }
}
