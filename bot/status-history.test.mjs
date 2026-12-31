import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {statusHistory} from '../panel/lib/status-history.mjs'
import {stories} from '../panel/lib/stories.mjs'
test('broadcast verificado, sem duplicatas, com prazo original',()=>{
 const db=new DatabaseSync(':memory:')
 db.exec('CREATE TABLE mailbox_messages(session_id,thread_jid,message_id,participant_jid,from_me,timestamp_ms,message_bytes)')
 const feed=stories(db,db,'a',()=>{})
 const sink=statusHistory(),chunk={id:'1'}
 const add=(id,age)=>sink.item({kind:'statusV3Messages',value:{key:{id,remoteJid:'status@broadcast'},participant:'123456@lid',messageTimestamp:Math.floor((Date.now()-age)/1000),message:{ephemeralMessage:{message:{conversation:'hello'}}}}},chunk)
 add('abort',1000);sink.abort(chunk)
 add('old',86400000);add('active',50000);add('active',50000)
 const list=()=>feed.list(()=>({name:'Teste'}))
 assert.equal(list().length,0)
 sink.commit(chunk);sink.bind(feed)
 assert.deepEqual(list().map(x=>x.k),['active'])
 assert.ok(Date.now()-list()[0].t>=50000)
 db.close()
})
