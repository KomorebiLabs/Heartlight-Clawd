import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import { AgentTracker, bloatLevel, formatTurnDuration, LONG_TASK_MS } from '../src/agent-tracker.mjs'
import { Body } from '../src/physics.mjs'
import { windowPose } from '../src/window-motion.mjs'
import { Company } from '../src/company.mjs'
import { switches } from '../src/preferences.mjs'
import { stamps, validJournal } from '../src/journal.mjs'
import { createSnakeState, stepSnake } from '../src/arcade.mjs'

const require = createRequire(import.meta.url)
const bridge = require('../src/bridge.cjs')
const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url), 'utf8'))

const area = { id: 1, x: 0, y: 0, width: 1280, height: 720 }

test('AgentTracker 吃撑等级、70% 吐槽、/compact 瘦身与长任务播报', () => {
  const tracker = new AgentTracker()
  const t0 = new Date(2026, 5, 1, 14, 0).getTime()

  assert.equal(bloatLevel(0), 0)
  assert.equal(bloatLevel(2), 0)
  assert.ok(bloatLevel(3) > 0)
  assert.equal(bloatLevel(22), 1)
  assert.equal(formatTurnDuration(45000), '45 秒')
  assert.equal(formatTurnDuration(125000), '2 分 5 秒')

  tracker.record('s1', 'start', t0, { folder: 'Komorebi-Clawd' })
  tracker.record('s1', 'think', t0 + 1000)
  // 15 次工具 -> bloat = (15-2)/20 = 0.65，未到 0.7
  for (let i = 0; i < 15; i++) {
    const evs = tracker.record('s1', 'write', t0 + 2000 + i * 1000)
    assert.equal(evs.length, 0)
  }
  assert.equal(tracker.bloatFor(['s1'], t0 + 20000), 0.65)

  // 第 16 次工具 -> bloat = 0.7，触发一次 bloatWarn
  const warn1 = tracker.record('s1', 'run', t0 + 21000)
  assert.equal(warn1.length, 1)
  assert.equal(warn1[0].kind, 'bloatWarn')

  // 第 17 次工具不重复触发 bloatWarn
  const warn2 = tracker.record('s1', 'read', t0 + 22000)
  assert.equal(warn2.length, 0)

  // 22 秒短任务完成：不应触发长任务播报
  const shortDone = tracker.record('s1', 'done', t0 + 23000)
  assert.equal(shortDone.length, 0)

  // /compact 触发瘦身反馈并清零 bloat
  const relief = tracker.record('s1', 'compact', t0 + 24000)
  assert.deepEqual(relief, [{ kind: 'compactRelief' }])
  assert.equal(tracker.bloatFor(['s1'], t0 + 24000), 0)

  // 开启一轮耗时 >= 30s 的长任务
  tracker.record('s1', 'think', t0 + 30000)
  tracker.record('s1', 'write', t0 + 40000)
  tracker.record('s1', 'run', t0 + 50000)
  const longDone = tracker.record('s1', 'done', t0 + 30000 + LONG_TASK_MS + 5000)
  assert.equal(longDone.length, 1)
  assert.equal(longDone[0].kind, 'longDone')
  assert.equal(longDone[0].tools, 2)
  assert.match(longDone[0].summary, /Komorebi-Clawd/)
  assert.match(longDone[0].summary, /35 秒/)
  assert.match(longDone[0].summary, /2 次工具/)
})

test('bridge.project 仅在开始/结束事件透传末级目录名且保持隐私脱敏', () => {
  const start = bridge.project({
    hook_event_name: 'SessionStart',
    session_id: 'secret-id',
    cwd: 'D:\\code\\Clawd\\Komorebi-Clawd',
  })
  assert.equal(start.state, 'start')
  assert.equal(start.folder, 'Komorebi-Clawd')
  assert.equal(start.cwd, undefined)

  const pre = bridge.project({
    hook_event_name: 'PreToolUse',
    tool_name: 'Edit',
    session_id: 'secret-id',
    cwd: 'D:\\code\\Clawd\\Komorebi-Clawd',
    tool_input: { file_path: 'secret.txt' },
  })
  assert.equal(pre.state, 'write')
  assert.equal(pre.folder, undefined)
  assert.equal(pre.tool_input, undefined)
})

