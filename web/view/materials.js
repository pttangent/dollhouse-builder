import * as T from 'three'
import {again,home,packed,patient,route} from '../data.js'
import {HereLoader} from './unpack.js'
import {bounceShader} from './indirect.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {sprays} from './painted.js'
import {flatten,stylise,sheetBlur} from './look.js'
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js'

export const base = new URL('public/',home)
const draco=new DRACOLoader().setDecoderPath(new URL('../vendor/jsm/libs/draco/gltf/',import.meta.url).href)
export const models=new GLTFLoader().setDRACOLoader(draco)
const pictures=new T.TextureLoader()
// The second time without a worker. Once that was the way, it is the way for the rest.
let plainly=false
const here=new GLTFLoader().setDRACOLoader(new HereLoader())
// Pictures inside a model as ordinary images too: the other way fetches them
here.register(parser=>{parser.textureLoader=new T.TextureLoader(parser.options.manager);return {name:'plain-pictures'}})
export async function model(file) {
  const path='public/'+file,bytes=await packed(path)
  return patient(async n=>{
    const way=n||plainly||route.scripts?here:models,g=await (bytes?way.parseAsync(bytes.slice(0),base.href):way.loadAsync(again(new URL(file,base).href,n)))
    if (n && bytes) plainly=true
    return g
  },bytes?{quiet:[6000,20000],pause:[0]}:undefined)
}
export async function picture_(file) {
  const bytes=await packed('public/'+file)
  if (bytes) {
    const blob=new Blob([bytes],{type:/png$/.test(file)?'image/png':/jpe?g$/.test(file)?'image/jpeg':'image/webp'}),url=URL.createObjectURL(blob)
    try {return (await pictures.loadAsync(url)).image} catch {} finally {URL.revokeObjectURL(url)}
    try {return (await pictures.loadAsync(await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result);r.readAsDataURL(blob)}))).image} catch {}
  }
  return patient(async n=>(await pictures.loadAsync(again(new URL(file,base).href,n))).image)
}

