import {trace} from './bvh.js'

// A light-space bin is only a candidate list. Test the exact plane and polygon
// at each stratified sample, so this acceleration has no shadow-map resolution.
const N=56
export function beamGrid(t) {
  const capacity=32*t.faces.length+8*N*N
  return {heads:new Int32Array(N*N),next:new Int32Array(capacity),id:new Int32Array(capacity),
    order:new Uint32Array(t.faces.map(f=>f.index).sort((a,b)=>t.faces[a].area-t.faces[b].area)),
    projected:new Float64Array(10*t.faces.length),dx:0,dy:0,dz:0,ax:0,ay:0,az:0,bx:0,by:0,bz:0,
    x:0,y:0,sx:0,sy:0,overflow:false}
}

export function project(t,d) {
  const g=t.grid,a=t.tree.data,b=t.tree.nodes
  const dx=g.dx=d[0],dy=g.dy=d[1],dz=g.dz=d[2]
  const inv=1/(1+Math.abs(dy)),s=dy>=0?1:-1
  const ax=g.ax=1-dx*dx*inv,ay=g.ay=-s*dx,az=g.az=-dx*dz*inv
  const bx=g.bx=az,by=g.by=-s*dz,bz=g.bz=1-dz*dz*inv
  const w=Math.abs(ax)*(b[3]-b[0])+Math.abs(ay)*(b[4]-b[1])+Math.abs(az)*(b[5]-b[2])+.02
  const h=Math.abs(bx)*(b[3]-b[0])+Math.abs(by)*(b[4]-b[1])+Math.abs(bz)*(b[5]-b[2])+.02
  g.x=(ax*(b[0]+b[3])+ay*(b[1]+b[4])+az*(b[2]+b[5])-w)*.5
  g.y=(bx*(b[0]+b[3])+by*(b[1]+b[4])+bz*(b[2]+b[5])-h)*.5
  g.sx=N/w;g.sy=N/h
  g.heads.fill(-1)
  let cursor=0
  g.overflow=false
  const p=g.projected
  for(let j=0;j<g.order.length;j++) {
    const id=g.order[j],k=id*24,l=id*10
    const nd=dx*a[k]+dy*a[k+1]+dz*a[k+2]
    if(Math.abs(nd)<1e-10) continue
    const pts=t.faces[id].points
    let x0=N,x1=0,y0=N,y1=0
    for(let i=0;i<pts.length;i++) {
      const q=pts[i]
      const x=((ax*q[0]+ay*q[1]+az*q[2]-g.x)*g.sx)|0,y=((bx*q[0]+by*q[1]+bz*q[2]-g.y)*g.sy)|0
      x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)
    }
    if(cursor+(x1-x0+1)*(y1-y0+1)>g.id.length){g.overflow=true;return}
    for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) {
      const ix=y*N+x
      g.next[cursor]=g.heads[ix];g.id[cursor]=id;g.heads[ix]=cursor++
    }
    const u=p[l]=-(ax*a[k]+ay*a[k+1]+az*a[k+2])/nd
    const v=p[l+1]=-(bx*a[k]+by*a[k+1]+bz*a[k+2])/nd
    const z=p[l+2]=a[k+3]/nd
    for(let i=0;i<2;i++) {
      const m=k+4+i*4,r=l+3+i*3
      const dir=dx*a[m]+dy*a[m+1]+dz*a[m+2]
      p[r]=ax*a[m]+ay*a[m+1]+az*a[m+2]+dir*u
      p[r+1]=bx*a[m]+by*a[m+1]+bz*a[m+2]+dir*v
      p[r+2]=dir*z-a[m+3]
    }
  }
}

export function visible(t,x,y,z,ignore) {
  const g=t.grid,a=t.tree.data,e=t.tree.planes,p=g.projected
  if(g.overflow) return trace(t.tree,x,y,z,g.dx,g.dy,g.dz,1e6,true,ignore)===-1?t.tree.panes:-1
  const u=g.ax*x+g.ay*y+g.az*z,v=g.bx*x+g.by*y+g.bz*z,d=g.dx*x+g.dy*y+g.dz*z
  const ix=((u-g.x)*g.sx)|0,iy=((v-g.y)*g.sy)|0
  let panes=0
  outer:for(let j=g.heads[iy*N+ix];j>=0;j=g.next[j]) {
    const id=g.id[j],k=id*24,l=id*10
    if(id===ignore||u*p[l]+v*p[l+1]+p[l+2]<=d+.00001) continue
    const s=u*p[l+3]+v*p[l+4]+p[l+5]
    if(s<-.000001||s>a[k+12]+.000001) continue
    const h=u*p[l+6]+v*p[l+7]+p[l+8]
    if(h<-.000001||h>a[k+13]+.000001) continue
    for(let i=a[k+17];i<a[k+18];i+=3) if(e[i]*s+e[i+1]*h+e[i+2]<-1e-7) continue outer
    if(!a[k+19]) return -1
    panes++
  }
  return panes
}
