const color=process.stdout.isTTY && process.env.NO_COLOR===undefined && process.env.TERM!=='dumb'
const paint=(code,s)=>color?'\x1b['+code+'m'+s+'\x1b[0m':s
const green=s=>paint('1;92',s)
const dim=s=>paint('90',s)
const rows=[
 '██████  █████  █████  █████     ██   ██ ██████ █████ ',
 '    ██ ██   ██ ██  ██ ██  ██    ██   ██ ██     ██  ██',
 '  ███  ███████ █████  ██  ██    ██ █ ██ █████  █████ ',
 ' ██    ██   ██ ██     ██  ██    ███████ ██     ██  ██',
 '██████ ██   ██ ██     █████      ██ ██  ██████ █████ '
]
export function banner(name,demo){
 console.log()
 if((process.stdout.columns||80)<58)console.log(green('  ZAPO WEB'))
 else rows.forEach((row,i)=>console.log('  '+paint('1;38;5;'+[121,120,84,83,47][i],row)))
 console.log('\n  '+green('Zapo Client Web')+'  ·  '+name+'  ·  '+(demo?'Demonstração':'WhatsApp'))
 console.log(dim('  '+'─'.repeat(Math.min(53,Math.max(1,(process.stdout.columns||80)-3)))))
 console.log('  '+dim('Iniciando…')+'  '+(process.versions.bun?'Bun '+process.versions.bun:'Node '+process.version))
}
export function ready(host,count){
 console.log('  '+green('Painel local')+'  '+paint('1;96','http://'+host))
 console.log('  '+count+(count===1?' sessão':' sessões')+dim('  ·  Ctrl+C para encerrar')+'\n')
}
const messages={
 'Demonstração':'Simulação local, sem conexão com o WhatsApp',
 'Conectando':'Conectando ao WhatsApp…',
 'Escolher entrada':'Escolha como entrar no painel web',
 'Ler QR Code':'Escolha QR Code ou número no painel web',
 'Pareada':'Pareamento confirmado. Aguardando conexão…',
 'Conectada':'Autenticado e conectado ao WhatsApp',
 'Desconectada':'Desconectado. Confira a conexão no painel.'
}
export function sessionLog(write=console.log){
 const last=new Map()
 return ({id,label,status})=>{
   if(last.get(id)===status||!messages[status])return
   last.set(id,status)
   const time=new Date().toLocaleTimeString('pt-BR',{hour12:false})
   const text=messages[status]
   const line=status==='Conectada'?green('✓ '+text):status==='Desconectada'?paint('91','× '+text):paint('93','• '+text)
   write('  '+dim(time)+'  '+green('['+label+']')+'  '+line)
 }
}
