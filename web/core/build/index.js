import {normalize} from '../plan.js'
import {layout,ceilingY} from '../layout.js'
import {check,context,inspect} from '../check.js'
import {assetsOf,body} from '../resolve.js'
import {add,sub,len,dot,unit,pairs,area,clip,range,inside,round,xz,xyz,front,yawOf,world,grid,EPS} from '../math.js'
import {doorKind,passage,clearWidth} from '../walk.js'

const fail=(message,hint)=>{throw Object.assign(Error(message),{hint})}
const room=(p,id)=>p.rooms.find(r=>r.id===id)??fail('Unknown room '+id,'Use a room id from get().plan.rooms.')
const level=(p,id)=>p.levels.find(l=>l.id===id)??fail('Unknown level '+id)
const all=p=>[...p.levels,...p.rooms,...p.openings,...p.stairs,...p.items]
function fresh(p,base){
  const used=new Set(all(p).map(o=>o.id))
  let id=base,n=2
  while(used.has(id)) id=base+'-'+n++
  return id
}
function edit(fn){
  return (input,args={},catalogue=[])=>{
    try{
      const p=normalize(input)
      const extra=fn(p,structuredClone(args),catalogue)
      const plan=normalize(p)
      if(args.loose) return {plan,...extra}
      const bad=check(plan,catalogue).find(q=>q.level==='error')
      if(bad) fail(bad.message.en,bad.fix?'Try '+JSON.stringify(bad.fix):'Check clearances, connected floors and wall lengths.')
      return {plan,...extra}
    }catch(e){
      return {error:(e.path?e.path+' · ':'')+e.message,hint:e.hint??'Check the room, edge and dimensions in metres.'}
    }
  }
}
const bounds=poly=>[[1,0],[0,1]].map(v=>range(poly,v))
const corner=poly=>bounds(poly).map(a=>a[0])
const centre=poly=>bounds(poly).map(([a,b])=>(a+b)/2)
const same=(a,b)=>len(sub(a,b))<EPS
function edgeOf(r,i){
  const a=r.poly[i],b=r.poly[(+i+1)%r.poly.length]
  if(!a||!Number.isInteger(+i)) fail('Unknown edge '+i+' of '+r.id)
  return {a,b,v:unit(sub(b,a)),length:len(sub(b,a)),axis:a[0]===b[0]?0:1}
}
function locate(r,q){
  for(const [edge] of r.poly.entries()){
    const {a,v,length}=edgeOf(r,edge),at=dot(sub(q,a),v)
    if(at>=-EPS&&at<=length+EPS&&same(add(a,v,at),q)) return {room:r.id,edge,at:round(at)}
  }
}
function rehome(point,id){
  const prefix=point.kind+':'+encodeURIComponent(point.room)+':'
  if(point.id.startsWith(prefix)) point.id=point.kind+':'+encodeURIComponent(id)+':'+point.id.slice(prefix.length)
  point.room=id
}
function refit(p,old,next){
  const ids=old.map(r=>r.id)
  for(const r of next){
    r.walls={}
    for(const [i,[a,b]] of pairs(r.poly).entries()){
      const q=add(a,sub(b,a),.5)
      for(const src of old){
        const t=locate(src,q)
        if(t){
          const paint=src.walls[t.edge]??src.wall
          if(paint!==r.wall) r.walls[i]=paint
          break
        }
      }
    }
  }
  for(const point of p.points??[]){
    if(!ids.includes(point.room)) continue
    const q=xz(point.at),target=next.find(r=>inside(q,r.poly)||locate(r,q))
    if(!target) fail('Move '+point.id+' clear of the edited wall.')
    rehome(point,target.id)
  }
  for(const it of p.items.filter(i=>ids.includes(i.room))){
    const target=next.find(r=>inside(xz(it.at),r.poly))
    if(!target) fail('Move '+it.id+' clear of the edited wall.')
    it.room=target.id
  }
  for(const o of p.openings){
    if(!ids.includes(o.room)&&!ids.includes(o.to)) continue
    const src=old.find(r=>r.id===o.room)??room(p,o.room)
    const {a,v}=edgeOf(src,o.edge),q=add(a,v,o.at)
    const match=next.map(r=>locate(r,q)).find(Boolean)
    if(!match) fail('Opening '+o.id+' would lose its wall.')
    if(ids.includes(o.room)) Object.assign(o,match)
    if(ids.includes(o.to)) o.to=match.room
  }
}
function reconnect(p){
  const geo=layout(p)
  for(const o of p.openings) delete o.to
  for(const {o,w} of geo.cuts){
    const other=w.sides.find(s=>s.room.id!==o.room)
    if(other) o.to=other.room.id
  }
  return geo
}
function shiftItems(p,shifts){
  for(const [id,by] of shifts) for(const i of p.items) if(i.on===id&&!shifts.has(i.id)) shifts.set(i.id,by)
  for(const i of p.items) if(shifts.has(i.id)){
    const [x,z]=add(xz(i.at),shifts.get(i.id))
    i.at=[round(x),i.at[1],round(z)]
  }
}
function pushRow(p,assets,shifts,axis,shift){
  if(!shift||!shifts.size) return
  const sign=Math.sign(shift),v=axis?[0,sign]:[sign,0],across=axis?[1,0]:[0,1]
  const row=p.items.filter(i=>i.on==='floor'&&assets.has(i.asset)).map(i=>{
    const b=body(i,assets.get(i.asset))
    return {b,along:range(b.foot,v),span:range(b.foot,across)}
  }).sort((a,b)=>a.along[0]-b.along[0])
  // Transfer the remaining travel through a row, preserving any existing gaps until contact.
  for(const {b,along,span} of row){
    const travel=(shifts.get(b.id)?.[axis]??0)*sign
    if(!travel) continue
    for(const {b:t,along:[start],span:[lo,hi]} of row){
      if(t.item.room!==b.item.room||t.top<=b.bottom||t.bottom>=b.top||
        (t.asset.mount==='rug')!==(b.asset.mount==='rug')||lo>=span[1]||hi<=span[0]||start<along[1]-EPS) continue
      const advance=travel+along[1]-start
      if(advance>(shifts.get(t.id)?.[axis]??0)*sign) shifts.set(t.id,v.map(x=>x*advance))
    }
  }
}
// An exposed party wall can grow thicker on either side of a move.
function reseat(p,geo,catalogue){
  const shifts=new Map(),assets=assetsOf(catalogue)
  for(const i of p.items){
    if(!['wall','floor'].includes(i.on)||!assets.has(i.asset)) continue
    const b=body(i,assets.get(i.asset))
    for(const w of geo.walls){
      const s=w.sides.find(s=>s.room.id===i.room)
      if(!s||w.rail||w.hidden) continue
      const q=sub(b.center,w.a),along=dot(q,w.v)
      if(along<0||along>w.length) continue
      const near=range(b.foot,s.normal)[0]-dot(w.a,s.normal)
      const gap=w.half-near,hang=i.on==='wall'&&dot(b.f,s.normal)>.9999
      if(Math.abs(gap)>.001&&Math.abs(gap)<=Math.abs(p.wall.outer-p.wall.inner)/2+.001&&(hang||gap>0)){
        shifts.set(i.id,add(shifts.get(i.id)??[0,0],s.normal,gap))
      }
    }
  }
  shiftItems(p,shifts)
}
export const roomMove=edit((p,{room:id,by},catalogue)=>{
  if(!Array.isArray(by)||by.length!==2||!by.every(Number.isFinite)) fail('Supply by as [x,z] in metres.')
  const r=room(p,id),move=q=>add(q,by).map(round)
  for(const s of p.stairs) if(s.from===r.level&&inside(s.at,r.poly)) s.at=move(s.at)
  for(const v of p.points??[]) if(v.room===id) v.at=xyz(move(xz(v.at)),v.at[1])
  r.poly=r.poly.map(move)
  shiftItems(p,new Map(p.items.filter(i=>i.room===id).map(i=>[i.id,by])))
  reseat(p,reconnect(p),catalogue)
})
export const openingMove=edit((p,{id,room,edge,at,width})=>{
  const o=p.openings.find(o=>o.id===id)??fail('Unknown opening '+id)
  Object.assign(o,{room:room??o.room,edge:edge??o.edge,at:at??o.at,width:width??o.width})
  reconnect(p)
})
export function itemMove(p,id,pos){
  const root=p.items.find(i=>i.id===id),moved=new Set([id])
  for(const key of moved) for(const i of p.items) if(i.on===key) moved.add(i.id)
  const turn=pos.yaw-root.yaw,c=Math.cos(turn*Math.PI/180),s=Math.sin(turn*Math.PI/180)
  const items=p.items.map(i=>{
    if(i===root) return {...i,...pos}
    if(!moved.has(i.id)) return i
    const [x,y,z]=i.at.map((v,j)=>v-root.at[j])
    const at=[x*c+z*s,y,z*c-x*s].map((v,j)=>round(pos.at[j]+v))
    return {...i,at,yaw:i.yaw+turn,room:pos.room}
  })
  return {plan:{...p,items},moved}
}
// Check only the changed geometry. Access routes are reported after release.
export function dragIssue(p,catalogue,{moved,rooms=[],opening}){
  for(const r of p.rooms.filter(r=>rooms.includes(r.id))){
    for(const t of p.rooms){
      if(t===r||t.level!==r.level) continue
      const pts=r.poly.concat(t.poly)
      if(grid(pts.map(q=>q[0]),pts.map(q=>q[1]),q=>inside(q,r.poly)&&inside(q,t.poly)).length) return 'rooms'
    }
  }
  const ctx=context(p,catalogue),affected=new Set(rooms)
  for(const o of p.openings){
    if(o.id!==opening&&!rooms.includes(o.room)&&!rooms.includes(o.to)) continue
    const cut=ctx.cuts.find(c=>c.o===o)
    if(!cut||cut.w.rail) return 'opening'
    const {w,lo,hi}=cut
    for(const s of w.sides) affected.add(s.room.id)
    const inset=end=>Math.max(w.half,...w.sides.map(s=>w.inset(end,s.normal)))
    if(lo<inset(false)-.001||hi>w.length-inset(true)+.001||
      w.cuts.some(c=>c!==cut&&c.lo<hi-.001&&c.hi>lo+.001)) return 'opening'
    if(doorKind(o)&&(!passage(o)||clearWidth(o)<.6-EPS)) return 'clearance'
  }
  let error
  for(const b of ctx.bodies){
    if(!moved?.has(b.id)&&!affected.has(b.item.room)) continue
    inspect(ctx,b,(code,ids,en,zh,fix,level)=>{
      if(level!=='warning'&&(!opening||ids.includes(opening))) error??=code
    })
    if(error) return error
  }
}
export const removeRoom=edit((p,{room:id},catalogue)=>{
  const r=room(p,id)
  p.stairs=p.stairs.filter(s=>s.from!==r.level||!inside(s.at,r.poly))
  if(p.points) p.points=p.points.filter(i=>i.room!==id)
  p.items=p.items.filter(i=>i.room!==id)
  p.openings=p.openings.filter(o=>o.room!==id)
  p.rooms=p.rooms.filter(t=>t!==r)
  reseat(p,reconnect(p),catalogue)
})
export const wallMove=edit((p,{room:id,edge,delta,by,to},catalogue)=>{
  const r=room(p,id),{axis,a,b}=edgeOf(r,edge),j=1-axis
  const shift=round((Array.isArray(to)?to[axis]:to??a[axis]+Number(delta??by))-a[axis])
  if(!Number.isFinite(Number(delta??by??(Array.isArray(to)?to[axis]:to)))) fail('Supply delta or to.')
  const spans=p.rooms.filter(t=>t.level===r.level).flatMap(t=>pairs(t.poly).map(([u,v],i)=>({t,u,v,i})))
    .filter(({u,v})=>u[axis]===a[axis]&&v[axis]===a[axis])
  let lo=Math.min(a[j],b[j]),hi=Math.max(a[j],b[j])
  const moving=new Set()
  // Include all collinear edges needed to keep T junctions square.
  for(let before=-1;before!==moving.size;){
    before=moving.size
    for(const s of spans){
      const l=Math.min(s.u[j],s.v[j]),h=Math.max(s.u[j],s.v[j])
      if(l>=hi-EPS||h<=lo+EPS) continue
      lo=Math.min(lo,l);hi=Math.max(hi,h);moving.add(s)
    }
  }
  for(const point of p.points??[]){
    const q=xz(point.at)
    if(Math.abs(q[axis]-a[axis])<EPS&&[...moving].some(s=>s.t.id===point.room&&
      q[j]>=Math.min(s.u[j],s.v[j])-EPS&&q[j]<=Math.max(s.u[j],s.v[j])+EPS))
      point.at[axis*2]=round(q[axis]+shift)
  }
  const vertices=new Set([...moving].flatMap(s=>[s.u,s.v]))
  const assets=assetsOf(catalogue),shifts=new Map()
  const {walls,cuts}=layout(p)
  for(const w of walls) for(const side of w.sides){
    if(![...moving].some(s=>s.t===side.room&&s.i===side.edge)) continue
    for(const it of p.items.filter(i=>i.room===side.room.id&&assets.has(i.asset))){
      const obj=body(it,assets.get(it.asset)),rel=obj.foot.map(q=>sub(q,w.a))
      const [start,end]=range(rel,w.v),near=range(rel,side.normal)[0]
      if(start>=w.length||end<=0||!['floor','wall','ceiling'].includes(it.on)) continue
      const sign=side.normal[axis],gap=near-w.half
      const travel=Math.abs(gap)<.065?shift:sign*Math.max(0,shift*sign-gap+.002)
      if(travel) shifts.set(it.id,axis?[0,travel]:[travel,0])
    }
  }
  pushRow(p,assets,shifts,axis,shift)
  shiftItems(p,shifts)
  for(const c of cuts) if(vertices.has(c.s.room.poly[c.o.edge])) c.o.at=round(c.o.at-shift*c.s.v[axis])
  for(const [t,u,v] of p.rooms.filter(t=>t.level===r.level).flatMap(t=>pairs(t.poly).map(([u,v])=>[t,u,v]))){
    if(vertices.has(u)!==vertices.has(v)&&u[axis]!==v[axis]){
      const dist=(vertices.has(u)?v:u)[axis]-a[axis]
      if(dist*(dist-shift)<=0) fail('The wall would cross a corner of '+t.id)
    }
  }
  for(const q of vertices) q[axis]=round(q[axis]+shift)
  reconnect(p)
})
export const windowsFor=edit((p,{room:id,edge,count=1,width,height=1.3,sill=.9,margin=.15,kind='window'})=>{
  const {length}=edgeOf(room(p,id),edge)
  if(!Number.isInteger(count)||count<1||count>100||margin<0) fail('Choose 1–100 windows and a non-negative margin.')
  width??=Math.min(1.5,(length-margin*(count+1))/count)
  const gap=(length-width*count)/(count+1)
  if(gap<margin-EPS) fail('Windows need more wall.','Reduce count, width or margin.')
  for(let i=0;i<count;i++) p.openings.push({room:id,edge,kind,width:round(width),height,sill,at:round(gap+width/2+i*(gap+width))})
})
function connect(p,r,b,door,catalogue){
  const w=layout(p).walls.filter(w=>w.sides.some(s=>s.room===r)&&w.sides.some(s=>s.room===b)).sort((a,b)=>b.length-a.length)[0]
  if(!w||w.length<.94) fail('A shared wall needs room for a passage.')
  const s=w.sides.find(s=>s.room===r),width=door?.width??Math.min(1,w.length-.24)
  const o={kind:'arch',width,height:2.1,sill:0,...door,room:r.id,edge:s.edge,to:b.id}
  p.openings.push(o)
  for(const f of [.5,.25,.75,.15,.85,.35,.65]){
    o.at=door?.at??round(s.start+width/2+.11+f*(w.length-width-.22))
    if(door?.at!=null||!check(p,catalogue).some(i=>i.level==='error')) break
  }
}
function divide(r,{axis,at,from,to,line}){
  if(line) [from,to]=line
  if(from&&to){
    axis=Math.abs(from[0]-to[0])<Math.abs(from[1]-to[1])?'x':'z'
    at=from[axis==='x'?0:1]
  }
  if(!['x','z'].includes(axis)||!Number.isFinite(at)) fail('Use axis x or z and an absolute at, or from and to points.')
  const a=axis==='x'?[at,0]:[0,at],b=axis==='x'?[at,1]:[-1,at]
  return [1,-1].map(sign=>{
    const poly=clip(r.poly,a,b,sign).map(q=>q.map(round))
    if(poly.length<4||Math.abs(area(poly))<.1) fail('Draw the line through the room interior.')
    return poly
  })
}
export const split=edit((p,args,catalogue)=>{
  const r=room(p,args.room),old=structuredClone(r),[a,b]=divide(r,args)
  const id=args.id??args.newId??fresh(p,r.id+'-part')
  const other={...r,id,name:args.name??id,use:args.use??'room',poly:b}
  r.poly=a;p.rooms.push(other)
  refit(p,[old],[r,other])
  if(args.door!==false) connect(p,r,other,args.door,catalogue)
})
export const join=edit((p,args)=>{
  const a=room(p,args.room??args.a),b=room(p,args.other??args.b??args.to)
  if(a===b||a.level!==b.level||!!a.void!==!!b.void||!!a.open!==!!b.open) fail('Choose adjacent rooms of the same type and level.')
  const old=[structuredClone(a),structuredClone(b)]
  const {walls}=layout(p),edges=[],remove=new Set()
  let shared=false
  for(const w of walls){
    const sides=w.sides.filter(s=>s.room===a||s.room===b)
    if(!sides.length) continue
    if(sides.length===2){
      shared=true
      for(const c of w.cuts) remove.add(c.o)
    }else{
      const s=sides[0]
      edges.push(dot(w.v,s.v)*area(s.room.poly)>0?[w.a,w.b]:[w.b,w.a])
    }
  }
  if(!shared) fail('These rooms do not share a wall.')
  const [start,end]=edges.pop(),poly=[start]
  let q=end
  while(!same(q,start)){
    poly.push(q)
    const i=edges.findIndex(([v])=>same(q,v))
    if(i<0) fail('The outlines do not meet.')
    q=edges.splice(i,1)[0][1]
  }
  if(edges.length) fail('Joining would enclose a hole.')
  a.poly=poly.filter((q,i)=>{
    const prev=poly.at(i-1),next=poly[(i+1)%poly.length]
    if(prev[0]!==next[0]&&prev[1]!==next[1]) return true
    const paint=v=>{
      for(const r of old){
        const t=locate(r,add(q,sub(v,q),.5))
        if(t) return r.walls[t.edge]??r.wall
      }
    }
    return paint(prev)!==paint(next)
  })
  p.rooms.splice(p.rooms.indexOf(b),1)
  p.openings=p.openings.filter(o=>!remove.has(o))
  refit(p,old,[a])
})

