import {test} from 'node:test'
import assert from 'node:assert/strict'
import {groupPanel} from './group-panel.mjs'
test('selo alterna sem alterar a etiqueta e preserva estado após recusa',async()=>{
 const to='123456789@g.us',jid='5511111111111@s.whatsapp.net'
 let stored={label:'Atual',badge:false},fail=false
 const client={getCredentials:()=>({meJid:jid}),group:{queryGroupMetadata:async()=>({jid:to,participants:[{jid,admin:'admin'}]})},message:{send:async(_,msg)=>{
   assert.equal(msg.protocolMessage.memberLabel.label,'Atual')
   return {ack:{error:fail}}
 }}}
 const box={commands:()=>[],ownTag:()=>stored,saveOwnTag:(_,v)=>stored=v}
 const set=badge=>groupPanel(client,box,{to,action:'badge',badge,value:'Anterior',confirmed:true},()=>client)
 assert.equal((await set(true)).ownTag.badge,true)
 assert.equal((await set(false)).ownTag.badge,false)
 fail=true
 await assert.rejects(set(true))
 assert.equal(stored.badge,false)
})
