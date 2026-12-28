import {normalize,check} from '../index.js'
import {random,limit,round} from './brief.js'
import {area,bounds,programme,palette} from './rooms.js'
import {features,priorities,satisfaction,distance} from './preferences.js'
import {daylight} from './daylight.js'

const sides=['north','east','south','west']
const rect=(x,z,u,v)=>[[x,z],[u,z],[u,v],[x,v]]
const sum=a=>a.reduce((n,r)=>n+r.weight,0)
const pick=(a,rng)=>a[Math.floor(rng()*a.length)]
function shuffle(a,rng){
  a=[...a]
  for(let j=a.length-1;j>0;j--){const i=Math.floor(rng()*(j+1));[a[j],a[i]]=[a[i],a[j]]}
  return a
}
function leaf(r,x,z,u,v,level='g'){
  return {id:r.id,name:r.name,use:r.use,level,poly:rect(x,z,u,v)}
}
// Split a perimeter band by demand, with space reserved for the smallest viable span of each leaf.
function strip(list,[x,z,u,v],across,level='g'){
  const span=across?u-x:v-z,free=span-list.reduce((n,r)=>n+r.min,0)
  if(free<0) return []
  const depth=across?v-z:u-x
  const needs=list.map(r=>Math.max(.14,r.weight/depth-r.min))
  const demand=needs.reduce((a,b)=>a+b,0)
  let start=across?x:z
  return list.map((r,i)=>{
    const end=i===list.length-1?(across?u:v):round(start+r.min+free*needs[i]/demand)
    const room=across?leaf(r,start,z,end,v,level):leaf(r,x,start,u,end,level)
    start=end
    return room
  })
}
function bands(list,box,across,rng){
  const [x,z,u,v]=box
  const groups=shuffle(list,rng),k=1+Math.floor(rng()*(groups.length-1))
  const first=groups.slice(0,k),second=groups.slice(k)
  const depth=across?v-z:u-x
  const min=g=>Math.max(...g.map(r=>r.use==='hall'?1.35:r.use==='bathroom'?1.8:r.use==='kitchen'?2.85:2.65))
  if(min(first)+min(second)>depth) return []
  const cut=round((across?z:x)+limit(depth*sum(first)/sum(list),min(first),depth-min(second)))
  const a=strip(first,across?[x,z,u,cut]:[x,z,cut,v],across)
  const b=strip(second,across?[x,cut,u,v]:[cut,z,u,v],across)
  return [...a,...b]
}
// Give surplus depth in a vestibule or wet room back to a neighbour as a sheltered alcove.
function recess(rooms,across,rng){
  for(const r of rooms.filter(t=>t.use==='hall'||t.use==='bathroom')){
    const a=bounds(r),m=r.use==='hall'?1.68:2.48
    const z=across?a.z:a.x,v=across?a.v:a.u,x=across?a.x:a.z,u=across?a.u:a.v
    if(v-z<m+.45) continue
    const t=rooms.find(t=>t!==r&&t.poly.length===4&&['living','study','bedroom'].includes(t.use)&&
      t.poly.some(([i,j])=>across?j===z&&i===u:i===z&&j===u)&&
      (across?bounds(t).x===u&&bounds(t).z===z:bounds(t).z===u&&bounds(t).x===z))
    if(!t) continue
    const b=bounds(t),end=across?b.u:b.v
    const cut=round(z+m+rng()*.16)
    const turn=p=>across?p:p.map(([x,z])=>[z,x]).reverse()
    r.poly=turn(rect(x,z,u,cut))
    t.poly=turn([[u,z],[end,z],[end,v],[x,v],[x,cut],[u,cut]])
    break
  }
}
function levels(list,box,rng,variant,loft){
  const [,,w,d]=box
  const bedrooms=shuffle(list.filter(r=>r.use==='bedroom'||r.use==='study'),rng)
  const rest=list.filter(r=>!bedrooms.includes(r))
  const left=loft?2.85:round(limit(w*.35+rng()*.25-.125,2.65,w-4.94))
  const mid=round((d-4.09)/2)
  const library={id:'landing',use:'library',name:'楼梯书廊'}
  const spare={id:'loft',use:'study',name:'工作室',min:2.5,weight:12}
  const bath={id:'upstairs',use:'bathroom',name:'楼上浴室',min:1.95,weight:6}
  if(bedrooms.length>=3){
    const all=list.filter(r=>bedrooms.includes(r))
    const solo=all[variant%all.length]
    bedrooms.splice(bedrooms.indexOf(solo),1)
    bedrooms.unshift(solo)
  }
  const west=bedrooms.slice(0,1),east=bedrooms.slice(1)
  if(!east.length) east.push(spare)
  if(variant===1&&east.length===1){
    east.unshift(...west.splice(0))
    west.push(east.some(r=>r.use==='study')?bath:spare)
  }else if(variant===2&&east.length===1||east.length>2){
    west.push(east.length>1?east.pop():bath)
  }else if(variant===3&&east.length===1) east.push(bath)
  const start=loft?1.8:0
  if(bedrooms.length===3&&d-start>=west[0].min+bath.min) west.push(bath)
  // Two doors on the short side need a passage beside the stair as well as at its head.
  const split=west.length>1
  const right=round(left+(split?2.56:2.4)),x=round(left+(split?1.28:.73))
  const upper=[...strip(west,[0,start,left,d],false,'u'),leaf(library,left,0,right,d,'u'),
    ...strip(east,[right,0,w,d],false,'u')]
  if(upper.length!==west.length+east.length+1) return
  if(loft) upper.push({...leaf({id:'overlook',use:'void',name:'挑空'},0,0,left,1.8,'u'),void:true})
  const living=rest.find(r=>r.use==='living'),hall=rest.find(r=>r.use==='hall')
  const side=round(left+1.8+rng()*.21)
  const service=shuffle(rest.filter(r=>r!==living&&r!==hall),rng)
  const ground=strip(service,[side,0,w,d],false)
  if(ground.length!==service.length) return
  const h=round(1.55+rng()*.52),north=!loft&&rng()<.5
  const front=leaf(hall,0,north?0:d-h,left,north?h:d)
  const main=leaf(living,0,0,side,d)
  main.poly=[[left,0],[side,0],[side,d],[0,d],[0,h],[left,h]]
  if(!north) main.poly=main.poly.map(([x,z])=>[x,round(d-z)]).reverse()
  return {rooms:[main,front,...ground,...upper],stairs:[{id:'flight',from:'g',to:'u',at:[x,mid],width:.92,yaw:0}]}
}
function compact(list,w,d,rng,variant,double){
  const a=round(2.02+rng()*.34),b=round(variant===2?2.4+rng()*.1:2.23+rng()*.28)
  const rooms=[leaf(list.find(r=>r.use==='bathroom'),0,0,a,b)]
  const main=leaf(list.find(r=>r.use==='living'),0,0,w,d)
  main.poly=[[a,0],[w,0],[w,d],[0,d],[0,b],[a,b]]
  if(variant===1&&(double||w-a<3.8)){
    const depth=double?2.84:2.57
    if(d-depth<2.4||w-a<(double?3:2.5)) return []
    rooms[0].poly=rect(0,0,a,depth)
    rooms.push(leaf({id:'bedroom',use:'bedroom',name:'睡眠区'},a,0,w,depth))
    main.poly=rect(0,depth,w,d)
  }else if(variant===1){
    const e=round(w-2.58)
    if(e-a<1.22||d<4.5) return []
    rooms.push(leaf({id:'bedroom',use:'bedroom',name:'睡眠区'},e,0,w,2.6))
    main.poly=[[a,0],[e,0],[e,2.6],[w,2.6],[w,d],[0,d],[0,b],[a,b]]
  }else if(variant===2){
    if(w-a<2.8||d-b<2.4||b<2.4) return []
    rooms.push(leaf({id:'kitchen',use:'kitchen',name:'餐厨'},a,0,w,b))
    main.poly=rect(0,b,w,d)
  }
  const flip=rng()<.5
  if(flip) for(const r of [...rooms,main]) r.poly=r.poly.map(([x,z])=>[round(w-x),z]).reverse()
  return [main,...rooms]
}
export function spans(rooms){
  const edges=[]
  for(const r of rooms) for(const [edge,a] of r.poly.entries()){
    const b=r.poly[(edge+1)%r.poly.length],k=a[0]===b[0]?1:0
    const sign=Math.sign(b[k]-a[k])
    edges.push({r,edge,k,sign,a,line:a[1-k],lo:Math.min(a[k],b[k]),hi:Math.max(a[k],b[k]),side:k?sign>0?'east':'west':sign>0?'north':'south'})
  }
  const out=[]
  for(const e of edges){
    const aligned=edges.filter(t=>t.r.level===e.r.level&&t.k===e.k&&t.line===e.line&&t.r!==e.r&&t.hi>e.lo&&t.lo<e.hi)
    const points=[...new Set([e.lo,e.hi,...aligned.flatMap(t=>[t.lo,t.hi]).filter(n=>n>e.lo&&n<e.hi)])].sort((a,b)=>a-b)
    for(let j=1;j<points.length;j++){
      const lo=points[j-1],hi=points[j],to=aligned.find(t=>t.lo<=lo&&t.hi>=hi)?.r
      out.push({...e,to,lo,hi,len:hi-lo})
    }
  }
  return out
}
function cut(e,kind,width,at,id,height=2.2,sill=0){
  return {id,room:e.r.id,edge:e.edge,kind,width:round(width),at:round((at-e.a[e.k])*e.sign),sill,height:round(height),
    ...(e.to?{to:e.to.id}:{}),...(kind==='sliding'?{open:.7}:{})}
}
function fixedShell(s){
  const outline=s.outline??s.poly??rect(0,0,s.width,s.depth)
  const box=bounds({poly:outline})
  if(Math.abs(area({poly:outline})-box.w*box.d)>.001) throw Error('This outline needs a non-rectangular split. Its outside walls cannot be moved.')
  const ext=spans([{poly:outline,level:'g'}])
  const openings=[]
  for(const [i,o] of [s.entrance,...(s.windows??[])].entries()){
    if(!o) continue
    const e=ext.find(t=>t.edge===o.edge||t.side===(o.side??o.wall??o))
    if(!e) throw Error('Unknown shell edge for opening '+i)
    const pos=o.center??o.at
    const c=Array.isArray(pos)?pos[e.k]:pos==null?(e.lo+e.hi)/2:o.edge!=null?e.a[e.k]+pos*e.sign:e.lo+pos
    openings.push({e,c,width:o.width??(i?1.6:1.04),height:o.height??(i?1.38:2.2),sill:o.sill??(i?.88:0),kind:o.kind??(i?'window':'door'),id:o.id??(i?'fixed'+i:'entry')})
  }
  return {box,outline,openings}
}
function connect(rooms,p,b,rng,shell){
  const walls=spans(rooms),outside=walls.filter(e=>!e.to),openings=[]
  const entry=rooms.find(r=>r.use==='hall')??rooms.find(r=>r.use==='living')
  const bright=['living','bedroom','study','kitchen','dining']
  if(shell){
    for(const o of shell.openings){
      const e=outside.find(e=>e.k===o.e.k&&e.line===o.e.line&&e.lo+.11<=o.c-o.width/2&&e.hi-.11>=o.c+o.width/2)
      if(!e||o.kind==='door'&&!['hall','living'].includes(e.r.use)) return
      openings.push(cut(e,o.kind,o.width,o.c,o.id,o.height,o.sill))
    }
    if(!openings.some(o=>o.kind==='door')) return
  }else{
    const e=pick(outside.filter(t=>t.r===entry&&t.len>p.door+.34),rng)
    if(!e) return
    openings.push(cut(e,'door',Math.max(p.door,1.02),e.lo+e.len*.5,'entry',p.doorHeight))
  }
  const main=rooms.find(r=>r.use==='living')
  for(const level of ['g','u']){
    const group=rooms.filter(r=>r.level===level&&!r.void),root=level==='g'?main:group.find(r=>r.use==='library')
    if(!group.length) continue
    const reached=new Set([root])
    while(reached.size<group.length){
      const links=walls.filter(e=>e.r.level===level&&!e.r.void&&!reached.has(e.r)&&reached.has(e.to)&&e.len>=p.door+.34&&
        ['living','library','hall','kitchen','dining'].includes(e.to.use))
      if(!links.length) return
      const score=e=>e.len*.1+(e.to.use==='hall'?1:e.to.use==='kitchen'?-2:0)+(e.r.use==='hall'?3:0)+
        (e.r.use==='kitchen'&&e.to.use==='living'?2:0)
      const e=links.sort((a,b)=>score(b)-score(a))[0]
      const publicRoom=['kitchen','dining'].includes(e.r.use)
      const kind=e.r.use==='hall'||e.r.use==='kitchen'&&b.has.open&&!b.has.quiet?'arch':p.studio&&e.r.use==='bedroom'?'sliding':
        publicRoom?pick(e.len>1.95?['arch','arch','sliding','door']:['door','arch'],rng):'door'
      const width=kind==='door'?p.door:kind==='sliding'?Math.min(2.25,e.len-.32):Math.min(e.len-.34,1.4+1.95*rng())
      const offset=kind==='door'?Math.min(e.len/2,width/2+.23):e.len/2
      let mid=rng()<.5?e.lo+offset:e.hi-offset
      if(e.to.use==='library'&&e.side==='east') mid=e.hi-offset
      openings.push(cut(e,kind,width,mid,'to-'+e.r.id,p.doorHeight))
      reached.add(e.r)
    }
  }
  if(!shell&&b.outdoor!=='none'){
    const choices=outside.filter(e=>e.r===main&&e.len>2.36&&!openings.some(o=>o.room===main.id&&o.edge===e.edge))
    const e=choices.sort((a,b)=>b.len-a.len)[0]
    if(e){
      const depth=b.outdoor==='garden'?3.15:1.68
      const end=round(e.line+(['west','north'].includes(e.side)?-depth:depth))
      const lo=Math.min(e.line,end),hi=Math.max(e.line,end)
      const r={id:b.outdoor,name:b.outdoor==='garden'?'花园':'露台',use:b.outdoor}
      const deck=e.k?leaf(r,lo,e.lo,hi,e.hi):leaf(r,e.lo,lo,e.hi,hi)
      rooms.push({...deck,open:true})
      openings.push({...cut(e,'sliding',Math.min(e.len-.5,2.48),e.lo+e.len*.5,'outdoor',2.35),to:r.id})
    }else return
  }
  for(const r of rooms.filter(r=>!r.open&&!r.void)){
    if(shell){
      if(bright.includes(r.use)&&!openings.some(o=>o.room===r.id&&o.kind==='window')&&r.use!=='kitchen') return
      continue
    }
    if(r.use==='hall') continue
    const edges=outside.filter(e=>e.r===r&&e.len>1.2&&!openings.some(o=>o.room===r.id&&o.edge===e.edge))
    const morning=r.use==='kitchen'||r.id.startsWith('child')
    const priority=e=>e.len*.13+(morning&&e.side==='east'?3:r===main&&e.side==='west'?2:r.use==='study'&&e.side==='north'?2:
      b.has.sleep&&r.id==='bedroom'&&e.side==='east'?-3:r.use==='kitchen'&&e.side==='west'?-3:0)
    edges.sort((a,b)=>priority(b)-priority(a))
    if(!edges.length&&bright.includes(r.use)&&!openings.some(o=>o.room===r.id&&o.id==='outdoor')) return
    const wet=r.use==='bathroom'
    const second=r===main&&area(r)>17&&(!p.studio||rooms.length>2&&b.people===1)
    for(const [j,e] of edges.slice(0,second?2:1).entries()){
      const sill=wet?1.56:r.use==='kitchen'?1.03:r.use==='bedroom'?1.13:r.use==='living'?.96:.88
      const width=Math.min(e.len-.54,wet?.94:Math.max(1.2,Math.sqrt(area(r))*(.42+.2*rng())),r.use==='study'?2.5:2.88)
      openings.push(cut(e,'window',width,(e.lo+e.hi)/2,r.id+'-light'+j,2.38-sill,sill))
    }
  }
  return openings
}

