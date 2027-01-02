// Count the last known selection per participant, including withdrawals.
export function archivedPolls(db,session){
 const history=db.prepare(`SELECT actor,at,choices FROM panel_vote_events
   WHERE session=? AND chat=? AND poll=? ORDER BY at,rowid`)
 const current=db.prepare(`SELECT actor,at,value AS choices FROM panel_poll_state
   WHERE session=? AND chat=? AND id=? AND actor!='#secret'`)
 return (chat,id,ballot,deletedAt)=>{
   const before=new Map(),latest=new Map(),options=new Set(ballot.options)
   let later=false
   function add(row){
     let choices
     try{choices=JSON.parse(row.choices)}catch{return}
     if(!Array.isArray(choices)||!choices.every(x=>typeof x==='string'))return
     if(row.actor==='#options'){for(const name of choices)options.add(name);return}
     if(!row.actor||!row.at)return
     if(row.at<=deletedAt){
       if((before.get(row.actor)?.at||0)<=row.at)before.set(row.actor,{at:row.at,choices})
     }else later=true
     if((latest.get(row.actor)?.at||0)<=row.at)latest.set(row.actor,{at:row.at,choices})
   }
   for(const row of history.iterate(session,chat,id))add(row)
   for(const row of current.iterate(session,chat,id))add(row)
   function summarize(votes){
     if(!votes.size)return null
     const counts=new Map([...options].map(label=>[label,0]))
     let total=0,selections=0
     for(const {choices} of votes.values()){
       if(choices.length)total++
       for(const label of new Set(choices)){
         counts.set(label,(counts.get(label)||0)+1)
         selections++
       }
     }
     return {total,selections,results:Array.from(counts,([label,count])=>({label,count}))}
   }
   return {question:ballot.question,options:[...options],deletedAt,before:summarize(before),latest:later?summarize(latest):null}
 }
}
