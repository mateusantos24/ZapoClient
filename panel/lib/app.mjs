import {sdkVersion} from './release.mjs'
import {updateInfo} from './updater.mjs'
import {inspectOrigin} from '../plugins/isbot.mjs'
import {displaySticker} from './display-sticker.mjs'
import {createHash} from 'node:crypto'
import {interactive} from './interactive.mjs'
import {privateAction} from './private.mjs'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { addMember, suggestions } from './commands.mjs'
import {contactList,sendAttachment,prepareAttachment} from './attachments.mjs'
import {messageAction} from './message-action.mjs'
import {textOptions} from './compose.mjs'
import {contactAction} from './contact-panel.mjs'
import {newChat} from './new-chat.mjs'
import {channels} from './channels.mjs'
import {ownProfile,profilePhotoRevision,registerPickerContacts} from './own-profile.mjs'
import {panelTools} from './panel-tools.mjs'
import {communityChat,groupNotice,groupPanel,recentMembership,verifyGroupSend} from './group-panel.mjs'
import { allowed } from './mailbox.mjs'

export function payload({mode,literalCommand=false,title='',body,footer='',label='',value=''}) {
  if (![title,body,footer,label,value].every((x,i)=>typeof x==='string' && (i===1&&mode==='text'?[...x].length<=65536:x.length<=4096)) || !body.trim()) throw Error('Mensagem inválida')
  if(mode==='text'){
    if(/^\s*\/whisper(?:\s|$)/i.test(body)&&literalCommand!==true)throw Error()
    return body
  }
  if(mode==='list'){
    const rows=value.split('\n').map((line,n)=>{
      const [title,id,description]=line.split('|').map(x=>x.trim())
      if(!title||title.length>80)throw Error()
      return {title,rowId:id||String(n+1),description}
    })
    if(!label.trim()||rows.length>10||new Set(rows.map(r=>r.rowId)).size!==rows.length)throw Error()
    return {listMessage:{title,description:body,buttonText:label,listType:1,footerText:footer,sections:[{title:'Opções',rows}]}}
  }
  if(!['copy','reply'].includes(mode)||!label.trim()||!value.trim()) throw Error('Preencha o botão')
  const copy=mode==='copy'
  return {interactiveMessage:{
    ...(title && {header:{title,hasMediaAttachment:false}}),
    body:{text:copy?body+'\n\n'+value:body},
    ...(footer && {footer:{text:footer}}),
    nativeFlowMessage:{messageVersion:1,buttons:[{
      name:copy?'cta_copy':'quick_reply',
      buttonParamsJson:JSON.stringify({display_text:label,[copy?'copy_code':'id']:value})
    }]}
  }}
}

