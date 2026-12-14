const toy = document.querySelector('img')
let previous
window.desk.onState(({ kind, angle, flip }) => {
  if (previous !== kind) toy.src = '../assets/' + kind + '.svg'
  previous = kind
  toy.style.transform = 'scaleX(' + (flip ? -1 : 1) + ') rotate(' + angle + 'deg)'
})
toy.draggable = false
toy.style.cursor = 'grab'
let held = false
toy.onpointerdown = (e) => {
  if (e.button !== 0) return
  held = true
  toy.setPointerCapture(e.pointerId)
  window.desk.gesture('start')
}
toy.onpointermove = () => {
  if (held) window.desk.gesture('move')
}
toy.onpointerup =
  toy.onlostpointercapture =
  toy.onpointercancel =
    () => {
      if (held) window.desk.gesture('end')
      held = false
    }
