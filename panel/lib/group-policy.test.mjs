import assert from 'node:assert/strict'
import test from 'node:test'
import {groupNotice,verifyGroupSend} from './group-panel.mjs'
import {textOptions} from './compose.mjs'
const to='12000000000001@g.us',me='551100000001@s.whatsapp.net',id='111222333444@lid'
function fixture(role,defaultSubgroup=false){
 const participants=[{jid:id}]
 if(role)participants.push({jid:me,role})
 return {getCredentials:()=>({meJid:me}),group:{queryGroupMetadata:async()=>({jid:to,participants,defaultSubgroup})}}
}
test('avisos distinguem administrador, membro e participação desconhecida',async()=>{
 for(const role of ['admin','member',null]){
   const client=fixture(role,true)
   assert.equal(await verifyGroupSend(client,to),!!role)
   assert.equal(groupNotice(client,to).includes('Avisos'),role!=='admin')
 }
})
test('menção da legenda só pode ser de um participante e estar no texto',async()=>{
 const client=fixture('member')
 const validate=(body,tag=id)=>textOptions(client,null,{to,body,mentions:[tag]},()=>client)
 await validate('oi\n@111222333444')
 await assert.rejects(validate('oi'))
 await assert.rejects(validate('@999999999','999999999@lid'))
})
