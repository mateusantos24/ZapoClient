// Opus uses a 48 kHz granule clock regardless of the source sample rate.
export function opusSeconds(buf, exact = false) {
  if (!Buffer.isBuffer(buf)) return null
  let skip, serial
  for (let i = 0; i + 27 <= buf.length;) {
    if (buf.toString('ascii', i, i + 4) !== 'OggS' || buf[i + 4] !== 0) return null
    const body = i + 27 + buf[i + 26]
    if (body > buf.length) return null
    let end = body
    for (let j = i + 27; j < body; j++) end += buf[j]
    if (end > buf.length) return null
    if (!i) {
      if (end - body < 19 || buf.toString('ascii', body, body + 8) !== 'OpusHead') return null
      skip = buf.readUInt16LE(body + 10)
      serial = buf.readUInt32LE(i + 14)
    }
    if (buf.readUInt32LE(i + 14) !== serial) return null
    if (buf[i + 5] & 4) {
      const samples = Number(buf.readBigInt64LE(i + 6)) - skip
      return end === buf.length && samples > 0 && samples <= 48000 * 3600
        ? (exact ? samples / 48000 : Math.max(1, Math.ceil(samples / 48000 - 0.025))) : null
    }
    i = end
  }
  return null
}
