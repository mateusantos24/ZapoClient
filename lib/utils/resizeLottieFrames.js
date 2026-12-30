import sharp from 'sharp'

export async function resizeLottieFrames(raw, count, size) {
  if (size === 512) return raw
  const output = Buffer.alloc(size * size * 4 * count)
  for (let i=0;i<count;i++) {
    const frame=await sharp(raw.subarray(i*512*512*4,(i+1)*512*512*4),{raw:{width:512,height:512,channels:4}}).resize(size,size).raw().toBuffer()
    output.set(frame,i*size*size*4)
  }
  return output
}
