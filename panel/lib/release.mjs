import {readFileSync} from 'node:fs'
export const sdkVersion=JSON.parse(readFileSync(new URL('../../package.json',import.meta.url),'utf8')).dependencies['zapo-js']
const installed=JSON.parse(readFileSync(new URL('../../package.json',import.meta.url),'utf8')).version
const releases='https://github.com/mateusantos24/ZapoClient/releases'
export function compareRelease(tag,current=installed){
 if(!/^v?\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(tag))throw Error('Versão inválida')
 const latest=tag.replace(/^v/,'')
 const parts=current.split('.').map(Number)
 const diff=latest.split('.').map((n,i)=>Number(n)-parts[i]).find(n=>n!==0)
 return {installed:current,latest,available:diff>0,url:releases+'/tag/'+tag}
}
let cache,until=0,pending
export async function checkRelease(){
 if(Date.now()<until)return cache
 if(!pending)pending=(async()=>{
   const response=await fetch(releases+'/latest',{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(7000)})
   const location=response.headers.get('location')||''
   const prefix=releases+'/tag/'
   if(!location.startsWith(prefix))throw Error()
   return compareRelease(location.slice(prefix.length))
 })().catch(()=>({installed,error:true})).then(result=>{
   cache=result;until=Date.now()+(result.error?10000:60000);pending=null;return result
 })
 return pending
}
