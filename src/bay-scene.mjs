import { ACTIVITIES, periodAt, pickActivity, sceneSvg, spotOf } from '../vendor/scene.mjs'

const U = 2.5
const G = 25

const n = (v) => Number(v.toFixed(2))
const R = (x, y, w, h, fill, extra = '') =>
  `<rect x="${n(x * U)}" y="${n(y * U)}" width="${n(w * U)}" height="${n(h * U)}" fill="${fill}"${extra}/>`

const loop = (t, dur, phase = 0) => {
  const begin = -((((t || 0) + phase) % dur + dur) % dur)
  return ` dur="${dur}s" begin="${n(begin)}s" repeatCount="indefinite"`
}

const S = {
  o: '#16181a', // crisp charcoal outline
  b: '#323538', // matte charcoal body (authentic Sneki Snek!)
  h: '#464a4f', // subtle top-head highlight
  d: '#232528', // belly shadow
  g: '#32d923', // Razer green iris, belly stripes & tongue
  l: '#6bf25a', // bright leaf / eye highlight tint
  k: '#0d0f10', // pupil
  w: '#ffffff', // big cute eye shine
}

function groundShadow(x, w) {
  return `<ellipse cx="${n((x + w / 2) * U)}" cy="${n((G + 0.8) * U)}" rx="${n((w / 2 + 0.4) * U)}" ry="${n(1.05 * U)}" fill="#000000" opacity="0.22"/>`
}

// Render an ASCII pixel matrix with crisp half-step pixel precision (cell = 0.72 * U)
// so round silhouettes, big shiny green eyes and belly stripes read unmistakably cute.
function drawMatrix(grid, x, bottomY, cell = 0.72, flip = false) {
  const rows = grid.length
  const cols = grid[0].length
  const topY = bottomY - rows * cell
  const out = []
  for (let r = 0; r < rows; r++) {
    const line = grid[r]
    let c = 0
    while (c < cols) {
      const ch = line[c]
      let end = c + 1
      while (end < cols && line[end] === ch) end++
      const fill = S[ch]
      if (fill) {
        const px = flip ? x + (cols - end) * cell : x + c * cell
        out.push(R(px, topY + r * cell, (end - c) * cell + 0.04, cell + 0.04, fill))
      }
      c = end
    }
  }
  return out.join('')
}

// Authentic Razer Sneki Snek (facing right toward Clawd):
// matte charcoal round head & coiled tail, big shiny Razer-green eyes, striped green belly.
const SNEKI_BASE = [
  '.....oooooo.....',
  '...oohhhhhhoo...',
  '..ohbbbbbbbbho..',
  '.obbbbbbboobbo..',
  '.obboobbowkkbo..',
  '.obowkbowkkgbo..',
  '.oboggboggkkbo..',
  '..obbggbbggbo...',
  '...oobbbbbboo...',
  '.oo..obgggo.....',
  'obo.oobbbbo.....',
  '.obobbbgggo.....',
  '..obbbbbbbbo....',
  '..obbbbgggo.....',
  '...obbbbbbo.....',
  '....oooooo......',
]

// Playful green forked tongue flicking out from the mouth corner
const SNEKI_TONGUE = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '.............gg.',
  '..............g.',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
]

// Curled up sleeping spiral (matte charcoal + cozy green belly peek + closed eyes)
const SNEKI_SLEEP = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '......ooooo.....',
  '....oohhhhhoo...',
  '..oobbbbbbbbbo..',
  '.obbbobobbbobbo.',
  '.obbbbggbbbbbbbo',
  'obbbbbbbbbbggbbo',
  'obbbggbbbbbbbbbo',
  '.obbbbbbbbbbbbo.',
  '..oooooooooooo..',
]

