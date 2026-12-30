import {WaClient,createStore,ConsoleLogger} from 'zapo-js'
import {createSqliteStore} from '@zapo-js/store-sqlite'
import {DatabaseSync} from 'node:sqlite'
import QR from 'qrcode'
import {mkdirSync} from 'node:fs'

export function createSession(config,session,notify,dir,preview=false){
 const {id,label}=session
 if(!/^[a-z0-9_-]{1,32}$/.test(id))throw Error('ID de sessão inválido')
 const folder=dir+'/'+id
 if(!preview)mkdirSync(folder,{recursive:true,mode:0o700})
 const db=new DatabaseSync(preview?':memory:':folder+'/web.sqlite')
 db.exec('CREATE TABLE IF NOT EXISTS messages(id TEXT,chat TEXT,author TEXT,body TEXT,mine INTEGER,at INTEGER,PRIMARY KEY(chat,id));CREATE INDEX IF NOT EXISTS recent ON messages(chat,at);CREATE TABLE IF NOT EXISTS titles(chat TEXT PRIMARY KEY,name TEXT)')
 const enabled=session.commands??config.commands
 const state={id,label:label||id,status:preview?'Demonstração':'Conectando',commands:enabled===true}
 const queried=new Set()
 const save=db.prepare('INSERT OR IGNORE INTO messages VALUES(?,?,?,?,?,?)')
 function add(chat,body,mine=false,author='',mid=crypto.randomUUID(),at=Date.now()){
   if(!chat||!body||!/@(g\.us|lid|s\.whatsapp\.net)$/.test(chat))return
   if(save.run(mid,chat,author,body,+mine,at).changes)notify(id)
 }
 function title(chat,name){
   if(chat&&name)db.prepare('INSERT OR REPLACE INTO titles VALUES(?,?)').run(chat,name)
 }
 function receive(e){
   const k=e.key
   if(!k?.remoteJid||!k.id)return
   const m=e.message?.ephemeralMessage?.message||e.message
   const body=m?.conversation||m?.extendedTextMessage?.text||m?.imageMessage?.caption||m?.videoMessage?.caption||
     (m?.stickerMessage?'[Figurinha]':m?.audioMessage?'[Áudio]':m?.imageMessage?'[Foto]':m?.videoMessage?'[Vídeo]':m?.documentMessage?.fileName)
   if(!k.fromMe&&!k.remoteJid.endsWith('@g.us'))title(k.remoteJid,e.pushName)
   if(client&&!e.offline&&body&&k.remoteJid.endsWith('@g.us')&&!queried.has(k.remoteJid)){
     queried.add(k.remoteJid)
     client.group.queryGroupMetadata(k.remoteJid).then(g=>{title(k.remoteJid,g.subject);notify(id)}).catch(()=>{})
   }
   add(k.remoteJid,body,!!k.fromMe,e.pushName||k.participant||'',k.id,Number(e.timestampSeconds)*1000||Date.now())
 }
 const chats=db.prepare('SELECT chat,name,body,at FROM (SELECT *,rowid AS seq,row_number() OVER(PARTITION BY chat ORDER BY at DESC,rowid DESC) AS pos FROM messages) LEFT JOIN titles USING(chat) WHERE pos=1 ORDER BY at DESC,seq DESC LIMIT 200')
 const history=db.prepare('SELECT * FROM messages WHERE chat=? ORDER BY at DESC,rowid DESC LIMIT 100')
 function read(chat){return {...state,chats:chats.all(),messages:chat?history.all(chat).reverse():[]}}
 let client,version=0
 function start(){
   if(preview||client)return
   const providers=Object.fromEntries('auth signal preKey session identity senderKey appState privacyToken messages threads contacts'.split(' ').map(k=>[k,'sqlite']))
   const store=createStore({backends:{sqlite:createSqliteStore({path:folder+'/state.sqlite',driver:'node'})},providers})
   client=new WaClient({store,sessionId:id},new ConsoleLogger('warn'))
   client.on('auth_qr',async({qr,ttlMs})=>{
     const ticket=++version
     const image=await QR.toDataURL(qr,{width:290,margin:2})
     if(ticket!==version)return
     state.qr=image;state.status='Ler QR Code';notify(id)
     setTimeout(()=>{if(ticket===version){delete state.qr;notify(id)}},ttlMs||60000).unref()
   })
   client.on('auth_paired',()=>{
     if(state.status==='Conectada')return
     version++;delete state.qr
     state.status='Pareada';notify(id)
   })
   client.on('connection',e=>{
     if(!['open','close','connecting'].includes(e.status))return
     version++;delete state.qr
     state.status={open:'Conectada',close:'Desconectada',connecting:'Conectando'}[e.status];notify(id)
   })
   client.on('message',receive)
   client.on('group',e=>{if(e.subject){title(e.groupJid,e.subject);notify(id)}})
   return connect()
 }
 async function connect(){
   try{await client.connect()}catch{state.status='Desconectada';notify(id)}
 }
 let busy=false
 async function submit(chat,text,ms){
   if(text.trimStart().startsWith('/')){
     if(!state.commands)throw Error('Comandos desativados nesta sessão.')
     if(text==='/menu')return config.name+' · Comandos do painel\n/p ou /ping   •   velocidade e memória\n/status   •   conexão desta sessão\n/menu   •   ajuda'
     if(text==='/status')return state.label+' · '+state.status
     if(['/p','/ping','/ms','/velocidade'].includes(text))return '🏓 Pong · '+config.name+' · '+state.label+'\nPainel ↔ servidor · '+Math.round(ms)+' ms\nMemória RSS · '+Math.round(process.memoryUsage().rss/1048576)+' MB\nAtivo há '+Math.floor(process.uptime())+' s'
     throw Error('Comando desconhecido. Use /menu.')
   }
   if(!/^\d{5,24}(-\d+)?@(g\.us|lid|s\.whatsapp\.net)$/.test(chat)||!text.trim()||text.length>4096)throw Error('Confira a conversa e a mensagem.')
   if(busy)throw Error('Envio em andamento.')
   if(!preview&&state.status!=='Conectada')throw Error('Sessão desconectada.')
   busy=true
   try{
     const result=preview?{}:await client.message.send(chat,text)
     add(chat,text,true,'Você',result.id||result.key?.id)
   }finally{busy=false}
 }
 return {state,read,submit,receive,title,add,start,async reconnect(){if(state.status==='Desconectada'){state.status='Conectando';notify(id);await connect()}},async close(){version++;await client?.disconnect();db.close()}}
}
