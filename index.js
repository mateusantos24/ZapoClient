import {banner,ready,sessionLog} from './bot/terminal.js'
import {iniciar} from './panel/lib/app.mjs'
import {readFileSync,existsSync,writeFileSync,renameSync} from 'node:fs'
import {createSession} from './bot/client.js'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const demo=process.argv.includes('--demo')
import {startUpdates} from './panel/lib/updater.mjs'
import {join} from 'node:path'
const configDir=process.env.ZAPO_CONFIG_DIR||'bot'
const config=JSON.parse(readFileSync(join(configDir,existsSync(join(configDir,'local.json'))?'local.json':'bot.json'),'utf8'))
banner(config.name,demo)
const log=sessionLog()
const port=demo?37843:config.port
const sessionLimit=10
const sessions=new Map()
function notify(id){const s=sessions.get(id);if(s)log(s.state)}
async function loadSession(item){
 if(sessions.size>=sessionLimit)throw Error('Limite de sessões')
 if(sessions.has(item.id))throw Error('Sessão duplicada')
 const s=await createSession(config,item,notify,process.env.ZAPO_DESKTOP_STORE||'store',demo)
 s.setDuplicateCheck(phone=>[...sessions.values()].find(peer=>peer!==s&&peer.current()?.getCredentials?.()?.meJid?.split(/[:@]/)[0]===phone)?.state.label)
 sessions.set(item.id,s)
 if(demo){
   const group='120000000001@g.us'
   s.title(group,'Equipe '+s.state.label)
   s.add(group,'Bom dia! Como está o painel?',false,'Lia')
   s.add(group,'Tudo pronto para testar.',true)
   s.add(group,'Experimente /menu ou /p no campo abaixo.',false,'Caio')
   s.title('100001@lid','Ana Lima');s.add('100001@lid','Vamos testar a outra sessão?')
   s.add(group,'Os comandos ficam só no painel.',false,'Lia')
 }
}
for(const item of config.sessions){
 if(!demo&&!item.enabled)continue
 if(sessions.size>=sessionLimit)break
 await loadSession(item)
}
if(!sessions.size)throw Error('Ative uma sessão em bot/bot.json')
let pending=Promise.resolve()
function manageSessions(data){
 const run=pending.then(()=>updateSessions(data))
 pending=run.catch(()=>{})
 return run
}
async function updateSessions(data){
 const file=join(configDir,'local.json')
 if(demo)return {demo:true,rows:[]}
 const raw=JSON.parse(readFileSync(existsSync(file)?file:join(configDir,'bot.json'),'utf8'))
 if(data.change){
   const {id,enabled,label}=data.change
   if(typeof id!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/.test(id)||Object.hasOwn(Object.prototype,id)||typeof enabled!=='boolean')throw Error()
   const slot=raw.sessions.find(x=>x.id===id)
   if(enabled&& !slot?.enabled&&raw.sessions.filter(x=>x.enabled).length>=sessionLimit)throw Error()
   if(data.change.remove===true){
     if(!slot||enabled||slot.enabled||sessions.has(id)||data.change.confirmed!==true||id==='principal')throw Error()
     raw.sessions.splice(raw.sessions.indexOf(slot),1)
   }else if(slot)slot.enabled=enabled
   else{
     if(!enabled||typeof label!=='string'||!label.trim()||label.length>32||raw.sessions.length>=sessionLimit||raw.sessions.some(x=>x.label?.trim().toLowerCase()===label.trim().toLowerCase()))throw Error()
     raw.sessions.push({id,label:label.trim(),enabled:true,commands:false})
   }
   if(!raw.sessions.some(x=>x.enabled))throw Error('Mantenha uma sessão ativa')
   const tmp=file+'.'+crypto.randomUUID()+'.tmp'
   writeFileSync(tmp,JSON.stringify(raw,null,2)+'\n',{mode:0o600,flag:'wx'})
   renameSync(tmp,file)
   if(enabled&&!sessions.has(id)){
     await loadSession(raw.sessions.find(x=>x.id===id))
     const session=sessions.get(id)
     log(session.state)
     session.start().catch(()=>console.warn('Falha ao iniciar sessão',id))
   }
 }
 return {limit:sessionLimit,rows:raw.sessions.map(({id,label,enabled})=>({id,label,enabled,loaded:sessions.has(id),online:!!sessions.get(id)?.current()}))}
}
const pool={manageSessions,profiles:photos=>Array.from(sessions.values(),s=>({
 id:s.state.id,label:s.state.label,online:!!s.current(),
 name:photos?s.current()?.getCredentials?.()?.meDisplayName||s.current()?.getCredentials?.()?.pushName||"":undefined,
 avatar:photos?s.box.ownPhotoIds().map(jid=>s.box.avatar(jid)).find(Boolean)||null:undefined
})),get:id=>sessions.get(id),list:()=>Array.from(sessions.values(),s=>({id:s.state.id,label:s.state.label,online:!!s.current()}))}
let server
try{server=await iniciar(null,port,null,pool)}catch(e){
 if(e.code!=='EADDRINUSE')throw e
 if(!demo){console.error('Porta ocupada. Confira o painel aberto ou altere bot/bot.json.');process.exit(1)}
 server=await iniciar(null,0,null,pool)
}
ready('127.0.0.1:'+server.address().port,sessions.size)
for(const s of sessions.values()){log(s.state);s.start()}
async function stop(){
 server.close()

 await Promise.allSettled([...sessions.values()].map(s=>s.close()))
 process.exit()
}
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
if(process.argv.includes('--desktop')){
 process.stdin.once('end',stop)
 process.stdin.resume()
 startUpdates()
 console.log('ZAPO_READY '+server.address().port)
}
