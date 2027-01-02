async function antiDeletedPanel(){
 const d=toolDialog('Recursos · Anti-Deleted'),note=make('p','','Carregando…')
 d.classList.add('adPanel');d.append(note)
 const request=data=>pvRequest('/anti-deleted',data)
 try{
   const {session,settings,used,count,budget}=await request({action:'get'})
   if(!d.open)return
   const meter=make('progress',''),summary=make('small',''),status=make('p','')
   status.role='status'
   function usage(data){
     meter.max=budget;meter.value=data.used
     summary.textContent=(data.used/1048576).toLocaleString('pt-BR',{maximumFractionDigits:2})+' MB de 1 GB · '+data.count+' registros'
   }
   usage({used,count})
   note.textContent='Sessão · '+session
   const filters=make('fieldset',''),controls={}
   function option(key,title){
     const row=make('label','',title),input=controls[key]=make('input','')
     input.type='checkbox';input.checked=settings[key];row.append(input)
     return row
   }
   const toggle=option('enabled','Ativar Anti-Deleted')
   controls.enabled.onchange=()=>{filters.disabled=!controls.enabled.checked}
   controls.enabled.onchange()
   filters.append(make('legend','','Guardar por até 24 horas'))
   for(const [k,label] of Object.entries({text:'Textos',poll:'Enquetes',sticker:'Figurinhas e reações com figurinha',image:'Fotos',video:'Vídeos',audio:'Áudios'}))filters.append(option(k,label))
   const save=pvButton('Salvar',async()=>{
     save.disabled=true
     const next=Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v.checked]))
     try{usage(await request({action:'save',session,settings:next}));status.textContent='Preferências salvas.'}
     catch{status.textContent='Não foi possível salvar. Tente novamente.'}
     finally{save.disabled=false}
   },'adSave')
   const risk=make('section','adRisk')
   risk.append(make('strong','','Zona de risco'),pvButton('Limpar registros do Anti-Deleted',()=>{
     const confirm=toolDialog('Excluir registros permanentemente?')
     confirm.classList.add('adPanel')
     const check=make('input',''),label=make('label','','Entendo que não poderei restaurar esses registros.')
     check.type='checkbox';label.prepend(check)
     const error=make('p',''),remove=pvButton('Excluir permanentemente',async()=>{
       if(!check.checked)return
       remove.disabled=check.disabled=true
       try{
         usage(await request({action:'clear',session,confirmed:true}))
         confirm.close();status.textContent='Registros excluídos. A preferência de captura foi mantida.'
       }catch{error.textContent='Não foi possível concluir a limpeza.';check.disabled=false;check.checked=false}
     },'adRemove')
     remove.disabled=true;check.onchange=()=>{remove.disabled=!check.checked}
     confirm.append(make('p','','Todas as mensagens e mídias do arquivo Anti-Deleted da sessão '+session+' serão excluídas. O histórico normal será preservado.'),label,error,pvButton('Cancelar',()=>confirm.close()),remove)
   }))
   d.append(toggle,meter,summary,filters,make('small','','Até 4 MB por mídia. Ao atingir o limite, os registros mais antigos saem primeiro. Desativar interrompe a captura e a consulta sem apagar os registros. A expiração continua ativa.'),save,status,risk)
 }catch{note.textContent='Não foi possível abrir as preferências desta sessão.'}
}
const profileButton=el('ownProfile'),profilePanel=el('myProfile')
let profileVersion=0,profilePhoto,profileAccount,profilePoll,photoTicket=0
const readProfile=(section,fields={})=>pvRequest('/panel-tools',{action:'ownProfile',section,...fields})
let ownPhotoVersion=0,ownPhotoRemoved=false,photoRetry
function syncProfilePhoto(rev){
 if(!rev||rev.version===ownPhotoVersion&&rev.removed===ownPhotoRemoved)return
 ownPhotoVersion=rev.version;ownPhotoRemoved=rev.removed
 clearTimeout(photoRetry)
 if(rev.removed){
   ++photoTicket
   profilePhoto=null
   profileButton.textContent=account.slice(0,1).toUpperCase()
   const face=profilePanel.querySelector('.avatar')
   if(face)face.textContent=profileButton.textContent
   storyPanel?.portrait?.()
 }else{
   photoRetry=setTimeout(()=>loadProfilePhoto(profileVersion),1200)
 }
}
function resetProfile(online){
 ++profileVersion
 ownPhotoVersion=0;ownPhotoRemoved=false;clearTimeout(photoRetry)
 clearInterval(profilePoll)
 profilePanel.close()
 profilePhoto=profileAccount=null
 profileButton.textContent=account.slice(0,1).toUpperCase()
 profileButton.title='Meu perfil · '+account
 if(online)loadProfilePhoto(profileVersion)
}
async function loadProfilePhoto(version){
 const ticket=++photoTicket
 try{
   const info=await readProfile('avatar')
   if(version!==profileVersion||ticket!==photoTicket)return
   ownPhotoVersion=info.version??0;ownPhotoRemoved=!!info.removed
   profilePhoto=ownPhotoRemoved?null:info.avatar||(profileAccount===info.number&&!ownPhotoVersion?profilePhoto:null)
   storyPanel?.portrait?.()
   profileAccount=info.number
   const person={name:info.name||account,color:'#137d69',avatar:profilePhoto}
   paintAvatar(profileButton,person)
   profileButton.title=sessionSelect.options.length>3?'Trocar conta ou editar perfil':'Meu perfil · '+person.name
   const face=profilePanel.querySelector('.avatar')
   if(face&&face.dataset.number===info.number)paintAvatar(face,person)
 }catch{}
}
profileButton.onclick=()=>sessionSelect.options.length>3?chooseAccount():openOwnProfile()
function openOwnProfile(){
 const d=profilePanel,version=profileVersion
 const button=(text,click)=>{const b=make('button','',text);b.type='button';b.onclick=click;return b}
 const paths={
   clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
   online:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14',
   message:'M21 5v12a2 2 0 0 1-2 2H9l-6 3V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2M7 9h10M7 13h6',
   read:'M2 12l5 5L17 6M10 14l3 3L23 6',
   people:'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20q0-6 7-6t7 6M16 4q6 4 0 8M18 14q4 1 4 6',
   block:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M5 5l14 14',
   timer:'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M9 2h6M12 2v4M18 8l2-2M12 14l3-3',
   back:'M20 12H4m7-7-7 7 7 7',
   refresh:'M20 10a8 8 0 1 0-1 6M20 4v6h-6',
   camera:'M3 8h4l2-3h6l2 3h4v12H3z M16 14a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
   eye:'M2 12Q12-3 22 12 12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
   folder:'M2 6V4h7l2 3h11v12H2z',
   trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
   edit:'M4 16 16 4l4 4L8 20l-5 1zM13 7l4 4',
   copy:'M8 8h12v13H8zM15 5V3H4v13h1',
   check:'M4 12l5 5L20 6',
   smile:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 10h.5m7 0h.5M8 14q4 6 8 0',
   phone:'M4 3h4l2 5-3 2q2 5 7 7l2-3 5 2v4q-1 3-7 0Q4 16 3 6z',
   user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2q0-6 8-6t8 6v2',
   lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3'
 }
 function icon(key){
   const i=make('span','mpIcon')
   i.setAttribute('aria-hidden','true')
   if(key==='at')i.textContent='@'
   else i.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>'
   return i
 }
 function glyph(b,key,label){
   b.className='mpGlyph';b.title=label;b.setAttribute('aria-label',label);b.replaceChildren(icon(key));return b
 }
 let stream,menu
 function stopCamera(){stream?.getTracks().forEach(track=>track.stop());stream=null}
 const bar=make('div','mpBar'),title=make('strong','','Meu perfil'),content=make('div','mpContent'),note=make('div','mpNote')
 note.setAttribute('role','status')
 const valid=()=>d.open&&version===profileVersion&&d.contains(content)
 let info,page='profile',busy=false,editing=false,ticket=0,rev,polling=false,last=Date.now(),category,privacy
 const labels={lastSeen:'Visto por último',online:'Online',profilePicture:'Foto do perfil',about:'Recado',readReceipts:'Confirmações de leitura',groupAdd:'Quem pode me adicionar a grupos',callAdd:'Silenciar números desconhecidos',timer:'Duração padrão',blocked:'Contatos bloqueados'}
 const symbols={lastSeen:'clock',online:'online',profilePicture:'camera',about:'message',readReceipts:'read',groupAdd:'people',callAdd:'phone',timer:'timer',blocked:'block'}
 const values={all:'Todos',contacts:'Meus contatos',contact_blacklist:'Meus contatos, exceto…',none:'Ninguém',match_last_seen:'Mesmo que visto por último',known:'Números conhecidos',0:'Desativada',86400:'24 horas',604800:'7 dias',7776000:'90 dias'}
 const back=button('×',()=>{
   if(busy)return
   if(aboutDraft){open('profile');return}
   if(page==='profile'&&!editing)d.close()
   else open(editing?'profile':page==='list'||page==='choice'?'privacy':'profile')
 })
 d.oncancel=e=>{e.preventDefault();back.click()}
 const refresh=button('Atualizar',()=>{if(!editing&&!busy){loadProfilePhoto(version);open(page)}})
 glyph(refresh,'refresh','Atualizar perfil')
 bar.append(back,title,refresh)
 d.replaceChildren(bar,note,content)
 d.showModal()
 if(live)loadProfilePhoto(version)
 function row(label,value,copy=false,action){
   const item=make('div','mpRow'),text=make('div','')
   text.append(make('small','',label),make('div','',value||'Indisponível'))
   if(page==='profile'){
     item.classList.add('mpField')
     item.append(icon(({'Recado':'smile','Nome':'user','Nome de usuário':'at','Telefone':'phone'})[label]))
   }
   item.append(text)
   if(copy&&value){
     const b=button('Copiar',async()=>{
       try{await navigator.clipboard.writeText(value);glyph(b,'check','Copiado');setTimeout(()=>glyph(b,'copy','Copiar '+label),1600)}
       catch{const range=document.createRange();range.selectNodeContents(text.lastChild);getSelection().removeAllRanges();getSelection().addRange(range);b.textContent='Ctrl+C'}
     })
     item.append(glyph(b,'copy','Copiar '+label))
   }
   if(action)item.append(page==='profile'?glyph(action,'edit','Editar '+label.toLowerCase()):action)
   content.append(item)
   return item
 }
 function nav(text,caption,fn){
   const b=button('',fn)
   b.className='mpNav'
   const left=make('span','',text)
   if(caption)left.append(make('small','',caption))
   if(page==='profile')b.append(icon('lock'))
   b.append(left,make('span','','›'));content.append(b)
 }
 function head(text){
   title.textContent=page==='profile'&&!editing?'Editar perfil':text
   glyph(back,'back',page==='profile'&&!editing?'Fechar perfil':'Voltar')
   back.setAttribute('aria-label',back.textContent==='×'?'Fechar perfil':'Voltar')
   refresh.hidden=editing;refresh.disabled=editing||busy
 }
 async function save(field,value,key){
   if(!valid()||busy||!info)return
   ++ticket
   busy=true;note.textContent='Salvando…';content.inert=true;back.disabled=refresh.disabled=true
   const target=page==='list'?'list':page==='profile'?'profile':'privacy'
   try{
     await readProfile('save',{confirmed:true,number:info.number,field,value,key,before:privacy?.values[key]})
     if(!valid())return
     if(['photo','removePhoto','name'].includes(field))loadProfilePhoto(version)
     if(field==='exclude'||field==='include')privacy.values[key]='contact_blacklist'
     await open(aboutDraft?'profile':target)
     if(valid()&&!note.textContent)note.textContent='Alteração enviada ao WhatsApp.'
   }catch(e){if(valid()){if(page==='choice')await open('choice');note.textContent=e.message||'Não foi possível confirmar a alteração.'}}
   finally{busy=false;content.inert=false;back.disabled=false;refresh.disabled=editing}
 }
 let aboutDraft
 function aboutEditor(){
   const draft=aboutDraft||{text:info.about||'',emoji:info.emoji||'',duration:String([3600,28800,86400,172800,604800].includes(info.seconds)?info.seconds:86400)}
   aboutDraft=null
   editing=true;ticket++
   const modal=make('dialog','mpAbout'),header=make('header',''),footer=make('footer','')
   const close=button('×',()=>modal.close())
   close.setAttribute('aria-label','Fechar recado')
   header.append(close,make('strong','','Recado'))
   const fields=make('div','maFields'),input=make('input',''),count=make('small','maCount')
   const line=(...nodes)=>{const r=make('div','maLine');r.append(...nodes);fields.append(r)}
   input.placeholder='Como você está?';input.value=draft.text;input.setAttribute('aria-label','Recado')
   const emoji=button('',()=>emojiPicker(x=>{draft.emoji=x;update()}))
   emoji.setAttribute('aria-label','Escolher emoji');emoji.className='maEmoji'
   const entry=make('div','maEntry'),clear=button('×',()=>{input.value='';draft.emoji='';update();input.focus()})
   clear.setAttribute('aria-label','Limpar recado e emoji')
   entry.append(input,clear);line(emoji,entry);fields.append(count)
   const visibility=button('Consultar privacidade ›',()=>{
     aboutDraft={text:input.value,emoji:draft.emoji,duration:duration.value,until:date.value}
     category='about';modal.close();editing=false;open('choice')
   })
   const audience=make('div','maAudience','Exibido nas conversas com: ')
   audience.append(visibility);line(icon('lock'),audience)
   readProfile('privacy').then(data=>{
     visibility.textContent=(values[data.values.about]||'Privacidade')+' ›'
   }).catch(()=>{})
   const duration=make('select',''),date=make('input','maDate'),until=make('small','maUntil')
   for(const [n,t] of [[3600,'1 hora'],[28800,'8 horas'],[86400,'1 dia'],[172800,'2 dias'],[604800,'1 semana'],['custom','Personalizado']])duration.add(new Option(t,n))
   duration.value=draft.duration
   date.type='datetime-local';date.value=draft.until||'';date.setAttribute('aria-label','Final do recado')
   const box=make('label','maTime');box.append(make('span','','Duração'),duration)
   line(icon('clock'),box);fields.append(date,until)
   const presets=make('div','maPresets')
   for(const [x,text] of [['🟢','Disponível para conversar'],['⏰','Respondo mais tarde'],['🤣','Com amigos'],['✈️','Viajando'],['🔥','Contente!']]){
     const b=button('',()=>{draft.emoji=x;input.value=text;update()})
     b.append(make('span','',x),make('strong','',text));presets.append(b)
   }
   let sending=false
   const status=make('small',''),submit=button('',async()=>{
     update()
     if(sending||submit.disabled||!valid())return
     sending=true;submit.disabled=true;close.disabled=true;fields.inert=presets.inert=true
     status.textContent='Salvando…'
     try{
       await readProfile('save',{field:'about',confirmed:true,number:info.number,value:input.value.trim(),emoji:draft.emoji,seconds:seconds()})
       modal.close()
       if(valid()){editing=false;await open('profile');if(!note.textContent)note.textContent='Recado enviado ao WhatsApp.'}
     }catch(e){
       status.textContent=e.message||'Não foi possível salvar.'
       sending=false;close.disabled=false;fields.inert=presets.inert=false;update()
     }
   })
   submit.append(icon('check'));submit.setAttribute('aria-label','Salvar recado')
   function seconds(){return duration.value==='custom'?Math.floor((new Date(date.value).getTime()-Date.now())/1000):Number(duration.value)}
   function update(){
     const n=[...input.value].length,sec=seconds(),ok=sec>=60&&sec<=31536000
     emoji.replaceChildren(draft.emoji||icon('smile'))
     count.textContent=n+'/50';count.classList.toggle('maError',n>50)
     date.hidden=duration.value!=='custom'
     until.textContent=ok?'Até '+new Date(Date.now()+sec*1000).toLocaleString('pt-BR',{weekday:'long',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Escolha um horário entre 1 minuto e 365 dias a partir de agora.'
     const clearing=!input.value.trim()&&!draft.emoji
     submit.disabled=sending||n>50||!ok||clearing&&!info.about&&!info.emoji
     if(!sending)status.textContent=clearing&&(info.about||info.emoji)?'Remover recado':''
   }
   duration.onchange=date.oninput=input.oninput=update
   footer.append(status,submit);modal.append(header,fields,presets,footer)
   document.body.append(modal)
   modal.oncancel=e=>{if(sending)e.preventDefault()}
   const cleanup=()=>modal.close()
   d.addEventListener('close',cleanup,{once:true})
   modal.onclose=()=>{d.removeEventListener('close',cleanup);modal.remove();if(page==='profile')editing=false}
   update();modal.showModal();input.focus()
 }
 function editor(field,label,value,max){
   editing=true;ticket++;head('Editar '+label.toLowerCase());note.textContent=''
   const input=make(field==='name'?'input':'textarea',''),count=make('small','')
   input.value=value||'';input.setAttribute('aria-label',label)
   const submit=button('Salvar',()=>save(field,input.value))
   input.oninput=()=>{
     const n=[...input.value].length
     count.textContent=n+' / '+max
     submit.disabled=n>max||field==='name'&&!input.value.trim()||input.value===(value||'')
   }
   input.oninput()
   content.replaceChildren(make('strong','',label),input,count,submit)

   input.focus()
 }
 function preview(canvas){
   editing=true;head('Foto do perfil')
   content.replaceChildren(canvas,button('Salvar foto',()=>save('photo',canvas.toDataURL('image/jpeg',.9).split(',')[1])))
 }
 async function capture(){
   const id=++ticket
   editing=true;head('Tirar foto');note.textContent=''
   const video=make('video',''),take=button('Capturar',()=>{
     const w=video.videoWidth,h=video.videoHeight,side=Math.min(w,h)
     if(!side)return
     const canvas=document.createElement('canvas')
     canvas.width=canvas.height=640
     canvas.getContext('2d').drawImage(video,(w-side)/2,(h-side)/2,side,side,0,0,640,640)
     stopCamera();preview(canvas)
   })
   video.autoplay=true;video.muted=true;video.playsInline=true
   take.disabled=true;video.onplaying=()=>take.disabled=false
   content.replaceChildren(video,take)
   try{
     const source=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false})
     if(!valid()||id!==ticket){source.getTracks().forEach(t=>t.stop());return}
     stream=source;video.srcObject=source;await video.play()
   }catch{
     if(!valid()||id!==ticket)return
     stopCamera();content.textContent='Câmera indisponível. Confira a permissão do navegador ou carregue uma foto.'
   }
 }
 async function photo(file){
   if(!file)return
   const id=++ticket
   try{
     if(file.size>10485760||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error()
     const bitmap=await createImageBitmap(file)
     if(!valid()||id!==ticket){bitmap.close();return}
     const canvas=document.createElement('canvas'),side=Math.min(bitmap.width,bitmap.height)
     canvas.width=canvas.height=640
     canvas.getContext('2d').drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,640,640)
     bitmap.close()
     preview(canvas)
   }catch{if(valid())note.textContent='Escolha uma imagem JPG, PNG ou WebP de até 10 MB.'}
 }
 function profile(){
   const hero=make('div','mpHero'),face=make('div','avatar'),file=make('input','')
   face.dataset.number=info.number
   paintAvatar(face,{name:info.name||account,color:'#137d69',avatar:profileAccount===info.number?profilePhoto:null})
   file.type='file';file.accept='image/jpeg,image/png,image/webp';file.hidden=true
   file.onchange=()=>photo(file.files[0])
   const trigger=button('',()=>{
     menu.hidden=!menu.hidden
     trigger.setAttribute('aria-expanded',String(!menu.hidden))
     if(!menu.hidden)menu.querySelector('button').focus()
   })
   trigger.className='mpPhoto'
   trigger.setAttribute('aria-label','Opções da foto do perfil')
   trigger.setAttribute('aria-expanded','false')
   trigger.append(face,icon('camera'))
   menu=make('div','mpMenu');menu.hidden=true
   const hide=()=>{menu.hidden=true;trigger.setAttribute('aria-expanded','false')}
   function option(key,label,fn){
     const b=button('',()=>{hide();trigger.focus();fn()})
     b.append(icon(key),make('span','',label));menu.append(b)
   }
   option('eye','Mostrar foto',()=>{
     if(!profilePhoto||profileAccount!==info.number){note.textContent='Foto indisponível nesta sessão.';return}
     editing=true;ticket++;head('Foto do perfil')
     const img=make('img','mpFull');img.alt='Foto do perfil';img.src=profilePhoto
     content.replaceChildren(img)
   })
   option('camera','Tirar foto',capture)
   option('folder','Carregar foto',()=>{file.value='';file.click()})
   option('trash','Remover foto',()=>{if(confirm('Remover a foto de '+info.number+' do WhatsApp?'))save('removePhoto',true)})
   const about=pvButton([info.emoji,info.about].filter(Boolean).join(' ')||'Como você está?',aboutEditor)
   about.style.cssText='max-width:95%;margin:0 auto 8px;padding:9px 16px;border-radius:22px;font-size:14px;overflow-wrap:anywhere'
   hero.append(about,trigger,file,menu)
   d.onpointerdown=e=>{if(!hero.contains(e.target))hide()}
   d.oncancel=e=>{e.preventDefault();if(!menu.hidden&&menu.isConnected){hide();trigger.focus()}else back.click()}
   hero.onfocusout=e=>{if(e.relatedTarget&&!hero.contains(e.relatedTarget))hide()}
   hero.append(make('small','mpSession',account))
   content.append(hero)
   row('Recado',[info.emoji,info.about].filter(Boolean).join(' ')||'Sem recado',!!info.about,button('Editar',aboutEditor))
   row('Nome',info.name,true,button('Editar',()=>editor('name','Nome',info.name,25)))
   row('Nome de usuário',info.username?'@'+info.username.replace(/^@/,''):'',true)
   row('Telefone',info.number,true)
   nav('Configurações do ZapoClient','Tema, fontes, fundo e envio com Enter',()=>el('theme').click())
   nav('Recursos do ZapoClient','Anti-Deleted, filtros e armazenamento',antiDeletedPanel)
   nav('Privacidade','Visibilidade, grupos e contatos bloqueados',()=>open('privacy'))
   const risk=make('section','profileRisk')
   risk.append(make('strong','','⚠  Zona de risco'),disconnectButton(note))
   content.append(risk)
 }
 function privacyPage(){
   for(const [key,label] of Object.entries(labels)){
     privacyItem(key,label)
     const node=content.lastElementChild
     node.classList.add('mpPrivacy')
     node.prepend(icon(symbols[key]))
   }
   function privacyItem(key,label){
     if(key==='blocked'){nav(label,String(privacy.blocked??'Consultar'),()=>{category=key;open('list')});return}
     const timer=key==='timer',v=timer?privacy.timer:privacy.values[key]
     if(v==null){row(label,'Indisponível');return}
     if(key==='readReceipts'||key==='callAdd'){
       const on=key==='readReceipts'?'all':'known',off=key==='readReceipts'?'none':'all'
       if(v===on||v===off){
         const sw=button('',()=>save('privacy',v===on?off:on,key))
         sw.className='mpSwitch';sw.setAttribute('role','switch');sw.setAttribute('aria-label',label);sw.setAttribute('aria-checked',String(v===on))
         row(label,v===on?'Ativado':'Desativado',false,sw);return
       }
     }
     nav(label,values[v]||'Personalizado',()=>{category=key;open('choice')})
   }

 }
 function choice(){
   const key=category,timer=key==='timer',current=timer?privacy.timer:privacy.values[key]
   if(timer)content.append(make('small','','Aplica-se apenas a novas conversas individuais.'))
   if(key==='online')content.append(make('small','','Escolha quem pode ver quando você está online.'))
   const options=timer?[0,86400,604800,7776000]:privacy.choices[key]
   for(const opt of options){
     if(opt==='contact_blacklist'){nav(values[opt],opt===current?'Selecionado · editar exceções':'Adicionar exceções',()=>open('list'));continue}
     const line=make('label','mpOption'),radio=make('input','')
     radio.type='radio';radio.name='myPrivacy';radio.checked=opt===current
     radio.onchange=()=>{
       if(current==='contact_blacklist'&&!confirm('Sair do modo com exceções? A lista de exceções pode ser perdida.')){choiceReset();return}
       save(timer?'timer':'privacy',opt,key)
     }
     line.append(radio,make('span','',values[opt]));content.append(line)
   }
   function choiceReset(){content.replaceChildren();choice()}
 }
 let photoObserver
 d.addEventListener('close',()=>photoObserver?.disconnect(),{once:true})
 function blockPicker(entries){
   const picker=make('dialog','appearance blockPicker'),search=make('input',''),rows=make('div','blockResults')
   const head=make('div',''),exit=button('×',()=>picker.close())
   exit.setAttribute('aria-label','Fechar')
   head.append(exit,make('strong','','Adicionar contato bloqueado'))
   search.type='search';search.placeholder='Pesquisar contatos';search.setAttribute('aria-label',search.placeholder)
   rows.textContent='Carregando contatos…'
   picker.append(head,search,rows);document.body.append(picker)
   const waiting=new Set(),photos=new Map()
   let loading=false
   async function pumpPhotos(){
     if(loading)return
     loading=true
     while(picker.open&&valid()&&waiting.size){
       const face=waiting.values().next().value
       waiting.delete(face)
       if(!face.isConnected)continue
       const id=face.dataset.id
       try{
         if(!photos.has(id))photos.set(id,(await readProfile('pickerPhoto',{value:id})).avatar||null)
         const avatar=photos.get(id)
         if(avatar&&face.isConnected)paintAvatar(face,{name:face.dataset.name,color:face.style.background,avatar})
       }catch{}
     }
     loading=false
   }
   const observer=new IntersectionObserver(events=>{
     for(const e of events){
       if(e.isIntersecting)waiting.add(e.target)
       else waiting.delete(e.target)
     }
     void pumpPhotos()
   },{root:rows})
   picker.onclose=()=>{observer.disconnect();waiting.clear();picker.remove()};picker.showModal();search.focus()
   const excluded=new Set(entries.flatMap(x=>[x.id,x.pn]))
   pvRequest('/contacts',{picker:true}).then(people=>{
     if(!picker.open)return
     const candidates=people.filter(x=>!x.me&&!excluded.has(x.pn)&&!excluded.has(x.pn+'@s.whatsapp.net'))
     function render(){
       observer.disconnect();waiting.clear();rows.replaceChildren()
       const q=norm(search.value.trim()),digits=q.replace(/\D/g,'')
       let last=''
       for(const x of candidates){
         const id=x.pn+'@s.whatsapp.net',num=profileNumber(id)
         if(q&&!norm(x.name+' '+(x.username||'')).includes(q)&&!(digits&&x.pn.includes(digits)))continue
         const name=x.name.startsWith('+')?num:x.name
         const letter=/^\p{L}/u.test(name)?name[0].toUpperCase():'#'
         if(last!==letter)rows.append(make('small','',last=letter))
         const b=button('',()=>{
           if(!valid()||category!=='blocked'||!confirm('Bloquear '+name+' ('+num+')?'))return
           picker.close();save('block',id,'blocked')
         })
         const face=make('span','mpBlockedFace')
         const color=['#78314e','#175854','#53437c','#74442e','#284d76'][Number(x.pn.slice(-3))%5]
         const avatar=photos.get(id)||contacts.get(id)?.avatar
         paintAvatar(face,{name,color,avatar})
         if(!face.querySelector('img')){
           face.replaceChildren(icon('user'))
           face.dataset.name=name;face.dataset.id=id
           if(!photos.has(id))observer.observe(face)
         }
         const label=make('span','',name)
         if(name!==num)label.append(make('small','',num))
         b.append(face,label);rows.append(b)
       }
       if(!rows.childElementCount)rows.textContent='Nenhum contato encontrado.'
     }
     search.oninput=render;render()
   }).catch(()=>rows.textContent='Agenda indisponível. Use o número ou LID.')
 }
 function list(entries){
   photoObserver?.disconnect()
   const pending=new Set()
   let running=false
   async function loadPhotos(){
     if(running)return
     running=true
     while(valid()&&pending.size){
       const face=pending.values().next().value
       pending.delete(face)
       if(!face.isConnected)continue
       try{
         const {avatar}=await readProfile('blockedPhoto',{value:face.dataset.id})
         if(avatar&&face.isConnected)paintAvatar(face,{name:face.dataset.name,color:face.style.background,avatar})
       }catch{}
     }
     running=false
   }
   photoObserver=new IntersectionObserver(events=>{
     for(const e of events){
       if(e.isIntersecting){pending.add(e.target);photoObserver.unobserve(e.target)}
     }
     void loadPhotos()
   })

   const blocked=category==='blocked',input=make('input','')
   const phone=profilePhoneField(input,button)
   const add=button(blocked?'Bloquear número':'Adicionar exceção',()=>{
     const id=phone.read()
     if(!id){note.textContent='Confira o DDI e o telefone ou informe um ID como 1234545@lid.';return}
     if(confirm((blocked?'Bloquear ':'Ocultar '+labels[category].toLowerCase()+' de ')+profileNumber(id)+'?'))save(blocked?'block':'exclude',id,category)
   })
   if(!blocked)content.append(make('small','','Adicionar um número ativa “Meus contatos, exceto…”. Os demais contatos poderão ver este dado ou adicionar você ao grupo, conforme a opção escolhida.'))
   if(blocked){
     const choose=button('＋  Adicionar contato bloqueado',()=>blockPicker(entries))
     choose.className='blockChoose';content.append(choose)
     const section=make('details','mpAddBlocked'),summary=make('summary','','Número ou LID ›')
     summary.append(make('small','',String(entries.length)))
     section.append(summary,phone.wrap,add);content.append(section)
   }else content.append(phone.wrap,add,make('small','',entries.length+' exceções'))
   for(const {id,name,avatar} of entries){
     const text=profileNumber(id)
     if(!blocked){
       row(name||'Contato',text,false,button('Remover',()=>{if(confirm('Remover '+text+' das exceções?'))save('include',id,category)}))
       continue
     }
     const person=contacts.get(id)
     const label=name&&name!=='Contato sem nome'?name:person?.name||'Contato sem nome'
     const face=make('span','mpBlockedFace')
     paintAvatar(face,{name:label,color:['#773454','#19635f','#654b80','#785434','#275879'][Number(id.slice(0,6))%5],avatar:avatar||person?.avatar})
     if(!face.querySelector('img')&&(label==='Contato sem nome'||label.startsWith('+')))face.replaceChildren(icon('user'))
     const item=row(label,text,false,button('Desbloquear',()=>{
       const ask=make('dialog','appearance unblockConfirm')
       ask.setAttribute('aria-label','Desbloquear contato?')
       const actions=make('div','apActions')
       const cancel=button('Cancelar',()=>ask.close())
       cancel.autofocus=true
       actions.append(cancel,button('Confirmar',()=>{
         ask.close()
         if(valid()&&item.isConnected&&category==='blocked')save('unblock',id,'blocked')
       }))
       ask.append(face.cloneNode(true),make('h2','','Desbloquear contato?'),make('strong','',label),make('div','',text),make('p','','Este contato poderá voltar a enviar mensagens e ligar para você.'),actions)
       ask.onclose=()=>ask.remove()
       document.body.append(ask);ask.showModal();cancel.focus()
     }))
     const caption=item.firstElementChild,remove=item.lastElementChild
     const title=label==='Contato sem nome'?text:label
     caption.textContent=title
     caption.title=label+' · '+text
     remove.textContent='×'
     remove.title='Desbloquear '+title
     remove.setAttribute('aria-label',remove.title)
     item.className='mpBlockedEntry'
     item.prepend(face)
     if(!face.querySelector('img')){
       face.dataset.id=id;face.dataset.name=label;photoObserver.observe(face)
     }
   }
 }
 async function open(next,quiet=false){
   if(!valid())return
   stopCamera();if(menu)menu.hidden=true
   const id=++ticket,scroll=d.scrollTop
   editing=false;page=next
   head(next==='profile'?'Meu perfil':next==='privacy'?'Privacidade':labels[category])
   if(!quiet){note.textContent='';content.textContent='Consultando…';d.scrollTop=0}
   if(!live){content.textContent='Sessão desconectada.';return}
   try{
     const data=await readProfile(next==='profile'?'details':next==='list'?'list':'privacy',{key:category})
     if(!valid()||ticket!==id)return
     content.replaceChildren()
     if(next==='profile'){info=data;profile();if(aboutDraft)aboutEditor()}
     else if(next==='list')list(data.entries)
     else{privacy=data;if(next==='choice')choice();else privacyPage()}
     if(quiet)d.scrollTop=scroll
     last=Date.now()
   }catch(e){if(valid()&&ticket===id){note.textContent=e.message||'Não foi possível atualizar.';if(!quiet)content.replaceChildren()}}
 }
 async function poll(){
   if(!valid()||!live||document.hidden||polling||busy)return
   polling=true
   try{
     const next=await readProfile('revision')
     if(!valid()||busy)return
     if(info&&info.number!==next.number){resetProfile(true);return}
     const old=rev;rev=next
     if(old&&old.photo!==next.photo)loadProfilePhoto(version)
     if(editing||menu?.hidden===false||page==='list'||content.querySelector('input[type=tel]')?.value)return
     const changed=old&&(page==='profile'?old.name!==next.name||old.details!==next.details:old.privacy!==next.privacy)
     if(changed||Date.now()-last>45000){
       if(page==='profile'&&!changed)loadProfilePhoto(version)
       await open(page,true)
     }
   }catch{}finally{polling=false}
 }
 clearInterval(profilePoll)
 profilePoll=setInterval(poll,3500)
 d.onclose=()=>{stopCamera();clearInterval(profilePoll)}
 open('profile');poll()
}
resetProfile(live)
