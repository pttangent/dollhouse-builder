import {add,inside,range,right,dot,sub,unit} from './math.js'
import {seat,chair,bed,appliance,labels} from './resolve.js'
import {rules,sofa} from './rules.js'
import {flights} from './build/stairs.js'
import {context} from './check.js'
import {normalize} from './plan.js'

export const doorKind=o=>['arch','door','double-door','french','sliding'].includes(o.kind)
export const passage=o=>doorKind(o)&&o.sill<.035&&o.height>=(o.kind==='arch'?1.98:2.025)
export const clearWidth=o=>(o.width-(o.kind==='arch'?0:.09))/(o.kind==='sliding'?2:1)

const gapPoint=(q,foot)=>Math.min(...foot.map((a,i)=>{
  const v=sub(foot[(i+1)%foot.length],a),t=Math.max(0,Math.min(1,dot(sub(q,a),v)/(dot(v,v)||1)))
  return Math.hypot(...sub(q,add(a,v,t)))
}))

// Rounded corners matter at doors.
function raster(rooms,walls,stairs,bodies,l,visitor,body=rules.passage.value,columns=[]){
  const radius=visitor==='dog'?.15:body/2
  const height=visitor==='dog'?.55:1.98
  const points=rooms.flatMap(r=>r.poly)
  const [x,x1]=range(points,[1,0]),[z,z1]=range(points,[0,1])
  const step=Math.max(visitor ? .075 : .04,Math.sqrt((x1-x)*(z1-z)/(visitor?100000:1500000)),(x1-x)/30000,(z1-z)/30000)
  const nx=Math.ceil((x1-x)/step)+2,nz=Math.ceil((z1-z)/step)+2
  const cells=new Int32Array(nx*nz),ids=new Int32Array(nx*nz)
  const tight=visitor&&new Uint8Array(cells.length),pad=radius+(visitor ? .105 : 0)
  const pos=i=>[x+(i%nx-.5)*step,z+(Math.floor(i/nx)-.5)*step]
  for(let j=1;j<nz-1;j++) for(let i=1;i<nx-1;i++){
    const k=j*nx+i,q=pos(k),index=rooms.findIndex(r=>inside(q,r.poly))
    if(index>=0){cells[k]=-1; ids[k]=index+1}
  }
  function bounds(p,rx,rz,fn){
    const i0=Math.max(1,Math.ceil((p[0]-rx-x)/step+.5)),i1=Math.min(nx-2,Math.floor((p[0]+rx-x)/step+.5))
    const j0=Math.max(1,Math.ceil((p[1]-rz-z)/step+.5)),j1=Math.min(nz-2,Math.floor((p[1]+rz-z)/step+.5))
    for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++) fn(j*nx+i,x+(i-.5)*step-p[0],z+(j-.5)*step-p[1])
  }
  function block(c,f,w,d){
    const rx=Math.abs(f[1])*w/2+Math.abs(f[0])*d/2+pad
    const rz=Math.abs(f[0])*w/2+Math.abs(f[1])*d/2+pad
    bounds(c,rx,rz,(k,x,z)=>{
      const dx=Math.max(0,Math.abs(x*f[1]-z*f[0])-w/2)
      const dz=Math.max(0,Math.abs(x*f[0]+z*f[1])-d/2)
      if(dx*dx+dz*dz<(radius-.0001)**2) cells[k]=0
      else if(tight&&dx*dx+dz*dz<pad*pad) tight[k]=1
    })
  }
  for(const w of walls){
    if(w.hidden) continue
    let start=0
    const wall=end=>{if(end>start) block(add(w.a,w.v,(start+end)/2),w.v,2*w.half,end-start)}
    for(const {o,lo,hi,s} of w.cuts) if(passage(o)){
      const frame=o.kind==='arch'?0:.045
      const gap=clearWidth(o)
      const begin=o.kind==='sliding'&&dot(right(s.normal),w.v)<0?hi-frame-gap:lo+frame
      wall(begin); start=begin+gap
    }
    wall(w.length)
  }
  for(const b of bodies) if(b.asset.mount!=='rug'&&!b.asset.step&&b.bottom<l.y+height&&b.top>l.y+.025) block(b.center,b.f,b.w,b.d)
  for(const c of columns) if(c.level===l.id) block(c.at,[0,1],c.size,c.size)
  for(const t of stairs){
    if(t.from!==l&&t.to!==l||t.to===l&&t.noHole) continue
    if(!t.steps){block(add(t.s.at,t.f,t.run/2),t.f,t.s.width+(t.to===l?.25:0),t.run);continue}
    for(const {poly,height:y} of t.steps){
      if(t.from===l&&y-.06>=height&&t.kind==='spiral') continue
      const f=unit(sub(poly[1],poly[0])),r=right(f)
      const [a,b]=range(poly,f),[c,d]=range(poly,r)
      block(add(f.map(v=>v*(a+b)/2),r,(c+d)/2),f,d-c,b-a)
    }
  }
  if(visitor) return {l,rooms,step,nx,cells,ids,pos,tight,bounds}
  // Reuse the fixed floor mask when testing successive candidate poses.
  const original=cells.slice(),queue=new Int32Array(cells.length)
  return function flood(extra){
    cells.set(original)
    if(extra&&extra.bottom<l.y+1.98&&extra.top>l.y+.025) block(extra.center,extra.f,extra.w,extra.d)
    let count=0
    const pop=[0],roomSets=rooms.map(()=>new Set())
    for(let k=0;k<cells.length;k++) if(cells[k]===-1){
      let n=1
      queue[0]=k; cells[k]=++count
      for(let i=0;i<n;i++){
        const j=queue[i]
        roomSets[ids[j]-1].add(count)
        if(cells[j-1]===-1){queue[n++]=j-1;cells[j-1]=count}
        if(cells[j+1]===-1){queue[n++]=j+1;cells[j+1]=count}
        if(cells[j-nx]===-1){queue[n++]=j-nx;cells[j-nx]=count}
        if(cells[j+nx]===-1){queue[n++]=j+nx;cells[j+nx]=count}
      }
      pop[count]=n
    }
    const at=(p,r=.16)=>{
      const hits=new Set()
      bounds(p,r,r,(i,x,z)=>{if(cells[i]>0&&x*x+z*z<=r*r) hits.add(cells[i])})
      return hits
    }
    return {l,rooms,pop,roomSets,at}
  }
}

