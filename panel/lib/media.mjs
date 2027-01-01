import {installAudioStickerDecodeSupport} from '../../lib/utils/audioStickerProto.js'
installAudioStickerDecodeSupport()
import sharp from 'sharp'
export function inspect(raw){
 let m=raw,once=false,temporary=false
 for(let i=0;i<6;i++){
   const wrapper=['botForwardedMessage','editedMessage','audioStickerMessage','ephemeralMessage','viewOnceMessageV2','viewOnceMessage','viewOnceMessageV2Extension','deviceSentMessage','associatedChildMessage','documentWithCaptionMessage'].find(k=>m?.[k]?.message)
   if(!wrapper)break
   temporary ||= wrapper==='ephemeralMessage'
   once ||= wrapper.startsWith('viewOnce')
   m=m[wrapper].message
 }
 if(m?.lottieStickerMessage?.message?.stickerMessage)m={...m,stickerMessage:{...m.lottieStickerMessage.message.stickerMessage,isLottie:true}}
 if(m?.ptvMessage&&!m.videoMessage)m={...m,videoMessage:m.ptvMessage}
 const image=m?.imageMessage
 const text=m?.extendedTextMessage?.text||m?.conversation
 once ||= !!(m?.stickerMessage?.audioMessage?.viewOnce||image?.viewOnce||m?.extendedTextMessage?.viewOnce||m?.videoMessage?.viewOnce||m?.audioMessage?.viewOnce)
 const type=image?'Foto':text?'Texto':m?.videoMessage?'Vídeo':m?.audioMessage?'Áudio':'Mídia'
 return {m,image,temporary,video:m?.videoMessage,text,once,type}
}
export function mediaStore(db,sid='principal'){
 const query=db.prepare("SELECT message_bytes bytes FROM mailbox_messages WHERE session_id=? AND thread_jid=? AND message_id=?")
 const live=new Map()
 const key=(to,id)=>JSON.stringify([to,id])
 function preview(to,id,type,bytes){
   const k=key(to,id)
   if(!['image','video'].includes(type)||!bytes?.length||bytes.length>67108864)return
   for(const [previous,row] of live)if(row.preview)live.set(previous,{used:true})
   const row={once:true,preview:bytes,kind:type,at:Date.now()}
   live.set(k,row)
   if(live.size>250)live.delete(live.keys().next().value)
   const stamp=row.at
   setTimeout(()=>{if(live.get(k)?.at===stamp)live.delete(k)},600000).unref()
 }
 function remember(e){
   const v=inspect(e.message)
   if(!v.image&&!v.once&&!v.m?.stickerPackMessage)return
   const k=key(e.key.remoteJid,e.key.id)
   if(live.has(k)||e.key.fromMe&&v.once&&!v.image&&!v.video)return
   live.set(k,{...v,at:Date.now()})
   if(live.size>250)live.delete(live.keys().next().value)
 }
 function meta(raw,to,id){
   const {once,image,type,m}=inspect(raw)
   if(!once&&m?.stickerPackMessage){
     const p=m.stickerPackMessage
     return {type:'Pacote',pack:true,name:(p.name||'Figurinhas').slice(0,128),publisher:(p.publisher||'').slice(0,128),description:(p.packDescription||'').slice(0,1024),count:p.stickers?.length||0,size:Number(p.fileLength)||0}
   }
   const entry=live.get(key(to,id))
   if(once)return {once:true,type,canOpen:!!(entry?.once&&(entry.image||entry.video||entry.text)&&Date.now()-entry.at<600000)}
   if(image)return {type,thumb:image.jpegThumbnail?.length&&image.jpegThumbnail.length<80000?'data:image/jpeg;base64,'+Buffer.from(image.jpegThumbnail).toString('base64'):null}
 }
 async function open(client,to,id,once,decode,cache){
   const k=key(to,id)
   let v=live.get(k)
   if(!v&&!once){
     const bytes=query.get(sid,to,id)?.bytes
     if(bytes)v=inspect(decode(bytes))
   }
   if(!v||v.once!==once)throw Error()
   if(!once&&!v.temporary&&!v.image?.contextInfo?.expiration&&v.image&&cache){
     const hit=cache.outgoing(to,id)
     if(hit?.mime==='image/jpeg')return {image:'data:image/jpeg;base64,'+hit.bytes.toString('base64'),text:v.image.caption||''}
     if(!client)throw Error('offline')
   }
   const pack=v.m?.stickerPackMessage
   if(!once&&pack){
     const {directPath,mediaKey,fileSha256,fileEncSha256}=pack,maxBytes=64*1024*1024
     if(!directPath?.startsWith('/v/')||!mediaKey||!fileSha256||!fileEncSha256||Number(pack.fileLength)>maxBytes)throw Error()
     const bytes=await client.mediaTransfer.downloadAndDecrypt({directPath,mediaKey,fileSha256,fileEncSha256,mediaType:'sticker-pack',maxBytes,timeoutMs:45000})
     if(bytes.length>maxBytes||bytes[0]!==80||bytes[1]!==75)throw Error()
     return {bytes,mime:'application/zip',pack:{...meta(v.m,to,id),stickers:pack.stickers}}
   }
   if(once){
     if(v.opening||Date.now()-v.at>=600000)throw Error()
     if(v.preview){live.set(k,{used:true});return v.kind==='video'?{bytes:v.preview,mime:'video/mp4'}:{image:'data:image/jpeg;base64,'+Buffer.from(v.preview).toString('base64')}}
     if(!v.video&&!v.image&&v.text){live.set(k,{used:true});return {text:v.text}}
     v.opening=true
   }
   try{
   if(once&&v.video){
     const maxBytes=64*1024*1024
     const mime=(v.video.mimetype||'video/mp4').split(';')[0].trim().toLowerCase()
     if(!['video/mp4','video/webm'].includes(mime)||Number(v.video.fileLength)>maxBytes)throw Error()
     const bytes=await client.message.downloadBytes({videoMessage:v.video},{maxBytes,timeoutMs:60000,signal:AbortSignal.timeout(60000)})
     if(!bytes?.length||bytes.length>maxBytes)throw Error()
     live.set(k,{used:true})
     return {bytes,mime}
   }
   if(!v.image||Number(v.image.fileLength)>12582912)throw Error()
   const bytes=await client.message.downloadBytes({imageMessage:v.image},{maxBytes:12582912,timeoutMs:30000,signal:AbortSignal.timeout(30000)})
   const jpeg=await sharp(Buffer.from(bytes),{limitInputPixels:32000000}).rotate().resize({width:1280,height:1280,fit:'inside',withoutEnlargement:true}).jpeg({quality:83}).toBuffer()
   if(once)live.set(k,{used:true})
   if(!once&&!v.temporary&&!v.image.contextInfo?.expiration&&!v.image.viewOnce)cache?.store(to,id,'image/jpeg',jpeg)
   return {image:'data:image/jpeg;base64,'+jpeg.toString('base64'),text:v.image.caption||''}
   }catch{
     if(once)v.opening=false
     throw Object.assign(new Error('download'),{retryable:true})
   }
 }
 return {preview,remember,meta,open,available:(jid,id)=>{const v=live.get(key(jid,id));return !!(v?.once&&(v.preview||v.text||v.image||v.video)&&Date.now()-v.at<600000)}}
}
