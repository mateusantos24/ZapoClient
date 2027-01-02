import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {proto} from 'zapo-js'
import {cleanup} from './cleanup.mjs'
test('limpeza por sessão, período, mídias, seleção, confirmação e compactação',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'clean-zapo-')),path=join(dir,'state.sqlite'),media=join(dir,'media.sqlite')
 const db=new DatabaseSync(path),aux=new DatabaseSync(media)
 const group='123456@g.us',pv='123456@lid',pin='11111@lid',now=Date.now(),old=now-40*86400000
 try{
   db.exec('CREATE TABLE mailbox_messages(session_id,thread_jid,message_id,timestamp_ms,message_bytes,PRIMARY KEY(session_id,thread_jid,message_id));CREATE TABLE contacts(name);INSERT INTO contacts VALUES(1)')
   aux.exec('CREATE TABLE panel_sent(session,chat,id,ts,data);CREATE TABLE panel_schedule(session,chat,id,due);CREATE TABLE files(jid,id);')
   const put=(j,id,ts=old,sid='main',msg={conversation:'test'})=>db.prepare('INSERT INTO mailbox_messages VALUES(?,?,?,?,?)').run(sid,j,id,ts,proto.Message.encode(msg).finish())
   put(group,'old');put(group,'recent',now);put(group,'old',old,'other');put(pv,'pv');put(pin,'pin')
   put(group,'photo',old,'main',{imageMessage:{caption:'foto'}})
   aux.prepare('INSERT INTO panel_sent VALUES(?,?,?,?,?)').run('main',group,'old',old,'{}')
   const calls=[],client={},box={read:()=>({chats:[{to:group,archived:true},{to:pv},{to:pin,pinned:true}]}),invalidate(){},apply:async(_,b,x)=>{calls.push(x);return x.targets.map(jid=>({ok:true,jid}))}}
   const fn=cleanup(path,media,'main',()=>{})
   const run=data=>fn({session:'main',...data},box,()=>client)
   const preview=(scope,extra)=>run({action:'preview',scope,days:30,mode:'local',...extra})
   const exec=p=>run({action:'execute',token:p.token,confirmed:true})
   assert.equal((await preview('pv')).count,1)
   assert.equal((await preview('manual',{selected:[pv]})).count,1)
   assert.equal((await preview('all',{favorites:[pv]})).count,1)
   assert.equal((await preview('archived',{keepMedia:false})).count,2)
   const p=await preview('groups')
   assert.equal(p.count,1,JSON.stringify(p))
   assert.ok((await run({action:'execute',token:p.token})).error)
   put(group,'added')
   assert.equal((await exec(p)).error,'stale')
   assert.equal((await exec(await preview('groups'))).count,2)
   assert.equal(db.prepare('SELECT count(*) n FROM mailbox_messages').get().n,5)
   assert.equal(aux.prepare('SELECT count(*) n FROM panel_sent').get().n,0)
   assert.equal(calls.length,0)
   assert.ok((await exec(await preview('all',{mode:'compact',days:0}))).after>0)
   assert.equal(db.prepare('SELECT count(*) n FROM contacts').get().n,1)
   await exec(await preview('groups',{mode:'clear',days:0}))
   assert.deepEqual(calls,[{targets:[group],action:'clear',confirmed:true}])
 }finally{db.close();aux.close();rmSync(dir,{recursive:true})}
})
