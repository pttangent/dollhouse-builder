import {normalize} from './plan.js'
import {flights,stairFit,stairContact} from './build/stairs.js'
import {layout,ceilingY,OUTSIDE,yard} from './layout.js'
import {assetsOf,body,chair,table,seat,bed,appliance,labels} from './resolve.js'
import {add,sub,dot,range,overlap,rect,inside,right,xz,grid,area,EPS} from './math.js'
import {walk,passage,doorKind,clearWidth} from './walk.js'
import {rules,measure,difference,sofa,lowTable,gapTo} from './rules.js'

export const cm=n=>Math.max(1,Math.round(Math.abs(n)*100))
const remove=id=>({cmd:'remove',id})
const move=(id,params={centre:true})=>({cmd:'move',id,...params})
export function context(p,catalogue){
  const assets=assetsOf(catalogue)
  const bodies=p.items.filter(i=>assets.has(i.asset)).map(i=>body(i,assets.get(i.asset)))
  const geo=layout(p)
  geo.stairs=flights(p,geo.stairs)
  for(const w of geo.walls){
    w.foot=rect(add(w.a,w.v,w.length/2),w.v,w.half*2,w.length)
    for(const c of w.cuts){
      const {o,s,center}=c
      c.swings=[]
      if(!['door','double-door','french'].includes(o.kind)) continue
      const single=o.kind==='door',radius=(o.width-.09)/(single?1:2)
      for(const sign of single?[1]:[1,-1]){
        const v=right(s.normal).map(x=>sign*x)
        const hinge=add(add(center,v,-(o.width-.09)/2),s.normal,w.half)
        c.swings.push([hinge,...Array.from({length:25},(_,i)=>{
          const a=i*Math.PI/48
          return add(add(hinge,v,radius*Math.cos(a)),s.normal,radius*Math.sin(a))
        })])
      }
    }
  }
  return {p,assets,bodies,...geo}
}
function shift(b,dir,d){
  const [x,y,z]=b.item.at
  return move(b.id,{at:[x+dir[0]*d,y,z+dir[1]*d]})
}
function overTable(b,bodies){
  const t=bodies.find(t=>t.item.room===b.item.room&&table(t.asset)&&t.top<b.bottom&&
    b.foot.every(q=>inside(add(sub(q,b.center),t.center),t.foot)))
  if(t) return shift(b,sub(t.center,b.center),1)
}
function resizeDoor(p,o,width=o.width){
  const frame=o.kind==='arch'?0:.09
  width=Math.max(width,rules.passage.value*(o.kind==='sliding'?2:1)+frame)
  const opening={...o,width,height:Math.max(o.height,1.98+frame/2),sill:0}
  return {cmd:'set',plan:{...p,openings:p.openings.map(t=>t===o?opening:t)}}
}
// One sits at a desk or on a window seat, so its drawers need no floor of their own
const storage=a=>a.mount==='floor'&&!bed(a)&&!seat(a)&&!/\bdesk\b/.test(labels(a))&&/\b(wardrobe|drawers?|dresser)\b/.test(labels(a))
const toilet=a=>a.mount==='floor'&&/\b(toilet|wc)\b/.test(labels(a))
const counter=a=>a.mount==='floor'&&/\b(counter|worktop|island|hob|cooktop|sink|base)\b/.test(labels(a))&&
  (a.category==='kitchen'||/\b(counter|worktop|hob|cooktop)\b/.test(labels(a)))&&!/stool/.test(labels(a))
