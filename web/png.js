// IHDR ends on a base64 boundary. Keep the image data compressed and copy only the metadata.
export function creditPNG(url,text){
  const head='data:image/png;base64,'
  if(!text||!url?.startsWith(head+'iVBORw0KGgoAAAANSUhEUg')) return url
  const body=new TextEncoder().encode('iTXtCopyright\0\0\0\0\0'+text)
  const size=Math.ceil((body.length+8)/3)*3
  const chunk=new Uint8Array(size).fill(32),view=new DataView(chunk.buffer)
  view.setUint32(0,size-12)
  chunk.set(body,4)
  let crc=-1
  for(const b of chunk.subarray(4,-4)){
    crc^=b
    for(let i=0;i<8;i++) crc=crc>>>1^(crc&1?0xedb88320:0)
  }
  view.setUint32(size-4,~crc)
  let data=''
  for(let i=0;i<size;i+=16384) data+=String.fromCharCode(...chunk.subarray(i,i+16384))
  const offset=head.length+44
  return url.slice(0,offset)+btoa(data)+url.slice(offset)
}
