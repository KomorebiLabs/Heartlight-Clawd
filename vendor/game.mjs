// Extracted from zhanbodev/clawd-buddy 1.4.0 hooks/clawd-game.js
const H = 16
// The ground line is the next to last pixel row, and everything stands on the row above it.
// In the terminal that puts the feet at the bottom of one row of cells and the ground at the
// top of the next: a cell shows one color over another, so feet sharing a cell with the
// ground would be lost in it.
const GROUND_Y = H - 2
const FEET = GROUND_Y - 1
// The mascot, side on and facing right, a few cells in from the left; its body is 11 pixels
// wide and 4 tall over a row of legs
const CLAWD_X = 6
const CLAWD_TOP = FEET - 4
// A jump rises 9 pixels and lasts 0.7 seconds
const JUMP_V = 51.4
const GRAVITY = 147
const AIR_S = (2 * JUMP_V) / GRAVITY
// The run starts at 30 pixels a second and speeds up by 5 every 100 points, up to 65
const SPEED_START = 30
const SPEED_UP = 5
const SPEED_MAX = 65
// Up to 50 pixels a second each frame moves the world a pixel; faster, two
const ONE_PIXEL_MAX = 50
// Between frames while nothing moves (before the start, paused, after a crash)
const IDLE_MS = 50
// The desktop's drawings carry the run this many seconds on their own, so obstacles are laid
// out that far past the right edge: they slide in by the drawing's own animation
export const HOLD_S = 6
const AHEAD = SPEED_MAX * HOLD_S

const ORANGE = 0xd97757
const EYE = 0x000000
const GREEN = 0x5fae5f
const RED = 0xe5484d
const WHITE = 0xf5f0e8
const GROUND = 0x8a8a8a
const FLECK = 0x555555
const CLOUD = 0x4a4a4a
// Pixels from one fleck on the ground to the next: even, so each fleck starts on a cell
const FLECK_EVERY = 30
const SCORE = 'rgb(170,170,170)'
const MESSAGE = 'rgb(230,230,230)'
const FASTER = 'rgb(249,199,79)'

function blankGrid(width, height = H) {
  return Array.from({ length: height }, () => Array(width).fill(null))
}

function px(grid, x, y, color) {
  x = Math.round(x)
  y = Math.round(y)
  if (y >= 0 && y < grid.length && x >= 0 && x < grid[0].length) grid[y][x] = color
}

function rect(grid, x, y, w, h, color) {
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) px(grid, x + xx, y + yy, color)
}

// The mascot side on, facing right, its head on row top: both eyes toward the front, a stubby
// arm either side, the legs taking turns. In the air the arms go up and the legs tuck in; after
// a crash the eyes squeeze shut.
//
//   .███████████.        ██.........██     in the air
//   .████▪████▪█.        .█▪████▪███..
//   █████████████
//   .███████████.
//   ..█.█...█.█..        running, the other step one pixel on
function drawRunner(grid, top, frame, air, dead) {
  const x = CLAWD_X
  rect(grid, x, top, 11, 4, ORANGE)
  if (dead) {
    rect(grid, x + 3, top + 1, 2, 1, EYE)
    rect(grid, x + 8, top + 1, 2, 1, EYE)
  } else {
    px(grid, x + 4, top + 1, EYE)
    px(grid, x + 9, top + 1, EYE)
  }
  if (air) {
    px(grid, x - 1, top + 1, ORANGE)
    px(grid, x - 2, top, ORANGE)
    px(grid, x + 11, top + 1, ORANGE)
    px(grid, x + 12, top, ORANGE)
  } else {
    px(grid, x - 1, top + 2, ORANGE)
    px(grid, x + 11, top + 2, ORANGE)
  }
  const legs = air ? [2, 4, 8, 10] : frame ? [1, 3, 7, 9] : [2, 4, 8, 10]
  for (const lx of legs) px(grid, x + lx, top + 4, ORANGE)
}

// What comes along the ground: cacti of three kinds, and a red bug
const KINDS = {
  cactus: { w: 3, h: 4 },
  tall: { w: 3, h: 6 },
  pair: { w: 7, h: 5 },
  bug: { w: 5, h: 3 },
}

