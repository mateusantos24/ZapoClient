function groupEditors({c,data,body,face,title,apply,cmd,arg,duration,valid}){
 const me=data.members.find(p=>p.me)
 const latest=c.memberStates?.get('self')
 let tag=data.ownTag||latest||{label:me?.label||''}
 let refreshDialog
 function editable(node,action,name,initial,max){
   const wrap=make('div','gpInline '+action)
   node.before(wrap)
   const pen=pvButton('',start,'gpPen')
   pen.title='Editar '+name;pen.setAttribute('aria-label',pen.title)
   pen.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 16 16 4l4 4L8 20l-5 1zM13 7l4 4"/></svg>'
   const controls=[node,data.canEdit?pen:restrictionInfo()]
   node.style.userSelect='text'
   if(initial){
     const icon='<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1"/></svg>'
     const copy=pvButton('',async()=>{
       if(!valid())return
       try{await navigator.clipboard.writeText(initial)}
       catch{
         const d=make('dialog','toolPanel'),field=make('textarea','')
         field.readOnly=true;field.value=initial
         field.style.cssText='width:100%;min-height:100px'
         d.append(make('strong','','Selecione e copie o texto'),field,pvButton('Fechar',()=>d.close()))
         d.onclose=()=>d.remove()
         document.body.append(d);d.showModal();field.focus();field.select()
         return
       }
       copy.textContent='✓'
       clearTimeout(copy.resetTimer)
       copy.resetTimer=setTimeout(()=>{copy.innerHTML=icon},1500)
     },'gpPen')
     copy.innerHTML=icon
     copy.title='Copiar '+name;copy.setAttribute('aria-label',copy.title)
     controls.push(copy)
   }
   wrap.append(...controls)
   if(action==='subject')wrap.style.paddingLeft='min(80px,16vw)'
   if(!data.canEdit)return
   function start(){
     if(wrap.querySelector('input,textarea'))return
     const multiline=action==='desc',box=make(multiline?'textarea':'input','')
     box.value=initial||'';box.maxLength=max;box.placeholder=name;box.setAttribute('aria-label',name)
     const cancel=()=>wrap.replaceChildren(...controls)
     const save=()=>{
       if(action==='subject'&&!box.value.trim()){box.focus();return}
       apply(action,box.value.trim(),'Atualizar '+name)
     }
     const emoji=pvButton('☺',()=>emojiPicker(x=>{
       if(box.value.length+x.length-(box.selectionEnd-box.selectionStart)<=max)box.setRangeText(x,box.selectionStart,box.selectionEnd,'end')
       box.focus()
     }))
     emoji.title='Inserir emoji'
     const yes=pvButton('✓',save),no=pvButton('×',cancel)
     yes.title='Salvar';no.title='Cancelar'
     const tools=make('div','gpEditButtons');tools.append(emoji,yes,no)
     wrap.replaceChildren(box,tools)
     box.onkeydown=e=>{
       if(e.isComposing)return
       if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel()}
       if(e.key==='Enter'&&(!multiline||e.ctrlKey)){e.preventDefault();save()}
     }
     box.focus();box.setSelectionRange(box.value.length,box.value.length)
   }
   node.onclick=e=>{if(!e.target.closest('button,a')&&!getSelection()?.toString())start()}
 }
 function restrictionInfo(){
   const message='Somente admins podem editar os dados deste grupo'
   const info=pvButton('ⓘ',()=>{
     const d=make('dialog','toolPanel')
     d.append(make('strong','',message))
     const ok=pvButton('OK',()=>d.close(),'primaryTool')
     ok.style.cssText='display:block;margin:32px 0 0 auto;border-radius:24px;padding:8px 22px'
     d.append(ok)
     d.onclose=()=>d.remove()
     document.body.append(d);d.showModal()
   },'gpPen')
   info.title=message;info.setAttribute('aria-label',message)
   return info
 }
 editable(title,'subject','nome do grupo',title.textContent,100)
 editable(body.querySelector('.gpText'),'desc','descrição',data.desc,2048)
 const photo=pvButton('',()=>groupPhoto(c,data.canEdit,apply,valid),'gpPhoto')
 photo.title=data.canEdit?'Alterar foto do grupo':'Mostrar foto'
 face.before(photo);photo.append(face)
 const label=pvButton('',()=>{
   const d=toolDialog('Minha etiqueta no grupo'),input=make('input','')
   input.placeholder='Digite uma etiqueta ou deixe em branco'
   input.value=tag.label||''
   const count=make('small','')
   const save=pvButton('Salvar',()=>{
     if(!valid())return
     const value=input.value.trim()
     d.close();apply('label',value,'Atualizar etiqueta'+(data.admin?' e selo de admin':''),undefined,data.admin&&badge.checked)
   },'primaryTool')
   const badge=make('input','');badge.type='checkbox';badge.checked=!!tag.badge
   const status=make('span','')
   let dirtyText=false,dirtyBadge=false
   const showBadge=()=>{status.textContent='Selo de admin · '+(badge.indeterminate?'Não sincronizado':badge.checked?'Ativado':'Desativado')}
   badge.onchange=()=>{dirtyBadge=true;showBadge()}
   input.addEventListener('input',()=>{dirtyText=true})
   refreshDialog=()=>{
     if(!dirtyText){input.value=tag.label||'';input.oninput()}
     if(!dirtyBadge){badge.indeterminate=tag.badge==null;badge.checked=!!tag.badge;showBadge()}
   }
   label.closeTag=()=>d.close()
   d.addEventListener('close',()=>{refreshDialog=null;delete label.closeTag},{once:true})
   count.setAttribute('aria-live','polite')
   input.oninput=()=>{
     const n=[...input.value].length,emoji=/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20e3\ufe0f]/u.test(input.value)
     count.textContent=n+' / 30 · '+(emoji?'Remova os emojis para salvar.':'Etiqueta sem emojis')
     save.disabled=emoji||n>30
     input.setAttribute('aria-invalid',String(save.disabled))
     count.style.color=save.disabled?'#ff9292':''
   }
   input.oninput()
   d.append(input,count)
   if(data.admin){
     const line=make('label','ncToggle')
     line.append(status,badge);d.append(line)
   }
   refreshDialog();d.append(save);input.focus()
 },'gpSetting')
 const summary=make('small','')
 const updateTag=next=>{
   tag=next
   summary.textContent=(tag.label||'Sem etiqueta')+(data.admin?' · Selo de admin '+(tag.badge==null?'não sincronizado':tag.badge?'ativado':'desativado'):'')
   refreshDialog?.()
 }
 label.append(make('span','','Minha etiqueta'),summary)
 body.append(label)
 updateTag(tag)
 if(!data.admin)return updateTag
 const timer=pvButton('',()=>{
   const d=toolDialog('Mensagens temporárias')
   d.append(make('p','','As novas mensagens desaparecem após o prazo escolhido. O WhatsApp pode recusar durações personalizadas.'))
   const custom=make('input',''),note=make('small','')
   custom.placeholder='Ex. 1m, 13h ou 2d'
   const choices=[[0,'Desativadas'],[86400,'24 horas'],[604800,'7 dias'],[7776000,'90 dias'],[-1,'Personalizar']]
   const command=['temporario','ephemeral'].includes(cmd)&&arg
   let chosen=command||!choices.some(([n])=>n===data.timer)?-1:data.timer
   for(const [n,text] of choices){
     const line=make('label','gpRadio'),radio=make('input','')
     radio.type='radio';radio.name='duration';radio.checked=chosen===n
     radio.onchange=()=>{chosen=n;custom.hidden=n!==-1;note.textContent='';if(n===-1)custom.focus()}
     line.append(radio,text);d.append(line)
   }
   custom.hidden=chosen!==-1
   custom.value=command||duration(data.timer)
   d.append(custom,note,pvButton('Aplicar duração',()=>{
     const v=custom.value.trim().toLowerCase(),m=/^(\d+)(s|m|min|h|d)$/.exec(v)
     const seconds=chosen!==-1?chosen:v==='off'?0:m?Number(m[1])*({s:1,m:60,min:60,h:3600,d:86400}[m[2]]):NaN
     if(!Number.isInteger(seconds)||seconds>7776000||(!seconds&&chosen===-1&&v!=='off')){note.textContent='Use de 1s a 90d. 1m significa um minuto.';return}
     d.close();apply('timer',seconds,seconds?'Definir duração de '+duration(seconds):'Desativar mensagens temporárias')
   },'primaryTool'))
 },'gpSetting')
 timer.append(make('span','','Mensagens temporárias'),make('small','',data.timer?duration(data.timer):'Desativadas'))
 body.append(timer)
 if(['temporario','ephemeral'].includes(cmd))timer.click()
 return updateTag
}
function groupPhoto(c,admin,apply,valid){
 const view=()=>viewProfilePhoto(c.to,c.name,c.avatar)
 if(!admin)return view()
 const d=toolDialog('Foto do grupo'),area=make('div','gpPicture'),note=make('small','')
 d.append(area,note)
 let stream
 function stop(){stream?.getTracks().forEach(t=>t.stop());stream=null}
 d.addEventListener('close',stop)
 function show(){
   stop();area.replaceChildren()
   if(c.avatar){const img=make('img','');img.src=c.avatar;img.alt='Foto atual';photoLink(img,view);area.append(img)}
   else area.append(make('p','','Sem foto disponível'))
 }
 show()
 function crop(source,w,h){
   if(!w||!h)return
   const canvas=make('canvas',''),size=Math.min(w,h)
   canvas.width=canvas.height=640
   const ctx=canvas.getContext('2d');ctx.fillStyle='#166554';ctx.fillRect(0,0,640,640)
   ctx.drawImage(source,(w-size)/2,(h-size)/2,size,size,0,0,640,640)
   stop()
   area.replaceChildren(canvas,pvButton('Usar esta foto',()=>{
     if(!valid())return
     d.close();apply('photo',canvas.toDataURL('image/jpeg',.9).split(',')[1],'Atualizar a foto do grupo')
   }))
 }
 const file=make('input','');file.type='file';file.accept='image/*';file.hidden=true
 file.onchange=async()=>{
   try{
     const f=file.files[0];if(!f)return
     if(f.size>10000000)throw Error()
     const img=await createImageBitmap(f);crop(img,img.width,img.height);img.close()
   }catch{note.textContent='Escolha uma imagem de até 10 MB.'}
 }
 d.append(pvButton('Mostrar foto atual',()=>{show();view()}),pvButton('Tirar foto',async()=>{
   stop()
   try{
     const s=await navigator.mediaDevices.getUserMedia({video:true})
     if(!d.open){s.getTracks().forEach(t=>t.stop());return}
     stop();stream=s
     const v=make('video','');v.autoplay=true;v.muted=true;v.srcObject=s
     area.replaceChildren(v,pvButton('Capturar',()=>crop(v,v.videoWidth,v.videoHeight)))
   }catch{note.textContent='Câmera indisponível. Confira as permissões.'}
 }),pvButton('Carregar foto ou figurinha',()=>file.click()),pvButton('Escolher emoji',()=>emojiPicker(x=>{
   const canvas=make('canvas','');canvas.width=canvas.height=640
   const ctx=canvas.getContext('2d');ctx.font='360px "Segoe UI Emoji"';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(x,320,320)
   crop(canvas,640,640)
 })),pvButton('Remover foto',()=>{d.close();apply('removePhoto',null,'Remover a foto do grupo')},'gpRed'))
}


