import {checkSize,stickerLimit} from './display-sticker.mjs'
import {packLibrary} from './sticker-packs.mjs'
import { DatabaseSync } from 'node:sqlite'
import { proto } from 'zapo-js'
import { inspect } from './media.mjs'

const formats={
  audioMessage:['audio/ogg','audio/mpeg','audio/mp4','audio/aac','audio/webm'],
  videoMessage:['video/mp4','video/webm'],
  stickerMessage:['image/webp']
}
export function playable(raw,sound=false){
  const {m,once}=inspect(raw)
  if(once)return
  const doc=m?.documentMessage
  if(doc&&!sound&&!doc.viewOnce){
    const name=doc.fileName||doc.title||'Documento'
    return {field:'documentMessage',node:doc,mime:'application/octet-stream',meta:{type:'Documento',name,size:Number(doc.fileLength)||0,caption:doc.caption||''}}
  }
  for(const field of Object.keys(formats)){
    const node=sound?(field==='audioMessage'?m?.stickerMessage?.audioMessage:null):m?.[field]
    if(!node||node.viewOnce)continue
    const lottie=field==='stickerMessage'&&(node.isLottie||node.mimetype==='application/was')
    const mime=lottie?'image/webp':(node.mimetype||formats[field][0]).split(';')[0].trim().toLowerCase()
    if(!formats[field].includes(mime))continue
    const type=field==='audioMessage'?'Áudio':field==='videoMessage'?'Vídeo':'Figurinha'
    const thumb=field==='videoMessage'&&node.jpegThumbnail?.length&&node.jpegThumbnail.length<80000?
      'data:image/jpeg;base64,'+Buffer.from(node.jpegThumbnail).toString('base64'):null
    return {field,node,mime,meta:{type,gif:field==="videoMessage"&&!!node.gifPlayback,...(lottie?{lottie:true}:{}),sound:!!node.audioMessage,play:true,thumb,seconds:Number(node.seconds)||0,size:Number(node.fileLength)||0}}
  }
}

export function players(db,path=':memory:',sid='principal',readMedia){
 const cache=new DatabaseSync(path)
 cache.exec(`PRAGMA busy_timeout=500; CREATE TABLE IF NOT EXISTS files(
   jid TEXT,id TEXT,kind TEXT,bytes BLOB,used INTEGER,PRIMARY KEY(jid,id))`)
 const saved=cache.prepare('SELECT bytes FROM files WHERE jid=? AND id=? AND kind=?')
 const touch=cache.prepare('UPDATE files SET used=? WHERE jid=? AND id=?')
 const insert=cache.prepare('INSERT OR REPLACE INTO files VALUES(?,?,?,?,?)')
 const trim=cache.prepare('DELETE FROM files WHERE rowid IN (SELECT rowid FROM (SELECT rowid,sum(length(bytes)) OVER (ORDER BY used DESC,rowid DESC) AS total FROM files) WHERE total>268435456)')
 const lookup=db.prepare("SELECT message_bytes bytes FROM mailbox_messages WHERE session_id=? AND thread_jid=? AND message_id=?")
 cache.exec('CREATE TABLE IF NOT EXISTS favorite_stickers(hash TEXT PRIMARY KEY, data BLOB, added INTEGER)')
 if(!cache.prepare('PRAGMA table_info(favorite_stickers)').all().some(c=>c.name==='audio'))
   cache.exec('ALTER TABLE favorite_stickers ADD COLUMN audio BLOB')
 function store(to,id,mime,data){
   try{insert.run(to,id,mime,data,Date.now());trim.run()}catch{}
 }
 function outgoing(to,id){
   const row=cache.prepare('SELECT kind mime,bytes FROM files WHERE jid=? AND id=?').get(to,id)
   return row&&{mime:row.mime,bytes:Buffer.from(row.bytes)}
 }
 function favorites(hash,data,audio=null){
   if(hash&&data)cache.prepare('INSERT OR REPLACE INTO favorite_stickers(hash,data,added,audio) VALUES(?,?,?,?)').run(hash,data,Date.now(),audio)
   else if(hash)cache.prepare('DELETE FROM favorite_stickers WHERE hash=?').run(hash)
   return cache.prepare('SELECT hash,audio IS NOT NULL AS sound FROM favorite_stickers ORDER BY added DESC').all()
 }
 function favorite(hash){return cache.prepare('SELECT data,audio FROM favorite_stickers WHERE hash=?').get(hash)}
 const incoming=new Map(),jobs=new Map()
 let closed=false
 function remember(e){
   const key=JSON.stringify([e.key.remoteJid,e.key.id])
   if(!playable(e.message)){incoming.delete(key);return}
   incoming.set(key,e)
   if(incoming.size>250)incoming.delete(incoming.keys().next().value)
 }
 async function load(client,to,id,key,sound){
   const event=incoming.get(key)
   const bytes=event?null:lookup.get(sid,to,id)?.bytes
   const raw=event?.message||(bytes&&proto.Message.decode(bytes))
   const media=playable(raw,sound)
   if(sound){if(!media)throw Error("unavailable");id="sound:"+id}
   if(!media){const row=outgoing(to,id);if(!raw&&row&&row.mime!=='image/jpeg')return row;throw Error('unavailable')}
   const {field,node,mime}=media
   const persist=!raw.ephemeralMessage&&!raw.deviceSentMessage?.message?.ephemeralMessage&&!node.contextInfo?.expiration&&!inspect(raw).m?.stickerMessage?.contextInfo?.expiration
   const hit=persist&&saved.get(to,id,mime)
   if(hit){touch.run(Date.now(),to,id);return {mime,bytes:hit.bytes}}
   let archived
   if(media.meta.lottie&&readMedia)try{archived=await readMedia(to,id)}catch{}
   if(!archived&&!client)throw Error('offline')
   const maxBytes=field==='stickerMessage'?stickerLimit:33554432
   if(field==='stickerMessage')checkSize(Number(node.fileLength))
   if(Number(node.fileLength)>maxBytes)throw Error('size')
   let data=archived||await client.message.downloadBytes({[field]:node},{maxBytes,timeoutMs:30000})
   if(field==='stickerMessage')checkSize(data?.length)
   if(!data?.length||data.length>maxBytes||closed)throw Error('download')
   if(media.meta.lottie){
     const {lottieToWebp}=await import('../../lib/utils/lottieWebp.js')
     data=await lottieToWebp(data,'sticker.was',{fps:20})
     if(closed||!data?.length)throw Error('conversion')
   }
   if(persist){
     try{insert.run(to,id,mime,data,Date.now());trim.run()}catch{console.warn('[ZapoClient] Cache de mídia indisponível.')}
   }
   return {mime,bytes:data}
 }
 function get(client,to,id,sound=false){
   const key=JSON.stringify([to,id])
   const jobKey=sound?'sound:'+key:key
   if(jobs.has(jobKey))return jobs.get(jobKey)
   if(jobs.size>=8)throw Error('busy')
   const job=load(client,to,id,key,sound).finally(()=>jobs.delete(jobKey))
   jobs.set(jobKey,job)
   return job
 }
 return {packs:packLibrary(cache),store,outgoing,favorites,favorite,remember,get,close(){closed=true;cache.close()}}
}
