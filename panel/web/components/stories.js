let storyRows=[],storyPanel
const storyKey=r=>'status:'+sessions.id+':'+r.j+':'+r.k
const fresh=r=>!localStorage.getItem(storyKey(r))
const storyButton=pvButton('◌',()=>storyMenu(),'icon')
storyButton.title='Status'
storyButton.setAttribute('aria-label','Status')
storyButton.style.fontSize='27px'
el('groups').before(storyButton)
function updateStories(rows){
 if(!storyRows.length&&rows.length)for(const key of Object.keys(localStorage))if(key.startsWith('status:'+sessions.id+':')&&Number(localStorage.getItem(key))<Date.now()-86400000)localStorage.removeItem(key)
 const changed=JSON.stringify(rows)!==JSON.stringify(storyRows)
 storyRows=rows
 storyButton.style.color=rows.some(fresh)?'#21d684':''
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
function storyMenu(c){
 const d=storyPanel=toolDialog(c?'Status · '+c.name:'Status')
 const feed=make('section','')
 d.append(pvButton(c?'＋ Publicar no grupo':'＋ Meu status',()=>postStory(c),'primaryTool'),feed)
 d.render=()=>{
   feed.replaceChildren()
   const owners=new Set(storyRows.slice().reverse().map(r=>r.owner))
   for(const owner of owners){
     if(!owner)continue
     if(c&&owner!==c.to)continue
     const rows=storyRows.filter(r=>r.owner===owner),r=rows.at(-1)
     const button=pvButton((rows.some(fresh)?'● ':'○ ')+r.name+' · '+rows.length+' · '+new Date(r.t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}),()=>viewStory(rows.find(fresh)||rows[0]))
     button.style.cssText='display:block;width:100%;margin:6px 0;text-align:left;padding:14px'
     if(rows.some(fresh))button.style.color='#20cc91'
     feed.append(button)
   }
   if(!feed.childElementCount)feed.append(make('p','','Sem status nas últimas 24 horas.'))
 }
 d.render()
}
async function viewStory(r){
 const d=toolDialog(r.name+' · '+new Date(r.t).toLocaleTimeString('pt-BR'))
 d.style.width='min(540px,92vw)'
 const stage=make('div','','Carregando…'),note=make('small','')
 stage.style.cssText='display:grid;place-items:center;min-height:30vh;background:#121618;border-radius:15px;overflow:hidden'
 const rows=storyRows.filter(x=>x.owner===r.owner),i=rows.indexOf(r)
 let timer,url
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
     localStorage.setItem(storyKey(r),String(r.t))
     list();storyPanel?.render();updateStories(storyRows)
     if(!data.kind||data.kind==='image')timer=setTimeout(()=>jump(i+1),8500)
   }
   if(data.kind){
     const media=make(data.kind==='image'?'img':data.kind,'')
     media.style.cssText='width:100%;max-height:55vh;object-fit:contain'
     const type={image:'image/jpeg',video:'video/mp4',audio:'audio/ogg'}[data.kind]
     url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data.bytes),v=>v.charCodeAt(0))],{type}))
     media.onerror=()=>note.textContent='Formato indisponível.'
     if(data.kind==='image')media.onload=seen
     else{media.controls=true;media.autoplay=true;media.onplaying=seen;media.onended=()=>jump(i+1)}
     media.src=url;stage.append(media)
   }else{stage.style.background='#'+((data.bg||0xff148a64)&0xffffff).toString(16).padStart(6,'0');seen()}
   const caption=make('p','',data.text||'')
   caption.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;text-align:center;color:white;padding:14px;font-size:'+(data.kind?15:25)+'px'
   if(data.text)stage.append(caption)
   if(!r.m){
     const reactions=make('div','line')
     for(const emoji of ['❤️','😂','😮','👏','🔥'])reactions.append(pvButton(emoji,async()=>{
       clearTimeout(timer)
       if(!confirm('Enviar '+emoji+' para '+r.name+'?'))return
       reactions.remove()
       try{await pvRequest('/stories',{action:'react',j:r.j,k:r.k,emoji});note.textContent='Reação enviada.'}catch{note.textContent='Reação não confirmada.'}
     }))
     d.append(reactions)
   }
 }catch{note.textContent='Status expirado ou indisponível.';stage.remove()}
}
async function postStory(c){
 const d=toolDialog(c?'Publicar · '+c.name:'Meu status')
 const file=make('input',''),text=make('textarea',''),color=make('input',''),people=make('select',''),note=make('p','')
 file.type='file';file.accept='image/*,video/*,audio/*'
 color.type='color';color.value='#148a64';color.title='Fundo do texto'
 text.placeholder='Texto ou legenda…';text.maxLength=700
 text.style.cssText='color:white;width:100%;box-sizing:border-box;padding:16px;border-radius:14px;min-height:120px;font-size:19px;background:#148a64'
 color.oninput=()=>text.style.background=color.value
 d.append(text,color,make('small','','Foto, vídeo ou áudio · até 24 MB'),file)
 if(!c){
   people.multiple=true;people.size=5;people.style.width='100%'
   d.append(make('p','','Compartilhar somente com os contatos selecionados'),people)
   try{for(const p of await pvRequest('/contacts',{}))if(!p.me)people.add(new Option(p.name+' · +'+p.pn,p.pn))}
   catch{d.append(make('p','','Contatos indisponíveis.'));return}
 }
 const send=pvButton('Publicar',async()=>{
   const f=file.files[0],selected=[...people.selectedOptions],kind=f?.type.split('/')[0]
   if(!c&&!selected.length)return note.textContent='Selecione quem pode ver.'
   if(!f&&!text.value.trim())return note.textContent='Escreva ou escolha uma mídia.'
   if(f&&(f.size>25165824||!['audio','image','video'].includes(kind)))return note.textContent='Confira o formato e o tamanho.'
   if(kind==='audio'&&text.value.trim())return note.textContent='Envie áudio sem legenda.'
   if(!confirm('Publicar por 24 horas para '+(c?c.name:selected.map(o=>o.text).join(', '))+'?'))return
   send.disabled=true;note.textContent='Publicando…'
   try{
     const bytes=f?await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail;reader.readAsDataURL(f)}):undefined
     await pvRequest('/stories',{action:'post',confirmed:true,j:c?.to||'status@broadcast',people:selected.map(o=>o.value),text:text.value,color:color.value,kind,bytes})
     note.textContent='Enviado ao WhatsApp.';sync()
   }catch{note.textContent='Publicação não confirmada. Confira o WhatsApp antes de repetir.';send.disabled=false}
 },'primaryTool')
 d.append(note,send)
}
