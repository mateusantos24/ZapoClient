import fs from 'node:fs'
import path from 'node:path'
import {createHash,verify,randomUUID} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {compareRelease,checkRelease} from './release.mjs'
const pub=fs.readFileSync(new URL('./release-public.pem',import.meta.url))
const version=JSON.parse(fs.readFileSync(new URL('../../package.json',import.meta.url))).version
const base='https://github.com/mateusantos24/ZapoClient/releases/download/'
const cache=path.join(process.env.ZAPO_DESKTOP_STORE||'store','updates')
const zip='ZapoClient-Windows-x64.zip'
let state={},running=false,retry=0
export function valid(meta,v){
 return meta.version===v&&/^\d+\.\d+\.\d+$/.test(v)&&Number.isSafeInteger(meta.size)&&meta.size>0&&meta.size<=536870912&&/^[a-f0-9]{64}$/.test(meta.hash)&&verify(null,Buffer.from(v+'\n'+meta.hash),pub,Buffer.from(meta.signature,'base64'))
}
export async function download(info,folder=cache,request=fetch){
 const url=base+info.url.split('/').pop()+'/'
 const res=await request(url+'ZapoClient-update.json',{signal:AbortSignal.timeout(15000)})
 if(!res.ok)throw Error('Pacote indisponível')
 const meta=await res.json()
 if(!valid(meta,info.latest))throw Error('Assinatura inválida')
 fs.mkdirSync(folder,{recursive:true})
 const file=path.join(folder,meta.version+'.zip')
 const tmp=file+'.'+randomUUID()+'.part'
 const data=await request(url+zip,{signal:AbortSignal.timeout(600000)})
 if(!data.ok)throw Error()
 const hash=createHash('sha256')
 let received=0
 try{
   const fd=fs.openSync(tmp,'wx')
   try{
     for await(const chunk of data.body){
       received+=chunk.length
       if(received>meta.size)throw Error()
       hash.update(chunk)
       if(fs.writeSync(fd,chunk)!==chunk.length)throw Error()
       state={phase:'download',received,total:meta.size}
     }
   }finally{fs.closeSync(fd)}
   if(received!==meta.size||hash.digest('hex')!==meta.hash)throw Error('Pacote inválido')
   fs.renameSync(tmp,file)
   const marker=path.join(folder,'pending.json')
   fs.writeFileSync(tmp,JSON.stringify(meta))
   fs.renameSync(tmp,marker)
   state={phase:'ready',latest:meta.version}
 }finally{fs.rmSync(tmp,{force:true})}
}
export async function autoCheck(){
 if(running||state.phase==='ready')return
 try{
   running=true
   const info=await checkRelease()
   if(info.available&&Date.now()>retry){
     state={phase:'checking'}
     await download(info)
   }
 }catch{state={phase:'failed'};retry=Date.now()+900000}
 finally{running=false}
}
export function startUpdates(){
 if(!process.argv.includes('--desktop')||process.argv.includes('--demo'))return
 void autoCheck()
 setInterval(autoCheck,900000).unref()
}
export async function updateInfo(){
 const info=await checkRelease()
 if(info.available&&process.argv.includes('--desktop')&&!process.argv.includes('--demo'))void autoCheck()
 return {...info,...state}
}
export function activate(folder=cache,initial=version){
 const marker=path.join(folder,'pending.json'),pointer=path.join(folder,'current')
 let active=initial
 const app=v=>path.join(folder,v,'ZapoClient')
 const usable=v=>['node.exe','ZapoClient.exe','index.js','package.json'].every(f=>fs.existsSync(path.join(app(v),f)))&&JSON.parse(fs.readFileSync(path.join(app(v),'package.json'))).version===v
 try{
   const v=fs.readFileSync(pointer,'utf8')
   if(compareRelease(v,initial).available&&usable(v))active=v
 }catch{}
 if(fs.existsSync(marker))try{
   const meta=JSON.parse(fs.readFileSync(marker)),v=meta.version
   if(!valid(meta,v)||!compareRelease(v,active).available)throw Error()
   const file=path.join(folder,v+'.zip')
   if(fs.statSync(file).size!==meta.size||createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==meta.hash)throw Error()
   const tmp=fs.mkdtempSync(path.join(folder,'stage-'))
   try{
     const unpack=spawnSync(path.join(process.env.SystemRoot,'System32','tar.exe'),['-xf',file,'-C',tmp],{windowsHide:true,timeout:180000})
     if(unpack.status!==0||JSON.parse(fs.readFileSync(path.join(tmp,'ZapoClient','package.json'))).version!==v)throw Error()
     fs.renameSync(tmp,path.join(folder,v))
     if(!usable(v))throw Error()
     fs.writeFileSync(pointer+'.tmp',v)
     fs.renameSync(pointer+'.tmp',pointer)
     active=v
     fs.unlinkSync(marker);fs.unlinkSync(file)
   }finally{if(fs.existsSync(tmp))fs.rmSync(tmp,{recursive:true,force:true})}
 }catch{try{fs.renameSync(marker,marker+'.failed')}catch{}}
 return active===initial?'':active
}
if(process.argv[2]==='--activate')process.stdout.write(activate())
