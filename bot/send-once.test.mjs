import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {iniciar} from '../panel/lib/app.mjs'

test('um envio por confirmação, inclusive com requisições simultâneas',async()=>{
 const calls=[]
 const client={message:{send:async(to,text,options)=>{
   calls.push({to,text,options})
   await new Promise(r=>setTimeout(r,40))
   return {id:randomUUID()}
 }}}
 const server=await iniciar(client,0,{record(){}})
 try{
   const origin='http://127.0.0.1:'+server.address().port
   const html=await (await fetch(origin)).text()
   const key=html.match(/const keyLocal='([^']+)'/)[1]
   const submit=(requestId,body='.ping')=>fetch(origin+'/send',{
     method:'POST',headers:{origin,'X-Client':key},
     body:JSON.stringify({mode:'text',to:'123456789@g.us',body,requestId})
   }).then(r=>r.status)
   const id=randomUUID()
   const results=await Promise.all([submit(id),submit(id)])
   assert.ok(results.includes(200))
   assert.equal(await submit(id),200)
   assert.equal(calls.length,1)
   assert.equal(calls[0].options.maxAttempts,1)
   assert.equal(await submit(randomUUID()),200)
   assert.equal(calls.length,2)
   assert.equal(await submit(randomUUID(),'oi'),200)
   assert.equal(calls[2].options?.maxAttempts,undefined)
 }finally{server.close()}
})