// Crisp authentic pixel-art Sneki Snek matching Clawd's scale and outline aesthetic.
function snekiSprite(x, mode, t) {
  const bottom = G + 0.9
  const out = [groundShadow(x + 0.4, 10.6)]

  if (mode === 'sleep') {
    const body = drawMatrix(SNEKI_SLEEP, x, bottom, 0.72)
    out.push(
      `<g data-bay-sneki="sleep"><g>${body}<animateTransform attributeName="transform" type="translate" values="0 0;0 ${n(-0.32 * U)};0 0"${loop(t, 3.4)}/></g>`,
    )
    ;[0, 1.7].forEach((ph, i) => {
      out.push(
        `<text x="${n((x + 9.8) * U)}" y="${n((G - 6.2) * U)}" font-family="ui-monospace, Menlo, monospace" font-weight="bold" font-size="${5.5 + i}" fill="#6bf25a">z<animateTransform attributeName="transform" type="translate" values="0 0;${n(3 * U)} ${n(-5.5 * U)}"${loop(t, 3.4, ph)}/><animate attributeName="opacity" values="0;0.95;0"${loop(t, 3.4, ph)}/></text>`,
      )
    })
    out.push('</g>')
    return out.join('')
  }

  const body = [drawMatrix(SNEKI_BASE, x, bottom, 0.72)]
  // Cute occasional green forked-tongue flick
  body.push(
    `<g opacity="0">${drawMatrix(SNEKI_TONGUE, x, bottom, 0.72)}<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;0.74;0.78;0.88;0.92;1"${loop(t, 4.4)}/></g>`,
  )

  if (mode === 'garden') {
    // Go Green sprouting double leaf right on top of the round charcoal head
    const lx = x + 5.3
    const ly = bottom - 16 * 0.72
    body.push(
      `<g>${R(lx, ly - 1.4, 0.6, 1.6, '#238a1b')}${R(lx - 1.3, ly - 2.1, 1.4, 0.9, '#32d923')}${R(lx + 0.5, ly - 2, 1.4, 0.9, '#6bf25a')}<animateTransform attributeName="transform" type="translate" values="0 0;${n(0.28 * U)} 0;0 0;${n(-0.28 * U)} 0;0 0"${loop(t, 2.8)}/></g>`,
    )
  }

  if (mode === 'coding') {
    // Sleek matte-black Razer laptop with subtle green code lines beside Sneki
    const lx = x + 10.6
    body.push(
      R(lx, G - 1.5, 4.2, 0.8, '#23262a'),
      R(lx + 0.7, G - 5.1, 3.5, 3.6, '#17191c'),
      R(lx + 1.1, G - 4.6, 2.6, 2.6, '#0d1912'),
      R(lx + 1.4, G - 4.1, 1.8, 0.4, '#32d923'),
      R(lx + 1.4, G - 3.3, 1.3, 0.4, '#6bf25a'),
      R(lx + 1.4, G - 2.5, 2, 0.4, '#32d923'),
      `<polygon points="${n((lx + 0.7) * U)},${n((G - 4.7) * U)} ${n((lx + 0.7) * U)},${n((G - 1.8) * U)} ${n((x + 8.6) * U)},${n((G - 1.2) * U)} ${n((x + 8.6) * U)},${n((G - 7) * U)}" fill="#32d923" opacity="0.16"><animate attributeName="opacity" values="0.18;0.08;0.18"${loop(t, 2.1)}/></polygon>`,
    )
  }

  out.push(
    `<g data-bay-sneki="${mode}">${body.join('')}<animateTransform attributeName="transform" type="translate" values="0 0;0 ${n(-0.28 * U)};0 0"${loop(t, 2.6)}/></g>`,
  )
  return out.join('')
}

// Weekend striped seaside camping tent on the left promenade
function weekendTent(x, nightGlow, t) {
  const out = []
  const y = G - 9
  out.push(groundShadow(x, 16))
  // Tent triangular pixel silhouette (warm coral & cream stripes)
  for (let row = 0; row < 9; row++) {
    const half = Math.round(((row + 1) / 9) * 8)
    const left = x + 8 - half
    const w = half * 2
    const color = row % 2 === 0 ? '#df7455' : '#f7ead6'
    out.push(R(left, y + row, w, 1, color))
  }
  // Open doorway (warm amber glow inside at night/dusk)
  const doorFill = nightGlow ? '#ffcf70' : '#4a3832'
  out.push(
    R(x + 6.5, G - 5, 3, 5, doorFill),
    R(x + 7.2, G - 6, 1.6, 1, doorFill),
    // Little top pennant flag waving gently
    R(x + 7.7, y - 2.5, 0.6, 2.5, '#6d584b'),
    `<g>${R(x + 8.3, y - 2.5, 2.6, 1.1, '#44d62c')}<animateTransform attributeName="transform" type="translate" values="0 0;${n(0.35 * U)} 0;0 0"${loop(t, 2.2)}/></g>`,
  )
  if (nightGlow) {
    out.push(
      `<ellipse cx="${n((x + 8) * U)}" cy="${n((G + 0.5) * U)}" rx="${n(5.5 * U)}" ry="${n(1.8 * U)}" fill="#ffbe55" opacity="0.22"><animate attributeName="opacity" values="0.24;0.14;0.24"${loop(t, 2.8)}/></ellipse>`,
    )
  }
  return `<g data-bay-prop="weekend-tent">${out.join('')}</g>`
}

