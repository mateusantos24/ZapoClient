import sharp from 'sharp'
import {contactList} from './attachments.mjs'
import {contactAction} from './contact-panel.mjs'

const creating=new WeakSet()
const fail=publicMessage=>{throw Object.assign(Error(publicMessage),{publicMessage})}
export async function newChat(client,box,data,current){
 const {kind,username,people=[],description='',photo,settings={},timer=0}=data
 const check=()=>{if(current()!==client)fail('A sessão mudou.')}
 if(kind==='lookup'){
   if(typeof username!=='string'||!/^@[\w.]{1,64}(:\d{4})?$/.test(username))fail('Confira o @nome de usuário.')
   const user=await client.profile.resolveUsername({username})
   if(user.status!=='found')fail(user.status==='key-required'?'Inclua a chave após o nome de usuário.':'Usuário não encontrado.')
   check()
   return {to:user.jid,pn:user.pnJid?.split('@')[0],name:'@'+(user.username||username.slice(1))}
 }
 if(data.confirmed!==true)fail('Confirme a operação.')
 if(kind==='contact'){
   if(!/^\d{7,15}$/.test(data.pn))fail('Informe o telefone com DDI.')
   return contactAction(client,box,current,{to:data.pn+'@s.whatsapp.net',action:'edit',confirmed:true,value:data.value})
 }
 if(!['group','community'].includes(kind)||creating.has(client))fail('Operação indisponível ou em andamento.')
 const community=kind==='community'
 if(!Array.isArray(people)||new Set(people).size!==people.length||community&&people.length)fail('Confira a seleção.')
 const available=new Set(contactList(client,box).filter(p=>!p.me).map(p=>p.pn))
 if(people.some(p=>!available.has(p)))fail('Confira os contatos desta sessão.')
 const name=typeof data.name==='string'&&data.name.trim()||(!community?'Novo grupo':'')
 if(!name||name.length>100||typeof description!=='string'||description.length>2048||![0,86400,604800,7776000].includes(timer))fail('Confira nome, descrição e duração.')
 const group=client.group
 const methods={
   edit:v=>group.setSetting(id,'restrict',!v),
   send:v=>group.setSetting(id,'announcement',!v),
   add:v=>group.setMemberAddMode(id,v?'all_member_add':'admin_add'),
   link:v=>group.setMemberLinkMode(id,v?'all_member_link':'admin_link'),
   approval:v=>group.setSetting(id,'membership_approval_mode',v)
 }
 if(!settings||Object.entries(settings).some(([k,v])=>!Object.hasOwn(methods,k)||typeof v!=='boolean'))fail('Permissões inválidas.')
 let id,image
 creating.add(client)
 try{
   if(photo){
     try{image=await sharp(Buffer.from(photo,'base64'),{limitInputPixels:4096000}).resize(640,640).jpeg().toBuffer()}
     catch{fail('Imagem inválida. Escolha outra foto.')}
   }
   check()
   const meta=community?await group.createCommunity(name,{description,membershipApprovalMode:settings.approval?'request_required':'open',createGeneralChat:true}):
     await group.createGroup(name,people.map(p=>p+'@s.whatsapp.net'),{description})
   id=meta?.jid
   if(!id?.endsWith('@g.us'))fail('Criação sem confirmação. Confira o WhatsApp antes de repetir.')
   const warnings=[]
   async function apply(label,run){
     try{check();await run()}catch{warnings.push(label)}
   }
   if(!community){
     const defaults={edit:!meta.restrict,send:!meta.announce,approval:meta.membershipApprovalEnabled,add:meta.memberAddMode?meta.memberAddMode==='all_member_add':undefined,link:meta.memberLinkMode?meta.memberLinkMode==='all_member_link':undefined}
     for(const [k,v] of Object.entries(settings))if(defaults[k]!==v)await apply(({edit:'edição',send:'envio',add:'adição',link:'convites',approval:'aprovação'})[k],()=>methods[k](v))
     if(timer)await apply('mensagens temporárias',()=>group.setEphemeralDuration(id,timer))
   }
   if(image)await apply('foto',()=>client.profile.setProfilePicture(image,id))
   box.confirmMember?.(client,id);box.invalidate?.()
   return {to:id,name:meta.subject||name,warnings}
 }finally{creating.delete(client)}
}
