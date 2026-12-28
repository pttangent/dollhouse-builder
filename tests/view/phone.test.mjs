import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,stat} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import {Worker as Thread} from 'node:worker_threads'
import {resolveObjectURL} from 'node:buffer'
import * as core from '../../web/core/index.js'
import {roomMove} from '../../web/core/build/index.js'

const root=new URL('../../web/',import.meta.url)
const json=async file=>JSON.parse(await readFile(new URL(file+'.json',root)))
registerHooks({resolve(id,context,next) {
  if (id==='three') return {url:new URL('renderer.mjs',import.meta.url).href,shortCircuit:true}
  if (id.startsWith('three/addons/')) return {url:new URL('vendor/jsm/'+id.slice(13),root).href,shortCircuit:true}
  return next(id,context)
}})
const T=await import('three')
const frames=[],events={}
globalThis.self=globalThis
globalThis.document={baseURI:root.href,addEventListener(){},removeEventListener(){}}
globalThis.devicePixelRatio=3
globalThis.matchMedia=()=>({matches:true})
globalThis.requestAnimationFrame=fn=>frames.push(fn)
globalThis.ResizeObserver=class {observe(){}}
const canvas={clientWidth:390,clientHeight:844,ownerDocument:document,style:{},addEventListener(k,fn){events[k]=fn},
  removeEventListener(){},toDataURL(){return ''}}
const {createView}=await import('../../web/view/scene.js')
const {qualityControl,textureBytes}=await import('../../web/view/frame.js')
const {library,models}=await import('../../web/view/materials.js')

test('a single long frame cannot switch levels and recovery drops just one',()=>{
  const steps=[],q=qualityControl(rank=>steps.push(rank))
  const feed=(ms,n)=>{while(n--) q.sample(ms)}
  assert.equal(q.level,'light')
  feed(16,50)
  assert.deepEqual(steps,[1])
  feed(16,80)
  assert.equal(q.level,'fine')
  feed(70,1)
  assert.equal(q.level,'fine')
  feed(40,50)
  assert.equal(q.level,'normal')
  feed(15,60)
  assert.equal(q.level,'normal')
  q.choose('fine')
  feed(75,300)
  assert.equal(q.level,'fine')
  q.lower()
  assert.equal(q.level,'normal')
  q.choose('auto')
  feed(45,200)
  assert.equal(q.level,'light')
  assert.throws(()=>q.choose('unknown'))
  const tex=new T.DataTexture(new Uint16Array(8),2,1,T.RGBAFormat,T.HalfFloatType)
  assert.equal(textureBytes(tex),16)
})

test('four concurrent loads, largest models first, finishes after them, removed assets released',async()=>{
  const active=[],started=[],disposed=[],lib=library([{id:'wall',map:'wall.webp'}],{capabilities:{getMaxAnisotropy:()=>1}},()=>{})
  const original=models.loadAsync,texture=T.TextureLoader.prototype.loadAsync
  function run(url) {
    const name=url.split('/').at(-1)
    started.push(name)
    return new Promise(done=>active.push(()=>{
      const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
      mesh.geometry.addEventListener('dispose',()=>disposed.push(name))
      done({scene:mesh,image:{width:128,height:128}})
    }))
  }
  try {
    T.TextureLoader.prototype.loadAsync=models.loadAsync=run
    for (let i=1;i<=7;i++) lib.load({id:i,glb:'full'+i,glb_small:'small'+i,size:[i,1,1]})
    lib.finish({finish:'wall'})
    await new Promise(setImmediate)
    assert.deepEqual(started,['small7','small6','small5','small4'])
    lib.retain(new Set([1,2,3,4,5]),new Set())
    while (active.length) {
      assert.ok(active.length<=4)
      active.shift()()
      await new Promise(setImmediate)
    }
    await lib.ready()
    assert.deepEqual(disposed,['small7','small6'])
    assert.deepEqual(started.slice(-2),['small1','wall.webp'])
    lib.retain(new Set(),new Set(),new Set())
    assert.equal(disposed.length,7)
  } finally {models.loadAsync=original;T.TextureLoader.prototype.loadAsync=texture}
})

