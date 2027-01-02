function setupUsage(){
 const key='zapo.week.'+sessions.id
 let last=Date.now(),activity=last,online=false,started=false,streak=0,days={}
 try{days=JSON.parse(localStorage.getItem(key)||'{}')}catch{}
 const date=t=>new Date(t).toLocaleDateString('sv-SE')
 const dates=()=>Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()+i-6);return date(d)})
 const active=()=>!document.hidden&&document.hasFocus()
 let focused=active()
 function tick(){
   const now=Date.now(),dt=Math.max(0,now-last),hour=new Date(last).getHours()
   const day=days[date(last)]??={screen:0,connected:0,longest:0,drops:0,returns:0,hours:Array(24).fill(0)}
   if(dt<=65000){
     if(online){day.connected+=dt;streak+=dt;day.longest=Math.max(day.longest,streak)}
     if(focused){
       const elapsed=Math.max(0,Math.min(dt,activity+120000-last))
       day.screen+=elapsed;day.hours[hour]+=elapsed
     }
   }else streak=0
   if(online&&!live){day.drops++;streak=0}
   if(!online&&live&&started)day.returns++
   if(live)started=true
   online=live;focused=active();last=now
   const keep=dates()
   for(const k in days)if(!keep.includes(k))delete days[k]
   try{localStorage.setItem(key,JSON.stringify(days))}catch{}
 }
 for(const event of ['pointermove','pointerdown','keydown','wheel'])window.addEventListener(event,()=>{if(Date.now()-activity>120000)tick();activity=Date.now()},{passive:true})
 for(const event of ['focus','blur','pagehide'])window.addEventListener(event,tick)
 document.addEventListener('visibilitychange',tick)
 setInterval(tick,15000)
 function report(){
   tick()
   const d=toolDialog('Relatório semanal · '+account),rows=dates().filter(k=>days[k])
   const total=k=>rows.reduce((s,x)=>s+days[x][k],0)
   const fmt=n=>Math.floor(n/3600000)+'h '+Math.floor(n/60000%60)+'min'
   const peak=a=>Math.max(...a)?a.indexOf(Math.max(...a))+'h':'—'
   const hours=Array.from({length:24},(_,i)=>rows.reduce((n,k)=>n+days[k].hours[i],0))
   d.append(make('p','','Últimos 7 dias · '+rows.length+' com registro'),
     make('p','','Tela ativa · '+fmt(total('screen'))+' · média diária '+fmt(total('screen')/Math.max(1,rows.length))),
     make('p','','Conectado · '+fmt(total('connected'))+' · maior sessão '+fmt(Math.max(0,...rows.map(k=>days[k].longest)))),
     make('p','','Quedas · '+total('drops')+' · retornos à conexão · '+total('returns')+' · pico '+peak(hours)))
   for(const k of rows){
     const bar=make('progress',''),x=days[k];bar.max=Math.max(3600000,...rows.map(a=>days[a].screen));bar.value=x.screen
     bar.style.cssText='width:100%;accent-color:#28ce8a'
     d.append(make('small','',k.slice(8)+'/'+k.slice(5,7)+' · '+fmt(x.screen)+' · pico '+peak(x.hours)),bar)
   }
   d.append(make('small','','Neste navegador e conta, desde a atualização. Tela ativa exige foco e atividade nos últimos 2 min. Conexão medida com o painel aberto.'))
 }
 return {report,tick}
}
const zapoUsage=setupUsage()
window.zapoUsageTick=zapoUsage.tick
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
       if(info.stats)d.append(make('p','',info.stats.minutes+' min em execução · '+[...contacts.values()].filter(c=>c.group).length+' grupos na lista · '+info.stats.today+' registros hoje'))
       d.append(make('p','','SDK zapo-js · '+info.sdkVersion),pvButton('Armazenamento · '+account,()=>localCommand('/storage')))
       d.append(pvButton('✦  Novidades da versão · v'+info.installed,()=>showChangelog(info.installed)))
       d.append(pvButton('☷  Gerenciar sessões',()=>manageAccounts(false)))
       d.append(pvButton('Relatório semanal · Tempo de uso',zapoUsage.report))
       d.append(pvButton('Convites · voltar a perguntar',e=>{localStorage.removeItem(invitePref);e.currentTarget.textContent='Convites · perguntar sempre'}))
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
 let timeout
 function request(command){
   clearTimeout(timeout)
   timeout=setTimeout(()=>receive({data:'startup-error'}),4000)
   try{bridge.postMessage(command)}catch{receive({data:'startup-error'})}
 }
 const button=pvButton('',()=>request(button.dataset.state==='startup-error'?'startup-state':'startup'),'startupToggle')
 const label=make('span','','Consultar…')
 button.append('Iniciar com o Windows',label)
 button.disabled=true
 function receive({data}){
   if(!['startup-on','startup-off','startup-error'].includes(data))return
   const enabled=data==='startup-on'
   clearTimeout(timeout);timeout=null
   button.disabled=false
   button.dataset.state=data
   button.setAttribute('aria-pressed',String(enabled))
   label.textContent=data==='startup-error'?'Tentar novamente':enabled?'● Ativado':'● Desativado'
 }
 bridge.addEventListener('message',receive)
 d.append(button)
 request('startup-state')
 const timer=setInterval(()=>{if(!document.hidden&&!timeout&&button.dataset.state!=='startup-error')request('startup-state')},5000)
 d.addEventListener('close',()=>{clearTimeout(timeout);clearInterval(timer);bridge.removeEventListener('message',receive)},{once:true})
}
function confirmDisconnect(name,action,detail){
 return new Promise(resolve=>{
   const dialog=make('dialog','disconnectPrompt')
   const title=make('h2','',action||'Deseja desconectar?')
   const note=make('p','',detail||'Para usar a conta '+name+' novamente, você precisará vinculá-la pelo celular. O histórico salvo neste PC será mantido.')
   title.id='disconnectHeading';note.id='disconnectNote'
   dialog.setAttribute('aria-labelledby',title.id)
   dialog.setAttribute('aria-describedby',note.id)
   const leave=pvButton(action?'Confirmar':'Desconectar',()=>dialog.close('logout'),'leave')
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
 const count=make('div','accountCount'),list=make('div','accountList'),hint=make('p','accountHint','Abra uma conta para trocar de sessão. Desativar tem efeito ao reiniciar e mantém o histórico.')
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
         danger.append(make('summary','','⚠  Zona de risco'),logout,pvButton('Limpar marcações de Status vistos',async()=>{
           const sid=sessions.id;if(!await confirmDisconnect(account,'Limpar marcações?','Remove apenas as marcações locais de Status de '+account+'.')||sid!==sessions.id)return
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
     showAccounts(rows.filter(x=>x.loaded))
     const enabled=rows.filter(x=>x.enabled).length
     count.textContent=rows.length+' / '+limit+' sessões · '+enabled+' habilitadas'
     list.replaceChildren()
     for(const row of rows){
       const line=make('div','accountRow'),desc=make('div','expand')
       const active=row.id===sessions.id
       desc.append(make('b','',row.label+(active?' · atual':'')),make('small','',!row.enabled?(row.loaded?'Desativa ao reiniciar':'Desativada'):row.online?'Conectada':row.loaded?'Offline · abrir para conectar':'Aguardando início'))
       const button=pvButton(row.enabled?'Desativar':'Ativar',()=>{
         if(row.enabled&&!confirm('Desativar '+row.label+' ao reiniciar?'))return
         render({id:row.id,enabled:!row.enabled})
       })
       button.disabled=row.enabled?enabled<=1:enabled>=limit
       line.append(make('span','accountIcon'+(row.online?' online':''),Array.from(row.label)[0]?.toUpperCase()||'◉'),desc,button)
       line.style.flexWrap='wrap'
       desc.firstChild.style.fontSize='15px'
       if(row.enabled&&!active){
         const open=pvButton('Abrir',async()=>{
           if(!row.loaded)await render({id:row.id,enabled:true})
           if(rows.some(x=>x.id===row.id&&x.loaded)&&!acting)location.assign('./?session='+encodeURIComponent(row.id))
         })
         line.insertBefore(open,button)
       }
       if(!row.enabled&&!row.loaded&&!active&&row.id!=='principal'){
         const remove=pvButton('Remover',async()=>{
           if(await confirmDisconnect(row.label,'Remover '+row.label+' da lista?','O histórico e os dados de acesso continuam no PC. O vínculo no celular será mantido. Adicionar o mesmo nome cria uma nova sessão.'))render({id:row.id,enabled:false,remove:true,confirmed:true})
         })
         remove.style.color='#ff8585';line.append(remove)
       }
       list.append(line)
     }
     if(change){field.value='';hint.textContent=change.remove?'Conta removida da lista.':change.enabled?'Conta habilitada. Clique em Abrir para trocar.':'Desativação salva. Reinicie para encerrar a sessão.'}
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
   ['1.2.33','Comandos locais e externos',["Use + → Comandos locais para ativar ou desativar os atalhos por conta.","Comandos externos como /acessopainel seguem para a conversa. Use //menu ou Enviar como texto para enviar /menu.","Enter respeita o texto digitado. Use Tab ou as setas para completar uma sugestão."]],
   ['1.2.32','Mensagens não lidas',["Contadores de não lidas salvos por conta ao reiniciar o PC.","Horários em verde, menções e totais nas conversas, nos grupos e nas arquivadas.","A abertura automática da primeira conversa preserva as não lidas."]],
   ['1.2.31','Mensagens longas',['Texto até 65.536, contador e divisão manual.','Mova legendas longas para o rascunho da conversa.']],
   ['1.2.30','Escolha de conta',['Clique na foto inferior para trocar de conta ou editar o perfil. Escolha um avatar local sem mudar a foto no WhatsApp. A conexão é atualizada a cada três segundos.','Iniciar com o Windows funciona nas demais sessões e permite repetir a consulta.']],
   ['1.2.29','Status e tempo de uso',['Volte do modo leitura à vinculação pelo × ou por Conectar ao WhatsApp.','Abra contas habilitadas e remova sessões inativas da lista.','Seletor de canal no editor e opção Apagar para administradores com confirmação.','Publicação de Status em canais administrados com confirmação de envio.','Filtro de canais dentro de Status para atualizações recebidas nas últimas 24 horas.','Até 10 mídias por lote, Ctrl+V, legendas individuais e progresso por publicação confirmada.','Posição das conversas, prévia ao cancelar e opções de convite.','Canais com barra lateral e atividade recebida, indícios de comandos e relatório semanal local.']],
   ['1.2.28','Conexão ao WhatsApp',['Indicador animado durante a conexão, com acesso ao histórico local.','Reconectar aparece após 20 segundos sem conexão.','Avisos separados para falta de internet, painel local indisponível e sessão desconectada.']],
   ['1.2.27','Dados da mensagem',['Recibos de grupos em lote e atualizações de entrega e leitura no painel lateral.','Nos grupos, ✓✓ indica entrega a pelo menos uma pessoa. Em azul, indica ao menos uma leitura.','Veja participantes, horários e quantos membros atuais ainda estão sem confirmação.']],
   ['1.2.26','Respostas aos avisos',['Leitura de respostas de outros dispositivos no histórico e ao receber mensagens. Campo de uma linha com expansão automática.']],
   ['1.2.25','Comunidades e respostas',['Status mostra primeiro quem reagiu, com as atividades mais recentes no topo de cada grupo.','Painel lateral alinhado, ícones e exemplos para criar comunidades.','Respostas com autor, horário e emojis. O painel permanece aberto após o envio.','Avisos usam a foto da comunidade quando disponível e exibem o cargo dos administradores identificados.']],
   ['1.2.24','Comunidades na lateral',['Nomes em uma linha e prévias compactas. Selecione Ver todos para explorar os grupos sincronizados e abra uma conversa à direita.']],
   ['1.2.23','Comunidades e notificações',['Abra Comunidades na barra lateral para ver avisos e grupos sincronizados, inclusive arquivados.','Responda e reaja aos avisos em botões separados. A prévia identifica respostas e reações.','As confirmações de ações nas conversas desaparecem após 3 segundos.']],
   ['1.2.22','Limpeza e armazenamento',['Avisos da comunidade com respostas e reações. Grupos desativados ficam disponíveis para consulta e limpeza local.','Em Armazenamento, abra Zona de risco para revisar conversas antes de limpar.','Filtre por privados, grupos, arquivadas ou seleção manual. A limpeza local aceita períodos de 7, 30 e 90 dias.','A compactação de state.sqlite é independente da limpeza. Nenhuma opção sai dos grupos.']],
   ['1.2.21','Bandeja do Windows',['Clique no ícone do ZapoClient perto do relógio para mostrar ou ocultar a janela. Clique com o botão direito e escolha Sair para encerrar.']],
   ['1.2.20','Selo de admin',['Ative ou desative o selo com um clique. A sincronização é automática e preserva a etiqueta em edição.']],
   ['1.2.19','Identificação nos avisos',['Novos avisos de alterações de grupo identificam sua conta como Você, com nome e @usuário quando disponíveis.']],
   ['1.2.18','Etiqueta do grupo',['Consulte novamente o selo de admin sem perder o rascunho. Se o estado estiver indisponível, escolha Exibir ou Ocultar antes de salvar.','A contagem de participantes exclui os títulos da lista.']],
   ['1.2.17','Zoom e legibilidade',['Aviso local quando falta até um dia para a próxima expiração conhecida no grupo.','Contagem regressiva maior, relógio no cabeçalho do grupo e ícone de mensagem fixada.','O ZapoClient PC lembra o zoom após fechar, reiniciar ou atualizar. Use Ctrl + 0 para voltar a 100%.']],
   ['1.2.16','Anti-Deleted',['Abra Perfil → Recursos do ZapoClient para ativar a captura e escolher os tipos de mensagem.','Relógio na foto do grupo e contagem regressiva em Dados do grupo até a próxima mensagem temporária carregada expirar.','Limite de 1 GB por sessão e expiração em 24 horas.','Limpeza permanente com confirmação na Zona de risco. O histórico normal é preservado.']],
   ['1.2.15','Enquetes e Status',['Legendas de Status acompanham edições recebidas do celular.','Status mantém a barra lateral e a conversa. Meu status abre as publicações ativas e o botão + cria uma nova.','Reabrir uma sequência já vista volta ao início. Novos Status entram na sequência e o vídeo mostra o progresso.','Clique no aviso de voto para localizar a enquete anterior.','Enquetes apagadas mostram participantes e votos por opção registrados localmente. A contagem separa registros posteriores à exclusão.']],
   ['1.2.14','Legendas após reiniciar',['Novos envios de mídia comum mantêm a referência de edição por até 15 minutos após o envio, mesmo ao reiniciar o aplicativo.','Avisos específicos para mídia sem referência e prazo vencido.']],
   ['1.2.13','Editar legendas',['Clique com o botão direito em uma foto, vídeo ou documento seu e escolha Editar legenda.','O editor mostra o limite de 1.024 caracteres e o horário de encerramento do prazo de 15 minutos.','Clique em editada para consultar as versões registradas pelo ZapoClient.']],
   ['1.2.12','Figurinhas de até 8 MB',['O cliente recebe figurinhas de até 8 MB e informa o tamanho quando o limite é ultrapassado.','FFmpeg reduz imagens estáticas pesadas. WebP animado usa otimização própria com limites de dimensões e quadros.','Conversões em fila e cache de prévias de até 16 MB.']],
   ['1.2.11','Conversas e desempenho',['Enter envia e Shift+Enter quebra a linha. Ctrl+Enter abre a revisão.','Citações com miniatura, GIFs em repetição e vídeos HD agrupados.','Fundo hexadecimal, Ler mais e atalhos no perfil.','Indicadores de leitura, agendamentos e estatísticas locais.']],
   ['1.2.10','Galeria de fotos e vídeos',['Abra uma foto ou vídeo para navegar pelas mídias carregadas na conversa com as setas ou miniaturas. Clique na foto para ampliar.']],
   ['1.2.9','Figurinhas na conversa',[
     'Figurinhas maiores, sem fundo de balão, com citação e horário separados.',
     'Abra a figurinha para consultar o pacote e o autor quando disponíveis, ouvir o áudio ou adicionar às favoritas.'
   ]],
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
