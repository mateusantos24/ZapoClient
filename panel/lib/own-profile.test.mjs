import {test} from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import sharp from 'sharp'
import {ownProfile} from './own-profile.mjs'

function fixture(){
 const client=new EventEmitter(),calls=[]
 const number='+5511000000000',jid=number.slice(1)+'@s.whatsapp.net'
 const record=method=>(...args)=>calls.push([method,...args])
 client.getCredentials=()=>({meJid:jid.replace('@',':3@'),meDisplayName:'Teste'})
 client.profile={
   getOwnUsername:()=>({username:'teste',pin:'1234'}),getTextStatuses:()=>[{text:'Olá'}],
   setPushName:record('name'),setTextStatus:record('about'),setProfilePicture:record('photo'),
   deleteProfilePicture:record('remove'),setDisappearingMode:record('timer'),getDisappearingMode:()=>[{duration:86400}]
 }
 client.privacy={
   getPrivacySettings:()=>({lastSeen:'contacts',profilePicture:'contact_blacklist',readReceipts:'all',callAdd:'all'}),
   setPrivacySetting:record('privacy'),getBlocklist:()=>({jids:[]}),setDisallowedList:record('exceptions'),
   blockUser:record('block'),unblockUser:record('unblock')
 }
 const read=(section,data={})=>ownProfile(client,{},()=>client,'test',section,data)
 const set=(field,value,key,before,extra)=>read('save',{number,confirmed:true,field,value,key,before,...extra})
 return {read,set,client,jid,calls}
}
test('perfil da sessão, foto quadrada e recado',async()=>{
 const {read,set,calls}=fixture()
 assert.deepEqual(await read('details'),{name:'Teste',number:'+5511000000000',username:'teste',about:'Olá'})
 await set('name',' Ana ')
 await set('about','Meu recado')
 const bytes=await sharp({create:{width:120,height:80,channels:3,background:'red'}}).jpeg().toBuffer()
 await set('photo',bytes.toString('base64'))
 await set('removePhoto',true)
 assert.deepEqual(calls.slice(0,2),[['name','Ana'],['about',{text:'Meu recado',emoji:null,ephemeralDurationSec:86400}]])
 const image=await sharp(calls[2][1]).metadata()
 assert.deepEqual([image.width,image.height,image.format],[640,640,'jpeg'])
 assert.deepEqual(calls[3],['remove'])
})
test('privacidade, exceções, duração e bloqueios',async()=>{
 const {read,set,calls}=fixture(),id='5511999999999@s.whatsapp.net'
 assert.equal((await read('privacy')).timer,86400)
 await set('privacy','none','readReceipts','all')
 await set('privacy','known','callAdd','all')
 await set('exclude',id,'lastSeen','contacts')
 await set('include',id,'profilePicture','contact_blacklist')
 await set('timer',604800)
 await set('block',id)
 await set('unblock',id)
 assert.deepEqual(calls,[['privacy','readReceipts','none'],['privacy','callAdd','known'],['exceptions','lastSeen',{add:[id]}],['exceptions','profilePicture',{remove:[id]}],['timer',604800],['block',id],['unblock',id]])
})
test('rejeita troca de conta, opção obsoleta e dados inválidos',async()=>{
 const {set,jid,calls}=fixture()
 for(const args of [['name','Ana',null,null,{number:'+5512345'}],['about','x',null,null,{confirmed:false}],['privacy','all','lastSeen','none'],['privacy','contact_blacklist','lastSeen','contacts'],['name',' '],['timer',-1],['block',jid],['photo','invalid']])await assert.rejects(set(...args))
 assert.equal(calls.length,0)
})
test('eventos do SDK atualizam a revisão da conta certa',async()=>{
 const {read,client,jid}=fixture()
 await read('revision');await read('revision')
 client.emit('picture',{targetJid:'12345@g.us'})
 client.emit('picture',{targetJid:jid})
 client.emit('privacy',{});client.emit('blocklist',{})
 const rev=await read('revision')
 assert.equal(rev.photo,1);assert.equal(rev.privacy,2)
})

test('recado com emoji, duração personalizada, limpeza e limites',async()=>{
 const {set,calls}=fixture()
 await set('about','Viajando',null,null,{emoji:'✈️',seconds:28800})
 await set('about','a'.repeat(50),null,null,{seconds:12345})
 await set('about','')
 assert.deepEqual(calls[0],['about',{text:'Viajando',emoji:'✈️',ephemeralDurationSec:28800}])
 assert.equal(calls[1][1].ephemeralDurationSec,12345)
 assert.deepEqual(calls[2],['about',{text:null,emoji:null,ephemeralDurationSec:0}])
 await assert.rejects(set('about','a'.repeat(51)))
 await assert.rejects(set('about','oi',null,null,{seconds:-1}))
 await assert.rejects(set('about','oi',null,null,{emoji:'😀😀'}))
 assert.equal(calls.length,3)
})
