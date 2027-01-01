export function antiBotEvidence({ id = '', text = '', device, pingSignature, probableResponse }) {
  if (pingSignature) return {
    reason: 'Assinatura de resposta Chrysalis + Zapo',
    detail: 'Pong com identificação Chrysalis + Zapo, módulos ativos e release, em resposta citada a /p ou /ping.',
    actionable: true,
  }
  if (Number.isInteger(device) && device > 0 && typeof text === 'string') {
    if (/^🤪\s*zueirabot\.com\s*\n/iu.test(text) && /Quer o Zueira Bot no seu número\?/iu.test(text)
        && /\bzueirabot\.com\/(?:entrar|comandos)\b/iu.test(text)) {
      return { reason: 'Assinatura de menu do Zueira Bot', detail: 'Trecho: “Quer o Zueira Bot no seu número?” com link para o menu ou login do serviço.', actionable: true }
    }
    if (/^Acionei o Zapia nesta conversa\. O Zapia só responderá a mim\./iu.test(text)
        && /\bzapia\.com\/r\/[a-z0-9]+\b/iu.test(text) && /\n\s*\*?Zapia diz:/iu.test(text)) {
      return { reason: 'Assinatura de resposta do Zapia', detail: 'Trechos: “Acionei o Zapia nesta conversa” e “Zapia diz:”, com link de referência do serviço.', actionable: true }
    }
  }
  if (probableResponse) return {
    reason: 'Respostas rápidas repetidas a comandos',
    detail: 'A mensagem cita um comando observado no grupo e faz parte de uma sequência de respostas rápidas do mesmo dispositivo.',
    actionable: true,
  }
  const star = /^(?:STAR[0-9A-F]{12,}|[0-9A-F]{6,}STAR[0-9A-F]{3,})$/iu.test(id)
  // O número do dispositivo vinculado não identifica automação.
  if (star) {
    return { reason: 'Marcador STAR no ID', detail: 'Indício de metadados. O conteúdo não confirmou automação.', actionable: false }
  }
  return null
}