// Run the shipped Draco and bounce workers locally. Only image decoding and GPU submission are simulated.
const workers=new Set(),solves=[]
class LocalWorker {
  constructor(url) {
    workers.add(this)
    const light=String(url).endsWith('light-worker.js')
    this.light=light
    const code=light?Promise.resolve('import("'+url+'").then(listen)'):resolveObjectURL(url).text().then(s=>s+'\nlisten()')
    this.thread=code.then(source=>{
      const worker=new Thread(`
        const {parentPort}=require('node:worker_threads')
        globalThis.self=globalThis
        globalThis.postMessage=(...args)=>parentPort.postMessage(...args)
        function listen(){parentPort.on('message',data=>self.onmessage({data}))}
        ${source}`,{eval:true})
      worker.on('message',data=>{
        if (light) {
          this.job.ms=performance.now()-this.job.time
          this.job.error=data.error
        }
        this.onmessage({data})
      })
      return worker
    })
  }
  postMessage(data,transfer) {
    if (this.light) {
      this.job={samples:data.job?.options?.samples,time:performance.now()}
      solves.push(this.job)
    }
    this.thread.then(w=>w.postMessage(data,transfer))
  }
  terminate() {workers.delete(this);return this.thread.then(w=>w.terminate())}
}
function dimensions(b) {
  const tag=b.toString('ascii',12,16)
  if (tag==='VP8 ') return {width:b.readUInt16LE(26)&16383,height:b.readUInt16LE(28)&16383}
  if (tag==='VP8L') return {width:1+(b.readUInt16LE(21)&16383),height:1+((b.readUInt32LE(21)>>14)&16383)}
  assert.equal(tag,'VP8X')
  return {width:1+b.readUIntLE(24,3),height:1+b.readUIntLE(27,3)}
}
const tick=()=>frames.splice(0).forEach(fn=>fn(performance.now()))
function countDraws(renderer) {
  const counts={calls:0,triangles:0,frame:0}
  renderer.info={render:counts,reset(){counts.calls=counts.triangles=0}}
  renderer.properties={get:t=>({__webglTexture:t.source})}
  renderer.setDrawingBufferSize=(w,h,d)=>{canvas.width=Math.floor(w*d);canvas.height=Math.floor(h*d);renderer.ratio=d}
  renderer.getPixelRatio=()=>renderer.ratio
  renderer.render=(scene,cam)=>{
    counts.frame++
    scene.updateMatrixWorld()
    if (!scene.isScene) return
    renderer.scene=scene
    if (renderer.shadowMap.needsUpdate) renderer.shadows=(renderer.shadows??0)+1
    scene.traverseVisible(o=>{
      if (!o.isMesh || !o.layers.test(cam.layers)) return
      const g=o.geometry
      const n=Math.min(g.index?.count??g.attributes.position.count,g.drawRange.count)
      counts.triangles+=n*(o.isInstancedMesh?o.count:g.instanceCount??1)/3
      counts.calls+=o.material.side===T.DoubleSide && o.material.transparent && !o.material.forceSinglePass?2:1
    })
    renderer.shadowMap.needsUpdate=false
  }
}

