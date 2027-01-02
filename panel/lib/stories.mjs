import {proto} from 'zapo-js'
import {prepareAttachment,contactList} from './attachments.mjs'
const broadcast='status@broadcast',day=86400000
const channel=to=>/^\d{5,24}@newsletter$/.test(to)
const group=to=>/^\d{5,24}(-\d+)?@g\.us$/.test(to)
const person=to=>/^\d+@(lid|s\.whatsapp\.net)$/.test(to)
function inner(m){return m?.groupStatusMessageV2?.message||m?.groupStatusMessage?.message}
export function storyBody(raw){
 const m=raw?.deviceSentMessage?.message||raw?.ephemeralMessage?.message||raw
 return inner(m)||(['imageMessage','videoMessage','audioMessage','extendedTextMessage'].some(key=>m?.[key]?.contextInfo?.isGroupStatus)?m:null)
}
export function stories(db,local,sid,changed,own=()=>[]){
 local.exec('CREATE TABLE IF NOT EXISTS status_activity(s TEXT,j TEXT,k TEXT,a TEXT,t INTEGER,emoji TEXT,rt INTEGER,name TEXT,PRIMARY KEY(s,j,k,a))')
 local.exec('CREATE TABLE IF NOT EXISTS panel_status(s TEXT,k TEXT,j TEXT,a TEXT,m INTEGER,t INTEGER,b BLOB,PRIMARY KEY(s,j,k))')
 local.exec('CREATE TABLE IF NOT EXISTS status_dest(s TEXT,j TEXT,k TEXT,t INTEGER,audience TEXT,PRIMARY KEY(s,j,k))')
 local.exec('CREATE TABLE IF NOT EXISTS panel_status_privacy(session TEXT,account TEXT,mode INTEGER,people TEXT,PRIMARY KEY(session,account))')
 local.exec('CREATE TABLE IF NOT EXISTS panel_status_reads(s TEXT,k TEXT,t INTEGER,PRIMARY KEY(s,k))')
 local.exec('CREATE TABLE IF NOT EXISTS panel_status_mode(s TEXT PRIMARY KEY,hidden INTEGER NOT NULL)')
 const getMode=local.prepare('SELECT hidden FROM panel_status_mode WHERE s=?')
 const hidden=()=>getMode.get(sid)?.hidden===1
 const sendingReads=new Map()
 const dest=local.prepare('SELECT audience FROM status_dest WHERE s=? AND j=? AND k=?')
 local.exec('CREATE TABLE IF NOT EXISTS story_edits(s TEXT,j TEXT,k TEXT,edited INTEGER,caption TEXT,PRIMARY KEY(s,j,k))')
 function erase(j,k){
   local.prepare('DELETE FROM story_edits WHERE s=? AND j=? AND k=?').run(sid,j,k)
   local.prepare('INSERT OR REPLACE INTO status_dest VALUES(?,?,?,?,NULL)').run(sid,j,k,Date.now())
   local.prepare('DELETE FROM panel_status WHERE s=? AND j=? AND k=?').run(sid,j,k)
   local.prepare('DELETE FROM status_activity WHERE s=? AND j=? AND k=?').run(sid,j,k)
 }
 const find=local.prepare('SELECT m FROM panel_status WHERE s=? AND j=? AND k=? AND t>?')
 const people=local.prepare('SELECT * FROM status_activity WHERE s=? AND j=? AND k=? ORDER BY t DESC')
 const update=local.prepare(`INSERT INTO status_activity VALUES(?,?,?,?,?,?,?,?)
 ON CONFLICT(s,j,k,a) DO UPDATE SET t=min(t,excluded.t),name=coalesce(excluded.name,name),
 emoji=CASE WHEN excluded.rt>=rt THEN excluded.emoji ELSE emoji END,rt=max(rt,excluded.rt)`)
 function record(j,k,actor,time,emoji,name,notify=true){
   if(!k||!actor)return false
   const row=find.get(sid,j,k,Date.now()-day)
   if(!row)return false
   actor=actor.replace(/:\d+(?=@)/,'')
   if(own().includes(actor))actor='self'
   if(actor!=='self'&&(!person(actor)||!row.m))return true
   const t=Number.isSafeInteger(time)&&time>0&&time<=Date.now()+60000?time:Date.now()
   update.run(sid,j,k,actor,t,emoji||'',emoji===undefined?0:t,name||null)
   if(notify)changed()
   return true
 }
 function receipt(e){
   if(e.fromSelfDevice||!['read','played'].includes(e.status))return
   const attrs=e.rawNode?.attrs||{},chat=e.chatJid||attrs.from
   const actor=e.participantJid||attrs.participant||e.recipientJid||chat
   for(const id of new Set([e.stanzaId,...(e.messageIds||[])])){
     record(group(chat)?chat:broadcast,id,actor,Number(attrs.t)*1000)
   }
 }
 const prune=()=>{
   local.prepare('DELETE FROM story_edits WHERE s=? AND NOT EXISTS(SELECT 1 FROM panel_status p WHERE p.s=story_edits.s AND p.j=story_edits.j AND p.k=story_edits.k AND p.t>?)').run(sid,Date.now()-day)
   local.prepare('DELETE FROM panel_status_reads WHERE s=? AND t<=?').run(sid,Date.now()-day)
   local.prepare('DELETE FROM status_dest WHERE s=? AND t<=?').run(sid,Date.now()-day)
   local.prepare('DELETE FROM status_activity WHERE s=? AND NOT EXISTS (SELECT 1 FROM panel_status p WHERE p.s=status_activity.s AND p.j=status_activity.j AND p.k=status_activity.k AND p.t>?)').run(sid,Date.now()-day)
   local.prepare('DELETE FROM panel_status WHERE s=? AND t<=?').run(sid,Date.now()-day)
 }
 const insert=local.prepare('INSERT OR IGNORE INTO panel_status VALUES(?,?,?,?,?,?,?)')
 function channelStatus(node){
   const j=node?.attrs?.from
   if(node?.tag!=='status'||!channel(j))return false
   if(['8','7'].includes(node.attrs.edit)&&node.attrs.id){
     erase(j,node.attrs.id);changed();return true
   }
   if(!Array.isArray(node.content))return false
   const id=node.attrs.id||node.attrs.server_id,t=Number(node.attrs.t)
   const bytes=node.content.find(x=>x.tag==='plaintext')?.content
   if(!id||!Number.isFinite(t)||t<=0||!(bytes instanceof Uint8Array)||bytes.length>1048576)return false
   let message
   try{message=proto.Message.decode(bytes)}catch{return false}
   return capture({key:{remoteJid:j,id,participant:j},message,timestampSeconds:t,rawNode:node})
 }
 function capture(e,notify=true){
   const {remoteJid:j,id:k,participant,fromMe}=e.key||{}
   const envelope=e.message?.deviceSentMessage?.message||e.message
   const raw=j===broadcast?envelope?.ephemeralMessage?.message||envelope:envelope
   const m=j===broadcast?raw:channel(j)&&e.rawNode?.tag==='status'?raw?.ephemeralMessage?.message||raw:group(j)&&storyBody(raw)
   const p=raw?.editedMessage?.message?.protocolMessage||raw?.protocolMessage||m?.protocolMessage
   if((j===broadcast||group(j))&&p?.type===14&&p.key?.id&&p.editedMessage){
     const id=p.key.id
     const row=local.prepare('SELECT m,a,t FROM panel_status WHERE s=? AND j=? AND k=? AND t>?').get(sid,j,id,Date.now()-day)
     if(!row)return j===broadcast
     const author=String(participant||'').replace(/:\d+(?=@)/,'')
     if(!!row.m!==!!fromMe||(!row.m&&(!author||author!==row.a))||(p.key.remoteJid&&p.key.remoteJid!==j))return true
     const body=inner(p.editedMessage)||p.editedMessage
     const caption=body.imageMessage?.caption??body.videoMessage?.caption??body.extendedTextMessage?.text??body.conversation
     const ts=Number(p.timestampMs)||Number(e.timestampSeconds)*1000||Date.now()
     if(typeof caption==='string'&&ts>=row.t-1000&&ts<=Date.now()+60000){
       const result=local.prepare('INSERT INTO story_edits VALUES(?,?,?,?,?) ON CONFLICT(s,j,k) DO UPDATE SET edited=excluded.edited,caption=excluded.caption WHERE excluded.edited>edited').run(sid,j,id,ts,caption)
       if(result.changes&&notify)changed()
     }
     return true
   }
   const reaction=raw?.reactionMessage||m?.reactionMessage||e.decrypted?.reaction
   if(reaction?.key?.id){
     const to=reaction.key.remoteJid||j
     if((to===broadcast||to===j&&group(j))&&record(to,reaction.key.id,fromMe?'self':participant||e.key.participantAlt||j,Number(reaction.senderTimestampMs)||Number(e.timestampSeconds)*1000,reaction.text||'',e.pushName||e.rawNode?.attrs?.notify,notify))return true
   }
   if(raw?.protocolMessage?.type===0&&raw.protocolMessage.key?.id){
     const id=raw.protocolMessage.key.id
     const row=local.prepare('SELECT m,a FROM panel_status WHERE s=? AND j=? AND k=?').get(sid,j,id)
     if(row&&((row.m&&fromMe)||(!row.m&&!fromMe&&participant&&participant===row.a))){
       erase(j,id)
       if(notify)changed()
       return true
     }
   }
   if(!m||!k)return false
   if(dest.get(sid,j,k)?.audience===null)return true
   if(m.viewOnceMessage||m.viewOnceMessageV2||[m.imageMessage,m.videoMessage,m.audioMessage].some(x=>x?.viewOnce))return true
   const a=String(participant||'').replace(/:\d+(?=@)/,'')
   if(j===broadcast&&!fromMe&&!person(a))return true
   const t=Number(e.timestampSeconds)*1000||Date.now()
   if(t<=Date.now()-day||t>Date.now()+60000)return true
   const revoke=m.protocolMessage
   if(revoke?.type===0&&revoke.key?.id){
     const row=local.prepare('SELECT m,a FROM panel_status WHERE s=? AND j=? AND k=?').get(sid,j,revoke.key.id)
     if(row&&((row.m&&fromMe)||(!row.m&&!fromMe&&a&&row.a===a))){
       erase(j,revoke.key.id)
       if(notify)changed()
     }
   }else if(m.imageMessage||m.videoMessage||m.audioMessage||m.extendedTextMessage?.text||m.conversation){
     if(insert.run(sid,k,j,a,+!!fromMe,t,proto.Message.encode(m).finish()).changes&&notify)changed()
   }
   return true
 }
 prune()
 const recent=db.prepare("SELECT thread_jid j,message_id k,participant_jid a,from_me mine,timestamp_ms t,message_bytes b FROM mailbox_messages WHERE session_id=? AND timestamp_ms>? AND thread_jid!='status@broadcast' AND (thread_jid LIKE '%@g.us' OR instr(message_bytes,CAST('status@broadcast' AS BLOB))>0) ORDER BY timestamp_ms DESC LIMIT 3000")
 const broadcasts=db.prepare("SELECT thread_jid j,message_id k,participant_jid a,from_me mine,timestamp_ms t,message_bytes b FROM mailbox_messages WHERE session_id=? AND thread_jid='status@broadcast' AND timestamp_ms>? ORDER BY timestamp_ms")
 const since=Date.now()-day
 for(const r of [...broadcasts.all(sid,since),...recent.all(sid,since)].sort((a,b)=>a.t-b.t)){
   try{capture({key:{remoteJid:r.j,id:r.k,participant:r.a,fromMe:!!r.mine},message:proto.Message.decode(r.b),timestampSeconds:r.t/1000},false)}catch{}
 }
 const rows=local.prepare('SELECT j,k,a,m,t,edited,caption FROM panel_status LEFT JOIN story_edits USING(s,j,k) WHERE s=? AND t>? ORDER BY t')
 let next=0
 function list(labels){
   if(Date.now()>next){prune();next=Date.now()+60000}
   return rows.all(sid,Date.now()-day).map(r=>({...r,canDelete:!!r.m&&(group(r.j)||!!dest.get(sid,r.j,r.k)?.audience),activity:people.all(sid,r.j,r.k).map(x=>({a:x.a,t:x.t,emoji:x.emoji,name:x.a==='self'?'Você':x.name||labels(x.a)?.name||'Contato'})),owner:r.j===broadcast?r.m?'me':r.a:r.j,name:r.j===broadcast&&r.m?'Meu status':labels(r.j===broadcast?r.a:r.j)?.name||'Status'}))
 }
 async function handle(client,box,d,current){
   const {j,k,action}=d
   if(j!==broadcast&&!group(j)&&!(channel(j)&&['view','delete'].includes(action)))throw Error()
   const check=()=>{if(!client||client!==current())throw Error()}
   check()
   if(j===broadcast&&action==='viewMode')return {hidden:hidden()}
   if(j===broadcast&&action==='setViewMode'){
     if(typeof d.hidden!=='boolean')throw Error()
     local.prepare('INSERT OR REPLACE INTO panel_status_mode VALUES(?,?)').run(sid,Number(d.hidden))
     return {hidden:hidden()}
   }
   if(j===broadcast&&(action==='audience'||action==='setAudience')){
     const account=client.getCredentials()?.meJid?.split(/[:@]/)[0]
     if(!account)throw Error()
     const previous=local.prepare('SELECT mode,people FROM panel_status_privacy WHERE session=? AND account=?').get(sid,account)
     if(action==='audience')return {account,mode:previous?.mode??null,people:JSON.parse(previous?.people||'[]')}
     const {mode,people}=d
     if(!Number.isInteger(mode)||mode<0||mode>3||d.confirmed!==true||account!==d.account||!Array.isArray(people)||new Set(people).size!==people.length)throw Error()
     const known=new Set(contactList(client,box).filter(p=>!p.me).map(p=>p.pn))
     if((mode===0?people.length:!people.length)||people.some(n=>!known.has(n)))throw Error()
     await client.status.setPrivacy({mode:['CONTACTS','DENY_LIST','ALLOW_LIST','CLOSE_FRIENDS'][mode],userJids:people.map(n=>n+'@s.whatsapp.net')})
     check()
     local.prepare('INSERT OR REPLACE INTO panel_status_privacy VALUES(?,?,?,?)').run(sid,account,mode,JSON.stringify(people))
     return {ok:true}
   }
   if(action==='contacts'){
     const saved=new Set(box.contacts().filter(p=>p.display_name?.trim()).flatMap(p=>[p.jid,p.phone_number]).map(n=>n?.split('@')[0]))
     return contactList(client,box).filter(p=>!p.me).map(p=>({...p,saved:saved.has(p.pn)}))
   }
   if(action==='post'){
     const text=String(d.text||'').trim()
     if(d.confirmed!==true||text.length>700||(!text&&!d.bytes))throw Error()
     let recipients
     if(j===broadcast){
       const known=new Set(contactList(client,box).filter(p=>!p.me).map(p=>p.pn))
       if(!Array.isArray(d.people)||!d.people.length||d.people.some(n=>!known.has(n)))throw Error()
       const ids=new Map()
       for(const row of db.prepare('SELECT jid,lid,phone_number FROM mailbox_contacts WHERE session_id=?').all(sid)){
         const pn=[row.phone_number,row.jid].find(x=>/^\d{5,16}(@s\.whatsapp\.net)?$/.test(x))?.split('@')[0]
         const lid=[row.lid,row.jid].find(x=>/^\d+@lid$/.test(x))
         if(pn&&lid)ids.set(pn,lid)
       }
       recipients=[...new Set(d.people.map(n=>ids.get(n)||n+'@s.whatsapp.net'))]
     }
     const bg=/^#[a-f0-9]{6}$/i.test(d.color)?parseInt('ff'+d.color.slice(1),16):0xff148a64
     let body={extendedTextMessage:{text,backgroundArgb:bg,textArgb:0xffffffff,font:[0,8,2,10].includes(d.font)?d.font:0}}
     if(d.bytes){
       if(!['image','video','audio'].includes(d.kind))throw Error()
       const {type,media,mimetype}=await prepareAttachment({kind:d.kind,bytes:d.bytes})
       check()
       const upload=await client.message.upload(media,{type,mimetype})
       body={[type+'Message']:{...upload,mimetype,...(type==='audio'?{ptt:true}:{caption:text})}}
     }
     check()
     if(j!==broadcast)Object.values(body)[0].contextInfo={isGroupStatus:true}
     const statusSetting=['contacts','denylist','close_friends'].includes(d.setting)?d.setting:'allowlist'
     let sent
     try{
       sent=j===broadcast?await client.status.send({content:body,recipients,statusSetting}):
       await client.message.send(j,{groupStatusMessageV2:{message:body}},{customNodes:[{tag:'meta',attrs:{is_group_status:'true'}}],disableGroupEphemeralAutoInject:true})
     }catch(e){
       if(e.name==='MessagePublishNackError')return {ok:false,rejected:true,code:/\b400\b/.test(e.message)?400:null}
       throw e
     }
     if(sent?.ack?.error)return {ok:false,rejected:true,code:Number(sent.ack.error)}
     const id=sent?.messageId||sent?.id||sent?.key?.id
     if(!id)throw Error()
     if(recipients)local.prepare('INSERT OR REPLACE INTO status_dest VALUES(?,?,?,?,?)').run(sid,j,id,Date.now(),JSON.stringify({recipients,statusSetting}))
     capture({key:{remoteJid:j,id,fromMe:true},message:j===broadcast?body:{groupStatusMessageV2:{message:body}}})
     return {ok:true}
   }
   const r=local.prepare('SELECT * FROM panel_status WHERE s=? AND j=? AND k=? AND t>?').get(sid,j,k,Date.now()-day)
   if(!r)throw Error()
   if(channel(j)&&action==='delete'){
     if(d.confirmed!==true||typeof k!=='string'||!k)throw Error()
     const info=await client.newsletter.fetch(j,{fetchViewerMetadata:true})
     check()
     if(info.jid!==j||!['ADMIN','OWNER'].includes(String(info.viewerRole).toUpperCase()))throw Error()
     const result=await client.newsletterStatus.revoke(j,k)
     if(result?.id!==k)throw Error()
     erase(j,k);changed()
     return {ok:true}
   }
   if(action==='delete'){
     if(!r.m||d.confirmed!==true)throw Error()
     const audience=dest.get(sid,j,k)?.audience
     if(j===broadcast&&!audience)throw Error()
     const result=j===broadcast?await client.status.revokeStatus({messageId:k,...JSON.parse(audience)}):
       await client.message.send(j,{type:'revoke',target:{remoteJid:j,id:k,fromMe:true}},{disableGroupEphemeralAutoInject:true})
     if(!result?.id||result.ack?.error)throw Error()
     erase(j,k);changed()
     return {ok:true}
   }
   if(action==='seen'&&j===broadcast){
     if(r.m||!person(r.a)||own().includes(r.a))return {sent:false,reason:'self'}
     if(local.prepare('SELECT 1 FROM panel_status_reads WHERE s=? AND k=?').get(sid,k))return {sent:true}
     if(hidden())return {sent:false,reason:'hidden'}
     if(sendingReads.has(k))return sendingReads.get(k)
     const send=async()=>{
       const settings=await client.privacy.getPrivacySettings()
       if(settings?.readReceipts!=='all')return {sent:false,reason:settings?.readReceipts==='none'?'disabled':'unknown'}
       check()
       if(hidden())return {sent:false,reason:'hidden'}
       if(!find.get(sid,j,k,Date.now()-day))throw Error()
       await client.message.sendReceipt(j,k,{participant:r.a,type:'read',t:String(Math.floor(Date.now()/1000))})
       local.prepare('INSERT OR IGNORE INTO panel_status_reads VALUES(?,?,?)').run(sid,k,r.t)
       return {sent:true}
     }
     const task=send().finally(()=>sendingReads.delete(k))
     sendingReads.set(k,task)
     return task
   }
   if(action==='seen'&&r.m){record(j,k,'self',Date.now());return {ok:true}}
   if(action==='reply'){
     const text=typeof d.text==='string'?d.text.trim():''
     if(j!==broadcast||r.m||!person(r.a)||own().includes(r.a)||!text||text.length>2000||box.restricted?.(r.a))throw Error()
     if(hidden()&&d.confirmHidden!==true)return {confirmHidden:true}
     const original=proto.Message.decode(r.b)
     const field=['videoMessage','imageMessage','audioMessage','extendedTextMessage','conversation'].find(key=>original[key])
     if(!field||original[field].viewOnce)throw Error()
     const quotedMessage=field==='conversation'?{conversation:original.conversation}:
       {[field]:{...original[field],contextInfo:null}}
     const contextInfo={remoteJid:broadcast,participant:r.a,stanzaId:k,quotedMessage}
     const message={extendedTextMessage:{text,contextInfo}}
     const sent=await client.message.send(r.a,message,{quote:null,maxAttempts:1})
     check()
     const id=sent?.messageId||sent?.id||sent?.key?.id
     if(!id||sent?.ack?.error||sent?.ackNode?.attrs?.error)throw Error()
     box.outgoing?.({to:r.a,id,message},true)
     return {ok:true}
   }
   if(action==='react'){
     if(j===broadcast&&d.emoji!==''&&d.emoji!=='💚')throw Error()
     if(r.m&&j===broadcast||!['','💚','❤️','😂','😮','👏','🔥'].includes(d.emoji)||j===broadcast&&!person(r.a))throw Error()
     if(j===broadcast&&d.emoji&&hidden()&&d.confirmHidden!==true)return {confirmHidden:true}
     const target={remoteJid:j,id:k,participant:r.a||own().find(n=>n?.endsWith('@lid'))||own()[0],fromMe:!!r.m}
     const previous=people.all(sid,j,k).find(x=>x.a==='self')
     const senderTimestampMs=Math.max(Date.now(),(previous?.rt||0)+1)
     // The typed reaction builder rewrites remoteJid to the private chat.
     const content=j===broadcast?{reactionMessage:{key:target,text:d.emoji,senderTimestampMs}}:{type:'reaction',target,emoji:d.emoji,senderTimestampMs}
     // Only the original author is an external recipient. Never use the posting audience.
     const result=j===broadcast
       ?await client.status.send({content,recipients:[r.a],statusSetting:'allowlist',options:d.emoji?{quote:null}:{quote:null,additionalAttributes:{edit:'7'}}})
       :await client.message.send(j,content,{quote:null})
     check()
     if(!(result?.messageId||result?.id||result?.key?.id)||result.ack?.error||result.ackNode?.attrs?.error)throw Error()
     record(j,k,'self',senderTimestampMs,d.emoji)
     const latest=people.all(sid,j,k).find(x=>x.a==='self')
     return {ok:true,emoji:latest?.emoji||'',rt:latest?.rt}
   }
   if(action!=='view')throw Error()
   const m=proto.Message.decode(r.b)
   const text=m.extendedTextMessage
   if(text||m.conversation)return {text:text?.text||m.conversation,bg:text?.backgroundArgb}
   const kind=m.videoMessage?'video':m.audioMessage?'audio':'image'
   const node=m[kind+'Message']
   const bytes=await client.message.downloadBytes(m,{maxBytes:25165824,timeoutMs:45000,signal:AbortSignal.timeout(45000)})
   return {kind,mime:String(node.mimetype||'').split(';')[0].trim().toLowerCase(),text:node.caption,bytes:Buffer.from(bytes).toString('base64')}
 }
 return {capture,list,handle,receipt,channelStatus}
}
