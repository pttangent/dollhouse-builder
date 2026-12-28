// A plan of one floor from above, with everyone on it. Plain pixels, so that Node and Cloudflare draw it alike.
import {body} from '../web/core/resolve.js'
const FLOOR={living:'#ead9bd',bedroom:'#e3d3dc',kitchen:'#dfe3cf',bathroom:'#cfe0e2',outdoor:'#c3d3a2',study:'#d9dbe3',dining:'#ecdcc0',hall:'#e6dfd2'}
const COAT={golden:'#d9a55b',collie:'#2b2b2e',shiba:'#d08a4c',husky:'#8a93a3',sake:'#26201b',blackcat:'#211f20',orangecat:'#d07838',greycat:'#8d9198',peachcat:'#efc9a8',mainecoon:'#291f1d'}
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
export async function picture(plan,assets,people,level,me,wide=640) {
  const rooms=plan.rooms.filter(r=>r.level===level && !r.void),q=rooms.flatMap(r=>r.poly),lo=[0,1].map(i=>Math.min(...q.map(p=>p[i]))-.4),hi=[0,1].map(i=>Math.max(...q.map(p=>p[i]))+.4)
  const s=Math.min(wide/(hi[0]-lo[0]),wide/(hi[1]-lo[1])),W=Math.round((hi[0]-lo[0])*s),H=Math.round((hi[1]-lo[1])*s),px=new Uint8Array(W*H*3).fill(246)
  const at=([x,z])=>[(x-lo[0])*s,(z-lo[1])*s]
  const dot=(x,y,c)=>{if (x>=0 && y>=0 && x<W && y<H) {const k=(y*W+x)*3;px[k]=c[0];px[k+1]=c[1];px[k+2]=c[2]}}
  function fill(poly,c) {
    const p=poly.map(at),y0=Math.max(0,Math.ceil(Math.min(...p.map(a=>a[1])))),y1=Math.min(H-1,Math.floor(Math.max(...p.map(a=>a[1]))))
    for (let y=y0;y<=y1;y++) {
      const cross=[]
      p.forEach((a,i)=>{const b=p[(i+1)%p.length];if ((a[1]<=y)!==(b[1]<=y)) cross.push(a[0]+(y-a[1])/(b[1]-a[1])*(b[0]-a[0]))})
      cross.sort((a,b)=>a-b)
      for (let i=0;i+1<cross.length;i+=2) for (let x=Math.ceil(cross[i]);x<=cross[i+1];x++) dot(x,y,c)
    }
  }
  function line(a,b,c,w) {
    const [p,r]=[at(a),at(b)],n=Math.ceil(Math.hypot(r[0]-p[0],r[1]-p[1])),h=w>>1
    for (let i=0;i<=n;i++) {const x=Math.round(p[0]+(r[0]-p[0])*i/n),y=Math.round(p[1]+(r[1]-p[1])*i/n);for (let u=-h;u<=h;u++) for (let v=-h;v<=h;v++) dot(x+u,y+v,c)}
  }
  function disc([x,y],r,c) {for (let v=-r;v<=r;v++) for (let u=-r;u<=r;u++) if (u*u+v*v<=r*r) dot(Math.round(x+u),Math.round(y+v),c)}
  for (const r of rooms) fill(r.poly,rgb(FLOOR[r.use]??'#e8dfcf'))
  const things=plan.items.filter(i=>assets.has(i.asset) && rooms.some(r=>r.id===i.room)).map(i=>body(i,assets.get(i.asset))).sort((a,b)=>a.top-b.top)
  for (const b of things) if (b.asset.mount!=='ceiling') {
    const c=rgb(b.asset.mean??'#b9a98f'),edge=mix(c,[60,48,38],.45)
    fill(b.foot,c)
    if (b.w*s>7 && b.d*s>7) b.foot.forEach((p,i)=>line(p,b.foot[(i+1)%b.foot.length],edge,1))
  }
  for (const r of rooms) r.poly.forEach((a,i)=>line(a,r.poly[(i+1)%r.poly.length],r.open?[150,170,120]:[92,76,60],r.open?1:4))
  // The way through a door
  for (const o of plan.openings) {
    const r=rooms.find(r=>r.id===o.room)
    if (!r) continue
    const a=r.poly[o.edge],b=r.poly[(o.edge+1)%r.poly.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l],p=k=>[a[0]+u[0]*k,a[1]+u[1]*k]
    line(p(o.at-o.width/2),p(o.at+o.width/2),/window|glass/.test(o.kind)?[150,196,214]:[246,238,220],4)
  }
  const shown=[]
  for (const p of people) {
    const c=at([p.at[0],p.at[2]]),r=Math.max(7,Math.round(.27*s))
    disc(c,r+3,p.id===me?[36,120,88]:[255,255,255]);disc(c,r,rgb(p.colours?.coat??COAT[p.kind]??'#999999'))
    shown.push({name:p.name,...(p.id===me?{you:true}:{}),pixel:c.map(Math.round)})
  }
  return {png:await encode(px,W,H),width:W,height:H,people:shown,rooms:rooms.map(r=>{const c=[0,1].map(i=>r.poly.reduce((t,p)=>t+p[i],0)/r.poly.length);return {name:r.name,pixel:at(c).map(Math.round)}})}
}
async function encode(px,W,H) {
  const raw=new Uint8Array((W*3+1)*H)
  for (let y=0;y<H;y++) raw.set(px.subarray(y*W*3,(y+1)*W*3),y*(W*3+1)+1)
  const packed=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
  const head=new Uint8Array(13),v=new DataView(head.buffer)
  v.setUint32(0,W);v.setUint32(4,H);head[8]=8;head[9]=2
  const parts=[new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',packed),chunk('IEND',new Uint8Array())]
  let s=''
  for (const p of parts) for (let i=0;i<p.length;i+=8192) s+=String.fromCharCode(...p.subarray(i,i+8192))
  return btoa(s)
}
function chunk(name,bytes) {
  const out=new Uint8Array(bytes.length+12),v=new DataView(out.buffer)
  v.setUint32(0,bytes.length);out.set(new TextEncoder().encode(name),4);out.set(bytes,8)
  let c=-1
  for (const b of out.subarray(4,-4)) {c^=b;for (let i=0;i<8;i++) c=c>>>1^(c&1?0xedb88320:0)}
  v.setUint32(out.length-4,~c)
  return out
}
