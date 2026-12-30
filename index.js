import {banner,ready,sessionLog} from './bot/terminal.js'
import {iniciar} from './panel/lib/app.mjs'
import {readFileSync,existsSync} from 'node:fs'
import {createSession} from './bot/client.js'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const demo=process.argv.includes('--demo')
const config=JSON.parse(readFileSync(existsSync('bot/local.json')?'bot/local.json':'bot/bot.json','utf8'))
banner(config.name,demo)
const log=sessionLog()
const port=demo?37843:config.port
const sessions=new Map()
function notify(id){const s=sessions.get(id);if(s)log(s.state)}
for(const item of config.sessions){
 if(!demo&&!item.enabled)continue
 if(sessions.has(item.id))throw Error('Sessão duplicada')
 const s=await createSession(config,item,notify,'store',demo)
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
if(!sessions.size)throw Error('Ative uma sessão em bot/bot.json')
const pool={get:id=>sessions.get(id),list:()=>Array.from(sessions.values(),s=>({id:s.state.id,label:s.state.label,online:!!s.current()}))}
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
