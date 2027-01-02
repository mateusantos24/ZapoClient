import {dirname,join,basename} from 'node:path'
import {realpath,stat,readFile} from 'node:fs/promises'
import {proto} from 'zapo-js'
import {decodeADRecord} from '../../lib/utils/antiDeletedCodec.js'
const AD_MEDIA_TTL_MS=86400000
import {unpackAudioSticker} from '../../lib/utils/audioStickerArchive.js'
import {inspect} from './media.mjs'
import {interactive} from './interactive.mjs'
import {playable} from './players.mjs'

export function revoke(raw,jid){
 const {m,once}=inspect(raw)
 const p=m?.protocolMessage,k=p?.key
 if(!once&&[0,'REVOKE'].includes(p?.type)&&k?.id&&(!k.remoteJid||k.remoteJid===jid))
   return {revoked:k.id,author:k.participant||''}
}
const max=24*1024*1024
export function deletions({policy,pollResults,store,storePath,sid,original,local,source,actions,bare,own,describe}){
 const query=sql=>{try{return store?.prepare(sql)}catch{}}
 const where=' WHERE session=? AND chat=? AND id=?'
 const archive=query('SELECT event FROM ad_messages'+where+' AND length(event)<=2097152')
 const audit=query('SELECT actor,author FROM checkdelete_events'+where)
 const disk=query('SELECT file,size,at FROM ad_files'+where)
 const blob=query('SELECT media,at FROM ad_messages'+where+' AND length(media)<=?')
 function saved(args){
   try{const b=archive?.get(...args)?.event;if(b)return decodeADRecord(b)}catch{}
 }
 function notice(jid,r,labels){
   const args=[sid,jid,r.card.revoked]
   const log=audit?.get(...args),row=original.get(...args)
   const key=row?null:saved(args)?.key
   const self=own().filter(Boolean)
   const actor=bare(log?.actor||r.sender||(!jid.endsWith('@g.us')&&!r.mine?jid:''))
   const author=bare(row?.participant_jid||key?.participant||local(jid,r.card.revoked)?.sender||log?.author||r.card.author)
   const me=r.mine||self.includes(actor)
   const mine=!!row?.from_me||key?.fromMe||self.includes(author)
   const a=actor&&labels(actor),b=author&&labels(author)
   const same=actor===author||a?.pn&&a.pn===b?.pn||a?.lid&&a.lid===b?.lid
   const comparable=actor&&author&&(actor.split('@')[1]===author.split('@')[1]||a?.pn&&b?.pn||a?.lid&&b?.lid)
   const admin=jid.endsWith('@g.us')&&(me?author&&!mine:mine||comparable&&!same)
   const name=me?'Você':a?.name==='Contato sem nome'?'Participante':a?.name
   const text=admin&&name?'Mensagem apagada por um admin ('+name+')':name?name+' apagou a mensagem':'Mensagem apagada'
   return {id:r.id,ts:r.ts,system:true,deleted:true,revokedId:r.card.revoked,text:'🚫 '+text}
 }
 async function bytes(args){
   const cutoff=Date.now()-AD_MEDIA_TTL_MS
   const f=disk?.get(...args)
   if(!f){const b=blob?.get(...args,max);return b?.at>cutoff&&b.media}
   if(f.at<=cutoff||f.size>max||!/^[a-f0-9-]+\.(part|bin)$/i.test(basename(f.file)))return
   const path=join(dirname(storePath),'anti-deleted-media',basename(f.file))
   if(path!==f.file||await realpath(path)!==path||(await stat(path)).size!==f.size)return
   return readFile(path)
 }
 async function content(jid,id,readSticker){
   const version=policy?.revision
   const event=original.get(sid,jid,id),live=local(jid,id)
   const card=event?.message_bytes?revoke(proto.Message.decode(event.message_bytes),jid):live?.card
   const cut=actions.snapshot().get(jid)?.cut||0
   if(!card?.revoked||(event?.timestamp_ms||live?.ts||0)<=cut||actions.marks(jid).some(x=>x.action==='mine'&&[id,card.revoked].includes(x.id)))throw Error()
   const args=[sid,jid,card.revoked],row=original.get(...args),ad=saved(args)
   const raw=ad?.message||source(jid,card.revoked)||(row?.message_bytes&&proto.Message.decode(row.message_bytes))
   const at=row?.timestamp_ms||local(jid,card.revoked)?.ts||Number(ad?.messageTimestamp||ad?.timestampSeconds)*1000||0
   if(!raw||cut&&at<=cut)throw Error()
   const {m,once,text,image,temporary}=inspect(raw)
   if(policy&&(temporary||Object.values(m||{}).some(n=>n?.contextInfo?.expiration)))throw Error()
   if(once||m?.documentMessage?.viewOnce||m?.stickerMessage?.viewOnce)throw Error()
   const media=playable(raw)
   const result={text:text||image?.caption||media?.node.caption||describe(raw),parts:[],media:!!(image||media)}
   const ballot=interactive(raw)?.ballot
   const type=image?'image':media?.field.replace('Message','')||(ballot?.type==='poll'?'poll':'text')
   if(policy&&!policy.allows(type,at))throw Error()
   if(ballot?.type==='poll'&&pollResults)result.poll=pollResults(jid,card.revoked,ballot,event?.timestamp_ms||live?.ts)
   if(result.media)try{
     let data=await bytes(args).catch(()=>null)
     const add=(mime,b)=>result.parts.push({mime,data:Buffer.from(b).toString('base64')})
     if(!data?.length){
       if(!readSticker||media?.field!=='stickerMessage'||!at||at<=Date.now()-AD_MEDIA_TTL_MS||
          raw.ephemeralMessage||raw.deviceSentMessage?.message?.ephemeralMessage||media.node.contextInfo?.expiration)return result
       const read=async sound=>{
         const part=await readSticker(card.revoked,sound)
         const expected=playable(raw,sound)?.mime
         if(!expected||part?.mime!==expected||!part.bytes?.length||part.bytes.length>max)return
         if((actions.snapshot().get(jid)?.cut||0)>=at||actions.marks(jid).some(x=>x.action==='mine'&&[id,card.revoked].includes(x.id)))return
         add(expected,part.bytes)
       }
       await read(false)
       if(result.parts.length&&media.meta.sound)await read(true)
       return result
     }
     if(media?.meta.sound){
       const pair=unpackAudioSticker(data)
       add('image/webp',pair.sticker)
       add(playable(raw,true)?.mime||'audio/ogg',pair.audio)
     }else{
       if(media?.meta.lottie)data=await (await import('../../lib/utils/lottieWebp.js')).lottieToWebp(data)
       add(image?'image/jpeg':media.mime,data)
     }
   }catch{}
   if(policy&&version!==policy.revision)throw Error()
   return result
 }
 return {notice,content,readMedia:(jid,id)=>!policy||policy.allows('sticker',Date.now())?bytes([sid,jid,id]):null}
}
