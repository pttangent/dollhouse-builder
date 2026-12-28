import {grid,range,inside,xyz,pairs,add,left,clip,area} from './math.js'
import {ceilingY} from './layout.js'

// All panels share one eave datum and meet on the same vertical ridge plane.
export function roof(p,mesh,walls){
  const {kind,pitch,overhang,finish}=p.roof
  if(kind==='none') return
  const level=p.levels.filter(l=>p.rooms.some(r=>r.level===l.id&&!r.open)).sort((a,b)=>b.y-a.y)[0]
  if(!level) return
  const rooms=p.rooms.filter(r=>r.level===level.id&&!r.open),points=rooms.flatMap(r=>r.poly)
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
  for(const w of walls.filter(w=>w.level===level&&!w.rail&&w.sides.filter(s=>!s.room.open).length===1)){
    for(const sign of [-1,1]){
      const n=left(w.v).map(x=>sign*x)
      const end=add(add(w.b,w.v,-w.inset(true,n)),n,w.half)
      const start=add(add(w.a,w.v,w.inset(false,n)),n,w.half)
      panel([w.a,w.b,end,start],true)
    }
  }
}
