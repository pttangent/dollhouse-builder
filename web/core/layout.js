import {add,area,dot,front,inside,left,len,pairs,rect,round,sub,unit,EPS} from './math.js'

// Under the sky: a terrace or garden, and the height above it.
export function air(p,r){
  if(!r.void) return !!r.open
  const level=p.levels.find(l=>l.id===r.level)
  const below=level&&p.levels.filter(l=>l.y<level.y).sort((a,b)=>b.y-a.y)[0]
  if(!below) return false
  const [x,z]=r.poly[0]
  const q=[[.05,.05],[-.05,.05],[-.05,-.05],[.05,-.05]].map(([a,b])=>[x+a,z+b]).find(q=>inside(q,r.poly))
  return p.rooms.some(t=>t.open&&t.level===below.id&&inside(q,t.poly))
}

// A double height is one space with the room below it: void id -> that room's id
export function spaces(p){
  const all=new Map()
  for(const r of p.rooms) if(r.void){
    const y=p.levels.find(l=>l.id===r.level)?.y
    const below=p.levels.filter(l=>l.y<y).sort((a,b)=>b.y-a.y)[0]
    const q=r.poly.reduce(([x,z],b)=>[x+b[0]/r.poly.length,z+b[1]/r.poly.length],[0,0])
    const lower=below&&p.rooms.filter(t=>t.level===below.id&&!t.void)
    const hit=lower?.find(t=>inside(q,t.poly))??lower?.find(t=>r.poly.some(c=>inside(c.map((v,k)=>v+(q[k]-v)*.02),t.poly)))
    if(hit) all.set(r.id,hit.id)
  }
  return all
}

// Split at every party-wall end before choosing thickness or cutting openings.
export function layout(p){
  const walls=[], cuts=[], stairs=[]
  const sky=new Set(p.rooms.filter(r=>air(p,r)))
  for(const level of p.levels){
    const rooms=p.rooms.filter(r=>r.level===level.id)
    const vertices=rooms.flatMap(r=>r.poly)
    const spans=new Map(),nodes=new Map()
    for(const room of rooms) for(const [edge,[a,b]] of pairs(room.poly).entries()){
      const v=unit(sub(b,a)), normal=left(v).map(x=>x*Math.sign(area(room.poly)))
      const points=vertices.filter(q=>Math.abs(dot(sub(q,a),normal))<EPS&&dot(sub(q,a),v)>=0&&dot(sub(q,b),v)<=0)
        .sort((q,t)=>dot(sub(q,t),v))
      for(const [i,end] of points.entries()){
        if(!i) continue
        const start=points[i-1]
        if(len(sub(start,end))<EPS) continue
        const key=[start.join(),end.join()].sort().join(':')
        if(!spans.has(key)) spans.set(key,{a:start,b:end,v,level,sides:[],cuts:[],length:len(sub(start,end))})
        spans.get(key).sides.push({room,edge,normal,start:dot(sub(start,a),v),v})
      }
    }
    for(const w of spans.values()){
      // A walled garden has walls only where it meets the world outside
      const solid=w.solid=w.sides.filter(s=>!sky.has(s.room)||w.sides.length===1&&s.room.enclosed)
      w.rail=!solid.length||solid.length>1&&solid.some(s=>s.room.void)
      const same=w.sides.every(s=>s.room.void)||w.sides.every(s=>!s.room.void)
      // A garden may simply end, where nothing falls away
      w.bare=w.rail&&w.sides.every(s=>s.room.open&&s.room.rail===false)
      w.half=(w.rail?.07:solid.length>1?p.wall.inner:p.wall.outer)/2
      w.hidden=w.bare||w.rail&&(w.sides.length>1?solid.length?solid.every(s=>s.room.void):same:!!w.sides[0].room.void)
      walls.push(w)
      if(w.hidden) continue
      for(const [pt,dir] of [[w.a,w.v],[w.b,w.v.map(x=>-x)]]){
        const key=pt.join()
        if(!nodes.has(key)) nodes.set(key,new Map())
        nodes.get(key).set(dir.join(),w)
      }
    }
    for(const w of spans.values()){
      // A corner joins at the intersection of the two offset lines.
      w.inset=(end,n)=>{
        const map=nodes.get((end?w.b:w.a).join()), dir=end?w.v:w.v.map(x=>-x)
        if(!map) return 0
        const side=map.get(n.join()), other=map.get(n.map(x=>-x).join())
        if(side&&side.rail===w.rail) return side.half
        if(w.rail&&[side,other].some(t=>t&&!t.rail)) return (side&&!side.rail?side:other).half
        if(map.has(dir.join())||!other||other.rail!==w.rail) return 0
        return -other.half
      }
      for(const s of w.sides){
        for(const o of p.openings.filter(o=>o.room===s.room.id&&o.edge===s.edge)){
          const t=o.at-s.start
          if(t< -EPS||t>w.length+EPS||cuts.some(c=>c.o===o)) continue
          const mid=dot(s.v,w.v)>0?t:w.length-t
          const cut={o,w,s,mid,lo:mid-o.width/2,hi:mid+o.width/2,center:add(w.a,w.v,mid)}
          w.cuts.push(cut); cuts.push(cut)
        }
      }
      w.cuts.sort((a,b)=>a.lo-b.lo)
    }
  }
  for(const s of p.stairs){
    const from=p.levels.find(l=>l.id===s.from),to=p.levels.find(l=>l.id===s.to)
    if(!from||!to||to.y<=from.y) continue
    const rise=to.y-from.y,n=Math.ceil(rise/.18),step=rise/n,going=round(Math.max(.25,.63-2*step))
    const f=front(s.yaw),run=(n-1)*going,end=add(s.at,f,run)
    const foot=rect(add(s.at,f,run/2),f,s.width,run)
    const hole=rect(add(s.at,f,(run-.04)/2),f,s.width+.12,run+.04)
    const room=l=>p.rooms.find(r=>r.level===l.id&&inside(add(s.at,f,run/2),r.poly))
    stairs.push({s,from,to,rise,n,step,going,f,run,end,foot,hole,slab:to.y-ceilingY(p,from),lower:room(from),upper:room(to)})
  }
  return {walls,cuts,stairs}
}

export function ceilingY(p,l){
  const above=p.levels.filter(t=>t.y>l.y).sort((a,b)=>a.y-b.y)[0]
  return Math.min(l.y+l.height,above?above.y-.16:Infinity)
}

// The ground around the house. Things with room "outside" stand on it.
export const OUTSIDE='outside'
export const yard=p=>Math.round((Math.min(...p.levels.map(l=>l.y))-.16)*1000)/1000