const dining=a=>table(a)&&!lowTable(a)&&!/(desk|console|side.table|nightstand)/.test(labels(a))
const opposite=v=>[-v[0],-v[1]]
const surface=b=>b.asset.tops?.length?b.bottom+Math.max(...b.asset.tops.map(t=>t.y)):b.top
function topCheck(b,parent,issue){
  const {item,id,foot}=b
  let best=Infinity,support
  const local=foot.map(q=>sub(q,xz(parent.item.at)))
  const [a,c]=range(local,parent.r),[d,e]=range(local,parent.f)
  for(const t of parent.asset.tops??[]){
    const excess=Math.max(t.x[0]-a,c-t.x[1],t.z[0]-d,e-t.z[1],0)
    const y=parent.item.at[1]+t.y
    const score=excess+Math.abs(item.at[1]-y)
    if(score<best){best=score;support={excess,y}}
  }
  if(parent.item.room!==item.room||!support||support.excess>.001){
    issue('support',[id,parent.id],support?`Overhangs the usable top by ${cm(support.excess)} cm or is in another room.`:'This support has no usable top.',
      support?`超出台面 ${cm(support.excess)} 厘米或不在同一房间。`:'这里没有可用的台面。',
      support?move(id,{on:parent.id,u:.5,v:.5}):remove(id))
  }
  return support?.y
}
function tucked(a,b){
  if(!chair(a.asset)||!table(b.asset)||!b.asset.tops.some(t=>t.y>=.6)) return false
  const [lo,hi]=range(b.foot.map(q=>sub(q,a.center)),a.f)
  if(/round|circular|oval/.test(labels(b.asset))){
    const reach=dot(sub(b.center,a.center),a.f)-Math.min(b.w,b.d)/2
    return reach>=-.04&&reach<a.d/2+.1
  }
  return lo>=-.04&&lo<a.d/2&&hi>0
}
// Slide first, then make narrower. Undefined when the wall cannot take it at all.
export function fitOpening(p,c){
  const {o,w,s}=c,inset=end=>Math.max(w.half,...w.sides.map(s=>w.inset(end,s.normal)))
  const i=w.cuts.indexOf(c),before=w.cuts[i-1],after=w.cuts[i+1]
  const lo=Math.max(inset(false),before?before.hi+.06:0),hi=Math.min(w.length-inset(true),after?after.lo-.06:Infinity)
  const width=Math.min(o.width,hi-lo-.002),height=Math.min(o.height,ceilingY(p,w.level)-w.level.y-o.sill)
  if(width<(doorKind(o)?.69:.3)||height<.3) return
  const mid=Math.min(hi-width/2-.001,Math.max(lo+width/2+.001,c.mid)),t=dot(s.v,w.v)>0?mid:w.length-mid
  const next={...o,at:Math.round((t+s.start)*1000)/1000,width:Math.floor(width*1000)/1000,height}
  return {cmd:'set',plan:{...p,openings:p.openings.map(t=>t===o?next:t)}}
}
export function inspect(ctx,b,issue){
  const {p,walls,bodies,stairs}=ctx
  const {id,item,asset,f,foot,bottom,top,center}=b
  if(item.room===OUTSIDE){
    const y=yard(p),low=Math.min(...p.levels.map(t=>t.y))
    if((asset.mount??'floor')!=='floor'||item.on!=='floor'){
      issue('mount',[id,item.on],'Only things that stand on the ground go outside. Give it a room.','房子外面只能放站在地上的东西，请给它一个房间。',remove(id))
      return
    }
    if(Math.abs(item.at[1]-y)>.003) issue('height',[id],`Stands ${cm(item.at[1]-y)} cm off the ground (y ${y}).`,`离地面 ${cm(item.at[1]-y)} 厘米（地面 y ${y}）。`,move(id,{at:[item.at[0],y,item.at[2]]}))
    const levels=new Set(p.levels.filter(t=>t.y===low).map(t=>t.id)),half=p.wall.outer/2
    const into=Math.max(0,...p.rooms.filter(r=>levels.has(r.level)&&!r.void).map(r=>overlap(foot,r.poly)))
    if(into>.003) issue('outside',[id],`Reaches ${cm(into)} cm into the house. Move it out, or give it that room.`,`伸进房子 ${cm(into)} 厘米，请往外移，或指定房间。`,remove(id))
    // A crown needs air: a wall may touch leaves, not the trunk's side of them
    if(asset.foot&&asset.size[1]>1.8) for(const w of walls){
      if(w.hidden||w.rail) continue
      const t=Math.min(w.length,Math.max(0,dot(sub(center,w.a),w.v))),d=Math.min(asset.size[0],asset.size[2])*.42+half-Math.hypot(...sub(center,add(w.a,w.v,t)))
      if(d>.02){
        issue('crown',[id],`The crown reaches ${cm(d)} cm into a wall. Plant it further away.`,`树冠伸进墙里 ${cm(d)} 厘米，请离墙远一点。`,remove(id))
        break
      }
    }
    return
  }
  const room=p.rooms.find(r=>r.id===item.room)
  const l=p.levels.find(t=>t.id===room?.level)
  if(!room||!l||room.void){
    issue('room',[id,item.room],'Choose a room with a floor on a known level.','请指定有地板和有效楼层的房间。',remove(id))
    return
  }
  const ceiling=ceilingY(p,l),mount=asset.mount??'floor'
  const parent=bodies.find(a=>a.id===item.on&&a.id!==id)
  const on=mount==='rug'?'floor':mount
  const ids=[id,room.id]
  const relocate=move(id,parent?{on:parent.id,u:.5,v:.5}:mount==='wall'?{hang:true}:{centre:true})
  let want
  if(on==='surface'? !parent : item.on!==on){
    issue('mount',[id,item.on],`Requires ${on==='surface'?'an item with tops':on} support, got ${item.on}.`,
      `需要 ${on==='surface'?'有台面的家具':on}，当前位置为 ${item.on}。`,on==='surface'?remove(id):move(id,{on,centre:true}))
  }else if(parent) want=topCheck(b,parent,issue)
  else if(on==='ceiling') want=ceiling
  else if(on==='floor') want=l.y
  if(want!==undefined&&Math.abs(item.at[1]-want)>.003){
    const diff=item.at[1]-want
    issue('height',ids,`Origin is ${cm(diff)} cm ${diff>0?'above':'below'} its support.`,`原点比支撑面${diff>0?'高':'低'} ${cm(diff)} 厘米。`,move(id,{at:[item.at[0],want,item.at[2]]}))
  }
  if(bottom<l.y-.004||(!room.open&&top>ceiling+.004)){
    const d=Math.max(l.y-bottom,top-ceiling)
    issue('vertical',ids,`Crosses floor or ceiling by ${cm(d)} cm.`,`超出地板或天花板 ${cm(d)} 厘米。`,relocate)
  }
  if(on==='ceiling'){
    if(room.open) issue('ceiling',ids,'No ceiling on an open terrace.','露台没有天花板。',remove(id))
    if(!bodies.some(t=>t.item.room===room.id&&table(t.asset)&&foot.every(q=>inside(q,t.foot))))
      measure(issue,'headroom',ids,bottom-l.y,()=>overTable(b,bodies))
  }
  let backed=false,dist=Infinity,penetration=0
  for(const w of walls){
    const s=w.sides.find(s=>s.room===room)
    if(!s||w.hidden) continue
    const relative=foot.map(q=>sub(q,w.a))
    const [start,end]=range(relative,w.v),[near,far]=range(relative,s.normal)
    if(end<0||start>w.length) continue
    const aligned=dot(f,s.normal)>.99999&&start>=-.001&&end<=w.length+.001
    if(aligned&&!w.rail){
      dist=Math.min(dist,Math.abs(near-w.half))
      if(Math.abs(near-w.half)<.004) backed=true
    }
    if(near<w.half-.002&&far> -w.half+.002) penetration=Math.max(penetration,Math.min(w.half-near,end,w.length-start))
    if(far<0||bottom>ceiling) continue
    for(const c of w.cuts){
      const {o,lo,hi}=c,base=l.y+o.sill
      if(top<=base+.002||bottom>=base+o.height-.002||mount==='rug'||asset.step) continue
      const span=Math.min(end,hi)-Math.max(start,lo)
      const clear=passage(o)?rules.passage.value+.01:.16
      // A desk, a seat or a bed under a window is where people want them
      if(!passage(o)&&top<=base+o.height*.5&&(table(asset)||seat(asset)||bed(asset)||top<=l.y+1.05)) continue
      if(!passage(o)&&mount==='surface'&&top<=base+o.height*.6) continue
      if(span>.003&&near<w.half+clear-.002){
        const depth=Math.min(span,w.half+clear-near)
        issue(passage(o)?'door':'window',[id,o.id],`Blocks ${o.kind} by ${cm(depth)} cm. Keep ${cm(clear)} cm clear.`,
          `遮挡开口 ${cm(depth)} 厘米，请留空 ${cm(clear)} 厘米。`,relocate,passage(o)||mount==='wall'?'error':'warning')
      }else if(c.swings.length&&s===c.s){
        const swing=Math.max(...c.swings.map(poly=>overlap(foot,poly)))
        measure(issue,'swing',[id,o.id],-swing,()=>shift(b,s.normal,w.half+(o.width-.09)/c.swings.length-near+.005))
      }
    }
  }
  if(asset.foot&&asset.size[1]>1.8){
    const reach=Math.min(asset.size[0],asset.size[2])*.42
    for(const w of walls){
      if(w.level!==l||w.hidden||w.rail) continue
      const t=Math.min(w.length,Math.max(0,dot(sub(center,w.a),w.v)))
      const d=reach+w.half-Math.hypot(...sub(center,add(w.a,w.v,t)))
      if(d>.02){
        issue('crown',ids,`The crown reaches ${cm(d)} cm into a wall. Plant it further away or take a slimmer one.`,
          `树冠伸进墙里 ${cm(d)} 厘米，请离墙远一点，或换一棵窄的。`,relocate)
        break
      }
    }
  }
  if(mount==='wall'&&!backed) issue('wall',ids,Number.isFinite(dist)?`Back is ${cm(dist)} cm off the wall.`:'The entire back must face a solid wall.',
    Number.isFinite(dist)?`背面离墙 ${cm(dist)} 厘米。`:'整个背面需要紧贴实墙。',move(id,{hang:true}))
  if(foot.some(q=>!inside(q,room.poly))||penetration>.003){
    const outside=foot.filter(q=>!inside(q,room.poly))
    for(const q of outside){
      let closest=Infinity
      for(const w of walls.filter(w=>w.sides.some(s=>s.room===room))){
        const t=Math.min(w.length,Math.max(0,dot(sub(q,w.a),w.v)))
        closest=Math.min(closest,Math.hypot(...sub(q,add(w.a,w.v,t)))+w.half)
      }
      penetration=Math.max(penetration,closest)
    }
    issue('outside',ids,`Crosses the inside face by ${cm(penetration)} cm.`,`超出墙内侧 ${cm(penetration)} 厘米。`,relocate)
  }
  for(const t of stairs){
    if(l!==t.from&&l!==t.to) continue
    const {d,tread:surface}=stairContact(t,l,foot)
    if(d>.003&&l===t.from&&mount==='ceiling'){
      const along=range(foot.map(q=>sub(q,t.s.at)),t.f)[1]
      const tread=surface??Math.min(t.n-1,Math.floor(along/t.going)+1)*t.step
      const short=2+tread+l.y-bottom
      if(short>.003) issue('headroom',[id,t.s.id],`Stair headroom is ${cm(short)} cm short of 200 cm. Move the light clear of the stair.`,
        `楼梯净高比 200 厘米少 ${cm(short)} 厘米，请移开灯具。`,relocate)
    }
    if(d>.003) issue('stair',[id,t.s.id],`Overlaps stair or its opening by ${cm(d)} cm.`,`侵入楼梯或楼板洞口 ${cm(d)} 厘米。`,relocate)
  }
  for(const c of p.columns??[]) if(c.level===l.id&&mount!=='rug'&&mount!=='ceiling'){
    const s=c.size/2,[x,z]=c.at,d=overlap(foot,[[x-s,z-s],[x+s,z-s],[x+s,z+s],[x-s,z+s]])
    if(d>.005) issue('column',[id,c.id],`Stands ${cm(d)} cm into a column.`,`和柱子重叠 ${cm(d)} 厘米。`,relocate)
  }
  const clearance=storage(asset)||toilet(asset)?0:asset.clear?.front
  // Only the exposed return of an L cabinet opens into the aisle.
  const returnDepth=asset.id==='mk-corner-base'?.6:0
  const aisle=clearance>0?rect(add(add(center,f,(b.d+clearance)/2),b.r,returnDepth/2),f,b.w-returnDepth,clearance):null
  for(const t of bodies){
    if(t===b||t.id===id||t===parent||t.item.on===id||t.top<=bottom+.003||top<=t.bottom+.003) continue
    if((mount==='rug')!==(t.asset.mount==='rug')) continue
    const reach=clearance||0
    if(b.box.max[0]+reach<t.box.min[0]||t.box.max[0]+reach<b.box.min[0]||
      b.box.max[2]+reach<t.box.min[2]||t.box.max[2]+reach<b.box.min[2]) continue
    const d=overlap(foot,t.foot)
    if(tucked(b,t)||tucked(t,b)) continue
    if(d<=.005){
      if(aisle&&t.asset.mount==='floor'&&!t.asset.step&&!(sofa(asset)&&lowTable(t.asset))&&!(table(asset)&&chair(t.asset))&&!(chair(asset)&&table(t.asset))){
        const blocked=overlap(aisle,t.foot)
        if(blocked>.01) issue('front',[id,t.id],
          `Keep ${cm(clearance)} cm in front. The obstruction intrudes by ${cm(blocked)} cm.`,
          `正面建议留出 ${cm(clearance)} 厘米，当前侵入 ${cm(blocked)} 厘米。`,relocate,'warning')
      }
      continue
    }
    issue('overlap',[id,t.id],`Footprints overlap by ${cm(d)} cm at the same height.`,`同一高度的占地重叠 ${cm(d)} 厘米。`,relocate)
  }
}

