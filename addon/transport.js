import {geometry,trace} from './geometry.js'

const bins=16
const skyIndex=(x,y,z)=>(x<0?1:0)+(z<0?2:0)+4*Math.min(3,Math.floor(y*4))
const GOLDEN=2.399963229728653

// Cosine-weighted sunflower strata, rotated independently per patch.
function measure(t,samples) {
  const {count,p,n}=t
  const offsets=t.offsets=new Uint32Array(count+1)
  const indices=new Uint32Array(count*samples),weights=new Float32Array(count*samples)
  const hits=new Uint32Array(samples),freq=new Uint32Array(count)
  const sky=t.sky=new Float32Array(count*bins),open=new Float32Array(count)
  let end=0
  for(let i=0;i<count;i++) {
    const k=i*3,x=n[k],y=n[k+1],z=n[k+2],sign=z<0?-1:1
    const f=-1/(sign+z),q=x*y*f
    let used=0,buried=0
    for(let j=0;j<samples;j++) {
      const u=(j+.5)/samples,h=Math.sqrt(1-u),r=Math.sqrt(u),angle=j*GOLDEN+i*.7548776662466927*2*Math.PI
      const a=r*Math.cos(angle),b=r*Math.sin(angle)
      const dx=x*h+a*(1+sign*x*x*f)+b*q,dy=y*h+a*sign*q+b*(sign+y*y*f),dz=z*h-a*sign*x-b*y
      const id=trace(t,p[k],p[k+1],p[k+2],dx,dy,dz)
      if(id>=0) {
        if(!freq[id]++) hits[used++]=id
      } else if(id===-1&&dy>0) sky[bins*i+skyIndex(dx,dy,dz)]+=1/samples
      if(id===-2||t.distance<.08) buried++
    }
    open[i]=1-buried/samples
    for(let j=0;j<used;j++) {
      const id=hits[j]
      indices[end]=id
      weights[end++]=freq[id]/samples
      freq[id]=0
    }
    offsets[i+1]=end
  }
  t.indices=indices.slice(0,end)
  t.weights=weights.slice(0,end)
  return open
}

function measureProbes(t,{min,max,resolution:[nx,ny,nz]},rays) {
  const count=t.probes=nx*ny*nz
  t.rays=rays
  t.hit=new Int32Array(count*rays)
  t.directions=new Float32Array(count*rays*3)
  for(let i=0;i<count;i++) {
    const [x,y,z]=[i%nx,Math.floor(i/nx)%ny,Math.floor(i/(nx*ny))].map((v,k)=>
      min[k]+(v+.5)*(max[k]-min[k])/[nx,ny,nz][k])
    for(let j=0;j<rays;j++) {
      const dy=2*(j+.5)/rays-1,r=Math.sqrt(1-dy*dy),a=(i+j)*GOLDEN
      const dx=r*Math.cos(a),dz=r*Math.sin(a),k=i*rays+j
      const id=trace(t,x,y,z,dx,dy,dz)
      t.hit[k]=id>=0?id:id===-1&&dy>0?~skyIndex(dx,dy,dz):-100
      t.directions.set([dx,dy,dz],3*k)
    }
  }
}

function measureLamp(t,[x,y,z]) {
  const {count,p,n}=t,factor=new Float32Array(count)
  for(let i=0;i<count;i++) {
    const k=i*3,dx=x-p[k],dy=y-p[k+1],dz=z-p[k+2]
    const cos=dx*n[k]+dy*n[k+1]+dz*n[k+2],d2=dx*dx+dy*dy+dz*dz
    if(cos>0&&trace(t,p[k],p[k+1],p[k+2],dx,dy,dz,.99999,true)===-1)
      factor[i]=cos/(Math.sqrt(d2)*Math.max(.08,d2))
  }
  return factor
}

// Suppress buried samples before the hardware filter mixes them into exposed edges.
function resolve(t,open,charts) {
  const {size,lookup}=t,out=lookup.slice()
  for(const {x,y,width,height} of charts) for(let j=y;j<y+height;j++) for(let i=x;i<x+width;i++) {
    const k=j*size+i,id=lookup[k]
    if(id<0||open[id]>.35) continue
    for(const d of [-1,1,-size,size]) {
      if(open[lookup[k+d]]>.75) {out[k]=lookup[k+d];break}
    }
  }
  t.lookup=out
}

