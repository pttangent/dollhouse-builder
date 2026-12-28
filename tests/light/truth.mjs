// Independent path integration over the same intersectable geometry as the solver.
import {trace} from '../../web/core/light/bvh.js'
import {rgb} from '../../web/core/light/geometry.js'
import {relight} from '../../web/core/light/index.js'
import {scenes,fixture} from './scenes.mjs'
import {surfacePoints} from './surfaces.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
import {deflateSync,crc32} from 'node:zlib'
import {pathToFileURL} from 'node:url'

let seed=231
function random() {
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5
  return (seed>>>0)/4294967296
}

const tint=[.82,.9,.93]
export function reference(scene,x,y,z,normal,spp,skyOnly=false) {
  const {t,light}=scene, {tree,faces,albedo}=t
  const {sun}=light,{sky}=sun
  const sum=[0,0,0], exactSky=[0,0,0], bins=[0,0,0]
  const lamps=t.lamps.map(l=>({...l,c:[0,1,2].map(k=>rgb(l.color,k)*l.lumens/135)}))
  for(let s=0;s<spp;s++) {
    let px=x,py=y,pz=z,n=normal,source=-1
    let r=1,g=1,b=1
    for(let depth=0;depth<12;depth++) {
      // Next-event estimation at all secondary hits. Primary direct stays live.
      if(depth) {
        const dx=sun.dir[0],dy=sun.dir[1],dz=sun.dir[2]
        const weight=sun.strength*(dx*n[0]+dy*n[1]+dz*n[2])
        if(weight>0&&trace(tree,px,py,pz,dx,dy,dz,1e6,true,source)===-1) {
          sum[0]+=r*weight*sun.colour[0]*tint[0]**tree.panes
          sum[1]+=g*weight*sun.colour[1]*tint[1]**tree.panes
          sum[2]+=b*weight*sun.colour[2]*tint[2]**tree.panes
        }
        for(let j=0;j<lamps.length;j++) {
          const l=lamps[j],x=l.at[0]-px,y=l.at[1]-py,z=l.at[2]-pz
          const d=x*x+y*y+z*z,cos=x*n[0]+y*n[1]+z*n[2]
          if(cos<=0||l.item===faces[source].item||trace(tree,px,py,pz,x,y,z,.99999,true,source,l.owner)!==-1) continue
          const scale=cos/(Math.sqrt(d)*Math.max(.08,d))
          sum[0]+=r*scale*l.c[0]*tint[0]**tree.panes
          sum[1]+=g*scale*l.c[1]*tint[1]**tree.panes
          sum[2]+=b*scale*l.c[2]*tint[2]**tree.panes
        }
      }
      const u=depth?random():(s+random())/spp
      const az=depth?random()*2*Math.PI:s*2.399963229728653+.11*random()
      const h=Math.sqrt(1-u),a=Math.sqrt(u)*Math.cos(az),b0=Math.sqrt(u)*Math.sin(az)
      // Frisvad's basis also works on the sloping roof and open door leaf.
      const sign=n[2]>=0?1:-1,k=-1/(sign+n[2]),q=n[0]*n[1]*k
      const dx=n[0]*h+a*(1+sign*n[0]*n[0]*k)+b0*q
      const dy=n[1]*h+a*sign*q+b0*(sign+n[1]*n[1]*k)
      const dz=n[2]*h-a*sign*n[0]-b0*n[1]
      const hit=trace(tree,px,py,pz,dx,dy,dz,1e6,false,source)
      if(tree.panes){r*=tint[0]**tree.panes;g*=tint[1]**tree.panes;b*=tint[2]**tree.panes}
      if(hit===-1&&dy>0) {
        for(let c=0;c<3;c++) {
          const weight=(c===0?r:c===1?g:b)*sky.strength
          const value=weight*(sky.horizon[c]*(1-dy)+sky.zenith[c]*dy)
          sum[c]+=value
          if(!depth) {
            exactSky[c]+=value
            const elevation=(Math.floor(dy*4)+.5)/4
            bins[c]+=weight*(sky.horizon[c]*(1-elevation)+sky.zenith[c]*elevation)
          }
        }
      }
      if(hit<0||skyOnly) break
      source=tree.face;n=faces[source].n
      px+=dx*tree.distance+n[0]*.0003
      py+=dy*tree.distance+n[1]*.0003
      pz+=dz*tree.distance+n[2]*.0003
      r*=albedo[3*hit];g*=albedo[3*hit+1];b*=albedo[3*hit+2]
      if(Math.max(r,g,b)<.0005) break
    }
  }
  return {truth:sum.map(a=>a/spp),sky:exactSky.map(a=>a/spp),bins:bins.map(a=>a/spp)}
}

const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
const lum=a=>a[0]*.2126+a[1]*.7152+a[2]*.0722
const error=()=>({diff:0,energy:0,add(a,b){for(let k=0;k<3;k++){this.diff+=Math.abs(a[k]-b[k]);this.energy+=b[k]}},
  pct(){return (100*this.diff/this.energy).toFixed(2)}})

