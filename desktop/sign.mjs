import fs from 'node:fs'
import path from 'node:path'
import {generateKeyPairSync,createPublicKey,sign,createHash} from 'node:crypto'
const privateFile=path.join(process.env.LOCALAPPDATA,'ZapoClient-Signing','release.pem')
const pub='panel/lib/release-public.pem'
if(!fs.existsSync(pub)&&!fs.existsSync(privateFile)){
 fs.mkdirSync(path.dirname(privateFile),{recursive:true})
 const {privateKey}=generateKeyPairSync('ed25519')
 fs.writeFileSync(privateFile,privateKey.export({format:'pem',type:'pkcs8'}),{flag:'wx'})
}
const key=fs.readFileSync(privateFile)
const pem=createPublicKey(key).export({type:'spki',format:'pem'})
if(!fs.existsSync(pub))fs.writeFileSync(pub,pem)
if(fs.readFileSync(pub,'utf8').replaceAll('\r','')!==pem)throw Error('Chave de publicação incorreta')
if(process.argv.includes('--init'))process.exit(0)
const version=JSON.parse(fs.readFileSync('package.json')).version
const bytes=fs.readFileSync('dist/ZapoClient-Windows-x64.zip')
const hash=createHash('sha256').update(bytes).digest('hex')
const signature=sign(null,Buffer.from(version+'\n'+hash),key).toString('base64')
fs.writeFileSync('dist/ZapoClient-update.json',JSON.stringify({version,hash,size:bytes.length,signature}))
