import {stories,storyBody} from './stories.mjs'
import {deletions,revoke} from './deleted.mjs'
import {attachmentText} from './attachments.mjs'
import {createRequire} from 'node:module'
import {dirname,join as joinSdk} from 'node:path'
import {findGroupParticipant,groupParticipantIds} from '../../lib/utils/groupParticipants.js'
import {randomUUID,createHash,randomBytes} from 'node:crypto'
import {groupNotice} from './compose.mjs'
import {cleanup as createCleanup} from './cleanup.mjs'
import {chatActions} from './chat-actions.mjs'
import {players,playable} from './players.mjs'
import {mediaStore,inspect} from './media.mjs'
import {interactive} from './interactive.mjs'
import {directory} from './directory.mjs'
import { DatabaseSync } from 'node:sqlite'
import { proto } from 'zapo-js'
const valid=/^(?:\d{5,16}@s\.whatsapp\.net|\d{1,24}@lid|\d{5,24}(?:-\d+)?@g\.us)$/
export const allowed=jid=>typeof jid==='string'&&valid.test(jid)
function responseText(m){
 const list=m?.listResponseMessage,button=m?.buttonsResponseMessage,template=m?.templateButtonReplyMessage
 if(list)return list.title||list.singleSelectReply?.selectedRowId||'[Resposta à lista]'
 if(button||template)return button?.selectedDisplayText||template?.selectedDisplayText||button?.selectedButtonId||template?.selectedId||'[Resposta ao botão]'
 const native=m?.interactiveResponseMessage
 if(native){
   let values={}
   try{values=JSON.parse(native.nativeFlowResponseMessage?.paramsJson||'{}')||{}}catch{}
   return [native.body?.text,values.display_text,values.title,values.id,values.selected_row_id].find(v=>typeof v==='string'&&v.trim())||'[Resposta interativa]'
 }
}
function messageFlags(raw,ts,own){
 const m=inspect(raw)?.m
 const ctx=Object.values(m||{}).map(v=>v?.contextInfo).find(Boolean)
 if(!ctx)return {}
 const users=[...(ctx.mentionedJid||[]),ctx.stanzaId&&ctx.participant]
 const mentionedMe=Number(ctx.nonJidMentions)===1||users.some(id=>id&&own.includes(id.replace(/:\d+(?=@)/,'')))
 const seconds=Number(ctx.expiration)
 const source=ctx.forwardedNewsletterMessageInfo
 const channel=source&&!inspect(raw)?.once&&/^\d+@newsletter$/.test(source?.newsletterJid)?{jid:source.newsletterJid,name:String(source.newsletterName||'Canal').slice(0,100)}:undefined
 return {mentionedMe,channel,expiresAt:seconds>0?Number(ts)+seconds*1000:undefined}
}
function isHdChild(raw){const a=raw?.messageContextInfo?.messageAssociation;return !!(raw?.associatedChildMessage&&a?.parentMessageKey?.id&&[5,22].includes(a.associationType))}
function quoteOf(raw,limit=260){
 const {m,once}=inspect(raw)
 if(once||!m)return
 const ctx=Object.values(m).map(x=>x?.contextInfo).find(x=>x?.quotedMessage||x?.stanzaId)
 if(!ctx)return
 const groupStory=ctx.quotedMessage?.groupStatusMessageV2||ctx.quotedMessage?.groupStatusMessage
 const original=groupStory?.message||ctx.quotedMessage
 const content=original&&inspect(original)
 const title=content&&!content.once&&(content.m?.listMessage?.title||content.m?.interactiveMessage?.header?.title)
 if((groupStory||ctx.remoteJid==='status@broadcast')&&content?.m&&!content.once){
   const node=content.m.videoMessage||content.m.imageMessage||content.m.audioMessage
   const seconds=Number(node?.seconds)||0
   const duration=seconds>0?' ('+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+')':''
   const type=content.m.videoMessage?'Vídeo':content.m.audioMessage?'Áudio':content.m.imageMessage?'Foto':''
   const thumb=node?.jpegThumbnail
   return {id:ctx.stanzaId,participant:ctx.participant,status:true,
     text:type?type+duration:groupStory?'Status do grupo':describe(original).slice(0,limit),
     thumb:thumb?.length&&thumb.length<=80000?'data:image/jpeg;base64,'+Buffer.from(thumb).toString('base64'):undefined}
 }
 const node=content&&!content.once&&(content.m?.imageMessage||content.m?.videoMessage||content.m?.stickerMessage)
 const thumb=node?.jpegThumbnail
 const text=original?describe(original):''
 return {id:ctx.stanzaId,participant:ctx.participant,thumb:thumb?.length&&thumb.length<=80000?'data:image/jpeg;base64,'+Buffer.from(thumb).toString('base64'):undefined,text:[title,text===unknown?'':text].filter(Boolean).join(' · ').slice(0,limit)}
}
function reactionOf(raw){
 const {m,once}=inspect(raw)
 const assoc=raw?.messageContextInfo?.messageAssociation||m?.messageContextInfo?.messageAssociation
 if(!once&&m?.stickerMessage&&assoc?.associationType===11&&assoc.parentMessageKey?.id){
   return {target:assoc.parentMessageKey.id,sticker:true}
 }
 const r=m?.reactionMessage
 if(once||!r?.key?.id)return
 return {target:r.key.id,emoji:r.text||'',time:Number(r.senderTimestampMs)||0}
}
function isForwarded(raw){
 const {m,once}=inspect(raw)
 return !once&&Object.values(m||{}).some(part=>part?.contextInfo?.isForwarded===true)
}
import {archivedPolls} from './archived-polls.mjs'
import {decodeADRecord} from '../../lib/utils/antiDeletedCodec.js'
const unknown='[Unknown Detected]'
function specialImage(raw){
 const {m}=inspect(raw)
 if(m?.instantImageMessage)return '📷 Imagem instantânea · Abra no WhatsApp'
 if(m?.spoilerMessage)return 'Conteúdo com spoiler · Abra no WhatsApp'
}
function unknownKind(raw){
 const {m}=inspect(raw)
 return Object.keys(m||{}).filter(k=>k!=='messageContextInfo'&&m[k]!=null).join(', ').slice(0,120)||'Sem conteúdo disponível'
}
function describe(m){
  if(m?.encReactionMessage)return 'Reação a uma mensagem'
  if(m?.encCommentMessage)return 'Resposta a um aviso'
  const info=inspect(m)
  if(info.once)return '① '+info.type+' de visualização única'
  if(info.m?.conditionalRevealMessage?.conditionalRevealMessageType===1)return '🕒 Mensagem programada · aguardando liberação'
  if(info.m?.protocolMessage?.type===32)return '📅 Agendamento cancelado'
  if(info.m?.stickerPackMessage)return '📦 '+(info.m.stickerPackMessage.name||'Pacote de figurinhas')
  if(info.m?.stickerMessage?.isLottie)return '[Figurinha Lottie]'
  if(info.m?.protocolMessage?.type===0&&info.m.protocolMessage.key?.id)return '🚫 Mensagem apagada'
  if(specialImage(m))return specialImage(m)
  if(reactionOf(m)?.sticker)return 'Reagiu com uma figurinha'
  m=info.m
  if(m?.groupInviteMessage){
    const g=m.groupInviteMessage
    return ['Convite privado de grupo · '+(g.groupName||'WhatsApp'),g.caption,'Abra no celular para responder.'].filter(Boolean).join('\n')
  }
  if(m?.newsletterAdminInviteMessage){
    const ch=m.newsletterAdminInviteMessage
    return ['Convite de administrador do canal · '+(ch.newsletterName||'WhatsApp'),ch.caption,'Abra no celular para responder.'].filter(Boolean).join('\n')
  }
  if(m?.pollUpdateMessage)return 'Voto registrado na enquete.'
  if(m?.encEventResponseMessage)return 'Resposta ao evento'
  if(m?.pollAddOptionMessage)return 'Nova opção na enquete'
  if(m?.pollResultSnapshotMessage)return '📊 '+(m.pollResultSnapshotMessage.name||'Resultado')
  if(m?.richResponseMessage)return interactive(m)?.lines.join('\n')||'Tabela'
  if(m?.interactiveMessage){
    const i=m.interactiveMessage
    return interactive(m)?.actions.find(a=>a.pix)?.pix||[i.body?.text,...(i.carouselMessage?.cards||[]).map(c=>c.body?.text)].filter(Boolean).join('\n')||i.header?.title||'Mensagem interativa'
  }
  const attached=m&&attachmentText(m);if(attached)return attached
  if(m?.stickerMessage?.audioMessage)return '[Figurinha com áudio]'
  if(m?.documentMessage)return m.documentMessage.caption||m.documentMessage.fileName||'[Documento]'
  if(m?.locationMessage)return '[Localização] '+(m.locationMessage.name||'')
  if(m?.liveLocationMessage)return '[Localização em tempo real]'
  if(m?.albumMessage)return '[Álbum]'
  if(m?.reactionMessage)return m.reactionMessage.text?'Reagiu com '+m.reactionMessage.text:'Reação removida'
  return responseText(m)||m?.listMessage?.description||m?.conversation||m?.extendedTextMessage?.text||m?.interactiveMessage?.body?.text||
    m?.imageMessage?.caption||m?.videoMessage?.caption||m?.documentMessage?.fileName||
    (m?.audioMessage?'[Áudio]':m?.imageMessage?'[Foto]':m?.videoMessage?'[Vídeo]':m?.stickerMessage?'[Figurinha]':m?.reactionMessage?'[Reação]':unknown)
}
export function mailbox(path,profilePath,cachePath,sid='principal',storePath,policy){
  const db=new DatabaseSync(path,{readOnly:path!==':memory:'})
  if(path===':memory:')db.exec('CREATE TABLE mailbox_messages(session_id,thread_jid,message_id,from_me,timestamp_ms,message_bytes,participant_jid);CREATE TABLE mailbox_contacts(session_id,jid,lid,phone_number,display_name,push_name,username);CREATE TABLE mailbox_threads(session_id,jid,name,archived,pinned)')
  const knownGroups=new Set()
  db.exec('PRAGMA busy_timeout=250')
  const threads=db.prepare(`SELECT thread_jid jid,max(timestamp_ms) ts FROM mailbox_messages
      WHERE session_id=? GROUP BY thread_jid ORDER BY ts DESC`)
  let ownName='',ownUsername=''
  function updateOwnIdentity(name,username){
    if(typeof name==='string')ownName=name.trim()
    if(typeof username==='string')ownUsername=username.trim().replace(/^@/,'')
    revision++
    for(const notify of listeners)notify()
  }
  function noticeText(row){
    if(!row?.system||!row.mine||!row.id?.startsWith('notice-')||!row.text?.startsWith('Você '))return row?.text
    const info=[ownName,ownUsername&&'@'+ownUsername].filter(Boolean).join(' · ')
    return info?'Você ('+info+')'+row.text.slice(4):row.text
  }
  function setOwn(creds){
    ownIds=[bare(creds?.meJid),bare(creds?.meLid)]
    ownUsername=String(creds?.meUsername||'').replace(/^@/,'')
    ownName=creds?.meDisplayName||creds?.pushName||''
  }
  function pollNotice(raw,pushName){
    const vote=raw?.pollUpdateMessage
    if(vote)return {pollNotice:true,pollId:vote.pollCreationMessageKey?.id,pushName}
  }
  function ownLabel(raw,ts){
    const {m,once}=inspect(raw)
    if(once||!m)return
    const protocol=m.protocolMessage
    const info=protocol?.type===30?protocol.memberLabel:
      Object.values(m).find(v=>v?.contextInfo?.memberLabel)?.contextInfo.memberLabel
    if(!info)return
    const at=Number(info.labelTimestamp)*1000||Number(ts)
    if(!Number.isFinite(at)||at<=0)return
    return {at,label:String(info.label??'').trim(),badge:info.showAdminBadge??(protocol?.type===30?false:undefined)}
  }
  function labelState(raw){
    const {m,once}=inspect(raw)
    const p=m?.protocolMessage
    if(once||p?.type!==30||!p.memberLabel)return
    const {label,showAdminBadge}=p.memberLabel
    // Nas atualizações completas do celular, desligar o selo omite o campo.
    const badge=typeof showAdminBadge==='boolean'?showAdminBadge:
      p.memberLabel.labelTimestamp!=null?false:undefined
    return {label:String(label??'').trim(),badge}
  }
  function isEditEnvelope(raw){
    const m=inspect(raw).m
    return m?.secretEncryptedMessage?.secretEncType===2||
      (m?.protocolMessage?.type===14&&!!m.protocolMessage.editedMessage)
  }
  function messageNotice(raw,mine,sender,labels,fallback){
    const {m,once}=inspect(raw)
    const type=!once&&m?.pinInChatMessage?.type
    const verb=({1:'fixou',2:'desafixou',PIN_FOR_ALL:'fixou',UNPIN_FOR_ALL:'desafixou'})[type]
    const change=!once&&m?.protocolMessage?.type===30&&m.protocolMessage.memberLabel
    const history=!once&&m?.messageHistoryNotice
    if(!history&&!change&&typeof verb!=='string')return
    const name=sender&&labels?.(sender)?.name
    const actor=mine?(ownName||'Você'):(name&&name!=='Contato sem nome'?name:fallback||'Alguém')
    if(history){
      const meta=history.messageHistoryMetadata||{}
      const count=Number(meta.messageCount)
      const recipients=(meta.historyReceivers||[]).map(id=>ownIds.includes(id)?'você':labels?.(id)?.name).filter(n=>n&&n!=='Contato sem nome')
      const start=Number(meta.oldestMessageTimestampInWindow||meta.oldestMessageTimestampInBundle)
      return actor+' compartilhou o histórico'+(recipients.length?' com '+recipients.join(', '):'')+(count?' · '+count+(count===1?' mensagem':' mensagens'):'')+(start?' · desde '+new Date(start*1000).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}):'')
    }
    if(change){
      const value=String(change.label??'').trim()
      return value?actor+' mudou a etiqueta para “'+value+'”.':actor+' removeu a etiqueta.'
    }
    return actor+' '+verb+' uma mensagem.'
  }
  const actions=chatActions(db,cachePath,sid)
  let store,cleanup
  if(storePath)try{
    store=new DatabaseSync(storePath,{readOnly:true})
    try{cleanup=store.prepare('SELECT state FROM ad_cleanup_pins WHERE destination=?')}catch{}
  }catch{store?.close();store=null}
  let archivedType
  try{archivedType=store?.prepare('SELECT event FROM ad_messages WHERE session=? AND chat=? AND id=? AND length(event)<=2097152')}catch{}
  function archiveLabel(chat,id){
    if(policy&&!policy.allows('sticker',Date.now()))return
    try{
      const bytes=archivedType?.get(sid,chat,id)?.event
      if(bytes)return specialImage(decodeADRecord(bytes)?.message)
    }catch{}
  }
  function autoPin(jid){
    if(!cleanup||!jid?.endsWith('@g.us'))return
    try{
      const state=JSON.parse(cleanup.get(jid)?.state||'null')
      const key=state?.target
      if(state?.phase==='pinned'&&key?.sessionId===sid&&key.remoteJid===jid&&key.id&&state.expiresAt>Date.now())
        return {id:key.id,action:'pin',expires:state.expiresAt,at:state.expiresAt-86400000}
    }catch{}
  }
  function trackPin(jid,raw,ts){
    const {m,once}=inspect(raw)
    const pin=m?.pinInChatMessage
    if(once||!jid?.endsWith('@g.us')||!pin?.key?.id||pin.key.remoteJid&&pin.key.remoteJid!==jid)return
    const action=({1:'pin',2:'unpin',PIN_FOR_ALL:'pin',UNPIN_FOR_ALL:'unpin'})[pin.type]
    if(!action)return
    const at=Number(pin.senderTimestampMs)||ts
    const duration=Number(m.messageContextInfo?.messageAddOnDurationInSecs)||86400
    if(Number.isSafeInteger(at)&&at>0&&at<=Date.now()+60000&&Number.isSafeInteger(duration)&&duration>0)
      actions.pinEvent(jid,pin.key.id,action,at,at+Math.min(duration,2592000)*1000)
  }
  const knownNames=new Map(),checkedNames=new Map()
  const book=directory(db,profilePath,sid,knownNames)
  function deviceSyncEvent(raw){
    const p=raw?.protocolMessage
    return p?.type===5&&!!p.historySyncNotification||
      p?.type===6&&!!p.appStateSyncKeyShare||
      p?.type===9&&!!p.initialSecurityNotificationSettingSync||
      p?.type===17&&!!p.peerDataOperationRequestResponseMessage
  }
  function* visible(rows){
    for(const row of rows){
      if(row.bytes){
        try{const decoded=proto.Message.decode(row.bytes);if(storyBody(decoded)||row.mine&&deviceSyncEvent(decoded))continue}catch{}
      }
      yield row
    }
  }
  const oldestStored=db.prepare('SELECT message_id id,from_me mine,timestamp_ms ts FROM mailbox_messages WHERE session_id=? AND thread_jid=? ORDER BY timestamp_ms ASC LIMIT 1')
  const history=db.prepare(`SELECT message_id id,from_me mine,timestamp_ms ts,message_bytes bytes,participant_jid sender
    FROM mailbox_messages WHERE session_id=? AND thread_jid=? AND timestamp_ms<?
    ORDER BY timestamp_ms DESC`)
  const latest=db.prepare("SELECT message_id id,from_me mine,participant_jid sender,message_bytes bytes,timestamp_ms ts FROM mailbox_messages WHERE session_id=? AND thread_jid=? ORDER BY timestamp_ms DESC")
  const media=mediaStore(db,sid),player=players(db,cachePath,sid,(jid,id)=>deleted.readMedia(jid,id))
  const listeners=new Set()
  let revision=0
  const active=new Map()
  const bare=id=>typeof id==='string'?id.replace(/:\d+(?=@)/,''):''
  let ownIds=[]
  function changed(){revision++;for(const notify of listeners)notify()}
  function stopActivity(chat,actor){
    const people=active.get(chat)
    if(!people?.has(actor))return
    clearTimeout(people.get(actor).timer)
    people.delete(actor)
    if(!people.size)active.delete(chat)
    changed()
  }
  function resetActivity(){
    if(!active.size)return
    for(const people of active.values())for(const row of people.values())clearTimeout(row.timer)
    active.clear();changed()
  }
  function chatstate(e){
    if(e.offline)return
    const chat=bare(e.chatJid||e.rawNode?.attrs?.from)
    const actor=chat.endsWith('@g.us')?bare(e.participantJid||e.rawNode?.attrs?.participant):chat
    if(!allowed(chat)||!allowed(actor)||actor.endsWith('@g.us')||ownIds.includes(actor))return
    if(e.state==='paused')return stopActivity(chat,actor)
    if(e.state!=='composing')return
    const people=active.get(chat)||new Map(),previous=people.get(actor)
    clearTimeout(previous?.timer)
    const audio=e.media==='audio'
    const timer=setTimeout(()=>stopActivity(chat,actor),audio?15000:8000)
    timer.unref()
    people.set(actor,{audio,timer});active.set(chat,people)
    if(previous?.audio!==audio)changed()
  }
  function activity(to,labels){
    const people=active.get(to)
    if(!people)return null
    return Array.from(people,([actor,{audio}])=>({actor,audio,name:labels(actor).name}))
  }
  function subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}
  const extra=new Map(),liveSources=new Map()
  const local=new DatabaseSync(cachePath||':memory:')
  local.exec('PRAGMA busy_timeout=1000; CREATE TABLE IF NOT EXISTS panel_unread(session TEXT,chat TEXT,id TEXT,at INTEGER,mention INTEGER,PRIMARY KEY(session,chat,id))')
  local.exec('CREATE TABLE IF NOT EXISTS panel_unread_baseline(session TEXT,chat TEXT,count INTEGER,at INTEGER,PRIMARY KEY(session,chat))')
  const threadColumns=db.prepare('PRAGMA table_info(mailbox_threads)').all().map(r=>r.name)
  function seedUnread(){
    if(!threadColumns.includes('unread_count'))return
    const seed=local.prepare('INSERT OR IGNORE INTO panel_unread_baseline VALUES(?,?,?,?)')
    const marked=threadColumns.includes('marked_as_unread')?'marked_as_unread':'0'
    const rows=db.prepare(`SELECT jid,unread_count,${marked} marked FROM mailbox_threads WHERE session_id=? AND (unread_count>0 OR ${marked}=1)`).all(sid)
    local.exec('BEGIN')
    try{
      for(const row of rows)if(allowed(row.jid))seed.run(sid,row.jid,Math.max(1,Math.floor(Number(row.unread_count)||0)),Date.now())
      local.exec('COMMIT')
    }catch(error){local.exec('ROLLBACK');throw error}
  }
  seedUnread()
  let seedPending=false
  const forgetUnread=local.prepare('DELETE FROM panel_unread WHERE session=? AND chat=? AND id=?')
  const baselineRows=local.prepare('SELECT chat,count,at FROM panel_unread_baseline WHERE session=? AND count>0')
  const trackChat=local.prepare('INSERT OR IGNORE INTO panel_unread_baseline VALUES(?,?,0,0)')
  const clearBaseline=local.prepare('UPDATE panel_unread_baseline SET count=0 WHERE session=? AND chat=? AND at<=?')
  const addUnread=local.prepare('INSERT OR IGNORE INTO panel_unread VALUES(?,?,?,?,?)')
  const unreadRows=local.prepare('SELECT chat,COUNT(*) count,MAX(at) at,MAX(mention) mention FROM panel_unread WHERE session=? GROUP BY chat')
  const clearUnread=local.prepare('DELETE FROM panel_unread WHERE session=? AND chat=? AND at<=?')
  function markSeen(to,at){
    if(!allowed(to)||!Number.isSafeInteger(at)||at<=0||at>Date.now()+60000)throw Error()
    clearUnread.run(sid,to,at);clearBaseline.run(sid,to,at);changed()
  }
  local.exec('CREATE TABLE IF NOT EXISTS panel_disabled(session TEXT,jid TEXT,PRIMARY KEY(session,jid))')
  const disabled=new Set(local.prepare('SELECT jid FROM panel_disabled WHERE session=?').all(sid).map(r=>r.jid))
  const disabledGroup=to=>disabled.has(to)?'Não é mais possível enviar mensagens porque o grupo foi desativado.':''
  local.exec('CREATE TABLE IF NOT EXISTS panel_names(sid TEXT,jid TEXT,push TEXT,business TEXT,PRIMARY KEY(sid,jid))')
  for(const row of local.prepare('SELECT jid,push,business FROM panel_names WHERE sid=?').all(sid))knownNames.set(row.jid,row)
  const writeName=local.prepare('INSERT OR REPLACE INTO panel_names VALUES(?,?,?,?)')
  function rememberName(jid,key,value){
    jid=bare(jid)
    if(closed||!/^\d+@(lid|s\.whatsapp\.net)$/.test(jid))return
    const name=typeof value==='string'?value.trim().slice(0,100):''
    if(!name&&key==='push')return
    const row=knownNames.get(jid)||{}
    if((row[key]||'')===name)return
    row[key]=name
    knownNames.set(jid,row)
    writeName.run(sid,jid,row.push||null,row.business||null)
    until=0;changed()
  }
  async function lookupBusiness(client,chat){
    if(!chat?.pn||!/^\d{6,15}$/.test(chat.pn)||!chat.name?.startsWith('+')||!client?.business?.getVerifiedName)return
    const jid=chat.pn+'@s.whatsapp.net'
    if(checkedNames.get(jid)>Date.now())return
    checkedNames.set(jid,Date.now()+3600000)
    try{
      const result=await client.business.getVerifiedName(jid)
      if(result?.name)rememberName(jid,'business',result.name)
    }catch{}
  }
  const feed=stories(db,local,sid,changed,()=>ownIds)
  local.exec('CREATE TABLE IF NOT EXISTS panel_schedule(session TEXT,chat TEXT,id TEXT,due INTEGER,PRIMARY KEY(session,chat,id))')
  const putSchedule=local.prepare('INSERT INTO panel_schedule VALUES(?,?,?,?) ON CONFLICT(session,chat,id) DO UPDATE SET due=MAX(due,excluded.due)')
  const getSchedule=local.prepare('SELECT due FROM panel_schedule WHERE session=? AND chat=? AND id=?')
  local.exec('CREATE TABLE IF NOT EXISTS panel_planned(session TEXT,chat TEXT,id TEXT,token TEXT,body TEXT,cancelled INTEGER DEFAULT 0,PRIMARY KEY(session,chat,id))')
  const planned=local.prepare('SELECT p.*,s.due FROM panel_planned p JOIN panel_schedule s USING(session,chat,id) WHERE session=? AND chat=? AND id=?')
  function markSchedule(chat,id,due=0,token,body){putSchedule.run(sid,chat,id,due);if(token)local.prepare('INSERT OR IGNORE INTO panel_planned(session,chat,id,token,body) VALUES(?,?,?,?,?)').run(sid,chat,id,token,body)}
  async function cancelPlan(client,chat,id){
    const row=planned.get(sid,chat,id)
    if(!row||row.cancelled||row.due*1000<=Date.now())throw Error()
    const sent=await client.message.send(chat,{type:'unschedule',target:{remoteJid:chat,id,fromMe:true},revealKeyId:row.token},{maxAttempts:1})
    if(!sent?.id||sent.ack?.error)throw Error()
    local.prepare('UPDATE panel_planned SET cancelled=1,body=NULL,token=NULL WHERE session=? AND chat=? AND id=?').run(sid,chat,id);changed()
  }
  function stats(){const start=new Date();start.setHours(0,0,0,0);return {minutes:Math.floor(process.uptime()/60),today:db.prepare('SELECT COUNT(*) n FROM mailbox_messages WHERE session_id=? AND timestamp_ms>=? AND timestamp_ms<=?').get(sid,+start,Date.now()).n}}
  local.exec('PRAGMA busy_timeout=500; CREATE TABLE IF NOT EXISTS panel_sent(session TEXT,chat TEXT,id TEXT,ts INTEGER,data TEXT,PRIMARY KEY(session,chat,id)); CREATE INDEX IF NOT EXISTS panel_sent_time ON panel_sent(session,chat,ts DESC)')
  local.exec(`CREATE TABLE IF NOT EXISTS panel_poll_state(
    session TEXT,chat TEXT,id TEXT,actor TEXT,value BLOB,at INTEGER,
    PRIMARY KEY(session,chat,id,actor))`)
  const pollRows=local.prepare('SELECT actor,value,at FROM panel_poll_state WHERE session=? AND chat=? AND id=?')
  const putPoll=local.prepare(`INSERT INTO panel_poll_state VALUES(?,?,?,?,?,?)
    ON CONFLICT(session,chat,id,actor) DO UPDATE SET value=excluded.value,at=excluded.at
    WHERE excluded.at>=panel_poll_state.at`)
  function rememberPoll(to,id,secret){
    if(secret?.length===32)putPoll.run(sid,to,id,'#secret',secret,Date.now())
  }
  local.exec('CREATE TABLE IF NOT EXISTS panel_own_label(session TEXT,chat TEXT,at INTEGER,label TEXT,badge INTEGER,PRIMARY KEY(session,chat))')
  const readTag=local.prepare('SELECT at,label,badge FROM panel_own_label WHERE session=? AND chat=?')
  const writeTag=local.prepare('INSERT INTO panel_own_label VALUES(?,?,?,?,?) ON CONFLICT(session,chat) DO UPDATE SET at=excluded.at,label=excluded.label,badge=coalesce(excluded.badge,badge) WHERE excluded.at>=at')
  const tagHistory=db.prepare('SELECT timestamp_ms ts,message_bytes bytes FROM mailbox_messages WHERE session_id=? AND thread_jid=? AND from_me=1 AND length(message_bytes)<65536 ORDER BY timestamp_ms DESC LIMIT 300')
  function saveOwnTag(chat,tag){
    if(tag)writeTag.run(sid,chat,tag.at,tag.label,tag.badge==null?null:Number(tag.badge))
  }
  const scannedTags=new Set()
  function ownTag(chat,refresh=false){
    if(refresh||!scannedTags.has(chat)){
      let best,known
      for(const row of tagHistory.all(sid,chat)){
        try{
          const tag=ownLabel(proto.Message.decode(row.bytes),row.ts)
          if(tag&&(!best||tag.at>best.at))best=tag
          if(tag?.badge!=null&&(!known||tag.at>known.at))known=tag
        }catch{}
      }
      const cached=readTag.get(sid,chat)
      if(best){
        const latest=cached&&cached.at>=best.at?cached:best
        const badge=known&&known.at>=(cached?.at||0)?known.badge:cached?.badge??known?.badge
        if(!cached||latest.at>cached.at||cached.badge==null&&badge!=null)saveOwnTag(chat,{...latest,badge})
      }
      scannedTags.add(chat)
    }
    const tag=readTag.get(sid,chat)
    if(tag)return {...tag,badge:tag.badge==null?undefined:!!tag.badge}
  }
  const save=local.prepare('INSERT OR REPLACE INTO panel_sent VALUES(?,?,?,?,?)')
  const one=local.prepare('SELECT data FROM panel_sent WHERE session=? AND chat=? AND id=?')
  // Older clients cached device sync events as outgoing unknown messages.
  local.function('visible_sent',(chat,id)=>{
    const bytes=original.get(sid,chat,id)?.message_bytes
    try{return bytes&&deviceSyncEvent(proto.Message.decode(bytes))?0:1}catch{return 1}
  })
  const visibleSent=" AND CASE WHEN instr(data,'[Unknown Detected]') THEN visible_sent(chat,id) ELSE 1 END "
  const page=local.prepare('SELECT data FROM panel_sent WHERE session=? AND chat=? AND ts<? AND ts>? '+visibleSent+' ORDER BY ts DESC LIMIT 80')
  const lastSent=local.prepare('SELECT chat,data,max(ts) FROM panel_sent WHERE session=? AND id NOT LIKE \'primary-only-%\' '+visibleSent+' GROUP BY chat')
  function sent(to,id){return JSON.parse(one.get(sid,to,id)?.data||'null')}
  function persist(to,row){
    if(!row?.mine||row.system||row.reaction||row.photo?.once)return
    try{save.run(sid,to,row.id,row.ts,JSON.stringify(row))}
    catch{console.warn('[ZapoClient] Falha ao salvar envio no histórico local.')}
  }
  function record(jid,id,mine,text,ts=Date.now(),sender,card,photo,quote,reaction,attachment=false,system=false,confirmed=true,memberState){
    if(!allowed(jid)||!id)return
    const rows=extra.get(jid)||new Map()
    rows.set(id,{id,mine,ts,text,sender,card,photo,quote,reaction,attachment,system,memberState})
    if(confirmed)persist(jid,rows.get(id))
    if(mine)flushReceipt(jid,id)
    if(rows.size>100)rows.delete(rows.keys().next().value)
    extra.set(jid,rows)
    revision++;for(const notify of listeners)notify()
  }
  const edits=new Map(),versions=new Map(),recentMedia=new Map()
  local.exec('CREATE TABLE IF NOT EXISTS panel_caption_refs(session TEXT,chat TEXT,id TEXT,expires INTEGER,media BLOB,PRIMARY KEY(session,chat,id))')
  const cleanRefs=local.prepare('DELETE FROM panel_caption_refs WHERE expires<=?')
  const putRef=local.prepare('INSERT OR REPLACE INTO panel_caption_refs VALUES(?,?,?,?,?)')
  const getRef=local.prepare('SELECT media FROM panel_caption_refs WHERE session=? AND chat=? AND id=? AND expires>?')
  cleanRefs.run(Date.now())
  const cleanupRefs=setInterval(()=>{try{cleanRefs.run(Date.now())}catch{}},60000);cleanupRefs.unref()
  const original=db.prepare('SELECT participant_jid,from_me,message_bytes,timestamp_ms FROM mailbox_messages WHERE session_id=? AND thread_jid=? AND message_id=?')
  const deleted=deletions({policy,pollResults:(...args)=>pollResults(...args),store,storePath,sid,original,actions,bare,own:()=>ownIds,describe,source:(jid,id)=>liveSources.get(jid+'|'+id),local:(jid,id)=>extra.get(jid)?.get(id)||sent(jid,id)})
  function target(to,id){
    if(!allowed(to)||typeof id!=='string'||!id||actions.marks(to).some(x=>x.id===id&&['mine','revoke'].includes(x.action)))throw Error()
    const saved=original.get(sid,to,id),r=extra.get(to)?.get(id)||sent(to,id)
    const ts=saved?.timestamp_ms||r?.ts
    if(!ts||r?.system||r?.reaction||ts<=(actions.snapshot().get(to)?.cut||0))throw Error()
    const fromMe=saved?!!saved.from_me:r.mine
    const participant=to.endsWith('@g.us')&&!fromMe?(saved?.participant_jid||r?.sender):undefined
    const cached=liveSources.get(to+'|'+id)||recentMedia.get(to+'|'+id)?.raw
    const stored=saved?.message_bytes?proto.Message.decode(saved.message_bytes):null
    const raw=stored?.messageContextInfo?.messageSecret?.length?stored:cached||stored
    const text=edits.get(to+'|'+id)||r?.text||(raw&&describe(raw))||'Mensagem'
    return {key:{id,remoteJid:to,fromMe,participant},ts,text,source:raw&&!inspect(raw).once?raw:!raw&&r?.mine&&!r.attachment&&!r.card&&!r.photo?{conversation:text}:null,raw:raw&&!inspect(raw).once?raw:{conversation:text}}
  }
  const owned=db.prepare('SELECT from_me FROM mailbox_messages WHERE session_id=? AND thread_jid=? AND message_id=?')
  const pendingMute=new Map()
  function setMute(to,end){
    pendingMute.set(to,{end,until:Date.now()+30000})
    changed()
  }
  // A group batch has its own envelope id. Each participants block identifies its message.
  let receiptRevision=0
  const earlyReceipts=new Map()
  function flushReceipt(chat,id){
    const key=chat+'|'+id,entry=earlyReceipts.get(key)
    if(!entry)return
    earlyReceipts.delete(key)
    if(entry.until>Date.now()){actions.saveReceipts(chat,entry.rows);receiptRevision++}
  }
  function receipt(event){
    feed.receipt(event)
    if(event.fromSelfDevice)return
    const node=event.rawNode,attrs=node?.attrs||{}
    const chat=bare(event.chatJid||attrs.from)
    if(!allowed(chat))return
    const group=chat.endsWith('@g.us')
    const blocks=Array.isArray(node?.content)?node.content.filter(x=>x.tag==='participants'):[]
    const byId=new Map()
    function add(id,who,type,time){
      const actor=bare(who)
      if(!id||typeof id!=='string'||!allowed(actor)||actor.endsWith('@g.us')||ownIds.includes(actor))return
      const status=type==='delivery'?'delivered':type
      if(!['delivered','read','played'].includes(status))return
      const ms=Number(time)*1000
      if(!byId.has(id))byId.set(id,[])
      byId.get(id).push({id,actor,status,ts:Number.isSafeInteger(ms)&&ms>0&&ms<8640000000000000?ms:0})
    }
    if(group&&blocks.length){
      for(const block of blocks){
        if(!Array.isArray(block.content))continue
        for(const user of block.content){
          if(user.tag!=='user'||!user.attrs)continue
          const a=user.attrs
          add(block.attrs?.message_id||a.message_id||event.stanzaId,a.jid,a.type||event.status,a.t||attrs.t)
        }
      }
    }else{
      for(const id of new Set([event.stanzaId||attrs.id,...(event.messageIds||[])]))
        add(id,group?event.participantJid||attrs.participant:chat,event.status,attrs.t)
    }
    try{
      const confirmed=[]
      for(const [id,rows] of byId){
        const row=extra.get(chat)?.get(id)
        const mine=row?.mine??sent(chat,id)?.mine??owned.get(sid,chat,id)?.from_me
        if(mine==null){
          const k=chat+'|'+id,now=Date.now(),prev=earlyReceipts.get(k)
          const pending=prev?.until>now?prev.rows:[]
          earlyReceipts.set(k,{until:now+30000,rows:pending.concat(rows).slice(-2048)})
          if(earlyReceipts.size>128)earlyReceipts.delete(earlyReceipts.keys().next().value)
          continue
        }
        if(!mine)continue
        if(row?.mine&&!sent(chat,id)&&liveSources.has(chat+'|'+id)&&!liveSources.get(chat+'|'+id).ephemeralMessage)persist(chat,row)
        flushReceipt(chat,id)
        confirmed.push(...rows)
      }
      if(confirmed.length){actions.saveReceipts(chat,confirmed);receiptRevision++;changed()}
    }catch{console.warn('[ZapoClient] Não foi possível salvar o recibo.')}
  }
  function messageInfo(to,id){
    if(!target(to,id).key.fromMe)throw Error()
    flushReceipt(to,id)
    const labels=cache?.labels||book.refresh(),people=new Map()
    for(const row of actions.receipts(to,id)){
      const person=labels(row.actor)
      const key=person.lid?person.lid+'@lid':row.actor
      const item=people.get(key)||{id:key,name:person.name,pn:person.pn}
      if(!item[row.status]||row.ts&&row.ts<item[row.status])item[row.status]=row.ts
      people.set(key,item)
    }
    return [...people.values()]
  }
  function markMessage(to,id,action){
    actions.mark(to,id,action)
    if(['mine','revoke'].includes(action)){
      local.prepare('DELETE FROM panel_sent WHERE session=? AND chat=? AND id=?').run(sid,to,id)
      liveSources.delete(to+'|'+id);recentMedia.delete(to+'|'+id)
      local.prepare('DELETE FROM panel_caption_refs WHERE session=? AND chat=? AND id=?').run(sid,to,id)
      local.prepare('DELETE FROM panel_vote_events WHERE session=? AND chat=? AND (poll=? OR event=?)').run(sid,to,id,id)
      local.prepare('DELETE FROM panel_poll_state WHERE session=? AND chat=? AND id=?').run(sid,to,id)
      versions.delete(to+'|'+id);edits.delete(to+'|'+id);editTimes.delete(to+'|'+id)
    }
    until=0;revision++;for(const notify of listeners)notify()
  }
  function captionEdit(to,id,type,body){
    const item=target(to,id)
    const field=new Map([['Foto','imageMessage'],['Vídeo','videoMessage'],['Documento','documentMessage']]).get(type)
    if(!item.key.fromMe||!field||body.length>1024||!body.trim()||getSchedule.get(sid,to,id))throw Error('caption-invalid')
    if(Date.now()-item.ts>=900000)throw Error('caption-expired')
    const ref=!item.source&&getRef.get(sid,to,id,Date.now())
    const {m,once}=inspect(item.source||(ref&&proto.Message.decode(ref.media)))
    if(!m)throw Error('caption-missing')
    const node=m[field]
    if(once||!node||node.viewOnce||m.ptvMessage)throw Error('caption-invalid')
    const contextInfo=node.contextInfo?{...node.contextInfo}:undefined
    if(contextInfo){delete contextInfo.mentionedJid;delete contextInfo.nonJidMentions}
    return {[field]:{...node,caption:body,contextInfo}}
  }
  function canEdit(to,id){
    const r=extra.get(to)?.get(id)||sent(to,id)
    const saved=original.get(sid,to,id)
    if(saved){
      if(!saved.from_me||!saved.message_bytes)return false
      const m=proto.Message.decode(saved.message_bytes)
      return !!(m.conversation||m.extendedTextMessage?.text)&&!inspect(m).once
    }
    return !!(r?.mine&&!r.attachment&&!r.photo&&!r.card&&!r.reaction&&!r.system)
  }
  function editHistory(to,id){
    target(to,id)
    return versions.get(to+'|'+id)||sent(to,id)?.captionVersions||[]
  }
  function edited(to,id,text,at=Date.now()){
    const token=to+'|'+id
    if(edits.get(token)===text)return
    const row=sent(to,id)
    const list=versions.get(token)||row?.captionVersions||[]
    if(!list.length){
      try{
        const prior=target(to,id)
        const media=inspect(prior.source).m
        const node=media?.imageMessage||media?.videoMessage||media?.documentMessage
        const before=node?(node.caption||'Sem legenda'):row?.photo?.type==='Documento'?row.photo.caption||'Sem legenda':prior.text
        if(before!==text&&before!==unknown)list.push({text:before,at:prior.ts})
      }catch{}
    }
    list.push({text,at})
    versions.set(token,list.slice(-20))
    const patch={text,edited:true}
    if(row?.photo)patch.captionVersions=list.slice(-20)
    if(row)persist(to,{...row,...patch})
    const live=extra.get(to)?.get(id)
    if(live)Object.assign(live,{text,edited:true})
    edits.set(to+'|'+id,text)
    if(edits.size>1000){
      const oldest=edits.keys().next().value
      edits.delete(oldest);versions.delete(oldest)
    }
    revision++;for(const notify of listeners)notify()
  }
  function pictureEvent(e){
    const attrs=e.rawNode?.attrs
    const to=e.targetJid||e.chatJid||attrs?.from
    if(e.offline||!allowed(to)||!to.endsWith('@g.us')||!['set','set_avatar','delete'].includes(e.action))return
    const author=bare(e.authorJid)
    const name=ownIds.includes(author)&&author?'Você':attrs?.notify||e.authorName||(author&&cache?.labels(author)?.name)
    const who=name&&name!=='Contato sem nome'?name:'Alguém'
    const verb=e.action==='delete'?'removeu':'mudou'
    const id='notice-'+(e.stanzaId||attrs?.id||e.pictureId||randomUUID())
    const ts=Number(e.timestampSeconds||attrs?.t)*1000
    record(to,id,false,who+' '+verb+' a imagem do grupo.',Number.isSafeInteger(ts)&&ts>0?ts:Date.now(),author,null,null,null,null,false,true)
  }
  const recentRequests=local.prepare("SELECT data FROM panel_sent WHERE session=? AND chat=? AND id LIKE 'join-%' ORDER BY ts DESC LIMIT 250")
  function requestHints(to){
    const hints=new Map()
    for(const row of recentRequests.all(sid,to)){
      try{
        const {card,text}=JSON.parse(row.data)
        if(!card?.joinRequest)continue
        const label=text.split(' pediu para entrar')[0]
        const name=card.requestName||(!label.startsWith('+')&&label!=='Um participante'?label:'')
        const phone=card.requestPhone||(label.startsWith('+')?label:'')
        for(const key of [card.joinRequest,card.requestPhone])if(key&&!hints.has(key))hints.set(key,{name,phone})
      }catch{}
    }
    return hints
  }
  function groupEvent(e){
    const to=e.groupJid||e.chatJid
    if(!allowed(to)||!to.endsWith('@g.us'))return
    if(e.action==='deactivate'||e.action==='delete'&&['delete_parent','deactivate_general_chat','deactivate_group'].includes(e.reason||e.rawNode?.attrs?.reason)){
      local.prepare('INSERT OR IGNORE INTO panel_disabled VALUES(?,?)').run(sid,to)
      disabled.add(to)
      changed()
      return
    }
    if(e.action==='subject')book.subject(to,e.subject||e.name)
    if(!e.offline&&['created_membership_requests','membership_approval_request'].includes(e.action)){
      const requests=e.membershipRequests?.length?e.membershipRequests:e.participants?.length?e.participants:[e.authorJid||e.rawNode?.attrs?.participant]
      for(const item of requests){
        const jid=bare(typeof item==='string'?item:item?.jid||item?.requesterJid||item?.phoneJid)
        if(!allowed(jid)||jid.endsWith('@g.us'))continue
        const label=cache?.labels(jid)?.name
        const phone=item?.phoneJid||e.rawNode?.attrs?.participant_pn||jid
        const who=item?.pushName||item?.name||item?.username||(label!=='Contato sem nome'&&label)||(phone.endsWith('@s.whatsapp.net')?'+'+phone.split('@')[0]:'Um participante')
        const id='join-'+(e.rawNode?.attrs?.id||e.timestampSeconds||randomUUID())+'-'+jid
        record(to,id,false,who+' pediu para entrar no grupo.',Number(e.timestampSeconds)*1000||Date.now(),undefined,{joinRequest:jid,requestPhone:phone.endsWith('@s.whatsapp.net')?phone:undefined,requestName:item?.pushName||item?.name||item?.username},null,null,null,false,true)
        save.run(sid,to,id,extra.get(to).get(id).ts,JSON.stringify(extra.get(to).get(id)))
      }
      return
    }
    const attrs=e.rawNode?.attrs
    const ids=[e.authorJid,attrs?.participant,attrs?.participant_pn,attrs?.participant_lid].map(bare).filter(Boolean)
    const sender=ids.find(jid=>ownIds.includes(jid))
    const text=groupNotice(sender?{...e,authorName:'Você'}:e,cache?.labels)
    if(!text)return
    let card
    if(text.endsWith(' saiu do grupo')&&e.action==='remove'){
      const p=e.participants[0],jid=p.jid||e.authorJid
      const person=cache?.labels(jid)||{}
      const pn=person.pn||p.phoneJid?.split('@')[0]||(jid.endsWith('@s.whatsapp.net')?jid.split('@')[0]:'')
      const lid=person.lid||(jid.endsWith('@lid')?jid.split('@')[0]:'')
      card={departed:{pn,lid,name:e.authorName||p.displayName||person.name}}
    }
    const id='notice-'+(e.rawNode?.attrs?.id||randomUUID())
    const ts=Number(e.timestampSeconds)*1000||Date.now()
    record(to,id,!!sender,text,ts,sender,card,undefined,undefined,undefined,false,true)
    save.run(sid,to,id,ts,JSON.stringify(extra.get(to).get(id)))
  }
  local.exec(`CREATE TABLE IF NOT EXISTS panel_vote_events(
    session TEXT,chat TEXT,poll TEXT,event TEXT,actor TEXT,at INTEGER,choices TEXT,
    PRIMARY KEY(session,chat,event));
    CREATE INDEX IF NOT EXISTS panel_vote_order ON panel_vote_events(session,chat,poll,actor,at)`)
  const pollResults=archivedPolls(local,sid)
  const eventById=local.prepare('SELECT rowid,* FROM panel_vote_events WHERE session=? AND chat=? AND event=?')
  const previousVote=local.prepare(`SELECT choices FROM panel_vote_events
    WHERE session=? AND chat=? AND poll=? AND actor=? AND (at<? OR (at=? AND rowid<?))
    ORDER BY at DESC,rowid DESC LIMIT 1`)
  const saveVote=local.prepare('INSERT OR IGNORE INTO panel_vote_events VALUES(?,?,?,?,?,?,?)')
  const recovering=new Set()
  let closed=false
  function voteDelta(jid,id,event){
    if(!event||event.poll!==id)return
    const previous=previousVote.get(sid,jid,id,event.actor,event.at,event.at,event.rowid)
    const before=previous?JSON.parse(previous.choices):[],after=JSON.parse(event.choices)
    return {added:after.filter(x=>!before.includes(x)),removed:before.filter(x=>!after.includes(x)),empty:!after.length}
  }
  async function readPollUpdate(e){
    const {key,message}=e
    const jid=key.remoteJid
    const vote=message.pollUpdateMessage
    const parent=vote.pollCreationMessageKey
    if(!parent?.id||parent.remoteJid&&parent.remoteJid!==jid||!allowed(jid))return
    const {source}=target(jid,parent.id)
    const secret=pollSecret(jid,parent.id,source)
    if(!secret)return
    const sdk=createRequire(import.meta.url)
    const api=sdk(joinSdk(dirname(sdk.resolve('zapo-js')),'message/crypto/addon-crypto.js'))
    const item=api.identifyEncryptedAddon(message)
    if(item?.kind!=='poll_vote')return
    const sender=key.fromMe?ownIds.find(x=>x?.endsWith('@lid'))||ownIds[0]:bare(key.participant||jid)
    const author=bare(parent.participant)||(parent.fromMe?sender:ownIds.find(x=>x?.endsWith('@lid'))||ownIds[0])
    if(!sender||!author)return
    const bytes=await api.decryptAddonPayload({messageSecret:secret,stanzaId:parent.id,
      parentMsgOriginalSender:author,modificationSender:sender,modificationType:item.modificationType,
      ciphertext:item.encPayload,iv:item.encIv})
    if(closed)return
    addon({key,kind:item.kind,targetMessageId:parent.id,raw:message,timestampSeconds:e.timestampSeconds,
      decrypted:api.decodeAddonPlaintext(item.kind,bytes)})
  }
  let syncPercent,progressTime=0
  local.exec('CREATE TABLE IF NOT EXISTS panel_restrictions(session TEXT,chat TEXT,active INTEGER,at INTEGER,PRIMARY KEY(session,chat))')
  local.exec('CREATE TABLE IF NOT EXISTS panel_device_blocks(session TEXT,chat TEXT,active INTEGER,at INTEGER,PRIMARY KEY(session,chat))')
  const primaryOnly=new Map(local.prepare('SELECT chat,active,at FROM panel_device_blocks WHERE session=?').all(sid).map(row=>[row.chat,{active:!!row.active,at:row.at}]))
  const saveRestriction=local.prepare('INSERT OR REPLACE INTO panel_device_blocks VALUES (?,?,?,?)')
  function restriction(jid,active,at=Date.now(),historical=false){
    if(!allowed(jid)||typeof active!=='boolean'||!Number.isSafeInteger(at)||at<=0)return
    const prev=primaryOnly.get(jid)
    if(prev&&(at<prev.at||historical&&at===prev.at))return
    if(prev&&at===prev.at&&active!==prev.active)at++
    primaryOnly.set(jid,{active,at})
    saveRestriction.run(sid,jid,Number(active),at)
    if((prev?.active??false)===active)return
    const id='primary-only-'+at
    const text=active?'Conversa restrita ativada. Para enviar e receber mensagens, use o celular principal.':'Conversa restrita desativada.'
    save.run(sid,jid,id,at,JSON.stringify({id,ts:at,system:true,mine:false,text}))
    if(!historical)record(jid,id,false,text,at,undefined,null,null,null,null,false,true)
    else changed()
  }
  function restoreRestrictions(rows){
    for(const row of rows.filter(x=>x.sessionId===sid&&x.to?.endsWith('@g.us')).sort((a,b)=>a.observedAt-b.observedAt))
      if(row.limited===false)restriction(row.to,false,row.observedAt,true)
  }
  function unavailable(e){
    const jid=bare(e?.key?.remoteJid)
    if(e?.kind!=='sender_drop'||!jid)return
    const at=Number(e.timestampSeconds)||Date.now()/1000
    restriction(jid,true,Math.floor(at*1000))
  }
  const pendingCommunity=new Set()
  async function recoverCommunity(key,message,ts,stored=false){
    const jid=key.remoteJid,token=jid+'|'+key.id
    if(!allowed(jid)||!jid.endsWith('@g.us')||primaryOnly.get(jid)?.active||pendingCommunity.has(token)||one.get(sid,jid,key.id))return
    const sdk=createRequire(import.meta.url)
    const api=sdk(joinSdk(dirname(sdk.resolve('zapo-js')),'message/crypto/addon-crypto.js'))
    const item=api.identifyEncryptedAddon(message),parent=item?.targetMessageKey
    if(!parent?.id||parent.remoteJid&&parent.remoteJid!==jid||!['comment','reaction'].includes(item.kind))return
    const {source,key:originalKey}=target(jid,parent.id)
    const messageSecret=source?.messageContextInfo?.messageSecret
    const own=ownIds.find(x=>x?.endsWith('@lid'))||ownIds[0]
    const author=bare(parent.participant||originalKey.participant||(originalKey.fromMe&&own))
    const actor=bare(key.participant||(key.fromMe&&own))
    if(!messageSecret||!author||!actor)return
    pendingCommunity.add(token)
    try{
      const bytes=await api.decryptAddonPayload({messageSecret,stanzaId:parent.id,parentMsgOriginalSender:author,
        modificationSender:actor,modificationType:item.modificationType,ciphertext:item.encPayload,iv:item.encIv})
      if(closed||one.get(sid,jid,key.id)||primaryOnly.get(jid)?.active||stored&&!owned.get(sid,jid,key.id))return
      target(jid,parent.id)
      const decrypted=api.decodeAddonPlaintext(item.kind,bytes)
      // Linked devices also send the inner Message directly.
      if(item.kind==='comment'&&!decrypted.comment?.message){
        const inner=proto.Message.decode(bytes)
        if(!inner.extendedTextMessage&&!inner.conversation)return
        decrypted.comment={message:inner}
      }
      addon({key,kind:item.kind,targetMessageId:parent.id,timestampSeconds:ts/1000,decrypted})
    }finally{pendingCommunity.delete(token)}
  }
  function receive(e,confirmed=true){
    const k=e?.key
    if(k&&!k.fromMe&&e.pushName&&!e.offline)rememberName(k.participant||k.remoteJid,'push',e.pushName)
    if(isHdChild(e.message)||feed.capture(e))return
    if(!k?.id||!e.message)return
    if(e.message.encReactionMessage||e.message.encCommentMessage){
      void recoverCommunity(k,e.message,Number(e.timestampSeconds||e.rawNode?.attrs?.t)*1000||Date.now()).catch(()=>{})
      return
    }
    if(k.fromMe&&deviceSyncEvent(e.message))return
    if(k.remoteJid&&inspect(e.message).m?.conditionalRevealMessage?.conditionalRevealMessageType===1)markSchedule(k.remoteJid,k.id)
    if(e.offline){
      if(e.message.pollUpdateMessage)void readPollUpdate(e).catch(()=>{})
      return
    }
    const jid=bare(k.remoteJid)
    const setting=e.message.limitSharingMessage?.message?.protocolMessage?.limitSharing||e.message.protocolMessage?.limitSharing
    if(typeof setting?.sharingLimited==='boolean'){
      if(!setting.sharingLimited)restriction(jid,false,Number(e.timestampSeconds)*1000||Date.now())
      return
    }
    const protocol=inspect(e.message).m?.protocolMessage
    const removal=revoke(e.message,k.remoteJid)
    if(removal)return record(k.remoteJid,k.id,!!k.fromMe,'🚫 Mensagem apagada',Number(e.timestampSeconds)*1000||Date.now(),k.participant,removal,null,null,null,false,true,confirmed)
    if(protocol?.type===14&&protocol.editedMessage)return incomingEdit(k,protocol.key?.id,protocol)
    if(isEditEnvelope(e.message))return
    if(!k.fromMe)stopActivity(bare(k.remoteJid),bare(k.participant||k.remoteJid))
    if(k.remoteJid.endsWith('@g.us')&&(k.fromMe||(k.participant&&ownIds.includes(bare(k.participant))))){
      saveOwnTag(k.remoteJid,ownLabel(e.message,Number(e.timestampSeconds)*1000||Date.now()))
    }
    const pin=messageNotice(e.message,k.fromMe,k.participant||k.remoteJid,cache?.labels,e.pushName)
    if(!inspect(e.message).once&&(e.message.pollUpdateMessage||e.message.encEventResponseMessage)){
      if(e.message.pollUpdateMessage)void readPollUpdate(e).catch(()=>{})
      return record(k.remoteJid,k.id,!!k.fromMe,describe(e.message),Date.now(),k.participant||(!k.remoteJid.endsWith('@g.us')?k.remoteJid:undefined),pollNotice(e.message,e.pushName),null,null,null,false,true)
    }
    if(pin)trackPin(k.remoteJid,e.message,Number(e.timestampSeconds)*1000||Date.now())
    if(pin)return record(k.remoteJid,k.id,!!k.fromMe,pin,Date.now(),k.participant,null,null,null,null,false,true,true,labelState(e.message))
    if(!inspect(e.message).once){
      liveSources.set(k.remoteJid+'|'+k.id,e.message)
      if(liveSources.size>200)liveSources.delete(liveSources.keys().next().value)
    }
    const content=inspect(e.message).m
    if(!k.fromMe&&!extra.get(k.remoteJid)?.has(k.id)&&!content?.pollUpdateMessage&&!content?.encEventResponseMessage&&!reactionOf(e.message)){
      const mentioned=!!messageFlags(e.message,Date.now(),ownIds).mentionedMe
      if(allowed(k.remoteJid)){
        trackChat.run(sid,k.remoteJid)
        addUnread.run(sid,k.remoteJid,k.id,Date.now(),Number(mentioned))
      }
    }
    media.remember(e);player.remember(e)
    const card=interactive(e.message)
    if(card?.location?.live)card.location.duration=e.locationDuration
    const ts=Number(e.timestampSeconds)*1000||Date.now()
    record(k.remoteJid,k.id,!!k.fromMe,describe(e.message),ts,k.participant,card,media.meta(e.message,k.remoteJid,k.id)||playable(e.message)?.meta,quoteOf(e.message),reactionOf(e.message),false,false,confirmed===true&&!inspect(e.message).once&&!e.message.ephemeralMessage)
    const liveRow=extra.get(k.remoteJid)?.get(k.id)
    if(liveRow&&typeof e.pushName==='string')liveRow.pushName=e.pushName.trim().slice(0,100)
  }
  const responses=new Map() ,addedOptions=new Map()
  function pollState(jid,id){
    const k=jid+'|'+id
    if(!responses.has(k)){
      const votes=new Map()
      votes.times=new Map()
      for(const {actor,value,at} of pollRows.all(sid,jid,id)){
        if(actor==='#secret')continue
        const names=JSON.parse(value)
        if(actor==='#options')addedOptions.set(k,names)
        else {votes.set(actor,names);votes.times.set(actor,at)}
      }
      responses.set(k,votes)
      if(responses.size>150){
        const oldest=responses.keys().next().value
        responses.delete(oldest);addedOptions.delete(oldest)
      }
    }
    return responses.get(k)
  }
  function pollSecret(to,id,source){
    return source?.messageContextInfo?.messageSecret||inspect(source).m?.messageContextInfo?.messageSecret||
      local.prepare("SELECT value FROM panel_poll_state WHERE session=? AND chat=? AND id=? AND actor='#secret'").get(sid,to,id)?.value
  }
  function savedBallot(jid,id){
    return extra.get(jid)?.get(id)?.card?.ballot||sent(jid,id)?.card?.ballot
  }
  const editTimes=new Map()
  function incomingEdit(key,id,protocol){
    const jid=key?.remoteJid
    if(!allowed(jid)||!id||!protocol?.editedMessage||protocol.key?.id!==id)return
    if(protocol.key.remoteJid&&bare(protocol.key.remoteJid)!==bare(jid))return
    let original
    try{original=target(jid,id)}catch{return}
    if(original.key.fromMe!==!!key.fromMe)return
    if(jid.endsWith('@g.us')&&!key.fromMe){
      const sender=bare(original.key.participant)
      if(!sender||![bare(key.participant),bare(key.participantAlt)].includes(sender))return
    }
    const {m,once}=inspect(protocol.editedMessage)
    const media=inspect(original.source).m
    const field=['imageMessage','videoMessage','documentMessage'].find(k=>m?.[k])
    if(field&&(!media?.[field]||m[field].viewOnce))return
    const text=field?m[field].caption:m?.conversation||m?.extendedTextMessage?.text
    if(once||typeof text!=='string'||!text.trim())return
    const token=jid+'|'+id,ts=Number(protocol.timestampMs)||0
    if(ts&&ts<=(editTimes.get(token)||0))return
    if(ts)editTimes.set(token,ts)
    if(editTimes.size>1000)editTimes.delete(editTimes.keys().next().value)
    edited(jid,id,text,ts||Date.now())
  }
  function rsvp(e){
    const group=e?.data?.xwa2_notify_group_on_prop_change
    if(!e?.offline&&/^\d+@g\.us$/.test(group?.id))if(group.properties?.limit_sharing?.limit_sharing_enabled===false)restriction(group.id,false)
    const d=e?.data?.xwa2_notify_event_on_rsvp
    if(e?.operationName!=='NotificationEventRsvp'||!d||!ownIds.includes(d.creator_lid))return
    const actor=d.invitee_lid,id=String(d.event_id)
    const at=Math.floor(Number(d.invitee_last_updated_ts_usec)/1000)
    if(!/^\d+@lid$/.test(actor)||!/^\d{1,30}$/.test(id)||!Number.isSafeInteger(at)||at<=0)return
    const label=new Map([['GOING',Number(d.extra_guest_count)>0?'Vou com convidado':'Vou'],['NOT_GOING','Não vou'],['MAYBE','Talvez']]).get(d.rsvp_status)
    if(!label)return
    const key=ownIds.includes(actor)?'self':actor
    if(putPoll.run(sid,'#invite',id,key,JSON.stringify([label]),at).changes){
      responses.delete('#invite|'+id)
      changed()
    }
  }
  function addon(e){
    if(e.kind==='message_edit'&&feed.capture({...e,message:e.decrypted?.message}))return
    if(e.kind==='message_edit')return incomingEdit(e.key,e.targetMessageId,e.decrypted?.message?.protocolMessage)
    const jid=e.key?.remoteJid
    if(allowed(jid)&&e.targetMessageId&&e.key.id&&['reaction','comment'].includes(e.kind)){
      const r=e.decrypted?.reaction,comment=e.decrypted?.comment?.message
      if(!r&&!comment)return
      const ts=Number(e.timestampSeconds||e.rawNode?.attrs?.t)*1000||Date.now()
      const reaction=r?{target:e.targetMessageId,emoji:r.text||'',time:Number(r.senderTimestampMs)||ts}:undefined
      record(jid,e.key.id,!!e.key.fromMe,r?(r.text?'Reagiu com '+r.text:'Reação removida'):describe(comment),ts,bare(e.key.participant),comment?{commentTarget:e.targetMessageId}:undefined,null,null,reaction,false,false,false)
      save.run(sid,jid,e.key.id,ts,JSON.stringify(extra.get(jid).get(e.key.id)))
      return
    }
    if(!allowed(jid)||!e.targetMessageId||!['poll_vote','event_response','poll_add_option','poll_edit'].includes(e.kind))return
    let actor=e.key.fromMe?'self':bare(e.key.participant||(!jid.endsWith('@g.us')&&jid))
    if(!actor)return
    const k=jid+'|'+e.targetMessageId
    const votes=pollState(jid,e.targetMessageId)
    if(e.kind==='poll_add_option'||e.kind==='poll_edit'){
      const update=inspect(e.decrypted?.message).m
      const options=interactive(update)?.ballot?.options||[update?.pollAddOptionMessage?.optionName]
      const added=options.filter(x=>typeof x==='string'&&x.length)
      if(added.length){
        addedOptions.set(k,[...new Set([...(addedOptions.get(k)||[]),...added])].slice(0,100))
        putPoll.run(sid,jid,e.targetMessageId,'#options',JSON.stringify(addedOptions.get(k)),Date.now())
        changed()
      }
      return
    }
    let choice=e.kind==='poll_vote'?e.decrypted?.selectedOptionNames:[['',Number(e.decrypted?.eventResponse?.extraGuestCount)>0?'Vou com convidado':'Vou','Não vou','Talvez'][e.decrypted?.eventResponse?.response]]
    // O Zapo pode entregar o voto V6 já decodificado sem os nomes das opções.
    const decodedVote=e.decrypted?.pollVote||e.pollVote
    const selected=decodedVote?(decodedVote.selectedOptions??[]):undefined
    let poll
    if(e.kind==='poll_vote'){
      poll=savedBallot(jid,e.targetMessageId)
      if(!poll)try{poll=interactive(target(jid,e.targetMessageId).source)?.ballot}catch{}
      if(actor!=='self'&&poll?.hidden!==false)
        actor=createHash('sha256').update(JSON.stringify([sid,jid,e.targetMessageId,actor])).digest('hex')
    }
    if(choice==null&&Array.isArray(selected)){
      try{
        const options=poll?.options||[]
        const names=new Map([...options,...addedOptions.get(k)||[]].map(name=>[createHash('sha256').update(name).digest('hex'),name]))
        choice=selected.map(value=>names.get(Buffer.from(value).toString('hex')))
      }catch{return}
    }
    if(!Array.isArray(choice)||choice.some(x=>!x||typeof x!=='string'))return
    if(e.kind==='poll_vote'){
      const eventKey=e.key.id&&jid+'|'+e.key.id
      if(eventKey&&eventById.get(sid,jid,e.key.id))return
      const at=Number(e.raw?.pollUpdateMessage?.senderTimestampMs)||Number(e.timestampSeconds)*1000||Date.now()
      choice=[...new Set(choice)]
      if(poll&&choice.length>poll.max)return
      const data=JSON.stringify(choice)
      if(eventKey)saveVote.run(sid,jid,e.targetMessageId,e.key.id,actor,at,data)
      if(!putPoll.run(sid,jid,e.targetMessageId,actor,data,at).changes){
        if(eventKey)changed()
        return
      }
      votes.times.set(actor,at)
    }
    if(e.kind==='event_response'){
      const at=Number(e.decrypted.eventResponse.timestampMs)||Number(e.timestampSeconds)*1000||Date.now()
      if(!putPoll.run(sid,jid,e.targetMessageId,actor,JSON.stringify(choice),at).changes)return
      votes.times.set(actor,at)
    }
    votes.set(actor,choice)
    responses.set(k,votes)
    if(responses.size>150)responses.delete(responses.keys().next().value)
    revision++;for(const notify of listeners)notify()
  }
  async function respond(client,to,id,choices){
    const {key,source}=target(to,id)
    pollState(to,id)
    const ballot=interactive(source)?.ballot||savedBallot(to,id)
    const secret=pollSecret(to,id,source)
    if(!ballot||ballot.invite||!secret||secret.length!==32||ballot.canceled||ballot.end&&ballot.end*1000<=Date.now())throw Error()
    ballot.options=[...new Set([...ballot.options,...addedOptions.get(to+'|'+id)||[]])]
    if(!Array.isArray(choices)||choices.length>ballot.max||new Set(choices).size!==choices.length||choices.some(x=>!ballot.options.includes(x)))throw Error()
    const me=client.getCredentials()
    let authorJid=key.fromMe?bare(me.meLid||me.meJid):key.participant||to
    let voter=bare(me.meJid)
    if(to.endsWith('@g.us')&&me.meLid){
      const meta=await client.group.queryGroupMetadata(to)
      if(meta.jid!==to)throw Error()
      const lid=meta.addressingMode==='lid'||(!meta.addressingMode&&meta.participants?.some(p=>p.jid?.endsWith('@lid')))
      voter=bare(lid?me.meLid:me.meJid)
      if(key.fromMe)authorJid=voter
      else{
        const domain=lid?'@lid':'@s.whatsapp.net'
        authorJid=groupParticipantIds(findGroupParticipant(meta,authorJid)).find(x=>x.endsWith(domain))||bare(authorJid)
      }
    }
    const parent={id,fromMe:key.fromMe,authorJid,messageSecret:secret,...(to.endsWith('@g.us')?{participant:authorJid}:{})}
    const event=ballot.type==='event'
    if(!choices.length&&(event||!pollState(to,id).get('self')?.length))throw Error()
    const extraGuestCount=choices[0]==='Vou com convidado'?1:0
    const response=extraGuestCount?1:['','Vou','Não vou','Talvez'].indexOf(choices[0])
    if(event&&(response<1||extraGuestCount&&!ballot.guests))throw Error()
    let content=event?{type:'event-response',event:parent,extraGuestCount,response:['','going','not_going','maybe'][response]}:
      {type:'poll-vote',poll:parent,selectedOptionNames:choices}
    let options
    if(!choices.length){
      // O envio tipado do Zapo 1.14 rejeita listas vazias. Use a atualização nativa.
      const sdk=createRequire(import.meta.url)
      const base=joinSdk(dirname(sdk.resolve('zapo-js')),'message/crypto')
      const {encryptAddonPayload}=sdk(joinSdk(base,'addon-crypto.js'))
      const {WA_USE_CASE_SECRET_MODIFICATION_TYPES}=sdk(joinSdk(base,'use-case-secret.js'))
      const encIv=randomBytes(12)
      const encPayload=await encryptAddonPayload({
        messageSecret:secret,stanzaId:id,parentMsgOriginalSender:authorJid,modificationSender:voter,
        modificationType:WA_USE_CASE_SECRET_MODIFICATION_TYPES.POLL_VOTE,iv:encIv,
        payload:proto.Message.PollVoteMessage.encode({selectedOptions:[]}).finish()
      })
      content={pollUpdateMessage:{pollCreationMessageKey:{...key,participant:parent.participant},
        vote:{encIv,encPayload},senderTimestampMs:Date.now()}}
    }else if(voter.endsWith('@lid')){
      // Zapo 1.14 passes meJid (PN) to the typed vote builder even for LID groups.
      const sdk=createRequire(import.meta.url)
      const {buildMediaMessageContent}=sdk(joinSdk(dirname(sdk.resolve('zapo-js')),'client/messaging/messages.js'))
      options={id:randomUUID().replaceAll('-','').toUpperCase()}
      const built=await buildMediaMessageContent({serverClock:{nowMs:Date.now}},content,{to,meJid:voter,outgoingStanzaId:options.id})
      if(!(event?built.message?.encEventResponseMessage:built.message?.pollUpdateMessage))throw Error()
      content=built.message
    }
    const sent=await client.message.send(to,content,options)
    if(!sent?.id||sent.ack?.error||sent.ackNode?.attrs?.error||(!event&&!sent.ack))throw Error()
    addon({key:{fromMe:true,remoteJid:to},targetMessageId:id,kind:event?'event_response':'poll_vote',decrypted:{selectedOptionNames:choices,eventResponse:{response,extraGuestCount}}})
  }
  function outgoing(e,confirmed=false){
    if(e.to==='status@broadcast')return feed.capture({key:{remoteJid:e.to,id:e.id,fromMe:true},message:e.message})
    if(!e.id||!allowed(e.to)||!e.message||e.message.encCommentMessage||e.message.encReactionMessage||primaryOnly.get(bare(e.to))?.active)return
    const {once,m,temporary}=inspect(e.message)
    if(!once&&(m?.imageMessage||m?.videoMessage||m?.documentMessage)){
      const key=e.to+'|'+e.id,ticket=Symbol()
      recentMedia.set(key,{raw:e.message,ticket})
      const field=['imageMessage','videoMessage','documentMessage'].find(k=>m[k])
      const part=m[field]
      if(!temporary&&!part.viewOnce&&!part.contextInfo?.expiration&&!m.ptvMessage){
        try{
          const bytes=proto.Message.encode({[field]:part}).finish()
          if(bytes.length<=524288)putRef.run(sid,e.to,e.id,Date.now()+900000,bytes)
        }catch{console.warn('[ZapoClient] Referência de legenda disponível apenas nesta execução.')}
      }
      if(recentMedia.size>100)recentMedia.delete(recentMedia.keys().next().value)
      setTimeout(()=>{if(recentMedia.get(key)?.ticket===ticket)recentMedia.delete(key)},900000).unref()
    }
    if(!m||(m.protocolMessage&&m.protocolMessage.type!==32&&!revoke(e.message,e.to)&&(once||m.protocolMessage.type!==30||!m.protocolMessage.memberLabel))||m.pollUpdateMessage||m.encEventResponseMessage)return
    if(once){media.remember({key:{remoteJid:e.to,id:e.id,fromMe:true},message:e.message});record(e.to,e.id,true,describe(e.message),Date.now(),undefined,undefined,media.meta(e.message,e.to,e.id),undefined,undefined,true,false,false);return}
    receive({key:{remoteJid:e.to,id:e.id,fromMe:true},message:e.message},confirmed===true)
  }
  let cache,until=0
  async function sendCommunity(client,current,to,id,text,isReaction){
    const {key,source}=target(to,id)
    const messageSecret=source?.messageContextInfo?.messageSecret
    if(messageSecret?.length!==32||!to.endsWith('@g.us'))throw Error()
    const meta=await client.group.queryGroupMetadata(to)
    const me=client.getCredentials()
    const sender=bare(meta.addressingMode==='lid'||!meta.addressingMode&&meta.participants?.some(p=>p.jid?.endsWith('@lid'))?me.meLid:me.meJid)
    const author=key.fromMe?sender:bare(key.participant)
    if(meta.jid!==to||!meta.defaultSubgroup||!sender||!author||!findGroupParticipant(meta,sender))throw Error()
    const sdk=createRequire(import.meta.url),base=joinSdk(dirname(sdk.resolve('zapo-js')),'message/crypto')
    const {encryptAddonPayload}=sdk(joinSdk(base,'addon-crypto.js'))
    const {WA_USE_CASE_SECRET_MODIFICATION_TYPES:types}=sdk(joinSdk(base,'use-case-secret.js'))
    const encIv=randomBytes(12),time=Date.now(),targetMessageKey={...key,participant:author}
    const payload=isReaction?proto.Message.ReactionMessage.encode({key:targetMessageKey,text,senderTimestampMs:time}).finish():
      proto.Message.encode({extendedTextMessage:{text}}).finish()
    const encPayload=await encryptAddonPayload({messageSecret,stanzaId:id,parentMsgOriginalSender:author,modificationSender:sender,
      modificationType:isReaction?types.ENC_REACTION:types.ENC_COMMENT,iv:encIv,payload})
    if(current()!==client||disabledGroup(to))throw Error()
    const sent=await client.message.send(to,{[isReaction?'encReactionMessage':'encCommentMessage']:{targetMessageKey,encPayload,encIv}},{quote:null})
    const mid=sent?.key?.id||sent?.id
    if(!mid)throw Error()
    addon({key:{remoteJid:to,id:mid,fromMe:true},kind:isReaction?'reaction':'comment',targetMessageId:id,
      decrypted:isReaction?{reaction:{text,senderTimestampMs:time}}:{comment:{message:{conversation:text}}}})
    return {ok:true}
  }
  return {sendCommunity,disabledGroup,markSeen,cleanup:createCleanup(path,cachePath,sid,rows=>{
    for(const [jid,id] of rows){
      forgetUnread.run(sid,jid,id)
      extra.get(jid)?.delete(id)
      const key=jid+'|'+id
      liveSources.delete(key);recentMedia.delete(key);edits.delete(key);versions.delete(key)
    }
    cache=null
  }),previewOwn:media.preview,setMute,markSchedule,cancelPlan,stats,stories:feed,rememberSubject:(jid,name)=>{if(name){book.subject(jid,name);if(jid.endsWith('@g.us'))knownGroups.add(jid)}},deletedContent:deleted.content,respond,rsvp,rememberPoll,pictureEvent,receipt,messageInfo,chatstate,resetActivity,setOwn,updateOwnIdentity,ownTag,saveOwnTag,outgoing,addon,contacts:()=>db.prepare('SELECT jid,phone_number,display_name,push_name,username FROM mailbox_contacts WHERE session_id=?').all(sid),
      quotedText(to,id){
        const source=target(to,id).source
        return source&&quoteOf(source,65536)?.text
      },
      lookupBusiness,businessEvent(e){if(e?.action==='verified_name_update'||e?.action==='business_removed')rememberName(e.bizJid,'business',e.action==='business_removed'?'':e.verifiedName?.name)},packs:player.packs,storeOutgoing:player.store,favorites:player.favorites,favorite:player.favorite,target,markMessage,record,receive,subscribe,groupEvent,captionEdit,canEdit,edited,editHistory,apply:actions.apply,get historyProgress(){return Date.now()-progressTime<90000?syncPercent:undefined},
      invalidate(chunk){
        if(chunk)seedPending=true
        scannedTags.clear()
        if(Number.isFinite(chunk?.progress)&&chunk.progress>=0&&chunk.progress<=100){
          syncPercent=Math.round(chunk.progress);progressTime=Date.now()
        }
        until=0;revision++;for(const notify of listeners)notify()},get revision(){return revision},play:player.get,openMedia:(client,to,id,once)=>{
        const photo=!once&&(extra.get(to)?.get(id)?.photo||sent(to,id)?.photo)
        const row=photo?.type==='Foto'&&!photo.once&&player.outgoing(to,id)
        return row?.mime==='image/jpeg'?{image:'data:image/jpeg;base64,'+row.bytes.toString('base64')}:media.open(client,to,id,once,b=>proto.Message.decode(b),player)
      },groups:()=>threads.all(sid).map(r=>r.jid).filter(j=>allowed(j)&&j.endsWith('@g.us')),lookup:jid=>cache?.labels(jid),close:()=>{closed=true;clearInterval(cleanupRefs);resetActivity();store?.close();local.close();actions.close();player.close();book.close();db.close()},
    restoreRestrictions,groupRestriction:(jid,value,at)=>{
      const prev=primaryOnly.get(jid)
      if(value===false&&prev?.active)restriction(jid,value,at)
    },unavailable,restricted:jid=>primaryOnly.get(bare(jid))?.active===true,requestHints,ownPhotoIds:()=>ownIds.filter(allowed),
    oldestStored(jid){
      return oldestStored.get(sid,jid)
    },
    read(jid,before=Date.now()+86400000){
      if(seedPending){seedUnread();seedPending=false}
      if(!cache||Date.now()>until){
        const labels=book.refresh()
        const items=threads.all(sid).filter(x=>allowed(x.jid))
        const previews=new Map()
        for(const row of items){
          try{
            const [last]=visible(latest.iterate(sid,row.jid))
            if(!last){row.internal=true;continue}
            const {id,bytes,mine,sender}=last
            row.ts=last.ts;row.latestId=id;row.mine=!!mine;row.sender=sender
            if(bytes){
              const raw=proto.Message.decode(bytes)
              Object.assign(row,messageFlags(raw,row.ts,ownIds))
              if(isEditEnvelope(raw)){
                previews.set(row.jid,'Mensagem editada')
                continue
              }
              const notice=messageNotice(raw,mine,sender||row.jid,labels)
              row.system=!!notice
              previews.set(row.jid,(notice||describe(raw)).slice(0,120))
            }
          }catch{}
        }
        cache={labels,items:items.filter(row=>!row.internal),previews}
        until=Date.now()+5000
      }
      const {labels,items}=cache
      const latestRows=new Map(items.map(x=>[x.jid,x]))
      const byId=new Map(items.map(x=>[x.jid,x.ts]))
      const previews=new Map(lastSent.all(sid).map(r=>[r.chat,JSON.parse(r.data)]))
      for(const [to,row] of previews)byId.set(to,Math.max(byId.get(to)||0,row.ts))
      for(const [key,entries] of extra){
        const row=[...entries.values()].reverse().find(x=>!String(x.id).startsWith('primary-only-'))
        if(row)byId.set(key,Math.max(byId.get(key)||0,row.ts))
      }
      for(const jid of knownGroups)if(!byId.has(jid))byId.set(jid,0)
      const states=actions.snapshot()
      const unread=new Map(unreadRows.all(sid).map(r=>[r.chat,r]))
      for(const row of baselineRows.all(sid)){
        const live=unread.get(row.chat)
        unread.set(row.chat,{count:row.count+(live?.count||0),at:Math.max(row.at,live?.at||0),mention:live?.mention||0})
      }
      for(const [to,state] of states)if(state.cut&&!state.removed&&!byId.has(to))byId.set(to,state.cut)
      const chats=[...byId].map(([to,ts])=>{
        const state=states.get(to),cut=state?.cut||0
        if(state?.removed&&ts<=cut)return null
        const recent=[...extra.get(to)?.values()||[]].reduce((a,b)=>!a||b.ts>=a.ts?b:a,previews.get(to))
        const last=recent?.ts>=ts?recent:latestRows.get(to)
        const latestId=recent?.ts>=ts?recent.id:last?.latestId
        const hidden=latestId&&actions.marks(to).find(x=>x.id===latestId&&x.action!=='pin')
        const preview=hidden?'Mensagem apagada':recent?.ts>=ts?(edits.get(to+'|'+recent.id)||noticeText(recent)).slice(0,120):edits.get(to+'|'+latestId)?.slice(0,120)??cache.previews.get(to)
        const normal=ts>cut&&!hidden&&last&&!last.system
        const actor=normal&&bare(last.sender)
        const previewAuthor=normal&&to.endsWith('@g.us')?(last.mine?'Você':actor&&actor!==to?labels(actor)?.name:''):''
        let delivery=''
        if(normal&&last.mine&&latestId){
          const receipts=actions.receipts(to,latestId)
          delivery=receipts.some(r=>r.status==='read'||r.status==='played')?'read':receipts.length?'delivered':'sent'
        }
        const pending=pendingMute.get(to)
        let muted=!!state?.muted
        if(pending){
          if(pending.until<Date.now()||muted===(pending.end>Date.now()))pendingMute.delete(to)
          else muted=pending.end>Date.now()
        }
        const flags=latestId&&liveSources.has(to+'|'+latestId)?messageFlags(liveSources.get(to+'|'+latestId),ts,ownIds):last
        const shown=flags?.mentionedMe&&!last.mine&&preview?preview.replace(/@(\d{5,20})\b/g,(token,num)=>ownIds.some(j=>j?.split('@')[0]===num)?'@Você':token):preview
        const pendingUnread=ts>cut?unread.get(to):null
        return {to,ts,cut,muted,delivery,previewExpiry:flags?.expiresAt||0,previewAuthor:previewAuthor||normal&&to.endsWith('@g.us')&&last.pushName||'',unread:pendingUnread?.count||0,unreadAt:pendingUnread?.at||0,mentionedMe:!!pendingUnread?.mention,activity:activity(to,labels),pinned:!!state?.pinned&&!state?.archive,archived:!!state?.archive,preview:!ts?"":ts<=cut?"Conversa limpa":shown===unknown?"Conteúdo indisponível":shown,...labels(to)}
      }).filter(Boolean).sort((a,b)=>b.pinned-a.pinned||b.ts-a.ts)
      const rows=new Map()
      const cut=states.get(jid)?.cut||0
      if(allowed(jid)){
        let loaded=0
        for(const row of visible(history.iterate(sid,jid,before))){
          if(++loaded>80)break
          if(row.ts<=cut)continue
          let text=unknown,unknownType=row.bytes?'Dados inválidos':'Sem dados locais'
          let flags,memberState,card,photo,quote,reaction,forwarded=false,system=false;try{if(row.bytes){const raw=proto.Message.decode(row.bytes)
            if(raw.encReactionMessage||raw.encCommentMessage){
              rows.set(row.id,{id:row.id,ts:row.ts,editEnvelope:true})
              void recoverCommunity({remoteJid:jid,id:row.id,fromMe:!!row.mine,participant:row.sender},raw,row.ts,true).catch(()=>{})
              continue
            }
            if(isHdChild(raw)){rows.set(row.id,{id:row.id,ts:row.ts,editEnvelope:true});continue}
            const removal=revoke(raw,jid)
            if(removal){rows.set(row.id,{id:row.id,ts:row.ts,sender:row.sender,mine:!!row.mine,system:true,card:removal});continue}
            if(raw.pollUpdateMessage?.vote?.encPayload&&raw.pollUpdateMessage.pollCreationMessageKey?.id){
              const token=jid+'|'+row.id
              if(!recovering.has(token)&&!eventById.get(sid,jid,row.id)){
                recovering.add(token)
                if(recovering.size>1000)recovering.delete(recovering.values().next().value)
                void readPollUpdate({key:{id:row.id,remoteJid:jid,fromMe:!!row.mine,participant:row.sender},message:raw,timestampSeconds:row.ts/1000}).catch(()=>{})
              }
            }
            if(isEditEnvelope(raw)){
              // Preserve the pagination cursor even when a page contains edits.
              rows.set(row.id,{id:row.id,ts:row.ts,editEnvelope:true})
              continue
            }
            flags=messageFlags(raw,row.ts,ownIds);
            if(inspect(raw).m?.conditionalRevealMessage?.conditionalRevealMessageType===1)flags.pendingSchedule=true;
            memberState=labelState(raw);const pin=messageNotice(raw,row.mine,row.sender||jid,labels);if(pin)trackPin(jid,raw,row.ts);forwarded=isForwarded(raw);system=!!pin||!!raw.pollUpdateMessage||!!raw.encEventResponseMessage;text=pin||describe(raw);if(text===unknown)unknownType=unknownKind(raw);quote=quoteOf(raw);reaction=reactionOf(raw);photo=media.meta(raw,jid,row.id)||playable(raw)?.meta;if(!photo?.once)card=pollNotice(raw)||interactive(raw)}}catch{}
          rows.set(row.id,{...flags,id:row.id,text,memberState,unknownType:text===unknown?unknownType:undefined,forwarded,card,photo,quote,reaction,system,ts:row.ts,mine:!!row.mine,sender:row.sender})
        }
        for(const row of [...page.all(sid,jid,before,cut).map(x=>JSON.parse(x.data)),...extra.get(jid)?.values()||[]])if(row.ts<before&&row.ts>cut){
          const stored=rows.get(row.id)
          if(!stored||stored.editEnvelope&&(row.reaction||row.card?.commentTarget))rows.set(row.id,row)
          else{
            if(row.edited&&stored.mine){stored.text=row.text;stored.edited=true}
            if(row.system){stored.system=true;stored.text=row.text;if(row.card?.pollNotice||row.card?.revoked)stored.card=row.card}
            if(row.attachment)stored.attachment=true
            if(!stored.system&&!stored.photo?.once&&!stored.text?.startsWith('①')){stored.photo||=row.photo;if(row.card?.location)stored.card=row.card;else stored.card||=row.card}
            stored.pushName ||= row.pushName;stored.sender ||= row.sender;stored.quote ||= row.quote;stored.reaction ||= row.reaction
            if(stored.text?.startsWith('🕒 Mensagem programada')&&row.text&&row.text!==unknown)stored.text=row.text
            if(stored.text===unknown&&row.text&&row.text!==unknown){stored.text=row.text;stored.unknownType=undefined}
          }
        }
      }
      for(const r of rows.values())if(r.photo?.once)r.photo.canOpen=media.available(jid,r.id)
      const nextBefore=rows.size>=80?[...rows.values()].map(r=>r.ts).sort((a,b)=>b-a)[79]:undefined
      for(const [id,row] of rows)if(row.editEnvelope)rows.delete(id)
      const marks=allowed(jid)?actions.marks(jid,autoPin(jid),cut):[]
      for(const mark of marks){
        const row=rows.get(mark.id)
        if(mark.action==='mine')rows.delete(mark.id)
        if(row&&mark.action==='revoke')rows.set(row.id,{id:row.id,ts:row.ts,text:'Mensagem apagada',system:true})
      }
      for(const r of rows.values())if(r.card?.revoked&&r.card.revoked!==r.id)rows.delete(r.card.revoked)
      const voterNames=new Map()
      for(const row of rows.values()){
        if(row.card?.pollNotice&&row.card.pushName&&row.sender)
          voterNames.set(row.card.pollId+'|'+row.sender,row.card.pushName)
      }
      function voterName(actor,fallback){
        if(actor==='self')return 'Você'
        const name=actor&&labels(actor).name
        return name&&name!=='Contato sem nome'?name:fallback||'Participante'
      }
      const messages=[...rows.values()].sort((a,b)=>a.ts-b.ts).slice(-80).map(r=>{
        if(r.card?.revoked)return deleted.notice(jid,r,labels)
        if(r.card?.pollNotice){
          const id=r.card.pollId
          let ballot=rows.get(id)?.card?.ballot
          if(!ballot&&id)try{ballot=interactive(target(jid,id).source)?.ballot}catch{}
          const actor=r.mine?'self':r.sender||(!jid.endsWith('@g.us')&&jid)
          const publicVote=ballot?.type==='poll'&&ballot.hidden===false
          const name=publicVote?voterName(actor,r.card.pushName):null
          const delta=voteDelta(jid,id,eventById.get(sid,jid,r.id))
          const title=ballot?.question||rows.get(id)?.text?.split('\n')[0]?.replace(/^📊\s*/,'')
          const suffix=title?' · Enquete “'+title+'”':''
          if(name&&delta){
            const list=values=>values.map(x=>'“'+x+'”').join(', ')
            const parts=[]
            if(delta.removed.length)parts.push('desmarcou '+list(delta.removed))
            if(delta.added.length)parts.push('marcou '+list(delta.added))
            const text=name+' '+(parts.join(' e ')||(delta.empty?'retirou o voto':'atualizou o voto'))+'.'
            return {id:r.id,ts:r.ts,system:true,pollId:id,text:text+suffix}
          }
          const text=name?name+' atualizou o voto na enquete.':ballot?.hidden?'Voto registrado · Nomes ocultos':'Voto registrado na enquete.'
          return {id:r.id,ts:r.ts,system:true,pollId:id,text:text+suffix}
        }
        if(r.text===unknown&&!r.system&&!r.photo&&!r.card){
          const label=archiveLabel(jid,r.id)
          if(label){r.text=label;delete r.unknownType}
        }
        const result={...r,text:noticeText(r),sender:labels(r.sender).name}
        delete result.captionVersions
        if(r.mine&&!r.system&&!r.reaction&&!r.canCancel&&!r.privateNote){
          flushReceipt(jid,r.id)
          const receipts=actions.receipts(jid,r.id)
          result.read=receipts.some(x=>['read','played'].includes(x.status))
          result.delivery=result.read?'read':receipts.length?'delivered':'sent'
        }
        const scheduled=getSchedule.get(sid,jid,r.id)
        if(r.pendingSchedule||scheduled){
          const pending=r.text?.startsWith('🕒 Mensagem programada')
          result.scheduleNote=pending?(scheduled?.due?'Programada · '+new Date(scheduled.due*1000).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})+' (Brasília)':'Programada · aguardando liberação'):'Mensagem programada'
          const plan=scheduled&&planned.get(sid,jid,r.id)
          if(pending)result.text='Aguardando o WhatsApp'
          if(plan?.cancelled){result.text='Agendamento cancelado';result.scheduleNote='Cancelada';delete result.unknownType}
          else if(plan&&plan.due*1000>Date.now()&&r.mine&&!r.system){result.text=plan.body;result.canCancel=true;delete result.unknownType}
        }
        if(liveSources.has(jid+'|'+r.id))Object.assign(result,messageFlags(liveSources.get(jid+'|'+r.id),r.ts,ownIds))
        if(r.pushName&&(!result.sender||result.sender==='Contato sem nome'||result.sender.startsWith('+')))result.sender=r.pushName
        if(r.text===unknown&&!r.system&&!r.photo&&!r.card)result.unknownType=r.unknownType||unknownKind(liveSources.get(jid+'|'+r.id))
        if(r.mine&&r.text?.startsWith('Pacote · ')&&!result.photo&&liveSources.has(jid+'|'+r.id))result.photo=media.meta(liveSources.get(jid+'|'+r.id),jid,r.id)
        if(!r.system&&isForwarded(liveSources.get(jid+'|'+r.id)))result.forwarded=true
        if(!r.mine&&(!r.system||r.memberState)&&!r.reaction&&jid.endsWith('@g.us')&&r.sender){
          const person=labels(r.sender)
          result.senderId=person.lid?person.lid+'@lid':r.sender.replace(/:\d+(?=@)/,'')
        }
        if(!r.system&&edits.has(jid+'|'+r.id)){delete result.unknownType;result.text=edits.get(jid+'|'+r.id);result.edited=true}
        if(result.edited&&result.photo?.type==='Documento')result.photo={...result.photo,caption:result.text}
        const info=result.card?.ballot
        const votes=info?.invite?(r.mine&&info.eventId?pollState('#invite',info.eventId):new Map()):info?pollState(jid,r.id):null
        if(result.card?.ballot&&!r.system){
          const ballot={...result.card.ballot}
          if(ballot.invite)ballot.canVote=false
          else{
            try{ballot.canVote=pollSecret(jid,r.id,target(jid,r.id).source)?.length===32}
            catch{ballot.canVote=false}
          }
          ballot.options=[...new Set([...ballot.options,...addedOptions.get(jid+'|'+r.id)||[]])]
          if(ballot.type==='poll')ballot.total=[...votes.values()].filter(names=>names.length).length
          ballot.mine=votes?.get('self')||[]
          ballot.results=ballot.options.map(option=>{
            const actors=[...(votes||[])].filter(([,list])=>list.includes(option)).map(([actor])=>actor)
            if(ballot.hidden)return {count:actors.length,names:[]}
            const names=actors.map(a=>voterName(a,voterNames.get(r.id+'|'+a)))
            return {count:actors.length,names,...(ballot.type==='poll'?{voters:actors.map(a=>({id:a,at:votes.times.get(a)}))}:{})}
          })
          result.card={...result.card,ballot}
        }
        if(r.reaction){
          result.reaction={...r.reaction,stickerId:r.reaction.sticker?r.id:undefined,actor:r.mine?'self':r.sender?.replace(/:\d+(?=@)/,'')||jid,name:r.mine?'Você':result.sender||labels(jid).name}
        }
        if(r.quote){
          const source=rows.get(r.quote.id)
          const actor=bare(r.quote.participant||source?.sender)
          const author=actor&&!actor.endsWith('@g.us')?labels(actor).name:null
          result.quote={id:r.quote.id,status:r.quote.status,thumb:r.quote.thumb,
            author:r.quote.status?(actor&&ownIds.includes(actor)?'Você':author||'Autor não identificado')+' · Status':source?.mine?'Você':author||'Mensagem citada',
            text:(r.quote.text!==unknown&&r.quote.text)||(source?.text!==unknown&&source?.text?.slice(0,260))||'Mensagem original indisponível'}
        }
        return result
      })
      return {stories:feed.list(labels),chats,messages,revision,receiptRevision,marks,nextBefore}
    }}
}
