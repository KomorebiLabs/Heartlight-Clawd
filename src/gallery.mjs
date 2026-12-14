export function gallery($, catalog, emotes = []) {
  const act = window.desk.act
  let page = 0,
    onlyStars = false,
    prefs,
    who = 'clawd',
    snekiData = null
  const size = 12
  const switchBtns = document.querySelectorAll('[data-gwho]')
  const clawdAll = [...catalog, ...emotes.map((e) => ({ ...e, emote: true }))]

  function fillGroups(list) {
    const prev = $('group').value
    const groups = ['全部', ...new Set(list.map((item) => item.group))]
    $('group').replaceChildren(...groups.map((label) => new Option(label, label)))
    if (groups.includes(prev)) $('group').value = prev
  }

  fillGroups(clawdAll)

  function show() {
    switchBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.gwho === who))
    const isSneki = who === 'sneki'
    $('stars').hidden = isSneki
    const source = isSneki ? snekiData?.items || [] : clawdAll
    const filter = $('group').value || '全部'
    const query = $('search').value.trim().toLowerCase()
    const results = source.filter(
      (item) =>
        (isSneki || !onlyStars || (!item.emote && prefs.favorites.includes(item.id))) &&
        (filter === '全部' || item.group === filter) &&
        (item.title + ' ' + (item.slot || '') + ' ' + item.id).toLowerCase().includes(query),
    )
    const pages = Math.max(1, Math.ceil(results.length / size))
    page = Math.min(page, pages - 1)
    $('total').textContent = results.length + ' 个动作'
    $('page').textContent = page + 1 + ' / ' + pages
    $('prev').disabled = !page
    $('next').disabled = page >= pages - 1
    $('stars').classList.toggle('active', onlyStars)
    $('stars').textContent = onlyStars ? '♥' : '♡'
    const footer = $('progress').parentElement
    if (isSneki) {
      $('progress').textContent =
        (snekiData?.name || 'Sneki') + ' 专属图鉴 · 共 ' + source.length + ' 张独立动图'
      footer.lastChild.textContent = snekiData?.live
        ? ' · 点卡片现场表演'
        : ' · 点卡片将自动召唤并表演'
    } else {
      footer.lastChild.textContent = ' · 含 ' + emotes.length + ' 款扩展表情 · 点心形收藏'
    }
    $('tiles').replaceChildren()
    if (!results.length) {
      const empty = document.createElement('p')
      empty.style.gridColumn = '1/-1'
      empty.textContent = isSneki
        ? '没有找到匹配的 Sneki 动图，试试清空搜索词。'
        : onlyStars
          ? '还没有匹配的收藏，点一下动作右上角的心吧。'
          : '没有找到，试试其他关键词。'
      $('tiles').append(empty)
      return
    }
    for (const item of results.slice(page * size, page * size + size)) {
      const cell = document.createElement('div')
      cell.className = 'cell'
      cell.innerHTML =
        isSneki || item.emote
          ? '<button class="tile"><img class="custom"><span></span></button>'
          : '<button class="tile"><img><span></span></button><button class="star"></button>'
      const tile = cell.firstElementChild
      tile.title = tile.lastChild.textContent = item.title
      if (isSneki) {
        tile.firstChild.src = item.url
        tile.onclick = () =>
          act('playGif', { key: item.key, packFile: item.packFile, slot: item.slot, title: item.title })
      } else if (item.emote) {
        tile.firstChild.src = '../' + item.file
        tile.onclick = () => act('playEmote', item.id)
      } else {
        tile.firstChild.src = '../' + ((prefs.dark && item.dark) || item.file)
        tile.onclick = () => act('play', item.id)
        const star = cell.lastElementChild
        const saved = prefs.favorites.includes(item.id)
        star.title = saved ? '取消收藏' : '收藏'
        star.textContent = saved ? '♥' : '♡'
        star.onclick = () => act('favorite', item.id)
      }
      $('tiles').append(cell)
    }
  }

  async function selectWho(nextWho) {
    who = nextWho
    page = 0
    if (who === 'sneki') {
      snekiData = await act('snekiGallery')
      fillGroups(snekiData?.items || [])
    } else {
      fillGroups(clawdAll)
    }
    show()
  }

  switchBtns.forEach((b) => {
    b.onclick = () => selectWho(b.dataset.gwho)
  })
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
  return async (next, force = false) => {
    const changed =
      !prefs ||
      prefs.dark !== next.dark ||
      prefs.favorites.join() !== next.favorites.join() ||
      prefs.persona !== next.persona
    prefs = next
    if (!$('gallery').hidden && (changed || force)) {
      if (force && next.persona === 'sneki' && who !== 'sneki') {
        await selectWho('sneki')
        return
      }
      if (who === 'sneki') {
        snekiData = await act('snekiGallery')
        fillGroups(snekiData?.items || [])
      }
      show()
    } else if ($('gallery').hidden) {
      $('tiles').replaceChildren()
    }
  }
}
