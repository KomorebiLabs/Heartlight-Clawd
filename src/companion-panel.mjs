import { habits, traits, winner } from './temper.mjs'
import { menu } from './life.mjs'
import { furniture } from './room.mjs'

export function companionPanel($, act) {
  let previous, selected, favorite
  const buttons = new Map()
  function button(title, click) {
    const el = document.createElement('button')
    el.textContent = title
    el.onclick = click
    return el
  }
  function paint(state) {
    const { mind, friends, places, prefs, selected: id } = state
    if (selected !== id) {
      selected = id
      $('choiceNote').textContent = $('snackNote').textContent = ''
    }
    favorite = winner(prefs.memory.meals)
    for (const [key, b] of buttons) b.classList.toggle('favorite', favorite === key)
    const key = JSON.stringify([id, friends, places, mind.trait, prefs.trait])
    if (key === previous) return
    previous = key
    const prefix = prefs.trait === 'natural' ? '自然成长 · ' : '固定 · '
    $('habit').textContent =
      (mind.trait === 'natural' ? '' : prefix + traits[mind.trait] + '　') + habits[mind.trait].note
    $('friends').replaceChildren()
    if (!friends.length) $('friends').textContent = '在设置里增加一只，就能一起生活。'
    for (const f of friends) {
      const row = document.createElement('div')
      row.className = 'row'
      const name = document.createElement('b')
      name.textContent = name.title = f.name
      const detail = document.createElement('span')
      detail.textContent =
        (f.familiar ? '常伴 · ' : '') +
        f.label +
        ' · 相伴 ' +
        f.times +
        ' 次' +
        (f.promise ? '\n下次 · ' + f.promise : f.recent.length ? '\n上次 · ' + f.recent[0] : '')
      detail.title = f.recent.join(' · ')
      const invite = button('邀请', async () => {
        $('choiceNote').textContent = (await act('invite', f.id)) || ''
      })
      invite.setAttribute('aria-label', '邀请' + f.name)
      row.append(name, detail, invite)
      $('friends').append(row)
    }
    $('places').replaceChildren()
    const counts = {}
    for (const { kind, index } of places) {
      const n = (counts[kind] = (counts[kind] || 0) + 1)
      const label = furniture[kind] + (n > 1 ? ' ' + n : '')
      const go = button('去' + label, async () => {
        $('choiceNote').textContent = (await act('visit', index)) || ''
      })
      go.dataset.place = kind
      $('places').append(go)
    }
  }
  function pantry() {
    for (const [key, title] of Object.entries(menu)) {
      let start, dragged
      const b = button(title, async (e) => {
        if (e.detail && dragged) return
        $('snackNote').textContent = (await act('feed', key)) || '送出' + title + '。'
      })
      buttons.set(key, b)
      b.dataset.snack = key
      b.classList.toggle('favorite', favorite === key)
      b.onpointerdown = (e) => {
        if (e.button !== 0) return
        start = { x: e.clientX, y: e.clientY }
        dragged = false
        b.setPointerCapture(e.pointerId)
      }
      b.onpointermove = (e) => {
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) dragged = true
      }
      b.onpointercancel = b.onlostpointercapture = () => {
        start = null
      }
      b.onpointerup = async (e) => {
        if (!start || e.button !== 0) return
        start = null
        if (dragged) $('snackNote').textContent = await act('offer', key)
      }
      $('snacks').append(b)
    }
  }
  pantry()
  $('pantry').ontoggle = () => {
    if (!$('pantry').open) $('snackNote').textContent = ''
  }
  return { paint }
}
