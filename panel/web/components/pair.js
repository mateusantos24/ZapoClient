async function localCommand(text){
 const d=toolDialog('Rei Ayanami · '+account)
 const p=make('p','','Consultando painel…')
 p.style.whiteSpace='pre-wrap'
 d.append(p)
 try{
   const start=performance.now()
   await pvRequest('/ping',{})
   const result=await pvRequest('/local-command',{text,ms:performance.now()-start})
   p.textContent=result.reply
 }catch{p.textContent='Painel indisponível.'}
}

const pairButton=make('button','primaryTool','Conectar WhatsApp')
el('local').before(pairButton)
pairButton.hidden=true
let pairDialog, pairLast, pairBusy=false
function openPair(){
 if(pairDialog?.open)return
 const d=pairDialog=toolDialog('Conectar · '+account)
 const qr=make('img',''),note=make('p',''),phone=make('form',''),number=make('input','')
 const code=make('strong',''),send=make('button','primaryTool','Gerar código')
 const tabs=make('div','line')
 const retry=pvButton('Reconectar',async()=>{retry.disabled=true;try{await pvRequest('/reconnect',{})}finally{retry.disabled=false}})
 qr.alt='QR Code do WhatsApp'
 qr.style.cssText='width:min(260px,100%);margin:8px auto;border-radius:14px'
 number.type='tel';number.autocomplete='tel';number.placeholder='+55 11 99999 9999'
 number.setAttribute('aria-label','Telefone com DDI');number.required=true
 phone.style.cssText='gap:12px;flex-direction:column'
 code.style.cssText='text-align:center;font-size:20px;overflow-wrap:anywhere'
 phone.append(number,send,code)
 let byPhone=!!pairLast.byPhone,previousAuto
 const byQR=pvButton('QR Code',()=>{byPhone=false;draw()})
 const byNumber=pvButton('Número',()=>{byPhone=true;draw();number.focus()})
 tabs.append(byQR,byNumber)
 d.append(tabs,note,qr,phone,retry)
 function draw(){
   const {status,qr:image}=pairLast
   const auto=pairLast.autoCode||pairLast.autoError
   if(auto!==previousAuto){code.textContent=auto||'';previousAuto=auto}
   const offline=status==='Desconectada'
   retry.style.display=offline?'block':'none'
   byQR.disabled=!byPhone;byNumber.disabled=byPhone
   if(image&&qr.src!==image)qr.src=image
   if(!image)qr.removeAttribute('src')
   qr.style.display=image&&!byPhone?'block':'none'
   phone.style.display=byPhone?'flex':'none'
   send.disabled=!image||pairBusy
   note.textContent=offline?'Sessão desconectada.':!image?'Aguardando WhatsApp…':byPhone?'Informe o número com DDI. No celular, escolha conectar com número e digite o código.':'No WhatsApp, abra Dispositivos conectados e escolha Conectar dispositivo.'
 }
 phone.onsubmit=async e=>{
   e.preventDefault()
   if(send.disabled)return
   pairBusy=true;draw();code.textContent='Gerando…'
   try{
     const r=await pvRequest('/pair-phone',{phone:number.value})
     code.textContent=r.code||r.error
   }catch{code.textContent='Falha de conexão.'}
   finally{pairBusy=false;draw()}
 }
 d.refresh=draw
 draw()
}
pairButton.onclick=openPair
async function checkPair(){
 try{
   if(document.hidden||live&&pairButton.hidden&&!pairDialog?.open)return
   const prev=pairLast
   pairLast=await pvRequest('/pair-status',{})
   pairButton.hidden=['Conectada','Demonstração'].includes(pairLast.status)
   if(pairButton.hidden)pairDialog?.close()
   else if(!pairDialog?.open&&pairLast.qr&&!prev?.qr)openPair()
   else if(pairDialog?.open)pairDialog.refresh()
 }catch{}
}
checkPair()
setInterval(checkPair,2200)
