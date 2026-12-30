import {proto} from 'zapo-js'
import {prepareAttachment,contactList} from './attachments.mjs'
const broadcast='status@broadcast',day=86400000
const group=to=>/^\d{5,24}(-\d+)?@g\.us$/.test(to)
const person=to=>/^\d+@(lid|s\.whatsapp\.net)$/.test(to)
function inner(m){return m?.groupStatusMessageV2?.message||m?.groupStatusMessage?.message}
export function storyBody(raw){
 const m=raw?.deviceSentMessage?.message||raw?.ephemeralMessage?.message||raw
 return inner(m)||(['imageMessage','videoMessage','audioMessage','extendedTextMessage'].some(key=>m?.[key]?.contextInfo?.isGroupStatus)?m:null)
}
export function stories(db,local,sid,changed){
 local.exec('CREATE TABLE IF NOT EXISTS panel_status(s TEXT,k TEXT,j TEXT,a TEXT,m INTEGER,t INTEGER,b BLOB,PRIMARY KEY(s,j,k))')
 const prune=()=>local.prepare('DELETE FROM panel_status WHERE s=? AND t<=?').run(sid,Date.now()-day)
 const insert=local.prepare('INSERT OR IGNORE INTO panel_status VALUES(?,?,?,?,?,?,?)')
 function capture(e,notify=true){
   const {remoteJid:j,id:k,participant,fromMe}=e.key||{}
   const raw=e.message?.deviceSentMessage?.message||e.message
   const m=j===broadcast?raw:group(j)&&storyBody(raw)
   if(!m||!k)return false
   if(m.viewOnceMessage||m.viewOnceMessageV2||[m.imageMessage,m.videoMessage,m.audioMessage].some(x=>x?.viewOnce))return true
   const a=String(participant||'').replace(/:\d+(?=@)/,'')
   if(j===broadcast&&!fromMe&&!person(a))return true
   const t=Number(e.timestampSeconds)*1000||Date.now()
   if(t<=Date.now()-day||t>Date.now()+60000)return true
   const revoke=m.protocolMessage
   if(revoke?.type===0&&revoke.key?.id){
     local.prepare('DELETE FROM panel_status WHERE s=? AND j=? AND k=? AND a=?').run(sid,j,revoke.key.id,a)
     if(notify)changed()
   }else if(m.imageMessage||m.videoMessage||m.audioMessage||m.extendedTextMessage?.text||m.conversation){
     if(insert.run(sid,k,j,a,+!!fromMe,t,proto.Message.encode(m).finish()).changes&&notify)changed()
   }
   return true
 }
 prune()
 const recent=db.prepare("SELECT thread_jid j,message_id k,participant_jid a,from_me mine,timestamp_ms t,message_bytes b FROM mailbox_messages WHERE session_id=? AND timestamp_ms>? AND (thread_jid='status@broadcast' OR thread_jid LIKE '%@g.us') ORDER BY timestamp_ms DESC LIMIT 3000")
 for(const r of recent.all(sid,Date.now()-day).reverse()){
   try{capture({key:{remoteJid:r.j,id:r.k,participant:r.a,fromMe:!!r.mine},message:proto.Message.decode(r.b),timestampSeconds:r.t/1000},false)}catch{}
 }
 const rows=local.prepare('SELECT j,k,a,m,t FROM panel_status WHERE s=? AND t>? ORDER BY t')
 let next=0
 function list(labels){
   if(Date.now()>next){prune();next=Date.now()+60000}
   return rows.all(sid,Date.now()-day).map(r=>({...r,owner:r.j===broadcast?r.m?'me':r.a:r.j,name:r.j===broadcast&&r.m?'Meu status':labels(r.j===broadcast?r.a:r.j)?.name||'Status'}))
 }
 async function handle(client,box,d,current){
   const {j,k,action}=d
   if(j!==broadcast&&!group(j))throw Error()
   const check=()=>{if(!client||client!==current())throw Error()}
   check()
   if(action==='post'){
     const text=String(d.text||'').trim()
     if(d.confirmed!==true||text.length>700||(!text&&!d.bytes))throw Error()
     let recipients
     if(j===broadcast){
       const known=new Set(contactList(client,box).filter(p=>!p.me).map(p=>p.pn))
       if(!Array.isArray(d.people)||!d.people.length||d.people.some(n=>!known.has(n)))throw Error()
       recipients=[...new Set(d.people)].map(n=>n+'@s.whatsapp.net')
     }
     const bg=/^#[a-f0-9]{6}$/i.test(d.color)?parseInt('ff'+d.color.slice(1),16):0xff148a64
     let body={extendedTextMessage:{text,backgroundArgb:bg,textArgb:0xffffffff,font:0}}
     if(d.bytes){
       if(!['image','video','audio'].includes(d.kind))throw Error()
       const {type,media,mimetype}=await prepareAttachment({kind:d.kind,bytes:d.bytes})
       check()
       const upload=await client.message.upload(media,{type,mimetype})
       body={[type+'Message']:{...upload,mimetype,...(type==='audio'?{ptt:true}:{caption:text})}}
     }
     check()
     if(j!==broadcast)Object.values(body)[0].contextInfo={isGroupStatus:true}
     const sent=j===broadcast?await client.status.send({content:body,recipients,statusSetting:'allowlist'}):
       await client.message.send(j,{groupStatusMessageV2:{message:body}},{customNodes:[{tag:'meta',attrs:{is_group_status:'true'}}],disableGroupEphemeralAutoInject:true})
     const id=sent?.messageId||sent?.id||sent?.key?.id
     if(!id)throw Error()
     capture({key:{remoteJid:j,id,fromMe:true},message:j===broadcast?body:{groupStatusMessageV2:{message:body}}})
     return {ok:true}
   }
   const r=local.prepare('SELECT * FROM panel_status WHERE s=? AND j=? AND k=? AND t>?').get(sid,j,k,Date.now()-day)
   if(!r)throw Error()
   if(action==='react'){
     if(r.m||!['❤️','😂','😮','👏','🔥'].includes(d.emoji)||j===broadcast&&!person(r.a))throw Error()
     const target={remoteJid:j,id:k,participant:r.a,fromMe:false}
     const result=await client.message.send(j===broadcast?r.a:j,{type:'reaction',target,emoji:d.emoji,senderTimestampMs:Date.now()},{quote:null})
     if(!result)throw Error()
     return {ok:true}
   }
   if(action!=='view')throw Error()
   const m=proto.Message.decode(r.b)
   const text=m.extendedTextMessage
   if(text||m.conversation)return {text:text?.text||m.conversation,bg:text?.backgroundArgb}
   const kind=m.videoMessage?'video':m.audioMessage?'audio':'image'
   const node=m[kind+'Message']
   const bytes=await client.message.downloadBytes(m,{maxBytes:25165824,timeoutMs:45000,signal:AbortSignal.timeout(45000)})
   return {kind,text:node.caption,bytes:Buffer.from(bytes).toString('base64')}
 }
 return {capture,list,handle}
}
