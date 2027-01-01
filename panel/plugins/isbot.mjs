import {inspectBotQuote} from '../../lib/utils/isbotInspection.js'
import {formatPlatform} from '../../lib/utils/platform.js'
import {observedIsbotMessage,observedBotBehavior} from '../../lib/services/isbotObservations.js'
export {observeIsbotMessage} from '../../lib/services/isbotObservations.js'

export function inspectOrigin(client,box,to,id){
 const {key,source}=box.target(to,id)
 const observed=observedIsbotMessage(client,to,id)
 const creds=client?.getCredentials?.()
 const participant=key.fromMe?creds?.meLid||creds?.meJid:key.participant||to
 const r=inspectBotQuote({
   event:{key:{remoteJid:to}},
   meta:{contextInfo:{stanzaId:id,participant,quotedMessage:source||{}}},
   observed,quotedThis:{key,message:source||{},inspectionSource:'store'},
   sessions:client?[{client}]:[],
   behaviorFor:(sender,device)=>client&&observedBotBehavior(client,to,sender,device)
 })
 const platform=r.nativeBot?'Bot nativo':r.customId||r.platform==='unknown'?'Não identificada':formatPlatform(r.platform)+' (estimativa)'
 const bot=r.nativeBot?'Sim · bot nativo':r.known?'Conta desta sessão':r.probable||r.evidence?.actionable?'Provável automação':r.customId?'Inconclusivo · ID personalizado':'Inconclusivo'
 const device=r.device==null?'Não informado':r.device===0?'Principal · 0':'Vinculado · '+r.device
 const summary=['Dispositivo e bot','Plataforma · '+platform,'Dispositivo · '+device,'Bot · '+bot,r.evidence?.reason,'ID · '+id].filter(Boolean).join('\n')
 return {platform,bot,device:r.device,summary}
}
