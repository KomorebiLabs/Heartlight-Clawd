import { editor } from './editor.mjs'
import { journalPanel } from './journal-panel.mjs'
import { companionPanel } from './companion-panel.mjs'
import { gifPanel } from './gif-panel.mjs'
import { traits, winner } from './temper.mjs'
import { ranges } from './preferences.mjs'
import { ACTIVITIES, periodAt, pickBayActivity, renderBayScene } from './bay-scene.mjs'
import { isWeekendDay } from './care.mjs'
import { modes, plans, statusNames } from './presence.mjs'
import { toys } from './playground.mjs'
import { gatherings } from './gatherings.mjs'
import { hats, menu } from './life.mjs'
import { BONGO_ACCESSORY_GROUPS, BONGO_ACCESSORIES, BONGO_EYEWEAR } from './bongo-profile.mjs'
import { runner } from './runner.mjs'
import { arcade } from './arcade.mjs'
import { gallery } from './gallery.mjs'
const $ = (id) => document.getElementById(id)
const all = (selector) => document.querySelectorAll(selector)
const act = window.desk.act
const companions = companionPanel($, act)
const paintGifs = gifPanel($, act)
const catalogReady = act('catalog')
const emotesReady = act('clawdEmotes')
const book = journalPanel($, act, catalogReady)
const petIconHtml = (who) =>
  who === 'sneki'
    ? '<img class="petIcon" src="../assets/sneki-32.svg" alt="" />'
    : '<img class="petIcon pixel" src="../assets/32x32.png" alt="" />'
