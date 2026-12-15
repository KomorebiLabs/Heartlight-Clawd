import { measureGif } from './gif-fit.mjs'
// Keep the previous frame on screen until the next story image is ready.
// One pending load at most. A new gesture replaces it synchronously.
export function poses(actor, pose, idle, hat) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let image = pose.querySelector('#art')
  let shown, pending, motion, lastSerial, lastFacing, current, blend, dismissedTalkKey
  function clearBlend() {
    if (!blend) return
    blend.enter.cancel()
    blend.exit.cancel()
    blend.old.remove()
    blend.old.removeAttribute('src')
    blend = null
  }
  function cancel() {
    clearBlend()
    motion?.cancel()
    motion = null
    pending?.image?.removeAttribute('src')
    pending = null
    actor.classList.remove('jump')
  }
  function animate(frames, duration) {
    motion = pose.animate(frames, { duration, easing: 'ease-out', fill: 'forwards' })
    return motion.finished
  }
  const dip = { transform: 'scale(1.025,.945)' }
  const settle = { transform: 'scale(1.01,.975)' }
  const breath = { transform: 'scale(1.004,.99)' }
  const upright = { transform: 'none' }
  function overlap(old, duration) {
    // Reuse the outgoing element for just the handoff. No cloned GIF or
    // duplicate #art, and no background decoder once the fade has finished.
    old.id = 'outgoing'
    pose.append(old)
    const enter = image.animate({ opacity: [0.25, 1] }, { duration, easing: 'ease-out' })
    const exit = old.animate({ opacity: [1, 0] }, { duration, easing: 'ease-in', fill: 'both' })
    blend = { old, enter, exit }
    exit.onfinish = () => {
      if (blend?.exit === exit) clearBlend()
    }
  }
  function commit(next, fade) {
    const { view, prefs, facing, layout } = current
    const isIdle = !view.custom && view.id === 'idle'
    if (next) {
      const old = image
      old.replaceWith(next)
      next.id = 'art'
      image = next
      if (fade && !old.hidden) overlap(old, fade)
      else old.removeAttribute('src')
    } else if (isIdle) image.removeAttribute('src')
    else if (shown?.asset !== view.asset) image.src = view.custom ? view.asset : '../' + view.asset
    shown = view
    pose.style.transformOrigin = view.rollAngle
      ? '50% 58%'
      : view.grip
        ? view.grip.x * 100 + '% ' + view.grip.y * 100 + '%'
        : ''
    pose.style.transition = view.rollAngle ? 'none' : ''
    idle.hidden = !isIdle
    image.hidden = isIdle
    image.classList.toggle('left', (!view.custom || !!view.canFlip) && facing < 0)
    image.classList.toggle('custom', !!view.custom)
    if (view.art) {
      image.style.setProperty('--art-top', view.art.top + 'px')
      image.style.setProperty('--art-w', view.art.width + 'px')
      image.style.setProperty('--art-h', view.art.height + 'px')
      if (view.measure) measureGif(image, view.measure)
    }
    image.classList.toggle('bounce', view.gait === 'bounce')
    image.classList.toggle('sway', view.gait === 'sway')
    image.classList.toggle('slither', view.gait === 'slither')
    image.classList.toggle('breathing', !!view.custom && view.id === 'idle' && !view.gait)
    pose.style.rotate = !actor.classList.contains('resting')
      ? view.rollAngle
        ? view.rollAngle + 'deg'
        : view.lean
          ? view.lean * 9 + 'deg'
          : ''
      : ''
    hat.hidden = !isIdle || !prefs.hat
    if (!hat.hidden && hat.getAttribute('src') !== '../assets/' + prefs.hat + '.svg')
      hat.src = '../assets/' + prefs.hat + '.svg'
    const talk = document.getElementById('talk')
    const talkKey = view.text ? (view.serial || '') + ':' + view.text : ''
    if (!talkKey || talkKey !== dismissedTalkKey) {
      if (!talkKey) dismissedTalkKey = ''
      talk.hidden = prefs.quiet || !view.text || layout.top < 60
    } else {
      talk.hidden = true
    }
    talk.classList.toggle('night', !!prefs.night)
    talk.classList.toggle('sneki', prefs.persona === 'sneki')
    talk.classList.toggle('care', !!view.care)
    if (view.care) talk.dataset.tag = view.careTag || '暖心小叮嘱'
    else delete talk.dataset.tag
    talk.textContent = view.text
  }
  async function change(view) {
    const continuing = !!view.story && view.story === shown.story
    const gentle = continuing || [view, shown].some(
      (v) => v.theme === '工作' || v.theme === '休息' || v.id === 'life_bed_sleep',
    )
    const middle = continuing ? breath : gentle ? settle : dip
    const job = (pending = { asset: view.asset })
    if (view.custom || view.id !== 'idle') {
      job.image = new Image()
      job.image.src = view.custom ? view.asset : '../' + view.asset
    }
    try {
      // A slow file should never leave the old action frozen in a crouch.
      if (job.image) await job.image.decode()
    } catch {
      if (pending !== job) return
      // Some image formats can be displayed without an explicit decode.
      if (!job.image.naturalWidth) job.image = null
    }
    if (pending !== job) return
    try {
      await animate([upright, middle], continuing ? 110 : gentle ? 165 : 95)
    } catch {
      return // Interrupted by a gesture, a different pose, or a hidden window.
    }
    if (pending !== job) return
    pending = null
    commit(job.image, gentle ? 145 : 95)
    motion.cancel()
    motion = pose.animate(gentle ? [middle, upright] : [dip, { transform: 'scale(.99,1.015)' }, upright], {
      duration: continuing ? 210 : gentle ? 260 : 195,
      easing: 'ease-out',
    })
  }
  pose.onanimationend = (e) => {
    if (e.animationName === 'jump') actor.classList.remove('jump')
  }
  function show(state) {
    const { view, member, impact, launch, facing } = state
    const still = state.still || reduced.matches
    const wasStill = actor.classList.contains('resting')
    if (!current) {
      actor.style.setProperty('--breath', 2.9 + member * 0.19 + 's')
      actor.style.setProperty('--blink', 4.9 + member * 0.37 + 's')
      actor.style.setProperty('--offset', -member * 1.23 + 's')
    }
    current = state
    if (document.hidden) return
    actor.classList.toggle('resting', still)
    actor.classList.toggle('peek', !!view.peek && !still)
    const direct = view.serial || view.id === 'drag' || view.id === 'roam' || (view.pair && !view.activity)
    if (pending?.asset === view.asset && !direct && !still && !impact && !launch) return
    const reaction = view.serial && lastSerial !== view.serial
    lastSerial = view.serial
    const turned =
      !!shown &&
      !view.custom &&
      view.id === 'roam' &&
      !!lastFacing &&
      !!facing &&
      facing !== lastFacing
    lastFacing = facing
    const different = shown?.asset !== view.asset
    const pickedUp = view.grip && !shown?.grip
    if (
      pending ||
      different ||
      impact ||
      launch ||
      reaction ||
      still !== wasStill ||
      !!shown?.grip !== !!view.grip
    )
      cancel()
    if (shown && different && !direct && !impact && !launch && !still) {
      change(view)
      return
    }
    commit()
    if (still) return
    if (pickedUp) {
      motion = pose.animate(
        [upright, { transform: 'scale(.975,1.045)', offset: 0.35 }, upright],
        { duration: 190, easing: 'ease-out' },
      )
    } else if (launch) {
      motion = pose.animate(
        [
          upright,
          { transform: 'scale(1.07,.91)', offset: 0.25 },
          { transform: 'scale(.95,1.07)', offset: 0.62 },
          upright,
        ],
        { duration: 185, easing: 'ease-out' },
      )
    } else if (impact || (reaction && view.landing)) {
      const squash = Math.max(0.025, Math.min(0.17, impact / 5600 || 0))
      const recover =
        squash > 0.065
          ? { transform: 'scale(' + (1 - squash * 0.13) + ',' + (1 + squash * 0.24) + ')' }
          : upright
      motion = pose.animate(
        [
          upright,
          { transform: 'scale(' + (1 + squash * 0.6) + ',' + (1 - squash) + ')', offset: 0.24 },
          recover,
          upright,
        ],
        { duration: 150 + squash * 500, easing: 'ease-out' },
      )
    } else if (turned) {
      motion = pose.animate(
        [upright, { transform: 'scale(.86,1.05)', offset: 0.35 }, upright],
        { duration: 155, easing: 'ease-out' },
      )
    } else if (reaction && !view.peek && !view.squint) actor.classList.add('jump')
  }
  reduced.onchange = () => {
    if (current) show({ ...current, impact: 0, launch: false })
  }
  function visibility() {
    if (document.hidden) {
      cancel()
      image.removeAttribute('src')
      shown = undefined
    } else if (current) {
      // Show only the latest state. Don't replay a gesture or landing.
      lastSerial = current.view.serial
      show({ ...current, impact: 0, launch: false })
    }
  }
  function dismissTalk() {
    const view = current?.view
    if (view?.text) dismissedTalkKey = (view.serial || '') + ':' + view.text
    const talk = document.getElementById('talk')
    if (talk) talk.hidden = true
  }
  return { show, visibility, dismissTalk }
}
