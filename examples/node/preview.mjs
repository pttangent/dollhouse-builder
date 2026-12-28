import {attribution,creditText} from '../../web/core/credits.js'
// Orthographic software preview. Both cameras use the core's actual cut solids.
import {deflateSync} from 'node:zlib'
import {sun,lampsAt} from '../../web/core/design/daylight.js'
import {meshes,rgb} from './meshes.mjs'

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const unit=v=>v.map(c=>c/Math.hypot(...v))
const clamp=x=>Math.max(0,Math.min(1,x))
const crc=Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=n>>>1^(n&1?0xedb88320:0)
  return n
})
function chunk(name,bytes){
  const b=Buffer.alloc(12+bytes.length)
  b.writeUInt32BE(bytes.length);b.write(name,4);bytes.copy(b,8)
  let c=-1
  for(let i=4;i<b.length-4;i++) c=c>>>8^crc[(c^b[i])&255]
  b.writeUInt32BE((c^-1)>>>0,b.length-4)
  return b
}
export function png(rows,credits=''){
  const w=rows[0].reduce((n,r)=>n+r.w,0),h=rows.reduce((n,row)=>n+row[0].h,0)
  const ihdr=Buffer.alloc(13),pixels=Buffer.alloc((w*3+1)*h)
  ihdr.writeUInt32BE(w);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2
  let offset=0
  for(const row of rows){
    for(let y=0;y<row[0].h;y++){
      offset++
      for(const tile of row){
        const len=tile.w*3
        pixels.set(tile.data.subarray(y*len,(y+1)*len),offset);offset+=len
      }
    }
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),
    chunk('iTXt',Buffer.from('Copyright\0\0\0\0\0'+credits)),
    chunk('IDAT',deflateSync(pixels,{level:3})),chunk('IEND',Buffer.alloc(0))]).toString('base64')
}

function camera(parts,z,w,h){
  const x=z[0]||z[2]?unit([z[2],0,-z[0]]):[1,0,0]
  const y=[x[1]*z[2]-x[2]*z[1],x[2]*z[0]-x[0]*z[2],x[0]*z[1]-x[1]*z[0]]
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  for(const {positions:p} of parts) for(let i=0;i<p.length;i+=3){
    const u=x[0]*p[i]+x[1]*p[i+1]+x[2]*p[i+2],v=y[0]*p[i]+y[1]*p[i+1]+y[2]*p[i+2]
    l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v)
  }
  const s=.91*Math.min(w/(r-l),h/(b-t))
  return {x,y,z,w,h,s,ox:(w-s*(r+l))/2,oy:(h-s*(b+t))/2}
}

