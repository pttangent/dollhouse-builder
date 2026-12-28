import {trace} from './bvh.js'

export const glass=[.82,.9,.93]
export const bins=16
const TAU=2*Math.PI
const fract=x=>x-Math.floor(x)

// Equal projected area sunflower strata. A per-patch rotation breaks up bands.
function disc(n,sphere=false) {
  const rays=new Float32Array(3*n)
  for(let i=0;i<n;i++) {
    const t=(i+.5)/n, z=sphere?2*t-1:Math.sqrt(1-t)
    const r=Math.sqrt(1-z*z), a=i*2.399963229728653
    rays.set([Math.cos(a)*r,Math.sin(a)*r,z],3*i)
  }
  return rays
}

// A segment only changes if the new or old box crosses it.
function crosses(b,x,y,z,dx,dy,dz,distance) {
  const rx=1/(dx||1e-25),ry=1/(dy||1e-25),rz=1/(dz||1e-25)
  const ax=(b.min[0]-x)*rx,bx=(b.max[0]-x)*rx
  const ay=(b.min[1]-y)*ry,by=(b.max[1]-y)*ry
  const az=(b.min[2]-z)*rz,bz=(b.max[2]-z)*rz
  return Math.max(0,Math.min(ax,bx),Math.min(ay,by),Math.min(az,bz))<=
    Math.min(distance+.001,Math.max(ax,bx),Math.max(ay,by),Math.max(az,bz))
}

function skyBin(dx,dy,dz) {
  return (dx<0?1:0)+(dz<0?2:0)+4*Math.min(3,Math.floor(dy*4))
}

export function measure(t,progress,move) {
  const {count,faces,tree,faceOf,centres,sky,ao,probes,samples}=t
  const full=disc(samples), few=disc(Math.max(12,samples>>2)), mid=disc(samples>>1)
  const offsets=t.matrix.offsets, weights=t.matrix.weights, indices=t.matrix.indices
  const touched=new Uint32Array(samples), acc=new Float32Array(count*2)
  let cursor=0, changed=0
  const oldOffsets=move?offsets.slice():null
  const dirty=move?new Uint8Array(count):null
  // Reuse unaffected rows even when an earlier row changes length.
  const oldIndices=move?indices.slice(0,offsets[count]):null
  const oldWeights=move?weights.slice(0,offsets[count]):null
  for(let i=0;i<count;i++) {
    const f=faces[faceOf[i]],{u,v,n}=f
    const x=centres[3*i],y=centres[3*i+1],z=centres[3*i+2]
    const angle=TAU*fract((i+1)*.7548776662466927), c=Math.cos(angle),s=Math.sin(angle)
    const area=f.area/(f.nx*f.ny)
    const rays=area<.035?few:area<.12||f.coarse?mid:full
    const num=rays.length/3
    offsets[i]=cursor
    let renew=!move||f.owner===move.owner
    if(!renew) {
      for(let j=0;j<num;j++) {
        const a=c*rays[3*j]-s*rays[3*j+1],b=s*rays[3*j]+c*rays[3*j+1],d=rays[3*j+2]
        const dx=u[0]*a+v[0]*b+n[0]*d,dy=u[1]*a+v[1]*b+n[1]*d,dz=u[2]*a+v[2]*b+n[2]*d
        const lim=t.lengths[i*samples+j]
        if(crosses(move.before,x,y,z,dx,dy,dz,lim)||crosses(move.after,x,y,z,dx,dy,dz,lim)){renew=true;break}
      }
      if(!renew) {
        for(let k=oldOffsets[i];k<oldOffsets[i+1];k++) {
          indices[cursor]=oldIndices[k];weights[cursor++]=oldWeights[k]
        }
        continue
      }
    }
    if(move) {
      dirty[i]=1
      sky.fill(0,i*bins*3,(i+1)*bins*3)
    }
    changed++
    let hits=0, obscured=0, buried=0
    for(let j=0;j<num;j++) {
      const a=c*rays[3*j]-s*rays[3*j+1],b=s*rays[3*j]+c*rays[3*j+1],d=rays[3*j+2]
      const dx=u[0]*a+v[0]*b+n[0]*d,dy=u[1]*a+v[1]*b+n[1]*d,dz=u[2]*a+v[2]*b+n[2]*d
      const id=trace(tree,x,y,z,dx,dy,dz,1e6,false,f.index)
      t.lengths[i*samples+j]=tree.distance
      if(tree.distance<.32) obscured+=1-tree.distance/.32
      if(id>=0) {
        if(tree.distance<1.1 && faces[faceOf[id]].owner>0) buried++
        const key=2*id+(tree.panes?1:0)
        if(!acc[key]) touched[hits++]=key
        acc[key]++
      } else if(id!==-1) buried++   // it lies inside a thing, such as the wall behind a picture
      else if(dy>0) {
        const k=3*(bins*i+skyBin(dx,dy,dz))
        for(let h=0;h<3;h++) sky[k+h]+=(tree.panes?glass[h]**tree.panes:1)/num
      }
    }
    ao[i]=1-obscured/num
    t.open[i]=1-buried/num
    for(let j=0;j<hits;j++) {
      const key=touched[j]
      indices[cursor]=key
      weights[cursor++]=acc[key]/num
      acc[key]=0
    }
    if(progress && !(i%256)) progress(.08+.72*i/count)
  }
  offsets[count]=cursor
  t.renewed=changed
  measureProbes(t,move)
  progress?.(.9)
  for(const lamp of t.lamps) measureLamp(t,lamp,move,dirty)
  t.transfer=focus(t,move,dirty)
  progress?.(1)
}

