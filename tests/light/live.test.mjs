import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {Worker as Thread} from 'node:worker_threads'
import {hooked} from './hooks.mjs'
import {fixture,scenes} from './scenes.mjs'
import * as testAssets from './scenes.mjs'
import {surfacePoints} from './surfaces.mjs'
import {reference} from './truth.mjs'
import {resolve,shell} from '../../web/core/index.js'
import {lampsAt} from '../../web/core/design/daylight.js'
import {prepare,relight,update} from '../../web/core/light/index.js'

const web=new URL('../../web/',import.meta.url)
globalThis.document={baseURI:web.href}
registerHooks({
  resolve(name,context,next) {
    if(name==='three') return next(new URL('vendor/three.module.js',web).href,context)
    if(name.startsWith('three/addons/')) return next(new URL(name.replace('three/addons/','vendor/jsm/'),web).href,context)
    return next(name,context)
  },
  load(url,context,next) {
    const m=/web\/view\/(scene|materials)\.js$/.exec(url)
    return m?{format:'module',shortCircuit:true,source:hooked(m[1])}:next(url,context)
  }
})
const T=await import('three')
const {batches}=await import('../../web/view/meshes.js')
const {liveLight,indirect}=await import('../../web/view/indirect.js')
const {lighting,roomLight,studio}=await import('../../web/view/light.js')
const {illuminate}=await import('../../web/view/materials.js')
const read=path=>JSON.parse(readFileSync(new URL(path+'.json',web)))
const plan=read('plans/family'),catalogue=read('public/catalogue'),finishes=read('public/finishes')
plan.light.lamps='auto'
const parts=shell(plan,finishes),resolved=resolve(plan,catalogue)
function at(hour,small=true) {return lighting({...plan,light:{...plan.light,hour}},resolved,small)}

test('adaptive visibility through the opening stays below 12% on both grids',()=>{
  for(const options of [{},{samples:160,probeRays:48},{samples:80,spacing:.58,step:.8,probeRays:32}]) {
    const scene=fixture(scenes()[2],options)
    const {patches}=relight(scene.t,scene.light)
    let diff=0,total=0
    for(const {i,x,y,z,f} of surfacePoints(scene,'floor',scene.plan.rooms[1])) {
      const {truth}=reference(scene,x,y,z,f.n,4096)
      for(let k=0;k<3;k++) {
        diff+=Math.abs(patches[i*3+k]-truth[k])
        total+=truth[k]
      }
    }
    const error=100*diff/total
    assert.ok(error<12,'far floor L1 '+error)
  }
})

test('an incremental move agrees with a fresh measurement',()=>{
  const options={samples:48,probeRays:16}
  const scene=fixture(scenes()[2],options)
  const {plan,parts,light}=scene
  plan.items.push({id:'seat',room:'B',asset:'chair',at:[4.4,0,1.6],yaw:0,on:'floor'})
  const {catalogue,finishes}=testAssets
  Object.assign(options,{catalogue,finishes})
  const t=prepare(plan,parts,resolve(plan,catalogue),options)
  plan.items.at(-1).at[0]+=.45
  const after=resolve(plan,catalogue)
  update(t,{item:after.items.at(-1)})
  assert.ok(t.renewed>0 && t.renewed<t.count)
  const next=prepare(plan,parts,after,options)
  const a=relight(t,light),b=relight(next,light)
  assert.deepEqual(a.patches,b.patches)
  assert.deepEqual(a.probes.sh,b.probes.sh)
})

test('automatic lamp levels follow the schedule while manual switches take precedence',()=>{
  for(const h of [7,12,18,22]) {
    const state=at(h),levels=lampsAt(plan,h)
    assert.deepEqual(state.lamps.map(l=>l.level),resolved.lamps.map(l=>l.on?levels[l.item]:0))
    assert.equal(state.lamps.filter(l=>l.live).length,Math.min(1,state.direct.length))
  }
  assert.equal(at(12).direct.length,0)
  assert.ok(at(22).direct.length>0)
  const manual={...plan,light:{hour:12,lamps:'manual'}}
  assert.ok(lighting(manual,resolved,false).direct.length>0)
})

test('the pool, spill and hemisphere fade out together and recover on failure',t=>{
  t.mock.method(T.PMREMGenerator.prototype,'fromScene',()=>({texture:null}))
  t.mock.method(T.PMREMGenerator.prototype,'dispose',()=>{})
  const scene=new T.Scene(),bounds=new T.Box3(new T.Vector3(-4,0,-5),new T.Vector3(8,6,6))
  const lights=new Map(plan.rooms.map(r=>[r.id,roomLight(r,plan)]))
  const shade={material:{isShade:true,shadeFlux:5},meta:{ids:['reading']}}
  const light=studio(scene,{},true,{children:[shade]})
  const set=hour=>light({...plan,light:{...plan.light,hour}},bounds,lights,resolved)
  set(12)
  assert.equal(shade.material.emissiveIntensity,0)
  set(22)
  assert.equal(shade.material.emissiveIntensity,5*lampsAt(plan,22).reading)
  const sky=scene.children.find(o=>o.isHemisphereLight)
  const direct=scene.children.find(o=>o.isPointLight)
  const flux=()=>[sky.intensity,...[...lights.values()].flatMap(u=>[u.spill.value.r,u.daylight.value.r,u.pool.value.r])]
  const before=flux(),intensity=direct.intensity
  assert.ok(before.some(v=>v>0) && intensity>0)
  light.mix(.5)
  assert.deepEqual(flux(),before.map(v=>v*.5))
  light.mix(1)
  set(22)
  assert.ok(flux().every(v=>v===0))
  assert.equal(direct.intensity,intensity)
  light.mix(0)
  assert.deepEqual(flux(),before)
})

