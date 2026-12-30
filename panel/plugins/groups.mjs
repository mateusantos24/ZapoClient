import {DatabaseSync} from 'node:sqlite'
import {publicHttpGet,readLimitedHttpBody} from '../../lib/utils/publicHttp.js'
import {allowed} from '../lib/mailbox.mjs'
import {setTimeout as delay} from 'node:timers/promises'

export async function download(pic){
 const raw=pic?.url||pic?.directPath
 if(!raw)return null
 const url=new URL(raw,'https://pps.whatsapp.net')
 const res=await publicHttpGet(url.href,{responseType:'stream',timeout:8000,maxRedirects:0,signal:AbortSignal.timeout(10000)},
 u=>u.protocol==='https:'&&u.hostname==='pps.whatsapp.net'&&!u.port&&!u.username&&!u.password)
 return readLimitedHttpBody(res,5242880)
}
export function groupPhotos(path,cache,current,fetchPhoto=download,wait=1500,onChange=()=>{}){
 const db=new DatabaseSync(path)
 db.exec('CREATE TABLE IF NOT EXISTS group_photo_state(jid TEXT PRIMARY KEY,version TEXT,ts INTEGER)')
 const get=db.prepare('SELECT * FROM group_photo_state WHERE jid=?')
 const put=db.prepare('INSERT OR REPLACE INTO group_photo_state VALUES(?,?,?)')
 db.exec('CREATE TABLE IF NOT EXISTS photo_attempt(jid TEXT PRIMARY KEY,at INTEGER)')
 const tried=db.prepare('SELECT at FROM photo_attempt WHERE jid=?')
 const attempt=db.prepare('INSERT OR REPLACE INTO photo_attempt VALUES(?,?)')
 const events=new WeakMap(),pending=new Map()
 let closed=false,running=false
 function event(e){
   if(events.has(e))return events.get(e)
   const task=update(e.chatJid||e.rawNode?.attrs?.from,e).catch(()=>null)
   events.set(e,task)
   return task
 }
 async function update(jid,e){
   if(closed||!allowed(jid)||e&&!jid.endsWith('@g.us'))return
   const old=get.get(jid)
   const ts=Number(e?.timestampSeconds)||0
   const deleted=['delete','remove'].includes(e?.action)
   const version=String(e?.pictureId??e?.stanzaId??(e?e.action+ts:'initial'))
   if(e){
     if(!deleted&&!['set','set_avatar'].includes(e.action))return
     if(old&&(ts&&old.ts>ts||old.version===version))return
   }else if(pending.has(jid)||cache.load(jid)||old?.version==='delete'||tried.get(jid)?.at>Date.now()-86400000)return
   const ticket=Symbol()
   pending.set(jid,ticket)
   try{
     if(deleted){put.run(jid,version,ts);await cache.save(jid,null);if(!closed)onChange();return}
     if(e)await delay(wait)
     if(closed||pending.get(jid)!==ticket)return
     const client=current()
     if(!client)return
     attempt.run(jid,Date.now())
     put.run(jid,version,ts)
     const pic=await client.profile.getProfilePicture(jid,'image')
     if(closed||pending.get(jid)!==ticket)return
     if(pic?.id!=null)put.run(jid,String(pic.id),ts)
     const bytes=await fetchPhoto(pic)
     if(closed||pending.get(jid)!==ticket)return
     await cache.save(jid,bytes)
     if(!closed&&bytes)onChange()
     return pic
   }catch(error){
     if(closed||pending.get(jid)!==ticket)return
     const status=Number(error?.response?.status??error?.statusCode??error?.code)
     const temporary=status>=500||[408,429].includes(status)||['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNABORTED'].includes(error?.code)
     if(temporary)attempt.run(jid,Date.now()-86400000+900000)
     if(process.env.ZAPO_DEBUG_AVATARS==='1'){
       const kind=jid.endsWith('@g.us')?'grupo':'contato'
       console.warn('[ZapoClient] Avatar de '+kind+' indisponível ('+(status|| (temporary?'rede':'sem confirmação'))+').')
     }
   }
   finally{if(pending.get(jid)===ticket)pending.delete(jid)}
 }
 async function scan(groups){
   if(running||closed)return
   running=true
   try{
     for(const jid of groups){
       if(closed||!current())break
       if(!allowed(jid)||cache.load(jid)||pending.has(jid)||tried.get(jid)?.at>Date.now()-86400000)continue
       await update(jid)
       if(!closed)await delay(wait)
     }
   }finally{running=false}
 }
 return {scan,event,close(){closed=true;db.close()}}
}
