import sharp from 'sharp'
import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

export const stickerLimit=8*1024*1024
const bundled=fileURLToPath(new URL('../../node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe',import.meta.url))
const executable=process.platform==='win32'&&existsSync(bundled)?bundled:'ffmpeg'
const options={limitInputPixels:16777216,failOn:'error'}
const cache=new Map(),pending=new Map()
let memory=0,tail=Promise.resolve()

export function checkSize(bytes){
 if(bytes>stickerLimit)throw Error('Figurinha de '+Number(bytes).toLocaleString('pt-BR')+' bytes. Limite de 8 MB (8.388.608 bytes).')
}

// Only single-frame WebP goes through FFmpeg. No disk files or network inputs.
export function staticWebp(bytes,size){
 return new Promise((resolve,reject)=>{
   const proc=spawn(executable,['-hide_banner','-loglevel','error','-nostdin','-protocol_whitelist','pipe',
     '-threads','1','-f','image2pipe','-frame_size',String(bytes.length),'-c:v','webp','-i','pipe:0','-map','0:v:0','-filter_threads','1','-vf',
     'scale='+size+':'+size+':force_original_aspect_ratio=decrease:flags=bicubic',
     '-frames:v','1','-threads','1','-c:v','libwebp','-quality','82','-compression_level','2','-f','image2pipe','pipe:1'],
     {windowsHide:true,stdio:['pipe','pipe','ignore']})
   const timer=setTimeout(()=>proc.kill('SIGKILL'),6000)
   const chunks=[]
   let total=0
   proc.once('error',reject)
   proc.stdout.on('data',chunk=>{
     total+=chunk.length
     if(total>1048576)proc.kill('SIGKILL')
     else chunks.push(chunk)
   })
   proc.once('close',code=>{
     clearTimeout(timer)
     if(code||!total||total>1048576)return reject(Error('FFmpeg indisponível'))
     const out=Buffer.concat(chunks)
     if(out.toString('ascii',0,4)!=='RIFF'||out.toString('ascii',8,12)!=='WEBP')return reject(Error('WebP inválido'))
     // FFmpeg cannot seek back on stdout to finalize the RIFF length.
     out.writeUInt32LE(out.length-8,4)
     resolve(out)
   })
   proc.stdin.on('error',()=>{})
   proc.stdin.end(bytes)
 })
}

async function render(bytes,size){
 const meta=await sharp(bytes,options).metadata()
 const {width,height,pages=1}=meta
 if(meta.format!=='webp'||!width||!height||Math.max(width,height)>4096||pages>300||width*height*pages>80000000)
   throw Error('Formato ou dimensões incompatíveis')
 const heavy=bytes.length>1048576||Math.max(width,height)>512
 if(!heavy&&Math.max(width,height)<=size)return bytes
 const edge=Math.min(size,Math.max(width,height))
 if(pages===1&&heavy){
   try{return await staticWebp(bytes,edge)}catch{/* Use libwebp when FFmpeg is unavailable. */}
 }
 // Preserve the original frame timings and transparency. Bound decoded work.
 const target=pages>1&&heavy?Math.min(edge,320):edge
 const result=await sharp(bytes,{...options,animated:true,limitInputPixels:80000000})
   .resize(target,target,{fit:'inside',withoutEnlargement:true})
   .webp({quality:80,effort:1,smartSubsample:false}).timeout({seconds:12}).toBuffer()
 checkSize(result.length)
 return result
}

export function displaySticker(input,size=512){
 const bytes=Buffer.isBuffer(input)?input:Buffer.from(input)
 checkSize(bytes.length)
 const key=size+':'+createHash('sha256').update(bytes).digest('hex')
 if(cache.has(key))return cache.get(key)
 if(pending.has(key))return pending.get(key)
 if(pending.size>=8)throw Error('Fila de figurinhas cheia. Aguarde um instante.')
 const task=tail.then(async()=>{
   const out=await render(bytes,size).catch(()=>{throw Error('Figurinha inválida ou complexa demais para exibir.')})
   if(out!==bytes){
     cache.set(key,out)
     memory+=out.length
     while(memory>16*1024*1024||cache.size>24){
       const oldest=cache.keys().next().value
       memory-=cache.get(oldest).length
       cache.delete(oldest)
     }
   }
   return out
 }).finally(()=>pending.delete(key))
 pending.set(key,task)
 tail=task.catch(()=>{})
 return task
}
