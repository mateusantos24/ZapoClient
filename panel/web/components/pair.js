async function localCommand(text){
 const target=/^\/(isbot|botcheck)$/i.test(text)?{to:current?.to,id:current?.reply?.id}:{}
 const storage=text==='/storage'
 const d=toolDialog(storage?'Armazenamento · '+account:'Rei Ayanami · '+account)
 const p=make('p','','Consultando painel…')
 p.style.whiteSpace='pre-wrap'
 d.append(p)
 try{
   const start=performance.now()
   await pvRequest('/ping',{})
   const result=await pvRequest('/local-command',{text,...target,ms:performance.now()-start})
   if(!storage)p.textContent=result.reply
   else{
     d.classList.add('storagePanel')
     const icons={'state.sqlite':'💾',Reutilizável:'♻',Mensagens:'✉',Contatos:'👤',Conversas:'💬','Grupos em cache':'👥','Sessões Signal':'🔐',Identidades:'🪪','Chaves de remetente':'🔑',Distribuições:'⇄','Prekeys':'🗝'}
     const list=make('div','storageRows')
     result.reply.split('\n').forEach((line,i)=>{
       const [label,value]=line.split(' · ')
       const row=make('div','accountRow')
       row.append(make('span','metricIcon',icons[label]||'•'),make('span','expand',label),make('b','',value||''))
       list.append(row)
     })
     p.replaceWith(list)
     d.append(pvButton('Zona de risco · Limpeza e compactação',()=>cleanupPanel(d),'cleanRisk'))
   }
 }catch{p.textContent='Painel indisponível.'}
}

