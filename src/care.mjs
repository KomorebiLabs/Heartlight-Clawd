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

export function isWeekendDay(now = Date.now()) {
  const day = new Date(now).getDay()
  return day === 0 || day === 6
}

export function detectRitual(now = Date.now()) {
  const d = new Date(now)
  const mins = d.getHours() * 60 + d.getMinutes()
  if (mins >= 7 * 60 + 30 && mins <= 10 * 60 + 30) return 'morning'
  if (mins >= 11 * 60 + 45 && mins <= 13 * 60 + 15) return 'lunch'
  if (d.getDay() === 5 && mins >= 14 * 60 + 30 && mins <= 18 * 60) return 'friday'
  if ((d.getDay() === 0 || d.getDay() === 6) && mins >= 10 * 60 && mins <= 16 * 60) return 'weekend'
  if (mins >= 17 * 60 + 45 && mins <= 19 * 60 + 15) return 'sunset'
  if (mins >= 22 * 60 + 30 || mins < 5 * 60) return 'night'
  return null
}

export function sceneForTime(now = Date.now(), working = false) {
  const ritual = detectRitual(now)
  if (ritual) return ritual
  const hour = new Date(now).getHours()
  if (hour >= 14 && hour < 18) return working ? 'work' : 'hydrate'
  if (hour >= 18 && hour < 22) return 'sunset'
  if (hour >= 22 || hour < 6) return 'night'
  return working ? 'work' : 'cheer'
}

export const sceneTitles = {
  morning: '早间第一杯热饮',
  lunch: '午饭轻提醒',
  hydrate: '喝水护眼时刻',
  afternoon: '午后小充电',
  friday: '周五下午彩蛋',
  weekend: '周末慢生活',
  sunset: '傍晚收工问候',
  night: '深夜暖灯护眼',
  work: '并肩敲代码关怀',
  debug: '排错共情打气',
  cheer: '暖心小叮嘱',
  custom: '你的每日提醒',
}

