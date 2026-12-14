import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// Safe, non-blocking notification hooks shared by Claude Code CLI, Desktop App and IDE extensions.
// Never register work-performing hooks such as WorktreeCreate that require stdout output.
export const GLOBAL_EVENTS = [
  'SessionStart',
  'SessionEnd',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'PermissionRequest',
  'Notification',
  'Elicitation',
  'SubagentStart',
  'SubagentStop',
  'PreCompact',
  'PostCompact',
  'Stop',
  'StopFailure',
  'TaskCompleted',
]

export const BRIDGE_FILENAME = 'komorebi-bridge.cjs'

export function resolveClaudeHome(options = {}) {
  const env = options.env || process.env
  const fromEnv = typeof options.claudeHome === 'string' ? options.claudeHome : env.CLAUDE_CONFIG_DIR
  if (typeof fromEnv === 'string' && fromEnv.trim()) return path.resolve(fromEnv.trim())
  return path.join(options.homeDir || os.homedir(), '.claude')
}

export function resolveSettingsPath(options = {}) {
  return options.settingsPath || path.join(resolveClaudeHome(options), 'settings.json')
}

export function stripBom(text) {
  return typeof text === 'string' ? text.replace(/^\uFEFF/, '') : ''
}

// Prefer a native Node binary so Claude Code 2.1.160+ (CLI & Desktop App) can use
// exec form without spawning PowerShell on every tool call.
export function findNodeBinary(options = {}) {
  const platform = options.platform || process.platform
  const env = options.env || process.env
  const exists = options.existsSync || fs.existsSync
  const name = platform === 'win32' ? 'node.exe' : 'node'
  const sep = platform === 'win32' ? ';' : ':'
  const pathApi = platform === 'win32' ? path.win32 : path.posix
  const dirs = []
  if (typeof env.PATH === 'string') {
    for (const part of env.PATH.split(sep)) {
      const cleaned = part.trim().replace(/^"(.*)"$/, '$1')
      if (cleaned) dirs.push(cleaned)
    }
  }
  if (platform === 'win32') {
    dirs.push('C:\\nvm4w\\nodejs', 'C:\\Program Files\\nodejs')
  } else {
    dirs.push('/usr/local/bin', '/opt/homebrew/bin', '/usr/bin')
  }
  const seen = new Set()
  for (const dir of dirs) {
    const candidate = pathApi.join(dir, name)
    const key = platform === 'win32' ? candidate.toLowerCase() : candidate
    if (seen.has(key)) continue
    seen.add(key)
    try {
      if (exists(candidate)) return candidate
    } catch {
      // Ignore inaccessible PATH directories.
    }
  }
  return null
}

export function buildHookSpec({ exe, nodeBin, script, pipe, platform = process.platform, interactive = false }) {
  const windows = platform === 'win32'
  const extra = interactive ? ['--interactive'] : []
  if (nodeBin) {
    return {
      type: 'command',
      command: nodeBin,
      args: [script, pipe, ...extra],
      async: !interactive,
      timeout: interactive ? 300 : 5,
    }
  }
  const quote = (s) => "'" + String(s).replaceAll("'", windows ? "''" : "'\\''") + "'"
  const prefix = windows ? "$env:ELECTRON_RUN_AS_NODE='1'; & " : 'ELECTRON_RUN_AS_NODE=1 '
  return {
    type: 'command',
    ...(windows ? { shell: 'powershell' } : {}),
    command: prefix + [exe, script, pipe, ...extra].map(quote).join(' '),
    async: !interactive,
    timeout: interactive ? 300 : 5,
  }
}

export function isManagedHook(hook) {
  if (!hook || typeof hook !== 'object' || hook.type !== 'command') return false
  if (Array.isArray(hook.args) && typeof hook.args[0] === 'string') {
    return hook.args[0].split(/[\\/]/).pop()?.toLowerCase() === BRIDGE_FILENAME
  }
  return typeof hook.command === 'string' && hook.command.toLowerCase().includes(BRIDGE_FILENAME)
}

export function deployBridge(sourcePath, dataDir) {
  const targetDir = path.join(dataDir, 'hooks')
  const target = path.join(targetDir, BRIDGE_FILENAME)
  const content = fs.readFileSync(sourcePath, 'utf8')
  let existing = null
  try {
    existing = fs.readFileSync(target, 'utf8')
  } catch {
    // Target does not exist yet.
  }
  if (existing !== content) {
    fs.mkdirSync(targetDir, { recursive: true })
    fs.writeFileSync(target + '.tmp', content, 'utf8')
    fs.renameSync(target + '.tmp', target)
  }
  return target
}

