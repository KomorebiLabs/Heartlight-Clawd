import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import {
  GLOBAL_EVENTS,
  findNodeBinary,
  buildHookSpec,
  deployBridge,
  installGlobalHooks,
  uninstallGlobalHooks,
  inspectGlobalHooks,
} from './claude-installer.mjs'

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

export function integration(data, exe, onEvent, options = {}) {
  const windows = (options.platform || process.platform) === 'win32'
  const tag = createHash('sha256').update(data).digest('hex').slice(0, 16)
  const pipe = windows ? '\\\\.\\pipe\\komorebi-clawd-' + tag : path.join(data, 'activity.sock')
  const hook = command(exe, bridge, pipe, windows)
  const file = path.join(data, 'claude-session.json')
  const launch = "claude --settings '" + file.replaceAll("'", windows ? "''" : "'\\''") + "'"
  let server
  let lastSignalAt = 0
  let nextPermId = 1
  const pendingPerms = new Map()

  function decidePermission(id, behavior = 'pass') {
    const entry = pendingPerms.get(id)
    if (!entry) return false
    pendingPerms.delete(id)
    clearTimeout(entry.timer)
    let line = '\n'
    if (behavior === 'allow') {
      line =
        JSON.stringify({
          hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } },
        }) + '\n'
    } else if (behavior === 'deny') {
      line =
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PermissionRequest',
            decision: { behavior: 'deny', message: 'Denied from Komorebi Clawd desktop pet.' },
          },
        }) + '\n'
    }
    try {
      if (!entry.socket.destroyed) entry.socket.end(line)
    } catch {
      // Ignore already-closed pipe.
    }
    options.onPermissionGone?.(id)
    return true
  }

  function clearPermissions(sessionFilter = null) {
    for (const [id, entry] of [...pendingPerms]) {
      if (sessionFilter && entry.session !== sessionFilter) continue
      decidePermission(id, 'pass')
    }
  }

  function listen() {
    if (server) return
    if (!windows) fs.rmSync(pipe, { force: true })
    server = net.createServer((socket) => {
      let raw = ''
      let handled = false
      socket.setTimeout(1800, () => {
        if (!handled) socket.destroy()
      })
      socket.on('error', () => socket.destroy())
      const processLine = (text) => {
        if (handled) return
        handled = true
        let msg
        try {
          msg = JSON.parse(text.trim())
        } catch {
          socket.destroy()
          return
        }
        if (!/^[a-f0-9]{16}$/.test(msg?.session) || typeof msg.state !== 'string') {
          socket.destroy()
          return
        }
        lastSignalAt = Date.now()
        const meta = {}
        if (/^[a-f0-9]{16}$/.test(msg.subagent)) meta.subagent = msg.subagent
        if (msg.client === 'app') meta.client = 'app'
        if (typeof msg.folder === 'string' && msg.folder.trim()) meta.folder = msg.folder.trim().slice(0, 40)

        if (msg.ask === true && msg.state === 'permission') {
          onEvent(msg.session, 'permission', meta)
          const enabled = options.allowInteractivePermission ? !!options.allowInteractivePermission() : true
          if (!enabled || !options.onPermission) {
            socket.end('\n')
            return
          }
          socket.setTimeout(0)
          const id = nextPermId++
          const timer = setTimeout(() => decidePermission(id, 'pass'), 285000)
          timer.unref?.()
          pendingPerms.set(id, { socket, session: msg.session, timer })
          socket.once('close', () => {
            if (pendingPerms.delete(id)) {
              clearTimeout(timer)
              options.onPermissionGone?.(id)
            }
          })
          options.onPermission({
            id,
            session: msg.session,
            toolName: typeof msg.toolName === 'string' ? msg.toolName.slice(0, 48) : '工具调用',
            toolDetail: typeof msg.toolDetail === 'string' ? msg.toolDetail.slice(0, 220) : '',
            folder: typeof msg.folder === 'string' ? msg.folder.slice(0, 48) : '',
            client: meta.client || 'cli',
          })
          return
        }

        if (msg.state !== 'permission') clearPermissions(msg.session)
        onEvent(msg.session, msg.state, meta)
        socket.end()
      }
      socket.on('data', (chunk) => {
        raw += chunk
        if (raw.length > 2048) {
          socket.destroy()
          return
        }
        const idx = raw.indexOf('\n')
        if (idx >= 0) processLine(raw.slice(0, idx))
      })
      socket.on('end', () => {
        if (!handled && raw.trim()) processLine(raw)
      })
    })
    server.on('error', (error) => {
      console.warn('Claude 本地管道监听异常', error.message)
    })
    server.listen(pipe)
  }

  function globalHookSpec(interactive = false) {
    const deployed = deployBridge(bridge, data)
    const nodeBin = options.nodeBin !== undefined ? options.nodeBin : findNodeBinary(options)
    return buildHookSpec({ exe, nodeBin, script: deployed, pipe, platform: options.platform, interactive })
  }

  function enable() {
    fs.writeFileSync(file, JSON.stringify(sessionConfig(hook), null, 2) + '\n', { mode: 0o600 })
    listen()
    return launch
  }

  function enableGlobal() {
    listen()
    const spec = globalHookSpec(false)
    const permissionSpec = globalHookSpec(true)
    return installGlobalHooks(spec, { ...options, permissionSpec })
  }

  function disable() {
    clearPermissions()
    server?.close()
    server = null
    fs.rmSync(file, { force: true })
  }

  function disableGlobal() {
    const res = uninstallGlobalHooks(options)
    disable()
    return res
  }

  function status() {
    const globalInfo = inspectGlobalHooks(options)
    return {
      listening: !!server,
      global: globalInfo.installed,
      partial: globalInfo.partial,
      events: globalInfo.events.length,
      total: GLOBAL_EVENTS.length,
      settingsPath: globalInfo.settingsPath,
      lastSignalAt,
    }
  }

  // Real end-to-end self-test through the deployed bridge script and local pipe.
  function selfTest() {
    listen()
    const spec = globalHookSpec()
    const payload = JSON.stringify({
      session_id: 'komorebi-self-test',
      hook_event_name: 'SessionStart',
    })
    return new Promise((resolve) => {
      const before = lastSignalAt
      const done = (ok, detail) => resolve({ ok, detail })
      const runner = spec.args
        ? [spec.command, spec.args]
        : windows
          ? ['powershell.exe', ['-NoProfile', '-Command', spec.command]]
          : ['sh', ['-c', spec.command]]
      const child = execFile(runner[0], runner[1], { timeout: 4500 }, (err) => {
        if (err) return done(false, '桥接脚本执行失败：' + err.message)
        setTimeout(() => {
          if (lastSignalAt > before) done(true, '连通正常！已通过真实管道收到 Claude 信号。')
          else done(false, '未收到管道回执，请检查本地安全软件或重启桌宠。')
        }, 120)
      })
      child.stdin.end(payload)
    })
  }

  return {
    enable,
    enableGlobal,
    disable,
    disableGlobal,
    decidePermission,
    clearPermissions,
    pendingCount: () => pendingPerms.size,
    status,
    selfTest,
    pipe,
    file,
    close: () => {
      clearPermissions()
      server?.close()
    },
  }
}
