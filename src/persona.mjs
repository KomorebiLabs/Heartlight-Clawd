// Character-specific voice and micro-details for dual-lead mascots (Clawd & Razer Sneki Snek).
// Pure data lookup, zero timers, zero runtime cost when persona is unset.

const SNEKI_ANSWERS = {
  head: ['嘶嘶～轻一点啦。', '鳞片顺滑吧？', '再摸摸小脑袋～', '头顶亮绿灯啦！'],
  hand: ['尾巴尖跟你击掌！', '抓到我尾巴啦！', '嘶～小心别踩到尾巴哦。', '来，击个酷酷的掌！'],
  belly: ['肚皮好痒，嘶哈哈！', '刚盘好就被你戳散啦…', '绿肚皮暖乎乎的～', '嘿嘿，今天没偷吃哦！'],
  hold: ['盘在你手腕上暖一会儿。', '卷起来抱抱！', '嘶～最喜欢这样了。', '给你当一会儿手腕暖手宝～'],
}

export const SNEKI_CHAT = [
  [/雷蛇|sneki|小蛇|小绿蛇|snek/i, 'emo_nihao', '嘶嘶～雷蛇小绿蛇 Sneki 随时待命！'],
  [/环保|种树|森林|地球|go green/i, 'life_water_plant', '一起种树保护森林吧，Go Green！'],
  [/rgb|chroma|灯效|电竞|帧率|游戏/i, 'emo_smug_shades', 'Chroma 幻彩开满，帧率拉满，嘶！'],
  [/耳机|北海巨妖|听歌|音乐/i, 'vibe_headphones', '戴上北海巨妖耳机，嘶嘶～开听！'],
  [/键盘|鼠标|外设|灵刃|笔记本/i, 'dev_terminal', '青轴敲起来清脆得很，咱们效率起飞！'],
  [/clawd|螃蟹|搭档|伙伴/i, 'emo_high_five', 'Clawd 超靠谱的，我俩双主角默契拉满！'],
  [/早安|早上好|早呀|早/i, 'code_coffee', '嘶～早安！热饮就位，今天全绿通关！'],
  [/晚安|睡觉|好困|熬夜/i, 'life_bed_sleep', '晚安啦～早点盘进被窝，明天继续并肩！'],
  [/bug|报错|出错|红字|崩溃/i, 'dev_bug_squash', '嘶！别怕红字，我帮你把这只 Bug 咬住！'],
  [/写代码|加班|工作|vibe|claude/i, 'dev_terminal', '我盘在屏幕边替你盯终端，稳稳推进！'],
  [/累|辛苦|烦|难过|压力|抱抱/i, 'emo_self_hug', '嘶～允许自己慢一点，盘过来抱抱你！'],
  [/可爱|帅|酷|厉害|棒|夸/i, 'emo_smug_shades', '哼哼，那必须的，你其实比我还酷！'],
  [/吃饭|干饭|午饭|晚饭|饿|奶茶|咖啡/i, 'life_noodle_slurp', '嘶～快去补血干饭，我替你守着工位！'],
  [/下班|周末|放假|摸鱼|发版|上线/i, 'code_passed', '测试全绿就可以潇洒收工，周末快乐！'],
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
      music: '♪ 戴上北海巨妖摇起来！',
      drag: '嘶！尾巴腾空啦！',
      tickle: '嘶哈哈，别挠七寸啦！',
      shock: '哇嘶！尾巴都要炸毛啦！',
      dizzy: '嘶…盘成蚊香圈在转…',
      wantPat: '嘶～可以摸摸小绿头吗？',
      jealous: '哼嘶，也有我的份对吧！',
      contextualTap: '嘶～一起来！',
      focusStart: '嘶～开启专注护航，全绿稳赢！',
      focusEnd: '专注收工，伸展一下吧！',
      hat: '嘶～这造型够不够酷？',
    }[key] || fallback
  )
}

export function personaAmbientLine(kind, observer, source, fallbackText) {
  const obsSneki = isSneki(observer.life.prefs)
  const srcSneki = isSneki(source.life.prefs)
  if (!obsSneki && !srcSneki) return fallbackText
  if (kind === 'fall' && obsSneki) return '嘶～差点用尾巴接住你！'
  if (kind === 'yawn' && obsSneki) return '嘶…被你传染打哈欠了…'
  if (kind === 'climb' && !obsSneki && srcSneki) return '小蛇爬窗真溜！'
  if (kind === 'grab' && !obsSneki && srcSneki) return '小绿蛇飞起来啦！'
  if (kind === 'overwork' && obsSneki) return '嘶～喝杯热茶歇会儿，别烧了显卡！'
  if (kind === 'bloom' && obsSneki) return 'Go Green！小花开啦！'
  return fallbackText
}
