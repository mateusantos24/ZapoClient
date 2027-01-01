import { detectPlatform } from './platform.js'
import { normalizeGroupUserJid } from './groupParticipants.js'
import { unwrapMessage, isBotJid } from 'zapo-js'
import { antiBotEvidence } from './antiBotEvidence.js'

function inspectionSender(value) {
 const normalized=normalizeGroupUserJid(value)
 if(normalized)return normalized
 const raw=String(value||'').replace(/:\d+(?=@)/u,'')
 return /^\d+@bot$/u.test(raw)&&isBotJid(raw)?raw:null
}

export function quotedInspectionContext(event,meta={}) {
 if(meta.contextInfo?.quotedMessage)return meta.contextInfo
 const queue=[event?.message],seen=new Set()
 while(queue.length&&seen.size<40) {
  const value=queue.shift()
  if(!value||typeof value!=='object'||seen.has(value)||ArrayBuffer.isView(value))continue
  seen.add(value)
  if(value.contextInfo?.quotedMessage)return value.contextInfo
  for(const child of Object.values(value))if(child&&typeof child==='object')queue.push(child)
 }
 return null
}
export function hasChrysalisPingSignature(message) {
 const body=unwrapMessage(message||{})
 const extended=body?.extendedTextMessage
 const text=extended?.text
 const quoted=unwrapMessage(extended?.contextInfo?.quotedMessage||{})
 const command=quoted?.conversation||quoted?.extendedTextMessage?.text||''
 return typeof text==='string' && /^[/!.](?:p|ping)(?:\s|$)/iu.test(command) &&
  /^🏓\s*\*?Pong!/iu.test(text) && /\bChrysalis\s*\+\s*Zapo\b/iu.test(text) &&
  /Módulos ativos:[^\n]*\bzapo-js\b/iu.test(text) && /Release:[^\n]*\bv\d+\.\d+\.\d+/iu.test(text)
}

