import { localDay, stamps, limits } from './journal.mjs'

const time = (at) => new Date(at).toTimeString().slice(0, 5)
const names = (item) => item.members.map((m) => m.name).join('、') || '小屋'
const label = (day) => (day === localDay(Date.now()) ? '今天 · ' + day.slice(5) : day)
function element(tag, text) {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}

export function journalPanel($, act, catalogReady) {
  const list = $('moments'),
    day = $('journalDay'),
    who = $('journalWho')
  const tabs = document.querySelectorAll('[data-book]')
  let mode = 'days',
    data,
    revision,
    selected,
    files,
    memberArt = {}
  function setMemberArt(map) {
    memberArt = map || {}
  }
  function card(item) {
    $('memoryCard').hidden = !item
    const img = $('memoryArt')
    if (!item) {
      img.removeAttribute('src')
      img.classList.remove('custom')
      return
    }
    const partnerMember = item.members?.find((m) => memberArt[m.id])
    const customUrl = partnerMember ? memberArt[partnerMember.id] : null
    if (customUrl) {
      if (img.getAttribute('src') !== customUrl) img.src = customUrl
      img.classList.add('custom')
    } else {
      const file = files.get(item.art) || 'assets/idle.svg'
      if (img.getAttribute('src') !== '../' + file) img.src = '../' + file
      img.classList.remove('custom')
    }
    $('memoryBy').textContent = names(item)
    $('memoryTitle').textContent = item.title
    $('memoryLine').textContent = item.text
  }
  function paint() {
    if (!data) return
    list.replaceChildren()
    const pins = mode === 'pins',
      awards = mode === 'stamps'
    tabs.forEach((b) => b.setAttribute('aria-pressed', b.dataset.book === mode))
    $('journalFilters').hidden = awards
    day.hidden = pins
    const hint = $('journalHint')
    if (awards) {
      card()
      hint.textContent =
        '已经收集 ' +
        Object.keys(data.stamps).length +
        ' / ' +
        Object.keys(stamps).length +
        ' 枚 · 陪伴中慢慢发现'
      for (const [key, [title, how]] of Object.entries(stamps)) {
        const earned = data.stamps[key]
        const row = element('div', '')
        row.className = 'stamp' + (earned ? ' earned' : '')
        row.append(
          element('i', earned ? '✦' : '?'),
          element('b', earned ? title : '尚未揭晓'),
          element('small', how),
          element('small', earned ? localDay(earned) : ''),
        )
        list.append(row)
      }
      return
    }
    const vibeEl = $('vibeSummary')
    if (vibeEl) {
      const v = data.vibe
      const showVibe =
        !pins &&
        !awards &&
        v &&
        v.day === localDay(Date.now()) &&
        (v.tasks || v.subagents || v.errors || v.minutes)
      vibeEl.hidden = !showVibe
      if (showVibe) {
        const parts = []
        if (v.tasks) parts.push('完成 ' + v.tasks + ' 轮任务')
        if (v.subagents) parts.push('协同 ' + v.subagents + ' 次子代理')
        if (v.errors) parts.push('踩扁 ' + v.errors + ' 个报错')
        if (v.minutes) parts.push('并肩约 ' + v.minutes + ' 分钟')
        vibeEl.textContent = '今日 Vibe Coding · ' + parts.join(' · ')
      }
    }
    const page = data.pages.find((p) => p.day === day.value)
    const source = pins ? data.pins : page?.items || []
    const items = source.filter((e) => !who.value || e.members.some((m) => m.id === Number(who.value)))
    const current = items.find((item) => item.id === selected) || items[0]
    card(current)
    hint.textContent = pins
      ? '收藏 ' + data.pins.length + ' / ' + limits.pins + ' · 保留收藏时的样子'
      : page
        ? '全队共 ' + page.total + ' 件小事 · 精选 ' + items.length + ' 条，点击回看'
        : '保留最近七个有故事的日子。'
    if (!items.length) {
      const blank = element(
        'div',
        who.value
          ? '这页还没有它的故事。'
          : pins
            ? '点亮日记旁的星星，把喜欢的片段留下来。'
            : '今天的纸还是空的。试着喂我一颗点心吧！',
      )
      blank.className = 'blankPage'
      list.append(blank)
    }
    for (const item of items) {
      const row = element('div', '')
      row.className = 'moment'
      const read = element('button', '')
      read.setAttribute('aria-pressed', item === current)
      read.onclick = () => {
        selected = item.id
        list.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
        read.setAttribute('aria-pressed', 'true')
        card(item)
        $('memoryCard').scrollIntoView({ block: 'nearest' })
      }
      const body = element('div', '')
      body.className = 'fill'
      const subtitle = names(item) + (item.stamp ? ' · ✦ ' + stamps[item.stamp][0] : '')
      const title = item.title + (item.count > 1 ? ' ×' + item.count : '')
      body.append(element('b', title), element('small', subtitle))
      read.append(element('time', pins ? item.day.slice(5) : time(item.at)), body)
      const on = data.pins.some((e) => e.id === item.id)
      const pin = element('button', on ? '★' : '☆')
      pin.className = 'pin'
      pin.title = (on ? '取消收藏' : '收藏') + ' · ' + item.title
      pin.setAttribute('aria-label', pin.title)
      pin.onclick = async () => {
        pin.disabled = true
        const error = await act('pin', item.id)
        if (error) {
          hint.textContent = error
          pin.disabled = false
        }
      }
      row.append(read, pin)
      list.append(row)
    }
  }
  day.onchange = who.onchange = () => {
    selected = null
    paint()
  }
  tabs.forEach(
    (b) =>
      (b.onclick = () => {
        mode = b.dataset.book
        selected = null
        paint()
      }),
  )
  async function update(next) {
    if (revision === next) return
    revision = next
    const [book, catalog] = await Promise.all([act('journal'), catalogReady])
    if ($('journal').hidden || revision !== next) return
    files ??= new Map(catalog.map((item) => [item.id, item.file]))
    const prev = day.value,
      member = who.value
    const latest = !data || prev === data.pages[0]?.day
    data = book
    day.replaceChildren(...data.pages.map((p) => new Option(label(p.day), p.day)))
    if (!latest && data.pages.some((p) => p.day === prev)) day.value = prev
    if (!data.pages.length) day.add(new Option('今天', ''))
    const members = new Map()
    for (const item of [...data.pages.flatMap((p) => p.items), ...data.pins])
      for (const m of item.members) if (!members.has(m.id)) members.set(m.id, m.name)
    who.replaceChildren(new Option('全部伙伴', ''))
    for (const [id, name] of members) who.add(new Option(id + 1 + ' · ' + name, id))
    if (member && members.has(Number(member))) who.value = member
    paint()
  }
  function close() {
    if (revision == null) return
    data = revision = selected = null
    list.replaceChildren()
    card()
  }
  return { update, close, setMemberArt }
}
