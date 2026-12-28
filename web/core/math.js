export const EPS = 1e-6
export const add = ([x,z],[u,v],k=1) => [x+u*k,z+v*k]
export const sub = (a,b) => add(a,b,-1)
export const dot = ([x,z],[u,v]) => x*u+z*v
export const cross = ([x,z],[u,v]) => x*v-z*u
export const left = ([x,z]) => [-z,x]
export const len = v => Math.hypot(...v)
export const unit = v => v.map(x=>x/len(v))
export const front = yaw => [Math.sin(yaw*Math.PI/180),Math.cos(yaw*Math.PI/180)]
export const yawOf = ([x,z]) => Math.atan2(x,z)*180/Math.PI
export const right = ([x,z]) => [z,-x]
export const world = (p,f,x,z) => add(add(p,right(f),x),f,z)
export const xz = ([x,y,z]) => [x,z]
export const xyz = ([x,z],y) => [x,y,z]
export const round = n => Math.round(n*1e6)/1e6||0
export const clamp = (x,a,b) => Math.max(a,Math.min(b,x))
export const pairs = p => p.map((a,i)=>[a,p[(i+1)%p.length]])
export const area = p => pairs(p).reduce((s,[a,b])=>s+cross(a,b),0)/2
export const rect = (p,f,w,d) => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>world(p,f,u*w/2,v*d/2))
export const range = (p,axis) => {
  const values=p.map(q=>dot(q,axis))
  return [Math.min(...values),Math.max(...values)]
}
export function inside([x,z], poly) {
  let yes=false
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i], b=poly[j]
    if((a[1]>z)!==(b[1]>z) && x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]) yes=!yes
  }
  return yes
}
export function overlap(a,b) {
  let depth=Infinity
  for(const p of [a,b]) for(let i=0;i<p.length;i++){
    const q=p[i],r=p[(i+1)%p.length],x=q[1]-r[1],z=r[0]-q[0],l=x*x+z*z
    if(l<EPS*EPS) continue
    let lo=Infinity,hi=-Infinity,u=Infinity,v=-Infinity
    for(const t of a){
      const d=t[0]*x+t[1]*z
      lo=Math.min(lo,d);hi=Math.max(hi,d)
    }
    for(const t of b){
      const d=t[0]*x+t[1]*z
      u=Math.min(u,d);v=Math.max(v,d)
    }
    const gap=Math.min(hi-u,v-lo)
    if(gap<=0) return gap/Math.sqrt(l)
    depth=Math.min(depth,gap/Math.sqrt(l))
  }
  return depth
}
export function clip(poly, a, b, sign=1) {
  const result=[], v=sub(b,a)
  for(const [p,q] of pairs(poly)){
    const u=cross(v,sub(p,a))*sign, w=cross(v,sub(q,a))*sign
    if(u>=-EPS) result.push(p)
    if((u>EPS&&w< -EPS)||(u< -EPS&&w>EPS)) result.push(add(p,sub(q,p),u/(u-w)))
  }
  return result
}
export function subtract(poly,hole){
  const pieces=[]
  for(const [a,b] of pairs(hole)){
    const outside=clip(poly,a,b,-1)
    if(Math.abs(area(outside))>EPS) pieces.push(outside)
    poly=clip(poly,a,b)
    if(!poly.length) break
  }
  return pieces
}
export function grid(xs,zs,pick){
  const sorted=a=>[...new Set(a.map(round))].sort((u,v)=>u-v)
  xs=sorted(xs); zs=sorted(zs)
  const runs=[]
  for(let j=1;j<zs.length;j++){
    let prev
    for(let i=1;i<xs.length;i++){
      const key=pick([(xs[i-1]+xs[i])/2,(zs[j-1]+zs[j])/2])
      if(key && prev?.key===key) prev.x1=xs[i]
      else if(key) runs.push(prev={key,x:xs[i-1],x1:xs[i],z:zs[j-1],z1:zs[j]})
      else prev=null
    }
  }
  const merged=[]
  for(const r of runs){
    const last=merged.find(t=>t.key===r.key&&t.x===r.x&&t.x1===r.x1&&t.z1===r.z)
    if(last) last.z1=r.z1
    else merged.push(r)
  }
  return merged.map(({key,x,x1,z,z1})=>({key,poly:[[x,z],[x1,z],[x1,z1],[x,z1]]}))
}