function quality(plan,b,p,shell){
  let penalty=0
  const room=use=>plan.rooms.find(r=>r.use===use)
  const wet=b.shell?.pipes??[]
  const bath=room('bathroom'),kitchen=room('kitchen')
  for(const r of plan.rooms.filter(r=>!r.open&&!r.void)){
    const {w,d,x,z,u,v}=bounds(r),a=area(r),small=Math.min(w,d)
    const hall=r.use==='hall',wc=r.use==='bathroom'
    if(small<(hall?1.22:wc?1.6:2.399)||hall&&a/b.size>=.12) return
    if(b.has.wheel&&small<(wc?2.7:(+b.access?.turn||1.5)+.2)) return
    const target=p.privateRooms.find(t=>t.id===r.id)?.area
    if(target) penalty+=Math.abs(a-target)/target*3
    if(hall) penalty+=a*.4
    if(wc) penalty+=Math.abs(a-(b.has.wheel?9:6))*.6
    if(r===kitchen) penalty+=Math.max(0,3.45-Math.max(w,d))*6+Math.max(0,Math.min(p.kitchenArea,b.size*.22)-a)*.55
    if(r.use==='living') penalty+=Math.max(0,Math.min(20,b.size*.32)-a)
    // A combined galley, dining area and lounge need a second clear strip for seats.
    if(r.use==='living'&&!kitchen&&!p.studio) penalty+=Math.max(0,3.45-small)*8
    if(shell&&(wc||r===kitchen)&&wet.length){
      const pipes=typeof wet[0]==='number'?[wet]:wet
      const gap=Math.min(...pipes.map(t=>{const [i,j]=t.at??t;return Math.hypot(i-limit(i,x,u),j-limit(j,z,v))}))
      if(wc&&gap>.55) return
      penalty+=gap*2
    }
    penalty+=Math.max(0,Math.max(w,d)/small-(hall?2.5:1.6))*4
    if(b.has.sleep&&r.id==='bedroom'&&plan.openings.some(o=>o.kind==='window'&&o.room===r.id&&r.poly[o.edge][0]===u&&r.poly[(o.edge+1)%r.poly.length][0]===u)) penalty+=5
  }
  if(kitchen){
    const a=bounds(bath),k=bounds(kitchen)
    penalty+=Math.hypot(Math.max(a.x-k.u,k.x-a.u,0),Math.max(a.z-k.v,k.z-a.v,0))*1.25
  }
  for(const o of plan.openings){
    if(o.to==='kitchen'&&o.room!=='hall') penalty+=8
    if(o.to==='hall'&&o.room==='kitchen') penalty+=3
  }
  for(const req of b.rooms){
    const r=room(req.use)
    if(!r) continue
    if(req.area) penalty+=Math.abs(area(r)-req.area)*.9
    for(const adjacent of req.near) if(!plan.openings.some(o=>[o.room,o.to].includes(r.id)&&[o.room,o.to].includes(room(adjacent)?.id))) penalty+=2
  }
  return penalty
}
function rankLight(c,b){
  const analysis=daylight(c.plan,[],{hours:[8,12,16],quick:true,step:.57})
  let light=0
  for(const r of analysis.rooms){
    const [am,noon,pm]=r.hours
    const want=b.rooms.find(t=>t.use===r.room)?.light
    if(r.room==='kitchen'||r.room.startsWith('child')||want==='morning') light+=Math.min(2,am.patch)-Math.min(1,pm.patch)
    if(r.room==='living'||want==='afternoon') light+=Math.min(2,pm.patch)*(b.has.afternoon?2:1)
    if(b.has.sleep&&r.room==='bedroom') light-=Math.min(2,am.patch)
    light+=noon.daylight*.25
  }
  c.quality-=light
}
export function layouts(b,finishes,count){
  const rng=random(b.seed),p=programme(b),style=palette(b,finishes),people=priorities(b)
  const shell=b.shell&&fixedShell(b.shell)
  const two=b.floors===2&&b.size>=88&&!p.studio
  const loft=two&&b.has.loft
  const footprint=(b.size+(loft?2.85*1.8:0))/(two?2:1)
  const plans=[]
  const compactAccess=b.has.wheel&&b.size<70
  const iterations=shell?6500:p.studio?360:two?440:compactAccess?2400:1300
  for(let i=0;i<iterations;i++){
    const compactRatio=b.size<28||b.people>1&&i%3 ? .94 : 1.03
    const width=shell?.box.w??round(two?Math.min(footprint/6.09,Math.sqrt(footprint)*1.14+rng()*.35):
      p.studio?Math.sqrt(b.size)*(compactRatio+rng()*.29):Math.sqrt(b.size)*(.86+.44*rng()))
    const depth=shell?.box.d??round(footprint/width)
    const list=[{id:'living',use:'living',name:'起居室',min:3.05,area:Math.max(14,b.size*.31)},
      {id:'bathroom',use:'bathroom',name:'浴室',min:b.has.wheel?2.75:1.85,area:p.bathWidth*2.65},...p.privateRooms]
    // Share circulation with the living area when separate rooms would cost a turning circle each.
    if(!p.studio&&(!shell||i%3)&&(!compactAccess||i%2)) list.push({id:'hall',use:'hall',name:'玄关',min:b.has.wheel?1.75:1.4,area:b.accessible?5:4})
    if(!p.studio&&(two||(compactAccess?i%4===0:i%5)||b.rooms.some(r=>r.use==='kitchen'))) list.push({id:'kitchen',use:'kitchen',name:'餐厨',min:2.67,area:p.kitchenArea})
    if(!two&&!p.studio&&(b.rooms.some(r=>r.use==='dining')||b.diners>=6&&b.size>84&&i%2)) list.push({id:'dining',use:'dining',name:'餐厅',min:3.5,area:20})
    const weighted=list.map(r=>({...r,weight:r.area*(.63+rng()*.75)}))
    const across=rng()<.5
    let rooms,stairs=[]
    if(two){
      const split=levels(weighted,[0,0,width,depth],rng,i%4,loft)
      if(!split) continue
      ;({rooms,stairs}=split)
    }else if(p.studio&&!shell) rooms=compact(list,width,depth,rng,i%3,b.people>1)
    else{
      rooms=bands(weighted,[0,0,width,depth],across,rng)
      if(rooms.length!==list.length) continue
      if(rng()<.85) recess(rooms,across,rng)
    }
    if(!rooms.length) continue
    if(shell) for(const r of rooms) r.poly=r.poly.map(([x,z])=>[round(x+shell.box.x),round(z+shell.box.z)])
    const openings=connect(rooms,p,b,rng,shell)
    if(!openings) continue
    const light={hour:15.5,turn:0,cycle:false,lamps:'auto',...b.climate,...b.light}
    const levelsList=two?[{id:'g',y:0,height:2.7},{id:'u',y:2.86,height:2.7}]:[{id:'g',y:0,height:b.has.tall?2.95:2.75}]
    const plan={name:b.name??'家',rooms,openings,stairs,levels:levelsList,items:[],light,routine:b.routine}
    let cost=quality(plan,b,p,shell)
    if(cost==null) continue
    if(b.plot) cost+=30*(Math.max(0,width-b.plot[0])+Math.max(0,depth-b.plot[1]))
    const fit=satisfaction(features(plan),people)
    plans.push({plan,quality:cost,fit,variant:p.studio?i%3:two?i%4:0})
  }
  // Screen impractical splits before comparing the least satisfied resident, then the household.
  if(!plans.length) throw Error('No feasible split. Check minimum widths, fixed openings, pipes and indoor area.')
  const best=Math.min(...plans.map(c=>c.quality))
  const pool=plans.filter(c=>p.studio||two||c.quality<best+9)
  const rank=(a,b)=>b.fit.least-a.fit.least||b.fit.sum-a.fit.sum||a.quality-b.quality
  pool.sort((a,b)=>a.quality-a.fit.least*.14-(b.quality-b.fit.least*.14))
  const accepted=[]
  const limitPerKind=two?64:p.studio?22:64
  const seen=new Map()
  for(const c of pool){
    const n=seen.get(c.variant)??0
    if(n>=limitPerKind) continue
    seen.set(c.variant,n+1)
    const raw=c.plan
    const plan=normalize({...raw,rooms:raw.rooms.map(r=>({...r,...style.room(r)})),...(style.trim?{trim:style.trim}:{}),
      outside:style.white?{ground:style.ground,wall:style.white}:{}})
    plan.light=raw.light
    c.plan=plan
    rankLight(c,b)
    accepted.push(c)
  }
  const chosen=[],kinds=new Map()
  while(accepted.length&&chosen.length<count){
    const candidates=accepted.map(c=>({c,d:chosen.length?Math.min(...chosen.map(t=>distance(t,c.plan))):1}))
    const uses=t=>kinds.get(t.c.variant)??0
    const fewest=Math.min(...candidates.map(uses))
    const balanced=candidates.filter(t=>uses(t)===fewest)
    const varied=balanced.filter(t=>t.d>=.21)
    const shortlist=varied.length?varied:balanced
    const best=Math.min(...shortlist.map(t=>t.c.quality))
    const front=shortlist.filter(t=>t.c.quality<best+4.2)
    const finalists=(front.length?front:shortlist).sort((a,b)=>rank(a.c,b.c)||b.d-a.d)
    const next=finalists[0].c
    accepted.splice(accepted.indexOf(next),1)
    if(!check(next.plan,[],{strict:true}).some(q=>q.level==='error')){
      chosen.push(next.plan)
      kinds.set(next.variant,(kinds.get(next.variant)??0)+1)
    }
  }
  if(!chosen.length) throw Error('The stair, entrance or partition prevents a clear route.')
  return chosen
}
