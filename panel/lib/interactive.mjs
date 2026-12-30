import {inspect} from './media.mjs'
export function interactive(raw){
 const {m,once}=inspect(raw)
 if(!m||once)return
 const loc=m.liveLocationMessage||m.locationMessage
 if(loc){
   const {degreesLatitude:lat,degreesLongitude:lng,jpegThumbnail:jpeg}=loc
   if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return
   const thumb=jpeg?.length&&jpeg.length<=200000?'data:image/jpeg;base64,'+Buffer.from(jpeg).toString('base64'):undefined
   return {actions:[{label:'Copiar coordenadas',copy:lat+', '+lng}],location:{
     live:!!m.liveLocationMessage,lat,lng,thumb,name:loc.name,address:loc.address,caption:loc.caption,
     accuracy:loc.accuracyInMeters,sequence:String(loc.sequenceNumber??'')
   }}
 }
 if(m.albumMessage)return {actions:[],album:true}
 const link=(raw.messageContextInfo||m.messageContextInfo)?.messageAssociation
 if(link?.associationType===1&&link.parentMessageKey?.id&&(m.imageMessage||m.videoMessage))
   return {actions:[],albumId:link.parentMessageKey.id}
 const p=m.pollCreationMessageV6||m.pollCreationMessageV3||m.pollCreationMessageV2||m.pollCreationMessage||m.pollCreationMessageV5||m.pollCreationMessageV4?.message?.pollCreationMessage
 const invite=m.eventInviteMessage
 const e=m.eventMessage||invite
 const cover=invite?.jpegThumbnail
 const thumb=cover?.length&&cover.length<=200000?'data:image/jpeg;base64,'+Buffer.from(cover).toString('base64'):undefined
 const guests=!!(invite||e?.extraGuestsAllowed)
 if(p||e)return {actions:[],ballot:{type:p?'poll':'event',question:p?.name,options:p?p.options.map(o=>o.optionName):['Vou',...(guests?['Vou com convidado']:[]),'Talvez','Não vou'],
   ...(!p?{guests,thumb,invite:!!invite,eventId:invite&&String(invite.eventId||'')}:{}),
   max:p?Number(p.selectableOptionsCount)||p.options.length:1,hidden:!!p?.hideParticipantName,end:Number((p||e).endTime)||0,canceled:!!e?.isCanceled||Number(invite?.status)>=2}}
 const people=m.contactsArrayMessage?.contacts||(m.contactMessage?[m.contactMessage]:[])
 if(people.length)return {actions:[],people:people.map(c=>({name:c.displayName,pn:c.vcard?.match(/waid=(\d{5,16})\b/i)?.[1]})).filter(x=>x.pn)}
 const snapshot=m.pollResultSnapshotMessage||m.pollResultSnapshotMessageV3
 if(snapshot)return {actions:[],ranking:(snapshot.pollVotes||[]).map(v=>[v.optionName,Number(v.optionVoteCount)||0])}
 const rich=m.richResponseMessage
 if(rich){
   const tables=[],lines=[]
   function visit(node,depth=0){
     if(!node||depth>12||typeof node!=='object'||lines.length>500)return
     const rows=node.tableMetadata?.rows||node.unified_rows
     if(Array.isArray(rows)){
       tables.push(rows.slice(0,2000).map(r=>(r.items||r.cells||[]).map(v=>String(v?.text??v))))
       return
     }
     if(typeof node.messageText==='string'||typeof node.text==='string')lines.push(node.messageText||node.text)
     for(const child of Object.values(node))if(typeof child==='object'&&!ArrayBuffer.isView(child))visit(child,depth+1)
   }
   visit(rich.submessages)
   if(!tables.length&&rich.unifiedResponse?.data?.length<5000000)try{visit(JSON.parse(Buffer.from(rich.unifiedResponse.data).toString()))}catch{}
   return {actions:[],tables,lines:[...new Set(lines)]}
 }
 const list=m?.listMessage
 const i=m?.interactiveMessage
 if(!list&&!i)return
 const actions=[]
 function rows(label,sections){
   const items=(sections||[]).flatMap(s=>(s.rows||[]).map(r=>({title:r.title,description:r.description,id:r.rowId||r.id}))).slice(0,100)
   actions.push({label,items})
 }
 if(list)rows(list.buttonText,list.sections)
 if(i?.nativeFlowMessage?.messageParamsJson)try{
   const offer=JSON.parse(i.nativeFlowMessage.messageParamsJson)?.limited_time_offer
   if(typeof offer?.copy_code==='string'&&offer.copy_code)actions.push({label:offer.text||'Copiar',copy:offer.copy_code})
 }catch{}
 for(const b of i?.nativeFlowMessage?.buttons||[]){
   try{
    const p=JSON.parse(b.buttonParamsJson)
    if(b.name==='payment_info'){
      const pix=p.payment_settings?.find(x=>x.type==='pix_static_code')?.pix_static_code
      if(typeof pix?.key==='string'&&pix.key)actions.push({label:'Copiar chave Pix',copy:pix.key,pix:'Pix · '+pix.merchant_name+' · '+({PHONE:'Telefone',EMAIL:'Email',CPF:'CPF',EVP:'Chave aleatória'}[pix.key_type]||pix.key_type)+'\n'+pix.key})
    }else if(b.name==='single_select')rows(p.title,p.sections)
    else if(b.name==='cta_copy')actions.push({label:p.display_text,copy:p.copy_code})
    else if(b.name==='quick_reply')actions.push({label:p.display_text,id:p.id})
    else if(b.name==='cta_url'&&/^https:\/\//i.test(p.url))actions.push({label:p.display_text,url:p.url})
   }catch{}
 }
 return {title:list?.title||i?.header?.title,footer:list?.footerText||i?.footer?.text,actions}
}