// All built-in warm lines are intentionally crisp (<= 28 chars) so they render
// cleanly inside the 2-line desktop care bubble without any clipping.
export const careLibrary = {
  morning: {
    clawd: [
      ['code_coffee', '{owner}早安！给你留好第一杯热咖啡啦。'],
      ['desk_coffee', '新的一天慢慢来，先喝口热饮醒醒神吧。'],
      ['emo_nihao', '早呀 {owner}！阳光照进桌角，今天也一起加油。'],
      ['dev_coffee_to_code', '第一杯咖啡到位，先把最顺手的小事拿下！'],
      ['tea_sip', '早安～昨晚睡得好吗？今天不慌不忙。'],
      ['cook_pancake', '记得吃早饭哦，空着肚子很容易累的。'],
      ['emo_lovestruck', '早安！看到你开机坐下，今天就是好天气。'],
    ],
    sneki: [
      ['code_coffee', '嘶～早安 {owner}！第一杯热饮就位，状态全开！'],
      ['emo_nihao', '早呀！我已经盘在屏幕边等你开工啦。'],
      ['desk_coffee', '先喝口热的再敲键盘，今天一路绿灯！'],
      ['dev_coffee_to_code', '早安！别空腹冲刺，充好电咱们稳赢。'],
      ['emo_smug_shades', '早！墨镜戴好，今天的 Bug 见咱们就绕道。'],
      ['cook_pancake', '吃早饭没？吃饱才能跑满高帧率的一天呀！'],
      ['emo_high_five', '早安击掌！今天也一起把难题潇洒拿下！'],
    ],
  },
  lunch: {
    clawd: [
      ['life_noodle_slurp', '午饭时间到！先存个档，去吃口热乎的吧。'],
      ['life_dumpling_steam', '再忙也要按时吃午饭，吃饱才有灵感呀。'],
      ['cook_pancake', '{owner}该干饭啦！代码不会跑，饭凉了可惜。'],
      ['tea_talk', '中午好！离开屏幕歇会儿，让眼睛和胃开心。'],
      ['life_donut_toss', '午间能量补给：好好吃顿饭，顺便喝半杯水。'],
      ['life_noodle_slurp', '我帮你看着桌面，你安心去吃午饭吧！'],
      ['life_cake_strawberry', '中午吃点自己喜欢的，下午会轻松很多哦。'],
    ],
    sneki: [
      ['life_noodle_slurp', '嘶～午饭时间！快去补血，我替你守着终端！'],
      ['life_dumpling_steam', '干饭时间到啦 {owner}！吃饱下午才有力气。'],
      ['cook_pancake', '别硬撑着跳过午饭，吃顿热的比什么都管用！'],
      ['tea_talk', '中场休息！去吃点好吃的，顺便活动下肩膀。'],
      ['life_donut_toss', '嘶～能量槽见底啦，快去补充正餐吧！'],
      ['life_noodle_slurp', '先干饭再干活，今天中午想吃什么好东西？'],
      ['emo_thumbs_up', '去好好吃顿午饭，回来咱们继续优雅输出！'],
    ],
  },
  hydrate: {
    clawd: [
      ['tea_sip', '悄悄提醒：喝两口温水，润润嗓子吧～'],
      ['life_water_plant', '给小盆栽浇完水啦，{owner}也记得补水哦！'],
      ['stretch_tall', '盯屏幕好一会儿了，眺望远处 20 秒吧。'],
      ['sport_warmup', '眨眨眼、转转脖子，给眼睛放个小短假！'],
      ['tea_talk', '深呼吸一口，把耸起来的肩膀轻轻放下来。'],
      ['stretch_tall', '跟我一起举高手臂伸个大懒腰，超解乏！'],
      ['tea_sip', '水杯还满着吗？起来走两步接杯温水吧。'],
    ],
    sneki: [
      ['tea_sip', '嘶～补水警报！快喝两口温水防过热降频！'],
      ['life_water_plant', 'Go Green！看一眼绿色植物，再眨十下眼吧。'],
      ['stretch_tall', '快拉直背脊伸个大懒腰，颈椎会感谢你的！'],
      ['sport_warmup', '转转手腕活动一下，别让肌肉悄悄僵住啦。'],
      ['tea_talk', '盯屏太久会眼酸，看一眼窗外远方 20 秒！'],
      ['emo_wink', '站起来走两步接杯水，我帮你盯着屏幕！'],
      ['tea_sip', '身体才是最高配硬件，快给它续一口温水！'],
    ],
  },
  afternoon: {
    clawd: [
      ['life_cake_strawberry', '递你一块下午茶小蛋糕！今天推进好多啦。'],
      ['tea_sip', '下午容易犯困，起来接杯水醒醒神吧。'],
      ['stretch_tall', '久坐肩膀会变紧，伸个懒腰再接着做！'],
      ['emo_lovestruck', '下午光线暖暖的，靠椅背发呆一分钟也很好。'],
      ['sport_warmup', '动动脖子和手腕，三十秒把精力拉回来！'],
      ['life_water_plant', '桌角小叶子都在努力长大，你也很棒哦。'],
    ],
    sneki: [
      ['life_cake_strawberry', '下午能量包送达！今天节奏把握得超稳。'],
      ['tea_sip', '嘶～下午茶充电站！喝口水满血复活！'],
      ['stretch_tall', '犯困别硬扛，站起来拉伸半分钟立刻清醒！'],
      ['emo_wink', '歇三分钟再战，效率直接拉满！'],
      ['sport_warmup', '甩甩手腕松松肩，下午这局稳稳拿下！'],
      ['emo_thumbs_up', '已经干掉不少待办啦，给自己点个大赞！'],
    ],
  },
  friday: {
    clawd: [
      ['code_passed', '周五下午啦！上线前多跑遍测试稳稳迎周末！'],
      ['emo_high_five', '辛苦一整周啦 {owner}！准备过个舒服周末吧。'],
      ['emo_giggle', '周五改生产代码前，深呼吸想想周一再发？'],
      ['sea_sparkler_heart', '这周你已经很努力啦，周末好好犒劳自己！'],
      ['emo_thumbs_up', '周五倒计时！把关键改动存好档安心下班～'],
      ['tea_talk', '周五的下午茶格外香，不急不躁慢慢收尾。'],
    ],
    sneki: [
      ['emo_smug_shades', '嘶～周五防踩坑警报！非必要不动线上哦！'],
      ['emo_high_five', '扛过这一周啦 {owner}！周末模式全绿启动！'],
      ['code_passed', '测试全绿就可以准备收工，别给自己加戏～'],
      ['sea_sparkler_heart', '一周辛苦啦！今晚游戏、散步还是睡大觉？'],
      ['emo_giggle', '嘶～我盯着构建日志呢，绿了就一起欢呼！'],
      ['emo_thumbs_up', '这周每次坚持都算数，祝你周五超开心！'],
    ],
  },
  weekend: {
    clawd: [
      ['sea_sparkler_heart', '周末快乐！今天允许自己慢下来好好玩～'],
      ['life_cake_strawberry', '周末不催进度！晒晒太阳吃点甜的吧。'],
      ['vibe_headphones', '放首喜欢的歌，把这周的疲惫轻轻清零。'],
      ['tea_talk', '周末时光很珍贵，做一件纯粹开心的小事吧。'],
      ['emo_lovestruck', '不用总紧绷着，周末发发呆也很治愈呀！'],
      ['cook_pancake', '周末睡到自然醒的感觉是不是超幸福？'],
    ],
    sneki: [
      ['vibe_headphones', '嘶～周末模式上线！耳机戴好，尽情放松！'],
      ['emo_smug_shades', '周末别太卷啦，开心充电才是正经事！'],
      ['sea_sparkler_heart', '周末快乐 {owner}！今天打算玩点什么好玩的？'],
      ['life_cake_strawberry', '奖励自己一顿喜欢的，充满电下周再战！'],
      ['emo_giggle', '今天咱们只负责开心，不负责焦虑，嘶～'],
      ['emo_high_five', '周末也在桌角陪你摸鱼，超惬意！'],
    ],
  },
  sunset: {
    clawd: [
      ['tea_talk', '天色慢慢暗啦，记得吃晚饭，别把累带回家。'],
      ['stretch_tall', '辛苦一天啦 {owner}！松松肩膀准备收工吧。'],
      ['vibe_headphones', '傍晚放首歌，把白天的紧绷一点点卸下来。'],
      ['life_dumpling_steam', '晚饭吃了吗？照顾好胃比赶完待办更重要。'],
      ['emo_self_hug', '今天不管做完多少，你都很认真，抱抱自己。'],
      ['emo_thumbs_up', '没做完的留给明天的自己也完全没关系哦。'],
    ],
    sneki: [
      ['vibe_headphones', '嘶～傍晚切到放松频道！今天已经很猛了。'],
      ['life_dumpling_steam', '晚饭别凑合呀，热乎吃一顿才有力气开心。'],
      ['stretch_tall', '放下紧绷的肩膀吧 {owner}，今天打得很漂亮！'],
      ['tea_talk', '天黑啦，该下班就潇洒下班，我随时陪你。'],
      ['emo_self_hug', '哪怕今天有点波折也没关系，先好好歇歇！'],
      ['emo_high_five', '收工击掌！今晚留点时间给喜欢的事吧。'],
    ],
  },
  night: {
    clawd: [
      ['dev_dark_mode', '夜深啦，已切暖夜护眼。记得调柔屏幕亮度。'],
      ['tea_sip', '这么晚还在忙呀，喝口温水，收完就睡吧。'],
      ['code_sleep', '熬夜太伤精力，睡一觉灵感往往更清晰呢。'],
      ['emo_self_hug', '深夜桌角亮着暖灯，我安静陪你，别太累。'],
      ['life_bed_sleep', '眼睛酸了吧？眨眨眼，早点钻进温暖被窝哦。'],
      ['dev_dark_mode', '夜里别喝浓咖啡啦，温柔收尾，祝你好梦。'],
    ],
    sneki: [
      ['dev_dark_mode', '嘶～深夜护眼开启！把刺眼的光关小一点。'],
      ['code_sleep', '虽然我能通宵陪你，但更希望 {owner} 早点睡！'],
      ['tea_sip', '夜深了，喝口温水，收完这小步就关机吧。'],
      ['emo_self_hug', '深夜加班不孤单，我盘在屏幕边稳稳陪你。'],
      ['life_bed_sleep', '别和困意硬刚啦，睡饱明天效率翻倍，嘶～'],
      ['dev_dark_mode', '夜里适合温柔收尾，早点休息，明天见！'],
    ],
  },
  work: {
    clawd: [
      ['stretch_tall', '专注好久啦！眺望远处 20 秒护护眼吧。'],
      ['tea_sip', '写代码很投入呢～顺手喝两口水润润喉。'],
      ['sport_warmup', '记得放松下巴和肩膀，坐姿会舒服很多哦。'],
      ['dev_bug_squash', '卡壳别着急，起来倒杯水回来常常就通了！'],
      ['emo_thumbs_up', '看你这么认真，我也跟着干劲满满呢！'],
      ['emo_lovestruck', '不用一口气完美，每前进一步都很了不起。'],
    ],
    sneki: [
      ['stretch_tall', '嘶～久坐警报！快转脖子、眨眼、喝口水！'],
      ['dev_bug_squash', '遇到难缠 Bug？歇两分钟我帮你咬住它！'],
      ['tea_sip', '状态很专注嘛，快给身体续一口水分！'],
      ['sport_warmup', '肩膀耸起来了吧？深吸一口气，呼——松开！'],
      ['emo_thumbs_up', '一步步拆解难题的你超帅，全程给你加油！'],
      ['emo_high_five', '别忘随时保存进度！稳扎稳打肯定拿下。'],
    ],
  },
  debug: {
    clawd: [
      ['dev_bug_squash', '连续报错别心烦，深呼吸，咱们一条条拆开看！'],
      ['emo_self_hug', '报错只是代码在给线索，不是你的问题，抱抱！'],
      ['tea_sip', '卡在红字上时，先喝口水离屏 30 秒超管用！'],
      ['code_passed', '每个难缠 Bug 解决后都会变成你的勋章呢。'],
      ['emo_lovestruck', '慢慢来不着急，我陪你把这只小虫子抓出来。'],
      ['stretch_tall', '先松松眉头！换个角度看日志说不定一下就通。'],
    ],
    sneki: [
      ['dev_bug_squash', '嘶～这报错挺嚣张啊！歇口气咱们联手秒了它！'],
      ['emo_smug_shades', '别被红字带节奏！稳住心态，马上变雷蛇绿！'],
      ['tea_sip', '喝口水降降温，回头看一眼堆栈准能抓住元凶！'],
      ['emo_self_hug', '踩坑很正常，大神也是踩着报错一路通关的！'],
      ['code_passed', '越难调的 Bug 绿起来越爽，我在旁边给你助威！'],
      ['emo_high_five', '别灰心！拆小一点测试，咱们一定能过！'],
    ],
  },
  cheer: {
    clawd: [
      ['emo_lovestruck', '{owner} 每天都在悄悄变厉害，别忘夸夸自己！'],
      ['emo_self_hug', '不管今天快或慢，我都稳稳在桌角陪着你。'],
      ['sea_sparkler_heart', '送你一颗桌角小烟花！累了就摸摸我回血。'],
      ['emo_wink', '记得留点时间给自己发呆、喝水和开心呀。'],
      ['emo_high_five', '已经走这么远啦，深呼吸，一切都在变好！'],
      ['emo_heart_pound', '有你在屏幕前陪我度过今天，我觉得超安心。'],
    ],
    sneki: [
      ['sea_sparkler_heart', '嘶～热心播报：你今天也超棒，别怀疑自己！'],
      ['emo_high_five', '有我在桌角当啦啦队，烦心事随时告诉我！'],
      ['emo_lovestruck', '虽然我酷酷的，但每次见你开机我都超开心！'],
      ['emo_smug_shades', '别把压力全扛肩上，歇五分钟天塌不下来！'],
      ['emo_self_hug', '有点累就允许自己慢一点，我一直都在呢。'],
      ['emo_thumbs_up', '多喝水多笑一笑，双主角永远站在你这边！'],
    ],
  },
}