// Compare encodings using identical incident samples. RGB L1 can retain different
// directions for blue skylight, a warm lamp and red wall spill.
function probeTest(scene,spp,e1,e2) {
  const {probes:p}=scene.t, data=[]
  let range=1e-6
  for(let i=0;i<p.count;i+=Math.max(1,Math.floor(p.count/10))) {
    if(!p.tags[i]) continue
    const pos=p.positions.subarray(3*i,3*i+3)
    const six=axes.map(n=>reference(scene,...pos,n,spp).truth)
    const l=six.map(lum), d=[l[0]-l[1],l[2]-l[3],l[4]-l[5]]
    const amp=Math.hypot(...d), dir=d.map(v=>v/Math.max(1e-6,amp))
    const c=[0,1,2].map(k=>dir.reduce((s,v,j)=>s+(six[2*j][k]-six[2*j+1][k])*v,0))
    const ambient=[0,1,2].reduce((s,j)=>s+six[2*j].reduce((a,f,k)=>a+Math.min(f,six[2*j+1][k]),0),0)/9
    range=Math.max(range,amp/2,Math.max(...c)/2,ambient)
    data.push({six,dir,amp,c,ambient})
  }
  const byte=x=>Math.max(0,Math.min(255,Math.round(x*255)))/255
  for(const {six,dir,amp,c,ambient} of data) {
    const encoded=c.map(v=>byte(v/(2*range))*2),tint=encoded.map(v=>v/Math.max(.015,lum(encoded)))
    const base=[0,1,2].map(k=>six.reduce((s,v)=>s+v[k],0)/6)
    for(let j=0;j<6;j++) {
      const facing=.5+.5*(j%2?-1:1)*(byte(dir[j>>1]*.5+.5)*2-1)
      const compact=tint.map(v=>range*(byte(ambient/range)*(.45+.55*v)+facing*facing*byte(amp/(2*range))*2*v))
      const sh=base.map((v,k)=>Math.max(0,v+.5*(six[j][k]-six[j^1][k])))
      e1.add(sh,six[j]);e2.add(compact,six[j])
    }
  }
}

function pictures(rows,save) {
  const scale=18,w=3*9*scale,h=rows.length*2*8*scale, buffer=Buffer.alloc(h*(1+3*w))
  for(const [i,row] of rows.entries()) {
    const max=Math.max(...row.flat().flatMap(p=>p.truth))
    for(const [col,points] of row.entries()) for(const p of points) for(let j=0;j<2;j++) {
      const v=j?p.solve:p.truth
      for(let y=0;y<scale;y++) for(let x=0;x<scale;x++) {
        const offset=(1+w*3)*(((i*2+j)*8+p.y)*scale+y)+1+3*((col*9+p.x)*scale+x)
        for(let k=0;k<3;k++) buffer[offset+k]=Math.round(255*Math.sqrt(Math.min(1,v[k]/max)))
      }
    }
  }
  const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
  const chunk=(name,data)=>{const body=Buffer.concat([Buffer.from(name),data]);return Buffer.concat([word(data.length),body,word(crc32(body))])}
  const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([word(w),word(h),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(buffer)),chunk('IEND',Buffer.alloc(0))])
  if(typeof save==='function') return save(png)
  const dir=new URL('../../.work/light/',import.meta.url)
  mkdirSync(dir,{recursive:true})
  writeFileSync(new URL('comparison.png',dir),png)
}

export function compare(spp=2048,save=true) {
  const basis=error(), e1=error(),e2=error(),overall=error(),rows=[],table=[]
  for(const spec of scenes()) {
    const scene=fixture(spec,{samples:+process.env.RAYS||undefined})
    const {name,t,light,plan}=scene, {patches}=relight(t,light)
    const all=error(),result={scene:name}
    for(const room of plan.rooms) {
      const row=[]
      for(const kind of ['wall','floor','ceiling']) {
        const points=[],e=error()
        for(const {i,x,y,z,f,local,level} of surfacePoints(scene,kind,room)) {
          const {truth,sky,bins}=reference(scene,x,y,z,f.n,spp)
          const solve=Array.from(patches.subarray(i*3,i*3+3))
          e.add(solve,truth);all.add(solve,truth);overall.add(solve,truth);basis.add(bins,sky)
          points.push({x:Math.min(7,Math.floor(local*2)),y:kind==='wall'?Math.floor((level.y+level.height-y)*2):Math.min(6,Math.floor(z*2)),truth,solve})
        }
        if(!points.length) throw Error('No '+kind+' in '+room.id)
        row.push(points)
        result[room.id+' '+kind]=e.pct()
      }
      rows.push(row)
    }
    result.mean=all.pct()
    table.push(result)
    console.log(name,all.pct())
    probeTest(scene,Math.max(512,spp>>1),e1,e2)
  }
  console.table(table)
  console.log('Relative L1 (%), RGB indirect',overall.pct(),'sky bins vs exact',basis.pct(),'probe encoding L1',e1.pct(),'two RGBA8',e2.pct())
  if(save) pictures(rows,save)
  return table
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) compare(+process.argv[2]||2048)
