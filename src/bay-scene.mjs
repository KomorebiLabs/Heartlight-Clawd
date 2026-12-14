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
  outline: '#162417',
  body: '#44d62c',
  hi: '#7df564',
  shade: '#268c1a',
  belly: '#b8f48c',
  eye: '#101412',
  white: '#ffffff',
  tongue: '#ff5d78',
  glass: '#181c22',
}

function groundShadow(x, w) {
  return `<ellipse cx="${n((x + w / 2) * U)}" cy="${n((G + 0.8) * U)}" rx="${n((w / 2 + 0.6) * U)}" ry="${n(1.1 * U)}" fill="#000000" opacity="0.2"/>`
}

// Crisp pixel-art Sneki Snek laid out on the exact same U = 2.5 unit grid as Clawd.
function snekiSprite(x, mode, t) {
  const y = G - 9
  const out = [groundShadow(x, 11)]
  const body = []

  if (mode === 'sleep') {
    // Curled-up green spiral napping beside the bench
    body.push(
      R(x + 1, y + 6, 9, 3, S.outline),
      R(x + 2, y + 5, 7, 1, S.outline),
      R(x + 1.5, y + 6.4, 8, 2.2, S.body),
      R(x + 3, y + 5.6, 5, 0.9, S.hi),
      R(x + 2, y + 7.7, 7, 0.9, S.shade),
      // Tucked head with crisp dark outline
      R(x + 5.5, y + 3.6, 5, 3.6, S.outline),
      R(x + 6, y + 4.1, 4, 2.6, S.body),
      R(x + 6.5, y + 4.1, 3, 0.7, S.hi),
      // Closed sleepy eyes
      R(x + 6.8, y + 5.4, 1.2, 0.5, S.eye),
      R(x + 8.5, y + 5.4, 1.1, 0.5, S.eye),
      // Curled tail tip
      R(x + 0.4, y + 7, 1.2, 1.2, S.shade),
    )
    out.push(
      `<g data-bay-sneki="sleep"><g>${body.join('')}<animateTransform attributeName="transform" type="translate" values="0 0;0 ${n(-0.35 * U)};0 0"${loop(t, 3.4)}/></g>`,
    )
    ;[0, 1.7].forEach((ph, i) => {
      out.push(
        `<text x="${n((x + 10) * U)}" y="${n((y + 3) * U)}" font-family="ui-monospace, Menlo, monospace" font-weight="bold" font-size="${5.5 + i}" fill="#7df564">z<animateTransform attributeName="transform" type="translate" values="0 0;${n(3 * U)} ${n(-6 * U)}"${loop(t, 3.4, ph)}/><animate attributeName="opacity" values="0;0.95;0"${loop(t, 3.4, ph)}/></text>`,
      )
    })
    out.push('</g>')
    return out.join('')
  }

  // Coiled lower body + raised expressive head
  body.push(
    // Tail curl
    R(x, y + 7, 2, 1.5, S.shade),
    R(x + 1, y + 6, 9, 3, S.outline),
    R(x + 1.5, y + 6.4, 8, 2.2, S.body),
    R(x + 2, y + 7.7, 7, 0.9, S.shade),
    R(x + 3, y + 6.8, 4.5, 0.9, S.belly),
    // Upright neck
    R(x + 5, y + 3.5, 4, 3.2, S.outline),
    R(x + 5.5, y + 3.8, 3, 2.8, S.body),
    R(x + 6.3, y + 4.4, 1.4, 2, S.belly),
    // Round head
    R(x + 4, y + 0.5, 6.5, 4, S.outline),
    R(x + 4.5, y + 1, 5.5, 3, S.body),
    R(x + 5, y + 1, 4.5, 0.9, S.hi),
  )

  if (mode === 'shades') {
    // Cool pixel sunglasses with white gleam + occasional tongue flick
    body.push(
      R(x + 4.5, y + 1.9, 6, 1.3, S.glass),
      R(x + 5.2, y + 2.1, 1.2, 0.5, S.white),
      R(x + 8.1, y + 2.1, 1.2, 0.5, S.white),
      `<g opacity="0">${R(x + 10.2, y + 3.1, 1.3, 0.5, S.tongue)}${R(x + 11.4, y + 2.8, 0.6, 0.4, S.tongue)}${R(x + 11.4, y + 3.4, 0.6, 0.4, S.tongue)}<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;0.74;0.78;0.88;0.92;1"${loop(t, 4.5)}/></g>`,
    )
  } else {
    // Bright adorable eyes
    body.push(
      R(x + 5.7, y + 2.1, 1.1, 1.1, S.eye),
      R(x + 8.3, y + 2.1, 1.1, 1.1, S.eye),
      R(x + 5.9, y + 2.1, 0.4, 0.4, S.white),
      R(x + 8.5, y + 2.1, 0.4, 0.4, S.white),
    )
  }

  if (mode === 'garden') {
    // Go Green sprouting leaf on top of Sneki's head
    body.push(
      `<g>${R(x + 7, y - 1.2, 0.6, 1.8, '#2d9c2a')}${R(x + 5.6, y - 2, 1.5, 1, '#5de043')}${R(x + 7.5, y - 1.8, 1.5, 1, '#7df564')}<animateTransform attributeName="transform" type="translate" values="0 0;${n(0.3 * U)} 0;0 0;${n(-0.3 * U)} 0;0 0"${loop(t, 2.8)}/></g>`,
    )
  }

  if (mode === 'coding') {
    // Mini Razer-green laptop facing Sneki
    const lx = x + 10.5
    body.push(
      R(lx, G - 1.6, 4.2, 0.8, '#24292e'),
      R(lx + 0.6, G - 5.2, 3.6, 3.6, '#1c2228'),
      R(lx + 1.1, G - 4.7, 2.6, 2.6, '#0d1912'),
      R(lx + 1.4, G - 4.2, 1.8, 0.4, '#44d62c'),
      R(lx + 1.4, G - 3.4, 1.3, 0.4, '#7df564'),
      R(lx + 1.4, G - 2.6, 2, 0.4, '#44d62c'),
      `<polygon points="${n((lx + 0.6) * U)},${n((G - 4.8) * U)} ${n((lx + 0.6) * U)},${n((G - 1.8) * U)} ${n((x + 8.5) * U)},${n((G - 1) * U)} ${n((x + 8.5) * U)},${n((G - 6.5) * U)}" fill="#44d62c" opacity="0.16"><animate attributeName="opacity" values="0.18;0.08;0.18"${loop(t, 2.1)}/></polygon>`,
    )
  }

  out.push(
    `<g data-bay-sneki="${mode}">${body.join('')}<animateTransform attributeName="transform" type="translate" values="0 0;0 ${n(-0.3 * U)};0 0"${loop(t, 2.6)}/></g>`,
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