// Short partner echoes so Clawd and Sneki can playfully chime in together.
export const careEchoes = {
  clawd: {
    morning: ['emo_nihao', '我也要一起说早安！'],
    lunch: ['life_noodle_slurp', '我也饿啦，快去吃饭吧～'],
    hydrate: ['tea_sip', '附议！我也刚喝了一口水。'],
    friday: ['emo_giggle', '周一再上线最稳妥啦！'],
    night: ['dev_dark_mode', '嗯嗯，早点睡对眼睛好哦。'],
    debug: ['dev_bug_squash', '我举着小黄鸭在旁边帮忙！'],
    default: ['emo_lovestruck', '我也一样站在你这边哦！'],
  },
  sneki: {
    morning: ['emo_smug_shades', '嘶～双倍元气送达！'],
    lunch: ['life_dumpling_steam', '干饭不积极，写码没力气！'],
    hydrate: ['life_water_plant', '嘶～我帮你盯屏，快眨眨眼！'],
    friday: ['code_passed', '绿了就收工，绝不加班！'],
    night: ['code_sleep', '嘶～听它的，早点关机充电！'],
    debug: ['dev_bug_squash', '别怕，我帮你把 Bug 咬住！'],
    default: ['emo_high_five', '嘶～双主角一起给你加满血！'],
  },
}

