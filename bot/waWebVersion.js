import { fetchLatestWaWebVersion, WA_VERSION } from 'zapo-js'

export function createWebVersionResolver(fetchVersion = fetchLatestWaWebVersion, report = console.info) {
  let pending = null
  return async () => {
    if (!pending) pending = (async () => {
      try {
        const result = await fetchVersion({ timeoutMs: 10000 })
        if (!/^2\.3000\.\d+$/.test(result.version)) throw Error('Formato inválido')
        report('[WA WEB VERSION]', `latest=${result.version}`)
        return result.version
      } catch {
        const fallback = Array.isArray(WA_VERSION) ? WA_VERSION.join('.') : String(WA_VERSION)
        report('[WA WEB VERSION]', `consulta indisponível; fallback SDK=${fallback}`)
        return fallback
      } finally { setTimeout(() => { pending = null }, 1000).unref?.() }
    })()
    return pending
  }
}
export const resolveLatestWebVersion = createWebVersionResolver()
