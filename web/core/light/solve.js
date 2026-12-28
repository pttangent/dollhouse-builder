import {beamGrid,project,visible} from './beam.js'
import {bins,glass} from './transfer.js'
import {rgb} from './geometry.js'

export function workspace(t) {
  const buffer=()=>new Float32Array(3*t.count)
  t.grid=beamGrid(t)
  t.skyRGB=new Float32Array(3*bins)
  t.source=buffer(); t.live=buffer(); t.exit=buffer()
  t.result={patches:buffer(),total:buffer(),probes:t.probes,ao:t.ao}
}

// Direct irradiance remains in the transport equation even for a live shadow map.
function beam(t,sun) {
  if(!(sun?.strength>0)) return
  project(t,sun.dir)
  const {faces,centres,source,live}=t
  const d=sun.dir,dx=d[0],dy=d[1],dz=d[2],colour=sun.colour??sun.color
  const r=rgb(colour,0),g=rgb(colour,1),b=rgb(colour,2)
  for(let j=0;j<faces.length;j++) {
    const f=faces[j],n=f.n,u=f.u,v=f.v
    const cos=n[0]*dx+n[1]*dy+n[2]*dz
    if(cos<=0) continue
    const du=f.w/f.nx,dv=f.h/f.ny
    const strength=sun.strength*cos/4
    for(let i=3*f.start;i<3*f.end;i+=3) {
      let plain=0, tint=0
      for(let k=0;k<4;k++) {
        const a=((k&1)?.25:-.25)*du,c=(k>1?.25:-.25)*dv
        const x=centres[i]+a*u[0]+c*v[0],y=centres[i+1]+a*u[1]+c*v[1],z=centres[i+2]+a*u[2]+c*v[2]
        const panes=visible(t,x,y,z,j)
        if(panes>=0) {
          if(panes) tint++
          else plain++
        }
      }
      live[i]=strength*r*(plain+glass[0]*tint)
      live[i+1]=strength*g*(plain+glass[1]*tint)
      live[i+2]=strength*b*(plain+glass[2]*tint)
      source[i]+=live[i];source[i+1]+=live[i+1];source[i+2]+=live[i+2]
    }
  }
}

function illumination(t,sky,fill) {
  const {skyRGB,source,sky:visibility,ao}=t
  for(let j=0;j<bins;j++) for(let k=0;k<3;k++) {
    const altitude=((j>>2)+.5)/4
    skyRGB[j*3+k]=sky?.bins?.[j*3+k]??((sky?.strength??0)*
      (rgb(sky?.horizon,k)*(1-altitude)+rgb(sky?.zenith,k)*altitude))
  }
  const level=fill??(.002+.26*Math.min(1,(sky?.strength??0)**2))
  for(let i=0;i<t.count;i++) {
    const a=i*3
    let r=0,g=0,b=0
    for(let j=0;j<3*bins;j+=3) {
      const k=a*bins+j
      r+=visibility[k]*skyRGB[j]
      g+=visibility[k+1]*skyRGB[j+1]
      b+=visibility[k+2]*skyRGB[j+2]
    }
    source[a]=r+ao[i]*rgb(level,0)
    source[a+1]=g+ao[i]*rgb(level,1)
    source[a+2]=b+ao[i]*rgb(level,2)
  }
}

function lamps(t,states) {
  const {source,live}=t
  for(let j=0;j<t.lamps.length;j++) {
    const l=t.lamps[j]
    const state=Array.isArray(states)?states[j]:states?.[l.key]
    const level=typeof state==='number'?state:(state?.on??l.on)!==false?(state?.level??1):0
    if(!level) continue
    const color=state?.colour??state?.color??l.color
    const strength=(state?.lumens??l.lumens)/135*level
    const r=rgb(color,0)*strength,g=rgb(color,1)*strength,b=rgb(color,2)*strength
    for(let i=0;i<t.count;i++) {
      const f=l.factor[i]
      if(!f) continue
      const a=3*i,tint=l.tint[i]
      const x=r*f*(tint?glass[0]:1),y=g*f*(tint?glass[1]:1),z=b*f*(tint?glass[2]:1)
      source[a]+=x;source[a+1]+=y;source[a+2]+=z
      if(state?.live??l.live){live[a]+=x;live[a+1]+=y;live[a+2]+=z}
    }
  }
}

function bounce(t) {
  const {source,exit,albedo,live,result:{total,patches},transfer:{offsets,indices,weights}}=t
  total.set(source)
  for(let pass=0;pass<5;pass++) {
    for(let j=0;j<exit.length;j++) exit[j]=total[j]*albedo[j]
    for(let i=0;i<t.count;i++) {
      const k=3*i
      let r=source[k],g=source[k+1],b=source[k+2]
      for(let j=offsets[i];j<offsets[i+1];j++) {
        const id=indices[j],a=3*(id>>1),w=weights[j]
        if(id&1) {
          r+=exit[a]*w*glass[0];g+=exit[a+1]*w*glass[1];b+=exit[a+2]*w*glass[2]
        } else {
          r+=exit[a]*w;g+=exit[a+1]*w;b+=exit[a+2]*w
        }
      }
      total[k]=r;total[k+1]=g;total[k+2]=b
    }
  }
  for(let j=0;j<exit.length;j++) patches[j]=Math.max(0,total[j]-live[j])
}

// Cosine convolution of radiance / pi: constant plus twice its first moment.
function gather(t,fill) {
  const {probes:p,probeIndex:index,probeDir:dir,probeTint:tint,probeRays:num,exit,skyRGB}=t
  const sh=p.sh
  sh.fill(0)
  for(let i=0;i<p.count;i++) {
    if(!p.tags[i]) continue
    const a=i*12
    for(let j=i*num;j<(i+1)*num;j++) {
      const id=index[j]
      if(id===-100) continue
      const values=id<0?skyRGB:exit,k=id<0?3*(-1-id):3*id
      const x=2*dir[3*j],y=2*dir[3*j+1],z=2*dir[3*j+2]
      for(let h=0;h<3;h++) {
        const w=values[k+h]*(tint[j]?glass[h]:1)/num
        sh[a+h]+=w;sh[a+3+h]+=w*x;sh[a+6+h]+=w*y;sh[a+9+h]+=w*z
      }
    }
    for(let h=0;h<3;h++) sh[a+h]+=rgb(fill,h)
  }
}

export function relight(t,light) {
  const sky=light.sky??light.sun?.sky
  const fill=light.fill??(.002+.26*Math.min(1,(sky?.strength??0)**2))
  t.live.fill(0)
  illumination(t,sky,fill)
  beam(t,light.sun)
  lamps(t,light.lamps)
  bounce(t)
  gather(t,fill)
  return t.result
}
