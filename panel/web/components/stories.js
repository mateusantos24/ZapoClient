let storyRows=[],storyPanel,storyActivity
const storyKey=r=>'status:'+sessions.id+':'+r.j+':'+r.k
function resumeStory(rows){
 const key=localStorage.getItem('story-position:'+sessions.id+':'+rows[0].owner)
 const i=rows.findIndex(x=>storyKey(x)===key)
 return i<0?rows.find(fresh)||rows[0]:rows.slice(i+1).find(fresh)||rows.find(fresh)||rows[0]
}
const fresh=r=>!localStorage.getItem(storyKey(r))
const storyButton=pvButton('',()=>storyMenu(),'icon')
storyButton.title='Status'
storyButton.setAttribute('aria-label','Status')
const storyGlyph=stIcon('M12 6.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11M2.5 10A9.7 9.7 0 0 1 10 2.5M14 2.5A9.7 9.7 0 0 1 21.5 10M21.5 14A9.7 9.7 0 0 1 14 21.5M10 21.5A9.7 9.7 0 0 1 2.5 14')
storyGlyph.setAttribute('aria-hidden','true')
const storyDot=make('span','')
storyDot.style.cssText='position:absolute;right:5px;top:4px;width:8px;height:8px;border-radius:50%;background:#21c76b;box-shadow:0 0 0 2px var(--rail);pointer-events:none'
storyDot.hidden=true
storyButton.style.position='relative'
storyButton.append(storyGlyph,storyDot)
el('groups').before(storyButton)
function updateStories(rows,avatar=myStoryAvatar){
 clearTimeout(storyExpiryTimer)
 const now=Date.now()
 rows=rows.filter(r=>r.t>now-86400000)
 if(rows.length){
   const expires=rows.reduce((t,r)=>Math.min(t,r.t),Infinity)+86400000
   storyExpiryTimer=setTimeout(()=>updateStories(storyRows),Math.max(1,expires-now))
 }
 if(avatar!==myStoryAvatar){myStoryAvatar=avatar;storyPanel?.portrait?.()}
 if(!storyRows.length&&rows.length)for(const key of Object.keys(localStorage))if(key.startsWith('status:'+sessions.id+':')&&Number(localStorage.getItem(key))<Date.now()-86400000)localStorage.removeItem(key)
 const changed=JSON.stringify(rows)!==JSON.stringify(storyRows)
 storyRows=rows
 if(changed)document.dispatchEvent(new Event('story-change'))
 storyDot.hidden=!rows.some(fresh)
 storyButton.title=storyDot.hidden?'Status':'Status · Novas atualizações'
 storyButton.setAttribute('aria-label',storyButton.title)
 if(changed){lastList='';if(storyPanel?.open)storyPanel.render()}
}
function storyRing(face,c){
 const rows=storyRows.filter(r=>r.owner===c.to||!c.group&&[c.lid+'@lid',c.pn+'@s.whatsapp.net'].includes(r.owner))
 if(!rows.length)return
 face.style.outline='2px solid '+(rows.some(fresh)?'#21d684':'#7b8587')
 face.style.outlineOffset='2px'
 face.title='Ver status'
 face.onclick=e=>{e.stopPropagation();viewStory(resumeStory(rows))}
}
const storyStyle=make('style','',`
dialog.stScreen{margin:0;border:none;border-radius:0;width:100vw;height:100dvh;max-height:none;max-width:none;background:#161616;color:#fafafa;padding:0;font:14px "Segoe UI",sans-serif}
.stScreen[open]{display:flex}
dialog.stDock{position:fixed;top:0;z-index:45;box-sizing:border-box;background:var(--bg,#161616);color:inherit}
.stDock .stSide{width:100%;box-sizing:border-box;scrollbar-width:thin;scrollbar-color:#7776 transparent}
.stDock .stHome{display:none}
.stLoad{display:grid;gap:12px;justify-items:center;color:#c2ced0}.stLoad progress,.stPlayback{accent-color:#21cd89;width:100%;height:5px}
.stLoad progress{width:170px}
.stScreen button,.stPick button{background:transparent;color:inherit;padding:9px;border-radius:12px;font:inherit}
.stScreen button:hover,.stPick button:hover{background:#ffffff14}
.stScreen .stSide{width:clamp(305px,26vw,405px);overflow:auto;border-right:1px solid #373737;padding:16px 10px}
.stHead,.stRow,.stActions,.stFoot{display:flex;align-items:center;gap:12px}
.stHead{padding:0 6px 18px;font-weight:600}
.stHead strong{flex:1;font-size:19px}
.stScreen .stRow,.stPick .stRow{width:100%;padding:13px;text-align:left;gap:16px}
.stRow .avatar{flex:none;position:relative;display:grid;place-items:center;width:42px;height:42px;border-radius:50%;background:#18483c;outline-offset:2px}
.stRow .avatar img{width:100%;height:100%;border-radius:50%;object-fit:cover}

.stScreen .stHead button.stTool{padding:6px;border-radius:50%;display:grid;place-items:center}
.stScreen .stHead{gap:6px}
.stScreen .stRow:focus-visible{outline:2px solid #37ce91;outline-offset:-3px}
.stScreen .stRow .stPortrait{position:relative;flex:none;width:42px;height:42px}
.stPortrait .stBadge{position:absolute;right:-2px;bottom:-1px;display:grid;place-items:center;border-radius:50%;width:17px;height:17px;box-shadow:0 0 0 2px #161616;background:#22cf79;color:#102219}
.stScreen .stBadge svg{stroke-width:2.5}
.stSide .stMenu{position:absolute;right:12px;top:56px;z-index:3;background:#272929;padding:6px;border-radius:12px;box-shadow:0 5px 22px #0007}
.stSide .stMenu button{display:flex;gap:10px;align-items:center;width:100%;text-align:left;font-size:14px}
.stSide .stMenu button:focus-visible{outline:1px solid #29d989;outline-offset:-2px}
.stPrivacy .stHead strong{font-size:16px}
.stPrivacy>p,.stPrivacy>small{display:block;color:#aaa;margin:14px;font-size:13px;line-height:1.5}
.stPrivacy .stRow{padding-block:18px}
.stPrivacy .stRadio{flex:none;width:15px;height:15px;border:1.5px solid #999;border-radius:50%}
.stPrivacy [aria-checked=true] .stRadio{border-color:#21cf79;background:radial-gradient(circle,#21cf79 45%,transparent 49%)}
.stSide{position:relative}
.stReply,.stQuick{display:flex;align-items:center;gap:5px;width:100%}
.stReply input{flex:1;min-width:0;border:1px solid #8885;border-radius:24px;background:#ffffff0c;color:inherit;padding:11px 15px}
.stReply>button{background:#21cf79;color:#10251c;border-radius:50%;display:grid;place-items:center}
.stReply>button:disabled{opacity:.45}
.stReplyHint{display:block;color:#acb8bd;margin-top:10px}
.stQuick{justify-content:space-between;flex-wrap:wrap;margin:5px 0 10px}
.stQuick button{font-size:clamp(18px,4vw,24px);padding:5px;border-radius:50%;background:none}
.stQuick button:hover{background:#ffffff18}
.stRow>span:last-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.stRow small{display:block;margin-top:4px;font-weight:400;color:#b0b5b7;font-size:12px}
.stSide h4{font-size:12px;color:#a9acae;text-transform:uppercase;margin:26px 15px 9px}
.stHome{flex:1;display:grid;place-content:center;text-align:center;padding:20px}
.stHome h2{font-size:clamp(21px,2vw,30px);font-weight:400;margin:26px 0 0}
.stHome p{color:#aaa;font-size:14px}
.stActions{justify-content:center}
.stActions button{display:grid;gap:9px;justify-items:center;font-size:12px}
.stActions svg{background:#303030;border-radius:50%;padding:13px;box-sizing:content-box}
.stScreen svg,.stPick svg{display:block;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.stEditor{flex-direction:column;padding:16px!important;gap:12px}
.stEditor .stHead{padding:0}
.stEditor .stHead button,.stFoot button{background:#0002;border-radius:30px}
.stEditor .stHead button{font-size:19px}
.stEditor textarea{flex:1;min-height:54px;resize:none;text-align:center;align-content:center;background:transparent;color:white;font-size:clamp(26px,4vw,54px);outline:none;margin:0;border:0;padding:0 6vw}
.stEditor textarea::placeholder{color:#ffffff94}
.stEditor .stMedia{display:grid;place-items:center;flex:1;min-height:0;overflow:hidden}
.stEditor .stMedia:empty{display:none}
.stMedia>*{max-height:min(55dvh,calc(100dvh - 310px));object-fit:contain;max-width:90vw;border-radius:10px}
.stMedia:not(:empty)+textarea{font:17px "Segoe UI"!important;flex:0 0 44px;min-height:42px;padding:8px 14px;text-align:left;box-sizing:border-box;background:#ffffff12;border-radius:12px;width:min(680px,90%);align-self:center}
.stFoot{justify-content:space-between}
.stFoot button:first-child{border:1px solid #fffb;padding:10px 17px;max-width:75%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.stFoot button:last-child,.stPick .stDone{background:#21cf79;color:#062e20;border-radius:28px;padding:14px}
.stFoot button:disabled{opacity:.5}
dialog.stPick{background:#171717;border:1px solid #343434;width:min(380px,94vw);padding:16px;border-radius:16px;max-height:88dvh;box-shadow:0 12px 60px #0006;color:#fff}
.stPick .stHead strong{font-size:15px}
.stPick input[type=search]{margin:0 0 10px;background:#292929;color:white;border-radius:24px}
.stPick input[type=checkbox]{width:18px;height:18px;margin:0;accent-color:#21cf79}
.stPick .stRow{white-space:normal;margin:0;cursor:pointer}
.stPick .stRow:hover{background:#ffffff0c;border-radius:12px}
.stPick .stList{max-height:46dvh;overflow:auto}
.stPick .stDone{width:100%;margin-top:12px}
.stPick .stRow small{white-space:normal}
dialog.stView,dialog.stAsk{font:15px/1.45 "Segoe UI",sans-serif;background:#181c1f;color:#f3f6f7;border:1px solid #ffffff18;border-radius:22px;padding:20px;max-height:92dvh;overflow:auto;box-shadow:0 20px 90px #0008}
.stView button,.stAsk button{font:600 14px "Segoe UI",sans-serif}
.stView strong,.stAsk strong{font-size:18px;letter-spacing:-.35px}
.stView svg,.stAsk svg{stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}
.stView .stBar,.stAsk footer{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:14px;flex-wrap:wrap}
.stBar button,.stAsk footer button{display:flex;align-items:center;justify-content:center;gap:8px;border-radius:24px;padding:11px 16px;width:auto;margin:0}
.stBar .stDelete{color:#ff959d;background:#ff697416}
.stBar .stDelete:hover{background:#ff69742a}
.stAsk::backdrop{background:#050809a6;backdrop-filter:blur(5px)}
.stAsk p{color:#bdc7cc;overflow-wrap:anywhere;margin:12px 0 22px}
.stAsk footer{justify-content:flex-end}
.stAsk footer .approve{background:#42dfad;color:#071e17}
.stAsk footer .remove{background:#ff8089;color:#280609}
.stAsk .stBadge{display:grid;place-items:center;background:#ffffff0d;color:#ff959d;width:46px;height:46px;border-radius:50%;margin-bottom:14px;font-size:24px}
@media(max-width:720px){.stScreen .stSide{width:100%;border:0}.stHome{display:none}.stEditor{padding:9px!important}.stEditor .stHead{gap:3px}}
`)
document.head.append(storyStyle)
function stIcon(path,size=22){
 const n=document.createElementNS('http://www.w3.org/2000/svg','svg')
 n.setAttribute('viewBox','0 0 24 24');n.setAttribute('width',size);n.setAttribute('height',size)
 const p=document.createElementNS(n.namespaceURI,'path');p.setAttribute('d',path);n.append(p);return n
}
function stDialog(cls,title){
 const d=make('dialog',cls),h=make('div','stHead')
 d.setAttribute('aria-label',title)
 const close=pvButton('✕',()=>d.close());close.setAttribute('aria-label','Fechar')
 h.append(close,make('strong','',title))
 d.append(h);d.onclose=()=>d.remove();document.body.append(d);if(cls==='stScreen stDock'||cls==='stPick chPage')d.show();else d.showModal()
 return [d,h]
}
function stRow(name,sub,fn,avatar){
 const b=pvButton('',fn,'stRow'),face=make('span','avatar'),label=make('span','',name)
 paintAvatar(face,{name,avatar,color:'#214c43'})
 label.append(make('small','',sub));b.append(face,label);return b
}
let storyExpiryTimer
let myStoryAvatar
function chooseStoryChannel(){postStory({channel:true,name:'Selecionar canal'})}
async function pickStoryChannel(currentJid,select){
 const [p]=stDialog('stPick','Postar no canal')
 const note=make('small','','Buscando seus canais…'),list=make('div','stList')
 p.append(note,list)
 try{
   const {items}=await pvRequest('/channels',{action:'list'})
   const channels=items.filter(x=>['OWNER','ADMIN'].includes(x.role))
   note.textContent=channels.length?'Escolha um canal':'Nenhum canal como criador ou administrador nesta sessão.'
   for(const x of channels){
     const row=stRow(x.name,x.role==='OWNER'?'Criador':'Admin',async()=>{
       row.disabled=true
       try{
         const info=await pvRequest('/channels',{action:'info',jid:x.jid})
         if(!p.open)return
         if(!info.status){note.textContent=['OWNER','ADMIN'].includes(info.role)?'O módulo de publicação de Status não foi carregado.':'Apenas criadores e admins podem publicar neste canal.';return}
         p.close();select({name:info.name,to:x.jid,channel:true})
       }catch{note.textContent='Não foi possível verificar o canal.'}
       finally{row.disabled=false}
     })
     row.setAttribute('role','radio');row.setAttribute('aria-checked',String(currentJid===x.jid))
     row.prepend(make('span','',currentJid===x.jid?'◉':'○'))
     list.append(row)
   }
 }catch{note.textContent='Não foi possível carregar os canais desta sessão.'}
}
function storyMenu(c){
 updateStories(storyRows)
 if(storyPanel?.open){storyPanel.close();if(!c)return}
 const [d,h]=stDialog(c?'stScreen':'stScreen stDock',c?c.name:'Status')
 storyPanel=d
 if(!c){
   const side=el('sidebar'),rail=el('rail')
   const align=()=>{const rect=side.getBoundingClientRect();d.style.left=rect.left+'px';d.style.width=(rect.width||innerWidth)+'px'}
   const close=e=>{if(!storyButton.contains(e.target))d.close()}
   const escape=e=>{if(e.key==='Escape'&&!document.querySelector('dialog:modal')&&menu.hidden)d.close()}
   const watch=new ResizeObserver(align);watch.observe(side);align();side.inert=true
   storyButton.classList.add('chosen');storyButton.setAttribute('aria-expanded','true')
   rail.addEventListener('click',close,true);document.addEventListener('keydown',escape)
   d.addEventListener('close',()=>{watch.disconnect();side.inert=false;rail.removeEventListener('click',close,true);document.removeEventListener('keydown',escape);storyButton.classList.remove('chosen');storyButton.setAttribute('aria-expanded','false')})
 }
 const portraits=new Map(),faces=new Map()
 d.paintFaces=data=>{
   for(const [owner,avatar] of Object.entries(data)){
     if(!avatar||portraits.get(owner)===avatar)continue
     portraits.set(owner,avatar)
     const row=faces.get(owner)
     if(row)paintAvatar(row.face,{name:row.name,avatar,color:'#214c43'})
   }
 }
 void sync()
 const side=make('div','stSide'),home=make('div','stHome'),feed=make('div','')
 function tool(title,path,fn){
   const b=pvButton('',fn,'stTool')
   b.title=title;b.setAttribute('aria-label',title);b.append(stIcon(path,21));h.append(b)
   return b
 }
 const menu=make('div','stMenu')
 menu.hidden=true
 function hideMenu(){
   menu.hidden=true
   for(const b of h.querySelectorAll('.stTool'))b.setAttribute('aria-expanded','false')
 }
 function toggle(owner,rows){
   const wasOpen=owner.getAttribute('aria-expanded')==='true'
   hideMenu()
   if(wasOpen)return
   menu.replaceChildren()
   for(const [title,path,fn] of rows){
     const b=pvButton('',()=>{hideMenu();fn()})
     b.append(stIcon(path,17),make('span','',title));menu.append(b)
   }
   menu.hidden=false;owner.setAttribute('aria-expanded','true')
   menu.firstChild.focus()
 }
 if(!c){
   const more=tool('Mais opções','M12 5h.01M12 12h.01M12 19h.01',()=>toggle(more,[
     ['Modo de visualização','M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',()=>storyViewMode(d)],
     ['Privacidade do Status','M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',()=>storyPrivacy(d,side)]
   ]))
   more.firstChild.style.strokeWidth='3.5'
 }
 const add=tool('Adicionar status','M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M8 12h8M12 8v8',create)
 function create(){
   toggle(add,[
     ['Texto','M4 16 16 4l4 4L8 20H4zM14 6l4 4',()=>postStory(c,'')],
     ['Fotos e vídeos','M3 4h18v16H3zM3 17l7-7 4 4 3-3 4 5M16 8h1',()=>postStory(c,'image/*,video/*')],
     ['Áudio','M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4',()=>postStory(c,'audio/*')]
   ])
 }
 d.addEventListener('click',e=>{if(!e.target.closest('.stTool,.stMenu')&&!face.closest('button').contains(e.target))hideMenu()})
 d.addEventListener('cancel',e=>{if(!menu.hidden){e.preventDefault();hideMenu()}})
 function addRow(title,fn){
   const row=stRow(title,'Clique para adicionar uma atualização',fn)
   const wrap=make('span','stPortrait'),badge=make('span','stBadge')
   badge.append(stIcon('M5 12h14M12 5v14',13))
   wrap.append(row.firstChild,badge);row.prepend(wrap);side.append(row)
   return wrap.firstChild
 }
 side.append(h,menu)
 if(!c){
   const banner=pvButton('Modo oculto · sem recibos',()=>storyViewMode(d))
   banner.style.cssText='color:#46dc9b;font-size:13px;padding:6px 14px'
   banner.hidden=true
   side.append(banner)
   let revision=0
   d.setViewMode=hidden=>{revision++;banner.hidden=!hidden}
   statusRequest('viewMode').then(result=>{if(!revision)d.setViewMode(result.hidden)}).catch(()=>{})
 }
 const face=addRow(c?'Status do grupo':'Meu status',e=>{
   const mine=storyRows.filter(x=>x.owner==='me'&&x.t>Date.now()-86400000)
   if(c||!mine.length||e?.target?.closest('.stBadge'))return create()
   hideMenu();viewStory(resumeStory(mine),['me'])
 })
 function portrait(){
   const avatar=c?c.avatar:ownPhotoRemoved?null:profilePhoto||(!ownPhotoVersion&&myStoryAvatar)
   if(avatar)paintAvatar(face,{avatar,name:c?.name||'Meu status',color:'#214c43'})
   else face.replaceChildren(stIcon('M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M4 21v-1a8 6 0 0 1 16 0v1'))
 }
 d.portrait=portrait;portrait()
 if(!c){
   if(live&&!profilePhoto&&!ownPhotoRemoved)loadProfilePhoto(profileVersion)
   const retry=setInterval(()=>{
     if(d.open&&live&&!document.hidden&&!ownPhotoRemoved)loadProfilePhoto(profileVersion)
   },60000)
   d.addEventListener('close',()=>clearInterval(retry),{once:true})
 }
 if(!c){
   const channel=addRow('Adicionar status do canal',chooseStoryChannel)
   channel.style.color='#29db85'
   channel.replaceChildren(stIcon('M21 11a9 9 0 0 1-12 8l-6 2 2-5a9 9 0 1 1 16-5M8 9q-2 2 0 4m8-4q2 2 0 4M12 10v2'))
 }
 const directory=new Map()
 let loadingChannels=false,refreshAfter=0
 function loadChannelNames(){
   if(loadingChannels||!live||Date.now()<refreshAfter)return
   loadingChannels=true;refreshAfter=Date.now()+30000
   pvRequest('/channels',{action:'list'}).then(({items})=>{
     if(!d.open)return
     for(const x of items)directory.set(x.jid,x)
     d.render()
   }).catch(()=>{}).finally(()=>{loadingChannels=false})
 }
 let filter='all'
 if(!c){
   const tabs=make('div','line')
   tabs.style.cssText='flex-wrap:wrap;padding:6px 12px'
   for(const [id,label] of [['all','Todos'],['person','Contatos'],['group','Grupos'],['channel','Canais']]){
     const button=pvButton(label,()=>{
       filter=id
       for(const item of tabs.children)item.style.color=item===button?'var(--green)':''
       d.render()
     })
     if(id===filter)button.style.color='var(--green)'
     tabs.append(button)
   }
   side.append(tabs)
 }
 side.append(feed)
 h.tabIndex=-1;h.style.outline='none';h.focus({preventScroll:true})
 const mark=stIcon('M10 2a10 10 0 0 0-8 9m0 3a10 10 0 0 0 8 8m4 0a10 10 0 0 0 8-8m0-4a10 10 0 0 0-8-8M12 6a6 6 0 1 0 .01 0',54)
 mark.style.cssText='margin:auto;color:#666'
 const actions=make('div','stActions')
 for(const [title,path,accept] of [['Status de texto','M4 16 16 4l4 4L8 20H4zM14 6l4 4'],['Foto e vídeo','M3 7h4l2-3h6l2 3h4v13H3zM12 10a3 3 0 1 0 .01 0','image/*,video/*'],['Áudio','M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4','audio/*']]){
   const b=pvButton(title,()=>postStory(c,accept));b.prepend(stIcon(path));actions.append(b)
 }
 home.append(mark,make('h2','','Compartilhe atualizações de status'),make('p','','Fotos, vídeos, áudios e textos desaparecem após 24 horas.'),actions)
 d.append(side,home)
 d.render=()=>{
   d.ownerOrder=[];faces.clear();feed.replaceChildren()
   if(!c){
     const mine=storyRows.filter(x=>x.owner==='me'),last=mine.at(-1),line=face.closest('button')
     line.querySelector('small').textContent=last?(new Date(last.t).toDateString()===new Date().toDateString()?'Hoje':'Ontem')+' às '+new Date(last.t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' · '+mine.length:'Clique para adicionar uma atualização'
     face.style.outline=last?'2px solid #21cd89':'';line.querySelector('.stBadge').title='Adicionar status'
   }
   const owners=[...new Set(storyRows.slice().reverse().map(r=>r.owner))].filter(o=>o!=='me'&&(!c||o===c.to)&&(filter==='all'||filter===(o.endsWith('@newsletter')?'channel':o.endsWith('@g.us')?'group':'person')))
   if(!c&&(filter==='channel'||owners.some(o=>o.endsWith('@newsletter')&&!directory.has(o))))loadChannelNames()
   for(const unseen of [true,false]){
     let first=true
     for(const owner of owners){
       const rows=storyRows.filter(r=>r.owner===owner),r=rows.at(-1)
       if(rows.some(fresh)!==unseen)continue
       if(first)feed.append(make('h4','',unseen?'Recentes':'Visualizados'))
       first=false
       const channel=owner.endsWith('@newsletter'),meta=directory.get(owner)
       const title=meta?.name||(channel&&r.name==='Status'?'Canal':r.name)
       const b=stRow(title,(channel?'Canal · ':'')+(new Date(r.t).toDateString()===new Date().toDateString()?'Hoje':'Ontem')+' às '+new Date(r.t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' · '+rows.length,()=>viewStory({...resumeStory(rows),name:title}),portraits.get(owner)||contacts.get(owner)?.avatar)
       if(meta?.picture){
         const img=new Image()
         img.referrerPolicy='no-referrer';img.alt='';img.onload=()=>b.firstChild.replaceChildren(img);img.src=meta.picture
       }
       d.ownerOrder.push(owner)
       faces.set(owner,{face:b.firstChild,name:r.name})
       b.firstChild.style.outline='2px solid '+(unseen?'#20cf78':'#777')
       feed.append(b)
     }
   }
   if(!owners.length)feed.append(make('h4','',filter==='channel'?'Nenhum status de canal recebido nas últimas 24 horas':'Sem atualizações recentes'))
 }
 d.render()
}
const trashPath='M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'
function askStory(parent,title,detail,label,emoji){
 return new Promise(resolve=>{
   const modal=make('dialog','stAsk'),badge=make('div','stBadge',emoji||''),footer=make('footer','')
   modal.style.width='min(380px,92vw)'
   modal.setAttribute('aria-label',title)
   if(!emoji)badge.append(stIcon(trashPath))
   footer.append(pvButton('Cancelar',()=>modal.close()),pvButton(label,()=>modal.close('yes'),emoji?'approve':'remove'))
   modal.append(badge,make('strong','',title),make('p','',detail),footer)
   const dismiss=()=>modal.close()
   parent.addEventListener('close',dismiss)
   modal.onclose=()=>{parent.removeEventListener('close',dismiss);modal.remove();resolve(parent.open&&modal.returnValue==='yes')}
   document.body.append(modal);modal.showModal()
 })
}
const storyFormats={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov','audio/ogg':'ogg','audio/mpeg':'mp3','audio/mp4':'m4a','audio/aac':'aac','audio/webm':'webm','audio/wav':'wav'}
function storyDownload(url,type,time){
 const a=make('a','stDownload','Baixar')
 a.href=url
 a.download='status-'+new Date(time).toISOString().slice(0,19).replace(/:/g,'-')+'.'+(Object.hasOwn(storyFormats,type)?storyFormats[type]:'bin')
 a.title='Baixar mídia do status'
 a.style.cssText='display:inline-flex;align-items:center;justify-content:center;gap:6px;color:white;background:#0006;border-radius:20px;padding:8px 12px;text-decoration:none;font:600 13px system-ui'
 a.prepend(stIcon('M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',17))
 return a
}
function storyFullscreen(d,stage,nav){
 stage.classList.add('stZoomStage')
 const enter=pvButton('⛶',async()=>{
   stage.classList.add('stExpanded')
   try{await stage.requestFullscreen()}catch{}
   if(d.open&&stage.classList.contains('stExpanded'))exit.focus({preventScroll:true})
 },'stZoomButton')
 const exit=pvButton('×',restore,'stZoomExit')
 enter.title='Tela cheia';exit.title='Sair da tela cheia (Esc)'
 for(const button of [enter,exit])button.setAttribute('aria-label',button.title)
 function restore(){
   stage.classList.remove('stExpanded')
   if(document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{})
   if(d.open)enter.focus({preventScroll:true})
 }
 stage.addEventListener('fullscreenchange',()=>{
   if(document.fullscreenElement!==stage)restore()
 })
 d.addEventListener('cancel',e=>{
   if(stage.classList.contains('stExpanded')){e.preventDefault();restore()}
 })
 nav.append(enter);stage.append(exit)
}
function storyNeighbor(items,order,r,step){
 const active=items.filter(x=>x.t>Date.now()-86400000)
 const all=order.flatMap(owner=>active.filter(x=>x.owner===owner))
 const index=all.findIndex(x=>x.owner===r.owner&&x.k===r.k&&x.j===r.j)
 return index<0?undefined:all[index+step]
}
function sortedStoryActivity(activity,peer){
 return (activity||[]).filter(x=>peer!=='status@broadcast'||x.a!=='self')
   .sort((a,b)=>Number(!!b.emoji)-Number(!!a.emoji)||b.t-a.t)
}
async function viewStory(r,order,expanded=false){
 if(!order)order=storyPanel?.open&&storyPanel.ownerOrder?.includes(r.owner)?storyPanel.ownerOrder.slice():[r.owner]
 const d=toolDialog(r.name+' · '+new Date(r.t).toLocaleString('pt-BR'))
 d.classList.add('stView')
 d.style.cssText='width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;border:none;border-radius:0;padding:14px max(16px,calc((100vw - 680px)/2));box-sizing:border-box;background:#161717'
 const stage=make('div','','Carregando…'),note=make('small','')
 stage.style.cssText='display:grid;place-items:center;min-height:30vh;background:#121618;border-radius:15px;overflow:hidden'
 const rows=storyRows.filter(x=>x.owner===r.owner),i=rows.findIndex(x=>x.k===r.k&&x.j===r.j)
 let timer,url,drawReaction=()=>{},remaining=8500,started=0,paused=false
 const pause=pvButton('Pausar',()=>{
   paused=!paused
   pause.textContent=paused?'Continuar':'Pausar'
   const media=stage.querySelector('video,audio')
   if(media){if(paused)media.pause();else media.play().catch(()=>{});return}
   if(paused){clearTimeout(timer);remaining=Math.max(1,remaining-(performance.now()-started))}
   else resume()
 })
 pause.hidden=true
 function resume(){started=performance.now();timer=setTimeout(()=>jump(i+1),remaining)}
 let liveCaption,latestStory=r
 const refreshStory=items=>{
   const latest=items.find(x=>x.j===r.j&&x.k===r.k)
   if(!latest)return d.close()
   latestStory=latest
   if(liveCaption&&latest.edited){liveCaption.textContent=latest.caption;liveCaption.hidden=!latest.caption}
   const active=items.filter(x=>x.owner===r.owner)
   nav.children[1].textContent=(active.indexOf(latest)+1)+' / '+active.length
   nav.replaceChild(arrow(-1),nav.firstChild);nav.replaceChild(arrow(1),nav.children[2])
   drawReaction(latest)
   storyActivity?.(items)
 }
 document.addEventListener('story-change',onChange)
 function onChange(){refreshStory(storyRows)}
 d.addEventListener('close',()=>document.removeEventListener('story-change',onChange))
 const neighbor=step=>storyNeighbor(storyRows,order,r,step)
 const jump=n=>{
   if(!d.open)return
   const step=n>i?1:-1,target=neighbor(step)
   if(!target&&step<0)return
   const wide=stage.classList.contains('stExpanded')
   d.close()
   if(target)viewStory(target,order,wide)
 }
 const nav=make('div','line')
 function arrow(step){
   const target=neighbor(step),b=pvButton(step<0?'‹':'›',()=>jump(i+step),'stArrow')
   b.disabled=!target&&step<0
   b.title=!target&&step>0?'Finalizar':(step<0?'Anterior':'Próximo')+(target&&target.owner!==r.owner?' · '+target.name:'')
   b.setAttribute('aria-label',b.title)
   return b
 }
 nav.append(arrow(-1),make('span','expand',(i+1)+' / '+rows.length),arrow(1))
 d.addEventListener('keydown',e=>{
   if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.target.isContentEditable||e.target.closest('input,textarea,select'))return
   const step=['ArrowLeft','<'].includes(e.key)?-1:['ArrowRight','>'].includes(e.key)?1:0
   if(!step)return
   e.preventDefault();e.stopPropagation()
   if(!e.repeat)jump(i+step)
 },true)
 nav.append(pause);d.append(nav,stage,note)
 if(r.j.endsWith('@newsletter')){
   const menu=pvButton('⋮',()=>{
     if(!paused)pause.click()
     const [p]=stDialog('stPick','Status do canal')
     const close=()=>p.close()
     d.addEventListener('close',close,{once:true})
     p.addEventListener('close',()=>d.removeEventListener('close',close))
     const infoLine=make('small','','Verificando permissão…')
     p.append(infoLine)
     const remove=pvButton('Apagar',async()=>{
       p.close()
       if(!await askStory(d,'Apagar status do canal?',r.name+' · A remoção vale para todos os seguidores.','Apagar para todos'))return
       menu.disabled=true;note.textContent='Aguardando confirmação…'
       try{
         await pvRequest('/stories',{action:'delete',confirmed:true,j:r.j,k:r.k})
         d.close();sync()
       }catch{menu.disabled=false;note.textContent='Exclusão não confirmada. Confira o Status no WhatsApp.'}
     },'stDelete')
     remove.style.cssText='color:#ff8888;width:100%;text-align:left;padding:12px'
     remove.prepend(stIcon(trashPath,16))
     const show=()=>{remove.hidden=!allowed;infoLine.hidden=allowed;infoLine.textContent='Exclusão disponível para admins e criadores.'}
     remove.hidden=true;p.append(remove)
     if(allowed)show()
     permissions().then(show)
     p.append(pvButton('Ver canal',()=>{p.close();d.close();storyPanel?.close();document.dispatchEvent(new CustomEvent('show-channel',{detail:{jid:r.j,name:r.name}}))},'stDone'))
   })
   menu.title='Ações do canal';menu.setAttribute('aria-label',menu.title)
   nav.append(menu)
   let allowed=false
   async function permissions(){
     try{
       const info=await pvRequest('/channels',{action:'info',jid:r.j})
       allowed=['OWNER','ADMIN'].includes(info.role)
     }catch{allowed=false}
   }
   void permissions()
   const check=setInterval(()=>{if(!document.hidden)permissions()},30000)
   d.addEventListener('close',()=>clearInterval(check),{once:true})
 }
 const loading=make('div','stLoad'),wait=make('span','','Carregando status…'),bar=make('progress','')
 bar.setAttribute('aria-label','Carregando status');loading.append(bar,wait);stage.replaceChildren(loading)
 const since=Date.now(),pending=setInterval(()=>{wait.textContent='Carregando status · '+Math.floor((Date.now()-since)/1000)+' s'},1000)
 d.addEventListener('close',()=>clearInterval(pending))
 const expiry=setTimeout(()=>d.close(),Math.max(0,r.t+86400000-Date.now()))
 d.addEventListener('close',()=>{clearTimeout(timer);clearTimeout(expiry);stage.replaceChildren();if(url)URL.revokeObjectURL(url)})
 try{
   const data=await pvRequest('/stories',{action:'view',j:r.j,k:r.k});clearInterval(pending)
   if(!d.open)return
   stage.replaceChildren()
   let marked=false
   const receipt=make('small','stReceipt')
   receipt.setAttribute('role','status')
   receipt.style.cssText='display:block;margin:6px 0;color:var(--muted)'
   if(!r.m&&r.j==='status@broadcast')d.append(receipt)
   const seen=()=>{
     if(!d.open||marked)return
     if(document.hidden){
       const visible=()=>{if(!document.hidden){document.removeEventListener('visibilitychange',visible);seen()}}
       document.addEventListener('visibilitychange',visible)
       d.addEventListener('close',()=>document.removeEventListener('visibilitychange',visible),{once:true})
       return
     }
     marked=true
     if(!r.m&&r.j==='status@broadcast'){
       receipt.textContent='Confirmando visualização…'
       pvRequest('/stories',{action:'seen',j:r.j,k:r.k}).then(result=>{
         receipt.textContent=result.sent?'✓ Visualização enviada':result.reason==='hidden'?'Modo oculto · visualização apenas no painel':result.reason==='disabled'?'Confirmações de leitura desativadas':'Visualização apenas no painel'
       }).catch(()=>{receipt.textContent='Visualização não confirmada. Reabra o status para tentar novamente.'})
     }
     if(r.m&&r.j!=='status@broadcast'&&!r.activity?.some(x=>x.a==='self'))pvRequest('/stories',{action:'seen',j:r.j,k:r.k}).catch(()=>{})
     localStorage.setItem(storyKey(r),String(r.t))
     localStorage.setItem('story-position:'+sessions.id+':'+r.owner,storyKey(r))
     list();storyPanel?.render();updateStories(storyRows)
     pause.hidden=false
     if(!data.kind||data.kind==='image')resume()
   }
   if(data.kind){
     const media=make(data.kind==='image'?'img':data.kind,'')
     media.style.cssText='width:100%;max-height:max(35vh,calc(100dvh - 300px));object-fit:contain'
     const type=Object.hasOwn(storyFormats,data.mime)&&data.mime.startsWith(data.kind+'/')?data.mime:{image:'image/jpeg',video:'video/mp4',audio:'audio/ogg'}[data.kind]
     url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data.bytes),v=>v.charCodeAt(0))],{type}))
     media.onerror=()=>note.textContent='Formato indisponível.'
     if(data.kind==='image')media.onload=seen
     else{
       const progress=make('progress','stPlayback');progress.setAttribute('aria-label','Progresso do status');nav.after(progress)
       media.controls=true;media.autoplay=true;media.onended=()=>jump(i+1)
       media.onwaiting=()=>{wait.textContent='Carregando mídia…';stage.append(loading)}
       media.onplaying=()=>{loading.remove();seen()}
       media.ontimeupdate=()=>{if(Number.isFinite(media.duration)&&media.duration>0){progress.max=media.duration;progress.value=media.currentTime}}
     }
     media.src=url;stage.append(media)
     nav.append(storyDownload(url,type,r.t))
   }else{stage.style.background='#'+((data.bg||0xff148a64)&0xffffff).toString(16).padStart(6,'0');seen()}
   const caption=liveCaption=make('p','',latestStory.caption??data.text??'')
   caption.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;text-align:center;color:white;padding:14px;font-size:'+(data.kind?15:25)+'px'
   caption.hidden=!caption.textContent;stage.append(caption)
   if(data.kind!=='audio'){
     storyFullscreen(d,stage,nav)
     stage.append(arrow(-1),arrow(1))
     if(expanded){stage.classList.add('stExpanded');stage.querySelector('.stZoomExit').focus()}
   }
   if(r.m){
     let sheet,body,head,current=r
     const totals=pvButton('',()=>{
       clearTimeout(timer)
       stage.querySelector('video,audio')?.pause()
       ;[sheet,head]=stDialog('stPick','Visualizações')
       body=make('div','stList')
       sheet.append(body)
       paint()
     },'stTotals')
     totals.style.cssText='border-radius:30px;background:#203b34;color:white;padding:12px 18px;align-self:center'
     function paint(){
       const viewers=sortedStoryActivity(current.activity,r.j),n=viewers.length
       totals.textContent=n+(n===1?' visualização':' visualizações')+'   ·   '+viewers.filter(x=>x.emoji).length+' 💚'
       totals.prepend(stIcon('M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',19))
       if(!sheet?.open)return
       head.querySelector('strong').textContent=totals.textContent
       const top=body.scrollTop
       body.replaceChildren()
       for(const x of viewers){
         const row=stRow(x.name,new Date(x.t).toLocaleString('pt-BR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}),()=>{},contacts.get(x.a)?.avatar)
         row.tabIndex=-1
         row.style.cursor='default'
         const icon=make('b','',x.emoji)
         icon.style.marginLeft='auto'
         row.append(icon)
         body.append(row)
       }
       body.scrollTop=top
     }
     const refresh=items=>{
       current=items.find(x=>x.j===r.j&&x.k===r.k)
       if(!current)return d.close()
       paint()
     }
     storyActivity=refresh
     d.addEventListener('close',()=>{sheet?.close();if(storyActivity===refresh)storyActivity=null})
     const bar=make('div','stBar')
     bar.append(totals);d.append(bar)
     if(r.canDelete){
       const remove=pvButton('Apagar status',async()=>{
       clearTimeout(timer)
       stage.querySelector('video,audio')?.pause()
       if(!await askStory(d,'Apagar status?',r.name+' · Esta atualização será removida para todos que receberam o status.','Apagar para todos'))return
       remove.disabled=true
       try{await pvRequest('/stories',{action:'delete',confirmed:true,j:r.j,k:r.k});d.close();sync()}
       catch{remove.disabled=false;note.textContent='Exclusão não confirmada. Confira no celular.'}
       },'stDelete')
       remove.prepend(stIcon(trashPath,18));bar.append(remove)
     }
     paint()
   }
   if(!r.j.endsWith('@newsletter')&&(!r.m||r.j!=='status@broadcast')){
     const personal=r.j==='status@broadcast'
     const reactions=make('div','line')
     let selected='',busy=false,latestTime=0
     const retry=pvButton('Repetir retirada',()=>react(''))
     retry.hidden=true
     d.append(retry)
     async function react(emoji){
       if(busy||!d.open)return
       busy=true
       reactions.inert=true;retry.disabled=true
       clearTimeout(timer)
       const request={action:'react',j:r.j,k:r.k,emoji}
       try{
         note.textContent=emoji?'Enviando reação…':'Solicitando retirada…'
         let result=await pvRequest('/stories',request)
         if(result.confirmHidden){
           stage.querySelector('video,audio')?.pause()
           if(!await askStory(d,'Reagir no modo oculto?','O autor verá sua reação e saberá que você abriu o status.','Enviar reação',emoji)){
             note.textContent='';return
           }
           result=await pvRequest('/stories',{...request,confirmHidden:true})
         }
         if(!result.ok)throw Error()
         if(!d.open)return
         drawReaction({activity:[{a:'self',emoji:result.emoji??emoji,rt:result.rt||Date.now()}]})
         note.textContent=selected?'Reação enviada. Toque de novo para retirar.':'Pedido de retirada enviado.'
         sync()
       }catch{
         note.textContent=emoji?'Reação não confirmada.':'Retirada não confirmada.'
         if(!emoji)retry.hidden=false
       }finally{busy=false;reactions.inert=false;retry.disabled=false}
     }
     drawReaction=item=>{
       const own=item.activity?.find(x=>x.a==='self')
       if((own?.rt||0)<latestTime)return
       latestTime=own?.rt||0
       selected=own?.emoji||''
       retry.hidden=true
       reactions.replaceChildren()
       for(const icon of personal?['💚']:new Set(['💚','❤️','😂','😮','👏','🔥',selected].filter(Boolean))){
         const active=icon===selected
         const btn=pvButton(icon,()=>react(active?'':icon))
         btn.setAttribute('aria-pressed',String(active))
         btn.title=personal?(active?'Descurtir status':'Curtir status'):active?'Retirar reação':'Reagir com '+icon
         btn.style.cssText='border-radius:50%;padding:7px;font-size:19px;'+(active?'outline:2px solid #26d98e;background:#18483c':'')
         reactions.append(btn)
       }
     }
     reactions.style.cssText='flex-wrap:wrap;justify-content:center;gap:8px'
     drawReaction(storyRows.find(x=>x.j===r.j&&x.k===r.k)||r)
     if(!personal)d.append(reactions)
     else{
       const form=make('div','stReply'),input=make('input',''),quick=make('div','stQuick')
       input.placeholder='Responder no privado…';input.maxLength=2000
       input.setAttribute('aria-label','Resposta privada ao status')
       let replying=false
       function pause(){clearTimeout(timer);stage.querySelector('video,audio')?.pause()}
       const send=pvButton('',()=>reply(input.value,true))
       send.append(stIcon('M3 3l18 9-18 9 4-9zM7 12h14',19))
       send.title='Enviar resposta privada';send.setAttribute('aria-label',send.title)
       send.disabled=true
       input.onfocus=pause
       input.oninput=()=>send.disabled=!input.value.trim()
       input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();send.click()}}
       async function reply(value,typed=false){
         const text=value.trim()
         if(!text||replying||!d.open)return
         pause();replying=true;quick.inert=true;input.readOnly=true;send.disabled=true
         const request={action:'reply',j:r.j,k:r.k,text}
         note.textContent='Enviando resposta privada…'
         try{
           let result=await pvRequest('/stories',request)
           if(result.confirmHidden){
             if(!await askStory(d,'Responder no modo oculto?','O autor receberá sua mensagem no privado, com o status citado.','Enviar resposta','💬')){
               note.textContent='';return
             }
             result=await pvRequest('/stories',{...request,confirmHidden:true})
           }
           if(!result.ok)throw Error()
           if(typed)input.value=''
           note.textContent='Resposta enviada no privado com o status citado.'
           sync()
         }catch{note.textContent='Envio não confirmado. Confira a conversa antes de repetir.'}
         finally{replying=false;quick.inert=false;input.readOnly=false;input.oninput()}
       }
       for(const emoji of ['😍','😂','😮','😢','🥳','🔥','🥵','🤤']){
         const b=pvButton(emoji,()=>reply(emoji))
         b.title='Enviar '+emoji+' no privado';b.setAttribute('aria-label',b.title)
         quick.append(b)
       }
       form.append(input,send,reactions)
       d.append(make('small','stReplyHint','Resposta privada · cita este status'),quick,form)
     }
   }
 }catch{clearInterval(pending);note.textContent='Status expirado ou indisponível.';stage.remove()}
}
async function prepareStoryFile(f,d,note){
 const max=24*1024*1024,kind=f.type.split('/')[0]
 if(!f.size||!['image','audio','video'].includes(kind))throw Error('Escolha uma imagem, um vídeo ou um áudio.')
 if(kind==='audio'||kind==='image'&&f.size<=max)return f
 if(kind==='image'){
   const img=await createImageBitmap(f)
   const canvas=document.createElement('canvas'),scale=Math.min(1,2048/Math.max(img.width,img.height))
   canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale)
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close()
   note.textContent='Imagem reduzida para JPEG. Confira a prévia.'
   return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.88))
 }
 const v=document.createElement('video')
 v.muted=true;v.playsInline=true;v.preload='auto'
 const src=URL.createObjectURL(f)
 let stream,rec,timer
 try{
   await new Promise((ok,fail)=>{
     timer=setTimeout(()=>fail(Error('Tempo esgotado ao abrir o vídeo.')),15000)
     v.onloadedmetadata=ok;v.onerror=()=>fail(Error('Vídeo incompatível. Escolha um MP4.'));v.src=src
   })
   clearTimeout(timer)
   if(!Number.isFinite(v.duration)||!v.duration)throw Error('Não foi possível verificar a duração.')
   if(v.duration<=90&&f.size<=max)return f
   if(!v.captureStream||!window.MediaRecorder||!MediaRecorder.isTypeSupported('video/mp4'))throw Error('Use um navegador com gravação MP4 ou escolha um vídeo de até 90 s e 24 MB.')
   const limit=v.duration>90?80:v.duration,parts=[]
   stream=v.captureStream()
   rec=new MediaRecorder(stream,{mimeType:'video/mp4',videoBitsPerSecond:1600000,audioBitsPerSecond:96000})
   rec.ondataavailable=e=>parts.push(e.data)
   await new Promise((ok,fail)=>{
     rec.onstop=ok;rec.onerror=()=>fail(Error('Falha ao comprimir o vídeo.'))
     v.onerror=()=>fail(Error('Falha ao ler o vídeo.'))
     v.onended=()=>{if(rec.state==='recording')rec.stop()}
     const start=Date.now()
     timer=setInterval(()=>{
       if(!d.open||Date.now()-start>120000)return fail(Error('Processamento interrompido.'))
       note.textContent='Preparando vídeo · '+Math.floor(v.currentTime)+' / '+Math.ceil(limit)+' s'
       if(v.currentTime>=limit&&rec.state==='recording')rec.stop()
     },100)
     rec.start();v.play().catch(fail)
   })
   note.textContent=v.duration>90?'Recorte automático · primeiros 1min20s. Confira a prévia.':'Vídeo comprimido. Confira a prévia.'
   return new Blob(parts,{type:'video/mp4'})
 }finally{
   clearTimeout(timer);clearInterval(timer)
   if(rec?.state==='recording')rec.stop()
   stream?.getTracks().forEach(track=>track.stop())
   v.pause();v.removeAttribute('src');URL.revokeObjectURL(src)
 }
}
const storyModes=['Meus contatos','Meus contatos, exceto…','Compartilhar somente com…','💜 Amigos próximos']
function storyPick(i,review,people,sets,selected,publish,onSave,required=false){
   const [p]=stDialog('stPick',review?'Confirmar publicação':storyModes[i])
   const choices=new Set(sets[i]),q=make('input',''),list=make('div','stList')
   q.type='search';q.placeholder='Pesquisar nome ou número'
   const rows=review?selected():i===1?people.filter(p=>p.saved):people
   const done=pvButton('',()=>{
     p.close()
     if(review)return publish(rows.map(p=>p.pn))
     onSave(choices)
   },'stDone')
   function count(){done.disabled=required&&!choices.size;done.textContent=review?'Publicar para '+rows.length+(rows.length===1?' contato':' contatos'):'Salvar · '+choices.size+(i===1?' excluídos':' selecionados')}
   function render(){
     list.replaceChildren()
     for(const person of rows.filter(x=>norm(x.name+' '+x.pn).includes(norm(q.value)))){
       const row=make('label','stRow'),box=make('input',''),name=make('span','',person.name)
       name.append(make('small','','+'+person.pn))
       box.type='checkbox';box.checked=choices.has(person.pn)
       box.onchange=()=>{if(box.checked)choices.add(person.pn);else choices.delete(person.pn);count()}
       if(!review)row.append(box)
       row.append(name);list.append(row)
     }
     if(!list.childElementCount)list.append(make('p','','Nenhum contato encontrado.'))
   }
   q.oninput=render;count();render();p.append(q,list,done);q.focus()
 }

