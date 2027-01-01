function setupReleaseCheck(){
 const button=pvButton('Verificar atualizações',()=>check(true),'appVersion')
 el('local').after(button)
 let busy=false,timer
 const progress=make('progress','releaseProgress')
 progress.hidden=true;progress.setAttribute('aria-label','Download da atualização');button.after(progress)
 async function check(manual=false){
   if(busy||document.hidden)return
   busy=true;button.disabled=true
   if(manual)button.textContent='Verificando…'
   try{
     const info=await pvRequest('/app-version',{})
     const text=info.error?'Verificação indisponível':info.available?'Atualização disponível · v'+info.latest:'Versão atualizada'
     button.textContent=info.available?text:'ZapoClient · v'+info.installed+'  ↻'
     const downloading=info.phase==='download'
     progress.hidden=!downloading
     if(downloading){
       progress.max=info.total;progress.value=info.received
       button.textContent='Baixando · '+Math.floor(100*info.received/info.total)+'% · '+(info.received/1048576).toFixed(1)+' / '+(info.total/1048576).toFixed(1)+' MB'
     }else if(info.phase==='checking')button.textContent='Verificando pacote…'
     else if(info.phase==='ready')button.textContent='Atualização pronta · reabra para instalar v'+info.latest
     else if(info.phase==='failed')button.textContent='Falha na atualização · nova tentativa automática'
     clearTimeout(timer)
     if(downloading||info.phase==='checking')timer=setTimeout(()=>check(),900)
     button.title=text+' · Verificar atualizações'
     button.classList.toggle('available',!!info.available)
     if(manual){
       const d=toolDialog('Atualizações do ZapoClient')
       d.append(make('p','','Versão instalada · '+info.installed),make('p','',info.error?'Não foi possível consultar o GitHub. Tente novamente mais tarde.':'Última versão no GitHub · '+info.latest))
       d.append(make('p','','SDK zapo-js · '+info.sdkVersion),pvButton('Armazenamento · '+account,()=>localCommand('/storage')))
       d.append(pvButton('✦  Novidades da versão · v'+info.installed,()=>showChangelog(info.installed)))
       d.append(pvButton('☷  Gerenciar sessões',()=>manageAccounts(false)))
       d.append(pvButton('Últimos registros de conexão',connectionHistory))
       if(window.chrome?.webview)startupSwitch(d)
       if(info.phase==='ready')d.append(make('p','','Pacote verificado. Feche e abra o ZapoClient para atualizar.'))
       if(info.phase==='failed')d.append(make('p','','O pacote não pôde ser baixado ou validado. A versão atual foi mantida.'))
       if(info.available){
         const a=make('a','','Ver atualização no GitHub ↗')
         a.href=info.url;a.target='_blank';a.rel='noopener noreferrer';a.style.color='var(--green)';d.append(a)
       }else if(!info.error)d.append(make('p','','Você está em dia.'))
     }
   }catch{button.textContent='Verificação indisponível · ↻'}
   finally{busy=false;button.disabled=false}
 }
 check()
 setInterval(()=>check(),900000)
 window.addEventListener('online',()=>check())
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()})
}
setupReleaseCheck()

