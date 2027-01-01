import sharp from 'sharp'
import fs from 'node:fs'
const sizes=[16,20,24,32,40,48,64,128,256]
const header=Buffer.alloc(6+16*sizes.length),images=[]
header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4)
let offset=header.length
for(const size of sizes){
 const png=await sharp('panel/web/zapo.svg').resize(size,size).png().toBuffer()
 const pos=6+images.length*16
 header[pos]=header[pos+1]=size%256
 header.writeUInt16LE(1,pos+4);header.writeUInt16LE(32,pos+6)
 header.writeUInt32LE(png.length,pos+8);header.writeUInt32LE(offset,pos+12)
 offset+=png.length;images.push(png)
}
fs.writeFileSync('desktop/zapo.ico',Buffer.concat([header,...images]))
fs.writeFileSync('desktop/runtime/icon.png',images.at(-1))
