import { groupParticipantIds } from '../../lib/utils/groupParticipants.js'
import {allowed} from './mailbox.mjs'

export async function privateAction(client,{to,targets,body},send,lookup){
 if(!allowed(to)||!to.endsWith('@g.us'))throw Error()
 const group=await client.group.queryGroupMetadata(to)
 const members=new Map()
 for(const p of group.participants){
   const ids=groupParticipantIds(p).filter(id=>allowed(id)&&!id.endsWith('@g.us'))
   const id=ids[0]
   if(id)members.set(id,{id,name:lookup?.(id)?.name||p.name||id})
 }
 if(!send)return [...members.values()]
 if(!Array.isArray(targets)||!targets.length||targets.length>10||new Set(targets).size!==targets.length||
    !targets.every(id=>members.has(id))||typeof body!=='string'||!body.trim()||body.length>4096)throw Error()
 const result=[]
 for(const id of targets){
   let ok=false
   try{await client.message.send(id,body);ok=true}catch{}
   result.push({id,ok})
 }
 return result
}