export function library(finishes, renderer, invalidate, progress, small=false) {
  const pending=new Set(), queue=[], textures=new Map(), glbs=new Map(), materials=new Map(), later=new Map()
  const index=new Map((finishes.finishes??finishes).map(f=>[f.id,f]))
  const aniso=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  let total=0,running=0
  function pump() {
    while (queue.length && running<4) {
      const {job,done}=queue.shift()
      running++
      job().finally(()=>{running--;done();pump()})
    }
  }
  function track(priority,job) {
    const promise=new Promise(done=>queue.push({priority,job,done}))
    pending.add(promise)
    queue.sort((a,b)=>b.priority-a.priority)
    if (queue.length===1) queueMicrotask(pump)
    progress?.(pending.size,++total)
    promise.then(()=>{
      pending.delete(promise)
      progress?.(pending.size,total)
      if (!pending.size) {total=0;invalidate()}
    })
  }
  function picture(file,srgb=false,swatch,defer=false) {
    const key=file+srgb
    if (!textures.has(key)) {
      const map=new T.Texture()
      map.wrapS=map.wrapT=T.RepeatWrapping
      map.anisotropy=aniso
      map.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
      if (swatch && document.createElement) {
        const tile=document.createElement('canvas')
        tile.width=tile.height=1
        const ctx=tile.getContext('2d')
        ctx.fillStyle=swatch
        ctx.fillRect(0,0,1,1)
        map.image=tile
        map.needsUpdate=true
      }
      textures.set(key,map)
      const fetchMap=async()=>{
        if (textures.get(key)!==map) return
        try {
          const image=await picture_(file)
          const size=Math.max(image.width,image.height)
          const bitmap=small && size>256 && typeof createImageBitmap==='function'?
            await createImageBitmap(image,{resizeWidth:Math.round(image.width*256/size),resizeHeight:Math.round(image.height*256/size),imageOrientation:'flipY'}).catch(()=>image):image
          if (textures.get(key)!==map) {bitmap.close?.();return}
          // WebGL2 allocates immutable storage at the first upload.
          if (map.image) map.dispose()
          map.image=bitmap
          map.needsUpdate=true
          invalidate()
        } catch {console.warn('Missing finish',file)}
      }
      // Start with the catalogue colour when only the large texture exists.
      if (defer) later.set(map,fetchMap)
      // The furniture first: a floor without its grain is still a floor
      else track(-1,fetchMap)
    }
    return textures.get(key)
  }
  function finish(part) {
    const key=part.kind==='glass'?'@glass':part.finish??part.kind
    if (materials.has(key)) return materials.get(key)
    const f=index.get(key)??{}, wood=['door','floor','stair'].includes(part.kind)
    const m=key==='@glass'?glass():new T.MeshStandardMaterial({
      color:f.map?0xffffff:f.color??(wood?0xb69372:0xe5ddd0),
      roughness:f.rough && !small?1:f.roughness??.72, metalness:f.metalness??0,
      map:f.map?picture(small && f.map_small || f.map,true,f.color,small && !f.map_small):null,
      roughnessMap:f.rough && !small?picture(f.rough):null,
      normalMap:f.normal && !small?picture(f.normal):null, normalScale:new T.Vector2(.72,.72)
    })
    m.name=String(key)
    m.shadowSide=T.DoubleSide
    materials.set(key,m)
    return m
  }
  function release(parts=[]) {
    const maps=new Set()
    for (const {material,geometry} of parts) {
      geometry.dispose()
      material.dispose()
      for (const t of Object.values(material)) if (t?.isTexture) maps.add(t)
    }
    for (const map of maps) {map.dispose();map.image?.close?.()}
  }
  function load(asset,full=false,soft=false) {
    const file=soft?asset.glb_soft:full?asset.glb:asset.glb_small||asset.glb
    if (!glbs.has(file)) {
      const entry={id:asset.id,soft:!!soft,detail:!soft && file!==asset.glb_small && !!asset.glb_small}
      glbs.set(file,entry)
      track(Math.hypot(...asset.size),async()=>{
        if (glbs.get(file)!==entry) return
        try {
          const g=await model(file)
          g.scene.updateMatrixWorld(true)
          const parts=[]
          g.scene.traverse(o=>{
            if (!o.isMesh) return
            if (o.material.map) o.material.map.anisotropy=aniso
          // Real refraction draws the whole house a second time. A phone gets clear glass that lets the light through.
          if (small && o.material.transmission>0) {
            o.material.opacity=1-.72*o.material.transmission
            o.material.transmission=0
            o.material.transparent=true
            o.material.depthWrite=false
          }
            const painted=o.material.name.startsWith('painted') && !!o.geometry.attributes._tint
            if (painted) sprays(o.geometry)
            parts.push({painted,node:o.userData.name??o.name,geometry:o.geometry,material:o.material,matrix:o.matrixWorld.clone()})
          })
          if (glbs.get(file)!==entry) {release(parts);return}
          entry.parts=parts
          entry.loaded=performance.now()
          invalidate(true)
        } catch(e) {
          entry.error=e
          console.warn(asset.id,e)
        }
      })
    }
    return glbs.get(file)
  }
  function retain(assets,detail,finishes) {
    for (const [file,e] of glbs) if (!(e.detail?detail:assets).has(e.id)) {
      glbs.delete(file)
      release(e.parts)
    }
    if (!finishes) return
    const keep=new Set()
    for (const [key,m] of materials) {
      if (!finishes.has(key)) {materials.delete(key);m.dispose()}
      else for (const t of Object.values(m)) if (t?.isTexture) keep.add(t)
    }
    for (const [key,map] of textures) if (!keep.has(map)) {
      textures.delete(key)
      later.delete(map)
      map.dispose()
      map.image?.close?.()
    }
  }
  function refine() {
    for (const job of later.values()) track(-1,job)
    later.clear()
  }
  async function ready() {
    refine()
    while (pending.size) await Promise.all([...pending])
  }
  return {finish,load,ready,retain,refine,get busy(){return pending.size>0},size:id=>index.get(id)?.size??[1,1],info:id=>index.get(id)}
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
    if (display && asset.power) {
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
    const glow=asset.lamp && (asset.lamp.glow?.includes(m.name) ||
      !asset.lamp.glow?.length && /bulb|glass|lamps_|^white$|^glow/i.test(m.name))
    if (glow) {
      m.emissive.set(asset.lamp.color)
      // Coloured glass keeps its colour when lit
      const c=m.color,top=Math.max(c.r,c.g,c.b),low=Math.min(c.r,c.g,c.b)
      if (/glass/i.test(m.name) && !m.map && top>.1 && low<top*.6) m.glass=new T.Color(c.r/top,c.g/top,c.b/top)
      if (m.glass) m.emissive.multiply(m.glass)
      m.emissiveIntensity=clampFlux(asset.lamp.lumens)
      if (m.map) m.emissiveMap=m.map
      m.isShade=true
      // Some shades were made as pure light on black. Put out, they are cloth or milk glass again.
      if (!m.map && Math.max(m.color.r,m.color.g,m.color.b)<.1) m.color.set(0xe9dfcc)
    }
    if ((asset.lamp||asset.power) && item.on_state===false) m.emissiveIntensity=0
    if (m.isShade) m.shadeFlux=m.emissiveIntensity
  }
  return m
}

