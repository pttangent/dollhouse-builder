import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as core from '../../web/core/index.js'
import {start} from '../../web/agent.js'
import {rectangle} from '../../web/view/geometry.js'

registerHooks({resolve(id,context,next) {
  if (id==='three') return {url:new URL('renderer.mjs',import.meta.url).href,shortCircuit:true}
  if (id.startsWith('three/addons/')) return {url:new URL('../../web/vendor/jsm/'+id.slice(13),import.meta.url).href,shortCircuit:true}
  return next(id,context)
}})
globalThis.document={baseURI:'https://example.invalid/site/',documentElement:{dataset:{}},addEventListener(){},removeEventListener(){}}
globalThis.devicePixelRatio=1
globalThis.matchMedia=()=>({matches:false})
globalThis.requestAnimationFrame=()=>0
globalThis.ResizeObserver=class {observe(){}}
const T=await import('three')
const {createView}=await import('../../web/view/scene.js')
const {models}=await import('../../web/view/materials.js')
const {roomLight}=await import('../../web/view/light.js')
const canvas={clientWidth:1280,clientHeight:800,ownerDocument:document,style:{},addEventListener(){},removeEventListener(){},
  toDataURL(){return 'data:image/png,'+this.width+'x'+this.height}}
const notices=[]
const ui={plan(){},camera(){},drawing(){return false},notice(...args){notices.push(args)},bake(){}}
const catalogue={items:[{id:'lamp',glb:'lamp.glb',size:[.3,1,.3],mount:'floor',lamp:{at:[[0,.9,0]],color:'#ffe2ac',lumens:360,glow:['bulb']}}]}
const finishes={finishes:[]}
const plan=core.normalize({light:{lamps:'manual'},rooms:[{id:'g1',poly:rectangle([0,0],[6,4])},{id:'u1',level:'u',poly:rectangle([0,0],[6,4])}],
  levels:[{id:'g'},{id:'u',y:2.86}],openings:[{room:'g1',edge:3,kind:'window',at:2}],
  items:[{id:'l1',asset:'lamp',at:[2,0,1]},{id:'l2',asset:'lamp',at:[4,0,1]}]})
let loads=0
models.loadAsync=async()=>{
  loads++
  await new Promise(resolve=>setTimeout(resolve,15))
  const scene=new T.Group()
  const bulb=new T.Mesh(new T.SphereGeometry(.1),new T.MeshStandardMaterial({name:'bulb'}))
  bulb.position.y=.9
  scene.add(bulb)
  return {scene}
}

test('agent to view with no animation callbacks, cached GLBs and fitted cutaways',async()=>{
  const view=createView(canvas,core,catalogue,finishes,ui)
  const h=await start(view,{catalogue,finishes,plan})
  assert.equal(document.documentElement.dataset.ready,'true')
  assert.equal((await h.look({view:'front'})).ok,true)
  const shot=await h.screenshot({width:1367,height:878})
  assert.equal(shot.url,'data:image/png,1367x878',shot.error)
  assert.equal(loads,1)
  const frame=renderer.frames.find(f=>f.width===1367)
  assert.ok(frame.shadow)
  const [shell,items]=frame.scene.children
  // Each lamp has a shade of its own, so that one can be put out alone
  assert.equal(items.children.length,2)
  assert.equal(items.children[0].material.emissiveIntensity,3.2)
  assert.ok(shell.children.filter(m=>m.meta.kind==='ceiling').every(m=>m.layers.mask===2 && m.castShadow))
  assert.ok(shell.children.some(m=>m.meta.kind==='wall' && m.meta.side.normal[1]===-1 && m.layers.mask===2))
  const sun=frame.scene.children.find(o=>o.isDirectionalLight)
  assert.ok(sun.shadow.camera.layers.isEnabled(1))
  assert.equal(canvas.width,1280)
  await h.look({view:'top',level:'g'})
  await h.screenshot()
  assert.ok(shell.children.every(m=>m.meta.level!=='u'||m.layers.mask===2))
  assert.ok(shell.children.some(m=>m.meta.kind==='wall' && m.meta.side.normal[1]===-1 && m.layers.mask===1))
  await h.switch('l1',false)
  await h.screenshot()
  assert.equal(items.children.length,2)
  assert.equal(items.children.find(o=>o.meta.ids.includes('l1')).material.emissiveIntensity,0)
  assert.equal(loads,1)
  const shader={fragmentShader:T.ShaderLib.standard.fragmentShader,vertexShader:T.ShaderLib.standard.vertexShader,uniforms:{}}
  items.children[0].material.onBeforeCompile(shader)
  assert.ok(shader.fragmentShader.includes('portal.xyz'))
  assert.ok(roomLight(plan.rooms[0],plan).portal.value.w>0)
  assert.ok((await h.look({view:{eye:[1,1,1],at:[2,1,2],fov:50}})).ok)
  await h.screenshot()
  assert.ok(shell.children.filter(m=>m.meta.kind==='ceiling').every(m=>m.layers.mask===1))
})

