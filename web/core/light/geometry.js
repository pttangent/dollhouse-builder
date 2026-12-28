import {inside} from '../math.js'

// Linear RGB in the solver. Hex strings use the catalogue's sRGB convention.
export function rgb(c, channel) {
  if (typeof c === 'number') return c
  if (typeof c !== 'string') return c?.[channel] ?? 1
  const x = (parseInt(c.slice(1), 16) >> (16 - channel * 8) & 255) / 255
  return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4
}

const defaults = {floor:.32, ceiling:.68, door:.38, ground:.22, item:.32, wall:.53, slab:.35}
export function paint(t, f, mean, tint) {
  for (let k=0;k<3;k++) {
    const a = rgb(mean ?? defaults[f.kind] ?? .46,k) * rgb(tint,k)
    for (let i=f.start;i<f.end;i++) t.albedo[3*i+k] = Math.max(0,Math.min(.95,a))
  }
}

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const rounded=p=>p.map(x=>Math.round(x*10000)).join(',')
const length=v=>Math.hypot(...v)
const normal=v=>v.map(x=>x/length(v))
const range=a=>[Math.min(...a),Math.max(...a)]
export const point=(f,s,t)=>f.o.map((x,i)=>x+s*f.u[i]+t*f.v[i])

function face(meta,points,n) {
  const u = Math.abs(n[1])>.99999 ? [1,0,0] : normal([n[2],0,-n[0]])
  const v = cross(n,u)
  const d=dot(n,points[0])
  const [x,x1]=range(points.map(p=>dot(p,u))), [y,y1]=range(points.map(p=>dot(p,v)))
  const w=x1-x, h=y1-y
  const o=n.map((a,i)=>a*d+u[i]*x+v[i]*y)
  const poly=points.map(p=>[dot(p,u)-x,dot(p,v)-y])
  let area=0
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) area+=poly[j][0]*poly[i][1]-poly[j][1]*poly[i][0]
  if(area<0) poly.reverse()
  const rect=Math.abs(Math.abs(area)*.5-w*h)<1e-5*w*h+1e-8
  return {...meta,n,u,v,o,x,y,w,h,d,poly:rect?null:poly,points,area:Math.abs(area)*.5}
}

// CORE emits independent convex fans, including the ends of every sealed solid.
function facets(part,index) {
  const {positions:p,indices:a,normals,kind,room,finish,space=room}=part
  const facets=[]
  for(let i=0;i<a.length;) {
    const start=a[i], ids=[start,a[i+1],a[i+2]]
    i+=3
    while(i<a.length && a[i]===start && a[i+1]===ids.at(-1)) {ids.push(a[i+2]);i+=3}
    const ps=ids.map(j=>[p[3*j],p[3*j+1],p[3*j+2]])
    const n=normal(Array.from(normals.subarray(3*start,3*start+3)))
    facets.push(face({part:index,ids,kind,room,space,finish},ps,n))
  }
  return facets
}

export function shellFaces(parts) {
  const faces=[], unused=[], seen=new Map()
  for(const [i,part] of parts.entries()) {
    const {kind,name,finish}=part
    const list=facets(part,i)
    const small=kind==='trim'||kind==='rail'||/-(panel|hinge|lever|rose|spindle|pull|mount)-\d+$/.test(name)
    let pane
    if(kind==='glass') pane=list.reduce((a,b)=>a.area>b.area?a:b)
    for(const f of list) {
      if((pane && f!==pane)||small||f.area<.003||Math.min(f.w,f.h)<.008||
         (kind==='ground' && f.n[1]<.9) || (kind==='wall' && finish==='cut' && f.n[1]<.9)) {
        unused.push(f)
        continue
      }
      // No rays should start on a centreline, or between two slab layers.
      const key=f.points.map(rounded).sort().join('/')
      const twin=seen.get(key)
      if(twin && dot(twin.n,f.n)<-.9999) {
        twin.internal=true
        unused.push(f,twin)
        continue
      }
      seen.set(key,f)
      faces.push(f)
    }
  }
  return {faces:faces.filter(f=>!f.internal),unused}
}

