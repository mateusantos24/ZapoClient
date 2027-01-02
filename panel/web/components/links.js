function toolDialog(title){
 const d=make('dialog','toolPanel'),close=pvButton('Fechar',()=>d.close())
 d.append(close,make('strong','',title))
 d.onclose=()=>d.remove()
 document.body.append(d);d.showModal()
 return d
}
function tool(data){return pvRequest('/panel-tools',data)}
function confirmLink(raw){
 let u
 try{u=new URL(raw)}catch{return}
 if(!['https:','http:'].includes(u.protocol)||u.username||u.password)return
 const d=toolDialog('Abrir site externo?')
 d.append(make('p','','Confira o domínio antes de continuar.'),make('strong','',u.host),make('p','',u.href),
   pvButton('Cancelar',()=>d.close()),pvButton('Abrir no navegador',()=>{d.close();window.open(u.href,'_blank','noopener,noreferrer')},'primaryTool'))
}
function muteButton(c){
 return pvButton('Silenciar ou reativar notificações',()=>{
   const d=toolDialog('Notificações · '+c.name),status=make('p','')
   d.append(make('p','','Mensagens desta conversa na sessão '+account),status)
   for(const [value,label] of [[8,'8 horas'],[168,'1 semana'],[-1,'Sempre'],[0,'Reativar notificações']]){
     d.append(pvButton(label,async()=>{
       const buttons=d.querySelectorAll('button')
       buttons.forEach(b=>b.disabled=true)
       try{await tool({action:'mute',to:c.to,value,confirmed:true});d.close();composerFeedback(value?'Notificações silenciadas':'Notificações reativadas')}
       catch(e){buttons.forEach(b=>b.disabled=false);status.textContent=e.message}
     }))
   }
 })
}
const invitePref='zapo.invite.'+sessions.id
function inviteChoice(code,reset=false){
 const run=mode=>{
   const raw='https://chat.whatsapp.com/'+code
   if(mode==='local')return previewInvite('invite',code,raw)
   if(mode==='web')return confirmLink('https://web.whatsapp.com/accept?code='+code)
   if(mode==='system')return confirmLink(raw)
 }
 const saved=localStorage.getItem(invitePref)
 if(!reset&&['local','web','system'].includes(saved))return run(saved)
 const d=toolDialog('Abrir convite'),remember=make('input',''),label=make('label','')
 remember.type='checkbox';label.append(remember,' Lembrar minha escolha');d.append(label)
 for(const [id,name] of [['local','ZapoClient'],['web','WhatsApp Web'],['system','Navegador · WhatsApp Beta se associado']]){
   d.append(pvButton(name,()=>{if(remember.checked)localStorage.setItem(invitePref,id);d.close();run(id)}))
 }
}
async function previewInvite(action,code,url){
 const channel=action==='channel'
 const d=toolDialog(channel?'Canal do WhatsApp':'Convite para grupo'),status=make('p','','Consultando…')
 d.append(status,pvButton('Abrir link externo',()=>confirmLink(url)))
 try{
   const info=await tool({action,code})
   if(!d.open)return
   status.textContent=info.name||'Sem nome'
   if(!channel){
     const face=make('div','avatar')
     paintAvatar(face,contacts.get(info.to)||{name:info.name||'Grupo'})
     status.before(face)
   }
   if(channel){
     if(info.count!=null)d.append(make('small','',info.count+' seguidores'))
     d.append(make('p','',info.description||''))
     if(!info.posts.length)d.append(make('p','','Nenhuma publicação disponível na prévia.'))
     for(const post of info.posts){const line=make('article','');line.append(mentionText({},post));d.append(line)}
   }else{
     d.append(make('small','',info.to),make('p','',[(info.size??'—')+' membros',(info.admins??'—')+' admins visíveis',
       info.created?'Criado em '+new Date(info.created*1000).toLocaleDateString('pt-BR'):'',
       info.approval?'Exige aprovação':'Entrada direta',info.closed?'Só admins enviam mensagens':''].filter(Boolean).join(' · ')),make('p','',info.description||''))
     const chat=contacts.get(info.to)
     if(chat)d.append(pvButton('Ver conversa',()=>{d.close();openChat(chat)}))
     function pending(){
       const line=make('p','','Pedido enviado · aguardando aprovação')
       d.append(line)
       let checkAt=Date.now()+30000
       const timer=setInterval(async()=>{
         if(d.open&&!document.hidden&&Date.now()>=checkAt){
           checkAt=Date.now()+30000
           try{
             const update=await tool({action:'invite',code})
             if(!d.open||update.to!==info.to)return
             if(update.pending===false){
               line.textContent='O pedido não está mais pendente. Confira se o grupo apareceu nas conversas.'
               checkAt=Infinity
             }
           }catch{line.textContent='Não foi possível atualizar o pedido.'}
         }
         const joined=contacts.get(info.to)
         if(!d.open||joined?.member!==true)return
         clearInterval(timer);line.textContent='Entrada confirmada'
         d.append(pvButton('Abrir grupo',()=>{d.close();openChat(joined)}))
       },2500)
       d.addEventListener('close',()=>clearInterval(timer),{once:true})
     }
     if(info.pending)pending()
     else if(chat?.member!==true)d.append(pvButton(info.approval?'Enviar pedido':'Entrar no grupo',async e=>{if(!confirm((info.approval?'Solicitar entrada em ':'Entrar em ')+info.name+' com '+account+'?'))return; e.currentTarget.disabled=true;try{const r=await tool({action:'join',to:info.to,code,confirmed:true});if(r.pending)pending();else d.append(make('p','','Entrada confirmada'))}catch{d.append(make('p','','Entrada não confirmada'))}},'primaryTool'))
   }
 }catch(e){status.textContent=e.message}
}
function mentionText(c,value){
 const text=String(value??'')
 if(!/[*_~`#>\\|]|^(?:-|\d+\.)\s/m.test(text))return linkedText(c,text)
 const result=document.createDocumentFragment()
 function inline(parent,line){
   const tags={'*':'strong','**':'strong','_':'em','__':'u','~':'s','~~':'s','||':'span'}
   const stack=[{node:parent}]
   const top=()=>stack[stack.length-1]
   let start=0
   const flush=end=>{if(end>start)top().node.append(linkedText(c,line.slice(start,end)))}
   const tokens=/https?:\/\/[^\s<>"']+|\\[\\*_~\x60#>|-]|\x60[^\x60]+\x60|\*+|_+|~+|\|\|/gi
   for(const m of line.matchAll(tokens)){
     let token=m[0],i=m.index
     if(/^https?:/i.test(token)){
       if(!top().mark||!token.endsWith(top().mark))continue
       token=top().mark;i=m.index+m[0].length-token.length
     }
     if(token.startsWith('\\')||token.startsWith('\x60')){
       flush(i)
       top().node.append(token[0]==='\\'?token.slice(1):make('code','waCode',token.slice(1,-1)))
       start=i+token.length;continue
     }
     if(token.length>3)continue
     const prev=line[i-1]||'',next=line[i+token.length]||''
     if(!next.match(/[\p{L}\p{N}]/u)&&prev&&!/\s/.test(prev)&&top().mark&&token.startsWith(top().mark)){
       flush(i)
       while(top().mark&&token.startsWith(top().mark)){
         const entry=stack.pop()
         top().node.append(entry.node)
         token=token.slice(entry.mark.length);i+=entry.mark.length
       }
       start=i
     }
     if(!token||!next||/\s/.test(next)||/[\p{L}\p{N}]/u.test(prev)||stack.length>10)continue
     const marks=token==='***'?['**','*']:token==='___'?['__','_']:[token]
     if(!tags[marks[0]])continue
     flush(i)
     for(const mark of marks){
       const node=make(token==='***'&&mark==='*'?'em':tags[mark],mark==='||'?'waSpoiler':'waFormat')
       if(mark==='||'){
         node.tabIndex=0;node.setAttribute('role','button');node.setAttribute('aria-label','Revelar texto')
         node.onclick=e=>{e.stopPropagation();node.classList.remove('waSpoiler');node.removeAttribute('role');node.removeAttribute('aria-label');node.removeAttribute('tabindex')}
         node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();node.click()}}
       }
       stack.push({mark,node})
     }
     start=i+token.length
   }
   flush(line.length)
   while(stack.length>1){
     const {mark,node}=stack.pop()
     top().node.append(mark);while(node.firstChild)top().node.append(node.firstChild)
   }
 }
 const parts=text.split(/(\x60{3}[\s\S]*?\x60{3})/g)
 parts.forEach((part,index)=>{
   if(index%2){result.append(make('code','waCode waBlock',part.slice(3,-3).replace(/^\r?\n|\r?\n$/g,'')));return}
   part.split(/\r?\n/).forEach((line,n)=>{
     if(n)result.append('\n')
     const quote=/^>\s+/.exec(line)
     let parent=result
     if(quote){
       parent=make('span','waQuote');result.append(parent)
       line=line.slice(quote[0].length)
     }
     const prefix=/^(\s*)(#{1,3}|[-*]|\d{1,4}\.)[ \t]+(?=\S)/.exec(line)
     if(prefix){
       parent.append(prefix[1])
       const mark=prefix[2]
       if(mark.startsWith('#')){
         const title=make('strong','waHeading waH'+mark.length)
         parent.append(title);parent=title
       }else parent.append(make('span','waBullet',mark.length===1?'•  ':mark+'  '))
       line=line.slice(prefix[0].length)
     }
     inline(parent,line)
   })
 })
 return result
}
function linkedText(c,text){
 if(!/https?:\/\//i.test(text))return plainMentions(c,text)
 const f=document.createDocumentFragment()
 let at=0
 for(const match of text.matchAll(/https?:\/\/[^\s<>"']+/gi)){
   const raw=match[0].replace(/[.,!?;:)\]}]+$/,'')
   let u
   try{u=new URL(raw)}catch{continue}
   if(u.username||u.password)continue
   const group=u.origin==='https://chat.whatsapp.com'&&/^\/([\w-]{20,30})\/?$/.exec(u.pathname)
   const channel=['https://whatsapp.com','https://www.whatsapp.com'].includes(u.origin)&&/^\/channel\/([\w-]{8,100})(?:\/\d+)?\/?$/.exec(u.pathname)
   const event=u.origin==='https://event.whatsapp.com'
   const open=()=>group?inviteChoice(group[1]):channel?previewInvite(group?'invite':'channel',(group||channel)[1],raw):confirmLink(raw)
   f.append(plainMentions(c,text.slice(at,match.index)),pvButton(raw,open,'messageUrl'))
   if(group||channel||event)f.append(pvButton(group?'Ver grupo':channel?'Ver canal':'Abrir convite do evento',open,'native linkPreview'))
   at=match.index+raw.length
 }
 f.append(plainMentions(c,text.slice(at)))
 return f
}
