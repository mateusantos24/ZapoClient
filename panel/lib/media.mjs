import sharp from 'sharp'
export function inspect(raw){
 let m=raw,once=false
 for(let i=0;i<6;i++){
   const wrapper=['botForwardedMessage','editedMessage','audioStickerMessage','ephemeralMessage','viewOnceMessageV2','viewOnceMessage','viewOnceMessageV2Extension','deviceSentMessage','associatedChildMessage','documentWithCaptionMessage'].find(k=>m?.[k]?.message)
   if(!wrapper)break
   once ||= wrapper.startsWith('viewOnce')
   m=m[wrapper].message
 }
 if(m?.lottieStickerMessage?.message?.stickerMessage)m={...m,stickerMessage:{...m.lottieStickerMessage.message.stickerMessage,isLottie:true}}
 if(m?.ptvMessage&&!m.videoMessage)m={...m,videoMessage:m.ptvMessage}
 const image=m?.imageMessage
 const text=m?.extendedTextMessage?.text||m?.conversation
 once ||= !!(m?.stickerMessage?.audioMessage?.viewOnce||image?.viewOnce||m?.extendedTextMessage?.viewOnce||m?.videoMessage?.viewOnce||m?.audioMessage?.viewOnce)
 const type=image?'Foto':text?'Texto':m?.videoMessage?'Vídeo':m?.audioMessage?'Áudio':'Mídia'
 return {m,image,video:m?.videoMessage,text,once,type}
}
export function mediaStore(db,sid='principal'){
 const query=db.prepare("SELECT message_bytes bytes FROM mailbox_messages WHERE session_id=? AND thread_jid=? AND message_id=?")
 const live=new Map()
 const key=(to,id)=>JSON.stringify([to,id])
 function remember(e){
   const v=inspect(e.message)
   if(!v.image&&!v.once)return
   const k=key(e.key.remoteJid,e.key.id)
   if(live.has(k)||e.key.fromMe&&v.once)return
   live.set(k,{...v,at:Date.now()})
   if(live.size>250)live.delete(live.keys().next().value)
 }
 function meta(raw,to,id){
   const {once,image,type}=inspect(raw)
   const entry=live.get(key(to,id))
   if(once)return {once:true,type,canOpen:!!(entry?.once&&(entry.image||entry.video||entry.text)&&Date.now()-entry.at<600000)}
   if(image)return {type,thumb:image.jpegThumbnail?.length&&image.jpegThumbnail.length<80000?'data:image/jpeg;base64,'+Buffer.from(image.jpegThumbnail).toString('base64'):null}
 }
 async function open(client,to,id,once,decode){
   const k=key(to,id)
   let v=live.get(k)
   if(!v&&!once){
     const bytes=query.get(sid,to,id)?.bytes
     if(bytes)v=inspect(decode(bytes))
   }
   if(!v||v.once!==once)throw Error()
   if(once){
     if(v.opening||Date.now()-v.at>=600000)throw Error()
     if(!v.video&&!v.image&&v.text){live.set(k,{used:true});return {text:v.text}}
     v.opening=true
   }
   try{
   if(once&&v.video){
     const maxBytes=32*1024*1024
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
   return {image:'data:image/jpeg;base64,'+jpeg.toString('base64'),text:v.image.caption||''}
   }catch{
     if(once)v.opening=false
     throw Object.assign(new Error('download'),{retryable:true})
   }
 }
 return {remember,meta,open,available:(jid,id)=>{const v=live.get(key(jid,id));return !!(v?.once&&(v.text||v.image||v.video)&&Date.now()-v.at<600000)}}
}