const statusRequest=(action,data={})=>pvRequest('/stories',{j:'status@broadcast',action,...data})
async function storyViewMode(panel){
 const [dialog]=stDialog('stPick','Modo de visualização')
 const options=make('div',''),note=make('small','','Consultando preferência…')
 dialog.append(options,note)
 try{
   const state=await statusRequest('viewMode')
   if(!dialog.open)return
   panel.setViewMode(state.hidden)
   note.textContent='Vale só para esta sessão do painel. Reações continuam visíveis ao autor. Recibos já enviados não podem ser desfeitos.'
   for(const [hidden,label,detail] of [
     [false,'Marcar visualização','Envia o recibo se as confirmações de leitura estiverem ativadas no WhatsApp.'],
     [true,'Modo oculto','Move para Visualizados apenas neste painel, sem enviar o recibo ao autor.']
   ]){
     const row=stRow(label,detail,async()=>{
       options.inert=true
       try{
         const saved=await statusRequest('setViewMode',{hidden})
         panel.setViewMode(saved.hidden)
         dialog.close()
       }catch{options.inert=false;note.textContent='Não foi possível salvar. Tente novamente.'}
     })
     row.setAttribute('aria-pressed',String(state.hidden===hidden))
     const radio=make('span','',state.hidden===hidden?'◉':'○')
     radio.style.cssText='font-size:22px;color:'+(state.hidden===hidden?'#22ce78':'#888')
     row.firstChild.replaceWith(radio)
     options.append(row)
   }
 }catch{note.textContent='Não foi possível carregar a preferência desta sessão.'}
}
async function storyPrivacy(d,side){
 const pane=make('div','stSide stPrivacy'),header=make('div','stHead')
 const back=pvButton('',()=>{pane.replaceWith(side);side.querySelector('.stTool')?.focus()})
 back.setAttribute('aria-label','Voltar');back.append(stIcon('M20 12H4m7-7-7 7 7 7',19))
 header.append(back,make('strong','','Privacidade do Status'))
 const note=make('small','','Consultando contatos…'),items=make('div','')
 pane.append(header,make('p','','Quem pode ver seu status no WhatsApp?'),items,note)
 side.replaceWith(pane)
 try{
   const [people,state]=await Promise.all([statusRequest('contacts'),statusRequest('audience')])
   if(!pane.isConnected)return
   const sets=storyModes.map(()=>new Set())
   if(state.mode!==null)sets[state.mode]=new Set(state.people)
   let saving=false
   function render(){
     items.replaceChildren()
     const counts=[people.filter(p=>p.saved).length+' contatos salvos no painel',sets[1].size+' excluídos',sets[2].size+' selecionados',sets[3].size+' selecionados']
     storyModes.forEach((label,i)=>{
       const row=stRow(label,state.mode===i?counts[i]:['Compartilhar com todos os seus contatos','Escolher quem fica de fora','Escolher quem pode ver','Selecionar amigos próximos'][i],()=>{
         if(saving)return
         if(!i)return save(i,new Set())
         storyPick(i,false,people,sets,null,null,choices=>save(i,choices),true)
       })
       row.setAttribute('role','radio');row.setAttribute('aria-checked',String(i===state.mode))
       row.firstChild.replaceWith(make('span','stRadio'));items.append(row)
     })
     note.textContent=state.mode===null?'Nenhuma escolha salva neste painel. A configuração atual do celular não está disponível para consulta.':'Última escolha salva neste painel. Alterações feitas no celular podem ser diferentes.'
   }
   async function save(i,choices){
     if(saving||!confirm('Alterar a privacidade dos próximos status no WhatsApp para “'+storyModes[i]+'”'+(i?' ('+choices.size+' contatos)':'')+'?'))return
     saving=true;back.disabled=true;items.inert=true;note.textContent='Salvando…'
     try{
       await statusRequest('setAudience',{mode:i,people:[...choices],account:state.account,confirmed:true})
       state.mode=i;sets[i]=choices;render()
     }catch{note.textContent='Alteração não confirmada. Confira a privacidade no celular.'}
     finally{saving=false;back.disabled=false;items.inert=false}
   }
   items.setAttribute('role','radiogroup');render()
 }catch{note.textContent='Não foi possível consultar os contatos desta sessão.'}
}
function postStory(c,accept){
 const [d,h]=stDialog('stScreen stEditor',c?.name||'Meu status')
 const file=make('input',''),text=make('textarea',''),media=make('div','stMedia'),foot=make('div','stFoot'),note=make('div','')
 const modes=storyModes
 const sets=modes.map(()=>new Set())
 let people=[],mode=2,shade=0,font=0,ready=false
 const palette=['#cd5266','#785987','#15775e','#355ea0','#904b30','#222831']
 const fonts=['Segoe UI','Georgia','cursive','monospace']
 const selected=()=>people.filter(p=>mode===0?p.saved:mode===1?p.saved&&!sets[mode].has(p.pn):sets[mode].has(p.pn))
 const audience=pvButton('',()=>{
   if(c?.channel)pickStoryChannel(c.to,next=>{c=next;h.querySelector('strong').textContent=c.name;refresh()})
   else if(!c)privacy()
 })
 function refresh(){audience.textContent=c?'◉  '+c.name:'◉  '+modes[mode]+' ('+selected().length+')'}
 function privacy(){
   if(!ready){note.textContent='Aguarde o carregamento dos contatos.';return}
   const [p,head]=stDialog('stPick','Privacidade do status')
   p.append(make('small','',ready?'Quem pode ver esta publicação? Lista local do painel.':'Contatos indisponíveis.'))
   modes.forEach((label,i)=>{
     const row=stRow(label,[people.filter(p=>p.saved).length+' contatos salvos no painel',sets[1].size+' excluídos',sets[2].size+' selecionados',sets[3].size+' selecionados para esta publicação'][i],()=>{
       p.close()
       if(i===0){mode=0;refresh()}else pick(i)
     })
     row.firstChild.replaceWith(make('i','',mode===i?'◉':'○'))
     row.firstChild.style.cssText='font-size:22px;color:'+(mode===i?'#22ce78':'#888')
     p.append(row)
   })
 }
 function pick(i,review=false){
   storyPick(i,review,people,sets,selected,publish,choices=>{sets[i]=choices;mode=i;refresh()})
 }
 file.type='file';file.accept=accept||'image/*,video/*,audio/*';file.hidden=true
 text.placeholder='Digite sua atualização de status';text.maxLength=700
 d.style.background=palette[shade]
 function tool(title,label,fn){
   const b=pvButton(label,fn);b.title=title;b.setAttribute('aria-label',title);h.append(b)
 }
 tool('Adicionar mídia','＋',()=>file.click())
 tool('Emoji','☺',()=>{
   const [p]=stDialog('stPick','Emoji')
   for(const emoji of '😀 😂 🥹 🥰 😍 🤩 😎 😭 🙏 👏 🔥 💚 ❤️ 💜 ✨ 🎂 🎉 🦋 🌻 🌙'.split(' '))p.append(pvButton(emoji,()=>{text.setRangeText(emoji,text.selectionStart,text.selectionEnd,'end');text.dispatchEvent(new Event('input'));p.close();text.focus()}))
 })
 tool('Fonte','Aa',()=>text.style.fontFamily=fonts[++font%fonts.length])
 tool('Cor de fundo','◉',()=>d.style.background=palette[++shade%palette.length])
 let selectedMedia,processing=false
 text.placeholder='Digite ou cole uma foto ou vídeo com Ctrl+V'

 const queue=[],strip=make('div',''),meter=make('progress','')
 let active=-1,publishing=false
 meter.hidden=true;meter.setAttribute('aria-label','Status confirmados')
 strip.style.cssText='display:flex;gap:5px;overflow:auto;max-width:100%;align-self:center;align-items:center;flex-shrink:0'
 file.multiple=true
 file.onchange=()=>attach([...file.files])
 d.addEventListener('paste',e=>{
   const files=window.zapoPasteFiles?.(e)||Array.from(e.clipboardData?.files||[])
   if(files.length){e.preventDefault();e.stopPropagation();attach(files)}
 })
 function select(i){
   active=i
   const item=queue[i]
   selectedMedia=item?.file
   text.value=item?.caption||''
   media.replaceChildren();strip.replaceChildren()
   text.hidden=false
   if(!item){note.textContent='';d.style.background=palette[shade%palette.length];text.placeholder='Digite ou cole uma foto ou vídeo com Ctrl+V';return}
   d.style.background='#141616'
   text.placeholder='Adicione uma legenda';text.hidden=item.kind==='audio'
   const preview=make(item.kind==='image'?'img':item.kind,'')
   preview.src=item.url;preview.controls=true;media.append(preview)
   queue.forEach((entry,n)=>{
     const btn=pvButton('',()=>select(n))
     btn.title=(n+1)+' · '+entry.file.name
     btn.style.cssText='flex:none;padding:2px;border-radius:6px;border:2px solid '+(n===i?'#25d366':'#8886')
     if(entry.kind==='audio')btn.textContent='♫ '+(n+1)
     else{
       const pic=make(entry.kind==='image'?'img':'video','')
       pic.style.cssText='width:40px;height:40px;object-fit:cover;display:block';pic.muted=true;pic.preload='metadata';pic.src=entry.url;btn.append(pic)
     }
     strip.append(btn)
   })
   const action=(label,title,fn)=>{const b=pvButton(label,fn);b.title=title;b.setAttribute('aria-label',title);strip.append(b)}
   for(const step of [-1,1])if(queue[i+step])action(step<0?'←':'→',step<0?'Mover para trás':'Mover para frente',()=>{
     queue.splice(i+step,0,...queue.splice(i,1));select(i+step)
   })
   action('×','Remover mídia',()=>{URL.revokeObjectURL(queue.splice(i,1)[0].url);select(Math.min(i,queue.length-1))})
   action('＋','Adicionar mídia',()=>file.click())
   action('☺','Inserir emoji',()=>h.querySelector('[title="Emoji"]')?.click())
 }
 text.addEventListener('input',()=>{if(queue[active])queue[active].caption=text.value})
 async function attach(files){
   if(processing||send.disabled||!files.length)return
   processing=true;send.disabled=true;file.disabled=true;file.value=''
   const errors=[]
   try{
     for(const raw of files){
       if(!d.open)break
       if(queue.length>=10){errors.push('Limite de 10 itens por lote.');break}
       note.textContent='Preparando '+raw.name+'…'
       try{
         if(!/^(image|video|audio)\//.test(raw.type))throw Error('Formato incompatível.')
         const f=await prepareStoryFile(raw,d,note)
         if(!d.open)return
         if(!f?.size||f.size>25165824)throw Error('Limite de 24 MB por item.')
         queue.push({file:f,kind:f.type.split('/')[0],url:URL.createObjectURL(f),caption:queue.length?'':text.value})
         select(queue.length-1)
       }catch(err){errors.push(raw.name+' · '+err.message)}
     }
     note.textContent=errors.join(' ')||(queue.length+(queue.length===1?' item':' itens')+' · 24 MB por arquivo')
   }finally{processing=false;file.disabled=false;send.disabled=false}
 }
 d.addEventListener('close',()=>{for(const x of queue)URL.revokeObjectURL(x.url);media.replaceChildren();strip.replaceChildren()})
 d.addEventListener('cancel',e=>{if(publishing)e.preventDefault()})
 const send=pvButton('',()=>{
   if(!selectedMedia&&!text.value.trim()){text.focus();return}
   if(c?.channel&&!c.to)return audience.click()
   if(c){askStory(d,c.channel?'Publicar no canal?':'Publicar no grupo?',c.name+' · '+(queue.length||1)+' status · 24 horas','Publicar','➤').then(ok=>{if(ok)publish([])})}
   else if(!selected().length)privacy()
   else pick(mode,true)
 })
 send.title='Publicar';send.setAttribute('aria-label','Publicar');send.append(stIcon('M3 3l18 9-18 9 4-9zM7 12h14'))
 async function publish(numbers){
   if(processing||send.disabled)return

   publishing=true;send.disabled=true;file.disabled=true;strip.inert=true;text.readOnly=true;h.inert=true;audience.disabled=true
   const total=queue.length||1
   meter.max=total;meter.value=0;meter.hidden=false
   try{
    for(let n=0;n<total;n++){
     if(!d.open)return
     const f=queue[0]?.file,kind=f?.type.split('/')[0]
     note.textContent='Enviando '+(n+1)+' de '+total+' · '+Math.floor(n*100/total)+'% confirmado'
   const data={action:'post',confirmed:true,j:c?.to||'status@broadcast',people:numbers,text:kind==='audio'?'':(queue[0]?.caption??text.value),color:palette[shade%palette.length],font:[0,8,2,10][font%4],kind,setting:['contacts','denylist','allowlist','close_friends'][mode]}
     if(f)data.bytes=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail;reader.readAsDataURL(f)})
     if(!d.open)return
     note.textContent='Aguardando confirmação · '+(n+1)+' de '+total
     const result=c?.channel?await pvRequest('/channels',{action:'status',jid:c.to,confirmed:true,text:data.text,kind,bytes:data.bytes}):await pvRequest('/stories',data)
     if(result.rejected){
       note.textContent='O WhatsApp recusou a publicação'+(result.code?' (erro '+result.code+')':'')+'. Revise o público selecionado.'
       send.disabled=false
       return
     }

     if(!result.ok)throw Error()
     if(f&&queue.length>1){URL.revokeObjectURL(queue.shift().url);select(0)}
     meter.value=n+1
    }
    note.textContent='✓ Publicado · 100%';sync();setTimeout(()=>d.close(),1400)
   }catch{note.textContent='Envio não confirmado. Confira o WhatsApp antes de repetir.';send.disabled=false}
   finally{publishing=false;if(!send.disabled){file.disabled=false;strip.inert=false;text.readOnly=false;h.inert=false;audience.disabled=false}}
 }
 foot.append(audience,send);d.append(file,media,text,strip,meter,note,foot);refresh()
 if(accept)file.click();else text.focus()
 if(!c)Promise.all([statusRequest('contacts'),statusRequest('audience').catch(()=>null)]).then(([rows,state])=>{
   people=rows.filter(p=>!p.me)
   if(state?.mode!=null){mode=state.mode;sets[mode]=new Set(state.people)}
   ready=true;refresh()
 }).catch(()=>note.textContent='Não foi possível consultar os contatos.')
}
