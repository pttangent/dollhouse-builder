import {attribution,creditText} from '../core/credits.js'
import {layout} from '../core/layout.js'
import {inside,rad} from './geometry.js'

export function openingName(plan,o,t) {
  const kind={door:['门','Door'],window:['窗','Window'],arch:['拱门','Arch'],glass:['玻璃隔断','Glass'],
    'double-door':['双开门','Double door'],sliding:['推拉门','Sliding door'],french:['法式门','French door']}[o.kind]
  const index=plan.openings.filter(p=>p.kind===o.kind).indexOf(o)+1
  const from=plan.rooms.find(r=>r.id===o.room)
  const wall=layout(plan).cuts.find(c=>c.o===o)?.w
  const to=plan.rooms.find(r=>r.id===o.to)??wall?.sides.find(s=>s.room!==from)?.room
  return t(...kind)+' '+index+' · '+(from?.name??o.room)+(to?' → '+to.name:'')
}

// Clip each edge to the wall span before measuring a rotated footprint.
export function clearances(plan,item,asset) {
  const [width,,depth]=asset.size,angle=item.yaw*rad,s=Math.sin(angle),c=Math.cos(angle)
  const foot=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
    const x=u*width/2,z=(v+Number(asset.mount==='wall'))*depth/2
    return [item.at[0]+c*x+s*z,item.at[2]+c*z-s*x]
  })
  const result={}
  for (const w of layout(plan).walls) {
    const side=w.sides.find(side=>side.room.id===item.room)
    if (!side || w.hidden) continue
    const [nx,nz]=side.normal,key=nx>0?'west':nx<0?'east':nz>0?'north':'south'
    const axis=nx?1:0,min=Math.min(w.a[axis],w.b[axis]),max=Math.max(w.a[axis],w.b[axis])
    for (let i=0;i<4;i++) {
      const p=foot[i],q=foot[(i+1)%4]
      const delta=q[axis]-p[axis]
      for (const k of [0,(min-p[axis])/delta,(max-p[axis])/delta]) {
        if (!(k>=0 && k<=1)) continue
        const u=p[axis]+k*delta
        if (u<min-1e-6 || u>max+1e-6) continue
        const distance=nx*(p[0]+k*(q[0]-p[0])-w.a[0])+nz*(p[1]+k*(q[1]-p[1])-w.a[1])-w.half
        if (distance>=-.002) result[key]=Math.min(result[key]??Infinity,Math.max(0,distance))
      }
    }
  }
  return result
}

export function fitLimit(plan,room,selected,assets) {
  if (!room) return ()=>false
  const level=plan.levels.find(l=>l.id===room.level)
  const across=k=>Math.max(...room.poly.map(p=>p[k]))-Math.min(...room.poly.map(p=>p[k]))-plan.wall.outer
  let w=across(0),d=across(1)
  const base=assets.get(selected?.asset)
  const tops=plan.items.filter(i=>i.room===room.id && (!base?.tops || i.id===selected.id))
    .flatMap(i=>assets.get(i.asset)?.tops??[])
  if (base && selected.room===room.id) {
    const c=clearances(plan,selected,base)
    w=base.size[0]+2*Math.min(c.west??0,c.east??0)
    d=base.size[2]+2*Math.min(c.north??0,c.south??0)
  }
  return a=>{
    const [x,y,z]=a.size
    if (y>level.height) return false
    const fits=(u,v)=>x<=u && z<=v || z<=u && x<=v
    if (a.mount==='surface') return tops.some(t=>fits(t.x[1]-t.x[0],t.z[1]-t.z[0]))
    if (a.mount==='wall') return !room.open && x<=Math.max(w,d)
    if (a.mount==='ceiling' && room.open) return false
    return fits(w,d)
  }
}

export function credits(plan,assets,finishes) {
  return plan.name+' · 素材清单 / Credits\n\n'+creditText(attribution(plan,assets,finishes))+'\n'
}

export function similar(asset,assets) {
  const cost=a=>a.size.reduce((n,v,i)=>n+Math.abs(v-asset.size[i]),0)
  return [...assets.values()].filter(a=>a.id!==asset.id && a.category===asset.category && a.mount===asset.mount)
    .sort((a,b)=>cost(a)-cost(b))
}

export function roomOf(plan,i) {
  const old=plan.rooms.find(r=>r.id===i.room)
  return plan.rooms.find(r=>r.level===old?.level && !r.void && inside([i.at[0],i.at[2]],r.poly))??old
}
