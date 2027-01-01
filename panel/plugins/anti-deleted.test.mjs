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
