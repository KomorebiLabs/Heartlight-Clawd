import { activityPools } from './life.mjs'

// The six original slots are valid on their own, including for old profiles.
export const gifSlots = {
  idle: '日常',
  work: '学习工作',
  sleep: '睡觉',
  roam: '移动',
  react: '开心互动',
  drag: '被抓起',
  greet: '打招呼',
  pat: '撒娇',
  snack: '吃点心',
  music: '听音乐',
  play: '玩耍',
  celebrate: '庆祝',
  confused: '疑惑',
  startled: '受惊',
  dizzy: '头晕',
  shy: '害羞',
  sad: '难过',
  angry: '生气',
  tired: '犯困',
  read: '看书',
  coffee: '喝咖啡',
  climb: '攀爬',
  hang: '悬挂',
  peek: '探头',
  jump: '跳跃',
}

export const gifIds = (value) => (Array.isArray(value) ? value.slice(0, 5) : value ? [value] : [])
export const gaits = { smooth: '滑行', bounce: '轻跳', sway: '摇摆' }

export function gifSlot(view) {
  const { id } = view
  if (view.edgeAction === 'climb') return 'roam'
  if (id === 'drag' || id === 'roam') return id
  if (id === 'life_bed_sleep' || id === 'read_doze') return 'sleep'
  if (view.hearts || view.squint || id.startsWith('emo_') || id === 'dizzy') return 'react'
  if (view.theme === '工作' || /^(dev|desk|code|read)_/.test(id)) return 'work'
  return view.serial || view.pair ? 'react' : 'idle'
}

const groups = {
  greet: 'emo_nihao wake astro_wave',
  pat: 'emo_lovestruck emo_self_hug emo_heart_pound emo_blow_kiss emo_comfort',
  celebrate:
    'emo_joy_burst emo_victory_dance emo_thumbs_up emo_high_five emo_proud_chest code_passed dev_ship_it sea_party_popper sport_podium',
  confused: 'emo_confused emo_facepalm emo_mind_blown desk_think code_thinking code_error',
  startled: 'emo_shock_jump emo_scared emo_nervous_sweat emo_panic_circles',
  dizzy: 'dizzy emo_dizzy',
  shy: 'emo_shy emo_embarrassed emo_awkward',
  sad: 'emo_lonely emo_sad_shuffle emo_gloom emo_sob_fountain emo_heartbreak emo_sulk_cloud',
  angry: 'emo_boiling emo_grumpy_pout emo_tantrum emo_furious_stomp emo_jealous',
  tired: 'yawn emo_yawn emo_bored_sigh',
  coffee: 'desk_coffee code_coffee tea_sip',
}
const byAction = new Map()
for (const id of activityPools[0]) byAction.set(id, 'snack')
for (const id of activityPools[1]) byAction.set(id, 'music')
for (const [slot, ids] of Object.entries(groups)) for (const id of ids.split(' ')) byAction.set(id, slot)

// Accept numbered collections and common action names. Ambiguous files
// cannot silently replace a chosen expression.
const aliases = {
  hello: 'greet',
  wave: 'greet',
  招手: 'greet',
  你好: 'greet',
  walk: 'roam',
  走路: 'roam',
  散步: 'roam',
  run: 'roam',
  happy: 'react',
  开心: 'react',
  笑: 'react',
  laugh: 'react',
  睡眠: 'sleep',
  晚安: 'sleep',
  sleeping: 'sleep',
  love: 'pat',
  抱抱: 'pat',
  工作: 'work',
  编程: 'work',
  电脑: 'work',
  typing: 'work',
  晕: 'dizzy',
  迷糊: 'confused',
  思考: 'confused',
  惊讶: 'startled',
  食物: 'snack',
  吃饭: 'snack',
  音乐: 'music',
  dance: 'music',
  跳舞: 'music',
  climb: 'climb',
  悬空: 'hang',
  休息: 'idle',
  发呆: 'idle',
}
export function namedSlots(files, assigned) {
  const found = new Map()
  for (const file of files) {
    const name = file.name
      .toLowerCase()
      .replace(/\.gif$/, '')
      .replace(/^\d+[. _-]+/, '')
      .trim()
    const slot =
      Object.keys(gifSlots).find((key) => name === key || name === gifSlots[key]) ||
      (Object.hasOwn(aliases, name) && aliases[name])
    if (slot && !assigned.includes(slot)) found.set(slot, found.has(slot) ? null : file)
  }
  return [...found].filter(([, file]) => file)
}

export function expression(view) {
  if (view.sidePeek || view.peek) return 'peek'
  if (view.edgeAction) return view.edgeAction
  if (view.hearts || view.squint) return 'pat'
  if (view.music) return 'music'
  const specific = byAction.get(view.id)
  if (specific) return specific
  const base = gifSlot(view)
  if (base === 'sleep' || base === 'roam' || base === 'drag') return base
  if (view.id.startsWith('read_')) return 'read'
  if (view.id.startsWith('emo_')) return base
  if (view.theme === '餐点') return 'snack'
  if (view.theme === '音乐') return 'music'
  if (view.theme === '游戏' || view.theme === '运动' || /^(sport|soccer)_/.test(view.id)) return 'play'
  return base
}
