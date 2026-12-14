import { tools, art, furniture } from './room.mjs'
export function editor($, act, tab, read) {
  const map = $('map'),
    monitor = $('monitor')
  let rooms,
    d,
    mode = '',
    selected,
    drag
  const items = () => (rooms[d.id] ??= [])
  function choose(kind) {
    mode = kind
    if (kind) selected = null
    $('pick').classList.toggle('selected', !kind)
    for (const b of $('buildTools').children) b.classList.toggle('selected', kind === b.dataset.tool)
    $('mapHint').textContent =
      kind === 'floor'
        ? '横向拖出地面，松开后可移动。'
        : kind in furniture
          ? '在桌面缩略图中点一下放置。'
          : kind
            ? '拖出矩形范围。'
            : '拖动已有物件，滑块调整家具大小。'
    paint()
  }
  function paint() {
    map.replaceChildren()
    map.style.aspectRatio = d.width + '/' + d.height
    for (const item of items()) {
      const node = document.createElement('div')
      node.className = item.kind + (item === selected ? ' selected' : '')
      node.title = tools[item.kind]
      node.item = item
      const style = node.style
      style.left = item.x * 100 + '%'
      style.top = item.y * 100 + '%'
      style.width = item.w * 100 + '%'
      style.height = item.h * 100 + '%'
      if (item.kind in furniture) style.backgroundImage = 'url(../assets/room/' + art(item) + '.svg)'
      map.append(node)
    }
    $('remove').disabled = !selected
    $('scale').disabled = !!selected && !(selected.kind in furniture)
    if (selected && selected.kind in furniture) $('scale').value = selected.w * d.width
    $('hideRoom').textContent = read().prefs.decor ? '隐藏家具' : '显示家具'
  }
  for (const [kind, label] of Object.entries(tools)) {
    const b = document.createElement('button')
    b.dataset.tool = kind
    if (kind in furniture) b.innerHTML = '<img src="../assets/room/' + kind + '.svg">'
    b.append(label)
    b.onclick = () => choose(kind)
    $('buildTools').append(b)
  }
  $('build').onclick = () => {
    const { prefs, displays } = read()
    rooms = structuredClone(prefs.rooms)
    monitor.replaceChildren(...displays.map((d, i) => new Option('屏幕 ' + (i + 1), i)))
    tab('layout')
    monitor.onchange()
  }
  monitor.onchange = () => {
    d = read().displays[monitor.selectedIndex]
    selected = null
    choose('')
  }
  const clip = (n, max = 1) => Math.max(0, Math.min(max, n))
  function point(e) {
    const box = map.getBoundingClientRect()
    return { x: clip((e.clientX - box.left) / box.width), y: clip((e.clientY - box.top) / box.height) }
  }
  function resize() {
    const size = +$('scale').value
    selected.w = size / d.width
    selected.h = size / d.height
    selected.x = clip(selected.x, 1 - selected.w)
    selected.y = clip(selected.y, 1 - selected.h)
  }
  map.onpointerdown = (e) => {
    const { x, y } = point(e)
    map.setPointerCapture(e.pointerId)
    if (mode) {
      selected = { kind: mode, x, y, w: 0, h: 0 }
      if (mode in furniture) {
        resize()
        selected.x = clip(x - selected.w / 2, 1 - selected.w)
        selected.y = clip(y - selected.h / 2, 1 - selected.h)
      }
      items().push(selected)
    } else selected = e.target.item
    if (selected) drag = { x, y, dx: x - selected.x, dy: y - selected.y }
    paint()
  }
  map.onpointermove = (e) => {
    if (!drag) return
    const { x, y } = point(e)
    if (mode && !(mode in furniture)) {
      selected.x = Math.min(x, drag.x)
      selected.y = mode === 'floor' ? Math.min(0.99, drag.y) : Math.min(y, drag.y)
      selected.w = Math.abs(x - drag.x)
      selected.h = mode === 'floor' ? 5 / d.height : Math.abs(y - drag.y)
    } else {
      selected.x = clip(x - drag.dx, 1 - selected.w)
      selected.y = clip(y - drag.dy, 1 - selected.h)
    }
    paint()
  }
  map.onpointerup = map.onpointercancel = () => {
    if (!drag) return
    drag = null
    const i = selected
    if (
      mode === 'zone' &&
      (i.w * d.width < Math.max(210, read().prefs.size) || i.h * d.height < read().prefs.size + 64)
    ) {
      $('mapNote').textContent = '区域太小，无法容纳当前尺寸的桌宠。'
      $('remove').onclick()
    } else if (mode === 'zone') rooms[d.id] = items().filter((o) => o === i || o.kind !== 'zone')
    else if (!i.w || !i.h) $('remove').onclick()
    choose('')
  }
  $('scale').oninput = () => {
    if (selected) {
      resize()
      paint()
    }
  }
  $('remove').onclick = () => {
    rooms[d.id] = items().filter((i) => i !== selected)
    selected = null
    paint()
  }
  $('pick').onclick = () => choose('')
  $('unbound').onclick = () => {
    rooms[d.id] = items().filter((i) => !['zone', 'avoid'].includes(i.kind))
    selected = null
    paint()
  }
  $('hideRoom').onclick = async () => {
    await act('setting', ['decor', !read().prefs.decor])
    paint()
  }
  $('back').onclick = () => tab('settings')
  $('saveRoom').onclick = async () => {
    await act('setting', ['rooms', rooms])
    $('mapNote').textContent = '布局已保存。把桌宠拖到地面上方松手试试。'
  }
}