test('phone example budgets, worker responsiveness, hidden floors and restored house',{timeout:30000},async t=>{
  const catalogue=await json('public/catalogue'),finishes=await json('public/finishes')
  const urls=[]
  globalThis.Worker=LocalWorker
  globalThis.createImageBitmap=async(image,opts)=>opts?.resizeWidth?{width:opts.resizeWidth,height:opts.resizeHeight}:dimensions(Buffer.from(await image.arrayBuffer()))
  T.ImageBitmapLoader.prototype.load=(url,done,progress,fail)=>{
    globalThis.createImageBitmap(resolveObjectURL(url)).then(done,fail)
  }
  T.TextureLoader.prototype.loadAsync=async url=>{
    const data=await readFile(new URL(url))
    return new T.Texture(dimensions(data))
  }
  models.dracoLoader._loadLibrary=async(url,type)=>{
    const b=await readFile(new URL(url))
    return type==='text'?b.toString():b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
  }
  models.loadAsync=async url=>{
    const b=await readFile(new URL(url))
    urls.push(url)
    return models.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
  }
  t.after(async()=>{await Promise.all([...workers].map(w=>w.terminate()))})
  const ui={plan(){},camera(){},drawing(){return false},bake(){}}
  const view=createView(canvas,core,catalogue,finishes,ui)
  countDraws(renderer)
  let turns=0
  const timer=setInterval(()=>turns++,20)
  t.after(()=>clearInterval(timer))
  for (const name of ['family','modern-apartment','garden','studio','one-person-one-dog']) {
    const p=core.normalize(await json('plans/'+name))
    const start=turns
    const paths=new Set(p.items.map(i=>{
      const a=catalogue.items.find(a=>a.id===i.asset)
      return a.glb_soft||a.glb_small||a.glb
    }))
    for (const part of core.shell(p,finishes)) {
      const f=finishes.finishes.find(f=>f.id===part.finish)
      if (f?.map_small) paths.add(f.map_small)
    }
    const sizes=await Promise.all([...paths].map(file=>stat(new URL('public/'+file,root))))
    const bytes=sizes.reduce((sum,f)=>sum+f.size,0)
    view.apply(p)
    await view.screenshot({width:390,height:844})
    // New things fade in for a fifth of a second of real time before they are drawn together
    for (let i=0;i<100 && !view.stats().ready;i++) {
      await new Promise(resolve=>setTimeout(resolve,10))
      view.request()
      tick()
    }
    tick()
    await new Promise(resolve=>setTimeout(resolve,165))
    tick()
    const stats=view.stats(),solve=solves.at(-1)
    t.diagnostic(JSON.stringify({name,bytes,...stats,solveMs:Math.round(solve.ms)}))
    assert.equal(solve.error,undefined)
    assert.equal(solve.samples,80)
    assert.ok(turns>start && solve.ms<4000)
    assert.ok(stats.ready && stats.level==='light' && stats.pixelRatio>1.5)
    assert.ok(stats.triangles>20000 && stats.triangles<=200000)
    assert.ok(stats.calls<=150)
    // Reserve 24 MB for the shadow, studio environment and driver targets.
    assert.ok(stats.textureMB+24<=150)
    assert.ok(bytes<=3e6)
    assert.ok([...paths].filter(f=>f.endsWith('.glb')).every(f=>urls.includes(new URL('public/'+f,root).href)))
    assert.equal(frames.length,0)
    if (name!=='family') continue
    view.look({view:'top',level:'g'},true)
    tick()
    const [house,items,,,,,walls,packed]=renderer.scene.children
    assert.ok(house.children.some(o=>o.meta.level==='u'))
    assert.ok([...house.children,...items.children].every(o=>o.meta.level!=='u'||!o.layers.isEnabled(0)))
    assert.ok([...walls.children,...packed.children].every(o=>o.meta?.level!=='u'||!o.visible))
    const mesh=packed.children.find(o=>o.visible && o.geometry.attributes.finishData)
    const shader={...T.ShaderLib.standard,uniforms:{}}
    mesh.material.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/int row=int\(finishData.w\)/)
    assert.match(shader.fragmentShader,/float roughnessFactor=surface.x/)
    assert.ok(walls.children.some(o=>o.geometry.attributes.bounceUV.array.some(v=>v>0 && v<1)))
    const shadows=renderer.shadows,originals=house.children.map(o=>o.geometry)
    const samples=[]
    view.quality('light')
    for (let n=1;n<=60;n++) {
      const start=performance.now()
      const {plan}=roomMove(p,{room:'bath',by:[n*.01,.6],loose:true},catalogue)
      view.preview(plan,{room:'bath'})
      tick()
      samples.push(performance.now()-start)
      assert.equal(view.stats(false).pixelRatio,1)
      assert.ok(view.stats(false).calls<=150)
    }
    samples.sort((a,b)=>a-b)
    t.diagnostic('60 bathroom moves, Node CPU median/p95 ms '+[samples[30],samples[56]].map(x=>x.toFixed(2)).join('/'))
    assert.equal(renderer.shadows,shadows)
    assert.ok(house.children.every((o,i)=>o.geometry===originals[i]))
    view.preview(null)
    tick()
    const stored=items.children.map(o=>o.meta.ids)
    const wall=house.children[0].geometry
    view.quality('normal')
    events.webglcontextlost({preventDefault(){}})
    events.webglcontextrestored()
    tick()
    assert.equal(view.stats().level,'light')
    assert.deepEqual(items.children.map(o=>o.meta.ids),stored)
    assert.equal(house.children[0].geometry,wall)
    view.previewLight('hour',12)
    await view.screenshot({width:390,height:844})
    t.diagnostic('relight ms '+solves.at(-1).ms.toFixed(2))
    assert.ok(solves.at(-1).ms<100)
  }
  assert.ok(urls.length>100)
})