function stickerInfo(bytes){
 const buf=Buffer.from(bytes)
 for(let offset=12;offset+8<=buf.length;){
   const n=buf.readUInt32LE(offset+4)
   if(offset+8+n>buf.length)break
   if(buf.toString('ascii',offset,offset+4)==='EXIF'&&n<=131072){
     try{
       const raw=buf.toString('utf8',offset+8,offset+8+n)
       const data=JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1))
       const clean=v=>typeof v==='string'?v.trim().slice(0,120):''
       return Buffer.from(JSON.stringify({pack:clean(data['sticker-pack-name']),author:clean(data['sticker-pack-publisher'])})).toString('base64')
     }catch{break}
   }
   offset+=8+n+n%2
 }
 return ''
}
export async function iniciar(source,port=37841,defaultBox,pool){
  const defaultCurrent=typeof source==='function'?source:()=>source
  const submissions=new Map()
  const keys=new Map(), routes=new Map()
  function page(id){
    const options=pool?.list()??[{id:'principal'}]
    if(!options.some(o=>o.id===id))return null
    const route=pool?pool.get(id):{current:defaultCurrent,box:defaultBox}
    if(!keys.has(id))keys.set(id,randomUUID())
    const key=keys.get(id)
    routes.set(key,{...route,sessionId:id})
    return renderWeb().replace('__KEY__',key).replace('__LIVE__',String(!!route.current())).replace('__SESSIONS__',JSON.stringify({id,options}).replaceAll('<','\\u003c'))
  }
  const web=file=>readFileSync(new URL('../web/'+file,import.meta.url),'utf8')
  const renderWeb=()=>web('index.html')
    .replaceAll('__ZAPO_LOGO__','data:image/svg+xml;base64,'+Buffer.from(web('zapo.svg')).toString('base64'))
    .replace('/*APPEARANCE*/',()=>';\n'+web('components/appearance.js')+'\n;\n')
    .replace('/*PAIR*/',()=>web('components/pair.js')+'\n;\n'+web('components/release.js')+'\n;\n')
    .replace('/*OWN_PROFILE*/',()=>['phone-lib','phone-field','own-profile'].map(name=>web('components/'+name+'.js')).join('\n;\n'))
    .replace('/*GROUP_EDITORS*/',()=>web('components/group-editors.js'))
    .replace('/*CHANNELS*/',()=>web('components/channels.js'))
    .replace('/*STORIES*/',()=>web('components/stories.js'))
    .replace('/*NEW_CHAT*/',()=>web('components/new-chat.js'))
    .replace('/*LINK_TOOLS*/',()=>web('components/links.js'))
    .replace('/*MAIN_CSS*/',()=>web('css/main.css')+['pixelify-sans','silkscreen'].map(name=>{
      const bytes=readFileSync(new URL('../web/'+name+'-latin-400-normal.woff2',import.meta.url))
      return '@font-face{font-family:'+name+';font-display:swap;src:url(data:font/woff2;base64,'+bytes.toString('base64')+') format("woff2")}'
    }).join(''))
    .replace(/<!--(ATTACHMENTS|COMPOSER|CONTACT_PANEL|GROUP_PANEL)-->/g,(_,key)=>
      web('components/'+key.toLowerCase().replace('_','-')+'.html'))
  const server=createServer(async(req,res)=>{
    const site=pool?.site
    const host=site?.host||'127.0.0.1:'+server.address().port
    const origin=site?.origin||'http://'+host
    const finish=(code,msg)=>{res.writeHead(code,{'Content-Type':code===200&&req.method==='GET'?'text/html; charset=utf-8':'text/plain; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src 'self' data:; img-src data: blob: https://*.whatsapp.net; media-src blob: https://*.whatsapp.net; frame-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"});res.end(msg)}
    if(req.headers.host!==host&&req.headers.host!=='localhost:'+server.address().port)return finish(403,'Host inválido')
    if(req.method==='GET'&&['/emoji.woff2','/emoji.json','/emoji-labels.json'].includes(req.url)){
      const font=req.url==='/emoji.woff2'
      const file=font?'@fontsource/noto-color-emoji/files/noto-color-emoji-emoji-400-normal.woff2':'emojibase-data/pt/'+(req.url==='/emoji.json'?'data':'messages')+'.json'
      try{
        const bytes=readFileSync(new URL('../../node_modules/'+file,import.meta.url))
        res.writeHead(200,{'Content-Type':font?'font/woff2':'application/json','Cache-Control':'private,max-age=86400'})
        return res.end(bytes)
      }catch{return finish(404,'Recurso indisponível')}
    }
    const expectedOrigin=site?.secure?origin:'http://'+req.headers.host
    if(req.method==='GET' && (req.url==='/'||req.url.startsWith('/?'))){
      const id=new URLSearchParams(req.url.slice(2)).get('session')??pool?.list()?.[0]?.id??'principal'
      try{const body=page(id);return body?finish(200,body):finish(404,'Sessão desconhecida')}
      catch{return finish(503,'Sessão indisponível')}
    }
    const route=routes.get(req.headers['x-client'])
    if(req.method!=='POST'||!['/app-version','/chatstate','/pair-status','/pair-phone','/reconnect','/local-command','/ping','/channels','/stories','/anti-deleted','/cleanup','/deleted','/new-chat','/panel-tools','/respond','/contact-action','/inspect','/edit-history','/original','/message-info','/attachment','/contacts','/favorites','/message-action','/group','/send','/gallery','/sync','/commands','/add','/members','/private','/media','/play','/updates','/chat-action'].includes(req.url)||req.headers.origin!==expectedOrigin||!route)return finish(403,'Acesso negado')
    const {current,box}=route
    let client,submission,scheduleAt
    let to,msg,options,editId,plain,reply
    try{
      let raw=''
      req.setEncoding('utf8')
      for await(const chunk of req){raw+=chunk;if(raw.length>(req.url==='/attachment'?89600000:['/stories','/channels'].includes(req.url)?34100000:['/new-chat','/group','/panel-tools','/cleanup'].includes(req.url)?1450000:req.url==='/send'?450000:32000))return finish(413,'Mensagem grande demais')}
      const data=JSON.parse(raw)
      if(req.url==='/app-version'&&data?.profiles===true&&pool?.profiles)return finish(200,JSON.stringify(pool.profiles(data.photos===true)))
      if(req.url==='/app-version'&&data?.sessions===true&&pool?.manageSessions)return finish(200,JSON.stringify(await pool.manageSessions(data)))
      if(req.url==='/app-version')return finish(200,JSON.stringify({...await updateInfo(),sdkVersion,stats:box?.stats?.()}))
      if(box?.disabledGroup?.(data?.to)&&['/send','/attachment','/respond','/chatstate','/add','/message-action'].includes(req.url)&&!(req.url==='/message-action'&&data.action==='mine'))return finish(403,box.disabledGroup(data.to))
      if(box?.restricted?.(data?.to)&&(['/send','/attachment','/respond','/message-action','/chatstate'].includes(req.url)||(req.url==='/sync'&&data.older)))
        return finish(403,'Conversa restrita. Use o celular principal para enviar e receber mensagens.')
      if(route.api && ['/chatstate','/pair-status','/pair-phone','/reconnect','/local-command','/ping'].includes(req.url))return finish(200,JSON.stringify(await route.api(req.url,data)))
      if(req.url==='/cleanup'){
        try{return finish(200,JSON.stringify(await box.cleanup(data,box,current)))}
        catch{return finish(200,JSON.stringify({error:'busy'}))}
      }
      if(req.url==='/anti-deleted'){
        try{return finish(200,JSON.stringify(box.antiDeleted.manage(data)))}
        catch{return finish(400,'Configuração inválida ou indisponível.')}
      }
      if(req.url==='/deleted'){
        const version=box.antiDeleted?.revision
        if(allowed(data.to)&&typeof data.id==='string')try{
          const session=current()
          const result=await box.deletedContent(data.to,data.id,(id,sound)=>{
            if(current()!==session||box.restricted?.(data.to))throw Error()
            return box.play(box.antiDeleted?.allows('sticker',Date.now())?session:null,data.to,id,sound)
          })
          if(current()===session&&version===box.antiDeleted?.revision)return finish(200,JSON.stringify(result))
        }catch{}
        return finish(404,'Indisponível')
      }
      client=current()
      if(!client&&['/channels','/send','/attachment','/respond','/contact-action','/message-action','/new-chat','/contacts'].includes(req.url))
        return finish(409,'Sessão offline. Apenas o histórico local está disponível.')
      if(['/attachment','/send','/respond'].includes(req.url)&&allowed(data.to)&&data.to.endsWith('@g.us')){
        const member=await verifyGroupSend(client,data.to,box)
        if(groupNotice(client,data.to))return finish(403,groupNotice(client,data.to))
        if(member===false)return finish(403,'Esta sessão não participa do grupo. O histórico continua disponível.')
        if(member===null||current()!==client)return finish(409,'Não foi possível verificar a participação. Envio cancelado.')
      }
      if(req.url==='/channels'){
        try{return finish(200,JSON.stringify(await channels(client,data,current,box.stories)))}
        catch{return finish(409,'Canal indisponível')}
      }
      if(req.url==='/stories'){
        try{return finish(200,JSON.stringify(await box.stories.handle(client,box,data,current)))}
        catch{return finish(409,'Status indisponível')}
      }
      if(req.url==='/updates'){
        if(!box?.subscribe||data.revision!==box.revision)return finish(200,'changed')
        const cleanup=()=>{clearTimeout(timer);off()}
        const timer=setTimeout(()=>{cleanup();finish(200,'wait')},15000)
        const off=box.subscribe(()=>{cleanup();if(!res.destroyed)finish(200,'changed')})
        res.once('close',cleanup)
        return
      }
      if(req.url==='/gallery'){
        if(!Array.isArray(data.pages)||data.pages.length>4||
          data.pages.some(p=>typeof p?.to!=='string'||!allowed(p.to)))return finish(400,'Consulta inválida')
        const pages=data.pages.map(({to,before})=>{
          const {messages,nextBefore}=box.read(to,Number(before)||undefined)
          const items=messages.filter(m=>!m.system&&!m.privateNote&&!m.reaction&&!m.photo?.once&&
            !m.text?.startsWith('①')&&(m.photo||/https?:\/\//i.test(m.text)))
          return {to,items,nextBefore}
        })
        return finish(200,JSON.stringify(pages))
      }
      if(req.url==='/sync' && data.older===true){
        const jid=data.to
        if(!allowed(jid)||box.membership?.(client,jid)===false)return finish(403,'Conversa indisponível')
        if(!client?.message?.requestHistorySync)return finish(409,'Histórico indisponível')
        try{
          const first=box.oldestStored(jid)
          if(!first?.id||!first.ts)return finish(404,'Sem mensagem de referência')
          const recent=box.historyRequests??=new Map()
          if(Date.now()-(recent.get(jid)||0)<30000)return finish(429,'Aguarde 30 segundos')
          recent.set(jid,Date.now())
          await client.message.requestHistorySync({chatJid:jid,oldestMsgId:first.id,
            oldestMsgFromMe:!!first.mine,oldestMsgTimestampMs:first.ts,count:50})
          return finish(202,JSON.stringify({requested:true}))
        }catch{return finish(503,'Falha ao solicitar histórico')}
      }
      if(req.url==='/sync'){
        try{
          const result=box.read(data.to,Number(data.before)||undefined,data.storyPhotos===true)
          for(const chat of result.chats)if(chat.to.endsWith('@g.us')){
            const info=box.communityIndex?.get(chat.to)
            chat.community=info&&!box.disabledGroup?.(chat.to)&&!box.disabledGroup?.(info.parent)?info:null
          }
          result.profileRevision=profilePhotoRevision(client)
          if(client&&data.to&&!box.restricted?.(data.to))void box.lookupBusiness?.(client,result.chats.find(x=>x.to===data.to))
          if(client&&data.to?.endsWith?.('@g.us')&&!box.disabledGroup?.(data.to)&&!box.restricted?.(data.to)&&result.chats.some(c=>c.to===data.to)){
            const checked=box.checkedGroups??=new Map()
            if(checked.get(data.to)!==client){
              checked.set(data.to,client)
              void verifyGroupSend(client,data.to,box).then(()=>box.invalidate()).catch(()=>{})
            }
          }
          const member=recentMembership(client,data.to)??box.membership?.(client,data.to)
          if(client&&member!==false&&result.chats.some(c=>c.to===data.to))void box.watchPresence?.(data.to)
          return finish(200,JSON.stringify({live:!!client,communityChat:communityChat(client,data.to)||!!box.communityIndex?.get(data.to)?.announcement,groupNotice:box.disabledGroup?.(data.to)||groupNotice(client,data.to),groupSync:box.groupSync,historyProgress:box.historyProgress,restricted:!!box.restricted?.(data.to),member,accounts:pool?.list(),...result}))
        }
        catch{return finish(503,'Histórico indisponível')}
      }
      if(req.url==='/inspect'){
        try{return finish(200,JSON.stringify(inspectOrigin(client,box,data.to,data.id)))}
        catch{return finish(404,'Mensagem indisponível')}
      }
      if(req.url==='/edit-history'){
        if(!allowed(data.to)||typeof data.id!=='string')return finish(400,'Mensagem inválida')
        try{return finish(200,JSON.stringify(box.editHistory(data.to,data.id)))}
        catch{return finish(404,'Mensagem indisponível')}
      }
      if(req.url==='/original'){
        try{
          const {text,ts}=box.target(data.to,data.id)
          return finish(200,JSON.stringify({text,ts}))
        }catch{
          let excerpt
          try{excerpt=box.quotedText(data.to,data.reply)}catch{}
          return finish(200,JSON.stringify({excerpt}))
        }
      }
      if(req.url==='/message-info'){
        try{
          const people=box.messageInfo(data.to,data.id)
          for(const p of people)p.avatar=box.avatar?.(p.id)||(p.pn&&box.avatar?.(p.pn+'@s.whatsapp.net'))
          return finish(200,JSON.stringify(people))
        }catch{return finish(403,'Dados indisponíveis para esta mensagem.')}
      }
      if(req.url==='/commands')return finish(200,JSON.stringify(suggestions(box?.commands?.()||[])))
      if(req.url==='/play'){
        if(!allowed(data.to)||typeof data.id!=='string'||!data.id)return finish(400,'Mídia inválida')
        try{
          const {mime,bytes}=await box.play(client,data.to,data.id,data.sound===true)
          const body=mime==='image/webp'?await displaySticker(bytes,data.preview===true?224:data.thumbnail===true?112:512):bytes
          if(mime==='image/webp'&&data.info)res.setHeader('X-Sticker-Info',stickerInfo(bytes))
          res.writeHead(200,{'Content-Type':mime,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'})
          return res.end(body)
        }catch(e){
          if(/^(Figurinha de [\d.]+ bytes\.|Figurinha inválida|Fila de figurinhas)/.test(e.message))return finish(410,e.message)
          return finish(410,e.message==='offline'?'Sem cópia local. Conecte o Zapo.':e.message==='size'?'Mídia acima do limite.':'Mídia indisponível ou expirada.')
        }
      }
      if(req.url==='/favorites'){
        const {action,hash,to,id}=data
        if(action==='packs')return finish(200,JSON.stringify(box.packs.list()))
        if(action==='previewPack'){
          if(!allowed(to)||!id||box.restricted?.(to))throw Error()
          const content=await box.openMedia(client,to,id,false)
          if(!content.pack||current()!==client)throw Error()
          return finish(200,JSON.stringify(box.packs.preview(content.bytes,content.pack)))
        }
        if(['savePack','removePack','getPack'].includes(action)&&/^[a-f0-9]{64}$/.test(hash)){
          const method={savePack:'save',removePack:'remove',getPack:'get'}[action]
          return finish(200,JSON.stringify(box.packs[method](hash)))
        }
        if(action==='add'){
          if(!allowed(to)||!id)throw Error()
          const {mime,bytes}=await box.play(client,to,id)
          if(mime!=='image/webp'||bytes.length>1000000)throw Error()
          const hash=createHash('sha256').update(bytes)
          let audio=null
          if(data.sound===true){
            const track=await box.play(client,to,id,true)
            if(!track.mime.startsWith('audio/')||!track.bytes.length||track.bytes.length>4194304)throw Error()
            audio=track.bytes
            if(track.mime!=='audio/ogg')audio=(await prepareAttachment({kind:'audio',bytes:Buffer.from(audio).toString('base64')})).media
            hash.update(audio)
          }
          box.favorites(hash.digest('hex'),bytes,audio)
        }else if(action==='remove'&&hash)box.favorites(hash)
        else if(action==='get'&&hash)return finish(200,JSON.stringify({bytes:Buffer.from(box.favorite(hash).data).toString('base64')}))
        return finish(200,JSON.stringify(box.favorites()))
      }
      if(!client)return finish(409,'Zapo desconectado')
      if(req.url==='/new-chat'){
        try{return finish(200,JSON.stringify(await newChat(client,box,data,current)))}
        catch(e){return finish(409,e.publicMessage||'Operação sem confirmação. Confira o WhatsApp antes de repetir.')}
      }
      if(req.url==='/panel-tools'&&data.action==='ownProfile'){
        try{return finish(200,JSON.stringify(await ownProfile(client,box,current,route.sessionId,data.section,data)))}
        catch(e){return finish(409,e.publicMessage||'Operação não confirmada. Atualize o perfil antes de tentar novamente.')}
      }
      if(req.url==='/panel-tools'){
        try{return finish(200,JSON.stringify(await panelTools(client,box,data,current,route.sessionId)))}
        catch(e){return finish(409,e.publicMessage||'Operação não confirmada. Confira a conexão, o link e as permissões.')}
      }
      if(req.url==='/respond'){
        if(!allowed(data.to)||box.membership?.(client,data.to)===false)return finish(403,'Conversa indisponível')
        try{await box.respond(client,data.to,data.id,data.choices);return finish(200,'{}')}
        catch{return finish(409,'Resposta indisponível')}
      }
      if(req.url==='/contact-action'){
        try{return finish(200,JSON.stringify(await contactAction(client,box,current,data)))}
        catch{return finish(409,'Operação não confirmada.')}
      }
      if(req.url==='/contacts'){
        const people=contactList(client,box)
        if(data.picker&&client)registerPickerContacts(client,people)
        return finish(200,JSON.stringify(people))
      }
      if(req.url==='/attachment'){
        if(!allowed(data.to)||box.membership?.(client,data.to)===false)return finish(403,'Conversa indisponível')
        if(data.checkOnly===true)return finish(200,JSON.stringify({online:!!client}))
        try{return finish(200,JSON.stringify(await sendAttachment(client,box,data,current,payload)))}
        catch{return finish(409,'Envio não confirmado. Confira o formato, o tamanho e a conexão antes de repetir.')}
      }
      if(req.url==='/message-action'){
        if(data.action==='cancelPlan'&&allowed(data.to)&&typeof data.id==='string'){
          try{await box.cancelPlan(client,data.to,data.id);return finish(200,'{}')}catch{return finish(409,'Cancelamento sem confirmação.')}
        }
        try{return finish(200,JSON.stringify(await messageAction(client,box,data,current)))}
        catch{return finish(409,'Operação não confirmada. Confira a mensagem e as permissões desta sessão.')}
      }
      if(req.url==='/group'){
        try{return finish(200,JSON.stringify(await groupPanel(client,box,data,current)))}
        catch(e){return finish(409,e.publicMessage||'O Zapo não confirmou a operação. Confira a participação, as permissões e a conexão.')}
      }
      if(['/send','/add'].includes(req.url)&&box?.membership?.(client,data.to)===false)
        return finish(403,'Você não participa deste grupo nesta sessão.')
      if(req.url==='/media'){
        if(!allowed(data.to)||typeof data.id!=='string'||typeof data.once!=='boolean')return finish(400,'Pedido inválido')
        try{
          const content=await box.openMedia(client,data.to,data.id,data.once)
          if(content.bytes){
            res.writeHead(200,{'Content-Type':content.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
            return res.end(Buffer.from(content.bytes))
          }
          return finish(200,JSON.stringify(content))
        }
        catch(e){return e.retryable?finish(503,'Falha ao carregar. Tente novamente.'):finish(410,'Conteúdo indisponível ou expirado.')}
      }
      if(req.url==='/members'||req.url==='/private'){
        try{return finish(200,JSON.stringify(await privateAction(client,data,req.url==='/private',box?.lookup)))}
        catch{return finish(400,'Confira os participantes e a conexão do grupo.')}
      }
      if(req.url==='/chat-action'){
        if(data.action==='seen'){
          try{box.markSeen(data.to,data.at);return finish(200,'OK')}
          catch{return finish(400,'Conversa inválida.')}
        }
        try{
          const started=Date.now()
          const results=await box.apply(current,box,data)
          if(['clear','delete'].includes(data.action)){
            for(const row of results)if(row.ok)box.markSeen(row.jid,started)
          }
          return finish(200,JSON.stringify(results))
        }
        catch{return finish(409,'Seleção inválida, ocupada ou indisponível. Atualize a lista.')}
      }
      if(req.url==='/add'){
        if(!box?.checkAdmin||!box.commands().length)return finish(403,'Comando indisponível')
        try{return finish(...await addMember(client,data.to,data.phone,box.checkAdmin))}
        catch{return finish(502,'Adição não confirmada. Confira o grupo antes de tentar novamente.')}
      }
      to=data.to
      if(!allowed(to))throw Error()
      msg=payload(data)
      if(typeof msg==='string'){
        plain=msg
        if(data.scheduleAt!==undefined){
          scheduleAt=data.scheduleAt
          const delay=scheduleAt-Math.floor(Date.now()/1000)
          if(!Number.isSafeInteger(scheduleAt)||delay<600||delay>1209600||!data.requestId||data.edit||data.reply||data.mentions?.length||/@(?:all|todos)/i.test(plain))
            return finish(400,'Programe texto simples, sem respostas ou menções, entre 10 minutos e 14 dias.')
        }
        if(data.requestId!==undefined){
          if(typeof data.requestId!=='string'||!/^[a-f0-9-]{36}$/i.test(data.requestId))return finish(400,'Identificador inválido')
          submission=JSON.stringify([route.sessionId,to,data.requestId])
        }
        editId=data.edit
        const prepared=await textOptions(client,box,data,current)
        msg=prepared.msg;options=prepared.options
        if(data.reply&&!editId){
          const item=box.target(to,data.reply)
          const me=client.getCredentials?.()
          const participant=item.key.fromMe?(me?.meLid||me?.meJid)?.replace(/:\d+(?=@)/,''):item.key.participant||to
          if(!participant||participant.endsWith('@g.us'))throw Error()
          options.quote={id:item.key.id,remoteJid:to,participant,message:item.raw}
          reply={id:item.key.id,participant,text:item.text.slice(0,260)}
        }
      }
    }catch(e){
      if(e.message==='caption-expired')return finish(400,'O prazo de 15 minutos para editar a legenda terminou.')
      if(e.message==='caption-missing')return finish(400,'O PC não tem a referência original dessa mídia. Tente editar pelo celular. A legenda não foi alterada.')
      if(e.message==='caption-invalid')return finish(400,'Confira o texto e se esta mídia permite editar a legenda.')
      return finish(400,'Confira o número ou ID do grupo e os campos da mensagem.')
    }
    try{
      if(current()!==client)throw Error()
      // One draft can be submitted twice while the first HTTP response is in flight.
      if(submission){
        const now=Date.now()
        for(const [key,item] of submissions)if(item.expires<=now)submissions.delete(key)
        const existing=submissions.get(submission)
        if(existing)return finish(existing.ok?200:409,existing.ok?'Enviado pelo Zapo.':'Envio já solicitado. Confira a conversa antes de repetir.')
        if(submissions.size>=4096)return finish(429,'Aguarde antes de enviar novamente.')
        submissions.set(submission,{expires:now+120000,ok:false})
      }
      if(scheduleAt){
        const sent=await client.message.send(to,plain,{scheduleAt,maxAttempts:1})
        if(!sent?.id||sent.schedule?.scheduleAt!==scheduleAt||sent.ack?.error)throw Error()
        if(submissions.has(submission))submissions.get(submission).ok=true
        box?.markSchedule?.(to,sent.id,scheduleAt,sent.schedule.revealKeyId,plain)
        box?.record(to,sent.id,true,'🕒 Mensagem programada para '+new Date(scheduleAt*1000).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})+' (Brasília)',Date.now())
        return finish(200,'Mensagem programada.')
      }
      // A repeated command can trigger side effects on another bot after a lost ACK.
      if(!editId&&typeof plain==='string'&&/^[.!/#$?][^\s]/u.test(plain.trimStart()))options={...options,maxAttempts:1}
      const sent=options&&Object.keys(options).length?await client.message.send(to,msg,options):await client.message.send(to,msg)
      if(sent===false||editId&&(!sent||sent.ack?.error))throw Error()
      if(submission&&submissions.has(submission))submissions.get(submission).ok=true
      if(editId){box.edited(to,editId,plain);return finish(200,'Edição enviada.')}
      const id=sent?.key?.id||sent?.id||sent?.messageId
      box?.record(to,id||randomUUID(),true,plain??(msg.listMessage?.description||msg.interactiveMessage.body.text),Date.now(),undefined,interactive(msg),undefined,reply)
      finish(200,'Enviado pelo Zapo.')}
    catch(e){
      finish(409,'Envio não confirmado. Confira a conexão e as permissões da conversa.')}
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve))
  return server
}

