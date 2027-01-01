import test from 'node:test'
import assert from 'node:assert/strict'
import {createSession} from './client.js'
import {WaClient,proto} from 'zapo-js'
import {createSqliteStore} from '@zapo-js/store-sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const chat='123456@g.us'
test('comandos locais e isolamento',async()=>{
 const make=(id,commands)=>createSession({commands},{id},()=>{},'',true)
 const a=await make('principal',true),b=await make('segundo',false)
 a.add(chat,'/p')
 assert.match((await a.api('/local-command',{text:'/p',ms:12})).reply,/12 ms/)
 assert.match((await b.api('/local-command',{text:'/menu'})).reply,/desativados/)
 assert.equal(a.box.read(chat).messages.length,1)
 assert.equal(b.box.read(chat).messages.length,0)
 await a.close();await b.close()
})
test('QR, número e histórico do SDK',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'zapo-test-'))
 const make=()=>createSession({commands:true},{id:'teste'},()=>{},dir)
 let client
 t.mock.method(WaClient.prototype,'connect',async function(){client=this})
 const a=await make()
 await a.start()
 assert.equal(client,undefined)
 assert.equal((await a.api('/pair-status',{})).linking,true)
 await a.api('/reconnect',{pair:true})
 client.emit('auth_qr',{qr:'teste',ttlMs:30000})
 await new Promise(r=>setTimeout(r,300))
 assert.equal((await a.api('/pair-status',{})).qr,undefined)
 assert.equal(a.state.qr,undefined)
 assert.match((await a.api('/pair-status',{showQR:true})).qr,/^data:image/)
 let refused=true
 t.mock.method(client.auth,'requestPairingCode',async phone=>{assert.equal(phone,'5511999999999');if(refused){refused=false;throw Error('companion hello iq failed (400: bad-request)')}return 'ABCD1234'})
 assert.ok((await a.api('/pair-phone',{phone:'123'})).error)
 assert.match((await a.api('/pair-phone',{phone:'5511999999999'})).error,/400/)
 assert.equal((await a.api('/pair-phone',{phone:'+55 11 99999-9999'})).code,'ABCD1234')
 const requestCode=()=>a.api('/pair-phone',{phone:'5511999999999'})
 for(let i=2;i<10;i++)assert.equal((await requestCode()).code,'ABCD1234')
 const limited=await requestCode()
 assert.ok(limited.retryAfterMs>0&&limited.retryAfterMs<=60000)
 const later=Date.now()+61000
 const clock=t.mock.method(Date,'now',()=>later)
 try{
   await client.emit('auth_qr',{qr:'renovado',ttlMs:30000})
   assert.equal((await requestCode()).code,'ABCD1234')
 }finally{clock.mock.restore()}
 client.emit('auth_paired',{})
 assert.equal(a.state.qr,undefined)
 t.mock.method(client.group,'queryAllGroups',async()=>[])
 client.emit('connection',{status:'open'})
 assert.equal(a.state.status,'Conectada')
 assert.equal(a.box.groupSync,'loading')
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(a.box.groupSync,'ready')
 t.mock.method(client.profile,'getProfilePicture',async()=>null)
 const presence=t.mock.method(client.presence,'send',async()=>{})
 const sent=t.mock.method(client.presence,'sendChatstate',async()=>{})
 for(const mode of ['text','audio','paused','invalid'])await a.api('/chatstate',{to:chat,mode})
 await a.api('/chatstate',{to:'status@broadcast',mode:'text'})
 assert.equal(presence.mock.callCount(),0)
 assert.deepEqual(sent.mock.calls.map(c=>c.arguments),[
   [chat,{state:'composing'}],[chat,{state:'composing',media:'audio'}],[chat,{state:'paused'}]
 ])
 const watched=t.mock.method(client.presence,'subscribe',async()=>{})
 await a.box.watchPresence(chat)
 await a.box.watchPresence(chat)
 assert.equal(watched.mock.callCount(),1)
 a.box.rememberSubject(chat,'Equipe')
 const activity=()=>a.box.read(chat).chats.find(c=>c.to===chat).activity
 const event={chatJid:chat,participantJid:'55555@lid',state:'composing'}
 client.emit('chatstate',event)
 assert.equal(activity()[0].audio,false)
 client.emit('chatstate',{...event,media:'audio'})
 assert.equal(activity()[0].audio,true)
 client.emit('chatstate',{...event,state:'paused'})
 assert.equal(activity(),null)
 client.emit('connection',{status:'close'})
 client.emit('connection',{status:'open'})
 await a.box.watchPresence(chat)
 assert.equal(watched.mock.callCount(),2)
 const store=createSqliteStore({path:join(dir,'teste/state.sqlite'),driver:'node'}).stores.messages('teste')
 for(const [type,field] of [[5,'historySyncNotification'],[6,'appStateSyncKeyShare'],[9,'initialSecurityNotificationSettingSync'],[17,'peerDataOperationRequestResponseMessage']]){
   const id='sync-'+type,message={protocolMessage:{type,[field]:{}}}
   a.box.receive({key:{id,remoteJid:chat,fromMe:true},message})
   assert.ok(!a.box.read(chat).messages.some(m=>m.id===id))
   await store.upsert({id,threadJid:chat,fromMe:true,timestampMs:Date.now(),messageBytes:proto.Message.encode(message).finish()})
 }
 for(let i=1;i<=85;i++)await store.upsert({id:String(i),threadJid:chat,fromMe:false,timestampMs:Date.now()-100000+i,messageBytes:proto.Message.encode({conversation:'Teste'}).finish()})
 await store.destroy()
 client.emit('connection',{status:'close',code:403,isLogout:false})
 assert.equal(a.current(),null)
 client.emit('connection',{status:'close',code:401,isLogout:true})
 assert.equal((await a.api('/pair-status',{})).linking,true)
 await a.close()
 const b=await make()
 const history=await b.api('/pair-status',{history:true})
 assert.deepEqual(history.events.slice(0,2).map(e=>[e.code,e.logout]),[[401,true],[403,false]])
 const page=b.box.read(chat)
 assert.equal(page.messages[0].text,'Teste')
 assert.equal(page.messages.length,80)
 assert.equal(b.box.read(chat,page.nextBefore).messages.length,5)
 await b.close()
 rmSync(dir,{recursive:true,force:true})
})

