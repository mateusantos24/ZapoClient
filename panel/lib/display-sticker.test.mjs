import {randomBytes} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {DatabaseSync} from 'node:sqlite'
import {players} from './players.mjs'
import {displaySticker,staticWebp,stickerLimit} from './display-sticker.mjs'

test('recebe até 8 MiB e confere tanto o tamanho declarado como o recebido',async t=>{
 const db=new DatabaseSync(':memory:')
 db.exec('CREATE TABLE mailbox_messages(session_id,thread_jid,message_id,message_bytes)')
 const p=players(db)
 t.after(()=>{p.close();db.close()})
 const to='123@g.us'
 let count=0
 const load=(id,fileLength,length)=>{
   p.remember({key:{id,remoteJid:to},message:{stickerMessage:{fileLength,mimetype:'image/webp'}}})
   return p.get({message:{downloadBytes:async(_,opts)=>{
     assert.equal(opts.maxBytes,8388608);count++
     return Buffer.alloc(length)
   }}},to,id)
 }
 assert.equal((await load('a',4311155,4311155)).bytes.length,4311155)
 assert.equal((await load('b',stickerLimit,stickerLimit)).bytes.length,stickerLimit)
 await assert.rejects(load('c',stickerLimit+1,1),/8.388.609 bytes/)
 assert.equal(count,2)
 await assert.rejects(load('d',1,stickerLimit+1),/8 MB/)
})
test('FFmpeg mantém transparência e proporção e o painel compartilha a conversão',async()=>{
 const src=await sharp({create:{width:1024,height:512,channels:4,background:'#abcdef88'}}).webp().toBuffer()
 const m=await sharp(await staticWebp(src,512)).metadata()
 assert.deepEqual([m.width,m.height,m.hasAlpha],[512,256,true])
 const job=displaySticker(src)
 assert.equal(displaySticker(src),job)
 assert.equal((await sharp(await job).metadata()).width,512)
})
test('animação conserva os dois quadros e seus intervalos',async()=>{
 const pixels=Buffer.concat([Buffer.alloc(64*64*3,40),Buffer.alloc(64*64*3,150)])
 const src=await sharp(pixels,{raw:{width:64,height:128,channels:3,pageHeight:64}}).webp({delay:[100,200]}).toBuffer()
 const meta=await sharp(await displaySticker(src,32)).metadata()
 assert.equal(meta.pages,2);assert.deepEqual(meta.delay,[100,200])
})
test('rejeita formato inesperado e dimensões excessivas',async()=>{
 await assert.rejects(displaySticker(Buffer.from('invalid')),/inválida/)
 const big=await sharp({create:{width:4097,height:4,channels:3,background:'red'}}).webp().toBuffer()
 await assert.rejects(displaySticker(big),/complexa/)
})
test('WebP acima de 4 MiB produz prévia decodificável mesmo com saída FFmpeg maior que 32 KiB',async()=>{
 const src=await sharp(randomBytes(1280*1280*3),{raw:{width:1280,height:1280,channels:3}}).webp({lossless:true,effort:1}).toBuffer()
 assert.ok(src.length>4194304&&src.length<=stickerLimit)
 const out=await staticWebp(src,512)
 assert.ok(out.length>32768&&out.length<src.length)
 assert.equal(out.readUInt32LE(4),out.length-8)
 assert.equal((await sharp(out).raw().toBuffer({resolveWithObject:true})).info.width,512)
})
