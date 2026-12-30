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
async function previewInvite(action,code,url){
 const channel=action==='channel'
 const d=toolDialog(channel?'Canal do WhatsApp':'Convite para grupo'),status=make('p','','Consultando…')
 d.append(status,pvButton('Abrir link externo',()=>confirmLink(url)))
 try{
   const info=await tool({action,code})
   if(!d.open)return
   status.textContent=info.name||'Sem nome'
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
     if(info.pending)d.append(make('p','','Pedido de entrada pendente'))
     else if(chat?.member!==true)d.append(pvButton('Entrar no grupo',async e=>{if(!confirm('Entrar em '+info.name+' com '+account+'?'))return; e.currentTarget.disabled=true;try{const r=await tool({action:'join',to:info.to,code,confirmed:true});d.append(make('p','',r.pending?'Pedido enviado':'Entrada confirmada'))}catch{d.append(make('p','','Entrada não confirmada'))}},'primaryTool'))
   }
 }catch(e){status.textContent=e.message}
}
function mentionText(c,text){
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
   const open=()=>group||channel?previewInvite(group?'invite':'channel',(group||channel)[1],raw):confirmLink(raw)
   f.append(plainMentions(c,text.slice(at,match.index)),pvButton(raw,open,'messageUrl'))
   if(group||channel||event)f.append(pvButton(group?'Ver grupo':channel?'Ver canal':'Abrir convite do evento',open,'native linkPreview'))
   at=match.index+raw.length
 }
 f.append(plainMentions(c,text.slice(at)))
 return f
}