const SIEVE=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
function raster(parts,cam,shadow=false){
  const {x,y,z,w,h,s,ox,oy}=cam
  const depth=new Float32Array(w*h).fill(-Infinity)
  const normal=shadow?null:new Float32Array(w*h*3),material=shadow?null:new Uint32Array(w*h),texel=shadow?null:new Uint8Array(w*h*3)
  for(let pi=0;pi<parts.length;pi++){
    const {positions:p,indices:idx,normals:n,uv,picture,paint,opacity=1}=parts[pi]
    if(shadow&&opacity<.6) continue
    const pw=picture?.w,ph=picture?.h
    const v=new Float32Array(p.length)
    for(let i=0;i<p.length;i+=3){
      const a=p[i],b=p[i+1],c=p[i+2]
      v[i]=ox+s*(x[0]*a+x[1]*b+x[2]*c)
      v[i+1]=oy+s*(y[0]*a+y[1]*b+y[2]*c)
      v[i+2]=z[0]*a+z[1]*b+z[2]*c
    }
    for(let f=0;f<idx.length;f+=3){
      const a=idx[f]*3,b=idx[f+1]*3,c=idx[f+2]*3
      const ax=v[a],ay=v[a+1],az=v[a+2]
      const bx=v[b]-ax,by=v[b+1]-ay,bz=v[b+2]-az
      const cx=v[c]-ax,cy=v[c+1]-ay,cz=v[c+2]-az
      const det=bx*cy-by*cx
      if(Math.abs(det)<1e-6) continue
      const u0=Math.max(0,Math.ceil(Math.min(ax,v[b],v[c]))),u1=Math.min(w-1,Math.floor(Math.max(ax,v[b],v[c])))
      const v0=Math.max(0,Math.ceil(Math.min(ay,v[b+1],v[c+1]))),v1=Math.min(h-1,Math.floor(Math.max(ay,v[b+1],v[c+1])))
      for(let j=v0;j<=v1;j++) for(let i=u0;i<=u1;i++){
        const q=((i-ax)*cy-(j-ay)*cx)/det,r=(bx*(j-ay)-by*(i-ax))/det
        if(q<-.000001||r<-.000001||q+r>1.000001) continue
        const k=i+j*w,d=az+q*bz+r*cz
        if(d<=depth[k]) continue
        // Glass is drawn as a fine sieve
        if(opacity<.95&&SIEVE[(i&3)+4*(j&3)]>=opacity*16) continue
        if(picture){
          const e=1-q-r,A=idx[f]*2,B=idx[f+1]*2,C=idx[f+2]*2
          const tu=e*uv[A]+q*uv[B]+r*uv[C],tv=e*uv[A+1]+q*uv[B+1]+r*uv[C+1]
          const t=picture.pixels[Math.min(pw-1,(tu-Math.floor(tu))*pw|0)+pw*Math.min(ph-1,(tv-Math.floor(tv))*ph|0)]
          // Nothing there: between the leaves
          if(t===255) continue
          if(!shadow){texel[3*k]=picture.palette[3*t];texel[3*k+1]=picture.palette[3*t+1];texel[3*k+2]=picture.palette[3*t+2]}
        }
        if(!shadow&&paint) for(let m=0;m<3;m++) texel[3*k+m]=(picture?texel[3*k+m]:255)*((1-q-r)*paint[a+m]+q*paint[b+m]+r*paint[c+m])
        depth[k]=d
        if(!shadow){
          material[k]=pi
          for(let m=0;m<3;m++) normal[3*k+m]=(1-q-r)*n[a+m]+q*n[b+m]+r*n[c+m]
        }
      }
    }
  }
  return {depth,normal,material,texel}
}

function cut(parts,top,dir){
  return parts.filter(p=>{
    if(['ceiling','roof','glass'].includes(p.kind)) return false
    if(top) return p.mount!=='ceiling'
    if(p.side&&p.kind!=='rail'){
      const [x,z]=p.side.normal
      if(dir[0]*x+dir[2]*z<-.01) return false
    }
    if(p.mount==='wall'){
      const a=p.yaw*Math.PI/180
      if(Math.sin(a)*dir[0]+Math.cos(a)*dir[2]<-.05) return false
    }
    return true
  })
}

