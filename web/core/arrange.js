// An agent says where things belong; this works out the metres. arrange() turns a draft into a plan, mend() repairs one.
import {normalize} from './plan.js'
import {layout,ceilingY,OUTSIDE,yard} from './layout.js'
import {context,inspect,check,fitOpening} from './check.js'
import {body} from './resolve.js'
import {place} from './place.js'
import {stairStart} from './build/stairs.js'
import {add,sub,dot,pairs,unit,left,right,front,yawOf,range,inside,area,round,world,xz,len} from './math.js'

const compass={north:[0,1],south:[0,-1],west:[1,0],east:[-1,0]}
const names={left:0,west:0,north:0,middle:.5,centre:.5,center:.5,right:1,east:1,south:1}
const fail=(path,message)=>{throw Object.assign(new Error(message),{path})}
const cm=m=>Math.round(Math.abs(m)*100)

function box(v,path){
  if(!Array.isArray(v)||v.length!==4||!v.every(Number.isFinite)||v[2]<=v[0]||v[3]<=v[1]) fail(path,'Expected [west,north,east,south] in metres')
  const [x,z,u,w]=v
  return [[x,z],[u,z],[u,w],[x,w]]
}
// The walls of a room that face one way, longest first
function edges(room,side,path){
  const n=compass[side]
  if(!n) fail(path,'Use north, south, east or west')
  const turn=Math.sign(area(room.poly))
  const list=pairs(room.poly).map(([a,b],edge)=>({edge,a,b,v:unit(sub(b,a)),length:len(sub(b,a))}))
    .filter(e=>dot(left(e.v).map(x=>x*turn),n)>.99).sort((a,b)=>b.length-a.length)
  if(!list.length) fail(path,room.id+' has no '+side+' wall')
  return list
}
const forward=v=>v[0]+v[1]>0

function openings(draft){
  const rooms=new Map(draft.rooms.map(r=>[r.id,r]))
  return (draft.openings??[]).map((o,i)=>{
    const path='openings['+i+']'
    if(o.wall==null&&!o.between) return o
    const {wall,between,along='middle',at,...rest}=o
    if(at!=null) fail(path+'.at','With wall or between use along: x of its middle on a north or south wall, z on an east or west wall')
    let room=rooms.get(rest.room??between?.[0]),e,lo=0,hi
    if(!room) fail(path,'Unknown room '+(rest.room??between?.[0]))
    if(between){
      const other=rooms.get(between[1])
      if(!other) fail(path,'Unknown room '+between[1])
      const shared=[]
      for(const [edge,[a,b]] of pairs(room.poly).entries()) for(const [c,d] of pairs(other.poly)){
        const v=unit(sub(b,a)),n=left(v)
        if(Math.abs(dot(sub(c,a),n))>.001||Math.abs(dot(sub(d,a),n))>.001) continue
        const t=[dot(sub(c,a),v),dot(sub(d,a),v)],lo=Math.max(0,Math.min(...t)),hi=Math.min(len(sub(b,a)),Math.max(...t))
        const n2=left(v).map(x=>x*Math.sign(area(room.poly))),face=Object.keys(compass).find(k=>dot(compass[k],n2)>.99)
        if(hi-lo>.3&&(!wall||wall===face)) shared.push({face,edge,a,b,v,lo,hi,length:len(sub(b,a))})
      }
      e=shared.sort((a,b)=>b.hi-b.lo-a.hi+a.lo)[0]
      if(!e) fail(path,between.join(' and ')+' share no '+(wall?wall+' ':'')+'wall')
      const faces=[...new Set(shared.map(s=>s.face))]
      if(faces.length>1) fail(path,`${between.join(' and ')} meet on more than one side of ${room.id}. Add wall: ${faces.join(' or ')}`)
      lo=e.lo;hi=e.hi
      rest.to=other.id
    }else{
      let list=edges(room,wall,path+'.wall')
      if(typeof along==='number'){
        const k=['north','south'].includes(wall)?0:1
        list=list.filter(e=>along>=Math.min(e.a[k],e.b[k])&&along<=Math.max(e.a[k],e.b[k]))
        if(!list.length) fail(path+'.along',`The ${wall} wall of ${room.id} does not reach ${along}`)
      }
      e=list[Math.min(list.length-1,rest.nth??0)]
      hi=e.length
    }
    delete rest.nth
    const width=rest.width??({'double-door':1.8,sliding:1.8,french:1.8,window:1.5}[rest.kind]??.9)
    const f=forward(e.v),span=hi-lo
    let t=typeof along==='string'?names[along]:along-Math.min(...[e.a,e.b].map(q=>q[Math.abs(e.v[0])>.5?0:1]))-(f?lo:e.length-hi)
    if(!Number.isFinite(t)) fail(path+'.along','Use x or z in metres on the plan, or left, middle, right')
    if(typeof along==='string') t=t===0?width/2+.15:t===1?span-width/2-.15:span/2
    return {...rest,room:room.id,edge:e.edge,at:round(f?lo+t:hi-t)}
  })
}

