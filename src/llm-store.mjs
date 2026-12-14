import fs from 'node:fs'
import path from 'node:path'
import { normalizeBaseUrl } from './care.mjs'

// Keep user LLM credentials strictly in local userData/llm.json (never exported in home.json).
export class LlmConfigStore {
  constructor(filePath, cryptoStorage = null) {
    this.filePath = filePath
    this.crypto = cryptoStorage
    this.config = this.load()
  }
  load() {
    const fallback = { enabled: false, baseUrl: '', apiKey: '', model: '', personaHint: '' }
    try {
      if (!this.filePath || !fs.existsSync(this.filePath)) return fallback
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'))
      let apiKey = ''
      if (raw.apiKeyEnc && this.crypto?.isEncryptionAvailable?.()) {
        try {
          apiKey = this.crypto.decryptString(Buffer.from(raw.apiKeyEnc, 'base64'))
        } catch {
          apiKey = ''
        }
      } else if (typeof raw.apiKey === 'string') {
        apiKey = raw.apiKey
      }
      return {
        enabled: !!raw.enabled,
        baseUrl: typeof raw.baseUrl === 'string' ? raw.baseUrl : '',
        apiKey,
        model: typeof raw.model === 'string' ? raw.model : '',
        personaHint: typeof raw.personaHint === 'string' ? raw.personaHint.slice(0, 120) : '',
      }
    } catch {
      return fallback
    }
  }
  save(patch = {}) {
    const next = { ...this.config }
    if (patch.enabled !== undefined) next.enabled = !!patch.enabled
    if (patch.baseUrl !== undefined) {
      const cleaned = String(patch.baseUrl).trim()
      next.baseUrl = cleaned ? normalizeBaseUrl(cleaned) : ''
    }
    if (patch.model !== undefined) next.model = String(patch.model).trim().slice(0, 80)
    if (patch.personaHint !== undefined) next.personaHint = String(patch.personaHint).trim().slice(0, 120)
    if (patch.clearKey) next.apiKey = ''
    else if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) next.apiKey = patch.apiKey.trim()
    this.config = next

    if (this.filePath) {
      const disk = {
        enabled: next.enabled,
        baseUrl: next.baseUrl,
        model: next.model,
        personaHint: next.personaHint,
      }
      if (next.apiKey) {
        if (this.crypto?.isEncryptionAvailable?.()) {
          disk.apiKeyEnc = this.crypto.encryptString(next.apiKey).toString('base64')
        } else {
          disk.apiKey = next.apiKey
        }
      }
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
      fs.writeFileSync(this.filePath, JSON.stringify(disk, null, 2), 'utf8')
    }
    return this.publicView()
  }
  publicView() {
    return {
      enabled: this.config.enabled,
      baseUrl: this.config.baseUrl,
      model: this.config.model,
      personaHint: this.config.personaHint,
      hasKey: !!this.config.apiKey,
      encrypted: !!this.crypto?.isEncryptionAvailable?.(),
    }
  }
}