function measureProbes(t,move) {
  const {probes:p,probeRays:num,tree}=t
  const sphere=disc(num,true)
  for(let i=0;i<p.count;i++) {
    if(!p.tags[i]) continue
    const x=p.positions[i*3],y=p.positions[i*3+1],z=p.positions[i*3+2]
    const angle=i*2.399963229728653, c=Math.cos(angle),s=Math.sin(angle)
    let owner=-1
    for(const r of t.items) {
      const {min,max}=r.box
      if(x>min[0]&&y>min[1]&&z>min[2]&&x<max[0]&&y<max[1]&&z<max[2]) {owner=r.owner;break}
    }
    for(let j=0;j<num;j++) {
      const k=i*num+j, dx=c*sphere[j*3]-s*sphere[j*3+1],dy=sphere[j*3+2],dz=s*sphere[j*3]+c*sphere[j*3+1]
      if(move && !crosses(move.before,x,y,z,dx,dy,dz,t.probeLength[k]) &&
         !crosses(move.after,x,y,z,dx,dy,dz,t.probeLength[k])) continue
      const id=trace(tree,x,y,z,dx,dy,dz,1e6,false,-1,owner)
      t.probeLength[k]=tree.distance
      t.probeIndex[k]=id===-1&&dy>0?-1-skyBin(dx,dy,dz):id>=0?id:-100
      t.probeTint[k]=tree.panes
      t.probeDir[3*k]=dx;t.probeDir[3*k+1]=dy;t.probeDir[3*k+2]=dz
    }
  }
}

function measureLamp(t,lamp,move,dirty) {
  const {tree,centres,faces,faceOf,count}=t
  const [a,b,c]=lamp.at
  for(let i=0;i<count;i++) {
    const x=centres[i*3],y=centres[i*3+1],z=centres[i*3+2]
    const dx=a-x,dy=b-y,dz=c-z
    const f=faces[faceOf[i]],n=f.n
    const cosine=n[0]*dx+n[1]*dy+n[2]*dz, d2=dx*dx+dy*dy+dz*dz
    const near=d2<4*f.area/(f.nx*f.ny)
    if(move&&!near&&move.owner!==lamp.owner&&!dirty[i]&&!crosses(move.before,x,y,z,dx,dy,dz,1)&&!crosses(move.after,x,y,z,dx,dy,dz,1)) continue
    lamp.factor[i]=0
    if(cosine<=0||f.owner===lamp.owner) continue
    // The inverse-square term changes rapidly across a nearby patch.
    if(near) {
      let sum=0,panes=0
      for(let j=0;j<9;j++) {
        const u=(j%3-1)*f.w/(3*f.nx),v=(Math.floor(j/3)-1)*f.h/(3*f.ny)
        const rx=dx+f.u[0]*u+f.v[0]*v,ry=dy+f.u[1]*u+f.v[1]*v,rz=dz+f.u[2]*u+f.v[2]*v
        if(trace(tree,a-rx,b-ry,c-rz,rx,ry,rz,.99999,true,f.index,lamp.owner)!==-1) continue
        const d=rx*rx+ry*ry+rz*rz
        sum+=cosine/(Math.sqrt(d)*Math.max(.08,d))
        panes+=tree.panes
      }
      lamp.factor[i]=sum/9
      lamp.tint[i]=panes
      continue
    }
    if(trace(tree,x,y,z,dx,dy,dz,.99999,true,f.index,lamp.owner)!==-1) continue
    lamp.factor[i]=cosine/(Math.sqrt(d2)*Math.max(.08,d2))
    lamp.tint[i]=tree.panes
  }
}

