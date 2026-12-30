import { Worker } from 'node:worker_threads'

let worker, started = false, finalSent = false
process.once('message', workerData => {
  if (started) return
  started = true
  worker = new Worker(new URL('./lottieWebpWorker.js', import.meta.url), {
    workerData, execArgv: [], resourceLimits: { maxOldGenerationSizeMb: 192 }
  })
  worker.on('message', result => {
    if (!process.connected) return
    const final = Boolean(result.buffer || result.error)
    if (final) finalSent = true
    process.send(result, error => {
      if (error) return process.exit(1)
      if (final) void worker.terminate().finally(() => process.exit(0))
    })
  })
  worker.once('error', () => {
    if (process.connected) process.send({ error: 'Falha no renderizador Lottie.' }, () => process.exit(1))
    else process.exit(1)
  })
  worker.once('exit', () => {
    if (finalSent) return
    if (process.connected) process.send({error:'Renderizador Lottie encerrou sem resultado.'}, () => process.exit(1))
    else process.exit(1)
  })
})
process.once('disconnect', () => { void worker?.terminate().finally(() => process.exit(0)); if (!worker) process.exit(0) })
