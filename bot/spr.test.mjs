import test from 'node:test'
import assert from 'node:assert/strict'
import {WaClient,createStore} from 'zapo-js'
import {createSprRelayPlugin} from '../lib/services/sprRelayPlugin.js'
import {sendAttachment} from '../panel/lib/attachments.mjs'

test('SPR disponível sem Chrysalis',()=>{
 const c=new WaClient({sessionId:'test',store:createStore({}),plugins:[createSprRelayPlugin()]})
 assert.equal(typeof c.sprRelay.sendPersonalizedGroup,'function')
 assert.equal(typeof c.sprRelay.prepareContent,'function')
})
test('SPR do painel valida os participantes e não usa envio público',async()=>{
 const to='123456789@g.us',me='5511999999999@s.whatsapp.net',id='5511888888888@s.whatsapp.net'
 const calls=[]
 const c={getCredentials:()=>({meJid:me}),group:{queryGroupMetadata:async()=>({jid:to,addressingMode:'pn',participants:[{jid:me},{jid:id}]})},
 message:{send:()=>assert.fail('envio comum')},sprRelay:{sendPersonalizedGroup:async input=>{calls.push(input);return {messageId:'teste',recipientCount:1}}}}
 const send=targets=>sendAttachment(c,{}, {to,kind:'spr',body:'teste',confirmed:true,targets},()=>c)
 await send([id])
 assert.deepEqual(calls[0].recipients.map(r=>r.jid),[id])
 assert.equal(calls[0].hideFallback,true)
 await assert.rejects(send([me]))
 await assert.rejects(send(['5511777777777@s.whatsapp.net']))
 assert.equal(calls.length,1)
})
