import {dragIssue,itemMove,roomMove,wallMove,openingMove,turnRoom,takeRoom,dropRoom,removeRoom} from '../core/build/index.js'
import {clearance,rowSnap,swap,swapTarget} from './build/furniture.js'
import {clamp,edgeAt,inside,nearest,locate,onTop,snap} from './geometry.js'
import {yard} from '../core/layout.js'

export function roomSnap(room,rooms,by){
  const box=bounds(room)
  const neighbors=rooms.filter(r=>r.id!==room.id&&r.level===room.level&&bounds(r).every(([a,b],k)=>
    box[k][0]+by[k]<=b+.3&&box[k][1]+by[k]>=a-.3))
  return by.map((d,k)=>{
    let gap=.300001,best=snap(d,.1)
    for(const q of room.poly) for(const r of neighbors) for(const t of r.poly){
      const diff=t[k]-q[k]
      if(Math.abs(diff-d)<gap){best=snap(diff,.0001);gap=Math.abs(diff-d)}
    }
    return best
  })
}
export function placement(plan,l,a,q,yaw,height,auto,free){
  const pos=within(plan,l,a,q,yaw,height,auto,free)
  if(pos||(a.mount??'floor')!=='floor'||!plan.rooms.length) return pos
  // Beside the house it stands on the ground
  const low=Math.min(...plan.levels.map(t=>t.y))
  if(l.y!==low||plan.rooms.some(r=>r.level===l.id&&inside(q,r.poly))) return
  return {room:'outside',asset:a.id,on:'floor',at:[q[0],yard(plan),q[1]],yaw}
}
function within(plan,l,a,q,yaw,height,auto,free){
  if(!free||a.mount==='wall') return locate(plan,l,a,q,yaw,height,auto)
  const room=plan.rooms.find(r=>r.level===l.id&&!r.void&&inside(q,r.poly))
  if(!room) return
  const ceiling=a.mount==='ceiling'
  const y=ceiling?Math.min(l.y+l.height,...plan.levels.filter(t=>t.y>l.y).map(t=>t.y-.16)):l.y
  return {room:room.id,asset:a.id,on:ceiling?'ceiling':'floor',at:[q[0],y,q[1]],yaw}
}
export function openingAt(p,hit){
  if(!hit||hit.id||!['wall','door','glass','window','trim'].includes(hit.meta.kind)) return
  const {x,z}=hit.at,point=[x,z]
  let best,dist=Infinity
  for(const o of p.openings){
    const room=p.rooms.find(r=>r.id===o.room)
    if(!room||room.level!==hit.meta.level) continue
    const e=edgeAt(room,o.edge,point)
    const along=Math.abs(e.at-o.at)
    if(along>o.width/2+.08||e.dist>Math.max(p.wall.outer,.24)&&!hit.meta.name?.includes('-'+o.id+'-')) continue
    if(e.dist<dist){
      best={opening:o.id,end:along>o.width*.36?Math.sign(e.at-o.at):0}
      dist=e.dist
    }
  }
  return best
}
const area=poly=>Math.abs(poly.reduce((s,[x,z],i)=>{
  const [u,v]=poly[(i+1)%poly.length]
  return s+x*v-z*u
},0))/2
const bounds=r=>[0,1].map(k=>{
  const v=r.poly.map(q=>q[k])
  return [Math.min(...v),Math.max(...v)]
})
const middle=r=>{
  const c=bounds(r).map(([a,b])=>(a+b)/2)
  if(inside(c,r.poly)) return c
  const e=edgeAt(r,0,c)
  return e.a.map((v,k)=>(v+e.b[k])/2+e.normal[k]*.15)
}
const offset=(q,d)=>q.map((v,k)=>v+d[k])
const subtract=(q,d)=>q.map((v,k)=>v-d[k])
const meters=n=>Number(n.toFixed(2))+' m'
const reason={
  outside:['超出房间','Outside the room'],rooms:['房间重叠了','Rooms overlap'],wall:['需要一面实墙','Needs a solid wall'],
  overlap:['这里有家具','Furniture in the way'],door:['挡住了门','Blocks a doorway'],swing:['门打不开','Door cannot open'],
  window:['挡住了窗','Blocks a window'],stair:['挡住了楼梯','Blocks the stairs'],opening:['墙面空间不足','Not enough clear wall'],
  clearance:['门太窄了','Door is too narrow'],support:['需要合适的台面','Needs a clear surface'],ceiling:['这里没有天花板','No ceiling here'],
  headroom:['净高不足','Not enough headroom'],vertical:['高度不合适','Does not fit at this height'],corner:['墙不能越过转角','Wall would cross a corner']
}