function startupSwitch(d){
 const bridge=window.chrome.webview
 const button=pvButton('',()=>bridge.postMessage('startup'),'startupToggle')
 const label=make('span','','Consultar…')
 button.append('Iniciar com o Windows',label)
 button.disabled=true
 function receive({data}){
   if(!['startup-on','startup-off','startup-error'].includes(data))return
   const enabled=data==='startup-on'
   button.disabled=data==='startup-error'
   button.dataset.state=data
   button.setAttribute('aria-pressed',String(enabled))
   label.textContent=button.disabled?'Indisponível':enabled?'● Ativado':'● Desativado'
 }
 bridge.addEventListener('message',receive)
 d.append(button)
 bridge.postMessage('startup-state')
 const timer=setInterval(()=>{if(!document.hidden)bridge.postMessage('startup-state')},2500)
 d.addEventListener('close',()=>{clearInterval(timer);bridge.removeEventListener('message',receive)},{once:true})
}
function confirmDisconnect(name){
 return new Promise(resolve=>{
   const dialog=make('dialog','disconnectPrompt')
   const title=make('h2','','Deseja desconectar?')
   const note=make('p','','Para usar a conta '+name+' novamente, você precisará vinculá-la pelo celular. O histórico salvo neste PC será mantido.')
   title.id='disconnectHeading';note.id='disconnectNote'
   dialog.setAttribute('aria-labelledby',title.id)
   dialog.setAttribute('aria-describedby',note.id)
   const leave=pvButton('Desconectar',()=>dialog.close('logout'),'leave')
   const cancel=pvButton('Cancelar',()=>dialog.close('cancel'))
   cancel.autofocus=true
   dialog.append(title,note,leave,cancel)
   dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='logout')}
   document.body.append(dialog)
   dialog.showModal()
   cancel.focus()
 })
}
function disconnectButton(hint){
 const id=sessions.id
 const logout=pvButton('↪  Desconectar '+account,async()=>{
   if(!await confirmDisconnect(account)||sessions.id!==id||!logout.isConnected)return
   logout.disabled=true
   try{
     const result=await pvRequest('/local-command',{text:'/logout-session',confirmId:id})
     if(!result.ok)throw Error()
     location.reload()
   }catch{hint.textContent='Desconexão sem confirmação. Confira os dispositivos conectados no celular.';logout.disabled=false}
 },'disconnectAccount')
 return logout
}
function manageAccounts(focus){
 const panel=toolDialog('Contas do WhatsApp')
 panel.classList.add('accountsPanel')
 const count=make('div','accountCount'),list=make('div','accountList'),hint=make('p','accountHint','Reinicie o ZapoClient para aplicar as alterações. Desativar mantém o histórico e o vínculo no celular.')
 hint.setAttribute('role','status')
 const field=make('input','')
 field.placeholder='Nome da nova conta';field.maxLength=32;field.setAttribute('aria-label',field.placeholder)
 const add=pvButton('＋  Adicionar conta do WhatsApp',()=>{
   const label=field.value.trim()
   if(rows.some(x=>x.label.trim().toLowerCase()===label.toLowerCase())){hint.textContent='Esse nome já existe. Escolha outro ou ative a conta na lista.';return}
   if(label)render({id:'sessao-'+crypto.randomUUID().slice(0,8),label,enabled:true})
 },'accountAdd')
 panel.append(count,field,add,hint,list)
          const danger=make('details','')
         danger.style.cssText='margin-top:22px;color:#ff8585'
         const logout=disconnectButton(hint)
         danger.append(make('summary','','⚠  Zona de risco'),logout,pvButton('Limpar marcações de Status vistos',()=>{
           if(!confirm('Limpar apenas as marcações locais de Status de '+account+'?'))return
           for(const key of Object.keys(localStorage))if(['status:','story-position:'].some(prefix=>key.startsWith(prefix+sessions.id+':')))localStorage.removeItem(key)
           hint.textContent='Marcações locais removidas.';updateStories(storyRows)
         }))
         panel.append(danger)

 let rows=[],limit=0,loading=false
 function controls(){
   field.disabled=loading||rows.length>=limit
   add.disabled=field.disabled||!field.value.trim()
   list.inert=loading
 }
 field.oninput=controls
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.repeat)add.click()}
 async function render(change){
   loading=true;controls()
   try{
     const data=await pvRequest('/app-version',{sessions:true,change})
     if(data.demo){hint.textContent='Contas indisponíveis na demonstração.';return}
     rows=data.rows;limit=data.limit||10
     const enabled=rows.filter(x=>x.enabled).length
     count.textContent=rows.length+' / '+limit+' sessões · '+enabled+' habilitadas'
     list.replaceChildren()
     for(const row of rows){
       const line=make('div','accountRow'),desc=make('div','expand')
       const active=row.id===sessions.id
       desc.append(make('b','',row.label+(active?' · atual':'')),make('small','',!row.enabled?(row.online?'Desativa ao reiniciar':'Desativada'):row.online?'Conectada':'Habilitada · offline'))
       const button=pvButton(row.enabled?'Desativar':'Ativar',()=>{
         if(row.enabled&&!confirm('Desativar '+row.label+' ao reiniciar?'))return
         render({id:row.id,enabled:!row.enabled})
       })
       button.disabled=row.enabled?enabled<=1:enabled>=limit
       line.append(make('span','accountIcon'+(row.online?' online':''),Array.from(row.label)[0]?.toUpperCase()||'◉'),desc,button)
       list.append(line)
     }
     if(change){field.value='';hint.textContent='✓ Salvo. Reinicie o ZapoClient para aplicar.'}
     if(rows.length>=limit)hint.textContent+=' Limite atingido. Use as contas da lista.'
   }catch{hint.textContent='Não foi possível concluir. Confira o nome e o limite de contas.'}
   finally{loading=false;controls()}
 }
 render().then(()=>{if(focus&&!field.disabled)field.focus()})
}

