import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'

export function directory(db,path,sid='principal',known=new Map()){
  const contacts=db.prepare("SELECT jid,lid,phone_number,display_name,push_name,username FROM mailbox_contacts WHERE session_id=?")
  const threads=db.prepare("SELECT jid,name FROM mailbox_threads WHERE session_id=? AND name IS NOT NULL")
  let aux,aka,stats,groups
  const subjects=new Map()
  if(path&&existsSync(path)){
    try{
      aux=new DatabaseSync(path,{readOnly:true})
      try{groups=aux.prepare('SELECT subject,name FROM chat_groups WHERE jid=?')}catch{}
      aka=aux.prepare('SELECT push_name FROM aka_history WHERE sender_id=?')
      if(sid==='principal')stats=aux.prepare('SELECT push_name,username FROM user_stats WHERE sender_id=?')
    }catch{}
  }
  return {subject:(jid,name)=>subjects.set(jid,name),close:()=>aux?.close(),refresh(){
    const names=new Map(threads.all(sid).map(x=>[x.jid,x.name]))
    const raw=new Map(),links=new Map(),memo=new Map()
    const link=(a,b)=>{
      if(!links.has(a))links.set(a,new Set())
      links.get(a).add(b)
    }
    for(const row of contacts.all(sid)){
      raw.set(row.jid,row)
      const ids=[row.jid,/^\d+$/.test(row.phone_number)?row.phone_number+'@s.whatsapp.net':row.phone_number,/^\d+$/.test(row.lid)?row.lid+'@lid':row.lid]
      const lids=new Set(ids.filter(x=>/^\d+@lid$/.test(x)))
      const phones=new Set(ids.filter(x=>/^\d+@s\.whatsapp\.net$/.test(x)))
      for(const l of lids)for(const p of phones){link(l,p);link(p,l)}
    }
    return jid=>{
      if(!jid)return {}
      jid=jid.replace(/:\d+(?=@(?:lid|s\.whatsapp\.net)$)/,'')
      if(memo.has(jid))return memo.get(jid)
      if(jid.endsWith('@g.us')){
        const stored=groups?.get(jid)
        return {name:subjects.get(jid)||names.get(jid)||stored?.subject||stored?.name||'Grupo '+jid.split('@')[0]}
      }
      const other=links.get(jid)?.size===1?[...links.get(jid)][0]:null
      const ids=other&&links.get(other)?.size===1?[jid,other]:[jid]
      const pn=ids.find(x=>x.endsWith('@s.whatsapp.net'))?.split('@')[0]
      const lid=ids.find(x=>x.endsWith('@lid'))?.split('@')[0]
      const rows=ids.map(x=>raw.get(x)).filter(Boolean)
      const pick=values=>values.find(x=>typeof x==='string'&&x.trim()&&!/^[+\d ()-]+(?:@.*)?$/.test(x.trim()))?.trim()
      let saved=[],users=[]
      try{saved=ids.map(x=>aka?.get(x)?.push_name);users=ids.map(x=>stats?.get(x))}catch{}
      const username=pick([...rows,...users].map(x=>x?.username))
      const name=pick([...rows.map(x=>x.display_name),...ids.map(x=>known.get(x)?.business),...ids.map(x=>known.get(x)?.push),...rows.map(x=>x.push_name),...ids.map(x=>names.get(x)),...saved,...users.map(x=>x?.push_name),username])
      const result={name:name||(pn?'+'+pn:'Contato sem nome'),pn,lid,username}
      memo.set(jid,result)
      return result
    }
  }}
}
