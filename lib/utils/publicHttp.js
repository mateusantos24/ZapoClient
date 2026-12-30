import http from 'node:http'
import https from 'node:https'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import axios from 'axios'

export function isPublicAddress(address) {
  const value = String(address).toLowerCase().replace(/^\[|\]$/g, '')
  if (isIP(value) === 4) {
    const [a, b, c] = value.split('.').map(Number)
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113))
  }
  // Only native global-unicast IPv6; mapped, local, transition and reserved ranges fail closed.
  if (isIP(value) !== 6 || value.includes('%')) return false
  const first = Number.parseInt(value.split(':')[0], 16)
  const second = Number.parseInt(value.split(':')[1] || '0', 16)
  return first >= 0x2000 && first <= 0x3fff &&
    !(first === 0x2001 && (second < 0x200 || second === 0xdb8)) && first !== 0x2002 && first !== 0x3fff
}

export function publicHttpUrl(value, allowUrl = () => true) {
  const url = new URL(value)
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
    /(^|\.)(localhost|local|internal)$/i.test(host) ||
    (isIP(host) && !isPublicAddress(host)) || !allowUrl(url)) {
    throw new Error('Destino HTTP privado ou não permitido.')
  }
  return url
}

export function publicLookup(resolve = lookup) {
  return (hostname, options, callback) => {
    resolve(hostname, { all: true, verbatim: true }).then(records => {
      if (!records.length || records.some(record => !isPublicAddress(record.address))) throw new Error('Destino DNS privado ou reservado.')
      const family = typeof options === 'number' ? options : options?.family
      const allowed = records.filter(record => !family || record.family === family)
      if (!allowed.length) throw new Error('Destino DNS indisponível.')
      if (options?.all) callback(null, allowed)
      else callback(null, allowed[0].address, allowed[0].family)
    }).catch(error => callback(error))
  }
}

const safeLookup = publicLookup()
const httpAgent = new http.Agent({ lookup: safeLookup })
const httpsAgent = new https.Agent({ lookup: safeLookup })

export function publicHttpGet(value, options = {}, allowUrl = () => true) {
  const url = publicHttpUrl(value, allowUrl)
  return axios.get(url.href, {
    ...options, proxy: false, httpAgent, httpsAgent,
    // This check is repeated for every redirect; DNS validation occurs at the actual socket lookup.
    beforeRedirect: destination => {
      const host = destination.hostname.includes(':') && !destination.hostname.startsWith('[') ? `[${destination.hostname}]` : destination.hostname
      publicHttpUrl(`${destination.protocol}//${host}:${destination.port || (destination.protocol === 'https:' ? 443 : 80)}${destination.path || '/'}`, allowUrl)
      if (destination.auth) throw new Error('Credenciais em redirecionamento não permitidas.')
    }
  })
}

let mediaDownloads = 0
export async function readLimitedHttpBody(response, maximum) {
  const stream = response.data
  const declared = Number(response.headers?.['content-length'] || 0)
  const chunks = []
  let size = 0
  try {
    if (declared > maximum) throw new Error('Mídia acima do limite de bytes.')
    for await (const chunk of stream) {
      size += chunk.length
      if (size > maximum) throw new Error('Mídia acima do limite de bytes.')
      chunks.push(chunk)
    }
    if (!size) throw new Error('Mídia vazia.')
    return Buffer.concat(chunks, size)
  } finally { stream.destroy() }
}

export async function publicMediaBuffer(url, { maximum = 8 * 1024 * 1024, timeout = 15000 } = {}) {
  if (mediaDownloads >= 4) throw new Error('Downloads ocupados. Tente novamente em instantes.')
  mediaDownloads++
  try {
    const response = await publicHttpGet(url, {
      responseType: 'stream', maxRedirects: 5, timeout,
      signal: AbortSignal.timeout(timeout)
    })
    return { buffer: await readLimitedHttpBody(response, maximum), contentType: String(response.headers['content-type'] || '') }
  } finally { mediaDownloads-- }
}