const paths = {
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  heart: 'M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5z',
  home: 'M3 10 12 3l9 7v10h-6v-6H9v6H3z',
  menu: 'M4 12h1m6 0h1m6 0h1',
  minimize: 'M5 12h14',
  close: 'M6 6l12 12M6 18 18 6',
  clock: 'M12 4a9 9 0 1 0 .1 0M12 8v5l3 2M10 1h4',
  send: 'M3 11 21 3l-8 18-2-8zM11 13l10-10',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  game: 'M8 6h8q4 0 5 6l1 5q0 5-6-1H8q-6 6-6 1l1-5q1-6 5-6zM6 11h4M8 9v4M15 12h.2M18 10h.2',
  tune: 'M3 7h3m6 0h9M3 17h9m6 0h3M6 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
}
all('[data-icon]').forEach((node) => {
  node.innerHTML =
    '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[node.dataset.icon] +
    '"/></svg>'
})
const switchGroups = [
  {
    title: 'Claude Code 与输入框联动',
    items: [
      ['claudeMinis', '子代理空降迷你 Clawd'],
      ['claudePermBubble', '桌面气泡批复权限'],
      ['contextBloat', '上下文越长越吃撑（压缩变瘦）'],
      ['longTaskBubble', '长任务完成播报（≥30秒）'],
      ['inputPerchCompact', '站输入框时精致微缩（防挡字）'],
    ],
  },
  {
    title: '桌面互动与物理',
    items: [
      ['gravity', '重力与抛接'],
      ['perch', '跟随前台窗口'],
      ['roam', '自由散步'],
      ['explore', '自由时探索窗口'],
      ['social', '自主结伴'],
      ['autoToys', '自主玩玩具'],
      ['strokes', '鼠标轻抚'],
    ],
  },
  {
    title: '外观、提醒与作息',
    items: [
      ['top', '桌宠置顶'],
      ['mini', '迷你模式'],
      ['dark', '深色桌面贴纸'],
      ['decor', '显示家具'],
      ['sound', '跳舞时播放旋律'],
      ['quiet', '关闭气泡与声音'],
      ['autoSleep', '深夜自动睡觉'],
      ['chimeEnabled', '整点报时（09:00–22:00）'],
      ['fullQuiet', '全屏自动安静'],
    ],
  },
  {
    title: '窗口控制与系统',
    items: [
      ['pass', '键鼠穿透'],
      ['dodge', '穿透时避让'],
      ['paused', '暂停自主活动'],
      ['eco', '低功耗模式'],
      ['shortcuts', '全局快捷键'],
      ['login', '开机启动'],
    ],
  },
]
for (const group of switchGroups) {
  const card = document.createElement('div')
  card.className = 'switchGroup'
  const heading = document.createElement('div')
  heading.className = 'switchGroupTitle'
  heading.textContent = group.title
  const grid = document.createElement('div')
  grid.className = 'switchGrid'
  for (const [key, text] of group.items) {
    const label = document.createElement('label')
    const span = document.createElement('span')
    span.textContent = text
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.dataset.key = key
    label.append(span, input)
    grid.append(label)
  }
  card.append(heading, grid)
  $('switches').append(card)
}
for (const [id, title] of Object.entries(hats)) {
  const btn = document.createElement('button')
  btn.title = title
  btn.dataset.hat = id
  if (id) btn.innerHTML = '<img src="../assets/' + id + '.svg" alt="' + title + '">'
  else btn.textContent = '无'
  btn.onclick = () => act('setting', ['hat', id])
  $('hats').append(btn)
}
let draggingRange = null
window.addEventListener('pointerup', () => {
  draggingRange = null
})
all('[data-key]').forEach((input) => {
  const sendSetting = async () => {
    if (input.type === 'number') {
      const [min, max] = ranges[input.dataset.key]
      input.value = Math.min(max, Math.max(min, Math.round(+input.value)))
    }
    if (input.type === 'text' && !input.value.trim()) input.value = state.prefs[input.dataset.key]
    const error = await act('setting', [
      input.dataset.key,
      input.type === 'checkbox'
        ? input.checked
        : ['count', 'gifScale', 'restMinutes', 'bongoScale'].includes(input.dataset.key) ||
            Object.hasOwn(ranges, input.dataset.key)
          ? Number(input.value)
          : input.value,
    ])
    $('notice').textContent = error || ''
    if (error && input.dataset.key === 'size') {
      input.value = state.prefs.size
      $('pixels').textContent = state.prefs.size + ' px'
      $('tips').textContent = error
    }
  }
  input.onchange = () => {
    if (draggingRange === input) draggingRange = null
    sendSetting()
  }
  if (input.type === 'range') {
    let liveTimer = null
    let lastSent = 0
    input.addEventListener('pointerdown', () => {
      draggingRange = input
    })
    const clearDrag = () => {
      if (draggingRange === input) draggingRange = null
    }
    input.addEventListener('pointerup', clearDrag)
    input.addEventListener('pointercancel', clearDrag)
    input.addEventListener('input', () => {
      const now = performance.now()
      const gap = 40 - (now - lastSent)
      if (gap <= 0) {
        clearTimeout(liveTimer)
        liveTimer = null
        lastSent = now
        sendSetting()
      } else if (!liveTimer) {
        liveTimer = setTimeout(() => {
          liveTimer = null
          lastSent = performance.now()
          sendSetting()
        }, gap)
      }
    })
  }
})
for (const [key, title] of Object.entries(plans)) $('plan').add(new Option(title, key))
const tips = {
  auto: '根据操作习惯与作息切换。',
  read: '在角落看书，不四处走动。',
  present: '桌面隐身。单击托盘可重新选择模式。',
  play: '允许跨窗探索和跟随鼠标。专注计时仍优先。',
  pause: '已暂停自主活动。',
  free: '跟随作息自由活动，保留手动睡眠和夜间作息。',
  study: '全队一起看书、写代码。暂停散步和集体活动。',
  night: '第一只陪你喝咖啡、赶进度，其他伙伴先睡啦。',
  rest: '收起玩具和气泡，在屏幕底角休息。离开此模式会回到原处。',
  full: '全屏安静中。退出全屏后自动恢复，可在设置里关闭。',
  focus: '计时中，全队在角落自习。可在小屋提前结束。',
}
for (const [key, title] of Object.entries(modes)) {
  $('initial').add(new Option(title, key))
  if (key !== 'auto') $('ruleMode').add(new Option(title, key))
  const button = document.createElement('button')
  button.textContent = {
    play: '玩耍',
    read: '阅读',
    present: '演示',
    auto: '自动',
    free: '自由',
    study: '自习',
    night: '深夜',
    rest: '休息',
  }[key]
  button.title = title
  button.setAttribute('aria-label', title)
  button.dataset.mode = key
  button.onclick = () => act('setting', ['mode', key])
  $('modes').append(button)
}
for (const [key, title] of Object.entries(toys)) {
  const button = document.createElement('button')
  button.innerHTML = '<img src="../assets/' + key + '.svg">' + title
  button.dataset.group = key
  $('toys').append(button)
}
for (const [key, [title]] of Object.entries(gatherings)) {
  const button = document.createElement('button')
  button.textContent = title
  button.dataset.group = key
  $('groups').append(button)
}
let messageTimer
all('[data-group]').forEach(
  (button) =>
    (button.onclick = async () => {
      clearTimeout(messageTimer)
      messageTimer = null
      const message = await act('activity', button.dataset.group)
      if (message) {
        $('feedback').textContent = message
        messageTimer = setTimeout(() => {
          messageTimer = null
          paintCompany()
        }, 3500)
      }
    }),
)
$('climbEdge').onclick = async () => {
  clearTimeout(messageTimer)
  messageTimer = null
  const message = await act('climbEdge')
  if (message) {
    $('feedback').textContent = message
    messageTimer = setTimeout(() => {
      messageTimer = null
      paintCompany()
    }, 3500)
  } else {
    $('feedback').textContent = '开始爬屏幕啦！看它能不能抓稳～'
    messageTimer = setTimeout(() => {
      messageTimer = null
      paintCompany()
    }, 3500)
  }
}
const invitationLabels = {
  ask: '发出邀请',
  waiting: '等伙伴忙完',
  accepted: '约好啦',
  declined: '下次再玩',
}
function paintCompany() {
  const { status, activity, prefs: p } = state
  $('status').textContent = statusNames[status]
  $('why').textContent = ['focus', 'full', 'pause'].includes(status)
    ? tips[status]
    : p.mode === 'auto'
      ? '持续操作 ' + p.workAfter + ' 分钟后自习，空闲 ' + p.awayAfter + ' 分钟后自由活动。'
      : tips[p.mode]
  all('[data-mode]').forEach((button) =>
    button.setAttribute('aria-pressed', button.dataset.mode === p.mode),
  )
  $('stopActivity').disabled = !activity
  all('[data-group]:not(#stopActivity)').forEach((button) => {
    const key = button.dataset.group
    button.setAttribute('aria-pressed', activity === key)
    button.disabled = !!gatherings[key] && p.count < 2
  })
  if (!messageTimer)
    $('feedback').textContent = activity
      ? (invitationLabels[state.invitation] || '正在进行') +
        ' · ' +
        (state.sceneTitle || toys[activity] || gatherings[activity]?.[0] || '双人互动')
      : '选一项一起玩，轻点或拖动参与者可中断。'
  $('planNote').textContent = p.plan
    ? '它会坚持这项安排，直到你选择「跟随全队」。'
    : '跟随全队时，它会自己找伙伴玩。'
  companions.paint(state)
}
let state, hold, updateGallery, sceneKey, activity, manualActivity
const hub = arcade($, () => hold?.(), () => state?.prefs?.high || 0)
const bayLabels = { fishing: '海湾钓鱼', laptop: '并肩码字', garden: '桌角种花', sleep: '夜风小憩' }
function paintScene(next = false) {
  const d = new Date(),
    period = periodAt(d.getHours(), d.getMinutes())
  const seed = Math.floor(d.getTime() / 120000)
  const hasSneki = !!state.hasSneki
  const coding = (state.claudeStatus?.activeSessions || 0) > 0
  const nightGlow = state.resolvedTheme === 'dark'
  const weekend = isWeekendDay(d.getTime())
  $('greet').textContent =
    { morning: '早呀', noon: '午安', dusk: '傍晚好', night: '晚上好' }[period] + '，' + state.prefs.owner
  if (next) manualActivity = ACTIVITIES[(ACTIVITIES.indexOf(activity) + 1) % ACTIVITIES.length]
  else if (coding) manualActivity = null
  const nextKey = [period, seed, hasSneki, coding, nightGlow, weekend, manualActivity || ''].join('|')
  if (sceneKey === nextKey && !next) return
  sceneKey = nextKey
  activity = pickBayActivity({ period, seed, hour: d.getHours(), coding, manualActivity })
  const tab = $('arcade').hidden ? 'scene' : 'postcard'
  $(tab).innerHTML = renderBayScene({
    width: 132,
    period,
    activity,
    t: Date.now() / 1000,
    hasSneki,
    coding,
    nightGlow,
    weekend,
  })
  if (tab === 'scene') {
    $('scene').title =
      (hasSneki ? 'Clawd × Sneki 海湾 · ' : '裹着心的光海湾 · ') +
      (bayLabels[activity] || '日常') +
      (coding ? '（Vibe Coding 联动中）' : '') +
      ' · 轻点切换'
  }
}
const homeArt = Array.from(all('#actions img'), (img) => [img, img.getAttribute('src')])
function tab(name) {
  // The four large GIFs are only used by the home shortcuts.
  for (const [img, src] of homeArt) {
    if (name !== 'home') img.removeAttribute('src')
    else if (!img.hasAttribute('src')) img.setAttribute('src', src)
  }
  all('section').forEach((s) => (s.hidden = s.id !== name))
  all('[data-tab]').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === name))
  document.querySelector('main').scrollTop = 0
  if (name !== 'company') $('inspect').open = false
  if (name !== 'settings') $('gifPanel').open = false
  if (name !== 'arcade') (hub ? hub.hold() : hold?.())
  $('scene').replaceChildren()
  $('postcard').replaceChildren()
  sceneKey = null
  if (name === 'journal') book.update(state?.journalRevision)
  else book.close()
  if (state) {
    updateGallery?.(state.prefs, true)
    if (['home', 'arcade'].includes(name)) paintScene()
  }
}
function tick() {
  if (!state) return
  if (!$('home').hidden || !$('arcade').hidden) paintScene()
  const end = state.prefs.focusEnd
  const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000))
  const two = (n) => String(n).padStart(2, '0')
  $('time').textContent = end ? two(Math.floor(seconds / 60)) + ':' + two(seconds % 60) : '专注陪伴'
}
window.desk.onState((next) => {
  state = next
  document.body.dataset.theme = next.resolvedTheme || 'light'
  document.body.dataset.lead = next.prefs?.persona === 'sneki' ? 'sneki' : 'clawd'
  book.setMemberArt(next.memberArt)
  if (!$('journal').hidden) book.update(next.journalRevision)
  const { prefs: p, view, link } = state
  const brand = $('brandAvatar')
  if (brand) {
    const src = next.avatar || '../assets/32x32.png'
    if (brand.getAttribute('src') !== src) brand.src = src
    brand.classList.toggle('custom', !!next.avatar)
  }
  const careCard = $('careCard')
  if (careCard && next.careLatest) {
    const c = next.careLatest
    const isSneki = c.persona === 'sneki'
    careCard.classList.toggle('sneki', isSneki)
    const careAv = $('careAvatar')
    if (careAv) {
      careAv.src = isSneki ? '../assets/sneki-32.svg' : '../assets/32x32.png'
      careAv.classList.toggle('pixel', !isSneki)
    }
    $('careTitle').textContent = c.name + ' · ' + c.title
    $('careBadge').textContent =
      c.source === 'llm'
        ? '自定义 AI'
        : c.source === 'schedule'
          ? '定时提醒'
          : c.source === 'reminder'
            ? '自定义提醒'
            : '内置暖心库'
    $('careText').textContent = c.text
    const echoEl = $('careEcho')
    if (c.echo) {
      echoEl.hidden = false
      echoEl.replaceChildren()
      const icon = document.createElement('img')
      icon.className = c.echo.persona === 'sneki' ? 'petIcon' : 'petIcon pixel'
      icon.src = c.echo.persona === 'sneki' ? '../assets/sneki-32.svg' : '../assets/32x32.png'
      icon.alt = ''
      echoEl.append(icon, document.createTextNode(c.echo.name + ' 接话：' + c.echo.text))
    } else echoEl.hidden = true
    const ackBtn = $('careAck')
    ackBtn.hidden = false
    ackBtn.disabled = !!c.acked
    ackBtn.classList.toggle('acked', !!c.acked)
    ackBtn.textContent = c.acked ? '💛 已收下' : '💛 收下'
    $('careSaveJournal').hidden = false
  }
  const histBox = $('careHistoryBox')
  if (histBox) {
    const list = next.careHistory || []
    histBox.hidden = list.length < 2
    $('careHistoryCount').textContent = '· 今日 ' + list.length + ' 条'
    const host = $('careHistory')
    host.replaceChildren()
    for (const item of list) {
      const div = document.createElement('div')
      div.className = 'careHistItem'
      const t = new Date(item.at).toTimeString().slice(0, 5)
      const sm = document.createElement('small')
      sm.textContent = t + ' ' + item.name
      div.append(sm, item.text)
      host.append(div)
    }
  }
  paintReminders(p.careReminders || [])
  if (next.llm) {
    $('llmState').textContent = next.llm.enabled ? '· AI 已开启' : '· 离线内置'
    if (document.activeElement !== $('llmEnabled')) $('llmEnabled').checked = !!next.llm.enabled
    if (document.activeElement !== $('llmUrl')) $('llmUrl').value = next.llm.baseUrl || ''
    if (document.activeElement !== $('llmModel')) $('llmModel').value = next.llm.model || ''
    if (document.activeElement !== $('llmHint')) $('llmHint').value = next.llm.personaHint || ''
    $('llmKey').placeholder = next.llm.hasKey
      ? '已本地' + (next.llm.encrypted ? '加密' : '') + '保存密钥（留空不变）'
      : 'sk-...（仅存本机，不随存档导出）'
  }
  paintCompany()
  paintGifs(state)
  const sizeSlider = document.querySelector('[data-key=size]')
  if (draggingRange !== sizeSlider && document.activeElement !== sizeSlider) {
    $('pixels').textContent = p.size + ' px'
  }
  const bongoSlider = document.querySelector('[data-key=bongoScale]')
  if ($('bongoScaleText') && draggingRange !== bongoSlider && document.activeElement !== bongoSlider) {
    $('bongoScaleText').textContent = (p.bongoScale || 85) + '%'
  }
  document.querySelector('[data-key=login]').disabled = !state.windows
  paintRules(p.calendar)
  if ($('inspect').open) paintStats()
  for (const members of [$('member'), $('player')]) {
    if (
      members.options.length !== state.names.length ||
      state.names.some((name, i) => members.options[i].text !== i + 1 + ' · ' + name)
    ) {
      members.replaceChildren(...state.names.map((name, i) => new Option(i + 1 + ' · ' + name, i)))
    }
    members.value = state.selected
  }
  $('invite').disabled = p.count === 1
  if (document.querySelector('[data-gwho="clawd"]')?.getAttribute('aria-pressed') === 'true')
    $('progress').textContent = '本轮日常 ' + state.seen + ' / 440'
  document.querySelector('[data-key=fullQuiet]').disabled = !state.canPerch
  document.querySelector('[data-key=perch]').disabled = !state.canPerch || !p.gravity
  $('platform').textContent = !state.canPerch
    ? '前台窗口感知仅在 Windows 且原生模块可用时启用。'
    : !p.gravity
      ? '开启重力与抛接后，可站上窗沿。'
      : !p.roam || p.mini
        ? '当前仅手动拖放到窗沿。'
        : '自动跳上窗沿，最大化时沿底边陪伴。'
  if (!hold) hold = runner($, p.high)
  $('bond').textContent = '♥ 亲密度 ' + p.bond
  $('days').textContent =
    '和 ' + p.name + ' 相遇的第 ' + (1 + Math.floor((Date.now() - p.met) / 86400000)) + ' 天'
  $('activity').textContent = view.story ? view.story + ' · ' + view.label : view.label
  const hasSnekiPack = state.gifPacks?.some((pk) => pk.id === 'sneki-snek')
  const dualBar = $('dualBar')
  if (dualBar) {
    if (state.hasSneki) {
      dualBar.hidden = false
      $('dualStatus').innerHTML =
        petIconHtml('clawd') + 'Clawd × ' + petIconHtml('sneki') + 'Sneki 双主角在线'
      $('summonDual').hidden = true
      const swap = $('swapLead')
      swap.hidden = state.names.length < 2
      swap.innerHTML =
        p.persona === 'sneki' ? petIconHtml('clawd') + '切到 Clawd' : petIconHtml('sneki') + '切到 Sneki'
    } else if (hasSnekiPack) {
      dualBar.hidden = false
      $('dualStatus').textContent = '本地已备好雷蛇 Sneki（46 款动图）'
      $('summonDual').hidden = false
      $('swapLead').hidden = true
    } else dualBar.hidden = true
  }
  $('sleep').textContent = state.sleep ? '叫醒它' : '打个盹'
  $('duration').hidden = !!p.focusEnd
  $('focus').textContent = p.focusEnd ? '结束' : '开始'
  $('count').textContent = '已完成 ' + p.focuses + ' 次'
  hub?.syncRecord()
  const cs = state.claudeStatus
  $('linked').textContent = cs?.global
    ? '已接入全局（App & CLI · ' + cs.events + '/' + cs.total + '）'
    : link === 'on'
      ? '单次监听中'
      : '未开启'
  $('linkGlobal').textContent = cs?.global ? '刷新全局钩子' : '一键接入 App & CLI'
  $('unlinkGlobal').hidden = !cs?.global && !cs?.partial
  $('unlink').hidden = link !== 'on' || !!cs?.global
  const rosterEl = $('claudeRoster')
  if (cs?.roster?.length) {
    rosterEl.hidden = false
    rosterEl.textContent =
      '当前活跃会话（' +
      cs.activeSessions +
      '）：' +
      cs.roster.map((r) => r.name + ' · ' + r.task).join(' / ')
  } else rosterEl.hidden = true
  all('[data-key]').forEach((input) => {
    const v = input.dataset.key === 'login' ? state.login : p[input.dataset.key]
    if (input.type === 'checkbox') input.checked = v
    else if (draggingRange !== input && document.activeElement !== input) input.value = v
  })
  all('[data-hat]').forEach((b) => b.classList.toggle('active', b.dataset.hat === p.hat))
  const curBongoAcc = p.bongoAccessory || 'headphones'
  const curBongoEye = p.bongoEyewear || 'none'
  all('[data-wardrobe-acc]').forEach((b) => b.classList.toggle('active', b.dataset.wardrobeAcc === curBongoAcc))
  all('[data-wardrobe-eye]').forEach((b) => b.classList.toggle('active', b.dataset.wardrobeEye === curBongoEye))
  const hatSub = $('hatTitle')?.querySelector('small')
  if (hatSub) hatSub.textContent = (hats[p.hat] ? '当前：' + hats[p.hat] + ' · ' : '') + '站立发呆时佩戴'
  updateGallery?.(p)
  tick()
})
all('[data-tab]').forEach((button) => (button.onclick = () => tab(button.dataset.tab)))
all('[data-act]').forEach((button) => (button.onclick = () => act(button.dataset.act)))
$('player').onchange = () => act('select', Number($('player').value))
$('member').onchange = () => act('select', Number($('member').value))
$('more').onclick = () => act('menu')
$('openJournal').append('日记')
$('openJournal').onclick = () => tab('journal')
$('returnJournal').onclick = () => tab('home')
$('minimize').onclick = () => act('minimize')
$('close').onclick = () => act('close')
async function askCare(scene) {
  const btn = $('careNow')
  btn.disabled = true
  const old = btn.textContent
  btn.textContent = '…'
  $('careNote').textContent = ''
  try {
    await act('careNow', scene || '')
  } finally {
    btn.disabled = false
    btn.textContent = old
  }
}
$('careNow').onclick = () => askCare('')
all('[data-care-scene]').forEach((b) => (b.onclick = () => askCare(b.dataset.careScene)))
$('careAck').onclick = async () => {
  const reply = await act('careAck', state?.careLatest?.id)
  if (reply) $('careNote').textContent = reply
}
$('careSaveJournal').onclick = async () => {
  $('careNote').textContent = (await act('careSaveJournal')) || ''
}
function paintReminders(list) {
  const host = $('careRemList')
  if (!host) return
  host.replaceChildren()
  list.forEach((r, idx) => {
    const row = document.createElement('div')
    row.className = 'row'
    row.textContent = r.time + ' · ' + r.text
    const del = document.createElement('button')
    del.type = 'button'
    del.textContent = '删除'
    del.onclick = () => act('setting', ['careReminders', list.filter((_, j) => j !== idx)])
    row.append(del)
    host.append(row)
  })
}
$('careRemAdd').onclick = async () => {
  const time = $('careRemTime').value
  const text = $('careRemText').value.trim()
  const list = state?.prefs?.careReminders || []
  if (!time || !text) {
    $('llmNotice').textContent = '请填写提醒时间和一句简短暖心话。'
    return
  }
  if (list.length >= 3) {
    $('llmNotice').textContent = '每日提醒最多保留 3 条，克制不打扰。'
    return
  }
  const err = await act('setting', ['careReminders', [...list, { time, text: text.slice(0, 28) }]])
  if (!err) {
    $('careRemText').value = ''
    $('llmNotice').textContent = '已添加每日提醒（' + time + '）。'
  }
}
$('llmSave').onclick = async () => {
  const res = await act('llmSave', {
    enabled: $('llmEnabled').checked,
    baseUrl: $('llmUrl').value,
    model: $('llmModel').value,
    apiKey: $('llmKey').value,
    personaHint: $('llmHint').value,
  })
  $('llmKey').value = ''
  $('llmNotice').textContent = res?.detail || '已保存。'
}
$('llmClearKey').onclick = async () => {
  const res = await act('llmSave', { clearKey: true })
  $('llmKey').value = ''
  $('llmNotice').textContent = res?.ok ? '已清空本地保存的 API Key。' : res?.detail || '操作失败。'
}
$('llmTest').onclick = async () => {
  $('llmNotice').textContent = '正在保存并测试连接…'
  const saved = await act('llmSave', {
    enabled: $('llmEnabled').checked,
    baseUrl: $('llmUrl').value,
    model: $('llmModel').value,
    apiKey: $('llmKey').value,
    personaHint: $('llmHint').value,
  })
  $('llmKey').value = ''
  if (!saved?.ok) {
    $('llmNotice').textContent = saved?.detail || '配置无效。'
    return
  }
  const res = await act('llmTest')
  $('llmNotice').textContent = res?.detail || '测试完成。'
}
$('swapLead').onclick = () => {
  if (!state || state.names.length < 2) return
  const nextIdx = (state.selected + 1) % state.names.length
  act('select', nextIdx)
}
$('summonDual').onclick = async () => {
  if (state.prefs.count < 2) {
    if (state.nextMember) {
      await act('setting', ['count', 2])
      $('dualStatus').textContent = await act('gifPack', { member: 1, packId: 'sneki-snek', add: false })
    } else {
      $('dualStatus').textContent = await act('gifPack', { member: 0, packId: 'sneki-snek', add: true })
    }
    return
  }
  $('dualStatus').textContent = await act('gifPack', { member: 1, packId: 'sneki-snek', add: false })
}
$('reset').onclick = () => act('reset')
$('demo').onclick = () => act('demo', $('simulation').value)
$('end').onclick = () => act('demo', 'end')
$('linkGlobal').onclick = async () => {
  $('hint').textContent = (await act('linkGlobal', true)) || '已接入全局 Claude Code。'
}
$('unlinkGlobal').onclick = async () => {
  $('hint').textContent = (await act('linkGlobal', false)) || '已清理全局钩子。'
}
$('linkTest').onclick = async () => {
  $('hint').textContent = '正在测试本地管道连通性…'
  $('hint').textContent = (await act('linkTest')) || '测试完成。'
}
for (const id of ['link', 'unlink'])
  $(id).onclick = async () => {
    const error = await act('link', id === 'link')
    $('hint').textContent =
      error ||
      (id === 'link'
        ? '已复制。粘贴到 PowerShell 启动本次 Claude 会话。'
        : '联动已关闭，桌宠仍能独立运行。')
  }
