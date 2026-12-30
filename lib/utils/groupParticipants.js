import { blacklistPhoneArgs } from './blacklistPhoneArgs.js'
// PN e LID são espaços de identidade distintos. Só a metadata do participante
// pode associá-los; números iguais em domínios diferentes não provam identidade.
export function normalizeGroupUserJid(value, defaultDomain = null) {
  let jid = String(value || '').trim()
  if (defaultDomain && /^\d+$/u.test(jid)) jid = `${jid}@${defaultDomain}`
  const match = /^(\d+)(?::\d+)?@(bot|lid|s\.whatsapp\.net)$/u.exec(jid)
  return match ? `${match[1]}@${match[2]}` : null
}

export function groupParticipantIds(participant) {
  // A bot JID must never resolve to a numeric PN or LID alias.
  const bots = [participant?.jid, participant?.id, participant?.lid, participant?.lidJid]
    .map(value => normalizeGroupUserJid(value)).filter(id => id?.endsWith('@bot'))
  if (bots.length) return bots.every(id => id === bots[0]) ? [bots[0]] : []
  return [...new Set([
    normalizeGroupUserJid(participant?.jid),
    normalizeGroupUserJid(participant?.id),
    normalizeGroupUserJid(participant?.lid, 'lid'),
    normalizeGroupUserJid(participant?.lidJid, 'lid'),
    normalizeGroupUserJid(participant?.phoneJid, 's.whatsapp.net'),
    normalizeGroupUserJid(participant?.phoneNumber, 's.whatsapp.net'),
    // Zapo pode devolver o PN com estes nomes, dependendo da versão do
    // metadata. Eles representam o mesmo participante e são necessários para
    // reconhecer o bot promovido quando a mensagem chega por LID.
    normalizeGroupUserJid(participant?.pn, 's.whatsapp.net'),
    normalizeGroupUserJid(participant?.phone, 's.whatsapp.net')
  ].filter(Boolean))]
}

export function findGroupParticipant(metadata, target) {
  const id = normalizeGroupUserJid(target)
  if (!id || !Array.isArray(metadata?.participants)) return null
  const matches = metadata.participants.filter(member => groupParticipantIds(member).includes(id))
  // Metadata ambígua não pode decidir uma remoção/promoção pelo primeiro match.
  return matches.length === 1 ? matches[0] : null
}

export function groupParticipantRole(participant) {
  if (!participant) return 'unknown'
  const role = String(
    participant.role
    || participant.type
    || participant.admin
    || participant.privilege
    || participant.rank
    || ''
  ).trim().toLowerCase().replace(/[-\s]/gu, '_')
  if (participant.isSuperAdmin === true || participant.isSuperAdmin === 1 || ['superadmin', 'super_admin', 'owner', 'creator'].includes(role)) return 'superadmin'
  if (participant.isAdmin === true || participant.isAdmin === 1 || role === 'admin') return 'admin'
  return 'member'
}

export function collectGroupTargets(meta, args = [], { includeNumbers = true } = {}) {
  const mentions = (Array.isArray(meta?.mentionedJids) ? meta.mentionedJids : [])
    .map(value => normalizeGroupUserJid(value)).filter(Boolean)
  const targets = new Set(mentions)
  const quoted = normalizeGroupUserJid(meta?.quotedParticipant)
  if (quoted) targets.add(quoted)
  if (includeNumbers) for (const value of blacklistPhoneArgs(args)) {
    const raw = String(value || '').trim()
    // O texto @123 de uma menção LID não é outro alvo 123@s.whatsapp.net.
    if (mentions.some(id => raw === `@${id.split('@')[0]}`)) continue
    const token = raw.replace(/^@/u, '')
    const explicit = normalizeGroupUserJid(token)
    if (explicit) targets.add(explicit)
    else if (/^\+?\d[\d ()-]*$/u.test(token)) {
      const phone = token.replace(/\D/gu, '')
      if (/^\d{8,15}$/u.test(phone)) targets.add(`${phone}@s.whatsapp.net`)
    }
  }
  return [...targets]
}

export function localGroupBotIds(client, botRuntime, currentSession = null) {
  const ids = []
  const sessions = [...(botRuntime?.sessions || []), currentSession].filter(Boolean)
  for (const session of sessions) {
    // Dynamic /serbot sessions retain their authenticated PN during reconnects.
    const phone = normalizeGroupUserJid(session.phoneNumber, 's.whatsapp.net')
    if (phone) ids.push(phone)
  }
  for (const candidate of [client, ...sessions.map(session => session.client)]) {
    try {
      const credentials = candidate?.getCredentials?.() || {}
      ids.push(credentials.meJid, credentials.meLid)
    } catch {}
  }
  return [...new Set(ids.map(value => normalizeGroupUserJid(value)).filter(Boolean))]
}

export async function resolveGroupParticipantJids(client, groupJid, targets, metadata = null) {
  const current = metadata ?? await client.group.queryGroupMetadata(groupJid)
  const resolved = []
  const missing = []
  for (const target of targets) {
    const participant = findGroupParticipant(current, target)
    const id = normalizeGroupUserJid(target)
    const jid = participant && (id?.endsWith('@bot') ? id :
      normalizeGroupUserJid(participant.phoneNumber, 's.whatsapp.net')
      || normalizeGroupUserJid(participant.phoneJid, 's.whatsapp.net')
      || groupParticipantIds(participant)[0]
    )
    // Também rejeitar um alias de saída que seja compartilhado por duas entradas.
    if (jid && findGroupParticipant(current, jid) === participant) resolved.push(jid)
    else missing.push(target)
  }
  return { resolved: [...new Set(resolved)], missing, metadata: current }
}

export function getParticipantMentionJid(metadata, target) {
  const bot = normalizeGroupUserJid(target)
  if (bot?.endsWith('@bot')) return bot
  const participant = findGroupParticipant(metadata, target)
  return normalizeGroupUserJid(participant?.jid) || normalizeGroupUserJid(participant?.lid, 'lid')
    || groupParticipantIds(participant)[0] || normalizeGroupUserJid(target) || target
}

// Authorization must use the authenticated selected session, never another local bot.
export function selectedSessionGroupParticipant(metadata, session) {
  const ids=localGroupBotIds(session?.client,null,session);
  const matches=(metadata?.participants||[]).filter(member=>groupParticipantIds(member).some(id=>ids.includes(id)));
  return matches.length===1?matches[0]:null;
}