function showChangelog(installed){
 const d=toolDialog('Novidades do ZapoClient')
 d.classList.add('changeLog')
 const entries=[
   ['1.2.8','Confirmação de desconexão',['Confira a conta antes de desconectar. Use Cancelar ou Esc para voltar sem alterar a sessão.']],
   ['1.2.7','Janela do ZapoClient PC',['O aplicativo lembra a posição, o tamanho e se a janela estava maximizada. Se o monitor mudar, a janela volta para a área visível.']],
   ['1.2.6','Novo visual dos canais',[
     'Toque no avatar para ver dados do canal. Use o sino para silenciar e a lupa para pesquisar.',
     'Compartilhe o link pelo menu e veja fotos, vídeos e reações agrupadas quando disponíveis.',
     'Veja o contador de arquivadas não lidas na barra lateral e o @ de menções pendentes na lista.',
     'Confira as datas no histórico e volte às novas publicações com a seta verde.'
   ]],
   ['1.2.5','Conexão pelo celular',['O aviso de leitura offline agora aparece só na escolha de conexão.']],
   ['1.2.4','Fotos offline',['Fotos comuns carregadas ficam disponíveis enquanto estiverem no cache. Miniaturas são identificadas no modo offline.']],
   ['1.2.3','Histórico offline',[
     'Consulte conversas salvas sem vincular o celular novamente.',
     'Veja as últimas conexões e os códigos informados pelo WhatsApp.'
   ]],
   ['1.2.2','Figurinhas, perfil e Windows',[
     'Confira se a inicialização está ativada e desconecte a conta pelo perfil.',
     'Nomes recebidos do WhatsApp ajudam a identificar contatos sem nome salvo.',

     'Abra pacotes recebidos e salve as figurinhas WebP por conta.',
     'Em Meus pacotes, escolha uma figurinha ou compartilhe o pacote com a conversa aberta.'
   ]],
   ['1.2.1','Contas e armazenamento',[
     'Adicione uma conta diretamente pelo seletor da conversa.',
     'Gerencie até 10 sessões, incluindo as desativadas.',
     'Veja o espaço usado e as estatísticas da sessão com ícones.',
     'Consulte as novidades da versão mesmo sem internet.'
   ]],
   ['1.2.0','Atualizações e conversas',[
     'Baixe atualizações verificadas e aplique ao reabrir o aplicativo.',
     'Use Shift+Enter nas legendas e mencione participantes do grupo.',
     'Pause os Status e acompanhe novas publicações.',
     'Escolha se o ZapoClient inicia com o Windows.'
   ]]
 ]
 for(const [version,title,items] of entries){
   const section=make('article',''),head=make('div','changeVersion','v'+version)
   if(version===installed)head.append(make('span','','Instalada'))
   const list=make('ul','')
   for(const item of items)list.append(make('li','',item))
   section.append(head,make('strong','',title),list)
   d.append(section)
 }
 const link=make('a','','Ver releases no GitHub ↗')
 link.href='https://github.com/mateusantos24/ZapoClient/releases'
 link.target='_blank';link.rel='noopener noreferrer';d.append(link)
 return d
}
