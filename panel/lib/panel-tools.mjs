import {joinGroupInvite} from '../../lib/utils/joinGroupInvite.js'
import {download as downloadPhoto} from '../plugins/groups.mjs'
import sharp from 'sharp'

import {parseGroupTheme} from '../../lib/utils/groupTheme.js'
import {CHAT_THEME_PRESETS} from '../../lib/utils/themeCatalog.js'
import {proto} from 'zapo-js'
import {inspect} from './media.mjs'
import {allowed} from './mailbox.mjs'
import {selectedSessionGroupParticipant} from '../../lib/utils/groupParticipants.js'

const fail=publicMessage=>{throw Object.assign(Error(publicMessage),{publicMessage})}
function channelPosts(node,posts=[]){
 if(!node||posts.length>=15)return posts
 if(node.tag==='plaintext'&&node.content instanceof Uint8Array){
   try{
     const {m,once}=inspect(proto.Message.decode(node.content))
     if(!once&&m)posts.push((m.conversation||m.extendedTextMessage?.text||m.imageMessage?.caption||m.videoMessage?.caption||'[Mídia]').slice(0,4000))
   }catch{}
 }else if(Array.isArray(node.content))for(const child of node.content)channelPosts(child,posts)
 return posts
}
const joining=new Set()

export async function panelTools(client,box,data,current,sessionId){
 const {action,code,to,confirmed,value}=data
 let preview
 const check=()=>{if(current()!==client)fail('A sessão mudou.')}
 if(action==='channel'&&typeof code==='string'&&/^[\w-]{8,100}$/.test(code)){
   const info=await client.newsletter.fetchByInvite(code)
   check()
   let posts=[]
   try{posts=channelPosts(await client.newsletter.fetchMessages({newsletterJid:info.jid,count:15}))}catch{}
   return {name:info.name,description:info.description,count:info.subscribersCount,posts}
 }
 if(action==='invite'||action==='join'){
   if(typeof code!=='string'||!/^[A-Za-z0-9_-]{20,30}$/.test(code))fail('Convite inválido.')
   const info=await client.group.queryGroupInviteInfo(code)
   preview=info
   check()
   if(!allowed(info.jid)||!info.jid.endsWith('@g.us'))fail('Grupo não identificado.')
   if(action==='invite')return {to:info.jid,name:info.subject,description:info.desc,size:info.size,created:info.creation,
     approval:info.membershipApprovalEnabled,pending:info.hasPendingMembershipRequest,closed:info.announce,
     admins:info.participants?.filter(p=>['admin','superadmin'].includes(p.type)).length}
   if(!confirmed||to!==info.jid||info.hasPendingMembershipRequest)fail('Convite alterado ou pedido pendente.')
 }
 if(action==='privateThemes')return {themes:CHAT_THEME_PRESETS,enabled:typeof client.groupTheme?.setPrivate==='function'}
 if(action==='privateTheme'){
   if(confirmed!==true||!allowed(to)||to.endsWith('@g.us')||typeof value!=='string'||value.length>100)fail('Confira o contato e confirme a alteração.')
   if(!client.groupTheme?.setPrivate)fail('Tema privado indisponível nesta sessão.')
   let setting
   try{setting=parseGroupTheme(value)}catch{}
   if(!['preset','bubble','clear','color'].includes(setting?.kind))fail('Escolha um tema válido.')
   check()
   try{await client.groupTheme.setPrivate(to,setting)}catch{fail('Tema sem confirmação. Confira a conversa antes de repetir.')}
   return {ok:true}
 }
 if(action==='profilePhoto'&&allowed(to)){
   const pic=await client.profile.getProfilePicture(to,'image')
   check()
   const bytes=await downloadPhoto(pic)
   if(!bytes)return {}
   const image=await sharp(bytes,{limitInputPixels:16000000}).rotate().resize(1600,1600,{fit:'inside',withoutEnlargement:true}).jpeg({quality:93}).toBuffer()
   check()
   return {src:'data:image/jpeg;base64,'+image.toString('base64')}
 }
 if(action==='mute'&&[0,8,168,-1].includes(value)){
   const end=value===-1?253402300799000:value?Date.now()+value*3600000:undefined
   await client.chat.setChatMute(to,value!==0,end)
   box.setMute?.(to,end||0)
   return {ok:true}
 }
 if(action!=='join'||!to.endsWith('@g.us'))fail('Ação inválida.')
 const lock=sessionId+'|'+to
 if(joining.has(lock))fail('Operação em andamento.')
 joining.add(lock)
 try{
   check()
     const result=await joinGroupInvite(client,code,preview,to)
     if(result.status==='pending')return {pending:true}
     box.confirmMember?.(client,to)
     box.invalidate()
   return {ok:true}
 }finally{joining.delete(lock)}
}
