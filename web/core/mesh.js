import {world,xyz,pairs,area,EPS,sub,cross,len} from './math.js'

const delta=(a,b)=>a.map((x,i)=>x-b[i])
const scalar=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const cross3=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]
const mean=rows=>[0,1,2].map(i=>rows.reduce((s,p)=>s+p[i],0)/rows.length)

export function builder(finishes,square){
  const parts=[], counts=new Map(), list=finishes?.finishes??finishes??[]
  const byId=new Map(list.map(f=>[f.id,f]))
  function finish(id,kind){
    const joinery=['trim','stair','rail','door','window'].includes(kind)
    const known=byId.get(id)
    if(id==='cut'||!list.length||known&&!(joinery&&known.map&&!known.for?.includes('trim'))) return id
    if(joinery)
      return (list.find(f=>f.for?.includes('trim')&&!f.map)??list.find(f=>!f.map&&f.for?.includes('wall')))?.id??'trim-white'
    const plain=kind==='wall'&&byId.get('plaster-white')
    if(plain) return plain.id
    return (list.find(f=>f.for?.includes(kind))||list.find(f=>f.for?.includes('wall'))||list[0]).id
  }
  // Every primitive is convex. Derive the outward winding from its interior.
  function solid(meta,faces,grain){
    const centre=mean(faces.flat()), positions=[],normals=[],uvs=[],indices=[]
    const material=finish(meta.finish,meta.kind)
    const [su,sv]=byId.get(material)?.size??[1,1]
    for(const face of faces){
      const [a,b,c]=face
      let n=cross3(delta(b,a),delta(c,a))
      const length=Math.hypot(...n)
      if(length<1e-11) continue
      n=n.map(x=>x/length)
      if(scalar(n,delta(a,centre))<0){ face.reverse(); n=n.map(x=>-x) }
      const i=positions.length/3, flat=Math.abs(n[1])>.95
      let u=flat?[1,0,0]:[n[2],0,-n[0]].map(x=>x/Math.hypot(n[0],n[2]))
      if(grain){
        const dot=scalar(grain,n), projected=grain.map((x,j)=>x-dot*n[j])
        const size=Math.hypot(...projected)
        // The long axis of the straight-grained trim map is V.
        if(size>.005) u=cross3(projected.map(x=>x/size),n)
      }
      const v=cross3(n,u)
      for(const q of face){
        positions.push(...q); normals.push(...n)
        uvs.push(scalar(q,u)/su,scalar(q,v)/sv)
      }
      for(let j=2;j<face.length;j++) indices.push(i,i+j-1,i+j)
    }
    const base=[meta.level,meta.room,meta.kind,meta.name].filter(Boolean).join('-')
    const count=(counts.get(base)||0)+1
    counts.set(base,count)
    parts.push({...meta,finish:material,name:base+'-'+count,positions:new Float32Array(positions),
      normals:new Float32Array(normals),uvs:new Float32Array(uvs),indices:new Uint32Array(indices)})
  }
  function prism(meta,poly,lo,hi,grain){
    // A reveal may meet a mitre at its tip, leaving a triangle.
    poly=poly.filter((q,i)=>len(sub(q,poly[(i+1)%poly.length]))>EPS)
    poly=poly.filter((q,i)=>Math.abs(cross(sub(q,poly[(i+poly.length-1)%poly.length]),sub(poly[(i+1)%poly.length],q)))>1e-10)
    if(hi-lo<EPS||Math.abs(area(poly))<EPS) return
    const bottom=poly.map(q=>xyz(q,lo)), top=poly.map(q=>xyz(q,hi))
    solid(meta,[bottom,top,...pairs(poly).map(([a,b])=>[xyz(a,lo),xyz(a,hi),xyz(b,hi),xyz(b,lo)])],grain)
  }
  // A small planar chamfer around all twelve arrises, including end grain.
  function box(meta,p,f,w,lo,hi,d,bevel=0,slope=0,topSlope=slope){
    if(square) bevel=0
    if(Math.min(w,hi-lo,d)<EPS) return
    const half=[w/2,(hi-lo)/2,d/2], r=Math.min(bevel,...half.map(x=>x*.45))
    function point(sign,axis){
      const [x,y,z]=sign.map((s,j)=>s*(half[j]-(axis===j?0:r)))
      return xyz(world(p,f,x,z),(lo+hi)/2+y+(y>0?topSlope:slope)*z)
    }
    const faces=[]
    for(let i=0;i<3;i++) for(const s of [-1,1]){
      const j=(i+1)%3,k=(i+2)%3
      const corner=(a,b,axis)=>{ const q=[]; q[i]=s; q[j]=a; q[k]=b; return point(q,axis) }
      faces.push([corner(-1,-1,i),corner(1,-1,i),corner(1,1,i),corner(-1,1,i)])
      if(r) for(const a of [-1,1]) faces.push([corner(a,-1,i),corner(a,1,i),corner(a,1,j),corner(a,-1,j)])
    }
    if(r) for(const x of [-1,1]) for(const y of [-1,1]) for(const z of [-1,1])
      faces.push([0,1,2].map(i=>point([x,y,z],i)))
    const grain=hi-lo>Math.max(w,d)?[0,1,0]:w>d?[f[1],0,-f[0]]:[f[0],slope,f[1]]
    solid(meta,faces,grain)
  }
  return {parts,prism,box,finish,solid}
}
