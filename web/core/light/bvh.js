// Depth-first nodes carry the index just past the subtree. Traversal needs no stack.
export function build(faces) {
  const data=new Float64Array(24*faces.length), planes=[], bounds=[], nodes=[]
  const entries=faces.map((f,id)=>{
    const {n,u,v,o,d,w,h,start,nx,ny,poly}=f
    f.index=id
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
    const first=planes.length
    if(poly) for(let k=0,j=poly.length-1;k<poly.length;j=k++) {
      const [x,y]=poly[j],[a,b]=poly[k]
      planes.push(y-b,a-x,b*x-a*y)
    }
    data.set([...n,d,...u,dot(o,u),...v,dot(o,v),w,h,start,nx,ny,first,planes.length,f.transparent?1:0,f.owner??0],24*id)
    const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
    for(const p of f.points) for(let i=0;i<3;i++) {
      box[i]=Math.min(p[i]-.00001,box[i])
      box[3+i]=Math.max(p[i]+.00001,box[3+i])
    }
    bounds.push(box)
    return id
  })
  function split(ids) {
    const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
    for(const id of ids) for(let k=0;k<3;k++) {
      box[k]=Math.min(box[k],bounds[id][k])
      box[k+3]=Math.max(box[k+3],bounds[id][k+3])
    }
    const at=nodes.length
    nodes.push(...box,0,ids.length===1?ids[0]:-1)
    if(ids.length>1) {
      let axis=0, best=0
      for(let k=0;k<3;k++) {
        let lo=Infinity,hi=-Infinity
        for(const id of ids) {
          const c=bounds[id][k]+bounds[id][k+3]
          lo=Math.min(lo,c);hi=Math.max(hi,c)
        }
        if(hi-lo>best){axis=k;best=hi-lo}
      }
      ids.sort((a,b)=>bounds[a][axis]+bounds[a][axis+3]-bounds[b][axis]-bounds[b][axis+3])
      const mid=ids.length>>1
      split(ids.slice(0,mid));split(ids.slice(mid))
    }
    nodes[at+6]=nodes.length
  }
  if(entries.length) split(entries)
  return {nodes:new Float64Array(nodes),data,planes:new Float64Array(planes),distance:0,face:-1,panes:0}
}

// Reuse the three hit fields on the tree. -1 means escape, -2 a buried origin.
export function trace(tree,x,y,z,dx,dy,dz,limit=1e6,shadow=false,ignore=-1,owner=-1) {
  const {nodes:b,data:a,planes:e}=tree
  const rx=1/(dx||1e-25),ry=1/(dy||1e-25),rz=1/(dz||1e-25)
  const ix=dx<0?3:0,iy=dy<0?4:1,iz=dz<0?5:2
  let best=-1, face=-1, panes=0,glass=Infinity
  outer:for(let i=0;i<b.length;) {
    const near=Math.max(0,(b[i+ix]-x)*rx,(b[i+iy]-y)*ry,(b[i+iz]-z)*rz)
    const far=Math.min(limit,(b[i+3-ix]-x)*rx,(b[i+5-iy]-y)*ry,(b[i+7-iz]-z)*rz)
    if(near>far){i=b[i+6];continue}
    const id=b[i+7]
    i+=8
    if(id<0||id===ignore) continue
    const j=id*24
    if(a[j+20]===owner) continue
    const nd=a[j]*dx+a[j+1]*dy+a[j+2]*dz
    const t=(a[j+3]-a[j]*x-a[j+1]*y-a[j+2]*z)/nd
    if(!(t>.00001 && t<limit)) continue
    const px=x+t*dx,py=y+t*dy,pz=z+t*dz
    const u=a[j+4]*px+a[j+5]*py+a[j+6]*pz-a[j+7]
    if(u<-.000001||u>a[j+12]+.000001) continue
    const v=a[j+8]*px+a[j+9]*py+a[j+10]*pz-a[j+11]
    if(v<-.000001||v>a[j+13]+.000001) continue
    for(let k=a[j+17];k<a[j+18];k+=3) if(e[k]*u+e[k+1]*v+e[k+2]<-1e-7) continue outer
    if(a[j+19]) {
      if(t<glass) glass=t
      panes++
      continue
    }
    if(shadow) return 0
    limit=t
    face=id
    best=nd>=0?-2:a[j+14]+Math.min(a[j+15]-1,(u*a[j+15]/a[j+12])|0)+
      Math.min(a[j+16]-1,(v*a[j+16]/a[j+13])|0)*a[j+15]
  }
  tree.face=face;tree.distance=limit;tree.panes=glass<limit?panes:0
  return best
}
