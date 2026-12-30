import {banner,ready,sessionLog} from './bot/terminal.js'
import {createServer} from 'node:http'
import {readFileSync,existsSync} from 'node:fs'
import {createSession} from './bot/client.js'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const demo=process.argv.includes('--demo')
const config=JSON.parse(readFileSync(existsSync('bot/local.json')?'bot/local.json':'bot/bot.json','utf8'))
banner(config.name,demo)
const log=sessionLog()
const port=demo?37843:config.port
let host='127.0.0.1:'+port
const clients=new Set(),sessions=new Map()
function notify(id){
 const session=sessions.get(id)
 if(session&&!demo)log(session.state)
 for(const c of clients)c.write('data: '+id+'\n\n')}
for(const item of config.sessions){
 if(!demo&&!item.enabled)continue
 if(sessions.has(item.id))throw Error('Sessão duplicada')
 const s=createSession(config,item,notify,'store',demo)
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
const token=crypto.randomUUID()
const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css'}
const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 res.setHeader('X-Content-Type-Options','nosniff')
 const json=(v,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(v))}
 if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host||req.headers['sec-fetch-site']==='cross-site')return json({},403)
 if(req.method==='GET'&&Object.hasOwn(files,req.url)){
   const file=files[req.url]
   res.setHeader('Content-Type',({'html':'text/html','css':'text/css','js':'text/javascript'})[file.split('.')[1]]+'; charset=utf-8')
   return res.end(readFileSync('web/'+file,'utf8').replace('__TOKEN__',token))
 }
 if(req.method==='GET'&&req.url==='/events'){
   res.writeHead(200,{'Content-Type':'text/event-stream'})
   res.write('retry: 2000\n\n')
   clients.add(res);res.on('close',()=>clients.delete(res));return
 }
 if(req.method!=='POST'||req.headers['x-panel']!==token)return json({},403)
 try{
   let raw=''
   req.setEncoding('utf8')
   for await(const part of req){raw+=part;if(raw.length>24000)return json({},413)}
   const {id,chat,text,ms}=JSON.parse(raw)
   if(req.url==='/sessions')return json({name:config.name,demo,items:[...sessions.values()].map(({state:{id,label}})=>({id,label}))})
   const s=sessions.get(id)
   if(!s)return json({},404)
   if(req.url==='/read')return json(s.read(chat))
   if(req.url==='/ping')return json({})
   if(req.url==='/connect'){await s.reconnect();return json({})}
   if(req.url==='/send'&&typeof text==='string')return json({reply:await s.submit(chat,text,ms)})
   json({},404)
 }catch(e){json({error:/^(Comando|Confira|Sessão|Envio)/.test(e.message)?e.message:'Operação sem confirmação. Confira a conexão.'},400)}
})
let retry=demo
server.on('error',err=>{
 if(err.code!=='EADDRINUSE')throw err
 if(retry){
   retry=false
   console.log('Porta '+port+' ocupada. Procurando uma porta livre para a demonstração…')
   server.listen(0,'127.0.0.1')
   return
 }
 console.error('Porta '+port+' ocupada. Confira se o painel já está aberto ou altere a porta em bot/bot.json.')
 process.exitCode=1
})
server.once('listening',()=>{
 host='127.0.0.1:'+server.address().port
 ready(host,sessions.size)
 for(const s of sessions.values()){log(s.state);s.start()}
})
server.listen(port,'127.0.0.1')
async function stop(){
 server.close()
 for(const c of clients)c.end()
 await Promise.allSettled([...sessions.values()].map(s=>s.close()))
 process.exit()
}
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