// A window or glass wall that goes on through a double height: tall is its full height in metres.
function tall(p){
  const {cuts}=layout(p)
  for(const o of [...p.openings]){
    if(typeof o.tall!=='number') continue
    const total=o.tall,c=cuts.find(c=>c.o===o),level=c?.w.level
    delete o.tall
    const up=p.levels.filter(l=>l.y>(level?.y??Infinity)).sort((a,b)=>a.y-b.y)[0]
    o.height=round(Math.min(total,(up?ceilingY(p,level)-level.y:level?.height??total)-o.sill))
    if(!up||total<=o.height+.3) continue
    const w=layout(p).walls.find(w=>w.level===up&&!w.rail&&w.sides.some(s=>s.room.void&&dot(s.normal,c.s.normal)>.99&&
      Math.abs(dot(sub(c.center,w.a),s.normal))<.01)&&dot(sub(c.center,w.a),w.v)>0&&dot(sub(c.center,w.b),w.v)<0)
    if(!w) continue
    const s=w.sides.find(s=>s.room.void)
    p.openings.push({id:o.id+'-high',room:s.room.id,kind:o.kind,edge:s.edge,at:round(dot(sub(c.center,s.room.poly[s.edge]),s.v)),width:o.width,open:0,
      sill:0,height:round(Math.min(level.y+o.sill+total-up.y,up.height-.05)),tall:o.id,...(o.trim&&{trim:o.trim}),...(o.grid&&{grid:o.grid})})
  }
}

// A set moves as one: its things keep their distances.
function expand(entry,sets,i){
  const set=sets.find(s=>s.id===entry.set)
  if(!set) fail('items['+i+'].set','Unknown set '+entry.set+'. See sets().')
  const drop=new Set([].concat(entry.without??[])),swap=entry.swap??{},key=entry.id??entry.set.split('-')[0]+(i+1)
  return set.items.filter(t=>!drop.has(t.role)&&!drop.has(t.id)).map(t=>({t,entry,set,
    item:{id:key+'-'+t.id,asset:swap[t.id]??swap[t.role]??t.asset,room:entry.room,
      ...(entry.on_state!=null&&{on_state:entry.on_state}),
      on:['floor','wall','ceiling'].includes(t.on)?t.on:t.on==='rug'?'floor':key+'-'+t.on}}))
}

