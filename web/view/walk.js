import * as core from '../core/index.js'
import {context} from '../core/check.js'
import {walk} from '../core/walk.js'
import {clamp,inside,rad} from './geometry.js'

export function floorGrid(plan,catalogue,level) {
  if (core.walkGrid) return core.walkGrid(plan,catalogue,level)
  // Older CORE builds expose raster samples through walk's per-level cache.
  const cache=new Map()
  walk(context(plan,catalogue),()=>{},cache)
  const {clean}=cache.get(plan.levels.find(l=>l.id===level))
  const points=clean.rooms.flatMap(r=>r.poly)
  const min=k=>Math.min(...points.map(p=>p[k]))
  const span=k=>Math.max(...points.map(p=>p[k]))-min(k)
  const x=min(0),z=min(1),w=span(0),d=span(1)
  const step=Math.max(.04,Math.sqrt(w*d/1500000),w/30000,d/30000)
  const nx=Math.ceil(w/step)+2,nz=Math.ceil(d/step)+2
  const pos=k=>[x+(k%nx-.5)*step,z+(Math.floor(k/nx)-.5)*step]
  const cells=new Int32Array(nx*nz)
  for (let k=0;k<cells.length;k++) cells[k]=clean.at(pos(k),.001).values().next().value??0
  return {cells,nx,step,pos}
}

export function navigation({cells,nx,step,pos}) {
  const [x,z]=pos(0)
  const index=([a,b])=>{
    const i=Math.round((a-x)/step),j=Math.round((b-z)/step)
    return i>=0 && i<nx && j>=0 && j*nx<cells.length?j*nx+i:-1
  }
  const free=p=>cells[index(p)]>0
  function nearest(p,room) {
    if (free(p) && (!room || inside(p,room.poly))) return p.slice()
    let score=Infinity,best
    for(let i=0;i<cells.length;i++) if (cells[i]>0) {
      const q=pos(i), dx=q[0]-p[0],dz=q[1]-p[1],d=dx*dx+dz*dz
      if (d<score && (!room || inside(q,room.poly))) {best=q;score=d}
    }
    return best
  }
  function path(from,to) {
    const start=index(from),end=index(to)
    if (!free(from) || !free(to) || cells[start]!==cells[end]) return []
    const prev=new Int32Array(cells.length), queue=new Int32Array(cells.length)
    prev[start]=-1
    queue[0]=start
    for (let i=0,n=1;i<n && !prev[end];i++) {
      const k=queue[i]
      for (const j of [k+1,k-1,k+nx,k-nx]) if (!prev[j] && cells[j]>0) {
        prev[j]=k
        queue[n++]=j
      }
    }
    if (!prev[end]) return []
    const points=[]
    for (let k=end;k!==start;k=prev[k]) points.push(pos(k))
    return points.reverse()
  }
  function slide(p,dx,dz) {
    const n=Math.ceil(Math.hypot(dx,dz)/(step*.5))
    let [a,b]=p
    for(let i=0;i<n;i++) {
      if (free([a+dx/n,b])) a+=dx/n
      if (free([a,b+dz/n])) b+=dz/n
    }
    return [a,b]
  }
  return {nearest,path,slide,free}
}

export function walker(canvas,rig,request,pick,leave) {
  let grid,level,position,yaw,pitch,height,drag,route=[],active=false
  const keys=new Set()
  function enter(plan,catalogue,opts) {
    const room=opts.room?plan.rooms.find(r=>(r.id===opts.room || r.name===opts.room) && !r.void):
      plan.rooms.find(r=>!r.void && (!opts.level || r.level===opts.level))
    if (!room) throw Error('需要一个有地板的房间 · A room with a floor is required')
    level=plan.levels.find(l=>l.id===room.level)
    const at=opts.at??[0,1].map(k=>room.poly.reduce((s,p)=>s+p[k]/room.poly.length,0))
    const nav=navigation(floorGrid(plan,catalogue,room.level))
    const start=nav.nearest([at[0],at.at(-1)],room)
    if (!start) throw Error('房间没有可通行的空间 · No walkable floor')
    grid=nav
    position=start
    yaw=Number(opts.yaw??180)*rad
    pitch=-.09
    height=Number(opts.height)===.5?.5:1.55
    active=true
    route=[]
    keys.clear()
  }
  function pose() {
    const cam=rig.camera
    Object.assign(rig.shot,{at:position.slice(),yaw:yaw/rad,height,level:level.id})
    cam.position.set(position[0],level.y+height,position[1])
    cam.rotation.set(pitch,yaw+Math.PI,0,'YXZ')
    cam.updateMatrixWorld()
    rig.controls.target.copy(cam.position).add(cam.getWorldDirection(cam.position.clone()))
    request()
  }
  function rebuild(p,catalogue) {
    level=p.levels.find(l=>l.id===level.id)??level
    grid=navigation(floorGrid(p,catalogue,level.id))
    route=[]
    position=grid.nearest(position)??position
    pose()
  }
  function exit() {active=false;drag=null;keys.clear();route=[]}
  function step(dt) {
    if (!active || document.hidden || !keys.size && !route.length) return false
    let distance=dt*1.65
    if (keys.size) {
      const f=Number(keys.has('w'))-Number(keys.has('s')),r=Number(keys.has('d'))-Number(keys.has('a'))
      const k=distance/Math.max(1,Math.hypot(f,r))
      position=grid.slide(position,k*(f*Math.sin(yaw)-r*Math.cos(yaw)),k*(f*Math.cos(yaw)+r*Math.sin(yaw)))
    } else while (distance>0 && route.length) {
      const [x,z]=position, dx=route[0][0]-x,dz=route[0][1]-z,d=Math.hypot(dx,dz)
      if (d<=distance) {position=route.shift();distance-=d}
      else {position=[x+dx*distance/d,z+dz*distance/d];distance=0}
    }
    pose()
    return true
  }
  canvas.addEventListener('pointerdown',e=>{
    if (!active || drag) return
    canvas.focus({preventScroll:true})
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,yaw,pitch,id:e.pointerId}
  })
  canvas.addEventListener('pointermove',e=>{
    if (!active || drag?.id!==e.pointerId) return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if (Math.hypot(dx,dy)>4) drag.moved=true
    if (drag.moved) {
      yaw=drag.yaw-dx*.005
      pitch=clamp(drag.pitch-dy*.005,-1.42,1.42)
      pose()
    }
  })
  canvas.addEventListener('pointerup',e=>{
    if (!active || drag?.id!==e.pointerId) return
    if (!drag.moved) {
      const hit=pick(e)
      if (hit?.meta.kind==='floor' || hit?.meta.rug) {
        const goal=grid.nearest([hit.at.x,hit.at.z])
        if (goal) route=grid.path(position,goal)
        if (matchMedia('(prefers-reduced-motion: reduce)').matches && route.length) {
          position=route.at(-1)
          route=[]
          pose()
        }
        request()
      }
    }
    drag=null
  })
  canvas.addEventListener('pointercancel',()=>drag=null)
  document.addEventListener('keydown',e=>{
    if (!active || e.target.closest('input,textarea,select,dialog,[contenteditable]')) return
    if (e.key==='Escape') return leave()
    const key=e.key.toLowerCase()
    if ('wasd'.includes(key) && key.length===1 && !e.metaKey && !e.ctrlKey) {
      e.preventDefault()
      route=[]
      keys.add(key)
      request()
    }
  })
  document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
  globalThis.addEventListener?.('blur',()=>{keys.clear();drag=null})
  return {enter,rebuild,exit,step,pose,get active(){return active},
    height(h){height=h;if(active) pose()}}
}