function shade(plan,parts,lamps,cam,buffers,shadowParts,hour){
  const {x,y,z,w,h,s,ox,oy}=cam,{depth,normal,material,texel}=buffers
  const sky=sun(plan,hour),day=clamp(sky.sky.strength/1.2),dir=sky.dir
  const sc=camera(shadowParts,dir,1024,1024)
  const shadow=sky.strength>.01?raster(shadowParts,sc,true).depth:null
  const levels=lampsAt(plan,hour)
  const active=lamps.filter(l=>l.on&&levels[l.item]>0).map(l=>({...l,
    flux:levels[l.item]*l.lumens/580,rgb:rgb(l.color||'#ffcc88').map(c=>c/255)}))
  const byRoom=new Map()
  for(const l of active){
    const room=plan.items.find(i=>i.id===l.item)?.room
    if(!byRoom.has(room)) byRoom.set(room,[])
    byRoom.get(room).push(l)
  }
  const samples=Array.from({length:24},(_,j)=>{
    const r=1.6+.38*s*((j+1)/24)**1.7
    const a=Math.round(Math.sin(j*2.4)*r),b=Math.round(Math.cos(j*2.4)*r)
    return {offset:a+b*w,dx:a/s,dy:b/s,length:(a*a+b*b)/(s*s)}
  })
  const out=new Uint8ClampedArray(3*w*h)
  const diffuse=parts.map(p=>byRoom.get(p.room)??[])
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const k=i+j*w,d=depth[k],u=(i-ox)/s,v=(j-oy)/s
    if(!Number.isFinite(d)){
      let occlusion=0
      for(const sample of samples) if(depth[k+sample.offset]>-Infinity) occlusion++
      const a=1-.22*occlusion/24-.05*j/h
      out[3*k]=(43+201*day)*a;out[3*k+1]=(53+188*day)*a;out[3*k+2]=(74+159*day)*a
      continue
    }
    const px=u*x[0]+v*y[0]+d*z[0],py=u*x[1]+v*y[1]+d*z[1],pz=u*x[2]+v*y[2]+d*z[2]
    const nx=normal[3*k],ny=normal[3*k+1],nz=normal[3*k+2]
    const nu=nx*x[0]+ny*x[1]+nz*x[2],nv=nx*y[0]+ny*y[1]+nz*y[2],nd=nx*z[0]+ny*z[1]+nz*z[2]
    let occ=0
    for(const a of samples){
      const dz=depth[k+a.offset]-d
      if(Math.abs(dz)<.6){
        const along=a.dx*nu+a.dy*nv+dz*nd
        if(along>.002) occ+=along/Math.sqrt(a.length+dz*dz)*(1-Math.abs(dz)/.6)
      }
    }
    const ao=Math.max(.39,1-occ*.085)
    const m=material[k],part=parts[m],c=part.picture||part.paint?[0,1,2].map(q=>texel[3*k+q]*part.factor[q]):part.color
    const incidence=nx*dir[0]+ny*dir[1]+nz*dir[2]
    let sunlit=0
    if(shadow&&incidence>0){
      const sx=Math.round(sc.ox+sc.s*(px*sc.x[0]+pz*sc.x[2]))
      const sy=Math.round(sc.oy+sc.s*(px*sc.y[0]+py*sc.y[1]+pz*sc.y[2]))
      const sz=px*dir[0]+py*dir[1]+pz*dir[2]+.018+.012/Math.max(.1,incidence)
      let lit=0
      for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++) if(shadow[sx+a+1024*(sy+b)]<=sz) lit++
      sunlit=lit/9*incidence*Math.sqrt(sky.strength)*.35
    }
    const fill=(.83+.13*ny-.10*nx+.07*nz)*ao
    let red=fill*(.27+.74*day)+sunlit*sky.colour[0]
    let green=fill*(.33+.67*day)+sunlit*sky.colour[1]
    let blue=fill*(.5+.49*day)+sunlit*sky.colour[2]
    for(const l of diffuse[m]){
      const a=l.at[0]-px,b=l.at[1]-py,e=l.at[2]-pz
      const dist=a*a+b*b+e*e
      const cosine=Math.max(0,(nx*a+ny*b+nz*e)/Math.sqrt(dist+.01))
      const f=ao*Math.sqrt(l.flux)*(.4+.83*cosine)/(.85+dist*.58)
      red+=f*l.rgb[0];green+=f*l.rgb[1]*.88;blue+=f*l.rgb[2]*.74
    }
    const glow=part.glow?(levels[part.name]??0)*155:0
    out[3*k]=c[0]*red+glow;out[3*k+1]=c[1]*green+glow*.76;out[3*k+2]=c[2]*blue+glow*.44
  }
  return {w,h,data:out}
}

function frame(scene,plan,opts,w,h,hours){
  const top=opts.view==='top',room=plan.rooms.find(r=>r.id===opts.view)
  const level=opts.level??room?.level??(top?plan.levels[0].id:null)
  const dir=top?[0,1,0]:unit([.48,1.18,1])
  const casters=scene.parts.filter(p=>p.kind!=='glass'&&(!level||p.level===level))
  const visible=cut(casters.filter(p=>!room||p.room===room.id),top,dir)
  if(!visible.length) throw Error('No rooms in this view')
  const cam=camera(visible,dir,w,h),buf=raster(visible,cam)
  return hours.map(hour=>shade(plan,visible,scene.lamps,cam,buf,casters,hour))
}

export async function preview(plan,catalogue,finishes,opts={}){
  const scene=await meshes(plan,catalogue,finishes)
  const hours=opts.strip?[5.5,9,13,17.5,21]:[opts.hour??plan.light.hour]
  return png([frame(scene,plan,opts,opts.strip?400:960,opts.strip?300:640,hours)],creditText(attribution(plan,catalogue,finishes)))
}

export async function comparison(plans,catalogue,finishes){
  const rows=[[],[]]
  for(const plan of plans){
    const scene=await meshes(plan,catalogue,finishes)
    for(const [j,view] of ['top','dollhouse'].entries()){
      rows[j].push(frame(scene,plan,{view},480,360,[j?plan.light.hour:12])[0])
    }
  }
  return png(rows,plans.map(p=>creditText(attribution(p,catalogue,finishes))).join('\n'))
}