// A distant, brightly lit patch may cover a fraction of one cosine stratum.
// Integrate its projected area directly, testing the segment through any occluders.
function focus(t,move,dirty) {
  const {centres:p,faces,faceOf,count,tree,matrix}=t
  const power=new Float32Array(count),bright=new Set()
  for(const l of t.lamps) for(let i=0;i<count;i++) {
    const f=faces[faceOf[i]]
    if(!l.factor[i]||f.poly) continue
    power[i]=Math.max(power[i],l.factor[i]*f.area/(f.nx*f.ny))
    if(power[i]>.32) bright.add(i)
  }
  if(!bright.size) {t.targets=null;return matrix}
  const targets=[...bright].sort((a,b)=>power[b]-power[a]).slice(0,24),mask=new Uint8Array(count)
  const signature=targets.map(j=>power[j]>.55?j+1:-j-1).join()
  const reuse=move && t.targets===signature && targets.every(j=>faces[faceOf[j]].owner!==move.owner)
  t.targets=signature
  // A segment to any sub-sample fits inside this widened centre segment.
  let before,after
  if(reuse) {
    const radius=Math.max(...targets.map(j=>{
      const f=faces[faceOf[j]]
      return .25*Math.hypot(f.w/f.nx,f.h/f.ny)
    }))
    const expand=b=>({min:b.min.map(v=>v-radius),max:b.max.map(v=>v+radius)})
    before=expand(move.before);after=expand(move.after)
  }
  const offsets=new Uint32Array(count+1)
  const capacity=matrix.offsets[count]+2*targets.length*count
  const indices=new Uint32Array(capacity),weights=new Float32Array(capacity)
  let end=0
  for(let i=0;i<count;i++) {
    const f=faces[faceOf[i]],n=f.n
    const x=p[3*i],y=p[3*i+1],z=p[3*i+2]
    if(reuse && !dirty[i] && !targets.some(j=>{
      const dx=p[3*j]-x,dy=p[3*j+1]-y,dz=p[3*j+2]-z
      return crosses(before,x,y,z,dx,dy,dz,1)||crosses(after,x,y,z,dx,dy,dz,1)
    })) {
      const prev=t.transfer
      for(let k=prev.offsets[i];k<prev.offsets[i+1];k++) {
        indices[end]=prev.indices[k];weights[end++]=prev.weights[k]
      }
      offsets[i+1]=end
      continue
    }
    for(const j of targets) {
      const q=faces[faceOf[j]],m=q.n, area=q.area/(q.nx*q.ny)
      const dx=p[3*j]-x,dy=p[3*j+1]-y,dz=p[3*j+2]-z
      const d2=dx*dx+dy*dy+dz*dz
      mask[j]=d2>area*4
      if(!mask[j]) continue
      const a=dx*n[0]+dy*n[1]+dz*n[2],b=-(dx*m[0]+dy*m[1]+dz*m[2])
      if(a<=0||b<=0) continue
      let clear=0,tinted=0
      const samples=power[j]>.55?4:1
      for(let k=0;k<samples;k++) {
        const u=samples===1?0:(k&1?.25:-.25)*q.w/q.nx,v=samples===1?0:(k>1?.25:-.25)*q.h/q.ny
        const rx=dx+u*q.u[0]+v*q.v[0],ry=dy+u*q.u[1]+v*q.v[1],rz=dz+u*q.u[2]+v*q.v[2]
        if(trace(tree,x,y,z,rx,ry,rz,.99999,true,f.index)!==-1) continue
        const d=rx*rx+ry*ry+rz*rz
        const w=Math.max(0,rx*n[0]+ry*n[1]+rz*n[2])*b*area/(samples*Math.PI*d*d)
        if(tree.panes) tinted+=w
        else clear+=w
      }
      if(clear) {indices[end]=2*j;weights[end++]=clear}
      if(tinted) {indices[end]=2*j+1;weights[end++]=tinted}
    }
    for(let k=matrix.offsets[i];k<matrix.offsets[i+1];k++) {
      const id=matrix.indices[k]
      if(mask[id>>1]) continue
      indices[end]=id
      weights[end++]=matrix.weights[k]
    }
    offsets[i+1]=end
  }
  return {offsets,indices,weights}
}
