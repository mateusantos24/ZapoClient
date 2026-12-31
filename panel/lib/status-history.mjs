// INITIAL_STATUS_V3 never emits history_sync_chunk. Commit only verified chunks.
export function statusHistory(feed){
 const chunks=new Map(),pending=new Map()
 let cleanup
 function deliver(event){
   if(feed){
     try{feed.capture(event)}catch{console.warn('[Status] Falha ao importar atualização')}
   }else{
     pending.set(event.key.id,event)
     if(pending.size>1000)pending.delete(pending.keys().next().value)
     cleanup??=setTimeout(()=>{pending.clear();cleanup=null},60000).unref()
   }
 }
 return {
   item({kind,value},chunk){
     if(kind!=='statusV3Messages'||!value?.message||!value.key?.id)return
     const timestampSeconds=Number(value.messageTimestamp)
     const age=Date.now()-timestampSeconds*1000
     if(!Number.isFinite(age)||age< -60000||age>=86400000)return
     const key=value.key
     if(key.remoteJid&&key.remoteJid!=='status@broadcast')return
     const records=chunks.get(chunk.id)||[]
     records.push({key:{id:key.id,fromMe:!!key.fromMe,remoteJid:'status@broadcast',participant:key.participant||value.participant},message:value.message,timestampSeconds})
     chunks.set(chunk.id,records)
   },
   abort({id}){chunks.delete(id)},
   commit({id}){
     const events=chunks.get(id)||[]
     chunks.delete(id)
     for(const event of events)deliver(event)
   },
   bind(next){
     feed=next
     if(!feed)return
     clearTimeout(cleanup);cleanup=null
     for(const event of pending.values())deliver(event)
     pending.clear()
   }
 }
}