test('coalesced requests retain charts, hold during drag, ignore stale workers and fall back',async t=>{
  const workers=[],events=[]
  globalThis.Worker=class {
    constructor(){workers.push(this)}
    postMessage(task){this.job=task}
    terminate(){this.dead=true}
    answer(data={}){this.onmessage({data:{version:this.job.version,width:1,height:1,
      texels:new Uint16Array(4),sh:new Uint16Array(resolved.items.length*16),...data}})}
  }
  t.after(()=>delete globalThis.Worker)
  const api=indirect(catalogue,finishes,false,(result,first)=>events.push([result,first]))
  api.change(plan,parts,resolved,at(7))
  const w=workers[0]
  api.relight(at(12));api.relight(at(22))
  w.answer({uv:[42]})
  assert.equal(w.job.job,undefined)
  assert.deepEqual(w.job.light.lamps,at(22).lamps)
  api.hold(true);w.answer()
  assert.equal(events.at(-1)[0],null)
  api.hold(false)
  await api.ready()
  assert.deepEqual(events.at(-1)[0].uv,[42])
  assert.equal(events.at(-1)[1],true)
  api.change(plan,parts.slice(),resolved,at(7))
  assert.ok(w.dead)
  w.answer({error:'stale'})
  const warning=t.mock.method(console,'warn',()=>{})
  workers[1].onerror({message:'unavailable'})
  await api.ready()
  assert.equal(warning.mock.callCount(),1)
  assert.ok(workers[1].dead)
  assert.equal(events.at(-1)[0],null)
})

test('r187 scene hooks, batched UVs, probe rows and real worker use one transfer for a day',async t=>{
  assert.equal(T.REVISION,'187')
  const {createView}=await import('../../web/view/scene.js')
  assert.equal(typeof createView,'function')
  const jobs=[],threads=[]
  globalThis.Worker=class {
    constructor(url) {
      // Only adapt the message port. The worker runs the shipped module.
      const source=`import {parentPort} from 'node:worker_threads'
        globalThis.self={postMessage:(...args)=>parentPort.postMessage(...args)}
        await import(${JSON.stringify(url.href)})
        parentPort.on('message',data=>self.onmessage({data}))`
      this.worker=new Thread(new URL('data:text/javascript,'+encodeURIComponent(source)))
      this.worker.on('message',data=>this.onmessage({data}))
      this.worker.on('error',e=>this.onerror(e))
      threads.push(this)
    }
    postMessage(data) {
      jobs.push(data.job?.parts?'prepare':data.job?'update':'hour')
      this.worker.postMessage(data)
    }
    terminate(){this.worker.terminate()}
  }
  t.after(()=>{for(const thread of threads) thread.terminate();delete globalThis.Worker})
  let mix
  const bounce=liveLight(catalogue,finishes,true,()=>{},{mix:v=>mix=v})
  const list=[...batches(parts,plan,bounce.coordinates(parts,false))]
  for(const {geometry} of list) bounce.bind(geometry,false)
  const ids=resolved.items.map(i=>i.id).reverse()
  const probe=bounce.probe(ids.slice(1))
  bounce.arrange([{probe:bounce.probe([ids[0]])},{probe},{probe}])
  assert.equal(probe.row.value,1)
  bounce.change(plan,parts,resolved,at(12))
  assert.equal(mix,0)
  await bounce.ready()
  assert.ok(bounce.step(0,false))
  assert.ok(bounce.step(120,false))
  assert.equal(mix,.5)
  assert.equal(bounce.step(240,false),false)
  assert.equal(mix,1)
  const uv=list.flatMap(o=>Array.from(o.geometry.attributes.bounceUV.array))
  assert.ok(uv.every(v=>v>=0&&v<=1)&&uv.some(v=>v>0))
  const map=bounce.surface.map.value,day=map.image.data.slice()
  assert.ok(day.some(v=>v>0))
  assert.ok(probe.map.value.image.data.some(v=>v>0))
  for(const binding of [bounce.surface,probe]) {
    const m=illuminate(new T.MeshStandardMaterial(),roomLight(plan.rooms[0],plan),null,null,binding)
    const s={...T.ShaderLib.standard,uniforms:{}}
    m.onBeforeCompile(s)
    assert.equal(s.uniforms.bounceMap,binding.map)
    assert.match(s.fragmentShader,/irradiance \+= bounceAmount/)
    assert.match(s.vertexShader,binding.row?/gl_InstanceID/:/vBounceUV=bounceUV/)
  }
  bounce.relight(at(22))
  await bounce.ready()
  assert.equal(map,bounce.surface.map.value)
  assert.notDeepEqual(day,map.image.data)
  const moved=structuredClone(plan)
  moved.items.find(i=>i.id==='i6').at[0]+=.24
  bounce.change(moved,parts,resolve(moved,catalogue),at(22))
  await bounce.ready()
  assert.deepEqual(jobs,['prepare','hour','update'])
  bounce.change(plan,parts.slice(),resolved,at(7))
  await bounce.ready()
  assert.equal(bounce.step(0,true),false)
  assert.equal(mix,1)
})
