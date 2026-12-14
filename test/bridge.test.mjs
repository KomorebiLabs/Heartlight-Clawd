import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { integration, command, sessionConfig } from '../src/claude.mjs'
import bridge from '../src/bridge.cjs'

test('Claude signals contain no raw session identifier or tool content', () => {
  const msg = bridge.project({
    session_id: 'private',
    hook_event_name: 'PreToolUse',
    tool_name: 'Write',
    tool_input: { content: 'private' },
  })
  assert.equal(msg.state, 'write')
  assert.equal(JSON.stringify(msg).includes('private'), false)
  assert.equal(bridge.project({ hook_event_name: 'Stop' }).state, 'done')
  assert.equal(bridge.project({ hook_event_name: 'Unknown' }), null)
})
test('PowerShell escaping and scope of event subscription', () => {
  const h = command("C:\\My Pet's\\Clawd.exe", 'C:\\中文\\bridge.cjs', 'pipe', true)
  assert.match(h.command, /Pet''s/)
  assert.equal(h.shell, 'powershell')
  const config = sessionConfig(h)
  assert.equal(Object.keys(config.hooks).length, 7)
  assert.equal(config.hooks.PermissionRequest, undefined)
})
test('isolated settings, real child stdin and local pipe, disabling removes only private settings', async (t) => {
  const dir = fs.mkdtempSync(fileURLToPath(new URL('./tmp-', import.meta.url)))
  const file = path.join(dir, 'claude-session.json')
  const unrelated = path.join(dir, 'settings.json')
  fs.writeFileSync(unrelated, 'unchanged')
  const messages = []
  const link = integration(dir, process.execPath, (session, state) => messages.push({ session, state }))
  t.after(() => {
    link.close()
    fs.rmSync(dir, { recursive: true, force: true })
  })
  assert.equal(fs.existsSync(file), false)
  const launch = link.enable()
  assert.ok(launch.startsWith('claude --settings '))
  assert.ok(launch.includes(file))
  assert.equal(link.enable(), launch)
  const settings = JSON.parse(fs.readFileSync(file))
  const hook = settings.hooks.PreToolUse[0].hooks[0]
  const input = { session_id: 'mock-01', hook_event_name: 'PreToolUse', tool_name: 'Bash' }
  await new Promise((resolve, reject) => {
    const [program, params] =
      process.platform === 'win32'
        ? ['powershell.exe', ['-NoProfile', '-Command', hook.command]]
        : ['sh', ['-c', hook.command]]
    const child = execFile(program, params, (err) => (err ? reject(err) : resolve()))
    child.stdin.end(JSON.stringify(input))
  })
  assert.deepEqual(messages, [bridge.project(input)])
  link.disable()
  assert.equal(fs.existsSync(file), false)
  assert.equal(fs.readFileSync(unrelated, 'utf8'), 'unchanged')
})
