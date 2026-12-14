// Character-specific voice and micro-details for dual-lead mascots (Clawd & Razer Sneki Snek).
// Pure data lookup, zero timers, zero runtime cost when persona is unset.

const SNEKI_ANSWERS = {
  head: ['嘶嘶～轻一点啦。', '鳞片顺滑吧？', '再摸摸小脑袋～'],
  hand: ['尾巴尖跟你击掌！', '抓到我尾巴啦！', '嘶～小心别踩到尾巴哦。'],
  belly: ['肚皮好痒，嘶哈哈！', '刚盘好就被你戳散啦…', '绿肚皮暖乎乎的～'],
  hold: ['盘在你手腕上暖一会儿。', '卷起来抱抱！', '嘶～最喜欢这样了。'],
}

const SNEKI_CHAT = [
  [/雷蛇|sneki|小蛇|小绿蛇|snek/i, 'emo_nihao', '嘶嘶～雷蛇小绿蛇 Sneki 随时待命！'],
  [/环保|种树|森林|地球|go green/i, 'life_water_plant', '一起种树保护森林吧，Go Green！'],
  [/rgb|灯效|电竞|外设|帧率|游戏/i, 'emo_smug_shades', 'RGB 开满，帧率拉满，嘶！'],
  [/耳机|北海巨妖|听歌|音乐/i, 'vibe_headphones', '戴上北海巨妖耳机，嘶嘶～开听！'],
]

const SNEKI_JOBS = {
  permission: '嘶！等你点确认哦！',
  error: '嘶…咬住这个 Bug 了！',
  limit: '额度告急啦，嘶…',
  wait: '嘶嘶，在等你看看。',
  compact: '把记忆盘起来压缩一下…',
  subagent: '叫上伙伴一起查！',
  plan: '盘起来想想架构方案…',
  todo: '更新待办清单中，嘶！',
  run: '终端全速运行中！',
  write: '狂敲雷蛇键盘写代码中…',
  read: '嘶嘶，钻进代码里看看。',
  search: '嘶嘶，搜遍整个代码库！',
  think: '盘成一团思考中…',
  start: '嘶嘶，Sneki 开工啦！',
  done: '测试全绿，雷蛇绿！',
  subdone: '嘶！资料查完啦！',
  bye: '收工盘回窝里，拜拜～',
}

export function isSneki(prefs) {
  return prefs?.persona === 'sneki'
}

export function personaAnswer(prefs, zone, pick, fallback) {
  if (isSneki(prefs) && SNEKI_ANSWERS[zone]) return pick(SNEKI_ANSWERS[zone])
  return fallback
}

export function personaChat(prefs, message) {
  if (!isSneki(prefs)) return null
  const match = SNEKI_CHAT.find(([pattern]) => pattern.test(message))
  return match ? match.slice(1) : null
}

export function personaJobText(prefs, state, fallback) {
  if (isSneki(prefs) && Object.hasOwn(SNEKI_JOBS, state)) return SNEKI_JOBS[state]
  return fallback
}

export function personaLine(prefs, key, fallback) {
  if (!isSneki(prefs)) return fallback
  return (
    {
      stroke: '嘶嘶～再来一会儿嘛。',
      feedFavorite: '你还记得我最爱这个，嘶！',
      feed: '嘶呜！能量补满啦，谢谢你。',
      wakeMorning: '嘶～盘着睡得好香，早安！',
      wakeTap: '唔嘶…我醒啦。',
      nap: '盘成一团打个盹…',
      wakeNap: '嘶～伸直身体好舒服！',
      land: '滑行着陆，稳得很！',
      music: '♪ 戴上耳机摇起来！',
      drag: '嘶！尾巴腾空啦！',
    }[key] || fallback
  )
}

export function personaAmbientLine(kind, observer, source, fallbackText) {
  const obsSneki = isSneki(observer.life.prefs)
  const srcSneki = isSneki(source.life.prefs)
  if (!obsSneki && !srcSneki) return fallbackText
  if (kind === 'fall' && obsSneki) return '嘶～差点用尾巴接住你！'
  if (kind === 'climb' && !obsSneki && srcSneki) return '小蛇爬窗真溜！'
  if (kind === 'grab' && !obsSneki && srcSneki) return '小绿蛇飞起来啦！'
  if (kind === 'overwork' && obsSneki) return '嘶～喝杯热茶歇会儿，别烧了显卡！'
  if (kind === 'bloom' && obsSneki) return 'Go Green！小花开啦！'
  return fallbackText
}
