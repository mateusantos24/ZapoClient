import {statfsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {encodeADRecord} from '../../lib/utils/antiDeletedCodec.js'
import {packAudioSticker} from '../../lib/utils/audioStickerArchive.js'
import {inspect} from '../lib/media.mjs'
import {playable} from '../lib/players.mjs'

const day=86400000,limit=4*1024*1024
export function stickerArchive(path,sid,current,{maxGiB=1,minFreeGiB=2}={}){
 if(![1,2].includes(maxGiB)||!Number.isSafeInteger(minFreeGiB)||minFreeGiB<1)throw Error('antiDeletedStorage: maxGiB deve ser 1 ou 2 e minFreeGiB deve ser inteiro positivo.')
 const budget=maxGiB*2**30
 const space=()=>{
   const {bavail,bsize}=statfsSync(path)
   return bavail*bsize>=minFreeGiB*2**30+2*limit
 }
 const db=new DatabaseSync(path)
 db.exec(`PRAGMA busy_timeout=500; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS ad_messages(session TEXT,chat TEXT,id TEXT,at INTEGER,event BLOB,media BLOB,PRIMARY KEY(session,chat,id));
 CREATE INDEX IF NOT EXISTS ad_age ON ad_messages(at)`)
 const insert=db.prepare('INSERT OR REPLACE INTO ad_messages VALUES(?,?,?,?,?,?)')
 const prune=db.prepare('DELETE FROM ad_messages WHERE at<=?')
 const trim=db.prepare('DELETE FROM ad_messages WHERE rowid IN (SELECT id FROM (SELECT rowid id,sum(length(event)+length(media)) OVER (ORDER BY at DESC,rowid DESC) total FROM ad_messages) WHERE total>?)')
 const clean=()=>prune.run(Date.now()-day)
 function maintain(){
   clean()
   trim.run(budget)
 }
 let midnight
 function schedule(){
   const next=new Date()
   next.setHours(24,0,0,0)
   midnight=setTimeout(()=>{
     try{maintain();db.exec('PRAGMA optimize')}catch{console.warn('[Anti-Deleted] Falha na manutenção diária.')}
     schedule()
   },Math.max(1000,next.getTime()-Date.now()))
   midnight.unref()
 }
 maintain()
 schedule()
 const timer=setInterval(()=>{try{clean()}catch{}},60000)
 timer.unref()
 let active=0,closed=false
 const pending=new Set()
 async function capture(e){
   if(closed||active>=3||e?.offline)return
   const client=current(),key=e?.key,chat=key?.remoteJid,id=key?.id
   if(!client||!id||!/^\d{5,24}(?:-\d+)?@(g\.us|s\.whatsapp\.net|lid)$/.test(chat))return
   const raw=e.message,{m,once}=inspect(raw),sticker=m?.stickerMessage
   if(!sticker||once||raw.ephemeralMessage||raw.deviceSentMessage?.message?.ephemeralMessage||sticker.contextInfo?.expiration||sticker.audioMessage?.contextInfo?.expiration)return
   const part=playable(raw)
   if(part?.field!=='stickerMessage'||part.meta.size>limit)return
   const at=Math.min(Date.now(),Number(e.timestampSeconds)*1000||Date.now()),token=chat+'|'+id
   if(at<=Date.now()-day||pending.has(token)||!space())return
   pending.add(token);active++
   try{
     const event=encodeADRecord({key,message:raw,timestampSeconds:Math.floor(at/1000)})
     if(event.length>2097152)return
     const read=async media=>{
       if(!media||closed||current()!==client)throw Error()
       const bytes=await client.message.downloadBytes({[media.field]:media.node},{maxBytes:limit,timeoutMs:15000})
       if(!bytes?.length||bytes.length>limit)throw Error()
       return bytes
     }
     let data=await read(part)
     if(part.meta.sound)data=packAudioSticker(data,await read(playable(raw,true)),limit)
     if(closed||current()!==client||at<=Date.now()-day||!space())return
     insert.run(sid,chat,id,at,event,data)
     trim.run(budget)
   }finally{pending.delete(token);active--}
 }
 return {capture,close(){closed=true;clearInterval(timer);clearTimeout(midnight);db.close()}}
}