function drawObstacle(grid, kind, x) {
  const { h } = KINDS[kind]
  const top = FEET - h + 1
  if (kind === 'bug') {
    rect(grid, x, top, 5, 2, RED)
    px(grid, x, top, WHITE)
    for (const lx of [0, 2, 4]) px(grid, x + lx, top + 2, RED)
    return
  }
  const cactus = (cx, ch) => {
    const t = FEET - ch + 1
    rect(grid, cx + 1, t, 1, ch, GREEN)
    px(grid, cx, t + 1, GREEN)
    px(grid, cx, t + 2, GREEN)
    px(grid, cx + 2, t + 2, GREEN)
    px(grid, cx + 2, t + 3, GREEN)
  }
  if (kind === 'pair') {
    cactus(x, 5)
    cactus(x + 4, 4)
  } else cactus(x, h)
}

function drawCloud(grid, x, y) {
  rect(grid, x + 1, y, 4, 1, CLOUD)
  rect(grid, x, y + 1, 6, 1, CLOUD)
}

export function newGame(hi) {
  return {
    mode: 'ready',
    top: CLAWD_TOP,
    vy: 0,
    speed: SPEED_START,
    level: 0,
    dist: 0,
    obstacles: [],
    clouds: [],
    nextGap: 60,
    // Milliseconds of game time, and when things happened in it
    time: 0,
    overAt: 0,
    flashUntil: 0,
    escUntil: 0,
    hi: hi || 0,
  }
}

export function score(g) {
  return Math.floor(g.dist / 3)
}

function onGround(g) {
  return g.top >= CLAWD_TOP && g.vy === 0
}

// Pixels the world moves each frame, and how long a frame is
function stride(g) {
  return g.speed > ONE_PIXEL_MAX ? 2 : 1
}

export function frameMs(g) {
  return g.mode === 'run' ? (stride(g) * 1000) / g.speed : IDLE_MS
}

function jump(g) {
  g.vy = -JUMP_V
}

// A press: the first starts the run with a jump, then each jumps if on the ground, and after a
// crash, once it has sunk in, starts over. Returns the state to go on with.
export function press(g) {
  if (g.mode === 'ready') {
    g.mode = 'run'
    jump(g)
  } else if (g.mode === 'run') {
    if (onGround(g)) jump(g)
  } else if (g.mode === 'paused') {
    g.mode = 'run'
  } else if (g.mode === 'over' && g.time - g.overAt > 400) {
    const fresh = newGame(g.hi)
    fresh.mode = 'run'
    jump(fresh)
    return fresh
  }
  return g
}

// The desktop's Start: a run from the beginning, on the ground
export function start(g) {
  if (g.mode === 'paused') {
    g.mode = 'run'
    return g
  }
  if (g.mode === 'run') return g
  const fresh = newGame(g.hi)
  fresh.mode = 'run'
  return fresh
}

export function pause(g) {
  if (g.mode === 'run') g.mode = 'paused'
  else if (g.mode === 'paused') g.mode = 'run'
  return g
}

