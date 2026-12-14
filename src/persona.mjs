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

const LANDING_LINES = {
  clawd: {
    placed: [
      '轻轻落地。',
      '放得好稳呀～',
      '新座位挺舒服！',
      '哇，轻拿轻放满分！',
      '小爪子踩实啦！',
      '这儿刚刚好，谢谢～',
      '呼，稳当落位！',
      '收到，就在这儿待着～',
    ],
    soft: [
      '稳稳落地！',
      '完美着陆，10 分！',
      '超级英雄式落地！',
      '小脚一沾地就稳啦！',
      '安全降落任务栏！',
      '弹了一下，稳住啦！',
      '呼～差点没站稳！',
      '落地不带抖的！',
      '空中转体 360 度着陆！',
      '脚踏实地真舒服～',
    ],
    dizzy: [
      '转晕了…天在晃…',
      '呜哇…冒小星星啦！',
      '感觉世界在转圈圈…',
      '下次抛轻点嘛，晕乎乎…',
      '头晕眼花，扶我一下…',
      '刚刚是在坐过山车吗…',
      '诶，怎么有两个鼠标？',
      '稳住…地怎么还在动…',
    ],
    land: [
      '着陆！',
      '哒哒，安全着陆！',
      '跳下来啦！',
      '噗通，踩实地面！',
      '完美降落！',
      '落地完成～',
      '自由落体成功！',
      '回到桌面啦！',
    ],
    perch: [
      '这里视野真好。',
      '站高高，看风景！',
      '占据制高点啦！',
      '窗沿风景独好～',
      '在这儿俯瞰桌面！',
      '稳稳站上窗沿啦！',
      '上面空气真新鲜！',
    ],
    hero: [
      '超级英雄落地！帅吧！',
      '三点着地，气浪散开！',
      '轰！桌面震了一下！',
      '酷炫降临，满分姿势！',
      '气场拉满，稳稳接住！',
    ],
    splat: [
      '啪叽！脸先着地了…',
      '唔哇…地板口感一般…',
      '扁了扁了，帮我吹鼓…',
      '天旋地转，脸贴任务栏了…',
      '下次轻点甩嘛，摊成饼了…',
    ],
  },
  sneki: {
    placed: [
      '嘶～轻放得好舒服！',
      '盘好落位，稳得很！',
      '这位置视线不错，嘶！',
      '尾巴收好，落地满分！',
      '轻拿轻放，给你点绿赞！',
      '嘶嘶～新地盘归我啦！',
      '软软着陆，鳞片完好！',
      '就在这儿盘一会儿～',
    ],
    soft: [
      '滑行着陆，稳得很！',
      '嘶～完美落地，10 分！',
      '尾巴一卷就站稳啦！',
      '流畅降落，帧率拉满！',
      '嘶！轻功水上漂着陆！',
      '弹了一下，还是帅的！',
      '安全回巢，毫无破绽！',
      '丝滑落地，Chroma 满格！',
      '嘶～这记落地给几分？',
      '盘成弹簧缓冲成功！',
    ],
    dizzy: [
      '嘶…盘成蚊香圈啦…',
      '呜嘶…绿眼都在打转…',
      '尾巴和头分不清啦…',
      '刚刚起飞太快，嘶晕了…',
      '救命，屏幕在转圈圈…',
      '嘶…掉帧了，容我缓两秒…',
      '下次慢点甩嘛，头晕…',
      '哎呀，盘成一个死结了…',
    ],
    land: [
      '滑行着陆！',
      '嘶～安全落地！',
      '咻地滑下来啦！',
      '完美降落，嘶！',
      '丝滑触地！',
      '稳稳接住自己！',
      '回到任务栏啦，嘶～',
      '降落成功，0 误差！',
    ],
    perch: [
      '嘶～这制高点归我啦！',
      '居高临下盯终端！',
      '上面视野超赞，嘶！',
      '盘在窗沿刚刚好！',
      '嘶～高处视野真酷！',
      '占领窗口顶棚啦！',
      '俯瞰全场，雷蛇视角！',
    ],
    hero: [
      '嘶！超级英雄式盘地着陆！',
      '气浪炸开，Chroma 满格！',
      '轰嘶！震碎任务栏，满分！',
      '帅气三点着陆，鳞片闪光！',
      '从天而降，稳得像电竞椅！',
    ],
    splat: [
      '啪嘶！蛇饼摊平在桌上了…',
      '呜嘶…鼻尖砸任务栏啦…',
      '嘶…被拍成二维贴纸了…',
      '绿眼冒星星，容我缓两秒…',
      '盘成一滩绿油漆啦，嘶…',
    ],
  },
}

const lastLanding = new Map()

