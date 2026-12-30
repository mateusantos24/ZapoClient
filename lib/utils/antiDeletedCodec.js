import { deserialize } from 'node:v8'

// Explicit wire format: node:v8 uses incompatible binary formats in Node and Bun.
export const AD_RECORD_HEADER = 'ADJSON1\n'
const header = Buffer.from(AD_RECORD_HEADER)
const magic = Buffer.from('ADJSON')
const viewTypes = new Map([
  Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array,
  Int32Array, Uint32Array, Float32Array, Float64Array, BigInt64Array,
  BigUint64Array, DataView,
  ...(typeof globalThis.Float16Array === 'function' ? [globalThis.Float16Array] : [])
].map(Type => [Type.name, Type]))
const invalid = () => { throw new Error('Formato de registro Anti-Deleted inválido ou incompatível.') }

export function encodeADRecord(value) {
  const references = new Map()
  function visit(value) {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
    if (value === undefined) return ['u']
    if (typeof value === 'bigint') return ['i', String(value)]
    if (typeof value === 'number') {
      return Number.isFinite(value) && !Object.is(value, -0) ? value : ['n', String(value === 0 ? '-0' : value)]
    }
    if (typeof value !== 'object') throw new TypeError('Tipo não persistível no Anti-Deleted.')
    if (references.has(value)) return ['r', references.get(value)]
    const id = references.size
    references.set(value, id)
    if (Buffer.isBuffer(value)) return ['b', id, value.toString('base64')]
    if (value instanceof ArrayBuffer) return ['t', id, Buffer.from(value).toString('base64')]
    if (ArrayBuffer.isView(value)) {
      const type = value.constructor?.name
      if (!viewTypes.has(type)) throw new TypeError('Tipo binário não suportado no Anti-Deleted.')
      return ['v', id, type, visit(value.buffer), value.byteOffset, value instanceof DataView ? value.byteLength : value.length]
    }
    if (value instanceof Date) return ['d', id, visit(value.getTime())]
    if (value instanceof Map) return ['m', id, [...value].map(([key, entry]) => [visit(key), visit(entry)])]
    if (value instanceof Set) return ['s', id, [...value].map(visit)]
    const entries = Object.keys(value).map(key => [key, visit(value[key])])
    return Array.isArray(value) ? ['a', id, value.length, entries] : ['o', id, entries]
  }
  return Buffer.concat([header, Buffer.from(JSON.stringify(visit(value)))])
}

export function decodeADRecord(bytes) {
  const input = Buffer.from(bytes)
  if (!input.subarray(0, header.length).equals(header)) {
    if (input.subarray(0, magic.length).equals(magic)) invalid()
    return deserialize(input)
  }
  let root
  try { root = JSON.parse(input.subarray(header.length).toString('utf8')) }
  catch { invalid() }
  const references = new Map()
  const declared = new Set()
  const integer = value => Number.isSafeInteger(value) && value >= 0
  const binary = value => {
    if (typeof value !== 'string' || value.length % 4 !== 0) invalid()
    const contentLength = value.length - (value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0)
    if (/[^A-Za-z0-9+/]/.test(value.slice(0, contentLength))) invalid()
    return Buffer.from(value, 'base64')
  }
  const properties = (target, entries) => {
    if (!Array.isArray(entries)) invalid()
    const keys = new Set()
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' || keys.has(entry[0]) || (Array.isArray(target) && entry[0] === 'length')) invalid()
      keys.add(entry[0])
      Object.defineProperty(target, entry[0], { value: visit(entry[1]), writable: true, enumerable: true, configurable: true })
    }
    return target
  }
  function visit(node) {
    if (node === null || typeof node === 'string' || typeof node === 'boolean') return node
    if (typeof node === 'number' && Number.isFinite(node)) return node
    if (!Array.isArray(node)) invalid()
    const [tag, id] = node
    if (tag === 'u' && node.length === 1) return undefined
    if (tag === 'i' && node.length === 2 && typeof id === 'string' && /^-?\d+$/.test(id)) return BigInt(id)
    if (tag === 'n' && node.length === 2 && ['-0', 'NaN', 'Infinity', '-Infinity'].includes(id)) return Number(id)
    if (tag === 'r' && node.length === 2 && integer(id) && references.has(id)) return references.get(id)
    if (!integer(id) || declared.has(id)) invalid()
    declared.add(id)
    let value
    if (tag === 'b' && node.length === 3) value = binary(node[2])
    else if (tag === 't' && node.length === 3) {
      const data = binary(node[2])
      value = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
    } else if (tag === 'v' && node.length === 6 && viewTypes.has(node[2]) && integer(node[4]) && integer(node[5])) {
      const data = visit(node[3])
      if (!(data instanceof ArrayBuffer)) invalid()
      try { value = new (viewTypes.get(node[2]))(data, node[4], node[5]) }
      catch { invalid() }
    } else if (tag === 'd' && node.length === 3) {
      const time = visit(node[2])
      if (typeof time !== 'number') invalid()
      value = new Date(time)
    } else if (tag === 'o' && node.length === 3) {
      value = {}
      references.set(id, value)
      return properties(value, node[2])
    } else if (tag === 'a' && node.length === 4 && integer(node[2]) && node[2] <= 0xffffffff) {
      value = new Array(node[2])
      references.set(id, value)
      return properties(value, node[3])
    } else if (tag === 'm' && node.length === 3 && Array.isArray(node[2])) {
      value = new Map()
      references.set(id, value)
      for (const pair of node[2]) {
        if (!Array.isArray(pair) || pair.length !== 2) invalid()
        value.set(visit(pair[0]), visit(pair[1]))
      }
      return value
    } else if (tag === 's' && node.length === 3 && Array.isArray(node[2])) {
      value = new Set()
      references.set(id, value)
      for (const item of node[2]) value.add(visit(item))
      return value
    } else invalid()
    references.set(id, value)
    return value
  }
  return visit(root)
}
