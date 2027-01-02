import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {archivedPolls} from './archived-polls.mjs'
import {mailbox} from './mailbox.mjs'
test('enquete apagada separa votos tardios, remoções, múltipla escolha e sessões',t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec('CREATE TABLE panel_vote_events(session,chat,poll,actor,at,choices);CREATE TABLE panel_poll_state(session,chat,id,actor,at,value)')
 const get=archivedPolls(db,'s')
 const read=()=>get('chat','p',{options:['A','B'],hidden:true},50)
 assert.equal(read().before,null)
 const add=db.prepare('INSERT INTO panel_vote_events VALUES(?,?,?,?,?,?)')
 add.run('s','chat','p','pessoa',10,'["A","B"]')
 add.run('s','chat','p','pessoa',20,'["B"]')
 add.run('s','chat','p','retirou',20,'["A"]')
 add.run('s','chat','p','retirou',30,'[]')
 add.run('s','chat','p','tarde',51,'["A","B"]')
 add.run('outra','chat','p','outro',10,'["B"]')
 db.prepare('INSERT INTO panel_poll_state VALUES(?,?,?,?,?,?)').run('s','chat','p','pessoa',20,'["B"]')
 const result=read()
 assert.equal(result.before.total,1)
 assert.deepEqual(result.before.results.map(x=>x.count),[0,1])
 assert.equal(result.latest.total,2)
 assert.equal(result.latest.selections,3)
 assert.doesNotMatch(JSON.stringify(result),/pessoa|retirou/)
})
test('aviso de voto aponta para a enquete e a exclusão abre os dados',async t=>{
 const b=mailbox(':memory:',':memory:',':memory:')
 t.after(()=>b.close())
 const chat='123456789@g.us'
 const send=(id,message)=>b.receive({key:{id,remoteJid:chat,participant:'5511999999999@s.whatsapp.net'},message})
 send('poll',{pollCreationMessage:{name:'Teste',options:[{optionName:'A'},{optionName:'B'}]}})
 send('vote',{pollUpdateMessage:{pollCreationMessageKey:{id:'poll',remoteJid:chat}}})
 send('del',{protocolMessage:{type:0,key:{id:'poll',remoteJid:chat}}})
 const rows=b.read(chat).messages
 assert.equal(rows.find(x=>x.id==='vote').pollId,'poll')
 assert.equal(rows.find(x=>x.id==='del').revokedId,'poll')
 const result=await b.deletedContent(chat,'del')
 assert.equal(result.poll.question,'Teste')
 assert.equal(result.poll.before,null)
})
