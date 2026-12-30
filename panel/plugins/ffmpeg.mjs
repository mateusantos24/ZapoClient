import {existsSync} from 'node:fs'
import {dirname,delimiter} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
const bin=fileURLToPath(new URL('../../node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe',import.meta.url))
if(process.platform==='win32'&&existsSync(bin)&&spawnSync('ffmpeg.exe',['-version'],{windowsHide:true,stdio:'ignore'}).error?.code==='ENOENT'){
 process.env.PATH=[dirname(bin),process.env.PATH].join(delimiter)
}

