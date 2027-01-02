import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {stories} from './stories.mjs'
test('Status mantém publicação e aceita somente edição mais nova do autor',()=>{
 const db=new DatabaseSync(':memory:')
 const feed=stories({prepare:()=>({all:()=>[]})},db,'demo',()=>{})
 const key={remoteJid:'status@broadcast',id:'photo',fromMe:true}
 const t=Date.now()-10000
 feed.capture({key,message:{imageMessage:{caption:'😜'}},timestampSeconds:t/1000})
 const change=(caption,delta,fromMe=true)=>feed.capture({key:{...key,id:'edit',fromMe},message:{protocolMessage:{type:14,key,timestampMs:t+delta,editedMessage:{imageMessage:{caption}}}}})
 change('🤤 @Vic @Douglas',2000)
 change('old',1000)
 change('other',3000,false)
 const rows=feed.list(()=>null)
 assert.equal(rows.length,1)
 assert.equal(rows[0].caption,'🤤 @Vic @Douglas')
 assert.equal(rows[0].t,t)
 db.close()
})

import {proto} from 'zapo-js'
test('Status de canal em tempo real separa o feed, expira e não permite respostas',async()=>{
 const db=new DatabaseSync(':memory:')
 let changes=0
 const feed=stories({prepare:()=>({all:()=>[]})},db,'demo',()=>changes++)
 const j='123456789@newsletter',client={}
 const node={tag:'status',attrs:{from:j,id:'one',t:String(Math.floor(Date.now()/1000))},content:[{tag:'plaintext',content:proto.Message.encode({conversation:'Canal'}).finish()}]}
 feed.channelStatus({...node,tag:'message'})
 feed.channelStatus({...node,attrs:{...node.attrs,t:'1'}})
 assert.equal(changes,0)
 feed.channelStatus(node);feed.channelStatus(node)
 assert.equal(changes,1)
 assert.equal(feed.list(()=>null)[0].owner,j)
 const call=action=>feed.handle(client,{}, {j,k:'one',action},()=>client)
 assert.equal((await call('view')).text,'Canal')
 await assert.rejects(call('seen'))
 let role='SUBSCRIBER',ok=false
 client.newsletter={fetch:async()=>({jid:j,viewerRole:role})}
 client.newsletterStatus={revoke:async()=>({id:ok?'one':'wrong'})}
 const remove=()=>feed.handle(client,{}, {j,k:'one',action:'delete',confirmed:true},()=>client)
 await assert.rejects(remove())
 role='ADMIN'
 await assert.rejects(call('delete'))
 await assert.rejects(remove())
 assert.equal(feed.list(()=>null).length,1)
 ok=true
 await remove()
 assert.equal(feed.list(()=>null).length,0)
 feed.channelStatus(node)
 assert.equal(feed.list(()=>null).length,0)
 feed.channelStatus({...node,attrs:{...node.attrs,id:'two'}})
 feed.channelStatus({tag:'status',attrs:{from:j,id:'two',edit:'8'}})
 assert.equal(feed.list(()=>null).length,0)
 db.close()
})
