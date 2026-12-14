// Invoked by Claude Code with Electron in Node mode. Only a state and a session tag leave this process.
const { createHash } = require('node:crypto')
const net = require('node:net')

const VALID_STATES = new Set(['think', 'read', 'search', 'write', 'run', 'wait', 'error', 'done', 'end'])
const SEARCH_TOOLS = new Set(['Grep', 'Glob', 'WebSearch', 'WebFetch', 'grep_search', 'find_by_name', 'search_web'])
const WRITE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'edit_file', 'write_file', 'write_to_file', 'apply_patch'])
const RUN_TOOLS = new Set(['Bash', 'PowerShell', 'run_command', 'shell', 'terminal'])
const READ_TOOLS = new Set(['Read', 'read_file', 'view_file'])

function project(input) {
  if (!input || typeof input !== 'object') return null
  const { hook_event_name: event, tool_name: tool, session_id: id } = input
  let state = {
    UserPromptSubmit: 'think',
    Notification: 'wait',
    Stop: 'done',
    SessionEnd: 'end',
    PostToolUseFailure: 'error',
    PostToolUse: 'think',
  }[event]
  if (event === 'PreToolUse') {
    if (SEARCH_TOOLS.has(tool)) state = 'search'
    else if (WRITE_TOOLS.has(tool)) state = 'write'
    else if (RUN_TOOLS.has(tool)) state = 'run'
    else state = READ_TOOLS.has(tool) ? 'read' : 'think'
  } else if (!event && typeof input.state === 'string' && VALID_STATES.has(input.state)) {
    state = input.state
  }
  if (!state) return null
  const session = createHash('sha256')
    .update(String(id || 'local'))
    .digest('hex')
    .slice(0, 16)
  return { state, session }
}
module.exports = { project }

if (require.main === module) {
  let raw = ''
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (part) => {
    raw += part
  })
  process.stdin.on('end', () => {
    const message = project(JSON.parse(raw))
    if (!message) return
    const pipe = net.createConnection(process.argv[2], () => pipe.end(JSON.stringify(message)))
    pipe.setTimeout(1200, () => pipe.destroy())
    pipe.on('error', (error) => {
      if (!['ENOENT', 'ECONNREFUSED', 'EPIPE'].includes(error.code)) console.error(error.message)
    })
  })
}
