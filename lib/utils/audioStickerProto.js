import { proto } from 'zapo-js'

const Writer = proto.Message.encode({}).constructor
const PATCHED = Symbol.for('chrysalis.proto.audioStickerMessage')
const MESSAGE_AUDIO_STICKER_FIELD = 134
const STICKER_AUDIO_FIELD = 26
const FUTURE_PROOF_MESSAGE_FIELD = 1
const MESSAGE_STICKER_FIELD = 26
const DECODE_PATCHED = Symbol.for('chrysalis.proto.audioStickerDecode')
const STICKER_ENCODE_PATCHED = Symbol.for('chrysalis.proto.stickerAudioEncode')

function extraBytes(buffer, wanted) {
  let pos = 0
  const read = () => {
    let value = 0
    for (let shift = 0; shift < 70; shift += 7) {
      if (pos >= buffer.length) throw Error('Truncated protobuf')
      const byte = buffer[pos++]
      value += (byte & 127) * 2 ** shift
      if (!(byte & 128)) return value
    }
    throw Error('Invalid protobuf')
  }
  let found
  while (pos < buffer.length) {
    const tag = read(), field = Math.floor(tag / 8), wire = tag & 7
    if (wire === 2) {
      const length = read(), end = pos + length
      if (!Number.isSafeInteger(end) || end > buffer.length) throw Error('Truncated field')
      if (field === wanted) found = buffer.subarray(pos, end)
      pos = end
    } else if (wire === 0) read()
    else if (wire === 1) pos += 8
    else if (wire === 5) pos += 4
    else return undefined
  }
  return found
}

export function installAudioStickerDecodeSupport() {
  if (proto.Message[DECODE_PATCHED]) return
  for (const [schema, name, field, child] of [
    [proto.Message, 'audioStickerMessage', MESSAGE_AUDIO_STICKER_FIELD, proto.Message.FutureProofMessage],
    [proto.Message.StickerMessage, 'audioMessage', STICKER_AUDIO_FIELD, proto.Message.AudioMessage]
  ]) {
    const original = schema.decode
    schema.decode = function (input, length, ...rest) {
      const reader = input?.buf ? input : null
      const start = reader?.pos || 0
      const result = original.call(this, input, length, ...rest)
      if (!result[name]) {
        try {
          const bytes = result.$unknowns?.length ? Buffer.concat(result.$unknowns)
            : reader ? reader.buf.subarray(start, reader.pos) : input.subarray(0, length ?? input.length)
          const value = extraBytes(bytes, field)
          if (value) result[name] = child.decode(value)
          // Companion clients can wrap a sticker pack (86) in field 142 → message (1).
          if (schema === proto.Message && !result.stickerPackMessage && !Object.keys(result).some(k => k !== 'messageContextInfo' && k !== '$unknowns')) {
            const wrapper = extraBytes(bytes, 142)
            const inner = wrapper && extraBytes(wrapper, 1)
            const payload = inner && extraBytes(inner, 86)
            if (payload && payload.length <= 1048576) {
              const pack = proto.Message.StickerPackMessage.decode(payload)
              if (pack.stickers?.length && pack.stickers.length <= 255 && pack.stickerPackId) result.stickerPackMessage = pack
            }
          }
        } catch { /* Keep the SDK's successfully decoded standard fields. */ }
      }
      return result
    }
  }
  Object.defineProperty(proto.Message, DECODE_PATCHED, { value: true })
}

function fieldBytes(fieldNumber, value) {
  const writer = new Writer()
  writer.uint32((fieldNumber << 3) | 2).bytes(value)
  return writer.finish()
}

function withoutUnknownField(unknowns = [], field) {
  return unknowns.filter(bytes => {
    let tag = 0
    for (let i = 0; i < Math.min(bytes.length, 5); i++) {
      tag += (bytes[i] & 127) * 2 ** (7 * i)
      if (!(bytes[i] & 128)) return Math.floor(tag / 8) !== field
    }
    return true
  })
}