test('baked maps use uv1, lamp groups switch without dropping the bake, stale plans revert',async()=>{
  const original=models.loadAsync
  const pictures=T.TextureLoader.prototype.loadAsync
  const fetch=globalThis.fetch
  const shell=core.shell(plan,finishes)
  const meta={id:'test',mesh:'house.glb',day:'day.webp',lamps:[{file:'lamp.webp',items:['l1','l2']}],
    encode:{range:16,power:4},sun:{dir:[-1,.5,.3],color:[1,.9,.8],strength:2},plan_hash:core.hash(plan)}
  globalThis.fetch=async()=>({ok:true,json:async()=>meta})
  T.TextureLoader.prototype.loadAsync=async()=>new T.Texture({width:4,height:4})
  models.loadAsync=async url=>{
    if (!url.endsWith('house.glb')) return original(url)
    const scene=new T.Group(), box=new T.BoxGeometry()
    box.setAttribute('uv1',box.attributes.uv.clone())
    const part=new T.Mesh(box,new T.MeshStandardMaterial())
    part.name=shell.find(p=>p.kind==='floor').name
    scene.add(part)
    return {scene}
  }
  try {
    let active
    const view=createView(canvas,core,catalogue,finishes,{...ui,bake:b=>active=b?.id})
    const h=await start(view,{catalogue,finishes,plan})
    const response=await h.show_bake('test')
    assert.ok(response.ok,response.error)
    assert.equal(active,'test')
    await h.screenshot()
    const material=renderer.frames.findLast(f=>f.scene.isScene).scene.children[3].children[0].material
    assert.equal(material.lightMap.channel,1)
    assert.equal(material.lightMapIntensity,Math.PI)
    const shader={fragmentShader:T.ShaderLib.standard.fragmentShader,vertexShader:T.ShaderLib.standard.vertexShader,uniforms:{}}
    material.onBeforeCompile(shader)
    assert.ok(shader.fragmentShader.includes('irradiance = lightMapIrradiance'))
    await h.switch('l1',false)
    assert.equal(active,'test')
    assert.equal(renderer.frames.findLast(f=>f.scene.material?.uniforms?.gain).scene.material.uniforms.gain.value,8)
    await h.light({hour:17})
    assert.equal(active,undefined)
    assert.ok(notices.length>0)
    assert.equal((await h.show_bake('test')).ok,false)
  } finally {
    models.loadAsync=original
    T.TextureLoader.prototype.loadAsync=pictures
    globalThis.fetch=fetch
  }
})

test('binary export keeps hidden geometry and individual instance names',async()=>{
  globalThis.FileReader=class {
    async readAsArrayBuffer(blob) {this.result=await blob.arrayBuffer();this.onloadend()}
  }
  const view=createView(canvas,core,catalogue,finishes,ui)
  view.apply(plan)
  view.look({view:'top',level:'g'})
  const bytes=await view.exportGLB()
  const header=new DataView(bytes)
  assert.equal(header.getUint32(0,true),0x46546c67)
  const gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,header.getUint32(12,true))))
  assert.equal(gltf.extensions.KHR_lights_punctual.lights.length,2)
  assert.ok(!gltf.nodes.some(n=>n.name?.includes('ground')))
  assert.ok(gltf.nodes.some(n=>n.name==='l1'))
  assert.ok(gltf.nodes.some(n=>n.name==='l2'))
  assert.ok(gltf.nodes.some(n=>n.name?.includes('ceiling')))
})

