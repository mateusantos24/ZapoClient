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
 assert.equal(posts.length,3)
 assert.deepEqual(posts[0].reactions,[['❤️',5],['👍',3]])
 assert.equal(posts[0].src,undefined)
 assert.equal(posts[1].src,'https://mmg.whatsapp.net/v/video')
 assert.equal(posts[2].src,undefined)
})
