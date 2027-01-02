import {communityChat} from './group-panel.mjs'
import {groupParticipantRole,selectedSessionGroupParticipant} from '../../lib/utils/groupParticipants.js'
export async function messageAction(client,box,data,current){
 const {to,id,action,confirmed}=data
 const item=box.target(to,id)
 const {key,ts}=item
 const group=to.endsWith('@g.us')
 let admin=false
 if(group&&['rights','pin','unpin','revoke'].includes(action)&&!(action==='revoke'&&key.fromMe)){
   const meta=await client.group.queryGroupMetadata(to)
   admin=meta.jid===to&&['admin','superadmin'].includes(groupParticipantRole(selectedSessionGroupParticipant(meta,{client})))
 }
 if(current()!==client)throw Error()
 if(action==='rights')return {admin}
 if(confirmed!==true)throw Error()
 if(action==='comment'){
   if(typeof data.text!=='string'||!data.text.trim()||data.text.length>4096||box.membership?.(client,to)===false)throw Error()
   return box.sendCommunity(client,current,to,id,data.text.trim(),false)
 }
 if(action==='reaction'){
   const emoji=data.emoji
   if(typeof emoji!=='string'||emoji.length>32||(emoji&&(!/\p{Extended_Pictographic}/u.test(emoji)||[...new Intl.Segmenter().segment(emoji)].length!==1)))throw Error()
   if(group&&(!key.fromMe&&!key.participant||box.membership?.(client,to)===false))throw Error()
   if(group&&(communityChat(client,to)||box.communityIndex?.get(to)?.announcement))return box.sendCommunity(client,current,to,id,emoji,true)
   const time=Date.now()
   const sent=await client.message.send(to,{type:'reaction',target:key,emoji,senderTimestampMs:time},{quote:null})
   if(sent===false)throw Error()
   box.record(to,sent?.key?.id||sent?.id||crypto.randomUUID(),true,emoji?'Reagiu com '+emoji:'Reação removida',time,undefined,undefined,undefined,undefined,{target:id,emoji,time})
   return {ok:true}
 }
 if(action==='mine'){
   await client.chat.deleteMessageForMe({chatJid:to,id,fromMe:key.fromMe,participantJid:key.participant},{messageTimestampMs:ts,deleteMedia:false})
 }else{
   if(action==='revoke'?!key.fromMe&&!admin:!admin||!['pin','unpin'].includes(action))throw Error()
   if(group&&!key.fromMe&&!key.participant)throw Error()
   const payload={type:action,target:key}
   if(action==='pin')payload.durationSecs=86400
   if(await client.message.send(to,payload,{quote:null})===false)throw Error()
 }
 box.markMessage(to,id,action)
 return {ok:true}
}
