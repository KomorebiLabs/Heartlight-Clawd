import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Body } from '../src/physics.mjs'
import { Company } from '../src/company.mjs'
import { followLedge, windowPose } from '../src/window-motion.mjs'
import { integration } from '../src/claude.mjs'
import { buildHookSpec, installGlobalHooks } from '../src/claude-installer.mjs'
import { CareEngine } from '../src/care.mjs'
import { MiniSubagentWindows } from '../src/mini-windows.mjs'
import { inputLedgeFor, matchesInputMode } from '../src/input-probe.mjs'
import { gifBox } from '../src/pet-windows.mjs'
import { windowTrackInterval } from '../src/preferences.mjs'
import { pointer } from '../src/pointer.mjs'
import bridge from '../src/bridge.cjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'assets/catalog.json'), 'utf8'))
const area = { id: 'm1', x: 0, y: 0, width: 1280, height: 760 }

test('high-speed throw sticks to screen wall (wall-cling) then slides and pops off', () => {
  const b = new Body({ x: 1020, y: 260, width: 140, height: 176 }, area)
  const t0 = 10000
  b.drop(1150, -40, t0)
  assert.equal(b.motion.allowCling, true)
  let ev = null
  let now = t0
  for (let i = 0; i < 40; i++) {
    now += 16
    ev = b.advance(0.016, now, false)
    if (ev === 'cling') break
  }
  assert.equal(ev, 'cling')
  assert.equal(b.motion.type, 'cling')
  assert.equal(b.motion.side, 'right')

  const fakeActor = { body: b, life: { prefs: { persona: 'clawd' } } }
  const pose = windowPose(fakeActor, now + 200)
  assert.equal(pose.clingSide, 'right')

  // Holds during holdUntil, then slides, then pops off at slideUntil
  const yBefore = b.b.y
  b.advance(0.05, now + 1800, false)
  assert.ok(b.b.y > yBefore, 'should begin sliding down after holdUntil')
  const pop = b.advance(0.016, now + 2400, false)
  assert.equal(pop, 'uncling')
  assert.equal(b.motion.type, 'air')
  assert.ok(b.motion.vx < 0, 'should kick inward from right wall')
})

test('high-speed landings distinguish hero landing and splat faceplant', () => {
  const t = Date.UTC(2026, 5, 1, 14, 0)
  const c = new Company(catalog, { count: 1, gravity: true, mode: 'free' }, () => area, t)
  const a = c.actors[0]
  a.life.reaction = null

  // Hero landing tier (impact ~950)
  a.body.b.y = a.body.floor - 10
  a.body.fall(0, 950)
  a.toss = 'emo_relieved'
  a.peakImpact = 960
  for (let i = 1; i <= 40 && a.toss; i++) c.tick(t + i * 16)
  assert.equal(a.life.reaction.landingFx, 'hero')

  // Splat faceplant tier (impact ~1450)
  a.body.b.y = a.body.floor - 10
  a.body.fall(0, 1450)
  a.toss = 'emo_dizzy'
  a.peakImpact = 1480
  for (let i = 41; i <= 120 && a.toss; i++) c.tick(t + i * 16)
  assert.equal(a.life.reaction.landingFx, 'splat')
})

test('window sudden stop flings perched pet forward by inertia', () => {
  const t = Date.UTC(2026, 5, 1, 14, 0)
  const c = new Company(catalog, { count: 1, gravity: true, mode: 'play', perch: true }, () => area, t)
  c.tick(t)
  const a = c.actors[0]
  a.life.reaction = null
  const mkLedge = (x) => ({
    id: 'win1',
    kind: 'roof',
    min: x,
    max: x + 420,
    y: 300,
    rect: { id: 'win1', x, y: 300, width: 500, height: 320 },
  })
  const l0 = mkLedge(100)
  a.body.support = l0
  a.body.b.x = 220
  a.body.b.y = 300
  a.perchedAt = t - 2000

  // Frame 1: fast drag at ~650 px/s (below 900 immediate fling, high enough for sudden stop)
  const l1 = mkLedge(165)
  a.ledges = [l1]
  followLedge(c, a, t + 100, t, () => null)
  assert.equal(a.body.motion, null, 'steady 650 px/s drag keeps pet gripping')

  // Frame 2: abrupt stop (moved only 2px in 100ms)
  const l2 = mkLedge(167)
  a.ledges = [l2]
  followLedge(c, a, t + 200, t + 100, () => null)
  assert.equal(a.body.motion?.type, 'air', 'abrupt stop should fling pet off by inertia')
  assert.equal(a.body.motion.panic, true)
  assert.ok(a.body.motion.vx > 200, 'pet carries forward momentum')
})

