function setupAppearance(){
 const key='appearance:'+sessions.id,system=matchMedia('(prefers-color-scheme: light)')
 const defaults={mode:'Escuro',font:0,rgb:false,size:100,color:0,wall:0,draw:true,hex:'',fold:true,enter:true}
 const fonts=[['Padrão','"Segoe UI Variable Text","Segoe UI"'],['Blocos · Pixelify Sans','pixelify-sans'],['Arcade · Silkscreen','silkscreen'],['Código','Consolas,monospace'],['Clássica','Georgia,serif'],['Manuscrita','"Segoe Print",cursive']]
 const colors=[['Verde','#075441','#d9fdd3'],['Azul','#154778','#cfe7ff'],['Violeta','#503778','#e9dcff'],['Rosa','#733750','#ffdce9'],['Petróleo','#135565','#c8f2ef']]
 const walls=[['Original','#0e1011','#f4efe7'],['Marinho','#101d2a','#e2edf7'],['Lavanda','#211b2b','#eee8f6'],['Rosé','#291c20','#fae9e9'],['Musgo','#142520','#e4efe7']]
 let saved={...defaults},draft
 try{Object.assign(saved,JSON.parse(localStorage.getItem(key)))}catch{}
 function apply(v){
   const light=v.mode==='Claro'||v.mode==='Automático (sistema)'&&system.matches,i=light?2:1
   document.body.classList.toggle('light',light)
   const s=el('desk').style
   s.setProperty('--chatFont',(fonts[v.font]||fonts[0])[1]+',system-ui')
   el('desk').classList.toggle('apRGB',!!v.rgb)
   s.setProperty('--out',(colors[v.color]||colors[0])[i])
   el('desk').dataset.fold=String(v.fold);el('desk').dataset.enter=String(v.enter)
   s.setProperty('--chat',/^#[0-9a-f]{6}$/i.test(v.hex)?v.hex:(walls[v.wall]||walls[0])[i])
   s.setProperty('--textScale',Math.min(1.5,Math.max(.8,v.size/100||1)))
   el('wall').style.display=v.draw?'':'none'
 }
 apply(saved)
 system.onchange=()=>apply(draft||saved)
 const trigger=el('theme')
 trigger.title='Aparência e tamanho da fonte'
 trigger.setAttribute('aria-label',trigger.title)
 trigger.onclick=()=>{
   draft={...saved}
   const d=make('dialog','appearance'),title=make('h2','','Aparência'),actions=make('div','apActions')
   d.setAttribute('aria-label','Aparência')
   d.append(title)
   const preview=make('div','apPreview')
   preview.append(make('span','','Como ficou o tema?'),make('span','','Gostei dessa cor!'))
   function update(){
     apply(draft)
     preview.classList.toggle('apRGB',draft.rgb)
     for(const k of ['--chatFont','--out','--chat','--textScale'])preview.style.setProperty(k,el('desk').style.getPropertyValue(k))
     preview.style.backgroundImage=draft.draw?'radial-gradient(#8884 1px,transparent 1px)':'none'
   }
   function option(label,key,items){
     const row=make('label','',label),select=make('select','')
     items.forEach(([text,value])=>select.add(new Option(text,value)))
     select.value=draft[key]
     select.onchange=()=>{draft[key]=key==='mode'?select.value:Number(select.value);update()}
     row.append(select);d.append(row)
   }
   option('Tema','mode',['Claro','Escuro','Automático (sistema)'].map(x=>[x,x]))
   option('Fonte das conversas','font',fonts.map(([name],i)=>[name,i]))
   option('Tamanho da fonte','size',[80,90,100,110,120,130,140,150].map(x=>[x+'%',x]))
   const rgb=make('label','','Texto RGB animado'),toggle=make('input','')
   toggle.type='checkbox';toggle.checked=draft.rgb
   toggle.onchange=()=>{draft.rgb=toggle.checked;update()}
   rgb.append(toggle);d.append(rgb,preview)
   option('Balão de conversa','color',colors.map(([x],i)=>[x,i]))
   option('Papel de parede','wall',walls.map(([x],i)=>[x,i]))
   const row=make('label','','Desenhos no fundo'),check=make('input','')
   check.type='checkbox';check.checked=draft.draw
   check.onchange=()=>{draft.draw=check.checked;update()}
   row.append(check)
   const hex=make('input',''),custom=make('label','','Fundo personalizado');hex.placeholder='#161717';hex.value=draft.hex;hex.maxLength=7;hex.pattern='#[0-9a-fA-F]{6}';hex.oninput=()=>{draft.hex=hex.value;update()};custom.append(hex);d.append(custom)
   const switches=[]
   for(const [k,label] of [['fold','Ler mais em textos longos'],['enter','Enter envia · Shift+Enter quebra linha']]){const l=make('label','',label),x=make('input','');x.type='checkbox';x.checked=draft[k];x.onchange=()=>{draft[k]=x.checked;update()};switches.push(x);l.append(x);d.append(l)}
   const msg=make('small','','Preferências deste navegador · '+account)
   actions.append(pvButton('Padrão',()=>{
     draft={...defaults}
     d.querySelectorAll('select').forEach((s,i)=>s.value=draft[['mode','font','size','color','wall'][i]])
     hex.value='';switches.forEach(x=>x.checked=true);toggle.checked=false;check.checked=true;update()
   }),pvButton('Cancelar',()=>d.close()),pvButton('Salvar',()=>{
     if(!hex.reportValidity())return
     try{localStorage.setItem(key,JSON.stringify(draft))}catch{msg.textContent='Não foi possível salvar neste navegador.';return}
     saved=draft;d.close();if(current)historyView()
   }))
   d.append(row,msg,actions);document.body.append(d)
   d.onclose=()=>{draft=null;apply(saved);d.remove()}
   update();d.showModal()
 }
}
setupAppearance()

function setupSymbolKeyboard(){
 const field=el('write')
 const trigger=pvButton('Aa',open,'icon')
 trigger.id='fontKeys';trigger.title='Letras e símbolos';trigger.setAttribute('aria-label',trigger.title)
 el('stickers').after(trigger)
 function open(){
   const d=make('dialog','appearance fontKeyboard'),title=make('h2','','Letras e símbolos')
   d.setAttribute('aria-label',title.textContent)
   const start=field.selectionStart,end=field.selectionEnd,original=field.value
   const sample=make('textarea',''),note=make('small','','Selecione uma parte da mensagem ou digite aqui.')
   sample.value=original.slice(start,end)||original
   sample.placeholder='Digite seu texto';sample.setAttribute('aria-label','Texto para estilizar')
   const styles=make('div','keyStyles'),keys=make('div','keyGrid')
   const transform=(text,base,nums)=>text.replace(/[a-zA-Z0-9]/g,c=>{
     const n=c.charCodeAt(0)
     if(n<58)return nums?String.fromCodePoint(nums+n-48):c
     return String.fromCodePoint(base+(n>=97?n-97+26:n-65))
   })
   function put(text,style){
     if(!text)return
     const close={'꧁':'꧂','〖':'〗'}[text]
     if(close)text+=(start===end&&sample.value===original?'':sample.value)+close
     const all=style&&start===end
     const a=all?0:start,b=all?original.length:end
     if(field.value!==original||field.hidden){note.textContent='A conversa mudou. Abra o teclado novamente.';return}
     if(original.length-b+a+text.length>field.maxLength){note.textContent='O texto ultrapassa o limite da mensagem.';return}
     d.close();field.focus();field.setRangeText(text,a,b,'end')
     if(close)field.setSelectionRange(a+1,a+text.length-1)
     field.dispatchEvent(new Event('input',{bubbles:true}))
   }
   for(const [label,base,nums] of [['Negrito',0x1d400,0x1d7ce],['Duplo',0x1d538,0x1d7d8],['Mono',0x1d670,0x1d7f6],['Itálico',0x1d63c],['Script',0x1d4d0],['Gótico',0x1d56c]]){
     const b=pvButton(transform(label,base,nums),()=>put(transform(sample.value,base,nums),true))
     b.setAttribute('aria-label',label);styles.append(b)
   }
   for(const symbol of '★ ☆ ✦ ✧ ♡ ♥ ☾ ☀ ☁ ♛ ♕ ⚡ ✿ ❀ ☯ ♫ ♪ ✎ ✓ ✗ ➜ ➤ ↳ ↪ ∞ • ─ ╭ ╰ │ ├ └ 〖 〗 ꧁ ꧂'.split(' '))keys.append(pvButton(symbol,()=>put(symbol,false)))
   d.append(title,note,sample,styles,make('small','','Inserir símbolo no cursor'),keys,pvButton('Fechar',()=>d.close()))
   d.onclose=()=>d.remove();document.body.append(d);d.showModal();sample.focus()
 }
}
setupSymbolKeyboard()
