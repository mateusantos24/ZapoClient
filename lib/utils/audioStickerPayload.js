import {randomBytes} from 'node:crypto'
const AUDIO_STICKER_MIME='audio/ogg; codecs=opus'
export function audioStickerPayload(uploaded, stickerUpload, seconds = null, visual = {}) {
  const required = ['url', 'directPath', 'mediaKey', 'fileSha256', 'fileEncSha256', 'fileLength']
  const missing = required.filter(field => uploaded?.[field] == null)
  if (missing.length) throw new Error('O upload não retornou os metadados necessários para a figurinha de áudio.')
  if (required.some(field => stickerUpload?.[field] == null)) throw new Error('O upload não retornou os metadados da figurinha visual.')
  // iOS reference: sound sticker inside FutureProofMessage field 134;
  // never emit a second root sticker or inherit the voice-note PTT flag.
  const waveform = Buffer.isBuffer(visual.audioWaveform) && visual.audioWaveform.length === 64
    ? visual.audioWaveform : Buffer.alloc(64)
  const audioMessage = {
    ...uploaded, mimetype: AUDIO_STICKER_MIME,
    ...(Number.isFinite(seconds) && seconds > 0 ? { seconds: Math.ceil(seconds) } : {}), waveform
  }
  delete audioMessage.ptt
  const stickerMessage = {
      ...stickerUpload, mimetype: 'image/webp', width: visual.width ?? 64, height: visual.height ?? 64,
      isAnimated: Boolean(visual.isAnimated),
      ...(visual.pngThumbnail ? { pngThumbnail: visual.pngThumbnail } : {}),
      ...(visual.firstFrameLength ? { firstFrameLength: visual.firstFrameLength } : {}),
      isAvatar: false, isAiSticker: false, isLottie: false, premium: 0,
      ...(visual.quoteContext ? { contextInfo: visual.quoteContext } : {}),
      audioMessage
  }
  const payload = {
    audioStickerMessage: { message: { stickerMessage } },
    messageContextInfo: { messageSecret: randomBytes(32) }
  }
  return payload
}
