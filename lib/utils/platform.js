export function detectPlatform(messageId) {
  const id = String(messageId || '')
  if (/^3A.{18}$/.test(id)) return 'ios'
  if (/^3E.{20}$/.test(id)) return 'whatsapp_web'
  if (/^(.{21}|.{32})$/.test(id)) return 'android'
  if (/^(.{18}|.{20})$/.test(id)) return 'desktop'
  return 'unknown'
}

export function formatPlatform(platform) {
  return ({ ios: 'iPhone (iOS)', android: 'Android', whatsapp_web: 'WhatsApp Web', desktop: 'Desktop' })[platform] || 'não informado'
}