/**
 * The installed Zapo proto predates WhatsApp's sound-sticker fields. Add the
 * two wire fields while retaining Zapo's normal encryption, fan-out and ACK.
 */
export function installAudioStickerProtoSupport() {
  installAudioStickerDecodeSupport()
  if (!proto.Message.StickerMessage[STICKER_ENCODE_PATCHED]) {
    const encodeSticker = proto.Message.StickerMessage.encode
    proto.Message.StickerMessage.encode = function (sticker, writer, ...rest) {
      let descriptor = sticker
      if (sticker?.contextInfo?.audioStickerCompatibility === true) {
        const { audioStickerCompatibility, ...contextInfo } = sticker.contextInfo
        // iEnz reference: ContextInfo field 82 contains varint 13001 as bytes.
        const marker = new Writer().uint32(13001).finish()
        const unknown = fieldBytes(82, marker)
        contextInfo.$unknowns = [...(contextInfo.$unknowns || []), unknown]
        descriptor = { ...sticker, contextInfo }
      }
      if (sticker?.audioMessage && descriptor.$unknowns?.length) descriptor = {
        ...descriptor, $unknowns: withoutUnknownField(descriptor.$unknowns, STICKER_AUDIO_FIELD)
      }
      const encoded = encodeSticker.call(this, descriptor, writer, ...rest)
      if (sticker?.audioMessage) {
        encoded.uint32((STICKER_AUDIO_FIELD << 3) | 2).bytes(
          proto.Message.AudioMessage.encode(sticker.audioMessage, new Writer()).finish())
      }
      return encoded
    }
    Object.defineProperty(proto.Message.StickerMessage, STICKER_ENCODE_PATCHED, { value: true })
  }
  if (proto.Message[PATCHED]) return
  const originalEncode = proto.Message.encode
  if (typeof proto.Message.AudioMessage?.encode !== 'function') {
    throw new Error('O schema local não oferece o codificador AudioMessage necessário.')
  }

  proto.Message.encode = function encodeWithAudioSticker(message, writer, ...rest) {
    const audioSticker = message?.audioStickerMessage
    if (!audioSticker) return originalEncode.call(this, message, writer, ...rest)

    const audio = audioSticker?.message?.stickerMessage?.audioMessage
    if (!audio) throw new Error('Payload de figurinha de áudio incompleto.')

    const originalSticker = audioSticker.message.stickerMessage
    // Zapo may add quote, forwarding or group-expiry context to the in-memory
    // classification alias. Carry that context into the single wrapped body.
    const sticker = message.stickerMessage?.contextInfo
      ? { ...originalSticker, contextInfo: { ...originalSticker.contextInfo, ...message.stickerMessage.contextInfo } }
      : originalSticker
    const stickerBytes = proto.Message.StickerMessage.encode(sticker, new Writer()).finish()
    // FutureProof.message is a Message, not a StickerMessage. Its sticker
    // descriptor must be wrapped in field 26 before adding field 26 (audio).
    const inner = { ...audioSticker.message }
    delete inner.stickerMessage
    const innerBytes = Buffer.concat([originalEncode.call(this, inner, new Writer(), ...rest).finish(), fieldBytes(MESSAGE_STICKER_FIELD, stickerBytes)])
    const futureProofBytes = fieldBytes(FUTURE_PROOF_MESSAGE_FIELD, innerBytes)
    const knownFields = { ...message }
    delete knownFields.audioStickerMessage
    if (knownFields.$unknowns?.length) knownFields.$unknowns = withoutUnknownField(knownFields.$unknowns, MESSAGE_AUDIO_STICKER_FIELD)

    // Classification already read the in-memory descriptor. Do not put two
    // competing message bodies on the wire; the reference sends only 134.
    delete knownFields.stickerMessage
    const encoded = originalEncode.call(this, knownFields, writer, ...rest)
    encoded.uint32((MESSAGE_AUDIO_STICKER_FIELD << 3) | 2).bytes(futureProofBytes)
    return encoded
  }

  Object.defineProperty(proto.Message, PATCHED, { value: true })
}
