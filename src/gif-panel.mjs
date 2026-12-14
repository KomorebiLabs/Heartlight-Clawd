import { gifSlots, namedSlots, namedSlotGroups, gaits } from './gif-slots.mjs'

async function readGif(file) {
  if (file.size > 8 * 1024 * 1024) throw Error('请选择 8 MB 以内的 GIF。')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.length < 13 || !/^GIF8[79]a/.test(String.fromCharCode(...bytes.subarray(0, 6))))
    throw Error('请选择 GIF 格式的动图。')
  const header = new DataView(bytes.buffer)
  if (header.getUint16(6, true) > 2048 || header.getUint16(8, true) > 2048)
    throw Error('动图太大了，建议使用 512 像素左右的素材。')
  const preview = new Image()
  preview.src = URL.createObjectURL(new Blob([bytes], { type: 'image/gif' }))
  try {
    await preview.decode()
  } catch {
    throw Error('这张 GIF 无法播放，请换一张。')
  } finally {
    URL.revokeObjectURL(preview.src)
  }
  return bytes
}

export function gifPanel($, act) {
  const file = $('gifFile'),
    slot = $('gifSlot'),
    note = $('gifNote')
  const panel = $('gifPanel'),
    preview = $('gifPreview')
  let index = 0,
    lastSlot
  for (const [key, label] of Object.entries(gaits)) $('gait').add(new Option(label, key))
  $('gifScale').oninput = () => ($('gifPercent').textContent = $('gifScale').value + '%')
  let selected,
    request,
    previous,
    sample,
    version = 0
  async function showSample() {
    const token = ++version
    preview.hidden = true
    preview.removeAttribute('src')
    if (!sample || !panel.open || document.hidden || $('settings').hidden) return
    const url = await act('gifPreview', { slot: sample, index: sample === slot.value ? index : 0 })
    if (token !== version || !url) return
    preview.src = url
    preview.hidden = false
  }
  panel.ontoggle = showSample
  document.addEventListener('visibilitychange', showSample)
  for (const [key, title] of Object.entries(gifSlots)) slot.add(new Option(title, key))
  function pick(add, append = false) {
    request = { member: selected, slot: add ? 'idle' : slot.value, add, append }
    if (!add && !append && available.includes(slot.value)) request.index = index
    file.value = ''
    file.click()
  }
  $('gifAdd').onclick = () => pick(true)
  $('gifPick').onclick = () => pick(false)
  $('gifAppend').onclick = () => pick(false, true)
  $('gifNext').onclick = () => {
    index++
    slot.onchange()
  }
  $('gifRemove').onclick = async () => {
    note.textContent = await act('gif', { member: selected, slot: slot.value, index })
  }
  file.onchange = async () => {
    const target = request
    if (!file.files.length || !target) return
    try {
      const bytes = await readGif(file.files[0])
      note.textContent = await act('gif', { ...target, bytes })
    } catch (error) {
      note.textContent = error.message
    } finally {
      file.value = ''
      request = null
    }
  }
  async function clear(key) {
    note.textContent = await act('gif', { member: selected, slot: key })
  }
  $('gifClear').onclick = () => clear(slot.value)
  $('gifReset').onclick = () => clear('idle')
  const batch = $('gifBatchFile')
  let available
  $('gifFill').onclick = () => batch.click()
  batch.onchange = async () => {
    const member = selected
    const files = [...batch.files]
    batch.value = ''
    const choices = namedSlots(files, available)
    let saved = 0
    const errors = []
    const buttons = panel.querySelectorAll('button')
    for (const button of buttons) button.disabled = true
    try {
      // Decode and transfer one image at a time, never an entire collection.
      for (const [key, file] of choices) {
        try {
          const bytes = await readGif(file)
          if (selected !== member) return
          const result = await act('gif', { member, slot: key, bytes, fill: true })
          if (result === true) saved++
          else errors.push(result)
        } catch (error) {
          errors.push(error.message)
        }
      }
      if (selected === member)
        note.textContent =
          '已补齐 ' + saved + ' 项，跳过 ' + (files.length - saved) + ' 项。' + (errors[0] || '')
    } finally {
      for (const button of buttons) button.disabled = false
      slot.onchange()
    }
  }
  const packsEl = $('gifPacks')
  let lastPacksKey = ''
  return ({ selected: id, prefs, gifCounts, gifPacks = [], nextMember, playingGif }) => {
    const assigned = Object.keys(gifCounts).filter((k) => gifCounts[k])
    if (document.activeElement !== $('gifScale')) $('gifPercent').textContent = prefs.gifScale + '%'
    $('gifLive').textContent = playingGif ? '桌面正在显示 · ' + gifSlots[playingGif] : '桌面使用 Clawd 外观'
    const canAdd = prefs.count < 5 && !nextMember
    const packsKey = JSON.stringify([gifPacks, id, prefs.name, canAdd])
    if (packsEl && packsKey !== lastPacksKey) {
      lastPacksKey = packsKey
      packsEl.replaceChildren()
      packsEl.hidden = !gifPacks.length
      for (const pack of gifPacks) {
        const row = document.createElement('div')
        row.className = 'row'
        row.style.marginTop = '4px'
        if (canAdd) {
          const addBtn = document.createElement('button')
          addBtn.textContent = '🐍 一键加入 · ' + pack.label
          addBtn.onclick = async () => {
            note.textContent = '正在导入素材包…'
            note.textContent = await act('gifPack', { member: selected, packId: pack.id, add: true })
          }
          row.append(addBtn)
        }
        const swapBtn = document.createElement('button')
        swapBtn.textContent = '给 ' + prefs.name + ' 换装'
        swapBtn.onclick = async () => {
          note.textContent = '正在导入素材包…'
          note.textContent = await act('gifPack', { member: selected, packId: pack.id, add: false })
        }
        row.append(swapBtn)
        packsEl.append(row)
      }
    }
    const key = JSON.stringify([id, prefs.name, prefs.count, prefs.gifSet, gifCounts, nextMember])
    if (key === previous) return
    previous = key
    if (selected !== id) {
      slot.value = 'idle'
      index = 0
      note.textContent = ''
      selected = id
    }
    const custom = !!prefs.gifSet?.idle
    available = assigned
    $('gifBatch').hidden = !custom
    $('gifSample').hidden = !custom
    $('gifStyle').hidden = !custom
    $('gifStatus').textContent = custom ? assigned.length + ' / ' + slot.length + ' 已设置' : '本地导入'
    $('gifMember').textContent = prefs.name
    $('gifAdd').hidden = prefs.count >= 5 || !!nextMember
    $('gifLimit').textContent =
      prefs.count >= 5
        ? '已有 5 只，可替换当前成员的外观。'
        : nextMember
          ? '下一位是「' + nextMember + '」，请先增加数量召回它。'
          : ''
    $('gifActions').hidden = !custom
    $('hats').hidden = $('hatTitle').hidden = assigned.includes('idle')
    if (!custom) slot.value = 'idle'
    for (const option of slot.options) {
      option.disabled = !custom && option.value !== 'idle'
      const count = gifCounts[option.value]
      option.text = gifSlots[option.value] + (count > 1 ? ' ×' + count : count ? ' ✓' : '')
    }
    slot.onchange = () => {
      const exact = assigned.includes(slot.value)
      const count = gifCounts[slot.value] || 0
      index = lastSlot === slot.value && count ? index % count : 0
      lastSlot = slot.value
      $('gifVariants').hidden = !exact
      $('gifNext').textContent = index + 1 + ' / ' + count + ' ›'
      $('gifNext').disabled = count < 2
      $('gifAppend').disabled = count >= 5
      $('gifRemove').hidden = count < 2
      sample = exact ? slot.value : assigned.includes('idle') ? 'idle' : undefined
      $('gifCaption').textContent = exact
        ? gifSlots[slot.value] + ' · 预览'
        : sample
          ? '未单独设置 · 预览日常动图'
          : '缺少动图'
      showSample()
      $('gifPick').textContent = exact ? '替换动图' : '选择动图'
      $('gifClear').hidden = slot.value === 'idle' || !prefs.gifSet?.[slot.value]
    }
    slot.onchange()
    if (custom && !assigned.includes('idle')) note.textContent = '找不到日常动图，请重新选择文件。'
  }
}
