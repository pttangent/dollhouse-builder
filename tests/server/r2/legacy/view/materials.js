import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js'

export const base = new URL('./public/', document.baseURI)
const draco=new DRACOLoader().setDecoderPath(new URL('../vendor/jsm/libs/draco/gltf/',import.meta.url).href)
export const models=new GLTFLoader().setDRACOLoader(draco)
const pictures=new T.TextureLoader()

export function library(finishes, renderer, invalidate, progress) {
  const pending=new Set(), textures=new Map(), glbs=new Map(), materials=new Map()
  const index=new Map((finishes.finishes??finishes).map(f=>[f.id,f]))
  const aniso=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  let total=0
  function track(promise) {
    pending.add(promise)
    progress?.(pending.size,++total)
    function complete() {
      pending.delete(promise)
      progress?.(pending.size,total)
      if (!pending.size) total=0
    }
    promise.then(complete,complete)
    return promise
  }
  function picture(file,srgb=false) {
    const key=file+srgb
    if (!textures.has(key)) {
      const url=new URL(file,base).href
      let done
      track(new Promise(resolve=>done=resolve))
      const map=pictures.load(url,()=>{done(); invalidate()},undefined,()=>{
        done()
        console.warn('Missing finish',url)
      })
      map.wrapS=map.wrapT=T.RepeatWrapping
      map.anisotropy=aniso
      map.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
      textures.set(key,map)
    }
    return textures.get(key)
  }
  function finish(part) {
    const key=part.kind==='glass'?'@glass':part.finish??part.kind
    if (materials.has(key)) return materials.get(key)
    const f=index.get(key)??{}, wood=['door','floor','stair'].includes(part.kind)
    const m=key==='@glass'?glass():new T.MeshStandardMaterial({
      color:f.map?0xffffff:f.color??(wood?0xb69372:0xe5ddd0),
      roughness:f.rough?1:f.roughness??.72, metalness:f.metalness??0,
      map:f.map?picture(f.map,true):null, roughnessMap:f.rough?picture(f.rough):null,
      normalMap:f.normal?picture(f.normal):null, normalScale:new T.Vector2(.72,.72)
    })
    m.name=String(key)
    m.shadowSide=T.DoubleSide
    materials.set(key,m)
    return m
  }
  function load(asset) {
    if (!glbs.has(asset.id)) {
      const entry={}
      glbs.set(asset.id,entry)
      track(models.loadAsync(new URL(asset.glb,base).href).then(g=>{
        g.scene.updateMatrixWorld(true)
        entry.parts=[]
        entry.loaded=performance.now()
        g.scene.traverse(o=>{
          if (!o.isMesh) return
          if (o.material.map) o.material.map.anisotropy=aniso
          entry.parts.push({node:o.userData.name??o.name,geometry:o.geometry,material:o.material,matrix:o.matrixWorld.clone()})
        })
        invalidate(true)
      }).catch(e=>{
        entry.error=e
        console.warn(asset.id,e)
        invalidate(true)
      }))
    }
    return glbs.get(asset.id)
  }
  async function ready() {
    while (pending.size) await Promise.all([...pending])
  }
  return {finish,load,ready,size:id=>index.get(id)?.size??[1,1]}
}

function glass() {
  return new T.MeshPhysicalMaterial({color:0xd5ecee,roughness:.035,ior:1.52,
    transparent:true,opacity:.095,depthWrite:false,side:T.DoubleSide,specularIntensity:1})
}

const clampFlux=lm=>Math.min(5.6,Math.max(3.2,(lm??450)/230))

export function appearance(source,asset,item) {
  const m=source.clone()
  if (item?.tint && m.color) m.color.multiply(new T.Color(item.tint))
  if (asset && m.emissive) {
    const display=/^(screen|glow)/i.test(m.name)
    if (display) Object.assign(m,{polygonOffset:true,polygonOffsetFactor:-.35,polygonOffsetUnits:-1})
    if (display && asset.power && !asset.lamp) {
      if (item.on_state===false) {
        m.color.set(0x07090b)
        m.map=null
        m.emissive.setScalar(0)
      } else if (!m.emissive.getHex()) {
        m.emissive.copy(m.color)
        m.emissiveMap=m.map
        m.emissiveIntensity=1.15
      }
    }
    const glow=asset.lamp?.glow?.includes(m.name)
    if (glow) {
      m.emissive.set(asset.lamp.color)
      m.emissiveIntensity=clampFlux(asset.lamp.lumens)
      if (m.map) m.emissiveMap=m.map
      m.isShade=true
    }
    if ((asset.lamp||asset.power) && item.on_state===false) m.emissiveIntensity=0
  }
  return m
}

// Keep the studio in reflections. Window light and spill belong to the room.
export function illuminate(m,room,chart,side) {
  if (!m.isMeshStandardMaterial) return m
  const glass=m.transparent && m.name==='@glass'
  if (chart) {
    m.lightMap=chart
    m.lightMapIntensity=Math.PI
  }
  m.onBeforeCompile=s=>{
    if (glass) s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      float grazing = 1.0 - abs(dot(normal,geometryViewDir));
      diffuseColor.a += .65 * grazing*grazing*grazing*grazing;
      #include <opaque_fragment>`)
    if (!chart && !room) return
    if (!chart) {
      Object.assign(s.uniforms,room)
      s.uniforms.inward={value:side?new T.Vector3(side[0],0,side[1]):new T.Vector3()}
      s.fragmentShader='uniform vec3 spill, daylight, pool, centre, inward; uniform vec4 portal;\n'+s.fragmentShader
    }
    s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_maps>',`
      #include <lights_fragment_maps>
      iblIrradiance = vec3(0.);
      ${chart?'irradiance = lightMapIrradiance;':`
      vec3 pos = ((vec4(geometryPosition,1.)-viewMatrix[3])*viewMatrix).xyz;
      vec3 toWindow = portal.xyz - pos;
      vec3 worldN = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
      float facing = max(dot(worldN, toWindow), 0.);
      float d2 = dot(toWindow,toWindow) + 1.;
      vec3 deltaLamp = centre - pos;
      vec3 roomFill = pool / (1. + dot(deltaLamp,deltaLamp)) + spill;
      roomFill += daylight * portal.w * (.18 + facing * inversesqrt(d2)) / d2;
      irradiance += roomFill * smoothstep(-.65, -.1, dot(worldN,inward));`}
    `)
  }
  m.customProgramCacheKey=()=>[!!room,!!chart,glass].join('-')
  return m
}