// Keep the studio in reflections. Window light and spill belong to the room.
export function illuminate(m,room,chart,side,probe,ao=false,look='real',sheets=false) {
  if (!m.isMeshStandardMaterial) return m
  const glass=m.transparent && m.name==='@glass'
  if (chart) {
    m.lightMap=chart
    m.lightMapIntensity=room?1:Math.PI
  }
  m.onBeforeCompile=s=>{
    if (glass) s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      float grazing = 1.0 - abs(dot(normal,geometryViewDir));
      diffuseColor.a += .65 * grazing*grazing*grazing*grazing;
      #include <opaque_fragment>`)
    if (ao) {
      s.vertexShader='attribute float _ao; varying float localAO;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nlocalAO=clamp(_ao,0.,1.);')
      s.fragmentShader='varying float localAO;\n'+s.fragmentShader.replace('#include <aomap_fragment>',
        `#include <aomap_fragment>
        // Cloth lies on cloth, so its hem sees almost nothing: light still passes and bounces there, more in pale things
        float open=.3+.7*localAO;
        vec3 pale=clamp(diffuseColor.rgb,0.,1.);
        reflectedLight.indirectDiffuse*=max(vec3(open),((open*(2.0404*pale-.3324)+(.6417-4.7951*pale))*open+(2.7552*pale+.6903))*open);`)
    }
    if (chart) {
      s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_maps>',`
        #include <lights_fragment_maps>
        iblIrradiance = vec3(0.);
        irradiance = lightMapIrradiance;`)
    } else if (room) bounceShader(s,room,side,probe)
    if (!sheets) flatten(s,look)
    stylise(s,look,m.transparent)
  }
  m.customProgramCacheKey=()=>[!!room,!!chart,glass,!!probe,!!probe?.row,ao,look,m.transparent].join('-')
  return m
}

// Keep the original UVs, filtering and colour space. Six maps leave room for the
// environment, light probes and shadows on a 16-unit WebGL2 implementation.
export function roomMaterial(first,maps,room) {
  const look=first.look??'real'
  const m=first.material
  if (!first.probe) {
    const copy=m.clone()
    copy.customProgramCacheKey=()=>m.customProgramCacheKey()+'-walls'
    copy.onBeforeCompile=s=>{
      m.onBeforeCompile(s)
      s.vertexShader='attribute vec2 wallSide; varying vec3 faceIn;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfaceIn=vec3(wallSide.x,0.,wallSide.y);')
      s.fragmentShader='varying vec3 faceIn;\n'+s.fragmentShader.replace('dot(worldN,inward)','dot(worldN,faceIn)')
    }
    return copy
  }
  const copy=illuminate(new T.MeshStandardMaterial({side:m.side,vertexColors:true}),room,null,null,first.probe,true,look,true)
  const shader=copy.onBeforeCompile
  copy.customProgramCacheKey=()=>'furniture-'+look+maps.length
  copy.onBeforeCompile=s=>{
    shader(s)
    s.vertexShader='attribute vec4 finishData; varying vec3 surface; varying vec2 sheetUV;\n'+s.vertexShader
      .replace('firstRow+gl_InstanceID','int(finishData.w)')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nsurface=finishData.xyz; sheetUV=uv;')
    const names=maps.map((map,i)=>{
      const name='sheet'+i
      s.uniforms[name]={value:map}
      return name
    })
    const uniforms=names.map(n=>'uniform sampler2D '+n+';').join('\n')
    const sample=names.map((n,i)=>`if (abs(surface.z-${i}.)<.5) diffuseColor*=textureGrad(${n},sheetUV,sheetDx,sheetDy);`).join('\n')
    s.fragmentShader=uniforms+'\nvarying vec3 surface; varying vec2 sheetUV;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`vec2 sheetDx=${sheetBlur(look).toFixed(1)}*dFdx(sheetUV),sheetDy=${sheetBlur(look).toFixed(1)}*dFdy(sheetUV);\n`+sample)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=surface.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=surface.y;')
  }
  return copy
}
