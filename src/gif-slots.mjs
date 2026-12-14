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
export const gaits = { smooth: '滑行', slither: '蜿蜒', bounce: '轻跳', sway: '摇摆' }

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
  greet: 'emo_nihao wake astro_wave code_hello code_bye',
  pat: 'emo_lovestruck emo_self_hug emo_heart_pound emo_blow_kiss emo_comfort emo_pretty_please',
  celebrate:
    'emo_joy_burst emo_victory_dance emo_thumbs_up emo_high_five emo_proud_chest emo_smug_shades emo_wink emo_giggle emo_happy_skip sea_sparkler_heart code_passed code_lgtm dev_lgtm dev_test_suite dev_ship_it sea_party_popper sport_podium',
  confused:
    'emo_confused emo_facepalm emo_mind_blown desk_think code_thinking code_plan code_compact code_error dev_rubber_duck code_bug',
  startled: 'emo_shock_jump emo_scared emo_nervous_sweat emo_panic_circles dev_sudo',
  dizzy: 'dizzy emo_dizzy',
  shy: 'emo_shy emo_embarrassed emo_awkward',
  sad: 'emo_lonely emo_sad_shuffle emo_gloom emo_sob_fountain emo_heartbreak emo_sulk_cloud code_limit',
  angry: 'emo_boiling emo_grumpy_pout emo_tantrum emo_furious_stomp emo_jealous',
  tired: 'yawn emo_yawn emo_bored_sigh stretch_tall code_sleep',
  coffee: 'desk_coffee code_coffee tea_sip tea_talk',
  snack: 'cook_pancake life_noodle_slurp life_dumpling_steam life_cake_strawberry life_donut_toss',
  work: 'dev_dark_mode dev_bug_hunt dev_bug_squash dev_terminal code_todo',
  play: 'life_water_plant sport_warmup',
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
  sneki: 'idle',
  snek: 'idle',
  hi: 'greet',
  omw: 'roam',
  slither: 'roam',
  wink: 'react',
  thanks: 'celebrate',
  lgtm: 'celebrate',
  thumbsup: 'celebrate',
  please: 'pat',
  heart: 'pat',
  headphones: 'music',
  kraken: 'music',
  sunglasses: 'work',
  cool: 'work',
  coding: 'work',
  sleepy: 'sleep',
  zzz: 'sleep',
  cry: 'sad',
  beast: 'angry',
  mad: 'angry',
  omg: 'startled',
  shock: 'startled',
  ninja: 'peek',
  brb: 'peek',
  tea: 'coffee',
  drink: 'coffee',
}
function matchSlotName(filename) {
  const name = filename
    .toLowerCase()
    .replace(/\.gif$/, '')
    .replace(/^\d+[. _-]+/, '')
    .replace(/[. _-]+\d+$/, '')
    .trim()
  return (
    Object.keys(gifSlots).find((key) => name === key || name === gifSlots[key]) ||
    (Object.hasOwn(aliases, name) && aliases[name]) ||
    null
  )
}
export function namedSlots(files, assigned) {
  const found = new Map()
  for (const file of files) {
    const slot = matchSlotName(file.name)
    if (slot && !assigned.includes(slot)) found.set(slot, found.has(slot) ? null : file)
  }
  return [...found].filter(([, file]) => file)
}
export function namedSlotGroups(files, counts = {}) {
  const groups = new Map()
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
  for (const file of sorted) {
    const slot = matchSlotName(file.name)
    if (!slot) continue
    const list = groups.get(slot) || []
    if ((counts[slot] || 0) + list.length >= 5) continue
    list.push(file)
    groups.set(slot, list)
  }
  return [...groups]
}

export function expression(view) {
  if (view.sidePeek || view.peek) return 'peek'
  if (view.edgeAction) return view.edgeAction
  if (view.feedSlot && Object.hasOwn(gifSlots, view.feedSlot)) return view.feedSlot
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
