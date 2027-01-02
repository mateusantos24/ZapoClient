import {packContent} from './sticker-packs.mjs'
import {textOptions} from './compose.mjs'
import '../plugins/ffmpeg.mjs'
import {inspect} from './media.mjs'
import {groupParticipantIds,selectedSessionGroupParticipant} from '../../lib/utils/groupParticipants.js'
import sharp from 'sharp'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID,randomBytes} from 'node:crypto'
import {interactive} from './interactive.mjs'
const exec=promisify(execFile)
const max=64*1024*1024
function check(ok){if(!ok)throw Error('invalid')}
function field(v,n=256){check(typeof v==='string'&&v.trim()&&v.length<=n);return v.trim()}
async function convert(bytes,format){
 const dir=await mkdtemp(join(tmpdir(),'chrysalis-'))
 try{
   const source=join(dir,'input'),dest=join(dir,'result.'+format)
   await writeFile(source,bytes)
   const render=async args=>{
     await exec('ffmpeg',['-nostdin','-loglevel','error','-y','-protocol_whitelist','file','-format_whitelist','mov,matroska,webm,mp3,wav,ogg,aac,flac,gif,avi,asf,mpeg,mpegts','-threads','2','-i',source,'-map_metadata','-1',...args,'-fs','26000000',dest],{windowsHide:true,timeout:60000})
     const output=await readFile(dest)
     check(output.length&&output.length<=max)
     return output
   }
   if(format==='ogg')return await render(['-vn','-ac','1','-ar','48000','-c:a','libopus','-b:a','48k'])
   if(format==='mp4')return await render(['-vf','scale=min(1280\\,iw):-2:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-threads','2','-c:a','aac','-movflags','+faststart'])
   for(const [seconds,fps,q] of [[6,12,65],[4,9,45],[2,6,30]]){
     const out=await render(['-t',String(seconds),'-an','-vf','fps='+fps+',scale=512:512:force_original_aspect_ratio=increase,crop=512:512','-c:v','libwebp','-quality',String(q),'-loop','0'])
     if(out.length<=1000000)return out
   }
   throw Error()
 }finally{await rm(dir,{recursive:true,force:true})}
}
export async function prepareAttachment(d){
 const raw=Buffer.from(field(d.bytes,89500000),'base64')
 check(raw.length>0&&raw.length<=max)
 const type=d.kind,caption=String(d.caption||'')
 check([...caption].length<=1024)
 if(type==='document')return {type,media:raw,fileName:field(d.name).replace(/[\\/\x00-\x1f]/g,'_'),mimetype:/^[\w.+-]+\/[\w.+-]+$/.test(d.mime)?d.mime:'application/octet-stream',caption}
 if(type==='audio')return {type,media:await convert(raw,'ogg'),ptt:!!d.voice,mimetype:'audio/ogg; codecs=opus'}
 if(type==='video')return {type,media:await convert(raw,'mp4'),mimetype:'video/mp4',caption}
 check(['image','sticker'].includes(type))
 if(type==='sticker'&&(/^(video\/|image\/gif)/.test(d.mime)))return {type,media:await convert(raw,'webp'),mimetype:'image/webp',isAnimated:true}
 const src=sharp(raw,{limitInputPixels:40000000})
 const info=await src.metadata()
 check(['jpeg','png','webp','avif','heif','gif'].includes(info.format))
 if(type==='image')return {type,media:await src.rotate().resize(2048,2048,{fit:'inside',withoutEnlargement:true}).jpeg({quality:90}).toBuffer(),mimetype:'image/jpeg',caption}
 if(info.format==='webp'&&info.pages>1){
   check(raw.length<=1000000)
   return {type,media:raw,mimetype:'image/webp',isAnimated:true}
 }
 const media=await src.rotate().resize(512,512,{fit:'cover'}).webp({quality:84}).toBuffer()
 check(media.length<=1000000)
 return {type,media,mimetype:'image/webp'}
}
export function contactList(client,box){
 const me=client.getCredentials?.()?.meJid?.split(/[:@]/)[0]
 const people=new Map()
 for(const row of box.contacts()){
   const pn=[row.phone_number,row.jid].find(x=>/^\d{5,16}(@s\.whatsapp\.net)?$/.test(x))?.split('@')[0]
   if(pn)people.set(pn,{pn,username:row.username,name:row.display_name||row.push_name||row.username||'+'+pn})
 }
 if(/^\d{5,16}$/.test(me))people.set(me,{pn:me,name:people.get(me)?.name||'Você',me:true})
 return [...people.values()].sort((a,b)=>Number(!!b.me)-Number(!!a.me)||a.name.localeCompare(b.name))
}
function contactCards(client,box,ids){
 check(Array.isArray(ids)&&ids.length&&ids.length<=20)
 const list=contactList(client,box)
 const contacts=ids.map(pn=>{
   const person=list.find(p=>p.pn===pn);check(person)
   const displayName=person.name.replace(/[\r\n;\\,]/g,' ').slice(0,100)
   return {displayName,vcard:['BEGIN:VCARD','VERSION:3.0','FN:'+displayName,'TEL;type=CELL;waid='+pn+':+'+pn,'END:VCARD'].join('\r\n')}
 })
 return contacts.length===1?{contactMessage:contacts[0]}:{contactsArrayMessage:{displayName:contacts.length+' contatos',contacts}}
}
export function attachmentText(m){
 if(m.stickerPackMessage)return 'Pacote · '+m.stickerPackMessage.name+' · '+m.stickerPackMessage.stickers.length+' figurinhas'
 if(m.albumMessage)return 'Álbum · '+(m.albumMessage.expectedImageCount+m.albumMessage.expectedVideoCount)+' arquivos'
 const poll=m.pollCreationMessageV6||m.pollCreationMessageV5||m.pollCreationMessageV4?.message?.pollCreationMessage||m.pollCreationMessageV3||m.pollCreationMessageV2||m.pollCreationMessage
 if(poll)return '📊 '+poll.name+'\n'+(poll.options||[]).map(x=>'○ '+x.optionName).join('\n')
 if(m.eventMessage||m.eventInviteMessage){
   const e=m.eventMessage||m.eventInviteMessage
   const date=t=>Number(t)>0&&Number(t)<8640000000000?new Date(Number(t)*1000).toLocaleString('pt-BR'):''
   const place=e.locationName||e.location?.name||e.location?.address
   return ['📅 '+(e.eventTitle||e.name||'Convite para evento'),date(e.startTime),date(e.endTime)&&'Até '+date(e.endTime),
     place&&'📍 '+place,e.caption||e.description,e.callLink||e.joinLink].filter(Boolean).join('\n')
 }
 const contacts=m.contactsArrayMessage?.contacts||(m.contactMessage?[m.contactMessage]:null)
 if(contacts)return contacts.map(c=>'👤 '+c.displayName+' '+(c.vcard?.match(/waid=(\d+)/)?.[1]||'')).join('\n')
}
const batches=new WeakMap()
export function batchLimit(pack,types){
 return pack?60:types.some(t=>t.startsWith('video/'))?60:100
}
async function collectBatch(client,d,current){
 const {batch,index,count,item,kind,to}=d
 const pack=kind==='pack'
 check(typeof batch==='string'&&batch.length===36&&Number.isInteger(index)&&Number.isInteger(count)&&count>=2&&count<=(pack?60:100))
 check(item&&/^(image|video)\//.test(item.mime)&&index>=0&&index<count)
 let pending=batches.get(client)
 if(!pending)batches.set(client,pending=new Map())
 if(index===0){
   check(!pending.has(batch)&&pending.size<3)
   pending.set(batch,{to,kind,count,items:[],types:[]})
 }
 const state=pending.get(batch)
 check(state&&!state.busy&&state.to===to&&state.kind===kind&&state.count===count&&state.items.length===index)
 state.busy=true
 clearTimeout(state.timer)
 try{
   state.types.push(item.mime)
   check(count<=batchLimit(pack,state.types))
   const msg=await prepareAttachment({...item,kind:pack?'sticker':item.mime.split('/')[0],caption:d.caption})
   check(current()===client)
   if(pack)state.items.push(msg)
   else{
     const {prepareMedia}=await import('../../lib/utils/album.js')
     const {descriptor}=await prepareMedia(client,msg)
     const thumb=msg.type==='image'?'data:image/jpeg;base64,'+(await sharp(msg.media).resize(420).jpeg().toBuffer()).toString('base64'):undefined
     state.items.push({type:msg.type,caption:msg.caption,uploaded:descriptor,size:msg.media.length,thumb})
   }
   if(state.items.length===count){
     pending.delete(batch)
     return state.items
   }
   state.busy=false
   state.timer=setTimeout(()=>pending.delete(batch),180000)
   state.timer.unref()
 }catch(e){pending.delete(batch);throw e}
}
export async function sendAttachment(client,box,d,current,payload){
 const {to,kind,once}=d
 check(d.confirmed===true&&(!once||['audio','image','video','text'].includes(kind)))
 let msg,text,photo,opts={}
 if(d.reply){
   const original=box.target(to,d.reply),me=client.getCredentials?.()
   const participant=original.key.fromMe?(me?.meLid||me?.meJid)?.replace(/:\d+(?=@)/,''):original.key.participant||to
   check(participant&&!participant.endsWith('@g.us'))
   opts.quote={id:d.reply,remoteJid:to,participant,message:original.raw}
 }
 if(kind==='soundFavorite'){
   const fav=box.favorite(field(d.hash,64))
   check(fav?.audio?.length&&fav.data?.length)
   const {audioStickerPayload}=await import('../../lib/utils/audioStickerPayload.js')
   const {opusSeconds}=await import('../../lib/utils/opusDuration.js')
   const {installAudioStickerProtoSupport}=await import('../../lib/utils/audioStickerProto.js')
   installAudioStickerProtoSupport()
   const webp=Buffer.from(fav.data),audio=Buffer.from(fav.audio)
   const info=await sharp(webp).metadata()
   const pngThumbnail=await sharp(webp).resize(96,96,{fit:'inside'}).png().toBuffer()
   check(current()===client)
   const track=await client.message.upload(audio,{type:'audio',mimetype:'audio/ogg; codecs=opus'})
   const image=await client.message.upload(webp,{type:'sticker',mimetype:'image/webp'})
   msg=audioStickerPayload(track,image,opusSeconds(audio),{width:info.width,height:info.height,isAnimated:info.pages>1,pngThumbnail})
   check(current()===client)
   const receipt=await client.message.send(to,msg,opts)
   const id=receipt?.key?.id||receipt?.id||receipt?.messageId
   check(id)
   box.storeOutgoing(to,id,'image/webp',webp)
   box.storeOutgoing(to,'sound:'+id,'audio/ogg',audio)
   box.outgoing({to,id,message:msg},true)
   return {ok:true}
 }
 if(kind==='spr'){
   check(to.endsWith('@g.us')&&Array.isArray(d.targets)&&d.targets.length&&new Set(d.targets).size===d.targets.length)
   const meta=await client.group.queryGroupMetadata(to)
   const me=selectedSessionGroupParticipant(meta,{client})
   check(meta.jid===to&&me&&['lid','pn',undefined].includes(meta.addressingMode))
   const suffix=meta.addressingMode==='lid'?'@lid':'@s.whatsapp.net'
   if(d.file)check(['image','video'].includes(d.file.kind)&&!d.file.once)
   if(d.file)check([...String(d.body||'')].length<=1024)
   const body=d.file?String(d.body||''):field(d.body,4096)
   const recipients=d.targets.map(id=>{
     const matches=meta.participants.filter(p=>groupParticipantIds(p).includes(id))
     check(matches.length===1&&matches[0]!==me)
     const jid=groupParticipantIds(matches[0]).find(x=>x.endsWith(suffix))
     check(jid)
     return {jid,caption:body,
       mentions:body.split(/[^@0-9]+/).includes('@'+id.split('@')[0])?[jid]:[]}
   })
   check(new Set(recipients.map(r=>r.jid)).size===recipients.length&&current()===client)
   if(d.file){
     const media=await prepareAttachment({...d.file,caption:body})
     check(current()===client)
     const message=await client.sprRelay.prepareContent(media,to)
     check(message?.[media.type+'Message']&&current()===client)
     for(const recipient of recipients)recipient.message=message
   }
   const result=await client.sprRelay.sendPersonalizedGroup({groupJid:to,addressingMode:meta.addressingMode||'pn',recipients,onlyMe:true,hideFallback:true,quote:opts.quote})
   check(result?.messageId&&result.recipientCount===recipients.length&&current()===client)
   return {ok:true}
 }
 if(kind==='savedPack'||kind==='savedSticker'){
   const pack=box.packs.get(field(d.hash,64))
   if(kind==='savedPack'){
     msg=await packContent(pack)
     text='📦 '+pack.name
     photo={type:'Pacote',pack:true,hash:pack.hash,name:pack.name,count:pack.items.length,publisher:pack.publisher}
   }else{
     check(Number.isInteger(d.index))
     const item=pack.items[d.index]
     msg={type:'sticker',media:Buffer.from(item.webp,'base64'),isAnimated:item.animated,mimetype:'image/webp'}
     text='[Figurinha]';photo={type:'Figurinha',play:true}
   }
 }else if(kind==='forward'){
   check(typeof d.mark==='boolean'&&!d.reply&&box.read().chats.some(c=>c.to===to))
   const original=box.target(d.from,d.id)
   check(original.source)
   const {m,once,text:plain}=inspect(original.source)
   check(!once)
   const key=['imageMessage','videoMessage','stickerMessage','audioMessage','documentMessage','contactMessage','contactsArrayMessage'].find(k=>m[k])
   const contextInfo=d.mark?{isForwarded:true,forwardingScore:1}:{}
   if(key){
     msg={[key]:{...m[key],contextInfo}}
     if(m.stickerMessage?.audioMessage)msg={audioStickerMessage:{message:msg}}
   }else{
     check(plain)
     msg={extendedTextMessage:{text:original.text,contextInfo}}
   }
   text=original.text
 }else if(kind==='album'||kind==='pack'){
   const pack=kind==='pack'
   const prepared=await collectBatch(client,d,current)
   if(!prepared)return {pending:true}
   if(!pack){
     const {default:sendAlbum}=await import('../../lib/utils/album.js')
     const beforeSend=()=>check(current()===client&&box.membership?.(client,to)!==false)
     beforeSend()
     await sendAlbum(client,to,prepared,{...opts,requireAlbum:true,beforeSend,onMediaSent:async(result,i,albumId)=>{
       const id=result?.key?.id||result?.id||result?.messageId
       check(id)
       const item=prepared[i],image=item.type==='image'
       const photo={type:image?'Foto':'Vídeo',size:item.size,play:!image,thumb:item.thumb}
       box.record(to,id,true,item.caption||'['+photo.type+']',Date.now(),undefined,{actions:[],albumId},photo,undefined,undefined,true)
     }})
     return {ok:true}
   }
   const icon=await sharp(prepared[0].media).resize(96,96).png({palette:true}).toBuffer()
   msg={type:'sticker-pack',stickerPackId:randomUUID(),name:field(d.name||'Zapo',64),publisher:field(d.publisher||'Rei Ayanami',64),
     coverThumbnail:await sharp(prepared[0].media).resize(256,256).jpeg({quality:85}).toBuffer(),trayIcon:{media:icon,fileName:'tray.png'},stickers:prepared.map(({media,isAnimated},i)=>({media,isAnimated,fileName:(i+1)+'.webp',emojis:['🦋'],mimetype:'image/webp'}))}
   text='Pacote · '+msg.name+' · '+prepared.length+' figurinhas · '+msg.publisher
 }else if(kind==='poll'){
   check(Array.isArray(d.options)&&d.options.length>=2&&d.options.length<=12)
   const options=d.options.map(x=>field(x,100)),name=field(d.name)
   check(new Set(options.map(x=>x.toLowerCase())).size===options.length)
   opts.messageSecret=randomBytes(32)
   msg={type:'poll',name,options,selectableCount:d.multi?0:1,...(d.hide?{hideParticipantName:true}:{}),...(d.add?{allowAddOption:true}:{})}
   if(d.end){
     check(Number.isSafeInteger(d.end)&&d.end>Date.now()/1000)
     msg={pollCreationMessageV6:{name,options:options.map(optionName=>({optionName})),selectableOptionsCount:msg.selectableCount,endTime:d.end,...(d.hide?{hideParticipantName:true}:{}),...(d.add?{allowAddOption:true}:{})}}
   }
   text='📊 '+name+'\n'+options.map(x=>'○ '+x).join('\n')
 }else if(kind==='event'){
   check(Number.isSafeInteger(d.start)&&d.start>Date.now()/1000&&(!d.end||Number.isSafeInteger(d.end)&&d.end>d.start))
   check(!d.link||/^https:\/\/call\.whatsapp\.com\/[\w-]+$/.test(d.link))
   const description=[d.description,d.place&&'📍 '+d.place].filter(Boolean).join('\n').slice(0,2048)
   opts.messageSecret=randomBytes(32)
   msg={type:'event',extraGuestsAllowed:d.guests===true,name:field(d.name),description,startTime:d.start,...(d.end?{endTime:d.end}:{}),...(d.link?{joinLink:d.link}:{})}
   text=attachmentText({eventMessage:msg})
 }else if(kind==='contact'){
   msg=contactCards(client,box,d.contacts);text=attachmentText(msg)
 }else if(kind==='pix'){
   const value=field(d.value,100),name=field(d.name,56)
   check(['Telefone','CPF','Email','Chave aleatória'].includes(d.keyType)&&!/[\r\n]/.test(name+value))
   text='Pix · '+name+'\n'+d.keyType+' · '+value
   const key_type={Telefone:'PHONE',CPF:'CPF',Email:'EMAIL','Chave aleatória':'EVP'}[d.keyType]
   const key=key_type==='PHONE'?'+'+value.replace(/\D/g,''):key_type==='CPF'?value.replace(/\D/g,''):value
   check(key&&key!=='+'&&(!['PHONE','CPF'].includes(key_type)||/^[+\d ().-]+$/.test(value)))
   const amount={value:0,offset:100}
   const params={currency:'BRL',total_amount:amount,reference_id:randomUUID(),type:'physical-goods',
     order:{status:'pending',subtotal:amount,order_type:'ORDER',items:[{name:'',amount,quantity:1,sale_amount:amount}]},
     payment_settings:[{type:'pix_static_code',pix_static_code:{merchant_name:name,key,key_type,flow_type:'NATIVE'}}],
     share_payment_status:false,is_soft_deleted:false,referral:'chat_attachment'}
   msg={interactiveMessage:{nativeFlowMessage:{messageVersion:1,buttons:[{name:'payment_info',buttonParamsJson:JSON.stringify(params)}]}}}
   text='Pix · '+name+'\n'+d.keyType+' · '+key
 }else if(kind==='text'&&once)msg={extendedTextMessage:{text:field(d.body,4096),viewOnce:true}}
 else{
   msg=await prepareAttachment(d)
   const type={image:'Foto',audio:'Áudio',video:'Vídeo',sticker:'Figurinha',document:'Documento'}[kind]
   text=kind==='document'?'📄 '+msg.fileName:msg.caption||'['+type+']'
   if(kind==='document')photo={type,name:msg.fileName,size:msg.media.length,caption:msg.caption}
   if(!once&&kind!=='document'){
     photo={type,size:msg.media.length}
     if(kind==='image')photo.thumb='data:image/jpeg;base64,'+(await sharp(msg.media).resize(420).jpeg().toBuffer()).toString('base64')
     else photo.play=true
   }
   if(d.mentions?.length){
     check(['image','video','document'].includes(kind))
     await textOptions(client,box,{to,body:msg.caption||'',mentions:d.mentions},current)
     opts.mentions=[...new Set(d.mentions)]
   }
   if(once)opts.viewOnce=true
 }
 if(once)text='① '+({audio:'Áudio',video:'Vídeo',image:'Foto',text:'Texto'})[kind]+' de visualização única'
 check(current()===client)
 const sent=await client.message.send(to,msg,opts)
 check(sent!==false)
 const id=sent?.key?.id||sent?.id||sent?.messageId||randomUUID()
 if(kind==='poll'||kind==='event')box.rememberPoll(to,id,opts.messageSecret)
 if(kind==='forward'){
   box.outgoing({id,to,message:msg},true)
   return {ok:true}
 }
 if(once&&['image','video'].includes(kind)&&box.previewOwn){box.previewOwn(to,id,kind,msg.media);photo={type:kind==='video'?'Vídeo':'Foto',once:true,canOpen:true}}
 if(!once&&photo&&!photo.pack)box.storeOutgoing(to,id,kind==='document'?'application/octet-stream':msg.mimetype.split(';')[0],msg.media)
 box.record(to,id,true,text,Date.now(),undefined,interactive(kind==='poll'?{pollCreationMessage:{...msg,options:msg.options.map(optionName=>({optionName})),selectableOptionsCount:msg.selectableCount,endTime:d.end,hideParticipantName:d.hide},...msg}:kind==='event'?{eventMessage:msg}:msg),photo,opts.quote&&{id:d.reply,participant:opts.quote.participant},undefined,true,false,!once)
 return {ok:true}
}
