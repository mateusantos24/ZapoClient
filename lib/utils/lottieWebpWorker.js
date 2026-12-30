const trace = (stage, details) => { if (workerData.debug === true) parentPort.postMessage({ debug: { stage, details } }) }
import { parentPort, workerData } from 'node:worker_threads'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { gunzipSync } from 'node:zlib'
import path from 'node:path'
import sharp from 'sharp'
import { DotLottie } from '@lottiefiles/dotlottie-web'
import { readStickerArchive } from './stickerArchive.js'
import { resizeLottieFrames } from './resizeLottieFrames.js'

const MAX_JSON = 8 * 1024 * 1024
let player
// Bun may otherwise end an idle worker while WASM initialization is pending.
const keepAlive = setInterval(() => {}, 1000)
try {
  let input = Buffer.from(workerData.buffer), files = []
  if (input[0] === 0x1f && input[1] === 0x8b) input = gunzipSync(input, { maxOutputLength: MAX_JSON })
  else if (input.length >= 4 && input.readUInt32LE(0) === 0x04034b50) {
    files = readStickerArchive(input, 100, /\.(json|png|jpe?g|webp)$/i).entries
    const animation = files.find(f => /(^|\/)animation\.json$/i.test(f.name))
      || files.find(f => /^(animations|a)\/.*\.json$/i.test(f.name))
    if (!animation) throw Error('O pacote Lottie não contém uma animação JSON reconhecida.')
    input = animation.buffer
    workerData.name = animation.name
  }
  if (input.length > MAX_JSON) throw Error('Animação JSON acima de 8 MB.')
  const data = JSON.parse(input.toString('utf8'))
  if (!Array.isArray(data.layers) || !Number.isFinite(data.fr) || data.fr < 1 || data.fr > 120
    || !Number.isFinite(data.op) || !Number.isFinite(data.ip) || data.op <= data.ip
    || !(data.w > 0 && data.w <= 4096 && data.h > 0 && data.h <= 4096)) throw Error('Arquivo não é uma animação Lottie válida.')
  // Embed archive images locally; the renderer must never fetch external assets.
  let nodes = 0
  function validate(value, depth = 0) {
    if (++nodes > 150000 || depth > 64) throw Error('Animação complexa demais.')
    if (!value || typeof value !== 'object') return
    if (typeof value.p === 'string') {
      if (!value.p.startsWith('data:image/')) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(workerData.name || ''), value.u || '', value.p))
        const asset = files.find(f => f.name === target || f.name === `${value.u || ''}${value.p}`)
        if (!asset || asset.buffer.length > 2 * 1024 * 1024) throw Error('Lottie com imagem externa ou ausente não é suportada.')
        const meta = awaitImageType(asset.name)
        value.p = `data:${meta};base64,${asset.buffer.toString('base64')}`
      }
      value.u = ''; value.e = 1
    }
    for (const child of Object.values(value)) if (child && typeof child === 'object') validate(child, depth + 1)
  }
  function awaitImageType(name) { return /\.png$/i.test(name) ? 'image/png' : /\.webp$/i.test(name) ? 'image/webp' : 'image/jpeg' }
  validate(data)
  const require = createRequire(import.meta.url)
  const wasm = await readFile(require.resolve('@lottiefiles/dotlottie-web/dotlottie-player.wasm'))
  DotLottie.setWasmUrl(`data:application/wasm;base64,${wasm.toString('base64')}`)
  // No network access is needed or allowed by this worker.
  const originalFetch = globalThis.fetch
  globalThis.fetch = (url, ...args) => {
    if (!String(url).startsWith('data:application/wasm;base64,')) throw Error('Recurso externo bloqueado na animação.')
    return originalFetch(url, ...args)
  }
  player = new DotLottie({ canvas: { width: 512, height: 512 }, data, autoplay: false,
    layout: { fit: 'contain', align: [0.5, 0.5] }, renderConfig: { autoResize: false, freezeOnOffscreen: false, devicePixelRatio: 1 } })
  await new Promise((resolve, reject) => {
    player.addEventListener('load', resolve)
    player.addEventListener('loadError', () => reject(Error('Não consegui renderizar a animação Lottie.')))
  })
  const seconds = Math.min(10, (data.op - data.ip) / data.fr)
  trace('animation', { sourceFps: data.fr, width: data.w, height: data.h, durationSeconds: seconds, limitBytes: 490 * 1024 })
  let output
  let cachedRaw, cachedFps
  // Encode each frame-rate profile once. Re-encoding every profile at three
  // qualities made full Telegram packs far slower than a single-animation test.
  const fpsChoices = workerData.highQuality && workerData.autoFps ? [...new Set([workerData.fps || 60, 40, 30, 25, 20].filter(fps => fps <= (workerData.fps || 60)))] : [workerData.fps || 60]
  const profiles = workerData.target === 'image' ? [{fps:1,quality:95,size:512,still:true}]
    : workerData.target === 'video' ? [{fps:workerData.fps || 60,quality:85,size:512}]
    : workerData.highQuality
    ? fpsChoices.flatMap(fps => [
        ...[85, 70, 55, 40].map(quality => ({ fps, quality, size: 512 })),
        ...[384, 320, 256, 192, 128].map(size => ({ fps, quality: 55, size }))
      ])
    : [{ fps: 12, quality: 60 }, { fps: 8, quality: 50 }, { fps: 6, quality: 35 }]
  for (const { fps, quality, size = 512, still = false } of profiles) {
    const count = still ? 1 : Math.max(2, Math.ceil(seconds * fps))
    const delay = Array.from({ length: count }, (_, i) => Math.max(8, Math.round((i + 1) * seconds * 1000 / count) - Math.round(i * seconds * 1000 / count)))
    if (cachedFps !== fps) {
    if (workerData.autoFps) parentPort.postMessage({ progress: { stage: 'attempt', attempt: fpsChoices.indexOf(fps) + 1, total: fpsChoices.length, fps } })
    // One frame buffer, including the 60 FPS profile (max 600 frames).
    cachedRaw = Buffer.alloc(512 * 512 * 4 * count)
    for (let i = 0; i < count; i++) {
      player.setFrame(i * seconds * data.fr / count)
      if (player.buffer?.length !== 512 * 512 * 4) throw Error('Quadro Lottie inválido.')
      cachedRaw.set(player.buffer, i * 512 * 512 * 4)
    }
    cachedFps = fps
    }
    const attemptStarted = Date.now()
    trace('attempt', { fps, frames: count, size, quality, rawFrameBytes: cachedRaw.length })
    const resizedRaw = await resizeLottieFrames(cachedRaw,count,size)
    const encoder = sharp(resizedRaw, { raw: { width: size, height: size * count, channels: 4, pageHeight: size }, limitInputPixels: 160 * 1024 * 1024 })
    output = await encoder.webp({ quality, effort: 3, loop: 0, delay }).timeout({ seconds: 30 }).toBuffer()
    trace('encoded', { fps, frames: count, size, quality, outputBytes: output.length, elapsedMs: Date.now() - attemptStarted, fits: output.length <= 490 * 1024 })
    if (workerData.target === 'image' || workerData.target === 'video' || output.length <= 490 * 1024) break
  }
  if (!output || ((!workerData.target || workerData.target === 'sticker') && output.length > 490 * 1024)) throw Error(workerData.highQuality ? (workerData.autoFps ? `A animação não coube em 490 KB após tentar ${fpsChoices.join(', ')} FPS.` : `A animação não coube em 490 KB mantendo ${workerData.fps || 60} FPS. Tente /lottie com um FPS menor.`) : 'Não consegui reduzir a animação para 500 KB.')
  if (workerData.autoFps) parentPort.postMessage({ progress: { stage: 'complete', fps: cachedFps, outputBytes: output.length } })
  parentPort.postMessage({ buffer: output })
} catch (error) {
  parentPort.postMessage({ error: error.message })
} finally { player?.destroy(); clearInterval(keepAlive) }
