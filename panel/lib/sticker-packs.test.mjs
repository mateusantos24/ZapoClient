import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {proto} from 'zapo-js'
import sharp from 'sharp'
import {mediaStore} from './media.mjs'
import {packLibrary} from './sticker-packs.mjs'
import {sendAttachment} from './attachments.mjs'
import {createStickerPackZipStream} from '../../node_modules/zapo-js/dist/esm/media/sticker/sticker-pack.js'

test('pacote direto e encapsulado, visualização, coleção e envio simulado',async()=>{
 const data=await sharp({create:{width:32,height:32,channels:3,background:'red'}}).webp().toBuffer()
 const chunks=[]
 for await(const part of createStickerPackZipStream([{fileName:'1.webp',source:data}]))chunks.push(part)
 const zip=Buffer.concat(chunks)
 const pack={name:'Teste',publisher:'Teste',stickerPackId:'1',stickers:[{fileName:'1.webp'}],directPath:'/v/test',fileLength:zip.length,mediaKey:Buffer.alloc(32),fileSha256:Buffer.alloc(32),fileEncSha256:Buffer.alloc(32)}
 const raw=proto.Message.encode({stickerPackMessage:pack}).finish()
 const wrapper=proto.Message.encode({}).uint32(10).bytes(raw).finish()
 const encoded=proto.Message.encode({}).uint32(142*8+2).bytes(wrapper).finish()
 const store=mediaStore({prepare:()=>({get:()=>({bytes:encoded})})})
 for(const bytes of [raw,encoded])assert.equal(store.meta(proto.Message.decode(bytes)).count,1)
 const db=new DatabaseSync(':memory:'),packs=packLibrary(db)
 const sent=[]
 const client={mediaTransfer:{downloadAndDecrypt:async()=>zip},message:{send:async(to,msg)=>{sent.push(msg);return {id:'mock'}}}}
 const result=await store.open(client,'to','id',false,b=>proto.Message.decode(b))
 const p=packs.preview(result.bytes,result.pack)
 assert.equal(p.items.length,1)
 packs.save(p.hash)
 assert.equal(packs.list().length,1)
 assert.equal(sent.length,0)
 for(const kind of ['savedSticker','savedPack'])await sendAttachment(client,{packs,record(){},storeOutgoing(){}},{kind,to:'test',confirmed:true,hash:p.hash,index:0},()=>client)
 assert.deepEqual(sent.map(x=>x.type),['sticker','sticker-pack'])
 packs.remove(p.hash)
 assert.equal(packs.list().length,0)
 assert.throws(()=>packs.preview(Buffer.alloc(3),result.pack))
 db.close()
})
