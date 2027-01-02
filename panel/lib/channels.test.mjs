import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {proto} from 'zapo-js'
import {channels} from './channels.mjs'

test('canais: mídia pública, reações, eventos e privacidade',async()=>{
 const jid='123@newsletter',client=new EventEmitter()
 const post=(id,msg)=>({attrs:{server_id:String(id),t:String(id)},content:[
   {tag:'plaintext',content:proto.Message.encode(msg).finish()},
   {tag:'reactions',content:[{tag:'reaction',attrs:{code:'👍',count:'3'}},{tag:'reaction',attrs:{code:'❤️',count:'5'}}]}
 ]})
 client.newsletter={
   listSubscribed:async()=>[{jid,name:'Canal',preview:{directPath:'/v/avatar'}}],
   fetchMessages:async()=>({content:[
     post(2,{videoMessage:{directPath:'/v/video'}}),
     post(1,{imageMessage:{url:'https://example.com/file',caption:'Teste'}}),
     post(3,{imageMessage:{directPath:'/v/private',viewOnce:true}}),
     post(4,{imageMessage:{directPath:'/v/encrypted',mediaKey:Buffer.from([1])}})
   ]})
 }
 const call=action=>channels(client,{action,jid},()=>client)
 const list=await call('list')
 assert.equal(list.items[0].picture,'https://mmg.whatsapp.net/v/avatar')
 client.emit('newsletter_message_update',{})
 const {posts,rev}=await call('feed')
 assert.ok(rev>list.rev)
 assert.equal((await call('list')).items[0].last.text,'Foto')
 const event={key:{remoteJid:jid,id:'abc'},timestampSeconds:1770000000,message:{conversation:'Atualização'}}
 client.emit('message',event)
 client.emit('message',event)
 const recent=(await call('list')).items[0].last
 assert.equal(recent.t,1770000000000)
 assert.equal(recent.text,'Atualização')
 assert.equal(recent.count,1)
 assert.equal(posts.length,3)
 assert.deepEqual(posts[0].reactions,[['❤️',5],['👍',3]])
 assert.equal(posts[0].src,undefined)
 assert.equal(posts[1].src,'https://mmg.whatsapp.net/v/video')
 assert.equal(posts[2].src,undefined)
})

test('Status de canal exige cargo e confirmação e registra a publicação confirmada',async()=>{
 const client=new EventEmitter(),jid='123456789@newsletter'
 let role='OWNER',captured,calls=0
 client.newsletter={fetch:async()=>({jid,viewerRole:role})}
 client.newsletterStatus={publish:async(to,content)=>{
   calls++;assert.equal(to,jid);assert.equal(content.text,'Olá')
   return {id:'abc',message:{conversation:'Olá'}}
 }}
 const call=(action,confirmed)=>channels(client,{action,jid,confirmed,text:'Olá'},()=>client,{capture:e=>{captured=e}})
 assert.equal((await call('info')).status,true)
 await assert.rejects(call('status',false))
 role='SUBSCRIBER'
 await assert.rejects(call('status',true))
 role='ADMIN'
 assert.equal((await call('status',true)).ok,true)
 assert.equal(calls,1)
 assert.equal(captured.key.remoteJid,jid)
 assert.equal(captured.rawNode.tag,'status')
})
