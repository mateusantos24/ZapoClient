import test from 'node:test'
import assert from 'node:assert/strict'
import {mailbox} from './mailbox.mjs'
import {textOptions} from './compose.mjs'
import {WaMessageDispatchCoordinator} from '../../node_modules/zapo-js/dist/client/coordinators/WaMessageDispatchCoordinator.js'
import {buildMediaMessageContent} from '../../node_modules/zapo-js/dist/client/messaging/messages.js'
const to='123456789@g.us'
function setup(t){
 const box=mailbox(':memory:',':memory:',':memory:')
 t.after(()=>box.close())
 return box
}
// Exercise the installed SDK's encoder and dispatch, stopping before transport.
const sdk=Object.assign(Object.create(WaMessageDispatchCoordinator.prototype),{
 deps:{getCurrentCredentials:()=>null,buildMessageContent:content=>buildMediaMessageContent({},content)},
 serverClock:{nowMs:Date.now},isHostedPrimary:()=>false,shouldUseGroupDirectPath:()=>false,
 publishGroupSenderKeyMessage:async(jid,envelope)=>envelope
})
for(const [captionType,field] of [['Foto','imageMessage'],['Vídeo','videoMessage'],['Documento','documentMessage']]){
 test('legenda '+captionType+' usa o ID original no SDK e mantém o arquivo',async t=>{
   const b=setup(t)
   const node={caption:'antes',directPath:'/v/test',fileName:'teste.pdf',contextInfo:{stanzaId:'quote'}}
   const key={remoteJid:to,id:'original',fromMe:true}
   b.receive({key,message:{[field]:node}})
   const {msg,options}=await textOptions(null,b,{to,body:'depois',edit:key.id,captionType},()=>null)
   const out=await sdk.sendMessage(to,msg,{...options,id:'edit',disableGroupEphemeralAutoInject:true})
   const protocol=out.message.protocolMessage
   assert.equal(protocol.type,14)
   assert.equal(protocol.key.id,key.id)
   assert.equal(protocol.editedMessage[field].caption,'depois')
   assert.equal(protocol.editedMessage[field].directPath,node.directPath)
   assert.equal(protocol.editedMessage[field].contextInfo.stanzaId,'quote')
   assert.equal(node.caption,'antes')
   assert.ok(!out.upload)
   b.edited(to,key.id,'depois')
   const row=b.read(to).messages.find(x=>x.id===key.id)
   assert.equal(row.text,'depois')
   if(field==='documentMessage')assert.equal(row.photo.caption,'depois')
   assert.deepEqual(b.editHistory(to,key.id).map(v=>v.text),['antes','depois'])
   b.receive({key:{...key,id:'edit2'},message:{protocolMessage:{...protocol,timestampMs:Date.now()+100,editedMessage:{[field]:{caption:'celular'}}}}})
   assert.equal(b.read(to).messages.find(x=>x.id===key.id).text,'celular')
 })
}
test('legenda rejeita prazo vencido, outro autor, tipo diferente e visualização única',t=>{
 const b=setup(t)
 for(const [id,fromMe,once] of [['other',false,false],['once',true,true],['valid',true,false]]){
   b.receive({key:{remoteJid:to,id,fromMe},message:{imageMessage:{caption:'a',viewOnce:once}}})
 }
 for(const id of ['other','once'])assert.throws(()=>b.captionEdit(to,id,'Foto','b'))
 assert.throws(()=>b.captionEdit(to,'valid','Vídeo','b'))
 assert.throws(()=>b.captionEdit(to,'valid','Foto','b'.repeat(1025)))
 b.record(to,'valid',true,'a',Date.now()-901000)
 assert.throws(()=>b.captionEdit(to,'valid','Foto','b'),/expired/)
})
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
test('reinício conserva referência por sessão, edição e histórico',t=>{
 const dir=mkdtempSync(join(tmpdir(),'zapo-caption-'))
 const open=()=>mailbox(':memory:',':memory:',join(dir,'cache.sqlite'))
 let b=open()
 t.after(()=>{b.close();rmSync(dir,{recursive:true,force:true})})
 b.outgoing({to,id:'photo',message:{imageMessage:{caption:'antes',directPath:'/v/test'}}})
 b.record(to,'photo',true,'antes',Date.now(),undefined,null,{type:'Foto'})
 b.record(to,'legacy',true,'antes',Date.now(),undefined,null,{type:'Foto'})
 b.close();b=open()
 assert.throws(()=>b.captionEdit(to,'legacy','Foto','nova'),/caption-missing/)
 const msg=b.captionEdit(to,'photo','Foto','nova')
 assert.equal(msg.imageMessage.directPath,'/v/test')
 b.edited(to,'photo','nova')
 b.close();b=open()
 assert.equal(b.read(to).messages.find(x=>x.id==='photo').text,'nova')
 assert.deepEqual(b.editHistory(to,'photo').map(x=>x.text),['antes','nova'])
})
