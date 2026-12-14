// Invoked by Claude Code (CLI, Desktop App, IDE) or generic local agents.
// Only hashed session tags and coarse activity states leave this process.
const { createHash } = require('node:crypto')
const net = require('node:net')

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
  const entry = typeof env?.CLAUDE_CODE_ENTRYPOINT === 'string' ? env.CLAUDE_CODE_ENTRYPOINT.toLowerCase() : ''
  if (entry.includes('desktop') || entry.includes('app')) out.client = 'app'
  return out
}

module.exports = { project, hashTag }

if (require.main === module) {
  let raw = ''
  let finished = false
  const send = () => {
    if (finished) return
    finished = true
    clearTimeout(guard)
    let parsed
    try {
      parsed = raw.trim() ? JSON.parse(raw) : null
    } catch {
      return
    }
    const message = project(parsed)
    const target = process.argv[2]
    if (!message || !target) return
    const pipe = net.createConnection(target, () => pipe.end(JSON.stringify(message)))
    pipe.setTimeout(1200, () => pipe.destroy())
    pipe.on('error', (error) => {
      if (!['ENOENT', 'ECONNREFUSED', 'EPIPE'].includes(error.code)) console.error(error.message)
    })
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