function placer(p,lib,notes=[],unplaced=[]){
  const assets=new Map(lib.map(a=>[a.id,a]))
  let ctx=context(p,lib)
  const taken=new Set([...p.levels,...p.rooms,...p.openings,...p.stairs].map(t=>t.id))
  const commit=item=>{
    let id=item.id??item.asset.replace(/^[a-z]+-/,''),n=1,base=id
    while(taken.has(id)) id=base+'-'+ ++n
    taken.add(id)
    p.items.push({on_state:true,...item,id})
    ctx=context(p,lib)
    return id
  }
  const errors=(item,asset)=>{
    let count=0,first
    inspect(ctx,body(item,asset),(_c,ids,en,_z,_f,level='error')=>{if(level!=='warning'){count++;first??=ids.slice(1).join(', ')+' · '+en}})
    return {count,first}
  }
  // The nearest free place, sliding along the wall when it stands against one
  function settle(item,asset,wall,reach=1.6){
    if(!errors(item,asset).count) return {item,moved:0}
    const why=errors(item,asset).first,at=xz(item.at),tries=[]
    const step=.04,n=Math.ceil(reach/step)
    if(wall) for(let i=1;i<=n;i++) for(const s of [1,-1]) tries.push([add(at,wall,s*i*step),i*step])
    else for(let i=-n;i<=n;i+=1) for(let j=-n;j<=n;j+=1){
      const d=Math.hypot(i,j)*step
      if(d<=reach&&(d<.32||!((i|j)&1))) tries.push([add(at,[i*step,j*step]),d])
    }
    tries.sort((a,b)=>a[1]-b[1])
    for(const [q,d] of tries){
      const next={...item,at:[round(q[0]),item.at[1],round(q[1])]}
      if(!errors(next,asset).count) return {item:next,moved:d,why}
    }
    return {why}
  }
  function wallFor(room,side,near,path){
    const list=ctx.walls.flatMap(w=>w.rail||w.hidden?[]:w.sides.filter(s=>s.room===room).map(s=>({w,s})))
      .filter(({s})=>!side||dot(s.normal,compass[side]??fail(path,'Use north, south, east or west'))>.99)
    if(!list.length) fail(path,`${room.id} has no solid ${side??''} wall`)
    if(!near) return list.sort((a,b)=>b.w.length-a.w.length)[0]
    return list.map(t=>({...t,d:Math.abs(dot(sub(near,t.w.a),t.s.normal))+Math.max(0,-dot(sub(near,t.w.a),t.w.v),dot(sub(near,t.w.b),t.w.v))}))
      .sort((a,b)=>a.d-b.d)[0]
  }
  // Where along the wall: x or z in metres on the plan, or left, middle, right
  function alongWall({w,s},room,along,width,near){
    const lo=width/2+Math.max(0,w.inset(false,s.normal))+.016,hi=w.length-width/2-Math.max(0,w.inset(true,s.normal))-.016
    let u
    if(near) u=dot(sub(near,w.a),w.v)
    else{
      const f=forward(w.v),axis=Math.abs(w.v[0])>.5?0:1
      if(typeof along==='string'||along==null){
        const t=names[along??'middle']??.5
        u=f?lo+(hi-lo)*t:hi-(hi-lo)*t
      }else{
        u=(along-w.a[axis])*w.v[axis]
      }
    }
    return Math.max(Math.min(lo,hi),Math.min(hi,u))
  }
  function put({e,i,group}){
    const path='items['+i+']'
    try{
      if(e.room===OUTSIDE&&!group){
        const asset=assets.get(e.asset)
        if(!asset) fail(path,'Unknown asset '+e.asset+'. Search the catalogue.')
        if(!Array.isArray(e.at)) fail(path,'Outside needs at:[x,z]')
        const item={...e,on:'floor',yaw:e.yaw??0,at:[round(e.at[0]),yard(p),round(e.at.at(-1))]},r=errors(item,asset)
        if(r.count) fail(path,r.why??'Does not fit there')
        commit(item)
        return
      }
      const room=p.rooms.find(r=>r.id===(e.room??p.items.find(t=>t.id===(e.on??e.beside??e.facing))?.room))
      if(!room||room.void) fail(path,'Unknown room '+e.room)
      const level=p.levels.find(l=>l.id===room.level)
      if(group){
        // Its back edge lies on the wall; one looks at it from inside the room
        const {set}=group[0],[W]=set.size
        let origin,f
        if(e.against){
          const hit=wallFor(room,e.against,Array.isArray(e.at)?e.at:null,path)
          f=hit.s.normal
          const u=alongWall(hit,room,e.along,W,Array.isArray(e.at)?e.at:null)
          origin=add(add(add(hit.w.a,hit.w.v,u),f,hit.w.half+.004),right(f),-W/2)
        }else{
          if(!Array.isArray(e.at)) fail(path,'Give against or at')
          f=front(e.yaw??0)
          origin=add(add(e.at,right(f),-W/2),f,-set.size[2]/2)
        }
        const yaw=yawOf(f)
        const made=new Map()
        for(const {t,item} of group.sort((a,b)=>(a.t.on==='rug')-(b.t.on==='rug')||(!['floor','wall','ceiling','rug'].includes(a.t.on))-(!['floor','wall','ceiling','rug'].includes(b.t.on)))){
          const asset=assets.get(item.asset)
          if(!asset){unplaced.push({item:item.id,why:'Unknown asset '+item.asset});continue}
          const q=world(origin,f,t.at[0],t.at[2])
          const up=t.on==='ceiling'?ceilingY(p,level):level.y+t.at[1]
          const parent=item.on.startsWith((e.id??'')) &&!['floor','wall','ceiling'].includes(item.on)?made.get(item.on):null
          if(!['floor','wall','ceiling'].includes(item.on)&&!parent) continue
          const it={...item,on:parent?.id??item.on,at:[round(q[0]),round(up),round(q[1])],yaw:round(yaw+t.yaw)}
          if(it.on==='wall') onWall(it,asset,room)
          if(parent){
            const shift=sub(xz(parent.at),parent.from),n=p.items.length
            try{put({e:{...item,on:parent.id,yaw:it.yaw,at:add(xz(it.at),shift)},i})}catch(err){
              if(!err.path) throw err
              unplaced.push({item:item.id,asset:item.asset,why:err.message})
            }
            if(p.items[n]) made.set(item.id,{...p.items[n],from:xz(it.at)})
            continue
          }
          const was=xz(it.at),r=settle(it,asset,it.on==='wall'||e.against&&t.at[2]<asset.size[2]?right(front(it.yaw)):null,.8)
          if(!r.item){unplaced.push({item:item.id,asset:item.asset,why:r.why});continue}
          if(r.moved>.05) notes.push(`${item.id}: moved ${cm(r.moved)} cm (${r.why})`)
          const id=commit(r.item)
          made.set(item.id,{...r.item,id,from:was})
        }
        return
      }
      const {against,along,beside,side,gap,facing,distance,near,u,v,height,centre,...rest}=e
      const asset=assets.get(e.asset)
      if(!asset) fail(path,'Unknown asset '+e.asset+'. Search the catalogue.')
      const mount=asset.mount??'floor',[w,h,d]=asset.foot?[asset.foot[0],asset.size[1],asset.foot[1]]:asset.size
      const item={...rest,room:room.id}
      const at=Array.isArray(e.at)?e.at.length===3?[e.at[0],e.at[2]]:e.at:null
      let slide=null
      if(mount==='surface'){
        const parent=ctx.bodies.find(b=>b.id===e.on)
        if(!parent) fail(path,'Name the thing it stands on: on:"desk"')
        const yaw=e.yaw??parent.item.yaw,ok=[]
        const tops=[...parent.asset.tops??[]].sort((a,b)=>b.y-a.y)
        if(!tops.length) fail(path,e.on+' has no top')
        const rel=yaw-parent.item.yaw,quarter=Math.abs(Math.cos(rel*Math.PI/180)),cross=Math.abs(Math.sin(rel*Math.PI/180))
        const hw=(w*quarter+d*cross)/2,hd=(w*cross+d*quarter)/2
        for(const t of tops) if(t.x[1]-t.x[0]>=2*hw-.001&&t.z[1]-t.z[0]>=2*hd-.001&&(e.shelf==null||tops[e.shelf]===t)){
          let x=t.x[0]+hw+(names[u]??u??.5)*(t.x[1]-t.x[0]-2*hw),z=t.z[0]+hd+(names[v]??v??.5)*(t.z[1]-t.z[0]-2*hd)
          if(at){
            const q=sub(at,xz(parent.item.at))
            x=Math.max(t.x[0]+hw,Math.min(t.x[1]-hw,dot(q,parent.r)));z=Math.max(t.z[0]+hd,Math.min(t.z[1]-hd,dot(q,parent.f)))
          }
          for(let i=0;i<=20;i++) for(let j=0;j<=8;j++){
            const X=t.x[0]+hw+(t.x[1]-t.x[0]-2*hw)*i/20,Z=t.z[0]+hd+(t.z[1]-t.z[0]-2*hd)*j/8
            ok.push([X,Z,t.y,Math.hypot(X-x,Z-z)+(tops[0].y-t.y)])
          }
          ok.push([x,z,t.y,(tops[0].y-t.y)-.001])
        }
        delete item.shelf
        if(!ok.length) fail(path,`${e.asset} is ${cm(w)} × ${cm(d)} cm, too large for the top of ${e.on}`)
        let done
        for(const [x,z,y,cost] of ok.sort((a,b)=>a[3]-b[3])){
          const q=world(xz(parent.item.at),parent.f,x,z),next={...item,on:e.on,yaw,at:[round(q[0]),round(parent.item.at[1]+y),round(q[1])]}
          if(!errors(next,asset).count){done=next;if(cost>.06) notes.push(`${e.id??e.asset}: moved ${cm(cost)} cm on ${e.on} to a free spot`);break}
        }
        if(!done) fail(path,'No free spot left on '+e.on)
        commit(done)
        return
      }
      if(beside||facing){
        const r=place(p,lib,{asset:e.asset,room:room.id,beside,facing,side,gap,distance,yaw:e.yaw})
        if(!r.at) fail(path,r.reason)
        commit({...item,at:r.at,yaw:r.yaw,on:r.on})
        return
      }
      if(mount==='ceiling'){
        const [x,z]=at??[range(room.poly,[1,0]),range(room.poly,[0,1])].map(([a,b])=>(a+b)/2)
        Object.assign(item,{on:'ceiling',yaw:e.yaw??0,at:[x,ceilingY(p,level),z]})
      }else if(mount==='wall'){
        const hit=wallFor(room,against,at,path),f=hit.s.normal,q=add(add(hit.w.a,hit.w.v,alongWall(hit,room,along,w,at)),f,hit.w.half)
        Object.assign(item,{on:'wall',yaw:yawOf(f),at:[q[0],level.y+(height??asset.height??Math.max(.1,1.5-h/2)),q[1]]})
        slide=hit.w.v
      }else{
        let q=at,yaw=e.yaw??0
        if(against){
          const hit=wallFor(room,against,at,path),f=hit.s.normal
          yaw=e.yaw??yawOf(f)
          const turned=Math.abs(dot(right(front(yaw)),hit.w.v))>.7
          q=add(add(hit.w.a,hit.w.v,alongWall(hit,room,along,turned?w:d,at)),f,hit.w.half+(turned?d:w)/2+(gap??.018))
          slide=hit.w.v
        }
        q??=[range(room.poly,[1,0]),range(room.poly,[0,1])].map(([a,b])=>(a+b)/2)
        Object.assign(item,{on:'floor',yaw,at:[q[0],level.y,q[1]]})
      }
      item.at=item.at.map(round)
      let r=settle(item,asset,slide)
      if(!r.item&&slide&&mount==='floor') r=settle(item,asset,null,.5)
      if(!r.item) fail(path,r.why)
      if(r.moved>.05) notes.push(`${e.id??e.asset}: moved ${cm(r.moved)} cm (${r.why})`)
      commit(r.item)
    }catch(err){
      if(!err.path) throw err
      unplaced.push({item:e.id??e.set??e.asset,why:err.message})
    }
  }
  function onWall(it,asset,room){
    const hit=wallFor(room,null,add(xz(it.at),front(it.yaw),-.05),'wall')
    const near=ctx.walls.flatMap(w=>w.rail||w.hidden?[]:w.sides.filter(s=>s.room===room&&dot(s.normal,front(it.yaw))>.99).map(s=>({w,s})))
      .sort((a,b)=>Math.abs(dot(sub(xz(it.at),a.w.a),a.s.normal)-a.w.half)-Math.abs(dot(sub(xz(it.at),b.w.a),b.s.normal)-b.w.half))[0]??hit
    const off=dot(sub(xz(it.at),near.w.a),near.s.normal)-near.w.half,q=add(xz(it.at),near.s.normal,-off)
    it.at=[round(q[0]),it.at[1],round(q[1])]
  }
  return {put,commit,errors,notes,unplaced,get ctx(){return ctx}}
}

