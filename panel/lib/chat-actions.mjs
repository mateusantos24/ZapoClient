import {DatabaseSync} from 'node:sqlite'

export function chatActions(db,path,sid='principal'){
 const local=new DatabaseSync(path||':memory:')
 local.exec('PRAGMA busy_timeout=1000; CREATE TABLE IF NOT EXISTS chat_state(jid TEXT PRIMARY KEY,cut INTEGER DEFAULT 0,removed INTEGER DEFAULT 0,archive INTEGER)')
 local.exec('CREATE TABLE IF NOT EXISTS panel_message_state(jid TEXT,id TEXT,action TEXT,expires INTEGER,PRIMARY KEY(jid,id))')
 local.exec('CREATE TABLE IF NOT EXISTS panel_receipts(session TEXT,chat TEXT,id TEXT,actor TEXT,status TEXT,ts INTEGER,PRIMARY KEY(session,chat,id,actor,status))')
 const put=local.prepare('INSERT INTO panel_receipts VALUES(?,?,?,?,?,?) ON CONFLICT(session,chat,id,actor,status) DO UPDATE SET ts=excluded.ts WHERE excluded.ts>0 AND (ts=0 OR excluded.ts<ts)')
 const get=local.prepare('SELECT actor,status,ts FROM panel_receipts WHERE session=? AND chat=? AND id=?')
 function saveReceipts(chat,rows){
   local.exec('BEGIN')
   try{
     for(const {id,actor,status,ts} of rows)put.run(sid,chat,id,actor,status,ts)
     local.exec('COMMIT')
   }catch(e){local.exec('ROLLBACK');throw e}
 }
 const receipts=(chat,id)=>get.all(sid,chat,id)
 local.exec('CREATE TABLE IF NOT EXISTS message_pin_events(session TEXT,jid TEXT,id TEXT,action TEXT,at INTEGER,expires INTEGER,PRIMARY KEY(session,jid,id))')
 const savePin=local.prepare(`INSERT INTO message_pin_events VALUES(?,?,?,?,?,?)
   ON CONFLICT(session,jid,id) DO UPDATE SET action=excluded.action,at=excluded.at,expires=excluded.expires
   WHERE excluded.at>at OR (excluded.at=at AND excluded.action='unpin' AND action='pin')`)
 const pinRows=local.prepare('SELECT id,action,at,expires FROM message_pin_events WHERE session=? AND jid=? ORDER BY at DESC')
 const manual=local.prepare('SELECT id,action,expires FROM panel_message_state WHERE jid=?')
 function pinEvent(jid,id,action,at,expires){
   savePin.run(sid,jid,id,action,at,expires)
 }
 function marks(jid,automatic,cut=0){
   const result=new Map()
   if(automatic)result.set(automatic.id,automatic)
   for(const row of pinRows.all(sid,jid))if(row.at>=(result.get(row.id)?.at||0))result.set(row.id,row)
   for(const row of manual.all(jid)){
     if(row.action==='pin')row.at=row.expires-86400000
     if(!row.at||row.at>(result.get(row.id)?.at||0))result.set(row.id,row)
   }
   return [...result.values()].filter(x=>x.action!=='unpin'&&(x.action!=='pin'||x.expires>Date.now()&&x.at>cut))
 }
 function mark(jid,id,action){
   if(action==='pin'||action==='unpin'){
     const at=Date.now()
     local.prepare("DELETE FROM panel_message_state WHERE jid=? AND id=? AND action IN ('pin','unpin')").run(jid,id)
     return pinEvent(jid,id,action,at,at+86400000)
   }
   local.prepare('INSERT OR REPLACE INTO panel_message_state VALUES(?,?,?,?)').run(jid,id,action,action==='pin'?Date.now()+86400000:0)
 }
 local.exec('CREATE TABLE IF NOT EXISTS pending_chat_pins(jid TEXT PRIMARY KEY,pinned INTEGER)')
 const setPin=local.prepare('INSERT OR REPLACE INTO pending_chat_pins VALUES(?,?)')
 const columns=db.prepare('PRAGMA table_info(mailbox_threads)').all().map(r=>r.name)
 const hasPins=columns.includes('pinned'),hasMute=columns.includes('mute_end_ms')
 const native=db.prepare('SELECT jid,archived,'+(hasMute?'mute_end_ms':'0 AS mute_end_ms')+','+(hasPins?'pinned':'0 AS pinned')+' FROM mailbox_threads WHERE session_id=?')
 const save=local.prepare('INSERT INTO chat_state(jid,cut,removed,archive) VALUES(?,?,?,?) ON CONFLICT(jid) DO UPDATE SET cut=excluded.cut,removed=excluded.removed,archive=excluded.archive')
 const all=local.prepare('SELECT * FROM chat_state')
 function snapshot(){
   const entries=new Map(native.all(sid).map(r=>[r.jid,{muted:r.mute_end_ms===-1||r.mute_end_ms>Date.now(),pinned:!!r.pinned,archive:Number(r.archived)||0,cut:0}]))
   for(const r of all.all()){
     const base=entries.get(r.jid)?.archive||0
     if(r.archive!==null&&base===r.archive){
       local.prepare('UPDATE chat_state SET archive=NULL WHERE jid=?').run(r.jid)
       r.archive=null
     }
     entries.set(r.jid,{...entries.get(r.jid),...r,archive:r.archive??base})
   }
   for(const {jid,pinned} of local.prepare('SELECT * FROM pending_chat_pins').all()){
     const row=entries.get(jid)
     if(hasPins&&row?.pinned===!!pinned)local.prepare('DELETE FROM pending_chat_pins WHERE jid=?').run(jid)
     else entries.set(jid,{...row,pinned:!!pinned})
   }
   return entries
 }
 let running=false
 async function apply(current,box,{action,targets,confirmed},options={}){
   if(running||confirmed!==true||!['pin','unpin','archive','unarchive','clear','delete'].includes(action)||
      !Array.isArray(targets)||!targets.length||targets.length>100||new Set(targets).size!==targets.length)throw Error()
   const available=new Map(box.read().chats.map(c=>[c.to,c]))
   if(!targets.every(j=>available.has(j)))throw Error()
   const client=current()
   if(!client?.chat)throw Error()
   running=true
   const results=[]
   try{
     for(const jid of targets){
       try{
         if(client!==current())throw Error()
         const c=available.get(jid),cut=Math.max(c.ts,c.cut||0)
         if(action==='pin'||action==='unpin'){
           if(c.archived)throw Error()
           const flag=action==='pin'
           if(c.pinned!==flag){
             await client.chat.setChatPin(jid,flag)
             setPin.run(jid,Number(flag))
           }
         }else if(action==='archive'||action==='unarchive'){
           const flag=action==='archive'
           if(c.archived!==flag)await client.chat.setChatArchive(jid,flag)
           save.run(jid,c.cut||0,0,Number(flag))
         }else{
           if(action==='clear')await client.chat.clearChat(jid,{deleteStarred:options.deleteStarred===true,deleteMedia:options.deleteMedia===true})
           else await client.chat.deleteChat(jid,{deleteMedia:options.deleteMedia===true})
           save.run(jid,cut,Number(action==='delete'),action==='delete'?0:Number(c.archived))
           if(local.prepare("SELECT 1 FROM sqlite_master WHERE name='panel_vote_events'").get())
             local.prepare('DELETE FROM panel_vote_events WHERE session=? AND chat=?').run(sid,jid)
           if(local.prepare("SELECT 1 FROM sqlite_master WHERE name='panel_poll_state'").get())
             local.prepare('DELETE FROM panel_poll_state WHERE session=? AND chat=?').run(sid,jid)
           if(local.prepare("SELECT 1 FROM sqlite_master WHERE name='panel_sent'").get())
             local.prepare('DELETE FROM panel_sent WHERE session=? AND chat=? AND ts<=?').run(sid,jid,cut)
         }
         if(action==='archive'||action==='delete')setPin.run(jid,0)
         box.invalidate(jid)
         results.push({jid,ok:true})
       }catch{results.push({jid,ok:false})}
     }
   }finally{running=false}
   return results
 }
 return {saveReceipts,receipts,snapshot,apply,marks,mark,pinEvent,close:()=>local.close()}
}