test('falha em contato não bloqueia o avatar do grupo nem repete a consulta',async()=>{
 const {groupPhotos}=await import('../panel/plugins/groups.mjs')
 const calls=[],images=new Map(),updates=[]
 const profile={async getProfilePicture(id){
   calls.push(id)
   if(id.endsWith('@lid'))throw Object.assign(Error(),{statusCode:404})
   return {id:'photo'}
 }}
 const photos=groupPhotos(':memory:',{load:id=>images.get(id),save:(id,data)=>images.set(id,data)},()=>({profile}),async()=>Buffer.from('photo'),0,()=>updates.push(images.size))
 try{
   const ids=['123456@lid',chat]
   await photos.scan(ids)
   await photos.scan(ids)
   assert.deepEqual(calls,ids)
   assert.deepEqual(updates,[1])
   assert.ok(images.has(chat))
 }finally{photos.close()}
})

test('status de grupo e contatos, prazo, publicação e reação',async()=>{
 const s=await createSession({},{id:'demo'},()=>{},'',true)
 const box=s.box,peer=s.current(),j='status@broadcast',a='123456@lid'
 try{
   const calls=[]
   peer.message.send=async(...args)=>{calls.push(args);return {id:'g'}}
   peer.status={send:async d=>{calls.push(d);return {messageId:'s'}}}
   box.contacts=()=>[{jid:'55123456789@s.whatsapp.net'}]
   const api=d=>box.stories.handle(peer,box,d,s.current)
   const post={action:'post',text:'Oi',confirmed:true}
   await api({...post,j:chat})
   assert.equal(calls[0][1].groupStatusMessageV2.message.extendedTextMessage.text,'Oi')
   await assert.rejects(api({...post,j,people:[]}))
   await api({...post,j,people:['55123456789']})
   assert.equal(calls[1].statusSetting,'allowlist')
   const e={key:{remoteJid:j,participant:a,id:'incoming'},message:{conversation:'Teste'}}
   box.receive(e);box.receive(e)
   box.receive({...e,key:{...e.key,id:'old'},timestampSeconds:1})
   assert.equal(box.read().stories.length,3)
   assert.equal((await api({j,k:'incoming',action:'view'})).text,'Teste')
   await api({j,k:'incoming',action:'react',emoji:'💚'})
   assert.deepEqual(calls[2].recipients,[a])
   assert.equal(calls[2].statusSetting,'allowlist')
   assert.equal(calls[2].content.reactionMessage.text,'💚')
   assert.deepEqual(calls[2].content.reactionMessage.key,{remoteJid:j,id:'incoming',fromMe:false,participant:a})
   const removed=await api({j,k:'incoming',action:'react',emoji:''})
   assert.equal(removed.emoji,'')
   assert.equal(calls[3].options.additionalAttributes.edit,'7')
   assert.equal(calls[3].content.reactionMessage.key.id,'incoming')
   assert.ok(calls[3].content.reactionMessage.senderTimestampMs>calls[2].content.reactionMessage.senderTimestampMs)
   assert.equal(calls[3].content.reactionMessage.text,'')
   assert.deepEqual(calls[3].recipients,[a])
   await assert.rejects(api({action:'delete',j,k:'incoming',confirmed:true}))
   peer.status.revokeStatus=async d=>{calls.push(d);return {id:'rev'}}
   await api({action:'delete',j,k:'s',confirmed:true})
   assert.deepEqual(calls[4].recipients,calls[1].recipients)
   await assert.rejects(api({j,k:'s',action:'view'}))
   peer.status.send=async()=>{throw Object.assign(Error('error 400'),{name:'MessagePublishNackError'})}
   assert.equal((await api({...post,j,people:['55123456789']})).code,400)
   const activity=()=>box.read().stories.find(x=>x.k==='g').activity
   const seen={action:'seen',j:chat,k:'g'}
   await api(seen);await api(seen)
   box.receipt({status:'read',chatJid:chat,participantJid:a,messageIds:['g']})
   const react=text=>box.receive({key:{remoteJid:chat,id:'re',participant:a},message:{reactionMessage:{key:{remoteJid:chat,id:'g'},text}}})
   react('💚');react('💚')
   assert.equal(activity().length,2)
   assert.equal(activity().find(x=>x.a===a).emoji,'💚')
   react('')
   assert.equal(activity().filter(x=>x.emoji).length,0)
   assert.equal(activity().find(x=>x.a==='self').name,'Você')
 }finally{await s.close()}
})

