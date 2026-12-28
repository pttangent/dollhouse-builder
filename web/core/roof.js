import {grid,range,inside,xyz,pairs,add,left,clip,area} from './math.js'
import {ceilingY,air} from './layout.js'

// Whether the roof covers this part of a level. A lower wing without its own gets a flat one.
export function roofed(p,level,q){
  if(p.roof.kind==='none') return true
  if(p.roof.parts?.length) return p.roof.parts.some(({box:[x,z,u,w],level:id})=>(id??p.levels.at(-1).id)===level.id&&q[0]>x-.11&&q[0]<u+.11&&q[1]>z-.11&&q[1]<w+.11)
  return p.levels.filter(l=>p.rooms.some(r=>r.level===l.id&&!air(p,r))).sort((a,b)=>b.y-a.y)[0]===level
}

// All panels share one eave datum and meet on the same vertical ridge plane.
export function roof(p,mesh,walls){
  if(p.roof.kind==='none') return
  if(p.roof.parts?.length) return p.roof.parts.forEach(part=>wing(p,mesh,walls,{...p.roof,...part}))
  const {kind,pitch,overhang,finish}=p.roof
  const level=p.levels.filter(l=>p.rooms.some(r=>r.level===l.id&&!air(p,r))).sort((a,b)=>b.y-a.y)[0]
  if(!level) return
  const rooms=p.rooms.filter(r=>r.level===level.id&&!air(p,r)),points=rooms.flatMap(r=>r.poly)
  const [x0,x1]=range(points,[1,0]),[z0,z1]=range(points,[0,1])
  const axis=x1-x0>=z1-z0?1:0,mid=axis?(z0+z1)/2:(x0+x1)/2
  const extent=(axis?z1-z0:x1-x0)/2+p.wall.outer/2
  const slope=kind==='flat'?0:Math.tan(pitch*Math.PI/180), base=ceilingY(p,level)+.04
  const rise=q=>base+(slope?.06:0)+slope*(extent-(kind==='gable'?Math.abs(q[axis]-mid):q[axis]-mid))
  const thickness=.125*Math.hypot(1,slope)
  const meta={kind:'roof',level:level.id,room:null,finish}
  const a=axis?[0,mid]:[mid,0],b=axis?[1,mid]:[mid,1]
  function panel(poly,gable=false){
    const halves=kind==='gable'?[clip(poly,a,b),clip(poly,a,b,-1)]:[poly]
    for(const shape of halves){
      if(Math.abs(area(shape))<1e-7) continue
      const low=q=>xyz(q,gable?base:rise(q)),high=q=>xyz(q,rise(q)+(gable?0:thickness))
      mesh.solid(gable?{...meta,finish:p.outside.wall,name:'gable'}:meta,
        [shape.map(low),shape.map(high),...pairs(shape).map(([u,v])=>[low(u),low(v),high(v),high(u)])])
    }
  }
  const r=p.wall.outer/2+overhang
  const coords=k=>points.flatMap(q=>[q[k]-r,q[k]+r,q[k]])
  const panels=grid(coords(0),coords(1),q=>rooms.some(room=>inside(q,room.poly)||room.poly.some((a,i)=>{
    const b=room.poly[(i+1)%room.poly.length]
    return a.every((x,k)=>q[k]>=Math.min(x,b[k])-r&&q[k]<=Math.max(x,b[k])+r)
  })))
  for(const tile of panels) panel(tile.poly)
  if(!slope) return
  for(const w of walls.filter(w=>w.level===level&&!w.rail&&w.sides.filter(s=>!air(p,s.room)).length===1)){
    for(const sign of [-1,1]){
      const n=left(w.v).map(x=>sign*x)
      const end=add(add(w.b,w.v,-w.inset(true,n)),n,w.half)
      const start=add(add(w.a,w.v,w.inset(false,n)),n,w.half)
      panel([w.a,w.b,end,start],true)
    }
  }
}

// One roof over one box, so that each wing of a house can have its own ridge.
function wing(p,mesh,walls,{box:[x0,z0,x1,z1],kind,pitch,overhang,finish,along,level:id}){
  const level=p.levels.find(l=>l.id===id)??p.levels.at(-1)
  const axis=along?+(along==='x'):+(x1-x0>=z1-z0),lo=[x0,z0],hi=[x1,z1],o=p.wall.outer/2,r=o+overhang
  const mid=(lo[axis]+hi[axis])/2,extent=(hi[axis]-lo[axis])/2+o,base=ceilingY(p,level)+.04
  const slope=kind==='flat'?0:Math.tan(pitch*Math.PI/180),thickness=.125*Math.hypot(1,slope)
  const rise=v=>base+(slope?.06:0)+slope*(extent-(kind==='gable'?Math.abs(v-mid):v-mid))
  const at=(v,u,y)=>axis?[u,y,v]:[v,y,u]
  const solid=(meta,vs,us,low,high)=>{
    const [a,b]=vs,[c,d]=us,q=[[a,c],[b,c],[b,d],[a,d]],lows=q.map(([v,u])=>at(v,u,low(v))),highs=q.map(([v,u])=>at(v,u,high(v)))
    mesh.solid(meta,[lows,highs,...q.map((_,i)=>{const j=(i+1)%4;return [lows[i],lows[j],highs[j],highs[i]]})])
  }
  const meta={kind:'roof',level:level.id,room:null,finish}
  const a=lo[axis],b=hi[axis],c=lo[1-axis],d=hi[1-axis]
  const spans=kind==='gable'?[[a-r,mid],[mid,b+r]]:[[a-r,b+r]]
  for(const span of spans) solid(meta,span,[c-r,d+r],rise,v=>rise(v)+thickness)
  if(!slope) return
  // Inside it is the wall of the room below, outside the wall of the house. Only where a wall carries it.
  const top=ceilingY(p,level)
  for(const [end,dir] of [[c,1],[d,-1]]){
    const below=walls.filter(w=>w.level===level&&!w.hidden&&!w.rail&&Math.abs(w.v[axis])>.5&&Math.abs(w.a[1-axis]-end)<.01&&
      Math.min(w.a[axis],w.b[axis])>a-.01&&Math.max(w.a[axis],w.b[axis])<b+.01)
    for(const w of below){
      const inner=w.sides.find(s=>s.normal[1-axis]*dir>.5)
      if(!inner) continue
      const lows=[w.a[axis],w.b[axis]].sort((x,y)=>x-y)
      if(Math.abs(lows[0]-a)<.01) lows[0]=a-o
      if(Math.abs(lows[1]-b)<.01) lows[1]=b+o
      for(const span of kind==='gable'?[[lows[0],Math.min(mid,lows[1])],[Math.max(mid,lows[0]),lows[1]]]:[lows]) if(span[1]-span[0]>.01)
        for(const inside of [true,false]) solid({kind:'wall',name:'gable',level:level.id,room:inner.room.id,side:{room:inner.room.id,normal:inner.normal},
          finish:inside?inner.room.walls[inner.edge]??inner.room.wall:p.outside.wall},span,[end,end+(inside?1:-1)*dir*w.half].sort((x,y)=>x-y),()=>top,v=>rise(v)-.004)
    }
  }
}
