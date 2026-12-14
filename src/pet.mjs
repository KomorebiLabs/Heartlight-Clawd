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
let press,
  art,
  dragging = false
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
  $('spark').classList.toggle('sneki', prefs.persona === 'sneki')
  $('hearts').hidden = !view.hearts
  const aura = $('aura')
  aura.hidden = !state.signalTone
  aura.className = state.signalTone || ''
  const shadow = $('shadow')
  shadow.hidden = state.shadow === 'none'
  shadow.classList.toggle('air', state.shadow === 'air')
  stage.show(state)
})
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
