export function gallery($, catalog) {
  const act = window.desk.act
  let page = 0,
    onlyStars = false,
    prefs
  const size = 12
  for (const label of ['全部', ...new Set(catalog.map((item) => item.group))])
    $('group').add(new Option(label, label))
  function show() {
    const filter = $('group').value
    const query = $('search').value.trim().toLowerCase()
    const results = catalog.filter(
      (item) =>
        (!onlyStars || prefs.favorites.includes(item.id)) &&
        (filter === '全部' || item.group === filter) &&
        (item.title + item.id).toLowerCase().includes(query),
    )
    const pages = Math.max(1, Math.ceil(results.length / size))
    page = Math.min(page, pages - 1)
    $('total').textContent = results.length + ' 个动作'
    $('page').textContent = page + 1 + ' / ' + pages
    $('prev').disabled = !page
    $('next').disabled = page >= pages - 1
    $('stars').classList.toggle('active', onlyStars)
    $('stars').textContent = onlyStars ? '♥' : '♡'
    $('tiles').replaceChildren()
    if (!results.length) {
      const empty = document.createElement('p')
      empty.style.gridColumn = '1/-1'
      empty.textContent = onlyStars
        ? '还没有匹配的收藏，点一下动作右上角的心吧。'
        : '没有找到，试试其他关键词。'
      $('tiles').append(empty)
    }
    for (const item of results.slice(page * size, page * size + size)) {
      const cell = document.createElement('div')
      cell.className = 'cell'
      cell.innerHTML = '<button class="tile"><img><span></span></button><button class="star"></button>'
      const [tile, star] = cell.children
      tile.title = tile.lastChild.textContent = item.title
      tile.firstChild.src = '../' + ((prefs.dark && item.dark) || item.file)
      tile.onclick = () => act('play', item.id)
      const saved = prefs.favorites.includes(item.id)
      star.title = saved ? '取消收藏' : '收藏'
      star.textContent = saved ? '♥' : '♡'
      star.onclick = () => act('favorite', item.id)
      $('tiles').append(cell)
    }
  }
  $('prev').onclick = () => {
    page--
    show()
  }
  $('next').onclick = () => {
    page++
    show()
  }
  $('stars').onclick = () => {
    onlyStars = !onlyStars
    page = 0
    show()
  }
  $('group').onchange = $('search').oninput = () => {
    page = 0
    show()
  }
  return (next, force = false) => {
    const changed = !prefs || prefs.dark !== next.dark || prefs.favorites.join() !== next.favorites.join()
    prefs = next
    if (!$('gallery').hidden && (changed || force)) show()
    else if ($('gallery').hidden) $('tiles').replaceChildren()
  }
}