$('focus').onclick = () => act('focus', state.prefs.focusEnd ? 0 : Number($('duration').value))
$('scene').onclick = () => paintScene(true)
$('chat').onsubmit = async (e) => {
  e.preventDefault()
  const input = $('chat').querySelector('input')
  if (!input.value.trim()) return
  const msg = input.value.trim()
  input.value = ''
  $('answer').textContent = await act('chat', msg)
}
window.onkeydown = (e) => {
  if (e.key === 'Escape') act('close')
}
for (const [k, label] of Object.entries(traits)) $('trait').add(new Option(label, k))
document.querySelector('[data-key=size]').oninput = (e) =>
  ($('pixels').textContent = e.target.value + ' px')
const bongoScaleInput = document.querySelector('[data-key=bongoScale]')
if (bongoScaleInput) {
  bongoScaleInput.oninput = (e) => {
    if ($('bongoScaleText')) $('bongoScaleText').textContent = e.target.value + '%'
  }
}
const bongoAccOrder = Object.keys(BONGO_ACCESSORIES)
const bongoEyeOrder = Object.keys(BONGO_EYEWEAR)
all('[data-bongo-step]').forEach((btn) => {
  btn.onclick = () => {
    const [key, deltaRaw] = btn.dataset.bongoStep.split(',')
    const delta = Number(deltaRaw) || 1
    const order = key === 'bongoEyewear' ? bongoEyeOrder : bongoAccOrder
    const cur = state?.prefs?.[key] || order[0]
    const idx = Math.max(0, order.indexOf(cur))
    const next = order[(idx + delta + order.length) % order.length]
    act('setting', [key, next])
  }
})
const bongoRandomBtn = $('bongoRandomBtn')
if (bongoRandomBtn) {
  bongoRandomBtn.onclick = (e) => {
    e.preventDefault()
    e.stopPropagation()
    const accPool = bongoAccOrder.filter((id) => id !== 'none')
    const eyePool = bongoEyeOrder
    const acc = accPool[Math.floor(Math.random() * accPool.length)]
    const eye = eyePool[Math.floor(Math.random() * eyePool.length)]
    act('setting', ['bongoAccessory', acc])
    act('setting', ['bongoEyewear', eye])
  }
}
const bongoWardrobeBody = $('bongoWardrobeBody')
if (bongoWardrobeBody) {
  const accIcons = {
    none: '🚫',
    headphones: '🎧',
    'cat-headphones': '🐱',
    'razer-headphones': '🐍',
    'gold-headphones': '✨',
    'lavender-cat': '💜',
    'mint-cat': '🍃',
    sprout: '🌱',
    duck: '🐥',
    crown: '👑',
    halo: '😇',
    'grad-cap': '🎓',
    'wizard-hat': '🧙',
    'santa-hat': '🎅',
    beret: '🎨',
    'party-hat': '🎉',
    flower: '🌼',
    'cat-ears': '🐾',
    bow: '🎀',
    'frog-hat': '🐸',
    'bunny-ears': '🐰',
    'chef-hat': '👨‍🍳',
    beanie: '🧶',
    'straw-hat': '👒',
    'coffee-cup': '☕',
  }
  const eyeIcons = {
    none: '🚫',
    'round-gold': '👓',
    'geek-black': '🤓',
    shades: '🕶️',
    'heart-glasses': '💖',
    'star-glasses': '⭐',
    'cyber-visor': '⚡',
    monocle: '🧐',
    blush: '🩹',
  }
  const addSection = (title, entries, attr, settingKey, icons) => {
    const h = document.createElement('div')
    h.className = 'wardrobeSectionTitle'
    h.textContent = title
    const grid = document.createElement('div')
    grid.className = 'wardrobeGrid'
    for (const [id, label] of entries) {
      const chip = document.createElement('button')
      chip.type = 'button'
      chip.className = 'wardrobeChip'
      chip.dataset[attr] = id
      chip.textContent = (icons[id] ? icons[id] + ' ' : '') + label
      chip.onclick = () => act('setting', [settingKey, id])
      grid.append(chip)
    }
    bongoWardrobeBody.append(h, grid)
  }
  addSection(
    '🎧 头戴式耳机',
    [['none', '无头饰'], ...BONGO_ACCESSORY_GROUPS[0].items],
    'wardrobeAcc',
    'bongoAccessory',
    accIcons,
  )
  addSection('🎩 头顶萌物与帽子', BONGO_ACCESSORY_GROUPS[1].items, 'wardrobeAcc', 'bongoAccessory', accIcons)
  addSection('👓 眼镜与可爱面饰（可与头饰叠戴）', Object.entries(BONGO_EYEWEAR), 'wardrobeEye', 'bongoEyewear', eyeIcons)
}
const format = (n) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
function paintRules(rules) {
  $('rules').replaceChildren()
  rules.forEach((r, i) => {
    const row = document.createElement('div'),
      btn = document.createElement('button')
    row.className = 'row'
    row.textContent = format(r.from) + ' – ' + format(r.to) + ' · ' + modes[r.mode]
    btn.textContent = '删除'
    btn.onclick = () => act('setting', ['calendar', rules.filter((_, j) => j !== i)])
    row.append(btn)
    $('rules').append(row)
  })
}
$('addRule').onclick = () => {
  const from = $('from').valueAsNumber / 60000,
    to = $('to').valueAsNumber / 60000
  if (Number.isFinite(from + to) && from !== to)
    act('setting', ['calendar', [...state.prefs.calendar, { from, to, mode: $('ruleMode').value }]])
}
for (const key of ['export', 'import'])
  $(key).onclick = async () => {
    $('notice').textContent = (await act(key)) || ''
  }