export function arrange(draft,{catalogue,sets=[]}={}){
  const lib=Array.isArray(catalogue)?catalogue:catalogue?.items??[]
  const setList=Array.isArray(sets)?sets:sets.sets??[]
  const notes=[],unplaced=[]
  let p
  try{
    if(!draft||typeof draft!=='object') fail('draft','Expected a draft object')
    const {about,...base}=structuredClone(draft)
    base.rooms=(base.rooms??[]).map((r,i)=>{
      const {box:b,...rest}=r
      return b?{...rest,poly:box(b,'rooms['+i+'].box')}:r
    })
    base.openings=openings(base)
    base.stairs=(base.stairs??[]).map((s,i)=>{
      if(!s.end) return s
      const {end,...rest}=s,y=id=>base.levels?.find(l=>l.id===id)?.y
      const rise=y(rest.to??base.levels?.[1]?.id)-y(rest.from??base.levels?.[0]?.id)
      if(!(rise>0)) fail('stairs['+i+']','Name the levels it links, with their heights')
      return {kind:'straight',...rest,at:stairStart({...rest,end,rise})}
    })
    base.items=[]
    p=normalize(base)
    tall(p)
  }catch(e){return {error:(e.path?e.path+' · ':'')+e.message}}
  // Walls and corners take their share before a door does
  for(let k=0;k<p.openings.length;k++){
    const {cuts}=layout(p),o=p.openings[k],c=cuts.find(c=>c.o===o)
    if(!c) continue
    const cmd=fitOpening(p,c),next=cmd?.plan.openings[k]
    if(!next) continue
    if(Math.abs(next.at-o.at)>.002||o.width-next.width>.002||o.height-next.height>.002){
      p.openings[k]=next
      notes.push(`${o.id}: ${next.width<o.width-.002?`${cm(next.width)} cm wide instead of ${cm(o.width)}`:`moved ${cm(next.at-o.at)} cm`} to fit its wall`)
    }
  }
  const {put}=placer(p,lib,notes,unplaced)
  const list=(draft.items??[]).flatMap((e,i)=>e.set?[{group:expand(e,setList,i),e,i}]:e.asset?[{e,i}]:fail0(i))
  function fail0(i){unplaced.push({item:'items['+i+']',why:'Give an asset or a set'});return []}
  list.forEach(put)
  return {plan:p,notes,unplaced,problems:check(p,lib)}
}

