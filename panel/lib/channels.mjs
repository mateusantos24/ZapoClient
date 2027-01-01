import {prepareAttachment} from './attachments.mjs'
import {proto} from 'zapo-js'
const pools=new WeakMap()
function watch(client){
 if(pools.has(client))return pools.get(client)
 const state={rev:0,at:0,subs:new Map()}
 function change(){state.rev++;state.at=0}
 client.on?.('newsletter',change)
 client.on?.('newsletter_message_update',()=>state.rev++)
 client.on?.('message',e=>{if(e.key?.remoteJid?.endsWith('@newsletter'))state.rev++})
 client.on?.('connection',()=>{state.subs.clear();change()})
 pools.set(client,state)
 return state
}
const role=m=>String(m.viewerRole||'').toUpperCase()
function picture(m){
 for(const obj of [m.preview,m.picture]){
   const src=obj?.url||obj?.directPath
   if(!src)continue
   try{
     const u=new URL(src,'https://mmg.whatsapp.net')
     if(u.protocol==='https:'&&u.hostname.endsWith('.whatsapp.net')&&!u.username&&!u.password&&!u.port)return u.href
   }catch{}
 }
}
function summary(m){
 return {picture:picture(m),jid:m.jid,name:m.name||m.jid,role:role(m),count:m.subscribersCount,description:m.description,invite:m.invite,created:m.creationTime,muted:!!m.mutedFollower}
}
function reactions(node){
 const totals=new Map()
 for(const group of node.content.filter(c=>c.tag==='reactions')){
   if(!Array.isArray(group.content))continue
   for(const r of group.content){
     const code=r.attrs?.code||r.attrs?.reaction_code,count=Number(r.attrs?.count)
     if(r.tag==='reaction'&&typeof code==='string'&&code.length<=32&&Number.isSafeInteger(count)&&count>0)totals.set(code,count)
   }
 }
 return [...totals].sort((a,b)=>b[1]-a[1])
}
function posts(node,out=[]){
 if(!Array.isArray(node?.content))return out
 if(node.content.some(c=>c.tag==='plaintext')){
   const plain=node.content.find(x=>x.tag==='plaintext')
   if(plain?.content)try{
     const m=proto.Message.decode(plain.content),a=node.attrs
     const media=m.imageMessage||m.videoMessage||m.documentMessage
     if(m.imageMessage?.viewOnce||m.videoMessage?.viewOnce||m.audioMessage?.viewOnce)return out
     const text=m.conversation||m.extendedTextMessage?.text||media?.caption||m.pollCreationMessage?.name||''
     const kind=m.imageMessage?'Foto':m.videoMessage?'Vídeo':m.audioMessage?'Áudio':m.documentMessage?'Documento':m.stickerMessage?'Figurinha':''
     if(text||kind)out.push({id:a.server_id||a.id,t:Number(a.t)*1000,text,kind,reactions:reactions(node),src:!media?.mediaKey?.length&&(m.imageMessage||m.videoMessage)?picture({picture:media}):undefined,thumb:media?.jpegThumbnail?.length?Buffer.from(media.jpegThumbnail).toString('base64'):undefined})
   }catch{}
 }else for(const child of node.content)posts(child,out)
 return out
}
export async function channels(client,d,current){
 const sdk=client?.newsletter
 if(!sdk)throw Error()
 const s=watch(client),{action,jid}=d
 const check=()=>{if(current()!==client)throw Error()}
 if(action==='list'){
   if(!s.list||Date.now()-s.at>30000||d.force){
     const rev=s.rev
     s.pending??=sdk.listSubscribed().finally(()=>s.pending=null)
     const rows=await s.pending
     s.list=rows.map(summary)
     if(rev===s.rev)s.at=Date.now()
   }
   return {items:s.list,rev:s.rev}
 }
 if(action==='lookup'){
   const code=String(d.link).trim().match(/^(?:https:\/\/)?(?:www\.)?whatsapp\.com\/channel\/([\w-]+)(?:\?.*)?$/)?.[1]
   if(!code)throw Error()
   return summary(await sdk.fetchByInvite(code,{fetchViewerMetadata:true}))
 }
 if(!/^\d+@newsletter$/.test(jid))throw Error()
 if(action==='feed'){
   const rev=s.rev
   if(!(s.subs.get(jid)>Date.now())){
     s.subs.set(jid,Date.now()+60000)
     sdk.subscribeLiveUpdates?.(jid).catch(()=>s.subs.delete(jid))
   }
   const node=await sdk.fetchMessages({newsletterJid:jid,count:30})
   return {rev,posts:posts(node).sort((a,b)=>a.t-b.t)}
 }
 const m=await sdk.fetch(jid,{fetchViewerMetadata:true,fetchCreationTime:true})
 check()
 const admin=['ADMIN','OWNER'].includes(role(m))
 if(action==='info')return {...summary(m),status:admin&&!!client.newsletterStatus?.publish}
 if(action==='followers'&&admin){
   const page=await sdk.fetchFollowers(jid,{count:50})
   return page.followers.map(p=>({name:p.displayName||p.username||p.id,role:p.role}))
 }
 if(d.confirmed!==true)throw Error()
 const text=String(d.text||'').trim()
 if(action==='follow'&&!admin)await sdk.follow(jid)
 else if(action==='unfollow'&&!admin)await sdk.unfollow(jid)
 else if(action==='mute'&&typeof d.mute==='boolean')await sdk.mute({newsletterJid:jid,mute:d.mute})
 else if(action==='react'&&Number.isSafeInteger(d.id)&&d.id>0&&['❤️','👍','😂','😮','🙏'].includes(d.emoji))await sdk.react({newsletterJid:jid,parentMessageServerId:d.id,reactionCode:d.emoji})
 else if(admin&&['post','status'].includes(action)&&(d.bytes||text)&&text.length<=(action==='status'?700:4096)){
   if(d.bytes&&(!['image','video','audio'].includes(d.kind)||text.length>1024))throw Error()
   const content=d.bytes?await prepareAttachment({kind:d.kind,bytes:d.bytes,caption:text}):text
   check()
   if(action==='post')await sdk.send(jid,content)
   else await client.newsletterStatus.publish(jid,d.bytes?content:{type:'text',text})
 }
 else if(admin&&action==='edit'&&text&&text.length<=100&&typeof d.description==='string'&&d.description.length<=2048)await sdk.update(jid,{name:text,description:d.description})
 else if(role(m)==='OWNER'&&action==='invite'&&/^[1-9]\d{7,14}$/.test(text))await sdk.createAdminInvite({newsletterJid:jid,userJid:text+'@s.whatsapp.net'})
 else throw Error()
 s.at=0;s.rev++
 return {ok:true}
}