// A home may be snug. Where 60 cm fails and a person still gets through sideways, it is advice.
const SNUG=.45
export function walk(ctx,issue,cache=new Map(),extra,strict){
  const found=[]
  route(ctx,(...a)=>found.push(a),cache,extra,rules.passage.value)
  if(strict||extra||!found.length) return found.forEach(a=>issue(...a))
  const still=new Set()
  route(ctx,(code,ids)=>still.add(code+ids.join()),new Map(),null,SNUG)
  for(const [code,ids,en,zh,fix] of found){
    if(still.has(code+ids.join())) issue(code,ids,en,zh,fix)
    else issue(code,ids,'Snug: '+Math.round(SNUG*100)+' cm fits, 60 is easier. '+en,'有点挤：'+Math.round(SNUG*100)+' 厘米能过，60 厘米更好走。'+zh,fix,'warning')
  }
}

function route(ctx,issue,cache,extra,bodyWidth){
  const {p,walls,cuts}=ctx,stairs=flights(p,ctx.stairs)
  const bodies=extra?[...ctx.bodies,extra]:ctx.bodies
  const width=Math.round(bodyWidth*100),reach=bodyWidth/2+.09
  const grids=new Map(),edges=new Map()
  const link=(a,b)=>{
    if(!edges.has(a)) edges.set(a,new Set())
    edges.get(a).add(b)
  }
  for(const l of [...p.levels].sort((a,b)=>a.y-b.y)){
    const rooms=p.rooms.filter(r=>r.level===l.id&&!r.void)
    if(!rooms.length) continue
    if(!cache.has(l)) cache.set(l,{flood:raster(rooms,walls.filter(w=>w.level===l),stairs,ctx.bodies,l,undefined,bodyWidth,p.columns)})
    const layer=cache.get(l)
    if(extra&&extra.bottom<l.y+l.height&&extra.top>l.y+.025){
      layer.clean=null
      grids.set(l,layer.flood(extra))
    }else grids.set(l,layer.clean??=layer.flood())
  }
  if(!grids.size) return
  // Name what stands there, so that an agent knows which thing to move
  const near=(q,r,own)=>{
    const hit=bodies.filter(b=>b.id!==own&&b.asset.mount!=='rug'&&b.item.on==='floor'&&!b.asset.step&&
      b.item.room===r.id&&gapPoint(q,b.foot)<reach).map(b=>b.id).slice(0,3)
    return hit.length?' Near it: '+hit.join(', ')+'.':''
  }
  const node=(l,i)=>l.id+'#'+i
  for(const t of stairs){
    const a=grids.get(t.from)?.at(add(t.s.at,t.forward??t.f,-.4),.2)
    const b=grids.get(t.to)?.at(add(t.end,t.exit??t.f,.4),.2)
    if(!a?.size||!b?.size||t.s.width<.8){
      const foot=add(t.s.at,t.forward??t.f,-.4),head=add(t.end,t.exit??t.f,.4)
      const where=!a?.size?['foot',foot]:!b?.size?['top',head]:null
      issue('landing',[t.s.id],where?`Keep 80 cm of clear floor at the ${where[0]} of the stair, around [${where[1].map(v=>v.toFixed(1))}].${p.rooms.map(r=>near(where[1],r)).join('')}`:'Make the stair at least 80 cm wide.',
        where?`楼梯${where[0]==='foot'?'下端':'上端'}需要留出 80 厘米空地。`:'楼梯至少 80 厘米宽。')
    }else for(const i of a) for(const j of b){
      link(node(t.from,i),node(t.to,j)); link(node(t.to,j),node(t.from,i))
    }
  }
  const [ground,g]=grids.entries().next().value
  const entry=cuts.find(c=>c.w.level===ground&&c.w.sides.length===1&&passage(c.o))
  const root=entry?g.at(add(entry.center,entry.s.normal,.38),.28):g.roomSets[0]
  const best=[...root].sort((a,b)=>g.pop[b]-g.pop[a])[0]
  const seen=new Set(best?[node(ground,best)]:[])
  for(const key of seen) for(const next of edges.get(key)??[]) seen.add(next)
  for(const [l,grid] of grids){
    const reached=set=>[...set].some(i=>seen.has(node(l,i)))
    for(const [i,r] of grid.rooms.entries()){
      if(!reached(grid.roomSets[i])){
        const w=walls.find(w=>w.level===l&&w.sides.some(s=>s.room===r)&&w.sides.length>1&&w.length>1.2&&!w.cuts.length)
        const s=w?.sides.find(s=>s.room===r)
        const fix=s?{cmd:'opening',kind:'arch',room:r.id,edge:s.edge,at:s.start+w.length/2,width:1}:undefined
        const doors=cuts.filter(c=>c.w.level===l&&passage(c.o)&&c.w.sides.some(s=>s.room===r))
        const what=doors.map(c=>near(c.center,r)||c.w.sides.map(s=>near(c.center,s.room)).join('')).join('')
        issue('unreachable',[r.id],`No ${width} cm route from the entrance. ${doors.length?'Widen the narrow spot.':'It has no door or arch.'}${what}`,`从入口没有 ${width} 厘米宽的通路，请连通房间或加宽通道。`,fix)
        continue
      }
      for(const b of bodies.filter(b=>b.item.room===r.id)){
        const a=b.asset
        const couch=sofa(a)
        if(!couch&&!seat(a)&&!bed(a)&&!appliance(a)) continue
        const base=bodies.find(t=>t.id===b.item.on)??b
        const access=(dir,depth,width)=>{
          for(let x=-width/2+.12;x<=width/2-.1;x+=.12){
            if(reached(grid.at(add(add(base.center,dir,depth/2+reach),right(dir),x),.13))) return true
          }
          return reached(grid.at(add(base.center,dir,depth/2+reach),.13))
        }
        const side=()=>access(base.r,base.w,base.d)||access(base.r.map(x=>-x),base.w,base.d)
        // The outside seats can also be approached around the front corners.
        const end=()=>[-1,1].some(sign=>reached(grid.at(add(add(base.center,base.f,base.d/2+reach),
          base.r,sign*Math.max(0,base.w/2-bodyWidth/2)),.16)))
        const ok=couch?side()||end():bed(a)?side():access(base.f,base.d,base.w)||((chair(a)||b.top-l.y<.55&&!appliance(a))&&(side()||access(base.f.map(v=>-v),base.d,base.w)))
        if(!ok) issue('access',[b.id,r.id],`No ${width} cm path to ${couch?'either end of the sofa':bed(a)?'the bedside':'the front'}.${near(add(base.center,base.f,base.d/2+reach),r,base.id)}`,
          `没有 ${width} 厘米宽的通路到达${couch?'沙发两端':bed(a)?'床边':'正面'}。`,{cmd:'move',id:b.id,centre:true})
      }
    }
  }
}