export function landingLine(prefs, kind = 'soft', random = Math.random) {
  const who = isSneki(prefs) ? 'sneki' : 'clawd'
  const pool = LANDING_LINES[who][kind] || LANDING_LINES[who].soft
  const key = who + ':' + kind
  const prev = lastLanding.get(key)
  const choices = pool.length > 1 && prev ? pool.filter((s) => s !== prev) : pool
  const picked = choices[Math.floor(random() * choices.length)] || pool[0]
  lastLanding.set(key, picked)
  return picked
}

const SNEKI_SNACKS = {
  life_toast_pop: {
    slots: ['snack', 'react', 'coffee'],
    lines: ['嘶～烤吐司外脆里软，香气扑鼻！', '咔嚓咬一口热吐司，能量拉满！', '烤得焦香刚刚好，嘶呜！'],
  },
  life_boba_straw: {
    slots: ['snack', 'pat', 'celebrate'],
    lines: ['吨吨吨！珍珠 Q 弹到尾巴都在晃！', '嘶～冰奶茶配写代码，帧率起飞！', '吸溜一口珍珠奶茶，幸福感拉满！'],
  },
  life_donut_toss: {
    slots: ['snack', 'play', 'react'],
    lines: ['甜甜圈刚好套在尾巴尖上，嘶哈哈！', '嘶呜！咬一口糖霜甜甜圈～', '这圈圈跟我盘起来好像！'],
  },
  life_cake_strawberry: {
    slots: ['pat', 'snack', 'celebrate'],
    lines: ['嘶～草莓奶油沾到鼻尖啦！', '酸酸甜甜的草莓蛋糕，绿眼发光！', '哇嘶，这一口甜进心坎里了！'],
  },
  life_dumpling_steam: {
    slots: ['snack', 'react', 'pat'],
    lines: ['嘶呼嘶呼～小心小笼包汤汁烫嘴！', '热腾腾的小笼包，一口一个！', '鲜到尾巴直晃，再来一笼！'],
  },
  life_apple_crunch: {
    slots: ['snack', 'play', 'celebrate'],
    lines: ['咔嚓！脆甜苹果最健康，Go Green！', '嘶～一口嘎嘣脆，提神醒脑！', '青脆爽口，鳞片都亮了一度！'],
  },
  cook_pancake: {
    slots: ['snack', 'pat', 'coffee'],
    lines: ['松饼淋满枫糖浆，软乎乎超满足！', '嘶呜～热乎松饼配桌角阳光，绝了！', '香气飘满整个桌面啦！'],
  },
  life_sushi_belt: {
    slots: ['snack', 'celebrate', 'react'],
    lines: ['嘶！一口炫掉整颗三文鱼寿司！', '回转寿司送到桌边，满分投喂！', '鲜美弹牙，尾巴打节拍！'],
  },
}

const SNEKI_FEED_FAVORITE = [
  '你还记得我最爱这个，嘶～开心到冒心！',
  '嘶呜！本命点心驾到，尾巴摇成小风扇！',
  '天哪是我最爱的！今天全绿守护你！',
]

const SNEKI_FEED_FULL = [
  '嘶～绿肚皮吃得圆滚滚啦，歇会儿再炫！',
  '嗝嘶～好满足，盘成一团消化一下！',
  '能量爆表啦！Chroma 绿灯亮满格！',
]

const lastFeed = new Map()

function pickFresh(key, list, random) {
  const prev = lastFeed.get(key)
  const choices = list.length > 1 && prev ? list.filter((s) => s !== prev) : list
  const picked = choices[Math.floor(random() * choices.length)] || list[0]
  lastFeed.set(key, picked)
  return picked
}

export function personaFeed(prefs, snack, { favorite = false, full = false, random = Math.random } = {}) {
  if (!isSneki(prefs)) {
    return {
      text: favorite ? '你还记得我爱吃这个！' : '啊呜！谢谢你。',
      hearts: !!favorite,
      slot: null,
    }
  }
  if (full) {
    const slot = pickFresh('sneki:fullSlot', ['pat', 'celebrate', 'shy', 'idle'], random)
    return { text: pickFresh('sneki:full', SNEKI_FEED_FULL, random), hearts: true, slot }
  }
  if (favorite) {
    const slot = pickFresh('sneki:favSlot', ['pat', 'celebrate', 'snack', 'react'], random)
    return { text: pickFresh('sneki:fav', SNEKI_FEED_FAVORITE, random), hearts: true, slot }
  }
  const entry = SNEKI_SNACKS[snack]
  if (entry) {
    const slot = pickFresh('sneki:slot:' + snack, entry.slots, random)
    const text = pickFresh('sneki:snack:' + snack, entry.lines, random)
    return { text, hearts: slot === 'pat', slot }
  }
  return {
    text: '嘶呜！能量补满啦，谢谢你。',
    hearts: false,
    slot: pickFresh('sneki:slot:any', ['snack', 'react', 'pat'], random),
  }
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
