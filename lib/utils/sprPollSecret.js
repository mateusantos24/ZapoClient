export async function persistSprPollSecret(stores, messageId, recipients, senderJid) {
  const polls = recipients.filter(recipient => ['pollCreationMessage', 'pollCreationMessageV2', 'pollCreationMessageV3', 'pollCreationMessageV6'].some(field => recipient.message?.[field]))
  if (!polls.length) return
  const secret = polls[0].message.messageContextInfo?.messageSecret
  if (!(secret instanceof Uint8Array) || secret.length !== 32 || !senderJid || !stores?.messageSecret?.set) {
    throw new Error('Enquete SPR sem segredo ou armazenamento disponível; envio cancelado.')
  }
  if (polls.some(poll => !Buffer.from(poll.message.messageContextInfo?.messageSecret || []).equals(Buffer.from(secret)))) {
    throw new Error('Enquetes SPR diferentes precisam de IDs separados.')
  }
  // Same native store used by Zapo to decrypt incoming poll addons. Never log secrets.
  await stores.messageSecret.set(messageId, { secret, senderJid })
}
