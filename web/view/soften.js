// Rounds the arrises of the shell for the cosy look. Only what is drawn changes: plans, checks and light keep the true walls.
// Every part is convex. An edge is rounded where nothing carries on past it, so seams between neighbours stay shut.
const size={wall:.042,floor:.02,slab:.03,trim:.006,door:.012,window:.014,rail:.014,stair:.014,beam:.012,column:.014}
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]
const unit=a=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l]}
const id=q=>q.map(v=>Math.round(v*1e4)).join()

export const rounded=p=>p.kind in size && p.name!=='ground'
function faces(p) {
  const out=[]
  let last=-1
  for (let i=0;i<p.indices.length;i+=3) {
    if (p.indices[i]!==last) out.push({first:last=p.indices[i],n:0})
    out.at(-1).n=p.indices[i+2]-last+1
  }
  for (const f of out) {
    const at=j=>[...p.positions.subarray(3*(f.first+j),3*(f.first+j)+3)]
    f.points=Array.from({length:f.n},(_,j)=>at(j))
    f.normal=[...p.normals.subarray(3*f.first,3*f.first+3)]
    f.reach=dot(f.normal,f.points[0])
    f.area=f.points.reduce((s,q,j)=>j>1?s+Math.hypot(...cross(sub(f.points[j-1],f.points[0]),sub(q,f.points[0]))):s,0)
    // How the finish lies on this face, so that it runs on over the edge
    const [a,b]=f.points,c=f.points.find((q,j)=>j>1 && Math.hypot(...cross(sub(b,a),sub(q,a)))>1e-7)
    const uv=j=>[p.uvs[2*(f.first+j)],p.uvs[2*(f.first+j)+1]]
    const ex=sub(b,a),ey=sub(c??b,a),g=[dot(ex,ex),dot(ex,ey),dot(ey,ey)],det=g[0]*g[2]-g[1]*g[1]||1
    const [ua,ub,uc]=[uv(0),uv(1),uv(c?f.points.indexOf(c):1)]
    f.uv=q=>{
      const d=sub(q,a),s=dot(d,ex),t=dot(d,ey),i=(s*g[2]-t*g[1])/det,j=(t*g[0]-s*g[1])/det
      return [0,1].map(k=>ua[k]+i*(ub[k]-ua[k])+j*(uc[k]-ua[k]))
    }
  }
  return out
}
// What stands against a part: a ceiling is lifted off in most views, so a wall below it still gets its rounded top
export function solids(parts) {
  const list=parts.filter(p=>p.kind!=='glass' && p.kind!=='ceiling' && p.kind!=='roof' && p.finish!=='cut').map(p=>{
    const f=faces(p),lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
    for (const {points} of f) for (const q of points) for (let k=0;k<3;k++) {lo[k]=Math.min(lo[k],q[k]);hi[k]=Math.max(hi[k],q[k])}
    return {p,f,lo,hi}
  })
  return self=>{
    const me=list.find(s=>s.p===self)
    if (!me) return ()=>false
    const near=list.filter(s=>s!==me && s.lo.every((v,k)=>v<me.hi[k]+.02 && s.hi[k]>me.lo[k]-.02))
    return q=>near.some(s=>q.every((v,k)=>v>s.lo[k]-1e-5 && v<s.hi[k]+1e-5) && s.f.every(f=>dot(f.normal,q)<f.reach+1e-5))
  }
}
export function soften(p,around) {
  const f=faces(p),edges=new Map(),corners=new Map()
  // The narrowest way through the part limits the radius
  let R=size[p.kind]
  for (const a of f) R=Math.min(R,.42*(a.reach-Math.min(...f.flatMap(b=>b.points.map(q=>dot(a.normal,q))))))
  if (!(R>.0008)) return
  for (const a of f) for (let j=0;j<a.n;j++) {
    const s=a.points[j],t=a.points[(j+1)%a.n],[x,y]=[id(s),id(t)],key=x<y?x+'|'+y:y+'|'+x
    if (!edges.has(key)) edges.set(key,{s,t,sides:[]})
    edges.get(key).sides.push([a,j])
    if (!corners.has(x)) corners.set(x,{at:s,faces:[]})
    corners.get(x).faces.push([a,j])
  }
  const wide=['wall','floor','slab'].includes(p.kind),solid=around(p)
  let any=false
  for (const e of edges.values()) {
    if (e.sides.length!==2) return
    const [[a],[b]]=e.sides,c=dot(a.normal,b.normal)
    e.seam=true
    if (Math.abs(c)<.02) {
      const eps=.004
      e.seam=[.12,.5,.88].some(t=>{
        const q=add(e.s,sub(e.t,e.s),t)
        return solid(add(add(q,a.normal,eps),b.normal,-eps)) || solid(add(add(q,b.normal,eps),a.normal,-eps))
      })
    } else if (wide && Math.abs(c+Math.SQRT1_2)<.03 && Math.abs(a.normal[1])<.1 && Math.abs(b.normal[1])<.1) {
      // Two walls mitred at an outside corner share one rounding between them
      const q=add(e.s,sub(e.t,e.s),.5)
      const m=solid(add(add(q,a.normal,.003),b.normal,-.012))?a:solid(add(add(q,b.normal,.003),a.normal,-.012))?b:null
      if (m) {
        e.mitre=m
        e.main=m===a?b:a
        e.seam=false
        e.normal=unit(add(e.main.normal,add(m.normal,e.main.normal,-dot(m.normal,e.main.normal)),-1))
      }
    }
    if (!e.seam) any=true
  }
  if (!any) return
  const edge=(a,j)=>{const x=id(a.points[j]),y=id(a.points[(j+1)%a.n]);return edges.get(x<y?x+'|'+y:y+'|'+x)}
  const tips=new Set([...edges.values()].filter(e=>e.mitre).map(e=>e.mitre))
  const open=new Set([...edges.values()].filter(e=>!e.seam && !e.mitre).flatMap(e=>e.sides.map(([a])=>a)))
  const inset=(a,e)=>{
    if (e.mitre) return a===e.mitre?R*(Math.SQRT2-1):R
    if (!e.seam) return R
    const b=e.sides.find(([b])=>b!==a)[0]
    return tips.has(a) && open.has(b) && Math.abs(b.normal[1])>.9?R:0
  }
  for (const a of f) {
    a.inner=a.points.map((q,j)=>{
      const lines=[(j+a.n-1)%a.n,j].map(i=>{
        const d=unit(sub(a.points[(i+1)%a.n],a.points[i])),into=cross(a.normal,d)
        return {into,at:dot(into,q)+inset(a,edge(a,i))}
      })
      const [g,h]=lines,c=dot(g.into,h.into),k=1-c*c
      if (k<1e-6) return add(q,g.into,g.at-dot(g.into,q))
      const x=g.at-dot(g.into,q),y=h.at-dot(h.into,q)
      return add(add(q,g.into,(x-c*y)/k),h.into,(y-c*x)/k)
    })
    // Winding of the source is outward; an inset that turned over means the part is too small for it
    for (let j=0;j<a.n;j++) if (dot(sub(a.inner[(j+1)%a.n],a.inner[j]),sub(a.points[(j+1)%a.n],a.points[j]))<=0) return
  }
  const positions=[],normals=[],uvs=[],from=[],indices=[]
  const top=f.find(a=>a.normal[1]>.99),bright=p.kind==='wall' && top && ([...edges.values()].find(e=>!e.seam && !e.mitre && e.sides.some(([a])=>a===top))?.sides.find(([a])=>a!==top)?.[0]??
    f.filter(a=>Math.abs(a.normal[1])<.1 && !solid(add(a.points.reduce((s,q)=>add(s,q,1/a.n),[0,0,0]),a.normal,.004))).sort((a,b)=>b.n-a.n)[0])
  // The light of a wall's cap is that of the wall below it, which has no patches of its own there
  function vertex(q,n,face,j) {
    const lit=bright && (face===top || face.cut)?bright:face
    let k=j
    if (lit!==face) k=lit.points.reduce((b,x,i)=>Math.hypot(...sub(x,q))<Math.hypot(...sub(lit.points[b],q))?i:b,0)
    // Neighbouring pieces must land on the very same point, or light shows through between them
    positions.push(...q.map(v=>Math.round(v*2e4)/2e4));normals.push(...n);uvs.push(...face.uv(q));from.push(lit.first+k)
    return positions.length/3-1
  }
  const tri=(a,b,c)=>{
    const [A,B,C]=[a,b,c].map(i=>positions.slice(3*i,3*i+3)),n=cross(sub(B,A),sub(C,A))
    if (Math.hypot(...n)<1e-12) return
    const m=normals.slice(3*a,3*a+3)
    dot(n,m)<0?indices.push(a,c,b):indices.push(a,b,c)
  }
  // Faces that stand against another wall show only when that wall is taken away: the cut through the house
  if (p.kind==='wall') for (const a of f) a.cut=a===top || Math.abs(a.normal[1])<.1 && solid(add(a.points.reduce((s,q)=>add(s,q,1/a.n),[0,0,0]),a.normal,.004)) && a.points.every((_,j)=>{const e=edge(a,j);return e.seam||e.mitre===a})
  let ends=[]
  for (const a of f) {
    const keep=indices.length
    const row=a.inner.map((q,j)=>vertex(q,a.normal,a,j))
    for (let j=2;j<a.n;j++) tri(row[0],row[j-1],row[j])
    if (a.cut) ends=ends.concat(indices.splice(keep))
  }
  const steps=R>.02?4:2
  const place=(e,at)=>e.sides.map(([a])=>[a,a.points.findIndex(q=>id(q)===id(at))])
  for (const e of edges.values()) {
    if (e.seam) {
      // Where only one side was drawn in, close the gap on the seam itself
      const [[a],[b]]=e.sides
      if (inset(a,e)===inset(b,e)) continue
    }
    const keep=indices.length
    const rims=[e.s,e.t].map(at=>{
      const [[a,i],[b,j]]=place(e,at),row=[]
      if (e.seam) return [vertex(a.inner[i],a.normal,a,i),vertex(b.inner[j],b.normal,a,i)]
      const [main,mi]=e.mitre?(a===e.main?[a,i]:[b,j]):[a,i],[side,si]=main===a?[b,j]:[a,i]
      const n1=main.normal,n2=e.mitre?e.normal:side.normal,O=add(main.inner[mi],n1,-R)
      for (let s=0;s<=steps;s++) {
        const t=s/steps,n=unit(add(n1.map(v=>v*(1-t)),n2,t))
        // One face lends its light to the whole strip: patches of two faces lie far apart in the atlas
        const face=e.mitre || main.area>=side.area?main:side
        row.push(vertex(add(O,n,R),n,face,face===main?mi:si))
      }
      return row
    })
    for (let s=1;s<rims[0].length;s++) {tri(rims[0][s-1],rims[0][s],rims[1][s]);tri(rims[0][s-1],rims[1][s],rims[1][s-1])}
    if (p.kind==='wall' && e.sides.some(([a])=>a===top)) ends=ends.concat(indices.splice(keep))
  }
  // Corners where three roundings meet are a piece of a ball
  for (const {at,faces:near} of corners.values()) {
    if (near.length!==3) continue
    const around=[...edges.values()].filter(e=>id(e.s)===id(at)||id(e.t)===id(at)),live=around.filter(e=>!e.seam)
    if (live.length<2) continue
    const tip=live.find(e=>e.mitre),main=tip?.main??live[0].sides.map(([a])=>a).filter(a=>live.length>2 || live[1].sides.some(([b])=>b===a)).sort((a,b)=>b.area-a.area)[0]
    if (!main) continue
    const i=main.points.findIndex(q=>id(q)===id(at)),O=add(main.inner[i],main.normal,-R)
    const others=near.filter(([a])=>a!==main).map(([a])=>a),up=tip && others.find(a=>a!==tip.mitre)
    const dirs=tip?[main.normal,tip.normal,up.normal]:[main.normal,others[0].normal,others[1].normal]
    if (!tip && live.length<3 && Math.abs(dot(dirs[1],dirs[2]))>.02) continue
    const grid=[]
    for (let a=0;a<=steps;a++) for (let b=0;b<=steps-a;b++) {
      const c=steps-a-b,n=unit([0,1,2].map(k=>dirs[0][k]*c+dirs[1][k]*a+dirs[2][k]*b))
      grid[a*(steps+1)+b]=vertex(add(O,n,R),n,main,i)
    }
    for (let a=0;a<steps;a++) for (let b=0;b<steps-a;b++) {
      const g=(x,y)=>grid[x*(steps+1)+y]
      tri(g(a,b),g(a+1,b),g(a,b+1))
      if (b<steps-a-1) tri(g(a+1,b),g(a+1,b+1),g(a,b+1))
    }
  }
  return {positions:new Float32Array(positions),normals:new Float32Array(normals),uvs:new Float32Array(uvs),indices:new Uint32Array(indices),ends:new Uint32Array(ends),from}
}