function transform(p,{room:id,axis='x',degrees=0,pivot},reflect){
  const group=id?[room(p,id)]:p.rooms
  if(!group.length) fail('Select at least one room.')
  if(degrees%90||!['x','z'].includes(axis)) fail('Use a multiple of 90 degrees and axis x or z.')
  const c=pivot??centre(group.flatMap(r=>r.poly))
  const rotate=q=>{
    const [x,z]=q
    return world([0,0],front(degrees),reflect&&axis==='x'?-x:x,reflect&&axis==='z'?-z:z)
  }
  const map=q=>add(c,rotate(sub(q,c))).map(round)
  for(const it of [...p.items,...p.stairs]){
    const stair=!it.asset,q=stair?it.at:xz(it.at)
    if(stair?!group.some(r=>r.level===it.from&&inside(q,r.poly)):!group.some(r=>r.id===it.room)) continue
    it.at=stair?map(q):xyz(map(q),it.at[1])
    it.yaw=round(yawOf(rotate(front(it.yaw))))
    if(reflect&&stair) it.hand=-(it.hand??1)
  }
  for(const v of p.points??[]) if(group.some(r=>r.id===v.room)) v.at=xyz(map(xz(v.at)),v.at[1])
  for(const r of group) r.poly=r.poly.map(map)
}
export const mirror=edit((p,args)=>transform(p,args,true))
export const turnRoom=edit((p,args)=>transform(p,{degrees:args.turn??args.yaw??90,...args},false))

