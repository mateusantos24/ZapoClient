// One atomic anti-delete cache item holds both independently encrypted media.
const MAGIC = Buffer.from('ADSAUD01')
export function packAudioSticker(sticker, audio, maxBytes) {
  sticker = Buffer.from(sticker); audio = Buffer.from(audio)
  if (!sticker.length || !audio.length || sticker.length + audio.length + 12 > maxBytes) throw Error('Figurinha e áudio excedem o limite de cache.')
  const header = Buffer.alloc(12); MAGIC.copy(header); header.writeUInt32BE(sticker.length, 8)
  return Buffer.concat([header, sticker, audio])
}
export function unpackAudioSticker(input) {
  const bytes = Buffer.from(input)
  if (bytes.length < 14 || !bytes.subarray(0, 8).equals(MAGIC)) throw Error('O cache antigo não contém imagem e áudio completos dessa figurinha.')
  const size = bytes.readUInt32BE(8)
  if (!size || size >= bytes.length - 12) throw Error('Cache de figurinha com áudio incompleto.')
  return { sticker: bytes.subarray(12, 12 + size), audio: bytes.subarray(12 + size) }
}