export function dragging(ui,{select,suggest,clear}){
  const {$,assets,t,view,run,notice}=ui,canvas=$('#view'),catalogue=[...assets.values()]
  const layer=$('#handles'),line=$('#outline'),readout=$('#drag-readout'),actions=$('#room-actions')
  const hint=clearance(ui)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let target,state,frame=0,returning=0
  const room=(p,id)=>p.rooms.find(r=>r.id===id)
  const opening=(p,id)=>p.openings.find(o=>o.id===id)
  const level=r=>ui.plan.levels.find(l=>l.id===r.level)
  const message=code=>t(...(reason[code]??['这里放不下','Does not fit here']))
  const setButton=(b,[x,y],angle=0)=>{
    b.style.transform='translate('+Math.round(x-22)+'px,'+Math.round(y-22)+'px) rotate('+angle+'rad)'
  }
  function layout(){
    if(!target||!ui.plan) return
    const p=state?.next??ui.plan,o=opening(p,target.opening),r=room(p,o?.room??target.room)
    if(!r) return
    const y=level(r).y,project=q=>view.project([q[0],y+.035,q[1]])
    const controls=layer.children
    let text
    if(o){
      const e=edgeAt(r,o.edge,[0,0])
      const at=d=>view.project([e.a[0]+e.dir[0]*d,y+o.sill+o.height/2,e.a[1]+e.dir[1]*d])
      const a=at(o.at-o.width/2),b=at(o.at+o.width/2),c=at(o.at)
      line.setAttribute('points',[a,b].join(' '))
      setButton(controls[0],c)
      stretch(controls[1],c,a)
      stretch(controls[2],c,b)
      text=t('宽度','Width')+' · '+meters(o.width)
    }else{
      const pts=r.poly.map(project),c=project(middle(r))
      line.setAttribute('points',[...pts,pts[0]].join(' '))
      setButton(controls[0],c)
      pts.forEach((_,i)=>{
        const e=edgeAt(r,i,[0,0]),mid=e.a.map((x,k)=>(x+e.b[k])/2)
        const q=project(mid),n=project(mid.map((v,k)=>v-e.normal[k]*.1))
        stretch(controls[i+1],c,q,Math.atan2(n[1]-q[1],n[0]-q[0]))
      })
      text=(r.name||r.id)+' · '+Number(area(r.poly).toFixed(2))+' m²'
      if(state?.edge!=null){
        const e=edgeAt(r,state.edge,[0,0]),size=bounds(r).map(([a,b])=>meters(b-a))
        text+=' · '+size.join(' × ')+' · '+t('墙长 ','Wall ')+meters(e.length)
      }
    }
    if(!state?.error) readout.textContent=text
  }
  function stretch(b,c,q,angle){
    const [x,y]=subtract(q,c),a=angle??Math.atan2(y,x),d=Math.hypot(x,y)
    setButton(b,d<48?[c[0]+48*Math.cos(a),c[1]+48*Math.sin(a)]:q,a)
  }
  view.overlay(layout)
  function show(next){
    target=next
    layer.replaceChildren()
    line.setAttribute('points','')
    readout.hidden=!target
    readout.classList.remove('invalid')
    actions.hidden=!target?.room
    if(!target) return
    function handle(label,props){
      const b=ui.el('button',null,'handle')
      const arrow=props.move?'M3 12h18M6 9l-3 3 3 3m12-6 3 3-3 3M12 3v18M9 6l3-3 3 3M9 18l3 3 3-3':'M4 12h16m-6-6 6 6-6 6'
      b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+arrow+'"/></svg>'
      b.setAttribute('aria-label',label)
      b.title=label
      Object.assign(b.dataset,props)
      b.onpointerdown=e=>{
        if(e.button!==0||state||view.walk.active) return
        begin(e,{...target,...props},true)
      }
      b.onkeydown=e=>{
        const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
        if(!d||state||view.walk.active) return
        e.preventDefault()
        e.stopPropagation()
        nudge(props,d.map(v=>v*(e.shiftKey?.5:.1)))
      }
      layer.append(b)
    }
    handle(target.room?t('移动房间','Move room'):t('移动门窗','Move opening'),{move:1})
    if(target.room) room(ui.plan,target.room).poly.forEach((_,i)=>handle(t('移动墙 ','Move wall ')+(i+1),{edge:i}))
    else for(const end of [-1,1]) handle(t('调整宽度','Resize opening'),{end})
    layout()
  }
  function update(){
    if(returning||state&&state.base!==ui.plan) cancel()
    if(!target) return
    const r=room(ui.plan,target.room),o=opening(ui.plan,target.opening)
    show(r||o?target:null)
  }
  function pick(hit){
    if(hit?.meta.kind==='floor'&&hit.meta.room) show({room:hit.meta.room})
    else{
      const op=openingAt(ui.plan,hit)
      show(op?{opening:op.opening}:null)
    }
  }
  function begin(e,what,handle=false,hit){
    const base=ui.plan,i=base.items.find(i=>i.id===what.item),o=opening(base,what.opening)
    const r=room(base,what.room??i?.room??o?.room)
    if(!r&&i?.room!=='outside') return
    const l=r?level(r):base.levels.reduce((a,b)=>b.y<a.y?b:a),y=i?hit.at.y:o?hit?.at.y??l.y+o.sill+o.height/2:l.y
    const start=view.point(e,y)
    if(!start) return
    state={...what,id:e.pointerId,base,start,y,r,l,i,o,handle,x:e.clientX,z:e.clientY,yaw:i?.yaw,auto:true,
      rooms:base.rooms.filter(r=>r.level===l.id&&!r.void),lift:e.pointerType==='touch'?34:0}
    view.controls.enabled=false
    view.lock(true)
    canvas.setPointerCapture(e.pointerId)
    return true
  }
  function start(e,hit,selected,wall){
    if(returning) cancel()
    if(wall) return begin(e,{room:wall.room.id,edge:wall.edge},false,hit)
    const touch=e.pointerType==='touch',op=openingAt(ui.plan,hit)
    if(hit?.id&&assets.has(ui.plan.items.find(i=>i.id===hit.id)?.asset)&&(!touch||hit.id===selected))
      return begin(e,{item:hit.id},false,hit)
    if(op&&(!touch||target?.opening===op.opening)) return begin(e,op,false,hit)
    if(target?.room&&hit?.meta.kind==='floor'&&target.room===hit.meta.room) return begin(e,target,false,hit)
  }
  function pose(s,ev,q){
    const {base,i,l,yaw}=s,a=assets.get(i.asset)
    const point=offset([i.at[0],i.at[2]],subtract(q,s.start)).map(v=>ev.free?v:snap(v,.05))
    if(a.mount==='surface'){
      for(const support of base.items){
        if(support.id===i.id||!s.rooms.some(r=>r.id===support.room)) continue
        for(const top of assets.get(support.asset)?.tops??[]){
          const p=view.point(ev,support.at[1]+top.y+s.y-i.at[1])
          if(!p) continue
          const anchor=offset(point,subtract(p,q)).map(v=>ev.free?v:snap(v,.01))
          const pos=onTop(a,support,top,anchor,yaw)
          if(pos) return {pos}
        }
      }
    }else{
      let height=i.at[1]-l.y,where=point
      if(a.mount==='wall'&&view.shot.view!=='top'){
        const hit=view.point(ev,undefined,true)
        if(hit?.meta.side){
          where=[hit.at.x,hit.at.z]
          height=snap(hit.at.y-l.y-(s.y-i.at[1]))
        }
      }
      const pos=placement(base,l,a,where,yaw,height,s.auto,ev.free)
      if(pos) return {pos:ev.free?pos:rowSnap(ui,a,pos,s.auto,i.id)}
    }
    return {pos:{room:i.room,on:i.on,at:[point[0],i.at[1],point[1]],yaw},error:a.mount==='surface'?'support':'outside'}
  }
  function change(s,ev,q){
    const {i,r,o,base}=s,d=subtract(q,s.start)
    if(i){
      const {pos,error}=pose(s,ev,q)
      const target=!error&&!ev.free&&swapTarget(ui,i,pos)
      if(target) return {key:['swap',target.id],swap:true,build:()=>swap(base,i,target)}
      return {key:[pos.room,pos.on,...pos.at,pos.yaw,error],error,build:()=>itemMove(base,i.id,pos)}
    }
    if(o){
      const e=edgeAt(r,o.edge,[0,0]),center=e.a.map((x,k)=>x+o.at*e.dir[k])
      let args
      if(s.end){
        const width=Math.max(.2,snap(o.width+s.end*(d[0]*e.dir[0]+d[1]*e.dir[1]),ev.free?.001:.05))
        args={width,at:snap(o.at+s.end*(width-o.width)/2,.001)}
      }else{
        const edge=nearest([r,...s.rooms.filter(t=>t!==r)],offset(center,d))
        args={room:edge.room.id,edge:edge.edge,at:clamp(ev.free?edge.at:snap(edge.at,.05),o.width/2+.1,edge.length-o.width/2-.1)}
      }
      return {key:Object.values(args),build:()=>openingMove(base,{...args,id:o.id,loose:true})}
    }
    if(s.edge!=null){
      const edge=edgeAt(r,s.edge,q),delta=snap(d[edge.dir[0]?1:0],ev.free?.001:.1)
      return {key:[delta],build:()=>wallMove(base,{room:r.id,edge:s.edge,delta,loose:true},catalogue)}
    }
    const by=ev.free?d:roomSnap(r,s.rooms,d)
    return {key:by,build:()=>roomMove(base,{room:r.id,by,loose:true},catalogue)}
  }
  function preview(e){
    const s=state,ev={clientX:e.clientX,clientY:e.clientY-s.lift,free:e.altKey||ui.free}
    const q=view.point(ev,s.y)
    if(!q) return
    const spec=change(s,ev,q),key=JSON.stringify(spec.key)
    if(s.key===key) return
    s.key=key
    const {plan,moved}=spec.build()
    const rooms=s.room?plan?.rooms.filter((r,k)=>r.id===s.room||r.poly.some((v,j)=>v.some((x,n)=>x!==s.base.rooms[k].poly[j][n]))).map(r=>r.id):[]
    s.error=spec.error??(!plan?'corner':dragIssue(plan,catalogue,{moved,rooms,opening:s.opening}))
    s.next=plan??s.base
    s.opts={item:s.item,room:s.edge==null?s.room:null,level:s.l.id,invalid:!!s.error}
    if(s.item) delete s.opts.level
    hint.reset()
    view.preview(s.next,s.opts)
    readout.hidden=!!s.item&&!s.error
    readout.classList.toggle('invalid',!!s.error)
    line.classList.toggle('invalid',!!s.error)
    if(s.error) readout.textContent=message(s.error)
    else if(spec.swap) hint.show(t('互换','Swap'))
    else if(s.item) hint.check(s.next,s.item)
    else layout()
  }
  function move(e){
    const s=state
    if(!s||s.id!==e.pointerId) return
    if(!s.moved){
      if(s.auto&&Math.hypot(e.clientX-s.x,e.clientY-s.z)<5) return
      s.moved=true
      select(s.item,s.room)
      show(s.item?null:s.o?{opening:s.o.id}:{room:s.r.id})
      actions.hidden=true
      canvas.classList.add('moving')
    }
    if(s.i&&typeof document!=='undefined'&&document.elementFromPoint){
      const drawer=$('#drawer')
      s.returning=drawer.contains(document.elementFromPoint(e.clientX,e.clientY))
      drawer.classList.toggle('returning',s.returning)
      if(s.returning) return
    }
    s.last=e
    preview(e)
  }
  function rotate(step=90){
    if(!state?.i) return false
    const s=state
    s.yaw=((s.next?.items.find(i=>i.id===s.item)?.yaw??s.yaw)+step+360)%360
    s.auto=false
    if(s.last) preview(s.last)
    else{
      s.lift=0
      move({pointerId:s.id,clientX:s.x,clientY:s.z})
    }
    return true
  }
  function release(){
    hint.reset()
    view.preview()
    view.lock(false)
    view.controls.enabled=!view.walk.active
    canvas.classList.remove('moving')
    $('#drawer').classList.remove('returning')
    line.classList.remove('invalid')
    show(target&&(room(ui.plan,target.room)||opening(ui.plan,target.opening))?target:null)
  }
  function cancel(){
    if(!state&&!returning) return
    cancelAnimationFrame(frame)
    state=null
    returning=0
    release()
  }
  function back(s){
    if(reduced.matches||!s.i&&!s.opts.room){release();return}
    returning=performance.now()
    const tick=now=>{
      const u=clamp(1-(now-returning)/175,0,1)**3
      if(!u){returning=0;release();return}
      const mix=(a,b)=>a.map((v,k)=>v+(b[k]-v)*u)
      const rooms=s.base.rooms.map((r,j)=>r.id===s.room?{...r,poly:r.poly.map((v,k)=>mix(v,s.next.rooms[j].poly[k]))}:r)
      const items=s.base.items.map((i,j)=>({...i,at:mix(i.at,s.next.items[j].at)}))
      view.preview({...s.base,rooms,items},s.opts)
      frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
  }
  async function commit(plan){
    view.lock(true)
    try{
      const result=await run('set',plan)
      const warn=result.problems?.find(p=>p.code==='unreachable')
      if(warn) notice('有房间走不到，请检查通道','A room is out of reach. Check the way in.')
      return result.ok
    }finally{release()}
  }
  function finish(e){
    if(!state||state.id!==e.pointerId) return false
    move(e)
    const s=state
    state=null
    if(!s.moved){release();return s.handle}
    if(s.returning){
      release()
      clear()
      run('remove',s.item)
      return true
    }
    if(s.error){
      notice(message(s.error),message(s.error))
      back(s)
    }else if(!s.next||JSON.stringify(s.next)===JSON.stringify(s.base)) release()
    else commit(s.next)
    return true
  }
  // Arrow keys on a handle, one step at a time, by the rules a drag follows
  async function nudge(props,by){
    const base=ui.plan,o=opening(base,target.opening),r=room(base,target.room??o?.room)
    if(!r) return
    const s={...target,...props,base,o,r,start:[0,0],rooms:base.rooms.filter(t=>t.level===r.level&&!t.void)}
    const n=[...layer.children].indexOf(document.activeElement)
    const {key,build}=change(s,{free:true},by)
    if(s.edge!=null&&!key[0]) return
    const {plan,moved}=build()
    const error=!plan?'corner':dragIssue(plan,catalogue,{moved,rooms:s.room?[r.id]:[],opening:s.opening})
    if(error) return notice(message(error),message(error))
    if(JSON.stringify(plan)!==JSON.stringify(base)) await commit(plan)
    layer.children[n]?.focus()
  }
  async function action(type){
    if(!target?.room||state) return
    const p=ui.plan,r=room(p,target.room),args={room:r.id,loose:true}
    if(type==='suggest') return suggest(r)
    if(type==='delete'){
      const {plan}=removeRoom(p,args,catalogue)
      if(plan){clear();await commit(plan)}
      return
    }
    let result
    if(type==='turn') result=turnRoom(p,args,catalogue)
    else{
      const {block}=takeRoom(p,args,catalogue)
      if(!block) return notice('无法复制房间','Could not copy this room')
      const [[x,u],[z,v]]=bounds(r)
      const right=Math.max(...p.rooms.filter(q=>q.level===r.level).map(q=>bounds(q)[0][1]))
      for(const at of [[u,z],[x,v],[2*x-u,z],[x,2*z-v],[right+.5,z]]){
        result=dropRoom(p,{block,at,level:r.level,loose:true},catalogue)
        if(result.plan&&!dragIssue(result.plan,catalogue,{rooms:[result.plan.rooms.at(-1).id]})) break
      }
    }
    if(!result?.plan) return notice('这里放不下','Does not fit here')
    const id=type==='turn'?r.id:result.plan.rooms.at(-1).id
    const {plan}=roomMove(result.plan,{room:id,by:[0,0],loose:true},catalogue)
    const error=plan?dragIssue(plan,catalogue,{rooms:[id]}):'rooms'
    if(error) return notice(message(error),message(error))
    if(await commit(plan)){select(null,id);show({room:id})}
  }
  for(const b of actions.querySelectorAll('button')) b.onclick=()=>action(b.dataset.action)
  return {start,move,finish,rotate,pick,cancel,update,clear(){cancel();show(null)},get active(){return !!state},get pointer(){return state?.id},get item(){return state?.item}}
}