export function inspectBotQuote({event,meta={},quotedThis,observed,behaviorFor,sessions=[]}) {
 const context=quotedInspectionContext(event,meta)
 if(!context?.quotedMessage)throw Error('Cite uma mensagem e envie /isbot.')
 const id=String(context.stanzaId||'')
 const quoteSender=inspectionSender(context.participant)
 const chat=event?.key?.remoteJid
 const matches=value=>Boolean(id&&value?.key?.id===id&&(!value.key.remoteJid||value.key.remoteJid===chat)
  && (!quoteSender||[value.key.participant,value.key.participantAlt,value.key.remoteJid,value.key.remoteJidAlt].map(inspectionSender).includes(quoteSender)))
 const original=matches(observed)?observed:matches(quotedThis)?quotedThis:null
 const participant=context.participant||original?.key?.participant||''
 const sender=inspectionSender(participant)
 const rawDevice=original?.key?.senderDevice
 const suffix=String(participant).match(/:(\d+)@(?:lid|s\.whatsapp\.net)$/)
 const device=Number.isInteger(rawDevice)&&rawDevice>=0?rawDevice:suffix?Number(suffix[1]):null
 const body=unwrapMessage(context.quotedMessage)
 const type=Object.keys(body||{}).find(key=>key==='conversation'||key.endsWith('Message'))||'não informado'
 let known=false
 for(const session of sessions) {
  try {
   const credentials=session.client?.getCredentials?.()||{}
   if(sender&&[credentials.meLid,credentials.meJid].map(normalizeGroupUserJid).includes(sender)){known=true;break}
  } catch {}
 }
 const nativeBot=isBotJid(participant)
 const platform=nativeBot?'bot_native':detectPlatform(id)
 const customMatch=id.match(/^([A-Z0-9_-]{3,32}?)[A-F0-9]{12,}$/)
 // Embedded non-hex markers are also custom identifiers; ordinary hex IDs stay unclassified.
 const embeddedMatch=id.length<=128?id.match(/^[A-F0-9]{6,}([G-Z_-][A-Z_-]*[G-Z_-])[A-F0-9]{3,}$/):null
 const customId=embeddedMatch?.[1]||(customMatch&&/[^A-F0-9]/.test(customMatch[1])?customMatch[1]:null)
 const behavior=sender&&device!==null?behaviorFor?.(sender,device):null
 const signature=device!==null && Boolean(original?.pingSignature || hasChrysalisPingSignature(original?.message))
 const probable=signature || behavior?.probable===true
 const evidence=antiBotEvidence({
  id, device, text:body?.extendedTextMessage?.text || body?.conversation,
  pingSignature:signature, probableResponse:original?.commandResponse && behavior?.probable
 })
 const deviceSource=original?(original.inspectionSource==='store'?'evento original salvo no SQLite':'evento original do Zapo'):suffix?'JID da citação':'não disponível'
 return {id,sender,device,type,platform,known,nativeBot,customId,probable,behavior,signature,evidence,deviceSource,addressingMode:original?.addressingMode || original?.rawNode?.attrs?.addressing_mode || null,fromMe:typeof original?.key?.fromMe==='boolean'?original.key.fromMe:null,offline:typeof original?.offline==='boolean'?original.offline:null,webPattern:platform==='whatsapp_web',hasId:!!id,hasType:type!=='não informado'}
}
export function formatBotInspection(result) {
 const platform={bot_native:'bot nativo do protocolo Zapo',whatsapp_web:'web (estimado pelo ID)',desktop:'desktop (estimado pelo ID)',android:'Android (estimado pelo ID)',ios:'iOS (estimado pelo ID)',unknown:'não identificado'}[result.platform]
 const customClient=result.device===null?'indício de cliente personalizado':`indício de cliente personalizado no dispositivo ${result.device}`
 return [
 '*「 🔎 ISBOT CHECKER 」*','',
 '*Target*',
 `• Sender: ${result.sender?'@'+result.sender.split('@')[0]:'não informado'}`,
 `• Platform: ${platform}`,
 `• Device Status: ${result.nativeBot?'não aplicável (bot nativo)':result.device===null?'não informado':result.device===0?'Primary':'Secondary'}`,
 `• Device ID: ${result.device??'não informado'}`,
 `• Fonte do dispositivo: ${result.deviceSource}`,
 `• Message Type: ${result.type}`,
 `• Message ID: ${result.id||'não informado'}`,
 `• ID Length: ${result.id.length}`,'',
 '*Zapo nativo*',
 `• Endereçamento: ${['pn','lid'].includes(result.addressingMode)?result.addressingMode.toUpperCase():'não informado'}`,
 `• fromMe nesta sessão: ${result.fromMe===null?'não informado':result.fromMe}`,
 `• Recebida como offline: ${result.offline===null?'não informado':result.offline}`,'',
 '*Engine*',
 '• TK Check: indisponível — token de transporte não observado',
 `• DV Check: ${result.device===null?'indisponível na citação':'metadado observado'}`,
 `• PF Check: ${result.platform==='unknown'?'inconclusivo':'heurística de plataforma'}`,
 `• ID Check: ${result.hasId?'ID disponível':'indisponível'}`,
 `• RT Check: ${result.hasType?'tipo disponível':'indisponível'}`,'',
 '*Detection*',
 `• Respostas deste dispositivo: ${result.behavior?`${result.behavior.responses} resposta(s) / ${result.behavior.distinctCommands} comando(s)`:'não observadas'}`,
 `• Assinatura de Pong Chrysalis + Zapo: ${result.signature?'encontrada na mensagem original':result.behavior?.pingResponses?`${result.behavior.pingResponses} resposta(s) observada(s)`:'não observada'}`,
 `• Marca personalizada no ID: ${result.customId||'não identificado'}`,
 `• Sinal Anti-Bot: ${result.evidence?.reason || 'não observado'}`,
 `• isUseDevice: ${result.device===null?'não determinado':result.device>0}`,
 `• JID bot nativo (Zapo): ${result.nativeBot?'sim':'não'}`,
 `• isBot: ${result.signature||result.behavior?.pingResponses>=2?`sim, provável automação no dispositivo ${result.device}`:result.known?'conta vinculada a uma sessão deste projeto':result.nativeBot?'JID nativo de bot':result.probable?'provável (respostas rápidas repetidas a comandos citados)':result.customId?`${customClient} (${result.customId}); automação não confirmada`:'não determinado'}`,'',
 '*Verdict*',
 result.known?'🤖 CONTA DE SESSÃO DO PROJETO':result.nativeBot?'🤖 JID NATIVO DE BOT':result.probable?'⚠️ AUTOMAÇÃO PROVÁVEL — HEURÍSTICA DE COMPORTAMENTO':result.customId?'⚠️ IDENTIFICADOR PERSONALIZADO — INDÍCIO DE CLIENTE PERSONALIZADO':result.webPattern?'ℹ️ PADRÃO DE ID COMPATÍVEL COM CLIENTE WEB; AUTOMAÇÃO INCONCLUSIVA':'⚪ RESULTADO INCONCLUSIVO',
 result.nativeBot?'JID @bot reconhecido nativamente pelo SDK Zapo. Isso identifica um bot do protocolo; não comprova uso de SPR.':'Respostas rápidas e IDs personalizados são indícios, não prova definitiva. JID bot nativo não detecta bots de terceiros. Web/Secondary e prefixo 3EB0 também podem ocorrer em clientes legítimos. Não comprovam bot, SPR, banimento ou entrega seletiva.'
 ].join('\n')
}
