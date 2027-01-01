import { inflateRawSync } from 'node:zlib'

// Read only referenced ZIP entries in memory; never extract paths to disk.
export function readStickerPackArchive(input) {
  const bytes = Buffer.from(input)
  let end = bytes.length - 22
  for (; end >= Math.max(0, bytes.length - 65557); end--) if (bytes.readUInt32LE(end) === 0x06054b50) break
  if (end < 0 || bytes.readUInt32LE(end) !== 0x06054b50) throw Error('Arquivo ZIP do pacote inválido.')
  const count = bytes.readUInt16LE(end + 10), offset = bytes.readUInt32LE(end + 16)
  if (count < 1 || count > 256 || offset >= end) throw Error('Índice do pacote inválido ou muito grande.')
  const files = new Map(); let at = offset, total = 0
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || bytes.readUInt32LE(at) !== 0x02014b50) throw Error('Índice ZIP incompleto.')
    const flags = bytes.readUInt16LE(at + 8), method = bytes.readUInt16LE(at + 10)
    const size = bytes.readUInt32LE(at + 24), compressed = bytes.readUInt32LE(at + 20)
    const nameSize = bytes.readUInt16LE(at + 28), extra = bytes.readUInt16LE(at + 30), comment = bytes.readUInt16LE(at + 32)
    const local = bytes.readUInt32LE(at + 42), next = at + 46 + nameSize + extra + comment
    if (next > end || size > 8 * 1024 * 1024 || total + size > 32 * 1024 * 1024 || flags & 1 || ![0, 8].includes(method)) throw Error('Pacote excede limites ou usa formato ZIP incompatível.')
    const name = bytes.subarray(at + 46, at + 46 + nameSize).toString('utf8')
    if (!name || /[\\/\x00]/.test(name) || files.has(name)) throw Error('Nome de arquivo do pacote inválido ou repetido.')
    if (local + 30 > offset || bytes.readUInt32LE(local) !== 0x04034b50) throw Error('Entrada ZIP inválida.')
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28)
    if (start + compressed > offset) throw Error('Entrada ZIP truncada.')
    const data = bytes.subarray(start, start + compressed)
    const decoded = method === 8 ? inflateRawSync(data, { maxOutputLength: Math.max(1, size) }) : data
    if (decoded.length !== size) throw Error('Tamanho da entrada ZIP inválido.')
    files.set(name, decoded); total += size; at = next
  }
  return files
}


import {createHash,randomUUID} from 'node:crypto'
import sharp from 'sharp'

export function unpack(bytes,pack){
 const files=readStickerPackArchive(bytes)
 const items=[]
 let total=0
 for(const item of pack.stickers.slice(0,255)){
   const data=files.get(item.fileName)
   if(!data||data.length>1000000||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WEBP')continue
   total+=data.length
   if(total>32*1024*1024)throw Error('Pacote grande demais')
   items.push({webp:data.toString('base64'),animated:!!item.isAnimated})
 }
 if(!items.length)throw Error('Nenhuma figurinha WebP')
 const hash=createHash('sha256').update(bytes).digest('hex')
 return {hash,name:pack.name,publisher:pack.publisher,description:pack.description,items,count:pack.stickers.length}
}
export function packLibrary(db){
 db.exec('CREATE TABLE IF NOT EXISTS sticker_collections(hash TEXT PRIMARY KEY,name TEXT,added INTEGER,body TEXT)')
 const get=hash=>JSON.parse(db.prepare('SELECT body FROM sticker_collections WHERE hash=?').get(hash).body)
 let preview,expiry
 return {
   get,
   list:()=>db.prepare('SELECT hash,name FROM sticker_collections ORDER BY added DESC').all(),
   preview(bytes,pack){
     preview=unpack(bytes,pack)
     clearTimeout(expiry);expiry=setTimeout(()=>{preview=null},300000);expiry.unref()
     return {...preview,saved:!!db.prepare('SELECT 1 FROM sticker_collections WHERE hash=?').get(preview.hash)}
   },
   save(hash){
     if(!preview||preview.hash!==hash)throw Error()
     db.prepare('INSERT OR REPLACE INTO sticker_collections VALUES(?,?,?,?)').run(hash,preview.name,Date.now(),JSON.stringify(preview))
     clearTimeout(expiry);preview=null
     return {ok:true}
   },
   remove(hash){db.prepare('DELETE FROM sticker_collections WHERE hash=?').run(hash);return {ok:true}}
 }
}
export async function packContent(pack){
 const stickers=pack.items.map((x,i)=>({media:Buffer.from(x.webp,'base64'),fileName:(i+1)+'.webp',emojis:[],mimetype:'image/webp',isAnimated:x.animated}))
 const icon=sharp(stickers[0].media,{limitInputPixels:4000000})
 return {type:'sticker-pack',stickerPackId:randomUUID(),name:pack.name,publisher:pack.publisher||'ZapoClient',stickers,
   trayIcon:{fileName:'tray.png',media:await icon.clone().resize(96,96).png().toBuffer()},
   coverThumbnail:await icon.resize(252,252).jpeg().toBuffer()}
}