/** Build the static transfer. Inputs and outputs contain only structured-cloneable data. */
export function prepare(input) {
  const t=geometry(input)
  const count=t.count=t.patches.length
  const buffer=()=>new Float32Array(count*3)
  t.p=buffer(); t.n=buffer(); t.albedo=buffer()
  t.source=buffer(); t.direct=buffer(); t.exit=buffer(); t.total=buffer()
  for(const [i,{p,n,color}] of t.patches.entries()) {
    for(let k=0;k<3;k++) {
      t.p[i*3+k]=p[k]+n[k]*.0003
      t.n[i*3+k]=n[k]
      t.albedo[i*3+k]=Math.min(.95,Math.max(0,color[k]))
    }
  }
  delete t.patches
  const open=measure(t,input.samples)
  t.lamps=input.lamps.map(at=>measureLamp(t,at))
  measureProbes(t,input.grid,input.probeRays)
  resolve(t,open,input.charts)
  return t
}

// Integrate radiance times pi into RGB constant, X, Y and Z irradiance terms.
function gather(t,sky) {
  const {exit,hit,directions:d,rays}=t,sh=new Float32Array(t.probes*12)
  for(let i=0;i<t.probes;i++) for(let j=i*rays;j<(i+1)*rays;j++) {
    const id=hit[j]
    if(id===-100) continue
    const values=id<0?sky:exit,k=3*(id<0?~id:id)
    for(let h=0;h<3;h++) {
      const w=values[k+h]/rays,a=i*12+h
      sh[a]+=w;sh[a+3]+=w*2*d[3*j];sh[a+6]+=w*2*d[3*j+1];sh[a+9]+=w*2*d[3*j+2]
    }
  }
  return sh
}

/** Reuse visibility and five diffuse bounces. Direct sun and points stay live. */
export function relight(t,{sun,sky,lamps}) {
  const {count,p,n,source,direct,exit,total,albedo,offsets,indices,weights}=t
  source.fill(0)
  for(let i=0;i<count;i++) {
    const k=3*i
    for(let j=0;j<bins;j++) {
      const w=t.sky[i*bins+j]
      if(w) for(let h=0;h<3;h++) source[k+h]+=w*sky[j*3+h]
    }
    let beam=0
    if(sun) {
      const [x,y,z]=sun.dir
      const cos=x*n[k]+y*n[k+1]+z*n[k+2]
      if(cos>0&&trace(t,p[k],p[k+1],p[k+2],x,y,z,Infinity,true)===-1) beam=cos
    }
    for(let h=0;h<3;h++) {
      let value=beam?beam*sun.rgb[h]:0
      for(let j=0;j<lamps.length;j++) value+=t.lamps[j][i]*lamps[j][h]
      direct[k+h]=value
      source[k+h]+=value
    }
  }
  total.set(source)
  for(let pass=0;pass<5;pass++) {
    for(let j=0;j<exit.length;j++) exit[j]=total[j]*albedo[j]
    for(let i=0;i<count;i++) {
      let r=0,g=0,b=0
      for(let j=offsets[i];j<offsets[i+1];j++) {
        const a=indices[j]*3,w=weights[j]
        r+=exit[a]*w;g+=exit[a+1]*w;b+=exit[a+2]*w
      }
      const k=i*3
      total[k]=source[k]+r;total[k+1]=source[k+1]+g;total[k+2]=source[k+2]+b
    }
  }
  const rgb=new Float32Array(t.lookup.length*3)
  for(let i=0;i<t.lookup.length;i++) {
    const k=3*t.lookup[i]
    if(k>=0) for(let h=0;h<3;h++) rgb[i*3+h]=Math.max(0,total[k+h]-direct[k+h])
  }
  return {rgb,sh:gather(t,sky)}
}

export function stats(t) {
  const bytes=[...Object.values(t),...t.lamps].reduce((sum,a)=>sum+(a.byteLength??0),0)
  return {patches:t.count,links:t.indices.length,transferBytes:bytes}
}