// One frame on. Returns what happened that a drawing might show at once, or null:
// { land, spawn, crash, level, hi }.
export function step(g, width) {
  const ms = frameMs(g)
  g.time += ms
  if (g.mode !== 'run') return null
  const news = {}
  const dx = stride(g)
  g.dist += dx
  // The jump, in real time
  if (!onGround(g)) {
    const dt = ms / 1000
    g.vy += GRAVITY * dt
    g.top += g.vy * dt
    if (g.top >= CLAWD_TOP) {
      g.top = CLAWD_TOP
      g.vy = 0
      news.land = true
    }
  }
  // Faster every 100 points, up to the top speed, the score flashing to say so
  const level = Math.floor(score(g) / 100)
  if (level > g.level) {
    g.level = level
    const speed = Math.min(SPEED_MAX, SPEED_START + SPEED_UP * level)
    if (speed > g.speed) {
      g.speed = speed
      g.flashUntil = g.time + 1200
      news.level = true
    }
  }
  // The ground and what's on it slide left; a new obstacle once the last is far enough in
  for (const o of g.obstacles) o.x -= dx
  g.obstacles = g.obstacles.filter((o) => o.x + KINDS[o.kind].w > 0)
  for (const c of g.clouds) c.x -= dx * 0.3
  g.clouds = g.clouds.filter((c) => c.x + 6 > 0)
  // New obstacles are laid out ahead, past the right edge, each a gap after the last
  for (;;) {
    const last = g.obstacles[g.obstacles.length - 1]
    if (last && last.x >= width + AHEAD) break
    const kinds =
      g.level < 1 ? ['cactus', 'cactus', 'bug'] : g.level < 2 ? ['cactus', 'tall', 'bug'] : ['cactus', 'tall', 'pair', 'bug']
    g.obstacles.push({ x: last ? last.x + g.nextGap : width, kind: kinds[Math.floor(Math.random() * kinds.length)] })
    // Room enough to land and jump again, more the faster it goes
    g.nextGap = Math.round(g.speed * AIR_S + 20 + Math.random() * 60)
    news.spawn = true
  }
  if (g.clouds.length < 4 && Math.random() < 0.004 * dx) {
    g.clouds.push({ x: width + Math.random() * 120, y: 3 + Math.floor(Math.random() * 3) })
  }
  // A hit: the body's box against each obstacle's, a pixel forgiven on each side
  const feet = Math.round(g.top) + 4
  for (const o of g.obstacles) {
    const { w, h } = KINDS[o.kind]
    if (o.x + w - 2 >= CLAWD_X + 1 && o.x + 1 <= CLAWD_X + 10 && feet >= FEET - h + 2) {
      g.mode = 'over'
      g.overAt = g.time
      news.crash = true
      if (score(g) > g.hi) {
        g.hi = score(g)
        news.hi = g.hi
      }
      break
    }
  }
  return news.land || news.spawn || news.crash || news.level ? news : null
}

// Whether a character takes two cells (CJK and the like), and how many cells a text takes
function isWide(ch) {
  return /[ᄀ-￿]/.test(ch) && !/[─-▟]/.test(ch)
}

function cellsOf(text) {
  return [...text].reduce((n, ch) => n + (isWide(ch) ? 2 : 1), 0)
}

function pad(n) {
  return String(n).padStart(5, '0')
}

// The texts over the track, as { col, row, text, color, anchor, flash }: the score at the top
// right, flashing as the run speeds up; a message in the middle
function texts(g, columns, words) {
  const out = []
  const scoreText = (g.hi > 0 ? (words.hi || 'HI') + ' ' + pad(g.hi) + '  ' : '') + pad(score(g))
  const flash = g.time < g.flashUntil
  out.push({ col: columns - cellsOf(scoreText) - 1, row: 0, text: scoreText, color: SCORE, anchor: 'end', flash })
  const reminding = g.time < g.escUntil
  let message = ''
  let color = MESSAGE
  if (reminding) message = words.esc
  else if (g.mode === 'ready') message = words.start
  else if (g.mode === 'paused') message = words.paused
  else if (g.mode === 'over') message = words.over
  else if (flash) {
    message = words.faster
    color = FASTER
  }
  if (message) out.push({ col: Math.max(0, Math.floor((columns - cellsOf(message)) / 2)), row: 1, text: message, color, anchor: 'middle' })
  return out
}

// The frame for the terminal: the pixels, columns cells wide (2 pixels each) and H tall, and
// the texts written over whole cells
export function paint(g, columns, words) {
  const grid = blankGrid(columns * 2)
  for (const c of g.clouds) drawCloud(grid, c.x, c.y)
  // The ground, one unbroken line, flecked darker here and there so it shows the run. A fleck
  // fills a whole cell and moves a cell at a time: one half in a cell and half in the next
  // would leave a gap in the line each side, a gap that comes and goes as it moves.
  const off = g.dist - (g.dist % 2)
  for (let x = 0; x < columns * 2; x++) px(grid, x, GROUND_Y, (x + off) % FLECK_EVERY < 2 ? FLECK : GROUND)
  // The obstacles go over the mascot, so the one it ran into shows
  drawRunner(grid, g.top, Math.floor(g.dist / 3) % 2 === 0, !onGround(g), g.mode === 'over')
  for (const o of g.obstacles) drawObstacle(grid, o.kind, o.x)
  // Before the start the message blinks; a flashing score blinks too
  const shown = texts(g, columns, words).filter((t) => {
    if (t.flash) return Math.floor(g.time / 150) % 2 === 0
    if (t.anchor === 'middle' && g.mode === 'ready') return Math.floor(g.time / 500) % 2 === 0
    return true
  })
  return { grid, texts: shown }
}

