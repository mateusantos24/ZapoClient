export function applyCommandReadDuration(payload, settings, options = {}) {
  if (!settings?.enabled) return payload
  // A leitura automática pertence aos avisos. A mídia final continua no chat.
  if (isPermanentCommandMedia(payload, options)) return payload
  const duration = Number(settings.seconds)
  if (!Number.isInteger(duration) || duration < 1 || duration > 86400) return payload
  const extra = {
    expiration: 0,
    ephemeralSettingTimestamp: Date.now(),
    disappearingMode: {
      initiator: 0,
      trigger: 1
    },
    afterReadDuration: duration
  }
  if (typeof payload === 'string') {
    return { extendedTextMessage: { text: payload, previewType: 0, contextInfo: extra, inviteLinkGroupTypeV2: 0 } }
  }
  if (!payload || typeof payload !== 'object') return payload
  if (payload.editKey || ['revoke', 'reaction'].includes(payload.type) || payload.protocolMessage || payload.reactionMessage) return payload
  if (typeof payload.conversation === 'string') {
    const { conversation, ...rest } = payload
    return { ...rest, extendedTextMessage: { text: conversation, previewType: 0, contextInfo: extra, inviteLinkGroupTypeV2: 0 } }
  }
  if (payload.type || typeof payload.text === 'string') {
    if (payload.contextInfo?.afterReadDuration !== undefined || payload.contextInfo?.raw?.afterReadDuration !== undefined) return payload
    // O conteúdo tipado passa pelo builder de ContextInfo do Zapo.
    // Campos protobuf experimentais precisam estar dentro de raw.
    return { ...payload, contextInfo: {
      ...payload.contextInfo,
      expirationSeconds: 0,
      raw: { ...payload.contextInfo?.raw, ...extra }
    } }
  }
  const field = ['extendedTextMessage', 'listMessage', 'interactiveMessage', 'imageMessage', 'videoMessage', 'documentMessage', 'audioMessage', 'stickerMessage'].find(key => payload[key])
  if (!field || payload[field].contextInfo?.afterReadDuration !== undefined) return payload
  return { ...payload, [field]: { ...(field === 'extendedTextMessage' ? { previewType: 0, inviteLinkGroupTypeV2: 0 } : {}), ...payload[field], contextInfo: { ...payload[field].contextInfo, ...extra } } }
}

export function isPermanentCommandMedia(payload, { autoDownload = false } = {}) {
  return Boolean(payload && typeof payload === 'object' && (
    ['audio', 'video', 'sticker', 'sticker-pack'].includes(payload.type)
    || payload.audioMessage
    || payload.videoMessage
    || payload.stickerMessage
    || payload.lottieStickerMessage
    || payload.stickerPackMessage
    || (autoDownload && (
      ['image', 'document', 'album'].includes(payload.type)
      || payload.imageMessage
      || payload.documentMessage
      || payload.albumMessage
    ))
  ))
}

export function commandReadingPolicy(settings, { command, category, youtube, notice, chatId } = {}) {
  const permanentReply = ['aki', 'block', 'unblock', 'gartic', 'setgp', 'weather', 'steal', 'eco', 'bomber', 'breakout'].includes(String(command || '').toLowerCase())
    || ['animes', 'games', 'gamesweb', 'dono'].includes(String(category || '').toLowerCase())
    || ['daily', 'checkin', 'payday', 'level', 'n', 'nivel', 'xp'].includes(String(command || '').toLowerCase())
  const isYouTube = ['play', 'playlist', 'playcall', 'videocall'].includes(command)
  const noticeSeconds = Number(notice)
  return {
    ...settings,
    enabled: settings.enabled && !permanentReply
      && (chatId === undefined || String(chatId).endsWith('@g.us'))
        && (settings.commands?.[String(command || '').toLowerCase()]
          ?? settings.categories?.[String(category || '').toLowerCase()]) !== false
      && (!isYouTube || (settings.categories?.youtube !== false && youtube?.Leitura !== false)),
    seconds: Number.isInteger(noticeSeconds) && noticeSeconds >= 1 && noticeSeconds <= 86400
      ? noticeSeconds
      : settings.seconds
  }
}

export function commandReadSendOptions(payload, options = {}) {
  const context = payload?.contextInfo?.raw
    || Object.values(payload || {}).find(value => value?.contextInfo?.afterReadDuration !== undefined)?.contextInfo
  if (!context?.afterReadDuration) return options
  return {
    ...options,
    contextInfo: {
      ...options.contextInfo,
      expirationSeconds: 0,
      raw: {
        ...options.contextInfo?.raw,
        expiration: 0,
        ephemeralSettingTimestamp: context.ephemeralSettingTimestamp,
        disappearingMode: context.disappearingMode,
        afterReadDuration: context.afterReadDuration
      }
    }
  }
}
