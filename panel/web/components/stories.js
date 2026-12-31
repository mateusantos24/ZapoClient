let storyRows=[],storyPanel,storyActivity
const storyKey=r=>'status:'+sessions.id+':'+r.j+':'+r.k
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
 face.onclick=e=>{e.stopPropagation();viewStory(rows.find(fresh)||rows[0])}
}
const storyStyle=make('style','',`
dialog.stScreen{margin:0;border:none;border-radius:0;width:100vw;height:100dvh;max-height:none;max-width:none;background:#161616;color:#fafafa;padding:0;font:14px "Segoe UI",sans-serif}
.stScreen[open]{display:flex}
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
.stSide .stMenu button{display:block;width:100%;text-align:left}
.stSide{position:relative}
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
.stMedia>*{max-height:55dvh;max-width:90vw;border-radius:10px}
.stMedia:not(:empty)+textarea{font:17px "Segoe UI"!important;flex:0 0 64px;background:#ffffff12;border-radius:20px;width:min(680px,90%);align-self:center}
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
 d.append(h);d.onclose=()=>d.remove();document.body.append(d);d.showModal()
 return [d,h]
}
function stRow(name,sub,fn,avatar){
 const b=pvButton('',fn,'stRow'),face=make('span','avatar'),label=make('span','',name)
 paintAvatar(face,{name,avatar,color:'#214c43'})
 label.append(make('small','',sub));b.append(face,label);return b
}
let storyExpiryTimer
let myStoryAvatar
async function chooseStoryChannel(){
 const [p]=stDialog('stPick','Adicionar status do canal')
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
         if(!info.status){note.textContent='Status indisponível para este canal.';return}
         p.close();postStory({name:info.name,to:x.jid,channel:true})
       }catch{note.textContent='Não foi possível verificar o canal.'}
       finally{row.disabled=false}
     })
     list.append(row)
   }
 }catch{note.textContent='Não foi possível carregar os canais desta sessão.'}
}
function storyMenu(c){
 updateStories(storyRows)
 const [d,h]=stDialog('stScreen',c?c.name:'Status')
 storyPanel=d
 const side=make('div','stSide'),home=make('div','stHome'),feed=make('div','')
 const create=()=>{menu.hidden=!menu.hidden;more.setAttribute('aria-expanded',String(!menu.hidden))}
 const menu=make('div','stMenu')
 menu.hidden=true
 function tool(title,path,fn){
   const b=pvButton('',fn,'stTool')
   b.title=title;b.setAttribute('aria-label',title);b.append(stIcon(path,21));h.append(b)
   return b
 }
 const more=tool('Mais opções','M12 5h.01M12 12h.01M12 19h.01',()=>{
   menu.hidden=!menu.hidden;more.setAttribute('aria-expanded',String(!menu.hidden))
 })
 more.firstChild.style.strokeWidth='3.5'
 tool('Adicionar status','M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M8 12h8M12 8v8',create)
 for(const [title,accept] of [['Texto',''],['Fotos e vídeos','image/*,video/*'],['Áudio','audio/*']])
   menu.append(pvButton(title,()=>postStory(c,accept)))
 d.addEventListener('click',e=>{if(!more.contains(e.target)&&!face.closest('button').contains(e.target)&&!e.target.closest('[aria-label="Adicionar status"]')){menu.hidden=true;more.setAttribute('aria-expanded','false')}})
 function addRow(title,fn){
   const row=stRow(title,'Clique para adicionar uma atualização',fn)
   const wrap=make('span','stPortrait'),badge=make('span','stBadge')
   badge.append(stIcon('M5 12h14M12 5v14',13))
   wrap.append(row.firstChild,badge);row.prepend(wrap);side.append(row)
   return wrap.firstChild
 }
 side.append(h,menu)
 const face=addRow(c?'Status do grupo':'Meu status',create)
 function portrait(){
   const avatar=c?c.avatar:myStoryAvatar
   if(avatar)paintAvatar(face,{avatar,name:c?.name||'Meu status',color:'#214c43'})
   else face.replaceChildren(stIcon('M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M4 21v-1a8 6 0 0 1 16 0v1'))
 }
 d.portrait=portrait;portrait()
 if(!c){
   const channel=addRow('Adicionar status do canal',chooseStoryChannel)
   channel.style.color='#29db85'
   channel.replaceChildren(stIcon('M21 11a9 9 0 0 1-12 8l-6 2 2-5a9 9 0 1 1 16-5M8 9q-2 2 0 4m8-4q2 2 0 4M12 10v2'))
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
   feed.replaceChildren()
   const owners=[...new Set(storyRows.slice().reverse().map(r=>r.owner))].filter(o=>!c||o===c.to)
   for(const unseen of [true,false]){
     let first=true
     for(const owner of owners){
       const rows=storyRows.filter(r=>r.owner===owner),r=rows.at(-1)
       if(rows.some(fresh)!==unseen)continue
       if(first)feed.append(make('h4','',unseen?'Recentes':'Visualizados'))
       first=false
       const b=stRow(r.name,(new Date(r.t).toDateString()===new Date().toDateString()?'Hoje':'Ontem')+' às '+new Date(r.t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' · '+rows.length,()=>viewStory(rows.find(fresh)||rows[0]),contacts.get(owner)?.avatar)
       b.firstChild.style.outline='2px solid '+(unseen?'#20cf78':'#777')
       feed.append(b)
     }
   }
   if(!owners.length)feed.append(make('h4','','Sem atualizações recentes'))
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
async function viewStory(r){
 const d=toolDialog(r.name+' · '+new Date(r.t).toLocaleTimeString('pt-BR'))
 d.classList.add('stView')
 d.style.width='min(540px,92vw)'
 const stage=make('div','','Carregando…'),note=make('small','')
 stage.style.cssText='display:grid;place-items:center;min-height:30vh;background:#121618;border-radius:15px;overflow:hidden'
 const rows=storyRows.filter(x=>x.owner===r.owner),i=rows.findIndex(x=>x.k===r.k&&x.j===r.j)
 let timer,url,drawReaction=()=>{}
 const refreshStory=items=>{
   const latest=items.find(x=>x.j===r.j&&x.k===r.k)
   if(!latest)return d.close()
   drawReaction(latest)
   storyActivity?.(items)
 }
 document.addEventListener('story-change',onChange)
 function onChange(){refreshStory(storyRows)}
 d.addEventListener('close',()=>document.removeEventListener('story-change',onChange))
 const jump=n=>{d.close();if(rows[n]&&rows[n].t>Date.now()-86400000)viewStory(rows[n])}
 const nav=make('div','line')
 nav.append(pvButton('‹',()=>jump(i-1)),make('span','expand',(i+1)+' / '+rows.length),pvButton('›',()=>jump(i+1)))
 d.append(nav,stage,note)
 const expiry=setTimeout(()=>d.close(),Math.max(0,r.t+86400000-Date.now()))
 d.addEventListener('close',()=>{clearTimeout(timer);clearTimeout(expiry);stage.replaceChildren();if(url)URL.revokeObjectURL(url)})
 try{
   const data=await pvRequest('/stories',{action:'view',j:r.j,k:r.k})
   if(!d.open)return
   stage.replaceChildren()
   const seen=()=>{
     if(!d.open)return
     if(r.m&&!r.activity?.some(x=>x.a==='self'))pvRequest('/stories',{action:'seen',j:r.j,k:r.k}).catch(()=>{})
     localStorage.setItem(storyKey(r),String(r.t))
     list();storyPanel?.render();updateStories(storyRows)
     if(!data.kind||data.kind==='image')timer=setTimeout(()=>jump(i+1),8500)
   }
   if(data.kind){
     const media=make(data.kind==='image'?'img':data.kind,'')
     media.style.cssText='width:100%;max-height:55vh;object-fit:contain'
     const type=Object.hasOwn(storyFormats,data.mime)&&data.mime.startsWith(data.kind+'/')?data.mime:{image:'image/jpeg',video:'video/mp4',audio:'audio/ogg'}[data.kind]
     url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data.bytes),v=>v.charCodeAt(0))],{type}))
     media.onerror=()=>note.textContent='Formato indisponível.'
     if(data.kind==='image')media.onload=seen
     else{media.controls=true;media.autoplay=true;media.onplaying=seen;media.onended=()=>jump(i+1)}
     media.src=url;stage.append(media)
     nav.append(storyDownload(url,type,r.t))
   }else{stage.style.background='#'+((data.bg||0xff148a64)&0xffffff).toString(16).padStart(6,'0');seen()}
   const caption=make('p','',data.text||'')
   caption.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;text-align:center;color:white;padding:14px;font-size:'+(data.kind?15:25)+'px'
   if(data.text)stage.append(caption)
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
       const viewers=current.activity||[],n=viewers.length
       totals.textContent=n+(n===1?' visualização':' visualizações')+'   ·   '+viewers.filter(x=>x.emoji).length+' 💚'
       totals.prepend(stIcon('M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',19))
       if(!sheet?.open)return
       head.querySelector('strong').textContent=totals.textContent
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
   if(!r.m||r.j!=='status@broadcast'){
     const reactions=make('div','line')
     let selected='',busy=false
     drawReaction=item=>{
       selected=item.activity?.find(x=>x.a==='self')?.emoji||''
       reactions.replaceChildren()
       for(const icon of new Set(['💚','❤️','😂','😮','👏','🔥',selected].filter(Boolean))){
         const active=icon===selected
         const btn=pvButton(icon,async()=>{
           if(busy)return
           clearTimeout(timer)
           const emoji=active?'':icon
           stage.querySelector('video,audio')?.pause()
           if(!await askStory(d,active?'Retirar reação?':'Reagir ao status?',r.name+' · '+(active?'Sua reação será removida.':r.j==='status@broadcast'?'A reação será enviada ao autor.':'A reação será enviada ao grupo.'),active?'Retirar':'Enviar reação',icon))return
           busy=true
           try{
             await pvRequest('/stories',{action:'react',j:r.j,k:r.k,emoji})
             drawReaction({activity:[{a:'self',emoji}]})
             note.textContent=emoji?'Reação enviada. Toque novamente para retirar.':'Reação retirada.'
             sync()
           }catch{note.textContent='Reação não confirmada.'}finally{busy=false}
         })
         btn.setAttribute('aria-pressed',String(active))
         btn.title=active?'Retirar reação':'Reagir com '+icon
         btn.style.cssText='border-radius:50%;padding:7px;font-size:19px;'+(active?'outline:2px solid #26d98e;background:#18483c':'')
         reactions.append(btn)
       }
     }
     reactions.style.cssText='flex-wrap:wrap;justify-content:center;gap:8px'
     drawReaction(storyRows.find(x=>x.j===r.j&&x.k===r.k)||r)
     d.append(reactions)
   }
 }catch{note.textContent='Status expirado ou indisponível.';stage.remove()}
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
function postStory(c,accept){
 const [d,h]=stDialog('stScreen stEditor',c?.name||'Meu status')
 const file=make('input',''),text=make('textarea',''),media=make('div','stMedia'),foot=make('div','stFoot'),note=make('div','')
 const modes=['Meus contatos','Meus contatos, exceto…','Compartilhar somente com…','💜 Amigos próximos']
 const sets=modes.map(()=>new Set())
 let people=[],mode=2,url,shade=0,font=0,ready=false
 const palette=['#cd5266','#785987','#15775e','#355ea0','#904b30','#222831']
 const fonts=['Segoe UI','Georgia','cursive','monospace']
 const selected=()=>people.filter(p=>mode===0?p.saved:mode===1?p.saved&&!sets[mode].has(p.pn):sets[mode].has(p.pn))
 const audience=pvButton('',()=>{if(!c)privacy()})
 function refresh(){audience.textContent=c?'◉  '+c.name:'◉  '+modes[mode]+' ('+selected().length+')'}
 function privacy(){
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
   const [p]=stDialog('stPick',review?'Confirmar publicação':modes[i])
   const choices=new Set(sets[i]),q=make('input',''),list=make('div','stList')
   q.type='search';q.placeholder='Pesquisar nome ou número'
   const rows=review?selected():i===1?people.filter(p=>p.saved):people
   const done=pvButton('',()=>{
     p.close()
     if(review)return publish(rows.map(p=>p.pn))
     sets[i]=choices;mode=i;refresh()
   },'stDone')
   function count(){done.textContent=review?'Publicar para '+rows.length+(rows.length===1?' contato':' contatos'):'Salvar · '+choices.size+(i===1?' excluídos':' selecionados')}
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
 file.type='file';file.accept=accept||'image/*,video/*,audio/*';file.hidden=true
 text.placeholder='Digite sua atualização de status';text.maxLength=700
 d.style.background=palette[shade]
 function tool(title,label,fn){
   const b=pvButton(label,fn);b.title=title;b.setAttribute('aria-label',title);h.append(b)
 }
 tool('Adicionar mídia','＋',()=>file.click())
 tool('Emoji','☺',()=>{
   const [p]=stDialog('stPick','Emoji')
   for(const emoji of '😀 😂 🥹 🥰 😍 🤩 😎 😭 🙏 👏 🔥 💚 ❤️ 💜 ✨ 🎂 🎉 🦋 🌻 🌙'.split(' '))p.append(pvButton(emoji,()=>{text.setRangeText(emoji,text.selectionStart,text.selectionEnd,'end');p.close();text.focus()}))
 })
 tool('Fonte','Aa',()=>text.style.fontFamily=fonts[++font%fonts.length])
 tool('Cor de fundo','◉',()=>d.style.background=palette[++shade%palette.length])
 let selectedMedia,processing=false
 text.placeholder='Digite ou cole uma foto ou vídeo com Ctrl+V'
 file.onchange=()=>attach(file.files[0])
 d.addEventListener('paste',e=>{
   const f=e.clipboardData?.files[0]
   if(!f)return
   e.preventDefault();attach(f)
 })
 async function attach(raw){
   if(!raw||processing||send.disabled)return
   processing=true;send.disabled=true;file.disabled=true;file.value=''
   note.textContent='Preparando mídia…'
   try{
     const f=await prepareStoryFile(raw,d,note)
     if(!d.open)return
     if(!f?.size||f.size>25165824)throw Error('A mídia precisa ficar abaixo de 24 MB. Escolha um arquivo menor.')
     if(f===raw)note.textContent='Vídeo até 1min30s · 24 MB por arquivo'
     const kind=f.type.split('/')[0],preview=make(kind==='image'?'img':kind,'')
     if(url)URL.revokeObjectURL(url)
     selectedMedia=f
     preview.src=url=URL.createObjectURL(f);preview.controls=true;media.replaceChildren(preview)
     foot.querySelector('.stDownload')?.remove()
     foot.insertBefore(storyDownload(url,f.type,Date.now()),send)
     text.placeholder='Adicione uma legenda';text.hidden=kind==='audio'
   }catch(err){note.textContent=err.message||'Não foi possível preparar a mídia.'}
   finally{processing=false;file.disabled=false;send.disabled=false}
 }
 d.addEventListener('close',()=>{if(url)URL.revokeObjectURL(url);media.replaceChildren()})
 const send=pvButton('',()=>{
   if(!selectedMedia&&!text.value.trim()){text.focus();return}
   if(c){if(confirm((c.channel?'Publicar no canal ':'Publicar no grupo ')+c.name+' por 24 horas?'))publish([])}
   else if(!selected().length)privacy()
   else pick(mode,true)
 })
 send.title='Publicar';send.setAttribute('aria-label','Publicar');send.append(stIcon('M3 3l18 9-18 9 4-9zM7 12h14'))
 async function publish(numbers){
   if(processing||send.disabled)return
   const f=selectedMedia,kind=f?.type.split('/')[0]
   const data={action:'post',confirmed:true,j:c?.to||'status@broadcast',people:numbers,text:kind==='audio'?'':text.value,color:palette[shade%palette.length],font:[0,8,2,10][font%4],kind,setting:['contacts','denylist','allowlist','close_friends'][mode]}
   send.disabled=true;note.textContent='Publicando…'
   try{
     if(f)data.bytes=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail;reader.readAsDataURL(f)})
     if(!d.open)return
     const result=c?.channel?await pvRequest('/channels',{action:'status',jid:c.to,confirmed:true,text:data.text,kind,bytes:data.bytes}):await pvRequest('/stories',data)
     if(result.rejected){
       note.textContent='O WhatsApp recusou a publicação'+(result.code?' (erro '+result.code+')':'')+'. Revise o público selecionado.'
       send.disabled=false
       return
     }
     d.close();sync()
   }catch{note.textContent='Envio não confirmado. Confira o WhatsApp antes de repetir.';send.disabled=false}
 }
 foot.append(audience,send);d.append(file,media,text,note,foot);refresh()
 if(accept)file.click();else text.focus()
 if(!c)pvRequest('/stories',{j:'status@broadcast',action:'contacts'}).then(rows=>{people=rows.filter(p=>!p.me);ready=true;refresh()}).catch(()=>note.textContent='Não foi possível consultar os contatos.')
}
