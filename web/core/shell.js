import {normalize} from './plan.js'
import {layout,ceilingY,air,spaces} from './layout.js'
import {roof,roofed} from './roof.js'
import {builder} from './mesh.js'
import {opening,railing,staircase,beams,underStair} from './joinery.js'
import {add,right,dot,inside,grid,subtract,left,sub,unit,rect,EPS} from './math.js'
import {flights} from './build/stairs.js'

function flightMesh(mesh,t,timber,metal){
  const base={room:t.lower?.id,level:t.from.id,kind:'stair',finish:timber}
  const rail={...base,kind:'rail',finish:metal}
  const y=t.from.y
  function beam(meta,a,b,low,high,w,h){
    const across=left(unit(sub(b,a)))
    const corners=(p,z)=>[-1,1].flatMap(sign=>{
      const [x,d]=add(p,across,sign*w/2)
      return [[x,y+z-h,d],[x,y+z,d]]
    })
    const points=[...corners(a,low),...corners(b,high)]
    const faces=[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[1,5,7,3],[0,2,6,4]]
    mesh.solid(meta,faces.map(f=>f.map(i=>points[i])))
  }
  const spiral=t.kind==='spiral',ladder=t.kind==='ladder'
  for(const {poly,height} of t.steps){
    const top=y+height
    mesh.prism({...base,name:'tread'},poly,top-(spiral||ladder?.055:t.step),top)
  }
  if(spiral){
    const center=add(add(t.end,t.exit,-(t.s.width+.12)),left(t.exit),-(t.s.width/2+.12)*(t.s.hand??1))
    const shaft=Array.from({length:16},(_,i)=>add(center,[Math.sin(i*Math.PI/8),Math.cos(i*Math.PI/8)],.123))
    mesh.prism({...rail,name:'spindle'},shaft,y,t.to.y+.95)
  }
  if(ladder) beam({...base,name:'spine'},t.end,t.start,t.rise-.02,.14,.085,.14)
  for(const {a,b,y:low,z:high,base:foot} of t.rails){
    if(!spiral) beam({...base,name:'stringer'},a,b,Math.max(.14,low-.045),Math.max(.14,high-.045),.055,.14)
    beam({...rail,name:'handrail',finish:timber},a,b,low+.98,high+.98,.05,.055)
    const count=Math.ceil(Math.hypot(...sub(a,b))/.14)
    for(let i=0;i<count;i++){
      const p=add(a,sub(b,a),i/count)
      mesh.prism({...rail,name:'baluster'},rect(p,t.exit,.02,.02),y+foot-.035,y+low+.94+(high-low)*i/count)
    }
    if(high<.001) mesh.prism({...rail,name:'newel'},rect(b,t.exit,.05,.05),y,y+.96)
  }
}

