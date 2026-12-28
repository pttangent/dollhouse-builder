// Pictures from WebCodecs into an .mp4: one H.264 track, every picture equally long. Runs in the page.
// Give it a 2d canvas with willReadFrequently: one that moves off the graphics card on the way changes its colours there.
export async function recorder(width,height,fps,bitrate) {
  const chunks=[]
  let avcc,failed
  const encoder=new VideoEncoder({error:e=>failed=e,output:(c,meta)=>{
    if (meta?.decoderConfig?.description) avcc=new Uint8Array(meta.decoderConfig.description.slice?.(0)??meta.decoderConfig.description)
    const data=new Uint8Array(c.byteLength)
    c.copyTo(data)
    chunks.push({data,key:c.type==='key'})
  }})
  encoder.configure({codec:'avc1.640033',width,height,bitrate,framerate:fps,avc:{format:'avc'},latencyMode:'quality'})
  let n=0
  const put=(canvas,key)=>{
    const f=new VideoFrame(canvas,{timestamp:n*1e6/fps,duration:1e6/fps,alpha:'discard'})
    encoder.encode(f,{keyFrame:key})
    f.close()
    n++
  }
  return {
    async add(canvas) {
      if (failed) throw failed
      put(canvas,n%(fps*2)===0)
      while (encoder.encodeQueueSize>8) await new Promise(ok=>setTimeout(ok,2))
    },
    async done() {
      await encoder.flush()
      if (failed) throw failed
      return file(chunks,avcc,width,height,fps)
    }
  }
}
function file(chunks,avcc,width,height,fps) {
  const u32=n=>[n>>>24&255,n>>>16&255,n>>>8&255,n&255],u16=n=>[n>>8&255,n&255],zero=n=>Array(n).fill(0)
  const join=parts=>{const out=new Uint8Array(parts.reduce((s,p)=>s+p.length,0));let at=0;for (const p of parts) {out.set(p,at);at+=p.length} return out}
  const box=(name,...parts)=>{const body=join(parts);return join([u32(body.length+8),[...name].map(c=>c.charCodeAt(0)),body])}
  const n=chunks.length,scale=fps*512,long=n*512,matrix=[u32(65536),zero(12),u32(65536),zero(12),u32(0x40000000)].flat()
  const head=box('ftyp',[...'isom'].map(c=>c.charCodeAt(0)),u32(512),[...'isomiso2avc1mp41'].map(c=>c.charCodeAt(0)))
  const moov=offset=>box('moov',
    box('mvhd',zero(12),u32(scale),u32(long),u32(65536),u16(256),zero(10),matrix,zero(24),u32(2)),
    box('trak',box('tkhd',[0,0,0,3],zero(8),u32(1),zero(4),u32(long),zero(16),matrix,u32(width*65536),u32(height*65536)),
      box('mdia',box('mdhd',zero(12),u32(scale),u32(long),u16(0x55c4),zero(2)),box('hdlr',zero(8),[...'vide'].map(c=>c.charCodeAt(0)),zero(13)),
        box('minf',box('vmhd',[0,0,0,1],zero(8)),box('dinf',box('dref',zero(4),u32(1),box('url ',[0,0,0,1]))),
          box('stbl',box('stsd',zero(4),u32(1),box('avc1',zero(6),u16(1),zero(16),u16(width),u16(height),u32(0x480000),u32(0x480000),zero(4),u16(1),zero(32),u16(24),[255,255],box('avcC',avcc))),
            box('stts',zero(4),u32(1),u32(n),u32(512)),
            box('stss',zero(4),u32(chunks.filter(c=>c.key).length),chunks.flatMap((c,i)=>c.key?u32(i+1):[])),
            box('stsc',zero(4),u32(1),u32(1),u32(n),u32(1)),
            box('stsz',zero(8),u32(n),chunks.flatMap(c=>u32(c.data.length))),
            box('stco',zero(4),u32(1),u32(offset)))))))
  // The index first, so that a film starts to play before all of it is there
  const start=head.length+moov(0).length+8
  return join([head,moov(start),box('mdat',...chunks.map(c=>c.data))])
}
export const text=bytes=>new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.readAsDataURL(new Blob([bytes]))})
