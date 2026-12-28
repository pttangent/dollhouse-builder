import {add,sub,dot,front,right,yawOf,range,inside,round,overlap,rect,area} from '../math.js'
import {normalize} from '../plan.js'
import {layout} from '../layout.js'
import {assetsOf,body} from '../resolve.js'

const styles=['straight','L','U','spiral','ladder']
const axes={east:[1,0],west:[-1,0],north:[0,-1],south:[0,1]}
const clean=q=>q.map(round)

const box=(x,d,u,v)=>[[x,d],[u,d],[u,v],[x,v]]
const fail=message=>{throw Error(message)}

// Work backwards from the top nosing. In these coordinates +d points into the void.
function profile(kind,width,rise,existing){
  const n=existing?.n??Math.max(Math.ceil(rise/.19),Math.min(Math.floor(rise/.165),Math.round(rise/.185)))
  const step=rise/n,going=existing?.going??Math.max(.24,Math.min(.29,.62-2*step))
  if(step<.165||step>.19||!styles.includes(kind)) fail('Choose a stair type and a suitable floor height.')
  const h=width/2,steps=[],rails=[]
  const tread=(poly,height,center)=>steps.push({poly,height,center})
  const edge=(a,b,y,z,base=y)=>rails.push({a,b,y,z,base})
  function run(count,base,point,ladder=false){
    const stride=ladder?going/2:going
    for(let i=0;i<count;i++){
      const d=i*stride,y=rise-(base+i+1)*step
      const [x,u]=ladder?(i%2?[-h,-.008]:[.008,h]):[-h,h]
      tread(box(x,d,u,d+going).map(([x,d])=>point(x,d)),y,point(0,d+stride/2))
      const rail=k=>rise-(base+k*(count+1)/count)*step
      for(const x of [-h+.025,h-.025]) edge(point(x,d),point(x,d+stride),rail(i),rail(i+1),y)
    }
    return point(0,count*stride+(ladder?stride:0))
  }
  let start,dir=[0,-1]
  if(kind==='spiral'){
    const r=width+.12,m=r-h,arc=going/m
    if(2*Math.PI/arc*step<2.08) fail('The spiral is too tight for head clearance.')
    const polar=(radius,a)=>[m-radius*Math.cos(a),r+radius*Math.sin(a)]
    tread(box(-h,0,h,r),rise,[0,r/2])
    for(const x of [-h+.025,h-.025]) edge([x,0],[x,r],rise,rise)
    for(let i=0;i<n-1;i++){
      const a=i*arc,b=a+arc,y=rise-(i+1)*step
      const poly=[polar(.12,a),polar(r,a),polar(r,(a+b)/2),polar(r,b),polar(.12,b)]
      tread(poly,y,polar(m,(a+b)/2))
      edge(polar(r-.03,a),polar(r-.03,b),rise*(1-i/(n-1)),rise*(1-(i+1)/(n-1)),y)
    }
    const a=(n-1)*arc
    start=polar(m,a)
    dir=[-Math.sin(a),-Math.cos(a)]
  }else if(kind==='L'||kind==='U'){
    const upper=Math.ceil((n-2)/2),lower=n-2-upper,d=upper*going,y=rise-(upper+1)*step
    run(upper,0,(x,z)=>[x,z])
    const u=kind==='L'?0:width+.12
    tread(box(-h,d,u+h,d+width),y,[u/2,d+h])
    edge([-h+.025,d],[-h+.025,d+width-.025],y,y)
    edge([-h+.025,d+width-.025],[u+h-.025,d+width-.025],y,y)
    if(kind==='L'){
      start=run(lower,upper+1,(x,z)=>[h+z,d+h+x])
      dir=[-1,0]
    }else{
      edge([u+h-.025,d+width-.025],[u+h-.025,d],y,y)
      edge([h-.025,d],[u-h+.025,d],y,y)
      start=run(lower,upper+1,(x,z)=>[u+x,d-z])
      dir=[0,1]
    }
  }else start=run(n-1,0,(x,z)=>[x,z],kind==='ladder')
  return {n,step,going,steps,rails,start,dir}
}

function place(shape,end,f,hand){
  const x=right(f).map(v=>v*hand)
  const vector=([a,d])=>add(x.map(v=>v*a),f,-d)
  const point=q=>clean(add(end,vector(q)))
  const steps=shape.steps.map(t=>({...t,poly:t.poly.map(point),center:point(t.center)}))
  const rails=shape.rails.map(t=>({...t,a:point(t.a),b:point(t.b)}))
  return {...shape,steps,rails,end,exit:f,start:point(shape.start),forward:vector(shape.dir)}
}

