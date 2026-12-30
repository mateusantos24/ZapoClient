import { inflateRawSync } from 'node:zlib'

export const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024
const MAX_EXPANDED_BYTES = 96 * 1024 * 1024
const MAX_ENTRY_BYTES = 32 * 1024 * 1024
const supported = /\.(webp|png|jpe?g|gif|avif|mp4|mov|webm|mkv|3gp|tgs|json|lottie|was)$/i

export function stickerArchiveLimit(args = []) {
  const value = args.find(arg => /^\d+$/.test(String(arg)))
  if (value === undefined) return 100
  const count = Number(value)
  if (!Number.isSafeInteger(count) || count < 1 || count > 100) throw Error('Use /s 1 até /s 100 para escolher quantas figurinhas incluir do ZIP.')
  return count
}

export function isStickerZip(media) {
  if (/\.(lottie|was)$/i.test(media?.fileName || '')) return false
  return /\.zip$/i.test(media?.fileName || '') || /^(application\/(zip|x-zip-compressed))$/i.test(media?.mimetype || '')
    || (media?.type === 'document' && media?.buffer?.length >= 4 && media.buffer.readUInt32LE(0) === 0x04034b50 && !/\.(lottie|was)$/i.test(media?.fileName || ''))
}

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
  return value >>> 0
})
function crc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff]
  return (crc ^ 0xffffffff) >>> 0
}

export function createStickerArchive(entries, { maxEntries = 100 } = {}) {
  const local = [], central = []; let offset = 0
  if (!Number.isInteger(maxEntries) || maxEntries < 1 || maxEntries > 255 || !entries.length || entries.length > maxEntries) throw Error(`O ZIP de saída deve conter de 1 a ${maxEntries} arquivos.`)
  for (const entry of entries) {
    const name = Buffer.from(entry.fileName), data = entry.media, crc = crc32(data)
    const header = Buffer.alloc(30), index = Buffer.alloc(46)
    header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x800, 6)
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(name.length, 26)
    index.writeUInt32LE(0x02014b50); index.writeUInt16LE(20, 4); index.writeUInt16LE(20, 6); index.writeUInt16LE(0x800, 8)
    index.writeUInt32LE(crc, 16); index.writeUInt32LE(data.length, 20); index.writeUInt32LE(data.length, 24); index.writeUInt16LE(name.length, 28); index.writeUInt32LE(offset, 42)
    local.push(header, name, data); central.push(index, name); offset += header.length + name.length + data.length
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, directory, end])
}

// Read bounded entries in memory. Never execute contents or extract paths to disk.
export function readStickerArchive(bytes, limit = 100, extensions = supported) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 22 || bytes.length > MAX_ARCHIVE_BYTES) throw Error('ZIP vazio, inválido ou acima de 64 MB.')
  if (!Number.isInteger(limit) || limit < 1 || limit > 512) throw Error('A leitura do ZIP permite até 512 arquivos.')
  let end = bytes.length - 22
  const minimum = Math.max(0, bytes.length - 65557)
  for (; end >= minimum; end--) {
    if (bytes.readUInt32LE(end) === 0x06054b50 && end + 22 + bytes.readUInt16LE(end + 20) === bytes.length) break
  }
  if (end < minimum) throw Error('Índice ZIP não encontrado.')
  const count = bytes.readUInt16LE(end + 10), start = bytes.readUInt32LE(end + 16)
  if (bytes.readUInt16LE(end + 4) || bytes.readUInt16LE(end + 6) || bytes.readUInt16LE(end + 8) !== count
    || !count || count > 512 || start + bytes.readUInt32LE(end + 12) !== end) throw Error('ZIP dividido, ZIP64 ou índice muito grande não é suportado.')
  let at = start, total = 0
  const entries = [], names = new Set()
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || bytes.readUInt32LE(at) !== 0x02014b50) throw Error('Índice ZIP truncado.')
    const flags = bytes.readUInt16LE(at + 8), method = bytes.readUInt16LE(at + 10)
    const crc = bytes.readUInt32LE(at + 16), compressed = bytes.readUInt32LE(at + 20), size = bytes.readUInt32LE(at + 24)
    const nameSize = bytes.readUInt16LE(at + 28), next = at + 46 + nameSize + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32)
    const local = bytes.readUInt32LE(at + 42)
    if (next > end || flags & 1 || ![0, 8].includes(method) || size > MAX_ENTRY_BYTES || (total += size) > MAX_EXPANDED_BYTES) throw Error('ZIP protegido, incompatível ou acima dos limites de extração.')
    const name = bytes.toString('utf8', at + 46, at + 46 + nameSize).replace(/\\/g, '/')
    if (!name || name.includes('\0') || name.startsWith('/') || /^[a-z]:/i.test(name) || name.split('/').includes('..') || names.has(name)) throw Error('Nome de arquivo ZIP inválido ou repetido.')
    names.add(name)
    if (local + 30 > start || bytes.readUInt32LE(local) !== 0x04034b50 || bytes.readUInt16LE(local + 8) !== method
      || bytes.readUInt16LE(local + 6) & 1) throw Error('Entrada ZIP inválida.')
    const dataStart = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28)
    if (dataStart + compressed > start) throw Error('Arquivo ZIP incompleto.')
    if (extensions.test(name) && !name.startsWith('__MACOSX/')) entries.push({ name, size, compressed, dataStart, method, crc })
    at = next
  }
  if (at !== end) throw Error('Índice ZIP inconsistente.')
  entries.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
  if (!entries.length) throw Error('O ZIP não contém WebP, imagens, vídeos ou animações TGS/Lottie compatíveis.')
  return {
    total: entries.length,
    entries: entries.slice(0, limit).map(entry => {
      const encoded = bytes.subarray(entry.dataStart, entry.dataStart + entry.compressed)
      const buffer = entry.method === 8 ? inflateRawSync(encoded, { maxOutputLength: Math.max(1, entry.size) }) : encoded
      if (buffer.length !== entry.size || crc32(buffer) !== entry.crc) throw Error(`Arquivo corrompido no ZIP: ${entry.name}`)
      return { name: entry.name, buffer, type: /\.(mp4|mov|webm|mkv|3gp)$/i.test(entry.name) ? 'video' : 'image' }
    })
  }
}