// square leaves out the fine chamfers, for a view that rounds the edges itself
export function shell(input,finishes,{square=false}={}){
  const p=normalize(input), mesh=builder(finishes,square)
  const geo=layout(p),{walls}=geo,stairs=flights(p,geo.stairs)
  const high=new Map(),space=spaces(p)
  for(const c of geo.cuts) if(c.o.tall){
    const low=geo.cuts.find(a=>a.o.id===c.o.tall)
    if(low&&low.w.level.y<c.w.level.y&&low.o.kind==='window'&&c.o.width===low.o.width&&
      dot(c.s.normal,low.s.normal)>.999&&Math.hypot(...sub(c.center,low.center))<.001) high.set(low.o.id,c)
  }
  const linked=o=>high.get(o.tall)?.o===o
  const list=finishes?.finishes??finishes??[]
  function choose(pattern,kind,fallback){
    return list.find(f=>pattern.test(f.id))?.id??mesh.finish(fallback,kind)
  }
  const timber=mesh.finish(p.trim,'trim')
  const metal=choose(/brass|black-metal|iron|bronze|charcoal|trim-black|paint-ink/,'trim','metal')
  const slab=choose(/concrete|stucco|cement/,'wall','concrete')
  for(const level of p.levels){
    const y=level.y, top=ceilingY(p,level)
    const below=p.levels.filter(t=>t.y<y).sort((a,b)=>b.y-a.y)[0]
    const rooms=p.rooms.filter(r=>r.level===level.id)
    const next=p.levels.filter(t=>t.y>y).sort((a,b)=>a.y-b.y)[0]
    const others=p.rooms.filter(r=>r.level===next?.id)
    const lw=walls.filter(w=>w.level===level)
    const under=p.rooms.filter(r=>r.level===below?.id)
    const soffit=below?ceilingY(p,below):y-.16
    const points=rooms.concat(others,under).flatMap(r=>r.poly)
    // Partition once so neighbouring slabs touch exactly, even at a re-entrant corner.
    const coords=k=>points.flatMap(q=>[q[k],q[k]-p.wall.outer/2,q[k]+p.wall.outer/2])
    const tiles=grid(coords(0),coords(1),q=>{
      const covering=group=>group.find(r=>inside(q,r.poly))??group.find(r=>r.poly.some((a,i)=>{
        const b=r.poly[(i+1)%r.poly.length]
        return a.every((x,k)=>q[k]>=Math.min(x,b[k])-p.wall.outer/2&&q[k]<=Math.max(x,b[k])+p.wall.outer/2)
      }))
      const r=covering(rooms)
      if(!r) return
      const above=covering(others)
      const lower=covering(under)
      return JSON.stringify([r.id,above?.void?'void':above?'above':'sky',lower?.open?null:lower?.id])
    })
    for(const {key,poly} of tiles){
      const [id,above,lower]=JSON.parse(key),r=rooms.find(r=>r.id===id)
      const base={room:id,level:level.id}
      function layer(kind,finish,low,high,holes,owner=base){
        let pieces=[poly]
        for(const t of holes) if(!t.noHole) for(const hole of t.holes??[t.hole]) pieces=pieces.flatMap(piece=>subtract(piece,hole))
        for(const piece of pieces) mesh.prism({...owner,kind,finish},piece,low,high)
      }
      if(!r.void){
        const holes=stairs.filter(t=>t.to===level)
        layer('floor',r.floor,y-.018,y,holes)
        layer('slab',slab,lower?soffit+.012:y-.16,y-.018,holes)
        if(lower) layer('ceiling',under.find(t=>t.id===lower).ceiling,soffit,soffit+.012,holes,{room:lower,level:below.id})
      }
      if(!air(p,r)&&above==='sky'){
        layer('ceiling',r.ceiling,top,top+.04,stairs.filter(t=>t.from===level))
        const mid=poly.reduce(([x,z],q)=>[x+q[0]/poly.length,z+q[1]/poly.length],[0,0])
        if(!roofed(p,level,mid)) layer('roof',p.roof.finish,top+.04,top+.12,[],{room:null,level:level.id})
      }
    }
    for(const c of p.columns??[]) if(c.level===level.id){
      const s=c.size/2,[x,z]=c.at,n=c.round?16:4
      const foot=c.round?Array.from({length:n},(_,i)=>[x+s*Math.sin(i*Math.PI/8),z+s*Math.cos(i*Math.PI/8)]):[[x-s,z-s],[x+s,z-s],[x+s,z+s],[x-s,z+s]]
      mesh.prism({kind:'column',name:c.id,room:rooms.find(r=>inside(c.at,r.poly))?.id??null,level:level.id,finish:c.finish},foot,y,top)
    }
    for(const r of rooms) if(r.beams) beams(mesh,r,level,top)
    const roomTop=top
    for(const w of lw){
      if(w.hidden) continue
      const top=typeof w.solid[0]?.room.enclosed==='number'?Math.min(roomTop,y+w.solid[0].room.enclosed):roomTop
      const {a,v,length,half,cuts}=w
      const loc=(x,n,d)=>add(add(a,v,x),n,d)
      const side=w.solid[0]??w.sides[0]
      // An inside wall that is mostly glass or opening can be seen through, so a cut through the house leaves it standing
      const sheer=w.sides.length>1&&w.solid.length>1&&(cuts.some(c=>c.o.grid||c.o.panel)||
        cuts.reduce((t,c)=>t+(c.o.kind!=='door'&&c.o.height>1.8?c.o.width:0),0)>.55*length)
      const info=s=>({...(sheer&&{sheer}),room:s.room.id,...(space.has(s.room.id)&&{space:space.get(s.room.id)}),level:level.id,side:{room:s.room.id,normal:s.normal}})
      const base=info(side)
      const foot=side.room.void&&below?ceilingY(p,below):y
      if(w.rail){
        const trim=end=>{
          const d=w.inset(end,side.normal)
          if(Math.abs(d)>.035+EPS) return d
          return Math.abs(v[0])>.5?-.0325:.0325
        }
        const lo=trim(false),hi=length-trim(true)
        const deck=w.sides.find(s=>!s.room.void)??side
        const origin=add(a,deck.normal,w.sides.length>1?.035:0)
        const gaps=stairs.filter(t=>t.noHole&&t.to===level&&dot(t.exit,deck.normal)>.999&&
          Math.abs(dot(sub(t.end,a),deck.normal))<.05).map(t=>{
          const mid=dot(sub(t.end,a),v)
          return [mid-t.s.width/2,mid+t.s.width/2]
        }).sort((a,b)=>a[0]-b[0])
        let cursor=lo
        for(const [start,end] of [...gaps,[hi,hi]]){
          if(start>cursor+.065) railing(mesh,info(deck),add(origin,v,cursor),add(origin,v,Math.min(start,hi)),y,timber,metal)
          cursor=Math.max(cursor,end)
          if(cursor>=hi) break
        }
        continue
      }
      for(const sign of [1,-1]){
        const n=left(v).map(x=>x*sign)
        const s=w.solid.find(s=>dot(s.normal,n)>.99)
        const meta=s?info(s):base
        const finish=s?s.room.walls[s.edge]??s.room.wall:p.outside.wall
        function span(lo,hi,bottom,cap){
          if(hi-lo<EPS||cap-bottom<EPS) return
          const start=lo<EPS?w.inset(false,n):0,end=hi>length-EPS?w.inset(true,n):0
          const shape=(d,x,z)=>[loc(lo,n,0),loc(hi,n,0),loc(hi-z,n,d),loc(lo+x,n,d)]
          const plan=shape(half,start,end)
          // Split at the cut plane so both finish regions remain sealed for baking.
          const seam=cap===top?Math.max(bottom,cap-.003):cap
          // Where a wall above ends halfway along, the rest of this one has an open top. Cut there, so that each piece has one kind of top.
          const marks=cap===top?others.flatMap(r=>r.poly).filter(q=>Math.abs(dot(sub(q,a),n))<EPS).flatMap(q=>[-1,1].map(k=>dot(sub(q,a),v)+k*p.wall.outer/2))
            .filter(x=>x>lo+start+.05&&x<hi-end-.05).sort((x,y)=>x-y).filter((x,i,l)=>!i||x-l[i-1]>.01):[]
          const stops=[lo,...marks,hi]
          for(let i=1;i<stops.length;i++){
            const x0=stops[i-1],x1=stops[i],s0=i===1?start:0,s1=i===stops.length-1?end:0
            const piece=marks.length?[loc(x0,n,0),loc(x1,n,0),loc(x1-s1,n,half),loc(x0+s0,n,half)]:plan
            // Under a wall that goes on upstairs there is no top to finish, and a hairline would show in the seam
            const mid=loc((x0+x1)/2,n,0),covered=others.some(r=>!r.open&&r.poly.some((q,k)=>{
              const t=r.poly[(k+1)%r.poly.length],len=Math.hypot(...sub(t,q)),e=sub(t,q).map(c=>c/len),d=sub(mid,q),x=dot(d,e)
              return x>0&&x<len&&Math.abs(d[0]*e[1]-d[1]*e[0])<EPS
            }))
            mesh.prism({...meta,kind:'wall',finish},piece,bottom,covered?cap:seam)
            if(seam<cap&&!covered) mesh.prism({...meta,kind:'wall',name:'cut',finish:'cut'},piece,seam,cap)
          }
          if(!s||s.room.void||bottom>y+EPS) return
          const extend=x=>x?Math.sign(x)*.012:0
          const a0=lo+start,b0=hi-end
          if(b0-a0<.025) return
          const sections=[[0,.073,.012],[.073,.079,.009],[.079,.083,.006]]
          for(const [low,high,d] of sections){
            const poly=[loc(a0,n,half),loc(b0,n,half),loc(b0-extend(end)*d/.012,n,half+d),loc(a0+extend(start)*d/.012,n,half+d)]
            mesh.prism({...meta,kind:'trim',name:'skirting',finish:timber},poly,y+low,y+high,[v[0],0,v[1]])
          }
        }
        let cursor=0
        for(const {lo,hi,o} of cuts){
          if(lo<cursor||hi>length) continue
          span(cursor,lo,foot,top)
          if(!linked(o)) span(lo,hi,foot,y+o.sill)
          if(!high.has(o.id)) span(lo,hi,y+o.sill+o.height,top)
          cursor=hi
        }
        span(cursor,length,foot,top)
      }
      for(const cut of cuts) if(!linked(cut.o)){
        const c=high.get(cut.o.id)
        const o=c?{...cut.o,height:c.w.level.y+c.o.height-y-cut.o.sill}:cut.o
        opening(mesh,{...cut,o},info(cut.s),o.trim??timber,metal)
      }
    }
  }
  roof(p,mesh,walls)
  // A wall that a gable stands on has no top of its own to finish either
  const box=q=>[0,1,2].map(k=>{let a=Infinity,b=-Infinity;for(let i=k;i<q.positions.length;i+=3){a=Math.min(a,q.positions[i]);b=Math.max(b,q.positions[i])}return [a,b]})
  const boxes=new Map(),of=q=>boxes.get(q)??boxes.set(q,box(q)).get(q)
  const gables=mesh.parts.filter(q=>q.kind==='wall'&&/gable/.test(q.name))
  if(gables.length) for(const c of mesh.parts) if(c.finish==='cut'){
    const [x,y,z]=of(c),mid=[(x[0]+x[1])/2,(z[0]+z[1])/2]
    const g=gables.find(g=>{const [u,v,w]=of(g);return Math.abs(v[0]-y[1])<.01&&mid[0]>u[0]&&mid[0]<u[1]&&mid[1]>w[0]&&mid[1]<w[1]})
    if(g) c.finish=g.finish
  }
  for(const t of stairs) {
    const timber=t.s.finish??mesh.finish(p.trim,'trim')
    if(t.steps) flightMesh(mesh,t,timber,metal)
    else staircase(mesh,t,timber,metal)
    if(t.s.under&&t.steps&&(!t.kind||t.kind==='straight')){
      // They open towards the side with more floor
      const across=right(t.exit),mid=add(t.end,t.exit,-t.going*t.n/2)
      const free=k=>{let d=t.s.width/2+.1;while(d<4&&t.lower&&inside(add(mid,across,k*d),t.lower.poly)) d+=.1;return d}
      underStair(mesh,t,free(1)>=free(-1)?1:-1,timber)
    }
  }
  const points=p.rooms.flatMap(r=>r.poly)
  if(points.length){
    const min=k=>Math.min(...points.map(q=>q[k]))-3,max=k=>Math.max(...points.map(q=>q[k]))+3
    const lo=Math.min(...p.levels.map(l=>l.y))-.16
    mesh.prism({kind:'ground',room:null,level:p.levels[0].id,finish:p.outside.ground},
      [[min(0),min(1)],[max(0),min(1)],[max(0),max(1)],[min(0),max(1)]],lo-.06,lo)
  }
  return mesh.parts
}