function connectionLabel(event){
 if(!event)return 'Sem registro de conexão'
 const label=event.status==='open'?'Conectada':event.logout?'Dispositivo desvinculado':'Conexão encerrada'
 return label+(event.code===403?' · 403 — acesso negado':event.code?' · '+event.code:'')+' · '+new Date(event.at).toLocaleString('pt-BR')
}
async function connectionHistory(){
 const dialog=toolDialog('Últimas conexões · '+account)
 const list=make('div','')
 dialog.append(list)
 async function refresh(){
   try{
     const {events}=await pvRequest('/pair-status',{history:true})
     list.replaceChildren(...(events?.length?events:[null]).map(event=>make('p','',connectionLabel(event))))
   }catch{list.textContent='Registros locais indisponíveis.'}
 }
 await refresh()
 const timer=setInterval(()=>dialog.open?refresh():clearInterval(timer),3000)
}
function setupPairing(){
 const d=make('dialog','pairScreen'),card=make('section','pairCard')
 const brand=make('div','pairBrand','ZapoClient · '+account)
 if(sessions.options.length>1){
   const select=sessionSelect.cloneNode(true)
   select.removeAttribute('id');select.value=sessions.id
   select.onchange=()=>select.value==='*'?(select.value=sessions.id,chooseAccount()):select.value==="+"?(select.value=sessions.id,manageAccounts(true)):location.assign('./?session='+encodeURIComponent(select.value))
   brand.append(select)
 }
 const title=make('h1',''),note=make('p',''),actions=make('div','pairActions')
 const steps=make('ol',''),image=make('img',''),form=make('form','pairPhone')
 const number=make('input',''),field=profilePhoneField(number,pvButton,false)
 const send=make('button','pairPrimary','Avançar'),digits=make('div','pairDigits')
 const feedback=make('p','pairFeedback')
 feedback.setAttribute('role','status')
 image.alt='QR Code para vincular o WhatsApp'
 number.required=true
 form.append(field.wrap,send)
 card.append(brand,title,note,form,digits,steps,image,feedback,actions)
 d.append(card);document.body.append(d)
 const warning=make('p','')
 warning.hidden=true
 warning.style.color='#efa64c'
 warning.setAttribute('role','status')
 note.after(warning)
 let offline=false
 const back=pvButton('Conectar ao WhatsApp',returnToPairing,'pairLink')
 back.hidden=true;back.style.cssText='color:var(--green);font-size:13px;padding:6px'
 back.id='returnToPairing';el('local').before(back)
 function setReading(value){
   offline=value;back.hidden=!value
   const x=el('hideNetwork')
   x.title=value?'Sair do modo leitura e conectar ao WhatsApp':'Fechar aviso'
   x.setAttribute('aria-label',x.title)
   el('networkAlert').classList.toggle('reading',value)
 }
 function returnToPairing(){
   if(!offline)return false
   setReading(false)
   dismissed=reason;el('networkAlert').hidden=true
   if(!live){
     qrVersion=0;autoSeen=''
     show('choose')
     if(!d.open)d.showModal()
     actions.querySelector('button')?.focus()
   }
   return true
 }
 exitOffline=returnToPairing
 function readOffline(){
   setReading(true);generation++;d.close();image.removeAttribute('src');digits.replaceChildren()
   dismissed='';network('bot');void sync()
 }
 d.oncancel=e=>{e.preventDefault();readOffline()}
 let retryUntil=0
 function countdown(){
   const seconds=Math.ceil((retryUntil-Date.now())/1000)
   if(page!=='phone'||busy||!retryUntil)return
   send.disabled=seconds>0
   feedback.textContent=seconds>0?'10 pedidos em um minuto. Aguarde '+seconds+' s.':''
   if(seconds<=0)retryUntil=0
 }
 setInterval(countdown,500)
 let page='',busy=false,generation=0,polling=false,autoSeen='',qrVersion=0
 function show(mode,value=''){
   generation++;page=mode;warning.hidden=mode!=='choose';busy=false;send.disabled=false
   feedback.textContent='';actions.replaceChildren();steps.replaceChildren();digits.replaceChildren()
   form.hidden=mode!=='phone';digits.hidden=mode!=='code'
   image.hidden=true;image.removeAttribute('src')
   card.classList.remove('withQR')
   const action=(text,fn,primary=false)=>actions.append(pvButton(text,fn,primary?'pairPrimary':'pairLink'))
   const phone=()=>{show('phone');number.focus()}
   const qr=()=>begin('qr')
   if(mode==='choose'){
     title.textContent='Conectar ao WhatsApp'
     note.textContent='Escolha como vincular seu celular ao ZapoClient.'
     action('Usar QR Code',qr,true);action('Entrar com número de telefone ›',phone)
     action('Continuar offline · somente leitura',readOffline)
     action('Últimos registros',connectionHistory)
   }else if(mode==='phone'){
     title.textContent='Insira o número de telefone'
     countdown()
     note.textContent='Selecione o país e digite seu número com DDD.'
     action('Conectar com QR Code ›',qr)
   }else if(mode==='wait'){
     title.textContent='Preparando a conexão…';note.textContent='Aguarde o WhatsApp.'
     action('Voltar',()=>show('choose'))
   }else if(mode==='expired'){
     title.textContent='QR Code expirado';note.textContent='Gere outro quando estiver pronto para escanear.'
     action('Gerar novo QR Code',qr,true);action('Entrar com número de telefone ›',phone)
   }else{
     const scan=mode==='qr'
     title.textContent=scan?'Escaneie para entrar':'Insira o código no celular'
     note.textContent=scan?'Use o celular conectado à sua conta.':number.value?'Aguardando confirmação no celular · '+profileNumber(field.read()):'Confirme a conexão no WhatsApp.'
     if(scan){
       image.src=value;image.hidden=false;card.classList.add('withQR')
     }else{
       const chars=value.replace(/[- ]/g,'')
       for(const [i,char] of [...chars].entries()){
         if(i===4)digits.append(make('span','','–'))
         digits.append(make('b','',char))
       }
       action('Editar número',phone)
     }
     for(const line of ['Abra o WhatsApp no celular.','Em Configurações ou no menu ⋮, toque em Dispositivos conectados.','Toque em Conectar dispositivo.',scan?'Aponte a câmera para o QR Code.':'Escolha Conectar com número de telefone e digite o código acima.'])steps.append(make('li','',line))
     action(scan?'Entrar com número de telefone ›':'Conectar com QR Code ›',scan?phone:qr)
   }
 }
 async function begin(mode,address){
   if(busy)return
   if(mode==='qr')show('wait')
   const token=generation
   busy=true;send.disabled=true;feedback.textContent=address?'Gerando código…':''
   try{
     await pvRequest('/reconnect',{pair:true})
     for(let i=0;i<35&&generation===token;i++){
       const r=await pvRequest('/pair-status',{showQR:mode==='qr'})
       if(generation!==token)return
       if(r.qr){qrVersion=r.qrVersion;show('qr',r.qr);return}
       if(address&&r.ready){
         const result=await pvRequest('/pair-phone',{phone:address.split('@')[0]})
         if(generation!==token)return
         if(result.code)show('code',result.code)
         else if(result.retryAfterMs)retryUntil=Date.now()+result.retryAfterMs
         else feedback.textContent=result.error
         return
       }
       if(r.status==='Desconectada')break
       await new Promise(resolve=>setTimeout(resolve,600))
     }
     throw Error()
   }catch{
     if(generation!==token)return
     if(!address)show('choose')
     feedback.textContent='Não foi possível conectar. Tente novamente.'
   }finally{if(token===generation){busy=false;send.disabled=false;countdown()}}
 }
 form.onsubmit=e=>{
   e.preventDefault()
   if(send.disabled)return
   const address=field.read()
   if(!address?.endsWith('@s.whatsapp.net')){feedback.textContent='Confira o país e o telefone.';return}
   void begin('phone',address)
 }
 async function check(){
   if(polling||document.hidden)return
   polling=true
   try{
     const token=generation,r=await pvRequest('/pair-status',{})
     if(token!==generation)return
     if(['Conectada','Demonstração'].includes(r.status)){
       if(offline)setReading(false)
       el('networkAlert').dataset.detail=''
       if(d.open){if(r.status==='Conectada'){startConnectedBoot();void sync()}generation++;d.close();page='';number.value='';image.removeAttribute('src');digits.replaceChildren()}
       return
     }
     const last=r.events?.[0]
     const detail=r.linking?'Vincule o celular para enviar mensagens.':r.status==='Desconectada'&&last?.status==='close'?connectionLabel(last):''
     el('networkAlert').dataset.detail=detail
     warning.textContent=(last?.status==='close'?detail+' · ':'')+'Se preferir continuar offline, você poderá consultar o histórico salvo, sem enviar mensagens.'
     if(last?.status==='close'&&live){state(false);network('bot');void sync()}
     if(document.querySelector('.accountPicker[open]')||offline||(!r.linking&&!d.open))return
     if(!d.open){d.showModal();show(r.byPhone?'phone':'choose');qrVersion=0}
     if(r.autoCode&&autoSeen!==r.autoCode){autoSeen=r.autoCode;show('code',r.autoCode)}
     if(r.autoError&&page==='phone'&&!busy)feedback.textContent=r.autoError
     if(page==='qr'&&(!r.ready||r.qrVersion!==qrVersion))show('expired')
     if(page==='code'&&r.status==='Desconectada'){show('phone');feedback.textContent='Conexão encerrada. Solicite outro código.'}
   }catch{if(d.open)feedback.textContent='Painel local indisponível. Tentando reconectar…'}
   finally{polling=false}
 }
 check();setInterval(check,1800)
}
setupPairing()

