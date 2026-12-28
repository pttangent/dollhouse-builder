import {check} from '../index.js'
import {round} from './brief.js'
import {area,bounds} from './rooms.js'
import {aperture} from './daylight.js'

const list=x=>x==null?[]:Array.isArray(x)?x:[x]
const match=(r,keys)=>keys.some(k=>[r.id,r.use,r.use+'s',r.name].includes(k))
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const error=q=>q.level==='error'
const failure=(reason,zh)=>({reason,zh,plan:null})
const unpack=o=>o?.plan??o

function protectedParts(plan,keep){
  const keys=list(keep)
  const rooms=plan.rooms.filter(r=>r.by==='human'||match(r,keys)||
    plan.items.some(i=>i.room===r.id&&(i.by==='human'||keys.includes(i.id)))||
    plan.points?.some(i=>i.room===r.id&&i.by==='human'))
  const ids=new Set(rooms.map(r=>r.id))
  return {rooms,items:plan.items.filter(i=>ids.has(i.room)),
    openings:plan.openings.filter(o=>o.by==='human'||ids.has(o.room)||ids.has(o.to)||keys.includes(o.id))}
}

export function* retained(base,brief,lib){
  const p=unpack(base),locked=protectedParts(p,brief.keep)
  yield structuredClone(p)
  for(const o of p.openings){
    if(!o.to||locked.openings.includes(o)||![o.room,o.to].includes('kitchen')) continue
    for(const kind of ['arch','sliding','door']){
      if(kind===o.kind||kind==='door'&&o.width>1.2) continue
      const copy=structuredClone(p)
      const opening=copy.openings.find(t=>t.id===o.id)
      opening.kind=kind
      if(kind==='sliding') opening.open=.7
      else delete opening.open
      yield copy
    }
  }
  for(const r of p.rooms.filter(r=>!r.open&&!r.void&&!locked.rooms.includes(r))){
    for(const edge of neighbours(p,r)){
      const q=shift(p,r,edge,.45,lib,brief.keep)
      if(q) yield q
    }
  }
}

function neighbours(p,r){
  const edges=[]
  for(const [j,a] of r.poly.entries()){
    const c=r.poly[(j+1)%r.poly.length],k=a[0]===c[0]?0:1
    const lo=Math.min(a[1-k],c[1-k]),hi=Math.max(a[1-k],c[1-k])
    const joined=p.rooms.filter(t=>t!==r&&t.level===r.level&&!t.open&&t.poly.some((u,i)=>{
      const v=t.poly.at(i-1)
      return u[k]===a[k]&&v[k]===a[k]&&Math.min(u[1-k],v[1-k])<hi&&Math.max(u[1-k],v[1-k])>lo
    }))
    if(joined.length) edges.push({j,k,line:a[k],lo,hi,joined,sign:Math.sign(c[1-k]-a[1-k])*(k?-1:1)})
  }
  return edges.sort((a,b)=>b.hi-b.lo-(a.hi-a.lo))
}

// Change only shared partitions. World-space window centres must survive a shorter edge.
function shift(p,r,edge,delta,lib,keep){
  const {k,line,sign,joined}=edge,move=round(sign*delta)
  const q=structuredClone(p)
  const affected=[r,...joined]
  // A T junction can carry the same partition through several rooms.
  for(const t of affected){
    for(const side of neighbours(p,t).filter(e=>e.k===k&&e.line===line))
      for(const neighbour of side.joined) if(!affected.includes(neighbour)) affected.push(neighbour)
  }
  const oldArea=affected.reduce((n,t)=>n+area(t),0)
  let newArea=0
  for(const t of affected){
    const room=q.rooms.find(v=>v.id===t.id)
    for(const a of room.poly) if(a[k]===line) a[k]=round(line+move)
    newArea+=area(room)
    const {w,d}=bounds(room)
    if(Math.min(w,d)<(room.use==='hall'?1.2:room.use==='bathroom'?1.7:2.35)) return
    for(const o of q.openings.filter(o=>o.room===t.id)){
      const a=room.poly[o.edge],z=room.poly[(o.edge+1)%room.poly.length]
      const old=aperture(t,o),len=Math.abs(z[old.k]-a[old.k])
      const at=round(Math.abs(old.c-a[old.k]))
      if(len<o.width+.24||!o.to&&(old.line!==a[1-old.k]||Math.min(at,len-at)<o.width/2+.1)) return
      o.at=round(Math.max(o.width/2+.12,Math.min(len-o.width/2-.12,at)))
    }
    const moved=new Set()
    const depth=new Map((lib.items??lib).map(a=>[a.id,a.size]))
    for(const it of q.items.filter(i=>i.room===t.id)){
      const extent=(depth.get(it.asset)?.[it.yaw%180?2-k*2:k*2]??0)/2
      if(moved.has(it.on)||['wall','floor','rug'].includes(it.on)&&Math.abs(it.at[k*2]-line)<extent+.24){
        it.at[k*2]+=move
        moved.add(it.id)
      }
    }
  }
  if(Math.abs(newArea-oldArea)>.002||!same(protectedParts(p,keep),protectedParts(q,keep))) return
  if(!check(q,lib,{strict:true}).some(error)) return q
}

