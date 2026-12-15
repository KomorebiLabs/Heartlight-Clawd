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
  const kind = r < 0.18 ? 'star' : r < 0.56 ? 'leaf' : 'donut'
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
    const eatenKind = state.food.kind
    const pts = eatenKind === 'star' ? 30 : eatenKind === 'donut' ? 15 : 10
    state.score += pts
    state.eaten += 1
    const next = spawnSnakeFood(state.body, random)
    if (!next) {
      state.mode = 'over'
      return { event: 'win', points: pts, kind: eatenKind, at: head }
    }
    state.food = next
    return { event: 'eat', points: pts, kind: eatenKind, at: head }
  }
  state.body.pop()
  return { event: 'move' }
}

function initSnake($, onRecord) {
  const canvas = $('snakeCanvas')
  if (!canvas) return { pause() {}, best: () => 0 }
  const ctx = canvas.getContext('2d')
  const cell = canvas.width / SNAKE_COLS
  let best = readBest(SNAKE_KEY)
  let state = createSnakeState()
  let timer = null
  let raf = null
  let particles = []
  let popups = []
  let shake = 0

  function speedMs() {
    return Math.max(78, 164 - Math.floor(state.eaten / 4) * 10)
  }

  function spawnFx(gx, gy, pts, kind) {
    const cx = (gx + 0.5) * cell
    const cy = (gy + 0.5) * cell
    const palette =
      kind === 'star'
        ? ['#ffd84d', '#fff3a8', '#ff9d42']
        : kind === 'donut'
          ? ['#ff85a2', '#f28b50', '#ffe3a3']
          : ['#44d62c', '#88f76c', '#c8ffb4']
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.4
      const sp = 1.1 + Math.random() * 2.2
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        color: palette[i % palette.length],
        r: 1.8 + Math.random() * 2,
      })
    }
    popups.push({
      x: cx,
      y: cy - 4,
      text: '+' + pts,
      color: kind === 'star' ? '#d98600' : kind === 'donut' ? '#c94c38' : '#248c1b',
      life: 1,
    })
    ensureAnim()
  }

  function ensureAnim() {
    if (raf != null) return
    const frame = () => {
      raf = null
      draw()
      if (state.mode === 'run' || particles.length || popups.length || shake > 0.2) {
        raf = requestAnimationFrame(frame)
      }
    }
    raf = requestAnimationFrame(frame)
  }

  function stopAnim() {
    if (raf != null) {
      cancelAnimationFrame(raf)
      raf = null
    }
  }

  function drawStar(cx, cy, outerR, innerR, rot) {
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR
      const a = rot + (i * Math.PI) / 5 - Math.PI / 2
      const x = cx + Math.cos(a) * r
      const y = cy + Math.sin(a) * r
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
  }

  function draw() {
    const now = performance.now() / 1000
    const dark = document.body.dataset.theme === 'dark'
    ctx.save()
    if (shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake)
      shake *= 0.82
    } else shake = 0

    // Soft alternating meadow checkerboard
    const cA = dark ? '#1c241b' : '#edf6e7'
    const cB = dark ? '#202a1f' : '#e4f0dc'
    for (let y = 0; y < SNAKE_ROWS; y++) {
      for (let x = 0; x < SNAKE_COLS; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? cA : cB
        ctx.fillRect(x * cell, y * cell, cell, cell)
      }
    }

    // Subtle glowing food with gentle pulse
    if (state.food) {
      const cx = (state.food.x + 0.5) * cell
      const cy = (state.food.y + 0.5) * cell
      const pulse = 1 + Math.sin(now * 5.2) * 0.1
      const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.65)
      if (state.food.kind === 'star') {
        glow.addColorStop(0, 'rgba(255, 206, 62, 0.45)')
        glow.addColorStop(1, 'rgba(255, 206, 62, 0)')
      } else if (state.food.kind === 'donut') {
        glow.addColorStop(0, 'rgba(240, 128, 128, 0.38)')
        glow.addColorStop(1, 'rgba(240, 128, 128, 0)')
      } else {
        glow.addColorStop(0, 'rgba(68, 214, 44, 0.36)')
        glow.addColorStop(1, 'rgba(68, 214, 44, 0)')
      }
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(cx, cy, cell * 0.65, 0, Math.PI * 2)
      ctx.fill()

      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(pulse, pulse)
      if (state.food.kind === 'star') {
        drawStar(0, 0, 7.6, 3.6, now * 1.4)
        ctx.fillStyle = '#f5b82e'
        ctx.fill()
        ctx.strokeStyle = '#fff3b0'
        ctx.lineWidth = 1
        ctx.stroke()
      } else if (state.food.kind === 'donut') {
        ctx.fillStyle = '#d98a52'
        ctx.beginPath()
        ctx.arc(0, 0, 6.8, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#ff85a2'
        ctx.beginPath()
        ctx.arc(0, -0.5, 5.8, Math.PI * 0.95, Math.PI * 2.05)
        ctx.fill()
        ctx.fillStyle = dark ? cA : cA
        ctx.beginPath()
        ctx.arc(0, 0, 2.4, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#fff5a5'
        ctx.fillRect(-3.2, -3.5, 2, 1.2)
        ctx.fillStyle = '#7ce0ff'
        ctx.fillRect(1.2, -4, 2, 1.2)
      } else {
        ctx.fillStyle = '#3dc928'
        ctx.beginPath()
        ctx.ellipse(0, 0, 7.2, 4.8, -0.52, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#8ef576'
        ctx.beginPath()
        ctx.ellipse(-1.4, -1.2, 3.2, 1.6, -0.52, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#1b5f12'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(-5, 3.4)
        ctx.lineTo(5, -3.4)
        ctx.stroke()
      }
      ctx.restore()
    }

    // Connected smooth Sneki body (tail -> head)
    const len = state.body.length
    for (let i = len - 1; i >= 1; i--) {
      const seg = state.body[i]
      const prev = state.body[i - 1]
      const cx = (seg.x + 0.5) * cell
      const cy = (seg.y + 0.5) * cell
      const pcx = (prev.x + 0.5) * cell
      const pcy = (prev.y + 0.5) * cell
      const taper = i === len - 1 ? 0.72 : i === len - 2 ? 0.86 : 0.94
      const r = (cell * 0.43) * taper
      // Bridge to next segment so body flows smoothly
      ctx.strokeStyle = i % 2 === 1 ? '#292e33' : '#2eb820'
      ctx.lineWidth = r * 1.85
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(pcx, pcy)
      ctx.stroke()
      // Soft emerald dorsal dot highlight
      ctx.fillStyle = i % 2 === 1 ? 'rgba(68, 214, 44, 0.72)' : 'rgba(182, 255, 168, 0.55)'
      ctx.beginPath()
      ctx.arc(cx, cy, Math.max(1.5, r * 0.34), 0, Math.PI * 2)
      ctx.fill()
    }

    // Sneki head + flicking little tongue + glowing Razer eyes
    if (len > 0) {
      const head = state.body[0]
      const hx = (head.x + 0.5) * cell
      const hy = (head.y + 0.5) * cell
      if (state.mode === 'run' && Math.sin(now * 6) > 0.65) {
        const tx = hx + state.dir.x * (cell * 0.55)
        const ty = hy + state.dir.y * (cell * 0.55)
        ctx.strokeStyle = '#ff5a6e'
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.moveTo(hx + state.dir.x * 6, hy + state.dir.y * 6)
        ctx.lineTo(tx, ty)
        ctx.lineTo(tx + state.dir.x * 3 - state.dir.y * 2.5, ty + state.dir.y * 3 + state.dir.x * 2.5)
        ctx.moveTo(tx, ty)
        ctx.lineTo(tx + state.dir.x * 3 + state.dir.y * 2.5, ty + state.dir.y * 3 - state.dir.x * 2.5)
        ctx.stroke()
      }
      ctx.fillStyle = '#22262a'
      ctx.beginPath()
      ctx.roundRect(head.x * cell + 1, head.y * cell + 1, cell - 2, cell - 2, 7)
      ctx.fill()
      ctx.strokeStyle = '#44d62c'
      ctx.lineWidth = 1.5
      ctx.stroke()
      const ex1 = hx + state.dir.x * 3.2 - state.dir.y * 4
      const ey1 = hy + state.dir.y * 3.2 + state.dir.x * 4
      const ex2 = hx + state.dir.x * 3.2 + state.dir.y * 4
      const ey2 = hy + state.dir.y * 3.2 - state.dir.x * 4
      for (const [ex, ey] of [
        [ex1, ey1],
        [ex2, ey2],
      ]) {
        ctx.fillStyle = '#44d62c'
        ctx.beginPath()
        ctx.arc(ex, ey, 2.7, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(ex - 0.6, ey - 0.6, 0.95, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // Burst particles & score popups
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.x += p.vx
      p.y += p.vy
      p.vx *= 0.94
      p.vy *= 0.94
      p.life -= 0.045
      if (p.life <= 0) {
        particles.splice(i, 1)
        continue
      }
      ctx.globalAlpha = p.life
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.font = '700 12px "Xiaolai", sans-serif'
    ctx.textAlign = 'center'
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i]
      pop.y -= 0.75
      pop.life -= 0.032
      if (pop.life <= 0) {
        popups.splice(i, 1)
        continue
      }
      ctx.globalAlpha = pop.life
      ctx.fillStyle = dark ? '#fff7d6' : pop.color
      ctx.fillText(pop.text, pop.x, pop.y)
    }
    ctx.globalAlpha = 1

    // Soft overlay banner on paused / over
    if (state.mode === 'paused' || state.mode === 'over') {
      ctx.fillStyle = dark ? 'rgba(18, 22, 18, 0.56)' : 'rgba(250, 246, 238, 0.66)'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = dark ? '#eef8ea' : '#2c4627'
      ctx.font = '700 18px "Xiaolai", sans-serif'
      ctx.fillText(state.mode === 'over' ? '本局得分 ' + state.score : '休息一下，随时继续', canvas.width / 2, canvas.height / 2 - 4)
      ctx.font = '12.5px "Xiaolai", sans-serif'
      ctx.fillStyle = dark ? '#a8cca0' : '#53724e'
      ctx.fillText(state.mode === 'over' ? '按空格或点下方按钮再来一局' : '按 P 或点右侧「继续」恢复', canvas.width / 2, canvas.height / 2 + 18)
    }
    ctx.restore()

    $('snakeScore').textContent = String(state.score).padStart(4, '0')
    $('snakeStatus').textContent = {
      ready: '方向键 / WASD 控制 Sneki',
      run: '长度 ' + state.body.length + ' · 速度 Lv.' + (1 + Math.floor(state.eaten / 4)),
      paused: '已暂停 · 长度 ' + state.body.length,
      over: '撞到啦，本局得分 ' + state.score + '！',
    }[state.mode]
    // Distinct labels so primary & pause buttons never both say "继续"
    $('snakeStart').textContent = {
      ready: '开始游戏',
      run: '重新开始',
      paused: '重新开始',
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
      if (res.event === 'eat' || res.event === 'win') {
        spawnFx(res.at.x, res.at.y, res.points, res.kind)
      } else if (res.event === 'over') {
        shake = 7
        ensureAnim()
      }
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

  function startNew() {
    particles = []
    popups = []
    shake = 0
    state = createSnakeState()
    state.mode = 'run'
    draw()
    ensureAnim()
    loop()
  }

  function togglePause() {
    if (state.mode === 'run') {
      state.mode = 'paused'
      stopTimer()
      stopAnim()
      draw()
    } else if (state.mode === 'paused') {
      state.mode = 'run'
      draw()
      ensureAnim()
      loop()
    }
  }

  function steer(dx, dy) {
    if (state.mode === 'ready' || state.mode === 'over') {
      startNew()
    } else if (state.mode === 'paused') {
      togglePause()
    }
    if (state.mode !== 'run') return
    if (dx === -state.dir.x && dy === -state.dir.y) return
    state.nextDir = { x: dx, y: dy }
  }

  $('snakeStart').onclick = startNew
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
      if (state.mode === 'paused') togglePause()
      else if (state.mode === 'ready' || state.mode === 'over') startNew()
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
    btn.innerHTML = '<span class="holePit"></span><span class="holeMark"></span><span class="holeMound"></span>'
    board.append(btn)
    return { btn, kind: null, hideAt: 0 }
  })

  function popFloat(btn, text, tone) {
    const el = document.createElement('span')
    el.className = 'bugFloat ' + tone
    el.textContent = text
    btn.append(el)
    setTimeout(() => el.remove(), 560)
  }

  function renderHole(h) {
    h.btn.className = 'bugHole' + (h.kind ? ' up ' + h.kind : '')
    const mark = h.btn.querySelector('.holeMark')
    if (!h.kind) {
      mark.innerHTML = ''
    } else if (h.kind === 'bug') {
      mark.innerHTML = '<span class="bugGlyph" aria-label="Bug">🐛</span>'
    } else if (h.kind === 'rush') {
      mark.innerHTML = '<span class="bugGlyph rush" aria-label="极速 Bug">👾</span>'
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
    const bar = $('bugTimeFill')
    if (bar) {
      bar.style.width = Math.round((left / 30) * 100) + '%'
      bar.classList.toggle('warn', running && left <= 12 && left > 5)
      bar.classList.toggle('danger', running && left <= 5)
    }
    const comboEl = $('bugCombo')
    if (comboEl) {
      comboEl.hidden = !running || combo < 2
      if (!comboEl.hidden) comboEl.textContent = '🔥 ×' + combo
    }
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
      h.kind = r < 0.48 ? 'bug' : r < 0.66 ? 'rush' : r < 0.8 ? 'gold' : r < 0.9 ? 'clawd' : 'sneki'
      const stay = h.kind === 'rush' ? 760 : h.kind === 'gold' ? 880 : h.kind === 'bug' ? 1240 : 1120
      h.hideAt = now + stay
      renderHole(h)
    }
    const rushBoost = left <= 5 ? 90 : 0
    const gap = Math.max(300, 640 - (30 - left) * 9 - rushBoost)
    spawnTimer = setTimeout(scheduleSpawn, gap)
  }

  function start() {
    stop()
    running = true
    score = 0
    combo = 0
    left = 30
    updateHud('快拍冒出来的 Bug，连击翻倍，别误拍小宠！')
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
        updateHud(left === 5 ? '⚡ 最后 5 秒冲刺时间！' : undefined)
      }
    }, 1000)
  }

  holes.forEach((h) => {
    h.btn.onclick = () => {
      if (!running || !h.kind) return
      const hit = h.kind
      h.kind = null
      renderHole(h)
      if (hit === 'bug' || hit === 'gold' || hit === 'rush') {
        combo += 1
        const base = hit === 'gold' ? 25 : hit === 'rush' ? 20 : 10
        const bonus = combo >= 5 ? 2 : combo >= 3 ? 1.5 : 1
        const pts = Math.round(base * bonus)
        score += pts
        h.btn.classList.add('hitFlash')
        setTimeout(() => h.btn.classList.remove('hitFlash'), 220)
        popFloat(h.btn, (hit === 'gold' ? '★ +' : '+') + pts, hit === 'gold' ? 'gold' : 'good')
        updateHud(combo >= 3 ? '连击 ×' + combo + '！+' + pts + ' 分' : '漂亮！消灭 Bug +' + pts)
        if (score > best) {
          best = score
          saveBest(BUG_KEY, best)
          onRecord('bug', best)
        }
      } else {
        combo = 0
        score = Math.max(0, score - 10)
        h.btn.classList.add('missShake')
        setTimeout(() => h.btn.classList.remove('missShake'), 280)
        popFloat(h.btn, '-10', 'bad')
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
