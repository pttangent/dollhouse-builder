import {attribution} from '../core/credits.js'
import * as T from 'three'
import {crowd,shown} from './people.js'
import {batches,roomBatches,leafAt,rotor,exportHouse} from './meshes.js'
import {backdrop} from './studio.js'
import {walker} from './walk.js'
import {library,appearance,illuminate} from './materials.js'
import {lookOf,cosy,drawn,restyle} from './look.js'
import {readBake,fetchBake} from './bake.js'
import {studio,roomLight} from './light.js'
import {spaces} from '../core/layout.js'
import {liveLight} from './indirect.js'
import {frame,textureMB,qualityControl} from './frame.js'
import {wind,painted,shade,meadow,grow,within,clean} from './painted.js'
import {rig,boundsOf,depthRange} from './camera.js'
import {footprint as wallLines,outermost} from './footprint.js'
import {inside,rad} from './geometry.js'
import {floorTrace} from './build/levels.js'
import {rehearsal} from './build/round.js'

const V=T.Vector3, M=T.Matrix4
export function footprint(asset) {
  const [w,h,d]=asset.size
  return new M().makeScale(w,h,d).setPosition(0,asset.mount==='ceiling'?-h/2:h/2,asset.mount==='wall'?d/2:0)
}

// Reuse the loaded models and keep the committed buffers recoverable.
export function posePreview({items,rooms,objects,house,garden,fans},next,opts,restore){
  const delta=new Map(),moved=new Map()
  for(const i of next.items){
    const before=items.get(i.id)
    if(!before||i.yaw===before.yaw&&i.at.every((x,k)=>x===before.at[k])) continue
    const m=new M().makeRotationY((i.yaw-before.yaw)*rad).setPosition(...i.at)
    delta.set(i.id,m.multiply(new M().makeTranslation(...before.at.map(x=>-x))))
  }
  function transform(o,m,index){
    moved.set(o,m)
    const old=new M()
    const set=matrix=>{
      if(o.isInstancedMesh){
        o.setMatrixAt(index,matrix)
        o.instanceMatrix.needsUpdate=true
        o.boundingSphere=null
      }else{
        o.matrix.copy(matrix)
        o.matrixWorldNeedsUpdate=true
        fans.get(o)?.base.copy(matrix)
      }
    }
    if(o.isInstancedMesh) o.getMatrixAt(index,old)
    else old.copy(o.matrix)
    set(new M().multiplyMatrices(m,old))
    restore.push(()=>set(old))
    if(o.meta.side){
      const {plane,meta}=o,[x,z]=meta.side.normal
      if(meta.kind==='item'){
        const item=next.items.find(i=>i.id===meta.ids[0])
        const normal=[Math.sin(item.yaw*rad),Math.cos(item.yaw*rad)]
        o.meta={...meta,room:item.room,side:{room:item.room,normal}}
        o.plane=normal[0]*item.at[0]+normal[1]*item.at[2]
      }else o.plane+=x*m.elements[12]+z*m.elements[14]
      restore.push(()=>{o.plane=plane;o.meta=meta})
    }
  }
  for(const o of objects.children) o.meta.ids.forEach((id,i)=>{
    if(delta.has(id)) transform(o,delta.get(id),i)
    if(id!==opts.item||!opts.invalid) return
    moved.set(o,null)
    if(o.isInstancedMesh){
      const old=new T.Color()
      if(o.instanceColor) o.getColorAt(i,old)
      const color=c=>{o.setColorAt(i,c);o.instanceColor.needsUpdate=true}
      color(new T.Color(0xff2437))
      restore.push(()=>color(old))
    }else if(o.material.color){
      const old=o.material.color.clone()
      o.material.color.setHex(0xff2437)
      restore.push(()=>o.material.color.copy(old))
    }
  })
  if(opts.room){
    const r=rooms.get(opts.room),q=next.rooms.find(t=>t.id===r.id)
    const m=new M().makeTranslation(q.poly[0][0]-r.poly[0][0],0,q.poly[0][1]-r.poly[0][1])
    for(const group of [house,garden]) for(const o of group.children) if(o.meta.room===r.id) transform(o,m)
  }
  return moved
}

