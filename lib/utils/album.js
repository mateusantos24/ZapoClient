import {createMediaProcessor} from '@zapo-js/media-utils'
const FFMPEG_BIN='ffmpeg',FFPROBE_BIN='ffprobe'
const config={}

function albumDebug(...args) {
  if (config.debug?.album === true) console.log(...args)
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

const mediaProcessor = createMediaProcessor({
  ffmpegPath: FFMPEG_BIN,
  ffprobePath: FFPROBE_BIN
})

async function toBuffer(source) {
  if (Buffer.isBuffer(source)) return source
  if (source instanceof Uint8Array) return Buffer.from(source)

  const chunks = []
  for await (const chunk of source) {
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

async function mediaMetadata(type, source) {
  try {
    if (type === 'video') {
      const [thumbnail, probe] = await Promise.all([
        mediaProcessor.generateVideoThumbnail(source, 100),
        mediaProcessor.probeMedia(source)
      ])
      return {
        ...(thumbnail?.jpegThumbnail
          ? {
              jpegThumbnail: thumbnail.jpegThumbnail
            }
          : {}),
        ...(probe?.width !== undefined ? { width: probe.width } : {}),
        ...(probe?.height !== undefined ? { height: probe.height } : {}),
        ...(probe?.durationSeconds !== undefined
          ? {
              seconds: Math.max(1, Math.floor(probe.durationSeconds))
            }
          : {})
      }
    }

    const thumbnail = await mediaProcessor.generateImageThumbnail(source, 100)
    return {
      ...(thumbnail?.jpegThumbnail
        ? {
            jpegThumbnail: thumbnail.jpegThumbnail
          }
        : {}),
      ...(thumbnail?.width !== undefined ? { width: thumbnail.width } : {}),
      ...(thumbnail?.height !== undefined ? { height: thumbnail.height } : {})
    }
  } catch (error) {
    console.warn(`[ALBUM] Metadados ${type} não gerados: ${error.message}`)
    return {}
  }
}

export async function prepareMedia(client, media) {
  if (media?.uploaded) return { descriptor: media.uploaded }
  const type = media?.type
  const source = typeof media.media === 'string' ? media.media : await toBuffer(media.media)
  const metadata = await mediaMetadata(type, source)
  const descriptor = await messageUploader(client)(source, {
    type,
    mimetype: media.mimetype || (type === 'video' ? 'video/mp4' : 'image/jpeg')
  })
  return {
    descriptor: {
      ...descriptor,
      ...metadata
    }
  }
}

function messageUploader(client) {
  if (typeof client?.message?.upload !== 'function') {
    throw new Error('O cliente Zapo atual não disponibilizou message.upload().')
  }
  return client.message.upload.bind(client.message)
}

export async function sendMedia(client, jid, media, options = {}) {
  const type = media?.type
  if (type !== 'image' && type !== 'video') {
    throw new Error(`Mídia inválida: ${type}`)
  }

  const { descriptor: upload } = await prepareMedia(client, media)

  const payload = type === 'image'
    ? { imageMessage: { ...upload } }
    : { videoMessage: { ...upload } }

  if (media.caption) {
    payload[type === 'image' ? 'imageMessage' : 'videoMessage'].caption = media.caption
  }
  if (type === 'video' && media.gifPlayback) {
    payload.videoMessage.gifPlayback = true
  }

  return client.message.send(jid, payload, options)
}

export default async function sendAlbum(
  client,
  jid,
  medias,
  options = {}
) {
  if (!Array.isArray(medias) || medias.length < 2) {
    throw new Error('Álbum precisa de pelo menos 2 mídias.')
  }

  const delayTime = options.delay ?? 400
  const beforeSend = options.beforeSend
  const onMediaSent = options.onMediaSent
  const sendOptions = { ...options }
  delete sendOptions.albumSessionId
  delete sendOptions.albumParticipant
  delete sendOptions.requireAlbum
  delete sendOptions.viewOnceItems
  delete sendOptions.delay
  delete sendOptions.beforeSend
  delete sendOptions.onMediaSent

  const images = medias.filter(
    media => media.type === 'image'
  )

  const videos = medias.filter(
    media => media.type === 'video'
  )

  albumDebug(
    `[ALBUM] images=${images.length} videos=${videos.length}`
  )

  const uploaded = []

  for (const [index, media] of medias.entries()) {
    const type = media?.type
    if (type !== 'image' && type !== 'video') {
      throw new Error(`Mídia ${index + 1} inválida: ${type}`)
    }

    albumDebug(`[ALBUM] Upload ${index + 1}/${medias.length}: ${type}`)
    const { descriptor } = await prepareMedia(client, media)
    albumDebug(
      `[ALBUM] Metadados ${index + 1}: ${descriptor.width || '?'}x${descriptor.height || '?'} duração=${descriptor.seconds || '-'}s thumbnail=${descriptor.jpegThumbnail ? 'sim' : 'não'}`
    )
    uploaded.push({
      descriptor,
      media,
      type
    })
  }

  albumDebug('[ALBUM] Enviando albumMessage...')

  /*
   * IMPORTANTE:
   *
   * Zapo retorna:
   *
   * {
   *   id: '3EB0...',
   *   attempts: 1,
   *   ackNode: ...
   * }
   *
   * Não retorna:
   *
   * {
   *   key: {
   *     id: '...'
   *   }
   * }
   */

  await beforeSend?.()
  let albumResult
  let parentError = null
  try { albumResult = await client.message.send(
    jid,
    {
      albumMessage: {
        expectedImageCount: images.length,
        expectedVideoCount: videos.length
      }
    },
    sendOptions
  ) } catch (error) { parentError = error }

  albumDebug('[ALBUM] Retorno do send:', { id: albumResult?.key?.id || albumResult?.id, attempts: albumResult?.attempts })

  const albumId = albumResult?.key?.id || albumResult?.id || albumResult?.messageId
  if (parentError || !albumId) {
    if (options.requireAlbum || options.viewOnceItems) throw parentError || new Error('Álbum sem ID. Teste interrompido.')
    // Only the empty parent may have arrived. No child media has been sent,
    // so individual fallback cannot duplicate an earlier media delivery.
    console.warn('[ALBUM] Pai não confirmado; enviando mídias individuais pelo mesmo transporte.')
    const results = []
    for (const [index, item] of uploaded.entries()) {
      await beforeSend?.()
      const field = item.type === 'image' ? 'imageMessage' : 'videoMessage'
      const message = { [field]: { ...item.descriptor,
        ...(item.media.caption ? { caption: item.media.caption } : {}),
        ...(item.type === 'video' && item.media.gifPlayback ? { gifPlayback: true } : {}) } }
      const result = await client.message.send(jid, message, { ...sendOptions, quote: null })
      results.push(result)
      await onMediaSent?.(result, index)
      await delay(delayTime)
    }
    return { ...results.at(-1), albumFallback: true, mediaResults: results }
  }

  /*
   * Montamos a key que será usada como parentMessageKey
   * nas mídias filhas.
   */
  const albumKey = {
    remoteJid: jid,
    fromMe: true,
    id: albumId,
    ...(options.albumParticipant ? { participant: options.albumParticipant } : {})
  }

  albumDebug(
    `[ALBUM] Álbum criado: ${albumId}`
  )

  /*
   * Agora enviamos cada mídia.
   */
  for (const [index, item] of uploaded.entries()) {
    const { descriptor, media, type } = item
    const mediaMessage =
      type === 'image'
        ? {
            imageMessage: {
              ...descriptor,
              ...(media.caption
                ? {
                    caption: media.caption
                  }
                : {})
            }
          }
        : {
            videoMessage: {
              ...descriptor,
              ...(media.gifPlayback
                ? {
                    gifPlayback: true
                  }
                : {}),
              ...(media.caption
                ? {
                    caption: media.caption
                  }
                : {})
            }
          }

    /*
     * Liga a mídia ao álbum.
     *
     * O messageContextInfo (com messageAssociation) precisa ir no nível
     * SUPERIOR da mensagem, ao lado de imageMessage/videoMessage, igual ao
     * protobuf do WhatsApp. Dentro do imageMessage o campo é ignorado.
     */
    if (options.viewOnceItems) mediaMessage[type + 'Message'].viewOnce = true
    mediaMessage.messageContextInfo = {
      messageAssociation: {
        associationType: 1,
        parentMessageKey: albumKey
      }
    }

    albumDebug(
      `[ALBUM] Enviando mídia ${index + 1}/${medias.length} com parentKey=${albumId}`
    )

    /*
     * O Zapo envia o proto diretamente pelo send().
     *
     * Não usamos:
     * - relayMessage
     * - generateWAMessage
     * - generateWAMessageFromContent
     */
    await beforeSend?.()
    const result = await client.message.send(
      jid,
      mediaMessage,
      {
        ...sendOptions,
        quote: null
      }
    )

    albumDebug(
      `[ALBUM] Mídia ${index + 1}/${medias.length} enviada:`,
      result?.key?.id || result?.id
    )
    await onMediaSent?.(result, index, albumId)

    await delay(delayTime)
  }

  albumDebug(
    `[ALBUM] Álbum finalizado: ${albumId}`
  )

  return {
    id: albumId,
    key: albumKey
  }
}