test('perfil Android e pareamento automático por sessão',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'zapo-config-'))
 const config=JSON.parse((await import('node:fs')).readFileSync(new URL('./bot.json',import.meta.url),'utf8'))
 const {resolveClientDevice,resolveClientTimeouts}=await import('./clientOptions.js')
 assert.deepEqual(resolveClientDevice(config.client,'principal'),{})
 assert.equal(resolveClientDevice(config.client,'segundo').deviceBrowser,'android tablet')
 assert.deepEqual(resolveClientDevice(config.client,'terceiro'),{})
 const profile=config.client.sessions.principal
 Object.assign(profile,{pairingCode:'5511999999999',pairingCustomCode:'ABCD-1234',iqTimeoutMs:12345})
 assert.equal(resolveClientTimeouts(config.client,'principal').iqTimeoutMs,12345)
 let sdk
 t.mock.method(WaClient.prototype,'connect',async function(){sdk=this})
 const s=await createSession(config,{id:'principal'},()=>{},dir)
 try{
   await s.start()
   const request=t.mock.method(sdk.auth,'requestPairingCode',async()=> 'ABCD1234')
   sdk.emit('auth_qr',{qr:'teste',ttlMs:30000})
   for(let i=0;i<50&&!(await s.api('/pair-status',{})).autoCode;i++)await new Promise(r=>setTimeout(r,20))
   assert.deepEqual(request.mock.calls[0].arguments,['5511999999999',true,'ABCD1234'])
   assert.equal((await s.api('/pair-status',{})).autoCode,'ABCD1234')
   sdk.emit('auth_paired',{})
   assert.equal((await s.api('/pair-status',{})).autoCode,undefined)
 }finally{await s.close();rmSync(dir,{recursive:true,force:true})}
})

test('visualização de status usa o autor armazenado, respeita a privacidade e evita duplicatas',async()=>{
 const s=await createSession({},{id:'demo'},()=>{},'',true)
 try{
   const client=s.current(),j='status@broadcast',a='123456@lid',calls=[]
   const seen=k=>s.box.stories.handle(client,s.box,{action:'seen',j,k},s.current)
   const add=(id,fromMe=false)=>s.box.receive({key:{remoteJid:j,participant:a,id,fromMe},message:{conversation:'Teste'}})
   client.message.sendReceipt=async(...args)=>calls.push(args)
   client.privacy={getPrivacySettings:async()=>({readReceipts:'none'})}
   add('one');add('mine',true)
   assert.equal((await seen('one')).reason,'disabled')
   assert.equal((await seen('mine')).sent,false)
   assert.equal(calls.length,0)
   client.privacy.getPrivacySettings=async()=>({readReceipts:'all'})
   await Promise.all([seen('one'),seen('one')]);await seen('one')
   assert.equal(calls.length,1)
   assert.equal(calls[0][0],j);assert.equal(calls[0][1],'one')
   assert.equal(calls[0][2].participant,a);assert.equal(calls[0][2].type,'read')
   await assert.rejects(seen('missing'))
 }finally{await s.close()}
})

