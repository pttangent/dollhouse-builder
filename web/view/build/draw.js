import {inside,nearest,rectangle,snap} from '../geometry.js'

// Only a stroke spanning both faces is a partition. A short stroke can start a box.
export function drawing(rooms,start,end,tap=false) {
  if(tap){
    const edges=rooms.map(r=>nearest([r],end)).filter(e=>e.dist<=.2)
    for(const e of edges) for(const b of edges){
      if(b.room!==e.room&&e.normal.some((x,k)=>x*b.normal[k]===-1)&&Math.hypot(...e.pos.map((x,k)=>x-b.pos[k]))<.001)
        return {kind:'join',room:e.room.id,other:b.room.id}
    }
    return
  }
  const span=start.map((x,k)=>Math.abs(x-end[k]))
  const i=span[0]<span[1]?0:1,j=1-i,at=start[i]
  if(span[i]<=Math.max(.35,.12*span[j])){
    for(const r of rooms){
      const hits=r.poly.flatMap((a,k)=>{
        const b=r.poly[(k+1)%r.poly.length]
        return (a[i]<at)!==(b[i]<at)?[a[j]]:[]
      }).sort((a,b)=>a-b)
      if(hits.length!==2||Math.min(start[j],end[j])>hits[0]+.28||Math.max(start[j],end[j])<hits[1]-.28) continue
      const mid=start.slice()
      mid[j]=(hits[0]+hits[1])/2
      if(!inside(mid,r.poly)||nearest([r],mid).dist<.35) continue
      const size=[.12,.12]
      size[j]=hits[1]-hits[0]
      return {kind:'split',room:r.id,axis:i?'z':'x',at,mid,size}
    }
  }
  if(span.some(n=>n<.5)) return
  const poly=rectangle(start,end)
  return {kind:'room',poly,mid:start.map((x,k)=>(x+end[k])/2),size:span}
}

export function platform(rooms,start,end){
  const edge=nearest(rooms.filter(r=>!r.open),start)
  if(!edge) return
  const {room,normal,a}=edge
  const axis=normal[0]?0:1
  const depth=snap((end[axis]-a[axis])*normal[axis],.1)
  if(depth<.5) return
  const side=axis?(normal[1]>0?'north':'south'):(normal[0]>0?'west':'east')
  const mid=edge.a.map((x,k)=>(x+edge.b[k]+normal[k]*depth)/2)
  const size=axis?[edge.length,depth]:[depth,edge.length]
  return {kind:'loft',room:room.id,side,depth,mid,size}
}

export function finishAt(plan,hit){
  const room=plan.rooms.find(r=>r.id===hit?.meta.room)
  if(!room) return
  if(hit.meta.kind==='floor') return {room,key:'floor',finish:room.floor}
  if(!hit.meta.side) return
  const q=[hit.at.x,hit.at.z],e=nearest([room],q)
  return {room,key:'wall',edge:e.edge,finish:room.walls[e.edge]??room.wall}
}
