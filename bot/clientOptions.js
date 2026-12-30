// Opções públicas do WaClient, aplicadas antes de connect()/autenticação.
// Não encaminhar o bloco client inteiro: store e sessionId pertencem ao runtime.
export const CLIENT_TIMEOUT_DEFAULTS = Object.freeze({
  connectTimeoutMs: 15000,
  iqTimeoutMs: 60000,
  nodeQueryTimeoutMs: 30000,
  keepAliveIntervalMs: 15000,
  deadSocketTimeoutMs: 20000,
  mediaTimeoutMs: 60000,
  appStateSyncTimeoutMs: 60000,
  signalFetchKeyBundlesTimeoutMs: 60000,
  messageAckTimeoutMs: 30000,
  messageMaxAttempts: 3,
  messageRetryDelayMs: 750
})

const MAX_TIMER_MS = 2 ** 31 - 1

function requireObject(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${field} deve ser um objeto no bot.json.`)
  }
}

function applyOptions(target, source, field) {
  requireObject(source, field)
  for (const key of Object.keys(CLIENT_TIMEOUT_DEFAULTS)) {
    if (!Object.hasOwn(source, key)) continue
    const value = source[key]
    const minimum = key === 'messageRetryDelayMs' ? 0 : 1
    const maximum = key === 'messageMaxAttempts' ? 10 : MAX_TIMER_MS
    if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
      throw new TypeError(`${field}.${key} deve ser um número inteiro entre ${minimum} e ${maximum}.`)
    }
    target[key] = value
  }
}

export function resolveClientTimeouts(raw = {}, sessionId) {
  const resolved = { ...CLIENT_TIMEOUT_DEFAULTS }
  applyOptions(resolved, raw, 'client')
  if (Object.hasOwn(raw, 'sessions')) {
    requireObject(raw.sessions, 'client.sessions')
    if (Object.hasOwn(raw.sessions, sessionId)) {
      applyOptions(resolved, raw.sessions[sessionId], `client.sessions.${sessionId}`)
    }
  }
  return Object.freeze(resolved)
}

// "off" (ou campo ausente) preserva a identidade automática do Zapo.
export function resolveClientDevice(raw = {}, sessionId) {
  requireObject(raw, 'client')
  const settings = { ...raw }
  if (Object.hasOwn(raw, 'sessions')) {
    requireObject(raw.sessions, 'client.sessions')
    if (Object.hasOwn(raw.sessions, sessionId)) {
      requireObject(raw.sessions[sessionId], `client.sessions.${sessionId}`)
      Object.assign(settings, raw.sessions[sessionId])
    }
  }
  const browser = settings.deviceBrowser
  if (browser === undefined || browser === false || browser === 'off') return Object.freeze({})
  if (typeof browser !== 'string' || !browser.trim()) {
    throw new TypeError('client.deviceBrowser deve ser um nome de plataforma ou "off".')
  }
  const normalized = browser.trim().toLowerCase()
  if (normalized === 'off') return Object.freeze({})
  const resolved = {
    deviceBrowser: normalized === 'android' ? 'android tablet' : normalized
  }
  for (const key of ['deviceOsDisplayName', 'deviceOsVersion']) {
    if (settings[key] === undefined) continue
    if (typeof settings[key] !== 'string') {
      throw new TypeError(`client.${key} deve ser uma string; vazio usa o padrão do Zapo.`)
    }
    if (!settings[key].trim()) continue
    resolved[key] = settings[key].trim()
  }
  return Object.freeze(resolved)
}

// Presence is independent of keep-alive and the authenticated session store.
export function resolveClientPresence(raw = {}, sessionId) {
  requireObject(raw, 'client')
  let value = raw.markOnlineOnConnect
  if (value !== undefined && typeof value !== 'boolean') throw new TypeError('client.markOnlineOnConnect deve ser booleano.')
  if (Object.hasOwn(raw, 'sessions')) {
    requireObject(raw.sessions, 'client.sessions')
    if (Object.hasOwn(raw.sessions, sessionId)) {
      const session = raw.sessions[sessionId]
      requireObject(session, `client.sessions.${sessionId}`)
      if (Object.hasOwn(session, 'markOnlineOnConnect')) {
        if (typeof session.markOnlineOnConnect !== 'boolean') throw new TypeError(`client.sessions.${sessionId}.markOnlineOnConnect deve ser booleano.`)
        value = session.markOnlineOnConnect
      }
    }
  }
  return Object.freeze({ markOnlineOnConnect: value ?? false })
}

export function clientVersionOptions(settings = {}, latest) {
  const version = settings.version ?? 'latest'
  if (version !== 'latest' && version !== false && version !== 'sdk' && !/^2\.3000\.\d+$/.test(String(version))) {
    throw new Error('client.version: use latest, sdk, false ou 2.3000.N')
  }
  const recover = settings.recoverFromClientTooOld ?? true
  if (typeof recover !== 'boolean') throw new Error('client.recoverFromClientTooOld precisa ser true ou false')
  return { ...(version === 'latest' ? { version: latest } : version === false || version === 'sdk' ? {} : { version }),
    recoverFromClientTooOld: recover }
}

export function sessionPairingPhone(clientConfig, session) {
  if (session?.dynamic || String(session?.id || '').startsWith('serbot-')) return { enabled:false }
  const raw = clientConfig?.sessions?.[session?.id]?.pairingCode
  if (raw === undefined || raw === null || raw === false || raw === '' || raw === 'off') return { enabled:false }
  if (typeof raw !== 'string' || !/^\+?\d{10,15}$/.test(raw.trim())) return { enabled:true, error:'pairingCode deve conter o telefone com DDI e DDD, somente dígitos, ou ficar vazio para usar QR.' }
  const custom = clientConfig?.sessions?.[session?.id]?.pairingCustomCode
  if (custom === undefined || custom === null || custom === '') return { enabled:true, phone:raw.trim().replace(/^\+/, '') }
  // Match the SDK's Crockford alphabet, without guessing I/L/O or changing secrets.
  if (typeof custom !== 'string' || !/^(?:[1-9A-HJKMNP-TV-Z]{8}|[1-9A-HJKMNP-TV-Z]{4}-[1-9A-HJKMNP-TV-Z]{4})$/.test(custom)) {
    return { enabled:true, error:'pairingCustomCode deve ter 8 caracteres válidos, no formato XXXX-XXXX; não é o PIN de duas etapas.' }
  }
  return { enabled:true, phone:raw.trim().replace(/^\+/, ''), customCode:custom.replace('-', '') }
}
