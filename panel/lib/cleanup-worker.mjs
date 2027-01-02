import {DatabaseSync} from 'node:sqlite'
import {parentPort,workerData} from 'node:worker_threads'
import {createHash} from 'node:crypto'
import {statfsSync} from 'node:fs'
import {proto} from 'zapo-js'
import {inspect} from './media.mjs'

function media(bytes){
 if(!bytes?.length)return false
 try{
   const {m,once,image,video}=inspect(proto.Message.decode(bytes))
   return !!(once||image||video||m?.documentMessage||m?.audioMessage||m?.stickerMessage||m?.stickerPackMessage)
 }catch{return true}
}
function run({path,cachePath,sid,mode,targets,until,keepMedia,execute,digest}){
 const db=new DatabaseSync(path,{readOnly:!execute})
 try{
   db.exec('PRAGMA busy_timeout=1500')
   const size=key=>db.prepare('PRAGMA '+key).get()[key]*db.prepare('PRAGMA page_size').get().page_size
   if(mode==='compact'){
     const before=size('page_count')
     if(!execute)return {bytes:size('freelist_count'),before}
     const {bavail,bsize}=statfsSync(path)
     if(bavail*bsize<before*2+16777216)throw Error('space')
     db.exec('VACUUM')
     return {before,after:size('page_count')}
   }
   db.prepare('ATTACH DATABASE ? AS aux').run(cachePath)
   db.exec('CREATE TEMP TABLE chosen(chat TEXT PRIMARY KEY);CREATE TEMP TABLE purge(chat TEXT,id TEXT,PRIMARY KEY(chat,id)) WITHOUT ROWID')
   const choose=db.prepare('INSERT INTO chosen VALUES(?)')
   for(const jid of targets)choose.run(jid)
   db.exec('BEGIN')
   const hash=createHash('sha256'),counts=new Map(),deleted=[]
   const add=db.prepare('INSERT INTO purge VALUES(?,?)')
   const local=mode==='local'
   const sql=`WITH candidates AS (
    SELECT thread_jid chat,message_id id FROM mailbox_messages JOIN chosen ON chosen.chat=thread_jid WHERE session_id=? AND timestamp_ms<=?
    UNION SELECT chat,id FROM aux.panel_sent JOIN chosen USING(chat) WHERE session=? AND ts<=?
   )
   SELECT c.chat,c.id,m.timestamp_ms t,p.ts, length(m.message_bytes) n,length(CAST(p.data AS BLOB)) z,
   ${local?'m.message_bytes bytes,p.data':'NULL bytes,NULL data'}
   FROM candidates c
   LEFT JOIN mailbox_messages m ON m.session_id=? AND m.thread_jid=c.chat AND m.message_id=c.id
   LEFT JOIN aux.panel_sent p ON p.session=? AND p.chat=c.chat AND p.id=c.id
   LEFT JOIN aux.panel_schedule s ON s.session=? AND s.chat=c.chat AND s.id=c.id
   WHERE coalesce(m.timestamp_ms,0)<=? AND coalesce(p.ts,0)<=? AND coalesce(s.due,0)<=?
   ORDER BY c.chat,c.id`
   let bytes=0,count=0
   for(const r of db.prepare(sql).iterate(sid,until,sid,until,sid,sid,sid,until,until,Math.floor(Date.now()/1000))){
     if(local&&keepMedia){
       const p=r.data&&JSON.parse(r.data)
       if(p?.photo||p?.attachment||media(r.bytes))continue
     }
     const length=(r.n||0)+(r.z||0)
     bytes+=length;count++
     counts.set(r.chat,(counts.get(r.chat)||0)+1)
     hash.update(JSON.stringify([r.chat,r.id,r.t,r.ts,length]))
     if(local){
       if(r.bytes)hash.update(r.bytes)
       if(r.data)hash.update(r.data)
       if(execute){add.run(r.chat,r.id);deleted.push([r.chat,r.id])}
     }
   }
   const key=hash.digest('hex')
   if(execute){
     if(!local||key!==digest)throw Error('stale')
     for(const [table,session,chat,id] of [['mailbox_messages','session_id','thread_jid','message_id'],['aux.panel_sent','session','chat','id']]){
       db.prepare('DELETE FROM '+table+' WHERE '+session+'=? AND ('+chat+','+id+') IN (SELECT chat,id FROM purge)').run(sid)
     }
     if(!keepMedia)db.exec('DELETE FROM aux.files WHERE (jid,id) IN (SELECT chat,id FROM purge)')
   }
   db.exec('COMMIT')
   return {count,bytes,counts:Object.fromEntries(counts),digest:key,deleted}
 }finally{db.close()}
}
try{parentPort.postMessage(run(workerData))}
catch(e){parentPort.postMessage({error:['space','stale'].includes(e.message)?e.message:'busy'})}