function paintStats() {
  const {
    prefs: { memory: m },
    mind: a,
    view,
  } = state
  const counts = [
    ['精力', 'energy'],
    ['饥饿', 'hunger'],
    ['心情', 'mood'],
    ['社交', 'social'],
    ['好奇', 'curiosity'],
    ['依恋', 'attachment'],
    ['无聊', 'boredom'],
  ]
  const food = menu[winner(m.meals)]
  const physics = {
    air: '空中',
    walk: '走动',
    travel: '跨屏',
    climb: '攀爬',
    cling: '贴在墙上',
    hop: '跳跃',
    visit: '使用家具',
    seat: '走向座位',
    input: '输入框上沿',
    roof: '窗顶',
    sill: '窗沿',
    platform: '自定义地面',
    fullscreen: '屏幕底部',
  }
  $('stats').textContent = [
    traits[a.trait] +
      ' · ' +
      view.label +
      ' · ' +
      (view.story || view.activity || statusNames[state.status]),
    ...(view.reason ? ['缘由 · ' + view.reason] : []),
    counts.map(([label, k]) => label + ' ' + Math.round(m[k])).join('  '),
    '下一段偏好 · ' + (a.want || '随心选择') + '    日常倒计时 ' + a.next + ' 秒',
    '位置 (' + a.x + ', ' + a.y + ') · ' + (physics[a.motion || a.surface] || '静止'),
    '摸摸 ' + m.touches + ' 次 · ' + (food || '尚未投喂') + ' · ' + (toys[winner(m.toys)] || '尚未玩玩具'),
    '常开工时间 · ' + (winner(m.hours) ? winner(m.hours) + ' 点' : '观察中'),
    ...m.events.slice(0, 3).map((e) => new Date(e.at).toLocaleDateString() + '  ' + e.text),
  ].join('\n')
}
$('inspect').ontoggle = () => {
  act('inspect', $('inspect').open)
  if (state && $('inspect').open) paintStats()
}
editor($, act, tab, () => state)
let catalog
tab('home')
setInterval(tick, 1000)
act('ready')
catalog = await catalogReady
const emotes = (await emotesReady) || []
updateGallery = gallery($, catalog, emotes)
if (state) updateGallery(state.prefs, true)
