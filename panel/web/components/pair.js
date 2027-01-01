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
   select.onchange=()=>select.value==="+"?(select.value=sessions.id,manageAccounts(true)):location.assign('./?session='+encodeURIComponent(select.value))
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
 function readOffline(){
   offline=true;generation++;d.close();image.removeAttribute('src');digits.replaceChildren()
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
       offline=false
       el('networkAlert').dataset.detail=''
       if(d.open){if(r.status==='Conectada'){startConnectedBoot();void sync()}generation++;d.close();page='';number.value='';image.removeAttribute('src');digits.replaceChildren()}
       return
     }
     const last=r.events?.[0]
     const detail=last?.status==='close'?connectionLabel(last):r.linking?'Vincule o celular para enviar mensagens.':''
     el('networkAlert').dataset.detail=detail
     warning.textContent=(last?.status==='close'?detail+' · ':'')+'Se preferir continuar offline, você poderá consultar o histórico salvo, sem enviar mensagens.'
     if(last?.status==='close'&&live){state(false);network('bot');void sync()}
     if(offline||(!r.linking&&!d.open))return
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