// strict holds every way to 60 cm, for the generators: they look for the easy layout and do so thousands of times
export function check(input,catalogue,{strict}={}){
  let p
  try{p=normalize(input)}catch(e){return [{code:'plan',level:'error',ids:[e.path],message:{zh:'请检查 '+e.path,en:e.message}}]}
  const ctx=context(p,catalogue),problems=[],seen=new Set()
  const issue=(code,ids,en,zh,fix,level='error')=>{
    ids=ids.filter(Boolean)
    const key=code+JSON.stringify([...ids].sort())
    if(seen.has(key)) return
    seen.add(key)
    const names=ids.join(' / ')
    problems.push({code,level,ids,message:{zh:names+' · '+zh,en:names+' · '+en},...(fix?{fix}:{})})
  }
  for(const [i,r] of p.rooms.entries()){
    if(!p.levels.some(l=>l.id===r.level)) issue('level',[r.id,r.level],'Unknown level.','楼层不存在。',remove(r.id))
    for(const t of p.rooms.slice(0,i).filter(t=>t.level===r.level)){
      const points=r.poly.concat(t.poly)
      const shared=grid(points.map(q=>q[0]),points.map(q=>q[1]),q=>inside(q,r.poly)&&inside(q,t.poly))
      if(shared.length) issue('rooms',[r.id,t.id],`Rooms overlap by ${shared.reduce((a,b)=>a+area(b.poly),0).toFixed(2)} m².`,'房间重叠，请调整轮廓。',remove(r.id))
    }
    const essentials={living:[seat,'seating','座椅'],bedroom:[bed,'a bed','床'],kitchen:[appliance,'a kitchen appliance','厨具'],
      dining:[table,'a table','餐桌'],bathroom:[a=>/toilet|wc/.test(labels(a)),'a toilet','马桶'],study:[table,'a desk','书桌']}
    const req=essentials[r.use]
    if(req&&!r.void&&!ctx.bodies.some(t=>t.item.room===r.id&&req[0](t.asset))){
      const a=[...ctx.assets.values()].find(a=>req[0](a)&&a.mount==='floor'&&a.rooms?.includes(r.use))
      issue('essential',[r.id],`Consider adding ${req[1]}.`,`建议添加${req[2]}。`,a?{cmd:'add',asset:a.id,room:r.id,centre:true}:undefined,'warning')
    }
  }
  for(const it of p.items) if(!ctx.assets.has(it.asset)) issue('asset',[it.id,it.asset],'Unknown asset. Search catalogue() for its id.','找不到家具，请查询目录。',remove(it.id))
  for(const o of p.openings){
    const c=ctx.cuts.find(c=>c.o===o)
    if(!c||c.w.rail||(o.to&&!c.w.sides.some(s=>s.room.id===o.to))){
      issue('opening',[o.id,o.room],'Check room, edge, distance and neighbouring room id.','请检查房间、墙边编号、距离和相邻房间。',remove(o.id)); continue
    }
    const {w,lo,hi}=c,prev=w.cuts[w.cuts.indexOf(c)-1]
    const inset=end=>Math.max(w.half,...w.sides.map(s=>w.inset(end,s.normal)))
    const bad=Math.max(inset(false)-lo,hi-w.length+inset(true),o.sill+o.height+w.level.y-ceilingY(p,w.level),prev?prev.hi-lo:0)
    if(bad>.001) issue('opening',[o.id,o.room],`Opening exceeds the available wall by ${cm(bad)} cm.`,`开口超出可用墙面 ${cm(bad)} 厘米。`,fitOpening(p,c))
    if(doorKind(o)&&(!passage(o)||clearWidth(o)<rules.passage.value-EPS))
      issue('clearance',[o.id],`Leave ${cm(rules.passage.value)} cm wide and 198 cm high inside the frame.`,`门框内需留出 ${cm(rules.passage.value)} 厘米宽、198 厘米高。`,resizeDoor(p,o))
  }
  for(const s of p.stairs){
    const t=ctx.stairs.find(t=>t.s===s)
    if(!t){issue('stairs',[s.id],'Specify a higher destination level.','终点必须在更高的楼层。',remove(s.id));continue}
    if(!stairFit(t,ctx.walls))
      issue('stairs',[s.id],`This flight rises ${t.rise.toFixed(2)} m in ${t.n} steps and runs ${(t.steps?Math.max(...t.steps.map(q=>Math.hypot(...sub(q.center,t.start??s.at)))):t.run).toFixed(2)} m. Keep all of it inside the room below, and its opening inside the room above. For less floor use kind L, U, spiral or ladder.`,
        `这段楼梯升高 ${t.rise.toFixed(2)} 米、共 ${t.n} 级，需要完全位于下层房间内，洞口位于上层房间内。地方不够可以换 L、U、spiral 或 ladder。`)
    if(t.to.height<2||t.rise<2||p.levels.some(l=>l.y>t.from.y&&l.y<t.to.y))
      issue('headroom',[s.id],'A floor or ceiling cuts into 200 cm stair headroom.','楼板或天花板侵入楼梯 200 厘米净高。',remove(s.id))
  }
  for(const b of ctx.bodies) inspect(ctx,b,issue)
  for(const r of p.rooms) fitting(ctx,r,issue)
  walk(ctx,issue,undefined,undefined,strict)
  return problems
}

