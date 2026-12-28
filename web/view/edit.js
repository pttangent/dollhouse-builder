import {portrait} from './look.js'
import {dragging,openingAt,placement} from './drag.js'
import {dragIssue,wallMove,split,join,loft} from '../core/build/index.js'
import {itemOptions,houseLook} from '../ui/options.js'
import {clearance,matching,rowSnap} from './build/furniture.js'
import {surfaceTools} from './build/surfaces.js'
import {contacts} from './build/contacts.js'
import {drawing,finishAt,platform} from './build/draw.js'
import {distances,inspect} from './inspector.js'
import {openingName} from './details.js'
import {edgeAt,inside,nearest,onTop,rad,rectangle,snap} from './geometry.js'

export function editing(ui) {
  const {$,all,el,button,options,pressed,name,t,assets,run,notice,view,mobile}=ui
  const canvas=$('#view'),hint=clearance(ui),catalogue=[...assets.values()]
  let selected,placing,yaw=0,tool,down,last,roomId,ignoreClick=false,autoTurn=true
  let proposal,addingRoom=false
  let sample,copy,lastTap,card,repeat=false
  const hands=['sample','hammer','copy']
  function grid(step){
    ui.free=!step
    if(step) ui.grid=step
    pressed($('#free-place'),ui.free)
    for(const b of all('[data-grid]')) pressed(b,Number(b.dataset.grid)===step)
  }
  $('#free-place').onclick=()=>grid(ui.free?(ui.grid??.1):0)
  for(const b of all('[data-grid]')) b.onclick=()=>grid(Number(b.dataset.grid))
  const item=()=>ui.plan.items.find(i=>i.id===selected)
  const level=()=>ui.plan.levels.find(l=>l.id===view.shot.level)??ui.plan.levels[0]
  const rooms=()=>ui.plan.rooms.filter(r=>r.level===level().id&&!r.void)
  const point=e=>view.point(e,level().y)?.map(n=>snap(n,(ui.free||e.altKey) ? .001 : ui.grid??.1))
  const closeMobile=()=>{if (mobile.matches && !document.body.classList.contains('closed')) ui.panel(ui.tab,true)}
  const drag=dragging(ui,{select(id,room){
    selected=id
    if(room) roomId=room
    updateSelection()
  },suggest,clear:cancel})
  const extras=itemOptions(ui,$('#selection')), wholeLook=houseLook(ui,$('#finish'))
  function updateSelection() {
    const i=item(), a=placing??assets.get(i?.asset)
    if (!i) selected=null
    view.select(selected)
    $('#selection').hidden=!a
    $('#item-name').textContent=name(a)
    $('#measure').hidden=!i
    $('#distances').textContent=i && a?distances(ui,i,a):''
    $('#distances').hidden=!$('#distances').textContent
    $('#remove').hidden=!i
    $('#repeat').hidden=!placing
    pressed($('#repeat'),repeat)
    $('#power').hidden=!(i && (a?.power||a?.lamp))
    pressed($('#power'),i?.on_state)
    extras(i,a)
    for (const b of all('[data-tool]')) pressed(b,b.dataset.tool===tool)
    $('#plot').hidden=!!(ui.plan.rooms.length||tool||placing)
    $('#tool-hint').hidden=!tool
    $('#tool-hint span').textContent=tool==='room'
      ?t('拉方框画房间，划穿房间加墙，点隔墙合并。','Drag a box for a room. Draw across it to divide. Tap a shared wall to join.')
      :tool==='loft'?t('从一面墙往里拉出夹层，另一边留给楼梯。','Drag from a wall into the room. Leave space for stairs on the other side.')
      :sample?t('点一下要换材质的同类表面','Tap another surface of the same kind')
      :$('[data-tool="'+tool+'"]')?.textContent??''
    for (const b of all('#cards [data-asset][aria-pressed=true]')) pressed(b,false)
    if (placing) for (const b of all('#cards button')) if (b.dataset.asset===placing.id) pressed(b,true)
    view.controls.enabled=!placing && !tool && !view.walk.active && !drag.active
    ui.fit?.()
    canvas.classList.toggle('tool',!!(tool||placing))
    view.request()
  }
  function refuse() {
    proposal=null
    view.proposal()
    $('#proposal').hidden=true
  }
  $('#refuse').onclick=refuse
  $('#accept').onclick=async()=>{
    if (!proposal) return
    const commands=proposal
    refuse()
    await run('do',commands)
  }
  const surfaces=surfaceTools(ui,{rooms,level,cancel})
  function cancel() {
    card?.release()
    clearTimeout(down?.lift)
    hint.reset()
    surfaces.stop()
    if (proposal) refuse()
    drag.clear()
    selected=placing=tool=down=last=sample=copy=lastTap=null
    repeat=false
    view.ghost()
    $('#dimensions').textContent=''
    updateSelection()
  }
  function choose(a,byDrag=false) {
    if (ignoreClick && !byDrag) {ignoreClick=false;return}
    cancel()
    if (view.walk.active) view.look({view:'dollhouse'},true)
    placing=a
    autoTurn=true
    yaw=0
    updateSelection()
    if (!byDrag) {
      closeMobile()
      const box=canvas.getBoundingClientRect()
      hover({clientX:box.left+box.width/2,clientY:box.top+box.height/2})
      canvas.focus({preventScroll:true})
    }
  }
  function draggable(b,a) {
    b.addEventListener('pointerdown',e=>{
      if (e.button!==0||e.isPrimary===false||card) return
      ignoreClick=false
      const id=e.pointerId
      // The strip leaves upward pulls to the hand and sideways swipes to the browser.
      const strip=e.pointerType==='touch' && getComputedStyle(b).touchAction==='pan-x'
      const point=ev=>strip?{clientX:ev.clientX,clientY:ev.clientY-30,altKey:ev.altKey,shiftKey:ev.shiftKey}:ev
      let moved=false,lifted=e.pointerType!=='touch'
      const grip=lifted||strip?0:setTimeout(()=>{lifted=true;b.classList.add('lifted');navigator.vibrate?.(12)},170)
      const still=ev=>{if (lifted && ev.cancelable) ev.preventDefault()}
      const letGo=()=>{
        clearTimeout(grip)
        b.classList.remove('lifted')
        b.removeEventListener('touchmove',still)
        b.onpointermove=b.onpointerup=b.onpointercancel=b.onlostpointercapture=null
        if(moved) card=null
        document.body.classList.remove('carrying')
      }
      b.addEventListener('touchmove',still,{passive:false})
      b.setPointerCapture(id)
      b.onpointermove=ev=>{
        if (ev.pointerId!==id) return
        const far=Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)>7
        if (strip && far && e.clientY-ev.clientY>Math.abs(ev.clientX-e.clientX)) lifted=true
        if (!lifted) {if (far) clearTimeout(grip);return}
        if (!moved && far) {
          document.body.classList.add('carrying')
          moved=true
          choose(a,true)
          card={point,release:letGo}
          fingers.remember(ev)
        }
        if (moved && placing) hover(point(ev))
      }
      b.onpointerup=ev=>{
        if(ev.pointerId!==id) return
        letGo()
        if (!moved) return
        ignoreClick=true
        setTimeout(()=>ignoreClick=false,100)
        if (placing && $('#stage').contains(document.elementFromPoint(ev.clientX,ev.clientY))) drop(point(ev))
        else cancel()
      }
      b.onlostpointercapture=b.onpointercancel=()=>{letGo();if (moved) cancel()}
    })
    b.addEventListener('contextmenu',e=>{if (e.pointerType!=='mouse') e.preventDefault()})
  }
  // On bare ground a thing may stand anywhere. Its room is built around it when it is let go.
  const bare=()=>!ui.plan.rooms.length
  // With the whole house open the highest floor under the finger is meant, as the eye has it.
  function levelUnder(e) {
    if (view.shot.level || view.shot.view==='top') return level()
    return [...ui.plan.levels].sort((a,b)=>b.y-a.y).find(l=>{
      const p=view.point(e,l.y)
      return p && ui.plan.rooms.some(r=>r.level===l.id && !r.void && inside(p,r.poly))
    })??level()
  }
  function position(e,a) {
    const l=levelUnder(e)
    if (bare()) {
      const p=view.point(e,l.y)
      return p && {asset:a.id,at:[snap(p[0],.05),l.y+(a.mount==='ceiling'?l.height:a.mount==='wall'?1.35:a.mount==='surface'?.75:0),snap(p[1],.05)],yaw}
    }
    if (a.mount==='surface') {
      const surfaces=ui.plan.items.flatMap(i=>(assets.get(i.asset)?.tops??[]).map(top=>({i,top})))
      surfaces.sort((a,b)=>b.i.at[1]+b.top.y-a.i.at[1]-a.top.y)
      for (const {i,top} of surfaces) {
        if (!(view.shot.level?rooms():ui.plan.rooms).some(r=>r.id===i.room) || i.id===selected) continue
        const p=view.point(e,i.at[1]+top.y)
        const pos=p && onTop(a,i,top,p,yaw)
        if (pos) return pos
      }
      return
    }
    const hit=a.mount==='wall' && view.point(e)
    const wallHit=hit && hit.meta.side && view.shot.view!=='top'
    const own=ui.plan.rooms.filter(r=>r.level===l.id && !r.void), within=q=>q && own.some(r=>inside(q,r.poly))
    // A lamp hangs where the finger is, not on the floor behind it. A near miss belongs to the nearest room.
    const above=a.mount==='ceiling' && view.shot.view!=='top' && view.point(e,l.y+l.height)
    let p=wallHit?[hit.at.x,hit.at.z]:within(above)?above:view.point(e,l.y)
    if (p && !wallHit && !within(p)) {
      const edge=nearest(own,p)
      if (edge?.dist<1.2) p=edge.pos.map((v,k)=>v+edge.normal[k]*.3)
    }
    const free=ui.free||e.altKey
    const pos=p&&placement(ui.plan,l,a,p,yaw,wallHit?snap(hit.at.y-l.y-a.size[1]/2):undefined,!!placing&&autoTurn,free)
    return free?pos:rowSnap(ui,a,pos,autoTurn)
  }
  function replacement(e,a){
    if(!placing||copy||repeat||e.shiftKey||ui.free||e.altKey||!a.function) return
    if(!ui.plan.items.some(i=>i.asset!==a.id&&matching(a,assets.get(i.asset)))) return
    const id=view.point(e)?.id
    const old=id&&ui.plan.items.find(i=>i.id===id)
    if(!old||old.fitted||old.asset===a.id||!matching(a,assets.get(old.asset))) return
    const next={...old,asset:a.id,yaw:autoTurn?old.yaw:yaw}
    const plan={...ui.plan,items:ui.plan.items.map(i=>i===old?next:i)}
    const moved=new Set([id,...plan.items.filter(i=>i.on===id).map(i=>i.id)])
    return {next,plan,old,bad:dragIssue(plan,catalogue,{moved})}
  }
  function hover(e) {
    const a=placing??assets.get(item()?.asset)
    if (!a) return
    hint.reset()
    last=e
    const replace=replacement(e,a)
    if(replace){
      const {next,old,bad}=replace
      hint.show(bad?t('这里放不下','Does not fit here'):t('替换','Replace')+' · '+name(assets.get(old.asset)))
      view.ghost(next.at,a.size,next.yaw,a.mount,!!bad,a)
      return {replace}
    }
    const pos=position(e,a)
    const bad=!!(placing&&pos&&blocked(pos))
    view.ghost(pos?.at,a.size,pos?.yaw,a.mount,bad,placing&&a)
    if(placing&&pos&&!bad&&!bare()&&a.mount==='floor') hint.check(candidate(pos),'in-hand')
    return pos
  }
  const candidate=pos=>({...ui.plan,items:[...ui.plan.items,{on_state:true,...copy,...pos,id:'in-hand'}]})
  const blocked=pos=>!bare()&&dragIssue(candidate(pos),catalogue,{moved:new Set(['in-hand'])})
  // Let go a little beside a free place, it slides there. Never into another room.
  function nearby(pos,a) {
    if (a.mount==='surface' || !blocked(pos)) return pos
    const l=ui.plan.levels.find(l=>l.id===ui.plan.rooms.find(r=>r.id===pos.room)?.level)??level(),[x,y,z]=pos.at,height=a.mount==='wall'?y-l.y:undefined
    for (let r=.1;r<3;r+=r<.6?.1:r<1.6?.2:.3) for (let k=0;k<12;k++) {
      const q=[x+r*Math.cos(k*Math.PI/6),z+r*Math.sin(k*Math.PI/6)]
      const p=placement(ui.plan,l,a,q,pos.yaw,height,a.mount==='wall',false)
      if (p?.room===pos.room && !blocked(p)) return p
    }
    return pos
  }
  async function drop(e) {
    const pos=hover(e)
    if (!pos) {
      notice(t('请选择合适的支撑面','Choose a suitable surface'))
      return
    }
    if(pos.replace){
      const {next,plan,bad}=pos.replace
      if(bad||!(await run('set',plan)).ok) return
      cancel()
      ui.recent(next.asset)
      selected=next.id
      updateSelection()
      return
    }
    if (placing && bare()) {
      const a=placing,[x,,z]=pos.at
      if (a.mount==='surface') {notice(t('先放一张桌子，再把它放上去','Put a table down first'));cancel();return}
      const turned=Math.abs(Math.sin(pos.yaw*Math.PI/180))>.7,[w,,d]=a.size
      const size=[Math.max(5,(turned?d:w)+2.4),Math.max(4,(turned?w:d)+2.4)].map(v=>snap(v,.5))
      const [left,top]=[snap(x-size[0]/2,.5),snap(z-size[1]/2,.5)],[right,bottom]=[left+size[0],top+size[1]]
      const thing=a.mount==='wall'?{asset:a.id,against:'north'}:a.mount==='ceiling'?{asset:a.id,centre:true}:{asset:a.id,at:pos.at,yaw:pos.yaw}
      const made=await run('do',[{cmd:'room',id:'room1',name:t('房间 1','Room 1'),use:'living',level:level().id,poly:[[left,top],[right,top],[right,bottom],[left,bottom]]},
        {cmd:'add',room:'room1',...thing}])
      if (!made.ok) return
      ui.recent(a.id)
      if(repeat||e.shiftKey){hover(e);return}
      cancel()
      selected=ui.plan.items.at(-1)?.id
      updateSelection()
      return
    }
    const before=selected
    // Only what stands in the way refuses. A narrow passage is advice, it waits in the list.
    const spot=placing && (ui.free||e.altKey?pos:nearby(pos,placing))
    const result=placing?await run('add',{...copy,...spot,force:!blocked(spot)}):await run('move',selected,pos)
    if (!result.ok) return
    if (!before) ui.recent(pos.asset)
    if(placing&&(repeat||e.shiftKey)){hover(e);return}
    cancel()
    selected=before??result.id??result.item?.id??ui.plan.items.at(-1)?.id
    updateSelection()
  }
  function rotate(step=90) {
    if (drag.rotate(step)) return
    if (placing) {
      const current=last&&(replacement(last,placing)?.next??position(last,placing))
      yaw=((current?.yaw??yaw)+step+360)%360
      autoTurn=false
      if (last) hover(last)
    } else if (item()) run('move',selected,{yaw:(item().yaw+step+360)%360})
  }
  function remove() {
    if (item()) run('remove',selected)
    cancel()
  }
  const toggle=i=>run('switch',i.id)
  $('#measure').onclick=()=>inspect(ui,item(),assets.get(item().asset),id=>{selected=id;updateSelection()})
  $('#rotate').onclick=()=>rotate()
  $('#repeat').onclick=()=>{repeat=!repeat;pressed($('#repeat'),repeat)}
  canvas.addEventListener('wheel',e=>{
    if((!placing&&!drag.item)||!e.deltaY||e.ctrlKey) return
    e.preventDefault()
    e.stopImmediatePropagation()
    rotate(Math.sign(e.deltaY)*(e.altKey?5:45))
  },{capture:true,passive:false})
  $('#remove').onclick=remove
  $('#power').onclick=()=>toggle(item())
  $('#cancel').onclick=cancel
  $('#tool-hint button').onclick=cancel
  function activate(mode) {
    const same=tool===mode
    cancel()
    if (same) return
    tool=mode
    if (tool!=='wall'&&!hands.includes(tool)) run('look',{view:'top',level:level().id})
    updateSelection()
    closeMobile()
  }
  for (const b of all('[data-tool]')) b.onclick=()=>activate(b.dataset.tool)
  async function hand(hit,end){
    const p=ui.plan,i=p.items.find(i=>i.id===hit?.id)
    if(tool==='hammer'){
      const o=openingAt(p,hit)?.opening
      const opening=p.openings.find(a=>a.id===o)
      if(opening&&(opening.tall||p.openings.some(a=>a.tall===o))){
        const low=opening.tall??o
        return run('set',{...p,openings:p.openings.filter(a=>a.id!==low&&a.tall!==low)})
      }
      if(i||o) return run('remove',i?.id??o)
      const q=hit?.meta.side?[hit.at.x,hit.at.z]:end
      const shared=q&&drawing(rooms(),q,q,true)
      if(shared) return build(['join',shared])
      return notice('点一下物品、门窗或隔墙','Tap an object, opening or shared wall')
    }
    if(i&&!sample&&assets.has(i.asset)){
      const duplicate=tool==='copy'
      choose(assets.get(i.asset))
      if(duplicate){
        const {id,room,by,on,at,...style}=i
        copy=style
        yaw=i.yaw
        autoTurn=false
        if(last) hover(last)
      }
      return
    }
    const target=finishAt(p,hit)
    if(tool==='copy') return notice('点一下要复制的物品','Tap the object you want to copy')
    if(!target||sample&&target.key!==sample.key) return notice('请选择同类墙面或地板','Choose a matching wall or floor')
    if(!sample){sample=target;updateSelection();return}
    const {room,key,edge}=target
    const change=key==='floor'?{floor:sample.finish}:{walls:{...room.walls,[edge]:sample.finish}}
    if((await run('set',{...p,rooms:p.rooms.map(r=>r===room?{...r,...change}:r)})).ok) cancel()
  }
  function shape(e) {
    if(hands.includes(tool)) return
    const end=point(e), start=down?.start
    if (!end || !start) return
    const y=level().y
    if (tool==='loft'){
      const deck=platform(rooms(),start,end)
      if(!deck){view.ghost();return}
      const {mid,size,...args}=deck
      view.ghost([mid[0],y+2.24,mid[1]],[size[0],.16,size[1]])
      $('#dimensions').textContent=deck.depth.toFixed(1)+' m'
      return ['loft',{...args,stairs:$('#stair-shape').value,name:t('夹层','Loft')}]
    } else if (tool==='room') {
      const tap=Math.hypot(e.clientX-down.x,e.clientY-down.y)<7
      const gesture=drawing(rooms(),start,end,tap)
      if(!gesture){view.ghost();$('#dimensions').textContent='';return}
      const {kind,mid,size,...args}=gesture
      if(mid){
        view.ghost([mid[0],y,mid[1]],[size[0],.04,size[1]])
        $('#dimensions').textContent=size.map(v=>v.toFixed(1)).join(' × ')+' m'
      }
      if(kind!=='join') args.name=t('房间 ','Room ')+(ui.plan.rooms.length+1)
      return [kind,{...args,level:level().id}]
    } else return surfaces.opening(e,tool)
  }
  async function build([kind,args]){
    if(kind==='loft'){
      const result=loft(ui.plan,args,[...assets.values()])
      if(result.plan) return run('set',result.plan)
      notice('请在长方形房间内给夹层和楼梯留出空间，或换一种楼梯。',result.error)
      return {ok:false}
    }
    if(kind!=='split'&&kind!=='join') return run(kind,args)
    const result=({split,join})[kind](ui.plan,{...args,loose:true},[...assets.values()])
    if(result.plan){
      const bad=ui.check(result.plan).find(p=>p.level==='error'&&p.code!=='unreachable')
      if(!bad) return run('set',result.plan)
      notice(bad.message.zh,bad.message.en)
    }else notice('请避开门窗和家具','Keep clear of openings and furniture')
    return {ok:false}
  }
  const fingers=contacts(ui,{
    level,rotate,held:()=>!!(drag.item||placing),
    refresh:e=>drag.item?drag.move(e):hover(card?card.point(e):e),
    cancel(){surfaces.stop();if(drag.active||down||card) cancel()},
    handoff(){
      clearTimeout(down?.lift)
      down=null
      const owned=drag.active||tool
      if(tool) cancel()
      else if(drag.active) drag.cancel()
      return owned
    }
  })
  canvas.addEventListener('pointerdown',e=>{
    if (ui.visiting || fingers.busy || view.walk.active || e.button!==0 || down || drag.active) return
    const hit=view.point(e), start=point(e)
    down={x:e.clientX,y:e.clientY,id:e.pointerId,hit,start}
    if(tool==='wall'){
      const wall=hit?.meta.side?nearest(rooms(),[hit.at.x,hit.at.z]):start&&nearest(rooms(),start)
      tool=null
      updateSelection()
      if(wall) drag.start(e,hit,selected,wall)
    }else if(tool || placing){
      view.controls.enabled=false
      canvas.setPointerCapture(e.pointerId)
      if(tool) shape(e)
    }else if(!drag.start(e,hit,selected)&&e.pointerType==='touch'&&hit?.id){
      const press=down
      // Leave a quick swipe to orbit, just as a swipe in the strip scrolls.
      press.lift=setTimeout(()=>{
        if(down!==press||press.moved||fingers.busy||!drag.start(e,hit,hit.id)) return
        selected=hit.id
        updateSelection()
      },170)
    }
  },true)
  canvas.addEventListener('pointermove',e=>{
    if(drag.active){drag.move(e);return}
    if (placing) hover(e)
    if (!down || down.id!==e.pointerId) {
      if(tool==='door'||tool==='window') surfaces.opening(e,tool,true)
      return
    }
    if (tool) {shape(e);return}
    if (Math.hypot(e.clientX-down.x,e.clientY-down.y)>5) {
      clearTimeout(down.lift)
      down.moved=true
    }
  })
  canvas.addEventListener('pointercancel',cancel)
  canvas.addEventListener('lostpointercapture',e=>{
    if(drag.pointer===e.pointerId) cancel()
  })
  canvas.addEventListener('pointerup',async e=>{
    if(down?.id===e.pointerId) clearTimeout(down.lift)
    if(drag.finish(e)){lastTap=down=null;return}
    if (!down || down.id!==e.pointerId) return
    const state=down, command=tool && shape(e)
    down=null
    if (tool) {
      view.ghost()
      if(hands.includes(tool)) return hand(state.hit,state.start)
      if (command) {
        addingRoom=tool==='room'
        try {if ((await build(command)).ok && !addingRoom) cancel()} finally {addingRoom=false}
      }
      return
    }
    if (placing) {await drop(e);return}
    if (state.moved) {updateSelection();return}
    const hit=state.hit
    const now=performance.now()
    if(hit?.id&&lastTap?.id===hit.id&&now-lastTap.time<360&&Math.hypot(state.x-lastTap.x,state.y-lastTap.y)<24)
      return focus([hit.id])
    cancel()
    if(hit?.id) lastTap={id:hit.id,time:now,x:state.x,y:state.y}
    if (hit?.meta.room) {
      roomId=hit.meta.room
      $('#finish-room').value=roomId
      $('#finish-room').onchange()
      form()
    }
    selected=hit?.id
    drag.pick(hit)
    updateSelection()
    const a=assets.get(item()?.asset)
    if (a?.lamp||a?.power) toggle(item())
  })
  function focus(ids) {
    cancel()
    closeMobile()
    const i=ui.plan.items.find(it=>ids.includes(it.id))
    const o=ui.plan.openings.find(op=>ids.includes(op.id))
    const r=ui.plan.rooms.find(r=>r.id===(i?.room??o?.room) || ids.includes(r.id))
    if (i) {
      const a=assets.get(i.asset), [x,y,z]=i.at, d=Math.max(...(a?.size??[1]),.6)*2.4
      const angle=(i.yaw+15)*rad
      run('look',{view:{eye:[x+Math.sin(angle)*d,y+d*.8,z+Math.cos(angle)*d],at:[x,y+(a?.size[1]??1)*.45,z],fov:38},level:r?.level})
      selected=i.id
      updateSelection()
    } else if (r) run('look',{view:r.id})
    else run('look',{view:'top',level:level().id})
  }
  addEventListener('keydown',async e=>{
    if (ui.visiting || view.walk.active || e.target.closest('dialog')) return
    if (e.key==='Escape') {cancel();return}
    if (e.target.closest('input,textarea,select,dialog,[contenteditable]')) return
    const key=e.key.toLowerCase()
    if ((e.metaKey||e.ctrlKey) && (key==='z'||key==='y')) {
      e.preventDefault()
      run(e.shiftKey||key==='y'?'redo':'undo')
      return
    }
    if (e.metaKey||e.ctrlKey||e.altKey) return
    if (key==='r') rotate(e.shiftKey?45:90)
    if ((key==='delete'||key==='backspace') && selected) {e.preventDefault();remove()}
    if (key==='enter' && placing && e.target===canvas) {
      e.preventDefault()
      if (last && position(last,placing)) await drop(last)
      else {
        const support=ui.plan.items.find(i=>assets.get(i.asset)?.tops?.length)
        const req=placing.mount==='surface'?{on:support?.id}:{room:rooms()[0]?.id,centre:true}
        if ((await run('add',{asset:placing.id,...req,yaw})).ok) {ui.recent(placing.id);cancel()}
      }
    }
    const d={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[key]
    if (d && item()) {
      e.preventDefault()
      const [x,y,z]=item().at, s=e.shiftKey?.1:.01
      run('move',selected,{at:[snap(x+d[0]*s,.001),y,snap(z+d[1]*s,.001)]})
    }
  })
  function field(label,value,step) {
    const input=el('input')
    input.type=step?'number':'text'
    input.value=value
    if (step) input.step=step
    const row=el('label',label,'field')
    row.append(input)
    return [row,input]
  }
  async function suggest(room) {
    cancel()
    const before=ui.plan
    const result=await run('suggest',{room:room.id})
    if (!result.ok || before!==ui.plan) return
    await run('look',{view:room.id})
    if (before!==ui.plan) return
    proposal=result.commands
    view.proposal(proposal)
    $('#proposal-size').textContent=t(proposal.length+' 件家具',proposal.length+' items')
    $('#proposal').hidden=false
    closeMobile()
  }
  function form() {
    const box=$('#room-form')
    box.replaceChildren()
    const room=ui.plan.rooms.find(r=>r.id===roomId)??rooms()[0]
    if (room) {
      const pick=el('select')
      pick.className='wide'
      pick.setAttribute('aria-label',t('编辑房间','Edit room'))
      options(pick,ui.plan.rooms.filter(r=>!r.void).map(r=>[r.id,r.name]),room.id)
      pick.onchange=()=>{roomId=pick.value;form()}
      box.append(pick)
      const [row,title]=field(t('房间名称','Room name'),room.name)
      title.onchange=()=>run('set',{...ui.plan,rooms:ui.plan.rooms.map(r=>r===room?{...r,name:title.value}:r)})
      const use=el('select')
      const uses=[['room','房间','Room'],['living','客厅','Living room'],['bedroom','卧室','Bedroom'],['kitchen','厨房','Kitchen'],
        ['study','书房','Study'],['dining','餐厅','Dining'],['bath','浴室','Bathroom'],['outdoor','户外','Outdoors'],['hall','门厅','Hall']]
      options(use,uses.map(([id,zh,en])=>[id,t(zh,en)]),room.use)
      use.onchange=()=>run('set',{...ui.plan,rooms:ui.plan.rooms.map(r=>r===room?{...r,use:use.value}:r)})
      const purpose=el('label',t('房间用途','Room use'),'field')
      purpose.append(use)
      const suggestButton=button(t('为这个房间推荐家具','Suggest furniture for this room'),()=>suggest(room))
      suggestButton.className='wide suggest'
      box.append(row,purpose,suggestButton)
      const edge=el('select')
      options(edge,room.poly.map((_,i)=>[String(i),t('墙 ','Wall ')+(i+1)+' · '+edgeAt(room,i,[0,0]).length.toFixed(2)+' m']))
      edge.className='wide'
      edge.setAttribute('aria-label',t('墙体','Wall'))
      box.append(edge)
      const [line,n]=field(t('移动距离 (m)','Move by (m)'),.1,.05)
      const actions=el('div',null,'row')
      const wall=()=>edgeAt(room,+edge.value,[0,0])
      for (const type of ['door','window']) actions.append(button(type==='door'?t('加门','Add door'):t('加窗','Add window'),()=>{
        const w=wall()
        run('opening',{room:room.id,kind:type==='door'?$('#door-kind').value:type,edge:w.edge,at:w.length/2})
      }))
      actions.append(button(t('移动','Move'),()=>{
        const w=wall()
        const axis=w.dir[0]?1:0
        const result=wallMove(ui.plan,{room:room.id,edge:w.edge,delta:w.normal[axis]*Number(n.value),loose:true},[...assets.values()])
        if(result.plan) run('set',result.plan)
        else notice('墙不能越过转角','Wall would cross a corner')
      }))
      box.append(line,actions)
      const series=el('details'),unit=el('select')
      series.append(el('summary',t('沿墙排列','Arrange along wall')))
      unit.className='wide'
      unit.setAttribute('aria-label',t('家具','Furniture'))
      options(unit,[...assets.values()].filter(a=>['floor','wall'].includes(a.mount)).map(a=>[a.id,name(a)]))
      const [label,count]=field(t('数量','Count'),2,1)
      count.min=1
      count.max=24
      series.append(unit,label,button(t('居中排列','Place row'),()=>{
        if (count.reportValidity()) run('run',{room:room.id,against:+edge.value,from:'centre',assets:Array(+count.value).fill(unit.value)})
      }))
      box.append(series)
      for (const o of ui.plan.openings.filter(o=>o.room===room.id)) {
        const entry=el('div',null,'entry')
        entry.append(button(openingName(ui.plan,o,t)+' · '+Math.round(o.width*100)+' cm',()=>focus([o.id])),button(t('移除','Remove'),()=>run('remove',o.id)))
        box.append(entry)
      }
    }
    const more=el('details'), summary=el('summary',t('按尺寸添加房间','Add room by size'))
    more.append(summary)
    const fields=[['X',0],['Z',0],[t('宽 (m)','Width (m)'),4],[t('深 (m)','Depth (m)'),3]].map(([k,v])=>{
      const [row,i]=field(k,v,.1)
      more.append(row)
      return i
    })
    more.append(button(t('添加房间','Add room'),()=>{
      const [x,z,w,d]=fields.map(i=>Number(i.value))
      run('room',{level:level().id,poly:rectangle([x,z],[x+w,z+d])})
    }))
    box.append(more)
  }
  function update() {
    wholeLook()
    drag.update()
    if (proposal) refuse()
    updateSelection()
    form()
    const list=$('#placed')
    list.replaceChildren(el('h2',t('物品清单','Objects')))
    for (const r of [...ui.plan.rooms,...ui.plan.items.some(i=>i.room==='outside')?[{id:'outside',name:t('屋外','Outside')}]:[]]) {
      const items=ui.plan.items.filter(i=>i.room===r.id)
      list.append(el('h3',r.name+' · '+items.length))
      for (const i of items) {
        const a=assets.get(i.asset), row=el('div',null,'entry')
        const b=button(name(a)||i.id,()=>focus([i.id]))
        b.title=i.id
        if (a?.thumb) b.prepend(Object.assign(el('img'),{src:portrait(ui.plan,a).replace(/^(?!https?:)/,'./public/'),alt:'',loading:'lazy'}))
        row.append(b)
        if (a?.lamp||a?.power) {
          const sw=button(i.on_state?t('开','On'):t('关','Off'),()=>toggle(i))
          pressed(sw,i.on_state)
          row.append(sw)
        }
        list.append(row)
      }
    }
  }
  return {cancel,activate,choose,draggable,focus,update,room(id){if(roomId!==id){roomId=id;form()}},
    get currentRoom(){return rooms().find(r=>r.id===roomId)?.id??rooms()[0]?.id},
    get placing(){return placing?.id},get selected(){return item()},get tool(){return tool},get addingRoom(){return addingRoom}}
}