test('real bidirectional Claude PermissionRequest pipe returns allow/deny JSON and respects toggle', async (t) => {
  const dir = fs.mkdtempSync(fileURLToPath(new URL('./tmp-perm-', import.meta.url)))
  const settingsPath = path.join(dir, 'settings.json')
  let allowBubble = true
  const received = []
  const link = integration(dir, process.execPath, () => {}, {
    settingsPath,
    nodeBin: process.execPath,
    allowInteractivePermission: () => allowBubble,
    onPermission: (req) => {
      received.push(req)
      setTimeout(() => link.decidePermission(req.id, req.toolName === 'Bash' ? 'allow' : 'deny'), 40)
    },
  })
  t.after(() => {
    link.close()
    fs.rmSync(dir, { recursive: true, force: true })
  })
  link.enableGlobal()

  // Verify PermissionRequest is installed as synchronous interactive while others remain async
  const cfg = JSON.parse(fs.readFileSync(settingsPath, 'utf8'))
  assert.equal(cfg.hooks.PermissionRequest[0].hooks[0].async, false)
  assert.ok(cfg.hooks.PermissionRequest[0].hooks[0].args.includes('--interactive'))
  assert.equal(cfg.hooks.PreToolUse[0].hooks[0].async, true)

  const bridgeScript = path.join(root, 'src/bridge.cjs')
  const runHook = (payload) =>
    new Promise((resolve, reject) => {
      const child = execFile(process.execPath, [bridgeScript, link.pipe, '--interactive'], (err, stdout) => {
        if (err) reject(err)
        else resolve(stdout.trim())
      })
      child.stdin.end(JSON.stringify(payload))
    })

  // 1. Allow Bash
  const out1 = await runHook({
    session_id: 'secret-sess',
    hook_event_name: 'PermissionRequest',
    tool_name: 'Bash',
    tool_input: { command: 'npm test', content: 'DO_NOT_LEAK' },
    cwd: 'D:\\code\\Clawd\\Komorebi-Clawd',
  })
  assert.equal(received[0].toolName, 'Bash')
  assert.equal(received[0].toolDetail, 'npm test')
  assert.equal(received[0].folder, 'Komorebi-Clawd')
  const parsed1 = JSON.parse(out1)
  assert.equal(parsed1.hookSpecificOutput.decision.behavior, 'allow')

  // 2. Deny Edit
  const out2 = await runHook({
    session_id: 'secret-sess',
    hook_event_name: 'PermissionRequest',
    tool_name: 'Edit',
    tool_input: { file_path: 'src/app.mjs', new_string: 'SECRET_BODY' },
    cwd: 'D:\\code\\Clawd\\Komorebi-Clawd',
  })
  const parsed2 = JSON.parse(out2)
  assert.equal(parsed2.hookSpecificOutput.decision.behavior, 'deny')
  assert.equal(JSON.stringify(received[1]).includes('SECRET_BODY'), false)

  // 3. Toggle off -> immediately hands back to terminal with empty stdout
  allowBubble = false
  const out3 = await runHook({
    session_id: 'secret-sess',
    hook_event_name: 'PermissionRequest',
    tool_name: 'Bash',
    tool_input: { command: 'echo hi' },
  })
  assert.equal(out3, '')

  // Verify projectPermission strips raw content fields
  const p = bridge.projectPermission({
    session_id: 'abc',
    hook_event_name: 'PermissionRequest',
    tool_name: 'CustomTool',
    tool_input: { content: 'secret-code', summary: 'safe-summary' },
  })
  assert.equal(p.toolDetail, 'safe-summary')
})