function candidate(ctx,b,cmd){
  if(!cmd) return
  const item={...b.item,at:cmd.at,asset:cmd.asset??b.item.asset}
  let ok=true
  inspect(ctx,body(item,ctx.assets.get(item.asset)),(_code,_ids,_en,_zh,_fix,level)=>{
    if(level!=='warning') ok=false
  })
  if(ok) return cmd
}

function fitting(ctx,r,issue){
  const floor=ctx.p.levels.find(l=>l.id===r.level)?.y
  if(floor===undefined||r.void) return
  const all=ctx.bodies.filter(b=>b.item.room===r.id)
  const standing=all.filter(b=>b.asset.mount!=='rug'&&b.bottom<floor+1.2&&b.top>floor+.025&&
    (b.item.on==='floor'||b.item.on==='wall'))
  const walls=ctx.walls.filter(w=>!w.hidden&&w.sides.some(s=>s.room===r))
  const obstacles=standing.concat(walls)
  const counters=standing.filter(b=>counter(b.asset))
  const tables=standing.filter(b=>table(b.asset))
  function nearest(b,dir,depth,span,pool=obstacles){
    let gap=Infinity,hit
    for(const t of pool){
      if(t===b) continue
      const d=gapTo(b.center,dir,span,t.foot)-depth/2
      if(d>=-.004&&d<gap){gap=Math.max(0,d);hit=t}
    }
    return {gap,hit,dir}
  }
  function clearance(key,b,{gap,hit,dir},offset=0){
    if(!hit) return
    measure(issue,key,[b.id,hit.id??r.id],gap+offset,d=>
      candidate(ctx,b,shift(b,dir,-d))??(hit.item&&candidate(ctx,hit,shift(hit,dir,d))))
  }
  function raise(key,b,height,other){
    measure(issue,key,[b.id,other?.id??r.id],height,d=>{
      const [x,y,z]=b.item.at
      return candidate(ctx,b,move(b.id,{at:[x,y+d,z]}))
    })
  }
  function replace(key,b,value,match,other){
    measure(issue,key,[b.id,other?.id??r.id],value,()=>{
      for(const a of ctx.assets.values()){
        if(a.mount!==b.asset.mount||a.id===b.asset.id||!match(a)) continue
        const cmd=candidate(ctx,b,move(b.id,{asset:a.id,at:b.item.at}))
        if(cmd) return cmd
      }
    })
  }
  for(const b of all){
    const a=b.asset,name=labels(a),front=()=>nearest(b,b.f,b.d,b.w)
    if(sofa(a)){
      const t=nearest(b,b.f,b.d,b.w,tables.filter(t=>lowTable(t.asset)))
      if(t.gap<=1.5) measure(issue,'sofaTable',[b.id,t.hit.id],t.gap,d=>
        candidate(ctx,t.hit,shift(t.hit,b.f,d))??candidate(ctx,b,shift(b,b.f,-d)))
    }else if(bed(a)){
      // Measure where someone steps out, clear of the headboard and nightstands.
      const sides=[b.r,opposite(b.r)].map(dir=>nearest(b,dir,b.w,Math.min(.6,b.d)))
      if(a.seats>1||/double|queen|king/.test(name)) for(const side of sides) clearance('bedside',b,side)
      else clearance('bedside',b,sides[0].gap>sides[1].gap?sides[0]:sides[1])
    }
    if(storage(a)) clearance('storageFront',b,front())
    if(toilet(a)){
      clearance('toiletFront',b,front())
      for(const dir of [b.r,opposite(b.r)]) clearance('toiletSide',b,nearest(b,dir,0,b.d,obstacles.filter(t=>!t.item||t.asset.mount!=='wall'||Math.min(t.w,t.d)>.2)))
    }
    if(a.mount==='floor'&&/\bshower\b/.test(name)&&!/mat|tray liner/.test(name))
      replace('shower',b,Math.min(b.w,b.d),a=>/\bshower\b/.test(labels(a))&&Math.min(a.size[0],a.size[2])>=rules.shower.value)
    if(chair(a)){
      const table=nearest(b,b.f,0,b.w,tables.filter(t=>dining(t.asset)))
      if(table.gap<b.d/2+.35||/dining/.test(name)){
        const pull=Math.max(0,b.d/2-table.gap)
        clearance('chairBack',b,nearest(b,opposite(b.f),b.d,b.w),-pull)
        if(a.seatHeight) replace('seatHeight',b,a.seatHeight,a=>chair(a)&&a.seatHeight&&!difference('seatHeight',a.seatHeight))
      }
    }
    if(dining(a)&&surface(b)-floor<1.1) replace('tableHeight',b,surface(b)-floor,a=>dining(a)&&!difference('tableHeight',a.tops?.[0]?.y??a.size[1]))
    if(a.mount==='wall'){
      const mid=(b.bottom+b.top)/2-floor
      if(/\b(picture|print|painting|poster|artwork)\b/.test(name)&&!/light|lamp/.test(name)) raise('picture',b,mid)
      if(/\bswitch\b/.test(name)) raise('switchHeight',b,mid)
      if(/\b(socket|outlet)\b/.test(name)){
        const close=t=>Math.hypot(...sub(t.center,b.center))<t.w/2+.5
        raise(counters.some(close)?'counterSocket':standing.some(t=>bed(t.asset)&&close(t))?'bedSocket':'socket',b,mid)
      }
      if(/\b(cupboard|cabinet)\b/.test(name)){
        const base=counters.find(t=>inside(b.center,t.foot)&&t.asset.tops?.length)
        if(base) raise('cupboardHeight',b,b.bottom-surface(base),base)
      }
    }
    if(a.mount==='ceiling'&&/pendant|chandelier|hanging.*lamp/.test(name)){
      const t=tables.find(t=>inside(b.center,t.foot))
      if(t) replace('pendant',b,b.bottom-surface(t),a=>/pendant|chandelier|hanging.*lamp/.test(labels(a))&&
        !difference('pendant',b.top-a.size[1]-surface(t)),t)
    }
  }
  for(const b of counters){
    if(b.asset.tops?.length||!/sink/.test(labels(b.asset)))
      replace('counterHeight',b,surface(b)-floor,a=>counter(a)&&!difference('counterHeight',a.size[1]))
    const facing=counters.filter(t=>dot(t.f,b.f)<-.99||/island/.test(labels(t.asset)))
    const aisle=nearest(b,b.f,b.d,b.w,facing)
    if(aisle.gap<Infinity) clearance('counterAisle',b,aisle)
    if(!/\bsink\b/.test(labels(b.asset))) continue
    for(const t of all.filter(t=>/\b(hob|cooktop|stove)\b/.test(labels(t.asset)))){
      const axis=dot(sub(t.center,b.center),b.r)<0?opposite(b.r):b.r
      const gap=dot(sub(t.center,b.center),axis)-b.w/2-t.w/2
      if(dot(t.f,b.f)>.99&&Math.abs(dot(sub(t.center,b.center),b.f))<.3)
        clearance('sinkHob',b,{gap:Math.max(0,gap),dir:axis,hit:t})
    }
  }
}