export function itemFaces(r,asset,item) {
  const {foot,box,id}=r, [a,b,,d]=foot
  const X=normal([b[0]-a[0],0,b[1]-a[1]]), Z=normal([d[0]-a[0],0,d[1]-a[1]])
  const w=Math.hypot(b[0]-a[0],b[1]-a[1]), l=Math.hypot(d[0]-a[0],d[1]-a[1])
  const h=box.max[1]-box.min[1], fs=[]
  const center=[(box.max[0]+box.min[0])/2,box.min[1],(box.max[2]+box.min[2])/2]
  function solid(x,z,low,high,width,depth) {
    const axes=[X,[0,1,0],Z], ext=[width/2,(high-low)/2,depth/2]
    if(Math.min(...ext)<1e-5) return
    const mid=center.map((c,i)=>c+x*X[i]+z*Z[i]+(i===1?(low+high)/2:0))
    for(let i=0;i<3;i++) for(const s of [-1,1]) {
      const j=(i+1)%3,k=(i+2)%3
      const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
        mid.map((c,q)=>c+s*ext[i]*axes[i][q]+u*ext[j]*axes[j][q]+v*ext[k]*axes[k][q]))
      const f=face({item:id,kind:'item',room:item?.room,finish:r.asset,part:-1},pts,axes[i].map(x=>s*x))
      // A horizontal face's grid follows the box even when the table is rotated.
      if(i===1) Object.assign(f,{u:X,v:Z,o:pts[0],w:width,h:depth,poly:null})
      fs.push(f)
    }
  }
  const top=asset?.tops?.[0]
  if(asset?.solid) for(const [x0,x1,y0,y1,z0,z1] of asset.solid) solid(((x0+x1)/2-.5)*w,((z0+z1)/2-.5)*l,y0*h,y1*h,(x1-x0)*w,(z1-z0)*l)
  else if(top && /table|desk/i.test([asset.category,asset.en,asset.id].join(' ')) && top.y>.25) {
    const y=top.y-.055
    solid(0,0,y,top.y,w,l)
    for(const sx of [-1,1]) for(const sz of [-1,1]) solid(sx*w*.416,sz*l*.416,0,y,.052,.052)
  } else solid(0,0,0,h,w,l)
  return fs
}

export function patchGrid(faces,spacing=.5) {
  let count=0
  for(const f of faces) {
    const step=f.kind==='ground'?spacing*2.1:spacing
    f.coarse=f.kind==='roof'||f.kind==='ground'
    f.transparent=f.kind==='glass'
    f.nx=Math.max(1,Math.round(f.w/step))
    f.ny=Math.max(1,Math.round(f.h/step))
    f.start=count
    if(!f.transparent) count+=f.nx*f.ny
    f.end=count
  }
  return count
}

export function position(t,f) {
  for(let i=f.start;i<f.end;i++) {
    const s=((i-f.start)%f.nx+.5)*f.w/f.nx, v=(Math.floor((i-f.start)/f.nx)+.5)*f.h/f.ny
    for(let k=0;k<3;k++) t.centres[3*i+k]=f.o[k]+s*f.u[k]+v*f.v[k]+.0003*f.n[k]
    t.faceOf[i]=f.index
  }
}

function mapping(f) {
  return [f.space,f.kind,rounded(f.n),Math.round(f.d*10000)].join('|')
}

