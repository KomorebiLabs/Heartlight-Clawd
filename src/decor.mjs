import { art } from './room.mjs'
window.desk.onState((objects) => {
  document.querySelectorAll('img,div,span').forEach((o) => o.remove())
  for (const o of objects) {
    const el = document.createElement(o.kind === 'floor' ? 'div' : 'img')
    if (el.tagName === 'IMG')
      el.src = '../assets/room/' + (o.kind === 'swing' ? 'swing-frame' : art(o.item)) + '.svg'
    for (const [key, field] of Object.entries({ left: 'x', top: 'y', width: 'width', height: 'height' }))
      el.style[key] = o[field] + 'px'
    document.body.append(el)
    if (o.kind === 'swing') {
      const seat = document.createElement('span')
      seat.className = 'seat'
      seat.style.cssText = el.style.cssText
      document.body.append(seat)
      if (o.ride)
        seat.animate(
          [0, -20, 0, 20, 0].map((deg) => ({ transform: 'rotate(' + deg + 'deg)' })),
          { duration: 2100, iterations: Infinity, delay: o.ride - Date.now() },
        )
    }
  }
})