test('Body 向上猛甩撞天花板倒挂贴住并定时翻下', () => {
  const body = new Body({ x: 500, y: 80, width: 176, height: 176 }, area)
  let t = 1000
  body.drop(120, -1350, t)
  assert.equal(body.motion?.allowCling, true)

  let clung = false
  for (let i = 0; i < 30; i++) {
    t += 16
    const ev = body.advance(0.016, t, false)
    if (ev === 'cling') {
      clung = true
      break
    }
  }
  assert.equal(clung, true)
  assert.equal(body.motion?.type, 'cling')
  assert.equal(body.motion?.side, 'ceiling')
  assert.equal(body.b.y, area.y)

  const pose = windowPose({ body, life: { prefs: { persona: 'clawd' } } }, t)
  assert.equal(pose.clingSide, 'ceiling')
  assert.match(pose.text, /天花板/)

  // 倒挂保持在顶部，到 slideUntil 后翻落
  const stayEv = body.advance(0.016, t + 800, false)
  assert.equal(stayEv, undefined)
  assert.equal(body.b.y, area.y)

  const releaseEv = body.advance(0.016, t + 2300, false)
  assert.equal(releaseEv, 'uncling')
  assert.equal(body.motion?.type, 'air')
})

test('Body 低角度横向斜甩落地进入翻滚并减速停稳', () => {
  const body = new Body({ x: 200, y: area.height - 176 - 24, width: 176, height: 176 }, area)
  let t = 5000
  // 横向高速 + 较缓下落，触发低角度斜甩翻滚
  body.drop(920, 120, t)
  assert.equal(body.motion?.allowCling, true)

  let rolled = false
  for (let i = 0; i < 40; i++) {
    t += 16
    const ev = body.advance(0.016, t, false)
    if (ev === 'roll') {
      rolled = true
      break
    }
  }
  assert.equal(rolled, true)
  assert.equal(body.motion?.type, 'roll')

  // 滚动若干帧后产生旋转角度，最终减速停稳为 land
  t += 32
  body.advance(0.032, t, false)
  const rollPose = windowPose({ body, life: { prefs: { persona: 'sneki' } } }, t)
  assert.ok(Math.abs(rollPose.rollAngle) > 0)

  let landed = false
  for (let i = 0; i < 100; i++) {
    t += 20
    const ev = body.advance(0.02, t, false)
    if (ev === 'land') {
      landed = true
      break
    }
  }
  assert.equal(landed, true)
  assert.equal(body.motion, null)
})

test('Company 集成上下文吃撑变胖、长任务播报及设置开关生效', () => {
  assert.ok(switches.includes('contextBloat'))
  assert.ok(switches.includes('longTaskBubble'))

  const t0 = new Date(2026, 5, 1, 15, 0).getTime()
  const company = new Company(catalog, { count: 1 }, () => area, t0, () => 0.5)
  const actor = company.actors[0]

  company.signal('sess-a', 'start', t0, { folder: 'my-agent' })
  company.signal('sess-a', 'think', t0 + 1000)
  for (let i = 0; i < 16; i++) {
    company.signal('sess-a', 'write', t0 + 2000 + i * 1000)
  }
  assert.ok(actor.bloat >= 0.7)
  assert.match(actor.life.reaction?.text || '', /compact/)

  // 压缩瘦身
  company.signal('sess-a', 'compact', t0 + 20000)
  assert.equal(actor.bloat, 0)
  assert.match(actor.life.reaction?.text || '', /苗条/)

  // 长任务完成播报
  company.signal('sess-a', 'done', t0 + 42000)
  assert.match(actor.life.reaction?.text || '', /my-agent/)
  assert.equal(actor.cue?.kind, 'done')

  // 关闭 longTaskBubble 后长任务不再弹出长任务总结气泡
  company.prefs.longTaskBubble = false
  actor.life.reaction = null
  company.signal('sess-a', 'think', t0 + 50000)
  company.signal('sess-a', 'write', t0 + 60000)
  company.signal('sess-a', 'done', t0 + 95000)
  assert.equal(actor.life.reaction?.text?.includes('次工具') || false, false)

  // 验证 20 枚纪念章定义完整、真实事件触发解锁且存档校验通过
  assert.equal(Object.keys(stamps).length, 20)
  assert.ok(company.journal.data.stamps.compact)
  assert.ok(company.journal.data.stamps.vibe)
  company.interact(actor, 'chat', '你好', t0 + 96000)
  actor.life.prefs.hat = 'crown'
  company.interact(actor, 'hat', null, t0 + 97000)
  company.interact(actor, 'win', null, t0 + 98000)
  assert.ok(company.journal.data.stamps.chat)
  assert.ok(company.journal.data.stamps.hat)
  assert.ok(company.journal.data.stamps.arcade)
  assert.equal(validJournal(company.journal.data), true)

  // 验证贪吃蛇草莓甜甜圈 15 分
  const snake = createSnakeState()
  snake.mode = 'run'
  snake.food = { x: 7, y: 6, kind: 'donut' }
  const eatRes = stepSnake(snake, () => 0.5)
  assert.equal(eatRes.event, 'eat')
  assert.equal(eatRes.points, 15)
  assert.equal(snake.score, 15)
})