// One lattice per plane so two cuts at a window have identical edge values.
export function charts(parts,geometry=shellFaces(parts),spacing=.5) {
  const {faces,unused}=geometry, groups=new Map(), uv=parts.map(p=>new Float32Array(p.positions.length/3*2))
  patchGrid(faces,spacing)
  for(const f of faces) {
    if(f.kind==='glass') continue
    const key=mapping(f)
    if(!groups.has(key)) groups.set(key,[])
    groups.get(key).push(f)
  }
  const grids=[], byPart=parts.map(()=>[])
  let area=0, widest=1
  for(const group of groups.values()) {
    const x=Math.min(...group.map(f=>f.x)), y=Math.min(...group.map(f=>f.y))
    const w=Math.max(...group.map(f=>f.x+f.w))-x, h=Math.max(...group.map(f=>f.y+f.h))-y
    const pitch=.62*spacing
    const nx=Math.ceil(w/pitch)+1, ny=Math.ceil(h/pitch)+1
    const g={x,y,w,h,nx,ny,group}
    grids.push(g)
    area+=nx*ny
    widest=Math.max(widest,nx)
    for(const f of group) byPart[f.part].push([f,g])
  }
  grids.sort((a,b)=>b.ny-a.ny)
  const width=Math.max(widest,Math.ceil(Math.sqrt(area)/16)*16)
  let x=0,y=0,height=1
  for(const g of grids) {
    if(x+g.nx>width){x=0;y=height}
    g.left=x; g.bottom=y; x+=g.nx
    height=Math.max(height,y+g.ny)
  }
  function assign(f,g,source=f) {
    for(const [i,id] of f.ids.entries()) {
      const p=f.points[i], u=dot(p,source.u), v=dot(p,source.v)
      uv[f.part][2*id]=(g.left+.5+Math.min(1,Math.max(0,(u-g.x)/g.w))*(g.nx-1))/width
      uv[f.part][2*id+1]=(g.bottom+.5+Math.min(1,Math.max(0,(v-g.y)/g.h))*(g.ny-1))/height
    }
  }
  // Bevels and mouldings borrow from the closest side, never from a different level.
  const fallback=byPart.flat().filter(([f])=>f.kind==='wall'||f.kind==='floor'||f.kind==='ceiling')
  for(const f of unused) {
    if(f.kind==='glass') continue
    const p=point(f,f.w/2,f.h/2)
    let best=Infinity, pair
    for(const a of (byPart[f.part].length?byPart[f.part]:fallback)) {
      const q=a[0]
      const dx=dot(p,q.u)-q.x,dy=dot(p,q.v)-q.y
      const distance=Math.abs(dot(p,q.n)-q.d)+Math.max(-dx,dx-q.w,0)+Math.max(-dy,dy-q.h,0)
        +.08*(1-dot(f.n,q.n))+(q.room===f.room?0:1)
      if(distance<best){best=distance;pair=a}
    }
    if(pair) assign(f,pair[1],pair[0])
  }
  const offsets=new Uint32Array(width*height+1), indices=[], weights=[]
  const samples=Array(width*height)
  for(const g of grids) {
    const cells=[]
    for(const f of g.group) {
      assign(f,g)
      const du=f.w/f.nx,dv=f.h/f.ny
      // A gable fills half of its box. What lies beyond its slope is out of doors.
      const rim=(f.points.length!==4||f.area<.98*f.w*f.h)&&f.points.map(p=>[dot(p,f.u),dot(p,f.v)])
      const within=(x,y)=>{let s=0;return !rim||rim.every(([a,b],k)=>{const [c,d]=rim[(k+1)%rim.length],t=(c-a)*(y-b)-(d-b)*(x-a);s||=Math.sign(t);return t*s>=0})}
      for(let i=f.start;i<f.end;i++) if(within(f.x+((i-f.start)%f.nx+.5)*du,f.y+(Math.floor((i-f.start)/f.nx)+.5)*dv)) cells.push([i,f.x+((i-f.start)%f.nx+.5)*du,f.y+(Math.floor((i-f.start)/f.nx)+.5)*dv,du*dv])
    }
    if(!cells.length) for(const f of g.group) cells.push([(f.start+f.end)>>1,f.x+f.w/2,f.y+f.h/2,f.area])
    for(let j=0;j<g.ny;j++) for(let i=0;i<g.nx;i++) {
      const s=g.x+g.w*i/(g.nx-1),v=g.y+g.h*j/(g.ny-1)
      const radius=spacing*(g.group[0].kind==='ground'?3.3:1.52)
      const row=[]
      let sum=0, min=Infinity, nearest
      for(const [id,a,b,area] of cells) {
        const d2=(a-s)*(a-s)+(b-v)*(b-v)
        if(d2<min){min=d2;nearest=id}
        if(d2>=radius*radius) continue
        const t=1-d2/(radius*radius),w=area*t*t*t
        row.push(id,w);sum+=w
      }
      if(!sum) row.push(nearest,1)
      else for(let k=1;k<row.length;k+=2) row[k]/=sum
      samples[(j+g.bottom)*width+g.left+i]=row
    }
  }
  for(let i=0;i<samples.length;i++) {
    const row=samples[i]
    if(row) for(let k=0;k<row.length;k+=2){indices.push(row[k]);weights.push(row[k+1])}
    offsets[i+1]=indices.length
  }
  return {width,height,uv,offsets,indices:new Uint32Array(indices),weights:new Float32Array(weights)}
}

export function probeGrid(plan,step) {
  const rooms=plan.rooms, points=rooms.flatMap(r=>r.poly)
  const levels=plan.levels
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1])
  if(!xs.length){xs.push(0);zs.push(0)}
  const lo=[Math.min(...xs),Math.min(...levels.map(l=>l.y)),Math.min(...zs)]
  const hi=[Math.max(...xs),Math.max(...levels.map(l=>l.y+l.height)),Math.max(...zs)]
  const size=hi.map((v,k)=>Math.max(1,Math.round((v-lo[k])/step)))
  const origin=size.map((n,k)=>(hi[k]+lo[k]-(n-1)*step)*.5)
  const count=size[0]*size[1]*size[2]
  const tags=new Uint16Array(count), positions=new Float32Array(count*3)
  const level=rooms.map(r=>levels.find(l=>l.id===r.level))
  for(let i=0;i<count;i++) {
    const x=origin[0]+(i%size[0])*step,y=origin[1]+(Math.floor(i/size[0])%size[1])*step
    const z=origin[2]+Math.floor(i/(size[0]*size[1]))*step
    positions.set([x,y,z],i*3)
    for(let j=0;j<rooms.length;j++) {
      const l=level[j]
      if(!l||y<l.y||y>=l.y+l.height||!inside([x,z],rooms[j].poly)) continue
      tags[i]=j+1
      break
    }
  }
  return {origin,size,step,count,tags,positions,rooms:rooms.map(r=>r.id),sh:new Float32Array(count*12)}
}
