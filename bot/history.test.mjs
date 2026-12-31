import test from 'node:test'
import assert from 'node:assert/strict'
import {iniciar} from '../panel/lib/app.mjs'

test('histórico anterior usa referência local, respeita acesso e limita repetições',async()=>{
 const calls=[],to='123456789@g.us'
 const client={message:{requestHistorySync:async p=>calls.push(p)}}
 const box={membership:(_,jid)=>jid===to,oldestStored:()=>({id:'first',mine:1,ts:1700000000000})}
 const server=await iniciar(client,0,box)
 try{
   const origin='http://127.0.0.1:'+server.address().port
   const html=await (await fetch(origin)).text()
   assert.match(html,/historyBoot/)
   const key=html.match(/const keyLocal='([^']+)'/)[1]
   const submit=jid=>fetch(origin+'/sync',{method:'POST',headers:{origin,'X-Client':key},
     body:JSON.stringify({to:jid,older:true,oldestMsgId:'ignore'})}).then(r=>r.status)
   assert.equal(await submit('999999@g.us'),403)
   assert.equal(await submit(to),202)
   assert.equal(await submit(to),429)
   assert.deepEqual(calls,[{chatJid:to,oldestMsgId:'first',oldestMsgFromMe:true,oldestMsgTimestampMs:1700000000000,count:50}])
 }finally{server.close()}
})
