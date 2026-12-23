// Renderer entry for the independent Bongo Clawd workstation window.
const stage = document.getElementById('bongo-stage')
const root = document.getElementById('clawd-desktop')
const sceneHost = root.querySelector('.scene')
const statusNode = root.querySelector('[data-status]')
const bubble = root.querySelector('[data-bubble]')
const bubbleText = root.querySelector('[data-bubble-text]')
const statsNode = root.querySelector('[data-statistics]')
const statsTotal = root.querySelector('[data-statistics-total]')
const statsRate = root.querySelector('[data-statistics-rate]')

const WIDTH = 352
const HEAD = { x: 4 + ((123 - 12) * 340) / 216, y: 26 + ((22 + 16) * 257) / 163 }
const SPEECH = new Set([
  '哇！',
  '谁、谁来了？',
  '我没睡！在敲呢！',
  '呼……继续工作',
  '睡着了',
  '呼……Zzz',
  '困困的……',
  '偷偷戴上',
  '全工位最酷的小蟹',
  '耍帅结束，继续工作',
  '嗯？没人吧……',
  '好安静啊',
  '……人呢？',
  'Ultra Clawding!!',
  '忙不过来了！',
  '呼……缓口气',
  '嘿嘿~',
  '跟着节奏敲~',
  '啵，长高一点点',
  '坐稳啦',
])

let controller = null
let runtime = {
  scale: 85,
  zoom: 0.85,
  accessory: 'headphones',
  eyewear: 'none',
  mirrored: false,
  stats: false,
  bubbleLines: true,
  sleepEnabled: true,
  clickFade: true,
  translucent: false,
  tuning: null,
  night: false,
  paused: false,
  supported: true,
}
let disposed = false
let held = new Set()
let pendingMouse = null
let mouseFrame = null
let bubbleTimer = null
let bubbleFade = null
let thoughtTimer = null
let lastSpoken = ''
let statsTimer = null
let statsGen = 0
let lastTuningKey = ''
let bodyHovered = false
let gesture = null
let dragging = false
let pressedFade = false
let clickFadeTimer = null
let accessoryInitialized = false
let eyewearInitialized = false
let handGuardTimer = null

function refreshTranslucent() {
  const active =
    runtime.translucent === true ||
    (runtime.clickFade !== false && (pressedFade || clickFadeTimer !== null))
  root.classList.toggle('is-translucent', active)
}

function pulseClickFade() {
  clearTimeout(clickFadeTimer)
  clickFadeTimer = null
  if (runtime.clickFade === false) {
    refreshTranslucent()
    return
  }
  clickFadeTimer = setTimeout(() => {
    clickFadeTimer = null
    refreshTranslucent()
  }, 1800)
  refreshTranslucent()
}

function compact(n) {
  if (!Number.isFinite(n) || n < 0) return '—'
  n = Math.floor(n)
  if (n < 10000) return String(n)
  const wan = Math.floor(n / 1000) / 10
  return (wan >= 1000 ? String(Math.floor(wan)) : wan.toFixed(1)) + '万'
}

function placeBubble(node) {
  if (!node || node.hidden) return
  const outer = root.getBoundingClientRect()
  const box = node.getBoundingClientRect()
  const ratio = outer.width ? WIDTH / outer.width : 1
  const w = box.width * ratio
  const h = box.height * ratio
  const limit = WIDTH - 6
  const tailGap = 32
  let left = HEAD.x - 56
  let top = HEAD.y - tailGap - h
  const over = left + w - limit
  if (over > 0) {
    left -= over
    top -= Math.min(over, 12)
  }
  if (left < 4) {
    top -= Math.min(4 - left, 12)
    left = 4
  }
  if (top < 4) {
    left = Math.min(HEAD.x + 8, limit - w)
    top = 4
  }
  node.style.left = Math.round(left) + 'px'
  node.style.top = Math.round(top) + 'px'
  node.style.setProperty('--tail', Math.round(Math.max(6, Math.min(w - 18, HEAD.x - left - 5))) + 'px')
}

