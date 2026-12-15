import { poses } from './pose.mjs'
import { soundtrack, playCue } from './music.mjs'
import idle from './idle.mjs'
const $ = (id) => document.getElementById(id)
const main = document.querySelector('main')
$('still').innerHTML = idle
const eyes = $('eyes-js')
const actor = $('actor')
const stage = poses(actor, $('pose'), $('still'), $('hat'))
const body = $('body-js')
const fxLayer = $('fxLayer')
const CONFETTI_COLORS = ['#f0524f', '#f5c542', '#2fbf71', '#44d62c', '#79c0ff', '#c084fc', '#ff9d8f']
let press,
  art,
  lastFxSerial = 0,
  dragging = false

function burstConfetti() {
  if (!fxLayer) return
  for (let i = 0; i < 16; i++) {
    const p = document.createElement('span')
    p.className = 'fx-confetti'
    const angle = -Math.PI * (0.15 + Math.random() * 0.7)
    const dist = 34 + Math.random() * 44
    p.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length]
    p.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px')
    p.style.setProperty('--dy', Math.round(Math.sin(angle) * dist + 28) + 'px')
    p.style.setProperty('--rot', Math.round((Math.random() - 0.5) * 420) + 'deg')
    fxLayer.append(p)
    setTimeout(() => p.remove(), 1400)
  }
}

function burstLandingFx(kind) {
  if (!fxLayer) return
  actor.classList.remove('hero-land', 'splat-land')
  void actor.offsetWidth
  if (kind === 'hero') {
    actor.classList.add('hero-land')
    const ring = document.createElement('span')
    ring.className = 'fx-shock'
    fxLayer.append(ring)
    setTimeout(() => ring.remove(), 520)
    setTimeout(() => actor.classList.remove('hero-land'), 620)
  } else if (kind === 'splat') {
    actor.classList.add('splat-land')
    for (const [dx, dy] of [
      [-26, -24],
      [0, -32],
      [26, -22],
    ]) {
      const s = document.createElement('i')
      s.className = 'fx-star'
      s.textContent = '★'
      s.style.setProperty('--dx', dx + 'px')
      s.style.setProperty('--dy', dy + 'px')
      fxLayer.append(s)
      setTimeout(() => s.remove(), 1000)
    }
    setTimeout(() => actor.classList.remove('splat-land'), 800)
  }
}

window.desk.onState((state) => {
  const { view, prefs, layout } = state
  art = view.hitBox ?? view.art
  actor.style.width = layout.size + 'px'
  actor.style.top = layout.top + 'px'
  actor.style.clipPath = view.sidePeek
    ? view.sidePeek < 0
      ? 'inset(0 23% 0 0)'
      : 'inset(0 0 0 23%)'
    : view.conceal
      ? 'inset(0 0 34%)'
      : view.peek
        ? 'inset(0 0 29%)'
        : ''
  actor.style.translate = '0 ' + -(view.lift || 0) + 'px'
  soundtrack(view, prefs)
  playCue(state.cue, prefs)
  actor.classList.toggle('squint', !!view.squint)
  actor.classList.toggle('sneki', prefs.persona === 'sneki')
  actor.classList.toggle('cling-left', view.clingSide === 'left')
  actor.classList.toggle('cling-right', view.clingSide === 'right')
  actor.classList.toggle('cling-ceiling', view.clingSide === 'ceiling')
  actor.classList.toggle('input-ghost', !!state.ghost)
  const bloat = Math.max(0, Math.min(1, Number(state.bloat) || 0))
  actor.style.setProperty('--bloat-x', (1 + bloat * 0.24).toFixed(3))
  actor.style.setProperty('--bloat-y', (1 + bloat * 0.06).toFixed(3))
  actor.style.setProperty('--perch-scale', state.inputCompact ? '0.84' : '1')
  $('spark').classList.toggle('sneki', prefs.persona === 'sneki')
  $('hearts').hidden = !view.hearts
  $('thinkDots').hidden = !state.thinking
  if (!state.still && !prefs.eco && !prefs.quiet) {
    if (state.cue === 'done') burstConfetti()
    if (view.landingFx && view.serial && view.serial !== lastFxSerial) {
      lastFxSerial = view.serial
      burstLandingFx(view.landingFx)
    }
  }
  const aura = $('aura')
  aura.hidden = !state.signalTone
  aura.className = state.signalTone || ''
  const shadow = $('shadow')
  shadow.hidden = state.shadow === 'none'
  shadow.classList.toggle('air', state.shadow === 'air')
  shadow.classList.toggle('input', state.shadow === 'input')
  stage.show(state)
})
const talkEl = $('talk')
if (talkEl) {
  talkEl.onpointerdown = (e) => e.stopPropagation()
  talkEl.onclick = (e) => {
    e.stopPropagation()
    stage.dismissTalk?.()
  }
}
window.desk.onLook((x, y) => {
  eyes.style.transform = 'translate(' + x * 0.083 + 'px,' + y * 0.095 + 'px)'
  body.style.transform = 'translate(' + x * 0.042 + 'px,' + y * 0.028 + 'px)'
})
main.oncontextmenu = (e) => {
  e.preventDefault()
  window.desk.act('panel')
}
main.onpointerdown = (e) => {
  if (e.button !== 0) return
  main.setPointerCapture(e.pointerId)
  const box = $('actor').getBoundingClientRect()
  const hand =
    Math.abs(e.clientX - box.left - box.width / 2 - (art?.offset || 0)) > (art?.width ?? box.width) * 0.195
  const middle = art ? art.top + art.height * 0.6 : box.height * 0.705
  const zone = hand ? 'hand' : e.clientY < box.top + middle ? 'head' : 'belly'
  // Capture before the drag threshold or IPC delay can move the cursor.
  // A perched or resting pet may return to full size when picked up.
  const grip = { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height }
  press = { x: e.screenX, y: e.screenY, at: performance.now(), zone, invite: e.shiftKey, grip }
}
main.onpointermove = (e) => {
  if (!press) return
  if (!dragging && Math.hypot(press.x - e.screenX, press.y - e.screenY) > 4) {
    dragging = true
    window.desk.gesture('start', press.grip)
  } else if (dragging) window.desk.gesture('move')
}
function finish(e) {
  if (!press) return
  const tap = press
  press = null
  if (dragging) {
    dragging = false
    window.desk.gesture(e.type === 'pointerup' ? 'end' : 'cancel')
  } else if (e.type === 'pointerup') {
    $('spark').hidden = false
    $('spark')
      .getAnimations()
      .forEach((animation) => {
        animation.currentTime = 0
        animation.play()
      })
    window.desk.act(tap.invite ? 'invite' : 'tap', performance.now() - tap.at > 550 ? 'hold' : tap.zone)
  }
}
main.onpointerup = main.onpointercancel = main.onlostpointercapture = finish
document.addEventListener('visibilitychange', () => {
  stage.visibility()
  if (!document.hidden) return
  press = null
  dragging = false
  soundtrack({}, {})
})
window.desk.act('ready')
