import test from 'node:test'
import assert from 'node:assert/strict'
import {groupPanel} from '../panel/lib/group-panel.mjs'
test('pedido vincula LID, telefone e perfil sem mudar o alvo',async()=>{
 const to='123456789@g.us',id='11111111@lid',pn='5511999999999',phone=pn+'@s.whatsapp.net'
 const me={jid:'22222222@lid',isAdmin:true}
 const client={getCredentials:()=>({meLid:me.jid}),group:{
   queryGroupMetadata:async()=>({jid:to,participants:[me]}),
   queryMembershipApprovalRequests:async()=>[{jid:id,requestTime:10,requestMethod:'invite_link'}]
 }}
 const box={commands:()=>[],lookup:()=>({name:'Contato sem nome'}),requestHints:()=>new Map([[id,{name:'Joao',phone}]]),avatar:j=>j===phone?'foto':null}
 const list=()=>groupPanel(client,box,{to,action:'requests'},()=>client)
 const [r]=await list()
 assert.deepEqual([r.name,r.id,r.pn,r.avatar],['Joao',id,pn,'foto'])
 client.group.queryMembershipApprovalRequests=async()=>[{jid:id,requestorPhone:phone,requestorUsername:'teste'}]
 box.requestHints=()=>new Map()
 const [other]=await list()
 assert.deepEqual([other.name,other.pn],['teste',pn])
 me.isAdmin=false
 await assert.rejects(list)
})
