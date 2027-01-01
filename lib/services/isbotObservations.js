import { unwrapMessage, getContextInfo } from 'zapo-js'
import { normalizeGroupUserJid } from '../utils/groupParticipants.js'
import { hasChrysalisPingSignature } from '../utils/isbotInspection.js'
// Bounded, per-client observations. No message bodies, keys, tokens or disk persistence.
const observations = new WeakMap()
const MAX_ROWS=2000, TTL=30*60*1000
export function observeIsbotMessage(client,event,now=Date.now()) {
 try {
 if(!client||!event?.key?.id||!event.key.remoteJid)return
 const key=event.key
 const device=key.senderDevice
 if(!Number.isInteger(device)||device<0)return
 let cache=observations.get(client)
 if(!cache)observations.set(client,cache=new Map())
 const body=unwrapMessage(event.message||{})
 const text=body.conversation||body.extendedTextMessage?.text||''
 const commandName=typeof text==='string'?text.match(/^[/.!]([a-z][a-z0-9_-]{0,29})(?:\s|$)/i)?.[1]?.toLowerCase():null
 const context=getContextInfo(body)
 const parent=context?.stanzaId?cache.get(key.remoteJid+'|'+context.stanzaId):null
 const author=normalizeGroupUserJid(key.participant||key.remoteJid)
 const parentAuthor=parent&&normalizeGroupUserJid(parent.key.participant||parent.key.remoteJid)
 const sameAuthor=parent&&[parent.key.participant,parent.key.participantAlt,parent.key.remoteJidAlt].map(normalizeGroupUserJid).filter(Boolean).some(id=>[key.participant,key.participantAlt,key.remoteJidAlt].map(normalizeGroupUserJid).includes(id))
 const quotedAuthor=normalizeGroupUserJid(context?.participant)
 const parentMatches=parent&&[parent.key.participant,parent.key.participantAlt,parent.key.remoteJid,parent.key.remoteJidAlt].map(normalizeGroupUserJid).includes(quotedAuthor)
 const responseTo=event.offline===false&&parent?.offline===false&&parent.commandName&&parentMatches&&device>0&&author&&parentAuthor&&author!==parentAuthor&&!sameAuthor&&now-parent.at>=0&&now-parent.at<=10000
  ? {id:parent.key.id,command:parent.commandName}:null
 const index=key.remoteJid+'|'+key.id
 cache.delete(index)
 const addressingMode=event.rawNode?.attrs?.addressing_mode
 cache.set(index,{at:now,commandName:commandName||null,responseTo,pingSignature:hasChrysalisPingSignature(body),addressingMode:['pn','lid'].includes(addressingMode)?addressingMode:null,offline:typeof event.offline==='boolean'?event.offline:null,key:{id:key.id,remoteJid:key.remoteJid,fromMe:typeof key.fromMe==='boolean'?key.fromMe:null,participant:key.participant,participantAlt:key.participantAlt,remoteJidAlt:key.remoteJidAlt,senderDevice:device}})
 while(cache.size>MAX_ROWS)cache.delete(cache.keys().next().value)
 } catch { /* Optional diagnostics must never interrupt the message listener. */ }
}
export function observedIsbotMessage(client,chat,id,now=Date.now()) {
 const cache=client&&observations.get(client)
 const row=cache?.get(chat+'|'+id)
 if(!row)return null
 if(now-row.at>TTL){cache.delete(chat+'|'+id);return null}
 return {key:{...row.key},addressingMode:row.addressingMode,offline:row.offline,pingSignature:row.pingSignature,commandResponse:!!row.responseTo}
}

export function observedBotBehavior(client,chat,sender,device,now=Date.now()) {
 const cache=client&&observations.get(client), responses=new Map(), pingParents=new Set()
 if(cache)for(const row of cache.values()) {
  if(now-row.at>TTL||row.key.remoteJid!==chat||row.key.senderDevice!==device||!row.responseTo)continue
  if(![row.key.participant,row.key.participantAlt,row.key.remoteJidAlt].map(normalizeGroupUserJid).includes(sender))continue
  responses.set(row.responseTo.id,row.responseTo.command)
  if(row.pingSignature&&['p','ping'].includes(row.responseTo.command))pingParents.add(row.responseTo.id)
 }
 const distinctCommands=new Set(responses.values()).size
 return {responses:responses.size,distinctCommands,pingResponses:pingParents.size,probable:pingParents.size>=2||(responses.size>=2&&distinctCommands>=2)}
}