function photoLink(node,open){
 node.tabIndex=0
 node.setAttribute('role','button')
 node.setAttribute('aria-label','Ampliar foto')
 node.style.cursor='zoom-in'
 node.onclick=e=>{e.preventDefault();e.stopPropagation();open()}
 node.onkeydown=e=>{if(['Enter',' '].includes(e.key)&&!e.repeat)node.onclick(e)}
}
async function viewProfilePhoto(to,name,preview){
 const d=make('dialog','profileViewer'),image=make('img',''),note=make('div','','Carregando foto…')
 const close=pvButton('×',()=>d.close())
 close.setAttribute('aria-label','Fechar foto')
 d.setAttribute('aria-label','Foto de '+name)
 image.alt=name
 image.hidden=!preview
 if(preview)image.src=preview
 note.setAttribute('role','status')
 d.append(close,image,note)
 d.onclick=e=>{if(e.target===d)d.close()}
 d.onclose=()=>d.remove()
 document.body.append(d);d.showModal()
 try{
   const result=await tool({action:'profilePhoto',to})
   if(!d.open)return
   if(result.src){image.src=result.src;image.hidden=false;note.textContent=name;return}
 }catch{}
 if(d.open)note.textContent=preview?'Apenas a miniatura está disponível.':'Foto indisponível para esta sessão.'
}