// Raster indices are local to a storey. Only stair landings link two storeys.
// Every floor and the stairs between them, as one net to walk on
export function footways(input,catalogue=[],visitor='person'){
  const p=normalize(input),ctx=context(p,catalogue),stairs=flights(p,ctx.stairs)
  const {bodies,walls}=ctx,grids=new Map(),links=new Map()
  let size=0
  for(const l of [...p.levels].sort((a,b)=>a.y-b.y)){
    const rooms=p.rooms.filter(r=>r.level===l.id&&!r.void)
    if(!rooms.length) continue
    const g=raster(rooms,walls.filter(w=>w.level===l),stairs,bodies,l,visitor,undefined,p.columns)
    g.offset=size
    size+=g.cells.length
    grids.set(l.id,g)
  }
  if(!size) return null
  const layers=[...grids.values()].reverse()
  const grid=k=>layers.find(g=>g.offset<=k)
  const xyz=([x,z],y)=>[x,y,z]
  const near=(g,q,r,room)=>{
    let best=Infinity,node=-1
    g?.bounds(q,r,r,(k,x,z)=>{
      if(!g.cells[k]||room&&g.rooms[g.ids[k]-1]?.id!==room) return
      const d=x*x+z*z,cost=d+(g.tight[k] ? .36 : 0)
      if(d<=r*r&&cost<best){best=cost;node=k+g.offset}
    })
    return node
  }
  for(const t of stairs){
    const a=near(grids.get(t.from.id),add(t.s.at,t.forward??t.f,-.46),.28)
    const b=near(grids.get(t.to.id),add(t.end,t.exit??t.f,.46),.28)
    if(a<0||b<0) continue
    const via=t.steps?[...t.steps].reverse().map(s=>xyz(s.center,t.from.y+s.height)):
      Array.from({length:t.n-1},(_,i)=>xyz(add(t.s.at,t.f,(i+.5)*t.going),t.from.y+(i+1)*t.step))
    via.unshift(xyz(t.s.at,t.from.y))
    via.push(xyz(t.end,t.to.y))
    links.set(a,{to:b,via})
    links.set(b,{to:a,via:[...via].reverse()})
  }
  const queue=new Int32Array(size),parent=new Int32Array(size)
  function path(start,end,wide=true){
    parent.fill(-1)
    let count=1
    queue[0]=parent[start]=start
    for(let j=0;j<count&&parent[end]===-1;j++){
      const k=queue[j],g=grid(k),i=k-g.offset,n=g.nx
      const push=(v,link=false)=>{
        if(wide&&!link&&v!==end&&g.tight[v-g.offset]) return
        if(parent[v]===-1){parent[v]=k;queue[count++]=v}
      }
      for(const d of [-1,1,-n,n]) if(g.cells[i+d]) push(k+d)
      for(const dx of [-1,1]) for(const dz of [-n,n])
        if(g.cells[i+dx]&&g.cells[i+dz]&&g.cells[i+dx+dz]) push(k+dx+dz)
      if(links.has(k)) push(links.get(k).to,true)
    }
    if(parent[end]<0) return wide?path(start,end,false):null
    const walk=[]
    for(let k=end;k!==start;k=parent[k]) walk.push(k)
    return walk.reverse()
  }
  function xyzOf(k){
    const g=grid(k),i=k-g.offset
    return {at:xyz(g.pos(i),g.l.y),tight:!!g.tight[i],level:g.l.id,room:g.rooms[g.ids[i]-1]?.id}
  }
  // The biggest floor one can reach without a jump. A gap under a table is not on it.
  function mainland(){
    const mark=new Int32Array(size)
    let best=0,most=0,id=0
    for(const g of layers) for(let i=0;i<g.cells.length;i++) if(g.cells[i]&&!mark[i+g.offset]){
      let count=1
      queue[0]=i+g.offset; mark[queue[0]]=++id
      const push=v=>{if(!mark[v]){mark[v]=id;queue[count++]=v}}
      for(let j=0;j<count;j++){
        const k=queue[j],h=grid(k),q=k-h.offset
        for(const d of [-1,1,-h.nx,h.nx]) if(h.cells[q+d]) push(k+d)
        if(links.has(k)) push(links.get(k).to)
      }
      if(count>most){most=count;best=id}
    }
    return k=>mark[k]===best
  }
  return {p,ctx,grids,layers,links,near,path,xyzOf,mainland}
}