function chooseAccount(){
 if(document.querySelector('.accountPicker[open]')||acting)return
 const d=make('dialog','accountPicker'),grid=make('div','profileGrid'),entries=new Map()
 d.setAttribute('aria-label','Escolher conta')
 const close=pvButton('×',()=>d.close(),'profileClose')
 close.setAttribute('aria-label','Fechar')
 const note=make('p','','Trocar de conta mantém as outras sessões abertas.')
 const customKey=id=>'zapo.avatar.'+id
 const localPhoto=make('input','')
 localPhoto.type='file';localPhoto.accept='image/jpeg,image/png,image/webp';localPhoto.hidden=true
 let editing=''
 localPhoto.onchange=async()=>{
   const file=localPhoto.files[0],id=editing
   localPhoto.value=''
   if(!file)return
   try{
     if(file.size>8388608||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error()
     const img=await createImageBitmap(file),side=Math.min(img.width,img.height)
     const canvas=make('canvas','');canvas.width=canvas.height=200
     canvas.getContext('2d').drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,200,200)
     img.close()
     localStorage.setItem(customKey(id),canvas.toDataURL('image/jpeg',0.85))
     draw([entries.get(id).row])
   }catch{alert('Escolha uma imagem JPEG, PNG ou WebP de até 8 MB.')}
 }
 function customize(id){
   const modal=toolDialog('Avatar local · '+entries.get(id).row.label)
   modal.append(make('p','','Esta imagem aparece só no seletor deste navegador. Sua foto do WhatsApp permanece igual.'),
     pvButton('Escolher imagem',()=>{editing=id;modal.close();localPhoto.click()}),
     pvButton('Usar foto do WhatsApp',()=>{localStorage.removeItem(customKey(id));modal.close();draw([entries.get(id).row])}))
 }
 d.append(close,make('h2','','Qual conta você quer usar?'),note,grid,pvButton('Gerenciar sessões',()=>manageAccounts(false),'manageProfiles'))
 d.append(localPhoto,pvButton('Editar meu perfil',()=>{d.close();openOwnProfile()},'manageProfiles'))
 function draw(rows){
   for(const row of rows){
     const active=row.id===sessions.id
     let item=entries.get(row.id)
     if(!item){
       const face=make('span','avatar'),name=make('strong','',row.label),status=make('small','')
       const card=pvButton('',()=>{
         if(active)d.close()
         else if(!acting)location.assign('./?session='+encodeURIComponent(row.id))
       },'accountCard')
       card.setAttribute('aria-current',String(active))
       const wrap=make('div',''),real=make('span','profileReal')
       const edit=pvButton('Avatar local',()=>customize(row.id),'avatarEdit')
       card.append(face,name,real,status);wrap.append(card,edit);grid.append(wrap)
       item={face,status,card,real,row};entries.set(row.id,item)
       paintAvatar(face,{name:row.label,color:['#166557','#82445f','#375e96','#81512f'][(entries.size-1)%4]})
     }
     item.row={...item.row,...row}
     item.real.textContent=item.row.name!==row.label?item.row.name||'':''
     const avatar=localStorage.getItem(customKey(row.id))||(active&&profilePhoto)||item.row.avatar||null
     if(item.photo!==avatar){
       item.photo=avatar;paintAvatar(item.face,{name:row.label,avatar,color:item.face.style.background})
     }
     item.status.textContent=(row.online?'● Conectada':'○ Offline')+(active?' · atual':'')
     item.card.classList.toggle('online',!!row.online)
   }
 }
 let busy=false,nextPhotos=0
 async function update(){
   if(busy||document.hidden||!d.open)return
   busy=true
   try{
     const photos=Date.now()>=nextPhotos
     const rows=await pvRequest('/app-version',{profiles:true,photos})
     if(!d.open)return
     if(photos)nextPhotos=Date.now()+30000
     draw(rows);showAccounts(rows)
     note.textContent='Trocar de conta mantém as outras sessões abertas.'
   }catch{note.textContent='Não foi possível atualizar as conexões. Tentando novamente…'}
   finally{busy=false}
 }
 draw(sessions.options);document.body.append(d);d.showModal()
 d.querySelector('[aria-current=true]')?.focus()
 const timer=setInterval(update,3000)
 d.onclose=()=>{clearInterval(timer);d.remove()}
 void update()
}
if(sessions.options.length>1&&!location.search&&!sessionStorage.getItem('zapo-picked')){
 sessionStorage.setItem('zapo-picked','1');chooseAccount()
}
function cleanupPanel(storage){
 const d=toolDialog('Zona de risco · '+account)
 d.classList.add('cleanupPanel')
 const form=make('div','cleanFields'),note=make('p',''),people=make('div','cleanPeople')
 const pick=(title,items)=>{
   const row=make('label','',title),select=make('select','')
   for(const [value,name] of items)select.append(new Option(name,value))
   row.append(select);form.append(row);return select
 }
 const check=(title,container=form,checked=true)=>{
   const label=make('label','cleanCheck',title),b=make('input','')
   b.type='checkbox';b.checked=checked;label.prepend(b);container.append(label);return b
 }
 const mode=pick('Ação',[['local','Limpar só neste ZapoClient'],['clear','Limpar no WhatsApp'],['delete','Apagar da lista no WhatsApp'],['compact','Compactar state.sqlite']])
 const scope=pick('Conversas',[['manual','Escolher conversas'],['pv','Privados (PV)'],['groups','Grupos'],['disabled','Grupos desativados (local)'],['archived','Arquivadas'],['all','Todas, inclusive arquivadas']])
 const days=pick('Mensagens',[['90','Mais de 90 dias'],['30','Mais de 30 dias'],['7','Mais de 7 dias'],['0','Todo o histórico']])
 const pinned=check('Preservar conversas fixadas'),fav=check('Preservar conversas favoritas'),media=check('Preservar mídias'),stars=check('Preservar mensagens com estrela no WhatsApp')
 const search=make('input','')
 search.placeholder='Buscar por nome ou número';search.type='search'
 const chosen=new Set(selected),rows=[...contacts.values()].sort((a,b)=>b.ts-a.ts)
 function showRows(){
   people.replaceChildren()
   for(const c of rows){
     if(!norm(c.name+' '+c.to).includes(norm(search.value.trim())))continue
     const item=check(c.name+' · '+(c.group?'Grupo':'PV')+' · '+c.to.split('@')[0],people,chosen.has(c.to))
     item.disabled=!!(pinned.checked&&c.pinned||fav.checked&&c.fav)
     item.onchange=()=>item.checked?chosen.add(c.to):chosen.delete(c.to)
   }
 }
 const review=pvButton('Revisar seleção',preview,'primaryTool')
 const result=make('p','')
 result.role='status'
 function layout(){
   const local=mode.value==='local',compact=mode.value==='compact'
   scope.querySelector('[value=disabled]').disabled=mode.value!=='local'
   if(mode.value!=='local'&&scope.value==='disabled')scope.value='manual'
   scope.parentElement.hidden=pinned.parentElement.hidden=fav.parentElement.hidden=compact
   days.parentElement.hidden=!local
   media.parentElement.hidden=compact
   stars.parentElement.hidden=mode.value!=='clear'
   search.hidden=people.hidden=compact||scope.value!=='manual'
   if(!people.hidden)showRows()
   note.textContent=compact?'Reorganiza o banco desta sessão sem apagar mensagens. Pode exigir espaço livre e bloquear gravações por alguns instantes.':
     local?'Remove registros deste PC. Mensagens com estrela não são identificadas no banco e podem ser removidas. O arquivo Anti-Deleted é separado.':
     (mode.value==='clear'?'Limpa o histórico da conta e mantém as conversas na lista. A proteção das estrelas vale no WhatsApp.':'Remove conversas da lista da conta. Favoritos individuais podem ser perdidos.')+' Afeta dispositivos vinculados e inclui todo o histórico, inclusive mensagens novas.'
   if(!compact)note.textContent+=' Você continua nos grupos.'
   review.textContent=compact?'Revisar compactação':'Revisar seleção'
 }
 search.oninput=showRows
 for(const el of [mode,scope,pinned,fav])el.onchange=layout
 d.append(form,search,people,note,result,review)
 layout()
 const api=async data=>{
   const response=await pvRequest('/cleanup',{...data,session:sessions.id})
   if(response.error)throw Error(({empty:'Nenhuma mensagem ou conversa corresponde aos filtros.',stale:'A seleção mudou ou expirou. Revise novamente.',space:'Espaço livre insuficiente para compactar.',busy:'Banco ocupado ou indisponível. Tente novamente.'})[response.error]||'Operação indisponível.')
   return response
 }
 const size=n=>(n/1048576).toLocaleString('pt-BR',{maximumFractionDigits:2})+' MB'
 async function preview(){
   const action=mode.value,compact=action==='compact',local=action==='local'
   if(!compact&&!local&&!live){result.textContent='Conecte o WhatsApp para usar esta opção.';return}
   const filters={mode:action,scope:scope.value,days:local?Number(days.value):0,selected:[...chosen],keepPinned:pinned.checked,keepMedia:media.checked,keepStars:stars.checked,favorites:fav.checked?rows.filter(c=>c.fav).map(c=>c.to):[]}
   review.disabled=form.inert=people.inert=search.disabled=true
   result.textContent='Calculando…'
   try{
     const plan=await api({action:'preview',...filters})
     if(!d.open)return
     result.textContent=''
     const modal=toolDialog(mode.selectedOptions[0].text+' · '+account)
     modal.classList.add('cleanupPanel')
     modal.append(make('p','',note.textContent))
     const detail=make('article','')
     detail.textContent=compact?'Banco · '+size(plan.before)+'\nPáginas reutilizáveis · '+size(plan.bytes):plan.rows.length+' conversas · '+plan.count.toLocaleString('pt-BR')+' mensagens locais\nRegistros estimados · '+size(plan.bytes)+(local?'\n'+days.selectedOptions[0].text:'\nO total no WhatsApp pode ser diferente.')
     modal.append(detail)
     if(!compact){
       const list=make('div','cleanPeople')
       for(const r of plan.rows)list.append(make('div','',r.name+' · '+r.jid.split('@')[0]+' · '+r.count))
       modal.append(list)
       if(local)modal.append(make('p','',filters.keepMedia?'As mensagens com mídia identificadas serão mantidas.':'Inclui mídias e seus arquivos correspondentes no cache local.'))
       else modal.append(make('p','',(filters.keepMedia?'Preservar mídias.':'Excluir também as mídias.')+(action==='clear'?(filters.keepStars?' Preservar mensagens com estrela no WhatsApp.':' Excluir também as mensagens com estrela.'):'')))
     }
     const agree=check(compact?'Autorizo a compactação deste banco.':'Entendo que esta ação não pode ser desfeita pelo ZapoClient.',modal,false)
     const state=make('p',''),cancel=pvButton('Cancelar',()=>modal.close()),close=modal.firstChild
     const apply=pvButton(compact?'Compactar banco':local?'Excluir registros locais':action==='clear'?'Limpar no WhatsApp':'Apagar da lista',async()=>{
       if(!agree.checked||apply.disabled)return
       apply.disabled=cancel.disabled=close.disabled=agree.disabled=true
       modal.oncancel=e=>e.preventDefault()
       state.textContent='Processando…'
       try{
         const answer=await api({action:'execute',token:plan.token,confirmed:true})
         if(compact)state.textContent='Compactação concluída. Antes · '+size(answer.before)+' · Agora · '+size(answer.after)
         else{
           state.textContent=local?answer.count+' mensagens locais removidas.':answer.ok.length+' de '+plan.rows.length+' conversas confirmadas.'
           for(const jid of answer.ok){
             const c=contacts.get(jid)
             if(!c)continue
             c.msgs.clear();c.reply=null;c.cursor=null;c.historyReady=false
             if(action==='delete')contacts.delete(jid)
             if(current===c)clearCurrent()
           }
           selection(false);lastList='';void sync()
         }
         storage.close();d.close()
       }catch(e){state.textContent=e.message||'Sem confirmação. Confira os dados antes de repetir.'}
       finally{modal.oncancel=null;close.disabled=false;cancel.remove();apply.remove();agree.parentElement.remove()}
     },'cleanApply')
     apply.disabled=true;agree.onchange=()=>apply.disabled=!agree.checked
     modal.append(state,cancel,apply)
   }catch(e){result.textContent=e.message||'Prévia indisponível.'}
   finally{review.disabled=form.inert=people.inert=search.disabled=false}
 }
}
