import {cc0} from '../credits.js'
import {place,run,around,check} from '../index.js'
import {programme,bounds,area} from './rooms.js'
import {round,limit} from './brief.js'
import {aperture} from './daylight.js'
import {spans} from './layout.js'
import {turns} from './score.js'
import {pattern,homes} from './named.js'

const allSides=['north','east','south','west']
const style={
  modern:/modern|slim|white|steel|marble|shell/i,vintage:/vintage|classic|carved|painted|victorian|retro/i,
  warm:/wood|oak|walnut|cream|bouclé|linen|rattan|brass|wool|ceramic|cane/i,
  nordic:/white|light|birch|oak|wool|shell/i,japandi:/oak|wood|jute|paper|linen|rattan/i,
  playful:/colour|rainbow|pink|blue|green|yellow|painted/i
}
const label=a=>a.en+' '+a.zh+' '+(a.tags??[]).join(' ')
const match=(a,tokens)=>tokens.some(t=>label(a).toLowerCase().includes(t.toLowerCase()))
const sizeOf=(r,j)=>{const a=r.poly[j],b=r.poly[(j+1)%r.poly.length];return Math.hypot(a[0]-b[0],a[1]-b[1])}
const push=(p,yaw,x,z)=>[round(p[0]+x*Math.cos(yaw*Math.PI/180)+z*Math.sin(yaw*Math.PI/180)),p[1],
  round(p[2]+z*Math.cos(yaw*Math.PI/180)-x*Math.sin(yaw*Math.PI/180))]
const face=yaw=>allSides[((Math.round(-yaw/90)%4)+4)%4]
const error=q=>q.level==='error'
const clearances=new Set(['front','storageFront','chairBack','toiletSide','bedside'])
const optional=new Set(['nightstand','washer','toy','bookcase','wardrobe','plant','coffee','shoes','bowls'])
const checkSpace=new Set([...optional,'sofa','toilet','basin','desk','dog','bed'])
const counter=['sink','prep','hob','dishwasher']

// Floor furniture in generated rooms is aligned with the walls.
function footprint(i,a){
  const [w,,d]=a.size
  return {x:i.at[0],z:i.at[2],w:i.yaw%180?d:w,d:i.yaw%180?w:d}
}
const gap=(a,b)=>Math.hypot(Math.max(0,Math.abs(a.x-b.x)-(a.w+b.w)/2),Math.max(0,Math.abs(a.z-b.z)-(a.d+b.d)/2))

// Reduce the routing grid to one room, keeping the same inside wall faces and doorway centres.
function searchSpace(plan,r,walls){
  if(r.open) return {...plan,rooms:[r],openings:[],stairs:[]}
  if(r.poly.length!==4||r.use==='library'||r.use==='bathroom'||r.use==='living'&&(plan.stairs.length||area(r)<22)) return plan
  const edges=walls.filter(e=>e.r===r)
  const room={...r,poly:r.poly.map(a=>a.slice())}
  for(let j=0;j<4;j++){
    const parts=edges.filter(e=>e.edge===j)
    if(parts.some(e=>e.to)){
      if(parts.some(e=>!e.to||e.to.open)) return plan
      continue
    }
    const {k,sign}=parts[0],inset=(plan.wall.outer-plan.wall.inner)/2*sign*(k?-1:1)
    for(const i of [j,(j+1)%4]) room.poly[i][1-k]=round(room.poly[i][1-k]+inset)
  }
  const openings=[]
  for(const o of plan.openings.filter(o=>o.room===r.id||o.to===r.id)){
    const incoming=o.to===r.id
    const {c,k}=aperture(plan.rooms.find(t=>t.id===o.room),o)
    const edge=incoming?edges.find(e=>e.to?.id===o.room&&e.lo<=c&&e.hi>=c)?.edge:o.edge
    if(edge==null) return plan
    openings.push({...o,room:r.id,to:undefined,edge,at:round(Math.abs(c-room.poly[edge][k])),kind:incoming?'arch':o.kind})
  }
  return {...plan,rooms:[room],levels:plan.levels.filter(l=>l.id===r.level),stairs:[],openings,
    wall:{inner:plan.wall.inner,outer:plan.wall.inner}}
}

