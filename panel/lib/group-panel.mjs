import {groupParticipantIds,groupParticipantRole,selectedSessionGroupParticipant,findGroupParticipant,localGroupBotIds} from '../../lib/utils/groupParticipants.js'
import {parseGroupTheme,reserveGroupTheme} from '../../lib/utils/groupTheme.js'

import {CHAT_THEME_PRESETS} from '../../lib/utils/themeCatalog.js'
import sharp from 'sharp'

const denied=message=>{throw Object.assign(Error(message),{publicMessage:message})}
const verifiedSessions=new WeakMap()
const restrictions=new WeakMap()
function setPolicy(client,meta,me){
 let records=restrictions.get(client)
 if(!records){records=new Map();restrictions.set(client,records)}
 const community=!!meta.defaultSubgroup
 const admin=!!me&&['admin','superadmin'].includes(groupParticipantRole(me))
 const reason=!admin&&(community||meta.announce)?community?'Avisos da comunidade · publicação restrita aos administradores.':'Só administradores podem enviar mensagens neste grupo.':''
 records.set(meta.jid,{reason,community,until:Date.now()+30000})
}
export const communityChat=(client,to)=>restrictions.get(client)?.get(to)?.community===true
export function groupNotice(client,to){
 const hit=restrictions.get(client)?.get(to)
 return hit?.until>Date.now()?hit.reason:''
}
function rememberMembership(client,to,member,box){
 let groups=verifiedSessions.get(client)
 if(!groups)verifiedSessions.set(client,groups=new Map())
 const old=groups.get(to)
 groups.set(to,{member,until:Date.now()+30000})
 if(old?.member!==member)box?.invalidate?.()
}
export function recentMembership(client,to){
 const hit=verifiedSessions.get(client)?.get(to)
 if(hit?.until>Date.now())return hit.member
}
export async function verifyGroupSend(client,to,box){
 if(!client?.group?.queryGroupMetadata||!to?.endsWith?.('@g.us'))return true
 const known=recentMembership(client,to)
 if(known!==undefined)return known
 try{
   const meta=await client.group.queryGroupMetadata(to)
   if(meta?.jid!==to||!Array.isArray(meta.participants))return null
   const participant=selectedSessionGroupParticipant(meta,{client})
   setPolicy(client,meta,participant)
   const found=!!participant
   rememberMembership(client,to,found,box)
   return found
 }catch(e){
   if(Number(e?.statusCode??e?.code??e?.output?.statusCode)===403){
     rememberMembership(client,to,false,box)
     return false
   }
   return null
 }
}
export async function groupPanel(client,box,data,current){
 const {to,action,target,value}=data
 if(!/^\d{5,24}(-\d+)?@g\.us$/.test(to)||typeof to!=='string')denied('Grupo inválido.')
 const group=client.group
 const queriedAt=Date.now()
 let meta
 try{meta=await group.queryGroupMetadata(to)}
 catch(e){
   if(Number(e?.statusCode??e?.code??e?.output?.statusCode)===403)rememberMembership(client,to,false,box)
   throw e
 }
 if(meta.jid!==to||!Array.isArray(meta.participants)||current()!==client)denied('Não foi possível verificar o grupo.')
 const me=selectedSessionGroupParticipant(meta,{client})
 setPolicy(client,meta,me)
 rememberMembership(client,to,!!me,box)
 if(!me)denied('Não consegui confirmar sua participação com esta sessão.')
 box.confirmMember?.(client,to)
 box.groupRestriction?.(to,meta.limitSharingEnabled,queriedAt)
 const admin=['admin','superadmin'].includes(groupParticipantRole(me))
 const canEdit=admin||meta.restrict===false
 let ownTag
 if(['info','permissions','badge'].includes(action)){
   const cached=box.ownTag?.(to,action==='permissions'&&data.refresh===true)
   const metaTag=me.memberLabel
   const newer=Number(metaTag?.labelTimestamp)*1000>(cached?.at||0)
   const badge=typeof metaTag?.showAdminBadge==='boolean'?metaTag.showAdminBadge:undefined
   const name=metaTag?.label??me.label
   if(cached||name!=null||badge!=null)ownTag={
     label:newer?name??cached?.label:cached?.label??name,
     badge:newer?badge??cached?.badge:cached?.badge??badge,
     at:Math.max(cached?.at||0,Number(metaTag?.labelTimestamp)*1000||0)
   }
 }
 if(action==='permissions')return {admin,canEdit,ownTag,timer:meta.ephemeral||0}
 const self=box.commands().length>0
 box.rememberSubject?.(to,meta.subject)
 if(['requests','approveRequest','rejectRequest'].includes(action)){
   if(!admin)denied('Somente admins podem analisar pedidos.')
   const pending=await group.queryMembershipApprovalRequests(to)
   if(current()!==client||!Array.isArray(pending))denied('Lista de pedidos indisponível.')
   if(action==='requests'){
     const hints=box.requestHints?.(to)||new Map()
     return pending.map(r=>{
       const clean=v=>String(v||'').replace(/:\d+(?=@)/,'')
       const phone=v=>/^\+?\d{5,16}(?:@s\.whatsapp\.net)?$/.test(clean(v))?clean(v).split('@')[0].replace(/^\+/,''):''
       const ids=[r.jid,r.requestor,r.requestorPhone].map(clean).filter(j=>/^\d+@(lid|s\.whatsapp\.net)$/.test(j))
       const hint=ids.map(j=>hints.get(j)).find(Boolean)
       const labels=ids.map(j=>box.lookup?.(j)).filter(Boolean)
       const pn=phone(r.requestorPhone)||ids.map(phone).find(Boolean)||phone(labels.find(x=>x.pn)?.pn)||phone(hint?.phone)
       if(pn){
         const alias=pn+'@s.whatsapp.net'
         if(!ids.includes(alias)){ids.push(alias);labels.push(box.lookup?.(alias)||{})}
       }
       const name=[...labels.map(x=>x.name),r.pushName,hint?.name,r.requestorUsername,...labels.map(x=>x.username)]
         .find(n=>typeof n==='string'&&n.trim()&&!/^(Contato sem nome|Participante|\+?[\d ()-]+|\d+@.+)$/i.test(n))
       const avatar=ids.map(j=>box.avatar?.(j)).find(Boolean)
       if(!avatar)box.queueRequestPhoto?.(ids)
       return {id:r.jid,aliases:ids,at:r.requestTime||0,name:name||'',pn:pn||'',avatar,method:r.requestMethod||''}
     })
   }
   if(data.confirmed!==true||!pending.some(r=>r.jid===target&&(r.requestTime||0)===value))denied('Pedido encerrado ou alterado. Atualize a lista.')
   if(action==='approveRequest')await group.approveMembershipRequests(to,[target])
   else await group.rejectMembershipRequests(to,[target])
   return {ok:true}
 }
 if(action==='sendHistory'){
   const member=findGroupParticipant(meta,target)
   if(!admin||!self||!member||member===me||data.confirmed!==true||!Number.isSafeInteger(value)||value<1)denied('Confira as permissões, o membro e a quantidade.')
   if(typeof client.message?.shareGroupHistory!=='function')denied('Histórico indisponível nesta sessão.')
   try{
     const result=await client.message.shareGroupHistory(to,{toJids:[groupParticipantIds(member)[0]],count:value})
     return {ok:true,count:result.messagesCount,notice:!!result.noticeMessageId}
   }catch(e){denied(String(e.message).includes('group_history_send')?'O WhatsApp ainda não liberou o envio de histórico nesta conta.':'Envio sem confirmação. Confira antes de repetir.')}
 }
 if(action==='info'){
   const labels=await box.groupLabels?.(to)??new Map()
   const members=meta.participants.map(p=>{
     const ids=groupParticipantIds(p),id=ids[0]
     if(!id)return
     const rows=ids.map(j=>box.lookup?.(j)).filter(Boolean)
     const number=suffix=>ids.find(j=>j.endsWith(suffix))?.split('@')[0]
     const pn=number('@s.whatsapp.net')||rows.find(r=>r.pn)?.pn
     const lid=number('@lid')||rows.find(r=>r.lid)?.lid
     const name=p.displayName||p.name||rows.find(r=>r.name&&r.name!=='Contato sem nome'&&!r.name.startsWith('+'))?.name||p.username||(pn?'+'+pn:'Sem nome')
     return {id,pn,lid,name,role:groupParticipantRole(p),me:p===me,label:p.label||p.memberLabel?.label||ids.map(j=>labels.get(j)).find(Boolean),avatar:ids.map(j=>box.avatar?.(j)).find(Boolean)}
   }).filter(Boolean)
   return {parentGroupJid:meta.linkedParentJid||meta.parentGroupJid,defaultSubgroup:!!meta.defaultSubgroup,name:meta.subject,desc:meta.desc||'',timer:meta.ephemeral||0,admin,canEdit,ownTag,self,members,addMembers:meta.memberAddMode?meta.memberAddMode==='all_member_add':null,shareHistory:meta.memberShareGroupHistoryMode?meta.memberShareGroupHistoryMode==='all_member_share':null,announcement:!!(meta.announce||meta.defaultSubgroup),membership_approval_mode:!!meta.membershipApprovalEnabled,allow_admin_reports:!!meta.allowAdminReports,restrict:!!meta.restrict,themes:admin?CHAT_THEME_PRESETS:undefined,theme:typeof client.groupTheme?.set==='function'}
 }
 const memberAction=(action==='label'&&data.badge!==true)||
   (canEdit&&['subject','desc','photo','removePhoto'].includes(action))
 if(data.confirmed!==true||(!admin&&!memberAction))denied('Ação exige confirmação e sessão administradora.')
 if(action==='addMembers'&&typeof value==='boolean')await group.setMemberAddMode(to,value?'all_member_add':'admin_add')
 else if(action==='shareHistory'&&typeof value==='boolean')await group.setMemberShareGroupHistoryMode(to,value?'all_member_share':'admin_share')
 else if(['announcement','membership_approval_mode','allow_admin_reports','restrict'].includes(action)&&typeof value==='boolean'){

   if(current()!==client)denied('A sessão mudou.')
   await group.setSetting(to,action,value)

 }else if(['remove','promote','demote'].includes(action)){
   const p=findGroupParticipant(meta,target)
   if(!self||!p||p===me||groupParticipantRole(p)==='superadmin'||!box.allowTarget?.(meta,target,localGroupBotIds(client,box.runtime)))denied('Comando próprio desativado ou participante protegido.')
   const method={remove:'removeParticipants',promote:'promoteParticipants',demote:'demoteParticipants'}[action]
   const result=await group[method](to,[target])
   if(result?.length!==1||result[0].code!==200)denied('O WhatsApp não confirmou a alteração do membro.')
 }else if(action==='subject'&&typeof value==='string'&&value.trim()&&value.length<=100)await group.setSubject(to,value.trim())
 else if(action==='desc'&&typeof value==='string'&&value.length<=2048)await group.setDescription(to,value.trim()||null,meta.descId)
 else if(action==='timer'&&Number.isInteger(value)&&value>=0&&value<=7776000){
   if(value)await group.setEphemeralDuration(to,value)
   else await group.setSetting(to,'ephemeral',false)
 }else if(action==='removePhoto'){
   await client.profile.deleteProfilePicture(to)
   await box.saveAvatar?.(to,null)
 }else if(action==='photo'&&typeof value==='string'&&value.length<=1400000){
   const image=await sharp(Buffer.from(value,'base64'),{limitInputPixels:4096000}).rotate().resize(640,640).jpeg().toBuffer()
   if(current()!==client)denied('A sessão mudou.')
   await client.profile.setProfilePicture(image,to)
   await box.saveAvatar?.(to,image)
 }else if((action==='label'||action==='badge')&&typeof value==='string'&&[...value].length<=30){
   if(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20e3\ufe0f]/u.test(value))denied('Remova os emojis da etiqueta.')
   if(admin&&typeof data.badge!=='boolean')denied('Escolha se deseja exibir o selo de admin.')
   const label=action==='badge'?(ownTag?.label??value):value.trim(),ids=groupParticipantIds(me),id=ids.find(j=>j.endsWith('@lid'))||ids[0]
   const sent=await client.message.send(to,{protocolMessage:{type:30,memberLabel:{label,labelTimestamp:Math.floor(Date.now()/1000),...(admin&&data.badge===true?{showAdminBadge:true}:{})}}})
   if(sent?.ack?.error||sent?.ackNode?.attrs?.error)denied('O WhatsApp recusou a atualização da etiqueta.')
   const updated={at:Date.now(),label,badge:admin&&data.badge===true}
   box.saveOwnTag?.(to,updated)
   if(action==='badge')return {ok:true,ownTag:updated}
   await box.saveLabel?.(id,to,label||null,id)
 }else if(typeof value==='string'&&((action==='theme'&&value.length<=100)||(action==='wallpaper'&&value.length<=1400000))){
   if(typeof client.groupTheme?.set!=='function')denied('Esta sessão não permite alterar o tema ou a imagem de fundo pelo painel.')
   let setting
   if(action==='wallpaper'){
     const {normalizeWallpaper}=await import('../../lib/utils/wallpaper.js')
     setting={kind:'image',image:await normalizeWallpaper(Buffer.from(value,'base64'))}
   }else setting=parseGroupTheme(value)
   if(current()!==client)denied('A sessão mudou.')
   if(action!=='wallpaper'&&!['color','bubble','preset','clear'].includes(setting?.kind))denied('Escolha uma cor, preset, bubble ou default.')
   const lock=reserveGroupTheme(to)
   if(!lock.release)denied('Outra troca de tema está em andamento.')
   try{await client.groupTheme.set(to,setting)}finally{lock.release()}
 }else denied('Valor inválido.')
 return {ok:true}
}
