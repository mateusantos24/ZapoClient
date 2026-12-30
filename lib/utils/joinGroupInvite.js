// Zapo 1.12: distinguish a completed join from an admin approval request.
// The preview must come from the account that will join.
export async function joinGroupInvite(client, code, preview, expectedJid) {
  if (preview?.hasPendingMembershipRequest === true) {
    return { status: 'pending', jid: expectedJid }
  }
  const result = await client.group.joinGroupViaLink(code)
  if (!['joined', 'pending'].includes(result?.status) || result.groupJid !== expectedJid) {
    throw new Error('O WhatsApp não confirmou o grupo esperado; confira antes de repetir a solicitação.')
  }
  return { status: result.status, jid: result.groupJid, subject: preview?.subject }
}