test('modo oculto bloqueia recibos inclusive durante a consulta de privacidade',async()=>{
 const s=await createSession({},{id:'demo'},()=>{},'',true)
 try{
   const client=s.current(),j='status@broadcast',k='hidden-status'
   const api=(action,hidden)=>s.box.stories.handle(client,s.box,{action,j,k,hidden},s.current)
   s.box.receive({key:{remoteJid:j,id:k,participant:'123456@lid'},message:{conversation:'Teste'}})
   let sent=0
   client.message.sendReceipt=async()=>sent++
   client.privacy={getPrivacySettings:async()=>({readReceipts:'all'})}
   assert.equal((await api('viewMode')).hidden,false)
   await assert.rejects(api('setViewMode','false'))
   await api('setViewMode',true)
   assert.equal((await api('viewMode')).hidden,true)
   assert.deepEqual(await s.box.stories.handle(client,s.box,{j,k,action:'react',emoji:'💚'},s.current),{confirmHidden:true})
   assert.equal((await api('seen')).reason,'hidden')
   await api('setViewMode',false)
   const pending=api('seen')
   await api('setViewMode',true)
   assert.equal((await pending).reason,'hidden')
   assert.equal(sent,0)
   await api('setViewMode',false)
   assert.equal(sent,0)
   await api('seen')
   assert.equal(sent,1)
 }finally{await s.close()}
})

test('status pessoal separa curtida de respostas privadas com citação',async()=>{
 const s=await createSession({},{id:'demo'},()=>{},'',true)
 try{
   const client=s.current(),j='status@broadcast',k='clip',a='123456@lid',pv=[],likes=[]
   client.message.send=async(to,msg)=>{pv.push({to,msg});return {id:'pv'+pv.length}}
   client.status={send:async msg=>{likes.push(msg);return {messageId:'like'}}}
   const api=data=>s.box.stories.handle(client,s.box,{j,k,...data},s.current)
   s.box.receive({key:{remoteJid:j,id:k,participant:a},message:{videoMessage:{seconds:10,jpegThumbnail:Buffer.from('thumb'),mimetype:'video/mp4'}}})
   await api({action:'react',emoji:'💚'})
   await assert.rejects(api({action:'react',emoji:'🔥'}))
   for(const text of ['🔥','Oi']){
     await api({action:'reply',text,to:'999999@lid'})
     const {to,msg}=pv.at(-1),ctx=msg.extendedTextMessage.contextInfo
     assert.equal(to,a)
     assert.equal(msg.extendedTextMessage.text,text)
     assert.equal(ctx.stanzaId,k)
     assert.equal(ctx.remoteJid,j)
     assert.equal(ctx.participant,a)
     assert.equal(ctx.quotedMessage.videoMessage.seconds,10)
   }
   assert.equal(likes.length,1)
   const messages=s.box.read(a).messages
   const sent=messages.find(x=>x.id==='pv2')
   assert.equal(sent.text,'Oi')
   assert.equal(sent.quote.status,true)
   assert.equal(sent.quote.text,'Vídeo (0:10)')
   assert.ok(sent.quote.thumb.startsWith('data:image/jpeg'))
   assert.equal(s.box.read().stories.find(x=>x.k===k).activity[0].emoji,'💚')
   await api({action:'setViewMode',hidden:true})
   assert.equal((await api({action:'reply',text:'Oi'})).confirmHidden,true)
   assert.equal(pv.length,2)
 }finally{await s.close()}
})

test('isbot distingue histórico e dispositivo observado',async()=>{
 const {inspectOrigin,observeIsbotMessage}=await import('../panel/plugins/isbot.mjs')
 const s=await createSession({commands:true},{id:'demo'},()=>{},'',true)
 try{
  const client=s.current(),id='3EB0432F9E48732D76C5C3'
  const e={key:{remoteJid:chat,id,participant:'123456789@lid',fromMe:false,senderDevice:4},message:{conversation:'Oi'},offline:false}
  s.box.receive(e)
  const history=inspectOrigin(client,s.box,chat,id)
  assert.match(history.platform,/WhatsApp Web/)
  assert.equal(history.bot,'Inconclusivo')
  observeIsbotMessage(client,e)
  assert.equal(inspectOrigin(client,s.box,chat,id).device,4)
  for(const text of ['/isbot','/botcheck']){
   assert.match((await s.api('/local-command',{text,to:chat,id})).reply,/Vinculado · 4/)
   assert.match((await s.api('/local-command',{text})).reply,/Responda/)
  }
 }finally{await s.close()}
})
