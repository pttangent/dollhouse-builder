import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {sun as solar,lampsAt} from '../core/design/daylight.js'
import {warmth} from '../core/roomlight.js'
import {lookOf} from './look.js'

const V=T.Vector3, C=T.Color
export function roomLight(room,plan) {
  const portal=new T.Vector4(0,0,0,0)
  const y=plan.levels.find(l=>l.id===room.level)?.y??0
  for (const o of plan.openings) {
    if (o.room!==room.id || o.to || !['glass','window','arch','french','sliding'].includes(o.kind)) continue
    const a=room.poly[o.edge], b=room.poly[(o.edge+1)%room.poly.length]
    if (!a || o.width*o.height<=portal.w) continue
    const t=o.at/Math.hypot(b[0]-a[0],b[1]-a[1])
    portal.set(a[0]+t*(b[0]-a[0]),y+o.sill+o.height/2,a[1]+t*(b[1]-a[1]),Math.min(6,o.width*o.height))
  }
  return {spill:{value:new C()},daylight:{value:new C()},portal:{value:portal},
    pool:{value:new C(0)},centre:{value:new V()}}
}

export function lighting(plan,resolved,small) {
  const sun=solar(plan), sky=sun.sky,day=Math.max(0,Math.min(1,(sky.strength-.038)/1.19))
  const levels=lampsAt(plan), own=new Map(plan.items.map(i=>[i.id,i]))
  const lamps=resolved.lamps.map(l=>{
    const warm=own.get(l.item)?.warm
    return {on:l.on!==false,level:l.on===false?0:levels[l.item]??1,...(warm?{color:warmth(warm)}:{})}
  })
  const direct=resolved.lamps.map((l,i)=>({...l,color:lamps[i].color??l.color,i,lumens:l.lumens*lamps[i].level}))
    .filter(l=>l.lumens>.01).sort((a,b)=>b.lumens-a.lumens)
  for (const l of direct.slice(0,small?1:2)) lamps[l.i].live=true
  // The open side of a doll house lets a little in. More than this and no window would matter.
  const fill=[.012+.035*day,.014+.034*day,.02+.033*day]
  return {sun,sky,lamps,fill,day,direct,levels}
}

export function studio(scene,renderer,small,...groups) {
  const pm=new T.PMREMGenerator(renderer), env=new RoomEnvironment()
  scene.environment=pm.fromScene(env,.04).texture
  env.dispose()
  pm.dispose()
  const sun=new T.DirectionalLight(), sky=new T.HemisphereLight()
  const lamps=Array.from({length:small?1:2},()=>new T.PointLight(0xffffff,0,6,2))
  scene.add(sun,sun.target,sky,...lamps)
  for (const light of [sun,...lamps]) {
    light.castShadow=true
    // Cutaways live on layer 1 so openings remain the only way sunlight gets in.
    light.shadow.camera.layers.enable(1)
    const size=light===sun?(small?2048:4096):(small?256:512)
    light.shadow.mapSize.set(size,size)
    light.shadow.normalBias=light===sun?.006:.008
    light.shadow.bias=light===sun?-.000085:-.00035
    light.shadow.radius=light===sun?2.35:2
    light.shadow.camera.near=.035
  }
  let baseSky=0,blend=0
  const pooled=new Map()
  // The shadow lights stay live throughout the handover.
  light.mix=value=>{
    blend=value
    sky.intensity=baseSky*(1-blend)
    for (const [colour,base] of pooled) colour.copy(base).multiplyScalar(1-blend)
  }
  // What a room gives before the finer light takes over
  light.whole=colour=>pooled.get(colour)??colour
  return light
  function light(plan,bounds,lights,resolved,bake) {
    const {sun:state,day,direct,levels}=light.state=lighting(plan,resolved,small)
    const own=new Map(plan.items.map(i=>[i.id,i]))
    for (const group of groups) for (const mesh of group.children) {
      const m=mesh.material
      if (m?.isShade && m.emissive) {
        const warm=own.get(mesh.meta.ids?.[0])?.warm
        m.lampColour??=m.emissive.getHex()
        m.emissive.set(warm?warmth(warm):m.lampColour)
        if (warm && m.glass) m.emissive.multiply(m.glass)
      }
      if (m?.isShade) m.emissiveIntensity=m.shadeFlux*(levels[mesh.meta.ids[0]]??1)
    }
    const beam=bake?.data.sun??(state.moon.strength>0?state.moon:state)
    const center=bounds.getCenter(new V()), span=bounds.getSize(new V()).length()
    const dir=new V(...beam.dir).normalize()
    sun.target.position.copy(center)
    sun.position.copy(center).addScaledVector(dir,span)
    sun.target.updateMatrixWorld()
    sun.updateMatrixWorld()
    // The neutral curve keeps no shoulder for a white terrace at noon
    sun.intensity=beam.strength*(lookOf(plan)==='toon'?.8:1)
    sun.color.fromArray(beam.color??beam.colour)
    const camera=sun.shadow.camera
    camera.position.copy(sun.position)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    const box=bounds.clone().applyMatrix4(camera.matrixWorldInverse).expandByScalar(.22)
    Object.assign(camera,{left:box.min.x,right:box.max.x,bottom:box.min.y,top:box.max.y,near:.01,far:span*2+.5})
    camera.updateProjectionMatrix()
    scene.environmentIntensity=.07+.39*day
    sky.color.set(0x829ccc).lerp(new C(0xe6efff),day)
    sky.groundColor.set(0x9ba4c1).lerp(new C(0xf2ded0),day)
    baseSky=bake?0:.15+day*1.09
    // By lamplight the eye closes a little. With every lamp out it opens again.
    const lit=Math.min(1,direct.reduce((n,l)=>n+l.lumens,0)/900)
    renderer.toneMappingExposure=(1.26-.22*day-.4*(1-day)*lit)*(lookOf(plan)==='toon'?1.22:1)
    for (const [id,u] of lights) {
      const outside=id==='outside'||plan.rooms.find(r=>r.id===id)?.open
      u.spill.value.set(0xffefdd).multiplyScalar(day*(outside?1.45:.43+.105*u.portal.value.w))
      u.daylight.value.set(0xfff5e5).multiplyScalar(day*3.1)
      u.pool.value.setScalar(0)
      u.centre.value.setScalar(0)
    }
    const items=new Map(plan.items.map(i=>[i.id,i]))
    const active=bake?[]:direct
    lamps.forEach((l,i)=>{
      const lamp=active[i]
      l.visible=!!lamp
      if (!lamp) return
      l.position.fromArray(lamp.at)
      l.color.set(lamp.color)
      l.intensity=lamp.lumens/135
      l.shadow.camera.far=l.distance
      l.shadow.camera.updateProjectionMatrix()
    })
    // Pool the remaining flux as indirect light, scoped to the emitting room.
    const flux=new Map()
    active.forEach((l,i)=>{
      const id=items.get(l.item?.id??l.item)?.room, u=lights.get(id)
      if (!u) return
      u.spill.value.add(new C(l.color).multiplyScalar(l.lumens/2650))
      flux.set(u,(flux.get(u)??0)+l.lumens)
      u.centre.value.addScaledVector(new V(...l.at),l.lumens)
      u.pool.value.add(new C(l.color).multiplyScalar(l.lumens/(i<lamps.length?610:255)))
    })
    for (const [u,total] of flux) u.centre.value.divideScalar(Math.max(1,total))
    pooled.clear()
    for (const u of lights.values()) for (const {value} of [u.spill,u.daylight,u.pool]) pooled.set(value,value.clone())
    light.mix(blend)
    return day
  }
}
