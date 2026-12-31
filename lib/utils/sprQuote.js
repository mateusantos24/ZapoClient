export function appendSprEditText(message, suffix) {
  if (!suffix) return message
  const field = ['extendedTextMessage', 'imageMessage', 'videoMessage', 'documentMessage'].find(key => message[key])
  if (!field) return message
  const textKey = field === 'extendedTextMessage' ? 'text' : 'caption'
  if (typeof message[field][textKey] !== 'string') return message
  return { ...message, [field]: { ...message[field], [textKey]: message[field][textKey] + suffix } }
}

// Match the Zapo editKey envelope for a group message authored by this session.
export function buildSprEditMessage(message, groupJid, messageId, participant, timestampMs = Date.now()) {
  if (!messageId || !participant) throw new Error('Identidade da mensagem SPR indisponível para edição.')
  return {
    protocolMessage: {
      type: 14,
      key: { remoteJid: groupJid, fromMe: true, id: messageId, participant },
      editedMessage: message,
      timestampMs
    }
  }
}

// Apply the command quote to the content, including an existing edit envelope.
export function applySprQuote(message, quote, depth = 0) {
  if (!message || !quote?.key?.id || !quote?.message || depth >= 12) return message
  if (String(quote.key.remoteJid || '').endsWith('@newsletter')) return message
  const envelope = ['ephemeralMessage', 'groupMentionedMessage', 'botInvokeMessage',
    'deviceSentMessage', 'viewOnceMessage', 'viewOnceMessageV2',
    'documentWithCaptionMessage', 'groupStatusMessage', 'groupStatusMessageV2',
    'botForwardedMessage'].find(key => message[key]?.message)
  if (envelope) return {
    ...message,
    [envelope]: { ...message[envelope], message: applySprQuote(message[envelope].message, quote, depth + 1) }
  }
  if (message.protocolMessage?.editedMessage) return {
    ...message,
    protocolMessage: { ...message.protocolMessage, editedMessage: applySprQuote(message.protocolMessage.editedMessage, quote, depth + 1) }
  }
  if (typeof message.conversation === 'string') {
    const { conversation, ...rest } = message
    return applySprQuote({ ...rest, extendedTextMessage: { text: conversation } }, quote, depth + 1)
  }
  const field = ['extendedTextMessage', 'interactiveMessage', 'listMessage',
    'imageMessage', 'videoMessage', 'documentMessage', 'audioMessage',
    'stickerMessage', 'contactMessage', 'contactsArrayMessage',
    'pollCreationMessage', 'pollCreationMessageV2', 'pollCreationMessageV3'].find(key => message[key])
  if (!field) return message
  return {
    ...message,
    [field]: {
      ...message[field],
      contextInfo: {
        ...message[field].contextInfo,
        stanzaId: quote.key.id,
        participant: quote.key.participant || quote.key.remoteJid,
        quotedMessage: quote.message
      }
    }
  }
}
