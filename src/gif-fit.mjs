// Sample a small copy once per asset. Keep a generous margin so moving limbs
// remain accessible; never move the grip as animation frames change.
export function inkBounds(pixels, n) {
  let left = n,
    right = -1,
    top = n,
    bottom = -1
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (pixels[(y * n + x) * 4 + 3] < 48) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  if (right < left) return [0, 0, 1, 1]
  const pad = Math.ceil(n * 0.08)
  return [
    Math.max(0, left - pad) / n,
    Math.max(0, top - pad) / n,
    Math.min(n, right + 1 + pad) / n,
    Math.min(n, bottom + 1 + pad) / n,
  ]
}
export function measureGif(img, key) {
  const measure = () => {
    if (!img.isConnected || !img.src.endsWith('/' + key + '.gif') || !img.naturalWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 32
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, 32, 32)
    const ink = inkBounds(ctx.getImageData(0, 0, 32, 32).data, 32)
    window.desk.act('gifInk', { key, ink })
  }
  if (img.complete) measure()
  else img.addEventListener('load', measure, { once: true })
}
export function fitInk(art, ink) {
  if (!ink) return art
  const [left, top, right, bottom] = ink
  return {
    width: art.width * (right - left),
    height: art.height * (bottom - top),
    top: art.top + top * art.height,
    offset: ((left + right - 1) * art.width) / 2,
  }
}
