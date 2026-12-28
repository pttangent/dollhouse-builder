const distance=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
const middle=(a,b)=>({clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2})

// Anchor the floor under the midpoint, including when the first finger belongs to a card.
function cameraMove(view,y,[a,b],[c,d]){
  const {object:camera,target,minZoom,maxZoom,minDistance,maxDistance}=view.controls
  const anchor=view.point(middle(a,b),y)
  if(!anchor||!camera) return
  const scale=Math.max(24,distance(c,d))/Math.max(24,distance(a,b))
  if(camera.isOrthographicCamera){
    camera.zoom=Math.max(minZoom||.1,Math.min(maxZoom??20,camera.zoom*scale))
    camera.updateProjectionMatrix()
  }else{
    const v=camera.position.clone().sub(target)
    v.setLength(Math.max(minDistance||.25,Math.min(maxDistance??100,v.length()/scale)))
    camera.position.copy(target).add(v)
  }
  camera.updateMatrixWorld?.()
  const next=view.point(middle(c,d),y)
  if(next) for(const [k,key] of ['x','z'].entries()){
    const delta=anchor[k]-next[k]
    camera.position[key]+=delta
    target[key]+=delta
  }
  camera.updateMatrixWorld?.()
  view.controls.update?.()
  view.request()
}

export function contacts(ui,{level,held,rotate,refresh,handoff,cancel}){
  const {view,$}=ui,canvas=$('#view'),points=new Map()
  let pair,replay=false
  function remember(e){
    if(e.pointerType==='touch') points.set(e.pointerId,{start:e,at:e,time:performance.now()})
  }
  function replayDown(e){
    replay=true
    try{canvas.dispatchEvent(new PointerEvent('pointerdown',e))}finally{replay=false}
  }
  $('#stage').addEventListener('pointerdown',e=>{
    if(replay||view.walk.active||e.pointerType!=='touch'||!e.target.closest('#view,.handle')) return
    remember(e)
    if(points.size>2){if(pair) pair.moved=true;e.stopPropagation();return}
    if(points.size!==2) return
    const first=points.values().next().value,carry=held()
    pair={second:e.pointerId,carry,time:carry?performance.now():first.time,moved:!carry&&first.moved,travel:0}
    if(pair.carry){
      canvas.setPointerCapture(e.pointerId)
      e.stopPropagation()
    }else{
      // OrbitControls missed the first press on a handle or an active tool.
      if(handoff()) replayDown(first.at)
      if(e.target!==canvas){e.stopPropagation();replayDown(e)}
    }
  },true)
  addEventListener('pointermove',e=>{
    const p=points.get(e.pointerId)
    if(!p) return
    const previous=p.at
    p.at=e
    if(distance(p.start,e)>9) p.moved=true
    if(!pair||points.size!==2) return
    pair.travel+=distance(previous,e)
    if(pair.travel>10) pair.moved=true
    if(!pair.carry) return
    e.stopPropagation()
    if(!pair.moved||!held()) return
    const [first,second]=points.values()
    cameraMove(view,level().y,p===first?[previous,second.at]:[first.at,previous],[first.at,second.at])
    refresh(first.at)
  },true)
  function end(e){
    const p=points.get(e.pointerId)
    if(!p) return
    points.delete(e.pointerId)
    if(!pair) return
    if(e.type==='pointercancel'||distance(p.at,e)>9) pair.moved=true
    const tap=!pair.moved&&performance.now()-pair.time<350
    if(pair.carry){
      if(e.pointerId===pair.second) e.stopPropagation()
      if(tap&&held()) rotate()
      if(e.type==='pointercancel') cancel()
      pair=null
    }else if(!points.size){
      pair=null
      if(tap) ui.run('undo')
    }
  }
  for(const type of ['pointerup','pointercancel']) addEventListener(type,end,true)
  addEventListener('blur',()=>{points.clear();pair=null;cancel()})
  return {remember,get busy(){return replay||points.size>1}}
}
