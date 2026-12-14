// Invoked by Claude Code with Electron in Node mode. Only a state and a session tag leave this process.
const { createHash } = require('node:crypto')
const net = require('node:net')

function project(input) {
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
    if (['Grep', 'Glob', 'WebSearch', 'WebFetch'].includes(tool)) state = 'search'
    else if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(tool)) state = 'write'
    else if (['Bash', 'PowerShell'].includes(tool)) state = 'run'
    else state = tool === 'Read' ? 'read' : 'think'
  }
  if (!state) return null
  const session = createHash('sha256')
    .update(id || 'local')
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
