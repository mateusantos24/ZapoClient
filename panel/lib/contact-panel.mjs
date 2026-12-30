import {proto} from 'zapo-js'
export async function contactAction(client,box,current,{to,action,value,confirmed}){
 const person=box.read().chats.find(c=>c.to===to)||(action==='edit'&&/^\d{7,15}@s\.whatsapp\.net$/.test(to)?{pn:to.split('@')[0]}:null)
 if(!person||!/^\d+@(lid|s\.whatsapp\.net)$/.test(to))throw Error()
 const ids=new Set([to,person.pn&&person.pn+'@s.whatsapp.net',person.lid&&person.lid+'@lid'].filter(Boolean))
 const me=client.getCredentials?.()
 const self=[me?.meJid,me?.meLid].some(j=>ids.has(j?.replace(/:\d+@/,'@')))
 const metadata=client.stores?.chatMetadata
 if(action==='info'){
   let blocked=null,timer=null
   try{
     const list=await client.privacy.getBlocklist()
     blocked=list.jids.some(j=>ids.has(j))||!!list.entries?.some(x=>[x.jid,x.lid,x.phoneNumber].some(j=>ids.has(j)))
   }catch{}
   try{timer=(await metadata.getChatMetadata(to))?.ephemeralExpiration??(await client.stores.threads?.getByJid(to))?.ephemeralExpiration??null}catch{}
   return {self,blocked,timer,timerAvailable:!!metadata?.upsertChatMetadata}
 }
 if(self||confirmed!==true||current()!==client)throw Error()
 if(action==='edit'){
   const {first,last,syncPhone}=value||{}
   if(!person.pn||!/^\d{5,16}$/.test(person.pn)||typeof syncPhone!=='boolean'||
      ![first,last].every(x=>typeof x==='string'&&x.length<=60&&!/[\x00-\x1f]/.test(x))||!first.trim())throw Error()
   const id=person.pn+'@s.whatsapp.net'
   const fullName=[first.trim(),last.trim()].filter(Boolean).join(' ')
   const result=await client.chat.set({schema:'Contact',id,pnJid:id,firstName:first.trim(),fullName,
     ...(person.lid?{lidJid:person.lid+'@lid'}:{}),saveOnPrimaryAddressbook:syncPhone})
   if(result===false)throw Error()
   try{
     const lid=person.lid?person.lid+'@lid':undefined
     await client.stores?.contacts?.upsert({jid:lid||id,lid,phoneNumber:id,displayName:fullName,lastUpdatedMs:Date.now()})
   }catch{return {name:fullName,warning:'Contato enviado. Aguardando sincronização do nome.'}}
   box.invalidate()
   return {name:fullName}
 }
 if(action==='timer'){
   if(!metadata?.upsertChatMetadata||![0,86400,604800,7776000].includes(value))throw Error()
   const ts=Math.floor(Date.now()/1000)
   const protocolMessage={type:proto.Message.ProtocolMessage.Type.EPHEMERAL_SETTING,ephemeralExpiration:value,ephemeralSettingTimestamp:ts}
   if(await client.message.send(to,{protocolMessage})===false)throw Error()
   try{
     await metadata.upsertChatMetadata({chatJid:to,ephemeralExpiration:value,ephemeralSettingTimestamp:ts,updatedAtMs:Date.now()})
   }catch{return {warning:'Pedido enviado. Não foi possível atualizar o estado local.'}}
   return {timer:value}
 }
 if(!['block','unblock','blockDelete'].includes(action))throw Error()
 if(await client.privacy[action==='unblock'?'unblockUser':'blockUser'](to)===false)throw Error()
 if(action==='blockDelete'){
   try{
     if(current()===client&&(await box.apply(current,box,{action:'delete',targets:[to],confirmed:true}))[0]?.ok)return {deleted:true}
   }catch{}
   return {blocked:true,warning:'Contato bloqueado. A exclusão da conversa não foi confirmada.'}
 }
 return {blocked:action==='block'}
}