function hideBubble() {
  clearTimeout(bubbleTimer)
  clearTimeout(bubbleFade)
  bubbleTimer = bubbleFade = null
  bubble.hidden = true
  bubble.classList.remove('is-fading')
}

function stopThoughtWatch() {
  clearTimeout(thoughtTimer)
  thoughtTimer = null
}

function speechBlocked() {
  return disposed || !controller || runtime.bubbleLines === false || document.hidden || runtime.paused
}

function speak(text) {
  if (speechBlocked() || !text) {
    hideBubble()
    return
  }
  clearTimeout(bubbleTimer)
  clearTimeout(bubbleFade)
  bubbleText.textContent = text
  bubble.classList.remove('is-fading')
  bubble.hidden = false
  placeBubble(bubble)
  bubbleTimer = setTimeout(() => {
    bubble.classList.add('is-fading')
    bubbleFade = setTimeout(hideBubble, 180)
  }, 2600)
}

function thoughtShowing() {
  const h = controller?.getState?.().happy
  return !!h && h !== 'none'
}

function watchThought() {
  if (thoughtTimer !== null || disposed) return
  thoughtTimer = setTimeout(function poll() {
    if (disposed) {
      thoughtTimer = null
      return
    }
    if (thoughtShowing()) {
      thoughtTimer = setTimeout(poll, 50)
      return
    }
    thoughtTimer = setTimeout(() => {
      thoughtTimer = null
      if (thoughtShowing()) {
        watchThought()
        return
      }
      const text = statusNode.textContent
      lastSpoken = text
      if (SPEECH.has(text)) speak(text)
    }, 200)
  }, 50)
}

function onStatusChanged() {
  const text = statusNode.textContent
  if (speechBlocked()) {
    hideBubble()
    stopThoughtWatch()
    lastSpoken = text
    return
  }
  if (thoughtShowing() || thoughtTimer !== null) {
    hideBubble()
    lastSpoken = text
    watchThought()
    return
  }
  if (text === lastSpoken) return
  lastSpoken = text
  if (SPEECH.has(text)) speak(text)
  else hideBubble()
}

function forgetInput() {
  held.clear()
  pendingMouse = null
  if (mouseFrame !== null) {
    cancelAnimationFrame(mouseFrame)
    mouseFrame = null
  }
}

function isBody(node) {
  return !!node?.closest?.('#body-motion,#left-hand,#right-hand')
}

function ownsPointer() {
  return bodyHovered || gesture !== null || dragging
}

function dropMouse() {
  pendingMouse = null
  if (mouseFrame !== null) {
    cancelAnimationFrame(mouseFrame)
    mouseFrame = null
  }
  if (controller?.getState?.().mouse) {
    controller.mouseButton(0, false)
    controller.mouseButton(2, false)
    controller.stopMouse()
  }
}

function moveLater(dx, dy) {
  pendingMouse = { dx, dy }
  if (mouseFrame !== null) return
  mouseFrame = requestAnimationFrame(() => {
    mouseFrame = null
    if (pendingMouse && controller) {
      controller.moveMouse(pendingMouse.dx, pendingMouse.dy)
      pendingMouse = null
    }
  })
}

function handleInput(ev) {
  if (disposed || !controller || !ev) return
  if (runtime.paused || document.hidden) return
  if (controller.getReaction?.()) {
    forgetInput()
    return
  }
  if (ev.type === 'key') {
    if (ev.code === 'Pause') {
      if (ev.down) controller.tap('Pause')
      return
    }
    if (ev.down) {
      if (controller.press(ev.code, { repeat: held.has(ev.code) })) held.add(ev.code)
    } else {
      held.delete(ev.code)
      controller.release(ev.code)
    }
  } else if (ownsPointer()) {
    return
  } else if (ev.type === 'move') {
    moveLater(ev.dx, ev.dy)
  } else if (ev.type === 'button') {
    if (ev.down) controller.moveMouse(0, 0)
    controller.mouseButton(ev.button, ev.down)
  }
}