test('CareEngine.dueSchedule handles hourly chimes, quiet hours, and idle-resetting rest reminders', () => {
  const boot = new Date(2026, 5, 10, 10, 45, 0).getTime()
  const engine = new CareEngine(null, null, boot)
  const prefs = { chimeEnabled: true, chimeFrom: 9, chimeTo: 22, restMinutes: 45, quiet: false, focusEnd: 0 }

  // Same hour as boot -> no chime
  assert.equal(engine.dueSchedule(boot + 60000, 0, prefs, false, 'clawd'), null)

  // Cross into 11:00 -> hourly chime triggers
  const eleven = new Date(2026, 5, 10, 11, 0, 10).getTime()
  const c1 = engine.dueSchedule(eleven, 0, prefs, false, 'sneki')
  assert.equal(c1.scene, 'chime')
  assert.ok(c1.customText.includes('11:00'))

  // Same hour again -> no duplicate chime
  assert.equal(engine.dueSchedule(eleven + 30000, 0, prefs, false, 'sneki'), null)

  // Late night 23:00 -> outside 09..22 window -> silent
  const late = new Date(2026, 5, 10, 23, 0, 10).getTime()
  assert.equal(engine.dueSchedule(late, 0, prefs, false, 'clawd'), null)

  // Continuous 45 min active usage -> triggers rest reminder
  const e2 = new CareEngine(null, null, new Date(2026, 5, 10, 14, 10, 0).getTime())
  const t0 = new Date(2026, 5, 10, 14, 10, 0).getTime()
  assert.equal(e2.dueSchedule(t0, 0, prefs, false, 'clawd'), null)
  // Step every minute so rest triggers right at 45 min
  let rest = null
  for (let m = 1; m <= 48; m += 1) {
    const res = e2.dueSchedule(t0 + m * 60000, 5000, prefs, false, 'clawd')
    if (res?.scene === 'rest') {
      rest = res
      break
    }
  }
  assert.ok(rest, 'expected rest reminder at 45 min')
  assert.ok(rest.customText.includes('45'))

  // Leaving for >= 5 minutes resets active timer
  const afterBreak = t0 + 47 * 60000
  assert.equal(e2.dueSchedule(afterBreak, 6 * 60000, prefs, false, 'clawd'), null)
  assert.equal(e2.activeSince, null)
})

test('MiniSubagentWindows spawns, drops to floor, switches to working, and dismisses cleanly', () => {
  const fakeWindows = []
  const minis = new MiniSubagentWindows(() => {
    const w = {
      destroyed: false,
      visible: true,
      bounds: null,
      sent: [],
      setIgnoreMouseEvents() {},
      setAlwaysOnTop() {},
      once(ev, fn) {
        if (ev === 'ready-to-show') fn()
      },
      loadFile: () => Promise.resolve(),
      showInactive() {
        this.visible = true
      },
      hide() {
        this.visible = false
      },
      isVisible() {
        return this.visible
      },
      isDestroyed() {
        return this.destroyed
      },
      setBounds(b) {
        this.bounds = b
      },
      destroy() {
        this.destroyed = true
      },
      webContents: {
        send(ch, data) {
          w.sent.push(data)
        },
      },
    }
    fakeWindows.push(w)
    return w
  }, 'mini.html')

  const anchor = { body: { area, b: { x: 400, y: 580, width: 140, height: 176 } } }
  assert.equal(minis.spawn('sub-1', anchor, 1000), true)
  assert.equal(minis.count, 1)

  // Drop to floor
  for (let i = 1; i <= 90; i++) minis.step(0.03, 1000 + i * 30, false, true)
  assert.equal(fakeWindows[0].sent.at(-1).working, true)

  // Dismiss hops and destroys
  minis.dismiss('sub-1', 5000)
  for (let i = 1; i <= 20; i++) minis.step(0.03, 5000 + i * 30, false, true)
  assert.equal(minis.count, 0)
  assert.equal(fakeWindows[0].destroyed, true)
})

test('inputLedgeFor & matchesInputMode support Claude/coding filter and all-apps mode', () => {
  assert.equal(matchesInputMode('claude', 'claude'), true)
  assert.equal(matchesInputMode('code', 'claude'), true)
  assert.equal(matchesInputMode('notepad', 'claude'), false)
  assert.equal(matchesInputMode('notepad', 'all'), true)
  assert.equal(matchesInputMode('claude', 'off'), false)

  const b = { x: 200, y: 580, width: 140, height: 176 }
  const ledge = inputLedgeFor({ x: 300, y: 620, width: 680, height: 64, app: 'claude', winId: 'w1' }, area, b)
  assert.ok(ledge)
  assert.equal(ledge.kind, 'input')
  assert.ok(ledge.y < 620, 'pet window top should align feet to input top border')
  assert.ok(ledge.max > ledge.min)
})

