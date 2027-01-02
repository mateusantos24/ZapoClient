import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {stickerArchive} from './anti-deleted.mjs'
import {deletions} from '../lib/deleted.mjs'

test('reação arquivada e consulta da figurinha após exclusão',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'zapo-test-')),path=join(dir,'ad.sqlite')
 const chat='123456@g.us',sid='teste',key={remoteJid:chat,id:'sticker'}
 const stickerMessage={mimetype:'image/webp'},message={stickerMessage,messageContextInfo:{messageAssociation:{associationType:11,parentMessageKey:{id:'parent'}}}}
 const bytes=Buffer.from('mock-webp'),client={message:{downloadBytes:async()=>bytes}}
 const archive=stickerArchive(path,sid,()=>client),store=new DatabaseSync(path,{readOnly:true})
 try{
   await archive.capture({key,message:{viewOnceMessage:{message}}})
   await archive.capture({key,message:{ephemeralMessage:{message}}})
   await archive.capture({key,message,timestampSeconds:Date.now()/1000-90000})
   assert.equal(store.prepare('select count(*) n from ad_messages').get().n,0)
   await archive.capture({key,message})
   const actions={snapshot:()=>new Map(),marks:()=>[]}
   const local=(_,id)=>id==='rev'?{ts:Date.now(),card:{revoked:key.id}}:null
   const args={sid,actions,original:{get:()=>null},local,source:()=>null,describe:()=> 'Reação'}
   const ad=deletions({...args,store,storePath:path})
   const result=await ad.content(chat,'rev')
   assert.deepEqual(result.parts,[{mime:'image/webp',data:bytes.toString('base64')}])
   const fallback=deletions({...args,source:()=>message,local:(j,id)=>local(j,id)||{ts:Date.now()}})
   assert.deepEqual((await fallback.content(chat,'rev',async id=>{assert.equal(id,key.id);return {mime:'image/webp',bytes}})).parts,result.parts)
 }finally{store.close();archive.close();rmSync(dir,{recursive:true})}
})

test('Anti-Deleted por sessão, limite fixo, filtros, limpeza durante download e reinício',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'zapo-ad-')),path=join(dir,'ad.sqlite')
 let release,downloads=0
 const client={message:{downloadBytes:()=>new Promise(resolve=>{downloads++;release=resolve})}}
 let archive=stickerArchive(path,'demo',()=>client,{maxGiB:2})
 const get=()=>archive.manage({action:'get'})
 const capture=(id,message)=>archive.capture({key:{id,remoteJid:'123456@g.us'},message})
 const save=opts=>archive.manage({action:'save',session:'demo',settings:{...get().settings,...opts}})
 try{
   assert.equal(get().budget,2**30)
   await capture('photo',{imageMessage:{mimetype:'image/jpeg'}})
   assert.equal(downloads,0)
   await capture('one',{conversation:'Teste'})
   await capture('two',{extendedTextMessage:{text:'Temporária',contextInfo:{expiration:604800}}})
   assert.equal(get().count,1)
   assert.ok(get().used>0)
   save({enabled:false})
   await capture('three',{conversation:'Ignorada'})
   assert.equal(get().count,1)
   save({enabled:true,text:false,image:true})
   await capture('four',{conversation:'Filtro'})
   assert.equal(get().count,1)
   const pending=capture('five',{imageMessage:{mimetype:'image/jpeg'}})
   assert.equal(downloads,1)
   assert.throws(()=>archive.manage({action:'clear',session:'demo'}))
   assert.throws(()=>archive.manage({action:'clear',confirmed:true,session:'other'}))
   assert.equal(get().count,1)
   archive.manage({action:'clear',session:'demo',confirmed:true})
   release(Buffer.from('mock'));await pending
   archive.close();archive=stickerArchive(path,'demo',()=>client)
   assert.equal(get().count,0);assert.equal(get().used,0)
   assert.equal(get().settings.text,false)
   assert.equal(archive.allows('image',Date.now()-5000),false)
 }finally{archive.close();rmSync(dir,{recursive:true})}
})
