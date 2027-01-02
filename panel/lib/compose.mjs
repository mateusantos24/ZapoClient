import {findGroupParticipant,selectedSessionGroupParticipant} from '../../lib/utils/groupParticipants.js'
export async function textOptions(client,box,{to,body,edit,captionType,mentions=[]},current){
 const all=/(?:^|\s)@(?:all|todos)(?![\p{L}\p{N}_])/iu.test(body)&&to.endsWith('@g.us')
 const media=captionType!==undefined?box.captionEdit(to,edit,captionType,body):null
 if(!media&&edit!==undefined&&(!edit||typeof edit!=='string'||!box?.canEdit(to,edit)))throw Error()
 if(!Array.isArray(mentions)||mentions.length>100)throw Error()
 const options=edit?{editKey:{id:edit}}:{}
 if(media)options.maxAttempts=1
 if(!all&&!mentions.length)return {msg:media||body,options}
 if(!to.endsWith('@g.us'))throw Error()
 const meta=await client.group.queryGroupMetadata(to)
 if(meta.jid!==to||!selectedSessionGroupParticipant(meta,{client})||current()!==client)throw Error()
 const ids=[...new Set(mentions)]
 for(const id of ids){
   if(typeof id!=='string'||!findGroupParticipant(meta,id)||!body.split(/[^@0-9]+/).includes('@'+id.split('@')[0]))throw Error()
 }
 const contextInfo={}
 if(all)contextInfo.nonJidMentions=1
 if(ids.length)contextInfo.mentionedJid=ids
 if(media){const node=Object.values(media)[0];node.contextInfo={...node.contextInfo,...contextInfo};return {msg:media,options}}
 return {msg:{extendedTextMessage:{text:body,contextInfo}},options}
}
export function groupNotice(e,lookup){
 const setting={allow_admin_reports:'o envio para análise dos admins',membership_approval_mode:'a aprovação de novos membros',restrict:'a edição dos dados só por admins',announce:'o envio de mensagens só por admins'}[e.action]
 if(typeof setting==='string'&&typeof e.enabled==='boolean'){
   const actor=e.authorName||lookup?.(e.authorJid||'')?.name||'Um admin'
   return actor+(e.enabled?' ativou ':' desativou ')+setting+'.'
 }
 const verb={add:'adicionou',remove:'removeu',promote:'promoveu a admin',demote:'rebaixou a membro',description:'mudou a descrição do grupo',subject:'mudou o nome do grupo',picture:'mudou a foto do grupo',ephemeral:'alterou as mensagens temporárias'}[e.action]
 if(typeof verb!=='string'||e.offline)return
 const name=id=>{
   const n=id&&lookup?.(id)?.name
   return n&&n!=='Contato sem nome'?n:id?.split('@')[0]
 }
 const who=e.authorName||name(e.authorJid)||'Alguém'
 const people=(e.participants||[]).map(p=>p.displayName||name(p.jid||p.phoneJid||(typeof p==='string'?p:null))).filter(Boolean)
 if(e.action==='remove'&&people.length===1&&(e.participants[0]?.jid||e.participants[0])===e.authorJid)return who+' saiu do grupo'
 return [who,verb,e.action==='subject'?e.subject:people.join(', ')].filter(Boolean).join(' ')
}
