// Pure coding-agent session telemetry & playful reaction tracker.
// Decoupled from Electron / DOM so Claude Code and future AI providers share one clean model.

const TOOL_STATES = new Set(['write', 'run', 'read', 'search', 'plan', 'todo', 'subagent', 'subagent_start'])
export const LONG_TASK_MS = 30000
export const STALE_SESSION_MS = 15 * 60000

export function formatTurnDuration(ms) {
  const sec = Math.max(1, Math.round(ms / 1000))
  if (sec < 60) return sec + ' 秒'
  const min = Math.floor(sec / 60)
  const rem = sec % 60
  return rem ? min + ' 分 ' + rem + ' 秒' : min + ' 分钟'
}

export function bloatLevel(contextTools) {
  if (!Number.isFinite(contextTools) || contextTools < 3) return 0
  return Math.min(1, (contextTools - 2) / 20)
}

export class AgentTracker {
  constructor() {
    this.sessions = new Map()
  }

  record(session, state, now, meta = {}) {
    if (!session) return []
    const out = []
    if (state === 'end') {
      this.sessions.delete(session)
      return out
    }
    let s = this.sessions.get(session)
    if (!s) {
      s = {
        id: session,
        folder: '',
        turnStart: null,
        turnTools: 0,
        contextTools: 0,
        warnedBloat: false,
        lastAt: now,
      }
      this.sessions.set(session, s)
    }
    s.lastAt = now
    if (typeof meta.folder === 'string' && meta.folder.trim()) s.folder = meta.folder.trim().slice(0, 40)

    if (state === 'start') {
      s.turnStart = null
      s.turnTools = 0
    } else if (state === 'think') {
      if (s.turnStart == null) {
        s.turnStart = now
        s.turnTools = 0
      }
    } else if (TOOL_STATES.has(state)) {
      if (s.turnStart == null) s.turnStart = now
      s.turnTools += 1
      s.contextTools += 1
      const level = bloatLevel(s.contextTools)
      if (level >= 0.7 && !s.warnedBloat) {
        s.warnedBloat = true
        out.push({ kind: 'bloatWarn', bloat: level, contextTools: s.contextTools })
      }
    } else if (state === 'compact') {
      const hadBloat = bloatLevel(s.contextTools) >= 0.25
      s.contextTools = 0
      s.warnedBloat = false
      if (hadBloat) out.push({ kind: 'compactRelief' })
    } else if (state === 'done') {
      const turnMs = s.turnStart != null ? Math.max(0, now - s.turnStart) : 0
      const tools = s.turnTools
      s.turnStart = null
      s.turnTools = 0
      if (turnMs >= LONG_TASK_MS) {
        const dur = formatTurnDuration(turnMs)
        const prefix = s.folder ? '「' + s.folder + '」' : '这轮长任务'
        const detail = tools > 0 ? dur + ' · ' + tools + ' 次工具' : dur
        out.push({
          kind: 'longDone',
          turnMs,
          tools,
          folder: s.folder,
          summary: prefix + '干完啦（' + detail + '）！',
        })
      }
    }
    return out
  }

  bloatFor(sessionIds, now = Date.now()) {
    if (!sessionIds) return 0
    let max = 0
    for (const id of sessionIds) {
      const s = this.sessions.get(id)
      if (!s || now - s.lastAt > STALE_SESSION_MS) continue
      const b = bloatLevel(s.contextTools)
      if (b > max) max = b
    }
    return max
  }

  cleanup(now) {
    for (const [id, s] of this.sessions) {
      if (now - s.lastAt > STALE_SESSION_MS) this.sessions.delete(id)
    }
  }

  clear() {
    this.sessions.clear()
  }
}