export function flights(p,stairs=layout(p).stairs){
  return stairs.map(t=>{
    if(t.steps||t.invalid) return t
    const {s,from,to,rise}=t
    const kind=s.kind??s.shape??'straight',hand=s.hand??1
    const deck=p.rooms.find(r=>r.level===to.id&&!r.void&&inside(add(t.end,t.f,.05),r.poly))
    const edge=t.upper?.void&&deck&&inside(add(t.end,t.f,-.05),t.upper.poly)
    if(!s.loft&&!s.shape&&!s.kind&&!edge) return t
    const legacy=edge&&!s.loft&&!s.shape&&!s.kind
    let shape
    try{shape=profile(kind,s.width,rise,legacy?t:null)}catch{return {...t,invalid:true}}
    const angle=yawOf(place(shape,[0,0],[0,1],hand).forward)
    const f=front(s.yaw-angle)
    const end=legacy?t.end:clean(sub(s.at,place(shape,[0,0],f,hand).start))
    const path=place(shape,end,f,hand)
    const lower=p.rooms.find(r=>r.level===from.id&&inside(s.at,r.poly))
    const upper=p.rooms.find(r=>r.level===to.id&&inside(add(end,f,-.05),r.poly))
    const noHole=!!upper?.void
    return {...t,...path,kind,lower,upper,noHole,holes:noHole?[]:path.steps.map(a=>a.poly)}
  })
}

export function stairFit(t,walls){
  if(t.invalid||!t.lower||!t.upper||t.lower.void) return false
  if(!t.steps) return [t.lower,t.upper].every(r=>t.hole.every(q=>inside(q,r.poly)))&&
    !walls.some(w=>[t.from,t.to].includes(w.level)&&overlap(t.hole,w.foot)>.002)
  if(t.s.loft&&!t.noHole) return false
  if(t.noHole&&!walls.some(w=>w.level===t.to&&w.rail&&
    w.sides.some(s=>!s.room.void&&dot(s.normal,t.exit)>.999)&&
    Math.abs(dot(sub(t.end,w.a),t.exit))<.002&&
    Math.abs(dot(sub(t.end,w.a),w.v)-w.length/2)+t.s.width/2<=w.length/2+.001)) return false
  return t.steps.every(({poly,height})=>poly.every(q=>inside(add(q,sub(t.s.at,q),.00001),t.lower.poly)&&
    inside(add(q,sub(t.upper.poly[0],q),.00001),t.upper.poly))&&
    !walls.some(w=>(w.level===t.from||w.level===t.to&&!w.rail&&height+2>t.rise)&&!w.hidden&&overlap(poly,w.foot)>.002&&
      // The wall that carries the upper edge may take the last nosing
      !(t.noHole&&w.level===t.from&&Math.abs(dot(w.v,t.exit))<.001&&Math.abs(dot(sub(t.end,w.a),t.exit))<.002)))
}

export function stairContact(t,l,foot){
  if(!t.steps) return {d:overlap(foot,l===t.to?t.hole:t.foot)}
  let d=0,tread=0
  if(l!==t.to||!t.noHole) for(const s of t.steps){
    const depth=overlap(foot,s.poly)
    if(depth>.003) tread=Math.max(tread,s.height)
    d=Math.max(d,depth)
  }
  return {d,tread}
}

// Where a flight must begin so that it arrives at a given place
export function stairStart({kind='straight',width=.9,hand=1,yaw=0,end,rise}){
  const shape=profile(kind,width,rise),angle=yawOf(place(shape,[0,0],[0,1],hand).forward)
  const f=front(yaw-angle)
  return clean(add(end,place(shape,[0,0],f,hand).start))
}

function findStair(p,room,deck,f,kind,rise,catalogue){
  const width=.9,shape=profile(kind,width,rise),v=right(f),frontEdge=range(deck.poly,f)[0]
  const [lo,hi]=range(deck.poly,v),assets=assetsOf(catalogue)
  const occupied=p.items.filter(i=>i.room===room.id&&assets.has(i.asset)&&assets.get(i.asset).mount!=='rug')
    .map(i=>body(i,assets.get(i.asset)).foot)
  for(const c of layout(p).cuts) if(c.w.level.id===room.level&&c.w.sides.some(s=>s.room===room)){
    if(c.o.sill<.1) occupied.push(rect(c.center,c.s.normal,c.o.width+.2,1.8))
  }
  const border=p.wall.outer/2+.025
  const bounds=[[1,0],[0,1]].map(axis=>range(room.poly,axis))
  const fits=q=>bounds.every(([a,b],i)=>q[i]>=a+border&&q[i]<=b-border)
  const count=Math.max(1,Math.min(100,Math.ceil((hi-lo)/.15)))
  for(let i=0;i<=count;i++) for(const hand of [1,-1]){
    const offset=lo+.62+(hi-lo-1.24)*(i%2?1-(i-1)/2/count:i/2/count)
    const end=clean(add(f.map(x=>x*frontEdge),v,offset))
    const path=place(shape,end,f,hand)
    const valid=path.steps.every(t=>t.poly.every(q=>fits(q)&&dot(q,f)<=frontEdge+.0001))
    if(!valid) continue
    const foot=rect(add(path.start,path.forward,-.4),path.forward,.8,.8)
    const top=rect(add(end,f,.4),f,width,.8)
    if(!foot.every(fits)||!top.every(fits)) continue
    if(path.steps.some(t=>t.height<2.06&&overlap(t.poly,foot)>.003)) continue
    if(occupied.some(poly=>[foot,...path.steps.map(t=>t.poly)].some(q=>overlap(q,poly)>.003))) continue
    return {at:path.start,yaw:round(yawOf(path.forward)),from:room.level,to:deck.level,width,kind,hand,loft:deck.id}
  }
  fail('Leave more open floor for the stairs and both landings, or choose another shape.')
}

