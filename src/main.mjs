import { pointer } from './pointer.mjs'
import { visit, movingVisit } from './visits.mjs'
import { furniture } from './room.mjs'
import { traits } from './temper.mjs'
import { DecorWindows } from './decor-windows.mjs'
import { shortcuts, loginSetting, backup } from './desktop.mjs'
import {
  switches,
  allowed,
  delays,
  effectiveEco,
  sampleInterval,
  windowTrackInterval,
  scanInterval,
  cursorInterval,
} from './preferences.mjs'
import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  screen,
  powerMonitor,
  ipcMain,
  dialog,
  clipboard,
  nativeImage,
  nativeTheme,
  safeStorage,
} from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { Company, counts } from './company.mjs'
import { PetWindows, describe } from './pet-windows.mjs'
import { GifLibrary, scanPartnerPacks } from './gif-library.mjs'
import { gifSlots, gaits } from './gif-slots.mjs'
import { CLAWD_EMOTES, SNEKI_FILE_TITLES } from './emotes.mjs'
import { ToyWindow } from './toy-window.mjs'
import { PermissionWindow } from './perm-window.mjs'
import { MiniSubagentWindows } from './mini-windows.mjs'
import { BongoWindow, BONGO_ACCESSORY_GROUPS, BONGO_EYEWEAR } from './bongo-window.mjs'
import { BONGO_MOODS, BONGO_FREQS } from './bongo-profile.mjs'
import { modes, plans } from './presence.mjs'
import { coversDisplay, windowReader } from './windows.mjs'
import { InputProbe } from './input-probe.mjs'
import { hats, snacks } from './life.mjs'
import { panelPosition } from './geometry.mjs'
import { integration } from './claude.mjs'
import { CareEngine, resolveTheme, pickCareEcho } from './care.mjs'
import { LlmConfigStore } from './llm-store.mjs'
import { buildTrayMenu } from './tray-menu.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const src = path.join(root, 'src')
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'assets/catalog.json')))
const data = app.getPath('userData')
const file = path.join(data, 'home.json')
let company, panel, tray, claude, care, llmStore, saveTimer, frameTimer, readWindow, inputProbe
let careTurn = 0
let hiddenSince,
  lastTick = 0
let displays = [],
  otherRects = [],
  lastScan = 0,
  lastDecor = 0,
  lastInspect = 0,
  inspect = false,
  manualHidden = false,
  onBattery = false,
  powerSuspended = false,
  restoreData,
  login = false
const runtimePrefs = (p) => (effectiveEco(p, onBattery) === p.eco ? p : { ...p, eco: true })
function monitors() {
  displays = screen.getAllDisplays().map((d) => ({ ...d.workArea, id: String(d.id) }))
}
const decor = new DecorWindows(
  (opts) => new BrowserWindow({ ...options, ...opts }),
  path.join(src, 'decor.html'),
  () => {
    if (!company || pets.hidden) return
    pets.raise(company.prefs.top)
    if (toy.win && !toy.win.isDestroyed()) {
      if (company.prefs.top) toy.win.setAlwaysOnTop(true, 'pop-up-menu', 2)
      else toy.win.moveTop()
    }
  },
)
let selected = 0,
  panelSize = null,
  lastPanel = '',
  lastSample = 0,
  lastLook = 0,
  lastIdle = 0,
  lastFriend = 0,
  lastJournal = 0,
  lastPermBalloon = 0
const active = () => company.actors[selected]
const options = {
  show: false,
  frame: false,
  resizable: false,
  maximizable: false,
  icon: path.join(root, 'assets/256x256.png'),
  webPreferences: {
    preload: path.join(src, 'preload.cjs'),
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
  },
}
const areaAt = (x, y) => screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) }).workArea
const areaOf = (b) => areaAt(b.x + b.width / 2, b.y + b.height / 2)

function save() {
  clearTimeout(saveTimer)
  saveTimer = null
  fs.writeFileSync(file + '.tmp', JSON.stringify(restoreData || company.snapshot()))
  fs.renameSync(file + '.tmp', file)
}
function later() {
  saveTimer ??= setTimeout(save, 450)
}
const pets = new PetWindows((opts) => new BrowserWindow(opts), path.join(src, 'pet.html'), options)
const gifs = new GifLibrary(data)
pets.gifs = gifs
const partnerPacks = () => scanPartnerPacks(path.join(root, 'partners'))
pets.onLost = () => {
  for (const a of company.actors) if (a.drag) company.gesture(a, 'cancel')
}

const toy = new ToyWindow((opts) => new BrowserWindow({ ...options, ...opts }), path.join(src, 'toy.html'))
const permWin = new PermissionWindow(
  (opts) => new BrowserWindow({ ...options, ...opts }),
  path.join(src, 'perm.html'),
)
const minis = new MiniSubagentWindows(
  (opts) => new BrowserWindow({ ...options, ...opts }),
  path.join(src, 'mini.html'),
)
const bongo = new BongoWindow({
  create: (opts) => new BrowserWindow({ ...options, ...opts }),
  html: path.join(src, 'bongo.html'),
  getArea: (x, y) => areaAt(x, y),
  getCursor: () => screen.getCursorScreenPoint(),
  onSavePosition: (pos) => {
    if (!company) return
    company.prefs.bongoPosition = pos
    company.sync()
    later()
  },
})
let lastMiniStep = Date.now(),
  windowMovingUntil = 0,
  windowTranslatingUntil = 0,
  windowResizingUntil = 0

const hasWindowPerch = () =>
  !!company?.actors.some((a) => ['roof', 'sill', 'input'].includes(a.body.support?.kind))