export function revise(input,brief,request,settings){
  const p=unpack(input),lib=settings.catalogue,keep=brief?.keep
  const req=typeof request==='string'?{room:request.match(/bedroom|living|study|kitchen|bathroom|臥室|卧室/i)?.[0]?.replace(/[臥卧]室/,'bedroom'),
    by:/smaller|shrink|縮小|缩小/i.test(request)?-.35:.35}:request
  const r=p.rooms.find(t=>match(t,[req.room??req.id??req.about]))
  if(!r) throw Error('Choose a room in the original house.')
  if(protectedParts(p,keep).rooms.some(t=>t.id===r.id)) throw Error('This room is marked keep.')
  for(const edge of neighbours(p,r)){
    if(req.edge!=null&&edge.j!==req.edge) continue
    const amount=req.area!=null?req.area-area(r):req.deltaArea??req.addArea
    const step=amount!=null?amount/(edge.hi-edge.lo):Number(req.by??req.delta??req.grow??.35)
    if(!Number.isFinite(step)) continue
    for(const fraction of [1,.75,.5,.25,.12]){
      const q=shift(p,r,edge,step*fraction,lib,keep)
      if(q&&(area(q.rooms.find(t=>t.id===r.id))-area(r))*step>0) return q
    }
  }
  throw Error('No shared wall can move without disturbing the fixed parts or blocking furniture.')
}

export function mix(first,second,selection={},settings={}){
  const a=unpack(first),b=unpack(second)
  if(!a?.rooms||!b?.rooms) return failure('Choose two furnished plans.','请选择两个已布置的方案。')
  const q=structuredClone(a),keep=[...list(selection.a),...list(selection.keep)]
  const take=list(selection.b??selection.take??'bedrooms')
  const donors=b.rooms.filter(r=>match(r,take))
  const incompatible=()=>failure('The selected rooms do not fit the walls, openings or furniture of the first plan.','选中的房间和第一个方案的墙、门窗或家具放不下。')
  if(!donors.length) return incompatible()
  for(const r of donors){
    const dest=q.rooms.find(t=>t.id===r.id)
    if(!dest||match(dest,keep)) return incompatible()
    const old=bounds(r),box=bounds(dest)
    const y=p=>p.levels.find(l=>l.id===(p===b?r:dest).level).y
    const items=structuredClone(b.items.filter(i=>i.room===r.id))
    for(const it of items){
      for(const [j,low,high] of [[0,'x','u'],[2,'z','v']]){
        const s=it.at[j]-old[low],end=old[high]-it.at[j]
        if(old[low]===box[low]&&old[high]===box[high]) continue
        it.at[j]=round(s<end?box[low]+s:box[high]-end)
      }
      it.at[1]=round(it.at[1]+y(q)-y(b))
    }
    q.items=q.items.filter(i=>i.room!==r.id).concat(items)
    for(const k of ['floor','wall','ceiling','walls']) dest[k]=structuredClone(r[k])
  }
  if(!same(protectedParts(a,keep),protectedParts(q,keep))||check(q,settings.catalogue,{strict:true}).some(error)) return incompatible()
  return {plan:q,why:[{about:take.join(', '),because:'The second plan’s furniture and finishes fit the first plan’s walls.',zh:'第二个方案的家具和饰面能放进第一个方案。'}]}
}
