import * as T from 'three'

// Where the walls stand, as lines on the floor: open at doors, thin under windows
// A light line on a darker one, to be seen on any floor
const paint=(color,opacity,pull)=>new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:pull,polygonOffsetUnits:pull,side:T.DoubleSide})
const LIGHT=paint('#fff8e6',.96,-4),DARK=paint('#4a3726',.5,-3)
const WALK=['door','double-door','sliding','french','arch']
export function footprint(plan) {
  const group=new T.Group(),shapes=new Map()
  const strip=(level,y,a,b,wide)=>{
    const [dx,dz]=[b[0]-a[0],b[1]-a[1]],l=Math.hypot(dx,dz)
    if (l<.02) return
    const both=shapes.get(level)??shapes.set(level,[[],[]]).get(level)
    both.forEach((p,i)=>{
      const w=(wide+(i?0:.05))/2,n=[-dz/l*w,dx/l*w],e=i?0:.025,q=(c,s,k)=>[c[0]+n[0]*s+dx/l*e*k,y,c[1]+n[1]*s+dz/l*e*k]
      p.push(...q(a,1,-1),...q(b,1,1),...q(b,-1,1),...q(a,1,-1),...q(b,-1,1),...q(a,-1,-1))
    })
  }
  const holes=plan.openings.flatMap(o=>{
    const r=plan.rooms.find(r=>r.id===o.room),a=r?.poly[o.edge],b=r?.poly[(o.edge+1)%r.poly.length]
    if (!a) return []
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l]
    return [{level:r.level,at:[a[0]+u[0]*o.at,a[1]+u[1]*o.at],wide:o.width,door:WALK.includes(o.kind)}]
  })
  for (const r of plan.rooms) {
    if (r.void || r.open) continue
    const y=(plan.levels.find(l=>l.id===r.level)?.y??0)+.02
    r.poly.forEach((a,i)=>{
      const b=r.poly[(i+1)%r.poly.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l],at=s=>[a[0]+u[0]*s,a[1]+u[1]*s]
      const cuts=holes.filter(h=>h.level===r.level).flatMap(h=>{
        const v=[h.at[0]-a[0],h.at[1]-a[1]],s=v[0]*u[0]+v[1]*u[1]
        return Math.abs(v[0]*u[1]-v[1]*u[0])<.4 && s>0 && s<l?[{from:Math.max(0,s-h.wide/2),to:Math.min(l,s+h.wide/2),door:h.door}]:[]
      }).sort((p,q)=>p.from-q.from)
      let s=0
      for (const c of cuts) {
        if (c.from>s) strip(r.level,y,at(s),at(c.from),.05)
        if (!c.door) strip(r.level,y,at(Math.max(s,c.from)),at(c.to),.018)
        s=Math.max(s,c.to)
      }
      strip(r.level,y,at(s),at(l),.05)
    })
  }
  for (const [level,both] of shapes) both.forEach((p,i)=>{
    const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3)),m=new T.Mesh(g,i?LIGHT:DARK)
    m.level=level
    m.renderOrder=1+i
    group.add(m)
  })
  return group
}

// Whether nothing of the house comes after this wall, looking out through it. A wall on a court with rooms behind the court is not the last.
export function outermost(plan) {
  const known=new Map(),y=r=>plan.levels?.find(l=>l.id===r.level)?.y??0
  return (id,[nx,nz],[x,z])=>{
    const room=plan.rooms.find(r=>r.id===id)
    if (!room) return true
    const n=room.poly.length,edges=room.poly.map((a,i)=>[a,room.poly[(i+1)%n]])
    let e=-1,near=.5
    edges.forEach(([a,b],i)=>{
      const l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l],s=(x-a[0])*u[0]+(z-a[1])*u[1],off=Math.abs((x-a[0])*u[1]-(z-a[1])*u[0])
      if (Math.abs(u[0]*nx+u[1]*nz)<.1 && s>-.3 && s<l+.3 && off<near) {near=off;e=i}
    })
    const key=id+' '+e+(e<0?' '+x+' '+z:'')
    if (!known.has(key)) {
      // Rooms further down count as well: an upper wall over a court is not the last either.
      // The whole side is judged as one, from five places along it
      const from=e<0?[[x,z]]:[.1,.3,.5,.7,.9].map(k=>edges[e][0].map((v,i)=>v+(edges[e][1][i]-v)*k))
      const beyond=([px,pz])=>plan.rooms.some(r=>r!==room && y(r)<=y(room)+.01 && !r.open && r.poly.some((a,i)=>{
        const b=r.poly[(i+1)%r.poly.length],dx=b[0]-a[0],dz=b[1]-a[1],rx=a[0]-px,rz=a[1]-pz,det=nx*dz-nz*dx
        if (Math.abs(det)<1e-9) return false
        const far=(rz*dx-rx*dz)/det,t=(nz*rx-nx*rz)/det
        return far>.3 && t>=0 && t<=1
      }))
      known.set(key,from.filter(beyond).length<from.length/2)
    }
    return known.get(key)
  }
}
