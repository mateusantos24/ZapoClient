function communityGlyph(type){
 const icons={
  plus:'<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
  idea:'<path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM9 20h6m-5 3h4"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.4"/><path d="m4 18 5-5 3 3 4-5 5 6"/>',
  camera:'<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  folder:'<path d="M3 5h7l2 2h9v12H3z"/>',
  smile:'<circle cx="12" cy="12" r="9"/><path d="M8 14q4 6 8 0M9 9v1m6-1v1"/>',
  change:'<path d="M19 10a7 7 0 1 0 0 5M19 5v5h-5"/>',
  remove:'<path d="M5 5l14 14M19 5 5 19"/>'
 }
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true')
 svg.innerHTML=icons[type]
 return svg
}
function openNewChat(start){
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
   d.classList.toggle('ncCommunity',name==='Nova comunidade')
   if(name==='Nova comunidade')arrow.replaceChildren(communityGlyph('back'))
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
 function examples(){
   const info=toolDialog('Exemplos de comunidades')
   for(const [title,text] of [['Escola','Avisos da direção, turmas e atividades esportivas.'],['Bairro','Comunicados, feira de trocas e eventos da praça.'],['Equipe','Projetos, encontros e um grupo para cada área.']]){
     info.append(make('h3','',title),make('p','',text))
   }
 }
 function community(){
   screen('Nova comunidade',start==='community'?()=>d.close():()=>browse())
   const intro=make('div','ncIntro'),art=make('div','ncArt')
   art.innerHTML='<svg viewBox="0 0 112 112" aria-hidden="true"><circle cx="54" cy="54" r="48" fill="#e5ffdc"/><g stroke="#163b32" stroke-width="1.6"><rect x="33" y="17" width="42" height="74" rx="6" fill="#fffaf0"/><path d="M40 33h28" stroke="#1dcc78" stroke-width="6"/><path d="M40 44h28M40 55h28M40 66h20" stroke="#a9e66a" stroke-width="6"/><circle cx="86" cy="85" r="20" fill="#27d682"/><g fill="none" stroke-linecap="round"><circle cx="84" cy="80" r="4"/><path d="M75 92q0-12 17-6M76 77a4 4 0 0 0 0 7m16-7a4 4 0 0 1 0 7M90 91h9m-4.5-4.5v9"/></g></g></svg>'
   intro.append(art,make('h2','','Criar comunidade'),make('p','','Reúna pessoas da escola, do bairro ou da equipe. Organize os grupos por assunto e envie avisos para todos.'),button('Exemplos de comunidades',examples,'ncLink'))
   main.append(intro)
   action('Começar',()=>details(true))
 }
 function details(isCommunity){
   screen(isCommunity?'Nova comunidade':'Novo grupo',isCommunity?community:()=>browse(true))
   const photo=button('',()=>options.hidden=!options.hidden,'ncPhoto'),options=make('div','ncOptions')
   if(isCommunity){
     const tip=button('',examples,'ncTip'),copy=make('span','','Confira exemplos de comunidades.')
     copy.append(make('strong','','Saiba mais'))
     tip.append(communityGlyph('idea'),copy);main.append(tip)
   }
   options.hidden=true;main.append(photo,options)
   function preview(){
     photo.replaceChildren()
     if(draft.photo){const img=make('img','');img.src='data:image/jpeg;base64,'+draft.photo;photo.append(img)}
     else if(isCommunity)photo.append(communityGlyph('image'),make('span','','Adicionar imagem da comunidade'))
     else photo.textContent='＋ Foto'
     if(isCommunity){
       photo.append(communityGlyph('change'))
       const remove=options.querySelector('.ncRemove')
       if(remove)remove.hidden=!draft.photo
     }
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
   if(isCommunity){
     const [upload,take,emoji,remove]=options.querySelectorAll('button')
     options.prepend(take)
     upload.textContent='Carregar foto ou figurinha'
     remove.className='ncRemove';remove.hidden=!draft.photo
     for(const [b,icon] of [[take,'camera'],[upload,'folder'],[emoji,'smile'],[remove,'remove']])b.prepend(communityGlyph(icon))
   }
   photo.onclick=()=>{options.hidden=!options.hidden;if(options.hidden){stop();camera.replaceChildren()}}
   const name=field(isCommunity?'Nome da comunidade':'Nome do grupo (opcional)',draft.name)
   name.maxLength=100;name.oninput=()=>draft.name=name.value
   if(!isCommunity)main.append(button('☺ Adicionar emoji',()=>emojiPicker(x=>{if(name.value.length+x.length<=100)name.setRangeText(x,name.selectionStart,name.selectionEnd,'end');name.oninput();name.focus()})))
   const desc=isCommunity?make('textarea',''):field('Descrição opcional',draft.description)
   if(isCommunity){
     desc.value=draft.description??'Boas-vindas! Aqui você pode participar dos grupos que mais interessam e acompanhar os avisos da comunidade.'
     desc.maxLength=2048
     for(const [input,title] of [[name,'Nome da comunidade'],[desc,'Descrição da comunidade']]){
       const wrap=make('div','ncField'),pick=button('',()=>emojiPicker(x=>{
         if(input.value.length-input.selectionEnd+input.selectionStart+x.length<=input.maxLength){
           input.setRangeText(x,input.selectionStart,input.selectionEnd,'end');input.oninput();input.focus()
         }
       }),'ncEmoji')
       pick.append(communityGlyph('smile'));pick.title='Inserir emoji'
       input.setAttribute('aria-label',title)
       if(input===desc)wrap.append(make('small','',title))
       wrap.append(input,pick);main.append(wrap)
     }
   }
   desc.maxLength=2048;desc.oninput=()=>draft.description=desc.value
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
 d.showModal();if(start==='community')community();else browse()
}
let emojiFiles
function emojiPicker(choose){
 const d=toolDialog('Escolha um emoji'),host=make('div','emojiLibrary')
 d.style.width='min(520px,96vw)'
 d.append(host)
 mountEmoji(host,x=>{choose(x);d.close()})
}
async function mountEmoji(host,choose){
 const key='emoji:'+sessions.id
 let recent=[],tone=0
 try{
   const saved=JSON.parse(localStorage.getItem(key))
   if(Array.isArray(saved?.recent))recent=saved.recent.slice(0,24)
   tone=Number(saved?.tone)||0
 }catch{}
 host.textContent='Carregando emojis…'
 try{
   emojiFiles??=Promise.all(['./emoji.json','./emoji-labels.json'].map(async url=>{
     const r=await fetch(url)
     if(!r.ok)throw Error()
     return r.json()
   }))
   const [data,labels]=await emojiFiles
   if(!host.isConnected)return
   const items=data.filter(e=>Number.isInteger(e.group)&&e.group!==2).sort((a,b)=>a.order-b.order)
   const tabs=make('div','emojiTabs'),bar=make('div','emojiSearch'),q=make('input',''),skin=make('select',''),grid=make('div','emojiScroll')
   q.placeholder='Pesquisar emoji';q.type='search';q.setAttribute('aria-label',q.placeholder)
   skin.setAttribute('aria-label','Tom de pele')
   ;['👋','👋🏻','👋🏼','👋🏽','👋🏾','👋🏿'].forEach((x,i)=>skin.add(new Option(x,i)))
   skin.value=tone
   bar.append(q,skin);host.replaceChildren(tabs,bar,grid)
   const groups=[[-1,'🕘','Recentes'],[0,'😀','Smileys e pessoas'],[3,'🐾'],[4,'🍔'],[6,'⚽'],[5,'🚗'],[7,'💡'],[8,'❤️'],[9,'🏁']]
   let active=recent.length?-1:0
   const save=()=>{try{localStorage.setItem(key,JSON.stringify({tone,recent}))}catch{}}
   function draw(){
     const text=norm(q.value.trim())
     grid.replaceChildren()
     for(const b of tabs.children)b.setAttribute('aria-pressed',String(!text&&+b.dataset.group===active))
     const list=active===-1&&!text?recent.map(emoji=>({emoji,label:'Recente'})):items
     let last=-1,count=0
     for(const e of list){
       const sub=labels.subgroups[e.subgroup]?.message||''
       if(text){
         if(!norm([e.label,e.emoji,sub,labels.groups[e.group]?.message,...(e.tags||[])].join(' ')).includes(text)&&!e.skins?.some(s=>s.emoji===text))continue
       }else if(active!==-1&&e.group!==active&&!(active===0&&e.group===1))continue
       if(last!==e.subgroup){
         last=e.subgroup
         grid.append(make('strong','',sub||'Recentes'))
       }
       const x=e.skins?.find(s=>s.emoji===text||!text.includes(e.emoji)&&s.tone===tone)?.emoji||e.emoji
       const b=pvButton(x,()=>{recent=[x,...recent.filter(y=>y!==x)].slice(0,24);save();choose(x)})
       b.title=e.label;b.setAttribute('aria-label',e.label);grid.append(b);count++
     }
     if(!count)grid.append(make('strong','',text?'Nenhum emoji encontrado.':'Seus emojis recentes aparecerão aqui.'))
     grid.scrollTop=0
   }
   for(const [id,x,name] of groups){
     const b=pvButton(x,()=>{active=id;q.value='';draw()})
     b.title=name||labels.groups[id].message;b.dataset.group=id;b.setAttribute('aria-label',b.title);tabs.append(b)
   }
   skin.onchange=()=>{tone=+skin.value;save();draw()}
   q.oninput=draw;draw();q.focus()
 }catch{emojiFiles=null;host.textContent='Não foi possível carregar os emojis locais.'}
}