test('front, dollhouse and room framing fit phone and landscape crops',async()=>{
  const {rig,boundsOf}=await import('../../web/view/camera.js')
  const camera=rig(canvas,()=>{})
  for (const aspect of [375/760,1.6,2.3]) for (const view of ['dollhouse','front','top','g1']) {
    camera.resize(aspect,true,.8)
    camera.look(plan,{view},true)
    const {min,max}=boundsOf(plan,view==='g1'?view:null,camera.shot.level)
    for (const x of [min.x,max.x]) for (const y of [min.y,max.y]) for (const z of [min.z,max.z]) {
      const p=new T.Vector3(x,y,z).project(camera.camera)
      assert.ok(Math.abs(p.x)<.93 && Math.abs(p.y)<.79 && Math.abs(p.z)<1,view+' '+p.toArray())
    }
  }
})

test('an edit from the UI and one from the agent share history',async()=>{
  const view=createView(canvas,core,catalogue,finishes,ui)
  const single={...plan,levels:[plan.levels[0]],rooms:[plan.rooms[0]]}
  const h=await start(view,{catalogue,finishes,plan:single})
  const result=await view.edit('add',{asset:'lamp',at:[1,0,1],room:'g1'})
  assert.ok(result.ok,result.error)
  assert.equal((await h.get()).plan.items.length,3)
  await h.undo()
  assert.equal((await h.get()).plan.items.length,2)
  await view.edit('redo')
  assert.equal((await h.get()).plan.items.length,3)
})

test('lamps follow the clock until a hand is on a switch',async()=>{
  const noon=core.normalize({...plan,light:{...plan.light,hour:12,lamps:'auto'}})
  const h=await start({apply(){},ready(){},busy(){}},{catalogue,finishes,plan:noon})
  assert.equal((await h.switch('l1')).ok,true)
  const got=await h.get(),after=got.plan??got.data??got
  assert.equal(after.light.lamps,'manual')
  assert.deepEqual(after.items.map(i=>i.on_state),[true,false])
  assert.equal((await h.light({lamps:'auto'})).ok,true)
  assert.equal((await h.light({lamps:'sometimes'})).ok,false)
})

test('a carried pinch holds the same floor point under the two fingers in both cameras',async t=>{
  const {contacts}=await import('../../web/view/build/contacts.js')
  const listeners={},stage={addEventListener(k,f){listeners[k]=f}}
  const screen={...canvas,clientWidth:390,clientHeight:600,setPointerCapture(){},closest:()=>true,
    getBoundingClientRect:()=>({x:0,y:0,left:0,top:0,width:390,height:600})}
  const view=createView(screen,core,catalogue,finishes,ui)
  const h=await start(view,{catalogue,finishes,plan})
  const before=globalThis.addEventListener
  t.after(()=>{globalThis.addEventListener=before})
  globalThis.addEventListener=stage.addEventListener
  contacts({view,$:s=>s==='#stage'?stage:screen},{held:()=>true,level:()=>plan.levels[0],refresh(){}})
  const event=(id,x,y=300)=>({pointerType:'touch',pointerId:id,target:screen,clientX:x,clientY:y,stopPropagation(){}})
  for(const mode of ['top','dollhouse']){
    view.look({view:mode,level:'g'},true)
    await h.screenshot()
    view.controls.enabled=false
    const anchor=view.point(event(0,195),0)
    listeners.pointerdown(event(1,135))
    listeners.pointerdown(event(2,255))
    listeners.pointermove(event(2,295,320))
    const after=view.point(event(0,215,310),0)
    assert.ok(Math.hypot(...anchor.map((v,k)=>v-after[k]))<.01,mode+' '+anchor+' / '+after)
    listeners.pointerup(event(2,295,320))
    listeners.pointerup(event(1,135))
    view.controls.enabled=true
  }
})
