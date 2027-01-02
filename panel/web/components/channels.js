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
 .chPage article{position:relative;padding:0;gap:0;isolation:isolate;border-radius:0}
 .chPage .chScroll{scrollbar-color:#80888b66 transparent;min-height:0;overflow-x:hidden}
 .chPage .chTop{background:var(--bg);padding:9px 13px;gap:5px;border-bottom:1px solid #8882}
 .chPage .chIdentity{display:flex;align-items:center;gap:12px;text-align:left;background:transparent;padding:0 6px;overflow:hidden}
 .chIdentity .avatar{width:40px;height:40px;flex:none}
 .chIdentity span.grow{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-weight:600}
 .chIdentity small{font-weight:400;margin:2px 0 0;font-size:12px}
 .chPage .chIcon{background:transparent;padding:9px;flex:none}
 .chPage .chQuery{margin:8px 14px}
 .chPage .chFeed{position:relative;padding:8px clamp(8px,4vw,64px) 18px;overscroll-behavior:contain}
 .chPage .chWallpaper{position:absolute;inset:0;width:100%;height:100%;opacity:.075;pointer-events:none;z-index:-1}
 .chPage .chPost{box-sizing:border-box;max-width:600px;padding:11px 14px 8px;border-radius:5px 14px 14px;box-shadow:0 1px 2px #0002;line-height:1.42}
 .chPage .chPost :is(img,video){display:block;max-height:min(60vh,560px);width:100%;object-fit:contain;background:#0002;border-radius:9px;margin-bottom:8px}
 .chPage .chPost .messageUrl{color:#35c994;padding:0;background:none;white-space:normal;overflow-wrap:anywhere;text-align:left}
 .chPage .chPost .linkPreview{display:block;width:100%;border-radius:0;border-top:1px solid #8884;margin-top:10px;color:#31cc89;font-weight:600;background:transparent}
 .chPage .chDay{width:fit-content;margin:14px auto;padding:6px 13px;font-size:12px;background:var(--rail);border-radius:9px;color:var(--muted)}
 .chPage .chMeta{display:flex;align-items:center;gap:8px;margin-top:5px}
 .chPage .chMeta small{margin-left:auto;font-size:11px}
 .chPage .chReact{display:flex;gap:5px;align-items:center;background:var(--chat);padding:4px 9px;font-size:13px}
 .chPage .chJump{position:absolute;bottom:18px;right:20px;background:var(--rail);box-shadow:0 2px 10px #0005;font-weight:600}
 .chPage .chJump.new{background:#32d292;color:#062a1d}
 .chPage article:has(textarea) .chJump{bottom:96px}
 .chPage article>.stHead:not(.chTop){padding:8px;background:var(--bg)}
 .chPage .chPost .chReact:hover,.chPage .chIcon:hover{background:var(--selected)}
 .chPage .chTop .chBack{padding:6px}
 .chPage .chFeed:empty{text-align:center}
 .chPage .chTop .chIdentity:hover{background:transparent}
 .chPage .chTop .chIdentity:hover .grow{text-decoration:underline}
 .chPage .chTop .chIdentity small{text-decoration:none}
 .chBox .chContent button{overflow-wrap:anywhere}
 @media(max-width:760px){dialog.chPage[open]{grid-template-columns:1fr}.chPage:not(.inside) article,.chPage.inside section{display:none}.chPage .chBack{display:block}}
 `
 document.head.append(css)
 const call=(action,jid,data={})=>pvRequest('/channels',{action,jid,...data})
 const role=x=>({OWNER:'Criador',ADMIN:'Admin',SUBSCRIBER:'Seguindo',FOLLOWER:'Seguindo'})[x.role]||''
 const can=x=>['ADMIN','OWNER'].includes(x.role)
 const sub=x=>[role(x),x.count!=null?x.count+' seguidores':'',x.muted?'Silenciado':''].filter(Boolean).join(' · ')
 document.addEventListener('show-channel',e=>openChannels(e.detail))
 const seen=new Map()
 let dock
 function openChannels(target){
   if(dock?.open){dock.close();if(!target?.jid)return}
   const [d,h]=stDialog('stPick chPage','Canais')
   dock=d
   const rail=el('rail'),align=()=>{const left=Math.max(0,rail.getBoundingClientRect().right);d.style.left=left+'px';d.style.width='calc(100% - '+left+'px)'}
   d.style.cssText='position:fixed;top:0;z-index:45;box-sizing:border-box'
   const leave=e=>{if(!btn.contains(e.target))d.close()}
   const esc=e=>{if(e.key==='Escape'&&!document.querySelector('dialog:modal'))d.close()}
   const observer=new ResizeObserver(align);observer.observe(rail);align()
   btn.classList.add('chosen');rail.addEventListener('click',leave,true);document.addEventListener('keydown',esc)
   d.addEventListener('close',()=>{observer.disconnect();rail.removeEventListener('click',leave,true);document.removeEventListener('keydown',esc);if(dock===d)btn.classList.remove('chosen')})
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
   function channelPortrait(face,x){
     if(!x.picture)return
     const img=new Image()
     img.referrerPolicy='no-referrer';img.loading='lazy';img.alt=''
     img.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:50%'
     img.onerror=()=>{face.textContent=x.name.slice(0,1)}
     img.src=x.picture;face.replaceChildren(img)
   }
   function details(x){
     const [p,b]=popup('Dados do canal')
     const face=make('div','avatar',x.name.slice(0,1))
     face.style.cssText='width:78px;height:78px;margin:12px auto'
     channelPortrait(face,x);b.append(face)
     b.append(make('strong','',x.name),make('small','',sub(x)),linkedText({group:false},x.description||'Sem descrição'))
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
     for(const x of [...items].sort((a,b)=>(b.last?.t||0)-(a.last?.t||0)).filter(x=>norm(x.name).includes(norm(search.value)))){
       const row=stRow(x.name,x.last?.text||sub(x)||'Canal',()=>open(x))
       if(x.last){
         if(selected?.jid===x.jid&&!document.hidden)seen.set(x.jid,x.last.count)
         const n=x.last.count-(seen.get(x.jid)||0)
         const stamp=make('small','',new Date(x.last.t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+(n>0?' ● '+n:''))
         stamp.style.cssText='margin-left:auto;white-space:nowrap;color:'+(n>0?'var(--green)':'inherit')
         row.append(stamp)
       }
       channelPortrait(row.firstChild,x)
       row.classList.toggle('active',x.jid===selected?.jid);rows.append(row)
     }
   }
   async function open(item){
     const seq=++sequence
     selected=item;showPosts=null;draw();d.classList.add('inside')
     const bar=make('div','stHead chTop'),back=pvButton('←',empty,'chBack'),title=pvButton('',()=>details(selected),'grow chIdentity'),feed=make('div','chScroll chFeed'),q=make('input','chQuery')
     const wall=el('wall').cloneNode(true)
     wall.removeAttribute('id');wall.setAttribute('class','chWallpaper');wall.setAttribute('aria-hidden','true')
     wall.querySelector('defs')?.remove()
     function icon(label,path,fn){
       const button=pvButton('',fn,'chIcon')
       button.title=label;button.setAttribute('aria-label',label);button.append(stIcon(path,20));return button
     }
     function identity(x){
       const face=make('span','avatar',x.name.slice(0,1)),label=make('span','grow',x.name)
       channelPortrait(face,x)
       label.append(make('small','',x.count==null?role(x)||'Canal':Number(x.count).toLocaleString('pt-BR')+(Number(x.count)===1?' seguidor':' seguidores')))
       title.replaceChildren(face,label);title.title=x.name
     }
     identity(item)
     bar.append(back,title)
     q.placeholder='Pesquisar nas atualizações recentes';q.hidden=true
     const jump=pvButton('↓',()=>{feed.scrollTop=feed.scrollHeight;scrollState()},'chJump')
     jump.hidden=true;jump.title='Ir à última publicação';jump.setAttribute('aria-live','polite')
     let unread=0
     function scrollState(){
       const gap=feed.scrollHeight-feed.scrollTop-feed.clientHeight
       if(gap<45)unread=0
       jump.hidden=gap<100&&!unread
       jump.classList.toggle('new',!!unread)
       jump.textContent=unread?(unread===1?'1 nova atualização ↓':unread+' novas atualizações ↓'):'↓'
     }
     feed.onscroll=scrollState
     pane.replaceChildren(wall,bar,q,feed,jump);feed.textContent='Carregando…'
     try{
       const x=await call('info',item.jid)
       if(seq!==sequence||!d.open)return
       x.picture ||= item.picture
       selected=x;identity(x)
       const mute=x.muted?'Reativar notificações':'Silenciar'
       const bell=icon(mute,x.muted?'M3 3l18 18M9 5a6 6 0 0 1 9 5v3M6 8v4l-2 5h13m-7 3q2 3 4 0':'M6 10a6 6 0 0 1 12 0v3l2 4H4l2-4zm4 10q2 3 4 0',()=>change(null,x,mute,'mute',{mute:!x.muted}))
       const find=icon('Pesquisar','M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',()=>{
         q.hidden=!q.hidden
         if(q.hidden){q.value='';paint();find.focus()}else q.focus()
       })
       q.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();find.click()}}
       bar.append(bell,find,icon('Mais opções','M12 5v.5M12 12v.5M12 19v.5',()=>{
         const [p,b]=popup('Opções do canal')
         b.append(pvButton('Dados do canal',()=>{p.close();details(x)}))
         if(x.invite){
           const url='https://whatsapp.com/channel/'+x.invite
           b.append(pvButton('Compartilhar',async()=>{
             if(navigator.share)try{await navigator.share({title:x.name,url});return}catch(e){if(e.name==='AbortError')return}
             const field=make('input','');field.readOnly=true;field.value=url;b.append(field);field.select()
           }),pvButton('Copiar link',async e=>{
             const button=e.currentTarget
             try{await navigator.clipboard.writeText(url);button.textContent='Link copiado'}catch{button.textContent='Cópia indisponível'}
           }))
         }
         if(!can(x))b.append(pvButton('Deixar de seguir',()=>change(p,x,'Deixar de seguir','unfollow')))
       }))
       let posts=[],signature=''
       const paint=(added=0)=>{
         const bottom=feed.scrollHeight-feed.scrollTop-feed.clientHeight<45
         const offset=feed.scrollTop,anchor=[...feed.querySelectorAll('.chPost')].find(c=>c.offsetTop+c.offsetHeight>offset)
         const delta=anchor?anchor.offsetTop-offset:0
         if(!bottom&&!q.value)unread+=added
         const now=new Date(),yesterday=new Date(now)
         yesterday.setDate(now.getDate()-1)
         let day=''
         feed.replaceChildren()
         for(const post of posts.filter(a=>norm(a.text).includes(norm(q.value)))){
           const date=new Date(post.t),key=date.toDateString()
           if(post.t&&day!==key){
             day=key
             feed.append(make('div','chDay',key===now.toDateString()?'Hoje':key===yesterday.toDateString()?'Ontem':date.toLocaleDateString('pt-BR')))
           }
           const card=make('div','chPost')
           card.dataset.post=post.id
           const thumb=post.thumb?'data:image/jpeg;base64,'+post.thumb:''
           if(post.src||thumb){
             const video=post.kind==='Vídeo'&&post.src,media=make(video?'video':'img','')
             if(video){media.controls=true;media.preload='none';if(thumb)media.poster=thumb}
             else{media.loading='lazy';media.alt=post.kind;media.referrerPolicy='no-referrer'}
             media.style.aspectRatio='16/10'
             media.onerror=()=>{
               if(post.src&&thumb){const img=make('img','');img.src=thumb;img.alt='Miniatura';media.replaceWith(img)}
               else media.replaceWith(make('small','','Mídia indisponível'))
             }
             media.src=post.src||thumb;card.append(media)
           }
           const meta=make('div','chMeta'),time=make('small','',post.t?date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'')
           time.title=post.t?date.toLocaleString('pt-BR'):''
           card.append(linkedText({group:false},[post.src||thumb&&post.kind==='Foto'?'':post.kind,post.text].filter(Boolean).join('\n')))
           if(Number(post.id)){
             const reactions=post.reactions||[],total=reactions.reduce((n,r)=>n+r[1],0)
             const react=pvButton(total?reactions.slice(0,3).map(r=>r[0]).join(' ')+' '+total.toLocaleString('pt-BR'):'',()=>{
               const [p,b]=popup('Reagir à atualização')
               for(const emoji of ['❤️','👍','😂','😮','🙏'])b.append(pvButton(emoji,()=>change(p,x,'Reagir com '+emoji,'react',{emoji,id:Number(post.id)})))
             },'chReact')
             if(!total)react.append(stIcon('M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 10v1m6-1v1m-7 3q4 5 8 0',17))
             react.title=reactions.map(r=>r.join(' ')).join(' · ')||'Reagir'
             react.setAttribute('aria-label','Reagir · '+react.title)
             meta.append(react)
           }
           meta.append(time);card.append(meta);feed.append(card)
         }
         if(!feed.childElementCount)feed.append(make('div','chEmpty',q.value?'Nenhum resultado.':'Nenhuma atualização disponível.'))
         const same=anchor&&[...feed.querySelectorAll('.chPost')].find(c=>c.dataset.post===anchor.dataset.post)
         feed.scrollTop=q.value?0:bottom?feed.scrollHeight:same?same.offsetTop-delta:offset
         scrollState()
       }
       q.oninput=()=>paint()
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
         if(x.status)line.append(pvButton('Status',()=>input.value.trim()||file.files.length?publish('status','Publicar status do canal'):postStory({name:x.name,to:x.jid,channel:true})))
         pane.append(line)
       }
       showPosts=async()=>{
         lastFeed=Date.now()
         const data=await call('feed',x.jid)
         if(seq!==sequence)return
         const next=JSON.stringify(data.posts)
         if(signature!==next){
           const ids=new Set(posts.map(p=>p.id))
           const added=signature?data.posts.filter(p=>!ids.has(p.id)).length:0
           signature=next;posts=data.posts;paint(added)
         }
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
       if(selected&&target?.jid!==selected.jid&&!items.some(x=>x.jid===selected.jid))empty()
       else if(selected&&force&&!pane.querySelector('textarea')?.value&&!pane.querySelector('input[type=file]')?.files.length)await open(selected)
       else if(showPosts&&(changed||Date.now()-lastFeed>30000))await showPosts()
     }catch{note.textContent='Falha na atualização. Tentando novamente…'}
     finally{busy=false}
   }
   const add=pvButton('＋',lookup);add.title='Seguir canal'
   h.append(pvButton('↻',()=>refresh(true)),add)
   side.append(h,search,note,rows);d.append(side,pane)
   search.oninput=draw;empty();refresh().then(()=>{if(d.open&&target?.jid&&!selected)open(target)})
   const poll=setInterval(()=>{if(!document.hidden)refresh()},3000)
   d.addEventListener('close',()=>clearInterval(poll))
 }
}
