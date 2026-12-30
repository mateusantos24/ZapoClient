const $=id=>document.getElementById(id)
const node=(tag,text,cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n}
let id,chat='',state,filter=0,serial=0,first=true
const time=t=>new Date(t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})
async function api(route,data={}){
 const r=await fetch('/'+route,{method:'POST',headers:{'X-Panel':document.querySelector('meta[name=panel]').content},body:JSON.stringify({id,chat,...data})})
 const v=await r.json()
 if(!r.ok)throw Error(v.error||'Atualize a página para reconectar.')
 return v
}
function result(text){
 $('result').hidden=!text
 $('result').lastChild.textContent=text||''
}
$('result').firstChild.onclick=()=>result('')
const label=r=>r.name||r.chat.split('@')[0]
function list(){
 $('list').replaceChildren()
 for(const r of state.chats){
   if(filter&&r.chat.endsWith('@g.us')!==(filter===1))continue
   if(!(label(r)+' '+r.chat).toLowerCase().includes($('search').value.toLowerCase()))continue
   const b=node('button','',chat===r.chat?'active':'')
   const col=node('div','')
   col.append(node('strong',label(r)),node('small',r.body))
   b.append(node('i',Array.from(label(r))[0]||'?'),col,node('time',time(r.at)))
   b.onclick=()=>openChat(r.chat)
   $('list').append(b)
 }
}
function openChat(value){
 chat=value;first=true;result('');$('text').value=''
 document.body.classList.add('opened');refresh()
}
function render(){
 list()
 $('status').textContent='●  '+state.status
 const row=state.chats.find(x=>x.chat===chat)
 $('title').textContent=chat?label(row||{chat}):state.label
 $('sub').textContent=state.label+' · '+state.status
 $('menu').hidden=!state.commands
 const feed=$('feed'),bottom=feed.scrollHeight-feed.scrollTop-feed.clientHeight<80
 feed.replaceChildren()
 if(state.qr||!chat||state.status==='Desconectada'){
   const welcome=node('article','')
   if(state.qr){
     const img=node('img','');img.src=state.qr;img.alt='QR de pareamento';welcome.append(img)
   }else welcome.append(node('b','Z','brand'))
   welcome.append(node('h2',state.qr?'Conecte seu WhatsApp':state.label),node('p',state.qr?'No celular, abra Dispositivos conectados e toque em Conectar dispositivo.':state.status==='Conectando'?'Aguardando conexão…':'Escolha uma conversa ou abra uma nova.'))
   if(state.status==='Desconectada'){
     const b=node('button','Reconectar');b.onclick=()=>api('connect').then(refresh).catch(e=>result(e.message));welcome.append(b)
   }
   feed.append(welcome)
 }else{
   for(const m of state.messages){
     const b=node('div','',m.mine?'bubble mine':'bubble')
     if(!m.mine&&m.author)b.append(node('strong',m.author))
     b.append(node('span',m.body),node('time',time(m.at)))
     feed.append(b)
   }
   if(first||bottom)feed.scrollTop=feed.scrollHeight
 }
 first=false
}
async function refresh(){
 const seq=++serial
 try{
   const data=await api('read')
   if(seq!==serial)return
   state=data
   if(!chat&&state.chats.length&&!state.qr){chat=state.chats[0].chat;return refresh()}
   render()
 }catch(e){$('status').textContent='Painel indisponível';result(e.message)}
}
async function send(text){
 const origin=id,to=chat,form=document.querySelector('main form')
 if(form.lastChild.disabled||!text)return
 if(!text.startsWith('/')&&!to)return result('Selecione uma conversa.')
 form.lastChild.disabled=true
 try{
   const start=performance.now()
   if(text.startsWith('/'))await api('ping')
   if(origin!==id||to!==chat)return
   const r=await api('send',{text,ms:performance.now()-start})
   if(origin!==id||to!==chat)return
   if($('text').value.trim()===text)$('text').value=''
   result(r.reply)
   if(!r.reply)refresh()
 }catch(e){result(e.message)}
 finally{form.lastChild.disabled=false;$('text').focus()}
}
document.querySelector('main form').onsubmit=e=>{e.preventDefault();send($('text').value.trim())}
$('menu').onclick=()=>send('/menu')
$('search').oninput=list
$('status').onclick=()=>{document.body.classList.add('opened');refresh()}
$('new').onclick=()=>document.querySelector('dialog').showModal()
$('contact').lastChild.onclick=()=>document.querySelector('dialog').close()
$('contact').onsubmit=e=>{e.preventDefault();openChat($('contact').querySelector('input').value+'@s.whatsapp.net');$('contact').reset();document.querySelector('dialog').close()}
$('back').onclick=()=>document.body.classList.remove('opened')
const tabs=document.querySelectorAll('nav button')
tabs.forEach((b,i)=>b.onclick=()=>{filter=i;tabs.forEach(x=>x.classList.toggle('on',x===b));list()})
const config=await api('sessions')
$('name').textContent=config.name
document.title=config.name+' · Zapo Client Web'
for(const item of config.items)$('sessions').add(new Option(item.label,item.id))
$('sessions').onchange=()=>{
 document.body.classList.remove('opened')
 id=$('sessions').value;chat='';first=true;state={chats:[]}
 for(const k of ['title','sub','feed','status','list'])$(k).replaceChildren()
 $('search').value=$('text').value='';result('');refresh()
}
$('sessions').onchange()
const events=new EventSource('/events')
let timer
events.onmessage=e=>{if(e.data===id&&!timer)timer=setTimeout(()=>{timer=null;refresh()},120)}
events.onopen=refresh
events.onerror=()=>{$('status').textContent='Reconectando…'}

