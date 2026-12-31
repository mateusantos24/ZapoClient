/*
 * SPR — adaptação do relay para o protocolo bruto do Zapo.
 * Feito para ChrysalisZapo por Rei Ayanami.
 * Assistência de desenvolvimento e adaptação: CodeX AI.
 * Revisão local: SPR Chrysalis V3 — 05/11/2026 (base V2).
 * Base de 27/09/2026 denominada V1 retrospectivamente; os commits antigos
 * não usavam uma sequência própria V1–V8. Histórico: docs/SPR-HISTORY.md.
 *
 * Resumo da implementação:
 * - Usa as dependências da sessão ativa, sem criar outra store Signal.
 * - signalDeviceSync.syncDeviceList faz a descoberta dos dispositivos
 *   correspondente ao getUSyncDevices usado na referência Baileys.
 * - senderKeyManager.prepareGroupEncryption fornece a criptografia de
 *   grupo correspondente ao encryptGroupMessage da referência.
 * - Cada avatar é codificado em protobuf com menção e distribuição da
 *   Sender Key, depois criptografado para os dispositivos do destinatário.
 * - Publica uma única stanza para @g.us com participants, enc/skmsg e,
 *   quando necessário, device-identity. Não envia os avatares por DM.
 * - Marca a distribuição da chave somente após ACK positivo do servidor.
 *   Esse ACK não comprova entrega nem leitura em cada dispositivo.
 *
 * Patches: patched/patchZapo.js mantém as adaptações já existentes de
 * customNodes (substituição por tag) e album/collection no Zapo instalado.
 * Este relay monta e publica a stanza diretamente por publishNode; não
 * depende de customNodes para injetar participants e não acrescentou patch
 * de criptografia. As primitivas necessárias já são expostas ao plugin.
 * O fluxo anterior omitia skmsg; a versão com criptografia de grupo foi
 * confirmada funcionando por Rei Ayanami em 27/09/2026.
 */

import { createRequire } from 'node:module'
import path from 'node:path'
const sprRequire = createRequire(import.meta.url)
const { buildMediaMessageContent } = sprRequire(path.join(path.dirname(sprRequire.resolve('zapo-js')), 'client/messaging/messages.js'))

import { defineWaClientPlugin, isHostedDeviceJid, normalizeDeviceJid, parseSignalAddressFromJid, proto, toUserJid, unwrapMessage, writeRandomPadMax16 } from 'zapo-js'
const config={debug:{enabled:false}}
import { applySprQuote, buildSprEditMessage, appendSprEditText } from '../utils/sprQuote.js'
import { persistSprPollSecret } from '../utils/sprPollSecret.js'

function sprMediaType(message) {
  const body = unwrapMessage(message)
  if (body.videoMessage) return body.videoMessage.gifPlayback ? 'gif' : 'video'
  if (body.imageMessage) return 'image'
  if (body.audioMessage) return body.audioMessage.ptt ? 'ptt' : 'audio'
  if (body.documentMessage) return 'document'
  if (body.stickerMessage) return 'sticker'
  return null
}

export function resolveSprListNodes(messages, customNodes = []) {
  if (customNodes.some(node => node?.tag === 'biz')) return []
  if (!messages.some(message => unwrapMessage(message)?.listMessage)) return []
  return [{
    tag: 'biz',
    attrs: {},
    content: [{
      tag: 'list',
      attrs: {
        v: '2',
        type: 'product_list'
      }
    }]
  }]
}

function unique(values) {
  return [...new Set(values.filter(Boolean))]
}

export function applySprMentions(message, mentions = [], depth = 0) {
  if (!message || typeof message !== 'object' || !mentions.length || depth >= 12) return message
  const envelope = [
    'ephemeralMessage',
    'groupMentionedMessage',
    'botInvokeMessage',
    'deviceSentMessage',
    'viewOnceMessage',
    'viewOnceMessageV2',
    'documentWithCaptionMessage',
    'groupStatusMessage',
    'groupStatusMessageV2',
    'botForwardedMessage'
  ].find(key => message[key]?.message)
  if (envelope) {
    return {
      ...message,
      [envelope]: {
        ...message[envelope],
        message: applySprMentions(message[envelope].message, mentions, depth + 1)
      }
    }
  }
  if (typeof message.conversation === 'string') {
    const { conversation, ...rest } = message
    return {
      ...rest,
      extendedTextMessage: {
        text: conversation,
        contextInfo: { mentionedJid: unique(mentions) }
      }
    }
  }
  const field = [
    'extendedTextMessage',
    'interactiveMessage',
    'listMessage',
    'imageMessage',
    'videoMessage',
    'documentMessage',
    'audioMessage',
    'stickerMessage'
  ].find(key => message[key])
  if (!field) return message
  return {
    ...message,
    [field]: {
      ...message[field],
      contextInfo: {
        ...message[field].contextInfo,
        mentionedJid: unique([
          ...(message[field].contextInfo?.mentionedJid || []),
          ...mentions
        ])
      }
    }
  }
}

