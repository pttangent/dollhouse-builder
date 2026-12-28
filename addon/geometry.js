// The same clipped footprint drives ray origins, hit lookup and texture filtering.
const sub=(a,b)=>a.map((x,k)=>x-b[k])
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]

function clip(poly,k,edge,sign) {
  const out=[]
  let a=poly.at(-1)
  for(const b of poly) {
    const d=sign*(a[k]-edge), e=sign*(b[k]-edge)
    if((d<0)!==(e<0)) out.push(a.map((v,i)=>v+(b[i]-v)*d/(d-e)))
    if(e>=0) out.push(b)
    a=b
  }
  return out
}

function raster(t,{p,uv,color},normal,id) {
  const vertices=uv.map((v,i)=>[...v,...p[i]])
  const x=uv.map(v=>v[0]),y=uv.map(v=>v[1])
  for(let j=Math.floor(Math.min(...y));j<Math.max(...y);j++) {
    const strip=clip(clip(vertices,1,j,1),1,j+1,-1)
    for(let i=Math.floor(Math.min(...x));i<Math.max(...x);i++) {
      const poly=clip(clip(strip,0,i,1),0,i+1,-1)
      const a=poly[0],pixel=j*t.size+i
      for(let h=2;h<poly.length;h++) {
        const b=poly[h-1],c=poly[h]
        const area=Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))*.5
        if(area<1e-12) continue
        if(t.lookup[pixel]<0) {
          t.lookup[pixel]=t.patches.length
          t.patches.push({p:[0,0,0],n:normal,color,area:0,id,pixel})
        }
        const patch=t.patches[t.lookup[pixel]]
        // Keep the origin on a real facet when the chart bends.
        if(dot(normal,patch.n)<.999999 || Math.abs(dot(sub(p[0],patch.p),normal))>1e-6) {
          if(area<=patch.area) continue
          Object.assign(patch,{n:normal,color,id,area:0})
        }
        for(let k=0;k<3;k++) {
          const centre=(a[k+2]+b[k+2]+c[k+2])/3
          patch.p[k]+=(centre-patch.p[k])*area/(patch.area+area)
        }
        patch.area+=area
      }
    }
  }
}

// One texel of chart-local padding suffices for bilinear sampling without mipmaps.
function pad(t,charts) {
  const {size,lookup}=t
  const padded=lookup.slice()
  for(const {x,y,width,height} of charts) {
    for(let j=y;j<y+height;j++) for(let i=x;i<x+width;i++) {
      const pixel=j*size+i
      if(lookup[pixel]>=0) continue
      for(const d of [1,-1,size,-size,size+1,size-1,1-size,-1-size]) {
        if(lookup[pixel+d]>=0) {padded[pixel]=lookup[pixel+d];break}
      }
    }
  }
  t.lookup=padded
}

// L1's stackless BVH, with world-to-barycentric planes for arbitrary triangles.
export function geometry({size,triangles,charts}) {
  const data=new Float64Array(triangles.length*18),nodes=[]
  const t={size,data,lookup:new Int32Array(size*size).fill(-1),patches:[]}
  const boxes=triangles.map((tri,id)=>{
    const {p:[a,b,c],uv:[s,u,v]}=tri
    const ab=sub(b,a),ac=sub(c,a),n=cross(ab,ac),len=Math.hypot(...n)
    if(!Number.isFinite(len)||!len) throw Error('Invalid world triangle')
    const normal=n.map(x=>x/len)
    const du=cross(ac,normal).map(x=>x/len),dv=cross(normal,ab).map(x=>x/len)
    data.set([...normal,dot(a,normal),...du,dot(a,du),...dv,dot(a,dv),...s,...sub(u,s),...sub(v,s)],18*id)
    raster(t,tri,normal,id)
    return [...a.map((x,k)=>Math.min(x,b[k],c[k])-1e-6),...a.map((x,k)=>Math.max(x,b[k],c[k])+1e-6)]
  })
  if(!t.patches.length) throw Error('No triangles to prepare')
  pad(t,charts)
  function split(ids) {
    const box=boxes[ids[0]].slice()
    for(const id of ids) for(let k=0;k<3;k++) {
      box[k]=Math.min(box[k],boxes[id][k])
      box[k+3]=Math.max(box[k+3],boxes[id][k+3])
    }
    const at=nodes.length
    nodes.push(...box,0,ids.length===1?ids[0]:-1)
    if(ids.length>1) {
      const span=box.slice(3).map((v,k)=>v-box[k]),k=span.indexOf(Math.max(...span))
      ids.sort((a,b)=>boxes[a][k]+boxes[a][k+3]-boxes[b][k]-boxes[b][k+3])
      const mid=ids.length>>1
      split(ids.slice(0,mid));split(ids.slice(mid))
    }
    nodes[at+6]=nodes.length
  }
  split(boxes.map((_,i)=>i))
  t.nodes=new Float64Array(nodes)
  return t
}

// Escape is -1. A back face blocks the ray but returns no radiance.
export function trace(t,x,y,z,dx,dy,dz,limit=Infinity,shadow=false) {
  const {nodes:b,data:a,lookup,size}=t
  const rx=1/(dx||1e-25),ry=1/(dy||1e-25),rz=1/(dz||1e-25)
  const ix=dx<0?3:0,iy=dy<0?3:0,iz=dz<0?3:0
  let best=-1
  for(let i=0;i<b.length;) {
    const near=Math.max(0,(b[i+ix]-x)*rx,(b[i+1+iy]-y)*ry,(b[i+2+iz]-z)*rz)
    const far=Math.min(limit,(b[i+3-ix]-x)*rx,(b[i+4-iy]-y)*ry,(b[i+5-iz]-z)*rz)
    if(near>far){i=b[i+6];continue}
    const j=b[i+7]*18
    i+=8
    if(j<0) continue
    const nd=a[j]*dx+a[j+1]*dy+a[j+2]*dz
    const d=(a[j+3]-a[j]*x-a[j+1]*y-a[j+2]*z)/nd
    if(!(d>1e-6&&d<limit)) continue
    const px=x+d*dx,py=y+d*dy,pz=z+d*dz
    const u=a[j+4]*px+a[j+5]*py+a[j+6]*pz-a[j+7]
    if(u< -1e-8||u>1.00000001) continue
    const v=a[j+8]*px+a[j+9]*py+a[j+10]*pz-a[j+11]
    if(v< -1e-8||u+v>1.00000001) continue
    if(shadow) return 0
    limit=d
    const s=Math.floor(a[j+12]+a[j+14]*u+a[j+16]*v)
    const r=Math.floor(a[j+13]+a[j+15]*u+a[j+17]*v)
    best=nd>=0?-2:lookup[r*size+s]
  }
  t.distance=limit
  return best
}
