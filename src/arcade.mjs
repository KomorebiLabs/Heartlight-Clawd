// Bay Arcade: multi-game controller hosting Bay Runner, Sneki Snake, and Bug Whack.
// Pure browser ESM, zero Node dependencies.

const SNAKE_COLS = 18
const SNAKE_ROWS = 12
const SNAKE_KEY = 'komorebi_snake_best'
const BUG_KEY = 'komorebi_bug_best'

function readBest(key) {
  try {
    return Math.max(0, Number(localStorage.getItem(key)) || 0)
  } catch {
    return 0
  }
}
function saveBest(key, val) {
  try {
    localStorage.setItem(key, String(val))
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export function createSnakeState() {
  return {
    mode: 'ready', // ready | run | paused | over
    body: [
      { x: 6, y: 6 },
      { x: 5, y: 6 },
      { x: 4, y: 6 },
    ],
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    food: { x: 12, y: 6, kind: 'leaf' },
    score: 0,
    eaten: 0,
  }
}

export function spawnSnakeFood(body, random = Math.random) {
  const taken = new Set(body.map((p) => p.x + ',' + p.y))
  const free = []
  for (let y = 0; y < SNAKE_ROWS; y++) {
    for (let x = 0; x < SNAKE_COLS; x++) {
      if (!taken.has(x + ',' + y)) free.push({ x, y })
    }
  }
  if (!free.length) return null
  const spot = free[Math.floor(random() * free.length)]
  const r = random()
  const kind = r < 0.16 ? 'star' : r < 0.55 ? 'leaf' : 'donut'
  return { ...spot, kind }
}

export function stepSnake(state, random = Math.random) {
  if (state.mode !== 'run') return { event: 'none' }
  const dir = state.nextDir
  state.dir = dir
  const head = { x: state.body[0].x + dir.x, y: state.body[0].y + dir.y }
  if (head.x < 0 || head.x >= SNAKE_COLS || head.y < 0 || head.y >= SNAKE_ROWS) {
    state.mode = 'over'
    return { event: 'over' }
  }
  const willEat = state.food && head.x === state.food.x && head.y === state.food.y
  const checkTail = willEat ? state.body : state.body.slice(0, -1)
  if (checkTail.some((p) => p.x === head.x && p.y === head.y)) {
    state.mode = 'over'
    return { event: 'over' }
  }
  state.body.unshift(head)
  if (willEat) {
    const pts = state.food.kind === 'star' ? 30 : 10
    state.score += pts
    state.eaten += 1
    const next = spawnSnakeFood(state.body, random)
    if (!next) {
      state.mode = 'over'
      return { event: 'win', points: pts }
    }
    state.food = next
    return { event: 'eat', points: pts }
  }
  state.body.pop()
  return { event: 'move' }
}

function initSnake($, onRecord) {
  const canvas = $('snakeCanvas')
  if (!canvas) return { pause() {}, best: () => 0 }
  const ctx = canvas.getContext('2d')
  const cell = 18
  let best = readBest(SNAKE_KEY)
  let state = createSnakeState()
  let timer = null

  function speedMs() {
    return Math.max(82, 168 - Math.floor(state.eaten / 4) * 10)
  }

  function draw() {
    const dark = document.body.dataset.theme === 'dark'
    ctx.fillStyle = dark ? '#1f231e' : '#f1f7ed'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = dark ? 'rgba(110, 220, 90, 0.08)' : 'rgba(40, 120, 35, 0.08)'
    ctx.lineWidth = 1
    for (let x = 0; x <= SNAKE_COLS; x++) {
      ctx.beginPath()
      ctx.moveTo(x * cell + 0.5, 0)
      ctx.lineTo(x * cell + 0.5, canvas.height)
      ctx.stroke()
    }
    for (let y = 0; y <= SNAKE_ROWS; y++) {
      ctx.beginPath()
      ctx.moveTo(0, y * cell + 0.5)
      ctx.lineTo(canvas.width, y * cell + 0.5)
      ctx.stroke()
    }
    if (state.food) {
      const cx = state.food.x * cell + cell / 2
      const cy = state.food.y * cell + cell / 2
      if (state.food.kind === 'star') {
        ctx.fillStyle = '#f5b82e'
        ctx.beginPath()
        ctx.arc(cx, cy, 6.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#fff5cc'
        ctx.beginPath()
        ctx.arc(cx - 2, cy - 2, 2, 0, Math.PI * 2)
        ctx.fill()
      } else if (state.food.kind === 'donut') {
        ctx.fillStyle = '#e27b58'
        ctx.beginPath()
        ctx.arc(cx, cy, 6, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = dark ? '#1f231e' : '#f1f7ed'
        ctx.beginPath()
        ctx.arc(cx, cy, 2.3, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillStyle = '#44d62c'
        ctx.beginPath()
        ctx.ellipse(cx, cy, 6.2, 4.4, -0.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#1b5f12'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(cx - 4, cy + 3)
        ctx.lineTo(cx + 4, cy - 3)
        ctx.stroke()
      }
    }
    state.body.forEach((seg, idx) => {
      const px = seg.x * cell + 1.5
      const py = seg.y * cell + 1.5
      const sz = cell - 3
      if (idx === 0) {
        ctx.fillStyle = '#25282c'
        ctx.beginPath()
        ctx.roundRect(px - 0.5, py - 0.5, sz + 1, sz + 1, 5)
        ctx.fill()
        ctx.strokeStyle = '#44d62c'
        ctx.lineWidth = 1.2
        ctx.stroke()
        // Glowing Razer-green eyes aligned with direction
        const ex1 = px + sz / 2 + state.dir.x * 3 - state.dir.y * 3.2
        const ey1 = py + sz / 2 + state.dir.y * 3 + state.dir.x * 3.2
        const ex2 = px + sz / 2 + state.dir.x * 3 + state.dir.y * 3.2
        const ey2 = py + sz / 2 + state.dir.y * 3 - state.dir.x * 3.2
        for (const [ex, ey] of [
          [ex1, ey1],
          [ex2, ey2],
        ]) {
          ctx.fillStyle = '#44d62c'
          ctx.beginPath()
          ctx.arc(ex, ey, 2.3, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#ffffff'
          ctx.beginPath()
          ctx.arc(ex - 0.5, ey - 0.5, 0.8, 0, Math.PI * 2)
          ctx.fill()
        }
      } else {
        ctx.fillStyle = idx % 2 === 1 ? '#30343a' : '#32c822'
        ctx.beginPath()
        ctx.roundRect(px + 0.5, py + 0.5, sz - 1, sz - 1, 4)
        ctx.fill()
      }
    })
    $('snakeScore').textContent = String(state.score).padStart(4, '0')
    $('snakeStatus').textContent = {
      ready: '方向键 / WASD 控制 Sneki',
      run: '长度 ' + state.body.length + ' · 吃嫩叶和星星！',
      paused: '休息一下',
      over: '撞到啦，得分 ' + state.score + '！',
    }[state.mode]
    $('snakeStart').textContent = {
      ready: '开始游戏',
      run: '重新开始',
      paused: '继续',
      over: '再来一局',
    }[state.mode]
    $('snakePause').disabled = !['run', 'paused'].includes(state.mode)
    $('snakePause').textContent = state.mode === 'paused' ? '继续' : '暂停'
  }

  function stopTimer() {
    clearTimeout(timer)
    timer = null
  }

  function loop() {
    stopTimer()
    if (state.mode !== 'run') return
    timer = setTimeout(() => {
      const res = stepSnake(state)
      if (state.score > best) {
        best = state.score
        saveBest(SNAKE_KEY, best)
        onRecord('snake', best)
      }
      draw()
      if (res.event === 'over' || res.event === 'win') {
        stopTimer()
        if (res.event === 'win') window.desk.act('win')
      } else {
        loop()
      }
    }, speedMs())
  }

  function startOrResume() {
    if (state.mode === 'paused') {
      state.mode = 'run'
      draw()
      loop()
      return
    }
    state = createSnakeState()
    state.mode = 'run'
    draw()
    loop()
  }

  function togglePause() {
    if (state.mode === 'run') {
      state.mode = 'paused'
      stopTimer()
      draw()
    } else if (state.mode === 'paused') {
      state.mode = 'run'
      draw()
      loop()
    }
  }

  function steer(dx, dy) {
    if (state.mode === 'ready' || state.mode === 'over') {
      startOrResume()
    }
    if (state.mode !== 'run') return
    if (dx === -state.dir.x && dy === -state.dir.y) return
    state.nextDir = { x: dx, y: dy }
  }

  $('snakeStart').onclick = startOrResume
  $('snakePause').onclick = togglePause
  document.querySelectorAll('[data-sdir]').forEach((btn) => {
    btn.onclick = () => {
      const [dx, dy] = btn.dataset.sdir.split(',').map(Number)
      steer(dx, dy)
    }
  })
  window.addEventListener('keydown', (e) => {
    if ($('arcade').hidden || $('gameSnake')?.hidden) return
    const map = {
      ArrowUp: [0, -1],
      KeyW: [0, -1],
      ArrowDown: [0, 1],
      KeyS: [0, 1],
      ArrowLeft: [-1, 0],
      KeyA: [-1, 0],
      ArrowRight: [1, 0],
      KeyD: [1, 0],
    }
    if (map[e.code]) {
      e.preventDefault()
      steer(...map[e.code])
    } else if (e.code === 'Space') {
      e.preventDefault()
      if (state.mode === 'ready' || state.mode === 'over' || state.mode === 'paused') startOrResume()
    } else if (e.code === 'KeyP') {
      e.preventDefault()
      togglePause()
    }
  })

  draw()
  return {
    pause() {
      if (state.mode === 'run') togglePause()
    },
    redraw: draw,
    best: () => best,
  }
}

function initBugWhack($, onRecord) {
  const board = $('bugBoard')
  if (!board) return { pause() {}, best: () => 0 }
  let best = readBest(BUG_KEY)
  let running = false
  let score = 0
  let combo = 0
  let left = 30
  let tickTimer = null
  let spawnTimer = null
  const holes = Array.from({ length: 9 }, (_, idx) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'bugHole'
    btn.dataset.hole = String(idx)
    btn.innerHTML = '<span class="holeMark"></span>'
    board.append(btn)
    return { btn, kind: null, hideAt: 0 }
  })

  function renderHole(h) {
    h.btn.className = 'bugHole' + (h.kind ? ' up ' + h.kind : '')
    const mark = h.btn.firstElementChild
    if (!h.kind) {
      mark.innerHTML = ''
    } else if (h.kind === 'bug') {
      mark.innerHTML = '<span class="bugGlyph" aria-label="Bug">🐛</span>'
    } else if (h.kind === 'gold') {
      mark.innerHTML = '<span class="bugGlyph gold" aria-label="高危 Bug">🐞</span>'
    } else if (h.kind === 'clawd') {
      mark.innerHTML = '<img class="holePet" src="../assets/32x32.png" alt="Clawd" />'
    } else if (h.kind === 'sneki') {
      mark.innerHTML = '<img class="holePet" src="../assets/sneki-32.svg" alt="Sneki" />'
    }
  }

  function clearHoles() {
    for (const h of holes) {
      h.kind = null
      renderHole(h)
    }
  }

  function updateHud(msg) {
    $('bugScore').textContent = String(score).padStart(4, '0')
    $('bugTimer').textContent = left + 's'
    if (msg !== undefined) $('bugStatus').textContent = msg
    $('bugStart').textContent = running ? '重新开始' : left === 0 ? '再来一局' : '开始拍 Bug'
  }

  function stop(msg) {
    running = false
    clearInterval(tickTimer)
    clearTimeout(spawnTimer)
    tickTimer = spawnTimer = null
    clearHoles()
    if (msg) updateHud(msg)
  }

  function scheduleSpawn() {
    if (!running) return
    const now = Date.now()
    for (const h of holes) {
      if (h.kind && now >= h.hideAt) {
        h.kind = null
        renderHole(h)
      }
    }
    const empty = holes.filter((h) => !h.kind)
    if (empty.length) {
      const h = empty[Math.floor(Math.random() * empty.length)]
      const r = Math.random()
      h.kind = r < 0.62 ? 'bug' : r < 0.78 ? 'gold' : r < 0.89 ? 'clawd' : 'sneki'
      const stay = h.kind === 'gold' ? 900 : h.kind === 'bug' ? 1280 : 1150
      h.hideAt = now + stay
      renderHole(h)
    }
    const gap = Math.max(380, 680 - (30 - left) * 9)
    spawnTimer = setTimeout(scheduleSpawn, gap)
  }

  function start() {
    stop()
    running = true
    score = 0
    combo = 0
    left = 30
    updateHud('快拍冒出来的红 Bug，别误伤伙伴！')
    scheduleSpawn()
    tickTimer = setInterval(() => {
      left -= 1
      if (left <= 0) {
        left = 0
        const newRec = score > best
        if (newRec) {
          best = score
          saveBest(BUG_KEY, best)
          onRecord('bug', best)
        }
        stop(newRec ? '新纪录！30 秒共清理 ' + score + ' 分！' : '时间到！本轮得分 ' + score + ' 分')
        if (newRec && score > 0) window.desk.act('win')
      } else {
        updateHud()
      }
    }, 1000)
  }

  holes.forEach((h) => {
    h.btn.onclick = () => {
      if (!running || !h.kind) return
      const hit = h.kind
      h.kind = null
      renderHole(h)
      if (hit === 'bug' || hit === 'gold') {
        combo += 1
        const base = hit === 'gold' ? 25 : 10
        const bonus = combo >= 5 ? 2 : combo >= 3 ? 1.5 : 1
        const pts = Math.round(base * bonus)
        score += pts
        updateHud(combo >= 3 ? '连击 ×' + combo + '！+' + pts + ' 分' : '漂亮！消灭 Bug +' + pts)
        if (score > best) {
          best = score
          saveBest(BUG_KEY, best)
          onRecord('bug', best)
        }
      } else {
        combo = 0
        score = Math.max(0, score - 10)
        updateHud(hit === 'sneki' ? '嘶～那是 Sneki 啦！-10 分' : '哎呀拍到 Clawd 啦！-10 分')
      }
    }
  })

  $('bugStart').onclick = start
  updateHud('30 秒限时：拍 Bug 得分，别点到 Clawd 和 Sneki！')

  return {
    pause() {
      if (running) stop('已暂停，点按钮随时再开一局')
    },
    best: () => best,
  }
}

export function arcade($, runnerHold, getRunnerBest) {
  let active = 'runner'
  const titles = {
    runner: '海湾跑酷',
    snake: 'Sneki 贪吃蛇',
    bug: '拍 Bug 达人',
  }
  const pills = document.querySelectorAll('[data-game]')
  const views = {
    runner: $('gameRunner'),
    snake: $('gameSnake'),
    bug: $('gameBug'),
  }

  function updateRecord() {
    const val =
      active === 'runner'
        ? getRunnerBest()
        : active === 'snake'
          ? snake.best()
          : bug.best()
    $('record').textContent = '最高分 ' + val
  }

  const snake = initSnake($, (which) => {
    if (active === which) updateRecord()
  })
  const bug = initBugWhack($, (which) => {
    if (active === which) updateRecord()
  })

  function holdAll() {
    runnerHold?.()
    snake.pause()
    bug.pause()
  }

  function switchGame(next) {
    if (!views[next]) return
    if (next !== active) holdAll()
    active = next
    $('arcadeTitle').textContent = titles[next]
    pills.forEach((b) => b.setAttribute('aria-pressed', b.dataset.game === next))
    for (const [k, el] of Object.entries(views)) {
      if (el) el.hidden = k !== next
    }
    if (next === 'snake') snake.redraw?.()
    updateRecord()
  }

  pills.forEach((b) => {
    b.onclick = () => switchGame(b.dataset.game)
  })
  window.addEventListener('blur', holdAll)
  switchGame('runner')

  return {
    hold: holdAll,
    syncRecord: updateRecord,
    switchGame,
    get active() {
      return active
    },
  }
}