test('pets jump onto focused Claude input box, rise when input grows, hop on prompt submit, and sidestep cursor', () => {
  const t = new Date(2026, 5, 1, 15, 0).getTime()
  const c = new Company(catalog, { count: 2, gravity: true, roam: true, mode: 'free', inputPerch: 'claude' }, () => area, t)
  c.tick(t)
  const [a0, a1] = c.actors
  a0.life.reaction = null
  a1.life.reaction = null

  // Focused Claude composer box near bottom of window
  c.setInputRect({ x: 320, y: 640, width: 640, height: 60, app: 'claude', winId: 'w9' }, t + 100)
  // After stability delay (>420ms), offer() launches a0 to the right edge of the input box
  c.tick(t + 700)
  assert.equal(a0.body.motion?.type, 'hop')
  assert.equal(a0.body.motion.kind, 'input')

  // Complete hop to land on input border
  for (let ms = 720; ms <= 2000; ms += 30) c.tick(t + ms)
  assert.equal(a0.body.support?.kind, 'input')
  const yBeforeGrow = a0.body.b.y

  // Multi-line typing grows input box upward -> pet smoothly rises with it
  c.setInputRect({ x: 320, y: 590, width: 640, height: 110, app: 'claude', winId: 'w9' }, t + 2100)
  assert.ok(a0.body.b.y < yBeforeGrow - 40, 'pet should rise along with taller multi-line input')

  // User submits prompt -> Claude signal 'think' causes a celebratory little hop in place
  c.signal('sess1234567890ab', 'start', t + 2200)
  c.signal('sess1234567890ab', 'think', t + 2300)
  assert.equal(a0.body.motion?.type, 'hop')
  assert.equal(a0.body.motion.duration, 340)

  // Clear session and finish hop, then test cursor sidestep above pet on input box
  c.signal('sess1234567890ab', 'end', t + 2800)
  for (let ms = 2820; ms <= 3400; ms += 30) c.tick(t + ms)
  a0.life.reaction = null
  assert.equal(a0.body.support?.kind, 'input')
  const cx = a0.body.b.x + a0.body.b.width / 2
  const cy = a0.body.b.y + 64
  pointer(c, { x: cx, y: cy }, t + 3500)
  pointer(c, { x: cx + 2, y: cy + 2 }, t + 3600)
  assert.equal(a0.body.motion?.type, 'walk', 'pet on input box should sidestep a resting cursor above it')
})

test('60 Hz window tracking locks perched window/input pets 1:1 without false fling', () => {
  assert.equal(windowTrackInterval({}, true, false, false, false), 140)
  assert.equal(windowTrackInterval({}, true, true, false, false), 28)
  assert.equal(windowTrackInterval({}, true, true, true, false), 16)
  assert.equal(windowTrackInterval({ eco: true }, true, true, true, false), 24)

  const t = new Date(2026, 5, 1, 15, 0).getTime()
  const c = new Company(catalog, { count: 1, gravity: true, roam: true, mode: 'play', inputPerch: 'claude' }, () => area, t)
  c.tick(t)
  const a = c.actors[0]
  a.life.reaction = null

  // Place host window and input box, land pet on input box
  c.surface({ id: 'w1', x: 200, y: 120, width: 800, height: 600, maximized: false }, t + 16)
  c.setInputRect({ x: 300, y: 620, width: 640, height: 60, app: 'claude', winId: 'w1' }, t + 16)
  a.body.support = a.inputLedge
  a.body.b.x = a.inputLedge.max
  a.body.b.y = a.inputLedge.y
  a.perchedAt = t

  const startX = a.body.b.x
  // Drag host window smoothly at 60 Hz (8 px / 16 ms = 500 px/s, below 900 fling threshold)
  for (let i = 1; i <= 10; i++) {
    c.surface({ id: 'w1', x: 200 + i * 8, y: 120, width: 800, height: 600, maximized: false }, t + 16 + i * 16)
  }
  assert.equal(a.body.support?.kind, 'input', 'pet remains locked to input box during 60 Hz drag')
  assert.equal(a.body.b.x - startX, 80, 'pet tracks host window 1:1 with zero lag')
})

test('gifBox aligns custom GIF visible bottom to Clawd foot baseline within 1px', () => {
  const size = 112
  const clawdFoot = Math.round(size * 0.905)
  // Simulate 02-idle.gif whose visible bottom is at 0.85 (ink[3] ~= 0.94 after 0.09 pad)
  const art = gifBox(size, 1, true, 92, [0.12, 0.08, 0.88, 0.94])
  const visibleBottom = art.top + art.height * 0.85
  assert.ok(Math.abs(visibleBottom - clawdFoot) <= 1.5, 'Sneki visible foot should align level with Clawd')
  // Unframed inner textarea gets outer-border lift; framed outer card stays exact
  const b = { x: 200, y: 580, width: 140, height: 176 }
  const inner = inputLedgeFor({ x: 300, y: 620, width: 640, height: 48, app: 'claude', winId: 'w1' }, area, b)
  const framed = inputLedgeFor({ x: 300, y: 610, width: 640, height: 68, app: 'claude', winId: 'w1', framed: true }, area, b)
  assert.equal(inner.y, framed.y, 'inner textarea lift matches outer composer frame top border')
})