export function furnish(p,b,catalogue){
  const lib=(catalogue?.items??catalogue??[]).filter(a=>(b.licence!=='CC0'||cc0(a))&&!match(a,b.avoid))
  const assets=new Map(lib.map(a=>[a.id,a]))
  const taste=style[b.style]??style.warm
  const rating=a=>(taste.test(label(a))?2:0)+(match(a,b.colours)?4:0)+(a.licence==='CC0'?.5:0)
  const stock=[...lib].sort((a,c)=>rating(c)-rating(a))
  const find=(re,mount='floor',filter=()=>true)=>stock.find(a=>a.mount===mount&&re.test(a.en)&&filter(a))
  const uses=use=>p.rooms.find(r=>r.use===use)
  const living=uses('living'),kitchen=uses('kitchen')??living,bath=uses('bathroom'),study=uses('study')
  const items=(r,role)=>p.items.filter(i=>(!r||i.room===r.id)&&(!role||i.role===role))
  const walls=spans(p.rooms)
  const wants=key=>b.wanted?.some(w=>w.key===key)
  const spaces=new Map(p.rooms.filter(r=>!r.void).map(r=>[r,searchSpace(p,r,walls)]))
  const local=r=>({...spaces.get(r),items:items(r)})
  const subset=(r,...extra)=>[...new Set([...items(r).map(i=>assets.get(i.asset)),...extra].filter(Boolean))]
  const bedNear=(r,pose)=>items(r,'bed').some(i=>{
    const [w,,d]=assets.get(i.asset).size
    return Math.abs(i.at[0]-pose.at[0])<(i.yaw%180?d:w)/2+.85&&
      Math.abs(i.at[2]-pose.at[2])<(i.yaw%180?w:d)/2+.85
  })
  const y=r=>p.levels.find(l=>l.id===r.level).y
  const win=r=>p.openings.filter(o=>o.room===r.id&&['window','glass','sliding','french'].includes(o.kind))
  const foot=i=>footprint(i,assets.get(i.asset))
  const {cx,cz}=bounds(living)
  const middle={x:cx,z:cz,w:0,d:0}
  let mealRoute
  const byWindow=(r,f)=>win(r).some(o=>{
    const {point:[x,z],k}=aperture(r,o)
    return gap(f,{x,z,w:k?0:.9,d:k?.9:0})<.55
  })
  const wallList=r=>r.poly.map((_,j)=>j).sort((a,b)=>sizeOf(r,b)-sizeOf(r,a))
  const nearWindow=(r,side=false)=>{
    const o=win(r)[0]
    if(!o) return wallList(r)
    const k=aperture(r,o).k
    return side?k?['north','south','west','east']:['west','east','north','south']:[o.edge,...wallList(r).filter(j=>j!==o.edge)]
  }
  function item(r,a,role,pose,layer){
    const id=r.id+'-'+role+'-'+(items(r,role).length+1)
    return {id,room:r.id,asset:a.id,on:'floor',yaw:0,on_state:true,...pose,role,
      ...(a.lamp?{layer:layer??'task',lumens:a.lamp.lumens}:{})}
  }
  function exact(r,a,role,at,yaw=0,on='floor',layer){
    if(!a) return
    const i=item(r,a,role,{at:at.map(round),yaw,on},layer)
    const proposed={...(role==='rug'?p:spaces.get(r)),items:items(r).concat(i)}
    if(check(proposed,subset(r,a),{strict:true}).some(error)) return
    p.items.push(i)
    return i
  }
  function add(r,a,role,requests,layer){
    if(!a||!r) return
    const input=a.mount==='wall'?{...p,items:items(r)}:local(r),stock=subset(r,a)
    let fallback
    for(const req of requests){
      const pose=place(input,stock,{asset:a.id,room:r.id,...req})
      if(!pose.at) continue
      if(role==='hob'&&bedNear(r,pose)) continue
      if(pose.on==='floor'&&p.stairs.some(s=>s.from===r.level&&
        Math.abs(pose.at[0]-s.at[0])<.58+(pose.yaw%180?a.size[2]:a.size[0])/2&&
        pose.at[2]<s.at[1]+.2)) continue
      const i=item(r,a,role,pose,layer)
      if(role==='artTable'&&b.has.wheel){
        const {x,z,u,v}=bounds(r)
        // The return wall of a recessed entrance needs a full chair width past the table.
        if(r.poly.some(([a,c])=>a>x&&a<u&&c>z&&c<v&&gap(foot(i),{x:a,z:c,w:0,d:0})<(+b.access?.width||.95)+.06)) continue
      }
      if(mealRoute&&r===kitchen&&a.mount==='floor'&&!gap(foot(i),mealRoute)) continue
      if(role==='fridge'||role==='washer'&&r===kitchen){
        const f=foot(i)
        if(!items(r).some(t=>counter.includes(t.role)&&gap(f,foot(t))<.45&&Math.hypot(f.x-t.at[0],f.z-t.at[2])<=1.5)) continue
      }
      if(['sofa','reading','coffee'].includes(role)&&items(r).some(t=>
        ['fridge','larder','hob'].includes(t.role)&&gap(foot(i),foot(t))<.85)) continue
      if(r===living&&b.has.dog){
        if(['dog','plant','bookcase'].includes(role)&&byWindow(r,foot(i))) continue
        if(a.mount==='floor'&&gap(foot(i),middle)<.75&&['coffee','dog','bowls','plant','bookcase'].includes(role)) continue
      }
      // A legal footprint can still block a drawer or trap a dining chair.
      if(checkSpace.has(role)&&a.mount!=='surface'){
        const proposed={...input,items:input.items.concat(i)}
        if(b.has.wheel&&optional.has(role)&&a.mount==='floor'&&turns(proposed,b,stock).includes(r.id)) continue
        const problems=check(proposed,stock)
        if(problems.some(error)) continue
        if(problems.some(q=>clearances.has(q.code)&&q.ids.includes(i.id))){
          fallback??=i
          continue
        }
      }
      p.items.push(i)
      return i
    }
    if(fallback&&(!optional.has(role)||role==='washer'&&b.has.laundry)){
      p.items.push(fallback)
      return fallback
    }
  }
  const line=(edges,along,height)=>edges.map(against=>({against,along,height}))
  const floor=(r,re,role,edges=wallList(r),along=.5)=>add(r,find(re),role,line(edges,along))
  const wall=(r,re,role,edges=wallList(r),along=.5,height,layer)=>add(r,find(re,'wall'),role,line(edges,along,height),layer)
  const top=(base,re,role,u=.5,v=.5,layer)=>base&&add(p.rooms.find(r=>r.id===base.room),find(re,'surface'),role,[{on:base.id,u,v}],layer)
  const rug=(r,base,pattern,offset=0)=>{
    if(!base||b.has.wheel) return
    const a=find(pattern,'rug')
    if(a) exact(r,a,'rug',push(base.at,base.yaw,0,offset),base.yaw+(a.size[2]>a.size[0]?90:0))
  }
  function kitchenSet(r){
    const modules={fridge:/tall two-door refrigerator/i,sink:/sink base/i,prep:/drawer base/i,hob:/hob and oven/i,larder:/tall larder/i,
      dishwasher:/panel.ready dishwasher/i,pantry:/pull.out pantry/i,hood:/chimney cooker hood/i,cabinet:/wall cabinet 60/i}
    const a=Object.fromEntries(Object.entries(modules).map(([k,re])=>[k,find(re,['hood','cabinet'].includes(k)?'wall':'floor')]))
    const clear=j=>sizeOf(r,j)-p.openings.filter(o=>o.room===r.id&&o.edge===j).reduce((n,o)=>n+o.width,0)
    const edges=wallList(r).sort((x,y)=>clear(y)-clear(x))
    const sets=[['fridge','sink','dishwasher','prep','hob','larder'],['fridge','sink','prep','hob','larder'],
      ['fridge','sink','prep','hob','pantry'],['fridge','sink','prep','hob'],['sink','prep','hob']]
    let done=false
    const compact=spec.studio&&r===living
    const runs=compact?sets.slice(-2).flatMap(keys=>[keys,[...keys].reverse()]):sets.slice()
    // Below a window a continuous counter can fit without the upper cabinets.
    if(b.has.wheel) runs.splice(-1,0,[...sets.at(-2)].reverse())
    for(const keys of runs){
      if(done||keys.some(k=>!a[k])) continue
      const width=keys.reduce((n,k)=>n+a[k].size[0],0)
      const options=keys.map(k=>({asset:a[k].id,id:r.id+'-'+k+'-1'}))
      const upper=b.has.wheel&&keys.length===4?[]:keys.map(k=>k==='hob'?a.hood?.id:k==='prep'?a.cabinet?.id:null)
      for(const against of edges){
        if(sizeOf(r,against)<width+.1) continue
        for(const from of ['centre','left','right']){
          const result=run(local(r),subset(r,...Object.values(a)),{room:r.id,against,from,assets:options,upper})
          if(!result.items||bedNear(r,result.items[keys.indexOf('hob')])) continue
          for(const [j,it] of result.items.entries()){
            const role=keys[j]??(it.asset===a.hood?.id?'hood':'cabinet')
            p.items.push(item(r,assets.get(it.asset),role,{at:it.at,yaw:it.yaw,on:it.on}))
          }
          done=true
          break
        }
        if(done) break
      }
    }
    for(const k of ['sink','hob','prep']) if(!items(r,k).length)
      add(r,a[k]??find(({sink:/kitchen sink/i,hob:/electric stove/i})[k]??/$^/),k,line(edges,.76))
    if(!items(r,'fridge').length){
      const ends=[.1,.9,.5].flatMap(u=>line(edges,u))
      for(const fridge of [a.fridge,find(/mini fridge/i),find(/retro refrigerator/i)])
        if(add(r,fridge,'fridge',ends)) break
    }
    const prep=items(r,'prep')[0]??items(r,'pantry')[0]
    top(prep,b.has.tea?/electric kettle/i:/cutting board/i,b.has.tea?'kettle':'board',.42,.52)
    top(items(r,'dishwasher')[0],/herb pots|electric kettle/i,'herbs')
    if(b.has.island&&area(r)>14) add(r,find(/kitchen island/i),'island',[{centre:true,yaw:bounds(r).w>bounds(r).d?0:90}])
  }
  function dining(){
    const count=b.diners
    const table=find(count>=9?/long dining table/i:count>=5?/six.place/i:count>=3?/four.seat dining|^wooden table$/i:/small round table/i)
    const chair=find(count>=7?/^dining chair$|painted wooden chair/i:/shell chair|^dining chair$|upholstered dining/i,'floor',a=>a.size[0]<=.53)
    if(!table||!chair) return
    for(const r of new Set([uses('dining'),kitchen,living])){
      if(!r) continue
      const {cx,cz,w,d,x,z}=bounds(r)
      if(Math.max(w,d)<table.size[0]+1.35) continue
      const o=win(r)[0],window=o&&aperture(r,o).point
      const offsets=[[.5,.5],[.58,.55],[.38,.5],[.66,.5],[.5,.34],[.5,.68],[.74,.29],[.3,.72],[.27,.3],[.7,.71]]
      if(spec.studio) offsets.push([.18,.5],[.82,.5],[.5,.2],[.5,.8],[.25,.5],[.75,.5])
      const centres=offsets.map(([u,v])=>[x+u*w,z+v*d])
      if(window) centres.unshift([cx+(window[0]-cx)*.48,cz+(window[1]-cz)*.48])
      if(r===living&&b.has.dog) centres.sort(([x,z],[u,v])=>Number(Math.hypot(x-cx,z-cz)<1.2)-Number(Math.hypot(u-cx,v-cz)<1.2))
      const yaws=table.size[0]===table.size[2]?[0]:w>d?[0,90]:[90,0]
      const direct=b.has.wheel&&r===kitchen&&count===1
      const candidates=centres.map(at=>({at,yaws}))
      const prep=items(r,'prep')[0]
      if(prep&&count>=3){
        const [px,,pz]=push([cx,0,cz],prep.yaw,0,.24)
        candidates.unshift({at:[px,pz],yaws:[prep.yaw,prep.yaw+180]})
      }
      if(direct){
        // Keep the counter-facing edge free for the wheelchair, including after adding the lounge.
        candidates.length=0
        const width=+b.access?.width||.95
        for(const base of [...items(r,'prep'),...items(r,'sink')]) for(const span of [2.1,1.9,2.4]){
          const [px,,pz]=push(base.at,base.yaw,0,span)
          const sideways=base.yaw%180
          const route={x:(px+base.at[0])/2,z:(pz+base.at[2])/2,w:sideways?span-.8:width,d:sideways?width:span-.8}
          candidates.push({at:[px,pz],route,yaws:[90,-90,0].map(a=>a+base.yaw)})
        }
      }
      // Take the place with the least in the way of drawers, doors and chairs, not the first that is legal
      let best
      seek: for(const {at:[px,pz],route,yaws} of candidates) for(const yaw of yaws){
        const t=item(r,table,'table',{at:[round(px),y(r),round(pz)],yaw})
        if(route&&items(r).some(i=>i.on==='floor'&&(!gap(foot(i),route)||gap(foot(i),foot(t))<1.05))) continue
        const ids=Array.from({length:count},(_,j)=>r.id+'-diner-'+(j+1))
        const result=around({...spaces.get(r),items:items(r).concat(t)},subset(r,table,chair),{around:t.id,asset:chair.id,count,ids,force:true})
        if(!result.items||result.problems.some(error)) continue
        if(route&&(result.items.some(i=>!gap(foot(i),route))||result.problems.some(q=>clearances.has(q.code)))) continue
        const tight=result.problems.filter(q=>clearances.has(q.code)).length
        if(!best||tight<best.tight) best={tight,t,result,route,px,pz,yaw}
        if(!tight) break seek
      }
      if(best){
        const {t,result,route,px,pz,yaw}=best
        mealRoute=route
        p.items.push(t,...result.items.map(i=>({...i,role:'diner'})))
        top(t,b.has.tea?/tea set|coffee mugs|porcelain cup/i:/fruit bowl|croissant/i,b.has.tea?'tea':'fruit')
        const pendant=find(count>4?/linear dining pendant/i:/opal globe pendant/i,'ceiling')
        exact(r,pendant,'pendant',[px,y(r)+p.levels.find(l=>l.id===r.level).height,pz],yaw,'ceiling','task')
        rug(r,t,count>=5?/plain wool rug/i:/round braided/i)
        return
      }
      if(spec.studio&&count===1){
        for(const edge of wallList(r)){
          const t=floor(r,/^reading table$/i,'table',[edge])
          if(!t) continue
          const seat=add(r,chair,'diner',[{beside:t.id,side:'front',gap:.06,yaw:t.yaw+180}])
          if(seat) return
          p.items.pop()
        }
      }
    }
  }
  function bathroom(r){
    const edges=wallList(r)
    const shower=b.has.wheel?floor(r,/walk.in screen/i,'shower',edges,.2):null
    if(wants('bathtub')&&floor(r,pattern('bathtub'),'shower',edges,.01)) {}
    else if(!shower) floor(r,/corner shower/i,'shower',edges,.01)??floor(r,/bathtub/i,'shower',edges,.01)
    const loo=floor(r,/close.coupled toilet/i,'toilet',edges,.82)
    const basin=area(r)>(b.has.wheel?10:6.5)&&floor(r,/basin vanity/i,'basin',edges.slice().reverse(),.45)||
      wall(r,/small wall basin/i,'basin',edges,.65,b.has.wheel?.33:.38)
    if(basin){
      const side=face(basin.yaw),along=fraction(r,basin)
      wall(r,/illuminated mirror/i,'mirror',[side],along,1.19,'task')||wall(r,/round.*mirror/i,'mirror',[side],along,1.17)
      top(basin,/soap dispenser/i,'soap')
    }
    if(loo) wall(r,/toilet roll/i,'roll',[face(loo.yaw)],fraction(r,loo)+.16,.65)
    floor(r,/front.loading washing/i,'washer',edges,.95)
  }
  function fraction(r,i){
    const {w,d,x,z}=bounds(r)
    const u=(i.at[0]-x)/w,v=(i.at[2]-z)/d
    return ({north:u,east:v,south:1-u,west:1-v})[face(i.yaw)]
  }
  function sleep(r,info){
    const bed=info?.shared?/bunk bed/i:info?.double?b.has.tall?/platform bed/i:/upholstered double bed/i:/single bed/i
    const edges=wallList(r),order=edges.filter(j=>!win(r).some(o=>o.edge===j))
    const main=(wants('futon')&&!info?.shared&&futon(r,order,info?.double))||add(r,find(bed),'bed',[...line(order,b.has.wheel?.26:.5),...line(order,.22),...line(order,.78)])
    if(!main) return
    if(b.counts.baby&&(r.id==='bedroom'||r===living)) floor(r,/baby cot/i,'cot',[face(main.yaw),...edges],.88)
    const storage=area(r)>13&&floor(r,/sliding wardrobe/i,'wardrobe',edges,.79)||
      floor(r,/walnut wardrobe|open wardrobe rail/i,'wardrobe',edges,.88)||floor(r,/five.drawer chest/i,'wardrobe',edges,.83)||
      floor(r,/upholstered blanket chest/i,'wardrobe',edges,.45)
    if(info?.child) top(storage,/bear|wooden train|tin robot/i,'toy')
    const side=r!==living&&add(r,find(/nightstand/i,'floor',a=>a.size[0]<.54),'nightstand',
      ['right','left'].map(side=>({beside:main.id,side,gap:.06})))
    if(side) top(side,/portable table lamp/i,'night','',.5,'mood')
    if(info?.child&&area(r)>10) floor(r,/toy chest|rocking horse/i,'toy',edges,.12)
  }
  function futon(r,order,double){
    const a=find(pattern('futon')),n=p.items.length
    if(!a) return
    const main=add(r,a,'bed',[...line(order,.5),...line(order,.3),...line(order,.7)])
    if(!main) return
    if(double&&!add(r,a,'bed',['left','right'].map(side=>({beside:main.id,side,gap:.02})))){p.items.splice(n);return}
    const mat=wants('tatami')&&find(pattern('tatami'),'rug')
    if(mat) for(const bed of items(r,'bed')) exact(r,mat,'rug',bed.at,bed.yaw)
    return main
  }
  // What someone asked for by name comes before the extras nobody mentioned
  function wish(key){
    const mount=['tatami'].includes(key)?'rug':key==='dartboard'?'wall':'floor',a=find(pattern(key),mount)
    if(!a||p.items.some(i=>pattern(key).test(assets.get(i.asset).en))) return
    const rooms=homes(key).flatMap(use=>p.rooms.filter(r=>r.use===use&&!r.void))
    if(!rooms.length) rooms.push(living)
    const go=r=>{
      if(mount==='rug') return [[0,0],[.9,0],[-.9,0]].some(([x,z])=>{
        const {cx,cz}=bounds(r)
        return exact(r,a,'rug',[cx+x,y(r),cz+z])
      })
      if(key==='kotatsu'){
        const old=items(r,'coffee')[0],before=p.items.slice(),sofa=items(r,'sofa')[0]
        if(old) p.items=p.items.filter(i=>i!==old&&i.on!==old.id)
        const at=sofa?[.62,.5,.75].map(gap=>({beside:sofa.id,side:'front',gap})):[]
        const done=add(r,a,'coffee',[...at,...line(wallList(r),.5)])
        if(!done) p.items=before
        return done
      }
      const requests=[.5,.2,.8,.05,.95].flatMap(u=>line(wallList(r),u,key==='dartboard'?1.5:undefined))
      return add(r,a,key,requests)
    }
    for(const r of rooms){
      let done=go(r)
      for(const role of ['reading','bookcase','wardrobe']){
        if(done||r!==living) break
        const extra=items(r,role)
        if(!extra.length) continue
        const before=p.items.slice()
        p.items=p.items.filter(i=>!extra.includes(i)&&!extra.some(t=>i.on===t.id))
        done=go(r)
        if(!done) p.items=before
      }
      if(!done) continue
      if(key==='piano') add(r,find(/piano bench/i),'pianoseat',[{beside:done.id,side:'front',gap:.12,yaw:done.yaw+180}])
      return
    }
  }
  function workstation(r,j,paint=false){
    const order=nearWindow(r,!paint)
    if(j%2) [order[0],order[1]]=[order[1],order[0]]
    const along=j%2?.72:.3
    const desk=paint?add(r,find(/^wooden table$/i),'artTable',win(r).flatMap(o=>
      [.5,.4,.6,.28,.72].map(along=>({against:o.edge,along})))):
      add(r,find(/white drawer desk/i),'desk',[...line(order,along),...line(order,1-along)])??wall(r,/folding desk/i,'desk',order,along,.42)
    if(!desk) return
    if(paint){
      top(desk,/portable table lamp/i,'worklight',.12,.2,'task')
      if(b.has.wheel) return desk
    }
    const chair=add(r,find(/ergonomic swivel chair/i),'workseat',[{beside:desk.id,side:'front',gap:-.06,yaw:desk.yaw+180}])??
      add(r,find(/shell chair/i),'workseat',[{beside:desk.id,side:'front',gap:-.08,yaw:desk.yaw+180}])
    if(!chair){p.items.splice(p.items.indexOf(desk));return}
    if(paint) return desk
    const pc=top(desk,/all.in.one computer/i,'computer',.48,.23)??top(desk,/slim laptop/i,'computer')
    if(pc){
      top(desk,/mechanical keyboard/i,'keyboard',.48,.74)
      if(b.has.game) top(desk,/wireless mouse/i,'mouse',.83,.75)
    }
    top(desk,/portable table lamp/i,'worklight',.1,.17,'task')
    return desk
  }
  function lounge(r){
    const edges=nearWindow(r)
    const sofa=(b.people>2?floor(r,/three.seat linen sofa/i,'sofa',edges,.47):null)??
      floor(r,/two.seat fabric sofa/i,'sofa',edges,.5)??floor(r,/carved victorian sofa/i,'sofa',edges,.5)??
      floor(r,/bouclé loveseat/i,'sofa',edges,.5)??floor(r,/rattan armchair|wing chair/i,'sofa',edges,.5)
    if(!sofa) return
    for(const kind of ['dog','cat']) for(let j=0;j<b.counts[kind];j++){
      const a=find(kind==='dog'?/dog bed/i:/cat tree/i)
      add(r,a,kind,['left','right'].map(side=>({beside:sofa.id,side,gap:.1})).concat(line(edges,.1),line(edges,.9),line(edges,.5)))
    }
    if(b.readers||b.people>2||b.has.tea||b.has.host||b.people>1&&assets.get(sofa.asset).size[0]<1){
      const seat=floor(r,/wing chair|rattan armchair|vintage armchair/i,'reading',edges,.1)
      if(seat) wall(r,/wall reading lamp/i,'task',[face(seat.yaw)],fraction(r,seat),1.36,'task')
    }
    const table=add(r,find(b.has.tea?/chinese tea table/i:/marble coffee|modern coffee table|small wooden table/i),'coffee',
      [{beside:sofa.id,side:'front',gap:.7}])
    top(table,b.has.tea?/coffee mugs|porcelain cup/i:b.has.read?/art books|open book/i:/ceramic vase|slim vase/i,b.has.tea?'tea':b.has.read?'book':'vase')
    if(!b.has.wheel) rug(r,sofa,/berber diamond/i,.83)
    if(area(r)>17||b.has.read){
      const books=floor(r,/tall adjustable bookcase/i,'bookcase',wallList(r),.9)
      top(books,/modern books|art books/i,'book')
    }
    if(b.has.game) wall(r,/wall tv/i,'tv',[face(sofa.yaw+180)],1-fraction(r,sofa),.98)
  }
  function light(r){
    const lightExists=layer=>items(r).some(i=>i.layer===layer)
    if(r.open){
      for(const [j,layer] of ['ambient','mood','task'].entries()){
        const a=find(/garden bollard/i)
        const {x,z,u,v}=bounds(r)
        for(const [px,pz] of [[x+.24,z+.24],[u-.24,z+.24],[x+.24,v-.24],[u-.24,v-.24]])
          if(exact(r,a,layer,[px,y(r),pz],0,'floor',layer)) break
        if(!lightExists(layer)) add(r,a,layer,line(wallList(r),.16),layer)
      }
      return
    }
    const ceiling=(role,pattern,layer)=>add(r,find(pattern,'ceiling',a=>a.lamp),role,[{hang:true}],layer)
    ceiling('ambient',area(r)>21?/track spots|led panel/i:/flush ceiling/i,'ambient')||
      ceiling('ambient',/downlight/i,'ambient')
    if(!lightExists('task')){
      const focus=items(r).find(i=>['sink','bed','reading','shoes','desk','artTable','sofa'].includes(i.role))
      const edges=focus?[face(focus.yaw),...wallList(r)]:wallList(r)
      wall(r,/wall reading lamp|wall lamp/i,'task',edges,focus?fraction(r,focus):.36,1.66,'task')||
        ceiling('task',/downlight/i,'task')
    }
    if(!lightExists('mood')) wall(r,/sconce/i,'mood',wallList(r),.85,1.86,'mood')||ceiling('mood',/downlight/i,'mood')
  }
  const spec=programme(b)
  if(!uses('bedroom')) sleep(living,{double:b.people>1})
  kitchenSet(kitchen)
  for(const r of p.rooms.filter(r=>r.use==='bathroom')) bathroom(r)
  for(const r of p.rooms.filter(r=>r.use==='bedroom')) sleep(r,spec.privateRooms.find(t=>t.id===r.id)??{double:b.people>1})
  if(!spec.studio&&!items(null,'washer').length) add(kitchen,find(/front.loading washing/i),'washer',
    [.1,.9].flatMap(u=>line(wallList(kitchen),u)))
  if(b.has.paint) workstation(study??living,0,true)
  const count=Math.max(b.computers,!b.has.paint&&(b.has.desk||study)?1:0)
  for(let j=0;j<count;j++){
    for(const r of new Set([study,...p.rooms.filter(r=>r.use==='bedroom'&&b.has.separate).slice(j),living,uses('bedroom')]))
      if(r&&workstation(r,j)) break
  }
  dining()
  if(!items(null,'wardrobe').length) floor(living,/five.drawer chest/i,'wardrobe')??floor(living,/upholstered blanket chest/i,'wardrobe')
  lounge(living)
  for(const w of b.wanted??[]) wish(w.key)
  if(spec.studio&&!items(null,'washer').length) floor(kitchen,/front.loading washing/i,'washer',wallList(kitchen),.1)
  if(b.has.music){
    const r=study??living
    wall(r,/ukulele|guitar/i,'instrument')
    const media=floor(r,/oak sideboard|media unit/i,'media')
    top(media,/turntable/i,'record',.39,.5)
    top(media,/bookshelf speaker/i,'speaker',.88,.5)
  }
  if(b.has.paint) wall(study??living,/cork pinboard/i,'pinboard')
  const hall=uses('hall')??living
  const shoe=floor(hall,/shoe cabinet/i,'shoes',wallList(hall),.32)
  wall(hall,/wall coat rack/i,'hooks',shoe?[face(shoe.yaw),...wallList(hall)]:wallList(hall),shoe?fraction(hall,shoe):.36,1.46)
  if(b.has.cat) floor(bath,/litter box/i,'litter')??floor(hall,/litter box/i,'litter')
  if(b.has.cat||b.has.dog) floor(kitchen,/food and water bowls/i,'bowls')??floor(living,/food and water bowls/i,'bowls')
  for(const r of p.rooms){
    if(r.void) continue
    if(r.open){
      const {x,z,w,d,cx,cz}=bounds(r)
      const {k,line:wallLine}=aperture(living,p.openings.find(o=>o.to===r.id))
      const far=(k?x:z)===wallLine
      const seat=k?[x+(far?w-.43:.43),y(r),cz]:[cx,y(r),z+(far?d-.43:.43)]
      const yaw=k?(far?-90:90):(far?180:0)
      exact(r,find(/garden bench/i),'bench',seat,yaw)??exact(r,find(/^garden chair/i),'bench',seat,yaw)
      if(r.use==='garden'){
        const plants=['fs-azalea','fs-garden-fern','fs-hosta','fs-daisies']
        for(const [j,id] of plants.entries()){
          const offset=j<2?.68:1.18
          const u=w>d?offset:.65,v=w>d?.65:offset
          exact(r,assets.get(id),'plant',[j%2?x+w-u:x+u,y(r),j%2?z+d-v:z+v])
        }
      }
      if(!items(r,'plant').length){
        const planter=exact(r,find(/lavender in a planter/i),'plant',k?[seat[0],y(r),z+.5]:[x+.5,y(r),seat[2]])
        if(!planter) floor(r,/lavender in a planter/i,'plant',wallList(r),.18)
      }
    }
    if(r.use==='library'&&bounds(r).w<2.56) floor(r,/tall adjustable bookcase/i,'bookcase')
    if(['study','bedroom','living'].includes(r.use)){
      if(b.has.plants||r===living) floor(r,/snake plant|lavender in a planter|broad.leaf potted/i,'plant',nearWindow(r),.74)
      wall(r,/frame|framed picture/i,'picture',wallList(r),.5,1.18)
    }
    light(r)
  }
  return p
}
