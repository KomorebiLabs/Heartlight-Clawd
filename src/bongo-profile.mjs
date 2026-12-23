// Pure configuration profiles for the independent Bongo Clawd companion:
// accessories, mood modes, and state-update frequency presets.

export const BONGO_ACCESSORY_GROUPS = Object.freeze([
  Object.freeze({
    label: '头戴式耳机',
    items: Object.freeze([
      ['headphones', '天蓝耳机'],
      ['cat-headphones', '粉红猫耳耳机'],
      ['razer-headphones', '雷蛇黑绿耳机'],
      ['gold-headphones', '复古奶金耳机'],
      ['lavender-cat', '香芋紫猫耳耳机'],
      ['mint-cat', '薄荷绿猫耳耳机'],
    ]),
  }),
  Object.freeze({
    label: '头顶萌物与帽子',
    items: Object.freeze([
      ['sprout', '小树苗'],
      ['duck', '小黄鸭'],
      ['crown', '像素小皇冠'],
      ['halo', '天使光环'],
      ['grad-cap', '学霸博士帽'],
      ['wizard-hat', '星月魔法帽'],
      ['santa-hat', '圣诞绒球帽'],
      ['beret', '法式贝雷帽'],
      ['party-hat', '派对小尖帽'],
      ['flower', '头顶小雏菊'],
      ['cat-ears', '暗夜小猫耳'],
      ['bow', '元气蝴蝶结'],
      ['frog-hat', '大眼青蛙帽'],
      ['bunny-ears', '软萌垂耳兔'],
      ['chef-hat', '澎澎厨师帽'],
      ['beanie', '暖橘针织帽'],
      ['straw-hat', '夏日草帽'],
      ['coffee-cup', '头顶小拿铁'],
    ]),
  }),
])

export const BONGO_ACCESSORIES = Object.freeze({
  none: '无装饰',
  ...Object.fromEntries(BONGO_ACCESSORY_GROUPS.flatMap((g) => g.items)),
})

export const BONGO_EYEWEAR = Object.freeze({
  none: '无眼镜',
  'round-gold': '金丝圆框镜',
  'geek-black': '复古黑框镜',
  shades: '酷黑墨镜',
  'heart-glasses': '粉红爱心镜',
  'star-glasses': '鎏金星星镜',
  'cyber-visor': '雷蛇绿目镜',
  monocle: '复古单片镜',
  blush: '元气腮红贴',
})

export const BONGO_MOODS = Object.freeze({
  auto: '随键鼠自动',
  calm: '安静专注（仅普通表情）',
  happy: '开心敲代码',
  cool: '常戴酷墨镜',
  sleep: '小憩打盹',
})

export const BONGO_FREQS = Object.freeze({
  rare: '极简 · 几乎不切换',
  gentle: '克制舒缓（推荐）',
  normal: '标准原版',
  lively: '活泼高频',
})

export const BONGO_FREQ_PRESETS = Object.freeze({
  rare: Object.freeze({
    busyWindowMs: 4000,
    busyMinHits: 42,
    busyMinSpanMs: 3200,
    busyL1Rate: 13.5,
    busyL2Rate: 17.5,
    busyEnterDwellMs: 1800,
    busyExitDwellMs: 2200,
    busyCooldownMs: 120000,
    lookMinMs: 90000,
    lookRandMs: 50000,
    eggMinMs: 1200000,
    eggRandMs: 600000,
    sleepSeconds: 300,
  }),
  gentle: Object.freeze({
    busyWindowMs: 3000,
    busyMinHits: 28,
    busyMinSpanMs: 2300,
    busyL1Rate: 10.5,
    busyL2Rate: 14,
    busyEnterDwellMs: 1400,
    busyExitDwellMs: 2200,
    busyCooldownMs: 45000,
    lookMinMs: 45000,
    lookRandMs: 30000,
    eggMinMs: 600000,
    eggRandMs: 300000,
    sleepSeconds: 180,
  }),
  normal: Object.freeze({
    busyWindowMs: 2200,
    busyMinHits: 16,
    busyMinSpanMs: 1500,
    busyL1Rate: 7.5,
    busyL2Rate: 10,
    busyEnterDwellMs: 850,
    busyExitDwellMs: 2400,
    busyCooldownMs: 20000,
    lookMinMs: 20000,
    lookRandMs: 12000,
    eggMinMs: 360000,
    eggRandMs: 240000,
    sleepSeconds: 90,
  }),
  lively: Object.freeze({
    busyWindowMs: 2000,
    busyMinHits: 12,
    busyMinSpanMs: 1000,
    busyL1Rate: 6,
    busyL2Rate: 9,
    busyEnterDwellMs: 600,
    busyExitDwellMs: 2400,
    busyCooldownMs: 6000,
    lookMinMs: 12000,
    lookRandMs: 6000,
    eggMinMs: 180000,
    eggRandMs: 120000,
    sleepSeconds: 60,
  }),
})

export function resolveBongoFreq(freq) {
  return Object.hasOwn(BONGO_FREQ_PRESETS, freq) ? freq : 'gentle'
}

export function resolveBongoMood(mood) {
  return Object.hasOwn(BONGO_MOODS, mood) ? mood : 'auto'
}

export function bongoTuningFor({ freq = 'gentle', mood = 'auto', busyFx = true, sleepEnabled = true } = {}) {
  const safeFreq = resolveBongoFreq(freq)
  const safeMood = resolveBongoMood(mood)
  const preset = BONGO_FREQ_PRESETS[safeFreq]
  const allowBusy = !!busyFx && safeMood === 'auto'
  const allowIdleEvents = safeMood === 'auto'
  return {
    freq: safeFreq,
    mood: safeMood,
    busyFx: allowBusy,
    idleEvents: allowIdleEvents,
    sleepEnabled: safeMood === 'sleep' ? true : allowIdleEvents && !!sleepEnabled,
    ...preset,
  }
}