// Cozy warm-night campfire + waterfront lantern
function nightWarmth(x, width, t) {
  const out = []
  // Campfire logs & stones
  out.push(
    R(x + 1, G - 1, 5, 1.2, '#694734'),
    R(x, G - 0.3, 1.2, 1, '#7a7570'),
    R(x + 5.8, G - 0.3, 1.2, 1, '#7a7570'),
    // Warm flickering ground halo
    `<ellipse cx="${n((x + 3.5) * U)}" cy="${n((G + 0.2) * U)}" rx="${n(7 * U)}" ry="${n(2.3 * U)}" fill="#ff9e42" opacity="0.2"><animate attributeName="opacity" values="0.24;0.13;0.24"${loop(t, 1.6)}/></ellipse>`,
    // Flickering pixel flames
    `<g>${R(x + 1.8, G - 3.6, 3.4, 2.6, '#ff6b35')}${R(x + 2.4, G - 4.8, 2.2, 1.5, '#ffae42')}${R(x + 2.9, G - 2.8, 1.2, 1.6, '#fff0a6')}<animateTransform attributeName="transform" type="translate" values="0 0;0 ${n(-0.4 * U)};0 0"${loop(t, 0.7)}/></g>`,
    // Rising ember spark
    `<g>${R(x + 3.2, G - 5.2, 0.7, 0.7, '#ffe082')}<animateTransform attributeName="transform" type="translate" values="0 0;${n(0.9 * U)} ${n(-4.5 * U)}"${loop(t, 1.9)}/><animate attributeName="opacity" values="0.9;0"${loop(t, 1.9)}/></g>`,
  )
  // Warm amber lantern hanging out on the waterfront rail with water reflection
  const lx = width - 15
  out.push(
    R(lx, G - 6.5, 0.6, 2.8, '#4a3d38'),
    R(lx - 0.9, G - 5.4, 2.4, 2.2, '#ffd275'),
    R(lx - 0.9, G - 5.8, 2.4, 0.6, '#4a3d38'),
    `<circle cx="${n((lx + 0.3) * U)}" cy="${n((G - 4.3) * U)}" r="${n(3.6 * U)}" fill="#ffbe55" opacity="0.18"><animate attributeName="opacity" values="0.22;0.12;0.22"${loop(t, 2.6)}/></circle>`,
    `<ellipse cx="${n((lx + 0.3) * U)}" cy="${n((G + 3.2) * U)}" rx="${n(2.8 * U)}" ry="${n(0.9 * U)}" fill="#ffd275" opacity="0.28"><animate attributeName="opacity" values="0.34;0.16;0.34"${loop(t, 2.4)}/></ellipse>`,
  )
  return `<g data-bay-prop="night-warmth">${out.join('')}</g>`
}

function codingStatusBadge(width, t) {
  const bx = width - 25.5
  const by = 2
  return (
    `<g data-bay-prop="coding-badge" shape-rendering="auto">` +
    `<rect x="${n(bx * U)}" y="${n(by * U)}" width="${n(23.5 * U)}" height="${n(5.4 * U)}" rx="5.5" fill="rgba(18,24,20,0.74)" stroke="#44d62c88" stroke-width="0.85"/>` +
    `<circle cx="${n((bx + 2.8) * U)}" cy="${n((by + 2.7) * U)}" r="${n(1 * U)}" fill="#44d62c"><animate attributeName="opacity" values="1;0.35;1"${loop(t, 1.4)}/></circle>` +
    `<text x="${n((bx + 5.3) * U)}" y="${n((by + 3.8) * U)}" font-family="ui-monospace, Menlo, monospace" font-weight="bold" font-size="7.2" fill="#d9f9d3">VIBE LIVE</text>` +
    `</g>`
  )
}

export function pickBayActivity({ period, seed, hour, coding = false, manualActivity = null }) {
  if (manualActivity && ACTIVITIES.includes(manualActivity)) return manualActivity
  if (coding) return 'laptop'
  return pickActivity(period, seed, hour)
}

export function renderBayScene({
  width = 132,
  period,
  activity,
  t = 0,
  seed = 7,
  hasSneki = false,
  coding = false,
  nightGlow = false,
  weekend = false,
}) {
  const p = period || periodAt(new Date().getHours(), new Date().getMinutes())
  const act = activity || 'fishing'
  const base = sceneSvg({ width, period: p, activity: act, t, seed })
  const overlays = []

  if (weekend) overlays.push(weekendTent(9, nightGlow || p === 'night' || p === 'dusk', t))
  if (nightGlow || p === 'night') overlays.push(nightWarmth(40, width, t))

  if (hasSneki) {
    const spot = spotOf(width)
    const snekiPos = {
      fishing: { x: spot - 21, mode: 'shades' },
      laptop: { x: spot - 28, mode: 'coding' },
      garden: { x: spot - 30, mode: 'garden' },
      sleep: { x: spot - 20, mode: 'sleep' },
    }[act] || { x: spot - 21, mode: 'shades' }
    overlays.push(snekiSprite(snekiPos.x, snekiPos.mode, t))
  }

  if (coding) overlays.push(codingStatusBadge(width, t))

  if (!overlays.length) return base
  return base.replace('</g></svg>', overlays.join('') + '</g></svg>')
}

export { ACTIVITIES, periodAt }
