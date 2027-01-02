import test from 'node:test'
import assert from 'node:assert/strict'
import {mailbox} from './mailbox.mjs'
const chat='123456789@g.us'
function setup(t){
 const b=mailbox(':memory:',':memory:',':memory:')
 t.after(()=>b.close())
 return b
}
test('limite de compartilhamento e bloqueio do dispositivo são distintos',t=>{
 const b=setup(t)
 b.groupRestriction(chat,true,1000)
 assert.equal(b.restricted(chat),false)
 b.unavailable({key:{remoteJid:chat},kind:'sender_drop',timestampSeconds:2})
 assert.equal(b.restricted(chat),true)
 b.groupRestriction(chat,false,3000)
 assert.equal(b.restricted(chat),false)
})
test('cancelamento usa o token da sessão e não permite repetição',async t=>{
 const b=setup(t),due=Math.floor(Date.now()/1000)+3600
 b.markSchedule(chat,'test',due,'abc','texto')
 b.record(chat,'test',true,'🕒 Mensagem programada',Date.now())
 const rows=()=>b.read(chat).messages
 assert.equal(rows()[0].canCancel,true)
 assert.equal(rows()[0].text,'texto')
 assert.ok(!JSON.stringify(rows()).includes('abc'))
 const client={message:{send:async(to,m)=>{assert.equal(to,chat);assert.equal(m.revealKeyId,'abc');assert.equal(m.type,'unschedule');return {id:'ok'}}}}
 await assert.rejects(b.cancelPlan(client,'987654321@g.us','test'))
 await b.cancelPlan(client,chat,'test')
 await assert.rejects(b.cancelPlan(client,chat,'test'))
 assert.equal(rows()[0].text,'Agendamento cancelado')
})
test('citação de mídia, autor de Status e cópia HD',t=>{
 const b=setup(t)
 const send=(id,message)=>b.receive({key:{remoteJid:chat,id,participant:'5511999999999@s.whatsapp.net'},timestampSeconds:Math.floor(Date.now()/1000),message})
 const quote=(id,remoteJid)=>send(id,{extendedTextMessage:{text:'resposta',contextInfo:{remoteJid,stanzaId:'original',participant:'5511888888888@s.whatsapp.net',quotedMessage:{imageMessage:{jpegThumbnail:Buffer.from([1,2])}}}}})
 quote('one',chat);quote('two','status@broadcast')
 send('hd',{associatedChildMessage:{message:{videoMessage:{}}},messageContextInfo:{messageAssociation:{associationType:5,parentMessageKey:{id:'video'}}}})
 const rows=b.read(chat).messages
 assert.equal(rows.length,2)
 assert.ok(rows.find(x=>x.id==='one').quote.thumb)
 assert.doesNotMatch(rows.find(x=>x.id==='two').quote.author,/Você/)
})