function syncStats() {
  const visible = runtime.stats === true && !disposed && !document.hidden
  statsNode.hidden = !visible
  if (!visible) {
    clearTimeout(statsTimer)
    statsTimer = null
    statsGen += 1
    return
  }
  if (statsTimer !== null) return
  const gen = ++statsGen
  statsTimer = -1
  Promise.resolve(window.desk.act('bongoStats'))
    .then((value) => {
      if (disposed || gen !== statsGen || !value) return
      statsTotal.textContent = compact(value.total)
      statsRate.textContent = compact(value.perMinute)
    })
    .catch(() => {})
    .finally(() => {
      if (disposed || gen !== statsGen) return
      statsTimer = setTimeout(() => {
        statsTimer = null
        syncStats()
      }, 1000)
    })
}

function applyState(next) {
  if (disposed || !next) return
  runtime = { ...runtime, ...next }
  stage.style.setProperty('--zoom', String(runtime.zoom || 0.85))
  root.classList.toggle('is-mirrored', runtime.mirrored === true)
  document.body.classList.toggle('night', runtime.night === true)
  if (runtime.clickFade === false) {
    clearTimeout(clickFadeTimer)
    clickFadeTimer = null
    pressedFade = false
  }
  refreshTranslucent()
  placeBubble(bubble)
  syncStats()
  if (!controller) return

  const paused = !!runtime.paused || document.hidden
  if (paused) forgetInput()
  controller.setPaused(paused)
  if (paused || runtime.bubbleLines === false) {
    hideBubble()
    stopThoughtWatch()
  }

  const tuning = runtime.tuning || {
    freq: 'gentle',
    mood: 'auto',
    busyFx: true,
    idleEvents: true,
    sleepEnabled: runtime.sleepEnabled !== false,
    sleepSeconds: 180,
  }
  const tuningKey = JSON.stringify(tuning)
  if (tuningKey !== lastTuningKey) {
    if (typeof controller.setTuning === 'function') {
      controller.setTuning(tuning)
    } else {
      controller.configure({
        sleepEnabled: tuning.sleepEnabled !== false,
        sleepSeconds: tuning.sleepSeconds || 180,
        breathingEnabled: true,
      })
    }
    lastTuningKey = tuningKey
  }

  const wantAcc = runtime.accessory || 'none'
  if (controller.getState().accessory.selected !== wantAcc || !accessoryInitialized) {
    const changedByUser = accessoryInitialized && controller.getState().accessory.selected !== wantAcc
    if (typeof controller.setAccessory === 'function') controller.setAccessory(wantAcc)
    else controller.restoreAccessory(wantAcc)
    accessoryInitialized = true
    if (changedByUser) {
      const line = window.ClawdExtraAccessories?.lineFor?.(wantAcc)
      if (line) speak(line)
    }
  }
  const wantEye = runtime.eyewear || 'none'
  if (controller.getState().eyewear !== wantEye || !eyewearInitialized) {
    const changedByUser = eyewearInitialized && controller.getState().eyewear !== wantEye
    controller.setEyewear?.(wantEye)
    eyewearInitialized = true
    if (changedByUser) {
      const line = window.ClawdExtraAccessories?.lineFor?.(wantEye)
      if (line) speak(line)
    }
  }
  if (typeof controller.setReachEnabled === 'function' && !controller.getReachEnabled?.()) {
    controller.setReachEnabled(true)
  }
  controller.repairHands?.()
}

// Pointer gestures: drag anywhere on the scene/stats bar, or short-tap body to poke Clawd.
root.addEventListener('pointerover', (e) => {
  bodyHovered = isBody(e.target)
  if (bodyHovered) dropMouse()
})
root.addEventListener('pointerleave', () => {
  bodyHovered = false
})
root.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.target.closest('.scene,.statistics')) return
  gesture = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    at: performance.now(),
    body: isBody(e.target),
  }
  bodyHovered = gesture.body
  pressedFade = true
  refreshTranslucent()
  dropMouse()
  root.setPointerCapture?.(e.pointerId)
  e.preventDefault()
})
root.addEventListener('pointermove', (e) => {
  if (dragging) {
    window.desk.gesture('move')
    return
  }
  if (!gesture) {
    bodyHovered = isBody(e.target)
    if (bodyHovered) dropMouse()
    return
  }
  if (e.pointerId !== gesture.id) return
  if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) <= 5) return
  gesture = null
  dragging = true
  dropMouse()
  window.desk.gesture('start')
})

