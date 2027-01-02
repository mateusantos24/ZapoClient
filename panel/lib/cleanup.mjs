import {Worker} from 'node:worker_threads'
import {randomUUID} from 'node:crypto'
function work(input){
 return new Promise((resolve,reject)=>{
   const w=new Worker(new URL('./cleanup-worker.mjs',import.meta.url),{workerData:input,execArgv:[]})
   w.once('message',resolve)
   w.once('error',reject)
   w.once('exit',()=>reject(Error('worker')))
 })
}
export function cleanup(path,cachePath,sid,forget){
 let pending,busy=false
 return async function handle(data,box,current){
   if(busy||path===':memory:'||data.session!==sid)return {error:'busy'}
   busy=true
   try{
     if(data.action==='preview'){
       pending=null
       const {mode,scope,days,selected=[],favorites=[]}=data
       if(!['local','clear','delete','compact'].includes(mode)||!['all','pv','groups','archived','manual','disabled'].includes(scope)||scope==='disabled'&&mode!=='local'||
         ![0,7,30,90].includes(days)||(mode!=='local'&&days)||!Array.isArray(selected)||!Array.isArray(favorites))throw Error()
       const manual=new Set(selected),fav=new Set(favorites)
       const chats=mode==='compact'?[]:box.read().chats.filter(c=>{
         if(!/^\d+(?:-\d+)?@(g\.us|s\.whatsapp\.net|lid)$/.test(c.to)||c.pinned&&data.keepPinned!==false||fav.has(c.to))return false
         return scope==='disabled'&&!!box.disabledGroup?.(c.to)||scope==='all'||scope==='pv'&&!c.to.endsWith('@g.us')||scope==='groups'&&c.to.endsWith('@g.us')||scope==='archived'&&c.archived||scope==='manual'&&manual.has(c.to)
       })
       const targets=chats.map(c=>c.to)
       if(!targets.length&&mode!=='compact')return {error:'empty'}
       const until=Date.now()-days*86400000
       const input={path,cachePath,sid,mode,targets,until,keepMedia:data.keepMedia!==false}
       const result=await work(input)
       if(result.error)return result
       const rows=chats.filter(c=>mode!=='local'||result.counts[c.to]).map(c=>({jid:c.to,name:c.name||c.to,count:result.counts[c.to]||0,ts:c.ts}))
       if(!rows.length&&mode!=='compact')return {error:'empty'}
       const token=randomUUID()
       pending={input,token,rows,scope,deleteStarred:data.keepStars===false,digest:result.digest,end:Date.now()+180000,keepPinned:data.keepPinned!==false}
       return {token,rows,bytes:result.bytes,count:result.count,before:result.before,until}
     }
     const p=pending
     if(!p||data.action!=='execute'||data.confirmed!==true||data.token!==p.token||Date.now()>p.end)return {error:'stale'}
     pending=null
     const {mode}=p.input
     if(mode==='compact')return await work({...p.input,execute:true})
     const fresh=new Map(box.read().chats.map(c=>[c.to,c]))
     if(p.rows.some(r=>!fresh.has(r.jid)||p.scope==='archived'&&!fresh.get(r.jid).archived||p.keepPinned&&fresh.get(r.jid).pinned||mode!=='local'&&fresh.get(r.jid).ts!==r.ts))return {error:'stale'}
     if(mode==='local'){
       const result=await work({...p.input,execute:true,digest:p.digest})
       if(result.error)return result
       forget(result.deleted)
       box.invalidate()
       return {count:result.count,ok:p.rows.map(r=>r.jid)}
     }
     const client=current(),ok=[]
     for(let i=0;i<p.rows.length;i+=100){
       if(!client||current()!==client)break
       const targets=p.rows.slice(i,i+100).map(r=>r.jid)
       try{
         const results=await box.apply(current,box,{action:mode,targets,confirmed:true},{deleteStarred:p.deleteStarred,deleteMedia:!p.input.keepMedia})
         ok.push(...results.filter(r=>r.ok).map(r=>r.jid))
       }catch{break}
     }
     return {ok}
   }finally{busy=false}
 }
}
