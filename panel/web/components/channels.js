{
 const btn=pvButton('',openChannels,'icon')
 btn.title='Canais';btn.setAttribute('aria-label','Canais')
 btn.append(stIcon('M21 11a9 9 0 0 1-12 8l-6 2 2-5a9 9 0 1 1 16-5M8 9q-2 2 0 4m8-4q2 2 0 4M12 10v2'))
 el('groups').before(btn)
 const css=make('style','','')
 css.textContent=`
 dialog.chPage[open]{display:grid;grid-template-columns:clamp(265px,25vw,380px) minmax(0,1fr);padding:0;margin:0;width:100vw;height:100dvh;max-width:none;max-height:none;border:0;background:var(--bg);color:inherit;font:15px "Segoe UI",sans-serif}
 .chPage section,.chPage article{display:flex;flex-direction:column;min-height:0;min-width:0;padding:14px;gap:12px}
 .chPage section{border-right:1px solid #8884}
 .chPage article{background:var(--chat)}
 .chPage button,.chBox button{font:inherit;cursor:pointer;border-radius:22px;color:inherit;background:var(--rail);padding:9px 14px}
 .chPage input,.chBox input,.chBox textarea,.chPage textarea{background:var(--rail);color:inherit;padding:12px 16px;border:0;border-radius:20px;font:inherit;min-width:0;resize:vertical}
 .chPage button:hover,.chPage .active{background:var(--selected)}
 .chPage .stHead{padding:0}
 .chPage .stHead strong,.chPage .grow{flex:1;min-width:0}
 .chPage .chScroll{overflow:auto;flex:1;scrollbar-width:thin}
 .chPage .stRow{padding:12px;width:100%;text-align:left;background:transparent;border-radius:12px}
 .chPage .stRow.active{background:var(--selected)}
 .chPage .chPost{background:var(--rail);margin:10px auto;max-width:510px;padding:16px;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5}
 .chPost img{width:100%;max-height:275px;object-fit:contain;border-radius:10px}
 .chPage small,.chBox small{display:block;color:var(--muted);margin:5px 0}
 .chPage .chGreen,.chBox .chGreen{background:#32d292;color:#08271b;font-weight:600}
 .chBox .chContent{display:grid;gap:12px;white-space:pre-wrap;overflow-wrap:anywhere}
 .chPage .chBack{display:none}
 .chPage .chEmpty{margin:auto;text-align:center;color:var(--muted)}
 @media(max-width:760px){dialog.chPage[open]{grid-template-columns:1fr}.chPage:not(.inside) article,.chPage.inside section{display:none}.chPage .chBack{display:block}}
 `
 document.head.append(css)
 const call=(action,jid,data={})=>pvRequest('/channels',{action,jid,...data})
 const role=x=>({OWNER:'Criador',ADMIN:'Admin',SUBSCRIBER:'Seguindo',FOLLOWER:'Seguindo'})[x.role]||''
 const can=x=>['ADMIN','OWNER'].includes(x.role)
 const sub=x=>[role(x),x.count!=null?x.count+' seguidores':'',x.muted?'Silenciado':''].filter(Boolean).join(' · ')
 function openChannels(){
   const [d,h]=stDialog('stPick chPage','Canais')
   const side=make('section',''),pane=make('article',''),rows=make('div','chScroll'),search=make('input',''),note=make('small','','Carregando canais…')
   search.placeholder='Pesquisar canais'
   let items=[],selected,rev=-1,busy=false,lastFeed=0,showPosts,sequence=0
   const popup=title=>{
     const [p]=stDialog('stPick chBox',title),body=make('div','chContent')
     p.append(body)
     d.addEventListener('close',()=>p.close(),{once:true})
     return [p,body]
   }
   function action(parent,x,title,task){
     const [p,b]=popup(title)
     const send=pvButton('Confirmar',async()=>{
       send.disabled=true
       try{
         await task()
         p.close();parent?.close()
         if(title==='Deixar de seguir'&&selected?.jid===x.jid)empty()
         await refresh(true)
       }catch{send.disabled=false;msg.textContent='Operação não confirmada. Confira o canal e as permissões.'}
     },'chGreen'),msg=make('small','')
     b.append(make('strong','',x.name),msg,send,pvButton('Cancelar',()=>p.close()))
   }
   const change=(p,x,title,type,args={})=>action(p,x,title,()=>call(type,x.jid,{confirmed:true,...args}))
   function lookup(){
     const [p,b]=popup('Seguir canal'),link=make('input',''),msg=make('small','')
     link.placeholder='https://whatsapp.com/channel/…'
     b.append(link,msg,pvButton('Consultar canal',async()=>{
       try{
         const x=await call('lookup',null,{link:link.value})
         if(items.some(y=>y.jid===x.jid)||can(x)){p.close();open(x)}
         else change(p,x,'Seguir canal','follow')
       }catch{msg.textContent='Confira o link do canal.'}
     },'chGreen'))
   }
   function details(x){
     const [p,b]=popup('Dados do canal')
     b.append(make('strong','',x.name),make('small','',sub(x)),make('div','',x.description||'Sem descrição'))
     if(x.invite)b.append(pvButton('Copiar link',async e=>{const button=e.currentTarget;try{await navigator.clipboard.writeText('https://whatsapp.com/channel/'+x.invite);button.textContent='Link copiado'}catch{button.textContent='Cópia indisponível'}}))
     b.append(pvButton(x.muted?'Reativar notificações':'Silenciar',()=>change(p,x,x.muted?'Reativar notificações':'Silenciar','mute',{mute:!x.muted})))
     if(!can(x)){b.append(pvButton('Deixar de seguir',()=>change(p,x,'Deixar de seguir','unfollow')));return}
     const name=make('input',''),desc=make('textarea','')
     name.value=x.name;desc.value=x.description||'';desc.rows=4
     b.append(make('strong','','Editar canal'),name,desc,pvButton('Salvar alterações',()=>change(p,x,'Editar canal','edit',{text:name.value,description:desc.value})))
     if(x.role==='OWNER'){
       const phone=make('input','');phone.placeholder='Telefone com DDI'
       b.append(phone,pvButton('Convidar admin',()=>change(p,x,'Convidar '+phone.value+' como admin','invite',{text:phone.value.trim()})))
     }
     const people=make('div','')
     b.append(pvButton('Ver seguidores',async()=>{
       try{const page=await call('followers',x.jid);people.replaceChildren(...page.map(y=>make('p','',[y.name,role(y)].filter(Boolean).join(' · '))))
         if(!page.length)people.textContent='Nenhum seguidor disponível.'
       }catch{people.textContent='Lista indisponível para esta conta.'}
     }),people)
   }
   function empty(){
     sequence++;selected=null;showPosts=null;d.classList.remove('inside')
     pane.replaceChildren(make('div','chEmpty','Selecione um canal para ver as atualizações.'))
     draw()
   }
   function draw(){
     rows.replaceChildren()
     for(const x of items.filter(x=>norm(x.name).includes(norm(search.value)))){
       const row=stRow(x.name,sub(x)||'Canal',()=>open(x))
       row.classList.toggle('active',x.jid===selected?.jid);rows.append(row)
     }
   }
   async function open(item){
     const seq=++sequence
     selected=item;showPosts=null;draw();d.classList.add('inside')
     const bar=make('div','stHead'),back=pvButton('←',empty,'chBack'),title=pvButton(item.name,()=>details(selected),'grow'),feed=make('div','chScroll'),q=make('input','')
     bar.append(back,title,pvButton('ⓘ',()=>details(selected)))
     q.placeholder='Pesquisar nas atualizações recentes'
     pane.replaceChildren(bar,q,feed);feed.textContent='Carregando…'
     try{
       const x=await call('info',item.jid)
       if(seq!==sequence||!d.open)return
       selected=x;title.textContent=x.name+' · '+sub(x)
       let posts=[],signature=''
       const paint=()=>{
         const bottom=feed.scrollHeight-feed.scrollTop-feed.clientHeight<70
         feed.replaceChildren()
         for(const post of posts.filter(a=>norm(a.text).includes(norm(q.value)))){
           const card=make('div','chPost')
           if(post.thumb){const img=make('img','');img.src='data:image/jpeg;base64,'+post.thumb;img.alt=post.kind;card.append(img)}
           card.append(make('div','',[post.kind,post.text].filter(Boolean).join('\n')),make('small','',post.t?new Date(post.t).toLocaleString('pt-BR'):''))
           if(Number(post.id))card.append(pvButton('Reagir',()=>{
             const [p,b]=popup('Reagir à atualização')
             for(const emoji of ['❤️','👍','😂','😮','🙏'])b.append(pvButton(emoji,()=>change(p,x,'Reagir com '+emoji,'react',{emoji,id:Number(post.id)})))
           }))
           feed.append(card)
         }
         if(!feed.childElementCount)feed.textContent='Nenhuma atualização disponível.'
         if(bottom)feed.scrollTop=feed.scrollHeight
       }
       q.oninput=paint
       if(can(x)){
         const line=make('div','stHead'),input=make('textarea','grow')
         input.rows=1;input.placeholder='Digite uma atualização'
         const file=make('input',''),notice=make('small','')
         file.type='file';file.accept='image/*,video/*,audio/*';file.hidden=true
         file.onchange=()=>{notice.textContent=file.files[0]?.name||''}
         line.append(file,pvButton('＋',()=>file.click()))
         pane.append(notice)
         const publish=(type,label)=>{
           const media=file.files[0],text=input.value.trim()
           if(!media&&!text)return
           if(media?.size>24*1024*1024){notice.textContent='Escolha um arquivo de até 24 MB.';return}
           action(null,x,label,async()=>{
             const data={text,confirmed:true}
             if(media){
               data.kind=media.type.split('/')[0]
               data.bytes=await new Promise((resolve,reject)=>{
                 const reader=new FileReader()
                 reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(media)
               })
             }
             await call(type,x.jid,data);input.value='';file.value='';notice.textContent=''
           })
         }
         line.append(input,pvButton('Publicar',()=>publish('post','Publicar no canal'),'chGreen'))
         if(x.status)line.append(pvButton('Status',()=>publish('status','Publicar status do canal')))
         pane.append(line)
       }
       showPosts=async()=>{
         lastFeed=Date.now()
         const data=await call('feed',x.jid)
         if(seq!==sequence)return
         const next=JSON.stringify(data.posts)
         if(signature!==next){signature=next;posts=data.posts;paint()}
       }
       await showPosts()
     }catch{if(seq===sequence)feed.textContent='Não foi possível abrir o canal. Selecione novamente.'}
   }
   async function refresh(force=false){
     if(!d.open||busy&&!force)return
     busy=true
     try{
       const data=await call('list',null,{force})
       if(!d.open)return
       const changed=rev!==data.rev;rev=data.rev
       if(JSON.stringify(items)!==JSON.stringify(data.items)){items=data.items;draw()}
       note.textContent=items.length?items.length+' canais':'Use + para seguir um canal.'
       if(selected&&!items.some(x=>x.jid===selected.jid))empty()
       else if(selected&&force&&!pane.querySelector('textarea')?.value&&!pane.querySelector('input[type=file]')?.files.length)await open(selected)
       else if(showPosts&&(changed||Date.now()-lastFeed>30000))await showPosts()
     }catch{note.textContent='Falha na atualização. Tentando novamente…'}
     finally{busy=false}
   }
   const add=pvButton('＋',lookup);add.title='Seguir canal'
   h.append(pvButton('↻',()=>refresh(true)),add)
   side.append(h,search,note,rows);d.append(side,pane)
   search.oninput=draw;empty();refresh()
   const poll=setInterval(()=>{if(!document.hidden)refresh()},3000)
   d.addEventListener('close',()=>clearInterval(poll))
 }
}