function finishPointer(e, cancelled = false) {
  if (dragging) {
    dragging = false
    pressedFade = false
    clearTimeout(clickFadeTimer)
    clickFadeTimer = null
    refreshTranslucent()
    window.desk.gesture(cancelled ? 'cancel' : 'end')
    if (root.hasPointerCapture?.(e.pointerId)) root.releasePointerCapture(e.pointerId)
    return
  }
  if (!gesture || e.pointerId !== gesture.id) return
  const g = gesture
  gesture = null
  pressedFade = false
  if (root.hasPointerCapture?.(e.pointerId)) root.releasePointerCapture(e.pointerId)
  if (!cancelled && Math.hypot(e.clientX - g.x, e.clientY - g.y) <= 6) {
    pulseClickFade()
  } else {
    refreshTranslucent()
  }
  if (
    !cancelled &&
    g.body &&
    Math.hypot(e.clientX - g.x, e.clientY - g.y) <= 6 &&
    performance.now() - g.at <= 320 &&
    !runtime.paused &&
    controller?.react
  ) {
    forgetInput()
    hideBubble()
    stopThoughtWatch()
    controller.react('random')
  }
}
window.addEventListener('pointerup', (e) => finishPointer(e, false))
root.addEventListener('pointercancel', (e) => finishPointer(e, true))
root.addEventListener('lostpointercapture', () => {
  if (dragging) {
    dragging = false
    window.desk.gesture('end')
  }
  pressedFade = false
  refreshTranslucent()
  gesture = null
})
root.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  gesture = null
  controller?.cancelReaction?.()
  dropMouse()
  window.desk.act('bongoMenu')
})
// Ctrl + wheel adjusts size smoothly in 5% steps.
root.addEventListener(
  'wheel',
  (e) => {
    if (!e.ctrlKey) return
    e.preventDefault()
    const step = e.deltaY < 0 ? 5 : -5
    const next = Math.max(55, Math.min(140, (runtime.scale || 85) + step))
    if (next !== runtime.scale) window.desk.act('setting', ['bongoScale', next])
  },
  { passive: false },
)

const statusObserver = new MutationObserver(onStatusChanged)
statusObserver.observe(statusNode, { childList: true, characterData: true, subtree: true })

window.desk.onState(applyState)
window.desk.onBongoInput(handleInput)

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    forgetInput()
    controller?.setPaused(true)
    hideBubble()
    stopThoughtWatch()
  } else {
    applyState(runtime)
  }
  syncStats()
})

window.addEventListener('beforeunload', () => {
  disposed = true
  statusObserver.disconnect()
  stopThoughtWatch()
  hideBubble()
  clearTimeout(clickFadeTimer)
  clearTimeout(statsTimer)
  clearInterval(handGuardTimer)
  statsGen += 1
  forgetInput()
  controller?.destroy()
})

async function boot() {
  const [svgRes, rigRes] = await Promise.all([
    fetch('../assets/bongo/clawd-scene.svg'),
    fetch('../assets/bongo/rig-data.json'),
  ])
  const svgText = await svgRes.text()
  const rig = await rigRes.json()
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml')
  const svg = doc.documentElement
  sceneHost.replaceChildren(document.importNode(svg, true))
  controller = window.createClawdController(root, rig, {
    bindInput: false,
    bindDemo: false,
    sunglassesEnabled: true,
    happyEnabled: true,
    accessoryStorage: false,
    breathingEnabled: true,
    reachEnabled: true,
    onAccessoryConfirmed: (line) => speak(line),
  })
  window.bongoController = controller
  handGuardTimer = setInterval(() => {
    if (!disposed && !document.hidden) controller?.repairHands?.()
  }, 2500)
  applyState(runtime)
  window.desk.act('bongoReady')
}

boot().catch((err) => {
  console.error('Bongo workstation boot failed:', err)
})