function translate(p,at,dy){
  const offset=sub(at,corner(p.rooms[0].poly))
  const move=q=>add(q,offset).map(round)
  p.rooms[0].poly=p.rooms[0].poly.map(move)
  for(const i of [...p.items,...p.points??[]]) i.at=xyz(move(xz(i.at)),round(i.at[1]+dy))
}
function remount(p,ids){
  for(const w of layout(p).walls) for(const s of w.sides){
    for(const i of p.items.filter(i=>ids.has(i.room)&&i.room===s.room.id&&i.on==='wall')){
      const q=xz(i.at),t=dot(sub(q,w.a),w.v)
      if(t<0||t>w.length||dot(front(i.yaw),s.normal)<.999||Math.abs(dot(sub(q,w.a),s.normal))>.3) continue
      i.at=xyz(add(add(w.a,w.v,t),s.normal,w.half),i.at[1]).map(round)
    }
  }
}
export const takeRoom=edit((p,{room:id})=>{
  const r=room(p,id),l=level(p,r.level)
  if(r.void) fail('A void has no floor to furnish.')
  p.openings=layout(p).cuts.filter(c=>c.w.sides.some(s=>s.room===r)).map(c=>{
    const o={...c.o,...locate(r,c.center)}
    delete o.to
    if(o.kind==='tall'){o.kind='window';o.height=l.height-o.sill-.1}
    return o
  })
  if(p.points) p.points=p.points.filter(i=>i.room===id)
  p.items=p.items.filter(i=>i.room===id)
  p.rooms=[r];p.stairs=[];p.levels=[l];p.name=r.name
  translate(p,[0,0],-l.y);l.y=0
  remount(p,new Set([id]))
  return {block:p}
})
export const dropRoom=edit((p,args,catalogue)=>{
  const block=normalize(args.block?.plan??args.block??args.plan)
  if(block.rooms.length!==1) fail('Use a single-room block from takeRoom.')
  const r=block.rooms[0],src=level(block,r.level),dst=level(p,args.level??p.levels[0].id)
  transform(block,{degrees:args.turn??args.yaw??0,axis:args.mirror===true?'x':args.mirror},!!args.mirror)
  translate(block,args.at??[0,0],dst.y-src.y)
  const rename=new Map(),existing=new Set(p.rooms.map(r=>r.id))
  for(const o of [r,...block.openings,...block.items]){
    const old=o.id
    o.id=fresh(p,o===r?args.id??old:old)
    rename.set(old,o.id)
    if(o===r) p.rooms.push(o)
    else if(o.asset) p.items.push(o)
    else p.openings.push(o)
  }
  r.level=dst.id
  for(const point of block.points??[]){
    rehome(point,r.id)
    const base=point.id
    p.points??=[]
    for(let n=2;p.points.some(v=>v.id===point.id);n++) point.id=base+'-'+n
    p.points.push(point)
  }
  for(const o of [...block.items,...block.openings]){
    o.room=r.id
    if(o.on==='ceiling') o.at[1]=ceilingY(p,dst)
    else if(rename.has(o.on)) o.on=rename.get(o.on)
    delete o.to
  }
  remount(p,new Set([...existing,r.id]))
  const shared=layout(p).walls.filter(w=>w.sides.length===2&&w.sides.some(s=>s.room===r))
  if(shared.length&&args.connect!==false&&!shared.some(w=>w.cuts.some(c=>!['window','glass','tall'].includes(c.o.kind)))){
    const w=shared.sort((a,b)=>b.length-a.length)[0]
    connect(p,r,w.sides.find(s=>s.room!==r).room,args.door,catalogue)
  }
})
export {loft} from './stairs.js'