test('fine detail loads only up close, distant copies stay small and the upgrade is freed',async()=>{
  globalThis.Worker=undefined
  globalThis.matchMedia=query=>({matches:query.includes('reduced-motion')})
  frames.length=0
  const loads=[],disposed=[]
  models.loadAsync=async url=>{
    const file=url.split('/').at(-1)
    loads.push(file)
    const geometry=new T.BoxGeometry()
    geometry.addEventListener('dispose',()=>disposed.push(file))
    return {scene:new T.Mesh(geometry,new T.MeshStandardMaterial())}
  }
  const asset={id:'box',glb:'box.glb',glb_small:'simple.glb',mount:'floor',size:[.6,1,.6]}
  const plan=core.normalize({rooms:[{id:'r',poly:[[0,0],[10,0],[10,6],[0,6]]}],
    items:[1,8].map(x=>({id:'box'+x,asset:'box',room:'r',at:[x,0,1]}))})
  const view=createView(canvas,core,{items:[asset]},[],{plan(){},camera(){},drawing(){return false}})
  countDraws(renderer)
  view.apply(plan)
  view.quality('fine')
  const capture=()=>view.screenshot({width:390,height:844})
  await capture()
  assert.deepEqual(loads,['simple.glb'])
  view.look({view:{eye:[1,1,2],at:[1,.5,1],fov:55}},true)
  await capture()
  await capture()
  assert.deepEqual(loads,['simple.glb','box.glb'])
  assert.equal(renderer.scene.children[1].children.length,2)
  view.look({view:'dollhouse'},true)
  await capture()
  assert.deepEqual(disposed,['box.glb'])
  assert.equal(renderer.scene.children[1].children[0].count,2)
})

test('shades with matching light and adjacent probe rows share a draw until one is cut or dimmed',async()=>{
  const {roomBatches}=await import('../../web/view/meshes.js')
  const group=new T.Group(),g=new T.BoxGeometry()
  for (let i=0;i<2;i++) {
    const o=new T.Mesh(g,new T.MeshStandardMaterial())
    o.material.isShade=true
    o.meta={room:'kitchen',level:'g'}
    o.lampKey='pendant'
    o.probe={row:{value:i}}
    o.matrix.makeTranslation(i,1,0)
    group.add(o)
  }
  const [make]=roomBatches(group,new Map(),new Map()),mesh=make(),restore=[]
  mesh.sync(null,restore)
  assert.ok(mesh.visible && mesh.isInstancedMesh && mesh.count===2)
  assert.equal(restore.length,2)
  restore[0].layers.set(0)
  mesh.sync(null,[])
  assert.equal(mesh.visible,false)
  restore[1].layers.set(0)
  restore[1].material.emissiveIntensity=0
  mesh.sync(null,[])
  assert.equal(mesh.visible,false)
})
