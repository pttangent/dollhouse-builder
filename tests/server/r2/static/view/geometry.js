export const rad = Math.PI / 180
export const snap = (n, step = .05) => +(Math.round(n / step) * step).toFixed(4)
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

export function inside([x,z], poly) {
  let hit = false
  for (let i=0, j=poly.length-1; i<poly.length; j=i++) {
    const [a,b]=poly[j], [c,d]=poly[i]
    if ((b>z)!==(d>z) && x < a + (c-a)*(z-b)/(d-b)) hit = !hit
  }
  return hit
}

export function edgeAt(room, i, p) {
  const {poly}=room, a=poly[i], b=poly[(i+1)%poly.length]
  const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz)
  const dir=[dx/length,dz/length]
  const at=clamp((p[0]-a[0])*dir[0]+(p[1]-a[1])*dir[1],0,length)
  const pos=a.map((v,j)=>v+dir[j]*at)
  const sign=inside([(a[0]+b[0])/2-dir[1]*.001,(a[1]+b[1])/2+dir[0]*.001],poly)?1:-1
  const normal=[-dir[1]*sign,dir[0]*sign]
  return {room,edge:i,a,b,length,dir,at,pos,normal,dist:Math.hypot(p[0]-pos[0],p[1]-pos[1])}
}

export function nearest(rooms,p) {
  return rooms.flatMap(r=>r.poly.map((_,i)=>edgeAt(r,i,p))).sort((a,b)=>a.dist-b.dist)[0]
}

export function rectangle(a,b) {
  const x=Math.min(a[0],b[0]), z=Math.min(a[1],b[1])
  const u=Math.max(a[0],b[0]), v=Math.max(a[1],b[1])
  return [[x,z],[u,z],[u,v],[x,v]]
}

export function moveWall(plan, edge, point) {
  const copy=structuredClone(plan), axis=edge.dir[0] ? 1 : 0, other=1-axis
  const from=edge.a[axis], delta=snap(point[axis]-from)
  const min=Math.min(edge.a[other],edge.b[other]), max=Math.max(edge.a[other],edge.b[other])
  for (const r of copy.rooms) {
    if (r.level!==edge.room.level) continue
    // Move both ends of each shared run, including partial overlaps.
    const moving=new Set()
    r.poly.forEach((a,i)=>{
      const j=(i+1)%r.poly.length, b=r.poly[j]
      if (a[axis]===from && b[axis]===from && Math.min(a[other],b[other])<max && Math.max(a[other],b[other])>min) {
        moving.add(i)
        moving.add(j)
      }
    })
    for (const o of copy.openings.filter(o=>o.room===r.id && moving.has(o.edge))) {
      const d=edgeAt(r,o.edge,[0,0]).dir[axis]
      o.at=snap(o.at-delta*d,.001)
    }
    for (const i of moving) r.poly[i][axis]=snap(from+delta,.001)
  }
  return copy
}

export function rotate([x,z],yaw) {
  const c=Math.cos(yaw*rad), s=Math.sin(yaw*rad)
  return [x*c+z*s,z*c-x*s]
}

export function onTop(asset, support, top, p, yaw) {
  const [x,y,z]=support.at, [u,v]=rotate([p[0]-x,p[1]-z],-support.yaw)
  const a=(yaw-support.yaw)*rad, c=Math.abs(Math.cos(a)), s=Math.abs(Math.sin(a))
  const [w,,d]=asset.size, hx=(w*c+d*s)/2, hz=(w*s+d*c)/2
  if (u<top.x[0]-.03 || u>top.x[1]+.03 || v<top.z[0]-.03 || v>top.z[1]+.03 ||
      top.x[1]-top.x[0]<2*hx-.001 || top.z[1]-top.z[0]<2*hz-.001) return null
  const [dx,dz]=rotate([clamp(u,top.x[0]+hx,top.x[1]-hx),clamp(v,top.z[0]+hz,top.z[1]-hz)],support.yaw)
  return {asset:asset.id,room:support.room,on:support.id,yaw,at:[x+dx,y+top.y,z+dz]}
}

export function locate(plan, level, asset, point, yaw, height, autoTurn=false) {
  const rooms=plan.rooms.filter(r=>r.level===level.id && !r.void)
  let room=rooms.find(r=>inside(point,r.poly))
  const wall=asset.mount==='wall', ceiling=asset.mount==='ceiling'
  const e=nearest(room?[room]:rooms,point)
  if (!room && e?.dist<.18) room=e.room
  if (!room || asset.mount==='surface') return null
  let [x,z]=point.map(v=>snap(v,.01))
  const [w,h,d]=asset.size
  const top=Math.min(level.y+level.height,...plan.levels.filter(l=>l.y>level.y).map(l=>l.y-.16))
  const y=ceiling?top:level.y+(wall?clamp(height??1.35-h/2,0,top-level.y-h):0)
  const parallel=Math.abs(e.normal[0]*Math.sin(yaw*rad)+e.normal[1]*Math.cos(yaw*rad)-1)<.001
  if (wall || (asset.mount==='floor' && !room.open && e.dist<.22+d/2 && (autoTurn || parallel))) {
    const near=e.pos.map((v,k)=>v-e.normal[k]*.01)
    const shared=rooms.some(r=>r!==room && !r.open && inside(near,r.poly))
    const offset=(shared?plan.wall.inner:plan.wall.outer)/2+(wall?0:d/2+.018)
    const along=clamp(snap(e.at,.01),w/2+.1,e.length-w/2-.1)
    ;[x,z]=e.a.map((v,k)=>v+e.dir[k]*along+e.normal[k]*offset)
    yaw=Math.round(Math.atan2(...e.normal)/rad)
  }
  return {asset:asset.id,room:room.id,at:[x,y,z],yaw,on:wall?'wall':ceiling?'ceiling':'floor'}
}

export function solar(hour, turn=0) {
  const t=(hour-12)*Math.PI/12, elev=Math.cos(t)
  const [x,z]=rotate([-Math.sin(t),.47],turn)
  const y=Math.max(.016,elev*.91), len=Math.hypot(x,y,z)
  const day=clamp((elev+.19)/.51,0,1)
  return {dir:[x/len,y/len,z/len],day:day*day*(3-2*day),strength:8.4*Math.sqrt(Math.max(0,elev)),warmth:clamp(elev*1.18,0,1)}
}

export function groupGain(group,items) {
  if (!group.items?.length) return 1
  return group.items.filter(id=>items.get(id)?.on_state!==false).length/group.items.length
}
