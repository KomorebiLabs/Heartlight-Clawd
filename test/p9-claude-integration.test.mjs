import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Company } from '../src/company.mjs'
import { integration } from '../src/claude.mjs'
import {
  GLOBAL_EVENTS,
  buildHookSpec,
  installGlobalHooks,
  uninstallGlobalHooks,
  inspectGlobalHooks,
} from '../src/claude-installer.mjs'
import bridge from '../src/bridge.cjs'

const catalog = JSON.parse(fs.readFileSync(new URL('../assets/catalog.json', import.meta.url)))
const area = { id: 'main', x: 0, y: 0, width: 1440, height: 900 }
const baseTime = new Date(2026, 5, 10, 15, 0, 0).getTime()

test('bridge.project maps full Claude Code App & CLI lifecycle without leaking sensitive data', () => {
  assert.equal(bridge.project({ session_id: 's1', hook_event_name: 'SessionStart' }).state, 'start')
  assert.equal(bridge.project({ session_id: 's1', hook_event_name: 'PermissionRequest' }).state, 'permission')
  assert.equal(bridge.project({ session_id: 's1', hook_event_name: 'Elicitation' }).state, 'permission')
  assert.equal(bridge.project({ session_id: 's1', hook_event_name: 'PreCompact' }).state, 'compact')
  assert.equal(bridge.project({ session_id: 's1', hook_event_name: 'TaskCompleted' }).state, 'done')
  assert.equal(
    bridge.project({ session_id: 's1', hook_event_name: 'StopFailure', error_type: 'rate_limit' }).state,
    'limit',
  )
  assert.equal(
    bridge.project({ session_id: 's1', hook_event_name: 'StopFailure', error_type: 'server_error' }).state,
    'error',
  )
  assert.equal(
    bridge.project({ session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'EnterPlanMode' }).state,
    'plan',
  )
  assert.equal(
    bridge.project({ session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'TodoWrite' }).state,
    'todo',
  )
  assert.equal(
    bridge.project({ session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'Agent' }).state,
    'subagent',
  )

  const sub = bridge.project(
    {
      session_id: 'secret-main',
      agent_id: 'secret-sub-99',
      hook_event_name: 'SubagentStart',
      prompt: 'do not leak',
    },
    { CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' },
  )
  assert.equal(sub.state, 'subagent_start')
  assert.equal(sub.client, 'app')
  assert.match(sub.session, /^[a-f0-9]{16}$/)
  assert.match(sub.subagent, /^[a-f0-9]{16}$/)
  assert.equal(JSON.stringify(sub).includes('secret'), false)
})

test('global hook installer handles UTF-8 BOM, preserves user hooks, stays idempotent and uninstalls cleanly', (t) => {
  const dir = fs.mkdtempSync(fileURLToPath(new URL('./tmp-claude-', import.meta.url)))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const settingsPath = path.join(dir, 'settings.json')
  const original = {
    theme: 'dark',
    hooks: {
      PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo user-hook' }] }],
      PostToolUse: [{ matcher: '', hooks: [{ type: 'command', command: 'echo user-post' }] }],
    },
  }
  // Write with UTF-8 BOM just like Windows editors / Claude Desktop configs.
  fs.writeFileSync(settingsPath, '\uFEFF' + JSON.stringify(original, null, 2), 'utf8')

  const execSpec = buildHookSpec({
    exe: 'C:\\Clawd\\Clawd.exe',
    nodeBin: 'C:\\nvm4w\\nodejs\\node.exe',
    script: 'C:\\Data\\hooks\\komorebi-bridge.cjs',
    pipe: '\\\\.\\pipe\\komorebi-clawd-test',
    platform: 'win32',
  })
  assert.equal(execSpec.command, 'C:\\nvm4w\\nodejs\\node.exe')
  assert.equal(execSpec.args.length, 2)
  assert.equal(execSpec.async, true)

  const psSpec = buildHookSpec({
    exe: "C:\\My App's\\Clawd.exe",
    nodeBin: null,
    script: 'C:\\Data\\hooks\\komorebi-bridge.cjs',
    pipe: '\\\\.\\pipe\\komorebi-clawd-test',
    platform: 'win32',
  })
  assert.equal(psSpec.shell, 'powershell')
  assert.match(psSpec.command, /ELECTRON_RUN_AS_NODE='1'/)

  const res1 = installGlobalHooks(execSpec, { settingsPath })
  assert.equal(res1.count, GLOBAL_EVENTS.length)
  assert.equal(res1.mode, 'exec')
  assert.equal(fs.existsSync(settingsPath + '.komorebi.bak'), true)

  // Re-installing is idempotent and must not duplicate managed entries.
  installGlobalHooks(execSpec, { settingsPath })
  const inspected = inspectGlobalHooks({ settingsPath })
  assert.equal(inspected.installed, true)
  assert.equal(inspected.events.length, GLOBAL_EVENTS.length)

  const afterInstall = JSON.parse(fs.readFileSync(settingsPath, 'utf8'))
  assert.equal(afterInstall.theme, 'dark')
  assert.equal(afterInstall.hooks.PreToolUse.length, 2)
  assert.equal(afterInstall.hooks.PreToolUse[0].hooks[0].command, 'echo user-hook')
  assert.equal(afterInstall.hooks.WorktreeCreate, undefined)

  const removed = uninstallGlobalHooks({ settingsPath })
  assert.equal(removed.removed, GLOBAL_EVENTS.length)
  assert.equal(inspectGlobalHooks({ settingsPath }).installed, false)

  const afterUninstall = JSON.parse(fs.readFileSync(settingsPath, 'utf8'))
  assert.deepEqual(afterUninstall, original)
})

test('subagent events recruit a second pet in parallel, permission takes top priority, and active coding blocks away party', () => {
  const c = new Company(
    catalog,
    { count: 2, mode: 'auto', autoSleep: false, roam: false, fullQuiet: false },
    () => area,
    baseTime,
  )
  for (const m of c.actors) m.life.reaction = null
  const [a, b] = c.actors

  c.signal('sess-1', 'start', baseTime + 100)
  c.tick(baseTime + 200)
  assert.equal(a.view.id, 'code_hello')

  c.signal('sess-1', 'subagent_start', baseTime + 300, { subagent: 'sub-a' })
  c.tick(baseTime + 400)
  assert.equal(a.view.id, 'code_subagents')
  assert.equal(b.view.id, 'dev_bug_hunt')
  assert.equal(c.hasActiveCodingSession, true)

  // Permission request outranks error and active tool work.
  c.signal('sess-1', 'error', baseTime + 500)
  c.signal('sess-1', 'permission', baseTime + 550)
  c.tick(baseTime + 600)
  assert.equal(a.view.id, 'dev_sudo')

  // Subagent finishes and hands off cleanly.
  c.signal('sess-1', 'subagent_stop', baseTime + 700, { subagent: 'sub-a' })
  c.tick(baseTime + 800)
  assert.equal(b.life.sessions.size, 0)
  assert.equal(b.view.id, 'code_lgtm')

  // While a coding session is active, system idle (away) must not hijack the group into a dance party.
  c.presence.sample(baseTime + 900, 600, 3)
  c.partyAt = baseTime + 900
  c.tick(baseTime + 1000)
  assert.ok(!c.social.pair)

  // Completing a 5+ minute session records a pair-programming journal entry.
  c.signal('sess-1', 'done', baseTime + 6 * 60000)
  assert.ok(c.journal.data.pages[0]?.items.some((i) => i.title === '并肩编程'))

  // Ending the session waves goodbye.
  c.signal('sess-1', 'end', baseTime + 6 * 60000 + 500)
  assert.equal(a.life.sessions.size, 0)
  assert.equal(a.life.reaction?.id, 'code_bye')
})

test('real end-to-end global hook selfTest delivers a signal over the local pipe', async (t) => {
  const dir = fs.mkdtempSync(fileURLToPath(new URL('./tmp-pipe-', import.meta.url)))
  const settingsPath = path.join(dir, 'settings.json')
  const received = []
  const link = integration(
    dir,
    process.execPath,
    (session, state, meta) => received.push({ session, state, meta }),
    { settingsPath, nodeBin: process.execPath },
  )
  t.after(() => {
    link.disableGlobal()
    fs.rmSync(dir, { recursive: true, force: true })
  })

  const installed = link.enableGlobal()
  assert.equal(installed.count, GLOBAL_EVENTS.length)
  assert.equal(link.status().global, true)

  const check = await link.selfTest()
  assert.equal(check.ok, true, check.detail)
  assert.equal(received.length, 1)
  assert.equal(received[0].state, 'start')
  assert.match(received[0].session, /^[a-f0-9]{16}$/)
})
