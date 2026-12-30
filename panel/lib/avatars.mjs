import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'
import sharp from 'sharp'
import { allowed } from './mailbox.mjs'

export function avatars(path){
  let db,closed=false
  const images=new Map(), pending=new Map()
  function open(){
    if(db)return db
    db=new DatabaseSync(path)
    db.exec('CREATE TABLE IF NOT EXISTS thumbnails(jid TEXT PRIMARY KEY, jpeg BLOB NOT NULL)')
    return db
  }
  function load(jid){
    if(!images.has(jid)){
      const row=existsSync(path)?open().prepare('SELECT jpeg FROM thumbnails WHERE jid=?').get(jid):null
      images.set(jid,row?'data:image/jpeg;base64,'+Buffer.from(row.jpeg).toString('base64'):null)
    }
    return images.get(jid)
  }
  async function save(id,bytes){
    const jid=id?.replace(/:\d+(?=@)/,'')
    if(closed||!allowed(jid))return
    const ticket=Symbol()
    pending.set(jid,ticket)
    try{
      if(!bytes){
        if(existsSync(path))open().prepare('DELETE FROM thumbnails WHERE jid=?').run(jid)
        images.set(jid,null)
        return
      }
      if(!bytes.length||bytes.length>5242880)return
      const jpeg=await sharp(Buffer.from(bytes),{limitInputPixels:16000000}).rotate().resize(88,88).jpeg({quality:78}).toBuffer()
      if(closed||pending.get(jid)!==ticket)return
      open().prepare('INSERT OR REPLACE INTO thumbnails VALUES(?,?)').run(jid,jpeg)
      images.set(jid,'data:image/jpeg;base64,'+jpeg.toString('base64'))
    }catch{console.warn('[ZapoClient] Miniatura indisponível.')}
    finally{if(pending.get(jid)===ticket)pending.delete(jid)}
  }
  return {save,load,close(){closed=true;db?.close()}}
}
