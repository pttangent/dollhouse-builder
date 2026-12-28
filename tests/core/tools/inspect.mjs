// Orthographic depth-buffer inspection for machines without a browser or GPU.
import {readFileSync,existsSync} from 'node:fs'
import {deflateSync,crc32} from 'node:zlib'
import {shell,resolve} from '../../../web/core/index.js'
import {builder} from '../../../web/core/mesh.js'
const [file,level='g',yaw='22',pitch='38']=process.argv.slice(2)
const plan=JSON.parse(readFileSync(file))
const real=new URL('../../../web/public/catalogue.json',import.meta.url)
const catalogue=JSON.parse(readFileSync(existsSync(real)?real:new URL('../fixture.json',import.meta.url)))
const mesh=builder([])
const colors={wall:[229,218,205],floor:[213,176,130],door:[164,113,73],slab:[172,164,151],trim:[169,137,102],stair:[176,120,67],rail:[103,81,64],window:[151,116,81],item:[101,155,151]}
for(const b of resolve(plan,catalogue).items){
  const it=plan.items.find(t=>t.id===b.id)
  mesh.prism({kind:'item',level:plan.rooms.find(r=>r.id===it.room).level},b.foot,b.box.min[1],b.box.max[1])
}
const a=+yaw*Math.PI/180,t=+pitch*Math.PI/180,c=Math.cos(a),s=Math.sin(a),u=Math.cos(t),v=Math.sin(t)
const project=([x,y,z])=>[x*c-z*s,(z*c+x*s)*v-y*u,(z*c+x*s)*u+y*v]
const parts=[...shell(plan),...mesh.parts].filter(p=>p.level===level&&colors[p.kind]&&(!p.side||p.kind==='rail'||p.side.normal[0]*s+p.side.normal[1]*c>=0))
const points=parts.flatMap(p=>Array.from({length:p.positions.length/3},(_,i)=>project(p.positions.slice(i*3,i*3+3))))
const extent=k=>[Math.min(...points.map(q=>q[k])),Math.max(...points.map(q=>q[k]))]
const [x0,x1]=extent(0),[y0,y1]=extent(1),w=960,h=720,scale=Math.min((w-36)/(x1-x0),(h-36)/(y1-y0))
const pixels=Buffer.alloc((3*w+1)*h,245),depth=new Float64Array(w*h).fill(-Infinity)
for(let j=0;j<h;j++) pixels[j*(w*3+1)]=0
for(const part of parts){
  const {positions:p,normals:n,indices:ix}=part
  for(let j=0;j<ix.length;j+=3){
    const [a,b,c]=[...ix.slice(j,j+3)].map(i=>{
      const [x,y,z]=project(p.slice(3*i,3*i+3))
      return [(x-(x0+x1)/2)*scale+w/2,(y-(y0+y1)/2)*scale+h/2,z]
    })
    const [nx,ny,nz]=n.slice(ix[j]*3,ix[j]*3+3)
    const light=.77+.22*ny+.09*nx-.13*nz
    const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if(Math.abs(den)<.00001) continue
    for(let y=Math.ceil(Math.min(a[1],b[1],c[1]));y<=Math.max(a[1],b[1],c[1]);y++)
      for(let x=Math.ceil(Math.min(a[0],b[0],c[0]));x<=Math.max(a[0],b[0],c[0]);x++){
        const f=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/den
        const g=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/den
        if(f<0||g<0||f+g>1) continue
        const z=f*a[2]+g*b[2]+(1-f-g)*c[2],index=y*w+x
        if(z<=depth[index]) continue
        depth[index]=z
        for(let i=0;i<3;i++) pixels[index*3+y+1+i]=colors[part.kind][i]*light
      }
  }
}
function uint(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(name,b){
  const d=Buffer.concat([Buffer.from(name),b])
  return Buffer.concat([uint(b.length),d,uint(crc32(d))])
}
process.stdout.write(Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
  chunk('IHDR',Buffer.concat([uint(w),uint(h),Buffer.from([8,2,0,0,0])])),
  chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]))
