// Invoked by Claude Code (CLI, Desktop App, IDE) or generic local agents.
// Only hashed session tags and coarse activity states leave this process.
const { createHash } = require('node:crypto')
const net = require('node:net')
const path = require('node:path')

const VALID_STATES = new Set([
  'start',
  'think',
  'read',
  'search',
  'write',
  'run',
  'plan',
  'todo',
  'subagent',
  'subagent_start',
  'subagent_stop',
  'compact',
  'permission',
  'wait',
  'limit',
  'error',
  'done',
  'end',
])

const PLAN_TOOLS = new Set(['EnterPlanMode', 'ExitPlanMode'])
const TODO_TOOLS = new Set(['TodoWrite', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet'])
const SUBAGENT_TOOLS = new Set(['Agent', 'Task'])
const SEARCH_TOOLS = new Set([
  'Grep',
  'Glob',
  'WebSearch',
  'WebFetch',
  'grep_search',
  'find_by_name',
  'search_web',
])
const WRITE_TOOLS = new Set([
  'Edit',
  'Write',
  'MultiEdit',
  'NotebookEdit',
  'edit_file',
  'write_file',
  'write_to_file',
  'apply_patch',
])
const RUN_TOOLS = new Set(['Bash', 'PowerShell', 'run_command', 'shell', 'terminal'])
const READ_TOOLS = new Set(['Read', 'read_file', 'view_file'])
const LIMIT_ERRORS = new Set(['rate_limit', 'billing_error'])

function hashTag(value) {
  return createHash('sha256')
    .update(String(value || 'local'))
    .digest('hex')
    .slice(0, 16)
}

function project(input, env = process.env) {
  if (!input || typeof input !== 'object') return null
  const { hook_event_name: event, tool_name: tool, session_id: id } = input
  let state = {
    SessionStart: 'start',
    UserPromptSubmit: 'think',
    Notification: 'wait',
    PermissionRequest: 'permission',
    Elicitation: 'permission',
    SubagentStart: 'subagent_start',
    SubagentStop: 'subagent_stop',
    PreCompact: 'compact',
    PostCompact: 'compact',
    TaskCompleted: 'done',
    Stop: 'done',
    SessionEnd: 'end',
    PostToolUseFailure: 'error',
    PostToolUse: 'think',
  }[event]

  if (event === 'PreToolUse') {
    if (PLAN_TOOLS.has(tool)) state = 'plan'
    else if (TODO_TOOLS.has(tool)) state = 'todo'
    else if (SUBAGENT_TOOLS.has(tool)) state = 'subagent'
    else if (SEARCH_TOOLS.has(tool)) state = 'search'
    else if (WRITE_TOOLS.has(tool)) state = 'write'
    else if (RUN_TOOLS.has(tool)) state = 'run'
    else state = READ_TOOLS.has(tool) ? 'read' : 'think'
  } else if (event === 'StopFailure') {
    state = LIMIT_ERRORS.has(input.error_type) ? 'limit' : 'error'
  } else if (!event && typeof input.state === 'string' && VALID_STATES.has(input.state)) {
    state = input.state
  }

  if (!state) return null
  const out = { state, session: hashTag(id || 'local') }
  if (state === 'subagent_start' || state === 'subagent_stop') {
    const rawSub = input.agent_id || (id || 'local') + ':' + (input.agent_type || 'sub')
    out.subagent = hashTag(rawSub)
  }
  if (
    ['SessionStart', 'Stop', 'TaskCompleted'].includes(event) &&
    typeof input.cwd === 'string' &&
    input.cwd.trim()
  ) {
    out.folder = truncate(path.basename(input.cwd.trim()), 40)
  }
  const entry = typeof env?.CLAUDE_CODE_ENTRYPOINT === 'string' ? env.CLAUDE_CODE_ENTRYPOINT.toLowerCase() : ''
  if (entry.includes('desktop') || entry.includes('app')) out.client = 'app'
  return out
}

function truncate(str, max) {
  if (typeof str !== 'string') return ''
  const s = str.trim()
  return s.length <= max ? s : s.slice(0, max - 1) + '…'
}

function summarizeTool(name, input) {
  if (!input || typeof input !== 'object') return ''
  let text = ''
  if (name === 'Bash' || name === 'PowerShell' || name === 'apply_patch') text = input.command || ''
  else if (['Edit', 'Write', 'MultiEdit', 'Read', 'NotebookEdit'].includes(name))
    text = input.file_path || input.notebook_path || ''
  else if (name === 'WebFetch') text = input.url || ''
  else if (name === 'WebSearch') text = input.query || ''
  else if (name === 'Agent' || name === 'Task') text = input.description || ''
  else if (name === 'Glob' || name === 'Grep') text = input.pattern || ''
  else {
    for (const [k, v] of Object.entries(input)) {
      if (k === 'content' || k === 'new_string' || k === 'old_string') continue
      if (typeof v === 'string' && v.trim()) {
        text = v
        break
      }
    }
  }
  return truncate(text, 220)
}

function projectPermission(input, env = process.env) {
  const base = project(input, env)
  if (!base || input?.hook_event_name !== 'PermissionRequest') return null
  const toolName = truncate(String(input.tool_name || '工具调用'), 48)
  const toolDetail = summarizeTool(toolName, input.tool_input)
  const folder = typeof input.cwd === 'string' && input.cwd.trim() ? truncate(path.basename(input.cwd.trim()), 48) : ''
  return { ...base, ask: true, toolName, toolDetail, folder }
}

module.exports = { project, projectPermission, hashTag }

if (require.main === module) {
  const interactive = process.argv.includes('--interactive')
  let raw = ''
  let finished = false
  const send = () => {
    if (finished) return
    finished = true
    clearTimeout(guard)
    let parsed
    try {
      parsed = raw.trim() ? JSON.parse(raw.replace(/^\uFEFF/, '')) : null
    } catch {
      return
    }
    const target = process.argv[2]
    if (!target) return
    const perm = interactive && parsed?.hook_event_name === 'PermissionRequest' ? projectPermission(parsed) : null
    const message = perm || project(parsed)
    if (!message) return
    const pipe = net.createConnection(target)
    pipe.on('error', (error) => {
      if (!['ENOENT', 'ECONNREFUSED', 'EPIPE'].includes(error.code)) console.error(error.message)
      pipe.destroy()
      if (perm) process.exit(0)
    })
    if (perm) {
      let reply = ''
      const waitTimer = setTimeout(() => {
        pipe.destroy()
        process.exit(0)
      }, 290000)
      pipe.once('connect', () => pipe.write(JSON.stringify(perm) + '\n'))
      pipe.on('data', (chunk) => {
        reply += chunk.toString('utf8')
        const idx = reply.indexOf('\n')
        if (idx >= 0) {
          clearTimeout(waitTimer)
          const line = reply.slice(0, idx).trim()
          if (line.startsWith('{')) process.stdout.write(line)
          pipe.destroy()
          process.exit(0)
        }
      })
      pipe.on('end', () => {
        clearTimeout(waitTimer)
        const line = reply.trim()
        if (line.startsWith('{')) process.stdout.write(line)
        process.exit(0)
      })
    } else {
      pipe.once('connect', () => pipe.end(JSON.stringify(message) + '\n'))
      pipe.setTimeout(1200, () => pipe.destroy())
    }
  }
  // Never block Claude Code if stdin stays open unexpectedly.
  const guard = setTimeout(send, 3500)
  guard.unref?.()
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (part) => {
    raw += part
    if (raw.length > 512 * 1024) raw = raw.slice(0, 512 * 1024)
  })
  process.stdin.on('end', send)
  process.stdin.on('error', () => clearTimeout(guard))
}
