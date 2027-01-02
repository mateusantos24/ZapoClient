import test from 'node:test'
import assert from 'node:assert/strict'
import {mailbox} from './mailbox.mjs'
test('avisos do grupo reconhecem telefone e LID sem confundir finais iguais',()=>{
 const box=mailbox(':memory:',null,':memory:')
 try{
   const groupJid='123456789@g.us'
   box.setOwn({meJid:'5512345678907:2@s.whatsapp.net',meLid:'12345678@lid',meDisplayName:'Teste'})
   for(const authorJid of ['12345678:3@lid','5512345678907@s.whatsapp.net','5599999999907@s.whatsapp.net']){
     box.groupEvent({action:'ephemeral',groupJid,authorJid,rawNode:{attrs:{id:authorJid}}})
   }
   box.updateOwnIdentity('Atual','@teste')
   const {messages}=box.read(groupJid)
   assert.equal(messages.length,3)
   assert.equal(messages.filter(x=>x.text==='Você (Atual · @teste) alterou as mensagens temporárias').length,2)
 }finally{box.close()}
})

test('avisos, reações e desativação da comunidade',()=>{
 const box=mailbox(':memory:',null,':memory:')
 try{
   const groupJid='123456789@g.us'
   const key={remoteJid:groupJid,participant:'12345678@lid'}
   box.addon({key:{...key,id:'r'},kind:'reaction',targetMessageId:'a',decrypted:{reaction:{text:'🎀'}}})
   box.addon({key:{...key,id:'c'},kind:'comment',targetMessageId:'a',decrypted:{comment:{message:{conversation:'Olá'}}}})
   const rows=box.read(groupJid).messages
   assert.equal(rows.find(r=>r.id==='r')?.reaction?.emoji,'🎀')
   assert.equal(rows.find(r=>r.id==='c')?.text,'Olá')
   box.groupEvent({groupJid,action:'unlink',reason:'deactivate_group'})
   assert.equal(box.disabledGroup(groupJid),'')
   box.groupEvent({groupJid,action:'delete',reason:'delete_parent'})
   assert.match(box.disabledGroup(groupJid),/desativado/)
 }finally{box.close()}
})