// Small physical slips only: a door past its corner, a thing in a wall or 3 cm above its shelf.
export function mend(input,{catalogue}={}){
  const lib=Array.isArray(catalogue)?catalogue:catalogue?.items??[],moved=[]
  let p
  try{p=normalize(input)}catch(e){return {error:(e.path?e.path+' · ':'')+e.message}}
  const old=check(p,lib),count=list=>list.filter(q=>q.level==='error').length
  for(let k=0;k<p.openings.length;k++){
    const o=p.openings[k],c=layout(p).cuts.find(c=>c.o===o)
    if(!c||o.by==='human') continue
    const next=fitOpening(p,c)?.plan.openings[k]
    if(next&&(Math.abs(next.at-o.at)>.002||o.width-next.width>.002||o.height-next.height>.002)){p.openings[k]=next;moved.push({id:o.id,why:'did not fit its wall'})}
  }
  const assets=new Map(lib.map(a=>[a.id,a])),items=p.items,order=new Map(items.map((i,k)=>[i.id,k])),shifted=new Map()
  const rank=i=>({surface:2,wall:1,ceiling:1})[assets.get(i.asset)?.mount]??0
  p.items=[]
  const unplaced=[],place=placer(p,lib,[],unplaced)
  // What a person placed stays, and the rest makes way
  for(const i of [...items].sort((a,b)=>(b.by==='human')-(a.by==='human')||rank(a)-rank(b))){
    const asset=assets.get(i.asset),s=shifted.get(i.on)
    const now=s&&i.by!=='human'?{...i,at:i.at.map((v,k)=>round(v+s[k]))}:i
    const bad=asset&&i.by!=='human'&&place.errors(now,asset)
    if(!bad?.count){place.commit(now);continue}
    const f=front(i.yaw),side=Object.keys(compass).find(k=>dot(compass[k],f)>.99),at=xz(now.at),e={...now,at}
    if(asset.mount==='wall'){e.against=side;e.height=i.at[1]-(p.levels.find(l=>l.id===p.rooms.find(r=>r.id===i.room)?.level)?.y??0)}
    if(asset.mount==='surface'&&!p.items.some(t=>t.id===i.on)){place.commit(now);continue}
    if((asset.mount??'floor')==='floor'&&side&&place.ctx.walls.some(w=>!w.rail&&!w.hidden&&w.sides.some(s=>s.room.id===i.room&&dot(s.normal,f)>.99&&
      Math.abs(dot(sub(add(at,f,-asset.size[2]/2),w.a),s.normal)-w.half)<.25)&&dot(sub(at,w.a),w.v)>0&&dot(sub(at,w.b),w.v)<0)) e.against=side
    const n=p.items.length
    place.put({e,i:n})
    const made=p.items[n]
    if(!made){place.commit(now);continue}
    const by=made.at.map((v,k)=>v-i.at[k])
    shifted.set(i.id,by)
    moved.push({id:i.id,by:cm(Math.hypot(...by)),why:bad.first})
  }
  p.items.sort((a,b)=>order.get(a.id)-order.get(b.id))
  const problems=check(p,lib)
  // Never hand back something worse
  if(count(problems)>count(old)) return {plan:normalize(input),moved:[],problems:old}
  return {plan:p,moved,problems}
}