export function validateSprDeliveryOptions(deviceMode, hideDecryptFail) {
  if (!['all', 'primary', 'secondary'].includes(deviceMode)) throw new Error('deviceMode deve ser all, primary ou secondary.')
  if (typeof hideDecryptFail !== 'boolean') throw new Error('hideDecryptFail deve ser booleano.')
}

export function resolveSprDeviceJids(userJid, deviceJids = [], ownJids = new Set(), deviceMode = 'all') {
  validateSprDeliveryOptions(deviceMode, true)
  const normalized = deviceJids.length
    ? deviceJids.map(normalizeDeviceJid)
    : [normalizeDeviceJid(toUserJid(userJid))]
  return normalized.filter(jid => {
    if (ownJids.has(jid) || isHostedDeviceJid(jid)) return false
    if (deviceMode === 'all') return true
    const { device } = parseSignalAddressFromJid(jid)
    return deviceMode === 'primary' ? device === 0 : device > 0
  })
}

export function createSprRelayPlugin() {
  return defineWaClientPlugin({
    id: 'megumin/spr-personalized-group-relay',
    exposeAs: 'sprRelay',
    setup({ client, deps, stores }) {
      return {
        async prepareContent(content, to) {
          if (!deps.mediaMessageBuildOptions) throw new Error('Preparação de conteúdo SPR indisponível.')
          return (await buildMediaMessageContent(deps.mediaMessageBuildOptions, content, { to })).message
        },
        async sendPersonalizedGroup({
          groupJid,
          addressingMode,
          recipients,
          fallback,
          quote,
          autoEdit = false,
          autoEditSuffix = '',
          onProgress,
          onlyMe = false,
          hideFallback = onlyMe,
          hideDecryptFail = true,
          deviceMode = 'all',
          customNodes = [],
          additionalAttributes = {}
        }) {
          validateSprDeliveryOptions(deviceMode, hideDecryptFail)
          const decryptFailAttrs = hideDecryptFail ? { 'decrypt-fail': 'hide' } : {}
          if (!groupJid?.endsWith('@g.us')) throw new Error('Destino precisa ser um grupo WhatsApp.')
          if (!Array.isArray(recipients) || recipients.length === 0) {
            throw new Error('Não há avatares disponíveis para enviar.')
          }
          const session = client[Symbol.for('chrysalis.spr.session')]
          const progressPrefix = `[SPR-${session?.label || session?.id || 'SESSÃO NÃO IDENTIFICADA'}]`
          const progressStarted = Date.now()
          const progressKind = additionalAttributes.edit === '1' ? 'Edição' : 'Envio'
          if (!onProgress) {
            if (config.debug.enabled === true && config.debug.spr === true) console.log(`${progressPrefix} ${progressKind}: iniciando 0/${recipients.length} • grupo ${groupJid}`)
            onProgress = (processed, total) => {
              if (processed === 1 || processed % 50 === 0 || processed === total) if (config.debug.enabled === true && config.debug.spr === true) console.log(`${progressPrefix} ${progressKind}: preparado ${processed}/${total} • grupo ${groupJid}`)
            }
          }

          if (addressingMode !== 'lid' && addressingMode !== 'pn') {
            throw new Error('Modo de endereçamento do grupo indisponível; atualize os metadados.')
          }
          const credentials = client.getCredentials?.()
          const senderJid = addressingMode === 'lid' ? credentials?.meLid : credentials?.meJid
          if (!senderJid || typeof deps.senderKeyManager?.prepareGroupEncryption !== 'function') {
            throw new Error('Identidade ou SenderKeyManager da sessão Zapo indisponível.')
          }
          const sender = parseSignalAddressFromJid(normalizeDeviceJid(senderJid))
          const encode = async (message) => writeRandomPadMax16(proto.Message.encode(message).finish())
          const prepared = []
          for (const recipient of recipients) {
            if (!recipient?.jid || (!recipient.jid.endsWith('@lid') && !recipient.jid.endsWith('@s.whatsapp.net'))) {
              throw new Error('Destinatário do relay inválido.')
            }
            let message
            if (recipient.message && typeof recipient.message === 'object') {
              message = recipient.message
            } else if (recipient.media instanceof Uint8Array && recipient.media.length > 0) {
              const mediaType = ['image', 'video', 'sticker', 'audio', 'document'].includes(recipient.mediaType)
                ? recipient.mediaType
                : 'image'
              const upload = await client.message.upload(recipient.media, {
                type: mediaType,
                mimetype: recipient.mimetype || (mediaType === 'document' ? 'application/octet-stream' : 'image/jpeg')
              })
              // Match the video preparation used by the normal message builder.
              const processor = deps.mediaMessageBuildOptions?.media?.processor
              const videoMetadata = {}
              if (mediaType === 'video' && processor) {
                const context = { logger: deps.mediaMessageBuildOptions.logger }
                const results = await Promise.allSettled([
                  Promise.resolve().then(() => processor.generateVideoThumbnail?.(recipient.media, 100, context)),
                  Promise.resolve().then(() => processor.probeMedia?.(recipient.media, context))
                ])
                const thumb = results[0].status === 'fulfilled' ? results[0].value : null
                const probe = results[1].status === 'fulfilled' ? results[1].value : null
                if (thumb?.jpegThumbnail) videoMetadata.jpegThumbnail = thumb.jpegThumbnail
                if (probe?.durationSeconds !== undefined) videoMetadata.seconds = Math.floor(probe.durationSeconds)
                if (probe?.width !== undefined) videoMetadata.width = probe.width
                if (probe?.height !== undefined) videoMetadata.height = probe.height
                if (results.some(result => result.status === 'rejected')) console.warn(`${progressPrefix} Preparação de vídeo incompleta; metadados disponíveis preservados.`)
              }
              const mediaMessage = {
                ...videoMetadata,
                url: upload.url,
                directPath: upload.directPath,
                mediaKey: upload.mediaKey,
                fileSha256: upload.fileSha256,
                fileEncSha256: upload.fileEncSha256,
                fileLength: upload.fileLength,
                mediaKeyTimestamp: upload.mediaKeyTimestamp ?? Math.floor(Date.now() / 1000),
                ...(upload.streamingSidecar ? { streamingSidecar: upload.streamingSidecar } : {}),
                ...(upload.metadataUrl ? { metadataUrl: upload.metadataUrl } : {}),
                mimetype: upload.mimetype || recipient.mimetype || (mediaType === 'document' ? 'application/octet-stream' : 'image/jpeg'),
                contextInfo: { mentionedJid: unique(recipient.mentions || []) }
              }
              if (mediaType === 'image' || mediaType === 'video' || mediaType === 'document') mediaMessage.caption = recipient.caption
              if (mediaType === 'document' && recipient.fileName) mediaMessage.fileName = recipient.fileName
              if (mediaType === 'video' && recipient.gifPlayback) mediaMessage.gifPlayback = true
              if (mediaType === 'audio' && recipient.ptt) mediaMessage.ptt = true
              if (recipient.viewOnce && ['image', 'video', 'audio'].includes(mediaType)) mediaMessage.viewOnce = true
              if (mediaType === 'sticker' && recipient.firstFrameLength) mediaMessage.firstFrameLength = recipient.firstFrameLength
              message = { [`${mediaType}Message`]: mediaMessage }
            } else {
              message = { extendedTextMessage: {
                text: recipient.caption || 'Olá!',
                contextInfo: { mentionedJid: unique(recipient.mentions || []) }
              } }
            }
            message = applySprMentions(message, recipient.mentions || [])
            message = applySprQuote(message, recipient.quote ?? quote)
            if (recipient.reading) message = applyCommandReadDuration(message, recipient.reading)
            const jid = toUserJid(recipient.jid)
            const suffix = addressingMode === 'lid' ? '@lid' : '@s.whatsapp.net'
            if (!jid.endsWith(suffix)) throw new Error('Destinatário incompatível com o endereçamento do grupo.')
            prepared.push({ jid, message })
            await onProgress?.(prepared.length, recipients.length)
          }

          const mediaCounts = {}
          for (const recipient of prepared) {
            const kind = sprMediaType(recipient.message)
            if (kind) mediaCounts[kind] = (mediaCounts[kind] || 0) + 1
          }
          if (Object.keys(mediaCounts).length) if (config.debug.enabled === true && config.debug.spr === true) console.log(`${progressPrefix} Mídia preparada: ${Object.entries(mediaCounts).map(([kind, count]) => `${kind}=${count}`).join(' • ')} • entrega no aparelho não confirmada`)

          const deviceSnapshots = await deps.signalDeviceSync.syncDeviceList(
            unique(prepared.map((recipient) => recipient.jid))
          )
          const ownJids = new Set()
          for (const ownJid of [credentials?.meJid, credentials?.meLid]) {
            if (!ownJid) continue
            try {
              ownJids.add(normalizeDeviceJid(ownJid))
            } catch {}
          }

          const devicesByUser = new Map()
          for (const snapshot of deviceSnapshots) {
            const devices = snapshot.deviceJids || []
            const userJid = toUserJid(snapshot.jid)
            devicesByUser.set(userJid, resolveSprDeviceJids(userJid, devices, ownJids, deviceMode))
          }

          let skippedRecipientCount = 0
          const recipientDevices = new Map()
          const allDeviceJids = new Set()
          for (const recipient of prepared) {
            const devices = devicesByUser.get(recipient.jid)
              || resolveSprDeviceJids(recipient.jid, [], ownJids, deviceMode)
            if (!devices.length) {
              if (deviceMode === 'all') throw new Error(`Nenhum dispositivo válido para ${recipient.jid}.`)
              skippedRecipientCount++
              continue
            }
            recipientDevices.set(recipient.jid, devices)
            for (const jid of devices) allDeviceJids.add(jid)
          }

          if (skippedRecipientCount) {
            for (let index = prepared.length - 1; index >= 0; index--) {
              if (!recipientDevices.has(prepared[index].jid)) prepared.splice(index, 1)
            }
          }
          if (!prepared.length) return { messageId: null, recipientCount: 0, deviceCount: 0, skippedRecipientCount, relayAck: null }

          const targets = await deps.sessionResolver.ensureSessionsBatch([...allDeviceJids])
          const targetByJid = new Map(targets.map((target) => [normalizeDeviceJid(target.jid), target]))
          // Use the live session manager: never create an independent sender-key store.
          // O fallback vazio é essencial quando todos os destinatários recebem
          // payload individual: alguns clientes iOS priorizam o Sender Key comum.
          let fallbackMessage = hideFallback ? {} : { conversation: '👥 Olá, pessoal!' }
          if (!hideFallback && fallback?.media instanceof Uint8Array && fallback.media.length) {
            const upload = await client.message.upload(fallback.media, {
              type: 'image',
              mimetype: fallback.mimetype || 'image/jpeg'
            })
            fallbackMessage = { imageMessage: {
              url: upload.url,
              directPath: upload.directPath,
              mediaKey: upload.mediaKey,
              fileSha256: upload.fileSha256,
              fileEncSha256: upload.fileEncSha256,
              fileLength: upload.fileLength,
              mediaKeyTimestamp: upload.mediaKeyTimestamp,
              mimetype: upload.mimetype || fallback.mimetype || 'image/jpeg',
              caption: '👥 Olá, pessoal!'
            } }
          }
          const groupEncryption = await deps.senderKeyManager.prepareGroupEncryption(
            groupJid, sender, await encode(fallbackMessage)
          )
          // Carry SKDM alongside each personal image so fresh devices can also
          // decrypt the group ciphertext. Mark distribution only after ACK.
          const encryptRequests = []
          const encryptOwners = []
          const encryptListTypes = []
          for (const recipient of prepared) {
            const plaintext = await encode({
              ...recipient.message,
              senderKeyDistributionMessage: groupEncryption.distributionMessage
            })
            for (const jid of recipientDevices.get(recipient.jid)) {
              const target = targetByJid.get(normalizeDeviceJid(jid))
              if (!target) throw new Error(`Sessão Signal não preparada para ${jid}.`)
              encryptRequests.push({ address: target.address, plaintext })
              encryptOwners.push(target.jid)
              encryptListTypes.push(Boolean(unwrapMessage(recipient.message)?.listMessage))
            }
          }

          const encrypted = await deps.signalProtocol.encryptMessagesBatch(
            encryptRequests,
            targets
          )
          if (encrypted.length !== encryptRequests.length) {
            throw new Error('Criptografia incompleta para os dispositivos dos participantes.')
          }

          const participantNodes = encrypted.map((item, index) => ({
            tag: 'to',
            attrs: { jid: encryptOwners[index] },
            content: [{
              tag: 'enc',
              attrs: { v: '2', type: item.type, ...(encryptListTypes[index] ? { mediatype: 'list' } : {}), ...decryptFailAttrs },
              content: item.ciphertext
            }]
          }))
          const needsDeviceIdentity = encrypted.some((item) => item.type === 'pkmsg')
          const signedIdentity = credentials?.signedIdentity
          const deviceIdentity = needsDeviceIdentity && signedIdentity
            ? proto.ADVSignedDeviceIdentity.encode(signedIdentity).finish()
            : undefined
          if (needsDeviceIdentity && !deviceIdentity) {
            throw new Error('Identidade do dispositivo ausente para iniciar a sessão Signal.')
          }

          const messageId = await deps.messageDispatch.generateOutgoingMessageId()
          await persistSprPollSecret(stores, messageId, prepared, toUserJid(credentials.meLid || senderJid))
          if (config.debug.enabled === true && config.debug.spr === true) console.log(`${progressPrefix} Destino: id=${messageId} • usuários=${prepared.length} • dispositivos=${participantNodes.length} • fallback=${hideFallback ? 'oculto' : 'visível'} • tipo=${prepared.some(recipient => unwrapMessage(recipient.message)?.listMessage) ? 'media/list' : 'text'}`)
          // Only metadata is shared; list rows remain encrypted for selected recipients.
          const listEnvelope = prepared.some(recipient => unwrapMessage(recipient.message)?.listMessage)
          const content = [
            { tag: 'participants', attrs: {}, content: participantNodes },
            { tag: 'enc', attrs: { v: '2', type: 'skmsg', ...(listEnvelope ? { mediatype: 'list' } : {}), ...decryptFailAttrs }, content: groupEncryption.ciphertext.ciphertext }
          ]
          content.push(...resolveSprListNodes(prepared.map(recipient => recipient.message), customNodes))
          const hasNativeFlow = prepared.some(recipient => (
            recipient.message?.interactiveMessage?.nativeFlowMessage
          ))
          if (hasNativeFlow) {
            // O dispatcher normal do Zapo cria este companion automaticamente.
            // Como o SPR publica a stanza diretamente, precisamos anunciá-lo
            // aqui para o cliente renderizar single_select/Native Flow.
            content.push({
              tag: 'biz',
              attrs: {},
              content: [{
                tag: 'interactive',
                attrs: {
                  type: 'native_flow',
                  v: '1'
                },
                content: [{
                  tag: 'native_flow',
                  attrs: {
                    v: '9',
                    name: 'mixed'
                  },
                  content: undefined
                }]
              }]
            })
          }
          if (deviceIdentity) content.push({ tag: 'device-identity', attrs: {}, content: deviceIdentity })
          if (Array.isArray(customNodes)) {
            content.push(...customNodes.filter((item) => item?.tag && item?.attrs))
          }

          const node = {
            tag: 'message',
            attrs: {
              to: groupJid,
              // Group lists require the SDK's complete media/list/biz envelope.
              // The shared encrypted fallback still contains no private rows.
              type: listEnvelope ? 'media' : 'text',
              id: messageId,
              addressing_mode: addressingMode || 'pn'
            },
            content
          }
          if (additionalAttributes.edit === '1') node.attrs.edit = '1'
          // Sender revoke explicitly requested by a private SPR operation.
          if (additionalAttributes.edit === '7') {
            if (!prepared.every(recipient => recipient.message?.protocolMessage?.type === 0 && recipient.message.protocolMessage.key?.fromMe === true)) throw new Error('SPR sender revoke exige protocolo próprio.');
            node.attrs.edit = '7'
          }
          const relayAck = await deps.messageClient.publishNode(node)
          if (config.debug.enabled === true && config.debug.spr === true) console.log(`${progressPrefix} ${progressKind}: transporte processou ${recipients.length}/${recipients.length} • ${Date.now() - progressStarted}ms • grupo ${groupJid} • entrega no aparelho não confirmada`)

          await deps.senderKeyManager.markSenderKeyDistributed(
            groupJid, groupEncryption.keyId, targets.map((target) => target.address)
          )

          let editMessageId = null
          if (autoEdit && additionalAttributes.edit !== '1') {
            try {
              await new Promise(resolve => setTimeout(resolve, 1000))
              const edit = await this.sendPersonalizedGroup({
                groupJid,
                addressingMode,
                hideFallback: true,
                hideDecryptFail,
                deviceMode,
                recipients: prepared.map(recipient => ({
                  jid: recipient.jid,
                  message: buildSprEditMessage(appendSprEditText(recipient.message, autoEditSuffix), groupJid, messageId, toUserJid(senderJid))
                })),
                additionalAttributes: { edit: '1' }
              })
              editMessageId = edit.messageId
            } catch (error) {
              console.warn('[SPR AUTOEDIT] Falha ao editar; mensagem original preservada:', error?.message || error)
            }
          }
          return {
            messageId,
            editMessageId,
            skippedRecipientCount,
            recipientCount: prepared.length,
            deviceCount: participantNodes.length,
            relayAck,
            fallbackId: messageId
          }
        }
      }
    }
  })
}
import { applyCommandReadDuration } from '../utils/commandReadDuration.js'
