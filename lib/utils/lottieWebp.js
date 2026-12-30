import { Worker } from 'node:worker_threads'

import { createLottieProcess } from './lottieWebpProcess.js'

let tail = Promise.resolve(), queued = 0, queuedBytes = 0
const notify = async (callback, info) => { try { await callback?.(info) } catch {} }
export async function lottieToWebp(buffer, name = '', { highQuality = false, fps = 60, autoFps = false, onProgress, target = 'sticker', isolateProcess = typeof process !== 'undefined' && !process.versions.bun } = {}) {
  if (highQuality && (!Number.isInteger(fps) || fps < 1 || fps > 60)) throw Error('Escolha de 1fps a 60fps.')
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > 32 * 1024 * 1024) throw Error('Arquivo Lottie vazio ou acima de 32 MB.')
  if (queued >= 8 || queuedBytes + buffer.length > 64 * 1024 * 1024) throw Error('A fila Lottie está cheia. Tente novamente em alguns instantes.')
  const position = queued++
  queuedBytes += buffer.length
  const previous = tail
  let release
  tail = new Promise(resolve => { release = resolve })
  if (position) void notify(onProgress, { stage: 'queued', position })
  await previous
  const debug = false
  const started = Date.now()
  const trace = (stage, details) => { if (debug) console.log('[LOTTIES]', stage, JSON.stringify(details)) }
  trace('start', { inputBytes: buffer.length, fps, highQuality })
  try {
    return await new Promise((resolve, reject) => {
      const workerData = { buffer, name, highQuality, fps, debug, autoFps, target }
      const worker = isolateProcess ? createLottieProcess(workerData) : new Worker(new URL('./lottieWebpWorker.js', import.meta.url), { workerData, execArgv: [], resourceLimits: { maxOldGenerationSizeMb: 192 } })
      const timer = setTimeout(() => finish(Error('Conversão Lottie excedeu o tempo máximo.')), autoFps ? 300000 : 60000)
      let settled = false
      function finish(error, result) {
        if (settled) return
        settled = true; clearTimeout(timer)
        trace(error ? 'failed' : 'complete', { elapsedMs: Date.now() - started, outputBytes: result?.length, error: error?.message })
        void worker.terminate().finally(() => error ? reject(error) : resolve(Buffer.from(result)))
      }
      worker.on('message', result => {
        if (result.progress) { void notify(onProgress, result.progress); return }
        if (result.debug) { trace(result.debug.stage, result.debug.details); return }
        finish(result.error ? Error(result.error) : null, result.buffer)
      })
      worker.once('error', error => finish(error))
      worker.once('exit', code => { if (!settled) finish(Error(`Renderizador Lottie encerrou sem resultado (${code}).`)) })
    })
  } finally { queued--; queuedBytes -= buffer.length; release() }
}
