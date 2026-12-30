function emojiCatalog(){
 const sets={'😀 Pessoas e gestos':'😀😁😂🤣🥰😍😘😎🤩😴😭🥹🤔🥳👍🏻👍🏼👍🏽👍🏾👍🏿👨‍👩‍👧‍👦👩‍💻🧑‍🚀','🐾 Animais e natureza':'🦋🐱🐶🌳','🍉 Comida':'','⚽ Esportes':'','🚗 Viagens':'','💡 Objetos':'','❤️ Símbolos':'','🏁 Bandeiras':'🇧🇷🇵🇹🇨🇦🇺🇸🇯🇵🇦🇷🇲🇽🇫🇷🇮🇹🇩🇪🇬🇧'}
 const keys=Object.keys(sets)
 for(let i=0x2000;i<=0x1faff;i++){
   const x=String.fromCodePoint(i)
   if(!/\p{Extended_Pictographic}/u.test(x)||!/\p{Emoji}/u.test(x))continue
   const k=i>=0x1f300&&i<=0x1f343||i>=0x1f400&&i<=0x1f43f||i>=0x1f980&&i<=0x1f9ae?1:i>=0x1f344&&i<=0x1f37f||i>=0x1f950&&i<=0x1f96f?2:i>=0x1f3a0&&i<=0x1f3ff||i===0x26bd?3:i>=0x1f680&&i<=0x1f6ff?4:i>=0x1f4a0&&i<=0x1f5ff?5:i<0x1f300?6:0
   if(!sets[keys[k]].includes(x))sets[keys[k]]+=x
 }
 return sets
}
function openNewChat(){
 const d=make('dialog','newChat'),head=make('header',''),main=make('section',''),foot=make('footer',''),note=make('small','ncNote')
 let people=[],busy=false,draft={},stream
 const picked=new Map()
 const stop=()=>{stream?.getTracks().forEach(t=>t.stop());stream=null}
 const button=(label,fn,cls='')=>pvButton(label,async()=>{
   if(busy)return
   note.textContent=''
   try{await fn()}catch(e){note.textContent=e.message||'Confira a conexão.'}
 },cls)
 const request=data=>pvRequest('/new-chat',data)
 const screen=(name,back)=>{
   stop();note.textContent=''
   const arrow=button('←',back,'ncBack');arrow.title='Voltar'
   head.replaceChildren(arrow,make('strong','',name),make('small','',account))
   main.replaceChildren();main.scrollTop=0;foot.replaceChildren()
 }
 const field=(label,value='')=>{
   const n=make('input','');n.placeholder=label;n.setAttribute('aria-label',label);n.value=value
   main.append(n);return n
 }
 const action=(label,fn)=>foot.append(button(label,fn,'ncNext'))
 const row=(label,icon,fn,hint='')=>{
   const b=button('',fn,'ncRow'),text=make('span','',label)
   if(hint)text.append(make('small','',hint))
   const face=make('i','avatar',icon)
   const shape={'＋':'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-2a7 5 0 0 1 14 0v2M16 4q6 3 0 7M19 14q4 2 3 7','♙':'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-2a7 5 0 0 1 14 0v2M19 6v6M16 9h6','◎':'M15 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M7 20v-4a5 4 0 0 1 10 0v4M5 6a2 2 0 1 0 0 4M5 13q-4 0-4 6M19 6a2 2 0 1 1 0 4M19 13q4 0 4 6'}[icon]
   if(shape)face.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="'+shape+'"/></svg>'
   b.append(face,text);return b
 }
 function open(person){
   const to=person.to||person.pn+'@s.whatsapp.net'
   d.close();archivedView=false;filter=0;el('query').value=''
   openChat(contacts.get(to)||upsert({...person,to,ts:Date.now()}))
 }
 function browse(group=false){
   screen(group?'Adicionar pessoas':'Nova conversa',group?()=>browse():()=>d.close())
   const search=field('Pesquisar nome, número ou @usuário')
   const listBox=make('div',''),chips=make('div','ncChips')
   main.append(chips,listBox)
   const next=button('',()=>details(false),'ncNext')
   if(group)foot.append(make('small','ncWarn','⚠ Adicione só quem concordou. Adições em massa podem causar denúncias e restrições na conta.'),next)
   function draw(){
     const q=search.value.trim(),digits=q.replace(/[ +()\-]/g,'')
     listBox.replaceChildren();chips.replaceChildren()
     next.textContent=picked.size?'Avançar · '+picked.size:'Avançar sem adicionar pessoas'
     if(group)for(const [pn,p] of picked)chips.append(button(p.name+' ×',()=>{picked.delete(pn);draw()}))
     if(!group&&!q){
       listBox.append(row('Novo grupo','＋',()=>{draft={};picked.clear();browse(true)}),row('Novo contato','♙',()=>contact()),row('Nova comunidade','◎',community))
     }
     if(!group&&/^\d{7,15}$/.test(digits))listBox.append(row('Conversar com +'+digits,'↗',()=>open({pn:digits,name:'+'+digits})),row('Novo contato','＋',()=>contact(digits)))
     if(!group&&/^\d{5,24}(-\d+)?@g\.us$/.test(digits))listBox.append(row('Abrir grupo','↗',()=>open({to:digits,name:digits})))
     if(!group&&q.startsWith('@')&&q.length>1)listBox.append(row('Consultar '+q,'@',async()=>open(await request({kind:'lookup',username:q}))))
     const filterText=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[\s@()+-]/g,'')
     const matches=people.filter(p=>(!group||!p.me)&&filterText([p.name,p.username,p.pn].join(' ')).includes(filterText(q)))
     let index=0
     function more(){
       for(const p of matches.slice(index,index+80)){
         const b=row(p.name+(p.me&&p.name!=='Você'?' (você)':''),'',()=>{
           if(!group)return open(p)
           if(picked.has(p.pn))picked.delete(p.pn);else picked.set(p.pn,p)
           draw()
         },p.me?'Mensagens para mim':'+'+p.pn)
         paintAvatar(b.firstChild,{name:p.name,color:'#236657',avatar:contacts.get(p.pn+'@s.whatsapp.net')?.avatar})
         if(group){b.setAttribute('aria-pressed',String(picked.has(p.pn)));if(picked.has(p.pn))b.append(make('b','','✓'))}
         listBox.append(b)
       }
       index+=80
       if(index<matches.length){const b=button('Mostrar mais',()=>{b.remove();more()});listBox.append(b)}
     }
     more()
     if(!listBox.children.length)listBox.append(make('p','','Nenhum contato encontrado.'))
   }
   search.oninput=draw
   search.onkeydown=e=>{if(e.key==='Enter'&&search.value.trim()&&!e.isComposing)listBox.querySelector('button')?.click()}
   draw();search.focus()
   if(!live)note.textContent='Sessão offline · conecte para consultar contatos e criar grupos.'
   if(!people.length&&live)pvRequest('/contacts',{}).then(data=>{people=data;if(search.isConnected)draw()}).catch(()=>note.textContent='Agenda indisponível.')
 }
 function contact(number=''){
   screen('Novo contato',()=>browse())
   const first=field('Nome'),last=field('Sobrenome'),pn=field('Telefone com DDI',number),user=field('@usuário')
   pn.type='tel';first.maxLength=last.maxLength=60
   main.append(button('Consultar usuário',async()=>{
     const r=await request({kind:'lookup',username:user.value.trim()})
     pn.value=r.pn||'';if(!first.value)first.value=r.name
     if(!r.pn)note.textContent='Telefone privado. Informe o número para salvar.'
   }))
   const sync=toggle('Sincronizar com o celular',false)
   action('Salvar contato',async()=>{
     if(!first.value.trim())throw Error('Informe o nome.')
     busy=true
     try{
       const number=pn.value.replace(/[ +()\-]/g,'')
       const r=await request({kind:'contact',confirmed:true,pn:number,value:{first:first.value,last:last.value,syncPhone:sync.checked}})
       open({pn:number,name:r.name});composerFeedback(r.warning||'Contato salvo')
     }finally{busy=false}
   })
 }
 function toggle(text,value,parent=main){
   const label=make('label','ncToggle',text),input=make('input','')
   input.type='checkbox';input.checked=value;label.append(input);parent.append(label);return input
 }
 function community(){
   screen('Nova comunidade',()=>browse())
   const intro=make('div','ncIntro')
   intro.append(make('i','','◎'),make('h2','','Criar comunidade'),make('p','','Reúna grupos da escola, do bairro ou da equipe e compartilhe avisos em um só lugar.'))
   main.append(intro)
   action('Começar',()=>{draft={};details(true)})
 }
 function details(isCommunity){
   screen(isCommunity?'Nova comunidade':'Novo grupo',isCommunity?community:()=>browse(true))
   const photo=button('',()=>options.hidden=!options.hidden,'ncPhoto'),options=make('div','ncOptions')
   options.hidden=true;main.append(photo,options)
   function preview(){
     photo.replaceChildren()
     if(draft.photo){const img=make('img','');img.src='data:image/jpeg;base64,'+draft.photo;photo.append(img)}
     else photo.textContent='＋ Foto'
     photo.title='Alterar imagem'
   }
   preview()
   function capture(source,w,h){
     const canvas=make('canvas','');canvas.width=canvas.height=640
     const ctx=canvas.getContext('2d'),size=Math.min(w,h)
     ctx.fillStyle='#186855';ctx.fillRect(0,0,640,640)
     ctx.drawImage(source,(w-size)/2,(h-size)/2,size,size,0,0,640,640)
     draft.photo=canvas.toDataURL('image/jpeg',.85).split(',')[1];preview();stop();options.hidden=true
   }
   const file=make('input','');file.type='file';file.accept='image/*';file.hidden=true
   file.onchange=async()=>{
     const f=file.files[0];if(!f)return
     try{if(f.size>12000000)throw Error();const img=await createImageBitmap(f);capture(img,img.width,img.height);img.close()}
     catch{note.textContent='Escolha uma imagem válida de até 12 MB.'}
   }
   const camera=make('div','')
   options.append(file,button('Carregar foto ou figurinha',()=>file.click()),button('Tirar foto',async()=>{
     stop();const video=make('video','');video.muted=true;video.autoplay=true
     const s=await navigator.mediaDevices.getUserMedia({video:true})
     if(!camera.isConnected||options.hidden){s.getTracks().forEach(t=>t.stop());return}
     stream=s;video.srcObject=s
     camera.replaceChildren(video,button('Capturar',()=>capture(video,video.videoWidth,video.videoHeight)))
   }),button('Usar emoji',()=>emojiPicker(x=>{
     const canvas=make('canvas','');canvas.width=canvas.height=640
     const ctx=canvas.getContext('2d');ctx.fillStyle='#186855';ctx.fillRect(0,0,640,640);ctx.font='360px "Segoe UI Emoji"';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(x,320,320)
     capture(canvas,640,640)
   })),button('Remover foto',()=>{stop();draft.photo='';preview();options.hidden=true}),camera)
   photo.onclick=()=>{options.hidden=!options.hidden;if(options.hidden){stop();camera.replaceChildren()}}
   const name=field(isCommunity?'Nome da comunidade':'Nome do grupo (opcional)',draft.name)
   name.maxLength=100;name.oninput=()=>draft.name=name.value
   main.append(button('☺ Adicionar emoji',()=>emojiPicker(x=>{if(name.value.length+x.length<=100)name.setRangeText(x,name.selectionStart,name.selectionEnd,'end');name.oninput();name.focus()})))
   const desc=field('Descrição opcional',draft.description);desc.maxLength=2048;desc.oninput=()=>draft.description=desc.value
   const timer=make('select','')
   if(!isCommunity){
     for(const [v,label] of [[0,'Desativadas'],[86400,'24 horas'],[604800,'7 dias'],[7776000,'90 dias']])timer.add(new Option(label,v))
     main.append(make('p','','Mensagens temporárias'),timer)
     timer.value=draft.timer||0;timer.onchange=()=>draft.timer=timer.value
   }
   const prefs=make('details','');prefs.append(make('summary','',isCommunity?'Aprovação de membros':'Permissões do grupo'));main.append(prefs)
   const settings=draft.settings??=(isCommunity?{approval:true}:{edit:true,send:true,add:true,link:true,approval:false})
   for(const [k,label] of Object.entries({edit:'Editar dados do grupo',send:'Enviar mensagens',add:'Adicionar membros',link:'Convidar via link',approval:'Aprovar novos membros'})){
     if(isCommunity&&k!=='approval')continue
     const n=toggle(label,settings[k]??(k!=='approval'||isCommunity),prefs)
     n.onchange=()=>settings[k]=n.checked
   }
   if(!isCommunity&&picked.size)main.append(make('p','ncWarn','⚠ '+picked.size+' selecionados · '+[...picked.values()].map(p=>p.name).join(', ')))
   action(isCommunity?'Criar comunidade':'Criar grupo',async()=>{
     if(isCommunity&&!name.value.trim())throw Error('Informe o nome da comunidade.')
     stop();busy=true;d.inert=true;note.textContent='Criando…'
     try{
       const r=await request({kind:isCommunity?'community':'group',name:name.value,description:desc.value,settings:{...settings,...(isCommunity?{approval:settings.approval??true}:{})},photo:draft.photo,people:isCommunity?[]:[...picked.keys()],timer:Number(timer.value),confirmed:true})
       open(r)
       if(r.warnings.length||isCommunity||picked.size){
         const done=toolDialog(isCommunity?'Comunidade criada':'Grupo criado')
         done.append(make('p','',r.name+' · '+r.to))
         if(picked.size&&!isCommunity)done.append(make('p','','Confira os membros no grupo. A privacidade de cada contato pode impedir a inclusão.'))
         if(r.warnings.length)done.append(make('p','','Ajustes não confirmados · '+r.warnings.join(', ')))
       }
     }finally{busy=false;d.inert=false}
   })
 }
 d.append(head,main,note,foot);document.body.append(d)
 d.oncancel=e=>{if(busy)e.preventDefault()}
 d.onclose=()=>{stop();d.remove()}
 d.showModal();browse()
}
function emojiPicker(choose){
 const d=toolDialog('Escolha um emoji'),q=make('input',''),tabs=make('div','ncTabs'),grid=make('div','ncEmoji'),sets=emojiCatalog()
 q.placeholder='Pesquisar categoria ou colar emoji'
 d.append(q,tabs,grid)
 function draw(key){
   grid.replaceChildren()
   const text=q.value.toLowerCase().trim()
   const segmenter=new Intl.Segmenter()
   const items=/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(text)?[text]:Object.entries(sets).filter(([name])=>text?name.toLowerCase().includes(text):key===name).map(([,x])=>x)
   for(const item of items)for(const {segment:x} of segmenter.segment(item)){
     if(!/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(x))continue
     grid.append(pvButton(x,()=>{choose(x);d.close()}))
   }
 }
 for(const key of Object.keys(sets)){const b=pvButton(key.split(' ')[0],()=>{q.value='';draw(key)});b.title=key;tabs.append(b)}
 q.oninput=()=>draw(Object.keys(sets)[0]);q.oninput();q.focus()
}
