import test from 'node:test'
import assert from 'node:assert/strict'
import {mailbox} from './mailbox.mjs'
const chat='123456789@g.us'
const user=(jid,type,t)=>({tag:'user',attrs:{jid,type,t}})
const block=(message_id,...content)=>({tag:'participants',attrs:{message_id},content})
function setup(t){
 const box=mailbox(':memory:',null,':memory:')
 t.after(()=>box.close())
 box.setOwn({meLid:'111111@lid',meJid:'5511999999999@s.whatsapp.net'})
 return box
}
test('recibos agregados por mensagem, participante, dispositivo e horário',t=>{
 const box=setup(t)
 for(const id of ['a','b','envelope'])box.record(chat,id,true,'Teste')
 const event={chatJid:chat,stanzaId:'envelope',status:'delivered',rawNode:{attrs:{},content:[
   block('a',user('222222:95@lid','delivery','101'),user('222222@lid','delivery','102'),user('333333@lid','read','104'),user('111111:2@lid','read','105')),
   block('b',user('333333@lid','played','108'))]}}
 box.receipt(event);box.receipt(event)
 assert.equal(box.messageInfo(chat,'envelope').length,0)
 const people=box.messageInfo(chat,'a')
 assert.equal(people.length,2)
 assert.equal(people.find(p=>p.delivered).delivered,101000)
 assert.equal(people.find(p=>p.read).read,104000)
 assert.equal(box.messageInfo(chat,'b')[0].played,108000)
 assert.equal(box.read(chat).messages.find(m=>m.id==='a').delivery,'read')
})
test('lote anterior ao envio local, atualização e recibo próprio ignorado',t=>{
 const box=setup(t)
 const event={chatJid:chat,participantJid:'222222@lid',stanzaId:'a',messageIds:['a','b'],status:'delivered',rawNode:{attrs:{t:'100'}}}
 box.receipt(event)
 for(const id of ['a','b'])box.record(chat,id,true,'Teste')
 assert.ok(box.read(chat).messages.every(m=>m.delivery==='delivered'))
 box.receipt({...event,status:'read',fromSelfDevice:true})
 assert.equal(box.messageInfo(chat,'a')[0].read,undefined)
 box.receipt({...event,status:'read'})
 assert.equal(box.messageInfo(chat,'b')[0].read,100000)
 assert.equal(box.read(chat).messages.filter(m=>m.read).length,2)
})