export function loft(input,{room:id,side='east',depth=4,stairs='straight',use='bedroom',name='Loft'}={},catalogue=[]){
  try{
    const p=normalize(input),room=p.rooms.find(r=>r.id===id),f=axes[side]
    if(!room||room.open||room.void||!f||Object.hasOwn(axes,side)===false) fail('Choose an indoor room and a side.')
    const from=p.levels.find(l=>l.id===room.level)
    const [x,u]=range(room.poly,[1,0]),[z,v]=range(room.poly,[0,1])
    if(Math.abs(Math.abs(area(room.poly))-(u-x)*(v-z))>.001) fail('Choose a rectangular room for the loft.')
    const [a,b]=range(room.poly,f)
    if(!Number.isFinite(depth)||depth<1||b-a-depth<1) fail('Leave space for both the platform and the open side.')
    const used=new Set([...p.levels,...p.rooms,...p.items,...p.openings,...p.stairs].map(t=>t.id))
    function fresh(base){
      let id=base,i=1
      while(used.has(id)) id=base+'-'+ ++i
      used.add(id)
      return id
    }
    let to=p.levels.filter(l=>l.y>from.y).sort((a,b)=>a.y-b.y)[0]
    if(!to){
      to={id:fresh('upper'),y:round(from.y+2.4),height:round(Math.max(2.2,from.height-2.4))}
      p.levels.push(to)
    }
    const rise=to.y-from.y
    if(rise<2.36||rise>2.56||to.height<2) fail('Allow 2.2 to 2.4 m below the loft and 2 m above it.')
    if(p.rooms.some(r=>r.level===to.id&&overlap(room.poly,r.poly)>.001)) fail('The level above is already in use.')
    const cut=b-depth
    const half=sign=>box(x,z,u,v).map(q=>clean(add(q,f,sign*Math.max(0,sign*(cut-dot(q,f))))))
    const common={level:to.id,wall:room.wall,ceiling:room.ceiling,floor:room.floor,walls:{}}
    const deck={...common,id:fresh('loft'),use,name,poly:half(1)}
    const space={...common,id:fresh('void'),use:'room',name:room.name,void:true,poly:half(-1)}
    from.height=round(rise-.16)
    const assets=assetsOf(catalogue)
    for(const i of p.items.filter(i=>p.rooms.find(r=>r.id===i.room)?.level===from.id)){
      if(i.on==='ceiling') i.at[1]=round(from.y+from.height)
      else if(assets.has(i.asset)&&body(i,assets.get(i.asset)).top>to.y-.16+.001) fail('Move tall furniture clear of the loft.')
    }
    const stair=findStair(p,room,deck,f,stairs,rise,catalogue)
    p.rooms.push(deck,space)
    p.stairs.push({...stair,id:fresh('stair')})
    const {cuts,walls}=layout(p)
    for(const c of cuts){
      if(c.o.room!==id||c.o.kind!=='window'||c.w.sides.length!==1) continue
      const w=walls.find(w=>w.level===to&&w.sides.length===1&&w.sides[0].room===space&&
        Math.abs(dot(sub(c.center,w.a),w.sides[0].normal))<.001&&Math.abs(dot(w.sides[0].normal,c.s.normal)-1)<.001)
      if(!w) continue
      const e=w.sides[0],at=dot(sub(c.center,space.poly[e.edge]),e.v)
      if(Math.min(at,w.length-at)<c.o.width/2+.14) continue
      p.openings.push({id:fresh('high'),room:space.id,kind:'window',edge:e.edge,at:round(at),width:c.o.width,
        sill:0,height:round(to.height-.28),tall:c.o.id})
    }
    return {plan:normalize(p),room:deck.id,stairs:p.stairs.at(-1).id}
  }catch(e){return {error:e.message,hint:'Try a shallower loft or a different staircase.'}}
}
