import test from 'node:test'
import assert from 'node:assert/strict'
import {payload} from './app.mjs'
import {prepareAttachment} from './attachments.mjs'
import {proto} from 'zapo-js'
test('texto e legenda sem truncamento',async()=>{
 const body='😀'.repeat(65536)
 assert.equal(payload({mode:'text',body}),body)
 assert.equal(proto.Message.decode(proto.Message.encode({conversation:body}).finish()).conversation,body)
 assert.throws(()=>payload({mode:'text',body:body+'a'}))
 await assert.rejects(prepareAttachment({bytes:'YQ==',kind:'document',name:'a',caption:'a'.repeat(1025)}))
})
