import {download,activate,valid} from '../panel/lib/updater.mjs'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const root=fs.mkdtempSync(join(tmpdir(),'ZapoUpdate-')),dir=join(root,'updates')
const meta=JSON.parse(fs.readFileSync('dist/ZapoClient-update.json')),v=meta.version
const data=fs.readFileSync('dist/ZapoClient-Windows-x64.zip')
const info={latest:v,url:'https://github.com/mateusantos24/ZapoClient/releases/tag/v'+v}
const mock=async url=>url.endsWith('.json')?Response.json(meta):new Response(data)
try{
 for(const f of ['state.sqlite','bot.json','WebView2'])fs.writeFileSync(join(root,f),'preservado')
 assert(valid(meta,v))
 assert(!valid({...meta,signature:'AAAA'},v))
 await download(info,dir,mock)
 assert.equal(activate(dir,'1.0.0'),v)
 assert.equal(activate(dir,'1.0.0'),v)
 assert.equal(activate(dir,'9.0.0'),'')
 for(const f of ['state.sqlite','bot.json','WebView2'])assert.equal(fs.readFileSync(join(root,f),'utf8'),'preservado')
 data[0]^=1
 await assert.rejects(download(info,dir,mock))
 assert(!fs.existsSync(join(dir,'pending.json')))
 console.log('OK',v)
}finally{fs.rmSync(root,{recursive:true,force:true})}
