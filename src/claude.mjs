import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const events = [
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'Stop',
  'Notification',
  'SessionEnd',
]
const bridge = fileURLToPath(new URL('bridge.cjs', import.meta.url))

export function command(exe, script, pipe, windows) {
  const quote = (s) => "'" + s.replaceAll("'", windows ? "''" : "'\\''") + "'"
  const prefix = windows ? "$env:ELECTRON_RUN_AS_NODE='1'; & " : 'ELECTRON_RUN_AS_NODE=1 '
  return {
    type: 'command',
    ...(windows ? { shell: 'powershell' } : {}),
    command: prefix + [exe, script, pipe].map(quote).join(' '),
    async: true,
    timeout: 5,
  }
}
// Separate --settings file. No user or project Claude configuration is opened.
export function sessionConfig(hook) {
  return { hooks: Object.fromEntries(events.map((name) => [name, [{ matcher: '', hooks: [hook] }]])) }
}

export function integration(data, exe, onEvent) {
  const windows = process.platform === 'win32'
  const tag = createHash('sha256').update(data).digest('hex').slice(0, 16)
  const pipe = windows ? '\\\\.\\pipe\\komorebi-clawd-' + tag : path.join(data, 'activity.sock')
  const hook = command(exe, bridge, pipe, windows)
  const file = path.join(data, 'claude-session.json')
  const launch = "claude --settings '" + file.replaceAll("'", windows ? "''" : "'\\''") + "'"
  let server
  function listen() {
    if (server) return
    if (!windows) fs.rmSync(pipe, { force: true })
    server = net.createServer((socket) => {
      let data = ''
      socket.setTimeout(1800, () => socket.destroy())
      socket.on('error', () => socket.destroy())
      socket.on('data', (chunk) => {
        data += chunk
        if (data.length > 256) socket.destroy()
      })
      socket.on('end', () => {
        let msg
        try {
          msg = JSON.parse(data)
        } catch {
          return
        }
        if (/^[a-f0-9]{16}$/.test(msg?.session)) onEvent(msg.session, msg.state)
      })
    })
    server.listen(pipe)
  }
  function enable() {
    fs.writeFileSync(file, JSON.stringify(sessionConfig(hook), null, 2) + '\n', { mode: 0o600 })
    listen()
    return launch
  }
  function disable() {
    server?.close()
    server = null
    fs.rmSync(file, { force: true })
  }
  return { enable, disable, file, close: () => server?.close() }
}
