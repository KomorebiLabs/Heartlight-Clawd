// The diary belongs to the household, not to one pet. Dates are local calendar
// dates at the time of the event, so moving a backup doesn't regroup its pages.
export const limits = { days: 7, moments: 12, pins: 12 }
export const stamps = {
  snack: ['点心时间', '亲手喂一次点心', '🍩', '日常'],
  love: ['掌心温度', '轻抚到冒出爱心', '💛', '日常'],
  chat: ['悄悄话', '在小屋和伙伴聊一次天', '💬', '日常'],
  hat: ['换装达人', '给桌宠戴上一款穿戴', '👑', '日常'],
  care: ['心光收藏', '收下一次暖心小叮嘱', '💌', '日常'],
  focus: ['并肩作战', '一起完成一轮专注', '⏱️', '陪伴'],
  friends: ['默契搭档', '同一对伙伴完成五次活动', '🤝', '陪伴'],
  peace: ['半块饼干', '见证一次和好', '🍪', '陪伴'],
  bloom: ['春天来信', '把花盆养到开花', '🌸', '陪伴'],
  rebound: ['借力一跳', '把弹力球投到蹦床上', '🏀', '玩耍'],
  climb: ['飞檐走壁', '让桌宠爬一次屏幕边缘', '🧗', '玩耍'],
  ceiling: ['引力失灵', '把桌宠甩到天花板倒挂', '🦇', '玩耍'],
  arcade: ['海湾冠军', '在游乐厅打破一次新纪录', '🎮', '玩耍'],
  input: ['键盘守护者', '桌宠稳稳站上输入框', '⌨️', '编程'],
  vibe: ['代码拍档', '和 Claude Code 完成一轮任务', '💻', '编程'],
  subagent: ['空降小分队', '召唤子代理伙伴协同工作', '🪂', '编程'],
  compact: ['轻装上阵', '吃撑后通过 /compact 瘦身', '✨', '编程'],
  week: ['七日之约', '相遇后的第七天或以后再见', '🗓️', '纪念'],
  month: ['一月朝夕', '相遇满三十个日历日', '🌙', '纪念'],
  hundred: ['百日相伴', '相遇满一百个日历日', '🏆', '纪念'],
}
const two = (n) => String(n).padStart(2, '0')
export function localDay(at) {
  const d = new Date(at)
  return [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-')
}
// Only check new data at the import boundary. Older exports have no diary.
export function validJournal(data) {
  if (data === undefined) return true
  const day = (value) => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)
  const entry = (e) =>
    e &&
    Number.isSafeInteger(e.id) &&
    e.id > 0 &&
    e.id <= data.serial &&
    Number.isFinite(e.at) &&
    typeof e.title === 'string' &&
    typeof e.text === 'string' &&
    (!e.stamp || Object.hasOwn(stamps, e.stamp)) &&
    Array.isArray(e.members) &&
    e.members.length <= 5 &&
    e.members.every((m) => m && Number.isInteger(m.id) && typeof m.name === 'string')
  const vibeOk =
    data?.vibe === undefined ||
    (data.vibe &&
      typeof data.vibe === 'object' &&
      day(data.vibe.day) &&
      ['tasks', 'subagents', 'errors', 'minutes'].every(
        (k) => Number.isSafeInteger(data.vibe[k]) && data.vibe[k] >= 0,
      ))
  return (
    data &&
    vibeOk &&
    Number.isSafeInteger(data.serial) &&
    data.stamps &&
    Object.keys(data.stamps).every(
      (key) => Object.hasOwn(stamps, key) && Number.isFinite(data.stamps[key]),
    ) &&
    Array.isArray(data.pins) &&
    data.pins.length <= limits.pins &&
    data.pins.every((e) => entry(e) && day(e.day)) &&
    Array.isArray(data.pages) &&
    data.pages.length <= limits.days &&
    data.pages.every(
      (p) =>
        p &&
        day(p.day) &&
        Number.isSafeInteger(p.total) &&
        Array.isArray(p.items) &&
        p.items.length <= limits.moments &&
        p.items.every(entry),
    )
  )
}
const lines = {
  小小乐队: '吉他和鼓声刚刚停下，就有人喊着再来一首。',
  早餐分享: '把刚出炉的吐司和一杯奶茶分着吃了。',
  一起拍照: '数到三的时候，有一只偷偷眨了眼。',
  热身练习: '一起热了身，还轮流给对方加油。',
  并肩自习: '一只看书，一只记笔记，最后一起伸了个懒腰。',
  泡泡游戏: '刚吹出最大的泡泡，啪的一声，笑成了一团。',
  河边垂钓: '钓上来一条小金鱼，又交换了钓竿。',
  海湾舞会: '拿小屋当舞台，跳到礼花都落了下来。',
  借你肩膀: '在难过的伙伴身边坐了一会儿，递上一杯热饮。',
  午睡奇袭: '刚才还在追着跑，一块饼干就哄好了。',
  友谊赛: '差一点就同时冲线了。约好下次再比。',
  排队散步: '排着小队去散步，中途停下来拍了张照。',
  沙发读书会: '书看了一半，另一半时间用来喝茶聊天。',
  一起做早餐: '一只烤面包，另一只帮忙洗盘子。',
  围炉聊天: '守着小火堆，一边喝热饮一边聊天。',
  电脑桌: '认认真真在电脑前敲了一会儿键盘。',
  蹦床: '落下去，又跳了起来，越蹦越开心。',
  秋千: '坐着秋千，晃悠悠地吹了会儿风。',
  小床: '打了个哈欠，窝进小床里补了一觉。',
  纸箱: '找到了一个刚好能藏下自己的地方。',
  爬架: '爬到最高一层，看看这里的风景。',
  沙发: '靠在沙发上看了会儿书。',
  厨房: '翻了松饼，又烤了片吐司。',
  篝火: '在火堆边慢慢喝完一杯热饮。',
  花盆: '给窗边的小花盆浇了水。',
  弹力球: '这次弹得好高，差点没接住！',
  气球: '踮起脚尖，终于碰到飘来飘去的气球。',
  纸飞机: '把纸飞机送上天，看它画了一道弧线。',
  思路卡住了: '离开键盘喝了杯咖啡，忽然有了主意。',
  氛围编程初体验: '和 AI 商量完，又把想法讲给小黄鸭听。',
  找到罪魁祸首: '终于修好那个小 Bug，测试全绿了。',
  电脑冒烟了: '循环转个不停，最后还是重启了电脑。',
  只差分号: '翻了半天记录，原来只少了一个分号。',
  深夜觅食: '趁夜摸到冰箱前，热了一块披萨。',
  留住风景: '拍下风景，画在纸上，再折成小纸鹤。',
  午后读书: '眼皮比书还重，醒来伸了个大懒腰。',
  争一争: '都想再玩一轮，谁也没肯先让。',
  和好如初: '把饼干分成两半，说好下次轮流玩。',
  一起写代码: '一个敲键盘，一个在旁边翻文档。',
  轮流推秋千: '你推我荡，玩到一半换了个位置。',
  轮流蹦高: '一个向上蹦，一个在下面加油。',
  纸箱躲猫猫: '轮流钻进纸箱，偶尔偷偷探出头。',
  结对调试: '对着小黄鸭讲了一遍，终于揪出了 Bug。',
  氛围编程夜: '找回了消失的按钮，顺手补了个测试。',
  周五要上线吗: '保存好那一行改动，决定周一再说。',
  初次搭话: '拿一只小纸鹤，换到了下一次见面的约定。',
  安静陪伴: '没有催对方起来，只在旁边翻了几页书。',
  河边野餐: '从河边钓到的鱼，变成了一锅热汤。',
  纸鹤回信: '上次收到的纸鹤，今天有了伴。',
  小黄鸭验收: '给上次的 Bug 加了测试，小黄鸭也点了头。',
  第一次发版: '一起盯着进度条，等来了上线的礼花。',
  换台电脑试试: '昨天还好好的工具，换台电脑就报错了。两只一起补齐了安装说明。',
  一键开工: '从空空的新电脑开始，一次就跑通了昨天的小工具。',
  先给一只试用: '周五留下的那一行改动通过测试，小黄鸭成了第一位试用员。',
  第一封用户来信: '小黄鸭用翅膀按不到按钮。两只把它改大了一圈。',
  赛后合影: '跑了两场比赛，终于有了第一张合照。',
  藏起来的点心: '翻出藏了很久的点心，给老朋友留了半份。',
  星空之约: '把同一颗星星拍进照片，约好明年再来。',
  RGB与护眼模式: '灯效开太亮把同伴晃晕了，最后一起切回护眼雷蛇绿。',
  小黄鸭还是小绿蛇: '对着小黄鸭卡壳的 Bug，被 Sneki 一口咬住顺利全绿。',
  一起种棵树: 'Clawd 和 Sneki 约好一起给桌角的小森林浇水。',
  谁更酷: '像素墨镜配小礼帽，双主角互相竖起了大拇指。',
  深夜排位与加班: '一只戴着北海巨妖盯终端，一只端着咖啡敲代码，并肩收工。',
}

