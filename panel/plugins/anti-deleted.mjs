import {statfsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {encodeADRecord} from '../../lib/utils/antiDeletedCodec.js'
import {packAudioSticker} from '../../lib/utils/audioStickerArchive.js'
import {interactive} from '../lib/interactive.mjs'
import {inspect} from '../lib/media.mjs'
import {playable} from '../lib/players.mjs'

const day=86400000,limit=4*1024*1024
export function stickerArchive(path,sid,current,{enabled=true,minFreeGiB=2}={}){
 if(!Number.isSafeInteger(minFreeGiB)||minFreeGiB<1)throw Error('antiDeletedStorage: minFreeGiB deve ser inteiro positivo.')
 const budget=2**30
 const space=()=>{
   const {bavail,bsize}=statfsSync(path)
   return bavail*bsize>=minFreeGiB*2**30+2*limit
 }
 const db=new DatabaseSync(path)
 db.exec(`PRAGMA busy_timeout=500; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS ad_messages(session TEXT,chat TEXT,id TEXT,at INTEGER,event BLOB,media BLOB,PRIMARY KEY(session,chat,id));
 CREATE INDEX IF NOT EXISTS ad_age ON ad_messages(at)`)
 db.exec('CREATE TABLE IF NOT EXISTS ad_preferences(session TEXT PRIMARY KEY, settings TEXT, cleared INTEGER)')
 const defaults={enabled,text:true,poll:true,sticker:true,image:false,video:false,audio:false}
 const saved=db.prepare('SELECT * FROM ad_preferences WHERE session=?').get(sid)
 let preferences={...defaults,...JSON.parse(saved?.settings||'{}')},cleared=saved?.cleared||0,revision=0
 const persist=db.prepare('INSERT OR REPLACE INTO ad_preferences VALUES(?,?,?)')
 function allows(type,at){
   return preferences.enabled&&preferences[type]===true&&at>cleared&&at>Date.now()-day
 }
 function manage({action,settings,confirmed,session}){
   if(action==='save'){
     if(session!==sid||!settings||Object.keys(defaults).some(k=>typeof settings[k]!=='boolean'))throw Error()
     const next=Object.fromEntries(Object.keys(defaults).map(k=>[k,settings[k]]))
     persist.run(sid,JSON.stringify(next),cleared)
     preferences=next;revision++
   }else if(action==='clear'){
     if(confirmed!==true||session!==sid)throw Error()
     const now=Date.now()
     db.exec('BEGIN IMMEDIATE')
     try{
       db.prepare('DELETE FROM ad_messages WHERE session=?').run(sid)
       persist.run(sid,JSON.stringify(preferences),now)
       db.exec('COMMIT')
     }catch(err){db.exec('ROLLBACK');throw err}
     cleared=now;used=0;revision++
   }else if(action!=='get')throw Error()
   const {count}=db.prepare('SELECT count(*) count FROM ad_messages WHERE session=?').get(sid)
   return {session:sid,settings:{...preferences},used,count,budget}
 }
 const insert=db.prepare('INSERT OR IGNORE INTO ad_messages VALUES(?,?,?,?,?,?)')
 const prune=db.prepare('DELETE FROM ad_messages WHERE session=? AND at<=?')
 const trim=db.prepare('DELETE FROM ad_messages WHERE rowid IN (SELECT id FROM (SELECT rowid id,sum(length(event)+length(media)) OVER (ORDER BY at DESC,rowid DESC) total FROM ad_messages WHERE session=?) WHERE total>?)')
 const total=db.prepare('SELECT coalesce(sum(length(event)+length(media)),0) n FROM ad_messages WHERE session=?')
 let used=total.get(sid).n
 const clean=()=>{if(prune.run(sid,Date.now()-day).changes)used=total.get(sid).n}
 function maintain(){
   clean()
   if(used>budget){trim.run(sid,budget);used=total.get(sid).n}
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
   if(!preferences.enabled||closed||active>=3||e?.offline)return
   const client=current(),key=e?.key,chat=key?.remoteJid,id=key?.id
   if(!client||!id||!/^\d{5,24}(?:-\d+)?@(g\.us|s\.whatsapp\.net|lid)$/.test(chat))return
   const raw=e.message,{m,once,temporary,text,image}=inspect(raw),sticker=m?.stickerMessage
   if(!m||temporary||once||sticker?.viewOnce||Object.values(m).some(n=>n?.contextInfo?.expiration)||sticker?.audioMessage?.contextInfo?.expiration)return
   const part=image?{field:'imageMessage',node:image,meta:{size:Number(image.fileLength)||0}}:playable(raw)
   const type=part?.field.replace('Message','')||(text?'text':interactive(raw)?.ballot?.type==='poll'?'poll':null)
   if(!type||part?.meta.size>limit)return
   const version=revision
   const at=Math.min(Date.now(),Number(e.timestampSeconds)*1000||Date.now()),token=chat+'|'+id
   if(!allows(type,at)||pending.has(token)||!space())return
   pending.add(token);active++
   try{
     const event=encodeADRecord({key,message:raw,timestampSeconds:Math.floor(at/1000)})
     if(event.length>2097152)return
     const read=async media=>{
       if(version!==revision||!media||closed||current()!==client)throw Error()
       const bytes=await client.message.downloadBytes({[media.field]:media.node},{maxBytes:limit,timeoutMs:15000})
       if(!bytes?.length||bytes.length>limit)throw Error()
       return bytes
     }
     let data=part?await read(part):Buffer.alloc(0)
     if(part?.meta.sound)data=packAudioSticker(data,await read(playable(raw,true)),limit)
     if(version!==revision||closed||current()!==client||at<=Date.now()-day||!space())return
     if(insert.run(sid,chat,id,at,event,data).changes)used+=event.length+data.length
     if(used>budget)maintain()
   }finally{pending.delete(token);active--}
 }
 return {capture,manage,allows,get revision(){return revision},close(){closed=true;clearInterval(timer);clearTimeout(midnight);db.close()}}
}