export function dailyRound(input,catalogue=[],visitor='person'){
  const points=[],stops=[],missed=[],net=footways(input,catalogue,visitor)
  if(!net) return {points,stops,missed}
  const {p,ctx,grids,layers,links,near,path,xyzOf}=net,{bodies,cuts}=ctx
  const targets=[]
  const rooms=p.rooms.filter(r=>!r.void)
  function target(r,b){
    const g=grids.get(r.level),id=b?.id??r.id
    const center=[[1,0],[0,1]].map(f=>range(r.poly,f).reduce((a,b)=>(a+b)/2))
    const q=b&&!bed(b.asset)?add(b.center,b.f,b.d/2+.45):b?.center??center
    const rad=b?Math.hypot(b.w,b.d)/2+1:Math.max(...r.poly.map(a=>Math.hypot(...sub(a,q))))
    const k=near(g,q,rad,r.id)
    targets.push({k,id})
  }
  for(const [uses,test] of [
    [['bedroom'],bed],[['bathroom','bath'],a=>/toilet|shower|washbasin/.test(labels(a))],
    [['kitchen'],appliance],[['study'],a=>/desk/.test(labels(a))],[['living'],sofa]
  ]){
    const room=rooms.find(r=>uses.includes(r.use))
    const b=bodies.find(b=>b.item.room===room?.id&&test(b.asset))??bodies.find(b=>test(b.asset))
    const r=rooms.find(r=>r.id===b?.item.room)??room
    if(r) target(r,b)
  }
  if(targets.length<2) for(const r of rooms) if(!targets.some(t=>t.id===r.id)) target(r)
  const ground=layers.at(-1),entry=cuts.find(c=>c.w.level===ground.l&&c.w.sides.length===1&&passage(c.o))
  let current=entry?near(ground,add(entry.center,entry.s.normal,.5),.5):-1
  if(current<0) current=ground.cells.findIndex((v,i)=>v&&!ground.tight[i])
  if(current<0) current=ground.cells.findIndex(Boolean)
  function visit(k){
    const {at,tight}=xyzOf(k)
    points.push({at,tight})
  }
  if(current>=0) visit(current)
  for(const {id,k} of targets){
    const route=current>=0&&k>=0&&path(current,k)
    if(!route){missed.push(id);continue}
    for(const next of route){
      const link=links.get(current)
      if(link?.to===next) for(const at of link.via) points.push({at,tight:false})
      visit(next)
      current=next
    }
    stops.push({id,index:points.length-1})
  }
  return {points,stops,missed}
}
