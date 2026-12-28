import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {rad} from './geometry.js'

const V=T.Vector3
export function boundsOf(plan,room,level) {
  const box=new T.Box3()
  for (const r of plan.rooms) {
    if ((room && r.id!==room) || (level && r.level!==level)) continue
    const l=plan.levels.find(l=>l.id===r.level)??plan.levels[0]
    for (const [x,z] of r.poly) {
      box.expandByPoint(new V(x,l.y-.16,z))
      box.expandByPoint(new V(x,l.y+l.height,z))
    }
  }
  if (box.isEmpty()) box.set(new V(-4,0,-3),new V(4,2.7,3))
  return box.expandByVector(new V(plan.wall.outer/2,0,plan.wall.outer/2))
}

export function depthRange(cam,box) {
  cam.updateMatrixWorld()
  const local=box.clone().applyMatrix4(cam.matrixWorldInverse)
  const span=box.getSize(new V()).length()
  cam.near=cam.isOrthographicCamera?.01:Math.max(.025,-local.max.z*.5)
  cam.far=Math.max(cam.near+2,-local.min.z+Math.max(6,span))
  cam.updateProjectionMatrix()
}

export function rig(canvas,dirty) {
  const camera=new T.PerspectiveCamera(31,1,.035,500), top=new T.OrthographicCamera(-1,1,1,-1,.01,500)
  const controls=new OrbitControls(camera,canvas)
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  Object.assign(controls,{minDistance:.18,maxDistance:350,minZoom:.1,maxZoom:80,zoomSpeed:.85,maxPolarAngle:Math.PI*.5,rotateSpeed:.65})
  let shot={view:'dollhouse'}, box, flight, aspect=1, auto=true, safeHeight=1
  controls.addEventListener('start',()=>{flight=null;auto=false})
  controls.addEventListener('change',dirty)

  function pose() {
    const v=shot.view, at=box.getCenter(new V()), size=box.getSize(new V())
    if (typeof v==='object') return {eye:new V(...v.eye),at:new V(...v.at),fov:v.fov??40}
    if (v==='top') return {eye:at.clone().add(new V(0,size.length()+8,.0001)),at,fov:31}
    const front=v==='front', room=!['dollhouse','front','exterior','walk'].includes(v)
    const dir=new V(front?0:.36,front?.026:room?.78:size.y>4?.37:.64,1).normalize()
    const right=new V().crossVectors(camera.up,dir).normalize(), up=new V().crossVectors(dir,right)
    const fov=room?36:30, scale=Math.tan(rad*fov/2)
    let distance=0
    for (const x of [-.5,.5]) for (const y of [-.5,.5]) for (const z of [-.5,.5]) {
      const p=new V(x,y,z).multiply(size)
      distance=Math.max(distance,p.dot(dir)+Math.max(Math.abs(p.dot(right))/aspect,Math.abs(p.dot(up))/safeHeight)*1.1/scale)
    }
    return {at,eye:at.clone().addScaledVector(dir,distance),fov}
  }

  function set(p) {
    const c=controls.object
    c.position.copy(p.eye)
    controls.target.copy(p.at)
    if (c===camera) c.fov=p.fov
    c.clearViewOffset()
    c.lookAt(p.at)
    c.updateMatrixWorld()
    if (auto && !flight && typeof shot.view==='string' && shot.view!=='walk') {
      // The stage already excludes the drawer. Centre the projected silhouette in it.
      const {min,max}=box, visible=new T.Box3()
      for (const x of [min.x,max.x]) for (const y of [min.y,max.y]) for (const z of [min.z,max.z]) {
        visible.expandByPoint(new V(x,y,z).project(c))
      }
      const mid=visible.getCenter(new V())
      c.setViewOffset(2*aspect,2,mid.x*aspect,-mid.y,2*aspect,2)
    }
    dirty()
  }
  function resize(a,refit=true,safe=safeHeight) {
    aspect=a
    safeHeight=safe
    camera.aspect=a
    if (!box) return
    const s=box.getSize(new V()), radius=Math.max(s.x/aspect,s.z/safeHeight)*.59
    Object.assign(top,{left:-radius*aspect,right:radius*aspect,top:radius,bottom:-radius})
    top.updateProjectionMatrix()
    camera.updateProjectionMatrix()
    if (refit && auto) {flight=null;set(pose())}
  }
  function look(plan,opts={},now=false,exteriorBox) {
    shot=typeof opts==='string'?{view:opts}:{...opts,view:opts.view??(opts.eye?opts:'dollhouse')}
    const room=plan.rooms.find(r=>r.id===shot.view)
    if (room) shot.level=room.level
    if (shot.view==='top' && !shot.level) shot.level=plan.levels[0].id
    box=shot.view==='exterior' && exteriorBox?exteriorBox:boundsOf(plan,room?.id,shot.level)
    controls.enabled=shot.view!=='walk'
    const flat=shot.view==='top', before=controls.object
    controls.object=flat?top:camera
    controls.enableRotate=!flat
    controls.mouseButtons.LEFT=flat?T.MOUSE.PAN:T.MOUSE.ROTATE
    controls.touches.ONE=flat?T.TOUCH.PAN:T.TOUCH.ROTATE
    controls.object.zoom=1
    auto=true
    resize(aspect,false)
    const end=pose()
    if (shot.view==='walk') {
      auto=false
      flight=null
      camera.clearViewOffset()
      camera.fov=68
      camera.updateProjectionMatrix()
      return
    }
    if (now || reduce.matches || before!==controls.object || typeof shot.view==='object') {
      flight=null
      set(end)
    } else {
      flight={start:performance.now(),eye:camera.position.clone(),at:controls.target.clone(),fov:camera.fov,end}
      dirty()
    }
  }
  function step(finish=false) {
    if (!flight) return false
    const a=flight, b=a.end, t=finish?1:Math.min(1,(performance.now()-a.start)/460), k=t*t*(3-2*t)
    set({at:a.at.clone().lerp(b.at,k),eye:a.eye.clone().lerp(b.eye,k),fov:a.fov+(b.fov-a.fov)*k})
    if (t>=1) {flight=null;set(b)}
    return !!flight
  }
  // Keep somebody in the middle, from a friendly distance. Turning and coming closer stay in the hands of whoever looks.
  let near=0
  function follow(point,dt,fresh,lift=0) {
    // Something covers the lower part of the picture: keep them above it
    if (lift) point.y-=lift*2*Math.tan(camera.fov*Math.PI/360)*camera.position.distanceTo(controls.target)
    if (fresh) {near=1.4;flight=null;auto=false;if (controls.object!==camera) {camera.position.copy(point).add(new V(2.4,3,3.6));controls.object=camera;controls.enableRotate=true}}
    const k=reduce.matches?1:1-Math.exp(-dt*5),move=point.clone().sub(controls.target)
    if (move.lengthSq()<1e-7 && near<=0) return false
    move.multiplyScalar(k)
    controls.target.add(move)
    camera.position.add(move)
    if (near>0) {
      near-=dt
      const arm=camera.position.clone().sub(controls.target),far=arm.length(),flat=Math.hypot(arm.x,arm.z)||1,want=Math.max(4.6,4.6/Math.min(1,aspect*1.1))
      // Looking down enough to see over the furniture
      const up=Math.atan2(arm.y,flat),tilt=up+(Math.max(.5,Math.min(.8,up))-up)*k,length=far+(want-far)*k
      camera.position.copy(controls.target).add(new V(arm.x/flat*Math.cos(tilt)*length,Math.sin(tilt)*length,arm.z/flat*Math.cos(tilt)*length))
      camera.fov+=(34-camera.fov)*k
      camera.updateProjectionMatrix()
      if (reduce.matches) near=0
    }
    camera.lookAt(controls.target)
    return true
  }
  return {follow,look,resize,step,controls,get camera(){return controls.object},get shot(){return shot}}
}
