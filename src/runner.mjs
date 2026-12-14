import { newGame, step, frameMs, press, paint, pause, score } from '../vendor/game.mjs'

export function runner($, best) {
  const canvas = $('runner'),
    ctx = canvas.getContext('2d')
  const width = canvas.width
  let game = newGame(best),
    timer = null
  function render() {
    const { grid } = paint(game, width / 2, {})
    ctx.clearRect(0, 0, width, 16)
    grid.forEach((row, y) =>
      row.forEach((color, x) => {
        if (color === null) return
        ctx.fillStyle = '#' + color.toString(16).padStart(6, '0')
        ctx.fillRect(x, y, 1, 1)
      }),
    )
    $('score').textContent = String(score(game)).padStart(5, '0')
    $('gameStatus').textContent = {
      run: game.time < game.flashUntil ? '加速啦！' : '第 ' + (game.level + 1) + ' 段',
      paused: '休息一下',
      over: '撞到啦，再来一次？',
      ready: '准备好了吗？',
    }[game.mode]
    $('pause').disabled = ['ready', 'over'].includes(game.mode)
    $('pause').textContent = game.mode === 'paused' ? '继续' : '暂停'
    $('jump').textContent = { ready: '起跑 / 跳跃', run: '跳跃', paused: '继续', over: '重新起跑' }[
      game.mode
    ]
  }
  function schedule() {
    clearTimeout(timer)
    render()
    if (game.mode === 'run')
      timer = setTimeout(() => {
        const news = step(game, width)
        if (news?.hi) window.desk.act('high', news.hi)
        schedule()
      }, frameMs(game))
    if (game.mode === 'over')
      timer = setTimeout(() => {
        game.time = game.overAt + 401
      }, 410)
  }
  function jump() {
    const running = game.mode === 'run'
    game = press(game)
    if (!running) schedule()
  }
  function toggle() {
    pause(game)
    schedule()
  }
  $('jump').onclick = canvas.onclick = jump
  $('pause').onclick = toggle
  window.addEventListener('keydown', (e) => {
    if ($('arcade').hidden || $('gameRunner')?.hidden || e.repeat) return
    if (['Space', 'ArrowUp', 'KeyP'].includes(e.code)) {
      e.preventDefault()
      if (e.code === 'KeyP') toggle()
      else jump()
    }
  })
  const hold = () => {
    if (game.mode === 'run') toggle()
  }
  window.addEventListener('blur', hold)
  render()
  return hold
}