export class Journal {
  constructor(data = {}) {
    this.data = { pages: [], pins: [], stamps: {}, serial: 0, ...data }
    this.revision = 0
  }
  story(at, a, beat) {
    this.add(
      at,
      [a],
      beat.story,
      lines[beat.story] || '最后一幕 · ' + a.life.items.get(beat.id).title,
      beat.id,
    )
  }
  activity(now, group, title, art, friends) {
    const close =
      !this.data.stamps.friends &&
      group.some((a, i) => group.slice(i + 1).some((b) => friends.score(a, b) >= 5))
    const award = title === '和好如初' ? 'peace' : close ? 'friends' : undefined
    this.add(
      now,
      group,
      title,
      lines[title] || (group.length > 1 ? '和伙伴一起玩了一场。' : '给自己留了一点玩耍时间。'),
      art,
      award,
    )
    if (close) this.data.stamps.friends = now
  }
  recordVibe(now, delta = {}) {
    const day = localDay(now)
    if (!this.data.vibe || this.data.vibe.day !== day) {
      this.data.vibe = { day, tasks: 0, subagents: 0, errors: 0, minutes: 0 }
    }
    let changed = false
    for (const k of ['tasks', 'subagents', 'errors', 'minutes']) {
      const n = Math.floor(delta[k] || 0)
      if (n > 0) {
        this.data.vibe[k] += n
        changed = true
      }
    }
    if (changed) this.revision++
  }
  unlock(award, at) {
    if (!award || !Object.hasOwn(stamps, award) || this.data.stamps[award]) return false
    this.data.stamps[award] = at
    this.revision++
    return true
  }
  add(at, group, title, text, art, award) {
    const { pages, stamps } = this.data
    const day = localDay(at)
    let page = pages.find((p) => p.day === day)
    if (!page) {
      page = { day, total: 0, items: [] }
      pages.unshift(page)
      if (pages.length > limits.days) pages.pop()
    }
    const fresh = award && !stamps[award]
    if (fresh) stamps[award] = at
    const members = group.map((a) => ({ id: a.id, name: a.life.prefs.name }))
    const items = page.items
    const index = items.findIndex(
      (e) =>
        e.title === title &&
        e.members.length === members.length &&
        e.members.every((m) => members.some((other) => other.id === m.id)),
    )
    const old = index < 0 ? null : items.splice(index, 1)[0]
    const stamp = fresh ? award : old?.stamp
    const item = {
      id: old?.id ?? ++this.data.serial,
      at,
      members,
      title,
      text,
      art,
      count: (old?.count || 0) + 1,
      stamp,
    }
    // Keep milestones, then interactions. Ordinary stories always have a
    // rotating slot, even after a busy morning with five pets.
    if (items.length >= limits.moments) {
      let drop = items.findLastIndex((e, i) => i >= 4 && !e.stamp && e.members.length === 1)
      if (drop < 0) drop = items.findLastIndex((e) => !e.stamp)
      items.splice(drop, 1)
    }
    items.unshift(item)
    page.total++
    this.revision++
  }
  pin(id) {
    const { pins, pages } = this.data
    const index = pins.findIndex((e) => e.id === id)
    if (index >= 0) pins.splice(index, 1)
    else {
      const page = pages.find((p) => p.items.some((e) => e.id === id))
      if (!page) return '这条记录已经翻篇了。'
      if (pins.length >= limits.pins) return '收藏夹满了，先取消一条收藏吧。'
      pins.unshift({ ...page.items.find((e) => e.id === id), day: page.day })
    }
    this.revision++
  }
}