export const careAckReplies = {
  clawd: [
    ['emo_lovestruck', '嘿嘿，收下就算数哦，照顾好自己！'],
    ['sea_sparkler_heart', '太好啦！看到你回应我开心一整天～'],
    ['emo_heart_pound', '嗯嗯！记得真的去喝口水或歇一小会哦。'],
    ['emo_high_five', '约定好啦，今天也要温柔对待自己！'],
  ],
  sneki: [
    ['emo_lovestruck', '嘶～这就对了！能量值瞬间 +100！'],
    ['emo_high_five', '击掌成交！有事随时喊咱们双主角！'],
    ['sea_sparkler_heart', '哼哼，算你听劝，状态稳稳全绿！'],
    ['emo_thumbs_up', '收到你的回电啦，继续一起轻松通关！'],
  ],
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

export function pickCareEcho(scene, partnerPersona = 'clawd') {
  const role = partnerPersona === 'sneki' ? 'sneki' : 'clawd'
  const map = careEchoes[role]
  const [action, text] = map[scene] || map.default
  return { action, text }
}

export function pickCareAck(persona = 'clawd') {
  const role = persona === 'sneki' ? 'sneki' : 'clawd'
  const list = careAckReplies[role]
  const [action, text] = list[Math.floor(Math.random() * list.length)]
  return { action, text }
}

export function validReminders(list) {
  return (
    Array.isArray(list) &&
    list.length <= 3 &&
    list.every(
      (r) =>
        r &&
        typeof r.time === 'string' &&
        /^\d{2}:\d{2}$/.test(r.time) &&
        Number(r.time.slice(0, 2)) < 24 &&
        Number(r.time.slice(3, 5)) < 60 &&
        typeof r.text === 'string' &&
        r.text.trim().length > 0 &&
        r.text.trim().length <= 28,
    )
  )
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
    .slice(0, 64)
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
      : '你是桌宠「Clawd」（像素小螃蟹），性格温柔、细心、治愈，像桌角一束裹着心的光。'
  const extra = config.personaHint ? '额外叮嘱风格：' + String(config.personaHint).slice(0, 120) : ''
  const sys = [
    roleDesc,
    '你正在用户的电脑桌面陪伴对方，称呼对方为「' + (opts.owner || '你') + '」。',
    '请用自然、真诚、简短的中文回复，控制在 26 个字以内（适合桌面小气泡一次读完），不要使用 Markdown 或引号。',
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

export function inHourWindow(hour, from = 9, to = 22) {
  return from <= to ? hour >= from && hour <= to : hour >= from || hour <= to
}

export function buildChimeLine(hour, persona = 'clawd') {
  const sneki = persona === 'sneki'
  const hh = String(hour).padStart(2, '0') + ':00'
  if (hour === 9) return sneki ? '嘶～09:00 啦，今天也全绿开局！' : '铛铛～09:00 啦，元气开启新一天！'
  if (hour === 12) return sneki ? '嘶～12:00 整！快去干饭回血！' : '铛铛～12:00 啦，午饭时间到！'
  if (hour === 15) return sneki ? '15:00 下午茶时刻，嘶～喝口水吧！' : '15:00 啦，起来喝杯下午茶歇会儿～'
  if (hour === 18) return sneki ? '嘶～18:00 啦，别忘吃晚饭哦！' : '铛铛～18:00 啦，辛苦一天记得吃晚饭！'
  if (hour >= 22) return sneki ? hh + ' 啦，准备收工早点盘窝睡觉！' : hh + ' 啦，慢慢收尾准备早点休息哦～'
  return sneki ? '嘶～现在 ' + hh + ' 整，状态稳稳的！' : '铛铛～现在 ' + hh + ' 啦，记得眨眨眼！'
}

export function buildRestLine(workedMin, persona = 'clawd') {
  const m = Math.max(1, Math.round(workedMin))
  return persona === 'sneki'
    ? '嘶～已连用 ' + m + ' 分钟，起来活动 2 分钟护护眼！'
    : '已连续用电脑 ' + m + ' 分钟啦，起身伸个懒腰吧！'
}

export class CareEngine {
  constructor(llmStore, fetchImpl = globalThis.fetch, startAt = Date.now()) {
    this.llmStore = llmStore
    this.fetchImpl = fetchImpl
    this.recent = []
    this.ritualsDone = new Set()
    this.remindersDone = new Set()
    this.ritualDay = ''
    this.bootUntil = startAt + 90 * 1000
    this.nextAt = 0
    this.lastChimeKey = this.hourKey(startAt)
    this.activeSince = null
    this.lastRestAt = null
    this.lastRestTick = null
    this.busy = false
    this.latest = null
    this.history = []
    this.serial = 0
  }
  hourKey(now) {
    const d = new Date(now)
    return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate() + '-' + d.getHours()
  }
  dueSchedule(now, idleMs, prefs, quietState = false, persona = 'clawd') {
    if (this.busy || quietState || prefs.quiet || prefs.focusEnd) return null
    const d = new Date(now)
    const hKey = this.hourKey(now)
    if (hKey !== this.lastChimeKey) {
      this.lastChimeKey = hKey
      const grace = d.getMinutes() * 60000 + d.getSeconds() * 1000
      const from = Number.isInteger(prefs.chimeFrom) ? prefs.chimeFrom : 9
      const to = Number.isInteger(prefs.chimeTo) ? prefs.chimeTo : 22
      if (prefs.chimeEnabled !== false && grace <= 3 * 60000 && inHourWindow(d.getHours(), from, to)) {
        this.nextAt = Math.max(this.nextAt || 0, now + 12 * 60000)
        return {
          scene: 'chime',
          customText: buildChimeLine(d.getHours(), persona),
          customTitle: '整点报时',
          customAction: 'emo_nihao',
        }
      }
    }
    const restMin = Number.isInteger(prefs.restMinutes) ? prefs.restMinutes : 45
    const awayMs = 5 * 60000
    const slept = this.lastRestTick != null && now - this.lastRestTick >= awayMs
    this.lastRestTick = now
    if (idleMs >= awayMs || slept) {
      this.activeSince = null
      this.lastRestAt = null
      if (idleMs >= awayMs) return null
    }
    if (this.activeSince == null) this.activeSince = now - Math.min(idleMs, awayMs)
    if (restMin > 0) {
      const dueAt =
        this.lastRestAt != null ? this.lastRestAt + 20 * 60000 : this.activeSince + restMin * 60000
      if (now >= dueAt) {
        this.lastRestAt = now
        this.nextAt = Math.max(this.nextAt || 0, now + 12 * 60000)
        const worked = Math.max(restMin, Math.round((now - this.activeSince) / 60000))
        return {
          scene: 'rest',
          customText: buildRestLine(worked, persona),
          customTitle: '休息提醒',
          customAction: 'stretch_tall',
        }
      }
    }
    return null
  }
  resetDay(now) {
    const day = localDay(now)
    if (this.ritualDay !== day) {
      this.ritualDay = day
      this.ritualsDone.clear()
      this.remindersDone.clear()
      this.history = []
    }
  }
  dueReminder(now, reminders = []) {
    if (!Array.isArray(reminders) || !reminders.length) return null
    this.resetDay(now)
    const d = new Date(now)
    const hhmm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
    for (const r of reminders) {
      if (!r?.time || !r?.text) continue
      const key = r.time + '|' + r.text
      if (r.time === hhmm && !this.remindersDone.has(key)) {
        this.remindersDone.add(key)
        return { scene: 'custom', customText: r.text.trim(), reminderKey: key }
      }
    }
    return null
  }
  due(now, prefs, quietState = false) {
    if (this.busy || quietState || prefs.quiet || prefs.focusEnd) return null
    const reminder = this.dueReminder(now, prefs.careReminders)
    if (reminder) return reminder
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
  async generate({
    scene,
    persona = 'clawd',
    name = 'Clawd',
    owner = '你',
    now = Date.now(),
    ritual = false,
    userMessage = '',
    customText = '',
    customTitle = '',
    customAction = '',
  }) {
    this.resetDay(now)
    const chosenScene = scene || sceneForTime(now, false)
    let action = 'emo_lovestruck'
    let text = ''
    let title = sceneTitles[chosenScene] || '暖心小叮嘱'
    let source = 'builtin'

    if (customText) {
      action = customAction || 'emo_nihao'
      text = customText.slice(0, 32)
      title = customTitle || sceneTitles[chosenScene] || sceneTitles.custom
      source = chosenScene === 'chime' || chosenScene === 'rest' ? 'schedule' : 'reminder'
    } else {
      const built = pickBuiltInCare(chosenScene, persona, owner, this.recent)
      this.recent.push(built.raw)
      if (this.recent.length > 16) this.recent.shift()
      action = built.action
      text = built.text
      title = userMessage ? '暖心回应' : built.title
      const cfg = this.llmStore?.config
      if (cfg?.enabled && cfg.baseUrl && cfg.model) {
        try {
          text = await requestLlmCare(cfg, { scene: chosenScene, persona, owner, userMessage }, this.fetchImpl)
          source = 'llm'
        } catch {
          // Silently degrade to built-in warm library so care never breaks or stalls.
        }
      }
    }

    if (ritual) this.ritualsDone.add(chosenScene)
    const entry = {
      id: ++this.serial,
      at: now,
      name,
      persona,
      scene: chosenScene,
      title,
      action,
      text,
      source,
      acked: false,
      echo: null,
    }
    if (!userMessage) {
      this.latest = entry
      this.history.unshift(entry)
      if (this.history.length > 6) this.history.pop()
    }
    return entry
  }
  attachEcho(entryId, partnerName, partnerPersona, text) {
    const item = this.history.find((e) => e.id === entryId) || (this.latest?.id === entryId ? this.latest : null)
    if (item) item.echo = { name: partnerName, persona: partnerPersona, text }
  }
  acknowledge(entryId) {
    const item =
      (entryId ? this.history.find((e) => e.id === entryId) : this.latest) || this.latest
    if (!item || item.acked) return null
    item.acked = true
    return { entry: item, reply: pickCareAck(item.persona) }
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