export function createView(canvas,core,catalogue,finishes,ui) {
  const small=matchMedia('(max-width:720px), (pointer:coarse)').matches
  // A page that somebody else's app serves loads as a phone does, on every screen: fewer files, small pictures, no second set of models
  const light_=small || 'light' in (globalThis.document?.documentElement?.dataset ?? {})
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  if (renderer.info) renderer.info.autoReset=false
  let shadowCalls=0,shadowTriangles=0,frameMs=0
  function afterShadow() {
    shadowCalls=renderer.info.render.calls
    shadowTriangles=renderer.info.render.triangles
  }
  renderer.toneMapping=T.ACESFilmicToneMapping
  Object.assign(renderer.shadowMap,{enabled:true,type:T.PCFShadowMap,autoUpdate:false})
  const scene=new T.Scene(), house=new T.Group(), objects=new T.Group(), guides=new T.Group()
  const traced=new T.Group(), temporary=new T.Group()
  const garden=new T.Group()
  const walls=new T.Group(),furnishings=new T.Group(),residents=new T.Group()
  scene.add(house,objects,guides,traced,garden,temporary,walls,furnishings,residents)
  const draw=frame(renderer)
  let light=studio(scene,renderer,small,objects,traced)
  const bounce=liveLight(catalogue,finishes,small,request,{mix:v=>light.mix(v)})
  const quality=qualityControl(configure)
  let lost=false,interactive=0,intervalMs=0,checkDetail=true,deferredQuality=false
  function stats(memory=true) {
    const {triangles=0,calls=0,frame=0}=renderer.info?.render??{}
    return {triangles:triangles-shadowTriangles,calls:calls-shadowCalls,shadowCalls,
      textureMB:memory?textureMB(renderer,scene,[...draw.textures,bounce.surface.map.value]):undefined,
      frameMs,intervalMs,frame,ready:!lib.busy && !changed && jobs?.length===0,level:quality.level,animals:people.triangles,pixelRatio:renderer.getPixelRatio?.()}
  }
  const assets=new Map(catalogue.items.map(a=>[a.id,a]))
  const cube=new T.BoxGeometry(), proxy=new T.MeshStandardMaterial({color:0xc9b8a4})
  const camera=rig(canvas,request), lib=library(finishes,renderer,loaded,ui.progress,light_)
  const ground=backdrop(scene,lib), reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const walk=walker(canvas,camera,request,point,()=>edits?.('look',{view:'dollhouse'}))
  let slid=0
  const dark=new T.Color(0)
  const swings=new Map()
  const kept=new Set(),fans=new Map(), fading=new Map(), people=crowd(residents,request,{
    // How high something is at a point, from the thing as it is drawn
    top(id,x,z,floor,from=2.2) {
      if (jobs===undefined || lib.busy) return
      const drop=new T.Raycaster(new V(x,floor+from,z),new V(0,-1,0))
      drop.layers.enableAll()
      const seen=drop.intersectObjects(objects.children.filter(o=>o.meta?.ids?.includes(id)),false).filter(h=>h.object.meta.ids[h.instanceId??0]===id)
      return seen[0]?.point.y
    },
    // The lamps of the room at a point, as the furniture there gets them. By day the coats have light enough.
    lit([x,y,z]) {
      const l=plan.levels.reduce((b,l)=>Math.abs(l.y-y)<Math.abs(b.y-y)?l:b),r=plan.rooms.find(r=>r.level===l.id && inside([x,z],r.poly)),u=lights?.get(r?.id)
      if (!u) return dark.setScalar(0)
      const {x:cx,y:cy,z:cz}=u.centre.value,far=(cx-x)**2+(cy-y-.6)**2+(cz-z)**2
      return dark.copy(light.whole(u.pool.value)).multiplyScalar(1/(1+far)).add(light.whole(u.spill.value)).multiplyScalar(3*(1-day))
    },
    thing(id) {
      kept.add(id)
      const a=assets.get(id),parts=a && lib.load(a).parts
      if (!parts) return
      const out=new T.Group()
      for (const part of parts) {
        const mesh=new T.Mesh(part.geometry,appearance(part.material,a,{}))
        mesh.matrixAutoUpdate=false
        mesh.matrix.copy(part.matrix)
        out.add(mesh)
      }
      return out
    },
    // A chair comes out for whoever sits down. Only the picture knows, the plan stays.
    slide(want) {
      if (!want.size && !slid) return
      slid=want.size
      for (const o of objects.children) o.meta?.ids?.forEach((id,i)=>{
        const [x,z]=want.get(id)??[0,0],[u,w]=o.slid?.[i]??[0,0]
        if (Math.abs(x-u)+Math.abs(z-w)<1e-5) return
        const old=new M(),by=new M().makeTranslation(x-u,0,z-w)
        if (o.isInstancedMesh) {
          o.getMatrixAt(i,old)
          o.setMatrixAt(i,old.premultiply(by))
          o.instanceMatrix.needsUpdate=true
          o.boundingSphere=null
        } else {
          o.matrix.premultiply(by)
          o.matrixWorldNeedsUpdate=true
        }
        o.slid??=[]
        o.slid[i]=[x,z]
        renderer.shadowMap.needsUpdate=true
      })
    },
    size(id) {
      const r=resolved?.items.find(r=>r.id===id),a=r && assets.get(r.asset)
      return a && {w:a.size[0],h:a.size[1],d:a.size[2],matrix:r.matrix}
    },
    // A shut door opens for whoever walks through and falls shut behind them. Its leaf is drawn a second time, turned about the hinge.
    // want: ids of openings. True while one still moves.
    ajar(want,dt) {
      let turning=false
      for (const id of want) if (!swings.has(id)) {
        const o=plan.openings.find(o=>o.id===id),of=n=>parts.filter(p=>p.name.includes('-'+id+'-'+n+'-') || p.name.startsWith(id+'-'+n+'-')),middle=p=>new T.Box3().setFromArray(p.positions).getCenter(new V())
        const hinge=of('hinge')[0],leaf=of('leaf')[0]
        if (o?.kind!=='door' || !hinge || !leaf || (o.open??0)>.7) continue
        const pivot=middle(hinge),away=middle(leaf).sub(pivot).setY(0),mid=leafAt(leaf,plan),inside=new V(pivot.x-mid[0],0,pivot.z-mid[1])
        // Inwards is where the hinge stands off the middle of the wall
        inside.addScaledVector(away,-inside.dot(away)/away.lengthSq())
        const twins=house.children.filter(m=>m.meta?.leaf && m.meta.level===leaf.level && Math.hypot(m.meta.leaf[0]-mid[0],m.meta.leaf[1]-mid[1])<.05).map(from=>{
          const twin=new T.Mesh(from.geometry,from.material)
          twin.matrixAutoUpdate=false
          twin.castShadow=twin.receiveShadow=true
          twin.meta=from.meta
          residents.add(twin)
          return {from,twin}
        })
        swings.set(id,{u:0,pivot,twins,far:Math.sign(away.z*inside.x-away.x*inside.z)*Math.PI/2*(.95-(o.open??0))})
      }
      for (const [id,s] of swings) {
        const u=Math.min(1,Math.max(0,s.u+(want.has(id)?dt/.55:-dt/.8)))
        if (u!==s.u) turning=true
        s.u=u
        if (!u || s.twins.some(t=>t.from.parent!==house)) {
          for (const {twin} of s.twins) residents.remove(twin)
          swings.delete(id)
          continue
        }
        const m=new M().makeTranslation(s.pivot).multiply(new M().makeRotationY(s.far*u*u*(3-2*u))).multiply(new M().makeTranslation(s.pivot.clone().negate()))
        for (const {from,twin} of s.twins) {twin.matrix.copy(m).multiply(from.matrix);twin.matrixWorldNeedsUpdate=true}
      }
      return turning
    },
    // The glass of a television, found by the name of its material
    screen(id) {
      const r=resolved?.items.find(r=>r.id===id),a=r && assets.get(r.asset),parts=a && lib.load(a).parts
      const glass=parts?.find(p=>/screen|crt|all the pictures/i.test(p.material.name) && !/marquee/i.test(p.material.name))
      if (!glass) return
      glass.geometry.computeBoundingBox()
      const box=glass.geometry.boundingBox.clone().applyMatrix4(glass.matrix),size=box.getSize(new V()),mid=box.getCenter(new V())
      return new M().fromArray(r.matrix).multiply(new M().makeTranslation(mid.x,mid.y,box.max.z+.004)).multiply(new M().makeScale(size.x*.97,size.y*.97,1))
    }
  })
  let walked=false,terrain,day=1,split=0,stamp=0,frameId=0
  const ray=new T.Raycaster()
  const grid=new T.GridHelper(60,120,0xb39075,0xa49782)
  grid.material.transparent=true
  grid.material.opacity=.25
  grid.material.depthWrite=false
  grid.visible=false
  guides.add(grid)
  const trace=floorTrace(guides)
  const round=rehearsal(guides,request,reduce)
  let wallMode='cut',carried,lines,lined,followed,fresh=false,lift=0
  let plan,bounds,resolved,parts,rooms,items,lights,bake,epoch=0,edits,previous='',previousItems=''
  let calm=false,queued=false,changed=false,qualityTimer,loading,selection,preview,changing=false
  const nodes=new Map()
  reduce.addEventListener?.('change',request)
  camera.controls.addEventListener('change',()=>{checkDetail=changing=projectAgain=true;request()})
  let draft,overlay,locked=false,projectAgain=false
  function request() {
    if (queued || lost) return
    queued=true
    const id=++frameId
    if (document.hidden) queueMicrotask(()=>paint(id))
    else requestAnimationFrame(()=>paint(id))
  }
  function paint(id) {
    if (id!==frameId) return
    queued=false
    if (!plan || lost) return
    if (changed && !draft) refresh()
    const now=performance.now(), dt=Math.min(.05,(now-stamp)/1000)
    stamp=now
    const moving=!locked && (camera.step(document.hidden) || walk.step(dt) || follow(dt))
    const blending=!draft && bounce.step(now,reduce.matches || document.hidden)
    const strolling=round.step(document.hidden?0:dt)
    // A fan that turns must not keep the whole picture coarse: only what moves for a moment does
    const company=document.hidden?'':people.step(now,{rich:quality.rank>0,level:walk.active?null:camera.shot.level,plan})
    const spinning=motion(now,document.hidden) || !!company,fade=fading.size>0,calmFan=spinning && !fade && quality.rank>0
    const animate=spinning && !calmFan || blending || strolling
    const breeze=quality.rank>0 && !document.hidden && !reduce.matches && (garden.children.some(inView) ||
      objects.visible && objects.children.some(o=>o.painted && inView(o)))
    wind.force.value=breeze?1:0
    if (breeze) wind.time.value=now/1000
    const active=draft || moving || changing
    const quick=!document.hidden && (active || animate || lib.busy || !jobs || jobs.length)
    intervalMs=interactive && active?now-interactive:0
    interactive=active?now:0
    changing=false
    // Whoever walks takes the shade along
    render(!quick,false,(breeze || calmFan) && calm && company!=='walk' && !walked && !followed)
    walked=company==='walk'
    if (!quick && !changed && !document.hidden && quality.idle && !small && renderer.getContext) {
      const start=performance.now(),gl=renderer.getContext()
      render(true)
      gl.readPixels?.(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
      quality.rest(performance.now()-start)
      if (quality.idle) request()
    }
    if (!active && !lib.busy && jobs?.length===0) lib.refine()
    if (intervalMs>0 && intervalMs<120 && !lib.busy && !jobs?.length) quality.sample(Math.max(intervalMs,frameMs))
    if(projectAgain||moving){overlay?.();projectAgain=moving}
    calm=!quick && !changed
    clearTimeout(qualityTimer)
    // How long until the page could draw again, whoever asked for this picture
    if (people.count && !document.hidden && !lib.busy && !jobs?.length) requestAnimationFrame(()=>{const ms=performance.now()-now;if (ms<400) people.took(ms)})
    if (!document.hidden && (moving || animate || !draft && jobs?.length)) request()
    else if ((breeze || calmFan) && !draft) qualityTimer=setTimeout(request,quick?110:calmFan?company==='idle' && !fans.size?66:24:45)
    else if (quick && !draft && !lib.busy) qualityTimer=setTimeout(request,130)
  }
  document.addEventListener('visibilitychange',()=>{
    queued=false
    request()
  })
  function inView(o) {return o.visible && o.layers.isEnabled(0)}
  function motion(now,finish=false) {
    for (const [m,e] of fading) {
      const u=finish?1:Math.min(1,(now-e.start)/210)
      m.opacity=e.opacity*u
      if (u>=1) {
        m.transparent=false
        m.needsUpdate=true
        fading.delete(m)
      }
    }
    if (reduce.matches) return fading.size>0
    let spinning=false
    for (const [o,{axis,c,base}] of fans) {
      if (!o.parent?.visible || !inView(o)) continue
      spinning=true
      const turn=new M().makeRotationAxis(new V().setComponent('xyz'.indexOf(axis),1),now*.0045)
      o.matrix.copy(base).multiply(new M().makeTranslation(...c)).multiply(turn)
        .multiply(new M().makeTranslation(-c.x,-c.y,-c.z))
      o.matrixWorldNeedsUpdate=true
    }
    return spinning || fading.size>0
  }
  function loaded(rebuild) {
    changed ||= !!rebuild
    if (!draft) request()
  }
  function resolution(still) {
    const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight)
    const limit=still?[2.25,2.5,3][quality.rank]:[1,1.25,1.5][quality.rank]
    // At rest every screen gets two dots for one, so that no edge has steps
    const density=still?Math.max(devicePixelRatio,small?2.25:2):devicePixelRatio
    const ratio=Math.min(density,limit,Math.sqrt((still?small?2.6e6:[2.6e6,3.8e6,5.2e6][quality.rank]:1.6e6)/(w*h)))
    if (renderer.getPixelRatio?.()!==ratio || canvas.width!==Math.floor(w*ratio) || canvas.height!==Math.floor(h*ratio))
      renderer.setDrawingBufferSize(w,h,ratio)
  }
  function configure() {
    if (lost) return
    if (draft) {deferredQuality=true;return}
    deferredQuality=false
    const rank=quality.rank
    if (!rank) draw.release()
    for (const l of scene.children) if (l.shadow) {
      l.castShadow=l.isDirectionalLight || rank>0
      const size=l.isDirectionalLight?[1024,1536,small?2048:3072][rank]:rank===2?512:256
      if (size===l.shadow.mapSize.x && l.castShadow) continue
      l.shadow.map?.dispose()
      l.shadow.map=null
      l.shadow.mapSize.set(size,size)
    }
    renderer.shadowMap.needsUpdate=true
    calm=false
    checkDetail=true
    if (plan) {lawns();request()}
  }
  configure()
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    lost=true
    queued=false
    frameId++
    clearTimeout(qualityTimer)
    quality.lower()
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false
    if (renderer.info) renderer.info.autoReset=false
    Object.assign(renderer.shadowMap,{enabled:true,type:T.PCFShadowMap,autoUpdate:false})
    // The studio environment was rendered on the old GPU context.
    for (const l of [...scene.children]) if (l.isLight) {
      l.shadow?.dispose()
      scene.remove(l,...(l.target?[l.target]:[]))
    }
    scene.environment?.dispose()
    light=studio(scene,renderer,small,objects,traced)
    configure()
    if (plan) {relight();light.mix(bounce.surface.blend.value)}
    request()
  })
  function resize() {
    const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight)
    resolution(false)
    projectAgain=true
    camera.resize(w/h,true,Math.max(.65,1-(small?88:104)/h))
    request()
  }
  new ResizeObserver(resize).observe(canvas)
  resize()

  function clear(group,meshes=group.children) {
    const materials=new Set()
    for (const mesh of meshes) {
      if (mesh.owned) mesh.geometry.dispose()
      if (mesh.isInstancedMesh) mesh.dispose()
      mesh.customDepthMaterial?.dispose()
      mesh.customDistanceMaterial?.dispose()
      fans.delete(mesh)
      fading.delete(mesh.material)
      if (!mesh.sharedMaterial) materials.add(mesh.material)
    }
    for (const m of materials) m.dispose()
    if (meshes===group.children) group.clear()
    else group.remove(...meshes)
  }
  let last,lastOf
  function insert(group,mesh,meta,owns=false) {
    mesh.owned=owns
    mesh.meta=meta
    mesh.name=meta.name
    mesh.receiveShadow=true
    mesh.onAfterShadow=afterShadow
    mesh.castShadow=meta.kind!=='glass' && meta.kind!=='ground' && !mesh.material.isShade && !(mesh.material.transparent && mesh.material.opacity<.45)
    mesh.material.shadowSide=T.DoubleSide
    mesh.matrixAutoUpdate=false
    mesh.matrixWorldNeedsUpdate=true
    if (meta.side) {
      const center=new T.Box3().setFromObject(mesh).getCenter(new V())
      const [x,z]=meta.side.normal
      mesh.plane=x*center.x+z*center.z
      const across=[center.x-x*.24,center.z-z*.24]
      mesh.neighbor=plan.rooms.find(r=>r.level===meta.level && r.id!==meta.room && !r.open && inside(across,r.poly))?.id
      if (lastOf!==plan) {lastOf=plan;last=outermost(plan)}
      mesh.last=!mesh.neighbor && last(meta.side.room,[x,z],[center.x,center.z])
    }
    group.add(mesh)
  }
  const cream=new T.MeshStandardMaterial({name:'cream',color:0xffeec9,roughness:.9,emissive:0x5c4a30,emissiveIntensity:.5})
  function shell(group=house,source=parts,p=plan,include) {
    clear(group)
    const cache=new Map()
    const exterior=roomLight({},p)
    const preview=group!==house
    for (const {meta,geometry} of batches(source,p,bounce.coordinates(source,preview),!preview && cosy(lookOf(p)))) {
      if(include&&!include(meta)){geometry.dispose();continue}
      bounce.bind(geometry,preview)
      const side=meta.side?.normal
      const material=group===house && cosy(lookOf(p)) && (meta.kind==='slab' || meta.finish==='cut')?cream:lib.finish(meta), key=material.uuid+'|'+meta.room+'|'+side
      const lawn=meta.kind==='floor' && lib.info(meta.finish)?.blades
      if (!cache.has(key)) cache.set(key,lawn?restyle(meadow(material),lookOf(plan)):illuminate(material.clone(),lights.get(meta.room)??exterior,null,side,bounce.surface,false,lookOf(plan)))
      insert(group,new T.Mesh(geometry,cache.get(key)),meta,true)
    }
    if (!preview) {
      clear(walls)
      for (const make of roomBatches(house,lights,fans)) walls.add(make())
    }
  }
  // Blades grow on open floors and on the ground around the house, not under what stands there.
  let plot,grown=''
  function lawns() {
    const key=JSON.stringify([quality.rank,previous,plan.outside,resolved.items.map(i=>i.foot)])
    if (key===grown) return
    grown=key
    clear(garden)
    const feet=resolved.items.filter(i=>{
      const a=assets.get(i.asset)
      return a && ['floor','rug'].includes(a.mount) && !(a.foot && a.category==='plant')
    }).map(i=>i.foot)
    function sow(finish,box,y,room,level,allowed,opts) {
      const f=lib.info(finish)
      const mesh=grow({map:lib.finish({finish,kind:'floor'}).map,size:f.size,high:f.blades*(room?quality.rank?1:.62:1.1)},box,y,(x,z)=>allowed(x,z) && !within(feet,x,z),opts)
      if (mesh) restyle(mesh.material,lookOf(plan))
      if (!mesh) return
      insert(garden,mesh,{name:'lawn-'+(room??'ground'),kind:'lawn',room,level},true)
      mesh.castShadow=false
    }
    const hull=polys=>{
      const p=polys.flat()
      return [Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))]
    }
    const count=[.22,.45,small?.55:1][quality.rank]
    for (const r of plan.rooms) if (!r.void && lib.info(r.floor)?.blades)
      sow(r.floor,hull([r.poly]),plan.levels.find(l=>l.id===r.level)?.y??0,r.id,r.level,(x,z)=>inside([x,z],r.poly),{density:85*count,limit:14000*count,close:quality.rank>0 && !small})
    const outside=plan.outside?.ground, low=Math.min(...plan.levels.map(l=>l.y))
    if (plot && plan.rooms.length && lib.info(outside)?.blades) {
      const {center:c,reach:R}=plot, base=plan.rooms.filter(r=>plan.levels.find(l=>l.id===r.level)?.y===low).map(r=>r.poly)
      const [x0,z0,x1,z1]=hull(base), thin=x=>((Math.sin(x*127.1)*43758.5)%1+1)%1
      sow(outside,[c.x-R,c.z-R,c.x+R,c.z+R],bounds.min.y+.004,null,null,(x,z)=>{
        const d=Math.hypot(x-c.x,z-c.z)/R
        return d<.70+.30*thin(x+z*3.7) && !within(base,x,z) && !(x>x0-.16 && x<x1+.16 && z>z0-.16 && z<z1+.16 && base.length===1)
      },{density:small?70*count:120*count,limit:small?17000*count:26000*count,close:false})
    }
  }
  // The house and what grows around it
  function grove() {
    const box=terrain.clone()
    for (const i of resolved.items) if (i.box && items.get(i.id)?.room==='outside') box.union(new T.Box3(new V(...i.box.min),new V(...i.box.max)).expandByVector(new V(1,0,1).multiplyScalar((assets.get(i.asset)?.size[0]??0)/2)))
    return box
  }
  function metaFor(item,asset) {
    const meta={name:item.id,rug:asset?.mount==='rug',kind:'item',ids:[item.id],level:rooms.get(item.room)?.level,room:item.room}
    if (asset?.mount==='wall') meta.side={room:item.room,normal:[Math.sin(item.yaw*rad),Math.cos(item.yaw*rad)]}
    return meta
  }
  // Keep the unchanged meshes and GPU buffers when a single GLB arrives.
  const existing=new Map()
  let jobs,shadowPending=false
  function arrange() {
    // Adjacent probe rows let identical shades use gl_InstanceID.
    bounce.arrange([...objects.children].sort((a,b)=>(a.lampKey??'').localeCompare(b.lampKey??'')))
    clear(furnishings)
    jobs=null
  }
  function prepare() {
    if (draft || lib.busy || fading.size) return
    if (shadowPending) {renderer.shadowMap.needsUpdate=true;shadowPending=false}
    jobs??=roomBatches(objects,lights,fans)
    const start=performance.now()
    while (jobs.length && performance.now()-start<5) furnishings.add(jobs.shift()())
  }
  let near=new Set()
  function detail(cam) {
    checkDetail=false
    const next=new Set()
    if (!light_ && quality.rank===2 && !bake) {
      const frustum=new T.Frustum().setFromProjectionMatrix(new M().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
      for (const o of objects.children) if (o.layers.isEnabled(0)) for (const id of o.meta.ids) {
        if (next.has(id)) continue
        const i=items.get(id), a=assets.get(i.asset)
        if (!a.glb_small) continue
        const size=Math.hypot(...a.size), at=new V(...i.at)
        const distance=cam.isOrthographicCamera?(cam.top-cam.bottom)/cam.zoom:cam.position.distanceTo(at)
        if (distance<Math.max(2.4,2*size)*(near.has(id)?1.3:1) && frustum.intersectsSphere(new T.Sphere(at,size))) next.add(id)
      }
    }
    if (next.size===near.size && [...next].every(id=>near.has(id))) return
    const dropping=[...near].some(id=>!next.has(id))
    near=next
    furniture()
    arrange()
    if (dropping) renderer.shadowMap.needsUpdate=true
    cut()
  }
  // Until a model has come, its place is held in its own colour
  const stands=new Map()
  function standIn(asset) {
    if (!stands.has(asset.id)) stands.set(asset.id,Object.assign(proxy.clone(),{color:new T.Color(asset.mean??0xc9b8a4)}))
    return stands.get(asset.id)
  }
  function furniture() {
    const batches=new Map()
    const detail=new Set()
    for (const r of resolved.items) {
      const item=items.get(r.id), asset=assets.get(item.asset)
      if (!asset) continue
      const soft=cosy(lookOf(plan,item)) && asset.glb_soft
      let entry=lib.load(asset,false,soft)
      if (!soft && near.has(r.id) && quality.rank===2) {
        detail.add(asset.id)
        const full=lib.load(asset,true)
        if (full.parts) entry=full
      }
      const key=JSON.stringify([item.asset,item.room,item.tint,item.warm,item.on_state,lookOf(plan,item),item.layer,entry.detail,!!soft,asset.lamp || asset.mount==='wall' || /fan|风扇|吊扇/i.test(asset.id+asset.en+asset.zh)?item.id:null])
      if (!batches.has(key)) batches.set(key,{asset,item,entry,instances:[]})
      batches.get(key).instances.push(r)
    }
    for (const [key,old] of existing) if (!batches.has(key)) {
      clear(objects,old.meshes)
      existing.delete(key)
    }
    for (const [key,{asset,item,entry,instances}] of batches) {
      const old=existing.get(key)
      const pose=JSON.stringify(instances.map(r=>[r.id,r.matrix]))
      if (old && old.pose===pose && old.parts===entry.parts && old.lights===lights) continue
      if (old) clear(objects,old.meshes)
      const meshes=[]
      existing.set(key,{pose,parts:entry.parts,lights,meshes})
      const meta=metaFor(item,asset)
      meta.ids=instances.map(r=>r.id)
      const probe=bounce.probe(meta.ids)
      for (const part of entry.parts??[{geometry:cube,material:standIn(asset),matrix:footprint(asset)}]) {
        const material=part.painted?restyle(painted(part.material.map),lookOf(plan,item)):illuminate(appearance(part.material,asset,item),lights.get(item.room),null,null,probe,!!part.geometry.getAttribute('_ao'),lookOf(plan,item))
        if (quality.rank && !part.painted && !reduce.matches && !material.transparent && performance.now()-entry.loaded<210) {
          fading.set(material,{start:entry.loaded,opacity:material.opacity})
          material.transparent=true
        }
        const multi=instances.length>1
        const mesh=multi?new T.InstancedMesh(part.geometry,material,instances.length):new T.Mesh(part.geometry,material)
        mesh.probe=probe
        mesh.look=lookOf(plan,item)
        if (asset.lamp) mesh.lampKey=JSON.stringify([asset.id,item.room,item.layer,item.on_state,item.tint,item.warm,lookOf(plan,item)])
        instances.forEach((r,i)=>{
          const matrix=new M().fromArray(r.matrix).multiply(part.matrix)
          if (multi) mesh.setMatrixAt(i,matrix)
          else mesh.matrix.copy(matrix)
        })
        insert(objects,mesh,meta)
        if (part.painted) {
          mesh.painted=true
          mesh.castShadow=true
          mesh.customDepthMaterial=shade(part.material.map)
          mesh.customDistanceMaterial=shade(part.material.map,T.MeshDistanceMaterial,{})
        }
        meshes.push(mesh)
        const spin=!multi && rotor(part,asset,item)
        if (spin) fans.set(mesh,{...spin,base:mesh.matrix.clone()})
      }
    }
    lib.retain(new Set([...plan.items.map(i=>i.asset),carried,...kept]),detail)
  }
  function baked() {
    clear(traced)
    bake.mix(renderer,items)
    bake.scene.traverse(o=>{
      if (!o.isMesh) return
      let meta,item
      for (let node=o;node && !meta && !item;node=node.parent) {
        const name=node.userData.name??node.name
        meta=nodes.get(name)
        item=items.get(name)
      }
      const asset=assets.get(item?.asset)
      meta??=item?metaFor(item,asset):{name:o.name}
      if (meta.kind==='ground') return
      const src=meta.kind==='glass'?lib.finish(meta):o.material
      const material=illuminate(appearance(src,asset,item),null,o.geometry.attributes.uv1?bake.chart:null)
      const mesh=new T.Mesh(o.geometry,material)
      mesh.matrix.copy(o.matrixWorld)
      insert(traced,mesh,meta)
      const spin=rotor({node:o.name,material:src,geometry:o.geometry},asset,item)
      if (spin) fans.set(mesh,{...spin,base:mesh.matrix.clone()})
    })
  }
  let shadowKey=''
  function refresh() {
    const loaded=changed
    changed=false
    furniture()
    arrange()
    lawns()
    if (bake) baked()
    const key=JSON.stringify([previous,plan.light,resolved.items.map(i=>[i.asset,i.matrix]),
      resolved.lamps.filter(l=>l.on).map(l=>l.at),bake?.data.id])
    if (loaded) shadowPending=true
    relight(plan,key!==shadowKey)
    shadowKey=key
  }
  // The hour outside the window of whoever looks on, instead of the one kept with the house
  let clock=null
  function relight(p=plan,dirty=true) {
    if (clock!==null) p={...p,light:{...p.light,hour:clock}}
    day=light(p,grove(),lights,resolved,bake)
    if (dirty) renderer.shadowMap.needsUpdate=true
  }
  function unbake(stale=false) {
    if (!bake) return
    clear(traced)
    split=0
    bake.dispose()
    bake=null
    if (stale) ui.notice('方案已更改，已切换到实时光照','Plan changed. Using live light.')
    ui.bake(null)
  }
  function apply(next) {
    const before=plan,keepCamera=!!draft || locked
    resetPreview()
    const layout=JSON.stringify([next.rooms,next.levels,next.wall,next.stairs,next.openings,next.outside,next.trim,next.roof,next.render])
    const contents=JSON.stringify(next.items)
    const rebuild=previous!==layout
    if (bake && core.hash(next)!==bake.data.plan_hash) {
      unbake(true)
      previous=''
    }
    plan=structuredClone(next)
    items=new Map(plan.items.map(i=>[i.id,i]))
    if (previous!==layout) {
      bounds=boundsOf(plan)
      rooms=new Map(plan.rooms.map(r=>[r.id,r]))
      lights=new Map(plan.rooms.map(r=>[r.id,roomLight(r,plan)]))
      // A double height is one space, lit as one
      for (const [id,below] of spaces(plan)) lights.set(id,lights.get(below))
      lights.set('outside',roomLight({open:true},plan))
      parts=core.shell(plan,finishes,{square:cosy(lookOf(plan))})
      nodes.clear()
      terrain=bounds.clone()
      for (const p of parts) {
        nodes.set(p.name,{...p,leaf:leafAt(p,plan)})
        if (p.kind==='roof') terrain.union(new T.Box3().setFromArray(p.positions))
      }
      plot=ground.rebuild(plan,bounds,parts.find(p=>p.kind==='ground'))
      shell()
      lib.retain(new Set([...plan.items.map(i=>i.asset),carried]),new Set(),new Set(parts.map(p=>p.kind==='glass'?'@glass':p.finish??p.kind)))
    }
    const moved=previous!==layout || contents!==previousItems
    previous=layout
    if (moved) {
      checkDetail=true
      near.clear()
      resolved=core.resolve(plan,catalogue)
      refresh()
    } else relight(plan,JSON.stringify(before?.light)!==JSON.stringify(next.light))
    bounce.change(plan,parts,resolved,light.state)
    const structure=p=>JSON.stringify(p?.rooms.map(r=>[r.id,r.level,r.poly]))
    const replaced=!before || structure(before)!==structure(plan)
    if (!keepCamera && (replaced || rebuild && (camera.shot.view==='exterior' || !bounds.equals(boundsOf(before))))) {
      const drawing=ui.addingRoom?.()
      const view=!plan.rooms.length || drawing?'top':camera.shot.view==='exterior'?'exterior':'dollhouse'
      look({view,level:drawing?camera.shot.level:undefined},true)
    } else if (walk.active && (rebuild || contents!==previousItems)) walk.rebuild(plan,catalogue)
    previousItems=contents
    trace(plan,camera.shot.level,resolved)
    select(selection)
    ui.plan(plan)
    request()
  }
  function look(opts,now=false) {
    checkDetail=true
    if (opts.view==='walk') walk.enter(plan,catalogue,opts)
    else walk.exit()
    camera.look(plan,opts,now || document.hidden,terrain)
    trace(plan,camera.shot.level,resolved)
    if (walk.active) walk.pose()
    projectAgain=true
    ui.camera(camera.shot)
    request()
  }
  function follow(dt) {
    const at=followed && !walk.active && people.where(followed)
    if (!at) return false
    const level=plan.levels.length>1?at.level:undefined
    if (camera.shot.level!==level) {camera.shot.level=level;projectAgain=true}
    const going=camera.follow(new V(at.at[0],at.at[1]+.55,at.at[2]),Math.max(dt,.001),fresh,lift)
    fresh=false
    if (going) checkDetail=projectAgain=true
    return going
  }
  function cut() {
    const {view,level}=camera.shot, eye=camera.camera.position
    const flat=view==='top', focus=rooms.get(view)
    const outside=view==='exterior'
    const autoLevel=!outside && !level && plan.levels.length>1 && eye.clone().sub(camera.controls.target).normalize().y>.81
    const floor=level || (autoLevel?plan.levels[0].id:null)
    const direction=new T.Vector2(eye.x-camera.controls.target.x,eye.z-camera.controls.target.z).normalize()
    const interior=outside || walk.active || typeof view==='object' && plan.rooms.find(r=> {
      const l=plan.levels.find(l=>l.id===r.level)
      return l && eye.y>=l.y && eye.y<l.y+l.height && inside([eye.x,eye.z],r.poly)
    })
    const turned=new Map([...swings.values()].flatMap(s=>s.twins.map(t=>[t.from,t.twin])))
    for (const group of [house,objects,traced,garden,temporary]) for (const o of group.children) {
      const m=o.meta
let hide=m.kind==='roof'?!outside || wallMode==='lines':m.kind==='ceiling' && (!interior || wallMode==='lines')
      // Living there: nothing stands between the eye and those who live there. The outermost walls behind them stay.
      const behind=m.side && o.last && eye.x*m.side.normal[0]+eye.z*m.side.normal[1]-o.plane>=-.06
      if (wallMode==='lines' && !walk.active && !behind && (m.side || ['wall','window','door','glass','beam','trim','arch','case'].includes(m.kind)) && m.kind!=='rail') hide=true
      if (walk.active && m.leaf && Math.hypot(eye.x-m.leaf[0],eye.z-m.leaf[1])<1.45+m.leaf[2]) hide=true
      if (m.kind!=='ground') {
        if (!walk.active && !outside && floor && m.level && m.level!==floor) hide=true
        if (focus && m.room!==focus.id && (m.kind==='item' || o.neighbor!==focus.id)) hide=true
      }
      if (!interior && wallMode==='down' && (m.side || ['wall','window','door','glass'].includes(m.kind)) && !['item','rail'].includes(m.kind)) hide=true
      if ((wallMode==='cut' || wallMode==='open') && m.side && !flat && !interior && m.kind!=='rail') {
        const [x,z]=m.side.normal
        let facing=eye.x*x+eye.z*z-o.plane
        if (o.neighbor===focus?.id && focus) facing=-facing
        // Open: only the outermost walls before the eye are gone. Those between rooms stay, from wherever one looks.
        if (wallMode==='open' && o.neighbor && !focus) {}
        else if (o.neighbor && !focus) {
          // Keep the cross walls that separate the rooms in silhouette.
          // A glazed partition can be seen through, so it stays.
          if (Math.abs(direction.x*x+direction.y*z)>.78 && !m.sheer) hide=true
          if (m.kind==='item' && facing<-.06) hide=true
        } else if (facing<-.06) hide=true
      }
      const twin=turned.get(o)
      if (twin) {twin.visible=!hide;hide=true}
      o.layers.set(hide?1:0)
    }
    if (wallMode==='lines' && lined!==plan) {
      lines?.children.forEach(o=>o.geometry.dispose())
      lines?.removeFromParent()
      lined=plan
      guides.add(lines=wallLines(plan))
    }
    if (lines) {
      lines.visible=wallMode==='lines' && !walk.active
      for (const o of lines.children) o.visible=!floor || o.level===floor
    }
    grid.visible=!plan.rooms.length || (flat && ui.drawing())
    grid.position.y=(plan.levels.find(l=>l.id===level)?.y??0)+.004
  }
  function mode(useBake) {
    house.visible=objects.visible=walls.visible=furnishings.visible=!useBake
    traced.visible=!!useBake
  }
  function render(hq,photo=false,keep=false) {
    const start=performance.now()
    if (!photo) resolution(hq)
    renderer.info?.reset()
    shadowCalls=shadowTriangles=0
    const cam=camera.camera
    depthRange(cam,grove())
    ground.camera(cam,day)
    const curve=cosy(lookOf(plan))?T.NeutralToneMapping:T.ACESFilmicToneMapping
    renderer.toneMapping=curve
    clean.value=+(curve===T.NeutralToneMapping)
    shown.neutral.value=clean.value
    shown.exposure.value=renderer.toneMappingExposure
    cut()
    if (checkDetail && hq && !draft && !photo) detail(cam)
    prepare()
    const restore=[]
    for (const group of [walls,furnishings]) for (const o of group.children) o.sync(draft?.moved,restore)
    const compare=bake && !draft && !photo && split>0
    if (compare) {
      light(plan,grove(),lights,resolved,null)
      mode(false)
      draw(scene,cam,0)
      light(plan,grove(),lights,resolved,bake)
      const x=Math.round(canvas.clientWidth*split)
      renderer.setScissor(x,0,canvas.clientWidth-x,canvas.clientHeight)
      renderer.setScissorTest(true)
    }
    mode(!draft && bake)
    draw(scene,cam,hq && (quality.rank || photo) && !compare && !draft?(bake?-1:keep?.5:1):0,!bake && drawn(plan))
    if (compare) renderer.setScissorTest(false)
    for (const o of restore) o.layers.set(0)
    frameMs=performance.now()-start
  }
  async function showBake(input) {
    const token=++epoch
    if (!input) {
      loading=null
      unbake()
      refresh()
      request()
      return
    }
    const task=(async()=>{
      const data=await readBake(input.bake??input)
      if (token!==epoch) return
      const result=data.plan_hash===core.hash(plan)?await fetchBake(data):null
      if (token!==epoch) {result?.dispose();return}
      if (!result || data.plan_hash!==core.hash(plan)) {
        result?.dispose()
        await showBake(null)
        ui.notice('方案与烘焙不符，已切换到实时光照','Bake is for a different plan. Using live light.')
        return false
      }
      unbake()
      bake=result
      refresh()
      ui.bake(result.data)
      request()
      return true
    })()
    loading=task
    try {return await task} finally {if (loading===task) loading=null}
  }
  async function ready() {
    if (loading) await loading
    await lib.ready()
    await bounce.ready()
    bounce.finish()
    if (changed) refresh()
    for (const r of resolved.items) {
      const a=assets.get(items.get(r.id).asset)
      if (a && lib.load(a).error) throw Error('GLB · '+a.id)
    }
  }
  async function screenshot({width=1600,height=1000}={}) {
    await ready()
    const w=Math.round(width),h=Math.round(height)
    if (!(w>0 && h>0 && w<=renderer.capabilities.maxTextureSize && h<=renderer.capabilities.maxTextureSize)) throw Error('Invalid image size')
    camera.step(true)
    motion(performance.now(),true)
    guides.visible=false
    try {
      // Taken at twice the size and brought down, if the card can
      const k=globalThis.document?.createElement && Math.max(w,h)*2<=Math.min(4096,renderer.capabilities.maxTextureSize)?2:1
      renderer.setDrawingBufferSize(w*k,h*k,1)
      camera.resize(w/h,true,1)
      render(true,true)
      const paper=k>1 && Object.assign(document.createElement('canvas'),{width:w,height:h}),pen=paper && paper.getContext('2d')
      if (!pen) return canvas.toDataURL('image/png')
      pen.imageSmoothingQuality='high'
      pen.drawImage(canvas,0,0,w,h)
      return paper.toDataURL('image/png')
    } finally {
      guides.visible=true
      if (!quality.rank) draw.release()
      resize()
      render(true)
    }
  }
  async function exportGLB() {
    await ready()
    return exportHouse(parts,resolved,items,assets,lib,attribution(plan,assets,finishes))
  }
  function project([x,y,z]){
    const v=new V(x,y,z).project(camera.camera)
    return [(v.x+1)*canvas.clientWidth/2,(1-v.y)*canvas.clientHeight/2]
  }
  // How far from the eye
  const distance=([x,y,z])=>camera.camera.position.distanceTo(new V(x,y,z))
  function resetPreview(continuing=false){
    if(!draft) return
    for(const undo of draft.restore) undo()
    clear(temporary)
    draft=null
    if(!continuing) {
      bounce.hold(false)
      if(deferredQuality) configure()
      request()
    }
    line.color.setHex(0xbd522d)
    select(selection)
  }
  function previewPlan(next,opts={}){
    resetPreview(!!next)
    if(!next) return
    const restore=[]
    bounce.hold(true)
    draft={next,opts,restore}
    draft.moved=posePreview({items,rooms,objects,house,garden,fans},next,opts,restore)
    if(!opts.room && (opts.level || !opts.item && (next.rooms!==plan.rooms || next.openings!==plan.openings))){
      // Only cuts and resizing need new geometry. Keep the original buffers for cancel.
      const same=m=>(!opts.level || m.level===opts.level)&&!['ground','roof'].includes(m.kind)
      const subset={...next,rooms:next.rooms.filter(r=>!opts.level||r.level===opts.level),roof:{kind:'none'},items:[]}
      subset.openings=next.openings.filter(o=>subset.rooms.some(r=>r.id===o.room))
      shell(temporary,core.shell(subset,finishes,{square:cosy(lookOf(plan))}),subset,same)
      for(const o of house.children) if(same(o.meta)){
        o.visible=false
        restore.push(()=>o.visible=true)
      }
    }
    if(opts.item){
      const i=next.items.find(i=>i.id===opts.item),a=assets.get(i?.asset)
      if(a){
        mark.visible=true
        mark.matrix.makeRotationY(i.yaw*rad).setPosition(...i.at).multiply(footprint(a))
        mark.matrixWorldNeedsUpdate=true
      }
    }
    if(opts.invalid) line.color.setHex(0xef1324)
    request()
  }
  function point(e,y,wallsOnly=false) {
    const r=canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera.camera)
    if (y!=null) {
      const p=ray.ray.intersectPlane(new T.Plane(new V(0,1,0),-y),new V())
      return p && [p.x,p.z]
    }
    const hit=ray.intersectObjects(wallsOnly?[house,temporary]:bake && !draft?[traced]:[house,objects,temporary],true).find(h=>h.object.visible)
    if (!hit) return null
    const meta=hit.object.meta
    return {id:meta.ids?.[hit.instanceId??0],meta,at:hit.point}
  }
  const wire=new T.EdgesGeometry(cube)
  const line=new T.LineBasicMaterial({color:0xbd522d,depthTest:false,transparent:true,opacity:.86})
  const mark=new T.LineSegments(wire,line)
  mark.renderOrder=10
  mark.matrixAutoUpdate=false
  guides.add(mark)
  mark.visible=false
  function select(id) {
    selection=id
    const r=resolved?.items.find(r=>r.id===id), a=assets.get(items?.get(id)?.asset)
    mark.visible=!!(r && a)
    if (mark.visible) {
      mark.matrix.fromArray(r.matrix).multiply(footprint(a))
      mark.matrixWorldNeedsUpdate=true
    }
    request()
  }
  const tint=new T.MeshBasicMaterial({color:0xbf602f,opacity:.3,transparent:true,depthWrite:false,depthTest:false})
  const unseen=new T.MeshBasicMaterial({visible:false})
  const refused=new T.MeshBasicMaterial({color:0xef1324,opacity:.4,transparent:true,depthWrite:false,depthTest:false})
  // The thing itself is in the hand. Until its model has come, its box.
  let held
  function hand(asset) {
    carried=asset?.id
    if (held?.asset===asset?.id) return
    if (held) {preview.remove(held);held.traverse(o=>o.material?.dispose());held=null}
    if (!asset) return
    const parts=lib.load(asset).parts
    if (!parts) return
    held=new T.Group()
    held.asset=asset.id
    held.matrixAutoUpdate=false
    for (const part of parts) {
      const material=appearance(part.material,asset,{})
      Object.assign(material,{transparent:true,opacity:.86*material.opacity})
      const mesh=new T.Mesh(part.geometry,material)
      mesh.matrixAutoUpdate=false
      mesh.matrix.copy(part.matrix)
      held.add(mesh)
    }
    preview.add(held)
  }
  function ghost(at,size,yaw=0,mount,blocked,asset) {
    if (!preview) {
      preview=new T.Mesh(cube,tint)
      preview.matrixAutoUpdate=false
      preview.renderOrder=9
      preview.add(new T.LineSegments(wire,line))
      guides.add(preview)
    }
    preview.visible=!!at
    hand(at && asset)
    preview.material=blocked?refused:held?unseen:tint
    if (held) held.matrix.copy(footprint({size,mount})).invert()
    if (at) {
      preview.matrix.makeRotationY(yaw*rad).setPosition(...at).multiply(footprint({size,mount}))
      preview.matrixWorldNeedsUpdate=true
    }
    request()
  }
  function hour(h) {
    if (h===clock) return
    clock=h
    if (!plan) return
    relight(plan)
    bounce.relight(light.state)
    request()
  }
  function previewLight(k,v) {
    changing=true
    relight({...plan,light:{...plan.light,[k]:v}})
    bounce.relight(light.state)
    request()
  }
  const proposals=new T.Group()
  guides.add(proposals)
  function proposal(list=[]) {
    proposals.clear()
    for (const i of list) {
      const a=assets.get(i.asset)
      if (!a || !i.at) continue
      const box=new T.Mesh(cube,tint)
      box.matrixAutoUpdate=false
      box.matrix.makeRotationY(i.yaw*rad).setPosition(...i.at).multiply(footprint(a))
      box.add(new T.LineSegments(wire,line))
      proposals.add(box)
    }
    request()
  }
  function previewLamp(id,changes) {
    Object.assign(items.get(id)??{},changes)
    relight(plan,false)
    bounce.relight(light.state)
    request()
  }
  return {people,stats,previewLamp,preview:previewPlan,project,distance,overlay(cb){overlay=cb},lock(value){locked=value},hour,previewLight,proposal,compare(value){if (!split && value) renderer.shadowMap.needsUpdate=true;split=value;request()},walk,apply,look,screenshot,exportGLB,showBake,onEdit(cb){edits=cb},edit:(...args)=>edits(...args),
    quality:quality.choose,point,ghost,select,request,rehearsal:round,wallMode(mode){wallMode=mode;request()},get walls(){return wallMode},
    // Someone who lives here stays in the middle of the picture. null: let go.
    follow(id){followed=id;fresh=!!id;camera.controls.enablePan=!id;request()},get following(){return followed},lift(v){lift=v;request()},controls:camera.controls,get shot(){return camera.shot}}
}
