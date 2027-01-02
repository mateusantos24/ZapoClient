import { createNewsletterStatusPlugin } from '../panel/plugins/newsletterStatusPlugin.mjs'
import {inspectOrigin,observeIsbotMessage} from '../panel/plugins/isbot.mjs'
import {stickerArchive} from '../panel/plugins/anti-deleted.mjs'
import {createSprRelayPlugin} from '../lib/services/sprRelayPlugin.js'
import {statusHistory} from '../panel/lib/status-history.mjs'
import {WaClient,createStore,ConsoleLogger,proto} from 'zapo-js'
import {createSqliteStore} from '@zapo-js/store-sqlite'
import {mailbox,allowed} from '../panel/lib/mailbox.mjs'
import {avatars} from '../panel/lib/avatars.mjs'
import {groupPhotos} from '../panel/plugins/groups.mjs'
import {findGroupParticipant,groupParticipantIds,groupParticipantRole,selectedSessionGroupParticipant} from '../lib/utils/groupParticipants.js'
import {resolveClientTimeouts,resolveClientDevice,resolveClientPresence,clientVersionOptions,sessionPairingPhone} from './clientOptions.js'
import {resolveLatestWebVersion} from './waWebVersion.js'
import QR from 'qrcode'
import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'

export async function createSession(config,session,notify,dir,preview=false){
 const {id,label}=session
 const settings={markOnlineOnConnect:config.markOnlineOnConnect??true,...config.client}
 const overrides=settings.sessions?.[id]??{}
 const markOnlineOnConnect=session.markOnlineOnConnect??resolveClientPresence(settings,id).markOnlineOnConnect
 const history={enabled:true,requireFullSync:true,...settings.history,...overrides.history}
 const pairing=sessionPairingPhone(settings,session)
 if(pairing.error)throw Error(pairing.error)
 for(const key of ['enabled','requireFullSync'])if(typeof history[key]!=='boolean')throw Error('client.history.'+key+' deve ser booleano')
 const options={...resolveClientTimeouts(settings,id),...resolveClientDevice(settings,id),
   ...clientVersionOptions({...settings,...overrides},resolveLatestWebVersion),markOnlineOnConnect,
   history:{enabled:history.enabled,requireFullSync:history.enabled&&history.requireFullSync}}
 let requested=false,autoCode,autoError
 const debugPresence=process.env.ZAPO_DEBUG_PRESENCE==='1'
 function incomingActivity(event){
   if(debugPresence&&!event.offline)console.log('[Presença]',id,'recebido',event.state,event.media==='audio'?'áudio':'')
   box.chatstate(event)
 }
 if(!/^[a-z0-9_-]{1,32}$/.test(id))throw Error('ID de sessão inválido')
 const folder=dir+'/'+id
 if(!preview)mkdirSync(folder,{recursive:true,mode:0o700})
 const logPath=folder+'/connection-events.json'
 let events=[]
 if(!preview)try{
   const saved=JSON.parse(readFileSync(logPath,'utf8'))
   if(Array.isArray(saved))events=saved.filter(x=>Number.isFinite(x?.at)).slice(0,20)
 }catch{}
 function record(e){
   if(preview||closed)return
   const code=Number(e.code)
   events.unshift({at:Date.now(),status:e.status,logout:!!e.isLogout,code:Number.isInteger(code)&&code>0?code:null})
   events=events.slice(0,20)
   try{
     writeFileSync(logPath+'.tmp',JSON.stringify(events),{mode:0o600})
     renameSync(logPath+'.tmp',logPath)
   }catch{console.warn('Não foi possível salvar os registros de conexão.')}
 }
 const path=preview?':memory:':folder+'/state.sqlite'
 const sqlite=preview?null:createSqliteStore({path,driver:'node'})
 if(sqlite){
   const init=sqlite.stores.messages(id)
   try{await init.getById('init')}finally{await init.destroy()}
 }
 const archivePath=!preview?folder+'/anti-deleted.sqlite':undefined
 const archive=stickerArchive(archivePath||':memory:',id,()=>current(),{...(session.antiDeletedStorage??config.antiDeletedStorage),enabled:(session.antideleted??config.antideleted)===true})
 const box=mailbox(path,null,preview?':memory:':folder+'/media.sqlite',id,archivePath,archive)
 box.antiDeleted=archive
 const enabled=session.commands??config.commands
 const state={id,label:label||id,status:preview?'Demonstração':'Conectando',commands:enabled===true}

 let client,version=0,closed=false
 const fake={getCredentials:()=>({meJid:'12345678@s.whatsapp.net'}),group:{queryGroupMetadata:async jid=>({jid,subject:'Equipe '+state.label,participants:[{jid:'12345678@s.whatsapp.net',type:'admin'}]})},message:{send:async()=>({id:crypto.randomUUID()})}}
 if(preview){
   const channel={jid:'120000000001@newsletter',name:'Novidades · '+state.label,viewerRole:'OWNER',description:'Canal de demonstração. As ações ficam apenas na memória.',subscribersCount:3}
   const posts=[]
   const send=async(jid,text)=>{
     if(typeof text!=='string')throw Error('A demonstração aceita texto')
     posts.push({tag:'message',attrs:{server_id:String(posts.length+1),t:String(Math.floor(Date.now()/1000))},content:[{tag:'plaintext',content:proto.Message.encode({conversation:text}).finish()}]})
   }
   await send(channel.jid,'Bem-vindo ao canal de demonstração! Escreva uma atualização para experimentar o painel.')
   fake.newsletter={
     listSubscribed:async()=>[channel],fetch:async()=>channel,
     fetchMessages:async()=>({content:posts.slice(-30)}),send,
     update:async(jid,data)=>Object.assign(channel,data),
     mute:async({mute})=>{channel.mutedFollower=mute},
     fetchFollowers:async()=>({followers:[{displayName:'Ana',role:'SUBSCRIBER'},{displayName:'Lia',role:'ADMIN'}]})
   }
 }
 const current=()=>preview?fake:state.status==='Conectada'?client:null
 const pics=avatars(preview?':memory:':folder+'/avatars.sqlite')
 const groups=preview?null:groupPhotos(folder+'/avatars.sqlite',pics,current,undefined,1500,()=>{if(!closed)box.invalidate()})
 const missing=new Set(),checked=new Map()
 box.queueRequestPhoto=ids=>{
   const jid=ids.find(j=>j.endsWith('@s.whatsapp.net'))||ids[0]
   if(!jid||!allowed(jid)||missing.size>=100||checked.get(jid)>Date.now()-900000)return
   missing.add(jid)
   void drainPhotos()
 }
 box.allowTarget=(meta,target,protectedIds)=>!groupParticipantIds(findGroupParticipant(meta,target)).some(x=>protectedIds.includes(x))
 box.checkAdmin=async(client,to)=>['admin','superadmin'].includes(groupParticipantRole(selectedSessionGroupParticipant(await client.group.queryGroupMetadata(to),{client})))
 const watching=new Map()
 box.watchPresence=async jid=>{
   const peer=current()
   if(!allowed(jid)||!peer?.presence?.subscribe||Date.now()<(watching.get(jid)||0))return
   watching.set(jid,Date.now()+300000)
   if(watching.size>256)watching.delete(watching.keys().next().value)
   try{await peer.presence.subscribe(jid)}
   catch{if(debugPresence)console.warn('[Presença]',id,'falha na assinatura');if(!closed&&peer===current()&&watching.has(jid))watching.set(jid,Date.now()+60000)}
 }
 box.avatar=pics.load
 box.saveAvatar=pics.save
 box.commands=()=>state.commands?['menu','p','ping','status','isbot'].map(name=>({name,aliases:name==='isbot'?['botcheck']:[],category:'Painel',description:'Comando local',permission:'local'})):[]
 const read=box.read
  box.read=(...args)=>{
    const result=read(...args)
    const self=box.ownPhotoIds()
    result.myAvatar=self.map(jid=>pics.load(jid)).find(Boolean)||null
    for(const c of result.chats){
      c.avatar=pics.load(c.to)
      if(!c.avatar&&c.pn&&c.lid){
        const alias=c.to.endsWith('@lid')?c.pn+'@s.whatsapp.net':c.lid+'@lid'
        c.avatar=pics.load(alias)
      }
    }
    const storyMissing=[]
    if(args[2]===true){
      result.storyFaces={}
      for(const {owner} of result.stories.slice().reverse()){
        if(!allowed(owner)||Object.hasOwn(result.storyFaces,owner))continue
        const person=box.lookup(owner)
        const alias=owner.endsWith('@lid')?person?.pn&&person.pn+'@s.whatsapp.net':person?.lid&&person.lid+'@lid'
        const photo=pics.load(owner)||(alias&&pics.load(alias))
        result.storyFaces[owner]=photo||null
        if(!photo)storyMissing.push(owner)
      }
    }
    result.faces={}
    for(const m of result.messages){
      for(const {pn} of m.card?.people||[]){
        const id=pn+'@s.whatsapp.net'
        if(Object.hasOwn(result.faces,id))continue
        const lid=box.lookup(id)?.lid
        result.faces[id]=pics.load(id)||(lid&&pics.load(lid+'@lid'))||null
      }
    }
    const active=result.chats.find(c=>c.to===args[0])?.activity||[]
    for(const {senderId} of [...active.map(a=>({senderId:a.actor})),...result.messages]){
      if(!senderId||Object.hasOwn(result.faces,senderId))continue
      const person=box.lookup(senderId)
      result.faces[senderId]=pics.load(senderId)||(person?.pn&&pics.load(person.pn+'@s.whatsapp.net'))||null
    }
    for(const jid of [args[0],...storyMissing,...(!result.myAvatar?self.slice(0,1):[]),...result.chats.slice(0,24).filter(c=>!c.avatar).map(c=>c.to),...Object.keys(result.faces)]){
      if(missing.size<100&&allowed(jid)&&!(checked.get(jid)>Date.now()-900000)&&!pics.load(jid)&&!result.faces[jid])missing.add(jid)
    }
    void drainPhotos()
    return result
  }
 let draining=false
 async function drainPhotos(){
   if(draining||!groups)return
   draining=true
   try{
     while(!closed&&current()&&missing.size){
       const jid=missing.values().next().value
       missing.delete(jid)
       checked.set(jid,Date.now())
       await groups.scan([jid])
     }
   }catch{if(!closed)console.warn('[ZapoClient] Falha ao consultar o cache de avatares.')}
   finally{draining=false}
 }
 const title=box.rememberSubject
 const add=(to,text,mine=false)=>box.record(to,crypto.randomUUID(),mine,text)

 let store,linking=false,rawQr,qrUntil=0
 async function start(){
   if(preview||client)return
   const providers=Object.fromEntries('auth signal preKey session identity senderKey appState privacyToken messages threads contacts'.split(' ').map(k=>[k,'sqlite']))
   store=createStore({backends:{sqlite},providers})
   client=new WaClient({...options,plugins:[...(options.plugins||[]),createSprRelayPlugin(),createNewsletterStatusPlugin()],history:{...options.history,sink:statusHistory(box.stories)},store,sessionId:id},new ConsoleLogger('warn'))
   client.on('auth_qr',async({qr,ttlMs})=>{
     const ticket=++version
     rawQr=qr;qrUntil=Date.now()+(ttlMs||60000)
     linking=true;delete state.qr;state.status='Ler QR Code';notify(id)
     if(pairing.enabled&&!requested&&!client.getCredentials?.()?.meJid){
       requested=true
       const result=await api('/pair-phone',{phone:pairing.phone})
       if(!closed&&state.status==='Ler QR Code'){autoCode=result.code;autoError=result.error;notify(id)}
     }
     setTimeout(()=>{if(ticket===version){delete state.qr;notify(id)}},ttlMs||60000).unref()
   })
   client.on('auth_paired',()=>{
     if(state.status==='Conectada')return
     linking=false;rawQr=null;version++;delete state.qr;autoCode=autoError=undefined
     state.status='Pareada';notify(id)
   })
   client.on('connection',e=>{
     requested=false;autoCode=autoError=undefined
     if(!['open','close','connecting'].includes(e.status))return
     if(e.status==='close'&&!closed)console.warn('[ZapoClient]',id,'Conexão encerrada',{motivo:e.reason??'não informado',codigo:e.code??null,desvinculado:!!e.isLogout})
     version++;delete state.qr
     if(e.status==='open'){
       const phone=client.getCredentials?.()?.meJid?.split(/[:@]/)[0]
       const other=phone&&duplicate(phone)
       if(other){
         autoError='Número já conectado em '+other+'. Desconecte a outra sessão primeiro.'
         rawQr=null;state.status='Desconectada';notify(id)
         void client.disconnect().catch(()=>{})
         return
       }
       linking=false
     }
     if(e.status!=='connecting')record(e)
     if(e.isLogout)linking=true
     rawQr=null
     state.status={open:'Conectada',close:'Desconectada',connecting:'Conectando'}[e.status];notify(id)
   })
   for(const [event,listener] of Object.entries({business:box.businessEvent,message:box.receive,message_unavailable:box.unavailable,group:box.groupEvent,picture:e=>{box.pictureEvent(e);void groups.event(e)},receipt:box.receipt,chatstate:incomingActivity,message_send:box.outgoing,message_addon:box.addon,mex_notification:box.rsvp,history_sync_chunk:box.invalidate}))client.on(event,listener)
   client.on('debug_transport_node_in',({node})=>{
     if(node?.tag==='status')box.stories?.channelStatus?.(node)
   })
   client.on('message',e=>observeIsbotMessage(client,e))
   if(!preview)client.on('message',e=>{
     if(!box.restricted?.(e.key?.remoteJid))void archive.capture(e).catch(()=>{})
   })
   let groupRun=0,communityTimer
   client.on('group',event=>{
     if(event.offline||!['link','unlink','create','delete','deactivate'].includes(event.action))return
     clearTimeout(communityTimer)
     const run=groupRun
     communityTimer=setTimeout(()=>{
       if(!closed&&current()===client&&run===groupRun)refreshDirectory(++groupRun)
     },1200)
     communityTimer.unref()
   })
   client.on('connection',({status})=>{
     const run=++groupRun
     box.groupSync=status==='open'?'loading':undefined
     box.invalidate()
     if(status!=='open'){resetSignals();watching.clear();return box.resetActivity()}
     box.setOwn(client.getCredentials())
     Promise.resolve().then(()=>client.profile?.getOwnUsername?.()).then(user=>{
       if(!closed&&run===groupRun&&current()===client&&typeof user?.username==='string')
         box.updateOwnIdentity(undefined,user.username)
     }).catch(()=>{})
     refreshDirectory(run)
   })
   function refreshDirectory(run){
     client.group.queryAllGroups().then(list=>{
       if(closed||run!==groupRun)return
       box.communityIndex=new Map()
       for(const g of list)if(allowed(g.jid)){
         title(g.jid,g.subject)
         const parent=g.linkedParentJid||g.parentGroupJid
         if(g.isParentGroup||parent||g.defaultSubgroup)box.communityIndex.set(g.jid,{
           root:!!g.isParentGroup,parent:parent||null,announcement:!!g.defaultSubgroup
         })
       }
       box.groupSync='ready'
     }).catch(()=>{
       if(run===groupRun)box.groupSync='failed'
     }).finally(()=>{
       if(!closed&&run===groupRun)box.invalidate()
     })
   }
   try{
     const saved=await store.session(id).auth.load()
     if(closed)return
     if(!saved?.meJid){
       linking=true
       if(!pairing.enabled){state.status='Escolher entrada';notify(id);return}
     }
   }catch{state.status='Desconectada';notify(id);return}
   return connect()
 }
 async function connect(){
   try{await client.connect()}catch{state.status='Desconectada';notify(id)}
 }
 function command(text,ms,data){
     if(!state.commands)throw Error('Comandos desativados nesta sessão.')
     if(text==='/isbot'||text==='/botcheck'){
       if(!data.id)return 'Responda a uma mensagem e digite /isbot.'
       try{return inspectOrigin(current(),box,data.to,data.id).summary}
       catch{return 'A mensagem citada não está disponível nesta sessão.'}
     }
     if(text==='/menu')return config.name+' · Comandos do painel\n/p ou /ping   •   velocidade e memória\n/status   •   conexão desta sessão\n/isbot   •   dispositivo e bot da mensagem citada\n/menu   •   ajuda'
     if(text==='/status')return state.label+' · '+state.status
     if(['/p','/ping','/ms','/velocidade'].includes(text))return '🏓 Pong · '+config.name+' · '+state.label+'\nPainel ↔ servidor · '+Math.round(ms)+' ms\nMemória RSS · '+Math.round(process.memoryUsage().rss/1048576)+' MB\nAtivo há '+Math.floor(process.uptime())+' s'
     throw Error('Comando desconhecido. Use /menu.')
 }
 const signals=new Map()
 let queue=Promise.resolve(),epoch=0
 function resetSignals(){
   epoch++
   for(const timer of signals.values())clearTimeout(timer)
   signals.clear()
 }
 function signal(peer,to,mode){
   const generation=epoch
   const valid=()=>!closed&&generation===epoch&&current()===peer
   queue=queue.then(async()=>{
     if(!valid())return {ok:false}
     if(mode==='paused'){
       if(!signals.has(to))return {ok:true}
       clearTimeout(signals.get(to))
       signals.delete(to)
       try{await peer.presence.sendChatstate(to,{state:'paused'})}
       finally{if(!markOnlineOnConnect&&valid()&&!signals.size)await peer.presence.send('unavailable')}
     }else{
       if(!markOnlineOnConnect&&!signals.size)await peer.presence.send('available')
       if(!valid())return {ok:false}
       clearTimeout(signals.get(to))
       const timer=setTimeout(()=>{
         if(valid()&&signals.get(to)===timer)void signal(peer,to,'paused')
       },mode==='audio'?14000:7000)
       timer.unref()
       signals.set(to,timer)
       await peer.presence.sendChatstate(to,mode==='audio'?{state:'composing',media:'audio'}:{state:'composing'})
     }
     if(debugPresence)console.log('[Presença]',mode,'enviado ao transporte')
     return {ok:true}
   }).catch(()=>{
     console.warn('[Presença] Falha ao sinalizar atividade no WhatsApp.')
     return {ok:false}
   })
   return queue
 }
 let nextCode=0,requestingCode=false
 const codeRequests=[]
 let duplicate=()=>null
 async function api(url,data){
   if(url==='/local-command'&&data.text==='/logout-session'){
     if(preview||data.confirmId!==id||!current())return {ok:false}
     try{await client.logout();return {ok:true}}catch{return {ok:false}}
   }
   if(url==='/local-command'&&data.text==='/storage'){
     if(preview)return {reply:'Demonstração sem banco de dados.'}
     const {DatabaseSync}=await import('node:sqlite')
     const db=new DatabaseSync(path,{readOnly:true})
     try{
       const size=key=>db.prepare('PRAGMA '+key).get()[key]
       const fmt=n=>(n/1048576).toLocaleString('pt-BR',{maximumFractionDigits:2})+' MB'
       const lines=['state.sqlite · '+fmt(size('page_size')*size('page_count')),'Reutilizável · '+fmt(size('page_size')*size('freelist_count'))]
       for(const [table,label] of Object.entries({mailbox_messages:'Mensagens',mailbox_contacts:'Contatos',mailbox_threads:'Conversas',group_participants_cache:'Grupos em cache',signal_session:'Sessões Signal',signal_identity:'Identidades',sender_keys:'Chaves de remetente',sender_key_distribution:'Distribuições',signal_prekey:'Prekeys'})){
         try{lines.push(label+' · '+db.prepare('SELECT count(*) AS n FROM '+table).get().n.toLocaleString('pt-BR'))}catch{}
       }
       return {reply:lines.join('\n')}
     }finally{db.close()}
   }
   if(url==='/chatstate'){
     const {to,mode}=data
     const peer=current()
     if(!peer?.presence?.sendChatstate||!allowed(to)||!['text','audio','paused'].includes(mode))return {ok:false}
     return signal(peer,to,mode)
   }
   if(url==='/pair-status'){
     const ready=()=>!!rawQr&&Date.now()<qrUntil
     if(data?.showQR&&ready()&&!state.qr){
       const ticket=version,image=await QR.toDataURL(rawQr,{width:320,margin:3})
       if(ticket===version&&ready())state.qr=image
     }
     return {events:data.history?events:events.slice(0,1),status:state.status,linking,qrVersion:version,ready:ready(),qr:data?.showQR&&ready()?state.qr:undefined,byPhone:pairing.enabled,autoCode,autoError}
   }
   if(url==='/ping')return {}
   if(url==='/local-command'){
     try{return {reply:command(String(data.text).trim().toLowerCase(),Number(data.ms)||0,data)}}catch(e){return {reply:e.message}}
   }
   if(url==='/reconnect'){
     if(state.status==='Desconectada'||state.status==='Escolher entrada'&&data?.pair){state.status='Conectando';notify(id);void connect()}
     return {}
   }
   const phone=String(data.phone||'').replace(/[+ ()-]/g,'')
   const other=duplicate(phone)
   if(other)return {error:'Número já conectado em '+other+'. Desconecte essa sessão primeiro.'}
   if(!/^[1-9][0-9]{6,14}$/.test(phone))return {error:'Confira o número com DDI.'}
   if(!rawQr||Date.now()>=qrUntil)return {error:'Aguarde a conexão para parear.'}
   if(requestingCode)return {error:'Já estamos gerando um código.'}
   const now=Date.now()
   if(now<nextCode)return {retryAfterMs:nextCode-now,error:'Aguarde '+Math.ceil((nextCode-now)/1000)+' s antes de pedir outro código.'}
   while(codeRequests.length&&codeRequests[0]<=now-60000)codeRequests.shift()
   codeRequests.push(now)
   if(codeRequests.length===10){
     nextCode=now+60000
     codeRequests.length=0
   }
   requestingCode=true
   try{
     autoCode=autoError=undefined
     const code=phone===pairing.phone&&pairing.customCode?await client.auth.requestPairingCode(phone,true,pairing.customCode):await client.auth.requestPairingCode(phone)
     return state.status==='Ler QR Code'?{code}:{error:'Confira a sessão.'}
   }catch(err){
     if(/companion hello iq failed .*400/.test(err?.message))return {error:'WhatsApp recusou o pedido (400). Confira o país e o número ou use o QR Code.'}
     return {error:'Não foi possível gerar o código. Confira o número e a conexão.'}
   }finally{requestingCode=false}
 }
 return {state,box,api,current,title,add,start,setDuplicateCheck(fn){duplicate=fn},async close(){
   closed=true;resetSignals();version++
   await client?.disconnect()
   await store?.destroy()
   groups?.close();pics.close();box.close();archive?.close()

 }}
}