function refresh(force = false, readyActor) {
  const now = Date.now()
  lastTick = now
  const p = company.prefs
  const previous = p.focusEnd
  const remaining = company.rotation.left.size
  if (!manualHidden && p.mode === 'auto' && now - lastIdle >= 2000) {
    lastIdle = now
    company.presence.sample(now, powerMonitor.getSystemIdleTime(), p.awayAfter)
  }
  const eco = effectiveEco(p, onBattery)
  const follow = (p.perch || p.inputPerch !== 'off') && p.gravity && !company.presence.parked && !p.paused
  const perchedOnWindow = hasWindowPerch()
  const trackGap = follow
    ? windowTrackInterval(p, follow, perchedOnWindow, now < windowMovingUntil, onBattery)
    : 600
  if (
    !manualHidden &&
    p.mode !== 'present' &&
    readWindow &&
    (follow || p.fullQuiet) &&
    now - lastSample >= trackGap
  ) {
    lastSample = now
    const prevRect = company.rect
    const rect = readWindow()
    if (rect && prevRect && rect.id === prevRect.id) {
      const moved = rect.x !== prevRect.x || rect.y !== prevRect.y
      const resized = rect.width !== prevRect.width || rect.height !== prevRect.height
      if (moved || resized) windowMovingUntil = now + 480
      if (resized) {
        windowResizingUntil = now + 520
        windowTranslatingUntil = 0
      } else if (moved) {
        windowTranslatingUntil = now + 420
      }
    }
    company.fullscreen =
      !!rect && p.fullQuiet && coversDisplay(rect, screen.getDisplayMatching(rect).bounds)
    if (!company.fullscreen) company.revealUntilExit = false
    const multi =
      follow &&
      p.perch &&
      now >= windowMovingUntil &&
      !company.presence.calm &&
      (p.explore || company.presence.state === 'play')
    const needStack =
      multi ||
      (follow && p.inputPerch !== 'off' && (!!company.inputAnchor || !!company.inputRect) && now >= windowMovingUntil)
    if (needStack && (rect?.id !== company.rect?.id || now - lastScan >= scanInterval(p, onBattery))) {
      lastScan = now
      try {
        otherRects = readWindow.list()
      } catch (e) {
        console.warn('多窗口感知暂停', e.message)
        otherRects = []
        readWindow.list = () => []
      }
    }
    company.surface(
      follow && p.perch ? rect : follow && rect ? rect : null,
      now,
      needStack ? otherRects : [],
      needStack ? readWindow.status : undefined,
      needStack ? lastScan : now,
    )
  }
  if (inputProbe) {
    const mode =
      manualHidden || p.mode === 'present' || company.presence.parked || p.paused || !p.gravity
        ? 'off'
        : p.inputPerch || 'claude'
    // While purely translating the host window (width/height unchanged), surface() translates
    // inputRect 1:1 at 60 Hz; skip stale UIA overwrite until translation settles.
    // During window resize, speed up UIA polling so the input box tracks smoothly without floating.
    const lockedToTranslatingWin =
      now < windowTranslatingUntil &&
      now >= windowResizingUntil &&
      company.inputRect &&
      company.rect &&
      company.inputRect.winId === company.rect.id
    if (!lockedToTranslatingWin) {
      const probeGap = now < windowResizingUntil ? (eco ? 240 : 110) : eco ? 600 : 320
      const inputRect = inputProbe.poll(now, mode, probeGap, company.rect?.id ?? null)
      company.setInputRect(inputRect, now)
    }
  }
  minis.syncInput(company.inputRect)
  company.tick(now, manualHidden)
  const hide = manualHidden || company.presence.state === 'present'
  if (pets.hidden !== hide) {
    if (!hide) pets.reconcile(company.actors, p)
    pets.show(!hide)
    if (hide) {
      hiddenSince = now
      panel?.hide()
    }
    force = true
  }
  // A brief fullscreen switch should be instant. Longer breaks can release
  // the GIF decoders and entire renderer processes without losing any actors.
  if (hide && pets.entries.size && now - hiddenSince >= 10000) pets.reconcile([], p)
  if (previous && !p.focusEnd) {
    if (!p.quiet && !company.presence.parked && process.platform === 'win32')
      tray.displayBalloon({ title: p.name, content: '专注完成，起来活动一下吧。', silent: true })
    later()
  }
  const { social, presence } = company
  if (
    remaining !== company.rotation.left.size ||
    social.change !== lastFriend ||
    lastJournal !== company.journal.revision
  )
    later()
  lastJournal = company.journal.revision
  lastFriend = social.change
  const nightTheme = resolveTheme(p.theme, now, nativeTheme.shouldUseDarkColors) === 'dark'
  if (!hide) {
    const viewPrefs = runtimePrefs(p)
    for (const a of company.actors)
      pets.render(a, viewPrefs, a === readyActor, presence.parked, presence.calm, nightTheme)
  }
  if (force || now - lastDecor > 1000 || presence.parked !== decor.parked) {
    decor.parked = presence.parked
    lastDecor = now
    decor.render(displays, p, hide || presence.parked, company.actors)
  }
  toy.render(hide ? null : social.relay?.object, p.top, p.pass)
  const permHead = permWin.queue[0]
  const permActor = permHead
    ? company.actors.find((m) => m.life.sessions.has(permHead.session)) || active()
    : null
  permWin.render(hide ? null : permActor, nightTheme, p.top)
  bongo.sync(p, {
    hidden: hide,
    eco,
    night: nightTheme,
    paused: p.paused || powerSuspended,
  })
  if (panel && !panel.isDestroyed() && (panel.isVisible() || force)) {
    const a = active(),
      personal = a.life.prefs
    const activeSessions = company.actors.reduce((sum, m) => sum + m.life.sessions.size, 0)
    const key = JSON.stringify([
      selected,
      a.view,
      a.life.asleep,
      company.rotation.left.size,
      presence.state,
      social.kind,
      social.request?.phase,
      social.title,
      !!social.pair,
      social.change,
      lastJournal,
      activeSessions,
      nightTheme,
      care?.latest?.at || 0,
      !!care?.latest?.acked,
      care?.latest?.echo?.text || '',
    ])
    if (force || lastPanel !== key || (inspect && now - lastInspect > 900)) {
      lastInspect = now
      lastPanel = key
      const prefs = {
        ...p,
        name: personal.name,
        bond: personal.bond,
        hat: personal.hat,
        met: personal.met,
        nap: personal.nap,
        plan: personal.plan,
        trait: personal.trait,
        persona: personal.persona,
        gifSet: personal.gifSet,
        gifScale: personal.gifScale ?? 100,
        gait: personal.gait ?? 'smooth',
        memory: personal.memory,
      }
      const memberArt = {}
      for (const m of company.actors) {
        const idleKey = gifs.available(m.life.prefs.gifSet?.idle)[0]
        const url = idleKey && gifs.info(idleKey)?.url
        if (url) memberArt[m.id] = url
      }
      const companion = social.friends.companion(a, company.actors)
      panel.webContents.send('state', {
        journalRevision: lastJournal,
        resolvedTheme: nightTheme ? 'dark' : 'light',
        careLatest: care?.latest || null,
        careHistory: care?.history || [],
        llm: llmStore?.publicView() || null,
        memberArt,
        avatar: memberArt[a.id] || null,
        gifCounts: personal.gifSet
          ? Object.fromEntries(
              Object.entries(personal.gifSet).map(([slot, value]) => [slot, gifs.available(value).length]),
            )
          : {},
        playingGif: pets.entries.get(a)?.gifSlot,
        gifPacks: partnerPacks().map(({ id, name, label, slotCount }) => ({ id, name, label, slotCount })),
        nextMember: company.profiles[company.actors.length]?.name,
        prefs,
        displays,
        login,
        windows: process.platform === 'win32',
        mind: {
          trait: a.life.mind.trait,
          want: a.life.mind.want,
          motion: a.body.motion?.type,
          surface: a.body.support?.kind,
          x: Math.round(a.body.b.x),
          y: Math.round(a.body.b.y),
          next: Math.max(0, Math.ceil((a.life.next - now) / 1000)),
          absent: a.life.mind.absent,
        },
        status: presence.state,
        places: (a.body.area.objects || [])
          .map((o, index) => ({ kind: o.kind, index }))
          .filter((o) => o.kind in furniture),
        sceneTitle: social.title,
        invitation: social.request?.phase,
        activity: social.kind || (social.pair ? 'invite' : ''),
        friends: company.actors
          .filter((m) => m !== a)
          .map((m) => ({
            id: m.id,
            recent: social.friends.get(a, m)?.recent || [],
            promise: social.friends.get(a, m)?.next || social.friends.get(a, m)?.sequel,
            name: m.life.prefs.name,
            label: social.friends.label(a, m),
            familiar: companion === m,
            times: social.friends.score(a, m),
          })),
        view: describe(a),
        link: p.linked ? 'on' : 'off',
        claudeStatus: claude
          ? {
              ...claude.status(),
              activeSessions,
              roster: company.actors
                .filter((m) => m.life.sessions.size > 0)
                .map((m) => ({
                  name: m.life.prefs.name,
                  count: m.life.sessions.size,
                  task: describe(m).text || describe(m).label,
                })),
            }
          : null,
        sleep: a.life.asleep,
        selected,
        names: company.actors.map((a) => a.life.prefs.name),
        hasSneki: company.actors.some((a) => a.life.prefs.persona === 'sneki'),
        seen: catalog.length - company.rotation.left.size,
        canPerch: !!readWindow,
      })
    }
  }
  trackCursor(now, true)
}
function trackCursor(now, moved) {
  const { prefs: p, presence } = company
  if (!pets.hidden && now - lastLook >= cursorInterval(p, onBattery)) {
    lastLook = now
    const point = screen.getCursorScreenPoint()
    if (!moved && point.x === company.cursor?.x && point.y === company.cursor.y) return
    const prevGhost = company.actors.map((a) => (a.inputGhostUntil || 0) > now)
    pointer(company, point, now)
    const nightTheme = resolveTheme(p.theme, now, nativeTheme.shouldUseDarkColors) === 'dark'
    const viewPrefs = runtimePrefs(p)
    company.actors.forEach((a, i) => {
      const nowGhost = (a.inputGhostUntil || 0) > now
      if (nowGhost !== prevGhost[i]) {
        pets.render(a, viewPrefs, false, presence.parked, presence.calm, nightTheme)
      }
    })
    pets.look(point, now, p.strokes && !p.pass && !presence.parked, (a, level) => {
      if (level === 'love') {
        company.interact(a, 'stroke', null, now)
        later()
      } else {
        a.life.show('idle', '', now, 1750)
        a.life.reaction.squint = true
      }
    })
  }
}
function frame() {
  if (powerSuspended) return
  const now = Date.now(),
    p = company.prefs
  const moving = () =>
    !pets.hidden &&
    !p.paused &&
    (company.social.relay ||
      minis.active ||
      now < windowMovingUntil ||
      company.actors.some((a) =>
        a.body.motion?.type === 'visit' ? movingVisit(a.body.motion, now) : a.body.motion || a.hugUntil,
      ))
  const miniDt = Math.min(0.05, Math.max(0.008, (now - lastMiniStep) / 1000))
  lastMiniStep = now
  if (minis.active) minis.step(miniDt, now, pets.hidden || company.presence.state === 'present', p.top)
  const follow = readWindow && (p.perch || p.inputPerch !== 'off') && p.gravity && !company.presence.parked && !p.paused
  const perchedOnWindow = hasWindowPerch()
  const interval = windowTrackInterval(p, follow, perchedOnWindow, now < windowMovingUntil, onBattery)
  // Keep hit testing responsive without running the whole world on every poll.
  if (moving() || pets.hidden || now - lastTick >= interval) refresh()
  else trackCursor(now, false)
  const quietNow =
    pets.hidden ||
    p.paused ||
    company.presence.parked ||
    company.presence.calm ||
    company.fullscreen ||
    !!company.social.pair
  const idleMs = (powerMonitor.getSystemIdleTime?.() || 0) * 1000
  const dueSched = care?.dueSchedule(now, idleMs, p, quietNow, active()?.life.prefs.persona || 'clawd')
  if (dueSched) {
    triggerCare(dueSched).catch(() => {})
  } else if (company.pendingDebugCare && !quietNow && !p.quiet && !p.focusEnd && (p.careMode || 'gentle') !== 'off') {
    company.pendingDebugCare = 0
    triggerCare({ scene: 'debug' }).catch(() => {})
  } else {
    const dueCare = care?.due(now, p, quietNow)
    if (dueCare) triggerCare(dueCare).catch(() => {})
  }
  const still = now - company.cursorSince > 1200 && !company.actors.some((a) => a.drag)
  const nextDelay = Math.min(
    delays(p, moving(), pets.hidden, still, onBattery),
    !pets.hidden && !p.paused && follow && (perchedOnWindow || now < windowMovingUntil) ? interval : Infinity,
  )
  frameTimer = setTimeout(frame, nextDelay)
}
function openPanel() {
  if (panel) {
    if (panel.isMinimized()) panel.restore()
    panel.show()
    panel.focus()
    refresh(true)
    return
  }
  const b = active().body.b,
    area = areaOf(b)
  const width = Math.min(panelSize?.width || 448, area.width),
    height = Math.min(panelSize?.height || 626, area.height - 12)
  const pos = panelPosition(
    area,
    b,
    company.actors.map((a) => a.body.b),
    width,
    height,
  )
  const night = resolveTheme(company.prefs.theme, Date.now(), nativeTheme.shouldUseDarkColors) === 'dark'
  panel = new BrowserWindow({
    ...options,
    width,
    height,
    minWidth: 380,
    minHeight: 520,
    resizable: true,
    minimizable: true,
    maximizable: true,
    ...pos,
    backgroundColor: night ? '#1d1a18' : '#faf7f0',
    title: '裹着心的光 · Clawd',
  })
  panel.setMenu(null)
  panel.setAlwaysOnTop(company.prefs.top, 'pop-up-menu')
  panel.on('resized', () => {
    if (!panel || panel.isDestroyed() || panel.isMaximized()) return
    const [w, h] = panel.getSize()
    panelSize = { width: w, height: h }
  })
  panel.once('ready-to-show', () => {
    panel?.show()
    refresh(true)
  })
  panel.on('closed', () => {
    inspect = false
    panel = null
  })
  panel.loadFile(path.join(src, 'home.html'))
}
function visible(show) {
  manualHidden = !show
  if (show && company.presence.state === 'present') {
    company.prefs.mode = 'free'
    if (company.fullscreen) company.revealUntilExit = true
  }
  refresh(true)
}
function change(key, value) {
  const p = company.prefs,
    a = active(),
    now = Date.now()
  if (key === 'gifScale' && Number.isInteger(value) && value >= 50 && value <= 100)
    a.life.prefs.gifScale = value
  else if (key === 'gait' && Object.hasOwn(gaits, value)) a.life.prefs.gait = value
  else if (key === 'count' && counts.includes(value)) {
    company.setCount(value, now)
    selected = Math.min(selected, value - 1)
    if (!pets.hidden || pets.entries.size) pets.reconcile(company.actors, p)
  } else if (switches.includes(key)) {
    if (key === 'shortcuts' && !shortcuts(!!value, action, () => visible(pets.hidden)))
      return '快捷键已被占用，未启用。'
    p[key] = !!value
  } else if (key === 'login') {
    login = loginSetting(value)
    if (login !== value) return '系统未接受自启动设置。'
  } else if (key === 'trait' && Object.hasOwn(traits, value)) a.life.prefs.trait = value
  else if (allowed(key, value)) {
    if (
      key === 'size' &&
      displays.some((d) =>
        p.rooms[d.id]?.some(
          (o) => o.kind === 'zone' && (o.w * d.width < Math.max(210, value) || o.h * d.height < value + 64),
        ),
      )
    )
      return '请先扩大桌面活动区。'
    if (key === 'size' && p.mini && value > 76) p.mini = false
    p[key] = value
  } else if (key === 'plan' && Object.hasOwn(plans, value)) company.assign(a, value, now)
  else if (key === 'mode' && Object.hasOwn(modes, value)) {
    p.mode = value
    company.revealUntilExit = false
    p.paused = false
    manualHidden = false
    company.presence.playUntil = 0
    lastIdle = 0
  } else if (key === 'hat' && Object.hasOwn(hats, value)) {
    a.life.prefs.hat = value
    company.interact(a, 'hat', null, now)
  } else if (key === 'name' && value.trim()) a.life.prefs.name = value.trim().slice(0, 16)
  else if (key === 'owner' && value.trim()) p.owner = value.trim().slice(0, 16)
  company.sync()
  if (['mini', 'size', 'gravity', 'rooms', 'decor'].includes(key)) company.layout(false, now)
  if (key === 'social' || key === 'roam') {
    company.pending = null
    company.social.stop(now)
  }
  if (key === 'claudeMinis' && !value) minis.clear(now)
  if (key === 'claudePermBubble' && !value) {
    claude?.clearPermissions()
    permWin.clear()
  }
  if (key === 'inputPerch' && value === 'off') {
    inputProbe?.stop()
    company.setInputRect(null, now, { clearAnchor: true })
  }
  if (key === 'inputPerchAlign') {
    company.offeredInput = new Set()
  }
  if (!p.fullQuiet) company.fullscreen = false
  if (!p.perch || !p.gravity) company.surface(null, now)
  if (key === 'top') {
    pets.top(p.top)
    panel?.setAlwaysOnTop(p.top, 'pop-up-menu')
  }
}
function menu() {
  return buildTrayMenu({
    Menu,
    company,
    active,
    pets,
    counts,
    action,
    openPanel,
    visible,
    quit: () => app.quit(),
  })
}
async function triggerCare({
  actor,
  scene,
  ritual = false,
  manual = false,
  customText = '',
  customTitle = '',
  customAction = '',
} = {}) {
  if (!care || care.busy) return null
  const p = company.prefs
  const now = Date.now()
  const awake = company.actors.filter((a) => !a.life.asleep && !a.drag && !a.duet)
  const target =
    actor && (!actor.life.asleep || manual)
      ? actor
      : awake.length
        ? awake[careTurn++ % awake.length]
        : active()
  if (!target) return null
  care.busy = true
  try {
    const entry = await care.generate({
      scene,
      ritual,
      customText,
      customTitle,
      customAction,
      persona: target.life.prefs.persona || 'clawd',
      name: target.life.prefs.name,
      owner: p.owner,
      now,
    })
    if (manual) target.life.prefs.nap = false
    if (!pets.hidden || manual) {
      target.life.showCare(entry.action, entry.text, Date.now(), entry.title)
    }
    // Dual-lead playful chime-in: let the other awake companion echo warmly 1.6s later.
    const partner = company.actors.find(
      (a) =>
        a !== target &&
        !a.life.asleep &&
        !a.drag &&
        !a.duet &&
        !a.life.sessions.size &&
        a.life.prefs.persona !== target.life.prefs.persona,
    )
    if (partner && !p.quiet && !p.focusEnd) {
      const echo = pickCareEcho(entry.scene, partner.life.prefs.persona || 'clawd')
      setTimeout(() => {
        if (!company.actors.includes(partner) || partner.life.asleep || partner.drag || partner.duet || p.quiet)
          return
        partner.life.showCare(echo.action, echo.text, Date.now(), partner.life.prefs.name + ' 接话', 6500)
        care.attachEcho(entry.id, partner.life.prefs.name, partner.life.prefs.persona || 'clawd', echo.text)
        refresh(true)
      }, 1600)
    }
    care.scheduleNext(Date.now(), p.careMode || 'gentle')
    refresh(true)
    return entry
  } finally {
    care.busy = false
  }
}
async function applyGifPack({ member, packId, add }) {
  const pack = partnerPacks().find((p) => p.id === packId)
  if (!pack) return '找不到这个本地素材包。'
  const count = company.actors.length
  if (add && (count >= counts.at(-1) || company.profiles[count]))
    return '请先在数量菜单中召回原有伙伴，或为当前伙伴换装。'
  const actor = company.actors[member]
  if (!add && !actor) return '请选择要换装的成员。'
  let loaded
  try {
    loaded = await gifs.importPack(pack)
  } catch (error) {
    return error.message
  }
  if (add) {
    if (count !== company.actors.length) return '成员已变化，请重试。'
    change('count', count + 1)
    selected = count
  } else if (actor !== company.actors[member]) {
    return '成员已变化，请重试。'
  }
  const target = add ? active() : actor
  target.life.prefs.gifSet = loaded.gifSet
  target.life.prefs.gifFlip = loaded.gifFlip
  target.life.prefs.persona = loaded.persona
  if (loaded.trait) target.life.prefs.trait = loaded.trait
  target.life.prefs.gait = loaded.gait
  target.life.prefs.gifScale = loaded.gifScale
  const defaultNames = new Set(['Clawd', '栗子', '团子', '可可', '布丁'])
  if (loaded.name && (add || defaultNames.has(target.life.prefs.name))) target.life.prefs.name = loaded.name
  refresh(true)
  later()
  return (
    (add ? '新伙伴「' + target.life.prefs.name + '」已加入！' : '已为「' + target.life.prefs.name + '」换装！') +
    '共载入 ' +
    loaded.slots +
    ' 种状态（' +
    loaded.imported +
    ' 张动图）。'
  )
}
async function changeGif({ member, slot, bytes, add, fill, append, index }) {
  const actor = company.actors[member]
  if (!actor || !Object.hasOwn(gifSlots, slot)) return '请选择成员和动作。'
  const count = company.actors.length
  if (add && (count >= counts.at(-1) || company.profiles[count] || slot !== 'idle' || !bytes))
    return '请先在数量菜单中选择已有伙伴。'
  if (slot !== 'idle' && !actor.life.prefs.gifSet?.idle) return '请先选择日常 GIF。'
  const before = actor.life.prefs.gifSet
  const keys = gifs.available(before?.[slot])
  if (append && keys.length >= 5) return '每种动作最多保留 5 张。'
  let key
  if (bytes) {
    try {
      key = await gifs.store(slot, bytes)
    } catch (error) {
      return error.message
    }
  }
  if (actor !== company.actors[member] || (add && count !== company.actors.length))
    return '成员已变化，请重新选择。'
  if (actor.life.prefs.gifSet !== before) return '动图已变化，请重新选择。'
  if (fill && (selected !== member || !before || keys.length)) return '已跳过变化的成员或已设置的动图。'
  if (add) {
    change('count', count + 1)
    selected = count
  }
  const prefs = (add ? active() : actor).life.prefs
  if (!add && (append || Number.isInteger(index))) {
    if (key && keys.includes(key)) return '这张动图已经添加过了。'
    if (append && key) keys.push(key)
    else if (index >= 0 && index < keys.length) keys.splice(index, 1, ...(key ? [key] : []))
    else return '请选择有效的动图。'
    if (!keys.length) return '请保留一张日常动图。'
    prefs.gifSet = { ...prefs.gifSet, [slot]: keys.length === 1 ? keys[0] : keys }
  } else if (key) prefs.gifSet = { ...prefs.gifSet, [slot]: key }
  else if (slot === 'idle') {
    delete prefs.gifSet
    delete prefs.gifFlip
    delete prefs.persona
  } else {
    prefs.gifSet = { ...prefs.gifSet }
    delete prefs.gifSet[slot]
  }
  refresh(true)
  later()
  if (fill) return true
  if (!key && Number.isInteger(index)) return '已移除选中的动图。'
  if (add) return '新伙伴「' + prefs.name + '」来啦，可以在上方改名。'
  if (!key && slot === 'idle') return '已恢复 Clawd，原有记忆保留。'
  return gifSlots[slot] + (key ? '动图已保存。' : '已改为自动匹配。')
}
async function action(name, value, source = active()) {
  const p = company.prefs,
    lead = company.actors[0],
    life = source.life
  let result
  switch (name) {
    case 'catalog':
      return catalog
    case 'clawdEmotes':
      return CLAWD_EMOTES
    case 'playEmote': {
      if (pets.hidden) visible(true)
      const emote = CLAWD_EMOTES.find((e) => e.id === value || e.file === value?.file)
      if (!emote) return
      const target = company.actors.find((m) => m.life.prefs.persona !== 'sneki') || source
      if (!target) return
      target.life.prefs.nap = false
      target.life.show('emo_nihao', emote.title || '看我表演吧！', Date.now(), 9000)
      target.life.reaction.directAsset = emote.file
      target.life.reaction.directTitle = emote.title
      break
    }
    case 'snekiGallery': {
      const slotGroup = {
        idle: '日常打招呼',
        greet: '日常打招呼',
        roam: '日常打招呼',
        work: '办公学习',
        read: '办公学习',
        coffee: '吃喝玩乐',
        snack: '吃喝玩乐',
        music: '吃喝玩乐',
        play: '吃喝玩乐',
        react: '开心撒娇',
        pat: '开心撒娇',
        celebrate: '开心撒娇',
        confused: '情绪表情',
        startled: '情绪表情',
        dizzy: '情绪表情',
        shy: '情绪表情',
        sad: '情绪表情',
        angry: '情绪表情',
        tired: '情绪表情',
        sleep: '情绪表情',
        drag: '攀爬跳跃',
        climb: '攀爬跳跃',
        hang: '攀爬跳跃',
        peek: '攀爬跳跃',
        jump: '攀爬跳跃',
      }
      const sneki =
        company.actors.find((m) => m.life.prefs.persona === 'sneki' && m.life.prefs.gifSet) ||
        (active().life.prefs.gifSet ? active() : null)
      const pack = partnerPacks().find((pk) => pk.id === 'sneki-snek')
      const hashToMeta = new Map()
      if (pack) {
        for (const [slot] of Object.entries(gifSlots)) {
          const files = Array.isArray(pack.slots[slot]) ? pack.slots[slot] : []
          for (const fname of files) {
            const full = path.join(pack.dir, fname)
            if (!fs.existsSync(full)) continue
            try {
              const hash = createHash('sha256').update(fs.readFileSync(full)).digest('hex')
              if (!hashToMeta.has(hash)) {
                hashToMeta.set(hash, {
                  fname,
                  slot,
                  title: SNEKI_FILE_TITLES[fname] || gifSlots[slot],
                  url: 'file:///' + full.replace(/\\/g, '/'),
                })
              }
            } catch {
              // Ignore unreadable pack file.
            }
          }
        }
      }
      const items = []
      const seenHash = new Set()
      if (sneki?.life.prefs.gifSet) {
        for (const [slot, slotLabel] of Object.entries(gifSlots)) {
          const keys = gifs.available(sneki.life.prefs.gifSet[slot])
          keys.forEach((key, idx) => {
            if (seenHash.has(key)) return
            seenHash.add(key)
            const info = gifs.info(key)
            if (!info?.url) return
            const meta = hashToMeta.get(key)
            items.push({
              id: key,
              key,
              packFile: meta?.fname,
              slot,
              group: slotGroup[slot] || '日常打招呼',
              title: meta?.title || slotLabel + (keys.length > 1 ? ' ' + (idx + 1) : ''),
              url: info.url,
              live: true,
            })
          })
        }
      }
      if (pack) {
        for (const [hash, meta] of hashToMeta) {
          if (seenHash.has(hash)) continue
          seenHash.add(hash)
          items.push({
            id: meta.fname,
            key: gifs.info(hash) ? hash : undefined,
            packFile: meta.fname,
            slot: meta.slot,
            group: slotGroup[meta.slot] || '日常打招呼',
            title: meta.title,
            url: meta.url,
            live: !!sneki,
          })
        }
      }
      return { live: !!sneki, name: sneki?.life.prefs.name || pack?.name || 'Sneki', items }
    }
    case 'playGif': {
      if (pets.hidden) visible(true)
      const { key, packFile, slot, title } = value || {}
      let target = company.actors.find((m) => m.life.prefs.persona === 'sneki' && m.life.prefs.gifSet)
      if (!target && source?.life.prefs.gifSet) target = source
      if (!target) {
        const add = company.actors.length < 2 && !company.profiles[company.actors.length]
        if (company.actors.length < 2 && !add) change('count', 2)
        await applyGifPack({ member: add ? 0 : 1, packId: 'sneki-snek', add })
        target = company.actors.find((m) => m.life.prefs.persona === 'sneki' && m.life.prefs.gifSet)
      }
      if (!target) return
      target.life.prefs.nap = false
      let chosenKey = key && gifs.info(key) ? key : null
      if (!chosenKey && packFile && !packFile.includes('/') && !packFile.includes('\\') && !packFile.includes('..')) {
        const pack = partnerPacks().find((pk) => pk.id === 'sneki-snek')
        const full = pack && path.join(pack.dir, packFile)
        if (full && fs.existsSync(full)) {
          try {
            chosenKey = await gifs.store(slot && Object.hasOwn(gifSlots, slot) ? slot : 'idle', fs.readFileSync(full))
          } catch {
            // Fall back to existing slot GIF below.
          }
        }
      }
      if (!chosenKey) chosenKey = gifs.available(target.life.prefs.gifSet?.[slot || 'idle'])[0]
      const label =
        (typeof title === 'string' && title.trim()) ||
        (packFile && SNEKI_FILE_TITLES[packFile]) ||
        ''
      target.life.show('emo_nihao', label || '嘶～看我表演吧！', Date.now(), 10000)
      if (label) target.life.reaction.directTitle = label
      if (chosenKey) {
        target.life.reaction.directGif = chosenKey
        target.life.reaction.directSlot = slot || 'react'
      }
      break
    }
    case 'journal':
      return company.journal.data
    case 'pin':
      result = company.journal.pin(value)
      if (result) return result
      break
    case 'ready':
      refresh(true, source)
      return
    case 'select':
      if (company.actors[value]) selected = value
      refresh(true)
      return
    case 'panel':
      selected = source.id
      openPanel()
      return
    case 'minimize':
      panel?.minimize()
      return
    case 'close':
      panel?.close()
      return
    case 'menu':
      menu().popup()
      return
    case 'bongoReady':
      if (bongo.active && bongo.lastPayload) {
        bongo.ready = true
        bongo.win.webContents.send('state', bongo.lastPayload)
      }
      return
    case 'bongoStats':
      return bongo.stats(Date.now())
    case 'bongoMenu': {
      const scales = [
        ['小巧 · 70%', 70],
        ['适中 · 85%（推荐）', 85],
        ['经典 · 100%', 100],
        ['放大 · 120%', 120],
      ]
      Menu.buildFromTemplate([
        { label: '打开小屋设置', click: openPanel },
        { type: 'separator' },
        {
          label: '状态模式',
          submenu: Object.entries(BONGO_MOODS).map(([id, label]) => ({
            type: 'radio',
            label,
            checked: (p.bongoMood || 'auto') === id,
            click: () => action('setting', ['bongoMood', id]),
          })),
        },
        {
          label: '状态更新频率',
          submenu: Object.entries(BONGO_FREQS).map(([id, label]) => ({
            type: 'radio',
            label,
            checked: (p.bongoFreq || 'gentle') === id,
            click: () => action('setting', ['bongoFreq', id]),
          })),
        },
        {
          label: '头部装饰',
          submenu: [
            {
              type: 'radio',
              label: '无装饰',
              checked: (p.bongoAccessory || 'headphones') === 'none',
              click: () => action('setting', ['bongoAccessory', 'none']),
            },
            ...BONGO_ACCESSORY_GROUPS.flatMap((group) => [
              { type: 'separator' },
              { label: group.label, enabled: false },
              ...group.items.map(([id, label]) => ({
                type: 'radio',
                label,
                checked: (p.bongoAccessory || 'headphones') === id,
                click: () => action('setting', ['bongoAccessory', id]),
              })),
            ]),
          ],
        },
        {
          label: '眼镜与面饰',
          submenu: Object.entries(BONGO_EYEWEAR).map(([id, label]) => ({
            type: 'radio',
            label,
            checked: (p.bongoEyewear || 'none') === id,
            click: () => action('setting', ['bongoEyewear', id]),
          })),
        },
        {
          label: '🎲 随机搭配穿搭',
          click: () => {
            const accPool = BONGO_ACCESSORY_GROUPS.flatMap((g) => g.items.map(([id]) => id))
            const eyePool = Object.keys(BONGO_EYEWEAR)
            action('setting', ['bongoAccessory', accPool[Math.floor(Math.random() * accPool.length)]])
            action('setting', ['bongoEyewear', eyePool[Math.floor(Math.random() * eyePool.length)]])
          },
        },
        {
          label: '调整大小',
          submenu: scales.map(([label, val]) => ({
            type: 'radio',
            label,
            checked: (p.bongoScale || 85) === val,
            click: () => action('setting', ['bongoScale', val]),
          })),
        },
        {
          label: '常驻半透明',
          type: 'checkbox',
          checked: !!p.bongoTranslucent,
          click: () => action('setting', ['bongoTranslucent', !p.bongoTranslucent]),
        },
        {
          label: '镜像工位',
          type: 'checkbox',
          checked: !!p.bongoMirrored,
          click: () => action('setting', ['bongoMirrored', !p.bongoMirrored]),
        },
        {
          label: '显示本次敲击统计',
          type: 'checkbox',
          checked: !!p.bongoStats,
          click: () => action('setting', ['bongoStats', !p.bongoStats]),
        },
        {
          label: '回到默认位置',
          click: () => {
            p.bongoPosition = null
            company.sync()
            bongo.destroy()
            refresh(true)
            later()
          },
        },
        { type: 'separator' },
        {
          label: '收起陪敲分身',
          click: () => action('setting', ['bongoEnabled', false]),
        },
      ]).popup()
      return
    }
    case 'setting':
      result = change(...value)
      break
    case 'inspect':
      inspect = !!value
      return
    case 'toggle':
      return action('setting', [value, !p[value]])
    case 'cycle': {
      const list = ['auto', 'study', 'play', 'rest']
      return action('setting', ['mode', list[(list.indexOf(p.mode) + 1) % list.length]])
    }
    case 'export':
    case 'import': {
      try {
        const response = await backup(panel, company, catalog, name === 'import', file, gifs)
        if (typeof response === 'object' && response) {
          restoreData = response
          save()
          app.relaunch()
          app.quit()
          return
        }
        return response
      } catch (error) {
        return error.message
      }
    }
    case 'reset':
      company.layout(true, Date.now())
      if (p.bongoEnabled) {
        p.bongoPosition = null
        company.sync()
        bongo.destroy()
      }
      visible(true)
      break
    case 'favorite':
      if (!life.items.has(value)) return
      p.favorites = p.favorites.includes(value)
        ? p.favorites.filter((id) => id !== value)
        : [...p.favorites, value]
      company.sync()
      break
    case 'high':
      if (Number.isInteger(value) && value > p.high) {
        p.high = value
        company.interact(source, 'win', null, Date.now())
      }
      break
    case 'permDecide': {
      const { id, behavior } = value || {}
      if (id === 'demo-perm') {
        permWin.remove('demo-perm')
        if (behavior === 'allow') source.life.show('code_lgtm', '已批准执行！', Date.now(), 2600)
        else if (behavior === 'deny') source.life.show('emo_shy', '已拒绝该操作。', Date.now(), 2600)
        break
      }
      const decided = claude?.decidePermission(id, behavior || 'pass')
      if (decided) {
        if (behavior === 'allow') source.life.show('code_lgtm', '已允许执行！', Date.now(), 2400)
        else if (behavior === 'deny') source.life.show('emo_shy', '已拒绝操作。', Date.now(), 2400)
      }
      break
    }
    case 'demo': {
      const now = Date.now()
      if (value === 'end') {
        life.sessions.delete('demo')
        company.agentTracker.record('demo', 'end', now)
        company.syncBloat(now)
        minis.clear(now)
        permWin.remove('demo-perm')
      } else {
        life.reaction = null
        life.prefs.nap = false
        life.event('demo', value, now)
        const evs = company.agentTracker.record('demo', value, now, { folder: 'Komorebi-Clawd' })
        company.applyTrackerEvents(source, evs, now)
        company.syncBloat(now)
        if (value === 'done') source.cue = { kind: 'done', at: now }
        if (value === 'subagent' && p.claudeMinis !== false) minis.spawn('demo-sub-' + now, source, now)
        if (value === 'permission' && p.claudePermBubble !== false) {
          permWin.push({
            id: 'demo-perm',
            session: 'demo',
            toolName: 'Bash',
            toolDetail: 'npm test -- demo-preview',
            folder: 'Komorebi-Clawd',
          })
        }
      }
      break
    }
    case 'link': {
      try {
        if (value) clipboard.writeText(claude.enable())
        else {
          claude.disable()
          for (const a of company.actors) a.life.sessions.clear()
          company.agentTracker.clear()
          company.syncBloat(Date.now())
        }
        p.linked = !!value
      } catch (error) {
        return error.message
      }
      break
    }
    case 'linkGlobal': {
      try {
        if (value) {
          const res = claude.enableGlobal()
          p.linked = true
          result =
            '已一键接入 Claude Code（App & CLI 共用，共 ' +
            res.count +
            ' 路事件，' +
            (res.mode === 'exec' ? '极速直连' : '便携模式') +
            '）。已备份原配置，重启 Claude 即可生效。'
        } else {
          claude.disableGlobal()
          for (const a of company.actors) a.life.sessions.clear()
          company.agentTracker.clear()
          company.syncBloat(Date.now())
          p.linked = false
          result = '已清理全局钩子并关闭联动，原有其他 Claude 配置完整保留。'
        }
      } catch (error) {
        return error.message
      }
      break
    }
    case 'linkTest': {
      try {
        const res = await claude.selfTest()
        refresh(true)
        return res.detail
      } catch (error) {
        return error.message
      }
    }
    case 'activity':
      if (pets.hidden) visible(true)
      result = company.activity(source, value, Date.now())
      break
    case 'climbEdge':
      if (pets.hidden) visible(true)
      result = company.climbEdge(source, Date.now())
      break
    case 'win':
      if (pets.hidden) visible(true)
      company.interact(source, 'win', null, Date.now())
      break
    case 'visit':
      if (!Number.isInteger(value)) return
      result = visit(source, company, Date.now(), value)
      break
    case 'offer': {
      if (!snacks.includes(value)) return
      const pet = pets.at(screen.getCursorScreenPoint())
      if (!pet) return '没接住，拖到伙伴身上再松开。'
      company.interact(pet, 'feed', value, Date.now())
      result = pet.life.prefs.name + ' 接住了！'
      break
    }
    case 'careNow': {
      if (pets.hidden) visible(true)
      const scene = typeof value === 'string' && value ? value : undefined
      const entry = await triggerCare({ actor: source, scene, manual: true })
      return entry
    }
    case 'careAck': {
      const ack = care?.acknowledge(typeof value === 'number' ? value : undefined)
      if (!ack) return ''
      const who =
        company.actors.find((a) => a.life.prefs.name === ack.entry.name) || source
      who.life.prefs.nap = false
      who.life.prefs.bond++
      who.life.show(ack.reply.action, ack.reply.text, Date.now(), 4500)
      who.life.reaction.hearts = true
      company.awardStamp('care', who, '心光收藏', '收下了一份来自桌角的暖心小叮嘱。', 'emo_self_hug', Date.now())
      later()
      return ack.reply.text
    }
    case 'careSaveJournal': {
      const item = care?.latest
      if (!item) return '还没有暖心便签可保存。'
      const who = company.actors.find((a) => a.life.prefs.name === item.name) || source
      const line = item.echo ? item.text + '（' + item.echo.name + '：' + item.echo.text + '）' : item.text
      company.journal.add(Date.now(), [who], item.title, line, item.action)
      later()
      return '已收进生活日记，可去日记里点星收藏。'
    }
    case 'llmSave': {
      try {
        const view = llmStore.save(value || {})
        refresh(true)
        return { ok: true, llm: view, detail: '配置已安全保存到本机（不会随存档导出）。' }
      } catch (error) {
        return { ok: false, detail: error.message }
      }
    }
    case 'llmTest': {
      try {
        const reply = await care.testConnection(source.life.prefs.persona || 'clawd', p.owner)
        return { ok: true, detail: '连接成功！试答：「' + reply + '」' }
      } catch (error) {
        return { ok: false, detail: '连接失败（已保留内置暖心库回退）：' + error.message }
      }
    }
    case 'chat': {
      if (pets.hidden) visible(true)
      const now = Date.now()
      const localReply = company.interact(source, 'chat', value, now)
      if (llmStore?.config?.enabled && llmStore.config.baseUrl && llmStore.config.model) {
        try {
          const entry = await care.generate({
            persona: source.life.prefs.persona || 'clawd',
            name: source.life.prefs.name,
            owner: p.owner,
            now,
            userMessage: value,
          })
          if (entry.source === 'llm') {
            source.life.showCare(source.life.reaction?.id || entry.action, entry.text, Date.now(), '暖心回复')
            result = entry.text
          } else result = localReply
        } catch {
          result = localReply
        }
      } else {
        result = localReply
      }
      break
    }
    case 'invite':
    case 'tap':
    case 'feed':
    case 'music':
    case 'surprise':
    case 'play':
    case 'nap':
    case 'land':
    case 'focus':
      if (name === 'focus' && ![0, 1, 15, 25, 45].includes(value)) return
      if (pets.hidden) visible(true)
      result = company.interact(name === 'focus' ? lead : source, name, value, Date.now())
      if (name === 'tap' && result?.ackedCare) care?.acknowledge()
      break
    default:
      return
  }
  refresh(true)
  later()
  return result
}
async function start() {
  let saved = {}
  if (fs.existsSync(file)) {
    try {
      saved = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch {
      fs.copyFileSync(file, file + '.' + Date.now() + '.bak')
      dialog.showErrorBox('裹着心的光', '存档读取失败，原文件已备份。')
    }
  }
  monitors()
  const areaFor = (pos) => {
    const d = pos
      ? screen.getDisplayNearestPoint({ x: Math.round(pos.cx), y: Math.round(pos.bottom - 1) })
      : screen.getPrimaryDisplay()
    return { ...d.workArea, id: String(d.id) }
  }
  if (saved.initial && saved.initial !== 'last') saved.mode = saved.initial
  saved.paused = false
  login = loginSetting()
  llmStore = new LlmConfigStore(path.join(data, 'llm.json'), safeStorage)
  care = new CareEngine(llmStore)
  company = new Company(catalog, saved, areaFor, Date.now())
  nativeTheme.on('updated', () => refresh(true))
  const p = company.prefs
  company.neighbour = (area) => {
    const d = displays.find(
      (d) =>
        d.id !== area.id &&
        (Math.abs(area.x + area.width - d.x) < 8 || Math.abs(d.x + d.width - area.x) < 8) &&
        d.y < area.y + area.height &&
        d.y + d.height > area.y &&
        !p.rooms[d.id]?.some((o) => o.kind === 'zone'),
    )
    if (d) return company.areaAt({ cx: d.x + d.width / 2, bottom: d.y + d.height })
  }
  if (p.shortcuts) p.shortcuts = shortcuts(true, action, () => visible(pets.hidden))
  if (process.platform === 'win32') {
    try {
      readWindow = windowReader(screen)
    } catch (err) {
      console.warn('窗口感知不可用，保留桌面重力', err.message)
    }
    inputProbe = new InputProbe(screen)
  }
  claude = integration(
    data,
    process.execPath,
    (sid, state, meta) => {
      const now = Date.now()
      const who = company.signal(sid, state, now, meta)
      if (state === 'subagent_start' && p.claudeMinis !== false) {
        minis.spawn(meta.subagent || sid + ':' + now, who || active(), now)
      } else if (state === 'subagent_stop') {
        minis.dismiss(meta.subagent || sid, now)
      } else if (state === 'end') {
        minis.clear(now)
      }
      if (
        state === 'permission' &&
        !p.quiet &&
        process.platform === 'win32' &&
        now - lastPermBalloon >= 15000
      ) {
        lastPermBalloon = now
        tray?.displayBalloon({
          title: 'Claude Code 等你确认',
          content: '桌宠提醒：有一个操作正在等你批准哦。',
          silent: true,
        })
      }
      refresh()
    },
    {
      allowInteractivePermission: () => company?.prefs?.claudePermBubble !== false,
      onPermission: (req) => {
        permWin.push(req)
        refresh(true)
      },
      onPermissionGone: (id) => {
        permWin.remove(id)
        refresh(true)
      },
    },
  )
  const hookInfo = claude.status()
  if (hookInfo.global || hookInfo.partial) {
    try {
      claude.enableGlobal()
      p.linked = true
    } catch (err) {
      console.warn('Claude 全局钩子自愈跳过', err.message)
      if (p.linked) claude.enable()
    }
  } else if (p.linked) claude.enable()
  ipcMain.handle('action', (event, name, value) => {
    if (name === 'gifInk') {
      const actor = pets.actorFor(event.sender)
      if (!actor || pets.entries.get(actor)?.gifKey !== value.key) return
      const info = gifs.info(value.key)
      const ink = value.ink
      if (
        !info ||
        info.ink ||
        !Array.isArray(ink) ||
        ink.length !== 4 ||
        !ink.every((n) => Number.isFinite(n) && n >= 0 && n <= 1) ||
        ink[0] >= ink[2] ||
        ink[1] >= ink[3]
      )
        return
      info.ink = ink
      for (const [a, entry] of pets.entries)
        if (entry.gifKey === value.key)
          pets.render(
            a,
            runtimePrefs(company.prefs),
            true,
            company.presence.parked,
            company.presence.calm,
            resolveTheme(company.prefs.theme, Date.now(), nativeTheme.shouldUseDarkColors) === 'dark',
          )
      return
    }
    if (name === 'gif') return event.sender === panel?.webContents ? changeGif(value) : undefined
    if (name === 'gifPack') return event.sender === panel?.webContents ? applyGifPack(value) : undefined
    if (name === 'gifPreview') {
      if (event.sender !== panel?.webContents || !Object.hasOwn(gifSlots, value.slot)) return
      const key = gifs.available(active().life.prefs.gifSet?.[value.slot])[value.index]
      return gifs.info(key)?.url
    }
    return action(name, value, pets.actorFor(event.sender))
  })
  ipcMain.on('gesture', (event, kind, grip) => {
    if (event.sender === bongo.win?.webContents) {
      bongo.gesture(kind, screen.getCursorScreenPoint())
      return
    }
    if (event.sender === toy.win?.webContents) {
      company.social.relay?.gesture(kind, screen.getCursorScreenPoint(), Date.now())
      if (kind === 'move') {
        toy.render(company.social.relay?.object, company.prefs.top, company.prefs.pass)
        return
      }
      refresh()
      return
    }
    const a = pets.actorFor(event.sender)
    if (!a || pets.hidden || company.prefs.pass) return
    company.gesture(a, kind, screen.getCursorScreenPoint(), Date.now(), grip)
    if (kind === 'move') {
      if (a.drag)
        pets.render(a, runtimePrefs(company.prefs), false, company.presence.parked, company.presence.calm)
      return
    }
    refresh(true)
    if (kind === 'end') later()
  })
  tray = new Tray(nativeImage.createFromPath(path.join(root, 'assets/32x32.png')))
  tray.setToolTip('裹着心的光 · Clawd  |  单击打开小屋')
  tray.on('click', openPanel)
  tray.on('right-click', () => menu().popup())

  onBattery = !!powerMonitor.isOnBatteryPower?.()
  powerMonitor.on?.('on-battery', () => {
    if (onBattery) return
    onBattery = true
    if (!powerSuspended) refresh(true)
  })
  powerMonitor.on?.('on-ac', () => {
    if (!onBattery) return
    onBattery = false
    if (!powerSuspended) refresh(true)
  })
  powerMonitor.on?.('suspend', () => {
    powerSuspended = true
    clearTimeout(frameTimer)
    frameTimer = null
    bongo.sensor.stop({ keepStats: true })
    for (const a of company.actors) if (a.drag) company.gesture(a, 'cancel')
  })
  powerMonitor.on?.('resume', () => {
    powerSuspended = false
    const now = Date.now()
    lastTick = lastSample = lastScan = lastLook = lastIdle = now
    company.last = now
    company.surfaceAt = now
    company.scannedAt = now
    monitors()
    refresh(true)
    if (!frameTimer) frame()
  })

  for (const event of ['display-added', 'display-removed', 'display-metrics-changed'])
    screen.on(event, () => {
      monitors()
      company.layout(false, Date.now())
      refresh(true)
    })
  pets.reconcile(company.actors, p)
  frame()
  later()
  app.once('before-quit', () => {
    clearTimeout(frameTimer)
    if (p.shortcuts) shortcuts(false)
    inputProbe?.stop()
    permWin.clear()
    minis.destroyAll()
    bongo.destroy()
    claude.close()
    save()
    pets.reconcile([], p)
  })
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  // The tray still owns the application while all pet renderers are asleep.
  app.on('window-all-closed', () => {})
  app.on('second-instance', () => {
    if (company) {
      visible(true)
      openPanel()
    }
  })
  app
    .whenReady()
    .then(start)
    .catch((e) => {
      dialog.showErrorBox('Clawd', e.stack)
      app.exit(1)
    })
}
