import sharp from 'sharp'
import {download as downloadPhoto} from '../plugins/groups.mjs'

const revisions=new WeakMap()
const choices={
 lastSeen:['all','contacts','contact_blacklist','none'],
 online:['all','match_last_seen'],
 profilePicture:['all','contacts','contact_blacklist','none'],
 about:['all','contacts','contact_blacklist','none'],
 readReceipts:['all','none'],groupAdd:['all','contacts','contact_blacklist'],
 callAdd:['all','known']
}
const phone=id=>id?.replace(/:\d+@/,'@')
const contact=id=>typeof id==='string'&&/^\d{5,20}@(s\.whatsapp\.net|lid)$/.test(id)
const attempt=async fn=>{try{return await fn()}catch{return null}}
function watch(client){
 if(revisions.has(client))return revisions.get(client)
 const rev={photo:0,privacy:0,details:0}
 revisions.set(client,rev)
 client.on?.('privacy',()=>rev.privacy++)
 client.on?.('blocklist',()=>rev.privacy++)
 client.on?.('picture',e=>{
   const c=client.getCredentials()
   const target=phone(e.targetJid||e.chatJid||e.rawNode?.attrs?.from)
   if(target&&[phone(c?.meJid),phone(c?.meLid)].includes(target)){
     rev.removed=e.action==='delete'
     rev.photo++
   }
 })
 return rev
}
export function profilePhotoRevision(client){
 if(!client)return null
 const rev=watch(client)
 return {version:rev.photo,removed:!!rev.removed}
}
function fail(publicMessage){throw Object.assign(Error(publicMessage),{publicMessage})}
const blockedPhotos=new WeakMap(),pickerPhotos=new WeakMap()
export function registerPickerContacts(client,people){
 const old=pickerPhotos.get(client)
 pickerPhotos.set(client,new Map(people.filter(x=>!x.me).map(x=>{
   const id=x.pn+'@s.whatsapp.net'
   return [id,old?.get(id)||0]
 })))
 return people
}
export async function ownProfile(client,box,current,sessionId,section,data={}){
 const creds=client.getCredentials()
 const jid=phone(creds.meJid)
 if(!jid||!/^\d+@s\.whatsapp\.net$/.test(jid))throw Error()
 const number='+'+jid.split('@')[0],name=creds.meDisplayName||creds.pushName||''
 const rev=watch(client),p=client.profile,privacy=client.privacy
 const check=()=>{
   if(current()!==client||phone(client.getCredentials()?.meJid)!==jid)fail('A sessão mudou. Reabra o perfil.')
 }
 check()
 const {field,value,key}=data
 const options=Object.hasOwn(choices,key)?choices[key]:[]
 const listKey=options.includes('contact_blacklist')
 let result
 if(section==='save'){
   if(data.confirmed!==true||data.number!==number)fail('Confirme a conta antes de salvar.')
   if(field==='name'&&typeof value==='string'&&value.trim()&&[...value].length<=25&&!/[\r\n]/.test(value)){
     await p.setPushName(value.trim())
     check();box.updateOwnIdentity?.(value.trim())
   }else if(field==='about'&&typeof value==='string'&&[...value].length<=50){
     const emoji=data.emoji||'',seconds=data.seconds??86400
     if(typeof emoji!=='string'||emoji.length>64||emoji&&(!/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(emoji)||[...new Intl.Segmenter().segment(emoji)].length!==1))fail('Escolha um emoji.')
     if(!Number.isSafeInteger(seconds)||seconds<60||seconds>31536000)fail('Duração inválida.')
     const text=value.trim()||null
     await p.setTextStatus({text,emoji:emoji||null,ephemeralDurationSec:text||emoji?seconds:0})
   }else if(field==='photo'&&typeof value==='string'&&value.length<=1400000&&value.startsWith('/9j/')){
     const image=await sharp(Buffer.from(value,'base64'),{limitInputPixels:16000000}).rotate().resize(640,640).jpeg({quality:90}).toBuffer()
     check()
     await p.setProfilePicture(image)
   }else if(field==='removePhoto'&&value===true){
     await p.deleteProfilePicture()
   }else if(field==='privacy'&&options.includes(value)&&value!=='contact_blacklist'){
     const settings=await privacy.getPrivacySettings()
     if(settings[key]!==data.before||settings[key]==null)fail('A configuração mudou. Atualize antes de editar.')
     check()
     await privacy.setPrivacySetting(key,value)
   }else if(field==='timer'&&[0,86400,604800,7776000].includes(value)){
     await p.setDisappearingMode(value)
   }else if(['block','unblock','exclude','include'].includes(field)&&contact(value)&&![jid,phone(creds.meLid)].includes(value)){
     if(field==='block'||field==='unblock')await privacy[field==='block'?'blockUser':'unblockUser'](value)
     else{
       if(!listKey)fail('Categoria inválida.')
       const settings=await privacy.getPrivacySettings()
       if(settings[key]!==data.before||!options.includes(settings[key]))fail('Atualize a privacidade antes de editar.')
       if(field==='include'&&settings[key]!=='contact_blacklist')fail('Lista indisponível.')
       check()
       await privacy.setDisallowedList(key,{[field==='exclude'?'add':'remove']:[value]})
     }
   }else fail('Valor inválido para esta configuração.')
   check()
   if(field==='photo'||field==='removePhoto')rev.removed=field==='removePhoto'
   rev[['photo','removePhoto'].includes(field)?'photo':['name','about'].includes(field)?'details':'privacy']++
   return {ok:true}
 }
 if(section==='blockedPhoto'||section==='pickerPhoto'){
   const allowed=(section==='pickerPhoto'?pickerPhotos:blockedPhotos).get(client)
   if(!allowed?.has(value))fail('Contato indisponível.')
   const lid=box.lookup?.(value)?.lid
   const cached=box.avatar?.(value)||(lid&&box.avatar?.(lid+'@lid'))
   if(cached)return {avatar:cached}
   if(Date.now()-allowed.get(value)<300000)return {}
   allowed.set(value,Date.now())
   const bytes=await attempt(async()=>downloadPhoto(await p.getProfilePicture(value,'preview')))
   check()
   if(bytes)await box.saveAvatar?.(value,bytes)
   return {avatar:box.avatar?.(value)}
 }
 if(section==='revision')return {...rev,name,number}
 if(section==='list'){
   const list=key==='blocked'?await privacy.getBlocklist():listKey?await privacy.getDisallowedList(key):null
   if(!list)fail('Lista indisponível.')
   if(key==='blocked'){
     const old=blockedPhotos.get(client)
     blockedPhotos.set(client,new Map(list.jids.filter(contact).map(id=>[id,old?.get(id)||0])))
   }
   result={entries:list.jids.filter(contact).map(id=>{
     const person=box.lookup?.(id)
     const entry={id,name:person?.name||''}
     if(key==='blocked'){
       const alias=id.endsWith('@lid')?person?.pn&&person.pn+'@s.whatsapp.net':person?.lid&&person.lid+'@lid'
       if(person?.pn)entry.pn=person.pn
       const avatar=box.avatar?.(id)||(alias&&box.avatar?.(alias))
       if(avatar)entry.avatar=avatar
     }
     return entry
   })}
 }else if(section==='privacy'){
   const [settings,blocked,mode]=await Promise.all([
     attempt(()=>privacy.getPrivacySettings()),attempt(()=>privacy.getBlocklist()),attempt(()=>p.getDisappearingMode([jid]))
   ])
   const values={}
   for(const key of Object.keys(choices))if(typeof settings?.[key]==='string')values[key]=settings[key]
   result={values,blocked:blocked?.jids?.length,timer:mode?.[0]?.duration,choices}
 }else if(section==='avatar'){
   const ids=[jid,phone(creds.meLid)].filter(contact)
   const version=rev.photo
   let avatar
   if(!rev.removed){
     for(const kind of ['image','preview']){
       for(const to of ids){
         check()
         avatar=await attempt(async()=>{
           const bytes=await downloadPhoto(await p.getProfilePicture(to,kind))
           if(!bytes)return
           const image=await sharp(bytes,{limitInputPixels:16000000}).rotate().resize(960,960,{fit:'inside',withoutEnlargement:true}).jpeg({quality:90}).toBuffer()
           return 'data:image/jpeg;base64,'+image.toString('base64')
         })
         if(avatar)break
       }
       if(avatar)break
     }
   }
   if(version!==rev.photo)throw Error('Foto alterada')
   if(!rev.removed&&!version&&!avatar)avatar=ids.map(id=>box.avatar?.(id)).find(Boolean)
   result={name,number,avatar,version,removed:!!rev.removed}
 }else{
   const [user,status]=await Promise.all([
     attempt(()=>p.getOwnUsername()),
     attempt(async()=>{
       const list=await attempt(()=>p.getTextStatuses([jid]))
       return list?.[0]??{text:(await p.getStatus(jid)).status}
     })
   ])
   check();box.updateOwnIdentity?.(name,user?.username)
   result={name,number,username:user?.username||'',about:status?.text??'',...(status?.emoji?{emoji:status.emoji}:{}),...(status?.ephemeralDurationSec?{seconds:status.ephemeralDurationSec}:{})}
 }
 check()
 return result
}