function readSettingsObject(settingsPath) {
  if (!fs.existsSync(settingsPath)) return { data: {}, existed: false }
  const raw = stripBom(fs.readFileSync(settingsPath, 'utf8')).trim()
  if (!raw) return { data: {}, existed: true }
  const parsed = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('~/.claude/settings.json 格式不是 JSON 对象，已中止写入以保护原配置。')
  }
  return { data: parsed, existed: true }
}

function writeSettingsAtomic(settingsPath, data, existed) {
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true })
  if (existed) {
    const backup = settingsPath + '.komorebi.bak'
    fs.copyFileSync(settingsPath, backup)
  }
  const tmp = settingsPath + '.komorebi.tmp'
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
  fs.renameSync(tmp, settingsPath)
}

function stripManagedFromEntries(entries) {
  if (!Array.isArray(entries)) return entries
  const next = []
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') {
      next.push(entry)
      continue
    }
    if (isManagedHook(entry)) continue
    if (Array.isArray(entry.hooks)) {
      const kept = entry.hooks.filter((h) => !isManagedHook(h))
      if (kept.length === 0 && entry.hooks.length > 0) continue
      next.push(kept.length === entry.hooks.length ? entry : { ...entry, hooks: kept })
    } else {
      next.push(entry)
    }
  }
  return next
}

export function inspectGlobalHooks(options = {}) {
  const settingsPath = resolveSettingsPath(options)
  if (!fs.existsSync(settingsPath)) {
    return { installed: false, partial: false, events: [], settingsPath, total: GLOBAL_EVENTS.length }
  }
  try {
    const { data } = readSettingsObject(settingsPath)
    const hooks = data.hooks && typeof data.hooks === 'object' ? data.hooks : {}
    const events = []
    for (const event of GLOBAL_EVENTS) {
      const list = hooks[event]
      if (!Array.isArray(list)) continue
      const has = list.some(
        (entry) =>
          isManagedHook(entry) || (Array.isArray(entry?.hooks) && entry.hooks.some((h) => isManagedHook(h))),
      )
      if (has) events.push(event)
    }
    return {
      installed: events.length === GLOBAL_EVENTS.length,
      partial: events.length > 0 && events.length < GLOBAL_EVENTS.length,
      events,
      settingsPath,
      total: GLOBAL_EVENTS.length,
    }
  } catch (error) {
    return {
      installed: false,
      partial: false,
      events: [],
      settingsPath,
      total: GLOBAL_EVENTS.length,
      error: error.message,
    }
  }
}

export function installGlobalHooks(hookSpec, options = {}) {
  const settingsPath = resolveSettingsPath(options)
  const { data, existed } = readSettingsObject(settingsPath)
  const hooks = data.hooks && typeof data.hooks === 'object' && !Array.isArray(data.hooks) ? { ...data.hooks } : {}
  for (const event of GLOBAL_EVENTS) {
    const cleaned = Array.isArray(hooks[event]) ? stripManagedFromEntries(hooks[event]) : []
    const spec = event === 'PermissionRequest' && options.permissionSpec ? options.permissionSpec : hookSpec
    cleaned.push({ matcher: '', hooks: [{ ...spec }] })
    hooks[event] = cleaned
  }
  writeSettingsAtomic(settingsPath, { ...data, hooks }, existed)
  return { settingsPath, count: GLOBAL_EVENTS.length, mode: hookSpec.args ? 'exec' : 'shell' }
}

export function uninstallGlobalHooks(options = {}) {
  const settingsPath = resolveSettingsPath(options)
  if (!fs.existsSync(settingsPath)) return { settingsPath, removed: 0 }
  const { data } = readSettingsObject(settingsPath)
  if (!data.hooks || typeof data.hooks !== 'object' || Array.isArray(data.hooks)) {
    return { settingsPath, removed: 0 }
  }
  let removed = 0
  const hooks = { ...data.hooks }
  for (const event of Object.keys(hooks)) {
    const before = hooks[event]
    if (!Array.isArray(before)) continue
    const after = stripManagedFromEntries(before)
    if (after.length !== before.length || JSON.stringify(after) !== JSON.stringify(before)) {
      removed++
      if (after.length) hooks[event] = after
      else delete hooks[event]
    }
  }
  if (!removed) return { settingsPath, removed: 0 }
  const next = { ...data }
  if (Object.keys(hooks).length) next.hooks = hooks
  else delete next.hooks
  writeSettingsAtomic(settingsPath, next, true)
  return { settingsPath, removed }
}
