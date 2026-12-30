import test from 'node:test'
import assert from 'node:assert/strict'
import {createSession} from './client.js'
import {WaClient} from 'zapo-js'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

test('comandos só no painel, sessões separadas',async()=>{
 const make=(id,commands)=>createSession({commands:true},{id,commands},()=>{},'',true)
 const a=make('principal'),b=make('segundo',false),chat='123456@lid'
 a.receive({key:{remoteJid:chat,id:'a'},message:{conversation:'/p'}})
 assert.match(await a.submit(chat,'/menu'),/ping/)
 assert.match(await a.submit(chat,'/p',12),/12 ms/)
 assert.equal(a.read(chat).messages.length,1)
 assert.equal(b.read(chat).messages.length,0)
 await assert.rejects(b.submit(chat,'/p',1))
 await b.submit(chat,'Olá')
 assert.equal(b.read(chat).messages[0].body,'Olá')
 await a.close();await b.close()
})
test('SDK com transporte simulado, QR e histórico após reinício',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'zapo-test-'))
 const make=()=>createSession({commands:true},{id:'teste'},()=>{},dir)
 let client
 t.mock.method(WaClient.prototype,'connect',async function(){client=this})
 const a=make(),chat='123456@lid'
 await a.start()
 client.emit('auth_qr',{qr:'teste',ttlMs:30000})
 await new Promise(r=>setTimeout(r,300))
 assert.match(a.state.qr,/^data:image/)
 client.emit('auth_paired',{})
 assert.equal(a.state.status,'Pareada')
 assert.equal(a.state.qr,undefined)
 client.emit('connection',{status:'open'})
 assert.equal(a.state.status,'Conectada')
 assert.equal(a.state.qr,undefined)
 client.emit('message',{key:{remoteJid:chat,id:'id'},message:{conversation:'Teste'}})
 await a.close()
 const b=make()
 assert.equal(b.read(chat).messages[0].body,'Teste')
 await b.close()
 rmSync(dir,{recursive:true,force:true})
})
