import { fork } from 'node:child_process'

// Keep native renderer allocations outside the long-lived WhatsApp process.
export function createLottieProcess(workerData) {
  const child = fork(new URL('./lottieWebpProcessWorker.js', import.meta.url), [], {
    execArgv: [], serialization: 'advanced', stdio: ['ignore', 'ignore', 'ignore', 'ipc']
  })
  child.send(workerData, error => { if (error) child.emit('error', Error('Não consegui iniciar o renderizador Lottie.')) })
  return {
    on: child.on.bind(child), once: child.once.bind(child),
    terminate() {
      return new Promise(resolve => {
        if (!child.pid || child.exitCode !== null || child.signalCode !== null) return resolve()
        const force = setTimeout(() => child.kill('SIGKILL'), 5000)
        force.unref?.()
        child.once('exit', () => { clearTimeout(force); resolve() })
        child.kill('SIGTERM')
      })
    }
  }
}
